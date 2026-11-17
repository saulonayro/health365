import {Capacitor,registerPlugin} from '@capacitor/core';
import {createWatchSync,validWatchReceipt} from '../watch/sync.js';
import {formatWatchSession,formatWatchHeartRate} from '../watch/presentation.js';
const native=registerPlugin('Health365Watch');
const supported=Capacitor.getPlatform()==='android'&&Capacitor.isPluginAvailable('Health365Watch');
let pendingRun=null,lastAttempt=0,lastOwner=null;
function message(text){window.dispatchEvent(new CustomEvent('health365:watch-status',{detail:{text}}));}
async function timed(work){const controller=new AbortController();let timer;try{return await Promise.race([work(controller.signal),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('Confirmação do relógio indisponível. Tente sincronizar novamente.'));},15000);})]);}finally{clearTimeout(timer);controller.abort();}}
async function rpc(name,payload){return timed(async signal=>{const query=window.supabaseClient.rpc(name,payload);const {data,error}=await (query.abortSignal?query.abortSignal(signal):query);if(signal.aborted)throw new Error('Confirmação interrompida.');if(error)throw new Error(['PGRST202','42883','42P01'].includes(error.code)?'A integração do relógio precisa ser instalada no servidor do Health365.':'Não foi possível confirmar o registro. Ele permanece pendente no aparelho.');return data;});}
const currentUser=()=>timed(()=>window.Health365Auth.currentUser());
const sync=createWatchSync({currentUser,native,rpc,onReceipt(value){if(value.state==='credited'){if(window.Health365ExerciseSync)window.Health365ExerciseSync.announceExerciseConfirmed(value.owner,value.creditedDate);else window.dispatchEvent(new CustomEvent('health365:exercise-saved',{detail:{owner:value.owner,date:value.creditedDate}}));}}});
function run(force=false){
  if(pendingRun)return pendingRun;
  if(!supported||(!force&&Date.now()-lastAttempt<60000))return Promise.resolve([]);
  lastAttempt=Date.now();
  pendingRun=(async()=>{try{const user=await currentUser();if(!user)return [];lastOwner=user.id;const receipts=await sync.run(user.id);message(receipts.length?'Registros do relógio recebidos. Confira os estados abaixo.':'Conexão conferida; nenhuma nova sessão confirmada.');return receipts;}catch(error){message(error.message);throw error;}})().finally(()=>{pendingRun=null;});
  return pendingRun;
}
window.Health365Watch=Object.freeze({supported,native,rpc,formatSession:formatWatchSession,formatHeartRate:formatWatchHeartRate,validReceipt:validWatchReceipt,sync:()=>run(true),async disconnectOnLogout(){if(!supported)return;const owner=lastOwner||(await currentUser())?.id;if(owner)await native.disconnect({owner});lastOwner=null;}});
if(supported){
  const resume=()=>{if(document.visibilityState!=='hidden')run().catch(()=>{});};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',resume,{once:true});else resume();
  window.addEventListener('online',resume);document.addEventListener('visibilitychange',resume);
  window.supabaseClient.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'&&lastOwner){const owner=lastOwner;lastOwner=null;setTimeout(()=>native.disconnect({owner}).catch(()=>{}),0);}else if(session?.user?.id)setTimeout(resume,0);});
}
