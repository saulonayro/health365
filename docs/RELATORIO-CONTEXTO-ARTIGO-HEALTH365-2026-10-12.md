# Health365 Contexto do projeto para desenvolvimento do artigo

Data de corte: 12 de outubro de 2026. Destinatário: chat de apoio à elaboração do artigo do Health365. Este documento consolida a proposta, decisões, implementação, materiais, referências e evidências disponíveis. Não é o artigo final nem comprovação de eficácia clínica.

O Health365 já possui uma base web funcional, um aplicativo Android para testes, persistência no Supabase, automação de registros de sono e exercício a partir de temporizadores e a assistente Prisma hospedada. O projeto está em integração e estabilização, com homologação móvel e migração completa de alimentação ainda pendentes. As melhorias pretendem reduzir o preenchimento repetitivo e facilitar o acompanhamento da rotina; ainda não há estudo demonstrando aumento de adesão, melhora da saúde ou precisão clínica.

## 1 Síntese para iniciar o outro chat

Estamos desenvolvendo o Health365, uma plataforma em português brasileiro para registrar e acompanhar hábitos relacionados a sono, hidratação, alimentação e atividade física. A mesma base web é empacotada para Android com Capacitor. A proposta evoluiu depois de os professores apontarem dependência excessiva de preenchimento manual e pouca utilidade sustentada no cotidiano.

O diferencial em construção combina registros manuais, operações semiautomáticas, visualização de evolução, lembretes configuráveis, recursos de acessibilidade e uma assistente conversacional educativa chamada Prisma. A Prisma conversa sobre o cotidiano, explica hábitos usando fontes selecionadas, orienta o uso do aplicativo e oferece ferramentas revisáveis de água, resumo semanal, modelos de treino e estimativa alimentar.

Não apresentamos o Health365 como ferramenta de diagnóstico, tratamento, prescrição, detecção biológica do sono ou avaliação automática da saúde. Os temporizadores medem tempo desde uma ação do usuário. O modelo generativo não é responsável pela aritmética nutricional nem tem liberdade para gravar registros por conta própria.

O próximo chat deve ajudar a transformar essa trajetória em problema de pesquisa, objetivos, fundamentação, materiais e métodos, resultados, discussão e conclusão, mantendo separados o que foi implementado, o que foi testado e o que é trabalho futuro.

## 2 Origem da proposta e contribuição dos orientadores

Na apresentação do trabalho, conforme relato do desenvolvedor, os professores destacaram:

- O site parecia um diário digital: o usuário precisava entrar e alimentar quase todas as informações.
- Não estava claro por que alguém o utilizaria diariamente e continuaria usando a longo prazo.
- As métricas de qualidade do sono e vida social eram vagas.
- Vida social não deveria ser apresentada como uma medida exata.
- Deixar o próprio usuário classificar e calcular refeições saudáveis era pouco viável.
- O projeto precisava entregar algo além do armazenamento manual de dados, principalmente facilitação e automação.

Essas observações são requisitos e feedback de orientação, não resultados de um estudo de usuários. Não foram fornecidos nomes dos professores, datas precisas de todas as reuniões, atas ou um protocolo de avaliação formal. Não atribuir frases a docentes identificados nem inventar notas ou pareceres da banca.

A resposta de desenvolvimento foi substituir a meta social por hidratação, tornar o sono um registro temporal assistido, incluir notificações, organizar treinos e ampliar a assistência da Prisma. A migração da alimentação para calorias procura substituir uma classificação subjetiva por um registro de energia informado ou estimado com base identificável. Calorias, contudo, não representam qualidade nutricional ou qualidade de vida.

## 3 O que o Health365 é agora

O produto atual é um sistema de acompanhamento de hábitos com interface compartilhada entre web e Android, conta individual, banco remoto, histórico e relatórios. A interface não é toda React: a maioria das páginas usa HTML, CSS e JavaScript; o chat da Prisma usa React e Tailwind.

Há 19 páginas HTML em `pages/`, além da entrada `index.html`, totalizando 20 páginas no smoke test. As rotas incluem landing, login, cadastro, recuperação e troca de senha, onboarding, Início, Perfil, Histórico, Relatórios, Atividade, Treinos, editor de treino, Alimentação, Prisma, Configurações, configurações da Prisma, Contato e diagnóstico mobile.

As páginas antigas Serviço e Sobre foram removidas da navegação/produto porque a landing já cobre sua função. Capturas antigas dessas páginas são registros históricos, não evidência de páginas atuais.

### Visão consolidada das funcionalidades

| Área | Implementação atual | Estado da evidência |
| --- | --- | --- |
| Landing e acesso inicial | Apresentação da marca; visitante sem sessão retorna à landing; sessão válida segue para área privada/onboarding | Regressões de navegação e conferências de navegador |
| Conta | E-mail/senha, cadastro com confirmação, olho para mostrar/ocultar senha, recuperação; Google e Turnstile | Fluxo Google/Turnstile real documentado no navegador; homologação Android completa pendente |
| Perfil | Dados pessoais, metas, peso, altura e avatar; editor com validação | Código e testes de edição, titularidade e falhas |
| Início | Métricas diárias, atalhos, resumo e painel de sono | UI e integração local; não é avaliação clínica |
| Sono | Temporizador por timestamps, tema noturno temporário e escrita automática parcial | Testes de sincronização, meia-noite, retries e consumidores |
| Água | Registro manual, atalhos de soma e confirmação pelo chat | Testes de confirmação, desfazer e preservação de outras métricas |
| Exercício | Cronograma semanal, editor separado, carga opcional, cronômetro e crédito de minutos | Código, PostgreSQL descartável e fluxos com dados fictícios |
| Caminhada e corrida | Geolocalização autorizada, duração, distância, velocidade/ritmo e registro de conclusão | Funcionalidade existente; GPS e execução prolongada no aparelho precisam de homologação |
| Alimentação | Página piloto de kcal por refeição; edição, remoção recuperável, restauração e total diário | Tabelas instaladas; escrita real pelo aplicativo ainda requer homologação |
| Estimativa do prato | Catálogo de 68 preparações e cálculo local por gramas | Dados conferidos contra snapshot USDA e cálculos testados |
| Prisma | Conversação, educação, guias, ferramentas e contexto opcional | Backend ativo; testes locais e algumas amostras reais históricas |
| Histórico e Relatórios | Filtros, registros, estatísticas, gráficos e indicadores | Testes de dados, renderização e atualização após sincronização |
| Notificações | Android local diário, aviso da meta de sono e retorno após inatividade | Código e regressões; relatos de disparo no telefone não homologam todos os cenários |
| Acessibilidade | Tema, texto até 200%, redução de movimento, foco e controles identificados | Conferências parciais e testes; sem certificação WCAG |

## 4 Automação do sono e suas limitações

O usuário ativa o modo sono no Início. O sistema registra o instante de início, aplica o tema noturno e calcula a duração pela diferença entre timestamps. A meta serve para aviso e comparação, não interrompe o contador. Encerrar restaura o tema escolhido e oferece uma pergunta opcional sobre a percepção ao acordar.

A exigência definida pelo desenvolvedor foi que as horas aparecessem nas métricas sem preencher novamente o formulário de sono e sem exigir encerramento da sessão para cada atualização. O código sincroniza automaticamente e publica eventos que levam Início, Perfil, Histórico e Relatórios a consultar/exibir os valores confirmados.

Decisões e detalhes importantes:

