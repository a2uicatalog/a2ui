import { MessageProcessor } from '@a2ui/web_core';
import { injectBasicCatalogStyles, setMarkdownRenderer } from '@a2ui/web_core/catalogs/basic/v1';
import '@a2ui/lit';
import { FLOORS } from './floors.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
setMarkdownRenderer((text) => {
  const m = /^(#{1,3}) (.*)$/s.exec(String(text ?? ''));
  return m ? `<h${m[1].length + 1}>${esc(m[2])}</h${m[1].length + 1}>` : `<p>${esc(text ?? '')}</p>`;
});
injectBasicCatalogStyles();

// The page's policy has no 'unsafe-eval': tell zod not to try it. This runs before the agent floor's script loads.
(globalThis.__zod_globalConfig ??= {}).jitless = true;

const asset = (name) => new URL(name, import.meta.url).href;
const app = document.getElementById('santa-app');
const make = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k.includes('-') || k === 'role') el.setAttribute(k, v); else el[k] = v;
  el.append(...kids);
  return el;
};

const tabs = make('div', { className: 'st-tabs', role: 'tablist', 'aria-label': 'Floors' });
const line = make('p', { className: 'st-line', id: 'st-line', 'aria-live': 'polite' });
const play = make('button', { type: 'button', className: 'st-play' });
const tour = make('button', { type: 'button', className: 'st-tour', textContent: 'Play the tour' });
const bar = make('div', { className: 'st-bar' }, line, make('div', { className: 'st-buttons' }, tour, play));
const stage = make('div', { className: 'st-stage', id: 'st-stage', role: 'tabpanel', tabIndex: -1 });
const facts = make('div');
const details = make('details', { className: 'st-details' }, make('summary', { textContent: 'Details' }), facts);
const silent = make('p', { className: 'st-silent', role: 'alert', hidden: true, textContent: 'The sound could not be played, so this floor is silent. Your browser or network may be blocking it.' });
const blocked = () => { silent.hidden = false; };
// An audio element's error does not bubble, so it is caught on the way down. The film floor says so itself, inside its frame.
stage.addEventListener('error', (e) => { if (e.target?.tagName === 'AUDIO') blocked(); }, true);
stage.addEventListener('playing', () => { silent.hidden = true; }, true);
app.replaceChildren(tabs, bar, silent, stage, details);

// Counted on this page, as it runs: what was sent to draw and to change the screen.
let count;
const size = (m) => new TextEncoder().encode(JSON.stringify(m)).length;
function createProcessor(catalogs, onAction) {
  const proc = new MessageProcessor(catalogs, onAction, { version: '1.0' });
  const send = proc.processMessages.bind(proc);
  const mine = count;
  // A floor that has been left may still get a late player event: ignore what arrives after it is closed.
  let closed = false;
  const dispose = proc.dispose.bind(proc);
  proc.dispose = () => { closed = true; dispose(); };
  proc.processMessages = (messages) => {
    if (closed) return undefined;
    for (const m of messages) {
      if (m.createSurface) { mine.first += size(m); } else { mine.changes += 1; mine.changeBytes += size(m); }
    }
    return send(messages);
  };
  return proc;
}

// The floor's players: native ones in the page, or the one inside our own component.
const audios = () => [
  ...stage.querySelectorAll('audio'),
  ...[...stage.querySelectorAll('iframe')].flatMap((f) => [...(f.contentDocument?.querySelectorAll('audio') || [])]),
  ...[...stage.querySelectorAll('a2ui-santa-reactive-stage')].map((e) => e.renderRoot?.querySelector('audio')).filter(Boolean),
];
// A floor in a frame has its own play button, which also starts its picture: the page's button presses that one.
const frameButton = () => [...(stage.querySelector('iframe')?.contentDocument?.querySelectorAll('button') || [])].find((b) => b.textContent.includes('Play Santa'));
// While the component swaps its track it is silent for a moment but will carry on: that still counts as playing.
const swapping = () => [...stage.querySelectorAll('a2ui-santa-reactive-stage')].some((e) => e._pendingMetaHandler && e._wantPlay);
const playing = () => audios().some((a) => !a.paused) || swapping();
let current = 0;
let cleanup = null;
let turn = 0;

