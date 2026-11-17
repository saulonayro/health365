import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';
import {validWatchReceipt} from '../src/watch/sync.js';
import {formatWatchSession,formatWatchHeartRate} from '../src/watch/presentation.js';
const owner='10000000-0000-4000-8000-000000000001',device='20000000-0000-4000-8000-000000000002',id='30000000-0000-4000-8000-000000000003';
const tick=()=>new Promise(r=>setImmediate(r));
const row=()=>({id,dispositivo_id:device,user_id:owner,data:'2026-10-15',estado:'review',payload:{sessionId:id,owner,channel:device,type:'caminhada',startedAt:Date.UTC(2026,9,15,12),activeSeconds:600,distanceMeters:800,steps:1000,energyKcal:45,energyKind:'total',heartRate:{min:80,max:110,mean:95,count:20},simulated:false,interrupted:false}});
function setup(options={}){
  const dom=new JSDOM(read('pages/relogio.html'),{url:'https://example.invalid/pages/relogio.html?pagina=1.9',runScripts:'outside-only'}),w=dom.window,d=w.document,calls=[];
  let current=owner,callback,daily=25,rows=options.rows??[row()],error=options.error;
  let nativeBinding=options.accepted||options.pending?{owner,accepted:!!options.accepted,channel:device,name:'Watch',simulated:!!options.simulated}:{owner,accepted:false};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.Health365Auth={currentUser:async()=>({id:current}),requireProfile:async()=>({user:{id:owner},profile:{timezone:'America/Sao_Paulo'}})};
  w.Health365ExerciseSync={announceExerciseConfirmed:(...args)=>calls.push(['event',...args])};
  w.Health365Watch={supported:!!options.native,validReceipt:validWatchReceipt,native:{status:async()=>nativeBinding,devices:async()=>({nodes:[{id:'node',name:'Relógio de teste'}]}),connect:async v=>{calls.push(['connect',v]);nativeBinding={owner,channel:device,name:'Watch',accepted:false};},disconnect:async()=>{if(options.disconnectError)throw new Error('Recepção não foi interrompida; tente novamente.');calls.push(['disconnect']);nativeBinding={owner,accepted:false};}},sync:async()=>[],rpc:async(name,payload)=>{calls.push([name,payload]);rows=rows.map(r=>({...r,estado:payload.p_action==='add'?'credited':'included'}));return{sessionId:id,state:payload.p_action==='add'?'credited':'included',creditedDate:'2026-10-15',exerciseMinutesTotal:payload.p_action==='add'?daily+10:daily};}};
  w.supabaseClient={auth:{onAuthStateChange:fn=>callback=fn},from(table){const q={select(){return q;},eq(){return q;},order(){return q;},range(a,b){calls.push(['range',a,b]);return q;},maybeSingle(){return q;},abortSignal(){return q;},then(yes,no){return Promise.resolve(table==='relogios_sessoes'?{data:error?null:rows,count:rows.length,error}:{data:{atividade_fisica_minutos:daily},error:null}).then(yes,no);}};return q;}};
  w.Health365Watch.formatSession=formatWatchSession;
  w.Health365Watch.formatHeartRate=formatWatchHeartRate;
  w.eval(read('assets/js/core/auth-fields.js'));w.eval(read('assets/js/pages/relogio.js'));
  return{w,d,calls,async ready(){for(let i=0;i<8;i++)await tick();},logout(){current=device;callback('SIGNED_IN',{user:{id:current}});},total(value){daily=value;},failure(value){error=value;},close(){w.close();}};
}
test('sinalizador canônico de exercício é carregado como módulo, não script clássico',()=>{
  const dom=new JSDOM(read('pages/relogio.html'));try{const script=dom.window.document.querySelector('script[src$="exercise-sync.js"]');assert.equal(script?.type,'module');}finally{dom.window.close();}
});
test('conexão já autorizada prioriza sincronizar e conserva gestão sem formulário aberto',async()=>{
  const h=setup({native:true,accepted:true,simulated:true});try{await h.ready();
    assert.equal(h.d.getElementById('watch-setup').hidden,true);
    assert.equal(h.d.getElementById('watch-sync').hidden,false);
    assert.equal(h.d.getElementById('watch-manage').hidden,false);
    assert.equal(h.d.getElementById('watch-manage').open,false);
    assert.match(h.d.getElementById('watch-connection-state').textContent,/Simulação/);
    assert.equal(h.d.getElementById('watch-consent').checked,false);
    assert.equal(h.calls.some(c=>c[0]==='connect'),false);
  }finally{h.close();}
});
test('pedido enviado troca formulário por instrução explícita para autorizar no relógio',async()=>{
  const h=setup({native:true});try{await h.ready();
    assert.equal(h.d.getElementById('watch-form').hidden,true);
    h.d.getElementById('watch-discover').click();await h.ready();
    assert.equal(h.d.getElementById('watch-form').hidden,false);
    h.d.getElementById('watch-device').value='node';h.d.getElementById('watch-consent').checked=true;
    h.d.getElementById('watch-form').dispatchEvent(new h.w.Event('submit',{cancelable:true}));await h.ready();
    assert.equal(h.d.getElementById('watch-setup').hidden,true);
    assert.equal(h.d.getElementById('watch-next-step').hidden,false);
    assert.match(h.d.getElementById('watch-next-step').textContent,/Autorizar telefone/);
    assert.equal(h.d.activeElement.id,'watch-next-step');
    assert.equal(h.d.getElementById('watch-consent').checked,false);
  }finally{h.close();}
});
test('site é consulta: controles nativos não poluem a tela nem prometem conexão',async()=>{
  const h=setup();try{await h.ready();
    for(const element of ['watch-setup','watch-sync','watch-manage','watch-next-step'])assert.equal(h.d.getElementById(element).hidden,true);
    assert.match(h.d.getElementById('watch-connection-state').textContent,/Consulta/);
    assert.equal(h.d.querySelector('.watch-record .watch-extra-metrics').open,false);
    assert.match(h.d.querySelector('.watch-record .watch-heart').textContent,/Média das amostras95 bpm/);
  }finally{h.close();}
});

