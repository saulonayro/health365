# Carga e calorias — primeira etapa, 11/10/2026

## Entrega desta etapa

- Carga opcional em kg por exercício, até duas casas decimais, escolhida pelo usuário. Campo vazio não vira zero; zero informado é válido. Cronograma apresenta o valor confirmado. Prisma continua sem prescrever carga. Cliente antigo não pode apagar silenciosamente uma carga existente.
- Página privada `pages/alimentacao.html`, acessível pelo Início e pelo menu Mais. Registro manual de kcal por refeição/dia, nome opcional, edição com revisão, remoção recuperável e restauração. Total calculado apenas a partir de refeições confirmadas e ativas; sem registro difere de zero explícito.
- Prévia nutricional determinística local: selecionar alimento/preparo e informar gramas comestíveis aproximadas ou pesadas pelo usuário. Fórmula por item: valor de referência por 100g × quantidade /100. Soma sem arredondamento intermediário; total com uma casa decimal. Importar a prévia cria apenas rascunho editável; somente Confirmar registro grava.
- Catálogo inicial de quatro preparações USDA SR Legacy, snapshot revisado nesta data. Proteína/carboidrato/gordura são apenas estimativas educativas em disclosure, não métricas ou metas. Limitações de preparo/óleo/ingredientes extras são explícitas.
- Guia local da Prisma abre a ferramenta de estimativa, sem enviar prato, perfil, macros ou descrição à Groq. Ainda não há interpretação automática de descrições no chat.

## Supabase real

Migrações `09-carga-treinos.sql` e `10-calorias-refeicoes.sql` aplicadas somente a **qvlrehdgsdlpgjyhllbc**, conexão **conta saulo**. Não foi alterado nenhum outro projeto.

Objetos novos de calorias: `public.refeicoes_calorias`, `public.calorias_diarias`, RPC `public.save_meal` e implementações/log de deduplicação no schema privado. Identidade do servidor, RLS, view security_invoker, revisão CAS e UUIDs de operação protegem conta, edição concorrente e retry. Cliente sem INSERT/UPDATE/DELETE direto. Operações e refeições pertencem à conta e são eliminadas com sua exclusão; remover refeição é soft-delete recuperável, não eliminação física.

Consulta remota confirmou: RLS ligado, anônimo sem leitura, cliente sem INSERT direto, view `security_invoker=true`, zero refeições gravadas. Nenhuma refeição de teste foi criada na conta hromeu. Leituras da página real foram validadas; gravações foram testadas em PostgreSQL descartável e interface com dublê, não por PostgREST hospedado. A escrita pelo aplicativo real ainda requer homologação com conta de testes autorizada.

## Evidência executada

| Verificação | Resultado | Limite |
|---|---|---|
| `node --test tests/*.test.mjs` | 270 testes aprovados | Inclui dublês; não substitui aparelho real |
| `node tests/smoke.mjs` | 20 páginas, 25 arquivos essenciais | Inspeção de estrutura/sintaxe/IDs/scripts |
| SQL Prisma / cronograma / treinos realizados / calorias | 13 + 7 + 7 + 8 = 35 verificações aprovadas | PostgreSQL 18 descartável; hospedado usa PostgreSQL 17 |
| Casos de calorias | Zero/ausência, precisão, datas, isolamento, replay, CAS, remoção/restauração, concorrência, preservação do legado | Usuários fictícios, sem escrita real em conta do usuário |
| Formulário | Falha conserva rascunho; confirmação incerta conserva IDs; reload/atualização não duplicam; prévia/cancelamento não gravam | JSDOM e navegador isolado |
| Navegador real | Supabase consultado; arroz cozido 100g → 130kcal estimadas; nenhuma gravação | Exemplo local sem envio à Groq |
| Navegador isolado | Refeição 300kcal, edição para 325kcal, carga 12,5kg exibida no cronograma | SDK de teste; não prova transporte real |
| Reflow | Temas claro/noturno, 360px, texto até 200%, sem overflow horizontal no conteúdo | Navegador; sem homologação Android física |
| `build-assets`, `build-mobile`, `cap copy android`, `tests/integrity.mjs` | Aprovados; 20 HTMLs, 22 CSSs, 110 arquivos idênticos entre fonte/dist/Android | Não foi compilado um APK novo |
| DESIGN.md lint | Zero erros/avisos | Não é certificação WCAG |
| Auditoria estática premium strict | 40 alertas `actionless-button`; 7 na nova página | Heurística reconhece handler inline, não addEventListener externo. Os 7 têm handlers reais e fluxos testados; não anunciar auditoria global aprovada |

O teste SQL precisou de execução fora do sandbox para o cluster descartável; a suíte HTTP também para abrir servidores de loopback. Não foi necessário executar esses testes em Supabase hospedado.

## Fontes do catálogo

Valores e descrições conferidos nas respostas primárias FoodData Central, formato `abridged`:

- [Arroz cozido, FDC 168878](https://api.nal.usda.gov/fdc/v1/food/168878?api_key=DEMO_KEY&format=abridged).
- [Peito de frango assado, FDC 171477](https://api.nal.usda.gov/fdc/v1/food/171477?api_key=DEMO_KEY&format=abridged).
- [Ovo frito de referência, FDC 173423](https://api.nal.usda.gov/fdc/v1/food/173423?api_key=DEMO_KEY&format=abridged).
- [Alface verde crua, FDC 169249](https://api.nal.usda.gov/fdc/v1/food/169249?api_key=DEMO_KEY&format=abridged).
- [Guia oficial da API e reutilização CC0](https://fdc.nal.usda.gov/api-guide/).

`DEMO_KEY` é acesso demonstrativo público documentado pelo USDA, não credencial privada do aplicativo. Abrir uma fonte consulta somente alimento público; não transmite dados do prato. A calculadora não depende desse acesso: usa snapshot local. Os links antigos da interface web USDA retornaram 404 nesta verificação e foram substituídos pelas respostas JSON oficiais. TBCA/TACO não foram incorporadas nesta etapa; avaliar termos, unidades e preparações antes de ampliar.

## Próximas etapas / não entregue ainda

1. Migrar o cartão e os consumidores de alimentação em Início/Perfil/Histórico/Relatórios/Sequência/resumo da Prisma para calorias, sem reaproveitar porcentagens antigas ou inventar metas/estrelas alimentares.
2. Ampliar catálogo e implementar estimativas por descrição com esclarecimento de porções/preparo/fontes; não deduzir peso exato de colheres, folhas ou filés.
3. Prova de fotos com privacidade, dados não confiáveis, consentimento e custo zero; não habilitar câmera/upload antes dessa prova.
4. Homologar escrita real com conta de testes autorizada, publicar política de privacidade descrevendo refeições/operações, gerar APK candidato e validar no telefone.
5. Commit somente após aprovação do usuário. Não houve commit, push, publicação de backend Prisma ou APK novo nesta etapa. Os arquivos Android web já foram preparados, mas o APK existente não recebe essas mudanças sozinho.

Os campos antigos de alimentação e seus registros continuam intactos. Esta é a primeira etapa de registro/estimativa, não a declaração de que a migração integral ou a leitura de fotos terminou.
