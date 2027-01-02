"""Local/CI only synthetic catalog metadata. Never pass this file to Pages."""
import json,sys
from pathlib import Path
repo=Path(__file__).resolve().parent.parent
plan=json.loads((repo/'prototype-b3-source-plan.json').read_text())
out=[];prefix='https://s3.twcstorage.ru/digital-sanctuary/prototype/freedom-b3-20270102/'
for i,row in enumerate([r for g in plan for r in g[2]],1):
    if row[0] is None:continue
    id=f'b3-{i:02d}';key=id+'-r2' if id=='b3-29' else id;url=prefix+key+'-1080.mp4'
    out.append(dict(id=id,sourceId='pexels-'+str(row[0]),sourcePage=f'https://www.pexels.com/video/{row[0]}/',url=url,url1080=url,url720=prefix+key+'-720.mp4',duration=8,sourceWidth=3840,sourceHeight=2160,sourceCropWidth=1214,sourceCropHeight=2160,width=1080,height=1920,size720=1000000,size=3000000))
Path(sys.argv[1]).write_text(json.dumps({'clips':out}))
