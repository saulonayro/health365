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
  darkBackground: "#091b23"
  darkSurface: "#142d37"
  darkText: "#e4f1f4"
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
---
# Health365

## Overview

Produto de acompanhamento de hábitos, em português brasileiro, para web e Android. Preservar a identidade aprovada: o gradiente do verde ao azul da marca, SVGs consistentes e cores distintas das métricas. A landing tem registro de marca; as páginas internas priorizam leitura e ação, inclusive para usuários pouco familiarizados com tecnologia. Não introduzir uma nova identidade nesta etapa.

## Colors

Fonte canônica: `assets/css/paleta-profissional.css` para a paleta existente e `assets/css/preferences.css` para os tokens semânticos e tema noturno. Este documento espelha os tokens (modelo B), não gera CSS. Mapeamento: background/surface/text → --ui-bg/--ui-surface/--ui-text; darkBackground/darkSurface/darkText → esses mesmos tokens sob data-theme=dark. Gradiente mantém a marca; as áreas de leitura usam superfícies discretas. Tema não muda significado ou dados das métricas.

## Typography

Fonte local Segoe UI com fallback do sistema. Tamanhos em rem acompanham a preferência 100–200%, sem desabilitar zoom. Números de tempo usam tabular-nums. Textos e controles devem crescer sem esconder ações.

## Layout

Reaproveitar `responsive.css`; as novas configurações usam largura máxima de 900px e fluxo natural. Em telas estreitas, controles se empilham e os textos quebram. Não limitar a altura das páginas para acomodar tabelas. Navegação pode rolar horizontalmente.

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
