// All amounts are game credits. Rates are per five simulated minutes.
const baseFares={bus:.012,brt:.018,metro:.030,train:.022};
const serviceCostIndex=1.45;
let finance={revenue:0,operating:0,maintenance:0,capital:0};
function resetFinance(){finance={revenue:0,operating:0,maintenance:0,capital:0}}
function fareOf(l){return l.fare??baseFares[l.mode]}
function routeExpenses(l){
  const km=length(l.stops,l.mode),rate=mode(l.mode).op*serviceCostIndex*difficulties[difficulty].cost;
  const extra=Math.max(0,(Number(l.capacityLevel)||0))*.18;
  return {operating:km*rate*5/l.freq*(1+extra),maintenance:km*rate*.08*(1+extra)};
}
function commitFinance(t){
  finance.revenue+=t.revenue;
  finance.operating+=t.operating;
  finance.maintenance+=t.maintenance;
  budget+=t.revenue-t.operating-t.maintenance;
}
const credits=n=>n.toFixed(3)+' cr';
function renderFinance(rows){
  const totals=rows.reduce((a,r)=>({
    revenue:a.revenue+r.revenue,operating:a.operating+r.operating,maintenance:a.maintenance+r.maintenance
  }),{revenue:0,operating:0,maintenance:0});
  const net=totals.revenue-totals.operating-totals.maintenance;
  $('financeRevenue').textContent=credits(totals.revenue);
  $('financeCost').textContent=credits(totals.operating+totals.maintenance);
  $('financeNet').textContent=(net>=0?'+':'')+credits(net);
  $('financeNet').className=net>=0?'positive':'negative';
  $('shiftNet').textContent=credits(finance.revenue-finance.operating-finance.maintenance);
  $('capitalSpent').textContent=credits(finance.capital);
  $('financeRows').innerHTML=rows.map(r=>{
    const n=r.revenue-r.operating-r.maintenance;
    return '<tr><td><button class="financeLink" data-fin-line="'+r.id+'">'+r.name+'</button></td><td>'+r.boardings+
      '</td><td>'+r.revenue.toFixed(3)+'</td><td>'+r.operating.toFixed(3)+'</td><td>'+r.maintenance.toFixed(3)+
      '</td><td class="'+(n>=0?'positive':'negative')+'">'+(n>=0?'+':'')+n.toFixed(3)+'</td></tr>';
  }).join('')||'<tr><td colspan="6">No services.</td></tr>';
  $('financeRows').querySelectorAll('[data-fin-line]').forEach(b=>b.onclick=()=>selectLine(+b.dataset.finLine));
}
