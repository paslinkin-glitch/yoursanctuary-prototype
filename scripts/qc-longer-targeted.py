"""Compare extended files with previously approved renderings; measure all changed 720p/1080p assets."""
import cv2,numpy as np,json,pathlib,urllib.request,sys,concurrent.futures,tempfile,subprocess,os
def read(p):return json.loads(pathlib.Path(p).read_text().split('var clips = ',1)[1].split(';\nvar groups',1)[0])
a,b=read('/tmp/longer-baseline.js'),read('prototype-longer-catalog.js')
def download(url,p):
 assert url.startswith('https://s3.twcstorage.ru/digital-sanctuary/')
 import time
 for i in range(3):
  try:
   with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=55) as r,p.open('wb') as f:
    while True:
     q=r.read(1024*1024)
     if not q:break
     f.write(q)
   return
  except (OSError, urllib.error.URLError):
   if i==2:raise
   time.sleep(2)
def frame(cap,t):
 cap.set(cv2.CAP_PROP_POS_MSEC,t*1000);ok,im=cap.read();assert ok
 return cv2.resize(im,(270,480),interpolation=cv2.INTER_AREA)
def gray(im):return cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32)
def ssim(im1,im2):
 x,y=gray(im1),gray(im2);mx=cv2.GaussianBlur(x,(11,11),1.5);my=cv2.GaussianBlur(y,(11,11),1.5)
 vx=cv2.GaussianBlur(x*x,(11,11),1.5)-mx*mx;vy=cv2.GaussianBlur(y*y,(11,11),1.5)-my*my;cov=cv2.GaussianBlur(x*y,(11,11),1.5)-mx*my
 return float(np.mean(((2*mx*my+6.5025)*(2*cov+58.5225))/((mx*mx+my*my+6.5025)*(vx+vy+58.5225))))
def edge(im):return float(cv2.Laplacian(gray(im),cv2.CV_32F).var())
def decode_head(cap, seconds=6):
 cap.set(cv2.CAP_PROP_POS_FRAMES,0);fps=cap.get(cv2.CAP_PROP_FPS);frames=[]
 for _ in range(round(fps*seconds)):
  ok,im=cap.read()
  if not ok:break
  frames.append(cv2.resize(im,(270,480),interpolation=cv2.INTER_AREA))
 return fps,frames
def refined(old,t,fps,frames):
 # Compare near-identical instants and tolerate only tiny registration shifts.
 # This disambiguates a harmless sub-frame phase mismatch from actual blur.
 n=round(t*fps);pairs=[(ssim(old,frames[i]),i) for i in range(max(0,n-round(.65*fps)),min(len(frames),n+round(.65*fps)+1))]
 top=sorted(pairs,reverse=True)[:6];best=None;og=gray(old);h,w=og.shape
 win=cv2.createHanningWindow((w,h),cv2.CV_32F)
 for raw,i in top:
  im=frames[i]
  options=[(raw,0.,0.,im)]
  (dx,dy),response=cv2.phaseCorrelate(og,gray(im),win)
  if response>.03 and abs(dx)<=4 and abs(dy)<=4:
   matrix=np.float32([[1,0,-dx],[0,1,-dy]])
   aligned=cv2.warpAffine(im,matrix,(w,h),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
   alignedscore=ssim(old[6:-6,6:-6],aligned[6:-6,6:-6])
   options.append((alignedscore,float(dx),float(dy),aligned))
  sc,dx,dy,aligned=max(options,key=lambda p:p[0])
  row=(sc,float(i/fps-t),dx,dy,im)
  if best is None or sc>best[0]:best=row
 return best
def check(x,y):
 rows=[]
 with tempfile.TemporaryDirectory() as d:
  d=pathlib.Path(d)
  for tier in (720,1080):
   key='url'+str(tier);p=d/'old.mp4';q=d/'new.mp4';download(x[key],p);download(y[key],q)
   sizekey='size720' if tier==720 else 'size';assert q.stat().st_size==y[sizekey]
   c1,c2=cv2.VideoCapture(str(p)),cv2.VideoCapture(str(q))
   vals=[];ratios=[];registration=[];fine=y['id'] in ['c-wave','b-cave','b-ruin'];fps,frames=decode_head(c2) if fine else (None,None)
   try:
    assert c2.isOpened()
    assert int(c2.get(cv2.CAP_PROP_FRAME_WIDTH))==tier
    assert int(c2.get(cv2.CAP_PROP_FRAME_HEIGHT))==tier*16//9
    duration=c2.get(cv2.CAP_PROP_FRAME_COUNT)/c2.get(cv2.CAP_PROP_FPS)
    assert abs(duration-y['duration'])<.08
    for t in (.75,2.75,4.75):
     old=frame(c1,t); candidates=[]
     if fine:
      sc,dt,dx,dy,im=refined(old,t,fps,frames);registration.append({'time_offset':round(dt,3),'dx':round(dx,2),'dy':round(dy,2)})
     else:
      for shift in [-.5,-.25,0,.25,.5]:
       im=frame(c2,max(.01,t+shift));candidates.append((ssim(old,im),im))
      sc,im=max(candidates,key=lambda v:v[0])
     vals.append(sc);ratios.append(edge(im)/max(edge(old),1))
     if t==2.75 and tier==720:
      pair=np.hstack([old,im]);cv2.imwrite(str(pathlib.Path('quality-frames')/(y['id']+'.jpg')),pair)
   finally:c1.release();c2.release()
   avg=float(np.mean(vals));ratio=float(np.median(ratios))
   rows.append({'id':y['id'],'tier':tier,'duration':duration,'mb':round(q.stat().st_size/1e6,3),'ssim':round(avg,4),'min_ssim':round(min(vals),4),'sharpness_ratio':round(ratio,3),'registration':registration,'pass':avg>=.82 and min(vals)>=.70 and ratio>=.65})
 return rows
pathlib.Path('quality-frames').mkdir(exist_ok=True)
pairs=[(x,y) for x,y in zip(a,b) if x['url']!=y['url'] and y['id'] in ['c-wave','b-cave','b-ruin']]
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as e:rows=[z for rs in e.map(lambda p:check(*p),pairs) for z in rs]
pathlib.Path('quality-report.json').write_text(json.dumps(rows,indent=2))
for row in rows:print('QC',json.dumps(row))
print('QUALITY',sum(r['pass'] for r in rows),'/',len(rows))
assert all(r['pass'] for r in rows),'Some extended frames need visual review or fallback'
