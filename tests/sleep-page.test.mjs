import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';
import * as engine from '../assets/js/features/sleep-engine.js';
import * as sync from '../assets/js/features/sleep-sync.js';
const flush=async()=>{for(let i=0;i<16;i++)await new Promise(resolve=>setImmediate(resolve));};

test('Sono tem página própria e cartão navegável, sem novo item na HUD ou painel no Início',()=>{
  assert.ok(existsSync(new URL('../pages/sono.html',import.meta.url)));
  const dom=new JSDOM(read('pages/dashboard.html'));
  const link=dom.window.document.querySelector('a.sleep-metric-card');
  assert.equal(link?.getAttribute('href'),'sono.html');
  assert.equal(link.querySelectorAll('button,a').length,0);
  assert.equal(dom.window.document.querySelector('#sleep-panel'),null);
  assert.equal(dom.window.document.querySelector('.daily-shortcuts a[href*="sleep"]'),null);
  assert.doesNotMatch(read('assets/js/core/mobile-navigation.js'),/\['sono.html','Sono'/);
  assert.match(read('src/prisma/tools.js'),/href:'sono.html'/);
  dom.window.close();
});

async function setup({fail=false,active=false,shortTimeout=false}={}) {
  const dom=new JSDOM(read('pages/sono.html'),{url:'https://localhost/pages/sono.html',runScripts:'outside-only'}),w=dom.window;
  const date=new Date().toLocaleDateString('en-CA');
  const calls=[],events=[];let owner='a';
  const row={user_id:'a',data:date,horas_sono:7,qualidade_sono:3,agua_ml:1500,atividade_fisica_minutos:20};
  w.Health365Auth={requireProfile:async()=>({user:{id:'a'},profile:{id:'a',meta_sono:8,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone}}),currentUser:async()=>({id:owner})};
  w.supabaseClient={auth:{getUser:async()=>({data:{user:{id:owner}},error:null}),getSession:async()=>({data:{session:{user:{id:owner}}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from(table){let payload;const q={};for(const name of ['select','eq','single','maybeSingle','abortSignal'])q[name]=()=>q;q.upsert=value=>{payload=value;calls.push({table,payload:value});return q;};q.then=(resolve,reject)=>Promise.resolve().then(()=>{if(payload&&fail)return{data:null,error:new Error('offline')};if(payload)Object.assign(row,payload);return{data:{...row},error:null};}).then(resolve,reject);return q;}};
  let sleeping=false;
  w.Health365Preferences={setSleeping(value){if(sleeping===value)return;sleeping=value;w.dispatchEvent(new w.CustomEvent('health365:appearance',{detail:{sleeping:value}}));}};
  Object.assign(w,engine,sync);
  w.eval(read('assets/js/core/data-utils.js'));w.eval(read('assets/js/core/auth-fields.js'));
  if(shortTimeout){const shared=w.Health365FormFields;w.Health365FormFields={...shared,request:work=>shared.request(work,20)};}
  if(active)w.localStorage.setItem('health365:sleep:a',JSON.stringify({activeSession:{...engine.createSession({id:'night',now:Date.now()-3600000,goalMs:8*3600000}),recordDate:w.Health365Date.localDate()},lastSession:null,history:[]}));
  w.addEventListener('health365:sleep-saved',e=>events.push(e.detail));
  w.eval(read('assets/js/features/sleep-mode.js').replace(/^import .*;\r?\n/gm,''));
  w.eval(read('assets/js/pages/sono.js').replace(/^import .*;\r?\n/gm,''));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));await flush();
  const click=async id=>{w.document.getElementById(id).click();await flush();};
  return{w,row,calls,events,click,setOwner:value=>{owner=value;},close:()=>{w.dispatchEvent(new w.Event('pagehide'));w.close();}};
}

test('registro manual confirma só sono, conserva água/exercício e fecha o editor após salvar',async()=>{
  const h=await setup();try {
    await h.click('sleep-manual-open');assert.equal(h.w.document.getElementById('sleep-manual-editor').hidden,false);
    assert.equal(h.w.document.getElementById('sleep-start').disabled,true);
    h.w.document.getElementById('sleep-manual-hours').value='7.5';
    h.w.document.getElementById('sleep-manual-form').dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));await flush();
    assert.equal(h.calls.length,1);assert.equal(h.row.horas_sono,7.5);assert.equal(h.row.agua_ml,1500);assert.equal(h.row.atividade_fisica_minutos,20);
    assert.equal(h.events.length,1);assert.equal(h.w.document.getElementById('sleep-manual-editor').hidden,true);
    assert.equal(h.w.document.activeElement.id,'sleep-manual-open');
  }finally{h.close();}
});

test('falha manual preserva os valores e troca de conta impede uma nova escrita',async()=>{
  const h=await setup({fail:true});try {
    await h.click('sleep-manual-open');const input=h.w.document.getElementById('sleep-manual-hours');input.value='6.5';
    const submit=async()=>{h.w.document.getElementById('sleep-manual-form').dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));await flush();};
    await submit();assert.equal(input.value,'6.5');assert.equal(h.events.length,0);assert.equal(h.w.document.getElementById('sleep-manual-editor').hidden,false);
    h.setOwner('b');await submit();assert.equal(h.calls.length,1);assert.equal(h.row.horas_sono,7);
  }finally{h.close();}
});

