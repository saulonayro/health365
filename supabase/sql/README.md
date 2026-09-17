# SQL para execução manual — Health365

Destino exclusivo: `qvlrehdgsdlpgjyhllbc`. Não executar em outro projeto.

> **Aplicado em 15/09/2026:** `03-atualizar-hidratacao.sql` foi executado com sucesso
> no projeto acima. A verificação remota confirmou hidratação, constraints, funções,
> privilégios, RLS, 21 policies e preservação dos 2 perfis e 3 registros existentes.
> Não executar o instalador `01` nem reaplicar o `03` sem uma nova revisão.

Este pacote contém a instalação limpa e uma atualização incremental revisável.
O instalador único é [01-instalar-health365.sql](01-instalar-health365.sql).
Ele não é uma migração incremental nem uma autorização para executar em qualquer banco.

O projeto Health365 que já recebeu a estrutura anterior deve usar, após aprovação,
[03-atualizar-hidratacao.sql](03-atualizar-hidratacao.sql). Esse arquivo adiciona a
hidratação sem apagar as colunas nem os dados sociais antigos. Não execute `01` novamente.

## Ordem de execução no navegador

1. Abra o [SQL Editor do Health365](https://supabase.com/dashboard/project/qvlrehdgsdlpgjyhllbc/sql/new).
   Confira `qvlrehdgsdlpgjyhllbc` na URL do Dashboard e a conta proprietária. Os scripts
   não conseguem comprovar a identidade do projeto apenas pelo nome do banco PostgreSQL.
2. Leia e aceite as [regras de negócio e limitações](../../docs/SQL-HEALTH365-ETAPA-1.md),
   especialmente streak, fuso e significado de zero. Elas estão explícitas no candidato;
   não houve homologação dessas regras pelo proprietário apenas por passarem nos testes.
3. Cole **todo** [00-preflight.sql](00-preflight.sql) numa consulta nova e execute.
   É somente leitura. Confira os resultados de cada SELECT e o resumo `check_name/pass`.
   Todos os checks devem ser `true`. Se a interface mostrar somente um resultado,
   execute separadamente o SELECT que deseja inspecionar.
4. Se houver tabela anterior, bucket/policy anterior ou alerta de função desconhecida,
   **pare e envie o diagnóstico**. Não apague tabelas, não desative RLS e não remova
   verificações para forçar a instalação. Se existir `public.rls_auto_enable()`, sua
   definição, dono, permissões e vínculo a event triggers precisam ser analisados.
5. Com o preflight aprovado e as regras aceitas, cole **todo**
   [01-instalar-health365.sql](01-instalar-health365.sql), de `begin` a `commit`,
   numa consulta nova. Execute uma única vez, como administrador do seu projeto.
   Não precisa colar publishable key, service role nem senha nesse SQL.
6. Execute [02-verificar-estrutura.sql](02-verificar-estrutura.sql), somente leitura.
   Os checks finais devem ser `true`. Guarde esse resultado para iniciar a integração web.

Se a instalação falhar, ela é transacional e não deixa uma instalação parcial confirmada.
Caso a sessão fique em transação abortada, execute apenas `ROLLBACK;` antes de continuar
o diagnóstico. Depois de um sucesso, rodar o instalador outra vez **falha deliberadamente**;
para conferir uma instalação existente, use somente `02`.

## O que o instalador monta

| Objeto | Uso pelo site |
|---|---|
| `profiles` | Cadastro complementar, onboarding, perfil e vínculo do avatar |
| `metricas_diarias` | Sono, alimentação, exercício e hidratação; histórico e relatórios |
| `streaks`, `streak_days` | Sequência atual, recorde e progresso por dia |
| `atividades`, `atividade_pontos` | Caminhada/corrida, duração e pontos GPS |
| `push_subscriptions` | Inscrições privadas de Web Push e reserva administrativa de tentativa |
| `contact_messages` | Mensagens do formulário de contato, sem leitura pública |

Inclui chaves, índices, validações, RLS nas oito tabelas, permissões por operação/coluna,
trigger de cadastro, RPCs `sync_my_streak` e `finish_activity` e bucket público `avatars`
(JPEG/PNG/WebP, até 5 MiB, escrita restrita à pasta do usuário).
Não expõe dados de saúde/perfil ao público. Não cria comunidade.

As duas RPCs públicas são `SECURITY INVOKER`; as implementações privilegiadas ficam
em `health365_private`, com identidade verificada e permissões restritas.
**Não adicione `health365_private` aos schemas expostos na Data API.** Mantenha a Data API
habilitada e `public` entre os schemas expostos para as chamadas atuais do site.

O SQL não configura e-mails, redirects de Auth, secrets, cron nem entrega de push.
Esses passos, o acesso HTTP real e os testes de duas contas ficam para a integração web.

## Atualização de uma instalação existente

1. Confirme `qvlrehdgsdlpgjyhllbc` na URL do painel e mantenha o projeto ativo.
2. Revise todo o `03-atualizar-hidratacao.sql`; ele exige a estrutura Health365 anterior.
3. Execute o `03` sozinho em uma consulta nova. Ele é transacional e não remove os
   campos `meta_social`, `interacoes_sociais` nem `meta_social_dia`.
4. Publique/sirva o frontend novo somente depois do sucesso do SQL.
5. Entre com uma conta de teste e confirme meta, registro, relatório e streak de água.

## Arquivos antigos e testes

O diretório `../migrations` contém uma versão histórica **não aprovada**.
Não executar `001_health365_complete.sql`, não usar `db push` e não misturar instaladores.
`../verify_health365.sql` também é histórico; a conferência atual é o arquivo `02` acima.

Os testes em `tests/sql` usam PostgreSQL descartável em loopback, com usuários fictícios.
O aplicativo não utiliza esse banco. Auth e Storage são representados apenas
por seus contratos SQL; os serviços reais precisarão de homologação posterior.
O cluster é parado e removido ao fim. Nenhum Supabase hospedado foi acessado ou modificado.
Resultado e limites: [relatório da etapa SQL](../../docs/SQL-HEALTH365-ETAPA-1.md).
