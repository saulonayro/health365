import test from 'node:test';
import assert from 'node:assert/strict';
import { NUTRITION_CATALOG,estimateNutrition } from '../assets/js/features/nutrition-catalog.js';
import { validateMeal,mealTotal,createMealRepository } from '../assets/js/features/calorie-meals.js';
import { localIntent,guideReply } from '../src/prisma/tools.js';
import { stageNutritionDraft,readNutritionDraft,NUTRITION_CHAT_PROMPT,readNutritionChatPrompt } from '../assets/js/features/nutrition-chat.js';
test('USDA: soma sem arredondamento intermediário e preparo identificado',()=>{
  const r=estimateNutrition([{foodId:168878,grams:100},{foodId:171477,grams:100},{foodId:173423,grams:46},{foodId:169249,grams:20}]);
  assert.equal(r.totals.kcal,388.2); assert.equal(r.rows[2].kcal,90.16);
  assert.equal(r.totals.protein,40.2); assert.equal(r.rows[0].entry.checked,'2026-10-11');
  assert.match(r.rows[2].entry.note,/Não some óleo/);
  NUTRITION_CATALOG.forEach(f=>assert.match(f.sourceUrl,/^https:\/\/api.nal.usda.gov\/fdc\/v1\/food\/\d+\?api_key=DEMO_KEY&format=abridged$/));
});
test('porção ambígua, fonte ausente, zero, preparo não selecionado e limites não inventam números',()=>{
  for(const grams of ['',null,undefined,true,0,-1,'duas colheres',Infinity,10001,1.001]) assert.throws(()=>estimateNutrition([{foodId:168878,grams}]));
  assert.throws(()=>estimateNutrition([{foodId:'arroz cru',grams:100}])); assert.throws(()=>estimateNutrition([]));
  assert.equal(estimateNutrition([{foodId:168878,grams:.1}]).totals.kcal,.1);
});
test('calorias: ausência é diferente de zero; data real e precisão',()=>{
  assert.equal(mealTotal([]),null); assert.equal(mealTotal([{calorias:0,removida:false}]),0);
  assert.equal(mealTotal([{calorias:20,removida:true}]),null);
  const sample={data:'2026-10-11',calorias:0,origem:'manual'};
  assert.equal(validateMeal(sample,'2026-10-11').calorias,0);
  for(const change of [{calorias:''},{calorias:null},{calorias:1.01},{calorias:-1},{data:'2026-02-30'},{data:'2026-10-12'},{origem:'foto'}]) assert.throws(()=>validateMeal({...sample,...change},'2026-10-11'));
});
test('repositório impede escrita quando a conta muda',async()=>{
  let calls=0;
  const repo=createMealRepository({client:{rpc(){calls++;}},owner:'a',currentUser:async()=>({id:'b'}),request:fn=>fn(),today:()=> '2026-10-11'});
  await assert.rejects(()=>repo.save({id:'10000000-0000-4000-8000-000000000001',operationId:'20000000-0000-4000-8000-000000000002',data:'2026-10-11',calorias:1,origem:'manual'}),e=>e.code==='SESSION'); assert.equal(calls,0);
});
test('Prisma direciona estimativa para cálculo revisável; não desvia pedidos clínicos',()=>{
  assert.deepEqual(localIntent('Prisma, ajude-me a estimar meu prato: duas colheres de arroz e um filé de frango.'),{kind:'nutrition-request'});
  const reply=guideReply('nutrition');assert.equal(reply.origin,'local');assert.deepEqual(reply.actions,['nutrition']);assert.match(reply.answer,/sem enviar o prato à Groq/);
  assert.equal(localIntent('Calcular calorias para uma dieta de diabetes'),null);
  assert.equal(localIntent('Estime meu prato e diagnostique minha doença'),null);
});
test('rascunho nutricional local exige conta/token/validade; não concede permissão nem inclui dados na URL',()=>{
  const map=new Map(),store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const href=stageNutritionDraft(store,'a',[{foodId:'168878',grams:100}],1000),token=new URL(href,'https://health.test').searchParams.get('rascunho');
  assert.doesNotMatch(href,/calorias|grams|168878|owner/);
  assert.equal(readNutritionDraft(store,'b',token,1001),null);assert.equal(map.size,1);
  assert.equal(readNutritionDraft(store,'a',token,1001).totals.kcal,130);assert.equal(map.size,0);
  assert.equal(readNutritionDraft(store,'a',token,1001),null);
  const expired=new URL(stageNutritionDraft(store,'a',[{foodId:'168878',grams:100}],1000),'https://health.test').searchParams.get('rascunho');
  assert.equal(readNutritionDraft(store,'a',expired,901001),null);assert.equal(map.size,0);
  assert.equal(readNutritionChatPrompt('?pedido=alimentacao'),NUTRITION_CHAT_PROMPT);
  assert.equal(readNutritionChatPrompt('?pedido=outro'), '');
  assert.throws(()=>stageNutritionDraft(store,'a',[{foodId:'168878',grams:'2 colheres'}]));
  assert.throws(()=>stageNutritionDraft({setItem(){throw Error();}},'a',[{foodId:'168878',grams:100}]));
});
