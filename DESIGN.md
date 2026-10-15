---
version: alpha
name: Health365
description: "Acompanhamento de hábitos com identidade verde-azul e leitura acessível."
colors:
  primary: "#0f766e"
  secondary: "#245b8a"
  background: "#f6f9f8"
  surface: "#ffffff"
  text: "#162a24"
  darkBackground: "#0b0914"
  darkSurface: "#161225"
  darkRaised: "#241e36"
  darkText: "#f2f0fa"
  darkMuted: "#c2bcd4"
  darkBorder: "#4a425f"
  darkFocus: "#b6a7ff"
  darkAccent: "#85ddd1"
typography:
  sans:
    fontFamily: "Segoe UI, system-ui, sans-serif"
  numeric:
    fontFamily: "Segoe UI, system-ui, sans-serif"
rounded:
  DEFAULT: "0.5rem"
  card: "1rem"
spacing:
  field: "1rem"
  section: "1.5rem"
components:
  preferences: { height: "44px", textColor: "{colors.text}", backgroundColor: "{colors.surface}" }
  sleep: { rounded: "{rounded.card}" }
  nightPage: { backgroundColor: "{colors.darkBackground}", textColor: "{colors.darkText}" }
  nightCard: { backgroundColor: "{colors.darkSurface}", textColor: "{colors.darkText}" }
  nightDivider: { backgroundColor: "{colors.darkBorder}", height: "1px" }
  nightSecondary: { backgroundColor: "{colors.darkRaised}", textColor: "{colors.darkText}" }
  nightCaption: { textColor: "{colors.darkMuted}" }
  nightLink: { textColor: "{colors.darkAccent}" }
  nightFocus: { backgroundColor: "{colors.darkFocus}", width: "3px" }
---
# Health365

## Overview

Produto de acompanhamento de hábitos, em português brasileiro, para web e Android. Preservar a identidade aprovada: o gradiente do verde ao azul da marca, SVGs consistentes e cores distintas das métricas. A landing tem registro de marca; as páginas internas priorizam leitura e ação, inclusive para usuários pouco familiarizados com tecnologia. Não introduzir uma nova identidade nesta etapa.

## Colors

Fonte canônica: `assets/css/paleta-profissional.css` para a paleta existente e `assets/css/preferences.css` para os tokens semânticos e tema noturno. Este documento espelha os tokens (modelo B), não gera CSS. Mapeamento: background/surface/text → --ui-bg/--ui-surface/--ui-text; darkBackground/darkSurface/darkText → esses mesmos tokens sob data-theme=dark. Gradiente mantém a marca; as áreas de leitura usam superfícies discretas. Tema não muda significado ou dados das métricas.

Referência noturna aprovada em 07/10/2026: captura do Discord fornecida pelo usuário, com preto-violeta e superfícies em camadas, sem copiar sua interface. darkRaised/darkMuted/darkBorder/darkFocus/darkAccent → --ui-raised/--ui-muted/--ui-border/--ui-focus/--ui-accent. Aliases legados, landing e Prisma consomem esses tokens; Chart.js lê --ui-muted/--ui-border via computed style, sem segunda paleta JavaScript. Métricas noturnas usam --night-sleep #b6a7ff, --night-food #b5d77b, --night-exercise #ffb58c, --night-water #83ceff e --night-quality #f3cf7a para texto legível. Fundo dos ícones e gradiente continuam com a marca original. Não alterar o tema claro.

Logo: `health365-logo.png` permanece no tema claro; `health365-logo-night.png` é a variante transparente com “Health” claro. CSS troca a imagem pelo mesmo data-theme usado nas preferências e no modo sono, sem filtro que altere as cores do coração.

Transição de acesso (14/10/2026): a landing reutiliza essas duas imagens em uma revelação horizontal em loop, mostrando o símbolo antes do nome enquanto a sessão e o perfil são conferidos. `session-transition.css` consome --ui-*; sem nova paleta ou atraso decorativo. Com redução de movimento, a logo fica estática. Status e recuperação ficam centralizados, com fluxo rolável para telas baixas e textos ampliados; a apresentação pública reaparece quando não há sessão válida.

## Typography

Fonte local Segoe UI com fallback do sistema. Tamanhos em rem acompanham a preferência 100–200%, sem desabilitar zoom. Números de tempo usam tabular-nums. Textos e controles devem crescer sem esconder ações.

## Layout

