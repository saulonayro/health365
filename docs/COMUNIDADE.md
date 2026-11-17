# Comunidade e conquistas — contrato de liberação

Requisito do autor em 14/11/2026: mural legível por visitantes, interação de usuários, moderação pelo próprio autor e compartilhamento voluntário de conquistas/sequência e imagens para stories. Esta extensão está preparada localmente; não foi publicada.

## Visual adotado em 16/11/2026

Por decisão do autor, a rota existente passa a usar o estilo do protótipo aprovado: banner verde com ilustração 2D, abas sublinhadas, cartões arredondados com contorno, avatar por inicial e faixa gráfica nas conquistas. O título grande Comunidade foi retirado da apresentação; o nome da página permanece no documento e num H1 acessível. Este é um ajuste local do código do site, não publicação no Cloudflare nem ativação do banco.

Comparação com os estudos `exec-658e6e76-50fe-4c7c-9b6f-c392bbaadec2.png` (celular) e `exec-eff10686-ed8c-4416-b3b2-a8295f78712b.png` (desktop):

| Ponto do estudo | Adaptação real |
| --- | --- |
| Verde/menta, superfícies claras e contornos | Tokens existentes --ui-*, com variante noturna e contraste do banner corrigido contra a regra legada de títulos. |
| Abas com sublinhado | Feed e Amigos; a lista privada funciona com a RPC compatível habilitada. Servidor antigo ou desativado mostra preparação, sem dados fictícios. Minhas publicações e Moderação ficam em Opções do mural. |
| Pessoas celebrando | Ilustração separada em PNG transparente; texto e controles continuam HTML, não captura do mockup. |
| Cartões e avatar circular | Contorno 2px, cantos arredondados e inicial pública, sem foto privada. |
| Faixa da conquista | Cartão pessoal separado, contagem do servidor e sete datas com confirmação estrita dos registros; posts alheios continuam sem calendário inventado. |
| CTA e cabeçalho | Adicionar amigos abre Amigos com o formulário de convite expandido; a aba abre primeiro a lista. Compartilhar conquista abre o editor existente. Cabeçalho em uma linha, SVG real, retorno e engrenagem nomeados. |

Na segunda referência, o autor pediu o layout fiel com a remoção apenas do título grande. A implementação visual agora aproxima proporções/ordem, mantém Segoe UI e o logo aprovado, e oferece Celebrar/Comentar com as operações existentes. Ver respostas, Denunciar e ações de dono/moderador ficam nas reticências nativas. Avisos, editor e opções administrativas permanecem acessíveis após o feed. Diferenças de segurança: não inventar números, dias confirmados, restaurações ou amizades para copiar o conteúdo fictício do desenho. Pequenas letras e símbolos do calendário usam contraste reforçado. O autor condicionou a expansão estética ao site inteiro à aprovação futura da página final; ainda não é autorização para rebranding global.

### Amizades privadas — implementação local

Fluxo aprovado e implementado localmente: **código privado + pedido + aceite**, sem busca por nome/e-mail nem acesso aos contatos. Cada pessoa escolhe um apelido separado. Convites valem 24 horas e podem ser substituídos ou revogados; pedidos existentes não são apagados pela revogação. Pedidos cruzados não aceitam a amizade automaticamente. Há recusa, cancelamento, remoção, bloqueio e desbloqueio; desbloquear não restaura o vínculo. Sem mensagens privadas ou compartilhamento automático de saúde. A ativação online continua bloqueada pelas decisões operacionais para menores.

`19-amizades-privadas.sql` é aditivo, preparado e **não publicado**; exige 01–17 compatíveis e compõe a exportação do 18 quando instalado. `friends_config.enabled=false` permanece padrão. Tabelas privadas têm RLS e nenhum grant direto aos clientes. A única RPC autenticada aplica MFA/sessão ativa, campos permitidos, validação de apelido pelo classificador existente e autorização de cada transição. A lista pagina 20 itens e projeta somente IDs opacos de vínculo, apelido e estado; nunca UUID Auth alheio, e-mail, foto ou métricas. No bloqueio, o apelido é uma fotografia daquele momento, não uma consulta futura ao perfil da pessoa.

