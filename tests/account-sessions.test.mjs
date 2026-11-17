import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {createSessionServices,validateSessions,describeDevice,devicePresentation} from '../assets/js/features/account-sessions.js';
import {harness} from './harness.mjs';
test('tipos de aparelhos usam sinais específicos sem confundir tablets e relógios com celulares',()=>{
  const kind=ua=>devicePresentation(ua).kind;
  assert.equal(kind('Mozilla/5.0 (Windows NT 10.0) Chrome/140.0'),'computer');
  assert.equal(kind('Mozilla/5.0 (Macintosh) Safari/605.1'),'computer');
  assert.equal(kind('Mozilla/5.0 (MacBook Pro) Safari/605.1'),'laptop');
  assert.equal(kind('Mozilla/5.0 (iPad; CPU OS 18_0) Safari/605.1'),'tablet');
  assert.equal(kind('Mozilla/5.0 (Linux; Android 14; SM-X710) Chrome/140.0 Safari/537.36'),'tablet');
  assert.equal(kind('Mozilla/5.0 (Linux; Android 14) Chrome/140.0 Mobile Safari/537.36'),'phone');
  assert.equal(kind('Health365 Wear OS/5.0 Android'),'watch');
  assert.equal(kind('Mozilla/5.0 (Apple Watch; watchOS 11)'),'watch');
  assert.equal(kind('Mozilla/5.0 (iPhone) Safari/605.1'),'phone');
  assert.equal(kind('<script>'),'unknown');
  assert.equal(devicePresentation('Windows NT','laptop').kind,'laptop');
  assert.equal(devicePresentation('Windows NT','invalid').kind,'computer');
  assert.equal(devicePresentation('Android','watch').label,'Smartwatch');
});
const owner='00000000-0000-4000-8000-000000000001',current='40000000-0000-4000-8000-000000000001',other='40000000-0000-4000-8000-000000000002';
const token='fixture.'+btoa(JSON.stringify({sub:owner,session_id:current}))+'.not-a-signature';
const row=(id=current)=>({id,current:id===current,createdAt:'2026-10-20T10:00:00Z',refreshedAt:null,userAgent:'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36'});
const snapshot=(rows=[row(),row(other)],offset=0)=>({version:1,owner,currentSession:current,offset,total:rows.length,sessions:rows});
function setup(){let activeOwner=owner,rows=[row(),row(other)],localToken=token;const calls=[];
  const account={session:async()=>{if(activeOwner!==owner)throw new Error('Outra conta');},rpc:async()=>snapshot(rows)};
  const client={auth:{getSession:async()=>({data:{session:{access_token:localToken}}}),getUser:async jwt=>({data:{user:{id:jwt===token?owner:'outra'}}}),admin:{signOut:async(jwt,scope)=>{calls.push({jwt,scope});rows=[row()];return {error:null};}}}};
  return {client,account,calls,service:createSessionServices({client,owner,account}),owner:value=>{activeOwner=value;},token:value=>{localToken=value;},rows:value=>{rows=value;}};
}
test('encerramento usa JWT capturado e escopo others, confirma lista e preserva acesso atual',async()=>{
  const h=setup(),result=await h.service.endOthers(current);assert.equal(result.total,1);assert.deepEqual(h.calls,[{jwt:token,scope:'others'}]);
});

