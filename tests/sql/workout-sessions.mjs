import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { temporaryPostgres,readSql } from './temporary-postgres.mjs';
const db=await temporaryPostgres(),A='10000000-0000-4000-8000-000000000001',B='20000000-0000-4000-8000-000000000002';let passed=0;
async function check(name,fn){await fn();console.log(`PASS ${++passed}: ${name}`);}
async function as(owner,sql,args=[],role='authenticated') {
  const client=await db.connect();try{await client.query('begin');await client.query(`set local role ${role}`);await client.query("select set_config('request.jwt.claim.sub',$1,true)",[owner||'']);const reply=await client.query(sql,args);await client.query('commit');return reply;}catch(e){await client.query('rollback');throw e;}finally{await client.end();}
}
const now=Date.now(),start=new Date(now-900000).toISOString(),end=new Date(now-1000).toISOString();
const finish=(owner,id,seconds=600)=>as(owner,'select public.finish_workout($1,$2,$3,$4) as result',[id,start,end,seconds]);
try {
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));await db.admin.query(await readSql('supabase/sql/01-instalar-health365.sql'));
  await check('extensão de créditos compila sem reinstalar o banco',async()=>{await db.admin.query(await readSql('supabase/sql/08-treinos-realizados.sql'));});
  for(const id of [A,B]){await db.admin.query('insert into auth.users(id) values($1)',[id]);await as(id,"update public.profiles set nome='Conta Teste',data_nascimento='2000-01-01',genero='prefiro_nao_dizer',altura=175,peso=70,meta_agua_ml=2450,perfil_completo=true where id=$1",[id]);}
  const id=randomUUID();let day;
  await check('crédito soma exercício e preserva as demais métricas',async()=>{
    day=(await db.admin.query("select ($1::timestamptz at time zone 'America/Sao_Paulo')::date::text d",[start])).rows[0].d;
    await as(A,'insert into public.metricas_diarias(user_id,data,horas_sono,agua_ml,atividade_fisica_minutos) values($1,$2,8,500,5)',[A,day]);
    const result=(await finish(A,id)).rows[0].result;assert.equal(result.exerciseMinutesAdded,10);assert.equal(result.exerciseMinutesTotal,15);
    const row=(await as(A,'select * from public.metricas_diarias')).rows[0];assert.equal(Number(row.horas_sono),8);assert.equal(row.agua_ml,500);
  });
  await check('retry concorrente não duplica; payload diferente é rejeitado',async()=>{
    const results=await Promise.all([finish(A,id),finish(A,id)]);results.forEach(r=>assert.equal(r.rows[0].result.exerciseMinutesTotal,15));
    await assert.rejects(()=>finish(A,id,601),e=>e.code==='23514');
  });
  await check('contas isoladas; anon e escrita direta de créditos são negados',async()=>{
    assert.equal((await as(B,'select * from public.treinos_realizados')).rows.length,0);await assert.rejects(()=>finish(B,id),e=>e.code==='42501');
    await assert.rejects(()=>as(null,'select public.finish_workout($1,$2,$3,60)',[randomUUID(),start,end],'anon'),e=>e.code==='42501');
    for(const sql of ['delete from public.treinos_realizados','update public.treinos_realizados set segundos=0'])await assert.rejects(()=>as(A,sql),e=>e.code==='42501');
  });
  await check('tempo impossível, futuro e diário excedido não gravam crédito',async()=>{
    await assert.rejects(()=>finish(A,randomUUID(),900),e=>e.code==='23514');
    await assert.rejects(()=>as(A,'select public.finish_workout($1,now()+interval \'1 day\',now()+interval \'1 day\',0)',[randomUUID()]),e=>e.code==='23514');
    await as(A,'update public.metricas_diarias set atividade_fisica_minutos=1440');await assert.rejects(()=>finish(A,randomUUID()),e=>e.code==='23514');
    assert.equal((await as(A,'select count(*)::int n from public.treinos_realizados')).rows[0].n,1);
  });
  await check('conclusões distintas somam sem perder atualização',async()=>{
    const results=await Promise.all([finish(B,randomUUID(),60),finish(B,randomUUID(),120)]);
    assert.equal((await as(B,'select atividade_fisica_minutos from public.metricas_diarias')).rows[0].atividade_fisica_minutos,3);assert.equal(results.length,2);
  });
  await check('treino e corrida compartilham a métrica e não substituem um ao outro',async()=>{
    const activity=(await as(B,"insert into public.atividades(user_id,tipo,inicio) values($1,'corrida',$2) returning id",[B,start])).rows[0].id;
    const activitySql='select public.finish_activity($1,$2,500,$3) as result';
    await Promise.all([finish(B,randomUUID(),120),as(B,activitySql,[activity,new Date(now-600000).toISOString(),day])]);
    assert.equal((await as(B,'select atividade_fisica_minutos from public.metricas_diarias')).rows[0].atividade_fisica_minutos,10);
    assert.equal((await as(B,activitySql,[activity,new Date(now-600000).toISOString(),day])).rows[0].result.alreadyCompleted,true);
    assert.equal((await as(B,'select atividade_fisica_minutos from public.metricas_diarias')).rows[0].atividade_fisica_minutos,10);
  });
  console.log(`Treinos realizados SQL: ${passed} verificações, PostgreSQL descartável.`);
}finally{await db.stop();}
