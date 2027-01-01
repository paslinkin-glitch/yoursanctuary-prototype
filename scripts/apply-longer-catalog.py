from pathlib import Path
import json,hashlib,shutil,sys
site=Path(sys.argv[1]);p=site/'concept';src=Path('prototype-longer-catalog.js')
old=p/'freedom-v2.js';new=src.read_text();baseline=old.read_text()
def read(s): return json.loads(s.split('var clips = ',1)[1].split(';\nvar groups',1)[0]),json.loads(s.split('var groups = ',1)[1].split(';\nclips.forEach',1)[0])
a,ga=read(baseline);b,gb=read(new)
assert ga==gb and len(a)==len(b)==30 and b[19]['id']=='u-37'
changed=[]
for x,y in zip(a,b):
 assert all(x.get(k)==y.get(k) for k in ['id','title','order','sourcePage','sourceId','archetype','editorialArchetype','license'])
 if x['url']!=y['url']:
  assert x['id']!='u-37' and y['duration']>x['duration'] and y['duration']<=12
  assert all(y[k].startswith('https://s3.twcstorage.ru/digital-sanctuary/prototype/concept-longer-20270102/') for k in ('url','url720','url1080'))
  assert y['size720']<=3_200_000
  changed.append(y['id'])
 else: assert x==y
assert len(changed)>=15
for f in ['index.html','sw.js']:
 file=p/f;s=file.read_text();assert 'freedom-v2.js?v=concept-r1' in s
 s=s.replace('freedom-v2.js?v=concept-r1','freedom-v2.js?v=concept-long-r3')
 if f=='sw.js':s=s.replace("const VERSION = 'concept-score-r2';","const VERSION = 'concept-long-r3';")
 file.write_text(s)
Path('/tmp/longer-baseline.js').write_text(baseline)
old.write_text(new)
print('Verified',len(changed),'longer clips, original catalogue identity, fixed choice, only catalogue and cache revision changed.')
print('TOTAL',sum(c['duration'] for c in b),'720',sum(c['size720'] for c in b),'1080',sum(c['size'] for c in b))
