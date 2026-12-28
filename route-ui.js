// Align routes to the local OSM network. Unmapped links are proposed curves.
function routeKind(mode){return mode==='metro'?'metro':mode==='train'?'train':'road'}
function routeEntry(a,b,mode){
  const key=Math.min(a,b)+'-'+Math.max(a,b);
  return RouteGeometry[routeKind(mode)]?.[key]||null;
}
function routeKm(a,b,mode){
  if(a===b)return 0;
  return routeEntry(a,b,mode)?.[0]??distance(a,b)*1.16;
}
function routeAlignment(stops,mode){
  let d='',proposed='';
  const xy=p=>p[0].toFixed(1)+' '+p[1].toFixed(1);
  function curve(a,b,bend=1){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
    const offset=Math.min(55,len*.16)*bend;
    return 'Q'+xy([(a[0]+b[0])/2-dy/len*offset,(a[1]+b[1])/2+dx/len*offset])+' '+xy(b);
  }
  function link(a,b){
    if(Math.hypot(a[0]-b[0],a[1]-b[1])<1)return 'L'+xy(b);
    const c=curve(a,b,.35);
    proposed+='M'+xy(a)+c;
    return c;
  }
  for(let i=1;i<stops.length;i++){
    const a=stops[i-1],b=stops[i];if(a===b)continue;
    const start=[places[a].x,places[a].y],end=[places[b].x,places[b].y];
    const entry=routeEntry(a,b,mode);
    d+='M'+xy(start);
    if(!entry||entry[1].length<2){
      const c=curve(start,end,a<b?1:-1);d+=c;proposed+='M'+xy(start)+c;continue;
    }
    let pts=entry[1].map(p=>mapView.localPoint(p[0],p[1]));
    if(a>b)pts.reverse();
    d+=link(start,pts[0]);
    for(let j=1;j<pts.length;j++)d+='L'+xy(pts[j]);
    d+=link(pts[pts.length-1],end);
  }
  return {d,proposed};
}
