# Health365 — redesign visual global

## Intenção

Renovar visualmente a landing e as páginas do site para que o Health365 pareça um produto único, acolhedor e fácil de usar em celular, tablet, notebook e monitor. A prioridade é ajudar a pessoa a entender o próximo passo e os próprios registros, sem parecer uma ferramenta clínica.

## Objetivos

- Unificar hierarquia, espaçamento, superfícies, botões, cabeçalhos e estados entre páginas públicas, autenticação e áreas internas.
- Corrigir cortes, sobreposições, desalinhamentos e rolagem horizontal acidental em larguras pequenas, intermediárias e grandes e com texto ampliado.
- Melhorar a landing sem colocar ações de usuário autenticado no cabeçalho público.
- Manter navegação, textos de produto, rótulos, destinos, autenticação, gravações e permissões.
- Separar a nova aparência das correções técnicas para que a camada visual possa ser desativada sem reverter as correções.

## Não objetivos e limites

- Não trocar o logo, o nome Health365, as cores de marca verde/azul nem as cores semânticas das métricas.
- Não redesenhar os fluxos funcionais do app, remover recursos úteis, alterar textos ou links, nem mudar contratos de API/banco.
- Não publicar no Cloudflare/Supabase, gerar APK ou commitar como parte desta revisão.
- Não introduzir fontes, bibliotecas, ícones ou chamadas externas novas.
- O escopo visual é o site e suas rotas HTML/CSS compartilhadas; layouts Android nativos fora do WebView não serão alterados.

## Abordagens consideradas

1. **Rebranding completo:** trocar logo e paleta para dar aparência inteiramente nova. Não escolhido; o autor pediu preservar logo e cores de marca.
2. **Redesign global em uma camada reversível (proposta):** estabelecer um sistema visual novo para todas as rotas, mantendo marca e comportamento. Concentrar os tratamentos estéticos em `assets/css/visual-refresh.css`, carregado por um único ponto compartilhado. Ajustes de responsividade com impacto funcional e a correção de navegação ficam nos donos técnicos existentes. Desativar a importação da camada devolve a aparência anterior sem desfazer correções técnicas.
3. **Reescrever os estilos atuais diretamente:** poderia produzir o mesmo resultado, mas torna difícil separar e reverter mudanças visuais de correções responsivas; não atende tão bem ao requisito de rollback.

## Direção visual proposta — “rotina clara”

Tratar o Health365 como um caderno cotidiano de hábitos: confiável e organizado, sem estética hospitalar ou aparência genérica de painel administrativo. A landing pode expressar mais personalidade; as páginas de produto priorizam leitura rápida, ação e contexto.

- **Marca e cores:** manter o logo aprovado, os valores verdes/azuis da marca, cores das métricas e mapeamento claro/noturno. Reservar o gradiente de marca para momentos de identidade e ações principais; usar neutros existentes para leitura e agrupamento.
- **Tipografia:** manter Segoe UI/system-ui e pt-BR; criar hierarquia consistente entre título da página, título de seção, texto, metadado e números, com altura de linha e quebra adequadas.
- **Layout:** estabelecer um alinhamento comum para conteúdo, cabeçalho e navegação; largura de leitura mais contida em formulários/texto e espaço maior para dados/relatórios. Mobile-first; páginas permanecem em fluxo natural. Cards são usados para agrupar tarefas ou dados relacionados, não como moldura redundante em cada bloco.
- **Componentes:** um tratamento coerente para ações primárias/secundárias/destrutivas, campos, cartões, avisos, estados vazios e diálogos. Preservar nomes e comportamento existentes.
- **Assinatura visual:** uma linha-guia verde→azul e marcadores discretos de seção inspirados em acompanhamento diário, aplicados com contenção; nunca representar progresso, estado ou dado que não existe.
- **Movimento:** manter apenas movimentos com função; respeitar `prefers-reduced-motion` e a preferência existente do app.
- **Acessibilidade:** alvos de toque amplos, foco visível, contraste, nomes acessíveis, zoom e escala de texto sem cortes; considerar WCAG 2.2 AA como alvo, sem declarar certificação.

## Responsividade e validação propostas

- Auditar todas as páginas HTML e componentes compartilhados, agrupando problemas por dono comum antes de aplicar correções.
- Cobrir larguras de 320px até telas desktop amplas, alturas curtas, quatro escalas de texto (100%, 125%, 150%, 200%) e temas claro/noturno. Não esconder informação importante em hover nem depender de largura mínima de 320px.
- Validar no navegador páginas representativas de cada grupo (landing, autenticação, dashboard, formulários, tabela/relatório, Prisma, configurações e Comunidade) e fazer varredura das demais rotas quanto a overflow horizontal, controles fora da tela e erros de console.
- Preservar a navegação atual, campos, IDs, estado, operações e respostas em sucesso/falha. Atualizar testes de regressão para provar o limite entre a camada visual reversível e correções técnicas persistentes.
- O HTML atual da landing não contém a ação Configurações; `preferences.js` injeta esse link em qualquer cabeçalho elegível. Corrigir o critério para não inserir navegação de conta na landing pública. Esse ajuste técnico permanece ativo mesmo com o redesign visual desligado.

## Reversão

A camada estética ficará isolada em `assets/css/visual-refresh.css`, importada por um único ponto compartilhado. A reversão consiste em desativar essa importação, restaurando as folhas visuais anteriores. Correções funcionais/responsivas e a exclusão da ação injetada na landing permanecem nos seus módulos técnicos. Não serão removidos estilos antigos durante a primeira versão; a limpeza só seria uma etapa posterior após aprovação.

## Critério de aceite

O autor aprova primeiro esta direção; depois da implementação, aprova ou rejeita a aparência antes de qualquer publicação. A nova camada deve ser reversível por um único ponto, manter cores/logo e conteúdo/fluxos existentes, passar os testes focados e a varredura visual responsiva prevista, sem alterações no banco, publicação, APK ou commit.
