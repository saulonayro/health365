import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack, formatDuration, formatPace, dateInZone } from '../src/activity/metrics.js';

const start=Date.parse('2026-10-14T12:00:00Z');
const position=(seconds,latitude,longitude,accuracy=4)=>({timestamp:start+seconds*1000,coords:{latitude,longitude,accuracy,altitude:null,speed:null}});
test('tempo usa timestamps e pace só aparece com distância suficiente',()=>{
  const track=createTrack({startedAt:start,type:'caminhada'});
  assert.equal(track.stats(start+600000).seconds,600);
  assert.equal(track.stats(start+600000).paceSecondsPerKm,null);
  assert.equal(formatDuration(3661),'01:01:01');assert.equal(formatPace(359.6),'6:00 min/km');assert.equal(formatPace(null),'-- min/km');
});
test('percurso controlado de 1km produz distância, tempo e pace conhecidos',()=>{
  const track=createTrack({startedAt:start,type:'caminhada'});
  for(let i=0;i<=100;i++)assert.equal(track.accept(position(i*5,0,i*.00008993216059),start+i*5000).accepted,true);
  const result=track.stats(start+500000);assert.ok(Math.abs(result.distanceMeters-1000)<.1);
  assert.equal(result.seconds,500);assert.ok(Math.abs(result.paceSecondsPerKm-500)<.1);
  assert.equal(formatPace(result.paceSecondsPerKm),'8:20 min/km');
});
test('pontos inválidos, antigos, futuros, repetidos e GPS impreciso não entram no trajeto',()=>{
  const track=createTrack({startedAt:start,type:'corrida'});track.accept(position(0,0,0),start);
  for(const p of [position(0,0,.001),position(-1,0,0),position(100,0,.001),position(5,91,0),position(5,0,0,100),{timestamp:start+5000,coords:{latitude:null,longitude:0,accuracy:2}}]) {
    assert.equal(track.accept(p,start+5000).accepted,false);
  }
  assert.equal(track.points().length,1);assert.equal(track.stats(start+5000).distanceMeters,0);
});
test('jitter parado e salto incompatível com corrida não aumentam distância',()=>{
  const track=createTrack({startedAt:start,type:'corrida'});track.accept(position(0,0,0,20),start);
  assert.equal(track.accept(position(5,0,.00002,20),start+5000).reason,'jitter');
  assert.equal(track.accept(position(1,0,.002,4),start+1000).reason,'jump');
  assert.equal(track.stats(start+5000).distanceMeters,0);
});
test('falha longa de GPS abre novo trecho sem inventar distância na lacuna',()=>{
  const track=createTrack({startedAt:start,type:'corrida'});track.accept(position(0,0,0),start);
  const result=track.accept(position(120,0,.01),start+120000);
  assert.equal(result.accepted,true);assert.equal(result.reason,'gap');assert.equal(result.point.segmentStart,true);
  assert.equal(track.stats(start+120000).distanceMeters,0);
});
test('dados de calorias e BPM não são inferidos nem aceitos como métricas nativas',()=>{
  const track=createTrack({startedAt:start,type:'corrida'});
  const p=position(0,0,0);p.coords.heartRate=150;p.calories=100;track.accept(p,start);
  assert.equal('heartRate' in track.points()[0],false);assert.equal('calories' in track.stats(start),false);
  assert.throws(()=>createTrack({startedAt:NaN,type:'corrida'}));assert.throws(()=>createTrack({startedAt:start,type:'bicicleta'}));
  assert.throws(()=>track.stats(start-1),/relógio/);assert.throws(()=>track.stats(start+86400001),/24 horas/);
});
test('datas de atividade seguem o fuso do perfil, inclusive na meia-noite',()=>{
  assert.equal(dateInZone('2026-10-14T01:00:00Z','America/Sao_Paulo'),'2026-10-13');
  assert.equal(dateInZone('2026-10-14T01:00:00Z','Asia/Tokyo'),'2026-10-14');
  assert.throws(()=>dateInZone('invalid','UTC'));assert.throws(()=>dateInZone(start,'fuso-inexistente'));
});
