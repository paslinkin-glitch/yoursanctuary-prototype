"""Opt-in normal prototype metrics; explicit QA and owner opt-out remain isolated."""
from pathlib import Path
import sys
site=Path(sys.argv[1]); p=site/'concept'
def edit(file,old,new):
    s=file.read_text()
    assert s.count(old)==1,(file,old,s.count(old))
    file.write_text(s.replace(old,new,1))
# Keep catalogue, music, player and legacy route unchanged.
edit(p/'index.html',"freedomV2:'1',verify:'1'","freedomV2:'1'")
edit(p/'index.html',"['app','freedomV2','verify']","['app','freedomV2']")
edit(p/'app.js',"""    var originalHost = /^(www\\.)?yoursanctuary\\.ru$/i.test(location.hostname);
    if (new URLSearchParams(location.search).has('verify') ||
        (!originalHost && !/^(app\\.yoursanctuary\\.ru|digital-sanctuary\\.website\\.twcstorage\\.ru)$/i.test(location.hostname)) ||""","""    var originalHost = /^(www\\.)?yoursanctuary\\.ru$/i.test(location.hostname);
    var prototypeHost = location.hostname === 'prototype.yoursanctuary.ru';
    var params = new URLSearchParams(location.search);
    var internal = params.get('internal') === '1';
    if (prototypeHost) {
      try {
        if (internal) localStorage.setItem('ys_prototype_internal_v1', '1');
        else if (params.get('internal') === '0') localStorage.removeItem('ys_prototype_internal_v1');
        internal = internal || localStorage.getItem('ys_prototype_internal_v1') === '1';
      } catch (_) {}
    }
    if (internal || params.has('verify') ||
        (!originalHost && !prototypeHost && !/^(app\\.yoursanctuary\\.ru|digital-sanctuary\\.website\\.twcstorage\\.ru)$/i.test(location.hostname)) ||""")
for f in ['index.html','sw.js','app.js']:
    file=p/f
    if f=='app.js':edit(file,'./sw.js?v=concept-score-r2','./sw.js?v=concept-metrica-r4')
    else: edit(file,'./app.js?v=concept-score-r2','./app.js?v=concept-metrica-r4')
# Cache revision is applied after the existing longer-catalog overlay.
sw=p/'sw.js'; s=sw.read_text(); assert "const VERSION = 'concept-long-r3';" in s or "const VERSION = 'concept-score-r2';" in s
s=s.replace("const VERSION = 'concept-long-r3';","const VERSION = 'concept-metrica-r4';").replace("const VERSION = 'concept-score-r2';","const VERSION = 'concept-metrica-r4';")
sw.write_text(s)
# Landing links to prototype root: preserve campaign and explicit verification
# parameters on entry into the current concept. Keep legacy at its direct URL.
root=site/'index.html'
assert '/release-candidate/' in root.read_text() and 'verify=1' in root.read_text()
root.write_text('''<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>YOURSANCTUARY · Лаборатория</title><script>(function(){var u=new URL(location.href);u.pathname='/concept/';location.replace(u.href);})();</script><style>body{background:#111;color:#eee;font:16px Helvetica,Arial,sans-serif;padding:2rem}a{color:inherit}</style></head><body><a href="/concept/">Открыть «Свободу»</a></body></html>
''')
print('Prototype: public metrics enabled; QA and persistent owner opt-out preserved; root points at current concept.')
