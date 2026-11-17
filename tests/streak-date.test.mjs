import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {read} from './harness.mjs';

function setup() {
  const dom=new JSDOM('',{runScripts:'outside-only',url:'https://example.invalid'}),w=dom.window;
  const NativeDate=w.Date;
  w.Date=class extends NativeDate {constructor(...args){super(...(args.length?args:['2026-10-20T01:00:00Z']));}};
  w.eval(read('assets/js/core/data-utils.js'));
  const profile={timezone:'Asia/Tokyo'},calls=[],filters=[];let events=0;
  w.Health365Auth={currentUser:async()=>({id:'a'}),requireProfile:async()=>({user:{id:'a'},profile})};
  w.supabaseClient={rpc:async(name,payload)=>{calls.push({name,payload});return {data:{ruleVersion:2},error:null};},from:()=>{
    const q={select:()=>q,eq:()=>q,gte:(key,value)=>{filters.push(['from',value]);return q;},lte:(key,value)=>{filters.push(['to',value]);return q;},order:async()=>({data:[],error:null}),maybeSingle:async()=>({data:null,error:null})};return q;
  }};
  w.addEventListener('health365:streak-updated',()=>events++);
  w.eval(read('assets/js/features/streak.js'));
  return {dom,w,calls,filters,eventCount:()=>events};
}
test('sincronização usa o dia do perfil, inclusive quando está à frente do aparelho',async()=>{
  const h=setup();try {
    await h.w.streakSync();assert.equal(h.calls[0].payload.p_date,'2026-10-20');assert.equal(h.eventCount(),1);
    await h.w.streakSync('2026-10-20',{notify:false});assert.equal(h.calls.length,2);assert.equal(h.eventCount(),1);
    await assert.rejects(()=>h.w.streakSync('2026-10-21'),/futura/);assert.equal(h.calls.length,2);
  }finally{h.dom.window.close();}
});
test('calendário consulta sete dias terminando no dia civil do perfil',async()=>{
  const h=setup();try {await h.w.streakLoad();assert.deepEqual(h.filters,[['from','2026-10-14'],['to','2026-10-20']]);}finally{h.dom.window.close();}
});
