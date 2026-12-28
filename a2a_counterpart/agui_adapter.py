"""agui_adapter.py — Topic C, Phase 4: translates real A2UI v1.0 messages
(the same ones StatefulSurfaceExecutor already applies to derived state)
into the event shape and vocabulary AG-UI's live-atoms runtime consumes
(cloud-run-renderer/static/a2ui-stream-runtime.v1.js +
a2ui-atoms-live.v1.js — a separate, already-merged, already-tested
workstream this session had nothing to do with until today).

This provides SEMANTIC COMPATIBILITY FOR UI REUSE, not a guarantee of 1:1
fidelity with a native AG-UI event stream (Gemini design review,
2026-08-24). The goal is deliberately near-parity, not full parity —
Curtis's own framing: chasing exact AG-UI fidelity isn't the objective;
letting A2A drive the SAME real, tested UI components AG-UI already has
is. Reuses AG-UI's own event names verbatim (RunStarted/StepStarted/
ToolCallStart/ToolCallResult/RunFinished) rather than inventing a
parallel vocabulary -- this module's own name and docs are where the
honesty about what's really happening lives, not a renamed event type.

Mapping (each justified on its own):
  - First createSurface seen for a (context_id, surfaceId) -> RunStarted
    + StepStarted. The step IS the surface -- one A2UI surface is the
    natural unit of "one piece of work."
  - Each updateComponents -> one ToolCallStart + ToolCallResult PAIR per
    touched component id. An update to one component is an honest analog
    of "one unit of work an agent performed" -- this is what makes
    agent_run_sketch draw one node per contribution (e.g. one specialist
    populating one card in the orchestrator/specialist composition use
    case, see tests/test_a2a_counterpart.py).
  - ADDITIONALLY, if a touched component carries a string `text` field:
    TextMessageStart + TextMessageContent(delta=the full text) +
    TextMessageEnd, all three, immediately (Phase 5.3, 2026-08-24). This
    is a deliberately SIMPLER design than true incremental token
    streaming: each real A2A updateComponents call becomes its own
    self-contained "typing burst" (one message = one full-text delta),
    not a continuously-growing stream stitched across multiple calls.
    Considered and rejected: computing an incremental delta by diffing
    against the component's PREVIOUS text (so repeated updates to the
    SAME component would read as one continuous stream) -- real problem
    found working through this: TextMessageEnd must fire exactly once,
    on the LAST chunk, but the adapter (a pure, per-message function) has
    no way to know which update is "last" for an agent-defined text
    stream without new state tracking or an invented "is this the final
    chunk" signal on the wire -- exactly the kind of undocumented
    convention this module has otherwise avoided. The self-contained-
    burst design sidesteps that honestly: every burst has a real,
    unambiguous start and end, at the cost of not showing true character-
    by-character LLM-style streaming. Good enough for "watch text arrive
    live, not just structural status" without inventing anything.
  - deleteSurface -> RunFinished.
  - updateDataModel -> StateDelta (Phase 5, 2026-08-24). Real, verified
    mechanism: a2ui-stream-runtime.v1.js's dispatch() already applies
    StateDelta via a real RFC 6902 JSON Patch (jsonPatchApply, confirmed
    by reading it -- add/replace/remove/move/copy/test), and
    live_cost_trend/mountTokenBudgetMeter already consume the resulting
    patched doc via event.state -- not an invented event type, unlike an
    earlier "ContentDelta" idea for progressive drawing that turned out
    not to exist anywhere in the real runtime (grepped, confirmed absent,
    corrected before building). updateDataModel's own {path, value} shape
    maps directly onto ONE JSON Patch op -- no diffing needed, the real
    wire message already IS a patch: value is None -> "remove" op,
    otherwise "replace". One exception: A2UI removing a LIST entry empties
    the place and keeps the length, where RFC 6902's "remove" moves the
    later entries up, so that goes out as "replace" with null. This makes NO claim about what the data model
    CONTAINS -- an agent could put step counts, token/cost tracking,
    anything -- the adapter stays a generic, content-agnostic translator;
    it's the agent author's choice what winds up on screen.

Pure, synchronous function -- no sleeping, no I/O. The deliberate
ToolCallStart/ToolCallResult visual pacing (so a viewer actually sees the
in-progress state, not an instantly-collapsed one) belongs at the
STREAMING boundary (main.py's SSE endpoint), not here -- keeps this
function trivially unit-testable without any timing dependency.
"""
from __future__ import annotations

