# Health365

HTML/CSS/JavaScript puro + Supabase + Capacitor/Android. A interface web continua compartilhada com o aplicativo.

## Estado atual — 30/08/2026

Leia primeiro [o pacote SQL e a ordem de execução](supabase/sql/README.md),
[os resultados da etapa SQL](docs/SQL-HEALTH365-ETAPA-1.md) e [o contrato para o banco](docs/CONTRATO-BANCO-HEALTH365.md).

O código foi revisado e testado localmente com dados simulados. Isso **não homologa** o Supabase real, RLS, envio de push ou Android.
O projeto exclusivo configurado é `qvlrehdgsdlpgjyhllbc`. Nenhum outro projeto está no escopo.

**Não executar a migration antiga.** O instalador revisado é `supabase/sql/01-instalar-health365.sql`.
42 cenários SQL passaram em PostgreSQL temporário, encerrado e removido após os testes.
Não há banco local utilizado pelo aplicativo nem alterações em Supabase hospedado.
A instalação real depende do preflight e da aceitação das regras documentadas de streak/fuso.

## Organização

- HTMLs na raiz: preservam URLs e links.
- `assets/js/core`: configuração, Auth, datas, validações e avatar.
- `assets/js/auth`: login, cadastro e recuperação.
- `assets/js/pages`: dashboard, perfil, onboarding, histórico, relatórios, atividade e contato.
- `assets/js/features`: streak e push web.
- `src`: entradas de bundles e diagnóstico Capacitor Device.
- `scripts`: build; `tests`: verificações automatizadas e servidor de UI isolado.
- `supabase/sql`: diagnóstico, instalador revisado e conferência para execução manual.
- `supabase/migrations`: referência histórica, não executar; `supabase/functions`: Edge Function não implantada.
- `android`: projeto nativo; `dist`: cópia gerada da aplicação web.
- `docs`: decisões, contratos e limites da validação.

Não editar manualmente bundles de `assets/vendor`, `assets/js/mobile`, `dist` ou os assets Android.

## Desenvolvimento e verificação

Requisitos: Node >= 22.18 e pnpm indicado no package.json. Para compilar Android: JDK 21 e SDK compatível com o projeto.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm run test:sql
pnpm run mobile:sync
pnpm run test:package
pnpm run test:ui
```

`test:ui` abre um servidor em http://127.0.0.1:4173 que usa dados fictícios, substitui o SDK e bloqueia conexões externas.
Não testa autenticação/banco reais. Não distribuir `tests/`.
`test:sql` exige binários PostgreSQL instalados; cria uma instância temporária com dados fictícios,
sem usar contas Supabase. Ver o relatório SQL para requisitos e limites dessa validação.

Para servir a aplicação real, publique **somente dist/** em HTTPS. Não sirva a raiz inteira publicamente: ela pode conter arquivos locais de configuração, exports e scripts administrativos.

## Configuração e segurança

- Configuração pública: `assets/js/core/config.js`, propriedade `supabasepublishablekey`.
- Nunca incluir service role, senha do banco, CRON_SECRET, VAPID privada ou tokens em HTML/JS/assets/ZIPs compartilhados.
- Avatares públicos; demais dados de perfil e saúde privados.
- Auth redirects, Storage, grants e RLS devem ser configurados e testados no projeto correto na próxima etapa.
- A chave VAPID pública existente não comprova que o novo projeto tem o par privado correto.
- A Edge Function agora exige `WEB_PUSH_ALLOWED_HOSTS`, além de VAPID e credenciais de backend; consultar o contrato antes de deploy.
- Push atual é web. Push Android, GPS nativo/background, deep links e exportação nativa permanecem pendentes.
- Recuperação pelo app exibe orientação para usar a versão web enquanto o retorno por deep link não estiver implementado.

## Próximas etapas

0. Revisão local e contratos: relatório atualizado em docs.
1. SQL preparado e testado em cluster descartável; conferir as regras no relatório.
2. Preflight → instalação manual → conferência no projeto Health365; só depois integrar o site.
3. Testar fluxos reais e isolamento entre duas contas; depois homologar no Android.

[COMECE-AQUI.md](COMECE-AQUI.md) mantém o histórico de transferência. ZIPs antigos não refletem automaticamente esta revisão.
