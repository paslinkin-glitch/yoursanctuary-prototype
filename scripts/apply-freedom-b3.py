"""Compile the reviewed B3 catalog and session history into the isolated
prototype, after the existing score, longer catalog, metrics and stream overlays."""
from pathlib import Path
import argparse, hashlib, json, re

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
PREFIX = 'https://s3.twcstorage.ru/digital-sanctuary/prototype/freedom-b3-20270102/'
B3_MANIFEST_SHA256 = '4c113377477b9348917ffc864ba4532c879c45b11231e7a38579daa4fbefad8c'
ROLES = ['persona','shadow','trickster','anima_animus','self']
STAGES = ['integration','shadow','awakening','integration','path']
EXPECTED_BASE = {
    'app.js':'ad441005a11241785a167aada44c270aa4212c382879ab3222efc6843d6e35fa',
    'player.js':'a732d7e120366b2e996f4553c45d2485f488a8b39efc08c498c88e432f706b39',
    'freedom-v2.js':'4883a54e2ed84e7fe4ae969bf72c8c8a9de0c27d3ab5ab12df9f03713084cd2e',
}
def require(ok, why):
    if not ok: raise ValueError(why)
def edit(s, old, new):
    require(s.count(old)==1, f'Expected single match: {old[:90]} ({s.count(old)})')
    return s.replace(old,new,1)
def canonical_source(c):
    page = c.get('sourcePage','')
    m = re.search(r'(?:-|/)(\d+)/?(?:\?.*)?$', page)
    host = 'pexels' if 'pexels' in page.lower() else 'pixabay' if 'pixabay' in page.lower() else 'local'
    return host+':'+(m.group(1) if m else str(c.get('sourceId') or c['id']))
def compile_b3(raw, plan, a, test_fixture=False):
    require(len(plan)==6 and all(len(g[2])==5 for g in plan), 'B3 approved source plan shape')
    approved=[row for group in plan for row in group[2]]
    require(len(approved)==30 and approved[19][0] is None and sum(row[0] is None for row in approved)==1,'B3 anchor must be slot 20')
    incoming=raw if isinstance(raw,list) else raw.get('clips')
    require(isinstance(incoming,list) and len(incoming)==29,'B3 manifest must contain all 29 clips')
    by_id={c.get('id'):c for c in incoming}
    require(len(by_id)==29,'Duplicate manifest clip IDs')
    result=[]
    known_sources={canonical_source(c) for c in a}
    for i,row in enumerate(approved,1):
        if i==20:continue
        cid=f'b3-{i:02d}'
        require(cid in by_id,f'Missing {cid}')
        c=dict(by_id[cid])
        sid=str(row[0])
        require(canonical_source(c)==f'pexels:{sid}' and c.get('sourceId')=='pexels-'+sid and c.get('sourcePage')==f'https://www.pexels.com/video/{sid}/',f'Unexpected source for {cid}')
        require(canonical_source(c) not in known_sources,f'Repeated source for {cid}')
        known_sources.add(canonical_source(c))
        key=cid+'-r2' if cid=='b3-29' else cid
        require(c.get('url1080')==PREFIX+key+'-1080.mp4' and c.get('url720')==PREFIX+key+'-720.mp4' and c.get('url')==c['url1080'],f'Unsafe asset URL: {cid}')
        require(5.5 <= float(c.get('duration',0)) <= 12.1, f'Invalid duration: {cid}')
        require(0 < int(c.get('size720',0)) <= 3_200_000 and 0 < int(c.get('size',0)),f'Invalid media sizes: {cid}')
        require(int(c.get('sourceWidth',0))>=1080 and int(c.get('sourceHeight',0))>=1920,f'Insufficient source resolution: {cid}')
        cw,ch=int(c.get('sourceCropWidth',0)),int(c.get('sourceCropHeight',0))
        require(1080<=cw<=int(c['sourceWidth']) and 1920<=ch<=int(c['sourceHeight']) and abs(cw/ch-9/16)<.005,f'Insufficient native crop: {cid}')
        if not test_fixture:
            require(c.get('rangeVerified') is True and all(re.fullmatch(r'[a-f0-9]{64}',str(c.get(field,''))) for field in ('sha256720','sha2561080')),f'Verification metadata missing: {cid}')
        require(c.get('width',1080)==1080 and c.get('height',1920)==1920,f'Media must be 1080×1920: {cid}')
        # Enforce stable role/order/music mapping irrespective of the manifest's descriptions.
        c.update(id=cid, title=row[1], order=i, archetype=ROLES[(i-1)%5],
                 editorialArchetype=ROLES[(i-1)%5], stage=STAGES[(i-1)%5],
                 source='pexels',sourceId='pexels-'+sid,sourcePage=f'https://www.pexels.com/video/{sid}/',
                 credit=c.get('credit') or 'Pexels',license=c.get('license') or 'Pexels License (curated cropped prototype; no source downloads in UI)', width=1080,height=1920,
                 vertical=True,tier='1080',caption_en='',caption_ru='',emotionCategory='unknown',
                 choiceDirection='neutral',is_finale=False,is_surreal=False,
                 soundCategory=a[i-1].get('soundCategory','fog'))
        result.append(c)
    require(len(result)==29 and len(known_sources)==59,'Expected 59 unique sources total')
    return result
