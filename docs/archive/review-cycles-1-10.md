# Review Cycles 1–10 (archived)

Archived on 2026-11-18 from Review.md sections 1–20 (PR60.4, R23-07). Sections 1–9 predate the numbered cycles and cover the earliest audits; sections 10–20 are review cycles 2–10. Text is unchanged. Finding IDs in this file (R16-*, R17-*, R18-*, R19-*, R20-*, and the R51/R52 phase review IDs) remain resolvable: tests/task-index.mjs reads this file and Review.md.

---

## 1. Executive Summary

PlatformerStudio is a substantial browser-based 2D game editor with typed map
layers, worker-backed rendering, history commands, IndexedDB persistence,
YAML-driven assets, and HTML/Lua export paths. Phase 30 adds data-driven
Stomper assets, collectible behavior, animated FX, and editor/runtime controls.

The current review confirms that the HTML engine/renderer has focused
behavioral coverage, but it also found concrete LÖVE parity defects in entity
collisions, Stomper controls, coin/HUD accounting, animation timing, and
projectile handling. The Lua generator passes syntax parsing but has not been
executed by a LÖVE runtime. The workspace also has open project-wide review
work in `Tasks.md`, including history consistency, a browser test harness,
offline asset-manifest coverage, accessibility, and export trust boundaries.

---

## 2. Architectural Strengths

### Rendering Pipeline
- **OffscreenCanvas Worker**: Rendering runs on a dedicated worker, keeping the main thread responsive even on large (500x500+) maps.
- **Multi-Layer SharedArrayBuffer (R82)**: All visible tile layers synchronize via SAB for zero-copy reads. The rendering worker reads tile indices directly from shared memory without serialization overhead.
- **Chunked Rendering**: 16x16 tile chunks with cache invalidation per-layer/per-sprite for efficient redraws.
- **Delta Diffing (R45)**: Only changed layer data is sent to the worker, reducing postMessage volume.

### State Management
- **JSON Patch Undo/Redo (R16.1)**: Efficient delta-based history with sparse tile_delta entries (R90) for per-draw-stroke granularity.
- **Int32Array Typed Layers (R79)**: All tile layer data stored as flat Int32Array buffers — 10x memory efficiency vs string[][].
- **Immutable Proxy Guard (R80)**: Dev-mode Proxy warns on direct state mutations outside `commit()`.
- **SpriteManager (R16.3)**: Blob URL ref-counting with automatic revocation and periodic GC of orphaned URLs.

### Storage & Integrity
- **IndexedDB Transaction Queue (R28.1)**: Sequential write processing prevents concurrent IndexedDB corruption.
- **SHA-256 Binary Checksum (R81)**: Combined JSON + binary Blob hashing for full project integrity verification.
- **Write-Ahead Verification (R16.2)**: Pending+atomic swap pattern prevents partial writes.

### Physics & AI
- **Unified PhysicsCore**: Sub-pixel AABB resolution with slope, circle, and SAT collision. Epsilon-standardized across JS and Lua runtimes.
- **Navigation with MinHeap A\***: O(log n) pathfinding with jump-aware arcs (R93) for grounded enemies.
- **OBB Support (R84)**: SAT-based oriented bounding box detection for rotated entities (diagonal saws, tilted spikes).

### Export Pipeline
- **Self-Contained HTML Preview/Export**: Single-file deployment with embedded atlas, sounds, and bundled runtime — no external dependencies.
- **Modular HTML Export**: Multi-file modular export for advanced hosting setups.
- **Lua (LÖVE 2D) Export**: Full Lua runtime with ADSR audio synthesis, parallax, collision, and narrative systems.
- **Adaptive Atlasing (R25.3)**: Multiple atlas textures when packing exceeds 4096px.
- **Template Extraction (R37.2)**: All runtime JS/Lua code in separate `.tpl` files for maintainability.

### UI/UX
- **Preact + HTM**: Reactive UI components without a build step — modal portals, toolbar, layers, palette, command palette, sound panel, MIDI panel.
- **Mobile-First**: Responsive layout with bottom-sheet panels, touch interaction layer, pinch-zoom, long-press tool wheel.
- **Command Palette (Ctrl+K)**: Fuzzy search across tiles, entities, levels, sounds, MIDI files, and actions. Recent actions tracking.
- **Start Screen Builder (R102)**: WYSIWYG title/background/font config for exported games.

---

## 3. Known Limitations & Enhancement Opportunities

### Architecture
| # | Area | Description | Priority | Recommendation |
|---|------|-------------|----------|----------------|
| E1 | SAB Fallback | Safari blocks SharedArrayBuffer without COOP/COEP headers — no graceful degradation UX | Medium | Add a user-facing notification when SAB is unavailable, explaining COOP/COEP requirement |
| E2 | Typed Layer Backward Compat | Legacy `string[][]` layers are auto-converted on load, but old autosaves in localStorage may still have string data | Low | Add a one-time migration banner + `localStorage` version bump |
| E3 | Render Worker Static Detection | Activity scoring now resumes rendering after viewport, selection, asset, and tile changes; transport-mode behavior still needs automated coverage | Low | Keep covered by the browser regression harness (PR29.3) |

### Feature Gaps
| # | Area | Description | Priority | Recommendation |
|---|------|-------------|----------|----------------|
| E4 | Switch Block Engine Logic | Switch-toggled blocks defined; engine.js.tpl needs the toggle-to-solid-state rendering in exports | Medium | Add switch block collision switching logic to `engine.js.tpl` |
| E5 | Attract Mode Recording | RecordingManager class created; no UI for capture/playback management | Low | Add Record/Stop/Play buttons to the Preview toolbar |
| E6 | Particle Editor UI | Particle properties panel exists for entities; no visual preview in the editor | Low | Add an inline `canvas` preview showing particle emission |
| E7 | Drag-and-Drop Layers | Layers panel could support drag-to-reorder (currently uses move up/down buttons) | Low | Implement HTML5 drag-and-drop on layer items |

### Internationalization & Accessibility
| # | Area | Description | Priority | Recommendation |
|---|------|-------------|----------|----------------|
| E8 | i18n | All UI text is hardcoded in English | Low | Extract UI strings into a locale JSON file |
| E9 | A11Y | Missing ARIA labels on most interactive controls | Medium | Add `aria-label` attributes to icon-only buttons |
| E10 | Keyboard Navigation | Modal traps and dropdowns do not trap focus | Medium | Implement focus trapping in modal/palette overlays |

### Code Quality
| # | Area | Description | Priority | Recommendation |
|---|------|-------------|----------|----------------|
| E11 | Test Coverage | A standalone Node suite now covers Phase 30 HTML runtime behavior, but physics, storage, history, editor-worker, export-variant, and Lua behavior lack broad automated coverage | High | Expand the build-step-free Node/browser harness across core modules and exports (PR29.3, PR29.9, PR30.6) |
| E12 | Error Boundaries | No React-style error boundaries around Preact components | Medium | Wrap each major panel (ProjectPanel, SoundPanel, etc.) in an error boundary |
| E13 | Console Noise | SpriteManager logs every acquire/release to console | Low | Guard verbose logging behind `__DEV__` flag |
| E14 | TypeScript | Entire codebase is plain JS | Low | JSDoc types present; consider gradual TS migration with `// @ts-check` |

### Performance
| # | Area | Description | Priority | Recommendation |
|---|------|-------------|----------|----------------|
| E15 | Export Atlas Packing | `previewGame()` re-implements atlas packing; could share `packAtlasMainThread` | Low | Refactor to eliminate the duplicate atlas-packing code path |
| E16 | MIDI Restoration | `restoreSnapshot` imports `@tonejs/midi` dynamically on every undo/redo | Medium | Cache the Midi class or restore from serialized data without re-parsing |
| E17 | Autosave Debounce | Autosave fires on every `map-changed` event, throttled only by the queue | Low | Add a 2-second debounce before enqueueing autosave |

---

## 4. Task Completion Summary

The task ledger currently contains 277 completed entries, 44 partial entries,
and 13 explicitly open entries. This audit added PR30.7 and mapped other findings
to existing PR29 tasks; partial work is not silently marked complete. Remaining
scope and input dependencies are recorded in `Tasks.md`. PR30.6 remains partial
pending executable Lua and editor-worker behavior checks.

Highlights verified or implemented in the current cycle include:

- Shared level/Overworld document normalization, typed rectangular layers,
  serialization, import/restore, and validation.
- Overworld panel scrolling, mobile collapse behavior, pointer/touch editing,
  full-size MapPack tiles, semantic tile names/IDs, and local SVG tool icons.
- Map Editor Assets tabs for Tiles and Entities, Steppable Blocks category
  filtering, MapPack de-duplication from the regular palette, and View-menu
  Project navigation.
- A Diagnostics view combining document validation, export preflight,
  Overworld validation, and regression summaries.
- MapPack metadata for all 188 `mapTile_###.png` assets and regression checks
  for IDs, categories, names, uniqueness, and 64×64 source rectangles.
- Service-worker cache updates for newly added editor assets and all default
  YAML/image inputs, with a cache-version bump.

---

## 5. Final Recommendations

## 6. Phase 25: New Entity & Feature Audit

### Strengths
- All 19 entity types have editor definitions, property editors, and runtime engine support.
- Entity behaviors are implemented in `engine.js.tpl` with proper collision detection, physics, and sound effects.
- The sprite palette system supports 9 palette presets plus custom colors, with 4 dither modes.
- The overworld map system supports nodes, connections, level warps, and lock/unlock progression.
- Existing entity infrastructure (initEntities, updateEnemies, resolveCollisions, renderer) was extended cleanly.

### Known Limitations
- **Sprite palette is editor-only**: The palette transformation is applied to editor previews but not yet included in export builds. Export would need to bake the palette into the atlas.
- **Overworld map is editor-only**: The overworld data is stored in state but not yet wired into the exported game engine's level-select flow.
- **Hill Bully rendering**: The hill body sprite rendering uses `'hill'` as a tile ID — this requires the hill sprite to be available in the loaded spritesheets.
- **Bomb rendering**: Bombs are rendered as simple canvas shapes in the engine; a dedicated bomb sprite would improve visuals.
- **Ladder extension**: The yellow_block_ladder's extending animation is simplified (snaps to extended state) rather than a smooth animation.

### Enhancement Opportunities
| # | Area | Description | Priority |
|---|------|-------------|----------|
| N20 | Export Palette | Bake palette transformations into export atlas generation | Medium |
| N21 | Export Overworld | Wire overworld map into exported game engine as level-select screen | Medium |
| N22 | Bomb Sprite | Replace canvas-drawn bombs with dedicated bomb sprites | Low |
| N23 | Ladder Animation | Add smooth ladder extension animation frames | Low |
| N24 | Hill Bully Polish | Add proper edge detection and terrain-constrained movement | Low |

The highest-impact improvements for the next development cycle would be:

1. **Test Infrastructure (E11)**: Add unit tests for the physics core, pathfinding, state commit/undo, and storage layer. This is the single biggest quality gap.
2. **Export Palette & Overworld (N20/N21)**: Wire the new palette and overworld systems into the export pipeline for parity with the editor.
3. **Accessibility (E9/E10)**: Add ARIA labels and focus trapping — essential for keyboard-only users.

---

## 7. Current Professional Audit — 2026-08-13

### Review scope and evidence

The review covered the application entrypoint, editor shell, state/history
pipeline, Overworld canvas and palette, asset/YAML loading, service worker,
export preflight and runtime templates, collaboration/autosave, and the
recently changed files. Verification included:

- JavaScript syntax checks across all 41 project modules.
- Local HTML reference checks for the entrypoint.
- A browser preview at 1440×900 and 390×844. Both loaded with no page errors;
  the only console message was the expected SAB/postMessage transport notice.
- A direct export-preflight check confirming serialized string tile IDs are no
  longer incorrectly passed through the integer tile decoder.
- MapPack coverage verification: the YAML and task metadata reference all 188
  `mapTile_###.png` IDs.
- A static local-import scan. The only apparent missing imports are generated
  runtime module names inside exporter template strings, not browser imports.

At that time the workspace had no local test runner dependency or package
manifest; most dependencies resolve from the browser import map/CDN. A focused
standalone Node suite has since been added at `tests/stomper-runtime.mjs`, but
the broader browser/import-map harness remains open in `Tasks.md`.

### Findings

| ID | Area | Finding | Severity | Current state |
|---|---|---|---|---|
| PR-001 | State/history | Several editor controls still mutate `state` or nested map objects directly (map name, tile size, grid/collision toggles, some palette/layer/property operations). The immutable proxy warns in development, but these changes can bypass undo grouping and produce inconsistent dirty-state behavior. | High | Open; add commit-backed control mutations and an audit rule. |
| PR-002 | Rendering | Overworld painting/rendering repeatedly resolves tile IDs with linear `sprite.tiles.find()` calls and recalculates usage counts across every layer on each render. Large overworld documents will scale poorly. | High | Open; add an ID-indexed tile registry and memoized/dirty usage counts. |
| PR-003 | Testing | Regression contracts exist, but there is no CI/test command that runs physics, state, storage, export, and responsive UI checks automatically. CDN-only imports prevent a normal Node test run. | High | Open; add a browser harness and a documented headless command. |
| PR-004 | UI architecture | Map and Overworld panel layouts still use separate inline markup and style rules. Phase 28 improved parity, but a reusable panel shell has not yet been extracted, so future fixes can drift. | Medium | Partial; tracked by MAP28.2. |
| PR-005 | Diagnostics UX | Diagnostics can focus Overworld nodes, but layer and general tile diagnostics do not yet have complete focus handlers. Some issue rows therefore provide a report without navigating to the source object. | Medium | Open; add document-aware focus adapters. |
| PR-006 | Accessibility/i18n | New Phase 28 labels and a substantial number of specialized-panel strings remain hardcoded English. Prompt/confirm/alert workflows also remain difficult to operate consistently with keyboard and assistive technology. | Medium | Partial; tracked by E8, E9/E10, E14, and A27.12. |
| PR-007 | Export scripting | Exported custom entity/narrative scripts intentionally use `new Function`, and narrative expressions are dynamically evaluated. This is appropriate for user-authored game logic but requires an explicit trust boundary, CSP guidance, and a safer expression parser for untrusted imports. | High | Partial; import warnings and trusted-project documentation are in place, while parser/sandbox hardening remains. |
| PR-008 | Export fixtures | Runtime fixture contracts check source tokens, not frame-by-frame behavior. HTML/Lua parity can still regress in timing, collision boundaries, and progression state without being caught. | High | Partial; tracked by F27.10/F27.11. |
| PR-009 | Asset metadata | MapPack metadata is now loaded from YAML and exposed in the palette, but duplicate labels/categories and malformed metadata are only detected when the regression suite is run, not during asset loading. | Medium | Open; add loader-time diagnostics and a fatal/repair policy. |
| PR-010 | Offline delivery | The service worker previously omitted the new Diagnostics panel, SVG icon sheet, MapPack files, and several default asset YAMLs; this cycle added them, bumped the cache, and excluded non-GET requests from Cache Storage. | Medium | Fixed in this cycle; add a manifest-vs-files regression check. |
| PR-011 | Collaboration | Collaboration still exchanges whole project snapshots and has no operation-level merge, cursor presence, or conflict highlighting. Accept Remote / Keep Local is a useful safety fallback but not concurrent editing parity. | Medium | Partial; tracked by A27.10/OW27.18. |
| PR-012 | Product scope | Unified asset browsing, revision timelines, export profiles, performance telemetry, and virtualization need explicit retention, capability, visibility, threshold, and compatibility contracts. | Medium | Product decisions recorded in `Tasks.md` PR29.0; implementation and fixtures remain follow-up work. |

### Strengths confirmed by the audit

- The shared normalizer and serialization pipeline substantially reduce the
  risk of ragged typed layers and make level/Overworld persistence compatible.
- Export preflight now correctly handles both serialized string IDs and live
  integer tile indices.
- Overworld panel input uses pointer capture and `touch-action: none`, while
  panel scrolling uses contained touch/pointer behavior.
- MapPack IDs remain stable while semantic names/categories are additive,
  preserving existing saved maps and brushes.
- The exported debug-variable panel now uses DOM `textContent` instead of
  interpolated `innerHTML`, preventing project-authored variable names and
  values from becoming markup.
- The service worker has explicit cache coverage for the new editor assets and
  no longer attempts to cache non-GET requests.

### Review conclusion

The project is functionally rich and has a strong remediation history, but its
next risk is consistency rather than missing surface area: direct mutations,
duplicated panel composition, browser-only testing, and runtime script trust
boundaries can undermine otherwise solid infrastructure. The highest-value
next cycle is to centralize mutations and rendering indexes, establish a
repeatable browser test harness, and close export/security/accessibility
contracts before adding another large product subsystem.

---

## 8. Current Professional Audit — 2026-10-07

### Scope and Evidence

This pass reviewed the Phase 30 HTML/Lua runtimes, FX and entity-animation
asset registration, atlas collection, editor history for animation changes,
service-worker asset coverage, the existing PR29 review tasks, and the current
Stomper regression harness. Verification performed:

- node tests/stomper-runtime.mjs passes. It exercises the actual HTML engine
  and renderer templates for Stomper behavior and representative legacy coin /
  mushroom behavior.
