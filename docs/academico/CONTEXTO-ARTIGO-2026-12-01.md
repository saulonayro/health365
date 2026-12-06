# Notas verificáveis para atualizar o artigo do Health365

Estas notas são um roteiro para o outro chat que edita o artigo. Não substituem a revisão do texto original. Separar sempre implementação, verificação técnica, relato de uso e efeito sobre hábitos.

## Mudanças feitas nesta rodada

- O cadastro sem sessão passou a manter na tela uma mensagem com o endereço informado, instruções para conferir caixa de entrada e spam e para confirmar o endereço antes de entrar. A mensagem é condicional ("se o cadastro foi aceito") para não revelar se um endereço já está cadastrado. O redirecionamento automático de 900 ms foi removido.
- O Turnstile passou a informar na própria página quando a verificação é concluída, expira ou falha. Ao reiniciar o desafio, o aviso positivo é retirado. O token continua exigido pelo Auth; a mensagem visual não substitui a validação no servidor.
- O login explica que contas com verificação em duas etapas precisarão do código do autenticador após a senha. A etapa de código foi identificada de forma explícita na tela de conta. A imposição de MFA e as permissões não foram alteradas.
- A tela inicial da Prisma agora apresenta, antes da primeira pergunta em uma conversa vazia, os temas que aceita e que suas respostas de saúde são educativas, não diagnósticos nem prescrições. O consentimento por mensagem para envio à Groq continua separado.
- A prévia isolada de rotina flexível permanece protótipo local. Não afirmar que substituiu as quatro métricas, foi automatizada ou está no produto distribuído.

## Evidência e linguagem para resultados

O desenvolvedor relata ter feito testes exploratórios do APK ao ar livre e o professor relata ter testado o aplicativo e fornecido observações de uso. Registrar essa experiência como **teste exploratório e feedback de orientação**, sem inventar data, modelo de aparelho, número de pessoas, distância, taxa de sucesso ou metodologia padronizada. O APK gerado nesta rodada ainda requer instalação e teste próprio; testes anteriores não validam automaticamente uma nova compilação.

Uma redação possível, a adaptar aos fatos documentados: "O aplicativo Android foi experimentado em aparelho físico pelo desenvolvedor, inclusive em ambiente externo, e examinado pelo professor orientador, cujas observações motivaram melhorias de feedback no cadastro e na orientação de uso. Essas experiências tiveram caráter exploratório e não constituíram avaliação formal com participantes nem medição de eficácia."

Não há evidência suficiente para afirmar efeito positivo **ou negativo** do Health365 na organização de hábitos saudáveis. Não houve protocolo de pesquisa submetido/aprovado por Comitê de Ética para uma avaliação sistemática com participantes. Evitar chamar a experiência do professor de ensaio com usuários ou de validação clínica.

Limitações que devem permanecer explícitas: registro e estimativa de calorias ainda em piloto, com porções/preparos que exigem revisão; comunidade com requisitos de moderação e proteção de menores ainda não comprovados para uso amplo; automação de atividades físicas por GPS depende de permissão, precisão, sinal, restrições do dispositivo e teste externo da versão específica. Não prometer rastreamento exato ou contínuo em qualquer condição.

## Capturas fornecidas para o artigo em 02/12/2026

As quatro imagens originais foram preservadas em `docs/academico/figuras/2026-12-02/`. São capturas fornecidas pelo autor da interface Android; sem metadados de instalação, não atribuir a elas um número de versão específico nem afirmar que comprovam o funcionamento completo de uma ação. Conferir a numeração das figuras no artigo antes de inserir e usar dados fictícios ou ocultar informações pessoais em novas capturas.

| Arquivo | Onde usar e legenda sugerida | Limite da evidência |
| --- | --- | --- |
| [01 — sequência](figuras/2026-12-02/01-sequencia-no-apk.png) | Na apresentação da interface ou das limitações: “Painel de sequência do Health365 no Android, com as três áreas consideradas na regra diária e o histórico recente.” | Mostra **0 dias**, não uma sequência conquistada. O aviso diz que as restaurações dependem de atualização do servidor; não usar como prova de restauração funcionando. |
| [02 — ferramentas da Prisma](figuras/2026-12-02/02-prisma-ferramentas.png) | Na descrição da Prisma: “Preferências de resposta e atalhos de ferramentas apresentados na interface da assistente.” | Mostra opções disponíveis, não a execução bem-sucedida de resumo, água, prato ou treino. |
| [03 — guias da Prisma](figuras/2026-12-02/03-prisma-guias.png) | Junto da imagem 02, como dois recortes da mesma janela: “Guias de navegação e ajuda para recursos do Health365.” | A presença de “Calorias e refeições” não significa que a migração de calorias foi concluída. Evitar figura separada se houver restrição de espaço. |
| [04 — conversa com a Prisma](figuras/2026-12-02/04-prisma-conversa.png) | Na seção de interação: “Exemplo de conversa curta com a Prisma, aviso de caráter não clínico e controle visível de autorização de envio.” | A imagem não comprova qualidade clínica, abrangência das respostas nem a autorização aplicada à mensagem já exibida. |