Reaproveitar `responsive.css`; as novas configurações usam largura máxima de 900px e fluxo natural. Em telas estreitas, controles se empilham e os textos quebram. Não limitar a altura das páginas para acomodar tabelas. Após a revisão de 15/10/2026, desktop usa o mesmo mapa principal do mobile: Início, Histórico, Prisma e Perfil, com destinos secundários em Mais. Não usar uma faixa cortada para os nove destinos; o HTML anterior permanece como fallback se o módulo não carregar.

Evolução de experiência em 07/10/2026: até 720px, as páginas internas usam a navegação inferior compartilhada de `mobile-navigation.js`/`preferences.css`, com Início, Histórico, Prisma, Perfil e disclosure nativo Mais. As páginas secundárias continuam acessíveis com rótulos completos. A navegação superior é o fallback se esse módulo falhar; landing e autenticação não ganham navegação privada. Espaço inferior medido, safe area e altura do chat evitam cobrir o conteúdo. Foco em campo de entrada esconde temporariamente a barra, sem restringir zoom. Ícones fixos de 24px e alvos de pelo menos 44px; os rótulos acompanham a escala de texto. Em 200%, a barra usa duas linhas e remove apenas os ícones decorativos para preservar os nomes ampliados.

Prisma (rolagem revisada por pedido do usuário em 11/10/2026): a página é o dono da rolagem vertical, incluindo mensagens e composer em fluxo natural, sem shell de altura fixa. Sidebar de 256px aderente no desktop e drawer modal no celular; somente histórico lateral, diálogos, código/tabelas e textarea longo mantêm rolagem delimitada. Cabeçalho aderente com link Escrever para o campo; texto ampliado ou viewport curta devolve o cabeçalho ao fluxo para não esconder controles. React e Tailwind 3 (sem preflight global) compilam exclusivamente esta rota, pelo esbuild existente; não reescrever as demais páginas. CSS do chat adapta --ui-* do dono compartilhado. Tema claro preserva verde/azul; tema noturno preserva os tons Discord aprovados. Ícones Lucide de 20px, alvos de 44px, marca Prisma por Sparkles. Foco do textarea é desenhado no contorno do composer, sem remover o indicador.

## Elevation & Depth

Manter bordas e sombra discreta existentes; noturno usa diferença de superfície para hierarquia, não fundos brancos.

## Shapes

Configurações e modo sono: cartões 1rem, controles .5rem. Manter os SVGs existentes sem emojis novos.

## Components

Unificação da alimentação (15/10/2026, decisão explícita do usuário): substituir a métrica percentual por calorias registradas em Início, Perfil, Histórico, Relatórios e resumo local da Prisma. Um único caminho de escrita continua pertencendo à página Alimentação/createMealRepository/save_meal; painéis apenas consultam refeições e confirmam a soma contra a view existente. Rótulos Manual e Prisma · estimativa identificam a origem; editar kcal na página torna o valor manual, sem criar outra refeição. Contadores diários de origem ficam em texto, não dependem de cor. Não mostrar barra, alvo calórico, pontuação alimentar, melhor/menor consumo ou conclusão de meta; gráfico usa eixo kcal separado e faixa registrada neutra. Estrelas e sequência consideram somente sono, exercício e água. Preservar percentuais antigos no banco, sem conversão fictícia. A regra versionada da sequência exige a migração local de 15/10 antes da publicação; servidor antigo resulta em aviso de atualização, não em números enganosos. Esta decisão substitui as descrições percentuais anteriores deste documento, mantendo a paleta e os componentes aprovados.

Revisão geral de interface (15/10/2026): o mapa de navegação pertence a mobile-navigation.js nas duas larguras. Cabeçalho amplo com quatro links e disclosure nativo Mais; até 1080px, a navegação ganha uma linha própria, e texto ampliado permite quebra. Escape, clique externo e Voltar fecham Mais. Logo leva ao Início. Na escala padrão e telas até 420px, a conta fica na mesma linha da marca sem avatar decorativo; texto ampliado conserva o empilhamento. Sem mudar paleta, fonte ou significado das métricas.

Início prioriza as métricas: resumo curto, atualização e explicação extensa em Sobre os registros, sem atalhos duplicados. Grade 2×2 entre 721 e 1399px, quatro colunas a partir de 1400px e uma coluna para texto a 200%; mantém a transformação mobile anterior. O link de calorias reutiliza metric-schedule-link em vez de um link de navegador sem estilo. Treinos põe importação, lembretes e atualização em Opções do cronograma; falha abre essa área e preserva o status visível. Ajuda técnica do cronômetro e dos arquivos fica em disclosure, sem esconder confirmação ou erros. Histórico oferece região de tabela focável com dica de rolagem e filtro rotulado. Relatórios conserva dados/cálculos e usa nomes acessíveis nos gráficos. A alimentação percentual legada não foi migrada para calorias nesta revisão estética.

