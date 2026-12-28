// atoms_v1_decode.gs — A2UI v1.0 → legacy-dialect rehydration (dual-decode shim)
//
// Phase 1 (2026-07-09) lived in Code.gs and resolved only the ARRAY variant of
// ChildList. Phase 2 (2026-07-10) moves it HERE so the MCP Apps bundle gets it
// by concatenation (Code.gs is excluded from the bundle; atoms_*.gs are not),
// and adds the TEMPLATE variant per the upstream spec
// (a2ui-private/spec/a2ui-v1.0-upstream/): {componentId, path} over the
// surface dataModel, JSON Pointer resolution (RFC 6901), Child Scope for
// relative paths, the @index system function, DataBinding ({path}) property
// resolution, and spec type-conversion rules. Pure string/JSON work — no DOM,
// no GAS services — so the bundle's Node-tested core block can execute it.
//
// Dialect note: the estate's emitters flatten properties onto the component
// (see renderers/a2ui_v1.py); strict upstream payloads nest them under
// `properties`. Both decode: a `properties` object is merged onto the node.

// RFC 6901 JSON Pointer lookup. '' → whole doc; '/a/0/b' → nested.
// Returns undefined on any miss (progressive-render grace, per spec).
function _a2uiPtrGet(model, pointer) {
  if (pointer === '' || pointer === '/') return model;
  if (typeof pointer !== 'string' || pointer.charAt(0) !== '/') return undefined;
  var parts = pointer.slice(1).split('/');
  var cur = model;
  for (var i = 0; i < parts.length; i++) {
    if (cur === null || cur === undefined) return undefined;
    var key = parts[i].replace(/~1/g, '/').replace(/~0/g, '~');
    if (Array.isArray(cur)) {
      var idx = parseInt(key, 10);
      if (isNaN(idx)) return undefined;
      cur = cur[idx];
    } else if (typeof cur === 'object') {
      cur = Object.prototype.hasOwnProperty.call(cur, key) ? cur[key] : undefined;   // own entries only: /__proto__ is a miss
    } else {
      return undefined;
    }
  }
  return cur;
}

// Resolve a JSON Pointer against the current evaluation scope.
// Absolute ('/x') → root. Relative ('x') → scope.base + '/x' when inside a
// Child Scope; outside any scope, degrade to root-relative rather than throw.
function _a2uiResolvePath(path, scope) {
  if (typeof path !== 'string') return undefined;
  if (path.charAt(0) === '/') return path;
  var base = scope && scope.base ? scope.base : '';
  return base + '/' + path;
}

// Resolve one DynamicValue: literals pass through; {path} binds into the data
// model; {call:'@index'} yields the Child Scope index (+ optional offset).
// Spec conversion: null/undefined bindings → '' (renderers expect strings).
function _a2uiResolveDynamic(val, model, scope) {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map(function(v) { return _a2uiResolveDynamic(v, model, scope); });
  }
  var keys = Object.keys(val);
  if (keys.length === 1 && keys[0] === 'path' && typeof val.path === 'string') {
    var out = _a2uiPtrGet(model, _a2uiResolvePath(val.path, scope));
    return (out === undefined || out === null) ? '' : out;
  }
  if (val.call === '@index') {
    if (!scope || typeof scope.index !== 'number') return '';   // spec: only valid in list context
    var offset = 0;
    if (val.args && val.args.offset !== undefined) {
      var o = _a2uiResolveDynamic(val.args.offset, model, scope);
      offset = typeof o === 'number' ? o : (parseInt(o, 10) || 0);
    }
    return scope.index + offset;
  }
  // plain object property (e.g. nested config): resolve its values in place
  var res = {};
  for (var k in val) res[k] = _a2uiResolveDynamic(val[k], model, scope);
  return res;
}

// ── A2UI v1.0 message streams (2026-10-05) ──────────────────────────────────────────────
// v1.0 lets an agent build a surface over several messages: createSurface, then any number of
// updateComponents / updateDataModel, then maybe deleteSurface. Until now this renderer only
// accepted ONE createSurface carrying everything, so a streaming agent drew only its first
// message. _a2uiAcceptV1 takes one message, a list (agent_to_renderer_list) or {messages:[...]},
// applies it to a per-surface store with A2uiUpdates (the parity-tested port of
// renderers/a2ui_v1_updates.py, loaded client-side on both bundle pages) and returns the legacy
// {title, theme, blocks} for the surface the messages touched last. Client-side only: GAS ?p=
// pages are one static payload and keep using _rehydrateV1Surface directly. v1.0 only: v0.9 is
// something we emit as a downgrade, never accept (Curtis, 2026-10-05).
var _A2UI_SURFACES = (typeof window !== 'undefined') ? (window._A2UI_SURFACES = window._A2UI_SURFACES || Object.create(null)) : Object.create(null);   // keyed by the message's surfaceId: no inherited names

