# Health365 — revisão de integridade, etapa 0

Data: 30/08/2026. Escopo: revisão e correção local, antes de SQL/integração real.

## Parecer

**A base foi corrigida e está preparada para a próxima rodada de definição/revisão do SQL, com pendências explicitadas. Não está homologada como produto integrado nem como aplicativo Android.**

Não é possível garantir ausência absoluta de bugs por inspeção e testes simulados. Esta revisão fornece evidências reproduzíveis e identifica os contratos que o banco precisa cumprir.
Não executar `001_health365_complete.sql` como está: há divergências conhecidas. Ver [CONTRATO-BANCO-HEALTH365.md](CONTRATO-BANCO-HEALTH365.md).

Nenhuma tabela, banco local, migration remota, conta de teste ou configuração Supabase foi criada/modificada nesta rodada. Nenhum projeto de terceiros foi acessado. Os SQLs existentes foram apenas lidos.

## Cobertura da revisão

- JavaScript próprio: core/config/Auth/notificações/utilitários, quatro fluxos de autenticação, sete scripts de páginas, streak/widget/push e diagnóstico nativo.
- Quatorze HTMLs: recursos locais, ordem de carregamento, IDs, fechamento de tags, navegação e estados iniciais.
- Doze CSSs: análise sintática; verificação visual/responsiva das páginas com dados fictícios.
- Service worker, manifesto, scripts de bundle/build, package/lockfile, configuração Capacitor e arquivos principais Android.
- Edge Function e contrato dos oito objetos tabulares, Storage, triggers/RPCs do SQL histórico.
- Bundles de terceiros não foram reescritos nem auditados linha a linha; foram regenerados a partir de versões fixadas. Isto não é uma auditoria independente das dependências.
- Testes e documentos de transferência foram atualizados para não instruírem aplicação prematura do SQL antigo.

## Problemas encontrados e correções

| Área | Defeito/risco | Correção local |
|---|---|---|
| HTML | ID de notificações duplicado no dashboard; fechamento de button solto no perfil | Removidos, teste estrutural criado; botão de relatórios do perfil conectado |
| Carregamento | Valores demonstrativos pareciam dados reais em falha de rede | Placeholders neutros; removidos os rótulos fixos de tendência “estável” |
| Autenticação | Ausência de sessão confundida com rede; erro de perfil enviado ao onboarding | Guardas comuns, erros distintos, maybeSingle para ausência legítima |
| Sessão | Página privada podia permanecer aberta após SIGNED_OUT/troca de conta | Redirecionamento por eventos; revalidação por reload ao voltar do cache de navegação |
| Cadastro/recuperação | Submissões repetidas e redirects pouco definidos | Bloqueio de repetição, limites de nome/senha, confirmação web e erros de recuperação; deep link nativo continua pendente |
| Onboarding | Perfil criado pelo trigger tratado como edição; zero perdido; opcionais inválidos | Estado depende de perfil_completo; validação de todas as etapas; decimais/zero/null coerentes |
| Avatar | MIME não validado, upload falho ignorado, imagem antiga em cache, dois inputs/disparos | Validação comum, UUID no objeto, atualização com retorno da linha, um input e falhas visíveis |
| Métricas | Limite fixo de quatro refeições; zeros substituídos por números padrão | Total de refeições editável, validações 0–20 e saudáveis <= total; preservação de zero |
| Persistência | Falha de streak apresentada como falha da métrica já gravada | Confirmação da métrica separada da atualização secundária de streak |
| Datas | Date('YYYY-MM-DD') mudava o dia no Brasil; intervalo de 7 dias trazia 8 | Parser civil local, aniversário correto e filtro inclusivo N−1 até hoje |
| Resumos | Concatenação de números em strings, qualidade sem limite, percentuais inválidos | Normalização para exibição, limites e médias consistentes por dia registrado |
| Relatórios | IDs com acentos/espaços impediam três gráficos; filtro não aplicado | Mapeamento explícito dos quatro gráficos, filtro funcional, gráfico social geral |
| Gráficos vazios | Estatísticas anteriores e comparativo não eram limpos corretamente | Recriação dos seis gráficos e limpeza; divisão por zero não gera Infinity/NaN |
| Metas | Destaques hardcoded 7h/75%/30min contradiziam perfil | Consistência e pontuação diária usam as três metas pessoais; histórico e relatórios compartilham cálculo; meta social zero não exibe divisão por zero |
| Concorrência UI | Resposta antiga podia sobrescrever filtro recente | Controle de versão da consulta em histórico/relatórios |
| GPS | Lote podia se perder na falha; retry duplicava pontos/crédito; fim continuava mudando | Fila serial com retenção, UPSERT idempotente previsto, fim congelado e RPC única para concluir/creditar |
| Push | Inscrição do navegador bastava para indicar conta “ativa”; erro de DELETE ignorado | Verificação do dono, remoção antes de logout, erro explícito, guarda para ambiente nativo |
| Backend push | Configuração ausente, endpoint arbitrário, erro de fuso e concorrência | Validação/allowlist, método/autorização, paginação, reserva atômica e contadores de resultado |
| Service worker | Cache indiscriminado, fallback HTML para JS/CSS, limpeza de caches alheios, destino externo em push | Cache estático restrito, erro adequado, limpeza só Health365, destino fixo do app |
| Mobile/layout | Menus cortavam links; contêineres de gráficos cortavam estatísticas | Quebra de linhas no menu, área própria para canvas, rolagem horizontal da tabela, mensagens legíveis |
| Android | Backup do app habilitado; teste de pacote usava identificador de exemplo | Backup desabilitado no manifesto e identificador corrigido; execução ainda pendente |
| Distribuição | Risco de compartilhar .env, scripts/admin/fixtures e ZIP desatualizado | Ignore reforçado, servidor de teste restrito e verificação de conteúdo do pacote |

