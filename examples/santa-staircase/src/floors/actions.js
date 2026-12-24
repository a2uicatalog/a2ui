import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1';

const SLEIGH_KNOTS = [
  [0.0, 30], [1.5, 70], [3.5, 210], [5.5, 350], [7.5, 490],
  [9.5, 630], [11.5, 770], [14.0, 860], [16.0, 990],
];
function sleighXAt(t) {
  const ct = Math.max(0, Math.min(16, t));
  for (let i = 1; i < SLEIGH_KNOTS.length; i++) {
    const [t0, x0] = SLEIGH_KNOTS[i - 1];
    const [t1, x1] = SLEIGH_KNOTS[i];
    if (ct <= t1) {
      const u = (ct - t0) / Math.max(0.0001, t1 - t0);
      return Math.round(x0 + u * (x1 - x0));
    }
  }
  return 770;
}


export function mount({ stage: stageArea, data, createProcessor, asset }) {
    const f3 = structuredClone(data);
    for (const c of f3.initialMessages[0].createSurface.components) if (c.component === 'AudioPlayer' && typeof c.url === 'string') c.url = asset('track_g.mp3');
    const dm0 = f3.initialMessages[0].createSurface.dataModel;
    if (dm0.audio) dm0.audio.src = asset('track_g.mp3');
    const sid = f3.surfaceId;
    const rmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let bonusCount = 0;
    let key = 'G';
    let lastMood = 'aurora';
    let clockState = 'paused';
    let anchorWall = performance.now();
    let anchorAudio = 0;
    let pendingMetaHandler = null;

    const getLiveClockPatches = (audio, forcedState = null) => {
      const t = audio ? Math.max(0, Math.min(16, Number((audio.currentTime || 0).toFixed(3)))) : 0;
      const st = forcedState || (audio && !audio.paused ? 'running' : 'paused');
      clockState = st;
      anchorWall = performance.now();
      anchorAudio = t;
      return {
        t,
        st,
        msgs: [
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/clock/t', value: t } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/clock/state', value: st } },
        ],
      };
    };

    const proc = createProcessor([basicCatalog], (action) => {
      const audio = stageArea.querySelector('audio');
      if (action.name === 'drop_bonus') {
        bonusCount += 1;
        const live = getLiveClockPatches(audio);
        const bx = sleighXAt(live.t);
        // When paused, offset bonusT by -0.36 s so the parcel is immediately visible mid-drop beneath Santa!
        const bt = live.st === 'paused' ? Number((live.t - 0.36).toFixed(3)) : live.t;
        proc.processMessages([
          ...live.msgs,
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/scene/bonusCount', value: bonusCount } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/scene/bonusT', value: bt } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/scene/bonusX', value: bx } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/scene/bonusLabel', value: `Drop a present (${bonusCount})` } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/stage/caption', value: `Present ${bonusCount} dropped from the sleigh.` } },
        ]);
      } else if (action.name === 'toggle_key') {
        key = key === 'G' ? 'C' : 'G';
        const src = key === 'G' ? asset('track_g.mp3') : asset('track_c.mp3');
        const wasPlaying = Boolean(audio && !audio.paused);
        const curT = audio ? audio.currentTime || 0 : 0;
        // Pause visual clock while the new MP3 loads so Santa never free-runs ahead!
        const live = getLiveClockPatches(audio, 'paused');
        proc.processMessages([
          ...live.msgs,
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/scene/key', value: key } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/scene/keyLabel', value: `Key: ${key} (change to ${key === 'G' ? 'C' : 'G'})` } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/audio/src', value: src } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/audio/desc', value: `Jingle Bells, played by our own synthesiser in ${key} major` } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/stage/caption', value: `Changing to ${key} major.` } },
        ]);
        if (audio) {
          if (pendingMetaHandler) {
            audio.removeEventListener('loadedmetadata', pendingMetaHandler);
            pendingMetaHandler = null;
          }
          const onMeta = () => {
            pendingMetaHandler = null;
            audio.currentTime = Math.min(curT, Math.max(0, (audio.duration || 16) - 0.05));
            if (wasPlaying) {
              audio.play().catch(() => {});
            }
          };
          pendingMetaHandler = onMeta;
          audio.addEventListener('loadedmetadata', onMeta, { once: true });
        }
      }
    }, { version: '1.0' });

    const init = structuredClone(f3.initialMessages[0]);
    init.createSurface.dataModel.clock.motionClass = rmQuery.matches ? 'reduced' : 'full';
    proc.onSurfaceCreated((s) => {
      const el = document.createElement('a2ui-surface');
      el.surface = s;
      stageArea.innerHTML = '';
      stageArea.appendChild(el);
    });
    proc.processMessages([init]);

    const onRmChange = (e) => {
      const audio = stageArea.querySelector('audio');
      const live = getLiveClockPatches(audio);
      proc.processMessages([
        ...live.msgs,
        { version: '1.0', updateDataModel: { surfaceId: sid, path: '/clock/motionClass', value: e.matches ? 'reduced' : 'full' } },
      ]);
    };
    rmQuery.addEventListener('change', onRmChange);

    const surface = proc.model.getSurface(sid);
    const checkMood = () => {
      const moodArr = surface?.dataModel?.get('/scene/mood');
      const chosen = Array.isArray(moodArr) && moodArr[0] ? moodArr[0] : 'aurora';
      if (chosen !== lastMood) {
        lastMood = chosen;
        const audio = stageArea.querySelector('audio');
        const live = getLiveClockPatches(audio);
        proc.processMessages([
          ...live.msgs,
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/scene/moodClass', value: `mood-${chosen}` } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/stage/caption', value: `Sky changed to ${chosen}.` } },
        ]);
      }
    };
    const onStageInteract = () => queueMicrotask(checkMood);
    stageArea.addEventListener('click', onStageInteract);
    stageArea.addEventListener('change', onStageInteract);

    let raf = 0;
    const wire = () => {
      const audio = stageArea.querySelector('audio');
      if (!audio) { raf = requestAnimationFrame(wire); return; }
      const patchClock = (t, st) => {
        const tv = Math.max(0, Math.min(16, Number(t.toFixed(3))));
        clockState = st;
        anchorWall = performance.now();
        anchorAudio = tv;
        proc.processMessages([
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/clock/t', value: tv } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/clock/state', value: st } },
        ]);
      };
      audio.addEventListener('play', () => patchClock(audio.currentTime, 'running'));
      audio.addEventListener('waiting', () => { if (!audio.paused) patchClock(audio.currentTime, 'paused'); });
      audio.addEventListener('stalled', () => { if (!audio.paused) patchClock(audio.currentTime, 'paused'); });
      audio.addEventListener('playing', () => { if (clockState !== 'running') patchClock(audio.currentTime, 'running'); });
      audio.addEventListener('pause', () => { if (!audio.ended) patchClock(audio.currentTime, 'paused'); });
      audio.addEventListener('seeked', () => patchClock(audio.currentTime, audio.paused ? 'paused' : 'running'));
      audio.addEventListener('ended', () => patchClock(16, 'paused'));

      const tick = () => {
        raf = requestAnimationFrame(tick);
        if (!audio.paused && clockState === 'running') {
          const t = audio.currentTime || 0;
          const expected = anchorAudio + (performance.now() - anchorWall) / 1000;
          if (Math.abs(t - expected) > 0.035) patchClock(t, 'running');
        }
      };
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(wire);
    return () => {
      cancelAnimationFrame(raf);
      rmQuery.removeEventListener('change', onRmChange);
      stageArea.removeEventListener('click', onStageInteract);
      stageArea.removeEventListener('change', onStageInteract);
      proc.dispose();
    };
  }
