import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';
const value=()=>({ruleVersion:2,currentStreak:0,longestStreak:7,recovery:{version:1,limit:3,used:0,remaining:3,month:'2026-11-01',renewsOn:'2026-12-01',today:'2026-11-16',eligibleDate:'2026-11-15',mascot:'frozen',restoredDates:[]}});
function setup(){const dom=new JSDOM('',{runScripts:'outside-only',url:'https://example.invalid/pages/dashboard.html'}),w=dom.window,calls=[];let owner='A';w.Health365Auth={currentUser:async()=>({id:owner})};w.supabaseClient={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'test-token'}}})},rpc(name,payload){const c={name,payload};calls.push(c);return {setHeader(k,v){c[k]=v;return this;},then(yes,no){return Promise.resolve({data:{...value(),confirmed:true},error:null}).then(yes,no);}};}};w.eval(read('assets/js/features/streak.js'));return {dom,w,calls,setOwner:x=>owner=x,close:()=>dom.window.close()};}
test('recovery presentation fails closed for old/invalid server and distinguishes ready, active, frozen',()=>{const h=setup();try{const api=h.w.Health365StreakRecovery;assert.equal(api.parse({ruleVersion:2}),null);const v=value();assert.equal(api.parse(v).mascot,'frozen');v.currentStreak=1;v.recovery.mascot='active';assert.equal(api.parse(v).mascot,'active');v.currentStreak=0;v.longestStreak=0;v.recovery.mascot='ready';assert.equal(api.parse(v).mascot,'ready');for(const bad of [{remaining:4},{used:-1},{limit:99},{mascot:'paid'},{eligibleDate:'2026-11-14'},{restoredDates:['2026-11-17']}]){const x=value();Object.assign(x.recovery,bad);assert.equal(api.parse(x),null);}}finally{h.close();}});
test('restoration binds the reviewed owner/JWT/date/month and rejects a switched account',async()=>{const h=setup();try{assert.equal((await h.w.Health365StreakRecovery.restore({owner:'A',date:'2026-11-15',month:'2026-11-01',operation:'12345678-1234-4234-8234-123456789abc'})).confirmed,true);assert.equal(h.calls.length,1);assert.equal(h.calls[0].name,'restore_my_streak');assert.equal(h.calls[0].Authorization,'Bearer test-token');assert.equal(h.calls[0].payload.p_date,'2026-11-15');assert.ok(!('user_id'in h.calls[0].payload));h.setOwner('B');await assert.rejects(()=>h.w.Health365StreakRecovery.restore({owner:'A'}));assert.equal(h.calls.length,1);}finally{h.close();}});

const tick=()=>new Promise(resolve=>setTimeout(resolve,20));
async function widget({data=value(),restore=async()=>receipt(),sync,reduced=false,osReduced=false,bodyAvailable=true}={}){
 const dom=new JSDOM('<!doctype html><header><div class="user-section"></div></header>',{runScripts:'outside-only',url:'https://example.invalid/pages/dashboard.html',pretendToBeVisual:true}),w=dom.window;
 let owner='A',authChange;const calls=[],motionTimers=[];
 w.document.documentElement.dataset.reduceMotion=String(reduced);
 w.Image=class {complete=true;naturalWidth=bodyAvailable?1312:0;};
 w.matchMedia=()=>({matches:osReduced,addEventListener(){}});
 const nativeTimer=w.setTimeout.bind(w),nativeClear=w.clearTimeout.bind(w);
 w.setTimeout=(fn,delay,...args)=>{if([950,1750,2650,4850].includes(delay)){const job={fn,delay,id:-motionTimers.length-1,active:true};motionTimers.push(job);return job.id;}return nativeTimer(fn,delay,...args);};
 w.clearTimeout=id=>{const job=motionTimers.find(j=>j.id===id);if(job)job.active=false;else nativeClear(id);};
 w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
 w.Health365Date={localDate:d=>d?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:'2026-11-16',profileDate:()=> '2026-11-16',parse:d=>new w.Date(d+'T12:00:00')};
 w.Health365Auth={currentUser:async()=>owner?{id:owner}:null,requireProfile:async()=>({user:{id:owner},profile:{timezone:'America/Sao_Paulo'}})};
 w.supabaseClient={auth:{onAuthStateChange:fn=>authChange=fn}};
 w.eval(read('assets/js/features/streak.js'));const parse=w.Health365StreakRecovery.parse;
 w.Health365StreakRecovery={parse,restore:async args=>{calls.push({...args});const result=await restore(args);data=result;return result;}};
 w.streakSync=sync|| (async()=>data);w.streakLoad=async()=>({days:[]});w.streakMessage=()=> 'No seu ritmo.';w.streakLabels={sono:'Sono',exercicio:'Exercício',agua:'Água'};w.HEALTH365_CONFIG={};
 w.eval(read('assets/js/features/streak-widget.js'));await tick();
 const click=id=>w.document.getElementById(id).click();
 click('streakBadge');await tick();
 return {w,calls,click,motionTimers,advance(delay){const job=motionTimers.find(j=>j.delay===delay&&j.active);assert.ok(job,'scheduled phase '+delay);job.active=false;job.fn();},close:()=>dom.window.close(),changeOwner(id){owner=id;authChange(id?'SIGNED_IN':'SIGNED_OUT',id?{user:{id}}:null);}};
}
function receipt(){const r=value();r.currentStreak=7;r.recovery={...r.recovery,used:1,remaining:2,mascot:'active',eligibleDate:null,restoredDates:['2026-11-15']};return {...r,confirmed:true};}

