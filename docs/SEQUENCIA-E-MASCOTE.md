# Sequência, restauração e mascote

Decisões do usuário em 16/11/2026. Implementação **local, não publicada**. Referência conceitual: [continuidade e recuperação no Duolingo](https://www.duolingo.com/help/what-is-a-streak), sem copiar identidade nem modelo de cobrança.

## Regra do produto

- Continuam valendo duas de três metas com pelo menos 70%: sono, exercício e água. Alimentação não participa.
- São três restaurações gratuitas por mês civil, no fuso do perfil, sem acúmulo e sem compra de usos extras.
- Cada uso protege **um único dia perdido**. A janela implementada é ontem, desde que haja uma sequência até anteontem. Não recupera uma interrupção de vários dias, datas futuras ou qualquer data antiga escolhida pelo cliente.
- A pessoa escolhe restaurar e confirma a data e o custo de um uso. Consultar, abrir ou cancelar não consome nada. Não há consumo automático.
- A restauração faz uma ponte de continuidade: mantém os dias realmente conquistados antes da lacuna, mas não acrescenta um dia conquistado, não gera métricas nem marca metas como cumpridas. Um registro real posterior pode contar normalmente, uma única vez.
- Conta sem sequência anterior: mascote pronto. Sequência vigente: coração corredor com aura de chama. Sequência interrompida: mascote no gelo. Descongela após restauração confirmada ou no primeiro dia confirmado de uma nova sequência.
- Gelo/chama representam apenas a sequência no aplicativo, nunca uma avaliação da saúde da pessoa. Linguagem de retomada sem culpa, ameaça ou punição.

## Fontes e donos

- Metas reais e cálculo-base: migração `20261015213343_unify_nutrition.sql`, preservada pela extensão.
- Persistência/autoridade: `supabase/sql/18-sequencia-restauracao.sql`, após 14/16 e sequência v2. Ainda não aplicado no Supabase.
- Adaptador: `assets/js/features/streak.js`. Painel, confirmação e calendário: `streak-widget.js`; estilos existentes e `streak-widget.css`.
- Arte PNG transparente em `assets/mascot/`: ready/active/frozen, mesmo coração corredor, faixa verde com filete branco, braços cinza-escuros, tênis e luvas brancas de desenho animado. Não substitui a marca Health365 nem a Prisma.

## Contrato de dados e segurança

`sync_my_streak` mantém a resposta versão 2 e acrescenta `recovery.version=1`, limite/usados/disponíveis, mês, data de renovação, hoje no perfil, data elegível, estado do mascote e datas restauradas dos últimos sete dias.

`restore_my_streak(p_operation uuid,p_date date,p_month date)` obtém dono de `auth.uid()`, exige sessão ativa e MFA quando configurado e confere data/mês no servidor. Nunca aceita um `user_id` fornecido pelo cliente. Mesmo ID ou mesmo dia já restaurado devolve recibo sem nova cobrança. Um ID não pode ser reaproveitado para outra data.

O livro `health365_private.streak_restorations` não tem acesso direto dos clientes. Locks transacionais por conta e unicidade `(user_id,charged_month,slot)`, com slot entre 1 e 3, protegem o limite mesmo com abas simultâneas. Sem chave administrativa no cliente. Exportação pessoal inclui data protegida, mês, slot e horário próprios; exclui identificadores de operação. Exclusão efetiva da conta elimina o livro pelo FK em cascata, não por nova tarefa automática.

`streak_days.success` continua significando **metas realmente cumpridas**. Uma data protegida é mostrada com **R**, borda tracejada e descrição “Dia restaurado, sem metas confirmadas”, nunca com ✓. `streaks.last_success_date` passa a ser a **âncora de continuidade**, podendo apontar para o dia protegido; não deve ser usado como evidência de cumprimento das metas. Isso preserva o consumidor legado de sequência da Prisma. Para dias efetivamente conquistados, consultar `streak_days.success`.

O cliente fixa conta/JWT/data/mês/ID da confirmação. Duplo clique é bloqueado; timeout é limitado; falha não reduz saldo nem inventa sucesso. Repetir exige reconsulta e conserva o ID enquanto a página existir. Recarregar a página pode criar outro ID, mas a unicidade de conta/data no banco ainda impede novo gasto. Troca de conta descarta resultados tardios. Retorno à página revalida pelo servidor. Backend sem a extensão mostra atualização pendente, sem oferecer restauração nem afirmar saldo real.

## Verificação e liberação

### Animação do descongelamento

Pedido adicional de 16/11: após um recibo novo confirmado, mostrar gelo rachando, salto para fora, corrida articulada no lugar e aura de chama crescendo, nesta ordem. Ritmo elástico 2D observado no [GIF de referência](https://br.pinterest.com/pin/801500064969910386/); nenhuma mídia de terceiros é incorporada. A cena dura até 4,85s e então pausa, sem som ou flashes. É possível fechar desde o primeiro quadro; não há espera obrigatória nem novo desconto. Uma resposta de replay não a repete. Recomeçar uma sequência muda o mascote normalmente, sem simular restauração.

`streak-widget.js` controla fases e cancelamento; `streak-thaw.css` anima as camadas SVG e o corpo PNG. A arte `heart-runner-body.png`, editada pela ferramenta integrada de imagens a partir da versão pronta, preserva coração/rosto/faixa e remove membros apenas para a montagem. Instrução de edição: isolar corpo, rosto e faixa em transparência, preservando cores e contornos; sem gelo, chamas, braços ou pernas nessa camada. A cena final recompõe duas mãos enluvadas, duas pernas e dois tênis articulados — não usa essa camada sozinha como mascote. Artes estáticas triste/comemorando continuam preservadas.

UI decorativa independente da escrita: recibo, proprietário, saldo e continuidade continuam nos controles existentes. Falha, conta trocada, replay e timeout não disparam a cena; ocultar/navegar/fechar limpa timers. Preferência de movimento reduzido do app ou sistema, arte ainda não disponível ou erro de carregamento exibem confirmação estática, nunca membros soltos. Nenhuma nova permissão, biblioteca, política mensal ou publicação online.

Verificação desta ampliação: 632 testes de unidade/contrato aprovados; os dez testes focados de recuperação também passaram após o ajuste final. Oito suítes SQL configuradas foram executadas em bancos descartáveis (nenhum SQL alterado). Builds e integridade aprovados: 367 arquivos públicos web, 368 Android, 25 HTMLs e 35 CSSs. No Chromium/IAB, fases reais observadas em desktop 1280×900 e celular 390×844, com matrizes de transformação diferentes durante a corrida. Cena estática/reduzida conferida em 16 combinações de viewport, tema e escala 100/125/150/200%, dentro da viewport e sem extravasamento horizontal. Escape retorna ao painel, mantém saldo confirmado, e falha não abre animação. Console sem erros/avisos na prévia final. A pose final mantém dois tênis separados e duas mãos visíveis; ciclos CSS também são finitos, além do cancelamento por timers.

O teste de navegador usou apenas fixture local, com CSP bloqueando o banco real. A captura isolada de um instante não comprova movimento por si só: foram observadas as fases e mudanças de transformação ao longo do fluxo. O primeiro lote extenso de verificações ultrapassou o tempo do controlador; a matriz foi repetida em quatro lotes e concluída. A auditoria strict conservou os mesmos 80 achados anteriores, sem novos achados; não é strict-clean. `designmd` continua indisponível, sem instalação de dependência ou alteração nos tokens. Publicação online, novo APK e teste em aparelho físico permanecem separados.

- `node --test tests/streak-*.test.mjs`: parser, dono/JWT, confirmação/cancelamento, repetição, erro, troca de conta e calendário.
- `node tests/sql/streak-recovery.mjs`: PostgreSQL descartável com Auth fictício, sem conexão ao banco online; concorrência, três usos, não acúmulo, métricas intactas, exportação, ACL, MFA e sessão revogada.
- Prévia isolada: `node tests/ui-server.mjs`; cenários `streak-recovery-frozen`, `active`, `ready`, `exhausted`, `failure` e `old-server`. Estes são dublês, não testes de integração com Supabase real.
- CI inclui a suíte SQL e builds web/mobile. Build e captura responsiva não substituem homologação em telefone.

Publicação coordenada exige nova autorização, conferência das dependências 14/16 e revisão dos consumidores antigos. Não reaplicar o SQL 18, não executar instalador de banco nem contornar bloqueios anteriores de publicação. Esta etapa não alterou o APK 1.12.1 já entregue, o banco online ou o protótipo visual da Comunidade.

### Refino da corrida — 16/11/2026

Após a gravação enviada pelo usuário, a corrida passou a usar oito poses de apoio, impulso e recuperação. As pernas têm coxa/joelho/tornozelo independentes; o tênis compensa a rotação durante o apoio. Os cinco ciclos de 0,62s cobrem exatamente os 3,1s já reservados à corrida, sem atrasos negativos entre os lados. Ombros e cotovelos separados substituem o braço rígido em U, com luvas ligadas aos punhos. A correção adicional do lado direito considera a anatomia espelhada: as mãos sobem e descem em oposição, em vez de contrarrotacionar a articulação errada.

Textos de estado e faixas de cor passam a dizer sequência, incluindo “Sua sequência está ativa. Siga no seu ritmo.” O fogo mantém a ilustração, mas suas camadas laranja/amarela fluem com ritmos diferentes, sem pulsação de opacidade ou movimento infinito. Gelo, salto, início das chamas, fim aos 4,85s, redução de movimento e controle de recibos continuam nos donos existentes.

Novos testes em `tests/streak-gait.test.mjs` reproduziram as lacunas antes das correções: oposição das pernas, apoio plano, levantamento do pé, fechamento dos ciclos, articulação dos cotovelos, direção do braço direito, texto e camadas do fogo. Depois do último ajuste, os 29 testes focados de sequência passaram. Conferência visual em Chromium/IAB com fixture local, 390×844 e 1280×900: poses diferentes durante a corrida, duas mãos e tênis completos, Escape devolvendo o foco e saldo confirmado preservado. Movimento reduzido com tema escuro/texto 200% continua estático e sem extravasamento horizontal. Não equivale a teste em aparelho físico.

Verificação final após texto/fogo/braço direito: 637 testes de unidade/contrato aprovados, sem falhas ou ignorados (`node --test --test-concurrency=1 tests/*.test.mjs`); smoke de 25 páginas aprovado. A primeira execução isolada esbarrou nas restrições de HTTP loopback/links temporários; a repetição autorizada fora do isolamento passou, sem conexão ao banco online. Builds web/mobile, cópia Android e integridade final passaram (367 arquivos web/368 Android, 25 HTMLs/35 CSSs). Auditoria strict conserva exatamente os mesmos 80 achados anteriores; não é strict-clean. Matrizes das duas camadas do fogo mudam independentemente durante a cena e pausam ao fim; modo reduzido não tem partes animadas e usa a frase nova. `git diff --check` passou no escopo. O APK entregue conserva o SHA-256 `1a651621ff12d01844b40a43292285d15e562d2432e0185559d0dbe78e4bf7f5`. Sem publicação, SQL ou geração de novo APK nesta revisão.

### Evidência de 16/11/2026

629 testes de unidade/contrato aprovados, sem ignorados; 15 suítes SQL/backup/restore executadas em fixtures locais, incluindo nove grupos novos de restauração. A validação foi retomada em etapas: a fixture do fuso respeitou a coluna administrada pelo servidor, e os pacotes foram refeitos após a conferência detectar CSS Android anterior ao ajuste final. Não se ampliou o grant de perfis nem se ignorou o teste de integridade.

Builds web/mobile, cópia Android e integridade final aprovados: 365 arquivos públicos web, 366 no Android, 25 HTMLs e 34 CSSs. O arquivo APK entregue permaneceu preservado (19.072.347 bytes); copiar assets para o projeto Android não atualiza esse APK.

Navegador Chromium/IAB com dados fictícios: 390×844 e 1280×900, temas claro/escuro, escalas 100/125/150/200% (16 combinações), sem extravasamento horizontal do painel ou saída de seus limites da viewport. Confirmados: revisão/cancelamento sem gasto; 3→2 somente após recibo; fogo/gelo; data protegida com R; falha sem desconto visual; saldo esgotado; servidor antigo; Escape/retorno de foco e confirmação centralizada no celular/200%. Não equivale a teste físico Android, Safari ou leitor de tela.

Auditoria estática strict: **80 alertas existentes**, principalmente a heurística de botões com eventos externos e regras de textarea em donos separados; nenhum aponta para os arquivos da nova restauração. Não é resultado strict-clean nem certificação de toda a interface. Os contratos existentes de triagem passaram. O lint externo `designmd` não estava instalado e `npx` não estava disponível; não foi adicionada dependência apenas para lint. Frontmatter/tokens não foram alterados.

### Ajuste de orientação do braço direito — 16/11/2026

Na revisão seguinte, a montagem revelou que o braço do lado direito não era um espelho completo: as rotações isoladas deixavam punho/luva e dobra apontados para fora do corpo. A montagem agora espelha o grupo inteiro no ombro direito e mantém ombro, cotovelo e luva na mesma pose local do esquerdo; os dois cotovelos dobram em direção ao torso. Corpo e membros continuam compartilhando o balanço do corredor, sem alterar duração, fases, ilustração ou texto.

Regressão reproduzida primeiro pelo teste da cena SVG (faltava `scale(-1 1)` no braço direito); depois da correção, `node --test tests/streak-gait.test.mjs tests/streak-recovery.test.mjs` passou: 15 testes aprovados. A fixture de navegador local não ficou disponível nesta sessão, então esta correção foi verificada pela montagem real em jsdom e pelos testes geométricos/CSS, não por captura visual nem por aparelho físico.
