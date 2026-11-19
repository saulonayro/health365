// Private friendships only. Never pass profile fields, health data or Auth IDs.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE=Symbol('localized-friend-error');
function safe(message){const error=new Error(message);error[SAFE]=true;return error;}
function accountChanged(){const error=safe('A conta mudou. Reabra Amigos.');error.accountChanged=true;return error;}
const WRITE={profile:['id','alias'],invite:['id','code'],revoke_invite:['id'],request:['id','code'],respond:['id','relationship','accept'],cancel:['id','relationship'],remove:['id','relationship'],block:['id','relationship'],unblock:['id','block']};
export function inviteCode(){const bytes=crypto.getRandomValues(new Uint8Array(16));return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');}
export function normalizeCode(value){if(typeof value!=='string'||value.length>80)throw new Error('Cole o código privado completo, com 32 letras e números.');const code=value.replace(/[\s-]/g,'').toLowerCase();if(!/^[0-9a-f]{32}$/.test(code))throw new Error('Cole o código privado completo, com 32 letras e números.');return code;}
function invalid(){return safe('Não foi possível confirmar a resposta. Atualize Amigos antes de repetir.');}
function known(reason){const message={limited:'Muitas ações em pouco tempo. Aguarde um minuto antes de tentar novamente.',unavailable:'Não foi possível usar esse convite ou pedido. Ele pode ter expirado ou não estar mais disponível.',serverUnavailable:'Amizades ainda não estão ativadas neste servidor. A equipe precisa instalar a atualização do banco antes de gerar convites.',rejected:'Revise o apelido: evite ofensas, contatos e dados pessoais.',needsAlias:'Escolha e salve seu apelido para amizades primeiro.'}[reason];const error=safe(message);error.known=true;error.reason=reason;return error;}
function payload(action,data){
 const fields=WRITE[action]||(action==='capabilities'?[]:['offset']);
 if(!['capabilities','list','blocked',...Object.keys(WRITE)].includes(action)||!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!fields.includes(k)))throw new Error('Operação de Amigos inválida.');
 const result={...data};
 if(WRITE[action]){
  if(!UUID.test(result.id||''))throw new Error('Confira novamente esta ação.');result.id=result.id.toLowerCase();
  for(const key of ['relationship','block'])if(fields.includes(key)&&!UUID.test(result[key]||''))throw new Error('Atualize a lista antes de escolher esta pessoa.');
  if(fields.includes('code'))result.code=normalizeCode(result.code);
  if(action==='profile'){if(typeof result.alias!=='string')throw new Error('Escolha um apelido de 2 a 32 caracteres.');result.alias=result.alias.trim();if(result.alias.length<2||result.alias.length>32||/[\u0000-\u001f\u007f]/.test(result.alias))throw new Error('Escolha um apelido de 2 a 32 caracteres.');}
  if(action==='respond'&&typeof result.accept!=='boolean')throw new Error('Confira sua resposta ao pedido.');
 }else if(action!=='capabilities'){result.offset??=0;if(!Number.isSafeInteger(result.offset)||result.offset<0||result.offset>10000)throw new Error('Atualize a lista para continuar.');}
 return Object.freeze(result);
}
function projection(value,action,offset){
 if(value.version!==1||typeof value.enabled!=='boolean')throw invalid();
 if(!value.enabled)return {version:1,enabled:false};
 if(value.alias!=null&&(typeof value.alias!=='string'||value.alias.length<2||value.alias.length>32))throw invalid();
 const base={version:1,enabled:true,alias:value.alias||null,inviteExpiresAt:value.inviteExpiresAt||null,inviteVersion:value.inviteVersion||null};
 if(base.inviteExpiresAt&&(!Number.isFinite(Date.parse(base.inviteExpiresAt))||!UUID.test(base.inviteVersion||'')))throw invalid();
 if(!base.inviteExpiresAt&&base.inviteVersion)throw invalid();
 if(action==='capabilities')return base;
 if(!Array.isArray(value.rows)||value.rows.length>20||typeof value.hasMore!=='boolean'||value.offset!==offset)throw invalid();
 const ids=new Set();base.rows=value.rows.map(row=>{
  if(!row||Object.keys(row).some(k=>!['id','alias','state'].includes(k))||!UUID.test(row.id||'')||ids.has(row.id)||typeof row.alias!=='string'||row.alias.length<2||row.alias.length>32||!(action==='blocked'?['blocked']:['incoming','outgoing','accepted']).includes(row.state))throw invalid();
  ids.add(row.id);return {id:row.id,alias:row.alias,state:row.state};
 });return {...base,offset:value.offset,hasMore:value.hasMore};
}
export function createFriendsClient(client){
 let revision=0;
 return {clear(){revision++;},async request(action,data={},owner){
  const dto=payload(action,data),current=revision;let timer;
  if(!owner)throw new Error('Entre na sua conta para abrir Amigos.');
  try{
   const before=await client.auth.getSession();if(current!==revision||before.error||before.data?.session?.user?.id!==owner||!before.data.session.access_token)throw accountChanged();
   let query=client.rpc('community_friends',{p_action:action,p_data:dto});if(typeof query.setHeader!=='function')throw safe('Atualize o aplicativo para usar Amigos.');query=query.setHeader('Authorization','Bearer '+before.data.session.access_token);
   const response=await Promise.race([query,new Promise((_,reject)=>{timer=setTimeout(()=>reject(invalid()),12000);})]);
   if(current!==revision)throw accountChanged();
   const after=await client.auth.getSession();if(current!==revision||after.error||after.data?.session?.user?.id!==owner)throw accountChanged();
   if(response.error){if(response.error.code==='PGRST202'){if(!WRITE[action])return {version:0,enabled:false};throw known('serverUnavailable');}if(response.error.code==='42501'){const error=safe('Entre novamente e confirme seu autenticador para abrir Amigos.');error.known=true;error.reason='auth';throw error;}throw safe('Não foi possível concluir. Atualize Amigos antes de repetir.');}
   const value=response.data;if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();
   if(!WRITE[action])return projection(value,action,dto.offset);
   if(value.enabled===false)throw known('unavailable');
   if(value.version!==1||value.id!==dto.id)throw invalid();
   for(const flag of ['limited','unavailable','rejected','needsAlias'])if(value[flag]===true)throw known(flag);
   if(value.confirmed!==true||(action==='invite'&&!Number.isFinite(Date.parse(value.expiresAt)))||(value.relationship!=null&&!UUID.test(value.relationship)))throw invalid();
   return {version:1,id:value.id,confirmed:true,...(action==='invite'?{expiresAt:value.expiresAt}:{}),...(value.relationship?{relationship:value.relationship}:{})};
  }catch(error){if(error?.[SAFE])throw error;throw invalid();}finally{clearTimeout(timer);}
 }};
}
