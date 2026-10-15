const messages={
  1:'Permissão de localização negada. Autorize o GPS nas configurações para registrar o trajeto.',
  2:'Localização indisponível. Confira se o GPS está ativado.',3:'O GPS demorou para responder. Procure um local com sinal melhor.',
  'OS-PLUG-GLOC-0003':'Permissão de localização negada. Autorize o GPS nas configurações para registrar o trajeto.',
  'OS-PLUG-GLOC-0007':'Ative a localização do dispositivo para registrar o trajeto.',
  'OS-PLUG-GLOC-0009':'A ativação da localização foi cancelada.',
  'OS-PLUG-GLOC-0010':'O GPS demorou para responder. Procure um local com sinal melhor.'
};
export function createLocationAdapter({isNative,native=()=>null,web=()=>null}) {
  const options={enableHighAccuracy:true,maximumAge:0,timeout:15000,interval:5000,minimumUpdateInterval:3000};
  return Object.freeze({
    async prepare() {
      if(!isNative()) {if(!web()?.watchPosition)throw new Error('O GPS não está disponível neste navegador.');return;}
      const gps=native();if(!gps?.watchPosition)throw new Error('O GPS nativo ainda não está instalado neste APK.');
      let permission=await gps.checkPermissions();
      if(permission.location!=='granted')permission=await gps.requestPermissions({permissions:['location']});
      if(permission.location!=='granted')throw new Error('Autorize a localização precisa nas configurações do aparelho. Nenhuma atividade foi iniciada.');
    },
    async watch(onPosition,onError) {
      let stopped=false;
      const report=error=>{if(!stopped)onError(new Error(messages[error?.code]||'Não foi possível obter o GPS agora. Confira a localização e a permissão do aparelho.'));};
      if(isNative()) {
        const gps=native();if(!gps?.watchPosition)throw new Error('O GPS nativo ainda não está instalado neste APK.');
        const id=await gps.watchPosition(options,(position,error)=>{if(stopped)return;if(error)report(error);else if(position)onPosition(position);});
        return async()=>{stopped=true;await gps.clearWatch({id});};
      }
      const gps=web();if(!gps?.watchPosition)throw new Error('O GPS não está disponível neste navegador.');
      const id=gps.watchPosition(position=>{if(!stopped)onPosition(position);},report,options);
      return async()=>{stopped=true;gps.clearWatch(id);};
    }
  });
}
