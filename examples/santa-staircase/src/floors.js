// The floors, in order. A floor's number is its place in this list: add one entry (and its module) and the numbers follow.
//   id      stable name, used for nothing a visitor sees
//   title   short name on the button
//   line    one plain sentence: what is new
//   uses    shown under Details
//   kind    the label beside the floor's line: what it is built from
//   sound   true when the floor has music (the page then shows Play music)
//   load    () => Promise of { mount(ctx) -> cleanup }. Loaded only when the floor is opened.
//   frame   instead of load: a self-contained page in src/frames/<frame>/index.html, shown in a frame from the same site
const data = (name) => fetch(new URL(`data/${name}.json`, import.meta.url)).then((r) => {
  if (!r.ok) throw new Error(`data ${name}: ${r.status}`);
  return r.json();
});
const withData = (mod, name) => async () => {
  const [m, d] = await Promise.all([mod(), data(name)]);
  return { mount: (ctx) => m.mount({ ...ctx, data: d }) };
};

export const FLOORS = [
  { id: 'still', kind: 'Basic Catalog', title: 'Still picture', sound: true,
    line: 'A drawing and a play button, sent as data. No script of ours touches them.',
    uses: 'Basic Catalog only.', load: withData(() => import('./floors/static.js'), 'still') },
  { id: 'scrub', kind: 'Basic Catalog', title: 'Slider', sound: false,
    line: 'New: a slider moves Santa through the drawing, still with no script of ours.',
    uses: 'Basic Catalog only.', load: withData(() => import('./floors/static.js'), 'scrub') },
  { id: 'clock', kind: 'Basic Catalog', title: 'In time', sound: true,
    line: 'New: a small script links the music to the picture, so Santa flies in time.',
    uses: 'Basic Catalog, plus a script on the page that follows the music.', load: withData(() => import('./floors/clock.js'), 'clock') },
  { id: 'actions', kind: 'Basic Catalog', title: 'Buttons', sound: true,
    line: 'New: buttons drop a present, change the key and change the sky without starting again.',
    uses: 'Basic Catalog, plus a script on the page that answers the buttons.', load: withData(() => import('./floors/actions.js'), 'actions') },
  { id: 'list', kind: 'Basic Catalog', title: 'Street', sound: true,
    line: 'New: the houses come from a list, so you can add, remove and skip them.',
    uses: 'Basic Catalog, plus a script on the page that updates the list.', load: withData(() => import('./floors/list.js'), 'list') },
  { id: 'film', kind: 'Own component', title: 'Film clock', sound: true, frame: 'film',
    line: 'New: our motion_audio component uses the music as the clock of a short film.',
    uses: 'motion_audio and the motion film components of our own catalogue. The component brings its own player script; the page adds none.' },
  { id: 'live', kind: 'Own component', title: 'Reacts to sound', sound: true,
    line: 'New: our own component draws the scene live and reacts to the music.',
    uses: 'One component of our own, made for this demo, inside a Basic Catalog card.', load: () => import('./floors/live.js') },
  { id: 'agent', kind: 'Agent SDK', title: 'Ask for changes', sound: true,
    line: 'New: an agent SDK turns each request into new screens.',
    uses: 'The @a2ui/agent SDK with prepared answers, the Basic Catalog and the same component of our own.', load: () => import('./floors/agent.js') },
];