- Node syntax checks pass for all 51 JavaScript, JSX/TypeScript, and runtime
template files.
- Generated Lua map and entity templates parse with luaparser. The test
generator currently substitutes empty tables for serialized data and does not
run the generated code in LÖVE.
- websim_check_page('/') loads the editor without application errors. It
reports the existing host-origin postMessage warning (websim.com versus the
sandbox origin).
- A loader-asset reference check found all 37 PNG/YAML pairs on disk. A separate
service-worker check found all ten Stomper PNG/YAML paths absent from the
precache list. No love, lua, or luajit executable is available.

### Findings

| ID | Area | Finding | Severity | Remediation |
|---|---|---|---|---|
| PR-013 | Lua collision parity | Lua Map.getTileFlags() only checks tile layers (export/exporter.js:2001-2015). Stomper blocks are entity-backed; the HTML runtime separately checks entity block subtypes in engine.js.tpl:1134-1160. The LÖVE player can therefore pass through Stomper crates, bricks, spike blocks, and shooters instead of colliding with their solid backing. | High | PR30.7 / PR30.6: include live solid Stomper obstacle cells in Lua collision queries and behavior-test them. |
| PR-014 | Stomper player parity | HTML implements stomp, charged blast, wall jump, and double-tap dash in engine.js.tpl:1815-1958. Lua only has generic movement plus a basic down-stomp in exporter.js:2370-2405; directional attacks and the other Stomper modes are absent. | High | PR30.7: port the configured Stomper movement modes and attack interactions to Lua. |
| PR-015 | Lua coin accounting | Lua collection adds to Entities.coinDelta at exporter.js:2493-2498, but the normal gameplay branch of love.update() consumes only score at exporter.js:1804-1809. Coins collected during play never reach the LÖVE HUD; only the attract/demo branch consumes the delta. | High | PR30.7 / PR30.6: consume coin deltas in every gameplay update path and test the exported HUD count. |
| PR-016 | Projectile collision | Lua removes a Stomper projectile on player overlap only when the player is not invincible (exporter.js:2417-2421). HTML consumes the projectile on overlap even when invincibility suppresses damage (engine.js.tpl:3621-3627). An invincible LÖVE player can be hit repeatedly by the same projectile. | Medium | PR30.7: separate projectile consumption from damage eligibility and test invincible overlap. |
| PR-017 | Animation timing | Lua resolveTile() defaults to 10 fps (exporter.js:2253-2263), while HTML uses 150 ms for most entity states and 100 ms for run (engine.js.tpl:1442-1445). Lua increments animation clocks only for enemies/items; the Stomper door state is updated at exporter.js:2533-2535 without advancing its clock, so its active frames do not animate. | Medium | PR30.7 / PR30.6: align frame durations and advance animated goalposts, then compare frame sequences. |
| PR-018 | Lua HUD settings | The HTML HUD respects hudConfig.showGems, gemEmptySprite, and gemTakenSprite (renderer.js.tpl:724-733); the Lua HUD always shows gems and hardcodes both IDs (exporter.js:1855-1862). | Medium | PR30.7: pass project HUD settings into Lua export and test hidden/custom-sprite cases. |
| PR-019 | Offline delivery | utils/assets.js:265-269 loads five Stomper sheet pairs, but sw.js:29-95 does not precache any of them. A cold offline launch cannot rely on the Stomper palette assets being available. | Medium | PR29.6: include the Stomper assets and enforce manifest-versus-files coverage. |
| PR-020 | Animation edit history | The entity animation editor writes state.entityAnimations directly (properties-panel.js:1146-1196, 1231). entityAnimations is absent from WATCHED_KEYS and the history snapshot (state.js:247, 1402-1412), although explicit project serialization includes it (state.js:1696). Editing animation frames/states therefore bypasses Undo/Redo history. | High | PR29.1: route animation-editor mutations through commit-backed commands and include them in history snapshots. |
| PR-021 | Regression coverage | The Node suite checks only the Stomper objects/terrain and default powerups manifests (tests/stomper-runtime.mjs:261-265), not the Stomper player, enemy, or world sheets. It also uses a local YAML parser and source-token fixtures; Lua generation uses an empty serializer (tests/stomper-runtime.mjs:317-334) and does not execute behavior. | High | PR29.3 / PR29.9 / PR30.6: exercise the production asset loader and atlas collector, cover all Stomper sheets, and run editor/HTML/Lua state-frame fixtures. |

### Work Completed During This Audit

- collectUsedTileBitmaps() now adds state.fxAnimations frame IDs directly, so
  exporting no longer relies on FX frames also being present in the entity
  animation registry (export/exporter.js).
- Lua fixture failures now produce RUNTIME_WARNINGS.md in the generated archive
  rather than being visible only in the developer console.
- Added explicit Node coverage for door requirements, legacy behavior, optional
  entity FX events, loop wrap, and asset bounds.

### Review Conclusion

The browser runtime has meaningful new regression coverage, and the asset/export
plumbing is stronger, but Phase 30 is not cross-runtime complete. The main
remaining risk is behavioral divergence in the Lua/LÖVE runtime, especially
entity collision, Stomper movement, HUD accounting, projectile lifecycle, and
animation clocks. The ledger correctly leaves PR30.6 partial. The new review
findings are mapped to PR30.7 and the existing PR29.1, PR29.3, PR29.6, and
PR29.9 tasks rather than being treated as completed work.


---

## 9. Current State Review — 2026-11-04

### Scope, verification, and confidence

This checkpoint reconciles the current workspace with the previously missing
progress record: Stomper gameplay, new entity/assets, responsiveness/yielding,
level recording, Overworld authoring/runtime, Project/View/HUD workflows,
sheet-driven interactions, and timing. It does not introduce runtime changes
or certify the entire development suite.

Evidence gathered for this documentation update:

- Reviewed current entrypoint/service worker, task/review history, entity and
  project/recording/interaction panels, Overworld implementation/regression
  helper, processing pause/yield hooks, HTML templates, Lua-generation paths,
  and runtime fixture contracts.
- **Reran `node tests/stomper-runtime.mjs`: pass.** The suite uses the actual
  HTML templates for focused behavior tests; it includes idle tests at
  30/60/120 Hz, collision-backed resting state, full spike/update/draw-pass
  integration, asset/entity assertions, and representative legacy cases.
- The full-loop test stubs the DOM, audio, and canvas context. It validates
  simulation and drawing calls, not browser pixels or real input/audio.
  Some assertions remain source-token/metadata checks. Lua source/template
  checks are not executable LÖVE gameplay tests. No love/lua/luajit executable
  was found in this workspace during this pass.
- Manual service-worker list check (historical, 2026-11-04 early pass): 175
  explicit local paths existed and the ten Stomper PNG/YAML paths were absent.
  **Superseded:** the later precache work (see Tasks.md PR31.14 and PR29.6) adds
  those paths, and `tests/sw-coverage.mjs` now passes against them. File existence
  still does not prove cold-offline behavior.
- User evidence: tests/fixtures/recordings/Recorded.json and
  tests/fixtures/recordings/Recorded_no2.psproj.json. The latter includes Recording 2 with
  28.461 seconds / 852 frames. The user confirms the current idle animation
  looks correct. These snapshots document game state, not rendered video.
- No new interactive browser, device matrix, accessibility audit, performance
  benchmark, or LÖVE playtest was performed for this documentation-only pass.

### Current capability map

| Area | Current implementation and best existing solution | Evidence / status |
|---|---|---|
| Stomper integration | Specialized player modes/attacks; configured movement; solid obstacle backing plus directional hazard overlays; shooter mouth/projectile timing; dropped collectible physics; crate-aware gem totals; trace and named FX overlays. Rules remain additive to legacy entity behavior. | HTML implemented; focused Node coverage. PR30.1–PR30.5 complete within their stated scope; PR30.6 partial, PR30.7 open. |
| Entities and art | Source-grouped Kenney 16x16 and Pixel Platformer families, oriented/directional variants, composite doors/decorations, source-specific contents/spent tiles/particles/flags/springs/ladders/bombs/HUD. Rocky Roads addenda and Stomper sheets integrate through stable IDs. | Entity/asset source inspection plus focused fixtures; not an exhaustive visual certification of every asset. |
| Responsive processing | Loading feedback before preview work; concurrent bitmap batches with yields; stage progress; atlas reuse; bitmap/Blob cleanup; map-worker suspension during modals; palette debounce/yield. | Implemented in exporter/shell/canvas-worker/palette paths. Large-project latency and peak-memory budgets are not measured yet. |
| Recording | Input changes plus sampled player/camera frames; recorded duration/level context; preview controls, project persistence, recording import/rename/delete, start-screen demos, and per-level cutscene assignment. | Implemented; supplied recordings demonstrate idle-only capture and diagnostic state. Not whole-world deterministic replay or screen video. |
| Overworld | Layered normalized document, typed tile IDs, tool/palette/node/link controls, locks/cleared state, mobile-aware authoring; HTML runtime navigation/rendering/progression and level entry/return. | Present in code; browser-dependent regression helper exists. Full worker, collaboration, panel, and cross-format parity remain partial. |
| Project/menu/HUD | Project and Recordings in View navigation; project/map/level import/export and local library; start/cutscene settings; health/lives separation; optional counters and layouts; source-specific HUD previews; zoom/rescaling controls. | Implemented in shell/project/properties/HTML renderer. Lua settings remain less complete. |
| Sheet-driven rules | Enemy/obstacle/block attack matrices, damage, items/drops, belt/spring eligibility; CSV editing/import/export and sparse project overrides. YAML character/enemy configuration and named FX defaults/instance bindings. | Implemented in editor/HTML; duplicate defaults and missing comprehensive CSV/Lua parity checks are open. |
| Timing | Fixed 60 Hz HTML simulation separated from drawing, level-relative physics scale, stateful double-tap movement, post-collision pose selection, independent hazard/FX clocks. | Focused executable Node tests; bounded catch-up can intentionally lose elapsed simulation time under sustained stalls. |
| Delivery | Unique no-store template requests, versioned critical modules, updateViaCache:none registration, network-first templates with canonical offline keys, source-contract gates; SW cache v33 after the asset relocation checkpoint below. | Preventive hardening present. Not a demonstrated root cause of the idle report and not a substitute for offline manifest tests. |

### Latest timing outcome: resolved, not a browser-specific defect

The investigation initially considered stale runtime delivery and Safari
behavior. Those were hypotheses, not proven causes. Both original and newer
recordings showed that spike activation did not accelerate the idle controller.
The owner then requested a longer, easier-to-perceive hold and confirmed the
result looks correct.

**Final contract:** all five Kenney 16x16 player colors hold idle frame 2 for
five full seconds; a 120 ms animation burst begins with one facing change;
then frame 2 is held for another full five seconds. Consecutive burst starts
are therefore 5.12 seconds apart, not exactly five seconds. Leaving idle
resets the controller and re-entering idle begins a fresh hold. Editor
spawn markers remain static. The renderer must not re-loop a resolved idle
pose, and missing movement frames must not trigger generic idle cycling.

Recording 2 shows burst/turn starts at approximately **5.085, 10.217, 15.315,
20.447, and 25.546 seconds**, with frame-2 holds between them while spikes
extend/retract. Sampled timestamps can differ slightly from exact simulation
boundaries. Old Recording 1 retains the earlier one-second cadence; it is
historical evidence, not evidence that the current controller regressed.
Diagnostic fields (runtimeVersion, kenneyIdleTime, kenneyIdleFrame,
activeSpikeBlocks) distinguish controller state from perceived animation.
They are retained as diagnostic data and are not applied back into live clocks.

**Lesson:** investigate simulation state, pose resolution, renderer output,
and wall-clock/perceived timing separately. Do not declare a cache or browser
fix confirmed solely because a source test passes. Mark this report resolved
by the new timing contract and user confirmation, without inventing a
Safari-only or spike-induced root cause.

### Reconciliation with earlier findings

- Section 6's “Overworld is editor-only” is superseded for HTML: runtime
  navigation, rendering, progression and transitions are present. This does
  not certify Lua parity or close the whole OW27/OW28 program.
- Test infrastructure is no longer absent: a useful dependency-free Node
  suite exists. PR29.3 remains open for real import-map/browser/worker tests;
  PR29.9 is now correctly partial rather than universally complete or absent.
- Prior broad statements that exports use identical physics/behavior must be
  read as historical goals. HTML and Lua still differ materially.
- **PR-013–PR-018 remain relevant:** current Lua source still has tile-layer
  collision queries, basic movement/stomp rather than full HTML Stomper modes,
  no coin-delta consumption in the ordinary playing branch, invincibility-
  gated projectile removal, a generic 10 fps entity resolver, and hardcoded
  gem HUD art/visibility. Keep PR30.7 open and prove each repair behaviorally.
- **PR-019 is resolved in code:** the five Stomper PNG/YAML pairs are in the
  explicit `sw.js` precache list and `tests/sw-coverage.mjs` checks them. A browser
  cold-offline run is still open (Tasks.md PR32.10).
- **PR-020 remains open:** EntityStateMachineEditor still edits
  state.entityAnimations directly; that registry is not among WATCHED_KEYS.
  Serialization alone is not undo/history integrity.
- **PR-021 is partially addressed:** coverage has expanded substantially,
  but production-loader, generated-atlas, real editor-worker, browser-pixel,
  and executable Lua coverage are still distinct outstanding work.
- KI-1–KI-5/KI-7–KI-8 have prior recorded fixes; KI-6 has implemented chain
  handling but the prior requested interactive playtest remains outstanding.
  Its umbrella issue is partial, not wholly open or wholly closed.

### Best areas for improvement

| Priority / ledger | Current risk | Best next solution and acceptance evidence |
|---|---|---|
| High — PR29.1 / PR-020 | User-visible animation/frame edits can bypass history and dirty-state consistency. | Add commit-backed animation commands and grouped transactions; cover add/remove/reorder/state deletion and undo/redo/save-load round-trips. Audit other direct document writes separately from view-only state. |
| High — PR29.3 / PR29.9 / PR30.6 | Source tokens and mocked draws can pass while production import, atlas, worker or actual pixels fail. | Dependency-light browser harness using the real import map, loader, serialized fixtures and export pipeline. Assert frame/state outcomes; include embedded and standalone games, mobile pointer/keyboard flows, seeded scenarios and visible-draw checks. Retain token checks as inexpensive guards only. |
| High — PR30.7 | Supported export profiles currently imply more consistency than Lua gameplay delivers. | Maintain an explicit per-profile capability matrix; behavior-execute generated LÖVE fixtures for entity collisions, Stomper attacks/movement, coin/HUD state, projectile consumption and animation timing. Keep unsupported behavior visible in export warnings until verified. |
| High — PR31.10 / PR29.2 | Batches still contain expensive work; serialization/packing/encoding and Overworld scans can monopolize the main thread. | Measure stage duration and peak resource usage on realistic documents. Time-budget yielding, cancellation/generation tokens and finally-based cleanup; worker offload only for measured bottlenecks. ID-indexed tile lookup and dirty/incremental usage counts avoid full redraw scans. |
| High — PR31.11 | Replays can look authoritative while only player/camera corrections are recorded; behavior updates can change old demos. | Version the recording/behavior schema, document what is and is not captured, define bounded capture/retention policies, and test pause/reset/transition/cutscene/end-of-stream divergence. If full replay is later required, seed randomness and snapshot required world state explicitly. |
| High — PR31.12 | Editor/HTML rule defaults and timing units can drift; Lua cannot be presumed to honor every editable sheet cell. | Shared declarative rule/default schema driving sheets, validation, documentation and runtime generation. Test sparse overrides, CSV round-trips, invalid headers/values and explicit seconds/ms/fps units. Do not extend a generic visual fallback into simulation behavior. |
| Medium — PR29.6 / PR29.10 | Manual offline lists and malformed/duplicate sheet metadata are discovered too late. | Validate/derive asset manifests and loader-time ID/frame/source-rectangle contracts. Cover optional versus required assets, missing local paths, cold/warm offline startup and template cache behavior; include every Stomper pair. |
| High — PR29.8 | Trusted project scripts and expressions still require a clear import/export trust boundary. | Preserve explicit trusted-code warnings; allowlisted expression parser for non-script expressions, with negative tests for property/function/prototype access. Do not claim sandbox safety for exported user-authored scripts. |
| Medium — PR29.4 / PR29.5 / PR29.7 | Separate panel layouts, hardcoded labels and prompt/confirm flows create workflow/accessibility drift. | Shared panel and document-aware focus adapters; localized strings, accessible authoring dialogs, focus restoration, keyboard/touch tests and safe-area checks. Migrate without changing existing document behavior. |
| Medium — PR29.11 / PR29.12 | Snapshot collaboration and unimplemented product contracts remain beyond current quality coverage. | Retain approved PR29.0 decisions, manual conflict review and scoped operation-level merging. Defer new product surface until correctness and verification gates are stable. |
| Medium — PR31.13 | Progress documentation lag has hidden what is done versus only planned. | Update Tasks.md and this review at each checkpoint with code references, evidence type, acceptance gaps and superseded claims. Preserve history; maintain one current summary and one prioritized task ledger. |

### Recommended next cycle and definition of done

1. Restore animation/history integrity and add production-path browser tests.
2. Close executable Lua parity gaps; record supported/unsupported behavior
   honestly while keeping existing HTML and legacy fixtures green.
