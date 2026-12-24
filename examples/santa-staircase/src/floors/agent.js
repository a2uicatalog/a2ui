import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1';
import { santaCustomCatalog, CUSTOM_CATALOG_ID } from '../custom-catalog.js';
import { enqueueSessionTurn, subscribeSession, resetSession } from '../agent.js';

const AGENT_PRESETS = {
  victorian: { label: 'Victorian Classic', mood: 'aurora', houses: 6, key: 'G', style: 'victorian' },
  blizzard:  { label: 'North Pole Express', mood: 'blizzard', houses: 8, key: 'C', style: 'express' },
  starlight: { label: 'Midnight Starlight', mood: 'starlight', houses: 4, key: 'G', style: 'calm' },
};


function makeCueSheetRows(housesCount, activeBar = 0) {
  const names = [
    'Sleigh arrives',
    'First present',
    'Second present',
    'Third present',
    'Chorus',
    'Bells',
    'Last present',
    'Goodnight',
  ];
  return names.map((title, idx) => {
    const barNum = idx + 1;
    let status = 'Queued';
    if (activeBar > barNum) status = 'Delivered';
    else if (activeBar === barNum) status = 'ACTIVE';
    return { bar: `B${barNum}`, title: `${title} (${housesCount} houses)`, status };
  });
}


const NOTE = 'The answers here are prepared ones: no AI model is called. The SDK that turns them into A2UI screens is the real one, @a2ui/agent.';

