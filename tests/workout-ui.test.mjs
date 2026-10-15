import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { read } from './harness.mjs';
import { WORKOUT_DAYS, createWorkoutRepository } from '../assets/js/features/workout-plans.js';
import { readWorkoutImport, stageWorkoutImport } from '../assets/js/features/workout-models.js';
import { readFileWorkout, stageFileWorkout } from '../assets/js/features/workout-file-draft.js';
const flush = async () => { for (let i=0;i<8;i++) await new Promise(resolve=>setImmediate(resolve)); };
async function setup(scenario = 'empty', options = {}) {
  const page = options.view ? 'treinos' : 'treino-editar';
  const dom = new JSDOM(read(`pages/${page}.html`), { url: `https://example.invalid/pages/${page}.html?dia=1&scenario=${scenario}`, runScripts: 'outside-only' });
  const w=dom.window,d=w.document;
  w.eval(read('tests/ui-fixture.js')); w.eval(read('assets/js/core/config.js')); w.eval(read('assets/js/core/supabase-client.js'));
  w.eval(read('assets/js/core/auth-fields.js'));
  w.WORKOUT_DAYS=WORKOUT_DAYS; w.createWorkoutRepository=createWorkoutRepository;
  w.readWorkoutImport=readWorkoutImport;
  w.readFileWorkout=readFileWorkout;
  if(options.file){stageFileWorkout(w.sessionStorage,'00000000-0000-4000-8000-000000000001',{titulo:'Treino trazido',descanso:false,exercicios:[{nome:'Supino',series:'3',repeticoes:'8–12',carga_kg:'20,5',line:2}]},1,'academia',null);w.history.replaceState(null,'','?dia=1&importar=arquivo&scenario='+scenario);}
  if (options.import) {
    const owner='00000000-0000-4000-8000-000000000001';
    stageWorkoutImport(w.sessionStorage,owner,{titulo:'Modelo revisável',tipo:'academia',exercicios:[{nome:'Agachamento sem carga',series:2,repeticoes:8}]},3);
    w.history.replaceState(null,'','?dia=3&importar=prisma&scenario='+scenario);
  }
  w.mountWorkoutSession=async()=>{};
  const destinations=[]; w.returnToWorkoutWeek=(...args)=>{
    assert.equal(d.getElementById('workout-form').getAttribute('aria-busy'),'false','navegar somente depois de liberar a proteção de envio');
    destinations.push(args);
  };
  if (options.user) w.Health365Auth.currentUser=options.user;
  w.eval(read(`assets/js/pages/${page}.js`).replace(/^import[^\n]+\n/gm,'')); await flush();
  return {w,d,dom,destinations,form:d.getElementById('workout-form'), async submit() { this.form.dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true})); await flush(); }, close:()=>w.close()};
}
function fill(h) {
  h.d.getElementById('workout-title').value='Treino A';
  h.d.getElementById('workout-kind').value='academia'; h.d.getElementById('workout-kind').dispatchEvent(new h.w.Event('change'));
  h.d.querySelector('[data-workout-field=nome]').value='Supino';
  h.d.querySelector('[data-workout-field=series]').value='3';
  h.d.querySelector('[data-workout-field=repeticoes]').value='10';
}

