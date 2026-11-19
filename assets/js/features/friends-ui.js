import {inviteCode,normalizeCode} from './friends.js';

// The Community owns the native dialogs, theme and navigation. This module owns
// only the private-friendship forms, reviewed operation and list projection.
export function mountFriends({document:doc,api,getOwner,openDialog,closeDialog}){
 const $=id=>doc.getElementById(id),win=doc.defaultView,dialog=$('friend-action');
 let epoch=0,readSerial=0,loading=false,busy=false,ready=false,savedAlias=null,inviteExpiry=null,ownCode='',ownCodeVersion=null,messageCodeVersion=null,aliasDirty=false,pending=null,mode='list',offset=0,hasMore=false,contextOwner=null;
 const alive=(version,owner)=>version===epoch&&owner===getOwner();
 const say=(id,message)=>{$(id).textContent=message;};
 const node=(tag,value,className)=>{const e=doc.createElement(tag);e.textContent=value;if(className)e.className=className;return e;};
 function controls(){
  const locked=busy||!!pending;
  for(const e of $('friends-controls').querySelectorAll('.friend-write,input:not(#friend-code)'))e.disabled=locked;
  $('friend-new-code').disabled=locked||!savedAlias;$('friend-revoke-code').disabled=locked||!inviteExpiry;
  $('friend-review-request').disabled=locked||!savedAlias;$('friend-show-invite').disabled=locked;
  $('friend-code').disabled=!ownCode;$('friend-show-code').disabled=locked||!ownCode;$('friend-copy-code').disabled=locked||!ownCode;
  $('friend-invitation-message').disabled=locked||!ownCode;$('friend-share-invitation').disabled=locked||!ownCode;$('friend-copy-invitation').disabled=locked||!ownCode;
  for(const e of $('friends-list').querySelectorAll('button'))e.disabled=locked||!ready;
  for(const id of ['friends-refresh','friends-list-mode','friends-blocked-mode'])$(id).disabled=busy||loading;
  $('friends-prev').disabled=busy||loading||offset===0;$('friends-next').disabled=busy||loading||!hasMore;
  $('friend-pending-note').hidden=!pending?.uncertain;$('friend-retry').hidden=!pending?.uncertain;
  $('friend-confirm-action').disabled=busy;$('friend-cancel-action').disabled=busy;
 }
 function codeView(){
  $('friend-code').value=ownCode?ownCode.match(/.{1,4}/g).join('-'):'';$('friend-code').type='password';$('friend-show-code').setAttribute('aria-pressed','false');$('friend-show-code').setAttribute('aria-label','Mostrar código privado');$('friend-show-code').textContent='Mostrar código';
  say('friend-expiry',inviteExpiry?`Convite válido até ${new Date(inviteExpiry).toLocaleString('pt-BR')}.${ownCode?'':' O código não fica salvo aqui. Gere outro para substituí-lo.'}`:'Nenhum convite ativo confirmado.');
 }
 function clearInvitation(){messageCodeVersion=null;$('friend-invitation').hidden=true;$('friend-invitation-message').value='';say('friend-invitation-status','');}
 function publicLandingUrl(){
  if(!win.Capacitor?.isNativePlatform?.()&&win.location.protocol==='https:'&&!['localhost','127.0.0.1'].includes(win.location.hostname))return new URL('/pages/landing.html',win.location.origin).href;
  const configured=win.HEALTH365_CONFIG?.publicSiteUrl;
  if(typeof configured==='string'&&configured){try{const url=new URL(configured);if(url.protocol==='https:')return new URL('/pages/landing.html',url.origin).href;}catch{}}
  return null;
 }
 function prepareInvitation(){
  if(!ownCode||!savedAlias)return clearInvitation();
  $('friend-invitation').hidden=false;
  if(messageCodeVersion===ownCodeVersion)return;
  const formatted=ownCode.match(/.{1,4}/g).join('-'),url=publicLandingUrl();
  $('friend-invitation-message').value=`Oi! Estou usando o Health365 para acompanhar hábitos saudáveis e queria ter você por perto.\n\nBaixe ou abra o Health365${url?` por aqui: ${url}`:' pelo site oficial'} e, em Comunidade > Amigos, envie um pedido usando meu código privado: ${formatted}\n\nMeu apelido é ${savedAlias}. O convite vale por 24 horas; eu ainda preciso aceitar seu pedido. Vamos nessa?`;
  messageCodeVersion=ownCodeVersion;say('friend-invitation-status','Mensagem pronta. Edite à vontade; o código privado continuará incluído ao compartilhar.');
 }
 function invitationText(){
  const formatted=ownCode.match(/.{1,4}/g).join('-'),url=publicLandingUrl(),custom=$('friend-invitation-message').value.trim();
  const required=`\n\nBaixe ou abra o Health365${url?` por aqui: ${url}`:' pelo site oficial'} e envie um pedido em Comunidade > Amigos usando meu código privado: ${formatted}. Meu apelido é ${savedAlias}. O convite vale por 24 horas e eu preciso aceitar.`;
  const plain=ownCode.toLowerCase(),normalized=custom.replace(/[\s-]/g,'').toLowerCase();
  return normalized.includes(plain)?custom:`${custom}${required}`.trim();
 }
 async function shareInvitation(){
  if(!ownCode||busy||pending)return;const message=invitationText(),native=win.Capacitor?.isNativePlatform?.()&&win.Capacitor?.Plugins?.Share?.share;
  try{
   if(native){await win.Capacitor.Plugins.Share.share({title:'Convite para o Health365',dialogTitle:'Convidar para o Health365',text:message});say('friend-invitation-status','Convite enviado ao menu de compartilhamento. Confira o app escolhido para concluir o envio.');}
   else if(typeof win.navigator.share==='function'){await win.navigator.share({title:'Convite para o Health365',text:message});say('friend-invitation-status','Convite enviado ao menu de compartilhamento. Confira o app escolhido para concluir o envio.');}
   else if(win.navigator.clipboard?.writeText){await win.navigator.clipboard.writeText(message);say('friend-invitation-status','Mensagem personalizada copiada. Agora escolha onde enviar.');}
   else throw new Error();
  }catch(error){if(error?.name==='AbortError')say('friend-invitation-status','Compartilhamento cancelado. Nada foi enviado.');else say('friend-invitation-status','Não foi possível compartilhar automaticamente. Use Copiar mensagem e envie pelo app que preferir.');}
 }
 function fieldError(id,message){say('friends-status',message);$(id).setAttribute('aria-invalid','true');$(id).focus();}
 function begin(action,data,title,description,label){
  if(busy)return;
  if(pending){showPending();return;}
  const owner=getOwner();if(!owner)return say('friends-status','Entre na sua conta para usar Amigos.');
  pending={action,data:Object.freeze({id:win.crypto.randomUUID(),...data}),owner,version:epoch,title,description,label,uncertain:false};
  showPending();controls();
 }
 function showPending(){
  if(!pending)return;say('friend-action-title',pending.title);say('friend-action-description',pending.description);say('friend-operation-status',pending.uncertain?'A resposta anterior não foi confirmada. Esta tentativa mantém o mesmo identificador e os mesmos dados.':'');$('friend-confirm-action').textContent=pending.uncertain?'Tentar a mesma ação novamente':pending.label;
  if(!dialog.open)openDialog(dialog);$('friend-cancel-action').focus();
 }
 function rowAction(label,action,data,row,description){const b=node('button',label,'community-secondary friend-write');b.type='button';b.addEventListener('click',()=>begin(action,data,`${label}: ${row.alias}`,`${row.alias}. ${description}`,label));return b;}
 function renderRows(rows){
  const fragment=doc.createDocumentFragment(),groups=mode==='blocked'?[['blocked','Pessoas bloqueadas']]:[['incoming','Pedidos recebidos'],['accepted','Amigos'],['outgoing','Pedidos enviados']];
  for(const [state,title]of groups){const selected=rows.filter(r=>r.state===state);if(!selected.length)continue;const group=node('section','','friends-group');group.append(node('h3',title));
   for(const row of selected){const card=node('article','','friend-person'),head=node('div','','community-post-head');card.dataset.relationship=row.id;head.append(node('span',Array.from(row.alias)[0].toLocaleUpperCase('pt-BR'),'community-avatar'),node('strong',row.alias));card.append(head);const actions=node('div','','community-actions');
    if(state==='incoming'){actions.append(rowAction('Aceitar','respond',{relationship:row.id,accept:true},row,'Seu apelido entrará na lista privada desta pessoa. Nenhum dado de saúde será compartilhado.'),rowAction('Recusar','respond',{relationship:row.id,accept:false},row,'Este pedido será encerrado, sem criar amizade.'));}
    if(state==='outgoing')actions.append(rowAction('Cancelar pedido','cancel',{relationship:row.id},row,'O pedido pendente será cancelado.'));
    if(state==='accepted')actions.append(rowAction('Remover amizade','remove',{relationship:row.id},row,'A conexão será removida das duas listas. Registros de saúde não serão apagados.'));
    if(state==='blocked')actions.append(rowAction('Desbloquear','unblock',{block:row.id},row,'Novos pedidos por código poderão ser enviados. A amizade anterior não será restaurada automaticamente.'));
    else actions.append(rowAction('Bloquear','block',{relationship:row.id},row,'A conexão e os pedidos entre vocês serão removidos. Novos pedidos ficarão impedidos até você desbloquear. O Health365 não envia aviso de bloqueio.'));
    card.append(actions);group.append(card);
   }fragment.append(group);
  }$('friends-list').replaceChildren(fragment);
 }
 function invitationMetadata(result){inviteExpiry=result.inviteExpiresAt||null;if(ownCode&&result.inviteVersion!==ownCodeVersion){ownCode='';ownCodeVersion=null;clearInvitation();}}
 function unavailable(){ready=false;savedAlias=null;inviteExpiry=ownCodeVersion=null;ownCode='';clearInvitation();codeView();$('friends-controls').hidden=true;$('friends-list').replaceChildren();say('friends-status','Amizades ainda não estão ativadas neste servidor. A equipe precisa instalar a atualização do banco antes de gerar convites.');}
 function recovery(error){clear();say('friends-status',error.message);$('friends-login').href=error.accountChanged?'comunidade.html':'conta.html';$('friends-login').textContent=error.accountChanged?'Reabrir Amigos':'Confirmar segurança da conta';$('friends-login').hidden=false;}
 async function loadList(nextOffset=offset){
  if(loading||busy)return false;const owner=getOwner(),version=epoch,serial=++readSerial;if(!owner)return false;
  const focusedPerson=$('friends-list').contains(doc.activeElement)?doc.activeElement.closest('.friend-person')?.dataset.relationship:null;
  loading=true;ready=false;controls();say('friends-list-status','Conferindo sua lista privada…');
  try{const result=await api.request(mode,{offset:nextOffset},owner);if(!alive(version,owner)||serial!==readSerial)return false;
   if(!result.enabled){unavailable();return false;}
   savedAlias=result.alias;invitationMetadata(result);if(!aliasDirty)$('friend-alias').value=savedAlias||'';
   offset=result.offset;hasMore=result.hasMore;renderRows(result.rows);ready=true;codeView();
   say('friends-page',`Página ${Math.floor(offset/20)+1}`);say('friends-list-status',result.rows.length?'Lista privada atualizada.':mode==='blocked'?'Você não tem pessoas bloqueadas.':'Você ainda não tem amizades ou pedidos nesta página.');
   if(focusedPerson){loading=false;controls();const card=Array.from($('friends-list').querySelectorAll('.friend-person')).find(e=>e.dataset.relationship===focusedPerson);(card?.querySelector('button')||$('friends-list-status')).focus();}return true;
  }catch(error){if(alive(version,owner)&&serial===readSerial){if(error.accountChanged||error.reason==='auth')recovery(error);else say('friends-list-status','Não foi possível atualizar. A lista pode estar desatualizada; tente Atualizar lista.');}return false;}
  finally{if(alive(version,owner)&&serial===readSerial){loading=false;controls();}}
 }
 async function open({connect=false}={}){
  const owner=getOwner();if(contextOwner!==owner)clear();if(connect)$('friends-connect').open=true;if(loading||busy)return;contextOwner=owner;
  const version=epoch,serial=++readSerial;$('friends-login').hidden=!!owner;
  if(!owner){unavailable();$('friends-login').href='entrar.html';$('friends-login').textContent='Entrar para abrir Amigos';say('friends-status','Entre na sua conta para ver sua lista privada de amigos.');return;}
  say('friends-status','Conferindo a disponibilidade de Amigos…');
  try{const result=await api.request('capabilities',{},owner);if(!alive(version,owner)||serial!==readSerial)return;
   if(!result.enabled){unavailable();return;}
   savedAlias=result.alias;invitationMetadata(result);if(!aliasDirty)$('friend-alias').value=savedAlias||'';$('friends-controls').hidden=false;if(!savedAlias)$('friends-connect').open=true;codeView();controls();say('friends-status','Somente seu apelido de amizade é mostrado às pessoas conectadas por convite.');await loadList(0);
  }catch(error){if(alive(version,owner)){if(error.accountChanged||error.reason==='auth')recovery(error);else{unavailable();say('friends-status',error.message);}}}
 }
 $('friends-profile').addEventListener('submit',event=>{event.preventDefault();const alias=$('friend-alias').value.trim();if(alias.length<2||alias.length>32||/[\u0000-\u001f\u007f]/.test(alias))return fieldError('friend-alias','Escolha um apelido de 2 a 32 caracteres, sem quebras de linha.');begin('profile',{alias},'Salvar apelido para amizades?','Este apelido ficará visível somente a quem se conectar com você por código. Não use e-mail, escola ou nome completo.','Salvar apelido');});
 $('friends-request').addEventListener('submit',event=>{event.preventDefault();if(!savedAlias)return fieldError('friend-alias','Escolha e salve seu apelido primeiro.');let value;try{value=normalizeCode($('friend-invite-input').value);}catch(error){return fieldError('friend-invite-input',error.message);}begin('request',{code:value},'Enviar pedido de amizade?',`O dono deste código poderá ver seu apelido ${savedAlias} para decidir se aceita. Nenhum registro de saúde será enviado.`,'Enviar pedido');});
 $('friend-new-code').addEventListener('click',()=>{if(!savedAlias)return fieldError('friend-alias','Escolha e salve seu apelido primeiro.');begin('invite',{code:inviteCode()},'Gerar código privado?','O convite vale por 24 horas e não adiciona ninguém automaticamente. Um código anterior será invalidado, mas pedidos já recebidos permanecem. Compartilhe apenas com quem você conhece.','Gerar código');});
 $('friend-revoke-code').addEventListener('click',()=>begin('revoke_invite',{},'Revogar seu código?','O código atual deixará de aceitar novos pedidos. Pedidos recebidos e amizades existentes não são removidos.','Revogar código'));
 $('friend-confirm-action').addEventListener('click',async()=>{
  const operation=pending;if(!operation||busy||!alive(operation.version,operation.owner))return;busy=true;controls();say('friend-operation-status','Conferindo a confirmação…');
  try{const receipt=await api.request(operation.action,operation.data,operation.owner);if(!alive(operation.version,operation.owner)||pending!==operation)return;
   if(receipt.id!==operation.data.id||receipt.confirmed!==true)throw new Error('A resposta não foi confirmada.');
   if(operation.action==='profile'){savedAlias=operation.data.alias;aliasDirty=false;}
   if(operation.action==='invite'){ownCode=operation.data.code;ownCodeVersion=operation.data.id;inviteExpiry=receipt.expiresAt;}
   if(operation.action==='revoke_invite'){ownCode='';inviteExpiry=ownCodeVersion=null;clearInvitation();}
   if(operation.action==='request')$('friend-invite-input').value='';
   pending=null;busy=false;codeView();prepareInvitation();controls();closeDialog(dialog);const refreshed=await loadList(0);
   if(alive(operation.version,operation.owner))say('friends-status',refreshed?'Ação confirmada. Confira sua lista atualizada.':'Ação confirmada, mas a lista ainda precisa ser atualizada. Use Atualizar lista.');
  }catch(error){if(!alive(operation.version,operation.owner)||pending!==operation)return;
   if(error.accountChanged||error.reason==='auth'){recovery(error);return;}
   if(error.known){if(operation.action==='invite'&&error.reason==='unavailable'){ownCode='';inviteExpiry=ownCodeVersion=null;codeView();}pending=null;busy=false;controls();closeDialog(dialog);say('friends-status',error.message);if(error.reason==='rejected'||error.reason==='needsAlias')fieldError('friend-alias',error.message);else if(error.reason==='unavailable'&&operation.action==='request')fieldError('friend-invite-input',error.message);}
   else {operation.uncertain=true;say('friend-operation-status','Não foi possível confirmar. Não inicie outra ação: tente novamente com este mesmo identificador.');$('friend-confirm-action').textContent='Tentar a mesma ação novamente';}
  }finally{if(alive(operation.version,operation.owner)){busy=false;controls();}}
 });
 function cancel(){if(busy)return;if(pending&&!pending.uncertain)pending=null;closeDialog(dialog);controls();if(pending?.uncertain)$('friend-retry').focus();}
 $('friend-cancel-action').addEventListener('click',cancel);dialog.addEventListener('cancel',event=>{event.preventDefault();cancel();});
 $('friend-retry').addEventListener('click',showPending);
 $('friend-show-code').addEventListener('click',()=>{if(!ownCode||busy||pending)return;const show=$('friend-code').type==='password';$('friend-code').type=show?'text':'password';$('friend-show-code').textContent=show?'Ocultar código':'Mostrar código';$('friend-show-code').setAttribute('aria-label',show?'Ocultar código privado':'Mostrar código privado');$('friend-show-code').setAttribute('aria-pressed',String(show));});
 $('friend-show-invite').addEventListener('click',()=>{if(busy||pending)return;const show=$('friend-invite-input').type==='password';$('friend-invite-input').type=show?'text':'password';$('friend-show-invite').textContent=show?'Ocultar código recebido':'Mostrar código recebido';$('friend-show-invite').setAttribute('aria-label',show?'Ocultar código recebido':'Mostrar código recebido');$('friend-show-invite').setAttribute('aria-pressed',String(show));});
 $('friend-copy-code').addEventListener('click',async()=>{if(!ownCode||busy||pending)return;const owner=getOwner(),version=epoch;try{if(!win.navigator.clipboard?.writeText)throw new Error();await win.navigator.clipboard.writeText($('friend-code').value);if(alive(version,owner))say('friend-expiry','Código copiado. Compartilhe somente com pessoas que você conhece.');}catch{if(alive(version,owner))say('friend-expiry','Não foi possível copiar automaticamente. Use Mostrar código e copie o campo.');}});
 $('friend-invitation-message').addEventListener('input',()=>say('friend-invitation-status',`${$('friend-invitation-message').value.length}/700 caracteres. O código será mantido no compartilhamento.`));
 $('friend-share-invitation').addEventListener('click',()=>void shareInvitation());
 $('friend-copy-invitation').addEventListener('click',async()=>{if(!ownCode||busy||pending)return;try{await win.navigator.clipboard.writeText(invitationText());say('friend-invitation-status','Mensagem personalizada copiada. Agora escolha onde enviar.');}catch{say('friend-invitation-status','Não foi possível copiar. Selecione o texto da mensagem manualmente.');}});
 $('friend-alias').addEventListener('input',()=>{aliasDirty=true;$('friend-alias').removeAttribute('aria-invalid');});$('friend-invite-input').addEventListener('input',()=>$('friend-invite-input').removeAttribute('aria-invalid'));
 $('friends-refresh').addEventListener('click',()=>{void loadList(0);});
 for(const [id,value]of [['friends-list-mode','list'],['friends-blocked-mode','blocked']])$(id).addEventListener('click',()=>{if(loading||busy)return;mode=value;for(const [key,kind]of [['friends-list-mode','list'],['friends-blocked-mode','blocked']])$(key).setAttribute('aria-pressed',String(kind===mode));void loadList(0);});
 $('friends-prev').addEventListener('click',()=>{void loadList(Math.max(0,offset-20));});$('friends-next').addEventListener('click',()=>{if(hasMore)void loadList(offset+20);});
 function clear(){epoch++;readSerial++;api.clear();pending=null;busy=loading=ready=aliasDirty=false;savedAlias=inviteExpiry=contextOwner=null;ownCode='';clearInvitation();offset=0;hasMore=false;mode='list';$('friends-profile').reset();$('friends-request').reset();$('friends-list').replaceChildren();$('friends-controls').hidden=true;$('friends-connect').open=false;$('friend-invite-input').type='password';$('friend-show-invite').textContent='Mostrar código recebido';$('friend-show-invite').setAttribute('aria-label','Mostrar código recebido');$('friend-show-invite').setAttribute('aria-pressed','false');$('friends-list-mode').setAttribute('aria-pressed','true');$('friends-blocked-mode').setAttribute('aria-pressed','false');for(const id of ['friend-alias','friend-invite-input'])$(id).removeAttribute('aria-invalid');say('friend-action-title','Confira a ação');for(const id of ['friend-action-description','friend-operation-status','friends-list-status'])say(id,'');say('friends-page','Página 1');codeView();if(dialog.open)closeDialog(dialog);controls();}
 controls();return {open,clear,hasDraft:()=>aliasDirty||!!$('friend-invite-input').value.trim()||!!pending?.uncertain||busy};
}
