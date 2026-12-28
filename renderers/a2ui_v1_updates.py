"""a2ui_v1_updates — A2UI protocol v1.0 server-to-client INCREMENTAL messages
(updateComponents / updateDataModel / deleteSurface) + the reference client-state
applier + a channel abstraction (poll-compliant + push).

This is A2UI conformance track C2. Two capabilities:
  1. COMPLIANCE for what we already have — `poll_result_to_update()` turns a
     polled action envelope ({ok,data,total,error}) into a conformant
     `updateDataModel` message, so the wired renderer's `live_refresh` polling
     speaks the protocol instead of an ad-hoc shape.
  2. PUSH — the same messages, delivered over a real server->client channel.
     `Channel` is the transport-agnostic contract; `PollChannel` wraps the
     existing pull-on-a-timer model, `FirestorePushChannel` enqueues messages to
     Firestore for a client onSnapshot subscriber (true push).

`apply_update()` is the REFERENCE receive semantics (RFC 6901 JSON-pointer patch,
component upsert-by-id, surface teardown) — a client SHOULD behave identically.

Exact shapes: https://a2ui.org/specification/v1.0-a2ui/ (server-to-client messages).
"""
import copy
import re
from typing import Any, Dict, List, Optional, Callable

from renderers.a2ui_v1 import A2UI_VERSION


# ── emit: the three incremental messages ───────────────────────────────────────
def update_components(surface_id: str, components: List[Dict[str, Any]]) -> Dict[str, Any]:
    """v1.0 updateComponents — upsert-by-id a list of components into a surface."""
    return {"version": A2UI_VERSION,
            "updateComponents": {"surfaceId": surface_id, "components": components}}


def update_data_model(surface_id: str, value: Any = None, path: str = "/") -> Dict[str, Any]:
    """v1.0 updateDataModel — replace the value at `path` (JSON Pointer).
    path='/' replaces the whole data model.

    2026-08-24: `value` is a REQUIRED field on the real schema (confirmed
    by reading json/agent_to_renderer.json's UpdateDataModelMessage
    directly — required: [surfaceId, value]) — there is no valid "omit it"
    message at all, so this can no longer default to an omittable
    sentinel. `value=None` (Python's None -> JSON null) IS the real
    deletion signal per the spec's own words ("To delete the key/value at
    'path', set 'value' explicitly to null") — not a proxy for "unset",
    the actual wire value. Any real, non-deleting call must pass an
    explicit value; there is no other way to represent "don't include a
    value" any more, because the real protocol never had one."""
    return {"version": A2UI_VERSION,
            "updateDataModel": {"surfaceId": surface_id, "path": path, "value": value}}


def delete_surface(surface_id: str) -> Dict[str, Any]:
    """v1.0 deleteSurface — remove a surface and all its components + data."""
    return {"version": A2UI_VERSION, "deleteSurface": {"surfaceId": surface_id}}


# ── compliance adapter: make our polling speak the protocol ─────────────────────
def poll_result_to_update(surface_id: str, envelope: Dict[str, Any], path: str) -> Dict[str, Any]:
    """Adapt a polled action envelope ({ok,data,total,error}) — what the wired
    renderer's live_refresh timer receives — into a conformant updateDataModel.
    On ok, patches the fresh data at `path`; on failure, patches an error object
    (so the surface can render the failure honestly rather than go stale)."""
    if envelope.get("ok"):
        value: Any = envelope.get("data")
        if envelope.get("total") is not None and isinstance(value, list):
            value = {"items": value, "total": envelope["total"]}
        return update_data_model(surface_id, value=value, path=path)
    return update_data_model(surface_id,
                             value={"error": envelope.get("error", "error")}, path=path)


