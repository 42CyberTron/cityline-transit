// Debounced local search for the route planner.
document.addEventListener('DOMContentLoaded',()=>{
  const input=$('stopQuery'),results=$('stopResults');
  let timer=null,active=-1,matches=[];
  function clear(){
    clearTimeout(timer);active=-1;matches=[];results.replaceChildren();
  }
  function choose(id){
    addStop(id);input.value='';clear();input.focus();
  }
  function paintActive(){
    [...results.querySelectorAll('button')].forEach((b,i)=>b.classList.toggle('active',i===active));
  }
  function search(){
    const q=input.value.trim().toLocaleLowerCase();
    clear();if(!q)return;
    matches=places.filter(p=>p.name.toLocaleLowerCase().includes(q));
    if(!matches.length){results.textContent='No matching stops. Try another area.';return}
    const shown=matches.slice(0,8);
    for(const p of shown){
      const b=document.createElement('button');b.type='button';b.className='stopResult';
      b.textContent=p.name;b.onclick=()=>choose(p.id);results.appendChild(b);
    }
    if(matches.length>shown.length){
      const more=document.createElement('small');more.textContent='Refine your search for more results.';results.appendChild(more);
    }
    matches=shown;
  }
  input.addEventListener('input',()=>{clear();timer=setTimeout(search,180)});
  input.addEventListener('keydown',e=>{
    if(e.key==='Escape'){clear();input.value='';e.stopPropagation();return}
    if(!matches.length)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();active=active<0?(e.key==='ArrowDown'?0:matches.length-1):(active+(e.key==='ArrowDown'?1:-1)+matches.length)%matches.length;paintActive();
    }else if(e.key==='Enter'&&active>=0){e.preventDefault();choose(matches[active].id)}
  });
});
