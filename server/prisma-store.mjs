// Acessa o banco como o usuário autenticado, nunca como service_role.
const preferenceColumns = 'assistant_nickname,interests,memory_enabled,share_progress,inactivity_enabled,retention_days,memory_epoch,memory_summary';
export const defaultPreferences = () => ({ assistant_nickname: 'Prisma', interests: '', memory_enabled: false, share_progress: false, inactivity_enabled: false, retention_days: 90, memory_epoch: 0, memory_summary: '' });
export function validatePreferences(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !['assistant_nickname','interests','memory_enabled','share_progress','inactivity_enabled','retention_days','memory_summary'].includes(k))) throw new Error('INVALID_PREFERENCES');
  const { assistant_nickname: nickname, interests, memory_enabled, share_progress, inactivity_enabled, retention_days } = value;
  if (typeof nickname !== 'string' || !/^[\p{L}\p{N} ._-]{1,32}$/u.test(nickname.trim()) || typeof interests !== 'string' || interests.length > 240 ||
    [memory_enabled,share_progress,inactivity_enabled].some(v=>typeof v!=='boolean') || ![0,30,90].includes(retention_days) || /@|\b(?:cpf|senha|telefone|endereco)\b/i.test(interests) ||
    (value.memory_summary!==undefined && (typeof value.memory_summary!=='string' || value.memory_summary.length>1200))) throw new Error('INVALID_PREFERENCES');
  return {...value,assistant_nickname:nickname.trim()};
}
export function createPrismaStore(config, dependencies={}) {
  const fetcher=dependencies.fetch || globalThis.fetch;
  async function rest(path,token,method='GET',body,signal) {
    const response=await fetcher(`${config.supabaseUrl}/rest/v1/${path}`,{
      method,headers:{apikey:config.publishableKey,Authorization:`Bearer ${token}`,'Content-Type':'application/json',Prefer:'return=representation,resolution=merge-duplicates'},
      ...(body ? {body:JSON.stringify(body)}:{}),signal:AbortSignal.any([AbortSignal.timeout(10000),...(signal?[signal]:[])])
    });
    if(!response.ok) throw new Error('STORAGE_UNAVAILABLE');
    return response.status===204 ? null : response.json();
  }
  const rpc=(name,token,body={},signal)=>rest(`rpc/${name}`,token,'POST',body,signal);
  return {
    async preferences(uid,token,signal){ const rows=await rest(`prisma_preferences?user_id=eq.${encodeURIComponent(uid)}&select=${preferenceColumns}`,token,'GET',null,signal); return rows[0]||defaultPreferences(); },
    async update(uid,token,value,signal){const body=validatePreferences(value);await rest('prisma_preferences?on_conflict=user_id',token,'POST',{user_id:uid,...body},signal);return this.preferences(uid,token,signal);},
    async history(uid,token,signal){const p=await this.preferences(uid,token,signal);const window=p.retention_days===0?'':`&created_at=gt.${encodeURIComponent(new Date((dependencies.now||Date.now)()-p.retention_days*86400000).toISOString())}`;const rows=await rest(`prisma_turns?user_id=eq.${encodeURIComponent(uid)}${window}&select=request_id,question,answer,source_ids,mode,created_at&order=created_at.desc&limit=6`,token,'GET',null,signal);return rows.reverse();},
    clear(_uid,token,signal){return rpc('prisma_clear_memory',token,{},signal);},
    touch(_uid,token,signal){return rpc('prisma_touch_activity',token,{},signal);},
    progress(_uid,token,signal){return rpc('prisma_read_progress',token,{},signal);},
    save(_uid,token,turn,signal){return rpc('prisma_save_turn',token,{p_request_id:turn.requestId,p_epoch:turn.epoch,p_question:turn.question,p_answer:turn.answer,p_sources:turn.sourceIds,p_mode:turn.mode},signal);}
  };
}