function _a2uiIsV1Message(m) {
  return !!m && typeof m === 'object' && (m.version === '1.0' || m.version === 'v1.0') &&
    !!(m.createSurface || m.updateComponents || m.updateDataModel || m.deleteSurface);
}

function _a2uiAcceptV1(payload) {
  var list = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.messages) ? payload.messages : [payload]);
  if (!list.length || !list.every(_a2uiIsV1Message)) return null;
  var U = (typeof A2uiUpdates !== 'undefined') ? A2uiUpdates : null;
  if (!U) {                                    // no applier loaded: only a lone createSurface is drawable
    return list.length === 1 && list[0].createSurface ? _rehydrateV1Surface(list[0].createSurface) : null;
  }
  var last = null;
  list.forEach(function(m) {
    if (m.createSurface) {
      var st = U.stateFromCreate(m);
      st.metadata = m.createSurface.metadata;
      _A2UI_SURFACES[st.surfaceId] = st;
      last = st.surfaceId;
      return;
    }
    var inner = m.updateComponents || m.updateDataModel || m.deleteSurface;
    var st2 = _A2UI_SURFACES[inner.surfaceId];
    if (!st2) return;                          // an update for a surface never created: spec error, ignore
    // A refused update (a bad path) changes nothing; the messages after it still apply.
    try { U.applyUpdate(st2, m); } catch (e) { if (typeof console !== 'undefined') console.warn('[A2UI] update refused: ' + e.message); }
    last = inner.surfaceId;
  });
  var s = last != null ? _A2UI_SURFACES[last] : null;
  if (!s) return {blocks: []};
  if (s.deleted) { delete _A2UI_SURFACES[last]; return {blocks: []}; }
  var comps = Object.keys(s.components).map(function(k) { return s.components[k]; });
  return _rehydrateV1Surface({surfaceId: s.surfaceId, catalogId: s.catalogId, components: comps,
                              dataModel: s.dataModel, metadata: s.metadata});
}

// Basic Catalog inputs: a bound `value` makes the surface interactive (needs the runtime).
var _A2UI_INPUTS = {TextField: 1, CheckBox: 1, ChoicePicker: 1, Slider: 1, DateTimeInput: 1};

// An event's context with every {path} made absolute (Child Scope applied), literals untouched.
function _a2uiAbsEvent(ev, scope) {
  function abs(v) {
    if (Array.isArray(v)) return v.map(abs);
    if (v && typeof v === 'object') {
      if (Object.keys(v).length === 1 && typeof v.path === 'string') return {path: _a2uiResolvePath(v.path, scope)};
      var o = {}; for (var k in v) o[k] = abs(v[k]); return o;
    }
    return v;
  }
  var out = {name: ev.name, context: abs(ev.context || {})};
  if (ev.userMessage !== undefined) out.userMessage = abs(ev.userMessage);
  return out;
}

// Final spec (1.0): DataBinding is {"@path"} and FunctionCall is {"@call"}. The runtime below was written
// against the early-draft spelling ({path} / {call}), so rewrite ONLY those two positions (an object whose
// sole key is "@path", or that carries "@call") at the boundary. ChildList templates keep "path" in both.
function _a2uiNormV1(n) {
  if (Array.isArray(n)) return n.map(_a2uiNormV1);
  if (!n || typeof n !== 'object') return n;
  var ks = Object.keys(n), o = {}, i;
  if (ks.length === 1 && ks[0] === '@path') return {path: n['@path']};
  // v1.0 escape: a literal key that starts with "@" is written "@@..." on the wire; unescape it here.
  // (Not applied to the {"@path"} / "@call" positions above and below.)
  for (i = 0; i < ks.length; i++) {
    var k = ks[i] === '@call' ? 'call' : (ks[i].indexOf('@@') === 0 ? ks[i].slice(1) : ks[i]);
    o[k] = _a2uiNormV1(n[ks[i]]);
  }
  return o;
}

