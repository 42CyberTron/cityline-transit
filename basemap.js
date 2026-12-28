/* Geographic viewport for the local Bengaluru OpenStreetMap extract. */
const CityMap = (() => {
  const size=256*Math.pow(2,14);
  function project(lat,lon){
    const phi=Math.max(-85,Math.min(85,lat))*Math.PI/180;
    return [(lon+180)/360*size,(1-Math.asinh(Math.tan(phi))/Math.PI)/2*size];
  }
  const origin=project(12.975,77.615);
  function local(lat,lon){const p=project(lat,lon);return [p[0]-origin[0],p[1]-origin[1]]}
  function inverse(x,y){return [Math.atan(Math.sinh(Math.PI*(1-2*y/size)))*180/Math.PI,x/size*360-180]}
  function create(layer,width,height,lat,lon,zoom){
    const view={lat,lon,zoom};
    const g=document.createElementNS('http://www.w3.org/2000/svg','g');
    g.setAttribute('pointer-events','none');
    const road=(key,colour,width,scale)=>'<path d="'+(BLRMapData[key]||'')+'" fill="none" stroke="'+colour+'" stroke-width="'+width/scale+'" stroke-linecap="round" stroke-linejoin="round"/>';
    function localPoint(x,y){const c=local(view.lat,view.lon),s=Math.pow(2,view.zoom-14);return [width/2+(x-c[0])*s,height/2+(y-c[1])*s]}
    function point(lat,lon){return localPoint(...local(lat,lon))}
    const tl=local(13.24,77.44),br=local(12.82,77.80);
    let minZoom=14+Math.log2(Math.max(width/(br[0]-tl[0]),height/(br[1]-tl[1])));
    function constrain(){
      view.zoom=Math.max(minZoom,Math.min(16,view.zoom));
      const s=Math.pow(2,view.zoom-14),c=local(view.lat,view.lon);
      const x=Math.max(tl[0]+width/2/s,Math.min(br[0]-width/2/s,c[0]));
      const y=Math.max(tl[1]+height/2/s,Math.min(br[1]-height/2/s,c[1]));
      [view.lat,view.lon]=inverse(x+origin[0],y+origin[1]);
    }
    let paintedZoom=null;
    function transform(){
      constrain();
      const c=local(view.lat,view.lon),s=Math.pow(2,view.zoom-14);
      return 'translate('+width/2+' '+height/2+') scale('+s+') translate('+(-c[0])+' '+(-c[1])+')';
    }
    function draw(){
      constrain();
      const c=local(view.lat,view.lon),s=Math.pow(2,view.zoom-14);
      g.setAttribute('transform',transform());
      if(paintedZoom===view.zoom)return;
      paintedZoom=view.zoom;
      const factor=Math.max(.7,Math.min(1.8,Math.pow(1.25,view.zoom-12)));
      g.innerHTML='<path d="'+(BLRMapData.water||'')+'" fill="#a6c9cf" stroke="#83aab3" stroke-width="'+.6/s+'"/>'+
        road('secondary','#c6c5ad',2.7*factor,s)+road('secondary','#fff8e8',1.5*factor,s)+
        road('primary','#c5b89a',4*factor,s)+road('primary','#f9e6b2',2.5*factor,s)+
        road('trunk','#bda47d',5.5*factor,s)+road('trunk','#f2c783',3.3*factor,s)+
        '<path d="'+(BLRMapData.rail||'')+'" fill="none" stroke="#7d8484" stroke-width="'+1.1*factor/s+'" stroke-dasharray="'+(3*factor/s)+' '+(3*factor/s)+'"/>';
      if(!g.parentNode)layer.appendChild(g);
    }
    function pan(dx,dy){
      const c=project(view.lat,view.lon),s=Math.pow(2,view.zoom-14);
      const p=inverse(c[0]-dx/s,c[1]-dy/s);
      view.lat=Math.max(12.82,Math.min(13.24,p[0]));view.lon=Math.max(77.44,Math.min(77.80,p[1]));draw();
    }
    function setZoom(z){view.zoom=z;draw()}
    function setView(lat,lon,zoom){view.lat=lat;view.lon=lon;view.zoom=zoom;draw()}
    function resize(w,h){
      if(w<1||h<1)return;
      width=w;height=h;
      minZoom=14+Math.log2(Math.max(width/(br[0]-tl[0]),height/(br[1]-tl[1])));
      paintedZoom=null;draw();
    }
    function reset(){view.lat=lat;view.lon=lon;view.zoom=zoom;draw()}
    draw();return {view,point,localPoint,draw,pan,setZoom,setView,transform,reset,resize,
      get width(){return width},get height(){return height},get minZoom(){return minZoom}};
  }
  return {create};
})();
