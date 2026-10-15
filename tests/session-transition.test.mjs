import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { runInNewContext } from 'node:vm';
import { read } from './harness.mjs';

const flush = async () => { for (let i=0;i<8;i++) await new Promise(resolve=>setImmediate(resolve)); };
function setup({ session=true, sessionError, getUser, profile, recovery=false }={}) {
  const dom=new JSDOM(read('pages/landing.html'),{url:'https://localhost/pages/landing.html'});
  const timers=new Map(), redirects=[],calls=[];let timerId=0, authChange;
  const context={document:dom.window.document,AbortController,DOMException,Promise,console,
    location:{replace:url=>redirects.push(url),reload:()=>calls.push('reload')}, Health365Recovery:recovery,
    setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId;},clearTimeout:id=>timers.delete(id),
    addEventListener:(...args)=>dom.window.addEventListener(...args),
    supabaseClient:{auth:{getSession:async()=>{calls.push('session');return {data:{session:session?{user:{id:'a'},access_token:'fixture'}:null},error:sessionError};},
      onAuthStateChange:fn=>{authChange=fn;return {data:{subscription:{unsubscribe(){}}}};}}},
    Health365Auth:{currentUser:async()=>{calls.push('user');return getUser?getUser():{id:'a'};},
      profile:async id=>{calls.push(['profile',id]);return profile?profile(id):{perfil_completo:true};}}
  };
  context.window=context;context.document.documentElement.dataset.sessionBoot='checking';
  runInNewContext(read('assets/js/auth/landing.js'),context);
  const element=id=>dom.window.document.getElementById(id);
  return {dom,redirects,calls,element,timers,context,change:(event,id)=>authChange(event,id?{user:{id}}:null),
    deadline:()=>[...timers.values()].find(t=>t.ms===15000)?.fn(),close:()=>{dom.window.dispatchEvent(new dom.window.Event('pagehide'));dom.window.close();}};
}