test('review and cancellation spend nothing; confirmation is one-flight and marks a restored day honestly',async()=>{
 let release;const gate=new Promise(r=>release=r);const h=await widget({restore:()=>gate});
 try{const d=h.w.document;assert.match(d.getElementById('streakMascot').src,/frozen/);h.click('streakRestore');assert.equal(d.activeElement.id,'streakRestoreCancel');assert.equal(h.calls.length,0);h.click('streakRestoreCancel');assert.equal(h.calls.length,0);assert.equal(d.activeElement.id,'streakRestore');
 h.click('streakRestore');h.click('streakRestoreConfirm');h.click('streakRestoreConfirm');assert.equal(h.calls.length,1);assert.equal(d.getElementById('streakRestoreConfirm').disabled,true);assert.match(d.getElementById('streakRecoveryQuota').textContent,/3 de 3/);
 release(receipt());await tick();await tick();assert.match(d.getElementById('streakMascot').src,/active/);assert.match(d.getElementById('streakRecoveryQuota').textContent,/2 de 3/);assert.equal(d.querySelector('.streak-restore-dialog').open,false);assert.equal(d.activeElement.id,'streakThawContinue');assert.match(d.querySelector('.is-restored').getAttribute('aria-label'),/sem metas confirmadas/);assert.equal(d.querySelector('.is-restored .streak-day__state').textContent,'R');
 }finally{h.close();}
});
test('failed response does not decrement; refresh and retry reuse the same operation identifier',async()=>{
 const h=await widget({restore:async()=>{throw Error('offline');}});try{h.click('streakRestore');h.click('streakRestoreConfirm');await tick();const d=h.w.document;assert.match(d.getElementById('streakRestoreStatus').textContent,/não foi confirmada/);assert.match(d.getElementById('streakRecoveryQuota').textContent,/3 de 3/);assert.match(d.getElementById('streakMascot').src,/frozen/);h.click('streakRestoreCancel');assert.equal(d.getElementById('streakRestore').disabled,true);h.click('streakRefresh');await tick();h.click('streakRestore');h.click('streakRestoreConfirm');await tick();assert.equal(h.calls.length,2);assert.equal(h.calls[0].operation,h.calls[1].operation);}finally{h.close();}
});
test('stale confirmation closes on refresh; account switch discards an in-flight receipt',async()=>{
 let release;const gate=new Promise(r=>release=r);const h=await widget({restore:()=>gate});try{const d=h.w.document;h.click('streakRestore');h.w.dispatchEvent(new h.w.CustomEvent('health365:streak-updated'));await tick();assert.equal(d.querySelector('.streak-restore-dialog').open,false);assert.equal(h.calls.length,0);h.click('streakRestore');h.click('streakRestoreConfirm');h.changeOwner(null);release(receipt());await tick();assert.equal(d.getElementById('streakRecovery').hidden,true);assert.equal(d.getElementById('streakCount').textContent,'—');assert.equal(d.querySelector('.streak-restore-dialog').open,false);}finally{h.close();}
});
test('old server and exhausted quota expose no restoration action',async()=>{
 for(const data of [{ruleVersion:2,currentStreak:0,longestStreak:7,progress:{}},{...value(),recovery:{...value().recovery,used:3,remaining:0}}]){
  const h=await widget({data});try{assert.equal(h.w.document.getElementById('streakRestore').hidden,true);assert.equal(h.calls.length,0);}finally{h.close();}
 }
});
test('bounded timeout does not show a late receipt or automatically repeat the restoration',async()=>{
 let release;const h=await widget({restore:()=>new Promise(r=>release=r)});try{
  const timer=h.w.setTimeout.bind(h.w);h.w.setTimeout=(fn,ms)=>timer(fn,ms===12000?5:ms);
  h.click('streakRestore');h.click('streakRestoreConfirm');await tick();assert.match(h.w.document.getElementById('streakRestoreStatus').textContent,/não foi confirmada/);
  release(receipt());await tick();assert.match(h.w.document.getElementById('streakMascot').src,/frozen/);assert.match(h.w.document.getElementById('streakRecoveryQuota').textContent,/3 de 3/);assert.equal(h.calls.length,1);
 }finally{h.close();}
});

