let opsRows=[],incidentSnapshot='',toastTimer=null,lastPausedIncident='';
let guidedPace=true;
try{guidedPace=localStorage.getItem('citylinePace')!=='live'}catch(e){}
function pauseForPlanning(){
  if(guidedPace&&running){running=false;stopTimer();updatePlayback()}
}
const panelIds=['routePanel','inspectorPanel','buildPanel','financePanel','incidentPanel','trafficPanel','settingsPanel','briefPanel','cityPanel'];
function syncPanels(){
  document.querySelectorAll('[data-panel-toggle]').forEach(b=>{
    const on=!$(b.dataset.panelToggle).hidden;
    b.classList.toggle('active',on);b.setAttribute('aria-expanded',String(on));
  });
}
function showConsolePanel(id){
  $('toolsMenu').open=false;
  pauseForPlanning();
  if(id==='trafficPanel')drawTrafficPanel();
  if(id!=='routePanel')panelIds.filter(p=>p!=='routePanel'&&p!==id).forEach(p=>$(p).hidden=true);
  $(id).hidden=false;syncPanels();
}
function toggleConsolePanel(id){
  if($(id).hidden)showConsolePanel(id);
  else{$(id).hidden=true;syncPanels()}
}
function updateInspectorStats(){
  const r=opsRows.find(x=>x.id===selected);
  if(!r){$('upgradeBox').hidden=true;$('inspectorStory').hidden=true;return}
  const n=r.revenue-r.operating-r.maintenance;
  renderUpgrade(lines.find(l=>l.id===selected),r);
  const story=r.stories?.[0];$('inspectorStory').hidden=!story;
  if(story){
    $('storyTitle').textContent=places[story.from].name+' → '+places[story.to].name;
    $('storyDetail').textContent=story.count+' simulated riders used this service in the current 5-minute interval.';
  }
  $('inspectorNet').textContent=(n>=0?'+':'')+n.toFixed(2)+' cr';
  $('inspectorNet').className=n>=0?'positive':'negative';
  $('inspectorLoad').textContent=r.occupancy+'%';
  $('inspectorDelay').textContent='+'+r.delay+'%';
  $('inspectorAdvice').textContent=r.boardings===0?
    (r.potential>0?'Trips prefer this route in the initial assignment, but available capacity or transfers prevented boardings.':
    'No modeled trip currently chooses this service. Existing routes may be faster or cheaper, or demand at these stops may be low.'):
    r.occupancy>=85?'Crowding is high. Try a shorter headway and check the cost.':
    r.delay>=15?'Road delays are slowing this service. Consider a dedicated BRT corridor.':
    n<0?'This service is losing money. Review its fare, frequency and connections.':
    'This service covers its operating costs. Watch demand as the day changes.';
}
function openInspector(){showConsolePanel('inspectorPanel');updateInspectorStats()}
function focusService(id){
  const l=lines.find(x=>x.id===id);if(!l)return;
  const stops=l.stops.map(i=>places[i]),lats=stops.map(p=>p.lat),lons=stops.map(p=>p.lon);
  const lat=(Math.min(...lats)+Math.max(...lats))/2,lon=(Math.min(...lons)+Math.max(...lons))/2;
  const pts=stops.map(p=>mapView.point(p.lat,p.lon)),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const dx=Math.max(1,Math.max(...xs)-Math.min(...xs)),dy=Math.max(1,Math.max(...ys)-Math.min(...ys));
  const change=Math.log2(Math.min(mapView.width*.65/dx,mapView.height*.65/dy));
  mapView.setView(lat,lon,Math.min(13.5,mapView.view.zoom+change));selectLine(id);
}
function showNotice(s){
  const n=$('notice');n.textContent=s;n.hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.hidden=true,3500);
}
function routeStrip(l){
  const m=mode(l.mode),r=opsRows.find(x=>x.id===l.id),pct=r?.occupancy||0;
  const net=r?r.revenue-r.operating-r.maintenance:0;
  return '<button class="routeItem '+(l.id===selected?'active':'')+'" data-id="'+l.id+'" style="--c:'+m.color+'">'+
    '<span class="routeName"><span><i class="modeMark"></i>'+l.name+'</span><span class="'+(net>=0?'positive':'negative')+'" data-route-profit="'+l.id+'">'+(net>=0?'+':'')+net.toFixed(2)+'</span></span>'+
    '<span class="routeMeta"><span>'+m.name+' · '+l.freq+' min</span><span data-route-stat="'+l.id+'">'+pct+'%</span></span>'+
    '<span class="loadTrack"><i data-route-meter="'+l.id+'" style="width:'+pct+'%"></i></span></button>';
}
let passengerFlows=[],demandGaps=[],gapSignature='';
function setPassengerFlows(flows){passengerFlows=flows;drawPassengers()}
function setDemandGaps(gaps){
  demandGaps=gaps;
  const signature=JSON.stringify(gaps.slice(0,5));
  if(signature===gapSignature)return;
  gapSignature=signature;
  $('opportunityList').innerHTML=gaps.slice(0,5).map((g,i)=>
    '<button class="opportunity" data-gap="'+i+'"><span><b>'+places[g.a].name+' → '+places[g.b].name+
    '</b><small>'+g.reason+' · '+g.count+' trips / 5m</small></span><i>Draft</i></button>').join('')||'<p class="hint">No unmet trip pairs in this interval.</p>';
  $('opportunityList').querySelectorAll('[data-gap]').forEach(b=>b.onclick=()=>suggestLink(+b.dataset.gap));
}
function fitStops(stops){
  const ps=stops.map(i=>places[i]),lats=ps.map(p=>p.lat),lons=ps.map(p=>p.lon);
  const pts=ps.map(p=>mapView.point(p.lat,p.lon)),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const dx=Math.max(1,Math.max(...xs)-Math.min(...xs)),dy=Math.max(1,Math.max(...ys)-Math.min(...ys));
  const change=Math.log2(Math.min(mapView.width*.65/dx,mapView.height*.65/dy));
  mapView.setView((Math.min(...lats)+Math.max(...lats))/2,(Math.min(...lons)+Math.max(...lons))/2,Math.min(13.5,mapView.view.zoom+change));
}
function suggestLink(index){
  const gap=demandGaps[index];if(!gap)return;
  if(gap.reason==='Fare'){showConsolePanel('financePanel');say('These trips are discouraged by fares. Review service fares in Finance.');return}
  const apply=()=>{draft=[gap.a,gap.b];fitStops(draft);showConsolePanel('buildPanel');renderMap();renderDraft();say('Suggested link added to the draft.')};
  if(draft.length)confirmDialog('Replace draft?','Replace the current route draft with this trip pair?',apply);
  else apply();
}
function drawPassengers(){
  if(mapView.view.zoom<12.5){$('passengerActivity').innerHTML='';return}
  const weights=passengerFlows.length?passengerFlows:places.map(()=>0);
  const max=Math.max(...weights)||1;
  $('passengerActivity').innerHTML=places.map(p=>{
    if(p.x<0||p.y<0||p.x>mapView.width||p.y>mapView.height)return '';
    const count=Math.round(weights[p.id]/max*7);let dots='';
    for(let i=0;i<count;i++){
      const a=i*2.4+p.id*.7,r=12+(i%3)*4,x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r;
      dots+='<circle class="passenger" cx="'+x+'" cy="'+y+'" r="1.8" fill="#9de6cb" style="animation-delay:-'+(i*.3)+'s">'+
        '<animateTransform attributeName="transform" type="translate" from="0 0" to="'+((p.x-x)*.65)+' '+((p.y-y)*.65)+'" dur="'+(2.2+i*.2)+'s" begin="-'+(i*.4)+'s" repeatCount="indefinite"/></circle>';
    }
    return dots;
  }).join('');
}
function renderOps(rows){
  opsRows=rows;
  let net=0;
  rows.forEach(r=>{
    const n=r.revenue-r.operating-r.maintenance;net+=n;
    document.querySelectorAll('[data-route-profit="'+r.id+'"]').forEach(e=>{e.textContent=(n>=0?'+':'')+n.toFixed(2);e.className=n>=0?'positive':'negative'});
    document.querySelectorAll('[data-route-stat="'+r.id+'"]').forEach(e=>e.textContent=r.occupancy+'%');
    document.querySelectorAll('[data-route-meter="'+r.id+'"]').forEach(e=>e.style.width=r.occupancy+'%');
  });
  $('opsNet').textContent=(net>=0?'+':'')+net.toFixed(2)+' cr';
  $('opsNet').className=net>=0?'positive':'negative';
  updateInspectorStats();
  let issues=[];
  const event=cityIncident(),pulse=activeDemandPulse();
  if(event?.active)issues.push({id:event.rail??null,kind:'City incident',detail:event.name,rank:200});
  if(pulse)issues.push({id:'pulse',kind:'Demand surge',detail:pulse.name+' · '+places[pulse.areas[0]].name,rank:160});
  rows.forEach(r=>{
    if(r.occupancy>=(guidedPace?95:85))issues.push({id:r.id,kind:'Crowding',detail:r.name+' · '+r.occupancy+'% peak load',rank:r.occupancy+20});
    if(r.delay>=(guidedPace?25:15))issues.push({id:r.id,kind:'Road delay',detail:r.name+' · +'+r.delay+'% travel time',rank:r.delay+40});
  });
  issues.sort((a,b)=>b.rank-a.rank);
  const groups=new Map();
  for(const issue of issues){
    const key=issue.id??'city';
    if(!groups.has(key))groups.set(key,{...issue,details:[]});
    groups.get(key).details.push(issue.detail);
  }
  const grouped=[...groups.values()];
  $('incidentCount').textContent=grouped.length;
  $('incidentCount').hidden=guidedPace&&!event?.active&&!pulse;
  $('incidentPreview').textContent=grouped.length?grouped[0].kind+' · '+grouped[0].detail:'Network running smoothly';
  $('incidentIndicator').classList.toggle('clear',!grouped.length||(guidedPace&&!event?.active&&!pulse));
  const signature=JSON.stringify(grouped);
  if(signature!==incidentSnapshot){
    const wasOpen=document.getElementById('moreAlerts')?.open||false;
    incidentSnapshot=signature;
    const item=i=>'<button class="incidentItem" data-incident="'+(i.id??'city')+'"><span class="incidentDot"></span><span><b>'+i.kind+'</b><small>'+i.details.join(' · ')+'</small></span></button>';
    $('incidentList').innerHTML=grouped.length?grouped.slice(0,3).map(item).join('')+
      (grouped.length>3?'<details id="moreAlerts" '+(wasOpen?'open':'')+'><summary>More network notes ('+(grouped.length-3)+')</summary>'+grouped.slice(3).map(item).join('')+'</details>':''):
      '<p class="hint">No active service incidents.</p>';
    $('incidentList').querySelectorAll('[data-incident]').forEach(b=>b.onclick=()=>{
        if(b.dataset.incident==='pulse'){showConsolePanel('cityPanel');return}
      if(b.dataset.incident==='city'){
        const e=cityIncident();
        if(e?.road){const p=places[e.area];$('traffic').checked=true;mapView.setView(p.lat,p.lon,13.5);renderMap();showConsolePanel('trafficPanel')}
        else showConsolePanel('cityPanel');
        return;
      }
      const id=+b.dataset.incident,l=lines.find(x=>x.id===id);if(!l)return;
      focusService(id);
    });
  }
}
document.addEventListener('DOMContentLoaded',()=>{
  $('guidedPace').checked=guidedPace;
  $('guidedPace').onchange=()=>{
    guidedPace=$('guidedPace').checked;
    try{localStorage.setItem('citylinePace',guidedPace?'guided':'live')}catch(e){}
    if(running)startTimer();
  };
  document.querySelectorAll('[data-panel-toggle]').forEach(b=>b.onclick=()=>toggleConsolePanel(b.dataset.panelToggle));
  document.querySelectorAll('[data-panel-close]').forEach(b=>b.onclick=()=>{$(b.dataset.panelClose).hidden=true;syncPanels()});
  $('incidentBar').onclick=()=>showConsolePanel('incidentPanel');
  $('heatType').onchange=()=>{if(!$('demand').checked)$('demand').checked=true;renderHeat()};
  if(innerWidth<760)$('routePanel').hidden=true;
  document.addEventListener('click',e=>{
    if(!$('toolsMenu').contains(e.target))$('toolsMenu').open=false;
  });
  syncPanels();
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||$('overlay').classList.contains('open'))return;
    panelIds.filter(id=>id!=='routePanel').forEach(id=>$(id).hidden=true);syncPanels();
  });
});

