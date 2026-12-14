/* Trips tab. Trip content (itinerary, bookings, routes) is NOT in this repo: it lives in the
   shared cf_state row under the key cf-trips-hub and syncs like every other tab, signed-in only.
   Shape: {v:1,trips:[{id,name,tag,start,end,facts:[[k,v]],days:[{d,dow,title,sub,slots:[{t,h,n,s}]}],
   bookings:[{g:'booked'|'tobook'|'todo',id,ic,h,n,url,cta,due}],routes:[{id,ic,h,when,time,steps,notes}]}]} */
const TRIPS_KEY='trips-hub';
const TR_TABS=[['overview','Overview'],['agenda','Agenda'],['bookings','Bookings'],['routes','Routes']];
let trTab='overview',trId=null;
function trData(){const d=DB.get(TRIPS_KEY,null);return d&&Array.isArray(d.trips)?d:{v:1,trips:[]};}
function trCur(){const d=trData();return d.trips.find(t=>t.id===trId)||d.trips[0]||null;}
function trSafeUrl(u){return /^https:\/\//.test(u||'')?u:'';}
function trDaysTo(t){return Math.ceil((new Date(t.start)-new Date())/864e5);}
function trStatus(t){const n=new Date();if(n<new Date(t.start))return{n:trDaysTo(t),u:trDaysTo(t)===1?'day to go':'days to go'};if(n<new Date(t.end))return{n:'Now',u:'on the trip'};return{n:'Done',u:'back home'};}
function trYear(t){return new Date(t.start).getFullYear();}
function trDayKey(t,d){return trYear(t)+'-12-'+String(d.d).padStart(2,'0');}
function trToday(){const p=new Date(Date.now()+8*36e5);return p.toISOString().slice(0,10);}
function trSave(d){DB.set(TRIPS_KEY,d);trRender();}
function trSetG(tid,bid,g){const d=trData(),t=d.trips.find(x=>x.id===tid),b=t&&t.bookings.find(x=>x.id===bid);if(!b)return;if(g==='booked')b.from=b.g;b.g=g;trSave(d);}
function trGo(tab){trTab=tab;trRender();}
function trPick(id){trId=id;trRender();}
function trLink(b){const u=trSafeUrl(b.url);return u?`<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener">${esc(b.cta||'Open')} ↗</a>`:'';}
function trBookingRow(t,b){
  const act=b.g==='tobook'?`<button class="btn sm primary" onclick="trSetG('${esc(t.id)}','${esc(b.id)}','booked')">Mark booked</button>`
   :b.g==='todo'?`<button class="btn sm" onclick="trSetG('${esc(t.id)}','${esc(b.id)}','booked')">Done</button>`
   :`<button class="btn sm ghost" onclick="trSetG('${esc(t.id)}','${esc(b.id)}','${b.from||'tobook'}')" aria-label="Undo ${esc(b.h)}">Undo</button>`;
  const pill=b.g==='booked'?'<span class="pill free">✓ Booked</span>':b.g==='tobook'?'<span class="pill paid">To book</span>':'<span class="pill">To do</span>';
  return `<div class="tr-row ${b.g}"><div class="tr-ic" aria-hidden="true">${esc(b.ic||'•')}</div><div class="tr-main"><b>${esc(b.h)}</b><div class="tr-note">${esc(b.n||'')}</div>${b.due&&b.g!=='booked'?`<div class="tr-due">${esc(b.due)}</div>`:''}</div><div class="tr-act">${pill}<div class="row">${trLink(b)}${act}</div></div></div>`;
}
function trOverview(t){
  const s=trStatus(t),bk=t.bookings,done=bk.filter(b=>b.g==='booked').length,open=bk.filter(b=>b.g==='tobook'),todo=bk.filter(b=>b.g==='todo');
  const d0=trToday(),today=t.days.find(d=>trDayKey(t,d)===d0);
  return `<div class="tr-hero card"><div class="tr-count"><span class="serif tr-num">${esc(s.n)}</span><span class="tr-unit">${esc(s.u)}</span></div>
   <div class="tr-facts">${(t.facts||[]).map(f=>`<div><span>${esc(f[0])}</span><b>${esc(f[1])}</b></div>`).join('')}</div></div>
   <div class="sectitle">${open.length?'Still to book':'Bookings'}</div>
   ${open.length?open.map(b=>trBookingRow(t,b)).join(''):'<div class="empty"><span class="big">✓</span>Everything that needs booking is booked.</div>'}
   <div class="tr-prog"><b>${done}</b> of ${bk.length} booked or done${todo.length?` · ${todo.length} to do before you go`:''}<button class="btn sm ghost" onclick="trGo('bookings')">All bookings →</button></div>
   ${today?`<div class="sectitle">Today</div>${trDay(t,today,true)}`:`<div class="sectitle">Next up</div>${trDay(t,t.days.find(d=>trDayKey(t,d)>=d0)||t.days[0],false)}`}`;
}
function trDay(t,d,open){
  const isToday=trDayKey(t,d)===trToday();
  return `<details class="tr-day card ${isToday?'today':''}" ${open?'open':''}><summary><span class="tr-date"><span>${esc(d.dow)}</span><b>${esc(d.d)}</b></span><span class="tr-dt"><b>${esc(d.title)}</b><small>${esc(d.sub||'')}</small></span></summary>
   <ol class="tr-slots">${d.slots.map(s=>`<li class="${esc(s.s||'')}"><span class="tr-time tabular">${esc(s.t||'')}</span><span class="tr-what"><b>${esc(s.h)}</b>${s.n?`<small>${esc(s.n)}</small>`:''}</span>${s.s==='ok'?'<span class="pill free">Booked</span>':s.s==='wait'?'<span class="pill paid">To sort</span>':s.s==='opt'?'<span class="pill">Optional</span>':''}</li>`).join('')}</ol></details>`;
}
function trAgenda(t){return `<div class="vhint">Tap a day to open it.</div>`+t.days.map((d,i)=>trDay(t,d,i===0&&!t.days.some(x=>trDayKey(t,x)===trToday())||trDayKey(t,d)===trToday())).join('');}
function trBookings(t){
  const g=k=>t.bookings.filter(b=>b.g===k),sec=(title,list)=>list.length?`<div class="sectitle">${title}</div>${list.map(b=>trBookingRow(t,b)).join('')}`:'';
  return sec('To book',g('tobook'))+sec('To do before you go',g('todo'))+sec('Booked',g('booked'));
}
function trRoutes(t){
  return (t.routes||[]).map(r=>`<details class="tr-route card" ${r.id==='disney'?'open':''}><summary><span class="tr-ic" aria-hidden="true">${esc(r.ic||'•')}</span><span class="tr-dt"><b>${esc(r.h)}</b><small>${esc(r.when||'')}${r.time?' · '+esc(r.time):''}</small></span></summary>
   <ol class="tr-steps">${r.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>${(r.notes||[]).map(n=>`<div class="note tr-rnote">${esc(n)}</div>`).join('')}</details>`).join('');
}
function trRender(){
  const root=document.getElementById('trips-body');if(!root)return;
  const d=trData();
  if(!d.trips.length){root.innerHTML=`<div class="empty"><span class="big">🗺️</span>${cfUser?'No trips yet. Trip details appear here once they are added.':'Sign in to see your trips.'}</div>`;return;}
  const t=trCur();if(!t)return;trId=t.id;
  const picker=d.trips.length>1?`<div class="chips" role="group" aria-label="Trip">${d.trips.map(x=>`<button class="chip ${x.id===t.id?'on':''}" onclick="trPick('${esc(x.id)}')">${esc(x.name)}</button>`).join('')}</div>`:'';
  const body={overview:trOverview,agenda:trAgenda,bookings:trBookings,routes:trRoutes}[trTab]||trOverview;
  root.innerHTML=`<div class="vhead"><h2>${esc(t.name)}</h2><div class="sub">${esc(t.tag||'')}</div></div>${picker}
   <div class="chips tr-tabs" role="tablist" aria-label="Trip sections">${TR_TABS.map(x=>`<button role="tab" aria-selected="${trTab===x[0]}" class="chip ${trTab===x[0]?'on':''}" onclick="trGo('${x[0]}')">${x[1]}</button>`).join('')}</div>
   <div class="tr-body">${body(t)}</div>`;
}