import hashlib
from typing import Any, Dict, List

from renderers.a2ui_v1_updates import pointer_place


def _tool_call_id(surface_id: str, component_id: str) -> str:
    """Stable across repeated updates to the SAME component -- a real
    agent_run_sketch node identity, not a fresh id (and fresh node) every
    time the same component gets touched again."""
    return hashlib.sha256(f"{surface_id}:{component_id}".encode()).hexdigest()[:12]


def _snapshot(context_id: str, model: Any) -> Dict[str, Any]:
    return {"type": "StateSnapshot", "payload": {"runId": context_id, "snapshot": model}}


def adapt_to_agui_events(context_id: str, surface_id: str,
                         a2ui_message: Dict[str, Any],
                         *, surface_already_started: bool,
                         data_model: Any = None) -> List[Dict[str, Any]]:
    """`surface_already_started`: caller's own knowledge of whether
    RunStarted/StepStarted were already emitted for this (context_id,
    surfaceId) -- this function does not keep its own state (kept pure),
    the caller (StatefulSurfaceExecutor, which already tracks this exact
    surface's lifecycle) is the natural place for that bookkeeping.

    `data_model`: the surface's data model AFTER this message was applied.
    Snapshots carry it, and it tells a list entry from a map entry on a
    removal. Without it the message alone is used, and every removal goes
    out as a plain "remove"."""
    events: List[Dict[str, Any]] = []

    if "createSurface" in a2ui_message:
        if not surface_already_started:
            events.append({"type": "RunStarted", "payload": {"runId": context_id}})
            events.append({"type": "StepStarted",
                           "payload": {"runId": context_id, "stepId": surface_id}})
        # The data a surface is created with is where every later delta starts
        # from. Sent when empty too: a re-create must clear what the page had.
        model = data_model if data_model is not None else a2ui_message["createSurface"].get("dataModel")
        events.append(_snapshot(context_id, {} if model is None else model))
        return events

    if "updateComponents" in a2ui_message:
        uc = a2ui_message["updateComponents"]
        for comp in uc.get("components", []):
            component_id = comp.get("id")
            if component_id is None:
                continue
            tool_call_id = _tool_call_id(surface_id, component_id)
            events.append({"type": "ToolCallStart", "payload": {
                "runId": context_id, "toolCallId": tool_call_id,
                "toolName": component_id}})
            events.append({"type": "ToolCallResult", "payload": {
                "runId": context_id, "toolCallId": tool_call_id,
                "result": {"componentType": comp.get("component")}}})

            text = comp.get("text")
            if isinstance(text, str) and text:
                message_id = f"{tool_call_id}-msg"
                events.append({"type": "TextMessageStart",
                               "payload": {"runId": context_id, "messageId": message_id}})
                events.append({"type": "TextMessageContent", "payload": {
                    "runId": context_id, "messageId": message_id, "delta": text}})
                events.append({"type": "TextMessageEnd",
                               "payload": {"runId": context_id, "messageId": message_id}})
        return events

    if "deleteSurface" in a2ui_message:
        events.append(_snapshot(context_id, {}))
        events.append({"type": "RunFinished", "payload": {"runId": context_id}})
        return events

    if "updateDataModel" in a2ui_message:
        ud = a2ui_message["updateDataModel"]
        path = ud.get("path", "/")
        value = ud.get("value")
        # A2UI: "/" (or "", or no path) is the whole data model. In RFC 6901
        # "/" is the entry with an empty name, so it cannot go out as a patch.
        if path in ("", "/", None):
            model = data_model if data_model is not None else value
            events.append(_snapshot(context_id, {} if model is None else model))
            return events
        # A2UI also takes a path without its first slash, relative to the root.
        path = path if path.startswith("/") else "/" + path
        patch_op = {"op": "remove", "path": path} if value is None else \
                   {"op": "replace", "path": path, "value": value}
        if value is None and data_model is not None:
            node, key = pointer_place(data_model, path)
            if isinstance(node, list):
                if key >= len(node):
                    return events  # nothing was there, nothing changed
                patch_op = {"op": "replace", "path": path, "value": None}
        events.append({"type": "StateDelta",
                       "payload": {"runId": context_id, "delta": [patch_op]}})
        return events

    # Anything else: intentionally unmapped, see module docstring.
    return events
