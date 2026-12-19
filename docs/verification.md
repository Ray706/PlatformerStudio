# Verification — 2026-11-06

## PR61 Rust continuation — v1631 baseline

[Implementation and executed evidence](pr61-rust-verification.md): both generated Rust binaries compile, 24 native/HTML scenarios (1,154 frames) match, the 42-suite Lua regression gate passes, and all 18 shared fixtures pass in real LÖVE. The completed v1631 Lua family/control/bomb work and per-level escaped reports are preserved. PR61 is not yet complete.


## PR61 continuation — controls and bomb parity

PR61.5 completed: [implementation, commands and limits](pr61-5-verification.md). New comparisons execute the HTML handlers and generated Lua: 61 control scenarios / 436 steps, plus 24 combined control/blast scenarios / 144 steps. The control and blast stages are shared with gameplay, not reimplemented in the tests. Both comparisons also run under LuaJIT with minified output. Lever and custom controls no longer carry the former unsupported warning; other Lua gaps remain (23 exact names and 3 prefixes).

The regression gate is expanded from 37 to 42 suites and passes, including existing shared state, mouse/player bomb, rotation and enemy regressions. The new component traces keep actors at spawn and do not claim full main-loop, health/HUD, particle, real LÖVE or native Rust parity. Details and remaining limits are in the linked verification note.


## PR61 continuation — named export limitations

PR61.2: preflight and packaged Lua/Rust/WASM limitations share `collectExportSubtypeIssues`. Diagnostics are per subtype per level, with target-specific partial reasons. All current named Lua gaps (24 exact, 3 prefix) and 13 previously ported subtypes are covered across two levels by `node tests/export-limitations.mjs`. The test runs actual preflight, Rust/WASM package builders and the Lua report builder; browser-only Lua ZIP orchestration is checked as a source integration contract, not by downloading a ZIP. It also covers Markdown escaping, empty reports, duplicate entities, and non-mutation.

Passing focused commands: `node tests/export-limitations.mjs`, `node tests/export-subtype-support.mjs`, `node tests/rust-export.mjs`, `node tests/rust-lava-props.mjs`, `node tests/export-builders.mjs`. These are generator/diagnostic checks, not native Rust, LÖVE, or gameplay acceptance. The existing `uv run --no-project --with lupa python tests/pr61-4.py` regression gate also passed: 37 suites, 0 failures, including 18 shared HTML/Lua state fixtures and the minified LuaJIT family suites. Type-check ratchets pass with TypeScript 5 (utils and wide: 0 errors; strict: the unchanged 3-error baseline). `task-ledger`, `task-index`, `asset-paths`, `reference-integrity`, `sw-coverage` and `sw-behavior` passed. The service-worker list now includes the new report module and two previously omitted Lua enemy modules; content baseline refreshed through v215. The preview page check reported no console errors.

Known unrelated failure: `node tests/line-budget.mjs` reports `editor/properties-panel.js` at 2012 lines against its existing 1997 ceiling; that file and its ceiling were not changed in this continuation. No claim of a completely green repository suite. Other PR61 work remains open or partial in Tasks.md.


## Update 2026-11-14 (PR35.2, PR35.5)

Node: all 70 `tests/*.mjs` files pass, 0 failures. Service-worker cache bumped to platformer-studio-v115 with the baseline refreshed (`tests/sw-cache-baseline.json`); `sw-coverage` and `sw-behavior` pass.

New or changed evidence:
- `tests/history-budget.mjs`: redo entries count toward the 96M-character budget. Before the change, all 40 redo entries were kept; after, 33 are kept. Undo and redo now trim.
- `tests/generic-patch-history.mjs`: typed tile deltas interleaved with patch entries, the `'full'` snapshot path, and redo-branch discard, with the real fast-json-patch. Two scratch mutants (reversed patch direction, dropped typed tile restore) fail.
- `tests/project-budget.mjs`: command refusals for OVERWORLD_SET, LEVEL_ADD and MAP_RESIZE keep the live state and undo target; an over-budget `deserializeMap` import leaves the level list and asset lock unchanged. The file now uses the vendored real fast-json-patch instead of a throwing stub.
- F-39 gaps (2026-11-14): `project-budget.mjs` §11b covers imported level and overworld tileSize refusal (a scratch copy with those checks removed fails with "Missing expected rejection"). The other three gaps — MAP_SETTINGS_UPDATE tileSize, level sum, and decoded sprite pixels — were already covered by `project-budget.mjs` §8, §7/§11 and `sprite-import-budget.mjs` §4.
- Browser (preview, 2026-11-14): a 6000×6000 sheet (36.0M pixels) through the real `deserializeMap`. Refused before decode: 0 images decoded, 294 ms. Decode-first emulation: about 137 MB of decoded pixels, 897 ms. The JS heap did not change in either run, so it does not show decoded bitmap memory. The "before" column is an emulation, not the old code.

