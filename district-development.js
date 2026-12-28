// Fictional development overlay. Buildings represent simulation stages, not surveyed structures.
const developmentThresholds=[0,.01,.035,.075];
function projectDistrictAttraction(){
  const performance=reportMetrics().served,peak=Math.max(1,...Object.values(cityState.activity)),next={};
  for(const p of places)next[p.id]=Math.min(.35,(cityState.attraction[p.id]||0)*.92+performance*.025*Math.pow((cityState.activity[p.id]||0)/peak,.7));
  return next;
}
function renderDevelopmentProgress(){
  const box=$('districtProgress');if(!box)return;
  if(!cityState.growth){box.textContent='District growth is off.';box.dataset.key='off';return}
  const projected=projectDistrictAttraction();
  const districts=places.filter(p=>cityState.activity[p.id]>0).sort((a,b)=>projected[b.id]-projected[a.id]).slice(0,4).map(p=>{
    const stage=cityState.development[p.id]||0,target=developmentThresholds[Math.min(3,stage+1)];
    const route=lines.filter(l=>l.stops.includes(p.id)).sort((a,b)=>(opsRows.find(r=>r.id===b.id)?.boardings||0)-(opsRows.find(r=>r.id===a.id)?.boardings||0))[0];
    return {id:p.id,stage,target,projected:Math.round(projected[p.id]*1000)/10,route:route?.id,name:route?.name};
  });
  const key=JSON.stringify(districts);if(box.dataset.key===key)return;box.dataset.key=key;
  box.innerHTML=districts.length?districts.map(d=>{
    const target=d.target*100,progress=target?Math.min(100,d.projected/target*100):0;
    return '<div class="cityEventRow"><b>'+places[d.id].name+'</b><span>Stage '+d.stage+'</span>'+
      '<small>'+(d.stage===3?'District interchange established.':'Projected attraction '+d.projected.toFixed(1)+'% / '+target.toFixed(1)+'% for next stage at day end.')+'</small>'+
      (d.stage<3?'<progress max="100" value="'+progress+'" aria-label="Projected district growth"></progress>':'')+
      (d.route?'<button class="btn" data-growth-route="'+d.route+'">Inspect '+d.name+'</button>':'')+'</div>';
  }).join(''):'<p class="hint">Advance the simulation to see projected growth and routes serving each district.</p>';
  box.querySelectorAll('[data-growth-route]').forEach(b=>b.onclick=()=>focusService(+b.dataset.growthRoute));
}
function developmentName(area,stage){
  const employment=[9,13,15,24,25].includes(area),airport=[19,27].includes(area);
  return (airport?['','Staff housing','Airport district','Airport interchange']:
    employment?['','New housing','Employment campus','Regional interchange']:
    ['','New housing','Neighbourhood hub','District interchange'])[stage]||'Established district';
}
function developmentDemandFactor(a,b){
  if(!cityState.growth)return 1;
  const stage=Math.max(cityState.development[a]||0,cityState.development[b]||0);
  return 1+([0,.04,.10,.18][stage]||0);
}
function advanceDistrictDevelopment(){
  if(!cityState.growth)return;
  const additions=[];
  for(const p of places){
    if(!(cityState.activity[p.id]>0))continue;
    const growth=cityState.attraction[p.id]||0,old=cityState.development[p.id]||0;
    let stage=old;
    for(let i=old+1;i<=3;i++)if(growth>=developmentThresholds[i])stage=i;
    if(stage===old)continue;
    cityState.development[p.id]=stage;
    additions.push({area:p.id,stage,day:cityState.day+1});
  }
  cityState.stories=[...additions.sort((a,b)=>b.stage-a.stage),...cityState.stories].slice(0,50);
}
function restoreDevelopment(data){
  return Object.fromEntries(places.map(p=>[p.id,Math.max(0,Math.min(3,Math.floor(Number(data?.[p.id])||0)))]));
}
function restoreDevelopmentStories(data){
  return Array.isArray(data)?data.filter(s=>s&&Number.isInteger(s.area)&&s.area>=0&&s.area<places.length&&
    Number.isInteger(s.stage)&&s.stage>=1&&s.stage<=3&&Number.isInteger(s.day)&&s.day>=1).slice(0,50):[];
}
function focusDevelopment(area){
  const p=places[area];if(!p)return;
  $('cityPanel').hidden=true;syncPanels();mapView.setView(p.lat,p.lon,13.5);renderMap();
}
function renderDevelopmentStories(){
  const box=$('developmentStories');if(!box)return;
  const stories=cityState.stories.slice(0,8),key=JSON.stringify(stories);
  if(box.dataset.key===key)return;box.dataset.key=key;
  box.innerHTML=stories.length?stories.map(s=>{
    const p=places[s.area],name=developmentName(s.area,s.stage);
    const effect=['','New residents add local trips.','More jobs and services bring more travel.','A larger interchange attracts more trips and raises capacity needs.'][s.stage];
    return '<button class="developmentStory" data-area="'+s.area+'"><small>Day '+s.day+' · Stage '+s.stage+'</small><b>'+p.name+' · '+name+'</b><span>'+effect+'</span></button>';
  }).join(''):'<p class="hint">Sustained ridership grows neighbourhoods over successive days. New buildings appear on the map as districts develop.</p>';
  box.querySelectorAll('[data-area]').forEach(b=>b.onclick=()=>focusDevelopment(+b.dataset.area));
}
function renderDevelopmentMap(){
  const layer=$('developmentLayer');if(!layer)return;
  if(!cityState.growth||!$('developmentToggle').checked){layer.innerHTML='';return}
  const zoom=mapView.view.zoom,scale=Math.max(1,Math.min(1.7,1.3*Math.pow(2,(zoom-12.5)*.22)));
  function building(x,y,w,h){
    const d=4;
    return '<g transform="translate('+x+' '+y+')"><path d="M0 0v-'+h+'l'+d+' -3v'+h+'Z" fill="#477e83"/>'+
      '<path d="M0 -'+h+'l'+d+' -3 '+w+' 0 -'+d+' 3Z" fill="#a7e5cf"/>'+
      '<path d="M0 0h'+w+'v-'+h+'H0Z" fill="#72b5a7" stroke="#315e65" stroke-width=".8"/>'+
      '<path d="M'+w+' 0l'+d+' -3v-'+h+'l-'+d+' 3Z" fill="#497f84"/></g>';
  }
  layer.innerHTML=places.filter(p=>p.x>=-20&&p.y>=-20&&p.x<=mapView.width+20&&p.y<=mapView.height+20&&(cityState.development[p.id]||0)>0).map(p=>{
    const stage=cityState.development[p.id],x=p.x+13,y=p.y+20;
    const blocks=building(0,0,7,stage===1?7:10)+building(10,3,7,stage===1?9:stage===2?15:21)+
      (stage>=2?building(20,6,8,stage===2?11:19):'')+(stage>=3?building(5,12,9,15):'');
    return '<g transform="translate('+x.toFixed(1)+' '+y.toFixed(1)+') scale('+scale.toFixed(2)+')">'+
      '<rect x="-4" y="-24" width="40" height="42" rx="5" fill="#142b34" fill-opacity=".82" stroke="#70dcb5" stroke-opacity=".8"/>'+blocks+'</g>';
  }).join('');
}
