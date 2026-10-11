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

## Typography

Fonte local Segoe UI com fallback do sistema. Tamanhos em rem acompanham a preferência 100–200%, sem desabilitar zoom. Números de tempo usam tabular-nums. Textos e controles devem crescer sem esconder ações.

## Layout

Reaproveitar `responsive.css`; as novas configurações usam largura máxima de 900px e fluxo natural. Em telas estreitas, controles se empilham e os textos quebram. Não limitar a altura das páginas para acomodar tabelas. Desktop mantém a navegação superior com rolagem quando necessária.

Evolução de experiência em 07/10/2026: até 720px, as páginas internas usam a navegação inferior compartilhada de `mobile-navigation.js`/`preferences.css`, com Início, Histórico, Prisma, Perfil e disclosure nativo Mais. As páginas secundárias continuam acessíveis com rótulos completos. A navegação superior é o fallback se esse módulo falhar; landing e autenticação não ganham navegação privada. Espaço inferior medido, safe area e altura do chat evitam cobrir o conteúdo. Foco em campo de entrada esconde temporariamente a barra, sem restringir zoom. Ícones fixos de 24px e alvos de pelo menos 44px; os rótulos acompanham a escala de texto. Em 200%, a barra usa duas linhas e remove apenas os ícones decorativos para preservar os nomes ampliados.

Prisma (rolagem revisada por pedido do usuário em 11/10/2026): a página é o dono da rolagem vertical, incluindo mensagens e composer em fluxo natural, sem shell de altura fixa. Sidebar de 256px aderente no desktop e drawer modal no celular; somente histórico lateral, diálogos, código/tabelas e textarea longo mantêm rolagem delimitada. Cabeçalho aderente com link Escrever para o campo; texto ampliado ou viewport curta devolve o cabeçalho ao fluxo para não esconder controles. React e Tailwind 3 (sem preflight global) compilam exclusivamente esta rota, pelo esbuild existente; não reescrever as demais páginas. CSS do chat adapta --ui-* do dono compartilhado. Tema claro preserva verde/azul; tema noturno preserva os tons Discord aprovados. Ícones Lucide de 20px, alvos de 44px, marca Prisma por Sparkles. Foco do textarea é desenhado no contorno do composer, sem remover o indicador.

## Elevation & Depth

Manter bordas e sombra discreta existentes; noturno usa diferença de superfície para hierarquia, não fundos brancos.

## Shapes

Configurações e modo sono: cartões 1rem, controles .5rem. Manter os SVGs existentes sem emojis novos.

## Components

Treinos (09/10/2026): folha semanal com sete seletores de dia, nome do treino e lista ordenada de exercícios. Grades de sete/quatro/duas colunas viram campos empilhados no celular e texto a 200%; não introduzir outra paleta. `treinos.css` consome --ui-* de preferências e o gradiente existente. Séries/repetições são dados informados, não recomendações. Estado vazio convida a montar o treino; descanso é explícito. O lembrete diário permanece em Configurações, sem formulário duplicado ou novo alarme paralelo.

Extensão aprovada nesta conversa: tipo de treino sem seleção automática. Prisma oferece exemplos gerais após escolhas e autorização explícitas, em Modal existente e selects nativos. Cartão do modelo → escolher dia → página treino-editar.html → revisão → Salvar. Não cria prescrição nem atividade realizada. A semana em treinos.html é somente leitura, com acesso explícito à edição do dia selecionado. Editor dedicado conserva validação, revisão concorrente e confirmação de descarte; salvar/cancelar retorna ao mesmo dia. Cronômetro somente na visualização, separado do cronograma, com texto tabular e botões rotulados; pausas e conclusão têm status persistente, sem atualização otimista da métrica. Os dois temas consomem os mesmos tokens e grades responsivas.

Preferências é o dono compartilhado de tema, escala e movimento. `preferences.js` aplica data-theme, --text-scale e data-reduce-motion. Tema do sono tem prioridade temporária e nunca sobrescreve a preferência persistida. Botões têm texto, foco visível e altura mínima de 44px; desabilitados não executam ações. Os selects são nativos: popup e interação pertencem ao sistema operacional. Scrollbar global em preferences.css, com caminho para forced-colors. Motion reduzida remove transições decorativas. Texto de produto em frases diretas, sem tratar estimativas como diagnósticos.

O dashboard tem atalhos de água, modo sono e atividade em Seu dia em foco. Hidratação oferece +250/+500 mL e desfazer o último registro confirmado nesta visita; o total manual continua separado, identificado como correção. Feedback de escrita é inline e não otimista. O formulário de métrica reutiliza dialog nativo, validação JS explícita e foco contido. Sem linha diária, os cartões dizem Sem registro; uma linha com zeros não autoriza inferir ausência de hábito ou campos preenchidos. Não introduzir placar fictício de completude.

Praticidade dos formulários (08/10/2026): Editar perfil fica na barra inicial, sem exigir percorrer todos os cartões. Editor nativo com duas colunas no desktop e uma no celular; ações aderentes pertencem ao formulário no desktop e voltam ao fluxo natural em telas estreitas. Contato tem largura de leitura de 640px. forms.css e auth-fields.css reutilizam --ui-* e o gradiente da marca; erros visíveis junto aos campos e status persistente, sem mensagens técnicas. Alterar foto é encontrável sem hover. No Início, os botões nomeiam o registro (refeições/minutos) ou correção (sono/água), em vez de Atualizar. Não há rebranding, novas metas ou troca de provedor nesta etapa.

## Do's and Don'ts

Calorias (piloto de 11/10/2026, simplificado a pedido do usuário): Alimentação mostra um único resumo diário com data, total confirmado, refeições e duas ações: Registrar calorias e Estimar com a Prisma. O editor aparece só ao registrar/editar/importar e volta a ficar oculto após salvar/cancelar. Ajuda extensa usa disclosure. A estimativa pertence à Prisma: seu Modal nativo pede alimentos/preparo/gramas e gera card na conversa com fontes, total e revisão antes de registrar; informações adicionais ficam recolhidas. Reusa tokens e controles existentes, sem paleta extra. Em 720px as grades ficam em uma coluna; texto e links quebram sem rolagem horizontal. Não representar calorias como cumprimento de meta nem verde/vermelho de saúde. Carga do treino fica no editor de dia como quarto campo opcional.

Modo sono (09/10/2026): painel compacto no Início, logo após as métricas. Duas colunas no desktop e uma no celular; controles principais sempre visíveis, opções em details/summary nativo. Relatórios contém resultados, sem controles do temporizador. Reutilizar os tokens e o dono compartilhado do sono. A landing substitui a antiga página Sobre.

Ferramentas da Prisma reutiliza Modal/IconButton do chat. Estilos de explicação são botões pressionáveis com rótulos; guias usam links permitidos e prévias de leitura/registro usam dialog nativo. Superfícies, bordas, texto e seleção adaptam os mesmos --ui-surface/--ui-border/--ui-text/--ui-muted/--ui-accent/--ui-on-accent de preferences.css, sem paleta nova. Grades viram uma coluna no celular; ações mantêm pelo menos 44px e o conteúdo longo é rolável no dialog. O registro assistido não é recomendação clínica nem ação executada pelo modelo.

- Preservar a marca e tornar as superfícies legíveis em ambos os temas.
- Reusar o dono compartilhado em todas as páginas.
- Não afirmar que o temporizador detecta sono ou que ausência de registro prova ausência de hábito.
- Não deixar a IA executar preferências, conceder consentimento ou alterar metas silenciosamente.
