"""The home page's LATEST pill follows the live blog, and never fails the build when the blog cannot be read."""
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location("gap", Path(__file__).parent.parent / "scripts" / "generate_atom_pages.py")
gap = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gap)

SITEMAP = "".join(f"<url><loc>https://a2uicatalog.ai/blog/{s}/</loc><lastmod>{d}</lastmod></url>" for s, d in (("009-old", "2026-01-01"), ("024-new-one", "2027-01-02")))


def test_picks_the_highest_number_and_reads_its_title():
    post = gap._live_latest_post(lambda url: SITEMAP if url.endswith("sitemap.xml") else "<h1 class=x>A &amp; B</h1>")
    assert post == {"title": "A & B", "slug": "024-new-one", "date": "2027-01-02"}


def test_unreadable_blog_gives_none():
    def boom(url):
        raise OSError("down")
    assert gap._live_latest_post(boom) is None
