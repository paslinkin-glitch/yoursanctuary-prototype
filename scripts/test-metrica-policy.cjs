const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const site=path.resolve(process.argv[2]||'_site');
const p=path.join(site,'concept');
const app=fs.readFileSync(path.join(p,'app.js'),'utf8');
const policy=app.slice(app.indexOf('  function attachAnalytics()'),app.indexOf('  function attachServiceWorker()'));
assert(policy.includes('attachMetrika'));
const storage=new Map();
function check(url, expected, label, privacy={}){
 let hits=0; const ctx={location:new URL(url),URLSearchParams,navigator:privacy,window:{},pendingAnalytics:[],analyticsEnabled:false,document:{addEventListener(){}},samplePlayback(){},attachMetrika(){hits++},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}};
 ctx.window.localStorage=ctx.localStorage;
 vm.runInNewContext(policy+'\nattachAnalytics();',ctx);
 assert.equal(hits,expected,label);
 console.log('PASS',label);
}
const base='https://prototype.yoursanctuary.ru/concept/';
check(base,1,'normal prototype');
check(base+'?verify=1',0,'QA');
check(base+'?internal=1',0,'owner opt-out');
check(base,0,'owner persists');
check(base+'?internal=0',1,'owner reset');
check(base,1,'ordinary after reset');
check(base,0,'do not track',{doNotTrack:'1'});
check(base,0,'global privacy control',{globalPrivacyControl:true});
check('https://not-the-prototype.example/concept/',0,'unknown host disabled');
const html=fs.readFileSync(path.join(p,'index.html'),'utf8');
const entry=html.match(/<script id="ys-static-entry">([\s\S]*?)<\/script>/)[1];
function next(u){let result;const loc=new URL(u);loc.replace=x=>result=x;vm.runInNewContext(entry,{URL,location:loc});return new URL(result||u);}
assert.equal(next(base).searchParams.has('verify'),false,'public redirect does not force QA flag');
assert.equal(next(base+'?verify=1').searchParams.get('verify'),'1','explicit QA preserved');
console.log('PASS public and QA entry URLs');
