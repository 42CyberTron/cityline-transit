// Difficulty is fixed for a shift. Changing it starts a new shift.
const difficulties={
  beginner:{label:'Beginner',cost:.80,capital:.85,demand:1.15,budget:600,description:'Lower costs, stronger demand and more starting funds.'},
  intermediate:{label:'Intermediate',cost:.91,capital:.95,demand:1.05,budget:520,description:'Moderate costs and a smaller financial cushion.'},
  pro:{label:'Pro',cost:1,capital:1,demand:1,budget:480,description:'Full costs and tighter margins.'}
};
let difficulty='beginner';
try{const saved=localStorage.getItem('citylineDifficulty');if(saved in difficulties)difficulty=saved}catch(e){}
try{const requested=new URLSearchParams(location.search).get('difficulty');if(Object.hasOwn(difficulties,requested))setDifficulty(requested)}catch(e){}
function setDifficulty(id){
  if(!difficulties[id])return;
  difficulty=id;
  try{localStorage.setItem('citylineDifficulty',id)}catch(e){}
}
function showDifficulty(){
  document.querySelectorAll('[data-difficulty]').forEach(e=>e.value=difficulty);
  document.querySelectorAll('[data-difficulty-description]').forEach(e=>e.textContent=difficulties[difficulty].description);
}
document.addEventListener('DOMContentLoaded',()=>{
  showDifficulty();
  document.querySelectorAll('[data-difficulty-start]').forEach(e=>e.onchange=()=>{
    setDifficulty(e.value);showDifficulty();
  });
});
