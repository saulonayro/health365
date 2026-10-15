# Transição de acesso — 14/10/2026

## Escopo e comportamento

Implementação local aprovada pelo usuário: logo original revelada em loop enquanto a landing verifica a sessão. Não há tempo mínimo decorativo. Tema e redução de movimento pertencem a preferences.js; os dois assets de marca existentes são reutilizados. Sessão ausente/expirada retorna à apresentação; conta confirmada e perfil completo abre Dashboard, incompleto abre onboarding. Recuperação de senha preserva a rota própria.

Erros de conexão ou perfil não são confundidos com cadastro incompleto. Limite de 15 segundos, nova tentativa explícita e retorno à apresentação sem logout. Uma tentativa cancelada, troca de conta ou resposta antiga não navega. Restauração pelo cache do botão Voltar revalida a página. O SDK pode concluir sua chamada após o cancelamento; o controlador descarta o resultado, sem prometer abortar a rede interna do SDK.

## Evidências frescas

- Smoke: 20 páginas, 25 arquivos essenciais; sintaxe, IDs, ordem de scripts, configuração e manifesto aprovados.
- Suíte completa: **311 testes, 311 aprovados, zero falhas**. Inclui 12 testes novos de transição. Corrigido também o período fixo de um teste semanal preexistente: o fixture de 07/10 havia saído da janela móvel de sete dias. Nenhuma alteração na lógica de resumo da Prisma.
- Browser: servidor isolado em 127.0.0.1:4173, SDK fictício e CSP sem conexões externas. Visitante retorna à landing; conta completa abre Dashboard; incompleta abre onboarding; timeout oferece retry e retorno com foco correto. Não foi usada uma conta real do Supabase nesta homologação.
- Temas claro/noturno, viewport de 360px, texto 200% e redução de movimento verificados. Sem overflow horizontal; tela curta permite rolar até as ações. Animação ativa no estado normal e ausente com redução de movimento. Console sem erros no cenário de espera/timeout verificado.
- Build mobile e `cap sync android`: aprovados, sem gerar APK.
- Integridade: 20 HTMLs balanceados, 23 CSSs e JS/TS analisados; **114 arquivos públicos idênticos** em fonte, dist e Android. Segredos, SQL e fixtures não empacotados.
- `git diff --check`: sem erros de whitespace.

## Limites da auditoria

Auditoria estática premium estrita guardada em exports/session-transition-audit.json: 39 sinalizações de botão sem handler detectável. Duas são os novos botões da transição, cujos listeners estão em arquivo JS separado; testes de interação e navegador confirmaram ambos. As demais estão fora desta alteração. O scanner não substitui análise de listeners externos nem comprova defeito funcional. Não foi feita uma revisão completa desses outros fluxos.

Os tokens normativos de DESIGN.md não mudaram; apenas a decisão visual da transição foi documentada. O CLI designmd não estava disponível localmente; seu lint não foi executado. Não foram necessários testes SQL novos: schema, permissões e funções remotas não mudaram.

## Entrega e pendências

Mudança somente local, ainda sem commit, push ou publicação Cloudflare. O APK 1.9 anterior não inclui esta transição. A próxima geração de APK e a homologação em telefone devem ser solicitadas separadamente; testes de navegador e sincronização de assets não comprovam execução física no aparelho.
