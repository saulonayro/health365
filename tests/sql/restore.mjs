import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawn} from 'node:child_process';
import {cloudEnvironment,copyTables,catalog,selectedCatalog,dataOrder,tableScope,reorderCopies,prepareSql,assertEmpty,validateRestored,SOURCE,TARGET} from '../../scripts/database-restore.mjs';
import {temporaryPostgres,readSql} from './temporary-postgres.mjs';
import {runPostgresTool} from '../../scripts/database-backup.mjs';
// Apenas dados integralmente ficticios deste arquivo. Nunca usado no ensaio real.
async function fixtureSql(args,env,input){
  return new Promise((yes,no)=>{
    const child=spawn('C:/Program Files/PostgreSQL/18/bin/psql.exe',args,{windowsHide:true,env:{...process.env,...env},stdio:['pipe','ignore','pipe']});
    let diagnostic='';child.stderr.on('data',b=>diagnostic+=b);child.stdin.on('error',()=>{});
    child.on('error',no);child.on('close',code=>code===0?yes(Buffer.alloc(0)):no(new Error('Fixture: '+diagnostic)));child.stdin.end(input);
  });
}
async function fixtureRestoreTool(name,args,{input}={}){
  return new Promise((yes,no)=>{
    const child=spawn('C:/Program Files/PostgreSQL/18/bin/'+name+'.exe',args,{windowsHide:true,stdio:['pipe','pipe','pipe']});
    const chunks=[];let diagnostic='';child.stdout.on('data',b=>chunks.push(b));child.stderr.on('data',b=>diagnostic+=b);child.stdin.on('error',()=>{});
    child.on('error',no);child.on('close',code=>code===0?yes(Buffer.concat(chunks)):no(new Error('Fixture '+name+': '+diagnostic)));child.stdin.end(input);
  });
}

