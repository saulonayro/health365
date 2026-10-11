# Cards da semana e atalho para a Prisma — 11/10/2026

## Entrega

- Cards estáveis por dia, com seleção acessível, estado de treino/descanso e animação decorativa curta.
- Mesmos tokens de cores nos temas claro e noturno. Respeita redução de movimento e textos ampliados.
- “Montar com a Prisma” abre `prisma.html?pedido=cronograma`. Após autenticação, preenche uma mensagem fixa no compositor uma única vez; não envia a pergunta, não libera consentimentos e não salva um treino.
- A URL transporta somente uma intenção pública, não dados do perfil ou texto livre. O usuário pode editar o pedido antes de enviar.
- A proteção de edição não salva permanece ativa ao selecionar outro dia ou seguir o atalho.

## Evidência local

- Suíte de unidade/regressão: 246 testes aprovados.
- Smoke: aprovado após incluir o novo módulo ESM na verificação de sintaxe.
- PostgreSQL descartável: Treinos 6, sessões realizadas 7 e Prisma 13 testes aprovados. Nenhuma alteração no Supabase remoto.
- Build web/mobile e sincronização Android concluídos; integridade confirma 102 arquivos iguais em fonte, dist e Android, sem segredos ou fixtures no pacote.
- Navegador com dados fictícios: claro/noturno, seleção por teclado, proteção de edição, descanso salvo, falha de carregamento, pedido preenchido sem envio e limpeza ao iniciar novo chat.
- Reflow conferido em 320 px com texto em 200%, sem transbordamento horizontal; animações desligadas pela preferência. Cards mobile também conferidos em 390 px.
- `git diff --check` aprovado, com avisos de normalização LF/CRLF.
- Auditoria estática estrita ainda indica 33 botões sem ação reconhecida em arquivos existentes. O analisador não resolve todos os listeners externos/props; não houve achado no novo arquivo de cards. Não é uma certificação de interface inteira sem pendências.

## Limites

O navegador de QA usa fixtures, sem conexão ao serviço real. Esta entrega não homologa geração real de modelos, crédito remoto de minutos ou notificações. Os erros de integração relatados anteriormente permanecem pendentes de validação/publicação no projeto Health365. Nenhum commit, deploy remoto ou APK novo foi feito nesta etapa.
