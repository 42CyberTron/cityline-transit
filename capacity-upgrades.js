 // Capacity upgrades preserve a service's identity and stops.
const upgradeLoadThreshold=90,minimumHeadway=3,maximumFare=.060;
function capacityMultiplier(line){return 1+Math.max(0,Math.min(2,Number(line.capacityLevel)||0))*.5}
function upgradeTarget(line){
  if(line.mode==='bus')return {mode:'brt',level:0,label:'Convert to BRT'};
  if(line.mode==='brt')return {mode:'metro',level:0,label:'Convert to metro'};
  const level=Number(line.capacityLevel)||0;
  return level<2?{mode:line.mode,level:level+1,label:line.mode==='metro'?'Lengthen trains':'Lengthen local trains'}:null;
}
function upgradeStatus(line,row){
  const target=upgradeTarget(line);
  if(!target)return {ready:false,reason:'Maximum capacity upgrade reached.'};
  if(!row)return {ready:false,reason:'Waiting for a service estimate.',target};
  if(row.occupancy<upgradeLoadThreshold)return {ready:false,reason:'Peak load must reach '+upgradeLoadThreshold+'%.',target};
  if(line.freq>minimumHeadway)return {ready:false,reason:'Reduce headway to '+minimumHeadway+' min to test maximum service.',target};
  if(!canBuildMode(target.mode))return {ready:false,reason:'Requires '+mode(target.mode).name+' build access.',target};
  const candidate={...line,mode:target.mode,capacityLevel:target.level,fare:fareOf(line)};
  const oldCost=length(line.stops,line.mode)*mode(line.mode).cost*difficulties[difficulty].capital;
  const newCost=length(candidate.stops,candidate.mode)*mode(candidate.mode).cost*difficulties[difficulty].capital;
  const cost=Math.ceil(Math.max(1,target.mode===line.mode?newCost*.35:newCost-oldCost*.35)*10)/10;
  return {ready:true,target,candidate,cost,reason:fareOf(line)>=maximumFare-.0001?
    'Fare is at the maximum. Additional capacity is available.':
    'Capacity is strained at minimum headway. Fare can remain unchanged.'};
}
function renderUpgrade(line,row){
  const box=$('upgradeBox'),button=$('upgradePreview');
  if(!line||!row){box.hidden=true;return}
  box.hidden=false;
  const status=upgradeStatus(line,row);
  $('upgradeTitle').textContent=status.target?status.target.label:'Capacity limit';
  $('upgradeReason').textContent=status.reason+' Peak '+row.occupancy+'% · headway '+line.freq+' min · fare '+credits(fareOf(line))+' / '+credits(maximumFare)+'.';
  button.hidden=!status.target;button.disabled=!status.ready||!canAfford(status.cost);
  button.textContent=status.ready?'Preview upgrade · '+status.cost.toFixed(1)+' cr':'Upgrade unavailable';
}
function previewUpgrade(){
  const line=lines.find(l=>l.id===selected),row=opsRows.find(r=>r.id===selected);
  if(!line)return;
  const status=upgradeStatus(line,row);if(!status.ready||!canAfford(status.cost))return;
  running=false;stopTimer();updatePlayback();
  const candidate=status.candidate;
  const result=simulateTransit({lines:lines.map(l=>l.id===line.id?candidate:l),places,od:cityDemand(),mode,routeKm,roadDelay,fareOf,baseFares,minutes,demandMultiplier:difficulties[difficulty].demand});
  const projected=result.rows.find(r=>r.id===line.id),expense=routeExpenses(candidate);
  const net=projected.revenue-expense.operating-expense.maintenance;
  const before=opsRows.reduce((sum,r)=>sum+r.revenue-r.operating-r.maintenance,0);
  const after=result.rows.reduce((sum,r)=>{
    const e=routeExpenses(r.id===line.id?candidate:lines.find(l=>l.id===r.id));
    return sum+r.revenue-e.operating-e.maintenance;
  },0);
  const netChange=after-before,payback=netChange>0?'Estimated payback '+Math.ceil(status.cost/netChange*5)+' simulated min.':'No operating payback at current demand.';
  const delta=(result.total?100*result.served/result.total:0)-(lastResult?.total?100*lastResult.served/lastResult.total:0);
  const body='Cost '+status.cost.toFixed(1)+' cr. Estimated '+projected.boardings+' boardings and '+
    (net>=0?'+':'')+net.toFixed(2)+' cr / 5m on this route. Network coverage '+(delta>=0?'+':'')+delta.toFixed(1)+
    ' percentage points. Network net '+(netChange>=0?'+':'')+netChange.toFixed(2)+' cr / 5m. '+payback+
    ' Stops and fare are retained. Alignment and operating costs may change.';
  confirmDialog(status.target.label+'?',body,()=>{
    const current=lines.find(l=>l.id===line.id),currentRow=opsRows.find(r=>r.id===line.id);
    if(!current)return;
    const fresh=upgradeStatus(current,currentRow);
    if(!fresh.ready||!canAfford(fresh.cost)){say('Upgrade is no longer available.');return}
    snapshot();budget-=fresh.cost;finance.capital+=fresh.cost;
    current.mode=fresh.candidate.mode;current.capacityLevel=fresh.candidate.capacityLevel;current.fare=fresh.candidate.fare;
    render();measure(false);celebrateRoute(current.id);openInspector();say('Capacity upgraded for '+fresh.cost.toFixed(1)+' cr.');
  });
}
