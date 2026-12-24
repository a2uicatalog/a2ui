# The Santa staircase

One Santa rooftop scene in eight floors, each adding one thing A2UI can do.
Live page: https://a2uicatalog.ai/what-is-a2ui/custom-catalog/santa-staircase/

The first version was made with Antigravity.

## Run it

You need Node 22 or later.

    npm ci
    npm start          # builds into dist/ and serves it at http://localhost:8080/

Everything runs in the visitor's page. There is no server side, no key and **no AI model**: on the last floor the answers are prepared ones. The SDK that turns them into A2UI screens is the real one, `@a2ui/agent`.

## The floors

| Floor | Adds | Built from | Source |
|---|---|---|---|
| 1 Still picture | a drawing and a play button, sent as data | Basic Catalog | `data/still.json`, `src/floors/static.js` |
| 2 Slider | a slider moves Santa through the drawing | Basic Catalog | `data/scrub.json`, `src/floors/static.js` |
| 3 In time | a small script links the music to the picture | Basic Catalog + page script | `data/clock.json`, `src/floors/clock.js` |
| 4 Buttons | drop a present, change the key and the sky | Basic Catalog + page script | `data/actions.json`, `src/floors/actions.js` |
| 5 Street | houses from a list: add, remove, skip | Basic Catalog + page script | `data/list.json`, `src/floors/list.js` |
| 6 Film clock | the music is the clock of a short film | our `motion_audio` component | `film/`, `src/frames/film/` |
| 7 Reacts to sound | a component that draws the scene from the sound | our own component | `src/custom-catalog.js`, `src/floors/live.js` |
| 8 Ask for changes | an agent SDK turns requests into new screens | `@a2ui/agent` | `src/agent.js`, `src/floors/agent.js` |

The A2UI messages of floors 1 to 5 are the JSON files in `data/`. Floors 7 and 8 write theirs in the floor's own source file. The list of floors is `src/floors.js`.

## The film on floor 6

`src/frames/film/index.html` is included ready built. `film/scene.py` describes the film and `film/film.json` is the same description as data.
Rebuilding the page needs a renderer with `motion_audio`, which is not yet released in this repository's catalogue:

    python3 film/build_film.py /path/to/a2ui/checkout/with/motion_audio

## The tune

Jingle Bells, James Lord Pierpont, 1857, public domain. The arrangement and synthesis are our own; no recordings are used.
The two tracks are in `audio/`. To make them again (Python 3 and ffmpeg): `python3 tune/make_tracks.py`, which writes to `tune/out/`.
The music box and jazz versions are made in the browser by `src/synth-carol.js`.

## Test

`test.mjs` plays every floor with music in a browser and fails on any Content-Security-Policy violation. It needs `playwright-core` and a Chromium; see the top of the file.

## Versions and licences

Our code is MIT, as the rest of the repository. The libraries are not copied here; `npm ci` installs them from `package-lock.json`:

| Package | Version | Licence |
|---|---|---|
| `@a2ui/agent` | 0.4.1 | Apache-2.0 |
| `@a2ui/lit` | 0.17.1 | Apache-2.0 |
| `@a2ui/web_core` | 0.18.0 | Apache-2.0 |
| `zod` | 3.25.76 | MIT |
| `@a2ui/web_core` (inside `@a2ui/agent`) | 0.19.0 | Apache-2.0 |
| `zod` (inside `@a2ui/agent`) | 4.6.7 | MIT |
| `antlr4ng` (through `@a2ui/agent`) | 3.0.16 | BSD-3-Clause |
| `lit` (through `@a2ui/lit`) | 3.3.3 | BSD-3-Clause |
| `esbuild` (build only) | 0.25.0 | MIT |

The build writes the libraries' licence notices next to the scripts in `dist/`.
