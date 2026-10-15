import test from 'node:test';
import assert from 'node:assert/strict';
import { foodConversation, nutritionEligible } from '../src/prisma/food-conversation.js';

test('texto casual calcula somente referências e pesos explícitos', () => {
  const result = foodConversation('Prisma, almoçei 100g de arroz branco cozido, 120g de peito de frango grelhado e 50g de ovo cozido. Quantas calorias ingeri?');
  assert.equal(result.draft.items.length, 3);
  assert.equal(result.complete, true);
  assert.deepEqual(result.nutrition.map(i => i.grams), [100,120,50]);
  assert.equal(result.nutrition[1].foodId, '171534');
  assert.equal(result.total, 388.7); // 130 + 151 kcal/100g ×120g +155 kcal/100g ×50g
});

test('exemplo do usuário conserva todos os alimentos e esclarece sem inferir unidades ou receita', () => {
  let result = foodConversation('Prisma almocei 100g de arroz, um filé de frango, 1 ovo cozido e 100g de feijão com calabresa, quantas calorias eu ingeri?');
  assert.equal(result.draft.items.length,4); assert.equal(result.complete,false);
  assert.match(result.answer,/arroz/i);
  result = foodConversation('arroz branco cozido',result.draft);
  assert.equal(result.draft.items[0].grams,100);
  result = foodConversation('120g de peito de frango grelhado',result.draft);
  assert.equal(result.draft.items[1].foodId,'171534');
  result = foodConversation('50g',result.draft);
  assert.equal(result.draft.items[2].grams,50);
  assert.equal(result.complete,false);assert.match(result.answer,/calabresa/i);
  assert.equal(result.nutrition,undefined);
});

test('correção substitui o item, adição e remoção são explícitas e totais não acumulam', () => {
  const first=foodConversation('Comi 100g de arroz branco cozido e 50g de ovo cozido');
  const second=foodConversation('Na verdade foram 2 ovos cozidos de 50g cada',first.draft);
  assert.equal(second.complete,true);assert.equal(second.draft.items.length,2);assert.equal(second.total,285);
  const third=foodConversation('Adicione 10g de azeite',second.draft);
  assert.equal(third.draft.items.length,3);assert.equal(third.total,373.4);
  const fourth=foodConversation('Retire o azeite',third.draft);
  assert.equal(fourth.total,285);
  const fifth=foodConversation('Troque o arroz por 100g de quinoa cozida',fourth.draft);
  assert.equal(fifth.total,275);assert.equal(fifth.draft.items.length,2);
});

test('decimal com vírgula, kg e ingredientes desconhecidos não desaparecem',()=>{
  assert.equal(foodConversation('Comi 0,1kg de arroz branco cozido e 10,5g de azeite').total,222.8);
  for(const text of ['Comi 100g de arroz branco cozido e molho secreto','Comi 100g de feijão com calabresa','Comi 100g de arroz cru','Comi 100mL de leite integral','Comi -100g de arroz branco cozido','Comi 100g de arroz branco cozido com manteiga','Comi 100g de arroz branco cozido mais pizza']) {
    const result=foodConversation(text);assert.equal(result.complete,false,text);assert.equal(result.nutrition,undefined,text);
  }
});

test('perguntas clínicas, receita restritiva e mensagens normais não viram ação local',()=>{
  for(const text of ['Calcule uma dieta para diabetes','Tenho dor após comer 100g de arroz','Comi arroz e quero compensar com jejum','Quantas calorias devo comer por dia?']) assert.equal(nutritionEligible(text),false);
  assert.equal(foodConversation('Oi, tudo bem?'),null);
  assert.equal(foodConversation('Gosto de arroz'),null);
  assert.equal(foodConversation('confirmar registro'),null);
});

test('preparo curto esclarece e trocar quantidade por unidades volta a pedir peso',()=>{
  const invitation=foodConversation('Estimar meu prato');
  assert.equal(foodConversation('Comi 100g de arroz branco cozido',invitation.draft).complete,true);
  let r=foodConversation('Comi 100g de arroz');
  r=foodConversation('branco cozido',r.draft);assert.equal(r.complete,true);assert.equal(r.total,130);
  r=foodConversation('Comi 50g de ovo cozido');
  r=foodConversation('Na verdade foram dois ovos cozidos',r.draft);assert.equal(r.complete,false);assert.equal(r.draft.items[0].grams,null);
  const unknown=foodConversation('150g de pizza',r.draft);assert.equal(unknown.complete,false);assert.equal(unknown.nutrition,undefined);
  assert.equal(foodConversation('Comi 1.000g de arroz branco cozido').complete,false);
  assert.equal(foodConversation('Comi 10000g de azeite e 10000g de óleo de soja').complete,false);
  let recipe=foodConversation('Comi 100g de feijão com calabresa');
  recipe=foodConversation('80g de feijão preto cozido e 20g de calabresa',recipe.draft);
  assert.equal(recipe.draft.items.length,2);assert.equal(recipe.complete,false);assert.equal(recipe.draft.items[0].foodId,'173735');
});
