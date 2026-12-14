// Trips tab: renders from synced state only, tabs, booking toggle, mobile + desktop overflow.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const seedFile=process.env.TRIPS_SEED_JSON,shotDir=process.env.TRIPS_SHOTS;
const fixture={v:1,trips:[{id:'t1',name:'Test trip',tag:'Fixture',start:'2099-01-10T08:00:00+08:00',end:'2099-01-12T20:00:00+08:00',facts:[['Dates','10 to 12 Jan']],
 days:[{d:'10',dow:'Sat',title:'Day one',sub:'Arrive',slots:[{t:'08:00',h:'Fly',n:'Gate 4',s:'ok'},{t:'12:00',h:'Lunch',n:'',s:'wait'}]}],
 bookings:[{g:'tobook',id:'a',ic:'🍽️',h:'Dinner',n:'Book it',url:'https://example.com/x',cta:'Book',due:'Soon'},{g:'booked',id:'b',ic:'✈️',h:'Flights',n:'Done'},{g:'todo',id:'c',ic:'🎒',h:'Pack',n:'Bags'}],
 routes:[{id:'disney',ic:'🏰',h:'Route one',when:'Sat',time:'40-50 min',steps:['Walk','Ride','Tap'],notes:['Mind the crowd']}]}]};
(async()=>{
 const server=http.createServer((req,res)=>{let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(file===root)file=path.join(root,'index.html');if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);return res.end();}
  const ext=path.extname(file);res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'}[ext]||'application/octet-stream'});res.end(fs.readFileSync(file));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|ERR_/.test(m.text()))errors.push(m.text());});
  await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
  await page.goto(base+'#trips');
  await page.evaluate(()=>{setGate(false);cfUser={id:'t',name:'Fares'};go('trips');});
  assert.match(await page.locator('#trips-body').innerText(),/Sign in|No trips yet/,'empty state without synced data');
  assert.equal(await page.evaluate(()=>/Asia Map|Unlock/.test(document.getElementById('v-trips').innerText)),false,'old Asia map is gone');
  const data=seedFile?JSON.parse(fs.readFileSync(seedFile,'utf8')):fixture;
  await page.evaluate(d=>{DB.set('trips-hub',d);go('trips');},data);
  const first=data.trips[0];
  assert.ok((await page.locator('#trips-body .vhead h2').textContent()).includes(first.name));
  assert.ok(await page.locator('.tr-count').count()===1,'countdown shown');
  const shot=async n=>{if(shotDir)await page.screenshot({path:path.join(shotDir,n+'.png'),fullPage:true});};
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:width===390?844:1000});
   for(const [tab,label] of [['overview','Overview'],['agenda','Agenda'],['bookings','Bookings'],['routes','Routes']]){
    await page.getByRole('tab',{name:label,exact:true}).click();
    if(tab==='agenda')await page.locator('.tr-day').evaluateAll(n=>n.forEach(x=>x.open=true));
    if(tab==='routes')await page.locator('.tr-route').evaluateAll(n=>n.forEach(x=>x.open=true));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow on '+tab+' at '+width);
    await shot('trips-'+tab+'-'+width);
   }
  }
  await page.getByRole('tab',{name:'Bookings',exact:true}).click();
  const open=await page.locator('.tr-row.tobook').count();assert.ok(open>=1);
  await page.locator('.tr-row.tobook').first().getByRole('button',{name:'Mark booked'}).click();
  assert.equal(await page.locator('.tr-row.tobook').count(),open-1,'mark booked moves the row');
  assert.equal(await page.evaluate(()=>DB.get('trips-hub').trips[0].bookings.filter(b=>b.from).length),1,'change stored for sync');
  await page.getByRole('tab',{name:'Routes',exact:true}).click();
  assert.ok(await page.locator('.tr-steps li').count()>=3,'route steps');
  const text=await page.locator('#trips-body').innerText();
  if(!seedFile)assert.match(text,/Route one/);
  else{for(const w of ['Austin','Nam Cheong','Sunny Bay','Disneyland Resort'])assert.ok(text.includes(w),'Disney route has '+w);}
  await page.evaluate(()=>go('home'));assert.match(await page.locator('#tiles').innerText().catch(()=>''),/Trips/);
  assert.deepEqual(errors,[]);console.log('PASS: trips tab empty state, tabs, booking toggle, routes, no overflow at 1440 and 390, no console errors');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
