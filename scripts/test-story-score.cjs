const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'), path=require('node:path'), crypto=require('node:crypto');
const site=path.resolve(process.argv[2]||'_site','concept');
const source=fs.readFileSync(path.join(site,'audio.js'),'utf8');
function runtime(url,capacitor){
 const window={location:new URL(url),Capacitor:capacitor,addEventListener(){}};
 const context=vm.createContext({window,location:window.location,URL,URLSearchParams,Set,Math,Number,Boolean,Object});
 const end=source.lastIndexOf('})();');
 const extra="window._test={tables:SCENE_MUSIC,registry:MUSIC,forRoute:function(route,scene){activeRoute=route;return musicFor(scene);}};\n";
 vm.runInContext(source.slice(0,end)+extra+source.slice(end),context);
 return window._test;
}
const lengths=[2,3,3,3,3,3,3];
function keys(route,prefix){return lengths.flatMap((n,i)=>Array(n).fill(prefix+route+'_'+String(i+1).padStart(2,'0')))}
const proto=runtime('https://prototype.yoursanctuary.ru/concept/');
for(const route of ['journey','stars']){
 const expected=keys(route,'story_');
 assert.deepEqual(Array.from(proto.tables[route]).slice(1),expected,route+' must have seven distinct new scores');
 assert.equal(new Set(expected).size,7);
 for(let i=1;i<=20;i++)assert.equal(proto.forRoute(route,i),expected[i-1]);
 for(const key of new Set(expected)){
  const r=proto.registry[key];assert(r&&!r.master&&!r.stream&&r.level===1);
  const filename=key.replace('story_','').replace('_','-')+'.m4a';
  assert.equal(r.url,'./story-score/r1/'+filename);
  assert(fs.existsSync(path.join(site,'story-score','r1',filename)));
 }
}
for(const [url,cap] of [['https://yoursanctuary.ru/concept/'],['https://prototype.yoursanctuary.ru/concept/',{isNativePlatform:()=>true}],['https://prototype.yoursanctuary.ru/concept/',{platform:'android'}],['http://localhost:8765/concept/']]){
 const r=runtime(url,cap);
 for(const route of ['journey','stars'])assert.deepEqual(Array.from(r.tables[route]).slice(1),keys(route,''),'guard '+url);
}
const test=runtime('http://127.0.0.1:8765/concept/?verify=1');
assert.deepEqual(Array.from(test.tables.stars).slice(1),keys('stars','story_'));
const manifest=JSON.parse(fs.readFileSync(path.join(site,'story-score','r1','manifest.json')));
assert.equal(manifest.length,14);assert.equal(new Set(manifest.map(x=>x.sha256)).size,14);
for(const x of manifest){let b=fs.readFileSync(path.join(site,'story-score','r1',x.key+'.m4a'));assert.equal(b.length,x.bytes);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),x.sha256);assert(Math.abs(Number(x.lufs)+19)<.8);assert(Number(x.tp)<=-1)}
console.log('PASS 40 scene mappings, 14 unique audio files and hashes, production/native guards, local QA mode');
