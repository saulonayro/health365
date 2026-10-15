// Contrato preparatório, sem endpoint nem permissão para salvar na conta.
// A origem declarada no JSON NÃO comprova transporte, pareamento ou autenticidade.
const allowed=new Set(['sessionId','deviceName','type','startedAt','endedAt','distanceMeters','caloriesKcal','caloriesKind']);
export function wearablePreview(input,{environment='simulation'}={}) {
    if(!['simulation','unverified-device'].includes(environment)||!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!allowed.has(key)))throw new Error('Formato de relógio não suportado nesta etapa.');
    if(typeof input.sessionId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(input.sessionId)||typeof input.deviceName!=='string'||input.deviceName.trim().length<1||input.deviceName.length>80||!['caminhada','corrida'].includes(input.type))throw new Error('Identificação da sessão ou dispositivo inválida.');
    const instant=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)?Date.parse(value):NaN;
    const start=instant(input.startedAt),end=instant(input.endedAt);
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>86400000)throw new Error('Duração de relógio inválida.');
    if(!Number.isFinite(input.distanceMeters)||input.distanceMeters<0||input.distanceMeters>1000000)throw new Error('Distância de relógio inválida.');
    const hasEnergy=input.caloriesKcal!==null&&input.caloriesKcal!==undefined;
    if(hasEnergy&&(!Number.isFinite(input.caloriesKcal)||input.caloriesKcal<0||input.caloriesKcal>20000||!['active','total'].includes(input.caloriesKind)))throw new Error('Calorias gastas precisam de valor e tipo explícitos do dispositivo.');
    if(!hasEnergy&&input.caloriesKind!=null)throw new Error('Tipo de calorias sem um valor informado.');
    const seconds=(end-start)/1000;
    return Object.freeze({sessionId:input.sessionId,deviceName:input.deviceName.trim(),type:input.type,
        startedAt:new Date(start).toISOString(),endedAt:new Date(end).toISOString(),durationSeconds:seconds,
        distanceMeters:input.distanceMeters,paceSecondsPerKm:input.distanceMeters>=50?seconds*1000/input.distanceMeters:null,
        energy:hasEnergy?Object.freeze({kcal:input.caloriesKcal,kind:input.caloriesKind,nature:'device-estimate',metric:'energy-expended'}):null,
        source:environment==='simulation'?'wearable-simulation':'unverified-smartwatch',simulated:environment==='simulation',
        verifiedTransport:false,persistable:false});
}
