import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFriendsClient,inviteCode,normalizeCode} from '../assets/js/features/friends.js';
const ID='00000000-0000-4000-8000-000000000001',LINK='00000000-0000-4000-8000-000000000002';
function fixture(response){const calls=[];const client={auth:{getSession:async()=>({data:{session:{user:{id:'A'},access_token:'synthetic'}}})},rpc(name,payload){const call={name,payload,headers:[]};calls.push(call);const q={setHeader(k,v){call.headers.push([k,v]);return q;},then(yes,no){return Promise.resolve(typeof response==='function'?response(payload):response).then(yes,no);}};return q;}};return {client,calls};}
test('invites use 128 crypto-random bits, accept pasted groups and reject other input without names or emails',()=>{
 const codes=Array.from({length:20},()=>inviteCode());assert.equal(new Set(codes).size,20);for(const value of codes)assert.match(value,/^[a-f0-9]{32}$/);
 assert.equal(normalizeCode(' AB12-0000 1111-2222-3333-4444-5555-6666 '),'ab120000111122223333444455556666');
 for(const value of ['a'.repeat(31),'test@example.invalid','javascript:alert(1)','a'.repeat(1000)])assert.throws(()=>normalizeCode(value));
});
test('friend adapter freezes bearer/owner, never sends user IDs and validates list projection',async()=>{
 const h=fixture({data:{version:1,enabled:true,alias:'Sol',inviteExpiresAt:null,rows:[{id:LINK,alias:'Lua',state:'incoming'}],offset:0,hasMore:false}}),api=createFriendsClient(h.client);
 const result=await api.request('list',{offset:0},'A');assert.equal(result.rows[0].state,'incoming');assert.equal(h.calls[0].name,'community_friends');assert.deepEqual(h.calls[0].headers,[['Authorization','Bearer synthetic']]);assert.deepEqual(h.calls[0].payload,{p_action:'list',p_data:{offset:0}});
 await assert.rejects(()=>api.request('list',{offset:0},'B'),/conta/);
 for(const row of [{id:LINK,alias:'Lua',state:'admin'},{id:'private-auth-uuid',alias:'Lua',state:'accepted'},{id:LINK,alias:'x'.repeat(33),state:'accepted'},{id:LINK,alias:'Lua',state:'accepted',email:'private'}]){
  const bad=fixture({data:{version:1,enabled:true,rows:[row],offset:0,hasMore:false}});await assert.rejects(()=>createFriendsClient(bad.client).request('list',{offset:0},'A'),/confirm|atualiza/);
 }
});
test('old server stays disabled; errors never echo codes, IDs or SQL diagnostics',async()=>{
 const unavailable=fixture({data:null,error:{code:'PGRST202',message:'PRIVATE SQL'}});assert.equal((await createFriendsClient(unavailable.client).request('capabilities',{},'A')).enabled,false);
 const writeUnavailable=fixture({data:null,error:{code:'PGRST202',message:'PRIVATE SQL'}});await assert.rejects(()=>createFriendsClient(writeUnavailable.client).request('profile',{id:ID,alias:'Sol'},'A'),e=>e.known===true&&e.reason==='serverUnavailable'&&e.message.includes('instalar a atualização')&&!e.message.includes('PRIVATE'));
 const bad=fixture({data:null,error:{code:'23514',message:'PRIVATE CODE'}});await assert.rejects(()=>createFriendsClient(bad.client).request('profile',{id:ID,alias:'Sol'},'A'),e=>!e.message.includes('PRIVATE'));
 const rejected=fixture(()=>Promise.reject(new Error('PRIVATE TRANSPORT DETAIL')));await assert.rejects(()=>createFriendsClient(rejected.client).request('capabilities',{},'A'),e=>!e.message.includes('PRIVATE'));
});
test('only matching receipts confirm writes; known refusal and quota are typed, not uncertain success',async()=>{
 const pending=fixture({data:{version:1,id:LINK,confirmed:true}});await assert.rejects(()=>createFriendsClient(pending.client).request('remove',{id:ID,relationship:LINK},'A'),/confirm/);
 for(const flag of ['limited','unavailable','rejected','needsAlias']){
  const h=fixture({data:{version:1,id:ID,[flag]:true}});
  await assert.rejects(()=>createFriendsClient(h.client).request('profile',{id:ID,alias:'Sol'},'A'),e=>e.known===true&&e.reason===flag);
 }
});
test('late replies from an earlier account are discarded after clear',async()=>{
 let finish;const h=fixture(()=>new Promise(resolve=>finish=resolve)),api=createFriendsClient(h.client),request=api.request('capabilities',{},'A');await new Promise(r=>setImmediate(r));api.clear();finish({data:{version:1,enabled:true}});await assert.rejects(()=>request,/conta/);
});
