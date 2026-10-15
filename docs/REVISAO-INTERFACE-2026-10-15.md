# Revisão da interface — 15/10/2026

## Escopo e decisões

Revisão local de responsividade, praticidade, hierarquia e consistência. Foram preservados a identidade verde/azul, o noturno preto-violeta, as cores semânticas das métricas e os controles nativos. Não houve publicação, commit, geração de APK, alteração de tabelas, credenciais, consentimentos ou serviços remotos. Alterações anteriores existentes no repositório foram preservadas.

As orientações de design e consistência direcionaram a reutilização dos tokens existentes, o mesmo mapa de navegação em desktop/mobile e o uso de disclosures nativos para informações secundárias. Não houve redesenho da marca.

## Mudanças e feedback

| Área | Antes | Depois |
| --- | --- | --- |
| Cabeçalho desktop | Muitos destinos numa faixa com links cortados | Início, Histórico, Prisma e Perfil; demais destinos no menu Mais, como no mobile |
| Menu Mais | Nova superfície herdava branco obrigatório do cabeçalho no tema claro | Texto e estado ativo usam tokens do tema; Escape fecha e devolve foco; clique externo fecha |
| Início no celular | Atalhos repetidos e explicações longas antes das métricas | Resumo menor, explicações em Sobre os registros, ações preservadas nos cartões |
| Métricas no desktop | Três cartões e um isolado em algumas larguras | Duas colunas em larguras intermediárias, quatro em telas largas, uma com texto a 200% |
| Acesso à alimentação | Link cru com apresentação diferente do restante | Ação Calorias e refeições com ícone e estilo compartilhado |
| Treinos | Importação, lembrete e atualização competiam com os dias da semana | Opções do cronograma recolhidas; abrem automaticamente em erro de carregamento para mostrar Atualizar |
| Cronômetro | Explicação técnica extensa antes de começar | Instrução curta; detalhes de registro continuam acessíveis por disclosure |
| Importação | Limites e privacidade ocupavam muito espaço | Limites essenciais visíveis; detalhes preservados em seção expansível |
| Histórico | Filtro sem rótulo explícito; rolagem da tabela pouco evidente | Filtro nomeado, dica de rolagem e região focável por teclado |
| Relatórios | Título longo e gráficos sem nome acessível | Título direto e seis gráficos com nomes e indicação textual das alternativas existentes |

O cache passou de v21 para v22 para que uma publicação futura possa atualizar os arquivos. O site hospedado não foi alterado nesta rodada.

## Evidências frescas

- Suíte JavaScript: **388 testes aprovados, zero falhas, zero ignorados**, com concorrência 2.
- SQL: **35 verificações aprovadas** — Prisma 13, cronogramas 7, sessões de treino 7, calorias 8. Usou PostgreSQL descartável em loopback, não o Supabase real.
- Smoke: **22 páginas e 25 arquivos essenciais** aprovados.
- Build mobile e sincronização Capacitor Android concluídos, **sem compilar APK**.
- Integridade: **333 arquivos públicos idênticos** entre fonte, dist e Android; 22 HTMLs balanceados, 26 CSSs e fontes JS/TS analisados. SQL, segredos e fixtures não foram empacotados.
- `git diff --check`: aprovado.
- Validador oficial `designmd lint DESIGN.md`: zero erros, zero avisos. Não foi adicionado ao package.json.
- Busca de diálogos nativos e alvos clicáveis não semânticos nos arquivos alterados desta rodada: nenhum resultado.

### Navegador

Ambiente local isolado em 127.0.0.1:4173, com autenticação e dados fictícios; nenhuma gravação na conta real. A aba hospedada do usuário foi preservada.

- Geometria de 21 telas verificada em 320px com preferência de texto 200%, sem transbordamento horizontal da página. Tabelas mantêm rolagem interna intencional.
- Dez telas internas verificadas em 390px no noturno padrão.
- Verificações direcionadas de composição e menu em 768px, 1280px e 1440px; desktop também com texto a 200% no tema claro.
- Menu aberto, Escape, foco devolvido, links secundários e contraste claro/noturno conferidos.
- Filtro de histórico alterado e tabela rolada por ArrowRight com foco na região.
- Estado de erro dos treinos conserva a recuperação visível; opções normais ficam recolhidas.
- Preferências do ambiente de teste restauradas para noturno/100%, animações normais; override de viewport removido ao concluir.

Capturas: `health-inicio-revisao-desktop.png`, `health-inicio-revisao-mobile.png` e `health-treinos-revisao-mobile.png`, na pasta de artefatos desta conversa.

## Limitações e próximos passos

1. **Alimentação ainda tem dois modelos:** o painel/Histórico/Relatórios conservam a porcentagem legada de refeições saudáveis; a página nova registra calorias. Unificar a apresentação e o contrato de dados é a próxima melhoria de utilidade, não uma simples troca de rótulo. Nenhuma conversão foi feita aqui.
2. **Auditoria estática não zerada:** o scanner premium retornou 49 alertas: 47 de botões sem ação detectável no HTML literal e dois de textarea sem resize detectável. Há eventos em JavaScript externo e `resize:none` em CSS externo que esse detector não acompanha; os testes exercitam esses fluxos. Isso não autoriza chamar o relatório de aprovado: permanece necessária uma triagem individual rastreável de todos os alertas. JSON: `health-ui-review-audit-2026-10-15.json`, nos artefatos da conversa.
3. A CSP do servidor de testes bloqueia intencionalmente o service worker; a tela de configurações apresenta recuperação nesse ambiente. Esta rodada não homologou push, Google/CAPTCHA, câmera ou GPS reais.
4. Texto ampliado da aplicação não equivale a uma certificação de zoom de todos os navegadores. Não houve auditoria integral WCAG nem teste com leitor de tela; os gráficos ainda não ganharam tabelas de dados equivalentes completas.
5. Faltam validação física no Android (incluindo teclado e Voltar), aprovação visual do usuário e publicação posterior para que estas mudanças apareçam no endereço hospedado.
