/**
 * a2ui-stream-runtime — the shared client runtime for live/streaming a2ui
 * atoms, driven by AG-UI protocol events over SSE.
 *
 * PHASE 1 of launch/agentic-realtime-streaming-brief.md (a2ui-private):
 * this file is the runtime CORE — event ingestion, composite routing,
 * container/slot dynamic mounting, the shared lifecycle state machine,
 * JSON-Patch state application, markdown-safe append-mode buffering, and
 * RAF-batched dispatch. It does NOT know how any specific atom renders —
 * that's an "atom controller" an individual atom type registers, built in
 * Phase 2/3. This file is loaded via a plain <script> tag (no bundler, no
 * build step — consistent with the rest of this repo's server-rendered-
 * HTML-page model) ONLY on pages containing at least one streaming-capable
 * atom; every atom must still render correctly from a static snapshot
 * alone with this script entirely absent (progressive enhancement, not a
 * hard requirement — see the brief's own §3).
 *
 * VERSIONED FILENAME (v1) deliberately, not a bare a2ui-stream-runtime.js
 * — cache-busting for a runtime fix must not require guessing whether an
 * edge/CDN cache is still serving stale JS against newly generated atom
 * HTML (found on Gemini review of the design, 2026-08-22, before any code
 * was written).
 *
 * TRANSPORT: SSE via fetch()+ReadableStream, NOT the native EventSource
 * API — found on the SAME review pass: EventSource is GET-only and
 * cannot send custom headers (auth, session/stream routing), which this
 * runtime's own connect() signature already assumes it can do. Parsing
 * the SSE wire format by hand here (data:/event:/id: lines, blank-line
 * dispatch) is the real, if small, cost of that choice.
 *
 * SCOPE NOTE on markdown-safety: this implements delimiter-balance
 * tracking for triple-backtick code fences and single/double
 * asterisk/underscore emphasis only — holding back an unclosed tail
 * until it resolves rather than a full incremental CommonMark parser.
 * Real, tested, and sufficient for the common streaming-LLM-text case;
 * NOT a complete markdown implementation. Documented here so a future
 * reader doesn't assume more coverage than exists.
 */
