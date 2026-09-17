import { spawn } from 'node:child_process';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import pg from 'pg';

// Nunca usa DATABASE_URL, .env, serviço instalado, porta 5432 ou credenciais reais.
// Apenas binários existentes; cria cluster novo fora do site e remove após parar.
export async function temporaryPostgres() {
  const bin = process.env.HEALTH365_TEST_PG_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '/usr/lib/postgresql/18/bin');
  const executable = name => join(bin, name + (process.platform === 'win32' ? '.exe' : ''));
  await access(executable('initdb'));
  const directory = await mkdtemp(join(tmpdir(), 'health365-sql-test-'));
  const data = join(directory, 'data');
  const password = randomBytes(32).toString('hex');
  const passwordFile = join(directory,'password');
  const clients = new Set();
  let started = false;
  async function command(name,args) {
    return new Promise((yes,no) => {
      const child = spawn(executable(name),args,{windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,PGPASSWORD:undefined,PGSERVICE:undefined,PGSERVICEFILE:undefined,PGOPTIONS:undefined}});
      let output='';
      child.stdout.on('data', chunk => { output+=chunk; });
      child.stderr.on('data', chunk => { output+=chunk; });
      child.on('error',no);
      child.on('exit',code => code===0 ? yes(output) : no(new Error(`${name} (${code}): ${output}`)));
    });
  }
  async function stop() {
    await Promise.all([...clients].map(client=>client.end().catch(()=>{})));
    if (started) {
      await command('pg_ctl',['-D',data,'-m','fast','-w','stop']);
      started=false;
    }
    const target=resolve(directory);
    if (dirname(target)!==resolve(tmpdir()) || !basename(target).startsWith('health365-sql-test-') ||
        !resolve(data).startsWith(target+sep)) throw new Error('Recusa de limpeza: caminho de teste inesperado.');
    // No Windows, o processo pode liberar postgres.log alguns milissegundos
    // depois de pg_ctl confirmar a parada. Tentativas curtas evitam mascarar
    // o erro real do teste com um EBUSY de limpeza.
    for(let attempt=0;attempt<10;attempt++) {
      try {await rm(target,{recursive:true,force:true});break;}
      catch(error) {
        if(error.code!=='EBUSY' || attempt===9) throw error;
        await new Promise(resolveDelay=>setTimeout(resolveDelay,100));
      }
    }
  }
  try {
    await writeFile(passwordFile,password,{mode:0o600});
    await command('initdb',['-D',data,'-U','health365_test_admin','--pwfile='+passwordFile,'--auth=scram-sha-256','--no-locale','--encoding=UTF8','--no-instructions']);
    const server=createServer();
    await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes);});
    const port=server.address().port;
    await new Promise((yes,no)=>server.close(error=>error?no(error):yes()));
    // pg_ctl inicia somente o cluster recém-criado, em loopback e porta livre.
    await command('pg_ctl',['-D',data,'-l',join(directory,'postgres.log'),'-o',`-h 127.0.0.1 -p ${port} -c max_connections=20`,'-w','start']);
    started=true;
    async function connect(databaseName='postgres') {
      const client=new pg.Client({host:'127.0.0.1',port,user:'health365_test_admin',password,database:databaseName,
        ssl:false,connectionTimeoutMillis:5000,statement_timeout:15000,application_name:'health365-sql-isolated-test'});
      await client.connect(); clients.add(client); client.once('end',()=>clients.delete(client));
      return client;
    }
    const admin=await connect();
    const version=(await admin.query('select version()')).rows[0].version;
    console.log('PostgreSQL de teste: '+version.split(' on ')[0]+'; loopback; cluster descartável.');
    return {admin,connect,stop,version};
  } catch(error) {
    // Não apagar arquivos se pg_ctl falhou depois de iniciar um processo.
    try {
      await access(join(data,'postmaster.pid'));
      started=true;
    } catch {}
    try { await stop(); } catch(cleanup) { error.message+=`\nLimpeza não confirmada: ${directory}: ${cleanup.message}`; }
    throw error;
  }
}

export const readSql=relative=>readFile(new URL('../../'+relative,import.meta.url),'utf8');
