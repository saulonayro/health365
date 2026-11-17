import { NUTRITION_DATA, NUTRITION_SOURCE } from './nutrition-data.js';
// Snapshot CC0 verificável pelo importador, sem consulta ao vivo nem valores gerados pela IA.
const notes = entry => {
  if (entry.category === 'Molhos e preparações de referência') return 'Preparação específica da tabela USDA: não é a composição exata da sua receita ou marca. Confira ingredientes, preparo e gramas consumidos. A gordura e o molho descritos já estão incluídos: não os some de novo. Se não corresponder, descreva os ingredientes separadamente ou use o rótulo no registro manual.';
  if (entry.id === '173423') return 'A entrada já representa preparação frita com gordura. Não some óleo dessa fritura novamente. A quantidade real de óleo pode diferir; se não for comparável, use registro manual.';
  if (entry.id === '172187') return 'Ovo mexido de referência: já inclui a preparação da tabela. Não some a mesma gordura novamente. Leite, queijo e outros extras da sua receita precisam ser conferidos; se não corresponder, use registro manual.';
  if (entry.category === 'Leguminosas') return 'Peso dos grãos preparados, não secos nem de uma concha com caldo. Não representa feijoada ou feijão com carnes, óleo e temperos da sua receita.';
  if (entry.category === 'Leites e derivados') return 'Composição de referência USDA, não da sua marca. Confira o rótulo se houver diferenças. Informe gramas: não converto mL em gramas automaticamente.';
  if (entry.category === 'Açúcares e bebidas') return 'Informe gramas comestíveis, não mL ou tamanho de copo. Café, chá e suco sem adições; açúcar, mel e leite devem entrar separadamente quando adicionados.';
  if (entry.category === 'Peixes') return 'Peso da parte comestível, sem ossos. Enlatados usam peso escorrido. Tipo de peixe, preparo e óleo retido alteram o resultado; não some novamente o óleo já incluído na referência.';
  if (entry.category === 'Castanhas, sementes e gorduras') return 'Confira a preparação e quantidade efetivamente consumida. Óleo usado na panela não equivale necessariamente ao óleo ingerido. Não conte gordura já incluída em outra preparação.';
  if (entry.id === '172675') return 'Pão francês/viena da tabela americana, não equivalência exata ao pão francês brasileiro. Se não corresponder ao produto, use o rótulo e registro manual.';
  if (entry.category === 'Carnes, ovos e tofu') return 'Peso comestível e preparo específicos da referência. Carne com osso/pele, corte, gordura, empanado, molho ou ingredientes extras podem não corresponder. Não trate ingredientes omitidos como zero.';
  return `${entry.state === 'cru' ? 'Peso comestível cru' : entry.state === 'cozido' ? 'Peso preparado, não cru' : 'Produto pronto da referência'}. Confira casca, sementes e preparo. Molhos, óleo, coberturas e ingredientes extras não estão incluídos.`;
};
const food = entry => Object.freeze({...entry, note: notes(entry),
  // DEMO_KEY é acesso demonstrativo público documentado pelo USDA, não uma credencial do Health365.
  // O link abre somente dados públicos do alimento; não envia foto, descrição ou perfil.
  source:'USDA FoodData Central — SR Legacy', sourceUrl:`https://api.nal.usda.gov/fdc/v1/food/${entry.id}?api_key=DEMO_KEY&format=abridged`,checked:NUTRITION_SOURCE.checked});
export const NUTRITION_CATALOG = Object.freeze(NUTRITION_DATA.map(food));
export const NUTRITION_GROUPS = Object.freeze([...new Set(NUTRITION_CATALOG.map(entry=>entry.category))]);
const byId = new Map(NUTRITION_CATALOG.map(entry=>[entry.id,entry]));
export function estimateNutrition(items) {
  if (!Array.isArray(items) || !items.length || items.length>30) throw new Error('Informe de 1 a 30 alimentos.');
  const rows=items.map(item=>{
    const entry=byId.get(String(item?.foodId));
    if (!entry) throw new Error('Alimento sem referência revisada. Use registro manual.');
    if (item.grams==='' || item.grams===null || typeof item.grams==='boolean') throw new Error('Informe a quantidade comestível em gramas. Não deduzo o peso de colheres, folhas ou filés.');
    const grams=Number(item.grams);
    if(!Number.isFinite(grams) || grams<=0 || grams>10000 || Math.abs(grams*10-Math.round(grams*10))>1e-8) throw new Error('Informe de 0,1 a 10000 g, com até uma casa decimal.');
    return {entry,grams,...Object.fromEntries(['kcal','protein','carbs','fat'].map(k=>[k,entry[k]*grams/100]))};
  });
  const totals=Object.fromEntries(['kcal','protein','carbs','fat'].map(k=>[k,Math.round(rows.reduce((sum,row)=>sum+row[k],0)*10)/10]));
  if(totals.kcal>100000) throw new Error('Refeição fora do limite técnico de registro. Revise as porções.');
  return {rows,totals};
}
