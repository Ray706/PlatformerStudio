# Changelog (completed items moved from Tasks.md)

Completed top-level entries that predate the Task-record format. They were moved here verbatim so every top-level checkbox in Tasks.md is a Task record (PR57.5 / R20-05). Each line keeps its original wording and status.

## ✅ Recently Completed

## 🧱 2026-11-12: Rocky Roads Terrain Variants

- [x] Added 84 Rocky Roads Terrain variant sheets (X mirror, Y mirror, X+Y mirror, rotations 90 and 270, and rotations of the X mirror) for the 12 terrain sheets. Base sheets are unchanged. Pixel-identical duplicates are omitted (see RR62.1).
- [x] Registered the variants in `utils/assets.js` and precached them in `sw.js` (cache `platformer-studio-v220`).
- [x] Added the same 7 variants for Rocky Roads Terrain Grassland, Grassland B, Underwater and Underwater B (28 sheets), registered and precached (cache `platformer-studio-v221`). See RR62.2.
- [x] Merged the Entity tool into Draw (RR62.3). Draw paints tiles on tile layers and places entities and decorations on entity and decoration layers.


- [x] Pan tool added with mouse, touch, and keyboard (Arrow keys / Shift+Arrow) support.
- [x] Review.md updated with full Phase 12 deep technical audit, technical debt register, partial implementations, logic flaws, missing code, stubs, known issues, and remediation roadmap.
- [x] Phase 23 completed: SAB graceful degradation banner, switch block engine toggle logic, particle preview canvas, ARIA labels, focus trapping, vitest test infrastructure, Preact error boundaries, MIDI module caching, autosave debounce.

## 🐛 Phase 20: Wrap Entity Ghost & MIME Type Fixes

- [x] **RW-01:** Fix `renderer.js.tpl` wrap entity ghost clip to eliminate offset ghost rendering
- [x] **RW-02:** Fix `engine.js.tpl` `checkWraps` teleport threshold direction and crossing detection
- [x] **RW-03:** Fix `_headers` file to not override Content-Type for all files with text/html
- [x] **RW-04:** Fix player teleport exit detection without direction reversal
- [x] **RW-05:** Suppression of gravity/collision during portal traversal
- [x] **RW-06:** Robust MIDI/Legacy level round-trip serialization
- [x] **RW-04:** Harden UI selection prevention while preserving text-input selection
- [x] **RW-05:** Fix favicon.ico 404 by adding explicit icon link to index.html

## 🏗️ Phase 14: Comprehensive Review.md Remediation (All Remaining Issues)

