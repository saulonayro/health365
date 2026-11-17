# Manutenção do Health365

Este é o ponto de entrada atual, substituindo os relatórios de execução antigos. O código local pode estar à frente da hospedagem e do último APK: build, publicação web, função remota, migração e APK são operações diferentes.

1. Leia `README.md`, `DESIGN.md`, `UX-CONTRACT.md` e `docs/SEGURANCA-E-PRIVACIDADE.md`.
2. Confira `git status` antes de alterar arquivos. Não descarte alterações existentes.
3. Use as versões de Node/pnpm do projeto e execute `pnpm test`.
4. Para SQL, leia `supabase/sql/README.md`. Testes usam PostgreSQL descartável e nunca `DATABASE_URL` de produção.
5. Para interfaces, execute `pnpm test:ui`. A prévia tem aviso de dados fictícios e não comprova uma sessão real.
6. Gere bundles com `pnpm build:mobile`, sincronize com `pnpm mobile:sync` e confira `pnpm test:package` antes de compilar Android.
7. Homologue web e telefone separadamente. Não anuncie simulação do relógio como precisão de sensores físicos.
8. Para a validação estrutural completa, execute `pnpm verify:ci`, sem outro build concorrente. O workflow só passa a rodar no GitHub após commit/push; não há publicação automática.
9. Para recuperação, leia `docs/BACKUP-E-RESTAURACAO.md`. `pnpm test:restore` usa fixtures locais; `--restore` é operação remota protegida, e o destino atual já está ocupado. Não esvaziá-lo para repetir testes.

## O que preservar

O sono é um temporizador por timestamps, não detecção automática. Treinos/GPS/relógio não podem duplicar minutos da mesma sessão. Simulações ficam fora das metas reais. Calorias ingeridas e gastas são registros distintos; alimentação não pontua sequência nem recebe meta calórica. A sequência usa duas das três metas de sono, exercício e água a pelo menos 70%.

A Prisma exige autorização por mensagem para Groq e autorização específica para contexto. Histórico sem prazo não significa enviar todo o histórico. O resumo revisável pertence à conta e não deve ser inferido como verdade clínica. Não ativar cron de exclusão sem conferir a nova regra e autorização de implantação.

Documentação histórica útil ao artigo está em `docs/academico/`. Anotações de execução e builds substituídos não são contratos do produto. Backups locais foram preservados e não substituem backups/restauração do banco hospedado.
