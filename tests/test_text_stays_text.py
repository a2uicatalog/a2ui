"""Text in a payload stays text, in both twins (2026-12-24).

Every atom the renderers register is drawn with awkward text in every property it reads, and the drawing is read the way a browser reads it: the
text may appear as text, never as an element, an attribute, a style or a rule of its own, code outside a string, or a link that runs. What an atom
reads is asked of the atom itself, so a new atom, or a new property of an old one, is tried without being listed here. No browser, no network.

The Apps Script renderer is drawn and judged by tests/text_stays_text.js; the Python twin is drawn here and judged by the same code.
"""
from __future__ import annotations

import copy
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
sys.path[:0] = [str(ROOT / "scripts"), str(ROOT)]

import gen_mcp_apps_bundle as gen  # noqa: E402
import generate_atom_pages as pages  # noqa: E402
import yaml  # noqa: E402

from renderers import web_article as wa  # noqa: E402

JS = ROOT / "tests" / "text_stays_text.js"
M = ('zq7" zq7a="1" \' zq7b=\'1\' --></style></script></title></textarea><zq7x zq7a="1">zq7')
SORTS = {
    "markup": lambda v: M,
    "suffix": lambda v: str("12" if v is None or isinstance(v, (list, dict)) else v) + '" zq7a="1"\' zq7b=\'1\'><zq7x zq7a="1">',
    "css": lambda v: "red;--zq7p:1}zq7sel{--zq7p:1}zq7e{color:red",
    "cssslash": lambda v: "}zq7sel{--zq7p:1}\\",
    "slash": lambda v: "zq7\\\n",
    "quotes": lambda v: "zq7\");__zq7=1;(\"');__zq7=1;('",
    "link": lambda v: " java\tscript:__zq7=1",
    "list": lambda v: [M, M],
    "table": lambda v: {M: M, **{k: M for k in ("type", "component", "id", "name", "label", "text", "value", "title", "color", "kind", "status", "url")}},
}
FEW = ("markup", "slash", "css", "cssslash", "quotes")


def examples() -> dict:
    out = {}
    for atom in yaml.safe_load((ROOT / "atoms" / "schema.yaml").read_text(encoding="utf-8"))["blocks"]:
        try:
            block = pages.example_payload(atom)      # JSON text
        except Exception:      # noqa: BLE001 - an atom without an example starts from an empty block
            block = {}
        out[atom["type"]] = {k: v for k, v in (json.loads(block) if isinstance(block, str) else block).items() if k not in ("type", "component")}
    return out


def judged(tmp_path, *args) -> dict:
    proc = subprocess.run(["node", str(JS), *map(str, args)], capture_output=True, text=True, timeout=600)
    assert proc.returncode == 0, proc.stderr[-1500:]
    return json.loads(proc.stdout)


def told(faults) -> str:
    return "\n".join(f"{a}.{p}: became {w} ({s})" for a, p, s, w in faults[:40]) + ("" if len(faults) <= 40 else f"\n... and {len(faults) - 40} more")


class Asked(dict):
    """A block that writes down every key asked for and not there, with the way to it."""

    def __init__(self, value, way, missing):
        super().__init__({k: ask(v, way + (k,), missing) for k, v in value.items()})
        self._way, self._missing = way, missing

    def _note(self, k):
        if isinstance(k, str) and not dict.__contains__(self, k):
            self._missing[self._way + (k,)] = 1

    def get(self, k, d=None):
        self._note(k)
        return dict.get(self, k, d)

    def __getitem__(self, k):
        self._note(k)
        return dict.__getitem__(self, k)

    def __contains__(self, k):
        self._note(k)
        return dict.__contains__(self, k)


def ask(v, way, missing):
    if isinstance(v, dict):
        return Asked(v, way, missing)
    if isinstance(v, list):
        return [ask(x, way + (i,), missing) for i, x in enumerate(v)]
    return v


def put(block, way, value):
    out = copy.deepcopy(block)
    x = out
    for i, k in enumerate(way):
        if i == len(way) - 1:
            if isinstance(x, list):
                while len(x) <= k:
                    x.append(None)
            x[k] = value
            return out
        have = x[k] if isinstance(x, list) and len(x) > k else x.get(k) if isinstance(x, dict) else None
        if not isinstance(have, (dict, list)):
            have = [] if isinstance(way[i + 1], int) else {}
            if isinstance(x, list):
                while len(x) <= k:
                    x.append(None)
            x[k] = have
        x = have
    return out


def at(block, way):
    for k in way:
        try:
            block = block[k]
        except (KeyError, IndexError, TypeError):
            return None
    return block


