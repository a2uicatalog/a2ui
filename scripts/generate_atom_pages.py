#!/usr/bin/env python3
"""
Generate individual atom reference pages from atoms/schema.yaml.
Outputs to public/atoms/{type}/index.html — served at a2uicatalog.ai/atoms/{type}

Run:
  python3 scripts/generate_atom_pages.py
"""
import base64
import html
import json
import os
import re
import shutil
import sys
import zlib
from pathlib import Path

try:
    import yaml
except ImportError:
    # A plain, raised ImportError (not sys.exit) so a caller that imports
    # this module as a LIBRARY (e.g. tests/test_mcp_apps_bundle.py, which
    # reuses this file's example blocks) gets an ordinary, catchable
    # exception rather than an uncatchable SystemExit -- confirmed live,
    # 2026-08-20: the old sys.exit(1) here crashed pytest's own collection
    # machinery with an INTERNALERROR instead of a normal, readable
    # collection failure, because SystemExit is a BaseException, not an
    # Exception. Still fails loudly with the same friendly stderr message
    # when run standalone (`python3 scripts/generate_atom_pages.py`) --
    # an uncaught exception exits non-zero either way.
    print("pip install pyyaml", file=sys.stderr)
    raise

ROOT       = Path(__file__).parent.parent
SCHEMA     = ROOT / "atoms" / "schema.yaml"
OUTPUT_DIR = ROOT / "public" / "atoms"
DOMAIN     = "a2uicatalog.ai"
BASE_URL_SITE = "https://a2uicatalog.ai"
PDFJS_PATH = ROOT / "apps-script-surface" / "gas-wired-renderer" / "vendor" / "pdfjs" / "pdf.min.mjs"
GAS_RENDERER = "https://script.google.com/macros/s/AKfycbwwGCeqX1jn0nnH5F-jc1dpXj1wlfJayMrF7V648oY6AgHJY-85b6-OQyWxOx5bFBMv/exec"

# Surfaces present in schema + ARD manifest but hidden from the human-facing
# filter UI — visible to agents querying the catalog, not shown as filter pills.
HIDDEN_SURFACES = {"gas-fakes"}

# Surfaces worth an individual chip on every index card. Most atoms share the
# same 5-7 surfaces, so per-card chips for all of them are wallpaper — the
# index shows chips only for notable surfaces (new/highlighted) and degraded
# ones, and collapses the rest to a count. The filter row above the grid is
# the authoritative "which atoms work on X" view.
NOTABLE_SURFACES = {"mcp-apps"}

sys.path.insert(0, str(ROOT / "renderers"))
try:
    import web_article as _web_renderer
    _RENDERER_TYPES = set(_web_renderer._RENDERERS.keys())
except Exception as e:
    # Same reasoning as the yaml import above: raise, don't sys.exit, so
    # this stays importable-as-a-library even when the renderer import
    # fails for some reason.
    print(f"ERROR: failed to import web_article renderer: {e}", file=sys.stderr)
    raise

# Renderer dimension (x-renderers): the site fragments live in scripts/renderer_site.py; the data is the committed
# public/catalogue/renderer-matrix-v1.json (gen_renderer_matrix.py). Absent matrix = no Renderers blocks, no pages.
import importlib.util as _ilu
_rs_spec = _ilu.spec_from_file_location("renderer_site", Path(__file__).parent / "renderer_site.py")
renderer_site = _ilu.module_from_spec(_rs_spec)
_rs_spec.loader.exec_module(renderer_site)
RENDERER_MATRIX = renderer_site.load_matrix()

# Representative example blocks for atoms supported by the web-article renderer.
# These are richer than example_payload() can generate automatically.
_EXAMPLE_BLOCKS = {
    # Curated 2026-11-08 (alignment review): the schema-derived example for each of these carried a value its own renderer cannot show
    # -- alert_banner variant "primary" (not info|success|warning|critical), before_after_stack items as objects (schema: strings),
    # fill_in_blank "{{name}}" where the renderer reads {blank} markers, heatmap data: 1 (schema: a matrix).
    "alert_banner": {"type": "alert_banner", "text": "A concise description of the content.", "variant": "info"},
    "before_after_stack": {"type": "before_after_stack", "items": ["Hosting", "Framework", "Deploy pipeline", "Database"], "result": "Improved"},
    "heatmap": {"type": "heatmap", "data": [[3, 5, 2, 8], [6, 4, 9, 1], [2, 7, 5, 6]], "labels_x": ["Category A", "Category B", "Category C", "Category D"], "labels_y": ["Low", "Medium", "High"], "color_scale": ["#3b82f6", "#10b981", "#f59e0b", "#ef4444"], "unit": "%"},
    "benchmark_comparison": {"type": "benchmark_comparison", "items": [{"label": "Model A", "value": 82, "unit": "%"}, {"label": "Model B", "value": 74, "unit": "%"}]},
    "shortcut_legend": {"type": "shortcut_legend", "items": [{"keys": ["Ctrl", "K"], "action": "Open command palette"}, {"keys": ["Ctrl", "S"], "action": "Save"}]},
    "jump_nav": {"type": "jump_nav", "links": [{"label": "Overview", "target": "overview"}, {"label": "Details", "target": "details"}, {"label": "Pricing", "target": "pricing"}]},
    "fill_in_blank": {"type": "fill_in_blank", "template": "The A2UI renderer turns {blank} into {blank}.", "answers": [["JSON", "a payload"], "HTML"]},
    "toulmin_argument": {"type": "toulmin_argument", "title": "Why: extend the trial", "source_excerpt": "In the pilot, teams that switched to a four-day week shipped 12 of 14 planned releases. Two teams missed deadlines during the first month while handovers settled. Results may not hold for teams that carry on-call duty.", "claim": "Extend the four-day week to every product team", "qualifier": "probably", "grounds": [{"quote": "teams that switched to a four-day week shipped 12 of 14 planned releases", "text": "Delivery held up in the pilot", "source": "Pilot memo, results"}, {"quote": "Two teams missed deadlines during the first month", "text": "The cost came early and passed"}], "warrant": "a pilot that kept delivery steady for most teams predicts the same for the rest", "backing": "One pilot, 14 planned releases, no comparison group", "rebuttals": [{"text": "the team carries on-call duty, where the memo says results may not hold", "applies": False}]},
    # Infographic atoms (2026-10-10, preview): schema-faithful examples, the same content as a2ui-private/diagrams/examples-all.json
    "quadrant": {"type": "quadrant", "title": "Backlog prioritisation", "x_axis": {"low": "Low effort", "high": "High effort"}, "y_axis": {"low": "Low value", "high": "High value"}, "items": [{"item": "Single sign-on", "quadrant": "top_left", "note": "quick win"}, {"item": "Global search", "quadrant": "top_right", "note": "strategic bet"}, {"item": "Footer redesign", "quadrant": "bottom_left", "note": "low priority"}, {"item": "Theme engine", "quadrant": "bottom_right", "note": "time sink"}]},
    # motion_selection (I73, 2026-10-21): a cursor lands on a line of text, then the selection frame, handles, tint and toolbar draw round it
    "motion_selection": {"type": "motion_timeline", "title": "A cursor lands on a line of text and a selection frame with handles and a toolbar draws round it", "duration": 2.4, "loop": False, "autoplay": True, "controls": False, "poster": 2.2, "theme": "light", "ease": "standard", "blocks": [{"type": "motion_layer", "id": "scene", "blocks": [{"type": "motion_selection", "id": "sel", "size": 44, "color": "#2563eb", "toolbar": ["B", "I", "U", "Aa", "…"], "blocks": [{"type": "motion_text", "text": "Made with care.", "size": 44, "color": "#1d1d1f", "align": "start"}], "place": {"x": 22, "y": 40, "w": 56}}, {"type": "demo_cursor", "id": "cur", "label": "You", "place": {"x": 53, "y": 51, "origin": "tl"}}]}], "tracks": [{"target": "sel", "keys": [{"t": 0, "p": 0}, {"t": 0.5, "p": 0}, {"t": 1.3, "p": 1, "ease": "expo-out"}]}, {"target": "cur", "keys": [{"t": 0, "x": 40, "y": 78}, {"t": 0.5, "x": 53, "y": 51, "ease": "expo-out"}]}]},
    # motion_lightning (I68, 2026-10-21): three forked bolts strike down over a card from the top edge, with a glow and one pale flash
    "motion_lightning": {"type": "motion_timeline", "title": "Forked lightning bolts strike down over a card, with a glow and a brief pale flash", "duration": 2.4, "loop": False, "autoplay": True, "controls": False, "poster": 2.2, "theme": "dark", "ease": "standard", "blocks": [{"type": "motion_layer", "id": "scene", "blocks": [{"type": "motion_lightning", "id": "zap", "bolts": 3, "branches": 3, "origin": "top", "flash": True, "seed": 11, "blocks": [{"type": "motion_pill", "text": "Charging"}], "place": {"x": 15, "y": 10, "w": 70, "h": 80}}]}], "tracks": [{"target": "zap", "keys": [{"t": 0, "p": 0}, {"t": 0.3, "p": 0}, {"t": 1.5, "p": 1, "ease": "linear"}]}]},
    # motion_shatter (I69, 2026-10-21): a card cracks from the middle and breaks into shards that fall away
    "motion_shatter": {"type": "motion_timeline", "title": "A card cracks from the middle and breaks into shards that fall away", "duration": 2.8, "loop": False, "autoplay": True, "controls": False, "poster": 0.2, "theme": "dark", "ease": "standard", "blocks": [{"type": "motion_layer", "id": "scene", "blocks": [{"type": "motion_pill", "text": "Revealed behind the glass", "place": {"x": 20, "y": 42, "w": 60, "h": 16}}, {"type": "motion_shatter", "id": "glass", "origin": "center", "shards": 14, "fall": "down", "seed": 5, "blocks": [{"type": "motion_pill", "text": "Quarterly plan"}], "place": {"x": 15, "y": 10, "w": 70, "h": 80}}]}], "tracks": [{"target": "glass", "keys": [{"t": 0, "p": 0}, {"t": 0.6, "p": 0}, {"t": 2.2, "p": 1, "ease": "linear"}]}]},
    # motion_crt_off (B-34, 2026-10-24): a television picture squashes to a bright line, then a dot, on curved glass
    "motion_crt_off": {"type": "motion_timeline", "title": "A television picture collapses to a bright line, then to a glowing dot, on curved glass", "duration": 2.6, "loop": False, "autoplay": True, "controls": False, "poster": 0.0, "theme": "dark", "ease": "standard", "blocks": [{"type": "motion_layer", "id": "scene", "blocks": [{"type": "motion_crt_off", "id": "tv", "curve": 0.5, "glow": 1, "place": {"x": 10, "y": 10, "w": 80, "h": 80}}]}], "tracks": [{"target": "tv", "keys": [{"t": 0, "p": 0}, {"t": 0.5, "p": 0}, {"t": 2.4, "p": 1, "ease": "linear"}]}]},
    # motion_bricks (release 2026-10-29): the hand-built 10-brick robot template (shape "robot") dropping together; flight order/pace via the motion object
    "motion_bricks": {"type": "motion_timeline", "title": "A small robot drops together brick by brick", "duration": 6.0, "loop": False, "autoplay": True, "controls": True, "poster": 6.0, "theme": "light", "ease": "standard", "blocks": [{"type": "motion_layer", "id": "scene", "blocks": [{"type": "motion_bricks", "id": "rb", "angle": -24, "label": "A small robot built from toy bricks", "motion": {"order": "index", "from": "above", "distance": 6, "flight": 1, "window": 9, "jitter": 0, "support": 0, "spin": 0, "tilt": 0}, "bricks": [[1, 0, 0, 2, 3, 1, "#1b2a34"], [4, 0, 0, 2, 3, 1, "#1b2a34"], [1, 1, 0, 5, 3, 3, "#0055bf"], [0, 2, 1, 1, 1, 2, "#969696"], [6, 2, 1, 1, 1, 2, "#969696"], [3, 2, 3, 1, 1, 1, "#1b2a34"], [2, 4, 0, 3, 3, 2, "#f4f4f4"], [4, 5, 3, 1, 1, 1, "#1b2a34"], [2, 5, 3, 1, 1, 1, "#1b2a34"], [3, 6, 1, 1, 1, 1, "#c91a09"]], "place": {"x": 4, "y": 4, "w": 92, "h": 92}}]}], "tracks": [{"target": "rb", "keys": [{"t": 0, "p": 0}, {"t": 6, "p": 1, "ease": "linear"}]}]},
    "block_robot": {'type': 'motion_timeline', 'title': 'The robot block drops together brick by brick', 'duration': 6.0, 'loop': False, 'autoplay': True, 'controls': True, 'poster': 6.0, 'theme': 'light', 'ease': 'standard', 'blocks': [{'type': 'motion_layer', 'id': 'scene', 'blocks': [{'type': 'block_robot', 'id': 'rb', 'angle': -24, 'motion': {'order': 'index', 'from': 'above', 'distance': 6, 'flight': 1, 'window': 9, 'jitter': 0, 'support': 0, 'spin': 0, 'tilt': 0}, 'place': {'x': 4, 'y': 4, 'w': 92, 'h': 92}}]}], 'tracks': [{'target': 'rb', 'keys': [{'t': 0, 'p': 0}, {'t': 6, 'p': 1, 'ease': 'linear'}]}]},
    "block_rocket": {'type': 'motion_timeline', 'title': 'The rocket block drops together brick by brick', 'duration': 6.0, 'loop': False, 'autoplay': True, 'controls': True, 'poster': 6.0, 'theme': 'light', 'ease': 'standard', 'blocks': [{'type': 'motion_layer', 'id': 'scene', 'blocks': [{'type': 'block_rocket', 'id': 'rk', 'angle': -20, 'motion': {'order': 'index', 'from': 'above', 'distance': 6, 'flight': 1, 'window': 8, 'jitter': 0, 'support': 0, 'spin': 0, 'tilt': 0}, 'place': {'x': 4, 'y': 4, 'w': 92, 'h': 92}}]}], 'tracks': [{'target': 'rk', 'keys': [{'t': 0, 'p': 0}, {'t': 6, 'p': 1, 'ease': 'linear'}]}]},
    # brick_build_3d (release 2026-10-29): a 20-part real-LDraw-parts model (validated: no collisions, anchored, balanced) in the product-shot look
    "brick_build_3d": {"type": "brick_build_3d", "look": "studio", "orbit": True, "height": 360, "checks": True, "partsModel": [["3001", 0, -24, -20, 0, 14], ["3001", 0, -24, 20, 0, 14], ["3001", -20, -48, 0, 1, 14], ["3001", 20, -48, 0, 1, 14], ["3001", 80, -24, 20, 0, 0], ["3001", 80, -48, 20, 0, 0], ["3020", 40, -56, 20, 0, 383], ["3001", -20, -24, 80, 1, 0], ["3001", -20, -48, 80, 1, 0], ["3020", -20, -56, 40, 1, 383], ["3001", -80, -24, -20, 0, 0], ["3001", -80, -48, -20, 0, 0], ["3020", -40, -56, -20, 0, 383], ["3001", 20, -24, -80, 1, 0], ["3001", 20, -48, -80, 1, 0], ["3020", 20, -56, -40, 1, 383], ["3941", 100, -72, 20, 0, 322], ["3941", -20, -72, 100, 0, 25], ["3941", -100, -72, -20, 0, 1], ["3941", 20, -72, -100, 0, 4]]},
    # motion_map3d (I72, 2026-10-24; v2 I145, 2026-10-25): an agent's MCP tool call goes out and its reply comes back in its own lane, chips travel, a ms clock counts
    "motion_map3d": {"type": "motion_timeline", "title": "An agent calls an MCP tool and the reply comes back, on a tilted 3D city map", "duration": 8.0, "loop": False, "autoplay": True, "controls": True, "poster": 8.0, "theme": "light", "ease": "standard", "blocks": [{"type": "motion_layer", "id": "scene", "blocks": [{"type": "motion_map3d", "id": "map", "seed": 11, "tilt": 55, "version": 2, "clock": {"unit": "ms", "from": 0, "to": 1840}, "stations": [{"id": "user", "x": 12, "y": 72, "label": "You", "state": "done"}, {"id": "client", "x": 30, "y": 52, "label": "Claude client", "state": "done"}, {"id": "mcp", "x": 52, "y": 40, "label": "MCP server", "state": "done"}, {"id": "tool", "x": 72, "y": 28, "label": "make_film tool", "state": "done"}, {"id": "render", "x": 88, "y": 48, "label": "Renderer", "state": "done"}], "legs": [{"route": ["user", "client", "mcp", "tool", "render"]}, {"route": ["client", "mcp", "tool", "render"], "back": True, "color": "#db2777"}], "messages": [{"leg": 0, "text": "tools/call make_film"}, {"leg": 1, "text": "ui://film/42"}], "place": {"x": 4, "y": 4, "w": 92, "h": 92}}]}], "tracks": [{"target": "map", "keys": [{"t": 0, "p": 0}, {"t": 8, "p": 1, "ease": "linear"}]}]},
    # motion_morph (2026-10-21): the dot -> circle -> lens -> panel opening seen in the owner's reference films, composed with a motion_text title that rides on the lens (the morph itself carries no text)
    "motion_morph": {"type": "motion_timeline", "title": "A dot swells into a circle, becomes a lens carrying a title, then opens out to a panel", "duration": 3.2, "loop": False, "autoplay": True, "controls": False, "poster": 2.0, "theme": "dark", "ease": "standard", "blocks": [{"type": "motion_layer", "id": "scene", "blocks": [{"type": "motion_morph", "id": "shape", "shapes": ["dot", "circle", "lens", "panel"], "aspect": 1.78, "round": True, "fill": "#f4f4f2", "place": {"x": 7, "y": 10, "w": 86}}, {"type": "motion_text", "id": "title", "text": "Natural interactions", "size": 44, "color": "#1d1d1f", "align": "middle", "place": {"x": 25, "y": 49.5, "w": 50}}]}], "tracks": [{"target": "shape", "keys": [{"t": 0, "p": 0}, {"t": 0.15, "p": 0}, {"t": 0.5, "p": 0.333, "ease": "expo-out"}, {"t": 0.9, "p": 0.667, "ease": "expo-out"}, {"t": 2.6, "p": 0.667}, {"t": 3.0, "p": 1, "ease": "quart-in-out"}]}, {"target": "title", "keys": [{"t": 0, "opacity": 0}, {"t": 1.0, "opacity": 0}, {"t": 1.4, "opacity": 1}, {"t": 2.5, "opacity": 1}, {"t": 2.8, "opacity": 0}]}]},
    "bullet_graph": {"type": "bullet_graph", "title": "Reliability against target", "rows": [{"label": "API availability (%)", "actual": 99.8, "target": 99.9, "ranges": [95, 98, 100]}, {"label": "Cache hit rate (%)", "actual": 88.5, "target": 85, "ranges": [70, 80, 100]}]},
    "swimlane": {"type": "swimlane", "title": "Vulnerability lifecycle", "phases": ["Triage", "Remediation", "Verification"], "roles": ["Security team", "Engineering lead", "QA"], "tasks": [{"role": "Security team", "phase": "Triage", "task": "Validate severity and reproduce"}, {"role": "Engineering lead", "phase": "Remediation", "task": "Patch in a feature branch"}, {"role": "QA", "phase": "Verification", "task": "Run regression and fuzz suites"}]},
    "gantt": {"type": "gantt", "title": "Infrastructure migration (weeks)", "intervals": ["W1", "W2", "W3", "W4", "W5", "W6"], "tasks": [{"task": "Schema freeze and export", "start_slot": 0, "duration_slots": 2, "category": "Data"}, {"task": "Network tunnel setup", "start_slot": 1, "duration_slots": 2, "category": "Infra"}, {"task": "Data rehydration", "start_slot": 2, "duration_slots": 3, "category": "Data"}, {"task": "Validation and teardown", "start_slot": 4, "duration_slots": 2, "category": "QA"}]},
    "change_chart": {"type": "change_chart", "title": "Latency by service (ms)", "mode": "dumbbell", "series": ["Before", "After"], "rows": [{"label": "Auth service", "from": 240, "to": 65}, {"label": "Billing engine", "from": 510, "to": 180}, {"label": "Search gateway", "from": 120, "to": 95}]},
    "cycle_diagram": {"type": "cycle_diagram", "title": "Delivery loop", "stages": [{"name": "Plan", "description": "Groom the backlog"}, {"name": "Build", "description": "Compile and package"}, {"name": "Test", "description": "Integration and end-to-end"}, {"name": "Deploy", "description": "Canary then full rollout"}]},
    "journey_map": {"type": "journey_map", "title": "Developer API integration", "stages": [{"stage": "1. Discovery", "user_goal": "Find authentication docs", "friction_point": "Outdated curl examples", "sentiment": "neutral"}, {"stage": "2. Key generation", "user_goal": "Create a sandbox token", "friction_point": "Self-serve portal works cleanly", "sentiment": "positive"}, {"stage": "3. First webhook", "user_goal": "Receive a test event locally", "friction_point": "Obscure TLS certificate error", "sentiment": "negative"}]},
    "maturity_ladder": {"type": "maturity_ladder", "title": "Data governance maturity", "levels": [{"level": 1, "name": "Ad hoc", "criteria": "Spreadsheets and unmanaged silos"}, {"level": 2, "name": "Standardised", "criteria": "Central schemas, daily batches"}, {"level": 3, "name": "Managed", "criteria": "Automated quality checks and a catalogue", "is_current": True}, {"level": 4, "name": "Optimised", "criteria": "Streaming and predictive governance"}]},
    # sankey_flow (2026-10-20): real columns, so the atom page shows a three-column flow; the generic schema-derived example had links with no source or target
    "sankey_flow": {"type": "sankey_flow", "title": "Where the budget goes", "nodes": [{"id": "rev", "label": "Revenue"}, {"id": "grant", "label": "Grants"}, {"id": "ops", "label": "Operations"}, {"id": "rnd", "label": "R&D"}, {"id": "ship", "label": "Shipped"}, {"id": "cash", "label": "Cash"}], "links": [{"source": "rev", "target": "ops", "value": 60}, {"source": "rev", "target": "rnd", "value": 25}, {"source": "grant", "target": "rnd", "value": 30}, {"source": "ops", "target": "ship", "value": 40}, {"source": "ops", "target": "cash", "value": 20}, {"source": "rnd", "target": "ship", "value": 45}, {"source": "rnd", "target": "cash", "value": 10}]},
    "histogram2d": {"type": "histogram2d", "title": "Height against weight", "x_label": "Height (cm)", "y_label": "Weight (kg)", "nbinsx": 8, "nbinsy": 8, "x": [158, 162, 165, 167, 168, 170, 171, 172, 172, 174, 175, 175, 176, 178, 179, 180, 181, 183, 185, 188, 160, 166, 169, 173, 177, 182], "y": [52, 55, 58, 60, 63, 62, 66, 65, 68, 70, 69, 72, 74, 73, 78, 77, 80, 82, 86, 90, 54, 59, 64, 67, 71, 79]},
    "image_plot": {"type": "image_plot", "title": "An 8 by 4 pixel strip", "x_label": "x (mm)", "y_label": "y (mm)", "x_range": [0, 8], "y_range": [0, 4], "z": [["#0F6C4F", "#0F6C4F", "#19294E", "#19294E", "#810998", "#810998", "#9A6120", "#9A6120"], ["#0F6C4F", [15, 108, 79], "#19294E", "#FFFFFF", "#810998", "#FFFFFF", "#9A6120", "#9A6120"], ["#F8FAFC", "#F8FAFC", "#64748B", "#64748B", "#F8FAFC", "#F8FAFC", "#0F172A", "#0F172A"], ["#F8FAFC", "#64748B", "#64748B", "#0F172A", "#0F172A", "#64748B", "#64748B", "#F8FAFC"]], "alt": "Four colour bands over a grey gradient"},
    "treemap": {"type": "treemap", "title": "Monthly cloud spend (USD)", "items": [{"category": "Compute", "name": "Worker nodes", "value": 4200}, {"category": "Compute", "name": "Cron runners", "value": 1800}, {"category": "Database", "name": "Aurora Postgres", "value": 3100}, {"category": "Database", "name": "Redis cache", "value": 1200}, {"category": "Network", "name": "NAT gateway", "value": 950}]},
    # stacked_area (2026-10-21, D22): the default layout is the area chart, so the atom page shows layers with a total, not the schema-derived Category A..D
    "stacked_area": {"type": "stacked_area", "title": "Monthly active users by plan (thousands)", "labels": ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], "series": [{"label": "Free", "data": [42, 48, 55, 61, 70, 78]}, {"label": "Pro", "data": [18, 22, 27, 33, 38, 46]}, {"label": "Team", "data": [6, 9, 12, 18, 24, 31]}]},
    "sunburst": {"type": "sunburst", "title": "Where the budget goes (k EUR)", "unit": "k EUR", "items": [{"path": ["Operations", "Cloud"], "name": "Compute", "value": 420}, {"path": ["Operations", "Cloud"], "name": "Storage", "value": 180}, {"path": ["Operations", "Cloud"], "name": "Network", "value": 95}, {"path": ["Operations", "Offices"], "name": "Rent", "value": 300}, {"path": ["Operations", "Offices"], "name": "Utilities", "value": 60}, {"path": ["Operations"], "name": "Insurance", "value": 70}, {"path": ["People", "Engineering"], "name": "Salaries", "value": 900}, {"path": ["People", "Engineering"], "name": "Training", "value": 40}, {"path": ["People", "Sales"], "name": "Salaries", "value": 520}, {"path": ["People", "Sales"], "name": "Commission", "value": 130}, {"path": ["People"], "name": "Recruiting", "value": 85}, {"path": ["Marketing", "Paid"], "name": "Search", "value": 160}, {"path": ["Marketing", "Paid"], "name": "Social", "value": 110}, {"path": ["Marketing", "Events"], "name": "Conference", "value": 75}, {"path": ["Marketing"], "name": "Content", "value": 55}, {"name": "Legal", "value": 90}]},
    "circle_pack": {"type": "circle_pack", "title": "Team skills by area (people)", "unit": "people", "items": [{"path": ["Engineering", "Backend"], "name": "Python", "value": 9}, {"path": ["Engineering", "Backend"], "name": "Go", "value": 5}, {"path": ["Engineering", "Backend"], "name": "SQL", "value": 8}, {"path": ["Engineering", "Frontend"], "name": "TypeScript", "value": 7}, {"path": ["Engineering", "Frontend"], "name": "CSS", "value": 4}, {"path": ["Engineering", "Platform"], "name": "Kubernetes", "value": 4}, {"path": ["Engineering", "Platform"], "name": "Terraform", "value": 3}, {"path": ["Data"], "name": "Statistics", "value": 5}, {"path": ["Data"], "name": "dbt", "value": 3}, {"path": ["Data"], "name": "Machine learning", "value": 4}, {"path": ["Design"], "name": "Research", "value": 3}, {"path": ["Design"], "name": "Prototyping", "value": 4}, {"path": ["Design"], "name": "Accessibility", "value": 2}, {"name": "Technical writing", "value": 2}]},
    "arc_diagram": {"type": "arc_diagram", "title": "Who co-authors with whom (papers together)", "unit": "papers", "nodes": [{"id": "ada", "label": "Ada Okafor", "group": "Systems"}, {"id": "ben", "label": "Ben Haas", "group": "Systems"}, {"id": "chi", "label": "Chidi Eze", "group": "Systems"}, {"id": "dia", "label": "Diana Rossi", "group": "Vision"}, {"id": "eli", "label": "Elif Demir", "group": "Vision"}, {"id": "fay", "label": "Fay Chen", "group": "Vision"}, {"id": "gus", "label": "Gus Lindqvist", "group": "Theory"}, {"id": "hal", "label": "Hal Brandt", "group": "Theory"}, {"id": "ivy", "label": "Ivy Moreau", "group": "Theory"}, {"id": "jon", "label": "Jon Park"}], "links": [{"source": "ada", "target": "ben", "value": 6}, {"source": "ada", "target": "chi", "value": 3}, {"source": "ben", "target": "chi", "value": 4}, {"source": "ada", "target": "dia", "value": 1}, {"source": "dia", "target": "eli", "value": 5}, {"source": "dia", "target": "fay", "value": 2}, {"source": "eli", "target": "fay", "value": 3}, {"source": "fay", "target": "gus", "value": 1}, {"source": "gus", "target": "hal", "value": 7}, {"source": "gus", "target": "ivy", "value": 2}, {"source": "hal", "target": "ivy", "value": 3}, {"source": "ben", "target": "gus", "value": 1}, {"source": "chi", "target": "jon", "value": 1}, {"source": "jon", "target": "ada", "value": 2}, {"source": "eli", "target": "ivy", "value": 1}]},
    "contour_plot": {"type": "contour_plot", "title": "Surface temperature across a field (°C)", "grid": {"width": 16, "height": 10, "values": [12.5, 13.5, 14.6, 15.4, 15.7, 15.4, 14.6, 13.5, 12.5, 11.8, 11.4, 11.2, 11.1, 11.1, 11.0, 11.0, 12.9, 14.3, 15.8, 17.0, 17.5, 17.0, 15.8, 14.3, 12.9, 12.0, 11.4, 11.1, 11.0, 10.9, 10.9, 10.8, 13.2, 14.9, 16.8, 18.3, 18.9, 18.3, 16.8, 14.9, 13.3, 12.1, 11.5, 11.2, 11.1, 11.0, 10.8, 10.7, 13.1, 15.0, 17.0, 18.6, 19.3, 18.6, 17.0, 15.1, 13.4, 12.3, 11.7, 11.6, 11.6, 11.4, 11.1, 10.7, 12.7, 14.4, 16.3, 17.8, 18.4, 17.8, 16.4, 14.6, 13.2, 12.4, 12.3, 12.5, 12.5, 12.2, 11.6, 11.0, 11.9, 13.3, 14.8, 16.0, 16.5, 16.1, 14.9, 13.6, 12.7, 12.5, 13.0, 13.6, 13.8, 13.4, 12.5, 11.4, 11.0, 12.0, 13.1, 13.9, 14.2, 13.9, 13.2, 12.4, 12.1, 12.5, 13.5, 14.6, 15.0, 14.4, 13.1, 11.7, 10.2, 10.8, 11.4, 11.9, 12.1, 12.0, 11.6, 11.3, 11.4, 12.2, 13.5, 14.8, 15.3, 14.7, 13.3, 11.7, 9.5, 9.8, 10.1, 10.4, 10.5, 10.4, 10.3, 10.2, 10.6, 11.5, 12.8, 14.0, 14.4, 13.9, 12.6, 11.2, 9.0, 9.1, 9.3, 9.4, 9.4, 9.4, 9.4, 9.4, 9.8, 10.5, 11.5, 12.4, 12.8, 12.4, 11.4, 10.4]}, "unit": "°C", "value_label": "Temperature", "x_label": "Metres east (columns of 10 m)", "y_label": "Metres south (rows of 10 m)"},
    "ternary_plot": {"type": "ternary_plot", "title": "Soil samples by texture", "a_label": "Sand", "b_label": "Silt", "c_label": "Clay", "points": [{"label": "Field 1", "a": 62, "b": 25, "c": 13}, {"label": "Field 2", "a": 35, "b": 40, "c": 25}, {"label": "Field 3", "a": 18, "b": 52, "c": 30}, {"label": "Field 4", "a": 12, "b": 20, "c": 68}, {"label": "Field 5", "a": 45, "b": 15, "c": 40}]},
    "quiver": {"type": "quiver", "title": "Wind over a grid", "x_label": "East", "y_label": "North", "unit": "m/s", "arrows": [{"x": x, "y": y, "u": u, "v": v} for x, y, u, v in [(0, 0, 2, 1), (1, 0, 3, 1), (2, 0, 3, 0), (0, 1, 1, 2), (1, 1, 2, 2), (2, 1, 3, 1), (0, 2, 0, 3), (1, 2, 1, 2), (2, 2, 2, 2)]]},
    "voronoi": {"type": "voronoi", "title": "Which depot is nearest? 12 delivery depots by operator", "sites": [{"label": "Harbour", "x": 2.1, "y": 3.4, "group": "Northline", "value": 18}, {"label": "Old Town", "x": 4.6, "y": 5.2, "group": "Northline", "value": 12.5}, {"label": "Station", "x": 6.8, "y": 4.1, "group": "Parcelo", "value": 9}, {"label": "Market", "x": 5.2, "y": 7.9, "group": "Parcelo", "value": 14}, {"label": "Airport", "x": 10.4, "y": 8.8, "group": "Swiftly", "value": 22.25}, {"label": "University", "x": 8.1, "y": 9.6, "group": "Swiftly", "value": 11}, {"label": "Docks East", "x": 11.5, "y": 2.6, "group": "Parcelo", "value": 20}, {"label": "Ring Road", "x": 8.9, "y": 6.3, "group": "Northline", "value": 8}, {"label": "Park", "x": 1.4, "y": 8.2, "group": "Swiftly", "value": 16}, {"label": "Retail Park", "x": 12.3, "y": 6.0, "group": "Northline", "value": 13}, {"label": "Hospital", "x": 3.5, "y": 10.9, "group": "Parcelo", "value": 10}, {"label": "Canal", "x": 7.1, "y": 1.7, "group": "Swiftly", "value": 15}], "x_label": "East (km)", "y_label": "North (km)", "unit": "min"},
    "candlestick_chart": {"type": "candlestick_chart", "title": "Daily price, January 2024", "unit": "USD", "y_label": "Price", "dates": ["2024-01-01", "2024-01-02", "2024-01-03", "2024-01-04", "2024-01-05", "2024-01-06", "2024-01-07", "2024-01-08", "2024-01-09", "2024-01-10", "2024-01-11", "2024-01-12", "2024-01-13", "2024-01-14", "2024-01-15", "2024-01-16", "2024-01-17", "2024-01-18", "2024-01-19", "2024-01-20"], "open": [100.0, 100.39, 99.72, 101.69, 103.6, 102.57, 101.94, 103.56, 101.65, 101.38, 101.72, 99.75, 98.37, 98.57, 100.43, 101.66, 101.37, 102.64, 103.98, 104.51], "high": [100.84, 101.43, 101.84, 105.06, 104.1, 103.73, 104.74, 103.57, 102.73, 102.06, 102.57, 101.11, 99.24, 101.27, 102.35, 102.25, 102.85, 105.08, 104.67, 105.88], "low": [99.1, 99.22, 98.23, 100.22, 102.2, 101.43, 100.58, 101.62, 100.73, 100.5, 99.74, 98.14, 97.54, 97.12, 99.22, 100.73, 100.14, 101.39, 103.03, 103.27], "close": [100.39, 99.72, 101.69, 103.6, 102.57, 101.94, 103.56, 101.65, 101.38, 101.72, 99.75, 98.37, 98.57, 100.43, 101.66, 101.37, 102.64, 103.98, 104.51, 103.73], "volume": [3693, 7227, 1924, 9731, 3997, 7966, 8106, 1088, 7496, 3048, 6072, 9145, 5016, 6019, 5150, 4545, 2233, 7610, 1942, 9214]},
    "parallel_coords": {"type": "parallel_coords", "title": "Six models compared on four measures", "color_by": "Accuracy", "row_labels": ["Model A", "Model B", "Model C", "Model D", "Model E", "Model F"], "dimensions": [{"label": "Accuracy", "values": [0.82, 0.88, 0.91, 0.79, 0.93, 0.86]}, {"label": "Latency (ms)", "values": [120, 210, 380, 90, 450, 160], "reverse": True}, {"label": "Cost per 1k", "values": [0.4, 0.9, 2.1, 0.2, 3.0, 0.7], "reverse": True}, {"label": "Size (GB)", "values": [2, 7, 13, 1.5, 34, 4]}]},
    "chord_diagram": {"type": "chord_diagram", "title": "Migration between regions (thousand people a year)", "unit": "k people", "groups": ["Europe", "Asia", "North America", "Africa", "South America"], "matrix": [[0, 120, 80, 40, 15], [95, 0, 70, 55, 10], [60, 45, 0, 25, 30], [90, 30, 12, 0, 5], [20, 18, 22, 6, 0]]},
    "venn_diagram": {"type": "venn_diagram", "title": "Core competencies", "set_a_name": "Product management", "set_b_name": "Technical leadership", "set_a_exclusive": ["Market research", "Roadmap priorities"], "set_b_exclusive": ["System design", "Code review"], "intersection": ["Sprint planning", "Feature scoping"]},
    "callout_anatomy": {"type": "callout_anatomy", "title": "Ingress controller anatomy", "central_label": "API ingress proxy", "callouts": [{"id": 1, "title": "TLS terminator", "description": "Handles certificates and mutual TLS", "pin_position": "top_left"}, {"id": 2, "title": "Rate limiter", "description": "Token bucket per client IP", "pin_position": "bottom_left"}, {"id": 3, "title": "Router", "description": "Path-based routing to internal services", "pin_position": "top_right"}, {"id": 4, "title": "Telemetry filter", "description": "Emits spans and access logs", "pin_position": "bottom_right"}]},
    "org_chart": {"type": "org_chart", "title": "Engineering leadership", "nodes": [{"id": "1", "label": "VP Engineering", "parent_id": ""}, {"id": "2", "label": "Staff architect", "parent_id": "1"}, {"id": "3", "label": "Director, core", "parent_id": "1"}, {"id": "4", "label": "Director, apps", "parent_id": "1"}, {"id": "5", "label": "Data lead", "parent_id": "3"}, {"id": "6", "label": "Frontend lead", "parent_id": "4"}]},
    "histogram": {"type": "histogram", "title": "API response times", "x_label": "Response time", "unit": "ms", "values": [112, 98, 134, 121, 145, 87, 102, 118, 156, 131, 109, 94, 127, 139, 115, 123, 171, 105, 99, 142, 128, 117, 163, 108, 135, 119, 92, 148, 124, 111, 137, 126, 184, 103, 116, 129, 152, 121, 133, 106, 141, 114, 122, 197, 125, 130, 110, 120, 136, 144]},
    "box_plot": {"type": "box_plot", "title": "API response times by region", "x_label": "Response time", "unit": "ms", "groups": [{"label": "Europe", "values": [112, 98, 134, 121, 145, 87, 102, 118, 156, 131, 109, 94, 127, 139, 115, 123, 171, 105, 99, 142]}, {"label": "Americas", "values": [128, 117, 163, 108, 135, 119, 152, 148, 124, 111, 137, 126, 184, 103, 116, 129, 152, 121, 133, 141]}, {"label": "Asia Pacific", "values": [141, 114, 122, 197, 125, 130, 110, 120, 136, 144, 168, 159, 149, 138, 161, 155, 172, 146, 151, 290]}]},
    "polar_chart": {"type": "polar_chart", "title": "Support load by hour of day", "unit": "tickets", "series": [{"label": "Weekdays", "theta": [0, 45, 90, 135, 180, 225, 270, 315], "r": [8, 14, 22, 18, 10, 6, 5, 7], "fill": "toself"}, {"label": "Weekends", "theta": [0, 45, 90, 135, 180, 225, 270, 315], "r": [5, 6, 9, 12, 11, 8, 4, 3]}]},
    "waterfall": {"type": "waterfall", "title": "Revenue bridge, 2025 to 2026", "x_label": "Revenue", "unit": "kEUR", "steps": [{"label": "Revenue 2025", "kind": "total", "value": 1240}, {"label": "New customers", "value": 310}, {"label": "Expansion", "value": 145}, {"label": "Churn", "value": -220}, {"label": "Price changes", "value": 60}, {"label": "Discounts", "value": -85}, {"label": "Revenue 2026", "kind": "total"}]},
    # choropleth_map (2026-10-21, preview): world countries, a dozen values, so the atom page shows classes, a legend and hatched no-data regions
    "choropleth_map": {"type": "choropleth_map", "title": "Broadband subscriptions per 100 people", "region_set": "world-countries", "unit": "per 100", "legend_title": "Subscriptions per 100 people", "steps": 5, "values": [{"id": "CHE", "value": 51}, {"id": "FRA", "value": 49}, {"id": "KOR", "value": 45}, {"id": "USA", "value": 36}, {"id": "JPN", "value": 35}, {"id": "BRA", "value": 17}, {"id": "CHN", "value": 36}, {"id": "ZAF", "value": 3}, {"id": "IND", "value": 2}, {"id": "NGA", "value": 0.1}, {"id": "AUS", "value": 31}, {"id": "CAN", "value": 40}]},
    # geo_map (2026-10-21, preview): ports with a size per value, grouped markers and two great-circle routes, on the world outlines
    "geo_map": {"type": "geo_map", "title": "Shipping hubs and routes", "region_set": "world-countries", "unit": "k t", "legend_title": "Marker size: tonnes shipped per year", "points": [{"lat": 51.9, "lon": 4.5, "label": "Rotterdam", "value": 14.5, "group": "Europe"}, {"lat": 53.5, "lon": 10, "label": "Hamburg", "value": 8.7, "group": "Europe"}, {"lat": 31.2, "lon": 121.5, "label": "Shanghai", "value": 47, "group": "Asia"}, {"lat": 1.3, "lon": 103.8, "label": "Singapore", "value": 37, "group": "Asia"}, {"lat": 33.7, "lon": -118.3, "label": "Los Angeles", "value": 10.1, "group": "Americas"}, {"lat": 40.7, "lon": -74, "label": "New York", "value": 7.8, "group": "Americas"}], "lines": [{"label": "Rotterdam to New York", "path": [{"lat": 51.9, "lon": 4.5}, {"lat": 40.7, "lon": -74}]}, {"label": "Shanghai to Los Angeles", "path": [{"lat": 31.2, "lon": 121.5}, {"lat": 33.7, "lon": -118.3}]}]},
    "scatter3d_static": {"type": "scatter3d_static", "title": "Samples by speed, load and heat", "x_label": "Speed", "y_label": "Load", "z_label": "Heat", "camera": {"azimuth": 40, "elevation": 28}, "points": [{"x": 1, "y": 2, "z": 3, "series": "Batch A", "label": "A1"}, {"x": 2, "y": 3, "z": 4, "series": "Batch A", "label": "A2"}, {"x": 3, "y": 3.5, "z": 5, "series": "Batch A", "label": "A3"}, {"x": 7, "y": 1, "z": 8, "series": "Batch B", "label": "B1"}, {"x": 8, "y": 2, "z": 9, "series": "Batch B", "label": "B2"}, {"x": 6, "y": 6, "z": 2, "series": "Batch C", "label": "C1"}, {"x": 5, "y": 7, "z": 3, "series": "Batch C", "label": "C2"}, {"x": 9, "y": 8, "z": 6, "series": "Batch C", "label": "C3"}]},
    "surface_static": {"type": "surface_static", "title": "Cost landscape", "x_label": "Price", "y_label": "Volume", "z_label": "Profit", "camera": {"azimuth": 35, "elevation": 32}, "x": [1, 2, 3, 4, 5, 6, 7], "y": [10, 20, 30, 40, 50, 60], "z": [[2, 3, 4, 5, 4, 3, 2], [3, 5, 7, 8, 7, 5, 3], [4, 7, 10, 12, 10, 7, 4], [4, 7, 10, 12, 10, 7, 4], [3, 5, 7, 8, 7, 5, 3], [2, 3, 4, 5, 4, 3, 2]]},
    "scatter_matrix": {"type": "scatter_matrix", "title": "Flower measures", "dimensions": [{"label": "Sepal length", "values": [5.1, 4.9, 4.7, 4.6, 5.0, 5.4, 4.6, 5.0, 4.4, 4.9, 7.0, 6.4, 6.9, 5.5, 6.5, 6.3]}, {"label": "Sepal width", "values": [3.5, 3.0, 3.2, 3.1, 3.6, 3.9, 3.4, 3.4, 2.9, 3.1, 3.2, 3.2, 3.1, 2.3, 2.8, 3.3]}, {"label": "Petal length", "values": [1.4, 1.4, 1.3, 1.5, 1.4, 1.7, 1.4, 1.5, 1.4, 1.5, 4.7, 4.5, 4.9, 4.0, 4.6, 6.0]}]},
    "parallel_categories": {"type": "parallel_categories", "title": "Orders: plan, channel and outcome", "dimensions": [{"label": "Plan", "values": ["Free", "Pro", "Free", "Team", "Pro", "Free", "Pro", "Team", "Free", "Pro"]}, {"label": "Channel", "values": ["Web", "Web", "Mobile", "Sales", "Mobile", "Web", "Web", "Sales", "Mobile", "Sales"]}, {"label": "Outcome", "values": ["Churned", "Kept", "Churned", "Kept", "Kept", "Kept", "Churned", "Kept", "Churned", "Kept"]}]},
    # The Python renderer used to draw a hardcoded "Command 1 / Command 2" for this atom whatever the payload said; it now
    # reads the payload, so the page needs real commands (the documented `text` and `shortcut`, plus `group`).
    "command_palette": {"type": "command_palette",
                        "commands": [{"text": "New post", "shortcut": "⌘N", "group": "Create"},
                                     {"text": "New video", "group": "Create"},
                                     {"text": "Templates", "group": "Navigate"},
                                     {"text": "My projects", "shortcut": "⌘P", "group": "Navigate"}]},
    # `items` is a structured array the generic generator can't infer from its
    # prose field description; without this the GAS renderer's items.some() throws.
    "status_dashboard": {"type": "status_dashboard", "title": "System Status",
                         "items": [{"name": "API", "status": "operational"},
                                   {"name": "Database", "status": "degraded",
                                    "description": "Elevated query latency"}]},
    # scene kit atoms (2026-09-20): the auto-generator would put placeholder words in `preset` / `asset`, which the renderer
    # (correctly) refuses; use real ids so the atom pages and the every-atom render sweep show the atoms working.
    "scene_stage": {"type": "scene_stage", "preset": "wind-farm", "theme": {"time": "dusk"}},
    "clipart": {"type": "clipart", "asset": "wind-turbine", "scale": 1.5, "label": "A wind turbine"},
    # The generic auto-example generator (example_payload/_infer_string) only
    # produces plain display text — fine for prose fields, but math_block's
    # `mathml` field is inserted as raw markup, not escaped text. A plain
    # string placeholder (e.g. "Mathml") isn't valid MathML content and
    # renders as literally NOTHING in real browsers (MathML's content model
    # requires token elements like <mi>/<mn>/<mo>, unlike HTML text nodes) —
    # caught live on /atoms/math_block/, 2026-07-14. Same class of gap would
    # hit any future atom with a markup-typed field, not just this one.
    "math_block": {"type": "math_block",
        "mathml": "<mi>x</mi><mo>=</mo><mfrac><mrow><mo>-</mo><mi>b</mi><mo>&#177;</mo>"
                  "<msqrt><mrow><msup><mi>b</mi><mn>2</mn></msup><mo>-</mo><mn>4</mn>"
                  "<mi>a</mi><mi>c</mi></mrow></msqrt></mrow><mrow><mn>2</mn><mi>a</mi></mrow></mfrac>",
        "caption": "Solutions of ax² + bx + c = 0", "number": "(1)"},
    # All of schema_qr's fields are (optional), so example_payload()'s
    # auto-generation skips every one of them and produces an empty
    # {"type": "schema_qr"} preview — the QR renders nothing without a url.
    "schema_qr": {"type": "schema_qr", "url": "https://a2uicatalog.ai",
        "label": "Scan to open on any device", "size": 200},
    # example_payload()'s auto-generation supplies BOTH `elements: []` and
    # `svg: []` (freeform_canvas requires EXACTLY one, and neither is a
    # valid non-empty value) plus a `justification` under the 20-char
    # minimum -- the auto-example never reaches real rendering, only the
    # rejection fallback. A real, valid example exercises the actual
    # allowlist/render path in the mcp-apps sweep test, not just the
    # fallback card.
    "freeform_canvas": {"type": "freeform_canvas",
        "summary": "Two-node ring topology diagram with directional data flow.",
        "justification": "No catalog atom represents a directed two-node ring topology.",
        "viewbox": "0 0 400 200",
        "elements": [
            {"tag": "circle", "cx": 100, "cy": 100, "r": 40, "fill": "#0284c7"},
            {"tag": "circle", "cx": 300, "cy": 100, "r": 40, "fill": "#0284c7"},
            {"tag": "path", "d": "M 140 100 L 260 100", "stroke": "#94a3b8", "stroke_width": 2},
            {"tag": "text", "x": 100, "y": 105, "fill": "#ffffff", "text_anchor": "middle",
             "text": "A"},
            {"tag": "text", "x": 300, "y": 105, "fill": "#ffffff", "text_anchor": "middle",
             "text": "B"},
        ]},
    # Same class of gap as math_block above: `images` is a REQUIRED array of
    # {id, url, alt?, caption?, badge?, active?} objects, but
    # example_payload()'s auto-generation has no way to synthesize an array
    # of object literals — it produced a bare integer (`"images": 1`)
    # instead, which the renderer can't iterate, throwing internally and
    # emitting "Error rendering" — caught live via the daily gap-finding
    # agent's own test sweep, 2026-08-21. Real image URLs already used
    # elsewhere on this site (see primitive_plate/scroll_gallery above),
    # not placeholders.
    "photo_grid": {"type": "photo_grid", "cols": 3, "images": [
        {"id": "card", "url": "https://a2uicatalog.ai/gallery/ge-primitives/card.png",
         "alt": "Card primitive", "caption": "Card", "badge": "3"},
        {"id": "button", "url": "https://a2uicatalog.ai/gallery/ge-primitives/button.png",
         "alt": "Button primitive", "caption": "Button", "active": True},
        {"id": "og-card", "url": "https://a2uicatalog.ai/brand/og-card.png",
         "alt": "Open Graph brand card", "caption": "Brand card"}]},
    # ── ChildList/ComponentId atoms (schema.yaml `children:`) — the generic
    # auto-generator can't synthesize meaningful nested child blocks, so
    # every one of these needs a curated example or the templates browser
    # (/templates) shows an empty or junk container. Real leaf atoms as
    # children throughout (body/stat_card), not placeholder text.
    #
    # Grounded in the ACTUAL renderer implementations, not schema.yaml's
    # field docs, which have drifted for several of these (found live
    # 2026-07-18 building this): modal reads `blocks`, not the documented
    # `children`. color_section's real implementation doesn't render
    # children at all — flat `background`/`text_color`/`content` only,
    # despite schema.yaml documenting `accent`/`style`/`blocks` and
    # declaring a `children:` shape. columns reads `columns` (each item
    # either a raw block list or {blocks:[...]}), not the documented
    # `items`. quiz_set's `correct` must equal an option's own text/value,
    # not the documented 0-based index, and it ignores `pass_score`/
    # `explanation`/`on_pass`/`on_fail` entirely. chat_thread has NO
    # renderer at all — greenfield, not implemented — so it's deliberately
    # left out here; live_preview() degrades that one card to "no live
    # preview" rather than a broken one.
    "modal": {"type": "modal", "title": "Deploy confirmation",
        "trigger_label": "Open modal", "confirm_label": "Deploy", "cancel_label": "Cancel",
        "description": "This will redeploy `a2uicatalog-full` to production.",
        "blocks": [{"type": "stat_card", "value": "3", "label": "Files changed", "trend": "up"}]},
    "color_section": {"type": "color_section", "background": "#EFDACE", "text_color": "#3a2a12",
        "content": "`stage` tracks maturity; `visibility` tracks access. Conflating them means a promoted atom could accidentally go public."},
    "split_pane": {"type": "split_pane",
        "left": {"bg": "#EFDACE", "blocks": [{"type": "body", "text": "**Before** — six hoops, one story, no distinction between abandoned and load-bearing."}]},
        "right": {"bg": "#DBE4D2", "blocks": [{"type": "body", "text": "**After** — five hoops in the working path, one detour clearly marked separate."}]}},
    "two_tone_card": {"type": "two_tone_card", "title": "Multi-Step Flow", "subtitle": "ComponentId/ChildList atom",
        "accent": "#47643F", "header_theme": "dark",
        "blocks": [{"type": "body", "text": "Each step is independently addressable by ComponentId — an agent can flip one step's status without resending the whole surface."}]},
    "columns": {"type": "columns", "gap": "24px",
        "items": [
            {"blocks": [{"type": "body", "text": "**Public** — every stable atom, no auth required."}]},
            {"blocks": [{"type": "body", "text": "**Full** — stable and preview atoms, gated behind Cloudflare Access."}]}]},
    "blur_fade_in": {"type": "blur_fade_in", "title": "Fades in on load", "delay": "0.1s", "direction": "up",
        "body": "No JavaScript — pure CSS `@keyframes` combining `filter:blur()` and `opacity`."},
    "quiz_set": {"type": "quiz_set", "title": "BYO-MCP quick check", "accent": "#8C5B16",
        "questions": [
            {"question": "What does a structured JSON 404 (vs. an HTML 404) tell you?",
             "options": ["Nothing, both mean the same thing", "The method is routed and failing on your input, not your access", "Your account lacks entitlement"],
             "correct": "The method is routed and failing on your input, not your access"}]},
    "reveal": {"type": "reveal", "animation": "stagger", "stagger_delay": 120,
        "blocks": [
            {"type": "stat_card", "value": "4", "label": "Infrastructure hoops"},
            {"type": "stat_card", "value": "1", "label": "Abandoned detour"},
            {"type": "stat_card", "value": "2", "label": "Now documented"}]},
    "spotlight_card": {"type": "spotlight_card", "accent": "#D5A64E",
        "blocks": [{"type": "heading", "text": "The error message was the documentation"}, {"type": "body", "text": "`/authorize` was built to print back a rejected redirect URI on purpose — the failure itself became the spec."}]},
    "animated_border": {"type": "animated_border", "from": "#8C5B16", "via": "#D5A64E", "to": "#47643F", "speed": 4,
        "blocks": [{"type": "body", "text": "A rotating conic-gradient border — pure CSS, no JS, three colour stops."}]},
    "content_tabs": {"type": "content_tabs", "accent": "#6366f1", "tabs": [
        {"label": "4 Players", "blocks": [
            {"type": "body", "text": "One court, three rounds — every player partners with every other exactly once."},
            {"type": "match_schedule", "rounds": [
                {"label": "Round 1", "matches": [{"court": "Court 1", "team_a": ["P1", "P4"], "team_b": ["P2", "P3"]}]}]}]},
        {"label": "8 Players", "blocks": [
            {"type": "body", "text": "Two courts, seven rounds — a full partner rotation."}]}]},
    "primitive_plate": {"type": "primitive_plate", "id": "example-plate", "title": "Card", "kind": "container",
        "caption": "A styled shell around exactly one child.", "width": 420,
        "states": [{"label": "Default", "image": "https://a2uicatalog.ai/gallery/ge-primitives/card.png",
            "pins": [
                {"x": 50, "y": 30, "field": "Card -> children: [1]", "note": "Rounded fill is client styling, not payload-declared."},
                {"x": 14, "y": 90, "field": "", "note": "Thumbs/copy/more is host chrome.", "chrome": True}]}]},
    "scroll_gallery": {"type": "scroll_gallery", "sections": [
        {"label": "Containers", "blocks": [
            {"type": "primitive_plate", "title": "Card", "kind": "container", "width": 380,
             "states": [{"image": "https://a2uicatalog.ai/gallery/ge-primitives/card.png",
                 "pins": [{"x": 50, "y": 30, "field": "children: [1]", "note": "Exactly one child."}]}]}]},
        {"label": "Actions", "blocks": [
            {"type": "primitive_plate", "title": "Button", "kind": "action", "width": 380,
             "states": [{"image": "https://a2uicatalog.ai/gallery/ge-primitives/button.png",
                 "pins": [{"x": 14, "y": 65, "field": "userAction", "note": "Real round-trip dispatch."}]}]}]}]},
    "standings_table": {"type": "standings_table", "primary_label": "PTS",
        "columns": ["Won", "Lost", "+/-"],
        "rows": [
            {"name": "Jesus", "played": 11, "primary": 27, "values": [181, 120, 61], "highlight": "leader"},
            {"name": "Colt", "played": 11, "primary": 27, "values": [174, 136, 38]},
            {"name": "Sean", "played": 11, "primary": 22, "values": [167, 110, 57]}]},
    "match_schedule": {"type": "match_schedule", "layout": "cards", "rounds": [
        {"label": "Round 1", "matches": [
            {"court": "Court 1", "team_a": ["Player 1", "Player 8"], "team_b": ["Player 2", "Player 7"], "score_a": 21, "score_b": 17},
            {"court": "Court 2", "team_a": ["Player 3", "Player 6"], "team_b": ["Player 4", "Player 5"]}]}]},
    "body":        {"type": "body", "text": "This is a body paragraph. It supports **bold**, *italic*, and `inline code` via lightweight markdown."},
    "heading":     {"type": "heading", "text": "Section Heading"},
    "subheading":  {"type": "subheading", "text": "Subheading text"},
    "quote":       {"type": "quote", "text": "The vocabulary IS the discovery layer.", "attribution": "A2UI"},
    "divider":     {"type": "divider"},
    "code":        {"type": "code", "language": "json", "content": '{\n  "type": "stat_card",\n  "value": "1B+",\n  "label": "daily executions"\n}'},
    "pipeline":    {"type": "pipeline", "steps": ["schema.yaml", "generate.py", "public/", "Cloudflare Edge"]},
    "bullet_list": {"type": "bullet_list", "items": [
        {"text": "First item in the list"},
        {"label": "Labelled item", "text": "with supporting description"},
        {"text": "Third item"},
    ]},
    "callout":     {"type": "callout", "callout_type": "info", "body": "This is an informational callout. Use `warning`, `tip`, or `note` for other styles."},
    # article_journey/journey_step example data lives in a2ui-private
    # (visibility:private atoms — see PRIVATE_EXAMPLE_BLOCKS below); a
    # public-only checkout never generates their pages, so no fallback here.
    "steps":       {"type": "steps", "steps": [
        {"title": "Step one", "body": "The first thing to do."},
        {"title": "Step two", "body": "Then this."},
        {"title": "Step three", "body": "Finally, this."},
    ]},
    "table":       {"type": "table", "caption": "Example fields", "headers": ["Field", "Type", "Required"], "rows": [
        ["value", "string", "yes"],
        ["label", "string", "yes"],
        ["trend", "string", "no"],
    ]},
    "key_value":   {"type": "key_value", "pairs": [
        {"key": "API_KEY", "value": "your-api-key-here"},
        {"key": "BASE_URL", "value": "https://a2uicatalog.ai"},
        {"key": "SURFACE",  "value": "web"},
    ]},
    "timeline":    {"type": "timeline", "events": [
        {"date": "2024", "title": "A2UI v1", "body": "First atoms defined."},
        {"date": "2025", "title": "Full catalogue", "body": "Full schema published."},
        {"date": "2026", "title": "ARD catalog", "body": "Live on a2uicatalog.ai."},
    ]},
    "before_after": {"type": "before_after", "language": "js",
        "before_label": "Before", "after_label": "After",
        "before": "const html = buildPage(data);",
        "after":  'const html = render([{"type":"body","text":"Hello"}]);'},
    "annotated_code": {"type": "annotated_code", "language": "json",
        "code": '{\n  "type": "stat_card",  // [1]\n  "value": "1B+",      // [2]\n  "label": "daily executions"\n}',
        "callouts": [
            {"line": 1, "note": "The atom type — matches schema.yaml"},
            {"line": 2, "note": "The primary display value"},
        ]},
    # Added 2026-07-10 — the mcp-apps all-atoms sweep exposed that
    # example_payload() emits junk (true/1) for these atoms' array fields;
    # shapes below are read from the renderer source (ground truth).
    "breadcrumb": {"type": "breadcrumb", "items": [
        {"label": "Catalog", "slug": "catalog"},
        {"label": "Atoms", "slug": "atoms"},
        {"label": "Breadcrumb"}]},
    "chip_group": {"type": "chip_group", "chips": [
        {"label": "Web", "active": True},
        {"label": "Meet"},
        {"label": "Chat", "url": "#"}]},
    "checklist_interactive": {"type": "checklist_interactive", "items": [
        {"label": "Read the brief"},
        {"label": "Run the tests"},
        {"label": "Ship it"}]},
    "data_grid": {"type": "data_grid", "title": "Deployments",
        "columns": [{"header": "Name", "key": "name"},
                    {"header": "Status", "key": "status"}],
        "rows": [{"name": "web", "status": "live"},
                 {"name": "meet", "status": "beta"}]},
    "call_mood_board": {"type": "call_mood_board", "title": "Room mood",
        "moods": [
            {"mood": "Focused", "icon": "🎯", "intensity": 80, "color": "#a5b4fc"},
            {"mood": "Energised", "icon": "⚡", "intensity": 65, "color": "#67e8f9"}]},
    "module_map": {"type": "module_map", "title": "Course map", "columns": 2,
        "modules": [
            {"title": "Basics", "description": "Start here", "duration": "10 min", "icon": "📘"},
            {"title": "Advanced", "description": "Go deeper", "duration": "25 min", "icon": "🚀"}]},
    "punch_card": {"type": "punch_card", "title": "Commit activity",
        "data": [{"day": 1, "hour": 9, "count": 5},
                 {"day": 2, "hour": 14, "count": 9},
                 {"day": 4, "hour": 11, "count": 3}]},
    "testimonial_card": {"type": "testimonial_card",
        "quote": "The catalog cut our build time in half.",
        "author_name": "Ada L.", "author_title": "Platform Lead", "rating": 5},
    "annotation_highlight": {"type": "annotation_highlight",
        "text": "The renderer walks the block list and dispatches by type.",
        "notes": [{"term": "renderer", "explanation": "turns JSON into HTML"},
                  {"term": "type", "explanation": "the dispatch key"}]},
    "atom_anatomy": {"type": "atom_anatomy", "label": "stat_card",
        "schema": {"type": "stat_card", "value": "1,234", "label": "Daily users"}},
    "brevet_automatismes": {"type": "brevet_automatismes", "duration": 90,
        "questions": [{"question": "7 × 8 ?"}, {"question": "Racine de 81 ?"}]},
    "carousel": {"type": "carousel", "slides": [
        {"url": "https://picsum.photos/seed/a2ui1/800/400", "label": "Slide one"},
        {"url": "https://picsum.photos/seed/a2ui2/800/400", "label": "Slide two"}]},
    "catalogue_provenance": {"type": "catalogue_provenance", "label": "Sources",
        "sources": [{"catalogue": "a2ui-atoms-v1", "color": "#00f2ff"},
                    {"catalogue": "gdm-v0.2", "color": "#6366f1"}]},
    "chat_sequence": {"type": "chat_sequence", "messages": [
        {"role": "user", "name": "Ana", "text": "Ship it?"},
        {"role": "agent", "name": "Bot", "text": "Tests are green.", "align": "right"}]},
    "hub": {"type": "hub", "subjects": [
        {"label": "Maths", "color": "#6366f1", "slides": [
            {"blocks": [{"type": "heading", "text": "Fractions"}]}]},
        {"label": "Physics", "color": "#00f2ff", "slides": [
            {"blocks": [{"type": "body", "text": "Forces and motion."}]}]}]},
    # Same data shape as hub — layout-only preview variant (left rail instead
    # of top-tabs+pills) — so the same two-subject example exercises both.
    "hub_rail": {"type": "hub_rail", "subjects": [
        {"label": "Maths", "color": "#6366f1", "slides": [
            {"blocks": [{"type": "heading", "text": "Fractions"}]}]},
        {"label": "Physics", "color": "#00f2ff", "slides": [
            {"blocks": [{"type": "body", "text": "Forces and motion."}]}]}]},
    "playbook": {"type": "playbook", "slides": [
        {"id": "intro", "accent": "#00f2ff",
         "blocks": [{"type": "heading", "text": "Kickoff"}]},
        {"id": "close",
         "blocks": [{"type": "body", "text": "Wrap-up."}]}]},
    "sparkline": {"type": "sparkline", "data": [3, 5, 2, 8, 6, 9], "color": "#00f2ff"},
    # Full-screen by default in the playground: the command deck is designed
    # as a full-viewport surface — a 520px letterbox is the exception, not
    # the rule (Curtis, 2026-07-10).
    "airspace_command_deck": {"type": "airspace_command_deck", "height": "fullscreen",
        "chyron_title": "LFBO TMA", "chyron_subtitle": "Toulouse Blagnac Approach Control"},
    # ── article_playbook lenses (spec/article-playbook-v0.1.md) — nested
    # object shorthand in these fields' schema.yaml descriptions ("point",
    # "url? (string, optional)") collides with example_payload()'s naive
    # substring checks ("int" in ft, "optional" in ft applied to the WHOLE
    # description string, not just the field's own top-level type) and
    # produces wrong/empty auto-examples (points -> 1, items dropped
    # entirely). Curated here instead of reworded around the heuristic —
    # these are also the examples shown on each lens's public /atoms/ page.
    "lens_quotes": {"type": "lens_quotes", "items": [
        {"quote": "The results held even after controlling for prior experience.",
         "context": "from the methodology section"}]},
    "lens_structure": {"type": "lens_structure", "items": [
        {"heading": "Method", "quote": "We recruited 214 participants over six weeks."}]},
    "lens_themes": {"type": "lens_themes",
        "source_excerpt": "The results held even after controlling for prior experience. Adoption was slower in smaller teams.",
        "items": [
            {"label": "Robustness", "evidence": "The results held even after controlling for prior experience.", "weight": 0.8},
            {"label": "Team size effects", "evidence": "Adoption was slower in smaller teams.", "weight": 0.4}]},
    "lens_eli5": {"type": "lens_eli5",
        "source_excerpt": "The results held even after controlling for prior experience.",
        "text": "The effect seems real, not just because some people already knew what they were doing.",
        "evidence": ["The results held even after controlling for prior experience."]},
    "lens_synthesis": {"type": "lens_synthesis",
        "source_excerpt": "Adoption was slower in smaller teams.",
        "points": [{"point": "Smaller teams adopted it more slowly.", "evidence": "Adoption was slower in smaller teams."}]},
    "lens_freeform": {"type": "lens_freeform",
        "source_excerpt": "The policy takes effect in the third quarter.",
        "label": "Regulatory impact", "tier": "interpreted",
        "text": "This would need to be in place before Q3.",
        "evidence": ["The policy takes effect in the third quarter."]},
    "lens_similar": {"type": "lens_similar", "verified": False, "items": [
        {"title": "A related piece on the same topic", "why": "covers similar ground", "retrieved": False}]},
    "lens_context": {"type": "lens_context", "items": [
        {"label": "Prior work", "note": "An earlier study reached a similar conclusion.", "retrieved": False}]},
}

# visibility:private atoms (article_journey, journey_step) keep their example
# data in a2ui-private, spliced in only for catalog-rebuild-full; absent on a
# public-only checkout, where those types aren't in schema.yaml anyway.
_PRIVATE_EXAMPLE_BLOCKS = Path.home() / "a2ui-private" / "private-atoms" / "private-example-blocks.json"
if _PRIVATE_EXAMPLE_BLOCKS.exists():
    _EXAMPLE_BLOCKS.update(json.loads(_PRIVATE_EXAMPLE_BLOCKS.read_text(encoding="utf-8")))


# The example payloads are what the site previews and what agents copy. Many carried mid-tone brand colours that fail WCAG AA as text or as a
# fill under white text (an accessibility scan, 2026-10-13/14). Map each such colour VALUE to a darker equivalent that passes (>= 4.5:1 on white and
# for white on it), so the shown examples are accessible by default. Only exact colour strings are touched; renderers and the schema are unchanged.
_AA_EXAMPLE_COLOURS = {
    "#6366f1": "#4f46e5", "#10b981": "#047857", "#22c55e": "#15803d", "#16a34a": "#15803d",     "#ef4444": "#dc2626", "#34a853": "#1e7e34", "#4285f4": "#1a73e8", "#1da1f2": "#0b6fae", "#1877f2": "#1560c8", "#0ea5e9": "#0369a1",
    "#3b82f6": "#2563eb", "#34d399": "#047857", "#38bdf8": "#0369a1", "#facc15": "#854d0e", "#ea4335": "#c5221f", "#fbbc04": "#8a6100",
    "#ff3b30": "#c4261d", "#00f2ff": "#007c85", "#22d3ee": "#0e7490", "#8b5cf6": "#6d28d9", "#818cf8": "#4f46e5", "#60a5fa": "#1d4ed8",
    "#f87171": "#b91c1c", "#059669": "#047857", "#94a3b8": "#64748b", "#9ca3af": "#6b7280", "#999999": "#6b7280",
}


def _aa_example(v):
    if isinstance(v, str):
        return _AA_EXAMPLE_COLOURS.get(v.lower(), v) if v.startswith("#") and len(v) == 7 else v
    if isinstance(v, list):
        return [_aa_example(x) for x in v]
    if isinstance(v, dict):
        return {k: _aa_example(x) for k, x in v.items()}
    return v


# Curated examples for the 136 atoms whose generated example rendered empty, kept a placeholder `1`, or echoed the field name
# (scripts/curated_examples.py, written and checked by the examples review of 2026-11-01). They win over example_payload().
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from curated_examples import CURATED_EXAMPLE_BLOCKS  # noqa: E402
_EXAMPLE_BLOCKS.update(CURATED_EXAMPLE_BLOCKS)

_EXAMPLE_BLOCKS = {k: _aa_example(v) for k, v in _EXAMPLE_BLOCKS.items()}

# ── v0.3 design system (approved 2026-07-10) ────────────────────────────────
# Tokens = a2ui-private/tests/design_handoff_nav_theme/tokens.css v0.2 verbatim.
# Light lives on plain :root so a page that never sets data-theme still gets a
# full token set; lifted dark only via [data-theme="dark"] (light is the
# default, dark is a toggle — per the approved handoff, not OS-derived).
# Legacy var names (--card/--muted/--cyan/--green) alias into the new tokens so
# every pre-v0.3 rule and the MCP hero inherit the theme without edits.
import sys as _sys_brand, os as _os_brand
_sys_brand.path.insert(0, _os_brand.path.dirname(_os_brand.path.abspath(__file__)))
from _brand_generated import BRAND_TOKEN_CSS, BRAND_LOGO_HTML, BRAND_HASH  # noqa: E402  GENERATED from atoms/brand-tokens.yaml

# ---------------------------------------------------------------------------------------------------------------------------------------------
# SITE MOTION (2026-11-25). One block, three motions; swap tokens in MOTION_TOKENS_CSS if the motion language changes.
#   1. logo cursor   -- static CSS cursor image (the atom; tighter orbits on links/buttons), fine pointers only, switchable (html.cur-off).
#   2. view transitions -- cross-document, header persists, content cross-fades, off under reduced motion.
#   3. logo loader   -- LOADER_CSS, inlined ONLY on pages that show a loading state (not in SITE_BASE_CSS). LOADER_HTML is its markup.
# Rules (MOTION.md): opacity/transform only, never animate layout, never delay content, reduced motion gets a still equivalent.
# ---------------------------------------------------------------------------------------------------------------------------------------------
def _cursor_svg(a, b, link):
    """The logo atom as a 32px cursor image. Link variant: orbits tightened, electron larger and lit. Colours are literal (a cursor image cannot read CSS vars)."""
    rx, ry, er, nr = (8, 3, 1.9, 3.1) if link else (10, 4.4, 1.25, 2.7)
    def o(r, c, w, op=1):
        return f"<ellipse rx='{rx}' ry='{ry}' transform='translate(12 12) rotate({r})' stroke='{c}' stroke-width='{w}'{'' if op == 1 else f' opacity=%27{op}%27'}/>"
    ex, ey = (19, 7) if link else (3.2, 16)
    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 24 24'><g fill='none'>{o(-32, a, 1.6)}{o(32, b, 1.6)}{o(90, a, 1.2, .45)}</g>"
           f"<circle cx='12' cy='12' r='{nr}' fill='{a}'/><circle cx='{ex}' cy='{ey}' r='{er}' fill='{a if link else b}'"
           + (" stroke='%23fff' stroke-width='.6'" if link else "") + "/></svg>")
    return svg.replace("<", "%3C").replace(">", "%3E").replace("#", "%23").replace("%27", "'")


def _cursor_vars(a, b):
    return f'--cur-def:url("data:image/svg+xml,{_cursor_svg(a, b, False)}") 16 16,auto;--cur-link:url("data:image/svg+xml,{_cursor_svg(a, b, True)}") 16 16,pointer;'


def _site_motion_css():
    import yaml
    d = yaml.safe_load((Path(__file__).resolve().parent.parent / "atoms" / "brand-tokens.yaml").read_text())
    lt, dk = d["light"], d["dark"]
    # light: --accent / --accent-2 ; dark: the dark overrides. The teal in the cursor uses the graphics teal (accent-2), same as the logo.
    cur_light = _cursor_vars(lt["accent"], lt["accent-2"])
    cur_dark = _cursor_vars(dk["accent"], dk["accent-2"])
    return ("""/* MOTION_TOKENS_CSS -- from /mnt/hdd2/work/motion-language/motion.css (Fable). Only the tokens this block uses. */
:root{--motion-quick:150ms;--motion-base:300ms;--motion-ease-enter:cubic-bezier(0,0,.2,1);--motion-ease-exit:cubic-bezier(.4,0,1,1)}
/* 2. Cross-document view transitions: only when the visitor has not asked for less motion. Header holds still (same object on every page); the rest cross-fades, opacity only. */
@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}
.site-header{view-transition-name:site-header}
::view-transition-group(site-header){animation:none}
::view-transition-old(site-header){display:none}
::view-transition-new(site-header){animation:none}
::view-transition-old(root){animation:motion-fade-out var(--motion-quick) var(--motion-ease-exit) both}
::view-transition-new(root){animation:motion-fade-in var(--motion-base) var(--motion-ease-enter) both}
@keyframes motion-fade-out{to{opacity:0}}
@keyframes motion-fade-in{from{opacity:0}}
@media(prefers-reduced-motion:reduce){::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation:none!important}}
/* 1. Logo cursor: fine pointers only, off when html.cur-off (the header button). Text, form fields and disabled controls keep their own cursor. A still image: nothing animates. */
.cur-btn,.cur-btn .cur-slash{display:none}
@media(pointer:fine){
:root{""" + cur_light + """}
:root[data-theme=dark]{""" + cur_dark + """}
html.cur-off:root[data-theme]{--cur-def:auto;--cur-link:pointer}
html,body{cursor:var(--cur-def)}
:root :is(a,button,summary,label,select,[role=button],input[type=checkbox],input[type=radio],input[type=range]){cursor:var(--cur-link)}
:root :disabled{cursor:not-allowed}
:root :is(p,h1,h2,h3,h4,li,td,th,dd,blockquote,pre,code,textarea,[contenteditable],input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=submit])){cursor:text}
.cur-btn{display:flex;align-items:center;justify-content:center;min-width:36px;min-height:36px;padding:0;background:var(--surface);border:1px solid var(--border);border-radius:8px;color:var(--text);cursor:pointer}
.cur-btn:hover{border-color:var(--border-strong)}
.cur-btn svg{display:block}
html.cur-off .cur-btn{color:var(--text-muted)}
html.cur-off .cur-btn .cur-slash{display:block}
}
""")


SITE_MOTION_CSS = re.sub(r"/\*.*?\*/\n?", "", _site_motion_css(), flags=re.S)  # comments live in this source, not in every page

# 3. The logo loader. Inline this in <head> of a page that has a 'Loading...' state; put LOADER_HTML where the state shows.
# Indeterminate only (the determinate --p variant of the prototype is not shipped). Pure CSS, no JS. The cover that holds it
# must be position-absolute/fixed or fixed-size so nothing shifts when it leaves; fade the cover out with --motion-base, no delay.
LOADER_CSS = """/* LOADER (2026-11-25): atom loader, electron on three orbits, nucleus breathes. Pure CSS, transform/opacity/offset-distance only. */
.ld{width:96px;height:96px;flex:none}
.ld svg{display:block;width:100%;height:100%;overflow:visible}
.ld ellipse{fill:none;stroke-width:1.5;stroke:var(--accent,#5051cf)}
.ld .o2{stroke:var(--accent-2,#009ca7)}
.ld .o3{stroke-width:1.1;opacity:.4}
.ld .nuc{fill:var(--accent,#5051cf);transform-box:fill-box;transform-origin:center;animation:ld-br 2400ms ease-in-out infinite}
.ld .e{fill:var(--accent-2,#009ca7);offset-rotate:0deg;opacity:0;animation:ld-tr 3600ms ease-in-out infinite}
.ld .e1{offset-path:path("M20.48 6.7A10 4.4 -32 0 1 3.52 17.3A10 4.4 -32 0 1 20.48 6.7")}
.ld .e2{offset-path:path("M20.48 17.3A10 4.4 32 0 1 3.52 6.7A10 4.4 32 0 1 20.48 17.3");animation-delay:-2400ms}
.ld .e3{offset-path:path("M12 22A10 4.4 90 0 1 12 2A10 4.4 90 0 1 12 22");animation-delay:-1200ms}
@keyframes ld-tr{0%{offset-distance:0%;opacity:1}30%{offset-distance:100%;opacity:1}33%,100%{offset-distance:100%;opacity:0}}
@keyframes ld-br{50%{transform:scale(1.18)}}
/* reduced motion: the still logo (orbits + nucleus), nothing moves; the site-wide reduce rule already stops the animations */
@media(prefers-reduced-motion:reduce){.ld .nuc{animation:none}.ld .e{animation:none;opacity:0}}
"""
LOADER_HTML = ('<span class="ld" role="img" aria-label="Loading"><svg viewBox="0 0 24 24" aria-hidden="true">'
               '<ellipse class="o1" cx="12" cy="12" rx="10" ry="4.4" transform="rotate(-32 12 12)"/>'
               '<ellipse class="o2" cx="12" cy="12" rx="10" ry="4.4" transform="rotate(32 12 12)"/>'
               '<ellipse class="o3" cx="12" cy="12" rx="10" ry="4.4" transform="rotate(90 12 12)"/>'
               '<circle class="nuc" cx="12" cy="12" r="2.7"/>'
               '<circle class="e e1" r="1.25"/><circle class="e e2" r="1.25"/><circle class="e e3" r="1.25"/></svg></span>')



def _stage_light_css():
    """The atom preview stage and the preview box on the surface pages are always white, so atoms drawn inside it must see the LIGHT tokens even when the site is dark.
    Without this their text (var(--text), var(--muted), the accent) flips to the dark theme's pale colours on a white stage: 1.15:1, near invisible.
    Built from atoms/brand-tokens.yaml so it cannot drift from the palette."""
    import yaml
    d = yaml.safe_load((Path(__file__).resolve().parent.parent / "atoms" / "brand-tokens.yaml").read_text())
    decls = "color-scheme:light;" + "".join(f"--{k}:{v};" for k, v in d["light"].items()) + "".join(f"--{k}:{v};" for k, v in d["aliases"].items())
    # Motion text atoms default to a light ink (--mt-ink) because their usual stage is dark; the preview surfaces here are white, so pin a dark ink.
    return (f':root[data-theme="dark"] .stage,:root[data-theme="dark"] .preview-box{{{decls}}}\n'
            f'.stage,.preview-box{{--mt-ink:#14181f}}\n')


SITE_BASE_CSS = BRAND_TOKEN_CSS + _stage_light_css() + """
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:16px;line-height:1.6}
a:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
label:has(input[type=radio]:focus-visible),label:has(input[type=checkbox]:focus-visible),input[type=radio]:focus-visible+label,input[type=checkbox]:focus-visible+label{outline:2px solid var(--accent);outline-offset:2px}
.site-header{position:sticky;top:0;z-index:100;background:var(--header-glass);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid var(--border)}
.hdr-in{max-width:1100px;margin:0 auto;display:flex;align-items:center;gap:10px;padding:11px 24px}
.wordmark{display:flex;align-items:center;gap:9px;font-size:15px;font-weight:800;letter-spacing:-.2px;color:var(--text);text-decoration:none;white-space:nowrap}
:root{--logo-size:32px}
.logo-atom{width:var(--logo-size);height:var(--logo-size);flex-shrink:0}
@media(min-width:861px){.wordmark{font-size:clamp(15px,calc(var(--logo-size) * .42 + 3px),21px)}.brand-text{line-height:1.15}}
@media(max-width:380px){:root{--logo-size:24px}}
.logo-atom .nuc{fill:var(--accent)}
.logo-atom .o1{stroke:var(--accent);fill:none;stroke-width:1.5}
.logo-atom .o2{stroke:oklch(70% 0.14 202);fill:none;stroke-width:1.5}
.logo-atom .o3{stroke:var(--accent);fill:none;stroke-width:1.1;opacity:.35}
.logo-atom .el{fill:oklch(70% 0.14 202)}
.grad{background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent}
.site-nav{display:flex;gap:4px;margin-right:auto;margin-left:12px}
.site-nav a{font-size:13px;font-weight:600;text-decoration:none;color:var(--muted);padding:5px 11px;border-radius:7px;transition:color .15s,background .15s}
.site-nav a:hover{color:var(--text);background:var(--surface-2)}
.site-nav a[aria-current="page"]{color:var(--accent-text);background:var(--accent-soft-bg)}
.theme-btn{font:inherit;font-size:14px;line-height:1;background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:6px 9px;cursor:pointer;color:var(--text)}
.theme-btn:hover{border-color:var(--border-strong)}
.gh-pill{font-size:12px;font-weight:650;color:var(--text);text-decoration:none;border:1px solid var(--border);border-radius:8px;padding:6px 12px;background:var(--surface);white-space:nowrap}
.gh-pill:hover{border-color:var(--border-strong)}
.wrap{max-width:1100px;margin:0 auto;padding:36px 24px 96px}
footer{margin-top:64px;padding-top:24px;border-top:1px solid var(--border);font-size:12px;color:var(--muted);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
footer a{color:var(--accent-2-text);text-decoration:underline;text-underline-offset:2px}
/* links inside running text must not rely on colour alone (WCAG 1.4.1): underline them */
.wrap p a:not([class]),.wrap li a:not([class]),.wrap td a:not([class]),.wrap dd a:not([class]),footer p a:not([class]){text-decoration:underline;text-underline-offset:2px}
/* Announcement pill above the hero headline. Sits in normal flow (not fixed or
   sticky) so it never covers content, and wraps rather than truncating on
   narrow screens — the arrow is the only thing dropped on mobile. */
.announce{display:inline-flex;align-items:center;gap:10px;max-width:100%;
 margin:0 auto 22px;padding:7px 8px 7px 8px;border:1px solid var(--border);
 border-radius:999px;background:var(--surface);text-decoration:none;
 font-size:13px;line-height:1.35;color:var(--text);
 transition:border-color .15s,background .15s}
.announce:hover{border-color:var(--accent);background:var(--accent-soft-bg)}
.announce-tag{flex:none;font-size:10.5px;font-weight:800;letter-spacing:.08em;
 text-transform:uppercase;color:#fff;background:var(--accent);
 border-radius:999px;padding:4px 9px}
.announce-text{text-align:left}
.announce-text code{font-size:12px;background:var(--surface-2);
 padding:1px 5px;border-radius:5px}
.announce-go{flex:none;color:var(--accent);font-weight:700;padding-right:8px}
@media(max-width:560px){.announce{font-size:12.5px;align-items:flex-start;
 border-radius:14px;padding:9px 12px}.announce-go{display:none}}

/* Design pass (1 Nov 2026, direction C). Header: the full nav row from 861 px; below it, with JS, the nav folds behind a Menu button and
   Search becomes an icon link; without JS the nav stays a wrapping row, so no destination is ever lost. Touch targets are 44 px on phones. */
.hdr-search,.menu-btn{display:none}
.hdr-search,.menu-btn,.theme-btn{align-items:center;justify-content:center;color:var(--text)}
.menu-btn{gap:6px;font:700 14px/1 inherit;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);cursor:pointer;padding:0 14px}
.theme-btn svg{display:block}
@media(max-width:860px){
 .hdr-in{flex-wrap:wrap;padding:8px 16px;row-gap:0}
 .wordmark{margin-right:auto}
 .gh-pill{display:none}
 .hdr-search{display:flex;min-width:44px;min-height:44px;border-radius:10px}
 .theme-btn{display:flex;min-width:44px;min-height:44px;border-radius:10px}
 .site-nav{order:3;width:100%;margin:6px 0 2px;gap:2px;flex-wrap:wrap}
 .site-nav a{white-space:nowrap;font-size:14px;padding:11px 12px;min-height:44px;display:flex;align-items:center}
 .js .menu-btn{display:flex;min-height:44px}
 .js .site-nav{display:none;flex-direction:column;align-items:stretch;border-top:1px solid var(--border);padding-top:6px}
 .js .site-nav.open{display:flex}
}
@media(min-width:861px){.theme-btn{display:flex;min-width:36px;min-height:36px;border-radius:8px}}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
/* "Pause all motion" / per-preview Pause (WCAG 2.2.2): stops CSS animation; film clocks are paused by the page script */
.motion-paused .stage-inner *,.preview-box.paused *{animation-play-state:paused!important}
.pause-btn{display:inline-flex;align-items:center;gap:6px;min-width:44px;min-height:44px;padding:0 14px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);color:var(--text);font:600 14px/1 inherit;cursor:pointer}
.pause-btn[hidden]{display:none}
.preview-tools{gap:8px;flex-wrap:wrap}
.focus-btn{display:inline-flex;align-items:center;gap:6px;min-width:44px;min-height:44px;padding:0 16px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);color:var(--text);font:600 14px/1 inherit;cursor:pointer}
.focus-btn[hidden]{display:none}
.focus-btn:focus-visible,.focus-close:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.focus-dialog{border:0;padding:0;background:rgba(8,10,16,.9);max-width:100vw;max-height:100vh;width:100vw;height:100vh;color:var(--text);overflow:hidden}
.focus-dialog::backdrop{background:rgba(8,10,16,.82)}
.focus-dialog:not([open]){display:none}
.focus-dialog[open]{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:12px 16px}
.focus-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;width:var(--focus-w,100%);max-width:100%;color:#f1f5f9}
.focus-title{font:600 15px/1.3 inherit;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.focus-actions{display:flex;gap:8px;flex:none}
.focus-close{min-width:44px;min-height:44px;padding:0 16px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);color:var(--text);font:600 14px/1 inherit;cursor:pointer}
.focus-stage{width:var(--focus-w,100%);max-width:100%;max-height:var(--focus-h,none);overflow:auto;border-radius:16px;background:#0b0d12}
.focus-stage:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.focus-stage .mt-root{margin:0!important;max-width:none!important;width:calc(var(--focus-w,100%) * var(--focus-zoom,1))}
.focus-zoom{min-width:44px;min-height:44px;padding:0 14px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);color:var(--text);font:600 14px/1 inherit;cursor:pointer}
.focus-zoom[aria-pressed="true"]{background:var(--accent-soft-bg);border-color:var(--accent);color:var(--accent-text)}
.focus-zoom:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
/* A portrait film (9:16) would be taller than the screen in the preview column: cap it at 78vh and centre it */
.preview-box .mt-root:has(> .mt-vp[style*="aspect-ratio:720/1280"]){max-width:calc(78vh*0.5625);margin-left:auto!important;margin-right:auto!important}   /* !important: the film root carries an inline margin:1rem 0 */
.pause-btn[aria-pressed="true"]{background:var(--accent-soft-bg);border-color:var(--accent);color:var(--accent-text)}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
/* cursor_glow ships dark-tuned (screen blend ≈ invisible over a white ground);
   in the light default, re-blend the orb — it is the only direct body child
   carrying the atom's z-index:9000. */
:root:not([data-theme="dark"]) body>div[style*="z-index:9000"]{mix-blend-mode:multiply!important;opacity:.22!important}
""" + SITE_MOTION_CSS   # one named block: see "SITE MOTION" above

# Theme init — MUST run before first paint (inline in <head>) or dark-toggle
# users get a light flash. Storage is try/catch-wrapped: localStorage THROWS in
# the MCP Apps view (opaque origin — gap G4); it degrades to session-only.
SITE_HEAD_JS = """<script>
(function(){var t='light';try{var s=localStorage.getItem('a2ui-theme');if(s==='dark'||s==='light')t=s}catch(e){}
document.documentElement.setAttribute('data-theme',t);document.documentElement.classList.add('js');try{if(localStorage.getItem('a2ui-cursor')==='off')document.documentElement.classList.add('cur-off')}catch(e){}})();
</script>"""

SITE_FOOT_JS = """<script>
function themeLabel(){var d=document.documentElement.getAttribute('data-theme')==='dark';
  document.querySelectorAll('.theme-btn').forEach(function(b){b.setAttribute('aria-label',d?'Switch to light theme':'Switch to dark theme')})}
function cursorLabel(){var off=document.documentElement.classList.contains('cur-off');
  document.querySelectorAll('.cur-btn').forEach(function(b){b.setAttribute('aria-pressed',String(!off));b.setAttribute('aria-label',off?'Logo cursor: off (press to switch on)':'Logo cursor: on (press to switch off)')})}
cursorLabel();
themeLabel();
document.addEventListener('click',function(e){
  var m=e.target.closest('.menu-btn');
  if(m){var n=document.getElementById(m.getAttribute('aria-controls')),o=m.getAttribute('aria-expanded')!=='true';
    m.setAttribute('aria-expanded',String(o));if(n)n.classList.toggle('open',o);return}
  var c=e.target.closest('.cur-btn');
  if(c){var h=document.documentElement,off=h.classList.toggle('cur-off');cursorLabel();try{localStorage.setItem('a2ui-cursor',off?'off':'on')}catch(err){}return}
  var b=e.target.closest('.theme-btn');if(!b)return;
  var r=document.documentElement,t=r.getAttribute('data-theme')==='dark'?'light':'dark';
  r.setAttribute('data-theme',t);themeLabel();
  try{localStorage.setItem('a2ui-theme',t)}catch(err){}
});
document.addEventListener('keydown',function(e){
  if(e.key!=='Escape')return;var m=document.querySelector('.menu-btn[aria-expanded="true"]');if(!m)return;
  m.setAttribute('aria-expanded','false');var n=document.getElementById(m.getAttribute('aria-controls'));if(n)n.classList.remove('open');m.focus()
});
// WebMCP (W3C Web Machine Learning CG draft; Chrome origin trial 149-156,
// shipping targeted for 157): register the catalogue's read-only tools on
// document.modelContext, falling back to the deprecated navigator.modelContext
// alias only when it is missing. The definitions are written out literally,
// not built from the DOM, so tools that read them from the page source can
// grade them. Fully inert on browsers without the API. Both tools only read
// the public catalogue spec (same-origin /spec.json), fetched once on first call.
(function(){
  var mc = (typeof document!=='undefined' && document.modelContext) ||
           (typeof navigator!=='undefined' && navigator.modelContext);
  if(!mc || typeof mc.registerTool!=='function') return;
  var SITE = 'https://a2uicatalog.ai';
  var specP = null;
  function spec(){
    if(!specP) specP = fetch('/spec.json').then(function(r){
      if(!r.ok) throw new Error('spec.json returned HTTP '+r.status);
      return r.json();
    }).catch(function(e){ specP = null; throw e; });
    return specP;
  }
  function list(v){ return Array.isArray(v) ? v : []; }
  function worksOn(a){ return list(a.surfaces && a.surfaces.works_on); }
  function findAtom(s, t){
    for(var i=0;i<s.atoms.length;i++){
      var a = s.atoms[i];
      if(a.type===t || list(a.aliases).indexOf(t)>=0) return a;
    }
    return null;
  }
  try{
    mc.registerTool({
      name: 'search_atoms',
      description: 'Search the A2UI Atomic Catalog for UI atoms that fit a plain-language need, such as "image gallery" or "status timeline". Returns the best matches first, each with its type name, a one-line summary, the surfaces it works on and its page URL.',
      inputSchema: {
        type: 'object',
        properties: {
          query: {type: 'string', minLength: 1, maxLength: 200, description: 'What the UI should show or do, in plain words.'},
          surface: {type: 'string', description: 'Only return atoms that work on this surface, such as web, email, google-chat, slides or android.'},
          limit: {type: 'integer', minimum: 1, maximum: 25, description: 'Maximum number of matches to return (default 10).'}
        },
        required: ['query'],
        additionalProperties: false
      },
      annotations: {readOnlyHint: true},
      execute: function(input){
        input = input || {};
        var words = String(input.query||'').toLowerCase().split(/[^a-z0-9]+/).filter(function(w){ return w.length>1; });
        var limit = Math.max(1, Math.min(25, parseInt(input.limit,10) || 10));
        return spec().then(function(s){
          var hits = [];
          s.atoms.forEach(function(a){
            if(input.surface && worksOn(a).indexOf(input.surface)<0) return;
            var name = a.type.replace(/_/g,' ');
            var text = [a.compact_description, a.description, a.routing_text,
                        list(a.intent_phrases).join(' '), list(a.aliases).join(' ')].join(' ').toLowerCase();
            var score = 0;
            words.forEach(function(w){ if(name.indexOf(w)>=0) score += 3; else if(text.indexOf(w)>=0) score += 1; });
            if(score) hits.push({score: score, atom: a});
          });
          hits.sort(function(x,y){ return y.score-x.score || (x.atom.type<y.atom.type ? -1 : 1); });
          return {
            query: input.query,
            matches: hits.length,
            atoms: hits.slice(0, limit).map(function(h){
              var a = h.atom;
              return {type: a.type, summary: a.compact_description || a.description,
                      surfaces: worksOn(a), url: SITE+'/atoms/'+a.type+'/'};
            })
          };
        });
      }
    });
  }catch(err){/* draft API shape may still be moving -- never break the page over it */}
  try{
    mc.registerTool({
      name: 'get_atom',
      description: 'Get one A2UI Atomic Catalog atom by its type name, as returned by search_atoms. Returns its description, the payload fields it takes, where it works or degrades, its source credit and its page URL.',
      inputSchema: {
        type: 'object',
        properties: {
          type: {type: 'string', pattern: '^[a-z0-9_]+$', maxLength: 80, description: 'Atom type name, such as gallery or status_timeline.'}
        },
        required: ['type'],
        additionalProperties: false
      },
      annotations: {readOnlyHint: true},
      execute: function(input){
        var t = String((input||{}).type || '');
        return spec().then(function(s){
          var a = findAtom(s, t);
          if(!a) return {error: 'No atom named "'+t+'". Call search_atoms to find one.'};
          return {type: a.type, description: a.description, fields: a.fields,
                  surfaces: a.surfaces, source: a.source, url: SITE+'/atoms/'+a.type+'/'};
        });
      }
    });
  }catch(err){/* draft API shape may still be moving -- never break the page over it */}
  // The two write tools are registered on /try/ only (exact path), never on other pages.
  if(['/try/','/try'].indexOf(location.pathname)>=0){
  // The two write tools call the site's own MCP server (same-origin /mcp),
  // so they can only do what an agent connected to that server can already
  // do. consequentialHint asks the agent to confirm with the person first.
  function callMcp(name, args){
    return fetch('/mcp', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream'},
      body: JSON.stringify({jsonrpc: '2.0', id: 1, method: 'tools/call', params: {name: name, arguments: args}})
    }).then(function(r){ return r.text(); }).then(function(t){
      t = t.trim();
      if(t.charAt(0) !== '{'){
        var data = t.split('\\n').filter(function(l){ return l.indexOf('data:')===0; }).pop() || '';
        t = data.slice(5);
      }
      var msg = JSON.parse(t);
      if(msg.error) throw new Error(msg.error.message || 'MCP error');
      var res = msg.result || {};
      if(res.structuredContent) return res.structuredContent;
      var text = (res.content || []).map(function(c){ return c.text || ''; }).join('');
      try{ return JSON.parse(text); }catch(e){ return {result: text}; }
    });
  }
  try{
    mc.registerTool({
      name: 'create_share_link',
      description: 'Create a short shareable link that renders an A2UI payload in the a2uicatalog.ai playground. Stores the payload on a2uicatalog.ai for one week; anyone with the link can view it. Returns the link, the expiry date and a delete token.',
      inputSchema: {
        type: 'object',
        properties: {
          payload: {
            type: 'object',
            description: 'The A2UI payload to publish: blocks built from catalogue atoms (see search_atoms and get_atom).',
            properties: {
              title: {type: 'string', maxLength: 200, description: 'Page title shown above the blocks.'},
              theme: {type: 'string', enum: ['light', 'dark', 'terminal'], description: 'Colour theme for the rendered page.'},
              blocks: {type: 'array', minItems: 1, items: {type: 'object'}, description: 'Atoms in order, each an object with a type and that atom\\'s fields.'}
            },
            required: ['blocks']
          }
        },
        required: ['payload'],
        additionalProperties: false
      },
      annotations: {readOnlyHint: false, consequentialHint: true},
      execute: function(input){
        return callMcp('publish_url', {payload: (input||{}).payload, acknowledge_storage: true, target: 'play'});
      }
    });
  }catch(err){/* draft API shape may still be moving -- never break the page over it */}
  try{
    mc.registerTool({
      name: 'delete_share_link',
      description: 'Delete a share link made by create_share_link before it expires, using the delete token that create_share_link returned. The link stops working straight away.',
      inputSchema: {
        type: 'object',
        properties: {
          id: {type: 'string', maxLength: 200, description: 'The short link, or the id at its end.'},
          delete_token: {type: 'string', maxLength: 64, description: 'The delete token create_share_link returned.'}
        },
        required: ['id', 'delete_token'],
        additionalProperties: false
      },
      annotations: {readOnlyHint: false, destructiveHint: true, consequentialHint: true},
      execute: function(input){
        input = input || {};
        return callMcp('unpublish_url', {id: input.id, delete_token: input.delete_token});
      }
    });
  }catch(err){/* draft API shape may still be moving -- never break the page over it */}
  }
})();
</script>"""


# WebMCP for the pages that carry a [toolname] form (/try/, /frugal-ai-ops/):
# kept separate from SITE_FOOT_JS so the catalogue tools on every other page
# stay fully readable from the page source.
FORM_TOOLS_JS = """<script>
// WebMCP (W3C draft, behind an origin trial or flag in Chrome): register any
// [toolname]-tagged form on this page as an in-page tool, EXCEPT forms marked
// data-webmcp="declarative": those are tools through their own toolname /
// toolparamdescription attributes and answer the agent with respondWith (see
// /try/), so registering them here too would duplicate the tool and give it no
// input schema. Feature-guarded (navigator.modelContext is only a fallback
// alias) so this is fully inert on every browser that doesn't implement the
// API yet -- no behaviour change, no error, just an early no-op. For the
// forms it does register, execute() triggers the SAME submit path a real
// click already uses (dispatches a real submit event) rather than
// re-implementing each form's handler a second time -- this can only ever do
// what the visible form already does. KNOWN LIMIT: that tool has no input
// schema and returns only {status:'submitted'} (the /frugal-ai-ops/ form).
(function(){
  var mc = (typeof document!=='undefined' && document.modelContext) ||
           (typeof navigator!=='undefined' && navigator.modelContext);
  if(!mc || typeof mc.registerTool!=='function') return;
  document.querySelectorAll('form[toolname]:not([data-webmcp="declarative"])').forEach(function(form){
    try{
      mc.registerTool({
        name: form.getAttribute('toolname'),
        description: form.getAttribute('tooldescription') || '',
        execute: function(){
          form.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
          return {status:'submitted'};
        }
      });
    }catch(err){/* draft API shape may still be moving -- never break the page over it */}
  });
})();
</script>"""


# The brand lockup line (home redesign, 2026-11-20): shown under the wordmark on the home page only. site_header(lockup=...) takes it as a
# parameter, so turning it on site-wide later is one call-site change (or setting SITE_LOCKUP_EVERYWHERE to True).
BRAND_LOCKUP = "Where user and agent experience converge"
SITE_LOCKUP_EVERYWHERE = False
_BRAND_WORDMARK_SPAN = '<span><span class="grad">A2UI</span> Catalog</span>'


# Emitted with the header only when the lockup is on, so a page without the line carries none of this CSS.
LOCKUP_CSS_RULES = """.wordmark.has-lockup{white-space:normal;min-width:0}
.brand-text{display:flex;flex-direction:column;line-height:1.2;min-width:0}
.brand-sub{font-size:12px;font-weight:500;letter-spacing:0;color:var(--text-muted);line-height:1.25}
.has-lockup .brand-name{white-space:nowrap}
@media(max-width:860px){.has-lockup .brand-sub{max-width:23ch}}
@media(max-width:440px){.hdr-in{position:relative;padding-bottom:26px}.has-lockup .brand-sub{position:absolute;left:calc(16px + var(--logo-size) + 9px);bottom:10px;max-width:none;white-space:nowrap;font-size:11.5px}.has-lockup .logo-atom{transform:translateY(13px)}}
"""


def brand_lockup_html():
    """BRAND_LOGO_HTML with the lockup line stacked under the wordmark text (the mark and the wordmark are unchanged)."""
    if not BRAND_LOGO_HTML.endswith(_BRAND_WORDMARK_SPAN):
        raise SystemExit("brand_lockup_html: BRAND_LOGO_HTML no longer ends with the wordmark span; update _BRAND_WORDMARK_SPAN")
    return (BRAND_LOGO_HTML[:-len(_BRAND_WORDMARK_SPAN)]
            + '<span class="brand-text"><span class="brand-name"><span class="grad">A2UI</span> Catalog</span>'
            + f'<span class="brand-sub">{BRAND_LOCKUP}</span></span>')


def site_header(active="", lockup=False):
    """Shared sticky glass header -- identical on every surface (the v0.3 nav fix). Design pass (1 Nov): under 860 px the nav folds behind a Menu button
    (aria-expanded/aria-controls); without JS the nav stays a wrapping row. Search is an icon link on phones. 'Atoms' is current only on /atoms/ pages.
    lockup=True stacks the brand line under the wordmark (the home page only, for now)."""
    def cur(k):
        return ' aria-current="page"' if k == active else ""
    full = os.environ.get("A2UI_CATALOG_FULL") == "1"
    lockup = lockup or SITE_LOCKUP_EVERYWHERE
    wm_cls = "wordmark has-lockup" if lockup else "wordmark"
    return f"""{'<style>' + LOCKUP_CSS_RULES + '</style>' if lockup else ''}<header class="site-header"><div class="hdr-in">
    <a class="{wm_cls}" href="/" aria-label="A2UI Catalog home">{brand_lockup_html() if lockup else BRAND_LOGO_HTML}</a>
    <nav class="site-nav" id="site-menu" aria-label="Main">
      <a href="{'/blog/drafts' if full else '/blog'}"{cur('blog')}>Blog</a>
      <a href="/what-is-a2ui/"{cur('guide')}>What is A2UI?</a>
      <a href="/atoms/"{cur('atoms')}>A2UICatalog Explorer</a>
      <a href="/what-is-a2ui/basic-catalog/explore/"{cur('demo')}>Demo Gallery</a>
      {'<a href="/templates"' + cur('templates') + '>Templates</a>' if full else ''}
      <a href="/docs"{cur('docs')}>Docs</a>
      {'<a href="/authoring"' + cur('authoring') + '>Authoring</a>' if full else ''}
    </nav>
    <a class="hdr-search" href="/atoms/#hub-q" aria-label="Search atoms"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></a>
    <button class="cur-btn" type="button" aria-pressed="true" aria-label="Logo cursor: on (press to switch off)" title="Logo cursor"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><ellipse cx="12" cy="12" rx="10" ry="4.4" transform="rotate(-32 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4.4" transform="rotate(32 12 12)"/><circle cx="12" cy="12" r="2.7" fill="currentColor" stroke="none"/><path class="cur-slash" d="M4 20L20 4"/></svg></button>
    <button class="theme-btn" type="button" aria-label="Switch to dark theme"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor"/></svg></button>
    <a class="gh-pill" href="https://github.com/a2uicatalog/a2ui">GitHub ↗</a>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-menu"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>Menu</button>
  </div></header>"""


PAGE_CSS = """
<style>""" + SITE_BASE_CSS + """
.wrap{max-width:860px}
nav.crumb{font-size:12px;color:var(--muted);margin-bottom:28px;font-family:ui-monospace,'SF Mono',Monaco,monospace}
nav.crumb a{color:var(--accent-2-text);text-decoration:underline;text-underline-offset:2px}
nav.crumb a:hover{text-decoration:underline}
.cat-line{margin:-2px 0 18px;font-size:14px;color:var(--text-muted)}
.cat-chip{display:inline-block;padding:3px 12px;border-radius:999px;background:var(--accent-soft-bg);color:var(--accent-2-text);font-weight:700;text-decoration:none;border:1px solid var(--border)}
.cat-chip:hover,.cat-chip:focus-visible{border-color:var(--accent-2-text)}
nav.atom-pager{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;margin:-12px 0 28px}
nav.atom-pager .pg-btn{display:flex;flex-direction:column;gap:2px;padding:10px 14px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);color:var(--text);text-decoration:none;min-width:0}
nav.atom-pager .pg-btn:hover,nav.atom-pager .pg-btn:focus-visible{border-color:var(--accent-2-text);background:var(--accent-soft-bg)}
nav.atom-pager .pg-next{text-align:right;justify-self:end}
nav.atom-pager .pg-prev{justify-self:start}
.pg-dir{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--text-muted)}
.pg-name{font-size:16px;font-weight:700;color:var(--accent-2-text);overflow-wrap:anywhere}
nav.atom-pager .pg-all{font-size:14px;color:var(--accent-2-text);text-decoration:underline;text-underline-offset:2px}
.pg-hint{grid-column:1/-1;text-align:center;font-size:17px;font-weight:600;color:var(--text);margin:8px 0 0}
nav.atom-pager kbd{display:inline-block;min-width:1.6em;padding:1px 6px;border:1px solid var(--border-strong);border-bottom-width:2px;border-radius:5px;background:var(--surface-2);color:var(--text);font:600 15px/1.4 ui-monospace,'SF Mono',Monaco,monospace;text-align:center;text-transform:none;letter-spacing:0}
@media (hover:none){.pg-hint,nav.atom-pager .pg-dir kbd{display:none}}
@media (max-width:520px){nav.atom-pager{grid-template-columns:1fr 1fr}nav.atom-pager .pg-all{grid-column:1/-1;grid-row:2;justify-self:center}}
/* I160 atom likes: the heart sits beside the title; hidden until /api/likes answers, so a dead endpoint leaves no dead button */
.title-row{display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap}
.title-row h1{margin-bottom:8px}
.like-btn{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 12px;border:1px solid var(--border-strong);border-radius:999px;background:var(--surface);color:var(--text);font:600 14px/1.2 inherit;cursor:pointer}
.like-btn[hidden]{display:none}
.like-btn:hover{border-color:var(--accent)}
.like-btn .like-heart{display:block;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;color:var(--text-muted)}
.like-btn[aria-pressed="true"]{border-color:var(--accent);background:var(--accent-soft-bg);color:var(--accent-text)}
.like-btn[aria-pressed="true"] .like-heart{fill:var(--accent);stroke:var(--accent);color:var(--accent)}
@media(max-width:700px){.like-btn{min-height:44px}}
.type-code{font:13px ui-monospace,'SF Mono',Monaco,monospace;color:var(--accent-2-text);margin-left:8px}
.cat-chip{background:var(--accent-soft-bg);color:var(--accent-text)}
.label-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px}
.label-row .label{margin:0}
.copy-btn,.export-btn,.export-cancel{min-height:36px;padding:0 14px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--text);font:600 13px/1 inherit;cursor:pointer}
.copy-btn:hover,.export-btn:hover,.export-cancel:hover{border-color:var(--accent)}
.export-btn:disabled{opacity:.5;cursor:default}
@media(max-width:700px){.copy-btn,.export-btn,.export-cancel{min-height:44px}}
.preview-tools{display:flex;justify-content:flex-end;margin-top:8px}
.export-row{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:-24px 0 36px;font-size:13px;color:var(--text-muted)}
.export-row[hidden],.export-nod[hidden],.export-prog[hidden]{display:none}
.export-btns{display:flex;gap:8px;flex-wrap:wrap}
.export-btns[hidden]{display:none}
.export-note{margin-left:auto}
.export-nod{display:flex;align-items:center;gap:6px}
.export-prog{flex:1 1 100%;display:flex;align-items:center;gap:12px}
.export-track{flex:1;height:8px;border-radius:99px;background:var(--surface-2);border:1px solid var(--border);overflow:hidden}
.export-bar{display:block;height:100%;width:0;background:var(--accent)}
.fields{margin:12px 0 24px;border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;background:var(--surface)}
.field-row{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,2fr) auto;gap:4px 16px;padding:10px 14px;border-bottom:1px solid var(--border);align-items:baseline}
.field-row:last-child{border-bottom:0}
.fields dt{font:600 14px ui-monospace,'SF Mono',Monaco,monospace;color:var(--text);overflow-wrap:anywhere}
.fields dd{margin:0;font-size:14px;color:var(--text-muted);overflow-wrap:anywhere}
.fields .f-req{font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
.fields .f-required{color:var(--accent-text)}
@media(max-width:600px){.field-row{grid-template-columns:1fr;padding:12px 14px}.fields .f-req{justify-self:start}}
.like-n:empty{display:none}
.hub-likes{font-size:13px;font-weight:600;color:var(--muted);margin-left:8px;white-space:nowrap}
.hub-likes:empty{display:none}
h1{font-size:2.2rem;font-weight:800;letter-spacing:-1px;margin-bottom:8px}
.desc{font-size:1.1rem;color:var(--muted);margin-bottom:32px;line-height:1.7}
.label{font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);margin-bottom:12px}
.section{margin-bottom:40px}
.badge{display:inline-block;font-size:11px;font-weight:600;padding:3px 10px;border-radius:100px;margin:2px}
.bs{background:var(--accent-soft-bg);color:var(--accent)}
.bd{background:color-mix(in oklch,var(--warn) 14%,var(--surface));border:1px solid color-mix(in oklch,var(--warn) 40%,var(--surface));color:color-mix(in oklch,var(--warn) 45%,var(--text))}
pre{background:var(--code-bg);border:1px solid var(--border);border-radius:10px;padding:20px;overflow-x:auto;margin:12px 0 24px}
pre code{color:var(--text);font-size:13px;font-family:ui-monospace,'SF Mono',Monaco,monospace}
table{width:100%;border-collapse:collapse;margin:12px 0 24px;font-size:14px}
th{text-align:left;padding:10px 14px;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);border-bottom:1px solid var(--border)}
td{padding:10px 14px;border-bottom:1px solid var(--border);color:var(--muted);vertical-align:top}
td:first-child{color:var(--text);font-weight:600;font-family:ui-monospace,'SF Mono',Monaco,monospace}
.back{display:inline-block;margin-top:32px;font-size:13px;color:var(--muted);border:1px solid var(--border);border-radius:8px;padding:8px 14px;text-decoration:none;background:var(--surface)}
.back:hover{border-color:var(--accent);color:var(--accent)}
.try-btn{display:inline-block;margin-top:32px;margin-left:12px;font-size:13px;font-weight:700;color:var(--accent-contrast);background:var(--accent);border:none;border-radius:8px;padding:9px 18px;text-decoration:none;letter-spacing:.03em;cursor:pointer;transition:filter .15s,box-shadow .15s}
.try-btn:hover{filter:brightness(1.08);box-shadow:var(--glow)}
.preview-box{background:#fff;border:1px solid var(--border);border-radius:10px;padding:24px;margin-top:8px;color:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.6}
.preview-box{position:relative;overflow-x:auto}
.preview-box *{max-width:100%}
.preview-box [class$="-track"]{max-width:none}
.preview-box .mt-vp *{max-width:none}   /* a film stage is a fixed 1280-wide (or 720-wide) canvas the player scales down; capping it at the box width drew every static film at about half size */   /* a carousel track is wider than its frame by design */
.preview-box p,.preview-box li,.preview-box td,.preview-box th,.preview-box td:first-child,.preview-box code{color:inherit;font-family:inherit}
.preview-box pre{background:#f4f4f4;border:1px solid #e0e0e0}
.preview-box pre code{color:inherit}
.preview-box pre[style*="#1e1e2e"] code{color:#e6e6f0}   /* a dark code block keeps its light text */
.preview-box h2,.preview-box h3{color:#111}
.preview-box a{color:#0969da}
.preview-box ul{color:#333}
.deploy-box{margin-top:40px;padding:20px 24px;background:var(--accent-soft-bg);border:1px solid var(--border);border-radius:var(--radius)}
.deploy-box .label{margin-bottom:10px}
.deploy-box a{display:inline-block;margin-top:12px;font-size:12px;color:var(--accent);text-decoration:none;font-weight:600}
</style>
"""


def surface_badges(atom):
    surfaces = atom.get("surfaces", {})
    works_on = surfaces.get("works_on", [])
    degraded  = {d["surface"] for d in (surfaces.get("degraded_on") or [])}
    badges = []
    for s in works_on:
        if s in HIDDEN_SURFACES:
            continue
        cls = "bd" if s in degraded else "bs"
        suffix = " ⚠" if s in degraded else ""
        badges.append(f'<span class="badge {cls}">{s}{suffix}</span>')
    return "".join(badges) or "<span style='color:var(--muted)'>—</span>"


def fields_table(atom):
    """Fields as a definition list: three columns on a wide screen, stacked on a phone (a table at 390 px scrolled sideways)."""
    fields = atom.get("fields", {})
    if not fields:
        return "<p style='color:var(--muted)'>No configurable fields.</p>"
    rows = ""
    for name, ftype in fields.items():
        optional = "optional" in str(ftype).lower()
        type_clean = html.escape(str(ftype).replace(" (optional)", "").replace(" (Optional)", ""))
        req = "optional" if optional else "required"
        rows += (f'<div class="field-row"><dt>{html.escape(str(name))}</dt><dd class="f-type">{type_clean}</dd>'
                 f'<dd class="f-req f-{req}">{req}</dd></div>')
    return f'<dl class="fields">{rows}</dl>'


def _infer_list(name, atom_type):
    if name in ["blocks", "children"]:
        return [{"type": "body", "text": "Example content."}]
    if name == "steps":
        return [{"title": "Step one", "body": "First thing to do."}, {"title": "Step two", "body": "Then this."}]
    if name == "points":
        return ["First key point", "Second key point", "Third key point"]
    if name == "items":
        if any(x in atom_type for x in ["checklist", "icon_list", "bullet"]):
            return [{"label": "First item"}, {"label": "Second item"}]
        return [{"label": "Item 1"}, {"label": "Item 2"}]
    if name == "metrics":
        return [{"label": "Revenue", "value": "$1.2M", "trend": "up"}, {"label": "Users", "value": "42K", "trend": "up"}]
    if name == "events":
        return [{"date": "2025", "title": "Launch", "body": "First release."}, {"date": "2026", "title": "Today", "body": "Still growing."}]
    if name == "pairs":
        return [{"key": "API_KEY", "value": "your-key"}, {"key": "ENV", "value": "production"}]
    if name == "links":
        return [{"label": "GitHub", "url": "https://github.com/a2uicatalog/a2ui"}]
    if name == "tabs":
        return [{"label": "Tab 1", "content": "Content one."}, {"label": "Tab 2", "content": "Content two."}]
    if name == "headers":
        return ["Name", "Value", "Status"]
    if name == "rows":
        return [["Example", "42", "Active"], ["Another", "17", "Pending"]]
    if name == "callouts":
        return [{"line": 1, "note": "This line does X"}]
    if name == "slides":
        return [{"id": "s1", "label": "Slide 1", "blocks": []}]
    if name == "options":
        return [{"label": "Option A", "value": "a"}, {"label": "Option B", "value": "b"}, {"label": "Option C", "value": "c"}]
    if name == "nodes":
        if "file_tree" in atom_type or "tree" in atom_type:
            return [{"label": "src/", "children": [{"label": "index.ts"}]}, {"label": "package.json"}]
        if "sankey" in atom_type:
            return [{"id": "a", "label": "Source"}, {"id": "b", "label": "Target"}]
        return [{"id": "node-1", "label": "Node 1"}, {"id": "node-2", "label": "Node 2"}]
    if name == "features":
        return ["Core feature", "Advanced analytics", "API access"]
    if name in ["labels", "labels_x"]:
        return ["Category A", "Category B", "Category C", "Category D"]
    if name == "labels_y":
        return ["Low", "Medium", "High"]
    if name in ["color_scale", "colors"]:
        return ["#3b82f6", "#10b981", "#f59e0b", "#ef4444"]
    if name == "periods":
        return ["Week 1", "Week 2", "Week 3", "Week 4"]
    if name == "themes":
        return [{"label": "Positive", "count": 42}, {"label": "Neutral", "count": 18}, {"label": "Negative", "count": 7}]
    if name == "specs":
        return [{"label": "Weight", "value": "1.2 kg"}, {"label": "Dimensions", "value": "20×15 cm"}]
    if name == "datasets":
        return [{"label": "Dataset A", "data": [65, 59, 80, 72]}, {"label": "Dataset B", "data": [28, 48, 40, 55]}]
    if name in ["series", "data_points"]:
        if name == "data_points":
            return [{"x": 10, "y": 20}, {"x": 30, "y": 45}, {"x": 50, "y": 35}]
        return [{"label": "Series A", "data": [10, 20, 30, 40]}, {"label": "Series B", "data": [5, 15, 25, 35]}]
    if name == "data":
        if "pie" in atom_type or "donut" in atom_type:
            return [{"label": "Category A", "value": 40}, {"label": "Category B", "value": 35}, {"label": "Category C", "value": 25}]
        if "calendar" in atom_type or "heatmap" in atom_type:
            return [{"date": "2026-06-01", "value": 5}, {"date": "2026-06-15", "value": 12}]
        return [10, 25, 40, 30, 55]
    if name == "skills":
        return [{"label": "Python", "value": 85}, {"label": "JavaScript", "value": 70}, {"label": "TypeScript", "value": 65}]
    if name == "stats":
        return [{"label": "Views", "value": "1.2M"}, {"label": "Clicks", "value": "42K"}, {"label": "CTR", "value": "3.5%"}]
    if name == "cards":
        return [{"title": "Card 1", "body": "First card content."}, {"title": "Card 2", "body": "Second card content."}]
    if name == "cohorts":
        return [{"label": "Jan 2025", "data": [100, 72, 58, 45]}, {"label": "Feb 2025", "data": [80, 65, 50, 38]}]
    if name == "shape":
        return [{"type": "rect", "width": "100%", "height": "20px"}, {"type": "rect", "width": "60%", "height": "20px"}]
    if name == "product_names":
        return ["Starter", "Pro", "Enterprise"]
    if name == "tiers":
        return [{"name": "Starter", "price": "$9/mo", "features": []}, {"name": "Pro", "price": "$29/mo", "features": []}]
    if name == "pros":
        return ["Scalable architecture", "Clean API design", "Excellent documentation"]
    if name == "cons":
        return ["Steeper learning curve", "Limited third-party plugins"]
    if name == "products":
        return [{"name": "Product A"}, {"name": "Product B"}]
    if name == "comparison_points":
        return [{"label": "Performance", "a": "Fast", "b": "Moderate"}, {"label": "Price", "a": "$9", "b": "$19"}]
    if name == "capability_names":
        return ["Vision", "Code execution", "Web search"]
    if name == "hotspots":
        return [{"x": 25, "y": 30, "label": "Feature A"}, {"x": 60, "y": 70, "label": "Feature B"}]
    if name == "menu_items":
        return [{"label": "Dashboard"}, {"label": "Settings"}, {"label": "Help"}]
    if name == "avatars":
        return [{"src": "https://example.com/image.png", "name": "Alice"}, {"src": "https://example.com/image.png", "name": "Bob"}]
    if name == "contributors":
        return [{"name": "Alice", "role": "Developer"}, {"name": "Bob", "role": "Designer"}]
    if name == "logos":
        return [{"src": "https://example.com/image.png", "alt": "Company A"}, {"src": "https://example.com/image.png", "alt": "Company B"}]
    if name == "keys":
        return ["Ctrl", "Shift", "K"]
    if name == "objectives":
        return ["Understand the core concept", "Apply it in practice", "Evaluate the results"]
    if name == "changes":
        return [{"type": "added", "text": "New feature added"}, {"type": "fixed", "text": "Bug fix applied"}]
    if name == "platforms":
        return ["twitter", "linkedin", "facebook"]
    if name == "enabled_emojis":
        return ["👍", "❤️", "🎉", "🚀"]
    if name == "headings":
        return [{"level": 2, "text": "Introduction"}, {"level": 2, "text": "Methods"}, {"level": 2, "text": "Results"}]
    if name == "commands":
        return [{"label": "New File", "shortcut": "Ctrl+N"}, {"label": "Open File", "shortcut": "Ctrl+O"}]
    if name == "footnotes":
        return [{"id": 1, "text": "Source: Example Report, 2026."}]
    if name == "capabilities":
        return [{"label": "Vision", "supported": True}, {"label": "Code execution", "supported": True}, {"label": "Web search", "supported": False}]
    if name == "breakdown":
        return [{"stars": 5, "count": 48}, {"stars": 4, "count": 30}, {"stars": 3, "count": 12}]
    if name == "tags":
        return ["typescript", "react", "a2ui"]
    if name == "models":
        return [{"name": "GPT-4", "context": "128k"}, {"name": "Claude Sonnet", "context": "200k"}]
    if name == "columns":
        return [{"title": "To Do", "cards": []}, {"title": "In Progress", "cards": []}, {"title": "Done", "cards": []}]
    if name == "selected":
        return ["Option A"]
    if name == "slots":
        return [{"time": "09:00", "title": "Opening keynote"}, {"time": "10:00", "title": "Workshop A"}]
    if name == "risks":
        return [{"label": "Scope creep", "severity": "high"}, {"label": "Timeline slip", "severity": "medium"}]
    if name == "words":
        return ["Amazing", "Fast", "Reliable", "Scalable"]
    if name == "answers":
        return [{"text": "Option A"}, {"text": "Option B"}, {"text": "Option C"}]
    if name in ["docs", "folder_id"]:
        return [{"title": "Doc 1", "url": "https://example.com"}, {"title": "Doc 2", "url": "https://example.com"}]
    if name == "terms":
        return [{"term": "API", "definition": "Application Programming Interface"}, {"term": "A2UI", "definition": "Adaptive Atom-based UI"}]
    if name == "lines":
        return ["$ npm install a2ui", "added 42 packages", "✓ Done in 1.2s"]
    if name == "choices":
        return [{"label": "Path A", "next": "node-a"}, {"label": "Path B", "next": "node-b"}]
    if name == "badges":
        return [{"label": "TypeScript", "color": "#3178c6"}, {"label": "React", "color": "#61dafb"}, {"label": "A2UI", "color": "#6366f1"}]
    if name == "paths":
        return [{"label": "Beginner Path", "steps": []}, {"label": "Advanced Path", "steps": []}]
    if name == "checkpoints":
        return [{"time": "1:30", "question": "What is X?"}, {"time": "3:00", "question": "How does Y work?"}]
    if name == "notes":
        return [{"text": "Important annotation", "range": "line 5"}]
    if name == "criteria":
        return [{"label": "Accuracy", "score": 4, "max": 5}, {"label": "Clarity", "score": 3, "max": 5}]
    return []


def _infer_string(name, atom_type):
    n = name.lower()
    if n in ["value", "stat", "metric", "count", "figure", "amount"]:    return "1,234"
    if n in ["percent", "rate"]:                                           return "75%"
    if n in ["label", "title", "heading", "name", "display_name"]:
        return atom_type.replace("_", " ").title() if atom_type else "Example Title"
    if n in ["subtitle", "subtext", "tagline", "sub", "eyebrow"]:        return "A short supporting line"
    if n in ["description", "body", "content", "detail", "summary", "note", "copy"]:
        return "A concise description of the content."
    if n == "text":
        if any(x in atom_type for x in ["badge", "chip", "tag", "pill", "lozenge", "label", "status"]):
            return "New"
        return "A concise description of the content."
    if n == "badge":      return "New"
    if n == "status":     return "Active"
    if n == "tag":        return "Example"
    if n == "caption":    return "A descriptive caption"
    if n == "trend":      return "up"
    if n == "theme":      return "dark"
    if n == "align":      return "center"
    if n == "size":       return "md"
    if n == "variant":    return "primary"
    if n == "icon":       return "⭐"
    if n == "emoji":      return "🚀"
    if n in ["color", "accent", "accent2", "fill", "highlight"]: return "#6366f1"
    if n in ["bg", "background", "bg_color"]:                    return "#0c1117"
    if n == "animation":  return "fade"
    if n in ["duration", "transition"]: return "300ms"
    if n in ["delay", "stagger", "stagger_delay"]: return "0ms"
    if n == "language":   return "json"
    if n in ["code", "content", "snippet"]: return '{"type": "example"}'
    if n in ["before", "after"]: return "// example code"
    if n in ["id", "key", "slug"]: return "example-id"
    if n in ["author", "by"]: return "Author Name"
    if n in ["date", "timestamp"]: return "2026-06-28"
    if n == "repo":       return "a2uicatalog/a2ui"
    if n == "width":      return "100%"
    if "gap" in n or "spacing" in n or "padding" in n or "margin" in n: return "1.25rem"
    if "radius" in n:     return "8px"
    if n in ["callout_type", "alert_type"]: return "info"
    if "image" in n or "img" in n or "photo" in n or "avatar" in n:
        return "https://example.com/image.png"
    if "video" in n or "youtube" in n:
        return "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    if "url" in n or "href" in n or "link" in n or "src" in n:
        return "https://example.com"
    # Common field names that hit the generic fallback
    if n == "message":    return "Your action was completed successfully."
    if n in ["type", "kind", "variant_type"]: return "info"
    if n == "question":   return "Which option do you prefer?"
    if n == "quote":      return "The vocabulary IS the discovery layer."
    if n == "headline":   return "Main headline text here"
    if n == "prompt":     return "Describe what you'd like to create."
    if n == "alt":        return "Descriptive alt text for this image"
    if n == "term":       return "API"
    if n == "definition": return "Application Programming Interface"
    if n == "price":      return "$29/mo"
    if n == "platform":   return "twitter"
    if n == "command":    return "npm install a2ui"
    if n == "output":     return "✓ Done in 1.2s"
    if n == "template":   return "Hello, {{name}}!"
    if n == "trigger":    return "click"
    if n == "range":      return "A1:D10"
    if n == "schema":     return '{"type": "example", "value": "1,234"}'
    if n == "height":     return "80px"
    if n == "header":     return "Section Header"
    if n == "currency":   return "USD"
    if n == "frequency":  return "monthly"
    if n == "subject":    return "Example subject matter"
    if n == "details":    return "Click to expand and read the full details."
    if n == "shell":      return "bash"
    if n == "method":     return "GET"
    if n == "action":     return "submit"
    if n == "alternative":return "new_component"
    if n == "logs":       return "2026-06-28 INFO: Process started\n2026-06-28 INFO: Completed."
    if n == "data":       return '{"key": "value", "count": 42}'
    if n == "version":    return "1.2.0"
    if n == "bio":        return "Short author biography goes here."
    if n == "attribution":return "Source: Example Report, 2026"
    if n == "behavior":   return "smooth"
    if n == "user":       return "How does this work?"
    if n == "response":   return "Here's a clear explanation of how it works."
    if n == "query":      return "inbox is:unread"
    if n == "counts":     return "42"
    if n == "email":      return "user@example.com"
    if n == "project":    return "my-project-id"
    if n == "collection": return "users"
    if n in ["from", "source"]: return "start-node"
    if n in ["to", "target"]:   return "end-node"
    if n == "center":     return "Core Concept"
    if n == "surface":    return "google-apps-script-web"
    if n == "result":     return "Improved"
    if n == "mime":       return "application/pdf"
    if n == "scenario":   return "Success path"
    if n == "requires":   return "complete_intro"
    if n == "course":     return "A2UI Fundamentals"
    if n == "situation":  return "A startup facing rapid growth challenges."
    if n == "front":      return "What is an atom?"
    if n == "back":       return "A self-contained UI block with a type and fields."
    if n == "q":          return "Eiffel Tower, Paris"
    if n == "sheet":      return "Sheet1"
    if n == "app":        return "MyWorkspace"
    if n == "alt_text":   return "Descriptive alt text for accessibility"
    if n == "auth_token": return "your-api-token"
    if n == "trigger_text": return "Click to trigger"
    if n == "author_name":  return "Author Name"
    if n == "spreadsheet_id": return "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"
    if n == "course_id":  return "course-101"
    if n == "icon_type":  return "star"
    if n == "delta_type": return "increase"
    if n == "trend_direction": return "up"
    if n == "product_id": return "prod-001"
    return n.replace("_", " ").capitalize()


def example_payload(atom):
    atom_type = atom.get("type", "")
    fields    = atom.get("fields") or {}
    # A hand-written example is what the live preview already uses; the heuristic below reads "int" inside "items (4-12 ...)" and printed
    # {"type": "treemap", "items": 1}, which the schema rejects (found by the design pass, 1 Nov).
    if atom_type in _EXAMPLE_BLOCKS:
        return json.dumps(_EXAMPLE_BLOCKS[atom_type], indent=2, ensure_ascii=False)
    example   = {"type": atom_type}
    for name, ftype in fields.items():
        ft = str(ftype).lower()
        if "optional" in ft or "default" in ft:
            continue
        if "bool" in ft:
            example[name] = True
        elif "int" in ft or "number" in ft:
            n = name.lower()
            if any(x in n for x in ["percent", "progress", "score", "rating"]): example[name] = 75
            elif any(x in n for x in ["max", "total"]):                          example[name] = 5
            elif any(x in n for x in ["current", "step"]):                       example[name] = 2
            elif any(x in atom_type for x in ["progress", "gauge", "bar", "ring", "circle", "donut"]): example[name] = 75
            else:                                                                  example[name] = 1
        elif "list" in ft or "array" in ft or name in [
            "items", "blocks", "steps", "points", "events", "metrics",
            "pairs", "links", "tabs", "rows", "headers", "callouts", "slides",
        ]:
            example[name] = _infer_list(name, atom_type)
        elif "url" in ft or any(x in name.lower() for x in ["url", "href", "src"]):
            example[name] = "https://example.com"
        else:
            example[name] = _infer_string(name, atom_type)
    return json.dumps(example, indent=2)


def ard_entry(atom):
    atom_type = atom.get("type", "")
    surfaces  = atom.get("surfaces", {}).get("works_on", [])
    compact   = atom.get("compact_description", "")
    desc      = atom.get("description", "")
    queries   = []
    if compact:
        queries.append(f"show a {compact.rstrip('.')}")
    if desc and desc.lower() != compact.lower():
        queries.append(desc[:100].rstrip().lower())
    queries.append(f"render a {atom_type.replace('_', ' ')}")
    queries = list(dict.fromkeys(queries))[:3]
    entry = {
        "identifier": f"urn:air:{DOMAIN}:atom:{atom_type}",
        "displayName": atom_type.replace("_", " ").title(),
        "type": "application/vnd.a2ui.atom+json",
        "url": f"https://{DOMAIN}/atoms/{atom_type}/",
        "capabilities": surfaces,
        "description": desc,
        "representativeQueries": queries,
    }
    return json.dumps(entry, indent=2)


def degraded_notes(atom):
    notes = atom.get("surfaces", {}).get("degraded_on", [])
    if not notes:
        return ""
    items = "".join(
        f"<tr><td>{d['surface']}</td><td>{d.get('note', '')}</td></tr>"
        for d in notes
    )
    return f"""
<div class="section">
  <div class="label">Degraded on</div>
  <table><thead><tr><th>Surface</th><th>Note</th></tr></thead><tbody>{items}</tbody></table>
</div>"""


# Config/style atoms that need companion blocks to render anything visible
_COMPANION_BLOCKS = {
    "palette": [{"type": "stat_card", "value": "1,234", "label": "Accent applied", "trend": "up"},
                {"type": "progress_bar", "value": 75, "label": "Progress with accent"}],
    "data_source": [{"type": "body", "text": "Data source connected."}],
}


def make_renderer_url(atom):
    atom_type = atom.get("type", "")
    block     = _aa_example(json.loads(example_payload(atom)))
    blocks    = [block] + _COMPANION_BLOCKS.get(atom_type, [])
    payload   = {
        "title": atom_type.replace("_", " ").title(),
        "theme": "dark",
        "blocks": blocks,
    }
    raw = json.dumps(payload, ensure_ascii=False).encode()
    compressed = zlib.compress(raw, level=9, wbits=31)
    enc = base64.urlsafe_b64encode(compressed).rstrip(b'=').decode()
    return f"{GAS_RENDERER}?p={enc}"


def _scope_preview_css(html):
    """Atoms rendered for a standalone page ship a few <style> rules aimed at the page itself (`body{background:#fff}`,
    `html:has(.asw-page) body{background:#0b0d12!important}`). Embedded in a preview card on THIS site they repaint the whole page
    (the surfaces pages went white in dark mode, or near-black in light). Drop rules whose selector starts at html or body; every
    other rule is kept. Found by the accessibility scan 2026-10-13: ~3,000 contrast failures on one page came from this."""
    def clean(m):
        css = m.group(2)
        css = re.sub(r"(^|\})\s*(?:html|body)\b[^{}]*\{[^{}]*\}", r"\1", css)
        return m.group(1) + css + m.group(3)
    return re.sub(r"(<style\b[^>]*>)(.*?)(</style>)", clean, html, flags=re.S)


def _name_svgs(html, display):
    """Give a chart drawn as an <svg> a text alternative: role=img and a label, unless the renderer already hid or named it."""
    def fix(m):
        head = m.group(0)
        if re.search(r"aria-hidden=[\"']true[\"']", head) or re.search(r"aria-label(?:ledby)?=", head) or re.search(r"role=[\"']img[\"']", head):
            return head
        return head[:-1] + f' role="img" aria-label="{_esc_attr(display)} graphic">'
    return re.sub(r"<svg\b[^>]*>", fix, html, flags=re.I)


def live_preview(atom):
    atom_type = atom.get("type", "")
    if atom_type not in _RENDERER_TYPES or _web_renderer is None:
        return ""
    block = _EXAMPLE_BLOCKS.get(atom_type) or _aa_example(json.loads(example_payload(atom)))
    try:
        html = _scope_preview_css(_web_renderer.render([block]))
        if not html.strip():
            return ""
    except Exception:
        return ""
    # Hero-style atoms (article_hero, dark_hero, ...) legitimately render a
    # real <h1> when they ARE the page — but here they are one of hundreds of
    # cards embedded in a "Live preview" box, never the page's own heading.
    # Left alone this produced 3 <h1> elements on the homepage (confirmed via
    # an agent-readiness audit's accessibility check, 2026-07-31): the real
    # title plus one per hero-type atom previewed on the grid. Demoted to a
    # <div> ONLY in this preview-embedding context; the atom's own standalone
    # page (e.g. /atoms/article_hero/) is a different call and keeps its h1.
    html = re.sub(r"<h1(\s|>)", r"<div\1", html)
    html = re.sub(r"</h1>", "</div>", html)
    display = atom.get("displayName") or atom_type
    html = _name_svgs(html, str(display))
    # Unlike card_stage(), this box IS mouse-interactive (no pointer-events:
    # none) — genuinely clickable/typeable, so it must stay reachable by
    # assistive tech, not aria-hidden. Any form controls it contains (e.g. a
    # checkbox_group atom's checkboxes) have no real submit behavior behind
    # them though, so per-control labels would be fabricated; giving the
    # whole demo region one accurate group name is the honest fix.
    moving = bool(re.search(r"@keyframes|animation\s*:|<script|requestAnimationFrame|__a2uiMotion", html))
    # Always in the page; hidden when the static preview does not move. The payload editor shows it when a custom render is running, because the
    # visitor's own payload may move (WCAG 2.2.2).
    pause = (f'<button type="button" class="pause-btn" id="pause-preview" aria-pressed="false" aria-label="Pause {_esc_attr(str(display))}"{"" if moving else " hidden"}>'
             f'<span aria-hidden="true">\u23f8</span> Pause</button>')
    # Focus: a film (a clock in the static preview) can be opened large in a modal dialog; film labels are 6-8 px on a 390 px phone.
    film = 'class="mt-root"' in html
    focus = (f'<button type="button" class="focus-btn" id="focus-preview" aria-haspopup="dialog" aria-label="Focus {_esc_attr(str(display))}: open the film large">'
             f'<span aria-hidden="true">\u2922</span> Focus</button>') if film else ""
    dialog = (f'<dialog id="focus-dialog" class="focus-dialog" aria-label="Focused view of {_esc_attr(str(display))}">'
              f'<div class="focus-bar"><span class="focus-title">{_esc_attr(str(display))}</span><span class="focus-actions">'
              f'<button type="button" class="pause-btn" id="focus-pause" aria-pressed="false" aria-label="Pause {_esc_attr(str(display))}"><span aria-hidden="true">\u23f8</span> Pause</button>'
              f'<button type="button" class="focus-zoom" id="focus-zoom" aria-pressed="false" aria-label="Zoom in to read small labels">Zoom 2\u00d7</button>'
              f'<button type="button" class="focus-close" id="focus-close" aria-label="Close focused view">Close</button></span></div>'
              f'<div class="focus-stage" id="focus-stage" tabindex="0" aria-label="Film view; scroll to pan when zoomed"></div></dialog>') if film else ""
    return f"""
<div class="section">
  <div class="label">Live preview</div>
  <div class="preview-box" role="group" aria-label="Live preview of {_esc_attr(str(display))}">{html}</div>
  <div class="preview-tools">{focus}{pause}</div>
  {dialog}
</div>"""


def templates_selector(atom):
    """For atoms with a declared ChildList field (schema.yaml `children:`), list
    each child's componentId as a clickable button that scrolls to and briefly
    highlights the matching rendered element (tagged data-component-id by the
    renderer). Generic over any current/future ChildList atom — not specific
    to article_journey — driven entirely by the schema's children: declaration
    and the curated example block, no per-atom code needed."""
    atom_type = atom.get("type", "")
    children = atom.get("children") or {}
    if not children or atom_type not in _RENDERER_TYPES:
        return ""
    field = next(iter(children))          # e.g. "steps" for article_journey
    block = _EXAMPLE_BLOCKS.get(atom_type) or _aa_example(json.loads(example_payload(atom)))
    items = block.get(field) or []
    if not isinstance(items, list) or not items:
        return ""
    buttons = []
    for i, child in enumerate(items):
        if not isinstance(child, dict):
            continue
        cid = child.get("id") or f"{field[:-1] if field.endswith('s') else field}-{i + 1}"
        label = child.get("title") or child.get("label") or child.get("badge") or cid
        buttons.append(
            f'<button type="button" class="template-btn" data-target="{_esc_attr(cid)}">'
            f'{_esc_attr(str(label))}</button>')
    if not buttons:
        return ""
    return f"""
<div class="section">
  <div class="label">Templates ({len(buttons)} componentId{'s' if len(buttons) != 1 else ''} in <code>{field}</code>)</div>
  <div class="template-btns">{''.join(buttons)}</div>
</div>
<style>
.template-btns{{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}}
.template-btn{{font:inherit;font-size:13px;font-weight:600;color:var(--accent);background:var(--accent-soft-bg);
  border:none;border-radius:8px;padding:7px 14px;cursor:pointer;letter-spacing:.01em}}
.template-btn:hover{{filter:brightness(1.05)}}
.template-btn.active{{outline:2px solid var(--accent);outline-offset:1px}}
[data-component-id].tpl-highlight{{box-shadow:0 0 0 3px var(--accent, #6366f1);border-radius:10px}}
</style>
<script>
(function(){{
  document.querySelectorAll('.template-btn').forEach(function(btn){{
    btn.addEventListener('click', function(){{
      var id = btn.getAttribute('data-target');
      var el = document.querySelector('.preview-box [data-component-id="' + CSS.escape(id) + '"]');
      document.querySelectorAll('.template-btn').forEach(function(b){{ b.classList.remove('active'); }});
      document.querySelectorAll('.tpl-highlight').forEach(function(e){{ e.classList.remove('tpl-highlight'); }});
      if (!el) return;
      btn.classList.add('active');
      el.classList.add('tpl-highlight');
      el.scrollIntoView({{behavior:'smooth', block:'center'}});
      setTimeout(function(){{ el.classList.remove('tpl-highlight'); }}, 2200);
    }});
  }});
}})();
</script>"""


def _esc_attr(s):
    return str(s).replace('&', '&amp;').replace('"', '&quot;').replace('<', '&lt;')


def render_page_md(atom):
    """Markdown twin of an atom's HTML page — same real content (description,
    surfaces, fields, example payload), no markup. An agent-readiness audit
    (2026-07-31) found the homepage's .md fallback but no per-content-page
    twins; this closes that gap the same way index.md already does for the
    homepage — a real rendering of the same source data, not a stub."""
    atom_type = atom.get("type", "")
    desc = atom.get("description") or atom.get("compact_description", "")
    display_name = atom_type.replace("_", " ").title()
    surfaces = atom.get("surfaces", {}).get("works_on") or []
    fields = atom.get("fields") or {}

    lines = [f"# {display_name}", "", desc, ""]
    if surfaces:
        lines += ["## Surfaces", "", ", ".join(surfaces), ""]
    lines += renderer_site.atom_md(RENDERER_MATRIX, atom_type)
    lines += ["## Fields", ""]
    if fields:
        lines += ["| Field | Type |", "|---|---|"]
        for name, ftype in fields.items():
            lines.append(f"| {name} | {ftype} |")
    else:
        lines.append("No configurable fields.")
    lines += ["", "## Example payload", "", "```json", example_payload(atom), "```", "",
              f"Live page: https://a2uicatalog.ai/atoms/{atom_type}/",
              f"Full field contract: https://a2uicatalog.ai/spec.json"]
    return "\n".join(lines) + "\n"


def meta_description(text, limit=160):
    """Search-snippet text: whole sentences up to `limit` chars, else cut at a
    word boundary with an ellipsis. Attribute-escaped."""
    text = " ".join(text.split())
    if len(text) > limit:
        sentences = re.split(r"(?<=[.!?])\s+", text)
        out = ""
        for sent in sentences:
            if len(out) + len(sent) + 1 > limit:
                break
            out = f"{out} {sent}".strip()
        text = out or text[:limit - 1].rsplit(" ", 1)[0].rstrip(",;:—- ") + "…"
    return html.escape(text, quote=True)


# Each atom's A2UI catalog (atoms/atom-packs.yaml: a complete partition, the same catalogIds the MCP server and the
# renderer route with). Shown as a category on atom pages and as filters on /atoms/. Slug = id without a2ui- / -v1.
CATALOG_LABELS = {
    "atoms": "Core", "effects": "Effects & motion", "display": "Display", "ops": "Developer & ops", "charts": "Charts",
    "editorial": "Editorial", "marketing": "Marketing", "learning": "Learning", "google-workspace-live": "Google Workspace",
    "meta": "Agent & meta", "aviation": "Aviation & maps", "embeds": "Embeds", "bricks": "Bricks", "presentation": "Presentation",
}


def _load_atom_catalogs():
    try:
        packs = yaml.safe_load((ROOT / "atoms" / "atom-packs.yaml").read_text()) or {}
    except OSError:
        return {}
    return {t: cid[len("a2ui-"):-len("-v1")] for cid, types in packs.items() if isinstance(types, list) for t in types}


ATOM_CATALOG = _load_atom_catalogs()


def catalog_chip(atom_type, inline=False):
    """The atom's catalog as a chip linking to /atoms/ filtered to that catalog, then the type name in mono (design pass: chip + type).
    inline=True gives a span for the title row; otherwise its own line."""
    slug = ATOM_CATALOG.get(atom_type)
    code = f'<code class="type-code">{html.escape(atom_type)}</code>'
    tag = "span" if inline else "p"
    if not slug:
        return f'<{tag} class="cat-line">{code}</{tag}>'
    label = html.escape(CATALOG_LABELS.get(slug, slug.replace("-", " ").title()))
    return (f'<{tag} class="cat-line"><span class="sr-only">Category: </span><a class="cat-chip" href="/atoms/?catalog={slug}" '
            f'title="All atoms in the a2ui-{slug}-v1 catalog">{label}</a> {code}</{tag}>')


# type -> (prev, next) in the /atoms/ hub's A-Z order; filled by main() before the pages render.
_NEIGHBOURS = {}
_POSITION = {}      # type -> (catalog slug, 1-based index in that catalog, catalog size)
_RELATED = {}       # type -> up to 3 types for "More like this"
_ATOM_LINES = {}    # type -> (display name, one-line description)
_ATOM_FIELDS = {}   # type -> fields map (fallback similarity for atoms without an embedding)

# Hand-picked "More like this" for launch atoms; everything else is chosen from the embeddings (see _related_atoms).
CURATED_RELATED = {"motion_arch": ["motion_map3d", "diagram", "motion_bricks"]}


def _explore_order(atoms):
    """Pager order: catalog by catalog (CATALOG_LABELS order, unknown catalogs after, A to Z), atoms A to Z inside each. Neighbours are
    then related atoms, and the pager can say "12 of 41 in Effects & motion"."""
    rank = {c: i for i, c in enumerate(CATALOG_LABELS)}
    types = sorted(a.get("type", "") for a in atoms if a.get("type"))
    cat = lambda t: ATOM_CATALOG.get(t, "")
    return sorted(types, key=lambda t: (rank.get(cat(t), len(rank)), cat(t), t))


def _related_atoms(order):
    """Three related atoms per atom: two from its own catalog and one from another, by cosine similarity of the description embeddings
    (public/catalogue/atoms-embeddings.json); atoms without a vector fall back to shared field names. Ties break A to Z, so the
    choice is the same on every build. Its own pager neighbours are left out, since the page already links them."""
    import numpy as np
    published = set(order)
    try:
        emb = json.loads((ROOT / "public" / "catalogue" / "atoms-embeddings.json").read_text())
        vec = {r["type"]: r["vector"] for r in emb.get("atoms", []) if r.get("type") in published and r.get("vector")}
    except (OSError, ValueError):
        vec = {}
    names = sorted(vec)
    idx = {t: i for i, t in enumerate(names)}
    M = np.array([vec[t] for t in names], dtype=float) if names else np.zeros((0, 1))
    if len(M):
        M /= np.linalg.norm(M, axis=1, keepdims=True) + 1e-12
    fields = {t: set((_ATOM_FIELDS.get(t) or {}).keys()) for t in order}
    out = {}
    for t in order:
        prev, nxt = _NEIGHBOURS.get(t, (None, None))
        skip = {t, prev, nxt}
        cur = [c for c in CURATED_RELATED.get(t, []) if c in published and c not in skip]
        if len(cur) >= 3:
            out[t] = cur[:3]
            continue
        if t in idx:
            sims = M @ M[idx[t]]
            score = {o: float(sims[idx[o]]) for o in names}
        else:
            f = fields[t]
            score = {o: (len(f & fields[o]) / len(f | fields[o]) if f | fields[o] else 0.0) for o in order}
        ranked = sorted((o for o in score if o not in skip and o not in cur), key=lambda o: (-score[o], o))
        mine = ATOM_CATALOG.get(t)
        same = [o for o in ranked if ATOM_CATALOG.get(o) == mine]
        other = [o for o in ranked if ATOM_CATALOG.get(o) != mine]
        pick = cur + [o for o in same if o not in cur][:max(0, 2 - len(cur))]
        pick += [o for o in other if o not in pick][:1]
        out[t] = (pick + [o for o in ranked if o not in pick])[:3]
    return out


def _cat_label(slug):
    return CATALOG_LABELS.get(slug, slug.replace("-", " ").title()) if slug else "Atoms"


def _explore_card(t, kicker, cls="", tile=False):
    """One linked card: a static thumbnail (the homepage's decorative miniature, or a designed name tile when an atom has none), then
    category and position, the name and the one-line description. One link; its text is the atom name plus the visible lines."""
    name, line = _ATOM_LINES.get(t, (t.replace("_", " ").title(), ""))
    stage = None if tile else _STAGES.get(t)
    thumb = (f'<div class="x-thumb" aria-hidden="true">{stage}</div>' if stage else
             f'<div class="x-thumb x-tile" aria-hidden="true"><span>{html.escape(name)}</span><code>{html.escape(t)}</code></div>')
    return (f'<a class="x-card{(" " + cls) if cls else ""}" href="/atoms/{t}/">{thumb}<span class="x-body">'
            f'<span class="x-kicker">{kicker}</span><span class="x-name">{html.escape(name)}</span>'
            + (f'<span class="x-desc">{line}</span>' if line else "") + '</span></a>')


def _pos_text(t):
    slug, i, n = _POSITION.get(t, ("", 0, 0))
    return f"{html.escape(_cat_label(slug))} · {i} of {n}" if n else html.escape(_cat_label(slug))


def atom_explore(atom_type):
    """Below the atom: "More like this" (three related atoms, one from another catalog) and "Up next" (the previous and next atom as
    large cards; crossing into another catalog says so in words). Static thumbnails only: no extra live frames on the page."""
    prev, nxt = _NEIGHBOURS.get(atom_type, (None, None))
    rel = _RELATED.get(atom_type, [])
    mine = ATOM_CATALOG.get(atom_type)
    out = []
    if rel:
        tiles = atom_type in CURATED_RELATED
        cards = "".join(_explore_card(t, ("From " + html.escape(_cat_label(ATOM_CATALOG.get(t)))) if ATOM_CATALOG.get(t) != mine else _pos_text(t), tile=tiles) for t in rel)
        out.append(f'<section class="x-more" aria-labelledby="x-more-h"><h2 id="x-more-h" class="x-h">More like this</h2><div class="x-grid">{cards}</div></section>')
    if prev or nxt:
        def side(t, rel_, word):
            if not t:
                return "<span></span>"
            cross = ATOM_CATALOG.get(t) != mine
            kick = (f'{word} · new category: {html.escape(_cat_label(ATOM_CATALOG.get(t)))}' if cross else f'{word} · {_pos_text(t)}')
            return _explore_card(t, kick, f"x-{rel_}" + (" x-cross" if cross else "")).replace('<a ', f'<a rel="{rel_}" ', 1)
        out.append('<nav class="x-up" aria-labelledby="x-up-h"><h2 id="x-up-h" class="x-h">Keep exploring</h2><div class="x-pair">'
                   + side(prev, "prev", "← Previous") + side(nxt, "next", "Next →") + '</div>'
                   '<p class="x-hint">Tip: <kbd>←</kbd> and <kbd>→</kbd> on your keyboard move between atoms.</p></nav>')
    if nxt:
        out.append(f'<link rel="prefetch" href="/atoms/{nxt}/">')
    return "\n".join(out)

PAGER_JS = """<script>
(function(){
  // Left/right arrow keys page between atoms, unless the key is meant for something else:
  // a form field, a widget whose role uses arrows (slider, tabs, listbox...), a key the page already handled, or a modifier.
  document.addEventListener('keydown', function(e){
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || (t.closest && t.closest('iframe,[role=slider],[role=tablist],[role=tab],[role=listbox],[role=menu],[role=menubar],[role=radiogroup],[role=spinbutton],[role=grid],[role=tree]')))) return;
    var a = document.querySelector('nav.atom-pager a[rel="' + (e.key === 'ArrowLeft' ? 'prev' : 'next') + '"]');
    if (a) location.href = a.href;
  });
})();
</script>"""


# The like counter (I160). One script for the atom page (a heart button) and the /atoms/ hub (read-only counts). It
# reads GET /api/likes once; if that fails the button stays hidden and the page is exactly what it was. The pressed
# state lives in localStorage only (try/catch: it can be blocked), never sent anywhere.
LIKES_JS = """<script>
(function(){
  var KEY = 'a2ui-liked', counts = null;
  function liked(){ try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function remember(t, on){ try { var m = liked(); if (on) m[t] = 1; else delete m[t]; localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  function show(btn, n){ var s = btn.querySelector('.like-n'); if (s) s.textContent = n > 0 ? String(n) : ''; }
  fetch('/api/likes').then(function(r){ if (!r.ok) throw 0; return r.json(); }).then(function(c){
    counts = c;
    var mine = liked();
    document.querySelectorAll('.hub-likes[data-like]').forEach(function(el){
      var n = c[el.getAttribute('data-like')] || 0; el.textContent = n > 0 ? '\u2665 ' + n : '';
    });
    var btn = document.querySelector('.like-btn[data-like]');
    if (!btn) return;
    var t = btn.getAttribute('data-like');
    btn.setAttribute('aria-pressed', mine[t] ? 'true' : 'false');
    show(btn, c[t] || 0);
    btn.hidden = false;
    btn.addEventListener('click', function(){
      var on = btn.getAttribute('aria-pressed') !== 'true', d = on ? 1 : -1, before = counts[t] || 0;
      btn.setAttribute('aria-pressed', String(on)); counts[t] = Math.max(0, before + d); show(btn, counts[t]); remember(t, on);
      fetch('/api/likes/' + t, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta: d }) })
        .then(function(r){ if (!r.ok) throw 0; return r.json(); })
        .then(function(j){ counts[t] = j.count; show(btn, j.count); })
        .catch(function(){ btn.setAttribute('aria-pressed', String(!on)); counts[t] = before; show(btn, before); remember(t, !on); });
    });
  }).catch(function(){});
})();
</script>"""


def like_button(atom_type, display_name):
    """The heart beside the title. Hidden until the counts load (LIKES_JS); the accessible name is 'Like <Title>' and the count is its description."""
    name = html.escape(display_name, quote=True)
    return (f'<button type="button" class="like-btn" data-like="{atom_type}" aria-pressed="false" aria-label="Like {name}" '
            f'aria-describedby="like-n" hidden><svg class="like-heart" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.3 3.5 9.2A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.6c0 6.1-8.5 11.3-8.5 11.3z"/></svg>'
            f'<span class="like-n" id="like-n"></span></button>')


EXPORT_JS = ROOT / "public" / "vendors" / "client-export" / "atom_export.js"

# Export row (I161 page side). It is emitted only when the exporter (window.AtomExport, ck-70's atom_export.js) is part of this checkout, so a build
# without it ships no dead buttons. The exporter is fetched when the page is idle or on first interaction with the row, whichever comes first;
# formats(root) then decides which buttons exist (no WebCodecs: GIF and PNG; no film clock: PNG only; nothing exportable: no row).
EXPORT_JS_BLOCK = """<script>
(function(){
  var row = document.getElementById('export-row'); if (!row) return;
  var box = document.querySelector('.preview-box'); if (!box) return;
  var atom = row.getAttribute('data-atom'), btns = row.querySelector('.export-btns'), nodBox = row.querySelector('.export-nod'),
      nod = row.querySelector('#export-nod'), prog = row.querySelector('.export-prog'), bar = row.querySelector('.export-bar'),
      lab = row.querySelector('.export-lab'), live = row.querySelector('.export-live'), cancel = row.querySelector('.export-cancel'),
      loading = null, ctl = null, lastBucket = -1;
  function load(){
    if (loading) return loading;
    loading = new Promise(function(ok, no){
      var s = document.createElement('script'); s.src = '/vendors/client-export/atom_export.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s);
    }).then(function(){ return window.AtomExport; });
    return loading;
  }
  function setup(){
    load().then(function(X){
      var f = (X && X.formats(box)) || []; if (!f.length) return;
      btns.textContent = '';
      f.forEach(function(k){
        var b = document.createElement('button'); b.type = 'button'; b.className = 'export-btn'; b.textContent = k.toUpperCase();
        b.setAttribute('data-fmt', k); b.addEventListener('click', function(){ run(X, k, b); }); btns.appendChild(b);
      });
      nodBox.hidden = !(f.indexOf('mp4') > -1 || f.indexOf('gif') > -1);
      row.hidden = false; syncCustom();
      var tab = document.getElementById('tab-export'); if (tab) tab.hidden = false;
    }).catch(function(){});
  }
  var custom = row.querySelector('.export-custom'), note = row.querySelector('.export-note'), hint = row.querySelector('.export-hint');
  function syncCustom(){
    var c = box.classList.contains('is-custom'); btns.hidden = c; custom.hidden = !c; note.hidden = c; hint.hidden = c;
    if (c) nodBox.hidden = true; else if (btns.children.length) nodBox.hidden = !btns.querySelector('[data-fmt=mp4],[data-fmt=gif]');
    if (c && ctl) ctl.abort();
  }
  new MutationObserver(syncCustom).observe(box, { attributes: true, attributeFilter: ['class'] });
  function busy(on){ btns.querySelectorAll('button').forEach(function(b){ b.disabled = on; }); prog.hidden = !on; }
  function run(X, k, b){
    ctl = new AbortController(); lastBucket = -1; busy(true); bar.style.width = '0%';
    var opts = { el: box, atom: atom, nod: !!(nod && nod.checked), signal: ctl.signal, onProgress: function(fr, ph){
      var pc = Math.round(fr * 100); bar.style.width = pc + '%'; prog.setAttribute('aria-valuenow', String(pc));
      lab.textContent = (ph === 'finishing' ? 'Finishing ' : ph === 'preparing' ? 'Preparing ' : 'Encoding ') + k.toUpperCase() + ' \u00b7 ' + pc + '%';
      var bk = Math.floor(pc / 10); if (bk !== lastBucket) { lastBucket = bk; live.textContent = lab.textContent; }
    } };
    if (k === 'gif') opts.maxSeconds = 6;
    var p = k === 'png' ? X.png(box, { signal: ctl.signal }).then(function(bl){ return { blob: bl, name: atom + '-a2uicatalog.png' }; }) : X.run(k, opts);
    p.then(function(r){ X.download(r); live.textContent = 'Export ready: ' + r.name; })
     .catch(function(e){ live.textContent = (e && e.name === 'AbortError') ? 'Export cancelled.' : String((e && e.message) || 'Export failed.'); })
     .then(function(){ busy(false); b.focus(); });
  }
  cancel.addEventListener('click', function(){ if (ctl) ctl.abort(); });
  row.addEventListener('pointerenter', load, { once: true }); row.addEventListener('focusin', load, { once: true });
  (window.requestIdleCallback || function(f){ setTimeout(f, 2500); })(setup, { timeout: 5000 });
})();
</script>"""


def export_row(atom):
    """The export row under the live preview; '' when the exporter is not part of this build or the atom has no live preview."""
    if not EXPORT_JS.exists() or atom.get("type") not in _RENDERER_TYPES:
        return ""
    t = atom.get("type", "")
    return (f'<div class="export-row" id="export-row" data-atom="{t}" hidden>'
            '<div class="export-btns" role="group" aria-label="Export this preview"></div>'
            '<label class="export-nod" hidden><input type="checkbox" id="export-nod"> Add a small a2uicatalog.ai mark in the last second</label>'
            '<span class="export-note">Runs in your browser. Nothing is uploaded.</span>'
            '<p class="export-hint insp-note">GIF is the first 6 seconds. MP4 is the whole film and can take a few minutes; keep this tab open and visible.</p>'
            '<p class="export-custom insp-note" hidden>Export works on the example film. To export your own, copy the payload.</p>'
            '<div class="export-prog" role="progressbar" aria-label="Export progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" hidden>'
            '<span class="export-lab">Preparing</span><span class="export-track"><span class="export-bar"></span></span>'
            '<button type="button" class="export-cancel">Cancel</button></div>'
            '<p class="sr-only export-live" aria-live="polite"></p></div>')


PREVIEW_JS = """<script>
(function(){
  var b = document.getElementById('pause-preview'); if (b) {
    var box = document.querySelector('.preview-box');
    b.addEventListener('click', function(){
      var on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on));
      b.lastChild.textContent = on ? ' Paused' : ' Pause'; box.classList.toggle('paused', on);
      var m = window.__a2uiMotion || {}; Object.keys(m).forEach(function(k){ try { on ? m[k].pause() : m[k].play(); } catch (e) {} });
    });
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) b.click();
  }
  var c = document.getElementById('copy-payload');
  if (c) c.addEventListener('click', function(){
    var ed = document.getElementById('payload-editor'), t = (ed && !ed.closest('[hidden]') ? ed.value : document.getElementById('payload-code').textContent), done = function(ok){ c.textContent = ok ? 'Copied' : 'Select and copy'; setTimeout(function(){ c.textContent = 'Copy payload'; }, 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function(){ done(true); }, function(){ select(); done(false); });
    else { select(); done(false); }
    function select(){ if (ed && !ed.closest('[hidden]')) { ed.focus(); ed.select(); return; } var r = document.createRange(); r.selectNodeContents(document.getElementById('payload-code')); var g = getSelection(); g.removeAllRanges(); g.addRange(r); }
  });
})();
</script>"""


FOCUS_JS = """<script>
(function(){
  // Focus: the live film opens large in a modal dialog element. The film's own element is moved (not cloned) so its clock, state and Pause stay one thing;
  // it goes back where it was on close. Esc closes (native); the dialog traps focus and returns it to the Focus button.
  var open = document.getElementById('focus-preview'), dlg = document.getElementById('focus-dialog');
  if (!open || !dlg || !dlg.showModal) { if (open) open.hidden = true; return; }
  var box = document.querySelector('.preview-box'), stage = document.getElementById('focus-stage'), close = document.getElementById('focus-close'),
      fp = document.getElementById('focus-pause'), pp = document.getElementById('pause-preview'), mark = null, root = null;
  function ratio(r){ var vp = r.querySelector('.mt-vp'), a = vp && vp.style.aspectRatio, p = a ? String(a).split('/') : [], n = parseFloat(p[0]), d = parseFloat(p[1]); return n > 0 && d > 0 ? n / d : 16 / 9; }
  var sizing = false;
  function size(){
    if (!root || sizing) return; sizing = true; var ar = ratio(root), vw = window.innerWidth - 32, vh = window.innerHeight - 24 - 44 - 10 - 56;   // padding, title bar, gap, the film's own control row
    var w = Math.max(160, Math.min(vw, vh * ar)); dlg.style.setProperty('--focus-w', Math.floor(w) + 'px'); dlg.style.setProperty('--focus-h', Math.floor(window.innerHeight - 24 - 44 - 10) + 'px');
    window.dispatchEvent(new Event('resize')); sizing = false;   // the film re-fits itself on resize; the flag stops our own listener answering that event
  }
  function syncPause(){ if (!pp) return; var on = pp.getAttribute('aria-pressed') === 'true'; fp.setAttribute('aria-pressed', String(on)); fp.lastChild.textContent = on ? ' Paused' : ' Pause'; }
  function sync(){ open.hidden = box.classList.contains('is-custom'); }
  new MutationObserver(sync).observe(box, { attributes: true, attributeFilter: ['class'] }); sync();
  if (pp) new MutationObserver(syncPause).observe(pp, { attributes: true, attributeFilter: ['aria-pressed'] });
  open.addEventListener('click', function(){
    root = box.querySelector('.mt-root'); if (!root) return;
    mark = document.createComment('focus'); root.parentNode.insertBefore(mark, root); stage.appendChild(root);
    syncPause(); dlg.showModal(); size(); close.focus();
  });
  fp.addEventListener('click', function(){ if (pp) { pp.click(); syncPause(); } });
  var zoom = document.getElementById('focus-zoom');
  zoom.addEventListener('click', function(){
    var on = zoom.getAttribute('aria-pressed') !== 'true'; zoom.setAttribute('aria-pressed', String(on)); zoom.textContent = on ? 'Zoom 1\u00d7' : 'Zoom 2\u00d7';
    zoom.setAttribute('aria-label', on ? 'Zoom out to fit the screen' : 'Zoom in to read small labels'); dlg.style.setProperty('--focus-zoom', on ? '2' : '1'); stage.scrollTop = 0; stage.scrollLeft = 0; size();
  });
  close.addEventListener('click', function(){ dlg.close(); });
  dlg.addEventListener('click', function(e){ if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', function(){
    if (root && mark && mark.parentNode) { mark.parentNode.insertBefore(root, mark); mark.parentNode.removeChild(mark); }
    root = null; mark = null; dlg.style.removeProperty('--focus-w'); dlg.style.removeProperty('--focus-h'); dlg.style.removeProperty('--focus-zoom'); zoom.setAttribute('aria-pressed', 'false'); zoom.textContent = 'Zoom 2\u00d7'; sizing = true; window.dispatchEvent(new Event('resize')); sizing = false; open.focus();
  });
  window.addEventListener('resize', function(){ if (dlg.open) size(); });
})();
</script>"""


ATOM_PAGE_CSS = r"""<style>
/* Design pass, direction C: the atom page is a two-column workspace. The preview leads on the left; the inspector (Payload / Fields / Export) sits on the right
   and drops below the preview on a phone. Pager and breadcrumb share one row. */
.wrap.atom-wide{max-width:1100px}   /* the site header is 1100 wide: keep the page edges aligned with it */
.atom-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px 16px;margin-bottom:20px}
.atom-top nav.crumb{margin:0}
.atom-top nav.atom-pager{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.atom-top nav.atom-pager .pg-btn{flex-direction:row;align-items:center;min-height:40px;padding:0 12px;border-radius:8px}
.insp-tab{white-space:nowrap}
.x-up + .section,.x-up ~ .section{margin-top:48px}
/* Explorer (design pass 5 Nov): top pager says where you are ("Effects & motion / 53 of 128"); below the atom, "More like this" and
   "Keep exploring" cards with static thumbnails. Order is catalog by catalog, so neighbours are related. */
.atom-top nav.atom-pager .pg-all{display:flex;flex-direction:column;align-items:center;line-height:1.25;text-decoration:none;padding:4px 10px;border-radius:8px;min-height:40px;justify-content:center}
.atom-top nav.atom-pager .pg-all:hover,.atom-top nav.atom-pager .pg-all:focus-visible{background:var(--accent-soft-bg)}
.pg-cat{font-size:13px;font-weight:700;color:var(--accent-2-text)}
.pg-pos{font-size:12px;color:var(--text-muted);font-variant-numeric:tabular-nums}
.x-more,.x-up{margin:48px 0 0}
.x-h{font-size:22px;line-height:1.2;letter-spacing:-.015em;margin:0 0 16px;color:var(--text)}
.x-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.x-pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.x-card{display:flex;flex-direction:column;min-width:0;border:1px solid var(--border-strong);border-radius:14px;background:var(--surface);color:var(--text);text-decoration:none;overflow:hidden;contain:layout paint;transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease}
.x-card:hover,.x-card:focus-visible{border-color:var(--accent);transform:translateY(-2px);box-shadow:0 14px 32px -18px color-mix(in srgb,var(--accent) 60%,transparent)}
.x-card:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.x-thumb{position:relative;height:150px;overflow:hidden;background:#fff;background-image:radial-gradient(#e9ebf3 1px,transparent 1px);background-size:14px 14px;border-bottom:1px solid var(--border)}
.x-pair .x-thumb{height:190px}
.x-thumb .stage-inner{width:200%;transform:scale(.5);transform-origin:top left;padding:16px;pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.6;color:#1a1a1a}
.x-tile{display:flex;flex-direction:column;justify-content:flex-end;gap:6px;padding:16px 18px;background:#14162b;background-image:radial-gradient(120% 90% at 85% 10%,#5051cf 0,transparent 60%),radial-gradient(80% 70% at 10% 100%,#1f6f8b 0,transparent 70%);color:#fff}
.x-tile span{font-size:22px;font-weight:700;letter-spacing:-.015em;line-height:1.15;color:#fff}
.x-tile code{font-size:12px;color:#d6d8ff;background:none;padding:0}
.x-body{display:flex;flex-direction:column;gap:4px;padding:12px 16px 16px}
.x-kicker{font-size:12px;font-weight:700;letter-spacing:.02em;color:var(--accent-2-text)}
.x-name{font-size:17px;font-weight:700;letter-spacing:-.01em}
.x-desc{font-size:14px;line-height:1.45;color:var(--text-muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.x-pair .x-card[rel=next]{text-align:right}
.x-pair .x-card[rel=next] .x-tile{align-items:flex-end}
.x-cross .x-kicker{color:var(--text)}
.x-hint{font-size:13px;color:var(--text-muted);text-align:center;margin:12px 0 0}
.x-hint kbd{display:inline-block;min-width:1.6em;padding:0 5px;border:1px solid var(--border-strong);border-bottom-width:2px;border-radius:5px;background:var(--surface-2);font:600 12px/1.5 ui-monospace,'SF Mono',Monaco,monospace;text-align:center}
@media (hover:none){.x-hint{display:none}}
@media (prefers-reduced-motion:reduce){.x-card{transition:none}.x-card:hover,.x-card:focus-visible{transform:none}}
@media (max-width:820px){.x-grid{grid-template-columns:1fr 1fr}}
@media (max-width:560px){.x-grid,.x-pair{grid-template-columns:1fr}.x-pair .x-card[rel=next]{text-align:left}.x-pair .x-card[rel=next] .x-tile{align-items:flex-start}.x-thumb,.x-pair .x-thumb{height:130px}}
.atom-top .pg-dir{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.atom-top .pg-name{font-size:14px;font-weight:600;color:var(--text)}
.atom-top .pg-prev .pg-name::before{content:"\2190\00a0"}
.atom-top .pg-next .pg-name::after{content:"\00a0\2192"}
.atom-top nav.atom-pager .pg-all{font-size:14px}
.atom-top .pg-hint{grid-column:auto;margin:0;font-size:12px;font-weight:400;color:var(--text-muted);text-align:left}
.atom-top nav.atom-pager kbd{font-size:12px}
.title-row{margin-bottom:20px}
.title-row h1{margin-bottom:0}
.title-row .cat-line{margin:0;display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap}
.atom-grid{display:grid;grid-template-columns:minmax(0,1fr) 380px;grid-template-areas:"preview insp" "about insp";gap:20px 24px;align-items:start}
.a-preview{grid-area:preview;min-width:0}
.a-insp{grid-area:insp;min-width:0}
.a-about{grid-area:about;min-width:0}
.a-preview .section{margin-bottom:0}
.a-preview .preview-box{min-height:320px;padding:28px;border-radius:14px;border-color:var(--border-strong);box-shadow:var(--shadow)}
.a-about .section{margin-bottom:28px}
.a-about .desc{margin-bottom:0;font-size:1.05rem}
.inspector{border:1px solid var(--border-strong);border-radius:14px;background:var(--surface);overflow:hidden;box-shadow:var(--shadow)}
.insp-tabs{display:flex;border-bottom:1px solid var(--border)}
.insp-tabs[hidden],.insp-tab[hidden],.insp-panel[hidden]{display:none}
.insp-tab{flex:1;min-height:46px;padding:0 8px;border:0;border-bottom:3px solid transparent;border-radius:0;background:var(--surface);color:var(--text-muted);font:600 14px/1.2 inherit;cursor:pointer}
.insp-tab:hover{color:var(--text)}
.insp-tab[aria-selected="true"]{color:var(--text);font-weight:700;border-bottom-color:var(--accent)}
.insp-tab:focus-visible{outline:3px solid var(--accent);outline-offset:-3px}
.insp-panel{display:flex;flex-direction:column;gap:12px;padding:16px;min-width:0}
.insp-panel>.label{margin:0}
.js-tabs .insp-panel>.label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.insp-panel+.insp-panel{border-top:1px solid var(--border)}
.js-tabs .insp-panel+.insp-panel{border-top:0}
.insp-panel pre{margin:0;max-height:440px;overflow:auto;padding:14px;font-size:12.5px;line-height:1.6}
.insp-panel pre code{font-size:12.5px}
.insp-actions{display:flex;flex-wrap:wrap;gap:8px}
.copy-btn.primary{border-color:var(--accent);background:var(--accent);color:var(--accent-contrast)}
.copy-btn.primary:hover{filter:brightness(1.08)}
.insp-panel .fields{margin:0;border:0;border-radius:0;background:transparent}
.insp-panel .field-row{grid-template-columns:minmax(0,1fr) auto;padding:10px 0}
.insp-panel .field-row .f-type{grid-column:1/-1;grid-row:2}
.insp-panel .export-row{margin:0}
.insp-panel .export-note{margin-left:0;flex:1 1 100%}
.insp-note{margin:0;font-size:13px;color:var(--text-muted)}
.payload-editor{display:flex;flex-direction:column;gap:6px}
.payload-editor textarea{width:100%;min-height:260px;max-height:70vh;resize:vertical;box-sizing:border-box;padding:14px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);color:var(--text);font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;tab-size:2}
.payload-editor textarea:focus-visible{outline:3px solid var(--accent);outline-offset:1px}
.payload-editor textarea[aria-invalid="true"]{border-color:color-mix(in srgb,#d92d20 70%,var(--text))}
.payload-count{margin:0;font-size:12px;color:var(--text-muted);text-align:right}
.payload-status{margin:0;min-height:1.4em;font-size:13px;color:var(--text-muted)}
.payload-status.err{color:color-mix(in srgb,#d92d20 55%,var(--text))}
.payload-status.ok{color:var(--text)}
.preview-box.is-custom{padding:0;overflow:hidden;box-sizing:border-box}   /* height is pinned in px by the script to the static preview's own height: no layout shift on Render */
.preview-box.is-custom iframe{display:block;width:100%;height:100%;min-height:0;border:0;background:#fff;border-radius:inherit}
/* Films (design pass 5 Nov): a dark stage of the film's own shape, never a dark film in a white frame */
.a-preview .preview-box:has(.mt-root),.preview-box.is-film{background:#0b0d12;border-color:color-mix(in srgb,#0b0d12 60%,var(--border-strong))}
.a-preview .preview-box:has(.mt-root){padding:0;display:flex;align-items:center;justify-content:center}
.a-preview .preview-box:has(.mt-root) .mt-root{margin:0!important;width:100%}
.preview-box.is-film iframe,.preview-box.is-film .custom-loading,.preview-box.is-film .custom-paused{background:#0b0d12;color:#e6e8f0}
.custom-badge{top:12px;right:12px}
.hook{display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px;margin:-4px 0 24px}
.hook-lead{margin:0;font-size:17px;line-height:1.5;color:var(--text);max-width:62ch}
.hook-btn{min-height:44px;padding:0 20px;border:0;border-radius:10px;background:var(--accent);color:var(--accent-contrast);font:600 15px/1 inherit;font-family:inherit;cursor:pointer;box-shadow:0 6px 18px -8px color-mix(in srgb,var(--accent) 70%,transparent);transition:transform .15s ease,box-shadow .15s ease}
.hook-btn:hover{transform:translateY(-1px);box-shadow:0 10px 24px -10px color-mix(in srgb,var(--accent) 80%,transparent)}
.hook-btn:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
@media (prefers-reduced-motion:reduce){.hook-btn{transition:none}.hook-btn:hover{transform:none}}
.section pre code{white-space:pre-wrap;overflow-wrap:anywhere}
.preview-box.is-custom iframe:focus-visible{outline:3px solid var(--accent);outline-offset:-3px}   /* the frame scrolls its own content: it is a keyboard stop */
.custom-loading,.custom-paused{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:20px;text-align:center;background:#fff;color:#1a1a1a;font-size:14px}
.custom-paused{background:repeating-linear-gradient(135deg,#f6f7fa,#f6f7fa 12px,#eef0f6 12px,#eef0f6 24px);color:#333}
.custom-spin{width:28px;height:28px;border-radius:50%;border:3px solid #d6d9e6;border-top-color:var(--accent);animation:cspin .8s linear infinite}
@keyframes cspin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.custom-spin{animation:none;border-top-color:#d6d9e6;border-right-color:var(--accent)}}
.custom-badge{position:absolute;top:8px;right:8px;z-index:1;padding:3px 10px;border-radius:999px;background:var(--accent);color:var(--accent-contrast);font-weight:600;font-size:12px;line-height:1.4}
@media(max-width:640px){.payload-editor textarea{min-height:220px;font-size:16px}.insp-actions .copy-btn{min-height:44px}}
.copy-btn:focus-visible,.export-btn:focus-visible,.export-cancel:focus-visible,.pause-btn:focus-visible,.like-btn:focus-visible,.pg-btn:focus-visible,.pg-all:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.schema-hero{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:16px;min-height:320px;padding:28px;border:1px solid var(--border-strong);border-radius:14px;box-shadow:var(--shadow);
  background-color:var(--surface);background-image:linear-gradient(var(--border) 1px,transparent 1px),linear-gradient(90deg,var(--border) 1px,transparent 1px);background-size:22px 22px}
.schema-hero pre{margin:0;max-width:100%;background:var(--surface-2);border-color:var(--border);padding:16px 20px}
.schema-hero pre code{font-size:14px}
.schema-pill{font-size:12px;font-weight:700;letter-spacing:.02em;color:var(--accent-text);background:var(--accent-soft-bg);border:1px solid var(--border);border-radius:999px;padding:4px 12px;max-width:100%}
.preview-tools{margin-top:10px}
.preview-tools:has(.pause-btn[hidden]){display:none}   /* a static preview that does not move has no Pause row */
.pause-btn{min-height:44px;padding:0 16px}
@media(max-width:1000px){
  .atom-grid{grid-template-columns:minmax(0,1fr);grid-template-areas:"preview" "insp" "about"}
}
@media(max-width:700px){
  .wrap.atom-wide{padding-left:16px;padding-right:16px}
  .atom-top{flex-direction:column;align-items:stretch}
  .atom-top nav.atom-pager{display:grid;grid-template-columns:1fr 1fr}
  .atom-top nav.atom-pager .pg-btn{min-height:44px}
  .atom-top nav.atom-pager .pg-next{justify-self:stretch;text-align:right;justify-content:flex-end}
  .atom-top nav.atom-pager .pg-prev{justify-self:stretch}
  .atom-top nav.atom-pager .pg-all{grid-column:1/-1;grid-row:2;justify-self:center;min-height:44px;display:inline-flex;align-items:center}
  .atom-top .pg-hint{display:none}
  nav.crumb a{display:inline-block;padding:15px 4px;margin:-15px -4px}   /* a 44px tap target around the small breadcrumb links without changing the layout */
  .a-preview .preview-box,.schema-hero{min-height:200px;padding:16px}
  .insp-tab{min-height:48px}
  .insp-panel{padding:14px}
}
</style>"""


def schema_hero(atom):
    """The atom page's fallback when an atom has no live preview: the shape of its payload, honestly labelled. Not a blank box."""
    atom_type = atom.get("type", "")
    name = html.escape(atom_type.replace("_", " ").title(), quote=True)
    try:
        ex = json.loads(example_payload(atom))
    except Exception:
        ex = {"type": atom_type}
    keys = [k for k in ex if k != "type"][:5]
    rows = [f'  "type": "{html.escape(atom_type)}"'] + [f'  "{html.escape(str(k))}": …' for k in keys]
    code = "{\n" + ",\n".join(rows) + (",\n  …" if len(ex) - 1 > len(keys) else "") + "\n}"
    return (f'<div class="section"><div class="label">Preview</div>'
            f'<div class="schema-hero" role="group" aria-label="{name}: no live preview for this atom, its payload shape is shown instead">'
            f'<pre tabindex="0"><code>{code}</code></pre>'
            f'<span class="schema-pill">Schema card · no live preview for this atom</span></div></div>')


def atom_inspector(atom, export_html):
    """The right-hand inspector: Payload, Fields and (when the exporter is part of this build) Export. All panels are in the page, so without JavaScript
    they simply stack under their headings; the tablist is revealed by INSPECTOR_JS."""
    mer = mermaid_panel(atom.get("type", ""))
    tabs = [("payload", "Payload"), ("fields", "Fields")] + ([("mermaid", "Your diagram")] if mer else []) + ([("export", "Export")] if export_html else [])
    tablist = ('<div class="insp-tabs" role="tablist" aria-label="Inspector" hidden>' + "".join(
        f'<button type="button" role="tab" class="insp-tab" id="tab-{k}" aria-controls="panel-{k}" aria-selected="{"true" if i == 0 else "false"}" '
        f'tabindex="{0 if i == 0 else -1}"{" hidden" if k == "export" else ""}>{label}</button>' for i, (k, label) in enumerate(tabs)) + '</div>')
    payload = (f'<section class="insp-panel" id="panel-payload" role="tabpanel" aria-labelledby="tab-payload"><h2 class="label">Example payload</h2>'
               f'<pre tabindex="0"><code id="payload-code">{html.escape(example_payload(atom), quote=False)}</code></pre>'
               '<div class="payload-editor" id="payload-editor-wrap" hidden>'
               '<label class="label" for="payload-editor">Payload (JSON)</label>'
               '<textarea id="payload-editor" spellcheck="false" autocapitalize="off" autocomplete="off" rows="14" aria-describedby="payload-status payload-note payload-count"></textarea>'
               '<p class="payload-count" id="payload-count"></p>'
               '<p class="payload-status" id="payload-status" role="status" aria-live="polite"></p></div>'
               '<div class="insp-actions"><button type="button" class="copy-btn primary" id="render-payload" hidden>Render</button>'
               '<button type="button" class="copy-btn" id="reset-payload" hidden>Reset to example</button>'
               '<button type="button" class="copy-btn" id="copy-payload">Copy payload</button></div>'
               '<p class="insp-note" id="payload-note" hidden>Edit the payload and press Render (or Ctrl+Enter). The preview is drawn in your browser, in a separate sandboxed frame from play.a2uicatalog.ai. '
               'Limit: 60,000 characters.</p></section>')
    fields = (f'<section class="insp-panel" id="panel-fields" role="tabpanel" aria-labelledby="tab-fields"><h2 class="label">Fields</h2>'
              f'{fields_table(atom)}</section>')
    export = (f'<section class="insp-panel" id="panel-export" role="tabpanel" aria-labelledby="tab-export" hidden><h2 class="label">Export</h2>'
              f'<p class="insp-note">Save the live preview as a file.</p>{export_html}</section>') if export_html else ""
    return f'<aside class="inspector a-insp" aria-label="Inspector">{tablist}{payload}{fields}{mer}{export}</aside>'


INSPECTOR_JS = """<script>
(function(){
  // Tabs (WAI-ARIA tabs pattern): arrow keys, Home and End move between the visible tabs; the selected tab is the only one in the tab order.
  var insp = document.querySelector('.inspector'); if (!insp) return;
  var list = insp.querySelector('[role=tablist]'); if (!list) return;
  var tabs = [].slice.call(list.querySelectorAll('[role=tab]'));
  insp.classList.add('js-tabs'); list.hidden = false;
  function visible(){ return tabs.filter(function(t){ return !t.hidden; }); }
  function select(t, focus){
    tabs.forEach(function(x){
      var on = x === t, p = document.getElementById(x.getAttribute('aria-controls'));
      x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; if (p) p.hidden = !on;
    });
    if (focus) t.focus();
  }
  tabs.forEach(function(t){
    t.addEventListener('click', function(){ select(t); });
    t.addEventListener('keydown', function(e){
      var v = visible(), i = v.indexOf(t), n;
      if (e.key === 'ArrowRight') n = v[(i + 1) % v.length]; else if (e.key === 'ArrowLeft') n = v[(i - 1 + v.length) % v.length];
      else if (e.key === 'Home') n = v[0]; else if (e.key === 'End') n = v[v.length - 1]; else return;
      e.preventDefault(); select(n, true);
    });
  });
  var want = (location.hash || '').replace('#', ''), first = tabs[0];
  select(tabs.filter(function(t){ return t.id === 'tab-' + want && !t.hidden; })[0] || first);
})();
</script>"""


EDITOR_JS = r"""<script>
(function(){
  // Try the payload: edit it, press Render, and the preview shows YOUR payload. The page does not call a server: it hosts the site's own MCP Apps renderer
  // (the same one /surfaces/mcp-apps/play/ uses) in an iframe on a SEPARATE origin, play.a2uicatalog.ai, which has none of this site's cookies or storage,
  // and hands it the blocks with postMessage. Messages from the frame are accepted only from that frame and that origin, in a fixed shape; nothing the frame
  // sends is ever put into this page as markup. Without JavaScript the page keeps its static preview and read-only payload.
  var code = document.getElementById('payload-code'), wrap = document.getElementById('payload-editor-wrap'), ta = document.getElementById('payload-editor');
  var target = document.querySelector('.preview-box') || document.querySelector('.schema-hero');
  var bRender = document.getElementById('render-payload'), bReset = document.getElementById('reset-payload'), note = document.getElementById('payload-note');
  var status = document.getElementById('payload-status'), count = document.getElementById('payload-count');
  if (!code || !wrap || !ta || !target || !window.postMessage || !bRender || !bReset) return;
  var MAX = 60000, ORIGIN = 'https://play.a2uicatalog.ai', BUNDLE = ORIGIN + '/renderer-bundle?v=__BUNDLE_HASH__';
  var orig = code.textContent, pre = code.closest('pre'), kept = null, badge = null, frame = null, ready = false, pending = null, waitTimer = null, veil = null, veilTimer = null, sizeReports = 0, paused = false, note2 = null;
  ta.value = orig; pre.hidden = true; wrap.hidden = false; bRender.hidden = false; bReset.hidden = false; note.hidden = false;
  var pause = document.getElementById('pause-preview'), staticMoves = !!(pause && !pause.hidden);
  function pauseBtn(on){ if (!pause) return; pause.setAttribute('aria-pressed', String(on)); if (pause.lastChild) pause.lastChild.textContent = on ? ' Paused' : ' Pause'; }
  // The Pause button belongs to PREVIEW_JS (static film clock). While a custom render is showing, the same button drives the frame: watch its state.
  if (pause && window.MutationObserver) new MutationObserver(function(){
    if (target.classList.contains('is-custom')) setPaused(pause.getAttribute('aria-pressed') === 'true');
  }).observe(pause, { attributes: true, attributeFilter: ['aria-pressed'] });
  function say(msg, cls){ status.textContent = msg; status.className = 'payload-status' + (cls ? ' ' + cls : ''); ta.setAttribute('aria-invalid', cls === 'err' ? 'true' : 'false'); }
  function tally(){ var n = ta.value.length; count.textContent = n.toLocaleString('en') + ' / ' + MAX.toLocaleString('en') + ' characters'; }
  function where(e, t){
    var m = /position (\d+)/.exec(e.message || ''), l = /line (\d+) column (\d+)/.exec(e.message || '');
    if (l) return 'line ' + l[1] + ', column ' + l[2];
    if (m) { var p = +m[1], pre2 = t.slice(0, p).split('\n'); return 'line ' + pre2.length + ', column ' + (pre2[pre2.length - 1].length + 1); }
    return '';
  }
  function blocksOf(t){
    if (t.length > MAX) throw new Error('The payload is ' + t.length.toLocaleString('en') + ' characters; the limit is ' + MAX.toLocaleString('en') + '.');
    var v; try { v = JSON.parse(t); } catch (e) { var w = where(e, t); throw new Error('Not valid JSON' + (w ? ' at ' + w : '') + '. ' + String(e.message || '').replace(/^JSON\.parse: /, '').replace(/\s*in JSON at position \d+.*$/, '').replace(/\s*at line \d+ column \d+.*$/, '').replace(/\s*\(line \d+ column \d+\)/, '').slice(0, 160)); }
    var b = Array.isArray(v) ? v : (v && typeof v === 'object' && typeof v.type !== 'string' && Array.isArray(v.blocks) ? v.blocks : [v]);   // a block with a type is ONE block even when it has children in .blocks (motion_timeline): only an untyped {theme, blocks} object is a surface
    if (!b.length || !b.every(function(x){ return x && typeof x === 'object' && !Array.isArray(x) && typeof x.type === 'string'; }))
      throw new Error('Each block needs a "type", for example {"type": "treemap", ...}. You can also paste a list of blocks.');
    return b;
  }
  function theme(){ return 'light'; }   // the preview box is a white surface in both page themes (like the static preview): a dark-theme render puts light text on it
  function post(m){ if (frame && frame.contentWindow) frame.contentWindow.postMessage(m, ORIGIN); }
  function deliver(){
    if (!frame || !ready || !pending) return;
    post({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { content: [{ type: 'text', text: 'Rendered A2UI atoms.' }], structuredContent: { theme: theme(), blocks: pending } } });
    clearTimeout(waitTimer); bRender.disabled = false;
    say('Rendered ' + pending.length + (pending.length === 1 ? ' block' : ' blocks') + ' in your browser. Reset to example brings the original preview back.', 'ok');
  }
  window.addEventListener('message', function(ev){
    if (!frame || ev.source !== frame.contentWindow || ev.origin !== ORIGIN) return;
    var m = ev.data;
    if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return;
    var hasId = typeof m.id === 'number' || (typeof m.id === 'string' && m.id.length < 64);
    if (m.method === 'ui/initialize' && hasId) {
      post({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2026-01-26', hostContext: { theme: theme(), displayMode: 'inline' }, capabilities: { logging: {} } } });
    } else if (m.method === 'ui/notifications/initialized') {
      ready = true; deliver();
    } else if (m.method === 'ui/notifications/size-changed') {
      // Deliberately ignored for sizing. The renderer reports its document height; if the host sizes the frame to that number plus any slack, the
      // renderer measures the slack and reports it back, and the frame grows 2 px every ~100 ms without end (measured). The box is a fixed size, the
      // frame scrolls inside it. The first report after a Render only tells us the frame has painted, so the loading veil can go.
      sizeReports++; if (sizeReports === 1) unveil();
    } else if (hasId) {
      post({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'not available from this page' } });   // tools/call, open-link, anything else: refused
    }
  });
  var vh = function(){ return window.innerHeight || document.documentElement.clientHeight || 800; };
  var aspect = 0, badgeText = 'Your payload';
  function pinHeight(){
    // Same height as the static preview had, never above 80% of the screen (60% on a phone); taller content scrolls inside the frame.
    // A film (motion_timeline with an aspect) gets a box of its own shape instead, so it is never cropped or letterboxed in white.
    var phone = window.innerWidth <= 640, cap = Math.max(240, Math.round(vh() * (phone ? 0.6 : 0.8)));
    target.classList.toggle('is-film', !!aspect);
    if (aspect) {
      var w = (target.parentNode && target.parentNode.getBoundingClientRect().width) || target.getBoundingClientRect().width || 600, h = w / aspect;
      if (h > cap) { h = cap; target.style.width = Math.round(cap * aspect) + 'px'; target.style.marginInline = 'auto'; } else { target.style.width = ''; target.style.marginInline = ''; }
      target.style.height = Math.round(h) + 'px'; return;
    }
    target.style.width = ''; target.style.marginInline = '';
    target.style.height = Math.min(cap, Math.max(240, Math.round(boxH))) + 'px';
  }
  function aspectOf(blocks){
    var b = blocks && blocks[0], m = b && b.type === 'motion_timeline' && /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(b.aspect || ''));
    return m && +m[2] ? (+m[1]) / (+m[2]) : 0;
  }
  window.addEventListener('resize', function(){ if (target.classList.contains('is-custom')) pinHeight(); });
  var boxH = 320;
  function unveil(){ clearTimeout(veilTimer); if (veil && veil.parentNode) veil.parentNode.removeChild(veil); veil = null; }
  function addVeil(){
    unveil(); veil = document.createElement('div'); veil.className = 'custom-loading'; veil.setAttribute('aria-hidden', 'true');
    var sp = document.createElement('span'); sp.className = 'custom-spin'; var tx = document.createElement('span'); tx.textContent = 'Rendering your payload…'; veil.appendChild(sp); veil.appendChild(tx);
    target.appendChild(veil); veilTimer = setTimeout(unveil, 2500);
  }
  function setPaused(on){
    // The renderer exposes no pause message and a frame on another origin cannot be reached, so Pause tears the frame down and Play builds it again
    // (the film restarts from the beginning). A still of the running film cannot be captured across origins.
    if (!frame || !target.classList.contains('is-custom')) return;
    if (on === paused) return; paused = on;
    if (on) {
      unveil(); ready = false; clearTimeout(waitTimer);
      if (frame.parentNode) frame.parentNode.removeChild(frame);
      note2 = document.createElement('div'); note2.className = 'custom-paused'; note2.setAttribute('role', 'group'); note2.setAttribute('aria-label', 'Paused');
      var st = document.createElement('strong'); st.textContent = 'Paused'; var sx = document.createElement('span'); sx.textContent = 'Your payload is not running. Press the Paused button again to run it from the start.'; note2.appendChild(st); note2.appendChild(sx);
      target.appendChild(note2); say('Paused. Press the Paused button under the preview to run your payload again from the start.', 'ok');
    } else {
      if (note2 && note2.parentNode) note2.parentNode.removeChild(note2); note2 = null;
      if (pending) start(); 
    }
  }
  function start(){
    sizeReports = 0; ready = false; addVeil();
    frame = document.createElement('iframe');
    frame.title = 'Rendered preview of your payload (scrolls if the content is taller)'; frame.className = 'custom-frame'; frame.tabIndex = 0;
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    frame.setAttribute('referrerpolicy', 'no-referrer'); frame.setAttribute('loading', 'eager');
    target.insertBefore(frame, veil); frame.src = BUNDLE;
    clearTimeout(waitTimer);
    waitTimer = setTimeout(function(){ if (!ready) { unveil(); bRender.disabled = false; say('The renderer did not answer. Check your connection and press Render again.', 'err'); } }, 10000);
  }
  function show(blocks){
    pending = blocks; aspect = aspectOf(blocks);
    if (badge) badge.textContent = badgeText;
    if (paused) { paused = false; if (note2 && note2.parentNode) note2.parentNode.removeChild(note2); note2 = null; }
    pauseBtn(false);   // Render means run it (a reduced-motion setting is honoured by the renderer itself: it stills its films)
    if (frame && target.contains(frame)) { pinHeight(); sizeReports = 0; addVeil(); deliver(); return; }
    if (!kept) { boxH = target.getBoundingClientRect().height || 320; kept = document.createDocumentFragment(); while (target.firstChild) kept.appendChild(target.firstChild); }
    else while (target.firstChild) target.removeChild(target.firstChild);
    pinHeight();
    target.classList.add('is-custom'); target.classList.remove('paused'); badge = document.createElement('span'); badge.className = 'custom-badge'; badge.textContent = badgeText;
    target.appendChild(badge); start();
    if (pause) { pause.hidden = false; }
  }
  function reset(){
    clearTimeout(waitTimer); unveil(); frame = null; ready = false; pending = null; bRender.disabled = false; paused = false; note2 = null;
    if (kept) { while (target.firstChild) target.removeChild(target.firstChild); target.appendChild(kept); kept = null; }
    target.classList.remove('is-custom', 'is-film'); target.style.height = ''; target.style.width = ''; target.style.marginInline = ''; aspect = 0; badgeText = 'Your payload';
    if (pause) {
      var rm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);   // back to the static preview: stay still for a reduced-motion visitor
      pauseBtn(rm && staticMoves); target.classList.toggle('paused', rm && staticMoves); pause.hidden = !staticMoves;
      var mm = window.__a2uiMotion || {}; Object.keys(mm).forEach(function(k){ try { (rm && staticMoves) ? mm[k].pause() : mm[k].play(); } catch (e) {} });
    }
    ta.value = orig; tally(); say('Back to the example.', 'ok');
  }
  function render(){
    var b; try { b = blocksOf(ta.value); } catch (e) { say(e.message, 'err'); return; }
    bRender.disabled = true; say('Rendering…'); show(b);
    if (frame && ready) bRender.disabled = false;
  }
  ta.addEventListener('input', function(){ tally(); if (status.className.indexOf('err') > -1) say(''); });
  ta.addEventListener('keydown', function(e){ if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); render(); } });
  bRender.addEventListener('click', render); bReset.addEventListener('click', function(){ reset(); ta.focus(); });
  // The Mermaid / D2 tab hands its converted film to this editor, so the film is drawn in the one preview (same renderer, Pause, Focus, Reset).
  window.A2UIEditor = { setPayload: function(text, label){ badgeText = label || 'Your payload'; ta.value = text; tally(); render(); } };
  tally();
})();
</script>"""


def editor_js():
    """EDITOR_JS with the renderer bundle's content hash stamped into the iframe URL (same cache-buster the MCP Apps pages use)."""
    return EDITOR_JS.replace("__BUNDLE_HASH__", _bundle_hash())


def atom_pager(atom_type):
    """Previous / all / next buttons under the breadcrumb; the arrow keys follow the same links (PAGER_JS)."""
    prev, nxt = _NEIGHBOURS.get(atom_type, (None, None))
    if not prev and not nxt:
        return ""
    def link(t, rel):
        name = html.escape(t.replace("_", " ").title())
        key, word = ("ArrowLeft", "<kbd>←</kbd> Previous") if rel == "prev" else ("ArrowRight", "Next <kbd>→</kbd>")
        return (f'<a class="pg-btn pg-{rel}" rel="{rel}" href="/atoms/{t}/" aria-keyshortcuts="{key}">'
                f'<span class="pg-dir">{word}</span><span class="pg-name">{name}</span></a>')
    slug, i, n = _POSITION.get(atom_type, ("", 0, 0))
    where = (f'<a class="pg-all" href="/atoms/?catalog={slug}"><span class="pg-cat">{html.escape(_cat_label(slug))}</span>'
             f'<span class="pg-pos">{i} of {n}</span></a>') if n else '<a class="pg-all" href="/atoms/">All atoms</a>'
    return ('<nav class="atom-pager" aria-label="Browse atoms">'
            + (link(prev, "prev") if prev else "<span></span>")
            + where
            + (link(nxt, "next") if nxt else "<span></span>")
            + '</nav>')


def mermaid_panel(atom_type):
    """The Mermaid / D2 tab of the inspector (public/try-mermaid/, scripts/gen_try_mermaid.py), on the atoms a pasted diagram turns into. It converts in a worker
    on the page and hands the film to the payload editor, so the film plays in the one preview on the left."""
    if atom_type != "motion_arch":
        return ""
    import hashlib
    src = Path(__file__).resolve().parent / "try_mermaid"
    v = hashlib.sha256(b"".join((src / f).read_bytes() for f in ("try-mermaid.js", "try-mermaid.css", "worker_main.js"))).hexdigest()[:10]   # cache-buster: a changed build is never served from a stale copy
    return ('<section class="insp-panel" id="panel-mermaid" role="tabpanel" aria-labelledby="tab-mermaid" hidden><h2 class="label">Mermaid or D2</h2>'
            f'<link rel="stylesheet" href="/try-mermaid/try-mermaid.css?v={v}">'
            f'<div id="try-mermaid" data-mode="inspector" data-worker="/try-mermaid/convert.worker.js" data-bundle="https://play.a2uicatalog.ai/renderer-bundle?v={_bundle_hash()}" data-noupload="1"></div>'
            f'<script src="/try-mermaid/try-mermaid.js?v={v}" defer></script>'
            # Mounts the first time the panel is shown, however it is shown (click, arrow keys, the "Try it" button, a #mermaid link).
            '<script>window.addEventListener("DOMContentLoaded",function(){var t=document.getElementById("tab-mermaid"),m=document.getElementById("try-mermaid"),p=document.getElementById("panel-mermaid");'
            'function go(){if(!m.classList.contains("tm"))TryMermaid.mount(m,{});}'
            'if(t&&document.querySelector(".inspector.js-tabs")){new MutationObserver(function(){if(!p.hidden)go();}).observe(p,{attributes:true,attributeFilter:["hidden"]});'
            'if(location.hash==="#mermaid")t.click();if(!p.hidden)go();}else{go();}'
            'document.querySelectorAll("[data-open-mermaid]").forEach(function(b){b.addEventListener("click",function(){if(t)t.click();var n=0,f=function(){var a=m.querySelector("textarea");if(a){a.focus();a.select();}else if(n++<40)setTimeout(f,50);};f();if(window.innerWidth<=1000)p.scrollIntoView({block:"start"});});});'
            '})</script></section>')


def atom_hook(atom_type):
    """The one-line pitch and call to action under the title, on atoms whose inspector has the paste window."""
    if atom_type != "motion_arch":
        return ""
    return ('<div class="hook"><p class="hook-lead">Paste a Mermaid flowchart or a D2 diagram and watch it draw itself as a film. '
            'It runs in your browser; nothing is uploaded.</p>'
            '<button type="button" class="hook-btn" data-open-mermaid aria-controls="panel-mermaid">Try it with your diagram <span aria-hidden="true">→</span></button></div>')


def render_page(atom):
    atom_type    = atom.get("type", "")
    desc         = atom.get("description", "")
    compact      = atom.get("compact_description", "")
    display_name = atom_type.replace("_", " ").title()
    preview  = live_preview(atom)
    templates = templates_selector(atom)
    _surfaces = atom.get("surfaces", {}).get("works_on", [])
    # Second JSON-LD block (2026-10-05 SEO pass): the page as a TechArticle about the
    # atom, and the atom itself as a DefinedTerm in the catalog's vocabulary. Not
    # Product/SoftwareApplication: an atom is neither bought nor installed, and
    # Product markup on non-purchasable things is ignored or penalised.
    _atom_url = f"https://a2uicatalog.ai/atoms/{atom_type}/"
    _fields = atom.get("fields") or {}
    _atom_ld = json.dumps({
        "@context": "https://schema.org",
        "@graph": [
            {"@type": "TechArticle", "@id": _atom_url + "#page", "url": _atom_url,
             "headline": f"{display_name}: A2UI atom",
             "description": meta_description(desc or compact),
             "about": {"@id": _atom_url + "#atom"},
             "isPartOf": {"@type": "WebSite", "name": "A2UI Catalog", "url": "https://a2uicatalog.ai/"},
             "inLanguage": "en", "license": "https://opensource.org/licenses/MIT"},
            {"@type": "DefinedTerm", "@id": _atom_url + "#atom", "name": display_name,
             "termCode": atom_type, "description": compact or meta_description(desc),
             "url": _atom_url,
             "inDefinedTermSet": {"@type": "DefinedTermSet", "@id": "https://a2uicatalog.ai/#atoms",
                                  "name": "A2UI Atomic Catalog", "url": "https://a2uicatalog.ai/spec.json"},
             "additionalProperty": [
                 {"@type": "PropertyValue", "name": "works on", "value": ", ".join(_surfaces)},
                 {"@type": "PropertyValue", "name": "fields", "value": ", ".join(sorted(_fields)) if isinstance(_fields, dict) else ""},
                 {"@type": "PropertyValue", "name": "A2UI version", "value": "1.0"},
                 {"@type": "PropertyValue", "name": "JSON Schema", "value": "https://a2uicatalog.ai/catalogue/atoms-json-schema.json"},
                 {"@type": "PropertyValue", "name": "markdown", "value": f"https://a2uicatalog.ai/atoms/{atom_type}.md"},
             ]},
            {"@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "A2UI Catalog", "item": "https://a2uicatalog.ai/"},
                {"@type": "ListItem", "position": 2, "name": "Atoms", "item": "https://a2uicatalog.ai/atoms/"},
                {"@type": "ListItem", "position": 3, "name": display_name, "item": _atom_url}]},
        ]}, ensure_ascii=False).replace("</", "<\\/")
    _gas_only = _surfaces == ["google-apps-script-web"]
    try_btn  = (
        f'<a class="try-btn" href="{make_renderer_url(atom)}" target="_blank" rel="noopener">Try it live →</a>'
    ) if _gas_only else ""
    _export_html = export_row(atom)
    _rd_block = renderer_site.atom_block(RENDERER_MATRIX, atom_type)
    _rd_css = f"<style>\n{renderer_site.ATOM_CSS}\n</style>" if _rd_block else ""

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#5051cf">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>{display_name} — A2UI Atomic Catalog</title>
  <meta name="description" content="{meta_description(desc or compact)}">
  <link rel="canonical" href="https://a2uicatalog.ai/atoms/{atom_type}/">
  <link rel="alternate" type="text/markdown" href="/atoms/{atom_type}.md">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="A2UI Catalog">
  <meta property="og:title" content="{display_name}: A2UI atom">
  <meta property="og:description" content="{meta_description(desc or compact)}">
  <meta property="og:url" content="https://a2uicatalog.ai/atoms/{atom_type}/">
  <meta property="og:image" content="https://a2uicatalog.ai/brand/og-card.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{display_name}: A2UI atom">
  <meta name="twitter:description" content="{meta_description(desc or compact)}">
  <script type="application/ld+json">
  {{
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {{ "@type": "ListItem", "position": 1, "name": "A2UI Catalog", "item": "https://a2uicatalog.ai/" }},
      {{ "@type": "ListItem", "position": 2, "name": "ARD Catalog", "item": "https://a2uicatalog.ai/.well-known/ai-catalog.json" }},
      {{ "@type": "ListItem", "position": 3, "name": {json.dumps(display_name)}, "item": "https://a2uicatalog.ai/atoms/{atom_type}/" }}
    ]
  }}
  </script>
  <script type="application/ld+json">{_atom_ld}</script>
  {SITE_HEAD_JS}
  {PAGE_CSS}
  {ATOM_PAGE_CSS}
  {_rd_css}
</head>
<body>
  {site_header("atoms")}
  <div class="wrap atom-wide">
  <div class="atom-top">
  <nav class="crumb">
    <a href="/">A2UI Catalog</a> /
    <a href="/atoms/">atoms</a> / {atom_type}
  </nav>
  {atom_pager(atom_type)}
  </div>

  <div class="title-row"><h1>{display_name}</h1>{like_button(atom_type, display_name)}{catalog_chip(atom_type, inline=True)}</div>
  {atom_hook(atom_type)}

  <div class="atom-grid">
    <div class="a-preview">{preview or schema_hero(atom)}</div>
    {atom_inspector(atom, _export_html)}
    <div class="a-about">
      <div class="section">
        <div class="label">What it is</div>
        <p class="desc">{desc or compact}</p>
      </div>

      <div class="section">
        <div class="label">Surfaces</div>
        {surface_badges(atom)}
      </div>
{_rd_block}
      {degraded_notes(atom)}

      {templates}
    </div>
  </div>

  {atom_explore(atom_type)}

  <div class="section">
    <div class="label">ARD catalog entry</div>
    <pre tabindex="0"><code>{ard_entry(atom)}</code></pre>
  </div>

  {try_btn}

  <div class="deploy-box">
    <div class="label">Deploy your own Google Apps Script renderer</div>
    <p style="font-size:13px;color:var(--muted);margin:0 0 12px;">The renderer is an open-source Google Apps Script web app. Deploy your own instance in 4 commands — you own the URL, no dependency on the demo endpoint.</p>
    <pre tabindex="0" style="margin:0;font-size:12px;"><code>git clone https://github.com/a2uicatalog/a2ui
cd a2ui/apps-script-surface/gas-wired-renderer
clasp push &amp;&amp; clasp deploy</code></pre>
    <a href="/renderer">Full deploy guide →</a>
  </div>

  <footer>
    <span>A2UI Atomic Catalog · <a href="https://github.com/a2uicatalog/a2ui">github.com/a2uicatalog/a2ui</a> · Maintained by <a href="https://www.linkedin.com/in/curtiskrygier" rel="me author">Curtis Krygier</a></span>
    <span><strong>A2UI is an open protocol (a2ui.org). a2uicatalog.ai is an independent catalogue of components built on it.</strong> Independent, unofficial catalog — not affiliated with, endorsed by, or sponsored by Google, Anthropic or OpenAI. A2UI is Google's protocol; official spec at <a href="https://a2ui.org">a2ui.org</a>. MCP is Anthropic's protocol; Claude, the Claude logo and Anthropic are trademarks of Anthropic PBC. ChatGPT and OpenAI are trademarks of OpenAI, L.L.C. All other marks belong to their respective owners.</span>
    <span>MIT License</span>
  </footer>
  </div>
  {SITE_FOOT_JS}
  {PAGER_JS}
  {LIKES_JS}
  {PREVIEW_JS}
  {FOCUS_JS if 'id="focus-preview"' in preview else ''}
  {INSPECTOR_JS}
  {editor_js()}
  {EXPORT_JS_BLOCK if _export_html else ''}
{_cursor_glow_html()}
</body>
</html>"""


INDEX_CSS = """
<style>""" + SITE_BASE_CSS + """
header.hero{margin-bottom:36px;position:relative}
.halo{position:absolute;inset:-90px 0 auto;height:260px;pointer-events:none;background:radial-gradient(ellipse 55% 100% at 50% 0%,rgba(80,81,207,.10),transparent 70%)}
:root[data-theme="dark"] .halo{background:radial-gradient(ellipse 55% 100% at 50% 0%,rgba(141,152,255,.14),transparent 70%)}
h1{position:relative;font-size:2.6rem;font-weight:800;letter-spacing:-1.5px;margin-bottom:2px;text-wrap:balance}
.tagline{position:relative;font-size:1.15rem;font-weight:700;margin-bottom:6px;letter-spacing:-.01em;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;width:fit-content}
.sub{position:relative;color:var(--muted);font-size:1rem;margin-bottom:14px}
.sub a{color:var(--accent-2-text);text-decoration:none}
.hero-stats{position:relative;display:flex;gap:26px;margin-bottom:22px}
.hero-stats div{font-size:12px;color:var(--muted)}
.hero-stats b{display:block;font-size:19px;font-weight:800;color:var(--text);font-variant-numeric:tabular-nums;letter-spacing:-.3px}
.entry-paths{position:relative;display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:22px}
.entry-path{display:block;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:16px 18px;text-decoration:none;transition:border-color .15s,box-shadow .15s,transform .15s}
.entry-path:hover{border-color:var(--accent);box-shadow:var(--glow);transform:translateY(-1px)}
.entry-kicker{display:block;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);margin-bottom:8px}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.entry-path h2{font-size:15px;font-weight:700;color:var(--text);margin-bottom:4px;letter-spacing:-.1px}
.entry-path p{font-size:12.5px;color:var(--muted);line-height:1.5;margin:0}
.entry-path code{font-family:ui-monospace,'SF Mono',Monaco,monospace;font-size:11.5px;background:var(--code-bg);padding:1px 5px;border-radius:4px}
@media(max-width:760px){.entry-paths{grid-template-columns:1fr}}
.launch-banner{position:relative;display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:var(--accent-soft-bg);border:1px solid var(--border);border-radius:10px;padding:12px 18px;margin-bottom:22px;text-decoration:none;transition:border-color .15s,box-shadow .15s}
.launch-banner:hover{border-color:var(--accent);box-shadow:var(--glow)}
.launch-badge{flex-shrink:0;padding:4px 12px;border-radius:999px;background:var(--accent);color:var(--accent-contrast);font-size:12px;font-weight:800;letter-spacing:.07em;text-transform:uppercase}
.launch-text{flex:1;min-width:200px;font-size:13px;color:var(--text)}
.launch-arrow{flex-shrink:0;font-size:12px;font-weight:700;color:var(--accent)}
.hero-demo{position:relative;display:grid;grid-template-columns:1fr 44px 1fr;align-items:start;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:20px 24px;margin-bottom:22px;box-shadow:var(--shadow)}
.hero-demo-arrow{align-self:center}
.hero-demo-label{font-size:12px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);margin-bottom:10px}
.hero-demo-json{background:var(--code-bg);border:1px solid var(--border);border-radius:8px;padding:14px 16px;font-size:12.5px;line-height:1.55;color:var(--text);overflow-x:auto;font-family:ui-monospace,'SF Mono',Monaco,monospace;margin:0}
.hero-demo-arrow{font-size:24px;color:var(--accent);text-align:center}
.hero-demo-render{min-width:0;background:#fff;border:1px solid var(--border);border-radius:8px;padding:16px 18px;color:#1a1a1a}
.hero-demo-render h2{font-size:1.25rem;margin:0 0 10px;color:#111}
@media(max-width:760px){.hero-demo{grid-template-columns:1fr;gap:8px}.hero-demo-arrow{transform:rotate(90deg);padding:4px 0}}
.showcase-frame{position:relative;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow);overflow:hidden;margin-bottom:22px}
.showcase-bar{display:flex;align-items:center;gap:12px;padding:9px 14px;background:var(--surface-2);border-bottom:1px solid var(--border)}
.showcase-traffic{display:flex;gap:5px}
.showcase-traffic i{width:8px;height:8px;border-radius:50%;background:var(--border-strong);display:block;opacity:.7}
.showcase-label{font-size:11.5px;color:var(--muted);font-family:ui-monospace,'SF Mono',Monaco,monospace}
.showcase-name{color:var(--accent);font-weight:700}
.showcase-stage{position:relative;height:168px;background:#0b0f1a}
.showcase-slide{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:18px;opacity:0;transition:opacity .5s ease;pointer-events:none}
.showcase-slide.active{opacity:1;pointer-events:auto}
.showcase-nav{display:flex;justify-content:center;gap:6px;padding:10px;background:var(--surface)}
.showcase-dot{position:relative;width:6px;height:6px;padding:0;border-radius:50%;border:none;background:var(--border-strong);cursor:pointer;transition:background .15s,transform .15s}
.showcase-dot::after{content:"";position:absolute;inset:-9px}   /* 24px hit area (WCAG 2.2 target size) around the 6px dot */
.showcase-dot.active{background:var(--accent);transform:scale(1.3)}
@media(prefers-reduced-motion:reduce){.showcase-slide{transition:none}}
.spotlight{display:grid;grid-template-columns:280px 1fr;gap:0;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow);overflow:hidden;margin-bottom:32px}
.spotlight-visual{background:#0b0f1a;padding:20px;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden}
.spotlight-visual svg{max-width:100%}
.spotlight-flow{position:absolute;inset:0;opacity:.6;pointer-events:none}
.spotlight-flow>div{height:100%!important;margin:0!important;border-radius:0!important}
.spotlight-stage{position:relative;z-index:1;width:100%;display:flex;align-items:center;justify-content:center}
.spotlight-body{padding:26px 28px}
.spotlight-kicker{font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin-bottom:8px}
.spotlight-kicker .dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--positive);margin-right:7px;box-shadow:0 0 0 3px oklch(58% 0.15 146 / .18)}
.spotlight h2{font-size:1.5rem;font-weight:800;letter-spacing:-.5px;margin:0 0 10px;color:var(--text)}
.spotlight p{font-size:14px;line-height:1.65;color:var(--muted);margin:0 0 12px;max-width:60ch}
.spotlight p strong{color:var(--text)}
.spotlight p code{background:var(--code-bg);border-radius:4px;padding:1px 5px;font-size:12.5px;font-family:ui-monospace,'SF Mono',Monaco,monospace;color:var(--text)}
.spotlight-guardrails{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 18px}
.spotlight-guardrails span{font-size:11.5px;font-weight:600;color:var(--muted);background:var(--surface-2);border:1px solid var(--border);border-radius:999px;padding:5px 11px}
.spotlight-cta{display:inline-flex;align-items:center;gap:8px;padding:10px 18px;background:var(--accent);color:var(--accent-contrast);border-radius:8px;font-size:13.5px;font-weight:700;letter-spacing:.02em}
.spotlight-cta:hover{filter:brightness(1.08);box-shadow:var(--glow);text-decoration:none}
.catalog-explainer{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow);padding:26px 28px;margin-bottom:32px}
.catalog-explainer-kicker{font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin-bottom:8px}
.catalog-explainer h2{margin:0 0 10px;font-size:24px;letter-spacing:-.01em}
.catalog-explainer>p{max-width:72ch;margin:0 0 18px;line-height:1.6}
.catalog-explainer-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px;margin-bottom:16px}
.catalog-explainer-grid h3{font-size:14px;margin:0 0 6px}
.catalog-explainer-grid p{margin:0;font-size:14px;line-height:1.55;opacity:.88}
.catalog-explainer-foot{margin:0;font-size:14px;font-weight:600}
.catalog-explainer code{font-size:.9em}
.spotlight-try{margin-top:18px;padding-top:16px;border-top:1px solid var(--border)}
.spotlight-try-label{display:block;font-size:12.5px;font-weight:600;color:var(--muted);margin-bottom:8px}
.spotlight-try-row{display:flex;gap:8px;flex-wrap:wrap}
.spotlight-try-row input{flex:1;min-width:160px;background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:9px 12px;font-size:13.5px;color:var(--text);outline:none}
.spotlight-try-row input:focus{border-color:var(--accent);box-shadow:var(--glow)}
.spotlight-try-row button{padding:9px 16px;background:var(--text);color:var(--surface);border:none;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap}
.spotlight-try-row button:hover{filter:brightness(1.15)}
.spotlight-try-row button:disabled{opacity:.5;cursor:default}
.spotlight-try-status{min-height:1.4em;margin-top:8px;font-size:12.5px;color:var(--muted)}
@media(max-width:640px){.spotlight{grid-template-columns:1fr}}
.controls{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:28px}
#search{flex:1;min-width:220px;background:var(--surface);border:1px solid var(--border);border-radius:11px;padding:11px 16px;font-size:14px;color:var(--text);outline:none;box-shadow:var(--shadow);transition:border-color .15s,box-shadow .15s}
#search:focus{border-color:var(--accent);box-shadow:var(--glow)}
#search::placeholder{color:var(--muted)}
.filters{display:flex;gap:6px;flex-wrap:wrap}
.filter{font-size:13px;font-weight:650;padding:5px 14px;border-radius:100px;border:1px solid var(--border);background:var(--surface);color:var(--muted);cursor:pointer;letter-spacing:.02em;text-decoration:none;transition:all .15s}
.filter:hover{border-color:var(--border-strong);color:var(--text)}
.filter.active{background:var(--accent-soft-bg);color:var(--accent);border-color:transparent}
.count{font-size:12px;color:var(--muted);margin-left:auto;font-variant-numeric:tabular-nums}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.atom-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;text-decoration:none;display:flex;flex-direction:column;transition:transform .16s ease,border-color .16s,box-shadow .16s;content-visibility:auto;contain-intrinsic-size:auto 240px}
.atom-card:hover{border-color:var(--accent);box-shadow:var(--glow);transform:translateY(-2px)}
.stage{height:104px;overflow:hidden;flex-shrink:0;background:#fff;background-image:radial-gradient(#e9ebf3 1px,transparent 1px);background-size:14px 14px;border-bottom:1px solid var(--border)}
.stage-inner{animation:stagein .25s ease both;width:200%;transform:scale(.5);transform-origin:top left;padding:16px;pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.6;color:#1a1a1a}
.stage-inner *{max-width:100%}
@keyframes stagein{from{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.stage-inner{animation:none}}
.stage-empty{display:grid;place-items:center;align-content:center;gap:8px;padding:10px;text-align:center;background-color:var(--stage-bg,#fff);background-image:linear-gradient(var(--border) 1px,transparent 1px),linear-gradient(90deg,var(--border) 1px,transparent 1px);background-size:18px 18px}
.schema-pill{font-size:11px;font-weight:700;letter-spacing:.02em;color:var(--accent-text);background:var(--accent-soft-bg);border-radius:999px;padding:3px 10px;max-width:100%}
.stage-empty code{font-family:ui-monospace,'SF Mono',Monaco,monospace;font-size:12px;color:var(--text-muted);background:var(--surface-2);border:1px solid var(--border);border-radius:6px;padding:4px 10px}
.card-meta{padding:12px 15px 13px;display:flex;flex-direction:column;flex:1}
.atom-card h3{font-size:13.5px;font-weight:700;color:var(--text);margin-bottom:3px}
.atom-card p{font-size:12px;color:var(--muted);line-height:1.5;margin-bottom:10px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.card-footer{display:flex;justify-content:space-between;align-items:flex-end;gap:6px;margin-top:auto}
.badges{display:flex;flex-wrap:wrap;gap:4px;flex:1;align-items:center}
.badge{font-size:11px;font-weight:650;padding:3px 9px;border-radius:6px}
.bs{background:var(--surface-2);color:var(--muted)}
.bd{background:color-mix(in oklch,var(--warn) 14%,var(--surface));color:color-mix(in oklch,var(--warn) 45%,var(--text))}   /* the warn colour is a mid amber: 2.4:1 as text on its own tint; mixed toward the text colour it passes in both themes */
.bnew{background:var(--accent-soft-bg);color:var(--accent)}
.badge-more{font-size:11px;color:var(--muted);white-space:nowrap}
.origin{font-size:9px;font-weight:700;padding:2px 6px;border-radius:100px;letter-spacing:.06em;white-space:nowrap;flex-shrink:0;background:var(--surface-2);color:var(--muted)}
.hidden{display:none}
</style>
"""

PAUSE_ALL_JS = """<script>
(function(){
  var b = document.getElementById('pause-all'); if (!b) return;
  function set(on){ b.setAttribute('aria-pressed', String(on)); document.documentElement.classList.toggle('motion-paused', on); }
  b.addEventListener('click', function(){ set(b.getAttribute('aria-pressed') !== 'true'); });
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) set(true);
})();
</script>"""

INDEX_JS = """
<script>
const search = document.getElementById('search');
const cards  = Array.from(document.querySelectorAll('.atom-card'));
const counter = document.getElementById('count');
let activeFilter = 'all';

function update() {
  const q = search.value.toLowerCase();
  let shown = 0;
  cards.forEach(c => {
    const matchQ = !q || c.dataset.name.includes(q) || c.dataset.desc.includes(q);
    const matchF = activeFilter === 'all' || c.dataset.surfaces.includes(activeFilter);
    const show = matchQ && matchF;
    c.classList.toggle('hidden', !show);
    if (show) shown++;
  });
  counter.textContent = shown + ' atoms';
}

document.querySelectorAll('.filter').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeFilter = btn.dataset.surface;
    update();
  });
});

search.addEventListener('input', update);

// Card thumbnails (decorative, aria-hidden) load from /atoms/stages.json as a card nears the viewport.
(function () {
  const stages = document.querySelectorAll('.stage[data-stage]');
  if (!stages.length || !('IntersectionObserver' in window)) return;
  let data = null;
  const load = () => data || (data = fetch('/atoms/stages.json').then(r => r.json()).catch(() => ({})));
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      load().then(d => { const h = d[e.target.dataset.stage]; if (h && !e.target.firstChild) e.target.innerHTML = h; });
    });
  }, { rootMargin: '800px 0px' });
  stages.forEach(el => io.observe(el));
  // Fetch the thumbnail file once the page is idle, so the first scroll to the grid finds it already there.
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(load, { timeout: 4000 });
})();

// Pre-fill from ?q= so the homepage's SearchAction (see JSON-LD) is real,
// not just a structured-data claim: a search-engine "site search box" link
// (?q=<term>) actually filters the grid on load, same as typing it in.
(function () {
  const q = new URLSearchParams(location.search).get('q');
  if (q) { search.value = q; update(); }
})();
</script>
"""


# Preview-first cards (v0.3): the hub card renders a MINIATURE of its atom —
# the catalog's own thesis (JSON in, UI out) applied to the browse page.
# Guards (all logged, never silent): script-bearing previews are skipped
# (467 inline scripts on one page), oversized previews are skipped (page
# weight), and skipped atoms fall back to a mono type-chip stage so the grid
# rhythm holds. content-visibility:auto keeps offscreen cards unrendered.
_PREVIEW_MAX_CHARS = 3500
_preview_stats = {"rendered": 0, "no_renderer": 0, "script": 0, "oversize": 0, "error": 0}
# Card thumbnails are decorative (aria-hidden, inert), so they ship in /atoms/stages.json and are filled in as a card nears the viewport
# (INDEX_JS) instead of weighing down the homepage document. The card's own text, link and heading stay in the page.
_STAGES = {}


def _card_label(atom, has_preview):
    """Text alternative for a card thumbnail: what the still shows, from the atom's own one-line description."""
    atom_type = atom.get("type", "")
    name = atom.get("displayName") or atom_type.replace("_", " ").title()
    line = " ".join((atom.get("compact_description") or atom.get("description") or "").split())
    line = re.split(r"(?<=[.!?])\s+", line)[0][:140] if line else ""
    if has_preview:
        return f"Preview of {name}" + (f": {line}" if line else "")
    return f"{name}: no live thumbnail yet, schema card" + (f". {line}" if line else "")


_CARD_CACHE = {}


def card_stage(atom):
    atom_type = atom.get("type", "")
    if atom_type in _CARD_CACHE:
        return _CARD_CACHE[atom_type]
    _CARD_CACHE[atom_type] = out = _card_stage(atom)
    return out


def _card_stage(atom):
    atom_type = atom.get("type", "")
    reason = None
    html = ""
    if atom_type not in _RENDERER_TYPES or _web_renderer is None:
        reason = "no_renderer"
    else:
        block = _EXAMPLE_BLOCKS.get(atom_type) or _aa_example(json.loads(example_payload(atom)))
        try:
            html = _scope_preview_css(_web_renderer.render([block]))
        except Exception:
            reason = "error"
        else:
            low = html.lower()
            if not html.strip():
                reason = "error"
            elif "<script" in low:
                reason = "script"
            elif "<iframe" in low:
                # embeds (YouTube etc.) would fire real network loads per card
                reason = "script"
            elif len(html) > _PREVIEW_MAX_CHARS:
                reason = "oversize"
            elif low.count("<div") != low.count("</div"):
                # unbalanced markup would eat the card's own structure
                reason = "error"
    if reason:
        _preview_stats[reason] += 1
        # Schema card (design pass): the designed fallback for an atom with no thumbnail -- the shape of its payload, and a pill saying where
        # the live preview is. It is a real text alternative, not a blank box.
        return (f'<div class="stage stage-empty schema-card" role="img" aria-label="{_esc_attr(_card_label(atom, False))}">'
                f'<code>{{ "type": "{_esc_attr(atom_type)}", \u2026 }}</code>'
                f'<span class="schema-pill">Schema card \u00b7 open for live preview</span></div>')
    # The whole card is an <a>; nested anchors are illegal HTML and make the
    # parser close the card early (meta spills out unstyled). Previews are
    # pointer-events:none decoration — neutralize links to spans.
    html = re.sub(r"<a\b", "<span", html).replace("</a>", "</span>")
    # Hero-style atoms (article_hero, dark_hero, ...) render a real <h1> when
    # they ARE the page. Here they're 1 of 474 grid cards — demoted so the
    # page keeps exactly one <h1> (same fix, same reason, as live_preview()).
    html = re.sub(r"<h1(\s|>)", r"<div\1", html)
    html = re.sub(r"</h1>", "</div>", html)
    _preview_stats["rendered"] += 1
    # stage-inner is pointer-events:none decoration (see above) — the card's
    # accessible name/description already come from the <h3>/<p> text outside
    # it, so any form controls inside the thumbnail (checkboxes, radios, ...)
    # must not surface to assistive tech as if they were real, actionable
    # controls. Confirmed via audit, 2026-07-31: this is the source of most of
    # a scan's "unlabeled form controls" finding on the homepage.
    _STAGES[atom_type] = f'<div class="stage-inner" aria-hidden="true" inert>{html}</div>'
    return f'<div class="stage" data-stage="{atom_type}" role="img" aria-label="{_esc_attr(_card_label(atom, True))}"></div>'


def _agent_sketchpad_sequence_html(strokes, view_box, caption, delay_ms=1500):
    """Bakes agent_sketchpad as N progressively-growing snapshots (1..len
    strokes) instead of one static render, and sequences them client-side.
    The atom's own rule is that only the LAST stroke in an array animates --
    true to a real agent sending one message per stroke, but a single bake
    of the full array only ever shows one line draw. Each snapshot here is
    still an honest, unmodified render of the atom at that real stroke
    count (exactly what a real N-message stream would have shown at step N)
    -- replayed, not faked. Same technique the terminal_boot showcase slide
    already uses (bake frames, time them with a small script)."""
    import hashlib
    frames = [
        _web_renderer.render([{
            "type": "agent_sketchpad", "viewBox": view_box,
            "label": caption, "strokes": strokes[:n],
        }])
        for n in range(1, len(strokes) + 1)
    ]
    uid = hashlib.md5(caption.encode()).hexdigest()[:6]
    return f'''<div id="sk_{uid}">{frames[0]}</div>
    <script>(function(){{
      var frames={json.dumps(frames)};
      var el=document.getElementById("sk_{uid}");
      var i=1;
      function step(){{
        if(!el||i>=frames.length)return;
        el.innerHTML=frames[i];
        i++;
        setTimeout(step,{delay_ms});
      }}
      function go(){{setTimeout(step,{delay_ms});}}
      if(el&&window.IntersectionObserver){{var io=new IntersectionObserver(function(a){{if(a[0].isIntersecting){{io.disconnect();go();}}}});io.observe(el);}}else{{go();}}
    }})();</script>'''


def _showcase_html(slides):
    """Small browser mockup, cross-fading through hand-picked striking atoms —
    lands above the fold so a first-time visitor sees something impressive
    before they'd ever scroll to the grid. See _SHOWCASE_BLOCKS for selection
    criteria (self-contained only — no document/window-scoped effects)."""
    if not slides:
        return ""
    dots = "".join(
        f'<button class="showcase-dot{" active" if i == 0 else ""}" data-i="{i}" '
        f'aria-label="Show {name}"></button>'
        for i, (name, _) in enumerate(slides)
    )
    def _neutralize(html):
        return re.sub(r"<a\b", "<span", html).replace("</a>", "</span>")

    panes = "".join(
        f'<div class="showcase-slide{" active" if i == 0 else ""}" data-i="{i}">'
        f'{_neutralize(html)}</div>'
        for i, (name, html) in enumerate(slides)
    )
    return f'''<div class="showcase-frame">
      <div class="showcase-bar">
        <span class="showcase-traffic"><i></i><i></i><i></i></span>
        <span class="showcase-label">a2uicatalog.ai/atoms/<b class="showcase-name">{slides[0][0]}</b></span>
      </div>
      <div class="showcase-stage">{panes}</div>
      <div class="showcase-nav">{dots}</div>
    </div>
    <script>(function(){{
      var names={json.dumps([n for n, _ in slides])};
      var slides=document.querySelectorAll(".showcase-slide"),dots=document.querySelectorAll(".showcase-dot"),
          label=document.querySelector(".showcase-name");
      if(!slides.length)return;
      var i=0;
      function show(n){{
        i=n;
        slides.forEach(function(s,k){{s.classList.toggle("active",k===i)}});
        dots.forEach(function(d,k){{d.classList.toggle("active",k===i)}});
        if(label)label.textContent=names[i];
      }}
      dots.forEach(function(d){{d.addEventListener("click",function(){{show(+d.dataset.i)}})}});
      if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches){{
        setInterval(function(){{show((i+1)%slides.length)}},3200);
      }}
    }})();</script>'''


# The catalog's orbit mark, as agent_sketchpad strokes -- geometry lifted
# directly from the header wordmark's inline SVG (.logo-atom, scaled x10 from
# its 24x24 viewBox). One definition, used by both the showcase strip slide
# and the Atom Spotlight section below, so the two can't drift apart.
_ATOM_LOGO_SKETCH_STROKES = [
    {"element": '<ellipse cx="120" cy="120" rx="100" ry="44" transform="rotate(-32 120 120)" stroke="#6366f1" stroke-width="3" fill="none"/>', "label": "first orbit"},
    {"element": '<ellipse cx="120" cy="120" rx="100" ry="44" transform="rotate(32 120 120)" stroke="#a855f7" stroke-width="3" fill="none"/>', "label": "second orbit"},
    {"element": '<circle cx="120" cy="120" r="27" fill="#6366f1"/>', "label": "nucleus"},
    {"element": '<circle cx="32.1" cy="159.8" r="12.5" fill="#a855f7"/>', "label": "electron"},
    {"element": '<ellipse cx="120" cy="120" rx="100" ry="44" transform="rotate(90 120 120)" stroke="#6366f1" stroke-width="3" fill="none" opacity="0.4"/>', "label": "third orbit, drawn live"},
]

_ROBOT_PAINTING_STROKES = [  # real cached agent_sketchpad run, fetched from
    # sketch-demo's Firestore cache (sketch_clipart_cache, project static-hangout-
    # 500821-d3) -- topic "a robot painting a watercolour of a robot painting on a
    # canvas", 13 strokes, verified 2026-09-14 to validate cleanly against THIS repo's
    # own agent_sketchpad allowlist (all 13 survive _validate_sketchpad_element intact,
    # none dropped) before being committed here as a static, self-contained payload --
    # not a live cross-repo fetch at generation time.
    {"element": '<path d="M 20 250 L 380 250" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round" />', "label": 'studio floor line and soft background'},
    {"element": '<path d="M 295 40 L 250 260 M 295 40 L 350 260 M 295 40 L 295 260 M 235 205 L 365 205" stroke="#b45309" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none" />', "label": 'wooden easel stand'},
    {"element": '<rect x="245" y="65" width="100" height="135" rx="3" fill="#ffffff" stroke="#94a3b8" stroke-width="2" />', "label": 'white stretched canvas'},
    {"element": '<path d="M 252 80 Q 280 75 320 82 Q 338 100 335 140 Q 325 185 275 180 Q 250 160 252 80 Z" fill="#e0f2fe" opacity="0.7" />', "label": 'watercolor wash on canvas'},
    {"element": '<g stroke="#3b82f6" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none">\n  \n  <line x1="320" y1="110" x2="305" y2="175" />\n  <line x1="320" y1="110" x2="335" y2="175" />\n  <rect x="305" y="120" width="30" height="40" rx="1" fill="#f8fafc" stroke="#3b82f6" />\n  \n  <rect x="310" y="130" width="8" height="12" rx="1" fill="#93c5fd" />\n  <rect x="319" y="132" width="10" height="15" fill="#fde047" stroke="#3b82f6" stroke-width="1" />\n  \n  <rect x="270" y="130" width="22" height="28" rx="3" fill="#60a5fa" fill-opacity="0.5" />\n  <rect x="273" y="112" width="16" height="14" rx="2" fill="#93c5fd" fill-opacity="0.8" />\n  <line x1="281" y1="112" x2="281" y2="105" />\n  <circle cx="281" cy="104" r="2" fill="#ef4444" stroke="none" />\n  \n  <path d="M 290 138 Q 300 135 308 132" stroke="#2563eb" stroke-width="1.5" />\n  <circle cx="309" cy="132" r="1.5" fill="#ef4444" stroke="none" />\n  \n  <line x1="275" y1="158" x2="275" y2="175" />\n  <line x1="287" y1="158" x2="287" y2="175" />\n</g>', "label": 'mini robot painting on tiny easel on canvas'},
    {"element": '<g opacity="0.65">\n  <circle cx="260" cy="180" r="5" fill="#f43f5e" />\n  <circle cx="263" cy="187" r="2.5" fill="#f43f5e" />\n  <circle cx="330" cy="95" r="4" fill="#38bdf8" />\n  <circle cx="335" cy="170" r="6" fill="#facc15" />\n  <circle cx="295" cy="90" r="3" fill="#a855f7" />\n</g>', "label": 'watercolor paint blobs and drips on canvas'},
    {"element": '<g stroke="#334155" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="#64748b">\n  \n  <line x1="110" y1="200" x2="110" y2="245" stroke-width="6" />\n  <ellipse cx="108" cy="248" rx="14" ry="6" fill="#475569" stroke="#334155" stroke-width="2.5" />\n  \n  <line x1="150" y1="200" x2="150" y2="245" stroke-width="6" />\n  <ellipse cx="152" cy="248" rx="14" ry="6" fill="#475569" stroke="#334155" stroke-width="2.5" />\n</g>', "label": 'robot legs and feet'},
    {"element": '<g>\n  \n  <rect x="85" y="125" width="85" height="80" rx="12" fill="#94a3b8" stroke="#334155" stroke-width="3.5" />\n  \n  <rect x="98" y="138" width="60" height="35" rx="6" fill="#f8fafc" stroke="#334155" stroke-width="2" />\n  <circle cx="113" cy="155" r="8" fill="#38bdf8" />\n  <circle cx="113" cy="155" r="3" fill="#0284c7" />\n  \n  <circle cx="137" cy="150" r="4" fill="#fbbf24" stroke="#d97706" stroke-width="1.5" />\n  <circle cx="148" cy="150" r="4" fill="#34d399" stroke="#059669" stroke-width="1.5" />\n  \n  <line x1="105" y1="188" x2="150" y2="188" stroke="#475569" stroke-width="2.5" stroke-linecap="round" />\n  <line x1="110" y1="194" x2="145" y2="194" stroke="#475569" stroke-width="2.5" stroke-linecap="round" />\n</g>', "label": 'robot torso and body panels'},
    {"element": '<g stroke="#334155" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">\n  \n  <rect x="117" y="112" width="20" height="15" fill="#64748b" />\n  \n  <rect x="95" y="55" width="65" height="58" rx="10" fill="#cbd5e1" />\n  \n  <rect x="88" y="74" width="7" height="16" rx="2" fill="#64748b" />\n  <rect x="160" y="74" width="7" height="16" rx="2" fill="#64748b" />\n  \n  <line x1="127" y1="55" x2="127" y2="35" stroke-width="3" />\n  <circle cx="127" cy="32" r="6" fill="#ef4444" stroke="#b91c1c" stroke-width="2" />\n  \n  <path d="M 92 60 C 95 38 135 32 155 46 C 165 52 165 62 145 62 Z" fill="#e11d48" stroke="#9f1239" stroke-width="2.5" />\n  <circle cx="122" cy="38" r="2.5" fill="#be123c" stroke="none" />\n</g>', "label": 'robot head and artists beret'},
    {"element": '<g>\n  \n  <rect x="105" y="68" width="45" height="30" rx="6" fill="#1e293b" />\n  \n  <circle cx="117" cy="80" r="4.5" fill="#38bdf8" />\n  <circle cx="118.5" cy="78.5" r="1.5" fill="#ffffff" />\n  <circle cx="137" cy="80" r="4.5" fill="#38bdf8" />\n  <circle cx="138.5" cy="78.5" r="1.5" fill="#ffffff" />\n  \n  <path d="M 119 91 Q 127 96 135 91" stroke="#38bdf8" stroke-width="2" fill="none" stroke-linecap="round" />\n</g>', "label": 'robot friendly facial expression'},
    {"element": '<g stroke="#334155" stroke-linecap="round" stroke-linejoin="round">\n  \n  <path d="M 90 145 Q 65 170 85 195" fill="none" stroke-width="5" />\n  \n  <path d="M 82 190 Q 75 195 85 202" fill="none" stroke-width="3" />\n  \n  <path d="M 70 190 C 55 180 50 215 75 220 C 105 225 115 195 95 185 C 85 180 78 185 70 190 Z" fill="#fde68a" stroke="#d97706" stroke-width="2" />\n  \n  <ellipse cx="85" cy="198" rx="3.5" ry="4.5" fill="#94a3b8" stroke="#d97706" stroke-width="1.5" />\n  \n  <circle cx="63" cy="195" r="3.5" fill="#ef4444" stroke="none" />\n  <circle cx="68" cy="208" r="3.5" fill="#3b82f6" stroke="none" />\n  <circle cx="83" cy="214" r="3.5" fill="#10b981" stroke="none" />\n  <circle cx="98" cy="210" r="3.5" fill="#a855f7" stroke="none" />\n  <circle cx="102" cy="195" r="3.5" fill="#f59e0b" stroke="none" />\n</g>', "label": 'left arm and watercolor palette'},
    {"element": '<g stroke-linecap="round" stroke-linejoin="round">\n  \n  <path d="M 165 145 Q 195 130 215 145" fill="none" stroke="#334155" stroke-width="5" />\n  \n  <circle cx="215" cy="145" r="4" fill="#64748b" stroke="#334155" stroke-width="2" />\n  <path d="M 213 141 Q 222 143 225 147" fill="none" stroke="#334155" stroke-width="2.5" />\n  \n  <line x1="205" y1="155" x2="252" y2="135" stroke="#92400e" stroke-width="3" />\n  \n  <line x1="247" y1="137" x2="254" y2="134" stroke="#94a3b8" stroke-width="3.5" />\n  \n  <path d="M 254 134 Q 262 131 267 131" stroke="#3b82f6" stroke-width="3" />\n  \n  <circle cx="268" cy="131" r="2.5" fill="#60a5fa" />\n</g>', "label": 'right arm and paintbrush touching canvas'},
    {"element": '<g>\n  \n  <rect x="200" y="230" width="18" height="22" rx="3" fill="#bae6fd" fill-opacity="0.6" stroke="#0284c7" stroke-width="1.5" />\n  <ellipse cx="209" cy="230" rx="9" ry="3" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5" />\n  <path d="M 203 236 Q 209 238 215 236" stroke="#0369a1" stroke-width="1" fill="none" />\n  \n  <line x1="209" y1="248" x2="218" y2="220" stroke="#78350f" stroke-width="2" stroke-linecap="round" />\n  \n  <ellipse cx="185" cy="254" rx="4" ry="1.5" fill="#3b82f6" opacity="0.7" />\n  <ellipse cx="225" cy="256" rx="5" ry="2" fill="#ef4444" opacity="0.6" />\n  <ellipse cx="270" cy="255" rx="6" ry="2" fill="#eab308" opacity="0.6" />\n  \n  <path d="M 175 65 L 178 72 L 185 75 L 178 78 L 175 85 L 172 78 L 165 75 L 172 72 Z" fill="#facc15" />\n  <path d="M 230 45 L 232 50 L 237 52 L 232 54 L 230 59 L 228 54 L 223 52 L 228 50 Z" fill="#f43f5e" opacity="0.8" />\n</g>', "label": 'water glass and colorful studio splashes'},
]


def _a2ui_catalog_explainer_html(n_renderers):
    """'Under the hood' (home page): answers the generic query head-on. "A2UI catalog" is a term from the A2UI protocol itself (the set of component
    types an agent may use, identified by a catalogId URL), so the phrase is owned by the spec, not by this site. This section connects the two in the
    searcher's own words: what an A2UI catalog is, and that THIS site is one. Every claim below is the real discovery flow (list_catalogs ->
    get_catalog -> render_surface, required_catalogs for the reverse lookup) and the real file layout (atoms/atom-packs.yaml -> /catalogue/<slug>.json
    + /catalogue/index.json)."""
    return '''<section class="band" id="what-is-an-a2ui-catalog" data-section="under-the-hood" aria-labelledby="catalog-explainer-h">
      <div class="shell">
        <span class="eyebrow">Under the hood</span>
        <h2 id="catalog-explainer-h">What is an A2UI catalog?</h2>
        <p>In the A2UI protocol, a <strong>catalog</strong> is the set of component types an agent is allowed to
        use, identified by a <code>catalogId</code> URL. An agent doesn't invent UI: it composes from the
        catalog it has been given. This site is exactly that, the <strong>A2UI Atomic Catalog</strong>, an
        independent, open catalog of typed atoms published as plain JSON any agent can resolve.</p>
        <div class="hood-grid">
          <div>
            <h3>One base catalog, many extensions</h3>
            <p><code>a2ui-atoms-v1</code> is always resolved: structure, text, inputs, actions, wired state.
            Extension catalogs (charts, booking, effects, editorial, ops&hellip;) each declare a
            <em>when-to-use</em>, so an agent picks by need, not by recall.</p>
          </div>
          <div>
            <h3>Discovered, not memorized</h3>
            <p>Over MCP: <code>list_catalogs</code> &rarr; <code>get_catalog</code> &rarr; <code>render_surface</code>.
            In the other direction, <code>required_catalogs</code> tells you which catalogs a payload depends on.
            Atoms are never registered as individual tools.</p>
          </div>
          <div>
            <h3>Plain files, real URLs</h3>
            <p>Every catalog is a JSON file under <a href="/catalogue/index.json"><code>/catalogue/</code></a>,
            and the index lists them all with their when-to-use text. The same catalog IDs work on the web,
            in MCP Apps, in Google Chat and in Apps Script.</p>
          </div>
        </div>
        <p class="hood-foot"><a class="text-link" href="/catalogue/index.json">Read the catalog index &rarr;</a>
        <a class="text-link" href="/surfaces/mcp-apps">Use it over MCP &rarr;</a></p>
      </div>
    </section>'''


def _atom_spotlight_html(n_atoms):
    """The live atom spotlight, restyled for the home redesign (2026-11-20): the real cached agent_sketchpad run and the 'describe something to draw'
    form keep their behaviour and script; the long explanation of the safety rules sits in a closed <details>.
    The safety copy is not marketing prose invented for this section -- every number and claim here is read directly off
    _validate_sketchpad_element / _SKETCHPAD_ALLOWED_TAGS / _SKETCHPAD_ALLOWED_ATTRS / _SKETCHPAD_SAFE_VALUE in renderers/web_article.py, so a change
    to that validator that isn't reflected here would make this section wrong, not just stale -- check it stayed true if those change.
    The dark ground is plain CSS (the old page ran a live flow_field canvas behind the strokes; dropped: it never stopped moving)."""
    visual = _agent_sketchpad_sequence_html(
        _ROBOT_PAINTING_STROKES, "0 0 400 300", "", delay_ms=550)
    n_strokes = len(_ROBOT_PAINTING_STROKES)
    return f'''<section class="band" data-section="spotlight" aria-labelledby="spot-h2">
      <div class="shell">
        <div class="card spot-card">
          <div class="spot-text">
            <span class="eyebrow"><span class="teal-dot" aria-hidden="true"></span>Atom spotlight</span>
            <h2 id="spot-h2">Give your agent a paintbrush</h2>
            <p><code>agent_sketchpad</code> lets a tool-calling agent draw with an ordered list of SVG strokes, one
            update per shape. The drawing next to this text is a real, cached run of a live sketch agent: all
            {n_strokes} strokes, replayed as the agent sent them, from the prompt <em>&ldquo;a robot painting a
            watercolour of a robot painting on a canvas&rdquo;</em>.</p>
            <details class="spot-details">
              <summary>How the drawing stays safe</summary>
              <p><strong>Creative freedom inside a fence it can't climb.</strong> Every stroke is parsed with a real XML
              parser and re-validated server-side before it's embedded, never trusted as a string just
              because the agent already checked its own output. A fixed allowlist: 8 SVG element types and 24 attributes,
              no others accepted, so no <code>onclick</code> and no event handlers of any kind. Attribute values are
              restricted to a safe character class with no colon, which rules out <code>javascript:</code> and every
              other URI-scheme trick in one move. Malformed or disallowed elements are skipped with a warning, not a
              crash. A canvas holds at most 250 elements, so nothing pathological gets embedded either.</p>
              <ul class="spot-pills">
                <li>Real XML parser, not regex</li>
                <li>8-tag, 24-attribute allowlist</li>
                <li>No colon in values, so no javascript:</li>
                <li>250-element cap</li>
                <li>Fails safe, not loud</li>
              </ul>
            </details>
            <div class="spotlight-try">
              <label for="sketch-demo-prompt" class="spotlight-try-label">Or try it yourself: describe something to draw</label>
              <div class="spotlight-try-row">
                <input type="text" id="sketch-demo-prompt" maxlength="150" placeholder="a cat wearing sunglasses" autocomplete="off">
                <button type="button" id="sketch-demo-submit">Draw it</button>
              </div>
              <div class="spotlight-try-status" id="sketch-demo-status" aria-live="polite"></div>
            </div>
            <p class="spot-links"><a class="text-link" href="/atoms/agent_sketchpad/">See the atom &rarr;</a>
            <a class="text-link" href="/atoms/">Search all {n_atoms} atoms &rarr;</a></p>
          </div>
          <div class="spot-visual"><div class="spotlight-stage" id="spotlight-stage">{visual}</div></div>
        </div>
      </div>
    </section>
    <script>(function(){{
      var btn = document.getElementById('sketch-demo-submit');
      var input = document.getElementById('sketch-demo-prompt');
      var status = document.getElementById('sketch-demo-status');
      var visual = document.getElementById('spotlight-stage');
      if (!btn || !input || !status || !visual) return;
      var fallbackHtml = visual.innerHTML;   // the baked robot-painting default, restored on failure

      function playFrames(frames, delayMs) {{
        var host = document.createElement('div');
        visual.innerHTML = '';
        visual.appendChild(host);
        var i = 0;
        function step() {{
          if (i >= frames.length) return;
          host.innerHTML = frames[i];
          i++;
          setTimeout(step, delayMs);
        }}
        step();
      }}

      function submit() {{
        var prompt = input.value.trim();
        if (!prompt) return;
        btn.disabled = true;
        status.textContent = 'Drawing…';
        fetch('/api/sketch-demo', {{
          method: 'POST',
          headers: {{'Content-Type': 'application/json'}},
          body: JSON.stringify({{prompt: prompt}}),
        }})
          .then(function (res) {{ return res.json().then(function (data) {{ return {{res: res, data: data}}; }}); }})
          .then(function (r) {{
            if (!r.res.ok || !r.data.ok) {{
              status.textContent = r.data.error || "today's live demos are used up — here's a real one:";
              visual.innerHTML = fallbackHtml;
              return;
            }}
            status.textContent = 'Drew: “' + r.data.prompt + '”';
            playFrames(r.data.frames, 550);
          }})
          .catch(function () {{
            status.textContent = "couldn't reach the demo — here's a real one:";
            visual.innerHTML = fallbackHtml;
          }})
          .finally(function () {{ btn.disabled = false; }});
      }}
      btn.addEventListener('click', submit);
      input.addEventListener('keydown', function (e) {{ if (e.key === 'Enter') submit(); }});
    }})();</script>'''


# ─── homepage film (2026-10-01): four stable-atom motion_timeline films (wide/tall x light/dark), rendered at build time ───────
# The film JSON in landing/ is plain catalogue data (only stable atoms; tests/test_landing_film.py holds that). The page shows
# the wide one from 760px and the tall one below, in the visitor's theme; Replay/Skip drive the film's own seek()/play().
LANDING_FILM_CSS = r'''<link rel="preload" as="image" href="/brand/film-poster-wide-light.webp" media="(min-width:760px)" fetchpriority="high">
<link rel="preload" as="image" href="/brand/film-poster-tall-light.webp" media="(max-width:759px)" fetchpriority="high">
<style id="film-hero-css">
.film-hero{position:relative;background:var(--bg,#f6f9fd);overflow:hidden}
.film-hero .mf{display:none;position:relative;margin:0 auto;width:100%}
/* Poster still (frame at 2.5 s of each film, scripts/film_posters.mjs): painted first, faded out once the film is running. A CSS background,
   so only the variant on screen is ever fetched. */
.film-hero .mf::before{content:"";position:absolute;inset:0;z-index:4;pointer-events:none;background:var(--poster) center/cover no-repeat;transition:opacity .5s ease}
.film-hero.film-live .mf::before{opacity:0}
.film-hero .mf-wide.mf-light{--poster:url(/brand/film-poster-wide-light.webp)}
.film-hero .mf-wide.mf-dark{--poster:url(/brand/film-poster-wide-dark.webp)}
.film-hero .mf-tall.mf-light{--poster:url(/brand/film-poster-tall-light.webp)}
.film-hero .mf-tall.mf-dark{--poster:url(/brand/film-poster-tall-dark.webp)}
.film-hero .mf-wide{max-width:calc((100vh - 60px)*16/9)}
.film-hero .mf-tall{max-width:calc((100vh - 60px)*9/16)}
.film-hero .mt-root{margin:0!important}
.film-hero .mt-vp{border-radius:0!important;border:0!important}
@media(min-width:760px){:root:not([data-theme="dark"]) .film-hero .mf-wide.mf-light,:root[data-theme="dark"] .film-hero .mf-wide.mf-dark{display:block}}
@media(max-width:759px){:root:not([data-theme="dark"]) .film-hero .mf-tall.mf-light,:root[data-theme="dark"] .film-hero .mf-tall.mf-dark{display:block}}
.film-ui{position:absolute;right:16px;top:14px;display:flex;gap:8px;z-index:5}
.film-ui button{font:600 12px/1 var(--font,system-ui);color:var(--text-muted,#515963);background:var(--surface,#fff);border:1px solid var(--border,#d9dfe8);border-radius:999px;padding:7px 12px;cursor:pointer;opacity:.85}
.film-ui button:hover{opacity:1}
.film-cue{display:flex;justify-content:center;padding:0 0 18px;opacity:0;animation:filmcue .8s ease 22s forwards}
.film-cue button{font:600 13px/1 var(--font,system-ui);color:var(--accent,#6267e7);background:none;border:0;cursor:pointer;padding:10px 14px}
@keyframes filmcue{to{opacity:1}}
@media(prefers-reduced-motion:reduce){.film-cue{animation:none;opacity:1}}
</style>'''

LANDING_FILM_JS = r'''<script id="film-hero-js">(function(){var h=document.querySelector(".film-hero");if(!h)return;
/* The four variants (wide/tall x light/dark) ship their scripts inert (type=text/plain). Only the variant on screen is started, after first
   paint; the others start when a resize or a theme change brings them into view. */
function arm(){var v=h.querySelectorAll(".mf");for(var i=0;i<v.length;i++){if(!v[i].offsetParent)continue;var s=v[i].querySelectorAll("script[data-film-js]");
for(var j=0;j<s.length;j++){var n=document.createElement("script");n.text=s[j].textContent;s[j].parentNode.replaceChild(n,s[j]);}}}
function live(){arm();requestAnimationFrame(function(){requestAnimationFrame(function(){h.classList.add("film-live");});});}
(window.requestIdleCallback||function(f){setTimeout(f,0);})(live,{timeout:600});
window.addEventListener("resize",arm);if(window.MutationObserver)new MutationObserver(arm).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
function cur(){var v=h.querySelectorAll(".mf");for(var i=0;i<v.length;i++){if(v[i].offsetParent){var r=v[i].querySelector(".mt-root");return r&&window.__a2uiMotion&&window.__a2uiMotion[r.id.slice(3)];}}}
h.addEventListener("click",function(e){var b=e.target.closest("[data-film]");if(!b)return;var k=b.getAttribute("data-film");
if(k==="more"){var m=document.querySelector("main");if(m)m.scrollIntoView({behavior:"smooth"});return;}
var f=cur();if(!f)return;if(k==="skip"){f.pause();f.seek(f.dur);}else{f.seek(0);f.play();}});})();</script>'''

# The small version for the What is A2UI? page (2026-11-19, owner: smaller, below the other explainer film, no autoplay): the same four films and
# posters, capped at 640 px (360 px for the tall one), no preload hints, and the scripts stay inert until Play is pressed (the poster is the cover).
LANDING_FILM_STYLE = LANDING_FILM_CSS[LANDING_FILM_CSS.index('<style id="film-hero-css">'):].replace('</style>', """.film-hero-sm{max-width:640px;margin:0 auto;border:1px solid var(--border,#d9dfe8);border-radius:12px}
.film-hero-sm .mf-wide{max-width:640px}
.film-hero-sm .mf-tall{max-width:360px}
.film-hero-sm .film-ui{top:auto;bottom:12px;right:12px}
.pillar-film-intro{margin:2rem 0}
.pillar-film-intro figcaption{margin:10px 0 0;font-size:.86rem;color:var(--text-muted,#515963);text-align:center}
</style>""")
LANDING_FILM_INTRO_JS = r'''<script id="film-intro-js">(function(){var h=document.querySelector(".film-hero-sm");if(!h)return;
function arm(){var v=h.querySelectorAll(".mf");for(var i=0;i<v.length;i++){if(!v[i].offsetParent)continue;var s=v[i].querySelectorAll("script[data-film-js]");
for(var j=0;j<s.length;j++){var n=document.createElement("script");n.text=s[j].textContent;s[j].parentNode.replaceChild(n,s[j]);}}}
function cur(){var v=h.querySelectorAll(".mf");for(var i=0;i<v.length;i++){if(v[i].offsetParent){var r=v[i].querySelector(".mt-root");return r&&window.__a2uiMotion&&window.__a2uiMotion[r.id.slice(3)];}}}
h.addEventListener("click",function(e){var b=e.target.closest("[data-film]");if(!b)return;arm();h.classList.add("film-live");var f=cur();if(f){f.seek(0);f.play();}b.textContent="Replay";});
window.addEventListener("resize",function(){if(h.classList.contains("film-live"))arm();});})();</script>'''


def _film_exact_total(node, total):
    """The landing film is built in the private repo with a typed "500+" in its stat card and the code lines above it.
    Replace that figure with the exact published total at render time, so the page never shows an approximation
    (build_landing.mjs reads the catalogue itself once that fix is in; until then this keeps the page right)."""
    if isinstance(node, dict):
        return {k: _film_exact_total(v, total) for k, v in node.items()}
    if isinstance(node, list):
        return [_film_exact_total(v, total) for v in node]
    if isinstance(node, str):
        return node.replace("500+", str(total)) if node in ("500+", '  "value": "500+"') else node
    return node


def render_landing_film(total, compact=False):
    """compact=True is the small What is A2UI? version: autoplay is false in a copy of each block, there is one Play button, no front-page cue."""
    def film(aspect, theme):
        d = json.loads((ROOT / "landing" / f"film-{aspect}-{theme}.json").read_text())
        d = _film_exact_total(d, total)
        block = dict(d["blocks"][0])
        if compact: block["autoplay"] = False
        html = _web_renderer._RENDERERS["motion_timeline"](block).replace("<script>", '<script type="text/plain" data-film-js>')
        return f'<div class="mf mf-{aspect} mf-{theme}">' + html + "</div>"
    if compact:
        return ('<section class="film-hero film-hero-sm" aria-label="A2UI Catalog introduction film">'
                + "".join(film(a, t) for a in ("wide", "tall") for t in ("light", "dark"))
                + '<div class="film-ui"><button type="button" data-film="play">Play the film</button></div></section>')
    return ('<section class="film-hero" aria-label="A2UI Catalog introduction">'
            + "".join(film(a, t) for a in ("wide", "tall") for t in ("light", "dark"))
            + '<div class="film-ui"><button type="button" data-film="replay">Replay</button><button type="button" data-film="skip">Skip</button></div>'
            + '<div class="film-cue"><button type="button" data-film="more">Explore the catalog &darr;</button></div></section>')


# ─── home page redesign (2026-11-20, round-2 design 2, solid title) ───────────────────────────────────────────────────────────────────────
# The numbers on the page (atoms, surfaces, renderers, spec version) come from data, never typed. The specimen tiles and the hero payload use
# only atoms the catalog has and fields those atoms declare; _home_check() fails the build, with a message, if either stops being true.
A2UI_SPEC_VERSION = "v1.0.0"        # the A2UI spec version the catalog targets (the catalogue document carries protocolVersion "1.0"); one constant, not per page
HOME_LATEST_POST = ROOT / "data" / "latest-post.json"   # optional: {"title", "slug", "date": "YYYY-MM-DD", "pin_label"?}

# The hero payload: a real gauge_sla block. The drawing next to it is computed from these values.
HOME_HERO_PAYLOAD = {"type": "gauge_sla", "title": "Coverage", "value": 87, "max_value": 100, "unit": "%", "label": "Last 30 days"}

# The specimen sheet, in order: (atom type, the fields the drawing is made from). Illustrations of what an agent composes, not live renders.
HOME_TILES = [
    ("stat_card", {"value": "1,234", "label": "Active agents", "delta": "+4.2%", "is_up": True}),
    ("gauge_sla", {"title": "Coverage", "value": 87, "max_value": 100, "unit": "%"}),
    ("segmented_control", {"options": [{"label": "List", "value": "list"}, {"label": "Grid", "value": "grid"}, {"label": "Diff", "value": "diff"}], "selected_value": "list"}),
    ("sparkline", {"data": [10, 16, 13, 24, 30]}),
    ("progress_ring", {"value": 74}),
    ("timeline", {"events": [{"date": "1", "label": "Query"}, {"date": "2", "label": "Compose"}, {"date": "3", "label": "Render"}]}),
    ("stepper", {"steps": ["Query", "Compose", "Render"], "active_index": 2}),
    ("alert_banner", {"text": "Check schema fields", "variant": "warning"}),
]


def _home_check(atoms, tiles=None, payload=None):
    """Fail the build, with a clear message, when the home page names an atom that does not exist or a field that atom does not declare."""
    tiles = HOME_TILES if tiles is None else tiles
    payload = HOME_HERO_PAYLOAD if payload is None else payload
    declared = {a.get("type"): set((a.get("fields") or {}).keys()) for a in atoms}
    uses = [(t, set(f)) for t, f in tiles] + [(payload.get("type"), set(payload) - {"type"})]
    missing = sorted({t for t, _ in uses if t not in declared})
    if missing:
        raise SystemExit("home page: these atoms are named in the specimen sheet or the hero payload but are not in the catalog: "
                         + ", ".join(map(str, missing)) + ". Change HOME_TILES / HOME_HERO_PAYLOAD in scripts/generate_atom_pages.py.")
    bad = [f"{t}.{x}" for t, fs in uses for x in sorted(fs - declared[t])]
    if bad:
        raise SystemExit("home page: these fields are not declared by their atom: " + ", ".join(bad)
                         + ". Change HOME_TILES / HOME_HERO_PAYLOAD in scripts/generate_atom_pages.py.")


def _home_renderers():
    """[(id, name)] of the renderers the site shows on /renderers/, in the matrix's order."""
    if not RENDERER_MATRIX or not RENDERER_MATRIX.get("renderers"):
        raise SystemExit("home page: public/catalogue/renderer-matrix-v1.json is missing; the renderer chips and count come from it")
    return [(rid, r["name"]) for rid, r in RENDERER_MATRIX["renderers"].items()]


def _home_surface_count(atoms):
    """Distinct surface ids in public/spec.json (the helper gen_atom_count.py uses, so the README, the badges and this page agree). Falls back to the
    atoms of this build when spec.json is not there yet (a first build)."""
    if (ROOT / "public" / "spec.json").exists():
        spec_ = _ilu.spec_from_file_location("gen_atom_count", Path(__file__).parent / "gen_atom_count.py")
        mod = _ilu.module_from_spec(spec_)
        spec_.loader.exec_module(mod)
        return mod.surface_count()
    return len({s for a in atoms for s in ((a.get("surfaces") or {}).get("works_on") or [])})


BLOG_SITEMAP = "https://a2uicatalog.ai/blog/sitemap.xml"


def _fetch(url):
    import urllib.request
    req = urllib.request.Request(url, headers={"User-Agent": "a2uicatalog-build"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode("utf-8")


def _live_latest_post(fetch=_fetch):
    """{"title", "slug", "date"} of the highest-numbered post on the live blog, or None if it cannot be read."""
    try:
        posts = re.findall(r"<loc>[^<]*?/blog/((\d{3})-[a-z0-9-]+)/?</loc>\s*<lastmod>(\d{4}-\d{2}-\d{2})", fetch(BLOG_SITEMAP))
        slug, _, date = max(posts, key=lambda p: int(p[1]))
        title = re.search(r"<h1[^>]*>(.*?)</h1>", fetch(f"https://a2uicatalog.ai/blog/{slug}/"), re.S).group(1)
        title = html.unescape(re.sub(r"<[^>]+>", "", title)).strip()
        return {"title": title, "slug": slug, "date": date} if title else None
    except Exception as e:  # the build must not fail because the blog is unreachable
        print(f"home page: live blog not read ({e}); using data/latest-post.json")
        return None


def _home_latest_pill(path=None):
    """The pill above the hero eyebrow. With data/latest-post.json (title, slug, date, optional pin_label): '<title> · <date>' linking to
    /blog/<slug>, the tag showing pin_label (default LATEST). Without it: the standing pill for the What is A2UI? guide."""
    path = HOME_LATEST_POST if path is None else Path(path)
    tag, text, href = "NEW", "What is A2UI? A plain-English guide, with an introduction film", "/what-is-a2ui/"
    if path.exists():
        d = json.loads(path.read_text(encoding="utf-8"))
        # The deploy asks the live blog for anything newer than the file. A pinned post (pin_label) always wins.
        if os.environ.get("A2UI_LIVE_LATEST") == "1" and not d.get("pin_label"):
            live = _live_latest_post()
            if live and live["slug"][:3] > str(d.get("slug", ""))[:3]:
                d = live
        title, slug, date = d.get("title"), d.get("slug"), d.get("date")
        if not (isinstance(title, str) and title.strip() and isinstance(slug, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", slug)
                and isinstance(date, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", date)):
            raise SystemExit(f"home page: {path} needs title, slug (letters, digits, . _ -) and date (YYYY-MM-DD)")
        tag = str(d.get("pin_label") or "LATEST")
        text, href = f"{title.strip()} · {date}", f"/blog/{slug}"
    return (f'<a class="announce" href="{html.escape(href, quote=True)}"><span class="announce-tag">{html.escape(tag)}</span>'
            f'<span class="announce-text">{html.escape(text)}</span><span class="announce-go" aria-hidden="true">&rarr;</span></a>')


def _gauge_arc(value, max_value, cx, cy, r):
    """The end point of a half-circle gauge arc (left to right over the top) filled to value/max_value."""
    import math
    f = max(0.0, min(1.0, float(value) / float(max_value)))
    return cx - r * math.cos(math.pi * f), cy - r * math.sin(math.pi * f)


def _gauge_svg(f, w, h, cx, cy, r, sw, fs, ty, cls=""):
    x, y = _gauge_arc(f["value"], f["max_value"], cx, cy, r)
    shown = f"{f['value']:g}{f.get('unit') or ''}"
    return (f'<svg{cls} width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img"><title>Illustration of a gauge_sla atom showing {html.escape(shown)}</title>'
            f'<path d="M {cx - r} {cy} A {r} {r} 0 0 1 {cx + r} {cy}" fill="none" stroke="var(--border-strong)" stroke-width="{sw}" stroke-linecap="round"/>'
            f'<path d="M {cx - r} {cy} A {r} {r} 0 0 1 {x:.1f} {y:.1f}" fill="none" stroke="var(--accent)" stroke-width="{sw}" stroke-linecap="round"/>'
            f'<text x="{cx}" y="{ty}" text-anchor="middle" fill="var(--text)" font-size="{fs}" font-weight="800" font-family="ui-monospace, monospace">{html.escape(shown)}</text></svg>')


def _tile_stage(atom, f):
    E = html.escape
    if atom == "stat_card":
        dot = "dot-pos" if f.get("is_up") else "dot-neg"
        return (f'<span class="kpi-num">{E(f["value"])}</span><span class="kpi-sub">{E(f["label"])}</span>'
                f'<span class="kpi-pill"><span class="{dot}" aria-hidden="true"></span>{E(f["delta"])}</span>'), ""
    if atom == "gauge_sla":
        return _gauge_svg(f, 130, 74, 65, 62, 50, 10, 17, 58, ' class="ui-svg"'), ""
    if atom == "segmented_control":
        items = "".join(f'<span class="seg-item{" seg-active" if o["value"] == f["selected_value"] else ""}">{E(o["label"])}</span>' for o in f["options"])
        sel = next(o["label"] for o in f["options"] if o["value"] == f["selected_value"])
        return (f'<div class="seg-bar" role="img" aria-label="Segmented control with {E(sel)} selected" style="grid-template-columns:repeat({len(f["options"])},1fr)">{items}</div>'), ""
    if atom == "sparkline":
        d = f["data"]
        lo, hi = min(d), max(d)
        xs = [10 + i * (108 / (len(d) - 1)) for i in range(len(d))]
        ys = [50 - 38 * ((v - lo) / ((hi - lo) or 1)) for v in d]
        pts = " ".join(f"{x:.0f},{y:.0f}" for x, y in zip(xs, ys))
        return ('<svg class="ui-svg" viewBox="0 0 130 68" role="img"><title>Illustration of sparkline showing rising values</title>'
                '<line x1="8" y1="58" x2="122" y2="58" stroke="var(--border)" stroke-width="1.5"/>'
                f'<polyline fill="none" stroke="var(--accent-2)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" points="{pts}"/>'
                f'<circle cx="{xs[-1]:.0f}" cy="{ys[-1]:.0f}" r="4.5" fill="var(--accent-2)"/></svg>'), ""
    if atom == "progress_ring":
        c = 2 * 3.14159265 * 30
        return ('<svg width="78" height="78" viewBox="0 0 78 78" role="img">'
                f'<title>Illustration of progress_ring at {f["value"]:g} percent</title>'
                '<circle cx="39" cy="39" r="30" fill="none" stroke="var(--border)" stroke-width="8"/>'
                f'<circle cx="39" cy="39" r="30" fill="none" stroke="var(--accent)" stroke-width="8" stroke-dasharray="{c * f["value"] / 100:.0f} {c:.0f}" stroke-linecap="round" transform="rotate(-90 39 39)"/>'
                f'<text x="39" y="44" text-anchor="middle" fill="var(--text)" font-size="15" font-weight="800" font-family="ui-monospace, monospace">{f["value"]:g}%</text></svg>'), ""
    if atom == "timeline":
        return '<div class="mini-timeline">' + "".join(f'<div>{E(e["date"])}. {E(e["label"])}</div>' for e in f["events"]) + "</div>", " tile-stage--left"
    if atom == "stepper":
        n, act = len(f["steps"]), f["active_index"]
        parts = []
        for i, name in enumerate(f["steps"]):
            if i:
                parts.append(f'<span class="step-line{" step-line-done" if i <= act else ""}" aria-hidden="true"></span>')
            parts.append(f'<span class="step-dot{" step-done" if i < act else ""}">{i + 1}</span>')
        return (f'<div class="step-list" role="img" aria-label="Step {act + 1} of {n}: {E(f["steps"][act])}; the steps before it are done">' + "".join(parts) + "</div>"), ""
    if atom == "alert_banner":
        word = {"info": "Info", "success": "Success", "warning": "Warning", "critical": "Critical"}[f["variant"]]
        return f'<div class="mini-alert mini-alert-{f["variant"]}"><strong>{word}:</strong> {E(f["text"])}</div>', " tile-stage--left"
    raise SystemExit(f"home page: no drawing for the specimen atom {atom!r}")


def _home_tiles_html():
    out = []
    for i, (atom, f) in enumerate(HOME_TILES, 1):
        body, extra = _tile_stage(atom, f)
        name = atom.replace("_", "_<wbr>")
        out.append(f'<article class="card tile" data-atom="{atom}"><div class="tile-stage{extra}">{body}</div>'
                   f'<div class="tile-foot"><span class="tile-name">{name}</span><span class="tile-num">{i:02d}</span></div></article>')
    return "\n          ".join(out)


HOME_CSS = """
.home{--font-mono:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;overflow-x:clip}
.skip-link{position:absolute;left:.75rem;top:-100px;z-index:200;background:var(--accent);color:var(--accent-contrast);padding:.75rem 1rem;min-height:44px;min-width:44px;border-radius:var(--radius);font-weight:700;text-decoration:none}
.skip-link:focus{top:.75rem}
.home a{color:var(--accent-text);text-underline-offset:.2em}
.home .shell{width:100%;max-width:1140px;margin:0 auto;padding:0 1rem}
.home h1,.home h2,.home h3{margin:0 0 .7rem;line-height:1.15;color:var(--text)}
.home h1{font-size:clamp(2.1rem,5.2vw,3.35rem);font-weight:800;letter-spacing:-.03em;max-width:17ch}
.home .h1-accent{color:var(--accent-text)}
.home h2{font-size:clamp(1.375rem,2.8vw,1.85rem);font-weight:700;letter-spacing:-.02em;max-width:28ch}
.home h3{font-size:1.125rem;font-weight:700}
.home p{margin:0 0 1rem;font-size:1rem;max-width:64ch;color:var(--text-2)}
.home code{font-family:var(--font-mono);font-size:.9em;background:var(--code-bg);border-radius:4px;padding:1px 5px;color:var(--text)}
.home .eyebrow{font-family:var(--font-mono);font-size:.8125rem;text-transform:uppercase;letter-spacing:.06em;color:var(--accent-text);font-weight:700;display:inline-flex;align-items:center;gap:.45rem;margin-bottom:.6rem}
.home .teal-dot{width:9px;height:9px;border-radius:999px;background:var(--accent-2);display:inline-block;flex-shrink:0}
.home .card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow)}
.home .announce{min-height:44px;margin:0 0 1rem;font-size:.875rem}
.home .announce-tag{color:var(--accent-contrast);font-size:.75rem}
.home .announce-text{color:var(--text)}
.home .announce-go{color:var(--accent-text)}
.hero-wrap{padding:2rem 0 1.75rem}
.hero-grid{display:grid;grid-template-columns:1fr;gap:1.75rem;align-items:center}
@media(min-width:920px){.hero-grid{grid-template-columns:1.08fr .92fr;gap:2.5rem}}
.hero-grid>*{min-width:0}
.home .tagline{font-size:1.125rem;font-weight:600;color:var(--text);margin-bottom:.85rem;background:none;-webkit-background-clip:border-box;background-clip:border-box;width:auto;letter-spacing:0}
.home .renderers{margin:0 0 .6rem}
.home .renderers-label{display:block;font-family:var(--font-mono);font-size:.8125rem;text-transform:uppercase;letter-spacing:.06em;font-weight:700;color:var(--text-muted);margin-bottom:.4rem}
.home .renderers-label a{color:var(--text-muted);display:inline-flex;align-items:center;min-height:44px}
.home .chips{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:.4rem}
.home .chips li{font-family:var(--font-mono);font-size:.8125rem;font-weight:600;padding:.2rem .5rem;border-radius:999px;background:var(--surface);border:1px solid var(--border-strong);color:var(--text)}
.home .plus{display:flex;align-items:flex-start;gap:.5rem;margin:0 0 .25rem;color:var(--text-2)}
.home .plus .teal-dot{margin-top:.5rem}
.home .plus strong{color:var(--accent-2-text)}
.home .btn-group{display:flex;flex-wrap:wrap;gap:.75rem;margin-top:1.25rem}
.home .btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:.7rem 1.25rem;border-radius:var(--radius);font-size:1rem;font-weight:600;text-decoration:none;border:1px solid transparent;transition:background-color .14s ease,border-color .14s ease,color .14s ease}
.home .btn-fill,.home .btn-fill:visited{background:var(--accent);color:var(--accent-contrast)}
.home .btn-fill:hover{opacity:.92}
.home .btn-line,.home .btn-line:visited{background:var(--surface);color:var(--text);border-color:var(--border-strong)}
.home .btn-line:hover{border-color:var(--accent);background:var(--accent-soft-bg);color:var(--accent-text)}
.home .flow-box{padding:1.25rem;display:grid;gap:.9rem;min-width:0}
.home .flow-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem}
.home .flow-top h2{font-size:1.125rem;margin:0}
.home .pill{font-family:var(--font-mono);font-size:.75rem;font-weight:700;padding:.22rem .6rem;border-radius:999px;background:var(--accent-soft-bg);color:var(--accent-text)}
.home .flow-code{margin:0;padding:.9rem;background:var(--code-bg);border:1px solid var(--border);border-radius:8px;font-family:var(--font-mono);font-size:.8125rem;line-height:1.5;color:var(--text);overflow-x:auto}
.home .flow-code code{background:none;padding:0;font-size:inherit}
.home .flow-divider{display:flex;align-items:center;gap:.6rem;font-family:var(--font-mono);font-size:.8125rem;font-weight:700;color:var(--accent-2-text)}
.home .flow-divider::before,.home .flow-divider::after{content:"";flex:1;height:1px;background:var(--border)}
.home .flow-preview{background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:1rem 1.1rem;display:flex;align-items:center;justify-content:space-between;gap:1rem}
.home .flow-meta strong{display:block;font-size:1.0625rem;color:var(--text)}
.home .flow-meta span{display:block;font-size:.875rem;color:var(--text-muted)}
.home .flow-note{margin:0;color:var(--text-muted)}
.home .stat-section{padding:0 0 2rem}
.home .stat-strip{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:.5rem;text-align:center}
.home .stat-col{padding:.75rem .5rem;border-right:1px solid var(--border)}
.home .stat-col:nth-child(2n){border-right:0}
.home .stat-col:nth-child(-n+2){border-bottom:1px solid var(--border)}
@media(min-width:640px){.home .stat-strip{grid-template-columns:repeat(4,minmax(0,1fr))}.home .stat-col:nth-child(2n){border-right:1px solid var(--border)}.home .stat-col:last-child{border-right:0}.home .stat-col:nth-child(-n+2){border-bottom:0}}
.home .stat-num{display:block;font-family:var(--font-mono);font-size:clamp(1.35rem,3.2vw,2.15rem);font-weight:800;color:var(--accent-text);line-height:1.15}
.home .stat-lbl{display:block;font-size:.875rem;color:var(--text-muted);margin-top:.2rem}
.home .stat-note{margin:.6rem 0 0;color:var(--text-muted)}
.home .stat-section h2{margin-bottom:.5rem;font-family:var(--font-mono);font-size:.8125rem;text-transform:uppercase;letter-spacing:.06em;color:var(--accent-text);font-weight:700}
.home .band{padding:2.25rem 0;border-top:1px solid var(--border)}
.home .band-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:.75rem 1.5rem;margin-bottom:1.25rem}
.home .text-link{display:inline-flex;align-items:center;min-height:44px;min-width:44px;font-weight:700;color:var(--accent-2-text)}
.home .wall-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.875rem}
@media(min-width:768px){.home .wall-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:1.1rem}}
.home .tile{padding:1rem;display:flex;flex-direction:column;justify-content:space-between;gap:.85rem;min-width:0}
.home .tile-stage{flex:1;min-height:112px;background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:.85rem;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4rem;min-width:0}
.home .tile-stage--left{align-items:stretch}
.home .tile-foot{display:flex;align-items:center;justify-content:space-between;gap:.5rem;font-family:var(--font-mono)}
.home .tile-name{font-size:.8125rem;font-weight:700;color:var(--text);overflow-wrap:normal}
.home .tile-num{font-size:.75rem;color:var(--text-muted);flex-shrink:0}
.home .ui-svg{width:100%;height:auto;display:block}
.home .kpi-num{font-size:1.75rem;font-weight:800;line-height:1;color:var(--text)}
.home .kpi-sub{font-size:.8125rem;color:var(--text-muted)}
.home .kpi-pill{display:inline-flex;align-items:center;gap:.3rem;font-size:.75rem;font-weight:700;padding:.15rem .5rem;border-radius:999px;background:var(--surface);border:1px solid var(--border-strong);color:var(--text)}
.home .dot-pos,.home .dot-neg{width:7px;height:7px;border-radius:999px;display:inline-block}
.home .dot-pos{background:var(--positive)}
.home .dot-neg{background:var(--negative)}
.home .seg-bar{display:grid;width:100%;background:var(--surface);border:1px solid var(--border-strong);border-radius:8px;padding:3px;gap:2px;font-size:.75rem;font-weight:700}
.home .seg-item{padding:.4rem .2rem;border-radius:6px;text-align:center;color:var(--text-muted)}
.home .seg-active{background:var(--accent);color:var(--accent-contrast)}
.home .mini-timeline{border-left:2.5px solid var(--accent);padding-left:.7rem;display:grid;gap:.4rem;font-size:.8125rem;font-weight:600;color:var(--text)}
.home .step-list{display:flex;align-items:center;justify-content:center;gap:.3rem;width:100%;font-family:var(--font-mono);font-size:.8125rem;font-weight:700}
.home .step-dot{width:30px;height:30px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;border:1.5px solid var(--border-strong);background:var(--surface);color:var(--text)}
.home .step-done{background:var(--accent);border-color:var(--accent);color:var(--accent-contrast)}
.home .step-line{flex:1;max-width:26px;height:2px;background:var(--border-strong)}
.home .step-line-done{background:var(--accent)}
.home .mini-alert{width:100%;background:var(--surface);border:1px solid var(--border);border-left:4px solid var(--warn);border-radius:6px;padding:.6rem .7rem;font-size:.8125rem;color:var(--text)}
.home .mini-alert-info{border-left-color:var(--accent)}.home .mini-alert-success{border-left-color:var(--positive)}.home .mini-alert-critical{border-left-color:var(--negative)}
.home .action-grid{display:grid;grid-template-columns:1fr;gap:1.15rem;margin-top:1.25rem}
@media(min-width:768px){.home .action-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.home .action-card{padding:1.4rem;display:flex;flex-direction:column;justify-content:space-between;gap:1rem}
.home .step-badge{display:inline-block;font-family:var(--font-mono);font-size:.75rem;font-weight:700;padding:.2rem .55rem;border-radius:999px;background:var(--accent-soft-bg);color:var(--accent-text);margin-bottom:.75rem}
.home .spot-card{padding:1.5rem;display:grid;grid-template-columns:1fr;gap:1.5rem;align-items:center}
@media(min-width:768px){.home .spot-card{grid-template-columns:1.05fr .95fr;padding:1.75rem}}
.home .spot-text,.home .spot-visual{min-width:0}
.home .spot-visual{background:#0b0f1a;border-radius:10px;padding:1rem;display:flex;align-items:center;justify-content:center;min-height:240px}
.home .spotlight-stage{width:100%;display:flex;align-items:center;justify-content:center}
.home .spotlight-stage svg{max-width:100%;height:auto}
.home .spot-details{margin:0 0 1rem;border:1px solid var(--border);border-radius:10px;background:var(--surface-2)}
.home .spot-details summary{display:flex;align-items:center;min-height:44px;padding:.5rem .9rem;font-weight:700;color:var(--accent-text);cursor:pointer}
.home .spot-details[open] summary{border-bottom:1px solid var(--border)}
.home .spot-details>p,.home .spot-details>ul{margin:.9rem}
.home .spot-pills{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:.5rem}
.home .spot-pills li{font-size:.875rem;font-weight:600;color:var(--text-muted);background:var(--surface);border:1px solid var(--border);border-radius:999px;padding:.3rem .7rem}
.home .spotlight-try{margin:0 0 .5rem;padding-top:1rem;border-top:1px solid var(--border)}
.home .spotlight-try-label{display:block;font-size:1rem;font-weight:600;color:var(--text-2);margin-bottom:.5rem}
.home .spotlight-try-row{display:flex;gap:.5rem;flex-wrap:wrap}
.home .spotlight-try-row input{flex:1;min-width:160px;min-height:44px;background:var(--surface);border:1px solid var(--border-strong);border-radius:8px;padding:.5rem .75rem;font-size:1rem;color:var(--text)}
.home .spotlight-try-row input:focus{border-color:var(--accent);box-shadow:var(--glow)}
.home .spotlight-try-row button{min-height:44px;min-width:44px;padding:.5rem 1.1rem;background:var(--text);color:var(--surface);border:0;border-radius:8px;font-size:1rem;font-weight:700;cursor:pointer;white-space:nowrap}
.home .spotlight-try-row button:disabled{opacity:.5;cursor:default}
.home .spotlight-try-status{min-height:1.4em;margin-top:.5rem;font-size:1rem;color:var(--text-muted)}
.home .spot-links{display:flex;flex-wrap:wrap;gap:.25rem 1.5rem;margin:0}
.home .exp-grid{display:grid;grid-template-columns:1fr;gap:1.25rem}
@media(min-width:768px){.home .exp-grid{grid-template-columns:.72fr 1.28fr}}
.home .exp-grid>*{min-width:0}
.home .hood-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:1.25rem;margin:1.25rem 0 .5rem}
.home .hood-grid p{margin:0}
.home .hood-foot{display:flex;flex-wrap:wrap;gap:.25rem 1.5rem;margin:0}
footer.site-foot{margin-top:0;padding:2rem 0 2.5rem;background:var(--surface);border-top:1px solid var(--border);display:block;font-size:1rem;color:var(--text-muted)}
.site-foot .shell{width:100%;max-width:1140px;margin:0 auto;padding:0 1rem}
.site-foot .foot-links{list-style:none;margin:0 0 1rem;padding:0;display:flex;flex-wrap:wrap;gap:.25rem .875rem}
.site-foot .foot-links a{display:inline-flex;align-items:center;min-height:44px;min-width:44px;padding:.5rem .25rem;font-weight:500;color:var(--accent-text)}
.site-foot p{margin:0 0 .75rem;font-size:1rem;max-width:75ch;color:var(--text-muted)}
@media(max-width:560px){.site-foot .foot-links{display:grid;grid-template-columns:1fr 1fr;gap:0 .75rem}}
@media(max-width:440px){.home .eyebrow{font-size:.75rem;letter-spacing:.03em}.home .tile-stage{padding:.5rem}.home .tile-num{display:none}.home .tile-name{font-size:.72rem}.home .seg-bar{font-size:.6875rem;padding:2px;gap:1px}.home .seg-item{padding:.35rem .1rem}.home .flow-divider{font-size:.75rem;text-wrap:balance}}
"""


def _home_footer_html():
    return '''<footer class="site-foot" data-section="footer">
    <div class="shell">
      <ul class="foot-links">
        <li><a href="/blog">Blog</a></li>
        <li><a href="/what-is-a2ui/">What is A2UI?</a></li>
        <li><a href="/atoms/">A2UICatalog Explorer</a></li>
        <li><a href="/what-is-a2ui/basic-catalog/explore/">Demo Gallery</a></li>
        <li><a href="/docs/">Docs</a></li>
        <li><a href="/mcp">MCP</a></li>
        <li><a href="/renderers/">Renderers</a></li>
        <li><a href="/developers/">Developers</a></li>
        <li><a href="/.well-known/ard.json">ARD catalog</a></li>
        <li><a href="https://github.com/a2uicatalog/a2ui">GitHub</a></li>
        <li><a href="/fr/" hreflang="fr" lang="fr">Catalogue A2UI en français</a></li>
      </ul>
      <p><strong>A2UI is an open protocol (a2ui.org). a2uicatalog.ai is an independent catalogue of components built on it.</strong> Independent, unofficial catalog, not affiliated with, endorsed by, or sponsored by Google, Anthropic or OpenAI. A2UI is Google's protocol; the official spec is at <a href="https://a2ui.org">a2ui.org</a>. MCP is Anthropic's protocol; Claude, the Claude logo and Anthropic are trademarks of Anthropic PBC. ChatGPT and OpenAI are trademarks of OpenAI, L.L.C. All other marks belong to their respective owners.</p>
      <p>Maintained by <a href="https://www.linkedin.com/in/curtiskrygier" rel="me author">Curtis Krygier</a>. MIT License.</p>
    </div>
  </footer>'''


def generate_index(atoms):
    # Every catalog-size claim on the landing page is the exact published count (owner 2026-11-15: no "550+",
    # no "500+", one number everywhere). It is computed from the live catalogue, never typed, and
    # tests/test_site_count_consistency.py fails the build if any public page says a different total.
    # The same rule holds for the surfaces, the renderers and the spec version (tests/test_home_design.py).
    atom_count_rounded = str(len(atoms))
    _home_check(atoms)
    renderers = _home_renderers()
    n_renderers = len(renderers)
    n_surfaces = _home_surface_count(atoms)
    chips_html = "".join(f'<li data-renderer="{html.escape(rid)}">{html.escape(name)}</li>' for rid, name in renderers)
    hero_json = html.escape(json.dumps(HOME_HERO_PAYLOAD, indent=2), quote=False)
    hero_gauge = _gauge_svg(HOME_HERO_PAYLOAD, 112, 64, 56, 54, 44, 9, 15, 53)
    _hp = HOME_HERO_PAYLOAD
    hero_shown = f"{_hp['value']:g}{_hp.get('unit') or ''}"

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#5051cf">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>A2UI Atomic Catalog — A2UI Components for AI Agents &amp; MCP</title>
  <meta name="description" content="A2UI Atomic Catalog (a2uicatalog): {atom_count_rounded} typed A2UI components for AI agents. MCP-ready, no model-written HTML; renders on web, Meet, Chat, Android, Slides.">
  <link rel="canonical" href="https://a2uicatalog.ai/">
  <!-- French landing page (2026-11-12): a French search for "catalogue A2UI" ranked a
       French page above us. The brand stays "Catalog"; /fr/ carries the French spelling. -->
  <link rel="alternate" hreflang="en" href="https://a2uicatalog.ai/">
  <link rel="alternate" hreflang="fr" href="https://a2uicatalog.ai/fr/">
  <link rel="alternate" hreflang="x-default" href="https://a2uicatalog.ai/">
  <link rel="ai-catalog" type="application/json" href="/.well-known/ard.json">
  <link rel="ard-catalog" type="application/json" href="/.well-known/ard.json">
  <!-- The machine surface, advertised from the front door. Added 2026-08-02:
       an external agent-readiness scan scored Discovery 2/20 while every one
       of these returned 200 — they existed and nothing pointed at them. An
       agent arriving cold has two entry points, / and /robots.txt, and
       /.well-known/api-catalog (an RFC 9727 linkset indexing the lot) was
       referenced from neither. These are the conventional rels agents look
       for; api-catalog is the one that makes the rest reachable in one hop. -->
  <link rel="api-catalog" type="application/linkset+json" href="/.well-known/api-catalog">
  <link rel="service-desc" type="application/json" href="/openapi.json" title="OpenAPI description">
  <link rel="describedby" type="text/markdown" href="/llms.txt" title="llms.txt">
  <link rel="alternate" type="text/markdown" href="/agents.md" title="Agent guide">
  <link rel="alternate" type="application/json" href="/spec.json" title="Full atom vocabulary">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="A2UI Atomic Catalog">
  <meta property="og:title" content="A2UI Catalog — The A2UI Atomic Catalog">
  <meta property="og:description" content="{atom_count_rounded} typed UI atoms an AI agent composes into real interfaces — web, Meet, Apps Script, Chat, MCP Apps, Android, Slides, PPTX. No HTML generated by the model.">
  <meta property="og:url" content="https://a2uicatalog.ai/">
  <meta property="og:image" content="https://a2uicatalog.ai/brand/og-card.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="keywords" content="A2UI catalog, A2UI components, generative UI, agent UI components, MCP Apps, server-driven UI, A2UI renderer">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="A2UI Catalog — The A2UI Atomic Catalog">
  <meta name="twitter:description" content="{atom_count_rounded} typed UI atoms an AI agent composes into real interfaces.">
  <meta name="twitter:image" content="https://a2uicatalog.ai/brand/og-card.png">
  {SITE_HEAD_JS}
  <style>{SITE_BASE_CSS}{HOME_CSS}</style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  {site_header("", lockup=True)}
  <main class="home" id="main">
    <div class="hero-wrap">
      <div class="shell hero-grid">
        <section data-section="hero" aria-labelledby="hero-h1">
          {_home_latest_pill()}
          <span class="eyebrow">Independent &middot; Unofficial &middot; Open Catalog</span>
          <h1 id="hero-h1"><span class="h1-accent">A2UI</span> Atomic Catalog</h1>
          <p class="tagline">Typed UI components your AI agent sends as JSON; the client draws them.</p>
          <p class="sub">A growing catalog of typed UI atoms, and the patterns you compose from them. Agents use them to build real interfaces instead of generating raw HTML.</p>
          <div class="renderers">
            <span class="renderers-label"><a href="/renderers/">Draws with {n_renderers} renderers</a></span>
            <ul class="chips">{chips_html}</ul>
          </div>
          <p class="plus"><span class="teal-dot" aria-hidden="true"></span><span><strong>Plus</strong> Google Workspace (Meet, Chat, Apps Script), and it builds Google Slides and PowerPoint decks.</span></p>
          <div class="btn-group">
            <a class="btn btn-fill" href="/atoms/">Explore {atom_count_rounded} atoms</a>
            <a class="btn btn-line" href="/mcp">Connect via MCP</a>
          </div>
        </section>

        <section data-section="payload-flow" class="card flow-box" aria-labelledby="flow-h2">
          <div class="flow-top">
            <h2 id="flow-h2">A2UI payload in, UI out</h2>
            <span class="pill">Illustrative payload</span>
          </div>
          <pre class="flow-code" tabindex="0"><code>{hero_json}</code></pre>
          <div class="flow-divider">Drawn by the {_hp["type"]} atom</div>
          <div class="flow-preview">
            <div class="flow-meta">
              <strong>{html.escape(_hp["title"])}</strong>
              <span>{html.escape(_hp["label"])} &middot; {_hp["type"]}</span>
            </div>
            {hero_gauge}
          </div>
          <p class="flow-note">Same data, two readers: the agent reads the JSON, a person sees the interface.</p>
        </section>
      </div>
    </div>

    <section data-section="stats" class="stat-section" aria-labelledby="stats-h2">
      <div class="shell">
        <h2 id="stats-h2">Catalog specification</h2>
        <div class="card stat-strip">
          <div class="stat-col"><span class="stat-num">{atom_count_rounded}</span><span class="stat-lbl">Typed atoms</span></div>
          <div class="stat-col"><span class="stat-num">{n_renderers}</span><span class="stat-lbl">Renderers</span></div>
          <div class="stat-col"><span class="stat-num">{n_surfaces}</span><span class="stat-lbl">Surfaces</span></div>
          <div class="stat-col"><span class="stat-num">{A2UI_SPEC_VERSION}</span><span class="stat-lbl">A2UI spec</span></div>
        </div>
        <p class="stat-note">Renderers are the software that draws an atom. Surfaces are the places you see it: the web, MCP hosts, Android, Google Workspace, Slides and more.</p>
      </div>
    </section>

    <section data-section="specimens" class="band" aria-labelledby="wall-h2">
      <div class="shell">
        <div class="band-head">
          <div>
            <span class="eyebrow">Specimen sheet</span>
            <h2 id="wall-h2" style="margin-bottom:.35rem">Illustrations of what an agent composes</h2>
            <p style="margin-bottom:0">{len(HOME_TILES)} of the {atom_count_rounded} atoms, drawn as illustrations.</p>
          </div>
          <a class="text-link" href="/atoms/">Search all {atom_count_rounded} atoms &rarr;</a>
        </div>
        <div class="wall-grid">
          {_home_tiles_html()}
        </div>
      </div>
    </section>

    <section data-section="routes" class="band" aria-labelledby="paths-h2">
      <div class="shell">
        <span class="eyebrow">Next steps</span>
        <h2 id="paths-h2">Choose your route into the catalog</h2>
        <div class="action-grid">
          <article class="card action-card">
            <div>
              <span class="step-badge">01 &middot; Browse</span>
              <h3>Explore the catalog</h3>
              <p>Search and preview {atom_count_rounded} atoms live.</p>
            </div>
            <a class="text-link" href="/atoms/">Open A2UICatalog Explorer &rarr;</a>
          </article>
          <article class="card action-card">
            <div>
              <span class="step-badge">02 &middot; Integrate</span>
              <h3>Connect an agent</h3>
              <p>An MCP server at <code>a2uicatalog.ai/mcp</code>. An agent composes real UI from this vocabulary.</p>
            </div>
            <a class="text-link" href="/mcp">Connect via the MCP server &rarr;</a>
          </article>
          <article class="card action-card">
            <div>
              <span class="step-badge">03 &middot; Self-host</span>
              <h3>Deploy your own renderer</h3>
              <p>An Apps Script web app, 4 commands, you own the URL.</p>
            </div>
            <a class="text-link" href="/renderer">Read the self-hosting guide &rarr;</a>
          </article>
        </div>
      </div>
    </section>

    {_atom_spotlight_html(atom_count_rounded)}

    <section data-section="explainer" class="band" aria-labelledby="exp-h2">
      <div class="shell exp-grid">
        <div>
          <span class="eyebrow">Background</span>
          <h2 id="exp-h2">What a catalog does</h2>
        </div>
        <div>
          <p>A2UI is an open protocol from Google for AI agents to describe a user interface as data, a list of typed components, that a client then draws.</p>
          <p>A catalog defines the component types an agent may use, so the {n_renderers} renderers draw consistent interfaces on the web, in MCP hosts and on Android. The same atoms also reach Google Workspace, Google Slides and PowerPoint.</p>
          <p>We maintain A2UI Atomic Catalog as an independent, unofficial open catalog. Watch the introduction film on our guide page or inspect examples in the demo gallery.</p>
          <div class="btn-group">
            <a class="btn btn-line" href="/what-is-a2ui/">Read What is A2UI?</a>
            <a class="btn btn-line" href="/what-is-a2ui/basic-catalog/explore/">Browse Demo Gallery</a>
          </div>
        </div>
      </div>
    </section>

    {_a2ui_catalog_explainer_html(n_renderers)}
  </main>
  {_home_footer_html()}
  {SITE_FOOT_JS}
{_cursor_glow_html()}
<script type="application/ld+json">
  {{
    "@context": "https://schema.org",
    "@graph": [
      {{
        "@type": "SoftwareApplication",
        "@id": "https://a2uicatalog.ai/#software",
        "name": "A2UI Catalog",
        "alternateName": ["A2UI Atomic Catalog", "a2uicatalog", "A2UI Catalogue", "Catalogue A2UI"],
        "url": "https://a2uicatalog.ai",
        "description": "{atom_count_rounded} typed UI atoms for web, Google Meet, Apps Script, MCP Apps, and Chat. ARD-compliant catalog.",
        "keywords": ["A2UI catalog", "A2UI components", "generative UI", "agent UI components", "MCP Apps", "server-driven UI", "A2UI renderer"],
        "knowsAbout": ["A2UI", "generative UI", "agent-to-UI protocols", "MCP Apps", "typed UI components", "Model Context Protocol"],
        "applicationCategory": "DeveloperApplication",
        "operatingSystem": "Any",
        "license": "https://opensource.org/licenses/MIT",
        "image": "https://a2uicatalog.ai/brand/og-card.png",
        "sameAs": ["https://github.com/a2uicatalog/a2ui"],
        "author": {{ "@id": "https://a2uicatalog.ai/#person" }},
        "publisher": {{ "@id": "https://a2uicatalog.ai/#org" }},
        "offers": {{ "@type": "Offer", "price": "0", "priceCurrency": "USD" }}
      }},
      {{
        "@type": "Organization",
        "@id": "https://a2uicatalog.ai/#org",
        "name": "A2UI Atomic Catalog",
        "url": "https://a2uicatalog.ai",
        "logo": "https://a2uicatalog.ai/brand/og-card.png",
        "description": "Independent, unofficial open-source catalog of typed UI atoms for AI agents.",
        "knowsAbout": ["A2UI", "generative UI", "agent-to-UI protocols", "MCP Apps", "typed UI components"],
        "address": {{ "@type": "PostalAddress", "addressCountry": "FR" }},
        "sameAs": [
          "https://github.com/a2uicatalog/a2ui",
          "https://www.linkedin.com/in/curtiskrygier"
        ],
        "contactPoint": {{ "@type": "ContactPoint", "contactType": "technical support",
          "url": "https://a2uicatalog.ai/contact/" }},
        "founder": {{ "@id": "https://a2uicatalog.ai/#person" }}
      }},
      {{
        "@type": "Person",
        "@id": "https://a2uicatalog.ai/#person",
        "name": "Curtis Krygier",
        "url": "https://www.linkedin.com/in/curtiskrygier",
        "sameAs": [
          "https://www.linkedin.com/in/curtiskrygier",
          "https://github.com/a2uicatalog"
        ]
      }},
      {{
        "@type": "WebSite",
        "@id": "https://a2uicatalog.ai/#website",
        "url": "https://a2uicatalog.ai/",
        "name": "A2UI Atomic Catalog",
        "alternateName": ["A2UI Catalog", "a2uicatalog"],
        "publisher": {{ "@id": "https://a2uicatalog.ai/#org" }},
        "inLanguage": "en",
        "potentialAction": {{
          "@type": "SearchAction",
          "target": {{ "@type": "EntryPoint", "urlTemplate": "https://a2uicatalog.ai/?q={{search_term_string}}" }},
          "query-input": "required name=search_term_string"
        }}
      }},
      {{
        "@type": "WebPage",
        "@id": "https://a2uicatalog.ai/#webpage",
        "url": "https://a2uicatalog.ai/",
        "name": "A2UI Atomic Catalog",
        "isPartOf": {{ "@id": "https://a2uicatalog.ai/#website" }},
        "speakable": {{
          "@type": "SpeakableSpecification",
          "cssSelector": [".tagline", ".sub"]
        }}
      }},
      {{
        "@type": "ItemList",
        "@id": "https://a2uicatalog.ai/#atom-catalog",
        "name": "A2UI atom vocabulary",
        "description": "The full set of typed UI atoms an agent composes into rendered interfaces.",
        "numberOfItems": {len(atoms)},
        "itemListOrder": "https://schema.org/ItemListUnordered"
      }},
      {{
        "@type": "Service",
        "@id": "https://a2uicatalog.ai/#mcp-service",
        "name": "A2UI Atomic Catalog MCP Server",
        "serviceType": "Model Context Protocol server",
        "provider": {{ "@id": "https://a2uicatalog.ai/#org" }},
        "url": "https://a2uicatalog.ai/mcp",
        "description": "Free MCP server exposing the A2UI atom vocabulary and rendering tools to AI agents — no signup, no API key required.",
        "offers": {{ "@type": "Offer", "price": "0", "priceCurrency": "USD" }}
      }},
      {{
        "@type": "FAQPage",
        "@id": "https://a2uicatalog.ai/#faq",
        "mainEntity": [
          {{
            "@type": "Question",
            "name": "Is the A2UI Atomic Catalog free to use?",
            "acceptedAnswer": {{ "@type": "Answer",
              "text": "Yes. The MCP server, REST endpoints and catalogue documents are free with no signup, no API key and no card — see https://a2uicatalog.ai/pricing.md for the exact per-endpoint rate limits." }}
          }},
          {{
            "@type": "Question",
            "name": "Do I need an API key or OAuth to connect?",
            "acceptedAnswer": {{ "@type": "Answer",
              "text": "No. The primary MCP server at https://a2uicatalog.ai/mcp is public and unauthenticated — connect and call the tools directly. An optional OAuth/API-key/Basic-Auth path exists only for enterprise platforms whose connector model requires a credential; see https://a2uicatalog.ai/auth.md." }}
          }},
          {{
            "@type": "Question",
            "name": "Is there a sandbox or test environment?",
            "acceptedAnswer": {{ "@type": "Answer",
              "text": "Yes. The sandbox server https://a2uicatalog.ai/api/sandbox runs the render routes (POST /api/sandbox/api/render, /batch, /jobs) on their own daily allowance, so tests never spend the production one. Production is also safe to test against: the REST endpoints hold no production data and are side-effect free, and the MCP Apps playground at https://a2uicatalog.ai/surfaces/mcp-apps lets you try payloads by hand. See https://a2uicatalog.ai/docs/#sandbox." }}
          }},
          {{
            "@type": "Question",
            "name": "Is there a paid tier or enterprise plan?",
            "acceptedAnswer": {{ "@type": "Answer",
              "text": "No. The vocabulary is MIT licensed and the renderers are in the public repository, so anything you hit a rate limit on, you can self-host and run without limits instead of upgrading." }}
          }},
          {{
            "@type": "Question",
            "name": "Can I self-host the renderer?",
            "acceptedAnswer": {{ "@type": "Answer",
              "text": "Yes — deploy your own Google Apps Script renderer in four commands (git clone, clasp login, clasp create, clasp push && clasp deploy), at no cost beyond a Google account, for unlimited unmetered rendering." }}
          }}
        ]
      }}
    ]
  }}
  </script>
</body>
</html>"""


SURFACE_NAMES = {
    "web":                          "Web",
    "google-meet-stage":            "Google Meet Stage",
    "google-apps-script-web":       "Apps Script Web",
    "google-chat":                  "Google Chat",
    "google-apps-script-side-panel":"Apps Script Side Panel",
    "email":                        "Email",
    "pdf":                          "PDF",
    "mcp-apps":                     "MCP Apps",
    "claude-code":                  "Claude Code",
    "android":                      "Android",
    "slides":                       "Google Slides",
    "pptx":                         "PowerPoint (PPTX)",
}

# Search titles/descriptions for surface pages that need more than the default
# ("A2UI on <Surface>: <n> components"). {n} is the surface's published atom count.
SURFACE_SEO = {
    "android": (
        "A2UI on Android: Jetpack Compose components for androidx.a2ui — A2UI Atomic Catalog",
        "Show agent UIs in Android apps: the atomic-catalog library adds {n} of the {total} A2UI components to "
        "Google's androidx.a2ui Jetpack Compose renderer, on top of the 18 Basic Catalog "
        "components Google draws in Material 3."),
}

# Short setup note for the android surface page (same single `hero` slot).
ANDROID_NOTE_HTML = """
<div style="background:rgba(99,102,241,.07);border:1px solid rgba(99,102,241,.2);border-radius:8px;padding:16px 20px;font-size:14px;color:var(--muted);margin:0 0 20px">
<strong style="color:var(--text)">Android, through Google's A2UI renderer.</strong> Google's <code>androidx.a2ui</code> library renders A2UI natively in Jetpack Compose. Add the <code>atomic-catalog</code> library and an Android app can show every atom listed here: Basic Catalog components draw in Compose, and the rest draw with this catalog's own renderer inside the app. Apps without the library still get something useful: the catalog's emitter reads which catalogs an app supports and sends a plain Basic Catalog version instead of a surface the app can't draw.
<br><br><code>val catalog = A2uiAtomicCatalog.catalog(context)</code>
<br><br>Build it from source for now; a published package is coming. <a href="https://github.com/a2uicatalog/a2ui/tree/main/android">Source and README</a> &middot; tested on a Pixel 7 Pro with <code>androidx.a2ui</code> 1.0.0-alpha01.
</div>
"""


# Honest scope for the slide surfaces: what was actually checked (same single `hero` slot).
SLIDES_NOTE_HTML = """
<div style="background:rgba(99,102,241,.07);border:1px solid rgba(99,102,241,.2);border-radius:8px;padding:16px 20px;font-size:14px;color:var(--muted);margin:0 0 20px">
<strong style="color:var(--text)">Slides, from a payload.</strong> <code>tools/deck/payload_to_deck.py</code> turns an A2UI payload into a PPTX that opens in Google Slides: one recipe per atom, a text-fit check with real font metrics, and a report of any atom it could not convert. The previews below are the web rendering; the slide layout is the deck's own, not a pixel copy. Files are checked by converting them in Google Slides and reading back the result. Four sample decks also opened in desktop PowerPoint without problems; that is one person on one machine, so treat PowerPoint as lightly checked, not guaranteed.
</div>
"""

# Short install note for the claude-code surface page, the only other surface
# with a hand-authored lead (same single `hero` slot as MCP_APPS_HERO_HTML).
CLAUDE_CODE_NOTE_HTML = """
<div style="background:rgba(99,102,241,.07);border:1px solid rgba(99,102,241,.2);border-radius:8px;padding:16px 20px;font-size:14px;color:var(--muted);margin:0 0 20px">
<strong style="color:var(--text)">Claude Code, via a mod.</strong> The <code>a2ui-claude-code</code> plugin draws these atoms as native terminal panes inside Claude Code: <code>/a2ui payload.json</code>, payloads from the a2uicatalog MCP server, animated progress bars for scripts (<code>a2ui-progress build 42</code>) and a long-job dashboard. Atoms this surface does not draw yet show a placeholder.
<br><br>Install from the repository: <code>claude --plugin-dir a2ui/claude-code-surface</code> &middot; <a href="https://github.com/a2uicatalog/a2ui/tree/main/claude-code-surface">source and README</a>
</div>
"""

GAS_SURFACES = {"google-meet-stage", "google-apps-script-web", "google-apps-script-side-panel", "google-chat"}

# Hand-authored launch hero for the mcp-apps surface page, prepended above the
# schema-driven atom gallery every other surface gets unmodified. Not a parallel
# pipeline -- see generate_surface_page()'s single MCP_APPS_HERO_HTML branch.
# Ported content: same protocol handshake + rocket demo built for
# public/mcp-apps-demo/ this session (a2ui-private/spec/mcp-apps-surface-v0.1.md v0.2).
MCP_APPS_HERO_HTML = """
<style>
:root{--mcp-indigo:#4f46e5}
.mcp-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 14px;border-radius:999px;background:rgba(99,102,241,.15);border:1px solid rgba(99,102,241,.4);color:var(--mcp-indigo);font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;margin-bottom:16px}
.mcp-note{background:rgba(99,102,241,.07);border:1px solid rgba(99,102,241,.2);border-radius:8px;padding:16px 20px;font-size:13px;color:var(--muted);margin:0 0 20px}
.mcp-note strong{color:var(--text)}
.mcp-status{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-bottom:14px}
.mcp-status-dot{width:8px;height:8px;border-radius:50%;background:var(--muted);flex-shrink:0;transition:background .2s}
.mcp-status-dot.live{background:var(--green);box-shadow:0 0 8px rgba(63,185,80,.6)}
.mcp-status-dot.err{background:var(--negative)}
.mcp-host-frame{background:var(--card);border:1px solid var(--border);border-radius:12px;overflow:hidden;margin-bottom:32px}
.mcp-host-frame iframe{width:100%;min-height:920px;border:0;display:block;background:#fff}
.mcp-protocol-note{font-size:13px;color:var(--muted);margin-bottom:40px;padding-top:20px;border-top:1px solid var(--border)}
.mcp-protocol-note code{background:var(--card);border:1px solid var(--border);border-radius:4px;padding:1px 6px;font-family:'SF Mono',Monaco,monospace;font-size:12px;color:var(--text)}
.mcp-playground{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:18px 20px;margin-bottom:32px}
.mcp-playground-label{font-size:12px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--mcp-indigo);margin-bottom:10px}
.mcp-playground textarea{width:100%;min-height:220px;background:var(--code-bg);border:1px solid var(--border);border-radius:8px;padding:12px 14px;font-family:'SF Mono',Monaco,monospace;font-size:12.5px;line-height:1.55;color:var(--text);resize:vertical;box-sizing:border-box}
.mcp-playground textarea:focus{outline:none;border-color:var(--mcp-indigo)}
.mcp-playground-row{display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap}
.mcp-play-btn{padding:8px 20px;border-radius:8px;border:none;background:var(--mcp-indigo);color:#fff;cursor:pointer;font-size:13px;font-weight:700}
.mcp-play-btn:hover{background:#818cf8}
.mcp-play-btn.ghost{background:transparent;border:1px solid var(--border);color:var(--muted)}
.mcp-play-btn.ghost:hover{border-color:var(--mcp-indigo);color:var(--mcp-indigo)}
.mcp-play-err{font-size:12px;color:#f85149;min-height:16px;flex:1}
.mcp-presets{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}
.mcp-preset-chip{padding:5px 14px;border-radius:999px;border:1px solid var(--border);background:transparent;color:var(--muted);cursor:pointer;font-size:12px;font-weight:700;letter-spacing:.03em}
.mcp-preset-chip:hover{border-color:var(--mcp-indigo,#6366f1);color:var(--mcp-indigo,#6366f1)}
</style>

<div class="mcp-badge">Just launched · MCP Apps surface</div>
<p class="desc" style="max-width:640px;margin-bottom:24px">This page <strong>is</strong> a minimal MCP Apps Host — the same sandboxed iframe, the same <code>ui/initialize</code> JSON-RPC handshake a real chat client (claude.ai, Claude Desktop) uses to render an MCP server's UI resource. Catalog atoms and hand-curated content render side by side, both mediated the same way.</p>

<div class="mcp-note">
  <strong>What's real vs. simulated:</strong> the sandboxed iframe, the postMessage handshake, and the renderer are the genuine MCP Apps protocol and genuine catalog atom code. What's simulated is the tool call — this page feeds the view a fixed fixture payload instead of a live round-trip to <code>a2uicatalog.ai/mcp</code>, so you can see it work without installing an MCP client.
</div>

<div class="mcp-note">
  <strong>The fireworks aren't a catalog atom</strong> — that's <code>iso_fireworks_panel</code>, hand-curated content (<code>stage: preview</code>, no typed fields), rendered in the same surface, through the same block dispatch, right alongside the stable catalog atoms below it. The rocket that used to hold this slot? It <strong>graduated</strong>: <code>gdm_rocket_panel</code> is now a stable catalog atom with typed fields (<code>side</code>, <code>layer</code>, <code>loop</code>) and a published page. That's the actual point: MCP Apps' controlled opaqueness isn't just coexistence — it's the catalog's intake pipeline. Curated content ships first through the Host's mediated channel (never a raw DOM handoff), and what proves out becomes schema.
</div>

<div class="mcp-status">
  <span class="mcp-status-dot" id="mcp-status-dot"></span>
  <span id="mcp-status-text">Connecting to view…</span>
</div>

<div class="mcp-host-frame">
  <!-- allow-popups(-to-escape-sandbox): every link-bearing atom emits
       target="_blank" — without these tokens the sandbox silently
       swallows ALL outbound clicks (no error, nothing happens). Found
       2026-07-11 auditing chip_group; -escape-sandbox keeps the new tab
       itself unsandboxed rather than inheriting these restrictions.
       allow-top-navigation-by-user-activation: module_map cards emit
       target="_top" (same-tab navigation to a sub-page, e.g. a published
       /s/ short link) — without this, a real user click on a card is
       silently swallowed the same way. User-activation-gated only (no
       programmatic/blind redirect capability); a deliberate, explicit
       widening of the sandbox — content rendered here (including
       hand-curated, non-catalog blocks) can now redirect the top-level
       page on a genuine click. Found 2026-07-12 via the learn-a2ui-mcp
       demo's module_map hub.
       allow-same-origin + src on play.a2uicatalog.ai (NOT a2uicatalog.ai
       itself): media_stream_card/youtube's YouTube embed script reads
       document.cookie during init and throws without allow-same-origin,
       producing a black box instead of a working player (confirmed live,
       headless Chromium, 2026-09-10) -- and no atom-level workaround
       exists, the restriction cascades to any nested iframe this bundle
       creates via script regardless of that iframe's own sandbox. Safe
       to grant HERE specifically only because play.a2uicatalog.ai is a
       genuinely separate origin (different hostname = different origin,
       a hard browser wall) that is DELIBERATELY, PERMANENTLY stateless
       -- see wrangler-play.toml's own comment. Granting this on
       a2uicatalog.ai's own origin was rejected: this bundle renders
       arbitrary agent/user payloads across ~600 mostly-unaudited atom
       renderers, and that would expose the whole site's cookies/DOM to
       any one of them, not just fix one card. -->
  <iframe id="mcp-view" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation" src="https://play.a2uicatalog.ai/renderer-bundle?v=__BUNDLE_HASH__" title="A2UI MCP Apps view"></iframe>
</div>

<div class="mcp-playground">
  <div class="mcp-playground-label">Playground — edit the payload, re-render the view · <a href="./play/" style="color:var(--mcp-indigo)">Open full-screen →</a></div>
  <div class="mcp-presets" id="mcp-presets"></div>
  <textarea id="mcp-playground-json" spellcheck="false" aria-label="A2UI payload JSON"></textarea>
  <div class="mcp-playground-row">
    <button class="mcp-play-btn" id="mcp-play-render">Render →</button>
    <button class="mcp-play-btn ghost" id="mcp-play-link">Copy link</button>
    <button class="mcp-play-btn ghost" id="mcp-play-publish">Short link…</button>
    <span class="mcp-play-err" id="mcp-play-err"></span>
  </div>
</div>

<p class="mcp-protocol-note">
  Handshake: the iframe (the <strong>View</strong>) posts <code>ui/initialize</code> to this page (the <strong>Host</strong>) on load. This page replies with a <code>McpUiInitializeResult</code>, the View acknowledges with <code>ui/notifications/initialized</code>, and this page then delivers the payload via <code>ui/notifications/tool-result</code> — the exact message sequence defined in the MCP Apps spec (<a href="https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx" target="_blank" rel="noopener">apps.mdx</a>). No <code>allow-same-origin</code> on the iframe — the View genuinely cannot reach this page's DOM.
</p>

<script>
__MCP_APPS_HOST_JS__
</script>

<script>
/* Graduation flyby — the rocket that earned its way out of this page's
   off-catalog slot climbs the right edge on a continuous loop (each pass
   starts below the fold, so there's a natural beat between launches).
   Standalone page chrome: the atom's real renderer lives inside the
   sandboxed iframe and can't reach this document (that's the point of the
   sandbox), so this is a compact re-draw in the same visual language.
   Skipped entirely under prefers-reduced-motion. */
(function(){
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;top:0;right:0;width:200px;height:100%;pointer-events:none;z-index:60;';
  document.body.appendChild(cv);
  var ctx = cv.getContext('2d');
  function resize(){ cv.width = 200; cv.height = window.innerHeight; }
  window.addEventListener('resize', resize); resize();
  var trail = [], t0 = null, DUR = 4600, S = 26;
  function drawRocket(cx, cy, s){
    var pulse = 0.85 + 0.15*Math.sin(Date.now()/90);
    var glow = ctx.createRadialGradient(cx, cy+s*1.05, 0, cx, cy+s*1.05, s*1.5*pulse);
    glow.addColorStop(0,'rgba(255,255,200,0.98)');
    glow.addColorStop(0.12,'rgba(255,180,0,0.9)');
    glow.addColorStop(0.4,'rgba(255,60,0,0.55)');
    glow.addColorStop(1,'rgba(255,20,0,0)');
    ctx.beginPath(); ctx.arc(cx, cy+s*1.05, s*1.5*pulse, 0, Math.PI*2);
    ctx.fillStyle = glow; ctx.fill();
    ctx.save(); ctx.translate(cx, cy);
    ctx.beginPath(); ctx.moveTo(-s*0.28,s*0.55); ctx.lineTo(-s*0.72,s*1.02); ctx.lineTo(-s*0.28,s*0.82);
    ctx.closePath(); ctx.fillStyle = '#0077b6'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(s*0.28,s*0.55); ctx.lineTo(s*0.72,s*1.02); ctx.lineTo(s*0.28,s*0.82);
    ctx.closePath(); ctx.fillStyle = '#0077b6'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-s*0.22,s*0.68); ctx.lineTo(-s*0.3,s*0.98); ctx.lineTo(s*0.3,s*0.98); ctx.lineTo(s*0.22,s*0.68);
    ctx.closePath();
    var bell = ctx.createLinearGradient(-s*0.3,0,s*0.3,0);
    bell.addColorStop(0,'#4cc9f0'); bell.addColorStop(0.5,'#e0f7ff'); bell.addColorStop(1,'#4cc9f0');
    ctx.fillStyle = bell; ctx.fill();
    var body = ctx.createLinearGradient(-s*0.28,0,s*0.28,0);
    body.addColorStop(0,'#0a8cce'); body.addColorStop(0.25,'#00c8f0'); body.addColorStop(0.55,'#c8f4ff');
    body.addColorStop(0.8,'#00c8f0'); body.addColorStop(1,'#0a6ca0');
    ctx.beginPath(); ctx.roundRect(-s*0.28,-s*0.6,s*0.56,s*1.3,s*0.05);
    ctx.fillStyle = body; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0,-s*1.05);
    ctx.bezierCurveTo(-s*0.07,-s*0.78,-s*0.24,-s*0.68,-s*0.28,-s*0.6);
    ctx.lineTo(s*0.28,-s*0.6);
    ctx.bezierCurveTo(s*0.24,-s*0.68,s*0.07,-s*0.78,0,-s*1.05);
    ctx.closePath();
    var nose = ctx.createLinearGradient(-s*0.28,0,s*0.28,0);
    nose.addColorStop(0,'#0a6ca0'); nose.addColorStop(0.45,'#d8f8ff'); nose.addColorStop(1,'#0a6ca0');
    ctx.fillStyle = nose; ctx.fill();
    ctx.restore();
  }
  function frame(ts){
    if (!t0) t0 = ts;
    var p = (ts - t0) / DUR;
    if (p > 1.2) { t0 = ts; trail = []; p = 0; }   // trail faded — relaunch
    var h = cv.height, cx = cv.width*0.5 + Math.sin(p*9)*3;
    // accelerating climb: below the fold -> off the top
    var cy = (h + S*2) - (h + S*6) * p * p * (0.35 + 0.65*p);
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (p <= 1) {
      trail.push({x: cx + (Math.random()-0.5)*S*0.08, y: cy + S*0.98, t: Date.now(), r: 2 + Math.random()*3});
    }
    trail = trail.filter(function(q){ return Date.now() - q.t < 300; });
    trail.forEach(function(q){
      var age = (Date.now() - q.t) / 300, a = (1-age)*0.7, r = q.r*(1+age*3);
      var g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
      g.addColorStop(0, 'rgba(255,230,100,' + a + ')');
      g.addColorStop(0.4, 'rgba(255,90,0,' + (a*0.7) + ')');
      g.addColorStop(1, 'rgba(255,20,0,0)');
      ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI*2); ctx.fillStyle = g; ctx.fill();
    });
    if (p <= 1) {
      drawRocket(cx, cy, S);
      /* the telemetry overlay from the atom version, towed below the rocket */
      var alt = Math.round(p*28000).toLocaleString(), spd = Math.round(80 + p*2200);
      ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
      /* ink follows the page theme — black was invisible on dark, green on light */
      ctx.fillStyle = document.documentElement.getAttribute('data-theme') === 'dark'
        ? 'rgba(235,245,255,0.75)' : 'rgba(0,0,0,0.85)';
      ctx.fillText('MCP APPS · A2UI CATALOG', cx, Math.min(h-16, cy + S*2.6));
      ctx.fillText('ALT ' + alt + ' ft · ' + (spd > 380 ? 'MACH 2+' : spd + ' kt'), cx, Math.min(h-4, cy + S*2.6 + 13));
    }
    requestAnimationFrame(frame);
  }
  setTimeout(function(){ requestAnimationFrame(frame); }, 900);
})();
</script>
"""

# Hand-picked demo schemas for the playground preset chips. Every payload
# here is covered by tests/test_mcp_apps_bundle.py::test_presets_render —
# a demo that rots fails CI, it doesn't fail on stage. Injected into
# MCP_APPS_HOST_JS below; chips render in both the hero and the play page.
PLAYGROUND_PRESETS = [
    {"id": "launch", "label": "Launch demo", "payload": {
        "theme": "dark",
        "blocks": [
            {"type": "heading", "level": 2, "text": "Catalog atoms — and curated content — live inside an MCP App"},
            {"type": "iso_fireworks_panel"},
            {"type": "stat_card", "value": "1", "label": "Atom just graduated", "delta": "preview → stable", "is_up": True},
            {"type": "body", "text": "The fireworks on the right are **not a catalog atom** — hand-curated content, rendered through the same block dispatch as everything here. The rocket that used to hold this slot just **graduated** into the catalog as `gdm_rocket_panel`, a stable atom with typed fields (see the Rocket preset). All of it arrived over one **ui/notifications/tool-result** message, exactly as a real MCP server delivers after a tool call."},
            {"type": "chip_group", "chips": [
                {"label": "MCP Apps", "active": True}, {"label": "Apps Script Web"},
                {"label": "Meet Stage"}, {"label": "Chat"}, {"label": "Email"},
                {"label": "PDF"}, {"label": "Side Panel"}, {"label": "Web"}]},
            {"type": "chartjs_bar", "title": "Atoms per surface (stable)",
             "labels": ["GAS Web", "MCP Apps", "Web", "Meet"], "values": [460, 462, 210, 190]},
            {"type": "paragraph", "text": "The sandbox has no `allow-same-origin`: this view cannot read or touch the parent page — true for the curated visual and the catalog atoms alike."},
            {"type": "flashcard_deck", "accent": "#00b8c4", "label_front": "PROTOCOL", "label_back": "ANSWER",
             "cards": [
                {"front": "What delivers this payload?", "back": "ui/notifications/tool-result, sent by the Host after ui/initialize completes."},
                {"front": "What renders it?", "back": "The same renderAtoms() the GAS catalog renderer uses in production — concatenated, not rewritten."},
                {"front": "Where's the model in this loop?", "back": "Between chat and tool call — the view itself only talks to the Host, never the network."}]},
        ]}},
    {"id": "rocket", "label": "Rocket (graduated)", "payload": {
        "theme": "dark",
        "blocks": [
            {"type": "heading", "level": 2, "text": "gdm_rocket_panel — graduated preview → stable"},
            {"type": "gdm_rocket_panel", "side": "right", "loop": True},
            {"type": "body", "text": "This launch animation began as hand-curated, field-less content in this demo's off-catalog slot. It has since **graduated into the catalog**: typed fields, schema validation, a published atom page. This render sets `loop: true` — the original Meet Stage component's ambient relaunch, now a field instead of a fork."},
            {"type": "stat_card", "value": "3", "label": "Typed fields earned", "delta": "side · layer · loop", "is_up": True},
            {"type": "paragraph", "text": "The fireworks in the Launch demo now hold the off-catalog slot this rocket came through. Same doorway, next candidate."},
        ]}},
    {"id": "dashboard", "label": "Ops dashboard", "payload": {
        "theme": "dark",
        "blocks": [
            {"type": "heading", "text": "Ops Review — Q3"},
            {"type": "stat_card", "value": "€2.4M", "label": "Revenue", "delta": "+18%", "is_up": True},
            {"type": "progress_bar", "value": 72, "label": "Quarter target"},
            {"type": "chartjs_bar", "title": "Signups by week", "labels": ["W1", "W2", "W3", "W4"], "values": [120, 180, 240, 310]},
            {"type": "sparkline", "data": [4, 7, 5, 9, 12, 11, 15], "color": "#00f2ff"},
            {"type": "data_grid", "title": "Deployments",
             "columns": [{"header": "Service", "key": "name"}, {"header": "Status", "key": "status"}],
             "rows": [{"name": "web", "status": "live"}, {"name": "meet", "status": "beta"}, {"name": "mcp-apps", "status": "live"}]},
        ]}},
    {"id": "study", "label": "Study kit", "payload": {
        "theme": "dark",
        "blocks": [
            {"type": "heading", "text": "Course map"},
            {"type": "module_map", "title": "A2UI in a day", "columns": 2, "modules": [
                {"title": "Atoms", "description": "The vocabulary", "duration": "10 min", "icon": "🧩"},
                {"title": "Payloads", "description": "JSON in, UI out", "duration": "15 min", "icon": "📦"},
                {"title": "Surfaces", "description": "Eight render targets", "duration": "20 min", "icon": "🖥️"},
                {"title": "MCP Apps", "description": "The chat surface", "duration": "25 min", "icon": "⚡"}]},
            {"type": "progress_bar", "value": 25, "label": "Module 1 of 4"},
            {"type": "flashcard_deck", "accent": "#6366f1", "cards": [
                {"front": "What is an atom?", "back": "A typed UI block an agent can emit as JSON."},
                {"front": "What renders it here?", "back": "The catalog renderer, inside a sandboxed MCP Apps view."}]},
        ]}},
    {"id": "airspace", "label": "Airspace radar", "payload": {
        "theme": "dark",
        "blocks": [
            {"type": "adsb_feed", "name": "adsb1", "refresh": 15},
            {"type": "metar_feed", "name": "wx1", "station": "LFBO"},
            {"type": "airspace_command_deck", "height": "fullscreen",
             "data_source": "adsb1", "weather_source": "wx1",
             "chyron_title": "LFBO TMA", "chyron_subtitle": "Toulouse Blagnac Approach Control",
             "ticker_text": "✈ A2UI CATALOG PLAYGROUND · MCP APPS VIEW · LIVE ADS-B VIA DECLARED DATA PROXY · SIMULATED UNTIL THE FEED ANSWERS ✈"}]}},
    {"id": "editorial", "label": "Editorial", "payload": {
        "theme": "dark",
        "blocks": [
            {"type": "article_hero", "title": "The Meeting Is the Interface", "subtitle": "Notes on agent-native UI"},
            {"type": "quote", "text": "The catalog is a vocabulary. The payload is a sentence.", "attribution": "a2uithoughts.md"},
            {"type": "timeline", "title": "How we got here", "events": [
                {"date": "May 2026", "label": "GAS jail", "text": "One URL renders a full app."},
                {"date": "June 2026", "label": "Meet Stage", "text": "Same atoms, broadcast to every screen."},
                {"date": "July 2026", "label": "MCP Apps", "text": "Same renderer, inside the chat surface."}]},
            {"type": "key_takeaways", "items": [
                "Declarative payloads travel anywhere",
                "One renderer source, eight surfaces",
                "Paste a schema — that IS the demo"]},
        ]}},
    {"id": "ariane", "label": "Ariane 6", "payload": {
        "theme": "dark",
        "blocks": [{"type": "geo_iso_rocket_launch"}]}},
]


# Host-side handshake + playground logic, shared VERBATIM by the surface-page
# hero and the full-screen play page (same element ids in both DOMs) — one
# implementation, zero drift. Substituted into both page templates below.
MCP_APPS_HOST_JS = r"""
(function () {
  var iframe = document.getElementById('mcp-view');
  var dot = document.getElementById('mcp-status-dot');
  var text = document.getElementById('mcp-status-text');

  function setStatus(cls, msg) {
    dot.className = 'mcp-status-dot' + (cls ? ' ' + cls : '');
    text.textContent = msg;
  }

  // Presets injected from PLAYGROUND_PRESETS in the generator — every payload
  // is CI-rendered through the real bundle. PRESETS[0] is the Launch demo and
  // doubles as the default fixture, so the flagship demo is itself tested.
  var PRESETS = __MCP_APPS_PRESETS__;
  var FIXTURE = {
    content: [{ type: 'text', text: 'Rendered A2UI atoms in the MCP Apps view.' }],
    structuredContent: PRESETS[0].payload
  };

  // ---- playground wiring ----
  var editor = document.getElementById('mcp-playground-json');
  var renderBtn = document.getElementById('mcp-play-render');
  var linkBtn = document.getElementById('mcp-play-link');
  var editorTouched = false;
  if (typeof editor !== 'undefined' && editor) {
    editor.addEventListener('input', function () { editorTouched = true; });
  }

  // ── Create short link: the HUMAN consent gate (mirror of the agent-side
  // acknowledge_storage schema requirement). Two-step, in-page, terms first.
  var publishBtn = document.getElementById('mcp-play-publish');
  if (publishBtn) publishBtn.addEventListener('click', function () {
    errEl.textContent = '';
    if (publishBtn.getAttribute('data-armed') !== '1') {
      publishBtn.setAttribute('data-armed', '1');
      publishBtn.textContent = 'Store & create — yes';
      errEl.textContent = 'Short links work by STORING this payload on a2uicatalog.ai for one week. ' +
        'Anyone with the link can view it. You get a delete code to remove it early. ' +
        'Click again to proceed, or wait to cancel.';
      setTimeout(function () {
        publishBtn.setAttribute('data-armed', '0');
        publishBtn.textContent = 'Short link…';
      }, 15000);
      return;
    }
    publishBtn.setAttribute('data-armed', '0');
    publishBtn.textContent = 'Short link…';
    var payload;
    try { payload = normalize(JSON.parse(editor.value)); }
    catch (e) { errEl.textContent = 'Invalid JSON: ' + e.message; return; }
    errEl.textContent = 'Publishing…';
    fetch('/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 'pub-web', method: 'tools/call',
        params: { name: 'publish_url', arguments: { payload: payload, acknowledge_storage: true } } }) })
      .then(function (r) { return r.json(); })
      .then(function (resp) {
        var sc = resp && resp.result && resp.result.structuredContent;
        if (!sc || !sc.ok) { errEl.textContent = (sc && sc.error) || 'publish failed'; return; }
        var short = sc.short_url + location.hash;
        navigator.clipboard.writeText(short)['catch'](function () {});
        errEl.textContent = 'Copied: ' + short + ' — stored until ' + sc.stored_until +
          '. Delete code (shown once, save it): ' + sc.delete_token;
      })
      ['catch'](function (e) { errEl.textContent = String(e && e.message || e); });
  });
  var errEl = document.getElementById('mcp-play-err');

  // Public hook: the surface page's atom gallery loads examples through this.
  window.__a2uiPlaygroundLoad = function (payload) {
    errEl.textContent = '';
    editor.value = JSON.stringify(normalize(payload), null, 2);
    if (viewReady) send(payload);
  };

  var presetBox = document.getElementById('mcp-presets');
  if (presetBox) {
    PRESETS.forEach(function (p) {
      var btn = document.createElement('button');
      btn.className = 'mcp-preset-chip';
      btn.textContent = p.label;
      btn.addEventListener('click', function () {
        errEl.textContent = '';
        editor.value = JSON.stringify(normalize(p.payload), null, 2);
        if (viewReady) send(p.payload);
      });
      presetBox.appendChild(btn);
    });
  }

  var viewReady = false;
  var hashDone = false;
  var hashPayload = null;

  // Be generous with pasted schemas: a full {"blocks": []} payload, a bare
  // array of blocks, or a single block object all render. Copy-paste from a
  // post should just work.
  function normalize(payload) {
    if (Array.isArray(payload)) return { theme: __BARE_THEME__, blocks: payload };
    // Envelopes pass through UNTOUCHED — the view decodes/boots them itself.
    // Without this, a wired surface (type, no blocks) got wrapped as a single
    // unknown ATOM (the black-page incident, 2026-07-11).
    if (payload && (payload.type === 'a2ui_wired_surface' ||
                    ((payload.version === '1.0' || payload.version === 'v1.0') && payload.createSurface))) {
      // Session token from the link (&t=): injected as app.session so the
      // view's action transport namespaces the store per tournament/session.
      var tk = (location.hash.match(/[#&]t=([\w-]{1,64})/) || [])[1];
      if (tk && payload.type === 'a2ui_wired_surface') {
        var appCfg = {};
        Object.keys(payload.app || {}).forEach(function (k) { appCfg[k] = payload.app[k]; });
        appCfg.session = tk;
        var wrapped = {};
        Object.keys(payload).forEach(function (k) { wrapped[k] = payload[k]; });
        wrapped.app = appCfg;
        return wrapped;
      }
      return payload;
    }
    if (payload && !payload.blocks && (payload.type || payload.component)) {
      return { theme: __BARE_THEME__, blocks: [payload] };
    }
    return payload || {};
  }

  function send(payload) {
    payload = normalize(payload);
    iframe.contentWindow.postMessage({
      jsonrpc: '2.0',
      method: 'ui/notifications/tool-result',
      params: {
        content: [{ type: 'text', text: 'Rendered A2UI atoms in the MCP Apps view.' }],
        structuredContent: payload
      }
    }, '*');
    setStatus('live', 'Rendered ' + ((payload.blocks || []).length) + ' blocks via ui/notifications/tool-result');
  }

  function maybeStart() {
    if (!viewReady || !hashDone) return;
    var payload = normalize(hashPayload || FIXTURE.structuredContent);
    editor.value = JSON.stringify(payload, null, 2);
    send(payload);
  }

  // #p= in the fragment: gzip + base64url, '=' stripped — the exact encoding
  // scripts/make_url.py emits, so agents can mint playground links with the
  // existing tooling.
  function b64uToBytes(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  (function decodeHash() {
    // ?id= — a published short link (publish_url): payload BY REFERENCE from
    // /s/<id>.json, no size ceiling, nothing in the fragment but the session.
    var pid = (location.search.match(/[?&]id=([a-z0-9][a-z0-9-]{2,63})/) || [])[1];
    if (pid) {
      // Published links are END-USER artifacts: hide the dev chrome (chip bar,
      // payload drawer) unless ?chrome=1 asks for it back. #p= playground
      // links keep their chrome — that's the workbench.
      if (!/[?&]chrome=1/.test(location.search)) {
        document.querySelectorAll('.play-bar, .play-drawer, #mcp-drawer-toggle')
          .forEach(function (el) { el.style.display = 'none'; });
        // Keep the SHORT url in the address bar (what was shared = what is
        // seen = what gets re-shared). Same-origin path swap, session
        // fragment preserved.
        try { history.replaceState(null, '', '/s/' + pid + location.hash); } catch (e) {}
      }
      fetch('/s/' + pid + '.json')
        .then(function (r) { if (!r.ok) throw 0; return r.json(); })
        .then(function (j) { hashPayload = j; hashDone = true; maybeStart(); })
        .catch(function () {
          setStatus('err', 'Published link unknown or expired (links live one week)');
          hashDone = true; maybeStart();
        });
      return;
    }
    var m = location.hash.match(/[#&]p=([^&]+)/);
    if (!m || typeof DecompressionStream === 'undefined') { hashDone = true; maybeStart(); return; }
    try {
      var stream = new Blob([b64uToBytes(m[1])]).stream().pipeThrough(new DecompressionStream('gzip'));
      new Response(stream).text().then(function (txt) {
        try { hashPayload = JSON.parse(txt); } catch (e) { hashPayload = null; }
        hashDone = true; maybeStart();
      }).catch(function () { hashDone = true; maybeStart(); });
    } catch (e) { hashDone = true; maybeStart(); }
  })();

  renderBtn.addEventListener('click', function () {
    errEl.textContent = '';
    var payload;
    try { payload = JSON.parse(editor.value); }
    catch (e) { errEl.textContent = 'Invalid JSON: ' + e.message; return; }
    if (!viewReady) { errEl.textContent = 'View not ready yet'; return; }
    send(payload);
  });

  linkBtn.addEventListener('click', function () {
    errEl.textContent = '';
    // Page loaded from a PUBLISHED link and payload untouched: copy the short
    // form — that copy already exists, no new storage event. Everything else
    // copies the long nothing-stored data-URL; publishing is the explicit
    // "Short link…" flow above, never a side effect of copying.
    var pubId = (location.search.match(/[?&]id=([a-z0-9][a-z0-9-]{2,63})/) || [])[1]
             || (location.pathname.match(/^\/s\/([a-z0-9][a-z0-9-]{2,63})$/) || [])[1];
    if (pubId && !editorTouched) {
      var short = 'https://a2uicatalog.ai/s/' + pubId + location.hash;
      navigator.clipboard.writeText(short).then(function () {
        errEl.textContent = 'Short link copied';
      })['catch'](function () { errEl.textContent = short; });
      return;
    }
    var payload;
    try { payload = normalize(JSON.parse(editor.value)); }
    catch (e) { errEl.textContent = 'Invalid JSON: ' + e.message; return; }
    if (typeof CompressionStream === 'undefined') { errEl.textContent = 'Link encoding needs a newer browser'; return; }
    var stream = new Blob([JSON.stringify(payload)]).stream().pipeThrough(new CompressionStream('gzip'));
    new Response(stream).arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf);
      var bin = '';
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      var enc = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      var url = location.origin + location.pathname + '#p=' + enc;
      navigator.clipboard.writeText(url).then(function () {
        linkBtn.textContent = 'Copied ✓';
        setTimeout(function () { linkBtn.textContent = 'Copy link'; }, 2000);
      }).catch(function () { errEl.textContent = url; });
    });
  });

  window.addEventListener('message', function (ev) {
    if (ev.source !== iframe.contentWindow) return;
    var msg = ev.data;
    if (!msg || msg.jsonrpc !== '2.0') return;

    if (msg.method === 'ui/initialize') {
      setStatus('', 'Handshake: ui/initialize received, replying…');
      iframe.contentWindow.postMessage({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          protocolVersion: '2026-01-26',
          hostContext: { theme: __BARE_THEME__, displayMode: 'inline' },
          capabilities: { serverTools: {}, logging: {} }
        }
      }, '*');
      return;
    }

    if (msg.method === 'ui/notifications/initialized') {
      setStatus('', 'View ready — delivering payload…');
      viewReady = true;
      maybeStart();
      return;
    }

    // ui/open-link (spec: View asks the host to open a URL). Films use it to reach the export page,
    // because this host's sandbox, like Claude's, has no allow-downloads. https only.
    if (msg.method === 'ui/open-link' && msg.id !== undefined) {
      var link = msg.params && msg.params.url;
      if (typeof link !== 'string' || !/^https:\/\//.test(link)) {
        iframe.contentWindow.postMessage({ jsonrpc: '2.0', id: msg.id,
          error: { code: -32602, message: 'only https links can be opened' } }, '*');
        return;
      }
      window.open(link, '_blank', 'noopener');   // returns null with noopener, so there is nothing to check
      iframe.contentWindow.postMessage({ jsonrpc: '2.0', id: msg.id, result: {} }, '*');
      return;
    }

    // View->host tools/call (wired-transport v0.1): forward to /mcp (same
    // origin) and reply with the matching JSON-RPC id. Only app-callable
    // tools pass — the spec's host-side visibility enforcement.
    if (msg.method === 'tools/call' && msg.id !== undefined) {
      var APP_TOOLS = { store_append: 1, store_read: 1, store_clear: 1, render_ping: 1, distill_document: 1 };
      var toolName = msg.params && msg.params.name;
      if (!APP_TOOLS[toolName]) {
        iframe.contentWindow.postMessage({ jsonrpc: '2.0', id: msg.id,
          error: { code: -32601, message: 'tool not app-callable from this host: ' + toolName } }, '*');
        return;
      }
      fetch('/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: msg.id, method: 'tools/call', params: msg.params }) })
        .then(function (r) { return r.json(); })
        .then(function (resp) { iframe.contentWindow.postMessage(resp, '*'); })
        .catch(function (e) {
          iframe.contentWindow.postMessage({ jsonrpc: '2.0', id: msg.id,
            error: { code: -32603, message: String(e && e.message || e) } }, '*');
        });
      return;
    }
  });

  setTimeout(function () {
    if (dot.className.indexOf('live') === -1) {
      setStatus('err', 'No response from view — check console');
    }
  }, 5000);
})();
""".strip()


# Full-screen play page — the catalog playground for MCP Apps. Edge-to-edge
# View (like a GAS ?p= link renders full-page), floating chip bar, payload
# drawer. Same element ids as the hero -> same MCP_APPS_HOST_JS verbatim.
MCP_APPS_PLAY_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#5051cf">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>A2UI Live Renderer — the catalog playground for MCP Apps</title>
  <meta name="description" content="Full-screen A2UI renderer running as a spec-conformant MCP Apps View. Paste a payload, or open a #p= link minted by scripts/make_url.py.">
__SITE_HEAD_JS__
  <style>__SITE_BASE_CSS__
  /* Playground layout: the site's own sticky header on top, a slim status bar under it, the
     renderer fills the rest. (The old floating chip bar sat ON TOP of the rendered page and
     used a hard-coded dark palette that matched nothing else on the site.) */
  html,body{height:100%}
  body{display:flex;flex-direction:column;overflow:hidden}
  .site-header{flex:0 0 auto}
  .play-sub{flex:0 0 auto;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 24px;background:var(--surface);border-bottom:1px solid var(--border)}
  .play-sub .hdr-spacer{margin-right:auto}
  #mcp-view{flex:1 1 auto;min-height:0;width:100%;border:0;background:#fff}
  .play-chip{display:inline-flex;align-items:center;gap:8px;background:var(--surface-2);border:1px solid var(--border);border-radius:999px;padding:5px 14px;font-size:12px;font-weight:650;letter-spacing:.02em;color:var(--text-muted);text-decoration:none}
  a.play-chip:hover,label.play-chip:hover{border-color:var(--accent);color:var(--accent)}
  label.play-chip{cursor:pointer}
  .play-title{font-size:13px;font-weight:700;color:var(--text)}
  .mcp-status-dot{width:8px;height:8px;border-radius:50%;background:var(--text-muted);flex-shrink:0;transition:background .2s}
  .mcp-status-dot.live{background:var(--positive);box-shadow:0 0 8px color-mix(in oklch,var(--positive) 60%,transparent)}
  .mcp-status-dot.err{background:var(--negative)}
  #mcp-drawer-toggle{display:none}
  .play-drawer{position:fixed;top:var(--play-top,96px);right:0;bottom:0;width:min(560px,94vw);background:var(--surface);border-left:1px solid var(--border);box-shadow:var(--shadow);padding:18px;transform:translateX(100%);transition:transform .25s ease;z-index:50;display:flex;flex-direction:column;gap:12px}
  #mcp-drawer-toggle:checked ~ .play-drawer{transform:translateX(0)}
  .play-drawer-label{font-size:12px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--accent)}
  .play-drawer textarea{flex:1;width:100%;background:var(--code-bg);border:1px solid var(--border);border-radius:8px;padding:12px 14px;font-family:ui-monospace,'SF Mono',Monaco,monospace;font-size:12.5px;line-height:1.55;color:var(--text);resize:none}
  .play-drawer textarea:focus{outline:none;border-color:var(--accent)}
  .play-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
  .mcp-play-btn{padding:8px 20px;border-radius:8px;border:none;background:var(--accent);color:var(--accent-contrast);cursor:pointer;font-size:13px;font-weight:700}
  .mcp-play-btn:hover{filter:brightness(1.08)}
  .mcp-play-btn.ghost{background:transparent;border:1px solid var(--border);color:var(--text-muted)}
  .mcp-play-btn.ghost:hover{border-color:var(--accent);color:var(--accent);filter:none}
  .mcp-play-err{font-size:12px;color:var(--negative);min-height:16px;flex:1}
  .mcp-presets{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}
  .mcp-preset-chip{padding:5px 14px;border-radius:999px;border:1px solid var(--border);background:transparent;color:var(--text-muted);cursor:pointer;font-size:12px;font-weight:700;letter-spacing:.03em}
  .mcp-preset-chip:hover{border-color:var(--accent);color:var(--accent)}
  @media (max-width:640px){.play-sub{padding:8px 16px}}
  </style>
</head>
<body>
__SITE_HEADER__
  <div class="play-sub">
    <span class="play-title">Live renderer</span>
    <span class="play-chip"><span class="mcp-status-dot" id="mcp-status-dot"></span><span id="mcp-status-text">Connecting…</span></span>
    <span class="hdr-spacer"></span>
    <a class="play-chip" href="/surfaces/mcp-apps/">About MCP Apps</a>
    <label class="play-chip" for="mcp-drawer-toggle">✏ Payload</label>
  </div>

  <!-- allow-same-origin + src on play.a2uicatalog.ai: see the hero-embed
       template's own comment above (this file, ~line 1825) for the full
       "why here, not a2uicatalog.ai itself" reasoning -- same bundle,
       same iframe, same rationale, both templates kept in sync by hand
       like every other sandbox/src change to #mcp-view. -->
  <iframe id="mcp-view" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation" src="https://play.a2uicatalog.ai/renderer-bundle?v=__BUNDLE_HASH__" title="A2UI MCP Apps view"></iframe>

  <input type="checkbox" id="mcp-drawer-toggle">
  <aside class="play-drawer">
    <div class="play-drawer-label">Paste an A2UI payload — full {"blocks": []}, a bare array, or a single block</div>
    <div class="mcp-presets" id="mcp-presets"></div>
    <textarea id="mcp-playground-json" spellcheck="false" aria-label="A2UI payload JSON"></textarea>
    <div class="play-row">
      <button class="mcp-play-btn" id="mcp-play-render">Render →</button>
      <button class="mcp-play-btn ghost" id="mcp-play-link">Copy link</button>
      <button class="mcp-play-btn ghost" id="mcp-play-publish">Short link…</button>
      <span class="mcp-play-err" id="mcp-play-err"></span>
    </div>
  </aside>

__SITE_FOOT_JS__
<script>
// Keep the payload drawer flush under the header + status bar, whatever height they wrap to.
(function(){function fit(){var h=document.querySelector('.site-header'),s=document.querySelector('.play-sub');
  if(h&&s)document.documentElement.style.setProperty('--play-top',(h.offsetHeight+s.offsetHeight)+'px')}
  addEventListener('resize',fit);addEventListener('load',fit);fit()})();
</script>
<script>
__MCP_APPS_HOST_JS__
</script>
__MCP_GLOW__
</body>
</html>
"""


def _mcp_apps_host_js(bare_theme="'dark'"):
    """Host JS with the CI-tested demo presets injected. bare_theme is a JS expression: the theme given to a pasted bare
    block or array and reported in hostContext. The hero embeds keep 'dark' (some atoms are tuned for a dark ground); the
    full-screen play page passes the page's own theme, so a tiny payload from /try does not sit on a black stage."""
    return MCP_APPS_HOST_JS.replace(
        "__MCP_APPS_PRESETS__", json.dumps(PLAYGROUND_PRESETS, ensure_ascii=False)).replace("__BARE_THEME__", bare_theme)


_CURSOR_GLOW_CACHE = None

def _cursor_glow_html():
    """Site-wide cursor glow = the catalog's OWN cursor_glow atom, rendered at
    build time via Node from the real atoms_effects.gs source (no hand-fork).
    The atom emits its closer as <\\/script> for GAS's innerHTML injection
    path; a STATIC page needs the literal closer or the element never
    terminates (mirror image of the 2026-07-10 bundle bug) — hence the
    unescape. Empty string (with a loud warning) if Node is unavailable."""
    global _CURSOR_GLOW_CACHE
    if _CURSOR_GLOW_CACHE is not None:
        return _CURSOR_GLOW_CACHE
    import subprocess
    effects = (ROOT / "apps-script-surface" / "gas-wired-renderer" / "atoms_effects.gs").read_text()
    anchor = "_RENDERERS['cursor_glow'] = function"
    start = effects.index(anchor)
    i = effects.index("{", start)
    depth = 0
    while i < len(effects):
        if effects[i] == "{":
            depth += 1
        elif effects[i] == "}":
            depth -= 1
            if depth == 0:
                break
        i += 1
    fn = effects[start:i + 1] + ";"
    # v0.3: brand indigo (the atom's own default colour), dark-tuned screen
    # blend; the light theme re-blends it via the SITE_BASE_CSS override.
    js = ("var _RENDERERS = {};\n" + fn +
          "\nconsole.log(_RENDERERS['cursor_glow']({colour:'#6366f1', size: 460, opacity: 0.12}));")
    try:
        out = subprocess.run(["node", "-e", js], capture_output=True, text=True, timeout=30)
        assert out.returncode == 0, out.stderr
        _CURSOR_GLOW_CACHE = out.stdout.strip().replace("<\\/script>", "</script>")
    except Exception as e:
        print(f"WARNING: cursor_glow render failed ({e}) — pages ship WITHOUT the glow", file=sys.stderr)
        _CURSOR_GLOW_CACHE = ""
    return _CURSOR_GLOW_CACHE


def generate_surface_page(surface, atoms, total=None):
    # total = the published catalogue size; a per-surface count is always shown as "X of N" (N from the catalogue, never typed)
    total = total or len(atoms)
    display = SURFACE_NAMES.get(surface, surface)
    seo_title, seo_desc = SURFACE_SEO.get(surface, (
        f"A2UI on {display}: {len(atoms)} of {total} components — A2UI Atomic Catalog",
        f"{len(atoms)} of the {total} A2UI Atomic Catalog components render on {display}, each with a live "
        f"preview, so an AI agent can show real UI there instead of generating HTML."))
    seo_title, seo_desc = seo_title.format(n=len(atoms), total=total), seo_desc.format(n=len(atoms), total=total)
    seo_jsonld = json.dumps({"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "@id": f"https://a2uicatalog.ai/surfaces/{surface}/",
         "url": f"https://a2uicatalog.ai/surfaces/{surface}/", "name": seo_title, "description": seo_desc,
         "isPartOf": {"@type": "WebSite", "name": "A2UI Catalog", "url": "https://a2uicatalog.ai/"},
         "numberOfItems": len(atoms)},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "A2UI Catalog", "item": "https://a2uicatalog.ai/"},
            {"@type": "ListItem", "position": 2, "name": display, "item": f"https://a2uicatalog.ai/surfaces/{surface}/"}]},
    ]}, ensure_ascii=False).replace("</", "<\\/")
    is_gas  = surface in GAS_SURFACES
    hero    = (MCP_APPS_HERO_HTML.replace("__BUNDLE_HASH__", _bundle_hash())
               .replace("__MCP_APPS_HOST_JS__", _mcp_apps_host_js())
               if surface == "mcp-apps" else
               CLAUDE_CODE_NOTE_HTML if surface == "claude-code" else
               ANDROID_NOTE_HTML if surface == "android" else
               SLIDES_NOTE_HTML if surface in ("slides", "pptx") else "")
    # The same iso_fireworks_panel that runs inside the sandboxed MCP Apps
    # view, now rendered by the PAGE itself — a fixed right-half overlay over
    # the viewport rather than the iframe. Dogfooding: the page about atoms
    # rendering everywhere is itself drawn by one. pointer-events:none, so it
    # never intercepts a click on the playground beneath it.
    if surface == "mcp-apps" and _web_renderer is not None:
        hero = _web_renderer.render([{"type": "iso_fireworks_panel"}]) + hero
    atoms_lead = (
        f"{len(atoms)} of {total} catalog atoms also render on this surface"
        if hero else f"{len(atoms)} of {total} atoms available on this surface"
    )

    is_playground = surface == "mcp-apps"
    items_html = ""
    gallery_examples = {}
    for atom in atoms:
        atom_type    = atom.get("type", "")
        desc         = atom.get("compact_description") or atom.get("description", "")
        display_name = atom_type.replace("_", " ").title()
        has_preview  = (atom_type in _RENDERER_TYPES and _web_renderer is not None
                        and not is_gas and not is_playground)

        if is_playground:
            # Astryx move, on our own rails: the gallery is a LIST on the
            # left of your scroll; the render happens in the live MCP Apps
            # view at the top. Example payloads ship in one map below.
            block = dict(_EXAMPLE_BLOCKS.get(atom_type)
                         or _aa_example(json.loads(example_payload(atom))))
            block["component"] = atom_type
            gallery_examples[atom_type] = block
            action = (f'<button class="try-btn a2ui-render-btn" data-atom="{atom_type}">'
                      f'Render in live view ↑</button>')
        elif has_preview:
            action = live_preview(atom)
        else:
            url    = make_renderer_url(atom)
            action = f'<a class="try-btn" href="{url}" target="_blank" rel="noopener">Try it live →</a>'

        items_html += f"""
<div class="surface-atom">
  <div class="sa-header">
    <a class="sa-name" href="/atoms/{atom_type}/">{display_name}</a>
    <p class="sa-desc">{desc}</p>
  </div>
  {action}
</div>"""

    gallery_script = ""
    if is_playground and gallery_examples:
        examples_json = json.dumps(gallery_examples, ensure_ascii=False).replace("</script", "<\\/script")
        gallery_script = f"""<script>
// catalogue-left / render-right: each gallery item loads its example into
// the live MCP Apps view at the top (window.__a2uiPlaygroundLoad from the
// shared host JS).
var A2UI_GALLERY_EXAMPLES = {examples_json};
document.addEventListener('click', function (e) {{
  var btn = e.target.closest('.a2ui-render-btn');
  if (!btn) return;
  var block = A2UI_GALLERY_EXAMPLES[btn.dataset.atom];
  if (!block || !window.__a2uiPlaygroundLoad) return;
  var siteTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  window.__a2uiPlaygroundLoad({{ theme: siteTheme, blocks: [block] }});
  var frame = document.querySelector('.mcp-host-frame');
  if (frame) frame.scrollIntoView({{ behavior: 'smooth' }});
}});
</script>"""

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#5051cf">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>{html.escape(seo_title)}</title>
  <meta name="description" content="{html.escape(seo_desc, quote=True)}">
  <link rel="canonical" href="https://a2uicatalog.ai/surfaces/{surface}/">
  <script type="application/ld+json">{seo_jsonld}</script>
  {SITE_HEAD_JS}
  {PAGE_CSS}
  <style>
  .surface-atom{{border-bottom:1px solid var(--border);padding:28px 0}}
  .surface-atom:last-child{{border-bottom:none}}
  .sa-name{{font-size:1.1rem;font-weight:700;color:var(--text);text-decoration:none}}
  .sa-name:hover{{color:var(--accent)}}
  .sa-desc{{font-size:14px;color:var(--muted);margin:4px 0 12px}}
  .preview-box{{background:#fff;border:1px solid var(--border);border-radius:10px;padding:24px;color:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.6}}
  .preview-box *{{max-width:100%}}
  .preview-box [class$="-track"]{{max-width:none}}
  </style>
</head>
<body>
  {site_header("playground" if surface == "mcp-apps" else "")}
  <div class="wrap">
  <nav class="crumb">
    <a href="/">A2UI Catalog</a> / surfaces / {surface}
  </nav>

  <h1>{display}</h1>
  {hero}
  <p class="desc">{atoms_lead}</p>

  {items_html}

  <footer>
    <span>A2UI Atomic Catalog · <a href="https://github.com/a2uicatalog/a2ui">github.com/a2uicatalog/a2ui</a> · Maintained by <a href="https://www.linkedin.com/in/curtiskrygier" rel="me author">Curtis Krygier</a></span>
    <span><strong>A2UI is an open protocol (a2ui.org). a2uicatalog.ai is an independent catalogue of components built on it.</strong> Independent, unofficial catalog — not affiliated with, endorsed by, or sponsored by Google, Anthropic or OpenAI. A2UI is Google's protocol; official spec at <a href="https://a2ui.org">a2ui.org</a>. MCP is Anthropic's protocol; Claude, the Claude logo and Anthropic are trademarks of Anthropic PBC. ChatGPT and OpenAI are trademarks of OpenAI, L.L.C. All other marks belong to their respective owners.</span>
    <span><a href="/.well-known/ai-catalog.json">ARD catalog JSON</a></span>
  </footer>
  </div>
  {SITE_FOOT_JS}
{gallery_script}
{_cursor_glow_html()}
</body>
</html>"""


# Film export page (2026-10-06). A host's sandbox (Claude, ChatGPT, this site's own playground) has no
# allow-downloads, so a film's MP4/GIF buttons in a host ask it to open THIS page (ui/open-link) with the film in
# the fragment (#p=, gzip + base64url; &k=mp4|gif starts that export). Here the film is painted into the
# same-origin renderer bundle, the exporter (/vendors/client-export/, lazy-loaded) runs in the visitor's own
# browser, and the file downloads normally. Nothing is uploaded or stored.
#
# The page is served from the play address. The same file is written to public/ and public-play/; on an address not listed
# in the page (a2uicatalog.ai included) it forwards to the play address, fragment included, so existing links keep working.
# schemaestro.com/export frames the page under its own header, so a framed page leaves its heading and footer out.
EXPORT_ORIGIN = "https://play.a2uicatalog.ai"
EXPORT_PAGE_FILES = ("client_export.min.js", "film_vtt.js", "LICENSES.md")
MCP_APPS_EXPORT_HTML = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Export film · A2UI Catalog</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; background: #0b0d12; color: #eef1f7; font: 15px/1.5 system-ui, -apple-system, Segoe UI, sans-serif; }
  main { max-width: 980px; margin: 0 auto; padding: 16px; }
  h1 { font-size: 1.1rem; margin: 4px 0 2px; } h1 span { color: #8d98ff; }
  #cap { margin: 0 0 12px; } #cap button { font: inherit; background: #1a1f2b; color: #eef1f7; border: 1px solid #3b4358; border-radius: 999px; padding: 4px 14px; cursor: pointer; } #cap .hint { color: #97a0b2; font-size: .8rem; }
  #st { color: #97a0b2; min-height: 1.5em; margin: 0 0 12px; } #st.err { color: #ff6b81; }
__LOADER_CSS__
  .ldw { height: 56px; margin: 0 0 4px; opacity: 1; transition: opacity var(--motion-base) var(--motion-ease-exit); } .ldw.done { opacity: 0; visibility: hidden; }
  .ldw .ld { width: 48px; height: 48px; --accent: #8d98ff; --accent-2: #2ac4ce; }
  :root { --motion-base: 300ms; --motion-ease-exit: cubic-bezier(.4,0,1,1); }
  @media (prefers-reduced-motion: reduce) { .ldw { transition: none; } }
  iframe { width: 100%; height: 80vh; border: 0; display: block; background: transparent; }
  footer { color: #97a0b2; font-size: .8rem; margin-top: 10px; } a { color: #8d98ff; }
  .framed h1, .framed footer { display: none; }
</style>
<script>if (self !== top) document.documentElement.className = 'framed';</script>
</head>
<body>
<main>
  <h1>A2UI <span>film export</span></h1>
  <div class="ldw" id="ldw">__LOADER_HTML__</div>
  <p id="st">Loading the film…</p>
  <p id="cap" hidden><button id="capb" type="button">Captions (.vtt)</button> <span class="hint">Same words and timing as the film, for the MP4 you save.</span></p>
  <iframe id="view" src="/surfaces/mcp-apps/renderer-bundle.html" title="Film"></iframe>
  <footer>Encoded in this browser; nothing is uploaded. <a href="https://a2uicatalog.ai/">a2uicatalog.ai</a></footer>
</main>
<script>
(function () {
  if (!/^(play\.a2uicatalog\.ai|localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)$/.test(location.hostname)) {
    location.replace('__EXPORT_ORIGIN__/surfaces/mcp-apps/export/' + location.hash);
    return;
  }
  var st = document.getElementById('st'), fr = document.getElementById('view');
  var ldw = document.getElementById('ldw');
  function say(t, err) { st.textContent = t; st.className = err ? 'err' : ''; ldw.classList.add('done'); }
  var h = location.hash.slice(1), p = (h.match(/(?:^|&)p=([^&]+)/) || [])[1], k = (h.match(/(?:^|&)k=(mp4|gif)(?:&|$)/) || [])[1];
  if (!p) { say('There is no film in this link.', 1); return; }
  function unb64u(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a;
  }
  var payloadP = new Response(new Blob([unb64u(p)]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(JSON.parse);
  var libP = null;
  function lib() {
    return libP || (libP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = '/vendors/client-export/client_export.min.js';
      s.onload = function () { res(window.ClientExport); }; s.onerror = function () { libP = null; rej(new Error('could not load the exporter')); };
      document.head.appendChild(s);
    }));
  }
  function slug(t) { return String(t || 'film').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'film'; }
  var title = 'film', busy = false, vtt = '';
  function save(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); return name;
  }
  function loadVtt() {
    return new Promise(function (res, rej) {
      if (window.FilmVtt) return res(window.FilmVtt);
      var s = document.createElement('script'); s.src = '/vendors/client-export/film_vtt.js';
      s.onload = function () { res(window.FilmVtt); }; s.onerror = function () { rej(new Error('no captions module')); };
      document.head.appendChild(s);
    });
  }
  // Captions beside the MP4: built from the film's own text and the keyframes the player holds; hidden when there are no cues.
  function offerCaptions(payload, w) {
    loadVtt().then(function (FV) {
      var C = FV.configFromScripts(w.document);
      if (!C) return;
      var v = FV.filmToVtt(payload, C);
      if (v.indexOf('-->') < 0) return;
      vtt = v;
      document.getElementById('cap').hidden = false;
      document.getElementById('capb').onclick = function () { say('Saved ' + save(new Blob([vtt], { type: 'text/vtt' }), slug(title) + '.vtt') + '.'); };
    }).catch(function () {});
  }
  // window.A2UIExport for the painted film: its MP4/GIF buttons call this. Capture runs on animation frames,
  // which stop while the tab is hidden, so the export waits until the visitor comes back (and says so).
  function run(root, kind, progress) {
    if (busy) return Promise.reject(new Error('already exporting'));
    busy = true;
    var name = kind === 'gif' ? 'GIF' : 'Video', lock = null;
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { lock = l; }, function () {}); } catch (e) {}
    say(name + ': rendering frames, keep this tab open…');
    return lib().then(function (CE) {
      var f = CE.findFilm(root.ownerDocument, root);
      function onP(d, n) { if (progress) progress(d, n); say(name + ' ' + Math.round(100 * d / (n || 1)) + '%' + (document.hidden ? ' (paused: tab hidden)' : '')); }
      return kind === 'gif' ? CE.exportGif(f, { onProgress: onP })
        : CE.exportVideo(f, { onProgress: onP }).then(function (r) { return r.blob; });
    }).then(function (blob) {
      var ext = blob.type.indexOf('gif') >= 0 ? 'gif' : (blob.type.indexOf('webm') >= 0 ? 'webm' : 'mp4');
      var nm = save(blob, slug(title) + '.' + ext);
      say('Saved ' + nm + '.' + (vtt && ext !== 'gif' ? ' The Captions (.vtt) button saves the matching subtitles.' : ' Press MP4 or GIF under the film for another.'));
    }, function (e) { say('Export failed: ' + (e && e.message || e), 1); throw e; })
      .finally(function () { busy = false; if (lock) lock.release().catch(function () {}); });
  }
  window.addEventListener('message', function (ev) {
    if (ev.source !== fr.contentWindow) return;
    var m = ev.data;
    if (m && m.method === 'ui/notifications/size-changed' && m.params && m.params.height) fr.style.height = Math.ceil(m.params.height) + 'px';
  });
  fr.addEventListener('load', function () {
    payloadP.then(function (payload) {
      title = payload.title || 'film';
      var w = fr.contentWindow;
      w.A2UIExport = { kinds: ['mp4', 'gif'], run: run };   // before painting: the film reads it when it starts
      w._A2UI_PAINT(payload);
      var root = w.document.querySelector('.mt-root');
      if (!root) { say('This link has no film to export.', 1); return; }
      offerCaptions(payload, w);
      say(k ? 'Starting the ' + k.toUpperCase() + ' export…' : 'Press MP4 or GIF under the film.');
      if (k) setTimeout(function () { run(root, k).catch(function () {}); }, 600);
    }).catch(function (e) { say('Could not read the film in this link: ' + (e && e.message || e), 1); });
  });
})();
</script>
</body>
</html>
""".replace("__EXPORT_ORIGIN__", EXPORT_ORIGIN)


def _bundle_hash():
    """Content hash of the generated bundle — stamped into iframe src as a
    cache-buster (edge caches served a STALE bundle behind a fixed URL; the
    americano cache-HIT incident, 2026-07-11)."""
    import hashlib
    f = ROOT / "public" / "surfaces" / "mcp-apps" / "renderer-bundle.html"
    return hashlib.sha1(f.read_bytes()).hexdigest()[:10] if f.exists() else "0"


TRY_PAGE_CSS = """
<style>
.try-form{margin:20px 0 8px}
#try-prompt{width:100%;min-height:84px;resize:vertical;background:var(--surface);border:1px solid var(--border);border-radius:11px;padding:14px 16px;font:inherit;font-size:15px;color:var(--text);outline:none;box-shadow:var(--shadow);transition:border-color .15s,box-shadow .15s}
#try-prompt:focus{border-color:var(--accent);box-shadow:var(--glow)}
.try-row{display:flex;gap:10px;align-items:center;margin-top:10px;flex-wrap:wrap}
#try-submit{font:inherit;font-size:14px;font-weight:700;color:var(--accent-contrast);background:var(--accent);border:none;border-radius:9px;padding:11px 22px;cursor:pointer;letter-spacing:.02em;transition:filter .15s,box-shadow .15s}
#try-submit:hover{filter:brightness(1.08);box-shadow:var(--glow)}
#try-submit:disabled{opacity:.55;cursor:default;filter:none;box-shadow:none}
.try-render-btn{font:inherit;font-size:13px;font-weight:700;color:var(--accent);background:var(--accent-soft-bg);border:none;border-radius:8px;padding:8px 16px;cursor:pointer;letter-spacing:.02em;margin-bottom:14px}
.try-render-btn:hover{filter:brightness(1.05)}
.try-hint{font-size:12px;color:var(--muted)}
.try-examples{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0 26px}
.try-example{font-size:12.5px;font-weight:600;padding:6px 13px;border-radius:100px;border:1px solid var(--border);background:var(--surface);color:var(--muted);cursor:pointer;transition:all .15s}
.try-example:hover{border-color:var(--accent);color:var(--accent)}
#try-result{margin-top:8px}
.try-status{font-size:13px;color:var(--muted);margin-bottom:12px}
.try-status.err{color:var(--negative)}
.try-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.try-chip{font-size:13px;font-weight:650;padding:5px 13px;border-radius:8px;background:var(--accent-soft-bg);color:var(--accent);text-decoration:none}
.try-chip:hover{filter:brightness(1.05)}
.try-empty{color:var(--muted);font-size:14px;padding:20px 0}
.try-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px}
.try-actions .try-render-btn{margin-bottom:0}
.try-render-btn.alt{background:transparent;border:1px solid var(--border);color:var(--muted)}
#try-stage{margin:0 0 16px}
#try-stage iframe{display:block;width:100%;height:min(460px,70vh);border:1px solid var(--border);border-radius:12px;background:#fff}
</style>"""


def render_templates_page(atoms):
    """List every ComponentId/ChildList-eligible atom — anything with a
    schema.yaml `children:` declaration — as its own browsable card. Distinct
    from the main atom index: this is filtered to the ~15 atoms whose
    children are independently addressable by ComponentId (v1.0 ChildList
    wire format), not the full catalogue. Same public/full visibility filter
    as everything else in this script — inherits whatever `atoms` was passed
    (already stage/visibility-filtered in main()), so this page only lists
    private template atoms (article_journey, journey_step) in the gated
    full-catalogue build."""
    template_atoms = [a for a in atoms if a.get("children")]
    cards = []
    for atom in sorted(template_atoms, key=lambda a: a.get("type", "")):
        atom_type = atom.get("type", "")
        field = next(iter(atom.get("children") or {}), "")
        compact = atom.get("compact_description", "")
        preview_html = live_preview(atom)
        cards.append(f"""
    <a class="template-card" href="/atoms/{atom_type}/">
      <div class="template-card-preview">{preview_html or '<div class="template-card-noPreview">No live preview</div>'}</div>
      <div class="template-card-meta">
        <h3>{atom_type}</h3>
        <p>{compact}</p>
        <span class="template-card-field">children field: <code>{field}</code></span>
      </div>
    </a>""")

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#5051cf">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>Templates — A2UI Atomic Catalog</title>
  <meta name="description" content="Every ComponentId/ChildList-eligible atom — {len(template_atoms)} templates whose children are independently addressable by ComponentId, per the A2UI v1.0 wire format.">
  {SITE_HEAD_JS}
  {PAGE_CSS}
  <style>
    .template-grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:20px;margin-top:24px}}
    .template-card{{display:flex;flex-direction:column;border:1px solid var(--border);border-radius:12px;overflow:hidden;text-decoration:none;color:inherit;background:var(--surface);transition:box-shadow .2s,transform .2s}}
    .template-card:hover{{box-shadow:var(--shadow);transform:translateY(-2px)}}
    .template-card-preview{{padding:14px;background:var(--surface-2);min-height:120px;max-height:220px;overflow:hidden;display:flex;align-items:center;justify-content:center;position:relative}}
    .template-card-preview::after{{content:"";position:absolute;inset:0;background:linear-gradient(to bottom,transparent 60%,var(--surface-2));pointer-events:none}}
    .template-card-noPreview{{color:var(--muted);font-size:13px;font-style:italic}}
    .template-card-meta{{padding:14px 16px}}
    .template-card-meta h3{{margin:0 0 6px;font-size:15px;font-family:ui-monospace,'SF Mono',monospace}}
    .template-card-meta p{{margin:0 0 8px;font-size:13px;color:var(--muted);line-height:1.5}}
    .template-card-field{{font-size:11px;color:var(--muted);font-family:ui-monospace,'SF Mono',monospace}}
    .template-card-field code{{background:var(--code-bg);padding:1px 5px;border-radius:4px}}
  </style>
</head>
<body>
  {site_header("templates")}
  <div class="wrap">
  <nav class="crumb">
    <a href="/">A2UI Catalog</a> / templates
  </nav>

  <h1>Templates</h1>
  <p class="desc">Every ComponentId/ChildList-eligible atom — {len(template_atoms)} whose children are
  independently addressable by ComponentId, per the A2UI v1.0 ChildList wire format, instead of
  travelling as inline objects in the legacy blocks dialect. Click through to any atom's own page for
  the full field reference and, where declared, a per-child template selector.</p>

  <div class="template-grid">{''.join(cards)}</div>

  <footer>
    <span>A2UI Atomic Catalog · <a href="https://github.com/a2uicatalog/a2ui">github.com/a2uicatalog/a2ui</a> · Maintained by <a href="https://www.linkedin.com/in/curtiskrygier" rel="me author">Curtis Krygier</a></span>
    <span><strong>A2UI is an open protocol (a2ui.org). a2uicatalog.ai is an independent catalogue of components built on it.</strong> Independent, unofficial catalog — not affiliated with, endorsed by, or sponsored by Google, Anthropic or OpenAI. A2UI is Google's protocol; official spec at <a href="https://a2ui.org">a2ui.org</a>. MCP is Anthropic's protocol; Claude, the Claude logo and Anthropic are trademarks of Anthropic PBC. ChatGPT and OpenAI are trademarks of OpenAI, L.L.C. All other marks belong to their respective owners.</span>
    <span>MIT License</span>
  </footer>
  </div>
  {SITE_FOOT_JS}
</body>
</html>"""


def render_try_page(atom_count):
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#5051cf">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>Try it — A2UI Atomic Catalog</title>
  <meta name="description" content="Type a plain-English UI request and watch the free-tier Cloudflare Workers AI router pick real atoms from the A2UI catalog.">
  <meta name="robots" content="noindex, nofollow">
  {SITE_HEAD_JS}
  {PAGE_CSS}
  {TRY_PAGE_CSS}
</head>
<body>
  {site_header("try")}
  <div class="wrap">
  <nav class="crumb">
    <a href="/">A2UI Catalog</a> / try
  </nav>

  <h1>Try it</h1>
  <p class="desc">Type what you want in plain English. A free-tier Cloudflare Workers AI model
  (embedding-based, no chat call) routes it against this catalog's {atom_count} atoms
  and shows you which ones matched — live, against the real deployed catalog.</p>

  <!-- Declarative WebMCP tool (W3C draft): toolname/tooldescription make this form a tool, the control's name and
       toolparamdescription become its input schema, and toolautosubmit lets an agent submit it (routing is read-only;
       it only spends the visitor's own free-tier allowance). The script below answers an agent-invoked submit with the
       routing result through SubmitEvent.respondWith. data-webmcp="declarative" keeps the generic form loop from
       registering it a second time, without a schema, as the old loop did. -->
  <form class="try-form" id="try-form" toolname="route_ui_request" toolautosubmit data-webmcp="declarative"
        tooldescription="Given a plain-English description of a UI need, return the A2UI atoms from this {atom_count}-atom catalog that best match it — embedding-based routing against the real deployed catalog, free tier 20 requests/day per IP.">
    <textarea id="try-prompt" name="prompt" required toolparamdescription="What the UI should show or do, in plain English, up to 500 characters." placeholder="e.g. a status indicator badge" maxlength="500"></textarea>
    <div class="try-row">
      <button id="try-submit" type="submit">Route it →</button>
      <span class="try-hint">Free tier — 20 requests/day per IP</span>
    </div>
  </form>
  <div class="try-examples" id="try-examples">
    <button class="try-example" type="button">a status indicator badge</button>
    <button class="try-example" type="button">setup wizard for new users</button>
    <button class="try-example" type="button">live flight tracker for a specific area</button>
    <button class="try-example" type="button">a box to hold extra information</button>
    <button class="try-example" type="button">play me a song</button>
  </div>

  <div id="try-result"><p class="try-empty">Results appear here.</p></div>

  <footer>
    <span>A2UI Atomic Catalog · <a href="https://github.com/a2uicatalog/a2ui">github.com/a2uicatalog/a2ui</a> · Maintained by <a href="https://www.linkedin.com/in/curtiskrygier" rel="me author">Curtis Krygier</a></span>
    <span><strong>A2UI is an open protocol (a2ui.org). a2uicatalog.ai is an independent catalogue of components built on it.</strong> Independent, unofficial catalog — not affiliated with, endorsed by, or sponsored by Google, Anthropic or OpenAI. A2UI is Google's protocol; official spec at <a href="https://a2ui.org">a2ui.org</a>. MCP is Anthropic's protocol; Claude, the Claude logo and Anthropic are trademarks of Anthropic PBC. ChatGPT and OpenAI are trademarks of OpenAI, L.L.C. All other marks belong to their respective owners.</span>
    <span>MIT License</span>
  </footer>
  </div>
  {SITE_FOOT_JS}
  {FORM_TOOLS_JS}
  <script>
(function(){{
  var form = document.getElementById('try-form');
  var input = document.getElementById('try-prompt');
  var submit = document.getElementById('try-submit');
  var result = document.getElementById('try-result');
  var examples = document.getElementById('try-examples');
  var lastBlocks = null;

  function esc(s){{ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;'); }}

  // Same gzip+base64url #p= encoding already used by the MCP Apps playground
  // (scripts/generate_atom_pages.py's MCP_APPS_PLAY_HTML) — reusing the real
  // renderer instead of building a second one here.
  function openInPlayground(blocks){{
    if (typeof CompressionStream === 'undefined') {{
      alert('Rendering needs a newer browser (CompressionStream API not available).');
      return;
    }}
    // Open the tab SYNCHRONOUSLY, inside the click handler, before any async work —
    // encoding via CompressionStream is async, and window.open() called after an
    // await/.then() loses the user-gesture context in most browsers, which either
    // silently blocks the popup or leaves a blank about:blank tab (reads as a white
    // screen). Opening first and navigating it once the payload is ready avoids that.
    var win = window.open('about:blank', '_blank');
    var stream = new Blob([JSON.stringify(blocks)]).stream().pipeThrough(new CompressionStream('gzip'));
    new Response(stream).arrayBuffer().then(function(buf){{
      var bytes = new Uint8Array(buf);
      var bin = '';
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      var enc = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      var url = 'https://a2uicatalog.ai/surfaces/mcp-apps/play/#p=' + enc;
      if (win && !win.closed) {{
        win.location.href = url;
      }} else {{
        // popup was blocked outright — fall back to same-tab navigation rather
        // than leaving the user with nothing
        window.location.href = url;
      }}
    }});
  }}

  function render(data, status){{
    if (status === 429) {{
      result.innerHTML = '<p class="try-status err">Daily free-tier limit reached (20/IP) — try again tomorrow.</p>';
      return;
    }}
    if (!data || data.ok === false) {{
      result.innerHTML = '<p class="try-status err">' + esc((data && data.error) || 'request failed') + '</p>';
      return;
    }}
    var parts = [];
    var scoreSuffix = (typeof data.topScore === 'number') ? (' &middot; top score: ' + data.topScore.toFixed(3)) : '';
    parts.push('<p class="try-status">routing: ' + esc(data.routing || '?') + scoreSuffix +
      (data.degraded ? ' &middot; degraded (single-atom retry)' : '') + '</p>');
    if (!data.matched || data.matched.length === 0) {{
      lastBlocks = null;
      parts.push('<p class="try-empty">' + esc(data.note || 'no confident match found in the catalog for this request') + '</p>');
    }} else {{
      lastBlocks = (data.blocks && data.blocks.length) ? data.blocks : null;
      parts.push('<div class="try-chips">' + data.matched.map(function(t){{
        return '<a class="try-chip" href="/atoms/' + encodeURIComponent(t) + '/" target="_blank" rel="noopener">' + esc(t) + '</a>';
      }}).join('') + '</div>');
      if (lastBlocks) {{
        parts.push('<div class="try-actions"><button class="try-render-btn" id="try-render" type="button">Render again</button>' +
          '<button class="try-render-btn alt" id="try-newtab" type="button">Open in a new tab</button></div>' +
          '<div id="try-stage" hidden><p class="try-status" id="try-stage-status" role="status"></p></div>');
      }}
      parts.push('<pre><code>' + esc(JSON.stringify(data.blocks || [], null, 2)) + '</code></pre>');
    }}
    result.innerHTML = parts.join('\\n');
    // Draw the routed blocks straight away (a person and an agent both get the result on the page, no extra click).
    // "Render again" and "Open in a new tab" stay as buttons.
    if (lastBlocks) renderInline(lastBlocks);
  }}

  // Routes one prompt, draws the answer, and resolves {{status, data}} so a caller (the agent path below) can
  // reuse the SAME request instead of making a second one against the 20/day allowance.
  function submitPrompt(prompt){{
    prompt = prompt.trim();
    if (!prompt) return Promise.resolve({{ status: 0, data: {{ ok: false, error: 'missing prompt' }} }});
    submit.disabled = true;
    submit.textContent = 'Routing…';
    result.innerHTML = '<p class="try-empty">Routing…</p>';
    return fetch('https://a2uicatalog.ai/api/compose', {{
      method: 'POST',
      headers: {{ 'Content-Type': 'application/json' }},
      body: JSON.stringify({{ prompt: prompt }})
    }}).then(function(res){{
      var status = res.status;
      return res.json().catch(function(){{ return null; }}).then(function(data){{ render(data, status); return {{ status: status, data: data }}; }});
    }}).catch(function(e){{
      result.innerHTML = '<p class="try-status err">network error: ' + esc(e.message || e) + '</p>';
      return {{ status: 0, data: {{ ok: false, error: 'network error: ' + (e.message || e) }} }};
    }}).finally(function(){{
      submit.disabled = false;
      submit.textContent = 'Route it →';
    }});
  }}

  // What an agent gets back from route_ui_request: the routing result itself, or a plain error it can act on.
  function agentAnswer(r){{
    var d = r && r.data;
    if (r && r.status === 429) return {{ ok: false, error: 'daily free-tier limit reached (20 requests/day per IP): try again tomorrow' }};
    if (!d || d.ok === false) return {{ ok: false, error: (d && d.error) || 'request failed' }};
    return d;
  }}

  form.addEventListener('submit', function(e){{
    e.preventDefault();   // must come before respondWith
    var done = submitPrompt(input.value);
    if (e.agentInvoked && typeof e.respondWith === 'function') e.respondWith(done.then(agentAnswer));
  }});
  examples.addEventListener('click', function(e){{
    var b = e.target.closest('.try-example');
    if (!b) return;
    input.value = b.textContent;
    submitPrompt(b.textContent);
  }});
  // Inline render: the site's own MCP Apps renderer in a sandboxed frame on a SEPARATE origin (play.a2uicatalog.ai: none of this site's cookies or
  // storage), the same host handshake the payload editor uses. Messages are accepted only from that frame and origin, in a fixed shape; nothing the
  // frame sends is put into this page as markup; every request the frame makes (tools/call, open-link, anything with an id) is refused.
  var STAGE_ORIGIN = 'https://play.a2uicatalog.ai', STAGE_BUNDLE = STAGE_ORIGIN + '/renderer-bundle?v={_bundle_hash()}';
  var stageFrame = null, stageReady = false, stageBlocks = null, stageTimer = null;
  function stageSay(msg, err){{
    var s = document.getElementById('try-stage-status');
    if (s) {{ s.textContent = msg; s.className = 'try-status' + (err ? ' err' : ''); }}
  }}
  function stagePost(m){{ if (stageFrame && stageFrame.contentWindow) stageFrame.contentWindow.postMessage(m, STAGE_ORIGIN); }}
  function stageDeliver(){{
    if (!stageFrame || !stageReady || !stageBlocks) return;
    stagePost({{ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: {{ content: [{{ type: 'text', text: 'Rendered A2UI atoms.' }}], structuredContent: {{ theme: 'light', blocks: stageBlocks }} }} }});
    clearTimeout(stageTimer);
    stageSay('Rendered ' + stageBlocks.length + (stageBlocks.length === 1 ? ' block' : ' blocks') + ' in a sandboxed frame from play.a2uicatalog.ai.');
  }}
  window.addEventListener('message', function(ev){{
    if (!stageFrame || ev.source !== stageFrame.contentWindow || ev.origin !== STAGE_ORIGIN) return;
    var m = ev.data;
    if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return;
    var hasId = typeof m.id === 'number' || (typeof m.id === 'string' && m.id.length < 64);
    if (m.method === 'ui/initialize' && hasId) {{
      stagePost({{ jsonrpc: '2.0', id: m.id, result: {{ protocolVersion: '2026-01-26', hostContext: {{ theme: 'light', displayMode: 'inline' }}, capabilities: {{ logging: {{}} }} }} }});
    }} else if (m.method === 'ui/notifications/initialized') {{
      stageReady = true; stageDeliver();
    }} else if (hasId) {{
      stagePost({{ jsonrpc: '2.0', id: m.id, error: {{ code: -32601, message: 'not available from this page' }} }});
    }}
  }});
  function renderInline(blocks){{
    var stage = document.getElementById('try-stage');
    if (!stage) return;
    stageBlocks = blocks; stage.hidden = false;
    if (stageFrame && stage.contains(stageFrame)) {{ stageDeliver(); return; }}
    stageReady = false;
    stageFrame = document.createElement('iframe');
    stageFrame.title = 'Rendered preview of the routed blocks (scrolls if the content is taller)';
    stageFrame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    stageFrame.setAttribute('referrerpolicy', 'no-referrer');
    stageFrame.src = STAGE_BUNDLE;
    stage.appendChild(stageFrame);
    stageSay('Rendering…');
    clearTimeout(stageTimer);
    stageTimer = setTimeout(function(){{ if (!stageReady) stageSay('The renderer did not answer. Check your connection, or use Open in a new tab.', true); }}, 10000);
  }}
  result.addEventListener('click', function(e){{
    if (!lastBlocks) return;
    if (e.target.closest('#try-render')) renderInline(lastBlocks);
    else if (e.target.closest('#try-newtab')) openInPlayground(lastBlocks);
  }});
}})();
  </script>
{_cursor_glow_html()}
</body>
</html>"""


def escape_script_close(js):
    """`</script` inside a JS string literal terminates the whole <script>
    element for the browser's HTML parser — same fix as
    gen_mcp_apps_bundle.py's escape_script_close(), duplicated here rather
    than cross-imported since these are two independent page-generator
    scripts with no existing import relationship."""
    return js.replace("</script", "<\\/script")


def pdfjs_module_block():
    """Inlines the same vendored PDF.js + text-extraction bridge that
    gen_mcp_apps_bundle.py's pdfjs_module_block() ships inside the MCP Apps
    bundle — duplicated here (not imported) since this is a plain static
    page, not part of that bundle. THIRD-PARTY-NOTICES.md's vendoring
    exception covers this file regardless of which generator inlines it."""
    vendored = PDFJS_PATH.read_text()
    # The vendored module already assigns a complete, correctly-aliased
    # globalThis.pdfjsLib itself (its export list renames the internal
    # `version` binding — re-declaring `window.pdfjsLib = {..., version:
    # version}` here would reference an identifier that doesn't exist as a
    # bare name in this module's own scope, a ReferenceError that silently
    # breaks PDF extraction). Just use what the vendored file already set.
    bridge = """
// getDocument() throws 'No "GlobalWorkerOptions.workerSrc" specified.'
// without this — pdf.js always needs a real, separately-fetchable worker
// script, even for main-thread-only text extraction. Point it at the SAME
// vendored file served as a static asset (public/vendors/pdfjs/pdf.min.mjs)
// rather than duplicating ~500KB inline a second time.
window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendors/pdfjs/pdf.min.mjs';
// A real, large document (a 300+ page standard, say) can take a long time
// to extract page-by-page with no visible progress — found live 2026-07-15
// testing an actual TOGAF PDF, which just sat there with no feedback.
// Two fixes: report progress via an optional callback, AND stop once enough
// text has accumulated — the server truncates to its own char cap anyway
// (see frugal-parse.js's MAX_TEXT_CHARS), so extracting hundreds of pages
// just to throw most of them away server-side is pure waste.
window._a2uiExtractPdfText = async function (file, onProgress) {
  var buf = await file.arrayBuffer();
  var doc = await window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise;
  var parts = [];
  var totalChars = 0;
  var MAX_CHARS = 250000; // headroom over the server's 200KB text cap
  for (var i = 1; i <= doc.numPages; i++) {
    var page = await doc.getPage(i);
    var content = await page.getTextContent();
    var pageText = content.items.map(function (it) { return it.str || ''; }).join(' ');
    parts.push(pageText);
    totalChars += pageText.length;
    if (typeof onProgress === 'function') onProgress(i, doc.numPages);
    if (totalChars >= MAX_CHARS) break;
  }
  return parts.join('\\n\\n').trim();
};
"""
    return escape_script_close(vendored + "\n" + bridge)


FRUGAL_PAGE_CSS = """
<style>
.frugal-intro{margin:0 0 28px}
.frugal-intro p{margin:0 0 12px}
.frugal-template-row{display:flex;gap:8px;margin:0 0 24px;flex-wrap:wrap}
.frugal-template-pill{font:inherit;font-size:13px;font-weight:700;padding:9px 16px;border-radius:100px;border:1px solid var(--border);background:var(--surface);color:var(--muted);cursor:pointer;transition:all .15s}
.frugal-template-pill.active{border-color:var(--accent);color:var(--accent);background:var(--accent-soft-bg)}
.frugal-template-pill:hover{border-color:var(--accent);color:var(--accent)}
.frugal-tabs{display:flex;gap:6px;margin:20px 0 14px;border-bottom:1px solid var(--border)}
.frugal-tab{font:inherit;font-size:13.5px;font-weight:700;color:var(--muted);background:none;border:none;padding:10px 4px;margin-right:18px;cursor:pointer;border-bottom:2px solid transparent}
.frugal-tab.active{color:var(--accent);border-bottom-color:var(--accent)}
.frugal-pane{display:none}
.frugal-pane.active{display:block}
#frugal-url,#frugal-text{width:100%;background:var(--surface);border:1px solid var(--border);border-radius:11px;padding:14px 16px;font:inherit;font-size:15px;color:var(--text);outline:none;box-shadow:var(--shadow);transition:border-color .15s,box-shadow .15s;box-sizing:border-box}
#frugal-url:focus,#frugal-text:focus{border-color:var(--accent);box-shadow:var(--glow)}
#frugal-text{min-height:140px;resize:vertical}
.frugal-file-row{display:flex;align-items:center;gap:12px}
.frugal-file-row input[type=file]{font:inherit;font-size:13px;color:var(--muted)}
.frugal-row{display:flex;gap:10px;align-items:center;margin-top:14px;flex-wrap:wrap}
#frugal-submit{font:inherit;font-size:14px;font-weight:700;color:var(--accent-contrast);background:var(--accent);border:none;border-radius:9px;padding:11px 22px;cursor:pointer;letter-spacing:.02em;transition:filter .15s,box-shadow .15s}
#frugal-submit:hover{filter:brightness(1.08);box-shadow:var(--glow)}
#frugal-submit:disabled{opacity:.55;cursor:default;filter:none;box-shadow:none}
.frugal-hint{font-size:12px;color:var(--muted)}
.frugal-hint-busy{color:var(--accent);font-weight:600;animation:frugal-pulse 1.1s ease-in-out infinite}
@keyframes frugal-pulse{0%,100%{opacity:1}50%{opacity:.45}}
.frugal-render-btn{font:inherit;font-size:13px;font-weight:700;color:var(--accent);background:var(--accent-soft-bg);border:none;border-radius:8px;padding:11px 16px;cursor:pointer;letter-spacing:.02em}
.frugal-render-btn:hover{filter:brightness(1.05)}
.frugal-render-btn:disabled{opacity:.55;cursor:default;filter:none}
#frugal-result{margin-top:8px}
.frugal-status{font-size:13px;color:var(--muted);margin-bottom:12px}
.frugal-status.err{color:var(--negative)}
.frugal-empty{color:var(--muted);font-size:14px;padding:20px 0}
.frugal-grounding{border-radius:11px;border:1px solid var(--border);padding:16px 18px;margin:16px 0;background:var(--surface)}
.frugal-grounding.clean{border-color:#22c55e55}
.frugal-grounding.flagged{border-color:#f59e0b55}
.frugal-grounding h3{margin:0 0 8px;font-size:14px}
.frugal-grounding ul{margin:8px 0 0;padding-left:20px;font-size:13px;color:var(--muted)}
.frugal-grounding li{margin-bottom:6px}
</style>"""


def render_frugal_ai_ops_page():
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#5051cf">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>Frugal AI Ops — A2UI Atomic Catalog</title>
  <meta name="description" content="A live demo of frugal AI ops: a small free-tier model extracts, deterministic code structures the result, and a second pass flags anything ungrounded instead of hiding it.">
  <meta name="robots" content="noindex, nofollow">
  {SITE_HEAD_JS}
  {PAGE_CSS}
  {FRUGAL_PAGE_CSS}
</head>
<body>
  {site_header("frugal-ai-ops")}
  <div class="wrap">
  <nav class="crumb">
    <a href="/">A2UI Catalog</a> / frugal-ai-ops
  </nav>

  <h1>Frugal AI Ops</h1>
  <div class="frugal-intro">
  <p>This catalog's knowledge-parsing pipeline runs a small, free-tier Cloudflare
  Workers AI model (<code>llama-3.3-70b-instruct-fp8-fast</code>) for extraction —
  but the actual structuring step is a deterministic, zero-AI parser
  (<a href="https://github.com/a2uicatalog/a2ui">bom_emitter</a>), and a second
  cheap pass checks the first model's output against the source and flags
  anything it invented, rather than silently trusting or silently dropping it.</p>
  <p>Try it on a real document: paste a URL or some text, or upload a
  <code>.pdf</code>/<code>.md</code>/<code>.txt</code> file (extracted in your
  browser — the file itself is never uploaded, only the extracted text is sent).</p>
  </div>

  <div class="frugal-template-row" id="frugal-template-row">
    <button class="frugal-template-pill active" type="button" data-template="learning_hub">Study hub</button>
    <button class="frugal-template-pill" type="button" data-template="it_training">IT runbook</button>
  </div>

  <div class="frugal-tabs" id="frugal-tabs">
    <button class="frugal-tab active" type="button" data-pane="url">URL</button>
    <button class="frugal-tab" type="button" data-pane="text">Paste text</button>
    <button class="frugal-tab" type="button" data-pane="file">Upload file</button>
  </div>

  <form id="frugal-form" toolname="generate_frugal_ops_curriculum"
        tooldescription="Extract a URL, pasted text, or an uploaded document and compile it into a deterministic training.md curriculum via the Frugal AI Ops pipeline (grounding check, then a bom_emitter.mjs envelope).">
    <div class="frugal-pane active" data-pane="url">
      <input id="frugal-url" type="url" placeholder="https://example.com/some-article">
    </div>
    <div class="frugal-pane" data-pane="text">
      <textarea id="frugal-text" placeholder="Paste any text here"></textarea>
    </div>
    <div class="frugal-pane" data-pane="file">
      <div class="frugal-file-row">
        <input id="frugal-file" type="file" accept=".pdf,.md,.markdown,.txt">
        <span class="frugal-hint" id="frugal-file-status"></span>
      </div>
    </div>
    <div class="frugal-row">
      <button id="frugal-submit" type="submit">Parse it →</button>
      <button id="frugal-render" class="frugal-render-btn" type="button" disabled>Render it →</button>
      <span class="frugal-hint">Free tier — 5 requests/day per IP (two model calls each)</span>
    </div>
  </form>

  <div id="frugal-result"><p class="frugal-empty">Results appear here.</p></div>

  <footer>
    <span>A2UI Atomic Catalog · <a href="https://github.com/a2uicatalog/a2ui">github.com/a2uicatalog/a2ui</a> · Maintained by <a href="https://www.linkedin.com/in/curtiskrygier" rel="me author">Curtis Krygier</a></span>
    <span><strong>A2UI is an open protocol (a2ui.org). a2uicatalog.ai is an independent catalogue of components built on it.</strong> Independent, unofficial catalog — not affiliated with, endorsed by, or sponsored by Google, Anthropic or OpenAI. A2UI is Google's protocol; official spec at <a href="https://a2ui.org">a2ui.org</a>. MCP is Anthropic's protocol; Claude, the Claude logo and Anthropic are trademarks of Anthropic PBC. ChatGPT and OpenAI are trademarks of OpenAI, L.L.C. All other marks belong to their respective owners.</span>
    <span>MIT License</span>
  </footer>
  </div>
  {SITE_FOOT_JS}
  {FORM_TOOLS_JS}
  <script type="module">
{pdfjs_module_block()}
  </script>
  <script>
(function(){{
  var templateRow = document.getElementById('frugal-template-row');
  var tabs = document.getElementById('frugal-tabs');
  var panes = document.querySelectorAll('.frugal-pane');
  var form = document.getElementById('frugal-form');
  var urlInput = document.getElementById('frugal-url');
  var textInput = document.getElementById('frugal-text');
  var fileInput = document.getElementById('frugal-file');
  var fileStatus = document.getElementById('frugal-file-status');
  var submit = document.getElementById('frugal-submit');
  var renderBtn = document.getElementById('frugal-render');
  var result = document.getElementById('frugal-result');
  var activePane = 'url';
  var selectedTemplate = 'learning_hub';
  var extractedFileText = null;
  var lastEnvelope = null;

  function esc(s){{ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;'); }}

  templateRow.addEventListener('click', function(e){{
    var b = e.target.closest('.frugal-template-pill');
    if (!b) return;
    selectedTemplate = b.getAttribute('data-template');
    document.querySelectorAll('.frugal-template-pill').forEach(function(t){{ t.classList.toggle('active', t === b); }});
  }});

  tabs.addEventListener('click', function(e){{
    var b = e.target.closest('.frugal-tab');
    if (!b) return;
    activePane = b.getAttribute('data-pane');
    document.querySelectorAll('.frugal-tab').forEach(function(t){{ t.classList.toggle('active', t === b); }});
    panes.forEach(function(p){{ p.classList.toggle('active', p.getAttribute('data-pane') === activePane); }});
  }});

  fileInput.addEventListener('change', function(){{
    var f = fileInput.files && fileInput.files[0];
    extractedFileText = null;
    if (!f) return;
    fileStatus.className = 'frugal-hint frugal-hint-busy';
    fileStatus.textContent = 'Reading ' + f.name + '…';
    var isPdf = /\\.pdf$/i.test(f.name) || f.type === 'application/pdf';
    if (isPdf) {{
      if (typeof window._a2uiExtractPdfText !== 'function') {{
        fileStatus.className = 'frugal-hint';
        fileStatus.textContent = 'PDF extraction unavailable — try the Paste text tab instead.';
        return;
      }}
      // PDF.js's worker handshake can silently hang with no error at all on
      // some documents/environments (a known, longstanding pdf.js failure
      // mode — found live 2026-07-15: a real PDF just sat at "Reading…"
      // forever). Never leave the user staring at a stale status forever —
      // bound it and fail honestly.
      var pdfTimedOut = false;
      var pdfTimer = setTimeout(function(){{
        pdfTimedOut = true;
        fileStatus.className = 'frugal-hint';
        fileStatus.textContent = 'PDF extraction timed out — try the Paste text tab instead (copy the text from your PDF reader).';
      }}, 25000);
      window._a2uiExtractPdfText(f, function(page, total){{
        if (!pdfTimedOut) fileStatus.textContent = 'Extracting page ' + page + ' of ' + total + '…';
      }}).then(function(text){{
        clearTimeout(pdfTimer);
        if (pdfTimedOut) return;
        extractedFileText = text;
        fileStatus.className = 'frugal-hint';
        fileStatus.textContent = 'Extracted ' + text.length + ' chars from ' + f.name + '.';
      }}).catch(function(e){{
        clearTimeout(pdfTimer);
        if (pdfTimedOut) return;
        fileStatus.className = 'frugal-hint';
        fileStatus.textContent = 'Could not extract PDF text: ' + (e.message || e);
      }});
    }} else {{
      var r = new FileReader();
      r.onload = function(){{
        extractedFileText = String(r.result || '');
        fileStatus.className = 'frugal-hint';
        fileStatus.textContent = 'Loaded ' + extractedFileText.length + ' chars from ' + f.name + '.';
      }};
      r.onerror = function(){{
        fileStatus.className = 'frugal-hint';
        fileStatus.textContent = 'Could not read file.';
      }};
      r.readAsText(f);
    }}
  }});

  // Same gzip+base64url #p= encoding already used by /try and the MCP Apps
  // playground — the Worker returns a full v1.0 envelope ({{version,
  // createSurface,...}}), not a bare block array, so the WHOLE object is
  // encoded here (the playground bundle already knows how to rehydrate
  // exactly that shape).
  function openInPlayground(envelope){{
    if (typeof CompressionStream === 'undefined') {{
      alert('Rendering needs a newer browser (CompressionStream API not available).');
      return;
    }}
    var win = window.open('about:blank', '_blank');
    var stream = new Blob([JSON.stringify(envelope)]).stream().pipeThrough(new CompressionStream('gzip'));
    new Response(stream).arrayBuffer().then(function(buf){{
      var bytes = new Uint8Array(buf);
      var bin = '';
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      var enc = btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
      var url = 'https://a2uicatalog.ai/surfaces/mcp-apps/play/#p=' + enc;
      if (win && !win.closed) {{
        win.location.href = url;
      }} else {{
        window.location.href = url;
      }}
    }});
  }}

  function renderGrounding(g){{
    if (!g) return '';
    var cls = g.flagged_count ? 'flagged' : 'clean';
    var items = (g.flagged || []).map(function(f){{
      var extra = f.source_says ? (' — source says: ' + esc(f.source_says)) : '';
      return '<li><strong>' + esc(f.field_or_section || '') + '</strong> (' + esc(f.kind) + '): ' +
        esc(f.reason || '') + extra + '</li>';
    }}).join('');
    return '<div class="frugal-grounding ' + cls + '"><h3>Grounding check</h3><p>' + esc(g.note) + '</p>' +
      (items ? '<ul>' + items + '</ul>' : '') + '</div>';
  }}

  function render(data, status){{
    lastEnvelope = null;
    renderBtn.disabled = true;
    if (status === 429) {{
      result.innerHTML = '<p class="frugal-status err">' + esc((data && data.error) || 'Daily free-tier limit reached (5/IP) — try again tomorrow.') + '</p>';
      return;
    }}
    if (!data || data.ok === false) {{
      result.innerHTML = '<p class="frugal-status err">' + esc((data && data.error) || 'request failed') + '</p>';
      return;
    }}
    var env = data.envelope;
    lastEnvelope = env;
    renderBtn.disabled = false;
    var parts = [];
    var title = (env && env.createSurface && env.createSurface.metadata && env.createSurface.metadata.extensions
                 && env.createSurface.metadata.extensions.a2uicatalog_surface
                 && env.createSurface.metadata.extensions.a2uicatalog_surface.title)
             || (env && env.createSurface && env.createSurface.surfaceProperties && env.createSurface.surfaceProperties.title)
             || (env && env.title) || 'Parsed result';
    parts.push('<p class="frugal-status">parsed: ' + esc(title) + '</p>');
    if (env && env._truncated) {{
      parts.push('<p class="frugal-status">' + esc(env._truncated.note) + '</p>');
    }}
    parts.push(renderGrounding(env && env._grounding));
    parts.push('<pre><code>' + esc(JSON.stringify(env, null, 2)) + '</code></pre>');
    result.innerHTML = parts.join('\\n');
  }}

  function submitRequest(){{
    var body;
    if (activePane === 'url') {{
      var u = urlInput.value.trim();
      if (!u) return;
      body = {{ url: u }};
    }} else if (activePane === 'text') {{
      var t = textInput.value.trim();
      if (!t) return;
      body = {{ text: t }};
    }} else {{
      if (!extractedFileText) {{ fileStatus.textContent = 'Choose a file first (or wait for extraction to finish).'; return; }}
      body = {{ text: extractedFileText }};
    }}
    body.template = selectedTemplate;
    submit.disabled = true;
    submit.textContent = 'Parsing…';
    renderBtn.disabled = true;
    lastEnvelope = null;
    result.innerHTML = '<p class="frugal-hint-busy">Parsing — this runs two model calls, may take a few seconds…</p>';
    fetch('https://a2uicatalog.ai/api/frugal-parse', {{
      method: 'POST',
      headers: {{ 'Content-Type': 'application/json' }},
      body: JSON.stringify(body)
    }}).then(function(res){{
      var status = res.status;
      return res.json().catch(function(){{ return null; }}).then(function(data){{ render(data, status); }});
    }}).catch(function(e){{
      result.innerHTML = '<p class="frugal-status err">network error: ' + esc(e.message || e) + '</p>';
    }}).finally(function(){{
      submit.disabled = false;
      submit.textContent = 'Parse it →';
    }});
  }}

  form.addEventListener('submit', function(e){{
    e.preventDefault();
    submitRequest();
  }});
  renderBtn.addEventListener('click', function(){{
    if (!lastEnvelope) return;
    openInPlayground(lastEnvelope);
  }});
}})();
  </script>
{_cursor_glow_html()}
</body>
</html>"""


def _hub_groups(atoms):
    """A-Z groups of (type, display name, one-line description), sorted by type.
    Atoms carry no family field, so the grouping is the only one that invents
    nothing: the first letter of the type."""
    groups = {}
    for atom in sorted(atoms, key=lambda a: a.get("type", "")):
        t = atom.get("type", "")
        if not t:
            continue
        line = meta_description(atom.get("compact_description") or atom.get("description", ""))
        groups.setdefault(t[0].upper(), []).append((t, t.replace("_", " ").title(), line))
    return groups


def render_atoms_hub(atoms):
    """/atoms/: one crawlable page linking every published atom page, A to Z.

    Until 2026-10-29 /atoms/ was a 404 and the atom pages were reachable only
    through the homepage grid and the sitemap; Search Console showed 25 of a
    50-page sample as "Duplicate without user-selected canonical" and none of
    the four target searches. The hub is the landing page for "A2UI
    components" and the parent in every atom page's breadcrumb."""
    groups = _hub_groups(atoms)
    n = sum(len(v) for v in groups.values())
    url = "https://a2uicatalog.ai/atoms/"
    title = f"A2UI Components: all {n} atoms — A2UI Atomic Catalog"
    desc = (f"Every A2UI component in the A2UI Atomic Catalog, A to Z: {n} typed atoms an AI agent "
            f"can send as JSON, with a page, fields and example payload for each.")
    surfaces = {}
    for atom in atoms:
        for s in (atom.get("surfaces") or {}).get("works_on") or []:
            if s not in HIDDEN_SURFACES:
                surfaces[s] = surfaces.get(s, 0) + 1
    ld = json.dumps({"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "@id": url, "url": url, "name": title, "description": desc,
         "isPartOf": {"@type": "WebSite", "name": "A2UI Catalog", "url": "https://a2uicatalog.ai/"},
         "mainEntity": {"@type": "ItemList", "numberOfItems": n, "itemListElement": [
             {"@type": "ListItem", "position": i + 1, "name": name, "url": f"{url}{t}/"}
             for i, (t, name, _) in enumerate(x for v in groups.values() for x in v)]}},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "A2UI Catalog", "item": "https://a2uicatalog.ai/"},
            {"@type": "ListItem", "position": 2, "name": "Atoms", "item": url}]},
    ]}, ensure_ascii=False).replace("</", "<\\/")
    jump = " ".join(f'<a href="#{k.lower()}">{k}</a>' for k in groups)
    cat_counts = {}
    for items in groups.values():
        for t, _, _ in items:
            c = ATOM_CATALOG.get(t)
            if c:
                cat_counts[c] = cat_counts.get(c, 0) + 1
    cat_buttons = '<button type="button" class="hub-cat" data-c="" aria-pressed="true">All</button>' + "".join(
        f'<button type="button" class="hub-cat" data-c="{c}" aria-pressed="false">'
        f'{html.escape(CATALOG_LABELS.get(c, c))} <span>{k}</span></button>'
        for c, k in sorted(cat_counts.items(), key=lambda kv: -kv[1]))
    surface_links = " · ".join(
        f'<a href="/surfaces/{s}/">{html.escape(SURFACE_NAMES.get(s, s))}</a> ({c})'
        for s, c in sorted(surfaces.items(), key=lambda kv: -kv[1]))
    renderer_links = ""
    if RENDERER_MATRIX:
        renderer_links = ('<p class="hub-surfaces">By renderer (what draws an atom): ' + " · ".join(
            f'<a href="/renderers/{rid}/">{html.escape(r["name"])}</a>' for rid, r in RENDERER_MATRIX["renderers"].items())
            + ' · <a href="/renderers/">about this</a></p>')
    sections = ""
    for k, items in groups.items():
        lis = "".join(
            f'<li data-q="{html.escape((t + " " + line).lower(), quote=True)}" data-c="{ATOM_CATALOG.get(t, "")}"><a href="/atoms/{t}/">{html.escape(name)}</a>'
            f' <code>{t}</code><em class="hub-likes" data-like="{t}" title="likes"></em><span>{html.escape(line)}</span></li>'
            for t, name, line in items)
        sections += f'\n  <section class="hub-group" id="{k.lower()}"><h2>{k}</h2><ul>{lis}</ul></section>'
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#5051cf">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>{html.escape(title)}</title>
  <meta name="description" content="{html.escape(desc, quote=True)}">
  <link rel="canonical" href="{url}">
  <link rel="alternate" type="text/markdown" href="https://a2uicatalog.ai/atoms.md">
  <script type="application/ld+json">{ld}</script>
  {SITE_HEAD_JS}
  {PAGE_CSS}
  <style>
  .hub-jump{{display:flex;flex-wrap:wrap;gap:6px 12px;font-family:ui-monospace,'SF Mono',Monaco,monospace;font-size:14px;margin:18px 0}}
  .hub-surfaces{{font-size:14px;color:var(--muted)}}
  .hub-filter{{margin:18px 0 6px}}
  .hub-filter input{{width:100%;max-width:420px;padding:9px 12px;border:1px solid var(--border);border-radius:8px;background:var(--card);color:var(--text);font-size:15px}}
  .hub-group ul{{list-style:none;padding:0;margin:0}}
  .hub-group li{{padding:10px 0;border-bottom:1px solid var(--border)}}
  .hub-group li a{{font-weight:600;color:var(--text);text-decoration:none}}
  .hub-group li a:hover{{color:var(--accent)}}
    .hub-group li em{{font-style:normal}}
  .hub-group li code{{font-size:12px;color:var(--muted);margin-left:6px}}
  .hub-group li span{{display:block;font-size:14px;color:var(--muted);margin-top:2px}}
  .hub-group[hidden],.hub-group li[hidden]{{display:none}}
  .hub-cats{{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 4px}}
  .hub-cat{{padding:6px 12px;border:1px solid var(--border);border-radius:999px;background:var(--card);color:var(--text);font:600 14px/1.3 inherit;cursor:pointer}}
  .hub-cat span{{color:var(--muted);font-weight:500}}
  .hub-cat[aria-pressed="true"]{{background:var(--accent-soft-bg);border-color:var(--accent-2-text);color:var(--accent-2-text)}}
  .sr-only{{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}}
  </style>
</head>
<body>
  {site_header("atoms")}
  <div class="wrap">
  <nav class="crumb">
    <a href="/">A2UI Catalog</a> / atoms
  </nav>

  <h1>All {n} A2UI components</h1>
  <p class="desc">The A2UI Atomic Catalog, A to Z. Each atom is a typed A2UI component an AI agent sends as declarative JSON;
  the client renders it, so no model-written HTML reaches the page. Every entry links to its fields, an example payload
  and a live preview. Agents can search the same catalog through the <a href="/mcp-docs/">MCP server</a> (<code>find_atoms</code>).</p>
  <p class="hub-surfaces">By surface: {surface_links}</p>
  {renderer_links}
  <div class="hub-cats" role="group" aria-label="Filter by category (A2UI catalog)">{cat_buttons}</div>
  <div class="hub-filter"><label class="sr-only" for="hub-q">Filter atoms</label>
    <input id="hub-q" type="search" placeholder="Filter {n} atoms…" autocomplete="off"></div>
  <nav class="hub-jump" aria-label="Jump to letter">{jump}</nav>
{sections}

  <footer>
    <span>A2UI Atomic Catalog · <a href="/docs/">API Documentation</a> · <a href="https://github.com/a2uicatalog/a2ui">github.com/a2uicatalog/a2ui</a> · Maintained by <a href="https://www.linkedin.com/in/curtiskrygier" rel="me author">Curtis Krygier</a></span>
    <span><strong>A2UI is an open protocol (a2ui.org). a2uicatalog.ai is an independent catalogue of components built on it.</strong> Independent, unofficial catalog — not affiliated with, endorsed by, or sponsored by Google, Anthropic or OpenAI. A2UI is Google's protocol; official spec at <a href="https://a2ui.org">a2ui.org</a>. MCP is Anthropic's protocol; Claude, the Claude logo and Anthropic are trademarks of Anthropic PBC. ChatGPT and OpenAI are trademarks of OpenAI, L.L.C. All other marks belong to their respective owners.</span>
    <span><a href="/renderers/">Renderers</a> · <a href="/.well-known/ard.json">ARD discovery catalog (JSON)</a> · <a href="/atoms.md">This list as Markdown</a></span>
  </footer>
  </div>
  {SITE_FOOT_JS}
  {LIKES_JS}
<script>
(function(){{
  var q = document.getElementById('hub-q');
  if (!q) return;
  if (location.hash === '#hub-q') q.focus();
  var cat = new URLSearchParams(location.search).get('catalog') || '';
  var btns = document.querySelectorAll('.hub-cat');
  function apply(){{
    var v = q.value.trim().toLowerCase();
    btns.forEach(function(b){{ b.setAttribute('aria-pressed', String(b.getAttribute('data-c') === cat)); }});
    document.querySelectorAll('.hub-group').forEach(function(g){{
      var shown = 0;
      g.querySelectorAll('li').forEach(function(li){{
        var hit = (!v || li.getAttribute('data-q').indexOf(v) !== -1) && (!cat || li.getAttribute('data-c') === cat);
        li.hidden = !hit; if (hit) shown++;
      }});
      g.hidden = shown === 0;
    }});
  }}
  btns.forEach(function(b){{ b.addEventListener('click', function(){{
    cat = b.getAttribute('data-c');
    history.replaceState(null, '', cat ? '?catalog=' + cat : location.pathname);
    apply();
  }}); }});
  q.addEventListener('input', apply);
  apply();
}})();
</script>
</body>
</html>"""


def render_atoms_hub_md(atoms):
    """Markdown twin of /atoms/ (served at /atoms.md, the site's /foo/ -> /foo.md convention)."""
    groups = _hub_groups(atoms)
    n = sum(len(v) for v in groups.values())
    lines = [f"# All {n} A2UI components", "",
             "The A2UI Atomic Catalog, A to Z. Each atom is a typed A2UI component an AI agent sends as declarative JSON.", ""]
    for k, items in groups.items():
        lines += [f"## {k}", ""]
        lines += [f"- [{name}](https://a2uicatalog.ai/atoms/{t}/) `{t}`: {line}" for t, name, line in items]
        lines.append("")
    lines += ["Full field contract: https://a2uicatalog.ai/spec.json"]
    return "\n".join(lines) + "\n"


_SITE_FOOTER_RENDERERS = """  <footer>
    <span>A2UI Atomic Catalog · <a href="/atoms/">All atoms A–Z</a> · <a href="/renderers/">Renderers</a> · <a href="/docs/">API Documentation</a> · <a href="https://github.com/a2uicatalog/a2ui">github.com/a2uicatalog/a2ui</a> · Maintained by <a href="https://www.linkedin.com/in/curtiskrygier" rel="me author">Curtis Krygier</a></span>
    <span><strong>A2UI is an open protocol (a2ui.org). a2uicatalog.ai is an independent catalogue of components built on it.</strong> Independent, unofficial catalog — not affiliated with, endorsed by, or sponsored by Google, Anthropic or OpenAI. A2UI is Google's protocol; official spec at <a href="https://a2ui.org">a2ui.org</a>. MCP is Anthropic's protocol; Claude, the Claude logo and Anthropic are trademarks of Anthropic PBC. ChatGPT and OpenAI are trademarks of OpenAI, L.L.C. All other marks belong to their respective owners.</span>
    <span>Renderer logos: simple-icons (CC0) for React, Lit, Angular and Vue, CopilotKit's public repository for its mark; the marks remain their owners'. <a href="/catalogue/renderer-matrix-v1.json">Renderer matrix (JSON)</a> · <a href="/.well-known/ard.json">ARD discovery catalog (JSON)</a></span>
  </footer>"""


def render_renderer_page(m, rid=None):
    """/renderers/ (rid None) or /renderers/<rid>/ : the renderer dimension pages (bodies from renderer_site)."""
    if rid is None:
        path, md = "/renderers/", "/renderers.md"
        title = "Which renderer draws which A2UI atom — A2UI Atomic Catalog"
        desc = (f"Seven renderers (React, Lit, Angular, CopilotKit, a2ui-vue, Flutter, Compose) against {m['atom_count']} A2UI atoms: "
                "what draws each atom, measured per check, with the honest gaps.")
        h1 = "Renderers"
        body = renderer_site.hub_body(m)
        crumb = '<a href="/">A2UI Catalog</a> / renderers'
        graph = [{"@type": "CollectionPage", "@id": BASE_URL_SITE + path, "url": BASE_URL_SITE + path, "name": title, "description": desc,
                  "isPartOf": {"@type": "WebSite", "name": "A2UI Catalog", "url": BASE_URL_SITE + "/"},
                  "mainEntity": {"@type": "ItemList", "numberOfItems": len(m["renderers"]), "itemListElement": [
                      {"@type": "ListItem", "position": i + 1, "name": r["name"], "url": f"{BASE_URL_SITE}/renderers/{k}/"}
                      for i, (k, r) in enumerate(m["renderers"].items())]}},
                 {"@type": "BreadcrumbList", "itemListElement": [
                     {"@type": "ListItem", "position": 1, "name": "A2UI Catalog", "item": BASE_URL_SITE + "/"},
                     {"@type": "ListItem", "position": 2, "name": "Renderers", "item": BASE_URL_SITE + path}]}]
    else:
        reg = m["renderers"][rid]
        path, md = f"/renderers/{rid}/", f"/renderers/{rid}.md"
        title = renderer_site.renderer_title(m, rid) + " — A2UI Atomic Catalog"
        desc = renderer_site.renderer_desc(m, rid)
        body = renderer_site.renderer_body(m, rid)
        crumb = f'<a href="/">A2UI Catalog</a> / <a href="/renderers/">renderers</a> / {html.escape(reg["name"])}'
        graph = [{"@type": "TechArticle", "@id": BASE_URL_SITE + path, "url": BASE_URL_SITE + path,
                  "headline": f"{reg['name']} renderer support: which A2UI atoms it draws", "description": desc,
                  "isPartOf": {"@type": "WebSite", "name": "A2UI Catalog", "url": BASE_URL_SITE + "/"}, "inLanguage": "en",
                  "license": "https://opensource.org/licenses/MIT"},
                 {"@type": "BreadcrumbList", "itemListElement": [
                     {"@type": "ListItem", "position": 1, "name": "A2UI Catalog", "item": BASE_URL_SITE + "/"},
                     {"@type": "ListItem", "position": 2, "name": "Renderers", "item": BASE_URL_SITE + "/renderers/"},
                     {"@type": "ListItem", "position": 3, "name": reg["name"], "item": BASE_URL_SITE + path}]}]
    ld = json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False).replace("</", "<\\/")
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#5051cf">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>{html.escape(title)}</title>
  <meta name="description" content="{html.escape(desc, quote=True)}">
  <link rel="canonical" href="{BASE_URL_SITE}{path}">
  <link rel="alternate" type="text/markdown" href="{BASE_URL_SITE}{md}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="A2UI Catalog">
  <meta property="og:title" content="{html.escape(title, quote=True)}">
  <meta property="og:description" content="{html.escape(desc, quote=True)}">
  <meta property="og:url" content="{BASE_URL_SITE}{path}">
  <meta property="og:image" content="https://a2uicatalog.ai/brand/og-card.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{html.escape(title, quote=True)}">
  <meta name="twitter:description" content="{html.escape(desc, quote=True)}">
  <script type="application/ld+json">{ld}</script>
  {SITE_HEAD_JS}
  {PAGE_CSS}
  {renderer_site.head_css()}
</head>
<body>
  {site_header("atoms")}
  <div class="wrap">
  <nav class="crumb">
    {crumb}
  </nav>
  {body}
{_SITE_FOOTER_RENDERERS}
  </div>
  {SITE_FOOT_JS}
</body>
</html>"""


def write_renderer_pages(m):
    """public/renderers/: hub, one page per renderer, Markdown twins and the logos. No-op without the matrix."""
    if not m:
        return 0
    rdir = ROOT / "public" / "renderers"
    (rdir / "logos").mkdir(parents=True, exist_ok=True)
    (rdir / "index.html").write_text(render_renderer_page(m))
    (ROOT / "public" / "renderers.md").write_text(renderer_site.hub_md(m))
    for rid in m["renderers"]:
        (rdir / rid).mkdir(parents=True, exist_ok=True)
        (rdir / rid / "index.html").write_text(render_renderer_page(m, rid))
        (rdir / f"{rid}.md").write_text(renderer_site.renderer_md(m, rid))
    for logo in sorted(renderer_site.LOGO_SRC_DIR.glob("*.svg")):
        (rdir / "logos" / logo.name).write_text(logo.read_text())
    return len(m["renderers"]) + 1


def main():
    with open(SCHEMA) as f:
        raw = yaml.safe_load(f)

    blocks = raw.get("blocks", [])
    # Staging: only stable, non-private atoms are published (stage: preview
    # stays repo-only; visibility: private stays out of the public build
    # regardless of stage — see tests/test_staging.py). A2UI_CATALOG_FULL=1
    # bypasses both, for the gated full-catalogue build only.
    _full = os.environ.get("A2UI_CATALOG_FULL") == "1"
    blocks = [b for b in blocks if _full or (
        b.get("stage", "stable") == "stable" and b.get("visibility") != "private")]

    # Deduplicate by type
    seen, unique = set(), []
    for block in blocks:
        t = block.get("type")
        if t and t not in seen:
            seen.add(t)
            unique.append(block)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # The timeline atom's sample event names the catalogue size; take it from this build so it never goes stale (it said 467 when the catalogue was 573).
    for ev in _EXAMPLE_BLOCKS.get("timeline", {}).get("events", []):
        if ev.get("body") == "Full schema published.":
            ev["title"] = f"{len(unique)} atoms"

    order = _explore_order(unique)
    _NEIGHBOURS.clear()
    _NEIGHBOURS.update({t: (order[i - 1], order[(i + 1) % len(order)]) for i, t in enumerate(order)})   # wraps at both ends
    _POSITION.clear()
    for slug in dict.fromkeys(ATOM_CATALOG.get(t, "") for t in order):
        members = [t for t in order if ATOM_CATALOG.get(t, "") == slug]
        _POSITION.update({t: (slug, k + 1, len(members)) for k, t in enumerate(members)})
    _ATOM_FIELDS.clear()
    _ATOM_FIELDS.update({a["type"]: a.get("fields") or {} for a in unique if a.get("type")})
    _ATOM_LINES.clear()
    _ATOM_LINES.update({a["type"]: (a.get("displayName") or a["type"].replace("_", " ").title(),
                                    (lambda d: d[:1].upper() + d[1:])(meta_description(a.get("compact_description") or a.get("description", ""))))
                        for a in unique if a.get("type")})
    for atom in unique:      # the homepage thumbnails, made now so the atom pages can show their neighbours' (card_stage caches them)
        card_stage(atom)
    _RELATED.clear()
    _RELATED.update(_related_atoms(order))

    count = 0
    for atom in unique:
        atom_type = atom.get("type", "")
        if not atom_type:
            continue
        page_dir = OUTPUT_DIR / atom_type
        page_dir.mkdir(parents=True, exist_ok=True)
        (page_dir / "index.html").write_text(render_page(atom))
        # Flat sibling, not nested (/atoms/<type>.md, not /atoms/<type>/index.md)
        # — matches the .md-twin convention every other page on this site uses
        # (a page at /foo/ has its markdown twin at /foo.md).
        (OUTPUT_DIR / f"{atom_type}.md").write_text(render_page_md(atom))
        count += 1

    index_path = ROOT / "public" / "index.html"
    index_path.write_text(generate_index(unique))
    (OUTPUT_DIR / "stages.json").write_text(json.dumps(_STAGES, separators=(",", ":")))

    (OUTPUT_DIR / "index.html").write_text(render_atoms_hub(unique))
    (ROOT / "public" / "atoms.md").write_text(render_atoms_hub_md(unique))
    print(f"✓ atoms hub → {OUTPUT_DIR}/index.html and public/atoms.md")
    print(f"✓ {write_renderer_pages(RENDERER_MATRIX)} renderer pages → {ROOT / 'public' / 'renderers'}")

    try_dir = ROOT / "public" / "try"
    try_dir.mkdir(parents=True, exist_ok=True)
    (try_dir / "index.html").write_text(render_try_page(len(unique)))
    print(f"✓ try-it page → {try_dir}/index.html")

    frugal_dir = ROOT / "public" / "frugal-ai-ops"
    frugal_dir.mkdir(parents=True, exist_ok=True)
    (frugal_dir / "index.html").write_text(render_frugal_ai_ops_page())
    print(f"✓ frugal-ai-ops page → {frugal_dir}/index.html")

    # Templates browser: full-catalogue build ONLY, deliberately not part of
    # the public site — Curtis's explicit call 2026-07-18, revisit later.
    if _full:
        templates_dir = ROOT / "public" / "templates"
        templates_dir.mkdir(parents=True, exist_ok=True)
        (templates_dir / "index.html").write_text(render_templates_page(unique))
        _n_templates = len([a for a in unique if a.get("children")])
        print(f"✓ templates browser → {templates_dir}/index.html ({_n_templates} ComponentId/ChildList atoms)")
    else:
        shutil.rmtree(ROOT / "public" / "templates", ignore_errors=True)

    # PDF.js needs GlobalWorkerOptions.workerSrc to point at a REAL,
    # separately-fetchable script — inlining the source alone isn't enough,
    # it throws 'No "GlobalWorkerOptions.workerSrc" specified.' at
    # getDocument() time (found live 2026-07-15 testing a real PDF upload,
    # which failed silently from the user's perspective — the file_upload
    # atom's PDF branch in the MCP Apps bundle shares this same requirement).
    # Serve the same vendored file as a static asset so the worker it spins
    # up can fetch it, without duplicating ~500KB in every page that inlines it.
    pdfjs_static_dir = ROOT / "public" / "vendors" / "pdfjs"
    pdfjs_static_dir.mkdir(parents=True, exist_ok=True)
    (pdfjs_static_dir / "pdf.min.mjs").write_text(PDFJS_PATH.read_text())
    print(f"✓ pdf.js worker script → {pdfjs_static_dir}/pdf.min.mjs")
    # Never truncate silently: say exactly which hub cards got a live preview
    # stage and why the rest fell back to the type-chip stage.
    print(f"hub previews: {_preview_stats['rendered']} rendered, "
          f"fallbacks — no_renderer {_preview_stats['no_renderer']}, "
          f"script {_preview_stats['script']}, oversize {_preview_stats['oversize']}, "
          f"error {_preview_stats['error']}; "
          f"index.html {index_path.stat().st_size // 1024} KiB")

    # Surface pages
    surfaces_dir = ROOT / "public" / "surfaces"
    surfaces_dir.mkdir(parents=True, exist_ok=True)
    surface_map: dict[str, list] = {}
    for atom in unique:
        for s in (atom.get("surfaces") or {}).get("works_on") or []:
            surface_map.setdefault(s, []).append(atom)

    for surface, surface_atoms in surface_map.items():
        sdir = surfaces_dir / surface
        sdir.mkdir(parents=True, exist_ok=True)
        (sdir / "index.html").write_text(generate_surface_page(surface, surface_atoms, total=len(unique)))

    # Prune surfaces this build does NOT publish. Writing only what qualifies
    # is not enough: a surface whose atoms are all stage:preview or
    # visibility:private is absent from surface_map in the public build, so
    # its page is never overwritten -- and the FULL build's copy survives in
    # public/ indefinitely. That is how google-chat-chromium-render (five
    # preview atoms) and compose-test ended up published, listing atoms the
    # staging contract says are repo-only. catalog-rebuild-full's
    # `rm -rf public/atoms` covers the atom pages; nothing covered these.
    #
    # Deliberately narrow: only a directory that is EXACTLY a surface page
    # (index.html and nothing else) is removed. mcp-apps carries play/ and
    # renderer-bundle.html written by gen_mcp_apps_bundle.py, which is not a
    # catalog-rebuild step -- a blanket wipe would delete artifacts the
    # restoring rebuild cannot recreate.
    for sdir in sorted(p for p in surfaces_dir.iterdir() if p.is_dir()):
        if sdir.name in surface_map:
            continue
        contents = {p.name for p in sdir.iterdir()}
        if contents == {"index.html"}:
            (sdir / "index.html").unlink()
            sdir.rmdir()
            print(f"  pruned surface page (no publishable atoms): {sdir.name}")
        else:
            print(f"  WARNING: {sdir.name} has no publishable atoms but holds "
                  f"{sorted(contents)} — left in place, remove by hand",
                  file=sys.stderr)

    # Full-screen playground — the catalog playground for MCP Apps
    if "mcp-apps" in surface_map:
        play_dir = surfaces_dir / "mcp-apps" / "play"
        play_dir.mkdir(parents=True, exist_ok=True)
        (play_dir / "index.html").write_text(
            MCP_APPS_PLAY_HTML.replace("__BUNDLE_HASH__", _bundle_hash())
            .replace("__SITE_HEAD_JS__", SITE_HEAD_JS)
            .replace("__SITE_BASE_CSS__", SITE_BASE_CSS)
            .replace("__SITE_HEADER__", site_header("playground"))
            .replace("__SITE_FOOT_JS__", SITE_FOOT_JS)
            .replace("__MCP_APPS_HOST_JS__", _mcp_apps_host_js("(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light')"))
            .replace("__MCP_GLOW__", _cursor_glow_html()))
        print(f"✓ full-screen playground → {play_dir}/index.html")
        write_export_page(surfaces_dir)

    print(f"✓ {count} atom pages → {OUTPUT_DIR}")
    print(f"✓ {len(surface_map)} surface pages → {surfaces_dir}")
    print(f"✓ index → {index_path}")


def write_export_page(surfaces_dir):
    """The film export page, for a2uicatalog.ai (forwards) and, with the exporter it loads, for the play address."""
    page = MCP_APPS_EXPORT_HTML.replace("__LOADER_CSS__", LOADER_CSS).replace("__LOADER_HTML__", LOADER_HTML)
    play = ROOT / "public-play"
    for export_dir in (surfaces_dir / "mcp-apps" / "export", play / "surfaces" / "mcp-apps" / "export"):
        export_dir.mkdir(parents=True, exist_ok=True)
        (export_dir / "index.html").write_text(page)
        print(f"✓ film export page → {export_dir}/index.html")
    lib = play / "vendors" / "client-export"
    lib.mkdir(parents=True, exist_ok=True)
    for name in EXPORT_PAGE_FILES:
        (lib / name).write_bytes((EXPORT_JS.parent / name).read_bytes())


if __name__ == "__main__":
    main()