Still not verified: chunk-surface memory in a browser (64 MiB / 512-entry cap in `editor/rendering-worker.js` is tested only by the accounting in `tests/worker-smoke.mjs`), tab stability, real devices.

Node: 45 top-level suites, 0 failures (2026-11-06 baseline, below). Syntax: 128 JavaScript/template/test files, 0 failures. Baseline before changes: 37 suites, 0 failures.

Commands: `node tests/<suite>.mjs`; syntax via `node --check --input-type=module` on each source. The optional benchmark is separate: `node tests/bench/memory.mjs`.

Service-worker cache: platformer-studio-v74. The baseline was deliberately refreshed after the code/cache update. Module/existence/content checks cover 401 precached entries.

No browser, screenshot, real-device, real IndexedDB, downloadable ZIP, or executable LÖVE acceptance was run. Transaction tests model request success and transaction abort/completion explicitly. Several state/history tests still stub fast-json-patch. The export suite imports actual generators and compiles the actual self-contained runtime, but does not execute a game or the ZIP orchestrator.

| Suite | Result |
|---|---|
| tests/asset-diagnostics.mjs | PASS |
| tests/asset-paths.mjs | PASS |
| tests/autosave-race.mjs | PASS |
| tests/busy-guard.mjs | PASS |
| tests/csv.mjs | PASS |
| tests/dev-flags.mjs | PASS |
| tests/device-limits.mjs | PASS |
| tests/diagnostic-focus.mjs | PASS |
| tests/dirty-state.mjs | PASS |
| tests/doc-guard.mjs | PASS |
| tests/document-schema.mjs | PASS |
| tests/export-builders.mjs | PASS |
| tests/history-coalescing.mjs | PASS |
| tests/history-remote.mjs | PASS |
| tests/id-fallback.mjs | PASS |
| tests/layer-move-history.mjs | PASS |
| tests/layer-pruning.mjs | PASS |
| tests/level-undo.mjs | PASS |
| tests/local-storage.mjs | PASS |
| tests/map-resize.mjs | PASS |
| tests/module-loader.mjs | PASS |
| tests/narrative-expression.mjs | PASS |
| tests/native-dialogs.mjs | PASS |
| tests/overworld-contract.mjs | PASS |
| tests/overworld-fill.mjs | PASS |
| tests/overworld-graph.mjs | PASS |
| tests/overworld-history.mjs | PASS |
| tests/overworld-lua-parity.mjs | PASS |
| tests/overworld-progress.mjs | PASS |
| tests/overworld-regression.mjs | PASS |
| tests/overworld-roundtrip.mjs | PASS |
| tests/overworld-selection.mjs | PASS |
| tests/overworld-transitions.mjs | PASS |
| tests/perf-budget.mjs | PASS |
| tests/preview-trust.mjs | PASS |
| tests/project-merge.mjs | PASS |
| tests/reference-integrity.mjs | PASS |
| tests/sheet-metadata.mjs | PASS |
| tests/state-direct-writes.mjs | PASS |
| tests/stomper-runtime.mjs | PASS |
| tests/storage-transactions.mjs | PASS |
| tests/sw-behavior.mjs | PASS |
| tests/sw-coverage.mjs | PASS |
| tests/tile-index.mjs | PASS |
| tests/worker-smoke.mjs | PASS |

## Update 2026-11-14 (PR35.3–PR35.8 work in progress)
- Full Node run after the levels repair, the sound refusal, the F-45 cost test, and the service-worker bump to platformer-studio-v117 (baseline refreshed): all 71 `tests/*.mjs` suites exit 0. The first run failed `sw-coverage` because `state.js` changed after the v116 baseline; the cache name was bumped and the baseline rewritten, and the check passed.
- F-45 checks: `tile-layer-changed` is emitted from five paths in `editor/state.js`, so the shell subscription is live. The canvas flood fill emits `map-changed` without cell detail, so it takes the full rebuild. `tests/minimap-paint.mjs` now bounds `isOccupied` calls for a single-cell repaint on the overlapping-box path (1100x800). Not verified: a side-by-side with the old `renderMinimap` (no pre-change copy exists).

