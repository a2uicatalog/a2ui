// "Play the tour": the floors climb by themselves, about half a minute. Starts on a click and stops on any other click.
export function setUp({ button, stage, tabs, go }) {
  let run = 0;
  const stop = () => { run += 1; button.textContent = 'Play the tour'; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const floor = (id) => [...tabs.children].findIndex((b) => b.dataset.floor === id);
  const find = async (get) => {
    for (let i = 0; i < 40; i += 1) { const el = get(); if (el) return el; await sleep(150); }
    return null;
  };
  const press = (label) => [...stage.querySelectorAll('button')].find((b) => b.textContent.includes(label));
  const player = () => stage.querySelector('a2ui-santa-reactive-stage')?.renderRoot?.querySelector('audio');
  const type = (input, value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); };

  async function play() {
    const mine = ++run;
    const live = () => mine === run;
    button.textContent = 'Stop the tour';
    const step = async (id, ms) => { if (!live()) throw new Error('stopped'); go(floor(id)); await sleep(ms); if (!live()) throw new Error('stopped'); };
    const click = async (label, ms) => { const b = await find(() => press(label)); if (!live()) throw new Error('stopped'); b?.click(); await sleep(ms); };
    try {
      await step('still', 3000);
      await step('scrub', 300);
      const slider = await find(() => stage.querySelector('input[type="range"]'));
      for (let t = 1; t <= 12 && slider && live(); t += 0.25) { type(slider, String(t)); await sleep(65); }
      await step('actions', 600);
      await click('Drop', 1100);
      await click('Drop', 1400);
      await step('list', 600);
      await click('Add a house', 1100);
      await click('Add a house', 1600);
      await step('agent', 600);
      const audio = await find(player);
      audio?.play().catch(() => {});
      const ask = await find(() => stage.querySelector('input[type="text"], textarea'));
      if (ask && live()) type(ask, 'chocolate rain with jazz and 8 houses');
      await click('Send request', 6000);
      await click('hostile', 4000);
      if (live()) stop();
    } catch (err) {
      if (err.message !== 'stopped') console.warn(err);
    }
  }
  button.addEventListener('click', () => (button.textContent === 'Stop the tour' ? stop() : play()));
  // A click of the visitor's own, anywhere else in the demo, ends the tour.
  for (const el of [stage, tabs]) el.addEventListener('pointerdown', stop);
  tabs.addEventListener('keydown', stop);
}
