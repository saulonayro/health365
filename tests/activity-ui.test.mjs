import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { read } from './harness.mjs';
const flush=async()=>{for(let i=0;i<12;i++)await new Promise(resolve=>setImmediate(resolve));};
async function setup({native=false,denied=false,pointsFail=false,finishFail=false,cancelFail=false,ownerChanged=false}={}) {
  const dom=new JSDOM(read('pages/atividade.html'),{url:'https://localhost/pages/atividade.html',runScripts:'outside-only'}),w=dom.window;
  w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({}, {get:(_,key)=>key==='measureText'?()=>({width:10}):()=>{}});
  let gps,pointAttempts=0,finishAttempts=0,nativePoints=[],nativeState='active',nativeStart=0,nativeActive=0;const calls=[],mapCalls=[],activity={id:'activity-a',user_id:'a',status:'em_andamento'},events=[];
  w.Health365ActivityMap={create:()=>({setPosition:value=>mapCalls.push(value),setTrack:()=>{},setElevation:()=>{},fitTrack:()=>{},destroy:()=>{}})};
  w.notifications=Object.fromEntries(['success','error','warning','info'].map(type=>[type,()=>{}]));w.streakSync=async()=>({});
  w.Health365Auth={requireUser:async()=>({id:'a'}),currentUser:async()=>({id:ownerChanged?'b':'a'}),profile:async()=>({perfil_completo:true,timezone:'UTC'}),signOut:async()=>{}};
  w.supabaseClient={auth:{onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
    from(table){let insert=false,payload;const query={};for(const method of ['select','eq','order','limit','single','abortSignal'])query[method]=(...args)=>{calls.push({table,method,args});return query;};
      query.insert=p=>{insert=true;payload=p;calls.push({table,method:'insert',payload:p});return query;};
      query.upsert=p=>{payload=p;calls.push({table,method:'upsert',payload:p});return query;};
      query.then=(yes,no)=>Promise.resolve().then(()=>{
        if(table==='atividades')return {data:insert?{...activity,...payload}:[],error:null};
        if(table==='atividade_pontos')return {data:null,error:pointsFail&&++pointAttempts===1?new Error('rede'):null};
        return {data:null,error:null};
      }).then(yes,no);return query;},
    rpc:async(name,payload)=>{calls.push({rpc:name,payload});if(name==='cancel_activity')return cancelFail?{data:null,error:new Error('resposta perdida')}:{data:{activityId:payload.p_atividade_id,cancelled:true,alreadyCancelled:false},error:null};if(finishFail&&name==='finish_activity_active'&&++finishAttempts===1)return {data:null,error:new Error('resposta perdida')};
      return {data:{activityId:'activity-a',alreadyCompleted:finishAttempts>1,exerciseMinutesAdded:0,creditedDate:payload.p_data},error:null};}
  };
  w.eval(read('assets/js/core/auth-fields.js'));w.eval(read('assets/js/core/data-utils.js'));w.eval(read('assets/js/features/activity-core.js'));
  if(native){w.Capacitor={isNativePlatform:()=>true};w.Health365ActivityTracking={
    prepare:async()=>({location:denied?'denied':'granted',notifications:denied?'denied':'granted'}),
    start:async args=>{calls.push({gps:'foreground-service',args});nativeStart=args.startedAt;nativeActive=0;nativeState='active';return {started:true};},
    active:async()=>({found:false}),
    pending:async args=>({owner:args.owner,activityId:args.activityId,state:nativeState,activeMilliseconds:nativeActive,points:nativePoints,pendingPoints:nativePoints}),
    acknowledge:async()=>({acknowledged:true}),
    getState:async args=>({owner:args.owner,activityId:args.activityId,state:nativeState,activeMilliseconds:nativeActive,endedAt:Date.now()}),
    pause:async()=>{calls.push({service:'pause'});nativeState='paused';return {accepted:true};},resume:async()=>{calls.push({service:'resume'});nativeState='active';return {accepted:true};},
    end:async()=>{nativeState='ended';nativeActive=Math.max(0,Date.now()-nativeStart);return {accepted:true};},
    cancel:async()=>{calls.push({service:'cancel'});return {cancelled:true};},complete:async()=>({completed:true})
  };
    w.Health365Location={watch:async(onPosition)=>{calls.push({gps:'live-map-preview'});onPosition({coords:{latitude:-23.55,longitude:-46.63,accuracy:72}});return async()=>calls.push({gps:'live-map-preview-stop'});}};
  } else Object.defineProperty(w.navigator,'geolocation',{value:{watchPosition:fn=>{gps=fn;calls.push({gps:'web'});return 1;},clearWatch:()=>calls.push({clear:'web'})},configurable:true});
  w.Health365ExerciseSync={announceExerciseConfirmed:(owner,date)=>events.push({owner,date})};
  w.eval(read('assets/js/pages/atividade.js'));w.document.dispatchEvent(new w.Event('DOMContentLoaded'));await flush();
  const click=async id=>{w.document.getElementById(id).click();await flush();};
  return {w,calls,events,mapCalls,click,position:p=>{if(native)nativePoints.push({time:p.timestamp,timestamp:new Date(p.timestamp).toISOString(),latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy,altitude:p.coords.altitude,speed:p.coords.speed,segmentStart:false});else gps(p);},close:()=>{w.dispatchEvent(new w.Event('pagehide'));w.close();}};
}
test('no Android, o fix ao vivo centraliza o mapa sem ser gravado como rota imprecisa',async()=>{
  const h=await setup({native:true});try{await h.click('startActivity');
    assert.equal(h.calls.some(c=>c.gps==='live-map-preview'),true);
    assert.ok(h.mapCalls.some(p=>p.latitude===-23.55&&p.longitude===-46.63));
    assert.equal(h.calls.some(c=>c.method==='upsert'),false);
  }finally{h.close();}
});
test('APK inicia GPS nativo por ação explícita e conclui pela RPC, sem calcular BPM/calorias',async()=>{
  const h=await setup({native:true});try {assert.equal(h.calls.some(c=>c.gps),false);await h.click('startActivity');
    assert.equal(h.calls.some(c=>c.gps==='foreground-service'),true);assert.equal(h.calls.some(c=>c.gps==='web'),false);
    h.position({timestamp:Date.now(),coords:{latitude:0,longitude:0,accuracy:4,altitude:null,speed:null}});
    await h.click('stopActivity');assert.equal(h.calls.filter(c=>c.rpc==='finish_activity_active').length,1);
    assert.equal(h.calls.some(c=>c.table==='metricas_diarias'),false);assert.equal(h.events.length,1);
    assert.equal(h.w.document.getElementById('startActivity').disabled,false);
  }finally{h.close();}
});
test('permissão negada e conta alterada impedem criar atividade',async()=>{
  for(const options of [{native:true,denied:true},{ownerChanged:true}]){const h=await setup(options);try{await h.click('startActivity');assert.equal(h.calls.some(c=>c.method==='insert'),false);assert.equal(h.w.document.getElementById('startActivity').disabled,false);}finally{h.close();}}
});
test('falha de pontos conserva o lote e conclusão repetida usa o mesmo fim e ID',async()=>{
  const h=await setup({pointsFail:true,finishFail:true});try {await h.click('startActivity');h.position({timestamp:Date.now(),coords:{latitude:0,longitude:0,accuracy:4,altitude:null,speed:null}});
    await h.click('stopActivity');await h.click('stopActivity');await h.click('stopActivity');
    const requests=h.calls.filter(c=>c.rpc==='finish_activity_active');assert.equal(requests.length,2);assert.deepEqual(requests[0].payload,requests[1].payload);
    assert.equal(h.calls.filter(c=>c.method==='upsert').length,2);assert.equal(h.events.length,1);
  }finally{h.close();}
});
test('página informa rastreamento nativo/browser e limites, sem oferecer BPM ou kcal nativas',async()=>{
  const h=await setup();try {assert.match(h.w.document.querySelector('.activity-help').textContent,/Force-stop/i);
    assert.equal(h.w.document.querySelector('[data-native-bpm]'),null);assert.equal(h.w.document.querySelector('[data-native-calories]'),null);
  }finally{h.close();}
});
test('pausa Android altera estado visível sem encerrar o serviço de localização',async()=>{
  const h=await setup({native:true});try{await h.click('startActivity');await h.click('pauseActivity');
    assert.equal(h.calls.some(c=>c.service==='pause'),true);assert.equal(h.w.document.getElementById('pauseActivity').textContent,'Retomar');
    await h.click('pauseActivity');assert.equal(h.calls.some(c=>c.service==='resume'),true);
  }finally{h.close();}
});
test('descarte só apaga a cópia nativa após recibo do servidor',async()=>{
  const h=await setup({native:true,cancelFail:true});try{await h.click('startActivity');await h.click('cancelActivity');
    assert.equal(h.w.document.getElementById('cancelActivityConfirm').hidden,false);
    await h.click('confirmCancelActivity');assert.equal(h.calls.some(c=>c.rpc==='cancel_activity'),true);
    assert.equal(h.calls.some(c=>c.service==='cancel'),false);assert.equal(h.w.document.getElementById('startActivity').disabled,true);
  }finally{h.close();}
});
