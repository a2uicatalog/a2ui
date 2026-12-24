import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1';

const EXTRA_HOUSES = [
  { name: 'No. 5 Clock', wall: '%23613e6e', roof: '%231f2b44', lit: '0', star: '0', armed: true, badge: 'Waiting' },
  { name: 'No. 6 Star',  wall: '%237a3249', roof: '%231e2d48', lit: '0', star: '0', armed: true, badge: 'Waiting' },
  { name: 'No. 7 Holly', wall: '%232b4f6e', roof: '%231a2942', lit: '0', star: '0', armed: true, badge: 'Waiting' },
  { name: 'No. 8 Carol', wall: '%235c4a2b', roof: '%2324304a', lit: '0', star: '0', armed: true, badge: 'Waiting' },
];


export function mount({ stage: stageArea, data, createProcessor, asset }) {
    const f4 = structuredClone(data);
    for (const c of f4.initialMessages[0].createSurface.components) if (c.component === 'AudioPlayer' && typeof c.url === 'string') c.url = asset('track_g.mp3');
    const dm0 = f4.initialMessages[0].createSurface.dataModel;
    if (dm0.audio) dm0.audio.src = asset('track_g.mp3');
    const sid = f4.surfaceId;
    let lastLitCount = -1;

    const proc = createProcessor([basicCatalog], (action) => {
      const surface = proc.model.getSurface(sid);
      const cur = structuredClone(surface?.dataModel?.get('/houses') || []);
      if (action.name === 'add_house' && cur.length < 8) {
        const next = structuredClone(EXTRA_HOUSES[(cur.length - 4 + 8) % EXTRA_HOUSES.length]);
        next.name = `No. ${cur.length + 1} ${next.name.split(' ').slice(2).join(' ')}`;
        cur.push(next);
        lastLitCount = -1;
        proc.processMessages([
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/houses', value: cur } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/stage/countLabel', value: `${cur.length} houses` } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/stage/caption', value: `Added ${next.name}.` } },
        ]);
      } else if (action.name === 'remove_house' && cur.length > 2) {
        const removed = cur.pop();
        lastLitCount = -1;
        proc.processMessages([
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/houses', value: cur } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/stage/countLabel', value: `${cur.length} houses` } },
          { version: '1.0', updateDataModel: { surfaceId: sid, path: '/stage/caption', value: `Removed ${removed.name}.` } },
        ]);
      }
    }, { version: '1.0' });

    proc.onSurfaceCreated((s) => {
      const el = document.createElement('a2ui-surface');
      el.surface = s;
      stageArea.innerHTML = '';
      stageArea.appendChild(el);
    });
    proc.processMessages(structuredClone(f4.initialMessages));

    const surface = proc.model.getSurface(sid);
    // Exact 2.0 s musical bar downbeats (Bar 2 = 2.0 s lights House 1, Bar 3 = 4.0 s lights House 2, ...)
    const syncIndexedHouses = (t, fromCheckbox = false) => {
      const arr = surface?.dataModel?.get('/houses') || [];
      const litCount = t < 1.98 ? 0 : Math.min(arr.length, Math.floor(t / 2.0));
      if (!fromCheckbox && litCount === lastLitCount) return;
      lastLitCount = litCount;
      const msgs = [];
      let deliveredArmed = 0;
      for (let i = 0; i < arr.length; i++) {
        const armed = Boolean(arr[i]?.armed);
        const shouldLit = i < litCount && armed;
        if (shouldLit) deliveredArmed += 1;
        const targetLit = shouldLit ? '1' : '0';
        const targetBadge = !armed ? 'Skipped' : (shouldLit ? 'Delivered' : 'Waiting');
        if (arr[i].lit !== targetLit) {
          msgs.push({ version: '1.0', updateDataModel: { surfaceId: sid, path: `/houses/${i}/lit`, value: targetLit } });
          msgs.push({ version: '1.0', updateDataModel: { surfaceId: sid, path: `/houses/${i}/star`, value: targetLit } });
        }
        if (arr[i].badge !== targetBadge) {
          msgs.push({ version: '1.0', updateDataModel: { surfaceId: sid, path: `/houses/${i}/badge`, value: targetBadge } });
        }
      }
      if (msgs.length > 0) {
        let capText;
        if (fromCheckbox && litCount === 0) {
          capText = 'Ticked houses get a present as the music plays.';
        } else if (litCount === 0) {
          capText = 'Back to the start.';
        } else {
          capText = `Bar ${litCount + 1}: ${deliveredArmed} houses have their present.`;
        }
        msgs.push({ version: '1.0', updateDataModel: { surfaceId: sid, path: '/stage/caption', value: capText } });
        proc.processMessages(msgs);
      }
    };

    const onCheckboxChange = () => {
      const audio = stageArea.querySelector('audio');
      queueMicrotask(() => syncIndexedHouses(audio ? audio.currentTime || 0 : 0, true));
    };
    stageArea.addEventListener('change', onCheckboxChange);

    let raf = 0;
    const stopLoop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };
    const wire = () => {
      const audio = stageArea.querySelector('audio');
      if (!audio) { raf = requestAnimationFrame(wire); return; }
      const tick = () => {
        if (audio.paused) { raf = 0; return; }
        syncIndexedHouses(audio.currentTime || 0, false);
        raf = requestAnimationFrame(tick);
      };
      // Zero idle 60 Hz rAF when paused!
      audio.addEventListener('play', () => { stopLoop(); raf = requestAnimationFrame(tick); });
      audio.addEventListener('pause', () => { stopLoop(); syncIndexedHouses(audio.currentTime || 0, false); });
      audio.addEventListener('ended', () => { stopLoop(); syncIndexedHouses(audio.currentTime || 16, false); });
      audio.addEventListener('seeked', () => { lastLitCount = -1; syncIndexedHouses(audio.currentTime || 0, false); });
    };
    raf = requestAnimationFrame(wire);
    return () => {
      stopLoop();
      stageArea.removeEventListener('change', onCheckboxChange);
      proc.dispose();
    };
  }
