const assert=require('assert'); const vm=require('vm'); const fs=require('fs'); 
const loc=new URL('https://prototype.yoursanctuary.ru/concept/?freedomV2=1');
const w={}; const ctx={window:w,location:loc,URL,URLSearchParams,Set,Math,Object,Number};
vm.createContext(ctx);
const cp='_site/concept/';
for (const s of ['freedom-v2.js','episode-score.js']) vm.runInContext(fs.readFileSync(cp+s,'utf8'),ctx);
const keys=['order','container','presence','threshold','element','time'];
let permutations=new Set();
for(let a=0;a<5;a++)for(let b=0;b<4;b++)for(let c=0;c<3;c++)for(let d=0;d<2;d++){
 let rolls=[(a+.5)/5,(b+.5)/4,(c+.5)/3,(d+.5)/2];
 let clips=w.YSFreedomV2.build([],c=>c.sourceId||c.id,()=>rolls.shift());
 assert.strictEqual(clips.length,30);
 for(let n=0;n<30;n++) assert.strictEqual(w.YSEpisodeScore.track(n+1),'episode_'+keys[Math.floor((clips[n].order-1)/5)]);
 for(let j=0;j<30;j+=5) assert.strictEqual(new Set([1,2,3,4,5].map(x=>w.YSEpisodeScore.track(j+x))).size,1);
 assert.strictEqual(clips[19].id,'u-37');
 permutations.add([1,6,11,16,21,26].map(x=>w.YSEpisodeScore.track(x)).join(','));
}
assert.strictEqual(permutations.size,120);
console.log('PASS: all 120 episode orders, 30 scenes, anchored choice, no within-episode score changes');