test('tipo só é confirmado após recibo e releitura da mesma sessão; valores inválidos não gravam',async()=>{
  const h=setup();let kind=null,writes=0;
  h.account.rpc=async(name,args)=>{if(name==='set_my_session_kind'){writes++;kind=args.p_kind;return {session:other,deviceKind:kind};}return snapshot([row(),{...row(other),deviceKind:kind}]);};
  assert.equal((await h.service.setKind(other,'laptop',current)).sessions[1].deviceKind,'laptop');
  assert.equal((await h.service.setKind(other,null,current)).sessions[1].deviceKind,null);
  for(const value of ['unknown','invalid',{},''])await assert.rejects(()=>h.service.setKind(other,value,current));
  assert.equal(writes,2);
  const bad=setup();bad.account.rpc=async(name)=>name==='set_my_session_kind'?{session:current,deviceKind:'watch'}:snapshot();
  await assert.rejects(()=>bad.service.setKind(other,'watch',current));
  assert.throws(()=>validateSessions(snapshot([{...row(),deviceKind:'arbitrary'},row(other)]),owner));
});
test('encerramento individual usa ID fixo, valida recibo e nunca aceita a sessão atual',async()=>{
  const h=setup(),rpc=h.account.rpc;h.account.rpc=async(name,args)=>{if(name==='revoke_my_session'){assert.equal(args.p_session,other);h.rows([row()]);return {session:other,revoked:true};}return rpc(name,args);};
  assert.equal((await h.service.endOne(other,current)).total,1);await assert.rejects(()=>h.service.endOne(current,current));assert.equal(h.calls.length,0);
  const bad=setup();bad.account.rpc=async name=>name==='revoke_my_session'?{session:current,revoked:true}:snapshot();await assert.rejects(()=>bad.service.endOne(other,current));
});
test('não encerra nada com sessão trocada, token sem verificação ou dono diferente',async()=>{
  for(const change of [h=>h.owner('outra'),h=>h.token('inválido'),h=>{h.client.auth.getUser=async()=>({error:new Error('inválido')});},h=>{h.account.rpc=async()=>({...snapshot(),currentSession:other});}]){
    const h=setup();change(h);await assert.rejects(()=>h.service.endOthers(current));assert.equal(h.calls.length,0);
  }
});
test('falha ou confirmação incerta não anuncia sucesso nem repete logout automaticamente',async()=>{
  const h=setup();h.client.auth.admin.signOut=async()=>{h.calls.push('tentativa');return {error:new Error('offline')};};
  await assert.rejects(()=>h.service.endOthers(current));assert.equal(h.calls.length,1);
  const newer=setup();newer.client.auth.admin.signOut=async()=>({error:null});await assert.rejects(()=>newer.service.endOthers(current));
});
test('troca de conta durante a chamada descarta retorno, sem afetar o JWT da nova conta',async()=>{
  const h=setup();h.client.auth.admin.signOut=async(jwt,scope)=>{h.calls.push({jwt,scope});h.owner('outra');return {error:null};};
  await assert.rejects(()=>h.service.endOthers(current));assert.deepEqual(h.calls,[{jwt:token,scope:'others'}]);
});
test('listagem rejeita outra conta, linhas duplicadas, datas inválidas e página sem sessão atual',()=>{
  for(const value of [{...snapshot(),owner:'outra'},snapshot([row(),row()]),snapshot([{...row(),createdAt:'inválida'}]),snapshot([row(other)]),{...snapshot(),total:0}])assert.throws(()=>validateSessions(value,owner));
  assert.equal(validateSessions(snapshot(),owner).sessions.length,2);
});
test('identificação de dispositivo aceita somente nomes conhecidos, sem HTML ou localização',()=>{
  assert.equal(describeDevice(row().userAgent),'Chrome · Windows');assert.equal(describeDevice('Mozilla (Linux; Android 14; wv) Chrome/140.0 Safari/537.36'),'WebView · Android');
  assert.equal(describeDevice('Mozilla (iPhone) Version/18.0 Safari/605.1'),'Safari · iOS');assert.equal(describeDevice('<img src=x onerror=alert(1)>'),'Dispositivo não identificado');
});
test('SDK real encaminha logout com chave pública, JWT fixado e scope others, sem limpar sessão local',async()=>{
  const calls=[],client=createClient('https://example.supabase.co','sb_publishable_fixture',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,options)=>{calls.push({url:String(url),headers:options.headers,method:options.method});return new Response(null,{status:204});}}});
  const result=await client.auth.admin.signOut(token,'others');assert.equal(result.error,null);assert.equal(calls.length,1);assert.equal(calls[0].url,'https://example.supabase.co/auth/v1/logout?scope=others');assert.equal(calls[0].headers.Authorization,`Bearer ${token}`);assert.equal(calls[0].headers.apikey,'sb_publishable_fixture');
});
test('sessão revogada limpa a tela privada ao retomar; rede indisponível não vira logout',async()=>{
  const h=harness();h.context.document.visibilityState='visible';let clears=0;h.context.addEventListener('health365:account-cleared',()=>clears++);
  h.client.auth.getUser=async()=>({data:{user:null},error:{code:'session_not_found'}});
  for(const callback of h.windowListeners.get('focus')||[])await callback();assert.ok(clears>0);assert.ok(h.redirects.includes('landing.html'));
  const offline=harness();offline.context.document.visibilityState='visible';offline.client.auth.getUser=async()=>{throw new Error('offline');};for(const callback of offline.windowListeners.get('focus')||[])await callback();assert.equal(offline.redirects.length,0);
});
