const {chromium,devices}=require('playwright'),assert=require('node:assert/strict');
const mode=process.env.MODE||'warm',base=process.env.ENTRY||'http://127.0.0.1:8765/concept/';
(async()=>{
 const browser=await chromium.launch();
 try{
  const ctx=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'allow'});let metrics=0,errors=[];
  await ctx.route('https://mc.yandex.ru/**',r=>{metrics++;return r.abort()});
  const local=new URL(base);assert(['127.0.0.1','localhost'].includes(local.hostname),'Regression must use local server');
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===local.origin||u.origin==='https://s3.twcstorage.ru'&&u.pathname.startsWith('/digital-sanctuary/'))return r.continue();if(/yandex|metrika|analytics|umami|googletagmanager/i.test(u.hostname))metrics++;return r.abort();});
  const cold=mode==='cold',kbps=cold?3000:mode==='weak'?1500:8000,latency=mode==='weak'?150:75;
  await ctx.addInitScript(({cold,kbps,latency})=>{
   // Explicitly model cellular because Chrome often omits connection.type.
   Object.defineProperty(navigator,'connection',{configurable:true,get:()=>({type:'cellular',effectiveType:'4g',downlink:kbps/1000,rtt:latency,saveData:cold})});
  },{cold,kbps,latency});
  const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p);
  await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput:kbps*125,uploadThroughput:kbps*31,connectionType:'cellular4g'});
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:2});p.on('pageerror',e=>errors.push(String(e)));
  const u=new URL(base);u.searchParams.set('verify','1');
  await p.goto(u.href,{waitUntil:'domcontentloaded',timeout:45000});
  await p.waitForFunction(()=>{const v=document.querySelector('video.is-current');return v&&v.readyState>=2&&!v.paused&&v.currentTime>.05},null,{timeout:45000});
  const state=()=>p.evaluate(()=>({stats:window.SanctuaryPlayer.stats(),snap:window.SanctuaryPlayer.snapshot(),counter:document.querySelector('#stageCounterCurrent')?.textContent,notice:!document.querySelector('#stageLoadingNotice').hidden,hint:!document.querySelector('#stageHint').hidden,learned:localStorage.getItem('ys-concept:v1:sanctuary.hint.learned.v2')}));
  async function swipe(direction=1){const{width,height}=p.viewportSize(),x=Math.round(width*.5),y=Math.round(height*.74),d=Math.round(height*.36);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-direction*Math.round(d*i/5)}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  await p.waitForFunction(()=>!document.querySelector('#stageHint').hidden,null,{timeout:10000});
  const initial=await state(),expected=initial.snap.following;assert(expected,'missing next clip');
  if(!cold){
   // On the cellular profiles, HAVE_FUTURE_DATA (=3) alone does not satisfy
   // the unchanged r5 player's startupReady: it also needs .6 s of decoded
   // media ahead or a complete buffer. Assert actual startup readiness and
   // stable current playback before calling the spare "prepared".
   await p.waitForFunction(expected=>{
     const q=window.SanctuaryPlayer.stats(),s=window.SanctuaryPlayer.snapshot();
     const v=s.next&&document.getElementById(s.next.id), current=s.current&&document.getElementById(s.current.id);
     if(!v||!current||q.warmStarts<=0||q.pending||q.warm!==expected||s.next.outgoing||v.readyState<2)return false;
     function ahead(video){const at=Number(video.currentTime)||0;for(let i=0;i<video.buffered.length;i++)if(video.buffered.start(i)<=at+.05&&video.buffered.end(i)>=at)return Math.max(0,video.buffered.end(i)-at);return 0;}
     function fullyBuffered(video){const total=Number(video.duration)||0;if(total<=0)return false;for(let i=0;i<video.buffered.length;i++)if(video.buffered.start(i)<=.15&&video.buffered.end(i)>=total-.15)return true;return false;}
     const n=ahead(v),total=Number(v.duration)||0;
     return fullyBuffered(current)&&!current.paused&&(v.readyState>=4||n>=.6||total>0&&v.currentTime+n>=total-.05);
   },expected,{timeout:45000});
   const warmed=await state();assert.equal(warmed.snap.clip,initial.snap.clip);assert(warmed.hint,'hint disappeared before learning');
   console.log('STREAM_PREPARED '+JSON.stringify({mode,expected,before:warmed}));
   const t=Date.now();await swipe();await p.waitForFunction(expected=>{let s=window.SanctuaryPlayer.snapshot();return s.clip===expected&&!s.pending&&s.current?.time>.05},expected,{timeout:15000});
   const aft=await state();const transitionMs=Date.now()-t;
   console.log('STREAM_HANDOFF '+JSON.stringify({mode,expected,transitionMs,before:warmed,after:aft}));
   assert(aft.stats.warmHits>warmed.stats.warmHits,'prepared slot not reused');assert.equal(aft.learned,'1');assert.equal(aft.notice,false);assert.equal(aft.hint,false);
   await p.waitForTimeout(160);await swipe(-1);
   await p.waitForFunction(id=>{let s=window.SanctuaryPlayer.snapshot();return s.clip===id&&!s.pending&&s.current?.time>.05},initial.snap.clip,{timeout:30000});
   console.log('STREAM_RESULT '+JSON.stringify({mode,kbps,transitionMs,before:warmed.stats,after:aft.stats,expected,actual:aft.snap.clip,reverse:(await state()).snap.clip===initial.snap.clip}));
  }else{
   await p.waitForTimeout(4100);assert((await state()).hint,'hint expired before swipe');assert.equal((await state()).learned,null);
   await swipe();const first=await state();assert.equal(first.snap.clip,expected);
   // Repeat gestures while a cold load is pending; never skip or restart.
   if(first.stats.pending){assert(first.notice,'missing loading feedback');await swipe();await swipe();const repeated=await state();assert.equal(repeated.snap.clip,expected,'repeated swipe skipped target');assert.equal(repeated.stats.loads,first.stats.loads,'repeated swipe restarted media load');}
   await p.waitForFunction(expected=>{const s=window.SanctuaryPlayer.snapshot();return s.clip===expected&&!s.pending&&s.current?.time>.05},expected,{timeout:30000});
   const aft=await state();assert.equal(aft.notice,false);assert.equal(aft.learned,'1');assert.equal(aft.stats.warmStarts,0,'data saver must not prewarm');
   console.log('STREAM_RESULT '+JSON.stringify({mode,kbps,first,aft}));
  }
  assert.deepEqual(errors,[]);assert.equal(metrics,0);
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});

