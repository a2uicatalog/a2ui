"""What's Cooking optional private fragment: absent => page byte-identical;
present => spliced directly under 'Currently cooking'. Never touches public/."""
import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
_spec = importlib.util.spec_from_file_location("gen_authoring", ROOT / "scripts" / "gen_authoring.py")
ga = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ga)

MARK = '<section id="atoms-marker">pipeline</section>'


def _page(monkeypatch, tmp_path, fragment):
    f = tmp_path / "whatscooking-atoms.html"
    if fragment is not None:
        f.write_text(fragment, encoding="utf-8")
    monkeypatch.setattr(ga, "WHATSCOOKING_ATOMS_HTML", f)
    return ga.build_whatscooking_page({}, {}, [])


def test_absent_fragment_leaves_page_unchanged(monkeypatch, tmp_path):
    page = _page(monkeypatch, tmp_path, None)
    assert "atoms-marker" not in page
    assert "</div>\n<div class=\"section\" style=\"padding-top:0\">\n  <h2 style=\"font-size:1.05rem;margin:24px 0 12px\">Start a new draft" in page
    # deterministic: a second build is identical
    assert page == _page(monkeypatch, tmp_path, None)


def test_present_fragment_spliced_under_currently_cooking(monkeypatch, tmp_path):
    base = _page(monkeypatch, tmp_path, None)
    page = _page(monkeypatch, tmp_path, MARK)
    i_cook = page.index("Currently cooking")
    i_mark = page.index(MARK)
    i_new = page.index("Start a new draft")
    assert i_cook < i_mark < i_new
    assert page.replace("\n" + MARK, "", 1) == base


def test_previews_only_copied_to_public_full():
    src = (ROOT / "scripts" / "gen_authoring.py").read_text(encoding="utf-8")
    assert '"public-full" / "previews"' in src
