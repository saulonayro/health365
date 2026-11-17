import test from 'node:test';
import assert from 'node:assert/strict';
import {contactPayload,createContactHandler} from '../server/contact.mjs';
const payload={nome:'Pessoa',email:'pessoa@example.com',mensagem:'Mensagem de teste completa.',turnstileToken:'t'.repeat(30)};
function setup({challenge=true,hostname='health365-homologacao.pages.dev',quota=true,user=true,serviceKey='server-secret'}={}) {
  const calls=[];
  const api=createContactHandler({url:'https://project.invalid',serviceKey,turnstileSecret:'captcha-secret'},{fetch:async(url,options)=>{
    calls.push({url,options});
    return url.includes('siteverify')?Response.json({success:challenge,hostname}):url.includes('/auth/v1/user')?Response.json({id:'owner-a'},{status:user?200:401}):url.includes('/rpc/')?Response.json(quota):new Response(null,{status:201});
  }});
  const send=(value=payload,auth)=>api(new Request('https://project.invalid/functions/v1/submit-contact',{method:'POST',headers:{origin:'https://health365-homologacao.pages.dev','content-type':'application/json',...(auth?{authorization:auth}:{})},body:JSON.stringify(value)}));
  return {send,calls};
}
test('contato limita texto bruto e recusa identidade/status extras',()=>{
  assert.ok(contactPayload(payload));
  for(const patch of [{email:'pessoa @example.com'},{nome:' '.repeat(121)+'a'},{mensagem:' '.repeat(5001)+'ok'},{user_id:'other'},{status:'lido'}])assert.equal(contactPayload({...payload,...patch}),null);
});
test('somente challenge válido da origem conhecida e quota positiva alcançam INSERT',async()=>{
  for(const options of [{challenge:false},{hostname:'evil.example'},{quota:false}]) {
    const h=setup(options);assert.ok((await h.send()).status>=400);assert.ok(!h.calls.some(c=>c.url.endsWith('/contact_messages')));
  }
  const h=setup();assert.equal((await h.send()).status,201);
  assert.equal(JSON.parse(h.calls.at(-1).options.body).user_id,null);
});
test('identidade vem de Auth verificado, nunca do cliente; Bearer documentado é aceito',async()=>{
  const h=setup();assert.equal((await h.send(payload,'Bearer jwt-test')).status,201);
  assert.equal(JSON.parse(h.calls.at(-1).options.body).user_id,'owner-a');
  assert.equal(h.calls.find(c=>c.url.includes('/auth/')).options.headers.Authorization,'Bearer jwt-test');
  const bad=setup({user:false});assert.equal((await bad.send(payload,'Bearer bad')).status,401);assert.ok(!bad.calls.some(c=>c.url.endsWith('/contact_messages')));
});
test('chave secreta moderna do backend não é tratada como JWT nem devolvida na resposta',async()=>{
  const h=setup({serviceKey:'sb_secret_fixture-only'});const r=await h.send();
  assert.equal(r.status,201);assert.deepEqual(await r.json(),{success:true});
  const headers=h.calls.find(c=>c.url.includes('/rpc/')).options.headers;
  assert.equal(headers.apikey,'sb_secret_fixture-only');assert.ok(!headers.Authorization);
});