test('sessão ativa mantém cálculo automático, bloqueia manual e controles não aparecem no Início',async()=>{
  const h=await setup({active:true});try {
    assert.equal(h.w.document.getElementById('sleep-manual-open').disabled,true);
    await h.click('sleep-manual-open');assert.equal(h.w.document.getElementById('sleep-manual-editor').hidden,true);
    assert.ok(h.calls.some(c=>c.payload.horas_sono===1));
    assert.equal(h.w.document.getElementById('sleep-stop').disabled,false);
    assert.match(h.w.document.getElementById('sleep-clock').textContent,/01:00:/);
    assert.equal(h.w.document.getElementById('sleep-sync').hidden,true);
  }finally{h.close();}
});

test('encerrar libera registro manual, restaura foco e percepção opcional funciona sem nova métrica',async()=>{
  const h=await setup({active:true});try {
    await h.click('sleep-stop');
    assert.equal(h.w.document.getElementById('sleep-manual-open').disabled,false);
    assert.equal(h.w.document.activeElement.id,'sleep-start');
    assert.equal(h.w.document.getElementById('sleep-poll').hidden,false);
    const writes=h.calls.length;
    h.w.document.querySelector('[data-feeling="Disposto"]').click();await flush();
    assert.equal(h.w.document.getElementById('sleep-poll').hidden,true);
    assert.equal(h.calls.length,writes);
  }finally{h.close();}
});

test('demonstração troca controles e foco, mas não registra sono nem solicita percepção',async()=>{
  const h=await setup();try {
    h.w.document.getElementById('sleep-test').checked=true;await h.click('sleep-start');
    assert.equal(h.w.document.activeElement.id,'sleep-stop');
    assert.equal(h.w.document.getElementById('sleep-start').hidden,true);
    assert.match(h.w.document.getElementById('sleep-sync-status').textContent,/nenhuma hora será gravada/);
    await h.click('sleep-stop');
    assert.equal(h.calls.length,0);assert.equal(h.w.document.getElementById('sleep-poll').hidden,true);
    assert.match(h.w.document.getElementById('sleep-status').textContent,/sem gravar horas/);
  }finally{h.close();}
});

test('verificação de conta atrasada após timeout não grava horas silenciosamente',async()=>{
  const h=await setup({shortTimeout:true});try {
    let finishAuth;h.w.supabaseClient.auth.getUser=()=>new Promise(resolve=>{finishAuth=resolve;});
    await h.click('sleep-manual-open');h.w.document.getElementById('sleep-manual-hours').value='6.5';
    h.w.document.getElementById('sleep-manual-form').dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));
    await new Promise(resolve=>setTimeout(resolve,40));
    assert.equal(h.w.document.getElementById('sleep-manual-form').getAttribute('aria-busy'),'false');
    finishAuth({data:{user:{id:'a'}},error:null});await flush();
    assert.equal(h.calls.length,0);assert.equal(h.events.length,0);
    assert.equal(h.w.document.getElementById('sleep-manual-hours').value,'6.5');
  }finally{h.close();}
});
