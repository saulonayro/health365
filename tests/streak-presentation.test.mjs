import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';

function presentation() {
  const dom = new JSDOM('<!doctype html><body></body>', {runScripts:'outside-only',url:'https://example.invalid/pages/dashboard.html'});
  dom.window.eval(read('assets/js/features/streak-widget.js'));
  return {dom, api:dom.window.Health365StreakPresentation};
}
test('cores da chama têm limites inequívocos, incluindo dados inválidos',()=>{
  const {dom,api}=presentation();
  try {
    for (const [count,color] of [[0,'neutral'],[1,'orange'],[9,'orange'],[10,'red'],[29,'red'],[30,'crimson'],[49,'crimson'],[50,'pink'],[99,'pink'],[100,'blue'],[500,'blue'],[-1,'neutral'],[null,'neutral'],['10','neutral'],[Infinity,'neutral']]) assert.equal(api.tierFor(count).color,color,String(count));
  } finally {dom.window.close();}
});
test('celebração exige dia confirmado, regra atual e contagem inteira positiva',()=>{
  const {dom,api}=presentation();
  try {
    assert.equal(api.eligible({success:true,currentStreak:1,ruleVersion:2}),true);
    for (const data of [null,{}, {success:false,currentStreak:100,ruleVersion:2},{success:true,currentStreak:1,ruleVersion:1},{success:true,currentStreak:0,ruleVersion:2},{success:true,currentStreak:1.5,ruleVersion:2}]) assert.equal(api.eligible(data),false);
  } finally {dom.window.close();}
});
test('marcador é diário e por conta; armazenamento indisponível não causa repetição',()=>{
  const {dom,api}=presentation(); const storage=dom.window.localStorage;
  try {
    assert.equal(api.claim(storage,'a','2026-10-19'),true);
    assert.equal(api.claim(storage,'a','2026-10-19'),false);
    assert.equal(api.claim(storage,'b','2026-10-19'),true);
    assert.equal(api.claim(storage,'a','2026-10-20'),true);
    assert.equal(api.claim({getItem(){throw Error('bloqueado');}},'a','2026-10-20'),false);
    assert.equal(api.claim(storage,'','2026-10-20'),false);
    assert.equal(storage.getItem('health365:streak:celebrated:a'),'2026-10-20');
  } finally {dom.window.close();}
});
test('rodapé informativo não duplica links nem inventa política publicada',()=>{
  const source=read('assets/js/core/site-footer.js');
  assert.doesNotMatch(source,/landing\.html#como-funciona|contato\.html|2024|privacidade\.html/);
  assert.match(read('pages/landing.html'),/id="como-funciona"/);
  assert.match(read('assets/js/core/preferences.js'),/import\('\.\/site-footer\.js'\)/);
});

const tick=()=>new Promise(resolve=>setTimeout(resolve,15));
async function widget({data={success:true,currentStreak:10,goalsMet:2,ruleVersion:2,progress:{}},sync,load,editing=false}={}) {
  const dom=new JSDOM('<!doctype html><header><div class="user-section"></div></header><body><input aria-label="rascunho"></body>',{runScripts:'outside-only',url:'https://example.invalid/pages/dashboard.html',pretendToBeVisual:true});
  const w=dom.window; let owner='a',authChange;
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');this.querySelector('button')?.focus();};
  w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
  w.Health365Date={localDate:date=>date?`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`:'2026-10-19',profileDate:()=> '2026-10-19',parse:key=>new w.Date(key+'T12:00:00')};
  w.Health365Auth={requireProfile:async()=>({user:{id:owner},profile:{timezone:'America/Sao_Paulo'}}),currentUser:async()=>owner?{id:owner}:null};
  w.supabaseClient={auth:{onAuthStateChange:fn=>{authChange=fn;}}};
  w.streakSync=sync|| (async()=>data); w.streakLoad=load|| (async()=>({days:[]}));
  w.streakMessage=()=> 'Progresso confirmado'; w.streakLabels={sono:'Sono',exercicio:'Exercício',agua:'Água'}; w.HEALTH365_CONFIG={};
  if(editing)w.document.querySelector('input').focus();
  w.eval(read('assets/js/features/streak-widget.js')); await tick();
  return {dom,w,changeOwner(id){owner=id;authChange(id?'SIGNED_IN':'SIGNED_OUT',id?{user:{id}}:null);}};
}
test('widget abre uma celebração, fecha, devolve foco e mantém o painel utilizável',async()=>{
  const {dom,w}=await widget();
  try {
    const dialog=w.document.querySelector('.streak-celebration'); assert.ok(dialog.open);
    assert.equal(dialog.dataset.tier,'red'); assert.equal(w.document.querySelectorAll('.streak-celebration').length,1);
    dialog.querySelector('button').click(); assert.equal(dialog.open,false); assert.equal(w.document.activeElement.id,'streakBadge');
    w.document.getElementById('streakBadge').click(); assert.equal(w.document.getElementById('streakPanel').open,true);
    assert.equal(w.document.querySelector('.streak-colors'),null);
    assert.doesNotMatch(w.document.getElementById('streakPanel').textContent,/Conheça as cores/);
    assert.equal(w.document.querySelector('#streakBadge svg').getAttribute('viewBox'),'0 0 24 28');
    w.document.getElementById('streakClose').click(); assert.equal(w.document.getElementById('streakPanel').open,false);
    w.dispatchEvent(new w.CustomEvent('health365:streak-updated',{detail:{currentStreak:9999}}));await tick();
    assert.equal(dialog.open,false); assert.equal(w.document.getElementById('streakCount').textContent,'10');
  } finally {dom.window.close();}
});
test('não interrompe campo em edição; celebra após sair do campo',async()=>{
  const {dom,w}=await widget({editing:true});
  try {
    assert.equal(w.document.querySelector('.streak-celebration'),null);
    w.document.querySelector('input').blur(); await tick();
    assert.equal(w.document.querySelector('.streak-celebration').open,true);
  }finally{dom.window.close();}
});
test('resposta pendente de conta anterior não preenche sequência nem celebra',async()=>{
  let release;const gate=new Promise(resolve=>{release=resolve;});
  const {dom,w,changeOwner}=await widget({sync:()=>gate});
  try {
    changeOwner(null);release({success:true,currentStreak:100,ruleVersion:2});await tick();
    assert.equal(w.document.getElementById('streakCount').textContent,'—');
    assert.equal(w.document.querySelector('.streak-celebration'),null);
    assert.equal(w.document.getElementById('streakProgress').textContent,'');
  }finally{dom.window.close();}
});
test('falha de consulta mantém estado indisponível, sem falsa chama ativa',async()=>{
  const {dom,w}=await widget({sync:async()=>{throw Error('offline');}});
  try {assert.equal(w.document.getElementById('streakCount').textContent,'—');assert.equal(w.document.getElementById('streakBadge').dataset.tier,'neutral');assert.equal(w.document.querySelector('.streak-celebration'),null);}
  finally{dom.window.close();}
});

test('69,9% não é meta atingida; a regra e o recorde aparecem no painel',async()=>{
  const {dom,w}=await widget({data:{success:false,currentStreak:3,longestStreak:12,goalsMet:0,ruleVersion:2,progress:{sono:.699,exercicio:0,agua:0}}});
  try {
    const row=w.document.querySelector('.streak-progress__item--sono');
    assert.match(row.textContent,/69,9%/);assert.equal(row.querySelector('.streak-progress__state').textContent,'○');
    assert.match(w.document.getElementById('streakPanel').textContent,/70%/);
    assert.match(w.document.getElementById('streakRecord').textContent,/12 dias/);
  }finally{dom.window.close();}
});

test('evento recebido durante consulta força nova confirmação em vez de perder a atualização',async()=>{
  let release,calls=0;const gate=new Promise(resolve=>release=resolve);
  const {dom,w}=await widget({sync:()=>++calls===1?gate:Promise.resolve({success:false,currentStreak:4,longestStreak:4,ruleVersion:2})});
  try {
    w.dispatchEvent(new w.CustomEvent('health365:streak-updated'));
    release({success:false,currentStreak:3,ruleVersion:2});await tick();await tick();
    assert.equal(calls,2);assert.equal(w.document.getElementById('streakCount').textContent,'4');
  }finally{dom.window.close();}
});

test('falha oferece nova tentativa no painel, sem recarregar a página',async()=>{
  let calls=0;const {dom,w}=await widget({sync:async()=>{if(++calls===1)throw Error('offline');return {success:false,currentStreak:2,ruleVersion:2};}});
  try {
    const button=w.document.getElementById('streakRefresh');assert.ok(button);assert.equal(button.disabled,false);
    button.click();await tick();assert.equal(w.document.getElementById('streakCount').textContent,'2');
    assert.equal(button.disabled,false);
  }finally{dom.window.close();}
});

test('calendário distingue ausência de registro, progresso e dia confirmado sem depender de cor',async()=>{
  const {dom,w}=await widget({data:{success:false,currentStreak:0,ruleVersion:2},load:async()=>({days:[{data:'2026-10-18',goals_met:1,success:false},{data:'2026-10-19',goals_met:2,success:true}]})});
  try {
    const days=[...w.document.querySelectorAll('.streak-day')];assert.equal(days.length,7);
    assert.match(days[0].getAttribute('aria-label'),/Sem registro/);
    assert.match(days[5].getAttribute('aria-label'),/1 de 3/);
    assert.match(days[6].getAttribute('aria-label'),/Dia confirmado/);
    assert.equal(days[6].getAttribute('aria-current'),'date');assert.match(days[6].textContent,/✓/);
  }finally{dom.window.close();}
});
