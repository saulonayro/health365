const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '© OpenStreetMap contributors';

export function createActivityMap({L,container,tileUrl=TILE_URL,elevationElement=null}={}) {
  if(!L?.map||!container)throw new TypeError('Mapa Leaflet/container ausente.');
  // Nunca insinuar uma localização antes de receber uma leitura real do GPS.
  const map=L.map(container,{zoomControl:true,preferCanvas:true,attributionControl:true}).setView([0,0],2);
  L.tileLayer(tileUrl,{attribution:ATTRIBUTION,maxZoom:19}).addTo(map);
  const routes=L.layerGroup().addTo(map);
  let marker=null,disposed=false,track=[];
  const coordinates=point=>point?.coords??point;
  const valid=point=>{const p=coordinates(point);return p&&Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=90&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180;};
  function setPosition(point) {
    if(disposed||!valid(point))return;
    const position=coordinates(point),latLng=[position.latitude,position.longitude];
    if(marker)marker.setLatLng(latLng);else marker=L.marker(latLng,{title:'Sua posição atual pelo GPS'}).addTo(map);
    // Segue a posição atual como um mapa de navegação, inclusive no primeiro fix.
    map.setView(latLng,Math.max(map.getZoom?.()||16,16),{animate:false});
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
