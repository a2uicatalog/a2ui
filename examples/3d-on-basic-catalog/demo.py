"""One A2UI Express line, expanded by the macro into Basic Catalog messages. python demo.py lighthouse|orrery"""
import json, sys
from a2ui.core.basic_catalog import BasicCatalog
from a2ui.inference_formats.express import ExpressFormat
from a2ui.transformers.macros import MacroExpander
from model3d_macro import Model3D

name = sys.argv[1] if len(sys.argv) > 1 else "lighthouse"
line = 'root = Model3D(name="%s")' % name
exp = MacroExpander([Model3D], passthrough_components=["Text", "Column", "Card", "Image", "Tabs"])
fmt = ExpressFormat(catalogs=[exp.transform_to_inference_catalog(BasicCatalog("1.0"))], surface_id=name)
parts = fmt.create_parser().parse_response("<a2ui>\n" + line + "\n</a2ui>\n")
out = exp.transform_to_transport(next(p.a2ui for p in parts if getattr(p, "a2ui", None)))
msgs = [json.loads(m.model_dump_json(by_alias=True, exclude_none=True)) for m in out]
text = json.dumps(msgs, separators=(",", ":"))
open("messages.json", "w").write(text)
print(line, "->", len(text), "bytes in messages.json")
