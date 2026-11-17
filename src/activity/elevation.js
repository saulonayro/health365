const MIN_POINTS=7;
const SMOOTHING_RADIUS=2;
const MAX_GAP_MS=30000;
const MIN_DISTANCE_METERS=30;
const EMPTY=Object.freeze({available:false,gainMeters:null,lossMeters:null,segments:[]});

function distance(a,b) {
  const radians=value=>value*Math.PI/180;
  const h=Math.sin(radians(b.latitude-a.latitude)/2)**2+
    Math.cos(radians(a.latitude))*Math.cos(radians(b.latitude))*Math.sin(radians(b.longitude-a.longitude)/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}

function median(values) {
  const sorted=[...values].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
}

function valid(point) {
  return point&&Number.isFinite(point.latitude)&&Math.abs(point.latitude)<=90&&
    Number.isFinite(point.longitude)&&Math.abs(point.longitude)<=180&&
    Number.isFinite(point.altitude)&&point.altitude>=-20000&&point.altitude<=100000&&
    Number.isFinite(point.time);
}

function summarizeGroup(points) {
  if(points.length<MIN_POINTS)return [];
  const smoothed=[];
  for(let i=SMOOTHING_RADIUS;i<points.length-SMOOTHING_RADIUS;i++) {
    const window=points.slice(i-SMOOTHING_RADIUS,i+SMOOTHING_RADIUS+1);
    smoothed.push({point:points[i],altitude:median(window.map(p=>p.altitude))});
  }
  const segments=[];
  for(let i=1;i<smoothed.length;i++) {
    const previous=smoothed[i-1],current=smoothed[i],meters=distance(previous.point,current.point);
    if(!Number.isFinite(meters)||meters<=0)continue;
    const change=current.altitude-previous.altitude;
    segments.push({from:previous.point.timestamp,to:current.point.timestamp,distanceMeters:meters,
      elevationChangeMeters:change,gradePercent:Math.round(change/meters*1000)/10});
  }
  const totalDistance=segments.reduce((sum,segment)=>sum+segment.distanceMeters,0);
  return totalDistance>=MIN_DISTANCE_METERS?segments:[];
}

export function createElevationSummary(points) {
  if(!Array.isArray(points))return {...EMPTY};
  const groups=[];let current=[];
  const finish=()=>{if(current.length)groups.push(current);current=[];};
  for(const point of points) {
    if(!valid(point)){finish();continue;}
    const previous=current.at(-1);
    if(previous&&(point.segmentStart||point.time<=previous.time||point.time-previous.time>MAX_GAP_MS))finish();
    current.push(point);
  }
  finish();
  const segments=groups.flatMap(summarizeGroup);
  if(!segments.length)return {...EMPTY};
  const gainMeters=Math.round(segments.reduce((sum,segment)=>sum+Math.max(0,segment.elevationChangeMeters),0)*10)/10;
  const lossMeters=Math.round(segments.reduce((sum,segment)=>sum+Math.max(0,-segment.elevationChangeMeters),0)*10)/10;
  return {available:true,gainMeters,lossMeters,segments};
}
