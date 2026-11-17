import { NUTRITION_CATALOG, estimateNutrition } from '../../assets/js/features/nutrition-catalog.js';
import { recipeFor, preparedReference } from './recipe-vocabulary.js';

// Interpretador conservador do produto. Não executa instruções do texto, não chama
// um modelo e nunca calcula valores ausentes. A lista é um vocabulário, não evidência nutricional.
export const normalizeFood = value => String(value).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[-–](?!\d)/g,' ').trim();
export function nutritionEligible(text) {
  return !/suicid|me matar|autoagress|\bdor\b|falta de ar|nao consigo respirar|overdose|remedio|medicamento|diagnostic|tratamento|sintoma|lesao|lesoes|gestan|gravid|cirurg|doenca|diabetes|hipertens|dieta|emagrec|deficit|suplement|anorex|bulimi|restri|alergen|alergia|jejum|compensar|vomit|calorias (?:por|ao) dia|devo (?:comer|consumir|ingerir)/.test(normalizeFood(text));
}
const families = [
  [/\barroz\b/, /arroz/], [/\b(?:frango|file de frango)\b/,/frango/], [/\bovos?\b/,/^ovo/],
  [/\bfeij(?:ao|oes)\b/,/^feijao/], [/\bquinoa\b/,/^quinoa/], [/\b(?:macarrao|espaguete|spaghetti|penne|fusilli)\b/,/^(?:macarrao|espaguete)/],
  [/\bbatata doce\b/,/^batata doce/], [/\bbatata\b/,/^batata /],
  [/\bgrao de bico\b/,/^grao de bico/], [/\blentilha\b/,/^lentilha/], [/\bervilha\b/,/^ervilha/],
  [/\bfarelo de aveia\b/,/^farelo de aveia/], [/\baveia\b/,/^aveia/],
  [/\b(?:mucarela|mussarela|mozzarella)\b/,/^mucarela/], [/\bparmesao\b/,/parmesao/],
  [/\bricota\b/,/^ricota/], [/\bcottage\b/,/cottage/], [/\bcheddar\b/,/cheddar/],
  [/\bcastanha (?:do )?para\b/,/^castanha do para/], [/\bcastanha (?:de )?caju\b/,/^castanha de caju/],
  [/\bpasta de amendoim\b/,/^pasta de amendoim/], [/\bamendoim\b/,/^amendoim/],
  [/\bamendoas?\b/,/^amendoa/], [/\bchia\b/,/chia/], [/\blinhaca\b/,/linhaca/], [/\b(?:noz|nozes)\b/,/^noz/],
  [/\bsemente de girassol\b/,/semente de girassol/], [/\bsemente de abobora\b/,/semente de abobora/],
  [/\bcevada\b/,/^cevada/], [/\btrigo sarraceno\b/,/^trigo sarraceno/], [/\bcuscuz\b/,/^cuscuz/],
  [/\bacucar\b/,/^acucar/], [/\bmel\b/,/^mel/], [/\bfile suino\b/,/^file suino/],
  [/\bazeite\b/,/^azeite/], [/\boleo de soja\b/,/^oleo de soja/], [/\bmanteiga\b/,/^manteiga/],
  [/\bleite\b/,/^leite/], [/\biogurte\b/,/^iogurte/], [/\bpao\b/,/^pao/],
  [/\bcarne (?:bovina )?moida\b/,/^carne bovina moida/], [/\btofu\b/,/^tofu/],
  [/\bsalmao\b/,/^salmao/], [/\btilapia\b/,/^tilapia/], [/\batum\b/,/^atum/], [/\bsardinha\b/,/^sardinha/],
  [/\bcamarao\b/,/^camarao/], [/\b(?:cafe|cha preto|suco de laranja)\b/,/^(?:cafe|cha preto|suco de laranja)/]
];
// As demais entradas têm nomes de ingredientes distintos; não há equivalência entre marcas ou receitas.
for (const entry of NUTRITION_CATALOG) {
  const name = normalizeFood(entry.nome).split(',')[0].replace(/\b(?:cru[ao]?|cozid[ao]|assad[ao])\b.*$/,'').trim();
  if (['Frutas','Verduras, legumes e tubérculos'].includes(entry.category) && name && !families.some(([,match])=>match.test(name))) {
    const word = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`);
    families.push([word,word]);
  }
}
const byId = new Map(NUTRITION_CATALOG.map(f=>[f.id,f]));
const fmt = value => new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(value);
const correction = /^(?:na verdade|corrij[ae]|corrige|corrigir|troqu[ea]|mude|altere|foram|era|eram|sao|adicione|adiciona|inclua|faltou|retire|remova|tire)\b/;
const add = /^(?:adicione|adiciona|inclua|faltou)\b/;
const start = /\b(?:comi|almocei|alm[oçc]ei|jantei|lanchei|tomei no cafe|meu prato|minha refeicao|meu almoco|meu jantar|estimar|estime|estima|calcular|calcule|calcula|calorias|ingeri)\b/;
export function foodDirective(raw) {
  const text=normalizeFood(raw).replace(/^prisma[,!\s]*/,'').replace(/[.!?]+$/,'').trim();
  if(/^(?:cancelar|cancele|descartar|descarte) (?:a |esta )?refeicao$/.test(text)) return 'cancel';
  if(/^(?:nova|outra) refeicao$/.test(text)) return 'new';
  if(/^(?:quero |usar |abrir |quero usar |quero abrir )?(?:o )?formulario (?:de alimentacao|de alimentos|da estimativa|nutricional)$/.test(text)) return 'form';
  if(/^(?:quero )?(?:registrar|registre|salvar|salve) (?:a |esta |essa )?(?:refeicao|estimativa|alteracao)$/.test(text)) return 'prepare';
  if(/^confirm(?:ar|o|e) (?:o |a )?(?:registro|alteracao)$/.test(text)) return 'confirm';
  if(/^repetir confirmacao$/.test(text)) return 'retry';
  return null;
}
const gramsPattern = /(-?\d+(?:[.,]\d+)?)\s*(kg|quilogramas?|g|gramas?)\b/;
function quantity(text) {
  if (/\b(?:ml|mililitros?|litros?)\b/.test(text)) return null;
  const matches=[...text.matchAll(new RegExp(gramsPattern,'g'))];
  if(matches.length!==1) return null;
  const match=matches[0];
  // Em pt-BR, 1.000 g pode significar mil, não um. Peça esclarecimento em vez de adivinhar.
  if(!match[2].startsWith('k')&&/[.,]\d{2,}/.test(match[1])) return null;
  let grams=Number(match[1].replace(',','.'))*(match[2].startsWith('k')?1000:1);
  if(/\bcada\b/.test(text)) {
    const counts={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6};
    const count=text.match(/\b(\d+|um|uma|dois|duas|tres|quatro|cinco|seis)\s+(?:ovos?|files?|bananas?|unidades?)\b/);
    if(!count) return null;
    grams*=counts[count[1]] || Number(count[1]);
  }
  return Number.isFinite(grams)&&grams>0&&grams<=10000&&Math.abs(grams*10-Math.round(grams*10))<1e-8 ? grams : null;
}
function identify(label) {
  const text=normalizeFood(label);
  const prepared=preparedReference(text);
  if(prepared) return {candidates:prepared,foodId:prepared.length===1?prepared[0]:null};
  const recipe=recipeFor(text);
  if(recipe) return {candidates:[],foodId:null,recipeId:recipe.id};
  const family=families.find(([pattern])=>pattern.test(text));
  if(!family) return {candidates:[],foodId:null};
  let candidates=NUTRITION_CATALOG.filter(f=>family[1].test(normalizeFood(f.nome)));
  if(/\bcuscuz\b/.test(text)&&!/\btrigo\b/.test(text)) return {candidates:[],foodId:null};
  // Receitas compostas e modificadores não podem ser descartados para obter um total aparentemente completo.
  if(/\bcom\b/.test(text)&&!/com (?:casca|pele|sal)\b/.test(text)) return {candidates:[],foodId:null};
  if(/empanad|calabresa|molho|rechead|fritad|airfryer|refogad|integral.*acucar|pizza|hamburguer|feijoada|lasanha|farofa|tapioca|\bbolo\b|sorvete|chocolate|bacon|salsicha/.test(text)) return {candidates:[],foodId:null};
  const descriptors=[[/\bbranco\b/,/branco/],[/\bintegral\b/,/integral/],[/\bpreto\b/,/preto/],[/\bpinto\b/,/pinto/],[/\bcarioca\b/,/carioca/],
    [/\bgrelhad[oa]\b/,/grelhad/],[/\bassad[oa]\b/,/assad/],[/\bfrit[oa]\b/,/frit/],[/\bmexid[oa]\b/,/mexid/],[/\bpoche\b/,/poche/],
    [/\bcru[ao]?s?\b/,/\bcru/],[/\bcozid[oa]s?\b/,/cozid/],[/\bsem pele\b/,/sem pele/],[/\bcom pele\b/,/com pele/],[/\bcoxa\b/,/coxa/],[/\bpeito\b/,/peito/],
    [/\benlatad[oa]\b/,/enlatad/],[/\bdesnatad[oa]\b/,/desnatad/],[/\bem agua\b/,/em agua/],[/\bem oleo\b/,/em oleo/],[/\bselvagem\b/,/selvagem/],[/\bcriacao\b/,/criacao/]];
  for(const [requested,allowed] of descriptors) if(requested.test(text)) candidates=candidates.filter(f=>allowed.test(normalizeFood(f.nome)));
  return {candidates:candidates.map(f=>f.id),foodId:candidates.length===1?candidates[0].id:null};
}
function item(label, old) {
  const identity=identify(label), grams=quantity(normalizeFood(label));
  const explicitWeight=/\d/.test(label)&&/\b(?:kg|g|gramas?|ml|mililitros?|litros?)\b/.test(label);
  const explicitCount=/\b(?:\d+|um|uma|dois|duas|tres|quatro)\s+(?:ovos?|files?|bananas?|unidades?|colheres?)\b/.test(normalizeFood(label));
  return {label:label.trim().slice(0,200),...identity,grams:explicitWeight||explicitCount?grams:grams??old?.grams??null};
}
function segments(raw) {
  return raw.replace(/(\d),(\d)/g,'$1§$2').split(/[,;\n]+|\s+e\s+/).map(s=>s.replace(/§/g,',').trim()).filter(Boolean);
}
function explain(draft) {
  const incomplete=draft.items.findIndex(row=>!row.foodId||row.grams===null);
  if(incomplete>=0) {
    const row=draft.items[incomplete], options=row.candidates.map((id,i)=>`${i+1}. ${byId.get(id).nome}`).join('\n');
    if(row.recipeId) {
      const recipe=recipeFor(normalizeFood(row.label));
      return {draft:{...draft,questionIndex:incomplete},complete:false,
        answer:`Reconheci **${recipe.name}** como uma preparação válida. A receita varia: o peso total${row.grams!==null?` de ${fmt(row.grams)} g`:''} não revela quanto há de cada ingrediente.\n\nDescreva os ingredientes e os gramas de cada um **na porção que você comeu**, não na panela inteira. Confira ${recipe.ingredients}. Não vou presumir ingredientes, proporções nem absorção de óleo. Por exemplo: “100 g de macarrão cozido sem molho e 60 g de carne moída preparada”, acrescentando também molho e extras usados.\n\nConservei os ${draft.items.length} itens. Ainda não calculei um total e **nada foi salvo**. Se não souber a composição, pode usar as kcal do rótulo ou o registro manual; não substituirei seu prato por uma receita congelada.`};
    }
    const question=!row.candidates.length ? `Não tenho uma correspondência segura para **${row.label}**. Descreva o ingrediente e o preparo separadamente, com os gramas da porção consumida. Não substituirei uma receita por um ingrediente simples.` : !row.foodId ? `Qual preparo corresponde a **${row.label}**? Responda com o nome ou com “opção” e o número.\n\n${options}` : `Quanto pesava a parte comestível de **${byId.get(row.foodId).nome}**, em gramas? Pode ser sua aproximação; não deduzo o peso de filés, ovos ou colheres. Responda, por exemplo, “50 g”.`;
    return {draft:{...draft,questionIndex:incomplete},complete:false,answer:`${question}\n\nConservei os ${draft.items.length} itens da refeição. Ainda não há um total completo e **nada foi salvo**. Para trocar, adicionar ou retirar algo, basta escrever. Para abandonar este rascunho, escreva “cancelar refeição”.`};
  }
  const nutrition=draft.items.map(row=>({foodId:row.foodId,grams:row.grams}));
  let estimate;
  try {estimate=estimateNutrition(nutrition);} catch {
    return {draft:{...draft,questionIndex:null},complete:false,answer:'As quantidades ultrapassam o limite técnico do registro. Confira os gramas e corrija os alimentos por mensagem ou use o formulário. Não calculei um total e nada foi salvo.'};
  }
  return {draft:{...draft,questionIndex:null},nutrition,complete:true,total:estimate.totals.kcal,
    answer:`Sua refeição tem **aproximadamente ${fmt(estimate.totals.kcal)} kcal**, com as referências e porções abaixo. Confira preparo, gramas, óleo e extras: não é uma medição exata.\n\n**Nada foi salvo nesta etapa.** Corrija por mensagem ou escreva **“${draft.saved?'salvar alteração':'registrar refeição'}”**. Vou conferir a data e pedir sua confirmação; só calorias entram no registro.\n\nSou uma IA. Para dietas e necessidades individuais, procure nutricionista ou médico.`};
}
export function foodConversation(raw, previous=null) {
  if(previous?.items.length===0) previous=null;
  const normalized=normalizeFood(raw).replace(/^prisma[,!\s]*/, '');
  if(!normalized||raw.length>800||!nutritionEligible(raw)) return null;
  if(/^(?:como|onde|o aplicativo|o app|o health365|a prisma)\b/.test(normalized)) return null;
  if(!previous&&!start.test(normalized)) return null;
  const shortPreparation=previous?.questionIndex!=null&&/^(?:branco|integral|preto|grelhado|assado|cozido|frito|mexido|cru|cozida|crua|grelhada|assada|frita)(?:\s+(?:branco|integral|preto|cozido|cozida|sem pele))*[.!]?$/.test(normalized);
  if(previous&&!start.test(normalized)&&!correction.test(normalized)&&!gramsPattern.test(normalized)&&!identify(normalized).candidates.length&&!/^opcao \d+$/.test(normalized)&&!shortPreparation) return null;
  if(!previous&&!gramsPattern.test(normalized)&&!families.some(([pattern])=>pattern.test(normalized))&&!recipeFor(normalized)) return {draft:{items:[],questionIndex:null},complete:false,answer:'Conte o que você comeu e as porções, por exemplo: “Almocei 100 g de arroz branco cozido e 120 g de frango grelhado”. Vou perguntar o que faltar; não precisa abrir formulário. Para a alternativa visual, escreva “abrir formulário de alimentação”. Nada foi salvo.'};
  const cleaned=normalized.replace(/\b(?:quantas|quantos|quanto)\b.*$/,'').replace(/\b(?:me ajuda|ajude me|quero saber)\b.*$/,'')
    .replace(/^(?:hoje\s+)?(?:eu\s+)?(?:comi|almocei|jantei|lanchei|ingeri)\s*/,'').replace(/[.!?]+$/,'').trim();
  let rows=previous?.items.map(row=>({...row,candidates:[...row.candidates]}))||[];
  if(previous&&/^(?:retire|remova|tire)\b/.test(normalized)) {
    const target=rows.filter(row=>sameFamily(row,normalized));
    if(target.length!==1||rows.length===1) return {draft:previous,complete:false,answer:'Qual item você quer retirar? Identifique um único alimento; para descartar tudo, escreva “cancelar refeição”. Nada foi alterado.'};
    rows=rows.filter(row=>row!==target[0]);
  } else if(previous&&/^troqu[ea]\b.+\bpor\b/.test(normalized)) {
    const [before,after]=normalized.split(/\bpor\b/),target=rows.filter(row=>sameFamily(row,before));
    if(target.length!==1) return {draft:previous,complete:false,answer:'Indique um único alimento para trocar e a nova porção/preparo. Nada foi alterado.'};
    rows[rows.indexOf(target[0])]=item(after);
  } else if(previous&&previous.questionIndex!==null&&!correction.test(normalized)&&segments(cleaned).length>1) {
    rows.splice(previous.questionIndex,1,...segments(cleaned).map(part=>item(part)));
  } else if(previous&&previous.questionIndex!==null&&!correction.test(normalized)&&segments(cleaned).length===1) {
    const old=rows[previous.questionIndex], choice=normalized.match(/^opcao (\d+)$/);
    if(choice) {
      const id=old.candidates[Number(choice[1])-1];
      if(!id) return {draft:previous,complete:false,answer:'Essa opção não está na lista. Confira o número ou escreva o preparo. Nada foi salvo.'};
      rows[previous.questionIndex]={...old,foodId:id,candidates:[id]};
    } else {
      if(quantity(cleaned)!==null&&/^-?\d+(?:[.,]\d+)?\s*(?:kg|quilogramas?|g|gramas?)$/.test(cleaned)) {
        rows[previous.questionIndex]={...old,grams:quantity(cleaned)};
        return explain({...previous,items:rows});
      }
      const answer=shortPreparation?`${old.label} ${cleaned}`:cleaned;
      const found=identify(answer);
      if(found.candidates.length||!old.candidates.length) rows[previous.questionIndex]=item(answer,old);
      else if(quantity(cleaned)!==null&&/^-?\d+(?:[.,]\d+)?\s*(?:kg|quilogramas?|g|gramas?)$/.test(cleaned)) rows[previous.questionIndex]={...old,grams:quantity(cleaned)};
      else return {draft:previous,complete:false,answer:'Não consegui relacionar essa resposta ao alimento pendente. Informe o nome/preparo e os gramas ou escolha uma opção da lista. Nada foi salvo.'};
    }
  } else {
    const parts=segments(cleaned.replace(/^(?:na verdade(?: foram| eram| era)?|corrij[ae]|corrige|corrigir|adicione|adiciona|inclua|faltou)\s*/,''));
    if(!parts.length) return {draft:previous||{items:[]},complete:false,answer:'Conte o que você comeu e as porções, por exemplo: “Almocei 100 g de arroz branco cozido e 120 g de frango grelhado”. Vou perguntar o que faltar; não precisa abrir formulário.'};
    if(!previous) rows=parts.map(part=>item(part));
    else if(add.test(normalized)) rows.push(...parts.map(part=>item(part)));
    else if(correction.test(normalized)) {
      for(const part of parts) {
        const matches=rows.filter(row=>sameFamily(row,part));
        if(matches.length!==1) return {draft:previous,complete:false,answer:'Não consegui identificar um único item para corrigir. Diga o nome e a nova porção/preparo; para outro ingrediente, use “adicione”. Nada foi alterado.'};
        rows[rows.indexOf(matches[0])]=item(part,matches[0]);
      }
    } else return {draft:previous,complete:false,answer:'Você quer corrigir esta refeição ou começar outra? Para corrigir, diga “na verdade…” com o alimento e a porção. Para outro registro, escreva “nova refeição”. Nada foi alterado.'};
  }
  if(!rows.length||rows.length>30) return {draft:previous||{items:[]},complete:false,answer:'Posso conferir de 1 a 30 alimentos por refeição. Divida o pedido ou cancele o rascunho; nada foi salvo.'};
  return explain({...previous,items:rows});
}
function sameFamily(row,text) {
  const recipe=recipeFor(text);
  if(recipe&&row.recipeId===recipe.id) return true;
  const family=families.find(([pattern])=>pattern.test(text));
  return family&&family[0].test(normalizeFood(row.label));
}