Estas capturas documentam **telas observáveis**, não o percurso de caminhada, a automação do sono, a entrega de e-mail ou efeito sobre hábitos. Se esses fluxos forem discutidos como testes, anexar evidências próprias e descrever procedimento, aparelho, versão e resultado. As imagens 02 e 03 podem compor uma única figura com painéis (a) e (b), caso o artigo tenha pouco espaço.

## Ajustes solicitados pelo professor no artigo

1. Seção 3.4: corrigir a referência a "Figuras 1 a 5" porque a Figura 1 é o esquema do banco, não uma interface. Conferir a numeração real antes de editar.
2. Seção 3.4: trocar observações não reproduzíveis por uma tabela de verificações **somente com resultados executados e registrados** (procedimento, ambiente, resultado, limitação). Não copiar como fatos as linhas de exemplo do professor.
3. Seção 4.1: retirar repetição da descrição da Seção 3.3 e concentrar resultados e incompletudes.
4. Primeira ocorrência: "Organização Mundial da Saúde (OMS)"; depois usar "OMS". Conferir as citações e não mudar nomes em referências bibliográficas sem revisar o padrão.
5. Substituir, se adequado, a referência de blog da GoDaddy sobre responsividade por fonte técnica primária (por exemplo, documentação MDN), com data de acesso e referência corretas.
6. Resumo: acrescentar uma frase concreta sobre a Prisma (conversa em português, explicação de recursos e apoio educativo, com consentimento e revisão das ações), sem prometer diagnóstico ou busca em tempo real.
7. Explicitar as observações da orientação: saída da métrica de vida social, entrada de hidratação e simplificação de registros manuais; distinguir decisões de projeto de resultados de eficácia.
8. Explicar o posicionamento: apoio educativo em português e acessibilidade, não equivalência funcional a Fitbit, Apple Health ou Samsung Health. Uma comparação de público/propósito é mais fiel do que uma lista ampla de recursos.

## Verificações técnicas desta rodada

- Testes focados de cadastro, Turnstile, login, Google e MFA: 39 aprovados em 01/12/2026; o teste adicional de reinício do CAPTCHA também passou.
- Testes locais de onboarding, regressão e experiência diária: 59 aprovados. Isso valida regras e elementos simulados, não a escrita real em produção nem a experiência completa em aparelho.
- `node scripts/verify-ci.mjs`: primeira rodada **não aprovada**. Houve 703 aprovações e seis falhas: quatro por `EACCES` ao conectar ao servidor de IA em loopback, uma por `EPERM` ao criar link simbólico em teste de isolamento e uma expectativa antiga do cadastro. A expectativa foi atualizada e o teste focado passou; não afirmar que a suíte completa ficou verde sem nova execução.
- `node tests/smoke.mjs`: aprovado (25 páginas e 24 arquivos essenciais). `node tests/integrity.mjs`: aprovado (377 arquivos públicos do pacote mobile conferidos, sem caminhos privados).
- Build mobile, sincronização Capacitor e compilação Gradle offline concluídos. APK de depuração `1.13.6` (`versionCode` 22) gerado em 01/12/2026: `exports/health365-1.13.6-debug.apk`, 24.950.391 bytes, SHA-256 `3803253FA98FB164D02A862A5FC6E27B13597F816857132E737AF57F5F58ECA0`. Isso comprova empacotamento, **não** teste funcional em telefone desta versão.
- O build local de Cloudflare Pages concluiu sem erro. Isso **não** comprova publicação nem atualização da versão hospedada.

## Pendências operacionais para o artigo e a banca

- O modelo do e-mail de confirmação no Supabase deve receber nome Health365, português e link claro. **Não foi alterado no projeto hospedado nesta rodada**; verificar no painel e enviar e-mail real de teste antes de afirmar que está resolvido.
- A possibilidade de concluir o perfil sem peso/altura foi preparada no código e acompanhada de migração SQL local (`supabase/migrations/20261126233437_profile-body-measures-optional.sql`), mas **não foi verificada como aplicada no banco oficial**. Testar o onboarding sem essas medidas no ambiente oficial só depois de confirmar a migração; do contrário, a restrição antiga pode impedir o salvamento.
- Instalar o APK 1.13.6 em telefone Android e repetir cadastro, 2FA, Prisma e caminhada em ambiente externo. Registrar versão, data, aparelho, condições de GPS e resultados efetivos; tirar prints da versão testada se houver autorização.
- A publicação web depende de confirmar qual branch/commit está implantado no Cloudflare. Commit local ou APK gerado não prova atualização do site hospedado.
