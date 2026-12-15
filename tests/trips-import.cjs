// Trips import: signed-in only, strict whitelist validation, preview + confirm, writes only cf-trips-hub.
// TRIPS_JS_OVERRIDE=<file> serves another trips.js (used for the mutant check). TRIPS_SHOTS=<dir> saves screenshots.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const shotDir=process.env.TRIPS_SHOTS,override=process.env.TRIPS_JS_OVERRIDE;
const mk=(o={})=>Object.assign({id:'a1',name:'Sample trip',tag:'Fixture',start:'2099-01-10T08:00:00+08:00',end:'2099-01-12T20:00:00+08:00',facts:[['Dates','10 to 12 Jan']],
 days:[{d:'10',date:'2099-01-10',dow:'Sat',title:'Day one',sub:'Arrive',slots:[{t:'08:00',h:'Fly',n:'Gate 4',s:'ok'},{t:'12:00',h:'Lunch',s:'wait'}]},{d:'11',dow:'Sun',title:'Day two',slots:[]}],
 bookings:[{g:'tobook',id:'b1',ic:'x',h:'Dinner',n:'Book it',url:'https://example.com/x',cta:'Book',due:'Soon'},{g:'booked',id:'b2',h:'Flights',n:'Done',from:'todo'}],
 routes:[{id:'r1',ic:'r',h:'Route one',when:'Sat',time:'40 min',steps:['Walk','Ride'],notes:['Mind the crowd'],open:true}]},o);