As validações da UI não substituem CHECKs, grants ou RLS. “Escapes válidos” inclui tanto escape de saída HTML quanto coerência de tipos, valores, estados e retornos de erro.

## Evidências de execução

| Verificação | Resultado desta rodada |
|---|---|
| `pnpm test` | 40 testes de regressão aprovados; smoke das 14 páginas aprovado |
| Sintaxe/estrutura | Scripts clássicos, IDs literais, ordem de scripts, recursos/manifesto; HTML balanceado e CSS/JS/TS analisados |
| UI no navegador | 14 páginas abertas no servidor isolado, sem imagens ausentes na verificação; menus/perfil/login rechecados após correção de largura |
| Relatórios | Seis canvases renderizados com Chart.js local; filtro social e estado vazio exercitados com dados fictícios |
| Alimentação | 7 saudáveis em 6 rejeitado; 3 em 6 aceito no dublê e refletido na tela; nenhuma gravação remota |
| Falhas locais | Mocks cobrem upload recusado, zero linhas atualizadas, rede, sessão ausente, dupla submissão, retry GPS/RPC, push de outro dono e DELETE recusado |
| Build + sync | Bundles gerados, dist copiado para Android, plugin Device reconhecido |
| Paridade dos pacotes | 54 arquivos comparados por SHA-256 entre fonte, dist e assets Android; cópias idênticas |
| Onboarding no navegador | Três etapas percorridas com dados fictícios e retorno ao dashboard; sem Auth/banco real |
| Diagnóstico Device no navegador | nativePlatform=false, capacitorPlatform=web, nativeBridgeVerified=false — corretamente NÃO classificado como Android |
| Teste Supabase real | Não executado; botão de diagnóstico Supabase não usado nesta rodada |
| RLS com contas A/B | Não executado |
| Edge Function deploy/envio | Não executado; parser/helper local não equivale a Deno/backend real |
| APK/emulador/aparelho | Não executado; SDK/Android Studio/adb não encontrados nas verificações locais; Java localizado é 8, projeto requer 21 |

