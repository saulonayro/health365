import assert from 'node:assert/strict';
import {temporaryPostgres,readSql} from './temporary-postgres.mjs';
const db=await temporaryPostgres();
async function as(role,sql){const c=await db.connect();try{await c.query('begin');await c.query(`set local role ${role}`);const r=await c.query(sql);await c.query('commit');return r;}catch(e){await c.query('rollback');throw e;}finally{await c.end();}}
try {
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
  await db.admin.query(await readSql('supabase/sql/01-instalar-health365.sql'));
  // Simula o grant legado para provar que a migração remove também ACL de coluna.
  await db.admin.query('grant insert(user_id,nome,email,mensagem) on public.contact_messages to anon,authenticated');
  await db.admin.query(await readSql('supabase/sql/12-seguranca-contato.sql'));
  for(const role of ['anon','authenticated']) {
    assert.equal((await db.admin.query(`select has_any_column_privilege('${role}','public.contact_messages','INSERT') allowed`)).rows[0].allowed,false);
    await assert.rejects(()=>as(role,"insert into public.contact_messages(nome,email,mensagem) values('Teste','t@example.com','Contato válido de teste.')"),e=>e.code==='42501');
    await assert.rejects(()=>as(role,'select public.claim_contact_budget()'),e=>e.code==='42501');
  }
  const results=await Promise.all(Array.from({length:10},()=>as('service_role','select public.claim_contact_budget() allowed')));
  assert.equal(results.filter(r=>r.rows[0].allowed).length,5);
  await as('service_role',"insert into public.contact_messages(nome,email,mensagem) values('Teste','t@example.com','Contato válido de teste.')");
  await assert.rejects(()=>as('service_role',"insert into public.contact_messages(nome,email,mensagem) values(repeat(' ',200)||'Teste','t@example.com','Contato válido de teste.')"),e=>e.code==='23514');
  assert.ok((await db.admin.query("select indexname from pg_indexes where indexname='atividade_pontos_parent_owner_idx'")).rowCount);
  console.log('Segurança SQL: ACL de coluna/anon/autenticado, quota concorrente, envio de servidor, tamanho bruto e índice aprovados.');
} finally {await db.stop();}