- Uma sessão que atravessa meia-noite é atribuída ao dia em que foi ativada, por escolha explícita do desenvolvedor.
- A escrita atual substitui somente o total de horas de sono daquele dia; preserva água, alimentação, exercício e os demais campos. Não significa somar qualquer número de sessões como noites diferentes.
- A duração persistida é arredondada para décimos de hora e limitada tecnicamente a 24 horas. Sessões de demonstração não gravam métricas reais.
- Repetir a sincronização da mesma duração não deve duplicar horas. Mudança de conta invalida operações antigas.
- Com o aplicativo fechado, os horários permitem recuperar o tempo transcorrido ao reabrir. Isso não prova execução contínua de JavaScript, escrita contínua no banco ou coleta por serviço nativo em segundo plano.
- Não há sensor que determine se a pessoa dormiu de fato. O valor é tempo do modo ativado, sujeito a esquecimento e correção manual.
- A percepção ao acordar é um autorrelato opcional, não uma medida objetiva de qualidade do sono.

No artigo, usar expressões como registro temporal assistido e sincronização automática da duração estimada. Evitar afirmar detecção automática do sono, monitoramento clínico ou equivalência a actigrafia/polissonografia.

## 5 Hidratação e sequência de hábitos

A meta de vida social foi substituída na interface por hidratação. O produto possui uma sugestão inicial de 35 mL por kg de peso, calculada em `assets/js/core/data-utils.js`. A unidade correta é mL/kg, não mg/kg. É uma regra de configuração do projeto, não uma prescrição universal comprovada para todos os perfis clínicos.

O usuário pode ajustar a meta, informar o total manualmente ou somar água pelos atalhos de 250 e 500 mL. Há opção de desfazer a última soma confirmada na visita. O formulário manual corrige/substitui o total, enquanto os atalhos acrescentam quantidade; essa diferença precisa ser explicitada na interface e nos testes.

A Prisma também reconhece relatos explícitos, como uma quantidade de água em mL ou litros, e mostra uma prévia antes de confirmar a soma. Não deduz o volume de copos ou garrafas. Quando o resultado da gravação é incerto, não repete silenciosamente uma soma.

A sequência atual usa uma regra de produto de pelo menos 70% em duas áreas. O histórico de dias é usado para recalcular a sequência. Esse indicador, assim como as estrelas agregadas, não deve ser apresentado como escala validada de saúde, qualidade de vida ou adesão clínica. A regra precisará ser revisada junto à transição de alimentação para calorias.

## 6 Exercícios cronogramas e atividade realizada

O usuário escolhe o tipo de treino e organiza até sete dias da semana. Cada dia pode ter nome, descanso ou exercícios; em musculação, séries e repetições; carga em kg é opcional, informada pelo usuário. O sistema não recomenda a carga nem conclui que um planejamento foi executado.

A interface evoluiu de um formulário grande numa única tela para cards de dias e uma página própria de edição, `pages/treino-editar.html`. Selecionar o dia consulta o planejamento; Editar abre apenas aquele dia. Salvar/Cancelar retornam ao mesmo dia, e mudanças não salvas têm proteção de descarte. Falhas e conflitos preservam o rascunho.

O cronômetro de treino registra timestamps, desconta pausas e credita minutos inteiros após conclusão confirmada. O crédito é transacional: retry com o mesmo identificador não soma duas vezes. A data segue o início no fuso do perfil. A atualização deve aparecer no Início, Histórico e Relatórios sem novo preenchimento manual.

Os minutos de caminhada/corrida podem alimentar a mesma métrica, sem substituir créditos de treino independentes. A rota Atividade já contém acompanhamento por geolocalização; não tratar toda corrida como ideia ainda inexistente. O que permanece futuro é uma integração mais ampla com sensores, smartwatches e coleta nativa em segundo plano.

A Prisma oferece modelos educativos para adultos a partir de tipo, experiência e preferência explicitamente escolhidos. O modelo tem estrutura e limites validados e não contém prescrição de carga, progressão ou adaptação clínica. Importar abre um rascunho do dia escolhido; só Salvar confirma o plano. Para dor, lesão, doença ou gestação, o fluxo orienta busca profissional em vez de criar um treino individual.

## 7 Alimentação e estimativas nutricionais

### Registro de calorias

Foi acordado que a métrica principal de alimentação será a contabilização de calorias, sem criar metas de proteínas, gorduras, vitaminas ou outros nutrientes. A página piloto permite registrar kcal por refeição/data, nome opcional, editar, remover de forma recuperável e restaurar. Somente refeições confirmadas e ativas compõem o total. Ausência de registro é diferente de uma refeição explicitamente registrada com zero.

O banco usa `refeicoes_calorias`, a view `calorias_diarias` e a RPC `save_meal`, com identificação por conta, revisão concorrente e identificador de operação. O cliente não recebe escrita direta irrestrita nessas tabelas. As extensões de carga e calorias foram aplicadas no Health365; testes de escrita desta etapa foram feitos localmente, com PostgreSQL e interface fictícios. Ainda é preciso homologar escrita autenticada pelo serviço real.

### Estimativa no chat

A ferramenta de alimentação foi ligada à Prisma para evitar um formulário inicial extenso e confuso. Pedir uma estimativa abre a conferência de alimentos, preparo e gramas. A transferência para Alimentação é apenas um rascunho editável; calcular não registra uma refeição.

O catálogo passou de quatro para 68 preparações em nove grupos. A fonte numérica é USDA FoodData Central, SR Legacy, edição de abril de 2018, conferida em 11/10/2026. O arquivo de origem e sua seleção estão identificados e verificáveis.

Arquivo oficial: `FoodData_Central_sr_legacy_food_csv_2018-04.zip`.

SHA-256 do snapshot: `b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0`.

O cálculo usa os valores por 100 g multiplicados pela quantidade comestível em gramas e divididos por 100. As parcelas são somadas antes do arredondamento final. O catálogo inclui kcal, proteínas, carboidratos e gorduras; os três últimos aparecem apenas como detalhes educativos. Só kcal segue para o registro.

A data de conferência não é a data de publicação da tabela. O dataset é americano e não representa automaticamente variedades, marcas e receitas brasileiras. Preparo, óleo, casca/ossos, grãos secos/cozidos e peso escorrido importam. Ingrediente desconhecido não é tratado como zero. O peso de duas colheres, um filé ou algumas folhas não é deduzido como valor exato.

### O que ainda não foi entregue

- A métrica antiga de refeições saudáveis em porcentagem ainda aparece em Início, Perfil/metas, Histórico, Relatórios, sequência/qualidade e resumo semanal da Prisma. A mudança integral desses consumidores é pendente.
- Não converter porcentagens antigas em kcal nem apagar o histórico legado. Calorias não devem virar automaticamente estrelas, melhores dias ou julgamento da qualidade da dieta.
- Não há análise de foto ou vídeo, câmera liberada ou visão computacional habilitada.
- Não há extração completa automática de receitas a partir de texto livre. O pedido no chat direciona para alimentos e porções conferidos numa ferramenta estruturada.
- TBCA/TACO não foram incorporadas como fontes numéricas; estudar licença, unidades, preparos e adequação brasileira antes de reutilização.

A ideia futura é permitir foto acompanhada de descrição e quantidades aproximadas, sempre com revisão. Para o artigo atual, descrevê-la como trabalho futuro condicionado a viabilidade técnica, privacidade, custo e testes, não como funcionalidade existente.

## 8 Escopo atual da Prisma

