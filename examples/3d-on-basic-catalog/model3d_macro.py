"""Model3D: the model writes one short line naming a stored model; the macro expands it to Basic Catalog components only."""
import json, os
from a2ui.builder.v1_0.catalogs.basic import Card, Column, Image, Tabs, TabItem, Text
from a2ui.transformers.macros import macro
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shrink import shrink, uri

STORE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "store")
VIEWS = [("Scene", "night"), ("Turning", "turn"), ("Front", "front"), ("Corner", "corner"), ("From above", "above")]


@macro
def Model3D(name: str, motion: bool = True) -> Card:
    """A stored 3D model: an animated night scene or turning view where there is one, and still views.

    Args:
        name: Name of a model in the store.
        motion: Include the turning view (much larger).
    """
    if name not in os.listdir(STORE):        # names come from the store only, never a path from the model
        raise ValueError("unknown model; known: " + ", ".join(sorted(os.listdir(STORE))))
    d = os.path.join(STORE, name)
    meta = json.load(open(os.path.join(d, "meta.json")))

    def img(label, file):
        data = open(os.path.join(d, file + ".svg")).read()
        return Image(url=uri(shrink(data)), fit="contain",
                     description=f"{meta['title']}, {label.lower()}")

    tabs = [TabItem(title=t, child=img(t, f)) for t, f in VIEWS if (motion or f != "turn") and os.path.exists(os.path.join(d, f + ".svg"))]
    return Card(child=Column(children=[Text(text="**" + meta["title"] + "**"), Tabs(tabs=tabs),
                                       Text(text=meta["credit"], variant="caption")]))
