# Health365 — SQL de instalação e evidências da etapa 1

Atualizado em 15/09/2026. Destino exclusivo: `qvlrehdgsdlpgjyhllbc`.

O [instalador revisado](../supabase/sql/01-instalar-health365.sql) prepara uma instalação
limpa para a integração **web**. O [roteiro de execução](../supabase/sql/README.md)
separa diagnóstico, instalação e conferência. Não usar a migration antiga.
Nenhum projeto Supabase foi consultado ou modificado nesta validação: o PostgreSQL
utilizado foi um cluster local temporário, independente do aplicativo e de contas externas.

## 1. Contratos cobertos

As chamadas estão inventariadas em [CONTRATO-BANCO-HEALTH365.md](CONTRATO-BANCO-HEALTH365.md).
Foram conferidos `from`, `insert`, `update`, `upsert`, filtros, retornos e as duas RPCs
nos scripts de `assets/js` e na Edge Function. Os nomes foram preservados.

- `profiles`: criado incompleto pelo trigger de Auth; onboarding pode fazer UPSERT por
  `id`, com todos os campos de `Health365Data.profilePayload`. Avatar atualiza `foto_url`
  com retorno da linha. O cadastro não inventa uma métrica diária.
- `metricas_diarias`: unicidade `(user_id,data)`. UPSERT atualiza apenas as colunas
  enviadas; gravar sono não apaga alimentação, exercício ou hidratação. Snapshot das metas
  é preenchido pelo banco, sem exigir campos adicionais do navegador.
- `streaks`/`streak_days`: leitura própria, sem INSERT/UPDATE/DELETE pelo cliente.
  `sync_my_streak(p_date date)` devolve `success`, `goalsMet`, `currentStreak`,
  `longestStreak` e `progress` com sono/alimentacao/exercicio/agua entre 0 e 1.
- `atividades`: INSERT do cliente contém somente `user_id`, `tipo`, `inicio`. Os
  campos de conclusão/crédito não podem ser adulterados por INSERT/UPDATE direto.
- `atividade_pontos`: unicidade `(atividade_id,registrado_em)` para o UPSERT com
  `ignoreDuplicates`; FK composta impede associar ponto e atividade de donos diferentes.
- `finish_activity(p_atividade_id uuid,p_fim timestamptz,p_distancia_metros numeric,p_data date)`:
  devolve `activityId`, `alreadyCompleted`, `exerciseMinutesAdded`, `creditedDate`.
  Conclusão e incremento diário são uma transação. Retentativa devolve o crédito
  original, mesmo se os parâmetros mudarem, sem repetir a soma.
- `push_subscriptions`: UPSERT por `endpoint`, seleção/exclusão próprias e campos
  administrativos protegidos. `last_notified_date` foi mantido para compatibilidade
  com a Edge Function existente: significa **tentativa reservada**, não entrega confirmada.
- `contact_messages`: INSERT público/autenticado; não permite listar mensagens nem
  forjar status administrativo ou usuário alheio.
- `avatars`: público por URL, metadados visíveis apenas ao dono. Pasta `<user_id>/<uuid>.ext`;
  vínculo do perfil aceita somente URL do Storage do projeto exclusivo e da própria pasta.

O acesso por coluna restringe **escritas** administrativas. As tabelas lidas com
`.select('*')` conservam SELECT de todas as colunas, sempre sujeito ao RLS por usuário.
As consultas de Auth são responsabilidade do Supabase Auth, não de tabelas de senhas
criadas pelo aplicativo. Não há chave privilegiada no instalador nem alteração do `config.js`.

## 2. Regras explícitas do candidato — conferir antes de instalar

Estas são as escolhas propostas para fechar ambiguidades do contrato. Testar a regra
não significa que ela foi aprovada como decisão de produto. Se alguma não corresponder
à intenção do proprietário, ajustar o candidato e repetir os testes **antes** da instalação.

1. **Streak:** ao menos duas áreas com 70% da meta; não basta criar uma linha vazia.
   Hidratação usa o consumo do próprio dia dividido pela meta diária preservada.