test('destino e TLS fixos; origem e destinos alternativos recusados',()=>{
  const e=cloudEnvironment('ficticia','public-ca.pem');
  assert.equal(e.PGUSER,'postgres.'+TARGET);assert.equal(e.PGHOST,'aws-1-sa-east-1.pooler.supabase.com');
  assert.equal(e.PGSSLMODE,'verify-full');assert.ok(!e.PGOPTIONS.includes('replica'));
  assert.throws(()=>cloudEnvironment('ficticia','ca',SOURCE));
  assert.throws(()=>cloudEnvironment('ficticia','ca',TARGET,'localhost'));
});
test('contagem COPY preserva escapes e bloqueia perda silenciosa de dados fora do escopo',()=>{
  assert.deepEqual(copyTables('COPY public.exemplo (id, nome) FROM stdin;\n1\tlinha\\nsegunda linha\n\\.\n')[0],{schema:'public',table:'exemplo',columns:['id','nome'],rows:1});
  assert.throws(()=>copyTables('COPY public.exemplo (id) FROM stdin;\n1'));
  assert.throws(()=>tableScope({schema:'vault',table:'secrets',rows:1}));
  assert.throws(()=>tableScope({schema:'realtime',table:'privado',rows:1}));
  assert.equal(tableScope({schema:'auth',table:'schema_migrations',rows:10}),'managed_migrations_preserved');
});
test('catalogo reconhece ACLs gerenciadas de pg_catalog, sem seleciona-las para restauracao',()=>{
  const entries=catalog('120; 0 0 ACL pg_catalog FUNCTION pg_config() supabase_admin\n121; 0 0 TABLE DATA public profiles postgres\n');
  assert.equal(entries[0].schema,'pg_catalog');assert.equal(entries[0].type,'ACL');
  assert.throws(()=>catalog('122; 0 0 entrada sem descritor valido\n'),e=>e.message==='archive_catalog_entry_unrecognized'&&e.safeDetail.catalogEntry.startsWith('122;'));
});
test('regressao da entrada real pgbouncer: reconhecer nao significa importar configuracao interna',()=>{
  const entries=catalog('333; 1255 16391 FUNCTION pgbouncer get_auth(text) supabase_admin\n334; 0 0 ACL pg_catalog FUNCTION pg_config() supabase_admin\n335; 0 0 TABLE DATA public profiles postgres\n');
  assert.equal(entries[0].schema,'pgbouncer');assert.equal(entries[0].type,'FUNCTION');
  const selected=selectedCatalog(entries,[{schema:'public',table:'profiles',rows:0}],[]);
  assert.deepEqual(selected.map(e=>e.id),['335']);
  const future=catalog('336; 0 0 TABLE DATA internal_future_2040 records postgres\n');
  assert.equal(future[0].schema,'internal_future_2040');
  assert.throws(()=>tableScope({schema:future[0].schema,table:'records',rows:1}));
  const check=catalog('5066; 2606 16859 CHECK CONSTRAINT public contact_messages contact_raw_size health365_test_admin\n');
  assert.equal(check[0].type,'CHECK CONSTRAINT');assert.equal(check[0].schema,'public');
});
test('regressao 42501: defaults da role reservada supabase_admin nao sao importados',()=>{
  const entries=catalog('2518; 826 16492 DEFAULT ACL public DEFAULT PRIVILEGES FOR TABLES postgres\n2522; 826 16496 DEFAULT ACL public DEFAULT PRIVILEGES FOR TABLES supabase_admin\n335; 0 0 TABLE DATA public profiles postgres\n');
  const selected=selectedCatalog(entries,[{schema:'public',table:'profiles',rows:0}],[],'postgres');
  assert.deepEqual(selected.map(e=>e.id),['2518','335']);
});
test('dependencias ordenadas sem desativar FKs e ciclos bloqueados',()=>{
  const e=[{schema:'auth',name:'identities'},{schema:'auth',name:'users'},{schema:'storage',name:'objects'},{schema:'storage',name:'buckets'}];
  const d=[{child:'auth.identities',parent:'auth.users'},{child:'storage.objects',parent:'storage.buckets'}];
  const ordered=dataOrder(e,d).map(v=>v.name);
  assert.ok(ordered.indexOf('users')<ordered.indexOf('identities'));
  assert.ok(ordered.indexOf('buckets')<ordered.indexOf('objects'));
  assert.throws(()=>dataOrder(e,[...d,{child:'auth.users',parent:'auth.identities'}]));
});
test('SQL de COPY reordenado somente em RAM, sem alterar valores ou DDL',()=>{
  const input='select 1;\nCOPY auth.identities (id) FROM stdin;\n2\n\\.\nCOPY auth.users (id) FROM stdin;\n1\n\\.\nselect 2;\n';
  assert.equal(reorderCopies(input,['auth.users','auth.identities']),'select 1;\nCOPY auth.users (id) FROM stdin;\n1\n\\.\nCOPY auth.identities (id) FROM stdin;\n2\n\\.\nselect 2;\n');
  assert.throws(()=>reorderCopies(input,['auth.users']));
});

