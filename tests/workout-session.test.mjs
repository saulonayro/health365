import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkoutSession } from '../assets/js/features/workout-session.js';
function setup() {
  const memory=new Map(), calls=[]; let stamp=Date.parse('2026-10-09T22:30:00Z'), owner='a', failed=false;
  const store={getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
  const create=()=>createWorkoutSession({store,owner:'a',now:()=>stamp,uuid:()=> '10000000-0000-4000-8000-000000000001',currentUser:async()=>({id:owner}),request:work=>work(new AbortController().signal),client:{rpc:(name,payload)=>({abortSignal:async()=>{
    calls.push({name,payload}); if(failed) return {error:{code:'network'}};
    return {data:{workoutId:payload.p_id,alreadyCompleted:false,creditedDate:'2026-10-09',exerciseMinutesAdded:Math.floor(payload.p_segundos/60),exerciseMinutesTotal:10+Math.floor(payload.p_segundos/60)}};
  }})}});
  return {create,calls,memory,advance:ms=>stamp+=ms,owner:value=>owner=value,fail:value=>failed=value};
}
test('cronômetro usa timestamps, exclui pausas e restaura após fechar/reabrir',async()=>{
  const h=setup(); let timer=h.create(); await timer.start(); h.advance(120000); await timer.pause(); h.advance(600000);
  assert.equal(timer.snapshot().seconds,120); timer=h.create(); await timer.resume(); h.advance(90000);
  const reply=await timer.finish(); assert.equal(reply.exerciseMinutesAdded,3); assert.equal(h.calls[0].payload.p_segundos,210); assert.equal(timer.snapshot().state,null); assert.equal(h.memory.size,0);
});
test('falha preserva payload congelado; retry não registra um novo tempo nem outra sessão',async()=>{
  const h=setup(),timer=h.create();await timer.start();h.advance(180000);h.fail(true);await assert.rejects(()=>timer.finish(),/não foi confirmada/);
  const frozen=h.calls[0].payload;h.advance(120000);h.fail(false);await timer.finish();assert.deepEqual(h.calls[1].payload,frozen);
});
test('bloqueia outra conta, duplicação local e armazenamento indisponível',async()=>{
  const h=setup(),timer=h.create();await timer.start();await assert.rejects(()=>timer.start(),/sessão atual/);h.owner('b');await assert.rejects(()=>timer.finish(),/sessão mudou/);assert.equal(h.calls.length,0);
  assert.throws(()=>createWorkoutSession({store:{getItem:()=>{throw new Error('bloqueado');}},owner:'a'}),/bloqueado/);
});
test('relógio retrocedido e excesso de 24 horas não enviam minutos',async()=>{
  const h=setup(),timer=h.create();await timer.start();h.advance(-1000);assert.throws(()=>timer.snapshot(),/relógio/);h.advance(86402000);await assert.rejects(()=>timer.finish(),/24 horas/);assert.equal(h.calls.length,0);
});
test('permite descartar sessão esquecida, mas preserva conclusão de resultado incerto',async()=>{
  const h=setup(),timer=h.create();await timer.start();h.advance(86401000);await timer.discard();assert.equal(timer.snapshot().state,null);assert.equal(h.calls.length,0);
  await timer.start();h.advance(60000);h.fail(true);await assert.rejects(()=>timer.finish());await assert.rejects(()=>timer.discard(),/pode já estar registrada/);assert.notEqual(timer.snapshot().state,null);
});
