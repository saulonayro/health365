# Próxima etapa do Health365 — resultado parcial de 11/10/2026

## Escopo executado

Primeiro item do pedido: separar visualização e edição do cronograma. As alterações existentes no repositório foram preservadas. Nenhum commit, push, alteração de credencial, migração remota ou deploy foi realizado nesta rodada.

- `pages/treinos.html`: sete cards selecionáveis; estado confirmado de treino, descanso ou vazio; lista somente de leitura; link Editar treino/Configurar este dia. O cronômetro e o acesso às notificações existentes continuam separados.
- `pages/treino-editar.html`: editor privado do dia escolhido, nome, tipo, descanso, exercícios, séries/repetições, adicionar/remover, salvar/restaurar/cancelar. Não contém a semana, o cronômetro nem outra configuração de notificações.
- Salvar e Cancelar retornam ao mesmo dia. O editor reutiliza autenticação, validação inline, proteção de descarte e comparação da revisão do servidor. Falhas e conflitos preservam o rascunho e exigem atualizar a versão salva antes de outro envio.
- Prisma continua preenchendo o pedido no chat sem enviá-lo. Importação aceita vira rascunho de uso único no editor autenticado, por conta, dia e validade; exige Salvar. Nenhuma dessas ações concede minutos.
- Voltar do Android mantém a proteção compartilhada; se o editor não possuir histórico de navegação, seu destino é o cronograma no dia selecionado, não o Início.
- Cache web atualizado para v10; o novo editor e seus módulos estão incluídos no pacote mobile.

As orientações de design levaram ao reaproveitamento dos tokens, campos, estados de erro e navegação existentes, sem trocar a tecnologia ou criar uma paleta paralela.

## Evidência fresca

| Verificação | Resultado / alcance |
|---|---|
| Teste inicial das rotas | Dois testes falharam antes da implementação: faltava editor dedicado e a importação ainda apontava à página combinada |
| Regressão do retorno após salvar | Navegador revelou que o formulário ocupado bloqueava a navegação; dois testes reproduziram o problema. Navegação movida para depois da liberação do envio; suíte voltou a passar |
| `node tests/smoke.mjs` | 19 páginas e 25 arquivos essenciais aprovados |
| `node --test tests/*.test.mjs` | 256 aprovados, zero falhas e zero pulados; incluindo invalidação do editor após logout/troca de conta |
| `node tests/sql/prisma.mjs` | 13 verificações aprovadas em PostgreSQL 18 descartável |
| `node tests/sql/workouts.mjs` | 6 verificações aprovadas; RLS, duas contas, revisão concorrente e limites reais de banco |
| `node tests/sql/workout-sessions.mjs` | 7 verificações aprovadas; créditos atômicos, retries e preservação das demais métricas |
| `node scripts/build-mobile.mjs` | Build concluído; backend da Prisma gerado, não publicado |
| Capacitor sync Android | Concluído |
| `node tests/integrity.mjs` | 105 arquivos iguais em fonte/dist/Android; 19 HTMLs e 21 CSSs; nenhum SQL, segredo ou fixture empacotado |
| Lint oficial do DESIGN.md 0.4.0 | Zero erros e zero avisos |
| `git diff --check` | Aprovado; avisos de normalização LF/CRLF |
| Auditoria estática premium strict | Ainda retorna 33 apontamentos de botões sem binding reconhecido em arquivos existentes. O detector procura handlers inline e não resolve listeners externos/props; não é um passe da interface inteira. Nenhum apontamento no editor novo |

### Navegador: teste isolado, não banco real

Porta 4173, aviso explícito de dados fictícios e bloqueio de conexões externas. Fixture ajustada para preservar programação/revisão ao navegar entre editor e semana; teste adicional confirma que isso não concede crédito de exercício.

