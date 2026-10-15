import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { usePrisma } from '../src/prisma/usePrisma.js';
import { WORKOUT_MODEL_QUESTION } from '../assets/js/features/workout-models.js';
import { WORKOUT_CHAT_PROMPT } from '../assets/js/features/workout-chat.js';
import { harness } from './harness.mjs';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {url:'http://localhost'});
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.CustomEvent=dom.window.CustomEvent;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const {renderHook, act, waitFor, cleanup} = await import('@testing-library/react');
afterEach(()=>{cleanup(); window.history.replaceState(null,'','/');});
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
  const hook = renderHook(()=>usePrisma(api,auth,overrides.client));
  return {...hook,calls,account:next=>act(()=>change('SIGNED_IN',next))};
}
async function ready(h) { await waitFor(()=>assert.equal(h.result.current.ready,true)); await waitFor(()=>assert.ok(h.result.current.preferences)); }

test('refeição casual e correções ficam na conversa, sem formulário ou envio à Groq',async()=>{
  const h=setup();await ready(h);
  act(()=>h.result.current.edit('Prisma, almocei 100g de arroz branco cozido e 50g de ovo cozido, quantas calorias?'));
  assert.equal(h.result.current.canSend,true);await act(()=>h.result.current.send());
  assert.equal(h.result.current.pending,null);assert.match(h.result.current.active.messages.at(-1).text,/207,5 kcal/);
  act(()=>h.result.current.edit('Na verdade foram dois ovos cozidos de 50g cada'));
  await act(()=>h.result.current.send());
  assert.match(h.result.current.active.messages.at(-1).text,/285 kcal/);
  assert.equal(h.result.current.active.food.items.length,2);
  assert.equal(h.result.current.active.messages.at(-1).foodConversation,true);
  assert.equal(h.calls.some(c=>c.action==='chat'),false);
  const first=h.result.current.active.id;act(()=>h.result.current.start());
  assert.equal(h.result.current.active.food,undefined);
  act(()=>h.result.current.select(first));assert.equal(h.result.current.active.food.items.length,2);
  h.account(user('b'));await ready(h);assert.equal(h.result.current.active.food,undefined);
});

test('registro por texto exige prévia e confirmação; correção atualiza uma única refeição',async()=>{
  window.sessionStorage.clear();
  window.Health365FormFields={request:fn=>fn(new AbortController().signal)};
  window.Health365Auth={requireProfile:async()=>({user:{id:'a'},profile:{timezone:'America/Sao_Paulo'}})};
  const writes=[],rows=new Map();
  const client={rpc(name,value){assert.equal(name,'save_meal');writes.push(value);return {abortSignal:async()=>{
    const old=rows.get(value.p_id),row={id:value.p_id,user_id:'a',revision:(old?.revision||0)+1,removida:false,data:value.p_data,calorias:value.p_calorias,descricao:value.p_descricao,origem:value.p_origem};
    rows.set(row.id,row);return{data:row,error:null};
  }};}};
  const h=setup({client});await ready(h);
  async function say(text){act(()=>h.result.current.edit(text));await act(()=>h.result.current.send());}
  await say('Comi 100g de arroz branco cozido');assert.equal(writes.length,0);
  await say('registrar refeição');assert.equal(writes.length,0);assert.match(h.result.current.active.messages.at(-1).text,/Ainda não gravei/);
  await say('confirmar registro');assert.equal(writes.length,1);assert.equal(rows.size,1);
  assert.match(h.result.current.active.messages.at(-1).text,/Confirmação recebida do banco/);
  await say('Na verdade foram 150g de arroz branco cozido');assert.equal(writes.length,1);
  await say('salvar alteração');assert.equal(writes.length,1);
  await say('confirmar alteração');assert.equal(writes.length,2);assert.equal(rows.size,1);
  assert.equal(writes[1].p_id,writes[0].p_id);assert.equal(writes[1].p_revision,1);assert.equal(writes[1].p_calorias,195);
  assert.equal(h.calls.some(c=>c.action==='chat'),false);
  await say('nova refeição');assert.equal(h.result.current.active.food,null);
  delete window.Health365Auth;delete window.Health365FormFields;
});

