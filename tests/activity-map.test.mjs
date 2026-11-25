import test from 'node:test';
import assert from 'node:assert/strict';
import { createActivityMap } from '../src/activity/map.js';

function leaflet() {
  const calls = [], layers = [];
  let zoom=13;
  const map = { setView(...args){calls.push(['view',...args]);if(args[1])zoom=args[1];return this;}, getZoom:()=>zoom, fitBounds:(...args)=>calls.push(['fit',...args]), remove:()=>calls.push(['remove']), invalidateSize:()=>{} };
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
  const views=calls.filter(call=>call[0]==='view');
  assert.deepEqual(views[0][1],[0,0],'não mostrar uma localização inventada antes do GPS');
  assert.deepEqual(views.at(-1)[1],[-23.5,-46.6],'centralizar na posição real recebida');
  assert.equal(views.at(-1)[2],16,'aproximar para acompanhar a caminhada');
  map.fitTrack([{latitude:1,longitude:2}]);map.destroy();
  assert.ok(calls.some(call=>call[0]==='remove'));
});

test('cada atualização do GPS mantém a posição real centralizada no mapa',()=>{
  const {L,calls}=leaflet(),map=createActivityMap({L,container:{}});
  map.setPosition({latitude:-25.4,longitude:-49.2});
  map.setPosition({latitude:-25.4002,longitude:-49.2003});
  assert.deepEqual(calls.filter(call=>call[0]==='view').slice(-2).map(call=>call[1]),[[-25.4,-49.2],[-25.4002,-49.2003]]);
});

test('a posição ao vivo do GPS centraliza o mapa mesmo antes de virar ponto válido da rota',()=>{
  const {L,calls}=leaflet(),map=createActivityMap({L,container:{}});
  map.setPosition({coords:{latitude:-23.55,longitude:-46.63,accuracy:72}});
  assert.deepEqual(calls.filter(call=>call[0]==='view').at(-1)[1],[-23.55,-46.63]);
});

test('empty tracks do not create polylines or request points outside the viewport',()=>{
  const {L,calls}=leaflet(), map=createActivityMap({L,container:{}});
  map.setTrack([]);map.setPosition(null);
  assert.equal(calls.filter(call=>call[0]==='line').length,0);
});
