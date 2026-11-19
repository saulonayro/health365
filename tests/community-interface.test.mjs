import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
import {validatePost,achievement,flameColor} from '../assets/js/features/community.js';
import {mountFriends} from '../assets/js/features/friends-ui.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const flush=()=>new Promise(r=>setImmediate(r));

test('browser fixture returns independent feed snapshots like an HTTP response',async()=>{
 const dom=new JSDOM('<!doctype html><body></body>',{url:'http://127.0.0.1:4173/pages/comunidade.html?scenario=community-feed',runScripts:'outside-only'}),w=dom.window;
 try{
  w.eval(read('tests/ui-fixture.js'));
  const client=w.supabase.createClient(),first=(await client.rpc('community',{p_action:'feed',p_data:{offset:0}})).data.posts[0],before=first.supports;
  await client.rpc('community',{p_action:'support',p_data:{post:first.id,active:true}});
  assert.equal(first.supports,before,'server mutation must not silently mutate a rendered snapshot');
  assert.equal(first.supported,false);
  const refreshed=(await client.rpc('community',{p_action:'feed',p_data:{offset:0}})).data.posts[0];
  assert.equal(refreshed.supports,before+1);assert.equal(refreshed.supported,true);
 }finally{w.close();}
});

test('community adopts the reference without a visible title and keeps canonical forms',()=>{
 const dom=new JSDOM(read('pages/comunidade.html')),d=dom.window.document;
 try{
  assert.equal(d.querySelector('h1').textContent,'Comunidade');
  assert.ok(d.querySelector('h1').classList.contains('community-sr-only'),'page name remains available to assistive technology only');
  assert.equal(d.querySelector('.community-welcome h2').textContent,'Celebre suas conquistas com amigos');
  assert.equal(d.querySelector('.community-welcome img').getAttribute('alt'),'','illustration is decorative, not a text screenshot');
  assert.equal(d.querySelectorAll('#open-story').length,1);
  assert.equal(d.querySelector('#feed-all').textContent,'Feed');
  assert.equal(d.querySelectorAll('.community-tabs').length,1);
  assert.equal(d.querySelector('#open-friends')?.textContent,'Adicionar amigos');
  assert.ok(d.querySelector('.community-composer details #community-compose'),'the existing compose form remains the owner inside a native disclosure');
  assert.ok(d.querySelector('#community-access').closest('.community-composer'),'access and errors stay outside the disclosure');
  assert.ok(!d.querySelector('#community-access').closest('details'));
  assert.match(read('assets/css/community.css'),/\.community-welcome\{[^}]*background:var\(--ui-accent\);color:var\(--ui-on-accent\)/,'banner uses the tokens actually loaded by this route');
  assert.match(read('assets/css/community.css'),/\.community-welcome\{--ui-text:var\(--ui-on-accent\);--ui-muted:var\(--ui-on-accent\)/,'legacy dark title/body rules receive the banner foreground roles');
  assert.match(read('assets/css/community.css'),/@media\(max-width:360px\)\{\.community-welcome\{grid-template-columns:minmax\(0,1fr\)/,'small phones get readable full-width copy, not a compressed two-column banner');
 }finally{dom.window.close();}
});

test('friends preview explains unavailable invitations without reading people or mutating friendships',async()=>{
 const h=await setup();try{
  const before=h.calls.length;
  h.d.getElementById('open-friends').click();await flush();
  assert.equal(h.d.getElementById('community-friends').hidden,false);
  assert.equal(h.d.querySelector('.community-layout').hidden,true);
  assert.match(h.d.getElementById('community-friends').textContent,/ainda não estão ativadas/);
  assert.equal(h.calls.length,before);
  h.d.getElementById('feed-all').click();await flush();
  assert.equal(h.d.getElementById('community-friends').hidden,true);
  assert.equal(h.d.querySelector('.community-layout').hidden,false);
 }finally{h.close();}
});

async function setup({native=false,enabled=true,streakPost=false,automatic=false,publishState='pending',blockedField=null,streakError=false,streakPending=null,weekRows=null}={}){
 const dom=new JSDOM(read('pages/comunidade.html'),{url:'https://example.invalid/pages/comunidade.html',runScripts:'outside-only'}),w=dom.window,d=w.document,calls=[],listeners=[];
 const posts=[{id:'post-a',alias:'Sol',body:'Um passo de cada vez.',own:false,state:'published',supports:0,...(streakPost?{achievement:{kind:'streak',days:7}}:{})}];
 for(const dialog of d.querySelectorAll('dialog')){dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;dialog.dispatchEvent(new w.Event('close'));};}
 w.achievement=achievement;w.validatePost=validatePost;w.flameColor=flameColor;w.renderStory=async()=>new Blob();w.shareStory=async()=>({supported:false});
 w.mountFriends=mountFriends;w.createFriendsClient=()=>({clear(){},async request(){return {version:1,enabled:false};}});
 w.HTMLCanvasElement.prototype.getContext=()=>({clearRect(){},drawImage(){}});
 if(native)w.Health365StoryShare={isNative:true,supported:true};
 w.createCommunityClient=()=>({clear(){},async streak(){if(streakError)throw new Error('Sequência indisponível.');if(streakPending)return await streakPending;return {kind:'streak',days:7};},async request(action,data,owner){calls.push({action,data,owner});if(action==='publish'){if(blockedField){const e=new Error('Conteúdo não enviado. Revise o texto antes de tentar novamente.');e.moderation=true;e.field=blockedField;throw e;}return {id:data.id,state:publishState};}if(action==='support')return {confirmed:true};return {enabled,moderator:false,posts:!enabled||action==='mine'?[]:posts,...(automatic?{moderationVersion:1,automaticPublishing:true}:{})};}});
 if(weekRows)w.streakLoad=async()=>({days:weekRows});
 w.supabaseClient={auth:{onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}};}}};
 w.Health365Auth={currentUser:async()=>({id:'A'}),profile:async()=>({timezone:'America/Sao_Paulo'})};w.Health365Date={profileDate:()=> '2026-11-14'};
 const source=read('assets/js/pages/community.js').replace(/^import .*;\r?\n/gm,'');await w.eval(`(async()=>{${source}\n})()`);await flush();
 return {dom,w,d,calls,listeners,close:()=>w.close()};
}

