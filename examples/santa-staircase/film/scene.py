"""The scene of the film floor: Santa's gift stack, one brick landing on each beat, with the audio track as the film's clock.

The scene is the demo's own; build_film.py renders it.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CUE_PATH = ROOT / "track_g.cue.json"
CUE = json.loads(CUE_PATH.read_text(encoding="utf-8"))
DUR = float(CUE["meta"]["duration"])
BARS = [c["time"] for c in CUE["cues"] if c["name"] == "bar"]

# Festive midnight & gold palette
GOLD, SNOW, MUTE, ICE, BG = "#f5c65c", "#f6f3ea", "#9bb0d4", "#69b8ff", "#071022"
CRIMSON, EMERALD, ROYAL, BERRY = "#cf263b", "#2db87a", "#3f8efc", "#ff5e73"

# 15 stacked festive gifts (5-4-3-2-1 Christmas tree gift pyramid!)
LAYERS = [
    (0, [0, 2, 4, 6, 8], CRIMSON),
    (1, [1, 3, 5, 7], EMERALD),
    (2, [2, 4, 6], GOLD),
    (3, [3, 5], ROYAL),
    (4, [4], BERRY),
]
GIFTS = [[x, y, 0, 2, 2, 1, col] for y, xs, col in LAYERS for x in xs]
N = len(GIFTS)
FIRST_BEAT = 5
FALL = 0.42
TITLE = "Santa's Gift Stack: motion_audio v1.1 Custom Atom"

PHRASES = [
    (0, 0, "Jingle bells: audio is the clock."),
    (1, 2, "Custom motion_audio drives 16 bindings."),
    (3, 4, "*Kick* lands each gift. *Bass* lifts the bars."),
    (5, 6, "True IIR smoothing. Zero page JS."),
]


def txt(i, s, x, y, w, size=34, color=SNOW, font="sans", weight="bold", align="start", z=6, mode="block", reveal="fade"):
    return {
        "type": "motion_text", "id": i, "text": s,
        "place": {"x": x, "y": y, "w": w, "z": z},
        "font": font, "weight": weight, "size": size, "align": align,
        "mode": mode, "reveal": reveal, "color": color, "accent": GOLD,
    }


def show(i, t, d=0.4):
    return {
        "target": i,
        "keys": [
            {"t": 0, "opacity": 0, "p": 0},
            {"t": t, "opacity": 0, "p": 0, "ease": "hold"},
            {"t": t + d, "opacity": 1, "p": 1, "ease": "expo-out"},
        ],
    }


LANDS = {"source": "cue", "cue": "beat", "minIndex": FIRST_BEAT, "maxIndex": FIRST_BEAT + N - 1}
BINDINGS = [
    {"source": "envelope", "band": "bass", "target": "eqb", "property": "p", "inputRange": [0.20, 0.88], "outputRange": [0.05, 0.92], "clamp": True, "attack": 0.04, "release": 0.36, "reduced": 0.35},
    {"source": "cue", "cue": "snare", "target": "eqm", "property": "p", "mode": "decay", "onValue": 0.82, "restValue": 0.05, "decay": 0.45, "ease": "decelerate", "reduced": 0.35},
    {"source": "cue", "cue": "hat", "where": {"ghost": False}, "target": "eqt", "property": "p", "mode": "decay", "onValue": 0.52, "restValue": 0.05, "decay": 0.30, "ease": "decelerate", "reduced": 0.35},
] + [
    {"source": "cue", "cue": "beat", "beatInBar": n, "target": f"padlit{n - 1}", "property": "p", "mode": "decay", "onValue": 1, "restValue": 0, "decay": 0.45, "ease": "decelerate"}
    for n in (1, 2, 3, 4)
] + [
    {"source": "cue", "cue": "beat", "target": "ringb", "property": "step", "mode": "phase", "period": 0.5},
    dict(LANDS, target="wall", property="p", mode="count", total=N, lead=FALL, ease="accelerate"),
    dict(LANDS, target="wall", property="scaleX", mode="decay", onValue=1.02, restValue=1, decay=0.30, ease="overshoot", origin="bottom", reduced="off"),
    dict(LANDS, target="wall", property="scaleY", mode="decay", onValue=0.95, restValue=1, decay=0.30, ease="overshoot", origin="bottom", reduced="off"),
    {"source": "cue", "cue": "beat", "target": "caps", "property": "scale", "mode": "decay", "onValue": 1.05, "restValue": 1, "decay": 0.30, "ease": "overshoot", "reduced": "off"},
] + [
    {"source": "cue", "cue": "beat", "minIndex": sb * 4, "maxIndex": sb * 4 + 3, "target": f"ph{i}", "property": "p", "mode": "count", "total": 4, "lead": 0.12, "ease": "decelerate"}
    for i, (sb, _eb, _t) in enumerate(PHRASES)
]


def build():
    blocks = [
        txt("w_tag", "FLOOR 6 · CUSTOM MOTION_AUDIO V1.1", 5, 4.4, 62, 18, MUTE, "mono", z=9),
        txt("w_site", "16 BINDINGS · 0 PAGE JS", 54, 4.4, 41, 16, GOLD, "mono", align="end", z=9),
        {"type": "motion_bricks", "id": "wall", "bricks": GIFTS,
         "motion": {"order": "index", "from": "above", "distance": 6, "flight": 1, "window": N - 1, "jitter": 0, "support": 0, "spin": 0, "tilt": 0},
         "fill": True, "base": "none", "look": "instructions", "elevation": 18, "angle": -24,
         "label": "A festive 15-gift Christmas tree pyramid stacked one gift per beat", "place": {"x": 14, "y": 22, "w": 58, "h": 58, "z": 4}},
        {"type": "motion_layer", "id": "rings", "blocks": [
            {"type": "motion_shape", "id": "ringb", "shape": "ring", "fill": GOLD, "thickness": 5, "draw": "pulse",
             "place": {"x": 18, "y": 26, "w": 50, "h": 50, "z": 3}}
        ], "place": {"x": 0, "y": 0, "w": 100, "h": 100, "z": 3}},
    ]
    tracks = [
        {"target": "w_tag", "keys": [{"t": 0, "opacity": 1, "p": 1}]},
        {"target": "w_site", "keys": [{"t": 0, "opacity": 1, "p": 1}]},
        {"target": "wall", "keys": [{"t": 0, "opacity": 1}]},
        {"target": "rings", "keys": [{"t": 0, "opacity": 0.55}]},
    ]

    kids, X0, GAP, W, TOP, H = [], 74, 8.4, 5.6, 14, 50
    for i, (nm, col, lab) in enumerate((("b", EMERALD, "BASS"), ("m", GOLD, "SNARE"), ("t", BERRY, "BELLS"))):
        x = X0 + i * GAP
        kids.append({"type": "motion_shape", "id": f"eq{nm}bg", "shape": "rect", "fill": "#14223d", "radius": 8, "draw": "none", "place": {"x": x, "y": TOP, "w": W, "h": H, "z": 5}})
        kids.append({"type": "motion_shape", "id": f"eq{nm}", "shape": "rect", "fill": col, "radius": 8, "draw": "grow-y", "place": {"x": x, "y": TOP, "w": W, "h": H, "z": 6}})
        kids.append(txt(f"eql{nm}", lab, x - 1.6, TOP + H + 1.2, W + 3.2, 13, col, "mono", align="middle", z=6))
    blocks.append({"type": "motion_layer", "id": "eq", "blocks": kids, "place": {"x": 0, "y": 0, "w": 100, "h": 100, "z": 5}})
    tracks.append({"target": "eq", "keys": [{"t": 0, "opacity": 0}, {"t": 0.5, "opacity": 1, "ease": "expo-out"}]})

    pk, PW, PH, PG = [], 7.2, 6.6, 2.0
    px0 = 50 - (4 * PW + 3 * PG) / 2
    pk.append(txt("padlab", "SLEIGH BEATS", 38, 70.6, 24, 13, MUTE, "mono", align="middle", z=6))
    for i in range(4):
        x = px0 + i * (PW + PG)
        pk.append({"type": "motion_shape", "id": f"padbase{i}", "shape": "rect", "fill": "#14223d", "radius": 10, "draw": "none", "place": {"x": x, "y": 73.5, "w": PW, "h": PH, "z": 5}})
        pk.append({"type": "motion_shape", "id": f"padlit{i}", "shape": "rect", "fill": CRIMSON if i == 0 else EMERALD, "radius": 10, "draw": "fade", "place": {"x": x, "y": 73.5, "w": PW, "h": PH, "z": 6}})
        pk.append(txt(f"padn{i}", str(i + 1), x, 74.4, PW, 34, SNOW, "mono", align="middle", z=7))
    blocks.append({"type": "motion_layer", "id": "pads", "blocks": pk, "place": {"x": 0, "y": 0, "w": 100, "h": 100, "z": 5}})
    tracks.append({"target": "pads", "keys": [{"t": 0, "opacity": 0}, {"t": 0.3, "opacity": 1, "ease": "expo-out"}]})

    blocks.append({"type": "motion_code", "id": "outro", "file": "motion_audio binding (live effective config)", "size": 14, "accent": ICE, "lines": ["// generated from bass binding"],
                   "place": {"x": 8, "y": 24, "w": 62, "z": 8}})
    tracks.append({"target": "outro", "keys": [{"t": 0, "opacity": 0, "p": 0}, {"t": BARS[6] - 0.01, "opacity": 0, "p": 0, "ease": "hold"},
                                               {"t": BARS[6] + 0.6, "opacity": 1, "ease": "expo-out"}, {"t": BARS[6] + 1.6, "p": 1, "ease": "linear"}]})

    blocks.append({"type": "motion_shape", "id": "callbar", "shape": "rect", "fill": GOLD, "radius": 2, "draw": "none", "place": {"x": 5, "y": 11.0, "w": 0.6, "h": 9.5, "z": 9}})
    blocks.append(txt("ttl", "*Santa's Gift Drop:* motion_audio Primitive", 7.4, 11.2, 64, 38, SNOW, "sans", "bold", z=9))
    for i in ("ttl", "callbar"):
        tracks.append({"target": i, "keys": [{"t": 0, "opacity": 1, "p": 1}]})

    caps = []
    for i, (sb, eb, text) in enumerate(PHRASES):
        caps.append(txt(f"ph{i}", text, 4, 85, 92, 30, SNOW, align="middle", mode="words", reveal="rise", z=7))
        st, en = BARS[sb], (BARS[eb + 1] if eb + 1 < len(BARS) else DUR)
        tracks.append({"target": f"ph{i}", "keys": [{"t": 0, "opacity": 0}, {"t": max(0.0, st - 0.01), "opacity": 0, "ease": "hold"}, {"t": st, "opacity": 1, "ease": "hold"},
                                                     {"t": en - 0.3, "opacity": 1}, {"t": en - 0.05, "opacity": 0, "ease": "ease-in"}]})
    caps.append(txt("e1", "Merry Christmas from *A2UI*", 6, 84, 88, 38, SNOW, "display", "black", align="middle", z=7))
    caps.append(txt("e2", "Custom motion_audio atom · 0 page JavaScript", 6, 92.5, 88, 17, MUTE, align="middle", z=7))
    blocks.append({"type": "motion_layer", "id": "caps", "blocks": caps, "place": {"x": 0, "y": 0, "w": 100, "h": 100, "z": 7, "origin": "b"}})
    tracks.append(show("e1", BARS[7], 0.35))
    tracks.append(show("e2", BARS[7] + 0.6, 0.35))

    blocks.append({"type": "motion_audio", "id": "snd", "src": "track.mp3", "label": "Play Santa's Gift Stack", "latency": "auto", "cue": CUE, "bindings": BINDINGS,
                   "code": {"outro": "eqb.p"}})
    return {
        "type": "motion_timeline", "title": TITLE, "aspect": "1:1", "duration": DUR, "bpm": 120, "ease": "standard",
        "controls": True, "transcript": True, "poster": 0, "theme": "dark", "accent": GOLD, "background": BG, "backdrop": "glow",
        "blocks": blocks, "tracks": tracks,
    }
