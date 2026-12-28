(() => {
  const root=document.documentElement;
  let theme='dark';
  try {theme=localStorage.getItem('citylineTheme')||'dark'} catch(e){}
  function apply(){
    root.dataset.theme=theme;
    document.querySelectorAll('[data-theme-toggle]').forEach(b=>{
      b.textContent=theme==='dark'?'Light mode':'Dark mode';
      b.setAttribute('aria-pressed',String(theme==='dark'));
    });
  }
  apply();
  document.addEventListener('DOMContentLoaded',()=>{
    apply();
    document.querySelectorAll('[data-theme-toggle]').forEach(b=>b.onclick=()=>{
      theme=theme==='dark'?'light':'dark';apply();
      try {localStorage.setItem('citylineTheme',theme)} catch(e){}
    });
  });
})();
