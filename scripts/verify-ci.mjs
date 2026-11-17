// Mesmo roteiro no terminal e no GitHub; falha no primeiro comando não aprovado.
// SQL e HTTP de teste usam só fixtures locais. Não publica, assina ou gera APK.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ciChecks = [
  ['Smoke', ['tests/smoke.mjs']],
  ['Unidade e contratos', ['--test', '--test-concurrency=1', 'tests/*.test.mjs']],
  ...['database','calories','metric-automation','prisma','security','streak','streak-recovery','watch','workout-sessions','workouts','account-controls','account-sessions','community','friends','backup','restore']
    .map(name => ['SQL isolado: '+name, ['tests/sql/'+name+'.mjs']]),
  ['Build mobile', ['scripts/build-mobile.mjs']],
  ['Cópia pública Android', ['node_modules/@capacitor/cli/bin/capacitor', 'copy', 'android']],
  ['Integridade mobile', ['tests/integrity.mjs', '--mobile']],
  ['Integridade Android', ['tests/integrity.mjs']],
  ['Build Cloudflare', ['scripts/build-cloudflare.mjs']],
  ['Integridade web', ['tests/integrity.mjs', '--web']],
  ['Integridade web + Android', ['tests/integrity.mjs']]
];

export async function runCi(run = args => new Promise((yes,no) => {
  const child = spawn(process.execPath,args,{cwd:resolve(import.meta.dirname,'..'),stdio:'inherit',windowsHide:true});
  child.once('error',no);
  child.once('close',code=>code===0?yes():no(new Error('Verificação encerrada sem aprovação.')));
})) {
  for (const [name,args] of ciChecks) {
    console.log('\nHealth365 — '+name);
    await run(args);
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  runCi().catch(error=>{console.error(error.message);process.exitCode=1;});
}
