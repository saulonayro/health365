import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
const html=()=>readFileSync(new URL('../pages/comunidade.html',import.meta.url),'utf8');
const flush=()=>new Promise(r=>setImmediate(r));
const LINK='00000000-0000-4000-8000-000000000002';
test('Friends offers named private-alias and invitation forms, not a public directory',()=>{
 const dom=new JSDOM(html()),d=dom.window.document;try{
  assert.ok(d.querySelector('#friends-profile[novalidate]'),'explicit friendship alias form');
  assert.ok(d.querySelector('#friends-request[novalidate]'));
  assert.ok(d.querySelector('details#friends-connect'),'invitation forms do not bury the existing friend list');
  assert.equal(d.querySelector('#friend-code').type,'password');assert.equal(d.querySelector('#friend-code').readOnly,true);
  assert.equal(d.querySelector('#friend-invite-input').type,'password');assert.ok(d.querySelector('#friend-show-invite'));
  assert.equal(d.querySelector('#friend-alias').getAttribute('maxlength'),'32');
  assert.equal(d.querySelectorAll('#community-friends input[type=email]').length,0);
  assert.ok(d.querySelector('#friend-invitation[hidden]'));
  assert.ok(d.querySelector('#friend-invitation-message[aria-label]'));
  assert.ok(d.querySelector('#friend-share-invitation'));
  assert.ok(d.querySelector('#friend-copy-invitation'));
 }finally{dom.window.close();}
});
async function setup({enabled=true,alias='Sol',owner='A',rows=[{id:LINK,alias:'Lua',state:'incoming'}],lost=false,capabilityPending=null,listPending=null,openOnSetup=true,inviteRetryUnavailable=false}={}){
 const dom=new JSDOM(html(),{url:'https://example.invalid/pages/comunidade.html'}),w=dom.window,d=w.document,calls=[];let currentOwner=owner,storedAlias=alias,failed=false,blocks=[];
 d.getElementById('community-friends').hidden=false;
 for(const dialog of d.querySelectorAll('dialog')){dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;dialog.dispatchEvent(new w.Event('close'));};}
 let inviteExpiresAt=null,inviteVersion=null,inviteWrites=0,authDenied=false;
 const api={clear(){},async request(action,data,actor){calls.push({action,data:structuredClone(data),actor});if(action==='capabilities'&&capabilityPending)return await capabilityPending;if(action==='list'&&listPending)return await listPending;
  if(authDenied){const error=new Error('Confirme seu autenticador para abrir Amigos.');error.known=true;error.reason='auth';throw error;}
  if(action==='invite'&&inviteRetryUnavailable){inviteWrites++;if(inviteWrites===2)throw new Error('Resposta perdida.');if(inviteWrites===3){const error=new Error('Convite indisponível.');error.known=true;error.reason='unavailable';throw error;}}
  if(action==='profile')storedAlias=data.alias;
  if(['list','blocked','capabilities'].includes(action))return {version:1,enabled,alias:storedAlias,inviteExpiresAt,inviteVersion,rows:action==='blocked'?blocks:rows,offset:data.offset||0,hasMore:false};
  if(lost&&!failed){failed=true;throw new Error('Resposta não confirmada.');}
  if(action==='respond')rows=rows.map(row=>({...row,state:'accepted'}));
  if(action==='block'){blocks=rows.filter(r=>r.id===data.relationship).map(r=>({...r,state:'blocked'}));rows=rows.filter(r=>r.id!==data.relationship);}
  if(action==='remove')rows=rows.filter(r=>r.id!==data.relationship);
  if(action==='unblock')blocks=blocks.filter(r=>r.id!==data.block);
  if(action==='invite'){inviteExpiresAt='2099-11-17T12:00:00Z';inviteVersion=data.id;}if(action==='revoke_invite')inviteExpiresAt=inviteVersion=null;
  return {version:1,id:data.id,confirmed:true,...(action==='invite'?{expiresAt:'2099-11-17T12:00:00Z'}:{})};
 }};
 const {mountFriends}=await import('../assets/js/features/friends-ui.js');
 let lastFocus;const ui=mountFriends({document:d,api,getOwner:()=>currentOwner,openDialog:dialog=>{lastFocus=d.activeElement;dialog.showModal();},closeDialog:dialog=>{dialog.close();lastFocus?.focus();}});
 if(openOnSetup)await ui.open();await flush();return {dom,w,d,calls,ui,setOwner:value=>{currentOwner=value;},denyAuth:()=>{authDenied=true;},externalInvite:(version,expiry)=>{inviteVersion=version;inviteExpiresAt=expiry;},close:()=>{ui.clear();w.close();}};
}
test('incoming request needs explicit acceptance and rereads the private list only after receipt',async()=>{
 const h=await setup();try{
  const button=[...h.d.querySelectorAll('#friends-list button')].find(b=>b.textContent==='Aceitar');button.focus();assert.equal(h.d.activeElement,button);button.click();
  assert.equal(h.d.getElementById('friend-action').open,true);assert.match(h.d.getElementById('friend-action-description').textContent,/Lua/);
  assert.equal(h.calls.filter(c=>c.action==='respond').length,0);
  h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  const write=h.calls.find(c=>c.action==='respond');assert.equal(write.actor,'A');assert.equal(write.data.relationship,LINK);assert.equal(write.data.accept,true);
  assert.equal(h.d.getElementById('friend-action').open,false);assert.match(h.d.getElementById('friends-list').textContent,/Amigos/);
  assert.ok(h.d.getElementById('friends-list').contains(h.d.activeElement),'focus follows the same person after the list is refreshed: '+JSON.stringify({tag:h.d.activeElement.tagName,id:h.d.activeElement.id,text:h.d.activeElement.textContent.slice(0,50)}));
 }finally{h.close();}
});
test('invitation is masked, reviewed and only registered by explicit confirmation',async()=>{
 const h=await setup();try{
  h.d.getElementById('friend-new-code').click();assert.equal(h.calls.filter(c=>c.action==='invite').length,0);
  h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  const write=h.calls.find(c=>c.action==='invite');assert.match(write.data.code,/^[a-f0-9]{32}$/);assert.equal(write.actor,'A');
  assert.equal(h.d.getElementById('friend-code').type,'password');assert.ok(h.d.getElementById('friend-code').value);
  assert.equal(h.d.getElementById('friend-invitation').hidden,false);
  assert.match(h.d.getElementById('friend-invitation-message').value,/Sol/);
  assert.match(h.d.getElementById('friend-invitation-message').value,/health365/i);
  const code=write.data.code.match(/.{1,4}/g).join('-');assert.ok(h.d.getElementById('friend-invitation-message').value.includes(code));
  h.d.getElementById('friend-show-code').click();assert.equal(h.d.getElementById('friend-code').type,'text');
  assert.equal(h.calls.filter(c=>c.action==='request').length,0);
 }finally{h.close();}
});

