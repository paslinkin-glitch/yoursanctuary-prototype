"""Prototype-only episode-score overlay, after the established B3 build."""
import hashlib,json,pathlib,shutil,sys
site=pathlib.Path(sys.argv[1])/'concept'
root=pathlib.Path(__file__).resolve().parent.parent/'story-score'/'r1'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def edit(s,old,new):
 if s.count(old)!=1:raise RuntimeError(f'Unexpected base: {old[:100]} ({s.count(old)})')
 return s.replace(old,new)
audio=site/'audio.js'
assert sha(audio)=='b892747567ae6dde57947e637c58d7852c029c34a6c4c9a2984c2ac1a874f200'
manifest=json.loads((root/'manifest.json').read_text())
expected={f'{r}-{i:02d}' for r in ('journey','stars') for i in range(1,8)}
assert {x['key'] for x in manifest}==expected and len(manifest)==14
assert len({x['sha256'] for x in manifest})==14
for x in manifest:
 p=root/(x['key']+'.m4a')
 assert sha(p)==x['sha256'] and p.stat().st_size==x['bytes'] and abs(float(x['lufs'])+19)<.8 and float(x['tp'])<=-1
s=audio.read_text()
begin=s.index('  /* Temporary owner-supplied prototype scores.')
end=s.index('  var SCENE_AMB = {',begin)
s=s[:begin]+'''  /* Owner-supplied score, isolated to the prototype. Local verify mode only
     mirrors this configuration for regression tests; native and production
     routes keep their original registry. No changes to video playback. */
  var prototypeScoreEnabled = false;
  try {
    var scoreHost = window.location.hostname;
    var localVerify = (scoreHost === 'localhost' || scoreHost === '127.0.0.1') &&
      new URLSearchParams(window.location.search).get('verify') === '1';
    prototypeScoreEnabled = (scoreHost === 'prototype.yoursanctuary.ru' || localVerify) &&
      !(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) &&
      !(window.Capacitor && (window.Capacitor.platform === 'android' || window.Capacitor.platform === 'ios'));
  } catch (_) {}
  if (prototypeScoreEnabled) {
    ['journey','stars'].forEach(function(route) {
      var table = [0];
      for (var i=1; i<=7; i+=1) {
        var n = ('0' + i).slice(-2);
        var key = 'story_' + route + '_' + n;
        MUSIC[key] = { file: key, level: 1, url: './story-score/r1/' + route + '-' + n + '.m4a' };
        table = table.concat(repeat(key, i===1 ? 2 : 3));
      }
      SCENE_MUSIC[route] = table;
    });
  }

''' +s[end:]
s=edit(s,"  function isEpisodeScore() { return activeRoute === 'fate' && window.YSEpisodeScore && window.YSEpisodeScore.active(); }","""  function isEpisodeScore() { return activeRoute === 'fate' && window.YSEpisodeScore && window.YSEpisodeScore.active(); }
  function useEpisodeTransitions() {
    return isEpisodeScore() || (prototypeScoreEnabled && (activeRoute === 'journey' || activeRoute === 'stars'));
  }""")
s=edit(s,"if (isEpisodeScore() && episodeTarget === record.key", "if (useEpisodeTransitions() && episodeTarget === record.key")
s=edit(s,"    if (isEpisodeScore()) {\n      if (episodeTarget !== key)", "    if (useEpisodeTransitions()) {\n      if (episodeTarget !== key)")
audio.write_text(s)
for name in ('index.html','sw.js','app.js'):
 p=site/name; t=p.read_text()
 if name in ('index.html','sw.js'):
  t=edit(t,'audio.js?v=concept-score-r2','audio.js?v=story-score-r1')
  t=edit(t,'app.js?v=concept-b3-r6','app.js?v=concept-b3-r6-score-r1')
 if name=='sw.js':t=edit(t,"const VERSION = 'concept-b3-r6';", "const VERSION = 'concept-b3-r6-score-r1';")
 if name=='app.js':t=edit(t,'./sw.js?v=concept-b3-r6','./sw.js?v=concept-b3-r6-score-r1')
 p.write_text(t)
shutil.copytree(root,site/'story-score'/'r1',dirs_exist_ok=False)
print('14 verified score assets; two prototype route maps, same 2-second episode transitions as Freedom; B3 player and catalogue unchanged.')
