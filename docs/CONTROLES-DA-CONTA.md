# Controles de conta — implantação e limites

Implementação local de 20/10/2026. Não confundir testes isolados com publicação ou homologação física.

## O que está implementado

1. Autenticador TOTP opcional em `pages/conta.html`, desafio após senha/Google e proteção SQL/Prisma.
2. Exportação JSON dos próprios registros, consentimentos Prisma no formulário existente e solicitação/cancelamento de exclusão. **Nenhum usuário é apagado automaticamente.** Processamento administrativo do pedido continua manual, sem prazo anunciado pela interface.
3. Resolver assinado para cinco consumidores de foto, sem persistir tokens. Manter a referência pública no perfil evita quebrar APKs antigos enquanto o bucket ainda for público. O novo cliente não faz fallback público.
4. Até 100 favoritos com porção e kcal revisadas, sem registro alimentar automático.
5. Comparação entre dois períodos de sete dias civis, denominadores e ausência de dados explícitos.
6. Feedback autenticado e limitado, ID idempotente, versão/build/plataforma visíveis e sem anexos automáticos.

## Ordem segura de publicação (ainda não executada)

Ampliação local: **Aparelhos conectados**, SQL `16-sessoes-da-conta.sql`, após o 14 (o 15 não é requisito). A implantação é coordenada com web/APK/Prisma compatíveis. O preflight exige SELECT/DELETE do dono da extensão em auth.sessions e o FK de refresh_tokens com ON DELETE CASCADE; não cria ACLs/colunas no schema gerenciado. Conferência somente de metadados no Health365 em 20/10 confirmou essas permissões, colunas e cascata; nenhuma sessão foi lida ou encerrada no projeto real por automação.

- `list_my_sessions` entrega no máximo dez sessões do próprio usuário, corrente identificada pelo claim verificado pelo servidor, horários e user-agent limitado a 512 caracteres. Não expõe IP, chaves de refresh ou tokens. A interface reduz o user-agent a nomes conhecidos de navegador/sistema, sem mostrar HTML/texto arbitrário ou alegar modelo/presença online.
- `revoke_my_session` é wrapper invoker de implementação privada privilegiada, com auth.uid, sessão ativa e MFA. Só apaga o alvo UUID da mesma conta; proíbe o ID da sessão atual. Ausente/alheia têm recibo uniforme sem mutação, para não criar um oráculo. Retry do ID fixo é idempotente; não apaga registros da conta. O DELETE replica o primitivo oficial Auth LogoutSession, removendo refresh tokens por FK — não é uma alteração na estrutura gerenciada.
- Encerrar outras sessões usa o mesmo `/auth/v1/logout?scope=others` do SDK. O método `auth.admin.signOut(jwt,'others')` usa somente chave pública + JWT do próprio usuário; **nenhuma chave administrativa é entregue ao cliente**. É usado para fixar o JWT previamente verificado e evitar que uma troca de conta desconecte os acessos de outra pessoa durante um await. Há nova consulta após a resposta; erro/timeout nunca vira sucesso presumido ou retry automático.
- `session_active` exige linha existente do mesmo dono em auth.sessions. `mfa_allowed`, já consumida pelas políticas restritivas e sete RPCs do 14, passa a incluir essa condição. Assim os dados protegidos não dependem só de expirar o JWT antigo; helpers/contratos antigos não devem ser reaplicados depois do 16. O servidor da Prisma reconhece o estado adicional sessionActive:false.
- O outro cliente limpa sua interface ao receber SIGNED_OUT ou confirmar revogação ao retomar/reconectar; enquanto visível, verifica a cada minuto com espera limitada. Falha de rede não destrói sessão. Clientes antigos podem apenas receber negação de dados até reabrir/renovar o login. Conteúdo baixado, caches offline e URLs de foto já emitidas podem continuar disponíveis; isto não oferece apagamento remoto do aparelho.
- Antes de publicar, conferir advisors, backup e funções/políticas reais. Depois de autorização própria, homologar com duas sessões descartáveis reais: encerrar uma, recusar refresh e requests do JWT antigo, manter a atual e outra conta; repetir no APK e provar cancelamento/foco. Teste de SQL e SDK HTTP simulado **não substitui** essa etapa. Não ativar SQL 15, mudar prazo dos JWTs ou encerrar sessões reais só para demonstrar o cartão.

