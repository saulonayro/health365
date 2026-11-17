# Backend hospedado — Prisma

Projeto autorizado: `qvlrehdgsdlpgjyhllbc` (Health365). Função separada de
`submit-contact`. O nome técnico `prisma-test` foi preservado para não trocar o
endpoint existente. A interface oficial e o APK agora usam esse backend HTTPS.

Fontes: `index.ts`, `server/assistant.mjs`, `server/prisma-store.mjs` e
`server/prisma-gateway.mjs`. `deploy.js` é um bundle sem segredos, gerado por:

```powershell
node node_modules/esbuild/bin/esbuild supabase/functions/prisma-test/index.ts --bundle --format=esm --platform=neutral --outfile=supabase/functions/prisma-test/deploy.js
```

Instalar uma única vez os scripts aditivos `04-prisma.sql` e
`05-prisma-limits.sql`, após `01-instalar-health365.sql`. Nunca executar o
fixture de testes no Supabase real. O orçamento remoto é global: 30 chamadas
ao dia UTC, 5 por minuto e uma reserva em andamento, com expiração de 90 segundos.
`06-prisma-retention.sql` define o padrão autorizado de 90 dias, preservando
escolhas existentes. `07-prisma-cleanup-cron.sql` está preparado, NÃO ativado.

Secrets necessários: `GROQ_API_KEY` e `GROQ_FREE_TIER_CONFIRMED=true`.
A chave Groq não é incluída no bundle, site, APK ou Git. As chaves administrativas
do ambiente são usadas somente nas duas RPCs do orçamento. Perfil e memória são
consultados com o JWT verificado da pessoa e sujeitos a RLS.

Manter a verificação JWT da plataforma ligada. Todas as operações usam a sessão
da conta Health365; o handler também consulta Auth antes de acessar dados.
Origens aceitas no teste: localhost/127.0.0.1 na porta 5500, `https://localhost`
e `capacitor://localhost`, além de `https://health365-homologacao.pages.dev`. Não aceita destinos arbitrários fornecidos pelo cliente.

Rotas: GET `/status`; POST `/chat`, `/preferences`, `/settings`, `/history`,
`/clear`, `/activity`. Enviar Authorization Bearer da sessão e JSON. Configurações
e histórico estão ligados a `pages/preferencias.html` e `pages/prisma.html`.
O protótipo local antigo é independente e não é empacotado no Android.

Memória, compartilhamento do resumo e inatividade vêm desligados. O cliente não
fornece user_id; o dono é derivado de Auth. Histórico limitado a seis pares recentes.
Somente `useMemory=true` com requestId UUID e `personalize=true`, respectivamente,
permitem enviar memória e resumo para a Groq, após os opt-ins correspondentes.
Perguntas barradas pela triagem não são gravadas ou enviadas ao fornecedor.

## Pendências de homologação

- Segredo salvo no Supabase, sessão e resposta casual real validadas em 05/10/2026.
  A credencial vence em 04/11/2026; substituir pelo cofre, nunca pelo frontend.
- Interface de preferências e consentimento por pergunta implementada; padrão de
  90 dias confirmado. Remoção física periódica **ainda não está agendada** e aguarda
  confirmação. Filtro de leitura não equivale a apagar fisicamente.
- Alarme local Android de inatividade implementado, ainda sem teste de entrega
  física. A RPC de reserva para web **não envia notificações**; não há novo cron
  web ativo. Não anunciar push remoto de inatividade como concluído.
- Testar com duas sessões reais, revogação de consentimento, Android e falhas de rede.
- UI integrada e APK debug gerado como candidato; não release assinada para loja.
  Ver `docs/SEGURANCA-E-PRIVACIDADE.md` para limites atuais. A extensão 13 acrescenta resumo revisável e histórico sem prazo, sem ativar cron.

Verificação local: `pnpm test` e `node tests/sql/prisma.mjs`. O segundo comando
cria um PostgreSQL descartável, sem credenciais ou usuários reais.