3. Profile and budget processing, fix Overworld indexing/usage scans, and
   enforce offline/asset contracts.
4. Centralize rule/timing/recording schemas before expanding their scope.
5. Consolidate UI/accessibility/diagnostics and then revisit deferred product
   and collaboration work.

A feature is implemented when its code and persistence contract exist;
verified when the relevant executable behavior/round-trip tests pass; and
cross-runtime complete only when equivalent cases pass on each supported
runtime. Browser/device confirmation must name the tested environment. A
recorded state trace is not a screenshot/video, and a Node canvas stub is
not a visual or Safari test. Every new completion entry should explicitly
state which of these evidence levels it reaches.

**Review conclusion:** the suite has progressed materially since the last
captured audit. Its strongest current solutions are additive source-specific
entity contracts, real HTML-template behavior tests, explicit processing
progress/cleanup, recording-assisted diagnosis, and the fixed-step simulation.
The best next investment is consolidation and measurable correctness—not
another large feature family. The progress gap is now captured in Phase 31;
full LÖVE parity, production browser coverage, history integrity and offline
asset coverage remain visible blockers.


### Asset organization follow-up

The active attachment-folder dependencies have now been removed: 168 palette
files live in assets/palettes, seven relocated license documents in
assets/licenses/ansimuz, and four referenced project/recording snapshots in
tests/fixtures/projects and tests/fixtures/recordings. Catalog, test, inspection,
documentation, and embedded fixture references were updated. Existing IDs and
exported license filenames are unchanged. Unused attachments remain untouched.

The service-worker cache is now v33, with 351 existing explicit precache paths,
including the relocated runtime dependencies and palette registry. This
supersedes the earlier 175-path count; the ten Stomper PNG/YAML omissions are
still outstanding. Legacy attachment URL recognition remains a migration
input, not an active fetch dependency. The new tests/asset-paths.mjs suite and
existing Stomper suite pass; no browser/offline execution claim is implied.
See Tasks.md PR31.14 for the completed ledger entry. (Correction: the
ten Stomper omissions noted above are resolved; see section 10.)

---

## 10. Professional Project Review — 2026-11-04 (review cycle 2)

### Scope and evidence

- Reviewed the current editor, worker, state, layer, asset, export, and test
  code, plus Tasks.md phases 27 through 31 and section 9 of this document.
- Ran all 13 Node suites in `tests/` (asset-paths, csv, diagnostic-focus,
  history-coalescing, module-loader, narrative-expression, overworld-history,
  perf-budget, sheet-metadata, state-direct-writes, stomper-runtime, sw-coverage,
  tile-index). **All pass.**
- Changes in this cycle, with their evidence level:
  - Worker `findTileById` ReferenceError fixed (user confirmed in the live preview).
  - MapPack metadata checks for 64x64 frames, duplicate names, and categories
    (automated tests only; no browser check).
  - Move-to-Foreground routed through `LAYER_MOVE_CONTENT` (automated guard test;
    no browser undo check).
  - Dynamic-import recovery helper `utils/module-loader.js` (automated test).
- Not performed: browser playtests, accessibility audit, performance measurement,
  LÖVE execution, or any cross-browser check.

### Findings

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| F-1 | High | A worker-side ReferenceError blanked the whole canvas, yet all Node suites passed. Worker code is not executed by any suite. | `findTileById` missing from `editor/rendering-worker.js`; suites do not load the worker. |
| F-2 | Medium | The tile-ID lookup exists twice (`utils/tile-index.js` for modules and a copy in the classic worker). Nothing keeps them in sync. | `rendering-worker.js` after `let sprites = new Map();`. |
| F-3 | High | Document-write detection misses aliases (`const m = state.map; m.x = ...`) and has no runtime check, so an undoable-history gap can reappear silently. | PR29.1 notes; `tests/state-direct-writes.mjs` is regex-only. |
| F-4 | Medium | Move-to-Foreground was a direct write, not undoable. Fixed now, but the audit that found it was manual. | `editor/layers.js` `handleMoveToForeground` before this cycle. |
| F-5 | Medium | The editor still uses blocking `alert`, `confirm`, and `prompt` in 34 call sites (corrected in review cycle 3; the figure of about 20 was wrong), including recording rename and delete and project load and delete. These are inaccessible to screen readers, cannot be styled, and break focus restoration. | `grep` over `editor/**/*.js` (47 matching lines). |
| F-6 | Medium | Dynamic imports of relative modules (`storage.js`, `assets.js`) still have no retry or named error. | `project-panel.js`, `shell.js`, `autosave.js`. |
| F-7 | Medium | MapPack problems are only logged to the console. Creators who never open devtools see no explanation for a missing or miscategorized palette tile. | `utils/assets.js` `loadSheet`. |
| F-8 | Medium | The service-worker precache list is hand-maintained. The current check finds drift for listed files, but a fresh module must still be added by hand. No browser offline run exists. | `sw.js` `LOCAL_ASSETS`; `tests/sw-coverage.mjs` is static. |
| F-9 | Low | Status drift: section 9 and Tasks.md PR29.6 disagreed about the Stomper precache. Both were stale. | Corrected in this section and in Tasks.md. |
| F-10 | Low | A scratch script `tmp_check.py` is in the project root. It reads a fixture and prints debug output; it is not project content. | Workspace root listing. |
| F-11 | High | The Tasks.md backlog is large and mostly partial: 6 top-level `[ ]` and 53 `[~]` items. Many partial items have no owner, scope, or blocking reason. | Counts of `^- \[ \]` and `^- \[~\]` in Tasks.md. |
| F-12 | High | No browser harness drives the real import map, worker, and loader in a headless browser. Pixel and interaction claims rest on source checks and mocked canvas. | Section 9 and PR29.3. |

### Enhancement opportunities

- E-A: A Node smoke test that loads `rendering-worker.js` with a stubbed
  `self`/`OffscreenCanvas` and renders one sample map (catches F-1 class bugs).
- E-B: Generate or test-compare the worker's tile lookup against `utils/tile-index.js`
  (F-2).
- E-C: One in-app dialog helper (`askConfirm`, `askText`) with focus trap and
  restoration, replacing `alert`/`confirm`/`prompt` (F-5).
- E-D: A dev-only proxy assertion for document writes and a shared list of
  document roots, so alias writes are detected at runtime (F-3).
- E-E: Route MapPack and sheet issues into the diagnostics panel with the YAML
  entry as the focus target (F-7).
- E-F: One source for the precache list, checked by the test and by diagnostics
  (F-8).
- E-G: A small headless-browser check (Playwright through `bash`, or the existing
  browser tools) for load, palette, tile placement, undo, and offline start (F-12).

### Review conclusion

The project is in a better stabilization state than section 9 claimed. The main
risk now is not a missing feature but unverified runtime paths: worker code,
live undo of every control, and browser-only behavior. The highest-value next
work is the worker smoke test, the history audit with a runtime assertion, and
triage of the partial backlog (see Tasks.md Phase 32).

---

## 11. Professional Project Review — 2026-11-04 (review cycle 3)

This cycle follows the Tasks.md coding pass. It re-checks section 10, grounds
the review in the current tree, and turns findings into Phase 33 tasks.

### Scope and evidence

- Tree: 25,734 lines of JavaScript (largest: `export/exporter.js` 3,258,
  `editor/state.js` 2,390, `editor/properties-panel.js` 1,767,
  `editor/rendering-worker.js` 1,743). Zero `innerHTML` assignments and zero
  `eval` calls under `editor/`, `utils/`, `export/`, and `app.js`.
- Node suites: **17** files in `tests/`, all passing at the end of this cycle.
  The new ones are `tests/worker-smoke.mjs` (worker draw path in a VM),
  `tests/module-loader.mjs`, `tests/native-dialogs.mjs`, and
  `tests/overworld-contract.mjs`.
- Backlog counts: 13 top-level `[ ]`, 55 top-level `[~]`, 1 indented `[ ]`,
  296 `[x]`.
- Not performed: a real browser session for this cycle. The browser-only checks
  listed in F-14 remain open.

### Status of section 10 findings

| ID | Cycle 2 status | Cycle 3 status | Evidence |
|---|---|---|---|
| F-1 | High | Mitigated. Worker smoke test drives every message type used in the draw path and fails on a missing helper (mutation-checked). | Automated test |
| F-2 | Medium | Mitigated. Drift guard compares the worker copy to `utils/tile-index.js`. Generation is still open. | Automated test |
| F-3 | High | Partly open. Cell-level writes are guarded by regex plus allowlist. Alias writes and a runtime assertion are not built (PR32.3). | Source check |
| F-4 | Medium | Fixed. Move-to-Foreground is a `LAYER_MOVE_CONTENT` commit, and the undo snapshot bug for layer arrays was found and fixed in the same pass. | Automated test |
| F-5 | Medium | Fixed in code. Call-site count was **34**, not about 20 as stated above. All are converted to `utils/dialogs.js`. Browser focus and look are unverified (F-14). | Automated test + source check |
| F-6 | Medium | Fixed. Every lazy import goes through `utils/module-loader.js` and a guard test rejects raw `import(`. | Automated test |
| F-7 | Medium | Partly open. MapPack problems are now structured warnings and errors, but they reach only the console (PR32.12). | Automated test |
| F-8 | Medium | Partly open. The precache list is still hand-maintained. `sw-coverage` catches drift but adds no offline run (PR32.10). | Source check |
| F-9 | Low | Closed. | Source check |
| F-10 | Low | Closed. `tmp_check.py` is deleted. | Source check |
| F-11 | High | Open. Backlog counts are above, and many partial items still lack an owner, scope, or blocking reason. | Tasks.md counts |
| F-12 | High | Open. No headless browser harness drives the real import map, worker, and loader. | Section 9 |

### New findings

- **F-13 (High): Overworld authoring is mostly partial.** OW27 items cover the
  node properties panel, graph editor, state machine, prefab and stamp tools,
  and multi-layer authoring. The contract test (`tests/overworld-contract.mjs`)
  now proves the command layer. It does not prove the UI that issues those
  commands.
- **F-14 (Medium): Browser-only behaviour is unverified.** Dialog focus
  restoration and styling, undo in the live app, cold offline start, and actual
  pixels from the worker have only Node evidence. Two user confirmations exist
  (tiles and sprites draw after the `findTileById` fix; Kenney idle timing).
- **F-15 (Medium): Test coverage is shaped like the bugs we had.** The worker
  smoke test proves the draw path runs and calls `drawImage`. It does not check
  pixel output, so a wrong-coloured or misplaced tile would pass.
- **F-16 (Medium): Comments are uneven.** The core files changed in this cycle
  (`editor/state.js` commit pipeline, `editor/rendering-worker.js` protocol,
  `utils/module-loader.js`, `utils/dialogs.js`, and the new tests) are now
  documented. Most of the remaining ~24k lines have only file headers.
- **F-17 (Medium): Concentration risk in the largest files.** `export/exporter.js`
  (3,258 lines) is the largest single file and is untested by any suite except
  the export-validation fixtures. It is hard to change safely.
- **F-18 (Low): Dialog await placement is verified by syntax and call-site
  review, not by behaviour.** `node --check` rejects `await` outside an async
  function, and each of the 34 sites' enclosing function was checked. Cancel paths that skip work
  still need a browser check.
- **F-19 (Low): Lost-work risk on rename and delete.** Dialog-based confirms now
  block on user input inside async handlers. A repeated click while a dialog is
  open could start a second action. No guard exists.
- **F-20 (Low): Service-worker version is a manual step.** Every precache change
  needs a `CACHE_NAME` bump. `sw-coverage` checks the format, not that a bump
  happened.

### Enhancement opportunities

- **E-1:** Pixel-level worker check. Render one fixture map to a recording
  canvas and compare a few sampled pixels to expected colours (F-15).
- **E-2:** A headless browser smoke script (load, palette, place tile, undo,
  reload offline) run from `bash` with Playwright when available (F-12, F-14).
- **E-3:** A runtime proxy guard for document roots in development builds, so
  alias writes fail loudly (F-3).
- **E-4:** Split `export/exporter.js` by output format and add fixture tests per
  format (F-17).
- **E-5:** Generate the worker's `findTileById` copy from the module at build
  time, or keep the drift guard (F-2).
- **E-6:** Route MapPack and sheet issues into the diagnostics panel with the
  YAML entry as the focus target (F-7).
- **E-7:** Add a per-control "busy" guard so a destructive handler cannot be run
  twice while its dialog is open (F-19).
- **E-8:** Derive the `CACHE_NAME` bump check from a hash of `LOCAL_ASSETS` file
  contents (F-20).

### Review conclusion

Section 10's most serious problem (a worker ReferenceError hidden by passing
suites) now has a regression test and a drift guard. The biggest open risks are
the overworld feature gap (F-13), unverified browser behaviour (F-14), and the
weak worker test (F-15). Phase 33 turns these into tasks.

### Status addendum (2026-11-05, same cycle)

Coding work on Phase 32–33 continued after the cycle 3 findings above. Status by finding:

- **F-15 (worker test has no pixels):** partly closed. The smoke test now checks
  `drawImage` placement by argument and has a context-loss case. Pixel sampling is
  still open (PR33.1).
- **F-19 (repeated clicks):** closed by PR33.7 (`runExclusive`, `tests/busy-guard.mjs`).
- **F-20 (manual `CACHE_NAME` bump):** closed by PR33.8. `CACHE_NAME` was bumped to
  `platformer-studio-v50` for a content change in `editor/state.js` (command log),
  and to `v51` for comment-only edits in `utils/`. The hash check caught both.
- **F-3 (document writes):** alias detection added (PR32.3). The runtime guard
  (PR33.3) is designed but not built.
- **F-13 (overworld gap):** the overworld round-trip and reference-repair tests
  (OW27.1 and F27.7) are in place. The multi-layer panel and authoring UI are open.
- **Black-map report:** a defensive fix for lost canvas contexts is in place and
  tested in Node. The user could not reproduce it, so PR33.13 stays partial until a
  browser check or the user confirms.

Open backlog after this pass: 16 top-level `[ ]` and 61 `[~]` items. Most of the
open items are large features (PR29.4, PR33.4, PR33.9, OW27.2–OW27.5) or need a browser.


## 12. Professional Project Review — 2026-11-05 (review cycle 4)

This cycle starts from the map-resize defect found by a Node probe and widens into a
review of the current tree. It reconciles sections 10 and 11, takes fresh measurements,
and turns each finding into a Phase 34 task in Tasks.md. Sections 1–11 are unchanged.

### Scope and evidence

- Tree (fresh, 2026-11-05): about 35,100 lines across app.js, editor/, utils/, export/,
  and sw.js, including the templates. Largest files: `export/templates/engine.js.tpl` 6,560,
  `export/exporter.js` 3,258, `editor/state.js` 2,469, `editor/rendering-worker.js` 1,768,
  `editor/properties-panel.js` 1,767, `editor/canvas-editor.js` 1,537.
- Node suites: **35** `tests/*.mjs` files at the start of the cycle (**37** after the follow-up below), all passing after the `platformer-studio-v70`
  cache bump. The new suite is `tests/map-resize.mjs` (PR34.1, 9 cases).
- Browser harness: `tests/browser/harness.py` exists (PR29.3) but could not run in this
  sandbox because Playwright is not installed. It has not run this cycle (F-31).
- Backlog (Tasks.md, fresh): 20 top-level `[ ]` at the start of the cycle (**27** after the follow-up below), 63 `[~]` (**65** after the follow-up),
  305 `[x]`.
- Fresh greps: `innerHTML` 2 hits (both in `export/templates/narrative.js.tpl`, clearing
  only). `eval`/`new Function` 1 hit (`engine.js.tpl` line ~1393). `postMessage(..., '*')`
  1 hit (`export/exporter.js` line ~359). `console.log` 6 hits, 4 ungated. `localStorage`
  19 calls over 9 keys. `window.X =` 13 assignments. No `alert`, `confirm`, or `prompt`.
  No TODO, FIXME, or HACK markers in editor, utils, export, app.js, or tests.
- `index.html`: `lang="en"` and a title. The viewport meta sets `maximum-scale=1.0,
  user-scalable=no`. 0 `aria-` attributes.

### Map-resize investigation (the trigger for this cycle)

A Node probe before the fix showed three defects, and a fix was then verified by the same
probe and by `tests/map-resize.mjs`:

1. **Not undoable.** `resizeMap(8, 6)` then `undo()` reverted the background but left the
   map at 8×6, because the resize never went through `commit()`.
2. **No size cap, not atomic.** `resizeMap(1e5, 1e5)` with typed layers ran out of heap
   (about 606 MB, about 12 s). The old loop mutated layers in place, so a mid-loop failure
   could leave mixed layer sizes.
3. **Overworld resize** was not capped either. It now goes through `resizeOverworldUnchecked`,
   which validates the size and commits `OVERWORLD_SET`, so undo covers it (test case 9).

Caveat for the record: the probe replaced `fast-json-patch` with a stub. The first probe run
exposed that `MAP_RESIZE` fell into the JSON-patch fallback. A dedicated `map_size` branch
now handles it, and `tests/map-resize.mjs` uses a throwing stub so that the fallback is
never reached. The real library's patch path is still not exercised by this test.

### Status of section 10 and 11 findings

