# Supabase do Health365

Projeto exclusivo: `qvlrehdgsdlpgjyhllbc` — https://qvlrehdgsdlpgjyhllbc.supabase.co . Não usar contas/projetos de terceiros.

O roteiro atual está em [supabase/sql](../supabase/sql/README.md). A instalação é manual e incremental: não executar novamente `01-instalar-health365.sql` num banco preenchido e não aplicar SQL histórico de `supabase/legacy/`.

O frontend recebe somente URL e publishable key de `assets/js/core/config.js`. `service_role`, secrets, senha do banco, tokens de gestão e chave Groq são exclusivos do backend/cofre; nunca devem entrar em HTML, JavaScript público, APK, logs ou Git.

Dados por conta usam RLS; a view de calorias usa security invoker. `health365_private` deve continuar fora dos schemas expostos na Data API. Os endpoints administrativos não podem receber execução pública.

Auth Google/Turnstile: [guia específico](CONFIGURAR-GOOGLE-TURNSTILE.md). Manter origens e redirects locais/APK e `https://health365-homologacao.pages.dev`; nenhuma origem arbitrária do cliente deve virar configuração administrativa. Não trocar chaves ou configurações de outro projeto.

Leia também [segurança e privacidade](SEGURANCA-E-PRIVACIDADE.md), incluindo limites do plano Free, transição dos avatares, histórico permanente e rotina de retenção ainda desativada. Publicar o frontend não publica automaticamente banco ou Edge Functions.