# ── reference client-state + applier (RFC 6901) ─────────────────────────────────
def surface_state_from_create(msg: Dict[str, Any]) -> Dict[str, Any]:
    """Build the mutable client registry a receiver maintains, from a createSurface
    message: components as an id->component map, plus the data model + surfaceId."""
    cs = msg["createSurface"]
    return {
        "surfaceId": cs["surfaceId"],
        "catalogId": cs.get("catalogId"),
        "components": {c["id"]: dict(c) for c in cs.get("components", [])},
        # deep-copy: later pointer-patches must not mutate the source createSurface
        "dataModel": {} if cs.get("dataModel") is None else copy.deepcopy(cs["dataModel"]),
        "deleted": False,
    }


def _pointer_tokens(path: Optional[str]) -> List[str]:
    if path in (None, "", "/"):         # A2UI: the whole data model
        return []
    toks = (path[1:] if path.startswith("/") else path).split("/")
    if len(toks) > _MAX_DEPTH or _LOOSE_TILDE.search(path):
        raise ValueError(f"not a JSON Pointer: {path[:80]!r}")
    return [t.replace("~1", "/").replace("~0", "~") for t in toks]


# The same limits and list rules as cloud-run-renderer/static/a2ui-stream-runtime.v1.js:
# an update accepted here must be one the live page accepts too, with the same result.
_MAX_DEPTH = 200
_LOOSE_TILDE = re.compile(r"~(?![01])")
_INDEX = re.compile(r"0|[1-9][0-9]*")


def _key_in(node: Any, token: str, last: bool) -> Any:
    """The key a pointer token names in `node`: an index in a list, a name in a
    dict. "-" as the last token is the place after the end of a list."""
    if not isinstance(node, list):
        return token
    if token == "-" and last:
        return len(node)
    if not _INDEX.fullmatch(token):
        raise ValueError(f"not a list index: {token[:80]!r}")
    return int(token)


def _made(toks: List[str], value: Any) -> Any:
    """`value` inside new containers for a path that is not there yet: a list
    where an index comes next, as the official data model does, else a dict."""
    for t in reversed(toks):
        if t == "-" or re.fullmatch(r"[0-9]+", t):
            if t.strip("0") not in ("", "-"):
                raise ValueError(f"a list cannot begin at {t[:80]}")
            value = [value]
        else:
            value = {t: value}
    return value


def _pointer_set(root: Any, path: Optional[str], value: Any) -> Any:
    """All or nothing: everything that can be refused is refused before the
    first change to `root`."""
    toks = _pointer_tokens(path)
    value = copy.deepcopy(value)        # later patches must not reach into the message
    if not toks:                        # path '/' -> replace whole model
        return value if isinstance(value, dict) else {"": value}
    node = root
    for i, t in enumerate(toks):
        if not isinstance(node, (dict, list)):
            raise ValueError(f"cannot set {path!r}: a plain value is in the way")
        key = _key_in(node, t, i == len(toks) - 1)
        if isinstance(node, list):
            if key > len(node):
                raise ValueError(f"list index {key} would leave a gap")
            nxt = node[key] if key < len(node) else None
        else:
            nxt = node.get(key)
        if i == len(toks) - 1 or nxt is None:
            new = _made(toks[i + 1:], value)
            if isinstance(node, list) and key == len(node):
                node.append(new)
            else:
                node[key] = new
            return root
        node = nxt


def pointer_place(root: Any, path: Optional[str]) -> Any:
    """(container, key) of the entry `path` names, or (None, None) when there is
    no such container. The entry itself may be absent."""
    toks = _pointer_tokens(path)
    if not toks:
        return None, None
    node = root
    for i, t in enumerate(toks):
        if not isinstance(node, (dict, list)):
            return None, None
        key = _key_in(node, t, i == len(toks) - 1)
        if i == len(toks) - 1:
            return node, key
        node = (node[key] if key < len(node) else None) if isinstance(node, list) else node.get(key)


def _pointer_remove(root: Any, path: Optional[str]) -> Any:
    if not _pointer_tokens(path):
        return {}
    node, key = pointer_place(root, path)
    if isinstance(node, list):
        if key < len(node):
            node[key] = None            # the official data model empties the place and keeps the length
    elif node is not None:
        node.pop(key, None)
    return root