Nome: Prisma. Slogan aprovado: “A clareza que faltava pra sua rotina.” A assistente é educativa e de apoio ao uso do produto, não um serviço médico ou uma terapeuta.

### Capacidades

- Conversa cotidiana e descontraída: cumprimentos, piadas, elogios, conquistas, organização de tarefas e acolhimento de emoções leves.
- Explicações gerais sobre sono, hidratação, alimentação e atividade física usando notas e referências selecionadas.
- Guias de uso de todas as áreas principais, inclusive tema, tamanho de texto, notificações, perfil, relatórios, modo sono e treinos.
- Estilos simples, passo a passo e resposta curta.
- Resumo local dos últimos sete dias, após autorização, sem enviar esses registros à Groq para o cálculo.
- Prévia e confirmação de registro de água.
- Geração validada de modelos educativos de treino e abertura de rascunho revisável.
- Ferramenta local de estimativa de alimentos, com fontes por ingrediente e transferência revisável de kcal.
- Apelido e interesses opcionais; memória consentida, com últimas seis interações como contexto, retenção padrão de 90 dias e opção de 30 dias.
- Consideração opcional de um resumo limitado de progresso, sequência e dias sem registros. Não é leitura irrestrita de todo o perfil nem monitoramento contínuo.

### Arquitetura e consentimento

A conversa generativa usa o modelo `openai/gpt-oss-20b`, servido pela API da GroqCloud. O nome do modelo não significa uso da API comercial da OpenAI. A aplicação mantém limite configurado para o teste gratuito e não possui fallback automático pago.

O frontend chama o backend HTTPS da função existente `prisma-test` no Supabase. O nome técnico permanece esse, embora a interface já seja parte do produto. A chave Groq fica no servidor/Secrets, não no site, APK ou Git. Memória e compartilhamento de progresso começam desligados, e o envio generativo exige autorização por mensagem.

As ajudas fixas, resumos e cálculos locais são diferenciados das respostas generativas. Nenhuma resposta livre do modelo pode criar uma ação de gravação. As ferramentas do produto têm entradas verificadas, prévia e confirmação própria.

### Fontes e limites

A Prisma não foi treinada por fine-tuning com artigos do Google Acadêmico. Não busca livremente a internet, não revisa automaticamente toda a literatura e não tem um sistema completo de recuperação de artigos científicos. Usa notas selecionadas no código e fontes identificadas por IDs permitidos. Links aprovados não garantem que todas as frases de uma resposta sejam verdadeiras.

Não deve diagnosticar, interpretar exames, prescrever medicamentos/suplementos/dietas, definir necessidades clínicas individuais, garantir ausência de alergênicos ou substituir avaliação profissional. Sinais de urgência ou sofrimento persistente recebem encaminhamento apropriado, não aconselhamento clínico prolongado. Os filtros são heurísticos e podem errar; sua presença não constitui validação médica.

### Correção da conversa livre em 12 de outubro

O filtro anterior exigia palavras-chave e recusava frases cotidianas. Foi reproduzido que “Finalmente entreguei meu TCC!” e “kkkk essa foi boa!” eram recusadas. Acrescentar “Oi, Prisma” também podia liberar um pedido especializado indevidamente.

A correção introduziu um dicionário próprio de cumprimentos, reações, conquistas e cotidiano como pista de tom. Mensagens não precisam constar desse dicionário para serem encaminhadas como conversa. A triagem clínica e de identificação ocorre antes; pedidos especializados explícitos continuam limitados. As instruções do modelo agora contemplam gírias, emojis, abreviações, erros de digitação e esclarecimento de mensagens ambíguas.

Foram testadas 26 frases livres, 13 pedidos sensíveis/clínicos misturados com gírias, seis pedidos especializados e cinco relatos cotidianos sobre estudos/trabalho/dinheiro, além dos controles de fontes, contexto e limites. Os serviços externos foram representados por dublês, não por respostas reais em todos esses casos.

A publicação autorizada gerou a versão 10 da função, ACTIVE, com `verify_jwt=true`; o código remoto foi relido e correspondeu ao pacote testado. Uma chamada real sem autenticação respondeu HTTP 401. A versão 9 foi preservada para reversão. A naturalidade e estabilidade das respostas reais precisam continuar sendo avaliadas.

## 9 Notificações e execução no aparelho

O Android usa notificações locais pelo plugin Capacitor, distintas de Web Push. Há um lembrete diário configurável de metas/treino, aviso da meta de sono e lembrete de retorno após 14 dias sem abrir/registrar, quando autorizado. IDs estáveis e cancelamentos evitam alarmes paralelos e persistência indesejada após logout.

No histórico, o desenvolvedor relatou um disparo no horário definido e redirecionamento ao Início ao tocar. Também relatou um erro de repetição a cada dois minutos. O agendamento foi alterado e ganhou regressões, assim como o erro que impedia limpar o horário. Esses relatos são evidência de uso pontual e motivação de correções, não homologação completa do conjunto atual.

Entrega pode sofrer atraso por permissões, economia de bateria e comportamento do Android. Precisam ser verificados app fechado, tela bloqueada, reinicialização, troca de conta, revogação, desativação, fuso e ausência de repetição indevida.

O site contém cliente/service worker e código de emissor de Web Push, mas a consulta de funções ativas em 12/10 encontrou apenas `submit-contact` e `prisma-test`. Portanto, o arquivo `send-streak-reminders` no repositório não comprova emissor web implantado nem envio periódico funcionando. Não afirmar notificações web completas só porque as locais Android existem.

## 10 Interface responsividade e acessibilidade

A identidade passou de verdes muito saturados e regras isoladas por página para tokens compartilhados. O desenvolvedor pediu azul por coerência com a logo de coração e continuidade suave do gradiente do verde ao azul em cabeçalhos, botões e cartão de boas-vindas.

Paleta estrutural atual documentada: verde principal `#0F766E`, azul secundário `#245B8A`, fundo claro `#F6F9F8`, superfície branca e texto `#162A24`. O tema noturno foi adaptado a uma referência visual do Discord, com fundo `#0B0914`, superfície `#161225`, áreas elevadas `#241E36`, texto `#F2F0FA` e acento `#85DDD1`. Isso substitui as recomendações noturnas antigas do diagnóstico de setembro.

As métricas usam cores e ícones consistentes: sono, alimentação, exercício e hidratação têm identificação própria; IMC e tipo sanguíneo permanecem distintos. Emojis decorativos foram substituídos por SVG/Lucide em áreas centrais. A logo ganhou versão noturna para manter legibilidade.

O histórico recebeu divisores e cores por coluna; relatórios receberam símbolos e categorias coerentes; navegação móvel passou a oferecer Início, Histórico, Prisma, Perfil e Mais. A Prisma usa sidebar desktop e drawer móvel, mensagens com Markdown e código, copiar, feedback local e leitura em voz alta quando suportada. O composer e a rolagem foram revisados para permitir acessar a página inteira, não prender o usuário ao chat.

Configurações separam acessibilidade/preferências das opções específicas da Prisma. Há tema claro/noturno/do dispositivo, textos de 100%, 125%, 150% e 200%, redução de animações, notificações e informações de privacidade. O objetivo declarado é facilitar o uso inclusive por pessoas menos familiarizadas com tecnologia, idosos e pessoas com deficiência, sem afirmar inclusão comprovada desses grupos por um estudo que não foi realizado.

