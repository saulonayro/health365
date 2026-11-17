# Amizades privadas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. O autor autorizou posteriormente commit local de todas as alterações pendentes, após validação. Sem deployment ou push.

**Goal:** Implementar convites privados, pedidos e lista de amigos na Comunidade, sem descobrir perfis por e-mail ou compartilhar saúde automaticamente.

**Architecture:** MPA existente; cliente pequeno com identidade fixada, RPC autenticada e tabelas privadas com RLS. O servidor controla participantes, expiração, limites e transições. Um flag privado fica desligado por padrão; a interface atual de preparação permanece até contrato compatível e liberação operacional.

**Tech Stack:** JavaScript, dialogs/formulários nativos existentes, Supabase/PostgreSQL e testes descartáveis existentes; sem biblioteca, serviço pago ou consulta de contatos nova.

**Spec:** [contrato de Comunidade](../../COMUNIDADE.md#amizades-privadas--implementação-local).

## Global Constraints

- Escolha confirmada: código privado + pedido e aceite.
- Fluxo confirmado pelo autor: apelido separado para amizades; códigos de 24 horas; recusar/cancelar/remover/bloquear; lista privada; sem mensagens diretas.
- Não alterar a leitura pública do mural nem conceder acesso automático a métricas, fotos, dados de perfil ou sequência pessoal.
- Nenhuma ativação online, migração remota, APK, aprovação para menores ou rebranding global implícito.
- Preservar o trabalho existente; não modificar o schema em produção. Conferir versão/CLI antes de gerar eventual migração.

## Review Focus

- Código expirado, revogado, inválido ou de pessoa bloqueada: retorno genérico sem diretório/oráculo de contas.
- Pedidos cruzados ou repetidos: não aceitar automaticamente, não duplicar vínculo/quota.
- Troca de conta, timeout e recibo perdido: não mostrar dados alheios nem repetir ações com payload novo.
- Pessoa removida/bloqueada: sem convites futuros enquanto bloqueada, sem expor a decisão à outra conta.
- Flag desligado ou servidor antigo: interface honesta em preparação, sem lista pública ou dados fictícios.

## Task 1: Contrato privado e testes reais

**Files:** futuro script/migração de amizades em `supabase/`, novo `tests/sql/friends.mjs`, contrato em `docs/COMUNIDADE.md`.

**Interfaces:** RPC `community_friends(p_action text,p_data jsonb)` proposta, com ações capabilities/list/invite/request/respond/cancel/remove/block/unblock; versão 1 e recibos com ID de operação. Lista paginada retorna IDs opacos de vínculo, apelidos e estado, nunca Auth UUID/e-mail/foto/saúde.

- [x] Fechar o contrato proposto e verificar catálogo/CLI sem alteração remota.
- [x] Testes RED de anônimo/A/B, expiração, enumeração, MFA/sessão revogada, concorrência, idempotência e bloqueio.
- [x] Implementar tabelas privadas, ausência de grants diretos, validação allowlist e transições no servidor; flag desligado.
- [x] GREEN: `node tests/sql/friends.mjs` em PostgreSQL temporário; sem usuários reais.

## Task 2: Cliente e interface reais

**Files:** novo `assets/js/features/friends.js`, `assets/js/pages/community.js`, `pages/comunidade.html`, `assets/css/community.css`, `tests/friends.test.mjs`, `tests/community-interface.test.mjs`, `tests/ui-fixture.js`.

**Interfaces:** adapter `createFriendsClient(client)` com `request(action,data,owner)` e `clear()`; bearer/owner/revisão fixos, timeout e recibos validados. Código somente em memória; não inserir em URL, logs ou armazenamento persistente.

- [x] RED: dois usuários sintéticos, pedido → pendente → aceite → lista; recusa/cancelamento/bloqueio e falha preservando rascunho.
- [x] Reutilizar a área Amigos e os dialogs/forms; alias opt-in separado; confirmações de consequência e feedback após recibo.
- [x] GREEN: unidades/contratos, incluindo troca de conta e recibos concorrentes.

## Task 3: Verificação integrada e entrega

- [ ] Navegador local: fluxo de convite/pedido/aceite com dublês claramente identificados; SQL real prova a autorização.
- [ ] Testar 280px, celular/tablet/desktop, dois temas e texto até 200%; foco/Escape, vazio, servidor indisponível e ações destrutivas.
- [ ] Executar smoke, suíte completa, SQL afetado, auditor premium e builds/integridade; registrar limitações reais.
- [ ] Atualizar documentação, cache e capturas. Manter ativação online desligada e aplicação global da estética condicionada à aprovação do autor.

## Estado

Fluxo aprovado pelo autor em 16/11/2026. Implementação na pasta atual autorizada, preservando o trabalho existente, com commit local de todas as alterações já feitas após validação e conferência de dados privados. Sem push ou ativação online. CLI/Bash indisponíveis: roteiro/ledger serão executados nativamente no Windows; SQL preparado aditivo, não migração remota.
