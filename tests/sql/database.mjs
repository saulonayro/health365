import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { mkdir,writeFile } from 'node:fs/promises';
import { temporaryPostgres,readSql } from './temporary-postgres.mjs';
import { harness } from '../harness.mjs';

const database=await temporaryPostgres();
const {admin,connect}=database;
let passed=0;
const cases=[];
const A='10000000-0000-4000-8000-000000000001';
const B='20000000-0000-4000-8000-000000000002';
const C='30000000-0000-4000-8000-000000000003';
async function test(name,fn) {
  try {await fn(); passed++; cases.push(name); console.log(`PASS ${passed}: ${name}`);}
  catch(error) {console.error(`FAIL: ${name}\n${error?.stack || error}`);throw error;}
}
async function as(role,uid,sql,params=[]) {
  const client=await connect();
  try {
    assert.ok(['anon','authenticated','service_role'].includes(role));
    await client.query('begin');
    await client.query(`set local role ${role}`);
    await client.query("select set_config('request.jwt.claim.sub',$1,true)",[uid||'']);
    const result=await client.query(sql,params);
    await client.query('commit');
    return result;
  } catch(error) {await client.query('rollback');throw error;}
  finally {await client.end();}
}
const user=(uid,sql,params)=>as('authenticated',uid,sql,params);
async function rejects(fn,code) {await assert.rejects(fn,error=>{assert.equal(error.code,code,error.message);return true;});}
const metricSql=`insert into public.metricas_diarias(user_id,data,horas_sono,refeicoes_saudaveis,refeicoes_total,atividade_fisica_minutos,agua_ml)
 values($1,$2,$3,$4,$5,$6,$7) on conflict(user_id,data) do update set horas_sono=excluded.horas_sono,refeicoes_saudaveis=excluded.refeicoes_saudaveis,
 refeicoes_total=excluded.refeicoes_total,atividade_fisica_minutos=excluded.atividade_fisica_minutos,agua_ml=excluded.agua_ml returning *`;
const metric=(uid,date,sleep=8,food=2,total=2,exercise=30,water=0)=>user(uid,metricSql,[uid,date,sleep,food,total,exercise,water]);
const sync=async(uid,date)=>(await user(uid,'select public.sync_my_streak($1) as result',[date])).rows[0].result;
async function activity(uid,minutes=10) {
  return (await user(uid,"insert into public.atividades(user_id,tipo,inicio) values($1,'caminhada',now()-make_interval(mins=>$2)) returning id,inicio",[uid,minutes])).rows[0];
}
const finish=async(uid,id,date,seconds=600,distance=1000)=>(await user(uid,
  'select public.finish_activity($1,(select inicio from public.atividades where id=$1)+make_interval(secs=>$2),$3,$4) as result',
  [id,seconds,distance,date])).rows[0].result;
const finishActive=async(uid,id,date,elapsed,active,distance=1000)=>(await user(uid,
  'select public.finish_activity_active($1,(select inicio from public.atividades where id=$1)+make_interval(secs=>$2),$3,$4,$5) as result',
  [id,elapsed,distance,date,active])).rows[0].result;
async function concurrentUnderLock(uid,tasks) {
  // Força sobreposição real: ambas as conexões devem esperar o mesmo advisory lock.
  await admin.query('begin');
  await admin.query('select pg_advisory_xact_lock(hashtextextended($1,365))',[uid]);
  const results=Promise.all(tasks.map(fn=>fn()));
  // Evita rejection não observada durante a inspeção do bloqueio.
  results.catch(()=>{});
  try {
    let waiting=0;
    for(let i=0;i<100;i++) {
      waiting=(await admin.query("select count(*)::int n from pg_stat_activity where application_name='health365-sql-isolated-test' and wait_event='advisory'")).rows[0].n;
      if(waiting>=tasks.length)break;
      await new Promise(resolve=>setTimeout(resolve,20));
      await admin.query('select pg_stat_clear_snapshot()');
    }
    assert.equal(waiting,tasks.length,'Conexões devem sobrepor a espera de lock');
  } finally {await admin.query('commit');}
  return results;
}