def apply_update(state: Dict[str, Any], msg: Dict[str, Any]) -> Dict[str, Any]:
    """Apply one incremental message to a client `state` (from
    surface_state_from_create). Returns the same (mutated) state. Reference
    semantics a conformant client MUST match."""
    if "updateComponents" in msg:
        uc = msg["updateComponents"]
        _guard(state, uc)
        for comp in uc.get("components", []):
            state["components"][comp["id"]] = dict(comp)   # upsert by id
    elif "updateDataModel" in msg:
        ud = msg["updateDataModel"]
        _guard(state, ud)
        path = ud.get("path", "/")
        # 2026-08-24: `value` is REQUIRED on the real message (see
        # update_data_model()'s own docstring) -- a well-formed message
        # always carries it. The real delete signal is `value` being
        # explicitly null, not the key being absent (which per the current
        # schema can't happen at all in a conformant message, but is
        # tolerated here the same way as null -- a stricter receiver could
        # reject it as malformed instead; this one stays permissive on the
        # receive side, same spirit as the rest of this module).
        if ud.get("value", None) is None:
            state["dataModel"] = _pointer_remove(state["dataModel"], path)
        else:
            state["dataModel"] = _pointer_set(state["dataModel"], path, ud["value"])
    elif "deleteSurface" in msg:
        _guard(state, msg["deleteSurface"])
        state["deleted"] = True
        state["components"] = {}
        state["dataModel"] = {}
    else:
        raise ValueError("not an incremental update message: " + ", ".join(msg))
    return state


def _guard(state: Dict[str, Any], inner: Dict[str, Any]) -> None:
    sid = inner.get("surfaceId")
    if sid is not None and state.get("surfaceId") is not None and sid != state["surfaceId"]:
        raise ValueError(f"surfaceId mismatch: message {sid} != state {state['surfaceId']}")


# ── channel abstraction: transport-agnostic delivery ────────────────────────────
class Channel:
    """Transport contract: something that DELIVERS incremental messages for a
    surface. Subclasses implement how (pull vs push); callers emit() the same
    protocol messages regardless."""
    def emit(self, msg: Dict[str, Any]) -> None:            # pragma: no cover - interface
        raise NotImplementedError


class PollChannel(Channel):
    """Compliance wrapper for the EXISTING pull-on-a-timer model. The client polls
    a named action on a timer (live_refresh); each poll result is adapted to an
    updateDataModel via poll_result_to_update. Not push, but protocol-compliant —
    covers dashboards/feedback pools where poll latency is fine."""
    def __init__(self, surface_id: str, path: str = "/") -> None:
        self.surface_id, self.path, self.buffer = surface_id, path, []

    def from_poll(self, envelope: Dict[str, Any]) -> Dict[str, Any]:
        msg = poll_result_to_update(self.surface_id, envelope, self.path)
        self.buffer.append(msg)
        return msg

    def emit(self, msg: Dict[str, Any]) -> None:
        self.buffer.append(msg)


class FirestorePushChannel(Channel):
    """TRUE push: the server enqueues incremental messages to Firestore under
    surface_updates/<surfaceId>; a client onSnapshot subscriber receives them in
    real time and applies them. The Firestore write is INJECTED (a writer callable
    that persists one message) so this is unit-testable and reusable across the
    server surfaces that already hold Firestore (e.g. the trade bot). The
    client-side subscription (JS onSnapshot in the deployed surface) is the live
    transport half — see A2UIState.html wiring; it needs deploy verification."""
    COLLECTION = "surface_updates"

    def __init__(self, surface_id: str, writer: Callable[[str, Dict[str, Any]], Any]) -> None:
        self.surface_id = surface_id
        self._writer = writer            # writer(collection_path, message) -> persists

    def emit(self, msg: Dict[str, Any]) -> None:
        # one document per message, ordered by the caller's own append order
        self._writer(f"{self.COLLECTION}/{self.surface_id}", msg)
