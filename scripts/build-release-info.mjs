import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,relative} from 'node:path';
const root=resolve(import.meta.dirname,'..'),hash=createHash('sha256');
async function walk(folder){for(const entry of (await readdir(folder,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const file=resolve(folder,entry.name);if(entry.isDirectory())await walk(file);else if(/\.(js|jsx|css|html)$/.test(entry.name)){hash.update(relative(root,file).replaceAll('\\','/'));hash.update(await readFile(file));}}}
await walk(resolve(root,'pages'));await walk(resolve(root,'assets/js'));await walk(resolve(root,'assets/css'));
const gradle=await readFile(resolve(root,'android/app/build.gradle'),'utf8'),version=/versionName\s+"([\w.-]+)"/.exec(gradle)?.[1];
if(!version)throw new Error('Versão Android não identificada.');
const content=JSON.stringify({version,build:hash.digest('hex').slice(0,12)},null,2)+'\n',target=resolve(root,'assets/release.json');
let previous;try{previous=await readFile(target,'utf8');}catch(error){if(error.code!=='ENOENT')throw error;}
if(previous!==content)await writeFile(target,content);