Conferidos: validação/foco no primeiro erro, cancelamento com confirmação, conservação do rascunho, salvar e retorno ao dia 2, exibição da programação salva, desktop claro, celular de 360 px, noturno com textos em 200%, ações inferiores alcançáveis por rolagem/teclado. Largura externa observada de 345 px em viewport de 360 px, sem transbordamento horizontal. Nenhum erro JavaScript observado na rota do editor. Preferências e viewport temporários restaurados ao terminar a conferência.

Capturas externas ao repositório:

- `C:/Users/Saulo/.codex/visualizations/2026/08/11/019ff0fb-d80a-7610-a54f-fefee081e966/treino-editor-claro.png`
- `C:/Users/Saulo/.codex/visualizations/2026/08/11/019ff0fb-d80a-7610-a54f-fefee081e966/treino-editor-360-200-noturno.png`
- Auditoria: `treinos-editor-audit.json` no mesmo diretório.

### Supabase: somente leitura nesta rodada

Conector “conta saulo” confirmou o projeto Health365 `qvlrehdgsdlpgjyhllbc`, ativo. Consultas de catálogo confirmaram as colunas/revisão de treinos_semanais e RLS/políticas de treinos_semanais e treinos_realizados. Nenhuma escrita em contas reais foi usada para provar este novo fluxo; não houve consulta ou alteração nos projetos Cauã/DoceChama. Testes SQL locais não substituem Auth/PostgREST remoto ou o aparelho.

Ao abrir o cronograma real na porta 5500, a primeira verificação da conta exibiu falha de consulta. Os endpoints públicos `/auth/v1/health` e `/auth/v1/settings` responderam HTTP 200 à chave publicável do site em consulta externa ao navegador. Após uma recarga, a consulta autenticada concluiu: semana e editor carregaram o treino já salvo de segunda-feira, com quatro exercícios. A causa da primeira falha não foi determinada; não houve leitura de tokens, alteração de autenticação ou limpeza da sessão. Leitura e navegação reais foram conferidas, sem modificar o treino. Gravação remota e homologação no telefone não foram repetidas nesta rodada; falha/retry/conflitos e isolamento foram exercitados localmente e em PostgreSQL descartável.

## Próxima etapa: calorias — proposta de migração, ainda não executada

1. Registros normalizados de refeições por conta/data, kcal e descrição opcional; identificação estável para impedir duplicação de confirmação incerta; edição concorrente protegida por revisão. Exclusão deve permitir recuperação, sem apagar o histórico legado.
2. Soma diária derivada exclusivamente das refeições confirmadas, com ausência distinta de zero explicitamente registrado. Preservar escritas parciais de sono, água e exercício; nenhum campo dessas métricas deve ser sobrescrito ao registrar uma refeição.
3. Preservar `refeicoes_saudaveis`, `refeicoes_total` e metas percentuais anteriores como legado identificado, sem backfill de kcal inventadas. Definir e testar compatibilidade com APKs antigos antes de publicar a migração.
4. Atualizar Início, Perfil, Histórico, Relatórios, gráficos e resumos da Prisma em conjunto. Calorias não entram como qualidade nutricional, melhores dias, restrição ou pontuação de metas. Manter sequências históricas anteriores identificadas, sem converter percentuais em energia; documentar a regra de transição antes do deploy.
5. Estimativa nutricional somente depois do registro manual homologado: quantidades/preparo esclarecidos, valores de catálogo revisado e cálculo determinístico, com prévia editável e confirmação separada para gravar.

## Etapas ainda pendentes do pedido

- Registro manual de calorias e integração dos consumidores: não implementado nesta entrega.
- Estimativas nutricionais por descrição/tabelas: não implementadas.
- Prova técnica de imagens na conta gratuita: não realizada; modelo, acesso, cotas, privacidade e validação de arquivos precisam ser comprovados. Nenhuma foto foi enviada, câmera solicitada ou serviço pago ativado.
- Homologação completa do conjunto e APK candidato: aguardam as etapas anteriores. Sync/build não significa APK novo nem validação no telefone.
- Commit no main: permanece condicionado à aprovação do usuário após testar o APK.
