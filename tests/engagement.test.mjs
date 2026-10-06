import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
function setup({enabled=false,native=true,permission=async()=>({display:'granted'})}={}) {
  const calls=[],when=Date.UTC(2026,9,5);
  const ctx=createContext({Date:class extends Date{static now(){return when;}},document:{addEventListener(){}},addEventListener(){},
    Capacitor:{isNativePlatform:()=>native},
    supabaseClient:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{inactivity_enabled:enabled},error:null})})})}),rpc:async name=>{calls.push(['rpc',name]);return {error:null};}},
    Health365LocalNotifications:{cancel:async value=>calls.push(['cancel',value]),checkPermissions:permission,schedule:async value=>calls.push(['schedule',value])}});
  ctx.window=ctx;
  runInContext(readFileSync(new URL('../assets/js/features/engagement.js',import.meta.url),'utf8'),ctx);
  return {service:ctx.Health365Engagement,calls,when};
}
test('retorno só é agendado com opt-in; prazo de 14 dias e um ID estável',async()=>{
  const off=setup();await off.service.refresh({id:'test'});assert.deepEqual(off.calls.map(c=>c[0]),['cancel']);
  const on=setup({enabled:true});await on.service.refresh({id:'test'});
  const job=on.calls.find(c=>c[0]==='schedule')[1].notifications[0];
  assert.equal(job.id,36504);assert.equal(job.schedule.at.getTime(),on.when+14*86400000);
  assert.ok(!job.schedule.every);assert.equal(on.calls.filter(c=>c[0]==='schedule').length,1);
});
test('logout durante permissão impede agendamento de conta anterior',async()=>{
  let finish;
  const u=setup({enabled:true,permission:()=>new Promise(resolve=>{finish=resolve;})});
  const pending=u.service.refresh({id:'old'});await new Promise(resolve=>setImmediate(resolve));
  await u.service.cancel();finish({display:'granted'});await pending;
  assert.equal(u.calls.filter(c=>c[0]==='schedule').length,0);
});
test('navegador não simula notificação Android nem pede permissão silenciosa',async()=>{
  const u=setup({enabled:true,native:false,permission:()=>assert.fail('sem permissão no navegador')});
  await u.service.refresh({id:'test'});
  assert.deepEqual(u.calls.map(c=>c[0]),['rpc']);
});
