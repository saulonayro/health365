import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { JSDOM } from 'jsdom';
import { read } from './harness.mjs';
import { WORKOUT_MODEL_QUESTION } from '../assets/js/features/workout-models.js';

test('pacote de publicação aceita o pedido real de modelo e conserva as restrições', async () => {
  let handler; const calls=[];
  const prefs={tipo:'academia',nivel:'experiente',objetivo:'fortalecer'};
  const workout={titulo:'Modelo de teste educativo',tipo:'academia',exercicios:[{nome:'Agachamento sem carga',series:1,repeticoes:8}]};
  const env={GROQ_API_KEY:'fixture-no-real-key',GROQ_FREE_TIER_CONFIRMED:'true',SUPABASE_URL:'https://supabase.invalid',SUPABASE_ANON_KEY:'fixture-public',SUPABASE_SERVICE_ROLE_KEY:'fixture-private'};
  const json=body=>new Response(JSON.stringify(body),{status:200});
  const fetch=async(url,options)=>{
    calls.push({url,options});
    if(url.includes('/auth/v1/user')) return json({id:'user-a'});
    if(url.includes('prisma_claim_test_budget')) return json('test-lease');
    if(url.includes('prisma_release_test_budget')) return json(true);
    if(url==='https://api.groq.com/openai/v1/chat/completions') return json({choices:[{message:{content:JSON.stringify({answer:'Exemplo educativo para revisar com profissional.',sourceIds:['cdc-strength'],workout})}}]});
    assert.fail(`Chamada inesperada: ${url}`);
  };
  runInNewContext(read('supabase/functions/prisma-test/deploy.js'),{Deno:{env:{get:name=>env[name]},serve:fn=>{handler=fn;}},fetch,Response,Request,URL,TextDecoder,Uint8Array,AbortSignal,console});
  const request=body=>new Request('https://supabase.invalid/functions/v1/prisma-test/chat',{method:'POST',headers:{Origin:'https://localhost',Authorization:'Bearer fixture-token','Content-Type':'application/json'},body:JSON.stringify(body)});
  const reply=await handler(request({question:WORKOUT_MODEL_QUESTION,consent:true,workoutPreferences:prefs}));
  assert.equal(reply.status,200); assert.deepEqual((await reply.json()).workout,workout);
  assert.equal(calls.filter(c=>c.url.includes('groq.com')).length,1);
  for(const body of [{question:WORKOUT_MODEL_QUESTION,consent:false,workoutPreferences:prefs},{question:WORKOUT_MODEL_QUESTION,consent:true,workoutPreferences:{...prefs,peso:70}},{question:WORKOUT_MODEL_QUESTION,consent:true,workoutPreferences:prefs,personalize:true}]) assert.equal((await handler(request(body))).status,400);
  assert.equal(calls.filter(c=>c.url.includes('groq.com')).length,1);
  assert.equal(calls.some(c=>c.url.includes('prisma_turns') || c.url.includes('prisma_read_progress')),false);
});

test('backend antigo rejeitando o contrato mostra recuperação correta, não erro de pergunta', async () => {
  const dom=new JSDOM('<body/>',{url:'https://localhost/pages/prisma.html',runScripts:'outside-only'}),w=dom.window;
  w.HEALTH365_CONFIG={supabaseUrl:'https://supabase.invalid',supabasepublishablekey:'fixture-public'};
  w.supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:'fixture-token'}}})}};
  w.fetch=async()=>new Response(JSON.stringify({code:'INVALID_REQUEST',message:'Escreva uma pergunta de até 800 caracteres e autorize seu envio. Não envie outros dados.'}),{status:400});
  w.eval(read('assets/js/features/prisma-client.js'));
  await assert.rejects(()=>w.Health365Prisma.request('chat',{question:WORKOUT_MODEL_QUESTION,consent:true,workoutPreferences:{tipo:'academia',nivel:'experiente',objetivo:'fortalecer'}}),/integração precisa ser atualizada/);
  await assert.rejects(()=>w.Health365Prisma.request('chat',{question:'Oi',consent:false}),/800 caracteres/);
  dom.window.close();
});
