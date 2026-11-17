# Banco do Health365 — roteiro mantido

Destino exclusivo: `qvlrehdgsdlpgjyhllbc`, conexão conta saulo. Confirmar o identificador no painel antes de qualquer escrita. Não usar `db push` sobre esta instalação manual nem executar o instalador novamente no projeto existente.

## Instalação limpa

Somente em projeto vazio e com autorização própria: `00-preflight.sql` → `01-instalar-health365.sql` → `02-verificar-estrutura.sql` (somente leitura). O núcleo tem oito tabelas e 20 políticas `health365_*`; contato não concede INSERT direto a clientes.

Para instalar o produto completo, aplicar uma única vez as extensões abaixo e a migração incremental de unificação alimentar. O núcleo sozinho não oferece Prisma, refeições, treinos ou contato protegido completo.

| Ordem | Arquivo | Uso |
|---|---|---|
| 1 | `04-prisma.sql` | Preferências, conversas e RPCs da Prisma |
| 2 | `05-prisma-limits.sql` | Orçamento global do teste de IA |
| 3 | `06-prisma-retention.sql` | Padrão de 90 dias sem alterar escolhas existentes |
| 4 | `07-treinos-semanais.sql` | Cronograma por conta |
| 5 | `08-treinos-realizados.sql` | Sessões e crédito idempotente |
| 6 | `09-carga-treinos.sql` | Carga informada pelo usuário |
| 7 | `10-calorias-refeicoes.sql` | Registro unificado de refeições |
| 8 | `11-relogio-wear-os.sql` | Dispositivos/sessões do relógio e proteção contra sobreposição |
| 9 | `../migrations/20261015213343_unify_nutrition.sql` | Sequência sem alimentação; duas de três metas |
| 10 | `12-seguranca-contato.sql` | **Obrigatório para contato:** ACL fechada, quota atômica e índice GPS |
| 11 | `13-prisma-memoria-revisavel.sql` | Histórico sem prazo e resumo revisável independente |