Treinos (09/10/2026): folha semanal com sete seletores de dia, nome do treino e lista ordenada de exercícios. Grades de sete/quatro/duas colunas viram campos empilhados no celular e texto a 200%; não introduzir outra paleta. `treinos.css` consome --ui-* de preferências e o gradiente existente. Séries/repetições são dados informados, não recomendações. Estado vazio convida a montar o treino; descanso é explícito. O lembrete diário permanece em Configurações, sem formulário duplicado ou novo alarme paralelo.

Extensão aprovada nesta conversa: tipo de treino sem seleção automática. Prisma oferece exemplos gerais após escolhas e autorização explícitas, em Modal existente e selects nativos. Cartão do modelo → escolher dia → página treino-editar.html → revisão → Salvar. Não cria prescrição nem atividade realizada. A semana em treinos.html é somente leitura, com acesso explícito à edição do dia selecionado. Editor dedicado conserva validação, revisão concorrente e confirmação de descarte; salvar/cancelar retorna ao mesmo dia. Cronômetro somente na visualização, separado do cronograma, com texto tabular e botões rotulados; pausas e conclusão têm status persistente, sem atualização otimista da métrica. Os dois temas consomem os mesmos tokens e grades responsivas.

Preferências é o dono compartilhado de tema, escala e movimento. `preferences.js` aplica data-theme, --text-scale e data-reduce-motion. Tema do sono tem prioridade temporária e nunca sobrescreve a preferência persistida. Botões têm texto, foco visível e altura mínima de 44px; desabilitados não executam ações. Os selects são nativos: popup e interação pertencem ao sistema operacional. Scrollbar global em preferences.css, com caminho para forced-colors. Motion reduzida remove transições decorativas. Texto de produto em frases diretas, sem tratar estimativas como diagnósticos.

Atividade nativa (14/10/2026): manter a página existente, com três leituras — tempo total, distância aproximada e pace médio — seguidas do traçado proporcional. O desenho não é mapa de ruas nem prova de precisão. Controles/status usam --ui-* e fluxo natural; uma coluna no celular e a 200%. Select nativo, ações de pelo menos 44px e ajuda extensa em disclosure. Listagem de até dez sessões confirmadas oferece Ver trajeto, sem substituir a rota de uma atividade em andamento. Não adicionar calorias gastas ou BPM como números produzidos pelo GPS.

O dashboard tem atalhos de água e atividade em Seu dia em foco. O cartão de Sono inteiro é um link para a página dedicada, com meia-lua e estado compacto; não contém botão aninhado. Hidratação oferece +250/+500 mL e desfazer o último registro confirmado nesta visita; o total manual continua separado, identificado como correção. Feedback de escrita é inline e não otimista. O formulário de métrica reutiliza dialog nativo, validação JS explícita e foco contido. Sem linha diária, os cartões dizem Sem registro; uma linha com zeros não autoriza inferir ausência de hábito ou campos preenchidos. Não introduzir placar fictício de completude.

Praticidade dos formulários (08/10/2026): Editar perfil fica na barra inicial, sem exigir percorrer todos os cartões. Editor nativo com duas colunas no desktop e uma no celular; ações aderentes pertencem ao formulário no desktop e voltam ao fluxo natural em telas estreitas. Contato tem largura de leitura de 640px. forms.css e auth-fields.css reutilizam --ui-* e o gradiente da marca; erros visíveis junto aos campos e status persistente, sem mensagens técnicas. Alterar foto é encontrável sem hover. No Início, os botões nomeiam o registro (refeições/minutos) ou correção (sono/água), em vez de Atualizar. Não há rebranding, novas metas ou troca de provedor nesta etapa.

## Do's and Don'ts

Importação revisável de treinos (piloto local, 14/10/2026): página secundária `treinos-arquivos.html` segue o cabeçalho e o fluxo natural de Sono/Alimentação, sem nova entrada na HUD. Arquivo e texto são alternativas; leitura local XLSX/CSV/TSV/TXT com cabeçalho, uma aba/grupo por vez. Selects nativos, confirmação explícita de kg, omissão de campos incompatíveis e alteração de dia existente. A prévia não grava: segue para o editor canônico do dia, com valores ambíguos em branco e orientação para resolvê-los. Exportação de dados confirmados em XLSX, sem identificação/métricas. Não promete interpretar texto corrido, DOCX, Google Drive ou fórmulas. Não é prescrição nem geração por IA. Novas telas reutilizam tokens e FormFields; arquivo não sai do dispositivo para análise.