test('confirmed restoration cracks ice, jumps out, runs in place then emits flames, with all limbs',async()=>{
 assert.doesNotMatch(read('assets/css/streak-thaw.css'),/\binfinite\b/,'motion has a CSS limit even if the event loop delays its final timer');
 let release;const h=await widget({restore:()=>new Promise(r=>release=r)});try{const d=h.w.document;
 h.click('streakRestore');h.click('streakRestoreConfirm');assert.equal(d.querySelector('.streak-thaw[open]'),null);
 release(receipt());await tick();const animation=d.querySelector('.streak-thaw');assert.ok(animation.open);assert.equal(animation.dataset.phase,'cracking');
 assert.equal(animation.querySelectorAll('.thaw-leg').length,2);assert.equal(animation.querySelectorAll('.thaw-arm').length,2);assert.equal(animation.querySelectorAll('.thaw-glove').length,2);assert.equal(animation.querySelectorAll('.thaw-shoe').length,2);
 assert.equal(animation.querySelector('.thaw-arm--back').parentElement.getAttribute('transform'),'translate(326 178) scale(-1 1)','right arm uses a mirrored local coordinate system so its bend and glove face inward');
 for(const [delay,phase] of [[950,'jumping'],[1750,'running'],[2650,'igniting'],[4850,'restored']]){h.advance(delay);assert.equal(animation.dataset.phase,phase);}
 assert.equal(h.calls.length,1);assert.equal(h.motionTimers.filter(j=>j.active).length,0);h.click('streakThawContinue');assert.equal(animation.open,false);assert.equal(d.activeElement.id,'streakClose');
 }finally{h.close();}
});
test('failed or replayed restoration never starts thaw; reduced motion shows only a static confirmation',async()=>{
 for(const options of [{restore:async()=>{throw Error('offline');}},{restore:async()=>({...receipt(),replayed:true})},{reduced:true},{osReduced:true},{bodyAvailable:false}]){
 const h=await widget(options);try{h.click('streakRestore');h.click('streakRestoreConfirm');await tick();const dialog=h.w.document.querySelector('.streak-thaw');
 if(options.reduced||options.osReduced||options.bodyAvailable===false){assert.ok(dialog.open);assert.equal(dialog.dataset.phase,'reduced');}else assert.ok(!dialog?.open);
 assert.equal(h.motionTimers.length,0);
 }finally{h.close();}}
});
test('logout, hiding the document, closing or enabling reduced motion cancels pending animation phases',async()=>{
 for(const mode of ['logout','hidden','close','reduced','asset-error']){const h=await widget();try{h.click('streakRestore');h.click('streakRestoreConfirm');await tick();const d=h.w.document,dialog=d.querySelector('.streak-thaw');assert.ok(dialog.open);
 if(mode==='logout')h.changeOwner(null);
 if(mode==='hidden'){Object.defineProperty(d,'visibilityState',{value:'hidden',configurable:true});d.dispatchEvent(new h.w.Event('visibilitychange'));}
 if(mode==='close')h.click('streakThawContinue');
 if(mode==='reduced'){d.documentElement.dataset.reduceMotion='true';h.w.dispatchEvent(new h.w.Event('health365:appearance'));assert.equal(dialog.dataset.phase,'reduced');}
 else if(mode==='asset-error'){dialog.querySelector('.thaw-body').dispatchEvent(new h.w.Event('error'));assert.equal(dialog.dataset.phase,'reduced');}
 else assert.equal(dialog.open,false);
 assert.equal(h.motionTimers.filter(j=>j.active).length,0);assert.equal(h.calls.length,1);
 }finally{h.close();}}
});
