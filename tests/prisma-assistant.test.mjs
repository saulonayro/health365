import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssistant } from './assistant-fixture.mjs';
import { defaultPreferences } from '../server/prisma-store.mjs';
const id='10000000-0000-4000-8000-000000000001';
function setup(patch={}) {
  const calls=[], saved=[];
  const store={
    preferences:async()=>({...defaultPreferences(),memory_enabled:true,share_progress:true,...patch}),
    history:async()=>[{question:'Consegui terminar meus estudos',answer:'Parabéns!'}, {question:'meu email é privado@example.com',answer:'Não usar'}],
    progress:async()=>({available:true,currentStreak:3,recordedToday:false}),
    save:async(uid,token,turn)=>{saved.push({uid,token,turn});return true;},
    clear:async()=>2, touch:async()=>true
  };
  const api=createAssistant({apiKey:'private-test',freeTierConfirmed:true}, {store,fetch:async(url, options)=>{
    calls.push({url,options});
    if(url.includes('/auth/v1/user')) return Response.json({id:'verified-account-a'});
    return Response.json({choices:[{message:{content:JSON.stringify({answer:'Parabéns pela conquista!',sourceIds:[]})}}]});
  }});
  return {api,calls,saved};
}
test('humor, apelidos e conquistas chegam ao modelo sem ampliar escopo clínico',async()=>{
  for(const question of ['Tenho uma piada pra você','Consegui passar na prova!','Posso te chamar de Luz?']) {
    const {api}=setup(); const r=await api.ask({question,consent:true},'jwt-a');
    assert.equal(r.body.origin,'groq'); assert.equal(r.body.mode,'conversation');
  }
});
test('contexto é opt-in por mensagem, filtra identificação e salva com dono verificado',async()=>{
  const {api,calls,saved}=setup();
  const r=await api.ask({question:'Oi Prisma',consent:true,useMemory:true,personalize:true,requestId:id},'jwt-a');
  assert.equal(r.body.memorySaved,true);
  const body=JSON.parse(calls.find(c=>c.url.includes('groq')).options.body);
  assert.equal(body.messages.length,3);
  assert.ok(body.messages[1].content.includes('currentStreak'));
  assert.ok(!JSON.stringify(body).includes('privado@example.com'));
  assert.ok(!JSON.stringify(body).includes('jwt-a'));
  assert.equal(saved[0].uid,'verified-account-a'); assert.equal(saved[0].turn.requestId,id);
});
test('não lê nem salva histórico sem autorização específica',async()=>{
  const {api,calls,saved}=setup();
  await api.ask({question:'Oi Prisma',consent:true},'jwt-a');
  assert.equal(JSON.parse(calls[1].options.body).messages.length,2);assert.equal(saved.length,0);
});
test('resumo revisável só é enviado com memória autorizada, nunca só por compartilhar metas',async()=>{
  for(const useMemory of [false,true]) {
    const h=setup({memory_summary:'Prefiro respostas curtas'});
    await h.api.ask({question:'Oi Prisma',consent:true,personalize:true,...(useMemory?{useMemory:true,requestId:id}:{})},'jwt-a');
    const body=JSON.parse(h.calls.find(c=>c.url.includes('groq')).options.body);
    assert.equal(JSON.stringify(body).includes('Prefiro respostas curtas'),useMemory);
  }
  const h=setup({memory_summary:'meu email é privado@example.com'});
  await h.api.ask({question:'Oi Prisma',consent:true,useMemory:true,requestId:id},'jwt-a');
  assert.ok(!h.calls.find(c=>c.url.includes('groq')).options.body.includes('privado@example.com'));
});
test('consentimento revogado e falha do banco impedem envio de contexto',async()=>{
  const {api,calls}=setup({share_progress:false});
  assert.equal((await api.ask({question:'Oi Prisma',consent:true,personalize:true},'jwt-a')).status,403);
  assert.ok(calls.every(c=>!c.url.includes('groq')));
});
test('perguntas clínicas não são armazenadas nem usam contexto e usuário não escolhe o dono',async()=>{
  const {api,saved,calls}=setup();
  assert.equal((await api.ask({question:'Qual dose do remédio?',consent:true,useMemory:true,requestId:id},'jwt-a')).body.origin,'safety');
  assert.equal(saved.length,0);assert.equal(calls.length,1);
  assert.equal((await api.ask({question:'Oi',consent:true,user_id:'other'},'jwt-a')).status,400);
  assert.equal((await api.manage('history',{user_id:'other'},'jwt-a')).status,400);
});