A WCAG 2.2 orienta o trabalho; o critério 1.4.4 prevê ampliação do texto até 200% sem perda de conteúdo/funcionalidade. Essa referência fundamenta a escolha de testes, não certifica o Health365. Ainda faltam testes abrangentes com leitores de tela, zoom de navegador, teclado móvel e usuários com diferentes necessidades. [W3C sobre ampliação de texto](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html).

## 11 Autenticação segurança e privacidade

O projeto utiliza Supabase Auth, persistência/renovação de sessão, titularidade por usuário e políticas RLS. Cadastro convencional exige confirmação da senha e os campos têm controle de visibilidade. Google Identity Services/OAuth e Cloudflare Turnstile foram configurados; o modo Managed pode aprovar automaticamente e não depende de um desafio de selecionar fotos.

O relatório de configuração de 05/10 documenta uma autenticação Google real no navegador, criação/retorno ao onboarding e persistência após recarga, além da recusa de login sem token CAPTCHA. Isso não comprova Google e Turnstile em todos os aparelhos, especialmente Android 7 e fluxos de recuperação. O consentimento Google continua documentado em modo de testes; publicação/produção exige conferência operacional.

O erro Failed to fetch apareceu no histórico quando o projeto Supabase estava pausado. O desenvolvedor relatou que restaurar o projeto resolveu aquele episódio. Falhas novas de rede não devem ser automaticamente atribuídas à mesma causa sem diagnóstico.

Segredos são mantidos fora do frontend e do Git. O build exclui SQL, `.env`, código privado, fixtures e arquivos de assinatura. O servidor local real só serve arquivos públicos; um servidor separado de QA bloqueia rede e substitui o SDK por dados fictícios. HTML/URLs arbitrários do modelo não são executados como conteúdo autorizado.

A consulta de metadados de 12/10 confirmou RLS em todas as 16 tabelas públicas listadas. RLS habilitado não prova que cada policy, operação, armazenamento ou configuração está correta. Os avatares têm armazenamento público no desenho atual, com escrita restrita ao dono; isso merece transparência e revisão de privacidade antes de publicação ampla.

A LGPD inclui dados de saúde vinculados a uma pessoa na categoria de dados pessoais sensíveis. O artigo deve discutir finalidades, necessidade dos dados, transparência, retenção e controle do titular com base na lei, sem declarar conformidade jurídica integral só pela presença de consentimentos e RLS. A política pública de privacidade ainda está pendente, assim como a confirmação operacional da eliminação física periódica de memória expirada. [Lei nº 13.709 de 2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm).

O desenvolvedor pediu auditoria com Strix no histórico. O acervo atual não contém relatório identificável desse scanner suficiente para declarar todos os seus achados resolvidos. Há revisões de integridade/SQL e testes de segurança; não atribuir a eles uma certificação do Strix nem afirmar pentest completo sem preservar a evidência original.

## 12 Arquitetura materiais e ferramentas

### Tecnologias presentes no projeto

| Material ou tecnologia | Uso concreto |
| --- | --- |
| HTML CSS JavaScript | Páginas, formulários, validação, métricas, navegação e temas compartilhados |
| React 19.3.0 e React DOM | Interface componentizada da Prisma, sem migração integral do site |
| Tailwind CSS 3.4.19 | Estilos da Prisma, combinados com tokens do Health365 |
| Lucide React 1.52.0 e SVG | Ícones consistentes e proporcionais |
| Chart.js 4.5.1 | Gráficos de histórico/evolução e adaptação de temas |
| react-markdown 10.1.0 remark-gfm 4.0.1 rehype-highlight 7.0.2 | Markdown, tabelas/código e destaque de sintaxe |
| Supabase JS 2.112.4 | Auth, consultas, persistência e RPCs |
| PostgreSQL e SQL | Schema, validações, RLS, views, transações, revisão e deduplicação |
| Supabase Edge Functions | Prisma hospedada e envio de contato; códigos auxiliares preparados |
| Capacitor 8.5.0 | Empacotamento da base web para Android |
| Capacitor Device 8.0.3 | Diagnóstico da ponte nativa e informações de dispositivo |
| Capacitor Local Notifications 8.3.1 | Agendamento de lembretes no Android |
| Capgo Social Login 8.5.11 | Login Google nativo e troca de ID token com Supabase |
| Google Cloud Identity Services | Configuração OAuth e clientes web/Android |
| Cloudflare Turnstile | Proteção de autenticação contra abuso automatizado |
| GroqCloud com gpt oss 20b | Geração textual da Prisma, com chave privada e cotas |
| USDA FoodData Central SR Legacy | Fonte local verificável para estimativas, sem depender da IA para aritmética |
| Node.js e pnpm | Execução de scripts, build e testes; requisito Node >= 22.18 e pnpm 11.19.0 no manifesto |
| esbuild 0.25.12 | Bundles locais e pacote de publicação da Prisma |
| Node test runner JSDOM 30.1.2 Testing Library React 16.3.3 | Testes de unidade, DOM, React e integração simulada |
| pg 8.23.0 PostgreSQL descartável | Testes SQL com usuários fictícios e isolamento |
| Android Studio SDK Gradle JDK | Compilação e preparação de APKs debug |
| Git e GitHub Desktop | Histórico, checkpoints e revisão dos commits; publicação remota não é presumida |
| VS Code | Edição e acompanhamento local pelo desenvolvedor |
| Navegador Chromium integrado | Inspeção de páginas, fluxos, layout e evidências visuais |

As versões são as declaradas no `package.json` consultado, não recomendações de que sejam sempre as mais recentes. O ambiente documentado usa Windows e um notebook do desenvolvedor; houve testes manuais em telefone Android, mas não foi fornecida uma matriz completa de modelos/dispositivos.

### Organização e caminho dos dados

```text
Interface web e WebView Android
  ├─ Auth e dados próprios → Supabase Auth PostgreSQL Storage
  ├─ Sono e treino → timestamps → confirmação → métricas e relatórios
  ├─ Ferramentas locais → prévia → confirmação → RPC ou formulário
  └─ Conversa autorizada → função Prisma HTTPS → Groq → resposta validada

Estimativa alimentar
  catálogo USDA local + alimentos e gramas conferidos
  → cálculo determinístico → prévia → rascunho → confirmação de kcal
```

Pontos principais de manutenção: `pages/`; `assets/css/`; `assets/js/core/`, `auth/`, `features/` e `pages/`; `src/prisma/`; `src/mobile/`; `server/`; `supabase/sql/`; `supabase/functions/`; `tests/`; `scripts/`; `android/`. `dist/` e os assets Android são cópias geradas, não a fonte primária de edição.

`DESIGN.md` documenta a identidade e tokens. `UX-CONTRACT.md` registra regras de interação, confirmações e limites. Os relatórios em `docs/` são registros datados: versões antigas que dizem pendente não devem substituir uma conferência posterior. O README principal ainda descreve parte do estado de agosto e precisa ser atualizado.

Canva foi proposto pelo desenvolvedor para protótipos e fornecimento de referências. Não há evidência de que o Canva hospede ou execute o aplicativo. A paleta e os mockups/capturas são materiais de design, não fontes de validação clínica.

### Assistência ao desenvolvimento e conectores

Codex foi usado para colaboração na programação, diagnóstico, documentação, testes e operações autorizadas. O relato metodológico deve explicar revisão humana, decisões do desenvolvedor e conferência dos resultados, conforme exigências da instituição, sem confundir IA de desenvolvimento com a Prisma usada pelo usuário final.

