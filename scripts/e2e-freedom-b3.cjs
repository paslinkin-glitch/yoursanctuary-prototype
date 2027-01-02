// All browser requests are confined to local static files and synthetic
// video. No production website, no trackers, no external traffic.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=path.resolve(process.argv[2]||'_site');
const FIXTURE=fs.readFileSync(process.argv[3]||'/tmp/freedom-b3-test.mp4');
const origin='http://127.0.0.1:8765';
const KEY='ys-concept:v1:freedom.b3.session.v1';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.jpg':'image/jpeg','.m4a':'audio/mp4','.ico':'image/x-icon','.mp4':'video/mp4'};
async function run(){
 const browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']}:{args:['--autoplay-policy=no-user-gesture-required']});
 try {
  const ctx=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block'});
  let trackerRequests=[],errors=[];
  await ctx.route('**/*', async route=>{
    const u=new URL(route.request().url());
    if(u.origin===origin){
      const file=path.resolve(ROOT,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
      if(!file.startsWith(ROOT+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:'not found'});
      return route.fulfill({status:200,contentType:mime[path.extname(file)]||'application/octet-stream',path:file});
    }
    if(u.origin==='https://s3.twcstorage.ru'&&u.pathname.startsWith('/digital-sanctuary/')&&u.pathname.endsWith('.mp4')){
      const m=/bytes=(\d+)-(\d*)/.exec(route.request().headers().range||'');
      let body=FIXTURE,status=200,headers={'access-control-allow-origin':'*','accept-ranges':'bytes'};
      if(m){const a=Number(m[1]),b=Math.min(m[2]?Number(m[2]):FIXTURE.length-1,FIXTURE.length-1);
       if(a>=FIXTURE.length)return route.fulfill({status:416,headers:{'content-range':'bytes */'+FIXTURE.length}});
       body=FIXTURE.subarray(a,b+1);status=206;headers['content-range']='bytes '+a+'-'+b+'/'+FIXTURE.length;
      }
      return route.fulfill({status,body,contentType:'video/mp4',headers});
    }
    if(/yandex|metrika|analytics|umami|googletagmanager|google-analytics/i.test(u.hostname))trackerRequests.push(u.hostname);
    return route.abort();
  });
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  const record=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),KEY);
  const id=()=>page.evaluate(()=>window.SanctuaryPlayer?.snapshot().clip);
  const snapshot=()=>page.evaluate(()=>window.SanctuaryPlayer?.snapshot());
  async function ready(n,old){
   await page.waitForFunction(({n,old,key})=>{
     const c=window.SanctuaryPlayer?.snapshot(),v=document.querySelector('video.is-current');
     const stored=JSON.parse(localStorage.getItem(key)||'null');
     return c&&c.clip&&(!old||old!==c.clip)&&!c.pending&&v?.readyState>=2&&!v.paused&&v.currentTime>.05&&
       stored?.active?.shown&&stored.active.index===n;
   },{n,old,key:KEY},{timeout:15000});
   return id();
  }
  async function launch(){
    await page.goto(origin+'/?verify=1',{waitUntil:'domcontentloaded'});
    await page.waitForURL(u=>u.origin===origin&&u.pathname==='/concept/'&&u.searchParams.has('verify'));
  }
  async function next(n,old){
    if(n===20){await page.locator('#freedomContinue').waitFor({state:'visible',timeout:10000});await page.locator('#freedomContinue').click();}
    else {await page.waitForTimeout(175);await page.locator('body').press('ArrowDown');}
    return ready(n,old);
  }
  async function complete(pack){
    await page.waitForTimeout(175);await page.locator('body').press('ArrowDown');
    await page.waitForFunction(({key,pack})=>{const r=JSON.parse(localStorage.getItem(key)||'null');return r?.last===pack&&r.active===null;},{key:KEY,pack},{timeout:10000});
    await page.locator('#fateFinale').waitFor({state:'visible',timeout:15000});
  }
  await launch(); let a=[await ready(0)];
  assert(!a[0].startsWith('b3-'));const aOrder=(await record()).active.order;
  for(let i=1;i<30;i++){
    a.push(await next(i,a.at(-1)));
    if(i===2){
      // Reload after an actual displayed scene; same pack, order, cursor.
      await page.reload({waitUntil:'domcontentloaded'});
      assert.equal(await ready(2),a[2]);
      assert.deepEqual((await record()).active.order,aOrder);
    }
    if(i===19){assert.equal(a.at(-1),'u-37');await page.locator('#freedomChoice').waitFor({state:'visible'});}
    if(i===20)assert((await record()).active.boundaryOpened);
  }
  assert.equal(new Set(a).size,30);await complete('A');
  await launch();let b=[await ready(0)];assert(b[0].startsWith('b3-'));
  for(let i=1;i<30;i++){
    b.push(await next(i,b.at(-1)));
    if(i===19){assert.equal(b.at(-1),'u-37');await page.locator('#freedomChoice').waitFor({state:'visible'});}
  }
  assert.equal(new Set(b).size,30);assert.deepEqual(a.filter(x=>b.includes(x)),['u-37']);
  await complete('B');
  // A deliberate exit from a partially viewed next A consumes A and selects B.
  await launch();let partial=await ready(0);assert(!partial.startsWith('b3-'));
  await next(1,partial);
  await page.locator('body').press('Escape');
  await page.waitForFunction(k=>{const r=JSON.parse(localStorage.getItem(k)||'null');return r?.last==='A'&&!r.active;},KEY);
  await launch();let firstB=await ready(0);assert(firstB.startsWith('b3-'));
  for(let i=1;i<20;i++)firstB=await next(i,firstB);
  assert.equal(firstB,'u-37');
  await page.locator('#freedomWater').click();
  await page.waitForFunction(k=>{const r=JSON.parse(localStorage.getItem(k)||'null');const c=window.SanctuaryPlayer?.snapshot();return r?.last==='B'&&!r.active&&c?.clip&&c.clip!=='u-37';},KEY,{timeout:15000});
  await launch();assert(!(await ready(0)).startsWith('b3-'));
  assert.deepEqual(errors,[]);assert.deepEqual(trackerRequests,[]);
  console.log('B3_BROWSER PASS: two 30-frame passages, exactly one shared anchor, reload, complete, partial exit, branch and fresh entry; no trackers or browser errors.');
 } finally {await browser.close();}
}
run().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
