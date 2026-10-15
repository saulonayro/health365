import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { temporaryPostgres,readSql } from './temporary-postgres.mjs';
const db=await temporaryPostgres();const A=randomUUID(),B=randomUUID();let passed=0;
async function check(name,fn){await fn();console.log(`PASS ${++passed}: ${name}`);}
async function as(uid,sql,params=[],role='authenticated') {
  const c=await db.connect();try{await c.query('begin');await c.query(`set local role ${role}`);await c.query("select set_config('request.jwt.claim.sub',$1,true)",[uid||'']);const r=await c.query(sql,params);await c.query('commit');return r;}catch(e){await c.query('rollback');throw e;}finally{await c.end();}
}
const save=(uid,id,op,rev=null,kcal=100,action='salvar',date='2020-01-01',label='Almoço')=>as(uid,'select public.save_meal($1,$2,$3,$4,$5,$6,$7,$8) as result',[op,id,rev,action,date,label,kcal,'manual']).then(r=>r.rows[0].result);
try {
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
  await db.admin.query(await readSql('supabase/sql/01-instalar-health365.sql'));
  for(const id of [A,B]) {await db.admin.query('insert into auth.users(id) values($1)',[id]);await as(id,"update public.profiles set nome='Teste',data_nascimento='2000-01-01',genero='outro',altura=175,peso=70,perfil_completo=true where id=$1",[id]);}
  const old=(await as(A,"insert into public.metricas_diarias(user_id,data,refeicoes_total,refeicoes_saudaveis) values($1,'2020-01-01',2,1) returning *",[A])).rows[0];
  await check('extensão compila sem converter ou apagar métricas legadas',async()=>{await db.admin.query(await readSql('supabase/sql/10-calorias-refeicoes.sql'));assert.deepEqual((await as(A,'select * from public.metricas_diarias')).rows[0],old);});
  const id=randomUUID(),op=randomUUID();
  await check('zero confirmado distinto de dia sem registro; mesma confirmação não duplica',async()=>{
    assert.equal((await as(A,'select * from public.calorias_diarias')).rowCount,0);
    const concurrent=await Promise.all(Array.from({length:5},()=>save(A,id,op,null,0)));
    const row=concurrent[0];assert.equal(row.revision,1);concurrent.forEach(value=>assert.deepEqual(value,row));assert.deepEqual(await save(A,id,op,null,0),row);
    const totals=(await as(A,'select * from public.calorias_diarias')).rows;assert.equal(totals.length,1);assert.equal(Number(totals[0].calorias),0);assert.equal(totals[0].refeicoes_confirmadas,1);
    await assert.rejects(()=>save(A,id,op,null,50),e=>e.code==='23514');
  });
  await check('RLS, views invoker e RPC não atravessam contas; cliente sem escrita direta',async()=>{
    assert.equal((await as(B,'select * from public.refeicoes_calorias')).rowCount,0);assert.equal((await as(B,'select * from public.calorias_diarias')).rowCount,0);
    await assert.rejects(()=>save(B,id,randomUUID(),1),e=>e.code==='42501');
    for(const sql of ['select * from public.refeicoes_calorias','select * from public.calorias_diarias'])await assert.rejects(()=>as(null,sql,[],'anon'),e=>e.code==='42501');
    for(const sql of ['delete from public.refeicoes_calorias','update public.refeicoes_calorias set calorias=1','select * from health365_private.calorias_operacoes'])await assert.rejects(()=>as(A,sql),e=>e.code==='42501');
    await assert.rejects(()=>save(null,randomUUID(),randomUUID()),e=>e.code==='42501');
  });
  await check('validação de datas futuras, infinito, precisão e limites',async()=>{
    for(const kcal of [-1,1.01,100001,'NaN','Infinity',null])await assert.rejects(()=>save(A,randomUUID(),randomUUID(),null,kcal),e=>e.code==='23514');
    for(const date of ['2999-01-01','infinity','1899-12-31'])await assert.rejects(()=>save(A,randomUUID(),randomUUID(),null,1,'salvar',date),e=>e.code==='23514');
    await assert.rejects(()=>save(A,randomUUID(),randomUUID(),null,1,'salvar','2020-01-01','x'.repeat(121)),e=>e.code==='23514');
  });
  const editOp=randomUUID();
  await check('edição CAS e repetição atrasada não revertem o novo total',async()=>{
    const edited=await save(A,id,editOp,1,225.5);assert.equal(edited.revision,2);
    await assert.rejects(()=>save(A,id,randomUUID(),1,300),e=>e.code==='40001');
    assert.equal((await save(A,id,op,null,0)).revision,1);
    assert.equal(Number((await as(A,'select * from public.calorias_diarias')).rows[0].calorias),225.5);
  });
  await check('remover retira do total, restaurar recoloca uma vez; data movida recalcula ambos dias',async()=>{
    const removed=await save(A,id,randomUUID(),2,225.5,'remover');assert.equal(removed.removida,true);assert.equal((await as(A,'select * from public.calorias_diarias')).rowCount,0);
    const restoreOp=randomUUID();await save(A,id,restoreOp,3,225.5,'restaurar');await save(A,id,restoreOp,3,225.5,'restaurar');
    await save(A,id,randomUUID(),4,300,'salvar','2020-01-02');
    const rows=(await as(A,'select * from public.calorias_diarias')).rows;assert.equal(rows.length,1);assert.equal(Number(rows[0].calorias),300);assert.equal(rows[0].data.toISOString().slice(0,10),'2020-01-02');
  });
  await check('confirmações concorrentes são serializadas, sem perda de refeições',async()=>{
    const second=randomUUID(),third=randomUUID();await Promise.all([save(A,second,randomUUID(),null,10),save(A,third,randomUUID(),null,20)]);
    const rows=(await as(A,"select * from public.calorias_diarias where data='2020-01-01'")).rows;assert.equal(Number(rows[0].calorias),30);assert.equal(rows[0].refeicoes_confirmadas,2);
    const revisions=await Promise.allSettled([save(A,second,randomUUID(),1,40),save(A,second,randomUUID(),1,60)]);assert.equal(revisions.filter(r=>r.status==='fulfilled').length,1);assert.equal(revisions.find(r=>r.status==='rejected').reason.code,'40001');
  });
  await check('calorias não criam sono, exercício, estrelas ou streak fictícios',async()=>{
    assert.deepEqual((await as(A,'select * from public.metricas_diarias')).rows[0],old);assert.equal((await as(B,'select * from public.metricas_diarias')).rowCount,0);
  });
  await check('unificação preserva dados e elimina alimentação da sequência, inclusive no legado',async()=>{
    const before=(await as(A,'select * from public.refeicoes_calorias order by id')).rows;
    await db.admin.query(await readSql('supabase/migrations/20261015213343_unify_nutrition.sql'));
    assert.deepEqual((await as(A,'select * from public.refeicoes_calorias order by id')).rows,before);
    await as(A,"update public.metricas_diarias set refeicoes_total=4,refeicoes_saudaveis=4,horas_sono=8 where user_id=$1 and data='2020-01-01'",[A]);
    const first=(await as(A,"select public.sync_my_streak('2020-01-01') result")).rows[0].result;
    assert.equal(first.ruleVersion,2);assert.equal(first.goalCount,3);assert.equal(first.goalsMet,1);assert.equal(first.success,false);
    assert.equal(Object.hasOwn(first.progress,'alimentacao'),false);
    await save(A,randomUUID(),randomUUID(),null,100000);
    const again=(await as(A,"select public.sync_my_streak('2020-01-01') result")).rows[0].result;
    assert.deepEqual(again,first);
    await assert.rejects(()=>as(null,"select public.sync_my_streak('2020-01-01')",[],'anon'),e=>e.code==='42501');
    assert.equal((await as(B,'select * from public.refeicoes_calorias')).rowCount,0);
  });
  console.log(`Calorias SQL: ${passed} verificações em banco descartável.`);
} finally {await db.stop();}
