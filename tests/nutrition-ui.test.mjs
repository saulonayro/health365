import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { read } from './harness.mjs';
import { createMealRepository,mealTotal } from '../assets/js/features/calorie-meals.js';
import {createAccountServices} from '../assets/js/features/account-services.js';
import { NUTRITION_CATALOG,estimateNutrition } from '../assets/js/features/nutrition-catalog.js';
import { readNutritionDraft,stageNutritionDraft } from '../assets/js/features/nutrition-chat.js';
const flush=async()=>{for(let i=0;i<12;i++)await new Promise(resolve=>setImmediate(resolve));};
async function setup(scenario='empty',stored=null,query='') {
  const dom=new JSDOM(read('pages/alimentacao.html'),{url:`http://127.0.0.1:4173/pages/alimentacao.html?scenario=${scenario}${query}`,runScripts:'outside-only'}),w=dom.window,d=w.document;
  if(stored)for(const [k,v] of stored)w.sessionStorage.setItem(k,v);
  for(const path of ['tests/ui-fixture.js','assets/js/core/config.js','assets/js/core/supabase-client.js','assets/js/core/data-utils.js','assets/js/core/auth-fields.js'])w.eval(read(path));
  Object.assign(w,{createMealRepository,mealTotal,readNutritionDraft,createAccountServices});
  w.eval(read('assets/js/pages/alimentacao.js').replace(/^import[^\n]+\n/gm,''));await flush();
  return {w,d,close:()=>w.close(),submit:async()=>{d.getElementById('meal-form').dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));await flush();},click:async id=>{d.getElementById(id).click();await flush();},state:()=>new Map(Array.from({length:w.sessionStorage.length},(_,i)=>{const k=w.sessionStorage.key(i);return [k,w.sessionStorage.getItem(k)];}))};
}
function fill(h,kcal='225.5'){if(h.d.getElementById('meal-editor').hidden)h.d.getElementById('meal-open').click();h.d.getElementById('meal-name').value='Almoço';h.d.getElementById('meal-kcal').value=kcal;}

