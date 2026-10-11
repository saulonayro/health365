# Treinos — validação local e publicação pendente

## Entrega

Nova rota privada `pages/treinos.html`, com acesso pelo cabeçalho, pelo menu mobile
Mais e pelo cartão de atividade física do Início. O usuário escolhe um dia da
semana e informa nome do treino, exercícios, séries e repetições. Pode marcar
descanso ou outra atividade, sem campos obrigatórios de musculação neste caso.
São até sete planos e 30 exercícios por dia. O sistema organiza o que foi
informado, sem prescrever exercícios ou creditar minutos de atividade realizada.

O lembrete diário existente passa a mencionar metas e treino, respeitando dias
de descanso. Mantém um único alarme diário, horário local e ativação opcional
em Configurações. A atualização substitui o agendamento antigo; não cria outro
alarme paralelo. O toque no lembrete Android leva ao Início.

## Evidências de 09/10/2026

| Verificação | Resultado |
|---|---|
| Suíte completa `node --test tests/*.test.mjs` | 212 aprovados, zero falhas |
| Smoke `node tests/smoke.mjs` | 18 páginas e 25 arquivos essenciais |
| `node tests/sql/workouts.mjs` | 6 verificações em PostgreSQL 18 descartável |
| `node tests/sql/prisma.mjs` | 13 verificações em PostgreSQL descartável |
| Build mobile e `cap sync android` | Concluídos |
| `node tests/integrity.mjs` | 96 arquivos iguais em fonte, dist e Android; nenhum segredo, SQL ou fixture empacotado |
| `git diff --check` | Sem erros de whitespace; avisos de conversão LF/CRLF do checkout Windows |

Testes de treinos cobrem criação, edição, validação, descanso, campos opcionais,
conflito de revisão, inserção concorrente, falha de rede, mudança de conta,
preservação de texto e confirmação antes de descartar. O banco impõe limites e
RLS: anônimo não acessa; duas contas não consultam/alteram dados alheios; cliente
não muda proprietário ou revisão nem exclui linhas.

Navegador com dados fictícios e conexão externa bloqueada: criação/edição e
erros inline, semana vazia, teclado no seletor nativo, descarte protegido e
falha de salvamento com texto preservado. Layout inspecionado em 1366×900 e
390×844; em 320×900 com texto a 200%, não houve overflow horizontal e o menu
Mais manteve Treinos acessível. Tema claro/noturno e preferência de movimentos
reduzidos preservam os tokens compartilhados. Aparência e viewport de teste
foram restaurados. Esses testes não comprovam entrega em aparelho físico.

A auditoria estática premium em modo strict retornou 37 apontamentos
`affordance.actionless-button`, incluindo quatro na nova página. O auditor só
reconhece eventos inline; os quatro controles de Treinos têm listeners em
`assets/js/pages/treinos.js` (sair, atualizar, adicionar, descartar). Os fluxos
de atualização/descarte foram exercitados e o formulário tem testes de DOM.
O relatório bruto permanece em `premium-audit.json`; não foi declarado como
audit aprovado nem trocada a arquitetura para eventos inline para silenciá-lo.
Os outros 33 apontamentos são de telas previamente existentes, fora desta
entrega. Não há formatter/typecheck configurado no package.json.

## Limites e próximo passo

**Nada foi publicado no Supabase nesta etapa.** O plugin negou a consulta ao
projeto Health365 `qvlrehdgsdlpgjyhllbc`. A extensão transacional
`supabase/sql/07-treinos-semanais.sql` está preparada/testada e o frontend já
consulta a tabela, mas sem publicação exibe erro e bloqueia a edição inicial;
não grava dados fictícios nem anuncia sucesso indevido.

Para concluir: reconectar o plugin ao Health365, confirmar a publicação,
revisar objetos existentes e aplicar somente a nova extensão. Depois testar
com duas contas reais e reabrir o aplicativo para confirmar persistência. A
mensagem Web Push requer publicação da função `send-streak-reminders`, além
da infraestrutura de push já configurada. A cópia Android está sincronizada,
mas **nenhum APK novo foi gerado nem instalado nesta etapa**. Validar permissão,
um disparo no horário escolhido, ausência de repetição indevida, toque no
lembrete e cancelamento ao desativar em telefone físico.

Nenhum commit/push foi feito; as alterações anteriores do usuário foram
preservadas. A implantação desta aba ainda não está homologada em produção.
