// Metadados de sessões só em memória. Nenhum IP, token ou localização é exibido.
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const failed=()=>new Error('Não foi possível confirmar as sessões.');
const deviceLabels=Object.freeze({computer:'Computador',laptop:'Notebook',phone:'Celular',tablet:'Tablet',watch:'Smartwatch',unknown:'Tipo não identificado'});
const validKind=value=>Object.hasOwn(deviceLabels,value)&&value!=='unknown';
export function devicePresentation(agent,savedKind=null){
  const ua=typeof agent==='string'?agent.slice(0,512):'';
  // Indícios de formato, não prova de hardware. Windows/Macintosh não distinguem notebook de desktop.
  const detected=/Wear\s?OS|watchOS|Apple Watch|Galaxy Watch|Pixel Watch|Smartwatch/i.test(ua)?'watch':
    /iPad|\bTablet\b|Kindle|Silk\//i.test(ua)||(/Android/i.test(ua)&&! /Mobile/i.test(ua))?'tablet':
    /iPhone|iPod|Android|Windows Phone/i.test(ua)?'phone':
    /MacBook|\bNotebook\b|\bLaptop\b|Chromebook/i.test(ua)?'laptop':
    /Windows|Macintosh|Mac OS X|Linux|CrOS/i.test(ua)?'computer':'unknown';
  const kind=validKind(savedKind)?savedKind:detected;
  return {kind,label:deviceLabels[kind],manual:validKind(savedKind)};
}
export function validateSessions(value,owner,offset=0){
  if(value?.version!==1||value.owner!==owner||!uuid(value.currentSession)||value.offset!==offset||
    !Number.isSafeInteger(value.total)||value.total<1||!Array.isArray(value.sessions)||value.sessions.length>10||
    value.sessions.length>value.total||value.sessions.length!==Math.min(10,Math.max(0,value.total-offset)))throw failed();
  const ids=new Set();
  for(const row of value.sessions){
    if(!uuid(row.id)||ids.has(row.id)||row.current!==(row.id===value.currentSession)||
      (row.deviceKind!=null&&!validKind(row.deviceKind))||
      typeof row.userAgent!=='string'||row.userAgent.length>512||typeof row.createdAt!=='string'||!Number.isFinite(Date.parse(row.createdAt))||
      (row.refreshedAt!==null&&(typeof row.refreshedAt!=='string'||!Number.isFinite(Date.parse(row.refreshedAt)))))throw failed();
    ids.add(row.id);
  }
  if(offset===0&&!value.sessions.some(row=>row.current))throw failed();
  return value;
}
export function describeDevice(agent){
  const ua=typeof agent==='string'?agent.slice(0,512):'';
  const os=/Wear\s?OS/i.test(ua)?'Wear OS':/watchOS|Apple Watch/i.test(ua)?'watchOS':/Android/i.test(ua)?'Android':/iPad/i.test(ua)?'iPadOS':/iPhone|iPod/i.test(ua)?'iOS':/Windows/i.test(ua)?'Windows':/Macintosh|Mac OS X|MacBook/i.test(ua)?'macOS':/CrOS/i.test(ua)?'ChromeOS':/Linux/i.test(ua)?'Linux':'';
  const browser=/; wv\)|\bwv\b/i.test(ua)?'WebView':/Edg(?:e|A|iOS)?\//i.test(ua)?'Edge':/OPR\/|Opera/i.test(ua)?'Opera':/Firefox\/|FxiOS\//i.test(ua)?'Firefox':/Chrome\/|CriOS\//i.test(ua)?'Chrome':/Safari\//i.test(ua)?'Safari':'';
  return [browser,os].filter(Boolean).join(' · ')||'Dispositivo não identificado';
}
// A leitura do claim não concede autorização. getUser(jwt) verifica o token no Auth;
// a RPC confirma dono/MFA/sessão e este ID só impede encerrar outro login por corrida.
function tokenSession(token){
  try{if(typeof token!=='string'||token.length>20000)return null;const part=token.split('.')[1];if(!part)return null;const data=JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/')));return uuid(data.session_id)?data.session_id:null;}catch{return null;}
}
export function createSessionServices({client,owner,account,request=fn=>fn()}){
  async function list(offset=0){
    if(!Number.isSafeInteger(offset)||offset<0||offset>100000)throw failed();
    return validateSessions(await account.rpc('list_my_sessions',{p_offset:offset}),owner,offset);
  }
  return Object.freeze({list,async setKind(id,kind,expectedSession,offset=0){
    if(!uuid(id)||!uuid(expectedSession)||(kind!==null&&!validKind(kind)))throw failed();
    const before=await list(offset);if(before.currentSession!==expectedSession||!before.sessions.some(row=>row.id===id))throw failed();
    const result=await account.rpc('set_my_session_kind',{p_session:id,p_kind:kind});
    if(result?.session!==id||result.deviceKind!==kind)throw failed();
    const after=await list(offset);if(after.currentSession!==expectedSession||!after.sessions.some(row=>row.id===id&&(row.deviceKind??null)===kind))throw failed();
    return after;
  },async endOne(id,expectedSession){
    if(!uuid(id)||!uuid(expectedSession)||id===expectedSession)throw failed();
    const before=await list();if(before.currentSession!==expectedSession)throw failed();
    const result=await account.rpc('revoke_my_session',{p_session:id});
    if(result?.session!==id||result.revoked!==true)throw failed();
    const after=await list();if(after.currentSession!==expectedSession||after.sessions.some(row=>row.id===id))throw failed();
    return after;
  },async endOthers(expectedSession){
    await account.session();
    const local=await request(()=>client.auth.getSession());
    if(local.error)throw failed();const token=local.data?.session?.access_token;
    if(!uuid(expectedSession)||tokenSession(token)!==expectedSession)throw failed();
    const verified=await request(()=>client.auth.getUser(token));
    if(verified.error||verified.data?.user?.id!==owner)throw failed();
    const before=await list();if(before.currentSession!==expectedSession||before.total<2)throw failed();
    await account.session();
    // É o mesmo POST /logout?scope=others usado pelo SDK signOut, com o JWT
    // capturado. O nome admin não implica chave administrativa neste endpoint.
    // Fixar o token evita desconectar outra conta se ela mudar durante a chamada.
    const result=await request(()=>client.auth.admin.signOut(token,'others'));
    if(result.error)throw failed();
    await account.session();const after=await list();
    if(after.currentSession!==expectedSession||after.total!==1)throw failed();
    return after;
  }});
}
