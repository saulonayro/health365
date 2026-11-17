// Ensaio operacional isolado. Nenhum endpoint do site é alterado.
import assert from 'node:assert/strict';
import {readFile,writeFile,realpath,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,sep,basename,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {emitKeypressEvents} from 'node:readline';
import pg from 'pg';
import {openBackup,runPostgresTool,backupCertificateBundle} from './database-backup.mjs';

const ROOT=resolve(import.meta.dirname,'..');
const FOLDER=join(ROOT,'backups','database');
export const SOURCE='qvlrehdgsdlpgjyhllbc';
export const TARGET='wuffbqivpzzzuykzokvs';
const HOST='aws-1-sa-east-1.pooler.supabase.com'; // Confirmado no Connect do destino.
const appSchemas=new Set(['public','health365_private','supabase_migrations']);
const qi=s=>'"'+s.replaceAll('"','""')+'"';
const key=t=>t.schema+'.'+t.table;
const copyStart=/^COPY ((?:"(?:[^"]|"")+"|[\w$]+))\.((?:"(?:[^"]|"")+"|[\w$]+)) \((.*)\) FROM stdin;$/;
const uq=s=>s.startsWith('"')?s.slice(1,-1).replaceAll('""','"'):s;
// O pg_restore lista descritores em maiúsculas, seguidos do schema e do nome.
// Os schemas deste projeto são identificadores minúsculos. Nomes fora deste
// formato param com diagnóstico; a seleção para importação segue independente.
// Reconhecer metadados internos NÃO autoriza restaurar seus objetos.
const tocLine=/^(\d+); \d+ \d+ ([A-Z][A-Z -]*?) (-|[a-z_][a-z0-9_$]*) (.+)$/;

export function cloudEnvironment(password,certificate,target=TARGET,host=HOST) {
  assert.equal(target,TARGET,'Recusa do destino: apenas o projeto de teste é permitido.');
  assert.notEqual(target,SOURCE);assert.equal(host,HOST);
  assert.ok(password&&!/[\r\n\0]/.test(password));
  return {PGHOST:HOST,PGPORT:'5432',PGDATABASE:'postgres',PGUSER:'postgres.'+TARGET,
    PGPASSWORD:password,PGSSLMODE:'verify-full',PGSSLROOTCERT:certificate,PGCONNECT_TIMEOUT:'15',
    PGAPPNAME:'health365-isolated-restore-test',
    PGOPTIONS:'-c statement_timeout=120000 -c lock_timeout=5000 -c idle_in_transaction_session_timeout=120000'};
}

export function copyTables(sql) {
  const tables=[];let active;
  for(const line of sql.split(/\r?\n/)) {
    if(active){if(line==='\\.'){tables.push(active);active=undefined;}else active.rows++;continue;}
    const m=line.match(copyStart);
    if(m)active={schema:uq(m[1]),table:uq(m[2]),columns:m[3].split(',').map(s=>uq(s.trim())),rows:0};
  }
  assert.ok(!active,'COPY incompleto.');
  assert.equal(new Set(tables.map(key)).size,tables.length,'COPY duplicado.');
  return tables;
}

export function catalog(text) {
  const out=[];
  for(const line of text.split(/\r?\n/)) {
    if(!/^\d+;/.test(line))continue;
    const m=line.match(tocLine);
    if(!m){const e=new Error('archive_catalog_entry_unrecognized');e.safeDetail={catalogEntry:line.slice(0,512)};throw e;}
    const owner=/\s$/.test(m[4])?'':m[4].slice(m[4].lastIndexOf(' ')+1);
    const name=owner?m[4].slice(0,m[4].lastIndexOf(' ')):m[4].trimEnd();
    out.push({id:m[1],type:m[2],schema:m[3],name,owner,line});
  }
  assert.ok(out.length);return out;
}

export function tableScope(t) {
  if(appSchemas.has(t.schema))return 'restore';
  if(t.schema==='auth'&&t.table!=='schema_migrations')return 'restore';
  if(t.schema==='storage'&&!['migrations','buckets_vectors','vector_indexes'].includes(t.table))return 'restore';
  if(['auth','realtime'].includes(t.schema)&&t.table==='schema_migrations'||t.schema==='storage'&&t.table==='migrations')return 'managed_migrations_preserved';
  if(t.rows!==0){const e=new Error('unsupported_nonempty_platform_table');e.safeDetail={schema:t.schema,table:t.table,rows:t.rows};throw e;}
  return t.schema==='vault'?'empty_vault_preserved':'empty_platform_table_preserved';
}

export function dataOrder(entries,dependencies) {
  const todo=[...entries],out=[],selected=new Set(entries.map(e=>e.schema+'.'+e.name)),done=new Set();
  while(todo.length){
    const i=todo.findIndex(e=>!dependencies.some(d=>d.child===e.schema+'.'+e.name&&selected.has(d.parent)&&!done.has(d.parent)&&d.child!==d.parent));
    assert.notEqual(i,-1,'Dependência cíclica: nenhuma proteção será desabilitada.');
    const [e]=todo.splice(i,1);out.push(e);done.add(e.schema+'.'+e.name);
  }
  return out;
}

// A entrada do pg_restore vem da RAM por pipe e não permite seek. Geramos o SQL
// na ordem original do arquivo e só então ordenamos os blocos COPY em memória.
// Assim não precisamos gravar um dump descriptografado no disco.
export function reorderCopies(sql,order){
  const lines=sql.split('\n'),parts=[],blocks=new Map();
  for(let i=0;i<lines.length;i++){
    const m=lines[i].replace(/\r$/,'').match(copyStart);
    if(!m){parts.push(lines[i]);continue;}
    const start=i,k=uq(m[1])+'.'+uq(m[2]);
    while(i<lines.length&&lines[i].replace(/\r$/,'')!=='\\.')i++;
    assert.ok(i<lines.length);assert.ok(!blocks.has(k));
    blocks.set(k,lines.slice(start,i+1).join('\n'));parts.push({copy:true});
  }
  assert.equal(order.length,blocks.size);assert.equal(new Set(order).size,order.length);
  let next=0;
  return parts.map(p=>typeof p==='string'?p:(assert.ok(blocks.has(order[next])),blocks.get(order[next++]))).join('\n');
}

export function selectedCatalog(entries,tables,dependencies,restoreOwner='postgres') {
  const wanted=new Set(tables.filter(t=>tableScope(t)==='restore').map(key));
  const managedData=dataOrder(entries.filter(e=>e.type==='TABLE DATA'&&wanted.has(e.schema+'.'+e.name)&&!appSchemas.has(e.schema)),dependencies);
  const app=entries.filter(e=>{
    // --no-owner não remove ALTER DEFAULT PRIVILEGES FOR ROLE. As regras de
    // roles reservadas pertencem à plataforma e devem permanecer as do destino.
    if(e.type==='DEFAULT ACL')return appSchemas.has(e.schema)&&e.owner===restoreOwner;
    if(e.type==='TABLE DATA')return wanted.has(e.schema+'.'+e.name)&&appSchemas.has(e.schema);
    if(e.type==='SCHEMA')return ['health365_private','supabase_migrations'].includes(e.name);
    if(e.schema==='-'&&e.type==='ACL')return ['SCHEMA public','SCHEMA health365_private','SCHEMA supabase_migrations'].includes(e.name);
    return appSchemas.has(e.schema)&&!['PUBLICATION','PUBLICATION TABLE','SUBSCRIPTION','EVENT TRIGGER'].includes(e.type);
  });
  // Os dados gerenciados precedem os dados do app. Triggers customizados entram depois.
  const index=app.findIndex(e=>e.type==='TABLE DATA');
  assert.ok(index>=0);
  const custom=entries.filter(e=>e.type==='TRIGGER'&&e.schema==='auth'&&e.name==='users health365_auth_created'||e.type==='POLICY'&&e.schema==='storage');
  const managedSequences=entries.filter(e=>e.type==='SEQUENCE SET'&&['auth','storage'].includes(e.schema));
  return [...app.slice(0,index),...managedData,...app.slice(index),...custom,...managedSequences];
}

export async function prepareSql(bytes,client,runner=runPostgresTool,onInventory,onCatalog) {
  const toc=await runner('pg_restore',['--list'],{input:bytes});
  let entries;try{const text=toc.toString();await onCatalog?.(text);entries=catalog(text);}finally{toc.fill(0);}
  const plain=await runner('pg_restore',['--data-only','--file=-'],{input:bytes});
  const tables=copyTables(plain.toString());plain.fill(0);
  const expected=entries.filter(e=>e.type==='TABLE DATA').length;
  if(tables.length!==expected){const e=new Error('archive_copy_catalog_count_mismatch');e.safeDetail={copyTables:tables.length,catalogTables:expected};throw e;}
  await onInventory?.(tables.map(({schema,table,rows})=>({schema,table,rows})));
  const dependencies=(await client.query(`select nc.nspname||'.'||c.relname child,np.nspname||'.'||p.relname parent
    from pg_constraint f join pg_class c on c.oid=f.conrelid join pg_namespace nc on nc.oid=c.relnamespace
    join pg_class p on p.oid=f.confrelid join pg_namespace np on np.oid=p.relnamespace where f.contype='f'`)).rows;
  const managed=tables.filter(t=>tableScope(t)==='restore'&&!appSchemas.has(t.schema));
  for(const t of managed){
    const columns=new Set((await client.query('select column_name from information_schema.columns where table_schema=$1 and table_name=$2',[t.schema,t.table])).rows.map(r=>r.column_name));
    const missing=t.columns.filter(c=>!columns.has(c));
    if(missing.length){const e=new Error('managed_columns_incompatible');e.safeDetail={schema:t.schema,table:t.table,missingColumns:missing};throw e;}
    assert.equal((await client.query('select count(*)::int n from '+qi(t.schema)+'.'+qi(t.table))).rows[0].n,0,'Destino deve estar vazio.');
  }
  const restoreOwner=(await client.query('select current_user as restore_owner')).rows[0].restore_owner;
  const selected=selectedCatalog(entries,tables,dependencies,restoreOwner);
  const preservedManagedDefaults=entries.filter(e=>e.type==='DEFAULT ACL'&&appSchemas.has(e.schema)&&e.owner!==restoreOwner).map(({schema,name,owner})=>({schema,name,owner}));
  // A lista temporária contém só IDs/tipos de objetos, nunca dados de usuários.
  const dir=await mkdtemp(join(tmpdir(),'health365-restore-toc-'));
  let sql;
  try {
    const ids=new Set(selected.map(e=>e.id));
    const list=join(dir,'selected.list');await writeFile(list,entries.filter(e=>ids.has(e.id)).map(e=>e.line).join('\n')+'\n',{mode:0o600});
    sql=await runner('pg_restore',['--no-owner','--no-comments','--no-publications','--no-subscriptions','--use-list='+list,'--file=-'],{input:bytes});
  }finally{await rm(dir,{recursive:true,force:true});}
  // pg_dump restaura ACLs diferenciais em relação aos defaults da origem. Um
  // default mais permissivo no destino NÃO pode contaminar tabelas novas.
  // Tudo executa dentro da mesma transação; ACLs explícitas do arquivo seguem.
  const aclPrelude=['',' IN SCHEMA public'].flatMap(scope=>[
    'ALTER DEFAULT PRIVILEGES'+scope+' REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;',
    'ALTER DEFAULT PRIVILEGES'+scope+' REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role;',
    'ALTER DEFAULT PRIVILEGES'+scope+' REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;'
  ]).join('\n')+'\n';
  const text=aclPrelude+reorderCopies(sql.toString(),selected.filter(e=>e.type==='TABLE DATA').map(e=>e.schema+'.'+e.name));
  sql.fill(0);sql=Buffer.from(text);
  assert.ok(!/SET session_replication_role|DISABLE TRIGGER|^CREATE (?:EXTENSION|EVENT TRIGGER|PUBLICATION|SUBSCRIPTION)/m.test(text));
  const selectedTables=tables.filter(t=>tableScope(t)==='restore');
  assert.equal(copyTables(text).length,selectedTables.length);
  return {sql,tables:selectedTables,excluded:tables.filter(t=>tableScope(t)!=='restore').map(t=>({schema:t.schema,table:t.table,rows:t.rows,reason:tableScope(t)})),
    objects:selected.length,custom:customMetadata(selected),preservedManagedDefaults};
}
const customMetadata=entries=>entries.filter(e=>e.schema==='auth'&&e.type==='TRIGGER'||e.schema==='storage'&&e.type==='POLICY').map(({type,schema,name})=>({type,schema,name}));

export async function assertEmpty(client) {
  const r=(await client.query(`select (select count(*) from pg_tables where schemaname in ('public','health365_private','supabase_migrations'))::int app_tables,
    (select count(*) from auth.users)::int users,(select count(*) from storage.buckets)::int buckets`)).rows[0];
  assert.deepEqual(r,{app_tables:0,users:0,buckets:0},'O projeto não está vazio: nenhuma exclusão será feita.');
}

async function checks(client,plan) {
  const result={tablesChecked:0,rowCountsMatch:false,anonymousAccessChecked:false,accountIsolationChecked:false};
  for(const t of plan.tables){
    assert.equal((await client.query('select count(*)::text n from '+qi(t.schema)+'.'+qi(t.table))).rows[0].n,String(t.rows));result.tablesChecked++;
  }
  result.rowCountsMatch=true;
  const unsafe=(await client.query("select tablename from pg_tables where schemaname='public' and not rowsecurity")).rows;
  assert.equal(unsafe.length,0,'Todas as tabelas públicas devem manter RLS.');
  assert.equal((await client.query("select has_any_column_privilege('anon','public.contact_messages','INSERT') allowed")).rows[0].allowed,false);
  for(const role of ['anon','authenticated']){
    for(const table of ['profiles','metricas_diarias','prisma_turns','contact_messages']){
      await client.query('begin');
      try{
        await client.query('set local role '+qi(role));
        await client.query("select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-999999999999',true)");
        assert.equal((await client.query('select count(*)::int n from public.'+qi(table))).rows[0].n,0);
      }catch(e){if(e.code!=='42501')throw e;}finally{await client.query('rollback');}
    }
  }
  result.anonymousAccessChecked=true;result.accountIsolationChecked=true;
  // Caso positivo: uma conta real do arquivo deve enxergar o proprio perfil,
  // sem trazer nomes, emails ou identificadores para o console/relatorio.
  const owner=(await client.query('select id from public.profiles limit 1')).rows[0]?.id;
  if(owner){
    await client.query('begin');
    try{
      await client.query('set local role authenticated');
      await client.query("select set_config('request.jwt.claim.sub',$1,true)",[owner]);
      assert.equal((await client.query('select count(*)::int n from public.profiles where id=$1',[owner])).rows[0].n,1);
      assert.equal((await client.query('select count(*)::int n from public.profiles where id<>$1',[owner])).rows[0].n,0);
      result.ownerAccessChecked=true;
    }finally{await client.query('rollback');}
  }
  for(const e of plan.custom){
    const count=e.type==='POLICY'?(await client.query('select count(*)::int n from pg_policies where schemaname=$1 and tablename=$2 and policyname=$3',[e.schema,e.name.split(' ')[0],e.name.split(' ').slice(1).join(' ')])).rows[0].n:
      (await client.query(`select count(*)::int n from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname=$1 and c.relname=$2 and t.tgname=$3`,[e.schema,e.name.split(' ')[0],e.name.split(' ').slice(1).join(' ')])).rows[0].n;
    assert.equal(count,1,'Trigger/política deve ser preservado.');
  }
  result.customSecurityObjectsChecked=plan.custom.length;
  return result;
}
export async function validateRestored(client,plan){return checks(client,plan);}

async function secret(question){
  assert.ok(process.stdin.isTTY&&process.stdout.isTTY);
  process.stdout.write(question+' (asteriscos; Enter confirma): ');
  emitKeypressEvents(process.stdin);process.stdin.setRawMode(true);process.stdin.resume();
  return new Promise((yes,no)=>{
    let value='';
    function finish(err){process.stdin.off('keypress',onKey);process.stdin.setRawMode(false);process.stdin.pause();console.log();if(err)no(err);else yes(value);value='';}
    function onKey(text,k={}){
      if(k.ctrl&&['c','d'].includes(k.name))return finish(new Error('cancelled'));
      if(['return','enter'].includes(k.name))return finish();
      if(k.name==='backspace'){if(value){value=Array.from(value).slice(0,-1).join('');process.stdout.write('\b \b');}return;}
      if(!k.ctrl&&!k.meta&&text&&!/[\x00-\x1f\x7f]/.test(text)&&value.length+text.length<=512){value+=text;process.stdout.write('*'.repeat(Array.from(text).length));}
    }
    process.stdin.on('keypress',onKey);
  });
}

async function main(){
  assert.ok(process.argv.slice(2).every(arg=>['--restore','--window'].includes(arg))&&process.argv.includes('--restore'), 'Exige --restore; não aceita credenciais em argumentos.');
  assert.ok(process.stdin.isTTY&&process.stdout.isTTY,'Exige terminal interativo.');
  const manifest=JSON.parse(await readFile(join(FOLDER,'latest-result.json'),'utf8'));
  assert.equal(manifest.project,SOURCE);
  // O manifesto antigo pode conter caminho absoluto de outra máquina. O arquivo
  // deve estar na pasta local de backups; nunca seguir um caminho arbitrário.
  const base=await realpath(FOLDER),file=await realpath(join(FOLDER,basename(manifest.file)));
  assert.ok(file.startsWith(base+sep)&&file.endsWith('.h365backup'));
  const sealed=await readFile(file);assert.equal(createHash('sha256').update(sealed).digest('hex'),manifest.sha256);
  const certificate=join(FOLDER,'restore-public-ca.pem');const ca=await backupCertificateBundle();await writeFile(certificate,ca,{mode:0o600});
  console.log('HEALTH365 - RESTAURACAO NO PROJETO DE TESTE\nDestino exclusivo: '+TARGET+'\nOrigem '+SOURCE+' nao sera conectada nem alterada.');
  console.log('Senha e frase ficam apenas em memoria. Nenhum dado pessoal sera exibido. Ctrl+C cancela.');
  let password=await secret('1/2 Senha do BANCO DO PROJETO DE TESTE (a que acabou de definir)'),phrase,bytes,plan,client,env;
  const report={sourceBackup:basename(file),sourceSha256:manifest.sha256,target:TARGET,testedAt:new Date().toISOString(),
    sourceUnmodified:true,restoreStarted:false,logicalRestoreVerified:false,platformRecoveryVerified:false,
    storageFilesIncluded:false,externalSettingsIncluded:false,credentialsStored:false};
  const reportFile=file+'.cloud-restore-test.json';
  try{
    report.stage='connect_and_empty_check';
    env=cloudEnvironment(password,certificate);
    client=new pg.Client({host:env.PGHOST,port:5432,user:env.PGUSER,password,database:'postgres',
      ssl:{ca,rejectUnauthorized:true},connectionTimeoutMillis:15000,statement_timeout:120000,application_name:env.PGAPPNAME});
    console.log('Conferindo conexao TLS e destino vazio...');await client.connect();await assertEmpty(client);
    phrase=await secret('2/2 Frase de protecao do BACKUP EXISTENTE (nao crie outra)');
    console.log('Entrada recebida. Autenticando o backup...');
    report.stage='open_encrypted_archive';
    try{bytes=await openBackup(sealed,phrase);}catch{throw new Error('backup_phrase_or_integrity');}finally{phrase='';}
    assert.equal(bytes.subarray(0,5).toString(),'PGDMP');
    console.log('Backup aberto. Conferindo tabelas, colunas e dependencias antes de escrever...');
    report.stage='archive_catalog_and_compatibility';
    plan=await prepareSql(bytes,client,undefined,async inventory=>{
      report.archiveInventory=inventory;
      await writeFile(reportFile,JSON.stringify(report,null,2)+'\n',{mode:0o600});
    },async metadata=>{
      // Apenas índice estrutural, sem SQL, registros, credenciais ou frase.
      // Permite diagnosticar o catálogo inteiro sem pedir credenciais por entrada.
      await writeFile(file+'.cloud-archive-catalog.txt',metadata,{mode:0o600});
    });
    report.tablesPlanned=plan.tables.length;report.excludedManagedTables=plan.excluded;report.objectsPlanned=plan.objects;
    report.preservedManagedDefaults=plan.preservedManagedDefaults;
    await assertEmpty(client);report.restoreStarted=true;await writeFile(reportFile,JSON.stringify(report,null,2)+'\n',{mode:0o600});
    console.log('Restaurando '+plan.tables.length+' tabelas em transacao unica. Nao feche a janela...');
    report.stage='restore_transaction';
    const output=await runPostgresTool('psql',['--no-psqlrc','--no-password','--quiet','--single-transaction','--set=ON_ERROR_STOP=1','--file=-'],{env,input:plan.sql,timeout:180000});output.fill(0);
    report.restoreCommitted=true;
    console.log('Importacao concluida. Conferindo contagens e isolamento por conta...');
    report.stage='verify_counts_and_security';
    Object.assign(report,await checks(client,plan));report.logicalRestoreVerified=true;report.status='passed_database_scope';
    console.log('RESTAURACAO DOS DADOS DO BANCO APROVADA.\nAvatares, chaves e configuracoes externas nao foram restaurados; nao e recuperacao completa do servico.');
  }catch(e){
    report.status=report.restoreCommitted?'verification_failed':report.restoreStarted?'transaction_not_confirmed':'preflight_blocked';
    report.reason=e.message==='backup_phrase_or_integrity'?e.message:/^[a-z_]+$/.test(e.message)?e.message:/^[0-9A-Z]{5}$/.test(e.code||'')?e.code:'safety_check_or_compatibility';
    if(e.safeDetail)report.diagnostic=e.safeDetail;
    console.log('TESTE NAO APROVADO. Motivo: '+report.reason+'. Nenhum erro contendo dados pessoais sera exibido.');process.exitCode=2;
  }finally{
    password='';phrase='';if(env)delete env.PGPASSWORD;bytes?.fill(0);plan?.sql.fill(0);await client?.end().catch(()=>{});
    await writeFile(reportFile,JSON.stringify(report,null,2)+'\n',{mode:0o600});
    console.log('Resultado seguro gravado. Senhas nao foram salvas.');
  }
}
async function closeWindow(){
  if(!process.stdin.isTTY)return;
  console.log('\nTESTE ENCERRADO. Nao digite senhas. Pressione Enter para fechar a janela.');
  emitKeypressEvents(process.stdin);process.stdin.setRawMode(true);process.stdin.resume();
  await new Promise(yes=>{function end(text,k={}){if(['return','enter'].includes(k.name)||k.ctrl&&k.name==='c'){process.stdin.off('keypress',end);process.stdin.setRawMode(false);process.stdin.pause();yes();}}process.stdin.on('keypress',end);});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(process.argv.length===2||process.argv[2]==='--help') {
    console.log('Uso: node scripts/database-restore.mjs --restore [--window]\nSomente terminal interativo e projeto de teste fixo, obrigatoriamente vazio. Nunca aceita senha em argumentos. Veja docs/BACKUP-E-RESTAURACAO.md.');
  } else {
    process.title='Health365 - PROJETO DE TESTE - Restauracao';
    main().catch(()=>{console.log('Falha local antes da restauracao. Nenhuma credencial sera exibida.');process.exitCode=1;})
      .finally(async()=>{if(process.argv.includes('--window'))await closeWindow();});
  }
}
