"""A field of the wrong type costs at most its own part, never the page (2026-12-24)."""
from __future__ import annotations

import json
import logging
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
sys.path[:0] = [str(ROOT / "scripts"), str(ROOT), str(ROOT / "tests")]

from renderers import apps_script_web, meet_stage, web_article as wa  # noqa: E402
from test_text_stays_text import core_js, examples  # noqa: E402,F401

WRONG = ["two", "", None, [], ["a"], {}, 7, -1, 2.5, True]


@pytest.mark.parametrize("kind,usual", [("heading", "h2"), ("subheading", "h3")])
def test_a_heading_level_that_is_not_a_number_is_the_usual_one(kind, usual):
    for level in ("two", "", None, [], {}, "2 or 3"):
        assert wa.render([{"type": kind, "text": "T", "level": level}]).startswith(f"<{usual} "), level
        assert apps_script_web.render_fragment([{"type": kind, "text": "T", "level": level}]).startswith(f"<{usual} "), level
    assert wa.render([{"type": kind, "text": "T", "level": "4"}]).startswith("<h4 ")
    assert wa.render([{"type": kind, "text": "T", "level": 9}]).startswith("<h6 ")


def test_no_wrong_type_stops_the_page():
    logging.disable(logging.CRITICAL)
    try:
        for atom, block in examples().items():
            for key in block:
                for value in WRONG:
                    wa.render([{**block, "type": atom, key: value}])
    finally:
        logging.disable(logging.NOTSET)


def test_a_part_that_cannot_be_drawn_says_so_and_the_rest_is_drawn():
    bad, good = {"type": "live_metric", "value": "<b>x"}, {"type": "body", "text": "still here"}
    html = wa.render([bad, good])
    assert "Error rendering <strong>live_metric</strong>" in html and "still here" in html and "<b>x" not in html
    assert "still here" in apps_script_web.render_fragment([bad, good])
    assert "still here" in meet_stage.render([{"area": "main", "blocks": [{"type": "table", "rows": 3}, good]}])


def test_masonry_sizes_that_cannot_be_built(core_js, tmp_path):      # noqa: F811
    """No size keeps either renderer drawing for ever."""
    blocks = [{"component": "masonry_elevation", "width_mm": 3000, "height_mm": 2000, "unit_l_mm": 500, "course_h_mm": 200, "courses": 3, k: v}
              for k in ("width_mm", "height_mm", "unit_l_mm", "course_h_mm") for v in (-1, 0, "x", None, 1e-9)]
    f = tmp_path / "d.js"
    f.write_text("global.window=global;" + (core_js / "core.js").read_text(encoding="utf-8")
                 + f";console.log(JSON.stringify({json.dumps(blocks)}.map(function(b){{return renderAtoms([b]).length}})))", encoding="utf-8")
    out = json.loads(subprocess.run(["node", str(f)], capture_output=True, text=True, timeout=30, check=True).stdout.splitlines()[-1])
    assert len(out) == len(blocks) and all(n > 200 for n in out)
    assert all("Error rendering" not in wa.render([b]) for b in blocks)


def test_a_picture_address_is_never_read_while_drawing(monkeypatch):
    monkeypatch.setattr(wa.urllib.request, "urlopen", lambda *a, **k: pytest.fail("read an address"))
    for url in ("https://a.invalid/x.png", "HTTPS://a.invalid/x.png", "file:///nowhere.png", "pic.png"):
        wa.render([{"type": "image_pair", "left": {"url": url}, "right": {"url": url}}, {"type": "image", "url": url}])
