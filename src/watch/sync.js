const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const keys=['version','sessionId','channel','owner','type','startedAt','endedAt','activeSeconds','distanceMeters','steps','energyKcal','energyKind','heartRate','simulated','interrupted'];
const fail=()=>{throw new Error('Registro do relógio inválido. Nenhum valor foi importado.');};
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function parseWatchSession(value,now=Date.now()) {
  if(!value||Array.isArray(value)||typeof value!=='object'||Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k))||Object.keys(value).some(k=>!keys.includes(k)))fail();
  const v=value;
  if(v.version!==1||![v.sessionId,v.channel,v.owner].every(x=>typeof x==='string'&&uuid.test(x))||!['caminhada','corrida'].includes(v.type)||typeof v.simulated!=='boolean'||typeof v.interrupted!=='boolean')fail();
  if(!Number.isSafeInteger(now)||!Number.isSafeInteger(v.startedAt)||!Number.isSafeInteger(v.endedAt)||v.startedAt<946684800000||v.endedAt<=v.startedAt||v.endedAt>now+300000||v.startedAt<now-31*86400000||v.endedAt-v.startedAt>86400000)fail();
  if(!Number.isInteger(v.activeSeconds)||!finite(v.activeSeconds,0,Math.floor((v.endedAt-v.startedAt)/1000)))fail();
  if(v.distanceMeters!==null&&!finite(v.distanceMeters,0,1000000))fail();
  if(v.steps!==null&&(!Number.isInteger(v.steps)||!finite(v.steps,0,1000000)))fail();
  if(v.energyKcal===null?v.energyKind!==null:(!finite(v.energyKcal,0,20000)||!['active','total'].includes(v.energyKind)))fail();
  let heartRate=null;
  if(v.heartRate!==null){const h=v.heartRate;if(!h||Array.isArray(h)||Object.keys(h).sort().join(',')!=='count,max,mean,min'||!finite(h.min,20,300)||!finite(h.max,h.min,300)||!finite(h.mean,h.min,h.max)||!Number.isInteger(h.count)||!finite(h.count,1,100000))fail();heartRate=Object.freeze({...h});}
  return Object.freeze({...v,heartRate});
}
export function validWatchReceipt(receipt,sessionId,simulated=false) {
  const day=receipt?.creditedDate;
  return receipt?.sessionId===sessionId&&['simulation','review','credited','included'].includes(receipt.state)&&
    typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T00:00:00Z'))&&
    new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day&&
    Number.isInteger(receipt.exerciseMinutesTotal)&&finite(receipt.exerciseMinutesTotal,0,1440)&&(!simulated||receipt.state==='simulation');
}
export function createWatchSync({currentUser,native,rpc,now=()=>Date.now(),onReceipt=()=>{}}) {
  let pending=null,pendingOwner=null;
  async function assertOwner(owner){if((await currentUser())?.id!==owner)throw new Error('A conta mudou. Sincronização interrompida.');}
  async function work(owner){
    await assertOwner(owner);
    const binding=await native.status({owner});
    if(!binding.accepted||binding.owner!==owner)return [];
    if(!uuid.test(binding.channel)||typeof binding.simulated!=='boolean'||typeof binding.nodeId!=='string'||typeof binding.name!=='string')fail();
    await assertOwner(owner);
    await rpc('register_watch_device',{p_device:binding.channel,p_node:binding.nodeId,p_name:binding.name,p_simulated:binding.simulated});
    await assertOwner(owner);
    const result=await native.pending({owner,channel:binding.channel});
    if(!Array.isArray(result.sessions)||result.sessions.length>200)fail();
    const seen=new Set(),sessions=result.sessions.map(row=>{const v=parseWatchSession(row,now());if(v.owner!==owner||v.channel!==binding.channel||v.simulated!==binding.simulated||seen.has(v.sessionId))fail();seen.add(v.sessionId);return v;});
    const receipts=[];
    for(const session of sessions){
      await assertOwner(owner);
      const active=await native.status({owner});
      if(!active.accepted||active.owner!==owner||active.channel!==binding.channel)throw new Error('A conexão com o relógio mudou.');
      const receipt=await rpc('ingest_watch_session',{p_device:binding.channel,p_session:session});
      if(!validWatchReceipt(receipt,session.sessionId,session.simulated))throw new Error('O servidor não confirmou este registro do relógio.');
      await assertOwner(owner);
      await native.confirmed({owner,channel:binding.channel,sessionId:session.sessionId,state:receipt.state});
      await assertOwner(owner);
      receipts.push(receipt);onReceipt({owner,...receipt});
    }
    return receipts;
  }
  return Object.freeze({run(owner){if(!uuid.test(owner))return Promise.reject(new Error('Entre na sua conta.'));if(pending)return pendingOwner===owner?pending:Promise.reject(new Error('Outra conta está sincronizando.'));pendingOwner=owner;pending=work(owner).finally(()=>{pending=null;pendingOwner=null;});return pending;}});
}
