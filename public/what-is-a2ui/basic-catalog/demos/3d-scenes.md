# Blender and three.js 3D scenes in A2UI

The Basic Catalog has no 3D component. These two scenes are drawn before the message is sent, so the official renderer shows them with Card, Column, Text, Tabs and Image. No AI model is called.

- **A lighthouse, modelled in Blender.** The beam, sea and stars are added around the drawing as CSS animation. The agent writes `root = Model3D(name="lighthouse")`. The message is 434 KB before compression.
- **A brass orrery, written in three.js.** The planets move along their orbits around one drawing of the brass frame. The agent writes `root = Model3D(name="orrery")`. The message is 719 KB before compression.

What this does not do: you cannot turn a model by hand, and it does not run your three.js code or shaders.

Code: https://github.com/a2uicatalog/a2ui/tree/main/examples/3d-on-basic-catalog

Page: https://a2uicatalog.ai/what-is-a2ui/basic-catalog/demos/3d-scenes/
