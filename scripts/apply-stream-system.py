from pathlib import Path
import sys,hashlib
p=Path(sys.argv[1])/'concept'
def edit(s,old,new):
    assert s.count(old)==1,(old[:100],s.count(old))
    return s.replace(old,new,1)
def load(n): return (p/n).read_text()
def save(n,s): (p/n).write_text(s)
s=load('player.js')
assert hashlib.sha256(s.encode()).hexdigest()=='0e2245013331b3d159697acb6d8cfec4591828a1e75a3ec88d979f3e4125a9b5'
s=edit(s,'  var MOBILE_PREWARM_EDGE_S = 2;','  var MOBILE_PREWARM_EDGE_S = 2;\n  var SAFE_PREWARM_RUNWAY_S = 5;\n  var warmStarts = 0, warmHits = 0, warmCancels = 0;')
# Keep existing release policy separate from admission of speculative work.
s=edit(s,'  function schedulePrewarm(forward) {','''  /* One shared admission policy: the visible scene has absolute priority.
     A full buffer is safe even on LTE/3G. Only a strong, identified wired/Wi-Fi
     connection may share bandwidth with an incompletely buffered scene. */
  function fullyBuffered(video) {
    if (!video || !isFinite(video.duration) || video.duration <= 0) return false;
    try {
      for (var i = 0; i < video.buffered.length; i++) {
        if (video.buffered.start(i) <= 0.15 && video.buffered.end(i) >= video.duration - 0.15) return true;
      }
    } catch (_) {}
    return false;
  }

  function prewarmBudget(video) {
    var info = connectionInfo();
    if (info.saveData || navigator.onLine === false || !video || video.readyState < 2) return false;
    if (fullyBuffered(video)) return true;
    return (info.type === 'wifi' || info.type === 'ethernet') &&
      info.downlink >= 8 && (!isFinite(info.rtt) || info.rtt <= 150) &&
      !/^(slow-2g|2g|3g)$/.test(info.effectiveType) &&
      video.readyState >= 3 && bufferedAhead(video) >= SAFE_PREWARM_RUNWAY_S;
  }

  function schedulePrewarm(forward) {''')
s=edit(s,'if (!clip || reserveLinkForPlayback()) {','if (!clip || connectionInfo().saveData || navigator.onLine === false) {')
s=edit(s,'if (!clip || clip !== warmClip || reserveLinkForPlayback()) return;','if (!clip || clip !== warmClip || connectionInfo().saveData || navigator.onLine === false) return;')
s=edit(s,'if (tries > 40) return;','if (tries > 120) return;')
s=edit(s,"""    /* A handset only ever warms the frame ahead in the catalogue: the previous
       frame is never parked in the spare. */
    if (isMobileDevice()) return forward || null;
""","""    /* One adjacent frame, in the viewer's last committed direction. */
""")
s=edit(s,"""      if ((Number(current.currentTime) || 0) >= total - MOBILE_PREWARM_EDGE_S) return false;
      return true;""","""      if ((Number(current.currentTime) || 0) >= total - MOBILE_PREWARM_EDGE_S && !fullyBuffered(current)) return false;
      return prewarmBudget(current);""")
s=edit(s,"""    if (!backgroundLoadAllowed()) return false;
    if (current.readyState < 3) return false;""","""    if (!backgroundLoadAllowed()) return false;
    if (!prewarmBudget(current) && reserveLinkForPlayback()) return false;
    if (current.readyState < 3) return false;""")
s=edit(s,"""    if (!clip || !currentClip || !nextClip || clip.id !== nextClip.id) return false;""","""    if (!clip || !currentClip ||
        (!(nextClip && clip.id === nextClip.id) && !(previousClip && clip.id === previousClip.id))) return false;""")
s=edit(s,"""    if (current.paused || current.ended || current.readyState < 2) return false;
    return true;
  }

  /* A gesture hint""","""    if (current.paused || current.ended || current.readyState < 2) return false;
    return prewarmBudget(current);
  }

  /* A gesture hint""")
s=edit(s,"""    if (reserveLinkForPlayback()) return false;
    if (!clip || !initiated""","""    if (connectionInfo().saveData || navigator.onLine === false) return false;
    if (!clip || !initiated""")
s=edit(s,"""    prepare(next);
    loadSource(next, src);
  }

  /* A deliberate forward drag""","""    prepare(next);
    if (loadSource(next, src)) warmStarts++;
  }

  /* A deliberate forward drag""")
