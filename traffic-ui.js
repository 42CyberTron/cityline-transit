// Time-of-day scenario overlay. Values are simulated, not live traffic observations.
let trafficSelected=0,trafficRoad=null;
function trafficLevel(spot){
  const hour=minutes/60;
  const peak=Math.max(Math.exp(-Math.pow((hour-9)/2.1,2)),Math.exp(-Math.pow((hour-18)/2.3,2)));
  const event=cityIncident(),p=event&&places[event.area];
  const extra=event?.active&&event.road&&p&&Math.hypot((spot.lat-p.lat)*111,(spot.lon-p.lon)*108)<4?1.45:1;
  return Math.min(1,spot.weight*(.48+.52*peak)*currentScenario().traffic*extra);
}
function trafficColor(v){return v>=.88?'#a72d29':v>=.70?'#db562f':v>=.45?'#d39a26':'#35805a'}
function trafficStatus(v){return v>=.88?'Severe':v>=.70?'Heavy':v>=.45?'Moderate':'Light'}
let delayStamp='',delayCache=new Map();
function roadDelay(a,b){
  const stamp=[minutes,cityState.day,cityState.events,cityIncident()?.road].join('|');
  if(stamp!==delayStamp){delayStamp=stamp;delayCache.clear()}
  const key=Math.min(a,b)+'-'+Math.max(a,b);
  if(delayCache.has(key))return delayCache.get(key);
  const p=places[a],q=places[b];
  let worst=0;
  for(let i=0;i<=4;i++){
    const lat=p.lat+(q.lat-p.lat)*i/4,lon=p.lon+(q.lon-p.lon)*i/4;
    for(const h of TrafficData){
      const km=Math.hypot((lat-h.lat)*111,(lon-h.lon)*108);
      if(km<3)worst=Math.max(worst,trafficLevel(h)*(1-km/5));
    }
  }
  delayCache.set(key,worst);return worst;
}
function focusTraffic(id,roadIndex=null){
  trafficSelected=id;trafficRoad=roadIndex;
  const s=TrafficData.find(x=>x.id===id);if(!s)return;
  $('traffic').checked=true;
  mapView.setView(s.lat,s.lon,13.5);
  renderMap();
  showConsolePanel('trafficPanel');
  say(s.area+' · '+s.road+' · simulated traffic.');
}
let trafficRenderKey='';
function drawTraffic(){
  const on=$('traffic').checked,s=Math.pow(2,mapView.view.zoom-14);
  $('trafficLines').setAttribute('transform',mapView.transform());
  const colors=on?TrafficData.map(h=>trafficColor(trafficLevel(h))):[];
  const key=on?[s,trafficSelected,...colors].join('|'):'off';
  if(key!==trafficRenderKey){
  trafficRenderKey=key;
  $('trafficLines').innerHTML=on?TrafficData.map(h=>{
    const c=trafficColor(trafficLevel(h));
    return h.ways.map((w,i)=>'<path class="trafficLine" data-hot="'+h.id+'" data-road="'+i+'" d="'+w.path+'" fill="none" stroke="'+c+'" stroke-width="'+(h.id===trafficSelected?6:4)/s+'" stroke-linecap="round" stroke-linejoin="round" opacity=".9"><title>'+h.area+' · '+w.name+' · '+trafficStatus(trafficLevel(h))+'</title></path>').join('')
  }).join(''):'';
  }
  $('trafficLines').onclick=e=>{let p=e.target.closest('[data-hot]');if(p)focusTraffic(+p.dataset.hot,+p.dataset.road)};
  $('trafficMarks').innerHTML=on?TrafficData.map(h=>{
    const p=mapView.point(h.lat,h.lon);if(p[0]<0||p[0]>mapView.width||p[1]<0||p[1]>mapView.height)return '';
    const c=trafficColor(trafficLevel(h));
    return '<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+(h.id===trafficSelected?10:5)+'" fill="'+c+'" fill-opacity=".75" stroke="#fff8e8" stroke-width="2"><title>'+h.area+' · '+h.road+'</title></circle>'+(h.id===trafficSelected?'<text x="'+(p[0]+14)+'" y="'+(p[1]+24)+'" font-family="Arial" font-size="15" font-weight="bold" fill="#182c35" stroke="#fff8e8" stroke-width="5" paint-order="stroke">'+h.area+'</text>':'');
  }).join(''):'';
  $('trafficMarks').setAttribute('pointer-events','none');
  if(!$('trafficPanel').hidden)drawTrafficPanel();
}
function drawTrafficPanel(){
  const list=$('hotspots');
  if(!list.children.length){
    list.innerHTML=TrafficData.map(h=>'<button class="hotspot" data-hot="'+h.id+'"><i></i><span>'+h.area+'</span><small></small></button>').join('');
    list.querySelectorAll('[data-hot]').forEach(b=>b.onclick=()=>focusTraffic(+b.dataset.hot));
  }
  list.querySelectorAll('[data-hot]').forEach(b=>{
    const h=TrafficData[+b.dataset.hot],v=trafficLevel(h);
    b.classList.toggle('active',h.id===trafficSelected);
    b.querySelector('i').style.background=trafficColor(v);
    b.querySelector('small').textContent=trafficStatus(v);
  });
  const h=TrafficData[trafficSelected],v=trafficLevel(h);
  const road=trafficRoad!==null&&h.ways[trafficRoad]?h.ways[trafficRoad].name:h.road;
  $('trafficDetail').textContent=h.area+' · '+road+'. '+trafficStatus(v)+' · estimated delay +'+Math.round(v*55)+'% in this scenario.';
}
