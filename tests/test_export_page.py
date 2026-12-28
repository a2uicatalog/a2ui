"""The film export page is served from play.a2uicatalog.ai; a2uicatalog.ai forwards its links there."""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
PUBLIC, PLAY = ROOT / "public", ROOT / "public-play"
EXPORT = "surfaces/mcp-apps/export/index.html"


def _headers(path):
    """The lines public/_headers gives one exact rule."""
    m = re.search(r"^" + re.escape(path) + r"\n((?:[ \t]+.*\n)+)", (PUBLIC / "_headers").read_text(), re.M)
    return m.group(1) if m else ""


@pytest.mark.parametrize("path", ["/surfaces/mcp-apps/renderer-bundle*", "/surfaces/diagram-studio/view*",
                                  "/surfaces/amiga/", "/surfaces/amiga/index*"])
def test_view_files_carry_framing_and_opener_headers(path):
    rule = _headers(path)
    assert "Content-Security-Policy: frame-ancestors 'self'" in rule
    assert "Cross-Origin-Opener-Policy: same-origin" in rule


def test_the_export_page_forwards_links_to_the_play_address():
    html = (PUBLIC / EXPORT).read_text()
    script = html[html.rindex("<script>"):]
    assert script.index("location.replace('https://play.a2uicatalog.ai/surfaces/mcp-apps/export/' + location.hash)") < script.index("location.hash.slice(1)")
    hosts = re.search(r"!/(\^.+?\$)/\.test\(location\.hostname\)", script).group(1)
    for ok in ("play.a2uicatalog.ai", "localhost", "192.168.1.196"):
        assert re.search(hosts, ok), ok
    for no in ("a2uicatalog.ai", "www.a2uicatalog.ai", "full.a2uicatalog.ai", "xplay.a2uicatalog.ai", "playxa2uicatalog.ai",
               "schemaestro.com", "www.schemaestro.com", "a2uicatalog.example.workers.dev", ""):
        assert not re.search(hosts, no), no


def test_the_play_address_has_everything_the_export_page_loads():
    html = (PLAY / EXPORT).read_text()
    assert html == (PUBLIC / EXPORT).read_text()
    assert "/surfaces/mcp-apps/renderer-bundle.html /renderer-bundle 302" in (PLAY / "_redirects").read_text()
    for f in re.findall(r"'/(vendors/client-export/[\w.]+)'", html):
        assert (PLAY / f).read_bytes() == (PUBLIC / f).read_bytes(), f


def test_the_play_address_is_deployed_first():
    yml = (ROOT / ".github" / "workflows" / "deploy.yml").read_text()
    assert yml.index("deploy --config wrangler-play.toml") < yml.index("- name: Deploy to Cloudflare Workers\n")