async function submitReviewed(h){
 h.d.getElementById('public-alias').value='Estrela';h.d.getElementById('post-body').value='Mensagem de teste local.';
 h.d.querySelector('.community-composer details').open=true;
 h.d.getElementById('community-compose').dispatchEvent(new h.w.Event('submit',{cancelable:true}));await flush();
 h.d.getElementById('public-consent').checked=true;h.d.getElementById('confirm-post').click();await flush();await flush();
}

test('automatic publication uses server receipt, explicit consent and negotiated protocol',async()=>{
 const h=await setup({automatic:true,publishState:'published'});try{
  await submitReviewed(h);
  assert.equal(h.calls.find(x=>x.action==='publish').data.moderationVersion,1);
  assert.equal(h.d.getElementById('post-review').open,false);
  assert.equal(h.d.getElementById('post-body').value,'');
  assert.match(h.d.getElementById('streak-status').textContent,/Publicado no mural/);
 }finally{h.close();}
});

test('review receipt is not mislabeled as published and blocked content stays editable',async()=>{
 const pending=await setup({automatic:true});try{await submitReviewed(pending);assert.match(pending.d.getElementById('streak-status').textContent,/Enviado para revisão/);}finally{pending.close();}
 const h=await setup({automatic:true,blockedField:'body'});try{
  await submitReviewed(h);
  assert.equal(h.d.getElementById('post-review').open,false);
  assert.equal(h.d.getElementById('post-body').value,'Mensagem de teste local.');
  assert.equal(h.d.getElementById('post-body').getAttribute('aria-invalid'),'true');
  assert.equal(h.d.activeElement.id,'post-body');
  assert.match(h.d.getElementById('streak-status').textContent,/não enviado/);
  assert.equal(h.d.getElementById('confirm-post').disabled,false);
 }finally{h.close();}
});

test('restyled achievement only shows supplied days and the support control keeps its confirmed transition',async()=>{
 const h=await setup({streakPost:true});try{
  const card=h.d.querySelector('#community-feed .community-post'),badge=card.querySelector('.community-achievement');
  assert.equal(badge.querySelector('strong').textContent,'7 dias');
  assert.equal(badge.style.getPropertyValue('--community-achievement-color'),flameColor(7));
  assert.equal(badge.querySelectorAll('.community-achievement__art svg').length,1);
  assert.equal(card.querySelector('time'),null,'no invented calendar or timestamp');
  const support=card.querySelector('button[aria-pressed]');support.click();await flush();
  assert.equal(support.textContent,'Celebrado · 1');assert.equal(support.getAttribute('aria-pressed'),'true');
  assert.equal(h.calls.find(c=>c.action==='support').owner,'A');
 }finally{h.close();}
 const empty=await setup();try{assert.equal(empty.d.querySelector('.community-achievement'),null);}finally{empty.close();}
});