function paint() {
  const f = FLOORS[current];
  play.hidden = !f.sound;
  const label = playing() ? 'Pause music' : 'Play music';
  if (play.textContent !== label) play.textContent = label;
  play.disabled = f.frame ? !frameButton() : audios().length === 0;
  if (details.open && count) {
    const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
    facts.replaceChildren(
      make('p', { textContent: f.uses }),
      make('p', { textContent: f.frame ? 'This floor is its own page, shown in a frame.'
        : `Sent to draw the screen: ${kb(count.first)}. Changes sent since: ${count.changes} (${kb(count.changeBytes)}). Counted in your browser as you use it.` }),
    );
  }
}
play.addEventListener('click', () => {
  const list = audios();
  if (frameButton()) frameButton().click();
  else if (playing()) {
    stage.querySelectorAll('a2ui-santa-reactive-stage').forEach((e) => e.pauseAudio());
    list.forEach((a) => a.pause());
  }
  else list[0]?.play().catch((e) => { if (e?.name !== 'AbortError') blocked(); });
});
details.addEventListener('toggle', paint);
for (const type of ['play', 'pause']) stage.addEventListener(type, paint, true);
// The player inside our own component does not send its events out of the component, so look as well.
setInterval(paint, 150);

// A slider's number is shown to one decimal place at most. Only the text of the node is changed, so the renderer can still update it.
new MutationObserver(() => {
  for (const span of stage.querySelectorAll('.a2ui-slider-value')) {
    for (const node of span.childNodes) {
      if (node.nodeType === 3 && /\.\d{2,}/.test(node.data)) node.data = String(Math.round(Number(node.data) * 10) / 10);
    }
  }
}).observe(stage, { subtree: true, childList: true, characterData: true });

async function open(i) {
  const mine = ++turn;
  current = i;
  silent.hidden = true;
  const f = FLOORS[i];
  audios().forEach((a) => a.pause());
  try { cleanup?.(); } catch (e) { console.warn(e); }
  cleanup = null;
  count = { first: 0, changes: 0, changeBytes: 0 };
  [...tabs.children].forEach((b, n) => {
    b.setAttribute('aria-selected', String(n === i));
    b.tabIndex = n === i ? 0 : -1;
  });
  stage.setAttribute('aria-labelledby', `st-tab-${i + 1}`);
  stage.dataset.floor = f.id;
  app.dataset.floor = f.id;
  line.replaceChildren(make('strong', { textContent: `Floor ${i + 1} of ${FLOORS.length}: ${f.title}. ` }), f.line, ' ', make('span', { className: 'st-kind', textContent: f.kind }));
  stage.replaceChildren(make('p', { className: 'st-wait', textContent: 'Loading this floor…' }));
  paint();
  if (f.frame) {
    const frame = make('iframe', { className: 'st-frame', src: asset(`frames/${f.frame}/index.html`), title: `Floor ${i + 1}: ${f.title}` });
    // The frame is from this site, so it can be made as tall as what is in it.
    frame.addEventListener('load', () => {
      const body = frame.contentDocument?.body;
      if (!body) return;
      const fit = () => { frame.style.height = `${Math.ceil(body.scrollHeight)}px`; };
      const watch = new ResizeObserver(fit);
      watch.observe(body);
      cleanup = () => watch.disconnect();
      fit();
    });
    stage.replaceChildren(frame);
    return;
  }
  try {
    const mod = await f.load();
    if (mine !== turn) return;
    stage.replaceChildren();
    cleanup = mod.mount({ stage, createProcessor, asset });
  } catch (err) {
    console.error(err);
    if (mine === turn) stage.replaceChildren(make('p', { className: 'st-wait', textContent: 'This floor did not load. Reload the page to try again.' }));
  }
}

import('./tour.js').then(({ setUp }) => setUp({ button: tour, stage, tabs, go }));

FLOORS.forEach((f, i) => {
  const b = make('button', { type: 'button', role: 'tab', id: `st-tab-${i + 1}`, 'data-floor': f.id, 'aria-controls': 'st-stage', 'aria-label': `Floor ${i + 1}: ${f.title}` },
    make('span', { className: 'st-num', textContent: String(i + 1) }), make('span', { className: 'st-name', textContent: f.title }));
  b.addEventListener('click', () => go(i));
  b.addEventListener('keydown', (e) => {
    const n = FLOORS.length;
    const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    tabs.children[to].focus();
    go(to);
  });
  tabs.append(b);
});
function go(i) {
  history.replaceState(null, '', `#floor-${i + 1}`);
  open(i);
}
const fromHash = () => {
  const n = Number(/^#floor-(\d+)$/.exec(location.hash)?.[1]);
  return n >= 1 && n <= FLOORS.length ? n - 1 : 0;
};
addEventListener('hashchange', () => { if (fromHash() !== current) open(fromHash()); });
open(fromHash());
