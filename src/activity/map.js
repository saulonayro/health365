const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '© OpenStreetMap contributors';

export function createActivityMap({L,container,tileUrl=TILE_URL,elevationElement=null}={}) {
  if(!L?.map||!container)throw new TypeError('Mapa Leaflet/container ausente.');
  const map=L.map(container,{zoomControl:true,preferCanvas:true,attributionControl:true}).setView([-23.55,-46.63],13);
  L.tileLayer(tileUrl,{attribution:ATTRIBUTION,maxZoom:19}).addTo(map);
  const routes=L.layerGroup().addTo(map);
  let marker=null,disposed=false,track=[];
  const valid=p=>p&&Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=90&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180;
  function setPosition(point) {
    if(disposed||!valid(point))return;
    const latLng=[point.latitude,point.longitude];
    if(marker)marker.setLatLng(latLng);else marker=L.marker(latLng,{title:'Sua posição aproximada pelo GPS'}).addTo(map);
  }
  function setTrack(points) {
    if(disposed)return;
    track=Array.isArray(points)?points.filter(valid):[];
    routes.clearLayers();
    let segment=[];
    const flush=()=>{if(segment.length>1)L.polyline(segment,{color:'#0f766e',weight:5,opacity:.92,lineCap:'round',lineJoin:'round'}).addTo(routes);segment=[];};
    for(const point of track){if(point.segmentStart&&segment.length)flush();segment.push([point.latitude,point.longitude]);}
    flush();
  }
  function fitTrack(points=track) {
    if(disposed||!Array.isArray(points))return;
    const coords=points.filter(valid).map(p=>[p.latitude,p.longitude]);
    if(coords.length===1)map.setView(coords[0],16);
    else if(coords.length>1)map.fitBounds(L.latLngBounds(coords),{padding:[24,24],maxZoom:17});
  }
  function setElevation(summary) {
    if(!elevationElement)return;
    if(!summary?.available){elevationElement.textContent='Inclinação indisponível: GPS precisa de mais pontos confiáveis.';return;}
    elevationElement.textContent=`Elevação estimada: +${summary.gainMeters} m / −${summary.lossMeters} m.`;
  }
  return Object.freeze({setPosition,setTrack,fitTrack,setElevation,destroy(){if(disposed)return;disposed=true;map.remove();}});
}

export { ATTRIBUTION, TILE_URL };
