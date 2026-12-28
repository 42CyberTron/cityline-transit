 // Guided planning briefs and non-destructive route estimates.
let missionStage=0,previewTimer=null,previewKey='',previewOutput=null;
let missionChoices=null,missionChoiceId=null,missionResultId=null,celebrationTimer=null;
function compareCityPlans(){
  const box=$('planOptions'),options=[];
  const gap=demandGaps.find(g=>g.count>0&&g.reason!=='Fare'&&!lines.some(l=>l.stops.includes(g.a)&&l.stops.includes(g.b)));
  if(gap){
    const estimate=estimateRoute([gap.a,gap.b],'bus');
    if(canAfford(estimate.construction)&&estimate.row.boardings>0)options.push({title:'Expand · '+places[gap.a].name+' → '+places[gap.b].name,
      detail:estimate.row.boardings+' estimated boardings · '+estimate.construction.toFixed(1)+' cr build cost',
      action:()=>planMissionStops([gap.a,gap.b])});
  }
  const busy=[...opsRows].sort((a,b)=>b.occupancy-a.occupancy).find(r=>r.occupancy>=90);
  if(busy){
    const l=lines.find(l=>l.id===busy.id),status=upgradeStatus(l,busy);
    options.push({title:'Capacity · '+l.name,detail:busy.occupancy+'% peak load · '+(status.ready?'upgrade ready for preview':'review headway and upgrade access'),
      action:()=>focusService(l.id)});
  }
  const costly=[...opsRows].filter(r=>r.revenue-r.operating-r.maintenance<0&&lines.find(l=>l.id===r.id)?.freq<30)
    .sort((a,b)=>(a.revenue-a.operating-a.maintenance)-(b.revenue-b.operating-b.maintenance))[0];
  if(costly){
    const l=lines.find(l=>l.id===costly.id);
    options.push({title:'Efficiency · '+l.name,detail:(costly.revenue-costly.operating-costly.maintenance).toFixed(2)+' cr / 5m · review fare and frequency',
      action:()=>focusService(l.id)});
  }
  box.replaceChildren();
  if(!options.length){box.textContent='No opportunities currently qualify. Review the demand map or advance time.';return}
  for(const option of options){
    const b=document.createElement('button');b.className='choiceCard';b.textContent=option.title;
    const detail=document.createElement('small');detail.textContent=option.detail;b.appendChild(detail);
    b.onclick=()=>{$('cityPanel').hidden=true;syncPanels();option.action()};box.appendChild(b);
  }
}
document.addEventListener('DOMContentLoaded',()=>{$('comparePlans').onclick=compareCityPlans});
function resetMission(){
  missionStage=0;previewKey='';previewOutput=null;missionChoices=null;missionChoiceId=null;missionResultId=null;
}
function missionLink(){
  return lines.find(l=>l.stops.some((a,i)=>i>0&&((a===20&&l.stops[i-1]===14)||(a===14&&l.stops[i-1]===20))));
}
function estimateRoute(stops,kind){
  const candidate={id:serial,name:'Draft',mode:kind,stops:[...stops],freq:kind==='bus'?10:kind==='train'?15:8};
  const result=simulateTransit({lines:[...lines,candidate],places,od:cityDemand(),mode,routeKm,roadDelay,fareOf,baseFares,minutes,demandMultiplier:difficulties[difficulty].demand});
  const row=result.rows.find(x=>x.id===candidate.id),expense=routeExpenses(candidate);
  const net=row.revenue-expense.operating-expense.maintenance;
  const delta=(result.total?100*result.served/result.total:0)-(lastResult?.total?100*lastResult.served/lastResult.total:0);
  const construction=Math.ceil(length(stops,kind)*mode(kind).cost*difficulties[difficulty].capital*10)/10;
  return {stops:[...stops],row,net,delta,construction};
}
function prepareMissionChoices(){
  const seen=new Set(),options=[];
  for(const gap of demandGaps){
    if(gap.reason==='Fare')continue;
    const key=[gap.a,gap.b].sort((a,b)=>a-b).join(':');
    if(seen.has(key))continue;seen.add(key);
    const estimate=estimateRoute([gap.a,gap.b],'bus');
    if(estimate.row.boardings>0&&canAfford(estimate.construction))options.push(estimate);
    if(seen.size>=6)break;
  }
  if(!options.length){missionChoices=[];return}
  const coverage=[...options].sort((a,b)=>b.delta-a.delta||b.net-a.net)[0];
  const economical=[...options].sort((a,b)=>b.net-a.net||a.construction-b.construction).find(x=>x!==coverage);
  missionChoices=[{...coverage,focus:'Coverage'}];
  if(economical)missionChoices.push({...economical,focus:'Operating net'});
}
function renderChoiceButtons(){
  const box=$('missionChoices');box.hidden=false;
  if(box.dataset.ready==='yes')return;
  box.dataset.ready='yes';box.replaceChildren();
  if(!missionChoices.length){box.textContent='No affordable link currently attracts riders. Review unmet trips in Build.';return}
  missionChoices.forEach((choice,i)=>{
    const b=document.createElement('button');b.className='choiceCard';
    const [a,z]=choice.stops;
    b.textContent=choice.focus+' · '+places[a].name+' → '+places[z].name;
    const detail=document.createElement('small');
    detail.textContent=choice.construction.toFixed(1)+' cr · '+(choice.net>=0?'+':'')+choice.net.toFixed(2)+' cr / 5m · '+(choice.delta>=0?'+':'')+choice.delta.toFixed(1)+' pp';
    b.appendChild(detail);b.onclick=()=>planMissionStops(choice.stops);box.appendChild(b);
  });
}
function planMissionStops(stops){
  const apply=()=>{tool='bus';draft=[...stops];fitStops(draft);showConsolePanel('buildPanel');render()};
  if(draft.length&&draft.join(',')!==stops.join(','))confirmDialog('Replace draft?','Replace the current draft with this link?',apply);
  else apply();
}
function rememberMissionBuild(stops,id){
  if(missionStage===2&&missionChoices.some(c=>c.stops.join(',')===stops.join(',')))missionChoiceId=id;
}
function renderMission(){
  const card=$('missionCard'),choices=$('missionChoices');
  document.body.classList.toggle('focusedPlay',cityState.mode==='career'&&cityState.day===1&&missionStage<4);
  if(cityState.mode!=='career'||cityState.day!==1||missionStage>=4){card.hidden=true;return}
  const link=missionLink(),row=link&&opsRows.find(r=>r.id===link.id);
  if(missionStage===0&&row)missionStage=1;
  const second=opsRows.find(r=>r.id===missionChoiceId);
  if(missionStage===2&&second){missionStage=3;missionResultId=second.id}
  $('briefEyebrow').textContent=missionStage<2?'Planning brief · 01':missionStage===2?'Planning brief · 02':'Brief complete';
  card.hidden=false;choices.hidden=true;$('missionAction').hidden=false;
  $('missionSkip').textContent='Dismiss';
  if(missionStage===0){
    const ready=draft.length===2&&draft[0]===20&&draft[1]===14&&tool==='bus';
    $('missionTitle').textContent=ready?'Review your first link':'Connect Silk Board to Koramangala';
    $('missionText').textContent=ready?'Check the estimated riders and operating net before building.':'A short bus link can serve an unmet trip.';
    $('missionAction').textContent=ready?'Build this link · '+cost().toFixed(1)+' cr':'Plan this link';
  }else if(missionStage===1){
    $('missionTitle').textContent='Connection established';
    const net=row.revenue-row.operating-row.maintenance;
    $('missionText').textContent=passengerStoryText(row)+' Route net '+(net>=0?'+':'')+net.toFixed(2)+' cr per 5m.';
    $('missionAction').textContent='Compare next links';
  }else if(missionStage===2){
    $('missionTitle').textContent='Choose your next link';
    $('missionText').textContent='Compare coverage and operating net. Pick a link to preview on the map.';
    $('missionAction').hidden=true;$('missionSkip').textContent='Finish brief';
    if(missionChoices===null&&!lastResult){choices.hidden=true;return}
    if(missionChoices===null)prepareMissionChoices();
    renderChoiceButtons();
  }else{
    $('missionTitle').textContent='Planning brief complete';
    const net=second?second.revenue-second.operating-second.maintenance:0;
    $('missionText').textContent=passengerStoryText(second)+' Route net '+(net>=0?'+':'')+net.toFixed(2)+' cr / 5m. Review your daily goals next.';
    $('missionAction').textContent='Open daily goals';
  }
}
function passengerStoryText(row){
  const story=row?.stories?.[0];
  if(!story)return (row?.boardings||0)+' boardings on this service.';
  return story.count+' simulated riders travelling '+places[story.from].name+' → '+places[story.to].name+' used this service.';
}
function missionAction(){
  if(missionStage===0){
    if(draft.length===2&&draft[0]===20&&draft[1]===14&&tool==='bus'){$('build').click();return}
    planMissionStops([20,14]);
  }else if(missionStage===1){
    missionStage=2;missionChoices=null;$('missionChoices').dataset.ready='';renderMission();
  }else{missionStage=4;renderMission();showConsolePanel('cityPanel')}
}
let impactFrame=0;
function celebrateRoute(id){
  const path=$('lines').querySelector('[data-line="'+id+'"]');
  if(!path)return;
  path.classList.add('routeCelebration');clearTimeout(celebrationTimer);
  celebrationTimer=setTimeout(()=>path.classList.remove('routeCelebration'),3000);
  const layer=$('impactActivity');layer.replaceChildren();
  if(impactFrame)cancelAnimationFrame(impactFrame);
  if(typeof requestAnimationFrame==='undefined'||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  const length=path.getTotalLength();if(!length)return;
  const dots=Array.from({length:5},()=>{
    const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
    dot.setAttribute('r','3.2');dot.setAttribute('fill','#a3f4ce');dot.setAttribute('stroke','#163c33');
    dot.setAttribute('stroke-width','1');layer.appendChild(dot);return dot;
  });
  let start=null;
  function frame(now){
    if(start===null)start=now;
    const elapsed=now-start;
    dots.forEach((dot,i)=>{
      const t=Math.max(0,Math.min(1,(elapsed-i*100)/2000)),p=path.getPointAtLength(length*t);
      dot.setAttribute('cx',p.x);dot.setAttribute('cy',p.y);dot.setAttribute('opacity',Math.sin(Math.PI*t));
    });
    if(elapsed<2500)impactFrame=requestAnimationFrame(frame);
    else{layer.replaceChildren();impactFrame=0}
  }
  impactFrame=requestAnimationFrame(frame);
}
function queueRoutePreview(){
  clearTimeout(previewTimer);
  const box=$('previewBox');
  if(draft.length<2){box.hidden=true;previewKey='';return}
  box.hidden=false;$('previewStats').textContent='Calculating estimate…';$('previewAdvice').textContent='';
  previewTimer=setTimeout(updateRoutePreview,150);
}
function updateRoutePreview(){
  if(draft.length<2)return;
  const key=JSON.stringify([lines,tool,draft,minutes,cityState.day,difficulty]);
  if(key===previewKey&&previewOutput){
    $('previewStats').textContent=previewOutput.stats;$('previewAdvice').textContent=previewOutput.advice;return;
  }
  previewKey=key;
  const {row:r,net,delta}=estimateRoute(draft,tool);
  const sign=n=>(n>=0?'+':'')+n.toFixed(2);
  $('previewStats').textContent=r.boardings+' boardings · '+sign(net)+' cr / 5m · '+(delta>=0?'+':'')+delta.toFixed(1)+' pp coverage';
  $('previewAdvice').textContent=r.boardings===0?(r.potential>0?'Some trips prefer this link, but capacity or transfers prevented boardings.':
    'No modeled trip chooses this link. Existing routes may be faster or cheaper, or demand at these stops may be low.'):
    net<0?'Expected fares do not cover operating costs. Try a shorter link or a longer headway after building.':
    'Estimated at the current time and default headway. Demand and competing routes can change.';
  previewOutput={stats:$('previewStats').textContent,advice:$('previewAdvice').textContent};
}