| ID | Earlier status | Status this cycle | Evidence |
|---|---|---|---|
| F-1 (worker ReferenceError) | High, mitigated | **Closed.** `tests/worker-smoke.mjs` loads the worker in a VM and runs the draw path. | Automated test in the suite |
| F-2 (duplicated tile-ID lookup) | Medium, mitigated | **Mitigated.** The worker-smoke drift guard fuzzes the two copies. Generating one copy from the other (E-5) is still open. | `tests/worker-smoke.mjs` lines 86–118 |
| F-3 (alias document writes) | High, partly open | **Mitigated.** `findAliases` and `aliasWriteRules` in `tests/state-direct-writes.mjs` cover one-level aliases, with a self-check that fails if the detector misses one. The runtime guard (PR33.3) is still open. | Source and self-check |
| F-4 (Move to Foreground) | Fixed | Fixed (unchanged). | Earlier cycle |
| F-5 to F-8 | Fixed or partly open | Unchanged. No new evidence this cycle. | Earlier cycle |
| F-9, F-10 | Closed | Closed (unchanged). | Earlier cycle |
| F-11 (backlog ownership) | High, open | **Open.** Phase 34 adds owners and acceptance criteria to new items, but the older `[~]` backlog is unchanged (63). | Tasks.md counts |
| F-12 (no headless browser harness) | High, open | **Partly closed.** The harness exists (PR29.3). It has not run in this sandbox (F-31). | `tests/browser/harness.py` |
| F-13 (overworld authoring gap) | High, open | **Open.** OW27.1 advanced on the schema side. OW27.2, OW27.5, OW27.12, OW27.13, and OW27.18 are still open. | Tasks.md |
| F-14 (browser-only behaviour) | Medium, open | **Open.** Dialog focus, live undo, and worker pixels still need a browser run. | Tasks.md PR33.2 |
| F-15 (worker test has no pixels) | Medium, partly closed | **Open.** Pixel sampling is still PR33.1. | Tasks.md PR33.1 |
| F-16 (comments uneven) | Medium, open | **Not re-measured this cycle.** | PR33.11 |
| F-17 (exporter.js untested) | Medium, open | **Open.** Carried into F-28 below. | PR34.8 |
| F-18, F-19, F-20 | Low | Closed by PR33.7 and PR33.8 (per the section 11 addendum). | Automated test |

### New findings