def reads(plain, block):
    missing = {}
    try:
        plain(ask(copy.deepcopy(block), (), missing))
    except Exception:      # noqa: BLE001 - what was read until then still counts
        pass
    return list(missing)


def ways(plain, block, depth):
    out = {}

    def walk(v, way):
        if way and way != ("component",):
            out[way] = 1
        if isinstance(v, list):
            for i, x in enumerate(v[:1]):
                walk(x, way + (i,))
        elif isinstance(v, dict):
            for k in list(v)[:40]:
                walk(v[k], way + (k,))
    walk(block, ())
    edge = reads(plain, block)
    out.update(dict.fromkeys(edge, 1))
    for _ in range(depth):
        more = []
        for way in edge[:60]:
            for probe in ([{}], {}):
                for q in reads(plain, put(block, way, probe)):
                    if q not in out and len(q) > len(way) and q[:len(way)] == way:
                        out[q] = 1
                        more.append(q)
        edge = more
    return list(out)


def python_drawings(out, only=None) -> dict:
    """Writes [atom, place, sort, html] a line to out for the Python twin; how many places each atom has."""
    base = examples()
    plain = dict(wa._RENDERERS)
    wa.render([])      # puts the payload guard round the renderers
    count = {}
    for atom, fn in plain.items():
        if not callable(fn) or (only and atom not in only):
            continue
        done, block = set(), base.get(atom, {})
        plain_fn = PLAIN.get(atom, fn)

        def go(b, depth, tag, sorts, atom=atom, plain_fn=plain_fn, done=done):
            for way in ways(plain_fn, b, depth):
                key = ".".join("#" if isinstance(k, int) else k for k in way)
                if tag + key in done:
                    continue
                done.add(tag + key)
                for sort in sorts:
                    try:
                        html = wa._RENDERERS[atom]({**put(b, way, SORTS[sort](at(b, way))), "component": atom})
                    except Exception:      # noqa: BLE001 - an atom that refuses the value draws nothing
                        continue
                    if isinstance(html, str) and re.search("zq7", html, re.I):
                        out.write(json.dumps([atom, key, sort, html]) + "\n")
        go(block, 2, "", SORTS)
        for k in list(block)[:20]:
            go({q: v for q, v in block.items() if q != k}, 0, "", FEW)
        whole = copy.deepcopy(block)
        found = ways(plain_fn, block, 1)
        parents = {w[:-1] for w in found if len(w) > 1}
        for way in found:
            if at(whole, way) is None and way not in parents and way != ("type",):
                whole = put(whole, way, "a")
        go(whole, 0, "all ", FEW)
        count[atom] = len(done)
    return count


def unwrapped(fn):
    """The renderer itself: the payload guard and the entrance wrapper hand on a copy of the block, which hides what the renderer reads."""
    while getattr(fn, "_gd", False) or getattr(fn, "_mo", False):
        fn = fn.__closure__[fn.__code__.co_freevars.index("f")].cell_contents
    return fn


PLAIN = {k: unwrapped(f) for k, f in wa._RENDERERS.items() if callable(f)}


@pytest.fixture(scope="module")
def core_js(tmp_path_factory):
    script = [b for b in re.findall(r"<script>\n(.*?)\n</script>", gen.build_bundle(), re.S) if "a2ui-core" in b[:300]][0]
    d = tmp_path_factory.mktemp("text")
    (d / "core.js").write_text(script, encoding="utf-8")
    (d / "sources.js").write_text("\n".join(p.read_text(encoding="utf-8") for p in gen.renderer_files()), encoding="utf-8")
    (d / "examples.json").write_text(json.dumps(examples()), encoding="utf-8")
    return d


def test_the_judge_sees_every_way_out(tmp_path):
    """The reader itself: each way out is seen, and the same text properly written is not."""
    bad = {
        "element": f"<p>{M}</p>", "attribute": '<p title="zq7" zq7a="1">', "style": '<p style="color:red;--zq7p:1">', "rule": "<style>a{color:red}zq7sel{--zq7p:1}</style>",
        "script": '<script>var a="zq7");__zq7=1;("";</script>', "handler": "<b onclick=\"f('zq7&quot;);&#39;);__zq7=1;(&#39;')\">", "link": '<a href=" java\tscript:__zq7=1">x</a>',
        "string": '<script>var a="zq7\\";f();</script>',
    }
    good = {
        "text": f"<p>{wa._cv_esc(M)}</p>", "attribute": f'<p title="{wa._cv_esc(M)}">', "script": '<script>var a="zq7\\u0022);__zq7=1;(";</script>',
        "handler": "<b onclick=\"f('zq7')\">", "comment": f"<!-- {wa._cv_esc(M)} -->", "link": '<a href="https://zq7.invalid/">zq7</a>',
    }
    f = tmp_path / "d.jsonl"
    f.write_text("\n".join(json.dumps([k, "p", "s", h]) for k, h in bad.items()), encoding="utf-8")
    assert {x[0] for x in judged(tmp_path, "judge", f)["faults"]} == set(bad)
    f.write_text("\n".join(json.dumps([k, "p", "s", h]) for k, h in good.items()), encoding="utf-8")
    assert judged(tmp_path, "judge", f)["faults"] == []


