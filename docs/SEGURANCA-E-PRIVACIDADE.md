# Segurança, privacidade e operação

## Revisão dos 20 itens do vídeo — 14/11/2026

Revisão de fonte atual, não atestado de produção nem garantia de proteção total. O vídeo citado pelo autor é uma lista genérica; controles existentes foram verificados, não duplicados com implementações próprias de criptografia/Auth.

| Item | Estado e limite da evidência |
|---|---|
| 1. Esconder API keys | Segredos de Edge em ambiente servidor; configuração pública usa publishable key. Arquivos privados não entram no pacote. Não houve rotação. |
| 2. Secrets no Git | Fonte atual pesquisada sem segredo confirmado. Histórico Git não foi integralmente auditado nem reescrito; caso apareça vazamento, revogar primeiro. |
| 3. Public key DB | Publishable/anon não é segredo nem substitui autorização. Nenhuma service role no cliente inspecionado. |
| 4. RLS | Instaladores e testes de isolamento por conta; conferir versão/configuração efetiva no Supabase antes de liberar funcionalidades novas. |
| 5. Criptografia | Clientes usam HTTPS e backup usa scrypt/AES-GCM. Proteção de disco, cofre, recuperação e configurações do provedor precisam de conferência operacional. |
| 6. Auth server-side | Auth + RLS/RPC/MFA/sessão no servidor; redirecionamento de página não é autorização. |
| 7. Restringir acesso | Grants mínimos e funções privadas; Comunidade não concede papel de moderação pelo navegador. |
| 8. Mass assignment | Campos/RPCs explícitos; novos testes rejeitam owner/state/achievement injetados na Comunidade. |
| 9. Cookies | SDK usa sessão persistida no cliente, não cookie de sessão próprio a que se possa adicionar HttpOnly. XSS/dispositivo comprometido continuam riscos. |
| 10. Hash de senhas | Responsabilidade do Supabase Auth; nenhum armazenamento próprio de senha em texto ou hash do lado cliente. |
| 11. Rate limit | Auth plataforma, orçamentos de contato/Prisma e nova quota transacional da Comunidade. Bloqueio progressivo customizado depende de recurso/plano já documentado, não de contador local contornável. |
| 12. Bots | Turnstile no login/contato, checado no servidor conforme contrato existente. Comunidade exige conta e revisão; não promete eliminar bots ou abuso distribuído. |
| 13. Queries parametrizadas | Consultas/RPCs com argumentos vinculados; identificadores dinâmicos fixos/quotados nos fluxos revisados. |
| 14. Inputs | Limites de tamanho, tipos e campo allowlist; testes de texto, arquivo e JSON. |
| 15. Vazamento de conteúdo | Interpretado como prevenção. Projeção pública mínima e consentimento separado; avatar público anterior permanece pendência abaixo. |
| 16. Uploads | Tipos/tamanhos limitados, leitores locais restritos. Comunidade inicial não recebe imagens; PNG é criado no dispositivo. |
| 17. Respostas mínimas | Feed não devolve UUID Auth, contatos, perfil privado ou saúde; reports privados. Demais APIs têm respostas delimitadas. |
| 18. Headers | Build Cloudflare inclui headers existentes e prévia local usa CSP/nosniff. Conferência HTTP live e endurecimento CSP de todas as rotas continuam separados. |
| 19. HTTPS | URLs externas e esquema Android HTTPS; nenhuma desativação de TLS foi feita. Verificar redirecionamentos/headers no domínio publicado. |
| 20. Dependências | Capacitor Android/core/CLI 8.5.1, PostCSS 8.5.23 e patches transitivos compatíveis instalados. Audit caiu de 20 para 3 avisos: zero high/critical; uuid/glob/minimatch moderados no toolchain ainda exigem atualização compatível do mantenedor. Não foram suprimidos. |

O servidor isolado `tests/ui-server.mjs` foi corrigido para validar Host loopback/porta, rejeitar segmentos privados e revalidar caminho canônico/allowlist após realpath. Testes usam apenas marcadores sintéticos e junctions temporários, nunca conteúdo de `.env`. Não é evidência de vazamento na hospedagem.

