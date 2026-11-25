# Atualização técnica do Health365 em 19 de novembro de 2026

Este complemento registra uma revisão posterior ao resumo expandido existente. Ele distingue a implementação local, as evidências automatizadas e o estado encontrado nos serviços hospedados. Não substitui o artigo acadêmico, não comprova eficácia em saúde e não autoriza afirmar que a nova versão já está publicada.

## Prisma com escopo de conversa geral

Foi preparada localmente uma ampliação do modo de conversa da Prisma. A assistente pode receber perguntas gerais sobre cotidiano, cultura, estudos, ciência, tecnologia, programação, matemática, idiomas, escrita, criatividade e planejamento, sem recusar um tema apenas por não estar ligado ao Health365. O prompt também orienta a não alegar acesso à web, execução de código ou verificação de fatos externos quando isso não ocorreu.

O escopo ampliado não equivale ao ChatGPT com pesquisa na web ou ferramentas gerais. A Prisma não deve diagnosticar, prescrever, interpretar exames, recomendar doses, definir metas individuais de saúde ou dar recomendações financeiras personalizadas. A autorização de envio à Groq continua sendo solicitada por pergunta, com limites de tamanho e uso, e os controles de memória e personalização continuam opt-in.

## Estado do serviço hospedado

Em consulta somente de leitura ao Supabase, o projeto `qvlrehdgsdlpgjyhllbc` aparece como `Health365`, ativo e saudável. A Edge Function `prisma-test` está ativa na versão 14, com verificação JWT ligada. Embora o slug contenha “test”, a documentação do projeto registra que a interface atual usa esse endpoint.

A leitura do código hospedado mostrou que a versão 14 ainda conserva a recusa de assuntos técnicos presente antes da ampliação. Portanto, o novo escopo foi construído e testado localmente, mas ainda não está disponível na função hospedada. O usuário pediu revisar o destino antes de publicar; não houve implantação nesta revisão. A publicação precisa ser confirmada para o projeto e o nome de função acima.

## Verificações e evidências

Em 19/11/2026, o roteiro `node scripts/verify-ci.mjs` concluiu com sucesso. Foram aprovados 694 testes automatizados de unidade e contrato, 16 suítes SQL em clusters PostgreSQL descartáveis, smoke test de 25 páginas, build web, build mobile e conferência de integridade dos pacotes. A verificação de dependências `pnpm audit --audit-level=moderate` informou que não havia vulnerabilidades conhecidas no momento da consulta.

Esses resultados verificam o código local e fixtures controlados. Não representam execução da Prisma com uma chave Groq real, teste ponta a ponta com a sessão de um usuário, homologação em telefone físico ou publicação no Cloudflare/Supabase. A consulta de logs do Supabase nas 24 horas examinadas encontrou eventos de Postgres e PgBouncer, mas nenhuma amostra de logs de Edge Function; assim, não foi possível avaliar erros recentes da função por logs nesse intervalo.

Na retomada da revisão, 103 testes focados de sono, atividade/GPS, smartwatch e cronômetro passaram; a suíte SQL de automação passou cinco verificações em PostgreSQL descartável. A tentativa de inspeção visual no navegador integrado não alcançou o servidor isolado do Windows (`ERR_CONNECTION_TIMED_OUT`), portanto esta auditoria não conclui sobre a qualidade visual por inspeção de navegador. `adb` não está disponível no caminho padrão e não foi comprovado teste em dispositivo físico nesta sessão.

## Achados da revisão do projeto Health365

Os consultores de segurança do Supabase não retornaram avisos de saúde do projeto. O relatório de segurança apresentou um aviso de proteção de senha vazada desativada e quatro itens informativos de RLS sem políticas em tabelas de serviço. A conferência de privilégios confirmou que `anon` e `authenticated` não têm permissões de leitura ou inserção nessas tabelas; o alerta informativo não demonstra, por si só, exposição dos dados. A proteção contra senhas vazadas continua sendo um ajuste pendente no Auth.

O relatório de desempenho listou sete índices sem uso observado. Eles são informativos e não devem ser removidos sem observar carga real e confirmar que não atendem consultas raras. Nenhuma alteração de banco foi feita durante a revisão.

Uma nota de implantação existente informa que a credencial Groq venceria em 04/11/2026. A chave presente no ambiente local foi testada sem exibir seu valor e retornou HTTP 401 no endpoint oficial da Groq, portanto não autentica. Isso não prova o estado da cópia separada que possa existir nos secrets do Supabase; a validade remota continua sem verificação. Nenhuma chave foi lida, copiada ou exibida no chat. Também é necessário confirmar em qual domínio Cloudflare a versão que será apresentada aos professores deve ser publicada; o README atual documenta a URL de homologação.

## Texto-base para atualização do artigo

> Em uma etapa posterior do desenvolvimento, o modo de conversa da Prisma foi ampliado localmente para aceitar assuntos gerais, como estudos, cultura, tecnologia e escrita, sem restringir o diálogo às funções do Health365. A implementação preservou os controles de consentimento e os limites para aconselhamento individual de saúde e finanças. Em ambiente controlado, o roteiro automatizado do projeto aprovou 694 testes de unidade e contrato, 16 suítes SQL em PostgreSQL descartável, além dos builds e verificações de integridade web e Android. Na data da revisão, porém, a Edge Function hospedada ainda executava a versão anterior da Prisma. Assim, os resultados sustentam a preparação e a verificação local da mudança, mas não sua disponibilidade na versão oficial nem uma avaliação com usuários.

Antes de incorporar este trecho como descrição da versão oficial, publicar a função no destino confirmado, conferir a credencial no cofre, validar uma conversa real sem compartilhar dados pessoais e registrar a versão implantada. O artigo deve manter a distinção entre testes automatizados, homologação de integração e estudo com participantes.

## Pendências antes de declarar a etapa técnica encerrada

1. Confirmar e publicar a Edge Function atualizada no projeto Health365 e validar o endpoint após a implantação.
2. Substituir com segurança a chave local que retornou 401 e confirmar a validade de `GROQ_API_KEY` no cofre do Supabase, sem inserir a chave em código, logs ou artigo; são cópias distintas e a do Supabase ainda não foi verificada.
3. Fazer um teste funcional controlado com conversa geral real, consentimento e uma pergunta recusada por segurança; não usar dados pessoais ou clínicos.
4. Confirmar o destino/domínio Cloudflare apropriado para professores; a evidência local não confirma um deploy web oficial.
5. Avaliar e, se aprovado, ativar a proteção de senha vazada no Supabase Auth.
6. Organizar as alterações locais ainda não commitadas antes de qualquer release. Esta revisão não criou commit, push nem publicação.
7. Atualizar o resumo expandido Word somente após haver uma ferramenta de renderização disponível para revisar visualmente todas as páginas. O arquivo Word mantido no projeto ainda contém afirmações históricas de setembro e não foi alterado nesta atualização.
8. Completar inspeção visual em navegador acessível e teste físico Android após disponibilizar o preview/ADB; testes automatizados não substituem essas verificações.

As pendências de teste com usuários, validação clínica, sensores físicos e homologação em aparelhos continuam separadas do encerramento do código e não podem ser inferidas a partir desta suíte automatizada.
