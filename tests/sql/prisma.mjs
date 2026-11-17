import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { temporaryPostgres, readSql } from './temporary-postgres.mjs';

const db = await temporaryPostgres();
const A = '10000000-0000-4000-8000-000000000001';
const B = '20000000-0000-4000-8000-000000000002';
let passed = 0;
async function check(name, run) { await run(); console.log(`PASS ${++passed}: ${name}`); }
async function as(role, uid, sql, params = []) {
  const client = await db.connect();
  try {
    assert.ok(['authenticated', 'anon', 'service_role'].includes(role));
    await client.query('begin');
    await client.query(`set local role ${role}`);
    await client.query("select set_config('request.jwt.claim.sub',$1,true)", [uid || '']);
    const result = await client.query(sql, params);
    await client.query('commit'); return result;
  } catch (error) { await client.query('rollback'); throw error; }
  finally { await client.end(); }
}
const user = (uid, sql, params) => as('authenticated', uid, sql, params);
const save = (uid, epoch, id = randomUUID()) => user(uid,
  "select public.prisma_save_turn($1,$2,'Oi Prisma','Olá!',array[]::text[],'conversation') saved", [id, epoch]);
try {
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
  await db.admin.query(await readSql('supabase/sql/01-instalar-health365.sql'));
  await check('extensão aditiva compila e mantém as oito tabelas anteriores', async () => {
    await db.admin.query(await readSql('supabase/sql/04-prisma.sql'));
    await db.admin.query(await readSql('supabase/sql/06-prisma-retention.sql'));
    assert.equal((await db.admin.query("select count(*)::int n from pg_tables where schemaname='public' and tablename not like 'prisma_%'")).rows[0].n, 8);
  });
  for (const id of [A, B]) await db.admin.query('insert into auth.users(id) values($1)', [id]);
  await check('preferências novas e UPSERT de preferências existentes', async () => {
    for (const id of [A, B]) {
      await user(id, 'insert into public.prisma_preferences(user_id,memory_enabled) values($1,true)', [id]);
      await user(id, "insert into public.prisma_preferences(user_id,assistant_nickname,memory_enabled) values($1,'Luz',true) on conflict(user_id) do update set user_id=excluded.user_id,assistant_nickname=excluded.assistant_nickname,memory_enabled=excluded.memory_enabled", [id]);
    }
  });
  await check('anônimo não acessa as novas tabelas ou RPCs', async () => {
    await assert.rejects(() => as('anon', null, 'select * from public.prisma_preferences'), e => e.code === '42501');
    await assert.rejects(() => as('anon', null, 'select public.prisma_read_progress()'), e => e.code === '42501');
  });
  await check('duas contas não enxergam nem escrevem na memória alheia', async () => {
    await save(A, 0); await save(B, 0);
    assert.equal((await user(A, 'select * from public.prisma_turns')).rows.length, 1);
    assert.equal((await user(A, 'delete from public.prisma_turns where user_id=$1', [B])).rowCount, 0);
    await assert.rejects(() => user(A, 'insert into public.prisma_preferences(user_id) values($1)', [randomUUID()]), e => e.code === '42501');
  });
  await check('salvar é idempotente e limpar invalida respostas em andamento', async () => {
    const id = randomUUID(); await save(A, 0, id); await save(A, 0, id);
    assert.equal((await user(A, 'select count(*)::int n from public.prisma_turns')).rows[0].n, 2);
    await user(A, 'select public.prisma_clear_memory()');
    assert.equal((await save(A, 0)).rows[0].saved, false);
    assert.equal((await user(A, 'select count(*)::int n from public.prisma_turns')).rows[0].n, 0);
  });
  await check('limpar apaga também conversas expiradas', async () => {
    await save(A, 2);
    await db.admin.query("update public.prisma_turns set created_at=now()-interval '31 days' where user_id=$1", [A]);
    await user(A, 'select public.prisma_clear_memory()');
    assert.equal((await db.admin.query('select count(*)::int n from public.prisma_turns where user_id=$1', [A])).rows[0].n, 0);
  });
  await check('memória desligada não é reativada ao apagar e não aceita gravação', async () => {
    await user(A, 'update public.prisma_preferences set memory_enabled=false');
    await user(A, 'select public.prisma_clear_memory()');
    const p = (await user(A, 'select * from public.prisma_preferences')).rows[0];
    assert.equal(p.memory_enabled, false); assert.equal((await save(A, p.memory_epoch)).rows[0].saved, false);
  });
  await check('resumo exige consentimento e exclui identificadores e medidas corporais', async () => {
    await assert.rejects(() => user(A, 'select public.prisma_read_progress()'), e => e.code === '42501');
    await user(A, 'update public.prisma_preferences set share_progress=true');
    const summary = (await user(A, 'select public.prisma_read_progress() s')).rows[0].s;
    assert.equal(summary.daysWithoutRecordsLast7, 7); assert.equal(summary.currentStreak, 0);
    for (const field of ['nome','email','cidade','peso','altura','data_nascimento','user_id']) assert.ok(!(field in summary));
  });
  await check('atividade é opt-in e horário é definido pelo servidor', async () => {
    assert.equal((await user(A, 'select public.prisma_touch_activity() active')).rows[0].active, false);
    await user(A, 'update public.prisma_preferences set inactivity_enabled=true');
    assert.equal((await user(A, 'select public.prisma_touch_activity() active')).rows[0].active, true);
    await assert.rejects(() => user(A, "update public.prisma_activity set last_seen_at=now()-interval '15 days'"), e => e.code === '42501');
  });
  await check('claim é restrito ao servidor; uma reserva por ciclo de 14 dias', async () => {
    await assert.rejects(() => user(A, 'select * from public.prisma_claim_inactivity()'), e => e.code === '42501');
    await db.admin.query("insert into public.push_subscriptions(user_id,endpoint,p256dh,auth,reminder_time,timezone,enabled) values($1,'https://fcm.googleapis.com/fcm/send/test-prisma',repeat('a',87),repeat('a',22),'20:00','America/Sao_Paulo',true)", [A]);
    await db.admin.query('alter table public.prisma_activity disable trigger prisma_activity_stamp');
    await db.admin.query("update public.prisma_activity set last_seen_at=now()-interval '14 days' where user_id=$1", [A]);
    assert.equal((await as('service_role', null, 'select * from public.prisma_claim_inactivity()')).rowCount, 1);
    assert.equal((await as('service_role', null, 'select * from public.prisma_claim_inactivity()')).rowCount, 0);
    await db.admin.query('alter table public.prisma_activity enable trigger prisma_activity_stamp');
    await user(A, 'select public.prisma_touch_activity()');
    assert.equal((await as('service_role', null, 'select * from public.prisma_claim_inactivity()')).rowCount, 0);
  });
  await check('orçamento remoto compila, bloqueia concorrência e rejeita clientes', async () => {
    await db.admin.query(await readSql('supabase/sql/05-prisma-limits.sql'));
    await assert.rejects(()=>user(A,'select public.prisma_claim_test_budget()'),e=>e.code==='42501');
    const lease=(await as('service_role',null,'select public.prisma_claim_test_budget() lease')).rows[0].lease;
    assert.ok(lease);
    assert.equal((await as('service_role',null,'select public.prisma_claim_test_budget() lease')).rows[0].lease,null);
    assert.equal((await as('service_role',null,'select public.prisma_release_test_budget($1) released',[randomUUID()])).rows[0].released,false);
    assert.equal((await as('service_role',null,'select public.prisma_release_test_budget($1) released',[lease])).rows[0].released,true);
  });
  await check('retenção padrão 90, opção 30 e limpeza física respeitam cada conta', async () => {
    const prefs=(await user(B,'select * from public.prisma_preferences')).rows[0];
    assert.equal(prefs.retention_days,90);
    await user(B,'update public.prisma_preferences set memory_enabled=true,retention_days=90');
    const current=(await user(B,'select memory_epoch from public.prisma_preferences')).rows[0].memory_epoch;
    await save(B,current);
    await db.admin.query("update public.prisma_turns set created_at=now()-interval '45 days' where user_id=$1",[B]);
    await as('service_role',null,'select public.prisma_cleanup_expired()');
    assert.ok((await db.admin.query('select * from public.prisma_turns where user_id=$1',[B])).rowCount>0);
    await user(B,'update public.prisma_preferences set retention_days=30');
    await assert.rejects(()=>user(B,'select public.prisma_cleanup_expired()'),e=>e.code==='42501');
    await as('service_role',null,'select public.prisma_cleanup_expired()');
    assert.equal((await db.admin.query('select * from public.prisma_turns where user_id=$1',[B])).rowCount,0);
  });
  await check('orçamento persistente limita 30 chamadas globais ao dia e 5 por minuto', async () => {
    await db.admin.query('update public.prisma_test_budget set used=30,recent=array[]::timestamptz[]');
    assert.equal((await as('service_role',null,'select public.prisma_claim_test_budget() lease')).rows[0].lease,null);
    await db.admin.query("update public.prisma_test_budget set used=0,recent=array_fill(now(),array[5])");
    assert.equal((await as('service_role',null,'select public.prisma_claim_test_budget() lease')).rows[0].lease,null);
    await db.admin.query("update public.prisma_test_budget set quota_day=quota_day-1");
    assert.ok((await as('service_role',null,'select public.prisma_claim_test_budget() lease')).rows[0].lease);
  });
  await check('memória revisável e histórico sem prazo isolados; limpeza não apaga contexto revisado', async()=>{
    await db.admin.query(await readSql('supabase/sql/13-prisma-memoria-revisavel.sql'));
    await user(B,"update public.prisma_preferences set retention_days=0,memory_summary='Prefiro respostas curtas',memory_enabled=true");
    const p=(await user(B,'select * from public.prisma_preferences')).rows[0];
    await save(B,p.memory_epoch);
    await db.admin.query("update public.prisma_turns set created_at=now()-interval '1000 days' where user_id=$1",[B]);
    await as('service_role',null,'select public.prisma_cleanup_expired()');
    assert.equal((await user(B,'select * from public.prisma_turns')).rowCount,1);
    assert.equal((await user(A,'select * from public.prisma_preferences where user_id=$1',[B])).rowCount,0);
    await user(B,"update public.prisma_preferences set memory_summary='Prefiro organizar a rotina'");
    assert.equal((await save(B,p.memory_epoch)).rows[0].saved,false);
    await user(B,'update public.prisma_preferences set retention_days=30');
    await as('service_role',null,'select public.prisma_cleanup_expired()');
    assert.equal((await user(B,'select * from public.prisma_turns')).rowCount,0);
    assert.equal((await user(B,'select memory_summary from public.prisma_preferences')).rows[0].memory_summary,'Prefiro organizar a rotina');
    await user(B,'select public.prisma_clear_memory()');
    assert.equal((await user(B,'select memory_summary from public.prisma_preferences')).rows[0].memory_summary,'');
    await assert.rejects(()=>user(B,'update public.prisma_preferences set memory_summary=$1',['x'.repeat(1201)]),e=>e.code==='23514');
    await assert.rejects(()=>user(B,'update public.prisma_preferences set retention_days=1'),e=>e.code==='23514');
  });
  console.log(`Prisma SQL: ${passed} verificações aprovadas em banco descartável, sem usuários reais.`);
} finally { await db.stop(); }