Há evidência direta de uso do conector Supabase na conta responsável pelo Health365, navegador integrado, ferramentas locais de terminal/arquivos e orientações de implementação/verificação/design. Git foi operado localmente e acompanhado pelo GitHub Desktop. Ter um plugin instalado não prova uso no projeto: Google Drive, Canva, Vercel, GitHub e outros conectores não devem ser listados como operações realizadas só por estarem disponíveis. Strix foi solicitado, mas depende do relatório original para descrição dos resultados.

Não incluir no artigo chaves, senhas, tokens, mensagens pessoais, e-mails de contas de teste ou informações clínicas dos usuários. A região e o desenho de infraestrutura não dispensam análise das condições dos serviços e tratamento externo de dados.

## 13 Banco real e objetos principais

Projeto operacional exclusivo: Health365, referência `qvlrehdgsdlpgjyhllbc`. A restauração após pausa foi parte da trajetória. As operações discutidas são restritas a esse projeto; Cauã, DoceChama e outros projetos não pertencem ao escopo.

Consulta de metadados em 12/10/2026 listou estas tabelas, todas com RLS habilitado:

| Grupo | Tabelas |
| --- | --- |
| Perfil e hábitos | `profiles`, `metricas_diarias` |
| Sequência | `streaks`, `streak_days` |
| Atividade com GPS | `atividades`, `atividade_pontos` |
| Push e contato | `push_subscriptions`, `contact_messages` |
| Prisma | `prisma_preferences`, `prisma_turns`, `prisma_activity`, `prisma_inactivity_notices`, `prisma_test_budget` |
| Treinos | `treinos_semanais`, `treinos_realizados` |
| Alimentação piloto | `refeicoes_calorias` |

A view `calorias_diarias` e funções públicas/privadas completam esse desenho. Entre as RPCs importantes estão `sync_my_streak`, `finish_activity`, `finish_workout`, `save_meal` e as operações de preferências, memória, progresso e orçamento da Prisma.

O schema privado guarda implementações privilegiadas e logs de operação; não deve ser exposto irrestritamente na Data API. Isolamento por conta, permissão por operação, revisão concorrente e transações impedem classes específicas de erros, não todos os ataques possíveis.

Os scripts de instalação são históricos e ordenados. Não executar novamente o instalador-base sobre o banco em uso nem tratar dois arquivos com prefixo 07 como uma ordem automática de migração. Conferir dependências e estado real antes de qualquer execução. Um banco descartável de testes não é um banco embutido no aplicativo e não contém os dados de produção.

## 14 Histórico resumido do desenvolvimento

| Período ou marco | Mudança documentada |
| --- | --- |
| Proposta inicial e apresentação | Diário de hábitos; crítica dos orientadores à dependência manual, métricas vagas e utilidade sustentada |
| Discussão de automação | Hidratação por peso, modo sono, percepção opcional, notificações e desenho mais profissional |
| Agosto de 2026 | Prova estrutural mobile com Capacitor; diagnóstico, revisão de persistência e SQL |
| Setembro de 2026 | Paleta, landing, SVGs, responsividade, organização de HTMLs em pages e checkpoints Git |
| 5 de outubro | Prisma hospedada, modo sono e preferências; tema, texto ampliado, memória opt-in e evidências de autenticação |
| 7 de outubro | Interface React da Prisma com Markdown, sidebar/drawer e revisão de temas/reflow |
| 9 a 11 de outubro | Sono/exercício nas métricas, retorno Android, treino, cards, editor separado e importação de modelos |
| 11 de outubro | Carga opcional, calorias piloto, catálogo de 68 preparações, notas alimentares e commit consolidado |
| 12 de outubro | Diagnóstico de falso bloqueio da conversa; dicionário como pista de tom, conversa livre, regressões e backend versão 10 |

Health Connect, Samsung Health, HealthKit e smartwatches foram discutidos como possíveis fontes de dados. Um resumo antigo menciona uma prova isolada de leitura de passos/sono; isso não é evidência suficiente de integração habilitada na versão atual. O desenvolvedor decidiu priorizar autonomia, Prisma e recursos próprios. Android 7 foi mantido; iOS não foi produzido. Uma integração futura exige prova própria e novas permissões/privacidade.

O interesse em IA passou de respostas de saúde para conversa mais natural, memória opcional e auxílio de uso. A proposta de imagem nutricional foi deliberadamente separada do registro manual e do cálculo verificável para não prometer reconhecimento visual que ainda não existe.

## 15 Resultados e alcance das evidências

### Resultados mais recentes registrados

| Evidência | Resultado | O que não comprova |
| --- | --- | --- |
| Suíte Node de 12/10 | 288 testes aprovados, zero falhas | Respostas verdadeiras em todas as situações ou funcionamento em todos os celulares |
| Testes focados da conversa | 33 aprovados | Qualidade linguística de todas as respostas reais |
| Smoke | 20 páginas e 25 arquivos essenciais aprovados | Usabilidade ou integração remota completa |
| Banco-base em PostgreSQL descartável | 43 verificações aprovadas | Configuração completa do Supabase hospedado |
| Prisma SQL | 13 verificações aprovadas | Política de privacidade publicada ou execução de cron confirmada |
| Cronogramas SQL | 7 verificações aprovadas | Aceitabilidade dos treinos para necessidades individuais |
| Sessões realizadas SQL | 7 verificações aprovadas | Detecção automática de exercício real |
| Calorias SQL | 8 verificações aprovadas | Escrita atual por telefone no serviço real ou adequação de dieta |
| Automação integrada local | 5 verificações aprovadas | Serviço contínuo rodando com app fechado |
| Total das seis frentes SQL/integradas da revisão de 11/10 | 83 verificações aprovadas | Uma amostra de 83 usuários ou ensaio clínico |
| Catálogo nutricional | 68 entradas e quatro campos conferidos com arquivo/hash | Exatidão de porções estimadas, fotos ou equivalência de marcas brasileiras |
| Integridade | 20 HTMLs, 22 CSSs e 113 arquivos iguais entre fonte, dist e Android | Novo APK compilado a cada mudança ou instalação física homologada |
| Backend Prisma | Versão 10 ACTIVE, JWT exigido, código relido; sem login HTTP 401 | Amostra de todas as respostas possíveis |
| Metadados Supabase em 12/10 | 16 tabelas públicas com RLS habilitado | Auditoria completa de todas as políticas e operações |

Os resultados SQL acima são da rodada registrada em 11/10; não foram reexecutados apenas para redigir este relatório. Os 288 testes são da correção de 12/10. Não somar contagens de rodadas históricas como se representassem casos únicos ou participantes humanos.

Os testes cobrem titularidade, duas contas fictícias, anonimato, validação, concorrência, duplicação, retry após resposta perdida, preservação de outras métricas, consentimento, troca de conta, retenção, fontes e recuperação de interface. Usar usuários fictícios no PostgreSQL não equivale a um estudo com pessoas nem a repetir os mesmos testes via PostgREST real.

### Evidências de navegador e uso real

A revisão de 11/10 percorreu as 19 rotas em 360 × 800 e 1280 × 900, sem imagens quebradas ou largura do documento acima da viewport nos cenários observados. Oito áreas principais foram conferidas em tema noturno e texto a 200%. Interações fictícias incluíram validação e registro de 450 kcal, adicionar/desfazer água, seleção de treino, editor/cancelamento e olho da senha.

A rodada de 7/10 documenta 136 combinações de 17 rotas, quatro larguras e dois temas, além de texto a 200%. Isso é uma matriz de cenários de interface, não 136 dispositivos físicos.