Fontes primárias: [Supabase — User sessions](https://supabase.com/docs/guides/auth/sessions), [signOut scopes](https://supabase.com/docs/guides/auth/signout), [Auth — LogoutSession/LogoutAllExceptMe](https://github.com/supabase/auth/blob/master/internal/models/sessions.go). A documentação alerta que JWTs emitidos não são retroativamente revogados; a checagem de sessão nos dados protegidos é uma proteção adicional do Health, não alteração do formato JWT.

- Revisar backup, contratos reais e aprovação para publicar somente no Health365 `qvlrehdgsdlpgjyhllbc`. Não usar o projeto de restauração como destino.
- Gerar o pacote com `node scripts/build-cloudflare.mjs`. Publicar primeiro o backend Prisma atualizado: ele falha fechado enquanto `account_capabilities` não existir. Esta janela deve ser tratada como manutenção breve, não como falha de senha.
- Aplicar **somente a extensão nova 14**, após as versões atuais das migrações 01/04/06/07-treinos/08/09/10/11/13 e da regra de sequência v2. Não reaplicar SQLs antigos depois: eles podem substituir as funções que receberam o guard. Não usar `db push` como se o histórico manual estivesse inteiramente representado.
- Conferir RLS restritiva, grants, sete guards privados, RPC de capacidade e o backend Prisma (`accountControlsVersion:1`). Publicar web compatível e gerar/distribuir APK compatível em etapa separada. Não cadastrar MFA real por automação; o usuário configura e guarda o autenticador.
- Homologar senha, Google, fator pendente/confirmado, código errado, duas contas, AAL1/AAL2, sessão antiga e retomada no telefone. O usuário deve atualizar os APKs antes de optar por MFA; versões antigas não possuem tela de código.
- **Não executar SQL 15 agora.** Só após confirmar todos os clientes compatíveis, ativar explicitamente a configuração de sessão `health365.compatible_avatar_clients_ready=yes` e executar 15 na mesma conexão. O guard recusa ativação acidental. Testar o bloqueio de URL pública antiga, URL assinada autorizada, expiração e isolamento entre contas via Storage HTTP. Não há promessa de revogar cópias já baixadas ou caches externos.

## Recuperação e restrições

- Identificação do formato: `devicePresentation` usa sinais de user-agent para computador/monitor, notebook, celular, tablet e smartwatch. Windows/macOS genéricos não provam desktop nem notebook; iPad em modo desktop pode ser indistinguível. O usuário pode corrigir o tipo no dialog e retornar ao automático. `set_my_session_kind` valida dono, sessão ativa, MFA e cinco valores fixos; grava somente um enum em `health365_private.session_devices`, sem SELECT/escrita direta pelo cliente, com RLS e FK de remoção em cascata. É metadado visual, nunca autorização. A extensão 16 ainda é local/não aplicada; nenhum login é criado artificialmente pelo seletor. O Wear OS atual é companion do celular, não possui login Auth próprio e não deve aparecer como sessão independente apenas por estar pareado. Homologação de logins próprios em tablets/relógios reais continua pendente.

- O SDK Auth precisa de AAL2 para remover um fator confirmado. Configuração pendente aparece pela lista `all` do SDK e pode ser removida para liberar espaço. Sem autenticador disponível, orientar suporte; não há bypass por e-mail ou códigos de recuperação implementados. Recomendar um segundo autenticador antes de perder o primeiro.
- Exportação por snapshot: limite de 5.000 linhas por tabela; excesso recusa a operação sem entregar arquivo truncado. Para volumes maiores, o operador precisa preparar uma exportação completa por canal seguro. Credenciais, sessões, chaves push e arquivo de fotos ficam de fora. Dados pessoais baixados precisam ser protegidos pelo usuário. No APK, usar a versão web até homologar salvamento de arquivos nativo.
- Exclusão é um pedido persistido na tabela `solicitacoes_exclusao`, não um sistema de tickets com entrega de e-mail, prazo legal inventado ou purga automática. O operador precisa acompanhar e processar solicitações com fluxo próprio. Feedback é consultado pela administração em `feedback_app`, sem publicar mensagens.
- O SQL 14 não torna fotos privadas nem altera retenção/cron. Não ativa nenhum fator para usuários existentes, não grava credenciais no cliente e não muda o provedor/plano.

## Verificação repetível

- `node --test tests/account-controls.test.mjs tests/nutrition-ui.test.mjs tests/sleep-feed.test.mjs tests/ui-alert-triage.test.mjs`
- `node tests/sql/account-controls.mjs` — PostgreSQL descartável, sem Auth/Storage HTTP reais.
- `node --test tests/account-controls.test.mjs tests/account-sessions.test.mjs` e `node tests/sql/account-sessions.mjs` — inclui listagem, confirmação, paginação, troca de conta, sessão atual, encerramento individual e em lote, FK de refresh tokens e recusa de JWT antigo. Tudo isolado, sem desligar acessos reais.
- `node scripts/verify-ci.mjs` inclui a nova suíte SQL, build, cópias e integridade. Não publica, não assina nem instala APK.
- A prévia `tests/ui-server.mjs` usa dados falsos, CAPTCHA/SDK simulados e rede de API bloqueada. Não usar seus códigos/QR como credenciais reais.
