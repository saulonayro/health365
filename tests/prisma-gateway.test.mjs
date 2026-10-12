import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrismaGateway } from '../server/prisma-gateway.mjs';
import { createAssistant } from '../server/assistant.mjs';
test('homologação Cloudflare aceita só a origem exata, preserva APK e exige sessão', async () => {
  const api=createAssistant({apiKey:'test-only',freeTierConfirmed:true},{fetch:async()=>new Response('{}',{status:401})});
  const gateway=createPrismaGateway(api);
  for (const origin of ['https://health365-homologacao.pages.dev','http://localhost:5500','http://127.0.0.1:5500','https://localhost','capacitor://localhost']) {
    const preflight=await gateway(new Request('https://project.example/prisma-test/chat',{method:'OPTIONS',headers:{Origin:origin}}));
    assert.equal(preflight.status,204,origin);
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
    const response=await gateway(new Request('https://project.example/prisma-test/chat',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer invalid'},body:JSON.stringify({question:'Oi',consent:true})}));
    assert.equal(response.status,401,origin);
  }
  for (const origin of ['http://health365-homologacao.pages.dev','https://evil.pages.dev','https://health365-homologacao.pages.dev.evil.example']) {
    const response=await gateway(new Request('https://project.example/prisma-test/chat',{method:'OPTIONS',headers:{Origin:origin}}));
    assert.equal(response.status,403,origin);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),null);
  }
});
test('gateway remoto rejeita origens, formato, tamanho e operações arbitrárias',async()=>{
  const gateway=createPrismaGateway({ask:()=>assert.fail('não chama IA'),status:()=>({ready:false})});
  const post=(path,origin,body='{}',type='application/json')=>gateway(new Request('https://project.example/prisma-test/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':type},body}));
  assert.equal((await post('chat','https://outside.example')).status,403);
  assert.equal((await post('chat','http://localhost:5500','x'.repeat(4097))).status,413);
  assert.equal((await post('chat','http://localhost:5500','{}','text/plain')).status,403);
  assert.equal((await post('unknown','http://localhost:5500')).status,404);
  assert.equal((await gateway(new Request('https://project.example/prisma-test/status'))).status,200);
});
test('gateway não permite chamadas ou memória sem sessão verificada',async()=>{
  const api=createAssistant({apiKey:'test-only',freeTierConfirmed:true},{fetch:async()=>new Response('{}',{status:401})});
  const gateway=createPrismaGateway(api);
  for(const [path,payload] of [['chat',{question:'Oi',consent:true}],['preferences',{}],['clear',{}]]) {
    const response=await gateway(new Request('https://project.example/prisma-test/'+path,{method:'POST',headers:{Origin:'https://localhost','Content-Type':'application/json',Authorization:'Bearer invalid'},body:JSON.stringify(payload)}));
    assert.equal(response.status,401);assert.ok(!(await response.text()).includes('test-only'));
  }
});
test('limite persistente negado impede Groq; reserva é liberada após uma resposta',async()=>{
  for(const lease of [null,'lease-test']) {
    let generated=0,released=0;
    const api=createAssistant({apiKey:'test-only',freeTierConfirmed:true},{
      budget:{claim:async()=>lease,release:async id=>{assert.equal(id,lease);released++;}},
      fetch:async url=>{
        if(url.includes('/auth/v1/user'))return Response.json({id:'verified'});
        generated++; return Response.json({choices:[{message:{content:JSON.stringify({answer:'Olá!',sourceIds:[]})}}]});
      }
    });
    const result=await api.ask({question:'Oi Prisma',consent:true},'jwt-test');
    assert.equal(result.status,lease?200:429);assert.equal(generated,lease?1:0);assert.equal(released,lease?1:0);
  }
});
