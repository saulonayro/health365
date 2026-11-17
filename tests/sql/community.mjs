import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {temporaryPostgres,readSql} from './temporary-postgres.mjs';
const db=await temporaryPostgres(),A=randomUUID(),B=randomUUID(),M=randomUUID();let passed=0;
async function check(name,fn){await fn();console.log(`PASS ${++passed}: ${name}`);}
async function as(uid,action,data={},role=uid?'authenticated':'anon',aal='aal1'){
 const c=await db.connect();try{await c.query('begin');await c.query(`set local role ${role}`);await c.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.aal',$2,true)",[uid||'',aal]);const result=await c.query('select public.community($1,$2::jsonb) v',[action,JSON.stringify(data)]);await c.query('commit');return result.rows[0].v;}catch(e){await c.query('rollback');throw e;}finally{await c.end();}
}
try{
 await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
 await db.admin.query(`create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),created_at timestamptz not null default now(),refreshed_at timestamp,user_agent text,not_after timestamptz,ip inet,refresh_token_hmac_key text);create table auth.refresh_tokens(id bigint generated always as identity primary key,session_id uuid references auth.sessions(id) on delete cascade,token text);create table auth.mfa_factors(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),status text);create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal',coalesce(nullif(current_setting('request.jwt.claim.aal',true),''),'aal1'),'session_id',nullif(current_setting('request.jwt.claim.sub',true),''));$$;grant execute on function auth.jwt() to authenticated;`);
 for(const file of ['01-instalar-health365.sql','04-prisma.sql','06-prisma-retention.sql','07-treinos-semanais.sql','08-treinos-realizados.sql','09-carga-treinos.sql','10-calorias-refeicoes.sql','11-relogio-wear-os.sql','13-prisma-memoria-revisavel.sql','14-conta-privacidade.sql','16-sessoes-da-conta.sql','17-comunidade.sql']){await db.admin.query(await readSql('supabase/sql/'+file));if(file==='10-calorias-refeicoes.sql')await db.admin.query(await readSql('supabase/migrations/20261015213343_unify_nutrition.sql'));}
 for(const id of [A,B,M]){await db.admin.query('insert into auth.users(id) values($1)',[id]);await db.admin.query('insert into auth.sessions(id,user_id) values($1,$1)',[id]);}
 await check('server classifier handles abuse, obfuscation, reports, neutral identities and privacy conservatively',async()=>{
   const cases=JSON.parse(await readFile(new URL('../fixtures/community-moderation.json',import.meta.url),'utf8'));
   for(const entry of cases){const r=(await db.admin.query('select health365_private.community_classify($1) v',[entry.text])).rows[0].v;assert.equal(r.verdict,entry.verdict,entry.id);}
   for(const role of ['anon','authenticated','service_role'])assert.equal((await db.admin.query("select has_function_privilege($1,'health365_private.community_classify(text)','execute') v",[role])).rows[0].v,false);
 });
 await check('default disabled, no personal data or public writes',async()=>{
   assert.deepEqual(await as(null,'feed'),{enabled:false,posts:[]});
   assert.equal((await as(A,'publish',{id:randomUUID(),alias:'Sol',body:'Olá'})).enabled,false);
   assert.equal((await db.admin.query('select count(*) n from health365_private.community_posts')).rows[0].n,'0');
   assert.equal((await db.admin.query("select has_table_privilege('anon','health365_private.community_posts','select') v")).rows[0].v,false);
   assert.equal((await db.admin.query("select has_table_privilege('authenticated','health365_private.community_posts','insert') v")).rows[0].v,false);
 });
 await db.admin.query('update health365_private.community_config set enabled=true');
 await db.admin.query('insert into health365_private.community_moderators values($1)',[M]);
 const id=randomUUID(),reply=randomUUID();
 await check('only Auth can submit; no mass assignment or fake moderator; premoderation',async()=>{
   await assert.rejects(()=>as(null,'publish',{id,alias:'Sol',body:'Olá'}),e=>e.code==='42501');
   for(const extra of [{owner:B},{state:'published'},{moderator:true},{achievement:{kind:'streak',days:999}}])await assert.rejects(()=>as(A,'publish',{id,alias:'Sol',body:'Olá',...extra}),e=>e.code==='23514');
   const r=await as(A,'publish',{id,alias:'Sol',body:'Minha primeira conquista!'});assert.equal(r.state,'pending');
   assert.equal((await as(null,'feed')).posts.length,0);assert.equal((await as(A,'mine')).posts.length,1);assert.equal((await as(B,'mine')).posts.length,0);
   assert.equal((await as(A,'publish',{id,alias:'Sol',body:'Minha primeira conquista!'})).alreadySaved,true);
   await assert.rejects(()=>as(B,'publish',{id,alias:'Lua',body:'invasão'}),e=>e.code==='23514');
   await assert.rejects(()=>as(A,'moderate',{post:id,state:'published'}),e=>e.code==='42501');
   assert.equal((await as(M,'queue')).posts.length,1);await as(M,'moderate',{post:id,state:'published'});
 });
 await check('anonymous projection is minimal; support, replies and private reports',async()=>{
   let feed=await as(null,'feed');assert.equal(feed.posts.length,1);assert.equal(feed.posts[0].own,false);
   const projection=JSON.stringify(feed);for(const privateValue of [A,B,M,'@','foto_url','user_id','timezone'])assert.ok(!projection.includes(privateValue));
   await as(B,'support',{post:id,active:true});await as(B,'support',{post:id,active:true});assert.equal((await as(null,'feed')).posts[0].supports,1);
   await as(B,'report',{post:id,reason:'personal'});assert.equal((await as(null,'feed')).posts[0].reports,null);assert.equal((await as(M,'queue')).posts[0].reports,1);
   await as(B,'publish',{id:reply,parent:id,alias:'Lua',body:'Parabéns!'});assert.equal((await as(null,'replies',{post:id})).posts.length,0);await as(M,'moderate',{post:reply,state:'published'});assert.equal((await as(null,'replies',{post:id})).posts.length,1);
   await assert.rejects(()=>as(B,'remove',{post:id}),e=>e.code==='42501');
 });
 await check('streak derived server-side, explicit matching preview, no fabricated streak',async()=>{
   const date=(await db.admin.query('select current_date::text d')).rows[0].d;
   await assert.rejects(()=>as(A,'publish',{id:randomUUID(),alias:'Sol',body:'Chama',streak:true,expectedDays:999,date}),e=>e.code==='23514');
   await db.admin.query("update public.profiles set nome='Teste comunidade',data_nascimento='2000-01-01',genero='outro',altura=175,peso=70,perfil_completo=true where id=$1",[A]);
   await db.admin.query("insert into public.metricas_diarias(user_id,data,horas_sono,agua_ml) values($1,current_date,8,3000)",[A]);
   const a=await as(A,'achievement',{date});assert.equal(a.days,1);assert.equal(a.ruleVersion,2);
   const p=randomUUID();await as(A,'publish',{id:p,alias:'Sol',body:'',streak:true,expectedDays:a.days,date});await as(M,'moderate',{post:p,state:'published'});
   const row=(await as(null,'feed')).posts.find(r=>r.id===p);assert.deepEqual(row.achievement,{kind:'streak',days:1});
   await assert.rejects(()=>as(A,'publish',{id:randomUUID(),alias:'Sol',body:'ops',streak:true,expectedDays:2,date}),e=>e.code==='23514');
 });
 await check('automatic outcomes are server-owned, blocked text is not stored, and doubtful content stays private',async()=>{
   const C=randomUUID();await db.admin.query('insert into auth.users(id) values($1)',[C]);await db.admin.query('insert into auth.sessions(id,user_id) values($1,$1)',[C]);
   const clean=randomUUID(),blocked=randomUUID(),aliasBlocked=randomUUID(),privatePost=randomUUID(),context=randomUUID(),automaticReply=randomUUID();
   const send=(post,body,alias='Estrela')=>as(C,'publish',{id:post,alias,body,moderationVersion:1});
   const first=await send(clean,'Hoje caminhei com tranquilidade.');assert.equal(first.state,'published');
   assert.equal((await send(clean,'Hoje caminhei com tranquilidade.')).alreadySaved,true);
   assert.deepEqual(await send(blocked,'p0rr@'),{blocked:true,field:'body'});
   assert.deepEqual(await send(aliasBlocked,'Parabéns!','traveco'),{blocked:true,field:'alias'});
   assert.equal((await db.admin.query('select count(*) n from health365_private.community_posts where id=any($1::uuid[])',[[blocked,aliasBlocked]])).rows[0].n,'0');
   assert.equal((await db.admin.query('select minute_count n from health365_private.community_quota where owner=$1',[C])).rows[0].n,3,'two blocked attempts count, but the replay does not');
   assert.equal((await send(privatePost,'Fale comigo em teste@example.invalid')).state,'pending');
   assert.equal((await send(context,'Me chamaram de viado e quero denunciar.')).state,'pending');
   const feed=await as(null,'feed');assert.ok(feed.posts.some(p=>p.id===clean));assert.ok(!feed.posts.some(p=>[privatePost,context].includes(p.id)));assert.ok(!JSON.stringify(feed).includes('teste@example.invalid'));
   const own=(await as(C,'mine')).posts.find(p=>p.id===privatePost);assert.equal(own.reviewReason,null);
   assert.equal((await as(M,'queue')).posts.find(p=>p.id===privatePost).reviewReason,'privacy');
   const replyResult=await as(C,'publish',{id:automaticReply,parent:clean,alias:'Estrela',body:'Parabéns!',moderationVersion:1});assert.equal(replyResult.state,'published');assert.ok((await as(null,'replies',{post:clean})).posts.some(p=>p.id===automaticReply));
   await db.admin.query('update health365_private.community_config set auto_publish=false');
   assert.equal((await send(randomUUID(),'Outra conquista.')).state,'pending','administrative pause returns to manual review');
   await db.admin.query('update health365_private.community_config set auto_publish=true');
   for(const version of [0,2,'1',null])await assert.rejects(()=>as(C,'publish',{id:randomUUID(),alias:'Estrela',body:'Olá',moderationVersion:version}),e=>e.code==='23514');
 });
 await check('concurrent automatic receipts create one public post and charge one quota slot',async()=>{
   const D=randomUUID(),id=randomUUID();await db.admin.query('insert into auth.users(id) values($1)',[D]);await db.admin.query('insert into auth.sessions(id,user_id) values($1,$1)',[D]);
   const receipts=await Promise.all(Array.from({length:4},()=>as(D,'publish',{id,alias:'Aurora',body:'Uma conquista de cada vez.',moderationVersion:1})));
   assert.equal(receipts.filter(r=>r.alreadySaved===false).length,1);assert.ok(receipts.every(r=>r.state==='published'));
   assert.equal((await db.admin.query('select count(*) n from health365_private.community_posts where id=$1',[id])).rows[0].n,'1');
   assert.equal((await db.admin.query('select minute_count n from health365_private.community_quota where owner=$1',[D])).rows[0].n,1);
 });
 await check('MFA and transactional quotas apply; removal hides thread',async()=>{
   await db.admin.query("insert into auth.mfa_factors(user_id,status) values($1,'verified')",[A]);
   await assert.rejects(()=>as(A,'publish',{id:randomUUID(),alias:'Sol',body:'Olá'}),e=>e.code==='42501');
   await assert.rejects(()=>as(A,'mine'),e=>e.code==='42501');
   await as(A,'remove',{post:id},'authenticated','aal2');assert.ok(!(await as(null,'feed')).posts.find(p=>p.id===id));await assert.rejects(()=>as(null,'replies',{post:id}),e=>e.code==='23514');
   await db.admin.query("update health365_private.community_quota set minute_count=10 where owner=$1",[B]);
   await assert.rejects(()=>as(B,'publish',{id:randomUUID(),alias:'Lua',body:'Limite'}),e=>e.code==='54000');
   await db.admin.query("update health365_private.community_quota set minute_start=now()-interval '2 minutes',hour_count=100 where owner=$1",[B]);
   await assert.rejects(()=>as(B,'publish',{id:randomUUID(),alias:'Lua',body:'Limite'}),e=>e.code==='54000');
   await db.admin.query('delete from auth.sessions where user_id=$1',[B]);await assert.rejects(()=>as(B,'mine'),e=>e.code==='42501');
 });
 console.log(`Comunidade SQL: ${passed} grupos de verificações locais. Sem publicação online.`);
}finally{await db.stop();}
