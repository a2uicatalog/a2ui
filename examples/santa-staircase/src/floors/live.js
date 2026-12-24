import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1';
import { santaCustomCatalog, CUSTOM_CATALOG_ID } from '../custom-catalog.js';

const METER = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 420 56' width='420' height='56'%3E"
  + "%3Crect width='420' height='56' rx='8' fill='%230d182f' stroke='%2328406e'/%3E"
  + "%3Crect x='12' y='10' width='${/levels/bass}' height='10' rx='3' fill='%232db87a'/%3E"
  + "%3Crect x='12' y='24' width='${/levels/mid}' height='10' rx='3' fill='%23f5c65c'/%3E"
  + "%3Crect x='12' y='38' width='${/levels/high}' height='10' rx='3' fill='%235cb3ff'/%3E%3C/svg%3E";

export function mount({ stage, createProcessor }) {
  const proc = createProcessor([basicCatalog, santaCustomCatalog]);
  proc.onSurfaceCreated((s) => {
    const el = document.createElement('a2ui-surface');
    el.surface = s;
    stage.replaceChildren(el);
  });
  proc.processMessages([{
    version: '1.0',
    createSurface: {
      surfaceId: 'floor-live',
      catalogId: basicCatalog.id,
      components: [
        { id: 'root', component: 'Card', child: 'col', accessibility: { label: 'Santa, moving with the music' } },
        { id: 'col', component: 'Column', children: ['scene', 'mood', 'compare', 'meter', 'readout'] },
        { id: 'scene', component: 'SantaReactiveStage', catalogId: CUSTOM_CATALOG_ID, audioUrl: './track_g.mp3',
          mood: { '@path': '/sky/0' }, houseCount: 6, enableStressTelemetry: true, title: 'Santa flying over Victorian rooftops, moving with the music' },
        { id: 'mood', component: 'ChoicePicker', label: 'Sky', variant: 'mutuallyExclusive', displayStyle: 'chips', value: { '@path': '/sky' },
          options: [{ label: 'Northern lights', value: 'aurora' }, { label: 'Blizzard', value: 'blizzard' }, { label: 'Starlight', value: 'starlight' }] },
        { id: 'compare', component: 'ChoicePicker', label: 'Compare: also send the sound levels to a plain Basic Catalog picture, 25 times a second', variant: 'mutuallyExclusive', displayStyle: 'chips', value: { '@path': '/compare' },
          options: [{ label: 'Off', value: 'off' }, { label: 'On', value: 'on' }] },
        { id: 'meter', component: 'Image', url: { '@call': 'formatString', args: { value: METER } }, description: 'Three bars for bass, middle and high sounds', fit: 'contain' },
        { id: 'readout', component: 'Text', text: { '@path': '/readout' }, variant: 'caption' },
      ],
      dataModel: { sky: ['aurora'], compare: ['off'], levels: { bass: 40, mid: 30, high: 20 }, readout: 'Play the music and switch this on to time each new picture on your device.' },
    },
  }]);
  const surface = proc.model.getSurface('floor-live');
  const send = (path, value) => {
    const m = { version: '1.0', updateDataModel: { surfaceId: 'floor-live', path, value } };
    proc.processMessages([m]);
    return JSON.stringify(m).length;
  };
  let last = 0; let ticks = 0; let bytes = 0; let busy = false;
  const times = [];
  const onSample = (e) => {
    if (surface?.dataModel?.get('/compare')?.[0] !== 'on' || e.detail.nowMs - last < 40) return;
    last = e.detail.nowMs;
    const width = (v) => Math.max(8, Math.round(v * 390));
    const t0 = performance.now();
    bytes += send('/levels', { bass: width(e.detail.bass), mid: width(e.detail.mid), high: width(e.detail.high) });
    ticks += 1;
    const picture = stage.querySelector('a2ui-image');
    if (!picture || busy) return;
    busy = true;
    Promise.resolve(picture.updateComplete).then(() => picture.querySelector('img')?.decode()).catch(() => {}).finally(() => {
      busy = false;
      times.push(performance.now() - t0);
      if (times.length > 40) times.shift();
      if (ticks % 8) return;
      const middle = [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];
      send('/readout', `${ticks} messages sent (${(bytes / 1024).toFixed(1)} KB). A new picture takes ${middle.toFixed(1)} ms here (middle of the last ${times.length}).`);
    });
  };
  stage.addEventListener('santa-fft-sample', onSample);
  return () => { stage.removeEventListener('santa-fft-sample', onSample); proc.dispose(); };
}