function _rehydrateV1Surface(surface) {
  if (surface && Array.isArray(surface.components)) {
    surface = Object.assign({}, surface, {components: _a2uiNormV1(surface.components)});
  }
  var interactive = false;
  var byId = Object.create(null);          // ids come from the message: no inherited names
  (surface.components || []).forEach(function(c) { byId[c.id] = c; });
  var model = surface.dataModel || {};

  // `seen` is a prototype CHAIN, not a shared map: an id is a cycle only if it
  // appears on the CURRENT ancestor path. Object.create(seen) per child keeps
  // sibling and template re-instantiation legal (the Phase-1 shared map made a
  // template's second instantiation resolve to null).
  function resolveNode(id, seen, scope) {
    if (seen[id]) return null;               // true cycle on this path
    var childSeen = Object.create(seen);
    childSeen[id] = true;
    var src = byId[id];
    if (!src) return null;
    var node = {};
    for (var k in src) {
      if (k === 'id' || k === 'children' || k === 'properties') continue;
      // v1.0 component envelope mixins are "@"-prefixed (upstream 24d1bf9): read "@catalogId" / "@metadata" /
      // "@accessibility" / "@checks" and the early-draft bare spellings alike. The @ key lands under its bare
      // name unless the bare key is also present (then it is a real property of the atom, e.g. brick_build_3d.checks).
      var nk = k;
      if (k === '@catalogId' || k === '@metadata' || k === '@accessibility' || k === '@checks') {
        nk = k.slice(1);
        if (nk in src) continue;
      }
      node[nk] = _a2uiResolveDynamic(src[k], model, scope);
    }
    if (src.properties && typeof src.properties === 'object' && !Array.isArray(src.properties)) {
      for (var pk in src.properties) node[pk] = _a2uiResolveDynamic(src.properties[pk], model, scope);
    }
    // Legacy dialect keys blocks by `type`; ~11 inline recursion sites read
    // `.type` only (found live 2026-07-09) — stamp it once here.
    if (!node.type && typeof node.component === 'string') node.type = node.component;
    // Interactive Basic Catalog components (2026-10-05): keep each {path} binding's ABSOLUTE
    // pointer (inputs write edits back to it) and an event action with its context paths made
    // absolute (the runtime resolves them against the live model at click time).
    node._a2uiId = id;
    for (var bk in src) {
      var bv = src[bk];
      if (bv && typeof bv === 'object' && !Array.isArray(bv) && Object.keys(bv).length === 1 && typeof bv.path === 'string') {
        (node._a2uiBind = node._a2uiBind || {})[bk] = _a2uiResolvePath(bv.path, scope);
        if (_A2UI_INPUTS[src.component]) interactive = true;
      }
    }
    if (src.action && src.action.event && typeof src.action.event.name === 'string' && src.action.event.name !== 'openUrl') {
      // a JSON STRING, not an object: the payload guard checks CSS-named keys (size, color...) and would
      // strip an agent's context key called `size` whose value is a {path} binding (found 2026-10-05)
      node._a2uiAction = JSON.stringify(_a2uiAbsEvent(src.action.event, scope));
      interactive = true;
    }

    var ch = src.children;
    if (Array.isArray(ch) && ch.every(function(x) { return typeof x === 'string'; })) {
      node.blocks = ch.map(function(cid) { return resolveNode(cid, childSeen, scope); }).filter(Boolean);
    } else if (src.component === 'Card' && typeof src.child === 'string') {
      // 2026-08-24: real basic-catalog Card takes ONE `child` id, not a
      // `children` list (renderers/a2ui_v1.py's own fix, same date).
      // Card-SPECIFIC, not a generic `child`->blocks rule: Button also has
      // a `child` field (its label Text component) but wants it left as a
      // single resolved object on node.child, not wrapped into blocks --
      // the generic componentId-typed-property loop below already handles
      // that case correctly on its own. Only Card needs this translation,
      // because only Card's RENDERER (atoms_v1_standard.gs) expects
      // b.blocks to recurse through, matching every other container here.
      node.blocks = [resolveNode(src.child, childSeen, scope)].filter(Boolean);
    } else if (ch && typeof ch === 'object' && !Array.isArray(ch) &&
               typeof ch.componentId === 'string' && typeof ch.path === 'string') {
      // TEMPLATE variant: iterate the data-model array at path, one Child
      // Scope per item; relative bindings inside resolve against the item.
      var listPtr = _a2uiResolvePath(ch.path, scope);
      var arr = _a2uiPtrGet(model, listPtr);
      node.blocks = Array.isArray(arr)
        ? arr.map(function(_, i) {
            return resolveNode(ch.componentId, childSeen, { base: listPtr + '/' + i, index: i });
          }).filter(Boolean)
        : [];                                 // data not arrived yet → render empty, not throw
    }

    if (Array.isArray(src.tabs)) {
      node.tabs = src.tabs.map(function(t) {
        var out = {};
        for (var k2 in t) { if (k2 !== 'child') out[k2] = _a2uiResolveDynamic(t[k2], model, scope); }
        if (t.child) out.blocks = [resolveNode(t.child, childSeen, scope)].filter(Boolean);
        return out;
      });
    }
    // ComponentId-typed properties (split_pane leftId etc.): a string (or
    // uniform string array) naming known component(s) resolves in place.
    for (var field in node) {
      if (field === 'blocks' || field === 'tabs' || field.indexOf('_a2ui') === 0) continue;
      var val = node[field];
      if (typeof val === 'string' && byId[val]) {
        node[field] = resolveNode(val, childSeen, scope);
      } else if (Array.isArray(val) && val.length && val.every(function(x) { return typeof x === 'string' && byId[x]; })) {
        node[field] = val.map(function(cid) { return resolveNode(cid, childSeen, scope); }).filter(Boolean);
      }
    }
    return node;
  }

  // 2026-11-07: resolveNode leaves child ids as RAW STRINGS inside `blocks` arrays and inside wrapper items
  // (reveal: blocks:["stat_card-1",...]; filter_bar: filters:[{blocks:["form_select-2"]}]), so renderAtoms drew empty wrappers
  // (filter_bar html 189 chars vs 2,438 from the nested block). Finish the job: any uniform list of known component ids that is
  // still a list of strings becomes the resolved nodes. Same cycle rule as resolveNode (an id may not repeat on its own path).
  function finishRefs(v, seen) {
    if (Array.isArray(v)) {
      var allIds = v.length > 0 && v.every(function(x) { return typeof x === 'string' && byId[x] && !seen[x]; });
      if (allIds) return v.map(function(cid) { return finishRefs(resolveNode(cid, seen, null), seen); }).filter(Boolean);
      return v.map(function(x) { return finishRefs(x, seen); });
    }
    if (v && typeof v === 'object') {
      var o = {};
      for (var key in v) o[key] = (key === 'id' || key.indexOf('_a2ui') === 0) ? v[key] : finishRefs(v[key], seen);
      return o;
    }
    return v;
  }

  var root = byId['root'];
  var rootNode = root ? resolveNode('root', Object.create(null), null) : null;
  if (rootNode) rootNode = finishRefs(rootNode, Object.create(null));
  var rootChildren = (rootNode && rootNode.blocks) ? rootNode.blocks : [];
  if (interactive) {
    rootChildren = rootChildren.concat([{type: 'A2uiSurfaceRuntime', component: 'A2uiSurfaceRuntime',
      surfaceId: surface.surfaceId || '', model: JSON.parse(JSON.stringify(model))}]);
  }
  // 2026-08-24: real v1.0 has no `surfaceProperties` field at all --
  // renderers/a2ui_v1.py's own fix moved title/theme/catalogs to
  // metadata.extensions.a2uicatalog_surface, the real spec's own
  // sanctioned extension point. surfaceProperties kept as a fallback
  // read, not because Python still emits it, but because a stale,
  // already-deployed bundle could be decoding a payload from a NEWER
  // Python build during rollout -- "deployed != reachable" is this
  // repo's own documented failure mode; this is the reverse direction
  // of that same risk.
  var ext = surface.metadata && surface.metadata.extensions &&
    surface.metadata.extensions.a2uicatalog_surface;
  var props = ext || surface.surfaceProperties || {};
  // hub_slug carried through (nav-budget-pagination-v0.1.md) — see Code.gs
  // _renderFromPayload seeding trigger.
  var out = { title: props.title, theme: props.theme, blocks: rootChildren };
  if (props.hub_slug) out.hub_slug = props.hub_slug;
  return out;
}
