// Vocabulário culinário, não tabela nutricional nem proporções presumidas.
// Exemplos ajudam a perguntar; somente ingredientes/gramas confirmados são calculados.
export const RECIPE_VOCABULARY = Object.freeze([
  ['bolonhesa', /\b(?:bolonh?es[ae]|bolognes[ae])\b/, 'Macarrão à bolonhesa', 'massa cozida, carne moída preparada, molho de tomate e extras, como óleo ou queijo'],
  ['sugo', /\b(?:ao sugo|a sugo|macarrao com molho de tomate)\b/, 'Macarrão ao molho de tomate', 'massa cozida, molho de tomate e extras'],
  ['alho-oleo', /\b(?:alho e oleo|alho oleo)\b/, 'Macarrão alho e óleo', 'massa cozida, alho e óleo efetivamente consumido'],
  ['carbonara', /\bcarbonara\b/, 'Carbonara', 'massa, ovos, queijo, bacon ou outro ingrediente usado, sem presumir uma receita padrão'],
  ['lasanha', /\blasanha\b/, 'Lasanha', 'massa, recheio, molho e queijo'],
  ['ravioli', /\b(?:ravioli|raviole)\b/, 'Ravióli', 'massa recheada e molho, ou o rótulo da preparação pronta'],
  ['risoto', /\brisoto\b/, 'Risoto', 'arroz preparado, caldo, recheios, manteiga, óleo e queijo, se usados'],
  ['estrogonofe', /\b(?:estrogonofe|strogonoff|strogonofe)\b/, 'Estrogonofe', 'carne ou frango preparado, molho e demais ingredientes; arroz e acompanhamentos entram à parte'],
  ['feijoada', /\bfeijoada\b/, 'Feijoada', 'feijão, caldo e carnes efetivamente consumidos; acompanhamentos à parte'],
  ['calabresa', /\bfeijao com calabresa\b/, 'Feijão com calabresa', 'feijão, caldo, calabresa e gordura adicionada; a referência de linguiça suína não equivale automaticamente à calabresa'],
  ['arroz-frango', /\b(?:arroz com frango|galinhada)\b/, 'Arroz com frango', 'arroz cozido, frango preparado, vegetais e gordura efetivamente consumidos'],
  ['arroz-legumes', /\barroz com (?:legumes|vegetais)|arroz a grega\b/, 'Arroz com legumes', 'arroz cozido, cada legume e gordura adicionada'],
  ['omelete', /\bomelete\b/, 'Omelete', 'ovos, recheio e gordura do preparo; não contar novamente gordura já incluída na referência de ovo frito'],
  ['pure', /\bpure\b/, 'Purê', 'batata ou outro vegetal, leite, manteiga ou demais adições'],
  ['panqueca', /\bpanqueca\b/, 'Panqueca', 'massa, recheio e cobertura, ou a preparação de referência explicitamente escolhida'],
  ['sanduiche', /\b(?:sanduiche|hamburguer|misto quente)\b/, 'Sanduíche', 'pão, recheios, queijo, molhos e extras'],
  ['salada', /\bsalada\b/, 'Salada', 'cada vegetal, molho, azeite, queijo ou outros ingredientes presentes'],
  ['sopa', /\b(?:sopa|canja|caldo de legumes)\b/, 'Sopa ou caldo', 'ingredientes e líquido da porção; não converter o volume em peso sem informação'],
  ['pizza', /\bpizza\b/, 'Pizza', 'massa, molho, queijo e recheios, ou rótulo/referência compatível'],
  ['farofa', /\bfarofa\b/, 'Farofa', 'farinha, gordura e complementos usados'],
  ['tapioca', /\btapioca\b/, 'Tapioca recheada', 'goma preparada e recheio'],
  ['bolo', /\bbolo\b/, 'Bolo', 'massa e cobertura; o peso total sozinho não revela a receita'],
  ['empanado', /\b(?:empanad[oa]|a milanesa)\b/, 'Preparação empanada', 'carne ou vegetal, empanamento e gordura retida, sem deduzir absorção de óleo'],
  ['refogado', /\b(?:refogad[oa]|na airfryer|na air fryer)\b/, 'Preparo com ingredientes e gordura variáveis', 'alimento preparado e óleo efetivamente consumido, se houver']
].map(([id,pattern,name,ingredients])=>Object.freeze({id,pattern,name,ingredients})));

export const recipeFor = text => RECIPE_VOCABULARY.find(recipe=>recipe.pattern.test(text));

// Referências compostas só podem ser selecionadas por texto com identificação
// explícita USDA. Mencionar uma receita caseira não autoriza usar um prato industrializado.
export function preparedReference(text) {
  if(!/\breferencia usda\b/.test(text)) return null;
  const label=text.replace(/^(?:comi|almocei|jantei|lanchei|ingeri)\s+/,'')
    .replace(/^\d+(?:[.,]\d+)?\s*(?:kg|quilogramas?|g|gramas?)\s*(?:de\s+)?/,'')
    .replace(/\s+(?:de\s+)?referencia usda[.!?]*$/,'').trim();
  const choices = [
    [/^molho de tomate enlatado sem sal(?: adicionado)?$/, ['169074']], [/^molho de tomate enlatado$/, ['170054','169074']], [/^molho marinara pronto$/, ['171192']],
    [/^omelete simples$/, ['172185']], [/^pure de batata com leite integral e manteiga$/, ['168555']], [/^pure de batata com leite integral$/, ['170493']],
    [/^panqueca de trigo integral preparada$/, ['175010']], [/^panqueca simples$/, ['175009']],
    [/^(?:espaguete|macarrao) com molho de carne congelado$/, ['172089']], [/^macarrao com molho de tomate sem carne enlatado$/, ['172100']],
    [/^lasanha de vegetais congelada e assada$/, ['172106']], [/^lasanha de queijo congelada e preparada$/, ['173333']], [/^lasanha com molho de carne congelada e preparada$/, ['172114']],
    [/^ravioli de carne enlatado$/, ['173329']], [/^ravioli de queijo enlatado$/, ['173328']],
    [/^pizza de queijo de massa fina congelada e preparada$/, ['170373']], [/^pizza de queijo de massa regular congelada e preparada$/, ['170317']],
    [/^tiras de frango empanadas congeladas e preparadas$/, ['173346']], [/^linguica suina preparada na frigideira$/, ['174578']], [/^linguica suina defumada$/, ['174584']],
    [/^ensopado de carne enlatado$/, ['173330']]
  ];
  return choices.find(([pattern])=>pattern.test(label))?.[1] || null;
}