Ampliação pedida em 15/10/2026: DOCX, PDF e fotos JPG/PNG de fichas de treino agora passam por extração local e conferência obrigatória. Mantém o mesmo formulário e a mesma página, sem nova HUD ou paleta. Foto original proporcional e texto completo em disclosure; tabela reconhecida editável antes da prévia. Avisar que OCR pode errar nomes, números e colunas; não prometer interpretação de manuscritos ou qualquer layout. Sem tabela clara, a pessoa organiza as colunas. Botão Cancelar leitura, status persistente, limite de dois minutos e nenhum envio a IA/Storage. O suporte a foto refere-se à ficha de treino, não a pratos. Esta ampliação substitui a exclusão de DOCX do piloto anterior; a geração educativa de treinos continua separada.

Calorias (piloto de 11/10/2026, simplificado a pedido do usuário): Alimentação mostra um único resumo diário com data, total confirmado, refeições e duas ações: Registrar calorias e Estimar com a Prisma. O editor aparece só ao registrar/editar/importar e volta a ficar oculto após salvar/cancelar. Ajuda extensa usa disclosure. A estimativa pertence à Prisma: seu Modal nativo pede alimentos/preparo/gramas e gera card na conversa com fontes, total e revisão antes de registrar; informações adicionais ficam recolhidas. Reusa tokens e controles existentes, sem paleta extra. Em 720px as grades ficam em uma coluna; texto e links quebram sem rolagem horizontal. Não representar calorias como cumprimento de meta nem verde/vermelho de saúde. Carga do treino fica no editor de dia como quarto campo opcional.

Alimentação (14/10/2026, após aprovação da página Sono): adota o mesmo cabeçalho secundário, largura de 680px, símbolo SVG de 80px e fluxo natural, agora compartilhados em metric-page.css. Total confirmado neutro como foco; Registrar calorias é a ação sólida e Estimar com a Prisma é um link secundário. Data, atualização e saída ficam em disclosure nativo. Lista de refeições sem cartão externo, com contador somente quando há registros. Editor surge entre resumo e lista para reduzir deslocamento; preservar revisão, validação e recuperação. Em falha que exige consultar novamente, abrir as opções para expor Atualizar registros. Sem nova identidade, meta calórica, macro ou alteração do backend.

Sono (remanejamento solicitado em 14/10/2026, substitui o painel no Início de 09/10): página própria, sem item novo na HUD. Cabeçalho mínimo com retorno ao Início e Configurações; uma coluna de até 680px, meia-lua SVG e relógio digital como foco. Começar/encerrar é a ação principal, sem dois botões concorrentes; meta, aviso e explicação ficam em details/summary nativo. Registro manual abre editor inline só quando solicitado, reutilizando FormFields e a escrita parcial de sono; não pode concorrer com sessão ativa. Sem painel de temporizador no Início ou Relatórios. Reutilizar os tokens, temas e dono compartilhado do sono. O visual aprovado também orienta a Alimentação, sem mudar o funcionamento do descanso. A landing substitui a antiga página Sobre.

Ferramentas da Prisma reutiliza Modal/IconButton do chat. Estilos de explicação são botões pressionáveis com rótulos; guias usam links permitidos e prévias de leitura/registro usam dialog nativo. Superfícies, bordas, texto e seleção adaptam os mesmos --ui-surface/--ui-border/--ui-text/--ui-muted/--ui-accent/--ui-on-accent de preferences.css, sem paleta nova. Grades viram uma coluna no celular; ações mantêm pelo menos 44px e o conteúdo longo é rolável no dialog. O registro assistido não é recomendação clínica nem ação executada pelo modelo.

Alimentação pela conversa (15/10/2026, piloto local): o composer é a entrada principal para descrever refeições e corrigir ingredientes; o Modal anterior fica como alternativa explícita em Ferramentas. Reutilizar o feed, Markdown seguro e card de fontes, sem nova paleta ou shell. O card conversacional é uma prévia estática, sem botão antigo que possa importar uma versão ultrapassada. Estimativa → pedir registro → prévia com data/total → confirmação por mensagem. Correção de refeição confirmada reutiliza o mesmo ID/revisão; outra refeição exige intenção explícita. Não anunciar gravado antes do banco. Limites do vocabulário e pesos pendentes ficam na conversa, sem total parcial aparentemente completo. A interpretação é local/conservadora, não fine-tuning nem leitura de foto.

- Preservar a marca e tornar as superfícies legíveis em ambos os temas.
- Reusar o dono compartilhado em todas as páginas.
- Não afirmar que o temporizador detecta sono ou que ausência de registro prova ausência de hábito.
- Não deixar a IA executar preferências, conceder consentimento ou alterar metas silenciosamente.
