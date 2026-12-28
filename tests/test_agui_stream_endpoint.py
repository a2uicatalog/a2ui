"""GET /agui-stream/{context_id}/{surface_id} -- the real SSE bridge from
A2A traffic to AG-UI-shaped events. Sending is driven through the real
A2A client/server pair (httpx.ASGITransport works fine for ordinary
request/response calls -- proven throughout tests/test_a2a_counterpart.py).

Receiving is driven by calling main.agui_event_lines() DIRECTLY, not
through an HTTP client: httpx.ASGITransport was confirmed (2026-08-24,
building this) to buffer an ASGI response's ENTIRE body before returning
anything to the caller, which makes a genuinely infinite SSE stream
untestable through it at all (a real transport limitation, not a bug in
the endpoint -- reproduced with a minimal Starlette repro before
concluding this). Driving the real generator function directly still
exercises the real subscribe/publish/format logic end to end; only the
HTTP/ASGI plumbing around it is untested here (structurally identical to
every other route already registered and exercised in this file's
sibling tests). The real end-to-end HTTP+browser path is the manual/
visual proof (scripts/a2a_demo_composition.py + a real browser), per the
approved Phase 4 plan.
"""
from __future__ import annotations

import asyncio
import copy
import json
import shutil
import subprocess
from pathlib import Path

import httpx
import pytest
from a2a.client import A2ACardResolver, ClientConfig, ClientFactory
from a2a.types import DataPart, Message, Part, Role

from a2a_counterpart.main import agui_event_lines, executor
from a2a_counterpart.main import app as counterpart_app
from renderers.a2a_extension import A2A_EXTENSION_URI, wrap_messages_for_sdk
from renderers.a2ui_v1 import emit_surface
from renderers.a2ui_v1_updates import delete_surface, update_components, update_data_model