test('arquivo abre rascunho com carga, exige resolver a faixa e só salva após confirmação',async()=>{
  const h=await setup('empty',{file:true});
  try{
    assert.equal(h.d.getElementById('workout-title').value,'Treino trazido');
    assert.equal(h.d.querySelector('[data-workout-field=carga_kg]').value,'20.5');
    assert.equal(h.d.querySelector('[data-workout-field=repeticoes]').value,'');
    assert.match(h.d.getElementById('workout-load-status').textContent,/8–12/);
    assert.equal((await h.w.supabaseClient.from('treinos_semanais').select()).data.length,0);
    await h.submit();assert.equal(h.destinations.length,0);
    h.d.querySelector('[data-workout-field=repeticoes]').value='10';await h.submit();
    assert.deepEqual(h.destinations,[[1,true]]);
    assert.equal((await h.w.supabaseClient.from('metricas_diarias').select()).data.length,0);
  }finally{h.close();}
});
test('cards preservam nós/foco, indicam seleção e só mostram treinos confirmados',async()=>{
  const h=await setup('default',{view:true});
  try {
    const cards=[...h.d.querySelectorAll('.workout-day')];
    assert.equal(cards.length,7);
    assert.equal(cards[0].dataset.state,'planned');
    assert.match(cards[0].querySelector('.workout-day-meta').textContent,/2 exercícios/);
    assert.equal(cards[1].dataset.state,'empty');
    assert.equal(cards[0].getAttribute('aria-controls'),'workout-editor');
    cards[1].focus(); cards[1].click();
    assert.equal(h.d.activeElement,cards[1]);
    assert.equal(h.d.querySelectorAll('.workout-day')[1],cards[1]);
    assert.equal(cards[1].getAttribute('aria-pressed'),'true');
    assert.equal(cards[0].getAttribute('aria-pressed'),'false');
    assert.match(cards[1].querySelector('.workout-day-action').textContent,/Dia selecionado/);
    assert.equal(h.d.getElementById('workout-prisma-link').getAttribute('href'),'prisma.html?pedido=cronograma');
  } finally {h.close();}
});
test('falha de carga não apresenta dias como vazios ou salvos',async()=>{
  const h=await setup('workout-load-failure',{view:true});
  try {
    assert.ok([...h.d.querySelectorAll('.workout-day')].every(card=>card.dataset.state==='unavailable'));
    assert.equal(h.d.querySelector('.workout-day-meta').textContent,'Dados indisponíveis');
    assert.equal(h.d.getElementById('workout-options').open,true);
    assert.equal(h.d.getElementById('workout-reload').disabled,false);
  } finally {h.close();}
});
test('novo cronograma valida inline, foca primeiro erro e confirma criação/edição',async()=>{
  const h=await setup();
  try {
    await h.submit(); assert.equal(h.d.activeElement.id,'workout-title');
    assert.equal(h.d.getElementById('workout-title').getAttribute('aria-invalid'),'true');
    fill(h); await h.submit();
    assert.deepEqual(h.destinations,[[1,true]]);
    assert.match(h.form.querySelector('[data-form-status]').textContent,/salvo na sua conta/);
    h.d.querySelector('[data-workout-field=repeticoes]').value='12'; await h.submit();
    assert.equal(h.d.querySelector('[data-workout-field=repeticoes]').value,'12');
    assert.equal(h.destinations.length,2);
  } finally {h.close();}
});
test('descanso dispensa campos escondidos e atividade livre aceita séries/repetições vazias',async()=>{
  const h=await setup();
  try {
    const rest=h.d.getElementById('workout-rest'); rest.click();
    await h.submit(); assert.deepEqual(h.destinations,[[1,true]]);
    assert.equal(h.d.getElementById('workout-exercise-editor').hidden,true);
    rest.click(); h.d.getElementById('workout-title').value='Caminhada';
    const kind=h.d.getElementById('workout-kind'); kind.value='outro'; kind.dispatchEvent(new h.w.Event('change'));
    h.d.querySelector('[data-workout-field=nome]').value='Caminhada no parque';
    await h.submit(); assert.equal(h.destinations.length,2);
  } finally {h.close();}
});
test('cancelar/Voltar mantêm o dia e pedem confirmação de descarte, inclusive checkbox',async()=>{
  const h=await setup();
  try {
    assert.match(h.d.getElementById('workout-cancel').href,/treinos.html\?dia=1$/);
    h.d.getElementById('workout-rest').click();
    let navigations=0;
    function back() { h.w.dispatchEvent(new h.w.CustomEvent('health365:before-back',{cancelable:true,detail:{proceed:()=>navigations++}})); }
    back(); assert.equal(h.form.querySelector('[data-discard-guard]').hidden,false);
    h.form.querySelector('[data-keep-editing]').click();
    assert.equal(h.d.getElementById('workout-rest').checked,true); assert.equal(navigations,0);
    back(); h.form.querySelector('[data-discard-edits]').click(); assert.equal(navigations,1);
    assert.equal(h.d.getElementById('workout-day').value,'1');
  } finally {h.close();}
});
test('falha de envio preserva texto, bloqueia repetição incerta e oferece atualização',async()=>{
  const h=await setup('workout-failure');
  try {
    fill(h); await h.submit();
    assert.equal(h.d.getElementById('workout-title').value,'Treino A');
    assert.match(h.form.querySelector('[data-form-status]').textContent,/não foi confirmada/);
    assert.equal(h.d.getElementById('workout-fields').disabled,true);
    assert.equal(h.d.getElementById('workout-reload').disabled,false);
    h.d.getElementById('workout-reload').click(); h.form.querySelector('[data-discard-edits]').click(); await flush();
    assert.equal(h.d.getElementById('workout-fields').disabled,false);
  } finally {h.close();}
});
test('conflito mantém edição, não modifica leitura confirmada; carga ausente não vira semana vazia',async()=>{
  const h=await setup('workout-conflict');
  try {
    const before=h.destinations.length;
    h.d.getElementById('workout-title').value='Título concorrente'; await h.submit();
    assert.match(h.form.querySelector('[data-form-status]').textContent,/mudou em outra tela/);
    assert.equal(h.destinations.length,before);
    assert.equal(h.d.getElementById('workout-title').value,'Título concorrente');
  } finally {h.close();}
  const failed=await setup('workout-load-failure');
  try {
    assert.match(failed.d.getElementById('workout-load-status').textContent,/Não foi possível consultar/);
    assert.equal(failed.d.getElementById('workout-fields').disabled,true);
  } finally {failed.close();}
});

test('Prisma abre rascunho no editor sem gravar, consome uma vez e protege descarte',async()=>{
  const h=await setup('empty',{import:true});
  try {
    assert.equal(h.d.getElementById('workout-title').value,'Modelo revisável');
    assert.equal(h.d.getElementById('workout-day').value,'3');
    assert.equal(h.w.location.search.includes('importar'),false);
    assert.equal(readWorkoutImport(h.w.sessionStorage,'00000000-0000-4000-8000-000000000001'),null);
    assert.equal((await h.w.supabaseClient.from('treinos_semanais').select()).data.length,0);
    assert.equal((await h.w.supabaseClient.from('metricas_diarias').select()).data.length,0);
    h.w.dispatchEvent(new h.w.CustomEvent('health365:before-back',{cancelable:true,detail:{proceed(){}}}));
    assert.equal(h.form.querySelector('[data-discard-guard]').hidden,false);
    h.form.querySelector('[data-keep-editing]').click();
    await h.submit();
    assert.deepEqual(h.destinations,[[3,true]]);
  } finally {h.close();}
});
