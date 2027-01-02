const {chromium,devices}=require('playwright');
const fs=require('fs'),assert=require('assert/strict');
const expectedCatalogVersion=process.env.LEGACY==='1'?'250-c':(process.env.CATALOG_VERSION||'concept-long-r3');
const name=process.env.CASE||'concept-desktop', phone=process.env.VIEWPORT==='phone', route=process.env.ROUTE||'continue';
const kbps=Number(process.env.KBPS||30000),latency=Number(process.env.LATENCY||25),cpu=Number(process.env.CPU||1);
const result={name,route,kbps,latency,cpu,steps:[],errors:[],http:[],checks:{}};
const stageVideo=()=>document.querySelector('video.is-current');
async function main(){
  const browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? {executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']} : {});
  try{
    const ctx=await browser.newContext(phone?{...devices['Pixel 7'],serviceWorkers:'allow'}:{viewport:{width:1366,height:768},serviceWorkers:'allow'});
    let metrikaRequests=0;await ctx.route('https://mc.yandex.ru/**',route=>{metrikaRequests++;return route.abort();});
    const testEntry = new URL(process.env.ENTRY || 'http://127.0.0.1:8765/concept/');
    assert(['127.0.0.1','localhost'].includes(testEntry.hostname),'Regression must use local server');
    await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===testEntry.origin||u.origin==='https://s3.twcstorage.ru'&&u.pathname.startsWith('/digital-sanctuary/'))return r.continue();if(/yandex|metrika|analytics|umami|googletagmanager/i.test(u.hostname))metrikaRequests++;return r.abort();});
    const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput:Math.round(kbps*1000/8),uploadThroughput:Math.round(kbps*1000/32),connectionType:kbps<=3000?'cellular4g':'wifi'});
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
    p.on('pageerror',e=>result.errors.push(String(e)));
    p.on('response',r=>{if(r.status()>=400&&/^(https:\/\/)?(?:prototype\.yoursanctuary\.ru|paslinkin-glitch\.github\.io|s3\.twcstorage\.ru|yoursanctuary\.ru)\//.test(r.url()))result.http.push({status:r.status(),url:r.url()});});
    await p.addInitScript(()=>{
      window.__qa={samples:0,blank:0,blankMax:0,blankSince:0,share:null};
      Object.defineProperty(navigator,'share',{configurable:true,value:async payload=>{window.__qa.share={files:(payload.files||[]).map(f=>({name:f.name,type:f.type,size:f.size}))};}});
      Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
      const frame=()=>{
        if(document.body?.classList.contains('is-inside')&&!document.body.classList.contains('is-finale-open')){
          const q=window.__qa;q.samples++;
          const sp=document.querySelector('#bootSplash');
          const covered=sp&&getComputedStyle(sp).visibility!=='hidden'&&Number(getComputedStyle(sp).opacity)>.03;
          const error=document.querySelector('#sceneError');
          const errorVisible=error&&!error.hidden;
          const shown=[...document.querySelectorAll('.video-slots video')].some(v=>v.readyState>=2&&Number(getComputedStyle(v).opacity)>.02);
          if(!covered&&!shown&&!errorVisible){q.blank++;if(!q.blankSince)q.blankSince=performance.now();q.blankMax=Math.max(q.blankMax,performance.now()-q.blankSince);}
          else q.blankSince=0;
        }
        requestAnimationFrame(frame);
      };requestAnimationFrame(frame);
    });
    const entry=new URL(testEntry.href);entry.searchParams.set('verify','1');
    if(process.env.B3_REAL==='1')await p.addInitScript(()=>{
      if(location.hostname==='127.0.0.1'||location.hostname==='localhost'){
        const k='ys-concept:v1:freedom.b3.session.v1';
        if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({v:1,last:'A',active:null}));
      }
    });
    const started=Date.now();
    const response=await p.goto(entry.href,{waitUntil:'domcontentloaded',timeout:45000});
    assert(response.ok(),'Entry not available');
    await p.waitForURL(u=>u.pathname.includes(process.env.LEGACY==='1'?'/release-candidate/':'/concept/')&&u.searchParams.get('verify')==='1',{timeout:45000});
    assert((new URL(p.url())).searchParams.get('verify')==='1','Analytics isolation missing');
    await p.waitForFunction(v=>document.querySelector('script[src*="freedom-v2.js?v='+v+'"]'),expectedCatalogVersion,{timeout:30000});
    result.checks.isolatedConcept=true;
    function state(){return p.evaluate(()=>{const v=document.querySelector('video.is-current');return {src:v?.currentSrc,ready:v?.readyState,playing:!!v&&!v.paused,t:v?.currentTime,opacity:v?Number(getComputedStyle(v).opacity):0,quality:document.querySelector('#stage')?.dataset.quality,choice:!document.querySelector('#freedomChoice')?.hidden,audio:window.SanctuaryAudio?.snapshot?.()};});}
    async function ready(old,limit=35000){
      await p.waitForFunction(old=>{const v=document.querySelector('video.is-current');return v&&v.currentSrc&&v.currentSrc!==old&&v.readyState>=2&&!v.paused&&v.currentTime>.05&&Number(getComputedStyle(v).opacity)>.95;},old,{timeout:limit});
      return state();
    }
    let current=await ready('',45000);result.firstFrameMs=Date.now()-started;result.firstAudio=current.audio;
    result.checks.version=expectedCatalogVersion;
    result.layout=await p.evaluate(()=>{const b=document.querySelector('#stage').getBoundingClientRect();return {width:b.width,height:b.height,x:b.x,y:b.y,vw:innerWidth,vh:innerHeight,scroll:document.documentElement.scrollWidth};});
    const l=result.layout,expected=phone?l.vw:Math.min(l.vw,l.vh*9/16);
    assert(Math.abs(l.width-expected)<3&&Math.abs(l.height-l.vh)<3&&Math.abs(l.x-(l.vw-expected)/2)<3&&l.scroll<=l.vw+2,'Stage adaptive geometry wrong: '+JSON.stringify(l));
    result.checks.adaptive=true;
    if(await p.locator('#stageHoldHint').isVisible()){
      await p.locator('#stageHoldHint').click();
      await p.waitForFunction(()=>document.querySelector('video.is-current')?.paused,null,{timeout:10000});
      await p.locator('#stageHoldHint').click();
      await p.waitForFunction(()=>!document.querySelector('video.is-current')?.paused,null,{timeout:10000});
      result.checks.pauseResume=true;
    }
    async function swipe(){
      if(!phone){await p.locator('body').press('ArrowDown');return;}
      const {width,height}=p.viewportSize(),x=Math.round(width*.5),y=Math.round(height*.76),delta=Math.round(height*.42);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      for(let i=1;i<=6;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-Math.round(delta*i/6)}]});}
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    function record(clip,index,part,ms){
      if(process.env.B3_REAL==='1'&&part==='freedom'){
        if(index===20)assert(clip.src.includes('choice20-photo'),'B3 shared anchor missing');
        else assert(clip.src.startsWith('https://s3.twcstorage.ru/digital-sanctuary/prototype/freedom-b3-20270102/b3-'),'Not a B3 clip: '+clip.src);
      }
      assert(clip.src.startsWith('https://s3.twcstorage.ru/')||process.env.LOCAL_MEDIA==='1','Non-S3 scene: '+clip.src);result.steps.push({part,index,ms,src:clip.src,quality:clip.quality,ready:clip.ready,audioPlaying:!!clip.audio?.playing});}
    const scoreEnabled = await p.evaluate(()=>Boolean(window.YSEpisodeScore?.active()));
    let scoreHistory=[];
    async function checkScore(i) {
      if(!scoreEnabled)return;
      const expected=await p.evaluate(i=>window.YSEpisodeScore.track(i),i);
      assert(expected.startsWith('episode_'),'Missing scene score mapping');
      await p.waitForFunction(expected=>window.SanctuaryAudio?.snapshot?.().music===expected&&window.SanctuaryAudio?.snapshot?.().playing,expected,{timeout:15000});
      const snap=await p.evaluate(()=>window.SanctuaryAudio.snapshot());
      if(i%5!==1&&scoreHistory.length)assert.equal(snap.music,scoreHistory.at(-1).music,'Changed track within episode');
      scoreHistory.push({i,music:snap.music,offset:snap.offset});
      result.checks.scoreHistory=scoreHistory;
    }
    if(scoreEnabled){await p.locator('body').click({position:{x:3,y:3}});await checkScore(1);}
    record(current,1,'freedom',result.firstFrameMs);
    let freedomCount=route==='continue'?30:20;let seen=new Set([current.src]);
    for(let i=2;i<=freedomCount;i++){
      if(i===21){
        await p.locator('#freedomChoice').waitFor({state:'visible',timeout:20000});result.checks.choiceAt20=true;
        const t=Date.now();await p.locator('#freedomContinue').click();current=await ready(current.src);record(current,i,'freedom',Date.now()-t);
      }else{
        const t=Date.now();await swipe();current=await ready(current.src);record(current,i,'freedom',Date.now()-t);
      }
      await checkScore(i);
      assert(!seen.has(current.src),'Repeated scene in one session');seen.add(current.src);if(i===20)assert(current.src.includes('choice20-photo'),'Wrong protected scene 20');
      if(i===3){
        try{await p.waitForFunction(()=>window.SanctuaryAudio?.snapshot?.().playing,null,{timeout:8000});}catch(_){}
        result.audioAfterSwipe=(await state()).audio;
      }
    }
    result.checks.uniqueFreedom=seen.size;
    if(scoreEnabled&&route==='continue'){assert.equal(new Set(scoreHistory.map(s=>s.music)).size,6);result.checks.sixEpisodeScores=true;}
    if(route!=='continue'){
      await p.locator('#freedomChoice').waitFor({state:'visible',timeout:20000});result.checks.choiceAt20=true;
      const t=Date.now();await p.locator(route==='journey'?'#freedomWater':'#freedomMountain').click();
      current=await ready(current.src,45000);record(current,1,route,Date.now()-t);
      const narration=process.env.STORY_TEXT==='1'?JSON.parse(fs.readFileSync('story-copy.json','utf8'))[route]:null;
      const captions=[];
      async function checkStoryText(i){
        if(!narration)return;
        const wanted=narration[i-1][0];
        await p.waitForFunction(t=>document.querySelector('#captionText')?.textContent===t,wanted,{timeout:10000});
        await p.waitForFunction(()=>document.querySelector('#caption')?.classList.contains('is-visible'),null,{timeout:10000});
        const rendered=await p.evaluate(()=>{let a=document.querySelector('#caption'),b=document.querySelector('#captionText');return {text:b.textContent,width:b.getBoundingClientRect().width,available:a.clientWidth,font:parseFloat(getComputedStyle(b).fontSize)}});
        assert(rendered.width<=rendered.available+1&&rendered.font>=16,'caption clipping or too small: '+JSON.stringify(rendered));
        captions.push(rendered);
      }
      const storyMusic=[];async function checkStoryScore(i){
        if(process.env.STORY_SCORE!=='1')return;
        const key='story_'+route+'_'+String(i<=2?1:2+Math.floor((i-3)/3)).padStart(2,'0');
        await p.waitForFunction(k=>{const s=window.SanctuaryAudio?.snapshot?.();return s?.music===k&&s.playing&&s.offset>.08},key,{timeout:20000});
        const snap=await p.evaluate(()=>window.SanctuaryAudio.snapshot());
        const previous=storyMusic.at(-1);
        if(previous?.music===snap.music)assert(snap.offset>=previous.offset-.15,'story music restarted in an episode');
        storyMusic.push({scene:i,music:snap.music,offset:snap.offset});
      }
      await checkStoryText(1);await checkStoryScore(1);
      for(let i=2;i<=20;i++){const t=Date.now();await swipe();current=await ready(current.src);record(current,i,route,Date.now()-t);await checkStoryText(i);await checkStoryScore(i);}
      if(narration){assert.equal(captions.length,20);result.checks.captions=captions;}
      if(process.env.STORY_SCORE==='1'){assert.equal(new Set(storyMusic.map(x=>x.music)).size,7);result.checks.storyMusic=storyMusic;}
      result.checks.otherStoryCount=20;
    }
    await swipe();
    const finale=route==='continue'?'#fateFinale':'#finale',card=route==='continue'?'#fateCard':'#storyCard',share=route==='continue'?'#fateSaveBtn':'#storySaveBtn';
    await p.locator(finale).waitFor({state:'visible',timeout:30000});
    await p.locator(share).waitFor({state:'visible',timeout:30000});
    await p.waitForFunction(sel=>!document.querySelector(sel)?.disabled,share,{timeout:30000});
    const canvas=await p.locator(card).evaluate(c=>{const ctx=c.getContext('2d'),pixels=ctx.getImageData(0,0,c.width,c.height).data;let colors=new Set();for(let i=0;i<pixels.length;i+=4000){if(pixels[i+3])colors.add([pixels[i],pixels[i+1],pixels[i+2]].join(','));}return{w:c.width,h:c.height,colors:colors.size};});
    assert(canvas.w===1080&&canvas.h===1350&&canvas.colors>10,'Card blank or incomplete: '+JSON.stringify(canvas));result.card=canvas;
    if(route==='continue')assert((await p.locator('#fateFinaleKicker').innerText()).includes('30 ИЗ 30'),'Wrong finale count');
    await p.locator(share).click();await p.waitForFunction(()=>window.__qa.share?.files?.length===1,null,{timeout:15000});result.shared=await p.evaluate(()=>window.__qa.share);
    assert(result.shared.files[0].type==='image/png'&&result.shared.files[0].size>10000,'Share payload is not a rendered PNG');
    result.checks.finale=true;result.checks.pngShare=true;
    result.monitor=await p.evaluate(()=>window.__qa);
    result.qualityCounts=result.steps.reduce((a,x)=>(a[x.quality||'?']=(a[x.quality||'?']||0)+1,a),{});
    result.maxTransitionMs=Math.max(...result.steps.slice(1).map(x=>x.ms));
    result.checks.slowestTransitions=result.steps.slice(1).sort((a,b)=>b.ms-a.ms).slice(0,4).map(x=>({part:x.part,index:x.index,ms:x.ms}));
    assert(result.errors.length===0,'Unhandled browser JS errors');
    assert(result.monitor.blankMax<=500,'Uncovered video gap longer than 500 ms: '+result.monitor.blankMax);
    if(kbps<=3000)assert((result.qualityCounts['720']||0)>0,'No 720p adaptation on constrained network');
    if(kbps<=1500){assert(result.firstFrameMs<=12000,'Slow network first frame >12s');assert(result.maxTransitionMs<=9000,'Slow network transition >9s');}
    assert.equal(metrikaRequests,0,'QA must never initialize Metrika');
    result.checks.noMetrika=true;
    result.passed=true;
  }finally{await browser.close();}}
main().catch(e=>{result.passed=false;result.failure=String(e?.stack||e);process.exitCode=1;}).finally(()=>{fs.writeFileSync(process.env.RESULT||'concept-e2e-result.json',JSON.stringify(result,null,2));console.log('RESULT '+JSON.stringify({name:result.name,passed:result.passed,firstFrameMs:result.firstFrameMs,maxTransitionMs:result.maxTransitionMs,sceneCount:result.steps.length,quality:result.qualityCounts,layout:result.layout,checks:result.checks,card:result.card,monitor:result.monitor,firstAudio:result.firstAudio?.playing,audioAfterSwipe:result.audioAfterSwipe?.playing,http:result.http,errors:result.errors,failure:result.failure}));});