test('frase do print abre estimativa sem chamada ao chat, autorização à Groq ou gravação',async()=>{
  const h=setup();await ready(h);
  act(()=>h.result.current.edit('estima as calorias do meu almoço aí'));
  assert.equal(h.result.current.canSend,true);
  await act(()=>h.result.current.send());
  assert.equal(h.result.current.pending,null);assert.equal(h.result.current.consent,false);
  assert.equal(h.calls.some(c=>c.action==='chat'),false);assert.equal(h.result.current.active.messages.length,2);
  assert.match(h.result.current.active.messages[1].text,/Conte o que você comeu/);
});

test('falha de validação mantém pergunta e revoga opt-ins, sem resposta rejeitada ou retry automático',async()=>{
  const h=setup({chat:async()=>{throw Object.assign(new Error('Aviso antigo'),{code:'RESPONSE_UNVERIFIED'});}});await ready(h);
  act(()=>{h.result.current.edit('Oi Prisma');h.result.current.setConsent(true);});
  await act(()=>h.result.current.send());
  assert.match(h.result.current.error,/concluir ou verificar/);assert.match(h.result.current.error,/pergunta foi preservada/);
  assert.equal(h.result.current.active.draft,'Oi Prisma');assert.equal(h.result.current.active.messages.length,0);
  assert.equal(h.result.current.consent,false);assert.equal(h.calls.filter(c=>c.action==='chat').length,1);
});
test('atalho abre rascunho após login, limpa intenção e nunca envia nem concede consentimento',async()=>{
  window.history.replaceState(null,'','/pages/prisma.html?pedido=cronograma');
  const h=setup(); await ready(h);
  assert.equal(h.result.current.active.draft,WORKOUT_CHAT_PROMPT);
  assert.equal(h.result.current.active.messages.length,0);
  assert.equal(h.result.current.consent,false);
  assert.equal(h.calls.some(c=>c.action==='chat'),false);
  assert.equal(window.location.search,'');
  act(()=>h.result.current.edit('Meu pedido editado'));
  h.account(user('a')); await ready(h);
  assert.equal(h.result.current.active.draft,'Meu pedido editado');
  h.account(user('b')); await ready(h);
  assert.equal(h.result.current.active.draft,'');
});
test('atalho aguarda autenticação e não reaparece ao abrir um novo chat',async()=>{
  window.history.replaceState(null,'','/pages/prisma.html?pedido=cronograma');
  const h=setup({getSession:async()=>({data:{session:null}})});
  await waitFor(()=>assert.equal(h.result.current.checking,false));
  assert.equal(h.result.current.active.draft,'');
  h.account(user('a'));await ready(h);
  assert.equal(h.result.current.active.draft,WORKOUT_CHAT_PROMPT);
  act(()=>h.result.current.start());
  assert.equal(h.result.current.active.draft,'');
  assert.equal(h.calls.some(c=>c.action==='chat'),false);
});
test('alimentação abre pedido editável e cálculo local gera card sem chat API ou escrita',async()=>{
  window.history.replaceState(null,'','/pages/prisma.html?pedido=alimentacao');
  const h=setup();await ready(h);
  assert.match(h.result.current.active.draft,/estimar as calorias/);assert.equal(window.location.search,'');
  act(()=>h.result.current.edit('abrir formulário de alimentação'));
  await act(()=>h.result.current.send());assert.equal(h.result.current.pending.kind,'nutrition-request');
  assert.throws(()=>h.result.current.completeNutrition([{foodId:'168878',grams:'duas colheres'}]));
  act(()=>h.result.current.completeNutrition([{foodId:'168878',grams:100}]));
  assert.equal(h.result.current.pending,null);assert.match(h.result.current.active.messages[1].text,/130 kcal/);
  assert.deepEqual(h.result.current.active.messages[1].nutrition,[{foodId:'168878',grams:100}]);
  assert.equal(h.calls.some(c=>c.action==='chat'),false);assert.equal(h.result.current.consent,false);
  assert.equal(h.result.current.useMemory,false);assert.equal(h.result.current.useProgress,false);
});
test('cancelar estimativa ou trocar conta não registra nem transfere o prato',async()=>{
  const h=setup();await ready(h);act(()=>h.result.current.edit('abrir formulário de alimentação'));await act(()=>h.result.current.send());
  act(()=>h.result.current.cancelPending());assert.equal(h.result.current.active.draft,'abrir formulário de alimentação');assert.equal(h.result.current.active.messages.length,0);
  await act(()=>h.result.current.send());h.account(user('b'));await ready(h);
  act(()=>h.result.current.completeNutrition([{foodId:'168878',grams:100}]));assert.equal(h.result.current.active.messages.length,0);
  assert.equal(h.calls.some(c=>c.action==='chat'),false);
});
test('modelo pede preferências e consentimento; não envia perfil, memória nem salva cronograma',async()=>{
  const workout={titulo:'Modelo geral',tipo:'academia',exercicios:[{nome:'Agachamento sem carga',series:1,repeticoes:8}]};
  const h=setup({chat:()=>({answer:'Exemplo educativo.',sources:[{id:'cdc-strength'}],origin:'groq',workout})});await ready(h);
  act(()=>h.result.current.edit('Quero um modelo de treino'));await act(()=>h.result.current.send());assert.equal(h.result.current.pending.kind,'workout-request');assert.equal(h.calls.some(c=>c.action==='chat'),false);
  const prefs={tipo:'academia',nivel:'iniciante',objetivo:'fortalecer'};
  await act(()=>h.result.current.requestWorkout(prefs,false));assert.equal(h.calls.some(c=>c.action==='chat'),false);
  await act(()=>h.result.current.requestWorkout(prefs,true));const payload=h.calls.find(c=>c.action==='chat').payload;assert.equal(payload.question,WORKOUT_MODEL_QUESTION);assert.deepEqual(payload.workoutPreferences,prefs);assert.equal(payload.useMemory,undefined);assert.equal(payload.personalize,undefined);assert.deepEqual(h.result.current.active.messages[1].workout,workout);assert.equal(h.result.current.pending,null);
});
test('servidor não pode trocar o tipo escolhido, nem oferecer importação na conversa comum',async()=>{
  const workout={titulo:'Exemplo',tipo:'outro',exercicios:[{nome:'Caminhada',series:null,repeticoes:null}]};
  const h=setup({chat:()=>({answer:'Exemplo.',sources:[],origin:'groq',workout})});await ready(h);compose(h,'Quero um modelo de treino');await act(()=>h.result.current.send());await act(()=>h.result.current.requestWorkout({tipo:'academia',nivel:'iniciante',objetivo:'fortalecer'},true));assert.match(h.result.current.error,/não foi validado/);assert.equal(h.result.current.active.messages.length,0);
  act(()=>h.result.current.cancelPending());compose(h,'Olá');await act(()=>h.result.current.send());assert.equal(h.result.current.active.messages[1].workout,undefined);
});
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

