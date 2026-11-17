import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWatchSession, createWatchSync,validWatchReceipt} from '../src/watch/sync.js';
const owner='10000000-0000-4000-8000-000000000001', device='20000000-0000-4000-8000-000000000002';
export const sample=()=>({version:1,sessionId:'30000000-0000-4000-8000-000000000003',channel:device,owner,type:'caminhada',startedAt:1800000000000,endedAt:1800000600000,activeSeconds:600,distanceMeters:750,steps:1000,energyKcal:45,energyKind:'total',heartRate:{min:70,max:120,mean:95,count:10},simulated:true,interrupted:false});
const now=1800000600000;
test('relógio v1 preserva indisponível, zero, origem e BPM sem inferir gasto pelo GPS',()=>{
  const p=parseWatchSession(sample(),now);assert.equal(p.activeSeconds,600);assert.equal(p.simulated,true);
  assert.equal(parseWatchSession({...sample(),energyKcal:0},now).energyKcal,0);
  assert.equal(parseWatchSession({...sample(),heartRate:null,energyKcal:null,energyKind:null},now).heartRate,null);
  for(const change of [{energyKind:'ingested'},{energyKcal:NaN},{steps:'1000'},{heartRate:{min:100,max:80,mean:90,count:1}},{activeSeconds:601},{owner:'other'},{bpm:90},{version:2},{simulated:'false'}])assert.throws(()=>parseWatchSession({...sample(),...change},now));
});
test('sincronização serializa duplo clique, confirma dono e só confirma recebimento local após recibo do servidor',async()=>{
  const calls=[],acks=[];let release;const gate=new Promise(r=>release=r);
  const sync=createWatchSync({currentUser:async()=>({id:owner}),native:{status:async()=>({owner,channel:device,nodeId:'watch-node',name:'Relógio de teste',simulated:true,accepted:true}),pending:async()=>({sessions:[sample()]}),confirmed:async r=>acks.push(r)},rpc:async(name,payload)=>{calls.push({name,payload});if(name==='ingest_watch_session'){await gate;return{sessionId:sample().sessionId,state:'simulation',creditedDate:'2027-01-15',exerciseMinutesTotal:0};}return{deviceId:device};},now:()=>now});
  const first=sync.run(owner),second=sync.run(owner);release();await Promise.all([first,second]);
  assert.equal(calls.filter(x=>x.name==='ingest_watch_session').length,1);assert.equal(acks.length,1);
});
test('falha de rede preserva o mesmo registro pendente para nova tentativa; não confirma nem inventa sucesso',async()=>{
  const acks=[],ids=[];const sync=createWatchSync({currentUser:async()=>({id:owner}),native:{status:async()=>({owner,channel:device,nodeId:'node',name:'Watch',accepted:true,simulated:true}),pending:async()=>({sessions:[sample()]}),confirmed:async r=>acks.push(r)},rpc:async name=>{if(name==='register_watch_device')return{};ids.push(sample().sessionId);throw new Error('offline');},now:()=>now});
  await assert.rejects(sync.run(owner));await assert.rejects(sync.run(owner));assert.deepEqual(ids,[sample().sessionId,sample().sessionId]);assert.equal(acks.length,0);
});
test('conta diferente, origem simulada rebaixada e recibo inválido impedem confirmação local',async()=>{
  for(const mode of ['owner','simulation','receipt']){
    let writes=0,acks=0;const sync=createWatchSync({currentUser:async()=>({id:owner}),native:{status:async()=>({owner:mode==='owner'?device:owner,channel:device,nodeId:'node',name:'Watch',accepted:true,simulated:true}),pending:async()=>({sessions:[{...sample(),simulated:mode!=='simulation'}]}),confirmed:async()=>acks++},rpc:async name=>{if(name==='register_watch_device')return{};writes++;return{sessionId:'other',state:'credited'};},now:()=>now});
    if(mode==='owner')assert.deepEqual(await sync.run(owner),[]);else await assert.rejects(sync.run(owner));assert.equal(acks,0);if(mode!=='receipt')assert.equal(writes,0);
  }
});

test('troca de conta durante o recibo impede confirmação e atualização visual de outra conta',async()=>{
  let current=owner,acks=0,events=0;
  const sync=createWatchSync({currentUser:async()=>({id:current}),native:{status:async()=>({owner,channel:device,nodeId:'node',name:'Watch',accepted:true,simulated:true}),pending:async()=>({sessions:[sample()]}),confirmed:async()=>acks++},rpc:async name=>{if(name==='register_watch_device')return{};current=device;return{sessionId:sample().sessionId,state:'simulation',creditedDate:'2027-01-15',exerciseMinutesTotal:0};},onReceipt:()=>events++,now:()=>now});
  await assert.rejects(sync.run(owner),/conta mudou/);assert.equal(acks,0);assert.equal(events,0);
});

test('revogação entre a leitura e o envio interrompe a importação',async()=>{
  let accepted=true,writes=0;
  const sync=createWatchSync({currentUser:async()=>({id:owner}),native:{status:async()=>({owner,channel:device,nodeId:'node',name:'Watch',accepted,simulated:true}),pending:async()=>{accepted=false;return{sessions:[sample()]};}},rpc:async name=>{if(name==='ingest_watch_session')writes++;},now:()=>now});
  await assert.rejects(sync.run(owner),/conexão/);assert.equal(writes,0);
});

test('recibos exigem data civil real, total válido e simulação sem crédito',()=>{
  const receipt={sessionId:sample().sessionId,state:'simulation',creditedDate:'2027-02-28',exerciseMinutesTotal:0};
  assert.equal(validWatchReceipt(receipt,sample().sessionId,true),true);
  for(const change of [{creditedDate:'2027-02-30'},{exerciseMinutesTotal:null},{exerciseMinutesTotal:1441},{state:'credited'}])assert.equal(validWatchReceipt({...receipt,...change},sample().sessionId,true),false);
  assert.equal(validWatchReceipt(null,sample().sessionId),false);
});