test('BPM visível tem mínimo, máximo, quantidade e origem; atualizar não grava nem duplica',async()=>{
  const h=setup();try{await h.ready();
    const heart=h.d.querySelector('.watch-heart');
    assert.match(heart.textContent,/Média das amostras95 bpm/);
    assert.match(heart.textContent,/Mínimo80 bpm/);assert.match(heart.textContent,/Máximo110 bpm/);
    assert.match(heart.textContent,/20 amostras/);assert.match(heart.textContent,/Amostras do relógio/);
    assert.equal(heart.closest('details'),null);
    h.d.getElementById('watch-reload').click();await h.ready();
    assert.equal(h.d.querySelectorAll('.watch-heart').length,1);
    assert.equal(h.calls.some(c=>c[0]==='resolve_watch_session'||c[0]==='ingest_watch_session'),false);
    h.logout();assert.equal(h.d.querySelectorAll('.watch-heart').length,0);
  }finally{h.close();}
});

test('BPM ausente não vira zero e leitura incoerente não vira resumo confirmado',async()=>{
  for(const heartRate of [null,{min:120,max:80,mean:100,count:3}]){
    const h=setup({rows:[{...row(),payload:{...row().payload,heartRate}}]});try{await h.ready();
      if(heartRate===null){const heart=h.d.querySelector('.watch-heart');assert.match(heart.textContent,/Indisponível/);assert.doesNotMatch(heart.textContent,/0 bpm/);}
      else{assert.equal(h.d.querySelectorAll('.watch-heart').length,0);assert.match(h.d.getElementById('watch-history-status').textContent,/validar as leituras de BPM/);}
    }finally{h.close();}
  }
});
test('trocar relógio só abre editor; cancelar conserva vínculo e não aceita autorização',async()=>{
  const h=setup({native:true,accepted:true});try{await h.ready();
    h.d.getElementById('watch-change').click();await h.ready();
    assert.equal(h.d.getElementById('watch-form').hidden,false);
    assert.equal(h.d.getElementById('watch-consent').checked,false);
    h.d.getElementById('watch-consent').checked=true;
    h.d.getElementById('watch-cancel-setup').click();await h.ready();
    assert.equal(h.d.getElementById('watch-setup').hidden,true);
    assert.equal(h.d.getElementById('watch-consent').checked,false);
    assert.equal(h.d.activeElement.id,'watch-sync');
    assert.equal(h.d.getElementById('watch-status').textContent,'Troca cancelada.');
    assert.equal(h.calls.some(c=>c[0]==='connect'||c[0]==='disconnect'),false);
  }finally{h.close();}
});
test('sessão já salva usa duração digital e pace estimado sem regravar payload',async()=>{
  const saved={...row(),payload:{...row().payload,activeSeconds:48,distanceMeters:108.3}};
  const before=JSON.stringify(saved);const h=setup({rows:[saved]});try{await h.ready();
    const card=h.d.querySelector('.watch-record');assert.match(card.textContent,/Tempo ativo \(h:min:s\)00:00:48/);
    assert.match(card.textContent,/Pace médio estimado7:23 min\/km/);
    assert.equal(JSON.stringify(saved),before);assert.equal(h.calls.some(c=>c[0]==='ingest_watch_session'),false);
  }finally{h.close();}
});
test('site permite consultar sem prometer conexão nativa; origem e unidades permanecem separadas',async()=>{
  const h=setup({rows:[{...row(),estado:'simulation',payload:{...row().payload,simulated:true,heartRate:null,energyKcal:null,energyKind:null}}]});try{await h.ready();assert.equal(h.d.getElementById('watch-discover').disabled,true);assert.match(h.d.getElementById('watch-platform').textContent,/exige o APK/);assert.match(h.d.getElementById('watch-records').textContent,/Simulação · fora das metas reais/);assert.match(h.d.getElementById('watch-records').textContent,/Indisponível/);assert.deepEqual(h.calls.filter(c=>c[0]==='range')[0],['range',0,19]);assert.equal(h.calls.some(c=>c[0]==='connect'),false);}finally{h.close();}
});
test('conexão exige dispositivo e autorização explícita sem consentimento automático',async()=>{
  const h=setup({native:true});try{await h.ready();h.d.getElementById('watch-discover').click();await h.ready();const form=h.d.getElementById('watch-form');h.d.getElementById('watch-device').value='node';form.dispatchEvent(new h.w.Event('submit',{cancelable:true}));await h.ready();assert.equal(h.d.activeElement.id,'watch-consent');assert.equal(h.calls.some(c=>c[0]==='connect'),false);h.d.getElementById('watch-consent').checked=true;form.dispatchEvent(new h.w.Event('submit',{cancelable:true}));form.dispatchEvent(new h.w.Event('submit',{cancelable:true}));await h.ready();assert.equal(h.calls.filter(c=>c[0]==='connect').length,1);assert.equal(h.d.getElementById('watch-consent').checked,false);}finally{h.close();}
});
test('somar minutos exige prévia, detecta mudança de total e só anuncia após recibo',async()=>{
  const h=setup();try{await h.ready();const add=[...h.d.querySelectorAll('#watch-records button')].at(-1);add.click();await h.ready();assert.match(add.textContent,/Confirmar soma de 10/);assert.equal(h.calls.some(c=>c[0]==='resolve_watch_session'),false);h.total(30);add.click();await h.ready();assert.match(h.d.getElementById('watch-records').textContent,/resultará em 40/);assert.equal(h.calls.some(c=>c[0]==='resolve_watch_session'),false);add.click();add.click();await h.ready();assert.equal(h.calls.filter(c=>c[0]==='resolve_watch_session').length,1);assert.deepEqual(h.calls.find(c=>c[0]==='event'),['event',owner,'2026-10-15']);}finally{h.close();}
});
test('já incluído não solicita incremento; troca de conta apaga a lista privada e bloqueia ações',async()=>{
  const h=setup();try{await h.ready();h.d.querySelector('#watch-records button').click();await h.ready();assert.equal(h.calls.find(c=>c[0]==='resolve_watch_session')[1].p_action,'included');assert.equal(h.calls.some(c=>c[0]==='event'),false);h.logout();assert.equal(h.d.getElementById('watch-records').children.length,0);assert.equal(h.d.getElementById('watch-reload').disabled,true);}finally{h.close();}
});
test('falha de backend não vira vazio confirmado; nova consulta pode recuperar',async()=>{
  const h=setup({error:{code:'42P01'}});try{await h.ready();assert.match(h.d.getElementById('watch-history-status').textContent,/precisa ser instalada/);assert.doesNotMatch(h.d.getElementById('watch-history-status').textContent,/Nenhuma sessão/);h.failure(null);h.d.getElementById('watch-reload').click();await h.ready();assert.equal(h.d.querySelectorAll('.watch-record').length,1);}finally{h.close();}
});
test('erro de revogação permanece no diálogo aberto com possibilidade de tentar ou cancelar',async()=>{
  const h=setup({native:true,accepted:true,disconnectError:true});try{await h.ready();h.d.getElementById('watch-disconnect').click();const dialog=h.d.getElementById('watch-disconnect-dialog');const event=new h.w.Event('submit',{cancelable:true});Object.defineProperty(event,'submitter',{value:dialog.querySelector('[value=disconnect]')});dialog.querySelector('form').dispatchEvent(event);await h.ready();assert.equal(dialog.open,true);assert.match(h.d.getElementById('watch-disconnect-status').textContent,/tente novamente/);assert.equal(dialog.querySelector('[value=cancel]').disabled,false);}finally{h.close();}
});