Há documentação de respostas reais da Groq em conversa casual e sobre fibras, com referências exibidas e sem compartilhar perfil/metas/memória nesses exemplos. Um teste de rótulos também acionou o filtro de números nutricionais e levou à correção de um aviso enganoso. Uma amostra real prova o caminho técnico, não que toda afirmação futura esteja sustentada pela fonte.

O feedback do desenvolvedor e seus prints motivaram ajustes de avatar, ícones, modal de treino, retorno do Android, métricas ausentes e interface poluída. São evidências qualitativas de desenvolvimento e teste individual; falta um protocolo formal de avaliação com usuários.

### Auditorias e ressalvas

O auditor estático de interface retornou 37 candidatos de botões sem ação reconhecida na revisão global de 11/10. Os handlers externos/props foram confrontados com o código e fluxos; não se declarou auditoria estrita completamente verde. Erros de Service Worker/CAPTCHA no servidor isolado de QA decorrem do bloqueio deliberado de rede e não comprovam defeito do serviço real.

A busca limitada de segredos no conjunto preparado para o commit não encontrou padrões privados pesquisados. Isso não equivale a pentest, análise exaustiva de segurança ou garantia de ausência de qualquer credencial exposta.

## 16 Android APK e controle de versões

Configuração atual: pacote `com.health365.app`, Android mínimo API 24/Android 7, compile/target API 36, versionName 1.7 e versionCode 8 no código Android. iOS não está no escopo entregue.

O diretório de exports contém versões debug desde 1.1 até 1.7. O arquivo mais recente identificado por nome foi `health365-1.7-integracao-treinos-debug.apk`, com 8.925.741 bytes. Hash verificado neste relatório: `B380ADCE64659D853479E4145DFE675B5FF8FA52B92893678E2FC23F30386F11`.

Isso identifica o arquivo disponível; não comprova que ele contenha todas as mudanças posteriores do site, principalmente a interface de calorias. Build/sync de assets e geração de APK são etapas distintas. Uma mudança exclusiva no backend da Prisma pode chegar a clientes já apontados para o endpoint hospedado; alterações de HTML/CSS/JS embarcado exigem recompilar e instalar um APK novo.

Os pacotes são de desenvolvimento, não releases assinadas e aprovadas para loja. A verificação de assinatura e compilação documentada em versões anteriores não substitui homologação funcional da versão atual no aparelho.

Último commit local confirmado: `1aca505`, de 11/10/2026, na main, consolidando treinos, sono automático e alimentação com a Prisma. A correção de conversa livre de 12/10 foi publicada no backend, mas ainda não foi commitada. Existem arquivos modificados/não rastreados correspondentes a essa correção e documentação. Não declarar working tree limpa ou push ao GitHub realizado.

## 17 O que queremos que o produto se torne

Queremos um acompanhamento diário que exija menos repetição, seja compreensível e mostre dados úteis sem exagerar suas conclusões. A Prisma deve funcionar como apoio educativo e de navegação; temporizadores, atalhos e importação de rascunhos devem facilitar registros; acessibilidade e privacidade devem fazer parte do fluxo normal.

O objetivo não é competir como instrumento médico nem substituir profissionais. O projeto já discutiu a ideia de complementar aplicativos existentes, mas integração com plataformas de saúde não é requisito entregue do núcleo atual.

Direção futura, sem tratar como implementação atual:

- Concluir calorias em todos os consumidores e preservar o histórico legado.
- Melhorar clareza dos dados, suporte a falhas e experiência móvel de ponta a ponta.
- Publicar política de privacidade e finalizar configurações operacionais.
- Avaliar a Prisma com perguntas naturais e necessidades de acessibilidade, preservando limites.
- Estudar fotos com descrição e quantidades, catálogo brasileiro e fontes licenciadas.
- Considerar sensores/smartwatches ou plataformas de saúde apenas numa etapa própria.
- Avaliar iOS futuramente, sem prometer que o APK Android funciona no iPhone.

## 18 Planejamento proposto até o início de novembro

O prazo é o início de novembro de 2026, conforme objetivo do desenvolvedor. A divisão abaixo é proposta de execução a partir de 12/10, não compromisso de datas aprovado pela banca ou garantia de conclusão.

| Janela | Prioridade | Critério de saída |
| --- | --- | --- |
| 12 a 18 de outubro | Fechar regra de calorias/legado, mapear consumidores e preparar privacidade/documentação atual | Regra de transição aprovada e fluxos claros sem percentuais convertidos em kcal |
| 19 a 25 de outubro | Homologar com conta de testes e telefone: autenticação, métricas, sono, treino, notificações e navegação | Evidências por cenário; erros prioritários reproduzidos e corrigidos |
| 26 de outubro a 1 de novembro | Estabilizar candidato, colher avaliação de uso autorizada e consolidar artigo/demo | APK identificável, roteiro de demonstração e resultados com limitações |
| 2 a 4 de novembro | Ajustes finais, revisão de fontes e credenciais, preservação de reversão | Versão acordada sem novas expansões grandes; backend operacional |

Um relatório histórico registra vencimento da chave Groq em 04/11/2026. A validade atual não foi consultada nos Secrets para este documento. Confirmar e renovar com o responsável antes do prazo; não colocar a chave no chat ou no artigo.

Fotos, novos serviços de saúde e iOS não devem competir com a estabilização do núcleo nesse cronograma. O corte de escopo precisa ser explícito: um protótipo testado com limites claros é diferente de anunciar funções não concluídas.

## 19 Orientações para construir o artigo

### Formulação inicial sugerida

Problema de pesquisa proposto: como desenvolver uma plataforma web e Android que facilite o registro e a compreensão de hábitos cotidianos, reduzindo tarefas repetitivas e oferecendo apoio educativo acessível, sem apresentar estimativas como diagnósticos?

Objetivo geral proposto: desenvolver e avaliar funcionalmente o Health365 como plataforma de acompanhamento de hábitos com automação assistida de registros, recursos de acessibilidade e assistente educativa.

Objetivos específicos propostos: levantar requisitos a partir do problema e dos orientadores; implementar persistência privada e fluxos consistentes; automatizar registros temporais após acionamento do usuário; integrar assistência educativa com consentimento; desenvolver estimativas calculáveis e revisáveis; verificar comportamento funcional, responsividade e isolamento; documentar limitações e avaliação de uso.

Essas formulações precisam de aprovação dos autores/orientadores. Instituição, curso, autores completos, título final, normas editoriais, extensão, data de defesa, perguntas definitivas e eventual protocolo com participantes ainda devem ser fornecidos ao chat do artigo.

### Estrutura sugerida

1. Introdução: problema do preenchimento manual, críticas recebidas e propósito delimitado.
2. Fundamentação: hábitos e autocuidado, acompanhamento digital, acessibilidade, IA educativa com limites, estimativas alimentares e proteção de dados.
3. Trabalhos relacionados: comparar produtos referenciados por critérios explícitos, sem afirmar superioridade do Health365.
4. Materiais e métodos: arquitetura, tecnologias, requisitos, protótipos, iterações, contratos de dados, segurança, cenários e ambientes de teste.
5. Desenvolvimento: decisões de sono, exercício, hidratação, calorias, Prisma e interface, com justificativas e exemplos.
6. Resultados: testes técnicos, comportamentos observados, evidências reais limitadas e pendências.
7. Discussão: redução de operações manuais como hipótese/benefício de desenho, limites dos temporizadores e das estimativas, dependências externas e avaliação ainda necessária.
8. Conclusão: entrega real e limitações, sem prometer ganhos clínicos ou adesão demonstrados.
9. Referências e apêndices: fontes verificadas, matriz de testes, telas e instrumentos de avaliação autorizados.