O navegador gera 128 bits aleatórios; o banco guarda somente [SHA-256](https://www.postgresql.org/docs/current/functions-binarystring.html), geração e datas. O código fica apenas em memória/DOM, oculto por padrão, sem URL, log ou armazenamento persistente. Cada código local é vinculado à geração confirmada; atualizar a lista apaga códigos substituídos/revogados em outra sessão. A confirmação de geração ou envio exige revisão explícita. Troca de conta, saída da página e negação conhecida de autenticação limpam projeções privadas. Resposta incerta conserva o mesmo ID/payload para repetir a operação, sem duplicá-la.

Limites transacionais por conta: 10 mutações/minuto, 60/hora e até 200 vínculos pendentes/aceitos. Tentativas inválidas/expiradas/bloqueadas recebem a mesma resposta genérica e consomem quota. Recibos técnicos idempotentes com mais de 30 dias são removidos na próxima mutação da própria conta. A exportação compõe a função anterior e acrescenta apelido próprio, vínculos projetados, bloqueios e datas do convite, sem código/hash/fingerprint/UUID Auth alheio; acima de 5.000 linhas recusa explicitamente, sem truncamento silencioso. Isso não amplia por si só o contrato de exportação do mural descrito abaixo.

Plano: [amizades privadas](superpowers/plans/2026-11-16-amizades-privadas.md). Não tratar aprovação do código de convite como consentimento para tornar perfis, contatos, lista de amigos ou métricas públicos.

Arte: [community-celebrate.png](../assets/images/community-celebrate.png), 1536×1024 RGBA. Ferramenta integrada de imagens, sem API/CLI externa. Primeiro passe separou as duas pessoas do estudo desktop, preservando pose, cores e roupas; segundo passe refinou a transparência. Prompt final do segundo passe:

> Precise edit of this illustration asset. Keep the two characters, high-five pose, colors, faces, clothes, sizes, confetti marks, waist-up crop and every solid edge unchanged. REMOVE ONLY ALL soft glow, bloom, colored haze, neon halos, blurred light and diffuse shadows around and behind the characters and confetti. The result must be a crisp flat 2D cutout on completely transparent background. Outside solid figures and solid confetti, pixels must be fully transparent, not soft colored mist. No neon, no background rectangle, no new objects, no text or logos. Preserve real alpha transparency.

## Moderação automática — decisão de 16/11/2026

O autor aprovou publicar mensagens sem sinais detectados, recusar ofensas explícitas e encaminhar casos duvidosos à revisão. Implementação **somente local**, integrada ao script 17 ainda não publicado. Não foi ativado o mural real nem alterado o papel de moderador. A revisão humana permanece disponível e denúncias de conteúdo já publicado continuam na fila.

`health365_private.community_classify(text)` é o único classificador de produção. Normaliza caixa, Unicode/acentos, alguns caracteres parecidos, escrita com símbolos/números e separações comuns. Verifica apelido e mensagem, inclusive respostas. Há regras para palavrões, ataques dirigidos, ameaças, inferiorização e negação explícita de direitos a grupos. Identidades e debate político respeitoso não são proibidos por si só. Relatos/citações de discriminação, escrita não avaliada, possíveis contatos, links, escola ou dados pessoais vão para conferência.

É uma **heurística em português brasileiro**, não entendimento semântico, detector universal ou garantia de ausência de abuso. Pode falhar, ter falsos positivos e exigir atualização de vocabulário. Contexto, ironia, novas gírias, outros idiomas e dados pessoais não reconhecidos continuam riscos. Não chamar uma aprovação automática de conteúdo comprovadamente seguro. Não há envio a IA ou serviço externo para classificar. Regras de participação de menores, responsáveis e operação continuam pré-requisitos da ativação online.

- Recusa: resposta `{blocked:true,field}` após contabilizar a tentativa na quota. Não insere texto recusado em publicações ou fila. O navegador mostra explicação fixa, mantém a mensagem para correção e não anuncia envio incerto.
- Sem sinal detectado: publica somente quando `auto_publish=true` no servidor e o cliente negociou `moderationVersion=1` pelo feed. O cliente nunca fornece o resultado ou o estado de aprovação.
- Dúvida: `pending`, visível só ao autor e à moderação. O motivo simples é reservado à fila do moderador; não aparece na projeção pública.
- Compatibilidade: cliente antigo sem versão continua com pré-revisão, mesmo para texto sem sinais. O app novo reconhece os recibos `published`/`pending` e recusa recibos de outro ID. Desligar `auto_publish` administrativamente devolve os envios não recusados à revisão manual.
- Conta, MFA, sessão ativa, limites por conta, idempotência e autorização do moderador continuam no banco. Quatro envios simultâneos do mesmo ID criam uma única publicação e consomem uma quota. Nenhuma chave administrativa fica no cliente.

Corpus sintético em `tests/fixtures/community-moderation.json`, executado contra PostgreSQL real descartável por `tests/sql/community.mjs`; inclui exemplos legítimos e tentativas de disfarce. Os cenários `community-moderation-auto`, `community-moderation-review` e `community-moderation-blocked` do navegador são **dublês de resultado da RPC**, não outro filtro nem comprovação de precisão. O teste real da classificação é a suíte SQL.

Referências técnicas conferidas: [funções/RPC do Supabase](https://supabase.com/docs/guides/database/functions) e [normalização de strings no PostgreSQL](https://www.postgresql.org/docs/current/functions-string.html). Não criar migração remota nem reaplicar este script de criação sobre tabelas já existentes. Antes da liberação, conferir o catálogo e preparar a migração coordenada com a versão compatível do app; a CLI Supabase não está instalada neste ambiente.

## Dados e permissões

- Visitantes leem somente publicações/respostas aprovadas. Publicar, responder, apoiar, denunciar e remover conteúdo próprio exigem Auth e os controles MFA/sessão dos SQLs 14/16. Não se cria uma conta de visitante anônimo para escrever.
- Apelido público é escolhido em cada envio, separado do perfil. Fotos privadas, e-mail, data de nascimento, escola, localização e métricas não são projetados no feed. O texto livre é público quando aprovado: não pode conter esses dados e exige revisão humana.
- Publicações e respostas seguem os três resultados descritos acima; itens duvidosos e clientes antigos entram em `pending`. Somente UUIDs cadastrados administrativamente em `health365_private.community_moderators` podem aprovar/ocultar manualmente. `user_metadata`, nome, e-mail ou flags do navegador não conferem essa permissão.
- O autor pode retirar sua publicação; o tópico e suas respostas ficam ocultos. Isso não é uma promessa de apagar cópias feitas por terceiros, nem equivale à exclusão física de conta. Os registros privados continuam vinculados à conta com exclusão em cascata quando a conta for efetivamente removida. A solicitação de exclusão atual continua separada.
- Denúncias são privadas para a equipe; visitantes não recebem identidade do denunciante ou contagem. O moderador vê uma contagem na fila, não contatos ou dados de saúde.
- RPC aceita somente campos explicitamente listados; tabelas privadas com RLS e sem acesso direto por anon/authenticated. Quota transacional por conta: 10 gravações/minuto e 100/hora, incluindo interações, sem coleta de IP. É um limite de aplicação, não proteção completa contra bots ou contas distribuídas.
- Feed, publicações próprias e fila paginam 20 itens por consulta. Respostas mostram até 20 por tópico nesta primeira versão. Não há mensagens privadas, ranking, seguidores, upload de fotos nem inferência pública de saúde.

## Sequência e stories

Somente a sequência da própria conta, calculada pela regra RPC versão 2, pode acompanhar um post. O servidor compara o valor com a prévia e recusa mudança; o cliente não escolhe número de dias. Uma conquista pessoal em texto não recebe selo de verificação clínica.

O cartão PNG é criado localmente em canvas, 1080 × 1920, com o logo aprovado do Health365, estilos chama/claro/noturno, mensagem até 160 caracteres e apelido opcional desligado por padrão. O arquivo não sobe para Storage/IA. Web Share envia o arquivo somente após clique e confirmação no aplicativo escolhido; sem suporte, há download PNG no navegador.

No APK 1.12, `src/mobile/story-share.js` e a ponte Capacitor usam Filesystem/Share para abrir o menu de compartilhamento do Android. Aceitam apenas PNG local de até 5 MiB com cabeçalho e dimensões 1080 × 1920 conferidos, em uma pasta exclusiva do cache. O FileProvider não é exportado e concede leitura temporária apenas ao arquivo escolhido. A limpeza de arquivos próprios antigos acontece na próxima abertura/ação, em melhor esforço; não é uma exclusão agendada exata após 24 horas. O botão de download do navegador fica oculto no APK, pois salvar na galeria não foi implementado. A instalação e o menu real de destino ainda exigem teste em telefone.

Imagens pessoais não dependem da API nova do mural: a opção de sequência consulta a RPC já existente `sync_my_streak`, da própria conta autenticada, e exige a regra versão 2. Um mural indisponível não impede criar uma imagem com mensagem própria. Não inserir dias fictícios ou os dados de outra pessoa no APK.

### Próxima etapa solicitada pelo autor

Permitir compartilhamento e redirecionamento direto para **Stories do Instagram, Status do WhatsApp e outras plataformas**. É plano futuro, não recurso entregue nesta versão. Exige verificar as integrações oficialmente disponíveis em cada plataforma, aplicativos instalados, permissões, alternativas e testes reais. O menu genérico do Android não garante que Stories/Status apareçam nem comprova uma postagem. Mesmo numa integração futura, a escolha e a publicação deverão ser confirmadas pelo usuário; não publicar automaticamente.

## Antes da publicação online

1. Identificar os responsáveis pelo projeto e aprovar termos/política de participação de menores com os orientadores. O nome público “Equipe Health365” e o contato `health365.tcc@gmail.com` não substituem essa definição.
2. Aprovar regras do mural, processo e prazo de moderação/denúncias e política de retenção das publicações ocultas. Não ativar uma comunidade pública de menores com base somente em checkbox.
3. Conferir implantação compatível dos SQLs 01–16 e da migração `20261015213343_unify_nutrition.sql`. Aplicar `17-comunidade.sql` somente com autorização; `enabled=false` é o padrão.
4. Cadastrar apenas o UUID Auth confirmado do autor como moderador por SQL administrativo. Nenhum comando do navegador concede o papel. Manter `health365_private` fora dos schemas expostos na Data API.
5. Homologar duas contas reais, visitante, MFA, sessão revogada, aprovação, denúncias, retirada e controle de abuso antes de ativar o flag privado. Não executar testes destrutivos/rajadas na produção.
6. Confirmar exportação/atendimento aos pedidos de dados que incluam esta nova área. O exportador geral atual não inclui tabelas privadas de Comunidade; não afirmar exportação integral até ampliar esse contrato.

Rollback operacional: desligar o flag privado; clientes preservam navegação e mostram mural em preparação, sem liberar gravação direta. Não apagar registros para reverter o lançamento.

## Verificação local

`node tests/sql/community.mjs` usa PostgreSQL descartável, Auth/Storage fictícios e nenhuma credencial real. Cobre desativação inicial, projeção pública mínima, escrita anônima negada, campos extras, dono, moderação, idempotência, respostas, apoio, denúncias, sequência server-side, MFA, quota e sessão revogada. Não emula validação JWT/HTTP do Supabase.

`tests/community.test.mjs` verifica limites, privacidade do cartão, identidade fixa da operação, respostas obsoletas e Web Share com dublês. A prévia isolada usa somente `tests/ui-fixture.js`, fora do pacote distribuído.

### Evidências da revisão de 16/11/2026

- Suíte unitária completa: 643 testes aprovados. Após o ajuste final do banner até 360px, 17 testes focados e smoke das 25 páginas aprovados.
- Nove suítes SQL configuradas aprovadas em PostgreSQL 18 descartável; Comunidade inclui oito grupos, com 76 casos sintéticos do classificador, privilégios, privacidade, quotas e quatro recibos concorrentes produzindo uma publicação.
- Navegador local: 32 cenários de 280 a 3840px, paisagem, temas claro/escuro e texto de 100% a 200%, sem vazamento horizontal de controles nos cenários medidos. Publicação, revisão, recusa editável, respostas, indisponibilidade, fila vazia e diálogo de imagem também conferidos. Cenários de interface são dublês dos resultados; o classificador é verificado separadamente no PostgreSQL real.
- Builds locais e integridade web/Android aprovados: 368 arquivos públicos web, 369 Android, 25 HTMLs e 35 CSSs. Nenhum APK novo foi gerado; o APK 1.12.1 existente foi preservado.
- Auditoria premium mantém os mesmos 80 apontamentos da base, comparados por arquivo/regra/mensagem sem deslocamentos de linha; não equivale a auditoria estrita sem achados. Inclui heurísticas que não reconhecem os handlers externos existentes.
- Capturas e matriz: `community-2026-11-16` na pasta de artefatos da conversa. Não certifica todos os aparelhos, navegadores ou idiomas; Android físico/Safari continuam sem teste nesta etapa.

Essas evidências são da revisão visual anterior à implementação de Amigos. A revisão integrada posterior e seu commit local são registrados abaixo. Sem publicação remota ou ativação do mural; a aprovação operacional para menores e os demais pré-requisitos acima continuam necessários antes de abrir a Comunidade online.

### Revisão integrada de Amigos — 16/11/2026

Testes isolados: `node --test tests/friends.test.mjs tests/friends-ui.test.mjs`; banco descartável: `node tests/sql/friends.mjs`. A suíte SQL mantém 11 grupos, incluindo isolamento, MFA/sessão revogada, expiração, idempotência, pedidos cruzados, concorrência, bloqueios, paginação e exportação composta com restaurações. Os cenários `community-friends*` usam somente dados fictícios no servidor de testes; não substituem duas sessões Auth reais via HTTP. A primeira sondagem adicional de 200 vínculos excedeu o timeout ao criar 199 perfis sintéticos. A revisão independente repetiu somente o diagnóstico em memória, sem o trigger não relacionado de criação de perfil, e aprovou duas verificações: concorrência no limite 199/200 e quota horária com repetição de recibo. Essas sondagens não estão salvas como testes de regressão.

Cliente/UI: 18 casos focados aprovados; revisão independente incluiu também Comunidade, totalizando 35 casos. Navegador: sete configurações adicionais de Amigos entre 280 e 1440px, dois temas, texto até 200%, sem controles fora da largura; diálogo em paisagem 844×390 a 200% permaneceu rolável. Aceite, geração com código oculto, pedido ainda pendente, bloqueio/desbloqueio sem restaurar amizade e repetição após resposta perdida foram conferidos com dados fictícios. Estados desativado, indisponível e primeiro apelido também verificados; nenhum erro/aviso no console da captura final. Capturas/matrizes: pasta de artefatos `community-reference-2026-11-16` da conversa. Android físico e Safari continuam sem teste.

Auditor premium estrito: 92 apontamentos, saída 1; não está zerado. O aumento de 80 para 92 inclui controles com handlers externos, que a heurística literal não reconhece. Na Comunidade são 22 botões e três textareas: handlers em `community.js`/`friends-ui.js` e `resize:none` em `community.css` foram conferidos, além dos testes e ações no navegador. Os 67 demais apontamentos não receberam uma auditoria funcional individual nesta revisão. Não adicionar handlers inline para silenciar o auditor. `designmd`/`npx` indisponíveis; não foi instalada dependência extra para o lint.

O autor autorizou continuar na pasta existente e fazer commit local de todas as alterações pendentes após validação. Sem push, APK novo ou ativação dos SQLs 17–19. A aplicação da estética ao restante do site depende da aprovação da página final.