test('visitante sem sessão acessa apresentação, sem consulta de perfil ou atraso artificial',async()=>{
  const h=setup({session:false});try {await flush();assert.deepEqual(h.calls,['session']);assert.deepEqual(h.redirects,[]);
    assert.equal(h.element('session-transition').hidden,true);assert.equal(h.element('landing-content').inert,false);
    assert.equal(h.context.document.documentElement.hasAttribute('data-session-boot'),false);
  }finally{h.close();}
});
test('logo permanece enquanto a conta é verificada; somente perfil confirmado abre Início',async()=>{
  let finish;const h=setup({getUser:()=>new Promise(resolve=>finish=resolve)});try {
    await flush();assert.equal(h.element('session-transition').hidden,false);assert.equal(h.element('landing-content').inert,true);
    assert.equal(h.element('session-transition').getAttribute('aria-busy'),'true');assert.deepEqual(h.redirects,[]);
    finish({id:'a'});await flush();assert.deepEqual(h.redirects,['dashboard.html']);assert.equal(h.timers.size,0);
  }finally{h.close();}
});
test('perfil incompleto abre configuração inicial; erro de perfil não vira onboarding',async()=>{
  const incomplete=setup({profile:()=>({perfil_completo:false})});try {await flush();assert.deepEqual(incomplete.redirects,['onboarding.html']);}finally{incomplete.close();}
  const failure=setup({profile:()=>{throw new Error('Erro privado do servidor');}});try {await flush();assert.deepEqual(failure.redirects,[]);
    assert.equal(failure.element('session-transition-actions').hidden,false);assert.equal(failure.element('session-transition').getAttribute('aria-busy'),'false');
    assert.doesNotMatch(failure.element('session-transition-message').textContent,/Erro privado/);
  }finally{failure.close();}
});
test('sessão expirada retorna apresentação; falha de rede oferece recuperação',async()=>{
  for(const error of [{name:'AuthSessionMissingError'},{status:401}]) {
    const h=setup({getUser:()=>{throw error;}});try {await flush();assert.equal(h.element('session-transition').hidden,true);assert.deepEqual(h.redirects,[]);}finally{h.close();}
  }
  const network=setup({getUser:()=>{throw new Error('Failed to fetch');}});try {await flush();assert.equal(network.element('session-transition-actions').hidden,false);assert.deepEqual(network.redirects,[]);}finally{network.close();}
});
test('timeout é limitado, retry é explícito e resultado tardio não redireciona',async()=>{
  let finish,attempt=0;const h=setup({getUser:()=>++attempt===1?new Promise(resolve=>finish=resolve):{id:'a'}});try {
    await flush();h.deadline();await flush();assert.equal(h.element('session-transition-actions').hidden,false);
    assert.match(h.element('session-transition-message').textContent,/demorou/);assert.deepEqual(h.redirects,[]);
    h.element('session-transition-retry').click();await flush();assert.deepEqual(h.redirects,['dashboard.html']);
    finish({id:'a'});await flush();assert.deepEqual(h.redirects,['dashboard.html']);assert.equal(attempt,2);
  }finally{h.close();}
});
test('voltar à apresentação cancela apenas a verificação, sem deslogar ou redirecionar depois',async()=>{
  let finish;const h=setup({profile:()=>new Promise(resolve=>finish=resolve)});try {
    await flush();h.deadline();await flush();h.element('session-transition-back').click();
    assert.equal(h.element('session-transition').hidden,true);assert.equal(h.element('landing-content').inert,false);
    finish({perfil_completo:true});await flush();assert.deepEqual(h.redirects,[]);
  }finally{h.close();}
});
test('logout e troca de conta invalidam a consulta de perfil antiga',async()=>{
  for(const [event,id] of [['SIGNED_OUT',null],['SIGNED_IN','b']]) {
    let finish;const h=setup({profile:()=>new Promise(resolve=>finish=resolve)});try {
      await flush();h.change(event,id);finish({perfil_completo:true});await flush();assert.deepEqual(h.redirects,[]);
      assert.equal(h.element('session-transition').hidden,true);
    }finally{h.close();}
  }
});
test('recuperação de senha mantém rota própria, sem consultar perfil nem abrir Início',async()=>{
  const h=setup({recovery:true});try {await flush();assert.deepEqual(h.redirects,['nova-senha.html']);assert.equal(h.calls.length,0);}finally{h.close();}
});
test('a transição usa a marca original nos dois temas e oferece redução de movimento',()=>{
  const html=read('pages/landing.html'),css=read('assets/css/session-transition.css');
  assert.match(html,/session-logo-day[^>]*health365-logo\.png/);assert.match(html,/session-logo-night[^>]*health365-logo-night\.png/);
  assert.match(css,/prefers-reduced-motion:\s*reduce/);assert.match(css,/data-reduce-motion/);assert.match(css,/animation:\s*none/);
  assert.match(css,/var\(--ui-bg/);assert.match(css,/clip-path/);
});
test('restauração pelo botão Voltar revalida a página em vez de deixar verificação cancelada',async()=>{
  const h=setup({session:false});try {await flush();
    h.dom.window.dispatchEvent(new h.dom.window.PageTransitionEvent('pageshow',{persisted:true}));
    assert.equal(h.calls.filter(call=>call==='reload').length,1);
  }finally{h.close();}
});
test('retry ocupado não duplica consultas e retorno ao erro preserva foco acessível',async()=>{
  let attempt=0,finish;const h=setup({getUser:()=>++attempt===1?Promise.reject(new Error('Rede indisponível')):new Promise(resolve=>finish=resolve)});
  try {await flush();assert.equal(h.context.document.activeElement,h.element('session-transition-retry'));
    h.element('session-transition-retry').click();h.element('session-transition-retry').click();await flush();
    assert.equal(attempt,2);assert.equal(h.element('session-transition-retry').disabled,true);
    finish({id:'a'});await flush();assert.deepEqual(h.redirects,['dashboard.html']);
  }finally{h.close();}
});
test('refresh inválido mostra apresentação, mas falha de conexão não finge sessão ausente',async()=>{
  for(const code of ['refresh_token_not_found','refresh_token_already_used','session_not_found']) {
    const h=setup({sessionError:{status:400,code}});try {await flush();assert.equal(h.element('session-transition').hidden,true);assert.deepEqual(h.calls,['session']);}finally{h.close();}
  }
  const h=setup({sessionError:new Error('Rede indisponível')});try {await flush();assert.equal(h.element('session-transition-actions').hidden,false);assert.deepEqual(h.redirects,[]);}finally{h.close();}
});