O advisory de Capacitor [GHSA-rvm3-566m-v7fv](https://github.com/ionic-team/capacitor/security/advisories/GHSA-rvm3-566m-v7fv) exige recompilação e redistribuição do app: atualizar o código local não corrige APKs já instalados. Gradle foi regenerado para a nova resolução pnpm; a compilação Java Android/Wear foi testada com JDK 21. Teste instrumental do WebView e compartilhamento em telefone continuam pendentes.

Comunidade: ver [contrato de liberação](COMUNIDADE.md). Não ativar o mural público de menores ou conceder moderação antes dos critérios de aprovação. Não houve deploy, alteração de permissões live, rotação de segredos ou postagens reais nesta revisão.

### Conferência online ao final da revisão

Com acesso reautenticado ao Health365, catálogo confirmou: `memory_summary` já existe; `account_capabilities`, guard de MFA/sessão e Comunidade ainda não existem; bucket `avatars` permanece público. O usuário confirmou o e-mail de login a cadastrar como moderador, apesar do nome de perfil diferente. Nenhuma credencial foi solicitada ou alterada.

Advisors de saúde: sem avisos. Segurança: proteção contra senhas vazadas desativada e quatro informações de RLS sem política nos recursos de serviço; não abrir políticas permissivas para silenciar esses avisos. O inventário também sinalizou RLS desligado em `health365_private.calorias_operacoes`: a conferência efetiva de ACL negou SELECT/INSERT/UPDATE/DELETE a anon e authenticated (anon nem possui USAGE no schema). Portanto, não foi confirmado o alegado acesso irrestrito ao cliente; RLS adicional pode ser avaliado como defesa em profundidade, sem transformar a tabela privada em tabela de usuário. Índices sem uso não foram removidos.

A tentativa de instalar o conjunto 14/16/17 e cadastrar o moderador, mantendo `enabled=false`, foi recusada pelo controle de risco antes da execução. O motivo é o impacto amplo de reescrever funções privilegiadas, adicionar políticas restritivas e exigir sessão/JWT compatível em todas as contas. A consulta posterior confirmou a ausência desses objetos. Não contornar o bloqueio por SQL Editor/execute_sql; publicação exige aprovação específica e homologação de compatibilidade do fluxo Auth real. A autorização genérica para editar o banco não foi tratada como aprovação dessa mudança ampla pelo mecanismo de segurança.

Revisão de 20/10/2026, exclusivamente Health365 (`qvlrehdgsdlpgjyhllbc`). Este guia não garante ausência de vulnerabilidades.

## Controles confirmados

As tabelas públicas de dados pessoais têm RLS. Anônimos não recebem leitura de métricas, perfis, GPS, conversas, refeições, treinos ou sessões do relógio. As políticas autenticadas limitam acesso ao dono. A view de calorias é `security_invoker`. RPCs derivam o dono de Auth e limitam campos de escrita; implementações privilegiadas têm caminho de pesquisa fixo. Manter `health365_private` fora da Data API.

Tabelas de orçamento e avisos sem políticas de cliente são intencionais: não criar política permissiva só para remover avisos informativos do advisor. Índice sem uso observado também não autoriza sua remoção.

O instalador de contato foi alinhado ao serviço: sem INSERT direto por anon/authenticated, incluindo ACLs de coluna. O endpoint verifica Turnstile no servidor, hostname conhecido e quota transacional (5/minuto, 30/hora globais), separada da IA. Identidade, quando há sessão, vem de Auth. Campos extras de dono/status e textos brutos excessivos são recusados. A quota pode bloquear visitantes legítimos durante abuso e não elimina todo risco de indisponibilidade.

## Memória da Prisma

Manter autorização por pergunta e opt-ins da conta. Histórico oferece 30/90 dias ou sem prazo (`retention_days=0`), sem alterar escolhas existentes silenciosamente. Sem prazo vale até exclusão pelo usuário/conta; não promete armazenamento eterno ou backup.

`memory_summary` é um resumo de até 1.200 caracteres escrito/revisado pelo usuário em Configurações da Prisma. Não há resumo automático oculto ou inferência clínica. Permanece após expiração das conversas temporárias e só é enviado com `useMemory` e os consentimentos necessários. A IA recebe resumo e até seis interações recentes, não o histórico completo. Guardar conversas não significa consultar todas elas.

Apagar só o resumo: deixar o campo vazio e salvar. Apagar conversas e resumo: confirmação explícita, remoção definitiva e invalidação de respostas pendentes pelo epoch. O resumo não deve reintroduzir conteúdo apagado. Revogar memória impede uso, mas não apaga conteúdo sem ação explícita.

**Cron de exclusão não foi ativado.** Preparado em `07-prisma-cleanup-cron.sql`, com pré-requisito 13; o DELETE ignora retenção 0 e não toca no resumo. Filtro de leitura não equivale a remoção física. Ativação exige implantação compatível e autorização operacional para a exclusão definitiva.

## Fotos de perfil: transição pendente

`avatars` limita 5 MiB/JPEG/PNG/WebP; escrita e metadata são por pasta do dono. Mas a imagem ainda pode ser lida por URL pública. Isso não expõe automaticamente profiles, porém a foto não é privada.

Não mudar `storage.buckets.public` isoladamente: APKs existentes usam URLs públicas. Preparar a próxima versão com resolvedor compartilhado em `data-utils.js`, para Início, Perfil, Histórico, Relatórios e onboarding: extrair só caminho do próprio projeto/pasta, usar `createSignedUrl` com JWT do dono e prazo curto, placeholder em erro. Nunca persistir URL assinada ou registrá-la em logs. A referência canônica identifica o objeto, não autoriza sua leitura.

Antes da troca: testar duas contas e leitura anônima HTTP, upload/remover, cache, troca de conta durante carregamento, temas, web e novo APK físico. Distribuir versão compatível antes de tornar o bucket privado. URLs antes públicas podem estar em caches externos: não prometer revogação retroativa completa. A troca não foi aplicada nesta revisão.

## Limites operacionais

### Login: proteção gratuita de 20/10/2026

Autorização específica do usuário para manter o plano gratuito e reforçar CAPTCHA/limites nativos. Conferido no painel do projeto Health365: plano Free, Turnstile habilitado no Auth. Somente o campo de limite de tokens foi reduzido de 150 para 60 requisições por IP por 5 minutos; valor 60 persistiu após recarregar. Cadastro/outros acessos e verificações permanecem em 30/5 minutos. Encaminhamento de IP permaneceu desligado; não foi alterado segredo, provedor, sessão ou outro projeto.

O campo do painel chamado **Rate limit for token refreshes** regula o endpoint `/auth/v1/token`, incluindo senha, refresh, ID token Google e PKCE, conforme documentação atual. Algoritmo token-bucket permite rajadas, normalmente até 30; **60/5 min não significa seis senhas erradas bloquearem uma conta nem uma janela rígida**. IP compartilhado pode afetar usuários legítimos, e IPs distribuídos reduzem a eficácia desse controle. Se houver 429 em uso normal, revisar telemetria e dimensionamento; o valor anterior era 150. Não testar o limite com rajadas em produção.

O hook nativo Password Verification Attempt necessário para personalizar 5 erros → 30s → 1min → 5min só está disponível em Teams/Enterprise, não no Free/Pro. Não houve contratação ou implementação de proxy contornável. A tela passa a exigir CAPTCHA não vazio, reconhecer 429/captcha_failed e manter o botão ocupado até reiniciar o desafio; mensagens não distinguem e-mail inexistente de senha errada, nem exibem erro bruto do perfil. Não há armazenamento local de senha/contador ou bloqueio remoto permanente.

Conferência direta do endpoint real em 20/10/2026: CAPTCHA ausente, vazio e falso foram recusados com HTTP 400 e motivo CAPTCHA, sem emissão de sessão, usando somente identidade fictícia em domínio `.invalid` e senha aleatória. O servidor usa o formato legado de erro (campo `msg` e código numérico); a interface também reconhece esse motivo sem exibir a resposta bruta. Não houve rajada para disparar 429 em produção. No navegador isolado, CAPTCHA ausente produziu zero chamadas fictícias; 429 mostrou aviso recuperável; sucesso simulado abriu o Dashboard. Testes de autenticação/formulários: 38 aprovados. A suíte geral conserva duas falhas anteriores de marca/data do catálogo, fora desta correção; a auditoria literal conserva os 48 alertas já triados no contrato UX. Não declarar homologação completa do site a partir desses resultados.

Fontes: [limites do Auth](https://supabase.com/docs/guides/auth/rate-limits), [CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha), [hooks e planos](https://supabase.com/docs/guides/auth/auth-hooks), [códigos de erro](https://supabase.com/docs/guides/auth/debugging/error-codes). Verificações locais e empacotamento não publicam a nova mensagem no Cloudflare nem atualizam APKs. Login real bem-sucedido com CAPTCHA depende de ação humana; não coletar senha pelo chat.

- Plano Free não permite leaked-password protection; exige Pro ou superior. Não houve contratação. Fonte: https://supabase.com/docs/guides/auth/password-security . CAPTCHA não substitui esse controle.
- O backup manual criptografado teve restauração lógica real aprovada em projeto isolado em 20/10/2026 UTC (19/10 no horário de Brasília): 52 tabelas, contagens e isolamento por conta conferidos. Isso não configura backup automático nem recupera avatares, segredos e serviços externos. Falta manter uma cópia externa protegida e completar o plano de recuperação do serviço; backup do código não basta. Ver [roteiro de recuperação](BACKUP-E-RESTAURACAO.md). Revisar MFA administrativo, permissões de organização e rotação/expiração de segredos no cofre.
- Documentação anterior registra vencimento de credencial Groq em 04/11/2026: conferir no provedor/cofre, sem expor valor no frontend/chat.
- Testar sessões expiradas, duas contas reais e HTTP/Storage em homologação. RLS não protege chave administrativa vazada ou dispositivo comprometido.
- Simulações de relógio não atestam precisão de BPM, gasto energético ou origem criptográfica do sensor físico.
- Código local, migrações, site e APK têm ciclos separados. Confirmar versões antes de anunciar disponibilidade.

## Verificações reproduzíveis

`pnpm test`, `node tests/sql/security.mjs`, `node tests/sql/prisma.mjs` e demais scripts SQL; `pnpm build:mobile`, `pnpm mobile:sync`, `pnpm test:package`. `pnpm test:restore` ensaia a restauração com fixtures locais. `pnpm verify:ci` reúne os testes, SQL, builds e integridade web/Android no mesmo roteiro do GitHub. Testes SQL usam cluster descartável em loopback, sem credenciais do serviço. Evidências temporárias ficam fora do repositório.

## Backup manual criptografado

Em terminal local interativo, na raiz do projeto: `node scripts/database-backup.mjs --backup`. Requer os binários PostgreSQL 18 já instalados em `C:/Program Files/PostgreSQL/18/bin`. O destino é fixo: somente Health365, pelo session pooler, com certificado e hostname verificados e sessão somente leitura. Não aceita senha em argumentos ou `.env`: a digitação é oculta. A senha do banco fica transitoriamente no ambiente do processo `pg_dump`, não em arquivo nem no histórico do terminal. Administradores locais e uma máquina comprometida continuam sendo riscos.

A cadeia TLS inclui a CA pública Supabase Root 2021 do link oficial “Download certificate” do painel, guardada em `scripts/data/supabase-root-2021.crt`. A impressão digital SHA-256, assinatura própria, flag CA e validade são verificadas antes de pedir a senha. `verify-full` continua obrigatório; não trocar por `require`, `disable` ou desativar verificação para contornar falhas. Renovação da CA exige revisão explícita do pin e novo teste de conexão.

O operador informa a senha PostgreSQL e cria/confirma uma frase de backup separada, de pelo menos 20 caracteres, que deve guardar em gerenciador de senhas. A cópia usa AES-256-GCM autenticado com chave derivada por scrypt e salt/IV aleatórios. Sem essa frase não existe recuperação da cópia. O dump sem criptografia fica em memória, limitado a 128 MiB; não é gravado em disco. A cópia criptografada e seu manifesto ficam em `backups/database/`, já ignorado pelo Git e fora da lista pública de build. Nunca publicar essa pasta, nem inserir os arquivos em APKs.

O manifesto só confirma leitura/descriptografia e catálogo do arquivo, **não uma restauração bem-sucedida**. Trata-se de dump lógico bruto, que inclui estruturas gerenciadas e pode exigir adaptação ao restaurar no Supabase. Não inclui senhas de roles, arquivos físicos do Storage, segredos de Edge Functions, configurações OAuth/SMTP ou cópia externa. Auth pode conter hashes de senha; o arquivo deve permanecer criptografado. Backup no mesmo notebook não substitui cópia externa em destino aprovado pelo responsável.

`node --test tests/database-backup.test.mjs` verifica criptografia, adulteração, senha errada, destino e falhas sem vazamento. `node tests/sql/backup.mjs` ensaia dump/criptografia/restauração em cluster descartável com fixture sintética, verificando dados, RLS e ACL. `node tests/sql/restore.mjs` verifica também adaptação às estruturas gerenciadas, rollback, contagens e recusa de repetição. Esses testes não atestam dados reais nem recuperação de toda a plataforma. O ensaio real já aprovado tem relatório separado do manifesto original; consulte [BACKUP-E-RESTAURACAO.md](BACKUP-E-RESTAURACAO.md). Nunca apontar `pg_restore` para o Health365 em produção para testar.