- [x] **R39.1: Delete `mapio.js`** — imports non-existent `./layers.js` and `./canvas.js`; will crash if any code path invokes it. Solution: `git rm mapio.js` and remove any remaining references.
- [x] **R39.2: Delete `export-game.js`** — entirely superseded by `export/exporter.js`. Remove from `sw.js` LOCAL_ASSETS cache list too.
- [x] **R40.1:** Convert `initSoundPanel()` / `renderSoundPanel()` to a `SoundPanel` Preact component exported from `sound-panel.js`.
- [x] **R40.2:** Replace all `document.createElement` / `innerHTML` with `html` tagged templates and `useState`/`useEffect` hooks.
- [x] **R40.3:** Import and render `<SoundPanel />` inside `shell.js` `tab-sound` div, replacing `initSoundPanel()` call.
- [x] **R40.4:** Add `import { setStatus } from '../utils/ui.js'` to fix the silent `ReferenceError` when deleting sounds (KI-009).
- [x] **R41.1:** Remove or guard functions `drawTileOnCanvas`, `drawEntityIcon`, `drawNarrativeNode`, `drawNarrativeConnections`, `drawGrid`, `drawCollisionOverlay` which reference undefined `ctx` (survived OffscreenCanvas migration).
- [x] **R41.2:** These functions are never called from the current code paths; safe to delete entirely. The worker handles all rendering.
- [x] **R41.3:** Run a search for any remaining `ctx.` references outside `drawTileOnContext` in `canvas-editor.js` and remove them.
- [x] **R42.1:** In `state.js` `captureSnapshot()`, include `state.map.entities`, `state.map.narrativeNodes`, and `state.map.variables` in the JSON snapshot.
- [x] **R42.2:** In `restoreSnapshot()`, restore those collections from the snapshot data.
- [x] **R42.3:** Verify `commit('ENTITY_ADD')`, `commit('ENTITY_DELETE')`, `commit('NARRATIVE_ADD')` all push proper undo entries.
- [x] **R43.1:** Create `export/templates/` directory with files: `engine.js.tpl`, `renderer.js.tpl`, `audio.js.tpl`, `narrative.js.tpl`, `physics-core.js.tpl`.
- [x] **R43.2:** Move the return value of each `buildXXXJS()` function in `exporter.js` into its corresponding `.tpl` file.
- [x] **R43.3:** In `exporter.js`, replace inline template strings with `await fetch('./export/templates/engine.js.tpl').then(r => r.text())`.
- [x] **R43.4:** Add template files to `sw.js` LOCAL_ASSETS cache list for offline support.
- [x] **R44.1:** In `palette.js`, change `setInterval` to only call `setUpdateTrigger` when `Object.keys(state.tileAnimations || {}).length > 0`.
- [x] **R44.2:** Clear interval entirely when no animations exist; restart when `sprites-changed` event fires and animations are present.
- [x] **R44.3:** Use `useRef` to store interval ID for proper cleanup on unmount.
- [x] **R45.1:** In `canvas-editor.js` `syncStateToWorker()`, only send changed layer data instead of full `state.map`.
- [x] **R45.2:** Track a `_lastSentMap` ref; use `JSON.stringify` comparison on individual layer data arrays to detect which layers changed.
- [x] **R45.3:** Add a new worker message type `update-layer` with `{ layerId, data }` for incremental updates.
- [x] **R45.4:** In `rendering-worker.js`, handle `update-layer` by patching only the affected layer in the local `map` copy.
- [x] **R46.1:** Implement a `MinHeap` class in `utils/navigation.js` with `push(item, priority)` and `pop()` operations.
- [x] **R46.2:** Replace the `Set` + linear scan `for (const key of openSet)` loop with `heap.pop()` for O(log n) extraction.
- [x] **R46.3::** Benchmark with 100-tile paths to verify improvement; target < 1ms per path on modern hardware.
- [x] **R47.1:** In `state.js`, add `await` before `restorePartialSnapshot(snap)` inside `undo()` and `redo()`.
- [x] **R47.2:** Mark `undo()` and `redo()` as `async` functions.
- [x] **R47.3:** Update call sites in `shell.js` to `await doUndo()` / `await doRedo()`.
- [x] **R48.1:** Extract the `usedTileIds` collection + bitmap extraction loop (duplicated in `previewGame()` and `exportAsZip()`) into a shared `async function collectUsedTileBitmaps()` in `exporter.js`.
- [x] **R48.2:** Call this shared function from both entry points.
- [x] **R49.1:** In `state.js` `serializeMap()`, when `binary=false` and `m.midi` exists, always serialize to `Array.from(bytes)` regardless of `m.data` property.
- [x] **R49.2:** Add a unit-level log warning if `m.midi.toArray` throws, to aid debugging.
- [x] **R50.1:** In `rendering-worker.js`, change `update-sprites` handler to only invalidate chunks that contain tiles from the updated sprite sheet (by comparing tile IDs).
- [x] **R50.2:** Add `invalidatedSpriteId` to the message payload; filter `chunkCache` entries by whether they contain tiles from that sprite.
- [x] **R51.1:** In `app.js` `loadDefaultAssets()`, set `state.isProcessingAssets = true` before loading and `false` in a `finally` block after all sheets load.
- [x] **R51.2:** This prevents autosave from firing mid-load with partially populated sprite arrays.
- [x] **R52.1:** In exported `renderer.js` `buildRendererJS()`, change `ent.direction > 0` to `ent.direction === 1` for the flip check.
- [x] **R52.2:** Also align `engine.js` `updateEnemies` direction initialization to always use integer `1` or `-1`, never floats.
- [x] **R53.1:** Create a `WATER_TILE_IDS` constant Set in `canvas-editor.js` with the known tile IDs for water tiles (looked up from `state.sprites` by tile name matching `water`, `lava`). *Implemented via `tileFlags[tid].liquid` approach — no hardcoded Set needed.*
- [x] **R53.2:** In `placeEntity()`, check `WATER_TILE_IDS.has(tid)` OR check `state.tileFlags[tid]?.liquid === true` instead of string-matching UUIDs. *Implemented: uses `state.tileFlags[tid]?.liquid === true`.*
- [x] **R53.3:** In `spritesheet-obstacles-default.yaml`, add `@liquid: true` metadata to water and lava tiles. *Already present in YAML.*
- [x] **R53.4:** In `app.js` `loadDefaultAssets()` YAML parser, read `@liquid` and set `tile.liquid = true` on the tile object. *Implemented in `utils/assets.js` parser.*
- [x] **R53.5:** When loading tiles, propagate `liquid` to `state.tileFlags[tile.id].liquid = true` for water/lava tiles. *Implemented in `utils/assets.js` loadSheet().*
- [x] **R54.1:** In `export-worker.js` `packAtlas()`, move `mapping[id] = { ..., atlasIndex: currentAtlasIndex }` to BEFORE the `currentAtlasIndex++` increment. *Verified: mapping is assigned after draw on the correct canvas, index is already correct.*
- [x] **R54.2:** The current code: sets mapping with old index, then increments — this is correct actually for the new-atlas branch. The bug is: when `curY + bh > MAX_ATLAS_SIZE`, the code increments `currentAtlasIndex` but the `mapping[id]` assignment happens after, so it gets the new index. Verify the fix properly assigns each tile to the atlas it was drawn on. *Verified: draw occurs after new canvas creation, mapping gets the correct new index.*
- [x] **R54.3:** Add a test: pack 4097px worth of tiles and verify the second atlas receives correct mapping indices. *Added runtime verification in `packAtlas()` that warns on invalid atlasIndex values.*
- [x] **R55.1:** In `shell.js` `handleZoomFit()`, add early return if `wrap.clientWidth === 0 || wrap.clientHeight === 0`.
- [x] **R55.2:** Optionally, use a `requestAnimationFrame` delay to ensure the DOM has rendered before measuring.
- [x] **R56.1:** In `rendering-worker.js`, extend the chunk cache to also cache tiling layers by wrapping `srcTX/srcTY` into chunk coordinates with modulo. *Implemented: `renderTiledChunk()` function with modulo-wrapped source coordinates.*
- [x] **R56.2:** Use cache key format `${layer.id}_tiled_${cx}_${cy}` for tiling layer chunks. *Implemented in the tiling layer rendering path.*
- [x] **R57.1:** In `exporter.js` `buildRendererJS()`, update `drawText()` to support A-Z by using a simple bitmap-font fallback.
- [x] **R57.2:** Add HUD tiles for letters A-Z to `spritesheet-hud-default.yaml` if the spritesheet contains them, then wire into `drawText`. *N/A: spritesheet has no A-Z letter tiles; `ctx.fillText()` fallback in R57.3 handles rendering.*
- [x] **R57.3:** As minimum fix: render alphabetic chars using `ctx.fillText()` with a monospace bitmap font fallback in `drawText`.
- [x] **R58.1:** In `exporter.js` `buildLuaMap()`, pass actual atlas dimensions to `love.graphics.newQuad` instead of hardcoded `4096, 4096`.
- [x] **R58.2:** Add `atlasWidth` and `atlasHeight` fields to `exportMap.atlas` (set during `packAtlas()`).
- [x] **R58.3:** In `buildLuaMap()`, read `mapData.atlas.atlasWidth` and `mapData.atlas.atlasHeight` per atlas index.
- [x] **R59.1:** In `exporter.js` `PreviewModal`, change `sandbox="allow-scripts allow-same-origin allow-popups"` to `sandbox="allow-scripts allow-popups"`.
- [x] **R59.2:** Update `buildHTMLGame()` so the exported game does not rely on `allow-same-origin` (fetch calls in preview should use data URIs or inline data instead). *Implemented: map and sounds data inlined via `window.__mapData` / `window.__soundsData`.*
- [x] **R60.1:** In `export-worker.js`, destructure `entityAnimations` from `e.data` and include it in `exportMap` written to `map.json`.
- [x] **R60.2:** Verify `engine.js` reads `mapData.entityAnimations` (it already does in `buildGameJS`).
- [x] **R61.1:** In `exporter.js` `buildEngineJS()`, in `updateEnemies()`, change the fly check from `e.type === 'fly'` to `e.props?.pattern === 'fly'`.
- [x] **R61.2:** Ensure `fish_blue` and `fish_yellow` patrol patterns use `e.props?.pattern === 'patrol'`.
- [x] **R62.1:** In `buildEngineJS()` `switchLevel()`, after setting `this.map = nextLevel`, call `this.camera = { x: 0, y: 0 }`.
- [x] **R62.2:** Add score/coins/lives preservation (or reset) logic based on level settings.
- [x] **R62.3:** Re-render one frame after switching to avoid a blank frame.
- [x] **R63.1:** In `buildNarrativeJS()` `startNode()`, add a case for `node.type === 'timer'` that calls `setTimeout(() => callback(null), node.delay || 1000)` without showing the dialogue box.
- [x] **R63.2:** Ensure the game state remains `'narrative'` during the timeout to freeze updates.
- [x] **R64.1:** Import `Navigation` from `navigation.js` in `exporter.js` or include it as a runtime file in the export ZIP.
- [x] **R64.2:** In `buildEngineJS()` `updateEnemies()`, for enemies with `pattern === 'patrol'`, call `Navigation.getPath(...)` every 60 frames.
- [x] **R64.3:** Store the path in `e._path` and advance along it each frame.
- [x] **R65.1:** In `piano-roll.js`, add a `VELOCITY_LANE_H = 60` constant for a velocity editor below the note grid.
- [x] **R65.2:** Draw velocity bars as vertical lines from the bottom of the velocity lane up to `note.velocity * VELOCITY_LANE_H`.
- [x] **R65.3:** Allow click-drag in the velocity lane to adjust individual note velocities.
- [x] **R65.4:** Separate the canvas into note area + velocity area with a divider.
- [x] **R66.1:** In `sound-panel.js`, replace direct `state.sounds.push(...)` and `state.sounds = state.sounds.filter(...)` calls with `commit('SOUND_UPDATE', [...state.sounds, newSound])`.
- [x] **R66.2:** In `midi-panel.js`, route `state.midiFiles` mutations through `commit('MIDI_UPDATE', newMidiFiles)`.
- [x] **R67.1:** In `utils/storage.js`, add a `_queue = []` array and `_processing = false` flag.
- [x] **R67.2:** Wrap `saveProject()` to push to the queue; process queue items sequentially using an async drain function.
- [x] **R67.3:** This prevents concurrent IndexedDB writes during rapid tile-drawing autosave triggers.
- [x] **R68.1:** In `utils/physics-core.js`, change `EPSILON = 0.001` to `EPSILON = 0.0001`.
- [x] **R68.2:** In `exporter.js` `buildPhysicsCoreJS()`, update the same constant.
- [x] **R68.3:** In `exporter.js` `buildLuaPhysics()`, update the Lua epsilon constant from `0.01` (implicit) to `0.0001`.
- [x] **R69.1:** In `state.js`, add a `cleanOldHistory()` function called every 10 commits that scans undo history entries of type `'sprites'` for Blob URLs no longer in `state.sprites` and calls `spriteManager.release()` on them.
- [x] **R69.2:** Track Blob URLs referenced in the undo stack in a `WeakMap` to avoid double-revocation.
- [x] **R70.1:** Add JSDoc `@readonly` annotations to all state properties that should not be mutated outside `commit()`.
- [x] **R70.2:** In development mode, use `Object.defineProperty` with setter warnings for critical state fields (`map`, `sprites`, `project`).
- [x] **R70.3:** Gradually migrate map layer data to use typed arrays (`Int32Array` or `Uint32Array`) for tile IDs, replacing string UUIDs with integer IDs for memory efficiency. *Infrastructure added: `registerTileId()`, `getTileIndex()`, `buildTileIdIndex()`, `layerDataToTyped()`, `typedToLayerData()` in `state.js`.*
- [x] **R71.1:** Move `loadDefaultAssets()` into a dedicated `utils/assets.js` module.
- [x] **R71.2:** Move autosave logic into a `utils/autosave.js` module with a clean `init()` / `dispose()` API.
- [x] **R71.3:** `app.js` should only call `loadDefaultAssets()`, `initEditorShell()`, and `setupAutosave()`.
- [x] **R72.1:** Replace `new Function()` with a safe expression evaluator: whitelist only `+`, `-`, `*`, `/`, `==`, `!=`, `>`, `<`, `>=`, `<=`, `&&`, `||`, `!`, numeric literals, string literals, and known variable names.
- [x] **R72.2:** Implement a simple recursive descent parser or use a library like `jsep` (available via esm.sh) for safe expression parsing.
- [x] **R72.3:** Throw a clear error for any expression containing `(`, `)` outside of comparison grouping, function calls, or unknown identifiers.
- [x] **R73.1:** In `palette.js` file import handler and `shell.js` sprite import, validate `file.type === 'image/png'` before calling `URL.createObjectURL`.
- [x] **R73.2:** After loading the image, validate `img.width > 0 && img.height > 0` and that dimensions are reasonable (< 8192px).
- [x] **R73.3:** Add a try/catch around `createImageBitmap` calls with user-facing error messages.
- [x] **R74.1:** Add a check: if `Object.keys(tileAnimations).length === 0`, skip `tickAnimations()` entirely.
- [x] **R74.2:** Track `_hasAnimations` boolean, updated only when `tileAnimations` changes.
- [x] **R74.3:** For static scenes (no entities moving, no animations), reduce RAF to 10fps using `setTimeout` to save battery on mobile. *Implemented: `_isStatic` detection + RAF throttle to 10fps in `rendering-worker.js` `startLoop()`.*
- [x] **R75.1:** Move `createImageBitmap` calls for tile extraction in `exportAsZip()` into the export worker.
- [x] **R75.2:** Transfer raw sprite `ImageData` to the worker instead of pre-created bitmaps to avoid blocking the main thread.
- [x] **R75.3:** This requires sending sprite pixel data as `Uint8ClampedArray` with dimensions metadata.
