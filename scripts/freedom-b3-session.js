/* Two complete Freedom catalogues. Keep the active order until a deliberate
   exit or completion, and consume it only after a real displayed frame.
   Existing callers without a history adapter retain the stateless A builder. */
var HISTORY_KEY = 'freedom.b3.session.v1';
var groupIds = groups.map(function(g){return g.id;});
var historyStore = null, history = null, memoryOnly = false, activeSequence = [];
function canonicalSource(c) {
  var page = String(c.sourcePage || '');
  var match = /(?:-|\/)(\d+)\/?(?:\?.*)?$/.exec(page);
  var host = /pexels/i.test(page) ? 'pexels' : /pixabay/i.test(page) ? 'pixabay' : 'local';
  return host + ':' + (match ? match[1] : String(c.sourceId || c.id));
}
function catalogueBlocks(catalogue, sourceKey) {
  if (!Array.isArray(catalogue) || catalogue.length !== 30 || groupIds.length !== 6) return null;
  var blocks = groups.map(function(e) {
    return {id:e.id, fixed:e.fixedPosition||0, clips:e.scenes.map(function(n){return catalogue[n-1];})};
  });
  if (blocks.some(function(b){return b.clips.length!==5 || b.clips.some(function(c,i){
    return !c || c.archetype !== roles[i] || !c.url720 || !c.url1080 ||
      Number(c.order) !== groups[groupIds.indexOf(b.id)].scenes[i];
  });})) return null;
  var list = blocks.reduce(function(out,b){return out.concat(b.clips);},[]);
  if (list.length !== 30 || new Set(list.map(sourceKey)).size !== 30 ||
      new Set(list.map(canonicalSource)).size !== 30 || new Set(list.map(function(c){return c.id;})).size !== 30) return null;
  var fixed = blocks.find(function(b){return b.fixed===4;});
  return fixed && fixed.clips[4].id==='u-37' && blocks.filter(function(b){return b.fixed===4;}).length === 1 ? blocks : null;
}
function packBlocks(sourceKey) {
  var a = catalogueBlocks(clips, sourceKey);
  if (!a) return null;
  // Anchor is the identical existing object, not a new S3 file.
  var alternative = b3Clips.slice(0,19).concat([clips[19]], b3Clips.slice(19));
  var b = catalogueBlocks(alternative, sourceKey);
  if (b) {
    var oldIds = new Set(clips.map(function(c){return c.id;}));
    var oldSources = new Set(clips.map(canonicalSource));
    var overlap = alternative.filter(function(c){return oldIds.has(c.id) || oldSources.has(canonicalSource(c));});
    if (overlap.length !== 1 || overlap[0].id !== 'u-37') b=null;
  }
  return {A:a, B:b};
}
function shuffledOrder(blocks, random) {
  var fixed = blocks.find(function(b){return b.fixed===4;});
  var movable = blocks.filter(function(b){return b!==fixed;});
  for(var i=movable.length-1;i>0;i--) {
    var roll = Number(random());
    var j = Math.floor((roll>=0 && roll<1 ? roll : 0)*(i+1));
    var tmp=movable[i];movable[i]=movable[j];movable[j]=tmp;
  }
  movable.splice(3,0,fixed);
  return movable.map(function(b){return b.id;});
}
function orderedClips(blocks, order) {
  return order.reduce(function(out,id){
    var block=blocks.find(function(b){return b.id===id;});
    return out.concat(block.clips.map(function(c){return Object.assign({},c);}));
  },[]);
}
function validOrder(order, blocks) {
  return Array.isArray(order) && order.length===6 && new Set(order).size===6 &&
    order.every(function(id){return groupIds.indexOf(id)!==-1;}) &&
    Boolean(blocks.find(function(b){return b.fixed===4 && b.id===order[3];}));
}
function freshHistory(){return {v:1,last:null,active:null};}
function validHistory(record, packs) {
  if (!record || record.v!==1 || [null,'A','B'].indexOf(record.last)===-1) return null;
  if (record.active===null) return record;
  var a=record.active;
  if (!a || (a.pack!=='A' && a.pack!=='B') || !packs[a.pack] || !validOrder(a.order,packs[a.pack]) ||
      !Number.isInteger(a.index) || a.index<0 || a.index>29 ||
      !Number.isInteger(a.maxSeen) || a.maxSeen<a.index || a.maxSeen>29 ||
      typeof a.shown!=='boolean' || typeof a.boundaryOpened!=='boolean' ||
      (!a.shown && (a.index!==0 || a.maxSeen!==0)) ||
      (a.maxSeen>=20 && !a.boundaryOpened)) return null;
  if (!Array.isArray(a.skipped) || a.skipped.length>30 || new Set(a.skipped).size!==a.skipped.length ||
      a.skipped.some(function(i){return !Number.isInteger(i)||i<0||i>29;}) ||
      (a.boundaryOpened && a.maxSeen<19 && a.skipped.indexOf(19)===-1)) return null;
  return record;
}
function readHistory(storage,packs) {
  if (historyStore!==storage) {
    historyStore=storage;
    history=null;
    memoryOnly=false;
  }
  if (!memoryOnly) {
    try {
      var saved=storage.getItem(HISTORY_KEY);
      try { history=saved ? validHistory(JSON.parse(saved),packs) : null; }
      catch (_) { history=null; }
    } catch (_) {
      memoryOnly=true;
    }
  }
  history=validHistory(history,packs)||freshHistory();
}
function saveHistory() {
  if (!historyStore || memoryOnly) return;
  try { historyStore.setItem(HISTORY_KEY,JSON.stringify(history)); }
  catch (_) { memoryOnly=true; }
}
function build(pool,sourceKey,random,storage) {
  random=random||Math.random;
  sourceKey=sourceKey||canonicalSource;
  var packs=packBlocks(sourceKey);
  if (!packs) return [];
  if (!storage) return orderedClips(packs.A,shuffledOrder(packs.A,random));
  readHistory(storage,packs);
  if (!history.active) {
    var pack=history.last==='A' && packs.B ? 'B' : 'A';
    history.active={pack:pack,order:shuffledOrder(packs[pack],random),index:0,maxSeen:0,shown:false,boundaryOpened:false,skipped:[]};
    saveHistory();
  }
  activeSequence=orderedClips(packs[history.active.pack],history.active.order);
  return activeSequence;
}
function resume() {
  var a=history && history.active;
  return a ? {index:a.index,maxSeen:a.maxSeen,boundaryOpened:a.boundaryOpened} :
             {index:0,maxSeen:0,boundaryOpened:false};
}
function reachable(a,index) {
  var next=a.shown ? a.maxSeen+1 : 0;
  for (var i=next; i<index; i++) if (a.skipped.indexOf(i)===-1) return false;
  return true;
}
function skipFailed(index,id) {
  var a=history && history.active;
  if (!a || !Number.isInteger(index) || index<0 || index>29 ||
      !activeSequence[index] || activeSequence[index].id!==id || !reachable(a,index) ||
      (index>=20 && !a.boundaryOpened)) return false;
  if (a.skipped.indexOf(index)===-1) a.skipped.push(index);
  saveHistory();  // still not a displayed scene, cursor/history unchanged
  return true;
}
function ready(index,id) {
  var a=history && history.active;
  if (!a || !Number.isInteger(index) || index<0 || index>29 ||
      !activeSequence[index] || activeSequence[index].id!==id || !reachable(a,index) ||
      (index>=20 && !a.boundaryOpened)) return false;
  a.index=index;
  a.maxSeen=Math.max(a.maxSeen,index);
  a.shown=true;
  a.skipped=a.skipped.filter(function(i){return i!==index;});
  saveHistory();
  return true;
}
function openBoundary(position) {
  var a=history && history.active;
  // The existing skip-on-error action can open the anchor when its video
  // failed, after the prior scene was actually displayed.
  if (!a || (a.index!==19 && !(position===19 && a.skipped.indexOf(19)!==-1 && reachable(a,19)))) return false;
  a.boundaryOpened=true;
  saveHistory();
  return true;
}
function finish(kind) {
  var a=history && history.active;
  if (!a || !a.shown || ['exit','branch','complete'].indexOf(kind)===-1 ||
      (kind==='complete' && a.index!==29)) return false;
  history.last=a.pack;
  history.active=null;
  activeSequence=[];
  saveHistory();
  return true;
}
root.YSFreedomV2={first:20,total:30,anchor:'u-37',enabled:enabled,build:build,
  resume:resume,ready:ready,skipFailed:skipFailed,openBoundary:openBoundary,finish:finish};
