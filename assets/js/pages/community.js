import {createCommunityClient,validatePost,achievement,flameColor} from '../features/community.js';
import {renderStory,shareStory} from '../features/achievement-story.js';
import {createFriendsClient} from '../features/friends.js';
import {mountFriends} from '../features/friends-ui.js';
const $=id=>document.getElementById(id),api=createCommunityClient(window.supabaseClient);
let user=null,profile=null,enabled=false,moderator=false,moderationVersion=0,automatic=false,view='feed',offset=0,loading=false,epoch=0,draft=null,action=null,storyBlob=null,storyRevision=0,lastFocus=null,composerDirty=false,replyDirty=false,storyDirty=false,authReady=false,personalConfirmed=false;
const text=(tag,value,className)=>{const e=document.createElement(tag);e.textContent=value;if(className)e.className=className;return e;};
const status=(id,value)=>{$(id).textContent=value;delete $(id).dataset.quiet;};
function fieldError(error,reply=false){const id=error.field==='alias'?(reply?'reply-alias':'public-alias'):error.field==='body'?(reply?'reply-body':'post-body'):error.field==='streak'?'include-streak':null;if(id){const input=$(id);input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',reply?'action-status':'streak-status');input.focus();}}
for(const id of ['public-alias','post-body','reply-alias','reply-body','include-streak'])$(id).addEventListener('input',()=>$(id).removeAttribute('aria-invalid'));
function open(dialog){lastFocus=document.activeElement;dialog.showModal();}
function close(dialog){dialog.close();lastFocus?.focus();}
const friendsUI=mountFriends({document,api:createFriendsClient(window.supabaseClient),getOwner:()=>user?.id,openDialog:open,closeDialog:close});
function clear(){composerDirty=replyDirty=storyDirty=false;epoch++;api.clear();friendsUI.clear();user=null;profile=null;draft=null;action=null;storyBlob=null;storyRevision++;$('community-compose').reset();$('story-form').reset();$('story-canvas').getContext('2d')?.clearRect(0,0,1080,1920);$('community-feed').replaceChildren();for(const d of document.querySelectorAll('dialog[open]'))d.close();location.reload();}
window.addEventListener('beforeunload',event=>{if(composerDirty||replyDirty||storyDirty||friendsUI.hasDraft()){event.preventDefault();event.returnValue='';}});
$('community-compose').addEventListener('input',()=>composerDirty=true);
$('reply-body').addEventListener('input',()=>replyDirty=true);
window.addEventListener('health365:account-cleared',clear);
window.supabaseClient.auth.onAuthStateChange((event,session)=>{if(authReady&&((event==='SIGNED_IN'&&user?.id!==session?.user?.id)||(event==='SIGNED_OUT'&&user)))clear();});
window.addEventListener('pageshow',event=>{if(event.persisted)clear();});
window.addEventListener('pagehide',()=>{epoch++;api.clear();friendsUI.clear();storyBlob=null;draft=null;});
function badge(value){
 const a=achievement(value),wrap=text('div','','community-achievement'),art=text('div','','community-achievement__art'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 28');svg.setAttribute('aria-hidden','true');wrap.style.setProperty('--community-achievement-color',flameColor(a.days));
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d','M13 1C17 7 22 10 22 16A10 10 0 0 1 2 16C2 12 5 8 8 6C7 10 9 12 10 12C14 9 15 5 13 1Z');path.setAttribute('fill','none');path.setAttribute('stroke','#fff');path.setAttribute('stroke-width','1.6');svg.append(path);art.append(svg);
 const copy=text('div','','community-achievement__copy');copy.append(text('strong',`${a.days} ${a.days===1?'dia':'dias'}`),text('span','Um dia de cada vez.'));wrap.append(art,copy);return wrap;
}
function button(label,fn){const b=text('button',label);b.type='button';b.addEventListener('click',fn);return b;}
function actionIcon(kind){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('community-action-icon');
 const paths={celebrate:'m8 13 4-8c.7-1.3 2.5-.4 2 1l-2 5 4-5c1-1.2 2.4 0 1.5 1.2L14 13l4-3c1.2-.8 2.3.8 1.2 1.7L14 17c-3 3-5 4-8 2l-3-2 3-6c.6-1.1 2.2-.5 1.8.8L7 14m10-12 1-1m3 4 2-1M13 1v2',comment:'M20 11c0 4.5-4 8-9 8H8l-5 3 1.4-5C2.9 15.6 2 13.4 2 11c0-4.5 4-8 9-8s9 3.5 9 8Z',more:'M5 12h.01M12 12h.01M19 12h.01'};
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[kind]);svg.append(path);return svg;
}
function celebrateLabel(button,active,count){button.replaceChildren(actionIcon('celebrate'),text('span',`${active?'Celebrado':'Celebrar'}${count?' · '+count:''}`));}
function post(row,withActions=true){
 const card=text('article','','community-post'),head=text('div','','community-post-head'),copy=text('div','');
 copy.append(text('strong',String(row.alias).slice(0,32)));if(row.createdAt){const date=new Date(row.createdAt);if(Number.isFinite(+date)){const time=text('time',date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}));time.dateTime=date.toISOString();copy.append(time);}}
 head.append(text('span',String(row.alias).slice(0,1).toLocaleUpperCase('pt-BR'),'community-avatar'),copy);card.append(head);
 if(row.achievement){try{card.append(badge(row.achievement));}catch{card.append(text('p','Conquista indisponível.'));}}
 if(row.body)card.append(text('p',String(row.body).slice(0,1000)));
 if(row.state&&row.state!=='published')card.append(text('p',row.state==='pending'?'Aguardando revisão':'Oculta do mural','community-note'));
 if(moderator&&view==='queue'){
  const reason=({privacy:'Possível dado pessoal ou link',context:'Relato ou contexto sensível',ambiguous:'Linguagem ambígua',unassessed:'Escrita que precisa de conferência',manual:'Revisão manual solicitada'})[row.reviewReason];
  if(reason)card.append(text('p',reason,'community-note'));
 }
 if(!withActions)return card;
 const controls=text('div','','community-actions community-post-primary'),options=text('details','','community-post-options'),summary=text('summary','');summary.setAttribute('aria-label',`Mais opções da publicação de ${String(row.alias).slice(0,32)}`);summary.title='Mais opções';summary.append(actionIcon('more'));const secondary=text('div','','community-post-secondary');options.append(summary,secondary);
 options.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();options.open=false;summary.focus();}});
 secondary.addEventListener('click',()=>{options.open=false;});
 if(row.state==='published'){
  const support=button('',async()=>{if(!user)return status('feed-status','Entre na sua conta para apoiar uma conquista.');support.disabled=true;try{const result=await api.request('support',{post:row.id,active:!row.supported},user.id);if(result.confirmed){row.supported=!row.supported;row.supports=(Number(row.supports)||0)+(row.supported?1:-1);celebrateLabel(support,row.supported,row.supports);support.setAttribute('aria-pressed',String(row.supported));}}catch(e){status('feed-status',e.message);}finally{support.disabled=false;}});celebrateLabel(support,row.supported,Number(row.supports)||0);support.setAttribute('aria-pressed',String(Boolean(row.supported)));controls.append(support);
  if(!row.parent){const reply=button('',()=>beginAction('reply',row));reply.append(actionIcon('comment'),text('span','Comentar'));controls.append(reply);secondary.append(button('Ver respostas',async()=>{try{const r=await api.request('replies',{post:row.id,offset:0});let list=card.querySelector('.community-replies');if(!list){list=text('div','','community-replies');card.append(list);}list.replaceChildren(...(r.posts||[]).map(p=>post(p)));if(!r.posts?.length)list.append(text('p','Ainda não há respostas publicadas.'));}catch(e){status('feed-status',e.message);}}));}
  secondary.append(button('Denunciar',()=>beginAction('report',row)));
 }
 if(row.own&&row.state!=='hidden')secondary.append(button('Remover',()=>beginAction('remove',row)));
 if(moderator&&view==='queue'){if(row.state==='pending')secondary.append(button('Aprovar',()=>beginAction('approve',row)));if(row.state!=='hidden')secondary.append(button('Ocultar',()=>beginAction('hide',row)));}
 if(secondary.childElementCount)head.append(options);if(controls.childElementCount)card.append(controls);return card;
}
async function load(append=false){
 if(loading)return;loading=true;const current=epoch;const next=append?offset+20:0;
 $('refresh-feed').disabled=true;$('load-more').disabled=true;status('feed-status','Carregando publicações…');
 if(!append)$('community-feed').replaceChildren();
 try{const r=await api.request(view,{offset:next},view==='feed'?null:user?.id);if(current!==epoch)return;
  if(typeof r.enabled!=='boolean'||!Array.isArray(r.posts))throw new Error('A Comunidade precisa da atualização do servidor.');
  enabled=r.enabled;moderator=r.moderator===true;moderationVersion=r.moderationVersion===1?1:0;automatic=moderationVersion===1&&r.automaticPublishing===true;offset=next;
  $('feed-queue').hidden=!moderator;$('feed-mine').hidden=!user;$('community-compose').hidden=!enabled||!user;
  status('community-access',!enabled?'O mural está em preparação. A publicação pública ainda não foi ativada.':!user?'Qualquer visitante pode ler. Entre na sua conta para publicar e interagir.':automatic?'Mensagens sem sinais detectados podem ser publicadas. Casos duvidosos aguardam revisão.':'Escolha um apelido e revise o que deseja compartilhar. O envio passa pela moderação.');
  if(!user&&enabled){const a=text('a','Entrar para participar');a.href='entrar.html';$('community-access').append(' ',a);}
  $('community-feed').append(...r.posts.slice(0,20).map(p=>post(p)));
  status('feed-status',!enabled?'A criação de imagens pessoais continua disponível.':r.posts.length?'Publicações atualizadas.':view==='mine'?'Você ainda não enviou publicações.':'Ainda não há publicações nesta área.');
  if(enabled&&r.posts.length)$('feed-status').dataset.quiet='true';
  $('load-more').hidden=!enabled||r.posts.length<20;
 }catch(e){if(current===epoch){status('feed-status',e.message);status('community-access','Não foi possível consultar o mural. Tente atualizar.');$('community-compose').hidden=true;}}
 finally{if(current===epoch){loading=false;$('refresh-feed').disabled=false;$('load-more').disabled=false;}}
}
async function ownAchievement(){if(!user)throw new Error('Entre na sua conta para confirmar sua sequência.');const owner=user.id,current=epoch;profile??=await window.Health365Auth.profile(owner);if(current!==epoch||owner!==user?.id)throw new Error('A conta mudou. Reabra a comunidade.');if(!profile)throw new Error('Complete seu perfil para consultar sua sequência.');const date=window.Health365Date.profileDate(profile);const a=await api.streak(date,owner);if(current!==epoch||owner!==user?.id)throw new Error('A conta mudou. Reabra a comunidade.');return {...achievement(a),date};}
async function loadPersonal(){
 if(!user){status('personal-description','Entre na sua conta para conferir sua sequência.');return;}
 const current=epoch,owner=user.id;let timer;
 try{
  const a=await ownAchievement(),account=await window.Health365Auth.currentUser();if(current!==epoch||owner!==user?.id||account?.id!==owner)return;
  personalConfirmed=true;status('personal-title',`${a.days} ${a.days===1?'dia':'dias'} de constância!`);status('personal-description','Um dia de cada vez. No seu ritmo.');$('personal-achievement').style.setProperty('--community-achievement-color',flameColor(a.days));$('personal-achievement').style.setProperty('--community-art-ink',a.days>=30&&a.days<50?'#fff':'#162a24');
  if(typeof window.streakLoad!=='function')return;
  const loaded=await Promise.race([window.streakLoad({profile}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Calendário indisponível.')),12000);})]);
  const latest=await window.Health365Auth.currentUser();if(current!==epoch||owner!==user?.id||latest?.id!==owner)return;
  const days=new Map((loaded?.days||[]).map(d=>[d.data,d])),items=[];
  for(let offset=6;offset>=0;offset--){const date=new Date(a.date+'T12:00:00Z');date.setUTCDate(date.getUTCDate()-offset);const key=date.toISOString().slice(0,10),confirmed=days.get(key)?.success===true,label=date.toLocaleDateString('pt-BR',{timeZone:'UTC',day:'numeric',month:'long'}),item=text('div','','community-week-day');
   item.setAttribute('aria-label',`${label}: ${confirmed?'dia confirmado':'sem confirmação de meta'}`);if(confirmed)item.classList.add('is-confirmed');item.append(text('span',date.toLocaleDateString('pt-BR',{timeZone:'UTC',weekday:'short'}).slice(0,1).toLocaleUpperCase('pt-BR')),text('strong',confirmed?'✓':'—'));items.push(item);}
  $('personal-week').replaceChildren(...items);
 }catch{if(current===epoch&&owner===user?.id)status('personal-description',$('personal-title').textContent==='Sua sequência'?'Sua sequência não está confirmada. Confira seus registros no Início.':'Calendário indisponível. A contagem acima foi confirmada.');}
 finally{clearTimeout(timer);}
}
$('post-body').addEventListener('input',()=>status('post-count',`${$('post-body').value.length}/1000`));
$('community-compose').addEventListener('submit',async e=>{e.preventDefault();if(!enabled||!user)return;$('community-fields').disabled=true;status('streak-status','');try{const a=$('include-streak').checked?await ownAchievement():null;const value=validatePost({alias:$('public-alias').value,body:$('post-body').value,streak:!!a,days:a?.days});draft={...value,owner:user.id,id:crypto.randomUUID(),date:a?.date,moderationVersion};$('post-preview').replaceChildren(post({...value,achievement:a},false));$('public-consent').checked=false;status('review-status','');status('review-description',automatic?'Seu apelido e este conteúdo serão analisados automaticamente e poderão ficar públicos após o envio. Casos duvidosos aguardam revisão.':'Seu apelido e este conteúdo poderão ser vistos por qualquer visitante após a revisão.');$('confirm-post').textContent=automatic?'Publicar mensagem':'Enviar para revisão';open($('post-review'));}catch(error){$('community-fields').disabled=false;status('streak-status',error.message);fieldError(error);}finally{$('community-fields').disabled=false;}});
$('confirm-post').addEventListener('click',async()=>{
 if(!draft||!user||draft.owner!==user.id)return;if(!$('public-consent').checked)return status('review-status','Confirme que deseja tornar este conteúdo público.');
 const b=$('confirm-post');b.disabled=true;status('review-status','Analisando o envio…');
 try{
  const r=await api.request('publish',{id:draft.id,alias:draft.alias,body:draft.body,streak:draft.streak,...(draft.streak?{expectedDays:draft.days,date:draft.date}:{}),...(draft.moderationVersion===1?{moderationVersion:1}:{})},draft.owner);
  if(r.id!==draft.id||!['pending','published'].includes(r.state))throw new Error('O envio não foi confirmado. Confira Minhas publicações.');
  close($('post-review'));draft=null;composerDirty=false;$('post-body').value='';$('include-streak').checked=false;status('post-count','0/1000');setView('mine');status('streak-status',r.state==='published'?'Publicado no mural.':'Enviado para revisão. Ainda não aparece no mural público.');
 }catch(e){
  if(e.moderation===true){close($('post-review'));draft=null;status('streak-status',e.message);fieldError(e);}
  else status('review-status',e.message+' O identificador foi mantido: não crie outra publicação antes de conferir Minhas publicações.');
 }finally{b.disabled=false;}
});
function setView(next,connect=false){if(loading)return;view=next;for(const [id,v]of [['feed-all','feed'],['feed-friends','friends'],['feed-mine','mine'],['feed-queue','queue']])$(id).setAttribute('aria-pressed',String(v===next||(id==='feed-all'&&next!=='friends')));$('community-friends').hidden=next!=='friends';document.querySelector('.community-layout').hidden=next==='friends';if(next==='friends'){$('friends-title').focus();void friendsUI.open({connect});return;}void load();}
$('feed-all').onclick=()=>setView('feed');$('feed-friends').onclick=()=>setView('friends');$('open-friends').onclick=()=>setView('friends',true);$('friends-back').onclick=()=>{setView('feed');$('feed-all').focus();};$('feed-mine').onclick=()=>setView('mine');$('feed-queue').onclick=()=>setView('queue');$('refresh-feed').onclick=()=>load();$('load-more').onclick=()=>load(true);
function beginAction(kind,row){
 if(!user)return status('feed-status','Entre na sua conta para interagir.');action={kind,row,id:crypto.randomUUID(),owner:user.id,moderationVersion};
 const reply=kind==='reply',report=kind==='report';for(const id of ['reply-alias-label','reply-alias','reply-body-label','reply-body'])$(id).hidden=!reply;for(const id of ['report-label','report-reason'])$(id).hidden=!report;
 $('reply-alias').value=$('public-alias').value;$('reply-body').value='';status('action-status','');
 status('action-title',({reply:'Responder à publicação',report:'Denunciar publicação',remove:'Remover sua publicação?',approve:'Aprovar publicação?',hide:'Ocultar publicação?'})[kind]);
 status('action-description',`Publicação de ${String(row.alias).slice(0,32)}. `+(reply?(automatic?'Sua resposta será analisada e poderá ficar pública após o envio. Não compartilhe dados pessoais.':'Sua resposta será pública após revisão. Não compartilhe dados pessoais.'):report?'A denúncia é enviada apenas à moderação.':'Remover ou ocultar um tópico também oculta suas respostas.'));
 $('confirm-action').textContent=({reply:automatic?'Enviar resposta':'Enviar resposta para revisão',report:'Enviar denúncia',remove:'Remover publicação',approve:'Aprovar publicação',hide:'Ocultar publicação'})[kind];
 replyDirty=false;open($('community-action'));if(!reply)$('community-action').querySelector('[data-close]').focus();
}
$('action-form').addEventListener('submit',async e=>{e.preventDefault();if(!action||action.owner!==user?.id)return;const b=$('confirm-action');b.disabled=true;try{
 let name=action.kind,data={post:action.row.id};if(name==='reply'){const v=validatePost({alias:$('reply-alias').value,body:$('reply-body').value});name='publish';data={id:action.id,parent:action.row.id,alias:v.alias,body:v.body,streak:false,...(action.moderationVersion===1?{moderationVersion:1}:{})};}else if(name==='report')data.reason=$('report-reason').value;else if(name==='approve'||name==='hide'){data.state=name==='approve'?'published':'hidden';name='moderate';}
 const r=await api.request(name,data,action.owner);if(action.kind==='reply'?(r.id!==action.id||!['pending','published'].includes(r.state)):!r.confirmed)throw new Error('Operação não confirmada. Atualize antes de repetir.');const message=action.kind==='reply'?(r.state==='published'?'Resposta publicada.':'Resposta enviada para revisão.'):action.kind==='report'?'Denúncia enviada à moderação.':'Alteração confirmada.';close($('community-action'));action=null;replyDirty=false;await load();status('feed-status',message);
 }catch(error){status('action-status',error.message);fieldError(error,true);}finally{b.disabled=false;}});
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>close(b.closest('dialog'));
for(const d of document.querySelectorAll('dialog'))d.addEventListener('close',()=>{lastFocus?.focus();if(d.id==='story-dialog'){storyRevision++;storyBlob=null;}});
let storyAchievement=null,renderTimer;
async function updateStory(){
 const revision=++storyRevision;storyBlob=null;$('share-story').disabled=true;$('download-story').disabled=true;status('story-count',`${$('story-message').value.length}/160`);$('story-alias').disabled=!$('story-name').checked;
 try{if($('story-streak').checked&&!storyAchievement)storyAchievement=await ownAchievement();if(revision!==storyRevision)return;
  const offscreen=document.createElement('canvas');const blob=await renderStory(offscreen,{streak:$('story-streak').checked?storyAchievement:null,message:$('story-message').value,style:$('story-style').value,alias:$('story-alias').value,includeAlias:$('story-name').checked});
  if(revision!==storyRevision||!$('story-dialog').open)return;const canvas=$('story-canvas');canvas.getContext('2d').clearRect(0,0,1080,1920);canvas.getContext('2d').drawImage(offscreen,0,0);storyBlob=blob;$('share-story').disabled=false;$('download-story').disabled=false;status('story-status','Prévia pronta. Confira o conteúdo antes de compartilhar.');
 }catch(e){if(revision===storyRevision)status('story-status',e.message);}
}
function openStory(includeStreak=false){storyAchievement=null;if(includeStreak)$('story-streak').checked=true;open($('story-dialog'));void updateStory();}
$('open-story').onclick=()=>openStory();$('share-personal').onclick=()=>openStory(personalConfirmed);
$('story-form').onsubmit=e=>e.preventDefault();$('story-form').addEventListener('input',()=>{storyDirty=true;storyBlob=null;$('share-story').disabled=true;$('download-story').disabled=true;clearTimeout(renderTimer);renderTimer=setTimeout(updateStory,180);});
$('share-story').onclick=async()=>{if(!storyBlob)return;const b=$('share-story');b.disabled=true;try{const r=await shareStory(storyBlob);status('story-status',r.native?'Confira o aplicativo escolhido para concluir o envio. O Health365 não confirma a postagem.':r.supported?'A imagem foi entregue ao compartilhamento. Confira o aplicativo escolhido para concluir o envio.':'Este navegador não compartilha arquivos diretamente. Use Baixar PNG e selecione a imagem nos seus stories.');}catch(e){status('story-status',e.name==='AbortError'?'Compartilhamento cancelado. Nada foi publicado pelo Health365.':window.Health365StoryShare?.isNative?'Não foi possível abrir o compartilhamento. Tente novamente.':'Não foi possível compartilhar. Você ainda pode baixar o PNG.');}finally{b.disabled=!storyBlob;}};
if(window.Health365StoryShare?.isNative){$('download-story').hidden=true;$('story-form').querySelector('.community-note').textContent='Imagem de 1080 × 1920. Use Compartilhar imagem e escolha o aplicativo no menu do Android. Stories aparece somente quando o aplicativo de destino oferece essa opção. Nada é publicado automaticamente.';}
$('download-story').onclick=()=>{if(!storyBlob)return;if(window.Capacitor?.isNativePlatform?.())return status('story-status','A exportação de arquivos neste APK precisa de integração nativa. Abra a Comunidade no navegador para baixar ou compartilhar.');const url=URL.createObjectURL(storyBlob),a=document.createElement('a');a.href=url;a.download='minha-conquista-health365.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status('story-status','Download solicitado ao navegador. Confira sua pasta de downloads.');};
try{user=await window.Health365Auth.currentUser();void loadPersonal();await load();}catch(e){status('community-access',e.message);status('feed-status','Não foi possível iniciar a Comunidade. Recarregue para tentar novamente.');}finally{authReady=true;}
