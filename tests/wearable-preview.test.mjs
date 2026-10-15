import test from 'node:test';
import assert from 'node:assert/strict';
import {wearablePreview} from '../src/activity/wearable-preview.js';
const sample=()=>({sessionId:'session-1',deviceName:'Relógio fictício',type:'corrida',startedAt:'2026-10-14T12:00:00Z',endedAt:'2026-10-14T12:30:00Z',distanceMeters:5000,caloriesKcal:250,caloriesKind:'active'});
test('relógio simulado produz prévia separada, sem validar origem ou autorizar escrita',()=>{
    const p=wearablePreview(sample());assert.equal(p.durationSeconds,1800);assert.equal(p.paceSecondsPerKm,360);
    assert.equal(p.energy.metric,'energy-expended');assert.equal(p.energy.nature,'device-estimate');
    assert.equal(p.simulated,true);assert.equal(p.verifiedTransport,false);assert.equal(p.persistable,false);
});
test('dizer que veio de dispositivo não comprova fonte nem transforma simulação em homologação',()=>{
    const p=wearablePreview(sample(),{environment:'unverified-device'});assert.equal(p.source,'unverified-smartwatch');
    assert.equal(p.verifiedTransport,false);assert.equal(p.persistable,false);
    assert.throws(()=>wearablePreview(sample(),{environment:'verified-device'}));
});
test('zero de calorias informado é diferente de calorias indisponíveis; exige active/total',()=>{
    assert.equal(wearablePreview({...sample(),caloriesKcal:0}).energy.kcal,0);
    assert.equal(wearablePreview({...sample(),caloriesKcal:null,caloriesKind:null}).energy,null);
    assert.throws(()=>wearablePreview({...sample(),caloriesKind:undefined}));
});
test('BPM não entra nesta etapa e calorias ingeridas não podem ser importadas como gastas',()=>{
    for(const extra of [{heartRate:150},{bpm:150},{source:'smartwatch'},{user_id:'outra-conta'},{caloriesIngested:250}])assert.throws(()=>wearablePreview({...sample(),...extra}));
    assert.throws(()=>wearablePreview({...sample(),caloriesKind:'ingested'}));
});
test('unidades e limites recusam string, valor impossível, inversão e duração excessiva',()=>{
    for(const kcal of ['250',-1,Infinity,NaN,20001])assert.throws(()=>wearablePreview({...sample(),caloriesKcal:kcal}));
    for(const distance of ['5000',-1,NaN])assert.throws(()=>wearablePreview({...sample(),distanceMeters:distance}));
    for(const end of ['invalid','2026-10-14T11:00:00Z','2026-10-16T12:00:00Z'])assert.throws(()=>wearablePreview({...sample(),endedAt:end}));
});
