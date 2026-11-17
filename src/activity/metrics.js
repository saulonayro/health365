// Limites técnicos de filtragem, não uma promessa de precisão do GPS.
export { createElevationSummary } from './elevation.js';
export const GPS_LIMITS=Object.freeze({accuracyMeters:50,ageMs:15000,futureMs:5000,gapMs:30000,points:20000,paceMeters:50});
export function dateInZone(value,timezone) {
  const date=new Date(value);if(!Number.isFinite(date.getTime()) || typeof timezone!=='string')throw new Error('Data ou fuso inválido.');
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  const part=type=>parts.find(p=>p.type===type).value;return `${part('year')}-${part('month')}-${part('day')}`;
}
export function formatDuration(seconds) {
  if(!Number.isFinite(seconds)||seconds<0)throw new Error('Duração inválida.');
  const whole=Math.floor(seconds);return [Math.floor(whole/3600),Math.floor(whole%3600/60),whole%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function formatPace(seconds) {
  if(seconds===null)return '-- min/km';
  if(!Number.isFinite(seconds)||seconds<=0)return '-- min/km';
  const whole=Math.round(seconds);return `${Math.floor(whole/60)}:${String(whole%60).padStart(2,'0')} min/km`;
}
export function distance(a,b) {
  const radians=value=>value*Math.PI/180;
  const h=Math.sin(radians(b.latitude-a.latitude)/2)**2+Math.cos(radians(a.latitude))*Math.cos(radians(b.latitude))*Math.sin(radians(b.longitude-a.longitude)/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
export function createTrack({startedAt,type}) {
  if(!Number.isFinite(startedAt)||!['caminhada','corrida'].includes(type))throw new Error('Início ou tipo de atividade inválido.');
  const route=[];let meters=0;
  const rejected=reason=>({accepted:false,reason});
  return Object.freeze({
    accept(position,now=Date.now()) {
      const coords=position?.coords,time=position?.timestamp;
      if(!coords||!Number.isFinite(time)||!Number.isFinite(now)||time<startedAt||time<now-GPS_LIMITS.ageMs||time>now+GPS_LIMITS.futureMs)return rejected('timestamp');
      const {latitude,longitude,accuracy}=coords;
      if(![latitude,longitude,accuracy].every(Number.isFinite)||Math.abs(latitude)>90||Math.abs(longitude)>180||accuracy<0)return rejected('coordinates');
      if(accuracy>GPS_LIMITS.accuracyMeters)return rejected('accuracy');
      const previous=route.at(-1);if(previous&&time<=previous.time)return rejected('timestamp');
      if(route.length>=GPS_LIMITS.points)return rejected('limit');
      const point={latitude,longitude,accuracy,time,timestamp:new Date(time).toISOString(),
        altitude:Number.isFinite(coords.altitude)&&coords.altitude>=-20000&&coords.altitude<=100000?coords.altitude:null,
        speed:Number.isFinite(coords.speed)&&coords.speed>=0&&coords.speed<=100?coords.speed:null,segmentStart:!previous||coords.segmentStart===true};
      let reason='point';
      if(previous) {
        const elapsed=time-previous.time,segment=distance(previous,point);
        if(point.segmentStart||elapsed>GPS_LIMITS.gapMs) {point.segmentStart=true;reason='gap';}
        else {
          const maxSpeed=type==='corrida'?12:5;
          if(segment>maxSpeed*elapsed/1000+previous.accuracy+accuracy)return rejected('jump');
          if(segment<Math.max(3,Math.min(10,Math.max(previous.accuracy,accuracy)/2)))return rejected('jitter');
          meters+=segment;
        }
      }
      route.push(point);return {accepted:true,reason,point:{...point}};
    },
    points:()=>route.map(point=>({...point})),
    stats(now=Date.now(),pausedMilliseconds=0) {
      if(!Number.isFinite(now)||now<startedAt)throw Object.assign(new Error('O relógio do dispositivo mudou. Confira a hora antes de concluir.'),{code:'ACTIVITY_DURATION'});
      if(now-startedAt>86400000)throw Object.assign(new Error('O registro ultrapassou 24 horas. Não foi concluído automaticamente.'),{code:'ACTIVITY_DURATION'});
      if(!Number.isFinite(pausedMilliseconds)||pausedMilliseconds<0||pausedMilliseconds>(now-startedAt))throw new Error('Duração pausada inválida.');
      const seconds=(now-startedAt)/1000;
      const activeSeconds=seconds-pausedMilliseconds/1000;
      return {seconds,activeSeconds,distanceMeters:meters,pointCount:route.length,
        paceSecondsPerKm:meters>=GPS_LIMITS.paceMeters&&activeSeconds>0?activeSeconds*1000/meters:null};
    }
  });
}