try {
  await admin.query(await readSql('tests/sql/platform-fixture.sql'));
  const installer=await readSql('supabase/sql/01-instalar-health365.sql');
  await test('preflight somente leitura aceita ambiente limpo',async()=>{
    const result=await admin.query(await readSql('supabase/sql/00-preflight.sql'));
    const checks=result.find(r=>r.rows[0]?.check_name);
    assert.ok(checks.rows.every(r=>r.pass),JSON.stringify(checks.rows));
  });
  await test('instalador exato compila e executa em PostgreSQL',async()=>{
    const results=await admin.query(installer);
    const summary=results.find(r=>r.rows[0]?.resultado)?.rows[0];
    assert.equal(summary?.tabelas,8);assert.equal(summary?.rls_ativo_em_todas,true);
  });
  await test('migração local adiciona RPCs com duração ativa sem overload nem alterar a base remota',async()=>{
    await admin.query(await readSql('supabase/migrations/20261117000100_activity_background.sql'));
    assert.ok((await admin.query("select to_regprocedure('public.finish_activity_active(uuid,timestamptz,numeric,date,integer)') oid")).rows[0].oid);
    assert.equal((await admin.query("select to_regprocedure('public.finish_activity(uuid,timestamptz,numeric,date,integer)') oid")).rows[0].oid,null);
    assert.equal((await admin.query("select has_function_privilege('anon','public.cancel_activity(uuid)','execute') allowed")).rows[0].allowed,false);
  });
  await test('segunda instalação para sem apagar dados',async()=>{
    await rejects(()=>admin.query(installer),'P0001');await admin.query('rollback');
    assert.equal((await admin.query('select count(*)::int n from public.profiles')).rows[0].n,1);
  });
  await test('backfill de usuário anterior sem métrica fictícia',async()=>{
    assert.equal((await admin.query('select count(*)::int n from public.streaks')).rows[0].n,1);
    assert.equal((await admin.query('select count(*)::int n from public.metricas_diarias')).rows[0].n,0);
  });
  await test('cadastro cria perfil incompleto e streak; nome limitado',async()=>{
    for(const id of [A,B,C])await admin.query('insert into auth.users(id,raw_user_meta_data) values($1,$2)',[id,JSON.stringify({nome:'x'.repeat(200),role:'admin'})]);
    const profile=(await user(A,'select * from public.profiles')).rows;
    assert.equal(profile.length,1);assert.equal(profile[0].nome.length,120);assert.equal(profile[0].perfil_completo,false);
    assert.equal((await user(A,'select * from public.streaks')).rows.length,1);
  });
  await test('nome longo cortado em espaço não pode quebrar o cadastro',async()=>{
    const id=randomUUID();
    await admin.query('insert into auth.users(id,raw_user_meta_data) values($1,$2)',[id,JSON.stringify({nome:'a'.repeat(119)+' '+ 'b'.repeat(100)})]);
    assert.equal((await admin.query('select length(nome) n from public.profiles where id=$1',[id])).rows[0].n,119);
  });
  await test('perfil incompleto bloqueia métricas e streak',async()=>{
    await rejects(()=>metric(A,'2020-01-01'),'23514');await rejects(()=>sync(A,'2020-01-01'),'23514');
  });
  const today=(await admin.query("select to_char(now() at time zone 'America/Sao_Paulo','YYYY-MM-DD') d")).rows[0].d;
  const day=offset=>new Date(Date.parse(today+'T12:00:00Z')+offset*86400000).toISOString().slice(0,10);
  await test('UPSERT de onboarding com retorno de id e meta de água',async()=>{
    for(const id of [A,B]) {
      const result=await user(id,`insert into public.profiles(id,nome,data_nascimento,genero,altura,peso,meta_agua_ml,perfil_completo)
        values($1,'Saulo Teste','2000-01-01','prefiro_nao_dizer',175,70.1,2454,true) on conflict(id) do update set id=excluded.id,nome=excluded.nome,
        data_nascimento=excluded.data_nascimento,genero=excluded.genero,altura=excluded.altura,peso=excluded.peso,meta_agua_ml=excluded.meta_agua_ml,
        perfil_completo=excluded.perfil_completo returning id`,[id]);
      assert.equal(result.rows[0].id,id);
    }
  });
  await test('RLS: A não lê B; B não altera A; anon não lê perfil',async()=>{
    assert.equal((await user(A,'select * from public.profiles where id=$1',[B])).rows.length,0);
    assert.equal((await user(B,"update public.profiles set nome='Ataque' where id=$1 returning id",[A])).rows.length,0);
    await rejects(()=>as('anon',null,'select * from public.profiles'),'42501');
  });
  await test('campos obrigatórios, nascimento futuro e dono imutável',async()=>{
    await rejects(()=>user(A,"update public.profiles set nome='X' where id=$1",[A]),'23514');
    await rejects(()=>user(A,'update public.profiles set data_nascimento=$2 where id=$1',[A,day(1)]),'23514');
    await rejects(()=>user(A,'update public.profiles set id=$2 where id=$1',[A,randomUUID()]),'23514');
    await rejects(()=>user(A,'update public.profiles set criado_em=now() where id=$1',[A]),'42501');
  });
  await test('avatar somente URL do projeto e pasta própria',async()=>{
    const url=`https://qvlrehdgsdlpgjyhllbc.supabase.co/storage/v1/object/public/avatars/${A}/${randomUUID()}.webp`;
    assert.equal((await user(A,'update public.profiles set foto_url=$2 where id=$1 returning foto_url',[A,url])).rows[0].foto_url,url);
    await rejects(()=>user(A,'update public.profiles set foto_url=$2 where id=$1',[A,url.replace(A,B)]),'23514');
    await rejects(()=>user(A,"update public.profiles set foto_url='javascript:alert(1)' where id=$1",[A]),'23514');
  });
  await test('métrica parcial preserva outras áreas e snapshot das metas',async()=>{
    await metric(A,today,7.5,2,3,40,2);
    await user(A,`insert into public.metricas_diarias(user_id,data,horas_sono,qualidade_sono) values($1,$2,8.2,4)
      on conflict(user_id,data) do update set user_id=excluded.user_id,data=excluded.data,horas_sono=excluded.horas_sono,qualidade_sono=excluded.qualidade_sono returning *`,[A,today]);
    const result=(await user(A,'select * from public.metricas_diarias where data=$1',[today])).rows[0];
    assert.equal(result.refeicoes_total,3);assert.equal(result.atividade_fisica_minutos,40);assert.equal(result.agua_ml,2);
    await user(A,'update public.profiles set meta_sono=12 where id=$1',[A]);
    await metric(A,today,8,2,2,30,0);
    assert.equal((await user(A,'select meta_sono_dia from public.metricas_diarias where data=$1',[today])).rows[0].meta_sono_dia,'8.0');
  });
  await test('constraints de métricas, futuro, snapshots protegidos e isolamento',async()=>{
    await rejects(()=>metric(A,today,25),'23514');await rejects(()=>metric(A,today,8,3,2),'23514');
    await rejects(()=>metric(A,day(1)),'23514');
    await rejects(()=>user(A,'update public.metricas_diarias set meta_sono_dia=4'),'42501');
    await rejects(()=>user(A,'update public.metricas_diarias set data=$1',[day(-1)]),'23514');
    assert.equal((await user(B,'select * from public.metricas_diarias')).rows.length,0);
    await rejects(()=>user(B,metricSql,[A,today,8,2,2,30,0]),'23514');
  });
  await test('streak repetido não incrementa; água abaixo da meta não pontua',async()=>{
    const first=await sync(A,today),second=await sync(A,today);
    assert.deepEqual(second,first);assert.equal(first.currentStreak,1);assert.equal(first.progress.agua,0);assert.equal(first.goalsMet,3);
  });
  await test('histórico fora de ordem recompõe sequência e recorde',async()=>{
    for(const n of [-1,-3,-2])await metric(A,day(n),12);
    assert.equal((await sync(A,day(-3))).currentStreak,4);
    assert.equal((await sync(A,day(-2))).longestStreak,4);
    assert.equal((await admin.query('select last_success_date::text d from public.streaks where user_id=$1',[A])).rows[0].d,today);
  });
  await test('correção para zero quebra sequência; recorde reflete histórico corrigido',async()=>{
    await metric(A,day(-1),0,0,0,0,0);
    const result=await sync(A,day(-1));assert.equal(result.currentStreak,1);assert.equal(result.longestStreak,2);
  });
  await test('hoje incompleto mantém ontem; lacuna mais antiga expira',async()=>{
    await metric(B,day(-2));assert.equal((await sync(B,today)).currentStreak,0);
    await metric(B,day(-1));assert.equal((await sync(B,today)).currentStreak,2);
    assert.equal((await sync(B,today)).success,false);
  });
  await test('RPC e streaks bloqueiam anônimo e escrita direta',async()=>{
    await rejects(()=>as('anon',null,'select public.sync_my_streak($1)',[today]),'42501');
    await rejects(()=>as('authenticated',null,'select public.sync_my_streak($1)',[today]),'42501');
    await rejects(()=>sync(A,day(1)),'23514');
    await rejects(()=>user(A,'update public.streaks set current_streak=999'),'42501');
    await rejects(()=>user(A,"insert into public.streak_days values($1,$2,4,true,'{}',now())",[A,today]),'42501');
  });
  await test('hidratação diária pontua a 70% e correção recompõe o streak',async()=>{
    await user(B,'update public.profiles set meta_agua_ml=2000 where id=$1',[B]);
    await metric(B,today,8,0,0,0,1400);
    let result=await sync(B,today);assert.equal(result.progress.agua,0.7);assert.equal(result.success,true);
    await metric(B,today,8,0,0,0,0);
    result=await sync(B,today);assert.equal(result.progress.agua,0);assert.equal(result.success,false);
  });
  await test('atividade iniciada não permite adulterar status nem campos calculados',async()=>{
    await rejects(()=>user(A,"insert into public.atividades(user_id,tipo,inicio,status) values($1,'corrida',now(),'concluida')",[A]),'42501');
    await rejects(()=>user(A,"update public.atividades set status='concluida'"),'42501');
  });
  await test('finalização atômica, resposta repetida e mudança de parâmetro não duplicam crédito',async()=>{
    await metric(A,today,8,2,2,0);
    const a=await activity(A);
    const creditedDate=(await admin.query("select (inicio at time zone 'America/Sao_Paulo')::date::text d from public.atividades where id=$1",[a.id])).rows[0].d;
    const first=await finish(A,a.id,creditedDate);
    assert.equal(first.exerciseMinutesAdded,10);assert.equal(first.alreadyCompleted,false);
    const retry=await finish(A,a.id,day(-100),2,999999);
    assert.equal(retry.exerciseMinutesAdded,10);assert.equal(retry.alreadyCompleted,true);assert.equal(retry.creditedDate,creditedDate);
    assert.equal((await admin.query('select atividade_fisica_minutos n from public.metricas_diarias where user_id=$1 and data=$2',[A,creditedDate])).rows[0].n,10);
  });
  await test('duração ativa controla crédito e pace; duração inválida é recusada',async()=>{
    const a=await activity(A,10),date=(await admin.query("select (inicio at time zone 'America/Sao_Paulo')::date::text d from public.atividades where id=$1",[a.id])).rows[0].d;
    await rejects(()=>finishActive(A,a.id,date,300,301,500),'23514');
    const receipt=await finishActive(A,a.id,date,300,120,500);
    assert.equal(receipt.exerciseMinutesAdded,2);
    const row=(await admin.query('select duracao_segundos,ritmo_medio_seg_km,status from public.atividades where id=$1',[a.id])).rows[0];
    assert.equal(row.status,'concluida');assert.equal(row.duracao_segundos,120);assert.equal(Number(row.ritmo_medio_seg_km),240);
    const retry=await finishActive(A,a.id,date,300,300,900);assert.equal(retry.alreadyCompleted,true);assert.equal(retry.exerciseMinutesAdded,2);
  });
  await test('cancelamento autenticado do dono remove pontos e é idempotente',async()=>{
    const a=await activity(A,5);
    await user(A,"insert into public.atividade_pontos(user_id,atividade_id,registrado_em,latitude,longitude,precisao_metros) values($1,$2,now(),-23.5,-46.6,5)",[A,a.id]);
    await rejects(()=>user(B,'select public.cancel_activity($1)',[a.id]),'42501');
    const first=(await user(A,'select public.cancel_activity($1) result',[a.id])).rows[0].result;
    const second=(await user(A,'select public.cancel_activity($1) result',[a.id])).rows[0].result;
    assert.equal(first.cancelled,true);assert.equal(second.alreadyCancelled,true);
    assert.equal((await admin.query('select status from public.atividades where id=$1',[a.id])).rows[0].status,'cancelada');
    assert.equal((await admin.query('select count(*)::int n from public.atividade_pontos where atividade_id=$1',[a.id])).rows[0].n,0);
  });
  await test('duas conclusões concorrentes da mesma atividade creditam uma vez',async()=>{
    const a=await activity(A,10);
    const date=(await admin.query("select (inicio at time zone 'America/Sao_Paulo')::date::text d from public.atividades where id=$1",[a.id])).rows[0].d;
    const before=(await admin.query('select atividade_fisica_minutos n from public.metricas_diarias where user_id=$1 and data=$2',[A,date])).rows[0]?.n||0;
    const results=await concurrentUnderLock(A,[()=>finish(A,a.id,date),()=>finish(A,a.id,date)]);
    assert.deepEqual(results.map(x=>x.alreadyCompleted).sort(),[false,true]);
    assert.equal(results[0].exerciseMinutesAdded,10);
    assert.equal((await admin.query('select atividade_fisica_minutos n from public.metricas_diarias where user_id=$1 and data=$2',[A,date])).rows[0].n,before+10);
  });
  await test('conclusões de atividades distintas concorrentes não perdem incrementos',async()=>{
    const a=await activity(A,1),b=await activity(A,1);
    const date=(await admin.query("select (inicio at time zone 'America/Sao_Paulo')::date::text d from public.atividades where id=$1",[a.id])).rows[0].d;
    const before=(await admin.query('select atividade_fisica_minutos n from public.metricas_diarias where user_id=$1 and data=$2',[A,date])).rows[0]?.n||0;
    await concurrentUnderLock(A,[()=>finish(A,a.id,date,60,100),()=>finish(A,b.id,date,60,100)]);
    assert.equal((await admin.query('select atividade_fisica_minutos n from public.metricas_diarias where user_id=$1 and data=$2',[A,date])).rows[0].n,before+2);
  });
  await test('limite diário provoca rollback da conclusão inteira',async()=>{
    const a=await activity(A,1);
    const date=(await admin.query("select (inicio at time zone 'America/Sao_Paulo')::date::text d from public.atividades where id=$1",[a.id])).rows[0].d;
    await metric(A,date,8,2,2,1440);
    await rejects(()=>finish(A,a.id,date,60,100),'23514');
    const row=(await admin.query('select status,credito_minutos from public.atividades where id=$1',[a.id])).rows[0];
    assert.equal(row.status,'em_andamento');assert.equal(row.credito_minutos,0);
    await metric(A,date,8,2,2,0);assert.equal((await finish(A,a.id,date,60,100)).exerciseMinutesAdded,1);
  });
  await test('atividade alheia, data incorreta, duração inválida e cancelada são recusadas',async()=>{
    const a=await activity(A,1);
    await rejects(()=>finish(B,a.id,today),'42501');
    await rejects(()=>finish(A,a.id,day(1),60,0),'23514');
    await rejects(()=>finish(A,a.id,today,-1,0),'23514');
    await rejects(()=>finish(A,a.id,today,86401,0),'23514');
    await admin.query("update public.atividades set status='cancelada' where id=$1",[a.id]);
    await rejects(()=>finish(A,a.id,today,60,0),'23514');
  });
  await test('GPS com conflito repetido, FK de dono e coordenadas inválidas',async()=>{
    const a=await activity(A,0);
    const sql=`insert into public.atividade_pontos(atividade_id,user_id,registrado_em,latitude,longitude)
      values($1,$2,$3,-23,-46) on conflict(atividade_id,registrado_em) do nothing`;
    await user(A,sql,[a.id,A,a.inicio]);await user(A,sql,[a.id,A,a.inicio]);
    assert.equal((await user(A,'select * from public.atividade_pontos where atividade_id=$1',[a.id])).rows.length,1);
    await rejects(()=>user(B,sql,[a.id,B,a.inicio]),'23514');
    await rejects(()=>user(A,sql.replace('-23,-46','91,-46'),[a.id,A,new Date()]),'23514');
    await finish(A,a.id,today,0,0);
    await rejects(()=>user(A,sql,[a.id,A,new Date()]),'23514');
    assert.equal((await user(B,'select * from public.atividade_pontos')).rows.length,0);
  });
  await test('push: UPSERT próprio; reserva administrativa não editável pelo cliente',async()=>{
    const sql=`insert into public.push_subscriptions(user_id,endpoint,p256dh,auth,reminder_time,timezone,enabled)
      values($1,$2,$3,$4,'20:00','America/Sao_Paulo',true) on conflict(endpoint) do update set user_id=excluded.user_id,
      endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth=excluded.auth,reminder_time=excluded.reminder_time,timezone=excluded.timezone,enabled=excluded.enabled returning id`;
    const values=[A,'https://push.example.invalid/subscription','A'.repeat(87),'B'.repeat(22)];
    await user(A,sql,values);await user(A,sql,values);
    await rejects(()=>user(B,sql,[B,...values.slice(1)]),'42501');
    await rejects(()=>user(A,'update public.push_subscriptions set last_notified_date=$1',[today]),'42501');
    await rejects(()=>user(A,"update public.push_subscriptions set timezone='Invalido/Teste'"),'23514');
    assert.equal((await user(B,'select * from public.push_subscriptions')).rows.length,0);
    const reserve=()=>as('service_role',null,`update public.push_subscriptions set last_notified_date=$1
      where enabled and(last_notified_date is null or last_notified_date<>$1) returning id`,[today]);
    const results=await Promise.all([reserve(),reserve()]);assert.equal(results.reduce((n,r)=>n+r.rowCount,0),1);
  });
  await test('contato só aceita gravação do backend e bloqueia escrita/leitura de clientes',async()=>{
    const sql="insert into public.contact_messages(nome,email,mensagem) values('Saulo',$1,'Mensagem de teste válida.')";
    await rejects(()=>as('anon',null,sql,['saulo@example.com']),'42501');
    await rejects(()=>user(A,sql,['saulo@example.com']),'42501');
    await as('service_role',null,sql,['saulo@example.com']);
    for(const email of ['sem-arroba','saulo @example.com','saulo@example.com\n','saulo@example'])await rejects(()=>as('service_role',null,sql,[email]),'23514');
    await rejects(()=>as('anon',null,'select * from public.contact_messages'),'42501');
    await rejects(()=>user(A,'select * from public.contact_messages'),'42501');
    await rejects(()=>as('anon',null,"insert into public.contact_messages(nome,email,mensagem,status) values('Saulo','s@x.com','Mensagem de teste','lido')"),'42501');
  });
  await test('Storage SQL: bucket público, metadata própria, escrita alheia bloqueada',async()=>{
    const name=`${A}/${randomUUID()}.png`;
    await user(A,"insert into storage.objects(bucket_id,name) values('avatars',$1)",[name]);
    await rejects(()=>user(B,"insert into storage.objects(bucket_id,name) values('avatars',$1)",[`${A}/${randomUUID()}.jpg`]),'42501');
    assert.equal((await user(B,'select * from storage.objects')).rows.length,0);
    assert.equal((await as('anon',null,'select * from storage.objects')).rows.length,0);
    assert.equal((await user(B,'delete from storage.objects where name=$1 returning id',[name])).rowCount,0);
    const bucket=(await admin.query("select * from storage.buckets where id='avatars'")).rows[0];
    assert.equal(bucket.public,true);assert.equal(bucket.file_size_limit,'5242880');assert.deepEqual(bucket.allowed_mime_types,['image/jpeg','image/png','image/webp']);
  });
  await test('catálogo: 8 tabelas com RLS; sem definer público; triggers inacessíveis',async()=>{
    const tables=(await admin.query("select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'")).rows;
    assert.equal(tables.length,8);assert.ok(tables.every(t=>t.relrowsecurity));
    assert.equal((await admin.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef")).rows[0].n,0);
    assert.equal((await admin.query("select has_function_privilege('authenticated','health365_private.handle_new_user()','execute') b")).rows[0].b,false);
    assert.equal((await admin.query("select has_function_privilege('anon','health365_private.finish_activity(uuid,timestamptz,numeric,date)','execute') b")).rows[0].b,false);
  });
  await test('SQL de conferência do navegador executa e todos os checks passam',async()=>{
    const result=await admin.query(await readSql('supabase/sql/02-verificar-estrutura.sql'));
    const checks=result.find(r=>r.rows[0]?.check_name);
    assert.ok(checks.rows.every(r=>r.pass),JSON.stringify(checks.rows));
  });
  await test('zero segundos e fração de minuto não recebem crédito artificial',async()=>{
    for(const seconds of [0,29,59]) {
      const a=await activity(A,1);
      const date=(await admin.query("select (inicio at time zone 'America/Sao_Paulo')::date::text d from public.atividades where id=$1",[a.id])).rows[0].d;
      assert.equal((await finish(A,a.id,date,seconds,0)).exerciseMinutesAdded,0);
    }
  });
  await test('streak e gravação de métricas concorrentes convergem sem deadlock',async()=>{
    await concurrentUnderLock(B,[()=>metric(B,today,8,2,2,30,0),()=>sync(B,today)]);
    assert.equal((await sync(B,today)).success,true);
  });
  await test('NaN, infinity e campos fora dos limites não entram nas métricas',async()=>{
    // Infinity é recusado pelo tipo numeric(3,1), antes da CHECK; NaN e -1 pela CHECK.
    for(const [sleep,code] of [['NaN','23514'],['Infinity','22003'],[-1,'23514']])
      await rejects(()=>metric(A,today,sleep),code);
    for(const [field,value] of [['qualidade_sono',6],['atividade_fisica_minutos',1441],['agua_ml',15001],['refeicoes_total',21]])
      await rejects(()=>user(A,`update public.metricas_diarias set ${field}=$1 where data=$2`,[value,today]),'23514');
    await rejects(()=>metric(A,'infinity'),'23514');
  });
  await test('todos os dados privados negados para anon',async()=>{
    for(const table of ['profiles','metricas_diarias','streaks','streak_days','atividades','atividade_pontos','push_subscriptions','contact_messages'])
      await rejects(()=>as('anon',null,`select * from public.${table}`),'42501');
    await rejects(()=>as('anon',null,'select public.finish_activity($1,now(),0,current_date)',[randomUUID()]),'42501');
  });
  await test('contato autenticado não pode se passar por outro usuário',async()=>{
    await rejects(()=>user(A,"insert into public.contact_messages(user_id,nome,email,mensagem) values($1,'Teste','t@x.com','Mensagem de teste válida')",[B]),'42501');
  });
  await test('fuso do perfil determina hoje, não o timezone da sessão SQL',async()=>{
    await admin.query("update public.profiles set timezone='Pacific/Kiritimati' where id=$1",[B]);
    const localDay=(await admin.query("select to_char(now() at time zone 'Pacific/Kiritimati','YYYY-MM-DD') d")).rows[0].d;
    await metric(B,localDay);assert.equal((await sync(B,localDay)).success,true);
    await rejects(()=>user(B,"update public.profiles set timezone='Invalido/Teste' where id=$1",[B]),'42501');
    await admin.query("update public.profiles set timezone='America/Sao_Paulo' where id=$1",[B]);
  });
  await test('instalador recusa função desconhecida/bucket/policy/tabela sem modificar o ambiente',async()=>{
    await admin.query('create database health365_safety_test');
    const safety=await connect('health365_safety_test');
    try {
      const fixture=(await readSql('tests/sql/platform-fixture.sql')).replace(/^create role .*;$/gm,'');
      await safety.query(fixture);
      const hazards=[
        ["create function public.rls_auto_enable() returns void language plpgsql security definer as $$ begin null; end; $$;",'drop function public.rls_auto_enable()'],
        ["insert into storage.buckets(id,name) values('avatars','avatars')","delete from storage.buckets where id='avatars'"],
        ["create policy unknown_access on storage.objects for select using(true)",'drop policy unknown_access on storage.objects'],
        ['create table public.preexisting(id integer)','drop table public.preexisting'],
        ['alter table storage.objects disable row level security','alter table storage.objects enable row level security']
      ];
      for(const [setup,cleanup] of hazards) {
        await safety.query(setup);
        await rejects(()=>safety.query(installer),'P0001');await safety.query('rollback');
        assert.equal((await safety.query("select to_regclass('public.profiles') as obj")).rows[0].obj,null);
        assert.equal((await safety.query('select count(*)::int n from auth.users')).rows[0].n,1);
        // Remove SOMENTE o objeto sintético deste teste, neste cluster descartável.
        await safety.query(cleanup);
      }
    } finally {await safety.end();}
  });
  await test('remoção do usuário sintético faz cascade em seus dados, não nos de outro',async()=>{
    await admin.query('delete from auth.users where id=$1',[A]);
    for(const table of ['metricas_diarias','streaks','streak_days','atividades','atividade_pontos','push_subscriptions'])
      assert.equal((await admin.query(`select count(*)::int n from public.${table} where user_id=$1`,[A])).rows[0].n,0);
    assert.equal((await user(B,'select * from public.profiles')).rows.length,1);
  });
  await test('identidade de conta excluída não pode gravar nem listar metadados de avatar',async()=>{
    // A já foi removida de auth.users; simula token ainda válido usando seu antigo sub.
    await rejects(()=>user(A,"insert into storage.objects(bucket_id,name) values('avatars',$1)",[`${A}/${randomUUID()}.png`]),'42501');
    assert.equal((await user(A,'select * from storage.objects')).rows.length,0);
    assert.equal((await user(A,"update storage.objects set metadata='{}' returning id")).rowCount,0);
    assert.equal((await user(A,'delete from storage.objects returning id')).rowCount,0);
  });
  await test('nome de avatar exige UUID com separadores; upload próprio válido permanece permitido',async()=>{
    const invalid=`${B}/${'a'.repeat(36)}.png`;
    await rejects(()=>user(B,"insert into storage.objects(bucket_id,name) values('avatars',$1)",[invalid]),'42501');
    await rejects(()=>user(B,'update public.profiles set foto_url=$1 where id=$2',[
      `https://qvlrehdgsdlpgjyhllbc.supabase.co/storage/v1/object/public/avatars/${invalid}`,B]),'23514');
    const name=`${B}/${randomUUID()}.webp`;
    await user(B,"insert into storage.objects(bucket_id,name) values('avatars',$1)",[name]);
    assert.equal((await user(B,'select * from storage.objects where name=$1',[name])).rows.length,1);
    await rejects(()=>user(B,'update storage.objects set name=$1 where name=$2',[invalid,name]),'42501');
    assert.equal((await user(B,'delete from storage.objects where name=$1 returning id',[name])).rowCount,1);
  });
  await test('payload completo do JavaScript de onboarding é aceito com grants por coluna',async()=>{
    const id=randomUUID();
    await admin.query('insert into auth.users(id) values($1)',[id]);
    const data=harness('onboarding').context.Health365Data;
    const payload={id,...data.profilePayload({nome:'Perfil Contrato',data_nascimento:'2001-05-06',genero:'outro',
      altura:170,peso:68.7,meta_sono:8.5,meta_alimentacao:80,meta_exercicio_minutos:45,meta_agua_ml:2405,
      tipo_sanguineo:'ab_plus',cidade:'São Paulo',bio:'Dados fictícios para teste.'})};
    const columns=Object.keys(payload);
    assert.ok(columns.every(name=>/^[a-z_]+$/.test(name)));
    const sql=`insert into public.profiles(${columns.join(',')}) values(${columns.map((_,i)=>'$'+(i+1)).join(',')})
      on conflict(id) do update set ${columns.map(name=>`${name}=excluded.${name}`).join(',')} returning *`;
    const saved=(await user(id,sql,Object.values(payload))).rows[0];
    assert.equal(saved.perfil_completo,true);assert.equal(saved.tipo_sanguineo,'ab_plus');assert.equal(saved.peso,'68.7');
    assert.throws(()=>data.metricPayload('alimentacao',3,0,4),/calorias/);
    const metrics=[['sono',7.5,4,0],['exercicio',55,0,0],['agua',1800,0,0]];
    for(const args of metrics) {
      const metricBody={user_id:id,data:today,...data.metricPayload(...args)};
      const keys=Object.keys(metricBody);
      assert.ok(keys.every(name=>/^[a-z_]+$/.test(name)));
      await user(id,`insert into public.metricas_diarias(${keys.join(',')}) values(${keys.map((_,i)=>'$'+(i+1)).join(',')})
        on conflict(user_id,data) do update set ${keys.map(name=>`${name}=excluded.${name}`).join(',')} returning *`,Object.values(metricBody));
    }
    const savedMetric=(await user(id,'select * from public.metricas_diarias where data=$1',[today])).rows[0];
    assert.equal(savedMetric.horas_sono,'7.5');assert.equal(savedMetric.qualidade_sono,4);
    assert.equal(savedMetric.refeicoes_saudaveis,0);assert.equal(savedMetric.refeicoes_total,0);
    assert.equal(savedMetric.atividade_fisica_minutos,55);assert.equal(savedMetric.agua_ml,1800);
  });
  await test('atualização incremental adiciona hidratação sem apagar dados sociais',async()=>{
    await admin.query('create database health365_hydration_upgrade_test');
    const upgrade=await connect('health365_hydration_upgrade_test');
    try {
      const fixture=(await readSql('tests/sql/platform-fixture.sql')).replace(/^create role .*;$/gm,'');
      await upgrade.query(fixture);
      await upgrade.query(await readSql('tests/sql/hydration-legacy-fixture.sql'));
      await upgrade.query('insert into auth.users(id) values($1)',[A]);
      await upgrade.query(`insert into public.profiles(id,nome,peso,perfil_completo,meta_social)
        values($1,'Legado',70.1,true,9)`,[A]);
      await upgrade.query(`insert into public.metricas_diarias(user_id,data,interacoes_sociais,meta_sono_dia,
        meta_alimentacao_dia,meta_exercicio_dia,meta_social_dia) values($1,current_date,4,8,90,30,9)`,[A]);
      await upgrade.query(await readSql('supabase/sql/03-atualizar-hidratacao.sql'));
      const profileRow=(await upgrade.query('select meta_social,meta_agua_ml from public.profiles where id=$1',[A])).rows[0];
      const metricRow=(await upgrade.query('select interacoes_sociais,agua_ml,meta_social_dia,meta_agua_ml_dia from public.metricas_diarias where user_id=$1',[A])).rows[0];
      assert.equal(profileRow.meta_social,9);assert.equal(profileRow.meta_agua_ml,2454);
      assert.equal(metricRow.interacoes_sociais,4);assert.equal(metricRow.meta_social_dia,9);
      assert.equal(metricRow.agua_ml,0);assert.equal(metricRow.meta_agua_ml_dia,2454);
      assert.equal((await upgrade.query("select has_column_privilege('authenticated','public.profiles','meta_agua_ml','INSERT,UPDATE') ok")).rows[0].ok,true);
      assert.equal((await upgrade.query("select has_column_privilege('authenticated','public.metricas_diarias','agua_ml','INSERT,UPDATE') ok")).rows[0].ok,true);
      await upgrade.query('begin');
      await upgrade.query('set local role authenticated');
      await upgrade.query("select set_config('request.jwt.claim.sub',$1,true)",[A]);
      const result=(await upgrade.query('select health365_private.sync_my_streak(current_date) value')).rows[0].value;
      await upgrade.query('commit');
      assert.equal(result.progress.agua,0);assert.equal(result.goalsMet,0);
    } finally {await upgrade.end();}
  });
  await mkdir(new URL('../artifacts/',import.meta.url),{recursive:true});
  await writeFile(new URL('../artifacts/sql-results.json',import.meta.url),JSON.stringify({
    executedAt:new Date().toISOString(),engine:database.version,sqlSha256:createHash('sha256').update(installer).digest('hex'),
    passed,cases,hostedSupabaseTested:false,platformStubs:['auth.users','auth.uid','storage.buckets','storage.objects'],
    concurrency:'Independent connections, overlap verified through pg_stat_activity advisory lock waits'
  },null,2)+'\n');
  console.log(`\n${passed} testes SQL PASS. Auth/Storage HTTP/PostgREST reais NÃO foram testados.`);
} finally {
  await database.stop();
  console.log('Cluster temporário parado e removido; nenhum dado real foi usado.');
}