Depois de 12, publicar `submit-contact` usando o bundle gerado de seu `index.ts`, com verificação JWT da plataforma desligada **somente nessa função pública**, pois ela atende visitantes e valida Turnstile no servidor. Secrets: `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `TURNSTILE_SECRET_KEY`, apenas no servidor. O frontend deve enviar `nome`, `email`, `mensagem`, `turnstileToken`; dono vem de Auth, nunca do formulário. Quota global: cinco envios por minuto, 30 por hora; excedentes recebem 429. O orçamento é separado da IA.

Publicar `prisma-test` com `verify_jwt=true` após 13. Usar `node scripts/build-prisma-backend.mjs` para gerar ambos os bundles. A API usa JWT do usuário para perfil/memória; credencial administrativa serve somente ao orçamento. Manter `health365_private` fora dos schemas expostos na Data API.

## Projeto existente

01/03–11 já compõem o histórico da instalação; conferir migrations/catálogo, não reaplicar arquivos por número. A migração de sequência foi publicada em 19/10/2026 como `20261019202902_fix_streak_nutrition_rule_v2` (equivalente à migração local identificada acima). Extensões 12/13 foram aplicadas pelo SQL Editor do Health365 em 19/10/2026 após testes e conferência dos contratos. Catálogo confirmou quota restrita ao servidor, RLS administrativa, índice GPS, resumo e retenção 0/30/90. Aplicação manual, sem registro automático pelo db push; não reaplicar. Prisma v12 e submit-contact v5 publicadas. TURNSTILE_SECRET_KEY foi adicionada pelo operador ao cofre; teste HTTP confirmou bloqueio de pedidos inválidos sem gravar contatos. Envio legítimo com desafio real ainda exige homologação própria. A interface nova ainda é local: não confundir publicação do backend com atualização web/APK.

`03-atualizar-hidratacao.sql` atende apenas instalações antigas sem hidratação. O SQL em `../legacy/` é histórico e não é roteiro de instalação. A pasta migrations não é uma reprodução automática completa do banco manual.

## Exclusão e avatares

`07-prisma-cleanup-cron.sql` permanece **preparado, não ativado**. Requer 13: retenção 0 é sem prazo, resumo não expira, apagar tudo continua ação explícita do dono. Não executar o arquivo inteiro só para testar.

O bucket `avatars` ainda é público por compatibilidade com APKs existentes. Não mudar para privado isoladamente. A transição exige resolver URL assinada nos consumidores e atualizar o app; roteiro em `docs/SEGURANCA-E-PRIVACIDADE.md` na raiz do projeto.

## Testes

`../migrations/20261117000100_activity_background.sql` prepara conclusão com duração ativa e cancelamento atômico da atividade. Aplicada via conector apenas ao projeto de homologação `qvlrehdgsdlpgjyhllbc` em 2026-11-17 (registrada remotamente como `20261117153315_activity_background`); não aplicada à produção. Usa nomes RPC exclusivos, preserva o RPC antigo de quatro argumentos e inclui guards MFA/sessão quando as extensões correspondentes estiverem instaladas. Schema e contagens foram conferidos após aplicar; rastreamento com GPS em aparelho real ainda requer teste físico. Testes: `node tests/sql/database.mjs`.

`19-amizades-privadas.sql` é **local, preparado e não aplicado**. Exige 01–17 compatíveis; se o 18 estiver instalado, preserva sua exportação ao compor dados de amizades. Código privado de 24h, apelido separado, pedido/aceite e lista privada, sem diretório por nome/e-mail ou compartilhamento de saúde. Flag `friends_config.enabled=false`, RLS e ausência de grants diretos; RPC autenticada aplica guards de MFA/sessão, idempotência, quotas e transições. Rotação/revogação é versionada, bloqueios guardam apelido daquele momento e a exportação não revela códigos/hashes/UUID Auth alheio. Sem CLI disponível, este arquivo não é apresentado como migração remota aplicada. Não reaplicar nem ativar isoladamente: seguir `docs/COMUNIDADE.md`, inclusive requisitos operacionais para menores. Teste em cluster descartável: `node tests/sql/friends.mjs`.

`18-sequencia-restauracao.sql` é uma extensão **local, não aplicada**: exige sequência v2 + 14/16; oferece três restaurações gratuitas por mês, somente um dia perdido por uso, sem métricas fictícias. Mantém livro privado, idempotência e exportação pessoal. Não reaplicar. Regra, janela, semântica de `last_success_date`, compatibilidade e liberação: `docs/SEQUENCIA-E-MASCOTE.md` na raiz. Teste isolado: `node tests/sql/streak-recovery.mjs`.

Extensões **14/15 permanecem locais**. `14-conta-privacidade.sql` adiciona controles de conta, favoritos, exportação/feedback e guard MFA sem ativar fatores ou tornar fotos privadas. `15-avatares-privados.sql` é uma ativação operacional separada, protegida e bloqueada até confirmar distribuição dos clientes compatíveis. Ordem e limites: `docs/CONTROLES-DA-CONTA.md` na raiz. Publicar backend Prisma compatível antes do 14 e depois a web; não reaplicar funções antigas que removam os guards.

`16-sessoes-da-conta.sql` também permanece local: após o 14, adiciona consulta mínima de sessões do próprio usuário, encerramento individual e guard de sessão existente nos dados protegidos. Exige o FK gerenciado de refresh tokens em cascata e permissões do dono da extensão; não altera ACL/estrutura do Auth. Encerrar demais acessos usa o endpoint oficial Auth no cliente. Não executar o 15 como dependência, não encerrar sessões reais durante conferência de metadados e não reaplicar a definição antiga de mfa_allowed depois do 16. Verificação: `node tests/sql/account-sessions.mjs`.

`node tests/sql/security.mjs`, `node tests/sql/prisma.mjs`, `node tests/sql/database.mjs`, `node tests/sql/calories.mjs`, `node tests/sql/streak.mjs` e `node tests/sql/watch.mjs` usam cluster descartável em loopback, sem usuários reais. Não executar `tests/sql/platform-fixture.sql` no Supabase. Metadados de RLS/grants não substituem teste HTTP, duas sessões reais e restauração de backup.
