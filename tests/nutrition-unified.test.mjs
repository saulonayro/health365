import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';

const day='2026-10-14',id='10000000-0000-4000-8000-000000000001';
const meal={id,user_id:'user-a',data:day,calorias:'120.5',origem:'catalogo_usda_v1',removida:false};

test('alimentação unificada não converte percentuais legados nem usa calorias em notas ou metas',()=>{
  const d=harness().context.Health365Data;
  assert.equal(d.summary([{refeicoes_saudaveis:4,refeicoes_total:4}]).food,null);
  assert.equal(d.summary([{calorias:0},{calorias:120.5},{}]).food,60.25);
  assert.equal(d.summary([{calorias:0},{calorias:120.5},{}]).foodDays,2);
  const row={horas_sono:8,atividade_fisica_minutos:30,agua_ml:2450};
  assert.equal(d.dayScore(row,{}),100);
  assert.equal(d.dayScore({...row,calorias:0},{}),d.dayScore({...row,calorias:10000},{}));
  assert.equal(d.consistent(row,{}),true);
  assert.throws(()=>d.metricPayload('alimentacao',4,0,5),/calorias|Alimentação/);
});

test('fonte única confirma totais e origem, pagina refeições e não produz escrita',async()=>{
  const h=harness('dashboard',q=>q.table==='refeicoes_calorias'?{data:[meal],error:null}:q.table==='calorias_diarias'?{data:[{user_id:'user-a',data:day,calorias:120.5,refeicoes_confirmadas:1}],error:null}:{data:null,error:null});
  const rows=await h.context.Health365Data.nutrition(h.client,'user-a',day,day);
  assert.equal(rows[0].calorias,120.5);assert.equal(rows[0].estimadas,1);assert.equal(rows[0].manuais,0);
  assert.ok(h.calls.filter(q=>q.table==='refeicoes_calorias').every(q=>q.steps.some(s=>s[0]==='range')));
  assert.ok(!h.calls.some(q=>q.rpc||q.steps?.some(s=>['insert','update','upsert','delete'].includes(s[0]))));
});

test('origens são explícitas e valor zero não se confunde com dia sem registro',()=>{
  const d=harness().context.Health365Data;
  assert.match(d.mealOrigin('manual'),/Manual/);
  assert.match(d.mealOrigin('catalogo_usda_v1'),/Prisma.*estimativa/);
  assert.match(d.mealOrigin('desconhecida'),/não confirmada/);
  const merged=d.mergeNutrition([{data:day,horas_sono:8}],[{data:'2026-10-15',calorias:0,refeicoes_confirmadas:1,manuais:1,estimadas:0}]);
  assert.equal(merged.length,2);assert.equal(merged[0].calorias,null);
  assert.equal(merged[1].calorias,0);assert.equal(d.summary(merged).sleep,8);
});

test('lista duplicada, total inconsistente e troca de conta falham sem inventar kcal',async()=>{
  for(const kind of ['duplicate','total','account']){
    const h=harness('dashboard',q=>({data:q.table==='refeicoes_calorias'?(kind==='duplicate'?[meal,meal]:[meal]):[{user_id:'user-a',data:day,calorias:kind==='total'?999:120.5,refeicoes_confirmadas:1}],error:null}));
    if(kind==='account')h.client.auth.getUser=async()=>({data:{user:{id:'user-b'}},error:null});
    await assert.rejects(h.context.Health365Data.nutrition(h.client,'user-a',day,day));
  }
});

test('paginação soma 201 refeições distintas sem truncar ou eliminar por kcal iguais',async()=>{
  const meals=Array.from({length:201},(_,i)=>({...meal,id:`refeicao-${i}`,calorias:'0.1',origem:'manual'}));
  const h=harness('dashboard',q=>{const offset=q.steps.find(s=>s[0]==='range')?.[1]||0;return {data:q.table==='refeicoes_calorias'?meals.slice(offset,offset+200):[{user_id:'user-a',data:day,calorias:'20.1',refeicoes_confirmadas:201}],error:null};});
  const result=await h.context.Health365Data.nutrition(h.client,'user-a',day,day);
  assert.equal(result[0].calorias,20.1);assert.equal(result[0].manuais,201);
  assert.equal(h.calls.filter(q=>q.table==='refeicoes_calorias').length,2);
});

test('dia alimentar usa o fuso do perfil, inclusive antes da meia-noite brasileira',()=>{
  const d=harness().context.Health365Date;
  assert.equal(d.profileDate({timezone:'America/Sao_Paulo'},new Date('2026-10-16T01:00:00Z')),'2026-10-15');
  assert.equal(d.profileDate({timezone:'Asia/Tokyo'},new Date('2026-10-16T01:00:00Z')),'2026-10-16');
});