s=edit(s,"""    prepare(next);
    loadSource(next, src);
    return true;
  }

  /* The drag ended""","""    prepare(next);
    if (loadSource(next, src)) warmStarts++;
    return true;
  }

  /* The drag ended""")
s=edit(s,"""    var incoming = next === current ? current : next;
    if (incoming !== current""","""    var incoming = next === current ? current : next;
    if (incoming !== current && incoming.getAttribute('src') === src && startupReady(incoming)) warmHits++;
    if (incoming !== current""")
# Never let a speculative stream compete with a stalled visible one; don't touch an admitted request.
s=edit(s,"""    if (video === current) armStallWatch(video);
  }

  function onMediaPause""","""    if (video === current) {
      if (!pending && !hiResPending && !hiResSwap && !stallRescue && !stallPending &&
          next && next !== current && !next.classList.contains('is-outgoing') &&
          nextSrc && nextSrc !== currentSrc && !prewarmBudget(current)) {
        releaseSlot(next);
        nextSrc = '';
        intentClip = null;
        warmCancels++;
      }
      armStallWatch(video);
    }
  }

  function onMediaPause""")
s=edit(s,"""    if (video !== current || !currentClip || pending || frozen) return;
    if (loopXfadeActive || loopXfadeHandback) return;""","""    if (video !== current || !currentClip || pending || frozen) return;
    // Re-evaluate when a slow transfer completes, even after the bounded retry window.
    if (isMobileDevice() && !warmTimer && !warmWanted && !connectionInfo().saveData &&
        navigator.onLine !== false && prewarmBudget(video) && !manualPaused && !document.hidden) {
      var candidate = warmTargetFor(nextClip);
      if (candidate && sourceFor(candidate) !== nextSrc && sourceFor(candidate) !== currentSrc) schedulePrewarm(nextClip);
    }
    if (loopXfadeActive || loopXfadeHandback) return;""")
s=edit(s,"""    if (rawFate) return false;
    if (!current || !currentClip || !currentSrc) return false;""","""    if (rawFate) return false;
    // On handhelds use the existing native loop; a third decoder can starve
    // the current picture and the only next-frame slot.
    if (isMobileDevice() && (reserveLinkForPlayback() || nextClip)) return false;
    if (!current || !currentClip || !currentSrc) return false;""")
s=edit(s,"      warm: warmClip ? warmClip.id : null,","      warm: warmClip ? warmClip.id : null,\n      warmStarts: warmStarts, warmHits: warmHits, warmCancels: warmCancels,")
save('player.js',s)
s=load('app.js')
assert hashlib.sha256(s.encode()).hexdigest()=='42dd4a3f65c9b059988ba43e91354b9109d68459984f106b0db257f9fe049eaf'
s=edit(s,"var STAGE_HINT_KEY = 'sanctuary.hint.seen';","var STAGE_HINT_KEY = 'sanctuary.hint.learned.v2';")
s=edit(s,"""    markStageHintSeen();
    renderStageHintCopy();
    el.stageHint.hidden = false;
    window.clearTimeout(state.stageHintTimer);
    state.stageHintTimer = window.setTimeout(function () {
      state.stageHintTimer = 0;
      hideStageHint();
    }, 3600);""","""    renderStageHintCopy();
    el.stageHint.hidden = false;
    // An impression does not prove the viewer learned the gesture.
    // Keep it until the first successful navigation, even on a slow link.""")
s=edit(s,"  function hideStageHint() {","""  function setSceneLoading(loading) {
    var notice = byId('stageLoadingNotice');
    if (notice) {
      notice.textContent = state.lang === 'ru' ? 'Загрузка сцены' : 'Loading scene';
      notice.hidden = !loading;
    }
    if (el.stage) el.stage.classList.toggle('is-scene-loading', Boolean(loading));
  }

  function hideStageHint() {""")
s=edit(s,"""    state.frameReady = true;
    dismissBootSplash();""","""    state.frameReady = true;
    setSceneLoading(false);
    if (state.index > 0 && !stageHintSeen()) markStageHintSeen();
    dismissBootSplash();""")
s=edit(s,"""  function clearFrameTimers() {
    clearControlsTimer();""","""  function clearFrameTimers() {
    setSceneLoading(false);
    clearControlsTimer();""")
s=edit(s,"""    state.errorOpen = true;
    state.frameReady = false;""","""    state.errorOpen = true;
    setSceneLoading(false);
    state.frameReady = false;""")
