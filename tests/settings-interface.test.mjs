import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('cabeçalho secundário não recebe uma quarta ação de configurações sem contraste',async()=>{
  const dom=new JSDOM(read('pages/preferencias.html'),{url:'https://example.invalid/pages/preferencias.html',runScripts:'outside-only'});
  try {
    dom.window.matchMedia=()=>({matches:false,addEventListener(){}});
    dom.window.eval(read('assets/js/core/preferences.js'));
    dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    await flush();
    assert.equal(dom.window.document.querySelector('header.metric-page-header').children.length,3);
  } finally {dom.window.close();}
});
function setup(fail=false) {
  const dom=new JSDOM(read('pages/configuracoes-prisma.html'),{url:'https://example.invalid/pages/configuracoes-prisma.html',runScripts:'outside-only'});
  const w=dom.window,d=w.document,calls=[];
  w.Health365Auth={currentUser:async()=>({id:'fixture-user'})};
  w.Health365Prisma={request:async(action,payload)=>{
    calls.push({action,payload});
    if(action==='settings'&&fail)throw Error('Falha simulada ao salvar');
    return {preferences:payload||{assistant_nickname:'Prisma',interests:'',retention_days:90,memory_enabled:false,share_progress:false,inactivity_enabled:false}};
  }};
  w.eval(read('assets/js/pages/preferences.js'));
  return {w,d,calls,close:()=>w.close()};
}
test('configurações reutilizam cabeçalho e largura das métricas, com formulário separado da Prisma',()=>{
  for(const page of ['preferencias','configuracoes-prisma','relogio']) {
    const dom=new JSDOM(read(`pages/${page}.html`)),d=dom.window.document;
    assert.ok(d.querySelector('header.metric-page-header a[href="dashboard.html"],header.metric-page-header a[href="preferencias.html"]'));
    assert.ok(d.querySelector('main.metric-page'));
    assert.ok(d.querySelector('link[href="../assets/css/metric-page.css"]'));
    dom.window.close();
  }
});
test('grupos da Prisma conservam rótulos, opt-ins desligados e retenção de 90 dias',async()=>{
  const h=setup();try {
    await flush();
    assert.equal(h.d.getElementById('prisma-fields').disabled,false);
    for(const id of ['memory','progress-sharing','inactivity']) {
      const input=h.d.getElementById(id);
      assert.equal(input.checked,false);assert.equal(input.labels.length,1);
      assert.ok(h.d.getElementById(input.getAttribute('aria-describedby')));
    }
    assert.equal(h.d.getElementById('retention').value,'90');
    assert.equal(h.d.querySelectorAll('#prisma-fields > section.settings-group').length,3);
    assert.equal(h.calls.length,1);
  } finally {h.close();}
});
test('salvar envia apenas as escolhas, bloqueia repetição e conserva os campos em falha',async()=>{
  for(const fail of [false,true]) {
    const h=setup(fail);try {
      await flush();h.d.getElementById('nickname').value='Minha Prisma';
      const form=h.d.getElementById('prisma-form');
      form.dispatchEvent(new h.w.Event('submit',{cancelable:true}));
      form.dispatchEvent(new h.w.Event('submit',{cancelable:true}));
      await flush();
      assert.equal(h.calls.filter(c=>c.action==='settings').length,1);
      assert.equal(h.d.getElementById('nickname').value,'Minha Prisma');
      assert.equal(h.d.getElementById('prisma-fields').disabled,false);
      assert.equal(h.calls[1].payload.memory_enabled,false);
      assert.equal(h.calls[1].payload.retention_days,90);
      assert.match(h.d.getElementById('prisma-status').textContent,fail?/Falha simulada/:/Preferências salvas/);
    } finally {h.close();}
  }
});
