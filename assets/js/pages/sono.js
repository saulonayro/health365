import '../features/sleep-mode.js';
import {parsePrototypeState} from '../features/sleep-engine.js';
import {saveSleepMetric} from '../features/sleep-sync.js';

(function () {
  const $=id=>document.getElementById(id), fields=window.Health365FormFields || window.Health365AuthFields;
  const form=$('sleep-manual-form'), guard=fields.protect(form);
  let owner=null, profile=null, row=null, ready=false, busy=false, editing=false, disposed=false, generation=0, loadedDate='', wasSleeping=false;
  const say=text=>{$('sleep-page-status').textContent=text;};
  const today=()=>Health365Date.localDate();
  function active() {if(!owner)return false;return Boolean(parsePrototypeState(localStorage.getItem(`health365:sleep:${owner}`)).activeSession);}
  function signal() {window.dispatchEvent(new CustomEvent('health365:sleep-controls',{detail:{ready:Boolean(profile)&&!disposed,editing}}));}
  function controls() {
    let sleeping=true;try{sleeping=active();}catch{}
    $('sleep-manual-open').disabled=!ready || busy || sleeping;
    $('sleep-record-refresh').disabled=busy;
    if(sleeping && ready && !busy) say('Descanso em andamento. Encerre-o antes de corrigir as horas manualmente.');
    else if(wasSleeping && !sleeping) say('Descanso encerrado. Confira abaixo a confirmação do registro.');
    wasSleeping=sleeping;
    signal();
  }
  function renderRecord() {
    $('sleep-record-hours').textContent=row ? `${Number(row.horas_sono).toLocaleString('pt-BR')} h` : 'Sem registro';
    $('sleep-record-date').textContent=new Date(`${loadedDate}T12:00:00`).toLocaleDateString('pt-BR',{day:'numeric',month:'long'});
  }
  async function load() {
    const version=++generation, date=today();ready=false;controls();
    try {
      const result=await fields.request(signal=>supabaseClient.from('metricas_diarias').select('user_id,data,horas_sono,qualidade_sono').eq('user_id',owner).eq('data',date).maybeSingle().abortSignal(signal));
      if(version!==generation || disposed)return;
      if(result.error || (result.data && (result.data.user_id!==owner || result.data.data!==date)))throw new Error('Consulta não confirmada.');
      row=result.data;loadedDate=date;ready=true;renderRecord();say('');
      $('sleep-record-refresh').hidden=true;
    } catch {if(version===generation){say('Não foi possível consultar o sono. Atualize antes de registrar.');$('sleep-record-refresh').hidden=false;}}
    finally{controls();}
  }
  function closeEditor() {editing=false;$('sleep-manual-editor').hidden=true;guard.clean();fields.clear(form);controls();$('sleep-manual-open').focus();}
  $('sleep-manual-open').addEventListener('click',()=>{
    if(!ready || busy || active())return;
    $('sleep-manual-hours').value=row?.horas_sono??0;$('sleep-manual-quality').value=row?.qualidade_sono??0;
    editing=true;$('sleep-manual-editor').hidden=false;guard.clean();fields.status(form,'');controls();$('sleep-manual-hours').focus();
  });
  $('sleep-manual-cancel').addEventListener('click',()=>guard.request(closeEditor));
  $('sleep-record-refresh').addEventListener('click',()=>{if(!busy)guard.request(()=>void load());});
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!ready || busy || !editing || !fields.validate(form))return;
    const date=loadedDate, account=owner;let payload;
    try {if(active() || date!==today())throw new Error('Encerre o descanso e atualize o registro antes de corrigir as horas.');
      payload={data:date,...Health365Data.metricPayload('sono',$('sleep-manual-hours').value,$('sleep-manual-quality').value||0)};
    }catch(error){fields.status(form,error.message);if(date!==today())$('sleep-record-refresh').hidden=false;return;}
    busy=true;let operationActive=true;fields.busy(form,true);fields.status(form,'Confirmando suas horas…');controls();
    try {
      const current=()=>operationActive && !disposed && owner===account && date===today() && !active();
      const write=()=>fields.request(()=>saveSleepMetric(supabaseClient,account,payload,current));
      const saved=navigator.locks ? await navigator.locks.request(`health365:sleep-sync:${account}`,{ifAvailable:true},lease=>lease?write():null) : await write();
      if(!saved || !current())throw new Error('Sem confirmação.');
      row=saved;renderRecord();guard.clean();
      window.dispatchEvent(new CustomEvent('health365:sleep-saved',{detail:saved}));
      window.dispatchEvent(new CustomEvent('health365:metric-saved'));
      editing=false;$('sleep-manual-editor').hidden=true;say('Horas salvas e confirmadas. O Início, Histórico e Relatórios usam este registro.');
      if(window.streakSync) void window.streakSync(date).catch(()=>{});
    }catch{fields.status(form,'Não foi possível confirmar. Seus valores foram mantidos; confira sua conta e tente novamente.');}
    finally{operationActive=false;busy=false;fields.busy(form,false);controls();if(!editing)$('sleep-manual-open').focus();}
  });
  window.addEventListener('health365:appearance',()=>{if(profile)controls();});
  window.addEventListener('storage',event=>{if(event.key===`health365:sleep:${owner}`)controls();});
  window.addEventListener('health365:sleep-saved',event=>{
    const saved=event.detail;if(!saved || saved.user_id!==owner || saved.data!==today())return;
    generation++;row=saved;loadedDate=saved.data;ready=true;renderRecord();controls();
  });
  window.addEventListener('pagehide',()=>{disposed=true;generation++;});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && profile && !busy && !editing)void load();});
  async function boot() {
    try {
      const context=await fields.request(()=>Health365Auth.requireProfile());if(!context || disposed)return;
      owner=context.user.id;profile=context.profile;
      window.dispatchEvent(new CustomEvent('health365:sleep-goal',{detail:{hours:profile.meta_sono || 8}}));
      signal();await load();
      supabaseClient.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT' || (session?.user?.id && session.user.id!==owner)){
        disposed=true;generation++;ready=false;profile=null;owner=null;form.reset();$('sleep-manual-editor').hidden=true;controls();say('Sua conta mudou. Entre novamente para consultar o sono.');
      }});
    }catch{say('Não foi possível abrir seu sono. Confira a conexão e recarregue a página.');}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else void boot();
})();
