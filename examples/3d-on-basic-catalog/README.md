# 3D scenes on the A2UI Basic Catalog

A Blender model and a three.js model, shown with `Card`, `Column`, `Text`, `Tabs` and `Image` only.
Live page: https://a2uicatalog.ai/what-is-a2ui/basic-catalog/demos/3d-scenes/

The 3D work is done before the message is sent. No AI model is called.

## Run the macro

    pip install a2ui-agent-sdk==0.15.0
    python demo.py lighthouse      # or: orrery

The agent's part is one A2UI Express line, `root = Model3D(name="lighthouse")`. The macro reads the stored drawings in `store/` and writes the messages to `messages.json`.

## What is here

| File | What it does |
|---|---|
| `model3d_macro.py`, `shrink.py`, `demo.py` | the macro, the drawing shrinker and a runner |
| `models/lighthouse.py` | builds the lighthouse with Blender's Python module (`pip install bpy`), writes a `.glb` |
| `models/orrery.mjs` | builds the orrery in three.js, writes a `.glb` |
| `scenes/night.py` | adds sky, sea and beam around the island drawing: `cd scenes && python night.py 654 192 452 582` |
| `scenes/observatory.py` | moves planets on their orbits around the frame drawing (needs `numpy`): `cd scenes && python observatory.py` |
| `store/` | the finished drawings |

## What is not here

The engine that turns a `.glb` model into an ink drawing is not part of this sample. Its output is included (`store/`, `scenes/*.frag`, `scenes/marks.json`), so everything above runs. To use your own model, draw its views as SVG with a tool of your choice and put them in `store/<name>/` with a `meta.json`.

## Limits

The views are fixed: you cannot turn a model by hand. Tried with `@a2ui/react` and A2UI v1.0.
