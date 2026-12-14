/* Trips tab. Trip content (itinerary, bookings, routes) is NOT in this repo: it lives in the
   shared cf_state row under the key cf-trips-hub and syncs like every other tab, signed-in only.
   Shape: {v:1,trips:[{id,name,tag,start,end,facts:[[k,v]],days:[{d,date:'YYYY-MM-DD',dow,title,sub,slots:[{t,h,n,s}]}],
   bookings:[{g:'booked'|'tobook'|'todo',id,ic,h,n,url,cta,due}],routes:[{id,ic,h,when,time,steps,notes}]}]} */
const TRIPS_KEY='trips-hub';
const TR_TABS=[['overview','Overview'],['agenda','Agenda'],['bookings','Bookings'],['routes','Routes']];
let trTab='overview',trId=null;
const trArr=x=>Array.isArray(x)?x:[];
const TR_G=['booked','tobook','todo'];
const trG=g=>TR_G.includes(g)?g:'todo';
function trData(){const d=DB.get(TRIPS_KEY,null);return d&&Array.isArray(d.trips)?d:{v:1,trips:[]};}
function trCur(){const d=trData();return d.trips.find(t=>t&&t.id===trId)||d.trips.find(Boolean)||null;}
function trSafeUrl(u){return /^https:\/\//.test(u||'')?u:'';}
function trDaysTo(t){return Math.ceil((new Date(t.start)-new Date())/864e5);}
function trStatus(t){const n=new Date();if(isNaN(new Date(t.start)))return{n:'Trip',u:'dates to be added'};if(n<new Date(t.start))return{n:trDaysTo(t),u:trDaysTo(t)===1?'day to go':'days to go'};if(n<new Date(t.end))return{n:'Now',u:'on the trip'};return{n:'Done',u:'back home'};}
function trYear(t){return new Date(t.start).getFullYear();}
// Full ISO date per day. Old data without d.date falls back to the start year and December.
function trDayKey(t,d){if(d&&/^\d{4}-\d{2}-\d{2}$/.test(d.date||''))return d.date;return trYear(t)+'-12-'+String(d&&d.d).padStart(2,'0');}
function trToday(){const p=new Date(Date.now()+8*36e5);return p.toISOString().slice(0,10);}
function trSave(d){DB.set(TRIPS_KEY,d);trRender();}
function trSetG(tid,bid,g){g=trG(g);const d=trData(),t=d.trips.find(x=>x&&x.id===tid),b=t&&trArr(t.bookings).find(x=>x&&x.id===bid);if(!b)return;if(g==='booked')b.from=trG(b.g);b.g=g;trSave(d);}
function trGo(tab){trTab=tab;trRender();}
function trPick(id){trId=id;trRender();}
function trLink(b){const u=trSafeUrl(b.url);return u?`<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener">${esc(b.cta||'Open')} ↗</a>`:'';}
function trBookingRow(t,b){
  b=Object.assign({},b,{g:trG(b.g)});
  const act=b.g==='tobook'?`<button class="btn sm primary" data-tr="set" data-tid="${esc(t.id)}" data-bid="${esc(b.id)}" data-g="booked">Mark booked</button>`
   :b.g==='todo'?`<button class="btn sm" data-tr="set" data-tid="${esc(t.id)}" data-bid="${esc(b.id)}" data-g="booked">Done</button>`
   :`<button class="btn sm ghost" data-tr="set" data-tid="${esc(t.id)}" data-bid="${esc(b.id)}" data-g="${trG(b.from||'tobook')}" aria-label="Undo ${esc(b.h)}">Undo</button>`;
  const pill=b.g==='booked'?'<span class="pill free">✓ Booked</span>':b.g==='tobook'?'<span class="pill paid">To book</span>':'<span class="pill">To do</span>';
  return `<div class="tr-row ${trG(b.g)}"><div class="tr-ic" aria-hidden="true">${esc(b.ic||'•')}</div><div class="tr-main"><b>${esc(b.h)}</b><div class="tr-note">${esc(b.n||'')}</div>${b.due&&b.g!=='booked'?`<div class="tr-due">${esc(b.due)}</div>`:''}</div><div class="tr-act">${pill}<div class="row">${trLink(b)}${act}</div></div></div>`;
}
function trOverview(t){
  const s=trStatus(t),bk=trArr(t.bookings).filter(Boolean),days=trArr(t.days).filter(Boolean),done=bk.filter(b=>b.g==='booked').length,open=bk.filter(b=>b.g==='tobook'),todo=bk.filter(b=>b.g==='todo');
  const d0=trToday(),today=days.find(d=>trDayKey(t,d)===d0),nxt=today||days.find(d=>trDayKey(t,d)>=d0)||days[0];
  return `<div class="tr-hero card"><div class="tr-count"><span class="serif tr-num">${esc(s.n)}</span><span class="tr-unit">${esc(s.u)}</span></div>
   <div class="tr-facts">${trArr(t.facts).filter(Array.isArray).map(f=>`<div><span>${esc(f[0])}</span><b>${esc(f[1])}</b></div>`).join('')}</div></div>
   <div class="sectitle">${open.length?'Still to book':'Bookings'}</div>
   ${open.length?open.map(b=>trBookingRow(t,b)).join(''):'<div class="empty"><span class="big">✓</span>Everything that needs booking is booked.</div>'}
   <div class="tr-prog"><b>${done}</b> of ${bk.length} booked or done${todo.length?` · ${todo.length} to do before you go`:''}<button class="btn sm ghost" data-tr="go" data-tab="bookings">All bookings →</button></div>
   ${nxt?`<div class="sectitle">${today?'Today':'Next up'}</div>${trDay(t,nxt,!!today)}`:''}`;
}
function trDay(t,d,open){
  if(!d)return '';
  const isToday=trDayKey(t,d)===trToday();
  return `<details class="tr-day card ${isToday?'today':''}" ${open?'open':''}><summary><span class="tr-date"><span>${esc(d.dow)}</span><b>${esc(d.d)}</b></span><span class="tr-dt"><b>${esc(d.title)}</b><small>${esc(d.sub||'')}</small></span></summary>
   <ol class="tr-slots">${trArr(d.slots).filter(Boolean).map(s=>`<li class="${esc(s.s||'')}"><span class="tr-time tabular">${esc(s.t||'')}</span><span class="tr-what"><b>${esc(s.h)}</b>${s.n?`<small>${esc(s.n)}</small>`:''}</span>${s.s==='ok'?'<span class="pill free">Booked</span>':s.s==='wait'?'<span class="pill paid">To sort</span>':s.s==='opt'?'<span class="pill">Optional</span>':''}</li>`).join('')}</ol></details>`;
}
function trAgenda(t){const days=trArr(t.days).filter(Boolean);if(!days.length)return '<div class="empty"><span class="big">📅</span>No days added yet.</div>';return `<div class="vhint">Tap a day to open it.</div>`+days.map((d,i)=>trDay(t,d,i===0&&!days.some(x=>trDayKey(t,x)===trToday())||trDayKey(t,d)===trToday())).join('');}
function trBookings(t){
  const g=k=>trArr(t.bookings).filter(b=>b&&trG(b.g)===k),sec=(title,list)=>list.length?`<div class="sectitle">${title}</div>${list.map(b=>trBookingRow(t,b)).join('')}`:'';
  return sec('To book',g('tobook'))+sec('To do before you go',g('todo'))+sec('Booked',g('booked'));
}
function trRoutes(t){
  return trArr(t.routes).filter(Boolean).map(r=>`<details class="tr-route card" ${r.open?'open':''}><summary><span class="tr-ic" aria-hidden="true">${esc(r.ic||'•')}</span><span class="tr-dt"><b>${esc(r.h)}</b><small>${esc(r.when||'')}${r.time?' · '+esc(r.time):''}</small></span></summary>
   <ol class="tr-steps">${trArr(r.steps).map(s=>`<li>${esc(s)}</li>`).join('')}</ol>${trArr(r.notes).map(n=>`<div class="note tr-rnote">${esc(n)}</div>`).join('')}</details>`).join('');
}
function trRender(){
  const root=document.getElementById('trips-body');if(!root)return;
  const d=trData();d.trips=d.trips.filter(Boolean);
  if(!d.trips.length){root.innerHTML=`<div class="empty"><span class="big">🗺️</span>${cfUser?'No trips yet. Trip details appear here once they are added.':'Sign in to see your trips.'}</div>`;return;}
  const t=trCur();if(!t)return;trId=t.id;
  const picker=d.trips.length>1?`<div class="chips" role="group" aria-label="Trip">${d.trips.map(x=>`<button class="chip ${x.id===t.id?'on':''}" data-tr="pick" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>`:'';
  const body={overview:trOverview,agenda:trAgenda,bookings:trBookings,routes:trRoutes}[trTab]||trOverview;
  root.innerHTML=`<div class="vhead"><h2>${esc(t.name)}</h2><div class="sub">${esc(t.tag||'')}</div></div>${picker}
   <div class="chips tr-tabs" role="tablist" aria-label="Trip sections">${TR_TABS.map(x=>`<button role="tab" aria-selected="${trTab===x[0]}" class="chip ${trTab===x[0]?'on':''}" data-tr="go" data-tab="${x[0]}">${x[1]}</button>`).join('')}</div>
   <div class="tr-body">${body(t)}</div>`;
}

// One delegated listener: stored values only ever travel through data-* attributes, never through inline JS.
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('#trips-body [data-tr]');if(!b)return;
  const a=b.dataset.tr;
  if(a==='set')trSetG(b.dataset.tid,b.dataset.bid,b.dataset.g);
  else if(a==='go'&&TR_TABS.some(x=>x[0]===b.dataset.tab))trGo(b.dataset.tab);
  else if(a==='pick')trPick(b.dataset.id);
});
