import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { read } from './harness.mjs';

function setup({ token = 'fixture-captcha', error = {code:'invalid_credentials', message:'Invalid login credentials'}, profileError = null, reset = async () => {} } = {}) {
  const dom = new JSDOM(read('pages/entrar.html'), {url:'https://example.invalid/pages/entrar.html', runScripts:'outside-only', virtualConsole:new VirtualConsole()});
  const w = dom.window, calls = [], notices = [];
  w.Health365Captcha = {mount:async()=>true, token:async()=>token, reset};
  w.Health365Auth = {currentUser:async()=>null};
  w.notifications = Object.fromEntries(['error','warning','info','success'].map(kind=>[kind, message=>notices.push([kind,message])]));
  w.supabaseClient = {
    auth:{signInWithPassword:async payload=>{ calls.push(payload); return {data:error?null:{user:{id:'fixture-user',email:'fixture@example.invalid'}},error}; }},
    from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{perfil_completo:true,nome:'Pessoa Teste'},error:profileError})})})})
  };
  w.eval(read('assets/js/core/auth-fields.js'));
  const form = w.document.getElementById('formEntrar'), nativeAdd = form.addEventListener.bind(form);
  let submit;
  form.addEventListener = (name, handler, options) => { if(name==='submit') submit=handler; nativeAdd(name,handler,options); };
  w.eval(read('assets/js/auth/entrar.js'));
  w.document.getElementById('emailLogin').value='fixture@example.invalid';
  w.document.getElementById('senhaLogin').value='fixture-password';
  return {w,form,calls,notices,submit:()=>submit({preventDefault(){}}),status:()=>form.querySelector('[data-auth-status]').textContent,button:form.querySelector('button[type=submit]'),close:()=>w.close()};
}

for(const token of [null,'','   ']) test(`login exige CAPTCHA antes de Auth: ${JSON.stringify(token)}`,async()=>{
  const h=setup({token});
  try { await h.submit(); assert.equal(h.calls.length,0); assert.match(h.status(),/verificação de segurança/i); assert.equal(h.button.disabled,false); }
  finally {h.close();}
});

for(const error of [{code:'over_request_rate_limit'}, {status:429}, {status:429,message:'untrusted server detail'}]) test(`limite nativo ${JSON.stringify(error)} tem aviso seguro e recuperável`,async()=>{
  const h=setup({error});
  try {
    await h.submit(); assert.equal(h.calls.length,1); assert.match(h.status(),/Muitas tentativas.*Aguarde alguns minutos/i);
    assert.doesNotMatch(h.status(),/untrusted|conta bloqueada|30 segundos|5 erros/i);
    assert.equal(h.button.disabled,false); assert.equal(h.form.getAttribute('aria-busy'),'false');
    assert.equal(h.w.document.getElementById('senhaLogin').value,'fixture-password');
  } finally {h.close();}
});

for(const error of [{code:'captcha_failed'},{status:400,message:'captcha verification process failed'}]) test('CAPTCHA recusado pede novo desafio, sem chamar senha errada de bloqueio',async()=>{
  const h=setup({error});
  try {await h.submit();assert.match(h.status(),/verificação de segurança/i);assert.doesNotMatch(h.status(),/senha incorret|conta bloqueada/i);assert.equal(h.button.disabled,false);}
  finally {h.close();}
});

test('e-mail inexistente e senha errada têm a mesma mensagem',async()=>{
  const messages=[];
  for(const error of [{code:'invalid_credentials'},{code:'user_not_found',message:'User not found'}]) {
    const h=setup({error});
    try {await h.submit();messages.push(h.status());assert.equal(h.button.disabled,false);}finally{h.close();}
  }
  assert.equal(messages[0],messages[1]); assert.match(messages[0],/Email ou senha incorretos/);
});

test('erro sem message não deixa Entrando preso; falha de reset também libera',async()=>{
  const h=setup({error:{},reset:async()=>{throw Error('reset unavailable');}});
  try {await h.submit();assert.equal(h.button.disabled,false);assert.equal(h.button.textContent,'Entrar na Conta');assert.match(h.status(),/Não foi possível entrar/);}finally{h.close();}
});

test('erro de perfil depois da autenticação não é classificado como senha errada',async()=>{
  const h=setup({error:null,profileError:{message:'Invalid login credentials: private detail'}});
  try {await h.submit();assert.match(h.status(),/acesso foi autenticado.*perfil/i);assert.doesNotMatch(h.status(),/senha incorret|private detail/i);assert.equal(h.button.disabled,false);}finally{h.close();}
});

test('duplo envio não chama Auth novamente enquanto CAPTCHA está sendo reiniciado',async()=>{
  let resetStarted; const releases=[];
  const started=new Promise(resolve=>{resetStarted=resolve;});
  const h=setup({reset:()=>{resetStarted();return new Promise(resolve=>{releases.push(resolve);});}});
  try {
    const first=h.submit(); await started; const second=h.submit(); await new Promise(resolve=>setImmediate(resolve));
    for(const release of releases) release(); await Promise.allSettled([first,second]);
    assert.equal(h.calls.length,1); assert.equal(h.button.disabled,false);
  } finally {for(const release of releases)release();h.close();}
});

test('sucesso mantém o token no contrato e o retorno normal ao perfil completo',async()=>{
  const h=setup({error:null});
  try {await h.submit();assert.equal(h.calls[0].options.captchaToken,'fixture-captcha');assert.ok(h.notices.some(([kind])=>kind==='success'));assert.equal(h.button.disabled,true);}finally{h.close();}
});