- **F-21 (High, fixed this cycle): Map resize was not undoable, capped, or atomic.** The
  defect is described above. Fixed by the `MAP_RESIZE` command, the `map_size` snapshot,
  a 20,480-per-side cap (raised from 256 at the user's request), copy-before-assign, and a shell Apply that reports refused sizes.
  Tracked as **PR34.1** (done). The loader clamps oversized documents, and the validator
  reports `dimension-too-large` as a warning. A max-size survey of the bundled fixtures
  and projects found no size above 40, so the cap cannot break real content.
- **F-22 (Medium): Viewport blocks text zoom.** `index.html` sets `maximum-scale=1.0,
  user-scalable=no` (WCAG 1.4.4). Canvas gestures are already handled with
  `touch-action`, so the page-level lock is not needed for editing. **PR34.2.**
- **F-23 (Medium): Accessible names and roles are thin.** `index.html` has 0 `aria-`
  attributes, `editor/shell.js` has 7, `editor/toolbar.js` has 1. The canvas has no role,
  and the status line is not a live region. **PR34.3.**
- **F-24 (Low): Ungated console output.** `editor/state.js` line ~91 and
  `editor/canvas-editor.js` lines ~46, 50, and 53 log in production. Lines 81 and 679 of
  state.js are gated by `__DEV__`. The warning at state.js ~745 is intentional. **PR34.4.**
- **F-25 (Medium, trust model): Two unwritten boundaries.** `new Function` builds scriptable
  entities in `engine.js.tpl` (line ~1393). This is by design, because the author writes
  the script and it runs in the exported game. `postMessage(..., '*')` in `exporter.js`
  (line ~359) carries only recording-control messages into a sandboxed iframe with no
  `allow-same-origin`. Both are low risk in practice, but neither is documented or tested
  as a boundary. **PR34.5.**
- **F-26 (Low): Debug globals.** Thirteen `window.X =` assignments exist.
  `window.__IMMUTABLE_OVERRIDE` is set in four files and changes immutable-proxy warning
  behaviour, so it should not be reachable in production. **PR34.6.**
- **F-27 (Low): localStorage has no shared handling.** Nineteen calls over nine keys each
  parse JSON on their own, with no quota or disabled-storage handling. **PR34.7.**
- **F-28 (Medium): `export/exporter.js` has no direct test.** At 3,258 lines it is the
  largest file that generates shipped output. Only the export-validation fixtures and
  `stomper-runtime.mjs` reach its output. This is F-17 with a current count. **PR34.8.**
- **F-29 (High): Lua overworld parity is missing.** `buildLuaMain` has no overworld
  runtime, and `utils/export-validation.js` reports `lua-overworld-parity-review`. The HTML
  export has the state machine, transitions, and progression, so a Lua export of an overworld
  project does not play the same graph. The Lua runtime cannot run in Node, which is why the
  Lua transition fixtures (OW27.20) are still open. **PR34.9.**
- **F-30 (Medium): Normalizers are still hand-written.** The schema now drives validation,
  placement modes, and legacy aliases, but `normalizeLayer` and `normalizeDocument` in
  `editor/state.js` still hold their own defaults. This is the remaining part of OW27.1.
  **PR34.10.**
- **F-31 (Medium): The browser harness has not run.** Node cannot see layout, pointer
  behaviour, or phone viewports. The harness is ready, but Playwright is not in this sandbox.
  **PR34.11.**
- **F-32 (Process, Medium): The Critical overworld backlog is not moving.** Eight items
  (F27.1, OW27.1, OW27.2, OW27.5, OW27.12, OW27.13, OW27.18, OW27.20) remain `[~]`.
  This cycle advanced OW27.1 and OW27.20 with progress notes and no closures. The rest need
  browser passes or the blocked Lua and payload work. Treat them as the next cycle's
  priority, not as done.

### Enhancement opportunities

- **E-9:** A shared `utils/storage.js` helper, so quota and privacy-mode handling lives in one
  place (F-27, PR34.7).
- **E-10:** One dev-flags module for every debug hook, gated on `__DEV__` and `?devcheck`
  (F-26, PR34.6).
- **E-11:** Canvas pinch and two-finger pan verified on a 390×844 viewport after the zoom lock
  is removed (F-22, PR34.2).
- **E-12:** A resize contract test for every document-size entry point (shell, import,
  template gallery, `.owproj` load). Each must clamp or refuse at the same cap (F-21).

### Review conclusion

The map-resize defect was real and is fixed. It came from a gap between the command layer and
the document layer, not from a broken test. The fix moves resize into the command pipeline,
and a Node suite now covers undo, redo, the cap, and atomicity. Three areas remain open, and
the Phase 34 tasks cover them: the viewport and accessibility gaps (F-22, F-23), the Lua
overworld parity (F-29), and the untested exporter (F-28). The Critical overworld items
(F-32) are the largest open risk.

### Follow-up (2026-11-05, same cycle)

Work after the review above: layer pruning, a device-size label, the service-worker precache, and scoping the GitHub import. Re-measured: 27 top-level `[ ]`, 65 `[~]`, 305 `[x]`. Node suites: 37 files, FAILS=0. `sw.js` is at `platformer-studio-v73`.

- **F-33 (Medium, code in place, output not verified): Empty layers ship.** `utils/layer-pruning.js` drops a layer from the preview and ZIP export only when no script refers to it and it has no content. Layer 0 is always kept, because the engine's `getTile` falls back to `layers[0]`. The pruning is output-only, so saves are unchanged. Evidence: `tests/layer-pruning.mjs` (9 cases). The Lua builder iterates the pruned array with `ipairs` and has no fixed layer-index dependency. Open: bytes of a real export and the browser preview. **PR34.13.**
- **F-34 (High): Large maps have no budget and no device tier.** A 1024 × 40 × 7 map is 286,720 cells, and its full-map canvas at 32 px is 41.9 million pixels, which is above the small-tier limit. `utils/device-limits.js` flags this with a non-blocking label. The thresholds are provisional and not measured on iOS or Android. `navigator.deviceMemory` is not used. Evidence: `tests/device-limits.mjs`. **PR34.12** (budget, user decision pending) and **PR34.14**.
- **F-35 (High): Rendering is not chunked.** The user asked for rendering that draws only the visible region plus a margin for parallax and enemy movement. This cycle did not measure the current renderer for full-map canvases. The estimate, which assumes 16 px tiles and is unverified, is about 42 MB of RGBA per layer at 1024 × 40, or about 294 MB for seven layers. **PR34.15.**
- **F-36 (Medium, unverified): Memory overhead on load.** The Node probe read about 2.3 MB after `normalizeDocument` for seven layers at 1024 × 40, where one typed copy is about 1.15 MB. That is consistent with a second copy, but it is not confirmed. **PR34.16.**
- **F-37 (Resolved 2026-11-06):** Raymond Curtis Dukes states: “The Pixel Frog Pixel Adventure source code at `https://github.com/Ray706/Pixel-Adventure/tree/main` is Copyright (C) 2026/11/06, Raymond Curtis Dukes and may be reused under the MIT license.” This owner-provided reuse statement applies to source code in the Ray706 repository. The separate Unity project at `https://github.com/salloom-domani/Pixel-Adventure` is not claimed as owned or licensed by this statement. Pixel Frog artwork remains CC0 1.0. **PR34.17 closed.**

- **F-37 provenance note (2026-11-06):** The uploaded `uploads/PixelAdventure-main.zip` was a stale Godot 3 Pixel Frog pack and was deleted with the owner’s approval. The imported Pixel Frog atlases remain under `assets/tiles/pixel-frog-pixel-adventure/`. The Ray706 upstream’s nested archive contains `src/game.js` and `src/render.js`; its sprites are CC0 Pixel Frog art (`https://pixelfrog-assets.itch.io/pixel-adventure-1`). The reuse statement and PR34.17 closure are recorded above. No upstream level designs are copied. The separate Unity project’s ownership and license are not claimed.
- **F-38 (Medium): Import gap, first grep-based pass.** This editor already has saws, moving and falling platforms, spikes, pop-up spikes, chains, save points, enemies, and wall jump. Missing or unverified: trampoline, fan, fruit, Arrow, Rock Head, Spike Head, Spiked Ball, fire timing, coyote time, double jump, sand/mud/ice, and four alternate player skins. The upstream has no enemy, projectile, or powerup code (its R12–R15), so none should be imported. **PR34.18–PR34.20.**
- **Process note:** `tests/sw-coverage.mjs` caught two new `utils/` modules missing from the precache. Both are now listed, so the test caught the omission before review did.


## 13. Professional Project Review — 2026-11-06 (review cycle 5)

### Completion and evidence

**The full historical task backlog is not complete.** This is a review of the
implementation checkpoint reached in this pass. Major authoring features, Lua
parity, Pixel Frog behaviors, localization, and interactive acceptance remain
open. Checked items describe the evidence explicitly listed, not universal
runtime or browser parity. The active checkpoint in Tasks.md and
[the open-task audit](docs/task-audit.md) supersede older current-state summaries.

Review coverage: document commands/history/import, preferences and IndexedDB,
autosave, rendering/cache ownership, export generators and trust boundaries,
offline behavior, diagnostics, accessibility, collaboration architecture, asset
provenance, and the test/task process. Deep source inspection focused on the
changed paths and their callers; this does not claim a line-by-line manual audit
of every module.

Fresh production inventory: **81 JavaScript/template files, 35,593 lines** across
app.js, sw.js, editor/, utils/, export/, and export/templates/. The largest files
are engine.js.tpl (6,560), state.js (2,493), rendering-worker.js (1,818),
properties-panel.js (1,767), canvas-editor.js (1,535), and exporter.js (1,419).
These counts exclude CSS, tests, vendor code, and assets.

Verification is Node execution plus source inspection. No browser session or
screenshot was run: the supplied project rules reserve browser driving for a
reported interaction defect that source inspection cannot explain. Accordingly,
PR34.11 and other browser/device acceptance items remain open. No executable
LÖVE run or two-editor collaboration run occurred.

### Implemented and repaired this pass

| Area | Result and evidence | Remaining practical limit |
|---|---|---|
| Document allocation | 4,194,304 total cells per document, before grid allocation; 20,480 per-side limit retained. Resize/direct commands/new-map/import/normalization paths covered. Oversized import preflight precedes live-state replacement. `tests/map-resize.mjs`. | Provisional ceiling, no aggregate project or canvas-pixel budget; see F-39. |
| Overworld resize | Copies coordinates using old and new row strides. Typed data no longer shifts into the wrong row when width changes. Undo regression in `map-resize.mjs`. | Live gesture acceptance remains unverified. |
| Preferences | All editor/tutorial preference calls use `utils/local-storage.js`. Safe text/JSON/removal helpers; versioned JSON writes, legacy reads, one diagnostic. `tests/local-storage.mjs`. | Exported-game progression intentionally has its own standalone, try/catch-protected storage path. |
| Save durability | Queue captures caller data; pending writes wait for transaction completion; pending data is rehashed; aborts reject; pending keys are hidden from project lists. `tests/storage-transactions.mjs`. | Test uses an explicit transaction model, not a browser IndexedDB implementation. Corrupt-load recovery remains F-40. |
| Binary checksums | New FNV fallback hashes bytes, not merely sizes. Distinct `fnv1a2:` marker; old `fnv1a:` saves retain a reader even when Web Crypto is now available. `local-storage.mjs`, `storage-transactions.mjs`. | FNV remains a noncryptographic corruption check. SHA-256 remains preferred. |
| Save/edit races | Automatic saves share one flight; automatic and manual saves clear dirty state only if the saved revision is still current. `tests/autosave-race.mjs` executes both actual handlers with controlled async writes. | Full browser unload/origin/prompt behavior is still open. |
| Export architecture | HTML builders and Lua world/entity/media/utility generators are independent modules. exporter.js falls below 1,500 lines. `tests/export-builders.mjs`; Stomper suite imports real Lua generators. | Entire ZIP/bitmap/audio orchestration is not covered by these generator fixtures. |
| Export correctness | Fixed root active-level pruning, Lua reserved/escaped keys, atlas ID/file quoting, control characters, and Lua compaction that could turn `a - -b` into a comment. Full actual self-contained runtime compiles in Node. | Lua source generation is not executable LÖVE gameplay evidence. |
| Preview trust | Allowlisted recording protocol and exact iframe-window/origin checks; script privileges documented in `docs/trust-model.md`. `tests/preview-trust.mjs` executes the actual runtime script method in a VM. | Project scripts intentionally have standalone game-page privileges. Source inventory is a guard, not a JavaScript security proof. |
| Rendering | Existing viewport chunks confirmed. Added 64 MiB/512-entry chunk LRU and bounded plan metadata. `worker-smoke.mjs` checks recency, bytes, eviction, empty entries and oversized surfaces. | Counters describe retained chunk surfaces only; see F-46. No pixel comparison or device peak-memory measurement. |
| Offline | Module query URLs use canonical precache keys; cached refresh failures are handled; API traffic bypasses caches; activation preserves other apps' caches. `tests/sw-behavior.mjs`. Coverage includes export modules, all listed files, and binary-byte hashing. | Cold offline browser startup and CDN availability remain unverified. |
| Diagnostics | Loader issues now reach the panel with source/message/tile; reload replaces stale records. Fixed project-level focus index and missing level dispatch. `tests/asset-diagnostics.mjs`. Non-MapPack sheets no longer generate false uniform-64x64 warnings. | Exact YAML-entry focus and non-active-document targets remain incomplete. |
| Accessibility/debug | Labels, live status, modal background inertness/focus return, and modal-aware shortcuts added. Write override removed; debug hooks centralized and gated. `dev-flags.mjs`, `doc-guard.mjs`, source review. | Live assistive-technology, mobile and iframe-focus checks remain open. |

### Memory investigation (PR34.16)

Reproduce with `node tests/bench/memory.mjs`. Raw results and methodology are in
[docs/memory-baseline.json](docs/memory-baseline.json). Each layout runs in a fresh
Node 22 process with GC before/after allocation. Seven layers; 512 occupied cells
per layer, except explicitly empty layouts. Values below are retained bytes
(heapUsed delta plus arrayBuffers delta), followed by raw layout JSON bytes.
These are **not** whole-editor memory, peak memory, device limits, or production
`.psproj` sizes. JSON conversion occurs after the retained-memory sample.

| Layout | 1024×40×7 retained / JSON bytes | 2048×256×7 retained / JSON bytes |
|---|---:|---:|
| Nested arrays | 2,380,264 / 1,441,343 | 29,531,080 / 18,360,847 |
| Int32 | 1,217,552 / 573,455 | 14,750,736 / 7,340,047 |
| Uint16 | 644,112 / 573,455 | 7,410,704 / 7,340,047 |
| Uint8 masks | 357,392 / 573,455 | 3,740,688 / 7,340,047 |
| Sparse Map | 170,808 / 45,837 | 170,808 / 45,837 |
| 16×16 chunk Map | 352,920 / 117,097 | 352,920 / 117,097 |
| Shared empty Int32 buffer | 233,408 / 573,455 | 2,166,720 / 7,340,047 |
| Lazy empty layers | 69,384 / 36 | 69,384 / 36 |

Interpretation: Uint16 halves typed cell storage only when the complete tile
registry fits; Uint8 is appropriate only for mask semantics. Sparse/chunk results
depend heavily on occupancy and placement. Shared empty buffers require
copy-on-write before any edit; sharing mutable grids would corrupt other layers.
Lazy layers require changes to readers, writers, history and export. No storage
representation or saved-file format was changed. `normalizeLayer` currently
allocates a fresh typed buffer, so keeping its source alive retains both buffers;
its browser peak and transient import copies still need measurement.

### Open findings and remediation mapping

| ID | Severity | Finding, concrete evidence and next work | Task |
|---|---|---|---|
| F-39 | High | Per-document cell limits do not constrain the sum of levels, history snapshots, imported tileSize, or decoded image pixels. `normalizeDocument` and `MAP_SETTINGS_UPDATE` still accept arbitrary positive tile sizes. Add aggregate and pixel budgets before allocation; preserve old state on refusal. | PR35.2; carries PR34.12 |
| F-40 | High | `storage.loadProject` logs a checksum mismatch and still returns that data. There is no explicit recovery choice or last-good backup. Add a recoverable integrity result, retain the original record, and test corrupted and legacy records in real IndexedDB. | PR35.3 |
| F-41 | High | Dimension preflight is early, but a later import failure can still replace sprites/other roots before normalization completes. Malformed non-array collections and null entities remain inconsistently repaired. Stage all import state, validate shared schema, then publish atomically. | PR35.4; PR34.10 |
| F-42 | High | Many state suites replace fast-json-patch with throwing or simplified stubs. They exercise special history branches but cannot prove generic narrative/terrain/project reverse patches. | PR35.5; PR32.4 |
| F-43 | High | Lua still lacks the HTML overworld progression/transition implementation, and Stomper parity remains qualified. The Lua profile correctly keeps its warning. Pixel Frog hazard/checkpoint/trophy contracts remain unimplemented or unverified. | PR34.9, PR30.7, PR34.18–PR34.25 |
| F-44 | High | Current UI, pointer/touch, cold-offline, rendered-pixel and collaboration acceptance has no fresh browser/device evidence this pass. Passing Node fixtures cannot close it. | PR35.6; PR33.1/PR33.2/PR34.11, OW27.20 |
| F-45 | Medium | Minimap redraw loops over every cell/layer on map changes, and the app recomputes full tile usage on the same event. The new cell ceiling still permits millions of synchronous iterations per edit. Profile then update changed cells/layers incrementally. | PR35.7; PR29.2/PR31.10 |
| F-46 | Medium | Chunk surfaces/plans are bounded, but isolated-tile/sprite caches and queued obsolete planning work have no unified byte/age budget. Eviction counters are not browser peak memory. | PR35.8; PR34.15/PR34.16 |
| F-47 | Medium | Export generators have direct fixtures, but `exportAsZipData` still prepares bitmaps/audio/runtime files before its broad try/finally region. A preparation exception can bypass bitmap cleanup. Actual packaged files/PNG bytes remain untested. | PR35.9; PR34.8/PR33.4 |
| F-48 | Medium | Loader diagnostics are visible, but missing/duplicate YAML entries cannot focus a raw source entry. Focus indexes primarily describe the active level; issue ownership across levels/overworld needs an adapter. | PR32.12/PR29.5 |
| F-49 | Medium | `trustedAsync` authorizes all writes while its callback awaits. This is a documented debugging limitation, and default asset loading currently spans a long trusted scope. Narrow trust to synchronous publish/commit sections. | PR35.10 |
| F-50 | Low | The ledger has overlapping historical IDs and contradictory old summaries (notably chunks and viewport scaling). A current audit helps, but hand-maintained counts and duplicated statuses can drift. | PR35.11; PR31.13 |

### Enhancement opportunities

Every item below has an existing or new coding task; none is an implicit claim
that its implementation is complete.

- **E-13:** Extend the reproducible memory benchmark with production serialization,
  real normalization peaks, and device measurements — PR34.16, PR35.8.
- **E-14:** Add downloaded ZIP/PNG/audio fixtures to the separated generators and
  verify unconditional cleanup on preparation failures — PR35.9, PR34.8.
- **E-15:** Publish capability evidence per Lua/HTML feature and gate parity claims
  on executable runtime fixtures — PR34.9, PR30.7, A27.6.
- **E-16:** Use sampled change records for minimap and usage updates rather than
  repeated whole-document scans — PR35.7, PR29.2.
- **E-17:** Finish the shared panel shell after establishing reusable keyboard,
  label and mobile-layout contracts — PR29.4, PR29.7, A27.12.
- **E-18:** Drive defaults/repairs from schema and reject invalid imports before
  replacing live data — PR34.10, PR35.4.
- **E-19:** Make save-integrity failures actionable with preserved recovery data,
  instead of a console-only mismatch — PR35.3.
- **E-20:** Generate a canonical task index and review-to-task coverage check to
  prevent duplicate or missing follow-ups — PR35.11.

### Review conclusion

This pass materially improves allocation refusal, persistence integrity, export
maintainability/correctness, bounded chunk caching, offline cache behavior and
visible diagnostics. The largest remaining risks are data replacement on failed
imports, unhandled integrity mismatches, untested generic history paths, and
HTML/Lua/browser parity. Those have explicit tasks below rather than completion
claims. Existing authoring and Pixel Frog feature contracts stay on the backlog.

### Final verification and ledger reconciliation

- **45/45 Node suites passed**, up from the 37-suite baseline.
- **128/128 JavaScript/template/test syntax checks passed.**
- Service worker: `platformer-studio-v74`; 302 referenced local assets and 401
  precached entries pass existence/module/content coverage. The byte-hash baseline
  was refreshed deliberately after the version/code update.
- [docs/verification.md](docs/verification.md) records every suite and the explicit
  verification limits. [docs/task-audit.md](docs/task-audit.md) lists all 100
  remaining named top-level open/partial tasks with owner role, priority and next work.
- Tasks.md now has 313 checked, 72 partial and 28 outstanding top-level entries,
  including the newly extracted Phase 35 remediation tasks. Historical nested
  checkboxes are excluded from those counts.
- Every F-39–F-50 finding and E-13–E-20 enhancement above maps to an existing or
  new coding task. No new review concern is treated as implemented merely because
  a task was created.


## 14. Professional Project Review — Phase 51

> Historical checkpoint, superseded by section 15. Its 79-suite and 10/10 counts describe that earlier state. The linked raw test report now contains the later 81-suite sweep; the original findings are retained for traceability, not asserted as still-open defects.

### 14.1 Executive assessment and audit scope

**The core Phase 51 HTML implementation is delivered, but the phase is not fully accepted: 10 tasks implemented, 10 partial.** The overwritten planning-only status has been replaced with per-task evidence. All **79 top-level Node suites pass**. The new progression selector, reusable assets and declarative Director are substantially better isolated and tested than a one-off cut-scene implementation. This is not a claim of universal export/device parity or completion of the historical task backlog.

Review scope covered progression/transition paths, asset identity/provenance, editor authoring, document normalization/commands/history/import, text and nine-slice rendering, simulation scheduling, actor ownership, input/FX/audio cleanup, packaging/bundling, export capability gates and service-worker behavior. Whole-project regression execution supplements focused source inspection of changed modules and their callers; it is not a manual line-by-line/security audit of every module.

Current production inventory (app.js, sw.js, editor/, utils/ and export/, excluding vendor code): **105 JS/template files, 44,133 lines**. Largest: engine.js.tpl 7,466; state.js 2,695; rendering-worker.js 2,103; properties-panel.js 1,996; exporter.js 1,617. Counts describe the current project, not growth attributable solely to this phase. Older architecture/performance/collaboration findings retain their historical task owners; a green suite does not automatically retire them.

Detailed commands, raw results, mocks and limits: [Phase 51 verification](docs/phase51-verification.md) and [79-suite report](docs/phase51-test-results.json).

### 14.2 Confirmed implementation and repairs

| Area | Reviewed result | Evidence and boundary |
|---|---|---|
| Cleared-level travel | Removed the alignment-times-100 minus distance cutoff. Forward direction determines eligibility; angle/distance/stable ID determine rank. Entry reads the refreshed node. Requirements, directed edges and disconnected routes remain gated. | Actual-engine progress/transition suites, including 64/128/512-unit routes. Complete interactive packaged flow is still R51-03. |
| Interface assets | Twelve explicit presets, custom nine-slot definitions, clipped repeat layout, native corners, padding and dimensions. The two misleading legacy bottom-left names and Bttom alias do not alter stable frame IDs. | Real YAML resolution and expanded contact-sheet inspection. Exact export-scale pixel comparison remains R51-04. |
| Fonts | Seven actual local upstream TTF binaries with OFL files, name-table versions, hashes and default weight; shared Start Screen/Fonts registry. PNG/TTF/OTF import paths use durable data, metadata and decode validation. | All seven SHA-256 checks pass; font and metric tests run. Real three-format browser round-trip is not yet accepted. |
| Font lifecycle | Failed loads can retry; obsolete/replaced font faces are pruned. Unicode-code-point family identity prevents distinct IDs collapsing to the same sanitized family. Pending-load publication cannot repopulate an evicted cache entry. | Production helpers with explicit FontFace mocks; no claim of measured browser peak memory. |
| Declarative Director | Versioned typed directions, stable references, strict numeric validation, separate actor channels, deterministic ordering, Pause barrier and simulation-clock updates. Pose does not pretend to supply physical jump/dash behavior. | Actual compiler/runtime-adapter tests include eight movement vectors at 30/60/120 Hz, long frames and invalid/conflicting entries. |
| Authoring and scripts | Vertical expandable rows, non-drag reorder, actor/state selectors, distinct Movement, Speak preview and typed import mapping. One expanded row mounts the full editor/preview; preview buffers are at most 512×256. | Earlier interactive reachability and script File import; real JSON-patch history and immutable remapping tests. Long-script/mobile/focus acceptance is R51-11. |
| Scene lifecycle | Idempotent cleanup fixes double music restoration. Shared channel ownership fixes lost original velocity when state/movement end at different times. Audio cues remain cancelable after scheduling and after natural completion until level exit. | Focused regression failures were reproduced then fixed; actual adapter and actual audio-template mocks. Audibility/autoplay is not established by these tests. |
| Rendering/FX/audio | Speak shares frame/text helpers and follows actor coordinates; FX lifetime is sampled from scene time. Per-asset zero volume now stays zero. Scene-owned FX/sounds/music are separated from unrelated resources. | Coordinate/lifetime/control tests. Ordinary FX-pool eviction remains a concrete ownership gap, R51-06. |
| Packaging | Script-only wrapper/font/audio dependencies participate in HTML output. Bundled fonts carry embedded bytes/license text; production bundle helper handles multiline imports and preserves async exports. | Actual generated classic/module sources compile; standalone generated game loads without reported errors. Full ZIP/offline orchestration remains R51-03/R51-09. |
| Capability/offline policy | Unsupported native Director exports block with located diagnostics. SW v136 does not cache application HTML/JS/CSS/templates, preventing stale-code revision regressions; static asset cache behavior remains. | Export validation and SW behavior suites. No native execution or cold-offline editor claim. |

Additional safety repairs in this continuation: inherited-object movement directions are rejected; unsupported actor states require real frame arrays; typed sound/music reference mapping cannot cross-contaminate colliding IDs; completion-level remapping is explicit; asset-loading guards do not falsely report a blocked commit as a successful import. Speech/FX concurrency is checked before playback, rather than discovering an over-budget script only during a scene.

### 14.3 Evidence classification

- **Executed:** 79 independent Node suites, real production state commands/JSON patches for the new history suite, actual runtime adapters, real font hashes, real generated bundle compilation, and automated editor/standalone console/network checks.
- **Interactively reached earlier in this cycle:** Interfaces, Fonts, Director/Add direction and real JSON script-file staging/replacement. The attempt caught an async-stripping failure; the fix is covered by production artifact tests. This does not substitute for a complete authoring walkthrough.
- **Visually inspected:** [expanded 12-preset contact sheet](docs/phase51-interface-contact.png) using the actual source art. No unseen candidate sheets are represented as inspected.
- **Not established:** real OTF/PNG import-render-save round-trips, pixel-identical 1×/4× output, actual offline downloaded ZIPs, audible gesture-restricted playback, touch/gamepad hardware, assistive technology, whole-editor device memory/latency or executable LÖVE/Rust/WASM parity.

Final page checks report no errors or failed requests. The main editor still reports 68 known Map Pack category warnings; the generated fixture reports only its render-surface information. A 6.5-second console observation is not a screenshot, glyph inspection or offline test. Its two actors are useful smoke coverage but do not yet constitute the full combined audiovisual acceptance fixture.

### 14.4 Remaining findings and enhancement extraction

Every new concern/opportunity below maps one-to-one to a concrete Phase 52 task. “Gap” denotes incomplete integration; “risk/unverified” is not presented as a reproduced defect.

| ID | Severity / classification | Evidence and impact | Remediation |
|---|---|---|---|
| R51-01 | High — confirmed integration gap | Project-panel subset-level imports remap/publish levels without carrying project-scoped UI assets in the same transaction. A custom font/wrapper can become unresolved or bind to an unrelated colliding ID; multi-selected-level links also need one shared map. Whole-project remapping tests do not cover this workflow. | PR52.1; FT51.4 stays partial. |
| R51-02 | High — explicit capability gap | HTML executes Director scenes; Lua/LÖVE and Rust/WASM do not. Located preflight blockers are correct but are not ports. Existing native overworld/liquid and other parity tasks remain independently open. | PR52.2, linked to PR34.9/Phase 36/PR50.1. |
| R51-03 | High — acceptance gap | Generator compilation and a constructed standalone fixture bypass portions of the real bitmap/audio/atlas/ZIP/download path. No network-blocked actual modular deployment or complete author/clear/return/play walkthrough was executed. | PR52.3; OW51.2/QA51.1 stay partial. |
| R51-04 | High — format/render acceptance gap | Header/metric mocks and bundled TTF use do not prove genuine OTF and PNG user imports or browser rasterization. Corner seams, baseline, fallback, wrap and 1×/4× equivalence still need rendered evidence. | PR52.4; UI51.3/FT51.1/FT51.3 stay partial. |
| R51-05 | Medium — integration enhancement | Existing narrative rendering remains unchanged (compatibility preserved), but existing nodes have no explicit shared wrapper/font assignment workflow. New styling currently belongs to Director Speak/custom wrapper previews. | PR52.5, opt-in only; do not silently restyle old scenes. |
| R51-06 | High — confirmed ownership gap | Multiple ordinary engine FX paths still shift the first entry at the global 256-instance limit. This can evict an active Director-owned effect before its authored expiry. The new compiler cap bounds ownership but does not fix shared-pool eviction. | PR52.6; AD51.6/QA51.2 stay partial. |
| R51-07 | Medium — layout policy gap | Runtime clamps speech to the viewport while nine-slice rendering enforces native corner minimums. A custom minimum larger than the viewport can clip corners; independently clamped simultaneous boxes can obscure each other. | PR52.7; define explicit small-view/overlap behavior and pixel acceptance. |
| R51-08 | Medium — usability/policy gap | Missing references in a disabled draft are still validated/collected through broad scene paths and may block ordinary export. Strict document validity is defensible, but draft behavior and collection scope need a deliberate, consistent policy. | PR52.8; preserve strict active-scene and import validation. |
| R51-09 | High — confirmed resource-lifecycle gap, inherited and newly relevant | exportAsZipData obtains ImageBitmaps and prepares fonts/audio/templates before its packing try/catch and does not unconditionally close those bitmaps. Batch collection also needs all-in-flight settlement on failure. New font preparation adds another possible exit before cleanup ownership is established. No leak quantity is claimed without measurement. | PR52.9; carries PR35.9 and keeps FT51.4/QA51.2 partial. |
| R51-10 | Medium — confirmed diagnostic noise | 68 startup warnings flag Map Pack path/node/player categories as unknown. Repetitive known noise obscures new asset/font/Director faults; simply suppressing all unknown categories would hide genuine errors. | PR52.10; repair classification/manifest without changing stable frame IDs. |
| R51-11 | Medium — unverified performance/accessibility | Preview allocation and expanded-row bounds are now explicit, but actual 2,000-direction editing, many-actor lookup/validation cost, history memory, keyboard focus, screen-reader announcements and narrow touch controls have not been measured. | PR52.11; optimize only from measurements, not assumptions. |

### 14.5 Delivery recommendation

Use the HTML implementation as the reference and retain all unsupported-target diagnostics. Fix atomic subset imports, shared FX admission/ownership and export disposal before expanding native support. Then complete real artifact/format/device acceptance, including audible cues and the combined two-actor scene. Keep the original recording/narrative paths and stable IDs under the full regression suite throughout.

No newly raised concern is left as untracked prose: R51-01–R51-11 correspond exactly to PR52.1–PR52.11. Earlier unresolved review work is neither relabeled fixed nor silently duplicated as completed work. The task ledger deliberately records partial acceptance instead of claiming all 20 Phase 51 tasks are closed.


## 15. Phase 51 Rendered Verification and Follow-Up Review

### 15.1 Current assessment

**The rendered font check is complete for the tested desktop-browser baseline. Phase 51 now records 13 implemented and 7 partial tasks.** The last completed full regression sweep passed **81/81 Node suites**, with no failures or timeouts. This documentation follow-up records that completed execution; it does not claim another full test sweep or browser run took place merely to update the ledger.

The review revisited font-file staging, decoded-image admission, shared rendering, UI dependency import/remapping, generic history, FX-pool ownership, export resource disposal, asynchronous revision consistency, disabled-scene diagnostics and SW inventory. Current production inventory is **108 JS/template files and 44,647 lines**, excluding tests, assets and vendor code. This is focused changed-path/caller review plus project-wide regression evidence, not an exhaustive security or line-by-line audit.

Sources of evidence:
- [Current verification and reproduction guide](docs/phase51-verification.md).
- [Raw 81-suite results](docs/phase51-test-results.json).
- [Recorded observed rendered results and explicit exclusions](docs/phase51-rendered-results.json).
- [Reproducible real-format/pixel fixture](tests/fixtures/phase51-proof.html), with separate JS/CSS and licensed fixture sources in tests/fixtures/phase51-fonts/.

### 15.2 Completed rendered-font check

The final 1536×850 screenshot was inspected and its console read. The fixture reported:

    {"ok":true,"formats":3,"indexedDB":true,"invalidDecodersRejected":2,"wrapperPixelComparisons":12,"bundledNativeLoads":7}

| Check | Executed result | Precise limit |
|---|---|---|
| Real file imports | Real VT323 TTF, Adobe Source Code Pro CFF OTF and a PNG icon-font File went through createSceneFont, the same production helper the Fonts palette calls. Native FontFace/Image decoding succeeded. | The fixture constructs Files from local bytes; it does not drive the palette file picker or all metadata controls. |
| Durability/fresh decode | Bytes/metadata passed JSON serialization and a dedicated IndexedDB write → close → reopen → read comparison. The font cache was cleared, and restored records decoded again before rendering. The test DB was deleted. | This is real browser IndexedDB, but not an editor project save/reopen through the production project-storage UI. |
| PNG coverage | A real 32×16 two-glyph icon sheet rendered using explicit columns, cell size, baseline and line-height metadata. | Its glyphs are ◤◥ cropped from existing licensed interface art. It is not a full Latin alphabet, per-glyph-advance or complex-language fixture. |
| Malformed codecs | Intentionally truncated vector and PNG sources were rejected by native decoders, not only by a header mock. | The OTF negative test intentionally emits two browser warnings: failed font decode and OTS table-directory parsing. These are expected, not application regressions. |
| Bundled families | All seven requested bundled fonts reached native loaded status. | Loading is established; exhaustive glyph coverage/typography for every family is not. |
| Wrapper pixels | Each of the three Orange styles passed exact RGBA comparison at 32×32, 240×48, 48×160 and 109×61 logical sizes. Every native pixel matched all 16 pixels in its 4×4 enlarged block: **12 comparisons**. | This compares shared-renderer wrapper output, not vector-font raster identity, editor screenshots versus packed atlases, or downloaded game exports. |
| Visual inspection | TTF/CFF specimens were readable inside the frame; mapped PNG icons were visible; displayed Orange native/4× wrappers had intact corners and no visible seams. | One desktop view is not mobile, assistive-technology or cross-browser acceptance. |

The final rendered run reported **no unexpected console errors or failed network requests**. Earlier test-fixture-relative URL errors were fixed before that passing run. The latest main-editor check also reported no console output/errors; the former 68 category warnings have been resolved rather than globally suppressed.

This evidence supports closing the implementation/rendered-baseline portions of FT51.1 and FT51.3. The remaining palette walkthrough, production project persistence, richer bitmap metrics and device matrix stay explicitly tracked in PR52.3/PR52.4. UI51.3 remains partial because complete editor/packed-runtime equivalence and opt-in legacy narrative styling are not established by the shared-renderer fixture.

### 15.3 Resolution of the previous review

| Prior finding | Current disposition | Evidence/task |
|---|---|---|
| R51-01 — subset dependencies/atomicity | Resolved for level/UI-asset staging. Required fonts/wrappers and selected levels publish in one LEVELS_IMPORT command. Cross-level completion links, asset namespaces and level-local actor references survive remapping. Missing wrapper sprites are explicitly refused. | PR52.1 complete; actual JSON-patch undo/redo, repeated actor IDs, collisions and second-level failure tests. Native font codec readiness during bulk JSON import is the separate remaining R52-02. |
| R51-02 — executable native contracts | Still open; no unsupported Director export silently drops features. | PR52.2; existing PR34.9/Phase 36/PR50.1 work remains independently open. |
| R51-03 — end-to-end/offline artifacts | Still open. More of the real orchestration now executes under explicit resource/network/UI stubs, but no actual downloaded offline ZIP walkthrough was performed. | PR52.3. |
| R51-04 — rendered formats | Partially resolved by real native imports, IndexedDB and the 12 pixel cases above. Palette, production project persistence, packed-atlas and device acceptance remain. | PR52.4 partial; FT51.1/FT51.3 implemented with the stated boundary. |
| R51-05 — old narrative opt-in styling | Still an enhancement; existing narrative appearance/data remain unchanged. | PR52.5. |
| R51-06 — shared FX eviction | Resolved: reserveFxSlot protects Director-owned entries; all five ordinary emitters remove only ordinary FX or refuse admission at capacity. | PR52.6 complete; repeated actual-Engine pressure cases plus existing timing/cleanup regressions. AD51.6 implementation closes; audible/device acceptance remains PR52.3. |
| R51-07 — tiny view/overlap policy | Resolved by explicit policy: reject native corner minima larger than the camera; warn about oversized content and intersecting fixed-position Speak boxes; preserve font size and stable layering. | PR52.7 complete; shared geometry and located diagnostic tests; standard native/4× corner pixels also pass. |
| R51-08 — inactive drafts | Resolved: schema-valid inactive drafts keep warnings while unused runtime dependencies are not collected/loaded. Schema corruption and active invalid scenes remain errors; imports retain mandatory-reference strictness. | PR52.8 complete; draft/active/schema and font-fetch refusal regressions. |
| R51-09 — resource ownership | Resolved for the tested preparation paths. All-settled batches wait for late allocations before disposal; idempotent cleanup owns success/failure, including pre-packing font/audio/template errors. | PR52.9 complete; 12 actual export-function paths with stubs, batch rejection and abort tests. No claim of measured GPU release latency or a new font-decoder cancellation UI. |
| R51-10 — warning noise | Resolved: the shared contract recognizes the six real MapPack roles, including water. All 188 metadata entries pass and a genuinely unknown role still warns. | PR52.10 complete; metadata suite and clean main-editor check. |
| R51-11 — scale/accessibility measurements | Still open; allocation bounds are not device measurements or accessible interaction proof. | PR52.11. |

### 15.4 Additional review findings, repairs and extraction

Every newly identified concern below has a coding/remediation task. Fixed findings are extracted as completed tasks so the evidence and ownership remain traceable.

| ID | Severity / state | Finding and best solution | Task |
|---|---|---|---|
| R52-01 | High — repaired | Async export could mix a serialized document with later live registry edits; concurrent jobs and a delayed success-modal callback could interfere. Existing keyed runExclusive now owns export/preview builds; revision guards reject obsolete output and release acquired resources. Immediate success closure replaces the stale timer. Actual export tests alter revision during serialization, font work and compression and exercise duplicate-job refusal. Full browser concurrency interaction remains part of broader acceptance, not inferred from these tests. | PR52.12 complete. |
| R52-02 | High — open validation gap | The per-file Fonts importer awaits native decoding, but full-project/subset-level JSON imports currently validate signatures, metadata, bytes/pixels and references without awaiting every imported font's native codec. Valid-header but unusable font data can therefore be admitted through a different path. Stage bounded codec readiness before publish, or define an explicit recovery policy; settle failures and recheck project/revision before committing. This is source-confirmed validation asymmetry, not a claim that a corrupt save or renderer crash was reproduced. | PR52.13 open; FT51.4 remains partial. |
| R52-03 | High — repaired admission gap | Small compressed PNG files could fit serialized-byte limits while representing many large decoded glyph sheets. PNG IHDR/grid checks now enforce a document aggregate of 16,777,216 pixels (64 MiB nominal RGBA) before decoding, including existing assets plus an incoming File. Exact base64 byte accounting enforces the 8 MiB file ceiling; generated asset identity/source cannot be overwritten by bitmap metadata. Rejected/unpublished import faces are pruned. This is a nominal raster admission bound, not whole-browser peak-memory proof. | PR52.14 complete; peak/codec/device measurement remains PR52.11. |

### 15.5 Ledger and recommended next work

- **Phase 51:** 13 implemented, 7 partial, 0 untouched. Partial: OW51.2, UI51.3, FT51.4, AD51.2, AD51.5, QA51.1, QA51.2.
- **Phase 52:** 14 tracked tasks — 8 implemented, 1 partial, 5 outstanding. PR52.4 is partial. Outstanding: PR52.2, PR52.3, PR52.5, PR52.11, PR52.13.
- **No universal completion claim:** native ports, actual offline downloaded artifacts, full palette/project authoring, audible autoplay behavior, mobile/gamepad/assistive technology and large-script measurements remain unverified or unimplemented as stated.

Next priority is bulk-import codec staging (PR52.13), then complete authoring/downloaded-artifact acceptance (PR52.3) and the remaining format/device matrix (PR52.4), followed by measured accessibility/scale work (PR52.11). Optional legacy narrative integration and executable native ports retain their own acceptance gates. Keep stable IDs, old recordings/narrative and the complete regression suite intact throughout.

The review has no new untracked enhancement/remediation prose: original findings map to PR52.1–PR52.11; R52-01–R52-03 map to PR52.12–PR52.14. Earlier historical phases are not silently marked complete.


## 16. Professional Project Review — Review Cycle 6 (Tasks Sweep)

### 16.1 Scope and evidence

This cycle first worked the Node-testable open items in `Tasks.md`, then reviewed the project. Evidence gathered in this cycle:

- Measured source sizes: `export/templates/engine.js.tpl` 7,491 lines; `editor/state.js` 2,704; `editor/rendering-worker.js` 2,103; `editor/properties-panel.js` 1,996; `export/exporter.js` 1,611; `export/templates/renderer.js.tpl` 1,597. About 45,000 lines across the top 25 modules. Repository size is about 127 MB.
- Full Node suite: 85 standalone `tests/*.mjs` suites pass after this cycle's changes (one regression caught and fixed, see 16.2). Service-worker coverage passes: 490 referenced local assets, 626 precached entries, `platformer-studio-v143`.
- Security-sensitive APIs: no `eval` or `new Function` in editor/utils/export sources (the test harnesses use `new Function` only to compile the template in Node). Two `innerHTML` sites, both in `export/templates/narrative.js.tpl`, assign an empty string only.
- Logging: 4 `console.log` calls in `editor/` and `utils/`. Three are in `editor/state.js`; one is in `utils/dev-flags.js` and is gated.
- Task ledger (top-level checkbox lines in `Tasks.md`, counted this cycle): 435 `[x]`, 89 `[~]`, 35 `[ ]`. The older notes used 556 / 87 / 39 and are frozen snapshots, so the totals no longer agree with each other.

### 16.2 Work completed in this cycle

- **SH44.6 closed.** `isSherpaTopLanding` in `export/templates/engine.js.tpl` now measures falling and top contact along the gravity vector, and the attack loop passes `this.gravityDirection`. For upright gravity the result matches the previous screen-space test. Node: `tests/sherpa-top-contact.mjs` (upright, gravity-up, gravity-right).
- **Regression found and fixed.** The first version of the Sherpa change returned `NaN` for partial probe objects, which failed `tests/rocky-roads-hazards.mjs`. The helper now treats missing geometry as 0. That suite's source-contract assertion was updated to the new call site with gravity.
- **PR34.2 partly closed.** `export/rust-export.js` emitted `maximum-scale=1,user-scalable=no`. The zoom block is removed and `tests/rust-export.mjs` and `tests/preview-trust.mjs` pass. The editor's `index.html` was already clean. The 390×844 touch gesture check still needs a browser, so PR34.2 stays `[~]`.
- **AD51.5 (earlier this session):** `RecordingManager.snapshot` no longer records held input during a scene freeze, covered by `tests/director-input-freeze.mjs`.

### 16.3 Findings

**R16-01 (High, architecture): the runtime is one 7,491-line template.** `engine.js.tpl` contains input, physics, Pixel Frog and Rocky Roads entities, Director, overworld and recording. Its contracts are verified by regex on source text in several suites (see R16-03). Splitting it into modules that the templates import is the largest maintainability lever. Each module extraction should keep its suite green.

**R16-02 (High, verification gap): most open acceptance needs a browser or device that this environment does not provide.** Of the 89 partial and 35 open items, a large share requires the preview in a browser, a phone viewport, a gamepad, or a native runtime. Node evidence is recorded honestly, but browser evidence has not been collected since the harness in PR33.2/PR34.11 was written. Running that harness where Playwright is installed is the single action that would close the most `[~]` items.

**R16-03 (Medium, test quality): some suites assert source text, not behaviour.** `tests/rocky-roads-hazards.mjs` checks the call-site wording of `isSherpaTopLanding`, and it failed on a correct behavioural change. Source-regex checks are useful as guards on a contract, but they make refactors expensive. Behaviour should be tested by compiling the template, as `tests/director-input-freeze.mjs` and `tests/sherpa-top-contact.mjs` do.

**R16-04 (Medium, ledger accuracy): `Tasks.md` counts drift.** The historical frozen snapshots (556 / 87 / 39) no longer match the current counts (435 / 89 / 35), because the snapshot method differs from the live parse. A generated index from the checkbox lines would remove the disagreement (PR35.11 covers the index; this extends it).

**R16-05 (Medium, release process): the service-worker cache is bumped by hand.** Every change to a precached module requires a `CACHE_NAME` bump and a baseline refresh. This cycle needed three bumps in a row, and the first run failed until the bump was made. The check works, but the workflow depends on remembering to run it. A generated cache name from the precached content hash would remove the manual step.

**R16-06 (Medium, gameplay gap): the runtime has no gamepad input.** `grep` finds no gamepad path in `utils/`, `editor/` or `export/`. AD51.5 acceptance mentions gamepad gating, so the gap is a missing feature, not an untested one.

**R16-07 (Medium, parity drift): generated HTML templates drift from each other.** The editor's `index.html` no longer blocks zoom, but the Rust export still emitted the zoom block until this cycle. Each emitted HTML shell should come from one source, with a test that scans every emitted `index.html` for disallowed viewport attributes.

**R16-08 (Medium, parity): Lua and Rust exports lag the HTML runtime on open items.** `export/lua-entities.js` already ports saws (PR34.21), but the open parity items in `Tasks.md` (PF42.3 directional fire, PR45.4, PR47.1 movement NPCs, PR48.1 and PR49.1 liquids, PR50.1 water and lava, PR30.7 Stomper) remain open. Native output cannot match the preview for those behaviours until they land.

**R16-09 (Low, logging): an ungated `console.log` in production editor code.** `editor/state.js` line 741 logs the history GC message (`[HistoryGC] Revoked orphaned Blob`) without a dev-flag gate, so it prints in normal sessions. The sprite-manager logs at lines 123 and 133 are already behind `__DEV__`. Gate line 741 with the existing dev flag.

**R16-10 (Low, dependency records): vendored libraries need a provenance check.** `vendor/jszip.min.js` (about 97 KB), `export/vendor/mq_js_bundle-0.4.14.js` (about 37 KB) and `tests/vendor/fast-json-patch.js` are vendored. Their versions and licences should appear in `CREDITS.md`. This cycle did not verify that they do.

**R16-11 (Medium, performance evidence): memory and large-map budgets are not measured in the browser.** PR34.12, PR34.15 and PR34.16 have Node-side budgets, but the memory baseline in `docs/memory-baseline.json` is not recorded from a browser run in this environment.

### 16.4 Strengths confirmed by this review

- No `eval` or dynamic code in application sources. The two `innerHTML` sites are safe.
- Service-worker coverage is enforced by a test, and it caught a real omission this cycle.
- Recent gameplay changes (Director freeze, overworld progression, Sherpa contact, font import validation) each have a standalone Node suite that compiles the real template.

### 16.5 Review conclusion

The project is in a stable state for Node-verifiable work: 85 suites pass and coverage is enforced. The main risks are unverified browser and device behaviour, a monolithic runtime template, and manual release steps. Phase 53 in `Tasks.md` converts these findings into coding and remediation tasks.

## 17. Professional Project Review — Review Cycle 7 (after the PR53.1 engine split)

### 17.1 Scope and Method

- Node suite: `sh tests/run-all.sh` (added this cycle; runs all 93 suites in `tests/`). After the engine split, the text-contract and fixture suites were re-pointed at the rules module (see PR53.1 progress). The final run result is recorded in section 17.8.
- Service-worker coverage: `node tests/sw-coverage.mjs` passes (490 referenced local assets, 629 precached entries).
- Task ledger and index: `node tests/task-ledger.mjs` reports done 327, partial 96, open 33 (before this cycle added PR54.x). `node tests/task-index.mjs` passes, including the new partial-item coverage check (96 entries).
- Static measurements: file sizes, DOM-injection and eval audit, console-call audit, deployment headers, asset footprint, and case-collision check across the workspace.
- Browser verification was not run in this cycle. PR53.8 (browser run) remains open, so runtime and visual claims below rest on Node evidence only.

### 17.2 Measured Facts

- Largest source files: `export/templates/engine.js.tpl` 6,698 lines (one `Engine` class of about 6,300 lines); `editor/state.js` 2,704; `editor/rendering-worker.js` 2,103; `editor/properties-panel.js` 1,996; `export/exporter.js` 1,613; `export/templates/renderer.js.tpl` 1,597.
- Tests: 93 Node suites. About 61 read source text and assert on substrings (about 277 `includes(` checks). No CI configuration exists (`.github/` is absent).
- Assets: 32 audio files (about 62.9 MiB) at the project root. Application code does not reference them; only `tests/fixtures` names them.
- Directory pair `SFX/` and `SfX/` differ only by case. `SFX/` holds 6 packs (about 4.9 MiB) and `SfX/` holds `Stomper/` (about 560 KiB). `utils/sfx-library.js` references both spellings.
- `uploads/`: 114 files (about 24 MiB: 58 zip, 43 png, 6 csv, 5 yaml, 2 json). No `.wav` files, although `utils/sfx-library.js` migrates legacy `uploads/*.wav` keys.
- `_headers`: sets COOP and COEP (required for the SharedArrayBuffer paths). It sets no Content-Security-Policy, X-Content-Type-Options, Referrer-Policy or frame-ancestors.
- DOM injection: zero `innerHTML`, `insertAdjacentHTML`, `eval(` or `new Function(` calls in application code outside `tests/`.
- Console: 6 `console.log` calls in application code.
- Editor accessibility attributes: about 108 `aria-` or `role=` attributes across `editor/*.js`, and 5 `alt=` attributes.
- Localisation: one locale file (`locales/en.json`).
- Type checking: `jsconfig.json` sets `checkJs: false` and `strict: false`.
- Page title: `PlatformerStudio` (short, as required).

### 17.3 Findings

- **R17-01 (High, build and deploy): case-only sibling directories.** `SFX/` and `SfX/` collide on case-insensitive filesystems (macOS and Windows defaults). A checkout or archive extraction there can drop or merge `Stomper` files. Task PR54.1.
- **R17-02 (Medium, footprint): 62.9 MiB of unreferenced root audio.** 32 audio files sit at the root. A basename search finds no reference in app code. Each must be verified before it is moved or removed. Task PR54.2.
- **R17-03 (Medium, footprint): developer scratch in `uploads/`.** `uploads/` is where platform attachments land, so the folder must stay. Its 114 developer files should move out. Task PR54.3.
- **R17-04 (High, security): no Content-Security-Policy.** The app loads code from esm.sh and runs project-authored scripts in exported bundles. `_headers` has COOP and COEP but no CSP, nosniff, Referrer-Policy or frame-ancestors. Task PR54.4.
- **R17-05 (High, testing): no CI and many text-contract tests.** 93 suites run only by hand, and about 61 assert on substrings. A pure code move broke 8 suites in this cycle without any behaviour change. Task PR54.5.
- **R17-06 (High, maintainability): oversized runtime class.** `engine.js.tpl` is 5,688 lines, and its `Engine` class still holds physics, enemy and collision code. The rules helpers, recording, input, Director, overworld, Pixel Frog obstacle, and world-object (obstacles and conveyors) methods have moved to their own templates; the rest is PR53.1 (partial).
- **R17-07 (Medium, correctness): no type checking.** `checkJs: false` and `strict: false` mean the JSDoc annotations are never enforced. Task PR54.6 (carries E14).
- **R17-08 (Medium, i18n): a single locale.** Many editor panel strings are still hard-coded. Carried by the existing E8 task.
- **R17-09 (Medium, accessibility): panel coverage unknown.** Editor ARIA is present, but the specialised panels have not been audited and `alt=` coverage is thin. Task PR54.7 (carries PR29.7).
- **R17-10 (High, correctness): Lua and Rust export parity gaps.** Lava, saw, movement NPC, liquid and water parity remain open. Carried by PR53.7 (which also carries PR30.7, PR45.4, PR47.1, PR48.1, PR49.1, PR50.1).
- **R17-11: overworld mutation path.** F27.1 (Critical) still routes some overworld mutations outside `commit()`. Carried by the existing partial task F27.1.
- **R17-12 (High, verification): browser run not yet performed.** PR53.8 is the gate for the HTML load, visual checks, and memory budgets. Until it runs, PR34.11, PR33.2 and PR33.10 cannot close. Carried by PR53.8.
- **R17-13 (Low, hygiene): internal documents are inside the served project.** `Tasks.md`, `Review.md`, `docs/` and `scratch/` (review screenshots) sit in the project root. Task PR54.8.
- **R17-14 (Medium, planning quality): generic partial-item next actions.** The `partialItems` index (96 entries) was generated from Tasks.md, and most next actions and owners are generic. Task PR54.9 (carries PR35.11).
- **R17-15 (Low, release process): manual service-worker version bump.** `CACHE_NAME` is bumped by hand (v149 to v150 this cycle). Task PR54.10.

### 17.4 Strengths

- S17-1: no `innerHTML`, `insertAdjacentHTML` or `eval` in application code. Rendering uses the preact and htm templating model.
- S17-2: service-worker precache is checked by content (`tests/sw-coverage.mjs`), so a missing asset fails before release.
- S17-3: the engine split keeps public method names, and the exporter bundles the same module order everywhere (preview, HTML export, and the test harness).
- S17-4: COOP and COEP are set, and the SharedArrayBuffer fast paths have a documented fallback.
- S17-5: planning is traceable: every review finding maps to a task and every task has an index entry.

### 17.5 Enhancement Opportunities

- Automated visual regression for the editor and the exported runtime (after PR53.8 establishes the browser harness).
- A single generated list of precached assets and their licences, so the CREDITS file and the precache cannot drift.
- Lazy-load the largest editor panels and the export templates, which would reduce first-load work in the editor.
- Consider splitting `tests/` into `tests/unit` and `tests/contract`, so the fast behaviour suites can run on every save.

### 17.6 Verification Gaps

- No browser run in this cycle. PR53.8, PR34.11 and PR33.2 must run before the engine split can be called complete for the exported runtime.
- Memory budgets are Node-only (`docs/memory-baseline.json` not refreshed from a browser; PR53.11).
- Physical gamepad and touch runs are device-category items and remain outstanding.

### 17.7 Task Mapping

- R17-01 to PR54.1; R17-02 to PR54.2; R17-03 to PR54.3; R17-04 to PR54.4; R17-05 to PR54.5; R17-06 to PR53.1; R17-07 to PR54.6; R17-08 to E8; R17-09 to PR54.7; R17-10 to PR53.7; R17-11 to F27.1; R17-12 to PR53.8; R17-13 to PR54.8; R17-14 to PR54.9; R17-15 to PR54.10.

### 17.8 Test Result

- Final `sh tests/run-all.sh` after all changes in this cycle: `TOTAL=93 FAILS=0`.
- `node tests/task-index.mjs`: ok (43 open, 96 partial, 40 review findings mapped). `node tests/task-ledger.mjs`: done 327, partial 96, open 43 (the 10 new PR54 tasks are open).
- `node tests/sw-coverage.mjs`: passes.

### 17.9 Correction

- R17-02 is withdrawn as stated. Re-checking with `grep` against `utils/music-library.js` showed that 31 of the 32 root audio files are referenced by the app. Only `SuperGrottoEscape.wav` was unused, and it was deleted (PR54.2). The original search missed `music-library.js` because it lists files by name, not by path.

### 17.10 Progress Since This Review

- R17-01 (case collision): resolved; `tests/case-collision.mjs` guards it (PR54.1).
- R17-02 (root audio): withdrawn, see 17.9; `SuperGrottoEscape.wav` removed (PR54.2).
- R17-03 (uploads): resolved. After a reference search found no code that reads them and the user approved it, all 114 files were deleted; `uploads/` stays as the empty platform attachment folder, documented in `docs/trust-model.md` (PR54.3).
- R17-04 (headers): nosniff, Referrer-Policy and a Report-Only CSP added; inline script moved out; enforcement waits for the browser run (PR54.4, partial).
- R17-05 (CI): workflow added; not yet run on a hosted runner (PR54.5, partial).
- R17-12 (browser run): the editor loads with no console errors; preview and export not confirmed (PR53.8, partial).
- R17-15 (cache name): guard already enforces the bump; automatic derivation not done (PR54.10, partial).
- R17-06 (engine split): `engine.js.tpl` fell from 6,472 lines through three method-group slices (input, Director step, overworld). It is still far above the 1,500-line limit (PR53.1, partial).
- R17-07 (type checking): `tests/typecheck.mjs` ratchets `tsc` with `checkJs` over `utils/` against a recorded baseline, and runs in CI. The baseline went from 84 errors to 1 this cycle: JSDoc issue and DOM casts, vendor declarations for the bare imports (`tests/typecheck-vendor.d.ts`), and a declared tile shape in `utils/assets.js`. None changed runtime behaviour. The check found a real bug: `utils/navigation.js` scored grounded jump arcs with an undefined `neighbor` (`ReferenceError`), fixed and covered by `tests/navigation-jump-arcs.mjs` (PR54.6, partial).
- R17-14 (task index): generic next actions removed from all partial items, each quoting its Acceptance line. Owners are still the default for 47 items (PR54.9, partial).
- R17-08, R17-09, R17-10, R17-11, R17-13: not started in this cycle (see Tasks.md).

## 18. Professional Project Review — Review Cycle 8 (after the Tasks sweep)

Scope: the whole workspace (editor, utils, export templates, service worker, host config, tests, CI, docs and asset layout). Method: measured evidence first (line counts, grep audits, the Node suite, the type-check ratchet and the service-worker checks), then a read of the highest-risk modules. Nothing in this section is a browser, device or LÖVE acceptance result; those remain open (R18-07).

### 18.1 Evidence snapshot

| Measure | Result (this cycle) |
| --- | --- |
| Node suites (`sh tests/run-all.sh`) | 100 run; 99 passed at the start of this cycle, 1 failed (`sw-coverage.mjs`: precached files changed without a cache bump, see R18-11). The failure is fixed in this cycle (v174 and v175 bumps). After that fix, the `task-index.mjs` mapping for the new R18 findings was the only failure, and it is now green. |
| Type-check ratchet (`checkJs`) | `utils/` 0 errors (was 84 at PR54.6 start, 1 at the start of this cycle). `editor/` 74 errors (40 TS2339 missing property, 11 TS2322, 10 TS2304 unresolved names). `export/` 26 errors (13 TS2339). Not yet in the ratchet. |
| Largest modules | `editor/state.js` 2705 lines; `editor/rendering-worker.js` 2103; `editor/properties-panel.js` 1996; `export/exporter.js` 1629; `editor/canvas-editor.js` 1537; `export/lua-entities.js` 1399; `editor/entities-panel.js` 1352; `export/templates/engine.js.tpl` 1345. |
| Served root contents | `tests/` 27 MB (113 files), `SFX/` 5.5 MB, `assets/` 5.5 MB, `docs/`, `scratch/`, `Tasks.md`, `Review.md`, `.github/`, and 31 audio files (54 MB) loose in the root. |
| Dynamic-code sinks | `new Function` in `export/templates/engine.js.tpl:509` (author scripts for entities and narrative nodes). `innerHTML` assignments outside tests: 2, both clearing a list to `''` in `export/templates/narrative.js.tpl`. |
| Security headers | `_headers` sets COOP, COEP, nosniff, Referrer-Policy and a `Content-Security-Policy-Report-Only` with no `unsafe-eval` (see R18-01). |
| Accessibility markup | 125 `aria-*` or `role=` occurrences in `editor/`; the specialised-panel audit (PR54.7) is not done. |
| Ledger | 330 top-level done, 107 partial, 29 open (`node tests/task-ledger.mjs`). The Tasks.md header still quotes an older snapshot (R18-09). |

### 18.2 Findings

**R18-01 — Enforcing the CSP would break scripted entities and narrative nodes (High, security / runtime).**
Exported games compile author-written scripts with `new Function` (`export/templates/engine.js.tpl:509`), and the narrative template relies on the same path. The CSP in `_headers` allows `script-src 'self' https://esm.sh 'wasm-unsafe-eval'` with no `'unsafe-eval'`. The header is report-only today, so the failure is silent. Enforcing it as written would stop every scripted entity in the published site. The fix must be a deliberate choice: allow `'unsafe-eval'` for exported pages only, or replace `new Function` with a restricted expression evaluator. The choice must be made before PR54.4 is enforced.

*Decision (cycle 8 revision, Tasks.md PR55.1):* keep the scripts and scope the policy instead of rewriting them. The policy is `script-src 'self' https://esm.sh blob: 'unsafe-eval'` plus the exact SHA-256 hash of the editor import map, with no `'unsafe-inline'`. This is needed because the preview is a blob document that inherits the editor's CSP and its engine is an inline script; that inline script moves to a blob script. The residual risk is `'unsafe-eval'` on the editor origin, plus trusted same-origin/CDN/blob script sources. This does not isolate untrusted project code. The opaque-origin preview sandbox remains unchanged. Implementation checkpoint: preview bootstrap is now externalized to a blob script with paired URL cleanup; downloads retain their inline form. Node parity/lifecycle and policy-hash checks pass, but browser policy verification and enforcement remain pending.

**R18-02 — Internal files and test data are served with the game (High, deployment / hygiene).**
The host serves the whole project root. `tests/` (27 MB), `docs/`, `scratch/`, `Tasks.md`, `Review.md` and `.github/` are all reachable by URL. Some are large, some expose internal review detail, and none is needed at runtime. The project has no build step, so exclusion has to be done with host rules (`_headers` cannot hide a path) or by moving internal material out of the root.

**R18-03 — Several editor modules are too large to review safely (Medium, maintainability).**
`editor/state.js` (2705 lines) owns the document model, commands, persistence and selection. `editor/rendering-worker.js` (2103 lines), `editor/properties-panel.js` (1996 lines) and `editor/canvas-editor.js` (1537 lines) each combine several concerns. PR29.4 and PR33.11 record the intent to split them, but no split has been started for the largest three. Large modules also account for most of the type-check backlog (R18-04).

**R18-04 — Type checking covers only `utils/` (Medium, correctness).**
The ratchet (PR54.6) is green for `utils/` with 0 errors. The same check on `editor/` reports 74 errors, including 10 unresolved names (TS2304), which can be real runtime `ReferenceError`s on rarely used paths, and 11 type mismatches (TS2322). `export/` reports 26, mostly missing properties on engine objects. The first `utils/` pass found a real `ReferenceError` (`utils/navigation.js`), so the remaining names are worth a triage before they are waved through as typing noise.

**R18-05 — Audio assets are unorganized and duplicated (Medium, performance / maintainability).**
31 audio files (54 MB) sit in the project root instead of `assets/`. Several tracks ship twice, as mp3 and ogg (`ancient_path`, `enchanted_forest`, `musicbox`, `platformer_level03`, `platformer_level04`, `watery_cave`). Each file has one code reference (`utils/sfx-library.js` and the music list), so the duplicates are used for format fallback, but the layout makes the offline precache and any future cleanup hard to reason about. Move them under `assets/music/` and keep one format per track where the browser fallback allows it.

**R18-06 — Lua and Rust parity is the largest open product risk (Medium, product correctness).**
The open or partial parity items cluster around the export targets: PR30.7 (Lua Stomper, LÖVE not executed), PR34.9 (overworld Lua), PR45.4 (lava and saw), PR47.1 (movement NPC), PR48.1, PR49.1 and PR50.1 (liquids), RR38.11 and RR39.5 (LÖVE and Rust follow-up), PR53.7 (the combined batch). Every one is verified only by source contracts or lupa-driven fixtures; none has run in a native runtime. This is the biggest gap between what the project claims and what has been executed.

**R18-07 — Browser, device and native runtime acceptance has never been run here (Medium, verification).**
PR33.2, PR34.11, PR53.8 and PR33.10 all wait for a browser run, and the 390×844 touch gesture check (PR34.2) is still open. PR54.5 is also not proven: the CI workflow exists, but it has not run on a hosted runner, so a deliberately red build is not yet demonstrated. Until one of these runs, the "verified" wording in the checkpoints should stay limited to source and Node evidence.

**R18-08 — Many Node suites assert on source text (Medium, test quality).**
About 61 suites (PR54.5) check source strings rather than behaviour. They break on refactors without proving behaviour is wrong, which is the cost R18-03 will pay when the large modules are split. Behaviour suites (the Stomper runtime, the service-worker behaviour checks, `navigation-jump-arcs.mjs`) are the model to follow.

**R18-09 — The planning documents have grown past the point of easy review (Low, process).**
`Tasks.md` is about 3,600 lines and `Review.md` about 1,200. The Tasks.md header quotes an older ledger snapshot (321 done) while `node tests/task-ledger.mjs` reports 330; several checkpoint paragraphs contradict each other (the 2026-11-04 notes call the overworld "editor-only"; later sections describe it as runtime-capable). A single generated ledger and archived history would remove the drift.

**R18-10 — Specialised editor panels have not had an accessibility audit (Medium, accessibility).**
125 ARIA or role attributes exist, but the specialised panels (properties, entities, FX, palette) have not been listed for icon-only controls, missing names or keyboard focus order (PR54.7, PR29.7). Only two `innerHTML` writes exist outside tests, so the DOM-injection surface is small; the accessibility gap is in naming, not in escaping.

**R18-11 — The service-worker cache name is still bumped by hand (Low, reliability).**
This cycle the Lua hurt-mode change (PR30.7) shipped to a precached file without a `CACHE_NAME` bump. `tests/sw-coverage.mjs` caught it and the suite failed. The check works, but the fix depended on a person running the suite. PR54.10 is the remedy: derive the name from the precache content, or make the check part of the editing workflow, so the bump is automatic. Fixed for this cycle: v173 → v174 (PR30.7 hurt change) and v174 → v175 (`utils/project-merge.js` type fix).

**R18-12 — Vendored and CDN library provenance is only partly recorded (Low, supply chain).**
The only vendored library is `vendor/jszip.min.js`. The editor and exports import from esm.sh and other CDNs. PR53.10 records the provenance work as partial. The import map and the CSP `script-src` allow-list both depend on these hosts, so unpinned or floating CDN versions would also change behaviour without a code change.

**R18-13 — What is working (positive finding).**
The Stomper parity work has one fixture set that compares HTML and Lua per frame (eight scenarios, including the generated-map `crate` collision added this cycle), and the Lua animation-frame parity covers 17 checks. The service-worker behaviour suite, the security-header suite and the navigation jump-arc suite all pass. The CI workflow is in place. These are real strengths and should be kept when the items above are addressed.

### 18.3 Opportunities for enhancement

1. Decide the script-execution policy for exported games (R18-01) before enforcing the CSP.
2. Keep internal material out of the served root (R18-02).
3. Split `editor/state.js`, `editor/rendering-worker.js` and `editor/properties-panel.js` along the seams already listed in PR29.4 and PR33.11 (R18-03).
4. Extend the type-check ratchet to `editor/` and `export/`, triaging unresolved names first (R18-04).
5. Reorganise audio under `assets/`, remove the duplicate formats the browser does not need, and re-run the precache check (R18-05).
6. Run the LÖVE and Rust checks in a native environment, and turn the parity fixtures into the acceptance gate for the export targets (R18-06).
7. Run the browser harness and the CI workflow once on a hosted runner, and record the result (R18-07).
8. Replace source-text contract suites with behaviour checks as each module is split (R18-08).
9. Generate the Tasks.md ledger and retire the stale checkpoint paragraphs (R18-09).
10. Run the accessibility audit on the specialised panels, using the browser harness for keyboard order (R18-10).
11. Derive the service-worker cache name automatically (R18-11).
12. Pin CDN versions and record provenance for every external library (R18-12).

## 19. Professional Project Review — Review Cycle 9 (after the Phase 55 remediation)

Scope: the whole workspace again, after the PR55 remediation. Method: measured evidence first (line counts, grep audits, the Node suite, the widened type-check ratchet, the service-worker and external-pin checks), then a read of the two defects found by the wider type check. Nothing here is a browser, device, LÖVE or hosted-CI result; those remain open (R19-10).

### 19.1 Evidence snapshot

| Measure | Result (this cycle) |
| --- | --- |
| Node suites (`sh tests/run-all.sh`) | 103 run, 103 passed, 0 failed. New this cycle: `tests/external-pins.mjs` and `tests/typecheck-config.mjs`. |
| Type-check ratchet | Scope is `utils/`, `editor/` and `export/` (vendor excluded). TS2304 (unresolved names) is 0 after this cycle's fixes. Baseline 73 errors, all in `editor/` and `export/`; `utils/` has 0. |
| Largest modules | `editor/state.js` 2705 lines; `editor/rendering-worker.js` 2111 (2103 at cycle 8, so it grew); `editor/properties-panel.js` 1996; `export/exporter.js` 1632; `editor/canvas-editor.js` 1537. No split has started. |
| Served root | `tests/` 27 MB (115 entries); `SFX/` 5.5 MB; `assets/` 5.5 MB; `docs/`; `Tasks.md`; `Review.md`; `.github/`. `scratch/` was moved to `docs/review-screenshots/`. 31 audio files (54 MB) remain loose in the root. |
| Dynamic-code sinks | One `new Function` (`export/templates/engine.js.tpl:509`). Two `innerHTML` uses outside tests. Seven `console.log` calls in app code. Zero TODO or FIXME markers. |
| Security headers | `_headers` is still report-only. Its `script-src` carries `'unsafe-eval'` and a pinned hash of the import map (PR55.1). |
| Source-text tests | 67 of 106 test scripts (`tests/*.mjs` and `tests/*.py`) read source files. |
| Service worker | `CACHE_NAME` is v178, produced by `SW_AUTO_BUMP=1 node tests/sw-coverage.mjs` (PR55.11). |
| Ledger | 336 top-level done, 109 partial, 37 open (`node tests/task-ledger.mjs`, after Phase 56 was added). |

### 19.2 Findings

**R19-01 — The mask pass in the worker used tile bounds that were out of scope (High, correctness; fixed in this cycle).**
The mask pass in `editor/rendering-worker.js` read `startTileX`, `startTileY`, `endTileX` and `endTileY`, which were declared only inside an earlier loop body. The type check flagged them as unresolved names (TS2304). In JavaScript an unresolved name is a runtime ReferenceError, so a project with a visible mask layer would fail when that path runs. Each pass now derives its own bounds. No suite renders a mask layer, so the defect passed all 101 suites. That gap is recorded as a coverage finding (PR56.1).

**R19-02 — The Hud layout designer called `useRef` without importing it (High, correctness; fixed in this cycle).**
`editor/properties-panel.js` used `useRef` in `HudLayoutDesigner` without importing it from `utils/vdom.js`. The import is now present. Same root cause as R19-01: no suite opens this panel, so the defect was not caught.

**R19-03 — Internal material is still reachable by URL (High, deployment; carries PR55.2).**
`tests/` (27 MB), `docs/`, `Tasks.md`, `Review.md` and `.github/` are served. Moving `scratch/` is done. The host config has no exclusion rule, so the rest needs a move or a host-level rule.

**R19-04 — The script policy trades injection defence for compatibility (High, security; carries PR55.1).**
`'unsafe-eval'` is in the report-only `script-src` because author scripts run through `new Function` (`export/templates/engine.js.tpl:509`). This is a compatibility decision, not isolation: trusted project code and the editor origin remain exposed. Enforcement waits on the browser gate (R19-10).

**R19-05 — A verification config was overwritten without a backup (Medium, process; guard in PR56.2).**
`tests/typecheck.tsconfig.json` was overwritten during PR55.4 with a wider reconstruction, and the original text was lost because the workspace has no git history. The original was restored from the user's copy in revision 1546. The wider scope now lives in `tests/typecheck-wide.tsconfig.json` with its own ratchet, and `tests/typecheck-config.mjs` pins both configs. Lesson: a scope change needs a new file, not an overwrite.

**R19-06 — The largest editor modules are still too large, and rendering-worker grew (Medium, maintainability; carries PR55.3).**
`editor/state.js` is 2705 lines, and `editor/rendering-worker.js` went from 2103 to 2111 this cycle. Both defects above sit in the largest modules, which is the case for the split.

**R19-07 — Most tests check source text rather than behaviour (Medium, testing; carries PR55.8).**
67 of 106 test scripts read source files. A text check cannot catch R19-01 or R19-02, because the source is correct as text while the runtime path is not exercised.

**R19-08 — Audio is still loose in the root, and its paths are persisted (Medium, assets; carries PR55.5).**
The 31 root audio files (54 MB) are referenced by `utils/music-library.js` as persisted `assetPath` and `data` values. Moving them changes saved projects, so the move needs a migration and a browser check, not only a rename.

**R19-09 — The Tasks.md header ledger is hand-written (Low, process; carries PR55.9).**
The header now quotes the live counts, but it is still typed by hand and will drift again.

**R19-10 — Browser, native, device and hosted-CI acceptance has not run (High, verification; carries PR55.6, PR55.7).**
No suite drives a real browser, a 390×844 touch layout, a LÖVE run, a Rust run or the hosted workflow. R19-01 and R19-02 are examples of defects that a rendered or interactive run would catch.

**R19-11 — Positive: the cache and external-library checks are now enforced (Low, note).**
The service-worker name is generated, and every external host and esm.sh package version is checked (PR55.11, PR55.12). This is a strength, not a gap, and needs no task.

### 19.3 Opportunities for enhancement

- **EO19-01 — Smoke-render every layer type.** A headless fixture that renders a mask, a parallax, a collision and a hud layer once would catch R19-01 and R19-02 without a browser. Task PR56.1.
- **EO19-02 — Burn down the remaining editor and export type errors.** The baseline held 73 errors when this was written; it was 62 at revision 1546 and is 0 now (`editor/` and `export/`). Fixed by file with type-only annotations. `strict` for `utils/` is a separate ratchet (`tests/typecheck-strict.tsconfig.json`, 518 errors in its baseline; it was 1187 and is being burned down file by file). Task PR56.3.
- **EO19-03 — Generate the ledger block.** The header should be produced by `tests/task-ledger.mjs` (PR55.9).

### 19.4 Verification gaps

- The browser gate for PR55.1 (violations under the pinned policy) and the browser harness for PR55.7 have not run.
- The Lua and Rust parity items have not been run natively (PR55.6).
- The hosted CI workflow has not run on a hosted runner (PR55.7).
- The mask and Hud fixes (R19-01, R19-02) were verified by the type check and by reading the code. They have no runtime test yet (PR56.1).

### 19.5 Task mapping

Each finding above maps to a task in Tasks.md (Phase 55 or Phase 56). Positive finding R19-11 needs no task. The mapping is recorded in `docs/task-index.json` and checked by `node tests/task-index.mjs`.

### 19.6 Test result

`sh tests/run-all.sh`: TOTAL=103 FAILS=0. `node tests/task-ledger.mjs`: 336 done, 109 partial, 37 open at the time of writing (PR56.2 closed after the review text was drafted).

**Correction (cycle 10):** the counts above are stale. Current figures are TOTAL=104 and FAILS=0 (cycle 10), and the ledger reads 337 done, 110 partial, 42 open (see section 20.6).

## 20. Professional Project Review — Review Cycle 10 (after the PR56 remediation)

Scope: the whole workspace after the PR56 coding pass (worker and HUD smoke fixtures, the strict type-check ratchet, and the Tasks.md sweep). Method: measured evidence first (line counts, grep counts, the Node suite, the ledger and index checks), then a read of the worker's render passes, and a run of the schema validator on a level with a mask layer.

### 20.1 Evidence snapshot

| Measure | Result (this cycle) |
| --- | --- |
| Node suites | 104 test scripts (`tests/*.mjs`). Two were failing at the start of this cycle and are fixed: `tests/phase51-resources.mjs` (a source slice broke on a JSDoc annotation) and `tests/sw-coverage.mjs` (precached files changed; cache bumped to v185). Final run: see 20.6. |
| New or extended tests | `tests/hud-designer-smoke.mjs` (static check that the designer's vdom hooks are imported; a missing `useRef` import fails it, verified this cycle). `tests/worker-smoke.mjs` now renders tile, decoration, mask, hidden mask and entity layers in one frame. |
| Type-check ratchet | `utils/` 0 errors (baseline 0). `wide` (`editor/` and `export/`) 0 (baseline 0). `strict` (`utils/`) 3 errors, all in `utils/overworld-regression.js`. Its baseline file still reads 156 (R20-07). |
| Largest modules | `editor/state.js` 2723 lines (2705 at cycle 9; grew with the HUD defaults and annotations). `editor/rendering-worker.js` 2114 (2111). `editor/properties-panel.js` 1997. `export/exporter.js` 1635. |
| Task records | `node tests/task-ledger.mjs`: 337 done, 110 partial, 35 open before this cycle's new tasks (see 20.6). Raw top-level `- [x]` lines: 451, including 114 changelog-style entries (R20-05). |
| Service worker | `CACHE_NAME` is v185, from `SW_AUTO_BUMP=1 node tests/sw-coverage.mjs`. |

### 20.2 Findings

**R20-01 — Each mask layer is composited twice per frame (Medium, correctness and cost).**
`editor/rendering-worker.js` draws visible mask layers in the "Entities & Masks" loop (the R30.1 block, around line 1849) and again in the separate "Mask layers pass" (around line 1878). Both use `destination-in` with the same bounds. A partly transparent mask is therefore applied twice, and its tile draws double. The output changes only where mask tiles are partly transparent, but the extra work happens for every mask layer. Found by reading the code; not yet measured in a rendered frame. Task PR57.1.

**R20-02 — The schema does not know the `mask` layer type that the editor creates (Medium, correctness).**
`utils/document-schema.js` `LAYER_TYPES` lists `tile`, `entity` and `decoration`. The editor (`editor/layers.js`, `editor/state.js`, `editor/layer-export.js`) creates and exports `mask`. Running `validateDocumentSchema` on a level with one mask layer returns an `unknown-layer-type` warning. Projects with masks therefore raise a validation warning. Task PR57.2.

**R20-03 — The HUD layout designer has no runtime test (Medium, verification).**
The static check in `tests/hud-designer-smoke.mjs` catches a missing hook import (verified). It cannot catch a render-time failure, because the repo has no DOM to mount the component. This is the gap that let R19-02 through. Task PR56.1 (partial; mounting needs a DOM stub).

**R20-04 — A typing-only change broke a source-text test (Medium, testing).**
`tests/phase51-resources.mjs` extracted `runExclusive` from the source text. A JSDoc annotation added inside its signature during the strict type work made the slice end early, and the test failed with a SyntaxError that had nothing to do with behaviour. Task PR57.4.

**R20-05 — Raw checkbox counts overstate progress (Medium, process).**
Grepping `^- [x]` in `Tasks.md` gives 451. The ledger counts 337 Task records. The other 114 lines are top-level changelog entries. Anyone who counts checkboxes gets a different progress figure from the ledger. Task PR57.5.

**R20-06 — The task index is synced by hand (Low, process).**
Changing one task's status (PR56.1 from open to partial) broke `tests/task-index.mjs` until `docs/task-index.json` was edited by hand. The index is a second source of truth with no generator. Task PR57.5 (the checker) and PR57.7 (the generator).

**R20-07 — The strict type baseline is stale and 3 errors remain in an excluded-style test file (Low, process).**
`tests/typecheck-strict-baseline.json` still reads 156. The strict run reports 3 errors, all in `utils/overworld-regression.js`, which is a test file. Editing it is outside this cycle's scope. Whether to record or exclude those 3 is the owner's call. Task PR57.6.

Carried (no new ID): R19-03, R19-04, R19-06, R19-07, R19-08, R19-09 and R19-10 remain open. R19-06 is worse by a small amount: `editor/state.js` grew 18 lines and `editor/rendering-worker.js` grew 3.

Changed this cycle, not yet browser-checked: the HUD defaults were consolidated into one constant, and the gem sprite names are now load-time defaults. Both are reported in the cycle notes, and PR57.8 checks them.

### 20.3 Opportunities for enhancement

- **EO20-01 — Composite each mask once.** Keep one mask pass and assert the count in the worker smoke test. Task PR57.1.
- **EO20-02 — One layer-type list.** Define `LAYER_TYPES` once, include `mask`, and use it in the editor. Task PR57.2.
- **EO20-03 — Import the real helper in tests.** Replace source slices with imports where the module loads in Node. Task PR57.4.
- **EO20-04 — Keep changelog out of the task list.** Move changelog entries out of the checkbox list so counts agree. Task PR57.5.
- **EO20-05 — Generate the task index.** Derive `openItems` and `partialItems` from Tasks.md. Task PR57.7.
- **EO20-06 — Split `editor/state.js`.** The module is 2723 lines and still grows. Carries PR55.3 (no new task).

### 20.4 Verification gaps

- The HUD default and gem sprite changes have not been checked in a browser (PR57.8).
- The mask double-pass cost and output have not been measured in a rendered frame (PR57.1, PR57.8).
- `HudLayoutDesigner` has no mount test (PR56.1).
- Lua, Rust, the browser gate and the hosted workflow remain unrun, as in cycle 9 (PR55.6, PR55.7).

### 20.5 Task mapping

- R20-01 → PR57.1. R20-02 → PR57.2. R20-03 → PR56.1. R20-04 → PR57.4. R20-05 and R20-06 → PR57.5. R20-07 → PR57.6.
- EO20-01 → PR57.1. EO20-02 → PR57.2. EO20-03 → PR57.4. EO20-04 → PR57.5. EO20-05 → PR57.7. EO20-06 → PR55.3.
- The browser check of the cycle's changes is PR57.8 (no finding ID, a verification gap).
- The mapping is recorded in `docs/task-index.json` and checked by `node tests/task-index.mjs`.

### 20.6 Test result

`sh tests/run-all.sh`: TOTAL=104 FAILS=0 (after the fixes to `tests/phase51-resources.mjs` and `tests/sw-coverage.mjs`). `node tests/task-ledger.mjs`: 337 done, 110 partial, 42 open. `node tests/task-index.mjs`: ok. Typecheck: utils 0, wide 0, strict 3 (all in `utils/overworld-regression.js`, R20-07).