PARTS = 5      # each well under a minute


@pytest.mark.parametrize("part", range(PARTS))
def test_apps_script_renderer(core_js, tmp_path, part):
    got = judged(tmp_path, "gas", core_js / "core.js", core_js / "examples.json", f"{part}/{PARTS}")
    assert not got["faults"], told(got["faults"])
    without = sorted(a for a, n in got["places"].items() if not n)
    assert set(without) <= READS_NOTHING | READS_WITH_SERVICES, f"no property found to try: {without}"
    assert got["atoms"] > 700 // PARTS
    DRAWN[part] = set(got["places"])


def test_apps_script_services_and_none_left_out(core_js, tmp_path):
    """Atoms that draw what a mailbox, a calendar or a document gave them; and that the parts above are the whole."""
    got = judged(tmp_path, "gas", core_js / "core.js", core_js / "examples.json", "divider", core_js / "sources.js")
    assert not got["faults"], told(got["faults"])
    assert got["served"] > 5 and all(got["places"].get(a) for a in READS_WITH_SERVICES)
    if len(DRAWN) == PARTS:      # not when one part is run alone
        assert set(examples()) - set().union(*DRAWN.values()) <= NOT_ON_APPS_SCRIPT, "atoms of the schema that were not drawn"


DRAWN: dict = {}
READS_WITH_SERVICES = {"gemini_handoff"}      # reads its block only once a service has answered
NOT_ON_APPS_SCRIPT = {"chat_thread", "form_field", "incident_log", "service_status_board", "stat_pulse", "weather_now", "weather_outlook"}      # drawn elsewhere
READS_NOTHING = {"Divider", "divider", "iso_fireworks_panel", "skeleton_stage_card"}      # the same drawing whatever the block says


@pytest.mark.parametrize("part", range(3))
def test_python_twin(tmp_path, part):
    f = tmp_path / "drawn.jsonl"
    names = set(sorted(PLAIN)[part::3])
    with f.open("w", encoding="utf-8") as out:
        count = python_drawings(out, names)
    got = judged(tmp_path, "judge", f)
    assert not got["faults"], told(got["faults"])
    assert set(count) == names and len(PLAIN) > 700
    assert sum(1 for n in count.values() if n > 3) > 200, "the atoms are not being asked what they read"


def test_the_smaller_python_renderers(tmp_path):
    """The Apps Script page and the meeting stage in Python, and the page round a single atom."""
    from renderers import apps_script_web as page, meet_stage as stage
    from renderers.render_wrap import wrap_atom_html
    base = examples()
    f = tmp_path / "drawn.jsonl"
    with f.open("w", encoding="utf-8") as out:
        for name, table, draw in (
            ("page", page._RENDERERS, lambda k, b: page.render_fragment([{**b, "component": k}])),
            ("stage", stage._BLOCK_RENDERERS, lambda k, b: stage.render([{"area": "main", "blocks": [{**b, "type": k}]}])),
        ):
            for atom, fn in table.items():
                for way in ways(fn, base.get(atom, {}), 2):
                    for sort, text in SORTS.items():
                        block = put(base.get(atom, {}), way, text(at(base.get(atom, {}), way)))
                        out.write(json.dumps([f"{name} {atom}", ".".join(map(str, way)), sort, draw(atom, block)]) + "\n")
        for sort, text in SORTS.items():
            t = text("x")
            out.write(json.dumps(["page", "title", sort, page.render([], title=t)]) + "\n")
            out.write(json.dumps(["stage", "area", sort, stage.render([{"area": t, "blocks": [{"type": str(t)}]}])]) + "\n")
            out.write(json.dumps(["wrap", "title", sort, wrap_atom_html("", 1, t, t)]) + "\n")
    got = judged(tmp_path, "judge", f)
    assert not got["faults"], told(got["faults"])
    assert got["drawings"] > 1000