function localTools() {
  const h=harness('dashboard',q=>({data:q.table==='profiles'?{timezone:'America/Sao_Paulo'}:q.table==='metricas_diarias'?[{user_id:'a',data:new Date().toLocaleDateString('en-CA'),horas_sono:8,agua_ml:1000}]:[],error:null}));
  h.client.auth.getUser=async()=>({data:{user:{id:'a'}},error:null});
  window.Health365Date=h.context.Health365Date;window.Health365Data=h.context.Health365Data;
  return h;
}
test('guia local funciona sem autorização Groq e não usa memória nem modifica preferências', async()=>{
  const h=setup();await ready(h);act(()=>h.result.current.edit('Como usar o modo sono?'));
  assert.equal(h.result.current.canSend,true);await act(()=>h.result.current.send());
  assert.equal(h.calls.some(c=>c.action==='chat'),false);
  assert.equal(h.result.current.active.messages.at(-1).origin,'local');
  assert.deepEqual(h.result.current.active.messages.at(-1).actions,['sleep']);
});
test('prévia de água exige confirmar; cancelamento preserva texto e não grava', async()=>{
  localTools();let writes=0;window.Health365QuickWater={change:async()=>{writes++;}};
  const h=setup({client:{}});await ready(h);act(()=>h.result.current.edit('Bebi 250 mL de água'));await act(()=>h.result.current.send());
  assert.equal(h.result.current.pending.amount,250);assert.equal(writes,0);assert.equal(h.result.current.active.messages.length,0);
  act(()=>h.result.current.cancelPending());assert.equal(h.result.current.pending,null);assert.equal(writes,0);assert.equal(h.result.current.active.draft,'Bebi 250 mL de água');
});
test('confirmação duplicada não soma água duas vezes e só anuncia total confirmado', async()=>{
  localTools();let finish,writes=0;window.Health365QuickWater={change:async()=>{writes++;return new Promise(resolve=>finish=resolve);}};
  const h=setup({client:{}});await ready(h);act(()=>h.result.current.edit('Bebi 300 mL de água'));await act(()=>h.result.current.send());
  let pending;act(()=>{pending=h.result.current.confirmPending();h.result.current.confirmPending();});assert.equal(writes,1);
  const date=h.result.current.pending.date;
  await act(async()=>{finish({row:{agua_ml:1300}});await pending;});
  assert.equal(h.result.current.pending,null);assert.match(h.result.current.active.messages.at(-1).text,/1300 mL/);
  assert.equal(h.calls.some(c=>c.action==='chat'),false);
});
test('confirmação incerta não oferece retry de soma nem falso sucesso', async()=>{
  localTools();let writes=0;window.Health365QuickWater={change:async()=>{writes++;throw new Error('Conexão perdida');}};
  const h=setup({client:{}});await ready(h);act(()=>h.result.current.edit('Bebi 250 mL de água'));await act(()=>h.result.current.send());await act(()=>h.result.current.confirmPending());
  assert.match(h.result.current.pending.error,/incerto/);await act(()=>h.result.current.confirmPending());assert.equal(writes,1);
  assert.equal(h.result.current.active.messages.length,0);act(()=>h.result.current.cancelPending());assert.match(h.result.current.notice,/não foi possível confirmar/i);await act(()=>h.result.current.send());assert.equal(writes,1);assert.match(h.result.current.error,/não repita/);
});
test('resumo só consulta registros após consentimento local e não os envia à IA', async()=>{
  const local=localTools(),h=setup({client:local.client});await ready(h);
  act(()=>h.result.current.edit('Resumo da minha semana'));await act(()=>h.result.current.send());assert.equal(local.calls.filter(c=>c.table==='metricas_diarias').length,0);
  await act(()=>h.result.current.confirmPending());assert.equal(local.calls.filter(c=>c.table==='metricas_diarias').length,1);
  assert.match(h.result.current.active.messages.at(-1).text,/1 de 7 dias/);assert.equal(h.calls.some(c=>c.action==='chat'),false);
});
test('nova conversa e troca de conta invalidam prévias sem executar a ação', async()=>{
  localTools();let writes=0;window.Health365QuickWater={change:async()=>{writes++;}};
  const h=setup({client:{}});await ready(h);act(()=>h.result.current.edit('Bebi 250 mL de água'));await act(()=>h.result.current.send());
  act(()=>h.result.current.start());await act(()=>h.result.current.confirmPending());assert.equal(writes,0);
  act(()=>h.result.current.edit('Bebi 250 mL de água'));await act(()=>h.result.current.send());h.account(user('b'));await act(()=>h.result.current.confirmPending());assert.equal(writes,0);assert.equal(h.result.current.pending,null);
});
test('estilo revoga autorização e é aplicado a nova pergunta, sem alterar mensagem exibida',async()=>{
  const h=setup();await ready(h);compose(h,'Oi Prisma');act(()=>h.result.current.chooseStyle('short'));assert.equal(h.result.current.consent,false);
  act(()=>h.result.current.setConsent(true));await act(()=>h.result.current.send());
  assert.match(h.calls.find(c=>c.action==='chat').payload.question,/resposta curta/);
  assert.equal(h.result.current.active.messages[0].text,'Oi Prisma');
});