export function mount({ stage: stageArea, createProcessor, asset }) {
  const sessionId = `visitor-${Math.random().toString(36).slice(2, 10)}`;
  let pendingPlan = null;
  let held = [];
  const getStageAudio = () => stageArea.querySelector('a2ui-santa-reactive-stage')?.renderRoot?.querySelector('audio');

  const scene = document.createElement('div');
  scene.className = 'st-agent-scene';
  const note = document.createElement('p');
  note.className = 'st-note';
  note.textContent = NOTE;
  const said = document.createElement('p');
  said.className = 'st-said';
  said.setAttribute('role', 'status');
  const reply = document.createElement('p');
  reply.className = 'st-reply';
  const director = document.createElement('div');
  const cards = document.createElement('div');
  const trace = document.createElement('details');
  trace.className = 'st-details';
  trace.innerHTML = '<summary>What the SDK was given and what it sent</summary><h3>Prepared answer (A2UI Express)</h3><pre tabindex="0"></pre><h3>A2UI messages</h3><pre tabindex="0"></pre>';
  const [express, wire] = trace.querySelectorAll('pre');
  const left = document.createElement('div');
  left.append(note, director, said, reply);
  const grid = document.createElement('div');
  grid.className = 'st-agent';
  grid.append(scene, left, cards);
  stageArea.replaceChildren(grid, trace);

  const onEvent = (name, payload) => {
    const audio = getStageAudio();
    const playingNow = Boolean(audio && !audio.paused);
    if (name === 'meta') {
      held = [];
      express.textContent = '';
      wire.textContent = '';
      said.textContent = 'Working…';
      reply.textContent = '';
    } else if (name === 'text') {
      reply.textContent += payload.text;
    } else if (name === 'token') {
      express.textContent += payload.chunk;
    } else if (name === 'a2ui') {
      const instant = new Set(['/stage/skyDrops', '/stage/dropDensity', '/stage/bannerText', '/stage/note']);
      const now = [];
      for (const m of payload.messages) {
        wire.textContent += `${JSON.stringify(m)}\n`;
        const u = m.updateDataModel;
        if (u?.surfaceId === 'f7-stage') mirror(u);
        if (playingNow && u?.surfaceId === 'f7-stage' && !instant.has(u.path) && !u.path.startsWith('/stage/pending')) held.push(m);
        else now.push(m);
      }
      if (now.length) proc.processMessages(now);
    } else if (name === 'refused') {
      said.textContent = 'Refused, and nothing changed. The request asked for a script and 999 houses: the SDK rejected the script because it is not a component in the catalogue, and our range check rejected the 999 houses (3 to 8 are allowed).';
      wire.textContent = `SDK: ${payload.sdkReason}\nRange check: ${payload.rangeReason}`;
    } else if (name === 'done') {
      pendingPlan = null;
      if (playingNow && held.length) {
        const next = (Math.min(8, Math.floor((audio.currentTime || 0) / 2) + 1) % 8) + 1;
        const label = payload.plan?.label || 'Your change';
        pendingPlan = { targetBar: next, messages: [...held] };
        proc.processMessages([
          { version: '1.0', updateDataModel: { surfaceId: 'f7-stage', path: '/stage/pendingBar', value: next } },
          { version: '1.0', updateDataModel: { surfaceId: 'f7-stage', path: '/stage/pendingLabel', value: label } },
        ]);
        said.textContent = `Done. The scene changes at the start of bar ${next}.`;
      } else {
        if (held.length) proc.processMessages(held);
        said.textContent = `Done: ${payload.messages.length} messages from the SDK.`;
      }
    }
  };

  // What was asked for in words is shown on the chips and the slider too, so that they agree with the scene.
  const mirror = ({ path, value }) => {
    const to = {
      '/stage/arrangement': ['/brief/arrangement', [value]],
      '/stage/houses': ['/brief/houses', value],
      '/stage/mood': ['/brief/preset', [value === 'aurora' ? 'victorian' : value]],
    }[path];
    if (to) proc.processMessages([{ version: '1.0', updateDataModel: { surfaceId: 'f7-director', path: to[0], value: to[1] } }]);
  };

  const run = ({ testInvalid = false, briefOverride = null, actionMessage = null } = {}) => {
    const dm = proc.model.getSurface('f7-director')?.dataModel;
    const pick = (path, fallback) => { const v = dm?.get(path); return Array.isArray(v) && v[0] ? v[0] : fallback; };
    const preset = pick('/brief/preset', 'victorian');
    const audio = getStageAudio();
    const isPlaying = Boolean(audio && !audio.paused);
    enqueueSessionTurn({
      sessionId,
      arrangement: pick('/brief/arrangement', 'classic'),
      preset,
      brief: briefOverride ?? String(dm?.get('/brief/text') || '').trim(),
      houses: Math.max(3, Math.min(8, Math.round(Number(dm?.get('/brief/houses') ?? AGENT_PRESETS[preset].houses)))),
      currentBar: isPlaying ? Math.min(8, Math.floor((audio.currentTime || 0) / 2) + 1) : 0,
      isPlaying,
      testInvalid,
      actionMessage,
    }).promise.catch((err) => { console.warn(err); said.textContent = 'That request was not accepted. Nothing changed.'; });
  };

  const proc = createProcessor([basicCatalog, santaCustomCatalog], (action) => {
    const fixed = {
      preset_manifest: 'Build an interactive gift manifest with delivery checkboxes and an encore button',
      preset_harmony: 'Create a musical harmony and tempo dashboard card for this arrangement',
      preset_controls: 'Build an interactive sleigh control board with a slider, checkbox, and blizzard button',
    };
    if (action.name === 'agent_compose') run();
    else if (action.name === 'agent_test_repair') run({ testInvalid: true });
    else if (action.name === 'agent_reset_session') {
      resetSession(sessionId);
      cleanup();
      cleanup = mount({ stage: stageArea, createProcessor, asset });
    } else if (fixed[action.name]) run({ briefOverride: fixed[action.name] });
    else {
      run({
        briefOverride: String(action.context?.brief || action.name),
        actionMessage: { version: '1.0', action: {
          name: action.name,
          surfaceId: action.surfaceId || 'f7-cuesheet',
          sourceComponentId: action.sourceComponentId || 'agent_btn',
          timestamp: new Date().toISOString(),
          context: action.context || {},
        } },
      });
    }
  });

  const button = (id, label, event, variant = 'default') => [
    { id: `${id}_l`, component: 'Text', text: label, variant: 'body' },
    { id, component: 'Button', child: `${id}_l`, variant, action: { event: { name: event } } },
  ];
  const chips = (id, label, path, options) => ({ id, component: 'ChoicePicker', label, variant: 'mutuallyExclusive', displayStyle: 'chips',
    value: { '@path': path }, options: options.map(([l, value]) => ({ label: l, value })) });
  const dirMsg = { version: '1.0', createSurface: {
    surfaceId: 'f7-director', catalogId: basicCatalog.id,
    components: [
      { id: 'root', component: 'Card', child: 'col', accessibility: { label: 'Your requests' } },
      { id: 'col', component: 'Column', children: ['ask', 'send', 'more', 'arr', 'sky', 'houses', 'safety'] },
      { id: 'ask', component: 'TextField', label: 'What would you like? For example: chocolate rain with jazz and 8 houses', value: { '@path': '/brief/text' } },
      ...button('send', 'Send request', 'agent_compose', 'primary'),
      { id: 'more', component: 'Row', children: ['gifts', 'music', 'board'] },
      ...button('gifts', 'Gift checklist', 'preset_manifest'),
      ...button('music', 'About the music', 'preset_harmony'),
      ...button('board', 'Sleigh controls', 'preset_controls'),
      chips('arr', 'Music', '/brief/arrangement', [['Brass', 'classic'], ['Music box', 'musicbox'], ['Jazz', 'jazz']]),
      chips('sky', 'Sky', '/brief/preset', [['Northern lights', 'victorian'], ['Blizzard', 'blizzard'], ['Starlight', 'starlight']]),
      { id: 'houses', component: 'Slider', label: 'Houses', min: 3, max: 8, steps: 5, value: { '@path': '/brief/houses' } },
      { id: 'safety', component: 'Row', children: ['hostile', 'reset'] },
      ...button('hostile', 'Try a hostile request', 'agent_test_repair'),
      ...button('reset', 'Start again', 'agent_reset_session'),
    ],
    dataModel: { brief: { arrangement: ['classic'], preset: ['victorian'], text: '', houses: 6 } },
  } };

    const stageMsg = {
      version: '1.0',
      createSurface: {
        surfaceId: 'f7-stage',
        catalogId: basicCatalog.id,
        components: [
          { id: 'root', component: 'Card', child: 'col' },
          { id: 'col', component: 'Column', children: ['stage'] },
          {
            id: 'stage',
            component: 'SantaReactiveStage',
            catalogId: CUSTOM_CATALOG_ID,
            audioUrl: { '@path': '/stage/audioUrl' },
            mood: { '@path': '/stage/mood' },
            houseCount: { '@path': '/stage/houses' },
            accentNote: { '@path': '/stage/note' },
            pendingBar: { '@path': '/stage/pendingBar' },
            pendingLabel: { '@path': '/stage/pendingLabel' },
            skyDrops: { '@path': '/stage/skyDrops' },
            dropDensity: { '@path': '/stage/dropDensity' },
            bannerText: { '@path': '/stage/bannerText' },
            arrangement: { '@path': '/stage/arrangement' },
            loop: true,
            title: 'Santa over the rooftops, as you asked for it',
          },
        ],
        dataModel: {
          stage: {
            audioUrl: './track_g.mp3',
            mood: 'aurora',
            houses: 6,
            pendingBar: 0,
            pendingLabel: '',
            skyDrops: 'snow',
            dropDensity: 1.0,
            bannerText: '',
            arrangement: 'classic',
            note: 'Victorian Classic: 6 houses, G major',
          },
        },
      },
    };

    const cueMsg = {
      version: '1.0',
      createSurface: {
        surfaceId: 'f7-cuesheet',
        catalogId: basicCatalog.id,
        components: [
          { id: 'root', component: 'Card', child: 'col' },
          { id: 'col', component: 'Column', children: ['hdr', 'sum', 'cue_list'] },
          { id: 'hdr', component: 'Text', text: 'The song, bar by bar', variant: 'body' },
          { id: 'sum', component: 'Text', text: { '@path': '/summary' }, variant: 'caption' },
          { id: 'cue_list', component: 'List', direction: 'vertical', children: { componentId: 'cue_row', path: '/cues' } },
          { id: 'cue_row', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['c_bar', 'c_title', 'c_status'] },
          { id: 'c_bar', component: 'Text', text: { '@path': 'bar' }, variant: 'caption' },
          { id: 'c_title', component: 'Text', text: { '@path': 'title' }, variant: 'caption' },
          { id: 'c_status', component: 'Text', text: { '@path': 'status' }, variant: 'caption' },
        ],
        dataModel: {
          summary: 'Ask for something and this card changes too.',
          cues: makeCueSheetRows(6, 0),
        },
      },
    };


  proc.onSurfaceCreated((s) => {
    const el = document.createElement('a2ui-surface');
    el.surface = s;
    ({ 'f7-director': director, 'f7-stage': scene }[s.id] || cards).replaceChildren(el);
  });
  proc.processMessages([dirMsg, stageMsg, cueMsg]);
  const unsubscribe = subscribeSession(sessionId, (name, payload) => {
    try { onEvent(name, payload); } catch (err) { console.error(err); }
  });

    const onBar = (e) => {
      const bar = e.detail.bar;
      let appliedPlan = false;
      if (pendingPlan && bar === pendingPlan.targetBar) {
        const plan = pendingPlan;
        pendingPlan = null;
        appliedPlan = true;
        proc.processMessages(plan.messages);
      }
      const stageSurface = proc.model.getSurface('f7-stage');
      const cueSurface = proc.model.getSurface('f7-cuesheet');
      const hc = Number(stageSurface?.dataModel?.get('/stage/houses') ?? 6);
      // Only update /cues if Surface 3 currently renders a cue list (don't overwrite generative Manifest/Harmony UIs!)
      if (cueSurface?.componentsModel?.has('cue_list') || cueSurface?.componentsModel?.has('cueList')) {
        proc.processMessages([
          { version: '1.0', updateDataModel: { surfaceId: 'f7-cuesheet', path: '/cues', value: makeCueSheetRows(hc, bar) } },
        ]);
      }
      if (appliedPlan) {
        proc.processMessages([
          { version: '1.0', updateDataModel: { surfaceId: 'f7-stage', path: '/stage/pendingBar', value: 0 } },
          { version: '1.0', updateDataModel: { surfaceId: 'f7-stage', path: '/stage/pendingLabel', value: '' } },
        ]);
      }
    };

  stageArea.addEventListener('santa-bar-change', onBar);

  let cleanup = () => {
    unsubscribe();
    stageArea.removeEventListener('santa-bar-change', onBar);
    proc.dispose();
  };
  return () => cleanup();
}
