const assert = require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const cp = path.resolve(process.argv[2] || '_site','concept');
const KEY='freedom.b3.session.v1';
const roles=['persona','shadow','trickster','anima_animus','self'];
const groups=['order','container','presence','threshold','element','time'];
function storage(initial={}) { const map=new Map(Object.entries(initial)); return {getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),dump:()=>Object.fromEntries(map)}; }
function unavailable(){return{getItem:()=>{throw Error('blocked')},setItem:()=>{throw Error('blocked')}};}
function runtime(){const w={}; const ctx=vm.createContext({window:w, location:new URL('http://localhost:8765/concept/?freedomV2=1'),URL,URLSearchParams,Set,Math,Object,Number,JSON});for(const s of ['freedom-v2.js','episode-score.js'])vm.runInContext(fs.readFileSync(path.join(cp,s),'utf8'),ctx);return w}
function src(c){return c.sourceId||c.id;}
function build(w,st,random=Math.random){return w.YSFreedomV2.build([],src,random,st);}
function ids(c){return Array.from(c,x=>x.id);}
function isB(c){return ids(c).some(id=>id=== 'b3-01');}
function check(c,w){assert.equal(c.length,30);assert.equal(new Set(ids(c)).size,30);assert.equal(c[19].id,'u-37');const seen=new Set();for(let i=0;i<30;i+=5){const ep=groups[Math.floor((c[i].order-1)/5)];seen.add(ep);for(let j=0;j<5;j++){assert.equal(c[i+j].archetype,roles[j]);assert.equal(w.YSEpisodeScore.track(i+j+1),'episode_'+ep);}}assert.equal(seen.size,6);}
function ready(w,c,n){return w.YSFreedomV2.ready(n,c[n].id);}
function finish(w,kind){return w.YSFreedomV2.finish(kind);}
function resume(w){return JSON.parse(JSON.stringify(w.YSFreedomV2.resume()));}
function assertDifferent(a,b){assert.equal(new Set(ids(a).filter(x=>ids(b).includes(x))).size,1);assert.equal(ids(a).filter(x=>ids(b).includes(x))[0],'u-37');}
const tests=[];
function test(name,f){tests.push([name,f]);}
test('fresh build and technical retry are stable without advancing history',()=>{
  const st=storage(), w=runtime(), a=build(w,st,()=>0.03);check(a,w);assert(!isB(a));
  assert.deepEqual(ids(build(w,st,()=>.87)),ids(a));
  assert.deepEqual(resume(w),{index:0,maxSeen:0,boundaryOpened:false});
  assert.equal(finish(w,'exit'),false,'empty session is not consumed');
  assert.deepEqual(ids(build(runtime(),st,()=>.9)),ids(a));
});
test('reload resumes actual ready cursor and identical episode order',()=>{
  const st=storage();let w=runtime(),a=build(w,st,()=>.21);
  assert.equal(ready(w,a,0),true);assert.equal(ready(w,a,1),true);assert.equal(ready(w,a,2),true);
  assert.equal(w.YSFreedomV2.ready(3,'incorrect'),false);
  w=runtime();const after=build(w,st,()=>.93);assert.deepEqual(ids(after),ids(a));check(after,w);
  assert.deepEqual(resume(w),{index:2,maxSeen:2,boundaryOpened:false});
  // A reverse swipe stores the actual frame, not max progress or following preload.
  assert.equal(ready(w,after,1),true);w=runtime();assert.deepEqual(ids(build(w,st,()=>.99)),ids(a));
  assert.deepEqual(resume(w),{index:1,maxSeen:2,boundaryOpened:false});
});
test('explicit exit of viewed pack rotates A/B, partial branch rotates back',()=>{
  const st=storage();let w=runtime(),a=build(w,st);check(a,w);assert(!isB(a));
  assert.equal(ready(w,a,0),true);assert.equal(finish(w,'exit'),true);
  w=runtime();let b=build(w,st);check(b,w);assert(isB(b),'B must be next');assertDifferent(a,b);
  assert.equal(ready(w,b,0),true);assert.equal(finish(w,'branch'),true);
  w=runtime();let c=build(w,st);check(c,w);assert(!isB(c));assertDifferent(b,c);
});
test('completion requires a genuinely displayed boundary and final frame; new session rotates',()=>{
  const st=storage();let w=runtime(), a=build(w,st);
  assert.equal(finish(w,'complete'),false);
  for(let n=0;n<20;n++)assert.equal(ready(w,a,n),true);
  assert.equal(w.YSFreedomV2.openBoundary(),true);
  w=runtime();let resumed=build(w,st);assert.deepEqual(ids(resumed),ids(a));
  assert.deepEqual(resume(w),{index:19,maxSeen:19,boundaryOpened:true});
  for(let n=20;n<30;n++)assert.equal(ready(w,resumed,n),true);
  assert.equal(finish(w,'complete'),true);
  assert.equal(finish(w,'complete'),false); // duplicate event must not consume next pack
  w=runtime();const b=build(w,st);check(b,w);assert(isB(b));assertDifferent(a,b);
});
test('storage disabled remains usable in process and no false history from preloads',()=>{
  const st=unavailable();const w=runtime();let a=build(w,st,()=>.13);check(a,w);
  assert.equal(finish(w,'exit'),false);assert.deepEqual(ids(build(w,st,()=>.9)),ids(a));
  assert.equal(ready(w,a,0),true);assert.equal(finish(w,'exit'),true);
  const b=build(w,st);check(b,w);assert(isB(b));assertDifferent(a,b);
});
test('skip a failed frame records only the next displayed frame and choice skip persists',()=>{
  const st=storage();let w=runtime(),a=build(w,st);assert.equal(ready(w,a,0),true);
  assert.equal(ready(w,a,2),false,'no unauthorized jump across failed frame');
  assert.equal(w.YSFreedomV2.skipFailed(1,a[1].id),true);
  assert.equal(ready(w,a,2),true); // scene #2 failed, user explicitly skipped it
  for(let i=3;i<19;i++)assert.equal(ready(w,a,i),true);
  assert.equal(w.YSFreedomV2.skipFailed(19,a[19].id),true);
  assert.equal(w.YSFreedomV2.openBoundary(19),true); // existing UI skip on unavailable choice
  assert.equal(ready(w,a,20),true);
  w=runtime();assert.deepEqual(ids(build(w,st)),ids(a));
  assert.deepEqual(resume(w),{index:20,maxSeen:20,boundaryOpened:true});
});
test('first video may fail and be explicitly skipped; only real second frame consumes pack',()=>{
  const st=storage();let w=runtime(),a=build(w,st);
  assert.equal(ready(w,a,1),false);
  assert.equal(w.YSFreedomV2.skipFailed(0,a[0].id),true);
  assert.equal(finish(w,'exit'),false,'skip alone cannot consume pack');
  assert.equal(ready(w,a,1),true);
  assert.deepEqual(resume(w),{index:1,maxSeen:1,boundaryOpened:false});
  assert.equal(finish(w,'exit'),true);
  w=runtime();assert(isB(build(w,st)));
});
test('invalid JSON is recoverable and still persists future history',()=>{
  const st=storage({[KEY]:'broken JSON'});let w=runtime(),a=build(w,st);
  assert.equal(ready(w,a,0),true);assert.equal(finish(w,'exit'),true);
  w=runtime();assert(isB(build(w,st)),'must repair corrupted stored record; not permanently disable it');
});
test('corrupt history safely creates valid fresh A',()=>{
  const st=storage({[KEY]:'{"v":1,"last":"A","active":{"pack":"B","order":["nonsense"],"index":99,"shown":true}}'});
  const w=runtime(),a=build(w,st);check(a,w);assert(!isB(a));assert.deepEqual(resume(w),{index:0,maxSeen:0,boundaryOpened:false});
});
if(process.argv.includes('--fallback')) {
 const st=storage(),w=runtime(),a=build(w,st);check(a,w);assert(!isB(a));
 assert.equal(ready(w,a,0),true);assert.equal(finish(w,'exit'),true);
 const again=runtime(),b=build(again,st);check(b,again);assert(!isB(b),'absent B must retain safe A');
 console.log('PASS missing manifest fallback: A remains playable');process.exit(0);
}
let failed=0;for(const [name,f] of tests){try{f();console.log('PASS',name)}catch(e){failed++;console.error('FAIL',name,e.message)}}
if(failed)process.exitCode=1;console.log('B3',tests.length-failed,'passed,',failed,'failed');
