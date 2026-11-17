import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {temporaryPostgres,readSql} from './temporary-postgres.mjs';
const db=await temporaryPostgres(),A=randomUUID(),B=randomUUID();let passed=0;
async function check(name,fn){await fn();console.log(`PASS ${++passed}: ${name}`);}
async function as(uid,sql,args=[],aal='aal1',role='authenticated'){
  const c=await db.connect();try{await c.query('begin');await c.query(`set local role ${role}`);await c.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.aal',$2,true)",[uid||'',aal]);const r=await c.query(sql,args);await c.query('commit');return r;}catch(error){await c.query('rollback');throw error;}finally{await c.end();}
}
try{
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
  await db.admin.query("create table auth.mfa_factors(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),status text); create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('aal',coalesce(nullif(current_setting('request.jwt.claim.aal',true),''),'aal1')); $$; grant execute on function auth.jwt() to authenticated;");
  for(const file of ['01-instalar-health365.sql','04-prisma.sql','06-prisma-retention.sql','07-treinos-semanais.sql','08-treinos-realizados.sql','09-carga-treinos.sql','10-calorias-refeicoes.sql','11-relogio-wear-os.sql','13-prisma-memoria-revisavel.sql'])await db.admin.query(await readSql('supabase/sql/'+file));
  for(const id of [A,B])await db.admin.query('insert into auth.users(id) values($1)',[id]);
  for(const id of [A,B])await as(id,"update public.profiles set nome='Teste',data_nascimento='2000-01-01',genero='outro',altura=175,peso=70,perfil_completo=true where id=$1",[id]);
  await check('extensão compila sem tornar fotos privadas nem apagar dados',async()=>{await db.admin.query(await readSql('supabase/sql/14-conta-privacidade.sql'));assert.equal((await db.admin.query("select public from storage.buckets where id='avatars'")).rows[0].public,true);assert.equal((await as(A,'select * from public.profiles')).rowCount,1);});
  await check('favoritos são idempotentes, isolados e não registram refeições',async()=>{const id=randomUUID(),args=[id,'Almoço','200 g da preparação revisada',300];const result=(await as(A,'select public.save_meal_favorite($1,$2,$3,$4) v',args)).rows[0].v;assert.deepEqual((await as(A,'select public.save_meal_favorite($1,$2,$3,$4) v',args)).rows[0].v,result);assert.equal((await as(B,'select * from public.refeicoes_favoritas')).rowCount,0);assert.equal((await as(A,'select * from public.refeicoes_calorias')).rowCount,0);await assert.rejects(()=>as(B,'select public.save_meal_favorite($1,$2,$3,$4)',args),e=>e.code==='42501');await assert.rejects(()=>as(A,'select public.save_meal_favorite($1,$2,$3,$4)',[randomUUID(),'x','porção',1.01]),e=>e.code==='23514');});
  await check('feedback deduplica e limita no servidor sem expor mensagens de outra conta',async()=>{const args=[randomUUID(),'erro','Teste fictício suficiente','1.11 · abcdef123456','web'];for(let i=0;i<2;i++)await as(A,'select public.send_app_feedback($1,$2,$3,$4,$5)',args);assert.equal((await as(A,'select * from public.feedback_app')).rowCount,1);for(let i=0;i<4;i++)await as(A,'select public.send_app_feedback($1,$2,$3,$4,$5)',[randomUUID(),...args.slice(1)]);await assert.rejects(()=>as(A,'select public.send_app_feedback($1,$2,$3,$4,$5)',[randomUUID(),...args.slice(1)]),e=>e.code==='P0001');assert.equal((await as(B,'select * from public.feedback_app')).rowCount,0);});
  await check('solicitar/cancelar exclusão não apaga conta, não duplica nem reativa pedido cancelado',async()=>{
    const id=randomUUID();await as(A,'select public.request_account_deletion($1)',[id]);await as(A,'select public.request_account_deletion($1)',[id]);assert.equal((await as(A,'select * from public.solicitacoes_exclusao')).rowCount,1);
    await as(A,'select public.request_account_deletion($1,true)',[id]);await as(A,'select public.request_account_deletion($1)',[id]);assert.equal((await as(A,'select estado from public.solicitacoes_exclusao')).rows[0].estado,'cancelada');
    const newer=randomUUID();await as(A,'select public.request_account_deletion($1,false,$2)',[newer,id]);await assert.rejects(()=>as(A,'select public.request_account_deletion($1,true)',[id]),e=>e.code==='40001');
    await as(A,'select public.request_account_deletion($1,true)',[newer]);await assert.rejects(()=>as(A,'select public.request_account_deletion($1)',[id]),e=>e.code==='40001');
    assert.equal((await as(A,'select estado from public.solicitacoes_exclusao')).rows[0].estado,'cancelada');assert.equal((await as(A,'select * from public.profiles')).rowCount,1);
  });
  await check('exportação contém somente o dono e não inclui credenciais push/Auth',async()=>{const value=(await as(A,'select public.export_my_data() v')).rows[0].v;assert.equal(value.owner,A);assert.equal(value.data.profiles.length,1);assert.equal(value.data.profiles[0].id,A);assert.ok(!Object.keys(value.data).includes('push_subscriptions'));assert.equal((await as(B,'select public.export_my_data() v')).rows[0].v.data.feedback_app.length,0);});
  await check('MFA opcional: fator não verificado não bloqueia, verificado exige AAL2 no banco',async()=>{await db.admin.query("insert into auth.mfa_factors(user_id,status) values($1,'unverified')",[A]);assert.equal((await as(A,'select * from public.profiles')).rowCount,1);await db.admin.query("update auth.mfa_factors set status='verified' where user_id=$1",[A]);assert.equal((await as(A,'select * from public.profiles')).rowCount,0);assert.equal((await as(A,'select * from public.profiles',[],'aal2')).rowCount,1);assert.equal((await as(B,'select * from public.profiles')).rowCount,1);assert.equal((await as(A,'select public.account_capabilities() v')).rows[0].v.mfaAllowed,false);await assert.rejects(()=>as(A,'select public.export_my_data()'),e=>e.code==='42501');});
  await check('guards dentro das sete implementações privilegiadas; wrappers e chamadas diretas negados',async()=>{
    const definitions=(await db.admin.query("select proname,prosrc from pg_proc join pg_namespace n on n.oid=pronamespace where n.nspname='health365_private' and proname=any($1)",[['finish_activity','sync_my_streak','finish_workout','save_meal','register_watch_device','ingest_watch_session','resolve_watch_session']])).rows;assert.equal(definitions.length,7);definitions.forEach(row=>assert.match(row.prosrc,/BEGIN \/\* health365-mfa-v1 \*\/ PERFORM health365_private.require_mfa\(\)/));
    for(const schema of ['public','health365_private'])for(const call of ['sync_my_streak(current_date)','finish_activity(null,null,null,null)','finish_workout(null,null,null,null)','save_meal(null,null,null,null,null,null,null,null)','register_watch_device(null,null,null,null)','ingest_watch_session(null,null)','resolve_watch_session(null,null,null,null)'])await assert.rejects(()=>as(A,`select ${schema}.${call}`),e=>e.code==='42501');
    // BEFORE trigger não enxerga o perfil pela RLS em AAL1 e recusa antes do
    // WITH CHECK; ambos os caminhos devem negar, sem criar uma linha.
    await assert.rejects(()=>as(A,'insert into public.metricas_diarias(user_id,data,agua_ml) values($1,current_date,250)',[A]),e=>['42501','23514'].includes(e.code));
    assert.equal((await as(A,'select * from public.metricas_diarias',[],'aal2')).rowCount,0);
    await assert.rejects(()=>as(A,"insert into storage.objects(bucket_id,name) values('avatars',$1)",[`${A}/${randomUUID()}.jpg`]),e=>e.code==='42501');
    assert.equal((await as(A,'select public.export_my_data() v',[],'aal2')).rows[0].v.owner,A);
  });
  await check('anônimo sem acesso aos controles, mesmo com AAL2 forjado no fixture',async()=>{await assert.rejects(()=>as(null,'select public.export_my_data()',[],'aal2','anon'),e=>e.code==='42501');});
  await check('fotos privadas exigem aprovação operacional separada, nunca são ativadas pelo SQL 14',async()=>{
    const sql=await readSql('supabase/sql/15-avatares-privados.sql');
    await assert.rejects(()=>db.admin.query(sql),/Confirme a distribuição/);await db.admin.query('rollback');
    assert.equal((await db.admin.query("select public from storage.buckets where id='avatars'")).rows[0].public,true);
    await db.admin.query("set health365.compatible_avatar_clients_ready='yes'");await db.admin.query(sql);
    assert.equal((await db.admin.query("select public from storage.buckets where id='avatars'")).rows[0].public,false);
  });
  console.log(`Controles de conta SQL: ${passed} verificações em banco descartável.`);
}finally{await db.stop();}
