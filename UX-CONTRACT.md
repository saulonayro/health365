# Contrato da experiência — Health365

## Contexto e fontes

Interface pt-BR; datas civis seguem o fuso do usuário; sessão privada vinculada ao Supabase. Fontes: pedido do usuário nesta etapa (05/10/2026), `docs/CONTRATO-BANCO-HEALTH365.md`, `supabase/sql/04-prisma.sql` e `05-prisma-limits.sql`. Identidade e tokens: [DESIGN.md](DESIGN.md). Alvo de acessibilidade WCAG 2.2 AA, não uma declaração de certificação.

## Canonical UI Map

| Capability | Canonical owner | Source of truth | Allowed variants | Verification |
|---|---|---|---|---|
| Aparência | preferences.js + preferences.css | DESIGN.md | claro/noturno/sistema; 100–200%; movimento reduzido | preferences.test.mjs; navegador, reload e tema temporário |
| Select/Listbox | select nativo | UX-CONTRACT.md | popup do SO aceito | navegador; teclado, rótulo e seleção |
| Date | input date/time nativo | UX-CONTRACT.md | data civil; horário local | regression.test.mjs; plataforma controla popup |
| Form | preferences.js da página; validação existente nas demais | UX-CONTRACT.md | salvar explícito; novos forms novalidate; legado combina validação nativa e JS | preferences.test.mjs; preservar entradas em falha |
| Scrollbar | preferences.css | DESIGN.md | baseline global e forced-colors | navegador, computed style |
| Toast | notifications.js existente | UX-CONTRACT.md | feedback legado; novos formulários status inline | regression.test.mjs |
| Dialog | dialog nativo da página de preferências | UX-CONTRACT.md | confirmar apagar memória | navegador; Escape e retorno do foco |
| Sessão | supabase-client.js | UX-CONTRACT.md | requireUser nas páginas privadas; aparência pública | regression.test.mjs; landing após logout |

## Fluxos

- Aparência: escolher → Salvar aparência → permanecer na página e anunciar sucesso; falha de armazenamento não é sucesso. Preferência do dispositivo, não perfil médico.
- Sono: Ativar → salvar início real por usuário/dispositivo → aplicar noturno e continuar após a meta → Encerrar → restaurar aparência → oferecer percepção opcional e Conferir e registrar duração. Registro abre formulário existente; só Salvar escreve no banco e substitui o total do dia. Teste de 10 segundos não grava métricas automaticamente.
- Prisma: login → status, preferências e, se autorizado, últimas 6 interações → mensagem + consentimento → resposta ou erro inline. Memória e resumo requerem opt-in persistente e por pergunta. Não trocar para provedor pago. Perfil/medidas não enviados no resumo.
- Apagar memória: dialog informa irreversibilidade → Cancelar ou Apagar conversas → status confirmado pelo backend. Nova conversa limpa só a tela, não a memória do banco.
- Retorno: lembrete Android opt-in após 14 dias sem uso/registro; atividade neste aparelho renova o prazo. Logout cancela notificações locais dessa sessão. Registro em outro aparelho não cancela um alarme local enquanto o app está fechado; precisa sincronizar ao reabrir. Não presumir entrega Android ou cron web sem teste real.

## Resiliência e verificação

Status de erro inline e acionável; botões ocupados impedem duplicação; respostas de conta anterior são descartadas. Conversas não vão para localStorage. Cronômetro usa timestamps, não soma ticks. Layout natural, foco visível, texto ampliável, links reais. Testar reload/stop/excesso, tema claro/noturno/sistema, 360px e 200%, memória entre sessões e duas contas, API anônima negada e compilação Android. Build não substitui homologação num telefone.
