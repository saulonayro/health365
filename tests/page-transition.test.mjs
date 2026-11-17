import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM,VirtualConsole} from 'jsdom';
import {readdirSync} from 'node:fs';
import {read} from './harness.mjs';

function setup({landing=false,body=true,url='https://health.test/pages/perfil.html'}={}) {
  const dom=new JSDOM('<!doctype html><html><head></head><body><main><a href="dashboard.html" id="go">Início</a><a href="#dados" id="anchor">Dados</a><form><input id="name"></form></main></body></html>',{url,runScripts:'outside-only',virtualConsole:new VirtualConsole()});
  const w=dom.window,d=w.document,timers=new Map();let id=0;
  // O parser do JSDOM termina sozinho; a prontidão desta fixture é controlada pelo teste.
  d.addEventListener('DOMContentLoaded',event=>{if(event.isTrusted)event.stopImmediatePropagation();},true);
  Object.defineProperty(d,'readyState',{configurable:true,value:'loading'});
  const script=d.createElement('script');script.src=new URL('../assets/js/core/page-transition.js',url).href;
  Object.defineProperty(d,'currentScript',{value:script});
  w.setTimeout=(fn,ms)=>{timers.set(++id,{fn,ms});return id;};w.clearTimeout=n=>timers.delete(n);
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  if(landing)d.documentElement.dataset.sessionBoot='checking';
  const saved=d.body;if(!body)saved.remove();
  w.eval(read('assets/js/core/page-transition.js'));
  const run=ms=>{for(const [key,t] of [...timers])if(t.ms===ms){timers.delete(key);t.fn();}};
  return {dom,w,d,run,timers,saved,ready:()=>d.dispatchEvent(new w.Event('DOMContentLoaded')),
    panel:()=>d.getElementById('page-transition'),click:(link='go',options={})=>{
      const event=new w.MouseEvent('click',{bubbles:true,cancelable:true,button:0,...options});d.getElementById(link).dispatchEvent(event);run(0);
    },close:()=>{w.dispatchEvent(new w.Event('pagehide'));dom.window.close();}};
}

test('todas as rotas distribuídas usam o dono compartilhado uma única vez, inclusive raiz',()=>{
  for(const file of ['index.html',...readdirSync('pages').filter(f=>f.endsWith('.html')).map(f=>'pages/'+f)]) {
    const html=read(file);assert.equal((html.match(/src="[^"\n]*core\/page-transition.js"/g)||[]).length,1,file);
    assert.equal((html.match(/href="[^"\n]*session-transition.css"/g)||[]).length,1,file);
  }
  assert.match(read('sw.js'),/core\/page-transition.js/);
  const landing=read('pages/landing.html');
  assert.ok(landing.indexOf('dataset.sessionBoot')<landing.indexOf('core/page-transition.js'),'landing identifica seu indicador antes de iniciar o compartilhado');
});
test('mostra a marca ao carregar e libera a página no DOM pronto, sem atraso mínimo',()=>{
  const h=setup();try{assert.equal(h.panel().open,true);assert.equal(h.panel().querySelectorAll('.session-logo img').length,1);
    assert.ok(h.panel().querySelector('.session-heart').src.endsWith('/assets/icons/health365-heart.svg'));
    assert.equal(h.panel().getAttribute('aria-busy'),'true');h.ready();assert.equal(h.panel().open,false);assert.equal(h.timers.size,0);
  }finally{h.close();}
});
test('monta quando o body surge, antes do DOMContentLoaded',async()=>{
  const h=setup({body:false});try{h.d.documentElement.append(h.saved);await Promise.resolve();assert.equal(h.panel().open,true);h.ready();assert.equal(h.panel().open,false);}finally{h.close();}
});
test('landing conserva a verificação original sem um segundo bloqueio visual',()=>{
  const h=setup({landing:true});try{assert.notEqual(h.panel()?.open,true);h.ready();delete h.d.documentElement.dataset.sessionBoot;h.click();assert.equal(h.panel().open,true);}finally{h.close();}
});
test('link interno inicia carregamento; pagehide e cache de Voltar não deixam overlay preso',()=>{
  const h=setup();try{h.ready();h.click();assert.equal(h.panel().open,true);assert.match(h.panel().textContent,/próxima página/);
    h.w.dispatchEvent(new h.w.Event('pagehide'));assert.equal(h.panel().open,false);assert.equal(h.timers.size,0);
    h.click();h.w.dispatchEvent(new h.w.PageTransitionEvent('pageshow',{persisted:true}));assert.equal(h.panel().open,false);
  }finally{h.close();}
});
test('não cobre âncoras, externos, downloads, outras abas ou cliques modificados',()=>{
  const h=setup();try{h.ready();h.click('anchor');assert.equal(h.panel().open,false);
    const a=h.d.getElementById('go');for(const url of ['https://outro.test/pages/dashboard.html','mailto:teste@example.com','javascript:void(0)']){a.href=url;h.click();assert.equal(h.panel().open,false);}
    a.href='dashboard.html';a.target='_blank';h.click();assert.equal(h.panel().open,false);a.target='';
    a.download='arquivo';h.click();assert.equal(h.panel().open,false);a.removeAttribute('download');
    for(const options of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true},{button:1}]){h.click('go',options);assert.equal(h.panel().open,false);}
  }finally{h.close();}
});
test('guards document/React e até cancelamento posterior não são ignorados',()=>{
  for(const target of ['d','w']){const h=setup();try{h.ready();h[target].addEventListener('click',event=>event.preventDefault());h.click();assert.equal(h.panel().open,false);}finally{h.close();}}
});
test('timeout oferece saída acessível; fechar ou Escape não muda dados nem redireciona',()=>{
  const h=setup();try{h.run(15000);assert.equal(h.panel().getAttribute('aria-busy'),'false');assert.equal(h.d.activeElement.textContent,'Fechar carregamento');
    h.d.activeElement.click();assert.equal(h.panel().open,false);h.ready();h.click();h.panel().dispatchEvent(new h.w.Event('cancel',{cancelable:true}));assert.equal(h.panel().open,false);
  }finally{h.close();}
});
test('cancelamento nativo de beforeunload libera o indicador',()=>{
  const h=setup();try{h.ready();h.click();const e=new h.w.Event('beforeunload',{cancelable:true});h.w.dispatchEvent(e);e.preventDefault();h.run(0);assert.equal(h.panel().open,false);}finally{h.close();}
});
test('formulários JS não ativam indicador; GET interno normal preserva envio nativo',()=>{
  const h=setup();try{h.ready();const form=h.d.querySelector('form');form.action='dashboard.html';
    const blocked=new h.w.Event('submit',{bubbles:true,cancelable:true});blocked.preventDefault();form.dispatchEvent(blocked);h.run(0);assert.equal(h.panel().open,false);
    form.dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));h.run(0);assert.equal(h.panel().open,true);
  }finally{h.close();}
});
