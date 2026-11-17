# Health365

Aplicativo de acompanhamento de hábitos para web e Android: sono, calorias ingeridas, atividade física, hidratação e sequência. A Prisma oferece apoio educativo, conversa e ferramentas revisáveis; não substitui profissionais de saúde nem estabelece meta calórica.

## Desenvolvimento

Node e pnpm: versões em `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm test:ui
pnpm build:mobile
pnpm mobile:sync
pnpm test:package
```

`test:ui` abre um servidor isolado em `http://127.0.0.1:4173`: dados fictícios, sem Supabase ou Groq. Não confundir a prévia com homologação real. `build:mobile` só prepara arquivos; não publica servidor nem gera APK por si só. APK atual de teste fica em `exports/` (ignorado pelo Git).

## Validação automatizada

`pnpm verify:ci` executa smoke, testes JS/JVM, 11 suítes SQL locais (incluindo backup/restauração), build mobile, cópia de assets Android e build web. É o mesmo roteiro de `.github/workflows/validate.yml`, acionado em PRs, push no `main` ou manualmente, **depois que o workflow for enviado ao GitHub**. Não publica nem usa credenciais de produção. O runner Windows descartável instala PostgreSQL 18 e usa JDK 21; localmente instale os pré-requisitos antes de executar. Instalação das dependências usa lockfile congelado.

O roteiro recria `dist/`, bundles gerados e a cópia pública Android; não execute junto com outro build. Não compila Gradle/APK nem comprova sensores físicos ou UI em todos os telefones. O tempo limite do job é de 30 minutos. Verifique a primeira execução no GitHub antes de considerar a automação aprovada remotamente; este arquivo não configura proteção de branch.

`pnpm build:web` prepara o site Cloudflare. `node tests/integrity.mjs --web` confere esse pacote; `--mobile` confere o `dist/` mobile antes da cópia. Sem argumento, `pnpm test:package` identifica o perfil de `dist/` e confere também os assets Android. A única imagem antiga removida do site está explicitada em `scripts/public-package.mjs`; nenhuma outra ausência ou alteração de asset é ignorada. Cabeçalhos e 404 da web também são verificados.

## Organização

| Pasta | Responsabilidade |
|---|---|
| `pages/` | Rotas HTML do produto |
| `assets/` | CSS, scripts públicos, ícones e bundles distribuídos |
| `src/` | Fontes React da Prisma, leitores e integrações nativas compiladas |
| `server/` | Regras de IA e contato; nunca distribuir no frontend |
| `supabase/sql/` | Instalação manual e extensões revisadas |
| `supabase/functions/` | Entradas e bundles das Edge Functions |
| `supabase/migrations/` | Migrações incrementais identificadas, não usar db push indiscriminado |
| `supabase/legacy/` | SQL histórico, não executável como roteiro atual |
| `android/` | Aplicativo de telefone, núcleo compartilhado e Wear OS |
| `scripts/`, `tests/` | Build e testes de unidade, integração, SQL e UI |
| `deploy/cloudflare/` | Cabeçalhos e configurações da hospedagem |
| `docs/` | Guias mantidos e materiais acadêmicos separados |
| `prototipos/assistente/` | Harness de IA ainda usado pelos testes, não é a interface oficial |
| `dist/`, `exports/`, `backups/` | Saídas geradas ou cópias locais, ignoradas pelo Git |

## Referências mantidas

- [Comece aqui](COMECE-AQUI.md): orientação de manutenção e publicação.
- [Banco e implantação](supabase/sql/README.md): ordem obrigatória e projeto exclusivo.
- [Contrato do banco](docs/CONTRATO-BANCO-HEALTH365.md).
- [Segurança e privacidade](docs/SEGURANCA-E-PRIVACIDADE.md).
- [Backup e restauração](docs/BACKUP-E-RESTAURACAO.md): roteiro mantido, ensaio real aprovado e limites de recuperação.
- [Integração Wear OS](docs/WEAR-OS-INTEGRACAO.md).
- [Interface](DESIGN.md) e [contratos de experiência](UX-CONTRACT.md).
- [Materiais acadêmicos](docs/academico/README.md).

Homologação web: https://health365-homologacao.pages.dev . Supabase exclusivo `qvlrehdgsdlpgjyhllbc`. Não alterar outros projetos. Chaves administrativas, arquivos `.env`, credenciais e assinatura Android nunca devem ir para o Git, site ou APK.