test('personalized friendship invitation shares editable message via native share and never changes friend code',async()=>{
 const h=await setup();try{
  h.d.getElementById('friend-new-code').click();h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  const message=h.d.getElementById('friend-invitation-message');message.value+=' Minha mensagem pessoal!';message.dispatchEvent(new h.w.Event('input'));
  let shared=null;h.w.navigator.share=async value=>{shared=value;};
  h.d.getElementById('friend-share-invitation').click();await flush();
  assert.match(shared.text,/Minha mensagem pessoal!/);const code=h.calls.find(c=>c.action==='invite').data.code;assert.ok(shared.text.includes(code.match(/.{1,4}/g).join('-')));assert.equal(h.d.getElementById('friend-code').value.replaceAll('-',''),code);
  assert.match(h.d.getElementById('friend-invitation-status').textContent,/compartilhamento/i);
 }finally{h.close();}
});

test('friendship invitation can be copied when native share is not available',async()=>{
 const h=await setup();try{
  h.d.getElementById('friend-new-code').click();h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  let copied='';Object.defineProperty(h.w.navigator,'clipboard',{configurable:true,value:{writeText:async value=>{copied=value;}}});
  h.d.getElementById('friend-copy-invitation').click();await flush();
  assert.equal(copied,h.d.getElementById('friend-invitation-message').value);
  assert.match(h.d.getElementById('friend-invitation-status').textContent,/copiad/i);
 }finally{h.close();}
});

