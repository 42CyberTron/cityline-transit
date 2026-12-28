// Vehicles follow each mapped segment, dwell at stops and turn back at termini.
let vehicleClock=0,vehicleStates=[],lastVehicleFrame=0,vehicleFrame=0;
let vehicleSignature='',vehicleAnchor=[0,0],vehicleShift=[0,0];
function resetVehicleClock(){vehicleClock=0;lastVehicleFrame=0;vehicleSignature=''}
function easeTravel(t){
  const ramp=.08;
  if(t<ramp)return t*t/(2*ramp*(1-ramp));
  if(t>1-ramp)return 1-(1-t)*(1-t)/(2*ramp*(1-ramp));
  return (t-ramp/2)/(1-ramp);
}
function vehicleGlyph(l){
  const c=mode(l.mode).color,rail=l.mode==='metro'||l.mode==='train';
  const glyph=rail
    ?'<rect x="-14" y="-5" width="28" height="10" rx="3" fill="'+c+'" stroke="#102129" stroke-width="1.5"/><path d="M-9 -3V3 M-3 -3V3 M3 -3V3 M9 -3V3" stroke="#173039" stroke-width="2"/>'
    :'<rect x="-9" y="-4.5" width="18" height="9" rx="2.5" fill="'+c+'" stroke="#102129" stroke-width="1.5"/><path d="M-5 -2.5V2.5 M0 -2.5V2.5 M5 -2.5V2.5" stroke="#173039" stroke-width="1.8"/>';
  return l.capacityLevel?'<g transform="scale('+(1+.2*l.capacityLevel)+' 1)">'+glyph+'</g>':glyph;
}
function renderVehicles(){
  const paths=$('vehiclePaths'),layer=$('vehicles'),ns='http://www.w3.org/2000/svg';
  const anchor=mapView.point(12.975,77.615);
  const signature=mapView.view.zoom.toFixed(5)+'|'+selected+'|'+Math.floor(minutes/30)+'|'+lines.map(l=>[l.id,l.mode,l.freq,l.capacityLevel||0,l.stops.join(',')].join(':')).join(';');
  if(signature===vehicleSignature){
    vehicleShift=[anchor[0]-vehicleAnchor[0],anchor[1]-vehicleAnchor[1]];
    paintVehicles();return;
  }
  vehicleSignature=signature;vehicleAnchor=anchor;vehicleShift=[0,0];
  paths.replaceChildren();layer.replaceChildren();vehicleStates=[];
  for(const l of lines){
    let forward=[];
    for(let i=1;i<l.stops.length;i++){
      const a=l.stops[i-1],b=l.stops[i];if(a===b)continue;
      const path=document.createElementNS(ns,'path');
      path.setAttribute('d',routeAlignment([a,b],l.mode).d);paths.appendChild(path);
      const factor=l.mode==='bus'?.55:l.mode==='brt'?.25:0;
      const travel=Math.max(.2,routeKm(a,b,l.mode)/mode(l.mode).speed*60*(1+factor*roadDelay(a,b)));
      const length=path.getTotalLength(),steps=Math.max(2,Math.min(140,Math.ceil(length/8))),samples=[];
      for(let j=0;j<=steps;j++){const p=path.getPointAtLength(length*j/steps);samples.push([p.x,p.y])}
      forward.push({samples,travel,reverse:false});
    }
    if(!forward.length)continue;
    const legs=[...forward,...[...forward].reverse().map(p=>({...p,reverse:true}))];
    const dwell=l.mode==='metro'||l.mode==='train'?.65:.35;
    const cycle=legs.reduce((s,p)=>s+p.travel+dwell,0);
    const count=Math.max(1,Math.min(mapView.view.zoom<12.5&&selected!==l.id?2:6,Math.ceil(cycle/l.freq)));
    for(let i=0;i<count;i++){
      const el=document.createElementNS(ns,'g');el.setAttribute('pointer-events','none');
      const glyphScale=mapView.view.zoom<12.7?(selected===l.id?.9:.72):1;
      el.innerHTML='<g transform="scale('+glyphScale+')">'+vehicleGlyph(l)+'</g>';layer.appendChild(el);
      vehicleStates.push({el,legs,dwell,cycle,offset:cycle*(i/count)+l.id*1.73});
    }
  }
  paintVehicles();
}
function paintVehicles(){
  for(const v of vehicleStates){
    let t=(vehicleClock+v.offset)%v.cycle,leg=v.legs[v.legs.length-1],fraction=1;
    for(const p of v.legs){
      leg=p;
      if(t<=p.travel){fraction=easeTravel(Math.max(0,t/p.travel));break}
      if(t<=p.travel+v.dwell){fraction=1;break}
      t-=p.travel+v.dwell;
    }
    const f=leg.reverse?1-fraction:fraction,pts=leg.samples;
    const pos=Math.max(0,Math.min(pts.length-1,f*(pts.length-1))),i=Math.min(pts.length-2,Math.floor(pos)),part=pos-i;
    const a=pts[i],b=pts[i+1],px=a[0]+(b[0]-a[0])*part,py=a[1]+(b[1]-a[1])*part;
    let dx=b[0]-a[0],dy=b[1]-a[1];if(leg.reverse){dx=-dx;dy=-dy}
    const angle=Math.atan2(dy,dx),x=px+vehicleShift[0]-Math.sin(angle)*2.5,y=py+vehicleShift[1]+Math.cos(angle)*2.5;
    if(x < -25||y < -25||x>mapView.width+25||y>mapView.height+25){v.el.setAttribute('visibility','hidden');continue}
    v.el.removeAttribute('visibility');
    v.el.setAttribute('transform','translate('+x.toFixed(1)+' '+y.toFixed(1)+') rotate('+(angle*180/Math.PI).toFixed(1)+')');
  }
}
function startVehicleAnimation(){
  if(typeof requestAnimationFrame==='undefined'||vehicleFrame)return;
  function frame(now){
    if(lastVehicleFrame&&running){
      const dt=Math.min(.1,Math.max(0,(now-lastVehicleFrame)/1000));
      vehicleClock+=dt*(guidedPace?1.25:2.5)*speed;paintVehicles();
    }
    lastVehicleFrame=now;vehicleFrame=requestAnimationFrame(frame);
  }
  vehicleFrame=requestAnimationFrame(frame);
}
