import {createAccountServices,releaseInfo} from '../features/account-services.js';
import {createSessionServices,describeDevice,devicePresentation} from '../features/account-sessions.js';

const $=id=>document.getElementById(id),h=window.Health365FormFields,client=window.supabaseClient;
const feedbackForm=$('feedback-form'),feedbackGuard=h.protect(feedbackForm);
let service,owner,busy=false,enrollment=null,factors=[],version='',feedbackPending=null,capabilities,generation=0,nextFocus=null,backendMfaReady=false,deletionRecord=null;
let sessionsService,sessionsSnapshot=null,sessionDetailsRevision=0;
const say=text=>{$('account-status').textContent=text;$('account-status').hidden=!text;};
const native=()=>Boolean(window.Capacitor?.isNativePlatform?.()||window.androidBridge);
function clearSecret(){enrollment=null;$('mfa-secret').value='';$('mfa-qr').removeAttribute('src');$('mfa-enrollment').hidden=true;$('enroll-code').value='';}
function focusWhenReady(node){if(busy)nextFocus=node;else node.focus();}
function lock(value){busy=value;document.querySelectorAll('main button,main input,main select,main textarea').forEach(node=>{if(!node.closest('dialog'))node.disabled=value;});if(!value){$('account-reload').disabled=Boolean(enrollment);$('mfa-start').disabled=Boolean(enrollment)||!backendMfaReady;$('sessions-end-others').disabled=!sessionsSnapshot||sessionsSnapshot.total<2;document.querySelectorAll('.account-device-row').forEach(node=>{node.disabled=!sessionsSnapshot;});feedbackForm.querySelectorAll('input,select,textarea').forEach(node=>{node.disabled=Boolean(feedbackPending);});}}
async function action(work){if(busy)return;lock(true);try{await work();}catch(error){say(error?.code==='SESSION'?error.message:'Não foi possível confirmar. Verifique a conexão e tente novamente; nenhuma alteração foi presumida.');}finally{lock(false);if(nextFocus){nextFocus.focus();nextFocus=null;}}}
async function showAccountConfirmation(title,text,label){
  const dialog=$('account-confirm');if(dialog.open)return false;$('account-confirm-title').textContent=title;$('account-confirm-text').textContent=text;$('account-confirm-action').textContent=label;
  return new Promise(resolve=>{dialog.returnValue='cancel';dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true});dialog.showModal();});
}
async function getFactors(){await service.session();const {data,error}=await h.request(()=>client.auth.mfa.listFactors());if(error)throw error;await service.session();factors=(data?.all||[]).filter(item=>item.factor_type==='totp');return factors;}
async function renderFactors(){
  await getFactors();const verified=factors.filter(item=>item.status==='verified');
  $('mfa-state').textContent=verified.length?`Proteção ativada · ${verified.length} autenticador(es) confirmado(s).`:'Proteção opcional ainda não ativada.';
  $('mfa-factors').replaceChildren();
  for(const item of factors){const li=document.createElement('li'),label=document.createElement('span'),button=document.createElement('button');label.textContent=`${item.friendly_name||'Autenticador'}${item.status==='verified'?'':' · configuração não concluída'}`;button.type='button';button.textContent='Remover';button.setAttribute('aria-label',`Remover ${label.textContent}`);
    button.addEventListener('click',async()=>{if(busy)return;if(!await showAccountConfirmation('Remover autenticador?',item.status!=='verified'?'Esta configuração não foi ativada. Removê-la libera espaço para tentar novamente.':verified.length===1?'Este é seu último autenticador. Removê-lo desativa a verificação em duas etapas.':'Você não poderá mais usar este autenticador para entrar.','Remover autenticador'))return;
      void action(async()=>{await service.session();const assurance=await client.auth.mfa.getAuthenticatorAssuranceLevel();if(assurance.error||(item.status==='verified'&&assurance.data?.currentLevel!=='aal2'))throw new Error();const {error}=await h.request(()=>client.auth.mfa.unenroll({factorId:item.id}));if(error)throw error;await service.session();await renderFactors();say('Autenticador removido.');});});li.append(label,button);$('mfa-factors').append(li);}
}
async function verify(factorId,code){
  await service.session();const challenge=await h.request(()=>client.auth.mfa.challenge({factorId}));if(challenge.error)throw challenge.error;
  const result=await h.request(()=>client.auth.mfa.verify({factorId,challengeId:challenge.data.id,code}));if(result.error)throw result.error;await service.session();
}
function renderSessions(value){
  sessionsSnapshot=value;$('sessions-list').replaceChildren();
  const format=value=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(value));
  for(const row of value.sessions){
    const li=document.createElement('li'),button=document.createElement('button'),icon=document.createElement('span'),body=document.createElement('span'),name=document.createElement('span'),title=document.createElement('strong'),refreshed=document.createElement('span');
    const device=describeDevice(row.userAgent);button.type='button';button.className='account-device-row';button.setAttribute('aria-label',`Ver sessão ${device}${row.current?' neste dispositivo':''}`);
    const presentation=devicePresentation(row.userAgent,row.deviceKind);
    icon.className='account-device-icon';icon.append(sessionIcon(presentation.kind));body.className='account-device-body';
    name.className='account-device-name';title.textContent=device;name.append(title);
    if(row.current){const badge=document.createElement('span');badge.className='account-device-current';badge.textContent='Este dispositivo';name.append(badge);}
    refreshed.className='account-device-time';refreshed.textContent=row.refreshedAt?`Renovada em ${format(row.refreshedAt)}`:`Entrada em ${format(row.createdAt)}`;
    const type=document.createElement('span');type.className='account-device-type';type.textContent=presentation.label;body.append(name,type,refreshed);button.append(icon,body,sessionIcon('chevron'));button.addEventListener('click',()=>void showSessionDetails(row,value.currentSession));li.append(button);$('sessions-list').append(li);
  }
  $('sessions-previous').hidden=value.offset===0;$('sessions-next').hidden=value.offset+value.sessions.length>=value.total;
  const range=value.total>10?`${value.offset+1}–${value.offset+value.sessions.length} de ${value.total}`:String(value.total);
  $('sessions-status').textContent=value.sessions.length?`${range} ${value.total===1?'acesso salvo':'acessos salvos'} · horários locais.`:'Esta página não tem mais sessões. Volte às mais recentes ou atualize a lista.';
}
function sessionIcon(kind){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','ui-icon');svg.setAttribute('aria-hidden','true');svg.setAttribute('data-device-kind',kind);
  const add=(tag,attributes)=>{const node=document.createElementNS(svg.namespaceURI,tag);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);svg.append(node);};
  if(kind==='phone'){add('rect',{x:'6',y:'2',width:'12',height:'20',rx:'2'});add('path',{d:'M10 18h4'});}
  else if(kind==='computer'){add('rect',{x:'3',y:'3',width:'18',height:'13',rx:'2'});add('path',{d:'M12 16v5m-5 0h10'});}
  else if(kind==='laptop'){add('rect',{x:'4',y:'3',width:'16',height:'13',rx:'1.5'});add('path',{d:'m4 16-2 4h20l-2-4M9 20h6'});}
  else if(kind==='tablet'){add('rect',{x:'4',y:'2',width:'16',height:'20',rx:'2'});add('path',{d:'M11 18h2'});}
  else if(kind==='watch'){add('rect',{x:'6',y:'7',width:'12',height:'10',rx:'3'});add('path',{d:'m8 7 1-5h6l1 5m-8 10 1 5h6l1-5m-4-8v3l2 1m4-3h2'});}
  else if(kind==='unknown'){add('rect',{x:'5',y:'3',width:'14',height:'18',rx:'2'});add('path',{d:'M10 9a2 2 0 0 1 4 0c0 2-2 1-2 4m0 3h.01'});}
  else add('path',{d:'m9 6 6 6-6 6'});
  return svg;
}
async function showSessionDetails(row,currentSession){
  if(busy)return;const dialog=$('session-details');if(dialog.open)return;
  $('session-device-name').textContent=describeDevice(row.userAgent);
  const selectedOffset=sessionsSnapshot.offset,selectedGeneration=generation,detailsRevision=++sessionDetailsRevision;
  $('session-kind').value=row.deviceKind??'auto';$('session-kind-status').textContent='';$('session-kind-save').disabled=true;
  $('session-kind').onchange=()=>{$('session-kind-save').disabled=$('session-kind').value===(row.deviceKind??'auto');};
  let savingKind=false;
  $('session-kind-save').onclick=async()=>{
    if(savingKind||busy)return;savingKind=true;const kind=$('session-kind').value==='auto'?null:$('session-kind').value;
    $('session-kind').disabled=true;$('session-kind-save').disabled=true;$('session-end-one').disabled=true;$('session-kind-status').textContent='Salvando tipo…';
    try{const snapshot=await sessionsService.setKind(row.id,kind,currentSession,selectedOffset);if(generation!==selectedGeneration||detailsRevision!==sessionDetailsRevision||!dialog.open)return;renderSessions(snapshot);row=snapshot.sessions.find(item=>item.id===row.id);$('session-kind-status').textContent='Tipo de aparelho salvo.';}
    catch{if(generation===selectedGeneration&&detailsRevision===sessionDetailsRevision&&dialog.open)$('session-kind-status').textContent='Não foi possível confirmar. Feche e atualize a lista para conferir; o tipo pode ter sido salvo.';}
    finally{savingKind=false;if(detailsRevision===sessionDetailsRevision){$('session-kind').disabled=false;$('session-end-one').disabled=false;}}
  };
  const format=value=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'long',timeStyle:'short'}).format(new Date(value));
  $('session-created').textContent=format(row.createdAt);$('session-refreshed').textContent=row.refreshedAt?format(row.refreshedAt):'Ainda não registrada.';
  $('session-one-state').textContent=row.current?'Este é o dispositivo que você está usando. Para sair dele, use Sair da conta no fim da página.':'Encerrar este acesso exigirá entrar novamente neste aparelho. Seus registros não serão apagados. Quem tiver sua senha poderá entrar de novo.';
  $('session-end-one').hidden=row.current;$('session-end-one').disabled=false;$('session-kind').disabled=false;
  const confirmed=await new Promise(resolve=>{dialog.returnValue='cancel';dialog.addEventListener('close',()=>resolve(dialog.returnValue==='end'),{once:true});dialog.showModal();});
  if(!confirmed||row.current)return;
  void action(async()=>{
    $('sessions-status').textContent='Encerrando a sessão escolhida…';
    try{const value=await sessionsService.endOne(row.id,currentSession);renderSessions(value);$('sessions-status').textContent='A sessão escolhida foi encerrada. Este dispositivo continua conectado.';focusWhenReady($('sessions-reload'));}
    catch{sessionsSnapshot=null;$('sessions-status').textContent='Não foi possível confirmar o encerramento. Ele pode ter ocorrido; atualize a lista para conferir antes de tentar novamente.';}
  });
}
async function loadSessions(offset=0){
  const current=generation;sessionsSnapshot=null;$('sessions-end-others').disabled=true;$('sessions-status').textContent='Consultando sessões…';
  try{const value=await sessionsService.list(offset);if(current!==generation)return;renderSessions(value);}
  catch{if(current!==generation)return;$('sessions-list').replaceChildren();$('sessions-previous').hidden=true;$('sessions-next').hidden=true;$('sessions-status').textContent='Não foi possível consultar as sessões. Atualize a lista; se continuar, a atualização de sessões precisa estar publicada no servidor.';}
}
async function load(){
  if(enrollment)return;
  $('account-content').hidden=true;$('account-email').textContent='';$('verificar').hidden=true;say('Verificando os controles de conta…');
  try{
    const user=await h.request(()=>Health365Auth.requireUser());if(!user)return;owner=user.id;
    service=createAccountServices({client,owner,currentUser:()=>Health365Auth.currentUser(),request:fn=>h.request(fn)});
    sessionsService=createSessionServices({client,owner,account:service,request:fn=>h.request(fn)});
    capabilities=await service.capabilities();
    if(capabilities?.version!==1)throw new Error();
    if(capabilities.sessionActive===false){window.dispatchEvent(new CustomEvent('health365:account-cleared'));window.location.replace('entrar.html');return;}
    if(!capabilities.mfaAllowed){
      await getFactors();$('challenge-factor').replaceChildren();
      for(const factor of factors.filter(item=>item.status==='verified')){const option=document.createElement('option');option.value=factor.id;option.textContent=factor.friendly_name||'Autenticador';$('challenge-factor').append(option);}
      $('verificar').hidden=false;focusWhenReady($('challenge-code'));say('Seu login foi aceito. Falta confirmar o código do autenticador.');return;
    }
    backendMfaReady=false;try{const backend=await h.request(()=>window.Health365Prisma.request('status'));backendMfaReady=backend.accountControlsVersion===1;}catch{}
    await renderFactors();if(!backendMfaReady)$('mfa-state').textContent+=' Adicionar autenticador aguarda a publicação compatível do servidor da Prisma. Os demais controles continuam disponíveis.';
    const deletion=await service.deletionState();deletionRecord=deletion;$('deletion-state').textContent=deletion?.estado==='solicitada'?'Solicitação registrada · aguardando processamento.':'Nenhuma solicitação de exclusão pendente.';
    $('delete-cancel').hidden=deletion?.estado!=='solicitada';$('delete-open').hidden=deletion?.estado==='solicitada';
    $('avatar-state').textContent=capabilities.avatarsPrivate?'Fotos: acesso privado por links temporários autorizados.':'Fotos: o novo app usa links temporários. A proteção pública antiga ainda precisa ser desativada após a atualização dos APKs; a foto ainda não é privada no servidor.';
    version=await releaseInfo();$('release-info').textContent=`Versão: ${version} · ${native()?'Android':'Navegador'}`;
    $('account-email').textContent=user.email||'Não disponível';
    $('account-content').hidden=false;say('');
    await loadSessions();
    const section=location.hash.slice(1);if(['seguranca','dispositivos','privacidade','feedback'].includes(section))$(section).scrollIntoView({block:'start'});
  }catch{say('Os controles de conta estão indisponíveis. A atualização do servidor precisa estar publicada e sua conexão ativa. Use Verificar novamente; não ativamos proteção pela interface sozinha.');}
}
$('account-reload').addEventListener('click',()=>void action(load));
$('sessions-reload').addEventListener('click',()=>void action(()=>loadSessions()));
$('sessions-previous').addEventListener('click',()=>{if(sessionsSnapshot)void action(()=>loadSessions(Math.max(0,sessionsSnapshot.offset-10)));});
$('sessions-next').addEventListener('click',()=>{if(sessionsSnapshot)void action(()=>loadSessions(sessionsSnapshot.offset+10));});
$('sessions-end-others').addEventListener('click',async()=>{
  if(busy||!sessionsSnapshot||sessionsSnapshot.total<2)return;const expected=sessionsSnapshot.currentSession;
  if(!await showAccountConfirmation('Encerrar as outras sessões?','Todos os outros acessos desta conta serão desconectados. Este dispositivo continua conectado. Isso não apaga registros nem cópias já baixadas. Quem tiver sua senha poderá entrar novamente.','Encerrar outras sessões'))return;
  void action(async()=>{
    $('sessions-status').textContent='Encerrando outras sessões…';
    try{const value=await sessionsService.endOthers(expected);renderSessions(value);$('sessions-status').textContent='As outras sessões foram encerradas. Este dispositivo continua conectado.';focusWhenReady($('sessions-reload'));}
    catch{sessionsSnapshot=null;$('sessions-status').textContent='Não foi possível confirmar o encerramento. Ele pode ter ocorrido; atualize a lista para conferir antes de tentar novamente.';}
  });
});
$('mfa-start').addEventListener('click',()=>void action(async()=>{
  await service.session();if(enrollment||!backendMfaReady)return;
  const current=generation;
  const result=await h.request(()=>client.auth.mfa.enroll({factorType:'totp',friendlyName:`Health365 ${new Date().toLocaleDateString('pt-BR')} · ${crypto.randomUUID().slice(0,8)}`}));
  if(result.error)throw result.error;await service.session();if(current!==generation)return;enrollment=result.data;
  // SDK retorna data URL. Nunca inserir SVG recebido como HTML.
  if(typeof enrollment?.totp?.qr_code!=='string'||!enrollment.totp.qr_code.startsWith('data:image/svg+xml;'))throw new Error();
  $('mfa-qr').src=enrollment.totp.qr_code;$('mfa-secret').value=enrollment.totp.secret;$('mfa-enrollment').hidden=false;focusWhenReady($('enroll-code'));say('A proteção só será ativada após confirmar o primeiro código.');
}));
$('mfa-cancel').addEventListener('click',()=>void action(async()=>{if(enrollment){const {error}=await h.request(()=>client.auth.mfa.unenroll({factorId:enrollment.id}));if(error)throw error;}clearSecret();say('Configuração cancelada.');}));
for(const [id,input] of [['challenge-form','challenge-code'],['enroll-form','enroll-code']]){
  const form=$(id);form.addEventListener('submit',event=>{event.preventDefault();if(busy||!h.validate(form))return;const code=$(input).value.trim();if(!/^\d{6}$/.test(code)){h.fieldError($(input),'Informe os 6 dígitos do código atual.');$(input).focus();return;}
    void action(async()=>{h.status(form,'Confirmando código…');try{await verify(id==='enroll-form'?enrollment?.id:$('challenge-factor').value,code);$(input).value='';
      if(id==='challenge-form'){window.location.replace('dashboard.html');return;}clearSecret();await renderFactors();h.status(form,'Autenticador ativado.');say('Verificação em duas etapas ativada. Guarde seu autenticador com segurança.');
    }catch{h.status(form,'Não foi possível confirmar esse código. Confira o horário automático do aparelho e use o código atual.');focusWhenReady($(input));}});
  });
}
$('export-open').addEventListener('click',async()=>{
  if(busy||!await showAccountConfirmation('Exportar seus dados?','O arquivo contém informações pessoais e conversas salvas. Guarde-o em local seguro e não o compartilhe. A foto em si e credenciais não serão incluídas.','Preparar arquivo'))return;
  void action(async()=>{
    if(native()){$('export-status').textContent='Para salvar o arquivo com segurança nesta versão, abra o Health365 pelo navegador do telefone e use Exportar meus dados. O salvamento de arquivos pelo APK ainda não está homologado.';return;}
    $('export-status').textContent='Preparando cópia dos dados…';const data=await service.exportData();await service.session();
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=`health365-meus-dados-${new Date().toISOString().slice(0,10)}.json`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    $('export-status').textContent='Arquivo preparado e download solicitado ao navegador. Confira a pasta de downloads; o Health não guarda uma cópia pública.';
  });
});
let deletionId=crypto.randomUUID();
$('delete-open').addEventListener('click',async()=>{if(busy||!await showAccountConfirmation('Solicitar exclusão da conta?','Será registrada uma solicitação para esta conta. Ela não apaga os dados agora, não encerra seu acesso e poderá ser cancelada enquanto estiver pendente.','Registrar solicitação'))return;void action(async()=>{await service.deletion(deletionId,false,deletionRecord?.id||null);await load();say('Solicitação de exclusão registrada. Nenhum dado foi apagado agora.');});});
$('delete-cancel').addEventListener('click',()=>void action(async()=>{await service.deletion(deletionRecord?.id,true);deletionId=crypto.randomUUID();await load();say('Solicitação de exclusão cancelada.');}));
feedbackForm.addEventListener('submit',event=>{event.preventDefault();if(busy||(!feedbackPending&&!h.validate(feedbackForm)))return;
  feedbackPending ||= {id:crypto.randomUUID(),categoria:$('feedback-category').value,mensagem:$('feedback-message').value,versao:version,plataforma:native()?'android':'web'};
  void action(async()=>{h.status(feedbackForm,'Enviando feedback…');try{const result=await service.feedback(feedbackPending);if(result?.id!==feedbackPending.id||result.received!==true)throw new Error();feedbackPending=null;feedbackForm.reset();feedbackGuard.clean();h.status(feedbackForm,'Feedback recebido. Obrigado por ajudar a melhorar o Health.');}
    catch(error){if(['23514','42501','P0001'].includes(error.code))feedbackPending=null;h.status(feedbackForm,feedbackPending?'Confirmação indisponível. Use Enviar feedback para repetir exatamente o mesmo pedido, sem duplicá-lo.':'Não foi possível enviar. Revise a mensagem e tente mais tarde; há um limite de 5 envios por hora.');}});
});
$('account-logout').addEventListener('click',()=>feedbackGuard.request(()=>void action(()=>Health365Auth.signOut())));
window.addEventListener('pagehide',()=>{generation++;clearSecret();});
window.addEventListener('health365:account-cleared',()=>{generation++;clearSecret();sessionsSnapshot=null;$('sessions-list').replaceChildren();for(const id of ['session-details','account-confirm'])if($(id).open){$(id).returnValue='cancel';$(id).close();}feedbackPending=null;$('feedback-message').value='';$('account-content').hidden=true;});
void action(load);