test('refresh wipes a locally held code when another device revokes or rotates its invitation',async()=>{
 for(const type of ['revoked','rotated']){const h=await setup();try{
  h.d.getElementById('friend-new-code').click();h.d.getElementById('friend-confirm-action').click();await flush();await flush();assert.ok(h.d.getElementById('friend-code').value);
  h.externalInvite(type==='rotated'?LINK:null,type==='rotated'?'2099-11-18T12:00:00Z':null);h.d.getElementById('friends-refresh').click();await flush();await flush();
  assert.equal(h.d.getElementById('friend-code').value,'',type+' old code must disappear');assert.equal(h.d.getElementById('friend-copy-code').disabled,true);assert.equal(h.d.getElementById('friend-show-code').disabled,true);
 }finally{h.close();}}
});

test('unavailable retry of a replacement invitation never unlocks an older remembered code',async()=>{
 const h=await setup({inviteRetryUnavailable:true});try{
  h.d.getElementById('friend-new-code').click();h.d.getElementById('friend-confirm-action').click();await flush();await flush();assert.ok(h.d.getElementById('friend-code').value);
  h.d.getElementById('friend-new-code').click();h.d.getElementById('friend-confirm-action').click();await flush();await flush();h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  assert.equal(h.d.getElementById('friend-code').value,'');assert.equal(h.d.getElementById('friend-copy-code').disabled,true);
 }finally{h.close();}
});

test('typed auth denial clears the private projection and code and offers account security recovery',async()=>{
 const h=await setup();try{
  h.d.getElementById('friend-new-code').click();h.d.getElementById('friend-confirm-action').click();await flush();await flush();h.denyAuth();h.d.getElementById('friends-refresh').click();await flush();await flush();
  assert.equal(h.d.getElementById('friends-list').children.length,0);assert.equal(h.d.getElementById('friend-code').value,'');assert.equal(h.d.getElementById('friends-controls').hidden,true);assert.equal(h.d.getElementById('friends-login').hidden,false);assert.match(h.d.getElementById('friends-status').textContent,/autenticador/);
 }finally{h.close();}
});
test('lost response freezes one operation and retry keeps its ID/payload instead of sending a new action',async()=>{
 const h=await setup({lost:true});try{
  [...h.d.querySelectorAll('#friends-list button')].find(b=>b.textContent==='Aceitar').click();h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  assert.equal(h.d.getElementById('friend-action').open,true);assert.match(h.d.getElementById('friend-operation-status').textContent,/confirm/);
  assert.equal(h.d.getElementById('friend-alias').disabled,true);
  h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  const writes=h.calls.filter(c=>c.action==='respond');assert.equal(writes.length,2);assert.deepEqual(writes[1].data,writes[0].data);
  assert.equal(h.d.getElementById('friend-action').open,false);
 }finally{h.close();}
});
test('disabled server and visitors never expose a private list or offer false success',async()=>{
 for(const options of [{enabled:false},{owner:null}]){const h=await setup(options);try{assert.equal(h.d.getElementById('friends-controls').hidden,true);assert.equal(h.d.getElementById('friends-list').children.length,0);assert.equal(h.calls.filter(c=>c.action==='list').length,0);}finally{h.close();}}
});
test('clear and account switch discard delayed capabilities and wipe any code',async()=>{
 let finish;const pending=new Promise(resolve=>finish=resolve),h=await setup({capabilityPending:pending,openOnSetup:false});
 try{const request=h.ui.open();await flush();h.d.getElementById('friend-code').value='private';h.setOwner('B');h.ui.clear();finish({version:1,enabled:true,alias:'Sol'});await request;assert.equal(h.d.getElementById('friend-code').value,'');assert.equal(h.d.getElementById('friends-controls').hidden,true);assert.equal(h.calls.filter(c=>c.action==='list').length,0);}finally{h.close();}
});

