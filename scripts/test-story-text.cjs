const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const site=path.resolve(process.argv[2]||'_site','concept');
const s=fs.readFileSync(path.join(site,'app.js'),'utf8');
const copy=JSON.parse(fs.readFileSync('story-copy.json','utf8'));
for(const [name,route] of [['JOURNEY_CAPTIONS','journey'],['STARS_CAPTIONS','stars']]){
  const match=s.match(new RegExp('var '+name+' = (\\[[\\s\\S]*?\\n  \\]);'));assert(match,name);
  const actual=JSON.parse(JSON.stringify(vm.runInNewContext(match[1])));assert.equal(actual.length,20);
  assert.deepEqual(actual,copy[route].map(([ru,en])=>({ru,en})),route+' content must match scene-specific copy');
  assert.equal(new Set(actual.map(x=>x.ru)).size,20);
  for(const {ru,en} of actual){assert(ru.length<=32,ru);assert(en.length<=40,en);assert(!/[\n\r]/.test(ru+en));assert(ru.split(/\s+/).length<=7);}
}
const l=s.indexOf('var I18N = {'),r=s.indexOf('var FAUST_PART2_CAPTIONS',l);assert(l>=0&&r>l);
const i18n=vm.runInNewContext(s.slice(l,r)+';I18N');
for(const [lang,i] of [['ru',0],['en',1]]){
 assert.equal(i18n[lang].starsFinalePhrase,copy.finale.stars[i]);
 for(const k of ['held','quick','even']) assert.equal(i18n[lang].finaleEcho[k],copy.finale.journey[k][i]);
}
assert(s.includes("if (state.route === 'fate') return '';"));
assert(s.includes('captionHideTimer = window.setTimeout(hideCaption, 4000)'));
console.log('PASS 40 short RU/EN scene captions and four finale variants; Freedom remains silent; timing unchanged.');
