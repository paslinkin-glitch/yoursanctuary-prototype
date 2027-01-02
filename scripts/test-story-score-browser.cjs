const {chromium,devices}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const site=path.resolve(process.argv[2]||'_site');
const hits=[];
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/concept/audio-qa'){
  res.setHeader('Content-Type','text/html');res.end('<button id="start" onclick="SanctuaryAudio.unlock();SanctuaryAudio.play(1)">START</button><script src="./audio.js"></script>');return;
 }
 const file=path.resolve(site,'.'+u.pathname);
 if(!file.startsWith(site+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 const stat=fs.statSync(file), mime=file.endsWith('.m4a')?'audio/mp4':file.endsWith('.js')?'text/javascript':'application/octet-stream';
 const range=req.headers.range;if(file.endsWith('.m4a'))hits.push({path:u.pathname,range:range||''});
 if(range){const [,a,b]=/bytes=(\d+)-(\d*)/.exec(range)||[]; if(a===undefined){res.writeHead(416);res.end();return} const start=+a,end=b?Math.min(+b,stat.size-1):stat.size-1;res.writeHead(206,{'Content-Type':mime,'Content-Length':end-start+1,'Content-Range':`bytes ${start}-${end}/${stat.size}`,'Accept-Ranges':'bytes'});fs.createReadStream(file,{start,end}).pipe(res)}
 else{res.writeHead(200,{'Content-Type':mime,'Content-Length':stat.size,'Accept-Ranges':'bytes'});fs.createReadStream(file).pipe(res)}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']}:{args:['--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'block'});const port=server.address().port, origin='http://127.0.0.1:'+port;
  let blocked=0;await ctx.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();blocked++;return r.abort()});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const cdp=await ctx.newCDPSession(page);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:187500,uploadThroughput:50000,connectionType:'cellular3g'});
  await page.goto(origin+'/concept/audio-qa?verify=1');await page.locator('#start').click();
  const expected=(route,scene)=>'story_'+route+'_'+String(scene<=2?1:2+Math.floor((scene-3)/3)).padStart(2,'0');
  const snap=()=>page.evaluate(()=>SanctuaryAudio.snapshot());
  const wait=(key)=>page.waitForFunction(k=>{const s=SanctuaryAudio.snapshot();return s.music===k&&s.playing&&s.offset>.08},key,{timeout:20000});
  for(const route of ['journey','stars']){
   if(route!=='journey'){await page.evaluate(r=>{SanctuaryAudio.setRoute(r);SanctuaryAudio.play(1)},route)}
   const seen=[];
   for(let i=1;i<=20;i++){
    const key=expected(route,i),before=await snap();
    await page.evaluate(n=>SanctuaryAudio.play(n),i);await wait(key);
    const now=await snap();assert.equal(now.route,route);assert.equal(now.scene,i);assert.equal(now.music,key);
    if(before.music===key)assert(now.offset>=before.offset-.12,'same episode music restarted');
    seen.push(now.music);
    if(i<20)await page.evaluate(n=>SanctuaryAudio.warm(n),i+1);
   }
   assert.equal(new Set(seen).size,7);
   await page.evaluate(()=>SanctuaryAudio.play(17));await wait(expected(route,17));
   await page.evaluate(()=>SanctuaryAudio.play(18));await wait(expected(route,18));
   await page.waitForFunction(key=>SanctuaryAudio.snapshot().voices.filter(x=>x.endsWith(':live')).every(x=>x===key+':live'),expected(route,18),{timeout:7000});
   console.log('PASS',route,'20 scenes, seven scores, continuity, reverse and completed crossfade');
  }
  assert.equal(blocked,0);assert.deepEqual(errors,[]);
  assert.equal(new Set(hits.map(x=>x.path)).size,14,'all music files fetched');
  console.log('PASS all 14 real AAC media at 1.5 Mbit/s, no external requests; range requests:',hits.filter(x=>x.range).length);
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