test('meia-noite entre prévia e confirmação impede registro com data antiga',async()=>{
  localTools();let writes=0;window.Health365QuickWater={change:async()=>{writes++;}};
  const h=setup({client:{}});await ready(h);act(()=>h.result.current.edit('Bebi 250 mL de água'));await act(()=>h.result.current.send());
  const previous=window.Health365Date;window.Health365Date={...previous,localDate:()=> '2099-01-01'};
  await act(()=>h.result.current.confirmPending());assert.equal(writes,0);assert.match(h.result.current.pending.error,/dia mudou/);window.Health365Date=previous;
});

test('resposta generativa não pode criar ações locais nem prévias de gravação',async()=>{
  const h=setup({chat:async()=>({answer:'Texto',sources:[],origin:'groq',actions:['water'],proposal:{kind:'water',amount:500}})});await ready(h);compose(h);await act(()=>h.result.current.send());
  assert.deepEqual(h.result.current.active.messages.at(-1).actions,[]);assert.equal(h.result.current.pending,null);
});

test('falha tardia da água não expõe texto nem bloqueia registro da nova conta',async()=>{
  localTools();let fail;window.Health365QuickWater={change:()=>new Promise((_resolve,reject)=>fail=reject)};
  const h=setup({client:{}});await ready(h);act(()=>h.result.current.edit('Bebi 250 mL de água'));await act(()=>h.result.current.send());
  let pending;act(()=>{pending=h.result.current.confirmPending();});h.account(user('b'));
  await act(async()=>{fail(new Error('Falha da conta anterior'));await pending;});
  assert.equal(h.result.current.active.messages.length,0);assert.equal(h.result.current.pending,null);assert.equal(h.result.current.error,'');
  act(()=>h.result.current.edit('Bebi 300 mL de água'));await act(()=>h.result.current.send());assert.equal(h.result.current.pending.owner,'b');
});

test('resumo cancelado ignora leitura tardia e erro não vira semana vazia',async()=>{
  const local=localTools();let finish;
  const original=local.client.from;local.client.from=()=>{const chain=new Proxy({}, {get:(_target,key)=>key==='then' ? resolve=>new Promise(done=>finish=rows=>{resolve({data:rows,error:null});done();}) : ()=>chain});return chain;};
  const h=setup({client:local.client});await ready(h);act(()=>h.result.current.edit('Resumo da minha semana'));await act(()=>h.result.current.send());
  let pending;act(()=>{pending=h.result.current.confirmPending();});await waitFor(()=>assert.ok(finish));
  act(()=>h.result.current.cancelPending());await act(async()=>{finish([]);await pending;});assert.equal(h.result.current.active.messages.length,0);
  local.client.from=original;local.client.auth.getUser=async()=>({error:new Error('falha'),data:null});
  await act(()=>h.result.current.send());await act(()=>h.result.current.confirmPending());assert.ok(h.result.current.pending.error);assert.equal(h.result.current.active.messages.length,0);
});
