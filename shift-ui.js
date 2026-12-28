// Shift reports and a local, explicit checkpoint slot.
let shiftRecords=[];
function resetShiftStats(){shiftRecords=[]}
function recordShift(sim,rows,net){
  const total=sim.total||1,peak=Math.max(0,...rows.map(r=>r.occupancy));
  const focus=sim.pairs.filter(p=>scenarioFocusAreas().some(a=>a===p.from||a===p.to));
  shiftRecords.push({time:minutes,net,served:sim.served/total,passengers:sim.served,peak,journey:sim.served?sim.weighted/sim.served:0,
    focusServed:focus.reduce((s,p)=>s+p.served,0),focusTotal:focus.reduce((s,p)=>s+p.total,0)});
  if(shiftRecords.length>200)shiftRecords.shift();
  renderShiftReport();
}
function reportMetrics(){
  const n=shiftRecords.length;
  if(!n)return {n:0,served:0,net:0,peak:0,passengers:0,score:0};
  const sum=k=>shiftRecords.reduce((a,r)=>a+r[k],0);
  const served=sum('served')/n,net=sum('net'),peak=sum('peak')/n;
  const score=Math.round(55*served+25*(net>=0?1:Math.max(0,1+net/Math.max(1,n*5)))+20*Math.max(0,1-Math.max(0,peak-75)/50));
  const focusTotal=shiftRecords.reduce((s,r)=>s+(r.focusTotal||0),0);
  const focus=focusTotal?shiftRecords.reduce((s,r)=>s+(r.focusServed||0),0)/focusTotal:0;
  return {n,served,net,peak,passengers:sum('passengers'),score,focus};
}
function trendPath(values,w,h,pad=5){
  if(!values.length)return '';
  const lo=Math.min(0,...values),hi=Math.max(0,...values),range=hi-lo||1;
  return values.map((v,i)=>{
    const x=pad+(w-2*pad)*(values.length===1?0:i/(values.length-1)),y=h-pad-(v-lo)/range*(h-2*pad);
    return (i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1);
  }).join('');
}
function renderShiftReport(){
  const m=reportMetrics(),percent=Math.round(m.served*100),net=(m.net>=0?'+':'')+credits(m.net);
  $('reportScore').textContent=m.n?m.score+' / 100':'—';
  $('reportServed').textContent=m.n?percent+'%':'—';
  $('reportNet').textContent=m.n?net:'—';
  $('reportPeak').textContent=m.n?Math.round(m.peak)+'%':'—';
  $('reportTrips').textContent=m.passengers.toLocaleString();
  $('reportProgress').textContent=m.n?m.n+' service intervals recorded':'Run the simulation to collect results.';
  $('reportGoals').innerHTML=[
    [m.n>0&&percent>=70,'Serve at least 70% of requested trips'],
    [m.n>0&&m.net>=0,'Keep cumulative operating net positive'],
    [m.n>0&&m.peak<=90,'Keep average peak load at or below 90%']
  ].map(([ok,label])=>'<div class="goalRow"><i class="'+(ok?'met':'')+'">'+(ok?'✓':'·')+'</i>'+label+'</div>').join('');
  $('netTrend').setAttribute('d',trendPath(shiftRecords.map(r=>r.net),360,72));
  $('financeTrend').setAttribute('d',trendPath(shiftRecords.map(r=>r.net),360,72));
}
const checkpointKey='citylineCheckpointV1';
function saveCheckpoint(){
  try{
    const data={version:1,difficulty,lines,budget,finance,minutes,speed,serial,vehicleClock,records:shiftRecords,city:cityState,missionStage,missionVersion:2,missionChoiceId,missionResultId};
    localStorage.setItem(checkpointKey,JSON.stringify(data));say('Checkpoint saved on this device.');
  }catch(e){say('Browser storage is unavailable. Checkpoint could not be saved.')}
}
function readCheckpoint(){
  try{
    const d=JSON.parse(localStorage.getItem(checkpointKey)||'null');
    if(!d||d.version!==1||!Object.hasOwn(difficulties,d.difficulty)||!Array.isArray(d.lines)||d.lines.length>80)return null;
    if(!Number.isFinite(d.budget)||!Number.isFinite(d.minutes)||d.minutes<480||d.minutes>1320)return null;
    if(!d.finance||!['revenue','operating','maintenance','capital'].every(k=>Number.isFinite(d.finance[k])&&d.finance[k]>=0))return null;
    const ids=new Set();
    for(const l of d.lines){
      if(!Number.isInteger(l.id)||l.id<1||ids.has(l.id)||!modes.some(m=>m.id===l.mode)||!Array.isArray(l.stops)||l.stops.length<2||l.stops.length>100)return null;
      if(!l.stops.every(i=>Number.isInteger(i)&&i>=0&&i<places.length)||!Number.isFinite(l.freq)||l.freq<3||l.freq>30)return null;
      if(l.fare!==undefined&&(!Number.isFinite(l.fare)||l.fare<.003||l.fare>.060))return null;
      if(l.capacityLevel!==undefined&&(!Number.isInteger(l.capacityLevel)||l.capacityLevel<0||l.capacityLevel>2))return null;
      ids.add(l.id);l.name=String(l.name||'Service '+l.id).replace(/[<>&"']/g,'').slice(0,60);
    }
    d.records=Array.isArray(d.records)?d.records.slice(-200).filter(r=>['time','net','served','passengers','peak','journey'].every(k=>Number.isFinite(r[k]))):[];
    return d;
  }catch(e){return null}
}
function loadCheckpoint(){
  const d=readCheckpoint();if(!d){say('No valid checkpoint is available on this device.');return}
  confirmDialog('Load checkpoint?','Replace the current shift with the saved checkpoint?',()=>{
    running=false;stopTimer();setDifficulty(d.difficulty);
    restoreCity(d.city);missionStage=Number.isInteger(d.missionStage)?Math.max(0,Math.min(4,d.missionVersion===2?d.missionStage:d.missionStage>=2?4:d.missionStage)):0;
    missionChoiceId=d.missionChoiceId??null;missionResultId=d.missionResultId??null;missionChoices=null;$('missionChoices').dataset.ready='';lines=d.lines;budget=d.budget;finance=d.finance;minutes=d.minutes;
    speed=[1,2,4,8,16].includes(d.speed)?d.speed:1;serial=Math.max(0,...lines.map(l=>l.id))+1;
    selected=lines[0]?.id??null;draft=[];history=[];shiftRecords=d.records;lastResult=null;
    resetVehicleClock();vehicleClock=Number.isFinite(d.vehicleClock)?d.vehicleClock:0;
    $('speed').textContent=speed+'×';showDifficulty();render();measure(false);renderShiftReport();renderCity();showConsolePanel('briefPanel');
    say('Checkpoint restored. Press Play to resume.');
  });
}
document.addEventListener('DOMContentLoaded',()=>{
  $('saveShift').onclick=saveCheckpoint;$('loadShift').onclick=loadCheckpoint;
});
