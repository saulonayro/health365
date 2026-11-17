import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {temporaryPostgres,readSql} from './temporary-postgres.mjs';
const db=await temporaryPostgres(),A=randomUUID(),B=randomUUID(),C=randomUUID();let passed=0;
const code=()=>randomBytes(16).toString('hex');
async function account(id){await db.admin.query('insert into auth.users(id) values($1)',[id]);await db.admin.query('insert into auth.sessions(id,user_id) values($1,$1)',[id]);}
async function as(uid,action,data={},aal='aal1'){
 const client=await db.connect();try{await client.query('begin');await client.query('set local role '+(uid?'authenticated':'anon'));await client.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.aal',$2,true)",[uid||'',aal]);const r=action==='$export'?await client.query('select public.export_my_data() v'):await client.query('select public.community_friends($1,$2::jsonb) v',[action,JSON.stringify(data)]);await client.query('commit');return r.rows[0].v;}catch(e){await client.query('rollback');throw e;}finally{await client.end();}
}
const mutate=(uid,action,data={})=>as(uid,action,{id:randomUUID(),...data});
const check=async(name,fn)=>{if(passed)await db.admin.query("update health365_private.friends_quota set minute_start=now()-interval '2 minutes',minute_count=0");await fn();console.log(`PASS ${++passed}: ${name}`);};
try{
 await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
 await db.admin.query(`create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),created_at timestamptz not null default now(),refreshed_at timestamp,user_agent text,not_after timestamptz,ip inet,refresh_token_hmac_key text);create table auth.refresh_tokens(id bigint generated always as identity primary key,session_id uuid references auth.sessions(id) on delete cascade,token text);create table auth.mfa_factors(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),status text);create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal',coalesce(nullif(current_setting('request.jwt.claim.aal',true),''),'aal1'),'session_id',nullif(current_setting('request.jwt.claim.sub',true),''));$$;grant execute on function auth.jwt() to authenticated;`);
 for(const file of ['01-instalar-health365.sql','04-prisma.sql','06-prisma-retention.sql','07-treinos-semanais.sql','08-treinos-realizados.sql','09-carga-treinos.sql','10-calorias-refeicoes.sql','11-relogio-wear-os.sql','13-prisma-memoria-revisavel.sql','14-conta-privacidade.sql','16-sessoes-da-conta.sql','17-comunidade.sql','18-sequencia-restauracao.sql']){await db.admin.query(await readSql('supabase/sql/'+file));if(file==='10-calorias-refeicoes.sql')await db.admin.query(await readSql('supabase/migrations/20261015213343_unify_nutrition.sql'));}
 try{await db.admin.query(await readSql('supabase/sql/19-amizades-privadas.sql'));}catch(e){if(e.code!=='ENOENT')throw e;}
 await check('private friendship RPC exists, starts disabled, and denies anonymous/direct table access',async()=>{
  assert.ok((await db.admin.query("select to_regprocedure('public.community_friends(text,jsonb)') p")).rows[0].p,'friendship RPC must be installed');
  for(const id of [A,B,C])await account(id);
  assert.equal((await as(A,'capabilities')).enabled,false);
  await assert.rejects(()=>as(null,'list',{offset:0}),e=>e.code==='42501');
  for(const table of ['friends_profiles','friends_invites','friends_links','friends_blocks','friends_operations','friends_quota','friends_config'])for(const role of ['anon','authenticated','service_role'])assert.equal((await db.admin.query("select has_table_privilege($1,'health365_private.'||$2,'select,insert,update,delete') v",[role,table])).rows[0].v,false);
 });
 await db.admin.query('update health365_private.friends_config set enabled=true');
 await check('alias is explicit, moderated and private; allowlists prevent owner/state assignment',async()=>{
  for(const [id,alias]of [[A,'Sol'],[B,'Lua'],[C,'Estrela']])assert.equal((await mutate(id,'profile',{alias})).confirmed,true);
  assert.equal((await mutate(A,'profile',{alias:'p0rr@'})).rejected,true);
  for(const extra of [{owner:B},{state:'accepted'},{moderator:true}])await assert.rejects(()=>mutate(A,'profile',{alias:'Sol',...extra}),e=>e.code==='23514');
  assert.equal((await as(A,'capabilities')).alias,'Sol');assert.equal((await as(B,'list',{offset:0})).rows.length,0);
 });
 let first=code(),second=code(),op=randomUUID();
 await check('128-bit invitation is hashed, expires in 24h, and replay never renews or revives it',async()=>{
  const receipt=await mutate(A,'invite',{id:op,code:first});assert.equal(receipt.confirmed,true);assert.ok(!JSON.stringify(receipt).includes(first));
  const raw=(await db.admin.query('select encode(code_hash,\'hex\') hash,expires_at-created_at duration from health365_private.friends_invites where owner=$1',[A])).rows[0];assert.equal(raw.hash.length,64);assert.notEqual(raw.hash,first);
  assert.deepEqual(await mutate(A,'invite',{id:op,code:first}),receipt);
  assert.equal((await db.admin.query("select expires_at-created_at=interval '24 hours' v from health365_private.friends_invites where owner=$1",[A])).rows[0].v,true);
  await mutate(A,'invite',{code:second});assert.equal((await mutate(A,'invite',{id:op,code:first})).unavailable,true);
  assert.equal((await mutate(B,'request',{code:first})).unavailable,true);
 });
 let link;
 await check('code sends a pending request; only recipient accepts; crossed requests never auto-accept',async()=>{
  const r=await mutate(B,'request',{code:second});assert.equal(r.confirmed,true);link=r.relationship;
  let inbox=await as(A,'list',{offset:0});assert.equal(inbox.rows[0].state,'incoming');assert.equal(inbox.rows[0].alias,'Lua');
  for(const secret of [A,B,C,first,second,'user_id','email','foto','metricas'])assert.ok(!JSON.stringify(inbox).includes(secret));
  assert.equal((await mutate(B,'respond',{relationship:link,accept:true})).unavailable,true);
  assert.equal((await mutate(C,'respond',{relationship:link,accept:true})).unavailable,true);
  const bc=code();await mutate(B,'invite',{code:bc});await mutate(A,'request',{code:bc});assert.equal((await as(A,'list',{offset:0})).rows[0].state,'incoming');
  await mutate(A,'respond',{relationship:link,accept:true});assert.equal((await as(A,'list',{offset:0})).rows[0].state,'accepted');assert.equal((await as(B,'list',{offset:0})).rows[0].state,'accepted');
 });
 await check('remove, decline and cancel affect only owned links; blocks are private and prevent repeat requests',async()=>{
  assert.equal((await mutate(C,'remove',{relationship:link})).unavailable,true);
  await mutate(A,'remove',{relationship:link});assert.equal((await as(B,'list',{offset:0})).rows.length,0);
  let r=await mutate(B,'request',{code:second});await mutate(B,'cancel',{relationship:r.relationship});assert.equal((await as(A,'list',{offset:0})).rows.length,0);
  r=await mutate(B,'request',{code:second});await mutate(A,'respond',{relationship:r.relationship,accept:false});assert.equal((await as(B,'list',{offset:0})).rows.length,0);
  r=await mutate(B,'request',{code:second});await mutate(A,'block',{relationship:r.relationship});assert.equal((await as(B,'list',{offset:0})).rows.length,0);
  assert.equal((await mutate(B,'request',{code:second})).unavailable,true);await mutate(B,'profile',{alias:'Brisa nova'});const blocks=await as(A,'blocked',{offset:0});assert.equal(blocks.rows[0].alias,'Lua','blocked list must not reveal later private alias edits');assert.equal((await as(B,'blocked',{offset:0})).rows.length,0);
  assert.equal((await mutate(C,'unblock',{block:blocks.rows[0].id})).unavailable,true);await mutate(A,'unblock',{block:blocks.rows[0].id});const final=await mutate(B,'request',{code:second});assert.equal(final.confirmed,true,JSON.stringify({limited:final.limited,minuteCount:(await db.admin.query('select minute_count n from health365_private.friends_quota where owner=$1',[B])).rows[0].n}));
 });
 await check('invalid, expired, revoked and blocked codes are generic and attempts persist in quota',async()=>{
  const before=(await db.admin.query('select hour_count n from health365_private.friends_quota where owner=$1',[C])).rows[0].n;
  const invalid=await mutate(C,'request',{code:code()});assert.equal(invalid.unavailable,true);
  await db.admin.query("update health365_private.friends_invites set expires_at=now()-interval '1 second' where owner=$1",[A]);assert.equal((await mutate(C,'request',{code:second})).unavailable,true);
  const third=code();await mutate(A,'invite',{code:third});await mutate(A,'revoke_invite');assert.equal((await mutate(C,'request',{code:third})).unavailable,true);
  assert.equal((await db.admin.query('select hour_count n from health365_private.friends_quota where owner=$1',[C])).rows[0].n,before+3);
 });
 await check('concurrent same operation creates one request, charges once, and rejects changed retry payload',async()=>{
  const D=randomUUID(),E=randomUUID();await account(D);await account(E);await mutate(D,'profile',{alias:'Aurora'});await mutate(E,'profile',{alias:'Brisa'});const value=code(),operation=randomUUID();await mutate(D,'invite',{code:value});
  const receipts=await Promise.all(Array.from({length:4},()=>mutate(E,'request',{id:operation,code:value})));assert.ok(receipts.every(r=>r.relationship===receipts[0].relationship));
  assert.equal((await as(E,'list',{offset:0})).rows.length,1);assert.equal((await db.admin.query('select hour_count n from health365_private.friends_quota where owner=$1',[E])).rows[0].n,2);
  await assert.rejects(()=>mutate(E,'request',{id:operation,code:code()}),e=>e.code==='23514');
 });
 await check('MFA, revoked sessions, quotas and disabled flag are enforced by server, not client',async()=>{
  await db.admin.query("insert into auth.mfa_factors(user_id,status) values($1,'verified')",[C]);await assert.rejects(()=>as(C,'capabilities'),e=>e.code==='42501');assert.equal((await as(C,'capabilities',{},'aal2')).enabled,true);
  await db.admin.query('delete from auth.sessions where user_id=$1',[C]);await assert.rejects(()=>as(C,'capabilities',{},'aal2'),e=>e.code==='42501');
  await db.admin.query('update health365_private.friends_quota set minute_count=10,minute_start=now() where owner=$1',[B]);assert.equal((await mutate(B,'request',{code:code()})).limited,true);
  await db.admin.query('update health365_private.friends_config set enabled=false');assert.equal((await mutate(A,'invite',{code:code()})).enabled,false);
 });
 await check('lists are private pages of 20, with an explicit next page and no skipped or duplicated relationships',async()=>{
  await db.admin.query('update health365_private.friends_config set enabled=true');const owner=randomUUID(),value=code();await account(owner);await mutate(owner,'profile',{alias:'Horizonte'});await mutate(owner,'invite',{code:value});
  for(let i=0;i<21;i++){const actor=randomUUID();await account(actor);await mutate(actor,'profile',{alias:'Pessoa '+i});await mutate(actor,'request',{code:value});}
  const first=await as(owner,'list',{offset:0}),next=await as(owner,'list',{offset:20});assert.equal(first.rows.length,20);assert.equal(first.hasMore,true);assert.equal(next.rows.length,1);assert.equal(next.hasMore,false);assert.equal(new Set([...first.rows,...next.rows].map(x=>x.id)).size,21);
  await assert.rejects(()=>as(owner,'list',{offset:'20'}),e=>e.code==='23514');await assert.rejects(()=>as(owner,'list',{offset:10001}),e=>e.code==='23514');
 });
 await check('a block racing another request wins in final state and never creates an accepted friendship',async()=>{
  const owner=randomUUID(),actor=randomUUID(),value=code();await account(owner);await account(actor);await mutate(owner,'profile',{alias:'Mar'});await mutate(actor,'profile',{alias:'Vento'});await mutate(owner,'invite',{code:value});const r=await mutate(actor,'request',{code:value});
  await Promise.all([mutate(owner,'block',{relationship:r.relationship}),mutate(actor,'request',{code:value})]);assert.equal((await as(owner,'list',{offset:0})).rows.length,0);assert.equal((await as(actor,'list',{offset:0})).rows.length,0);assert.equal((await mutate(actor,'request',{code:value})).unavailable,true);
 });
 await check('account export includes owned friendship data and preserves existing exports without invitation secrets or peer Auth IDs',async()=>{
  const result=await as(A,'$export');assert.equal(result.owner,A);assert.equal(result.data.friends_profile[0].alias,'Sol');assert.ok(Array.isArray(result.data.friends_links));assert.ok(Array.isArray(result.data.streak_restorations));
  const serialized=JSON.stringify(result);for(const secret of [B,C,first,second,'code_hash','fingerprint'])assert.ok(!serialized.includes(secret),secret.length===36?'peer Auth ID':'invitation secret');await assert.rejects(()=>as(null,'$export'),e=>e.code==='42501');
 });
 console.log(`Amizades: ${passed} grupos aprovados em PostgreSQL descartável. Nenhuma publicação online.`);
}finally{await db.stop();}
