# Prisma e alimentação — ampliação de 11/10/2026

## Implementado nesta etapa

- Catálogo de 4 para 68 preparações, em 9 grupos. Café da manhã, almoço, lanche e jantar são combinações, não receitas/prescrições prontas.
- Fonte numérica: USDA FoodData Central, SR Legacy, edição abril/2018. Conferida em 11/10/2026. Dados CC0, sem assinatura/API paga. `scripts/data/nutrition-selection.json` documenta seleção e SHA-256 do ZIP público; `scripts/import-nutrition.py <zip> --check` confere cada valor contra o arquivo original. Não substituir nutrientes ausentes por zero. Versões futuras exigem revisão explícita da seleção e hash.
- Nomes portugueses e preparos específicos. Feijão pinto não é apresentado como carioca; pão francês/viena USDA e produtos lácteos não equivalem a marcas brasileiras. Leguminosas usam grãos, não conchas com caldo. Líquidos também precisam de peso em gramas; sem conversão automática de mL.
- kcal/proteínas/carboidratos/gorduras por 100g × gramas comestíveis ÷ 100. Soma antes de arredondar. Macros são detalhes educativos; só kcal segue ao rascunho, sem novas metas.
- Falta de ingrediente/preparo/peso impede um total confiável; não inferir uma lasanha, feijoada ou pizza por nome/foto. Óleo adicionado precisa corresponder ao efetivamente ingerido e não ser contado novamente em preparações já fritas.
- Temas educativos: nutrientes, diversidade alimentar, porções/rótulos, organização de compras/preparo e segurança dos alimentos. Base de notas e referências selecionadas por tópico, não treinamento de pesos nem busca livre.
- Consentimento/sessão existentes preservados. Nenhuma foto, refeição real ou dado clínico foi enviado nos testes internos. Registro continua exigindo revisão e confirmação, com CAS/idempotência existentes.

## Limites

Não diagnosticar deficiências/intoxicação; recomendar suplemento, dose, dieta terapêutica, restrição extrema ou compensação; definir necessidade/meta individual; garantir segurança para alergias ou julgar saúde pelo número de calorias. Orientar nutricionista/médico para necessidades individuais. Saber a composição não prova segurança alimentar. Triagem e filtro de números são barreiras adicionais, não prova de veracidade de toda resposta. Referências permitidas não demonstram automaticamente que cada frase é sustentada; revisão humana continua importante.

## Referências consultadas

