import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {temporaryPostgres,readSql} from './temporary-postgres.mjs';
// Cluster descartável: nunca acessa .env, contas ou métricas reais.
const db=await temporaryPostgres(),A=randomUUID(),B=randomUUID();let passed=0;
const check=async(name,fn)=>{await fn();console.log(`PASS ${++passed}: ${name}`);};
async function as(uid,sql,params=[],role='authenticated') {
  const c=await db.connect();try {await c.query('begin');await c.query(`set local role ${role}`);await c.query("select set_config('request.jwt.claim.sub',$1,true)",[uid||'']);const r=await c.query(sql,params);await c.query('commit');return r;}catch(e){await c.query('rollback');throw e;}finally{await c.end();}
}
const sync=date=>as(A,'select public.sync_my_streak($1) result',[date]).then(r=>r.rows[0].result);
const metric=(date,sleep=5.6,exercise=21,water=0,food=0)=>as(A,`insert into public.metricas_diarias(user_id,data,horas_sono,atividade_fisica_minutos,agua_ml,refeicoes_total,refeicoes_saudaveis)
 values($1,$2,$3,$4,$5,$6,$6) on conflict(user_id,data) do update set horas_sono=excluded.horas_sono,atividade_fisica_minutos=excluded.atividade_fisica_minutos,agua_ml=excluded.agua_ml,refeicoes_total=excluded.refeicoes_total,refeicoes_saudaveis=excluded.refeicoes_saudaveis`,[A,date,sleep,exercise,water,food]);
try {
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
  await db.admin.query(await readSql('supabase/sql/01-instalar-health365.sql'));
  await db.admin.query(await readSql('supabase/sql/10-calorias-refeicoes.sql'));
  await db.admin.query(await readSql('supabase/migrations/20261015213343_unify_nutrition.sql'));
  for(const id of [A,B]){await db.admin.query('insert into auth.users(id) values($1)',[id]);await as(id,"update public.profiles set nome='Teste sequência',data_nascimento='2000-01-01',genero='outro',altura=175,peso=70,meta_agua_ml=2000,perfil_completo=true where id=$1",[id]);}
  const today=(await db.admin.query("select to_char(now() at time zone 'America/Sao_Paulo','YYYY-MM-DD') as data_key")).rows[0].data_key;
  const day=offset=>{const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);};
  await check('alimentação antiga e calorias não contam como meta da sequência',async()=>{
    await metric(today,8,0,0,4);const r=await sync(today);assert.equal(r.ruleVersion,2);assert.equal(r.goalCount,3);assert.equal(r.goalsMet,1);assert.equal(r.success,false);assert.equal(r.currentStreak,0);assert.equal(Object.hasOwn(r.progress,'alimentacao'),false);
  });
  await check('70% é o limite real: valor abaixo não atinge, valor exato atinge',async()=>{
    await metric(today,5.6,20,1399);assert.equal((await sync(today)).success,false);
    await metric(today,5.6,20,1400);const r=await sync(today);assert.equal(r.goalsMet,2);assert.equal(r.success,true);assert.equal(r.currentStreak,1);
  });
  await check('repetição e concorrência não incrementam o mesmo dia',async()=>{
    const rows=await Promise.all(Array.from({length:5},()=>sync(today)));for(const r of rows)assert.equal(r.currentStreak,1);
    assert.equal((await as(A,'select * from public.streak_days where data=$1',[today])).rowCount,1);
  });
  await check('dias consecutivos e recorde são recompostos pelo histórico, não por chamadas',async()=>{
    for(const offset of [-5,-4,-3,-1])await metric(day(offset));const r=await sync(today);assert.equal(r.currentStreak,2);assert.equal(r.longestStreak,3);
  });
  await check('correção desfaz a conquista indevida sem apagar os registros',async()=>{
    await metric(day(-1),0,0,0);const r=await sync(today);assert.equal(r.currentStreak,1);assert.equal(r.longestStreak,3);
    assert.equal((await as(A,'select * from public.metricas_diarias where data=$1',[day(-1)])).rowCount,1);
  });
  await check('dia vazio não soma; sequência continua válida se o último sucesso foi ontem',async()=>{
    await metric(today,0,0,0);await metric(day(-1));const r=await sync(today);assert.equal(r.success,false);assert.equal(r.currentStreak,1);
  });
  await check('sem sucesso hoje ou ontem a sequência atual zera, mas conserva o recorde',async()=>{
    await metric(day(-1),0,0,0);const r=await sync(today);assert.equal(r.currentStreak,0);assert.equal(r.longestStreak,3);
  });
  await check('futuro, anônimo, escrita direta e acesso entre contas são bloqueados',async()=>{
    await assert.rejects(()=>sync(day(1)),e=>e.code==='23514');
    await assert.rejects(()=>as(null,'select public.sync_my_streak($1)',[today],'anon'),e=>e.code==='42501');
    await assert.rejects(()=>as(A,'update public.streaks set current_streak=999'),e=>e.code==='42501');
    assert.equal((await as(B,'select * from public.streak_days')).rowCount,0);
  });
  console.log(`Sequência SQL: ${passed} verificações em banco descartável.`);
}finally{await db.stop();}
