import {formatDuration,formatPace,GPS_LIMITS} from '../activity/metrics.js';

// A média é aritmética das amostras aceitas, não uma média ponderada da sessão.
export function formatWatchHeartRate(value) {
  const empty={available:false,mean:'Indisponível',min:'Indisponível',max:'Indisponível',count:'Sem amostras válidas'};
  if(!value||!['min','max','mean','count'].every(key=>Number.isFinite(value[key]))||
    value.min<20||value.max>300||value.min>value.max||value.mean<value.min||value.mean>value.max||
    !Number.isInteger(value.count)||value.count<1||value.count>100000)return empty;
  const bpm=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:1})+' bpm';
  return {available:true,mean:bpm(value.mean),min:bpm(value.min),max:bpm(value.max),
    count:value.count.toLocaleString('pt-BR')+(value.count===1?' amostra':' amostras')};
}

// Pace is a view of the immutable seconds/meters already stored, not a new sensor reading.
export function formatWatchSession({activeSeconds,distanceMeters}) {
  const validTime=Number.isFinite(activeSeconds)&&activeSeconds>=0;
  const pace=validTime&&activeSeconds>0&&Number.isFinite(distanceMeters)&&distanceMeters>=GPS_LIMITS.paceMeters
    ?activeSeconds*1000/distanceMeters:null;
  return {duration:validTime?formatDuration(activeSeconds):'Indisponível',
    pace:pace===null?'Indisponível':formatPace(pace)};
}
