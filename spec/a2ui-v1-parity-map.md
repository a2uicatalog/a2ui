# A2UI v1.0 — source of truth, mirrors, and parity guards

A reference map, not prose to read once. Built 2026-08-24 while scoping the
fix for `renderers/a2ui_v1.py`'s vocabulary drift (see `a2uithoughts.md`'s
2026-08-24 entries for the full incident). Exists because this repo already
has the identical class of problem documented once before — `CLAUDE.md`'s
own note on `mcp:<verb>` action parity ("two hand-synced lists in two
repos... guarded by a test that only catches drift, doesn't remove the
hand-sync") — and this is the SAME shape of risk on a different pair of
files. Update this table whenever a new mirror or guard is added; a stale
copy of this map is worse than no map.

## The relationships

| Python source of truth | Deployed mirror(s) | Parity guard | Ships together via |
|---|---|---|---|
| `renderers/a2ui_v1_updates.py` (`update_components`/`update_data_model`/`delete_surface`/`apply_update`) | `apps-script-surface/gas-wired-renderer/A2uiUpdates.html` | ✅ `scripts/test_a2ui_updates_js.mjs` — evals the REAL JS out of the `.html` file (no reimplementation), asserts it matches Python reference semantics; `tests/test_prototype_paths.py` — the same updates through both, same model or refused by both | `ops.py run renderer-release` (GAS push+deploy, MCP Apps bundle regen, Worker renderer regen — `A2uiUpdates.html` is in `gen_mcp_apps_bundle.py`'s `PARTIALS` list) |
| `renderers/a2ui_v1.py`'s ChildList TEMPLATE-variant decode semantics | `apps-script-surface/gas-wired-renderer/atoms_v1_decode.gs` | ✅ `tests/test_v1_template_decode.py` — executes the real bundle JS via Node against `spec/a2ui-v1.0-upstream` semantics | same — `atoms_v1_decode.gs` is in `gen_mcp_apps_bundle.py`'s `NON_RENDERER_GS` set, still concatenated into the bundle |
| `renderers/a2ui_v1.py`'s `emit_surface()` overall createSurface SHAPE — `STANDARD_MAP` component mappings, container inversion (columns/tabs/hub/cards/etc), deterministic IDs | `apps-script-surface/gas-wired-renderer/atoms_v1_standard.gs` + `Code.gs:_rehydrateV1Surface` | ❌ **NONE.** `tests/test_a2ui_v1.py`'s own `test_childlist_v1_course_fixture` docstring says so explicitly: "the render-side proof is manual (curl against the deployed demo renderer — no automated GAS render-output harness exists yet, confirmed absent by this session's own investigation)." Confirmed still true 2026-08-24. | same process, but nothing verifies the two sides actually agree before it ships |
| `renderers/a2ui_v1.py`'s capability-aware emitting (`emit_surface(capabilities=)`, `emit_messages()`, `renderers/a2ui_capabilities.py`) and `motion_timeline` in `DEFERRED_CONTAINERS` (2026-10-04) | same decode side as the row above, plus androidx.a2ui on Android | ⚠️ Partial. No capabilities: output is byte-for-byte unchanged (`tests/test_a2ui_capabilities.py::test_no_capabilities_is_byte_for_byte_unchanged`). Degraded output uses only Basic Catalog components the decoder already renders, and a degraded v1.0 surface passes real-schema conformance. The `motion_timeline` pass-through was checked render-side by hand (headless Chromium at 380px, Pixel 7 Pro); still no automated GAS render harness. | same process |
| `renderers/a2ui_v1.py`'s `action_response()`/`call_function()`/`function_response()` | none found — no GAS/JS file references these specific shapes | n/a (nothing to keep in parity yet) | n/a |

## What this means for the current fix (PR 2, in progress)

The two rows with real parity tests are low-risk to change: fix the Python
side, update the `.gs`/`.html` mirror to match, run the existing test, it
tells you the truth.

The `atoms_v1_standard.gs` row is the real exposure — it's exactly the code
path `emit_surface()`'s fix touches most (removing `surfaceProperties`,
restructuring how title/theme/catalogs are carried), and there's no
automated check that the GAS side still agrees after the Python side
changes. Building a real parity test for this row — same pattern as
`test_a2ui_updates_js.mjs`: eval the actual `atoms_v1_standard.gs`/
`_rehydrateV1Surface` JS, feed it real `emit_surface()` output, assert it
decodes back to something render-equivalent — closes this repo's own
already-identified gap, not a new one invented for this fix. Worth building
as part of PR 2 itself, not deferred again.

## Where this is wired in

- `ops/project-ops.yaml`'s `renderer-release` process entry (a2ui-private)
  has a comment pointing here — the process that ships every row in this
  table already exists and needs no changes; what's missing is the guard,
  not the deploy path.
- `a2uithoughts.md` logs the investigation that produced this map, with a
  link back here for the durable reference (thoughts entries are a
  narrative log; this file is the thing to actually consult later).

## Change log: A2UI v1.0 wire format (2026-11-10)

The A2UI emitters now produce the final v1.0 wire format **by default**. This is a default, not an enforcement: v0.9 output and v0.9 consumers still work, and the deployed consumers accept the new and the draft spelling.

- Output: `version: "1.0"`; `@path` / `@call` in binding and function-call positions only; closed `action.event`; no `theme`; surface `catalogId` is the Basic v1.0 catalog and each extension component carries our catalogue's `catalogId`. The draft spelling `"v1.0"` with `{path}` is no longer emitted.
- Surface ids: the default `surfaceId` is now `slug(title)-<8 hex digest of the payload>`. Callers that relied on the bare slug must pass `surface_id=`.
- Capabilities: the legacy `"v1.0"` key is no longer negotiated. A renderer offering it together with `v0.9` gets v0.9; one offering only the legacy key is treated as having sent no capabilities. The v0.9 downgrade path is unchanged.
- Consumers: the Apps Script decoder, the MCP Apps / play renderer bundles and their pages accept `"1.0"` (with `@path`/`@call`, normalised by `_a2uiNormV1`), the draft `"v1.0"` with `{path}`, and v0.9.
- A v0.9 to v1.0 payload converter exists as a local tool outside this repository (idempotent; drops `returnType`, reported; escapes literal `@` keys by doubling); it is not part of this change.
## Change log: v1.0 conformity pass (2026-11-10, branch v1-conformity-2026-11-10)

- Extension catalogues (`a2ui-atoms-v1`, `a2ui-bricks-v1`, `a2ui-state-v1`) are v1.0 catalog documents: `protocolVersion: "1.0"`, relative `common_types.json#/$defs/...` refs only, component definitions in the Basic / VegaChart shape (ComponentCommon is composed by the envelope), `$defs.anyComponent` / `anyFunction`, state functions use the `@call` discriminator. Loaded by the upstream `a2ui_core` `Catalog.from_json` (declared and forced 1.0).
- Catalogue typing: props are Dynamic* values (a prop can be a literal, `@path` or `@call`); `ChildList` is no longer guessed from field names (it made 41 of 179 demo components invalid against our own catalogue); `required` only where the field text marks it, not on the word anywhere (18 false requireds removed).
- Emitters: every ComponentId is a UAX #31 identifier (`<type>_<n>`, was `<type>-<n>`; author ids are sanitised; the form data-model keys follow, `/form_0/...`); Tabs always has at least one tab; aliases (`data_table`, `text_input`) are emitted under their canonical type; wired extension atoms are tagged with the atoms catalogue (only components the state catalogue defines carry the state catalogue id); `bom_emitter` puts its diagnostics in `metadata.extensions.a2uicatalog_bom` and uses `title` on Tabs entries; `call_renderer_function` refuses Basic (rendererOnly) functions; the v0.9 downgrade drops the 1.0-only props `TextField.placeholder`, `Video.posterUrl`, `Slider.steps` and leaves the dataModel untouched.
- Decoder shim: `_a2uiNormV1` unescapes `@@` literal keys. A literal sole-key `{"path": ...}` object in a 1.0 payload is still read as a binding by the old-dialect runtime (needs a runtime change; no emitter produces one).
- Still not done: no render proof on an official v1.0 renderer (none is released); the preview/private atoms are not in the public catalogue, so a surface using them does not resolve against it.
