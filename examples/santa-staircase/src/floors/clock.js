import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1';

export function mount({ stage: stageArea, data, createProcessor, asset }) {
    const f2 = structuredClone(data);
    for (const c of f2.initialMessages[0].createSurface.components) if (c.component === 'AudioPlayer' && typeof c.url === 'string') c.url = asset('track_g.mp3');
    const dm0 = f2.initialMessages[0].createSurface.dataModel;
    if (dm0.audio) dm0.audio.src = asset('track_g.mp3');
    const rmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const proc = createProcessor([basicCatalog], undefined, { version: '1.0' });
    const init = structuredClone(f2.initialMessages[0]);
    init.createSurface.dataModel.clock.motionClass = rmQuery.matches ? 'reduced' : 'full';

    proc.onSurfaceCreated((s) => {
      const el = document.createElement('a2ui-surface');
      el.surface = s;
      stageArea.innerHTML = '';
      stageArea.appendChild(el);
    });
    proc.processMessages([init]);

    const sid = f2.surfaceId;
    let raf = 0;
    let lastBar = -1;
    let clockState = 'paused';
    let anchorWall = performance.now();
    let anchorAudio = 0;
    let dragging = false;
    let lastSliderSeekTarget = -1;
    let lastScrub = 0;
    let toggle = 0;

    const onRmChange = (e) => {
      proc.processMessages([
        { version: '1.0', updateDataModel: { surfaceId: sid, path: '/clock/motionClass', value: e.matches ? 'reduced' : 'full' } },
      ]);
    };
    rmQuery.addEventListener('change', onRmChange);

    const patchClock = (t, st, force = false) => {
      let tv = Math.max(0, Math.min(16, Number(t.toFixed(3))));
      if (force && tv === 0) { toggle = 1 - toggle; tv = toggle ? 0.0001 : 0; }
      clockState = st;
      anchorWall = performance.now();
      anchorAudio = tv;
      proc.processMessages([
        { version: '1.0', updateDataModel: { surfaceId: sid, path: '/clock/t', value: tv } },
        { version: '1.0', updateDataModel: { surfaceId: sid, path: '/clock/state', value: st } },
      ]);
    };
    const syncBar = (t) => {
      const idx = Math.min(7, Math.max(0, Math.floor(t / 2)));
      if (idx !== lastBar) {
        lastBar = idx;
        proc.processMessages(f2.barEvents[idx].messages);
      }
    };

    let winEndDrag = null;
    const wire = () => {
      const audio = stageArea.querySelector('audio');
      const slider = stageArea.querySelector('input[type="range"]');
      if (!audio || !slider) { raf = requestAnimationFrame(wire); return; }

      const pauseForScrub = () => {
        if (!audio.paused) audio.pause();
        if (clockState !== 'paused') {
          clockState = 'paused';
          proc.processMessages([{ version: '1.0', updateDataModel: { surfaceId: sid, path: '/clock/state', value: 'paused' } }]);
        }
      };

      const seekAudioFromSlider = (v) => {
        anchorAudio = v;
        anchorWall = performance.now();
        // Only arm lastSliderSeekTarget when audio.currentTime will actually mutate and emit `seeked`!
        if (Math.abs((audio.currentTime || 0) - v) > 0.01) {
          lastSliderSeekTarget = v;
          audio.currentTime = v;
        }
        syncBar(v);
      };

      slider.addEventListener('pointerdown', () => { dragging = true; pauseForScrub(); });
      winEndDrag = () => {
        if (!dragging) return;
        dragging = false;
        seekAudioFromSlider(Number(slider.value));
      };
      window.addEventListener('pointerup', winEndDrag);
      window.addEventListener('pointercancel', winEndDrag);

      slider.addEventListener('change', () => {
        pauseForScrub();
        seekAudioFromSlider(Number(slider.value));
      });
      slider.addEventListener('input', () => {
        pauseForScrub();
        const v = Number(slider.value);
        anchorAudio = v;
        anchorWall = performance.now();
        const now = performance.now();
        if (now - lastScrub >= 65) {
          lastScrub = now;
          seekAudioFromSlider(v);
        }
      });

      audio.addEventListener('play', () => { lastBar = -1; patchClock(audio.currentTime, 'running', audio.currentTime === 0); syncBar(audio.currentTime); });
      audio.addEventListener('waiting', () => { if (!audio.paused) patchClock(audio.currentTime, 'paused'); });
      audio.addEventListener('stalled', () => { if (!audio.paused) patchClock(audio.currentTime, 'paused'); });
      audio.addEventListener('playing', () => { if (clockState !== 'running') patchClock(audio.currentTime, 'running'); });
      audio.addEventListener('pause', () => { if (!dragging && !audio.ended && clockState !== 'paused') patchClock(audio.currentTime, 'paused'); });
      audio.addEventListener('seeked', () => {
        if (lastSliderSeekTarget >= 0 && Math.abs((audio.currentTime || 0) - lastSliderSeekTarget) < 0.04) {
          lastSliderSeekTarget = -1;
          return;
        }
        lastSliderSeekTarget = -1;
        lastBar = -1;
        patchClock(audio.currentTime, audio.paused ? 'paused' : 'running');
        syncBar(audio.currentTime);
      });
      audio.addEventListener('ended', () => patchClock(16, 'paused'));

      const tick = () => {
        raf = requestAnimationFrame(tick);
        if (!dragging && !audio.paused && clockState === 'running') {
          const t = audio.currentTime || 0;
          const expected = anchorAudio + (performance.now() - anchorWall) / 1000;
          if (Math.abs(t - expected) > 0.035) patchClock(t, 'running');
          syncBar(t);
          showOnSlider(t);
        }
      };
      // The picture moves by itself between messages; the slider is moved here, without sending any.
      const showOnSlider = (t) => {
        slider.value = String(t);
        const text = [...(slider.closest('.a2ui-slider-container')?.querySelector('.a2ui-slider-value')?.childNodes || [])].find((n) => n.nodeType === 3 && n.data);
        const shown = String(Math.round(t * 10) / 10);
        if (text && text.data !== shown) text.data = shown;
      };
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(wire);
    return () => {
      cancelAnimationFrame(raf);
      rmQuery.removeEventListener('change', onRmChange);
      if (winEndDrag) {
        window.removeEventListener('pointerup', winEndDrag);
        window.removeEventListener('pointercancel', winEndDrag);
      }
      proc.dispose();
    };
  }