test('reference feed keeps secondary actions in a disclosure and celebrates only after receipt',async()=>{
 const h=await setup();try{
  const card=h.d.querySelector('#community-feed .community-post');
  const celebrate=card.querySelector('button[aria-pressed]');
  assert.match(celebrate.textContent,/Celebrar/);
  assert.ok(card.querySelector('details summary[aria-label]'),'secondary controls have an accessible native disclosure');
  assert.equal([...card.querySelectorAll('.community-post-primary button')].length,2);
  celebrate.click();await flush();
  assert.match(celebrate.textContent,/Celebrado.*1/);assert.equal(celebrate.getAttribute('aria-pressed'),'true');
  [...card.querySelectorAll('button')].find(b=>b.textContent.includes('Comentar')).click();
  assert.equal(h.d.getElementById('community-action').open,true);
  assert.match(h.d.getElementById('action-title').textContent,/Responder/);
 }finally{h.close();}
});

test('reference header preserves back and settings destinations with named icon links',()=>{
 const dom=new JSDOM(read('pages/comunidade.html')),d=dom.window.document;
 try{
  const back=d.querySelector('.metric-page-back'),settings=d.querySelector('.metric-page-settings');
  assert.equal(back.getAttribute('href'),'dashboard.html');assert.ok(back.getAttribute('aria-label'));
  assert.equal(settings?.getAttribute('href'),'preferencias.html');assert.ok(settings.getAttribute('aria-label'));
  assert.ok(back.querySelector('svg'));assert.ok(settings.querySelector('svg'));
 }finally{dom.window.close();}
});

test('reference navigation uses home and calendar only in Community, preserving destinations and siblings',()=>{
 for(const [page,home,history]of [['comunidade.html','home','calendar'],['perfil.html','grid','chart']]){
  const dom=new JSDOM('<!doctype html><body></body>',{url:'https://example.invalid/pages/'+page,runScripts:'outside-only'}),w=dom.window,d=w.document;
  try{w.eval(read('assets/js/core/mobile-navigation.js'));d.dispatchEvent(new w.Event('DOMContentLoaded'));
   assert.equal(d.querySelector('.mobile-navigation a[href="dashboard.html"] use').getAttribute('href'),'../assets/icons/ui-icons.svg#'+home);
   assert.equal(d.querySelector('.mobile-navigation a[href="historico.html"] use').getAttribute('href'),'../assets/icons/ui-icons.svg#'+history);
  }finally{w.close();}
 }
});

test('personal achievement is separate from other authors and opens a reviewed story, never a public post',async()=>{
 const h=await setup();try{
  await flush();
  const card=h.d.getElementById('personal-achievement');
  assert.ok(card,'personal streak has its own card before the feed');
  assert.match(card.textContent,/7 dias de constância/);
  card.querySelector('button').click();await flush();await flush();
  assert.equal(h.d.getElementById('story-dialog').open,true);
  assert.equal(h.d.getElementById('story-streak').checked,true);
  assert.equal(h.calls.filter(c=>c.action==='publish').length,0);
 }finally{h.close();}
});

test('unconfirmed personal streak never becomes seven fictional checks or an included story achievement',async()=>{
 const h=await setup({streakError:true});try{
  await flush();assert.equal(h.d.getElementById('personal-title').textContent,'Sua sequência');
  assert.equal(h.d.querySelectorAll('#personal-week .is-confirmed').length,0);
  h.d.getElementById('share-personal').click();await flush();
  assert.equal(h.d.getElementById('story-streak').checked,false);
 }finally{h.close();}
});

test('calendar confirms only success true on matching civil dates, not missing days or truthy strings',async()=>{
 const h=await setup({weekRows:[{data:'2026-11-14',success:true},{data:'2026-11-13',success:'true'},{data:'2026-11-12',success:false}]});try{
  await flush();await flush();
  assert.equal(h.d.querySelectorAll('#personal-week .community-week-day').length,7);
  assert.equal(h.d.querySelectorAll('#personal-week .is-confirmed').length,1);
  assert.match(h.d.querySelector('#personal-week .is-confirmed').getAttribute('aria-label'),/14 de novembro: dia confirmado/);
 }finally{h.close();}
});

