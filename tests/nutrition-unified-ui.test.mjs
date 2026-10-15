import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';
import { readWeek,weeklyReply } from '../src/prisma/tools.js';
const flush=async()=>{for(let i=0;i<15;i++)await new Promise(resolve=>setImmediate(resolve));};

for(const page of ['dashboard','perfil','historico','relatorios'])test(`${page}: manual e Prisma entram uma vez no mesmo total e atualização não escreve`,async()=>{
  let day;
  const meals=[{id:'10000000-0000-4000-8000-000000000001',user_id:'user-a',calorias:100,origem:'manual',removida:false},
    {id:'20000000-0000-4000-8000-000000000002',user_id:'user-a',calorias:250,origem:'catalogo_usda_v1',removida:false}];
  const profile={id:'user-a',nome:'Teste',perfil_completo:true,meta_sono:8,meta_exercicio_minutos:30,meta_agua_ml:2450};
  const h=harness(page,q=>{
    const active=meals.filter(r=>!r.removida);
    const metric={user_id:'user-a',data:day,horas_sono:8,agua_ml:2450,atividade_fisica_minutos:30,refeicoes_saudaveis:4,refeicoes_total:4};
    return {data:q.table==='profiles'?profile:q.table==='refeicoes_calorias'?meals:q.table==='calorias_diarias'?(active.length?[{user_id:'user-a',data:day,calorias:active.reduce((n,r)=>n+r.calorias,0),refeicoes_confirmadas:active.length}]:[]):q.steps.some(s=>s[0]==='maybeSingle')?metric:[metric],error:null};
  });
  day=h.context.Health365Date.localDate();meals.forEach(r=>r.data=day);
  h.load(`assets/js/pages/${page}.js`);
  if(page==='dashboard')await h.context.loadUserData('user-a',profile);
  else if(page==='perfil'){h.context.Health365Auth.requireProfile=async()=>({user:{id:'user-a'},profile});await h.context.carregarPerfil();}
  else {h.run(`userProfile=${JSON.stringify(profile)};`);await h.context[page==='historico'?'carregarHistorico':'carregarRelatorios']();}
  const id={dashboard:'foodMetric',perfil:'alimentacaoHoje',historico:'mediaAlimentacao',relatorios:'mediaAlimentacao'}[page];
  assert.equal(h.elements.get(id).textContent,'350 kcal');
  if(page==='dashboard')assert.match(h.elements.get('foodText').textContent,/Manual: 1.*Prisma \(estimativa\): 1/);
  if(page==='historico')assert.match(h.elements.get('tabelaCorpo').innerHTML,/Manual: 1.*Prisma \(estimativa\): 1/);
  if(page==='relatorios'){
    assert.match(h.elements.get('recomendacaoAlimentacao').textContent,/Origem manual: 1.*estimativa Prisma: 1/);
    assert.equal(h.run('charts.completo.data.datasets[1].yAxisID'),'calories');
    assert.equal(h.run('charts.alimentacao.data.datasets[0].data[0]'),350);
  }
  meals[1].calorias=300;
  for(let i=0;i<2;i++)h.context.dispatchEvent(new h.context.CustomEvent('health365:calories-saved',{detail:{owner:'user-a',date:day}}));
  await flush();assert.equal(h.elements.get(id).textContent,'400 kcal');assert.equal(meals.length,2);
  meals[0].removida=true;
  h.context.dispatchEvent(new h.context.CustomEvent('health365:calories-saved',{detail:{owner:'user-a',date:day}}));
  await flush();assert.equal(h.elements.get(id).textContent,'300 kcal');
  const reads=h.calls.length;
  h.context.dispatchEvent(new h.context.CustomEvent('health365:calories-saved',{detail:{owner:'other',date:day}}));
  await flush();assert.equal(h.calls.length,reads);
  assert.ok(!h.calls.some(q=>q.rpc||q.steps?.some(s=>['update','upsert','insert','delete'].includes(s[0]))));
});

test('resumo da Prisma usa as mesmas calorias/origens sem enviar a Groq e sem converter legado',async()=>{
  const day='2026-10-15',h=harness('dashboard',q=>({data:q.table==='profiles'?{timezone:'America/Sao_Paulo'}:q.table==='metricas_diarias'?[{user_id:'user-a',data:day,horas_sono:8,refeicoes_saudaveis:4,refeicoes_total:4}]:q.table==='refeicoes_calorias'?[{id:'one',user_id:'user-a',data:day,calorias:0,origem:'manual',removida:false}]:[{user_id:'user-a',data:day,calorias:0,refeicoes_confirmadas:1}],error:null}));
  const {rows,range}=await readWeek(h.client,'user-a',{...h.context.Health365Date,range:()=>({from:day,to:day})},new AbortController().signal,h.context.Health365Data);
  const reply=weeklyReply(rows,range,'simple',h.context.Health365Data);
  assert.match(reply.answer,/0 kcal/);assert.match(reply.answer,/origem manual: 1/);assert.match(reply.answer,/estimativa Prisma: 0/);
  assert.doesNotMatch(reply.answer,/% de refeições|meta calórica:|90%/);
});

test('falha alimentar não vira zero, não apaga sono e deixa recuperação explícita',async()=>{
  for(const page of ['dashboard','historico','relatorios']){
    const h=harness(page,q=>({data:q.table==='metricas_diarias'?(q.steps.some(s=>s[0]==='maybeSingle')?{user_id:'user-a',data:day,horas_sono:8}:[{user_id:'user-a',data:day,horas_sono:8}]):null,error:q.table==='metricas_diarias'?null:new Error('offline')}));
    const day=h.context.Health365Date.localDate();
    h.load(`assets/js/pages/${page}.js`);h.run("userProfile={id:'user-a'};");
    await h.context[page==='dashboard'?'loadMetricasHoje':page==='historico'?'carregarHistorico':'carregarRelatorios']('user-a');
    const food={dashboard:'foodMetric',historico:'mediaAlimentacao',relatorios:'mediaAlimentacao'}[page];
    assert.equal(h.elements.get(food).textContent,'Indisponível');
    assert.match(h.elements.get(page==='dashboard'?'sleepMetric':'mediaSono').textContent,/8/);
  }
});

test('dia somente com calorias não inventa sono/exercício, nota ou tendência de saúde',async()=>{
  let day;const h=harness('relatorios',q=>({data:q.table==='metricas_diarias'?[]:q.table==='refeicoes_calorias'?[{id:'only-food',data:day,user_id:'user-a',calorias:100,origem:'manual',removida:false}]:[{user_id:'user-a',data:day,calorias:100,refeicoes_confirmadas:1}],error:null}));
  day=h.context.Health365Date.localDate();h.load('assets/js/pages/relatorios.js');h.run("userProfile={id:'user-a'};");await h.context.carregarRelatorios();
  assert.equal(h.elements.get('mediaAlimentacao').textContent,'100 kcal');
  assert.equal(h.elements.get('mediaSono').textContent,'Sem registro');
  assert.equal(h.elements.get('tendenciaGeral').textContent,'Sem metas registradas');
  assert.match(h.elements.get('recomendacaoExercicio').textContent,/Sem registro confirmado/);
  assert.equal(h.run('charts.completo.data.datasets[0].data[0]'),null);
});