test('restaura fixture em plataforma existente, preserva migracoes, RLS, ACL e rollback',async()=>{
  const source=await temporaryPostgres();let bytes,platform;
  try{
    platform=await readSql('tests/sql/platform-fixture.sql');
    await source.admin.query(platform);
    await source.admin.query("create role supabase_admin nologin; alter default privileges for role supabase_admin in schema public grant select on tables to anon;");
    await source.admin.query("create schema pgbouncer; create function pgbouncer.get_auth(text) returns text language sql as $$select 'SOURCE'::text$$;");
    await source.admin.query("create table auth.schema_migrations(version text primary key); insert into auth.schema_migrations values('antiga'); create table storage.migrations(id integer primary key); insert into storage.migrations values(1);");
    for(const n of ['01-instalar-health365.sql','04-prisma.sql','06-prisma-retention.sql','12-seguranca-contato.sql','13-prisma-memoria-revisavel.sql'])await source.admin.query(await readSql('supabase/sql/'+n));
    await source.admin.query("insert into public.contact_messages(nome,email,mensagem) values('Fixture','fixture@example.invalid','Mensagem inteiramente ficticia para teste de restauracao.')");
    const c=source.admin.connectionParameters;
    bytes=await runPostgresTool('pg_dump',['--format=custom','--no-password'],{env:{PGHOST:c.host,PGPORT:String(c.port),PGUSER:c.user,PGPASSWORD:c.password,PGDATABASE:'postgres',PGSSLMODE:'disable'}});
  }finally{await source.stop();}
  const target=await temporaryPostgres();let plan;
  try{
    // Baseline gerenciada mais nova, ainda vazia de usuarios/dados do app.
    await target.admin.query(platform);
    await target.admin.query("create role supabase_admin nologin; alter default privileges for role supabase_admin in schema public grant select on tables to authenticated;");
    const reservedAcl=(await target.admin.query("select defaclobjtype,defaclacl::text from pg_default_acl where defaclrole='supabase_admin'::regrole order by defaclobjtype")).rows;
    await target.admin.query("create schema pgbouncer; create function pgbouncer.get_auth(text) returns text language sql as $$select 'BASELINE'::text$$;");
    await target.admin.query("delete from auth.users; create table auth.schema_migrations(version text primary key); insert into auth.schema_migrations values('nova'); create table storage.migrations(id integer primary key); insert into storage.migrations values(2);");
    await assertEmpty(target.admin);
    let tocMetadata;
    plan=await prepareSql(bytes,target.admin,fixtureRestoreTool,undefined,text=>{tocMetadata=text;});
    assert.ok(tocMetadata.includes('FUNCTION pgbouncer get_auth(text)'));
    assert.ok(!tocMetadata.includes('fixture@example.invalid')&&!tocMetadata.includes('CREATE FUNCTION'));
    assert.ok(plan.excluded.some(t=>t.reason==='managed_migrations_preserved'));
    const c=target.admin.connectionParameters;
    const env={PGHOST:c.host,PGPORT:String(c.port),PGUSER:c.user,PGPASSWORD:c.password,PGDATABASE:'postgres',PGSSLMODE:'disable'};
    const args=['--no-psqlrc','--no-password','--quiet','--single-transaction','--set=ON_ERROR_STOP=1','--file=-'];
    // Falha artificial apos importar deve reverter DDL e linhas, sem remover protecoes.
    const broken=Buffer.concat([plan.sql,Buffer.from('\nselect * from public.fixture_relation_does_not_exist;\n')]);
    await assert.rejects(runPostgresTool('psql',args,{env,input:broken}));broken.fill(0);
    await assertEmpty(target.admin);
    const output=await fixtureSql(args,env,plan.sql);output.fill(0);
    const result=await validateRestored(target.admin,plan);
    assert.ok(result.rowCountsMatch&&result.anonymousAccessChecked&&result.accountIsolationChecked);
    assert.ok(result.tablesChecked>4);
    assert.equal((await target.admin.query('select version from auth.schema_migrations')).rows[0].version,'nova');
    assert.equal((await target.admin.query('select id from storage.migrations')).rows[0].id,2);
    assert.equal((await target.admin.query("select pgbouncer.get_auth('fixture') value")).rows[0].value,'BASELINE');
    assert.deepEqual((await target.admin.query("select defaclobjtype,defaclacl::text from pg_default_acl where defaclrole='supabase_admin'::regrole order by defaclobjtype")).rows,reservedAcl);
    assert.equal((await target.admin.query('select count(*)::int n from public.contact_messages')).rows[0].n,1);
    await assert.rejects(assertEmpty(target.admin),'Recusa de segunda importacao/duplicacao.');
    console.log('PASS transacao, rollback real, contagens, migracoes novas, RLS, ACL e recusa de repeticao.');
  }finally{plan?.sql.fill(0);bytes?.fill(0);await target.stop();}
});
