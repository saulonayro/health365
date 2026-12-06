# Estado verificável da entrega — 06/12/2026

Este registro separa fontes, pacotes e ambientes. Não utilizar um resultado local para afirmar que uma função publicada ou um sensor físico foi homologado.

## Código e versão

- O projeto mantém HTML, CSS e JavaScript para a maior parte das páginas; a conversa da Prisma também usa React e Tailwind. O mesmo frontend é empacotado para Android com Capacitor.
- `assets/release.json` identifica o pacote web preparado como **1.13.7**, build `4cae5b9996be`. `android/app/build.gradle` declara `versionName 1.13.7` e `versionCode 23`. O APK de teste anterior está em `exports/health365-1.13.7-debug.apk` e não entra no Git; ele não contém necessariamente os ajustes visuais deste build web.
- Antes desta nova implantação, em 06/12, `https://health365-homologacao.pages.dev/assets/release.json` respondia `1.13.7`, build `c24e24132b85`. A implantação de dezembro encontrada no painel é por **envio direto**; o projeto Pages ainda não está vinculado ao repositório Git. Push e publicação são etapas separadas.
- O `main` público anterior terminava em 15/10/2026. Logo, esse histórico antigo não pode ser apresentado como origem automática da versão web de dezembro. O repositório contém validação em CI, **não** um fluxo de deploy do Cloudflare. Publicação web e push no GitHub são etapas distintas.

## Banco de homologação

Destino exclusivo `qvlrehdgsdlpgjyhllbc`. Consulta somente de metadados em 06/12 encontrou 21 tabelas no schema `public` e 16 em `health365_private`, todas com RLS ligada. As funções públicas `community(p_action text, p_data jsonb)` e `community_friends(p_action text, p_data jsonb)` existem. `community_config.enabled` e `friends_config.enabled` estavam **false**; `community_config.auto_publish` estava true, mas não ativa o mural enquanto `enabled` for false. Isso comprova presença de estrutura, não o fluxo completo de cadastro, permissões, moderação ou uso por menores. Nenhuma escrita foi feita nessa conferência.

## Verificação automatizada

- `node tests/smoke.mjs` passou em 06/12: 25 páginas e 24 arquivos essenciais.
- `node --test --test-concurrency=1 'tests/*.test.mjs'` executou **713 testes, todos aprovados**, incluindo as regressões de privacidade do perfil, navegação móvel e retirada do comparativo detalhado. A suíte foi executada com permissões locais suficientes para seus testes de loopback e link simbólico. Uma execução anterior no sandbox havia falhado nesses pontos por `EACCES`/`EPERM`, não por defeito confirmado do produto.
- `node scripts/build-cloudflare.mjs`, `node tests/integrity.mjs --web` e `node tests/smoke.mjs` passaram; o build produziu 378 arquivos, a conferência de integridade verificou 376 arquivos públicos e o smoke cobriu 25 páginas e 24 arquivos essenciais. `pnpm test` e os roteiros SQL/CI completos **não** foram reexecutados nesta conferência.
- Na prévia local isolada, seis páginas representativas foram verificadas em 320 e 768 px com as quatro opções reais de texto (100%, 125%, 150% e 200%): **48 combinações** sem rolagem horizontal ou corte dos contêineres inspecionados. Outras páginas internas foram percorridas em 320 px/200%, também sem rolagem horizontal. O seletor de acessibilidade foi testado ao passar de 100% para 200% e voltar. Isso não prova funcionamento em todo aparelho, navegador, conteúdo ou tecnologia assistiva. O site permanece em HTML/CSS/JavaScript; **Flutter não foi adotado**.
- Os testes usam fixtures e dados fictícios. Mesmo um resultado local integralmente verde não validaria o serviço real, uma conta nova, GPS com tela apagada, sincronização com relógio ou efeitos sobre hábitos.

## Antes de demonstrar como versão atual

1. Executar build web e conferência de integridade, implantar `dist/` no projeto de homologação e comparar versão **e** fluxos visíveis no domínio publicado.
2. Conferir no GitHub o commit do `main` e a execução do workflow; commit não equivale a deploy do Pages.
3. Testar com conta de teste autorizada: cadastro, confirmação por e-mail, login, 2FA e campos corporais opcionais. Não usar dados de estudantes reais.
4. Instalar o APK identificado em aparelho e registrar data, modelo, permissões e resultado de caminhada externa, segundo plano, sono e relógio. Testes antigos de versões diferentes não validam automaticamente a 1.13.7.
5. Manter comunidade e amizades desativadas até validar moderação, proteção de menores, consentimento e fluxo entre duas contas. Não afirmar eficácia clínica, melhoria de hábitos ou conformidade integral com LGPD/WCAG sem avaliação própria.
