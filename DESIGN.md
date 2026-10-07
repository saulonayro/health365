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

Reaproveitar `responsive.css`; as novas configurações usam largura máxima de 900px e fluxo natural. Em telas estreitas, controles se empilham e os textos quebram. Não limitar a altura das páginas para acomodar tabelas. Navegação pode rolar horizontalmente.

Prisma tem uma exceção de shell conversacional: sidebar de 256px no desktop, drawer modal no celular, um scroller de mensagens e composer no rodapé. Texto ampliado ou teclado/viewport curta restaura fluxo natural para não esconder controles. React e Tailwind 3 (sem preflight global) compilam exclusivamente esta rota, pelo esbuild existente; não reescrever as demais páginas. CSS do chat adapta --ui-* do dono compartilhado. Tema claro preserva verde/azul; tema noturno preserva os tons Discord aprovados. Ícones Lucide de 20px, alvos de 44px, marca Prisma por Sparkles. Foco do textarea é desenhado no contorno do composer, sem remover o indicador.

## Elevation & Depth

Manter bordas e sombra discreta existentes; noturno usa diferença de superfície para hierarquia, não fundos brancos.

## Shapes

Configurações e modo sono: cartões 1rem, controles .5rem. Manter os SVGs existentes sem emojis novos.

## Components

Preferências é o dono compartilhado de tema, escala e movimento. `preferences.js` aplica data-theme, --text-scale e data-reduce-motion. Tema do sono tem prioridade temporária e nunca sobrescreve a preferência persistida. Botões têm texto, foco visível e altura mínima de 44px; desabilitados não executam ações. Os selects são nativos: popup e interação pertencem ao sistema operacional. Scrollbar global em preferences.css, com caminho para forced-colors. Motion reduzida remove transições decorativas. Texto de produto em frases diretas, sem tratar estimativas como diagnósticos.

## Do's and Don'ts

- Preservar a marca e tornar as superfícies legíveis em ambos os temas.
- Reusar o dono compartilhado em todas as páginas.
- Não afirmar que o temporizador detecta sono ou que ausência de registro prova ausência de hábito.
- Não deixar a IA executar preferências, conceder consentimento ou alterar metas silenciosamente.
