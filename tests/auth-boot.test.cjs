// D4: a getSession() that never settles must not strand the splash.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const fake=mode=>`window.CF_SESSION_TIMEOUT_MS=300;window.__late=null;
window.supabase={createClient:()=>({auth:{
  getSession:()=>${mode==='fast'?"Promise.resolve({data:{session:null},error:null})":"new Promise(r=>{window.__late=r;})"},
  onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}};}}})};`;
(async()=>{
 const server=http.createServer((req,res)=>{let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(file===root)file=path.join(root,'index.html');if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}try{const data=fs.readFileSync(file),type={'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':type});res.end(data);}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true});
 try{
  const open=async mode=>{const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());await page.addInitScript(fake(mode));await page.goto(base);return {page,errors};};
  const state=page=>page.evaluate(()=>({checking:document.body.classList.contains('checking'),gated:document.body.classList.contains('gated'),auth:document.getElementById('authbox').classList.contains('show'),booted:document.getElementById('navdate').textContent.length>0}));

  // Hang: after the time limit the sign-in box shows and the rest of boot runs.
  let {page,errors}=await open('hang');
  assert.deepEqual(await state(page),{checking:true,gated:true,auth:false,booted:false},'neutral splash while the check is pending');
  await page.waitForTimeout(700);
  assert.deepEqual(await state(page),{checking:false,gated:true,auth:true,booted:true},'hung session check falls back to the sign-in box and finishes boot');
  // The check finishes late with a saved session: restore it.
  await page.evaluate(()=>{window.__started=null;window.startSession=u=>{window.__started=u.id;setGate(false);};window.__late({data:{session:{user:{id:'late-user'}}},error:null});});
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(()=>window.__started),'late-user','late session is restored');
  assert.equal((await state(page)).gated,false);
  assert.deepEqual(errors,[]);await page.close();

  // Late session after someone already signed in by hand: leave them alone.
  ({page,errors}=await open('hang'));await page.waitForTimeout(700);
  await page.evaluate(()=>{cfUser={id:'typed-in'};window.__started=null;window.startSession=u=>{window.__started=u.id;};window.__late({data:{session:{user:{id:'late-user'}}},error:null});});
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(()=>window.__started),null,'a late check never replaces a user who signed in meanwhile');
  assert.deepEqual(errors,[]);await page.close();

  // Fast empty session: unchanged, sign-in box right away.
  ({page,errors}=await open('fast'));await page.waitForTimeout(100);
  assert.deepEqual(await state(page),{checking:false,gated:true,auth:true,booted:true});
  assert.deepEqual(errors,[]);await page.close();
  console.log('PASS: auth boot time-box (hang -> sign-in, late session restored, signed-in user kept, fast path unchanged)');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
