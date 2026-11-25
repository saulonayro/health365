import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';
const flush=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
function setup({ua='Windows NT',installed=false,native=false}={}){
  const dom=new JSDOM(read('pages/landing.html'),{url:'https://example.invalid/pages/landing.html',runScripts:'outside-only'}),w=dom.window,d=w.document;
  Object.defineProperty(w.navigator,'userAgent',{value:ua});w.matchMedia=()=>({matches:installed});w.Capacitor={isNativePlatform:()=>native};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;this.querySelector('[autofocus]').focus();};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.eval(read('assets/js/features/pwa-install.js'));
  const prompt=(outcome='dismissed',fail=false)=>{let calls=0;const e=new w.Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{calls++;if(fail)throw Error('teste');};e.userChoice=Promise.resolve({outcome});w.dispatchEvent(e);return()=>calls;};
  return {w,d,prompt,close:()=>w.close(),click:async selector=>{d.querySelector(selector).click();await flush();}};
}
test('quatro plataformas oferecem instruções mesmo sem API de instalação',async()=>{
  const h=setup();try{
    assert.equal(h.d.querySelectorAll('[data-install-platform]').length,4);
    for(const [kind,phrase] of [['windows','Edge'],['mac','Dock'],['ios','Tela de Início'],['android','tela inicial']]){
      await h.click(`[data-install-platform=${kind}]`);assert.equal(h.d.getElementById('pwa-install-dialog').open,true);
      assert.match(h.d.getElementById('install-guide-steps').textContent,new RegExp(phrase));assert.equal(h.d.getElementById('pwa-install-now').hidden,true);
      assert.equal(h.d.activeElement.value,'close');assert.match(h.d.getElementById('install-guide-source').href,/^https:\/\/support\./);
      h.d.getElementById('pwa-install-dialog').close();
    }
  }finally{h.close();}
});
test('pedido aceito não é confirmação de instalação; appinstalled confirma',async()=>{
  const h=setup();try{const calls=h.prompt('accepted');await h.click('[data-install-platform=windows]');assert.equal(h.d.getElementById('pwa-install-now').hidden,false);
    await h.click('#pwa-install-now');assert.equal(calls(),1);assert.match(h.d.getElementById('install-guide-status').textContent,/Aguarde/);assert.equal(h.d.getElementById('pwa-install-status').hidden,true);
    h.w.dispatchEvent(new h.w.Event('appinstalled'));assert.match(h.d.getElementById('pwa-install-status').textContent,/confirmou/);
  }finally{h.close();}
});
test('cancelamento e erro preservam instruções sem sumir com o acesso',async()=>{
  for(const failure of [false,true]){const h=setup();try{const calls=h.prompt('dismissed',failure);await h.click('[data-install-platform=windows]');await h.click('#pwa-install-now');assert.equal(calls(),1);
    assert.equal(h.d.querySelector('[data-install-platform=windows]').hidden,false);assert.equal(h.d.querySelectorAll('#install-guide-steps li').length,3);assert.match(h.d.getElementById('install-guide-status').textContent,/depois|Não foi possível/);
  }finally{h.close();}}
});
test('instalação não é oferecida para outra plataforma, app já instalado ou APK',async()=>{
  for(const options of [{},{installed:true},{native:true}]){const h=setup(options);try{h.prompt();await h.click('[data-install-platform=ios]');assert.equal(h.d.getElementById('pwa-install-now').hidden,true);
    h.d.getElementById('pwa-install-dialog').close();await h.click('[data-install-platform=windows]');assert.equal(h.d.getElementById('pwa-install-now').hidden,Boolean(options.installed||options.native));
  }finally{h.close();}}
  const ios=setup({ua:'iPhone'});try{await ios.click('[data-install-platform=ios]');assert.match(ios.d.getElementById('install-guide-title').textContent,/iPhone/);}finally{ios.close();}
});
