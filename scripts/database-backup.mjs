// Operação local e manual. Nunca importado pelo frontend ou pelo APK.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt, X509Certificate } from 'node:crypto';
import { promisify } from 'node:util';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { rootCertificates } from 'node:tls';
import { emitKeypressEvents } from 'node:readline';

const derive=promisify(scrypt);
const MAGIC=Buffer.from('H365BK01');
const PROJECT='qvlrehdgsdlpgjyhllbc';
const MAX_BYTES=128*1024*1024;
const root=resolve(import.meta.dirname,'..');
const bin='C:/Program Files/PostgreSQL/18/bin';

// Certificado PÚBLICO do link Download certificate no painel do Health365:
// https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt
// Não contém chave privada. O pin evita aceitar outra CA por substituição do arquivo.
export async function backupCertificateBundle(pem,now=Date.now()) {
  pem??=await readFile(join(import.meta.dirname,'data','supabase-root-2021.crt'),'utf8');
  const certificate=new X509Certificate(pem);
  if(!certificate.ca||!certificate.verify(certificate.publicKey)||
    certificate.fingerprint256!=='80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA'||
    now<Date.parse(certificate.validFrom)||now>Date.parse(certificate.validTo))throw new Error('tls_ca_untrusted');
  return [pem,...rootCertificates].join('\n');
}

async function keyFor(passphrase,salt) {
  if(typeof passphrase!=='string'||passphrase.length<20||passphrase.length>512) throw new Error('backup_passphrase_length');
  return derive(passphrase,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024});
}

export async function sealBackup(bytes,passphrase) {
  const salt=randomBytes(32),iv=randomBytes(12);
  const header=Buffer.concat([MAGIC,salt,iv]);
  const key=await keyFor(passphrase,salt);
  try {
    const cipher=createCipheriv('aes-256-gcm',key,iv); cipher.setAAD(header);
    return Buffer.concat([header,cipher.update(bytes),cipher.final(),cipher.getAuthTag()]);
  } finally {key.fill(0);}
}

// Não devolve plaintext antes da autenticação GCM; nenhuma senha é persistida.
export async function openBackup(bytes,passphrase) {
  if(bytes.length<68||!bytes.subarray(0,8).equals(MAGIC))throw new Error('backup_invalid_format');
  const key=await keyFor(passphrase,bytes.subarray(8,40));
  let pending;
  try {
    const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(40,52));
    cipher.setAAD(bytes.subarray(0,52)); cipher.setAuthTag(bytes.subarray(-16));
    pending=cipher.update(bytes.subarray(52,-16));
    return Buffer.concat([pending,cipher.final()]);
  } finally {key.fill(0);pending?.fill(0);}
}

export function backupConnection(password,certificate) {
  return {args:['--format=custom','--compress=gzip:6','--no-password','--lock-wait-timeout=5000'],env:{
    PGHOST:'aws-0-sa-east-1.pooler.supabase.com',PGPORT:'5432',PGDATABASE:'postgres',
    PGUSER:`postgres.${PROJECT}`,PGPASSWORD:password,PGSSLMODE:'verify-full',PGSSLROOTCERT:certificate,
    PGCONNECT_TIMEOUT:'15',PGAPPNAME:'health365-manual-backup',
    PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=300000 -c lock_timeout=5000'
  }};
}

export function backupFailure(stderr='') {
  if(/password authentication failed|password is incorrect|SASL authentication/i.test(stderr))return 'authentication';
  if(/certificate|SSL error|TLS/i.test(stderr))return 'tls';
  if(/permission denied|row.level security/i.test(stderr))return 'permission';
  if(/timeout|timed out|could not translate host|could not connect|connection refused/i.test(stderr))return 'network';
  return 'export';
}

// Captura apenas em RAM; stderr bruto nunca vai para console/relatório.
export async function runPostgresTool(name,args,{env={},input,timeout=300000}={}) {
  return new Promise((yes,no)=>{
    const cleanEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('PG')));
    const child=spawn(join(bin,name+'.exe'),args,{windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...cleanEnv,...env}});
    const chunks=[];let size=0,stderr='',failure;
    const timer=setTimeout(()=>{failure='timeout';child.kill();},timeout);
    child.stdout.on('data',chunk=>{
      size+=chunk.length;
      if(size>MAX_BYTES){failure='size_limit';child.kill();chunk.fill(0);}
      else chunks.push(chunk);
    });
    child.stderr.on('data',chunk=>{if(stderr.length<32768)stderr+=chunk.toString('utf8');});
    child.stdin.on('error',()=>{});
    child.on('error',()=>{failure='process';});
    child.on('close',code=>{
      clearTimeout(timer);
      if(code!==0||failure){for(const chunk of chunks)chunk.fill(0);no(new Error(failure||backupFailure(stderr)));}
      else {const bytes=Buffer.concat(chunks);for(const chunk of chunks)chunk.fill(0);yes(bytes);}
    });
    child.stdin.end(input);
  });
}