O processo observado é desenvolvimento incremental com elicitação informal de requisitos, prototipação, implementação, testes de regressão e homologação progressiva. Classificá-lo como pesquisa aplicada, estudo de desenvolvimento ou avaliação de protótipo é uma proposta metodológica; não inventar que houve experimento controlado, Design Science Research formal, revisão sistemática ou aprovação ética.

### O que pode ser afirmado e o que exige novas evidências

| Afirmação possível | Afirmação que não é sustentada atualmente |
| --- | --- |
| O sistema permite registrar duração sem reenviar o formulário da métrica | O sistema detecta sono real com precisão clínica |
| Testes verificaram idempotência e isolamento em condições especificadas | O produto é completamente seguro ou livre de vulnerabilidades |
| Há recursos de ampliação e reflow inspecionados | O aplicativo é certificado WCAG ou acessível a toda deficiência |
| A ferramenta calcula a partir de porções e referências informadas | A foto determina exatamente nutrientes e peso do prato |
| A Prisma usa notas e fontes permitidas | A IA revisa artigos automaticamente e garante a verdade |
| Há relatos pontuais e testes técnicos de notificações | Todos os avisos funcionam em segundo plano em qualquer Android |
| Há um aplicativo Android de teste | Há versão iOS ou release de loja homologada |
| A solução facilita determinados passos de registro | Foi provado aumento de adesão diária ou melhora da saúde |

Para sustentar avaliação de usabilidade, planejar tarefas, critérios de sucesso, tempo, dificuldades, percepção e autorização dos participantes, com orientação institucional quando necessária. Não inventar número de participantes, médias, questionários respondidos ou dados clínicos. Google Acadêmico foi discutido como meio de localizar artigos; ainda é preciso registrar estratégia, termos, filtros, seleção e leitura dos textos escolhidos.

## 20 Referências e como foram utilizadas

As fontes abaixo formam o acervo rastreável do histórico e do repositório. A separação por papel evita tratar páginas de marketing, documentação de software e notas científicas como evidências equivalentes. Acesso histórico documentado para a paleta: 15/09/2026; catálogo/educação alimentar: 11/10/2026. Nesta consolidação foram rechecadas GoDaddy, WCAG, LGPD, a orientação OMS sobre IA e a política Google. Não atribuir a todas as páginas uma data de leitura integral que não foi registrada.

### Saúde alimentação e limites da IA

