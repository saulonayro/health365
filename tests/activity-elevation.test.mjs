import test from 'node:test';
import assert from 'node:assert/strict';
import * as metrics from '../src/activity/metrics.js';

const start=Date.parse('2026-10-14T12:00:00Z');
const position=(index,altitude,segmentStart=false)=>({latitude:0,longitude:index*.00008993216059,
  altitude,accuracy:4,time:start+index*10000,timestamp:new Date(start+index*10000).toISOString(),segmentStart});
function summarize(points) {
  assert.equal(typeof metrics.createElevationSummary,'function');
  return metrics.createElevationSummary(points);
}

test('altitude GPS filtrada estima subida e inclinação numa rampa conhecida',()=>{
  const points=Array.from({length:11},(_,i)=>position(i,100+i*.5));
  const result=summarize(points);
  assert.equal(result.available,true);
  assert.equal(result.gainMeters,3);
  assert.equal(result.lossMeters,0);
  assert.equal(result.segments.at(-1).gradePercent,5);
});

test('terreno plano e um salto isolado de altitude não inventam subida',()=>{
  const points=Array.from({length:11},(_,i)=>position(i,i===5?118:100));
  const result=summarize(points);
  assert.equal(result.available,true);
  assert.equal(result.gainMeters,0);
  assert.equal(result.lossMeters,0);
  assert.ok(result.segments.every(segment=>segment.gradePercent===0));
});

test('lacuna do GPS divide a análise e não liga os dois lados pela altitude',()=>{
  const points=Array.from({length:22},(_,i)=>{
    const local=i<11?i:i-11;
    const baseline=i<11?100:300;
    return position(i,baseline+local*.5,i===11);
  });
  const result=summarize(points);
  assert.equal(result.available,true);
  assert.equal(result.gainMeters,6);
  assert.equal(result.lossMeters,0);
});

test('poucos pontos válidos não exibem uma inclinação estimada',()=>{
  const result=summarize(Array.from({length:6},(_,i)=>position(i,100+i)));
  assert.deepEqual(result,{available:false,gainMeters:null,lossMeters:null,segments:[]});
});
