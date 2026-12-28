 // City growth and daily scenarios. Demand values are simulated.
const cityScenarios=[
  {name:'Opening day',focus:'Establish reliable links across the city.',areas:[],boost:0,traffic:1,target:.55},
  {name:'Tech corridor expansion',focus:'Office growth in Whitefield, ITPL and Electronic City.',areas:[9,13,15,16,24,25],boost:.32,traffic:1.12,target:.57},
  {name:'Airport surge',focus:'Extra trips to and from Kempegowda Airport.',areas:[19,27,1,2],boost:.50,traffic:1.08,target:.58},
  {name:'South neighbourhood growth',focus:'New housing increases demand around Silk Board and the south.',areas:[10,11,12,13,14,18,20],boost:.38,traffic:1.18,target:.60},
  {name:'Rain disruption',focus:'Road delays rise across Bengaluru. Rail and dedicated corridors gain value.',areas:[],boost:0,traffic:1.55,target:.60},
  {name:'Citywide festival',focus:'More trips to central destinations and major interchanges.',areas:[5,6,7,21,22,26],boost:.35,traffic:1.25,target:.62}
];
let cityState={day:1,mode:'career',growth:true,events:true,unlimited:false,startBudget:600,attraction:{},activity:{},development:{},stories:[],milestones:{},earnedGoals:0,grantUsed:false,grantsTotal:0,days:[]};
let requestedCity={mode:'career',growth:true,events:true,unlimited:false,startBudget:600};
try{
  const params=new URLSearchParams(location.search);
  requestedCity={mode:params.get('mode')==='sandbox'?'sandbox':'career',growth:params.get('growth')!=='off',events:params.get('events')!=='off',unlimited:params.get('mode')==='sandbox'&&params.get('funds')==='unlimited',startBudget:Math.max(100,Math.min(10000,Number(params.get('budget'))||600))};
}catch(e){}
let lastPulseAnnouncement='';
function resetCity(){
  lastPulseAnnouncement='';
  cityState={day:1,...requestedCity,attraction:{},activity:{},development:{},stories:[],milestones:{},earnedGoals:0,grantUsed:false,grantsTotal:0,days:[]};
}
function currentScenario(){
  return cityScenarios[cityState.events&&cityState.day>1?1+(cityState.day-2)%(cityScenarios.length-1):0];
}
// Scheduled demand changes give planners time to prepare during each service day.
const demandPulses=[
  {name:'Market lunch rush',areas:[5,26,6],start:750,end:900,boost:.30},
  {name:'Evening office departures',areas:[9,15,16,24,25],start:1050,end:1200,boost:.38},
  {name:'Airport arrivals wave',areas:[19,2,1],start:750,end:900,boost:.42},
  {name:'Stadium crowd',areas:[22,6,7],start:1050,end:1200,boost:.45},
  {name:'Neighbourhood shopping',areas:[10,11,12,18,20],start:750,end:900,boost:.34}
];
function dailyPulses(){
  if(!cityState.events)return [];
  const day=cityState.day;
  return day===1?[demandPulses[0],demandPulses[1]]:
    [demandPulses[[2,4,0][(day-2)%3]],demandPulses[day%2===0?3:1]];
}
function activeDemandPulse(){return dailyPulses().find(e=>minutes>=e.start&&minutes<e.end)||null}
function announceDemandPulse(){
  const pulse=activeDemandPulse(),key=pulse?cityState.day+'|'+pulse.name:'';
  if(key&&key!==lastPulseAnnouncement)say(pulse.name+' · demand rising near '+places[pulse.areas[0]].name+'. See the daily forecast.');
  lastPulseAnnouncement=key;
}
function cityTimeLabel(t){return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
function renderPulseSchedule(){
  const box=$('pulseSchedule');if(!box)return;
  const pulses=dailyPulses();
  const key=cityState.day+'|'+cityState.events+'|'+pulses.map(e=>minutes>=e.end?'done':minutes>=e.start?'active':'next').join('|');
  if(box.dataset.key===key)return;box.dataset.key=key;
  box.innerHTML=pulses.length?pulses.map((e,i)=>{
    const phase=minutes>=e.end?'Finished':minutes>=e.start?'Active':'Upcoming';
    return '<div class="cityEventRow"><b>'+e.name+'</b><span>'+phase+' · '+cityTimeLabel(e.start)+'–'+cityTimeLabel(e.end)+'</span><small>'+e.areas.map(i=>places[i].name).join(', ')+' · demand +'+Math.round(e.boost*100)+'%</small><button class="btn" data-pulse="'+i+'">View areas</button></div>';
  }).join(''):'<p class="hint">Scheduled events are off.</p>';
  box.querySelectorAll('[data-pulse]').forEach(b=>b.onclick=()=>{
    const pulse=dailyPulses()[+b.dataset.pulse];if(!pulse)return;
    $('cityPanel').hidden=true;syncPanels();$('demand').checked=true;$('heatType').value='all';fitStops(pulse.areas);renderMap();
  });
}
const cityMilestones=[
  {id:'reliable',name:'Reliable service',reward:25,description:'Serve 55% of trips with positive net over at least 12 intervals.',met:m=>m.n>=12&&m.served>=.55&&m.net>0},
  {id:'brt',name:'Dedicated corridor',reward:35,description:'Operate a BRT route with riders for at least one interval.',met:(m,rows)=>rows.some(r=>r.boardings>0&&lines.find(l=>l.id===r.id)?.mode==='brt')},
  {id:'district',name:'Growing district',reward:50,description:'Grow any district’s transit attraction by 2%.',met:()=>Object.values(cityState.attraction).some(v=>v>=.02)},
  {id:'coverage',name:'Connected city',reward:75,description:'Serve 70% of trips with positive net over at least 24 intervals.',met:m=>m.n>=24&&m.served>=.70&&m.net>0}
];
function awardCityMilestones(rows){
  if(cityState.mode!=='career')return;
  const m=reportMetrics(),earned=[];
  for(const item of cityMilestones){
    if(cityState.milestones[item.id]||!item.met(m,rows))continue;
    cityState.milestones[item.id]=true;
    if(!cityState.unlimited)budget+=item.reward;
    earned.push(item.name+' +'+item.reward+' cr');
  }
  if(earned.length)say('Milestone earned: '+earned.join(' · '));
}
function renderMilestones(){
  const box=$('cityMilestones');if(!box)return;
  const key=cityState.mode+'|'+JSON.stringify(cityState.milestones);
  if(box.dataset.key===key)return;box.dataset.key=key;
  box.innerHTML=cityState.mode==='career'?cityMilestones.map(item=>{
    const done=cityState.milestones[item.id];
    return '<div class="cityEventRow"><b>'+ (done?'✓ ':'')+item.name+'</b><span>'+(done?'Earned':'+'+item.reward+' cr')+'</span><small>'+item.description+'</small></div>';
  }).join(''):'<p class="hint">Career milestones are available in Career mode.</p>';
}
function renderDistrictGrowth(){
  const box=$('districtGrowth');if(!box)return;
  const districts=places.map(p=>({p,g:cityState.attraction[p.id]||0})).filter(d=>d.g>=.005).sort((a,b)=>b.g-a.g).slice(0,6);
  const key=cityState.growth+'|'+districts.map(d=>d.p.id+':'+Math.round(d.g*100)).join('|');
  if(box.dataset.key===key)return;box.dataset.key=key;
  box.innerHTML=!cityState.growth?'<p class="hint">District growth is off.</p>':districts.length?districts.map(({p,g})=>
    '<button class="cityDistrict" data-district="'+p.id+'"><b>'+p.name+'</b><span>+'+Math.round(g*100)+'% demand</span></button>').join(''):
    '<p class="hint">Districts grow after each day based on ridership. Connect an area and keep service effective to attract trips.</p>';
  box.querySelectorAll('[data-district]').forEach(b=>b.onclick=()=>{
    const p=places[+b.dataset.district];mapView.setView(p.lat,p.lon,13);$('cityPanel').hidden=true;syncPanels();renderMap();
  });
}
function scenarioFocusAreas(){
  const s=currentScenario();
  if(s.areas.length)return s.areas;
  if(s.name==='Rain disruption')return [15,16,9];
  return [20,14,13];
}
function cityIncident(){
  if(!cityState.events||cityState.day<3)return null;
  const type=(cityState.day-3)%3;
  const line=type===1?(lines.find(l=>l.mode==='metro')||lines.find(l=>l.mode==='train')):null;
  return {name:type===1?(line?'Signal fault · '+line.name:'Roadworks near Silk Board'):type===2?'Heavy rain on the eastern corridor':'Roadworks near Silk Board',
    rail:line?.id??null,area:type===2?15:20,road:type!==1||!line,active:minutes>=660&&minutes<750};
}
function serviceFactor(line){
  const e=cityIncident();return e?.active&&e.rail===line.id ? .55 : 1;
}
function cityDemand(){
  const scenario=currentScenario(),growth=cityState.growth?1+.24*Math.log1p(Math.max(0,cityState.day-1)*.2):1;
  const pulse=activeDemandPulse();
  return od.map(([a,b,v])=>{
    const local=cityState.growth?Math.min(.45,Math.max(0,cityState.day-1)*.012):0;
    const hot=scenario.areas.includes(a)||scenario.areas.includes(b);
    const surge=pulse&&(pulse.areas.includes(a)||pulse.areas.includes(b))?pulse.boost:0;
    return [a,b,Math.round(v*growth*(1+(hot?scenario.boost:0))*(1+surge)*(1+local*((a*7+b*3)%5)/4)*(1+Math.max(cityState.attraction[a]||0,cityState.attraction[b]||0))*developmentDemandFactor(a,b))];
  });
}
const modeUnlockDay={bus:1,brt:2,train:3,metro:4};
const modeGoalRequirement={bus:0,brt:1,train:2,metro:4};
function earnedCityGoals(){return cityState.earnedGoals??cityState.days.reduce((sum,d)=>sum+(d.goals||0),0)}
function canBuildMode(id){
  return cityState.mode==='sandbox'||(cityState.day>=(modeUnlockDay[id]||1)&&earnedCityGoals()>=(modeGoalRequirement[id]||0));
}
function modeUnlockLabel(id){
  return 'Day '+modeUnlockDay[id]+' + '+modeGoalRequirement[id]+(modeGoalRequirement[id]===1?' goal':' goals');
}
function canAfford(amount){return cityState.unlimited||amount<=budget}
function cityFundsExhausted(){return !cityState.unlimited&&budget<=0}
function cityGoals(){
  const m=reportMetrics(),s=currentScenario();
  return [
    {ok:m.n>0&&m.served>=s.target,label:'Serve '+Math.round(s.target*100)+'% of trips · '+Math.round(m.served*100)+'% now'},
    {ok:m.n>0&&m.net>=0,label:'Finish with positive operating net'},
    {ok:m.n>0&&m.peak<=90,label:'Keep average peak load at or below 90%'},
    {ok:m.n>0&&m.focus>=.55,label:'Serve 55% of focus-area trips · '+Math.round((m.focus||0)*100)+'% now'}
  ];
}
function recordCityDay(){
  if(cityState.days.some(d=>d.day===cityState.day))return;
  const m=reportMetrics();
  const goals=cityGoals().filter(g=>g.ok).length;
  cityState.earnedGoals=earnedCityGoals()+goals;
  cityState.days.push({day:cityState.day,score:m.score,net:m.net,served:m.served,goals,goalCount:cityGoals().length});
  if(cityState.days.length>100)cityState.days.shift();
}
function renderCity(){
  const s=currentScenario(),m=reportMetrics();
  $('cityDay').textContent='Day '+cityState.day;
  $('cityMode').textContent=cityState.mode==='sandbox'?'Sandbox':'Career';
  $('cityScenario').textContent=s.name;
  const event=cityIncident();
  $('cityBulletin').textContent=cityScenarios.indexOf(s)===0?'Southern commuters are looking for shorter connections.':
    s.name==='Tech corridor expansion'?'Office workers are shifting toward eastern employment hubs.':
    s.name==='Airport surge'?'Airport staff and travellers need dependable terminal links.':
    s.name==='South neighbourhood growth'?'New residents need connections to existing services.':
    s.name==='Rain disruption'?'Road travellers face longer trips during the wet spell.':'Festival visitors are concentrating around central interchanges.';
  $('cityFocus').textContent='Focus areas · '+scenarioFocusAreas().map(i=>places[i].name).join(', ');
  $('cityForecast').textContent=s.focus+' '+(cityState.growth?'Demand growth is active.':'Demand growth is off.')+
    (event?' '+(event.active?'Active incident: ':minutes>=750?'Incident cleared: ':'11:00–12:30 advisory: ')+event.name+'.':'');
  $('cityUnlocks').textContent=cityState.mode==='sandbox'?'All transport modes available.':
    Object.entries(modeUnlockDay).map(([id,day])=>mode(id).name+(canBuildMode(id)?' ✓':' · '+modeUnlockLabel(id))).join(' / ');
  $('cityGoals').innerHTML=cityState.mode==='career'?cityGoals().map(g=>'<div class="goalRow"><i class="'+(g.ok?'met':'')+'">'+(g.ok?'✓':'·')+'</i>'+g.label+'</div>').join(''):'<p class="hint">Sandbox has no required objectives.</p>';
  $('cityHistory').textContent=cityState.days.length?cityState.days.slice(-5).map(d=>'Day '+d.day+' · '+d.goals+'/'+(d.goalCount||3)+' goals · '+d.score+'/100').join(' | '):'No completed days yet.';
  $('nextDay').hidden=minutes<1320&&!cityFundsExhausted();
  $('nextDay').disabled=cityFundsExhausted();
  for(const id of ['reportContinue'])$(id).hidden=minutes<1320||cityFundsExhausted();
  for(const id of ['emergencyFunds','reportGrant'])$(id).hidden=!cityFundsExhausted()||cityState.grantUsed;
  $('cityFunding').textContent=cityState.unlimited?'Unlimited construction and operating funds. Tracked balance: '+credits(budget):'Emergency grants received: '+credits(cityState.grantsTotal);
  $('cityStatus').textContent=minutes>=1320?'Day complete. Review results, then continue.':cityFundsExhausted()?'Funds exhausted. Adjust services or reset the career.':'Current day · '+m.n+' intervals recorded';
  renderPulseSchedule();renderDistrictGrowth();renderMilestones();renderDevelopmentStories();
}
function recordCityActivity(flows){
  for(let i=0;i<flows.length;i++)cityState.activity[i]=(cityState.activity[i]||0)+flows[i];
}
function nextCityDay(){
  if(minutes<1320||cityFundsExhausted())return;
  recordCityDay();
  // Well-used connections attract new residents and trips in their catchments.
  if(cityState.growth){
    const performance=reportMetrics().served,peak=Math.max(1,...Object.values(cityState.activity));
    const next={};
    for(const p of places)next[p.id]=Math.min(.35,(cityState.attraction[p.id]||0)*.92+performance*.025*Math.pow((cityState.activity[p.id]||0)/peak,.7));
    cityState.attraction=next;
    advanceDistrictDevelopment();
  }
  cityState.day++;cityState.grantUsed=false;cityState.activity={};minutes=480;resetShiftStats();history=[];draft=[];running=false;stopTimer();
  render();measure(false);showConsolePanel('cityPanel');
  const story=cityState.stories.find(s=>s.day===cityState.day);
  say(story?'City development · '+places[story.area].name+' · '+developmentName(story.area,story.stage)+'. See Day for the story.':'Day '+cityState.day+' is ready. Review the forecast before pressing Play.');
}
function restoreCity(data){
  if(!data||!Number.isInteger(data.day)||data.day<1||data.day>10000){resetCity();return}
  cityState={day:data.day,mode:data.mode==='sandbox'?'sandbox':'career',growth:data.growth!==false,events:data.events!==false,unlimited:data.mode==='sandbox'&&data.unlimited===true,startBudget:Math.max(100,Math.min(10000,Number(data.startBudget)||600)),
    attraction:Object.fromEntries(places.map(p=>[p.id,Math.max(0,Math.min(.35,Number(data.attraction?.[p.id])||0))])),
    activity:Object.fromEntries(places.map(p=>[p.id,Math.max(0,Number(data.activity?.[p.id])||0)])),
    development:restoreDevelopment(data.development),stories:restoreDevelopmentStories(data.stories),
    milestones:Object.fromEntries(cityMilestones.filter(m=>data.milestones?.[m.id]===true).map(m=>[m.id,true])),
    earnedGoals:Number.isFinite(data.earnedGoals)?Math.max(0,data.earnedGoals):undefined,
    grantUsed:data.grantUsed===true,grantsTotal:Math.max(0,Number(data.grantsTotal)||0),
    days:Array.isArray(data.days)?data.days.filter(d=>d&&[d.day,d.score,d.net,d.served,d.goals].every(Number.isFinite)).slice(-100):[]};
  requestedCity={mode:cityState.mode,growth:cityState.growth,events:cityState.events,unlimited:cityState.unlimited,startBudget:cityState.startBudget};
}

function grantCityFunds(){
  if(!cityFundsExhausted()||cityState.grantUsed)return;
  cityState.grantUsed=true;cityState.grantsTotal+=250;budget+=250;
  renderCity();clock();say('Emergency grant received. Operating results remain unchanged.');
}