2. **Metas históricas:** copiadas para `meta_sono_dia`, `meta_alimentacao_dia`,
   `meta_exercicio_dia`, `meta_agua_ml_dia` no primeiro registro daquela data. Alterar
   perfil não altera essas metas, inclusive em edições posteriores do mesmo dia.
   Registrar retroativamente um dia pela primeira vez usa as metas vigentes no momento
   do registro; não há como recuperar metas passadas que nunca foram armazenadas.
3. **Correções de histórico:** a sincronização recalcula todas as datas registradas do
   usuário e os contadores. O recorde
   é o maior intervalo no histórico **corrigido**, não uma medalha irrevogável. Hoje
   incompleto preserva a sequência que termina ontem; uma lacuna mais antiga a zera.
4. **Fuso inicial:** perfil usa `America/Sao_Paulo`; o relógio da sessão SQL não define
   o dia do usuário. O cliente atual usa o fuso do dispositivo e ainda não tem seletor
   nem sincronização desse campo. Nesta primeira homologação, usar dispositivo nesse
   mesmo fuso. Viagens/outros fusos exigem alinhamento do frontend antes da liberação.
5. **Ausência versus zero:** preservada a semântica atual, com zeros nos campos não
   preenchidos da linha. Médias por dia registrado continuam incluindo zeros; não
   interpretá-los como confirmação clínica de ausência de sono/exercício. Separar
   "não informado" de "zero registrado" exige alteração coordenada futura.
6. **Crédito de atividades:** minutos completos (`floor(segundos/60)`), sem mínimo
   artificial; 59 segundos rendem zero minutos. Atividade pode durar até 24 horas,
   com crédito no dia local de início; não há divisão automática à meia-noite.
   Acúmulo acima de 1440 minutos/dia é rejeitado, desfazendo a conclusão inteira.
   Registro manual de exercício é total absoluto: substitui o valor anterior.
7. **Consistência histórica na UI:** `dayScore`/`consistent` atuais ainda usam as metas
   atuais do perfil e não são o streak. Na integração, decidir se também devem usar
   snapshots, para não apresentar indicadores diferentes como se fossem a mesma regra.

## 3. Evidências executadas

Resultado da revisão final: **42 cenários SQL PASS**. Na rodada anterior, **40 testes de regressão
do código PASS** e smoke test das **14 páginas PASS**. Esses números não representam testes de integração
com Supabase: os conjuntos validam camadas diferentes e nenhuma conta hospedada foi usada.

- PostgreSQL **18.0**, binários já instalados nesta máquina, cluster novo fora da pasta
  do site, apenas `127.0.0.1`, porta temporária e senha aleatória. Não se conectou a
  serviços PostgreSQL existentes nem leu `.env`/`DATABASE_URL`.
- [Suíte SQL](../tests/sql/database.mjs): instalação do **arquivo exato**, preflight e
  conferência; constraints; grants; RLS com identidades distintas; trigger/backfill;
  regras de streak; atividades, GPS, avatar e push no nível SQL; bloqueio de reinstalação
  e de ambiente desconhecido. A versão do PostgreSQL hospedado ainda deve ser conferida.
- Concorrência de atividades e streak/métricas em conexões independentes: sobreposição
  comprovada por espera de advisory locks em `pg_stat_activity`, não só duas Promises.
- O teste de onboarding completo e métricas usa os payloads produzidos pelos utilitários
  JavaScript reais. Isso testa sua compatibilidade com as colunas/permissões SQL,
  **não** o servidor HTTP PostgREST.
- O resultado detalhado e o SHA-256 do instalador executado são gerados em
  [tests/artifacts/sql-results.json](../tests/artifacts/sql-results.json). O arquivo
  só é atualizado depois de todos os cenários passarem. Compare o hash antes de
  atribuir esses resultados a uma versão modificada do SQL.

Falhas encontradas e corrigidas durante a preparação:

- Revisão final: políticas de avatar exigem perfil ainda existente, para bloquear
  novas escritas/metadados por identidade excluída com token ainda válido; nomes de
  arquivos exigem UUID com separadores. Os testes negativos e positivos passaram.
  Leitura pública de imagens continua pública; isso não remove arquivos antigos.
  O instalador agora retorna resumo de oito tabelas com RLS antes do COMMIT final.
  Referência: [Supabase — exclusão de usuários e tokens](https://supabase.com/docs/guides/auth/managing-user-data).
- Nome muito longo cujo corte terminava em espaço podia violar a constraint e impedir
  o cadastro. Normalização final ajustada no trigger e no backfill, com regressão.
- O teste de `Infinity` esperava `23514`, mas o tipo `numeric(3,1)` o rejeita antes
  da CHECK, com `22003`. A expectativa foi corrigida; a proteção não foi removida.
- A versão antiga não tinha `finish_activity`, unicidade de retry GPS nem recálculo
  robusto de streak. Esses contratos estão implementados no instalador novo.

Para repetir localmente, com PostgreSQL instalado e Node/pnpm do projeto:

```powershell
pnpm run test:sql
pnpm test
```

`HEALTH365_TEST_PG_BIN` permite indicar somente o diretório dos binários PostgreSQL.
Não existe opção de URL remota no executor de testes. O cluster é parado e removido
no encerramento normal, inclusive quando uma asserção falha.

## 4. O que NÃO foi homologado

- Supabase Auth real: cadastro, confirmação, login, refresh, expiração e recuperação.
- Gateway/PostgREST: exposição de `public`, JWT real, permissões via REST,
  comportamento exato de UPSERT parcial do SDK e retornos `.single()`/`.maybeSingle()`.
- Storage HTTP real: upload, leitura pública, limites/MIME na API, troca/remoção de
  avatar e políticas com os papéis efetivos do serviço. A fixture representa só SQL.
- Segurança/configuração já existente no projeto: `public.rls_auto_enable()` foi
  relatada anteriormente, mas não inspecionada em conta hospedada. O preflight lista
  definição, owner, grants e event triggers; o instalador bloqueia definers desconhecidos
  executáveis pelo cliente. Não há revogação ou remoção automática dessa função.
- Advisors oficiais, e-mail/SMTP, redirects, secrets, VAPID, cron e envio de push.
- Android, notificações nativas, Health Connect e HealthKit: fora desta etapa.

## 5. Pendências para a integração web

1. Preflight no projeto correto. Aceitar as regras acima, resolver qualquer alerta
   existente e então instalar o `01`. Rodar `02`; conferir Data API e advisors no painel.
2. Configurar Auth e URLs de retorno. Não colocar service role nem senhas no frontend.
3. **Corrigir a regex de e-mail em `assets/js/pages/contato.js`**: ela contém barras
   duplicadas no literal JavaScript e rejeita e-mails comuns antes da requisição.
   Reproduzido com `saulo@example.com`: a regex atual retorna `false`.
   O SQL aceita e-mails comuns e rejeita espaços/quebras; não distorcer a validação
   do banco para imitar esse defeito. Nenhuma tela foi alterada nesta etapa SQL.
4. Homologar com A e B reais: A não acessa saúde/perfil/GPS/push de B; anônimo não
   lê dados privados; avatar público funciona por URL. Testar inclusive requisições
   diretas, não apenas botões da interface.
5. Cadastro → confirmação → login → onboarding → métricas → streak → perfil/avatar
   → histórico/relatórios → atividades → logout/reabertura, incluindo erros de rede.
6. Push: provisionar/rotacionar secrets, configurar allowlist de endpoints e implantar
   a Edge Function/cron separadamente. A reserva atual limita tentativas, não garante
   entrega nem retry após crash. Uma tabela criada não significa push funcionando.
7. Antes de produção: antispam/rate limit de contato público, limpeza segura de
   avatares órfãos, retomada/armazenamento durável dos pontos GPS, escala do recálculo
   de streak e regras para alterações administrativas concorrentes. Os locks atuais
   coordenam chamadas autenticadas do cliente; manutenção administrativa deve ser
   planejada, não executada concorrentemente sem respeitar essa coordenação.

## Referências técnicas consultadas

As orientações Supabase/PostgreSQL influenciaram a separação de funções privilegiadas,
os grants explícitos por coluna e a coordenação transacional dos escritores.

- [Supabase — exposição explícita da Data API](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically).
- [Supabase — permissões por coluna](https://supabase.com/docs/guides/database/postgres/column-level-security).
- [Supabase — RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [Supabase — Storage e controle de acesso](https://supabase.com/docs/guides/storage/security/access-control).
- [PostgreSQL — INSERT/ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html).
