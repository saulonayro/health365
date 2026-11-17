import test from 'node:test';
import assert from 'node:assert/strict';
import {formatWatchSession,formatWatchHeartRate} from '../src/watch/presentation.js';

test('BPM exibe resumo de amostras válido, sem inferir diagnóstico nem preencher ausência',()=>{
  const h=formatWatchHeartRate({min:80,max:140,mean:110.25,count:20});
  assert.equal(h.available,true);assert.equal(h.mean,'110,3 bpm');
  assert.equal(h.min,'80 bpm');assert.equal(h.max,'140 bpm');assert.equal(h.count,'20 amostras');
  for(const value of [null,undefined,{}, {min:80,max:140,mean:0,count:20},{min:140,max:80,mean:110,count:20},{min:80,max:140,mean:110,count:0},{min:80,max:140,mean:'110',count:20}]) {
    assert.equal(formatWatchHeartRate(value).available,false);
    assert.equal(formatWatchHeartRate(value).mean,'Indisponível');
  }
});

test('watch records show whole hours/minutes/seconds, not decimal minutes',()=>{
  assert.equal(formatWatchSession({activeSeconds:48,distanceMeters:108.3}).duration,'00:00:48');
  assert.equal(formatWatchSession({activeSeconds:3661,distanceMeters:1000}).duration,'01:01:01');
  assert.equal(formatWatchSession({activeSeconds:0,distanceMeters:1000}).duration,'00:00:00');
});
test('average watch pace is derived from active seconds and meters',()=>{
  assert.equal(formatWatchSession({activeSeconds:600,distanceMeters:1000}).pace,'10:00 min/km');
  assert.equal(formatWatchSession({activeSeconds:48,distanceMeters:108.3}).pace,'7:23 min/km');
  assert.equal(formatWatchSession({activeSeconds:300,distanceMeters:50}).pace,'100:00 min/km');
});
test('missing, zero, short or invalid measurements do not invent pace or time',()=>{
  for(const meters of [null,undefined,0,-1,49.9,NaN,Infinity,'100'])
    assert.equal(formatWatchSession({activeSeconds:60,distanceMeters:meters}).pace,'Indisponível');
  for(const seconds of [null,undefined,-1,NaN,Infinity,'60']) {
    const value=formatWatchSession({activeSeconds:seconds,distanceMeters:1000});
    assert.equal(value.duration,'Indisponível');assert.equal(value.pace,'Indisponível');
  }
  assert.equal(formatWatchSession({activeSeconds:0,distanceMeters:1000}).pace,'Indisponível');
});