- Full Node run: 71 `tests/*.mjs` suites passed (the 2026-11-06 count of 45 has been superseded). `history-budget.mjs` is the slowest at about 36 s.
- F-41 (`tests/project-import-rollback.mjs`): a failed import revokes every blob URL it created; a non-list `sprites` field is refused with the live project unchanged; `tileFlags: null` falls back to `{}`. `levels: null` or an empty level list loads one blank level (repair, per the user's decision); a non-list `sounds` is refused. Open gaps: compact templates. Missing-sound handling follows the user's decision: names stay in the dropdown and the load-time dialog shows the sound name and file path.
- F-45 (`tests/minimap-paint.mjs`): the dirty-cell repaint matches a full repaint at fractional scales. The first version (3×3 clear) failed this check, because rounded cell boxes overlap their neighbours. Browser timing of the minimap is not yet measured.
- F-46 (`tests/worker-smoke.mjs`): isolated-tile cache bound, in-flight plan cap, superseded-plan rejection, and one layer snapshot per generation. `rendering-worker.js` is precached, so the service-worker cache is `platformer-studio-v116`.
- F-40 and F-44: no new Node evidence. F-40 needs real IndexedDB runs and user confirmation. F-44 needs device or browser tab-stability evidence.

## Update 2026-11-14 (PR35.4 missing sounds, PR35.6 browser pass, sw v118)

- Missing sounds (`tests/missing-sounds.mjs`): name merge; uses collected from entity slots and narrative nodes; detection of unknown ids, samplers without data, and sample files that fail to load; failures are retried, successes are cached; a sound name survives delete, save and load; `project-loaded` and `level-switched` fire. The dialog itself is browser-only and was not opened in a browser run.
- `levels: null` repaired and non-list `sounds` refused (`tests/project-import-rollback.mjs`, rerun passed).
- `utils/missing-audio.js` is precached. `platformer-studio-v119` (bumped again after `shell.js` changed; app-start check added); baseline rewritten; `tests/sw-coverage.mjs` passed (446 referenced local assets, 554 precached entries).
- `editor/shell.js` now imports directly (module-loader rule). `tests/module-loader.mjs` passed after the change.
- Full Node run after these edits: `history-budget.mjs` exits 0 but takes about 37 s alone and exceeded a 40 s per-suite cap when run in a batch. Recorded as a slow suite; not changed.
- F-44 browser pass (headless preview, anonymous visitor): cold load, console errors 0, no missing-sound dialog, 390×844 no horizontal overflow. Not run: tile placement and undo, preview close, modal focus, gestures, cold offline start, sampled pixels. Collaboration and LÖVE parity skipped.
- F-40: no real-IndexedDB run this pass.
- Staging order (`tests/import-staging-order.mjs`): MIDI decode is staged before publish. The legacy-layer migration count ran after the typed-layer conversion, so the storage version write never happened; the count now runs first, and a failed import restores the previous storage version. Full suite after this: `sh tests/run-all.sh` 110 tests, 0 failures; `sw-coverage` bumped to platformer-studio-v196 (`SW_AUTO_BUMP=1`).
- Missing-sound dialog browser check (headless preview, anonymous visitor): the dialog opened with an unknown id ("Unnamed sound", no id shown) and a missing sample file (name plus path). The one console error was the expected 404. Sound IDs are not shown, by user decision: an ID gives the user nothing to find or replace the file with.
- End-to-end `sprites:` compact-template test (`tests/compact-sprites-loader.mjs`): the real `loadDefaultAssets` loads a fixture manifest, and a failing sheet does not stop the others. Full suite: 111 tests, 0 failures.
- Open: the scan covers only the active level, by design.

## PR35.2 baseline files (2026-11-14)

- Pre-change copies uploaded by the user: `uploads/state.js` (old `editor/state.js`) and `uploads/document-schema.js` (old `utils/document-schema.js`, no `assertSpriteBudget`).
- `utils/image-header.js` did not exist before PR35.2; it is new, so it has no baseline file. The old path is the sprite decode loop in `uploads/state.js` (about line 2058, `loadImage` on each sheet, no budget check). The new path reads headers first (`readImageDimensions`), refuses over budget, then decodes.
- The "before" browser numbers in this file are still an emulation of that decode-first path. They would become a live measurement only if the old `state.js` were served for one run.

## PR54.4 / PR55.1 — CSP-compatible preview implementation

- Full Node run: `sh tests/run-all.sh` → `TOTAL=101 FAILS=0`. This supersedes the earlier 99/100 Cycle 8 result.
- Policy remains **Report-Only**. No browser CSP verification or enforcement was performed in this continuation.
- `tests/preview-csp.mjs` verifies identical script bytes between preview and single-file downloads, escaped project data, no inline preview scripts/event handlers, modular output, and idempotent cleanup of both blob URLs including a failed build.
- `tests/preview-trust.mjs` executes the real runtime author-script path in a Node VM. `tests/preview-scaling.mjs` executes the generated bootstrap against a mock DOM. These do not emulate browser CSP or sandbox fetch permissions.
- `tests/security-headers.mjs` pins script sources, calculates the exact inline-import-map SHA-256 hash and inventories dynamic compilation sites. The sole permitted site is the shared entity/narrative compiler in `engine.js.tpl`.
- Service-worker cache v176; content baseline refreshed; 490 referenced local assets and 642 precached entries checked.

### Browser enforcement gate (not yet run)

Use a host that actually serves the response headers from `_headers`. Do not infer enforcement from the presence of the file or a clean console on a host that ignores it. Record browser/version, actual response headers, CSP violation events and functional outcomes.

1. In each document, capture `securitypolicyviolation` events early, including effective directive, blocked URI and disposition. Confirm the revised Report-Only header is present on the editor response.
2. Open the editor and verify its hash-authorized import map and esm.sh imports work. Start a preview; verify the external classic blob script loads inside the opaque-origin sandbox (no `allow-same-origin`), then reload it, open the live preview in a new tab, and close it. No CORS or blob-permission errors may be ignored.
3. Use a scripted entity that increments a visible state value and a scripted narrative node that changes a variable. Assert their expected state changes (including narrative exactly-once semantics), not only absence of errors. Exercise the modular game export on the same header-capable host. Single-file downloads retain inline code and require their own host policy/hash; they are not silently converted to modular exports.
4. In a disposable enforcement fixture, verify an unapproved inline script/event handler is blocked and produces a violation while the approved import map, blob bootstrap and runtime compiler work. Remove eval permission in another fixture and verify that author-script compilation fails. This prevents a false green caused by an inactive CSP.
5. Temporarily enforce the candidate policy on staging and repeat the editor, preview, scripted-entity, narrative and modular-export cases. Only after all five pass with zero unexpected violations, promote the production header to `Content-Security-Policy` and record the evidence. PR54.4 / PR55.1 remain partial until then.

Security limitation: eval, same-origin scripts, esm.sh and blob scripts are trusted execution sources. Neither this policy nor the Node tests establish that arbitrary imported projects are safe. The preview sandbox limits same-origin DOM/storage access, not all script effects or resource exhaustion.

## Review cycle 9 continuation — evidence

Recorded from this session's runs.

- `sh tests/run-all.sh`: TOTAL=103 FAILS=0 (includes `tests/external-pins.mjs` and `tests/typecheck-config.mjs`, new this cycle).
- `SW_AUTO_BUMP=1 node tests/sw-coverage.mjs`: bumped `CACHE_NAME` platformer-studio-v177 → v178 after the post-bump edits to precached `utils/scene-assets.js`. A plain run passes: 490 referenced local assets, 642 precached entries. `sw-behavior` passes.
- Type check: `TYPESCRIPT_MODULE=/tmp/tsx/node_modules/typescript/lib/typescript.js node tests/typecheck.mjs` passes at the 73-error baseline (`editor/` and `export/`; `utils/` 0). TS2304 is 0.
- `node tests/task-ledger.mjs`: 335 done, 109 partial, 38 open. `node tests/task-index.mjs`: ok.
- Not run in this environment (outstanding, not passing): browser gate for the PR55.1 script policy, browser and 390×844 harness (PR55.7), hosted CI run, LÖVE and Rust native runs (PR55.6), and the Lua Stomper Python suites.
- Known gap: the mask-layer and Hud-designer defects fixed this cycle were found by the type check, not by a runtime test (PR56.1).
- Lua Stomper Python suites (run with `uv run --no-project --with lupa --with pillow --with numpy python <file>`): `lua-stomper-solids` 18 checks, 0 failures; `lua-stomper-modes` 22 checks, 0 failures; `lua-html-stomper-parity` 8 scenarios, 0 mismatches; `lua-anim-frame-parity` 17 checks, 0 failures. These are source-level lupa runs, not a native LÖVE run (PR55.6 stays open).
- Type-check scopes (revision 1546): `tests/typecheck.tsconfig.json` restored to the original utils-only config; baseline 0 errors. The wide scope `tests/typecheck-wide.tsconfig.json` (utils, editor, export) has baseline 73 errors in `tests/typecheck-wide-baseline.json`. `TYPESCRIPT_MODULE=/tmp/tsx/node_modules/typescript/lib/typescript.js node tests/typecheck.mjs`: utils passed (0), wide passed (73).
- `node tests/typecheck-config.mjs` (PR56.2): both scopes pinned; utils sha256 85c0ddbe2a9d0925c4fd12b5841914f148fb9da3c6eb5cdfe65eb06edc9c0080; wide sha256 e750dcdd973214a86a20199bb563740576b113e4a9e85e9c6a7daf0ccc86445d.
- PR56.3 (type-check burn-down): wide baseline 62 → 0 (`editor/` and `export/` fixed by type-only annotations). Third scope `tests/typecheck-strict.tsconfig.json` (utils with `strict`), baseline 518 errors in `tests/typecheck-strict-baseline.json` (was 1187; batches 1 to 3 of the file-by-file burn-down: `utils/` JSDoc and typed defaults, no runtime change). `TYPESCRIPT_MODULE=… node tests/typecheck.mjs`: utils passed (0), wide passed (0), strict passed (518). `node tests/typecheck-config.mjs`: strict sha256 d5753c548a5e95cc83ca1939f25dd094a1e98cb4c7a69be476d7090432c7422d. `sh tests/run-all.sh`: TOTAL=103 FAILS=0. Service worker bumped to platformer-studio-v181. `ENTITY_DEFS` is typed with an `EntityDef` typedef (not `any[]`); the three scopes still pass (utils 0, wide 0, strict 518). Service worker bumped to platformer-studio-v183 after the strict burn-down edits (v182 for the batch, v183 for the `utils/autosave.js` timer fix that restored the bare `setTimeout`).
- Cycle 9 real-error fixes (revision 1546): `editor/rendering-worker.js` second entity loop now declares `entityVerticalAlign` (was an undefined name, a runtime ReferenceError on switch blocks with a tile). Wide baseline 73 to 62: typed the SAB lock (`Int32Array`), `export/resource-lifecycle.js` options, the exporter `createBitmap` wrapper and the `runtime-fixtures` tuple; the wide scope now uses lib ES2024 for `Atomics.waitAsync`.

- Revision 1546 full run: 103 Node suites, 103 passed, 0 failed (split run: 55 + 48). Service worker bumped to `platformer-studio-v179` for the rendering-worker change.

- PR61.3 / PR61.6 (state fixtures, Lua doors): `node tests/state-fixtures.mjs` — 5 fixtures, HTML runs match their expect blocks (player walk, default walk, jump, door-key-gating, door-no-key). `uv run --no-project --with lupa python tests/state-fixtures.py` (Lua 5.5, not LÖVE) — 5 fixtures, 0 failing, 0 XFAIL; the jump landing lag was a Lua bug in `export/lua-world.js`, now fixed. Not run: headless LÖVE, Rust. `tests/export-subtype-support.mjs` (PR61.2) — ok, `locked_door` and `small_door` kept as partial. Service worker `platformer-studio-v206`. Full `sh tests/run-all.sh`: the only failure is `tests/line-budget.mjs` (`editor/rendering-worker.js` 2097 vs ceiling 2086, predates Phase 61).

- PR61.3 second slice / PR61.6 (paired doors and warps): `node tests/state-fixtures.mjs` — 8 fixtures, HTML runs match their expect blocks (adds paired-door-action, paired-door-jump, paired-warp; the runner now sets a camera and viewport for `handlePairedDoor`). `uv run --no-project --with lupa python tests/state-fixtures.py` (Lua 5.5, not LÖVE) — 8 fixtures, 0 failing, 0 XFAIL. Lua suites rerun after the paired-door edits: `lua-stomper-solids` 18/0, `lua-stomper-modes` 22/0, `lua-html-stomper-parity` 8 scenarios/0 mismatches, `lua-anim-frame-parity` 17/0, `lua-player-config`, `lua-k16-liquids`, `overworld-lua-parity` ok. `tests/export-subtype-support.mjs` ok (37 exact, 3 prefix; `paired_door` and `invisible_paired_warp` now partial). Rust warning reworded to behaviour-less static art to match the README and EXPORT_LIMITATIONS (no Rust build run). `tests/pixel-frog-goal-lua.mjs` assertion updated for the trophy freeze also clearing `action`. Service worker `platformer-studio-v208` (bumped twice this slice, for the subtype list and the validation message). Not run: headless LÖVE, Rust build.
- PR61.3 crouch guard / PR61.6: stomper crouch (`paired-door-jump-crouch`) added; `export/lua-entities.js` gates the paired-door jump and the normal jump on `crouchHeld` (stomper, grounded, down; JS `!crouchHeld`). `node tests/state-fixtures.mjs`: 9 fixtures, HTML matches expect. `uv run --no-project --with lupa python tests/state-fixtures.py`: 9 fixtures, 0 failing. Handheld and Kenney16 crouch not ported.