async def _send(context_id: str, message_id: str, messages: list[dict]) -> None:
    transport = httpx.ASGITransport(app=counterpart_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://counterpart.local") as hc:
        card = await A2ACardResolver(hc, "http://counterpart.local").get_agent_card()
        client = ClientFactory(ClientConfig(httpx_client=hc, streaming=False)).create(
            card, extensions=[A2A_EXTENSION_URI])
        msg = Message(role=Role.user, message_id=message_id, context_id=context_id,
                      parts=[Part(root=DataPart(**wrap_messages_for_sdk(messages)))])
        async for _ in client.send_message(msg, extensions=[A2A_EXTENSION_URI]):
            pass


def _parse_sse_line(line: str) -> dict:
    assert line.startswith("data:")
    return json.loads(line.split("data:", 1)[1].strip())


async def _collect_n_records(context_id: str, surface_id: str, count: int,
                             ready: asyncio.Event) -> list[dict]:
    records = []
    gen = agui_event_lines(context_id, surface_id)
    first = await gen.__anext__()
    assert _parse_sse_line(first.strip().split("\n")[-1])["type"] == "Connected"
    ready.set()
    async for chunk in gen:
        records.append(_parse_sse_line(chunk.strip().split("\n")[-1]))
        if len(records) >= count:
            await gen.aclose()
            return records
    return records


def test_real_composition_scenario_streams_in_order():
    async def scenario():
        import uuid
        context_id = f"sse-{uuid.uuid4().hex[:8]}"
        surface_id = "sse-surface"
        ready = asyncio.Event()

        collector = asyncio.ensure_future(
            _collect_n_records(context_id, surface_id, count=13, ready=ready))
        await ready.wait()  # subscriber must be registered before sending, or events are missed

        create_msg = emit_surface(
            {"title": "SSE Test", "blocks": [{"type": "body", "text": "hi"}]},
            surface_id=surface_id)
        await _send(context_id, "sse-1", [create_msg])

        flights_update = update_components(surface_id, [
            {"id": "flights_card", "component": "Text", "text": "on time"}])
        await _send(context_id, "sse-2", [flights_update])

        weather_update = update_components(surface_id, [
            {"id": "weather_card", "component": "Text", "text": "sunny"}])
        await _send(context_id, "sse-3", [weather_update])

        return await asyncio.wait_for(collector, timeout=10)

    records = asyncio.run(scenario())
    types = [r["type"] for r in records]
    assert types == [
        "RunStarted", "StepStarted", "StateSnapshot",
        "ToolCallStart", "ToolCallResult",
        "TextMessageStart", "TextMessageContent", "TextMessageEnd",
        "ToolCallStart", "ToolCallResult",
        "TextMessageStart", "TextMessageContent", "TextMessageEnd",
    ]
    assert records[3]["payload"]["toolName"] == "flights_card"
    assert records[6]["payload"]["delta"] == "on time"
    assert records[8]["payload"]["toolName"] == "weather_card"
    assert records[11]["payload"]["delta"] == "sunny"


def test_a_message_sent_before_subscribing_is_not_retroactively_delivered():
    """Real live-stream semantics: a subscriber gets the data model as it is
    now, then only the events published AFTER it subscribes -- confirms this isn't accidentally a replay/log,
    which would be a different (and more expensive) thing to have built."""
    async def scenario():
        import uuid
        context_id = f"sse-early-{uuid.uuid4().hex[:8]}"
        surface_id = "sse-early-surface"

        create_msg = emit_surface(
            {"title": "Too Early", "blocks": [{"type": "body", "text": "hi"}]},
            surface_id=surface_id)
        await _send(context_id, "early-1", [create_msg])

        ready = asyncio.Event()
        collector = asyncio.ensure_future(
            _collect_n_records(context_id, surface_id, count=6, ready=ready))
        await ready.wait()

        second_update = update_components(surface_id, [
            {"id": "late_card", "component": "Text", "text": "after subscribe"}])
        await _send(context_id, "early-2", [second_update])

        return await asyncio.wait_for(collector, timeout=10)

    records = asyncio.run(scenario())
    assert [r["type"] for r in records] == [
        "StateSnapshot",
        "ToolCallStart", "ToolCallResult",
        "TextMessageStart", "TextMessageContent", "TextMessageEnd",
    ]


_RUNTIME_JS = Path(__file__).parent.parent / "cloud-run-renderer" / "static" / "a2ui-stream-runtime.v1.js"
_READ_WITH_REAL_RUNTIME = """
const { A2UIStreamRuntime } = require(process.argv[1]);
let state = null, flush = null;
const runtime = A2UIStreamRuntime({
  container: {},
  mountAtom: (family) => ({ onEvent(e) { if (family === 'state') state = e.state; }, destroy() {} }),
  raf: (fn) => { flush = fn; return 1; }, caf: () => {},
});
runtime._ingestRawChunk(require('fs').readFileSync(0, 'utf8'));
flush();
console.log(JSON.stringify(state));
"""


def _page_state(wire: str):
    out = subprocess.run([shutil.which("node"), "-e", _READ_WITH_REAL_RUNTIME, str(_RUNTIME_JS)],
                         input=wire, capture_output=True, text=True, timeout=30)
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout)


def _create(model=None):
    msg = emit_surface({"title": "T", "blocks": [{"type": "body", "text": "x"}]}, surface_id="s")
    if model is not None:
        msg["createSurface"]["dataModel"] = model
    return msg


def _set(value, path):
    return update_data_model("s", value, path)


_SAME = {  # name: (messages, how many were applied before the page opened)
    "a removed list entry": ([_create({"l": [1, 2, 3]}), _set(None, "/l/0"), _set(9, "/l/2")], 0),
    "a removal past the end of a list": ([_create({"l": [1]}), _set(None, "/l/4"), _set(2, "/l/1")], 0),
    "a page opened late": ([_create({"seed": 1}), _set([1], "/l"), _set(2, "/l/1"), _set(3, "/l/2")], 3),
    "a page opened after the last change": ([_create({"seed": 1}), _set(2, "/n")], 2),
    "created again without data": ([_create({"seed": 1}), _set(5, "/n"), _create()], 0),
    "deleted, then updated": ([_create({"seed": 1}), delete_surface("s"), _set(5, "/n")], 0),
    "a value changed while its event waits": ([_create({}), _set({"l": [1, 2]}, "/v"), _set(None, "/v/l/0")], 0),
    "refused sets": ([_create({"n": 1}), _set(1, "/a/b/5"), _set(1, "/n/x"), _set(1, "/a/01"), _set(1, "/a~b")], 0),
    "list places": ([_create({}), _set(1, "/a/00"), _set(2, "/a/-"), _set(3, "/b/-/c")], 0),
    "an empty name": ([_create({}), _set(1, "//a")], 0),
    "a whole model that is not a map": ([_create({"x": 1}), _set([1, 2], "/"), _set(1, "/k")], 0),
    "NaN, which JSON cannot carry": ([_create({"x": 1}), _set(float("nan"), "/x"), _set(2, "/y")], 0),
}