- [USDA — documentação/licença CC0](https://fdc.nal.usda.gov/api-guide/).
- [USDA — arquivos oficiais e versão SR Legacy](https://fdc.nal.usda.gov/download-datasets/). Links por alimento mantidos na prévia; o DEMO_KEY público pode atingir limite, mas não participa dos cálculos locais.
- [OMS — alimentação saudável, 26/01/2026](https://www.who.int/news-room/fact-sheets/detail/healthy-diet): conceitos gerais, sem converter recomendações populacionais em metas pessoais.
- [OMS — segurança dos alimentos](https://www.who.int/news-room/fact-sheets/detail/food-safety): composição e segurança são questões distintas.
- [Anvisa — rotulagem de alimentos](https://www.gov.br/anvisa/pt-br/assuntos/alimentos/rotulagem): rótulos e advertências; sem garantia individual sobre alergênicos.
- [Ministério da Saúde — Guias Alimentares](https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/guias-alimentares): contexto brasileiro e obstáculos de tempo/custo/preparo.

TBCA/TACO ainda não foram incorporadas como fontes numéricas nesta etapa; disponibilidade pública não basta para presumir API/licença de redistribuição. Fotos permanecem desligadas até validação de visão, custo zero e privacidade. Migração da métrica antiga de alimentação nos consumidores legados permanece separada: não converter porcentagens em kcal nem apagar histórico. Não houve commit ou APK nesta etapa.

## Critérios de homologação

Conferir extração contra ZIP/hash; calcular cinco refeições de grupos diferentes; rejeitar pesos ambíguos e ingredientes inexistentes; manter cancelamento/revisão sem escrita; confirmar fonte/URL permitida e bloquear valores inventados pelo modelo; testar consentimento/sessão e recusas clínicas; validar agrupamento no celular, temas e texto ampliado. Publicação apenas na função Prisma do Health365 após aprovação; preservação da versão anterior para reversão.

## Evidências desta etapa

- `node --test tests/*.test.mjs`: 281 testes aprovados, zero falhas. Seis casos novos cobrem catálogo, cinco refeições com totais independentes, roteamento, fontes, recusas e rejeição de números/fontes inventados. São testes determinísticos com fornecedor simulado; não certificam todas as respostas possíveis de um LLM.
- `python scripts/import-nutrition.py <zip oficial> --check`: 68 entradas e quatro nutrientes conferidos contra o arquivo e SHA-256 registrado. Um teste inicial tinha um total esperado incorreto para a combinação vegetariana; corrigido após conferência aritmética, sem alterar os dados USDA.
- `node tests/sql/calories.mjs`: 8 verificações aprovadas em PostgreSQL 18 descartável, incluindo RLS, concorrência, CAS, remoção/restauração e ausência de conversão do histórico legado. A primeira execução foi impedida pelas permissões do sandbox; repetição autorizada fora dessa restrição passou. Não se tratou de teste com refeições reais no Supabase.
- `node tests/smoke.mjs`: aprovado. O validador inicialmente tratava os dois novos módulos ES como scripts clássicos; lista de módulos corrigida.
- `node scripts/build-mobile.mjs`, `cap copy android`, `node tests/integrity.mjs`: aprovados. 113 arquivos públicos idênticos entre fonte, dist e assets Android, sem SQL, .env ou fixtures. Não é evidência de APK compilado ou teste em telefone físico nesta etapa.
- Navegador isolado: 360×800 e 1280×900, temas claro/noturno, texto padrão e 200%. Conferidos 9 grupos/68 opções, seleção nativa, campos, cálculo de 100 g de quinoa = 120 kcal, fechamento/cancelamento e resultado sem gravação. Sem overflow horizontal observado nesses cenários. Não equivale a homologação de toda a responsividade do site.
- Auditoria estática de interface: 37 candidatos `affordance.actionless-button` no projeto; nenhum no componente NutritionTools modificado. O scanner não identifica automaticamente handlers externos ou props espalhadas. A triagem global desses candidatos fica separada; não declarar auditoria global limpa. O erro de ServiceWorker na página de preferências da fixture resulta do CSP de teste e não valida notificações reais.
- Publicação autorizada exclusivamente no Health365 `qvlrehdgsdlpgjyhllbc`: função `prisma-test`, versão 9, ACTIVE, `verify_jwt=true`. Cópia da versão 7 preservada fora do pacote público para reversão. Código remoto relido e contém as novas referências e o aviso corrigido. Requisição sem autenticação retorna HTTP 401.
- Pergunta educativa real sobre fibras respondeu via Groq com referência OMS exibida no chat. Perfil, metas e memória estavam desativados; nenhuma refeição foi criada. Uma amostra real prova o fluxo, não a veracidade de toda resposta futura.
- Teste real sobre rótulos ativou o filtro de números. Revelou legenda que dizia equivocadamente “sem chamada à IA” após bloquear uma resposta já gerada. Corrigida para não fazer essa afirmação; o aviso explica o bloqueio e mantém links das fontes educativas selecionadas. 52 testes afetados passaram antes da segunda publicação. O filtro pode recusar uma resposta educativa que inclua números: trata-se de uma limitação intencional desta versão, não de uma validação semântica completa.

Resultado: catálogo e ampliação educativa implementados/publicados com verificações proporcionais. Homologação completa de alimentação no produto continua parcial até migrar os consumidores legados e testar no telefone. Não houve alteração dos demais projetos, commit ou geração de APK.
