/**
 * Google Apps Script Web App Renderer — atom.gs (build: sb-fix)
 * Server-side V8 JavaScript engine for rendering A2UI Atom components.
 */

// ── DK2: dark-theme literal remap ─────────────────────────────────────────────
// Atoms hard-code light-only colours (dark slate text, white / pastel surfaces, deep brand hues) next to token colours. In theme 'dark' each
// declaration list (style="" attribute or <style> rule) is rewritten: light surfaces -> surface tokens / dark tints, dark ink -> var(--text),
// grey -> var(--muted), deep brand hues -> lighter tints. A text colour is left alone when the SAME list sets an opaque colour that is not a known
// light surface (saturated chips, dark cards keep their own pairing). Only runs when opts.theme === 'dark'.
var _ASW_DK = (function () {
  function m(s, v) { var o = {}; s.split(' ').forEach(function (k) { o[k] = v; }); return o; }
  function mix() { var o = {}; for (var i = 0; i < arguments.length; i++) for (var k in arguments[i]) o[k] = arguments[i][k]; return o; }
  return {
    bg: mix(
      m('#ffffff #fff #fafafa #f9fafb #f8fafc #f8f9fa #f5f5f5 #fdfdfb #f4f4f4 #f7f7f7 #fcfcfc', 'var(--surface)'),
      m('#f3f4f6 #f1f5f9 #f1f3f4 #eeeeee #eee #e5e7eb #e2e8f0 #ebebeb #e8eaed', 'var(--surface2)'),
      m('#fef2f2 #fee2e2 #fff1f2', 'rgba(239,68,68,0.16)'),
      m('#fffbeb #fef7e0 #fef3c7 #fefce8 #fff7ed #ffedd5', 'rgba(245,158,11,0.16)'),
      m('#f0fdf4 #ecfdf5 #d1fae5 #dcfce7 #e6f4ea', 'rgba(34,197,94,0.16)'),
      m('#eff6ff #f0f9ff #e8f0fe #dbeafe #f0f4ff #e0f2fe #eef2ff #e0e7ff', 'rgba(59,130,246,0.18)'),
      m('#f5f3ff #ede9fe #faf5ff #f3e8ff', 'rgba(139,92,246,0.18)'),
      m('#fef08a #fde68a #fff59d', 'var(--highlight-bg,rgba(255,214,10,0.2))'),
      m('rgba(255,255,255,0.96) rgba(255,255,255,0.95) rgba(255,255,255,0.92) rgba(255,255,255,0.9) rgba(255,255,255,0.85) rgba(255,255,255,.96) rgba(255,255,255,.9)', 'var(--surface)'),
      m('rgba(255,255,255,0.45) rgba(255,255,255,0.5) rgba(255,255,255,0.6) rgba(255,255,255,0.7)', 'rgba(255,255,255,0.14)')),
    ink: m('#111827 #1f2937 #374151 #4b5563 #475569 #334155 #202124 #3c4043 #0f172a #1e293b #141b24 #1b1e1a #5a5a52 #333 #333333 #222 #222222 #444 #444444 #000 #000000 #1a1a1a #111 #1c1c1e #4d5156 #3d3d3d #2d2d2d', 'var(--text)'),
    mute: m('#6b7280 #5f6368 #666 #666666 #64748b #71717a #6e6e73 #777 #777777 #555 #555555 #52525b #70757a', 'var(--muted)'),
    hue: {'#7c3aed': '#a78bfa', '#4f46e5': '#818cf8', '#4338ca': '#818cf8', '#6d28d9': '#a78bfa', '#b91c1c': '#f87171', '#991b1b': '#fca5a5', '#dc2626': '#f87171', '#7f1d1d': '#fca5a5',
      '#2563eb': '#60a5fa', '#1d4ed8': '#93c5fd', '#1e40af': '#93c5fd', '#1e3a8a': '#93c5fd', '#1a73e8': '#8ab4f8', '#e37400': '#fbbf24', '#b45309': '#fbbf24', '#92400e': '#fcd34d',
      '#166534': '#86efac', '#15803d': '#4ade80', '#064e3b': '#6ee7b7', '#065f46': '#6ee7b7', '#0f766e': '#5eead4', '#0369a1': '#7dd3fc', '#c2410c': '#fdba74', '#be123c': '#fda4af'}
  };
})();
function _aswHx(v) {
  var m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
  if (m) return [parseInt(m[1] + m[1], 16), parseInt(m[2] + m[2], 16), parseInt(m[3] + m[3], 16)];
  m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(v);
  if (m) return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  m = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(v);
  return m ? [+m[1], +m[2], +m[3]] : null;
}
function _aswLum(c) {
  var f = function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
function _aswHex(c) { return '#' + c.map(function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join(''); }
function _aswDarkDecl(d) {
  if (!/(color|background)\s*:/i.test(d)) return d;
  var parts = d.split(';'), opaque = false, opLum = 1, i, mm, v, c;
  for (i = 0; i < parts.length; i++) {
    mm = /^(\s*)(background(?:-color)?)(\s*:\s*)([^]*)$/i.exec(parts[i]);
    if (!mm) continue;
    v = mm[4].replace(/\s*!important\s*$/i, '').replace(/\s+/g, '').toLowerCase();
    if (_ASW_DK.bg[v]) { parts[i] = mm[1] + mm[2] + mm[3] + _ASW_DK.bg[v]; continue; }
    c = _aswHx(v);
    if (c) {
      if (_aswLum(c) > 0.7) parts[i] = mm[1] + mm[2] + mm[3] + 'color-mix(in srgb,' + _aswHex(c) + ' 16%,var(--surface))';   // any other light surface: keep its hue, sit it on the dark surface
      else { opaque = true; opLum = _aswLum(c); }
    } else if (/^linear-gradient|^radial-gradient/.test(v)) { opaque = true; opLum = 0.5; }
  }
  for (i = 0; i < parts.length; i++) {
    mm = /^(\s*)color(\s*:\s*)([^]*)$/i.exec(parts[i]);
    if (!mm) continue;
    v = mm[3].replace(/\s*!important\s*$/i, '').replace(/\s+/g, '').toLowerCase();
    c = _aswHx(v);
    if (!opaque) {
      if (_ASW_DK.ink[v]) parts[i] = mm[1] + 'color' + mm[2] + _ASW_DK.ink[v];
      else if (_ASW_DK.mute[v]) parts[i] = mm[1] + 'color' + mm[2] + _ASW_DK.mute[v];
      else if (c && _aswLum(c) < 0.2) parts[i] = mm[1] + 'color' + mm[2] + 'color-mix(in srgb,' + _aswHex(c) + ' 42%,#fff)';   // deep brand / status hue: lighten
    } else if (opLum < 0.15 && c && _aswLum(c) < 0.2) {
      parts[i] = mm[1] + 'color' + mm[2] + 'color-mix(in srgb,' + _aswHex(c) + ' 42%,#fff)';   // dim slate text on a deliberately dark card
    }
  }
  return parts.join(';');
}
// Segments wrapped in <!--asw-keep-->...<!--/asw-keep--> are NOT remapped: for atoms whose canvas paints a fixed light "paper"
// (halftone_wave), remapping only the text/panel would put white text on the light canvas (1.04:1). The markers are stripped
// from the output in both themes, so light output stays byte-identical.
function _aswDarkLit(h) {
  if (h.indexOf('<!--asw-keep-->') >= 0) {
    return h.split(/<!--asw-keep-->([\s\S]*?)<!--\/asw-keep-->/).map(function (seg, i) { return i % 2 ? seg : _aswDarkLit(seg); }).join('');
  }
  return h.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g, function (m0, a, css, c) {
    return a + css.replace(/\{([^{}]*)\}/g, function (m1, d) { return '{' + _aswDarkDecl(d) + '}'; }) + c;
  }).replace(/(\sstyle=")([^"]*)(")/g, function (m0, a, d, c) { return a + _aswDarkDecl(d) + c; });
}

/**
 * Main entry point: renders an array of atom blocks to an HTML string.
 *
 * @param {Object[]} blocks - List of atom block objects (complying with schema.yaml).
 * @param {Object} [opts] - Configuration options.
 * @param {string} [opts.theme='light'] - 'light' or 'dark'.
 * @param {boolean} [opts.sidebar=false] - If true, optimized for sidebar width.
 * @returns {string} Injected HTML fragment.
 */
function renderAtoms(blocks, opts) {
  if (!blocks || !Array.isArray(blocks)) {
    return '<!-- a2ui: blocks list is empty or invalid -->';
  }
  if (blocks.length > 300) {
    return '<div style="padding:16px;border:1px solid #fca5a5;border-radius:8px;color:#991b1b;background:#fef2f2;">a2ui: payload too large (' + blocks.length + ' blocks, max 300)</div>';
  }
  
  opts = opts || {};
  var theme = opts.theme || 'light';
  var sidebar = !!opts.sidebar;

  // Generic `enter` prop (atoms_motion.gs): wrap every renderer once so any atom,
  // including ones nested in containers that call _RENDERERS[...] directly, can
  // take a motion entrance. Idempotent; no `enter` on a block = unchanged output.
  if (typeof _moInstall === 'function') _moInstall();
  _gdInstall(); // payload guard: validates CSS/number/URL/id fields before any renderer sees them (atom.gs)
  _a11yInstall(); // keyboard access for hidden radios/checkboxes and clickable non-controls (atom.gs)

  // ── pack gate ──────────────────────────────────────────────────────────────
  // A lean workbench offers only some packs; everything else degrades gracefully.
  // Source of enabled packs: opts.enabledPacks, else the A2UI_ENABLED_PACKS script
  // property (comma list), else null = ALL packs (the full renderer — unchanged).
  // core + promote (ALWAYS_ON_PACKS) are available regardless. Pack map = PackMap.gs
  // (generated from atoms/atom-packs.yaml).
  var enabledPacks = opts.enabledPacks || null;
  if (!enabledPacks) {
    try {
      var _raw = PropertiesService.getScriptProperties().getProperty('A2UI_ENABLED_PACKS');
      enabledPacks = _raw ? _raw.split(',').map(function(s){ return s.trim(); }).filter(Boolean) : null;
    } catch (e) { enabledPacks = null; }
  }
  function _packEnabled(btype) {
    if (!enabledPacks) return true;                          // no config → all on
    if (typeof ATOM_PACK === 'undefined') return true;       // map absent → fail open
    var pack = ATOM_PACK[btype];
    if (!pack) return true;                                  // unmapped extension → allow
    if (typeof ALWAYS_ON_PACKS !== 'undefined' && ALWAYS_ON_PACKS.indexOf(pack) !== -1) return true;
    return enabledPacks.indexOf(pack) !== -1;
  }

  var parts = [];
  for (var i = 0; i < blocks.length; i++) {
    var block = blocks[i];
    var btype = block.component || block.type;
    var fn = _RENDERERS[btype];

    if (fn && !_packEnabled(btype)) {
      // atom exists but its pack isn't enabled in this (lean) workbench
      parts.push('<!-- a2ui: atom "' + _esc(btype) + '" is in pack "' +
                 _esc(ATOM_PACK[btype]) + '" which is not enabled here -->');
    } else if (fn) {
      try {
        parts.push(fn(block));
      } catch (err) {
        parts.push('<div class="asw-callout" style="border-left-color:var(--red);">' +
                   '<span class="asw-callout-icon">⚠️</span>' +
                   '<div class="asw-callout-content">Error rendering <strong>' + _esc(btype) + '</strong>: ' + _esc(err.message) + '</div>' +
                   '</div>');
      }
    } else {
      parts.push('<!-- a2ui: unknown or unsupported atom "' + _esc(btype) + '" -->');
    }
  }
  
  var _out = parts.join('\n\n');
  if (theme !== 'dark') return _out.indexOf('<!--asw-keep-->') >= 0 ? _out.replace(/<!--\/?asw-keep-->/g, '') : _out;
  return _aswDarkLit(_out);   // DK2: remap light-only literals; light output never passes through it
}

/**
 * Apps Script HTML Template include helper.
 * Pulls partial files (AtomStyles, AtomScripts) dynamically.
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// ── HTML Escape Helper ────────────────────────────────────────────────────────
/** Contract key (twin of Python _ck): a non-empty string value, else the fallback d, escaped for an attribute. */
function _ckey(v, d) {
  return _esc(typeof v === 'string' && v ? v : d);
}

function _esc(str) {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

var _METRIC_CSS = ".a2ui-metric-comparison{background: #fff;border: 1px solid #e2e8f0;border-radius: 12px;padding: 20px;display: inline-block;min-width: 260px;}.a2ui-metric-cmp-title{font-size: 13px;font-weight: 600;color: #64748b;margin-bottom: 14px;text-transform: uppercase;letter-spacing: 0.04em;}.a2ui-metric-cmp-body{display: flex;align-items: center;gap: 16px;}.a2ui-metric-cmp-col{flex: 1;text-align: center;}.a2ui-metric-cmp-lbl{font-size: 11px;color: #94a3b8;margin-bottom: 4px;}.a2ui-metric-cmp-val{font-size: 28px;font-weight: 700;color: #1e293b;line-height: 1.1;}.a2ui-metric-unit{font-size: 14px;font-weight: 400;color: #64748b;}.a2ui-metric-cmp-delta{font-size: 18px;font-weight: 700;padding: 6px 12px;border-radius: 8px;border: 1.5px solid;white-space: nowrap;}";
var _SPARK_CSS = ".a2ui-sparkline-set{display: flex;flex-direction: column;gap: 10px;padding: 8px 0;}.a2ui-sparkline-row{display: flex;align-items: center;gap: 10px;}.a2ui-sparkline-label{font-size: 12px;color: #64748b;width: 100px;overflow: hidden;text-overflow: ellipsis;white-space: nowrap;}.a2ui-sparkline-val{font-size: 13px;font-weight: 600;min-width: 48px;}";
var _ENTITY_CSS = ".a2ui-entity-list{width: 100%;}.a2ui-entity-list-title{font-size: 14px;font-weight: 600;color: var(--a2ui-text,#171717);margin-bottom: 12px;}.a2ui-entity-grid{display: flex;flex-direction: column;gap: 8px;}.a2ui-entity-card{display: flex;align-items: flex-start;gap: 12px;padding: 12px 14px;background: var(--a2ui-surface,#ffffff);border: 1px solid var(--asw-border,#eaeaea);border-radius: var(--a2ui-radius,12px);box-shadow: var(--a2ui-shadow,0 1px 2px rgba(0,0,0,.04),0 4px 12px rgba(0,0,0,.04));transition: box-shadow 0.15s;color: inherit;}.a2ui-entity-card:hover{box-shadow: 0 2px 10px rgba(0,0,0,0.08);border-color: #c7d2fe;}.a2ui-entity-avatar{flex-shrink: 0;}.a2ui-entity-initials{width: 40px;height: 40px;border-radius: 50%;display: flex;align-items: center;justify-content: center;font-size: 16px;font-weight: 700;color: #fff;}.a2ui-entity-info{flex: 1;display: flex;flex-direction: column;gap: 3px;}.a2ui-entity-name{font-size: 14px;font-weight: 600;color: var(--a2ui-text,#171717);}.a2ui-entity-type{font-size: 10px;font-weight: 600;padding: 1px 7px;border-radius: 999px;display: inline-block;text-transform: capitalize;letter-spacing: 0.02em;}.a2ui-entity-desc{font-size: 12px;color: var(--a2ui-muted,#666666);margin-top: 2px;line-height: 1.4;}.a2ui-entity-meta{font-size: 11px;color: var(--a2ui-faint,#757575);}";

// Twin of Python _fixed_str: a finite number >= 0 with d decimals, rounded half up on the scaled value (JS toFixed and Python's format differ on ties).
function _fixedStr(x, d) {
  if (x < 0) return '-' + _fixedStr(-x, d);
  var n = Math.floor(Math.min(x, 1e12) * Math.pow(10, d) + 0.5);
  var s = String(n);
  while (s.length < d + 1) s = '0' + s;
  return d ? s.slice(0, -d) + '.' + s.slice(-d) : s;
}

// Twin of Python _rhu: v rounded to d decimals, ties away from zero.
function _rhu(v, d) { return (v < 0 ? -1 : 1) * Number(_fixedStr(Math.abs(v), d)); }

// A CSS value from a payload field that has no standard guarded name: kept if it passes the same check as the Python
// twin's _safe_css (renderers/web_article.py), else the default. Numbers become their string.
var _SAFE_CSS_FN = {rgb:1,rgba:1,hsl:1,hsla:1,hwb:1,lab:1,lch:1,oklab:1,oklch:1,color:1,'color-mix':1,'var':1,calc:1,min:1,max:1,clamp:1,
  'linear-gradient':1,'radial-gradient':1,'conic-gradient':1,'repeating-linear-gradient':1,'repeating-radial-gradient':1,'repeating-conic-gradient':1,'cubic-bezier':1,steps:1};
function _safe_css(v, dflt) {
  if (typeof v === 'number') return String(v);
  if (typeof v !== 'string' || /^[ \t\n\r\f\v]*$/.test(v) || v.length > 300 || /["'<>;{}\\`:@&=!\u0000-\u001f\u007f\u2028\u2029]|\/\*|\*\//.test(v)) return dflt;
  var re = /([a-zA-Z_-][a-zA-Z0-9_-]*)[ \t\n\r\f\v]*\(/g, m;
  while ((m = re.exec(v)) !== null) { if (!_SAFE_CSS_FN.hasOwnProperty(m[1].toLowerCase())) return dflt; }
  return v;
}

// ── I136 compare-family helpers (twins: _c136_* in renderers/web_article.py) ─────────────────────────────────────────────────
var _C136_NUM = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
var _C136_PF = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/;
var _C136_PALETTE = ['#4f46e5','#22d3ee','#34d399','#fb923c','#f472b6','#a78bfa','#facc15','#818cf8','#e879f9','#2dd4bf'];
var _C136_STAR_JS = "var p=this.parentNode,k=p.querySelectorAll('button'),n=+this.getAttribute('data-n'),i;" +
  "for(i=0;i<k.length;i++){k[i].style.color=i<n?'#facc15':'#d1d5db';k[i].setAttribute('aria-pressed',i<n?'true':'false')}" +
  "p.lastChild.textContent=n";
function _c136Fmt(n) { return (typeof n === 'number' && isFinite(n)) ? String(n) : ''; }
function _c136Txt(v) { return typeof v === 'string' ? v : (typeof v === 'number' ? _c136Fmt(v) : ''); }
function _c136Num(v, d) {
  var n = typeof v === 'number' ? v : (typeof v === 'string' && _C136_NUM.test(v.trim()) ? Number(v.trim()) : NaN);
  return isFinite(n) ? n : d;
}
function _c136Pf(v) {
  if (typeof v === 'string') { var m = _C136_PF.exec(v); v = m ? Number(m[1]) : 0; }
  return typeof v === 'number' && isFinite(v) ? v : 0;
}
function _c136Css(v, d) { return typeof v === 'string' ? _safe_css(v, d) : d; }
function _c136List(v, cap) { return Array.isArray(v) ? v.slice(0, cap) : []; }
function _c136Obj(v) { return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
function _c136Key(v, d) { return _esc(v ? v : d); }
function _c136Names(v) {
  return _c136List(v, 200).map(function(x) {
    return (x && typeof x === 'object' && !Array.isArray(x)) ? (_c136Txt(x.label) || _c136Txt(x.name) || _c136Txt(x.point) || _c136Txt(x.text)) : _c136Txt(x);
  });
}

// A text value from a payload field, twin of Python _text_loose: a string as is, a finite number as its shortest form, anything else
// (null, booleans, arrays, objects) is ''.
function _textLoose(v) {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' && isFinite(v) && Math.abs(v) < 1e21) return String(v);
  return '';
}

// Twin of Python _safe_href: the payload URL (tab/newline/CR and leading control characters stripped) if its scheme, when it has one, is in
// `schemes` (default http, https, mailto, tel); a value without a scheme (relative path, #anchor) passes; anything else is ''.
function _safe_href(v, schemes) {
  if (typeof v !== 'string') return '';
  v = v.replace(/[\t\n\r]/g, '').trim().replace(/^[\u0000-\u0020]+/, '');
  if (!v) return '';
  var m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(v);
  if (!m) return v;
  return (schemes || ['http', 'https', 'mailto', 'tel']).indexOf(m[1].toLowerCase()) !== -1 ? v : '';
}

// The first of several payload values that has text (_textLoose is not empty), else ''. Twin of Python _first_text; replaces `a || b`,
// which treats an empty array as true in JavaScript and as false in Python.
function _firstText() {
  for (var i = 0; i < arguments.length; i++) {
    var t = _textLoose(arguments[i]);
    if (t) return t;
  }
  return '';
}

// A finite number from a payload field, twin of Python _num_loose: a real number, or a string that is a plain decimal; anything else is null.
function _numLoose(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (typeof v === 'string' && v.length < 400 && /^\s*-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?\s*$/.test(v)) { var f = Number(v); return isFinite(f) ? f : null; }
  return null;
}

// Inline markdown for payload text, twin of the Python _md_inline (renderers/web_article.py): the text is HTML-escaped
// FIRST, so payload markup shows as text; **bold**, *italic*, `code`, [term](def:definition) abbr tooltips and links
// (a link keeps its href only for http, https, mailto, tel or a relative URL).
function _md_url_ok(v) {
  // a browser strips leading C0 controls and spaces before reading the scheme ("\u0001javascript:" runs as javascript:)
  v = String(v).replace(/[\t\n\r]/g, '').replace(/^[\u0000-\u0020]+/, '');
  var m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(v);
  return !m || ['http', 'https', 'mailto', 'tel'].indexOf(m[1].toLowerCase()) !== -1;
}
function _md_inline(text) {
  text = _esc(typeof text === 'string' ? text : (text === undefined || text === null ? '' : String(text)));
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
             .replace(/\*(.+?)\*/g, '<em>$1</em>')
             .replace(/`(.+?)`/g, '<code>$1</code>');
  text = text.replace(/\[([^\]]+)\]\((def:[^)]+)\)/g, function(m, term, defn) {
    return '<abbr title="' + defn.slice(4) + '" style="border-bottom:2px dotted #7c3aed;cursor:help;text-decoration:none;font-weight:600;color:inherit;">' + term + '</abbr>';
  });
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, function(m, label, href) {
    var raw = href.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    if (!_md_url_ok(raw)) return label;
    return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
  });
  return text;
}

// ── Href Scheme Guard ─────────────────────────────────────────────────────────
// Every atom whose schema documents an href field promises the same contract (see motion_pill
// in atoms/schema.yaml): "https, mailto or a relative path; anything else is dropped." Tab/
// newline/CR are stripped FIRST -- browsers strip them before scheme-sniffing a URL (the
// WHATWG URL spec's "remove all ASCII tab or newline" step), so "java\tscript:alert(1)" would
// still execute on click even though the literal substring "javascript:" never appears;
// checking the scheme after that strip closes the obfuscation, not just the literal string.
// Returns the cleaned value, or '' if its scheme isn't allowed -- a bare "label:rest" is
// parsed as a URI scheme even without "//", so this rejects by SHAPE, not a fixed deny-list;
// only https:, mailto:, or a scheme-less value (relative path, or starting with "/", "?", "#")
// passes.
var _HREF_SAFE_SCHEMES = {https: 1, mailto: 1};
function _hrefIsSafe(value) {
  // a browser strips leading C0 controls and spaces before reading the scheme, so "\u0001javascript:" must not pass as scheme-less
  var v = String(value === undefined || value === null ? '' : value).replace(/[\t\n\r]/g, '').trim().replace(/^[\u0000-\u0020]+/, '');
  if (!v) return '';
  var m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(v);
  if (!m) return v; // no scheme at all: relative path or /, ?, # prefixed
  return _HREF_SAFE_SCHEMES[m[1].toLowerCase()] ? v : '';
}

// Text inside a quoted string of a script the atom writes: escaped as for markup, and a backslash or a line break cannot end the string.
function _escJs(v) {
  return _esc(v).replace(/\\/g, '\\\\').replace(/[\n\r\u2028\u2029]/g, ' ');
}

// A whole style from a payload, for a style attribute: one that would fetch something or leave the attribute is left out.
function _safeStyle(v) {
  v = String(v || '');
  return /[\\<>]|\b(?:url|src|image|image-set|-webkit-image-set|cross-fade|element|expression)\s*\(/i.test(v) ? '' : v.replace(/"/g, "'");
}

// A number, or a string that is one, unchanged; anything else gives d. For figures written into a style, a tag name or a script.
function _safeNum(v, d) {
  return typeof v === 'number' || (typeof v === 'string' && /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(v)) ? v : d;
}

// Script-safe JSON (2026-10-01): JSON.stringify, with < > & ' U+2028 U+2029 written as \u escapes. Still valid JSON that parses to the SAME
// value, but it can no longer close a <script>, open a tag, or end a single-quoted attribute. Every server-side JSON.stringify in the
// renderer files goes through this (rewritten mechanically; client code inside string literals is untouched). Python twin: _js_json.
function _jsJson(v, r, s) {
  var j = JSON.stringify(v, r, s);
  return typeof j === 'string' ? j.replace(/[<>&'\u2028\u2029]/g, function(c) { return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4); }) : j;
}

// ── Payload guard (2026-10-01) ────────────────────────────────────────────────
// Runs BEFORE every renderer (installed by _gdInstall from renderAtoms, like _moInstall). Fields whose name says they hold a CSS value,
// a number, a URL or an id are VALIDATED, not escaped: a valid value passes byte-for-byte, an invalid one is dropped so the atom falls
// back to its default. That closes injection through those fields in every atom at once, without double-escaping anything. Text fields
// are escaped by each renderer (_esc). Python twin: renderers/web_article.py _gd_*; tests/test_payload_guard.py holds them together.
var _GD_CSS_KEY = /^(accent[0-9]?|colou?rs?[0-9]?|colou?r_scale|bg|background|bg_colou?r|background_colou?r|fill[0-9]?|stroke|border|border_colou?r|glow|glow_colou?r|gradient|gradient_(from|to)|track_colou?r|text_colou?r|ink|tint|shadow|align|text_align|angle|blur|gap|height|width|max_width|min_width|max_height|min_height|margin|padding|radius|border_radius|opacity|size|font_size|weight|font_weight|top_offset|dark_bg|blend|soft_edge|darkness)$/;
var _GD_NUM_KEY = /^(total_(pages|steps|count|contributions|gb)|current_(page|part|step)|speed|zoom|gravity|strength|max_tilt|max_dist|duration|length|xp_(current|next)|review_count|(prompt|output|thinking|total)_tokens|sentiment_index|delay|interval|seed|depth|max_value|min_value|limit)$/;
var _GD_URL_KEY = /^(url|href|src|link|image|avatar|logo|poster|thumbnail|endpoint)$|_(url|href|src)$/;
var _GD_ID_KEY = /(^|_)id$|slug$|^lockedcallsign$/;
var _GD_GLYPH_KEY = /^(icon|emoji|glyph|reactions|symbol|bullet|marker)$/;
var _GD_CSS_FN = {'rgb': 1, 'rgba': 1, 'hsl': 1, 'hsla': 1, 'hwb': 1, 'lab': 1, 'lch': 1, 'oklab': 1, 'oklch': 1, 'color': 1, 'color-mix': 1, 'var': 1, 'calc': 1, 'min': 1, 'max': 1, 'clamp': 1,
  'linear-gradient': 1, 'radial-gradient': 1, 'conic-gradient': 1, 'repeating-linear-gradient': 1, 'repeating-radial-gradient': 1, 'repeating-conic-gradient': 1, 'cubic-bezier': 1, 'steps': 1};
function _gdCss(v) {
  if (v.length > 300 || /["'<>;{}\\`:@&=!\u0000-\u001f\u007f\u2028\u2029]|\/\*|\*\//.test(v)) return false;
  var re = /([a-zA-Z_-][a-zA-Z0-9_-]*)[ \t\n\r\f\v]*\(/g, m;
  while ((m = re.exec(v)) !== null) if (!Object.prototype.hasOwnProperty.call(_GD_CSS_FN, m[1].toLowerCase())) return false;
  return true;
}
function _gdNum(v) { return /^-?[0-9]+(\.[0-9]+)?[a-z%]{0,4}$|^[a-z][a-z-]{0,24}$/.test(v); }
function _gdUrl(k, v) {
  // a data:image URL may be as long as the image renderers accept (200000 base64 characters); every other URL stays at 2048
  var img = /^[ \t\n\r\f\v]*data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(v);
  if (v.length > (img ? 200100 : 2048) || /["'<>\\`\u0000-\u001f\u007f\u2028\u2029]/.test(v)) return false;
  if (/_(url|href|src)$|^(url|href|src|endpoint)$/.test(k) && /[ \t\n\r\f\v]/.test(v)) return false;
  var m = /^[ \t\n\r\f\v]*([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(v);
  if (!m) return true;
  var s = m[1].toLowerCase();
  if (s === 'http' || s === 'https' || s === 'mailto' || s === 'tel') return true;
  return s === 'data' && /^[ \t\n\r\f\v]*data:image\/(png|jpe?g|gif|webp|avif)[;,]/i.test(v);
}
function _gdId(v) { return /^[A-Za-z0-9_.:/?=&%#~+@,-]{1,300}$/.test(v); }
// an icon is a glyph, an emoji or an entity: never markup, quotes or escapes
function _gdGlyph(v) { return v.length <= 64 && !/[<>"'`\\\u0000-\u001f\u007f]/.test(v); }
function _gdOk(k, v) {
  if (_GD_URL_KEY.test(k)) return _gdUrl(k, v);
  if (_GD_ID_KEY.test(k)) return _gdId(v);
  if (_GD_GLYPH_KEY.test(k)) return _gdGlyph(v);
  if (_GD_NUM_KEY.test(k)) return _gdNum(v);
  if (_GD_CSS_KEY.test(k)) return _gdCss(v);
  return true;
}
var _GD_STRUCT_KEY = /^(colou?rs|colou?r_scale)$/;
function _gdScalar(k) { return !_GD_STRUCT_KEY.test(k) && (_GD_CSS_KEY.test(k) || _GD_NUM_KEY.test(k) || _GD_ID_KEY.test(k) || (_GD_GLYPH_KEY.test(k) && k !== 'reactions')); }
// A cleaned copy. Strings under a policed key are kept or dropped; arrays under one lose their invalid strings; objects recurse.
function _gdClean(v, k) {
  if (Array.isArray(v)) {
    var a = [];
    for (var i = 0; i < v.length; i++) { var x = v[i]; if (typeof x === 'string') { if (_gdOk(k, x)) a.push(x); } else a.push(_gdClean(x, k)); }
    return a;
  }
  if (v && typeof v === 'object') {
    var o = {};
    for (var key in v) {
      if (!Object.prototype.hasOwnProperty.call(v, key)) continue;
      var val = v[key], lk = key.toLowerCase();
      if (typeof val === 'string') { if (_gdOk(lk, val)) o[key] = val; }
      else if (val && typeof val === 'object' && _gdScalar(lk)) {
        // a single-value field (colour, size, number, id, icon) never holds an object; a list keeps only valid strings and numbers
        if (!Array.isArray(val)) continue;
        var arr = [];
        for (var j = 0; j < val.length; j++) { var x = val[j]; if (typeof x === 'string') { if (_gdOk(lk, x)) arr.push(x); } else if (typeof x === 'number' || typeof x === 'boolean') arr.push(x); }
        o[key] = arr;
      }
      else o[key] = _gdClean(val, lk);
    }
    return o;
  }
  return v;
}
// These validate their own payload with a real parser and an allowlist (SVG attributes such as fill="url(#grad)" are legal there); the generic guard would second-guess them.
var _GD_SELF_VALIDATED = {'freeform_canvas': 1, 'agent_sketchpad': 1};
function _gdInstall() {
  for (var k in _RENDERERS) {
    var f = _RENDERERS[k];
    if (typeof f !== 'function' || f._gd || Object.prototype.hasOwnProperty.call(_GD_SELF_VALIDATED, k)) continue;
    _RENDERERS[k] = (function(f) {
      var w = function(b) { return f(b && typeof b === 'object' && !Array.isArray(b) ? _gdClean(b, '') : b); };
      w._gd = true;
      w._mo = f._mo;
      return w;
    })(f);
  }
}

// ── Keyboard access (WCAG 2.1.1, 2.4.7) ──────────────────────────────────────────────────────────
// Found 2026-10-10 by the IBM Equal Access cross-check (axe misses these): the CSS radio/checkbox trick hides its input with
// display:none, which removes it from the tab order, so a keyboard user cannot change a tab, rating or slide; and a <span onclick>
// has no role, tab stop or key handler. This wraps every renderer once (like _moInstall / _gdInstall) and fixes the final markup,
// so atoms written later get it too:
//   * a hidden radio/checkbox becomes visually hidden (still focusable); while it has keyboard focus it shows as a native control,
//     which is the focus indicator, because the label it drives sits elsewhere in the DOM.
//   * a non-control element with onclick gets tabindex=0, role=button (not on table cells) and Enter/Space -> click.
// No radio/checkbox and no onclick in the markup = unchanged output, byte for byte.
var _A11Y_VH = 'position:absolute;opacity:0;width:1px;height:1px;margin:0;pointer-events:none;';
var _A11Y_FOCUS = '<style>[data-a2ui-vh]:focus-visible,input[type=radio]:focus-visible,input[type=checkbox]:focus-visible{position:static!important;width:auto!important;height:auto!important;opacity:1!important;pointer-events:auto!important;outline:2px solid #4f46e5!important;outline-offset:2px}</style>';
var _A11Y_KEY = "if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}";
function _a11yName(b) {
  if (b && typeof b === 'object') {
    var ks = ['aria_label', 'alt', 'title', 'label', 'name', 'text', 'heading'];
    for (var i = 0; i < ks.length; i++) if (typeof b[ks[i]] === 'string' && b[ks[i]].trim()) return b[ks[i]].trim().slice(0, 80);
    var t = String(b.component || b.type || '').replace(/_/g, ' ').trim();
    if (t) return t.charAt(0).toUpperCase() + t.slice(1);
  }
  return 'Graphic';
}
function _a11yFix(h, b) {
  if (typeof h !== 'string' || h.length < 20) return h;
  if (h.indexOf('<input') === -1 && h.indexOf('onclick=') === -1 && h.indexOf('<svg') === -1 && h.indexOf('infinite') === -1) return h;
  // Work on real tags only. A payload can put '<svg' or ' onclick=' inside a quoted attribute value (a title, say), where it is data; matching it with a
  // plain regex and writing attributes there would close the value early and let the rest become markup. So: script/style blocks are set aside, the rest is
  // split into tags and text with a quote-aware tag pattern, and every test below looks at attribute NAMES only (quoted values blanked out).
  h = h.replace(/\u0002/g, '');      // the end mark of a set-aside block, below: text cannot hold one
  var keep = [], hit = false, rm = '';
  var s = h.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, function(m) { keep.push(m); return '\u0001' + (keep.length - 1) + '\u0002'; });
  var T = s.split(/(<\/?[A-Za-z](?:[^>"']|"[^"]*"|'[^']*')*>)/);
  var nm = null;
  function name() { return nm === null ? (nm = _esc(_a11yName(b).replace(/\u0002/g, ''))) : nm; }
  function bare(at) { return at.replace(/"[^"]*"|'[^']*'/g, '""'); }
  function has(at, re) { return re.test(bare(at)); }
  var CTRL = /^(a|button|input|select|textarea|summary|label|option|details|svg|path|circle|rect|g|line|polygon|text)$/;
  function svgHide(at) { return at + ' aria-hidden="true" focusable="false"'; }
  function svgNamed(at, next) { return has(at, /\saria-hidden=|\srole=["']?img|\saria-label=|\saria-labelledby=/) || /^<title/i.test(next || ''); }
  for (var i = 1; i < T.length; i += 2) {
    var m = /^<([A-Za-z][\w-]*)([\s\S]*?)(\/?)>$/.exec(T[i]);
    if (!m) continue;
    var tag = m[1].toLowerCase(), at = m[2], sl = m[3];
    if (tag === 'input') {
      if (has(at, /\stype=/) && /\stype=["']?(?:radio|checkbox)/i.test(at)) {
        var fixed = at.replace(/\sstyle="display:none;?"/, function() { hit = true; return ' data-a2ui-vh style="' + _A11Y_VH + '"'; });
        if (fixed !== at) T[i] = '<input' + fixed + sl + '>';
      }
      continue;
    }
    if (tag === 'button' || tag === 'a') {
      var j = i + 2, txt = false, hasSvg = false, svgAt = [];
      for (; j < T.length; j += 2) {
        var ct = T[j].toLowerCase();
        if (ct.indexOf('</' + tag) === 0 || ct.indexOf('<button') === 0) break;
        if (/^<svg\b/.test(ct)) hasSvg = true;
      }
      if (hasSvg) {
        var inSvg = 0;
        for (var k = i + 1; k < j; k++) {
          if (k % 2 === 1) { var ck = T[k].toLowerCase(); if (/^<svg\b/.test(ck)) inSvg++; else if (ck === '</svg>') inSvg--; }
          else if (!inSvg && T[k].replace(/\u0001\d+\u0002/g, '').trim() !== '') txt = true;
        }
        if (!txt && !has(at, /\saria-label=|\saria-labelledby=|\stitle=/)) T[i] = '<' + m[1] + at + ' aria-label="' + name() + '"' + sl + '>';
        for (var q = i + 2; q < j; q += 2) {
          var mq = /^<svg\b([\s\S]*?)(\/?)>$/i.exec(T[q]);
          if (mq && !has(mq[1], /\saria-hidden=/)) T[q] = '<svg' + svgHide(mq[1]) + mq[2] + '>';
        }
      }
      if (tag === 'button') continue;
    }
    if (tag === 'svg') {
      if (!svgNamed(at, T[i + 2])) {
        var wm = /\swidth="?(\d+(?:\.\d+)?)/.exec(at), hm = /\sheight="?(\d+(?:\.\d+)?)/.exec(at);
        var small = wm && hm && parseFloat(wm[1]) <= 32 && parseFloat(hm[1]) <= 32;
        T[i] = '<svg' + at + (small ? ' aria-hidden="true" focusable="false"' : ' role="img" aria-label="' + name() + '"') + sl + '>';
      }
      continue;
    }
    if (!CTRL.test(tag) && has(at, /\sonclick=/) && !has(at, /\sonkeydown=/) && !has(at, /\stabindex=/)) {
      var cell = /^(th|td|tr)$/.test(tag);
      T[i] = '<' + m[1] + at + ' tabindex="0"' + (cell || has(at, /\srole=/) ? '' : ' role="button"') + ' onkeydown="' + _A11Y_KEY + '"' + sl + '>';
    }
  }
  var out = T.join('').replace(/\u0001(\d+)\u0002/g, function(x, n) {
    var blk = keep[+n];
    // CSS that hides a radio/checkbox the same way, in a rule instead of inline
    if (/^<style/i.test(blk)) blk = blk.replace(/(input(?:\[type=(?:radio|checkbox)\])?)\{display:none;?\}/g, function(m0, sel) { hit = true; return sel + '{' + _A11Y_VH + '}'; });
    return blk;
  });
  // Endless CSS animation with no reduced-motion rule of its own (WCAG 2.2.2, 2.3.3). Only people who ask their OS for reduced motion are affected: the
  // animation is switched off for them and the element rests in its normal, un-animated style. Everyone else sees the atom exactly as before.
  if (/infinite/.test(out) && out.indexOf('prefers-reduced-motion') === -1) {
    var sels = [];
    keep.forEach(function(blk) {
      if (!/^<style/i.test(blk)) return;
      blk.replace(/^<style\b[^>]*>|<\/style>$/gi, '').split('}').forEach(function(piece) {
        var ix = piece.lastIndexOf('{');
        if (ix < 1) return;
        var sel = piece.slice(0, ix).trim(), body = piece.slice(ix + 1);
        if (!/animation[^;]*infinite/.test(body) || sel.indexOf('{') !== -1 || sel.charAt(0) === '@') return;
        sel.split(',').forEach(function(x) { x = x.trim(); if (x && !/^(from|to|\d)/.test(x) && sels.indexOf(x) === -1) sels.push(x); });
      });
    });
    rm = '<style>@media (prefers-reduced-motion:reduce){' + (sels.length ? sels.join(',') + ',' : '') + '[style*="infinite"]{animation:none!important}}</style>';
  }
  return (hit ? _A11Y_FOCUS : '') + rm + out;
}
function _a11yInstall() {
  for (var k in _RENDERERS) {
    var f = _RENDERERS[k];
    if (typeof f !== 'function' || f._a11y) continue;
    _RENDERERS[k] = (function(f) {
      var w = function(b) { return _a11yFix(f(b), b); };
      w._a11y = true;
      w._gd = f._gd;
      w._mo = f._mo;
      return w;
    })(f);
  }
}

// Shared theme colour set for the "blueprint"/technical atoms — mirrors
// renderers/web_article.py's _theme_tokens exactly. "site" follows the host
// page's CSS custom properties (light fallbacks keep it identical to the
// light default on any surface that never defined those vars).
function _themeTokens(theme) {
  if (theme === 'dark') {
    return {text:'#e5e7eb', dim:'#94a3b8', surface:'#1e293b', surface2:'#0f172a', border:'rgba(148,163,184,0.25)'};
  }
  if (theme === 'site') {
    return {text:'var(--text,#111827)', dim:'var(--text-muted,#6b7280)', surface:'var(--surface,#fff)', surface2:'var(--surface-2,#f8fafc)', border:'var(--border,#e5e7eb)'};
  }
  return {text:'#111827', dim:'#6b7280', surface:'#fff', surface2:'#f8fafc', border:'#e5e7eb'};
}

// Only allows https, http, mailto, #anchor, and relative paths. Strips javascript:, data:, etc.
function _safeUrl(url) {
  if (!url) return '#';
  var s = String(url).trim();
  return /^(https?:\/\/|mailto:|#|\/)/.test(s) ? _esc(s) : '#';
}

// ── Markdown helper alias — use _markdownToHtml() or this alias _md() ────────
var _md = _markdownToHtml;

// ── Renderers Registry ────────────────────────────────────────────────────────
var _RENDERERS = {};

// ── Category A: Static Content Renderers ──────────────────────────────────────

_RENDERERS['body'] = function(b) {
  return '<p data-cb="node" data-key="' + _ckey(b.type, 'body') + '" class="asw-body">' + _markdownToHtml(b.text) + '</p>';
};

_RENDERERS['paragraph'] = function(b) {
  return '<p data-cb="node" data-key="' + _ckey(b.text, 'paragraph') + '" class="asw-paragraph">' + _markdownToHtml(b.text) + '</p>';
};

_RENDERERS['text_block'] = function(b) {
  return '<p data-cb="node" data-key="' + _ckey(b.text, 'text_block') + '" class="asw-text-block">' + _markdownToHtml(b.text) + '</p>';
};

_RENDERERS['heading'] = function(b) {
  var level = _safeNum(b.level || 2, 2);
  return '<h' + level + ' data-cb="node" data-key="' + _ckey(b.text, 'heading') + '" class="asw-heading">' + _esc(b.text) + '</h' + level + '>';
};

_RENDERERS['presence_bar'] = function(b) {
  var label = b.label !== undefined ? b.label : 'Active now';
  return '<div style="display:inline-flex;align-items:center;gap:8px;min-height:32px;margin:0.3rem 0;">'
    + (label ? '<span style="font-size:0.75rem;color:var(--muted,#5f6368);font-weight:500;">' + _esc(label) + '</span>' : '')
    + '<div data-a2ui-presence style="display:inline-flex;align-items:center;padding-left:6px;min-height:28px;"></div>'
    + '</div>';
};

_RENDERERS['subheading'] = function(b) {
  var level = _safeNum(b.level || 3, 3);
  // Condensed/blueprint heading treatment — mirrors web_article.py's
  // _render_subheading, opt-in only (2026-07-24).
  var style = b.condensed
    ? ' style="font-family:\'Arial Narrow\',\'Helvetica Neue Condensed\',sans-serif;text-transform:uppercase;letter-spacing:0.05em;"'
    : '';
  return '<h' + level + ' data-cb="node" data-key="' + _ckey(b.text, 'subheading') + '" class="asw-subheading"' + style + '>' + _esc(b.text) + '</h' + level + '>';
};

_RENDERERS['blockquote'] = function(b) {
  var cite = b.attribution ? '<cite style="display:block;margin-top:6px;font-size:0.8rem;text-align:right;">— ' + _esc(b.attribution) + '</cite>' : '';
  return '<blockquote data-cb="node" data-key="' + _ckey(b.text, 'blockquote') + '">' + _markdownToHtml(b.text) + cite + '</blockquote>';
};

_RENDERERS['divider'] = function(b) {
  return '<hr class="asw-divider">';
};

_RENDERERS['spacer'] = function(b) {
  var height = b.height || 20;
  return '<div class="asw-spacer" style="height:' + height + 'px;"></div>';
};

_RENDERERS['callout'] = function(b) {
  var kind = b.kind || 'info';
  var styles = {
    'info':    ['ℹ️',  '#e8f0fe', '#1a73e8', '#1558b4'],
    'warning': ['⚠️',  '#fef7e0', '#f9ab00', '#8a4b00'],
    'tip':     ['💡',  '#e6f4ea', '#34a853', '#137333'],
    'danger':  ['🚨',  '#fce8e6', '#ea4335', '#c5221f']
  };
  var s = styles[kind] || styles['info'];
  var emoji = b.icon || s[0];
  var bg = s[1];
  var border = b.color || s[2];
  var text_color = s[3];
  var title = b.title || '';
  var text = typeof _md_inline === 'function' ? _md_inline(b.text || '') : _esc(b.text || '');
  var title_html = title
    ? ('<strong style="color:' + text_color + ';display:block;margin-bottom:4px;">' + emoji + ' ' + _esc(title) + '</strong>')
    : ('<strong style="color:' + text_color + ';">' + emoji + ' </strong>');

  var key = (typeof _ckey === 'function') ? _ckey(b.title, 'callout') : _esc(b.title || 'callout');

  return '<div data-cb="node" data-key="' + key + '" style="background:' + bg + ';border-left:4px solid ' + border + ';border-radius:0 8px 8px 0;'
    + 'padding:16px 20px;margin:1.5rem 0;">'
    + title_html
    + '<span style="color:#3c4043;line-height:1.6;">' + text + '</span>'
    + '</div>';
};

_RENDERERS['alert_banner'] = function(b) {
  var variant = b.variant || 'info'; // info, success, warning, critical
  var icons = { info: 'ℹ️', success: '✅', warning: '⚠️', critical: '🚨' };
  icons.error = icons.critical;   // see inline_alert: the two atoms knew
                                  // different words for the worst case
  var colors = { info: 'var(--accent)', success: 'var(--green)', warning: 'var(--orange)', critical: 'var(--red)' };
  colors.error = colors.critical;
  if (!colors[variant]) variant = 'info';   // unknown variant (e.g. "primary") fell through to an undefined icon and colour
  
  var k = b.variant ? _esc(String(b.variant)) : 'alert_banner';
  return '<div data-cb="node" data-key="' + k + '" class="asw-callout" style="border-left-color:' + colors[variant] + '; background:var(--surface2);">' +
         '<span class="asw-callout-icon">' + (b.icon || icons[variant]) + '</span>' +
         '<div class="asw-callout-content" style="font-weight:500;">' + _markdownToHtml(b.text) +
         // action_label + action_url (schema fields): a link button, opened outside the
         // surface. Only drawn when both are set and the URL is safe.
         (b.action_label && b.action_url ?
           '<div style="margin-top:8px;"><a href="' + _safeUrl(b.action_url) + '" target="_blank" rel="noopener" ' +
           'style="display:inline-block;padding:5px 12px;border-radius:6px;border:1px solid ' + colors[variant] + ';' +
           'color:' + colors[variant] + ';font-size:0.82rem;font-weight:600;text-decoration:none;">' + _esc(b.action_label) + '</a></div>' : '') +
         '</div>' +
         '</div>';
};

_RENDERERS['info_card'] = function(b) {
  return '<div data-cb="node" data-key="' + _ckey(b.title, 'info_card') + '" class="asw-native-card">' +
         (b.title ? '<div style="font-weight:700;margin-bottom:8px;font-size:0.95rem;">' + _esc(b.title) + '</div>' : '') +
         '<div style="font-size:0.88rem;color:var(--muted);">' + _markdownToHtml(b.text) + '</div>' +
         '</div>';
};

_RENDERERS['code_block'] = function(b) {
  var lang = _esc(b.language || '');
  var rawContent = b.content || '';
  var content = _esc(rawContent);
  if (lang.toLowerCase() === 'json') {
    content = content.replace(/(&quot;(?:[^&]|&(?!quot;))*?&quot;)(:)?|\b(true|false|null)\b|(-?\d+\.?\d*)/g, function(m, string, colon, kw, num) {
      if (string !== undefined) {
        var color = colon ? '#3EE0F0' : '#E8836B';
        return '<span style="color:' + color + '">' + string + '</span>' + (colon || '');
      }
      if (kw !== undefined) {
        return '<span style="color:#818CF8">' + kw + '</span>';
      }
      if (num !== undefined) {
        return '<span style="color:#F5C24B">' + num + '</span>';
      }
      return m;
    });
  }
  var lang_bar = lang ? ('<div data-cb="node" data-key="' + _ckey(b.content, 'code_block') + '" style="padding:6px 14px;background:#0d1117;border-radius:8px 8px 0 0;' +
    'font-size:0.72rem;color:#6b7280;font-family:ui-monospace,monospace;">' + lang + '</div>') : '';
  var radius = lang ? '0 0 8px 8px' : '8px';
  return lang_bar + '<pre style="margin:0 0 1.5em;background:#0d1117;color:#cdd6f4;' +
    'padding:16px 18px;border-radius:' + radius + ';overflow-x:auto;font-size:0.875em;' +
    'font-family:ui-monospace,monospace;line-height:1.6;"><code>' + content + '</code></pre>';
};

_RENDERERS['code'] = function(b) {
  return '<pre data-cb="node" data-key="' + _ckey(b.language, 'code') + '"><code class="language-' + _esc(b.language || 'text') + '">' + _esc(b.content) + '</code></pre>';
};

_RENDERERS['inline_code'] = function(b) {
  return '<code data-cb="node" data-key="' + _ckey(b.text, 'inline_code') + '">' + _esc(b.text) + '</code>';
};

_RENDERERS['tag_chip'] = function(b) {
  var color = b.color || 'var(--accent)';
  return '<span data-cb="node" data-key="' + _ckey(b.text, 'tag_chip') + '" class="asw-badge" style="background:rgba(26,115,232,0.1);color:' + color + ';padding:4px 8px;border-radius:12px;border-radius:var(--a2ui-radius,12px);font-size:0.75rem;font-weight:600;margin-right:6px;">' + _esc(b.text) + '</span>';
};

_RENDERERS['badge'] = function(b) {
  var color = b.color || 'var(--muted)';
  return '<span data-cb="node" data-key="' + _ckey(b.text, 'badge') + '" class="asw-badge" style="border:1px solid ' + color + ';color:' + color + ';padding:2px 6px;border-radius:var(--a2ui-radius-sm,6px);font-size:0.7rem;font-weight:600;text-transform:uppercase;">' + _esc(b.text) + '</span>';
};

_RENDERERS['image'] = function(b) {
  var url = b.url || b.src || b.image_url || '';
  var alt = b.alt !== undefined ? b.alt : '';
  var caption = b.caption !== undefined ? b.caption : '';
  var width = b.width !== undefined ? b.width : '100%';
  var cap_html = caption ? '<p style="font-size:0.8rem;text-align:center;color:var(--muted,#5f6368);margin:6px 0 0;">' + _esc(caption) + '</p>' : '';
  return '<div data-cb="node" data-key="' + _ckey(b.url, 'image') + '" style="margin:1.5rem 0;text-align:center;">'
       + '<img src="' + _esc(url) + '" alt="' + _esc(alt) + '" style="max-width:' + _esc(String(width)) + ';height:auto;'
       + 'border-radius:8px;display:block;margin:0 auto;">'
       + cap_html + '</div>';
};

_RENDERERS['highlighted_text'] = function(b) {
  var color = b.color || '#fef08a';
  var noteAttr = b.annotation ? ' data-note="' + _esc(b.annotation) + '"' : '';
  return '<mark data-cb="node" data-key="' + _ckey(b.text, 'highlighted_text') + '" class="asw-highlight" style="background:' + color + '"' + noteAttr + '>' + _esc(b.text) + '</mark>';
};

_RENDERERS['table'] = function(b) {
  // Optional col_widths (2026-07-24, mirrors Python) — inline width per
  // column so a long first-column label doesn't pull extra free space from
  // single-glyph ✅/❌ cells; table-layout:fixed only takes effect once
  // explicit widths are given.
  // Each width is checked first: a number followed by %, px or rem, nothing else; anything else is dropped (mirrors Python).
  var colWidths = [];
  if (Array.isArray(b.col_widths)) {
    for (var cw = 0; cw < b.col_widths.length; cw++) {
      var cwv = (typeof b.col_widths[cw] === 'string') ? b.col_widths[cw].trim() : '';
      colWidths.push(/^[0-9]{1,4}(\.[0-9]{1,3})?(%|px|rem)$/.test(cwv) ? cwv : '');
    }
  }
  var anyWidth = colWidths.some(function(x) { return !!x; });
  var tableStyle = anyWidth ? ' style="table-layout:fixed;width:100%;"' : '';
  function w(i) { return (i < colWidths.length && colWidths[i]) ? (' style="width:' + colWidths[i] + ';"') : ''; }
  var html = '<table' + tableStyle + '>';
  // Schema declares `caption`; this never used it at all (surface-parity debt). 2026-09-27.
  if (b.caption) html += '<caption style="padding:8px;font-size:0.8rem;color:var(--a2ui-faint,#757575);text-align:left;">' + _esc(b.caption) + '</caption>';
  if (b.headers && b.headers.length) {
    html += '<thead><tr>';
    for (var i = 0; i < b.headers.length; i++) {
      html += '<th' + w(i) + '>' + _esc(b.headers[i]) + '</th>';
    }
    html += '</tr></thead>';
  }
  if (b.rows && b.rows.length) {
    html += '<tbody>';
    for (var r = 0; r < b.rows.length; r++) {
      html += '<tr>';
      for (var c = 0; c < b.rows[r].length; c++) {
        html += '<td' + w(c) + '>' + _markdownToHtml(b.rows[r][c]) + '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody>';
  }
  html += '</table>';
  return html;
};

_RENDERERS['bullet_list'] = function(b) {
  var items = b.items || [];
  var items_html = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var isDict = item !== null && typeof item === 'object' && !Array.isArray(item);
    var labelVal = isDict ? item.label : undefined;
    var textVal = isDict ? (item.text != null ? item.text : "") : "";
    var keyRaw = isDict ? (labelVal || textVal) : String(item);
    var key = _esc(keyRaw != null ? String(keyRaw) : "");

    if (isDict && item.label) {
      items_html.push('<li data-cb="node" data-key="' + key + '"><strong data-cb="label" data-key="' + key + '">' + _md_inline(item.label) + '</strong> ' + _md_inline(textVal) + '</li>');
    } else {
      items_html.push('<li data-cb="node" data-key="' + key + '">' + _md_inline(textVal) + '</li>');
    }
  }
  return '<ul>' + items_html.join('') + '</ul>';
};

// sortable_list — drag to reorder. A DATA atom, not a domain one: it renders
// whatever {id, label} pairs it is given and emits a position, so the same atom
// serves form fields, a shopping run, or any other AUTHORED ordering. There is
// deliberately no sortable_jobs and no sortable_fields — that is the shape the
// vocabulary already drifted into once (onFlightClick, onAssign: one named
// event per use case, each with its own binding branch).
//
// The gesture stays entirely inside the atom and never reaches the state
// engine; only the RESULT crosses the wire, as one discrete `onReorder` event
// carrying {id, order}. That is what lets a continuous, 60fps interaction live
// inside a declarative binding model — same containment the canvas atoms and
// comparison_morph already rely on.
//
// `order` is FRACTIONAL: a drop between neighbours takes the midpoint of their
// two orders, so exactly ONE item changes. Dense re-indexing would rewrite
// every row's position on every drag, which turns a one-line, reviewable diff
// into a wall of noise — and reviewability is the whole point where the result
// is an overlay someone accepts or reverts.
//
// KNOWN LIMIT: HTML5 drag-and-drop, so this is a pointer interaction. It does
// not work on touch, and drag alone is an accessibility failure — it must
// always supplement a keyboard or written path, never replace one.
_RENDERERS['sortable_list'] = function(b) {
  var items = Array.isArray(b.items) ? b.items : [];
  var html = '<div data-a2ui-sortable style="margin:var(--a2ui-block-gap,1.25rem) 0;">';
  if (!items.length) {
    return html + '<div style="padding:12px;color:var(--muted,#6b7280);font-size:0.875rem;">'
         + _esc(b.emptyMessage || 'Nothing to reorder.') + '</div></div>';
  }
  if (b.label) {
    html += '<div style="font-size:0.8rem;font-weight:600;color:var(--muted,#6b7280);'
          + 'margin-bottom:6px;">' + _esc(b.label) + '</div>';
  }
  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    var ord = (it.order === undefined || it.order === null) ? i : it.order;
    html += '<div draggable="true" data-sid="' + _esc(String(it.id === undefined ? i : it.id))
         + '" data-sorder="' + _esc(String(ord)) + '"'
         + (it.group === undefined || it.group === null ? ''
            : ' data-sgroup="' + _esc(String(it.group)) + '"')
         + ' style="display:flex;align-items:center;gap:10px;padding:10px 12px;margin:4px 0;'
         + 'background:var(--surface,#f9fafb);border:1px solid var(--border,#e5e7eb);'
         + 'border-radius:8px;cursor:grab;font-size:0.9rem;color:var(--text,#111827);">'
         + '<span aria-hidden="true" style="color:var(--muted,#9ca3af);line-height:1;">⠿</span>'
         + '<span>' + _esc(it.label === undefined ? String(it.id) : it.label) + '</span>'
         + (it.note ? '<span style="margin-left:auto;font-size:0.78rem;color:var(--muted,#6b7280);">'
                      + _esc(it.note) + '</span>' : '')
         + '</div>';
  }
  return html + '</div>';
};

// preview_frame — an iframe whose SRC is bound to a wire, so picking a value
// elsewhere on the page re-navigates it CLIENT-SIDE: no server round trip, no
// paint_result, nothing else on the page repainted. A DATA atom, same spirit
// as sortable_list: it knows nothing about what the iframe shows, only that
// its `src` prop is wired to another node's value. No new engine mechanism —
// compileWires already forwards any non-output wire prop into
// domBridge.setProp(id, propName, val); this just gives `src` a place to
// land, the same path text interpolation already uses to patch a span.
//
// Meant to sit next to a picker (a `menu`/`select` atom) and a StringTemplate
// primitive that turns the picked value into a URL:
//   {"atom": "preview_frame", "id": "atom_preview",
//    "props": {"label": "Preview", "height": 360},
//    "wire": {"src": "#preview_url.value"}}
//
// Same-origin only in practice: nothing here relaxes sandboxing. A
// cross-origin src is subject to the embedded page's own frame-ancestors /
// X-Frame-Options exactly as any other iframe, and inside the GAS iframe
// sandbox this degrades the same way embed_google_slides/embed_youtube do.
_RENDERERS['preview_frame'] = function(b) {
  var src = b.src || '';
  var height = parseInt(b.height, 10) || 320;
  var label = b.label ? '<div style="font-size:0.8rem;font-weight:600;color:var(--muted,#6b7280);'
      + 'margin-bottom:6px;">' + _esc(b.label) + '</div>' : '';
  var placeholder = '<div data-a2ui-frame-placeholder style="display:' + (src ? 'none' : 'flex')
      + ';align-items:center;justify-content:center;height:' + height + 'px;'
      + 'border:1px dashed var(--border,#e5e7eb);border-radius:8px;color:var(--muted,#6b7280);'
      + 'font-size:0.875rem;background:var(--surface,#f9fafb);">'
      + _esc(b.emptyMessage || 'Nothing selected yet.') + '</div>';
  var frame = '<iframe data-a2ui-frame src="' + _esc(src) + '" style="display:' + (src ? '' : 'none')
      + ';width:100%;height:' + height + 'px;border:1px solid var(--border,#e5e7eb);border-radius:12px;border-radius:var(--a2ui-radius,12px);" '
      + 'loading="lazy" title="' + _esc(b.label || 'Preview') + '"></iframe>';
  return '<div>' + label + placeholder + frame + '</div>';
};

// ── Category B: Link / Navigation Renderers ─────────────────────────────────

// same_tab: same opt-in chip_group already has, and the same reasoning —
// default NEW TAB (right for the common case, an outbound link to somewhere
// that is not this app), same_tab:true for an in-app "go to this page" link
// that should behave like ordinary navigation. link_button/cta_button
// shipped hard-coded to target="_top" (same tab) with no opt-out at all,
// which is exactly backwards for an outbound product/vendor link — clicking
// one on a plain (non-iframed) host REPLACED the app instead of opening
// alongside it. Default flipped here; existing same-tab USES (in-app "next
// page" links) opt in explicitly. Found live 2026-08-15, maison's purchase-
// suggestion links.
_RENDERERS['link_button'] = function(b) {
  var target = b.same_tab ? '_top' : '_blank';
  return '<div data-cb="node" data-key="' + _ckey(b.label, 'link_button') + '" style="margin:12px 0;">' +
         '<a href="' + _safeUrl(b.url) + '" class="asw-btn asw-btn-primary" target="' + target + '">' + _esc(b.label) + '</a>' +
         '</div>';
};

_RENDERERS['cta_button'] = function(b) {
  var target = b.same_tab ? '_top' : '_blank';
  return '<div data-cb="node" data-key="' + _ckey(b.label, 'cta_button') + '" style="margin:16px 0;text-align:center;">' +
         '<a href="' + _safeUrl(b.url) + '" class="asw-btn asw-btn-primary" style="padding:10px 24px;font-size:0.85rem;" target="' + target + '">' + _esc(b.label) + '</a>' +
         '</div>';
};

_RENDERERS['lesson_nav'] = function(b) {
  var prevHtml = b.prev_url ? 
    '<a href="' + _safeUrl(b.prev_url) + '" class="asw-lesson-nav-side" target="_top"><span class="nav-arrow">←</span><span>' + _esc(b.prev_title || 'Previous') + '</span></a>' : 
    '<span></span>';
  var nextHtml = b.next_url ? 
    '<a href="' + _safeUrl(b.next_url) + '" class="asw-lesson-nav-side" style="justify-content:flex-end;text-align:right;" target="_top"><span>' + _esc(b.next_title || 'Next') + '</span><span class="nav-arrow">→</span></a>' : 
    '<span></span>';
  
  var moduleLabel = b.module_label ? '<div class="asw-lesson-nav-module">' + _esc(b.module_label) + '</div>' : '';
  
  var checkbox = b.show_completion ? 
    '<label class="asw-complete-row"><input type="checkbox" onchange="if(typeof localStorage !== \'undefined\'){localStorage.setItem(\'complete-\' + ' + _esc(_jsJson(String(b.current_title))) + ', this.checked);}"> Mark as complete</label>' : '';

  return '<div data-cb="node" data-key="' + _ckey(b.current_title, 'lesson_nav') + '" class="asw-lesson-nav">' +
         prevHtml +
         '<div class="asw-lesson-nav-center">' + moduleLabel + '<div class="asw-lesson-nav-title">' + _esc(b.current_title) + '</div>' + checkbox + '</div>' +
         nextHtml +
         '</div>';
};

_RENDERERS['course_progress_card'] = function(b) {
  var modules = b.modules || [];
  var accent = b.accent || 'var(--accent)';
  var lessonsTotal = 0;
  var lessonsDone = 0;
  
  var modsHtml = '';
  for (var i = 0; i < modules.length; i++) {
    var m = modules[i];
    var lt = m.lessons_total || 1;
    var ld = m.lessons_done || 0;
    lessonsTotal += lt;
    lessonsDone += ld;
    var mpct = Math.min(100, Math.round((ld / lt) * 100));
    
    var mKey = _esc(String(m.title || ''));
    modsHtml += '<div data-cb="item" data-key="' + mKey + '" class="asw-course-module">' +
                '<div class="asw-course-mod-row">' +
                '<span data-cb="label" data-key="' + mKey + '" class="asw-course-mod-name">' + _esc(m.title) + '</span>' +
                '<span class="asw-course-mod-pct">' + _esc(ld) + '/' + _esc(lt) + '</span>' +
                '</div>' +
                '<div class="asw-course-bar-track">' +
                '<div class="asw-course-bar-fill" style="width:' + mpct + '%;background:' + accent + ';"></div>' +
                '</div>' +
                '</div>';
  }
  
  var overallPct = lessonsTotal ? Math.min(100, Math.round((lessonsDone / lessonsTotal) * 100)) : 0;
  
  return '<div class="asw-course-card">' +
         '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">' +
         '<div class="asw-course-title">' + _esc(b.course_title) + '</div>' +
         '<div style="font-family:var(--mono);font-size:1.1rem;font-weight:700;color:' + accent + '">' + overallPct + '%</div>' +
         '</div>' +
         modsHtml +
         '</div>';
};

// ── Category C: Interactive Renderers ────────────────────────────────────────

_RENDERERS['quiz_question'] = function(b) {
  // Schema says options are plain strings, but a common alternate shape sends
  // {label, value} objects; _esc(obj) here stringified to the literal text
  // "[object Object]", losing every option (surface-parity debt: the Python side's
  // f-string-of-dict happened to still embed the label by accident). Normalise explicitly.
  // 2026-09-27.
  var options = (b.options || []).map(function(o) {
    return (typeof o === 'string') ? o : (o.label || o.text || o.value || String(o));
  });
  var correctIdx = parseInt(b.correct, 10) || 0;
  var explanation = b.explanation || '';
  var atomId = b.id || 'quiz-' + Math.floor(Math.random() * 100000);
  var uid = 'q' + Math.floor(Math.random() * 100000);

  var optsHtml = '';
  for (var i = 0; i < options.length; i++) {
    optsHtml += '<div class="asw-quiz-opt" id="' + uid + '-opt-' + i + '" data-idx="' + i + '" role="radio" aria-checked="false" tabindex="0" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.click();}">' + _esc(options[i]) + '</div>';
  }

  var expHtml = explanation ? '<div class="asw-quiz-explain" id="' + uid + '-explain">' + _markdownToHtml(explanation) + '</div>' : '';

  var initScript = '<script>(function(){ initQuiz(' + _jsJson(uid) + ',' + correctIdx + ',' + _jsJson(atomId) + '); })();</script>';

  return '<div class="asw-quiz" id="' + uid + '-quiz">' +
         '<div class="asw-quiz-label">Question</div>' +
         '<div class="asw-quiz-q">' + _esc(b.question) + '</div>' +
         '<div class="asw-quiz-opts" role="radiogroup" aria-label="' + _esc(b.question) + '">' + optsHtml + '</div>' +
         expHtml +
         '</div>' +
         initScript;
};

_RENDERERS['fill_in_blank'] = function(b) {
  var template = _esc(b.template || '');
  var atomId = b.id || 'fib-' + Math.floor(Math.random() * 100000);
  var uid = 'fib' + Math.floor(Math.random() * 100000);
  var hintHtml = b.hint ? '<p style="margin-top:8px;font-size:0.8rem;color:var(--muted)">💡 ' + _esc(b.hint) + '</p>' : '';

  var blankIdx = 0;
  var htmlTemplate = template.replace(/\{blank\}/g, function() {
    var i = blankIdx++;
    return '<input class="asw-fib-input" id="' + uid + '-inp-' + i + '" data-idx="' + i + '" placeholder="…" autocomplete="off">';
  });

  var initScript = '<script>(function(){ initFillInBlank(' + _jsJson(uid) + ',' + _jsJson(atomId) + '); })();</script>';

  return '<div class="asw-fib" id="' + uid + '-fib">' +
         '<div class="asw-fib-label">Fill in the blank</div>' +
         '<div style="font-size:0.9rem;line-height:2;">' + htmlTemplate + '</div>' +
         hintHtml +
         '<div class="asw-fib-actions">' +
         '<button class="asw-btn asw-btn-primary" id="' + uid + '-check">Check</button>' +
         '<button class="asw-btn asw-btn-ghost" id="' + uid + '-reset">Reset</button>' +
         '</div>' +
         '</div>' +
         initScript;
};

_RENDERERS['match_exercise'] = function(b) {
  var pairs = Array.isArray(b.pairs) ? b.pairs.filter(function(p) { return p && typeof p === 'object' && !Array.isArray(p); }) : [];
  if (!pairs.length) return '';
  var atomId = _textLoose(b.id) || 'match-' + Math.floor(Math.random() * 100000);
  var uid = 'match' + Math.floor(Math.random() * 100000);

  var lefts = [];
  var rights = [];
  var correctMap = {};

  for (var i = 0; i < pairs.length; i++) {
    lefts.push({ idx: i, text: _firstText(pairs[i].term, pairs[i].left, pairs[i].key) });
    rights.push({ idx: i, text: _firstText(pairs[i].definition, pairs[i].right, pairs[i].value) });
  }

  // Shuffle right side if desired
  if (b.shuffle !== false) {
    rights.sort(function() { return Math.random() - 0.5; });
  }

  // Map left idx to right side visual position idx
  for (var l = 0; l < lefts.length; l++) {
    for (var r = 0; r < rights.length; r++) {
      if (lefts[l].idx === rights[r].idx) {
        correctMap[l] = r;
      }
    }
  }

  var leftsHtml = '';
  for (var l2 = 0; l2 < lefts.length; l2++) {
    leftsHtml += '<div data-cb="item" data-key="' + _esc(lefts[l2].text) + '" class="asw-match-item" id="' + uid + '-l-' + l2 + '" data-side="left" data-idx="' + l2 + '">' + _esc(lefts[l2].text) + '</div>';
  }

  var rightsHtml = '';
  for (var r2 = 0; r2 < rights.length; r2++) {
    rightsHtml += '<div class="asw-match-item" id="' + uid + '-r-' + r2 + '" data-side="right" data-idx="' + r2 + '">' + _esc(rights[r2].text) + '</div>';
  }

  var initScript = '<script>(function(){ initMatchExercise(' + _jsJson(uid) + ',' + _jsJson(atomId) + ',' + _jsJson(correctMap) + '); })();</script>';

  return '<div class="asw-match">' +
         '<div class="asw-match-label">Matching Exercise</div>' +
         '<div class="asw-match-sub">Click a term, then click its matching definition.</div>' +
         '<div class="asw-match-grid">' +
         '<div class="asw-match-col"><h4>Term</h4>' + leftsHtml + '</div>' +
         '<div class="asw-match-col"><h4>Definition</h4>' + rightsHtml + '</div>' +
         '</div>' +
         '<div class="asw-match-score">Matched: <strong id="' + uid + '-score">0 / ' + pairs.length + '</strong></div>' +
         '</div>' +
         initScript;
};

_RENDERERS['hint_reveal'] = function(b) {
  var hint = b.hint || b.text || '';
  var label = b.label !== undefined ? b.label : 'Show hint';
  var key = _ckey ? _ckey(undefined, 'hint_reveal') : 'hint_reveal';
  var accent = b.accent || '#7c3aed';
  return '<details data-cb="node" data-key="' + key + '" style="border:1px dashed #d1d5db;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:8px 12px;margin:1rem 0;">' +
         '<summary style="cursor:pointer;font-size:0.84rem;color:' + accent + ';font-weight:600;' +
         'list-style:none;">💡 ' + _esc(label) + '</summary>' +
         '<div style="margin-top:8px;font-size:0.86rem;color:#374151;">' + _md_inline(hint) + '</div></details>';
};

_RENDERERS['achievement_badge'] = function(b) {
  var icon = b.icon || '🏆';
  var color = b.color || 'var(--yellow)';
  var size = b.size || 'card';
  var locked = !!b.locked;
  
  var badgeClass = 'asw-achievement' + (locked ? ' locked' : '');
  var unlockedHtml = b.unlocked_at && !locked ? '<div class="asw-achievement-date">Unlocked ' + _esc(b.unlocked_at) + '</div>' : '';

  var k = b.title ? _esc(String(b.title)) : 'achievement_badge';
  if (size === 'pill') {
    return '<span data-cb="node" data-key="' + k + '" class="' + badgeClass + '" style="border-color:' + color + ';display:inline-flex;padding:6px 14px;align-items:center;gap:6px;margin:4px 0;">' +
           '<span class="asw-achievement-icon" style="font-size:1.1rem;line-height:1;">' + icon + '</span>' +
           '<span class="asw-achievement-title" style="color:' + color + ';margin:0;font-size:0.8rem;">' + _esc(b.title) + '</span>' +
           '</span>';
  }

  return '<div data-cb="node" data-key="' + k + '" class="' + badgeClass + '" style="border-color:' + color + ';">' +
         '<div class="asw-achievement-icon">' + icon + '</div>' +
         '<div>' +
         '<div class="asw-achievement-title" style="color:' + color + '">' + _esc(b.title) + '</div>' +
         (b.description ? '<div class="asw-achievement-desc">' + _esc(b.description) + '</div>' : '') +
         unlockedHtml +
         '</div>' +
         '</div>';
};

_RENDERERS['score_summary'] = function(b) {
  function count(v, d) { var n = _numLoose(v); return n === null ? d : Math.max(-1e12, Math.min(1e12, Math.floor(n))); }
  var correct = Math.max(0, count(b.correct, 0));
  var total = count(b.total, 1);
  if (total <= 0) total = 1;
  var tn = _numLoose(b.pass_threshold);
  var threshold = tn === null ? 60 : tn;
  var pct = Math.min(100, Math.floor(correct / total * 100 + 0.5));
  var passed = pct >= threshold;
  var color = passed ? '#047857' : '#b91c1c';
  var label = passed ? 'Passed' : 'Failed';
  var timeTaken = _textLoose(b.time_taken);
  var retryLabel = _textLoose(b.retry_label);
  var continueLabel = _textLoose(b.continue_label);
  var timeHtml = timeTaken ? '<div style="text-align:center;margin-top:8px;font-size:0.8rem;color:#6b7280;">Time: ' + _esc(timeTaken) + '</div>' : '';
  var retry = retryLabel ? '<button type="button" onclick="location.reload();" style="margin-right:8px;padding:8px 18px;border-radius:12px;border-radius:var(--a2ui-radius,12px);'
    + 'border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);background:transparent;font-family:inherit;font-size:0.85rem;cursor:pointer;color:#374151;">'
    + _esc(retryLabel) + '</button>' : '';
  var cont = continueLabel ? '<a href="' + _esc(_safe_href(b.continue_url) || '#') + '" target="_top" style="padding:8px 18px;border-radius:8px;'
    + 'background:#4f46e5;color:#fff;font-size:0.85rem;text-decoration:none;display:inline-block;">'
    + _esc(continueLabel) + '</a>' : '';
  var ctas = (retry || cont) ? '<div style="text-align:center;margin-top:14px;">' + retry + cont + '</div>' : '';
  return '<div data-cb="node" data-key="score_summary" style="font-family:system-ui,sans-serif;padding:24px;border-radius:14px;'
    + 'background:rgba(0,0,0,0.02);border:1px solid #e5e7eb;text-align:center;">'
    + '<div style="font-size:2.8rem;font-weight:800;color:' + color + ';">' + pct + '%</div>'
    + '<div style="font-weight:700;color:' + color + ';margin-bottom:4px;">' + label + '</div>'
    + '<div style="color:#6b7280;font-size:0.85rem;">' + correct + ' / ' + total + ' correct</div>'
    + timeHtml + ctas + '</div>';
};

_RENDERERS['xp_bar'] = function(b) {
  var xpCurrent = b.xp_current || 0;
  var xpNext = b.xp_next || 100;
  var pct = Math.min(100, Math.round((xpCurrent / xpNext) * 100));
  var accent = b.accent || 'var(--accent)';
  
  return '<div data-cb="node" data-key="' + _ckey(b.level_label, 'xp_bar') + '" class="asw-xp">' +
         '<div class="asw-xp-row">' +
         '<span class="asw-xp-level">' + _esc(b.level_label || 'Level 1') + '</span>' +
         '<span class="asw-xp-count">' + xpCurrent + ' / ' + xpNext + ' XP</span>' +
         '</div>' +
         '<div class="asw-xp-track">' +
         '<div class="asw-xp-fill" style="width:' + pct + '%;background:' + accent + ';"></div>' +
         '</div>' +
         '</div>';
};

// ── Category D: Workspace-Native Renderers ───────────────────────────────────

_RENDERERS['drive_file_list'] = function(b) {
  var folderId = b.folder_id;
  var maxResults = b.max_results || 10;
  var files = [];
  var errorMsg = null;
  
  // Real implementation (GAS native server code)
  if (typeof DriveApp !== 'undefined') {
    try {
      var folder = DriveApp.getFolderById(folderId);
      var fileIterator = folder.getFiles();
      var count = 0;
      while (fileIterator.hasNext() && count < maxResults) {
        var file = fileIterator.next();
        files.push({
          name: file.getName(),
          url: file.getUrl(),
          mimeType: file.getMimeType()
        });
        count++;
      }
    } catch (err) {
      errorMsg = err.message;
    }
  } else {
    // Fallback/Mock data for preview
    files = [
      { name: 'Document_1.pdf', url: '#', mimeType: 'application/pdf' },
      { name: 'Project_Sheet.xlsx', url: '#', mimeType: 'application/vnd.google-apps.spreadsheet' },
      { name: 'Slideshow.gslides', url: '#', mimeType: 'application/vnd.google-apps.presentation' }
    ];
  }

  var listHtml = '';
  if (errorMsg) {
    listHtml = '<div style="font-size:0.82rem;color:var(--red);">Unable to retrieve files: ' + _esc(errorMsg) + '</div>';
  } else if (files.length === 0) {
    listHtml = '<div style="font-size:0.82rem;color:var(--muted);">No files found in folder.</div>';
  } else {
    listHtml += '<ul class="asw-drive-list">';
    for (var i = 0; i < files.length; i++) {
      var icon = '📄';
      if (files[i].mimeType.indexOf('pdf') !== -1) icon = '📕';
      else if (files[i].mimeType.indexOf('spreadsheet') !== -1) icon = '📊';
      else if (files[i].mimeType.indexOf('presentation') !== -1) icon = '📈';
      else if (files[i].mimeType.indexOf('folder') !== -1) icon = '📁';
      
      listHtml += '<li class="asw-drive-item">' +
                  '<span class="asw-drive-icon">' + icon + '</span>' +
                  '<a href="' + _esc(files[i].url) + '" class="asw-drive-link" target="_top">' + _esc(files[i].name) + '</a>' +
                  '</li>';
    }
    listHtml += '</ul>';
  }

  return '<div data-cb="node" data-key="' + _ckey(b.folder_id, 'drive_file_list') + '" class="asw-native-card">' +
         '<div class="asw-native-header"><span class="asw-native-header-icon">📁</span> Google Drive Folder</div>' +
         listHtml +
         '</div>';
};

_RENDERERS['sheet_preview'] = function(b) {
  var spreadsheetId = b.spreadsheet_id;
  var sheetName = b.sheet_name;
  var rangeStr = b.range;
  var data = [];
  var errorMsg = null;
  
  if (typeof SpreadsheetApp !== 'undefined') {
    try {
      var ss = SpreadsheetApp.openById(spreadsheetId);
      var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
      var range = sheet.getRange(rangeStr);
      data = range.getValues();
    } catch (err) {
      errorMsg = err.message;
    }
  } else {
    // Fallback/Mock data for preview
    data = [
      ['Header 1', 'Header 2', 'Header 3'],
      ['Row 1 Col 1', 'Row 1 Col 2', 'Row 1 Col 3'],
      ['Row 2 Col 1', 'Row 2 Col 2', 'Row 2 Col 3']
    ];
  }

  var tableHtml = '';
  if (errorMsg) {
    tableHtml = '<div style="font-size:0.82rem;color:var(--red);">Unable to load Sheet range: ' + _esc(errorMsg) + '</div>';
  } else {
    tableHtml += '<div class="asw-sheet-preview-wrapper"><table class="asw-sheet-table">';
    for (var r = 0; r < data.length; r++) {
      tableHtml += '<tr>';
      for (var c = 0; c < data[r].length; c++) {
        var cellText = _esc(data[r][c]);
        if (r === 0) {
          tableHtml += '<th>' + cellText + '</th>';
        } else {
          tableHtml += '<td>' + cellText + '</td>';
        }
      }
      tableHtml += '</tr>';
    }
    tableHtml += '</table></div>';
  }

  return '<div data-cb="node" data-key="' + _ckey(spreadsheetId, 'sheet_preview') + '" class="asw-native-card">' +
         '<div class="asw-native-header"><span class="asw-native-header-icon">📊</span> Google Sheet Live Preview (' + _esc(sheetName || 'Sheet1') + '!' + _esc(rangeStr) + ')</div>' +
         tableHtml +
         '</div>';
};

_RENDERERS['gmail_summary'] = function(b) {
  var query = b.query || 'is:unread';
  var maxResults = b.max_results || 5;
  var threads = [];
  var errorMsg = null;
  
  if (typeof GmailApp !== 'undefined') {
    try {
      var gmailThreads = GmailApp.search(query, 0, maxResults);
      for (var i = 0; i < gmailThreads.length; i++) {
        var firstMsg = gmailThreads[i].getMessages()[0];
        threads.push({
          subject: gmailThreads[i].getFirstMessageSubject(),
          from: firstMsg.getFrom(),
          date: firstMsg.getDate().toLocaleDateString()
        });
      }
    } catch (err) {
      errorMsg = err.message;
    }
  } else {
    // Fallback/Mock data for preview
    threads = [
      { from: 'Google Apps Script team <dev@google.com>', subject: 'New V8 features available', date: '6/16/2026' },
      { from: 'GitHub Notification <noreply@github.com>', subject: '[a2ui-catalogue] Pull request #4 merged', date: '6/15/2026' }
    ];
  }

  var listHtml = '';
  if (errorMsg) {
    listHtml = '<div style="font-size:0.82rem;color:var(--red);">Gmail access failed: ' + _esc(errorMsg) + '</div>';
  } else if (threads.length === 0) {
    listHtml = '<div style="font-size:0.82rem;color:var(--muted);">No messages matched query "' + _esc(query) + '".</div>';
  } else {
    listHtml += '<ul class="asw-gmail-list">';
    for (var i = 0; i < threads.length; i++) {
      listHtml += '<li class="asw-gmail-item">' +
                  '<div class="asw-gmail-meta">' +
                  '<span class="asw-gmail-from">' + _esc(threads[i].from) + '</span>' +
                  '<span class="asw-gmail-date">' + _esc(threads[i].date) + '</span>' +
                  '</div>' +
                  '<div class="asw-gmail-subject">' + _esc(threads[i].subject) + '</div>' +
                  '</li>';
    }
    listHtml += '</ul>';
  }

  return '<div data-cb="node" data-key="' + _ckey(b.query, 'gmail_summary') + '" class="asw-native-card">' +
         '<div class="asw-native-header"><span class="asw-native-header-icon">✉️</span> Gmail Search: "' + _esc(query) + '"</div>' +
         listHtml +
         '</div>';
};

_RENDERERS['calendar_upcoming'] = function(b) {
  var maxResults = b.max_results || 5;
  var events = [];
  var errorMsg = null;
  
  if (typeof CalendarApp !== 'undefined') {
    try {
      var cal = CalendarApp.getDefaultCalendar();
      var now = new Date();
      var end = new Date(now.getTime() + (30 * 24 * 60 * 60 * 1000)); // 30 days ahead
      var calEvents = cal.getEvents(now, end);
      
      var limit = Math.min(calEvents.length, maxResults);
      for (var i = 0; i < limit; i++) {
        var start = calEvents[i].getStartTime();
        events.push({
          title: calEvents[i].getTitle(),
          startDay: start.getDate(),
          startMonth: start.toLocaleDateString(undefined, { month: 'short' }),
          timeStr: start.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
        });
      }
    } catch (err) {
      errorMsg = err.message;
    }
  } else {
    // Fallback/Mock data for preview
    events = [
      { title: 'A2UI Review Meeting', startDay: 18, startMonth: 'Jun', timeStr: '10:00 AM' },
      { title: 'Weekly Pair Programming', startDay: 20, startMonth: 'Jun', timeStr: '02:00 PM' }
    ];
  }

  var listHtml = '';
  if (errorMsg) {
    listHtml = '<div style="font-size:0.82rem;color:var(--red);">Calendar access failed: ' + _esc(errorMsg) + '</div>';
  } else if (events.length === 0) {
    listHtml = '<div style="font-size:0.82rem;color:var(--muted);">No upcoming events.</div>';
  } else {
    listHtml += '<ul class="asw-cal-list">';
    for (var i = 0; i < events.length; i++) {
      listHtml += '<li class="asw-cal-item">' +
                  '<div class="asw-cal-date-badge">' +
                  '<span class="day">' + events[i].startDay + '</span>' +
                  '<span class="month">' + events[i].startMonth + '</span>' +
                  '</div>' +
                  '<div class="asw-cal-details">' +
                  '<span class="asw-cal-title">' + _esc(events[i].title) + '</span>' +
                  '<span class="asw-cal-time">⏰ ' + events[i].timeStr + '</span>' +
                  '</div>' +
                  '</li>';
    }
    listHtml += '</ul>';
  }

  return '<div data-cb="node" data-key="' + _ckey(undefined, 'calendar_upcoming') + '" class="asw-native-card">' +
         '<div class="asw-native-header"><span class="asw-native-header-icon">📅</span> Calendar Schedule</div>' +
         listHtml +
         '</div>';
};

_RENDERERS['user_greeting'] = function(b) {
  var prefix = b.prefix || 'Hello';
  var email = 'curtis@example.com';
  
  if (typeof Session !== 'undefined') {
    try {
      email = Session.getActiveUser().getEmail() || email;
    } catch (err) {}
  }
  
  var initial = email.charAt(0).toUpperCase();

  return '<div data-cb="node" data-key="' + _ckey(b.prefix, 'user_greeting') + '" class="asw-user-greeting">' +
         '<div class="asw-user-avatar">' + initial + '</div>' +
         '<div>' + _esc(prefix) + ', <span class="asw-user-email">' + _esc(email) + '</span>!</div>' +
         '</div>';
};

_RENDERERS['script_run_button'] = function(b) {
  var label = b.label || 'Run Script';
  var functionName = b.function_name || 'myFunction';
  var argument = b.argument || '';
  var btnId = 'btn-' + Math.floor(Math.random() * 100000);

  return '<div style="margin:16px 0; display:flex; align-items:center; gap:12px;">' +
         '<button id="' + btnId + '" class="asw-btn asw-btn-primary"' +
         ' data-fn="' + _esc(functionName) + '" data-arg="' + _esc(argument) + '"' +
         ' onclick="runCustomScript(this.id,this.dataset.fn,this.dataset.arg)">' +
         '<span class="asw-spinner" style="display:none;"></span>' +
         '<span class="asw-btn-label">' + _esc(label) + '</span>' +
         '</button>' +
         '<span id="' + btnId + '-status" style="font-size:0.8rem; font-weight:500;"></span>' +
         '</div>';
};

// ── Category E: Degraded Renderers ───────────────────────────────────────────

_RENDERERS['youtube'] = function(b) {
  var raw = b.url || '';
  var vid = '';
  var m = raw.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
  if (m) vid = m[1];
  if (!vid) return '<div class="asw-degraded-card"><div class="asw-degraded-title">📹 YouTube</div><div class="asw-degraded-text">Invalid or missing YouTube URL.</div></div>';
  var src = 'https://www.youtube.com/embed/' + vid + '?rel=0&modestbranding=1&playsinline=1';
  var cap = b.caption ? '<p style="font-size:0.75rem;color:var(--muted);margin:6px 0 0;text-align:center">' + _esc(b.caption) + '</p>' : '';
  return '<div style="width:100%;margin:12px 0">' +
         '<div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:10px">' +
         '<iframe src="' + src + '" title="' + _esc(b.caption || 'YouTube video') + '" ' +
         'style="position:absolute;top:0;left:0;width:100%;height:100%;border:none" ' +
         'allow="autoplay; encrypted-media; picture-in-picture" ' +
         'allowfullscreen></iframe>' +
         '</div>' + cap +
         '</div>';
};

_RENDERERS['embed_codepen'] = _degradedLinkRenderer('CodePen sandbox embed');
_RENDERERS['embed_stackblitz'] = _degradedLinkRenderer('StackBlitz sandbox embed');
_RENDERERS['embed_gist'] = _degradedLinkRenderer('GitHub Gist widget');
_RENDERERS['embed_google_slides'] = _degradedLinkRenderer('Google Slides preview iframe');
_RENDERERS['figma_embed'] = _degradedLinkRenderer('Figma interactive canvas design preview');

// Schema declares this degraded (not incompatible) on google-apps-script-web: "external
// iframe -- depends on site's X-Frame-Options; test before use" -- unlike figma_embed
// (fully blocked), stackblitz.com's ?embed=1 URL is designed for framing, so an actual
// iframe (mirroring the web renderer) is the correct degraded behaviour here, not the
// link-only _degradedLinkRenderer fallback. Was entirely absent on this surface until
// 2026-09-27 (surface-parity debt: embed_stackblitz, web 1.0 / gas 0.0).
_RENDERERS['embed_stackblitz'] = function(b) {
  var projectId = b.project_id || b.id || '';
  var url = b.url || (projectId ? 'https://stackblitz.com/edit/' + projectId + '?embed=1' : '#');
  var title = b.title || 'StackBlitz';
  var height = b.height || '400px';
  return '<div style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);'
    + 'border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;margin:1.5rem 0;">'
    + '<div style="padding:7px 12px;background:#1a1a2e;border-bottom:1px solid #2a2a3e;'
    + 'font-size:0.78rem;color:#89dceb;font-family:monospace;">⚡ StackBlitz · ' + _esc(title) + '</div>'
    + '<iframe src="' + _esc(url) + '" title="' + _esc(title) + '" height="' + _esc(String(height)) + '" '
    + 'style="width:100%;border:none;display:block;" allowfullscreen loading="lazy"></iframe></div>';
};

function _degradedLinkRenderer(typeName) {
  return function(b) {
    var url = b.url || '#';
    return '<div class="asw-degraded-card">' +
           '<div class="asw-degraded-title">🔗 External Resource (' + typeName + ')</div>' +
           '<div class="asw-degraded-text">Interactive frames are restricted inside the Google Apps Script iframe sandbox.</div>' +
           '<a href="' + _esc(url) + '" class="asw-btn asw-btn-ghost" style="margin-top:6px;" target="_top">Open Link in New Tab →</a>' +
           '</div>';
  };
}

_RENDERERS['lottie_animation'] = function(b) {
  return b.fallback_image_url ? 
    _RENDERERS['image']({ url: b.fallback_image_url, caption: b.caption || 'Animation static preview' }) : 
    '<!-- lottie animation stripped: requires external client JS bundles -->';
};

_RENDERERS['parallax_card'] = function(b) {
  var title = (typeof b.title === 'string' && b.title) ? b.title : '';
  var rawBody = (typeof b.body === 'string' && b.body) ? b.body :
                ((typeof b.text === 'string' && b.text) ? b.text :
                ((typeof b.description === 'string' && b.description) ? b.description :
                ((typeof b.subtitle === 'string' && b.subtitle) ? b.subtitle : '')));
  var badge = (typeof b.badge === 'string' && b.badge) ? b.badge : '';
  var accent = _safe_css(b.accent, '#4f46e5');
  var bg = _safe_css(b.background, '#0f172a');

  var bgCss = bg;
  if (typeof b.image === 'string' && /^[A-Za-z0-9:\/._~%?&=#+,@!$*-]+$/.test(b.image) && /^(https:\/\/|\/)/.test(b.image)) {
    bgCss = 'linear-gradient(rgba(0,0,0,0.4),rgba(0,0,0,0.4)),url(' + b.image + ') center/cover,' + bg;
  }

  var minHeight = '';
  if (typeof b.height === 'string' && /^[0-9]{2,3}(\.[0-9]+)?(px|rem|em|vh)$/.test(b.height)) {
    minHeight = 'min-height:' + b.height + ';';
  }

  var depth = 15;
  if (typeof b.depth === 'number' && !isNaN(b.depth) && isFinite(b.depth)) {
    depth = Math.round(b.depth);
  } else if (typeof b.depth === 'string' && /^[0-9]+$/.test(b.depth.trim())) {
    depth = parseInt(b.depth.trim(), 10);
  }
  if (depth < 0) depth = 0;
  if (depth > 45) depth = 45;

  var badgeHtml = badge ? '<span style="display:inline-block;padding:2px 10px;border-radius:999px;background:' + accent + ';color:#fff;font-size:0.7rem;font-weight:700;margin-bottom:10px;">' + _esc(badge) + '</span>' : '';
  var titleHtml = title ? '<h3 style="margin:0 0 8px;font-size:1.4rem;">' + _esc(title) + '</h3>' : '';
  var bodyHtml = rawBody ? '<p style="margin:0;font-size:0.9rem;opacity:0.9;">' + _md_inline(rawBody) + '</p>' : '';

  return '<div data-cb="node" data-key="' + _ckey(b.title, 'parallax_card') + '" data-depth="' + depth + '" ' +
    'onpointermove="var r=this.getBoundingClientRect(),d=' + depth + ',x=(event.clientX-r.left)/r.width-0.5,y=(event.clientY-r.top)/r.height-0.5;this.style.transform=\'perspective(800px) rotateX(\'+(-y*d).toFixed(1)+\'deg) rotateY(\'+(x*d).toFixed(1)+\'deg)\'" ' +
    'onpointerleave="this.style.transform=\'\'" ' +
    'style="position:relative;overflow:hidden;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:28px;margin:1.5rem 0;color:#fff;background:' + bgCss + ';' + minHeight + 'transition:transform 0.15s ease-out;will-change:transform;">' +
    badgeHtml + titleHtml + bodyHtml + '</div>';
};

_RENDERERS['embed_tweet'] = function(b) {
  return '<blockquote class="asw-twitter-degraded" style="border-left-color:#0b79bd;">' +
         '<div style="font-size:0.75rem;font-weight:700;color:#0b79bd;margin-bottom:6px;">𝕏 Tweet (Static View)</div>' +
         '<p>' + _esc(b.text || 'Tweet contents') + '</p>' +
         (b.author ? '<cite style="display:block;margin-top:4px;font-size:0.8rem;text-align:right;">— ' + _esc(b.author) + '</cite>' : '') +
         '</blockquote>';
};

_RENDERERS['social_feed_embed'] = function(b) {
  return '<div class="asw-degraded-card">' +
         '<div class="asw-degraded-title">💬 Social Media Feed</div>' +
         '<div class="asw-degraded-text">Live media feeds are disabled. Click below to view directly.</div>' +
         '<a href="' + _safeUrl(b.url || '#' || '#') + '" class="asw-btn asw-btn-ghost" style="margin-top:6px;" target="_top">Open Social Feed →</a>' +
         '</div>';
};

_RENDERERS['image_pair'] = function(b) {
  function cell(side) {
    side = side || {};
    var cap = side.caption || '';
    var caption = cap ? '<p style="font-size:0.78rem;opacity:0.6;margin-top:6px;">' + _esc(cap) + '</p>' : '';
    var src = side.url || '';
    return '<td style="width:50%;padding:0 8px;vertical-align:top;text-align:center;">'
         + '<img src="' + src + '" alt="' + _esc(side.alt || '') + '" '
         + 'style="width:100%;height:auto;border-radius:8px;display:block;"/>'
         + caption + '</td>';
  }
  var left = b.left;
  var right = b.right;
  if (!left && !right) {
    var images = b.images || [];
    if (!images.length) {
      var url1 = b.url || b.url_1 || '';
      var url2 = b.url_2 || '';
      if (url1) {
        images = url2
          ? [{ url: url1, caption: b.caption_1 || '', alt: b.alt_1 || '' }, { url: url2, caption: b.caption_2 || '', alt: b.alt_2 || '' }]
          : [{ url: url1, caption: b.caption_1 || '', alt: b.alt_1 || '' }];
      }
    }
    left = images[0] || {};
    right = images[1] || {};
  } else {
    left = left || {};
    right = right || {};
  }
  return '<table style="width:100%;border-collapse:collapse;margin:1.2rem 0;">'
       + '<tr>' + cell(left) + cell(right) + '</tr>'
       + '</table>';
};

_RENDERERS['diagram'] = function(b) {
  var url = b.url || b.src || '';
  var alt = _esc(b.alt || b.title || 'Diagram');
  var caption = _esc(b.caption || '');
  var capHtml = caption ? '<p style="font-size:0.75rem;color:var(--muted);text-align:center;margin-top:4px">' + caption + '</p>' : '';
  if (!url) return '<!-- diagram: no url -->';
  return '<figure data-cb="node" data-key="' + _ckey(b.url, 'diagram') + '" style="margin:16px 0"><img src="' + _esc(url) + '" alt="' + alt + '" style="max-width:100%;border-radius:6px">' + capHtml + '</figure>';
};

_RENDERERS['video_pair'] = function(b) {
  // Schema format: { left: {url, label, detail}, right: {url, label, detail} }
  // Legacy format: { videos: [{url, label}] }
  var sides = b.left && b.right
    ? [b.left, b.right]
    : (b.videos || []).slice(0, 2);

  var nums = ['①', '②'];

  function _row(v, i) {
    var raw = v.url || '';
    var m = raw.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
    var vid = m ? m[1] : '';
    var label = _esc(v.label || v.title || '');
    var detail = v.detail ? '<p style="margin:8px 0 0;font-size:0.82rem;color:var(--muted);line-height:1.6">' + _markdownToHtml(v.detail) + '</p>' : '';
    var videoInner = vid
      ? '<iframe title="Video" src="https://www.youtube.com/embed/' + vid + '?rel=0&modestbranding=1&playsinline=1" ' +
        'style="position:absolute;top:0;left:0;width:100%;height:100%;border:none" ' +
        'allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>'
      : '<div style="position:absolute;top:0;left:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:var(--surface2,#1a1a2e);color:var(--muted);font-size:0.8rem;border-radius:10px">Video placeholder</div>';

    return '<div style="display:flex;gap:20px;align-items:center;margin:16px 0;padding:16px;background:var(--surface2,#1a1a2e);border-radius:12px">' +
      '<div style="flex:0 0 58%;min-width:0">' +
        '<div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:8px">' +
          videoInner +
        '</div>' +
      '</div>' +
      '<div style="flex:1;min-width:0">' +
        '<p style="margin:0;font-size:1.5rem;font-weight:800;color:var(--accent,#4f46e5)">' + nums[i] + '</p>' +
        '<p style="margin:4px 0 0;font-size:1rem;font-weight:700;color:var(--text)">' + label + '</p>' +
        detail +
      '</div>' +
    '</div>';
  }

  return '<div style="margin:8px 0">' + sides.map(_row).join('') + '</div>';
};

_RENDERERS['live_demo_embed'] = function(b) {
  var title = _esc(b.title || 'Live Demo');
  var note = _esc(b.note || 'Sandbox iframes have limited support inside Apps Script Web Apps.');
  return '<div class="asw-degraded-card">' +
         '<div class="asw-degraded-title">🧪 ' + title + '</div>' +
         '<div class="asw-degraded-text">' + note + '</div>' +
         '<a href="' + _safeUrl(b.url || '#' || '#') + '" class="asw-btn asw-btn-ghost" style="margin-top:6px;" target="_top">Open Demo →</a>' +
         '</div>';
};

// ── Markdown Parser Stub ──────────────────────────────────────────────────────
// Custom simple parser to map bold (**), italic (*), and link syntax to HTML tags.
function _markdownToHtml(md) {
  if (!md) return '';
  var res = _esc(md);
  
  // Bold **word**
  res = res.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  
  // Italic *word*
  res = res.replace(/\*(.*?)\*/g, '<em>$1</em>');
  
  // Inline link: [text](url) - allowlist safe schemes only (blocks javascript:, data:, vbscript:)
  res = res.replace(/\[(.*?)\]\((.*?)\)/g, function(_, text, url) {
    var safe = /^(https?:\/\/|mailto:|#|\/)/.test(url) ? url : '#';
    return '<a href="' + safe + '" target="_top">' + text + '</a>';
  });
  
  return res;
}

// ── Server-Side Handlers Stubs (Can be overridden by custom GAS apps) ─────────
function saveQuizAnswer(atomId, selectedIdx) {
  var user = Session.getActiveUser().getEmail() || 'anonymous';
  var prop = PropertiesService.getUserProperties();
  prop.setProperty('quiz_' + atomId + '_' + user, String(selectedIdx));
  return { success: true, user: user, atomId: atomId, selectedIdx: selectedIdx };
}

function checkFillInBlank(atomId, userAnswers) {
  // Stubs for validating on server. Standard checks can also be client-driven.
  // We return validation array for answers
  return { success: true, correct: userAnswers.map(function(ans) { return !!ans; }) };
}

function saveMatchResult(atomId, score) {
  var user = Session.getActiveUser().getEmail() || 'anonymous';
  return { success: true, user: user, atomId: atomId, score: score };
}

function unlockAchievement(badgeId) {
  return { success: true, badgeId: badgeId };
}

function getXP(userId) {
  return { success: true, xp: 120 };
}

function getScoreData(sessionId) {
  return { success: true, score: 80 };
}

function submitFeedback(data) {
  return { success: true };
}

function submitPollVote(pollId, option) {
  var props = PropertiesService.getScriptProperties();
  var key   = 'poll_' + pollId;
  var tally = {};
  try { tally = JSON.parse(props.getProperty(key) || '{}'); } catch(e) {}
  tally[option] = (tally[option] || 0) + 1;
  props.setProperty(key, _jsJson(tally));
  return tally;
}

function getPollTally(pollId) {
  var props = PropertiesService.getScriptProperties();
  try { return JSON.parse(props.getProperty('poll_' + pollId) || '{}'); } catch(e) { return {}; }
}


// === Batch 1: Core Content Atoms ===

_RENDERERS['intro'] = function(b) {
  var parts = [];
  var cbAttrs = ' data-cb="node" data-key="' + _ckey(b.series_label, 'intro') + '"';
  if (b.series_label && b.series_url) {
    parts.push('<p' + cbAttrs + '><em>In <a href="' + _safeUrl(b.series_url) + '">' + _esc(b.series_label) + '</a>, ' +
               _markdownToHtml(b.continuation || 'I covered the background. This article picks up from there.') + '</em></p>');
  }
  if (b.note) parts.push('<p' + (!parts.length ? cbAttrs : '') + '><em>' + _markdownToHtml(b.note) + '</em></p>');
  return parts.join('\n');
};

_RENDERERS['quote'] = function(b) {
  var cite = b.attribution ? '<footer style="font-size:0.8rem;margin-top:6px;">— ' + _esc(b.attribution) + '</footer>' : '';
  return '<blockquote data-cb="node" data-key="' + _ckey(b.attribution, 'quote') + '"><p>' + _markdownToHtml(b.text || '') + '</p>' + cite + '</blockquote>';
};

_RENDERERS['closing'] = function(b) {
  var text = b.text ? '<p>' + _markdownToHtml(b.text) + '</p>' : '';
  var tags = b.tags || [];
  var tagsHtml = tags.length ? '<p style="color:var(--muted,#5f6368);font-size:0.82rem;margin-top:8px;">' +
    tags.map(function(t){ return '#' + _esc(t); }).join(' ') + '</p>' : '';
  return '<div data-cb="node" data-key="' + _ckey(undefined, 'closing') + '" style="margin:1.5rem 0;">' + text + tagsHtml + '</div>';
};

_RENDERERS['pipeline'] = function(b) {
  var steps = b.steps || [];
  var flow = steps.map(function(s){ return '<code data-cb="node" data-key="' + _esc(s) + '">' + _esc(s) + '</code>'; }).join(' ──► ');
  return '<p style="font-family:monospace;background:#f4f4f4;padding:12px 16px;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);overflow-x:auto;">' + flow + '</p>';
};

_RENDERERS['repo_links'] = function(b) {
  var links = (Array.isArray(b.links) ? b.links : []).filter(function(l) { return l && typeof l === 'object'; });
  if (links.length === 0 && b.url) {
    links = [{url: b.url, label: b.label || 'Repository', icon: '🐙'}];
  }
  var items = '';
  for (var i = 0; i < links.length; i++) {
    var link = links[i];
    var url = link.url || '#';
    var label = link.label || link.text || String(url).replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '').replace(/\/$/, '');
    var icon = link.icon !== undefined ? link.icon : '🐙';
    items += '<a href="' + _esc(url) + '" target="_blank" rel="noopener" ' +
      'style="display:inline-flex;align-items:center;gap:6px;padding:6px 14px;' +
      'border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);text-decoration:none;color:#374151;' +
      'font-size:0.84rem;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);margin:4px;">' + _esc(icon) + ' ' + _esc(label) + '</a>';
  }
  return '<div style="margin:1rem 0;">' + items + '</div>';
};

_RENDERERS['before_after'] = function(b) {
  var beforeLabel = _esc(b.before_label || 'Before');
  var afterLabel = _esc(b.after_label || 'After');
  var lang = b.language || '';
  var beforeCode = (b.before || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  var afterCode = (b.after || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  var caption = b.caption ? '<p style="font-size:0.82rem;opacity:0.6;margin-top:8px;text-align:center;">' + _esc(b.caption) + '</p>' : '';
  function panel(label, code, color, bg) {
    return '<div data-cb="item" data-key="' + label + '" style="flex:1;min-width:0;">' +
      '<div data-cb="label" data-key="' + label + '" style="background:' + color + ';color:#fff;font-size:0.72rem;font-weight:700;padding:4px 12px;border-radius:6px 6px 0 0;letter-spacing:0.08em;">' + label + '</div>' +
      '<pre tabindex="0" style="margin:0;padding:14px;background:' + bg + ';color:#e8eaed;overflow-x:auto;font-size:0.82rem;border-radius:0 0 6px 6px;"><code class="language-' + _esc(lang) + '">' + code + '</code></pre></div>';
  }
  return '<div style="margin:1.5rem 0;">' +
    '<div style="display:flex;gap:12px;align-items:flex-start;">' +
    panel(beforeLabel, beforeCode, '#dc2626', '#1e1e1e') +
    panel(afterLabel, afterCode, '#12863d', '#1e1e1e') +
    '</div>' + caption + '</div>';
};

_RENDERERS['api_reference'] = function(b) {
  var name        = b.name || '';
  var kind        = b.kind || 'function';
  var description = b.description !== undefined ? b.description : (b.body !== undefined ? b.body : '');
  var params      = b.parameters || b.params || [];
  var returns     = b.returns !== undefined ? b.returns : '';
  var example     = b.example !== undefined ? b.example : null;
  var http_method = b.method || '';
  var deprecated  = !!b.deprecated;

  var kind_colors = {
    'function': ['#e8f0fe', '#1558b4'],
    'endpoint': ['#e6f4ea', '#137333'],
    'class':    ['#fef7e0', '#e37400'],
    'method':   ['#f3e8fd', '#8430ce']
  };
  var pair = kind_colors[kind] || kind_colors['function'];
  var bg = pair[0];
  var color = pair[1];

  var method_badge = http_method ? '<span style="background:#137333;color:#fff;padding:2px 8px;border-radius:4px;font-size:0.75rem;font-weight:700;margin-right:8px;">' + _esc(http_method) + '</span>' : '';
  var deprecated_html = deprecated ? '<span style="background:#c5221f;color:#fff;padding:2px 8px;border-radius:4px;font-size:0.75rem;margin-left:8px;">DEPRECATED</span>' : '';

  var param_rows = '';
  if (params && params.length) {
    var rows = '';
    for (var i = 0; i < params.length; i++) {
      var p = params[i];
      var rbg = (i % 2 === 1) ? 'background:#f8f9fa;' : '';
      var req = p.required ? '✓' : '';
      var default_val = p['default'];
      var default_html = (default_val !== undefined && default_val !== null)
        ? '<br/><code style="color:#34a853;font-size:0.9em;">default: ' + _esc(default_val) + '</code>'
        : '';
      var pDesc = p.description !== undefined ? p.description : (p.desc !== undefined ? p.desc : '');
      rows += '<tr style="' + rbg + '">'
        + '<td style="padding:8px 12px;font-family:monospace;font-size:0.82em;color:#1a73e8;white-space:nowrap;">' + _esc(p.name || '') + '</td>'
        + '<td style="padding:8px 12px;font-family:monospace;font-size:0.82em;color:#e37400;">' + _esc(p.type || '') + '</td>'
        + '<td style="padding:8px 12px;font-size:0.82em;color:#c5221f;text-align:center;">' + req + '</td>'
        + '<td style="padding:8px 12px;font-size:0.82em;color:#5f6368;">' + (typeof _md_inline === 'function' ? _md_inline(pDesc) : _esc(pDesc)) + default_html + '</td>'
        + '</tr>';
    }
    param_rows = '<div style="margin-top:12px;">'
      + '<p style="font-size:0.8rem;font-weight:600;color:#5f6368;margin-bottom:6px;text-transform:uppercase;letter-spacing:0.05em;">Parameters</p>'
      + '<div style="overflow-x:auto;border-radius:6px;border:1px solid #e0e0e0;">'
      + '<table style="border-collapse:collapse;width:100%;font-size:0.9em;">'
      + '<thead><tr style="background:#f1f3f4;">'
      + '<th style="padding:8px 12px;text-align:left;font-size:0.78rem;color:#5f6368;">Name</th>'
      + '<th style="padding:8px 12px;text-align:left;font-size:0.78rem;color:#5f6368;">Type</th>'
      + '<th style="padding:8px 12px;text-align:center;font-size:0.78rem;color:#5f6368;">Req</th>'
      + '<th style="padding:8px 12px;text-align:left;font-size:0.78rem;color:#5f6368;">Description</th>'
      + '</tr></thead>'
      + '<tbody>' + rows + '</tbody>'
      + '</table></div></div>';
  }

  var returns_html = '';
  if (returns) {
    var returns_str = typeof returns === 'string' ? returns : (returns.type || '');
    if (typeof returns === 'object' && returns.description) {
      returns_str += (returns_str ? ' — ' : '') + returns.description;
    }
    returns_html = '<div style="margin-top:12px;">'
      + '<p style="font-size:0.8rem;font-weight:600;color:#5f6368;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.05em;">Returns</p>'
      + '<p style="font-size:0.88em;color:#3c4043;">' + (typeof _md_inline === 'function' ? _md_inline(returns_str) : _esc(returns_str)) + '</p>'
      + '</div>';
  }

  var example_html = '';
  if (example) {
    if (typeof example === 'object') {
      var ex_code = (example.code || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      var ex_lang = example.language || '';
      var ex_label = example.label || 'Example';
      example_html = '<div style="margin-top:12px;">'
        + '<p style="font-size:0.8rem;font-weight:600;color:#5f6368;margin-bottom:6px;text-transform:uppercase;letter-spacing:0.05em;">' + _esc(ex_label) + '</p>'
        + '<pre style="margin:0;padding:14px;background:#f8f9fa;border-radius:6px;overflow-x:auto;font-size:0.84rem;line-height:1.6;">'
        + '<code class="language-' + _esc(ex_lang) + '">' + ex_code + '</code>'
        + '</pre></div>';
    } else if (typeof example === 'string') {
      var ex_code_str = example.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      example_html = '<div style="margin-top:12px;">'
        + '<p style="font-size:0.8rem;font-weight:600;color:#5f6368;margin-bottom:6px;text-transform:uppercase;letter-spacing:0.05em;">Example</p>'
        + '<pre style="margin:0;padding:14px;background:#f8f9fa;border-radius:6px;overflow-x:auto;font-size:0.84rem;line-height:1.6;">'
        + '<code>' + ex_code_str + '</code>'
        + '</pre></div>';
    }
  }

  var k = b.name ? _esc(String(b.name)) : 'api_reference';
  var desc_html = typeof _md_inline === 'function' ? _md_inline(description) : _esc(description);
  var sig = b.signature || '';
  var sig_html = sig ? (' <code style="font-size:0.9em;opacity:0.8;">' + _esc(sig) + '</code>') : '';

  return '<div data-cb="node" data-key="' + k + '" style="border:1px solid #e0e0e0;border-radius:10px;overflow:hidden;margin:1.5rem 0;">'
    + '<div style="background:' + bg + ';padding:14px 18px;border-bottom:1px solid #e0e0e0;">'
    + method_badge
    + '<code style="font-size:1rem;font-weight:700;color:' + color + ';">' + _esc(name) + '</code>'
    + sig_html
    + deprecated_html
    + '<span style="font-size:0.78rem;color:#5f6368;margin-left:10px;text-transform:uppercase;letter-spacing:0.05em;">' + _esc(kind) + '</span>'
    + '</div>'
    + '<div style="padding:14px 18px;">'
    + '<p style="color:#3c4043;margin-bottom:8px;">' + desc_html + '</p>'
    + param_rows
    + returns_html
    + example_html
    + '</div></div>';
};

_RENDERERS['steps'] = function(b) {
  var items = (Array.isArray(b.items) ? b.items : (Array.isArray(b.steps) ? b.steps : [])).filter(function(s) { return s !== null && s !== undefined; });
  var stepsHtml = [];

  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var labelText = typeof item === 'object' && item ? (item.label || '') : '';
    var textVal = typeof item === 'string' ? item : (typeof item === 'object' ? (item.text || item.description || '') : String(item));
    var detailVal = typeof item === 'object' && item && item.detail !== undefined ? item.detail : '';

    var label = labelText ? ('<strong>' + _markdownToHtml(labelText) + '</strong><br/>') : '';
    var text = _markdownToHtml(textVal);
    var detailHtml = detailVal ? ('<div style="font-size:0.85rem;color:#5f6368;margin-top:4px;">' + _markdownToHtml(detailVal) + '</div>') : '';

    stepsHtml.push(
      '<li style="display:flex;gap:16px;margin-bottom:20px;align-items:flex-start;">' +
      '<span style="flex:0 0 28px;height:28px;background:#1a73e8;color:white;border-radius:50%;' +
      'display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.85rem;">' + (i + 1) + '</span>' +
      '<div style="padding-top:3px;">' + label + text + detailHtml + '</div>' +
      '</li>'
    );
  }

  return '<ol style="list-style:none;padding:0;margin:1.5rem 0;">' +
    stepsHtml.join('') +
    '</ol>';
};

_RENDERERS['key_value'] = function(b) {
  var items = b.items || b.pairs || [];   // schema and the curated example use `pairs`
  var title = b.title || '';
  var title_html = title ? '<p style="font-weight:600;margin-bottom:8px;">' + _esc(title) + '</p>' : '';
  var rows = '';
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var required_html = item.required ? '<strong>Required</strong> — ' : '';
    var default_val = item['default'];
    var default_html = (default_val !== undefined && default_val !== null) ? '<br/><code style="color:#34a853;">default: ' + _esc(default_val) + '</code>' : '';
    var k_key = _esc(item.key || item.name || '');
    var desc_val = item.description !== undefined ? item.description : (item.value !== undefined ? item.value : '');
    var key_val = item.key !== undefined ? item.key : (item.name !== undefined ? item.name : '');
    rows += '<tr data-cb="item" data-key="' + k_key + '">' +
            '<td data-cb="label" data-key="' + k_key + '" style="padding:8px 12px;font-family:monospace;font-size:0.85em;color:#1a73e8;white-space:nowrap;border-bottom:1px solid #f0f0f0;vertical-align:top;font-weight:600;">' + _esc(key_val) + '</td>' +
            '<td style="padding:8px 12px;color:#5f6368;font-size:0.85em;border-bottom:1px solid #f0f0f0;">' +
            required_html + _markdownToHtml(desc_val) + default_html +
            '</td></tr>';
  }
  return title_html +
         '<div style="overflow-x:auto;margin:1.2rem 0;">' +
         '<table style="border-collapse:collapse;width:100%;background:#fafafa;border-radius:8px;overflow:hidden;">' +
         '<tbody>' + rows + '</tbody>' +
         '</table></div>';
};

_RENDERERS['timeline'] = function(b) {
  var rawEvents = Array.isArray(b.events) ? b.events : [];
  var events = rawEvents.slice(0, 100);
  var accent = _safe_css(_firstText(b.accent), '#176ee1');
  var titleText = _firstText(b.title);
  var titleHtml = titleText ? '<p style="font-weight:700;font-size:1.05rem;margin-bottom:20px;">' + _esc(titleText) + '</p>' : '';

  var total = events.length;
  var items = [];
  for (var i = 0; i < total; i++) {
    var ev = events[i];
    var date = '', label = '', text = '', tag = '';
    if (ev !== null && typeof ev === 'object' && !Array.isArray(ev)) {
      date = _firstText(ev.date, ev.time);
      label = _firstText(ev.label, ev.title, ev.name);
      text = _firstText(ev.text, ev.description, ev.body);
      tag = _firstText(ev.tag);
    } else if (typeof ev === 'string' || typeof ev === 'number') {
      label = _textLoose(ev);
    } else {
      continue;
    }

    var isLast = (i === total - 1);
    var tagHtml = tag ? '<span style="background:color-mix(in srgb, ' + accent + ' 10%, transparent);color:' + accent + ';font-size:0.72rem;font-weight:700;padding:2px 8px;border-radius:10px;margin-left:8px;">' + _esc(tag) + '</span>' : '';
    var connector = isLast ? '' : '<div style="width:2px;background:#e0e0e0;flex:1;min-height:24px;margin-top:4px;"></div>';

    items.push(
      '<li style="display:flex;gap:0;position:relative;">' +
      '<div style="display:flex;flex-direction:column;align-items:center;width:40px;flex:0 0 40px;">' +
      '<div style="width:14px;height:14px;border-radius:50%;background:' + accent + ';border:3px solid #fff;box-shadow:0 0 0 2px ' + accent + ';flex:0 0 14px;margin-top:3px;z-index:1;"></div>' +
      connector + '</div>' +
      '<div style="padding-bottom:28px;padding-left:12px;flex:1;min-width:0;">' +
      '<div style="display:flex;align-items:baseline;flex-wrap:wrap;gap:6px;margin-bottom:4px;">' +
      '<span style="font-size:0.78rem;font-weight:600;color:' + accent + ';font-family:monospace;">' + _esc(date) + '</span>' + tagHtml + '</div>' +
      '<p style="font-weight:700;font-size:0.95rem;margin:0 0 4px;">' + _esc(label) + '</p>' +
      '<p style="color:var(--a2ui-muted,#666666);font-size:0.88rem;line-height:1.6;margin:0;">' + _md_inline(text) + '</p>' +
      '</div></li>'
    );
  }

  return '<div style="margin:1.5rem 0;padding:20px 20px 0;background:var(--a2ui-surface-muted,#fafafa);border-radius:var(--a2ui-radius,12px);border:1px solid var(--asw-border,#eaeaea);box-shadow:var(--a2ui-shadow,0 1px 2px rgba(0,0,0,.04),0 4px 12px rgba(0,0,0,.04));">' +
    titleHtml + '<ol style="list-style:none;margin:0;padding:0;">' + items.join('') + '</ol></div>';
};

_RENDERERS['annotated_code'] = function(b) {
  var lang = b.language || '';
  var codeLines = (b.code || '').split('\n');
  var annotations = b.annotations || [];
  var caption = b.caption || '';
  var lineMap = {};
  annotations.forEach(function(a, i){ lineMap[a.line] = i + 1; });
  var renderedLines = codeLines.map(function(line, i){
    var n = i + 1;
    var escaped = line.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    if (lineMap[n]) {
      var num = lineMap[n];
      var badge = '<span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:#f9ab00;color:#fff;font-size:0.7rem;font-weight:800;margin-left:8px;vertical-align:middle;">' + num + '</span>';
      return '<span style="display:block;">' + escaped + badge + '</span>';
    }
    return '<span style="display:block;">' + escaped + '</span>';
  }).join('');
  var captionHtml = caption ? '<p style="font-size:0.8rem;opacity:0.6;margin:6px 0 0;text-align:center;">' + _esc(caption) + '</p>' : '';
  var annotationItems = annotations.map(function(a, i){
    var k = String(a.line !== undefined ? a.line : (a.id || a.text || ''));
    return '<li data-cb="ref" data-key="' + _esc(k) + '" style="display:flex;gap:12px;margin-bottom:12px;align-items:flex-start;">' +
      '<span style="flex:0 0 22px;height:22px;border-radius:50%;background:#f9ab00;color:#fff;font-size:0.72rem;font-weight:800;display:flex;align-items:center;justify-content:center;">' + (i+1) + '</span>' +
      '<span style="font-size:0.88rem;color:#3c4043;line-height:1.6;padding-top:2px;">' + _markdownToHtml(a.text||'') + '</span></li>';
  }).join('');
  return '<div style="margin:1.5rem 0;">' +
    '<pre style="margin:0;padding:18px;background:#1e1e2e;border-radius:10px 10px 0 0;overflow-x:auto;font-size:0.84rem;line-height:1.7;color:#cdd6f4;">' +
    '<code class="language-' + _esc(lang) + '">' + renderedLines + '</code></pre>' +
    captionHtml +
    '<ol style="list-style:none;padding:16px 20px;margin:0;background:#fffbf0;border:1px solid #f9ab0033;border-top:none;border-radius:0 0 10px 10px;">' + annotationItems + '</ol></div>';
};

_RENDERERS['key_takeaways'] = function(b) {
  var raw = b.items || b.points || [];
  var lis = raw.map(function(p){
    var text = typeof p === 'object' ? (p.text || '') : p;
    return '<li data-cb="item" data-key="' + _esc(String(text)) + '" style="margin-bottom:6px;font-size:0.88rem;color:#1e3a5f;">' + _markdownToHtml(text) + '</li>';
  }).join('');
  return '<div style="border:1px solid #bfdbfe;border-left:4px solid #2563eb;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:16px 20px;background:#eff6ff;margin:1.2rem 0;">' +
    '<div style="font-weight:700;color:#1d4ed8;margin-bottom:10px;">🔑 Key takeaways</div>' +
    '<ul style="margin:0;padding-left:1.2em;">' + lis + '</ul></div>';
};

_RENDERERS['summary_box'] = function(b) {
  var text = b.text || '';
  var title = b.title !== undefined ? b.title : 'Summary';
  return '<div data-cb="node" data-key="' + _ckey(b.type, 'summary_box') + '" style="border:1px solid #ede9fe;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:14px 18px;margin:1.5rem 0;background:#faf5ff;">' +
    '<div style="font-weight:700;color:#6d28d9;margin-bottom:8px;">✨ ' + _esc(title) + '</div>' +
    '<p style="margin:0;color:#374151;font-size:0.88rem;line-height:1.6;">' + _md_inline(text) + '</p></div>';
};

_RENDERERS['learning_objectives'] = function(b) {
  var rawList = Array.isArray(b.objectives) ? b.objectives : (Array.isArray(b.items) ? b.items : []);
  var title = _textLoose(b.title) || 'Learning Objectives';

  var lis = '';
  var count = 0;
  for (var i = 0; i < rawList.length && count < 100; i++) {
    var it = rawList[i];
    if (it === null || it === undefined) continue;
    var txt = '';
    var rawKey = '';
    if (typeof it === 'string') {
      txt = it;
      rawKey = it;
    } else if (typeof it === 'object' && !Array.isArray(it)) {
      txt = _textLoose(it.text);
      var idStr = typeof it.id === 'string' && it.id ? it.id : '';
      rawKey = idStr || txt;
    } else {
      continue;
    }
    var k = _ckey(rawKey, 'objective');
    lis += '<li data-cb="item" data-key="' + k + '" style="padding:4px 0;font-size:0.88rem;color:#374151;">' +
      '<span style="color:#10b981;margin-right:6px;">✓</span>' + _md_inline(txt) + '</li>';
    count++;
  }

  return '<div style="border:1px solid #d1fae5;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:14px 18px;margin:1.5rem 0;background:#f0fdf4;">' +
    '<div style="font-weight:700;color:#065f46;margin-bottom:8px;">🎯 ' + _esc(title) + '</div>' +
    '<ul style="list-style:none;padding:0;margin:0;">' + lis + '</ul></div>';
};

_RENDERERS['changelog_entry'] = function(b) {
  var version = b.version || '';
  var date = b.date || '';
  var changes = b.changes || [];
  var type_map = {
    'added': ['#10b981', 'Added'],
    'changed': ['#3b82f6', 'Changed'],
    'fixed': ['#f59e0b', 'Fixed'],
    'removed': ['#ef4444', 'Removed']
  };

  var header = '<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">'
    + '<span style="font-weight:800;font-size:1.1rem;color:#111827;">' + _esc(version) + '</span>';
  if (date) {
    header += '<span style="font-size:0.82rem;color:var(--muted,#5f6368);">' + _esc(date) + '</span>';
  }
  header += '</div>';

  var order = [];
  var groups = {};
  for (var i = 0; i < changes.length; i++) {
    var c = changes[i];
    var isDict = c && typeof c === 'object';
    var t = (isDict && c.type) ? c.type : 'changed';
    var txt = '';
    if (isDict) {
      if (c.text !== undefined) {
        txt = c.text;
      } else {
        var pairs = [];
        var keys = Object.keys(c);
        for (var k = 0; k < keys.length; k++) {
          pairs.push("'" + keys[k] + "': " + "'" + c[keys[k]] + "'");
        }
        txt = "{" + pairs.join(", ") + "}";
      }
    } else {
      txt = String(c);
    }
    if (!groups[t]) {
      groups[t] = [];
      order.push(t);
    }
    groups[t].push(txt);
  }

  function dk(col) {
    if (col === '#6b7280') return '#626875';
    if (typeof _dk === 'function') return _dk(col);
    return col;
  }

  var body = '';
  for (var j = 0; j < order.length; j++) {
    var tname = order[j];
    var txts = groups[tname];
    var mapped = type_map[tname];
    var col = mapped ? mapped[0] : '#6b7280';
    var lbl = mapped ? mapped[1] : (tname.charAt(0).toUpperCase() + tname.slice(1));
    body += '<div style="margin-bottom:8px;"><span style="display:inline-block;padding:1px 8px;border-radius:4px;background:' + col + '22;color:' + dk(col) + ';font-size:0.72rem;font-weight:700;text-transform:uppercase;margin-bottom:4px;">' + _esc(lbl) + '</span>';
    body += '<ul style="margin:0;padding-left:18px;">';
    for (var m = 0; m < txts.length; m++) {
      var inlineText = typeof _md_inline === 'function' ? _md_inline(txts[m]) : _esc(txts[m]);
      body += '<li style="font-size:0.85rem;color:#374151;">' + inlineText + '</li>';
    }
    body += '</ul></div>';
  }

  var key = (typeof _ckey === 'function') ? _ckey(b.version, 'changelog_entry') : _esc(b.version || 'changelog_entry');
  return '<div data-cb="node" data-key="' + key + '" style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:16px 20px;margin:1.2rem 0;">'
    + header + body + '</div>';
};

_RENDERERS['release_notes'] = function(b) {
  var title = b.title || 'Release Notes';
  function section(label, items, color) {
    if (!items || !items.length) return '';
    var lis = items.map(function(i){ return '<li style="font-size:0.85rem;color:#374151;margin-bottom:3px;">' + _esc(i) + '</li>'; }).join('');
    return '<div style="margin-bottom:14px;"><div style="font-weight:700;font-size:0.78rem;text-transform:uppercase;letter-spacing:0.08em;color:' + color + ';margin-bottom:6px;">' + label + '</div><ul style="margin:0;padding-left:1.2em;">' + lis + '</ul></div>';
  }
  return '<div data-cb="node" data-key="' + _ckey(b.title, 'release_notes') + '" style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:18px 22px;margin:1.2rem 0;">' +
    '<div style="font-weight:700;font-size:1rem;color:#111827;margin-bottom:14px;">' + _esc(title) + '</div>' +
    section('Added', b.added, '#16a34a') +
    section('Fixed', b.fixed, '#2563eb') +
    section('Changed', b.changed, '#d97706') +
    '</div>';
};

_RENDERERS['further_reading'] = function(b) {
  var rawList = Array.isArray(b.links) ? b.links : (Array.isArray(b.items) ? b.items : []);
  var list = rawList.slice(0, 100);
  var headerTitle = (typeof b.title === 'string' && b.title) ? b.title : 'Further reading';

  var items = '';
  for (var i = 0; i < list.length; i++) {
    var l = list[i];
    if (l === null || l === undefined) continue;
    var title = '', url = '', annotation = '';
    if (typeof l === 'string') {
      title = l;
    } else if (typeof l === 'object' && !Array.isArray(l)) {
      title = (typeof l.title === 'string' && l.title) ? l.title :
              ((typeof l.text === 'string' && l.text) ? l.text :
              ((typeof l.label === 'string' && l.label) ? l.label :
              ((typeof l.name === 'string' && l.name) ? l.name : '')));
      url = typeof l.url === 'string' ? l.url : '';
      annotation = typeof l.annotation === 'string' ? l.annotation : '';
    } else {
      continue;
    }

    var safeUrl = _hrefIsSafe(url);
    var key = (safeUrl && safeUrl !== '#') ? safeUrl : (title || safeUrl || '#');
    var annotHtml = annotation ? '<div style="font-size:0.78rem;color:var(--muted,#5f6368);margin-top:2px;">' + _esc(annotation) + '</div>' : '';
    var inner = '<span aria-hidden="true" style="color:#2563eb;flex-shrink:0;margin-top:2px;">→</span>' +
      '<div><div style="font-size:0.88rem;font-weight:600;color:var(--accent,#1d4ed8);">' + _esc(title) + '</div>' + annotHtml + '</div>';

    if (safeUrl) {
      items += '<a data-cb="link" data-key="' + _esc(key) + '" href="' + _esc(safeUrl) + '" target="_blank" rel="noopener noreferrer" style="display:flex;align-items:flex-start;gap:10px;padding:10px 0;border-bottom:1px solid #f3f4f6;text-decoration:none;">' + inner + '</a>';
    } else {
      items += '<div data-cb="link" data-key="' + _esc(key) + '" style="display:flex;align-items:flex-start;gap:10px;padding:10px 0;border-bottom:1px solid #f3f4f6;text-decoration:none;">' + inner + '</div>';
    }
  }

  return '<div style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:16px 20px;margin:1.2rem 0;">' +
    '<div style="font-weight:700;color:var(--text,#374151);margin-bottom:4px;">📚 ' + _esc(headerTitle) + '</div>' + items + '</div>';
};

// Was fully hardcoded light-theme hex — invisible borders and clashing blue
// link text under any dark theme (including the new 'terminal' brand theme).
// Switched to the shared CSS custom properties so it follows whichever theme
// class the page shell applies, the same pattern the AtomPage.html nav bar uses.
_RENDERERS['resources_list'] = function(b) {
  var rawItems = Array.isArray(b.items) ? b.items : [];
  var items = rawItems.slice(0, 100);
  var headingTitle = _firstText(b.title) || 'Resources';

  var rows = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var title = '', url = '', size = '', typeVal = '', icon = '';
    if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
      title = _firstText(item.title, item.label, item.name);
      url = _firstText(item.url);
      size = _firstText(item.size);
      typeVal = _firstText(item.type);
      icon = _firstText(item.icon);
    } else if (typeof item === 'string' || typeof item === 'number') {
      title = _textLoose(item);
    } else {
      continue;
    }

    var safeUrl = _safe_href(url, ['https', 'mailto']);
    var sizeHtml = size ? '<span style="font-size:0.75rem;color:var(--muted,#6b7280);">' + _esc(size) + '</span>' : '';
    var typeHtml = typeVal ? '<span style="font-size:0.72rem;background:var(--surface2,#e8f0fe);padding:2px 6px;border-radius:4px;color:var(--muted,#1558b4);">' + _esc(typeVal.toUpperCase()) + '</span>' : '';
    var iconHtml = icon ? '<span aria-hidden="true">' + _esc(icon) + ' </span>' : '';

    var metaGroup = (sizeHtml || typeHtml) ? '<div style="display:flex;align-items:center;gap:8px;">' + sizeHtml + typeHtml + '</div>' : '';
    var content = '<span style="font-size:0.88rem;color:var(--accent,#7c3aed);font-weight:500;">' + iconHtml + _esc(title) + '</span>' + metaGroup;

    var innerStyle = 'display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border,#f3f4f6);text-decoration:none;';
    var inner = safeUrl
      ? '<a href="' + _esc(safeUrl) + '" target="_blank" rel="noopener" style="' + innerStyle + '">' + content + '</a>'
      : '<div style="' + innerStyle + '">' + content + '</div>';

    rows.push('<li>' + inner + '</li>');
  }

  return '<div style="border:1px solid var(--border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:16px 20px;margin:1.2rem 0;">' +
    '<div style="font-weight:700;color:var(--text,#374151);margin-bottom:4px;">📎 ' + _esc(headingTitle) + '</div>' +
    '<ul style="list-style:none;padding:0;margin:0;">' + rows.join('') + '</ul></div>';
};

_RENDERERS['sidebar_note'] = function(b) {
  return '<div data-cb="node" data-key="' + _ckey(b.title, 'sidebar_note') + '" style="border-left:3px solid #7c3aed;border-radius:0 8px 8px 0;padding:12px 16px;background:#faf5ff;margin:1.2rem 0;">' +
    '<div style="font-weight:700;font-size:0.8rem;color:#7c3aed;margin-bottom:4px;">' + _esc(b.title||'Note') + '</div>' +
    '<p style="margin:0;font-size:0.85rem;color:#4b5563;">' + _markdownToHtml(b.content||'') + '</p></div>';
};

_RENDERERS['difficulty_badge'] = function(b) {
  var rawLevel = typeof b.level === 'string' ? b.level.trim().toLowerCase() : '';
  var level = rawLevel || 'intermediate';

  var cols = {
    beginner: ['#10b981', '#d1fae5'],
    intermediate: ['#3b82f6', '#dbeafe'],
    advanced: ['#f59e0b', '#fef3c7'],
    expert: ['#ef4444', '#fee2e2']
  };
  var c = Object.prototype.hasOwnProperty.call(cols, level) ? cols[level] : cols['intermediate'];
  var fg = c[0];
  var bg = c[1];

  var dotsMap = {beginner: 1, intermediate: 2, advanced: 3, expert: 4};
  var nd = Object.prototype.hasOwnProperty.call(dotsMap, level) ? dotsMap[level] : 2;

  var label = '';
  if (typeof b.label === 'string' && b.label.trim()) {
    label = b.label;
  } else if (level === 'beginner') {
    label = 'Beginner';
  } else if (level === 'intermediate') {
    label = 'Intermediate';
  } else if (level === 'advanced') {
    label = 'Advanced';
  } else if (level === 'expert') {
    label = 'Expert';
  } else {
    label = Array.from(level).slice(0, 24).join('');
  }

  var dotSpans = '';
  for (var i = 0; i < nd; i++) {
    dotSpans += '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + fg + ';"></span>';
  }

  return '<span data-cb="node" data-key="' + _ckey(b.level, 'difficulty_badge') + '" ' +
    'style="display:inline-flex;align-items:center;gap:6px;background:' + bg + ';color:' + fg + ';' +
    'border:1.5px solid ' + fg + '44;border-radius:100px;padding:4px 12px;font-size:0.78rem;font-weight:700;">' +
    '<span aria-hidden="true" style="display:inline-flex;gap:3px;">' + dotSpans + '</span>' +
    _esc(label) + '</span>';
};

_RENDERERS['caution_block'] = function(b) {
  var text = b.message !== undefined ? b.message : (b.text !== undefined ? b.text : '');
  var label = b.label !== undefined ? b.label : 'Caution';
  return '<div data-cb="node" data-key="' + _ckey(undefined, 'caution_block') + '" style="border-left:4px solid #f59e0b;background:#fffbeb;padding:12px 16px;border-radius:0 8px 8px 0;margin:1rem 0;">' +
    '<div style="font-weight:700;color:#92400e;margin-bottom:4px;">⚠️ ' + _esc(label) + '</div>' +
    '<div style="font-size:0.88rem;color:#78350f;">' + _md_inline(text) + '</div></div>';
};

_RENDERERS['checklist_interactive'] = function(b) {
  var items = b.items || [];
  var lis = items.map(function(item){
    var text = typeof item === 'string' ? item : (item.text || item.label || '');
    var k = _esc((typeof item === 'object' && item ? item.id : '') || text);
    return '<li data-cb="item" data-key="' + k + '" style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #f1f1f1;border-bottom:1px solid var(--a2ui-border-soft,#f1f1f1);">' +
      '<input type="checkbox" aria-label="' + _esc(text) + '" style="width:16px;height:16px;accent-color:#7c3aed;cursor:pointer;">' +
      '<span data-cb="label" data-key="' + k + '" style="font-size:0.88rem;color:var(--text,#374151);">' + _esc(text) + '</span></li>';
  }).join('');
  return '<ul style="list-style:none;padding:12px 18px;margin:1.2rem 0;border:1px solid #e5e7eb;border-radius:10px;">' + lis + '</ul>';
};

_RENDERERS['glossary_inline'] = function(b) {
  var defn = (b.definition || '').replace(/"/g,'&quot;');
  return '<span data-cb="node" data-key="' + _ckey(b.term, 'glossary_inline') + '" style="position:relative;display:inline-block;">' +
    '<span style="border-bottom:2px dotted #7c3aed;cursor:help;color:#7c3aed;font-weight:600;" title="' + defn + '">' + _esc(b.term||'') + '</span></span>';
};

_RENDERERS['time_estimate'] = function(b) {
  var estimate = b.estimate || b.time || '';
  var label = b.label !== undefined ? b.label : 'Reading time';
  if (!estimate && b.minutes !== undefined && b.minutes !== null && b.minutes !== '') {
    // schema field: `minutes` (integer) -> "6 min read"
    estimate = b.minutes;
    label = b.label !== undefined ? b.label : 'min read';
  }
  var icon = b.icon !== undefined ? b.icon : '⏱';
  return '<div data-cb="node" data-key="' + _ckey(b.minutes, 'time_estimate') + '" style="display:inline-flex;align-items:center;gap:6px;font-size:0.82rem;' +
    'color:var(--muted,#5f6368);padding:4px 12px;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:100px;">' +
    _esc(icon) + ' <span style="font-weight:600;color:#374151;">' + _esc(String(estimate)) + '</span> ' + _esc(label) + '</div>';
};

_RENDERERS['progress_checkpoint'] = function(b) {
  var current = b.current_step || 1;
  var total = b.total_steps || 1;
  var pct = Math.round(current / total * 100);
  var steps = '';
  for (var i = 1; i <= total; i++) {
    steps += '<div style="width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:0.75rem;font-weight:700;background:' + (i < current ? '#7c3aed' : '#e5e7eb') + ';color:' + (i < current ? '#fff' : '#9ca3af') + ';">' + i + '</div>';
  }
  return '<div data-cb="node" data-key="' + _ckey(b.current_step, 'progress_checkpoint') + '" style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:14px 18px;margin:1.2rem 0;">' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">' + steps + '</div>' +
    '<div style="background:#f3f4f6;border-radius:100px;height:6px;overflow:hidden;">' +
    '<div style="height:100%;background:#7c3aed;width:' + pct + '%;border-radius:100px;"></div></div>' +
    '<div style="font-size:0.78rem;color:var(--muted,#5f6368);margin-top:6px;">Step ' + current + ' of ' + total + '</div></div>';
};

_RENDERERS['social_share_bar'] = function(b) {
  var platforms = b.platforms || ['twitter','linkedin'];
  var url = b.url || '';
  var cfg = {
    twitter: ['#0b79bd','X / Twitter','https://twitter.com/intent/tweet?url=' + encodeURIComponent(url)],
    linkedin: ['#0a66c2','LinkedIn','https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url)],
    facebook: ['#0d6fed','Facebook','https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url)],
    reddit: ['#ff4500','Reddit','https://reddit.com/submit?url=' + encodeURIComponent(url)]
  };
  var btns = platforms.filter(function(p){ return cfg[p]; }).map(function(p){
    var c = cfg[p];
    return '<a href="' + _esc(c[2]) + '" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);background:' + c[0] + ';color:#fff;font-size:0.8rem;font-weight:600;text-decoration:none;">' + c[1] + '</a>';
  }).join('');
  return '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:1.2rem 0;">' + btns + '</div>';
};

_RENDERERS['newsletter_cta'] = function(b) {
  var headline = b.headline || 'Stay in the loop';
  var buttonLabel = b.button_label || 'Subscribe';
  return '<div style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:24px 28px;background:linear-gradient(135deg,#f9fafb,#f3f4f6);margin:1.5rem 0;text-align:center;">' +
    '<div style="font-size:1.1rem;font-weight:700;color:#111827;margin-bottom:8px;">' + _esc(headline) + '</div>' +
    '<div style="display:flex;gap:8px;max-width:400px;margin:12px auto 0;">' +
    '<input type="email" placeholder="you@example.com" style="flex:1;padding:8px 14px;border:1px solid #d1d5db;border-radius:6px;font-size:0.88rem;">' +
    '<button style="padding:8px 18px;background:#7c3aed;color:#fff;border:none;border-radius:6px;font-weight:600;font-size:0.88rem;cursor:pointer;">' + _esc(buttonLabel) + '</button>' +
    '</div></div>';
};

_RENDERERS['color_swatch_grid'] = function(b) {
  var colors = b.colors || [];
  var cols = Math.min(colors.length || 4, 6);
  var items = colors.map(function(c){
    return '<div data-cb="item" data-key="' + _esc(c.hex||'') + '" style="display:flex;flex-direction:column;gap:4px;">' +
      '<div style="width:100%;height:40px;background:' + _safe_css(c.hex||'#e5e7eb','#e5e7eb') + ';border-radius:4px;"></div>' +
      '<div data-cb="label" data-key="' + _esc(c.hex||'') + '" style="font-size:0.65rem;color:var(--muted,#5f6368);text-align:center;">' + _esc(c.name||'') + '</div>' +
      '<div style="font-size:0.6rem;color:var(--muted,#5f6368);text-align:center;font-family:monospace;">' + _esc(c.hex||'') + '</div></div>';
  }).join('');
  return '<div style="display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:8px;margin:1rem 0;">' + items + '</div>';
};

_RENDERERS['article_hero'] = function(b) {
  var title = b.title || '';
  var subtitle = b.subtitle || b.overline || '';
  var imgUrl = b.image || b.image_url || '';
  var imgHtml = imgUrl ? '<img src="' + _esc(imgUrl) + '" alt="' + _esc(title) + '" style="width:100%;height:220px;object-fit:cover;border-radius:12px;border-radius:var(--a2ui-radius,12px);margin-bottom:16px;display:block;">' : '';
  var subHtml = subtitle ? '<p style="margin:0 0 4px;font-size:0.78rem;font-weight:600;color:#7c3aed;text-transform:uppercase;letter-spacing:0.05em;">' + _esc(subtitle) + '</p>' : '';
  var k = b.title ? _esc(String(b.title)) : 'article_hero';
  return '<div data-cb="node" data-key="' + k + '" style="margin:1.5rem 0;">' + imgHtml + subHtml + '<h1 style="margin:0;font-size:2rem;font-weight:800;color:#111827;line-height:1.2;">' + _esc(title) + '</h1></div>';
};

_RENDERERS['table_of_contents'] = function(b) {
  var rawHeadings = Array.isArray(b.headings) ? b.headings : (Array.isArray(b.items) ? b.items : []);
  var headings = rawHeadings.slice(0, 100);
  var titleText = b.title !== undefined ? _textLoose(b.title) : 'Table of Contents';
  if (!titleText) {
    titleText = 'Table of Contents';
  }

  function renderItem(item, depth) {
    if (depth > 6) {
      return '';
    }
    var text = '';
    var anchorClean = '';
    var children = [];
    var level = 1;

    if (item && typeof item === 'object' && !Array.isArray(item)) {
      text = _firstText(item.text, item.title, item.label, item.name);
      var anchorRaw = _textLoose(item.anchor).replace(/^#+/, '').trim();
      anchorClean = anchorRaw.replace(/\s+/g, '-');
      children = Array.isArray(item.children) ? item.children : [];
      var lvlNum = _numLoose(item.level);
      if (lvlNum !== null) {
        level = Math.max(1, Math.min(6, Math.floor(lvlNum)));
      }
    } else if (typeof item === 'string') {
      text = item;
    } else {
      return '';
    }

    var effLevel = Math.max(level, depth + 1);
    var indent = (effLevel - 1) * 1.2;
    var paddingStyle = indent > 0 ? 'padding-left:' + indent.toFixed(1) + 'rem;' : '';
    var fontSize = effLevel === 1 ? '0.9rem' : '0.85rem';
    var href = anchorClean ? ('#' + _esc(anchorClean)) : '#';

    var childHtml = '';
    if (children.length > 0) {
      var subItems = children.slice(0, 50).map(function(ch) {
        return renderItem(ch, effLevel);
      }).join('');
      if (subItems) {
        childHtml = '<ul style="list-style:none;padding:0;margin:0;">' + subItems + '</ul>';
      }
    }

    return '<li style="margin:3px 0;' + paddingStyle + '">' +
      '<a href="' + href + '" style="color:#7c3aed;text-decoration:none;font-size:' + fontSize + ';">' +
      _esc(text) + '</a>' + childHtml + '</li>';
  }

  var rows = headings.map(function(item) {
    return renderItem(item, 0);
  }).join('');

  var tocLabel = _firstText(b.title) || 'Table of contents';
  return '<nav aria-label="' + _esc(tocLabel) + '" ' +
    'style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);' +
    'padding:14px 18px;margin:1.5rem 0;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);">' +
    '<div style="font-weight:700;margin-bottom:8px;font-size:0.9rem;">' +
    '<span aria-hidden="true">📋</span> ' + _esc(titleText) + '</div>' +
    '<ul style="list-style:none;padding:0;margin:0;">' + rows + '</ul></nav>';
};

_RENDERERS['reading_progress_bar'] = function(b) {
  var color = b.color || '#7c3aed';
  var pct = _safeNum(b.percentage, 0) || 45;
  return '<div style="margin:1rem 0;">' +
    '<div style="font-size:0.75rem;color:var(--muted,#5f6368);margin-bottom:4px;">Reading progress</div>' +
    '<div style="height:3px;background:#e5e7eb;border-radius:2px;">' +
    '<div style="height:100%;width:' + pct + '%;background:' + _esc(color) + ';border-radius:2px;"></div></div>' +
    '<div style="font-size:0.7rem;color:var(--muted,#5f6368);margin-top:2px;">' + pct + '% complete</div></div>';
};

_RENDERERS['scroll_to_top'] = function(b) {
  return '<div style="margin:1rem 0;display:flex;align-items:center;gap:10px;">' +
    '<button aria-label="Scroll to top" style="width:40px;height:40px;border-radius:50%;background:#7c3aed;color:#fff;border:none;cursor:pointer;font-size:1rem;display:flex;align-items:center;justify-content:center;">↑</button>' +
    '<span style="font-size:0.8rem;color:var(--muted,#5f6368);">Scroll-to-top button — appears fixed bottom-right after scrolling 300px</span></div>';
};



// === Batch 2: Navigation, UI Components, Code Tools ===

_RENDERERS['tabs'] = function(b) {
  var tabList = b.tabs || [];
  if (!tabList.length) return '';
  var uid = Math.random().toString(36).substr(2,6);
  var css = '<style>';
  css += '.tm-tab-panel-' + uid + '{display:none;padding:16px;}';
  // Underline tabs w/ weight shift (500->700) + hover part-way (2026-07-24).
  css += '.tm-tab-lbl-' + uid + '{padding:11px 18px;cursor:pointer;font-size:0.85rem;font-weight:500;color:#5f6368;white-space:nowrap;border-bottom:2px solid transparent;margin-bottom:-2px;transition:color 0.15s;}';
  css += '.tm-tab-lbl-' + uid + ':hover{color:#1f2328;}';
  tabList.forEach(function(t, i){
    css += '#tb' + uid + '_' + i + ':checked ~ .tm-tab-labels-' + uid + ' .tm-tab-lbl-' + uid + ':nth-child(' + (i+1) + '){color:#1a73e8;border-bottom-color:#1a73e8;font-weight:700;}';
    css += '#tb' + uid + '_' + i + ':checked ~ .tm-tab-panels-' + uid + ' .tm-tab-panel-' + uid + ':nth-child(' + (i+1) + '){display:block;}';
    css += '#tb' + uid + '_' + i + ':focus-visible ~ .tm-tab-labels-' + uid + ' label:nth-child(' + (i+1) + '){outline:2px solid #4f46e5;outline-offset:2px;}';
  });
  css += '</style>';
  var inputs = tabList.map(function(t, i){
    return '<input type="radio" id="tb' + uid + '_' + i + '" name="tab_' + uid + '" style="position:absolute;opacity:0;width:1px;height:1px;margin:0;"' + (i===0?' checked':'') + '>';
  }).join('');
  var labels = '<div class="tm-tab-labels-' + uid + '" style="display:flex;flex-wrap:wrap;border-bottom:2px solid #e5e7eb;margin-bottom:0;">' +
    tabList.map(function(t, i){
      return '<label for="tb' + uid + '_' + i + '" class="tm-tab-lbl-' + uid + '">' + _esc(t.label||('Tab '+(i+1))) + '</label>';
    }).join('') + '</div>';
  var panels = '<div class="tm-tab-panels-' + uid + '">' +
    tabList.map(function(t, i){
      var content = '';
      if (t.blocks && t.blocks.length) {
        t.blocks.forEach(function(blk){
          var fn = _RENDERERS[blk.component || blk.type];
          if (fn) content += fn(blk);
        });
      } else if (t.content) {
        content = '<p>' + _markdownToHtml(t.content) + '</p>';
      } else if (t.code) {
        content = '<pre><code>' + _esc(t.code) + '</code></pre>';
      }
      return '<div class="tm-tab-panel-' + uid + '" role="tabpanel" aria-label="' + _esc(t.label||('Tab '+(i+1))) + '">' + content + '</div>';
    }).join('') + '</div>';
  return '<div style="margin:1.5rem 0;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;">' + css + inputs + labels + panels + '</div>';
};

_RENDERERS['gallery'] = function(b) {
  var images = b.images || [];
  var cols = _safeNum(b.cols, 0) || 3;
  var caption = b.caption || '';
  var gid = 'g' + Math.random().toString(36).substr(2,6);
  var css = '<style>' +
    '.' + gid + '-wrap{display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:10px;margin:1.5rem 0;}' +
    '@media(max-width:600px){.' + gid + '-wrap{grid-template-columns:repeat(2,1fr);}}' +
    '.' + gid + '-item{position:relative;overflow:hidden;border-radius:8px;cursor:zoom-in;aspect-ratio:16/10;background:#f1f3f4;}' +
    '.' + gid + '-item img{width:100%;height:100%;object-fit:cover;display:block;transition:transform 0.2s ease;}' +
    '.' + gid + '-item:hover img{transform:scale(1.04);}' +
    '.' + gid + '-lb{display:none;position:fixed;inset:0;background:rgba(0,0,0,0.92);z-index:9999;align-items:center;justify-content:center;padding:20px;}' +
    '.' + gid + '-lb:target{display:flex;}' +
    '.' + gid + '-lb img{max-width:90vw;max-height:88vh;border-radius:8px;}' +
    '.' + gid + '-lb-close{position:absolute;top:16px;right:24px;color:#fff;font-size:2rem;text-decoration:none;line-height:1;opacity:0.7;}' +
    '</style>';
  var items = images.map(function(img, i){
    var lbId = gid + '-lb' + i;
    var imgKey = (typeof img === 'string') ? img : (img.id !== undefined ? img.id : (img.caption || img.alt || img.url || img.src || ''));
    var capHtml = img.caption ? '<figcaption data-cb="label" data-key="' + _esc(imgKey) + '" style="position:absolute;bottom:0;left:0;right:0;padding:6px 10px;background:linear-gradient(transparent,rgba(0,0,0,0.6));color:#fff;font-size:0.75rem;">' + _esc(img.caption) + '</figcaption>' : '';
    return '<figure data-cb="tile" data-key="' + _esc(imgKey) + '" class="' + gid + '-item"><a href="#' + lbId + '" style="display:block;height:100%;"><img src="' + _esc(img.url||'') + '" alt="' + _esc(img.alt||'') + '" loading="lazy"></a>' + capHtml + '</figure>';
  }).join('');
  var lightboxes = images.map(function(img, i){
    var lbId = gid + '-lb' + i;
    return '<div id="' + lbId + '" class="' + gid + '-lb"><a href="#" class="' + gid + '-lb-close">✕</a><img src="' + _esc(img.url||'') + '" alt="' + _esc(img.alt||'') + '"></div>';
  }).join('');
  var captionHtml = caption ? '<p style="font-size:0.82rem;opacity:0.6;margin-top:10px;text-align:center;">' + _esc(caption) + '</p>' : '';
  return css + '<div class="' + gid + '-wrap">' + items + '</div>' + captionHtml + lightboxes;
};

_RENDERERS['carousel'] = function(b) {
  var slides = b.slides || [];
  if (!slides.length) return '';
  var accent = b.accent || '#1a73e8';
  var cid = 'c' + Math.random().toString(36).substr(2,6);
  var n = slides.length;
  var css = '<style>' +
    '.' + cid + '{position:relative;overflow:hidden;border-radius:12px;background:#000;margin:1.5rem 0;}' +
    '.' + cid + ' input[type=radio]{position:absolute;opacity:0;width:1px;height:1px;margin:0;}.' + cid + ' input[type=radio]:focus-visible+label{outline:2px solid #4f46e5;outline-offset:2px;}.' + cid + ':has(input[type=radio]:focus-visible){outline:2px solid #4f46e5;outline-offset:3px;}' +
    '.' + cid + '-track{display:flex;transition:transform 0.45s cubic-bezier(0.77,0,0.175,1);width:' + (n*100) + '%;}' +
    '.' + cid + '-slide{width:' + Math.floor(100/n) + '%;flex:0 0 ' + Math.floor(100/n) + '%;position:relative;}' +
    '.' + cid + '-slide img{width:100%;display:block;max-height:480px;object-fit:cover;}' +
    '.' + cid + '-cap{position:absolute;bottom:0;left:0;right:0;padding:14px 18px;background:linear-gradient(transparent,rgba(0,0,0,0.72));color:#fff;}' +
    '.' + cid + '-dots{display:flex;justify-content:center;gap:8px;padding:12px;background:#111;}' +
    '.' + cid + '-dot{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,0.3);cursor:pointer;display:block;border:none;}' +
    '</style>';
  var perSlide = '';
  for (var i = 1; i <= n; i++) {
    var offset = (i-1) * Math.floor(100/n);
    perSlide += '<style>#' + cid + '_s' + i + ':checked ~ .' + cid + '-inner .' + cid + '-track{transform:translateX(-' + offset + '%);}</style>';
    perSlide += '<style>#' + cid + '_s' + i + ':checked ~ .' + cid + '-dots .' + cid + '-dot:nth-child(' + i + '){background:' + accent + ';transform:scale(1.25);}</style>';
  }
  var inputs = slides.map(function(s,i){ return '<input type="radio" id="' + cid + '_s' + (i+1) + '" name="' + cid + '" aria-label="Slide ' + (i+1) + ' of ' + slides.length + '"' + (i===0?' checked':'') + '>'; }).join('');
  var slidesHtml = slides.map(function(slide){
    var k = _esc(slide.id || slide.label || slide.name || slide.title || slide.url || '');
    var capHtml = slide.label ? '<div data-cb="label" data-key="' + k + '" class="' + cid + '-cap"><strong>' + _esc(slide.label) + '</strong>' + (slide.subtitle ? '<span style="display:block;font-size:0.82rem;opacity:0.8;">' + _esc(slide.subtitle) + '</span>' : '') + '</div>' : '';
    return '<div data-cb="item" data-key="' + k + '" class="' + cid + '-slide"><img src="' + _esc(slide.url||'') + '" alt="' + _esc(slide.label||'') + '" loading="lazy">' + capHtml + '</div>';
  }).join('');
  var dots = slides.map(function(s,i){ return '<label for="' + cid + '_s' + (i+1) + '" class="' + cid + '-dot"></label>'; }).join('');
  var captionHtml = b.caption ? '<p style="font-size:0.82rem;opacity:0.6;margin-top:8px;text-align:center;">' + _esc(b.caption) + '</p>' : '';
  return css + perSlide + '<div class="' + cid + '">' + inputs + '<div class="' + cid + '-inner"><div class="' + cid + '-track">' + slidesHtml + '</div></div><div class="' + cid + '-dots">' + dots + '</div></div>' + captionHtml;
};

// ─── actual_vs_estimate ───────────────────────────────────────────────────────
// One quantity as what is KNOWN beside what is PROJECTED. The shape is the
// contract: a caller cannot show a measured figure without also showing the
// projected one, so a forecast can never appear alone under a label reading as
// fact. Values arrive as NUMBERS and the total is derived HERE, never supplied
// — an author asked for a sum can give a wrong one. Parity port of
// renderers/web_article.py _render_actual_vs_estimate. stage: preview.
_RENDERERS['actual_vs_estimate'] = function(b) {
  var unit = b.unit === undefined ? '' : String(b.unit);
  var isPrefix = unit && !/^\s/.test(unit) && unit.length <= 3 && !/^[a-z]+$/i.test(unit.trim());
  unit = _esc(unit);  // after isPrefix, which goes by the unit's length
  function fmt(v) {
    if (v === undefined || v === null || v === '') return '\u2014';
    var n = Number(v);
    if (isNaN(n)) return _esc(String(v));
    var txt = Math.abs(n - Math.round(n)) < 0.005 ? String(Math.round(n)) : n.toFixed(2);
    return isPrefix ? unit + txt : txt + unit;
  }
  var accent = _safe_css(b.accent, '') || '#0f766e';
  var cells = [[b.actual_label || 'Actual', fmt(b.actual), '#1B1E1A'],
               [b.estimate_label || 'Estimated', fmt(b.estimate), '#5a5a52']];
  var a = Number(b.actual), e = Number(b.estimate);
  if (b.show_total !== false && !isNaN(a) && !isNaN(e)) {
    cells.push([b.total_label || 'Committed', fmt(a + e), accent]);
  }
  var tiles = cells.map(function(c) {
    return '<div style="flex:1;min-width:118px;padding:14px 16px;">'
      + '<div style="font:600 .66rem/1 ui-monospace,monospace;letter-spacing:.09em;'
      + 'text-transform:uppercase;color:#75756c;margin-bottom:6px;">' + _esc(String(c[0])) + '</div>'
      + '<div style="font:600 1.45rem/1.1 ui-monospace,monospace;color:' + c[2] + ';'
      + 'font-variant-numeric:tabular-nums;">' + c[1] + '</div></div>';
  }).join('');
  var head = b.label ? '<div style="padding:12px 16px 0;font:600 .7rem/1 ui-monospace,monospace;'
      + 'letter-spacing:.1em;text-transform:uppercase;color:#5a5a52;">' + _esc(String(b.label)) + '</div>' : '';
  var cap = b.caption ? '<div style="padding:0 16px 14px;color:#5a5a52;font-size:.9rem;">'
      + _esc(String(b.caption)) + '</div>' : '';
  var k = b.label ? _esc(String(b.label)) : 'actual_vs_estimate';
  return '<div data-cb="node" data-key="' + k + '" style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);background:#ffffff;background:var(--a2ui-surface,#ffffff);'
      + 'margin:1.5rem 0;overflow:hidden;">' + head
      + '<div style="display:flex;flex-wrap:wrap;">' + tiles + '</div>' + cap + '</div>';
};

_RENDERERS['stat_card'] = function(b) {
  var value = b.value !== undefined ? b.value : '—';
  var label = b.label || '';
  var delta = b.delta || '';
  var accent = b.accent || '#00f2ff';
  var isUp = b.is_up !== false;
  var deltaColor = isUp ? '#00ff88' : '#ff4444';
  var deltaArrow = isUp ? '▲' : '▼';
  var deltaHtml = delta ? '<span style="font-size:0.85rem;font-weight:700;color:' + deltaColor + ';margin-left:10px;">' + deltaArrow + ' ' + _esc(String(delta)) + '</span>' : '';
  return '<div data-cb="node" data-key="' + _ckey(b.label, 'stat_card') + '" style="display:inline-block;background:linear-gradient(135deg,#0d1117 0%,#1a1f2e 100%);border:1px solid ' + accent + '44;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:24px 32px;margin:1rem 0;box-shadow:0 0 20px ' + accent + '22,inset 0 0 20px ' + accent + '08;min-width:200px;text-align:center;">' +
    '<div style="font-size:0.75rem;font-weight:700;color:' + accent + ';letter-spacing:0.12em;text-transform:uppercase;margin-bottom:8px;">' + _esc(label) + '</div>' +
    '<div style="font-size:2.8rem;font-weight:900;color:#ffffff;line-height:1;font-family:monospace;">' + _esc(String(value)) + deltaHtml + '</div></div>';
};

_RENDERERS['progress_bar'] = function(b) {
  var valNum = _numLoose(b.value);
  var maxNum = _numLoose(b.max);
  var pct;
  if (valNum === null) {
    pct = 0;
  } else if (maxNum !== null && maxNum > 0) {
    pct = (valNum / maxNum) * 100;
  } else {
    pct = valNum;
  }
  var clamped = Math.min(100, Math.max(0, pct));
  var roundedPct = Math.floor(clamped + 0.5);

  var accent = (typeof b.accent === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(b.accent)) ? b.accent :
               ((typeof b.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(b.color)) ? b.color : '#4f46e5');

  var showPct = b.show_percent !== false;
  var labelText = _textLoose(b.label);

  var labelHtml = '';
  if (labelText || showPct) {
    labelHtml = '<div style="display:flex;justify-content:space-between;margin-bottom:4px;">' +
      '<span style="font-size:0.82rem;color:#374151;">' + _esc(labelText) + '</span>' +
      (showPct ? '<span style="font-size:0.82rem;font-weight:700;color:' + accent + ';">' + roundedPct + '%</span>' : '') +
      '</div>';
  }

  var captionText = _textLoose(b.caption);
  var captionHtml = captionText ? '<p style="font-size:0.78rem;color:var(--muted,#5f6368);margin:4px 0 0;">' + _esc(captionText) + '</p>' : '';

  var ariaLabelAttr = labelText ? ' aria-label="' + _esc(labelText) + '"' : '';

  return '<div data-cb="node" data-key="' + _ckey(b.label, 'progress_bar') + '" style="margin:0.75rem 0;">' +
    labelHtml +
    '<div role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + roundedPct + '"' + ariaLabelAttr + ' style="height:8px;background:#e5e7eb;border-radius:100px;overflow:hidden;">' +
    '<div style="height:100%;width:' + roundedPct + '%;background:' + accent + ';border-radius:100px;transition:width 0.4s ease;"></div>' +
    '</div>' +
    captionHtml +
    '</div>';
};

_RENDERERS['badge_group'] = function(b) {
  var badges = b.badges || [];
  var title = b.title || '';
  var titleHtml = title ? '<p style="font-size:0.82rem;font-weight:600;margin-bottom:8px;opacity:0.7;">' + _esc(title) + '</p>' : '';
  var colorMap = {green:['#00ff88','#003322'],cyan:['#00f2ff','#002233'],blue:['#4285f4','#001a44'],yellow:['#f9ab00','#332200'],red:['#ff4444','#330011'],purple:['#a855f7','#1a0033'],grey:['#9aa0a6','#1a1a1a']};
  var items = badges.map(function(badge){
    var colors = colorMap[badge.color||'grey'] || colorMap.grey;
    var fg = colors[0]; var bg = colors[1];
    var dot = badge.pulse ? '<span style="width:7px;height:7px;border-radius:50%;background:' + fg + ';display:inline-block;margin-right:6px;"></span>' : '';
    return '<span data-cb="item" data-key="' + _esc(badge.text||'') + '" style="display:inline-flex;align-items:center;background:' + bg + ';color:' + fg + ';border:1px solid ' + fg + '44;border-radius:100px;padding:4px 12px;font-size:0.78rem;font-weight:700;letter-spacing:0.04em;margin:3px;">' + dot + _esc(badge.text||'') + '</span>';
  }).join('');
  return '<div style="margin:1rem 0;">' + titleHtml + '<div style="display:flex;flex-wrap:wrap;gap:4px;">' + items + '</div></div>';
};

_RENDERERS['stepper'] = function(atom) {
  var uid = _payloadUid(atom);
  var raw = atom.steps;
  var rawSteps = Array.isArray(raw) ? raw.slice(0, 50) : [];
  var an = _numLoose(atom.active_index);
  var activeIdx = an === null ? 0 : Math.floor(an);
  var color = _safe_css(atom.color, '#38bdf8');
  var heading = _firstText(atom.label, atom.title);
  var steps = [];
  for (var k = 0; k < rawSteps.length; k++) {
    var s = rawSteps[k];
    if (s && typeof s === 'object' && !Array.isArray(s)) {
      steps.push({ label: _firstText(s.label, s.title), description: _firstText(s.description, s.body),
        legacy: ('is_current' in s || 'is_completed' in s), cur: s.is_current === true, done: s.is_completed === true });
    } else if (_textLoose(s)) {
      steps.push({ label: _textLoose(s), description: '', legacy: false, cur: false, done: false });
    }
  }
  if (steps.some(function(x) { return x.legacy; })) {
    for (var j = 0; j < steps.length; j++) {
      if (steps[j].cur) { activeIdx = j; break; }
    }
  }
  function mix(c, p) { return 'color-mix(in srgb,' + c + ' ' + p + '%,transparent)'; }
  var sr = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;';
  var itemsHtml = '';
  for (var i = 0; i < steps.length; i++) {
    var step = steps[i], completed, active;
    if (step.legacy) { completed = step.done; active = step.cur; }
    else { completed = i < activeIdx; active = i === activeIdx; }
    var delay = String(i * 8 / 100);
    var indicator, lc, dc, state;
    if (completed) {
      indicator = '<div aria-hidden="true" style="width:28px;height:28px;border-radius:50%;flex-shrink:0;background:' + mix(color, 13) + ';border:2px solid ' + color + ';display:flex;align-items:center;justify-content:center;">'
        + '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
        + '<style>@keyframes ck_' + uid + '_' + i + '{to{stroke-dashoffset:0;}}'
        + '.ck_' + uid + '_' + i + '{stroke-dasharray:18;stroke-dashoffset:18;animation:ck_' + uid + '_' + i + ' 0.35s ease-out ' + delay + 's forwards;}'
        + '@media (prefers-reduced-motion:reduce){.ck_' + uid + '_' + i + '{animation:none;stroke-dashoffset:0;}}</style>'
        + '<path class="ck_' + uid + '_' + i + '" d="M4,10 L8,14 L16,6"/></svg></div>';
      lc = '#cbd5e1'; dc = '#475569'; state = 'completed';
    } else if (active) {
      indicator = '<div aria-hidden="true" style="position:relative;width:28px;height:28px;flex-shrink:0;">'
        + '<style>@keyframes asp_' + uid + '{0%{transform:scale(0.85);opacity:0.6;}100%{transform:scale(1.9);opacity:0;}}'
        + '.asp_' + uid + '{animation:asp_' + uid + ' 1.8s ease-out infinite;}'
        + '@media (prefers-reduced-motion:reduce){.asp_' + uid + '{animation:none;}}</style>'
        + '<div class="asp_' + uid + '" style="position:absolute;inset:0;border-radius:50%;border:2px solid ' + color + ';"></div>'
        + '<div style="position:absolute;inset:0;border-radius:50%;border:2px solid ' + color + ';background:' + mix(color, 13) + ';display:flex;align-items:center;justify-content:center;">'
        + '<div style="width:8px;height:8px;border-radius:50%;background:' + color + ';box-shadow:0 0 6px ' + color + ';"></div></div></div>';
      lc = '#f1f5f9'; dc = '#94a3b8'; state = 'current';
    } else {
      indicator = '<div aria-hidden="true" style="width:28px;height:28px;border-radius:50%;flex-shrink:0;border:2px solid #334155;background:#1e293b;display:flex;align-items:center;justify-content:center;">'
        + '<div style="width:6px;height:6px;border-radius:50%;background:#475569;"></div></div>';
      lc = '#73839a'; dc = '#72849f'; state = 'upcoming';
    }
    var descHtml = step.description ? '<div style="font-size:0.8rem;color:' + dc + ';margin-top:2px;">' + _esc(step.description) + '</div>' : '';
    var connector = i < steps.length - 1 ? '<div aria-hidden="true" style="width:2px;height:14px;margin:3px 0 3px 13px;background:' + (completed ? color : '#1e293b') + ';border-radius:1px;"></div>' : '';
    itemsHtml += '<div' + (active ? ' aria-current="step"' : '') + '><div style="display:flex;align-items:flex-start;gap:12px;">' + indicator
      + '<div style="padding-top:4px;"><div style="font-size:0.95rem;font-weight:600;color:' + lc + ';"><span style="' + sr + '">' + state + ': </span>' + _esc(step.label) + '</div>'
      + descHtml + '</div></div>' + connector + '</div>';
  }
  var headingHtml = heading ? '<div style="font-size:0.85rem;font-weight:700;color:#73839a;letter-spacing:.07em;text-transform:uppercase;margin-bottom:16px;">' + _esc(heading) + '</div>' : '';
  return '<div style="background:#0f172a;border:1px solid #1e293b;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:20px 24px;margin:1rem 0;">'
    + headingHtml + itemsHtml + '</div>';
};

_RENDERERS['faq_accordion'] = function(b) {
  var rawItems = Array.isArray(b.items) ? b.items : (Array.isArray(b.questions) ? b.questions : []);
  var items = rawItems.slice(0, 100);
  var titleText = _textLoose(b.title);

  var titleHtml = titleText
    ? '<div style="padding:12px 16px;font-weight:700;font-size:1rem;border-bottom:1px solid #e5e7eb;">' + _esc(titleText) + '</div>'
    : '';

  var rows = items.map(function(it) {
    var q = '';
    var a = '';
    if (it && typeof it === 'object' && !Array.isArray(it)) {
      q = _firstText(it.question, it.label);
      a = _firstText(it.answer, it.content, it.text, it.body);
    } else if (typeof it === 'string') {
      q = it;
    } else {
      return '';
    }

    var k = _esc(q);
    return '<details data-cb="item" data-key="' + k + '" style="border-bottom:1px solid #eaeaea;border-bottom:1px solid var(--asw-border,#eaeaea);">' +
      '<summary data-cb="label" data-key="' + k + '" style="padding:12px 16px;font-weight:600;cursor:pointer;font-size:0.88rem;color:#111827;list-style:none;">' +
      '<span aria-hidden="true">❓</span> ' + _esc(q) + '</summary>' +
      '<div style="padding:10px 16px 14px;font-size:0.86rem;color:#374151;background:#fafafa;line-height:1.6;">' +
      _md_inline(a) + '</div></details>';
  }).join('');

  return '<div style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;margin:1.5rem 0;">' +
    titleHtml + rows + '</div>';
};

_RENDERERS['footnote'] = function(b) {
  // old payloads put the note's number in `id`; the schema field is `number`
  var number = b.number !== undefined ? b.number : ((typeof b.id === 'number' || (typeof b.id === 'string' && /^[0-9]{1,4}$/.test(b.id))) ? b.id : 1);
  var text = b.text !== undefined ? b.text : '';
  var key = _ckey ? _ckey(b.id, 'footnote') : _esc(typeof b.id === 'string' && b.id ? b.id : 'footnote');

  return '<div data-cb="node" data-key="' + key + '" id="fn' + _esc(String(number)) + '" style="border-top:1px solid #f1f1f1;border-top:1px solid var(--a2ui-border-soft,#f1f1f1);padding:6px 0;' +
    'font-size:0.82rem;color:var(--muted,#5f6368);display:flex;gap:8px;align-items:flex-start;">' +
    '<span style="font-weight:700;flex-shrink:0;">[' + _esc(String(number)) + ']</span>' +
    '<span>' + _md_inline(text) + '</span></div>';
};

_RENDERERS['footnote_group'] = function(b) {
  if (!b || typeof b !== 'object') b = {};
  var rawList = Array.isArray(b.footnotes) ? b.footnotes : (Array.isArray(b.items) ? b.items : []);
  var items = rawList.slice(0, 200);

  var rows = '';
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    if (item === null || item === undefined || Array.isArray(item) || (typeof item !== 'object' && typeof item !== 'string')) {
      continue;
    }
    var idx = i + 1;
    var text = '';
    var num = idx;
    if (typeof item === 'string') {
      text = item;
      num = idx;
    } else {
      text = typeof item.text === 'string' ? item.text : '';
      num = _textLoose(item.id) || _textLoose(item.number) || idx;
    }
    var numStr = String(num);
    rows += '<li data-cb="ref" data-key="' + _esc(numStr) + '" style="display:flex;gap:8px;font-size:0.82rem;color:var(--muted,#5f6368);padding:4px 0;">' +
      '<sup data-cb="label" data-key="' + _esc(numStr) + '" style="font-weight:700;flex-shrink:0;">[' + _esc(numStr) + ']</sup>' +
      '<span>' + _md_inline(text) + '</span></li>';
  }

  return '<div role="doc-endnotes" aria-label="Footnotes" style="border-top:2px solid #e5e7eb;padding-top:12px;margin-top:2rem;"><ol role="list" style="list-style:none;margin:0;padding:0;">' + rows + '</ol></div>';
};

_RENDERERS['collapsible_panel'] = function(b) {
  var title = b.title || 'Panel';
  var blocks = b.blocks || [];
  var content = '';
  blocks.forEach(function(blk){ var fn = _RENDERERS[blk.component||blk.type]; if(fn) content += fn(blk); });
  if (!content && b.content) content = '<p>' + _markdownToHtml(b.content) + '</p>';
  return '<details style="margin:1rem 0;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;">' +
    '<summary style="padding:10px 14px;background:#f3f4f6;font-weight:600;font-size:0.85rem;color:#374151;cursor:pointer;list-style:none;">▶ ' + _esc(title) + '</summary>' +
    '<div style="padding:12px 14px;font-size:0.85rem;">' + content + '</div></details>';
};

_RENDERERS['accordion_item'] = function(b) {
  var label = b.label || b.title || b.header || '';
  var text = b.text || b.content || b.body || '';
  var k = b.header ? _esc(String(b.header)) : 'accordion_item';
  return '<details data-cb="node" data-key="' + k + '" style="margin:0.5rem 0;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;">' +
    '<summary style="padding:10px 14px;background:#f9fafb;font-weight:600;font-size:0.85rem;color:#374151;cursor:pointer;list-style:none;"' + (label ? '' : ' aria-label="Details"') + '><span aria-hidden="true">▶</span> ' + _esc(label) + '</summary>' +
    '<div style="padding:12px 14px;font-size:0.85rem;">' + _md_inline(text) + '</div></details>';
};

_RENDERERS['hover_card'] = function(b) {
  var trigger = b.trigger || 'Hover';
  var blocks = b.blocks || [];
  var content = '';
  blocks.forEach(function(blk){ var fn = _RENDERERS[blk.component||blk.type]; if(fn) content += fn(blk); });
  if (!content && b.content) content = '<p style="font-size:0.85rem;">' + _markdownToHtml(b.content) + '</p>';
  return '<div style="margin:1rem 0;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;">' +
    '<div style="padding:10px 14px;background:#f3f4f6;font-size:0.85rem;font-weight:600;color:#374151;border-bottom:1px solid #e5e7eb;">' + _esc(trigger) + '</div>' +
    '<div style="padding:12px 14px;font-size:0.85rem;">' + content + '</div></div>';
};

_RENDERERS['tooltip'] = function(b) {
  var text = b.text || b.content || b.tooltip_content || '';
  var target = b.target || b.trigger || b.trigger_text || 'hover me';
  return '<div style="margin:1rem 0;display:inline-block;position:relative;">' +
    '<span style="border-bottom:1px dashed #7c3aed;cursor:help;color:#7c3aed;">' + _esc(target) + '</span>' +
    '<div style="margin-top:6px;padding:6px 10px;background:#1f2937;color:#f9fafb;border-radius:6px;font-size:0.78rem;max-width:240px;line-height:1.4;">' + _markdownToHtml(text) + '</div></div>';
};

_RENDERERS['css_modal'] = function(b) {
  var uid = Math.random().toString(36).substr(2,6);
  var trigger = b.trigger_text || b.trigger || 'Open modal';
  var title = b.title || '';
  var description = b.description || '';
  var blocks = b.blocks || [];
  var content = '';
  blocks.forEach(function(blk){ var fn = _RENDERERS[blk.component||blk.type]; if(fn) content += fn(blk); });
  var mid = 'm' + uid;
  var titleHtml = title ? '<div style="font-size:1rem;font-weight:700;color:#f1f5f9;margin-bottom:4px;">' + _esc(title) + '</div>' : '';
  var descHtml = description ? '<p style="font-size:0.88rem;color:#94a3b8;margin:4px 0 16px;">' + _markdownToHtml(description) + '</p>' : '';
  return '<div style="margin:1rem 0;">' +
    '<style>#' + mid + '{display:none;}.' + mid + '-bd{display:none;position:fixed;inset:0;z-index:9000;align-items:center;justify-content:center;background:rgba(0,0,0,0.45);}#' + mid + ':checked~.' + mid + '-bd{display:flex!important;}</style>' +
    '<label for="' + mid + '" style="display:inline-block;padding:9px 22px;border-radius:6px;background:#1a73e8;color:#fff;font-size:0.88rem;font-weight:600;cursor:pointer;">' + _esc(trigger) + '</label>' +
    '<input type="checkbox" id="' + mid + '">' +
    '<div class="' + mid + '-bd"><div style="background:#1e293b;border-radius:12px;padding:28px 28px 20px;max-width:480px;width:90%;box-shadow:0 20px 60px rgba(0,0,0,0.5);">' +
    titleHtml + descHtml + content +
    '<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:20px;">' +
    '<label for="' + mid + '" style="padding:9px 20px;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);border:1px solid rgba(255,255,255,0.15);background:rgba(255,255,255,0.06);color:#e2e8f0;font-size:0.88rem;cursor:pointer;">' + _esc(b.cancel_label||'Cancel') + '</label>' +
    '<label for="' + mid + '" style="padding:9px 22px;border-radius:6px;background:#3b82f6;color:#fff;font-size:0.88rem;font-weight:600;cursor:pointer;">' + _esc(b.confirm_label||'Confirm') + '</label>' +
    '</div></div></div></div>';
};

_RENDERERS['css_dropdown_menu'] = function(b) {
  var trigger = b.trigger_text || b.trigger || b.label || 'Menu';
  var items = b.menu_items || b.items || [];
  var itemsHtml = items.map(function(item){
    return '<a href="' + _esc(item.url||'#') + '" style="display:block;padding:8px 16px;font-size:0.87rem;color:#3c4043;text-decoration:none;white-space:nowrap;">' + _esc(item.label||'') + '</a>';
  }).join('');
  return '<div style="margin:1rem 0;display:inline-block;"><details style="position:relative;">' +
    '<summary style="list-style:none;display:inline-flex;align-items:center;gap:6px;padding:8px 14px;background:#fff;border:1px solid #dadce0;border-radius:6px;cursor:pointer;font-size:0.88rem;font-weight:500;color:#3c4043;">' + _esc(trigger) +
    '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 9l6 6 6-6"/></svg></summary>' +
    '<div style="position:absolute;top:calc(100% + 4px);left:0;z-index:20;background:#fff;border:1px solid #dadce0;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.12);min-width:160px;padding:4px 0;overflow:hidden;">' + itemsHtml + '</div>' +
    '</details></div>';
};

// menu (preview) — a menu of LINKS behind one trigger. CSS-only: <details>/<summary>,
// no script and no wire, so a plain payload works wherever the markup does.
// Items: link, separator, heading, submenu. Event-raising items (action, checkbox,
// radio) are deliberately NOT here: they wait for the onRowClick contract, so this
// atom invents no action vocabulary. `contextual` is provisional and renders as a
// button. The Python twin in renderers/web_article.py mirrors this byte for byte
// (tests/test_menu.py). Text is escaped by _esc, URLs go through _menuUrl, `kind` is
// an enum, and no field reaches a style or a script.
function _menuStr(v, mx) {
  var s = (typeof v === 'string') ? v : ((typeof v === 'number' && isFinite(v)) ? String(v) : '');
  return Array.from(s.trim()).slice(0, mx).join('');
}
function _menuUrl(u) {
  var s = _menuStr(u, 2000);
  return /^(https?:\/\/|mailto:|#|\/(?!\/))/.test(s) ? s : '#';
}
var _MENU_CHEVRON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
var _MENU_ROW = 'display:flex;align-items:center;gap:10px;padding:8px 14px;font-size:0.87rem;text-decoration:none;text-align:left;';
// Both halves of a split trigger share one box height, so the arrow is as tall as the label however each sizes its content.
var _MENU_SPLIT_H = 'box-sizing:border-box;height:2.5rem;line-height:1.2;';
function _menuTrigStyle(radius, extra) {
  return (extra || '') + 'list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:8px 14px;' +
    'background:var(--surface,#fff);border:1px solid var(--border,#dadce0);border-radius:' + radius + ';' +
    'font-size:0.88rem;font-weight:500;color:var(--text,#3c4043);text-decoration:none;user-select:none;';
}
function _menuItem(it, depth) {
  if (!it || typeof it !== 'object') return '';
  var type = it.type === undefined ? 'link' : it.type;
  if (type === 'separator') {
    return '<div role="separator" style="height:1px;margin:4px 0;background:var(--border,#e5e7eb);"></div>';
  }
  var label = _menuStr(it.label, 120);
  if (type === 'heading') {
    if (!label) return '';
    return '<div role="presentation" style="padding:8px 14px 4px;font-size:0.72rem;font-weight:700;letter-spacing:0.04em;' +
      'text-transform:uppercase;color:var(--text-muted,#6b7280);">' + _esc(label) + '</div>';
  }
  if (type !== 'link' && type !== 'submenu' && type !== 'action') return '';
  if (type === 'submenu' && depth > 0) return '';
  if (!label) return '';
  var danger = it.danger === true;
  var disabled = it.disabled === true;
  var color = danger ? '#b3261e' : 'var(--text,#3c4043)';
  var icon = _menuStr(it.icon, 4);
  var desc = _menuStr(it.description, 200);
  var badge = _menuStr(it.badge, 16);
  var shortcut = _menuStr(it.shortcut, 16);
  var inner = (icon ? '<span aria-hidden="true" style="width:1.3em;text-align:center;flex:0 0 auto;">' + _esc(icon) + '</span>' : '') +
    '<span style="flex:1;min-width:0;"><span style="display:block;">' + _esc(label) + '</span>' +
    (desc ? '<span style="display:block;font-size:0.76rem;color:var(--text-muted,#6b7280);">' + _esc(desc) + '</span>' : '') + '</span>' +
    (badge ? '<span style="flex:0 0 auto;padding:1px 8px;border-radius:100px;background:var(--surface-2,#eef2ff);' +
      'font-size:0.7rem;font-weight:600;color:var(--text-muted,#4b5563);">' + _esc(badge) + '</span>' : '') +
    (shortcut ? '<span style="flex:0 0 auto;font-size:0.76rem;color:var(--text-muted,#6b7280);">' + _esc(shortcut) + '</span>' : '');
  if (type === 'submenu') {
    var kids = Array.isArray(it.items) ? it.items.slice(0, 50) : [];
    var kidsHtml = kids.map(function(k) { return _menuItem(k, depth + 1); }).join('');
    return '<details><summary role="menuitem" aria-haspopup="menu" style="' + _MENU_ROW + 'cursor:pointer;color:' + color + ';' +
      (disabled ? 'opacity:0.45;pointer-events:none;' : '') + '">' + inner +
      '<span aria-hidden="true" style="flex:0 0 auto;">›</span></summary>' +
      '<div role="menu" style="margin-left:14px;border-left:2px solid var(--border,#e5e7eb);">' + kidsHtml + '</div></details>';
  }
  if (disabled) {
    return '<span role="menuitem" aria-disabled="true" style="' + _MENU_ROW + 'color:' + color + ';opacity:0.45;cursor:not-allowed;">' + inner + '</span>';
  }
  if (type === 'action') {
    // An action raises an event, never navigates. The wire (onRowClick) receives this exact object, the same
    // contract data_table and photo_grid use; without a wire the button is inert. id falls back to the label.
    var row = JSON.stringify({id: _menuStr(it.id, 80) || label, label: label, type: 'action', danger: danger});
    return '<button type="button" role="menuitem" data-row-json="' + _esc(row) + '" style="' + _MENU_ROW +
      'width:100%;box-sizing:border-box;background:none;border:0;font:inherit;font-size:0.87rem;cursor:pointer;color:' + color + ';">' + inner + '</button>';
  }
  var url = _menuUrl(it.url);
  return '<a role="menuitem" href="' + _esc(url) + '"' +
    (url.charAt(0) === '#' ? '' : ' target="_blank" rel="noopener noreferrer"') +
    ' style="' + _MENU_ROW + 'color:' + color + ';">' + inner + '</a>';
}
// One rule per spring preset, keyed by the wrapper's data-spring. The animation shorthand is declared twice:
// a browser that cannot parse linear() drops the second and keeps the cubic-bezier fallback.
function _menuSpringCss() {
  var out = '';
  if (typeof _MO_SPRING === 'undefined') return out;
  for (var k in _MO_SPRING) {
    if (!Object.prototype.hasOwnProperty.call(_MO_SPRING, k)) continue;
    var sp = _MO_SPRING[k];
    var head = '[data-a2ui-menu][data-spring=' + k + '] details[open]>[role=menu]{animation:a2ui-menu-in calc(' + sp.ms + 'ms * var(--a2ui-motion-duration-scale,1)) ';
    out += head + 'cubic-bezier(' + sp.fb.join(',') + ') both;' + head.slice(head.indexOf('animation:')) + sp.lin + ' both}';
  }
  return out;
}
var _MENU_ACTION_JS = '(function(){var ws=document.querySelectorAll("[data-a2ui-menu][data-actions]:not([data-bound-a])");for(var i=0;i<ws.length;i++){(function(w){w.setAttribute("data-bound-a","1");w.addEventListener("click",function(e){var b=e.target.closest?e.target.closest("button[data-row-json]"):null;if(!b)return;var ds=w.querySelectorAll("details");for(var j=0;j<ds.length;j++)ds[j].open=false;});})(ws[i]);}})();';
var _MENU_KEY_JS = '(function(){var ws=document.querySelectorAll("[data-a2ui-menu]:not([data-bound-k])");for(var i=0;i<ws.length;i++){(function(w){w.setAttribute("data-bound-k","1");var top=w.querySelector("details"),ts=top.querySelector("summary");function items(m){return Array.prototype.filter.call(m.querySelectorAll("[role=menuitem]:not([aria-disabled])"),function(el){return el.offsetParent!==null;});}w.addEventListener("keydown",function(e){var k=e.key,t=e.target;if(!t||!t.closest)return;if(k==="Escape"){if(top.open){top.open=false;ts.focus();e.preventDefault();}return;}if(t===ts){if(k==="ArrowDown"||k==="ArrowUp"){e.preventDefault();top.open=true;var l=items(top.querySelector("[role=menu]"));if(l.length)(k==="ArrowDown"?l[0]:l[l.length-1]).focus();}return;}var m=t.closest("[role=menu]");if(!m||!top.contains(t))return;if(k==="ArrowRight"&&t.tagName==="SUMMARY"&&t.getAttribute("role")==="menuitem"){e.preventDefault();var d=t.parentNode;d.open=true;var c=items(d.querySelector("[role=menu]"));if(c.length)c[0].focus();return;}if(k==="ArrowLeft"){var sd=t.closest("[role=menu]").parentNode;if(sd&&sd.tagName==="DETAILS"&&sd!==top){e.preventDefault();sd.open=false;sd.querySelector("summary").focus();}return;}if(k!=="ArrowDown"&&k!=="ArrowUp"&&k!=="Home"&&k!=="End")return;e.preventDefault();var all=items(top.querySelector("[role=menu]")),ix=all.indexOf(t);if(ix<0)return;var n=k==="Home"?0:k==="End"?all.length-1:(ix+(k==="ArrowDown"?1:-1)+all.length)%all.length;all[n].focus();});})(ws[i]);}})();';
var _MENU_CONTEXT_JS = '(function(){var els=document.querySelectorAll("[data-a2ui-menu=contextual]:not([data-bound])");for(var i=0;i<els.length;i++){(function(w){w.setAttribute("data-bound","1");var d=w.querySelector("details"),s=d.querySelector("summary"),p=d.querySelector("[role=menu]"),base=p.getAttribute("style");s.addEventListener("contextmenu",function(e){e.preventDefault();d.open=true;p.style.position="fixed";p.style.left=e.clientX+"px";p.style.top=e.clientY+"px";p.style.right="auto";var r=p.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=window.innerHeight;if(r.right>vw)p.style.left=Math.max(0,vw-r.width-4)+"px";if(r.bottom>vh)p.style.top=Math.max(0,e.clientY-r.height)+"px";});d.addEventListener("toggle",function(){if(!d.open)p.setAttribute("style",base);});document.addEventListener("click",function(e){if(d.open&&!w.contains(e.target))d.open=false;});document.addEventListener("keydown",function(e){if(e.key==="Escape")d.open=false;});})(els[i]);}})();';
_RENDERERS['menu'] = function(b) {
  var t = (b.trigger && typeof b.trigger === 'object') ? b.trigger : {};
  var kind = (t.kind === 'icon' || t.kind === 'contextual' || t.kind === 'split') ? t.kind : 'button';
  var label = _menuStr(t.label, 80);
  var icon = _menuStr(t.icon, 4);
  var primary = kind === 'split' && _menuStr(t.url, 2000) ? _menuUrl(t.url) : '';
  if (kind === 'split' && !primary) kind = 'button';
  var spring = (typeof _MO_SPRING !== 'undefined' && typeof b.spring === 'string' && Object.prototype.hasOwnProperty.call(_MO_SPRING, b.spring)) ? b.spring : '';
  var sattr = spring ? ' data-spring="' + spring + '"' : '';
  var items = Array.isArray(b.items) ? b.items.slice(0, 50) : [];
  var hasAction = false;
  items.forEach(function(it) {
    if (it && it.type === 'action' && it.disabled !== true && _menuStr(it.label, 120)) hasAction = true;
    if (it && it.type === 'submenu' && Array.isArray(it.items)) it.items.slice(0, 50).forEach(function(k) {
      if (k && k.type === 'action' && k.disabled !== true && _menuStr(k.label, 120)) hasAction = true;
    });
  });
  var aattr = hasAction ? ' data-actions="1"' : '';
  var ascript = hasAction ? '<script>' + _MENU_ACTION_JS + '</script>' : '';
  var end = b.align === 'end' || (b.align !== 'start' && kind === 'split');
  var panel = '<div role="menu" style="position:absolute;top:calc(100% + 4px);' + (end ? 'right:0;' : 'left:0;') +
    'z-index:20;min-width:200px;max-width:min(320px,90vw);background:var(--surface,#fff);border:1px solid var(--border,#dadce0);' +
    'border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.12);padding:4px 0;">' +
    items.map(function(it) { return _menuItem(it, 0); }).join('') + '</div>';
  var css = '<style>[data-a2ui-menu] summary{list-style:none}[data-a2ui-menu] summary::-webkit-details-marker{display:none}' +
    '[data-a2ui-menu] [role=menuitem]:not([aria-disabled]):hover,[data-a2ui-menu] [role=menuitem]:not([aria-disabled]):focus-visible{background:var(--surface-2,#f1f3f4)}' +
    '@keyframes a2ui-menu-in{from{opacity:0;transform:translateY(calc(-6px * var(--a2ui-motion-intensity-scale,1)))}to{opacity:1;transform:none}}' +
    '[data-a2ui-menu] details[open]>[role=menu]{animation:a2ui-menu-in calc(240ms * var(--a2ui-motion-duration-scale,1)) cubic-bezier(0,0,0.2,1) both}' +
    _menuSpringCss() +
    '@media (prefers-reduced-motion:reduce){[data-a2ui-menu] [role=menu]{animation:none}}</style>';
  var head, body;
  if (kind === 'split') {
    head = '<div style="display:inline-flex;align-items:stretch;">' +
      '<a href="' + _esc(primary) + '"' + (primary.charAt(0) === '#' ? '' : ' target="_blank" rel="noopener noreferrer"') +
      ' style="' + _menuTrigStyle('6px 0 0 6px', _MENU_SPLIT_H) + '">' + _esc(label || 'Open') + '</a>' +
      '<details style="position:relative;"><summary aria-haspopup="menu" aria-label="' + _esc(label ? label + ' options' : 'More options') +
      '" style="' + _menuTrigStyle('0 6px 6px 0', _MENU_SPLIT_H) + 'border-left:0;">' + _MENU_CHEVRON + '</summary>' + panel + '</details></div>';
    return '<div data-a2ui-menu="split"' + sattr + aattr + ' style="margin:1rem 0;display:inline-block;">' + css + head + ascript + '<script>' + _MENU_KEY_JS + '</script></div>';
  }
  var iconOnly = kind === 'icon' && icon;
  var trig = iconOnly
    ? '<span aria-hidden="true">' + _esc(icon) + '</span>'
    : (icon ? '<span aria-hidden="true">' + _esc(icon) + '</span>' : '') + _esc(label || 'Menu') + _MENU_CHEVRON;
  body = '<details style="position:relative;display:inline-block;"><summary aria-haspopup="menu"' +
    (iconOnly ? ' aria-label="' + _esc(label || 'Menu') + '"' : '') +
    ' style="' + _menuTrigStyle('6px', kind === 'contextual' ? '-webkit-touch-callout:none;-webkit-user-select:none;' : '') + '">' + trig + '</summary>' + panel + '</details>';
  return '<div data-a2ui-menu="' + kind + '"' + sattr + aattr + ' style="margin:1rem 0;display:inline-block;">' + css + body +
    ascript + '<script>' + _MENU_KEY_JS + '</script>' + (kind === 'contextual' ? '<script>' + _MENU_CONTEXT_JS + '</script>' : '') + '</div>';
};

_RENDERERS['version_badge'] = function(b) {
  var v = b.version || '';
  var status = b.status || 'stable';
  var colors = {stable:'#16a34a',beta:'#2563eb',alpha:'#d97706',rc:'#7c3aed'};
  var c = colors[status] || '#6b7280';
  var statusLabel = status !== 'stable' ? '<span style="font-weight:400;margin-left:2px;"> · ' + _esc(status) + '</span>' : '';
  return '<span data-cb="node" data-key="' + _ckey(b.version, 'version_badge') + '" style="display:inline-flex;align-items:center;gap:5px;border:1px solid ' + c + ';border-radius:100px;padding:2px 10px;font-size:0.75rem;font-weight:700;color:' + c + ';font-family:monospace;">v' + _esc(v) + statusLabel + '</span>';
};

_RENDERERS['deprecation_notice'] = function(b) {
  var since = _textLoose(b.since);
  var alt = _textLoose(b.alternative) || _textLoose(b.replacement);
  var msg = _textLoose(b.message) || _textLoose(b.text);
  var rv = _textLoose(b.removal_version);

  var sinceHtml = since ? '<span style="color:var(--muted,#5f6368);font-size:0.78rem;"> · Deprecated since ' + _esc(since) + '</span>' : '';
  var msgHtml = msg ? '<p style="margin:4px 0 0;font-size:0.85rem;color:#7f1d1d;">' + _md_inline(msg) + '</p>' : '';
  var altHtml = alt ? '<div style="margin-top:6px;font-size:0.84rem;"><strong>Alternative:</strong> ' + _md_inline(alt) + '</div>' : '';
  var rvHtml = rv ? '<div style="margin-top:6px;font-size:0.8rem;color:#991b1b;">Removed in: <code>' + _esc(rv) + '</code></div>' : '';

  return '<div data-cb="node" data-key="' + _ckey(b.removal_version, 'deprecation_notice') + '" style="border:1.5px solid #d52222;background:#fef2f2;border-radius:8px;padding:12px 16px;margin:1rem 0;">' +
    '<div style="font-weight:700;color:#d52222;">⛔ Deprecated' + sinceHtml + '</div>' +
    msgHtml + altHtml + rvHtml + '</div>';
};

_RENDERERS['experimental_banner'] = function(b) {
  var text = b.message !== undefined ? b.message : (b.text !== undefined ? b.text : 'This feature is experimental and may change.');
  var label = b.label !== undefined ? b.label : 'Experimental';
  return '<div data-cb="node" data-key="' + _ckey(null, 'experimental_banner') + '" style="border-left:4px solid #f59e0b;background:#fffbeb;padding:10px 16px;' +
    'border-radius:0 6px 6px 0;margin:1rem 0;display:flex;gap:10px;align-items:flex-start;">' +
    '<span style="font-size:1rem;">🧪</span>' +
    '<div><strong style="color:#92400e;">' + _esc(label) + ': </strong>' +
    '<span style="font-size:0.88rem;color:#78350f;">' + _esc(text) + '</span></div></div>';
};

_RENDERERS['cli_command'] = function(b) {
  var cmd = (b.command || '').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return '<div data-cb="node" data-key="' + _ckey(b.command, 'cli_command') + '" style="display:flex;align-items:center;background:#1e1e2e;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:10px 16px;margin:0.8rem 0;font-family:monospace;font-size:0.85rem;">' +
    '<span style="color:#a78bfa;margin-right:10px;user-select:none;">$</span>' +
    '<code style="color:#4f6e99;flex:1;">' + cmd + '</code></div>';
};

_RENDERERS['terminal_block'] = function(b) {
  var shell = b.shell || 'bash';
  var command = (b.command || '').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  var output = (b.output || '').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  var prompt = {zsh:'%',powershell:'PS>',cmd:'>'}[shell] || '$';
  var outHtml = output ? '<div style="color:#9ca3af;white-space:pre-wrap;margin-top:8px;">' + output + '</div>' : '';
  return '<div data-cb="node" data-key="' + _ckey(b.command, 'terminal_block') + '" style="background:#1e1e2e;border-radius:10px;overflow:hidden;margin:1.2rem 0;font-family:monospace;font-size:0.82rem;">' +
    '<div style="background:#2a2a3e;padding:8px 14px;display:flex;align-items:center;gap:6px;">' +
    '<span style="width:10px;height:10px;border-radius:50%;background:#ff5f56;display:inline-block;"></span>' +
    '<span style="width:10px;height:10px;border-radius:50%;background:#ffbd2e;display:inline-block;"></span>' +
    '<span style="width:10px;height:10px;border-radius:50%;background:#27c93f;display:inline-block;"></span>' +
    '<span style="margin-left:8px;color:#9ca3af;font-size:0.75rem;">' + _esc(shell) + '</span></div>' +
    '<div style="padding:14px 18px;"><span style="color:#a78bfa;">' + prompt + '</span> <span style="color:#e2e8f0;">' + command + '</span>' + outHtml + '</div></div>';
};

_RENDERERS['file_tree'] = function(b) {
  function renderNode(item, depth) {
    var indent = new Array(depth * 2 + 1).join(' ');
    var icon = item.type === 'dir' ? '📁 ' : '📄 ';
    var color = item.type === 'dir' ? '#60a5fa' : '#e2e8f0';
    var html = '<div style="padding:1px 0;color:' + color + ';font-size:0.82rem;">' + indent + icon + _esc(item.name||'') + '</div>';
    (item.children||[]).forEach(function(child){ html += renderNode(child, depth+1); });
    return html;
  }
  var nodes = b.nodes || [];
  var title = b.title || '';
  var titleHtml = title ? '<div style="font-size:0.78rem;color:#9ca3af;margin-bottom:8px;">' + _esc(title) + '</div>' : '';
  var inner = nodes.map(function(n){ return renderNode(n, 0); }).join('');
  return '<div style="background:#1e1e2e;border-radius:10px;padding:16px 20px;margin:1.2rem 0;font-family:monospace;">' + titleHtml + inner + '</div>';
};

_RENDERERS['tabbed_code'] = function(b) {
  var tabs = b.tabs || [];
  if (!tabs.length) return '';
  var uid = Math.random().toString(36).substr(2,6);
  var labels = tabs.map(function(t, i){
    return '<label for="tc_' + uid + '_' + i + '" style="padding:6px 14px;cursor:pointer;font-size:0.78rem;font-weight:600;border-bottom:2px solid ' + (i===0?'#7c3aed':'transparent') + ';color:' + (i===0?'#7c3aed':'#697281') + ';">' + _esc(t.label||t.language||('Tab '+(i+1))) + '</label>';
  }).join('');
  var inputs = tabs.map(function(t,i){ return '<input type="radio" id="tc_' + uid + '_' + i + '" name="tc_' + uid + '"' + (i===0?' checked':'') + ' style="position:absolute;opacity:0;width:1px;height:1px;margin:0;">'; }).join('');
  var perTab = tabs.map(function(t,i){
    return '<style>#tc_' + uid + '_' + i + ':checked ~ .tcp_' + uid + ' > div:nth-child(' + (i+1) + '){display:block!important;}</style>';
  }).join('');
  var panels = '<div class="tcp_' + uid + '">' + tabs.map(function(t, i){
    return '<div style="' + (i===0?'display:block':'display:none') + '"><pre style="margin:0;padding:16px;background:#1e1e2e;font-size:0.82rem;color:#e2e8f0;overflow:auto;"><code>' + _esc(t.code||'').replace(/&gt;/g,'>') + '</code></pre></div>';
  }).join('') + '</div>';
  return '<div style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;margin:1.2rem 0;">' +
    perTab + inputs + '<div style="display:flex;background:#f9fafb;border-bottom:1px solid #e5e7eb;">' + labels + '</div>' + panels + '</div>';
};

_RENDERERS['http_request_block'] = function(b) {
  var method = _esc(String(b.method || 'GET').toUpperCase());
  var url = b.url || '';
  var headers = b.headers || {};
  var body = b.body || '';
  var colors = {GET:'#2563eb',POST:'#16a34a',PUT:'#d97706',DELETE:'#dc2626',PATCH:'#7c3aed'};
  var color = colors[method] || '#6b7280';
  var hdrsHtml = Object.keys(headers).map(function(k){ return '<div style="font-size:0.78rem;font-family:monospace;color:#374151;"><span style="color:var(--muted,#5f6368);">' + _esc(k) + ':</span> ' + _esc(headers[k]) + '</div>'; }).join('');
  var bodyHtml = body ? '<pre style="background:#f9fafb;border-radius:6px;padding:10px;margin-top:10px;font-size:0.78rem;overflow:auto;color:#374151;">' + _esc(body) + '</pre>' : '';
  return '<div data-cb="node" data-key="' + _ckey(b.url, 'http_request_block') + '" style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;margin:1.2rem 0;">' +
    '<div style="padding:10px 16px;display:flex;align-items:center;gap:10px;background:#f9fafb;">' +
    '<span style="background:' + color + ';color:#fff;font-weight:700;font-size:0.75rem;padding:3px 10px;border-radius:5px;font-family:monospace;">' + method + '</span>' +
    '<span style="font-family:monospace;font-size:0.85rem;color:#374151;">' + _esc(url) + '</span></div>' +
    (hdrsHtml ? '<div style="padding:10px 16px;">' + hdrsHtml + '</div>' : '') +
    bodyHtml + '</div>';
};

_RENDERERS['env_var_list'] = function(b) {
  var rawVars = Array.isArray(b.variables) ? b.variables : (Array.isArray(b.vars) ? b.vars : []);
  var varsList = rawVars.slice(0, 100);
  var dash = '<span style="color:var(--muted,#5f6368);">—</span>';
  var th = 'style="padding:8px 12px;text-align:left;font-size:0.75rem;color:var(--muted,#5f6368);text-transform:uppercase;"';
  var recs = [];
  varsList.forEach(function(v) {
    if (typeof v === 'string') {
      recs.push([v, '', '', '', '']);
    } else if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      var name = _firstText(v.key, v.name, v.key_name, v.variable);
      var statusField = _firstText(v.requirement_status, v.status).toLowerCase();
      var state = (v.required === true || statusField === 'required') ? 'required' : ((v.required === false || statusField === 'optional') ? 'optional' : '');
      recs.push([name, _textLoose(v.description), _textLoose(v.default), _textLoose(v.value), state]);
    }
  });
  var hasVal = recs.some(function(r) { return !!r[3]; });
  var rows = recs.map(function(r) {
    var reqHtml = r[4] === 'required' ? '<span style="color:#dc2626;font-size:0.72rem;font-weight:700;">required</span>'
      : (r[4] === 'optional' ? '<span style="color:var(--muted,#5f6368);font-size:0.72rem;">optional</span>' : dash);
    var valCell = hasVal ? '<td style="padding:8px 12px;font-family:monospace;font-size:0.78rem;color:var(--muted,#5f6368);border-bottom:1px solid #f3f4f6;">' + (r[3] ? _esc(r[3]) : dash) + '</td>' : '';
    return '<tr>' +
      '<td style="padding:8px 12px;font-family:monospace;font-size:0.82rem;color:#7c3aed;white-space:nowrap;border-bottom:1px solid #f3f4f6;">' + _esc(r[0]) + '</td>' +
      '<td style="padding:8px 12px;font-size:0.82rem;color:#374151;border-bottom:1px solid #f3f4f6;">' + _esc(r[1]) + '</td>' +
      '<td style="padding:8px 12px;font-family:monospace;font-size:0.78rem;color:var(--muted,#5f6368);border-bottom:1px solid #f3f4f6;">' + (r[2] ? _esc(r[2]) : dash) + '</td>' +
      valCell +
      '<td style="padding:8px 12px;border-bottom:1px solid #f3f4f6;">' + reqHtml + '</td>' +
      '</tr>';
  }).join('');
  var valTh = hasVal ? '<th scope="col" ' + th + '>Value</th>' : '';
  return '<div style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;margin:1.2rem 0;overflow-x:auto;">' +
    '<table aria-label="Environment variables" style="width:100%;border-collapse:collapse;">' +
    '<thead><tr style="background:#f9fafb;">' +
    '<th scope="col" ' + th + '>Variable</th><th scope="col" ' + th + '>Description</th><th scope="col" ' + th + '>Default</th>' + valTh + '<th scope="col" ' + th + '>Required</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table></div>';
};

_RENDERERS['keyboard_shortcut'] = function(b) {
  var rawKeys = Array.isArray(b.keys) ? b.keys : [];
  var keys = [];
  for (var i = 0; i < rawKeys.length && keys.length < 12; i++) {
    var kStr = _textLoose(rawKeys[i]);
    if (kStr) {
      keys.push(kStr);
    }
  }

  var action = _firstText(b.action, b.description, b.label);
  var platform = _textLoose(b.platform);

  var sep = '<span aria-hidden="true" style="font-size:0.8rem;color:var(--muted,#5f6368);vertical-align:middle;margin:0 3px;">+</span>';
  var keyHtml = keys.map(function(k) {
    return '<kbd style="display:inline-block;padding:2px 7px;background:#ffffff;background:var(--a2ui-surface,#ffffff);' +
      'border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-bottom:2px solid #9ca3af;' +
      'border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);font-family:monospace;font-size:0.78rem;' +
      'font-weight:600;color:#374151;vertical-align:middle;">' + _esc(k) + '</kbd>';
  }).join(sep);

  var platHtml = platform ? '<span style="font-size:0.72rem;color:var(--muted,#5f6368);margin-left:6px;">(' + _esc(platform) + ')</span>' : '';
  var descHtml = action ? '<span style="font-size:0.88rem;color:#374151;margin-left:10px;">' + _esc(action) + '</span>' : '';

  var keysJoined = keys.join(' + ');
  var ariaLabel = (keysJoined && action) ? (keysJoined + ': ' + action) : (keysJoined ? keysJoined : action);

  return '<span role="group" aria-label="' + _esc(ariaLabel) + '" data-cb="node" data-key="' + _ckey(b.action, 'keyboard_shortcut') + '" ' +
    'style="white-space:nowrap;">' + keyHtml + platHtml + descHtml + '</span>';
};

_RENDERERS['api_param_table'] = function(b) {
  var params = b.parameters || [];
  var rows = params.map(function(p){
    var req = p.required ? '<span style="color:#dc2626;font-size:0.72rem;font-weight:700;">required</span>' : '<span style="color:var(--muted,#5f6368);font-size:0.72rem;">optional</span>';
    return '<tr data-cb="item" data-key="' + _esc(p.name||'') + '"><td data-cb="label" data-key="' + _esc(p.name||'') + '" style="padding:8px 12px;font-family:monospace;font-size:0.82rem;color:#7c3aed;border-bottom:1px solid #f3f4f6;">' + _esc(p.name||'') + '</td>' +
      '<td style="padding:8px 12px;font-family:monospace;font-size:0.78rem;color:#2563eb;border-bottom:1px solid #f3f4f6;">' + _esc(p.type||'') + '</td>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #f3f4f6;">' + req + '</td>' +
      '<td style="padding:8px 12px;font-family:monospace;font-size:0.78rem;color:var(--muted,#5f6368);border-bottom:1px solid #f3f4f6;">' + _esc(String(p.default||'—')) + '</td>' +
      '<td style="padding:8px 12px;font-size:0.82rem;color:#374151;border-bottom:1px solid #f3f4f6;">' + _esc(p.description||'') + '</td></tr>';
  }).join('');
  return '<div style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;margin:1.2rem 0;overflow-x:auto;">' +
    '<table style="width:100%;border-collapse:collapse;min-width:600px;"><thead><tr style="background:#f9fafb;">' +
    '<th style="padding:8px 12px;text-align:left;font-size:0.75rem;color:var(--muted,#5f6368);text-transform:uppercase;">Parameter</th>' +
    '<th style="padding:8px 12px;text-align:left;font-size:0.75rem;color:var(--muted,#5f6368);text-transform:uppercase;">Type</th>' +
    '<th style="padding:8px 12px;text-align:left;font-size:0.75rem;color:var(--muted,#5f6368);text-transform:uppercase;">Required</th>' +
    '<th style="padding:8px 12px;text-align:left;font-size:0.75rem;color:var(--muted,#5f6368);text-transform:uppercase;">Default</th>' +
    '<th style="padding:8px 12px;text-align:left;font-size:0.75rem;color:var(--muted,#5f6368);text-transform:uppercase;">Description</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table></div>';
};

_RENDERERS['pagination'] = function(b) {
  var current = _safeNum(b.current_page || b.current, 0) || 1;
  var total = _safeNum(b.total_pages || b.total, 0) || 1;
  var prev = current > 1 ? '<button style="padding:6px 12px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);background:#ffffff;background:var(--a2ui-surface,#ffffff);cursor:pointer;font-size:0.82rem;color:#374151;">← Prev</button>' : '';
  var next = current < total ? '<button style="padding:6px 12px;border:1px solid #e5e7eb;border-radius:6px;background:#fff;cursor:pointer;font-size:0.82rem;color:#374151;">Next →</button>' : '';
  var info = '<span style="font-size:0.82rem;color:var(--muted,#5f6368);">Page ' + current + ' of ' + total + '</span>';
  return '<div style="display:flex;align-items:center;gap:8px;margin:1rem 0;flex-wrap:wrap;">' + prev + info + next + '</div>';
};

_RENDERERS['tab_bar'] = function(b) {
  var rawTabs = Array.isArray(b.tabs) ? b.tabs : [];
  var tabs = rawTabs.slice(0, 50);
  var accent = _safe_css(_firstText(b.accent), '#1a73e8');

  var activeNum = _numLoose(b.active_tab);
  var defaultActiveIdx = (activeNum !== null && activeNum >= 0 && activeNum < tabs.length) ? Math.floor(activeNum) : 0;

  var hasExplicitActive = false;
  for (var k = 0; k < tabs.length; k++) {
    var t0 = tabs[k];
    if (t0 !== null && typeof t0 === 'object' && !Array.isArray(t0) && (t0.is_active === true || t0.active === true)) {
      hasExplicitActive = true;
      break;
    }
  }

  var tabItems = [];
  for (var i = 0; i < tabs.length; i++) {
    var t = tabs[i];
    var label = '', url = '', icon = '', isActive = false;
    if (t !== null && typeof t === 'object' && !Array.isArray(t)) {
      label = _firstText(t.label, t.text, t.name);
      url = _firstText(t.url);
      icon = _firstText(t.icon);
      isActive = hasExplicitActive ? (t.is_active === true || t.active === true) : (i === defaultActiveIdx);
    } else if (typeof t === 'string' || typeof t === 'number') {
      label = _textLoose(t);
      isActive = hasExplicitActive ? false : (i === defaultActiveIdx);
    } else {
      continue;
    }

    var safeLink = _safe_href(url, ['https', 'mailto']);
    var fw = isActive ? '600' : '400';
    var tc = isActive ? accent : '#5f6368';
    var bc = isActive ? accent : 'transparent';
    var cur = safeLink ? 'cursor:pointer;' : '';
    var style = 'padding:8px 16px;font-size:0.85rem;font-weight:' + fw + ';color:' + tc + ';border-bottom:2px solid ' + bc + ';' + cur + 'white-space:nowrap;text-decoration:none;';

    var iconAttr = icon ? ' data-icon="' + _esc(icon) + '"' : '';
    var currAttr = isActive ? ' aria-current="page"' : '';
    var escapedLabel = _esc(label);

    if (safeLink) {
      tabItems.push('<a href="' + _esc(safeLink) + '" style="' + style + '"' + iconAttr + currAttr + '>' + escapedLabel + '</a>');
    } else {
      tabItems.push('<span style="' + style + '"' + iconAttr + currAttr + '>' + escapedLabel + '</span>');
    }
  }

  var navLabel = _firstText(b.title) || 'Tabs';
  return '<nav aria-label="' + _esc(navLabel) + '" style="display:flex;border-bottom:1px solid #e5e7eb;overflow-x:auto;margin:1rem 0;">' + tabItems.join('') + '</nav>';
};

_RENDERERS['anchor_list'] = function(b) {
  var items = b.items || b.links || [];
  var rows = items.map(function(item){
    var text = typeof item === 'string' ? item : (item.text || item.label || '');
    var href = typeof item === 'object' ? (item.url || '#' + text.toLowerCase().replace(/\s+/g,'-')) : '#';
    return '<li style="margin:4px 0;"><a href="' + _esc(href) + '" style="color:#7c3aed;text-decoration:none;font-size:0.88rem;">→ ' + _esc(text) + '</a></li>';
  }).join('');
  return '<ul style="list-style:none;padding:12px 16px;margin:1rem 0;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);">' + rows + '</ul>';
};

_RENDERERS['glossary_term'] = function(b) {
  var term = b.term || b.name || '';
  var definition = b.definition || b.text || '';
  return '<dl data-cb="node" data-key="' + _ckey(b.term, 'glossary_term') + '" style="margin:0.5rem 0;padding:10px 14px;border-left:3px solid #7c3aed;background:#faf5ff;border-radius:0 6px 6px 0;">' +
    '<dt style="font-weight:700;color:#7c3aed;font-size:0.9rem;">' + _esc(term) + '</dt>' +
    '<dd style="margin:4px 0 0 0;font-size:0.85rem;color:#374151;">' + _markdownToHtml(definition) + '</dd></dl>';
};

_RENDERERS['blockquote_with_avatar'] = function(b) {
  var text = b.text || b.quote || '';
  var author = b.author_name || b.author || '';
  var title = b.author_title || b.role || '';
  var initial = author ? author[0].toUpperCase() : '?';
  var avatarHtml = b.avatar_url ? '<img src="' + _esc(b.avatar_url) + '" alt="' + _esc(author) + '" style="width:40px;height:40px;border-radius:50%;object-fit:cover;flex-shrink:0;">' :
    '<div style="width:40px;height:40px;border-radius:50%;background:#e8f0fe;display:flex;align-items:center;justify-content:center;font-size:1rem;font-weight:700;color:#1a73e8;flex-shrink:0;">' + _esc(initial) + '</div>';
  var k = b.author_name ? _esc(String(b.author_name)) : 'blockquote_with_avatar';
  return '<blockquote data-cb="node" data-key="' + k + '" style="border-left:4px solid #e5e7eb;padding:14px 18px;margin:1.5rem 0;background:#f9fafb;border-radius:0 10px 10px 0;">' +
    '<p style="margin:0 0 12px;font-style:italic;color:#374151;">"' + _markdownToHtml(text) + '"</p>' +
    '<div style="display:flex;align-items:center;gap:10px;">' + avatarHtml +
    '<div><div style="font-size:0.87rem;font-weight:700;color:#111827;">' + _esc(author) + '</div>' +
    (title ? '<div style="font-size:0.78rem;color:var(--muted,#5f6368);">' + _esc(title) + '</div>' : '') + '</div></div></blockquote>';
};

_RENDERERS['pull_stat'] = function(b) {
  var value = b.value || b.stat || '';
  var label = b.label || '';
  var context = b.context || '';
  return '<div data-cb="node" data-key="' + _ckey(b.label, 'pull_stat') + '" style="border-left:4px solid #7c3aed;padding:16px 20px;margin:1.5rem 0;background:#faf5ff;">' +
    '<div style="font-size:2.5rem;font-weight:900;color:#7c3aed;line-height:1;">' + _esc(String(value)) + '</div>' +
    (label ? '<div style="font-size:0.88rem;font-weight:600;color:#374151;margin-top:6px;">' + _esc(label) + '</div>' : '') +
    (context ? '<div style="font-size:0.78rem;color:var(--muted,#5f6368);margin-top:4px;">' + _esc(context) + '</div>' : '') + '</div>';
};



// === Batch 3: Social, Article, Interactive, Media Atoms ===

_RENDERERS['article_series_nav'] = function(b) {
  var title = b.title || 'This series';
  var prev = b.prev || '';
  var nxt = b.next || '';
  var url = b.url || '#';
  var nav = '';
  if (prev) nav += '<a href="#" style="color:#7c3aed;text-decoration:none;font-size:0.82rem;">← ' + _esc(prev) + '</a>';
  if (prev && nxt) nav += '<span style="margin:0 8px;color:#d1d5db;">|</span>';
  if (nxt) nav += '<a href="#" style="color:#7c3aed;text-decoration:none;font-size:0.82rem;">' + _esc(nxt) + ' →</a>';
  var k = b.series_id ? _esc(String(b.series_id)) : 'article_series_nav';
  return '<div data-cb="node" data-key="' + k + '" style="border:1px solid #ede9fe;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:14px 18px;background:#faf5ff;margin:1.5rem 0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
    '<div style="font-weight:600;color:#7c3aed;font-size:0.85rem;">📚 <a href="' + _esc(url) + '" style="color:#7c3aed;text-decoration:none;">' + _esc(title) + '</a></div>' +
    '<div>' + nav + '</div></div>';
};

_RENDERERS['post_metadata_bar'] = function(b) {
  var parts = [];
  if (b.author) parts.push('<span style="font-weight:600;color:#374151;">✍️ ' + _esc(b.author) + '</span>');
  if (b.date) parts.push('<span style="color:var(--muted,#5f6368);">📅 ' + _esc(b.date) + '</span>');
  if (b.readTime) parts.push('<span style="color:var(--muted,#5f6368);">⏱️ ' + _esc(String(b.readTime)) + ' min read</span>');
  var inner = parts.join(' <span style="color:#e5e7eb;margin:0 8px;">|</span> ');
  return '<div data-cb="node" data-key="' + _ckey(b.date, 'post_metadata_bar') + '" style="display:flex;align-items:center;gap:8px;font-size:0.82rem;padding:8px 12px;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);border:1px solid #f1f1f1;border:1px solid var(--a2ui-border-soft,#f1f1f1);border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);margin:1rem 0;flex-wrap:wrap;">' + inner + '</div>';
};

_RENDERERS['author_bio_card'] = function(b) {
  var name = b.name || '';
  var bio = b.bio || '';
  var avatar = b.image || b.avatar_url || b.avatar || '';
  var links = b.links || {};
  var avatarHtml = avatar ? '<img src="' + _esc(avatar) + '" alt="' + _esc(name) + '" style="width:56px;height:56px;border-radius:50%;object-fit:cover;flex-shrink:0;">' :
    '<div style="width:56px;height:56px;border-radius:50%;background:#e5e7eb;display:flex;align-items:center;justify-content:center;font-size:1.4rem;flex-shrink:0;">👤</div>';
  var linksHtml = Object.keys(links).map(function(k){ return '<a href="' + _esc(links[k]) + '" target="_blank" rel="noopener" style="font-size:0.78rem;color:var(--muted,#5f6368);text-decoration:none;margin-right:10px;">' + _esc(k) + '</a>'; }).join('');
  var k = b.name ? _esc(String(b.name)) : 'author_bio_card';
  return '<div data-cb="node" data-key="' + k + '" style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:18px 22px;display:flex;gap:16px;align-items:flex-start;margin:1.5rem 0;">' +
    avatarHtml + '<div>' +
    '<div style="font-weight:700;color:#111827;margin-bottom:4px;">' + _esc(name) + '</div>' +
    '<p style="margin:0 0 8px;font-size:0.85rem;color:var(--muted,#5f6368);line-height:1.5;">' + _markdownToHtml(bio) + '</p>' +
    (linksHtml ? '<div>' + linksHtml + '</div>' : '') + '</div></div>';
};

_RENDERERS['related_posts_grid'] = function(b) {
  var posts = b.posts || [];
  var cards = posts.map(function(p){
    var topicHtml = p.topic ? '<div style="font-size:0.7rem;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#7c3aed;margin-bottom:4px;">' + _esc(p.topic) + '</div>' : '';
    return '<a href="' + _esc(p.url||'#') + '" style="display:block;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:14px 16px;text-decoration:none;">' +
      topicHtml + '<div style="font-size:0.88rem;font-weight:600;color:#111827;line-height:1.4;">' + _esc(p.title||'') + '</div></a>';
  }).join('');
  return '<div style="margin:1.5rem 0;"><div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:var(--muted,#5f6368);margin-bottom:10px;">Related reading</div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;">' + cards + '</div></div>';
};

_RENDERERS['series_overview_card'] = function(b) {
  var name = b.series_name || b.name || '';
  var parts = b.parts || [];
  var items = parts.map(function(p, i){
    var bg = p.current ? '#7c3aed' : '#f3f4f6';
    var color = p.current ? '#fff' : '#6b7280';
    var textStyle = p.current ? 'font-weight:700;color:#7c3aed;' : 'color:#374151;';
    return '<a href="' + _esc(p.url||'#') + '" style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #f1f1f1;border-bottom:1px solid var(--a2ui-border-soft,#f1f1f1);text-decoration:none;">' +
      '<span style="width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:0.7rem;font-weight:700;flex-shrink:0;background:' + bg + ';color:' + color + ';">' + (i+1) + '</span>' +
      '<span style="font-size:0.85rem;' + textStyle + '">' + _esc(p.title||'') + '</span></a>';
  }).join('');
  return '<div style="border:1px solid #ede9fe;border-radius:10px;padding:16px 20px;background:#faf5ff;margin:1.2rem 0;">' +
    '<div style="font-weight:700;color:#7c3aed;margin-bottom:10px;">📖 ' + _esc(name) + '</div>' + items + '</div>';
};

_RENDERERS['reaction_group'] = function(b) {
  var emojisMap = {thumbs_up:'👍',heart:'❤️',rocket:'🚀',mind_blown:'🤯'};
  var enabled = b.enabled_emojis || Object.keys(emojisMap);
  var btns = enabled.filter(function(e){ return emojisMap[e]; }).map(function(e){
    return '<button onclick="var s=this.querySelector(\'span\');s.textContent=String(parseInt(s.textContent)+1);" style="display:inline-flex;align-items:center;gap:4px;padding:6px 12px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:100px;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);cursor:pointer;font-size:0.88rem;">' +
      emojisMap[e] + ' <span style="font-size:0.78rem;color:var(--muted,#5f6368);">0</span></button>';
  }).join('');
  return '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:1rem 0;">' + btns + '</div>';
};

_RENDERERS['share_quote'] = function(b) {
  var text = String(b.text || b.quote || '');
  var author = String(b.author || '');
  var url = String(b.url || '');
  // percent-encode every query value: a raw & or # in the quote would end the text= parameter
  var tw_url = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text.substring(0, 240) + (author ? ' \u2014 ' + author : ''));
  if (url) {
    tw_url += '&url=' + encodeURIComponent(url);
  }
  return '<blockquote data-cb="node" data-key="' + _ckey(b.author, 'share_quote') + '" style="border:1.5px solid #0a71b1;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:14px 18px;' +
    'margin:1.5rem 0;background:#e8f5fd;">' +
    '<p style="font-style:italic;font-size:0.95rem;color:#14171a;margin:0 0 10px;">' +
    '"' + _esc(text) + '"</p>' +
    (author ? '<div style="font-size:0.8rem;color:#0a71b1;font-weight:600;margin:0 0 10px;">\u2014 ' + _esc(author) + '</div>' : '') +
    '<a href="' + _esc(tw_url) + '" target="_blank" rel="noopener" ' +
    'style="font-size:0.82rem;color:#0a71b1;text-decoration:none;font-weight:700;">\uD83D\uDC26 Tweet this</a>' +
    '</blockquote>';
};

function _follow_cta_icon(k) {
  var l = String(k || '').toLowerCase();
  if (l === 'twitter' || l === 'x') return '🐦';
  if (l === 'github') return '🐙';
  if (l === 'linkedin') return '💼';
  if (l === 'bluesky') return '🦋';
  if (l === 'mastodon') return '🐘';
  if (l === 'youtube') return '▶';
  return '→';
}

_RENDERERS['follow_cta'] = function(b) {
  var msg = _textLoose(b.message);
  if (!msg) msg = _textLoose(b.text);
  if (!msg) msg = 'Follow for more';

  var btns = [];
  var links = b.platform_links;
  if (links && typeof links === 'object' && !Array.isArray(links)) {
    var keys = Object.keys(links);
    for (var i = 0; i < keys.length && btns.length < 12; i++) {
      var k = keys[i];
      var rawVal = links[k];
      if (typeof rawVal !== 'string') continue;
      var safeUrl = _hrefIsSafe(rawVal);
      if (!safeUrl) continue;
      var icon = _follow_cta_icon(k);
      btns.push('<a href="' + _esc(safeUrl) + '" target="_blank" rel="noopener noreferrer" ' +
        'style="display:inline-flex;align-items:center;gap:6px;padding:7px 16px;background:#1a73e8;' +
        'color:#fff;border-radius:100px;text-decoration:none;font-size:0.83rem;font-weight:700;white-space:nowrap;">' +
        icon + ' ' + _esc(k) + '</a>');
    }
  }

  if (btns.length === 0) {
    var oldUrl = typeof b.url === 'string' ? _hrefIsSafe(b.url) : '';
    if (oldUrl) {
      var oldLabel = _textLoose(b.label) || 'Follow';
      var oldPlat = _textLoose(b.platform);
      var oldIcon = _follow_cta_icon(oldPlat);
      btns.push('<a href="' + _esc(oldUrl) + '" target="_blank" rel="noopener noreferrer" ' +
        'style="display:inline-flex;align-items:center;gap:6px;padding:7px 16px;background:#1a73e8;' +
        'color:#fff;border-radius:100px;text-decoration:none;font-size:0.83rem;font-weight:700;white-space:nowrap;">' +
        oldIcon + ' ' + _esc(oldLabel) + '</a>');
    }
  }

  return '<div data-cb="node" data-key="' + _ckey(b.message, 'follow_cta') + '" ' +
    'style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:14px 18px;' +
    'display:flex;align-items:center;justify-content:space-between;gap:12px;margin:1rem 0;flex-wrap:wrap;">' +
    '<span style="font-size:0.88rem;color:#374151;">' + _md_inline(msg) + '</span>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + btns.join('') + '</div></div>';
};

_RENDERERS['follow_button'] = function(b) {
  var handle = b.target_handle || '';
  var platform = b.platform || 'twitter';
  var urls = {twitter:'https://twitter.com/'+handle, github:'https://github.com/'+handle, linkedin:'https://linkedin.com/in/'+handle};
  var url = urls[platform] || '#';
  return '<a href="' + _esc(url) + '" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:6px;padding:8px 18px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);font-size:0.85rem;font-weight:600;color:#374151;text-decoration:none;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);">Follow @' + _esc(handle) + '</a>';
};

_RENDERERS['notification_badge'] = function(b) {
  var text = b.text || '';
  var color = b.color || '#e71414';
  return '<div data-cb="node" data-key="' + _ckey(b.text, 'notification_badge') + '" style="position:relative;display:inline-block;padding:8px;background:#f3f4f6;border-radius:8px;">' +
    '<svg aria-hidden="true" style="width:24px;height:24px;color:#4b5563;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"></path></svg>' +
    '<span style="position:absolute;top:0;right:0;transform:translate(25%,-25%);background:' + color + ';color:#fff;font-size:0.7rem;font-weight:700;border-radius:9999px;padding:2px 6px;line-height:1;min-width:16px;text-align:center;box-shadow:0 0 0 2px #fff;">' + _esc(String(text)) + '</span></div>';
};

_RENDERERS['expandable_list'] = function(b) {
  function renderNode(node) {
    var text = node.text || '';
    var children = node.children || [];
    if (children.length) {
      var childHtml = children.map(function(c){ return '<div style="margin-left:16px;">' + renderNode(c) + '</div>'; }).join('');
      return '<details style="margin:4px 0;font-size:0.9rem;"><summary style="cursor:pointer;font-weight:500;color:#1f2937;list-style:none;"><span style="margin-right:4px;">▶</span>' + _esc(text) + '</summary><div style="padding-left:12px;border-left:1px dashed #d1d5db;margin-top:2px;">' + childHtml + '</div></details>';
    }
    return '<div style="margin:4px 0;color:#4b5563;font-size:0.9rem;padding-left:14px;">• ' + _esc(text) + '</div>';
  }
  var items = b.items || [];
  var inner = items.map(renderNode).join('');
  return '<div style="padding:12px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);background:#ffffff;background:var(--a2ui-surface,#ffffff);margin:1rem 0;">' + inner + '</div>';
};

_RENDERERS['poll_block'] = function(b) {
  var question = b.question || 'Question';
  var options = b.options || [];
  var totalVotes = options.reduce(function(sum, o){ return sum + (o.votes||0); }, 0) || 1;
  var optsHtml = options.map(function(opt){
    var pct = ((opt.votes||0) / totalVotes * 100).toFixed(1);
    var k = opt.id || opt.text || '';
    return '<div data-cb="bar" data-key="' + _esc(String(k)) + '" style="margin-bottom:12px;">' +
      '<div style="display:flex;justify-content:space-between;font-size:0.85rem;font-weight:500;color:#374151;margin-bottom:4px;">' +
      '<span data-cb="label" data-key="' + _esc(String(k)) + '">' + _esc(opt.text||'') + '</span><span>' + _esc(opt.votes||0) + ' votes (' + pct + '%)</span></div>' +
      '<div style="height:24px;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);overflow:hidden;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);">' +
      '<div style="width:' + pct + '%;height:100%;background:#7c3aed;opacity:0.15;border-radius:5px;"></div></div></div>';
  }).join('');
  return '<div style="padding:16px;border:1px solid #ede9fe;border-radius:12px;background:#fff;margin:1.2rem 0;">' +
    '<h4 style="margin:0 0 16px;font-size:1rem;font-weight:700;color:#111827;">📊 ' + _esc(question) + '</h4>' + optsHtml + '</div>';
};

_RENDERERS['abbr_tooltip'] = function(b) {
  var text = b.text || '';
  var title = b.title || b.definition || '';
  return '<abbr data-cb="node" data-key="' + _ckey(b.text, 'abbr_tooltip') + '" title="' + _esc(title) + '" style="text-decoration:underline dotted #7c3aed;text-underline-offset:4px;cursor:help;font-weight:600;color:#4338ca;">' + _esc(text) + '</abbr>';
};

_RENDERERS['copy_to_clipboard'] = function(b) {
  var text = b.text || '';
  var val = _esc(_jsJson(String(b.value || text)));
  return '<span style="display:inline-flex;align-items:center;gap:6px;background:#f3f4f6;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);padding:4px 10px;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);font-family:monospace;font-size:0.85rem;color:#1f2937;">' +
    '<span>' + _esc(text) + '</span>' +
    '<button aria-label="Copy to clipboard" onclick="navigator.clipboard.writeText(' + val + ');this.textContent=\'✓\';setTimeout(function(){this.textContent=\'📋\';}.bind(this),1000)" style="border:none;background:none;cursor:pointer;font-size:0.85rem;padding:0;">📋</button></span>';
};

_RENDERERS['copy_code_button'] = function(b) {
  var text = _esc(_jsJson(String(b.text_to_copy || '')));
  return '<div style="display:inline-block;margin:0.5rem 0;"><button onclick="navigator.clipboard.writeText(' + text + ')" style="display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border:1px solid #d1d5db;border-radius:6px;background:#f9fafb;cursor:pointer;font-size:0.82rem;color:#374151;">' +
    '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25Z"/><path d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z"/></svg>Copy</button></div>';
};

_RENDERERS['log_output'] = function(b) {
  var logs = (b.logs||'').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return '<div data-cb="node" data-key="' + _ckey(undefined, 'log_output') + '" style="background:#0d1117;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:14px 18px;margin:1.2rem 0;max-height:300px;overflow-y:auto;">' +
    '<pre style="margin:0;font-family:monospace;font-size:0.78rem;color:#656e7d;white-space:pre-wrap;word-break:break-all;">' + logs + '</pre></div>';
};

_RENDERERS['json_tree_viewer'] = function(b) {
  if (!b || typeof b !== 'object') b = {};
  var raw = (b.data !== undefined && b.data !== null) ? b.data : ((b.payload !== undefined && b.payload !== null) ? b.payload : b.json);
  var pretty = '';
  if (typeof raw === 'string') {
    var truncated = raw.length > 200000 ? raw.substring(0, 200000) : raw;
    try {
      var parsed = JSON.parse(truncated);
      pretty = JSON.stringify(parsed, null, 2);
    } catch (e) {
      pretty = truncated;
    }
  } else if (raw !== null && typeof raw === 'object') {
    try {
      pretty = JSON.stringify(raw, null, 2);
    } catch (e) {
      pretty = String(raw);
    }
  } else if (raw !== undefined && raw !== null) {
    pretty = String(raw);
  }

  var title = (typeof b.title === 'string' && b.title) ? b.title : 'JSON';
  var escaped = _esc(pretty);

  return '<div style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;margin:1rem 0;">' +
    '<div style="padding:8px 12px;background:#1e1e2e;border-bottom:1px solid #313244;' +
    'font-size:0.78rem;color:#89dceb;font-family:monospace;font-weight:600;">' + _esc(title) + '</div>' +
    '<pre style="margin:0;padding:14px;background:#1e1e2e;color:#cdd6f4;' +
    'overflow-x:auto;font-size:0.82rem;max-height:360px;"><code>' + escaped + '</code></pre></div>';
};

_RENDERERS['star_rating_input'] = function(b) {
  var uid = Math.random().toString(36).substr(2,6);
  var name = b.name || 'rating';
  var maxS = parseInt(b.max_stars || 5);
  var initial = parseInt(b.initial_rating || 0);
  var label = b.label || '';
  var inputs = '';
  var labels = '';
  for (var i = maxS; i >= 1; i--) {
    inputs += '<input type="radio" id="sr' + uid + '_' + i + '" name="sr' + uid + '" aria-label="' + i + ' star' + (i>1?'s':'') + '" value="' + i + '"' + (i===initial?' checked':'') + ' style="display:none;">';
    labels += '<label for="sr' + uid + '_' + i + '" title="' + i + ' star' + (i>1?'s':'') + '" style="font-size:1.7rem;cursor:pointer;color:#d1d5db;transition:color .1s;">★</label>';
  }
  return '<style>.sr' + uid + ' input:checked~label,.sr' + uid + ' label:hover,.sr' + uid + ' label:hover~label{color:#facc15;}.sr' + uid + ':has(input:focus-visible){outline:2px solid #4f46e5;outline-offset:2px;}</style>' +
    '<div style="margin:1rem 0;">' +
    (label ? '<div style="font-size:0.83rem;font-weight:600;color:#3c4043;margin-bottom:6px;">' + _esc(label) + '</div>' : '') +
    '<div class="sr' + uid + '" style="display:flex;flex-direction:row-reverse;justify-content:flex-end;gap:2px;">' + inputs + labels + '</div></div>';
};

_RENDERERS['segmented_control'] = function(b) {
  var uid = Math.random().toString(36).substr(2,6);
  var options = b.options || [];
  var selected = b.selected_value || b.selected || '';
  var name = _esc(b.name || 'seg');
  var label = b.label || '';
  var norm = options.map(function(o){ var v = typeof o === 'string' ? o : (o && typeof o === 'object' ? o.value : ''), l = typeof o === 'string' ? o : (o && typeof o === 'object' ? o.label : ''); return {value: _esc(v == null ? '' : String(v)), label: _esc(l == null ? '' : String(l))}; });
  if (!selected && norm.length) selected = norm[0].value;
  var items = norm.map(function(o){
    return '<input type="radio" id="sgc' + uid + '_' + o.value + '" name="' + name + '_' + uid + '" value="' + _esc(o.value) + '"' + (o.value===selected?' checked':'') + ' style="position:absolute;opacity:0;width:1px;height:1px;margin:0;">' +
      '<label for="sgc' + uid + '_' + o.value + '" style="padding:7px 16px;font-size:0.85rem;font-weight:500;cursor:pointer;color:#5f6368;border-right:1px solid #dadce0;white-space:nowrap;">' + _esc(o.label) + '</label>';
  }).join('');
  return '<style>.sgc' + uid + ' input:checked+label{background:#e8f0fe;color:#1558b4;font-weight:600;}</style>' +
    '<div style="margin:1rem 0;">' +
    (label ? '<div style="font-size:0.83rem;font-weight:600;color:#3c4043;margin-bottom:6px;">' + _esc(label) + '</div>' : '') +
    '<div class="sgc' + uid + '" style="display:inline-flex;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;background:#ffffff;background:var(--a2ui-surface,#ffffff);">' + items + '</div></div>';
};

_RENDERERS['zoomable_image'] = function(b) {
  var uid = Math.random().toString(36).substr(2,6);
  var url = b.image_url || b.url || '';
  var alt = b.alt_text || b.alt || '';
  var factor = _safeNum(b.zoom_factor, 0) || 1.5;
  return '<style>.zi' + uid + '{overflow:hidden;border-radius:10px;cursor:zoom-in;border:1px solid #e5e7eb;}.zi' + uid + ' img{width:100%;display:block;transition:transform .4s ease;}.zi' + uid + ':hover img{transform:scale(' + factor + ');}</style>' +
    '<div data-cb="node" data-key="' + _ckey(b.image_url, 'zoomable_image') + '" style="margin:1rem 0;"><div class="zi' + uid + '"><img src="' + _esc(url) + '" alt="' + _esc(alt) + '"></div>' +
    '<div style="font-size:0.75rem;color:var(--muted,#5f6368);text-align:center;margin-top:4px;">Hover to zoom</div></div>';
};

_RENDERERS['custom_checkbox_group'] = function(b) {
  var uid = Math.random().toString(36).substr(2,6);
  var label = b.group_label || b.label || '';
  var name = b.name || 'chk';
  var options = b.options || b.items || [];
  var checkSvg = '<svg aria-hidden="true" width="11" height="9" viewBox="0 0 11 9" fill="none"><polyline points="1,4.5 4,8 10,1" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var items = options.map(function(opt, i){
    var val = opt.value || opt.label || '';
    var lbl = opt.label || val;
    var checked = opt.is_checked || opt.checked ? ' checked' : '';
    var cid = 'ccg' + uid + '_' + i;
    return '<div><input type="checkbox" id="' + cid + '" name="' + _esc(name) + '" value="' + _esc(val) + '"' + checked + ' style="position:absolute;opacity:0;width:1px;height:1px;margin:0;">' +
      '<label for="' + cid + '" style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:10px 14px;border:1px solid #e5e7eb;border-radius:8px;background:#fff;font-size:0.88rem;color:#374151;">' +
      '<span class="box' + uid + '" style="width:18px;height:18px;border:2px solid #dadce0;border-radius:4px;flex-shrink:0;display:flex;align-items:center;justify-content:center;">' + checkSvg + '</span>' + _esc(lbl) + '</label></div>';
  }).join('');
  return '<style>.ccg' + uid + ' input:focus-visible+label{outline:2px solid #4f46e5;outline-offset:2px;}.ccg' + uid + ' input:checked+label{border-color:#1a73e8;background:#f0f4ff;color:#1a73e8;}.ccg' + uid + ' input:checked+label .box' + uid + '{border-color:#1a73e8;background:#1a73e8;}</style>' +
    '<div class="ccg' + uid + '" style="margin:1rem 0;">' +
    (label ? '<div style="font-size:0.83rem;font-weight:600;color:var(--a2ui-ink,#3c4043);margin-bottom:8px;">' + _esc(label) + '</div>' : '') +
    '<div style="display:flex;flex-direction:column;gap:6px;">' + items + '</div></div>';
};

_RENDERERS['css_slide_panel'] = function(b) {
  var trigger = b.trigger_text || 'Open panel';
  var blocks = b.blocks || [];
  var content = '';
  blocks.forEach(function(blk){ var fn = _RENDERERS[blk.component||blk.type]; if(fn) content += fn(blk); });
  if (!content && b.content) content = '<p>' + _markdownToHtml(b.content) + '</p>';
  return '<div style="margin:1rem 0;display:flex;gap:12px;align-items:flex-start;">' +
    '<button style="padding:8px 14px;background:#374151;color:#fff;border:none;border-radius:6px;font-size:0.82rem;cursor:pointer;white-space:nowrap;">' + _esc(trigger) + ' →</button>' +
    '<div style="flex:1;padding:12px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);background:#ffffff;background:var(--a2ui-surface,#ffffff);border-left:3px solid #374151;font-size:0.85rem;">' + content + '</div></div>';
};

// a star filled to its own fraction: 4.3 stars is never drawn as 4 or as 5
function _partStar(frac, on, off, size) {
  return '<span aria-hidden="true" style="position:relative;display:inline-block;color:' + off + ';' + size + '">★<span style="position:absolute;left:0;top:0;overflow:hidden;width:' + Math.round(frac * 100) + '%;color:' + on + ';">★</span></span>';
}

_RENDERERS['testimonial_card'] = function(b) {
  var text = b.text || b.quote || '';
  var authorName = b.author_name || b.author || '';
  var authorTitle = b.author_title || b.company || b.role || '';
  var avatarUrl = b.author_avatar_url || b.avatar || '';
  var rating = Math.min(5, Math.max(0, _numLoose(b.rating) || 0));
  var starsHtml = '';
  if (rating) {
    for (var si = 1; si <= 5; si++) starsHtml += si <= rating ? '<span style="color:#facc15;font-size:1rem;">★</span>' : si - 1 < rating ? _partStar(rating - si + 1, '#facc15', '#d1d5db', 'font-size:1rem;') : '<span style="color:#d1d5db;font-size:1rem;">★</span>';
    starsHtml = '<div style="margin-bottom:12px;">' + starsHtml + '</div>';
  }
  var avatarHtml = avatarUrl ? '<img src="' + _esc(avatarUrl) + '" alt="' + _esc(authorName) + '" style="width:40px;height:40px;border-radius:50%;object-fit:cover;flex-shrink:0;">' :
    (authorName ? '<div style="width:40px;height:40px;border-radius:50%;background:#e8f0fe;display:flex;align-items:center;justify-content:center;font-size:1rem;font-weight:700;color:#1a73e8;flex-shrink:0;">' + _esc(authorName[0]) + '</div>' : '');
  return '<div data-cb="node" data-key="' + _ckey(b.author_name, 'testimonial_card') + '" style="margin:1rem 0;background:#ffffff;background:var(--a2ui-surface,#ffffff);border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:20px 22px;">' +
    starsHtml +
    '<blockquote style="margin:0 0 16px;font-size:0.93rem;color:#374151;line-height:1.65;font-style:italic;">&ldquo;' + _esc(text) + '&rdquo;</blockquote>' +
    '<div style="display:flex;align-items:center;gap:10px;">' + avatarHtml +
    '<div><div style="font-size:0.87rem;font-weight:700;color:#111827;">' + _esc(authorName) + '</div>' +
    (authorTitle ? '<div style="font-size:0.78rem;color:var(--muted,#5f6368);">' + _esc(authorTitle) + '</div>' : '') + '</div></div></div>';
};

function _srd_format_commas(n) {
  var s = String(n);
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

_RENDERERS['star_rating_display'] = function(b) {
  var rawRating = _numLoose(b.rating != null ? b.rating : b.value);
  var rating = rawRating !== null ? rawRating : 0;

  var rawMax = _numLoose(b.max_rating != null ? b.max_rating : b.max);
  var maxRating = rawMax !== null ? Math.floor(rawMax) : 5;
  if (maxRating < 1) maxRating = 1;
  if (maxRating > 10) maxRating = 10;

  if (rating < 0) rating = 0;
  if (rating > maxRating) rating = maxRating;

  var full = Math.floor(rating);
  var half = rating > full ? 1 : 0;
  var empty = maxRating - full - half;

  var stars = '';
  for (var i = 0; i < full; i++) {
    stars += '<span style="color:#facc15;font-size:1.2rem;">★</span>';
  }
  if (half) {
    stars += _partStar(rating - full, '#facc15', '#d1d5db', 'font-size:1.2rem;');
  }
  for (var j = 0; j < empty; j++) {
    stars += '<span style="color:#d1d5db;font-size:1.2rem;">★</span>';
  }

  var dispRatingNum = Math.floor(rating * 10 + 0.5) / 10;
  var dispRating = dispRatingNum.toFixed(1);

  var rawReviews = _numLoose(b.review_count != null ? b.review_count : (b.count != null ? b.count : b.reviews));
  var reviewCount = (rawReviews !== null && rawReviews > 0) ? Math.floor(Math.min(rawReviews, 1e15)) : 0;

  var countHtml = reviewCount > 0 ? '<span style="font-size:0.82rem;color:#6b7280;margin-left:6px;">(' + _srd_format_commas(reviewCount) + ' reviews)</span>' : '';

  var labelText = _textLoose(b.label);
  var labelHtml = labelText ? '<span style="font-size:0.84rem;color:var(--muted,#5f6368);margin-left:6px;">' + _esc(labelText) + '</span>' : '';

  var ariaLabel = 'Rated ' + dispRating + ' out of ' + maxRating;
  if (reviewCount > 0) {
    ariaLabel += ' by ' + _srd_format_commas(reviewCount) + ' reviews';
  }

  return '<div data-cb="node" data-key="' + _ckey(b.rating, 'star_rating_display') + '" role="img" aria-label="' + _esc(ariaLabel) + '" style="margin:0.5rem 0;display:flex;align-items:center;gap:4px;">' +
    '<span aria-hidden="true">' + stars + '</span>' +
    '<span style="font-size:0.93rem;font-weight:600;color:#374151;margin-left:4px;">' + dispRating + '</span>' +
    countHtml + labelHtml + '</div>';
};

_RENDERERS['code_diff'] = function(b) {
  var oldCode = b.old_code !== undefined ? b.old_code : (b.old_text || '');
  var newCode = b.new_code !== undefined ? b.new_code : (b.new_text || '');
  var label = b.label || '';
  var language = b.language || '';
  var showLn = b.show_line_numbers !== false;

  var oldLines = oldCode ? oldCode.split('\n') : [];
  var newLines = newCode ? newCode.split('\n') : [];

  var rows = [];
  var oldLn = 0;
  var newLn = 0;

  var maxLen = Math.max(oldLines.length, newLines.length);
  for (var i = 0; i < maxLen; i++) {
    var hasOld = i < oldLines.length;
    var hasNew = i < newLines.length;
    if (hasOld && hasNew && oldLines[i] === newLines[i]) {
      oldLn++;
      newLn++;
      var text = _esc(oldLines[i]);
      var ln = showLn ? '<span style="min-width:28px;display:inline-block;color:#374151;user-select:none;padding-right:10px;">' + newLn + '</span>' : '';
      rows.push('<div style="padding:1px 14px;display:flex;">' + ln + '<span style="color:#94a3b8;white-space:pre;flex:1;">' + text + '</span></div>');
    } else {
      if (hasOld) {
        oldLn++;
        var textOld = _esc(oldLines[i]);
        var lnOld = showLn ? '<span style="min-width:28px;display:inline-block;color:#7f1d1d;user-select:none;padding-right:10px;">' + oldLn + '</span>' : '';
        rows.push('<div style="padding:1px 14px;display:flex;background:#7f1d1d2a;border-left:3px solid #ef4444;">' + lnOld + '<span style="color:#fca5a5;white-space:pre;flex:1;">- ' + textOld + '</span></div>');
      }
      if (hasNew) {
        newLn++;
        var textNew = _esc(newLines[i]);
        var lnNew = showLn ? '<span style="min-width:28px;display:inline-block;color:#064e3b;user-select:none;padding-right:10px;">' + newLn + '</span>' : '';
        rows.push('<div style="padding:1px 14px;display:flex;background:#0640261f;border-left:3px solid #34d399;">' + lnNew + '<span style="color:#6ee7b7;white-space:pre;flex:1;">+ ' + textNew + '</span></div>');
      }
    }
  }

  var header = '';
  if (label || language) {
    var lbl  = label ? ('<span style="font-size:13px;font-weight:600;color:#94a3b8;">' + _esc(label) + '</span>') : '';
    var lang = language ? ('<span style="font-size:11px;color:#64748b;background:#1e293b;padding:2px 8px;border-radius:4px;">' + _esc(language) + '</span>') : '';
    header = '<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid #1e293b;">' + lbl + lang + '</div>';
  }

  var key = (typeof _ckey === 'function') ? _ckey(b.label, 'code_diff') : _esc(b.label || 'code_diff');

  return '<div data-cb="node" data-key="' + key + '" style="background:#0a0f1d;border:1px solid #1e293b;border-radius:12px;'
    + 'margin:1rem 0;overflow:hidden;font-family:\'JetBrains Mono\',monospace;font-size:0.82rem;">'
    + header + '<div style="padding:6px 0;">' + rows.join('') + '</div></div>';
};

_RENDERERS['flip_card'] = function(b) {
  var uid = _payloadUid(b);
  var height = (typeof b.height === 'string' && /^[0-9]{2,3}(\.[0-9]+)?(px|rem|em|vh)$/.test(b.height)) ? b.height : '220px';
  var accent = (typeof b.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.accent)) ? b.accent : '#4f46e5';
  var frontBg = _safe_css(b.front_bg, 'var(--bg)');
  var backBg  = _safe_css(b.back_bg, accent);

  var frontHtml = '';
  if (typeof b.front_content === 'string' && b.front_content) {
    frontHtml = '<p style="margin:0">' + _md_inline(b.front_content) + '</p>';
  } else if (Array.isArray(b.front_blocks) && b.front_blocks.length) {
    b.front_blocks.forEach(function(blk) {
      if (blk && typeof blk === 'object') {
        var key = blk.component || blk.type; var fn = Object.prototype.hasOwnProperty.call(_RENDERERS, key) ? _RENDERERS[key] : null;
        if (fn) frontHtml += fn(blk);
      }
    });
  } else if (typeof b.front === 'string' && b.front) {
    frontHtml = '<p style="margin:0">' + _esc(b.front) + '</p>';
  }

  var backHtml = '';
  if (typeof b.back_content === 'string' && b.back_content) {
    backHtml = '<p style="margin:0">' + _md_inline(b.back_content) + '</p>';
  } else if (Array.isArray(b.back_blocks) && b.back_blocks.length) {
    b.back_blocks.forEach(function(blk) {
      if (blk && typeof blk === 'object') {
        var key = blk.component || blk.type; var fn = Object.prototype.hasOwnProperty.call(_RENDERERS, key) ? _RENDERERS[key] : null;
        if (fn) backHtml += fn(blk);
      }
    });
  } else if (typeof b.back === 'string' && b.back) {
    backHtml = '<p style="margin:0">' + _esc(b.back) + '</p>';
  }

  var hoverRule = b.trigger_on_hover === true ? '@media (hover:hover){#fco' + uid + ':hover #fci' + uid + '{transform:rotateY(180deg);}}' : '';

  return '<style>'
    + '#fco' + uid + '{perspective:1000px;margin:1.5rem 0;}'
    + '#fci' + uid + '{position:relative;width:100%;height:' + height + ';transform-style:preserve-3d;transform:rotateY(0deg);transition:transform 0.65s cubic-bezier(0.4,0.2,0.2,1);cursor:pointer;}'
    + '#fco' + uid + '.flp #fci' + uid + '{transform:rotateY(180deg);}'
    + '.fcf' + uid + ',.fcb' + uid + '{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:12px;padding:20px;box-sizing:border-box;overflow:hidden;}'
    + '.fcf' + uid + '{background:' + frontBg + ';border:2px solid ' + accent + '33;}'
    + '.fcb' + uid + '{background:' + backBg + ';color:#fff;transform:rotateY(180deg);}'
    + '.fcb' + uid + ' p{color:inherit;}'   // the global p{color:var(--muted)} made the back text grey on the accent (2.7:1)
    + '.fch' + uid + '{position:absolute;bottom:10px;right:14px;font-size:0.62rem;opacity:0.45;pointer-events:none;}'
    + hoverRule
    + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(null, 'flip_card') + '" id="fco' + uid + '" role="button" tabindex="0" aria-label="Flip card — press to reveal" onclick="this.classList.toggle(\'flp\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.classList.toggle(\'flp\');}">'
    + '<div id="fci' + uid + '">'
    + '<div class="fcf' + uid + '">' + frontHtml + '<span class="fch' + uid + '">tap to flip ↺</span></div>'
    + '<div class="fcb' + uid + '">' + backHtml  + '<span class="fch' + uid + '">tap to flip ↺</span></div>'
    + '</div></div>';
};

// World land outlines — Natural Earth 110m, RDP-simplified at 1.5°, coords ×10
// 46 rings, 543 pts, ~6KB. Format: [[lon10, lat10], ...]
var _GW = '[[[-452,-780],[-433,-800],[-542,-806],[-452,-780]],[[-1256,-735],[-1240,-739],[-1273,-735],[-1256,-735]],[[-990,-719],[-962,-725],[-1023,-719],[-990,-719]],[[-685,-710],[-750,-717],[-703,-689],[-685,-710]],[[-1800,-847],[-1431,-850],[-1536,-837],[-1529,-820],[-1568,-811],[-1464,-803],[-1584,-769],[-1449,-752],[-689,-730],[-673,-669],[-578,-633],[-657,-680],[-608,-737],[-772,-767],[-737,-779],[-780,-792],[-582,-832],[-286,-803],[-358,-783],[-69,-709],[386,-698],[545,-658],[689,-679],[679,-719],[699,-723],[880,-662],[1198,-673],[1351,-653],[1712,-717],[1636,-762],[1670,-788],[1598,-809],[1783,-845],[-1800,-847]],[[-678,-538],[-651,-547],[-692,-555],[-747,-528],[-678,-538]],[[1454,-408],[1483,-409],[1479,-432],[1460,-435],[1454,-408]],[[1730,-409],[1731,-439],[1667,-462],[1730,-409]],[[1746,-362],[1785,-377],[1752,-417],[1726,-345],[1746,-362]],[[501,-136],[471,-249],[440,-250],[444,-162],[492,-120],[501,-136]],[[1436,-138],[1531,-261],[1500,-374],[1406,-380],[1382,-344],[1368,-353],[1378,-329],[1360,-349],[1313,-315],[1150,-342],[1141,-218],[1209,-197],[1257,-142],[1296,-150],[1324,-111],[1365,-119],[1355,-150],[1402,-177],[1425,-107],[1436,-138]],[[1086,-68],[1157,-84],[1054,-69],[1086,-68]],[[1341,-12],[1355,-34],[1383,-17],[1446,-39],[1507,-106],[1447,-76],[1376,-84],[1379,-54],[1305,-9],[1341,-12]],[[1252,14],[1202,2],[1233,-6],[1215,-19],[1232,-53],[1210,-26],[1194,-54],[1200,6],[1252,14]],[[1058,-59],[953,55],[1038,1],[1058,-59]],[[1179,18],[1161,-40],[1102,-29],[1091,-5],[1167,69],[1192,54],[1179,18]],[[1264,84],[1254,56],[1219,72],[1254,98],[1264,84]],[[1185,93],[1172,84],[1195,114],[1185,93]],[[1213,185],[1241,125],[1201,150],[1213,185]],[[-726,199],[-683,186],[-745,183],[-726,199]],[[-797,228],[-742,203],[-850,219],[-797,228]],[[1410,371],[1358,335],[1310,339],[1302,314],[1294,333],[1357,355],[1414,414],[1410,371]],[[1439,442],[1455,433],[1400,416],[1420,456],[1439,442]],[[-561,507],[-531,467],[-593,476],[-561,507]],[[1436,507],[1447,490],[1421,460],[1422,542],[1436,507]],[[-68,523],[-100,518],[-97,539],[-67,552],[-68,523]],[[-30,586],[14,513],[-52,500],[-29,540],[-62,568],[-30,586]],[[-852,657],[-801,637],[-872,635],[-852,657]],[[-145,665],[-136,651],[-187,635],[-243,656],[-145,665]],[[-1800,690],[-1699,660],[-1730,643],[-1799,659],[1800,650],[1774,646],[1792,623],[1635,599],[1621,549],[1568,510],[1559,568],[1645,626],[1567,614],[1550,591],[1422,590],[1351,547],[1414,522],[1382,463],[1275,398],[1291,351],[1265,344],[1253,396],[1211,389],[1216,409],[1180,392],[1224,375],[1192,349],[1217,282],[1159,228],[1059,198],[1093,134],[1052,86],[1001,134],[992,92],[1042,13],[983,78],[972,169],[942,160],[914,228],[803,159],[775,80],[726,214],[705,209],[664,254],[574,257],[480,300],[518,240],[564,264],[598,223],[553,172],[435,126],[349,295],[339,276],[324,299],[427,117],[510,106],[392,-47],[408,-147],[348,-198],[355,-241],[282,-328],[196,-348],[118,-181],[137,-107],[88,-11],[94,37],[43,63],[-90,48],[-166,122],[-170,219],[-59,358],[95,374],[103,338],[191,303],[215,328],[338,310],[362,367],[276,367],[262,395],[417,420],[367,452],[391,473],[339,444],[307,466],[277,426],[288,411],[226,403],[240,377],[225,364],[195,417],[131,457],[126,441],[185,402],[161,380],[89,444],[31,431],[-21,367],[-89,369],[-94,430],[-14,440],[-46,487],[81,535],[85,571],[106,577],[109,540],[197,544],[216,574],[241,570],[233,592],[291,600],[213,607],[215,632],[254,651],[222,657],[178,627],[188,601],[159,561],[129,554],[104,595],[57,586],[59,626],[245,710],[411,675],[332,666],[370,639],[440,661],[435,686],[463,667],[606,699],[685,681],[667,710],[726,728],[724,662],[751,678],[731,714],[747,728],[815,717],[805,736],[1044,777],[1141,758],[1094,742],[1270,736],[1313,708],[1405,728],[1609,694],[1786,694]],[[-905,695],[-873,672],[-855,699],[-826,697],[-813,676],[-932,620],[-947,589],[-923,571],[-823,551],[-799,512],[-798,547],[-765,565],[-781,623],[-738,624],[-677,582],[-646,603],[-557,521],[-664,502],[-711,468],[-651,492],[-645,462],[-598,459],[-654,435],[-644,453],[-671,451],[-759,372],[-764,391],[-757,356],[-813,314],[-804,252],[-841,301],[-966,283],[-963,193],[-920,187],[-871,215],[-889,159],[-834,153],[-838,111],[-814,88],[-768,86],[-718,124],[-717,91],[-699,122],[-619,107],[-571,60],[-513,42],[-504,-1],[-400,-29],[-347,-73],[-409,-219],[-476,-249],[-538,-344],[-584,-339],[-568,-369],[-651,-411],[-635,-426],[-673,-456],[-660,-481],[-710,-538],[-749,-523],[-756,-466],[-727,-424],[-743,-432],[-702,-198],[-813,-61],[-809,-11],[-771,38],[-782,83],[-809,72],[-875,133],[-1035,183],[-1148,318],[-1094,232],[-1122,247],[-1244,403],[-1247,482],[-1226,471],[-1228,490],[-1341,581],[-1471,609],[-1517,592],[-1506,613],[-1648,544],[-1570,589],[-1620,587],[-1661,615],[-1608,648],[-1681,657],[-1617,661],[-1668,684],[-1566,714],[-1089,674],[-961,673],[-942,691],[-965,701],[-952,719],[-905,695]],[[-1142,731],[-1065,731],[-1010,700],[-1133,685],[-1173,700],[-1124,704],[-1194,716],[-1142,731]],[[-866,732],[-722,716],[-619,669],[-639,650],[-680,663],[-647,634],[-688,637],[-662,619],[-777,642],[-729,677],[-899,712],[-866,732]],[[-1004,738],[-967,717],[-1025,725],[-1004,738]],[[-932,728],[-960,734],[-905,739],[-932,728]],[[-1205,714],[-1259,719],[-1249,743],[-1155,735],[-1205,714]],[[-985,767],[-982,750],[-1025,756],[-985,767]],[[-1082,762],[-1057,755],[-1177,752],[-1082,762]],[[575,707],[515,720],[556,751],[689,765],[585,743],[554,724],[575,707]],[[-947,771],[-798,749],[-971,768],[-947,771]],[[183,797],[215,790],[159,768],[104,797],[183,797]],[[254,804],[274,801],[174,803],[254,804]],[[999,789],[912,803],[959,813],[999,789]],[[-870,797],[-908,782],[-967,802],[-870,797]],[[-685,831],[-619,826],[-769,793],[-754,785],[-806,762],[-895,765],[-850,775],[-880,784],[-851,793],[-869,803],[-818,805],[-916,819],[-685,831]],[[-271,835],[-208,827],[-319,822],[-122,813],[-200,802],[-177,801],[-197,788],[-185,770],[-217,766],[-194,743],[-248,723],[-218,707],[-264,702],[-223,701],[-398,655],[-434,601],[-516,636],[-540,672],[-509,699],[-547,696],[-514,706],[-558,717],[-586,755],[-733,780],[-626,818],[-271,835]]]';

_RENDERERS['image_with_caption'] = function(b) {
  var url = b.url || b.image_url || '';
  var alt = b.alt || b.alt_text || '';
  var caption = b.caption || b.text || '';
  // Schema declares `link_url` but this never used it (a real, if not test-visible,
  // field-contract drop -- URLs aren't counted as display text by the parity probe, so it
  // went unnoticed until read directly). 2026-09-27.
  var img = '<img src="' + _esc(url) + '" alt="' + _esc(alt) + '" style="max-width:100%;border-radius:8px;display:block;margin:0 auto;">';
  if (b.link_url) img = '<a href="' + _safeUrl(b.link_url) + '" target="_top">' + img + '</a>';
  return '<figure data-cb="node" data-key="' + _ckey(b.image_url, 'image_with_caption') + '" style="margin:1.2rem 0;text-align:center;">' + img +
    (caption ? '<figcaption style="font-size:0.82rem;color:var(--muted,#5f6368);margin-top:8px;font-style:italic;">' + _esc(caption) + '</figcaption>' : '') + '</figure>';
};

_RENDERERS['framed_screenshot'] = function(b) {
  if (!b || typeof b !== 'object') b = {};
  var rawUrl = typeof b.image_url === 'string' && b.image_url ? b.image_url : (typeof b.url === 'string' ? b.url : '');
  var imageUrl = _hrefIsSafe(rawUrl);

  var alt = typeof b.alt_text === 'string' && b.alt_text
    ? b.alt_text
    : (typeof b.alt === 'string' && b.alt ? b.alt : (typeof b.caption === 'string' && b.caption ? b.caption : 'Screenshot'));

  var device = typeof b.device_type === 'string' && b.device_type ? b.device_type : (typeof b.frame === 'string' ? b.frame : 'browser');
  if (device !== 'browser' && device !== 'phone' && device !== 'tablet' && device !== 'none') {
    device = 'browser';
  }

  var contentHtml = imageUrl
    ? '<img src="' + _esc(imageUrl) + '" alt="' + _esc(alt) + '" style="width:100%;display:block;">'
    : '<div style="padding:40px;background:#f3f4f6;color:var(--muted,#5f6368);text-align:center;">No image</div>';

  var frameHtml = '';
  if (device === 'phone') {
    frameHtml = '<div style="max-width:280px;margin:0 auto;border-radius:28px;border:8px solid #1f2937;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,0.15);">' + contentHtml + '</div>';
  } else if (device === 'tablet') {
    frameHtml = '<div style="max-width:520px;margin:0 auto;border-radius:16px;border:10px solid #1f2937;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,0.15);">' + contentHtml + '</div>';
  } else if (device === 'none') {
    frameHtml = '<div style="border-radius:10px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,0.1);">' + contentHtml + '</div>';
  } else {
    var chromeBar = '<div style="padding:8px 14px;background:#f3f4f6;border-bottom:1px solid #eaeaea;border-bottom:1px solid var(--asw-border,#eaeaea);display:flex;align-items:center;gap:6px;">' +
      '<span style="width:10px;height:10px;border-radius:50%;background:#ff5f56;display:inline-block;"></span>' +
      '<span style="width:10px;height:10px;border-radius:50%;background:#ffbd2e;display:inline-block;"></span>' +
      '<span style="width:10px;height:10px;border-radius:50%;background:#27c93f;display:inline-block;"></span>' +
      '</div>';
    frameHtml = '<div style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,0.08);">' + chromeBar + contentHtml + '</div>';
  }

  var captionHtml = (typeof b.caption === 'string' && b.caption)
    ? '<p style="font-size:0.8rem;text-align:center;color:var(--muted,#5f6368);margin:6px 0 0;">' + _esc(b.caption) + '</p>'
    : '';

  return '<div data-cb="node" data-key="' + _ckey(b.image_url, 'framed_screenshot') + '" style="margin:1.5rem 0;">' + frameHtml + captionHtml + '</div>';
};

_RENDERERS['video_thumbnail'] = function(b) {
  var url = b.url || b.thumbnail_url || '';
  var title = b.title || '';
  // Schema also declares `alt_text`, distinct from `title`; this only ever used `title`
  // as the img alt attribute, so a payload with a real alt_text lost that leaf
  // (surface-parity debt). 2026-09-27.
  var alt = b.alt_text || title;
  var link = b.video_url || b.link || '#';
  return '<a data-cb="node" data-key="' + _ckey(b.video_url, 'video_thumbnail') + '" href="' + _esc(link) + '" target="_blank" rel="noopener" style="display:block;position:relative;margin:1rem 0;border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;">' +
    (url ? '<img src="' + _esc(url) + '" alt="' + _esc(alt) + '" style="width:100%;display:block;">' : '<div style="width:100%;height:180px;background:#1e293b;display:flex;align-items:center;justify-content:center;"></div>') +
    '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;">' +
    '<div style="width:60px;height:60px;border-radius:50%;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;"><span style="color:#fff;font-size:1.5rem;margin-left:4px;">▶</span></div></div>' +
    (title ? '<div style="position:absolute;bottom:0;left:0;right:0;padding:8px 12px;background:linear-gradient(transparent,rgba(0,0,0,0.8));color:#fff;font-size:0.85rem;font-weight:600;">' + _esc(title) + '</div>' : '') + '</a>';
};

_RENDERERS['video_card'] = function(b) {
  var videoRaw = _firstText(b.video_url, b.url, b.link);
  var safeVideoUrl = _safe_href(videoRaw, ['https', 'http']);
  var thumbRaw = _firstText(b.thumbnail_url, b.thumbnail);
  var safeThumb = _safe_href(thumbRaw, ['https', 'http']);
  var title = _firstText(b.title);
  var desc = _firstText(b.description);
  var alt = _firstText(b.alt_text) || title;
  var duration = _firstText(b.duration);

  var ckVal = _ckey(b.video_url, 'video_card');

  var mediaInner = safeThumb
    ? '<img src="' + _esc(safeThumb) + '" alt="' + _esc(alt) + '" style="width:100%;height:180px;object-fit:cover;display:block;">'
    : '<div style="width:100%;height:180px;background:#1e293b;"></div>';

  var playOverlay = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;"><div style="width:48px;height:48px;border-radius:50%;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;"><span style="color:#fff;font-size:1.2rem;margin-left:4px;">▶</span></div></div>';
  var durationHtml = duration
    ? '<div style="position:absolute;bottom:8px;right:8px;background:rgba(0,0,0,0.8);color:#fff;font-size:0.72rem;padding:2px 6px;border-radius:3px;">' + _esc(duration) + '</div>'
    : '';

  var mediaHtml = safeVideoUrl
    ? '<a href="' + _esc(safeVideoUrl) + '" target="_blank" rel="noopener" aria-label="Play video: ' + _esc(title) + '" style="display:block;position:relative;">' + mediaInner + playOverlay + durationHtml + '</a>'
    : '<div style="display:block;position:relative;">' + mediaInner + playOverlay + durationHtml + '</div>';

  var titleHtml = title ? '<div style="font-size:0.9rem;font-weight:700;color:#111827;margin-bottom:4px;">' + _esc(title) + '</div>' : '';
  var descHtml = desc ? '<div style="font-size:0.82rem;color:#6b7280;">' + _esc(desc) + '</div>' : '';
  var textSection = (titleHtml || descHtml) ? '<div style="padding:12px 14px;">' + titleHtml + descHtml + '</div>' : '';

  return '<div data-cb="node" data-key="' + ckVal + '" style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;margin:1rem 0;">' +
    mediaHtml + textSection + '</div>';
};

_RENDERERS['audio_player'] = function(b) {
  var url = b.url || b.src_url || '';
  var title = b.title || b.label || '';
  return '<div style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:12px 16px;margin:1rem 0;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);">' +
    (title ? '<div style="font-size:0.85rem;font-weight:600;color:#374151;margin-bottom:8px;">🎵 ' + _esc(title) + '</div>' : '') +
    (url ? '<audio controls style="width:100%;"><source src="' + _esc(url) + '"></audio>' : '<div style="color:var(--muted,#5f6368);font-size:0.85rem;">No audio source</div>') + '</div>';
};

_RENDERERS['audio_link'] = function(b) {
  var url = b.url || '';
  var label = b.label || b.title || 'Audio file';
  var k = b.audio_url ? _esc(String(b.audio_url)) : 'audio_link';
  return '<a data-cb="node" data-key="' + k + '" href="' + _esc(url) + '" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);font-size:0.85rem;color:#374151;text-decoration:none;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);">🎵 ' + _esc(label) + '</a>';
};

_RENDERERS['pdf_preview'] = function(b) {
  if (!b || typeof b !== 'object') b = {};
  var rawPdf = typeof b.pdf_url === 'string' && b.pdf_url ? b.pdf_url : (typeof b.url === 'string' ? b.url : '');
  var pdfUrl = _hrefIsSafe(rawPdf);
  var rawThumb = typeof b.thumbnail_url === 'string' ? b.thumbnail_url : '';
  var thumbUrl = _hrefIsSafe(rawThumb);
  var title = typeof b.title === 'string' && b.title ? b.title : 'PDF Document';
  var altText = typeof b.alt_text === 'string' && b.alt_text ? b.alt_text : title;

  var mediaHtml = thumbUrl
    ? '<img src="' + _esc(thumbUrl) + '" alt="' + _esc(altText) + '" style="width:40px;height:48px;object-fit:cover;border-radius:4px;flex-shrink:0;" loading="lazy">'
    : '<div style="width:40px;height:48px;background:#e71414;border-radius:4px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:0.7rem;font-weight:700;flex-shrink:0;">PDF</div>';

  var subText = pdfUrl ? 'Click to open PDF' : 'No PDF URL provided';
  var textHtml = '<div><div style="font-size:0.9rem;font-weight:600;color:var(--a2ui-ink,#111827);">' + _esc(title) + '</div><div style="font-size:0.75rem;color:var(--muted,#5f6368);margin-top:2px;">' + subText + '</div></div>';

  var key = _ckey(rawPdf, 'pdf_preview');
  var baseStyle = 'display:flex;align-items:center;gap:12px;padding:14px 16px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);text-decoration:none;margin:1rem 0;';

  if (pdfUrl) {
    return '<a data-cb="node" data-key="' + key + '" href="' + _esc(pdfUrl) + '" target="_blank" rel="noopener noreferrer" style="' + baseStyle + '">' + mediaHtml + textHtml + '</a>';
  }
  return '<div data-cb="node" data-key="' + key + '" style="' + baseStyle + '">' + mediaHtml + textHtml + '</div>';
};

_RENDERERS['document_link'] = function(b) {
  var rawUrl = _firstText(b.document_url, b.url);
  var rawLabel = _firstText(b.label, b.title);
  var label = rawLabel ? rawLabel : 'Document';
  var rawIconType = _textLoose(b.icon_type);
  var customIcon = _textLoose(b.icon);

  var extMatch = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(rawUrl);
  var detectedExt = extMatch ? extMatch[1].toUpperCase() : '';
  var badgeType = rawIconType ? rawIconType.toUpperCase() : detectedExt;

  var icons = { 'PDF': '📄', 'DOCX': '📝', 'DOC': '📝', 'XLSX': '📊', 'XLS': '📊', 'PPTX': '📊', 'PPT': '📊', 'ZIP': '📦' };
  var icon = customIcon ? customIcon : (icons[badgeType] || '📄');

  var badgeHtml = badgeType ? ' <span style="font-size:0.7rem;color:var(--muted,#5f6368);">[' + _esc(badgeType) + ']</span>' : '';
  var safeUrl = rawUrl ? _safe_href(rawUrl, ['https', 'mailto']) : '';
  var href = safeUrl ? safeUrl : '#';

  return '<a data-cb="node" data-key="' + _ckey(rawUrl, 'document_link') + '" href="' + _esc(href) + '" target="_blank" rel="noopener" ' +
    'style="display:inline-flex;align-items:center;gap:8px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);' +
    'border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:8px 16px;text-decoration:none;color:#374151;' +
    'font-size:0.86rem;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);margin:0.5rem 0;">' +
    '<span aria-hidden="true">' + _esc(icon) + '</span> ' + _esc(label) + badgeHtml + '</a>';
};

_RENDERERS['code_snippet_pair'] = function(b) {
  var snippets = b.snippets || b.items || [];
  if (!snippets.length && (b.before || b.code1)) snippets = [{label:b.label1||'Snippet 1',code:b.code1||b.before,language:b.language||''},{label:b.label2||'Snippet 2',code:b.code2||b.after,language:b.language||''}];
  var cols = snippets.map(function(s){
    return '<div style="flex:1;min-width:0;"><div style="font-size:0.72rem;font-weight:700;color:#6b7280;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.06em;">' + _esc(s.label||'') + '</div>' +
      '<pre style="margin:0;padding:12px;background:#1e1e2e;border-radius:8px;overflow-x:auto;font-size:0.8rem;color:#e2e8f0;"><code>' + _esc(s.code||'') + '</code></pre></div>';
  }).join('');
  return '<div style="display:flex;gap:12px;margin:1.2rem 0;flex-wrap:wrap;">' + cols + '</div>';
};

_RENDERERS['toast_notification'] = function(b) {
  var message = b.message || b.text || '';
  var type = b.type || 'info';
  var icons = {info:'ℹ️',success:'✅',warning:'⚠️',error:'❌'};
  var colors = {info:'#2563eb',success:'#16a34a',warning:'#d97706',error:'#dc2626'};
  return '<div style="display:flex;align-items:center;gap:10px;padding:10px 16px;border-radius:12px;border-radius:var(--a2ui-radius,12px);border:1px solid ' + (colors[type]||'#6b7280') + '44;background:#ffffff;background:var(--a2ui-surface,#ffffff);box-shadow:0 4px 12px rgba(0,0,0,0.08);margin:1rem 0;">' +
    '<span>' + (icons[type]||'📢') + '</span>' +
    '<span style="font-size:0.85rem;color:#374151;">' + _esc(message) + '</span></div>';
};

_RENDERERS['loading_skeleton'] = function(b) {
  var lines = b.lines || 3;
  var html = '';
  for (var i = 0; i < lines; i++) {
    var width = i === 0 ? '100%' : (i === lines-1 ? '60%' : '85%');
    html += '<div style="height:14px;background:#e5e7eb;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);margin-bottom:8px;width:' + width + ';animation:pulse 1.5s ease-in-out infinite alternate;"></div>';
  }
  return '<style>@keyframes pulse{from{opacity:1}to{opacity:0.4}}</style>' +
    '<div style="margin:1rem 0;padding:16px;border:1px solid #e5e7eb;border-radius:8px;">' + html + '</div>';
};

_RENDERERS['empty_state'] = function(b) {
  var icon = b.icon || '🔍';
  var image_url = b.image_url || '';
  var title = b.title !== undefined ? b.title : (b.heading !== undefined ? b.heading : 'Nothing here yet');
  var desc = b.description || b.message || b.text || '';
  var btn_label = b.action_label || b.button_label || '';
  var btn_url = b.action_url || b.button_url || '#';

  var icon_html = image_url
    ? '<img src="' + _esc(image_url) + '" alt="" style="max-width:120px;max-height:120px;margin-bottom:12px;">'
    : '<div style="font-size:2.5rem;margin-bottom:12px;">' + _esc(icon) + '</div>';

  var btn = btn_label
    ? '<a href="' + _esc(btn_url) + '" style="display:inline-block;margin-top:12px;padding:8px 20px;' +
      'background:#4f46e5;color:#fff;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);text-decoration:none;font-size:0.85rem;font-weight:600;">' +
      _esc(btn_label) + '</a>'
    : '';

  var key = _ckey ? _ckey(b.title, 'empty_state') : _esc(typeof b.title === 'string' && b.title ? b.title : 'empty_state');

  return '<div data-cb="node" data-key="' + key + '" style="text-align:center;padding:40px 24px;color:var(--muted,#5f6368);">' +
    icon_html +
    '<div style="font-size:1rem;font-weight:700;color:var(--a2ui-ink,#374151);margin-bottom:6px;">' + _esc(title) + '</div>' +
    (desc ? '<div style=font-size:0.88rem;>' + _md_inline(desc) + '</div>' : '') +
    btn + '</div>';
};

_RENDERERS['spinner'] = function(b) {
  var uid = Math.random().toString(36).substr(2,6);
  var color = b.color || '#7c3aed';
  var size = b.size || '32px';
  return '<style>@keyframes sp' + uid + '{to{transform:rotate(360deg)}}</style>' +
    '<div style="display:inline-flex;align-items:center;gap:10px;margin:0.5rem 0;">' +
    '<div style="width:' + size + ';height:' + size + ';border:3px solid #e5e7eb;border-top-color:' + _esc(color) + ';border-radius:50%;animation:sp' + uid + ' 0.8s linear infinite;"></div>' +
    (b.label ? '<span style="font-size:0.85rem;color:var(--muted,#5f6368);">' + _esc(b.label) + '</span>' : '') + '</div>';
};

_RENDERERS['status_pill'] = function(b) {
  var text = b.text || b.label || '';
  var status = (typeof b.status === 'string' && b.status) ? b.status : 'default';
  var colMap = {
    'active':   ['#10b981', '#d1fae5'],
    'inactive': ['#6b7280', '#f3f4f6'],
    'pending':  ['#f59e0b', '#fef3c7'],
    'error':    ['#ef4444', '#fee2e2'],
    'draft':    ['#9ca3af', '#f3f4f6'],
    'live':     ['#10b981', '#d1fae5'],
    'default':  ['#4f46e5', '#ede9fe']
  };
  var pair = colMap.hasOwnProperty(status) ? colMap[status] : colMap['default'];
  var fg = pair[0];
  var bg = pair[1];
  var titleCased = status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
  var labelText = text || titleCased;
  return '<span data-cb="node" data-key="' + _ckey(b.label, 'status_pill') + '" style="display:inline-block;padding:2px 10px;border-radius:100px;' +
    'background:' + bg + ';color:' + fg + ';font-size:0.75rem;font-weight:700;">' +
    _esc(labelText) + '</span>';
};

// ─── sheet_badge ──────────────────────────────────────────────────────────────
// Renders a small Google Sheets icon button. Calls gas:sheet_info on click and
// opens the backing spreadsheet in a new tab. sheet prop optional — falls back
// to app.storage.sheet from the page schema.

_RENDERERS['sheet_badge'] = function(b) {
  var uid   = 'sb' + Math.random().toString(36).substr(2, 6);
  var sheet = b.sheet || '';
  var label = b.label || 'View Sheet';

  var script = '<script>(function(){'
    + 'var el=document.getElementById("' + uid + '");'
    + 'el.addEventListener("click",function(e){'
    + 'e.preventDefault();'
    + 'el.style.opacity="0.5";el.style.pointerEvents="none";'
    + 'var sn=' + _jsJson(sheet) + '||(((window.__A2UI_SCHEMA__||{}).app||{}).storage||{}).sheet||"";'
    + 'google.script.run'
    + '.withSuccessHandler(function(r){'
    + 'el.style.opacity="";el.style.pointerEvents="";'
    + 'if(r&&r.ok&&r.data&&r.data.url)window.open(r.data.url,"_blank");'
    + '})'
    + '.withFailureHandler(function(){el.style.opacity="";el.style.pointerEvents="";})'
    + '.a2uiAction("gas:sheet_info",{config:{sheet:sn},appConfig:((window.__A2UI_SCHEMA__||{}).app||{})});'
    + '});'
    + '})();<\/script>';

  return '<button id="' + uid + '" type="button" title="Open backing spreadsheet in Drive"'
    + ' style="display:inline-flex;align-items:center;gap:6px;background:var(--bg,#fff);'
    + 'border:1px solid var(--border,#e5e7eb);border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);padding:5px 10px;cursor:pointer;'
    + 'font-size:0.8rem;font-weight:500;color:var(--text,#374151);font-family:inherit;transition:opacity 0.2s;">'
    + '<span style="display:inline-block;width:14px;height:16px;flex-shrink:0;background:#0f9d58;border-radius:2px;"></span>'
    + _esc(label)
    + '</button>'
    + script;
};

_RENDERERS['inline_feedback_message'] = function(b) {
  var type = b.type || 'info';
  var message = b.message || b.text || '';
  var colors = {info:'#2563eb',success:'#16a34a',warning:'#d97706',error:'#dc2626'};
  var color = colors[type] || '#6b7280';
  return '<div style="display:flex;align-items:flex-start;gap:6px;margin:0.5rem 0;font-size:0.82rem;color:' + color + ';">' +
    '<span>' + (type==='error'?'✕':type==='success'?'✓':type==='warning'?'⚠':'ℹ') + '</span>' +
    '<span>' + _esc(message) + '</span></div>';
};

_RENDERERS['rating_stars'] = function(b) {
  var mx = Math.min(Math.max(Math.floor(_c136Num(b.max_rating, 5)), 1), 50);
  var rating = Math.min(Math.max(_c136Num(_c136Num(b.rating, null) !== null ? b.rating : b.value, 0), 0), mx);
  var full = Math.floor(rating);
  var label = _c136Txt(b.label);
  var inter = b.is_interactive === true || b.is_interactive === 'true';
  var stars = '';
  for (var i = 1; i <= mx; i++) {
    var col = i <= full ? '#facc15' : '#d1d5db';
    if (inter) {
      stars += '<button type="button" data-n="' + i + '" aria-label="Rate ' + i + ' of ' + mx + '" aria-pressed="' + (i <= full ? 'true' : 'false') +
        '" onclick="' + _C136_STAR_JS + '" style="background:none;border:0;padding:0;margin:0;font:inherit;cursor:pointer;color:' + col + ';">&#9733;</button>';
    } else {
      stars += i === full + 1 && rating > full ? _partStar(rating - full, '#facc15', '#d1d5db', '') : '<span aria-hidden="true" style="color:' + col + ';">&#9733;</span>';
    }
  }
  var num = '<span style="font-size:0.85rem;color:#374151;margin-left:6px;">' + _c136Fmt(rating) + '</span>';
  var wrap = inter ? '<div role="group" aria-label="Rate' + (label ? ': ' + _esc(label) : '') + '">' :
    '<div role="img" aria-label="Rating: ' + _c136Fmt(rating) + ' of ' + mx + '">';
  return '<div data-cb="node" data-key="' + _ckey(b.rating, 'rating_stars') + '" style="margin:0.5rem 0;">' +
    (label ? '<div style="font-size:0.83rem;font-weight:600;color:#3c4043;margin-bottom:4px;">' + _esc(label) + '</div>' : '') +
    wrap + stars + num + '</div></div>';
};

_RENDERERS['progress_circle'] = function(b) {
  var uid = Math.random().toString(36).substr(2,6);
  var value = Math.min(100, Math.max(0, parseInt(b.value||0)));
  var label = b.label || '';
  var color = b.color || '#38bdf8';
  var r = 36;
  var circ = parseFloat((2 * Math.PI * r).toFixed(2));
  var offset = parseFloat((circ * (1 - value/100)).toFixed(2));
  return '<style>.pc' + uid + '{stroke-dasharray:' + circ + ';stroke-dashoffset:' + circ + ';animation:pca' + uid + ' 1.2s ease-out forwards;}@keyframes pca' + uid + '{to{stroke-dashoffset:' + offset + ';}}</style>' +
    '<div data-cb="node" data-key="' + _ckey(b.label, 'progress_circle') + '" style="display:inline-flex;flex-direction:column;align-items:center;margin:1rem 0;">' +
    '<div style="position:relative;width:120px;height:120px;">' +
    '<svg role="img" aria-label="Progress indicator" width="120" height="120" viewBox="0 0 100 100" style="transform:rotate(-90deg);display:block;">' +
    '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="#1e293b" stroke-width="9"/>' +
    '<circle class="pc' + uid + '" cx="50" cy="50" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="9" stroke-linecap="round"/>' +
    '</svg>' +
    '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:700;color:#f1f5f9;font-family:monospace;">' + value + '%</div></div>' +
    (label ? '<div style="font-size:0.8rem;color:var(--muted,#5f6368);margin-top:6px;text-align:center;">' + _esc(label) + '</div>' : '') + '</div>';
};

// Rasterizer-only counterpart to _RENDERERS['progress_circle'] above -- the
// live version bakes its dash-reveal into a CSS class + @keyframes
// (stroke-dasharray/dashoffset live in a <style> block, not as inline
// attributes on the <circle>), which SvgRasterGas.gs's attribute-regex
// reader can't see. This returns the same ring at its settled end state
// (dashoffset = offset directly, no animation, no class) so the rasterizer
// gets real inline attributes to read; the live animated card is untouched.
// Also, unlike the live card, the percentage text is a real SVG <text> here
// rather than a separately-positioned HTML overlay div -- the live overlay
// sits outside the <svg role="img" aria-label="Progress indicator"> entirely, so the rasterizer (which only ever sees
// the <svg role="img" aria-label="Progress indicator">...</svg> fragment) would silently render the ring with no
// number on it at all. Placed at the root rotation's own origin (50,50) so
// it's unaffected by the ring's transform:rotate(-90deg) (a point rotated
// about itself doesn't move, and glyph strokes are drawn upright
// regardless of any rotation applied to their anchor point).
function _svg_progress_circleGas(b) {
  var value = Math.min(100, Math.max(0, parseInt(b.value || 0)));
  var color = b.color || '#38bdf8';
  var r = 36;
  var circ = parseFloat((2 * Math.PI * r).toFixed(2));
  var offset = parseFloat((circ * (1 - value / 100)).toFixed(2));
  return '<svg width="120" height="120" viewBox="0 0 100 100" style="transform:rotate(-90deg);display:block;">'
    + '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="#1e293b" stroke-width="9"/>'
    + '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + circ + '" stroke-dashoffset="' + offset + '"/>'
    + '<text x="50" y="58" text-anchor="middle" style="font-size:20px;font-weight:700;fill:#f1f5f9;">' + value + '%</text>'
    + '</svg>';
}

// Stub atoms for comparison/ecommerce category
['action_required_card','feature_matrix','pricing_tier_card','pricing_tier_group','pros_cons_list','side_by_side_spec','product_spec_table','comparison_grid','versus_block','rating_comparison','capability_checklist','toggle_switch','expandable_text','image_hotspots','avatar_group','contributor_list','customer_logo_grid','social_proof_banner','media_mention_card','expert_endorsement','review_callout'].forEach(function(name) {
  _RENDERERS[name] = function(b) {
    var label = b.label || b.title || b.name || '';
    var text = b.text || b.content || b.value || '';
    var inner = (label ? '<strong>' + _esc(label) + '</strong><br>' : '') + (text ? _markdownToHtml(text) : '<em style="color:#6b7280;">[ ' + name + ' ]</em>');
    return '<div style="margin:1rem 0;padding:12px 16px;border:1px solid #e0e0e0;border-radius:8px;">' + inner + '</div>';
  };
});



// === Batch 4: Form Atoms + Modal + Feature Comparison ===

_RENDERERS['form'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var action = _md_url_ok(b.action || '') ? (b.action || '') : '';
  var method = b.method || 'post';
  var submitLabel = b.submit_label || 'Submit';
  var blocks = b.blocks || [];

  var innerHtml = '';
  for (var i = 0; i < blocks.length; i++) {
    var blk = blocks[i];
    var type = blk.component || blk.type;
    if (type && _RENDERERS[type]) {
      innerHtml += _RENDERERS[type](blk);
    }
  }

  var actionAttr = action ? ' action="' + _esc(action) + '"' : '';

  return '<style>' +
    '.form-wrap-' + uid + '{background:#fff;border-radius:12px;padding:24px;box-shadow:0 1px 4px rgba(0,0,0,0.08);margin:1rem 0;}' +
    '.form-wrap-' + uid + ' .form-submit-btn{display:inline-block;background:#7c3aed;color:#fff;border:none;border-radius:8px;padding:10px 28px;font-size:15px;font-weight:600;cursor:pointer;margin-top:16px;transition:background 0.15s;}' +
    '.form-wrap-' + uid + ' .form-submit-btn:hover{background:#6d28d9;}' +
    '</style>' +
    '<div class="form-wrap-' + uid + '">' +
    '<form' + actionAttr + ' method="' + _esc(method) + '">' +
    innerHtml +
    '<div style="margin-top:8px;"><button type="submit" class="form-submit-btn">' + _esc(submitLabel) + '</button></div>' +
    '</form>' +
    '</div>';
};

_RENDERERS['form_input'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var label = b.label || '';
  var name = b.name || ('input_' + uid);
  var placeholder = b.placeholder || '';
  var value = b.value || '';
  // input_type wins over type: the wired dialect overwrites block.type with the
  // ATOM name (Code.gs _renderWiredSurface), so `type: number` silently became
  // text there — number_input aliases through input_type instead (G3, 2026-07-10).
  var type = b.input_type || b.type || 'text';
  var required = b.required ? ' required' : '';
  var hint = b.hint || '';
  var error = b.error || '';

  var validTypes = ['text', 'email', 'number', 'url', 'password', 'textarea'];
  if (validTypes.indexOf(type) === -1) type = 'text';
  var numAttrs = '';
  if (type === 'number') {
    if (b.min  !== undefined) numAttrs += ' min="'  + _esc(b.min)  + '"';
    if (b.max  !== undefined) numAttrs += ' max="'  + _esc(b.max)  + '"';
    if (b.step !== undefined) numAttrs += ' step="' + _esc(b.step) + '"';
    numAttrs += ' inputmode="numeric"';
  }
  var control = type === 'textarea'
    ? '<textarea class="fi-input" id="fi-' + uid + '" name="' + _esc(name) + '" rows="' + (parseInt(b.rows, 10) || 10) + '"' +
      ' placeholder="' + _esc(placeholder) + '" style="resize:vertical;font-family:ui-monospace,monospace;"' + required + '>' + _esc(value) + '</textarea>'
    : '<input class="fi-input" id="fi-' + uid + '" type="' + _esc(type) + '" name="' + _esc(name) + '"' +
      ' placeholder="' + _esc(placeholder) + '" value="' + _esc(value) + '"' + numAttrs + required + '>';

  return '<style>' +
    '.fi-wrap-' + uid + '{margin-bottom:16px;}' +
    '.fi-wrap-' + uid + ' .fi-label{display:block;font-size:14px;font-weight:600;color:var(--text,#374151);margin-bottom:4px;}' +
    '.fi-wrap-' + uid + ' .fi-input{display:block;width:100%;box-sizing:border-box;border:1.5px solid var(--border,#d1d5db);border-radius:8px;padding:9px 12px;font-size:15px;color:var(--text,#111827);background:var(--bg,#fff);outline:none;transition:border-color 0.15s;}' +
    '.fi-wrap-' + uid + ' .fi-input:focus{border-color:#7c3aed;box-shadow:0 0 0 3px rgba(124,58,237,0.12);}' +
    '.fi-wrap-' + uid + ' .fi-hint{font-size:13px;color:var(--muted,#6b7280);margin-top:4px;}' +
    '.fi-wrap-' + uid + ' .fi-error{font-size:13px;color:#dc2626;margin-top:4px;}' +
    '</style>' +
    '<div class="fi-wrap-' + uid + '">' +
    (label ? '<label class="fi-label" for="fi-' + uid + '">' + _esc(label) + (b.required ? ' <span style="color:#dc2626">*</span>' : '') + '</label>' : '') +
    control +
    (hint ? '<div class="fi-hint">' + _esc(hint) + '</div>' : '') +
    (error ? '<div class="fi-error">' + _esc(error) + '</div>' : '') +
    '</div>';
};

// file_upload — reads a local file and feeds its TEXT into another atom's
// textarea/input (by id), dispatching a real 'input' event so the wired
// engine's existing onChange binding picks it up — no new engine plumbing.
// PDF branch needs window._a2uiExtractPdfText (vendored pdf.js, MCP Apps
// bundle only — see THIRD-PARTY-NOTICES.md); absent on GAS, it refuses
// declaratively rather than failing silently. Plain text/markdown files
// read via FileReader everywhere.
_RENDERERS['file_upload'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var label = b.label || 'Upload a file';
  var accept = b.accept || '.pdf,.md,.markdown,.txt';
  var targetId = b.target_id || '';
  return '<div style="margin-bottom:12px;">' +
    (label ? '<label for="fu-' + uid + '" style="display:block;font-size:14px;font-weight:600;color:var(--text,#374151);margin-bottom:4px;">' + _esc(label) + '</label>' : '') +
    '<input type="file" id="fu-' + uid + '" accept="' + _esc(accept) + '" ' +
      'style="display:block;width:100%;font-size:13px;color:var(--muted,#6b7280);">' +
    '<div id="fu-status-' + uid + '" style="font-size:12px;color:var(--muted,#6b7280);margin-top:4px;"></div>' +
    '<script>(function(){' +
      'var inp=document.getElementById("fu-' + uid + '");' +
      'var status=document.getElementById("fu-status-' + uid + '");' +
      'inp.addEventListener("change",function(){' +
        'var f=inp.files&&inp.files[0];if(!f)return;' +
        'var isPdf=/\\.pdf$/i.test(f.name)||f.type==="application/pdf";' +
        'status.textContent="Reading "+f.name+"…";' +
        'function deliver(text){' +
          'var host=document.getElementById("a2ui-' + _escJs(targetId) + '");' +
          'var el=host&&host.querySelector("input:not([type=checkbox]),textarea");' +
          'if(!el){status.textContent="No target field \\"' + _escJs(targetId) + '\\" found.";return;}' +
          'el.value=text;el.dispatchEvent(new Event("input",{bubbles:true}));' +
          'status.textContent="Loaded "+f.name+" ("+text.length+" chars).";' +
        '}' +
        'if(isPdf){' +
          'if(typeof window._a2uiExtractPdfText!=="function"){' +
            'status.textContent="PDF extraction needs the MCP Apps host — paste text instead.";return;}' +
          'status.textContent="Extracting text from "+f.name+"…";' +
          'window._a2uiExtractPdfText(f).then(deliver)[\'catch\'](function(e){' +
            'status.textContent="Could not read PDF: "+(e&&e.message||e);});' +
        '}else{' +
          'var r=new FileReader();' +
          'r.onload=function(){deliver(String(r.result||""));};' +
          'r.onerror=function(){status.textContent="Could not read file.";};' +
          'r.readAsText(f);' +
        '}' +
      '});' +
    '})();<\/script>' +
    '</div>';
};

// Deliberately NOT a mode of file_upload, which reads a file's TEXT into
// another field: pointing that at a JPEG produces mojibake in a textarea. A
// photo is bytes, it goes to a server rather than into the payload, and the
// thing it belongs to has to exist first. Different contract, different atom.
//
// The upload is multipart to the host's own endpoint, NOT an A2UI action: the
// wired transport posts JSON, and base64-in-JSON inflates a 4 MB phone photo
// by a third for no gain. `subject_id` arrives by wire because the record it
// attaches to is usually created by the action immediately before this — see
// the setProp branch in A2UIState.html.
_RENDERERS['photo_upload'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var label = b.label || 'Add a photo';
  // "image/*" alone is what gets you BOTH on a phone: iOS offers Take Photo,
  // Photo Library and Browse; Android the equivalent chooser. `capture` is an
  // opt-in that FORCES the camera and removes the library option on most
  // mobile browsers — right for a "photograph this now" flow, wrong when the
  // picture may already be in the roll. Default is the choice, not the camera.
  var accept = b.accept || 'image/*';
  var capture = b.capture ? ' capture="' + _esc(String(b.capture)) + '"' : '';
  var endpoint = b.endpoint || '';
  var fieldName = b.field || 'photo';
  var subjectField = b.subject_field || 'subject_id';
  var maxMb = Number(b.max_mb || 12);
  return '<div id="pu-wrap-' + uid + '" style="margin-bottom:12px;">' +
    (label ? '<label for="pu-' + uid + '" style="display:block;font-size:14px;font-weight:600;color:var(--text,#374151);margin-bottom:4px;">' + _esc(label) + '</label>' : '') +
    '<input type="file" id="pu-' + uid + '" accept="' + _esc(accept) + '"' + capture + ' ' +
      'style="display:block;width:100%;font-size:13px;color:var(--muted,#6b7280);">' +
    '<img id="pu-prev-' + uid + '" alt="" style="display:none;max-width:100%;max-height:220px;' +
      'margin-top:8px;border-radius:8px;">' +
    '<div id="pu-status-' + uid + '" style="font-size:12px;color:var(--muted,#6b7280);margin-top:4px;"></div>' +
    '<script>(function(){' +
      'var wrap=document.getElementById("pu-wrap-' + uid + '");' +
      'var inp=document.getElementById("pu-' + uid + '");' +
      'var prev=document.getElementById("pu-prev-' + uid + '");' +
      'var status=document.getElementById("pu-status-' + uid + '");' +
      'inp.addEventListener("change",function(){' +
        'var f=inp.files&&inp.files[0];if(!f)return;' +
        // The preview is the whole point on a phone: it proves the right
        // picture was picked BEFORE a slow upload over a rural connection.
        'try{prev.src=URL.createObjectURL(f);prev.style.display="block";}catch(e){}' +
        'if(f.size> ' + maxMb + '*1024*1024){' +
          'status.textContent="That photo is over ' + maxMb + ' MB — take it again at a smaller size.";return;}' +
        // Read the subject at UPLOAD time, not at render time: the record is
        // typically created by the action just before this, so the value
        // arrives after this markup was written.
        'var host=wrap.closest("[data-subject-id]")||wrap;' +
        'var subject=host.getAttribute("data-subject-id")||"";' +
        'var url=' + _jsJson(String(endpoint)) + ';' +
        'if(!url){status.textContent="No upload endpoint configured.";return;}' +
        'if(!subject){status.textContent="Nothing to attach this photo to yet.";return;}' +
        'var fd=new FormData();' +
        'fd.append(' + _jsJson(String(fieldName)) + ',f,f.name||"photo.jpg");' +
        'fd.append(' + _jsJson(String(subjectField)) + ',subject);' +
        'status.textContent="Uploading "+(f.name||"photo")+"…";' +
        'fetch(url,{method:"POST",body:fd,credentials:"same-origin"})' +
          '.then(function(r){return r.json();})' +
          '.then(function(j){' +
            // The host answers in the same {ok,error} envelope its actions
            // use, so a refusal reads as a sentence rather than a dead
            // control — the same honesty rule the transport enforces.
            'if(j&&j.ok===false){status.textContent=j.error||"The upload was refused.";return;}' +
            'status.textContent="Photo saved.";' +
          '})[\'catch\'](function(e){' +
            'status.textContent="The upload failed: "+((e&&e.message)||e);});' +
      '});' +
    '})();<\/script>' +
    '</div>';
};

_RENDERERS['form_select'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var label = b.label || '';
  var name = b.name || ('select_' + uid);
  var options = b.options || [];
  var selectedValue = b.selected_value || '';
  var placeholder = b.placeholder || '';

  var optionsHtml = '';
  if (placeholder) {
    optionsHtml += '<option value="" disabled' + (selectedValue === '' ? ' selected' : '') + '>' + _esc(placeholder) + '</option>';
  }
  for (var i = 0; i < options.length; i++) {
    var opt = options[i];
    var val, lbl;
    if (typeof opt === 'string') {
      val = opt; lbl = opt;
    } else {
      val = opt.value || '';
      lbl = opt.label || val;
    }
    var sel = (val === selectedValue) ? ' selected' : '';
    optionsHtml += '<option value="' + _esc(val) + '"' + sel + '>' + _esc(lbl) + '</option>';
  }

  return '<style>' +
    '.fs-wrap-' + uid + '{margin-bottom:16px;position:relative;}' +
    '.fs-wrap-' + uid + ' .fs-label{display:block;font-size:14px;font-weight:600;color:var(--text,#374151);margin-bottom:4px;}' +
    '.fs-wrap-' + uid + ' .fs-select-wrap{position:relative;}' +
    '.fs-wrap-' + uid + ' .fs-select{display:block;width:100%;box-sizing:border-box;border:1.5px solid var(--border,#d1d5db);border-radius:8px;padding:9px 36px 9px 12px;font-size:15px;color:var(--text,#111827);background:var(--bg,#fff);appearance:none;-webkit-appearance:none;outline:none;cursor:pointer;transition:border-color 0.15s;}' +
    '.fs-wrap-' + uid + ' .fs-select:focus{border-color:#7c3aed;box-shadow:0 0 0 3px rgba(124,58,237,0.12);}' +
    '.fs-wrap-' + uid + ' .fs-arrow{pointer-events:none;position:absolute;right:12px;top:50%;transform:translateY(-50%);color:var(--muted,#6b7280);font-size:12px;}' +
    '</style>' +
    '<div class="fs-wrap-' + uid + '">' +
    (label ? '<label class="fs-label" for="fs-' + uid + '">' + _esc(label) + '</label>' : '') +
    '<div class="fs-select-wrap">' +
    '<select class="fs-select" id="fs-' + uid + '" name="' + _esc(name) + '">' +
    optionsHtml +
    '</select>' +
    '<span class="fs-arrow">&#9660;</span>' +
    '</div>' +
    '</div>';
};

// Wired-capable since 2026-08-14: A2UIState's onChange binding delegates over
// the group rather than listening to the first radio, and setProp('value')
// checks the matching option instead of assigning to one. Before that the atom
// rendered perfectly and reported only its first option — the silent class.
_RENDERERS['form_radio_group'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var label = b.label || '';
  var name = b.name || ('radio_' + uid);
  var options = b.options || [];
  // schema.yaml documented `default_value` while this read `selected_value`, so
  // the documented prop pre-selected nothing. Both accepted rather than one
  // renamed: payloads exist for each spelling.
  var selectedValue = b.selected_value || b.default_value || '';

  var optionsHtml = '';
  for (var i = 0; i < options.length; i++) {
    var opt = options[i];
    var val, lbl;
    if (typeof opt === 'string') {
      val = opt; lbl = opt;
    } else {
      val = opt.value || '';
      lbl = opt.label || val;
    }
    var rid = 'r-' + uid + '-' + i;
    var chk = (val === selectedValue) ? ' checked' : '';
    optionsHtml +=
      '<div class="frg-item-' + uid + '">' +
      '<input type="radio" id="' + rid + '" name="' + _esc(name) + '" value="' + _esc(val) + '"' + chk + ' class="frg-input-' + uid + '">' +
      '<label for="' + rid + '" class="frg-label-' + uid + '">' +
      '<span class="frg-dot-' + uid + '"></span>' +
      _esc(lbl) +
      '</label>' +
      '</div>';
  }

  return '<style>' +
    '.frg-wrap-' + uid + '{margin-bottom:16px;}' +
    '.frg-group-label-' + uid + '{display:block;font-size:14px;font-weight:600;color:#374151;margin-bottom:8px;}' +
    '.frg-item-' + uid + '{margin-bottom:8px;}' +
    '.frg-input-' + uid + '{position:absolute;opacity:0;width:0;height:0;}' +
    '.frg-input-' + uid + ':focus-visible{position:static;opacity:1;width:auto;height:auto;outline:2px solid #4f46e5;outline-offset:2px;}' +
    '.frg-label-' + uid + '{display:flex;align-items:center;gap:10px;cursor:pointer;font-size:15px;color:#111827;user-select:none;}' +
    '.frg-dot-' + uid + '{width:18px;height:18px;border-radius:50%;border:2px solid #d1d5db;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;background:#fff;transition:border-color 0.15s,background 0.15s;}' +
    '.frg-input-' + uid + ':checked + .frg-label-' + uid + ' .frg-dot-' + uid + '{border-color:#7c3aed;background:#7c3aed;box-shadow:inset 0 0 0 4px #fff;}' +
    '.frg-label-' + uid + ':hover .frg-dot-' + uid + '{border-color:#7c3aed;}' +
    '</style>' +
    '<div class="frg-wrap-' + uid + '">' +
    (label ? '<span class="frg-group-label-' + uid + '">' + _esc(label) + '</span>' : '') +
    optionsHtml +
    '</div>';
};

_RENDERERS['form_checkbox_group'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var label = b.label || '';
  var name = b.name || ('cb_' + uid);
  var options = b.options || [];

  var optionsHtml = '';
  for (var i = 0; i < options.length; i++) {
    var opt = options[i];
    var val, lbl, checked;
    if (typeof opt === 'string') {
      val = opt; lbl = opt; checked = false;
    } else {
      val = opt.value || '';
      lbl = opt.label || val;
      checked = !!opt.checked;
    }
    var cid = 'cb-' + uid + '-' + i;
    var chk = checked ? ' checked' : '';
    optionsHtml +=
      '<div class="fcb-item-' + uid + '">' +
      '<input type="checkbox" id="' + cid + '" name="' + _esc(name) + '" value="' + _esc(val) + '"' + chk + ' class="fcb-input-' + uid + '">' +
      '<label for="' + cid + '" class="fcb-label-' + uid + '">' +
      '<span class="fcb-box-' + uid + '"><span class="fcb-check-' + uid + '">&#10003;</span></span>' +
      _esc(lbl) +
      '</label>' +
      '</div>';
  }

  return '<style>' +
    '.fcb-wrap-' + uid + '{margin-bottom:16px;}' +
    '.fcb-group-label-' + uid + '{display:block;font-size:14px;font-weight:600;color:#374151;margin-bottom:8px;}' +
    '.fcb-item-' + uid + '{margin-bottom:8px;}' +
    '.fcb-input-' + uid + '{position:absolute;opacity:0;width:0;height:0;}' +
    '.fcb-label-' + uid + '{display:flex;align-items:center;gap:10px;cursor:pointer;font-size:15px;color:#111827;user-select:none;}' +
    '.fcb-box-' + uid + '{width:18px;height:18px;border-radius:4px;border:2px solid #d1d5db;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;background:#fff;transition:border-color 0.15s,background 0.15s;}' +
    '.fcb-check-' + uid + '{color:#fff;font-size:12px;line-height:1;display:none;}' +
    '.fcb-input-' + uid + ':checked + .fcb-label-' + uid + ' .fcb-box-' + uid + '{border-color:#7c3aed;background:#7c3aed;}' +
    '.fcb-input-' + uid + ':checked + .fcb-label-' + uid + ' .fcb-check-' + uid + '{display:block;}' +
    '.fcb-label-' + uid + ':hover .fcb-box-' + uid + '{border-color:#7c3aed;}' +
    '</style>' +
    '<div class="fcb-wrap-' + uid + '">' +
    (label ? '<span class="fcb-group-label-' + uid + '">' + _esc(label) + '</span>' : '') +
    optionsHtml +
    '</div>';
};

_RENDERERS['form_switch_group'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var label = b.label || '';
  var name = b.name || ('sw_' + uid);
  var options = b.options || [];

  var optionsHtml = '';
  for (var i = 0; i < options.length; i++) {
    var opt = options[i];
    var val = opt.value || '';
    var lbl = opt.label || val;
    var enabled = !!opt.enabled;
    var sid = 'sw-' + uid + '-' + i;
    var chk = enabled ? ' checked' : '';
    optionsHtml +=
      '<div class="fsw-item-' + uid + '">' +
      '<input type="checkbox" id="' + sid + '" name="' + _esc(name) + '" value="' + _esc(val) + '"' + chk + ' class="fsw-input-' + uid + '">' +
      '<label for="' + sid + '" class="fsw-row-' + uid + '">' +
      '<span class="fsw-track-' + uid + '"><span class="fsw-thumb-' + uid + '"></span></span>' +
      '<span class="fsw-text-' + uid + '">' + _esc(lbl) + '</span>' +
      '</label>' +
      '</div>';
  }

  return '<style>' +
    '.fsw-wrap-' + uid + '{margin-bottom:16px;}' +
    '.fsw-group-label-' + uid + '{display:block;font-size:14px;font-weight:600;color:#374151;margin-bottom:8px;}' +
    '.fsw-item-' + uid + '{margin-bottom:10px;}' +
    '.fsw-input-' + uid + '{position:absolute;opacity:0;width:0;height:0;}' +
    '.fsw-row-' + uid + '{display:flex;align-items:center;gap:10px;cursor:pointer;user-select:none;}' +
    '.fsw-track-' + uid + '{position:relative;width:44px;height:24px;border-radius:12px;background:#d1d5db;display:inline-block;flex-shrink:0;transition:background 0.2s;}' +
    '.fsw-thumb-' + uid + '{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,0.2);transition:left 0.2s;}' +
    '.fsw-input-' + uid + ':checked + .fsw-row-' + uid + ' .fsw-track-' + uid + '{background:#7c3aed;}' +
    '.fsw-input-' + uid + ':checked + .fsw-row-' + uid + ' .fsw-thumb-' + uid + '{left:23px;}' +
    '.fsw-text-' + uid + '{font-size:15px;color:#111827;}' +
    '</style>' +
    '<div class="fsw-wrap-' + uid + '">' +
    (label ? '<span class="fsw-group-label-' + uid + '">' + _esc(label) + '</span>' : '') +
    optionsHtml +
    '</div>';
};

_RENDERERS['form_slider'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var label = b.label || '';
  var name = b.name || ('slider_' + uid);
  var min = (b.min !== undefined) ? b.min : 0;
  var max = (b.max !== undefined) ? b.max : 100;
  var step = (b.step !== undefined) ? b.step : 1;
  var value = (b.value !== undefined) ? b.value : Math.round((min + max) / 2);
  var unit = b.unit || '';

  return '<style>' +
    '.fsl-wrap-' + uid + '{margin-bottom:16px;}' +
    '.fsl-header-' + uid + '{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;}' +
    '.fsl-label-' + uid + '{font-size:14px;font-weight:600;color:#374151;}' +
    '.fsl-value-' + uid + '{font-size:14px;font-weight:700;color:#7c3aed;}' +
    '.fsl-range-' + uid + '{width:100%;-webkit-appearance:none;appearance:none;height:6px;border-radius:3px;background:#e5e7eb;outline:none;cursor:pointer;}' +
    '.fsl-range-' + uid + '::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:20px;height:20px;border-radius:50%;background:#7c3aed;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,0.2);}' +
    '.fsl-range-' + uid + '::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:#7c3aed;cursor:pointer;border:none;box-shadow:0 1px 3px rgba(0,0,0,0.2);}' +
    '.fsl-minmax-' + uid + '{display:flex;justify-content:space-between;font-size:12px;color:var(--muted,#5f6368);margin-top:4px;}' +
    '</style>' +
    '<div class="fsl-wrap-' + uid + '">' +
    '<div class="fsl-header-' + uid + '">' +
    (label ? '<span class="fsl-label-' + uid + '">' + _esc(label) + '</span>' : '<span></span>') +
    '<span class="fsl-value-' + uid + '" id="fsl-val-' + uid + '">' + _esc(String(value)) + _esc(unit) + '</span>' +
    '</div>' +
    '<input type="range" aria-label="' + _esc(label || name) + '" class="fsl-range-' + uid + '" name="' + _esc(name) + '" min="' + _esc(String(min)) + '" max="' + _esc(String(max)) + '" step="' + _esc(String(step)) + '" value="' + _esc(String(value)) + '" oninput="document.getElementById(\'fsl-val-' + uid + '\').textContent=this.value+\'' + _esc(_jsJson(String(unit)).slice(1, -1)) + '\'">' +
    '<div class="fsl-minmax-' + uid + '"><span>' + _esc(String(min)) + _esc(unit) + '</span><span>' + _esc(String(max)) + _esc(unit) + '</span></div>' +
    '</div>';
};

_RENDERERS['form_date_picker'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var label = b.label || '';
  var name = b.name || ('date_' + uid);
  var value = b.value || '';
  var minDate = b.min_date || '';
  var maxDate = b.max_date || '';

  var minAttr = minDate ? ' min="' + _esc(minDate) + '"' : '';
  var maxAttr = maxDate ? ' max="' + _esc(maxDate) + '"' : '';
  var valAttr = value ? ' value="' + _esc(value) + '"' : '';

  return '<style>' +
    '.fdp-wrap-' + uid + '{margin-bottom:16px;}' +
    '.fdp-label-' + uid + '{display:block;font-size:14px;font-weight:600;color:#374151;margin-bottom:4px;}' +
    '.fdp-input-' + uid + '{display:block;width:100%;box-sizing:border-box;border:1.5px solid #d1d5db;border-radius:8px;padding:9px 12px;font-size:15px;color:#111827;background:#fff;outline:none;cursor:pointer;transition:border-color 0.15s;}' +
    '.fdp-input-' + uid + ':focus{border-color:#7c3aed;box-shadow:0 0 0 3px rgba(124,58,237,0.12);}' +
    '</style>' +
    '<div class="fdp-wrap-' + uid + '">' +
    (label ? '<label class="fdp-label-' + uid + '" for="fdp-' + uid + '">' + _esc(label) + '</label>' : '') +
    '<input type="date" class="fdp-input-' + uid + '" id="fdp-' + uid + '" name="' + _esc(name) + '"' + (label ? '' : ' aria-label="Date"') + valAttr + minAttr + maxAttr + '>' +
    '</div>';
};

_RENDERERS['modal'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var triggerLabel = b.trigger_label || 'Open';
  var title = b.title || '';
  var closeLabel = b.close_label || 'Close';
  var blocks = b.blocks || [];

  var innerHtml = '';
  for (var i = 0; i < blocks.length; i++) {
    var blk = blocks[i];
    var type = blk.component || blk.type;
    if (type && _RENDERERS[type]) {
      innerHtml += _RENDERERS[type](blk);
    }
  }

  return '<style>' +
    '#modal-' + uid + '{display:none;}' +
    '.modal-trigger-btn-' + uid + '{display:inline-block;background:#7c3aed;color:#fff;border:none;border-radius:8px;padding:10px 22px;font-size:15px;font-weight:600;cursor:pointer;text-decoration:none;}' +
    '.modal-trigger-btn-' + uid + ':hover{background:#6d28d9;}' +
    '#modal-backdrop-' + uid + '{display:none;position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:9999;align-items:center;justify-content:center;}' +
    '#modal-' + uid + ':checked ~ #modal-backdrop-' + uid + '{display:flex!important;}' +
    '.modal-card-' + uid + '{background:#fff;border-radius:12px;max-width:560px;width:90%;padding:24px;max-height:80vh;overflow-y:auto;position:relative;box-shadow:0 8px 32px rgba(0,0,0,0.2);}' +
    '.modal-header-' + uid + '{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;}' +
    '.modal-title-' + uid + '{font-size:18px;font-weight:700;color:#111827;margin:0;}' +
    '.modal-close-btn-' + uid + '{display:inline-block;background:none;border:none;font-size:24px;color:#6b7280;cursor:pointer;line-height:1;padding:0 4px;text-decoration:none;font-weight:300;}' +
    '.modal-close-btn-' + uid + ':hover{color:#111827;}' +
    '.modal-footer-' + uid + '{margin-top:20px;text-align:right;}' +
    '.modal-close-label-btn-' + uid + '{display:inline-block;background:#f3f4f6;color:#374151;border:none;border-radius:8px;padding:8px 20px;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none;}' +
    '.modal-close-label-btn-' + uid + ':hover{background:#e5e7eb;}' +
    '</style>' +
    '<input type="checkbox" id="modal-' + uid + '">' +
    '<label for="modal-' + uid + '" class="modal-trigger-btn-' + uid + '">' + _esc(triggerLabel) + '</label>' +
    '<div id="modal-backdrop-' + uid + '">' +
    '<div class="modal-card-' + uid + '">' +
    '<div class="modal-header-' + uid + '">' +
    (title ? '<h2 class="modal-title-' + uid + '">' + _esc(title) + '</h2>' : '<span></span>') +
    '<label for="modal-' + uid + '" class="modal-close-btn-' + uid + '">&#215;</label>' +
    '</div>' +
    '<div class="modal-body-' + uid + '">' + innerHtml + '</div>' +
    '<div class="modal-footer-' + uid + '">' +
    '<label for="modal-' + uid + '" class="modal-close-label-btn-' + uid + '">' + _esc(closeLabel) + '</label>' +
    '</div>' +
    '</div>' +
    '</div>';
};

_RENDERERS['follow_up_chips'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var chips = b.chips || b.items || [];   // schema field is `items`

  var chipsHtml = '';
  for (var i = 0; i < chips.length; i++) {
    var chip = chips[i];
    var text, action;
    if (typeof chip === 'string') {
      text = chip; action = null;
    } else {
      text = chip.text || chip.label || '';
      action = chip.action || null;
    }
    var onclick = '';
    if (action) {
      onclick = ' onclick="google.script.run.withFailureHandler(function(){}).withSuccessHandler(function(){}).handleChipAction(' + _esc(_jsJson(action)) + ')"';
    }
    chipsHtml += '<button data-cb="item" data-key="' + _esc(text) + '" class="fuc-chip-' + uid + '"' + onclick + (action ? ' style="cursor:pointer;"' : '') + '>' + _esc(text) + '</button>';
  }

  return '<style>' +
    '.fuc-wrap-' + uid + '{display:flex;flex-wrap:wrap;gap:8px;margin:1rem 0;}' +
    '.fuc-chip-' + uid + '{display:inline-block;background:#fff;border:1.5px solid #d1d5db;border-radius:9999px;padding:7px 16px;font-size:14px;color:#374151;cursor:default;font-family:inherit;transition:border-color 0.15s,background 0.15s,color 0.15s;}' +
    '.fuc-chip-' + uid + ':hover{border-color:#7c3aed;background:#faf5ff;color:#7c3aed;}' +
    '</style>' +
    (b.label ? '<div style="font-size:0.8rem;color:var(--muted,#5f6368);margin:1rem 0 -0.5rem;">' + _esc(b.label) + '</div>' : '') +
    '<div class="fuc-wrap-' + uid + '">' + chipsHtml + '</div>';
};

_RENDERERS['choicebox_group'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var uid = _payloadUid(b);
  var prefix = 'cbg-' + uid;
  var label = _firstText(b.label, b.question);
  var name = _firstText(b.name, 'choice_' + uid);
  var multiple = b.multiple === true;
  var accent = _safe_css(b.accent, '#1a73e8');
  var submitLabel = _textLoose(b.submit_label);

  var rawItems = Array.isArray(b.items) ? b.items : (Array.isArray(b.options) ? b.options : []);
  var items = rawItems.slice(0, 200);

  var inputType = multiple ? 'checkbox' : 'radio';
  var cardsHtml = '';
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var val = '';
    var lbl = '';
    var desc = '';
    var icon = '';
    var disabled = false;

    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      val = _textLoose(item) || String(i);
      lbl = _textLoose(item);
    } else {
      val = _firstText(item.value, String(i));
      lbl = _firstText(item.title, item.label);
      desc = _firstText(item.description, item.desc);
      icon = _textLoose(item.icon);
      disabled = item.disabled === true;
    }

    var cid = prefix + '-' + i;
    var disAttr = disabled ? ' disabled' : '';
    var opacity = disabled ? 'opacity:0.45;' : '';
    var cursor = disabled ? 'default' : 'pointer';
    var iconHtml = icon ? '<span class="' + prefix + '-icon">' + _esc(icon) + '</span>' : '';
    var descHtml = desc ? '<span class="' + prefix + '-desc">' + _esc(desc) + '</span>' : '';

    cardsHtml +=
      '<div class="' + prefix + '-item-wrap">' +
      '<input type="' + inputType + '" id="' + cid + '" name="' + _esc(name) + '" value="' + _esc(val) + '" class="' + prefix + '-input"' + disAttr + '>' +
      '<label for="' + cid + '" class="' + prefix + '-card" style="cursor:' + cursor + ';' + opacity + '">' +
      iconHtml +
      '<span class="' + prefix + '-text">' +
      '<span class="' + prefix + '-label">' + _esc(lbl) + '</span>' +
      descHtml +
      '</span>' +
      '</label>' +
      '</div>';
  }

  var submitHtml = submitLabel ?
    '<button type="submit" style="margin-top:12px;padding:9px 22px;border-radius:6px;border:none;' +
    'background:' + accent + ';color:#fff;font-size:0.88rem;font-weight:600;cursor:pointer;">' +
    _esc(submitLabel) + '</button>' : '';

  var labelHtml = label ? '<div class="' + prefix + '-question">' + _esc(label) + '</div>' : '';
  var groupLabel = label ? ' aria-label="' + _esc(label) + '"' : '';

  return '<style>' +
    '.' + prefix + '-wrap{margin:1rem 0;}' +
    '.' + prefix + '-question{font-size:16px;font-weight:700;color:#111827;margin-bottom:12px;}' +
    '.' + prefix + '-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;}' +
    '.' + prefix + '-input{position:absolute;opacity:0;width:0;height:0;}' +
    '.' + prefix + '-card{display:flex;align-items:flex-start;gap:12px;padding:16px;border:2px solid #e5e7eb;border-radius:10px;background:#fff;transition:border-color 0.15s,background 0.15s;box-sizing:border-box;}' +
    '.' + prefix + '-card:hover{border-color:#9aa0a6;}' +
    '.' + prefix + '-input:checked + .' + prefix + '-card{border-color:' + accent + ';background:#f3f7fe;background:color-mix(in srgb,' + accent + ' 7%,#fff);}' +
    '.' + prefix + '-input:focus-visible + .' + prefix + '-card{outline:2px solid #4f46e5;outline-offset:2px;}' +
    '.' + prefix + '-icon{font-size:22px;flex-shrink:0;line-height:1.3;}' +
    '.' + prefix + '-text{display:flex;flex-direction:column;gap:3px;}' +
    '.' + prefix + '-label{font-size:15px;font-weight:600;color:#111827;}' +
    '.' + prefix + '-desc{font-size:13px;color:var(--muted,#5f6368);}' +
    '@media (prefers-reduced-motion:reduce){.' + prefix + '-card{transition:none;}}' +
    '</style>' +
    '<div class="' + prefix + '-wrap" role="group"' + groupLabel + '>' +
    labelHtml +
    '<div class="' + prefix + '-grid">' + cardsHtml + '</div>' +
    submitHtml +
    '</div>';
};

_RENDERERS['feedback_prompt'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var promptText = b.prompt_text || 'Was this helpful?';
  var mode = b.mode || 'thumbs';
  var name = b.name || ('feedback_' + uid);

  if (mode === 'stars') {
    // Row-reverse trick: render star inputs in reverse order (5 down to 1)
    // so CSS sibling selectors work for "fill all stars up to selected"
    var starsHtml = '';
    for (var s = 5; s >= 1; s--) {
      var sid = 'star-' + uid + '-' + s;
      starsHtml +=
        '<input type="radio" id="' + sid + '" name="' + _esc(name) + '" value="' + s + '" class="fp-star-input-' + uid + '">' +
        '<label for="' + sid + '" class="fp-star-label-' + uid + '" title="' + s + ' star' + (s > 1 ? 's' : '') + '">&#9733;</label>';
    }

    return '<style>' +
      '.fp-wrap-' + uid + '{margin:1rem 0;padding:16px;background:#fff;border-radius:10px;border:1px solid #e5e7eb;display:inline-block;}' +
      '.fp-prompt-' + uid + '{font-size:15px;font-weight:600;color:#374151;margin-bottom:10px;}' +
      '.fp-stars-' + uid + '{display:flex;flex-direction:row-reverse;gap:4px;justify-content:flex-end;}' +
      '.fp-star-input-' + uid + '{position:absolute;opacity:0;width:0;height:0;}' +
      '.fp-star-input-' + uid + ':focus-visible{position:static;opacity:1;width:auto;height:auto;outline:2px solid #4f46e5;outline-offset:2px;}' +
      '.fp-star-label-' + uid + '{font-size:28px;color:#d1d5db;cursor:pointer;transition:color 0.1s;}' +
      '.fp-star-label-' + uid + ':hover,.fp-star-label-' + uid + ':hover ~ .fp-star-label-' + uid + '{color:#f59e0b;}' +
      '.fp-star-input-' + uid + ':checked ~ .fp-star-label-' + uid + '{color:#f59e0b;}' +
      '.fp-thankyou-' + uid + '{display:none;font-size:14px;color:#7c3aed;font-weight:600;margin-top:8px;}' +
      '.fp-star-input-' + uid + ':checked ~ .fp-thankyou-' + uid + '{display:block;}' +
      '</style>' +
      '<div class="fp-wrap-' + uid + '">' +
      '<div class="fp-prompt-' + uid + '">' + _esc(promptText) + '</div>' +
      '<div class="fp-stars-' + uid + '">' +
      starsHtml +
      '<span class="fp-thankyou-' + uid + '">Thanks for your rating!</span>' +
      '</div>' +
      '</div>';
  }

  // Thumbs mode
  var upId = 'fp-up-' + uid;
  var downId = 'fp-down-' + uid;

  return '<style>' +
    '.fp-wrap-' + uid + '{margin:1rem 0;padding:16px;background:#fff;border-radius:10px;border:1px solid #e5e7eb;display:inline-block;}' +
    '.fp-prompt-' + uid + '{font-size:15px;font-weight:600;color:#374151;margin-bottom:10px;}' +
    '.fp-thumbs-' + uid + '{display:flex;gap:12px;align-items:center;}' +
    '.fp-thumb-input-' + uid + '{position:absolute;opacity:0;width:0;height:0;}' +
    '.fp-thumb-input-' + uid + ':focus-visible{position:static;opacity:1;width:auto;height:auto;outline:2px solid #4f46e5;outline-offset:2px;}' +
    '.fp-thumb-label-' + uid + '{font-size:26px;cursor:pointer;padding:6px 10px;border-radius:8px;border:2px solid transparent;transition:background 0.15s,border-color 0.15s;}' +
    '.fp-thumb-label-' + uid + ':hover{background:#f3f4f6;}' +
    '#' + upId + ':checked ~ .fp-thumbs-' + uid + ' .fp-thumb-up-' + uid + '{background:#dcfce7;border-color:#16a34a;}' +
    '#' + downId + ':checked ~ .fp-thumbs-' + uid + ' .fp-thumb-down-' + uid + '{background:#fee2e2;border-color:#dc2626;}' +
    '.fp-thankyou-' + uid + '{display:none;font-size:14px;color:#7c3aed;font-weight:600;margin-left:8px;}' +
    '#' + upId + ':checked ~ .fp-thumbs-' + uid + ' .fp-thankyou-' + uid + '{display:inline;}' +
    '#' + downId + ':checked ~ .fp-thumbs-' + uid + ' .fp-thankyou-' + uid + '{display:inline;}' +
    '</style>' +
    '<div class="fp-wrap-' + uid + '">' +
    '<div class="fp-prompt-' + uid + '">' + _esc(promptText) + '</div>' +
    '<input type="radio" id="' + upId + '" name="' + _esc(name) + '" value="up" class="fp-thumb-input-' + uid + '">' +
    '<input type="radio" id="' + downId + '" name="' + _esc(name) + '" value="down" class="fp-thumb-input-' + uid + '">' +
    '<div class="fp-thumbs-' + uid + '">' +
    '<label for="' + upId + '" class="fp-thumb-label-' + uid + ' fp-thumb-up-' + uid + '" title="Helpful">&#128077;</label>' +
    '<label for="' + downId + '" class="fp-thumb-label-' + uid + ' fp-thumb-down-' + uid + '" title="Not helpful">&#128078;</label>' +
    '<span class="fp-thankyou-' + uid + '">Thanks for your feedback!</span>' +
    '</div>' +
    '</div>';
};

// === Comparison / Feature Atoms ===

_RENDERERS['pros_cons_list'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  // Schema's field is `subject`; this read the non-existent `title`, so the heading never
  // appeared for a payload sent under the real field name (surface-parity debt). 2026-09-27.
  var title = b.subject || b.title || '';
  var pros = b.pros || [];
  var cons = b.cons || [];

  var prosHtml = '';
  for (var i = 0; i < pros.length; i++) {
    prosHtml += '<li data-cb="item" data-key="' + _esc(String(pros[i])) + '" class="pcl-pro-item-' + uid + '"><span class="pcl-pro-icon-' + uid + '">&#10003;</span><span data-cb="label" data-key="' + _esc(String(pros[i])) + '">' + _esc(pros[i]) + '</span></li>';
  }

  var consHtml = '';
  for (var j = 0; j < cons.length; j++) {
    consHtml += '<li data-cb="item" data-key="' + _esc(String(cons[j])) + '" class="pcl-con-item-' + uid + '"><span class="pcl-con-icon-' + uid + '">&#10007;</span><span data-cb="label" data-key="' + _esc(String(cons[j])) + '">' + _esc(cons[j]) + '</span></li>';
  }

  return '<style>' +
    '.pcl-wrap-' + uid + '{margin:1rem 0;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;}' +
    '.pcl-title-' + uid + '{font-size:16px;font-weight:700;color:#111827;padding:14px 16px;border-bottom:1px solid #e5e7eb;background:#f9fafb;}' +
    '.pcl-cols-' + uid + '{display:grid;grid-template-columns:1fr 1fr;}' +
    '.pcl-col-' + uid + '{padding:16px;}' +
    '.pcl-col-pros-' + uid + '{border-right:1px solid #e5e7eb;background:#f0fdf4;}' +
    '.pcl-col-cons-' + uid + '{background:#fff5f5;}' +
    '.pcl-col-header-' + uid + '{font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:10px;}' +
    '.pcl-col-pros-' + uid + ' .pcl-col-header-' + uid + '{color:#11813b;}' +
    '.pcl-col-cons-' + uid + ' .pcl-col-header-' + uid + '{color:#dc2626;}' +
    '.pcl-list-' + uid + '{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:8px;}' +
    '.pcl-pro-item-' + uid + ',.pcl-con-item-' + uid + '{display:flex;align-items:flex-start;gap:8px;font-size:14px;color:#374151;}' +
    '.pcl-pro-icon-' + uid + '{color:#11813b;font-weight:700;flex-shrink:0;margin-top:1px;}' +
    '.pcl-con-icon-' + uid + '{color:#dc2626;font-weight:700;flex-shrink:0;margin-top:1px;}' +
    '</style>' +
    '<div class="pcl-wrap-' + uid + '">' +
    (title ? '<div class="pcl-title-' + uid + '">' + _esc(title) + '</div>' : '') +
    '<div class="pcl-cols-' + uid + '">' +
    '<div class="pcl-col-' + uid + ' pcl-col-pros-' + uid + '">' +
    '<div class="pcl-col-header-' + uid + '">Pros</div>' +
    '<ul class="pcl-list-' + uid + '">' + prosHtml + '</ul>' +
    '</div>' +
    '<div class="pcl-col-' + uid + ' pcl-col-cons-' + uid + '">' +
    '<div class="pcl-col-header-' + uid + '">Cons</div>' +
    '<ul class="pcl-list-' + uid + '">' + consHtml + '</ul>' +
    '</div>' +
    '</div>' +
    '</div>';
};

_RENDERERS['pricing_tier_card'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var name = b.name || '';
  var price = b.price || '';
  var period = b.period || '';
  var description = b.description || '';
  var features = b.features || [];
  var ctaLabel = b.cta_label || 'Get Started';
  var isRecommended = !!b.is_recommended;

  var featuresHtml = '';
  for (var i = 0; i < features.length; i++) {
    featuresHtml += '<li class="ptc-feat-' + uid + '"><span class="ptc-check-' + uid + '">&#10003;</span><span>' + _esc(features[i]) + '</span></li>';
  }

  return '<style>' +
    '.ptc-wrap-' + uid + '{position:relative;background:#fff;border-radius:12px;border:2px solid ' + (isRecommended ? '#7c3aed' : '#e5e7eb') + ';padding:24px;display:flex;flex-direction:column;gap:12px;' + (isRecommended ? 'box-shadow:0 4px 20px rgba(124,58,237,0.15);' : '') + '}' +
    '.ptc-badge-' + uid + '{position:absolute;top:-12px;left:50%;transform:translateX(-50%);background:#7c3aed;color:#fff;font-size:12px;font-weight:700;padding:3px 14px;border-radius:9999px;letter-spacing:0.05em;text-transform:uppercase;white-space:nowrap;}' +
    '.ptc-name-' + uid + '{font-size:18px;font-weight:700;color:#111827;}' +
    '.ptc-price-row-' + uid + '{display:flex;align-items:baseline;gap:4px;}' +
    '.ptc-price-' + uid + '{font-size:32px;font-weight:800;color:#111827;}' +
    '.ptc-period-' + uid + '{font-size:14px;color:var(--muted,#5f6368);}' +
    '.ptc-desc-' + uid + '{font-size:14px;color:var(--muted,#5f6368);}' +
    '.ptc-divider-' + uid + '{border:none;border-top:1px solid #e5e7eb;margin:4px 0;}' +
    '.ptc-feats-' + uid + '{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:8px;flex:1;}' +
    '.ptc-feat-' + uid + '{display:flex;align-items:flex-start;gap:8px;font-size:14px;color:#374151;}' +
    '.ptc-check-' + uid + '{color:#7c3aed;font-weight:700;flex-shrink:0;}' +
    '.ptc-cta-' + uid + '{display:block;text-align:center;background:' + (isRecommended ? '#7c3aed' : '#f3f4f6') + ';color:' + (isRecommended ? '#fff' : '#374151') + ';border:none;border-radius:8px;padding:11px 20px;font-size:15px;font-weight:600;cursor:pointer;text-decoration:none;margin-top:8px;transition:background 0.15s;}' +
    '.ptc-cta-' + uid + ':hover{background:' + (isRecommended ? '#6d28d9' : '#e5e7eb') + ';}' +
    '</style>' +
    '<div class="ptc-wrap-' + uid + '">' +
    (isRecommended ? '<div class="ptc-badge-' + uid + '">Recommended</div>' : '') +
    '<div class="ptc-name-' + uid + '">' + _esc(name) + '</div>' +
    '<div class="ptc-price-row-' + uid + '"><span class="ptc-price-' + uid + '">' + _esc(price) + '</span>' + (period ? '<span class="ptc-period-' + uid + '">/' + _esc(period) + '</span>' : '') + '</div>' +
    (description ? '<div class="ptc-desc-' + uid + '">' + _esc(description) + '</div>' : '') +
    '<hr class="ptc-divider-' + uid + '">' +
    '<ul class="ptc-feats-' + uid + '">' + featuresHtml + '</ul>' +
    '<button class="ptc-cta-' + uid + '" aria-label="' + _esc(ctaLabel + ', ' + name) + '">' + _esc(ctaLabel) + '</button>' +
    '</div>';
};

_RENDERERS['pricing_tier_group'] = function(b) {
  var tiers = b.tiers || [];
  function renderCard(t) {
    var planK = t.plan_name != null ? t.plan_name : (t.name != null ? t.name : "");
    var name = _esc(String(planK));
    var price = _esc(String(t.price != null ? t.price : ""));
    var currency = _esc(String(t.currency != null ? t.currency : "$"));
    var frequency = _esc(String(t.frequency != null ? t.frequency : ""));
    var features = t.features || [];
    var cta_label = _esc(String(t.call_to_action_label != null ? t.call_to_action_label : (t.cta_label != null ? t.cta_label : (t.cta != null ? t.cta : ""))));
    var cta_url = _esc(String(t.call_to_action_url != null ? t.call_to_action_url : (t.cta_url != null ? t.cta_url : (t.url != null ? t.url : "#"))));
    var highlighted = Boolean(t.is_highlighted != null ? t.is_highlighted : (t.highlighted != null ? t.highlighted : t.highlight));
    var border = highlighted ? "2px solid #b5432f" : "1px solid #e2e2e2";
    var bg = highlighted ? "#fdf3f0" : "#fff";
    var badge = highlighted ? (
      '<div style="position:absolute;top:-10px;left:16px;background:#b5432f;color:#fff;' +
      'font-size:0.62rem;font-weight:700;letter-spacing:0.04em;padding:2px 9px;' +
      'border-radius:20px;text-transform:uppercase;">Popular</div>'
    ) : "";
    var freq_html = frequency ? '<span style="font-size:0.75rem;font-weight:600;color:#6b6558;">/' + frequency + '</span>' : "";
    var feat_html = "";
    for (var j = 0; j < features.length; j++) {
      feat_html += '<li style="margin-bottom:6px;">' + _esc(String(features[j])) + '</li>';
    }
    var cta_html = cta_label ? (
      '<a href="' + cta_url + '" style="display:block;text-align:center;margin-top:14px;' +
      'padding:9px 14px;border-radius:8px;background:#b5432f;color:#fff;' +
      'font-size:0.85rem;font-weight:600;text-decoration:none;">' + cta_label + '</a>'
    ) : "";

    return '<div data-cb="item" data-key="' + _esc(String(planK)) + '" style="position:relative;flex:1;min-width:180px;border:' + border + ';' +
      'border-radius:12px;padding:18px 18px 20px;background:' + bg + ';font-family:system-ui,sans-serif;">' +
      badge +
      '<div data-cb="label" data-key="' + _esc(String(planK)) + '" style="font-weight:700;font-size:0.95rem;">' + name + '</div>' +
      '<div style="font-size:1.7rem;font-weight:800;margin:8px 0 10px;">' + currency + price + freq_html + '</div>' +
      '<ul style="margin:0;padding-left:18px;font-size:0.82rem;color:#4b463e;line-height:1.7;">' + feat_html + '</ul>' +
      cta_html + '</div>';
  }

  var cards = "";
  for (var i = 0; i < tiers.length; i++) {
    cards += renderCard(tiers[i]);
  }
  return '<div style="display:flex;gap:12px;flex-wrap:wrap;margin:1rem 0;">' + cards + '</div>';
};

_RENDERERS['versus_block'] = function(b) {
  var cols = '';
  [['a', '#eff6ff', 'entity_a_name', 'left', 'entity_a', 'entity_a_description', 'entity_a_image_url'], ['b', '#fdf4ff', 'entity_b_name', 'right', 'entity_b', 'entity_b_description', 'entity_b_image_url']].forEach(function(c) {
    var o = _c136Obj(b[c[3]]);
    var name = _c136Txt(b[c[2]]) || _c136Txt(o.title);
    var desc = _c136Txt(b[c[5]]);
    var rawImg = b[c[6]];
    var img = typeof rawImg === 'string' ? _hrefIsSafe(rawImg) : '';
    var lis = _c136List(o.items, 200).map(function(x) {
      return '<li style="font-size:14px;color:#374151;padding:4px 0;border-bottom:1px solid rgba(0,0,0,0.05);">' + _esc(_c136Txt(x)) + '</li>';
    }).join('');
    cols += '<div data-cb="item" data-key="' + _c136Key(name, c[4]) + '" style="padding:20px;background:' + c[1] + ';">' +
      (img ? '<img src="' + _esc(img) + '" alt="' + _esc(name) + '" style="display:block;max-width:100%;max-height:96px;margin:0 auto 12px;border-radius:8px;object-fit:contain;">' : '') +
      '<div style="font-size:16px;font-weight:700;color:#111827;margin-bottom:12px;">' + _esc(name) + '</div>' +
      (desc ? '<div style="font-size:14px;color:#4b5563;margin-bottom:12px;">' + _esc(desc) + '</div>' : '') +
      (lis ? '<ul style="list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:6px;">' + lis + '</ul>' : '') +
      '</div>';
    if (c[0] === 'a') {
      cols += '<div style="display:flex;align-items:center;justify-content:center;padding:0 12px;background:#fff;border-left:1px solid #e5e7eb;border-right:1px solid #e5e7eb;">' +
        '<span style="font-size:16px;font-weight:800;color:var(--muted,#5f6368);writing-mode:vertical-lr;letter-spacing:0.1em;">VS</span></div>';
    }
  });
  var metric = _c136Txt(b.metric_label);
  var pts = _c136Names(b.comparison_points).filter(function(p) { return p; }).map(function(p) { return '<li>' + _esc(p) + '</li>'; }).join('');
  return '<div style="margin:1rem 0;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;">' +
    (metric ? '<div style="text-align:center;font-size:13px;font-weight:600;color:var(--muted,#5f6368);background:#f9fafb;padding:8px;border-bottom:1px solid #e5e7eb;text-transform:uppercase;letter-spacing:0.04em;">' + _esc(metric) + '</div>' : '') +
    '<div style="display:grid;grid-template-columns:1fr auto 1fr;">' + cols + '</div>' +
    (pts ? '<div style="padding:14px 20px;border-top:1px solid #e5e7eb;"><div style="font-size:12px;font-weight:700;color:var(--muted,#5f6368);text-transform:uppercase;letter-spacing:0.04em;margin-bottom:6px;">Compared on</div>' +
      '<ul style="margin:0;padding-left:20px;font-size:14px;color:#374151;">' + pts + '</ul></div>' : '') +
    '</div>';
};

_RENDERERS['feature_matrix'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var tiers = b.tiers || [];
  var features = b.features || [];

  var headerHtml = '<th class="fm-th-' + uid + ' fm-th-feat-' + uid + '">Feature</th>';
  for (var t = 0; t < tiers.length; t++) {
    headerHtml += '<th class="fm-th-' + uid + '">' + _esc(tiers[t]) + '</th>';
  }

  var rowsHtml = '';
  for (var i = 0; i < features.length; i++) {
    var feat = features[i];
    var featName = feat.name || '';
    var k = _esc(String(featName));
    var tierVals = feat.tiers || {};
    var rowHtml = '<td data-cb="label" data-key="' + k + '" class="fm-td-' + uid + ' fm-td-feat-' + uid + '">' + _esc(featName) + '</td>';
    for (var j = 0; j < tiers.length; j++) {
      var tierName = tiers[j];
      var val = tierVals[tierName];
      var cell;
      if (val === true || val === 'true') {
        cell = '<span class="fm-yes-' + uid + '">&#10003;</span>';
      } else if (val === false || val === 'false' || val === undefined || val === null) {
        cell = '<span class="fm-no-' + uid + '">&#10007;</span>';
      } else {
        cell = '<span class="fm-val-' + uid + '">' + _esc(String(val)) + '</span>';
      }
      rowHtml += '<td class="fm-td-' + uid + ' fm-td-center-' + uid + '">' + cell + '</td>';
    }
    rowsHtml += '<tr data-cb="item" data-key="' + k + '" class="fm-tr-' + uid + '">' + rowHtml + '</tr>';
  }

  return '<style>' +
    '.fm-wrap-' + uid + '{margin:1rem 0;overflow-x:auto;border-radius:10px;border:1px solid #e5e7eb;}' +
    '.fm-table-' + uid + '{width:100%;border-collapse:collapse;font-size:14px;}' +
    '.fm-th-' + uid + '{background:#7c3aed;color:#fff;padding:11px 16px;text-align:center;font-weight:700;font-size:13px;}' +
    '.fm-th-feat-' + uid + '{text-align:left;background:#6d28d9;}' +
    '.fm-td-' + uid + '{padding:11px 16px;border-bottom:1px solid #f3f4f6;color:#374151;}' +
    '.fm-td-center-' + uid + '{text-align:center;}' +
    '.fm-td-feat-' + uid + '{font-weight:600;color:#111827;}' +
    '.fm-tr-' + uid + ':last-child td{border-bottom:none;}' +
    '.fm-tr-' + uid + ':hover td{background:#faf5ff;}' +
    '.fm-yes-' + uid + '{color:#16a34a;font-weight:700;font-size:16px;}' +
    '.fm-no-' + uid + '{color:#dc2626;font-size:16px;}' +
    '.fm-val-' + uid + '{color:#374151;}' +
    '</style>' +
    '<div class="fm-wrap-' + uid + '">' +
    '<table class="fm-table-' + uid + '">' +
    '<thead><tr>' + headerHtml + '</tr></thead>' +
    '<tbody>' + rowsHtml + '</tbody>' +
    '</table>' +
    '</div>';
};

_RENDERERS['side_by_side_spec'] = function(b) {
  var specs = Array.isArray(b.specs) ? b.specs : null;
  var panes = '';
  [['a', 'item_a_name', 'left', 'item_a'], ['b', 'item_b_name', 'right', 'item_b']].forEach(function(c) {
    var o = _c136Obj(b[c[2]]);
    var name = _c136Txt(b[c[1]]) || _c136Txt(o.title);
    var rows;
    if (specs !== null) {
      rows = specs.slice(0, 200).map(function(s) { s = _c136Obj(s); return [_c136Txt(s.name) || _c136Txt(s.label), _c136Txt(s[c[3]])]; });
    } else {
      rows = _c136List(o.specs, 200).map(function(s) { s = _c136Obj(s); return [_c136Txt(s.label), _c136Txt(s.value)]; });
    }
    var trs = '';
    rows.forEach(function(r, i) {
      var k = _c136Key(r[0], 'spec ' + (i + 1)) + (c[0] === 'a' ? '' : ' (B)');
      trs += '<tr data-cb="item" data-key="' + k + '"' + (i % 2 ? ' style="background:#f9fafb;"' : '') + '><td style="padding:9px 16px;color:var(--muted,#5f6368);font-weight:500;width:45%;border-bottom:1px solid #f3f4f6;">' + _esc(r[0]) +
        '</td><td style="padding:9px 16px;color:#111827;font-weight:600;border-bottom:1px solid #f3f4f6;">' + _esc(r[1]) + '</td></tr>';
    });
    panes += '<div' + (c[0] === 'b' ? ' style="border-left:1px solid #e5e7eb;"' : '') + '><div style="font-size:15px;font-weight:700;color:#fff;background:#7c3aed;padding:12px 16px;">' +
      _esc(name) + '</div><table style="width:100%;border-collapse:collapse;font-size:14px;"><tbody>' + trs + '</tbody></table></div>';
  });
  return '<div style="margin:1rem 0;display:grid;grid-template-columns:1fr 1fr;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;">' + panes + '</div>';
};

_RENDERERS['product_spec_table'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var specs = b.specs || [];
  // Schema's field is `product_name`; this read the non-existent `title`, so the heading
  // never appeared (surface-parity debt). 2026-09-27.
  var title = b.product_name || b.title || '';

  var rowsHtml = '';
  for (var i = 0; i < specs.length; i++) {
    var s = specs[i];
    var note = s.note || '';
    var specK = s.key || s.name || s.label || '';
    rowsHtml +=
      '<tr data-cb="item" data-key="' + _esc(String(specK)) + '" class="pst-tr-' + uid + '">' +
      '<td data-cb="label" data-key="' + _esc(String(specK)) + '" class="pst-td-label-' + uid + '">' + _esc(s.label || '') + '</td>' +
      '<td class="pst-td-val-' + uid + '">' +
      _esc(s.value || '') +
      (note ? '<span class="pst-note-' + uid + '"> &mdash; ' + _esc(note) + '</span>' : '') +
      '</td>' +
      '</tr>';
  }

  return '<style>' +
    '.pst-wrap-' + uid + '{margin:1rem 0;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;}' +
    (title ? '.pst-title-' + uid + '{font-size:15px;font-weight:700;color:#111827;background:#f9fafb;padding:12px 16px;border-bottom:1px solid #e5e7eb;}' : '') +
    '.pst-table-' + uid + '{width:100%;border-collapse:collapse;font-size:14px;}' +
    '.pst-tr-' + uid + ':nth-child(even){background:#f9fafb;}' +
    '.pst-td-label-' + uid + '{padding:10px 16px;color:var(--muted,#5f6368);font-weight:600;width:40%;border-bottom:1px solid #f3f4f6;vertical-align:top;}' +
    '.pst-td-val-' + uid + '{padding:10px 16px;color:#111827;border-bottom:1px solid #f3f4f6;vertical-align:top;}' +
    '.pst-note-' + uid + '{color:var(--muted,#5f6368);font-size:12px;}' +
    '.pst-tr-' + uid + ':last-child td{border-bottom:none;}' +
    '</style>' +
    '<div class="pst-wrap-' + uid + '">' +
    (title ? '<div class="pst-title-' + uid + '">' + _esc(title) + '</div>' : '') +
    '<table class="pst-table-' + uid + '"><tbody>' + rowsHtml + '</tbody></table>' +
    '</div>';
};

_RENDERERS['comparison_grid'] = function(b) {
  var products = _c136Names(b.products);
  var feats = _c136List(b.features, 200);
  var ncols = products.length;
  feats.forEach(function(f) {
    if (f && typeof f === 'object' && Array.isArray(f.values)) ncols = Math.max(ncols, Math.min(f.values.length, 50));
  });
  ncols = Math.min(ncols, 50);
  var table = '';
  if (products.length || feats.length) {
    var th = 'padding:11px 16px;text-align:center;background:#7c3aed;color:#fff;font-size:13px;font-weight:700;';
    var head = '<th style="padding:11px 16px;text-align:left;background:#6d28d9;color:#fff;font-size:13px;font-weight:700;">Feature</th>';
    for (var j = 0; j < ncols; j++) {
      var p = j < products.length ? products[j] : '';
      head += p ? '<th data-cb="label" data-key="' + _c136Key(p, 'product ' + (j + 1)) + '" style="' + th + '">' + _esc(p) + '</th>' : '<th style="' + th + '">Product ' + (j + 1) + '</th>';
    }
    var rows = '';
    feats.forEach(function(f, i) {
      var isObj = f && typeof f === 'object' && !Array.isArray(f);
      var o = isObj ? f : {};
      var name = isObj ? (_c136Txt(o.name) || _c136Txt(o.label)) : _c136Txt(f);
      var vals = _c136List(o.values, 50);
      var cells = '';
      for (var j2 = 0; j2 < ncols; j2++) {
        var v = j2 < vals.length ? vals[j2] : null, c;
        if (v === true || v === 'true') c = '<span style="color:#16a34a;font-weight:700;font-size:16px;">&#10003;</span>';
        else if (v === false || v === 'false') c = '<span style="color:#dc2626;font-size:16px;">&#10007;</span>';
        else c = _esc(_c136Txt(v));
        cells += '<td style="padding:11px 16px;border-bottom:1px solid #f3f4f6;color:#374151;text-align:center;">' + c + '</td>';
      }
      rows += '<tr data-cb="item" data-key="' + _c136Key(name, 'feature ' + (i + 1)) + '"><td style="padding:11px 16px;border-bottom:1px solid #f3f4f6;font-weight:600;color:#111827;">' +
        _esc(name) + '</td>' + cells + '</tr>';
    });
    table = '<div style="overflow-x:auto;border:1px solid #e5e7eb;border-radius:10px;"><table style="width:100%;border-collapse:collapse;font-size:14px;">' +
      '<thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  var cards = '';
  _c136List(b.items, 200).forEach(function(it, i) {
    var o = _c136Obj(it);
    var name = _c136Txt(o.name);
    var hl = o.highlight === true || o.highlight === 'true' || o.highlight === 1;
    cards += '<div data-cb="item" data-key="' + _c136Key(name, 'item ' + (i + 1)) + '" style="padding:16px;border:1.5px solid ' + (hl ? '#7c3aed' : '#e5e7eb') +
      ';border-radius:10px;background:' + (hl ? '#faf5ff' : '#fff') + ';text-align:center;">' +
      '<div style="font-size:22px;font-weight:800;color:#7c3aed;margin-bottom:4px;">' + _esc(_c136Txt(o.value)) + '</div>' +
      '<div style="font-size:13px;color:var(--muted,#5f6368);font-weight:500;">' + _esc(name) + '</div></div>';
  });
  var title = _c136Txt(b.title);
  return '<div style="margin:1rem 0;">' +
    (title ? '<div style="font-size:16px;font-weight:700;color:#111827;margin-bottom:12px;">' + _esc(title) + '</div>' : '') +
    table +
    (cards ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;' + (table ? 'margin-top:12px;' : '') + '">' + cards + '</div>' : '') +
    '</div>';
};

_RENDERERS['linkedin_post_image'] = function(b) {
  var mode   = b.mode || 'conviction_card';
  var accent = b.accent || '#9864f1';

  var hint = '<div style="margin-top:8px;text-align:center;font-size:0.72rem;color:#6e767d;">' +
    'LinkedIn post image &mdash; screenshot at 1.91:1 ratio</div>';

  // ── conviction_card ─────────────────────────────────────────────────────────
  if (mode === 'conviction_card') {
    var quote = b.quote || '';
    var attr  = b.attribution || '';
    var attrHtml = attr
      ? '<div style="margin-top:20px;font-size:0.82rem;letter-spacing:0.06em;' +
        'font-family:monospace;color:' + _esc(accent) + ';">' + _esc(attr) + '</div>'
      : '';
    return '<div style="aspect-ratio:1.91/1;background:#0f172a;border-radius:12px;' +
      'display:flex;align-items:center;justify-content:center;padding:48px;' +
      'position:relative;overflow:hidden;margin:1.5rem 0;">' +
      '<div style="position:absolute;bottom:0;left:0;right:0;height:4px;' +
      'background:linear-gradient(90deg,' + _esc(accent) + ',#3b82f6);"></div>' +
      '<div style="text-align:center;max-width:80%;">' +
      '<div style="font-size:clamp(1rem,3vw,1.7rem);color:#f1f5f9;font-weight:700;' +
      'line-height:1.45;font-style:italic;">"' + _esc(quote) + '"</div>' +
      attrHtml + '</div></div>' + hint;
  }

  // ── split_screenshot ────────────────────────────────────────────────────────
  if (mode === 'split_screenshot') {
    var left    = b.left  || {};
    var right   = b.right || {};
    var caption = b.caption || '';
    function _panel(side, borderRight) {
      var label = side.label || '';
      var url   = side.url   || '';
      var br    = borderRight ? 'border-right:1px solid #e0e0e0;' : '';
      var lbl   = label
        ? '<div style="padding:7px 12px;font-size:0.68rem;font-weight:700;' +
          'color:#5f6368;background:#f1f3f4;border-bottom:1px solid #e0e0e0;' +
          'letter-spacing:0.05em;text-transform:uppercase;">' + _esc(label) + '</div>'
        : '';
      var img = url
        ? '<img src="' + _esc(url) + '" style="width:100%;height:100%;object-fit:cover;' +
          'object-position:top;display:block;"/>'
        : '<div style="flex:1;display:flex;align-items:center;justify-content:center;' +
          'background:#f8f9fa;color:#6e767d;font-size:0.8rem;">screenshot</div>';
      return '<div style="flex:1;display:flex;flex-direction:column;' + br + 'overflow:hidden;">' +
        lbl + img + '</div>';
    }
    var cap = caption
      ? '<div style="padding:10px 16px;font-size:0.78rem;color:#5f6368;text-align:center;' +
        'border-top:1px solid #e0e0e0;background:#f8f9fa;">' + _esc(caption) + '</div>'
      : '';
    return '<div style="aspect-ratio:1.91/1;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);' +
      'overflow:hidden;display:flex;flex-direction:column;margin:1.5rem 0;' +
      'box-shadow:0 2px 8px rgba(0,0,0,0.08);">' +
      '<div style="flex:1;display:flex;overflow:hidden;">' +
      _panel(left, true) + _panel(right, false) + '</div>' + cap + '</div>' + hint;
  }

  // ── architecture_diagram ────────────────────────────────────────────────────
  if (mode === 'architecture_diagram') {
    var inputs  = b.inputs  || [];
    var runtime = b.runtime || 'Runtime';
    var outputs = b.outputs || [];
    var caption = b.caption || '';
    function _boxes(items, fill, border, color) {
      return '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">' +
        items.map(function(i) {
          return '<div style="background:' + fill + ';border:1.5px solid ' + border + ';' +
            'border-radius:8px;padding:9px 16px;font-size:0.78rem;font-weight:600;' +
            'color:' + color + ';text-align:center;white-space:nowrap;">' + _esc(i.label || '') + '</div>';
        }).join('') + '</div>';
    }
    var arrow = '<div style="text-align:center;color:#6e767d;font-size:1.1rem;margin:6px 0;">↓</div>';
    var runtimeBox = '<div style="background:#1e40af;border:2px solid #3b82f6;border-radius:10px;' +
      'padding:12px 24px;font-size:0.88rem;font-weight:700;color:#fff;' +
      'text-align:center;margin:0 auto;max-width:340px;">' + _esc(runtime) + '</div>';
    var capHtml = caption
      ? '<div style="font-size:0.75rem;color:#5f6368;text-align:center;margin-top:14px;' +
        'font-style:italic;">' + _esc(caption) + '</div>'
      : '';
    return '<div style="aspect-ratio:1.91/1;background:#f8f9fa;border:1px solid #e0e0e0;' +
      'border-radius:12px;display:flex;flex-direction:column;align-items:center;' +
      'justify-content:center;padding:32px;margin:1.5rem 0;">' +
      _boxes(inputs, '#e8f0fe', '#4285f4', '#1967d2') +
      arrow + runtimeBox + arrow +
      _boxes(outputs, '#e6f4ea', '#34a853', '#1e7e34') +
      capHtml + '</div>' + hint;
  }

  // ── pipeline ────────────────────────────────────────────────────────────────
  if (mode === 'pipeline') {
    var steps   = b.steps   || [];
    var arrows  = b.arrows  || [];
    var caption = b.caption || '';
    var parts = [];
    steps.forEach(function(step, i) {
      var sublabel = step.sublabel ? '<div style="font-size:0.65rem;font-weight:400;color:' + _esc(accent) + ';margin-top:4px;letter-spacing:0.03em;">' + _esc(step.sublabel) + '</div>' : '';
      parts.push(
        '<div style="flex:1;min-width:0;background:#fff;border:2px solid ' + _esc(accent) + ';border-radius:10px;' +
        'padding:14px 12px;text-align:center;">' +
        '<div style="font-size:0.82rem;font-weight:700;color:#0f172a;line-height:1.3;">' + _esc(step.label || '') + '</div>' +
        sublabel + '</div>'
      );
      if (i < steps.length - 1) {
        var arrowLabel = arrows[i] ? '<div style="font-size:0.6rem;color:#6e767d;margin-top:3px;white-space:nowrap;">' + _esc(arrows[i]) + '</div>' : '';
        parts.push(
          '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;' +
          'padding:0 4px;flex-shrink:0;">' +
          '<div style="font-size:1.4rem;color:' + _esc(accent) + ';line-height:1;">→</div>' +
          arrowLabel + '</div>'
        );
      }
    });
    var capHtml = caption
      ? '<div style="font-size:0.75rem;color:#5f6368;text-align:center;margin-top:16px;font-style:italic;">' + _esc(caption) + '</div>'
      : '';
    return (
      '<div style="aspect-ratio:1.91/1;background:#f8f9fa;border:1px solid #e0e0e0;border-radius:12px;' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;padding:40px 32px;margin:1.5rem 0;">' +
      '<div style="display:flex;align-items:center;gap:6px;width:100%;">' + parts.join('') + '</div>' +
      capHtml + '</div>' + hint
    );
  }

  return '<div data-cb="node" data-key="' + _ckey(b.title, 'linkedin_post_image') + '" style="color:#6e767d;font-style:italic;padding:12px;">Unknown linkedin_post_image mode: ' + _esc(mode) + '</div>';
};

// ── Visual / Beauty ──────────────────────────────────────────────────────────

_RENDERERS['gradient_hero'] = function(b) {
  var uid      = Math.random().toString(36).substr(2, 6);
  var accent   = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var accent2  = b.accent2 || '#8b5cf6';
  var gradient = b.gradient || ('linear-gradient(135deg,' + accent + '22 0%,' + accent2 + '18 60%,#fff8 100%)');
  var align    = b.align === 'center' ? 'center' : 'left';
  return '<style>' +
    '.gh-' + uid + '{padding:48px 32px;border-radius:16px;background:' + gradient + ';margin:0 0 1.5rem;text-align:' + align + ';}' +
    '.gh-badge-' + uid + '{display:inline-block;background:' + accent + ';color:#fff;border-radius:99px;padding:3px 14px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:14px;}' +
    '.gh-title-' + uid + '{font-size:36px;font-weight:900;line-height:1.15;color:var(--text,#111827);margin-bottom:12px;letter-spacing:-0.02em;}' +
    '.gh-sub-' + uid + '{font-size:17px;color:var(--muted,#4b5563);line-height:1.6;margin-bottom:20px;max-width:600px;' + (align==='center'?'margin-left:auto;margin-right:auto;':'') + '}' +
    '.gh-cta-' + uid + '{display:inline-block;background:' + accent + ';color:#fff;border-radius:10px;padding:12px 28px;font-size:15px;font-weight:700;text-decoration:none;}' +
    '</style>' +
    '<div data-cb="node" data-key="' + _ckey(b.title, 'gradient_hero') + '" class="gh-' + uid + '">' +
    (b.badge ? '<div class="gh-badge-' + uid + '">' + _esc(b.badge) + '</div>' : '') +
    '<div class="gh-title-' + uid + '">' + _markdownToHtml(b.title || b.heading || '') + '</div>' +
    (b.subtitle || b.subtext ? '<div class="gh-sub-' + uid + '">' + _markdownToHtml(b.subtitle || b.subtext) + '</div>' : '') +
    (b.cta_label && b.cta_url ? '<a class="gh-cta-' + uid + '" href="' + _safeUrl(b.cta_url) + '">' + _esc(b.cta_label) + '</a>' : '') +
    '</div>';
};

_RENDERERS['icon_list'] = function(b) {
  var uid   = Math.random().toString(36).substr(2, 6);
  var items = b.items || [];
  var size  = b.size || 'md';
  var iconSize = size === 'lg' ? '42px' : size === 'sm' ? '28px' : '36px';
  var fontSize = size === 'lg' ? '15px' : size === 'sm' ? '13px' : '14px';
  var rowsHtml = items.map(function(item) {
    var color = item.color || b.accent || 'var(--a2ui-accent,#4f46e5)';
    var icon  = item.icon || '•';
    var k     = _esc(item.label || item.text || '');
    return '<div data-cb="item" data-key="' + k + '" style="display:flex;gap:14px;align-items:flex-start;margin-bottom:14px;">' +
      '<div style="flex:0 0 ' + iconSize + ';height:' + iconSize + ';border-radius:50%;background:' + color + '18;display:flex;align-items:center;justify-content:center;font-size:' + (size==='lg'?'20px':size==='sm'?'13px':'16px') + ';">' + _esc(icon) + '</div>' +
      '<div style="flex:1;padding-top:' + (size==='lg'?'10px':'6px') + ';">' +
      (item.label ? '<div data-cb="label" data-key="' + k + '" style="font-size:' + fontSize + ';font-weight:700;color:var(--text,#111827);margin-bottom:2px;">' + _esc(item.label) + '</div>' : '') +
      (item.text ? '<div style="font-size:' + fontSize + ';color:var(--muted,#4b5563);line-height:1.5;">' + _markdownToHtml(item.text) + '</div>' : '') +
      '</div></div>';
  }).join('');
  return (b.title ? '<div style="font-size:16px;font-weight:700;color:var(--text,#111827);margin-bottom:14px;">' + _esc(b.title) + '</div>' : '') +
    '<div style="margin:1rem 0;">' + rowsHtml + '</div>';
};

_RENDERERS['highlight_box'] = function(b) {
  var uid    = Math.random().toString(36).substr(2, 6);
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var style  = b.style || 'gradient';
  var bg = style === 'gradient'
    ? ('linear-gradient(135deg,' + accent + '18 0%,' + accent + '08 100%)')
    : style === 'solid' ? accent + '12'
    : '#fff';
  var border = style === 'outline' ? '2px solid ' + accent : '1px solid ' + accent + '30';
  return '<style>' +
    '.hb-' + uid + '{background:' + bg + ';border:' + border + ';border-radius:12px;padding:24px 28px;margin:1.5rem 0;}' +
    '.hb-icon-' + uid + '{font-size:28px;margin-bottom:10px;display:block;}' +
    '.hb-title-' + uid + '{font-size:18px;font-weight:800;color:var(--text,#111827);margin-bottom:8px;}' +
    '.hb-text-' + uid + '{font-size:14px;color:var(--text,#374151);line-height:1.65;}' +
    '</style>' +
    '<div data-cb="node" data-key="' + _ckey(b.title, 'highlight_box') + '" class="hb-' + uid + '">' +
    (b.icon ? '<span class="hb-icon-' + uid + '">' + _esc(b.icon) + '</span>' : '') +
    (b.title ? '<div class="hb-title-' + uid + '">' + _markdownToHtml(b.title) + '</div>' : '') +
    '<div class="hb-text-' + uid + '">' + _markdownToHtml(b.text || '') + '</div>' +
    '</div>';
};

_RENDERERS['two_tone_card'] = function(b) {
  var uid    = Math.random().toString(36).substr(2, 6);
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var dark   = b.header_theme === 'dark';
  var headerBg = dark ? '#0f172a' : accent;
  var headerTc = '#fff';
  return '<style>' +
    '.ttc-' + uid + '{border-radius:14px;overflow:hidden;border:1px solid var(--border,#e5e7eb);margin:1rem 0;}' +
    '.ttc-head-' + uid + '{background:' + headerBg + ';padding:20px 24px;}' +
    '.ttc-head-icon-' + uid + '{font-size:24px;margin-bottom:8px;display:block;}' +
    '.ttc-head-title-' + uid + '{font-size:18px;font-weight:800;color:' + headerTc + ';margin-bottom:4px;}' +
    '.ttc-head-sub-' + uid + '{font-size:13px;color:' + (dark?'#94a3b8':'rgba(255,255,255,0.8)') + ';}' +
    '.ttc-body-' + uid + '{background:#fff;padding:20px 24px;}' +
    '</style>' +
    '<div class="ttc-' + uid + '">' +
    '<div class="ttc-head-' + uid + '">' +
    (b.icon ? '<span class="ttc-head-icon-' + uid + '">' + _esc(b.icon) + '</span>' : '') +
    '<div class="ttc-head-title-' + uid + '">' + _esc(b.title || '') + '</div>' +
    (b.subtitle ? '<div class="ttc-head-sub-' + uid + '">' + _esc(b.subtitle) + '</div>' : '') +
    '</div>' +
    '<div class="ttc-body-' + uid + '">' + renderAtoms(b.blocks || b.content || []) + '</div>' +
    '</div>';
};

_RENDERERS['metric_row'] = function(b) {
  var uid     = Math.random().toString(36).substr(2, 6);
  var metrics = b.metrics || b.items || [];
  var cols    = Math.min(metrics.length, b.cols || 4);
  var metricsHtml = metrics.map(function(m, i) {
    var accent = m.accent || m.color || b.accent || 'var(--a2ui-accent,#4f46e5)';
    var trend  = m.trend === 'up' ? '↑' : m.trend === 'down' ? '↓' : '';
    var trendC = m.trend === 'up' ? '#16a34a' : m.trend === 'down' ? '#dc2626' : '#6b7280';
    var mk = _esc(String(m.label || m.id || m.title || m.name || i));
    return '<div data-cb="tile" data-key="' + mk + '" style="text-align:center;padding:16px 8px;">' +
      '<div style="font-size:32px;font-weight:900;color:' + accent + ';line-height:1;margin-bottom:4px;">' +
      (m.prefix ? '<span style="font-size:18px;">' + _esc(m.prefix) + '</span>' : '') +
      _esc(m.value || '') +
      (m.suffix ? '<span style="font-size:18px;">' + _esc(m.suffix) + '</span>' : '') +
      (trend ? '<span style="font-size:16px;color:' + trendC + ';margin-left:4px;">' + trend + '</span>' : '') +
      '</div>' +
      '<div data-cb="label" data-key="' + mk + '" style="font-size:12px;font-weight:600;color:var(--muted,#6b7280);text-transform:uppercase;letter-spacing:0.04em;">' + _esc(m.label || '') + '</div>' +
      (m.sub ? '<div style="font-size:11px;color:var(--muted,#9ca3af);margin-top:2px;">' + _esc(m.sub) + '</div>' : '') +
      '</div>';
  }).join('<div style="width:1px;background:var(--border,#e5e7eb);margin:12px 0;"></div>');
  var uid2 = Math.random().toString(36).substr(2, 6);
  return '<style>@media(max-width:600px){.mr-' + uid2 + '{grid-template-columns:repeat(2,1fr)!important;}}</style>' +
    '<div class="mr-' + uid2 + '" style="display:grid;grid-template-columns:repeat(' + cols + ',1fr);border:1px solid var(--border,#e5e7eb);border-radius:12px;overflow:hidden;margin:1.5rem 0;background:var(--bg,#fff);">' +
    metricsHtml + '</div>';
};

_RENDERERS['numbered_list'] = function(b) {
  var uid   = Math.random().toString(36).substr(2, 6);
  var items = b.items || [];
  var style = b.style || 'large';
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var theme = b.theme;
  var dark = theme === 'dark';

  // "cards" style — bordered card per item, ghost-number, tag pills, body
  // text. Mirrors renderers/web_article.py's _render_numbered_list
  // (added 2026-07-24 for stage-by-stage architecture breakdowns).
  if (style === 'cards') {
    var _t = _themeTokens(theme);
    var textC = _t.text;
    var dimC = _t.dim;
    var bg = _t.surface;
    var border = _t.border;
    var numC = accent + '44';  // accent-tinted ghost number, reads on both grounds
    var cardsHtml = items.map(function(item, i) {
      var num = _esc(item.number || (i + 1));
      var topBorder = i > 0 ? ('border-top:1px solid ' + border + ';') : '';
      var tagsHtml = (item.tags || []).map(function(t) {
        return '<span style="font-family:ui-monospace,monospace;font-size:10.5px;text-transform:uppercase;letter-spacing:0.05em;padding:2px 8px;border:1px solid ' + accent + '55;color:' + accent + ';border-radius:3px;margin-right:6px;">' + _esc(t) + '</span>';
      }).join('');
      var kCard = _esc(String(item.title || item.label || ''));
      return '<div data-cb="item" data-key="' + kCard + '" style="display:grid;grid-template-columns:44px 1fr;gap:14px;padding:18px 0;' + topBorder + '">'
        + '<div style="grid-row:span 2;font-size:30px;font-weight:800;color:' + numC + ';line-height:1;">' + num + '</div>'
        + '<div data-cb="label" data-key="' + kCard + '" style="font-weight:700;font-size:15px;color:' + textC + ';display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' + _esc(item.title || '') + tagsHtml + '</div>'
        + '<div style="color:' + dimC + ';font-size:13.5px;line-height:1.55;">' + _markdownToHtml(item.text || '') + '</div>'
        + '</div>';
    }).join('');
    var wrapperBg = (theme === 'dark' || theme === 'site') ? ('background:' + bg + ';border-radius:10px;padding:0 18px;') : '';
    return '<div style="' + wrapperBg + '">' + cardsHtml + '</div>';
  }

  var rowsHtml = items.map(function(item, i) {
    var num = i + 1;
    var numEl = style === 'large'
      ? '<div style="font-size:48px;font-weight:900;color:' + accent + '20;line-height:1;position:absolute;top:-8px;left:0;">' + num + '</div>'
      : '<div style="flex:0 0 28px;height:28px;border-radius:50%;background:' + accent + ';color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;">' + num + '</div>';
    var wrap = style === 'large'
      ? 'position:relative;padding-left:44px;margin-bottom:28px;'
      : 'display:flex;gap:14px;align-items:flex-start;margin-bottom:20px;';
    var kRow = _esc(String(item.title || item.label || ''));
    return '<div data-cb="item" data-key="' + kRow + '" style="' + wrap + '">' + numEl +
      '<div' + (style==='large'?' style="padding-top:4px;"':'') + '>' +
      (item.label ? '<div data-cb="label" data-key="' + kRow + '" style="font-size:15px;font-weight:700;color:var(--text,#111827);margin-bottom:3px;">' + _esc(item.label) + '</div>' : '') +
      (item.text  ? '<div style="font-size:14px;color:var(--muted,#4b5563);line-height:1.6;">' + _markdownToHtml(item.text) + '</div>' : '') +
      '</div></div>';
  }).join('');
  return (b.title ? '<div style="font-size:16px;font-weight:700;color:var(--text,#111827);margin-bottom:16px;">' + _esc(b.title) + '</div>' : '') +
    '<div style="margin:1rem 0;">' + rowsHtml + '</div>';
};

// ── Page structure ───────────────────────────────────────────────────────────

_RENDERERS['page_header'] = function(b) {
  var uid    = Math.random().toString(36).substr(2, 6);
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var theme  = b.theme;
  var dark   = theme === 'dark';
  var site   = theme === 'site';  // follow host page theme (see _themeTokens)
  // `background` now honoured in dark mode too (2026-07-24 fix, mirrors
  // web_article.py — used to be discarded unconditionally for #0f172a).
  var _t = _themeTokens(theme);
  var bg, tc, sc;
  if (site) {
    bg = b.background || _t.surface2; tc = _t.text; sc = _t.dim;
  } else {
    bg = b.background || (dark ? '#0f172a' : 'linear-gradient(135deg,' + accent + '18 0%,#fff 60%)');
    tc = dark ? '#f8fafc' : '#111827';
    sc = dark ? '#94a3b8' : '#6b7280';
  }
  // Condensed/blueprint treatment, opt-in (2026-07-24) — same rationale as
  // subheading's condensed flag.
  var titleFont = b.condensed ? "font-family:'Arial Narrow','Helvetica Neue Condensed',sans-serif;text-transform:uppercase;letter-spacing:0.03em;" : '';
  var tagFont = b.condensed ? "font-family:'Arial Narrow','Helvetica Neue Condensed',sans-serif;letter-spacing:0.08em;" : '';
  var meta = b.meta || [];
  var metaHtml = '';
  if (meta.length) {
    var borderC = site ? _t.border : (dark ? 'rgba(248,250,252,0.18)' : '#e5e7eb');
    var cells = meta.map(function(m) {
      return '<div style="padding:10px 20px 0 0;margin-right:20px;border-right:1px solid ' + borderC + ';">'
        + '<b style="color:' + tc + ';font-weight:700;">' + _esc(m.label || '') + '</b> ' + _esc(m.value || '') + '</div>';
    }).join('');
    metaHtml = '<div style="display:flex;flex-wrap:wrap;border-top:1px solid ' + borderC + ';font-family:ui-monospace,monospace;font-size:12px;color:' + sc + ';letter-spacing:0.02em;margin-top:14px;">' + cells + '</div>';
  }
  return '<style>' +
    '.ph-' + uid + '{padding:32px 28px 24px;margin:0 0 1.5rem;border-radius:14px;background:' + bg + ';border-bottom:3px solid ' + accent + ';}' +
    '.ph-icon-' + uid + '{font-size:36px;margin-bottom:10px;display:block;}' +
    '.ph-title-' + uid + '{font-size:28px;font-weight:800;color:' + tc + ';line-height:1.2;margin-bottom:6px;' + titleFont + '}' +
    '.ph-sub-' + uid + '{font-size:15px;color:' + sc + ';line-height:1.5;margin-bottom:10px;}' +
    '.ph-tag-' + uid + '{display:inline-block;background:' + accent + ';color:#fff;border-radius:99px;padding:2px 12px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;' + tagFont + '}' +
    '</style>' +
    '<div data-cb="node" data-key="' + _ckey(b.title, 'page_header') + '" class="ph-' + uid + '">' +
    (b.icon ? '<span class="ph-icon-' + uid + '">' + _esc(b.icon) + '</span>' : '') +
    '<div class="ph-title-' + uid + '">' + _markdownToHtml(b.title || '') + '</div>' +
    (b.subtitle ? '<div class="ph-sub-' + uid + '">' + _markdownToHtml(b.subtitle) + '</div>' : '') +
    (b.tag ? '<span class="ph-tag-' + uid + '">' + _esc(b.tag) + '</span>' : '') +
    metaHtml +
    '</div>';
};

_RENDERERS['back_button'] = function(b) {
  var uid    = Math.random().toString(36).substr(2, 6);
  var label  = b.label || '← Back';
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var style  = b.style || 'ghost';
  var css = style === 'outline'
    ? 'border:1.5px solid ' + accent + ';color:' + accent + ';background:var(--bg,#fff);border-radius:8px;padding:6px 16px;'
    : style === 'text'
    ? 'color:' + accent + ';background:none;padding:4px 0;'
    : 'background:' + accent + '14;color:' + accent + ';border-radius:8px;padding:6px 16px;';
  var baseStyle = 'display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer;border:none;font-family:inherit;' + css;
  var el = b.url
    ? '<a href="' + _safeUrl(b.url) + '" style="' + baseStyle + '">' + _esc(label) + '</a>'
    : b.nav_slug
    ? '<a href="' + _getWebAppUrl() + '?nav=' + _esc(b.nav_slug) + '" style="' + baseStyle + '">' + _esc(label) + '</a>'
    : '<button onclick="window.history.back()" style="' + baseStyle + '">' + _esc(label) + '</button>';
  return '<div style="margin:0.5rem 0 1rem;">' + el + '</div>';
};

_RENDERERS['section_break'] = function(b) {
  var uid    = Math.random().toString(36).substr(2, 6);
  var accent = b.accent || '#e5e7eb';
  var style  = b.style || 'line';
  var label  = b.label || '';
  var borderStyle = style === 'dashed' ? 'dashed' : style === 'dots' ? 'dotted' : 'solid';
  if (!label) {
    return '<hr style="border:none;border-top:1px ' + borderStyle + ' ' + accent + ';margin:2rem 0;" />';
  }
  return '<div style="display:flex;align-items:center;gap:12px;margin:2rem 0;">' +
    '<div style="flex:1;border-top:1px ' + borderStyle + ' ' + accent + ';"></div>' +
    '<span style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:var(--muted,#9ca3af);white-space:nowrap;">' + _esc(label) + '</span>' +
    '<div style="flex:1;border-top:1px ' + borderStyle + ' ' + accent + ';"></div>' +
    '</div>';
};

// same_tab: a chip row is often a set of OUTBOUND links, where a new tab is
// right — the surface may be an embedded iframe the reader does not want to
// lose. But the same atom is the natural fit for a row of page links WITHIN an
// app, and there _blank means every tap leaves a tab behind: navigating four
// pages on a phone ends with four tabs. Found in maison 2026-08-14, where the
// whole nav is one chip_group. Opt-in so nothing already shipped moves.
_RENDERERS['chip_group'] = function(b) {
  var labelTxt = _firstText(b.label);
  var scroll = _firstText(b.layout) === 'scroll';
  var sameTab = b.same_tab === true;
  var target = sameTab ? '_top' : '_blank';

  var rawChips = Array.isArray(b.chips) ? b.chips : [];
  var chipsHtml = [];
  var limit = Math.min(rawChips.length, 100);
  for (var i = 0; i < limit; i++) {
    var c = rawChips[i];
    var cLabel = '', cColor = '', cUrl = '', cActive = false;
    if (c !== null && typeof c === 'object' && !Array.isArray(c)) {
      cLabel = _firstText(c.label, c.text);
      cColor = _firstText(c.color);
      cUrl = _firstText(c.url);
      cActive = c.active === true;
    } else if (typeof c === 'string' || typeof c === 'number') {
      cLabel = _textLoose(c);
    } else {
      continue;
    }

    var safeColor = _safe_css(cColor, '');
    var bg = '#f3f4f6', tc = '#374151';
    if (cActive) {
      bg = safeColor ? safeColor : '#4f46e5';
      tc = '#fff';
    } else {
      if (safeColor.charAt(0) === '#' && safeColor.length === 7) {
        bg = safeColor + '18';
      } else {
        bg = '#f3f4f6';
      }
      tc = safeColor ? safeColor : '#374151';
    }

    var safeLink = _safe_href(cUrl, ['https', 'mailto']);
    var escapedLabel = _esc(cLabel);
    var ckVal = _ckey(cLabel, '');
    var style = 'display:inline-flex;align-items:center;background:' + bg + ';color:' + tc + ';border-radius:99px;padding:4px 14px;font-size:12px;font-weight:500;text-decoration:none;white-space:nowrap;cursor:' + (safeLink ? 'pointer' : 'default') + ';';

    if (safeLink) {
      var currAttr = cActive ? ' aria-current="true"' : '';
      chipsHtml.push('<a href="' + _esc(safeLink) + '" target="' + target + '" rel="noopener" data-cb="item" data-key="' + ckVal + '"' + currAttr + ' style="' + style + '">' + escapedLabel + '</a>');
    } else {
      chipsHtml.push('<span data-cb="item" data-key="' + ckVal + '" style="' + style + '">' + escapedLabel + '</span>');
    }
  }

  var wrap = scroll ? 'display:flex;flex-wrap:nowrap;overflow-x:auto;gap:8px;padding-bottom:4px;scrollbar-width:none;' : 'display:flex;flex-wrap:wrap;gap:8px;';
  var headingHtml = labelTxt ? '<div style="font-size:12px;font-weight:600;color:var(--muted,#6b7280);margin-bottom:6px;">' + _esc(labelTxt) + '</div>' : '';
  var ariaAttr = labelTxt ? ' role="group" aria-label="' + _esc(labelTxt) + '"' : '';
  return headingHtml + '<div' + ariaAttr + ' style="' + wrap + 'margin:0.75rem 0;">' + chipsHtml.join('') + '</div>';
};

// ── Layout ────────────────────────────────────────────────────────────────────

_RENDERERS['columns'] = function(b) {
  var uid  = Math.random().toString(36).substr(2, 6);
  var cols = Math.min(6, Math.max(2, parseInt(b.cols || b.columns || 2)));
  var gap  = _esc(b.gap || '1.5rem');
  var alignMap = { top: 'flex-start', center: 'center', stretch: 'stretch' };
  var align = alignMap[b.align] || 'flex-start';
  var items = b.items || [];
  var colsHtml = '';
  for (var i = 0; i < items.length; i++) {
    var colBlocks = items[i].blocks || items[i].content || [];
    colsHtml += '<div class="col-col-' + uid + '">' + renderAtoms(colBlocks) + '</div>';
  }
  return '<style>' +
    '.col-wrap-' + uid + '{display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:' + gap + ';align-items:' + align + ';margin:1.5rem 0;}' +
    '@media(max-width:600px){.col-wrap-' + uid + '{grid-template-columns:1fr;}}' +
    '.col-col-' + uid + '{min-width:0;}' +
    '</style>' +
    '<div class="col-wrap-' + uid + '">' + colsHtml + '</div>';
};

// ── People ────────────────────────────────────────────────────────────────────

_RENDERERS['person_card'] = function(b) {
  var uid    = Math.random().toString(36).substr(2, 6);
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var photo  = b.photo_url || b.photo || '';
  var tags   = b.tags || [];
  var tagsHtml = tags.map(function(t) {
    return '<span style="background:#f3f4f6;color:var(--text,#374151);border-radius:99px;padding:2px 10px;font-size:11px;font-weight:500;">' + _esc(t) + '</span>';
  }).join('');
  var linksHtml = '';
  if (b.email)    linksHtml += '<a href="mailto:' + _esc(b.email) + '" style="color:' + accent + ';font-size:12px;text-decoration:none;">✉ ' + _esc(b.email) + '</a>';
  if (b.linkedin) linksHtml += '<a href="' + _safeUrl(b.linkedin) + '" target="_blank" style="color:' + accent + ';font-size:12px;text-decoration:none;margin-left:10px;">in LinkedIn</a>';
  return '<style>' +
    '.pc-' + uid + '{border:1px solid var(--border,#e5e7eb);border-radius:12px;padding:20px;display:flex;gap:16px;align-items:flex-start;margin:0.5rem 0;background:var(--bg,#fff);}' +
    '.pc-avatar-' + uid + '{flex:0 0 56px;height:56px;border-radius:50%;object-fit:cover;background:' + accent + ';display:flex;align-items:center;justify-content:center;color:#fff;font-size:22px;font-weight:700;overflow:hidden;}' +
    '.pc-body-' + uid + '{flex:1;min-width:0;}' +
    '.pc-name-' + uid + '{font-size:16px;font-weight:700;color:var(--text,#111827);margin-bottom:2px;}' +
    '.pc-role-' + uid + '{font-size:13px;color:var(--muted,#6b7280);margin-bottom:8px;}' +
    '.pc-bio-' + uid + '{font-size:13px;color:var(--text,#374151);line-height:1.5;margin-bottom:8px;}' +
    '.pc-tags-' + uid + '{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;}' +
    '</style>' +
    '<div data-cb="node" data-key="' + _ckey(b.name, 'person_card') + '" class="pc-' + uid + '">' +
    '<div class="pc-avatar-' + uid + '">' + (photo ? '<img src="' + _esc(photo) + '" style="width:56px;height:56px;object-fit:cover;" />' : _esc((b.name || '?').charAt(0).toUpperCase())) + '</div>' +
    '<div class="pc-body-' + uid + '">' +
    '<div class="pc-name-' + uid + '">' + _esc(b.name || '') + '</div>' +
    (b.role ? '<div class="pc-role-' + uid + '">' + _esc(b.role) + '</div>' : '') +
    (b.bio  ? '<div class="pc-bio-'  + uid + '">' + _markdownToHtml(b.bio) + '</div>' : '') +
    (tagsHtml ? '<div class="pc-tags-' + uid + '">' + tagsHtml + '</div>' : '') +
    (linksHtml ? '<div>' + linksHtml + '</div>' : '') +
    '</div></div>';
};

// ── Agenda ────────────────────────────────────────────────────────────────────

_RENDERERS['agenda_block'] = function(b) {
  var uid    = Math.random().toString(36).substr(2, 6);
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var slots  = b.slots || [];
  var typeColors = { break: '#f3f4f6', keynote: '#ede9fe', workshop: '#dbeafe', panel: '#d1fae5', social: '#fef3c7' };
  var slotsHtml = slots.map(function(s) {
    var bg = typeColors[s.type] || '#fff';
    var k = s.time || s.title || '';
    return '<div data-cb="item" data-key="' + _esc(k) + '" style="display:flex;gap:0;border-bottom:1px solid #f3f4f6;">' +
      '<div style="flex:0 0 72px;padding:12px 8px;font-size:12px;font-weight:600;color:' + accent + ';border-right:2px solid ' + accent + ';text-align:right;">' + _esc(s.time || '') + '</div>' +
      '<div style="flex:1;padding:10px 14px;background:' + bg + ';">' +
      '<div style="font-size:14px;font-weight:600;color:var(--text,#111827);">' + _esc(s.title || '') + '</div>' +
      (s.speaker  ? '<div style="font-size:12px;color:var(--muted,#6b7280);margin-top:2px;">👤 ' + _esc(s.speaker) + '</div>' : '') +
      (s.location ? '<div style="font-size:12px;color:var(--muted,#6b7280);margin-top:2px;">📍 ' + _esc(s.location) + '</div>' : '') +
      (s.description ? '<div style="font-size:12px;color:var(--text,#374151);margin-top:4px;">' + _esc(s.description) + '</div>' : '') +
      (s.type ? '<div style="font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#9ca3af);margin-top:4px;">' + _esc(s.type) + '</div>' : '') +
      '</div></div>';
  }).join('');
  return '<style>.ag-' + uid + '{border:1px solid var(--border,#e5e7eb);border-radius:10px;overflow:hidden;margin:1.5rem 0;}</style>' +
    '<div class="ag-' + uid + '">' +
    (b.title || b.date ? '<div style="padding:12px 16px;background:var(--surface,#f9fafb);border-bottom:1px solid var(--border,#e5e7eb);display:flex;justify-content:space-between;align-items:center;">' +
      (b.title ? '<span style="font-size:15px;font-weight:700;color:var(--text,#111827);">' + _esc(b.title) + '</span>' : '<span></span>') +
      (b.date  ? '<span style="font-size:12px;color:var(--muted,#6b7280);">' + _esc(b.date) + '</span>' : '') +
      '</div>' : '') +
    slotsHtml + '</div>';
};

// ── Risk & Actions ────────────────────────────────────────────────────────────

_RENDERERS['risk_flag'] = function(b) {
  var uid  = Math.random().toString(36).substr(2, 6);
  var risks = b.risks || [];
  var levelCfg = {
    critical: { bg: '#fef2f2', border: '#ef4444', badge: '#b91c1c', label: 'Critical' },
    high:     { bg: '#fff7ed', border: '#f97316', badge: '#c2410c', label: 'High' },
    medium:   { bg: '#fefce8', border: '#eab308', badge: '#a16207', label: 'Medium' },
    low:      { bg: '#f0fdf4', border: '#22c55e', badge: '#15803d', label: 'Low' }
  };
  var rowsHtml = risks.map(function(r) {
    var cfg = levelCfg[r.level] || levelCfg.medium;
    return '<div style="border-left:4px solid ' + cfg.border + ';background:' + cfg.bg + ';border-radius:0 8px 8px 0;padding:12px 16px;margin-bottom:10px;">' +
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">' +
      '<span style="background:' + cfg.badge + ';color:#fff;border-radius:4px;padding:1px 8px;font-size:10px;font-weight:700;text-transform:uppercase;">' + cfg.label + '</span>' +
      '<span style="font-size:14px;font-weight:600;color:var(--text,#111827);">' + _esc(r.title || '') + '</span>' +
      '</div>' +
      (r.description ? '<div style="font-size:13px;color:var(--text,#374151);line-height:1.5;">' + _markdownToHtml(r.description) + '</div>' : '') +
      (r.mitigation  ? '<div style="font-size:12px;color:var(--muted,#6b7280);margin-top:6px;">💡 <em>' + _esc(r.mitigation) + '</em></div>' : '') +
      '</div>';
  }).join('');
  return (b.title ? '<div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#6b7280);margin-bottom:8px;">' + _esc(b.title) + '</div>' : '') + rowsHtml;
};

_RENDERERS['action_items'] = function(b) {
  var uid   = Math.random().toString(36).substr(2, 6);
  var items = b.items || [];
  var statusCfg = {
    done:        { icon: '✅', color: '#16a34a', bg: '#f0fdf4' },
    in_progress: { icon: '🔄', color: '#2563eb', bg: '#eff6ff' },
    open:        { icon: '⭕', color: '#6c7586', bg: '#fff' }
  };
  var rowsHtml = items.map(function(item, i) {
    var cfg = statusCfg[item.status] || statusCfg.open;
    var key = item.id || item.action || item.owner || String(i);
    return '<tr data-cb="item" data-key="' + _esc(key) + '" style="background:' + (i % 2 === 0 ? '#fff' : '#f9fafb') + ';">' +
      '<td style="padding:10px 14px;font-size:13px;color:var(--text,#111827);">' + _markdownToHtml(item.action || '') + '</td>' +
      '<td style="padding:10px 14px;font-size:12px;color:var(--muted,#6b7280);white-space:nowrap;">' + _esc(item.owner || '—') + '</td>' +
      '<td style="padding:10px 14px;font-size:12px;color:var(--muted,#6b7280);white-space:nowrap;">' + _esc(item.due || '—') + '</td>' +
      '<td style="padding:10px 14px;text-align:center;white-space:nowrap;"><span style="font-size:12px;color:' + cfg.color + ';background:' + cfg.bg + ';border-radius:99px;padding:2px 10px;font-weight:600;">' + cfg.icon + ' ' + _esc(item.status || 'open') + '</span></td>' +
      '</tr>';
  }).join('');
  return '<div style="margin:1.5rem 0;border:1px solid var(--border,#e5e7eb);border-radius:10px;overflow:hidden;">' +
    (b.title ? '<div style="padding:10px 16px;background:var(--surface,#f9fafb);border-bottom:1px solid var(--border,#e5e7eb);font-size:14px;font-weight:700;color:var(--text,#111827);">' + _esc(b.title) + '</div>' : '') +
    '<table style="width:100%;border-collapse:collapse;">' +
    '<thead><tr style="background:#f3f4f6;">' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#6b7280);">Action</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#6b7280);">Owner</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#6b7280);">Due</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#6b7280);">Status</th>' +
    '</tr></thead>' +
    '<tbody>' + rowsHtml + '</tbody></table></div>';
};

// ── Pure CSS visual ───────────────────────────────────────────────────────────

_RENDERERS['skill_bars'] = function(b) {
  var uid    = Math.random().toString(36).substr(2, 6);
  var skills = b.skills || b.items || [];
  var style  = b.style || 'rounded';
  var rad    = style === 'rounded' ? '99px' : '4px';
  var animate = b.animate !== false;
  var cssKey  = 'sb' + uid;
  var animCss = animate
    ? '<style>@keyframes ' + cssKey + '{from{width:0}to{width:var(--sb-w)}}.' + cssKey + '-bar{animation:' + cssKey + ' 0.9s cubic-bezier(0.4,0,0.2,1) both;}</style>'
    : '';
  var bars = skills.map(function(s, i) {
    var pct    = Math.min(100, Math.max(0, parseInt(s.value || s.percent || 0, 10)));
    var color  = s.color || s.accent || b.accent || 'var(--a2ui-accent,#4f46e5)';
    var label  = s.label || s.name || '';
    var showPct = b.show_percent !== false;
    var delay   = animate ? 'animation-delay:' + (i * 120) + 'ms;' : '';
    return '<div style="margin-bottom:14px;">' +
      '<div style="display:flex;justify-content:space-between;margin-bottom:5px;">' +
      '<span style="font-size:13px;font-weight:600;color:var(--text,#374151);">' + _esc(label) + '</span>' +
      (showPct ? '<span style="font-size:12px;color:var(--muted,#6b7280);">' + pct + '%</span>' : '') +
      '</div>' +
      '<div style="height:' + (b.height || '10') + 'px;background:var(--border,#e5e7eb);border-radius:' + rad + ';overflow:hidden;">' +
      '<div class="' + (animate ? cssKey + '-bar' : '') + '" style="height:100%;--sb-w:' + pct + '%;width:' + pct + '%;background:' + color + ';border-radius:' + rad + ';' + delay + '"></div>' +
      '</div>' +
      (s.sublabel ? '<div style="font-size:11px;color:var(--muted,#9ca3af);margin-top:3px;">' + _esc(s.sublabel) + '</div>' : '') +
      '</div>';
  }).join('');
  return animCss +
    (b.title ? '<div style="font-size:16px;font-weight:700;color:var(--text,#111827);margin-bottom:16px;">' + _esc(b.title) + '</div>' : '') +
    '<div style="margin:1rem 0;">' + bars + '</div>';
};

_RENDERERS['icon_stat_row'] = function(b) {
  var uid = _payloadUid(b);
  var rawList = Array.isArray(b.stats) ? b.stats : (Array.isArray(b.items) ? b.items : []);
  var statsList = [];
  for (var i = 0; i < rawList.length && statsList.length < 24; i++) {
    if (rawList[i] && typeof rawList[i] === 'object' && !Array.isArray(rawList[i])) {
      statsList.push(rawList[i]);
    }
  }

  var colsNum = _numLoose(b.cols);
  if (colsNum === null) colsNum = 4;
  colsNum = Math.floor(colsNum);
  if (colsNum < 1) colsNum = 1;
  if (colsNum > 8) colsNum = 8;
  var finalCols = Math.max(1, Math.min(statsList.length, colsNum));

  var defaultGlobalAccent = _textLoose(b.accent);
  var hasGlobalHex = /^#[0-9a-fA-F]{3,8}$/.test(defaultGlobalAccent);

  var itemsHtml = '';
  for (var j = 0; j < statsList.length; j++) {
    var s = statsList[j];
    var statAcc = (typeof s.accent === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(s.accent)) ? s.accent :
                  ((typeof s.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(s.color)) ? s.color : '');
    var color = '';
    var isHex = false;
    if (statAcc) {
      color = statAcc;
      isHex = true;
    } else if (hasGlobalHex) {
      color = defaultGlobalAccent;
      isHex = true;
    } else {
      color = 'var(--a2ui-accent,#4f46e5)';
      isHex = false;
    }

    var label = _textLoose(s.label);
    var value = _textLoose(s.value);
    var icon = _textLoose(s.icon);
    var prefix = _textLoose(s.prefix);
    var suffix = _textLoose(s.suffix);
    var sub = _textLoose(s.sub);

    var rawKey = label || value || icon;
    var k = _ckey(rawKey, 'stat');

    var iconHtml = '';
    if (icon) {
      iconHtml = '<div style="font-size:32px;margin-bottom:8px;">' + _esc(icon) + '</div>';
    } else {
      var dotBg = isHex ? (color + '18') : 'rgba(79,70,229,0.1)';
      iconHtml = '<div style="width:40px;height:40px;border-radius:50%;background:' + dotBg + ';margin:0 auto 8px;"></div>';
    }

    itemsHtml += '<div data-cb="tile" data-key="' + k + '" style="text-align:center;padding:20px 12px;">' +
      iconHtml +
      '<div style="font-size:28px;font-weight:900;color:' + color + ';line-height:1;margin-bottom:4px;">' +
      (prefix ? '<span style="font-size:16px;">' + _esc(prefix) + '</span>' : '') +
      _esc(value) +
      (suffix ? '<span style="font-size:16px;">' + _esc(suffix) + '</span>' : '') +
      '</div>' +
      '<div data-cb="label" data-key="' + k + '" style="font-size:12px;font-weight:600;color:var(--muted,#6b7280);text-transform:uppercase;letter-spacing:0.04em;">' + _esc(label) + '</div>' +
      (sub ? '<div style="font-size:11px;color:var(--muted,#9ca3af);margin-top:2px;">' + _esc(sub) + '</div>' : '') +
      '</div>';
  }

  return '<style>@media(max-width:600px){.isr-' + uid + '{grid-template-columns:repeat(2,1fr)!important;}}</style>' +
    '<div class="isr-' + uid + '" style="display:grid;grid-template-columns:repeat(' + finalCols + ',1fr);border:1px solid var(--border,#e5e7eb);border-radius:12px;overflow:hidden;background:var(--bg,#fff);margin:1.5rem 0;">' +
    itemsHtml + '</div>';
};

_RENDERERS['color_section'] = function(b) {
  var uid    = Math.random().toString(36).substr(2, 6);
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var style  = b.style || 'tint';
  var baseBg, tc;
  if (style === 'site') {  // follow host page theme (see _themeTokens)
    var _t = _themeTokens('site');
    baseBg = _t.surface2; tc = _t.text;
  } else {
    baseBg = style === 'tint'  ? accent + '10'
           : style === 'solid' ? accent
           : style === 'dark'  ? '#0f172a'
           : '#f8fafc';
    tc = (style === 'solid' || style === 'dark') ? '#fff' : '#111827';
  }
  // Optional grid-paper texture — mirrors renderers/web_article.py's
  // _render_color_section (added 2026-07-24, same rationale: a flat solid
  // dark fill reads as an unstyled box, not a designed technical section).
  var bg = baseBg;
  if (b.grid) {
    var gridLine = accent + ((style === 'light' || style === 'tint') ? '14' : '20');
    bg = 'linear-gradient(' + gridLine + ' 1px, transparent 1px) 0 0 / 32px 32px, '
       + 'linear-gradient(90deg, ' + gridLine + ' 1px, transparent 1px) 0 0 / 32px 32px, '
       + baseBg;
  }
  var inner = renderAtoms(b.blocks || []);
  // overflow:hidden: same margin-collapse fix as the Python renderer.
  // Optional max_width (2026-07-24): cap + centre the section.
  var maxCss = b.max_width ? ('max-width:' + b.max_width + ';margin-left:auto;margin-right:auto;') : '';
  return '<div style="background:' + bg + ';border-radius:14px;padding:' + (b.padding || '24px') + ';margin:1.5rem 0;color:' + tc + ';overflow:hidden;' + maxCss + '">' + inner + '</div>';
};

_RENDERERS['tag_cloud'] = function(b) {
  var tags = _c136List(Array.isArray(b.tags) ? b.tags : b.items, 500);
  var accent = _c136Css(b.accent, 'var(--a2ui-accent,#4f46e5)');
  var mn = Math.min(Math.max(_c136Num(b.min_size, 12), 6), 96);
  var mx = Math.max(Math.min(Math.max(_c136Num(b.max_size, 22), 6), 96), mn);
  var rng = mx - mn;
  var rows = [];
  tags.forEach(function(t) {
    var label, w, color;
    if (t && typeof t === 'object' && !Array.isArray(t)) {
      label = _c136Txt(t.label) || _c136Txt(t.text);
      w = Math.max(_c136Num(t.weight, 1), 0);
      color = _c136Css(t.color, accent);
    } else { label = _c136Txt(t); w = 1; color = accent; }
    if (label) rows.push([label, w, color]);
  });
  var maxW = rows.reduce(function(m, r) { return Math.max(m, r[1]); }, rows.length ? rows[0][1] : 1);
  if (!(maxW > 0)) maxW = 1;
  var html = '';
  rows.forEach(function(r) {
    var ratio = r[1] / maxW, color = r[2];
    var size = Math.round(mn + ratio * rng);
    var a = Math.round(10 + ratio * 25);
    var bg = /^#[0-9a-fA-F]{6}$/.test(color) ? color + ('0' + a.toString(16)).slice(-2) :
      'color-mix(in srgb,' + color + ' ' + Math.round(a / 255 * 100) + '%,transparent)';
    html += '<span data-cb="item" data-key="' + _esc(r[0]) + '" style="display:inline-block;margin:4px;padding:4px 12px;font-size:' + _c136Fmt(size) +
      'px;font-weight:' + (size > 16 ? '700' : '500') + ';color:' + _esc(color) + ';background:' + _esc(bg) +
      ';border-radius:99px;cursor:default;">' + _esc(r[0]) + '</span>';
  });
  var title = _c136Txt(b.title);
  return (title ? '<div style="font-size:16px;font-weight:700;color:var(--text,#111827);margin-bottom:14px;">' + _esc(title) + '</div>' : '') +
    '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:2px;margin:1rem 0;">' + html + '</div>';
};

_RENDERERS['step_progress'] = function(b) {
  var uid   = Math.random().toString(36).substr(2, 6);
  var steps = b.steps || [];
  var curr  = (b.current || 1) - 1;
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var items = steps.map(function(s, i) {
    var done    = i < curr;
    var active  = i === curr;
    var circBg  = done ? accent : active ? accent : '#e5e7eb';
    var circTc  = done || active ? '#fff' : '#9ca3af';
    var labelC  = active ? '#111827' : done ? '#374151' : '#9ca3af';
    var icon    = done ? '✓' : (i + 1);
    var lineHtml = i < steps.length - 1
      ? '<div style="flex:1;height:2px;background:' + (done ? accent : '#e5e7eb') + ';margin-top:-1px;"></div>'
      : '';
    return '<div style="display:flex;flex-direction:column;align-items:center;flex:1 1 0;">' +
      '<div style="display:flex;align-items:center;width:100%;">' +
      '<div style="width:28px;height:28px;border-radius:50%;background:' + circBg + ';color:' + circTc + ';display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;flex-shrink:0;">' + icon + '</div>' +
      lineHtml +
      '</div>' +
      '<div style="margin-top:6px;font-size:11px;font-weight:' + (active?'700':'500') + ';color:' + labelC + ';text-align:center;width:100%;">' + _esc(s.label || s.title || '') + '</div>' +
      '</div>';
  }).join('');
  return '<div style="display:flex;align-items:flex-start;gap:0;margin:1.5rem 0;padding:0 8px;">' + items + '</div>';
};

_RENDERERS['split_pane'] = function(b) {
  var uid    = Math.random().toString(36).substr(2, 6);
  var left   = b.left  || {};
  var right  = b.right || {};
  var leftBg  = _safe_css(left.bg  || left.background  || b.left_bg, '#f8fafc');
  var rightBg = _safe_css(right.bg || right.background || b.right_bg, '#fff');
  var leftBlocks  = renderAtoms(left.blocks  || []);
  var rightBlocks = renderAtoms(right.blocks || []);
  return '<style>@media(max-width:600px){.sp-' + uid + '{grid-template-columns:1fr!important;}.sp-' + uid + '>div:last-child{border-left:none!important;border-top:1px solid #e5e7eb;}}</style>' +
    '<div class="sp-' + uid + '" style="display:grid;grid-template-columns:1fr 1fr;border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;border:1px solid var(--border,#e5e7eb);margin:1.5rem 0;">' +
    '<div style="background:' + leftBg  + ';padding:24px;">' + leftBlocks  + '</div>' +
    '<div style="background:' + rightBg + ';padding:24px;border-left:1px solid var(--border,#e5e7eb);">' + rightBlocks + '</div>' +
    '</div>';
};


// ─── palette ─────────────────────────────────────────────────────────────────
// Motion policy, v0: three numeric scales on the palette block become :root variables that motion
// consumers read with a fallback of 1 (so a surface without a palette is unchanged). duration_scale
// 0.75 runs animations 25% faster, 1.5 is 50% slower; intensity_scale scales travel distance;
// stagger_scale scales the gap between staggered items. Clamped, then written as at most two decimals
// by integer maths so GAS and the Python twin print the same digits. A film-clock atom owns its own
// duration, so these do not reach motion_timeline. Python twin: _motion_scale_css in web_article.py.
// motion_preset names a starting feel for the three scales; any explicit scale beats it (the same rule the design
// tokens follow). calm: slower, shorter reach, looser stagger. expressive: bigger reach, wider stagger.
var _MOTION_PRESETS = {
  calm: {duration: 1.3, intensity: 0.6, stagger: 1.25},
  standard: {duration: 1, intensity: 1, stagger: 1},
  expressive: {duration: 1.1, intensity: 1.5, stagger: 1.3}
};
// reduced_motion: "fade" keeps a plain short fade for a viewer who asked for reduced motion, instead of removing
// every animation. The default ("respect", or anything else) is the old behaviour: animation off. An author can
// never turn motion ON for a viewer whose device asks for less.
function _motionPolicyVar(b) { return b.reduced_motion === 'fade' ? '--a2ui-reduced-motion:fade;' : ''; }
function _motionPolicyRules(b) {
  return b.reduced_motion === 'fade' ? '@keyframes a2ui-rm-in{from{opacity:0}}@keyframes a2ui-rm-out{to{opacity:0}}@media (prefers-reduced-motion:reduce){:root .mo-x{animation:a2ui-rm-in calc(200ms * var(--a2ui-motion-duration-scale,1)) ease both!important}:root .mo-leave[data-mo-exit]{animation:a2ui-rm-out var(--mo-exit-dur,200ms) ease both!important}:root [data-a2ui-menu] details[open]>[role=menu]{animation:a2ui-rm-in calc(160ms * var(--a2ui-motion-duration-scale,1)) ease both!important}}' : '';
}
function _motionScaleCss(b) {
  var spec = [['duration_scale', 'duration', 0.25, 3], ['intensity_scale', 'intensity', 0, 2], ['stagger_scale', 'stagger', 0, 3]];
  var pre = (typeof b.motion_preset === 'string' && Object.prototype.hasOwnProperty.call(_MOTION_PRESETS, b.motion_preset)) ? _MOTION_PRESETS[b.motion_preset] : null;
  var out = '';
  for (var i = 0; i < spec.length; i++) {
    var v = b[spec[i][0]];
    if (typeof v === 'string' && /^[0-9]+(\.[0-9]+)?$/.test(v.trim())) v = parseFloat(v);
    if ((typeof v !== 'number' || !isFinite(v)) && pre) v = pre[spec[i][1]];
    if (typeof v !== 'number' || !isFinite(v)) continue;
    var n = Math.floor(Math.min(spec[i][3], Math.max(spec[i][2], v)) * 100 + 0.5);
    var whole = Math.floor(n / 100), frac = n % 100;
    var txt = String(whole) + (frac ? '.' + (frac < 10 ? '0' : '') + String(frac).replace(/0$/, '') : '');
    out += '--a2ui-motion-' + spec[i][1] + '-scale:' + txt + ';';
  }
  return out;
}

_RENDERERS['palette'] = function(b) {
  var accent  = b.accent  || '#4f46e5';
  var accent2 = b.accent2 || b.accent || '#8b5cf6';
  var text    = b.text_color    || '';
  var bg      = b.bg_color      || '';
  var muted   = _safe_css(b.muted_color, '');
  var gap     = _safe_css(b.block_gap, '1.25rem');
  var extra   = '';
  if (text)  extra += '--text:' + _esc(text) + ';';
  if (bg)    extra += '--bg:'   + _esc(bg)   + ';';
  if (muted) extra += '--muted:' + _esc(muted) + ';';
  extra += _tokenCss(b);
  extra += _motionScaleCss({duration_scale: b.duration_scale, intensity_scale: b.intensity_scale, stagger_scale: b.stagger_scale, motion_preset: b.motion_preset});
  extra += _motionPolicyVar({reduced_motion: b.reduced_motion});
  return '<style>:root{--a2ui-accent:' + _esc(accent) + ';--a2ui-accent2:' + _esc(accent2) + ';--a2ui-block-gap:' + _esc(gap) + ';' + extra + '}' + _motionPolicyRules({reduced_motion: b.reduced_motion}) + '</style>';
};

// Wrap innerHtml in a <div style="..."> using a CLOSED-ENUM chrome recipe (see
// atoms/design-tokens.yaml `recipes:`). No override parameter FOR CHROME, deliberately --
// see _card_chrome's docstring in renderers/web_article.py (reviewed 2026-09-26,
// chrome-helper-draft.md). extraStyle is component-owned layout (padding/display/min-width),
// a different axis, appended before CHROME_STYLES so it can never win a clash with a chrome
// property. CHROME_STYLES is GENERATED DATA (atoms_tokens.gs); this wrapper is hand-written
// once per language against it, not itself generated.
function _cardChrome(innerHtml, recipe, extraStyle) {
  return '<div style="' + (extraStyle || '') + CHROME_STYLES[recipe] + '">' + innerHtml + '</div>';
}

// ─── drive_image ─────────────────────────────────────────────────────────────
// Converts a Drive file ID (or full Drive share URL) to the correct uc?export=view URL.
_RENDERERS['drive_image'] = function(b) {
  var raw = b.url || b.id || '';
  var fileId = raw;
  var m = raw.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m) fileId = m[1];
  var src = 'https://drive.google.com/uc?id=' + encodeURIComponent(fileId) + '&export=view';
  var alt = _esc(b.alt || b.caption || '');
  var caption = b.caption ? '<figcaption style="font-size:0.82rem;color:var(--muted,#6b7280);margin-top:8px;font-style:italic;">' + _esc(b.caption) + '</figcaption>' : '';
  var radius = b.rounded !== false ? 'border-radius:8px;' : '';
  var w = b.width ? 'width:' + _esc(String(b.width)) + ';' : 'max-width:100%;';
  return '<figure data-cb="node" data-key="' + _ckey(b.id, 'drive_image') + '" style="margin:1.2rem 0;text-align:center;">' +
    '<img src="' + src + '" alt="' + alt + '" style="' + w + radius + 'display:block;margin:0 auto;" loading="lazy">' +
    caption + '</figure>';
};

// ─── print_button ─────────────────────────────────────────────────────────────
_RENDERERS['print_button'] = function(b) {
  var label  = _esc(b.label  || 'Print this page');
  var align  = b.align || 'left';
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var size   = b.size === 'sm' ? '0.8rem' : b.size === 'lg' ? '1rem' : '0.875rem';
  var icon   = b.icon !== false ? '🖨️ ' : '';
  return '<div style="margin:var(--a2ui-block-gap,1.25rem) 0;text-align:' + align + ';">' +
    '<button onclick="window.print()" style="background:' + accent + ';color:#fff;border:none;border-radius:8px;padding:10px 20px;font-size:' + size + ';font-weight:600;cursor:pointer;font-family:inherit;">' +
    icon + label + '</button></div>';
};

// ─── maps_embed ───────────────────────────────────────────────────────────────
// Embeds a Google Maps location via a place name or coordinates.
// q: search query (address or place name) — shown publicly in the URL, do not put credentials here.
_RENDERERS['maps_embed'] = function(b) {
  var q       = _esc(b.q || b.query || b.location || '');
  var height  = _esc(String(b.height || '360'));
  var caption = b.caption ? '<figcaption style="font-size:0.82rem;color:var(--muted,#6b7280);margin-top:6px;">' + _esc(b.caption) + '</figcaption>' : '';
  var src     = 'https://maps.google.com/maps?q=' + encodeURIComponent(b.q || b.query || b.location || '') + '&output=embed&z=' + _esc(String(b.zoom || 14));
  return '<figure style="margin:var(--a2ui-block-gap,1.25rem) 0;">' +
    '<iframe src="' + src + '" width="100%" height="' + height + '" style="border:0;border-radius:10px;display:block;" allowfullscreen loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="' + q + '"></iframe>' +
    caption + '</figure>';
};

// ─── sheet_form ───────────────────────────────────────────────────────────────
// Renders a form whose submit calls google.script.run.a2uiSheetFormSubmit().
// Requires the a2uiSheetFormSubmit() function to be deployed server-side (Code.js).
_RENDERERS['sheet_form'] = function(b) {
  var uid      = 'sf' + Math.random().toString(36).substr(2, 6);
  var fields   = b.fields || [];
  var title    = b.title   || '';
  var submit   = _esc(b.submit_label || 'Submit');
  var accent   = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var sheet    = b.sheet || '';
  var ssId     = b.spreadsheet_id || '';
  var titleHtml = title ? '<div style="font-weight:700;font-size:1rem;color:var(--text,#111827);margin-bottom:16px;">' + _esc(title) + '</div>' : '';

  var fieldHtml = fields.map(function(f) {
    var lbl  = _esc(f.label || '');
    var name = _esc(f.name  || f.label || '');
    var req  = f.required ? ' required' : '';
    var hint = f.hint ? '<div style="font-size:0.75rem;color:var(--muted,#6b7280);margin-top:2px;">' + _esc(f.hint) + '</div>' : '';
    var fid  = uid + '-' + name;
    var inp  = '';
    var base = 'id="' + fid + '" name="' + name + '" style="width:100%;padding:8px 10px;border:1px solid var(--border,#e5e7eb);border-radius:6px;font-size:0.875rem;font-family:inherit;background:var(--bg,#fff);color:var(--text,#111827);"' + req;
    if (f.type === 'textarea') {
      inp = '<textarea ' + base + ' rows="' + (_safeNum(f.rows, 0) || 3) + '"></textarea>';
    } else if (f.type === 'select' && f.options) {
      var opts = f.options.map(function(o){ return '<option value="' + _esc(o) + '">' + _esc(o) + '</option>'; }).join('');
      inp = '<select ' + base + '>' + opts + '</select>';
    } else {
      inp = '<input type="' + _esc(f.type || 'text') + '" ' + base + ' placeholder="' + _esc(f.placeholder || '') + '">';
    }
    return '<div style="margin-bottom:12px;">' +
      '<label for="' + fid + '" style="display:block;font-size:0.82rem;font-weight:600;color:var(--text,#111827);margin-bottom:4px;">' + lbl + '</label>' +
      inp + hint + '</div>';
  }).join('');

  var spinCss = '<style>@keyframes sf-spin{to{transform:rotate(360deg)}}.sf-spinner{display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,0.4);border-top-color:#fff;border-radius:50%;animation:sf-spin 0.6s linear infinite;vertical-align:middle;margin-right:6px;}</style>';
  var script = '<script>(function(){'
    + 'var form=document.getElementById("' + uid + '");'
    + 'form.addEventListener("submit",function(e){'
    + 'e.preventDefault();'
    + 'var btn=form.querySelector("button[type=submit]");'
    + 'btn.disabled=true;btn.innerHTML="<span class=\'sf-spinner\'></span>Sending…";'
    + 'var data={};'
    + 'new FormData(form).forEach(function(v,k){data[k]=v;});'
    + 'google.script.run'
    + '.withSuccessHandler(function(){btn.innerHTML="✓ Submitted";btn.style.background="#10b981";form.reset();})'
    + '.withFailureHandler(function(err){btn.disabled=false;btn.textContent="Retry";alert("Error: "+err.message);})'
    + '.a2uiSheetFormSubmit(' + _jsJson(sheet) + ',data,' + _jsJson(ssId) + ');'
    + '});'
    + '})();</script>';

  return '<div style="margin:var(--a2ui-block-gap,1.25rem) 0;padding:20px;border:1px solid var(--border,#e5e7eb);border-radius:10px;background:var(--bg,#fff);">'
    + titleHtml
    + '<form id="' + uid + '" novalidate>'
    + fieldHtml
    + '<button type="submit" style="background:' + accent + ';color:#fff;border:none;border-radius:8px;padding:10px 24px;font-size:0.875rem;font-weight:600;cursor:pointer;font-family:inherit;">' + submit + '</button>'
    + '</form></div>'
    + script;
};

// ─── article_journey / journey_step ────────────────────────────────────────────
// Gated-sequence field report: status-badged steps down a connecting rail,
// an at-a-glance tally strip, an auto-derived stat footer. Colour is a full
// CSS-custom-property palette (see _JOURNEY_PALETTE_LIGHT/_DARK) with
// per-payload overrides via the `palette` field — journey_step reads the
// SAME vars via var(--token, fallback), so it renders sane fallback colours
// standalone and inherits the real palette only when nested inside
// article_journey. Mirrors renderers/web_article.py's _render_article_journey
// / _render_journey_step — keep both in sync if either changes.

var _JOURNEY_PALETTE_LIGHT = {
  paper: '#EDEAE1', paper_raised: '#F6F4ED', ink: '#1B1E1A', ink_soft: '#565A4E',
  line: '#D6D0BF', accent: '#8C5B16', accent_soft: '#E4D3AC', blocked: '#96432A',
  blocked_soft: '#EFDACE', cleared: '#47643F', cleared_soft: '#DBE4D2',
  mono_bg: '#23261E', mono_fg: '#EDE8DA', mono_accent: '#D5A64E'
};
var _JOURNEY_PALETTE_DARK = {
  paper: '#15160F', paper_raised: '#1D1F16', ink: '#EEEAE0', ink_soft: '#ACA997',
  line: '#34362A', accent: '#DBAD57', accent_soft: '#3A2F17', blocked: '#DD8862',
  blocked_soft: '#3B2419', cleared: '#93B382', cleared_soft: '#212F1E',
  mono_bg: '#0C0D08', mono_fg: '#ECE7D8', mono_accent: '#E7BC70'
};
var _JOURNEY_MONO = "'IBM Plex Mono',ui-monospace,'SF Mono',Menlo,Consolas,monospace";
var _JOURNEY_SERIF = "'IBM Plex Serif',Georgia,'Iowan Old Style','Times New Roman',serif";
var _JOURNEY_FONT_BASE = "https://a2uicatalog.ai/fonts/ibm-plex";
var _JOURNEY_FONT_FACES = [
  ["IBM Plex Mono", 400, "normal", "ibm-plex-mono-400.woff2"],
  ["IBM Plex Mono", 500, "normal", "ibm-plex-mono-500.woff2"],
  ["IBM Plex Mono", 600, "normal", "ibm-plex-mono-600.woff2"],
  ["IBM Plex Mono", 700, "normal", "ibm-plex-mono-700.woff2"],
  ["IBM Plex Serif", 400, "normal", "ibm-plex-serif-400.woff2"],
  ["IBM Plex Serif", 400, "italic", "ibm-plex-serif-400-italic.woff2"],
  ["IBM Plex Serif", 600, "normal", "ibm-plex-serif-600.woff2"]
];

function _journeyFontCss() {
  var faces = '';
  for (var i = 0; i < _JOURNEY_FONT_FACES.length; i++) {
    var f = _JOURNEY_FONT_FACES[i];
    faces += "@font-face{font-family:'" + f[0] + "';font-weight:" + f[1] + ";font-style:" + f[2]
      + ";font-display:swap;src:url(" + _JOURNEY_FONT_BASE + "/" + f[3] + ") format('woff2');}";
  }
  return '<style>' + faces + '</style>';
}

function _journeyPalette(b) {
  var base = {};
  var src = (b.theme === 'dark') ? _JOURNEY_PALETTE_DARK : _JOURNEY_PALETTE_LIGHT;
  for (var k in src) base[k] = src[k];
  var overrides = b.palette || {};
  for (var k2 in overrides) {
    if (base.hasOwnProperty(k2) && overrides[k2]) base[k2] = _safe_css(overrides[k2], base[k2]);
  }
  return base;
}

function _journeyMdCode(s) {
  var esc = _esc(s);
  return esc.replace(/`([^`]+)`/g, function(_, inner) {
    return '<code style="font-family:' + _JOURNEY_MONO + ';font-size:0.88em;'
      + 'background:var(--accent-soft,#E4D3AC);color:var(--accent,#8C5B16);'
      + 'padding:0.05em 0.35em;border-radius:3px;">' + inner + '</code>';
  });
}

_RENDERERS['journey_step'] = function(b) {
  var state = (b.status === 'cleared' || b.status === 'pending') ? b.status : 'blocked';
  var colorVar, softVar;
  if (state === 'cleared') {
    colorVar = 'var(--cleared,' + _JOURNEY_PALETTE_LIGHT.cleared + ')';
    softVar = 'var(--cleared-soft,' + _JOURNEY_PALETTE_LIGHT.cleared_soft + ')';
  } else {
    colorVar = 'var(--blocked,' + _JOURNEY_PALETTE_LIGHT.blocked + ')';
    softVar = 'var(--blocked-soft,' + _JOURNEY_PALETTE_LIGHT.blocked_soft + ')';
  }
  if (b.color) colorVar = _esc(b.color);

  var statusLabel = _esc(b.status_label || '');
  var statusCode = _esc(b.status_code || '');
  var title = _journeyMdCode(b.title || '');
  var body = _journeyMdCode(b.body || '');
  var quote = _journeyMdCode(b.quote || '');

  var statusRow = '';
  if (statusLabel || statusCode) {
    statusRow = '<div style="display:flex;align-items:baseline;gap:0.6rem;margin-bottom:0.5rem;flex-wrap:wrap;">'
      + (statusLabel ? '<span style="font-family:' + _JOURNEY_MONO + ';font-weight:700;font-size:0.82rem;'
         + 'padding:0.12em 0.5em;border-radius:4px;background:' + softVar + ';color:' + colorVar + ';">' + statusLabel + '</span>' : '')
      + (statusCode ? '<span style="font-family:' + _JOURNEY_MONO + ';font-size:0.8rem;color:var(--ink-soft,' + _JOURNEY_PALETTE_LIGHT.ink_soft + ');">' + statusCode + '</span>' : '')
      + '</div>';
  }

  var quoteHtml = '';
  if (quote) {
    quoteHtml = '<blockquote style="margin:0;background:var(--mono-bg,' + _JOURNEY_PALETTE_LIGHT.mono_bg + ');'
      + 'color:var(--mono-fg,' + _JOURNEY_PALETTE_LIGHT.mono_fg + ');font-family:' + _JOURNEY_MONO + ';'
      + 'font-size:0.86rem;line-height:1.6;padding:0.9rem 1.05rem;border-radius:8px;max-width:58ch;">'
      + '<span style="color:var(--mono-accent,' + _JOURNEY_PALETTE_LIGHT.mono_accent + ');font-weight:600;margin-right:0.5em;">&gt;</span>'
      + quote + '</blockquote>';
  }

  return '<div style="padding-bottom:1.6rem;">'
    + statusRow
    + (title ? '<h3 style="font-family:' + _JOURNEY_MONO + ';font-weight:600;font-size:1.08rem;line-height:1.32;'
       + 'margin:0 0 0.55rem;color:var(--ink,' + _JOURNEY_PALETTE_LIGHT.ink + ');">' + title + '</h3>' : '')
    + (body ? '<p style="margin:0 0 0.9rem;max-width:60ch;line-height:1.6;color:var(--ink,' + _JOURNEY_PALETTE_LIGHT.ink + ');">' + body + '</p>' : '')
    + quoteHtml
    + '</div>';
};

_RENDERERS['article_journey'] = function(b) {
  var pal = _journeyPalette(b);
  var cssVars = '';
  for (var k in pal) cssVars += '--' + k.replace(/_/g, '-') + ':' + pal[k] + ';';
  var steps = b.steps || [];
  var eyebrow = _esc(b.eyebrow || '');
  var title = _esc(b.title || '');
  var dek = _esc(b.dek || '');
  var closing = b.closing_note ? _journeyMdCode(b.closing_note) : '';
  var opening = b.opening_note ? _journeyMdCode(b.opening_note) : '';

  var tally = '';
  if (b.show_tally !== false && steps.length) {
    var chips = [];
    for (var i = 0; i < steps.length; i++) {
      var st = steps[i].status === 'cleared' ? 'cleared' : 'blocked';
      var bg = st === 'cleared' ? 'var(--cleared-soft)' : 'var(--blocked-soft)';
      var fg = st === 'cleared' ? 'var(--cleared)' : 'var(--blocked)';
      chips.push('<span style="font-family:' + _JOURNEY_MONO + ';font-weight:600;font-size:0.74rem;'
        + 'padding:0.22em 0.55em;border-radius:5px;background:' + bg + ';color:' + fg + ';">'
        + _esc(steps[i].status_label || '?') + '</span>');
    }
    tally = '<div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;padding:0.9rem 1rem;'
      + 'background:var(--paper-raised);border:1px solid var(--line);border-radius:12px;border-radius:var(--a2ui-radius,12px);margin-bottom:1.8rem;">'
      + '<span style="font-family:' + _JOURNEY_MONO + ';font-size:0.72rem;letter-spacing:0.07em;'
      + 'text-transform:uppercase;color:var(--ink-soft);margin-right:0.35rem;">Sequence</span>'
      + chips.join(' &rarr; ') + '</div>';
  }

  var rows = [];
  for (var i2 = 0; i2 < steps.length; i2++) {
    var step = steps[i2];
    var state = step.status === 'cleared' ? 'cleared' : 'blocked';
    var nodeBg = state === 'cleared' ? 'var(--cleared-soft)' : 'var(--blocked-soft)';
    var nodeFg = state === 'cleared' ? 'var(--cleared)' : 'var(--blocked)';
    var isLast = i2 === steps.length - 1;
    var connector = isLast ? '' : '<div style="width:1.5px;flex:1;background:var(--line);margin:0.35rem 0;min-height:1.6rem;"></div>';
    var fn = _RENDERERS[step.component || step.type || 'journey_step'] || _RENDERERS['journey_step'];
    var cardHtml = fn(step);
    var componentId = _esc(step.id || ('step-' + (i2 + 1)));
    rows.push(
      '<div data-component-id="' + componentId + '" style="display:grid;grid-template-columns:2.4rem 1fr;gap:1rem;'
      + 'scroll-margin-top:1.5rem;transition:box-shadow 0.3s,border-radius 0.3s;">'
      + '<div style="display:flex;flex-direction:column;align-items:center;">'
      + '<div style="width:2.4rem;height:2.4rem;border-radius:50%;display:flex;align-items:center;'
      + 'justify-content:center;font-family:' + _JOURNEY_MONO + ';font-weight:600;font-size:0.85rem;'
      + 'flex-shrink:0;background:' + nodeBg + ';color:' + nodeFg + ';">' + _esc(step.badge || String(i2 + 1)) + '</div>'
      + connector
      + '</div>'
      + '<div>' + cardHtml + '</div>'
      + '</div>'
    );
  }

  var statsHtml = '';
  if (b.show_stats !== false) {
    var stats = b.stats;
    if (!stats || !stats.length) {
      var blockedN = 0, clearedN = 0;
      for (var i3 = 0; i3 < steps.length; i3++) {
        if (steps[i3].status === 'cleared') clearedN++; else blockedN++;
      }
      stats = [{ value: String(blockedN), label: 'Blocking steps' }];
      if (clearedN) stats.push({ value: String(clearedN), label: 'Cleared' });
    }
    var tiles = '';
    for (var i4 = 0; i4 < stats.length; i4++) {
      tiles += '<div style="background:var(--paper-raised);padding:1rem 0.9rem;">'
        + '<span style="font-family:' + _JOURNEY_MONO + ';font-weight:700;font-size:1.5rem;color:var(--accent);'
        + 'display:block;line-height:1;margin-bottom:0.3rem;">' + _esc(stats[i4].value || '') + '</span>'
        + '<span style="font-family:' + _JOURNEY_MONO + ';font-size:0.68rem;letter-spacing:0.05em;text-transform:uppercase;'
        + 'color:var(--ink-soft);">' + _esc(stats[i4].label || '') + '</span></div>';
    }
    statsHtml = '<div style="display:grid;grid-template-columns:repeat(' + Math.max(stats.length, 1) + ',1fr);gap:1px;'
      + 'background:var(--line);border:1px solid var(--line);border-radius:10px;overflow:hidden;'
      + 'margin-top:0.5rem;">' + tiles + '</div>';
  }

  var fontCss = (b.use_plex_fonts !== false) ? _journeyFontCss() : '';

  return fontCss
    + '<div style="' + cssVars + 'font-family:' + _JOURNEY_SERIF + ';background:var(--paper);color:var(--ink);'
    + 'padding:clamp(1.4rem,4vw,2.2rem);border-radius:14px;border:1px solid var(--line);">'
    + (eyebrow ? '<div style="font-family:' + _JOURNEY_MONO + ';font-size:0.72rem;font-weight:600;letter-spacing:0.09em;'
       + 'text-transform:uppercase;color:var(--ink-soft);display:flex;align-items:center;gap:0.6em;'
       + 'margin-bottom:1rem;"><span style="width:1.5em;height:1.5px;background:var(--accent);'
       + 'display:inline-block;"></span>' + eyebrow + '</div>' : '')
    + (title ? '<h2 style="font-family:' + _JOURNEY_MONO + ';font-weight:600;font-size:clamp(1.4rem,3.6vw,1.9rem);'
       + 'line-height:1.2;margin:0 0 0.7rem;color:var(--ink);">' + title + '</h2>' : '')
    + (dek ? '<p style="font-style:italic;color:var(--ink-soft);font-size:1.05rem;max-width:46ch;'
       + 'margin:0 0 1.6rem;">' + dek + '</p>' : '')
    + (opening ? '<p style="line-height:1.65;max-width:60ch;margin:0 0 1.6rem;color:var(--ink);">' + opening + '</p>' : '')
    + tally
    + '<div style="display:flex;flex-direction:column;gap:0;">' + rows.join('') + '</div>'
    + statsHtml
    + (closing ? '<p style="font-style:italic;color:var(--ink-soft);max-width:58ch;margin:1.6rem 0 0;">' + closing + '</p>' : '')
    + '</div>';
};

// seat_map / slot_scheduler / option_plan_builder — a2ui-booking-v1, mirrors
// renderers/web_article.py's Python implementations field-for-field. See
// spec/interaction-record-v0.1.md for the summary_template / total_expr
// conventions these three follow.

function _expandSeatLayout(layout) {
  // Generic rows x cols seat-grid generator, mirrors Python's
  // _expand_seat_layout in renderers/web_article.py field-for-field. No
  // domain data: a flight grid and a cinema grid are the same generator with
  // different numbers — aisle_after_cols is what makes a 3+3 flight layout,
  // omitting it makes a plain cinema grid.
  var nRows = parseInt(layout.rows, 10) || 0;
  var nCols = parseInt(layout.cols, 10) || 0;
  var rowLabels = layout.row_labels || [];
  var colLabels = layout.col_labels || [];
  var aisleAfter = {};
  (layout.aisle_after_cols || []).forEach(function(c) { aisleAfter[c] = true; });
  var premiumRows = {};
  (layout.premium_rows || []).forEach(function(r) { premiumRows[r] = true; });
  var occupied = {};
  (layout.occupied || []).forEach(function(id) { occupied[id] = true; });
  var priceDefault = layout.price_default;
  var pricePremium = layout.price_premium;

  var grid = [];
  for (var r = 0; r < nRows; r++) {
    var rLabel = rowLabels[r] || String(r + 1);
    var isPremium = !!premiumRows[r];
    var row = [];
    for (var c = 0; c < nCols; c++) {
      var cLabel = colLabels[c] || String.fromCharCode(65 + c);
      var sid = rLabel + cLabel;
      var status = occupied[sid] ? 'occupied' : (isPremium ? 'premium' : 'available');
      var seat = { id: sid, label: sid, status: status };
      var price = (isPremium && pricePremium !== undefined) ? pricePremium : priceDefault;
      if (price !== undefined) seat.price = price;
      row.push(seat);
      if (aisleAfter[c]) row.push({ gap: true });
    }
    grid.push(row);
  }
  return grid;
}

_RENDERERS['seat_map'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var name = b.name || 'seat';
  var rows = (b.rows && b.rows.length) ? b.rows : _expandSeatLayout(b.layout || {});
  var legend = b.legend || [];
  var summaryTemplate = b.summary_template || '';
  var statusStyle = {
    available: ['#fff', '#dadce0'],
    occupied: ['#f1f3f4', '#dadce0'],
    premium: ['#fef7e0', '#f9ab00'],
    selected: ['#e8f0fe', '#1a73e8']
  };

  var rowsHtml = '';
  for (var r = 0; r < rows.length; r++) {
    var seatsHtml = '';
    var row = rows[r] || [];
    for (var s = 0; s < row.length; s++) {
      var seat = row[s];
      if (seat.gap) { seatsHtml += '<span style="width:14px;"></span>'; continue; }
      var sid = seat.id || '';
      var label = seat.label || sid;
      var status = seat.status || 'available';
      var occupied = status === 'occupied';
      var style = statusStyle[status] || statusStyle.available;
      var iid = 'sm-' + uid + '-' + r + '-' + s;
      seatsHtml +=
        '<label for="' + iid + '" class="sm-seat-' + uid + '" ' +
        'style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;' +
        'border:1.5px solid ' + style[1] + ';border-radius:6px;background:' + style[0] + ';' +
        'font-size:0.68rem;color:#3c4043;cursor:' + (occupied ? 'default' : 'pointer') + ';' +
        'opacity:' + (occupied ? '0.4' : '1') + ';">' +
        '<input type="radio" id="' + iid + '" name="' + _esc(name) + '" value="' + _esc(sid) + '" ' +
        'data-label="' + _esc(label) + '" aria-label="' + _esc(label || ('Row ' + (r + 1) + ', seat ' + (s + 1))) + '" ' + (occupied ? 'disabled' : '') + ' ' +
        'style="position:absolute;opacity:0;width:1px;height:1px;margin:0;" class="sm-input-' + uid + '">' +
        _esc(label) +
        '</label>';
    }
    rowsHtml += '<div style="display:flex;gap:6px;margin-bottom:6px;">' + seatsHtml + '</div>';
  }

  var legendHtml = '';
  if (legend.length) {
    var chips = '';
    for (var l = 0; l < legend.length; l++) {
      var item = legend[l];
      var lStyle = statusStyle[item.status || ''] || statusStyle.available;
      chips +=
        '<span style="display:inline-flex;align-items:center;gap:4px;margin-right:14px;font-size:0.75rem;color:#5f6368;">' +
        '<span style="width:10px;height:10px;border-radius:3px;background:' + lStyle[0] + ';border:1px solid ' + lStyle[1] + ';"></span>' +
        _esc(item.label || '') + '</span>';
    }
    legendHtml = '<div style="margin-top:8px;">' + chips + '</div>';
  }

  var summaryHtml = summaryTemplate
    ? '<div id="sm-summary-' + uid + '" style="margin-top:10px;font-size:0.85rem;color:#3c4043;font-weight:500;"></div>'
    : '';
  var script = summaryTemplate
    ? '<script>(function(){' +
      'var inputs=document.querySelectorAll(".sm-input-' + uid + '");' +
      'var out=document.getElementById("sm-summary-' + uid + '");' +
      'var tpl=' + _jsJson(summaryTemplate) + ';' +
      'inputs.forEach(function(inp){inp.addEventListener("change",function(){' +
      'if(out&&inp.checked)out.textContent=tpl.replace("{label}",inp.getAttribute("data-label")||"");' +
      '});});' +
      '})();</script>'
    : '';

  return '<style>.sm-seat-' + uid + ':has(input:checked){border-color:#1a73e8!important;background:#e8f0fe!important;}</style>' +
    '<div style="margin:1rem 0;">' + rowsHtml + legendHtml + summaryHtml + script + '</div>';
};

_RENDERERS['slot_scheduler'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var dates = b.dates || [];
  var confirmLabel = b.confirm_label || 'Confirm';
  var provider = b.provider || '';
  var location = b.location || '';
  var timezoneLabel = b.timezone || '';
  var summaryTemplate = b.summary_template || '';

  var datesHtml = '';
  for (var d = 0; d < dates.length; d++) {
    var day = dates[d];
    var dateStr = day.date || '';
    var slots = day.slots || [];
    var slotsHtml = '';
    for (var s = 0; s < slots.length; s++) {
      var slot = slots[s];
      var timeStr = slot.time || '';
      var available = slot.available !== false;
      var sid = 'ss-' + uid + '-' + d + '-' + s;
      slotsHtml +=
        '<label for="' + sid + '" class="ss-slot-' + uid + '" ' +
        'style="display:inline-flex;padding:6px 12px;margin:0 6px 6px 0;border:1.5px solid #dadce0;' +
        'border-radius:16px;font-size:0.8rem;cursor:' + (available ? 'pointer' : 'default') + ';' +
        'opacity:' + (available ? '1' : '0.4') + ';background:#fff;">' +
        '<input type="radio" id="' + sid + '" name="ss-slot-' + uid + '" ' +
        'data-date="' + _esc(dateStr) + '" data-time="' + _esc(timeStr) + '" ' +
        (available ? '' : 'disabled') + ' style="position:absolute;opacity:0;width:1px;height:1px;margin:0;" class="ss-input-' + uid + '">' +
        _esc(timeStr) +
        '</label>';
    }
    datesHtml +=
      '<div style="margin-bottom:10px;">' +
      '<div style="font-size:0.8rem;font-weight:600;color:#3c4043;margin-bottom:4px;">' + _esc(dateStr) + '</div>' +
      '<div>' + slotsHtml + '</div>' +
      '</div>';
  }

  var metaHtml = '';
  var metaRows = [['Provider', provider], ['Location', location], ['Timezone', timezoneLabel]];
  for (var m = 0; m < metaRows.length; m++) {
    if (metaRows[m][1]) {
      metaHtml += '<div>' + metaRows[m][0] + ': <strong>' + _esc(metaRows[m][1]) + '</strong></div>';
    }
  }

  var confirmationHtml =
    '<div id="ss-confirmation-' + uid + '" style="display:none;margin-top:12px;padding:12px 14px;' +
    'border:1.5px solid #34a853;border-radius:8px;background:#e6f4ea;font-size:0.85rem;color:#3c4043;">' +
    '<div style="font-weight:600;margin-bottom:4px;">Confirmed</div>' +
    '<div id="ss-confirmation-text-' + uid + '"></div>' +
    '</div>';

  var script =
    '<script>(function(){' +
    'var inputs=document.querySelectorAll(".ss-input-' + uid + '");' +
    'var btn=document.getElementById("ss-confirm-' + uid + '");' +
    'var conf=document.getElementById("ss-confirmation-' + uid + '");' +
    'var confText=document.getElementById("ss-confirmation-text-' + uid + '");' +
    'var picked=null;' +
    'inputs.forEach(function(inp){inp.addEventListener("change",function(){' +
    'if(inp.checked){picked={date:inp.getAttribute("data-date"),time:inp.getAttribute("data-time")};' +
    'if(btn)btn.disabled=false;}});});' +
    'if(btn)btn.addEventListener("click",function(){' +
    'if(!picked||!conf)return;' +
    'var tpl=' + _jsJson(summaryTemplate) + ';' +
    'var text=tpl.replace("{date}",picked.date).replace("{time}",picked.time);' +
    'if(confText)confText.textContent=text||(picked.date+" "+picked.time);' +
    'conf.style.display="block";' +
    '});' +
    '})();</script>';

  return '<style>.ss-slot-' + uid + ':has(input:checked){border-color:#1a73e8!important;background:#e8f0fe!important;}</style>' +
    '<div style="margin:1rem 0;">' + datesHtml + metaHtml +
    '<button id="ss-confirm-' + uid + '" disabled type="button" ' +
    'style="margin-top:8px;padding:8px 20px;border:none;border-radius:6px;background:#1a73e8;color:#fff;' +
    'font-size:0.85rem;font-weight:600;cursor:pointer;opacity:0.5;" ' +
    'onmousedown="this.style.opacity=this.disabled?0.5:1;">' + _esc(confirmLabel) + '</button>' +
    confirmationHtml + script + '</div>';
};

_RENDERERS['option_plan_builder'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var options = b.options || [];
  var totalLabel = b.total_label || 'Total';
  var summaryTemplate = b.summary_template || '';

  var optionsHtml = '';
  for (var i = 0; i < options.length; i++) {
    var opt = options[i];
    var oid = opt.id || '';
    var label = opt.label || oid;
    var priceDelta = opt.price_delta || 0;
    var defaultOn = !!opt.default_on;
    var cid = 'opb-' + uid + '-' + i;
    var sign = priceDelta >= 0 ? '+' : '';
    var rawKey = opt.id || opt.label || '';
    var keyAttr = _esc(String(rawKey));
    optionsHtml +=
      '<label data-cb="item" data-key="' + keyAttr + '" for="' + cid + '" style="display:flex;align-items:center;justify-content:space-between;' +
      'padding:8px 4px;border-bottom:1px solid #f1f3f4;cursor:pointer;font-size:0.85rem;color:#3c4043;">' +
      '<span data-cb="label" data-key="' + keyAttr + '"><input type="checkbox" id="' + cid + '" class="opb-input-' + uid + '" ' +
      'data-price="' + _esc(priceDelta) + '" data-label="' + _esc(label) + '" ' +
      (defaultOn ? 'checked' : '') + ' style="margin-right:8px;">' + _esc(label) + '</span>' +
      '<span style="color:#5f6368;">' + sign + _esc(priceDelta) + '</span>' +
      '</label>';
  }

  var summaryHtml = summaryTemplate
    ? '<div id="opb-summary-' + uid + '" style="margin-top:8px;font-size:0.8rem;color:#5f6368;"></div>'
    : '';

  var script =
    '<script>(function(){' +
    'var inputs=document.querySelectorAll(".opb-input-' + uid + '");' +
    'var totalEl=document.getElementById("opb-total-' + uid + '");' +
    'var summaryEl=document.getElementById("opb-summary-' + uid + '");' +
    'var tpl=' + _jsJson(summaryTemplate) + ';' +
    'function recompute(){' +
    'var total=0;' +
    'inputs.forEach(function(inp){if(inp.checked)total+=parseFloat(inp.getAttribute("data-price"))||0;});' +
    'if(totalEl)totalEl.textContent=total;' +
    'if(summaryEl&&tpl)summaryEl.textContent=tpl.replace("{total}",total);' +
    '}' +
    'inputs.forEach(function(inp){inp.addEventListener("change",recompute);});' +
    'recompute();' +
    '})();</script>';

  return '<div style="margin:1rem 0;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:12px 16px;">' +
    optionsHtml +
    '<div style="display:flex;justify-content:space-between;margin-top:10px;padding-top:8px;' +
    'border-top:1.5px solid #dadce0;font-weight:600;font-size:0.9rem;color:#3c4043;">' +
    '<span>' + _esc(totalLabel) + '</span><span id="opb-total-' + uid + '">0</span>' +
    '</div>' + summaryHtml + script + '</div>';
};