(function (global) {
  'use strict';

  // ─── SSE wire-format parsing ──────────────────────────────────────────
  // Buffers raw text chunks and yields {event, data, id} records once a
  // full "\n\n"-terminated block has arrived. `event` defaults to
  // "message" per the SSE spec when no `event:` line is present.
  function createSseParser(onRecord) {
    let buffer = '';
    let afterCr = false; // the last chunk ended in \r: a \n that opens the next one belongs to it
    return {
      push(chunk) {
        if (chunk === '') return;
        const text = afterCr && chunk[0] === '\n' ? chunk.slice(1) : chunk;
        afterCr = chunk.endsWith('\r');
        buffer += text.replace(/\r\n?/g, '\n'); // the SSE spec allows \n, \r\n and \r
        let idx;
        while ((idx = buffer.indexOf('\n\n')) !== -1) {
          const block = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          const record = { event: 'message', data: '', id: null };
          const dataLines = [];
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) record.event = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(line[5] === ' ' ? 6 : 5)); // spec: one leading space goes, no more
            else if (line.startsWith('id:')) record.id = line.slice(3).trim();
            // comment lines (":") and unrecognized fields are ignored, per spec
          }
          record.data = dataLines.join('\n');
          if (record.data !== '') onRecord(record);
        }
      },
    };
  }

  // ─── JSON Patch (RFC 6902), the subset AG-UI's own StateDelta uses ────
  // add / replace / remove / move / copy / test — dependency-free rather
  // than pulling in a library. A container is copied the first time a patch
  // changes it, and that copy takes the patch's later changes; the rest is
  // shared. So a patch that fails half way changes nothing (RFC 6902
  // section 5), and a long patch does not copy a long list once per step.
  //
  // jsonPatchApply(doc, patch, { upsert, keep }) returns the new document.
  // Where `doc` can hold the result it is also changed in place, as before,
  // unless keep is set: then `doc` stays as it was.
  // upsert: A2UI's updateDataModel has no "add": setting a path that is not
  // there creates it, and removing one that is not there does nothing. The
  // live stream carries such updates as replace/remove, so the runtime
  // applies StateDelta with upsert on. Without it, RFC 6902 to the letter.
  const isObject = (v) => v !== null && typeof v === 'object';
  const MAX_DEPTH = 200;
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  /** Defines rather than assigns, so that a "__proto__" key from the wire
   * is an ordinary entry and never reaches Object.prototype. */
  function putKey(o, k, value) {
    Object.defineProperty(o, k, { value, enumerable: true, writable: true, configurable: true });
  }

  function cloneShallow(v) {
    if (Array.isArray(v)) return v.slice();
    const out = {};
    for (const k of Object.keys(v)) putKey(out, k, v[k]);
    return out;
  }

  function deepEqual(a, b) {
    if (a === b) return true;
    if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return false;
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => hasOwn(b, k) && deepEqual(a[k], b[k]));
  }

  function jsonPatchApply(doc, patch, options) {
    const upsert = Boolean(options && options.upsert);
    if (!Array.isArray(patch)) throw new Error('A JSON Patch is a list of operations');
    let next = doc;
    let own = new WeakSet(); // the copies this patch made: only these may change in place
    for (const op of patch) {
      if (!isObject(op)) throw new Error('A JSON Patch operation is an object');
      const path = parsePointer(op.path);
      if ((op.op === 'add' || op.op === 'replace' || op.op === 'test') && !hasOwn(op, 'value')) {
        throw new Error('JSON Patch ' + op.op + ' needs a value at ' + op.path);
      }
      switch (op.op) {
        case 'add': next = edit(next, path, 'add', op.value, upsert, own); break;
        case 'replace': next = edit(next, path, 'replace', op.value, upsert, own); break;
        case 'remove': next = edit(next, path, 'remove', undefined, upsert, own); break;
        case 'move': {
          const from = parsePointer(op.from);
          if (from.length < path.length && from.every((seg, i) => seg === path[i])) {
            throw new Error('JSON Patch cannot move a value into itself: ' + op.from);
          }
          const val = getAtPointer(next, from, op.from);
          next = from.length === 0 ? next : edit(next, from, 'remove', undefined, false, own);
          next = edit(next, path, 'add', val, false, own);
          break;
        }
        case 'copy': {
          const val = getAtPointer(next, parsePointer(op.from), op.from);
          if (isObject(val)) own = new WeakSet(); // it is now in two places, and a change to one is not a change to the other
          next = edit(next, path, 'add', val === doc && isObject(doc) ? cloneShallow(doc) : val, false, own); // doc itself is refilled below: it may not end up inside itself
          break;
        }
        case 'test':
          if (!deepEqual(getAtPointer(next, path, op.path), op.value)) {
            throw new Error('JSON Patch test failed at ' + op.path);
          }
          break;
        default:
          throw new Error('Unsupported JSON Patch op: ' + op.op);
      }
    }
    if (next === doc || (options && options.keep) || !isObject(doc) || !isObject(next) || Array.isArray(doc) !== Array.isArray(next)) return next;
    if (Array.isArray(doc)) { doc.length = 0; for (const v of next) doc.push(v); return doc; }
    for (const k of Object.keys(doc)) delete doc[k];
    for (const k of Object.keys(next)) putKey(doc, k, next[k]);
    return doc;
  }

  /** RFC 6901. "" is the whole document; "/" is the entry whose name is empty. */
  function parsePointer(pointer) {
    if (pointer === '') return [];
    if (typeof pointer !== 'string' || pointer[0] !== '/') throw new Error('Not a JSON Pointer: ' + pointer);
    if (/~(?![01])/.test(pointer)) throw new Error('Not a JSON Pointer (a loose ~): ' + pointer);
    const segments = pointer.split('/').slice(1);
    if (segments.length > MAX_DEPTH) throw new Error('A JSON Pointer more than ' + MAX_DEPTH + ' deep');
    return segments.map((seg) =>
      seg.replace(/~1/g, '/').replace(/~0/g, '~'));
  }

  function arrayIndex(seg, length, last) {
    if (seg === '-' && last) return length;
    if (!/^(0|[1-9]\d*)$/.test(seg)) throw new Error('Not an array index: ' + seg);
    return Number(seg);
  }

  function getAtPointer(doc, path, name) {
    let cur = doc;
    for (const seg of path) {
      const at = Array.isArray(cur) ? arrayIndex(seg, cur.length, false) : seg;
      if (!isObject(cur) || !hasOwn(cur, at)) throw new Error('JSON Patch: nothing at ' + name);
      cur = cur[at];
    }
    return cur;
  }

  /** The document with one entry changed. Copies the containers on the way
   * down, unless they are in `own`, and puts the copies there; everything
   * beside them is shared with the document it came from. Nothing in `own`
   * changes before the whole step is known to be possible. */
  function edit(doc, path, how, value, upsert, own) {
    if (path.length === 0) {
      if (how === 'remove') { if (upsert) return {}; throw new Error('JSON Patch cannot remove the whole document'); }
      return value;
    }
    const gone = () => { throw new Error('JSON Patch: nothing at /' + path.join('/')); };
    const mine = (v) => { own.add(v); return v; };
    const writable = (node) => (own.has(node) ? node : mine(cloneShallow(node)));
    const nothing = {}; // says: a removal found nothing to remove
    function made(rest) { // containers for a path that is not there yet
      if (rest.length === 0) return value;
      const inside = made(rest.slice(1));
      if (/^\d+$/.test(rest[0]) || rest[0] === '-') {
        if (rest[0] !== '-' && Number(rest[0]) > 0) throw new Error('JSON Patch: a list cannot begin at ' + rest[0]);
        return mine([inside]);
      }
      const o = mine({});
      putKey(o, rest[0], inside);
      return o;
    }
    function go(node, i) {
      const last = i === path.length - 1;
      if (!isObject(node)) return how === 'remove' && upsert ? nothing : gone();
      const list = Array.isArray(node);
      const key = list ? arrayIndex(path[i], node.length, last && (how === 'add' || upsert)) : path[i];
      const there = hasOwn(node, key);
      if (last && list && how === 'add') {
        if (key > node.length) gone();
        const out = writable(node);
        out.splice(key, 0, value);
        return out;
      }
      if (!there && how === 'remove') return upsert ? nothing : gone();
      if (!there && !(last && how === 'add') && !upsert) gone();
      if (!there && list && key > node.length) gone(); // no holes
      let inside;
      if (last) inside = value;
      else if (there && node[key] !== null) inside = go(node[key], i + 1);
      else if (upsert && how !== 'remove') inside = made(path.slice(i + 1));
      else inside = go(undefined, i + 1);
      if (inside === nothing) return nothing;
      const out = writable(node);
      if (last && how === 'remove') { if (list) out.splice(key, 1); else delete out[key]; }
      else if (list) out[key] = inside;
      else putKey(out, key, inside);
      return out;
    }
    const out = go(doc, 0);
    return out === nothing ? doc : out;
  }

  // ─── Markdown-safe incremental text buffer ────────────────────────────
  // Tracks unclosed ``` fences and unclosed */_ emphasis runs; returns the
  // longest PREFIX of the accumulated text that is safe to render (no
  // dangling delimiter), holding the rest back until it resolves or
  // flush(force=true) is called at stream End.
  function createSafeTextBuffer() {
    let raw = '';
    function safePrefixLength(text) {
      const fenceMatches = text.match(/```/g);
      const openFence = fenceMatches ? fenceMatches.length % 2 === 1 : false;
      if (openFence) {
        const lastFence = text.lastIndexOf('```');
        return lastFence; // hold back from the start of the unclosed fence
      }
      // Unclosed **bold** / *italic* / __bold__ / _italic_ — find the
      // last UNPAIRED run of a given delimiter and hold back from there.
      let cut = text.length;
      for (const delim of ['**', '__', '*', '_']) {
        const count = countNonOverlapping(text, delim);
        if (count % 2 === 1) {
          const lastIdx = text.lastIndexOf(delim);
          if (lastIdx !== -1) cut = Math.min(cut, lastIdx);
        }
      }
      return cut;
    }
    function countNonOverlapping(text, needle) {
      let count = 0, i = 0;
      while ((i = text.indexOf(needle, i)) !== -1) { count++; i += needle.length; }
      return count;
    }
    return {
      append(chunk) { raw += chunk; },
      /** Returns the text currently safe to render. `force`=true (stream
       * End) returns everything, unclosed delimiters and all — a
       * genuinely malformed stream shouldn't hang the last bit of text
       * forever. */
      flush(force) {
        return force ? raw : raw.slice(0, safePrefixLength(raw));
      },
      raw() { return raw; },
    };
  }

  // ─── RAF batching ──────────────────────────────────────────────────────
  // Coalesces rapid dispatch() calls into one flush per animation frame.
  // Injectable requestAnimationFrame/cancelAnimationFrame so this is
  // testable under Node/jsdom without a real browser paint loop.
  function createBatcher(raf, caf, onFlush) {
    let pending = [];
    let frame = null;
    return {
      push(item) {
        pending.push(item);
        if (frame === null) {
          frame = raf(() => {
            frame = null;
            const batch = pending;
            pending = [];
            onFlush(batch);
          });
        }
      },
      /** Cancels any pending frame — MUST be called on disconnect/unmount
       * so a leaked RAF never fires after the runtime is torn down. */
      cancel() {
        if (frame !== null) { caf(frame); frame = null; }
        pending = [];
      },
      /** Processes whatever's currently queued RIGHT NOW, without waiting
       * for the next animation frame — needed on a connection error:
       * content that already arrived (even if its frame hasn't painted
       * yet) must still reach its controller before that controller gets
       * marked ERROR, or a genuine chunk that DID arrive would be
       * silently dropped instead of shown-then-errored. Found live,
       * 2026-08-22: a test simulating a connection dying immediately
       * after one chunk arrived proved the queued chunk's own mount
       * never happened, so the error path had no controller left to
       * mark. */
      flushNow() {
        if (frame !== null) { caf(frame); frame = null; }
        if (pending.length === 0) return;
        const batch = pending;
        pending = [];
        onFlush(batch);
      },
    };
  }

  // ─── Lifecycle state machine ───────────────────────────────────────────
  // idle -> streaming -> complete | error. Shared shape every atom
  // controller can rely on rather than reimplementing per atom.
  const LIFECYCLE = Object.freeze({ IDLE: 'idle', STREAMING: 'streaming',
                                    COMPLETE: 'complete', ERROR: 'error' });

  function nextLifecycleState(current, eventType) {
    const startEvents = new Set(['RunStarted', 'StepStarted', 'TextMessageStart',
      'ToolCallStart', 'ReasoningStart', 'ReasoningMessageStart']);
    const endEvents = new Set(['RunFinished', 'StepFinished', 'TextMessageEnd',
      'ToolCallEnd', 'ToolCallResult', 'ReasoningEnd', 'ReasoningMessageEnd']);
    const errorEvents = new Set(['RunError']);
    // StateSnapshot/StateDelta have no Start/End framing in AG-UI's own
    // taxonomy at all — they're point signals, not part of a
    // request/response sequence. Found live in the browser harness,
    // 2026-08-22: without this, a live_state_dashboard atom stayed
    // labeled "idle" FOREVER while actively receiving real deltas —
    // honestly misleading for something that's genuinely live. Treated
    // as an implicit "this key is live" signal: the first state event
    // moves idle -> streaming, same as any other start event.
    //
    // KNOWN, DEFERRED GAP (not solved here): a pure state-family atom has
    // no explicit END tied to its owning run, because RunFinished/
    // RunError route under the LIFECYCLE family's own key
    // (lifecycle:<runId>), not the state family's (state:<runId>) — they
    // share a correlation id but are two separate mounted controllers.
    // Cross-family lifecycle propagation (so a state atom also settles
    // to complete when its run finishes) is real, out of scope for
    // proving the core mechanism, and worth a real design pass before
    // live_state_dashboard ships for real in Phase 3.
    const stateEvents = new Set(['StateSnapshot', 'StateDelta']);
    if (errorEvents.has(eventType)) return LIFECYCLE.ERROR;
    if (startEvents.has(eventType)) return LIFECYCLE.STREAMING;
    if (endEvents.has(eventType)) return LIFECYCLE.COMPLETE;
    if (stateEvents.has(eventType) && current === LIFECYCLE.IDLE) return LIFECYCLE.STREAMING;
    return current; // content/delta/chunk events don't otherwise change lifecycle state
  }

  // ─── Composite routing key ─────────────────────────────────────────────
  // AG-UI events carry different id fields depending on type — this is
  // the one place that knows how to build a stable routing key from any
  // of them, per the brief's own "composite key, not a bare stream_id"
  // correction.
  function routingKeyFor(event) {
    const d = event.payload || {};
    const corr = d.toolCallId || d.tool_call_id || d.messageId || d.message_id
               || d.stepId || d.step_id || d.runId || d.run_id || '_run';
    return String(event.type_family || 'unknown') + ':' + String(corr);
  }

  function typeFamily(eventType) {
    if (eventType.startsWith('Run') || eventType.startsWith('Step')) return 'lifecycle';
    if (eventType.startsWith('TextMessage')) return 'text';
    if (eventType.startsWith('ToolCall')) return 'tool_call';
    if (eventType === 'StateSnapshot' || eventType === 'StateDelta' || eventType === 'MessagesSnapshot') return 'state';
    if (eventType.startsWith('Activity')) return 'activity';
    if (eventType.startsWith('Reasoning')) return 'reasoning';
    return 'other';
  }

  // ─── The runtime itself ────────────────────────────────────────────────
  /**
   * @param {Object} opts
   * @param {Element} opts.container - DOM element new child atoms mount into
   * @param {Function} opts.mountAtom - (typeFamily, routingKey, firstEvent) => controller
   *   controller: { onEvent(event), destroy() } — Phase 2/3 supplies real ones.
   * @param {Function} [opts.raf] - injectable requestAnimationFrame, for tests
   * @param {Function} [opts.caf] - injectable cancelAnimationFrame, for tests
   */
  function A2UIStreamRuntime(opts) {
    const container = opts.container;
    const mountAtom = opts.mountAtom;
    const raf = opts.raf || (typeof requestAnimationFrame !== 'undefined'
      ? requestAnimationFrame.bind(global) : (fn) => setTimeout(fn, 16));
    const caf = opts.caf || (typeof cancelAnimationFrame !== 'undefined'
      ? cancelAnimationFrame.bind(global) : clearTimeout);

    const controllers = new Map(); // routingKey -> { controller, lifecycle }
    const stateDocs = new Map();   // routingKey -> current state object (patch-mode)
    let abortController = null;
    let closed = false;

    const batcher = createBatcher(raf, caf, (batch) => {
      for (const event of batch) {
        try { dispatch(event); } catch (e) { // e.g. mountAtom threw: the events behind it still count
          if (global.console) console.error('a2ui-stream-runtime: event dropped', event.type, e);
        }
      }
    });

    function dispatch(event) {
      if (closed) return;
      const family = typeFamily(event.type);
      event.type_family = family;
      const key = routingKeyFor(event);
      let patchError = null;

      // Snapshot events are a HARD RESET for their routing key, per the
      // brief's own correction — overrides any in-flight delta sequence,
      // never merges with it.
      if (event.type === 'StateSnapshot' || event.type === 'MessagesSnapshot') {
        stateDocs.set(key, event.payload && event.payload.snapshot !== undefined
          ? event.payload.snapshot : (event.payload || {}));
      } else if (event.type === 'StateDelta') {
        const doc = stateDocs.has(key) ? stateDocs.get(key) : {};
        try {
          stateDocs.set(key, jsonPatchApply(doc, event.payload && event.payload.delta || [], { upsert: true, keep: true })); // keep: a state already handed to an atom is not altered under it
        } catch (e) {
          // One bad update must not cost the events queued behind it, nor
          // half-change the state. The last good state is kept, and the
          // atom is told: its lifecycle is error until a snapshot comes.
          patchError = e;
          if (global.console) console.error('a2ui-stream-runtime: state update refused', key, e);
        }
      }

      let entry = controllers.get(key);
      if (!entry) {
        const controller = mountAtom(family, key, event, container);
        entry = { controller, lifecycle: LIFECYCLE.IDLE };
        controllers.set(key, entry);
      }
      if (patchError) entry.lifecycle = LIFECYCLE.ERROR;
      else if (event.type === 'StateSnapshot' && entry.lifecycle === LIFECYCLE.ERROR) entry.lifecycle = LIFECYCLE.STREAMING;
      else entry.lifecycle = nextLifecycleState(entry.lifecycle, event.type);
      const snapshotDoc = stateDocs.get(key);
      try {
        entry.controller.onEvent(Object.assign({}, event, {
          lifecycle: entry.lifecycle,
          state: snapshotDoc,
        }, patchError ? { error: String(patchError.message) } : {}));
      } catch (e) {
        // A misbehaving atom controller must not take the whole runtime
        // down — matches the fail-open-for-the-OTHER-atoms, fail-visible-
        // for-this-one shape the rest of this event's own error handling
        // already uses.
        entry.lifecycle = LIFECYCLE.ERROR;
        if (global.console) console.error('a2ui-stream-runtime: atom controller threw', key, e);
      }

      // Terminal states get their controller cleaned up but stay resolvable
      // (no re-mount) — a late-arriving duplicate End event must not crash.
    }

    const sseParser = createSseParser((record) => {
      let event;
      try {
        const data = JSON.parse(record.data);
        if (!isObject(data)) throw new Error('an event is a JSON object');
        // Two shapes are on the wire: the fields themselves, and the
        // {type, payload} envelope that a2a_counterpart/main.py sends.
        const enveloped = typeof data.type === 'string' && isObject(data.payload) && !Array.isArray(data.payload);
        event = { type: record.event !== 'message' ? record.event : data.type, payload: enveloped ? data.payload : data };
        if (typeof event.type !== 'string') throw new Error('an event has a type');
      } catch (e) {
        if (global.console) console.error('a2ui-stream-runtime: unparseable SSE record', record, e);
        return;
      }
      batcher.push(event);
    });

    return {
      LIFECYCLE,
      /** Opens the SSE connection via fetch()+ReadableStream (NOT
       * EventSource — see this file's own header comment for why). */
      async connect(url, fetchOpts) {
        abortController = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        const init = Object.assign({}, fetchOpts, abortController ? { signal: abortController.signal } : {});
        let resp;
        try {
          resp = await (opts.fetch || global.fetch)(url, init);
        } catch (e) {
          this._onConnectionError(e);
          return;
        }
        if (resp.ok === false) { this._onConnectionError(new Error('the stream answered ' + resp.status)); return; }
        if (!resp.body) { this._onConnectionError(new Error('no response body / streaming not supported')); return; }
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            sseParser.push(decoder.decode(value, { stream: true }));
          }
        } catch (e) {
          this._onConnectionError(e);
        }
      },
      /** Every disconnect path — normal close, abort, or a stream error —
       * must never leave an active controller spinning forever, and must
       * cancel the batcher's own RAF loop so nothing fires after
       * teardown. Flushes any still-queued (not yet painted) events
       * FIRST — content that genuinely arrived must still reach its
       * controller before that controller is marked ERROR, or it would
       * be silently dropped instead of shown-then-errored. */
      _onConnectionError(e) {
        batcher.flushNow();
        for (const [, entry] of controllers) {
          entry.lifecycle = LIFECYCLE.ERROR;
          try { entry.controller.onEvent({ type: 'RunError', payload: { message: String(e) }, lifecycle: LIFECYCLE.ERROR }); }
          catch (err) { if (global.console) console.error(err); }
        }
      },
      disconnect() {
        closed = true;
        if (abortController) abortController.abort();
        batcher.cancel();
        for (const [, entry] of controllers) { try { entry.controller.destroy(); } catch (e) {} }
        controllers.clear();
        stateDocs.clear();
      },
      /** Test/harness hook — feeds one already-decoded SSE text chunk
       * directly, bypassing the network. */
      _ingestRawChunk(chunk) { sseParser.push(chunk); },
      _debugControllers() { return controllers; },
    };
  }

  const exportsObj = {
    A2UIStreamRuntime, jsonPatchApply, createSafeTextBuffer,
    createSseParser, createBatcher, LIFECYCLE, nextLifecycleState,
    routingKeyFor, typeFamily,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = exportsObj;
  else global.A2UIStream = exportsObj;
})(typeof window !== 'undefined' ? window : global);
