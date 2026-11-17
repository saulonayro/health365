import test from 'node:test';
import assert from 'node:assert/strict';
import {createAssistant} from './assistant-fixture.mjs';
import {conversationHint} from '../server/conversation-scope.mjs';
import {foodConversation} from '../src/prisma/food-conversation.js';
import {RECIPE_VOCABULARY,preparedReference} from '../src/prisma/recipe-vocabulary.js';
import {NUTRITION_CATALOG} from '../assets/js/features/nutrition-catalog.js';

test('filmes, séries, música e hobbies chegam ao modo casual sem fontes clínicas inventadas',async()=>{
  for(const question of ['Me indica um filme de aventura sem spoilers?','Vamos falar de séries de mistério?','Curto música brasileira, sugere uma banda?','Quero começar fotografia como hobby']) {
    const calls=[];
    const api=createAssistant({apiKey:'fixture-only',freeTierConfirmed:true},{fetch:async(url,options)=>{
      if(url.includes('/auth/v1/user'))return Response.json({id:'fixture-user'});
      calls.push(JSON.parse(options.body));return Response.json({choices:[{message:{content:JSON.stringify({answer:'Podemos explorar estilos e ideias sem spoilers.',sourceIds:[]})}}]});
    }});
    const reply=await api.ask({question,consent:true},'fixture-token');
    assert.equal(reply.body.mode,'conversation',question);assert.equal(reply.body.origin,'groq');assert.deepEqual(reply.body.sources,[]);
    assert.equal(calls[0].max_completion_tokens,850);
    assert.match(calls[0].messages[0].content,/Não redirecione|não redirecione/);
    assert.match(calls[0].messages[0].content,/Sem spoilers/);
    assert.match(calls[0].messages[0].content,/este chat não pesquisa a web/);
  }
  assert.equal(conversationHint('vamos conversar sobre filmes'),'culture');
});

test('bolonhesa é reconhecida sem transformar o peso do prato em proporções inventadas',()=>{
  let result=foodConversation('Comi 250g de macarrão com molho bolonhesa');
  assert.equal(result.complete,false);assert.equal(result.draft.items[0].recipeId,'bolonhesa');assert.match(result.answer,/preparação válida/);
  assert.equal(result.nutrition,undefined);assert.match(result.answer,/250 g/);
  result=foodConversation('300g',result.draft);assert.equal(result.draft.items[0].recipeId,'bolonhesa');assert.equal(result.complete,false);
  result=foodConversation('100g de macarrão cozido sem molho e 60g de carne bovina moída dourada na frigideira e 40g de tomate cru',result.draft);
  // Massa/variedade ainda precisa ser conferida se houver mais de uma referência.
  assert.equal(result.draft.items.length,3);assert.equal(result.draft.items[0].grams,100);assert.equal(result.draft.items[1].grams,60);
});

test('vocabulário culinário amplo pede composição, sem rejeitar receitas ou calcular total parcial',()=>{
  assert.ok(RECIPE_VOCABULARY.length>=20);assert.ok(NUTRITION_CATALOG.length>=135);
  for(const name of ['lasanha','feijoada','estrogonofe','risoto','omelete','panqueca','farofa','tapioca','sopa','salada','pizza','macarrão à bolonhesa']) {
    const r=foodConversation('Comi '+name);assert.equal(r.complete,false,name);assert.ok(r.draft.items[0].recipeId,name);assert.equal(r.nutrition,undefined,name);
  }
  for(const entry of NUTRITION_CATALOG.filter(e=>e.category==='Molhos e preparações de referência'))assert.match(entry.note,/não é a composição exata/);
});

test('referência composta exige identificação explícita e não aceita extras ou troca silenciosa',()=>{
  assert.equal(preparedReference('200g de espaguete com molho de carne'),null);
  assert.deepEqual(preparedReference('200g de espaguete com molho de carne congelado referencia usda'),['172089']);
  assert.equal(preparedReference('200g de omelete simples com queijo referencia usda'),null);
  assert.equal(preparedReference('200g de pizza de queijo de massa fina congelada e preparada com bacon referencia usda'),null);
  assert.equal(foodConversation('Comi 200g de omelete simples referencia usda').complete,true);
  assert.equal(foodConversation('Comi 200g de omelete simples com queijo referencia usda').complete,false);
});
