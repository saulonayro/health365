import test from 'node:test';
import assert from 'node:assert/strict';
import { createActivityMap } from '../src/activity/map.js';

function leaflet() {
  const calls = [], layers = [];
  const map = { setView(...args){calls.push(['view',...args]);return this;}, fitBounds:(...args)=>calls.push(['fit',...args]), remove:()=>calls.push(['remove']), invalidateSize:()=>{} };
  const L = {
    map:()=>map,
    tileLayer:(url,options)=>({addTo:()=>calls.push(['tiles',url,options])}),
    marker:(point,options)=>({addTo:()=>{calls.push(['marker',point,options]);const marker={setLatLng:p=>calls.push(['marker',p])};layers.push(marker);return marker;}}),
    polyline:(points,options)=>({addTo:()=>{calls.push(['line',points,options]);const line={};layers.push(line);return line;}}),
    layerGroup:()=>({addTo(){return this;},clearLayers:()=>calls.push(['clear'])}),
    latLngBounds:points=>({points})
  };
  return { L,calls,layers };
}

test('mapa mostra atribuição, atualiza marcador e separa trechos com lacuna',()=>{
  const {L,calls}=leaflet(), map=createActivityMap({L,container:{},tileUrl:'https://tile.openstreetmap.org/{z}/{x}/{y}.png'});
  map.setPosition({latitude:-23.5,longitude:-46.6,accuracy:8});
  map.setTrack([
    {latitude:-23.5,longitude:-46.6,segmentStart:true},
    {latitude:-23.501,longitude:-46.601},
    {latitude:-23.51,longitude:-46.61,segmentStart:true},
    {latitude:-23.511,longitude:-46.611}
  ]);
  const tile=calls.find(call=>call[0]==='tiles');
  assert.match(tile[1],/tile\.openstreetmap\.org/);
  assert.equal(tile[2].attribution,'© OpenStreetMap contributors');
  const lines=calls.filter(call=>call[0]==='line');
  assert.equal(lines.length,2);
  assert.equal(calls.filter(call=>call[0]==='marker').length,1);
  map.fitTrack([{latitude:1,longitude:2}]);map.destroy();
  assert.ok(calls.some(call=>call[0]==='remove'));
});

test('empty tracks do not create polylines or request points outside the viewport',()=>{
  const {L,calls}=leaflet(), map=createActivityMap({L,container:{}});
  map.setTrack([]);map.setPosition(null);
  assert.equal(calls.filter(call=>call[0]==='line').length,0);
});