O build inicialmente foi bloqueado por permissões de leitura do esbuild no sandbox Windows; a mesma tarefa local executou corretamente com permissão ampliada. Não foi necessário alterar o banco.

## Limitações e decisões antes de SQL

1. **Streak:** corrigir recomputação/concorrência, definir fuso, efeito de mudar metas e semântica de meta social zero/semana. Esses pontos estão discriminados no contrato; não homologar o algoritmo histórico.
2. **Atividades:** implementar finish_activity e unicidade dos pontos. Sem isso, a finalização apresentará erro explícito; não foi mantido o crédito inseguro por várias escritas.
3. **Ausência versus zero:** estrutura histórica não distingue todas as áreas não informadas. Médias são registros de progresso, não avaliação clínica. A definição de null/flags precisa ser decidida antes da versão SQL definitiva se essa distinção for desejada.
4. **Avatar:** imagem é pública; perfis/saúde permanecem privados. Upload pode ficar órfão em falha posterior; falta política de limpeza/retencão para produção.
5. **Push:** só web; reserva de tentativa não comprova entrega. Rotacionar/provisionar secrets que tenham sido compartilhados, definir hosts permitidos, configurar cron e testar permissões/backend.
6. **Contato público:** faltam antispam/rate limit em produção; a regex SQL precisa ser corrigida.
7. **Função externa rls_auto_enable:** não inspecionada nesta sessão. Obter definição e vínculos antes de mexer.
8. **Android:** Device instalado não comprova chamada nativa. Faltam execução real, deep links de Auth, exportação/download nativo e integrações de GPS/push. iOS continua fora desta etapa.
9. **Offline:** não há fila persistente de saúde/GPS. Não prometer gravação offline ou recuperação após encerramento à força.
10. **Distribuição:** publicar somente dist; não publicar raiz contendo .env.local/exports/scripts. O ZIP de transferência anterior permanece antigo.

## Próxima sequência e critério de aceite

1. Aprovar decisões do contrato (streak, datas e ausência de dados) e escrever a versão SQL revisada **para o Supabase hospedado**, sem criar banco local.
2. Aplicar no projeto correto somente após autorização da etapa de integração. Verificar schema, constraints, grants, RLS, Storage e RPCs.
3. Executar testes reais: cadastro/confirmação, login, sessão/reabertura, onboarding, avatar, quatro métricas, streak, histórico, relatórios, logout; depois push e atividades.
4. Testar duas contas, anon, dados inválidos, dupla gravação, resposta perdida, offline e sessão expirada. RLS precisa passar, independentemente do percentual de funcionalidades.
5. Só então gerar/instalar APK e comprovar nativePlatform=true e capacitorPlatform=android num dispositivo/emulador.

Não atribuir “80% funcional” aos testes atuais. Para essa meta, a próxima rodada precisa de uma matriz de casos reais com total/resultado, sem ignorar autenticação, isolamento de dados e integridade das gravações. Falha crítica nesses itens bloqueia homologação mesmo que oito de dez telas abram.

## Reproduzir

`pnpm test` — smoke e regressões sem banco.
`pnpm run mobile:sync` — build dos bundles e cópia para Android.
`pnpm run test:package` — análise HTML/CSS/JS/TS e comparação SHA-256 fonte/dist/Android, sem arquivos administrativos/fixtures no pacote.
`pnpm run test:ui` — servidor isolado 127.0.0.1:4173, dados fictícios, conexões externas bloqueadas.

O servidor de teste não é a aplicação real integrada. Não distribuir tests/ como parte de dist.

As orientações de Supabase/segurança PostgreSQL influenciaram as correções de retorno das escritas, titularidade, configuração pública e desenho transacional; a execução SQL foi deliberadamente reservada à fase seguinte. Referências primárias: [changelog Supabase](https://supabase.com/changelog), [Storage e políticas](https://supabase.com/docs/guides/storage/security/access-control), [eventos Auth](https://supabase.com/docs/reference/javascript/auth-onauthstatechange).
