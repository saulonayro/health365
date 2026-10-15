import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocationAdapter } from '../src/activity/location.js';
test('adaptador não coleta nem solicita permissão ao ser criado; web inicia só ao usar watch',async()=>{
  const calls=[];const api=createLocationAdapter({isNative:()=>false,web:()=>({watchPosition:(...args)=>{calls.push(args);return 7;},clearWatch:id=>calls.push(id)})});
  assert.equal(calls.length,0);await api.prepare();assert.equal(calls.length,0);
  const stop=await api.watch(()=>{},()=>{});assert.equal(calls.length,1);await stop();assert.equal(calls[1],7);
});
test('APK usa plugin nativo e exige localização precisa, sem fallback silencioso para web',async()=>{
  const calls=[];const native={checkPermissions:async()=>({location:'prompt'}),requestPermissions:async options=>{calls.push(options);return {location:'granted'};},
    watchPosition:async(options,fn)=>{calls.push(options);fn({timestamp:0,coords:{}},null);return 'watch-native';},clearWatch:async args=>calls.push(args)};
  const api=createLocationAdapter({isNative:()=>true,native:()=>native,web:()=>{throw new Error('Não usar web');}});
  await api.prepare();const points=[];const stop=await api.watch(p=>points.push(p),()=>{});
  assert.equal(points.length,1);await stop();assert.deepEqual(calls.at(-1),{id:'watch-native'});
  assert.equal(calls[1].enableHighAccuracy,true);assert.equal(calls[1].maximumAge,0);
});
test('negação ou localização aproximada impede preparar atividade nativa',async()=>{
  for(const location of ['denied','prompt','prompt-with-rationale']) {
    const api=createLocationAdapter({isNative:()=>true,native:()=>({watchPosition:async()=>'',checkPermissions:async()=>({location}),requestPermissions:async()=>({location:'denied',coarseLocation:'granted'})})});
    await assert.rejects(api.prepare(),/localização precisa/);
  }
  await assert.rejects(createLocationAdapter({isNative:()=>true,native:()=>null}).prepare(),/GPS nativo/);
});
test('erros nativos são traduzidos sem expor mensagem técnica ou localização',async()=>{
  let callback;const native={watchPosition:async(_,fn)=>{callback=fn;return 'a';},clearWatch:async()=>{}};
  const api=createLocationAdapter({isNative:()=>true,native:()=>native});const messages=[];
  const stop=await api.watch(()=>{},e=>messages.push(e.message));callback(null,{code:'OS-PLUG-GLOC-0007',message:'segredo'});
  assert.match(messages[0],/localização/);assert.doesNotMatch(messages[0],/segredo/);await stop();
});