@pytest.mark.skipif(not shutil.which("node"), reason="node not available")
@pytest.mark.parametrize("name", _SAME)
def test_the_page_holds_what_the_server_holds(name, monkeypatch):
    import uuid
    monkeypatch.setattr("a2a_counterpart.main._AGUI_PACE_SECONDS", 0)
    messages, before = _SAME[name]
    messages = copy.deepcopy(messages)
    context_id = f"same-{uuid.uuid4().hex[:8]}"

    async def scenario():
        executor._apply_batch(context_id, messages[:before])
        gen = agui_event_lines(context_id, "s")
        chunks = [await gen.__anext__()]
        executor._apply_batch(context_id, messages[before:])  # all of it before the page reads any
        while True:
            try:
                chunks.append(await asyncio.wait_for(gen.__anext__(), 0.2))
            except asyncio.TimeoutError:
                return "".join(chunks)

    wire = asyncio.run(scenario())
    assert _page_state(wire) == executor.state[(context_id, "s")]["dataModel"]


@pytest.mark.skipif(not shutil.which("node"), reason="node not available")
def test_data_updates_reach_the_real_browser_runtime():
    """The server's own frames, read by the browser's own runtime. Each side
    had passing tests while no data update reached the screen: the server
    sends {type, payload} and the runtime took that whole object for the
    payload (found 2026-12-28)."""
    async def scenario():
        import uuid
        context_id = f"wire-{uuid.uuid4().hex[:8]}"
        surface_id = "wire-surface"
        create = emit_surface({"title": "T", "blocks": [{"type": "body", "text": "x"}]},
                              surface_id=surface_id)
        create["createSurface"]["dataModel"] = {"seed": 1}
        gen = agui_event_lines(context_id, surface_id)
        chunks = [await gen.__anext__()]  # Connected: the subscriber is registered
        await _send(context_id, "m1", [
            create,
            update_data_model(surface_id, [{"cost": 1}], "/points"),
            update_data_model(surface_id, 2, "/points/0/cost"),
            update_data_model(surface_id, 9, "/points/nonsense"),  # refused by the server
            update_data_model(surface_id, {"cost": 3}, "/points/1"),
            update_data_model(surface_id, None, "/seed"),
        ])
        for _ in range(7):  # RunStarted, StepStarted, StateSnapshot, 4 x StateDelta
            chunks.append(await asyncio.wait_for(gen.__anext__(), 5))
        await gen.aclose()
        return "".join(chunks), executor.state[(context_id, surface_id)]["dataModel"]

    wire, server_model = asyncio.run(scenario())
    assert _page_state(wire) == server_model == {"points": [{"cost": 2}, {"cost": 3}]}


def _get(path: str) -> httpx.Response:
    async def go():
        transport = httpx.ASGITransport(app=counterpart_app)
        async with httpx.AsyncClient(transport=transport, base_url="http://counterpart.local") as hc:
            return await hc.get(path)
    return asyncio.run(go())


@pytest.mark.parametrize("bad", [
    "%22-alert(1)-%22", "%3C%2Fscript%3E", "a%0A", "a%5C", "a.b", "%E2%80%A8", "a%20b"])
def test_demo_refuses_an_id_that_could_be_code(bad):
    from urllib.parse import unquote
    for path in (f"/demo/{bad}/s", f"/demo/c/{bad}"):
        r = _get(path)
        assert r.status_code in (400, 404), path  # 404: a decoded slash is another route
        assert unquote(bad) not in r.text


def test_demo_puts_the_urls_in_as_js_strings():
    r = _get("/demo/demo-1a_B/shared-dashboard")
    assert r.status_code == 200
    assert 'runtime.connect("/agui-stream/demo-1a_B/shared-dashboard")' in r.text
    assert 'fetch("/render-fragment/demo-1a_B/shared-dashboard")' in r.text
    assert "__A2A_" not in r.text


def test_js_string_cannot_leave_its_literal_or_its_script():
    from a2a_counterpart.main import _js_string
    evil = '"-alert(1)-"\\ </script><!-- & \u2028\n'
    out = _js_string(evil)
    assert json.loads(out) == evil
    assert out.isascii() and not set("<>&\n") & set(out)
    assert '"' not in out[1:-1].replace('\\"', "")