test('reopening Friends while its list is pending does not strand loading or disable every control',async()=>{
 let finish;const pending=new Promise(resolve=>finish=resolve),h=await setup({listPending:pending,openOnSetup:false});try{
  const first=h.ui.open();await flush();await h.ui.open();finish({version:1,enabled:true,alias:'Sol',inviteExpiresAt:null,rows:[{id:LINK,alias:'Lua',state:'incoming'}],offset:0,hasMore:false});await first;await flush();
  assert.equal(h.d.getElementById('friends-refresh').disabled,false);assert.match(h.d.getElementById('friends-list').textContent,/Lua/);
 }finally{h.close();}
});

test('friendship alias is opt-in and saving it unlocks invitations without publishing any profile field',async()=>{
 const h=await setup({alias:null});try{
  assert.equal(h.d.getElementById('friends-connect').open,true);
  assert.equal(h.d.getElementById('friend-new-code').disabled,true);
  const input=h.d.getElementById('friend-alias');input.value='Brisa';input.dispatchEvent(new h.w.Event('input'));
  h.d.getElementById('friends-profile').dispatchEvent(new h.w.Event('submit',{cancelable:true}));assert.equal(h.calls.filter(c=>c.action==='profile').length,0);
  h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  const write=h.calls.find(c=>c.action==='profile');assert.deepEqual(Object.keys(write.data).sort(),['alias','id']);assert.equal(write.data.alias,'Brisa');assert.equal(h.d.getElementById('friend-new-code').disabled,false);assert.equal(h.ui.hasDraft(),false);
 }finally{h.close();}
});

test('pasted code is normalized only after review and sending a request does not auto-accept it',async()=>{
 const h=await setup();try{
  const input=h.d.getElementById('friend-invite-input');input.value='0011-2233-4455-6677-8899-aabb-ccdd-eeff';input.dispatchEvent(new h.w.Event('input'));
  assert.equal(h.ui.hasDraft(),true);h.d.getElementById('friends-request').dispatchEvent(new h.w.Event('submit',{cancelable:true}));assert.equal(h.calls.filter(c=>c.action==='request').length,0);
  h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  const write=h.calls.find(c=>c.action==='request');assert.equal(write.data.code,'00112233445566778899aabbccddeeff');assert.equal(write.actor,'A');assert.equal(input.value,'');assert.equal(h.calls.filter(c=>c.action==='respond').length,0);
 }finally{h.close();}
});

test('blocking identifies the person, cancel writes nothing, and unblocking does not restore friendship',async()=>{
 const h=await setup({rows:[{id:LINK,alias:'Lua',state:'accepted'}]});try{
  [...h.d.querySelectorAll('#friends-list button')].find(b=>b.textContent==='Bloquear').click();assert.match(h.d.getElementById('friend-action-description').textContent,/Lua/);h.d.getElementById('friend-cancel-action').click();assert.equal(h.calls.filter(c=>c.action==='block').length,0);
  [...h.d.querySelectorAll('#friends-list button')].find(b=>b.textContent==='Bloquear').click();h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  h.d.getElementById('friends-blocked-mode').click();await flush();[...h.d.querySelectorAll('#friends-list button')].find(b=>b.textContent==='Desbloquear').click();assert.match(h.d.getElementById('friend-action-description').textContent,/não será restaurada/);h.d.getElementById('friend-confirm-action').click();await flush();await flush();
  h.d.getElementById('friends-list-mode').click();await flush();assert.equal(h.d.querySelectorAll('#friends-list .friend-person').length,0);
 }finally{h.close();}
});
