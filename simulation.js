// Directional, capacity-constrained assignment. All times are simulated minutes.
class TransitHeap {
  constructor(){this.a=[]}
  push(item){
    const a=this.a;let i=a.length;a.push(item);
    while(i>0){const p=(i-1)>>1;if(a[p].cost<=item.cost)break;a[i]=a[p];i=p}a[i]=item;
  }
  pop(){
    const a=this.a,top=a[0],last=a.pop();if(!a.length)return top;
    let i=0;
    while(true){let c=i*2+1;if(c>=a.length)break;if(c+1<a.length&&a[c+1].cost<a[c].cost)c++;
      if(a[c].cost>=last.cost)break;a[i]=a[c];i=c}a[i]=last;return top;
  }
  get size(){return this.a.length}
}
function simulateTransit(ctx){
  const {lines,places,od,mode,routeKm,roadDelay,fareOf,baseFares,minutes,demandMultiplier}=ctx;
  const graph=places.map(()=>[]),lineById=new Map(lines.map(l=>[l.id,l]));
  const rows=lines.map(l=>({id:l.id,name:l.name,boardings:0,revenue:0,potential:0,stories:[]})),byId=new Map(rows.map(r=>[r.id,r]));
  const storyCounts=new Map(lines.map(l=>[l.id,new Map()]));
  for(const l of lines){
    const m=mode(l.mode),factorService=serviceFactor(l),cap=Math.max(1,Math.floor(m.cap*5/l.freq*factorService*capacityMultiplier(l)));
    for(let i=1;i<l.stops.length;i++){
      const a=l.stops[i-1],b=l.stops[i];if(a===b)continue;
      const factor=l.mode==='bus'?.55:l.mode==='brt'?.25:0;
      const w=routeKm(a,b,l.mode)/m.speed*60*(1+factor*roadDelay(a,b))/factorService;
      const common={line:l.id,cap,w,wait:l.freq/2/factorService,fare:fareOf(l)};
      graph[a].push({...common,from:a,to:b,key:l.id+':'+i+':0'});
      graph[b].push({...common,from:b,to:a,key:l.id+':'+i+':1'});
    }
  }
  const used=new Map(),flows=places.map(()=>0);
  function path(a,b,capacity){
    const start=a+'|0',heap=new TransitHeap(),costs=new Map([[start,0]]),previous=new Map();
    heap.push({key:start,node:a,line:0,cost:0,time:0});
    while(heap.size){
      const cur=heap.pop();if(cur.cost!==costs.get(cur.key))continue;
      if(cur.node===b){
        const edges=[];let k=cur.key;
        while(k!==start){const p=previous.get(k);edges.push(p.edge);k=p.key}
        return {edges:edges.reverse(),time:cur.time};
      }
      for(const e of graph[cur.node]){
        if(capacity&&e.cap-(used.get(e.key)||0)<1)continue;
        const boarding=cur.line!==e.line,extra=boarding?e.wait+(cur.line?7:0):0;
        const time=cur.time+e.w+extra,cost=cur.cost+e.w+extra+(boarding?e.fare*90:0);
        const key=e.to+'|'+e.line;
        if(cost>=(costs.get(key)??Infinity))continue;
        costs.set(key,cost);previous.set(key,{key:cur.key,edge:e});
        heap.push({key,node:e.to,line:e.line,cost,time});
      }
    }
    return null;
  }
  const peak=minutes>=480&&minutes<600?1.25:minutes>=1020&&minutes<1200?1.15:.8;
  let total=0,served=0,weighted=0,fareSuppressed=0;
  const trips=od.map(([a,b,v])=>{
    const base=Math.round(v*peak*demandMultiplier),first=path(a,b,false);
    if(!first){total+=base;return {a,b,left:base,requested:base,suppressed:0,connected:false}}
    let previous=0,price=0,reference=0;
    for(const e of first.edges)if(e.line!==previous){
      price+=e.fare;reference+=baseFares[lineById.get(e.line).mode];previous=e.line;
    }
    // Potential trips are independent of fares. Discouraged riders remain in the coverage denominator.
    const demand=Math.min(base,Math.round(base*Math.max(.15,Math.pow(reference/Math.max(.001,price),1.05))));
    const suppressed=base-demand;fareSuppressed+=suppressed;
    for(const id of new Set(first.edges.map(e=>e.line)))byId.get(id).potential+=demand;
    total+=base;return {a,b,left:demand,requested:base,suppressed,connected:true};
  });
  // Round-robin batches prevent early OD pairs from monopolising shared links.
  const rounds=6,n=trips.length,offset=n?Math.floor(minutes/5)%n:0;
  for(let round=0;round<rounds;round++){
    for(let j=0;j<n;j++){
      const t=trips[(offset+round*7+j)%n];
      if(!t.connected)continue;
      let quota=Math.ceil(t.left/(rounds-round)),attempts=0;
      while(quota>0&&attempts++<12){
        const p=path(t.a,t.b,true);if(!p||!p.edges.length)break;
        const available=Math.min(...p.edges.map(e=>e.cap-(used.get(e.key)||0)));
        const take=Math.floor(Math.min(quota,available));if(take<1)break;
        let last=0;
        for(const e of p.edges){
          used.set(e.key,(used.get(e.key)||0)+take);
          if(e.line!==last){
            const r=byId.get(e.line);r.boardings+=take;r.revenue+=take*e.fare;
            const counts=storyCounts.get(e.line),pair=t.a+':'+t.b;
            counts.set(pair,(counts.get(pair)||0)+take);
            if(last)flows[e.from]+=take;
            last=e.line;
          }
        }
        flows[t.a]+=take;flows[t.b]+=take;served+=take;weighted+=take*p.time;
        t.left-=take;quota-=take;
      }
    }
  }
  const gaps=trips.filter(t=>t.left>0||t.suppressed>0).map(t=>({a:t.a,b:t.b,count:t.left+t.suppressed,
    reason:t.left>0?(t.connected?'Capacity':'No connection'):'Fare'})).sort((a,b)=>b.count-a.count);
  for(const r of rows){
    r.stories=[...storyCounts.get(r.id)].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([pair,count])=>{
      const [from,to]=pair.split(':').map(Number);return {from,to,count};
    });
  }
  const pairs=trips.map(t=>({from:t.a,to:t.b,total:t.requested,served:t.requested-t.suppressed-t.left}));
  return {rows,total,served,weighted,used,flows,gaps,pairs,fareSuppressed};
}