- **OMS. Healthy diet.** Fonte de conceitos gerais de alimentação, diversidade e equilíbrio; registrada nas notas alimentares. Não utilizada para definir meta individual de kcal. [Página oficial](https://www.who.int/news-room/fact-sheets/detail/healthy-diet).
- **OMS. Physical activity.** Fundamenta explicações gerais sobre movimento e atividade física, não prescrições individuais. [Página oficial](https://www.who.int/news-room/fact-sheets/detail/physical-activity).
- **OMS. Food safety.** Apoia a distinção entre composição e segurança dos alimentos. [Página oficial](https://www.who.int/news-room/fact-sheets/detail/food-safety).
- **OMS. WHO releases AI ethics and governance guidance for large multi modal models. 18 jan. 2024.** Referência para riscos de respostas falsas/incompletas, confiança excessiva e proteção de dados; inserida nos limites da Prisma. [Página oficial](https://www.who.int/news/item/18-01-2024-who-releases-ai-ethics-and-governance-guidance-for-large-multi-modal-models).
- **Ministério da Saúde. Guias Alimentares.** Contexto brasileiro para escolha, preparo, rotina, custo e organização da alimentação. [Portal oficial](https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/guias-alimentares).
- **Anvisa. Rotulagem de alimentos.** Informações gerais sobre rótulos, ingredientes e advertências; não garante segurança individual. [Portal oficial](https://www.gov.br/anvisa/pt-br/assuntos/alimentos/rotulagem).
- **MedlinePlus. Healthy Sleep.** Referência de educação sobre sono e limites da assistência, não instrumento de medição. [Página oficial](https://medlineplus.gov/healthysleep.html).
- **MedlinePlus. Dehydration.** Educação geral sobre hidratação, sem prescrever volumes individuais. [Página oficial](https://medlineplus.gov/dehydration.html).
- **CDC. What Counts as Physical Activity for Adults.** Apoia exemplos educativos de atividade/fortalecimento e regras conservadoras de modelos de treino. [Página oficial](https://www.cdc.gov/physical-activity-basics/adding-adults/what-counts.html).

### Dados nutricionais

- **USDA FoodData Central. API Guide.** Documentação e reutilização dos dados, inclusive licença indicada como CC0 no acervo. [Guia oficial](https://fdc.nal.usda.gov/api-guide/).
- **USDA FoodData Central. Download Datasets.** Origem e identificação das edições, incluindo SR Legacy. [Arquivos oficiais](https://fdc.nal.usda.gov/download-datasets/).
- **USDA. FoodData Central SR Legacy abril de 2018.** Fonte efetiva do cálculo local; não é uma tabela coletada em 2026. [Snapshot utilizado](https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip).
- Entradas iniciais rastreáveis: [arroz cozido FDC 168878](https://api.nal.usda.gov/fdc/v1/food/168878?api_key=DEMO_KEY&format=abridged), [peito de frango assado FDC 171477](https://api.nal.usda.gov/fdc/v1/food/171477?api_key=DEMO_KEY&format=abridged), [ovo frito FDC 173423](https://api.nal.usda.gov/fdc/v1/food/173423?api_key=DEMO_KEY&format=abridged) e [alface verde crua FDC 169249](https://api.nal.usda.gov/fdc/v1/food/169249?api_key=DEMO_KEY&format=abridged). Os demais IDs e descrições estão na seleção de 68 entradas. DEMO_KEY é acesso demonstrativo público, não segredo do projeto; a aritmética não depende desses links estarem disponíveis.

TBCA, TACO, Google Acadêmico e repositórios de artigos foram considerados para ampliação/pesquisa, mas não são fontes numéricas incorporadas nesta versão nem comprovam uma revisão bibliográfica concluída. Para o artigo, localizar publicações originais, verificar metadados e citar os trabalhos lidos, não apenas o mecanismo de busca.

### Acessibilidade privacidade e responsividade

- **W3C. Web Content Accessibility Guidelines 2.2.** Referência normativa de acessibilidade. A página consultada apresenta recomendação de 12/12/2024; o artigo deve especificar a versão adotada. [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
- **W3C WAI. Understanding SC 1.4.3 Contrast Minimum.** Usado no diagnóstico de contraste/paleta. [Explicação do critério](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).
- **W3C WAI. Understanding SC 1.4.4 Resize Text.** Base explícita dos testes de texto a 200%. [Explicação do critério](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html).
- **BRASIL. Lei nº 13.709 de 14 de agosto de 2018. Lei Geral de Proteção de Dados Pessoais.** Referência legal reservada pelo desenvolvedor para fundamentar proteção de dados. Utilizar o texto consolidado e não inferir conformidade integral do produto. [Texto oficial](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm).
- **NEUMANN, Adrien. Site responsivo o que é Por que ter um Como fazer. GoDaddy, 12 out. 2024.** Link fornecido pelo desenvolvedor como referência prática de responsividade; não é certificação ou estudo sobre eficácia do Health365. [Artigo fornecido](https://www.godaddy.com/resources/br/artigos/o-que-e-site-responsivo).
- **Google. Google API Services User Data Policy.** Política considerada durante configuração do consentimento Google; governança de acesso a dados do provedor, não substituto da LGPD. [Política oficial](https://developers.google.com/terms/api-services-user-data-policy).

### Produtos relacionados e inspiração visual

Fontes recuperadas do diagnóstico de paleta de 15/09. Serviram para observar organização, cores, hierarquia e apresentação de métricas. Não demonstram superioridade, equivalência funcional ou parceria comercial.

- **Google Fitbit. Introducing the all new Fitbit app.** [Referência consultada](https://blog.google/products-and-platforms/devices/fitbit/introducing-the-all-new-fitbit-app/).
- **Oura. New Oura app experience.** [Referência consultada](https://ouraring.com/blog/new-oura-app-experience/).
- **Apple Support. View your data in Health on iPhone.** [Referência consultada](https://support.apple.com/en-ca/guide/iphone/iphe3d379c32/ios).
- **Samsung. Samsung Health.** [Referência consultada](https://www.samsung.com/us/apps/samsung-health/).
- **Material Design 3. Color roles.** Referência de papéis semânticos das cores. [Referência consultada](https://m3.material.io/styles/color/roles).
- **Discord.** Print fornecido pelo desenvolvedor como direção para os tons escuros; inspiração visual, sem reprodução de uma documentação científica.
- **ChatGPT.** Layout clássico solicitado como referência para o chat da Prisma, adaptado à marca e aos dois temas. Não há vínculo técnico entre esse layout e o provedor real da Prisma.

### Documentação técnica registrada no desenvolvimento

- Supabase: [changelog](https://supabase.com/changelog), [mudança de exposição automática de tabelas](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [permissões por coluna](https://supabase.com/docs/guides/database/postgres/column-level-security), [Storage e controle de acesso](https://supabase.com/docs/guides/storage/security/access-control), [eventos de autenticação](https://supabase.com/docs/reference/javascript/auth-onauthstatechange), [gerenciamento de usuários](https://supabase.com/docs/guides/auth/managing-user-data) e [Secrets de Edge Functions](https://supabase.com/docs/guides/functions/secrets). Uso: instalação, isolamento, privilégio mínimo, sessão e segredos no servidor.
- PostgreSQL: [INSERT e ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html). Uso: escrita e tratamento transacional/idempotente em conjunto com regras do projeto.
- Chart.js: [Colors](https://www.chartjs.org/docs/latest/general/colors.html), [Plugins](https://www.chartjs.org/docs/latest/developers/plugins.html) e [API](https://www.chartjs.org/docs/latest/developers/api.html). Uso: gráficos, temas e atualização dos dados.
- Google Identity Services: [configuração do Client ID](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid). Uso: origens autorizadas e fluxo de autenticação web.
- Supabase: [migração de chaves de API](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys) e [Signing Keys](https://supabase.com/docs/guides/auth/signing-keys), consultados na verificação de publicação da Prisma. Não houve rotação/migração de chaves nesta correção.

Outras ferramentas listadas em Materiais são comprovadas pelo manifesto/código, mas não há um registro de leitura bibliográfica individual de toda a documentação de React, Tailwind, Lucide, Capacitor, Groq ou Cloudflare. Se forem citadas no artigo, consultar suas páginas oficiais e registrar título, edição/versão e acesso; não inventar autores, datas ou DOI. Este acervo é rastreável, não uma afirmação de que nenhuma outra fonte foi vista em qualquer conversa anterior.

## 21 Acervo interno para sustentar o artigo

Priorizar documentação recente e conferir o código quando houver conflito entre rodadas:

- `DESIGN.md` e `UX-CONTRACT.md`: identidade e regras de uso.
- `docs/CONTRATO-BANCO-HEALTH365.md` e `docs/SQL-HEALTH365-ETAPA-1.md`: estrutura, regras, riscos e evidências SQL.
- `docs/CONFIGURAR-GOOGLE-TURNSTILE.md`: configuração e testes de autenticação.
- `docs/VALIDACAO-PRISMA-SONO-2026-10-05.md`: integração inicial de sono/Prisma/acessibilidade; parte do registro de sono foi superada pela automação posterior.
- `docs/HOMOLOGACAO-PRISMA-REACT-2026-10-07.md`: interface React, reflow e pacote Android daquela versão.
- `docs/CORRECOES-MOBILE-1.6-2026-10-09.md`: retorno Android, feed automático e correções do contrato de treino.
- `docs/TREINOS-CARDS-2026-10-11.md` e `docs/ETAPA-1-EDITOR-TREINOS-2026-10-11.md`: separação do editor e evolução da experiência.
- `docs/CARGA-CALORIAS-ETAPA-1-2026-10-11.md`: registro/calorias, banco remoto e limites de homologação.
- `docs/PRISMA-ALIMENTACAO-ESCOPO-2026-10-11.md`: 68 preparações, fontes, respostas reais limitadas e publicação versão 9.
- `docs/PRISMA-CONVERSA-LIVRE-2026-10-12.md`: correção de conversa, 288 testes e publicação versão 10.
- `docs/Diagnostico-paleta-de-cores-Health365.docx` e `docs/previews/`: análise e evolução visual históricas.
- `tests/`, scripts de build/importação e seleção USDA: evidência reproduzível, não apenas afirmação narrativa.

O relatório global de 11/10 e algumas capturas/rollbacks foram guardados fora do repositório. Anexá-los ao outro chat se necessário; não presumir que estarão disponíveis ao copiar só a pasta do projeto. Este relatório traz os resultados essenciais, mas os comandos devem ser repetidos quando novas alterações modificarem as condições.

## 22 Instrução pronta para o chat do artigo

Use o seguinte pedido junto deste documento:

> Quero ajuda para elaborar o artigo do Health365. Leia este relatório como contexto de um projeto real em desenvolvimento, não como artigo pronto. Comece propondo problema, objetivos e uma estrutura compatível com o que já foi implementado. Diferencie decisões dos orientadores, evidência técnica, relato de uso individual e funcionalidades futuras. Não invente participantes, resultados de adesão, aprovação ética, precisão clínica, integração com smartwatches, fotos analisadas ou certificação de segurança/acessibilidade. Não diga que toda a aplicação usa React ou que a Prisma foi treinada com artigos. Preserve a distinção entre respostas geradas pela Groq, guias fixos e cálculos determinísticos. Utilize referências primárias com metadados verificados; fontes visuais e documentação técnica devem ter seu papel identificado. Antes de redigir a versão final, pergunte instituição, autores, normas, formato, extensão, prazo, escopo fechado e plano de avaliação. Quero desenvolver o texto por seções e aprovar cada etapa.

## 23 Considerações finais

O núcleo já entregue permite apresentar uma contribuição de desenvolvimento de software: registros consistentes, automação assistida por ações do usuário, interface adaptada e assistência educativa com ferramentas confirmáveis. As evidências sustentam funcionamento em cenários específicos e maturidade crescente do processo de teste.

O artigo será mais defensável se explicar também os limites: calorias ainda em transição, ausência de fotos, temporizadores sem sensores, validação móvel incompleta, operação dos serviços e privacidade pendentes. A próxima prioridade é fechar o escopo, homologar o conjunto no telefone e registrar uma avaliação de uso autorizada. A redação pode começar agora, desde que resultados e trabalhos futuros não sejam misturados.
