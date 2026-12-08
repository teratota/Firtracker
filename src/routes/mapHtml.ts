/**
 * Page de carte embarquée dans une WebView : MapLibre GL JS + fond OpenFreeMap (gratuit, sans clé),
 * tracé suivant les chemins via le serveur OSRM de FOSSGIS (profils à pied / vélo, 1 requête par seconde max).
 * Communication : la page envoie l'état du tracé à l'appli (postMessage), l'appli pilote la page (window.cmd).
 */
export const MAP_HTML = `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link href="https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.css" rel="stylesheet" />
<script src="https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.js"></script>
<style>
  html,body,#map{margin:0;padding:0;height:100%;width:100%;background:#1b1d21}
  .wp{width:22px;height:22px;border-radius:11px;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5);
      color:#fff;font:bold 11px sans-serif;display:flex;align-items:center;justify-content:center}
  #err{position:absolute;top:40%;left:10%;right:10%;color:#fff;font:15px sans-serif;text-align:center;display:none}
</style></head>
<body><div id="map"></div><div id="err">Carte indisponible : vérifie ta connexion Internet.</div>
<script>
var post = function(o){ try { window.ReactNativeWebView.postMessage(JSON.stringify(o)); } catch(e){} };
if (typeof maplibregl === 'undefined') { document.getElementById('err').style.display='block'; post({type:'error', message:'maplibre'}); }
var state = { wps: [], profile: 'foot', snap: true, geom: [], color: '#2EC4B6', busy: false, pending: false, last: 0 };
var map = new maplibregl.Map({
  container: 'map', style: 'https://tiles.openfreemap.org/styles/liberty',
  center: [2.35, 48.85], zoom: 12, attributionControl: { compact: true }
});
var markers = [];
function dist(a,b){ var R=6371000, t=Math.PI/180, dLa=(b[1]-a[1])*t, dLo=(b[0]-a[0])*t;
  var h=Math.sin(dLa/2)*Math.sin(dLa/2)+Math.cos(a[1]*t)*Math.cos(b[1]*t)*Math.sin(dLo/2)*Math.sin(dLo/2);
  return 2*R*Math.asin(Math.sqrt(h)); }
function length(c){ var d=0; for (var i=1;i<c.length;i++) d+=dist(c[i-1],c[i]); return d; }
function drawMarkers(){
  markers.forEach(function(m){ m.remove(); }); markers=[];
  state.wps.forEach(function(p,i){
    var el=document.createElement('div'); el.className='wp';
    var last = i===state.wps.length-1 && i>0;
    el.style.background = i===0 ? '#1E9E4A' : last ? '#E0443E' : state.color;
    el.textContent = i===0 ? 'D' : last ? 'A' : String(i);
    markers.push(new maplibregl.Marker({element: el}).setLngLat(p).addTo(map));
  });
}
function drawLine(){
  var data = { type:'Feature', geometry:{ type:'LineString', coordinates: state.geom.length>1 ? state.geom : [] } };
  var src = map.getSource('route');
  if (src) src.setData(data);
  else if (map.isStyleLoaded()) {
    map.addSource('route', { type:'geojson', data: data });
    map.addLayer({ id:'route-casing', type:'line', source:'route', paint:{ 'line-color':'#ffffff', 'line-width':8 }, layout:{'line-cap':'round','line-join':'round'} });
    map.addLayer({ id:'route', type:'line', source:'route', paint:{ 'line-color': state.color, 'line-width':5 }, layout:{'line-cap':'round','line-join':'round'} });
  }
  if (map.getLayer('route')) map.setPaintProperty('route','line-color', state.color);
}
function emit(extra){
  post(Object.assign({ type:'route', waypoints: state.wps, geometry: state.geom, distance_m: length(state.geom), snapped: state.snap }, extra||{}));
}
function straight(){ state.geom = state.wps.slice(); drawLine(); emit(); }
function route(){
  drawMarkers();
  if (state.wps.length < 2 || !state.snap) { straight(); return; }
  var wait = Math.max(0, 1100 - (Date.now()-state.last));
  if (state.busy) { state.pending = true; return; }
  state.busy = true;
  setTimeout(function(){
    state.last = Date.now();
    var coords = state.wps.slice(0, 60).map(function(p){ return p[0].toFixed(6)+','+p[1].toFixed(6); }).join(';');
    var url = 'https://routing.openstreetmap.de/routed-'+state.profile+'/route/v1/driving/'+coords+'?overview=full&geometries=geojson&steps=false';
    post({ type:'busy', value:true });
    fetch(url).then(function(r){ return r.json(); }).then(function(j){
      if (j && j.routes && j.routes[0]) { state.geom = j.routes[0].geometry.coordinates; drawLine(); emit(); }
      else { straight(); post({ type:'warn', message:'Pas de chemin trouvé : tracé en ligne droite.' }); }
    }).catch(function(){ straight(); post({ type:'warn', message:'Itinéraire indisponible (réseau) : tracé en ligne droite.' }); })
    .finally(function(){ state.busy=false; post({ type:'busy', value:false }); if (state.pending){ state.pending=false; route(); } });
  }, wait);
}
map.on('load', function(){ drawLine(); post({ type:'ready' }); });
map.on('error', function(e){ post({ type:'maperror', message: String(e && e.error && e.error.message || e) }); });
map.on('click', function(e){ if (state.readonly) return; state.wps.push([e.lngLat.lng, e.lngLat.lat]); route(); });
var me = null;
function drawLive(coords, follow){
  var data = { type:'Feature', geometry:{ type:'LineString', coordinates: coords.length>1 ? coords : [] } };
  if (map.getSource('live')) map.getSource('live').setData(data);
  else {
    map.addSource('live', { type:'geojson', data: data });
    map.addLayer({ id:'live-casing', type:'line', source:'live', paint:{ 'line-color':'#ffffff', 'line-width':7 }, layout:{'line-cap':'round','line-join':'round'} });
    map.addLayer({ id:'live', type:'line', source:'live', paint:{ 'line-color':'#ef4444', 'line-width':4 }, layout:{'line-cap':'round','line-join':'round'} });
  }
  if (coords.length){
    var last = coords[coords.length-1];
    if (!me){ var el=document.createElement('div'); el.style.cssText='width:18px;height:18px;border-radius:9px;background:#3b82f6;border:3px solid #fff;box-shadow:0 0 0 6px rgba(59,130,246,.3)'; me=new maplibregl.Marker({ element: el }).setLngLat(last).addTo(map); }
    else me.setLngLat(last);
    if (follow) map.easeTo({ center: last, duration: 600 });
  }
}
window.cmd = function(c){
  try {
    if (c.type==='undo'){ state.wps.pop(); route(); }
    else if (c.type==='clear'){ state.wps=[]; state.geom=[]; drawMarkers(); drawLine(); emit(); }
    else if (c.type==='loop'){ if (state.wps.length>1){ state.wps.push(state.wps[0].slice()); route(); } }
    else if (c.type==='reverse'){ state.wps.reverse(); route(); }
    else if (c.type==='settings'){ state.profile=c.profile; state.snap=c.snap; state.color=c.color; drawMarkers(); if (state.wps.length>1) route(); else drawLine(); }
    else if (c.type==='readonly'){ state.readonly = !!c.value; }
    else if (c.type==='live'){ drawLive(c.coords||[], c.follow); }
    else if (c.type==='center'){ map.flyTo({ center:[c.lng,c.lat], zoom: c.zoom||14 }); }
    else if (c.type==='load'){
      state.wps = c.waypoints||[]; state.geom = c.geometry||[]; drawMarkers(); drawLine(); emit();
      if (state.geom.length>1){ var b=new maplibregl.LngLatBounds(state.geom[0], state.geom[0]); state.geom.forEach(function(p){ b.extend(p); }); map.fitBounds(b, { padding: 60, duration: 0 }); }
    }
  } catch(e){ post({ type:'warn', message:String(e) }); }
};
</script></body></html>`;
