// Used by tests/test_text_stays_text.py. Text put in any property of any atom must come out as text: never as an element, an attribute, a style
// of its own, a rule of its own, code outside a string, or a link that runs. Node only: no browser, no network, no packages.
//   node tests/text_stays_text.js gas CORE.js EXAMPLES.json [ATOMS] [SOURCES.js]     draws every atom with the Apps Script renderer and judges it
//   node tests/text_stays_text.js judge DRAWN.jsonl             judges drawings made elsewhere (the Python twin): [atom, place, sort, html] a line
// Which properties an atom reads is asked of the atom itself (its block is a proxy that writes down every name asked for), so one the schema
// does not name is tried too. Prints {atoms, drawings, places: {atom: n}, seen: {atom: n}, faults: [[atom, place, sort, what]]}.
'use strict';
const fs = require('fs'), vm = require('vm');
const Z = '<zq7x zq7a="1">', M = 'zq7" zq7a="1" \' zq7b=\'1\' --></style></script></title></textarea>' + Z + 'zq7';
// what stands in for a value: each is one way out of one place, and harmless
const SORTS = {
  markup: () => M,
  suffix: (v) => (v === undefined || v === null || typeof v === 'object' ? '12' : v) + '" zq7a="1"\' zq7b=\'1\'>' + Z,
  css: () => 'red;--zq7p:1}zq7sel{--zq7p:1}zq7e{color:red',
  slash: () => 'zq7\\\n',
  cssslash: () => '}zq7sel{--zq7p:1}\\',
  quotes: () => 'zq7");__zq7=1;("\');__zq7=1;(\'',
  link: () => ' java\tscript:__zq7=1',
  controls: () => 'zq7\u00010\u0002" zq7a="1 \u00011\u0002 zq7a=1 ',
  list: () => [M, M],
  table: () => { const o = { [M]: M }; for (const k of ['type', 'component', 'id', 'name', 'label', 'text', 'value', 'title', 'color', 'kind', 'status', 'url']) o[k] = M; return o; },
};
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** The tags of a page as a browser cuts them: [name, [[attribute, value]], text of a script or style]. */
function tags(html) {
  const out = []; let i = 0; const n = html.length, ws = (c) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f';
  while (i < n) {
    const a = html.indexOf('<', i); if (a < 0) break;
    if (html.startsWith('<!--', a)) { const e = html.indexOf('-->', a + 4); i = e < 0 ? n : e + 3; continue; }
    if (!/[a-zA-Z]/.test(html[a + 1] || '')) { const close = /[/!?]/.test(html[a + 1] || ''); const e = close ? html.indexOf('>', a) : a; i = e < 0 ? n : e + 1; continue; }
    let p = a + 1; while (p < n && !ws(html[p]) && html[p] !== '/' && html[p] !== '>') p++;
    const name = html.slice(a + 1, p).toLowerCase(), attrs = [];
    for (;;) {
      while (p < n && (ws(html[p]) || html[p] === '/')) p++;
      if (p >= n || html[p] === '>') break;
      let q = p + 1; while (q < n && !ws(html[q]) && !'/>='.includes(html[q])) q++;
      const key = html.slice(p, q).toLowerCase(); p = q; while (p < n && ws(html[p])) p++;
      let val = ''; if (html[p] === '=') { p++; while (p < n && ws(html[p])) p++; if (html[p] === '"' || html[p] === "'") { const e = html.indexOf(html[p], p + 1); val = html.slice(p + 1, e < 0 ? n : e); p = e < 0 ? n : e + 1; } else { q = p; while (q < n && !ws(html[q]) && html[q] !== '>') q++; val = html.slice(p, q); p = q; } }
      attrs.push([key, val]);
    }
    i = p + 1; let text = '';
    if (/^(script|style|textarea|title)$/.test(name)) { const m = new RegExp('</' + name + '[\\s/>]', 'i').exec(html.slice(i)); const e = m ? i + m.index : n; text = html.slice(i, e); i = e; }
    out.push([name, attrs, text]);
  }
  return out;
}
const decode = (s) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(quot|apos|lt|gt|amp));?/gi, (m, d, x, w) => (d ? String.fromCodePoint(+d) : x ? String.fromCodePoint(parseInt(x, 16)) : { quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' }[w.toLowerCase()]));
/** What is left of a script when its strings are emptied, or null when a string does not end. */
function bare(js) {
  let out = '', i = 0; const n = js.length;
  while (i < n) {
    const c = js[i];
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < n && js[j] !== c) { if (js[j] === '\\') j++; else if (js[j] === '\n' && c !== '`') return null; j++; } if (j >= n) return null; out += c === '`' ? js.slice(i, j + 1).replace(/\$\{/g, ' ') : '""'; i = j + 1; continue; }
    if (c === '/' && js[i + 1] === '/') { const e = js.indexOf('\n', i); i = e < 0 ? n : e; continue; }
    if (c === '/' && js[i + 1] === '*') { const e = js.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '/' && /(^|[=(,:;!&|?{}[+\-*%<>~^]|\breturn|\btypeof)\s*$/.test(out.slice(-12))) { let j = i + 1, set = false; while (j < n && (js[j] !== '/' || set) && js[j] !== '\n') { if (js[j] === '\\') j++; else if (js[j] === '[') set = true; else if (js[j] === ']') set = false; j++; } out += '/r/'; i = j + 1; continue; }
    out += c; i++;
  }
  return out;
}
const known = new Map();
function code(js) { if (!/zq7/i.test(js)) return ''; let r = known.get(js); if (r === undefined) { const b = bare(js); r = b === null ? 'a string that does not end' : /zq7/i.test(b) ? 'code' : ''; if (known.size > 500) known.clear(); known.set(js, r); } return r; }
/** What the text became, or [] when it stayed text. */
function judge(html, deep) {
  const out = [];
  for (const [name, attrs, text] of tags(html)) {
    if (/zq7/.test(name)) out.push('an element');
    for (const [k, raw] of attrs) {
      if (/zq7/.test(k)) { out.push('an attribute of ' + name.slice(0, 20)); continue; }
      if (!/zq7/i.test(raw)) continue; const v = decode(raw);
      if (k.startsWith('on')) { const c = code(v); if (c) out.push(c + ' in ' + name + ' ' + k); }
      else if (k === 'style') { if (/[;{]\s*--zq7p/.test(v)) out.push('a style of ' + name); }
      else if (k === 'srcdoc') { if (!deep) out.push(...judge(v, true)); }
      else if (/^(href|src|action|formaction|xlink:href|data)$/.test(k) && !/^(img|image|source|video|audio)$/.test(name) && /^(java|vb)script:/i.test(v.replace(/[\u0000-\u0020]/g, ''))) out.push('a link that runs, in ' + name);
    }
    if (name === 'style' && /zq7sel\s*\{|[;{]\s*--zq7p/.test(text.replace(/"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/g, '""'))) out.push('a rule of its own');
    if (name === 'script' && !/json|template|shader/.test((attrs.find((a) => a[0] === 'type') || ['', ''])[1])) { const c = code(text); if (c) out.push(c + ' in a script'); }
  }
  return [...new Set(out)];
}
// Most drawings hold the text in its escaped form and nothing else of it. Those need no reading; one sort ("markup") is always read in full.
const forms = (s) => { const e = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); return [e.replace(/'/g, '&#39;'), e.replace(/'/g, '&#x27;')]; };
function clean(html, value, sort) { if (sort === 'markup' || sort === 'link' || sort === 'slash' || sort === 'quotes' || sort === 'css' || sort === 'cssslash' || typeof value !== 'string') return false; for (const f of forms(value)) html = html.split(f).join(''); return !/zq7/i.test(html); }

function main(argv) {
  const res = { atoms: 0, drawings: 0, places: {}, seen: {}, faults: [] }, had = new Set();
  const note = (atom, place, sort, html) => { for (const w of judge(html)) { const k = atom + place + w; if (!had.has(k)) { had.add(k); res.faults.push([atom, place, sort, w]); } } };
  if (argv[0] === 'judge') {
    for (const line of fs.readFileSync(argv[1], 'utf8').split('\n')) if (line) { const [atom, place, sort, html] = JSON.parse(line); res.drawings++; note(atom, place, sort, html); }
    return res;
  }
  const load = (file, more) => { const c = vm.createContext(Object.assign({ console: { log() {}, warn() {}, error() {} }, setTimeout() {}, Buffer }, more)); if (!more) c.window = c; c.global = c; vm.runInContext(fs.readFileSync(file, 'utf8'), c, { filename: file }); return c; };
  const c = load(argv[1]), examples = JSON.parse(fs.readFileSync(argv[2], 'utf8')); const part = /^(\d+)\/(\d+)$/.exec(argv[3] || '');      // "2/4": the third quarter of the atoms
  run(c, part ? Object.keys(c._RENDERERS).sort().filter((_, i) => i % part[2] === +part[1]) : argv[3] ? argv[3].split(',') : null);
  const same = (f) => String(f).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//')).join('').replace(/\\|\/\*.*?\*\//g, '').replace(/\s+/g, '');      // the bundle drops indents and comments
  if (argv[4]) {      // the source files as Apps Script runs them: the atoms the bundle draws in another way, and what comes back from a service
    const d = load(argv[4], services()), was = c.__plain, now = d._RENDERERS;
    const other = Object.keys(now).filter((k) => !was[k] || same(was[k]) !== same(now[k])), asks = Object.keys(now).filter((k) => /(App|Service|_fetch\w*|_vertex\w*)\s*[.(]/.test(String(now[k])));
    res.other = other.length; run(load(argv[4], services(true)), other, 'as Apps Script: '); run(d, asks, 'from a service: ', true);
  }
  return res;

  function run(c, only, tag0 = '', served = false) {
  c.__seed = vm.runInContext('Date.now = function () { return 1700000000000; }; (function () { var s = 1; Math.random = function () { return ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }; })', c);
  const R = c._RENDERERS, raw = c.__plain = Object.assign({}, R);      // the plain renderers, before the payload guard is put round them: what they read is asked of these
  const run1 = (f) => { if (!served) return f(); c.__f = f; return vm.runInContext('__f()', c, { timeout: 400 }); };      // a service that always answers can keep a loop going
  const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x))), at = (o, p) => p.reduce((x, k) => (x === undefined || x === null ? undefined : x[k]), o);
  const put = (o, p, v) => { const r = clone(o); let x = r; p.forEach((k, i) => { if (i === p.length - 1) x[k] = v; else { if (x[k] === undefined || x[k] === null || typeof x[k] !== 'object') x[k] = typeof p[i + 1] === 'number' ? [] : {}; x = x[k]; } }); return r; };
  const inner = vm.runInContext('(function (t) { return JSON.parse(t); })', c);      // the renderers' own Array and Object
  function reads(atom, block) {
    const miss = new Map(), mark = (t, k, p) => { if (typeof k === 'string' && !(k in t) && !Array.isArray(t) && k !== 'toJSON' && k !== 'length') miss.set(JSON.stringify(p.concat(k)), p.concat(k)); };
    const wrap = (o, p) => new Proxy(o, { get(t, k) { if (typeof k === 'symbol') return t[k]; if (Object.prototype.hasOwnProperty.call(t, k)) { const v = t[k]; return v && typeof v === 'object' ? wrap(v, p.concat(Array.isArray(t) ? +k : k)) : v; } mark(t, k, p); return t[k]; }, has(t, k) { mark(t, k, p); return k in t; }, getOwnPropertyDescriptor(t, k) { mark(t, k, p); return Reflect.getOwnPropertyDescriptor(t, k); } });
    c.__seed(); try { run1(() => raw[atom](wrap(inner(JSON.stringify(block)), []))); } catch (e) { /* what was read until then still counts */ }
    return [...miss.values()];
  }
  function places(atom, block, depth) {
    const out = new Map(), add = (p) => out.set(JSON.stringify(p), p);
    (function walk(v, p) { if (p.length && !(p.length === 1 && p[0] === 'component')) add(p); if (Array.isArray(v)) v.slice(0, 1).forEach((x, i) => walk(x, p.concat(i))); else if (v && typeof v === 'object') Object.keys(v).slice(0, 40).forEach((k) => walk(v[k], p.concat(k))); })(block, []);
    let edge = reads(atom, block); edge.forEach(add);
    for (let d = 0; d < depth; d++) { const next = []; for (const p of edge.slice(0, 60)) for (const probe of [[{}], {}]) for (const q of reads(atom, put(block, p, probe))) { const k = JSON.stringify(q); if (out.has(k) || q.length <= p.length || p.some((x, i) => q[i] !== x)) continue; out.set(k, q); next.push(q); } edge = next; }
    return [...out.values()];
  }
  const draw = (atom, block) => { c.__seed(); res.drawings++; try { return String(run1(() => c.renderAtoms(inner(JSON.stringify([Object.assign({}, block, { component: atom })])), {}))); } catch (e) { return ''; } };
  c.renderAtoms([]); for (const k of ['_moInstall', '_gdInstall', '_a11yInstall']) c[k] = () => {};      // done once; the wrappers stay
  for (const atom of Object.keys(raw)) {
    if (typeof raw[atom] !== 'function') continue;
    if (only && !only.includes(atom)) continue;
    if (!tag0) res.atoms++; const base = Object.assign({}, examples[atom] || {}); delete base.type; delete base.component; const done = new Set(); let seen = 0;
    const round = (block, depth, tag, sorts) => { for (const p of places(atom, block, depth)) { const key = p.map((k) => (typeof k === 'number' ? '#' : k)).join('.'); if (done.has(tag + key)) continue; done.add(tag + key); let shows = false;
      for (const sort of sorts) { const v = SORTS[sort](at(block, p)), html = draw(atom, put(block, p, v)); if (!/zq7/i.test(html)) continue; shows = true; if (!clean(html, v, sort)) note(atom, tag0 + key, sort, html); } if (shows) seen++; } };
    if (served) { const given = Object.assign({}, base); for (const p of places(atom, base, 0)) if (p.length === 1 && given[p[0]] === undefined) given[p[0]] = 'a'; for (const b of [base, given]) { const h = draw(atom, b); if (/zq7/i.test(h)) { res.served = (res.served || 0) + 1; note(atom, tag0, 'markup', h); } } continue; }
    round(base, 2, '', Object.keys(SORTS));
    const few = ['markup', 'slash', 'css', 'cssslash', 'quotes'];
    for (const k of Object.keys(base).slice(0, 20)) round(put(base, [k], undefined), 0, '', few);      // `a || b` hides b while a is there
    let all = clone(base); const ps = places(atom, base, 1), kids = new Set(ps.filter((p) => p.length > 1).map((p) => JSON.stringify(p.slice(0, -1)))); for (const p of ps) if (at(all, p) === undefined && !kids.has(JSON.stringify(p)) && p[0] !== 'type') all = put(all, p, 'a');
    round(all, 0, 'all ', few);      // some branches open only when several things are given together
    const opts = new Set(); for (const m of String(raw[atom]).matchAll(/\bb\.(\w+)\s*[!=]==?\s*'([^'\n]{1,40})'/g)) opts.add(JSON.stringify([m[1], m[2]]));
    for (const o of [...opts].slice(0, 30)) { const [k, v] = JSON.parse(o); round(put(base, [k], v), 0, '', few); }
    res.places[atom] = Math.max(res.places[atom] || 0, new Set([...done].map((k) => k.replace(/^all /, ''))).size); res.seen[atom] = (res.seen[atom] || 0) + seen;
  }
  }
}
/** Every Apps Script service the atoms call, answering anything asked of it with the awkward text. */
function services(calm) {
  const answer = () => new Proxy(function () {}, { apply: answer, construct: answer, has: () => true, get(t, k) {
    if (k === Symbol.toPrimitive) return (hint) => (hint === 'number' ? 3 : M); if (typeof k === 'string' && /^(toString|get(ContentText|Title|Name|Description|Location|Subject|From|To|PlainBody|Text|Url|Id|MimeType|Email|Value|DisplayValue))$/.test(k)) return () => M;
    if (typeof k === 'string' && /Count$/.test(k)) return () => 2; if (typeof k === 'string' && /^get\w*(Time|Date|Updated|Created)$/.test(k)) return () => new Date(1700000000000); if (typeof k === 'string' && /^get(Display)?Values$/.test(k)) return () => [[M, M], [M, M]]; if (k === 'getResponseCode') return () => 200; if (k === 'length') return 2; if (k === 'hasNext') { let n = 2; return () => n-- > 0; }
    if (k === Symbol.iterator || k === 'forEach' || k === 'map' || k === 'filter' || k === 'slice' || k === 'join' || k === 'sort') { const a = [answer(), answer()]; return a[k].bind(a); } if (typeof k === 'symbol' || k === 'then') return undefined; return answer(); } });
  const one = new Proxy({}, { get: (t, k) => (k === 'hasNext' ? undefined : answer()) }), out = {};
  for (const n of ['CalendarApp', 'DocumentApp', 'GmailApp', 'DriveApp', 'SpreadsheetApp', 'UrlFetchApp', 'HtmlService', 'ContentService', 'ScriptApp', 'LockService', 'Session', 'Logger']) out[n] = one;
  out.CacheService = { getScriptCache: () => ({ get: () => null, put() {} }) }; const kept = { getProperty: () => null, setProperty() {} }; out.PropertiesService = { getScriptProperties: () => kept, getUserProperties: () => kept };
  out.Utilities = { base64Encode: (x) => Buffer.from(String(x)).toString('base64'), Charset: {}, formatDate: () => M, sleep() {} };
  if (calm) {      // plain answers, for the text of the payload itself
    for (const n of Object.keys(out)) if (out[n] === one) delete out[n];
    out.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{"a":[{"b":1}],"fields":{"a":{"stringValue":"x"}}}' }) }; out.ScriptApp = { getOAuthToken: () => 'x' };
  }
  return out;
}
if (require.main === module) process.stdout.write(JSON.stringify(main(process.argv.slice(2))));
module.exports = { judge, SORTS };
