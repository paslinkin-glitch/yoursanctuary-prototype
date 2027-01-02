"""Editorial overlay for the prototype's two chronological stories."""
import hashlib,json,pathlib,re,sys
site=pathlib.Path(sys.argv[1])/'concept'
copy=json.loads((pathlib.Path(__file__).resolve().parent.parent/'story-copy.json').read_text())
p=site/'app.js'
assert hashlib.sha256(p.read_bytes()).hexdigest()=='78b0b09f728bc1bea6b216ec47a68544c5d3600daa04d8bcf39ee93d9e0760e6'
s=p.read_text()
def one(s,a,b):
 assert s.count(a)==1,(a[:80],s.count(a))
 return s.replace(a,b)
def literal(s,k,old,new):
 return one(s,k+": '"+old+"'",k+": "+json.dumps(new,ensure_ascii=False))
for name,route in [('JOURNEY_CAPTIONS','journey'),('STARS_CAPTIONS','stars')]:
 v=copy[route]
 assert len(v)==20 and len({a[0] for a in v})==20
 assert all(len(ru)<=32 and len(en)<=40 for ru,en in v)
 pattern=r'var '+name+r' = \[[\s\S]*?\n  \];'
 result='var '+name+' = [\n'+',\n'.join('    { ru: '+json.dumps(ru,ensure_ascii=False)+', en: '+json.dumps(en,ensure_ascii=False)+' }' for ru,en in v)+'\n  ];'
 s,n=re.subn(pattern,lambda _:result,s)
 assert n==1,name
# Preserve the existing finale logic (held/quick/even); change only authored text.
f=copy['finale']
s=literal(s,'starsFinalePhrase','“You are among the stars now, and nothing here asks you to hurry.”',f['stars'][1])
s=literal(s,'starsFinalePhrase','«Ты среди звёзд, и здесь ничто не торопит.»',f['stars'][0])
old_en={'held':'“You ceased resisting the current — and the depths received you.”','quick':'“You moved like wind over water, touching only the peaks of stillness.”','even':'“Your journey had its own steady rhythm, unhurried and clear.”'}
old_ru={'held':'«Ты перестал сопротивляться течению — и глубина приняла тебя.»','quick':'«Ты шёл как ветер над водой, касаясь лишь вершин тишины.»','even':'«У твоего пути был свой ровный ритм — неторопливый и ясный.»'}
for k in old_en:
 s=literal(s,k,old_en[k],f['journey'][k][1])
 s=literal(s,k,old_ru[k],f['journey'][k][0])
s=one(s,'./sw.js?v=concept-b3-r6-score-r1','./sw.js?v=concept-b3-r6-score-r1-text-r1')
p.write_text(s)
for name in ('index.html','sw.js'):
 p=site/name;t=p.read_text()
 t=one(t,'app.js?v=concept-b3-r6-score-r1','app.js?v=concept-b3-r6-score-r1-text-r1')
 if name=='sw.js':t=one(t,"const VERSION = 'concept-b3-r6-score-r1';","const VERSION = 'concept-b3-r6-score-r1-text-r1';")
 p.write_text(t)
print('Editorial overlay only: 40 bilingual scene captions, four finale variants, and cache revision; Freedom unchanged.')
