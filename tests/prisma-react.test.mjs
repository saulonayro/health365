import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { usePrisma } from '../src/prisma/usePrisma.js';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {url:'http://localhost'});
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const {renderHook, act, waitFor, cleanup} = await import('@testing-library/react');
afterEach(cleanup);
const user = id => ({user:{id},access_token:'fixture-not-a-token'});
function setup(overrides = {}) {
  let change; const calls = [];
  const api = {request:async(action,payload,signal)=>{
    calls.push({action,payload,signal});
    if (overrides[action]) return overrides[action](payload,signal);
    if(action==='status') return {ready:true};
    if(action==='preferences') return {preferences:{memory_enabled:true,share_progress:true,retention_days:90}};
    if(action==='history') return {turns:[]};
    return {answer:'Olá!',sources:[],origin:'groq',memorySaved:true};
  }};
  const auth = {getSession:overrides.getSession || (async()=>({data:{session:user('a')}})),onAuthStateChange(fn){change=fn;return {data:{subscription:{unsubscribe(){}}}};}};
  const hook = renderHook(()=>usePrisma(api,auth));
  return {...hook,calls,account:next=>act(()=>change('SIGNED_IN',next))};
}
async function ready(h) { await waitFor(()=>assert.equal(h.result.current.ready,true)); await waitFor(()=>assert.ok(h.result.current.preferences)); }
function compose(h,text='Oi Prisma') { act(()=>h.result.current.edit(text)); act(()=>h.result.current.setConsent(true)); }
test('congela contexto autorizado antes de bloquear e revoga depois do envio', async()=>{
  const h=setup(); await ready(h); compose(h);
  act(()=>{h.result.current.context('memory',true);h.result.current.context('progress',true);});
  assert.equal(h.result.current.canSend,false); act(()=>h.result.current.setConsent(true));
  await act(()=>h.result.current.send());
  const payload=h.calls.find(call=>call.action==='chat').payload;
  assert.equal(payload.useMemory,true);assert.equal(payload.personalize,true);assert.match(payload.requestId,/^[a-f0-9-]{36}$/);
  assert.equal(h.result.current.consent,false);assert.equal(h.result.current.useMemory,false);assert.equal(h.result.current.active.messages.length,2);
});
test('histórico tardio não substitui o novo chat nem apaga seu rascunho', async()=>{
  let finish; const h=setup({history:()=>new Promise(resolve=>finish=resolve)});await ready(h);
  act(()=>h.result.current.start());const id=h.result.current.active.id;act(()=>h.result.current.edit('Meu rascunho'));
  await act(()=>finish({turns:[{question:'Antiga',answer:'Antiga',source_ids:[]}]}));
  assert.equal(h.result.current.active.id,id);assert.equal(h.result.current.active.draft,'Meu rascunho');assert.equal(h.result.current.active.messages.length,0);
  assert.equal(h.result.current.preferences.memory_enabled,true);assert.equal(h.result.current.chats.filter(c=>c.savedMemory).length,1);
});
test('edição revoga consentimento e pergunta sem autorização não sai', async()=>{
  const h=setup();await ready(h);act(()=>h.result.current.edit('Teste'));await act(()=>h.result.current.send());
  assert.equal(h.calls.some(call=>call.action==='chat'),false);compose(h);act(()=>h.result.current.edit('Pergunta alterada'));
  assert.equal(h.result.current.canSend,false);
});
test('falha preserva rascunho, revoga consentimento e libera retry explícito', async()=>{
  const h=setup({chat:()=>{throw new Error('Falha simulada');}});await ready(h);compose(h);await act(()=>h.result.current.send());
  assert.equal(h.result.current.active.draft,'Oi Prisma');assert.equal(h.result.current.busy,false);assert.equal(h.result.current.consent,false);assert.match(h.result.current.error,/Falha/);
});
test('nova conversa invalida resposta tardia e não bloqueia próximo envio', async()=>{
  let finish;const h=setup({chat:()=>new Promise(resolve=>finish=resolve)});await ready(h);compose(h);
  let pending;act(()=>{pending=h.result.current.send();});act(()=>h.result.current.start());
  await act(async()=>{finish({answer:'Antiga',sources:[],origin:'groq'});await pending;});
  assert.equal(h.result.current.active.messages.length,0);assert.equal(h.result.current.busy,false);
});
test('troca de conta remove chats e ignora resposta e preferências de outro dono', async()=>{
  let finish;const h=setup({chat:()=>new Promise(resolve=>finish=resolve)});await ready(h);compose(h,'Texto privado de teste');
  let pending;act(()=>{pending=h.result.current.send();});h.account(user('b'));
  await act(async()=>{finish({answer:'Antiga',sources:[],origin:'groq'});await pending;});
  assert.equal(h.result.current.session.user.id,'b');assert.equal(h.result.current.chats.some(c=>c.draft.includes('privado')||c.messages.length),false);
});
test('cancelar preserva pergunta e requer autorização novamente', async()=>{
  const h=setup({chat:(_payload,signal)=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Cancelado','AbortError'))))});await ready(h);compose(h);
  let pending;act(()=>{pending=h.result.current.send();});await act(async()=>{h.result.current.cancel();await pending;});
  assert.equal(h.result.current.active.draft,'Oi Prisma');assert.equal(h.result.current.consent,false);assert.match(h.result.current.error,/preservada/);
});
test('snapshot inicial tardio não sobrescreve login de uma conta mais recente', async()=>{
  let finish;const h=setup({getSession:()=>new Promise(resolve=>finish=resolve)});
  h.account(user('b'));await ready(h);compose(h,'Rascunho da conta B');
  await act(()=>finish({data:{session:user('a')}}));
  assert.equal(h.result.current.session.user.id,'b');assert.equal(h.result.current.active.draft,'Rascunho da conta B');
});
