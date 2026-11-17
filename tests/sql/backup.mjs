import assert from 'node:assert/strict';
import {temporaryPostgres,readSql} from './temporary-postgres.mjs';
import {runPostgresTool,sealBackup,openBackup} from '../../scripts/database-backup.mjs';

const db=await temporaryPostgres();
let dump,restoredBytes;
try {
  await db.admin.query(await readSql('tests/sql/platform-fixture.sql'));
  for(const path of ['01-instalar-health365.sql','04-prisma.sql','06-prisma-retention.sql','12-seguranca-contato.sql','13-prisma-memoria-revisavel.sql']) {
    await db.admin.query(await readSql('supabase/sql/'+path));
  }
  await db.admin.query("insert into public.contact_messages(nome,email,mensagem) values('Teste isolado','teste@example.com','Somente fixture fictícia para backup.')");
  const connection=db.admin.connectionParameters;
  const localEnv={PGHOST:'127.0.0.1',PGPORT:String(connection.port),PGUSER:connection.user,
    PGPASSWORD:connection.password,PGDATABASE:'postgres',PGSSLMODE:'disable'};
  dump=await runPostgresTool('pg_dump',['--format=custom','--no-password'],{env:localEnv});
  assert.equal(dump.subarray(0,5).toString(),'PGDMP');
  const passphrase='frase ficticia para ensaio isolado de backup';
  restoredBytes=await openBackup(await sealBackup(dump,passphrase),passphrase);
  const toc=await runPostgresTool('pg_restore',['--list'],{input:restoredBytes});
  assert.match(toc.toString(),/TABLE DATA public contact_messages/);toc.fill(0);
  await db.admin.query('create database health365_backup_restore');
  await runPostgresTool('pg_restore',['--exit-on-error','--single-transaction','--no-owner','--dbname=health365_backup_restore'],{
    env:{...localEnv,PGDATABASE:'health365_backup_restore'},input:restoredBytes
  });
  const restored=await db.connect('health365_backup_restore');
  assert.equal((await restored.query('select count(*)::int n from public.contact_messages')).rows[0].n,1);
  assert.equal((await restored.query('select count(*)::int n from public.profiles')).rows[0].n,1);
  assert.equal((await restored.query("select relrowsecurity enabled from pg_class where oid='public.profiles'::regclass")).rows[0].enabled,true);
  assert.equal((await restored.query("select has_any_column_privilege('anon','public.contact_messages','INSERT') allowed")).rows[0].allowed,false);
  assert.equal((await restored.query("select count(*)::int n from information_schema.columns where table_name='prisma_preferences' and column_name='memory_summary'")).rows[0].n,1);
  console.log('PASS pg_dump → criptografia → descriptografia em memória → pg_restore em banco novo: dados, RLS, ACL de contato e memória preservados.');
  console.log('Somente fixture sintética local; não comprova restauração dos dados reais ou de toda a plataforma Supabase.');
} finally {dump?.fill(0);restoredBytes?.fill(0);await db.stop();}