def main():
    p=argparse.ArgumentParser()
    p.add_argument('site',type=Path)
    p.add_argument('--manifest',type=Path,default=REPO/'prototype-b3-catalog.json')
    p.add_argument('--plan',type=Path,default=REPO/'prototype-b3-source-plan.json')
    p.add_argument('--allow-missing',action='store_true',help='Local tests only: retain A if the B3 manifest is not present')
    p.add_argument('--test-fixture',action='store_true',help='Local/CI only: allow synthetic source metadata; never use in Pages')
    args=p.parse_args()
    site=args.site/'concept'
    for name, expected in EXPECTED_BASE.items():
        require(hashlib.sha256((site/name).read_bytes()).hexdigest()==expected, f'Unexpected base after stream r5: {name}')
    old=(site/'freedom-v2.js').read_text()
    a=json.loads(old.split('var clips = ',1)[1].split(';\nvar groups',1)[0])
    require(len(a)==30 and a[19]['id']=='u-37','Unexpected A catalog/choice')
    if args.manifest.exists():
        raw=args.manifest.read_bytes()
        require(args.test_fixture or hashlib.sha256(raw).hexdigest()==B3_MANIFEST_SHA256,'B3 manifest SHA-256 is not the verified S3 release')
        b=compile_b3(json.loads(raw),json.loads(args.plan.read_text()),a,args.test_fixture)
    else:
        require(args.allow_missing,'No complete verified B3 media manifest; stop public build')
        b=[]
    # Do not rewrite the A clips or groups; keep the baseline and append only
    # the compiled alternate and state machinery in place of the old builder.
    before=old.split('function build(pool,sourceKey,random){',1)[0]
    require(before!=old and old.endswith('})(window);\n'),'Unexpected catalogue builder')
    compiled=before+'var b3Clips = '+json.dumps(b,ensure_ascii=False,separators=(',',':'))+';\n'
    compiled+=(HERE/'freedom-b3-session.js').read_text()+'\n})(window);\n'
    (site/'freedom-v2.js').write_text(compiled)
    f=site/'app.js';s=f.read_text()
    s=edit(s,'  function buildFateSession() {',"""  // The catalog owns history, using the existing prototype-only storage namespace.
  var freedomHistoryStorage = { getItem: storageGet, setItem: storageSet };
  function buildFateSession() {""")
    # The existing helpers swallow denied storage writes. Expose exceptions to
    # the controller so it can safely hold an in-memory session instead.
    s=edit(s,'var freedomHistoryStorage = { getItem: storageGet, setItem: storageSet };',"""var freedomHistoryStorage = {
    getItem: function(key) { return window.localStorage.getItem('ys-concept:v1:'+key); },
    setItem: function(key,value) { window.localStorage.setItem('ys-concept:v1:'+key,value); }
  };""")
    s=edit(s,'window.YSFreedomV2.build(pool, fateSourceKey);','window.YSFreedomV2.build(pool, fateSourceKey, Math.random, freedomHistoryStorage);')
    s=edit(s,"""    var clips = state.session && state.session.route === name && state.session.clips && state.session.clips.length
      ? state.session.clips
      : buildSession(name);""","""    var clips = name === 'fate' && freedomV2Enabled()
      ? buildSession(name)
      : state.session && state.session.route === name && state.session.clips && state.session.clips.length
        ? state.session.clips : buildSession(name);
    var freedomResume = name === 'fate' && freedomV2Enabled() ? window.YSFreedomV2.resume() : null;""")
    s=edit(s,"""    state.session = { route: name, clips: clips };
    state.index = 0;""","""    state.session = { route: name, clips: clips };
    state.index = freedomResume ? freedomResume.index : 0;""")
    s=edit(s,'    state.fate.maxSeen = 0;\n    state.fate.whisperShown = false;','    state.fate.maxSeen = freedomResume ? freedomResume.maxSeen : 0;\n    state.fate.whisperShown = false;')
    s=edit(s,'    state.fate.boundaryOpened = false;\n    hideFreedomChoice();','    state.fate.boundaryOpened = freedomResume ? freedomResume.boundaryOpened : false;\n    hideFreedomChoice();')
    s=edit(s,'    showFrame(0, { fadeMs: 1, silent: true });','    showFrame(state.index, { fadeMs: 1, silent: true });')
    s=edit(s,'    state.frameReady = true;\n    setSceneLoading(false);','    state.frameReady = true;\n    if (freedomExperiment()) window.YSFreedomV2.ready(state.index, clip.id);\n    setSceneLoading(false);')
    s=edit(s,"""    var last = state.session.clips.length - 1;
    hideSceneError();
    if (state.index >= last) {""","""    var last = state.session.clips.length - 1;
    if (freedomExperiment()) {
      var failed = currentClip();
      if (failed) window.YSFreedomV2.skipFailed(state.index, failed.id);
    }
    hideSceneError();
    if (state.index >= last) {""")
    s=edit(s,"""    state.fate.boundaryOpened = true;
    hideFreedomChoice();
    track('freedom_v2_choice'""","""    state.fate.boundaryOpened = true;
    window.YSFreedomV2.openBoundary(state.index);
    hideFreedomChoice();
    track('freedom_v2_choice'""")
    s=edit(s,"""    closeStoryChoice();
    state.session = {route:route, clips:clips};
    startSession(route);""","""    closeStoryChoice();
    if (fromFreedomHotspot && window.YSFreedomV2 && window.YSFreedomV2.enabled()) window.YSFreedomV2.finish('branch');
    state.session = {route:route, clips:clips};
    startSession(route);""")
    s=edit(s,"""    if (state.route === 'fate') {
      state.fate.kind = kind;""","""    if (state.route === 'fate') {
      if (freedomExperiment() && state.frameReady && state.index === state.session.clips.length - 1)
        window.YSFreedomV2.finish('complete');
      state.fate.kind = kind;""")
    s=edit(s,"""  function abortSession(reason) {
    closeStoryChoice();
    if (!state.inside && !state.finaleOpen) return;""","""  function abortSession(reason) {
    closeStoryChoice();
    if (!state.inside && !state.finaleOpen) return;
    if (freedomExperiment()) window.YSFreedomV2.finish('exit');""")
    s=edit(s,'./sw.js?v=concept-stream-r5','./sw.js?v=concept-b3-r6')
    f.write_text(s)
    for name in ('index.html','sw.js'):
        f=site/name;s=f.read_text()
        s=edit(s,'freedom-v2.js?v=concept-long-r3','freedom-v2.js?v=concept-b3-r6')
        s=edit(s,'app.js?v=concept-stream-r5','app.js?v=concept-b3-r6')
        if name=='sw.js':s=edit(s,"const VERSION = 'concept-stream-r5';","const VERSION = 'concept-b3-r6';")
        f.write_text(s)
    print(f'B3: A preserved, {len(b)} alternatives embedded, session history/cache r6; stream player, audio and other routes unchanged')
if __name__=='__main__': main()
