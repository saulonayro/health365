# Revisão antes da instalação do banco

> Atualização: esta rodada anterior foi sucedida pela [revisão profunda de integridade](REVISAO-INTEGRIDADE-ETAPA-0.md). O cliente push já recebeu guardas nativas e de titularidade; SQL continua pendente. Não considerar as instruções históricas abaixo como autorização de aplicação.

## Limite desta etapa

Por orientação do proprietário, não criar banco nem tabelas locais. As tabelas serão criadas posteriormente no Supabase hospedado. A pasta `supabase/` contém scripts de referência; não representa um banco em funcionamento dentro do site.

Nenhuma migration foi executada nesta etapa, local ou remotamente. A dependência PGlite, inicialmente adicionada para testes, foi removida antes de iniciar qualquer banco. Não foram alteradas as definições da migration nesta rodada.

## Configuração e privacidade

- `assets/js/core/config.js` foi atualizado com a URL do projeto `qvlrehdgsdlpgjyhllbc` e a chave pública fornecida pelo proprietário.
- O preenchimento da configuração não comprova conexão, cadastro, login ou leitura/gravação.
- Avatares continuam públicos por decisão do proprietário; alteração e exclusão devem continuar restritas ao dono.
- Os demais campos de `profiles` continuam privados. A futura comunidade exigirá separar explicitamente campos públicos de dados pessoais/de saúde; não foi implementada agora.
- Cópias antigas em `dist/`, assets Android ou ZIPs já gerados não são atualizadas automaticamente ao editar a configuração fonte. Regerar e sincronizar antes dos testes do app; gerar um novo pacote antes de transferir a versão atualizada.

## Revisão do SQL existente — correções ainda pendentes

1. **Validação de e-mail:** a restrição de `contact_messages.email` contém barras invertidas duplicadas em uma string SQL comum. Revisar a expressão regular e testar endereços válidos, espaços, quebras de linha e entradas inválidas no PostgreSQL hospedado de testes.
2. **Streak:** `sync_my_streak` atualiza contadores incrementalmente. Recalcular datas anteriores ou remover metas de um dia previamente aprovado pode deixar contadores inconsistentes. A correção deve reconstruir a sequência a partir dos dias válidos, preservar a regra de duas áreas com 70% da meta e definir o tratamento de datas futuras e do dia atual ainda incompleto.
3. **Permissões e gatilhos:** revisar `set_updated_at`, `handle_new_user` e `sync_my_streak`, incluindo resultado, usuário autorizado e permissões de execução. Escapes corretos não garantem lógica correta.
4. **Função preexistente:** a existência e o alerta de `public.rls_auto_enable()` foram informados no diagnóstico externo. É necessário obter a definição, o tipo de retorno, as permissões e o event trigger associado antes de recomendar alterações. Não a remover automaticamente.
5. **Push:** o registro de service worker em `features/push-notifications.js` precisa respeitar o ambiente nativo. Deploy da Edge Function, configuração segura de VAPID/cron e envio real continuam pendentes. Não equivalem a notificações nativas Android prontas.

## Verificações desta rodada

- Sintaxe de `config.js`: aprovada.
- Smoke test: aprovado, com 14 páginas e 20 arquivos essenciais.
- Execução SQL, integração Auth/Storage, RLS com duas contas e APK: não realizados nesta rodada.

## Próxima etapa

Concluir a revisão/correção dos scripts SQL sem executar criação local de tabelas. Depois, aplicar a versão aprovada no Supabase hospedado, executar verificações estruturais e testes com duas contas fictícias. Só então homologar os fluxos web e Android.

O SQL Editor do navegador é apenas a interface administrativa: o banco permanece hospedado no Supabase, não no navegador nem dentro dos arquivos do site.
