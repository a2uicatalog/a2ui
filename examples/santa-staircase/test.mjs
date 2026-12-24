// Every floor with music (3 to 8): the sound's own time advances, with no Content-Security-Policy violation, and the three tunes each play.
// Then, with the film's track and then the other tracks refused, the floor must say it is silent.
// The page is served WITHOUT Accept-Ranges, as some hosts serve it: the film's player then plays its track from a blob: address.
// Usage: PLAYWRIGHT=/path/to/playwright-core/index.mjs CHROMIUM=/usr/bin/chromium npm test   (playwright-core is not installed by npm ci)
import { serve } from './serve.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const server = serve(0);
await new Promise((ok) => server.on('listening', ok));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const problems = [];
page.on('console', (m) => { if (/Content Security Policy|^CSP /.test(m.text())) problems.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => problems.push(String(e).slice(0, 200)));
await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`)));
const wait = (ms) => page.waitForTimeout(ms);
const audio = () => page.evaluate(() => {
  const a = document.querySelector('#st-stage audio');
  if (!a) return null;
  let hash = 0;
  for (let i = 0; i < a.currentSrc.length; i += 97) hash = (hash * 31 + a.currentSrc.charCodeAt(i)) | 0;
  return { src: a.currentSrc.slice(0, 15), hash, paused: a.paused, t: a.currentTime };
});
const check = (name, ok, detail) => { console.log(ok ? 'ok  ' : 'FAIL', name, detail ? JSON.stringify(detail) : ''); if (!ok) problems.push(name); };
const plays = async (name) => {
  const a = await audio(); await wait(1200); const b = await audio();
  check(name, a && b && !b.paused && b.t !== a.t, b);
  return b;
};

const base = `http://127.0.0.1:${server.address().port}/`;
const floor = async (n) => { await page.evaluate((n) => { location.hash = `floor-${n}`; }, n); await wait(n === 6 || n === 8 ? 2500 : 1200); };
const film = () => page.evaluate(() => {
  const f = document.querySelector('.st-frame').contentWindow;
  const a = f.document.querySelector('audio');
  const state = Object.values(f.__a2uiAudio || {})[0]?.state();
  return { src: a.currentSrc.slice(0, 5), paused: a.paused, t: a.currentTime, mode: state?.mode };
});
await page.goto(`${base}#floor-3`, { waitUntil: 'networkidle' });
for (const n of [3, 4, 5]) {
  await floor(n);
  await page.locator('.st-play').click(); await wait(800);
  await plays(`floor ${n} plays`);
}
await floor(6);
await page.locator('.st-play').click(); await wait(2000);
const one = await film(); await wait(1500); const two = await film();
check('floor 6 plays its own sound, not the silent clock', !two.paused && two.t > one.t && two.mode === 'audio', two);
await floor(7);
await page.locator('.st-play').click(); await wait(800);
await plays('floor 7 plays');

await page.evaluate(() => { location.hash = 'floor-8'; });
await wait(2500);
await page.locator('.st-play').click(); await wait(800);
await plays('floor 8 brass plays');
const ask = async (text) => {
  await page.getByRole('textbox').fill(text);
  await page.locator('#st-stage').getByRole('button', { name: 'Send request' }).click();
  await wait(4500);   // the change lands on the next bar (2 s)
};
const seen = new Set([(await audio()).hash]);
for (const [name, text] of [['jazz', 'chocolate rain with jazz and 8 houses'], ['music box', 'music box']]) {
  await ask(text);
  const a = await plays(`floor 8 ${name} plays`);
  check(`floor 8 ${name} is its own tune`, a.src === 'data:audio/wav;' && !seen.has(a.hash), a);
  seen.add(a.hash);
}
await ask('brass');
await plays('floor 8 back to brass plays');

// Refused sound: the visitor is told. (These refusals are on purpose, so they are not counted as problems.)
for (const [n, pattern] of [[6, '**/frames/film/track.mp3'], [3, '**/track_g.mp3']]) {
  const quiet = await (await browser.newContext()).newPage();
  await quiet.route(pattern, (r) => r.abort());
  await quiet.goto(`${base}#floor-${n}`, { waitUntil: 'networkidle' });
  await quiet.waitForTimeout(1500);
  await quiet.locator('.st-play').click({ force: true, timeout: 3000 }).catch(() => {});
  await quiet.waitForTimeout(2000);
  const said = n === 6
    ? await quiet.frameLocator('.st-frame').locator('body').innerText().then((t) => t.split('\n').find((l) => /silent/i.test(l)))
    : await quiet.locator('.st-silent').isVisible() && await quiet.locator('.st-silent').textContent();
  check(`floor ${n} with its sound refused says so`, Boolean(said), said);
}

console.log('PROBLEMS', problems.length, [...new Set(problems)].join('\n'));
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
