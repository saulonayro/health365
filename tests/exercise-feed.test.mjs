import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';
const flush=async()=>{for(let i=0;i<6;i++)await new Promise(resolve=>setImmediate(resolve));};
test('Início consulta minutos automáticos ao retornar ao app sem preenchimento manual',async()=>{
  let minutes=0;
  const h=harness('dashboard',query=>({data:query.steps.some(s=>s[0]==='maybeSingle') ? {user_id:'user-a',data:h.context.Health365Date.localDate(),atividade_fisica_minutos:minutes,horas_sono:8} : [],error:null}));
  h.load('assets/js/pages/dashboard.js'); h.run("userProfile={id:'user-a'}; loadingData=false;");
  await h.context.loadMetricasHoje('user-a'); assert.equal(h.elements.get('exerciseMetric').textContent,'0min');
  minutes=18; h.context.document.hidden=false;
  for(const fn of h.listeners.get('visibilitychange') || []) fn(); await flush();
  assert.equal(h.elements.get('exerciseMetric').textContent,'18min'); assert.equal(h.elements.get('sleepMetric').textContent,'8h');
});
test('Início deixa Sem registro após crédito confirmado e ignora outra conta',async()=>{
  let row=null;
  const h=harness('dashboard',q=>({data:q.steps.some(s=>s[0]==='maybeSingle')?row:[],error:null}));
  h.load('assets/js/pages/dashboard.js'); h.run("userProfile={id:'user-a'}; loadingData=false;"); await h.context.loadMetricasHoje('user-a');
  assert.equal(h.elements.get('exerciseMetric').textContent,'Sem registro');
  row={user_id:'user-a',data:h.context.Health365Date.localDate(),atividade_fisica_minutos:12,horas_sono:8.5};
  h.context.dispatchEvent(new h.context.CustomEvent('health365:exercise-saved',{detail:{owner:'user-a',total:999}})); await flush();
  assert.equal(h.elements.get('exerciseMetric').textContent,'12min'); assert.equal(h.elements.get('sleepMetric').textContent,'8.5h');
  const calls=h.calls.length; h.context.dispatchEvent(new h.context.CustomEvent('health365:exercise-saved',{detail:{owner:'user-b'}})); await flush(); assert.equal(h.calls.length,calls);
});
for(const page of ['historico','relatorios']) {
  test(`treino concluído consulta a métrica real e atualiza ${page}, sem aceitar total do evento`,async()=>{
    let minutes=0;
    const h=harness(page,()=>({data:[{user_id:'user-a',data:h.context.Health365Date.localDate(),atividade_fisica_minutos:minutes,horas_sono:8,agua_ml:500}],error:null}));
    h.load(`assets/js/pages/${page}.js`);h.run("userProfile={id:'user-a'};");await h.context[page==='historico'?'carregarHistorico':'carregarRelatorios']();
    minutes=12;h.context.dispatchEvent(new h.context.CustomEvent('health365:exercise-saved',{detail:{owner:'user-a',total:9000}}));await flush();
    assert.equal(h.elements.get('mediaExercicio').textContent,'12min');assert.equal(h.elements.get('mediaSono').textContent,'8.0h');
    const reads=h.calls.length;h.context.dispatchEvent(new h.context.CustomEvent('health365:exercise-saved',{detail:{owner:'user-b'}}));await flush();assert.equal(h.calls.length,reads);
  });
}
