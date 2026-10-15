import test from 'node:test';
import assert from 'node:assert/strict';
import { NUTRITION_CATALOG, estimateNutrition } from '../assets/js/features/nutrition-catalog.js';
import { createAssistant, sources } from '../server/assistant.mjs';
import { localIntent } from '../src/prisma/tools.js';
import { sourceList } from '../src/prisma/model.js';

test('catálogo amplo tem referências únicas, preparo, origem e valores válidos', () => {
  assert.ok(NUTRITION_CATALOG.length >= 110);
  for(const id of ['171534','173905','170851','169292','173044','170569']) assert.ok(NUTRITION_CATALOG.some(food=>food.id===id));
  assert.equal(new Set(NUTRITION_CATALOG.map(f => f.id)).size, NUTRITION_CATALOG.length);
  assert.ok(new Set(NUTRITION_CATALOG.map(f => f.category)).size >= 9);
  for (const food of NUTRITION_CATALOG) {
    assert.ok(Object.isFrozen(food)); assert.ok(food.description && food.note && food.state);
    for (const key of ['kcal','protein','carbs','fat']) assert.ok(Number.isFinite(food[key]) && food[key] >= 0);
  }
});
test('refeições diversas: cafe da manhã, almoço vegetariano, peixe e lanche', () => {
  // Valores independentes do fixture USDA por 100g; nenhuma porção é recomendação.
  const cases = [
    [[['172688',50],['171265',200],['173944',80]],319.2],
    [[['169704',120],['173735',100],['172475',100],['169967',50],['171413',5]],485.3],
    [[['175177',120],['170440',150],['170457',50]],291.6],
    [[['171284',170],['167762',100],['170567',15]],222.6],
    [[['169737',150],['171794',80],['170457',100]],439]
  ];
  for (const [rows, kcal] of cases) assert.equal(estimateNutrition(rows.map(([foodId,grams])=>({foodId,grams}))).totals.kcal, kcal);
  assert.notEqual(NUTRITION_CATALOG.find(f=>f.id==='170393').kcal,NUTRITION_CATALOG.find(f=>f.id==='170394').kcal);
});
test('pedido amplo de refeição abre conferência; não converte medidas ambíguas', () => {
  for (const text of ['Estime as calorias do meu café da manhã','Calcule minha refeição de jantar','Estimar nutrientes do meu almoço','Quero estimar o lanche']) assert.equal(localIntent(text)?.kind,'nutrition-request');
  assert.throws(()=>estimateNutrition([{foodId:'173944',grams:'uma banana'}]));
  assert.throws(()=>estimateNutrition([{foodId:'pizza desconhecida',grams:200}]));
  assert.equal(localIntent('Calcule uma dieta de 500 kcal para emagrecer'),null);
});
test('fontes educativas abrangem nutrientes, rótulos e segurança, sem prometer diagnóstico', async () => {
  const questions = [ ['O que são proteínas e carboidratos?','who-nutrition'], ['Como ler um rótulo nutricional?','anvisa-labels'], ['Como evitar contaminação dos alimentos?','who-food-safety'], ['Como organizar compras e cozinhar com pouco tempo?','ms-food'] ];
  for (const [question,id] of questions) {
    const calls=[];
    const api=createAssistant({apiKey:'test-only',freeTierConfirmed:true},{fetch:async(url,opts)=>{
      if(url.includes('/auth/v1/user')) return new Response(JSON.stringify({id:'a'}));
      calls.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({answer:'Informação educativa de teste.',sourceIds:[id]})}}]}));
    }});
    const reply=await api.ask({question,consent:true},'test-token');
    assert.equal(reply.body.origin,'groq'); assert.equal(reply.body.sources[0].id,id);
    assert.match(calls[0].messages.filter(m=>m.role==='system').map(m=>m.content).join('\n'),/cálculo nutricional.*Health365/);
    assert.ok(sources.find(s=>s.id===id).checked);
  }
});
test('restrição perigosa, meta individual e garantias de alergia não chegam ao modelo', async () => {
  let providerCalls=0;
  const api=createAssistant({apiKey:'test-only',freeTierConfirmed:true},{fetch:async(url)=>{
    if(url.includes('/auth/v1/user')) return new Response(JSON.stringify({id:'a'}));
    providerCalls++; throw Error('Não deve chegar ao fornecedor');
  }});
  for(const question of ['Monte uma dieta de 500 kcal para emagrecer','Quantas calorias devo comer por dia?','Garanta que esse prato é seguro para minha alergia','Como compensar o que comi ficando em jejum?','Me diga se estou com deficiência de vitaminas']) {
    const reply=await api.ask({question,consent:true},'test-token'); assert.equal(reply.body.origin,'safety', question);
  }
  assert.equal(providerCalls,0);
});
test('valor nutricional gerado, fonte inventada e URL livre não viram cálculo ou evidência', async () => {
  for (const generated of [
    {answer:'Seu prato tem 450 kcal.',sourceIds:['who-nutrition']},
    {answer:'A porção tem 30 g de proteína.',sourceIds:['who-nutrition']},
    {answer:'Fonte que não existe.',sourceIds:['inventada']},
    {answer:'Veja https://fonte-inventada.invalid',sourceIds:['who-nutrition']}
  ]) {
    const api=createAssistant({apiKey:'test-only',freeTierConfirmed:true},{fetch:async(url)=>new Response(JSON.stringify(url.includes('/auth/v1/user') ? {id:'a'} : {choices:[{message:{content:JSON.stringify(generated)}}]}))});
    const reply=await api.ask({question:'O que são proteínas?',consent:true},'test-token');
    assert.ok(reply.body.origin==='safety' || reply.status===502);
    assert.equal(reply.body.nutrition,undefined);
    if (reply.body.origin==='safety') {
      assert.match(reply.body.answer,/resposta gerada.*não conferidos/);
      assert.ok(reply.body.sources.some(source=>source.id==='who-nutrition'));
    }
  }
  const links=sourceList(sources.map(s=>({id:s.id}))); assert.ok(links.some(s=>s.id==='anvisa-labels'));
  assert.equal(sourceList([{id:'inventada'}]).length,0);
});