test('Alimentação segue Sono: resumo focal, opções recolhidas e formulário antes da lista',async()=>{
  const h=await setup();try {
    assert.ok(h.d.querySelector('.metric-page-header a[href="dashboard.html"]'));
    assert.equal(h.d.querySelector('.metric-page-header .nav-menu'),null);
    assert.ok(h.d.querySelector('.meal-overview #meal-total'));
    assert.equal(h.d.getElementById('meal-selected-date').closest('details').open,false);
    assert.equal(h.d.getElementById('meal-options').open,false);
    assert.equal(h.d.getElementById('meal-editor').hidden,true);
    assert.ok(h.d.getElementById('meal-editor').compareDocumentPosition(h.d.getElementById('meal-list')) & h.w.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.equal(h.d.getElementById('meal-period').textContent.startsWith('Hoje'),true);
    assert.equal(h.d.getElementById('meal-count').textContent,'');
    fill(h,'120');await h.submit();
    assert.equal(h.d.getElementById('meal-count').textContent,'1 refeição');
    assert.equal(h.d.getElementById('meal-editor').hidden,true);
  }finally{h.close();}
});

test('opções mantêm a consulta por dia e exibem atualização quando há falha',async()=>{
  const h=await setup();try {
    const date=h.d.getElementById('meal-selected-date');
    const previous=new Date(`${date.value}T12:00:00Z`);previous.setUTCDate(previous.getUTCDate()-1);
    const selected=previous.toISOString().slice(0,10);date.value=selected;
    date.dispatchEvent(new h.w.Event('change',{bubbles:true}));await flush();
    assert.equal(h.d.getElementById('meal-date').value,selected);
    assert.equal(h.d.getElementById('meal-period').textContent.startsWith('Hoje'),false);
    fill(h,'70');await h.submit();
    const rows=(await h.w.supabaseClient.from('refeicoes_calorias').select()).data;
    assert.equal(rows.length,1);assert.equal(rows[0].data,selected);
    assert.equal(h.d.getElementById('meal-total').textContent,'70 kcal');
  }finally{h.close();}
  const failed=await setup('meal-load-failure');try {
    assert.equal(failed.d.getElementById('meal-options').open,true);
    assert.equal(failed.d.getElementById('meal-reload').disabled,false);
    assert.equal(failed.d.getElementById('meal-total').textContent,'Aguardando consulta');
  }finally{failed.close();}
});
test('formulário valida inline, zero explicitamente salvo e soma só confirmação',async()=>{
  const h=await setup();try {
    assert.equal(h.d.getElementById('meal-total').textContent,'Sem registro');await h.click('meal-open');await h.submit();assert.equal(h.d.activeElement.id,'meal-kcal');
    fill(h,'0');h.d.getElementById('meal-name').value='Zero informado';await h.submit();assert.equal(h.d.getElementById('meal-total').textContent,'0 kcal');
    assert.equal((await h.w.supabaseClient.from('refeicoes_calorias').select()).data.length,1);
    fill(h);await h.submit();assert.equal(h.d.getElementById('meal-total').textContent,'225,5 kcal');
    h.d.querySelector('[aria-label="Editar: Zero informado"]').click();await flush();fill(h,'100');await h.submit();assert.equal(h.d.getElementById('meal-total').textContent,'325,5 kcal');
  }finally{h.close();}
});
test('remoção pede confirmação, cancelar não altera e restaurar é recuperável',async()=>{
  const h=await setup();try {
    fill(h);await h.submit();h.d.querySelector('[data-meal-action=remove]').click();await h.click('meal-remove-cancel');assert.equal(h.d.getElementById('meal-total').textContent,'225,5 kcal');
    h.d.querySelector('[data-meal-action=remove]').click();await h.click('meal-remove-yes');assert.equal(h.d.getElementById('meal-total').textContent,'Sem registro');
    h.d.querySelector('[data-meal-action=restore]').click();await flush();assert.equal(h.d.getElementById('meal-total').textContent,'225,5 kcal');
  }finally{h.close();}
});
test('interface compacta abre editor só por ação; cancelar protege rascunho e não salva',async()=>{
  const h=await setup();try {
    assert.equal(h.d.getElementById('meal-editor').hidden,true);assert.equal(h.d.getElementById('nutrition-form'),null);
    assert.equal(h.d.querySelector('.meal-prisma-link').getAttribute('href'),'prisma.html?pedido=alimentacao');
    fill(h,'130');assert.equal(h.d.getElementById('meal-editor').hidden,false);
    await h.click('meal-cancel');h.d.querySelector('[data-discard-edits]').click();await flush();assert.equal(h.d.getElementById('meal-total').textContent,'Sem registro');
    assert.equal((await h.w.supabaseClient.from('refeicoes_calorias').select()).data.length,0);
  }finally{h.close();}
});
test('falha preserva rascunho, bloqueia edição e repete só a mesma confirmação',async()=>{
  const h=await setup('meal-failure');try {
    fill(h);await h.submit();assert.equal(h.d.getElementById('meal-name').value,'Almoço');assert.equal(h.d.getElementById('meal-fields').disabled,true);
    assert.equal(h.d.getElementById('meal-retry').hidden,false);await h.click('meal-retry');assert.equal(h.d.getElementById('meal-total').textContent,'Sem registro');
    assert.equal((await h.w.supabaseClient.from('refeicoes_calorias').select()).data.length,0);
  }finally{h.close();}
});
test('resposta perdida após gravar recupera sem duplicar, inclusive após reabrir',async()=>{
  const h=await setup('meal-lost-response');let stored;try {
    fill(h);await h.submit();assert.equal(h.d.getElementById('meal-total').textContent,'Sem registro');stored=h.state();
  }finally{h.close();}
  const reopened=await setup('meal-lost-response',stored);try {
    assert.equal(reopened.d.getElementById('meal-total').textContent,'225,5 kcal');assert.match(reopened.d.getElementById('meal-load-status').textContent,/Registro encontrado/);
    assert.equal((await reopened.w.supabaseClient.from('refeicoes_calorias').select()).data.length,1);
  }finally{reopened.close();}
});
test('erro de carga não vira vazio confirmado; conflito não sobrescreve registro',async()=>{
  const h=await setup('meal-load-failure');try{assert.equal(h.d.getElementById('meal-fields').disabled,true);assert.equal(h.d.getElementById('meal-total').textContent,'Aguardando consulta');assert.match(h.d.getElementById('meal-load-status').textContent,/Não foi possível consultar/);assert.equal(h.d.getElementById('meal-reload').disabled,false);}finally{h.close();}
  const conflict=await setup('meal-conflict');try {
    fill(conflict);await conflict.submit();conflict.d.querySelector('[data-meal-action=edit]').click();fill(conflict,'900');await conflict.submit();assert.match(conflict.d.querySelector('#meal-form [data-form-status]').textContent,/mudou em outra tela/);assert.equal(conflict.d.getElementById('meal-kcal').value,'900');assert.equal(conflict.d.getElementById('meal-total').textContent,'225,5 kcal');
  }finally{conflict.close();}
});

test('reabrir antes da confirmação e atualizar conserva os identificadores de retry',async()=>{
  const h=await setup('meal-failure');let stored,marker;try{
    fill(h);await h.submit();stored=h.state();marker=stored.get('health365-meal-pending-ids');
  }finally{h.close();}
  const reopened=await setup('meal-failure',stored);try{
    await reopened.click('meal-reload');assert.equal(reopened.w.sessionStorage.getItem('health365-meal-pending-ids'),marker);
    fill(reopened);await reopened.submit();assert.equal(reopened.w.sessionStorage.getItem('health365-meal-pending-ids'),marker);
  }finally{reopened.close();}
});
test('estimativa da Prisma importa prévia editável; banco só recebe após confirmar',async()=>{
  const map=new Map(),store={setItem:(k,v)=>map.set(k,v)};
  const target=stageNutritionDraft(store,'00000000-0000-4000-8000-000000000001',[{foodId:'168878',grams:100}]);
  const token=new URL(target,'http://localhost').searchParams.get('rascunho');
  const h=await setup('empty',map,`&rascunho=${token}`);try{
    assert.equal(h.d.getElementById('meal-editor').hidden,false);assert.equal(h.d.getElementById('meal-kcal').value,'130');
    assert.equal(h.d.getElementById('meal-total').textContent,'Sem registro');
    assert.equal(h.w.sessionStorage.getItem('health365:nutrition-draft'),null);assert.equal(new URL(h.w.location.href).searchParams.has('rascunho'),false);
    assert.equal((await h.w.supabaseClient.from('refeicoes_calorias').select()).data.length,0);
    await h.submit();assert.equal(h.d.getElementById('meal-total').textContent,'130 kcal');
    assert.equal((await h.w.supabaseClient.from('refeicoes_calorias').select()).data[0].origem,'catalogo_usda_v1');assert.equal(h.d.getElementById('meal-editor').hidden,true);
  }finally{h.close();}
});
test('falha ao remover mantém total e recuperação visível mesmo com editor recolhido',async()=>{
  const h=await setup();try{
    fill(h);await h.submit();const original=h.w.supabaseClient.rpc;
    h.w.supabaseClient.rpc=async()=>({data:null,error:{message:'Conexão indisponível'}});
    h.d.querySelector('[data-meal-action=remove]').click();await h.click('meal-remove-yes');
    assert.equal(h.d.getElementById('meal-editor').hidden,true);assert.equal(h.d.getElementById('meal-retry').hidden,false);
    assert.equal(h.d.getElementById('meal-retry').closest('#meal-editor'),null);assert.match(h.d.getElementById('meal-load-status').textContent,/Não foi possível confirmar/);
    assert.equal(h.d.getElementById('meal-total').textContent,'225,5 kcal');
    h.w.supabaseClient.rpc=original;await h.click('meal-retry');assert.equal(h.d.getElementById('meal-total').textContent,'Sem registro');
  }finally{h.close();}
});

test('origem fica explícita; editar kcal de estimativa troca para manual sem inserir nova refeição',async()=>{
  const h=await setup();try{
    fill(h,'100');await h.submit();assert.match(h.d.querySelector('#meal-list small').textContent,/Manual/);
    const row=(await h.w.supabaseClient.from('refeicoes_calorias').select()).data[0];row.origem='catalogo_usda_v1';
    h.d.querySelector('[data-meal-action=edit]').click();
    assert.match(h.d.getElementById('meal-origin').textContent,/Prisma.*estimativa/);
    h.d.getElementById('meal-kcal').value='120';h.d.getElementById('meal-kcal').dispatchEvent(new h.w.Event('input',{bubbles:true}));await h.submit();
    const rows=(await h.w.supabaseClient.from('refeicoes_calorias').select()).data;
    assert.equal(rows.length,1);assert.equal(rows[0].calorias,120);assert.equal(rows[0].origem,'manual');assert.match(h.d.querySelector('#meal-list small').textContent,/Manual/);
  }finally{h.close();}
});

test('armazenamento bloqueado impede envio manual; não perde proteção de recuperação',async()=>{
  const h=await setup();try{
    let writes=0;h.w.supabaseClient.rpc=()=>{writes++;throw new Error('Não deveria enviar');};
    h.w.Storage.prototype.setItem=function(){throw new Error('Storage bloqueado');};
    fill(h,'100');await h.submit();assert.equal(writes,0);assert.match(h.d.getElementById('meal-load-status').textContent,/Nenhum pedido foi enviado/);
  }finally{h.close();}
});

test('duplo envio manual durante confirmação faz uma única chamada e cria uma refeição',async()=>{
  const h=await setup();try{
    const original=h.w.supabaseClient.rpc;let calls=0,release;
    h.w.supabaseClient.rpc=(...args)=>{calls++;const promise=new Promise(resolve=>{release=()=>Promise.resolve(original(...args)).then(resolve);});promise.abortSignal=()=>promise;return promise;};
    fill(h,'100');await h.submit();await h.submit();assert.equal(calls,1);
    release();await flush();assert.equal(h.d.getElementById('meal-total').textContent,'100 kcal');
    assert.equal((await h.w.supabaseClient.from('refeicoes_calorias').select()).data.length,1);
  }finally{h.close();}
});

test('favoritar guarda só o atalho; usar favorito exige nova revisão antes de registrar',async()=>{
  const h=await setup();try{
    fill(h,'250');await h.submit();h.d.querySelector('[data-meal-action=favorite]').click();await flush();
    assert.equal(h.d.getElementById('favorite-form').hidden,false);h.d.getElementById('favorite-portion').value='200 g da minha preparação';
    h.d.getElementById('favorite-form').dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));await flush();
    assert.equal((await h.w.supabaseClient.from('refeicoes_favoritas').select()).data.length,1);assert.equal((await h.w.supabaseClient.from('refeicoes_calorias').select()).data.length,1);assert.equal(h.d.getElementById('meal-total').textContent,'250 kcal');
    h.d.querySelector('[data-favorite-action=use]').click();await flush();assert.equal(h.d.getElementById('meal-editor').hidden,false);assert.match(h.d.getElementById('meal-origin').textContent,/200 g.*Nada foi registrado/);assert.equal((await h.w.supabaseClient.from('refeicoes_calorias').select()).data.length,1);
    h.d.getElementById('meal-kcal').value='300';await h.submit();assert.equal(h.d.getElementById('meal-total').textContent,'550 kcal');
  }finally{h.close();}
});
