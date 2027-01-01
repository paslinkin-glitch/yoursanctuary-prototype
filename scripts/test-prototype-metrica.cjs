const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(process.argv[2]||'_site');
const origin='https://prototype.yoursanctuary.ru';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.jpg':'image/jpeg','.m4a':'audio/mp4'};
(async()=>{
const browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{}); 
try {
  async function session(){
    const ctx=await browser.newContext({serviceWorkers:'block'});
    let tags=0, otherMetrics=0;
    await ctx.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.hostname==='mc.yandex.ru'){if(u.pathname==='/metrika/tag.js'){tags++;return route.fulfill({status:200,contentType:'text/javascript',body:'/* intercepted: never send analytics */'});}otherMetrics++;return route.abort();}
      if(u.hostname!=='prototype.yoursanctuary.ru')return route.abort();
      const f=path.resolve(ROOT,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
      if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.abort();
      return route.fulfill({status:200,contentType:mime[path.extname(f)]||'application/octet-stream',path:f});
    });
    const page=await ctx.newPage();
    async function open(url, expected, label){
      const before=tags;
      await page.goto(origin+url,{waitUntil:'domcontentloaded'});
      await page.waitForURL(u=>u.pathname==='/concept/'&&u.searchParams.get('app')==='1',{timeout:10000});
      await page.waitForFunction(()=>document.querySelector('#stage')&&window.SanctuaryPlayer,null,{timeout:10000});
      if(expected)await page.waitForFunction(()=>window.ym?.a?.some(e=>e[0]===115057699&&e[1]==='init'),null,{timeout:4000});
      await page.waitForTimeout(500);
      assert.equal(tags-before,expected?1:0,label+' tag count');
      const init=await page.evaluate(()=>Array.from(window.ym?.a||[]).filter(e=>e[0]===115057699&&e[1]==='init').length);
      assert.equal(init,expected?1:0,label+' counter init');
      assert.equal(otherMetrics,0,'Analytics must not leave test browser');
      if(!url.includes('verify='))assert.equal(new URL(page.url()).searchParams.has('verify'),false,label+' forced verify');
      console.log('PASS',label);
    }
    return {ctx,page,open};
  }
  let a=await session();
  await a.open('/concept/',true,'public entry initializes real counter');
  await a.open('/concept/?verify=1',false,'explicit QA is excluded');
  await a.open('/concept/?internal=1',false,'owner link disables tracking');
  await a.open('/concept/',false,'owner exclusion persists on plain URL');
  await a.open('/concept/?internal=0',true,'owner exclusion can be reset');
  await a.ctx.close();
  let b=await session();
  await b.open('/?verify=1',false,'root preserves QA flag and opens current prototype');
  await b.open('/?utm_source=qa-test',true,'root opens current prototype for ordinary traffic');
  assert.equal(new URL(b.page.url()).searchParams.get('utm_source'),'qa-test','campaign preserved');
  await b.ctx.close();
  let c=await session();
  await c.ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=> '1'}));
  await c.open('/concept/',false,'DNT is respected');
  await c.ctx.close();
}finally{await browser.close();}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