async function secret(question) {
  if(!process.stdin.isTTY||!process.stdout.isTTY)throw new Error('interactive_terminal_required');
  process.stdout.write(question+' (entrada oculta): ');
  emitKeypressEvents(process.stdin);process.stdin.setRawMode(true);process.stdin.resume();
  return new Promise((yes,no)=>{
    let value='';
    const finish=(error)=>{
      process.stdin.off('keypress',onKey);process.stdin.setRawMode(false);process.stdin.pause();
      process.stdout.write('\n');
      if(error)no(error);else yes(value);
      value='';
    };
    const onKey=(text,key={})=>{
      if(key.ctrl&&['c','d'].includes(key.name))return finish(new Error('cancelled'));
      if(key.name==='return'||key.name==='enter')return finish();
      if(key.name==='backspace'){value=Array.from(value).slice(0,-1).join('');return;}
      if(!key.ctrl&&!key.meta&&text&&!/[\x00-\x1f\x7f]/.test(text)&&value.length+text.length<=512)value+=text;
    };
    process.stdin.on('keypress',onKey);
  });
}

async function backup() {
  await access(join(bin,'pg_dump.exe'));await access(join(bin,'pg_restore.exe'));
  const folder=join(root,'backups','database');await mkdir(folder,{recursive:true,mode:0o700});
  // Falhar antes de pedir credenciais se a CA estiver ausente, alterada ou vencida.
  const certificate=join(folder,'public-ca.pem');
  await writeFile(certificate,await backupCertificateBundle(),{mode:0o600});
  console.log('HEALTH365 — BACKUP LOCAL CRIPTOGRAFADO\nProjeto exclusivo: '+PROJECT);
  console.log('Não altera o banco. Nunca envie senhas pelo chat. Ctrl+C cancela.');
  console.log('Escolha uma FRASE DE BACKUP separada da senha do banco, com ao menos 20 caracteres.');
  console.log('Guarde essa frase no gerenciador de senhas: sem ela, não será possível abrir a cópia.');
  let password=await secret('1/3 Senha PostgreSQL que você acabou de salvar');
  let passphrase=await secret('2/3 Crie a frase de proteção do backup');
  let confirmation=await secret('3/3 Repita a frase de proteção do backup');
  if(!password||passphrase!==confirmation||passphrase===password||passphrase.length<20)throw new Error('input_validation');
  confirmation='';
  let dump,opened;
  try {
    console.log('Conectando com TLS verificado e exportando em modo somente leitura...');
    const connection=backupConnection(password,certificate);
    dump=await runPostgresTool('pg_dump',connection.args,{env:connection.env});
    delete connection.env.PGPASSWORD;password='';
    if(!dump.subarray(0,5).equals(Buffer.from('PGDMP')))throw new Error('invalid_archive');
    const sealed=await sealBackup(dump,passphrase);
    const stamp=new Date().toISOString().replaceAll(/[:.]/g,'-');
    const path=join(folder,`health365-${stamp}.h365backup`);
    await writeFile(path,sealed,{flag:'wx',mode:0o600});
    // Verifica o arquivo relido do disco, não apenas o buffer original.
    const stored=await readFile(path);opened=await openBackup(stored,passphrase);passphrase='';
    if(!createHash('sha256').update(opened).digest().equals(createHash('sha256').update(dump).digest()))throw new Error('archive_mismatch');
    const toc=await runPostgresTool('pg_restore',['--list'],{input:opened});
    const tableEntries=toc.toString('utf8').split('\n').filter(line=>/ TABLE DATA /.test(line)).length;
    toc.fill(0);
    const manifest={project:PROJECT,createdAt:new Date().toISOString(),file:path,
      encryptedBytes:stored.length,sha256:createHash('sha256').update(stored).digest('hex'),
      archiveReadable:true,tableDataEntries:tableEntries,restoreVerified:false,
      storageFilesIncluded:false,externalSettingsIncluded:false,rolePasswordsIncluded:false,
      note:'Cópia lógica PostgreSQL bruta. Exige adaptação das estruturas gerenciadas do Supabase na restauração; não é recuperação completa do serviço.'};
    await writeFile(path+'.json',JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});
    await writeFile(join(folder,'latest-result.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600});
    console.log('BACKUP CRIPTOGRAFADO CRIADO E ARQUIVO CONFERIDO.\n'+path);
    console.log('A restauração ainda não foi validada. Avatares, configurações e senhas de roles exigem cópias separadas.');
  } finally {password='';passphrase='';confirmation='';dump?.fill(0);opened?.fill(0);}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  if(process.argv[2]!=='--backup') {
    console.log('Uso: node scripts/database-backup.mjs --backup\nRequer terminal interativo e PostgreSQL 18 local. Não aceita senha em argumento ou arquivo .env.');
  } else {
    backup().catch(error=>{
      const known=new Set(['authentication','tls','tls_ca_untrusted','permission','network','export','timeout','size_limit','process','cancelled','input_validation','invalid_archive','archive_mismatch','backup_passphrase_length','interactive_terminal_required']);
      console.error('Backup NÃO confirmado. Motivo: '+(known.has(error.message)?error.message:'local_error'));
      process.exitCode=1;
    });
  }
}