s=edit(s,"""    state.index = index;
    playbackSample = null;
    state.frameReady = false;""","""    state.index = index;
    playbackSample = null;
    state.frameReady = false;
    setSceneLoading(index > 0 || Boolean(opts.retry));""")
s=edit(s,"""  function commitSwipe(dy) {
    // Check the release, so a drag can begin during the previous fade.
    if (swipeTransitionLocked()) {
      dropSwipeIntent();
      return;
    }
    var before = state.index;
    if (dy < 0) {
      noteSwipe();
      nextFrame();
    } else {
      previousFrame();
    }
    if (state.index !== before) {
      state.swipeLockUntil = nowMs() + SWIPE_TRANSITION_LOCK_MS;
      goal('ys_swipe', { route: state.route, from: before + 1, to: state.index + 1 });
    }
  }""","""  function requestNavigation(direction) {
    // A single admission gate for all input. Until the accepted scene actually
    // presents, another swipe is an ambiguous retry, not permission to skip it.
    if (!state.inside || !state.session || !state.frameReady || state.paused ||
        state.entryPending || state.errorOpen || state.finaleOpen || state.storyActive ||
        swipeTransitionLocked()) {
      dropSwipeIntent();
      return false;
    }
    var before = state.index;
    if (direction > 0) {
      noteSwipe();
      nextFrame();
    } else {
      previousFrame();
    }
    if (state.index === before) return false;
    state.swipeLockUntil = nowMs() + SWIPE_TRANSITION_LOCK_MS;
    goal('ys_swipe', { route: state.route, from: before + 1, to: state.index + 1 });
    return true;
  }

  function commitSwipe(dy) {
    return requestNavigation(dy < 0 ? 1 : -1);
  }""")
s=edit(s,"""      if (event.deltaY > 0) nextFrame();
      else previousFrame();""","""      requestNavigation(event.deltaY > 0 ? 1 : -1);""")
s=edit(s,"""      if (event.key === 'ArrowDown' && state.inside && !state.finaleOpen && !state.paused && !state.errorOpen) {
        nextFrame();
      }
      if (event.key === 'ArrowUp' && state.inside && !state.finaleOpen && !state.paused && !state.errorOpen) {
        previousFrame();
      }""","""      if (event.key === 'ArrowDown' && state.inside && !state.finaleOpen && !state.paused && !state.errorOpen) {
        requestNavigation(1);
      }
      if (event.key === 'ArrowUp' && state.inside && !state.finaleOpen && !state.paused && !state.errorOpen) {
        requestNavigation(-1);
      }""")
s=edit(s,"""    if (!state.session || !state.inside || state.paused || state.finaleOpen || state.storyActive) return false;
    if (direction > 0""","""    if (!state.session || !state.inside || !state.frameReady || state.paused || state.finaleOpen || state.storyActive) return false;
    if (direction > 0""")
save('app.js',s)
# Version every changed asset, but not catalogue, score or unrelated legacy site.
for n in ('index.html','sw.js','app.js'):
    s=load(n)
    s=s.replace('concept-metrica-r4','concept-stream-r5')
    if n!='app.js':
        s=s.replace('player.js?v=247','player.js?v=concept-stream-r5').replace('style.css?v=247','style.css?v=concept-stream-r5')
    if n=='index.html':
        s=edit(s,'    <div class="stage-hint" id="stageHint"', '    <p id="stageLoadingNotice" class="stage-loading-notice" role="status" aria-live="polite" hidden></p>\n    <div class="stage-hint" id="stageHint"')
    save(n,s)
s=load('style.css')
s+='''
/* Prototype stream admission feedback: no layout movement or touch capture. */
.stage-loading-notice{position:absolute;z-index:9;bottom:calc(18dvh + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);margin:0;color:#fff;font:300 12px/1.5 var(--sans);letter-spacing:.06em;text-shadow:0 1px 8px #000;pointer-events:none;white-space:nowrap;opacity:0}
.stage-loading-notice[hidden]{display:none!important}
.is-scene-loading .stage-loading-notice:not([hidden]){animation:ys-stream-notice .22s ease .3s both}
@keyframes ys-stream-notice{from{opacity:0}to{opacity:.88}}
@media(prefers-reduced-motion:reduce){.is-scene-loading .stage-loading-notice:not([hidden]){animation:none;opacity:.88}}
'''
save('style.css',s)
print('Prototype-only stream controller, input gate, first-swipe hint and cache revision applied.')
