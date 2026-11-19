// Public projection only. No profile photo, email, health measurements or Auth UUID.
export function validatePost({alias,body,streak=false,days=0}) {
 const name=String(alias??'').trim(),message=String(body??'').trim();
 const invalid=(message,field)=>{const error=new Error(message);error.field=field;throw error;};
 if(name.length<2||name.length>32||/[\u0000-\u001f\u007f]/.test(name))invalid('Use um apelido público de 2 a 32 caracteres.','alias');
 if(message.length>1000||(!message&&!streak)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(message))invalid('Escreva uma mensagem de até 1.000 caracteres.','body');
 if(streak&&(!Number.isSafeInteger(days)||days<1))invalid('Confirme uma sequência ativa antes de compartilhar.','streak');
 return {alias:name,body:message,streak,days};
}
export function achievement(value){
 if(value?.kind!=='streak'||!Number.isSafeInteger(value.days)||value.days<1||value.days>100000)throw new Error('Sequência indisponível. Atualize seus registros e tente novamente.');
 return {kind:'streak',days:value.days};
}
export function flameColor(days){return days>=100?'#328bfa':days>=50?'#ed4f9a':days>=30?'#d72446':days>=10?'#ef4b35':'#f58216';}
export function createCommunityClient(client){
 let revision=0;
 async function invoke(name,payload,owner=null){
   const ownRevision=revision;let timer;
   try{
     let token;
     if(owner){const session=await client.auth.getSession();if(session.error||session.data?.session?.user?.id!==owner||!session.data.session.access_token||ownRevision!==revision)throw new Error('A conta mudou. Reabra a comunidade.');token=session.data.session.access_token;}
     let query=client.rpc(name,payload);
     // Bind this operation to the reviewed identity, never to a later SDK login.
     if(token){if(typeof query.setHeader!=='function')throw new Error('Cliente de sessão incompatível.');query=query.setHeader('Authorization',`Bearer ${token}`);}
     const response=await Promise.race([query,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Não foi possível confirmar a resposta. Atualize antes de repetir uma publicação.')),12000);})]);
     if(ownRevision!==revision)throw new Error('A conta mudou. Reabra a comunidade.');
     if(response.error)throw new Error(response.error.code==='42501'?'Entre na conta e confirme seu autenticador para continuar.':response.error.code==='54000'?'Muitas ações em pouco tempo. Aguarde um minuto.':response.error.code==='PGRST202'?'A Comunidade ainda não está ativada no banco deste ambiente. O mural e os Amigos voltarão após a atualização do servidor.':response.error.message||'Não foi possível confirmar a operação.');
     if(!response.data||typeof response.data!=='object')throw new Error('A Comunidade precisa da atualização do servidor.');
     if(name==='community'&&payload.p_action==='publish'&&response.data.blocked===true){
       const error=new Error(response.data.field==='alias'?'Conteúdo não enviado. Revise o apelido: evite palavrões, ofensas, discriminação ou ameaças.':'Conteúdo não enviado. Revise a mensagem: evite palavrões, ofensas, discriminação ou ameaças.');
       error.moderation=true;error.field=response.data.field==='alias'?'alias':'body';throw error;
     }
     return response.data;
   }finally{clearTimeout(timer);}
 }
 return {clear(){revision++;},request:(action,data={},owner=null)=>invoke('community',{p_action:action,p_data:data},owner),
  async streak(date,owner){
   if(!owner||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('Entre novamente para conferir sua sequência.');
   const result=await invoke('sync_my_streak',{p_date:date},owner);
   if(result.ruleVersion!==2)throw new Error('Atualize a regra da sequência no servidor antes de compartilhar.');
   return achievement({kind:'streak',days:result.currentStreak});
  }};
}
