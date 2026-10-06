import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {createAssistant, screenQuestion} from '../server/assistant.mjs';
function setup(stored=null) {
  const dataset={}, values=new Map(stored?[['health365:display:v1',stored]]:[]), events=new Map();
  const document={documentElement:{dataset,style:{setProperty(){}}},addEventListener(){}};
  const ctx=createContext({document,localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},matchMedia:()=>({matches:false,addEventListener(){}}),dispatchEvent(){},addEventListener:(n,f)=>events.set(n,f),CustomEvent:class{},console});
  ctx.window=ctx;runInContext(readFileSync(new URL('../assets/js/core/preferences.js',import.meta.url),'utf8'),ctx);
  return {prefs:ctx.Health365Preferences,dataset,values,events};
}
test('tema temporário do sono respeita restauração da preferência',()=>{
  const {prefs,dataset}=setup(); prefs.set({theme:'light',textScale:1.5,reduceMotion:true});
  prefs.setSleeping(true);assert.equal(dataset.theme,'dark');assert.equal(prefs.get().theme,'light');
  prefs.setSleeping(false);assert.equal(dataset.theme,'light');assert.equal(dataset.textScale,'1.5');assert.equal(dataset.reduceMotion,'true');
  prefs.set({theme:'dark',textScale:2});prefs.setSleeping(true);prefs.setSleeping(false);assert.equal(dataset.theme,'dark');
});
test('preferência persiste em reload, valida escalas e recupera JSON inválido',()=>{
  const a=setup();a.prefs.set({theme:'dark',textScale:2});
  assert.equal(setup(a.values.get('health365:display:v1')).dataset.textScale,'2');
  assert.equal(setup('{quebrado').dataset.theme,'light');
  assert.equal(setup('{"textScale":999,"theme":"unknown"}').dataset.textScale,'1');
});
test('Prisma orienta acessibilidade sem executar alteração nem enviar dados à Groq',async()=>{
  const calls=[];const api=createAssistant({}, {fetch:async url=>{calls.push(url);return Response.json({id:'verified'});}});
  const r=await api.ask({question:'Como aumentar os textos e ativar modo noturno?',consent:true},'jwt');
  assert.equal(r.status,200);assert.equal(r.body.origin,'safety');assert.match(r.body.answer,/200%/);assert.match(r.body.answer,/Não mudo/);assert.equal(calls.length,1);
  assert.match(screenQuestion('Tenho uma emergência e quero acessibilidade').body.answer,/SAMU/);
});
test('pacote oficial usa backend HTTPS e não o servidor local de testes',()=>{
  const client=readFileSync(new URL('../assets/js/features/prisma-client.js',import.meta.url),'utf8');
  assert.match(client,/functions\/v1\/prisma-test/);assert.ok(!client.includes(':5510'));
  const sleep=readFileSync(new URL('../assets/js/features/sleep-mode.js',import.meta.url),'utf8');
  assert.match(sleep,/health365:sleep:\$\{userId\}/);assert.match(sleep,/Date\.now\(\)/);assert.ok(!sleep.includes("from('metricas_diarias')"));
});
