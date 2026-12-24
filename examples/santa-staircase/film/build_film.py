#!/usr/bin/env python3
"""Render scene.py to src/frames/film/index.html, the self-contained page the film floor shows in a frame.

Usage: python3 build_film.py /path/to/an/a2ui/checkout/with/motion_audio
The output is tracked, because it needs the renderer of this repository. motion_audio is not yet released there.

The page carries its own strict Content-Security-Policy. The renderer writes style="" attributes, which that policy refuses, so they are
moved to data-s and applied by a few lines of script before the film's own script runs. The picture is the same."""
import base64, hashlib, json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [sys.argv[1], str(Path(sys.argv[1]) / "scripts")]

import scene  # noqa: E402
from renderers import web_article as wa  # noqa: E402
import motion_lint as ml  # noqa: E402

OUT = HERE.parent / "src" / "frames" / "film" / "index.html"
APPLY = "<script>for(const e of document.querySelectorAll('[data-s]')){e.style.cssText=e.getAttribute('data-s');e.removeAttribute('data-s')}</script>"


# Before the first play the frame shows a later moment, with the gifts stacked; the first press or scrub goes back to the start.
# The film and its player are not changed: this only moves the player, through its own seek.
STILL = ("<script>(()=>{const p=Object.values(window.__a2uiMotion||{}).find(x=>x.seek);if(!p)return;p.seek(10.5);let first=true;"
         "const start=e=>{if(first&&e.target.closest('button,input')){first=false;p.seek(0)}};"
         "addEventListener('click',start,true);addEventListener('input',start,true)})()</script>")


def policy_safe(body):
    """style attributes in the markup (not inside scripts or styles) become data-s."""
    parts = re.split(r"(<script.*?</script>|<style.*?</style>)", body, flags=re.S)
    for i in range(0, len(parts), 2):
        parts[i] = re.sub(r"<[^>]*>", lambda m: re.sub(r"(\s)style=([\"'])", r"\1data-s=\2", m.group(0)), parts[i])
    out = "".join(p if not p.startswith("<script") else APPLY + p for p in parts)
    return out.replace('setAttribute("style",', 'setAttribute("data-s",')


def csp(doc):
    def digests(tag):
        return " ".join(sorted({"'sha256-" + base64.b64encode(hashlib.sha256(m.group(1).encode()).digest()).decode() + "'"
                                for m in re.finditer(r"<" + tag + r"[^>]*>(.*?)</" + tag + ">", doc, re.S)}))
    return ("default-src 'none'; script-src " + digests("script") + "; style-src " + digests("style") + "; img-src data:; "
            "media-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'")


def main():
    film = scene.build()
    problems = [x for x in ml.lint(film, cue_base=str(HERE)) if x["level"] in ("error", "warn")]
    assert not problems, problems
    wa._mo_install()
    body = wa.render([json.loads(json.dumps(film))], "light")
    frame_css = f"body{{margin:0;background:{scene.BG};color:{scene.SNOW};overflow-x:hidden}}main{{max-width:740px;margin:0 auto;padding:4px}}"
    doc = ("<!doctype html><html lang=\"en-GB\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
           f"<title>{scene.TITLE}</title><style>{frame_css}</style></head><body><main>" + policy_safe(body) + STILL + "</main></body></html>")
    doc = doc.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + csp(doc).replace("'", "&#x27;") + '">', 1)
    OUT.write_text(doc, encoding="utf-8")
    print(len(doc.encode()), "bytes")


main()
