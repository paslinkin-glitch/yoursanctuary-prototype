const {chromium,devices}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
const copy=JSON.parse(fs.readFileSync('story-copy.json','utf8'));
const entry='http://127.0.0.1:8765/concept/';
(async()=>{
 const browser=await chromium.launch();
 try{
 for(const screen of [{w:320,h:690},{w:360,h:780},{w:412,h:839},{w:1366,h:768}]){
  const ctx=await browser.newContext({viewport:{width:screen.w,height:screen.h},isMobile:screen.w<500,hasTouch:screen.w<500,serviceWorkers:'block'});
  const page=await ctx.newPage();
  await ctx.route('**/*',r=>{let u=new URL(r.request().url());return u.origin==='http://127.0.0.1:8765'?r.continue():r.abort()});
  // The actual CSS/HUD markup and font; app code is not needed for this static layout check.
  await page.route(entry+'text-layout',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./style.css"></head><body class="is-inside"><section id="stage" class="stage"><div class="hud" id="hud"><div class="stage-bottom"><div class="stage-caption-row"><p id="caption" class="caption is-visible"><span id="captionText"></span></p></div></div></div></section></body></html>'}));
  await page.goto(entry+'text-layout');
  await page.evaluate(()=>document.fonts.load('300 18px "YS Story Helvetica"','Я думал, что быстро вернусь'));
  const result=await page.evaluate(items=>{
   const box=document.getElementById('caption'),text=document.getElementById('captionText');
   let min=100,maxRatio=0,wide=[];
   for(const s of items){text.textContent=s;text.style.fontSize='';let base=parseFloat(getComputedStyle(text).fontSize),available=box.clientWidth;
    let w=text.getBoundingClientRect().width;
    maxRatio=Math.max(maxRatio,w/available);
    if(w>available-2&&base>0){text.style.fontSize=Math.floor(base*(available-2)/w*100)/100+'px';}
    let final=parseFloat(getComputedStyle(text).fontSize),finalW=text.getBoundingClientRect().width;
    min=Math.min(min,final);if(finalW>available+.5||!Number.isFinite(final)||available<100)wide.push({s,available,finalW,final});
   }return {min,maxRatio,wide,width:box.clientWidth};
  },[...copy.journey,...copy.stars].flat());
  assert.deepEqual(result.wide,[]);assert(result.min>=16,'caption shrunk below 16px: '+JSON.stringify(result));console.log('PASS',screen.w,screen.h,result);
  await ctx.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
