const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const server=http.createServer((req,res)=>{let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(file===root)file=path.join(root,'index.html');if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}try{const data=fs.readFileSync(file),type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp'}[path.extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':type});res.end(data);}catch{res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
 await page.goto(base+'#cooking');await page.evaluate(()=>{setGate(false);cfUser={id:'test-f'};const days=ckDays();DB.set('recipes',[{id:'soup',title:'Chicken wonton broth',ingredients:['300 g chicken','1 L stock'],steps:['Prepare the filling.','Simmer until cooked.','Serve hot.'],category:['Soup & broth','Chinese','Chicken'],link:'https://vm.tiktok.com/example/',videoId:'7554689330892082487',image:'assets/food/soup.webp'},{id:'fish',title:'Salmon rice',ingredients:['2 salmon fillets'],steps:['Cook fish.'],category:['Fish'],image:'assets/food/salmon.webp'}]);DB.set('cookingPlan',[{id:'meal-a',recipeId:'soup',date:days[0],done:false},{id:'meal-b',recipeId:'fish',date:days[1],done:false},{id:'outing',kind:'event',title:'Dinner out',date:days[3],done:false}]);DB.set('hubTasks',[{id:'gift',text:'Birthday gift',done:false}]);go('cooking');});
 assert.equal(await page.locator('.ck-day').count(),7);assert.equal(await page.evaluate(()=>ckDays()[0]),await page.evaluate(()=>ckKeyDate(new Date())));
 for(const width of [1440,768,390]){
 await page.setViewportSize({width,height:1000});
 const boxes=await page.locator('.ck-planned').evaluateAll(nodes=>nodes.map(n=>({image:n.querySelector('.ck-meal').firstElementChild.getBoundingClientRect().height,arrow:n.querySelector('.ck-slide').getBoundingClientRect().y,button:n.querySelector('.ck-slide button').getBoundingClientRect().height})));
 assert.ok(boxes.every(b=>b.image===112&&b.button===44),'consistent recipe and outing geometry at '+width);
 assert.ok(Math.max(...boxes.map(b=>b.arrow))-Math.min(...boxes.map(b=>b.arrow))<1,'aligned arrows at '+width);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'calendar page overflow at '+width);
 }
 await page.setViewportSize({width:1440,height:1000});
 const initial=await page.evaluate(()=>recipes().length);await page.getByRole('button',{name:'Soup & broth',exact:true}).click();assert.equal(await page.locator('.ck-recipe').filter({hasText:'Chicken wonton broth'}).count(),1);
 await page.locator('.ck-recipe').filter({hasText:'Chicken wonton broth'}).getByRole('button',{name:'View recipe →',exact:true}).click();assert.equal(await page.evaluate(()=>recipes().length),initial);assert.equal(await page.locator('#v-recipe').evaluate(el=>el.classList.contains('active')),true);assert.equal(await page.locator('#ck-detail').isVisible(),false);
 assert.match(page.url(),/#recipe\/soup/);assert.equal(await page.locator('#ck-recipe-page h1').textContent(),'Chicken wonton broth');assert.match(await page.locator('#ck-recipe-page iframe').getAttribute('src'),/player\/v1\/7554689330892082487/);
 await page.locator('#ck-recipe-page .ck-check input').first().check();assert.equal(await page.evaluate(()=>DB.get('cookingPantry',{})['soup:0']),true);
 await page.evaluate(()=>window.videoNode=document.querySelector('#ck-recipe-page iframe'));await page.getByRole('button',{name:'Start cooking →',exact:true}).click();await page.getByRole('button',{name:'Next step →',exact:true}).click();assert.match(await page.locator('.ck-current-step').textContent(),/Simmer/);assert.equal(await page.evaluate(()=>window.videoNode===document.querySelector('#ck-recipe-page iframe')),true,'steps must not reload video');
 await page.locator('#ck-timer-minutes').fill('1');await page.getByRole('button',{name:'Start timer',exact:true}).click();assert.match(await page.locator('#ck-timer-output').textContent(),/remaining/);await page.getByRole('button',{name:'Clear timer',exact:true}).click();
 await page.reload();await page.evaluate(()=>setGate(false));assert.equal(await page.locator('#v-recipe').evaluate(el=>el.classList.contains('active')),true);assert.equal(await page.locator('#ck-recipe-page .ck-check input').first().isChecked(),true);await page.getByRole('button',{name:'← Back to Cooking',exact:true}).click();
 const a=await page.locator('[data-meal="meal-a"]').boundingBox(),b=await page.locator('[data-meal="meal-b"]').boundingBox();await page.mouse.move(a.x+20,a.y+30);await page.mouse.down();await page.waitForTimeout(400);await page.mouse.move(b.x+20,b.y+30,{steps:8});await page.mouse.up();await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>ckPlan().find(p=>p.id==='meal-a').date),await page.evaluate(()=>ckDays()[1]));assert.equal(await page.evaluate(()=>ckPlan().find(p=>p.id==='meal-b').date),await page.evaluate(()=>ckDays()[0]));
 await page.getByRole('button',{name:'Add a recipe',exact:true}).click();await page.locator('#ck-input').fill('New idea\nhttps://example.com/recipe');await page.getByRole('button',{name:'Save recipe',exact:true}).click();assert.equal(await page.evaluate(()=>recipes()[0].notes),'New idea\nhttps://example.com/recipe');
 await page.evaluate(()=>go('hub'));assert.equal(await page.locator('.hub-day').count(),7);await page.locator('.hub-task input').check();assert.equal(await page.evaluate(()=>DB.get('hubTasks',[])[0].done),true);await page.locator('#hub-add').fill('Cake');await page.getByRole('button',{name:'Add',exact:true}).click();assert.equal(await page.locator('.hub-task').count(),2);
 await page.evaluate(()=>{cfUser={id:'test-f'};ptMove('hub',1);ptRename('hub','Our place');cfUser={id:'test-c'};renderTabs('hub');});assert.equal(await page.locator('[data-tab]').first().getAttribute('data-tab'),'hub');assert.equal(await page.locator('[data-tab=hub]').textContent(),'⌂Hub');
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'hub mobile overflow');await page.screenshot({path:path.resolve(root,'../cooking-sources/hub-mobile.png'),fullPage:true});await page.evaluate(()=>go('cooking'));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'cooking mobile overflow');await page.screenshot({path:path.resolve(root,'../cooking-sources/cooking-visual-mobile.png'),fullPage:true});
 const touchA=await page.locator('[data-meal="meal-b"]').boundingBox(),touchB=await page.locator('[data-meal="meal-a"]').boundingBox(),cdp=await page.context().newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:touchA.x+25,y:touchA.y+25}]});await page.waitForTimeout(400);await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:touchB.x+25,y:touchB.y+25}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>ckPlan().find(p=>p.id==='meal-b').date),await page.evaluate(()=>ckDays()[1]),'touch hold-drag must swap');

 await page.evaluate(()=>ckDetail('soup'));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'recipe mobile overflow');await page.screenshot({path:path.resolve(root,'../cooking-sources/recipe-mobile.png'),fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:path.resolve(root,'../cooking-sources/recipe-desktop.png'),fullPage:true});await page.evaluate(()=>go('cooking'));await page.screenshot({path:path.resolve(root,'../cooking-sources/cooking-visual-desktop.png'),fullPage:true});
 // Cooking brief: photos match the dish type, and empty days always carry an app-generated suggestion.
 await page.setViewportSize({width:1440,height:1000});
 await page.evaluate(()=>{const days=ckDays();DB.set('recipes',[
  {id:'r-soup',title:'Beef pho broth',category:['Soup & broth']},
  {id:'r-beef',title:'Garlic butter steak',category:['Beef']},
  {id:'r-chx',title:'Honey chicken',category:['Chicken']},
  {id:'r-fish',title:'Teriyaki salmon',category:['Fish']},
  {id:'r-pasta',title:'Creamy spaghetti',category:['Vegetarian']},
  {id:'r-lamb',title:'Lamb pasta with tomato sauce',category:['Lamb']},
  {id:'r-exp',title:'Steak sandwich',category:['Beef'],image:'https://p16-sign.tiktokcdn-us.com/x.jpeg?x-expires=1700000000&sig=a'}
 ]);DB.set('cookingPlan',[{id:'m1',recipeId:'r-soup',date:days[0],done:false}]);DB.set('cookingSuggestNudge',{});go('cooking');});
 assert.deepEqual(await page.evaluate(()=>['r-soup','r-beef','r-chx','r-fish','r-pasta','r-lamb'].map(id=>ckFallback(ckFind(id)).replace(/.*\//,'').replace('.webp',''))),['soup','steak','chicken','salmon','lamb-pasta','lamb-pasta'],'fallback photos match dish type');
 assert.equal(await page.evaluate(()=>ckPhoto(ckFind('r-exp'))),'assets/food/steak.webp','expired tiktok image uses the category photo, not the dead url');
 assert.ok(await page.locator('.ck-suggested').count()>=5,'empty days always carry an app-generated suggestion');
 assert.equal(await page.evaluate(()=>!!document.querySelector('.ck-day[data-date="'+ckDays()[0]+'"] .ck-suggested')),false,'a day with a real meal is not overwritten by a suggestion');
 const beforeSuggest=await page.evaluate(()=>ckPlan().length);
 await page.locator('.ck-suggested').first().getByRole('button',{name:'Add',exact:true}).click();
 assert.equal(await page.evaluate(()=>ckPlan().length),beforeSuggest+1,'accepting a suggestion adds it to the plan');

 // Re-review defects: a date keeps its suggestion as the window rolls, and old cooked meals do not starve suggestions.
 const roll=await page.evaluate(()=>{const Real=Date,at=iso=>{window.Date=class extends Real{constructor(...a){super(...(a.length?a:[iso]));}static now(){return new Real(iso).getTime();}};try{return {days:ckDays(),m:ckAutoMenu()};}finally{window.Date=Real;}};DB.set('cookingPlan',[]);DB.set('cookingSuggestNudge',{});const a=at('2026-12-01T10:00:00'),b=at('2026-12-02T10:00:00');const shared=a.days.filter(d=>b.days.includes(d));DB.set('cookingPlan',ckMainPool().map((r,i)=>({id:'h'+i,recipeId:r.id,date:'2020-01-0'+(1+i%9),done:true})));return {shared:shared.length,same:shared.filter(d=>a.m[d]===b.m[d]).length,afterHistory:Object.keys(ckAutoMenu()).length};});
 assert.equal(roll.same,roll.shared,'a date keeps the same suggestion when the rolling week moves by a day');
 assert.equal(roll.afterHistory,7,'meals cooked before this window do not block suggestions');
 const pruned=await page.evaluate(()=>{const days=ckDays();DB.set('cookingSuggestNudge',{'2020-01-01':3,'2026-01-15':1,[days[2]]:2});ckNudgeSuggest(days[2]);return DB.get('cookingSuggestNudge',{});});
 assert.deepEqual(Object.keys(pruned),[await page.evaluate(()=>ckDays()[2])],'nudges for past days are pruned');assert.equal(Object.values(pruned)[0],3,'the current day nudge still counts up');

 assert.deepEqual(errors,[]);console.log('PASS: rolling calendar, recipe routes/reload, source video, steps without video reload, timer, pantry persistence, actual hold-drag swap, unified input, hub tasks, account tabs, mobile overflow, dish-matched photos and auto weekly suggestions');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exit(1);});
