import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {temporaryPostgres,readSql} from './temporary-postgres.mjs';
const extension=await readSql('supabase/sql/18-sequencia-restauracao.sql');
const db=await temporaryPostgres(),A=randomUUID(),B=randomUUID();let passed=0;
async function as(uid,sql,params=[],role='authenticated',aal='aal1'){
 const c=await db.connect();try{await c.query('begin');await c.query(`set local role ${role}`);await c.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.aal',$2,true)",[uid||'',aal]);const r=await c.query(sql,params);await c.query('commit');return r;}catch(e){await c.query('rollback');throw e;}finally{await c.end();}
}
const check=async(name,fn)=>{await fn();console.log(`PASS ${++passed}: ${name}`);};
try{
 await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
 await db.admin.query(`create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),created_at timestamptz not null default now(),refreshed_at timestamp,user_agent text,not_after timestamptz,ip inet,refresh_token_hmac_key text);create table auth.refresh_tokens(id bigint generated always as identity primary key,session_id uuid references auth.sessions(id) on delete cascade,token text);create table auth.mfa_factors(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),status text);create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal',coalesce(nullif(current_setting('request.jwt.claim.aal',true),''),'aal1'),'session_id',nullif(current_setting('request.jwt.claim.sub',true),''));$$;grant execute on function auth.jwt() to authenticated;`);
 for(const file of ['01-instalar-health365.sql','04-prisma.sql','06-prisma-retention.sql','07-treinos-semanais.sql','08-treinos-realizados.sql','09-carga-treinos.sql','10-calorias-refeicoes.sql','11-relogio-wear-os.sql','13-prisma-memoria-revisavel.sql','14-conta-privacidade.sql','16-sessoes-da-conta.sql']){await db.admin.query(await readSql('supabase/sql/'+file));if(file==='10-calorias-refeicoes.sql')await db.admin.query(await readSql('supabase/migrations/20261015213343_unify_nutrition.sql'));}
 await db.admin.query(extension);
 for(const id of [A,B]){await db.admin.query('insert into auth.users(id) values($1)',[id]);await db.admin.query('insert into auth.sessions(id,user_id) values($1,$1)',[id]);await as(id,"update public.profiles set nome='Teste',data_nascimento='2000-01-01',genero='outro',altura=175,peso=70,perfil_completo=true where id=$1",[id]);}
 const today=(await db.admin.query("select (now() at time zone 'America/Sao_Paulo')::date::text d")).rows[0].d;
 const day=n=>{const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 const month=today.slice(0,7)+'-01',op=randomUUID();
 const sync=(id=A)=>as(id,'select public.sync_my_streak($1) v',[today]).then(r=>r.rows[0].v);
 const restore=(operation=op,date=day(-1),period=month,id=A)=>as(id,'select public.restore_my_streak($1,$2,$3) v',[operation,date,period]).then(r=>r.rows[0].v);
 const metric=(date,id=A)=>as(id,'insert into public.metricas_diarias(user_id,data,horas_sono,atividade_fisica_minutos) values($1,$2,8,30)',[id,date]);
 await check('new account has three free monthly uses, no frozen mascot or automatic consumption',async()=>{const r=await sync();assert.equal(r.recovery.remaining,3);assert.equal(r.recovery.mascot,'ready');assert.equal(r.recovery.eligibleDate,null);assert.equal(r.currentStreak,0);});
 await check('one missed yesterday is recoverable; no multi-day or future repair',async()=>{for(const n of [-5,-4,-3])await metric(day(n));assert.equal((await sync()).recovery.eligibleDate,null);await metric(day(-2));const r=await sync();assert.equal(r.recovery.mascot,'frozen');assert.equal(r.recovery.eligibleDate,day(-1));for(const date of [today,day(1),day(-2)])await assert.rejects(()=>restore(randomUUID(),date),e=>e.code==='23514');await assert.rejects(()=>restore(randomUUID(),day(-1),'2000-01-01'),e=>e.code==='23514');});
 await check('restoration bridges one day without inventing metrics, goals or an extra earned day',async()=>{const before=(await as(A,'select * from public.metricas_diarias order by data')).rows;const r=await restore();assert.equal(r.confirmed,true);assert.equal(r.currentStreak,4);assert.equal(r.success,false);assert.equal(r.goalsMet,0);assert.equal(r.recovery.remaining,2);assert.equal(r.recovery.mascot,'active');assert.ok(r.recovery.restoredDates.includes(day(-1)));assert.deepEqual((await as(A,'select * from public.metricas_diarias order by data')).rows,before);assert.equal((await as(A,'select success from public.streak_days where data=$1 and success',[day(-1)])).rowCount,0);});
 await check('retry and concurrent tabs spend at most one use for the same missed day',async()=>{for(const r of await Promise.all([restore(),restore(),restore(randomUUID()),restore(randomUUID())])){assert.equal(r.confirmed,true);assert.equal(r.recovery.remaining,2);}assert.equal((await db.admin.query('select count(*)::int n from health365_private.streak_restorations where user_id=$1',[A])).rows[0].n,1);await assert.rejects(()=>restore(op,day(-2)),e=>e.code==='23514');});
 await check('new real success increases streak and thaws without needing another restoration',async()=>{await metric(today);const r=await sync();assert.equal(r.currentStreak,5);assert.equal(r.success,true);assert.equal(r.recovery.mascot,'active');assert.equal(r.recovery.remaining,2);await metric(today,B);assert.equal((await sync(B)).recovery.mascot,'active');});
 await check('third monthly use is final; prior-month usage does not accumulate or reduce this month',async()=>{await metric(day(-2),B);const previous=new Date(month+'T12:00:00Z');previous.setUTCMonth(previous.getUTCMonth()-1);const old=previous.toISOString().slice(0,10);for(let i=0;i<3;i++)await db.admin.query('insert into health365_private.streak_restorations(user_id,operation_id,recovered_date,charged_month,slot) values($1,$2,$3,$4,$5)',[B,randomUUID(),day(-90-i),old,i+1]);assert.equal((await sync(B)).recovery.remaining,3);for(let i=0;i<3;i++)await db.admin.query('insert into health365_private.streak_restorations(user_id,operation_id,recovered_date,charged_month,slot) values($1,$2,$3,$4,$5)',[B,randomUUID(),day(-60-i),month,i+1]);assert.equal((await sync(B)).recovery.remaining,0);await assert.rejects(()=>restore(randomUUID(),day(-1),month,B),e=>e.code==='54000');});
 await check('last available slot is safe across tabs and new records are exported only to their owner',async()=>{
  await db.admin.query('delete from health365_private.streak_restorations where user_id=$1 and charged_month=$2 and slot=3',[B,month]);
  const results=await Promise.all([restore(randomUUID(),day(-1),month,B),restore(randomUUID(),day(-1),month,B)]);
  assert.ok(results.every(r=>r.confirmed&&r.recovery.remaining===0));
  assert.equal((await db.admin.query('select count(*)::int n from health365_private.streak_restorations where user_id=$1 and charged_month=$2',[B,month])).rows[0].n,3);
  const a=(await as(A,'select public.export_my_data() v')).rows[0].v,b=(await as(B,'select public.export_my_data() v')).rows[0].v;
  assert.equal(a.data.streak_restorations.length,1);assert.equal(b.data.streak_restorations.length,6);assert.equal(a.owner,A);assert.equal(b.owner,B);
  assert.ok(a.data.streak_restorations.every(r=>!('operation_id'in r)&&!('user_id'in r)));
  await assert.rejects(()=>as(A,'select health365_private.export_metrics_v1()'),e=>e.code==='42501');
 });
 await check('civil day and monthly renewal follow the profile timezone, not the device',async()=>{
  // Fuso é coluna controlada pelo servidor; preparar o cenário não amplia o grant do cliente.
  await db.admin.query("update public.profiles set timezone='Pacific/Kiritimati' where id=$1",[B]);
  const t=(await db.admin.query("select (now() at time zone 'Pacific/Kiritimati')::date::text d")).rows[0].d;
  const r=await sync(B);assert.equal(r.recovery.today,t);assert.equal(r.recovery.month,t.slice(0,7)+'-01');
  const next=new Date(t.slice(0,7)+'-01T12:00:00Z');next.setUTCMonth(next.getUTCMonth()+1);assert.equal(r.recovery.renewsOn,next.toISOString().slice(0,10));
 });
 await check('ownership, direct writes, anonymous, MFA and revoked session stay protected',async()=>{await assert.rejects(()=>as(null,'select public.restore_my_streak($1,$2,$3)',[randomUUID(),day(-1),month],'anon'),e=>e.code==='42501');await assert.rejects(()=>as(A,'select * from health365_private.streak_restorations'),e=>e.code==='42501');await assert.rejects(()=>as(A,'insert into health365_private.streak_restorations(user_id) values($1)',[A]),e=>e.code==='42501');await db.admin.query("insert into auth.mfa_factors(user_id,status) values($1,'verified')",[A]);await assert.rejects(()=>sync(),e=>e.code==='42501');await assert.rejects(()=>restore(),e=>e.code==='42501');await db.admin.query('delete from auth.sessions where user_id=$1',[B]);await assert.rejects(()=>sync(B),e=>e.code==='42501');});
 console.log(`Restauração SQL: ${passed} grupos em banco descartável; nenhuma conta real.`);
}finally{await db.stop();}
