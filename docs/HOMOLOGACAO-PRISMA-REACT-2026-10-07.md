# Prisma React e revisão responsiva — 07/10/2026

## Entrega

Prisma reimplementada em componentes React, Tailwind 3 e Lucide, com o tema canônico do Health365. A migração é restrita à rota Prisma; não converte as outras páginas para React nem altera o backend ou os consentimentos existentes.

- Sidebar desktop de 256 px, recolhimento, histórico, opções de renomeação, perfil e configurações no rodapé.
- Drawer móvel com dialog modal nativo, Escape, isolamento do fundo e retorno do foco.
- Tela inicial com sugestões; mensagens; Markdown/GFM e código destacado; copiar, feedback local e síntese de voz quando disponível.
- Composer autoexpansível, Enter/Shift+Enter com proteção IME, autorização por mensagem, cancelamento e preservação do rascunho em erro.
- HTML do modelo, imagens remotas e URLs fora das referências aprovadas não são executados/carregados.
- Memória e contexto continuam opcionais. Nova conversa não apaga dados do banco. Resposta tardia ou snapshot inicial antigo não pode substituir uma conta mais recente.
- Correções compartilhadas de SVG destacado, avatar que encolhia, configurações separadas, logo noturna, contraste, landing e reflow de sugestões/links a 200%.

## Evidência executada

Ambiente: Windows, Node 24.19, pnpm 11.19, navegador Chromium integrado; Android SDK 36 e JDK do Android Studio.

| Verificação | Resultado |
|---|---|
| Smoke: sintaxe, IDs, links, ordem dos scripts e manifesto | 18 HTMLs e 25 arquivos essenciais aprovados |
| `node --test tests/*.test.mjs` | 137 testes, 137 aprovados, nenhum pulado |
| `node tests/sql/prisma.mjs` | 13 verificações aprovadas em PostgreSQL 18 descartável, sem contas reais |
| `pnpm mobile:sync` | Build e cópia Android concluídos |
| `node tests/integrity.mjs` | 18 HTMLs, 17 CSSs e fontes JS/TS analisados; 86 arquivos iguais em fonte/dist/Android; sem secrets, SQL ou fixtures empacotados |
| `designmd lint DESIGN.md` | Zero erros e zero avisos |
| Auditoria estática premium, modo strict | 38 apontamentos: 31 bindings não reconhecidos estaticamente e 7 formulários legados que usam validação nativa + JS |
| Navegador: 17 rotas × 4 larguras × 2 temas | 136 combinações em 320, 390, 768 e 1280 px, altura 800 px; sem overflow externo maior que a viewport |
| Texto ampliado pela preferência do site | 17 rotas a 320 px e 200% em cada tema; cortes encontrados corrigidos e rechecados |
| Chat com pouca altura | 740 × 360 px; conteúdo e composer alcançáveis por rolagem |
| Fluxo isolado do chat | Consentimento, resposta Markdown/código, copiar, feedback, renomear, novo chat, privacidade, drawer/Escape e falha com rascunho preservado conferidos |
| Página real, porta 5500 | Interface clara/noturna e móvel carregadas; status “Prisma disponível”; nenhum erro JavaScript observado na rota |
| `:app:assembleDebug` | BUILD SUCCESSFUL |
| `apksigner verify --verbose` | Assinatura v2 válida |

As respostas de conversa foram testadas com um dublê explicitamente identificado e sem saída de rede na porta 4173. A porta 5500 confirmou disponibilidade do backend, mas não foi enviada uma pergunta real à Groq nesta rodada. Testes de notificações, OAuth e banco são contratos/regressões automatizados: não representam nova homologação com telefone ou provedor real.

### Fidelidade ao conceito visual

| Ponto | Conferência |
|---|---|
| Composição | Sidebar fixa, área principal flexível e composer inferior; drawer em tela estreita |
| Paleta | Tokens claro/noturno compartilhados, fundo escuro violeta/grafite e acento Health365, sem paleta paralela |
| Hierarquia e conteúdo | Prisma, slogan, quatro sugestões, autorizações e aviso legal preservados |
| Ícones e ações | Lucide vetorial proporcional, ações nomeadas e operáveis por teclado/toque |
| Responsividade | Cards 2 → 1 coluna, min-width 0, quebra de textos, rolagem de código/tabelas e reflow em texto ampliado |

## APK para teste

- Arquivo: `exports/health365-1.1-prisma-debug.apk` (ignorado pelo Git).
- Pacote: `com.health365.app`; versionCode 2; versionName 1.1.
- Android mínimo: API 24 (Android 7); target API 36.
- Tamanho: 9.080.946 bytes.
- SHA-256: `492b4d5647a54be0a9778c39cc816d51306b14fbf5ba9a6b6744a1741c3568be`.
- Assinado para desenvolvimento, não uma distribuição de produção/Play Store.

## Limites e próxima homologação

1. Instalar no telefone e conferir WebView, teclado virtual, navegação de volta, clipboard, síntese de voz, tema, texto ampliado, login/CAPTCHA/Google e notificações com o aplicativo fechado. Compilar e verificar assinatura não substitui isso.
2. Anexos são uma affordance informativa: o backend atual só recebe texto e nenhum arquivo é enviado.
3. Histórico completo de conversas não foi criado no banco. Chats da tela duram até fechar/recarregar a página (até 20 chats e 20 mensagens por chat); a memória consentida continua recuperando os últimos seis pares.
4. Feedback é local à sessão. Não há coleta remota de avaliação nem streaming token a token.
5. Os sete formulários legados mantêm a variante de validação nativa + JS documentada no UX-CONTRACT. Padronizá-los com erros inline é melhoria de acessibilidade futura; a auditoria strict não foi declarada integralmente limpa. Os outros apontamentos são limitações do detector estático de handlers externos/props, não prova de botões sem ação.
6. A revisão de reflow e os testes de contraste não são certificação WCAG nem garantia para todos os dispositivos. Fontes ampliadas a 200% foram testadas pela configuração do site, não por uma matriz de zoom e leitores de tela.
7. Publicação da política de privacidade, credenciais/limites do plano gratuito e homologação remota continuam etapas de operação anteriores ao lançamento público. Nenhum serviço remoto, schema ou segredo foi alterado nesta entrega.