test('personal summary discards a delayed response if the SDK account changed before its event',async()=>{
 let finish;const pending=new Promise(resolve=>finish=resolve),h=await setup({streakPending:pending});try{
  h.w.Health365Auth.currentUser=async()=>({id:'B'});finish({kind:'streak',days:7});await flush();await flush();
  assert.equal(h.d.getElementById('personal-title').textContent,'Sua sequência');
  assert.equal(h.d.querySelectorAll('#personal-week .is-confirmed').length,0);
 }finally{h.close();}
});

test('Android offers native sharing without a false download button, even with the mural disabled',async()=>{
 const h=await setup({native:true,enabled:false});try{
  assert.equal(h.d.getElementById('community-compose').hidden,true);
  assert.equal(h.d.getElementById('download-story').hidden,true);
  assert.match(h.d.querySelector('#story-form .community-note').textContent,/menu do Android/);
  h.d.getElementById('open-story').click();await flush();await flush();
  assert.equal(h.d.getElementById('story-dialog').open,true);
  assert.equal(h.d.getElementById('share-story').disabled,false);
  assert.match(h.d.getElementById('story-status').textContent,/Prévia pronta/);
  assert.equal(h.calls.filter(c=>c.action==='publish').length,0);
 }finally{h.close();}
});
test('community controller requires reviewed consent, sends stable owner and no private profile fields',async()=>{
 const h=await setup();try{
  h.d.getElementById('public-alias').value='Lua';h.d.getElementById('post-body').value='Hoje organizei minha rotina!';
  h.d.getElementById('community-compose').dispatchEvent(new h.w.Event('submit',{cancelable:true}));await flush();
  assert.ok(h.d.getElementById('post-review').open);assert.equal(h.calls.filter(x=>x.action==='publish').length,0);
  h.d.getElementById('confirm-post').click();await flush();assert.equal(h.calls.filter(x=>x.action==='publish').length,0);assert.match(h.d.getElementById('review-status').textContent,/Confirme/);
  h.d.getElementById('public-consent').checked=true;h.d.getElementById('confirm-post').click();await flush();await flush();
  const write=h.calls.find(x=>x.action==='publish');assert.equal(write.owner,'A');assert.equal(write.data.alias,'Lua');assert.equal(write.data.streak,false);assert.ok(write.data.id);assert.ok(!('owner'in write.data));assert.ok(!('foto_url'in write.data));
  assert.equal(h.d.getElementById('post-body').value,'');assert.equal(h.d.getElementById('post-review').open,false);
 }finally{h.close();}
});
test('same-account SIGNED_IN keeps the draft; destructive dialog identifies target and focuses Cancel',async()=>{
 const h=await setup();try{
  h.d.getElementById('post-body').value='Rascunho preservado';h.listeners[0]('SIGNED_IN',{user:{id:'A'}});await flush();assert.equal(h.d.getElementById('post-body').value,'Rascunho preservado');
  const report=[...h.d.querySelectorAll('#community-feed button')].find(x=>x.textContent==='Denunciar');report.focus();report.click();
  assert.match(h.d.getElementById('action-description').textContent,/Publicação de Sol/);assert.equal(h.d.getElementById('confirm-action').textContent,'Enviar denúncia');assert.equal(h.d.activeElement.textContent,'Cancelar');
  h.d.querySelector('#community-action [data-close]').click();assert.equal(h.d.getElementById('community-action').open,false);assert.equal(h.d.activeElement,report);
 }finally{h.close();}
});
test('settings navigation preserves form owners, localized clear and no-results recovery',async()=>{
 const dom=new JSDOM(read('pages/preferencias.html'),{url:'https://example.invalid/pages/preferencias.html',runScripts:'outside-only'}),w=dom.window,d=w.document;
 try{w.matchMedia=()=>({matches:false,addEventListener(){}});const form=d.getElementById('appearance-form');w.eval(read('assets/js/core/settings-navigation.js'));d.dispatchEvent(new w.Event('DOMContentLoaded'));await flush();
  assert.equal(d.getElementById('appearance-form'),form);assert.equal(d.querySelectorAll('.settings-workspace').length,1);assert.equal(d.querySelector('header.metric-page-header').children.length,3);
  const search=d.getElementById('settings-search');search.value='não existe';search.dispatchEvent(new w.Event('input'));assert.match(d.querySelector('.settings-search-status').textContent,/Nenhuma/);
  d.querySelector('.settings-search-clear').click();assert.equal(search.value,'');assert.equal(d.activeElement,search);assert.ok([...d.querySelectorAll('.settings-rail a')].every(a=>!a.hidden));
  assert.equal(d.querySelector('a[href="conta.html#privacidade"]').textContent,'Seus dados');
 }finally{w.close();}
});
