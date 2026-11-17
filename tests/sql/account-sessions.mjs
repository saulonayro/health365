import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {temporaryPostgres,readSql} from './temporary-postgres.mjs';
const db=await temporaryPostgres(),A=randomUUID(),B=randomUUID(),SA=randomUUID(),SB=randomUUID(),OTHER=randomUUID();let passed=0;
async function check(name,fn){await fn();console.log(`PASS ${++passed}: ${name}`);}
async function as(uid,session,sql,args=[],aal='aal1',role='authenticated'){
  const c=await db.connect();try{await c.query('begin');await c.query(`set local role ${role}`);await c.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.session_id',$2,true),set_config('request.jwt.claim.aal',$3,true)",[uid||'',session||'',aal]);const result=await c.query(sql,args);await c.query('commit');return result;}catch(error){await c.query('rollback');throw error;}finally{await c.end();}
}
const list=async(uid=A,session=SA,offset=0,aal='aal1')=>(await as(uid,session,'select public.list_my_sessions($1) v',[offset],aal)).rows[0].v;
try{
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
  // Emula somente o contrato SQL documentado do Auth; não emula JWT/HTTP.
  await db.admin.query(`create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),created_at timestamptz not null default now(),refreshed_at timestamp,user_agent text,not_after timestamptz,ip inet,refresh_token_hmac_key text);
    create table auth.refresh_tokens(id bigint generated always as identity primary key,session_id uuid references auth.sessions(id) on delete cascade,token text);
    create table auth.mfa_factors(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),status text);
    create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal',coalesce(nullif(current_setting('request.jwt.claim.aal',true),''),'aal1'),'session_id',nullif(current_setting('request.jwt.claim.session_id',true),''));$$;
    grant execute on function auth.jwt() to authenticated;`);
  for(const file of ['01-instalar-health365.sql','04-prisma.sql','06-prisma-retention.sql','07-treinos-semanais.sql','08-treinos-realizados.sql','09-carga-treinos.sql','10-calorias-refeicoes.sql','11-relogio-wear-os.sql','13-prisma-memoria-revisavel.sql','14-conta-privacidade.sql'])await db.admin.query(await readSql('supabase/sql/'+file));
  for(const id of [A,B])await db.admin.query('insert into auth.users(id) values($1)',[id]);
  for(const [id,owner] of [[SA,A],[OTHER,A],[SB,B]])await db.admin.query("insert into auth.sessions(id,user_id,user_agent,ip,refresh_token_hmac_key) values($1,$2,'Mozilla/5.0 Chrome/140.0','192.0.2.1','segredo-ficticio')",[id,owner]);
  await check('extensão preserva Auth e ativa leitura mínima por dono, sem privilégios diretos',async()=>{
    await db.admin.query(await readSql('supabase/sql/16-sessoes-da-conta.sql'));
    const value=await list();assert.equal(value.total,2);assert.equal(value.owner,A);assert.equal(value.currentSession,SA);assert.equal(value.sessions[0].id,SA);
    assert.equal((await list(B,SB)).total,1);assert.ok(value.sessions.every(row=>![SB,B].includes(row.id)));
    for(const row of value.sessions)assert.deepEqual(Object.keys(row).sort(),['id','current','createdAt','refreshedAt','userAgent','deviceKind'].sort());
    assert.ok(!JSON.stringify(value).includes('segredo-ficticio'));assert.ok(!JSON.stringify(value).includes('192.0.2.1'));
    await assert.rejects(()=>as(A,SA,'select * from auth.sessions'),e=>e.code==='42501');
    await assert.rejects(()=>as(A,SA,'delete from auth.sessions'),e=>e.code==='42501');
    assert.equal((await as(A,SA,'select public.account_capabilities() v')).rows[0].v.sessionsVersion,1);
  });
  await check('sessão alheia, ausente, expirada, claim inválido e anônimo não listam metadados',async()=>{
    for(const sid of [SB,null,'não-uuid',randomUUID()])await assert.rejects(()=>list(A,sid),e=>e.code==='42501');
    const expired=randomUUID();await db.admin.query("insert into auth.sessions(id,user_id,not_after) values($1,$2,now()-interval '1 second')",[expired,A]);
    await assert.rejects(()=>list(A,expired),e=>e.code==='42501');assert.equal((await list()).total,2);
    await assert.rejects(()=>as(null,null,'select public.list_my_sessions()',[],'aal2','anon'),e=>e.code==='42501');
  });
  await check('fator confirmado exige AAL2 também para listar sessões',async()=>{
    await db.admin.query("insert into auth.mfa_factors(user_id,status) values($1,'verified')",[A]);
    await assert.rejects(()=>list(),e=>e.code==='42501');assert.equal((await list(A,SA,0,'aal2')).total,2);
    await db.admin.query('delete from auth.mfa_factors where user_id=$1',[A]);
  });
  await check('tipos são limitados à sessão do dono, protegidos por MFA e sem acesso direto',async()=>{
    for(const kind of ['computer','laptop','phone','tablet','watch',null]){
      await as(A,SA,'select public.set_my_session_kind($1,$2)',[OTHER,kind]);
      assert.equal((await list()).sessions.find(row=>row.id===OTHER).deviceKind,kind);
    }
    await assert.rejects(()=>as(A,SA,'select public.set_my_session_kind($1,$2)',[SB,'watch']),e=>e.code==='42501');
    await assert.rejects(()=>as(A,SA,'select public.set_my_session_kind($1,$2)',[OTHER,'anything']),e=>e.code==='23514');
    await assert.rejects(()=>as(A,SA,'select * from health365_private.session_devices'),e=>e.code==='42501');
    await assert.rejects(()=>as(null,null,'select public.set_my_session_kind($1,$2)',[OTHER,'watch'],'aal2','anon'),e=>e.code==='42501');
    await db.admin.query("insert into auth.mfa_factors(user_id,status) values($1,'verified')",[A]);
    await assert.rejects(()=>as(A,SA,'select public.set_my_session_kind($1,$2)',[OTHER,'watch']),e=>e.code==='42501');
    await as(A,SA,'select public.set_my_session_kind($1,$2)',[OTHER,'watch'],'aal2');
    await db.admin.query('delete from auth.mfa_factors where user_id=$1',[A]);
  });
  await check('encerramento individual é idempotente, preserva sessão atual/conta alheia e revoga refresh por cascata',async()=>{
    const selected=randomUUID();await db.admin.query('insert into auth.sessions(id,user_id) values($1,$2)',[selected,A]);
    await db.admin.query("insert into auth.refresh_tokens(session_id,token) values($1,'segredo-ficticio')",[selected]);
    await as(A,SA,'select public.set_my_session_kind($1,$2)',[selected,'tablet']);
    for(let i=0;i<2;i++){const result=(await as(A,SA,'select public.revoke_my_session($1) v',[selected])).rows[0].v;assert.deepEqual(result,{session:selected,revoked:true});}
    assert.equal((await db.admin.query('select * from auth.refresh_tokens where session_id=$1',[selected])).rowCount,0);
    assert.equal((await db.admin.query('select * from health365_private.session_devices where session_id=$1',[selected])).rowCount,0);
    await assert.rejects(()=>as(A,SA,'select public.revoke_my_session($1)',[SA]),e=>e.code==='23514');
    await as(A,SA,'select public.revoke_my_session($1)',[SB]);assert.equal((await list(B,SB)).total,1);
    await assert.rejects(()=>as(A,selected,'select public.revoke_my_session($1)',[OTHER]),e=>e.code==='42501');
    assert.equal((await as(A,SA,'select * from public.profiles')).rowCount,1);
  });
  await check('paginação limita dez, trunca user-agent e não converte última renovação pelo fuso errado',async()=>{
    for(let i=0;i<20;i++)await db.admin.query("insert into auth.sessions(id,user_id,user_agent,created_at,refreshed_at) values($1,$2,$3,now()-make_interval(hours=>$4),'2026-10-20 12:00:00')",[randomUUID(),A,'x'.repeat(1000),i+1]);
    const pages=[await list(A,SA,0),await list(A,SA,10),await list(A,SA,20)];assert.deepEqual(pages.map(v=>v.sessions.length),[10,10,2]);
    assert.equal(new Set(pages.flatMap(v=>v.sessions.map(r=>r.id))).size,22);
    for(const row of pages.flatMap(v=>v.sessions)){assert.ok(row.userAgent.length<=512);if(row.refreshedAt)assert.equal(new Date(row.refreshedAt).toISOString(),'2026-10-20T12:00:00.000Z');}
    await assert.rejects(()=>list(A,SA,-1),e=>e.code==='23514');
  });
  await check('sessão removida pelo Auth não reutiliza JWT em dados/RPCs protegidos; sessão mantida funciona',async()=>{
    await as(A,OTHER,"update public.profiles set nome='Teste de sessão' where id=$1",[A]);
    // Representa o efeito documentado de Auth /logout?scope=others, sem criar
    // função de DELETE em schema gerenciado nem alegar teste de API real.
    await db.admin.query('delete from auth.sessions where user_id=$1 and id<>$2',[A,SA]);
    assert.equal((await as(A,OTHER,'select * from public.profiles')).rowCount,0);
    assert.equal((await as(A,OTHER,'select public.account_capabilities() v')).rows[0].v.sessionActive,false);
    await assert.rejects(()=>as(A,OTHER,'select public.export_my_data()'),e=>e.code==='42501');
    await assert.rejects(()=>as(A,OTHER,'select health365_private.sync_my_streak(current_date)'),e=>e.code==='42501');
    assert.equal((await as(A,SA,'select * from public.profiles')).rowCount,1);assert.equal((await list()).total,1);assert.equal((await list(B,SB)).total,1);
  });
  console.log(`Sessões de conta SQL: ${passed} verificações locais. Auth HTTP real continua etapa separada.`);
}finally{await db.stop();}