const file=(t,name='trips.json')=>({name,mimeType:'application/json',buffer:Buffer.from(typeof t==='string'?t:JSON.stringify(t))});
const wrap=(...t)=>({v:1,trips:t});
const many=(n,f)=>Array.from({length:n},(_,i)=>f(i));
(async()=>{
 const server=http.createServer((req,res)=>{const u=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let f=path.resolve(root,'.'+u);if(f===root)f=path.join(root,'index.html');if(override&&u==='/trips.js')f=override;
  if((!override||u!=='/trips.js')&&(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory())){res.writeHead(404);return res.end();}
  res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(f)]||'application/octet-stream'});res.end(fs.readFileSync(f));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];const blockedUrls=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|ERR_/.test(m.text()))errors.push(m.text());});
  await page.route('**/*',route=>{if(route.request().url().startsWith(base))return route.continue();blockedUrls.push(route.request().url());return route.abort();});
  await page.goto(base+'#trips');
  await page.evaluate(()=>{setGate(false);window.sbCalls=0;go('trips');});blockedUrls.length=0;
  const get=k=>page.evaluate(k=>localStorage.getItem(k),k);
  const snap=()=>page.evaluate(()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);o[k]=localStorage.getItem(k);}return o;});
  const shot=async n=>{if(shotDir)await page.screenshot({path:path.join(shotDir,n+'.png'),fullPage:true});};
  const signIn=()=>page.evaluate(()=>{cfUser={id:'u',email:'u@example.com',name:'Tester'};sb={from(){return{update(){window.sbCalls++;return{eq:async()=>({})};},select(){return{eq(){return{single:async()=>({data:null})};}};}};}};renderAcct&&0;go('trips');});
  const signOut=()=>page.evaluate(()=>{cfUser=null;sb=null;go('trips');});
  const btn=()=>page.getByRole('button',{name:'Import trip',exact:true});
  const upload=async f=>{await page.locator('#tr-file').setInputFiles(f);};
  // Seed unrelated keys that must never change.
  await page.evaluate(()=>{localStorage.setItem('cf-checklist','{"a":[1,2]}');localStorage.setItem('cf-bills','[{"n":"x"}]');localStorage.setItem('cf-theme','dark');});

  // 1. Signed out: no button, no input, and a direct call writes nothing.
  assert.equal(await btn().count(),0,'signed out: no button');
  assert.equal(await page.locator('#tr-file').count(),0,'signed out: no file input');
  const s0=await snap();
  await page.evaluate(async t=>{await trImpFile(new File([t],'t.json'));},JSON.stringify(wrap(mk())));
  assert.deepEqual(await snap(),s0,'signed out: direct call writes nothing');
  assert.equal(await page.locator('.tr-imp-box').count(),0,'signed out: no preview');

  // 2. Signed in, no trips yet: button is there; opens a file chooser.
  await signIn();
  assert.equal(await btn().count(),1,'signed in: button on empty state');
  await shot('import-button-empty-1440');
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),btn().click()]);
  assert.ok(chooser,'button opens the file chooser');
  await page.setViewportSize({width:390,height:844});await shot('import-button-empty-390');await page.setViewportSize({width:1440,height:1000});

  // 3. Happy path: preview first, nothing written, then Confirm.
  const before=await snap();
  await upload(file(wrap(mk(),mk({id:'a2',name:'Second sample',days:[]}))));
  const box=page.locator('.tr-imp-box');await box.waitFor();
  const bt=await box.innerText();
  assert.match(bt,/Sample trip, 2 days/);assert.match(bt,/Second sample, 0 days/);assert.match(bt,/replaces the trips now in the tab/i);
  assert.deepEqual(await snap(),before,'preview writes nothing');
  assert.equal(await page.evaluate(()=>window.sbCalls),0,'preview makes no sync call');
  await shot('import-preview-1440');
  for(const w of [390,1440]){await page.setViewportSize({width:w,height:w===390?844:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'preview overflow '+w);if(w===390)await shot('import-preview-390');}
  // 3b. Cancel writes nothing.
  await box.getByRole('button',{name:'Cancel'}).click();
  assert.equal(await page.locator('.tr-imp-box').count(),0);assert.deepEqual(await snap(),before,'cancel writes nothing');
  // 3c. Signed out between preview and Confirm: refused, nothing written.
  await upload(file(wrap(mk())));await page.locator('.tr-imp-box').waitFor();
  await page.evaluate(()=>{cfUser=null;});
  await page.getByRole('button',{name:'Confirm'}).click();
  assert.deepEqual(await snap(),before,'confirm while signed out writes nothing');
  await signIn();
  // 3d. Confirm.
  await upload(file(wrap(mk(),mk({id:'a2',name:'Second sample',days:[]}))));await page.locator('.tr-imp-box').waitFor();
  await page.getByRole('button',{name:'Confirm'}).click();
  const after=await snap();
  const changed=Object.keys({...before,...after}).filter(k=>before[k]!==after[k]);
  assert.deepEqual(changed,['cf-trips-hub'],'only cf-trips-hub changed; every other key byte-identical');
  const stored=JSON.parse(after['cf-trips-hub']);
  assert.deepEqual(stored,wrap(mk(),mk({id:'a2',name:'Second sample',days:[]})),'stored object is the clean copy');
  assert.match(await page.locator('#trips-body .vhead h2').textContent(),/Sample trip/);
  await page.waitForTimeout(900);
  assert.ok(await page.evaluate(()=>window.sbCalls)>=1,'normal sync ran after confirm');
  assert.deepEqual(blockedUrls,[],'no external request was attempted after load');
  // 3e. Booking buttons and tabs still work after import.
  await page.getByRole('tab',{name:'Bookings',exact:true}).click();
  await page.locator('.tr-row.tobook').getByRole('button',{name:'Mark booked'}).click();
  assert.equal(await page.evaluate(()=>DB.get('trips-hub').trips[0].bookings[0].g),'booked','booking toggle works after import');
  await page.getByRole('button',{name:'Second sample',exact:true}).click();
  assert.match(await page.locator('#trips-body .vhead h2').textContent(),/Second sample/,'trip picker works after import');
  for(const l of ['Agenda','Routes','Overview'])await page.getByRole('tab',{name:l,exact:true}).click();
  for(const w of [390,1440]){await page.setViewportSize({width:w,height:w===390?844:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow after import '+w);}

  // 4. Rejections: error shown, nothing written.
  const reject=async(label,f)=>{const b=await snap();await upload(f);await page.locator('.tr-imp-err').waitFor({timeout:3000}).catch(()=>{});
   assert.equal(await page.locator('.tr-imp-err').count(),1,label+': error shown');assert.equal(await page.locator('.tr-imp-box').count(),0,label+': no preview');
   assert.deepEqual(await snap(),b,label+': nothing written');return page.locator('.tr-imp-err').innerText();};
  const big=Buffer.alloc(512*1024+1,32);
  const e1=await reject('oversized',{name:'b.json',mimeType:'application/json',buffer:big});assert.match(e1,/too big/i);
  await shot('import-error-1440');await page.setViewportSize({width:390,height:844});await shot('import-error-390');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'error overflow 390');await page.setViewportSize({width:1440,height:1000});
  assert.match(await reject('bad json',file('{nope')),/not valid JSON/);
  await reject('array root',file('[]'));await reject('null',file('null'));
  await reject('wrong version',file({v:2,trips:[mk()]}));await reject('no trips key',file({v:1}));await reject('empty trips',file(wrap()));
  await reject('trip not object',file({v:1,trips:['x']}));
  await reject('too many trips',file({v:1,trips:many(11,i=>mk({id:'t'+i}))}));
  await reject('too many days',file(wrap(mk({days:many(61,i=>({d:String(i),title:'D'}))}))));
  await reject('too many slots',file(wrap(mk({days:[{d:'1',title:'D',slots:many(41,()=>({h:'S'}))}]}))));
  await reject('too many bookings',file(wrap(mk({bookings:many(101,i=>({g:'todo',id:'k'+i,h:'B'}))}))));
  await reject('too many routes',file(wrap(mk({routes:many(51,i=>({id:'r'+i,h:'R'}))}))));
  await reject('too many facts',file(wrap(mk({facts:many(21,()=>['a','b'])}))));
  await reject('too many steps',file(wrap(mk({routes:[{id:'r',h:'R',steps:many(41,()=>'s')}]}))));
  await reject('too many notes',file(wrap(mk({routes:[{id:'r',h:'R',notes:many(41,()=>'s')}]}))));
  await reject('long name',file(wrap(mk({name:'x'.repeat(81)}))));
  await reject('name missing',file(wrap(mk({name:undefined}))));
  await reject('name not text',file(wrap(mk({name:5}))));
  await reject('bad trip id',file(wrap(mk({id:"x');window.PWN++;('"}))));
  await reject('empty trip id',file(wrap(mk({id:''}))));
  await reject('duplicate trip id',file(wrap(mk(),mk())));
  await reject('duplicate booking id',file(wrap(mk({bookings:[{g:'todo',id:'z',h:'A'},{g:'todo',id:'z',h:'B'}]}))));
  await reject('bad booking id',file(wrap(mk({bookings:[{g:'todo',id:'a b',h:'A'}]}))));
  await reject('bad route id',file(wrap(mk({routes:[{id:'a"b',h:'A'}]}))));
  await reject('bad g',file(wrap(mk({bookings:[{g:'tobook" onmouseover="x',id:'z',h:'A'}]}))));
  await reject('bad from',file(wrap(mk({bookings:[{g:'booked',id:'z',h:'A',from:"tobook');x('"}]}))));
  await reject('bad slot status',file(wrap(mk({days:[{d:'1',title:'D',slots:[{h:'S',s:'bad" x="'}]}]}))));
  await reject('javascript url',file(wrap(mk({bookings:[{g:'todo',id:'z',h:'A',url:'javascript:alert(1)'}]}))));
  await reject('http url',file(wrap(mk({bookings:[{g:'todo',id:'z',h:'A',url:'http://example.com'}]}))));
  await reject('data url',file(wrap(mk({bookings:[{g:'todo',id:'z',h:'A',url:'data:text/html,x'}]}))));
  await reject('bad date',file(wrap(mk({start:'tomorrow'}))));
  await reject('impossible date',file(wrap(mk({start:'2099-13-45'}))));
  await reject('bad day date',file(wrap(mk({days:[{d:'1',date:'2099-1-1',title:'D'}]}))));
  await reject('bad fact',file(wrap(mk({facts:[['only one']]}))));
  await reject('steps not list',file(wrap(mk({routes:[{id:'r',h:'R',steps:'walk'}]}))));
  await reject('open not boolean',file(wrap(mk({routes:[{id:'r',h:'R',open:'yes'}]}))));
  // The existing hardening fixture (quotes/JS in ids, g and class) is refused outright.
  const evil="x');window.PWN++;('";
  await page.evaluate(()=>{window.PWN=0;});
  await reject('xss fixture',file(wrap(mk({id:evil,bookings:[{g:'tobook',id:evil,h:'Evil'},{g:'booked',id:'ok2',from:"tobook');window.PWN+=10;('",h:'Evil from'},{g:'tobook" onmouseover="window.PWN+=100',id:'cls',h:'Evil class'}]}))));
  assert.equal(await page.evaluate(()=>window.PWN),0,'xss fixture ran nothing');
  await page.getByRole('button',{name:'Dismiss'}).click();assert.equal(await page.locator('.tr-imp-err').count(),0,'dismiss clears the error');

  // 5. Markup in plain text fields imports, but renders as text and runs nothing.
  const xt='<img src=x onerror="window.PWN+=1000"><script>window.PWN+=2000</script>';
  await upload(file(wrap(mk({name:xt,tag:xt,facts:[['<b>k</b>',xt]],days:[{d:'1',title:xt,sub:xt,slots:[{t:'1',h:xt,n:xt}]}],bookings:[{g:'tobook',id:'z',h:xt,n:xt,due:xt,cta:'Go',url:'https://example.com/q'}],routes:[{id:'r',h:xt,steps:[xt],notes:[xt]}]}))));
  await page.locator('.tr-imp-box').waitFor();await page.getByRole('button',{name:'Confirm'}).click();
  for(const l of ['Overview','Agenda','Bookings','Routes'])await page.getByRole('tab',{name:l,exact:true}).click();
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>window.PWN),0,'markup in text ran nothing');
  assert.equal(await page.locator('#trips-body img,#trips-body script').count(),0,'no injected elements');
  assert.match(await page.locator('#trips-body').innerText(),/<img src=x/,'shown as text');

  // 6. Prototype pollution and unknown keys.
  const raw='{"v":1,"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":2}},"trips":[{"id":"p1","name":"Proto","__proto__":{"polluted":3},"constructor":"c","extra":{"x":1},'
   +'"days":[{"d":"1","title":"D","__proto__":{"polluted":4},"slots":[{"h":"S","__proto__":{"polluted":5},"onclick":"x"}]}],"bookings":[{"g":"todo","id":"b","h":"B","__proto__":{"polluted":6},"isAdmin":true}],"routes":[{"id":"r","h":"R","__proto__":{"polluted":7}}]}]}';
  await upload(file(raw));await page.locator('.tr-imp-box').waitFor();await page.getByRole('button',{name:'Confirm'}).click();
  const st=JSON.parse(await get('cf-trips-hub'));
  assert.deepEqual(st,{v:1,trips:[{id:'p1',name:'Proto',facts:[],days:[{d:'1',title:'D',slots:[{t:'',h:'S'}]}],bookings:[{g:'todo',id:'b',h:'B'}],routes:[{id:'r',h:'R',steps:[],notes:[]}]}]},'unknown and __proto__ keys dropped');
  assert.equal(await page.evaluate(()=>({}).polluted),undefined,'Object.prototype not polluted');
  assert.ok(!(await get('cf-trips-hub')).includes('polluted'));

  // 7. Slot url: https only, rendered as a Map link; absent url renders no link.
  await reject('slot http url',file(wrap(mk({days:[{d:'1',title:'D',slots:[{h:'S',url:'http://example.com/m'}]}]}))));
  await reject('slot javascript url',file(wrap(mk({days:[{d:'1',title:'D',slots:[{h:'S',url:'javascript:alert(1)'}]}]}))));
  await upload(file(wrap(mk({days:[{d:'10',title:'D',slots:[{t:'1',h:'With map',url:'https://example.com/m?q=1&r=2'},{t:'2',h:'No map'}]}]}))));
  await page.locator('.tr-imp-box').waitFor();await page.getByRole('button',{name:'Confirm'}).click();
  await page.getByRole('tab',{name:'Agenda',exact:true}).click();await page.locator('.tr-day').evaluateAll(n=>n.forEach(x=>x.open=true));
  const mapA=page.getByRole('link',{name:'Map',exact:true});
  assert.equal(await mapA.count(),1,'one Map link, only on the slot with a url');
  assert.equal(await mapA.getAttribute('href'),'https://example.com/m?q=1&r=2');assert.equal(await mapA.getAttribute('target'),'_blank');assert.equal(await mapA.getAttribute('rel'),'noopener');
  assert.equal(await page.locator('.tr-slots li',{hasText:'With map'}).locator('.tr-map').count(),1);assert.equal(await page.locator('.tr-slots li',{hasText:'No map'}).locator('.tr-map').count(),0);
  // Old data holding an unsafe slot url still never renders a link.
  await page.evaluate(()=>{DB.set('trips-hub',{v:1,trips:[{id:'o',name:'Old',days:[{d:'1',title:'D',slots:[{h:'S',url:'javascript:alert(1)'}]}]}]});go('trips');});
  await page.getByRole('tab',{name:'Agenda',exact:true}).click();await page.locator('.tr-day').evaluateAll(n=>n.forEach(x=>x.open=true));
  assert.equal(await page.locator('.tr-map').count(),0,'unsafe stored url renders no link');
  for(const w of [390,1440]){await page.setViewportSize({width:w,height:w===390?844:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'map overflow '+w);}
  // 8. Signed out again: button gone.
  await signOut();assert.equal(await btn().count(),0,'signed out again: no button');
  assert.deepEqual(errors,[]);assert.deepEqual(blockedUrls,[],'no external request attempted');
  console.log('PASS: trips import');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
