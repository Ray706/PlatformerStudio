# PlatformerStudio Project Tasks

## Active checkpoint — Phase 51 implementation

Phase 51: **13 implemented, 7 partial, 0 untouched**. Partial means implementation exists but a stated acceptance case or integration gap remains; it is not a claim of complete delivery. The full historical backlog remains incomplete. **104 Node suites passed in the last full sweep (cycle 10)**; browser reachability/console evidence is distinguished from visual, offline, device and native-runtime acceptance in [docs/phase51-verification.md](docs/phase51-verification.md).

Current professional review: [Review.md, section 21](Review.md#21-professional-project-review--review-cycle-11-after-the-pr57-remediation) (cycle 11; findings extracted to Phase 58). Previous: [Review.md, section 20](Review.md#20-professional-project-review--review-cycle-10-after-the-pr56-remediation) (cycle 10; findings extracted to Phase 57, with PR56.1 carrying R20-03), [Review.md, section 19](Review.md#19-professional-project-review--review-cycle-9-after-the-phase-55-remediation) (cycle 9; findings extracted to Phases 55 and 56), [Review.md, section 18](Review.md#18-professional-project-review--review-cycle-8-after-the-tasks-sweep) (cycle 8; findings extracted to Phase 55) and [Review.md, section 15](Review.md#15-phase-51-rendered-verification-and-follow-up-review). The rendered font check and resolved review findings are recorded explicitly. **Phase 52 now has 14 tasks: 8 implemented, 1 partial, 5 outstanding**, including all three newly identified concerns; each maps to a review ID. Historical counts below are frozen snapshots, not recalculated project-wide totals. Live ledger (generated, the only source of live counts): `node tests/task-ledger.mjs`, which counts top-level task lines only and rejects any other top-level checkbox. Completed changelog entries live in [docs/changelog.md](docs/changelog.md). The counts above are the frozen Phase 51 checkpoint.

## Historical checkpoint — 2026-11-06

Completed the implementation checkpoint documented in [Review.md, section 13](Review.md#13-professional-project-review--2026-11-06-review-cycle-5).
**The full historical backlog remains incomplete.** Current evidence and next actions
are consolidated in [docs/task-audit.md](docs/task-audit.md). Baseline: 37 Node
suites passed; final verification: **45 Node suites passed; 128 syntax checks passed**.
Detailed evidence: [docs/verification.md](docs/verification.md). Current top-level
ledger: **313 checked, 72 partial, 28 outstanding** (100 named open/partial tasks).

Implemented: allocation preflight and overworld resize stride repair; safe versioned
preferences; lexical write trust and gated debug hooks; HTML/Lua exporter separation
and escaping fixes; accessible controls and modal focus handling; bounded chunk
caches; save durability and revision-race repairs; visible sheet diagnostics;
service-worker offline-key and cache-ownership repairs. Cache version: v74.
Browser interaction, real-device measurements and executable LÖVE acceptance remain
unverified. Phase 35 extracts every new review concern/opportunity into coding work.

## Historical checkpoint — 2026-11-04

This checkpoint captures the iterations since the Phase 30 audit, including the
latest recorded-project evidence. The detailed ledger is in **Phase 31** below;
the corresponding current review is [Review.md, section 9](Review.md#9-current-state-review--2026-11-04).

**Status key:** `[x]` implemented with the evidence stated; `[~]` partial;
`[ ]` outstanding. Implementation, automated behavior tests, source checks,
and user confirmation are different kinds of evidence. A checked historical
item is not a guarantee of full browser or HTML/Lua parity. Earlier phases and
reviews are retained as history; this checkpoint supersedes conflicting
current-state claims, notably “Overworld is editor-only,” universal runtime
parity, and one-second Kenney idle timing.

- **Current focus:** stabilize existing authoring/runtime contracts rather than
  add more subsystems. Complete history integrity, executable export parity,
  production-path/browser tests, and responsive processing first.
- **Confirmed latest behavior:** Kenney 16x16 players hold idle frame 2 for five
  full seconds between 120 ms animation/turn bursts. Cycle spacing is 5.12 s;
  the first burst begins after five idle seconds. The user now confirms the
  idle looks correct. Spike extension/retraction does not change this clock.
- **Verification refreshed:** `node tests/stomper-runtime.mjs` passes against
  the current workspace. This is a dependency-free focused Node suite, not a
  comprehensive browser, production-loader, or executable LÖVE test suite.
- **Offline caveat (superseded 2026-11-05):** the ten Stomper PNG/YAML paths
  are now in the explicit `sw.js` precache list (`tests/sw-coverage.mjs`
  passes). PR29.6 stays `[~]` until a cold-offline browser check (PR32.10) and
  a hand-maintained manifest check are done.


## 📱 Mobile-First UI Remediation
- [x] **Task M1: Responsive Layout Overhaul**
  - Replace desktop-centric fixed sidebars with a collapsible panel system for mobile viewports.
  - Implement a "Bottom Sheet" UI for the Properties and Palette panels on small screens.
- [x] **Task M2: Touch Target Optimization**
  - Increase all interactive element sizes (buttons, tabs, inputs) to a minimum of 48x48px on touch devices using media queries.
  - Add specific padding and margin overrides for mobile to prevent accidental taps.
- [x] **Task M3: Touch Interaction Layer**
  - Implement `touchstart`, `touchmove`, and `touchend` handlers in `canvas-editor.js`.
  - Prevent default browser behaviors (scrolling/pinch-to-zoom) while interacting with the canvas workspace.
- [x] **Task M4: Visual Density Reduction**
  - Simplify the Status Bar for mobile viewports, showing only critical coordinate info.
  - Shift property inputs to full-width layouts to ensure they are accessible without manual zooming.

## 🛠️ Phase 1: Core Coding Remediation
- [x] **Task 1.1: Application Bootstrap** - Centralized wiring in `app.js`.
- [x] **Task 1.2: State Management Hardening**
  - Ensure all `nextId()` calls use robust identifiers to prevent collisions during map merging.
  - Implement auto-save verification to ensure serialized data integrity before writing to `localStorage`.
- [x] **Task 1.3: Asset Persistence**
  - Complete the round-trip serialization for MIDI file bytes within the map JSON.
  - Ensure sprite `dataUrl` sources are correctly re-instantiated into `HTMLImageElement` objects on import.

## 🚀 Advanced Features & Polish
- [x] **Task F1: Parallax Refinement**
  - Add UI controls to the Layers panel to adjust scroll speed multipliers (ScrollX/ScrollY) per layer.
- [x] **Task F2: Animation System UI**
  - Finalize the Tile Animation editor in the Properties panel.
  - Add a "Preview Animation" toggle directly in the Palette grid.
- [x] **Task F3: Export System Validation**
  - Verify that Lua exports correctly map tile quads from the generated sprite manifest.
  - Verified and optimized HTML/JS game runtime with touch controls and animation state.

## 🧹 Maintenance & UX
- [x] **Task U1: New Map UX**
  - Implement "Dirty State" tracking to warn users if they have unsaved changes before creating a new map or importing.
- [x] **Task U2: Keyboard Shortcut Documentation**
  - Update the "Shortcuts" modal with the new Narrative and Entity placement keys.
- [x] **Task F4: Project & Level Management UI**
  - Added a dedicated Project tab to manage multiple levels, switch between them, and rename or delete them within a single project context.
- [x] **Task 1.5: Enhanced Sound Editor**
  - Add text-editable values beside sound sliders and implement Wavetable/MP3 import capabilities.
- [x] **Task 1.6: Multi-MIDI Level Assignment**
  - Refactor MIDI panel to support a library of multiple MIDI files.
  - Add UI to assign a specific MIDI file from the library to the current level.
- [x] **Task 1.7: Inter-Level Goalpost Linking**
  - Update goalpost properties to provide a dropdown of available levels in the project.
  - Update exported engine to handle level transitions via goalposts.

## 🏗️ Phase 2: Architectural & Logic Remediation (from Review.md)
- [x] **Task R1: UI Layer Decoupling**
  - [x] Implement a lightweight VDOM or sanitized template system to replace `innerHTML` string-soup. (Used Preact + HTM)
  - [x] Refactor `entities-panel.js` and `properties-panel.js` into reactive components.
  - [x] Refactor `midi-panel.js` into reactive components.
- [x] **Task R2: Unified Physics Engine**
  - [x] Create `utils/physics-core.js` shared by Editor and Exporter.
  - [x] Implement sub-pixel collision resolution to fix high-speed tunneling issues.
  - [x] Add support for "Sloped" and "Circular" collision hulls in `tileFlags`.
- [x] **Task R3: Command Pattern Undo/Redo**
  - [x] Implement `state.commit()` to centralize all project mutations.
  - [x] Expand Undo/Redo to cover Sound, MIDI, and Level management actions.
- [x] **Task R4: Export Performance & Optimization**
  - [x] Implement Texture Atlasing (sprite-sheet packing) in `exporter.js`.
  - [x] Implement Canvas Chunking for the editor to support 500x500+ maps without lag.
- [x] **Task R5: ID & Session Integrity**
  - [x] Force UUID usage for all entities and levels to prevent merge collisions. (Implemented in state.js nextId)
  - [x] Fix the "Autosave Race Condition" by implementing a save-lock during MIDI/Asset parsing.
- [x] **Task R6: Z-Sorting & Depth**
  - [x] Implement Y-based depth sorting for entities in the editor renderer.
  - [x] Update HTML and Lua exporters to support Y-sorting for better visual depth.

## 🏗️ Phase 3: Architectural Consolidation (Remediation)
- [x] **Task R7: Preact UI Migration**
  - [x] R7.1: Convert Layers Panel to Preact component with drag-drop sorting.
  - [x] R7.2: Convert Toolbar to Preact with active-tool state binding.
  - [x] R7.3: Implement `EditorShell` root component to manage workspace layout.
- [x] **Task R8: IndexedDB & Binary Storage**
  - [x] R8.1: Implement `utils/storage.js` async IndexedDB wrapper.
  - [x] R8.2: Refactor `serializeMap` to store binary Blobs (Sprites/Audio).
  - [x] R8.3: Add multi-project storage support in Project Tab.
- [x] **Task R9: Delta-Snapshot Optimization**
  - [x] R9.1: Refactor `state.commit` to store state diffs.
  - [x] R9.2: Implement "Reverse Patching" for Undo/Redo commands.

## 🎨 Phase 4: Logic & Runtime Depth
- [x] **Task R10: Visual Collision Editor**
  - [x] R10.1: Add "Collision Overlay" rendering to Canvas Editor.
  - [x] R10.2: Implement "Collision Stamp" tool for slopes and circles.
- [x] **Task R11: Full Parallax Runtime**
  - [x] R11.1: Include layer scroll speed in LUA/HTML exports.
  - [x] R11.2: Implement parallax translation loop in LÖVE `map.lua`.
- [x] **Task R12: Sampler & Binary Audio Export**
  - [x] R12.1: Update runtime `audio.js` for raw sample playback.
  - [x] R12.2: Add automated audio asset bundling to ZIP exporter.

## 💅 Phase 5: Polishing & Performance
- [x] **Task R13: Advanced Asset Management**
  - [x] R13.1: Add search/filter bars to Palette and Entity panels.
  - [x] R13.2: Implement sprite tagging system for large projects.
- [x] **Task R14: Worker-Based Export Pipeline**
  - [x] R14.1: Offload ZIP generation to a Web Worker.
  - [x] R14.2: Implement export progress UI.
- [x] **Task R15: Sub-pixel Render Cleanup**
  - [x] R15.1: Fix "Tile Bleeding" via pixel-aligned camera rounding.

## 🏗️ Phase 7: Professional Tech Review Remediation (Post-Audit)
- [x] **Task R20: State & Persistence Hardening**
  - [x] **R20.1: Integrity Verification:** Implement SHA-256 hash verification for IndexedDB project saves.
  - [x] **R20.2: Offscreen Rendering:** Implement `OffscreenCanvas` Worker for editor rendering.
  - [x] **R20.3: Memory Management:** Finalize `SpriteManager` with automatic Blob URL revocation and memory tracking.
    - *Solution:* Implement a ref-counting system for `dataUrl` objects; call `URL.revokeObjectURL` immediately when a sprite's ref-count hits zero.
- [x] **Task R21: Advanced Engine Parity**
  - [x] **R21.1: Advanced Collision:** Implement SAT (Separating Axis Theorem) in `PhysicsCore` for complex shapes and Epsilon padding.
  - [x] **R21.2: Lua Audio ADSR:** Build ADSR oscillator synthesis in Lua runtime (`sounds.lua`).
  - [x] **R21.3: Infinite Tiling:** Add "Infinite Tiling" property to background parallax layers.
    - *Solution:* Use `modulo` operator on camera coordinates within the `Renderer` and `map.lua` draw loops: `drawX = (camX * scrollX) % (layerWidth)`.
- [x] **Task R22: Studio Workflow Enhancements**
  - [x] **R22.1: Pro Piano Roll:** Expand Piano Roll with marquee selection, snap-to-grid, and note copy-paste.
  - [x] **R22.2: Visual Scripting:** Add "Behavior Logic" nodes (Math/Variables) to the Narrative/Logic graph.
  - [x] **R22.3: Global Search:** Implement Global Fuzzy Search across all project assets in Command Palette.
- [x] **Task R23: UX & Mobile Finalization**
  - [x] R23.1: Full Service Worker (PWA) implementation for offline stability.
  - [x] R23.2: Implement custom tool-wheel configuration UI for mobile users.
  - [x] R23.3: Theme Engine Integration - allow custom color themes for editor and exported runtime.

## 🏗️ Phase 8: Architectural & Logic Remediation (Debt & Stubs)
- [x] **Task R24: Interaction Logic Refactoring**
  - [x] **R24.1: Unified Selection:** Fix Z-Sorting Click logic in `canvas-editor.js`.
  - [x] **R24.2: Event Bus Optimization:** Throttling high-frequency viewport events.
  - [x] **R24.3: Preact Integration:** Complete the removal of manual `getElementById` calls in `app.js`.
    - *Solution:* Move global shortcut listeners and modal logic into the `EditorShell` component using `useEffect`. [COMPLETED]
- [x] **Task R25: Logic & Math Stubs**
  - [x] **R25.1: Circular Collisions:** Implement Circle-to-Circle and Rect-to-Circle hit-testing in `PhysicsCore`.
  - [x] **R25.2: Pathfinding API:** Implement basic A* pathfinding for enemy AI.
    - *Solution:* Create `utils/navigation.js` using the solid-tile map as a navigation grid; provide `getPath(start, end)` helper.
  - [x] **R25.3: Adaptive Atlasing:** Implement atlas splitting when project size exceeds 4096px.
    - *Solution:* Logic in `export-worker.js` to create `atlas_1.png`, `atlas_2.png` etc., and update the mapping to include a texture index. [COMPLETED]

## 🛠️ Phase 9: Professional Engine Finalization
- [x] **Task R26: Advanced Animation & Logic Tooling**
  - [x] **R26.1: Animation Timeline Editor:** Implement a visual frame-sequence editor in the Tile Properties panel with reordering and per-frame deletion.
  - [x] **R26.2: Logic Expression Evaluator:** Update narrative nodes to support basic string-based logic expressions.
  - [x] **R26.3: Unified Physics Runtime:** Ensure exported HTML/Lua runtimes use the identical `PhysicsCore` (with slopes/circles) as the editor.

## 🏗️ Phase 10: Technical Review Remediation (High Priority)
- [x] **Task R27: UI Architecture Consolidation**
  - [x] **R27.1: Preact Portal Modals:** Replace legacy `document.createElement` modal logic with Preact `createPortal` components to unify the UI lifecycle and theme inheritance.
  - [x] **R27.2: Hybrid DOM Cleanup:** Refactor `palette.js` reslicing and terrain editors into pure Preact components.
- [x] **Task R28: Storage & State Integrity**
  - [x] **R28.1: Transaction Queueing:** Refactor `storage.js` to use a singleton transaction queue for IndexedDB, ensuring that rapid autosaves do not collide or corrupt the database.
  - [x] **R28.2: Physics Standardization:** Sync `EPSILON` values (to 0.0001) and rounding logic between `physics-core.js` and `physics.lua` to eliminate jitter on sloped surfaces.
  - [x] **R28.3: History GC:** Implement a "Reference Cleaner" that periodicially audits `state.sprites` against the undo stack to revoke orphaned Blob URLs.

## 🚀 Phase 11: Engine Depth & AI
- [x] **Task R29: Intelligence & Behaviors**
  - [x] **R29.1: A* Navigation Agents:** Integrate `navigation.js` into enemy entity templates; add "Follow" and "Patrol" behaviors that calculate paths in real-time.
  - [x] **R29.2: Entity State Machines:** Create a state-to-animation registry (e.g., "walk" -> [tile1, tile2]) in entity properties.
- [x] **Task R30: Advanced Visuals & Prefabs**
  - [x] **R30.1: Layer Masking:** Implement "Mask" layer types using `destination-in` composite operations for lighting and fog effects.
  - [x] **R30.2: Prefab Library:** Implement a "Group as Prefab" feature to save clusters of tiles and entities for reuse across levels.
  - [x] **R30.3: Particle System:** Build a lightweight particle emitter entity for fire, smoke, and sparkles with a dedicated property editor.

## ✅ Recently Completed

## 💅 Phase 12: Studio Optimization & Suggestions
- [x] **Task R31: Performance Overhaul**
  - [x] **R31.1: SharedArrayBuffer Grid:** Transition the map data to a `SharedArrayBuffer` to eliminate serialization lag between the main thread and Rendering Worker.
  - [x] **R31.2: Event Bus Throttling:** Split high-frequency (mouse) and low-frequency (data) events into separate channels to reduce Preact re-render overhead.
- [x] **Task R32: Audio & Export Polish**
  - [x] **R32.1: Sampler Pro Tools:** Add looping, trimming, and volume normalization controls to the Sound tab sampler.
  - [x] **R32.2: Accurate Export Progress:** Update `export-worker.js` to report progress based on actual file counts and atlas packing completion.

## 🐛 Phase 13: Critical Bug Fixes (from Review.md Phase 12 Audit)
- [x] **Task R33: Dead Code Removal**
  - [x] **R33.1:** Delete `mapio.js` and `export-game.js` — legacy dead files that import non-existent modules.
  - [x] **R33.2:** Remove dead `ctx` references in `canvas-editor.js` (`drawTileOnCanvas`, `drawEntityIcon`, `drawNarrativeNode`, etc.) that survived the OffscreenCanvas migration and will throw `ReferenceError`.
- [x] **Task R34: Logic Bug Fixes**
  - [x] **R34.1:** Fix fish entity placement validation — tile IDs are UUIDs, not human-readable names, so water-type checking must use a registry of known water tile IDs.
  - [x] **R34.2:** Add `await` to `restorePartialSnapshot()` call inside `undo()` and `redo()` — async MIDI restoration silently fails without it.
  - [x] **R34.3:** Fix atlas packing off-by-one error in `export-worker.js` — tiles at row boundaries get mapped to wrong atlas index.
  - [x] **R34.4:** Fix fly enemy type check in exported `engine.js`: use `e.props?.pattern === 'fly'` instead of `e.type === 'fly'`.
  - [x] **R34.5:** Add `import { setStatus }` to `sound-panel.js` to fix silent `ReferenceError` on sound deletion status message.
  - [x] **R34.6:** Include `entityAnimations` in the exported `map.json` written by `export-worker.js`.
  - [x] **R34.7:** Remove `allow-same-origin` from preview iframe sandbox — combined with `allow-scripts` it creates a security hole.
- [x] **Task R35: Export Template Quality**
  - [x] **R35.1:** Fix `drawText()` in exported `renderer.js` to render alphabetic HUD label characters — "SCORE" prefix never renders.
  - [x] **R35.2:** Fix Lua export `tileQuads` to use actual atlas dimensions not hardcoded `4096, 4096`.
  - [x] **R35.3:** Implement timer narrative node delay in exported `narrative.js` using `setTimeout`.
  - [x] **R35.4:** Add missing enemy behavior variants to exported `entities.lua` (fly sinewave, ladybug hop, fish attack).
  - [x] **R35.5:** Fix `switchLevel()` in exported `engine.js` to reinitialize camera and level variables on level transition.
- [x] **Task R36: Partial Implementation Completions**
  - [x] **R36.1:** Wire `navigation.js` A* pathfinding into `updateEnemies()` for patrol/follow behavior patterns.
  - [x] **R36.2:** Route sound and MIDI mutations through `commit()` for undo/redo history tracking.
  - [x] **R36.3:** Add velocity lane UI to Piano Roll component.
  - [x] **R36.4:** Add default terrain auto-tile mappings for each terrain type to avoid requiring full manual configuration.
  - [x] **R36.5:** Implement Particle Emitter entity type with editor UI and runtime support.
- [x] **Task R37: Refactoring & Architecture**
  - [x] **R37.1:** Refactor `sound-panel.js` from raw `innerHTML` to a full Preact component.
  - [x] **R37.2:** Extract exported JS runtime templates from `exporter.js` inline strings to separate files in `export/templates/`.
  - [x] **R37.3:** Implement delta diffing for map-to-rendering-worker communication to reduce serialization overhead.
  - [x] **R37.4:** Guard `palette.js` animation interval to only run when tile animations are registered.
  - [x] **R37.5:** Replace A* `Set` linear scan with a min-heap priority queue in `navigation.js` for O(log n) performance.
- [x] **Task R38: Keyboard Shortcut Documentation Update**
  - [x] **R38.1:** Add Pan tool (P key) and Arrow key panning to the keyboard shortcuts modal in `shell.js`.

## 📊 Phase 15: Data-Driven Configuration (Remediation)
- [x] **Task R76: Character Config YAML**
  - Implement astronaut physics configuration in `character-configs.yaml`.
  - Wire YAML parser in `assets.js` to populate `state.characterConfigs`.
- [x] **Task R77: Advanced Enemy Behavior Schema**
  - Update `enemy-behaviors.yaml` with chase, swim, and physics properties.
  - Implement unified loading in `assets.js`.
- [x] **Task R78: Exported Enemy State Animation Fix**
  - Add `baseTileId` to entity objects in `engine.js.tpl` to prevent prefix-matching recursion errors during mutation.
  - Ensure `animTimer` and `state` updates are consistently applied across all enemy behavior branches (Standard, Aquatic, and Scripted).
  - Verify `resolveEntityTileId` correctly maps `entityAnimations` frame sequences for non-player entities at runtime.
- [x] **Task R98: Collectible & Goal Animations**
  - Update `spritesheet-powerups-default.yaml` and `spritesheet-goalposts-default.yaml` with `@parent`, `@state`, and `@frame` properties for coins and flags.
  - Modify `utils/assets.js` to automatically register these sequences in `state.entityAnimations` by supporting an explicit `@parent` field.
  - Update `engine.js.tpl` to handle `animTimer` and tile resolution for items and goalposts, enabling animations in preview and game exports.

## 🛠️ Phase 16: Roadmap & Suggestion Remediation
- [x] **Task R79: Typed Array Migration (PI-014 / R15-1)**
  - Implemented Int32Array layer data conversion in deserializeMap.
  - Updated TILE_DRAW, TILE_ERASE, and all tile operations to work with Int32Array.
- [x] **Task R80: State Immutability & Audit (TD-015 / R15-2)**
  - Refactored ProjectPanel.js and SoundPanel.js to route all state mutations through commit().
  - Implemented immutable Proxy wrapper for dev-mode warning on direct mutation.
- [x] **Task R81: Robust Binary Checksumming (LF-013 / TD-017 / R15-3)**
  - Enhanced checksum to hash actual Blob binary data using SHA-256.
  - Combined JSON structure hash with binary blob hashes for full integrity.
- [x] **Task R82: Global SharedArrayBuffer (PI-013 / R15-4)**
  - Expanded SAB synchronization to ALL visible tile layers, not just the active one.
  - Updated rendering-worker with per-layer SAB grid support.
- [x] **Task R83: Unified AI Pathfinding (PI-015 / R15-5)**
  - Removed the inline A* implementation in `engine.js.tpl`.
  - Bundle `utils/navigation.js` into the export ZIP and import it directly into the runtime `Engine` class for 1:1 logic parity.
  - [x] **Duplicate R83 entry removed (was duplicated on line 253, now consolidated)**
- [x] **Task R87: Runtime Variable Debugger (R15-9)**
  - Build a collapsible "Watch" panel in the exported game runtime (visible only in debug builds) to monitor `state.variables` in real-time.

## 🧹 Phase 17: Technical Debt & Known Issue Remediation
- [x] **Task R88: Event-Driven Panning (TD-016)**
  - Route canvas arrow-key and shift-arrow panning through a `VIEWPORT_PAN` commit.
  - This ensures panning is tracked in the action history and synced correctly across all UI components.
- [x] **Task R89: Responsive Viewport Guard (TD-018)**
  - Replace the `requestAnimationFrame` retry logic in `handleZoomFit` with a `ResizeObserver` attached to the `#canvas-viewport` element.
- [x] **Task R90: Sparse Delta History (LF-015)**
  - Refactor `TILE_DRAW` history to store only the modified `{tx, ty, prevId, newId}` instead of cloning the entire map row or layer.
- [x] **Task R91: Extended Undo Support (MC-011)**
  - Add `VARIABLE_UPDATE` and `HUD_CONFIG_UPDATE` action types to the history tracking system in `state.js`.
- [x] **Task R92: Custom JS Scripting (MC-012)**
  - Added `script` property to entities and narrative nodes in Properties panel.
  - Implemented sandboxed Function runner in engine.js.tpl for custom entity/narrative logic.
- [x] **Task R93: Jump-Aware Navigation (ST-001)**
  - Updated `Navigation.js` to support jump arcs with maxJumpHeight/maxJumpDistance parameters for grounded enemies.
- [x] **Task R94: Smart Config Generator (ST-002)**
  - Verified: `.htaccess` and `_headers` are already generated and included in the ZIP export.
  - Build functions `buildHtaccess()` and `buildCloudflareHeaders()` are present in `exporter.js`.
- [x] **Task R95: Z-Depth Stability (KI-013)**
  - Modify entity sorting to use a secondary sort key (unique ID) for entities at the identical Y-coordinate to prevent frame-to-frame flicker.
- [x] **Task R96: Android Touch Polish (KI-014)**
  - Add `touch-action: none` to the main canvas and use `e.preventDefault()` consistently to block OS-level swipe-to-navigate gestures during pinch-zoom.
- [x] **Task R97: Redundant Autosave Fix (KI-017)**
  - Implement a `hasUserChanges` flag in `state.js` that is set to `false` during bootstrap and `true` only after the first manual user `commit()`.
  - Check this flag in `autosave.js` before performing any storage writes.
- [x] **Task R99: Worker Sync & Import Fix (KI-018)**
  - Implement `forceFullResync()` in `canvas-editor.js` to clear worker caches and await sprite loading.
  - Wire `forceFullResync()` into all project import and restoration paths (IDB Load, File Import, Autosave Restore).
- [x] **Task R111: Preview Loader Fix**
  - Fixed a syntax error in `renderer.js.tpl` where player rendering logic was incorrectly placed outside the entity loop.
  - Added error handling to preview initialization in `exporter.js` to ensure descriptive error messages if startup fails.

## 🎬 Phase 18: Attract Mode & Branding (Remediation)
- [x] **Task R100: Input Recording & Playback (Attract Mode)**
  - Implemented `RecordingManager` class in `engine.js.tpl` that captures timestamped input states.
  - Added `attractMode` flag support for replaying recorded inputs.
- [x] **Task R101: Pixel Font Integration & YAML Config**
  - Created `pixel-fonts.yaml` defining Press Start 2P, Pixelify Sans, and VT323.
  - Added "Select Font" dropdown in Start Screen Builder.
- [x] **Task R102: WYSIWYG Start Screen Builder**
  - Added Start Screen tab to Editor Shell with title, bg color, font, and "Press Start" toggle.
  - Config stored in `state.startScreenConfig`.

## 🐛 Phase 20: Wrap Entity Ghost & MIME Type Fixes

### RW-01/RW-02: Wrap Entity Ghost Clip & Teleport Threshold Fix
**Root Cause:** Three bugs in the wrap entity system:

1. **`engine.js.tpl` `checkWraps` teleport threshold (line 1738):**
   - The wcx formula was `(wrap.x + (dx < 0 ? 1 : -1)) * ts` — for dx > 0 (target RIGHT, entity exits RIGHT), this placed the teleport line at `(wrap.x - 1) * ts`, one cell LEFT of the portal. The entity had to walk a full extra cell before teleporting.
   - The crossing direction checks were also inverted: `crossedRight` was used for leftbound entities and `crossedLeft` for rightbound entities.
   - **Fix:** Changed wcx to `(wrap.x + (dx < 0 ? 1 : 0)) * ts` — teleport triggers at the ENTRY edge of the portal (the edge the entity entered from). For left-exit (dx < 0, entity enters from RIGHT), teleport at portal's RIGHT edge `(wrap.x + 1) * ts`, placing the entity at target's RIGHT edge `(target.x + 1) * ts` after teleport. For right-exit (dx > 0, entity enters from LEFT), teleport at portal's LEFT edge `wrap.x * ts`, placing the entity at target's LEFT edge `target.x * ts` after teleport. The crossing checks were also fixed: `crossedLeft` checks RIGHT→LEFT crossing for left-exit, `crossedRight` checks LEFT→RIGHT crossing for right-exit.

2. **`renderer.js.tpl` ghost clip regions (line 229-239):**
   - The ghost clip regions were inverted: for dx < 0 (target LEFT, entity exits LEFT), the ghost was clipped RIGHT of the translated divider instead of LEFT. For dx > 0 (target RIGHT, entity exits RIGHT), the ghost was clipped LEFT instead of RIGHT.
   - This caused the ghost to appear 1 cell too far in the direction of travel (leftbound ghosts 1 cell too far left, rightbound ghosts 1 cell too far right).
   - **Fix:** Swapped the ghost clip regions — LEFT of divider for left-exit, RIGHT of divider for right-exit. Same fix applied to vertical wraps (ABOVE/BELOW).


### `_headers` MIME Type Fix (404 Root Cause)
**Root Cause:** The `_headers` file had a catch-all `/*` rule with `Content-Type: text/html; charset=utf-8`. This overrode the server's Content-Type for ALL files, causing `.js` files to be served as `text/html`. The browser refused to load these as JavaScript (MIME type mismatch), producing errors that appeared as 404s. The `*.js` override rules were also using invalid path patterns (missing leading `/`).

**Fix:** Removed the catch-all `/*` Content-Type override. Added proper `/*.js` and `/*/*.js` rules (with correct path patterns) for each file type, keeping the charset and correct Content-Type. The primary missing asset was effectively every `.js` file — they were being served as HTML.


### Portal/Wrap System Correctness & Save FIDELITY
**Fix:** Refactored wrap detection to use exit-detection by tracking start-of-frame positions. Teleportation now occurs when the center of the entity crosses the outer boundary of the portal in the travel direction, eliminating the need to reverse direction. Added gravity and collision suppression while entities are inside portal/target overlap zones. Fixed .psproj serialization to correctly capture MIDI data arrays and support legacy level-only formats.


### UI Selection Hardening
**Fix:** Added explicit `-webkit-user-select: none; user-select: none;` to all UI container elements (`#header`, `#toolbox`, `#right-panel`, `#statusbar`, `#canvas-controls`, `#mobile-nav`, `#workspace`, `#viewport-wrap`, `#canvas-viewport`, `#layers-panel`, `#palette-panel`, `#properties-panel`, `#modal-overlay`, `#modal-box`). Preserved `user-select: text` on `input`, `textarea`, and `[contenteditable="true"]` for text input controls. `select` elements get `user-select: none` (the dropdown options are browser-controlled).


### Favicon 404 Fix
**Root Cause:** The browser auto-requests `favicon.ico` on page load. No such file existed in the project, causing a 404. Added `<link rel="icon" href="icon-192.png">` to `index.html` to point to the existing app icon, preventing the browser's default favicon.ico request.


## 🧱 Phase 19: Advanced Interactive Entities (Remediation)
- [x] **Task R103: Dynamic Switch-Toggle Blocks**
  - Created `switch-blocks.yaml` mapping Red, Yellow, Blue, Green to Dashed/Solid tile IDs.
  - Added `switch_block_[color]` entities to `entities-panel.js` as logic type entities.
  - Existing Switch (activator) entities already present in entity definitions.
  - Engine toggle logic: switches set `this.flags[`switch_${color}`]=true` on player collision.
  - Dashed blocks become solid when flag is set.

## 🏗️ Phase 14: Comprehensive Review.md Remediation (All Remaining Issues)

### TD-001 / KI-006: Dead Legacy Files

### TD-003 / R37.1: Refactor `sound-panel.js` to Preact

### TD-004 / KI-005 / LF-001: Dead `ctx` References in `canvas-editor.js`

### TD-005 / KI-008: Undo/Redo Missing for Entities, Narrative, Variables

### TD-006 / R37.2: Extract Inline Export Template Strings

### TD-007 / R37.4: Guard Palette Animation Interval

### TD-008 / R37.3: Delta Diffing for Worker Communication

### TD-009 / R37.5: A* Priority Queue Optimization

### TD-010 / LF-002: Async Undo/Redo Fix

### TD-011: Deduplicate Export Bitmap Extraction

### TD-013: MIDI Serialization Binary Path Fix

### LF-003: Worker Chunk Invalidation Optimization

### LF-004: `loadDefaultAssets` Save-Lock Bypass

### LF-005: Direction Flip Consistency

### LF-006 / LF-007 / KI-004: Fish Placement Water Validation

### LF-009 / KI-007: Atlas Packing Off-by-One Fix

### LF-010: `handleZoomFit` Zero-Size Guard

### LF-011: Tiling Layer Chunk Cache

### KI-010 / R35.1: Fix HUD `drawText` Alphabetic Characters

### KI-011 / R35.2: Fix Lua Atlas Quad Dimensions

### KI-012: Preview iframe Security Fix

### MC-001 / R34.6: Include `entityAnimations` in Export Worker

### MC-002 / R34.4: Fix Fly Enemy Pattern Check

### MC-003 / R35.5: Fix `switchLevel` Re-initialization

### MC-005 / R35.3: Implement Timer Narrative Node

### PI-001 / R29.1: Wire A* into Enemy Patrol

### PI-008 / R36.3: Piano Roll Velocity Lane

### PI-011 / R36.2: Sound/MIDI Undo Tracking

### R28.1: IndexedDB Transaction Queue

### R28.2: Physics Epsilon Standardization

### R28.3: Undo Stack Blob URL Cleanup

### Architecture: `state.js` Immutability Improvements

### Architecture: `app.js` Coupling Reduction

### Security: `NarrativeManager.evaluateExpression()` Hardening

### Security: Sprite Import Validation

### Performance: `rendering-worker.js` Animation Optimization

### Performance: `exportAsZip` Main Thread Blocking

## 🏗️ Phase 6: Professional Remediation (Post-Review)
- [x] **Task R16: State & Integrity Hardening**
  - [x] R16.1: Implement JSON Patching (RFC 6902) in `state.commit` to reduce snapshot memory usage.
  - [x] R16.2: Implement Save-Locking and "Write-Ahead" verification for IndexedDB to prevent corruption.
  - [x] R16.3: Implement `SpriteManager` with ref-counting to garbage collect unused Blob URLs.
- [x] **Task R17: Engine Feature Parity (Lua/HTML)**
  - [x] R17.1: Port advanced `physics-core.js` (slopes/circles) to `map.lua`.
  - [x] R17.2: Port Narrative Manager and Parallax translation loops to LUA runtime.
  - [x] R17.3: Implement ADSR Envelope simulator in `sounds.lua` to match Web Audio synthesis.
- [x] **Task R18: Advanced Creative Tooling**
  - [x] R18.1: Implement 47-tile Terrain Bitmasking (Auto-tiling) brush.
  - [x] R18.2: Build a Preact-based MIDI Piano Roll editor in the Music tab.
  - [x] R18.3: Implement Behavior Graphs (Visual Scripting) for entity logic.
- [x] **Task R19: Mobile & PWA Optimization**
  - [x] R19.1: Implement PWA Service Worker and manifest for offline editing.
  - [x] R19.2: Add "Tool Wheel" and Long-Press gestures for mobile canvas interaction.
  - [x] R19.3: Add "Unified Command Palette" (Ctrl+K) for global search and actions. 
## 📁 Phase 21: Project File Import/Export (PIE)
- [x] **Task PIE-01: `.psproj` File Export**
  - Implemented `downloadProjectAsPsproj()` in ProjectPanel with file download dialog.
  - Uses `serializeMap(false)` to convert data URLs to base64 for portable files.
  - Downloads as `{projectName}.psproj` with size display.
- [x] **Task PIE-02: `.psproj` / `.json` File Import**
  - File picker accepts `.psproj` and `.json` files in Project panel.
  - Validates file structure (requires `project`, `sprites` fields).
  - Calls `deserializeMap()` with dirty state confirmation.
- [x] **Task PIE-03: Drag-and-Drop Import**
  - Drop zone overlay with visual feedback in ProjectPanel.
  - `dragover`/`dragenter`/`dragleave`/`drop` handlers with validation.
  - Uses same import pipeline as PIE-02.
- [x] **Task PIE-04: Cross-Project Level Import**
  - "Import Levels" file picker in Level Library section.
  - Extracts levels and presents selection dialog.
  - ID collision remapping with `nextId()` for all entities/layers/nodes.
- [x] **Task PIE-05: Export Progress UX**
  - `ExportProgressDialog` component with progress bar and status text.
  - Stage labels and completion notification.
  - Error handling with user-facing messages.

## 🚫 Phase 22: Non-Selectable UI for Preview & Export (NS)
- [x] **Task NS-01: Preview Modal Non-Selectable**
  - PreviewModal container has `user-select: none` on chrome, iframe has `user-select: auto`.
- [x] **Task NS-02: Export Dialog Non-Selectable**
  - ExportProgressDialog container has `user-select: none`.
- [x] **Task NS-03: Exported Game HTML Non-Selectable**
  - buildHTMLGame includes `* { user-select: none }` and canvas has `touch-action: none`.
- [x] **Task NS-04: Canvas Viewport Non-Selectable**
  - styles.css has `user-select: none` and `touch-action: none` on viewport elements.
- [x] **Task NS-05: Mobile Nav & Toolbar Non-Selectable**
  - Body has `user-select: none`; mobile nav inherits this. Input/textarea/text fields preserve selection.

## 🔮 Enhancement Opportunities (from Review.md Final Audit)

### E1: SharedArrayBuffer Cross-Browser Fallback Architecture
- [x] **Task E1a (postMessage fallback path):** Implement a `SharedBuffer` abstraction layer in `rendering-worker.js` that detects SAB availability at runtime. When `SharedArrayBuffer` is unavailable (Safari without COOP/COEP headers), fall back to `postMessage`-based tile grid synchronization. The abstraction must expose the same `getTileId(layer, tx, ty) / setTileId(layer, tx, ty, id)` interface regardless of the transport. The `postMessage` path should use a structured clone of only the changed layer data (delta sync).
- [x] **Task E1b (Atomics.waitAsync fast path):** Add an `Atomics.waitAsync`-based synchronization path for Safari 16.4+ with COOP/COEP headers, including the `{ async: true, value: Promise }` return shape.
- [x] **Task E1c (COOP/COEP Chrome-optimized path):** Restore the synchronous `Atomics.wait` path as the default for Chrome/Chromium with COOP/COEP headers, with a bounded wait so metadata messages still reach the worker.
- [x] **Task E1d (Runtime detection & fallback chain):** Detect and log the transport mode in `canvas-editor.js` before worker initialization, passing it to the worker as part of the `init` message.
- [x] **Task E1e (COOP/COEP headers for production):** Keep `_headers` configured with the required COOP/COEP headers and document the postMessage fallback for hosts without cross-origin isolation.

### E4: Export Switch Block Engine Logic
- [x] **Task E4:** Implement switch-block toggle rendering in `engine.js.tpl` — when `this.flags['switch_red']` is true, switch blocks with matching color should change from dashed to solid tile rendering and enable collision.

### E11: Test Infrastructure
- [x] **Task E11:** Set up vitest testing framework. Add unit tests for:
  - PhysicsCore.rectsOverlap / obbOverlap
  - Navigation.getPath (standard + jump-aware)
  - state.commit() undo/redo cycle
  - storage._calculateChecksum integrity
  - serializeMap/deserializeMap round-trip fidelity

### E12: Error Boundaries
- [x] **Task E12:** Wrap each major Preact panel component (SoundPanel, ProjectPanel, MidiPanelApp, Palette, EntitiesPanel) in an error boundary that catches render errors and shows a fallback UI with a retry button.

### E9/E10: Accessibility
- [x] **Task E9:** Add `aria-label` attributes to all icon-only buttons throughout the editor (toolbar, header buttons, layer controls).
- [x] **Task E10:** Implement focus trapping in modal overlays (`#modal-overlay`) and command palette to prevent tab-escape to background elements.

### E16: MIDI Restoration Caching
- [x] **Task E16:** Cache the `@tonejs/midi` Midi class to avoid dynamic re-import on every undo/redo MIDI data restoration.

### E17: Autosave Debounce
- [x] **Task E17:** Add a 2-second debounce timer to autosave to reduce storage writes during rapid tile drawing.

### E6: Particle Preview
- [x] **Task E6:** Add an inline `<canvas>` preview in the particle emitter properties panel showing real-time particle emission with current config values.

## 🏗️ Phase 24: Future Enhancement Opportunities (from Review.md Phase 23)
- [x] **Task E2:** Add one-time migration banner + `localStorage` version bump for legacy `string[][]` layer format conversion.
- [x] **Task E3:** Implement activity scoring for adaptive render worker static scene detection (viewport movement, selection, tile edits, and asset updates).
- [x] **Task E5:** Add Record/Stop/Play buttons to the Preview toolbar for Attract Mode capture/playback management.
- [x] **Task E7:** Implement HTML5 drag-and-drop reordering in the Layers panel.
- [~] **Task E8:** Extract all UI hardcoded strings into locale JSON files for internationalization (i18n).
  - Added `utils/i18n.js`, `locales/en.json`, locale-change events, and migrated the shell navigation plus Project tab/gallery/collaboration labels.
  - Remaining work: migrate the many legacy strings in the specialized editor panels.
  - Review cycle 7: R17-08 (see Review.md section 17).
- [x] **Task E13:** Guard SpriteManager verbose logging behind `__DEV__` flag to reduce console noise.
- [~] **Task E14:** Add `// @ts-check` JSDoc annotations and gradually migrate to TypeScript.
  - Added `jsconfig.json` and enabled `// @ts-check` on the core event, storage, navigation, and physics modules as the first migration slice.
  - Remaining work: resolve/check annotations across the UI and exporter modules before enabling project-wide checking.
- [x] **Task E15:** Refactor to eliminate the duplicate atlas-packing code path in `previewGame()` and self-contained exports.
- [x] **Task E18:** Implement worker pool with task distribution for rendering on extremely large maps.
  - Added a bounded two-worker render-task pool for maps at or above 40,000 cells.
  - Pool workers plan chunk tile draw instructions while the existing OffscreenCanvas worker retains sprite bitmaps and provides a synchronous fallback.
- [x] **Task E19:** Add Lua minification step to the export pipeline to reduce bundle size.
  - Added a quote-aware Lua minifier and apply it to generated runtime Lua files after atlas packing.
  - Fixed Lua export ordering so `map.lua` receives the final atlas filenames, mapping, and dimensions.
- [x] **Task E20:** Route `THEME_UPDATE` and start screen config mutations through `commit()` for undo history tracking.
- [x] **Task E21:** Explore websim multiplayer API for real-time collaborative level editing.
  - Added opt-in `utils/collaboration.js` using `WebsimSocket` room snapshots and per-client presence.
  - Project tab can connect/disconnect, publish debounced project snapshots, apply remote snapshots, and show collaborator count.
  - Gracefully reports unavailable hosts where the Websim multiplayer runtime is absent.
- [x] **Task E22:** Add a template gallery that loads default `.psproj` files for new projects.
  - Added a cached template catalog plus Starter Platform, Wide Platform, and Empty Sandbox `.psproj` templates.
  - Project tab loads templates, normalizes compact empty layers, imports them through the normal deserializer, and reloads default assets.

## 🚀 Phase 26: Enhancement Opportunities (from Review.md N20-N24)
- [x] **Task N20: Export Palette Baking** - Bake palette transformations into export atlas generation so exported games use the same palette as the editor.
  - Atlas extraction now prefers the palette-manager's `_paletteImg` when present, while serialized project assets continue to use `_paletteApplied`.
- [x] **Task N21: Export Overworld Map** - Wire the overworld map data into the exported game engine as a level-select screen with progression.
  - Persisted `state.overworld`, included it in project/export data, included map-pack tiles in atlas collection, and added an exported keyboard/touch level-select screen.
- [x] **Task N22: Dedicated Bomb Sprite** - Replace canvas-drawn bombs with dedicated bomb tile sprites loaded from spritesheet.
  - Verified the existing `bomb`/`bomb_active` power-up tiles are loaded and always included in export atlas collection; exported bomb entities use those dedicated tiles.
- [x] **Task N23: Smooth Ladder Animation** - Add smooth ladder extension animation frames with per-frame sprite updates.
  - Export renderer now clips the fractional next rung while `_ladderHeight` grows, avoiding whole-tile snapping.
- [x] **Task N24: Hill Bully Edge Detection** - Add proper edge detection and terrain-constrained movement for Hill Bully to prevent walking off platforms.
  - Hill Bully checks both leading-foot support cells and reverses at terrain edges before applying horizontal movement.

## 🎮 Phase 25: New Entity & Feature Implementation
- [x] **Task N1: Player Renaming** - Renamed Pink→Oodi, Purple→Oobi, Yellow→Ooli, Green→Oopi, Beige→Oozi with label format "[color] player ([name])".
- [x] **Task N2: Grey Brick Spike + Chain** - Added 4-directional falling brick with spike and chain trail entity. Screen shakes on impact, kills enemies on hit.
- [x] **Task N3: Lava Fireball** - Added fireball entity that jumps out of lava with 4-frame rotation animation. Damages player on contact.
- [x] **Task N4: Grey Brick with Circling Fireball** - Added solid grey brick with orbiting fireball entity. Fireball damages player on touch.
- [x] **Task N5: Ladder from Yellow Item Block** - Added yellow block that extends a climbable ladder (ladder_top + ladder_middle rungs). Configurable height.
- [x] **Task N6: Invisible Player Warp** - Added entity that warps player to a specified level on touch.
- [x] **Task N7: Paired Invisible Warp** - Added paired warp entity that teleports player to its paired counterpart within the same level.
- [x] **Task N8: Falling Grey Block** - Added block that falls when player is nearby, turns to rock on impact, damages player, shakes screen, kills nearby enemies.
- [x] **Task N9: Mouse Bomb-Laying** - Added configurable bomb-laying for mouse entities. Bombs explode after 1s, shake screen, damage non-mouse enemies and players. Configurable collectible drop.
- [x] **Task N10: Grey Brick Block** - Destroyable block (bomb or bottom hit). Spawns brick_grey particles on destruction.
- [x] **Task N11: Brown Brick Block** - Destroyable block (bomb or bottom hit). Spawns brick_brown particles on destruction.
- [x] **Task N12: Brown Plank Crate** - Destroyable crate, may contain configurable collectible. Spawns particles on destruction.
- [x] **Task N13: Brown Planks Crate** - Destroyable crate, may contain configurable collectible. Spawns particles on destruction.
- [x] **Task N14: Brown Crate** - Destroyable crate, may contain configurable collectible. Spawns particles on destruction.
- [x] **Task N15: Brown Warning Crate** - Destroyable crate, may contain configurable enemy. Spawns particles on destruction.
- [x] **Task N16: Player Bomb Placement** - Hold action button to place a bomb. Bombs explode after 1s. Destroys adjacent blocks/crates.
- [x] **Task N17: Hill Bully Enemy** - Chases player horizontally, grows taller when player is above, uses hill_top/hill_top_smile sprites with hill body segments.
- [x] **Task N18: Sprite Palette System** - Added palette options: Pico-8, C64, Monochrome Periwinkle, 1-bit B/W, CGA, Warm Grey, Cool Grey, Monochrome Green, Custom 8/16 color. Dither modes: Bayer 8x8, Bayer 4x4, Floyd-Steinberg, None.
- [x] **Task N19: Overworld Map** - Added optional overworld map with nodes, connections, level warps, lock/unlock states, and progression system. Uses mapPack_spritesheet.png. Config via spritesheet_mapPack.yaml.

## 🧭 Phase 27: Next-Cycle Product Enhancements, Correctness, and Overworld Parity

> This roadmap is intentionally appended after the completed/partial task history. Every item below is new work and remains unchecked until implemented and verified.

### 27A. Best Coding Tasks to Enhance, Improve, and Upgrade the App

- [x] **Task A27.1 — Unified Editor Document Model** *(High)*
  - Define a shared `EditorDocument` interface for regular levels and the overworld so panels, autosave, undo/redo, import/export, and collaboration operate on the same lifecycle.
  - Add document adapters instead of duplicating map/overworld-specific serialization and mutation logic.
  - **Acceptance:** switching between a level and overworld does not require special-case persistence code, and both document types can be saved, restored, duplicated, and versioned through the same API.
  - **Solution (2026-08-13):** The shared `normalizeDocument`,
    `normalizeLayer`, serialization, resize, import, restore, and validation
    pipeline now serves both `level` and `overworld` documents. Added an
    `EditorDocument` JSDoc contract to make the common shape explicit.

- [~] **Task A27.2 — Command Palette and Action Registry Completion** *(High)*
  - Register every editor action (new level, new overworld, resize, fill, layer operations, node operations, export, template load, collaboration) in one searchable command registry.
  - Include keyboard shortcuts, action descriptions, disabled-state reasons, and recent-action history.
  - **Acceptance:** every visible primary action is discoverable through Ctrl/Cmd+K and invokes the same handler as its toolbar button.
  - **Progress (2026-08-13):** Repaired the shared command hooks used by the existing palette: New Map, Zoom to Fit, Export Game, and all view-tab buttons now expose the IDs/classes the palette invokes. Added null-safe control/view invocation, a reusable action registry with descriptions, view-opening commands, and live refresh on map/overworld/sprite changes. The overworld regression suite is also registered as a diagnostic action. Full registry coverage and disabled-state/shortcut metadata remain.

- [~] **Task A27.3 — Unified Asset Browser** *(High)*
  - Replace separate palette/entity/map-pack browsing paths with a searchable asset browser that supports sprite sheets, tiles, entities, map-pack tiles, sounds, MIDI, prefabs, and templates.
  - Add thumbnails, tags, source sheet, usage count, and “used by” references.
  - **Acceptance:** an asset can be located and selected from one browser regardless of whether it is used by a level or the overworld.
  - **Decision recorded (2026-08-13):** Taxonomy/order is
    Tiles → Terrain → Entities → MapPack → Sounds → MIDI → Prefabs →
    Templates. MapPack remains Overworld-only; the existing level
    Entities/Assets mobile panel remains the interim presentation.

- [~] **Task A27.4 — Palette and Theme Preview Parity** *(Medium)*
  - Apply the active palette/theme preview consistently to the editor canvas, overworld canvas, minimap, thumbnails, preview game, and exported atlas.
  - Add a visual “editor/export match” validation indicator.
  - **Acceptance:** a palette change produces the same pixels in the editor, preview, and exported game for representative tiles.
  - **Skipped for now (2026-08-13):** Pixel parity needs representative
    palette fixtures and an explicit policy for runtime palette transforms;
    current export baking and editor previews are preserved while that
    comparison contract remains unspecified.

- [x] **Task A27.5 — Project Diagnostics Center** *(High)*
  - Add a diagnostics panel that reports missing tile IDs, missing sprite sheets, invalid entity references, broken level links, duplicate IDs, unreachable overworld nodes, invalid terrain data, and export-incompatible assets.
  - Make each diagnostic clickable and focus the relevant editor object.
  - **Acceptance:** export can be blocked for fatal diagnostics and warnings can be reviewed before download.
  - **Solution (2026-08-13):** Added a Diagnostics View with HTML/Lua
    profile selection, document/overworld validation, export preflight results,
    clickable issue targets, and Overworld regression summaries. Export
    already blocks fatal preflight errors.

- [~] **Task A27.6 — Export Profiles and Validation** *(Medium)*
  - Add explicit HTML self-contained, HTML modular, and LÖVE export profiles with capability matrices.
  - Validate unsupported features before export and produce a report listing omitted or approximated behavior.
  - **Acceptance:** users receive a deterministic preflight result instead of discovering missing runtime behavior after deployment.
  - **Decision recorded (2026-08-13):** all three profiles are supported:
    self-contained HTML, modular HTML, and Lua/LÖVE, with shared preflight and
    profile-specific warnings.

- [~] **Task A27.7 — Autosave and Revision Timeline** *(Medium)*
  - Store named local revisions with timestamps, document type, map/overworld thumbnail, and change summary.
  - Add restore, compare, duplicate, and delete operations with retention limits.
  - **Acceptance:** a user can recover a prior level or overworld revision without replacing the whole project.
  - **Decision recorded (2026-08-13):** retain 30 revisions per project or
    256 MiB, whichever comes first; include required user binary assets with
    content-hash deduplication and exclude rebuildable thumbnails/caches.

- [~] **Task A27.8 — Performance Telemetry Overlay** *(Medium)*
  - Add an opt-in developer overlay for render time, worker queue depth, SAB/postMessage mode, chunk cache hit rate, memory estimates, autosave latency, and export stage timing.
  - **Acceptance:** large-map performance regressions can be diagnosed from the app without browser devtools.
  - **Decision recorded (2026-08-13):** editor telemetry is available to all
    app users; exported HTML/Lua telemetry is developer-only and disabled in
    normal builds.

- [~] **Task A27.9 — Large Project Virtualization** *(Medium)*
  - Virtualize palette/entity/template lists and lazily load thumbnails and large project sections.
  - Add cancellation for stale asset searches and export preparation.
  - **Acceptance:** opening a project with thousands of tiles/entities does not render all cards or decode all images up front.
  - **Decision recorded (2026-08-13):** activate list virtualization at 250
    cards, 32 MiB estimated decoded thumbnails, or 2,000 entities, whichever
    applies first. The Overworld grid remains independently scrollable.

- [~] **Task A27.10 — Collaboration Conflict UX** *(Medium)*
  - Replace last-write-wins project snapshots with operation IDs, per-document revisions, conflict detection, and a review/accept flow for remote changes.
  - Show collaborator cursors and selected objects with stable colors.
  - **Acceptance:** simultaneous edits to unrelated cells merge safely, while conflicting edits are visible and reversible.
  - **Progress (2026-08-13):** Existing collaboration now exposes Accept
    Remote / Keep Local behavior for dirty documents. Operation-level merge,
    collaborator cursors, and conflict highlights remain.

- [~] **Task A27.11 — Import/Export Compatibility Matrix** *(Low)*
  - Add fixtures for legacy `.json`, `.psproj`, autosave, typed-array, binary-asset, MIDI, and overworld formats.
  - Display the detected format/version and migration steps during import.
  - **Acceptance:** every supported historical format has a round-trip fixture and an explicit migration result.
  - **Decision recorded (2026-08-13):** the compatibility matrix covers
    legacy level-only JSON, legacy/root-level and current `.psproj`,
    IndexedDB autosave, string-grid/typed-array layers, binary/MIDI snapshots,
    and versioned `.owproj`; unknown formats are rejected.

- [~] **Task A27.12 — Accessibility and Input Mode Audit** *(High)*
  - Complete keyboard navigation, focus restoration, accessible names, live status announcements, reduced-motion support, high-contrast theme support, and screen-reader semantics across every panel.
  - **Acceptance:** the editor is operable without a pointer and automated accessibility checks report no critical violations.
  - **Progress (2026-08-13):** Added accessible labels, pressed/expanded
    states, SVG tool icons, keyboard-accessible palette cards, touch-safe
    panel scrolling, and collapsible Overworld sections. A full automated
    audit and remaining specialized-panel semantics still require dedicated
    tooling/fixtures.

### 27B. Best Coding Tasks to Correct or Fix Outstanding Issues and Incomplete Logic

- [~] **Task F27.1 — Route Overworld Mutations Through `commit()`** *(Critical)*
  - Status: source check finds no direct `state.overworld` mutation in `editor/overworld.js`; the only writes are inside `commit()` handlers in `editor/state.js` and load/normalize paths. Undo coverage is in `tests/overworld-history.mjs`. Outstanding: diagnostics coverage of each command and operation-level collaboration handling.
  - Add explicit overworld action types for tile edits, layer edits, node CRUD, connection CRUD, settings, and progression flags.
  - Remove direct `state.overworld` mutation from `overworld.js`.
  - **Acceptance:** every overworld mutation appears in undo/redo, collaboration, autosave, dirty-state tracking, and diagnostics.
  - **Evidence (2026-11-04, automated test):** `tests/overworld-contract.mjs` reads every `case 'OVERWORLD_*'` in `commit()` and fails unless each one has a contract case. For all 22 commands it checks a tracked commit bumps the revision, marks the document dirty, emits `overworld-changed` (with the action) and `map-changed`, and that undo restores the document exactly. Still open: diagnostics output per command, and operation-level collaboration (PR29.11).
  - **Evidence (2026-11-05, automated test):** `editor/state.js` keeps a bounded command log (`COMMIT_LOG_LIMIT = 200`) that `commit()` writes on every call: blocked commits, thrown errors, and tracked commits (action, tracked, coalesced, revision). `getCommitLog()` returns copies. `tests/overworld-contract.mjs` asserts each of the 22 `OVERWORLD_*` commands leaves a tracked entry with no error and a revision of at least 1, and that the log stays at or under 200 entries after 230 commits. Shown in the Diagnostics panel (2026-11-05, `editor/diagnostics-panel.js`): a collapsible **Command log** section lists the newest entries first (up to 200), each marked BLOCKED, FAILED, UNDO (tracked), or SYSTEM (untracked), with its revision and any merged coalesced edit. It refreshes on Run Diagnostics. The overworld contract tests cover the log. Browser check (2026-11-05, `?devcheck`): after Run Diagnostics the Command log renders `Command log (74 recent)` with SYSTEM and tracked rows; an Overworld add followed by undo shows `UNDO` on top of `OVERWORLD_NODE_ADD` with `rev 75 #75`, and no devcheck violations. Remaining: operation-level collaboration (PR29.11).
  - **Progress (2026-08-12):** Added explicit `OVERWORLD_*` commands for settings, sparse tile strokes, layers, nodes, connections, and progression. The overworld editor no longer mutates `state.overworld` directly; commands emit the shared map-change event used by autosave/collaboration. Diagnostics and remote operation-level conflict handling remain.
  - **Progress (2026-11-14, source audit):** every `state.overworld` write in `editor/overworld.js` goes through `commit()`; the remaining writes are inside `commit()` cases in `editor/state.js` and the trusted repair path (`repairProjectReferences`). One real defect fixed: the rectangle selection committed `OVERWORLD_UPDATE { selection }` as a tracked command, so selecting pushed an undo step, marked the project dirty, and undid the previous real edit on Undo. It is now an untracked commit. Evidence: `tests/overworld-selection.mjs` (selection leaves dirty state clean and Undo reverses the last real edit). `tests/overworld-contract.mjs` (23 commands) and `tests/overworld-history.mjs` still pass. Still open: PR29.11 operation-level collaboration, and the diagnostics coverage noted above.
  - Review cycle 7: R17-11 (see Review.md section 17).

- [x] **Task F27.2 — Capture Overworld in Partial and Delta History** *(Critical)*
  - Status (evidence: `tests/overworld-history.mjs`, which loads the real `editor/state.js` in Node): undo and redo each reverse and reapply a settings change, a node move, a connection add, and a grouped four-cell tile stroke; a later undo leaves an earlier node move in place. Sparse `overworld_tile_delta` / `overworld_tiles` snapshots are in use. Browser-level verification of the same flow is still pending.
  - Extend snapshot and reverse-patch logic to include overworld state without cloning the full project for every painted cell.
  - Add sparse overworld tile deltas and node/connection commands.
  - **Acceptance:** undo/redo can independently reverse a tile stroke, node move, connection change, and settings change.
  - **Progress (2026-08-12):** Added sparse `overworld_tile_delta` and `overworld_tiles` snapshots plus full overworld command snapshots. Tile painting is grouped into one undoable sparse stroke; node/layer/connection/settings commands are independently reversible.

- [~] **Task F27.3 — Fix Document Dirty-State Semantics** *(High)*
  - **Checkpoint (2026-11-06):** Autosave now shares one in-flight save, preserves dirty state for edits made during serialization/write, and reschedules a newer revision after success. tests/autosave-race.mjs proves this. Manual browser saves also use revision-aware dirty clearing. The full mutation-origin and browser prompt acceptance remain.
  - Distinguish bootstrap, remote, autosave-restore, template-load, and user mutations.
  - Ensure overworld-only edits set dirty state and successful saves clear it.
  - **Acceptance:** New Map, template load, import, close, and collaboration prompts reflect the actual unsaved document.
  - **Fixed (2026-11-05):** the `app.js` `map-changed` listener no longer writes `isDirty`; it only refreshes tile usage. Dirty state now comes from tracked `commit()` calls and the new `markUserEdit()` export. Prefab placement (`editor/prefab-panel.js` `placePrefab`) was the one user edit that relied on the listener; it now takes a `CANVAS_START` undo snapshot first, so placement is undoable, and calls `markUserEdit()`. Evidence: `tests/dirty-state.mjs`. Still open: verify New Map, template, and close prompts in a browser run, and the broader origin enum.
  - **Progress (2026-08-13):** User commits now mark dirty state, overworld commits flow through the same event, bootstrap/system overworld initialization is silent, autosave/import/template/remote restores carry explicit origins, and successful browser saves clear dirty state. New-map and collaboration UX still need a broader origin enum.

- [x] **Task F27.4 — Normalize and Validate All Layer Dimensions** *(Critical)*
  - Validate every level/overworld layer against document width/height during load, resize, import, and undo/redo.
  - Repair missing rows/cells, reject malformed dimensions with an actionable error, and preserve typed-array invariants.
  - **Acceptance:** malformed or compact templates never create zero-width layers or runtime index errors.
  - **Solution (2026-08-13):** Added shared document/layer normalization with minimum dimensions, rectangular repair, typed-array preservation, and resize validation for level and overworld documents. Imports now validate and report repaired structural issues; undo/restore paths re-normalize documents. **Progress (2026-11-05):** map resize is now an undoable `MAP_RESIZE` command with a 256-per-side cap and copy-before-assign (see PR34.1).

- [x] **Task F27.5 — Make Asset Processing Save-Lock Exception Safe** *(High)*
  - Wrap all default-asset, import, and palette processing in `try/finally` so `isProcessingAssets` always resets.
  - Queue or reject user edits consistently while binary assets are being replaced.
  - **Acceptance:** a failed image/YAML/MIDI load cannot permanently disable autosave or block future edits.
  - **Solution (2026-08-13):** Wrapped default asset loading, MIDI import, project import, and palette replacement in exception-safe processing locks. Superseded palette generations release the lock through the same outer `finally`.

- [x] **Task F27.6 — Harden ID Generation Across Tabs and Imports** *(High)*
  - Add a persistent project/document namespace, monotonic fallback counter, and collision scan before accepting imported IDs.
  - Remap IDs inside all references, including overworld nodes, connections, level links, prefabs, entity pairs, and narrative branches.
  - **Acceptance:** importing the same project twice never creates duplicate references or broken links.
  - **Progress (2026-08-12):** Added persistent project namespaces to generated IDs and an import remapper that updates nested level, layer, entity, node, connection, prefab, warp, pair, and target references. Cross-tab reservation/locking is still outstanding.
  - **Progress (2026-11-05):** the non-UUID fallback in `nextId()` now re-reads the shared `ps_nextId` high-water mark before each increment, so tabs on one origin do not reissue the same sequence. Evidence: `tests/id-fallback.mjs`. **2026-11-05 (closed):** the fallback ID now carries a per-tab random token (`sessionStorage` `ps_tab`), so two tabs whose read-modify-write on `ps_nextId` races still cannot issue the same ID. This replaces a reservation lock, which the synchronous `nextId()` cannot await. `remapImportedIds` now gives a later occurrence of a reused old ID its own fresh ID (previously the two objects shared one new ID), and references keep pointing at the first occurrence. Evidence: `tests/id-fallback.mjs` (token shape and stability, duplicate-ID import remap). `sw.js` is `platformer-studio-v64`.

- [~] **Task F27.7 — Repair Level/Overworld Reference Integrity** *(High)*
  - Status (2026-11-05): `tests/reference-integrity.mjs` (automated, mutation-checked: removing the repair call from `LEVEL_DELETE` exits 1) checks that deleting a level clears entity `nextMapId`/`levelId`, drops dangling `pairedEntityId`/`pairId`, clears recording level links, moves the start level to a live level, and locks and unlinks overworld nodes, with no `missing-level` issues left. Renaming cannot create dead links because IDs are stable. Export-side checks and the interactive clear/remap/choose UI are still open.
  - Add referential checks for `levelId`, `nextMapId`, warp targets, paired entities, node links, and deleted levels.
  - Offer repair choices: clear, remap, or choose a replacement target.
  - **Acceptance:** deleting or renaming a level cannot leave silent dead links in the project or export.
  - **Progress (2026-08-12):** Added reference repair for overworld level/node links, connections, invalid start nodes, level warps, and paired entities; level deletion now clears and locks affected overworld nodes. Interactive clear/remap/choose repair UI remains.

- [x] **Task F27.8 — Make Serialization Side-Effect Free** *(High)*
  - Refactor `serializeMap()` so temporary typed-array conversion never mutates live project data during asynchronous cloning.
  - Serialize binary blobs, palette images, MIDI bytes, overworld layers, and runtime metadata from immutable snapshots.
  - **Acceptance:** concurrent autosave/export/collaboration calls produce identical consistent snapshots.
  - **Solution (2026-08-12):** `serializeMap()` now clones project and overworld documents into serialization-only trees and converts typed layers in those clones, never replacing live layer data while awaiting binary conversion.

- [x] **Task F27.9 — Fix Worker Lifecycle and Resync Cleanup** *(High)*
  - Add explicit worker shutdown/restart, event-listener cleanup, stale-message generations, and pending-task cancellation.
  - Prevent duplicate canvas listeners when the shell remounts and recover from worker crashes without requiring a page refresh.
  - **Acceptance:** repeated view switching, import, restore, and worker failure do not leak listeners or leave a blank canvas.
  - **Solution (2026-08-13):** Added idempotent canvas initialization, explicit worker shutdown, generation-guarded crash restart, event-bus and document-listener cleanup, render-task-pool cancellation, and shell-level teardown wiring.

- [~] **Task F27.10 — Validate Exported Runtime Behavior Against Editor Fixtures** *(High)*
  - Build headless fixture levels covering slopes, circles, switch blocks, ladders, bombs, parallax, animations, wraps, overworld transitions, and narrative timers.
  - Compare runtime state transitions between editor logic and HTML/Lua exports.
  - **Acceptance:** every supported feature has at least one regression fixture and export failures identify the fixture/feature.
  - **Progress (2026-08-13):** Added shared export preflight validation for malformed dimensions, missing tile/animation assets, broken level/entity/overworld links, and Lua parity warnings. Added runtime fixture contracts covering HTML slopes/circles, switches, ladders/bombs, parallax/animations, wraps, overworld transitions, and narrative timers; Lua shape/parallax/enemy contracts report parity warnings. Preview and ZIP export now stop before atlas generation when fatal diagnostics are present. Full headless HTML/Lua state-transition fixtures remain.

- [~] **Task F27.11 — Fix Runtime Collision Boundary Cases** *(High)*
  - Test and correct out-of-bounds collision, one-way tiles, slope/circle epsilon handling, moving platforms, wrap portals, and high-speed entity tunneling.
  - Keep JS editor, HTML runtime, and Lua runtime behavior aligned.
  - **Acceptance:** collision fixtures pass at low/high frame rates and at sub-pixel positions.
  - **Progress (2026-08-13):** Synchronized exported physics with editor OBB/SAT overlap support and corrected negative-coordinate circle surface sampling in both runtimes. Fixture coverage for one-way, bounds, moving-platform, wrap, and high-speed cases remains.

- [x] **Task F27.12 — Harden Preview and Export Security** *(High)*
  - Replace wildcard `postMessage` targets with the generated preview origin, validate incoming message types, and revoke preview URLs on modal unmount.
  - Sanitize project/user-authored strings before inserting them into generated HTML, JS, Lua, diagnostics, and filenames.
  - **Acceptance:** preview messaging is origin-checked and malicious project text cannot escape generated markup or scripts.
  - **Solution (2026-08-13):** Preview messages validate source/origin and use an explicit target origin; runtime message types are allowlisted; preview blob URLs revoke on modal unmount. Generated titles/loading text, inline JSON, theme values, Lua title/table strings, and downloaded filenames are escaped/sanitized.

- [~] **Task F27.13 — Complete Error Boundaries and Recovery** *(Medium)*
  - Verify every Preact panel has a retryable error boundary, preserves the rest of the editor, and reports the failing component/action.
  - Add recovery for corrupt panel-local state and failed dynamic imports.
  - **Acceptance:** a panel render failure leaves the canvas and other panels usable.
  - **Progress (2026-08-12):** Added a retryable `PanelErrorBoundary` and wrapped the toolbar, map panels, project, entities, sound, MIDI, prefabs, palette manager, and overworld roots.
  - **Progress (2026-11-04):** Added `utils/module-loader.js` (`importWithRetry`): one retry with a short backoff, then an error naming the module (`cause` and `moduleSpecifier` kept). The MIDI parser, Tone.js, JSZip (exporter and palette), and the `state.js` Midi loads use it. Evidence: `tests/module-loader.mjs` passes. Outstanding: the relative `storage.js` / `assets.js` loads in `project-panel.js`, `shell.js`, and `autosave.js` do not use it yet (they need a URL-relative path), action-level diagnostics that report the failing component and action, and recovery for corrupt panel-local state.

- [~] **Task F27.14 — Resolve Remaining Partial Migrations** *(Medium)*
  - Finish E8 locale extraction across specialized panels and E14 type-check coverage across editor/export modules.
  - Remove duplicate hardcoded labels, stale comments, dead branches, and obsolete “completed” claims in `Review.md`.
  - **Acceptance:** no unchecked partial migration remains without a documented owner, scope, or blocking reason.
  - **Progress (2026-08-13):** Added this cycle's migration notes and
    explicit blockers to `Tasks.md`. E8 specialized-panel localization and
    E14 project-wide type checking remain intentionally scoped follow-ups.

### 27C. Overworld Editor Parity Program

#### 27C.1. Document, Layer, and Persistence Parity

- [x] **Task OW27.1 — Reuse the Regular Map Document Schema** *(Critical)*
  - Represent the overworld as a first-class document with `id`, `name`, dimensions, tile size, layers, entities/nodes, variables, background, selection, and editor metadata.
  - Preserve `overworld` as a document kind rather than a loosely shaped singleton object.
  - **Acceptance:** regular map and overworld documents pass the same schema validator and serialization pipeline.
  - **Progress (2026-08-12):** Added shared `normalizeDocument`/`normalizeLayer` adapters and first-class overworld fields (`id`, `kind`, `name`, entities, variables, selection, editor metadata). A formal schema validator is still needed.
  - **Evidence (2026-11-04, automated test):** `validateDocumentShape(doc, kind)` in `editor/state.js` is the shared validator. `tests/overworld-contract.mjs` asserts it reports no errors for both `state.map` (level) and `state.overworld`. Still open: a schema that is not hand-written in `validateDocumentShape`.
  - **Evidence (2026-11-05, automated test):** `utils/document-schema.js` declares `DOCUMENT_SCHEMA` for `level` and `overworld` (shared common fields, plus the overworld and level extras), `LAYER_SCHEMA` for tile, entity, and decoration layers, and `validateDocumentSchema`. `validateDocumentShape` in `editor/state.js` delegates to it, then adds graph checks (`validateOverworld`) for overworld documents only. Severity follows `required`: a missing required field is an error, and a type or enum mismatch is a warning that normalization repairs. `tests/document-schema.mjs` covers the schema cases. `tests/overworld-contract.mjs` checks that `normalizeDocument` output has no schema issues for either kind. Still open: `normalizeDocument` and `normalizeLayer` are hand-written and not yet driven by the schema.
  - **Evidence (2026-11-05, automated test):** `ENTITY_SCHEMA` in `utils/document-schema.js` checks each entity (`id` required, `missing-entity-id` error; type, subtype, position, layerId, props as warnings). A `dangling-entity-layer` warning flags a `layerId` that names no layer. `normalizeDocument` repairs it by moving the entity to the default layer for its type. `tests/document-schema.mjs` and `tests/overworld-contract.mjs` cover both. Node-link rules stay in `utils/overworld-graph.js`. Still open: schema-driven normalization, and decoration-specific rules.
  - **Progress (2026-11-05, map resize):** `normalizeDocument` clamps dimensions to `MAX_DOCUMENT_DIMENSION` (20,480) and rewrites legacy layer type `entities` through `LEGACY_LAYER_TYPE_ALIASES`. `placementMode` is checked against `PLACEMENT_MODES`. The validator reports `dimension-too-large`. Evidence: `tests/map-resize.mjs` (cases 6-8). `normalizeLayer` is still hand-written (PR34.10).
  - **Evidence (2026-11-05, automated test):** `tests/overworld-roundtrip.mjs` paints tiles, serializes, builds the `.owproj` JSON the same way `editor/overworld.js` does, parses it, runs `validateDocumentShape` (no errors) and `normalizeDocument`, and compares nodes, connections, entities, `playerNodeId`, dimensions, and per-layer cells. It also checks the embedded project path through `deserializeMap`.

- [~] **Task OW27.2 — Multi-Layer Overworld Panel** *(Critical)*
  - Add the same layer management available to maps: add/delete, rename, visibility, lock, reorder, solid flag, opacity, parallax scroll speed, infinite tiling, and active-layer selection.
  - Support tile, entities/nodes, and mask/overlay layer types where applicable.
  - **Acceptance:** users can create and reorder multiple overworld tile/decor/route layers without editing raw data.
  - **Progress (2026-08-13):** Replaced the singleton map panel with a multi-layer panel supporting add, select, rename, visibility, lock, solid, opacity, reorder, delete, parallax multipliers, infinite-X/Y tiling, and active-layer selection. Mask/entity-specific layer authoring remains.
  - **Decision (2026-11-05):** the overworld layer type list stays `tile`, `entity`, and `decoration`, the same types the regular map's schema defines (`LAYER_TYPES` in `utils/document-schema.js`). A separate `mask`/overlay type is not added yet: no runtime, export, or overworld rule consumes one, and inventing its semantics here would be a feature, not parity. Reopen when a mask use case is specified. Entity and decoration layers are authored through the Entity and Decoration pickers (`editor/overworld.js` ~470–500).

- [~] **Task OW27.3 — Typed Overworld Layer Storage and Worker Sync** *(High)*
  - Migrate overworld tile grids to the same Int32Array/tile-index registry used by regular maps.
  - Add SAB/postMessage synchronization and chunked rendering for large overworlds.
  - **Acceptance:** overworld layers use the same memory format and worker transport diagnostics as level layers.
  - **Progress (2026-08-12):** Overworld tile layers now normalize to `Int32Array` using the shared tile-ID registry and rectangular invariant. The dedicated overworld canvas consumes that format; wiring it into the rendering worker/SAB diagnostics remains.

- [~] **Task OW27.4 — Overworld Import, Export, Templates, and Migration** *(High)*
  - Add standalone overworld `.owproj` import/export plus project-embedded import/export.
  - Version and migrate legacy overworld objects, including missing layers, node fields, and connection metadata.
  - **Acceptance:** standalone and embedded overworld files round-trip with IDs, references, assets, and progression intact.
  - **Progress (2026-08-12):** Added versioned `.owproj` export/import, embedded project serialization through `serializeMap`, legacy shape normalization, and shared typed-layer migration. Template gallery coverage and standalone asset packaging still need dedicated fixtures.

#### 27C.2. Tool and Canvas Parity

- [~] **Task OW27.5 — Complete Overworld Toolset** *(Critical)*
  - Add draw, erase, fill, rectangle, line, selection, copy, cut, paste, eyedropper, stamp/prefab, and pan tools.
  - Reuse the map editor’s tool state, shortcuts, selection model, clipboard format, and status messages.
  - **Acceptance:** every regular map tile-edit operation has an overworld equivalent where semantically valid.
  - **Progress (2026-08-13):** Added paint, erase, fill, eyedropper, line, rectangle, node-select, pan, rectangle selection, multi-node selection, copy/cut/paste, and sparse undoable commits. Evidence (2026-11-05, code check): the Stamp tool, a prefab brush selector, save-selection-as-prefab (`OVERWORLD_PREFAB_ADD`), and prefab delete (`OVERWORLD_PREFAB_DELETE`) are in `editor/overworld.js` (~687, ~906, ~1218–1227) and covered by `tests/overworld-contract.mjs`. Still open: a browser pass of stamp placement and undo, and a parity check against the regular map's shortcut list.

- [~] **Task OW27.6 — Touch, Pen, and Keyboard Input Parity** *(High)*
  - Add pointer events, touchstart/move/end, pinch zoom, two-finger pan, long-press tool wheel, stylus pressure handling, and arrow-key panning.
  - Apply `touch-action: none`, passive listener rules, pointer capture, and cancel handling consistently.
  - **Acceptance:** overworld editing works on mouse, touch, pen, and keyboard without browser scrolling or stuck drags.
  - **Progress (2026-08-13):** Rebuilt input around pointer capture with `touch-action:none`, cancel handling, wheel zoom, mouse/touch/pen painting and node dragging, arrow-key panning, and long-press tool-wheel activation. Pressure-aware brushes remain.

- [~] **Task OW27.7 — Viewport Controls and Minimap** *(High)*
  - Add fit, 1:1, zoom slider, zoom percentage, pan bounds, pixel-aligned camera rounding, and a minimap with viewport rectangle.
  - Persist per-document viewport state only when appropriate.
  - **Acceptance:** large overworlds can be navigated and focused with the same controls as large regular maps.
  - **Progress (2026-08-13):** Added fit, 1:1, zoom slider/percentage, wheel zoom, bounded pan, pixel-crisp rendering, arrow panning, a live viewport-rectangle minimap, and persistence of non-default zoom/pan in `overworld.editor`.

- [~] **Task OW27.8 — Canvas Overlays and Diagnostics** *(Medium)*
  - Add grid toggle, coordinate/status bar, tile label/source, collision/route overlay, selection bounds, node IDs, connection arrows, locked/cleared state colors, and invalid-link markers.
  - **Acceptance:** a user can diagnose a node/link/tile issue directly on the canvas without prompts or raw JSON.
  - **Progress (2026-08-13):** Added live coordinate/tile readout, hover selection bounds, node IDs, diagnostics toggle, existing grid/route paths/locked-cleared colors, and validator status. Collision/route overlays and invalid-link markers remain.

- [~] **Task OW27.9 — Overworld Selection and Multi-Selection** *(High)*
  - Support rectangle/lasso selection of tiles and nodes, shift-add/remove, box move, duplicate, align, snap-to-grid, and bulk property edits.
  - **Acceptance:** designers can move or duplicate a group of nodes/decoration without repeating single-object operations.
  - **Progress (2026-08-13):** Added rectangle tile selection, shift-add/remove node selection, multi-node dragging, and copy/cut/paste for selected tile regions. Lasso, duplicate/align/snap, and bulk property editing remain.

#### 27C.3. Palette, Asset, and Node Editing Parity

- [~] **Task OW27.10 — Map-Pack Palette Parity** *(High)*
  - Add search, tag filtering, recently used tiles, favorites, usage counts, reslicing, image swap, palette transforms, and filtered thumbnails to the overworld palette.
  - **Acceptance:** map-pack assets support the same discovery and maintenance workflows as regular sprites.
  - **Progress (2026-08-13):** Added overworld map-pack search, favorites persisted in local storage, recent-tile tracking, filtered thumbnails, and per-tile overworld usage counts. Tag filtering, reslicing, image replacement, and palette transforms remain.

- [~] **Task OW27.11 — Overworld Brush and Prefab Library** *(Medium)*
  - Support multi-tile brushes, route/path stamps, decorative prefabs, randomized variants, rotation/flip, and reusable overworld templates.
  - **Acceptance:** common overworld motifs can be painted or stamped in one action and remain editable after placement.
  - **Progress (2026-08-13):** Added selection-to-brush capture, persisted overworld prefab data, brush selection/deletion, and one-action multi-tile stamping through undoable tile-stroke commits. Randomized variants, rotation/flip, and route-specific stamps remain.

- [~] **Task OW27.12 — Dedicated Node Properties Panel** *(Critical)*
  - Replace prompt-based connection editing with a reactive properties panel for label, level target, position, locked, cleared, start node, icon, preview, requirements, reward, and script. Follow the entity and tile properties panels in the level map editor. Level nodes exist only in overworld maps. Add a level node thumbnail, set here and shown as the level's thumbnail in the project panel, and a path visibility toggle that shows or hides each connection path.
  - **Acceptance:** all node fields are editable without prompts and every edit is undoable.
  - **Progress (2026-08-12):** Added reactive node editing for label, level target, position, locked, cleared, start selection, and connection target; node commands are undoable. Icon, reward, and script fields are now editable and undoable (2026-11-05). Preview and requirements fields remain.
  - **Open (review notes):** level node thumbnail (set in this panel and shown in the project panel), path visibility toggle, and the shared panel pattern with the level map's entity and tile panels. Node data has an `icon` field but no thumbnail field yet.

- [~] **Task OW27.13 — Graph Editor and Connection Metadata** *(Critical)*
  - Add directed/undirected connections, insertion/deletion, handles, arrowheads, route requirements, unlock conditions, transition effects, and duplicate-edge prevention.
  - Handles move or add nodes, bends, and branches on a path. Only levels represented as overworld nodes can be traversed along connections and paths. A level reached through a connected door (for example, a room) is not an overworld node and is not a path target.
  - **Acceptance:** connections are created by selecting graph targets, validated live, and rendered with direction/condition state.
  - **Progress (2026-08-12):** Added target-selection connection creation, duplicate-edge prevention, directed connection IDs, rendered paths, and connection deletion from the node panel. Handles, arrowheads, conditions, and transition effects remain.
  - **Progress (2026-11-05):** added `OVERWORLD_CONNECTION_UPDATE` (whitelisted `directed` and `requires`, undoable), arrowheads at the target for one-way paths, a One-way toggle and a "requires node cleared" selector per path, requirement styling on the canvas, and `dangling-requirement` validation with repair. Evidence: `tests/overworld-graph.mjs`, `tests/overworld-contract.mjs` (23 commands). Still open: handles, transition effects, and runtime enforcement of requirements (OW27.15). Browser check of the new controls is still open.
  - **Open (review notes):** handles for moving and adding nodes, bends, and branches (no bend data model exists yet; connections are straight lines between node centers); the path visibility toggle (OW27.12); a check that the traversal rule holds (path movement only between overworld nodes, door-linked levels excluded). Progression after a clear is covered by OW27.15, but the full clear, return, move, and enter flow still needs the browser check in PR52.3.

- [~] **Task OW27.14 — Graph Validation and Auto-Layout** *(Medium)*
  - Detect unreachable nodes, cycles where disallowed, orphaned levels, duplicate links, missing start nodes, and locked dead ends.
  - Add optional grid snap, spacing, route alignment, and auto-layout that preserves manual pins.
  - **Acceptance:** the editor can produce a clean progression graph report and repair common graph mistakes.
  - **Progress (2026-08-12):** Added live validation for duplicate/missing IDs, missing levels, invalid/self/duplicate links, missing/invalid start nodes, and unreachable nodes with a panel status summary. **2026-11-05:** added `utils/overworld-graph.js` (`analyzeGraph`, `repairGraph`, `autoLayoutNodes`; pure, pinned nodes keep their position). Orphaned-level and locked-dead-end checks are in `validateOverworld`. Repair and Layout buttons commit undoable commands. Grid snap is in Layout. Cycle policy and route alignment are still open. Evidence: `tests/overworld-graph.mjs`. Desktop and phone harness passed (2026-11-05). **Browser check (2026-11-05, `?devcheck`):** added three nodes, then Layout moved them to a clean grid (one `OVERWORLD_NODE_MOVE` command). Undo (⟲) restored the original positions. Repair on a graph with no start node set `playerNodeId` to the first node ("Level 1") and reported "Graph: repaired 1 issue." Repair on a clean graph reports "nothing to repair" and writes no undo entry. `__docViolations` = 0. Cycle policy and route alignment are still open.

#### 27C.4. Runtime, Collaboration, and Quality Parity

- [x] **Task OW27.15 — Overworld Runtime State Machine** *(Critical)*
  - Implement explicit states for browsing, moving cursor/player, locked node, transition, loading level, level complete, and returning to overworld.
  - Base movement on connection graph rather than array order and preserve progression across reloads.
  - **Acceptance:** keyboard/touch users can only enter reachable unlocked levels and completing a level unlocks the intended successors.
  - **Test evidence (2026-11-05):** `tests/overworld-progress.mjs` covers fresh save, plain and requirement-gated edges, undirected edges, the refresh write-through, locked cursor movement, locked entry, directed-edge direction, and an in-session `markLevelCleared` that unlocks a successor without a reload (`markLevelCleared` calls `refreshOverworldProgress`, and the completion path calls `markLevelCleared`). Restart calls the same refresh at reset, but no test drives a full restart yet.
  - **Progress (2026-08-13):** Exported engine now has explicit browsing/loading/error states, graph-driven directional navigation, transition timing, locked-node gating, missing-level recovery, and successor unlock handling. **2026-11-05 (completed):** node state is now derived from the persisted cleared set on every load, restart, and level clear (`refreshOverworldProgress`), replacing the in-memory `nextNode.locked = false` write. Pure rules in `resolveOverworldProgress` and `overworldEdgeIsOpen` (`export/templates/engine.js.tpl`): a node is unlocked when authored unlocked, the start, cleared, or reached by an open edge from a cleared node. An edge is open when it has no `requires` or the required node is cleared. `directed: false` edges cross either way. Movement (`updateOverworld`) follows only unlocked nodes through open edges, and entry needs an unlocked node. Touch uses the same `_readInput` path. Evidence: `tests/overworld-progress.mjs` (compiles the real engine template; derived state, requirements, directed/undirected edges, movement, entry, and restart derivation), `export/runtime-fixtures.js` tokens, `sw.js` bumped to v61 with the baseline refreshed. Full Node suite passes (27 files).

- [~] **Task OW27.16 — Overworld Runtime Rendering Parity** *(High)*
  - Support parallax layers, infinite tiling, animated tiles, node sprites, player marker animation, fog/lock overlays, route highlighting, and responsive camera scaling in HTML and Lua exports.
  - **Acceptance:** exported overworld visuals match the editor at multiple viewport sizes and tile scales.
  - **Progress (2026-08-13):** Exported renderer now draws all visible overworld layers, opacity, infinite tiling flags, animated tile IDs, directed route arrows, node sprites, player marker, and unavailable-level messaging. Camera-follow parallax and Lua parity remain.

- [~] **Task OW27.17 — Overworld-to-Level Transition Contract** *(High)*
  - Define transition payloads for spawn point, return node, fade effect, score/progression policy, and state persistence.
  - Handle missing/deleted levels and failed loads with an in-game fallback instead of a blank screen.
  - **Acceptance:** every node transition has deterministic enter/exit behavior and a recoverable failure path.
  - **Progress (2026-08-13):** Added deterministic node-to-level transition payload state (`nodeId`, `levelId`, timer), level existence checks, camera/entity reinitialization through `switchLevel`, and an overworld error recovery path. Spawn/return/fade/score policy fields remain.

- [~] **Task OW27.18 — Overworld Undo/Redo, Autosave, and Collaboration Parity** *(Critical)*
  - **Peer shape check (2026-11-14):** the `websim_docs` backend topic documents `room.broadcast`, `conn` and `WebsimSocket.joinRoom`. It does not document `room.peers` or the presence payload; `subscribePresence` appears only as a legacy API. The `peer.presence ?? peer` assumption therefore stays unverified until a live two-editor room is observed.
  - Sync overworld commands through history, autosave, revision timeline, collaboration snapshots/operations, and remote presence.
  - Add selected node/cursor presence and conflict highlighting.
  - **Acceptance:** two collaborators can edit independent overworld tiles/nodes and undo local changes without silently reverting remote work.
  - Cycle 12 finding R22-04 (peer shape): see the assumption below.
  - **Unverified assumption (Node-level):** `peerNodeMarkers` reads each `room.peers` entry as `peer.presence ?? peer` with `username` or `name`. The peer shape was not confirmed from the Websim docs, so the two-editor run must confirm it before this is accepted.
  - **External evidence still needed:** a live two-editor Websim room (not available in a plain sandbox page), and post-merge local undo, which depends on PR29.11.
  - **Progress (2026-11-07, Node-level):** Selected-node presence is published through `utils/collaboration.js` `publishPresence`, which now merges fields so the overworld node and project fields do not overwrite each other. Peer markers (magenta ring with collaborator names) and merge-conflict outlines (red dashed ring on nodes named by `overworld.nodes[<id>]` conflict paths) are drawn on the overworld canvas from `utils/overworld-presence.js`. Presence is kept out of undo history. `tests/overworld-presence.mjs` covers conflict-path parsing, peer marker derivation, overlay notifications, and presence merging. Remaining: a remote merge still calls `clearHistory()`, so local undo after a merge is not operation-level (PR29.11). Two-editor behavior needs a live Websim room, so it is not verified here.
  - **Progress (2026-08-13):** Overworld commands already share history/autosave and serialized collaboration snapshots; collaboration now pauses remote replacement when local edits are dirty and offers explicit Accept Remote / Keep Local actions. **2026-11-05 (progress):** collaboration now merges instead of pausing when it can. `utils/project-merge.js` is a pure three-way merge over the whole project snapshot (base = last agreed snapshot, local, remote). It merges per leaf, per tile cell, and per id-keyed item (nodes, connections, entities, layers, sprites), so independent edits from both peers combine, and it reports a conflict only when the same leaf changed differently on both sides. `editor/project-panel.js` keeps `syncedBaseRef` (set on publish, on apply, and on Keep local). A dirty client merges a remote snapshot with no conflicts automatically, republishes the merged result, and keeps the Accept Remote / Keep Local review only for real conflicts. `tests/project-merge.mjs` has 11 cases. Still open: cursor and selected-node presence in the UI, conflict highlighting on the canvas, operation-level undo. Undo restores whole-project snapshots (`editor/state.js` history is not cleared by a remote apply), so an undo after a remote merge can revert the peer's work; this was an open defect (fixed, see below), and a two-browser check (the draft room admits only editors, so this needs the user's Build tab). Found while reviewing: `publishSnapshot` serializes with `binary=true`, so Blob-backed custom sprites reach peers without a `dataUrl`; check before relying on custom-sheet sync. **Resolved (2026-11-05):** (a) undo: `clearHistory()` (`editor/state.js`) runs on every remote apply, so undo can only revert local edits made after it (`tests/history-remote.mjs`); (b) Blob sprites: the wire and merge format is now `serializeMap(false)` (data URLs). The old `binary=true` form JSON-stringified each Blob to `{}`, so peers lost custom sprite pixels. The IndexedDB save path keeps `binary=true`; (c) the review panel names the conflicting paths. Still open: cursor and selected-node presence, conflict highlighting on the canvas, and the two-browser check (Build tab only).

- [x] **Task OW27.19 — Overworld Mobile Layout Parity** *(High)*
  - Add responsive bottom sheets for palette, layers, node properties, and graph connections; preserve usable canvas space and 48px touch targets.
  - **Acceptance:** the overworld editor is fully usable at 390×844 and tablet widths without hidden controls or horizontal overflow.
  - **Solution (2026-08-13):** Added responsive overworld layout classes,
    shared editor mobile navigation/drawers for tools/layers/assets, constrained
    canvas toolbar/minimap sizing, scroll-safe sheet content, and 48px mobile
    controls. Desktop uses the level-editor arrangement with tools, canvas,
    and right-side panels.

- [~] **Task OW27.20 — Overworld Regression Suite** *(Critical)*
  - Add fixtures/tests for tile painting, typed-layer conversion, resize, fill/selection, node CRUD, graph validation, lock/unlock progression, import/export, undo/redo, touch gestures, and HTML/Lua runtime transitions.
  - **Acceptance:** parity-critical overworld behavior is covered by automated tests and export smoke tests before future editor changes land.
  - **Progress (2026-08-13):** Added `utils/overworld-regression.js` with browser-runnable checks for ragged-layer repair, typed tile-ID round trips, resize overlap, sparse strokes, selection/brush offsets, graph/export reference validation, directed progression, and missing-asset diagnostics. Added export runtime fixture contracts and command-palette execution/reporting. **2026-11-05 (progress):** `tests/overworld-regression.mjs` now runs the browser suite in Node (10 cases; the MapPack sprite case stays strict in the browser). Removed a tautological inline case that re-implemented progression instead of testing it; real progression is covered by `tests/overworld-progress.mjs`. Existing Node coverage: command contract (`tests/overworld-contract.mjs`), undo/redo for tile strokes, nodes, connections and progress (`tests/overworld-history.mjs`), and export round trip (`tests/overworld-roundtrip.mjs`). Still open: painting and selection gestures in the browser, touch gestures, typed-layer conversion through the UI, and HTML/Lua runtime transition fixtures (the Lua runtime cannot run in Node).
  - **Progress (2026-11-05, later):** Flood fill moved out of the editor into pure `utils/overworld-fill.js` (`floodFillCells`); `editor/overworld.js` now calls it. `tests/overworld-fill.mjs` (6 cases: 4-connectivity, walls, other-valued cells, bounds, a 200×150 grid) passes. Typed-layer conversion: there is no UI to change an overworld layer's type after it is added (`OVERWORLD_LAYER_UPDATE` does not change `type` in practice), so conversion is a scope decision, not a test gap. Lua parity: `buildLuaMain` (`export/exporter.js` ~1820) has no overworld runtime. `utils/export-validation.js` warns `lua-overworld-parity-review`, and the Lua profile now reports `overworld: 'review'` (was `true`, an overclaim). `tests/overworld-lua-parity.mjs` pins this. Implementing the Lua overworld runtime is a new open item. Still open: browser selection gesture pass, touch gestures on a phone viewport.
  - **Progress (2026-11-05, HTML transitions):** `tests/overworld-transitions.mjs` (11 cases) compiles the real engine template and drives `updateOverworld`, `switchLevel`, and `enterOverworld`: the 0.18s node-entry timer and its frame delta, no re-trigger while action is held, nodes without a level, the missing-level error recovery (cursor returns to the failed node; movement ignored until action/jump dismisses), a cutscene deferring the level switch until it completes, and returning to the completed node with locks reset. Still open: Lua transition fixtures (the Lua runtime cannot run in Node), and the OW27.17 spawn point, return node, fade, and score/progression policy fields, which the transition payload does not carry yet.
  - **Progress (2026-11-05, map resize):** the Node suite now also covers overworld resize (`tests/map-resize.mjs` case 9: accepted resize, cap refusal, undo restores size). The Shell's regular-map W/H inputs carry `max=20480` and the Apply button reports refused sizes. The 34-file loop grew to 36 with `tests/map-resize.mjs` and the `sw.js` bump (`platformer-studio-v70`).

- [ ] **Task OW27.21 — Transition Effects and Transitions Palette** *(High)*
  - Add overworld-to-level transition effects: fade in/out, pixelized spotlight, pixel checkerboard, and pixel wipe. Each effect has a duration and its parameters, and a node or connection can choose one.
  - Add level-to-level and level start/end transitions that do not depend on an overworld. These include transitions imported from the Pixel Frog project.
  - Add a transitions asset palette that lists the built-in effects and imported transitions, so they can be assigned from the properties panels (OW27.12, OW27.13).
  - **Acceptance:** each effect plays the same in the editor preview and the HTML export. A level with no overworld can use a level-to-level or start/end transition. Lua parity follows the Lua overworld port (OW27 Lua item).
  - **Status (review notes):** not started. Overworld-to-level transitions currently use a fixed 0.18s node-entry timer with no effect choice.

### 27D. Recommended Implementation Order

1. **Correctness foundation:** F27.1–F27.8 and OW27.1–OW27.4.
2. **Core parity interaction:** OW27.5–OW27.9 and OW27.12–OW27.14.
3. **Runtime/export parity:** OW27.15–OW27.17 and F27.10–F27.12.
4. **Product polish and scale:** A27.1–A27.12, OW27.10–OW27.11, OW27.18–OW27.21.

## 🗺️ Phase 28: Overworld and Map Editor UI Consolidation

This phase captures the requested editor layout, palette, accessibility, and
MapPack metadata work. Keep the existing document/history APIs intact while
implementing these changes. Prefer shared panel primitives so the Overworld
Editor and Map Editor do not acquire separate scrolling, tabs, or palette
behavior.

### 28A. Overworld Editor Panels and Palette

- [x] **Task OW28.1 — Add Responsive Panel Scrolling for Desktop and Touch**
  - Make the Overworld Editor's Tools, Nodes, Layers, and Palette panels
    independently scrollable when the viewport is taller or wider than the
    available panel content.
  - Use a layout with `min-height: 0`/`min-width: 0` at every flex or grid
    boundary and keep scrolling inside the panel rather than on the page.
  - Support wheel, trackpad, mouse-drag scrollbar, touch-drag, and keyboard
    scrolling. Do not let panel gestures steal canvas pan/paint gestures.
  - Preserve focus visibility and prevent horizontal overflow at desktop
    widths, including 1280×720, 1440×900, and 2560×1440.
  - **Acceptance:** each panel can be scrolled without moving the page or
    canvas unexpectedly; mouse and touch scrolling work; focused controls
    remain reachable; no panel content is clipped at large resolutions.
  - **Solution (2026-08-13):** Added independent, overscroll-contained panel
    scroll regions with flex/grid `min-height` safeguards, touch pan behavior,
    desktop section bounds, and mobile sheet scrolling.

- [x] **Task OW28.2 — Render Full-Size Overworld Palette Tiles**
  - Fix the Overworld Palette tile renderer so each tile uses the complete
    MapPack source rectangle and does not crop, cover, or squash the image.
  - Read source dimensions from the sprite/YAML metadata, preserve aspect ratio,
    use pixel-crisp rendering, and keep selection/favorite states as overlays
    rather than replacing the tile image.
  - Ensure the brush preview and placed-tile preview use the same source
    rectangle as the palette thumbnail.
  - **Acceptance:** every 64×64 MapPack tile is visibly complete at 1:1 size;
    transparent edges remain visible; selecting, searching, and painting a
    tile do not change or crop its artwork.
  - **Solution (2026-08-13):** Replaced the 40px cropped thumbnail canvas
    with source-sized pixel-crisp canvases and a 64px card renderer that
    preserves the complete source rectangle.

- [x] **Task OW28.3 — Reposition the Erase Brush Control**
  - Place **Erase Brush** immediately to the right of **Save Brush** on the
    same action row in the Overworld Palette.
  - Keep both controls together at desktop, tablet, and narrow widths; allow
    the row to wrap only when necessary without changing button order.
  - Preserve disabled states, selected-brush state, keyboard order, tooltips,
    and existing undo behavior.
  - **Acceptance:** the action row reads `Save Brush` followed by
    `Erase Brush`, and both actions remain discoverable and usable at all
    supported widths.
  - **Solution (2026-08-13):** Save Brush and Erase Brush now share the
    palette brush action row and retain their disabled, selection, and tool
    state behavior.

- [x] **Task OW28.4 — Give the Palette Its Own Vertical Scrolling Region**
  - Arrange the Palette as a compact search/action header plus a dedicated
    vertically scrolling tile region, so controls consume minimal fixed space
    and more tiles remain visible.
  - Keep search and brush controls reachable (sticky or always-visible within
    the panel), while the tile grid scrolls independently with mouse, wheel,
    touch, and keyboard input.
  - Prevent nested scroll containers from trapping wheel/touch input and
    preserve the current filter, selection, and scroll position when palette
    state updates.
  - **Acceptance:** long MapPack lists never expand the panel beyond the
    viewport; filtering and scrolling remain responsive; the tile grid exposes
    more usable rows than the current fixed-height layout.
  - **Solution (2026-08-13):** Search and brush controls remain fixed within
    the panel while `.ow-palette-grid` owns vertical scrolling with touch and
    wheel overscroll containment. Follow-up verification confirmed a
    7,188px mobile palette scroll range inside a 145px viewport and a
    10,722px desktop range inside a 159px viewport.

- [x] **Task OW28.5 — Display Tile Name and ID Under Every Palette Tile**
  - Render a readable label under each Overworld Palette tile containing the
    human-readable tile name and the stable asset ID/file name, for example
    `Top Left Corner Sandy` and `mapTile_001.png`.
  - Add truncation/wrapping with a tooltip or accessible description for long
    names; ensure labels do not alter the source image aspect ratio.
  - Make the same name/ID available to screen readers and include it in the
    selected-tile status/brush preview.
  - **Acceptance:** every visible tile has an associated name and ID; search
    matches both fields; duplicate display names remain distinguishable by ID.
  - **Solution (2026-08-13):** Added semantic name, stable filename ID, usage
    count, selected-tile status, tooltips, and accessible labels to every
    Overworld Palette card.

- [x] **Task OW28.6 — Replace Overworld Tool Buttons with SVG Icons**
  - Add local SVG file-based icons for every Overworld Editor tool button
    (paint, erase, fill, line, rectangle, select, eyedropper, pan, node
    selection, copy, cut, paste, save brush, erase brush, zoom/view actions,
    and import/export where applicable).
  - Use a consistent viewBox, stroke/fill treatment, pixel-editor sizing, and
    light/dark theme behavior. Do not use emoji or remote icon URLs.
  - Retain visible text or tooltips where space permits and always provide
    an accessible name, `aria-label`, focus state, and pressed/selected state.
  - **Acceptance:** every tool button has a matching SVG asset, no broken-image
    fallback appears, icons remain legible at 48px touch targets, and keyboard
    and screen-reader users can identify each action.
  - **Solution (2026-08-13):** Added the local symbol sheet
    `assets/icons/overworld.svg` and wired tool, selection, brush, and edit
    buttons to accessible SVG icons without remote dependencies.

- [x] **Task OW28.7 — Make Overworld Panels Collapsible on Small Screens**
  - On small screens, make Tools, Nodes, Layers, and Palette individually
    collapsible using the shared panel header pattern.
  - Keep the canvas usable when panels are collapsed; ensure opening one panel
    does not create page-level horizontal overflow or hide the active tool.
  - Add `aria-expanded`, `aria-controls`, keyboard activation, focus
    restoration, and a visible open/closed state. Preserve the current panel
    layout on desktop unless a panel must scroll.
  - **Acceptance:** at 390×844 and comparable phone widths each panel can be
    opened, collapsed, and scrolled with touch and keyboard; the canvas and
    active tool remain usable; state survives a normal view re-render.
  - **Solution (2026-08-13):** Added explicit collapsible headers to every
    Overworld panel with `aria-expanded`/`aria-controls`; collapsed sections
    remove their content from layout, and the mobile sidebar contracts to the
    tab bar when no panel is open. The active section remains touch-scrollable.

### 28B. Map Editor Navigation and Shared Panel Layout

- [x] **Task MAP28.1 — Move the Map Editor Project Tab into the View Menu**
  - Remove the standalone Map Editor **Project** tab and expose it as a
    clearly labeled item in the **View** drop-down.
  - Reuse the existing Project panel/component and state; do not duplicate
    project-management logic or create a second project state.
  - Preserve project switching, import/export, collaboration, keyboard
    navigation, focus restoration, and deep-link/restore behavior.
  - **Acceptance:** Project is absent from the primary tab row, available from
    View, opens the same panel with the same state, and can be reached without
    a pointer.
  - **Solution (2026-08-13):** Project remains available through the View
    drop-down; the redundant mobile Project navigation button was removed.

- [~] **Task MAP28.2 — Unify Map Editor and Overworld Panel Layouts**
  - Update Map Editor Tools, Assets, and Layers to use the same panel shell,
    header, sizing, collapse behavior, scrolling model, and active-panel
    treatment as Overworld Tools, Nodes, Layers, and Palette.
  - Extract shared layout primitives/styles instead of copying markup or
    maintaining editor-specific overflow rules.
  - Preserve map-specific controls, layer operations, tile editing, and
    responsive behavior.
  - **Acceptance:** switching between Map Editor and Overworld Editor feels
    structurally consistent; panel headers, scroll areas, focus states, and
    mobile collapse behavior pass the same UI test matrix.
  - **Progress (2026-08-13):** Added shared `editor-panel-header` treatment
    for Map Editor Tools/Assets/Layers and Overworld Tools/Nodes/Layers/Palette,
    plus consistent scroll containment and touch sizing. The remaining
    architectural difference is that Map Editor Tools/Assets still use the
    existing mobile drawer controls rather than the Overworld's per-section
    collapse state; a reusable panel-shell component remains future work.

- [x] **Task MAP28.3 — Add Entities as a Tab in Map Editor Assets**
  - Move the current Entities View into the Map Editor's Assets panel as an
    Assets tab alongside tile/asset browsing.
  - Reuse the existing entity data, filters, selection, placement, and
    properties behavior; remove duplicate navigation that leaves Entities as
    a separate top-level view.
  - Preserve entity keyboard shortcuts, drag/tap placement, animation
    previews, and current layer-selection semantics.
  - **Acceptance:** Entities is available from Map Editor → Assets, placement
    and editing behave exactly as before, and no stale standalone Entities
    tab or duplicate event listener remains.
  - **Solution (2026-08-13):** Embedded the existing `EntitiesPanel` under
    Map Editor Assets tabs and removed standalone Entities navigation while
    retaining a command-palette entry for the new location.

- [x] **Task MAP28.4 — Move Steppable Blocks into the Assets Category Menu**
  - Remove the dedicated Steppable Blocks section from the Map Editor Assets
    surface and add it as a selectable Category option.
  - Keep category filtering, search, selection, preview, placement, and empty
    states consistent with the other asset categories.
  - Preserve stable tile IDs and existing steppable/block metadata in save,
    import, undo/redo, and export paths.
  - **Acceptance:** choosing `Steppable Blocks` from Category shows the same
    assets with no duplicate palette, and switching categories does not reset
    the active tool or corrupt selection.
  - **Solution (2026-08-13):** Added `Steppable Blocks` as an Assets Category
    and excluded the sheet from the default Main Sprites group.

- [~] **Task MAP28.5 — Centralize MapPack Properties in the Overworld Palette**
  - Move MapPack tile properties and editing controls to the Overworld
    Palette, using the shared tile-property model and the full-size tile
    renderer from OW28.2.
  - Remove MapPack tiles from the Map Editor Assets list because they are
    already available in Overworld Palette; remove duplicate registrations,
    filters, and click handlers rather than merely hiding the UI.
  - Preserve existing documents by migrating old MapPack references,
    selections, saved brushes, layer data, and exported asset manifests.
  - **Acceptance:** MapPack tiles appear once in Overworld Palette, never as a
    duplicate Map Editor asset group; existing maps/overworlds still load,
    render, paint, undo, save, and export with the same stable IDs.
  - **Progress (2026-08-13):** MapPack is filtered out of Map Editor Assets,
    semantic properties and usage are shown in the Overworld Palette, and
    stable IDs are preserved. Custom Overworld PNG replacement now keeps
    existing IDs by sheet position and persists the user binary through
    IndexedDB/file serialization. A dedicated migration report for projects
    that stored MapPack UI selections and a full duplicate-registration audit
    remain.

### 28C. MapPack YAML Naming and Metadata

- [x] **Task MAP28.6 — Replace MapPack Placeholder Names with Semantic Names**
  - Update `spritesheet_mapPack.yaml` so each listed `@name`/tile ID has a
    semantic display name while preserving the exact image source rectangle,
    stable ID, filename, and ordering. Store a machine-readable ID/alias
    separately if the loader requires filenames to remain immutable.
  - Use the following authoritative mappings. The YAML loader and palette
    tests must verify that every entry resolves to the expected ID and label.

  - **Nodes, path pieces, and numbered/unnumbered progression markers**
    - `mapTile_131.png` — Boss/Castle/Level 1 node
    - `mapTile_132.png` — Boss/Castle/Level 2 node
    - `mapTile_133.png` — Boss/Castle/Level 3 node
    - `mapTile_134.png` — Boss/Castle/Level 4 node
    - `mapTile_135.png` — Boss/Castle/Level 5 node
    - `mapTile_145.png` — Boss/Castle/Level node (unnumbered)
    - `mapTile_148.png` — Boss/Castle/Level 6 node
    - `mapTile_149.png` — Boss/Castle/Level 7 node
    - `mapTile_150.png` — Boss/Castle/Level 8 node
    - `mapTile_151.png` — Boss/Castle/Level 9 node
    - `mapTile_152.png` — Boss/Castle/Level 10 node
    - `mapTile_165.png` — Boss/Castle/Level 11 node
    - `mapTile_166.png` — Boss/Castle/Level 12 node
    - `mapTile_167.png` — Boss/Castle/Level 13 node
    - `mapTile_168.png` — Boss/Castle/Level 14 node
    - `mapTile_169.png` — Boss/Castle/Level 15 node
    - `mapTile_182.png` — Boss/Castle/Level 16 node
    - `mapTile_183.png` — Boss/Castle/Level 17 node
    - `mapTile_184.png` — Boss/Castle/Level 18 node
    - `mapTile_185.png` — Boss/Castle/Level 19 node
    - `mapTile_186.png` — Boss/Castle/Level 20 node
    - `mapTile_121.png` — Top Left Corner (rounded ┌)
    - `mapTile_122.png` — Top Right Corner (rounded ┐)
    - `mapTile_123.png` — Top Left Corner (regular ┌)
    - `mapTile_124.png` — Top Right Corner (regular ┐)
    - `mapTile_125.png` — Top T-Junction (regular ┬)
    - `mapTile_126.png` — Vertical Line (regular │)
    - `mapTile_127.png` — Horizontal Line (regular ─)
    - `mapTile_128.png` — Cross Junction (┼)
    - `mapTile_129.png` — Vertical North/Top Path End
    - `mapTile_130.png` — Horizontal East/Right Path End
    - `mapTile_138.png` — Bottom Left Corner (rounded └)
    - `mapTile_139.png` — Bottom Right Corner (rounded ┘)
    - `mapTile_140.png` — Bottom Left Corner (regular └)
    - `mapTile_141.png` — Bottom Right Corner (regular ┘)
    - `mapTile_142.png` — Bottom T-Junction (┴)
    - `mapTile_143.png` — Left T-Junction (├)
    - `mapTile_144.png` — Right T-Junction (┤)
    - `mapTile_146.png` — Vertical South/Bottom Path End
    - `mapTile_147.png` — Horizontal West/Left Path End
    - `mapTile_155.png` — Top Left Corner (rounded ┌) with diamond node
    - `mapTile_156.png` — Top Right Corner (rounded ┐) with diamond node
    - `mapTile_157.png` — Top Left Corner (regular ┌) with diamond node
    - `mapTile_158.png` — Top Right Corner (regular ┐) with diamond node
    - `mapTile_159.png` — Top T-Junction (regular ┬) with diamond node
    - `mapTile_160.png` — Vertical Line (regular │) with diamond node
    - `mapTile_161.png` — Horizontal Line (regular ─) with diamond node
    - `mapTile_162.png` — Cross Junction (┼) with diamond node
    - `mapTile_163.png` — Vertical North/Top Path End with diamond node
    - `mapTile_164.png` — Horizontal East/Right Path End with diamond node
    - `mapTile_172.png` — Bottom Left Corner (rounded └) with diamond node
    - `mapTile_173.png` — Bottom Right Corner (rounded ┘) with diamond node
    - `mapTile_174.png` — Bottom Left Corner (regular └) with diamond node
    - `mapTile_175.png` — Bottom Right Corner (regular ┘) with diamond node
    - `mapTile_176.png` — Bottom T-Junction (┴) with diamond node
    - `mapTile_177.png` — Left T-Junction (├) with diamond node
    - `mapTile_178.png` — Right T-Junction (┤) with diamond node
    - `mapTile_179.png` — Diamond Node on Transparent Background
    - `mapTile_180.png` — Vertical South/Bottom Path End with diamond node
    - `mapTile_181.png` — Horizontal West/Left Path End with diamond node

  - **Decoration-or-node tiles**
    - `mapTile_034.png` — Brown Stubble of Grass
    - `mapTile_035.png` — Green Cactus
    - `mapTile_039.png` — Grey Rock
    - `mapTile_040.png` — Green Pine Tree
    - `mapTile_044.png` — Pink Crystal
    - `mapTile_045.png` — Purple Tree
    - `mapTile_049.png` — Reddish Brown Rock
    - `mapTile_050.png` — Pyramid
    - `mapTile_054.png` — Clump of Grass
    - `mapTile_055.png` — Green Tree
    - `mapTile_059.png` — Empty Landed Flying Saucer
    - `mapTile_060.png` — Pair of Green Mushrooms/Tree
    - `mapTile_094.png` — Snowman
    - `mapTile_095.png` — Igloo
    - `mapTile_099.png` — Tower
    - `mapTile_100.png` — Castle
    - `mapTile_104.png` — Red Mushroom
    - `mapTile_105.png` — Beige Mushroom
    - `mapTile_109.png` — Snow-Capped Tree
    - `mapTile_110.png` — Snow-Capped Pine Tree
    - `mapTile_114.png` — Yellow Exclamation Block
    - `mapTile_115.png` — Oak Tree
    - `mapTile_119.png` — Grouping of Brown Mushrooms
    - `mapTile_120.png` — Bare Tree

  - **Static player icons**
    - `mapTile_136.png` — Green Player
    - `mapTile_137.png` — Blue Player
    - `mapTile_153.png` — Pink Player
    - `mapTile_154.png` — Yellow Player
    - `mapTile_170.png` — Beige Player
    - Mark these as player-only assets and exclude them from the default
      Overworld terrain/node category unless explicitly enabled.

  - **Terrain tiles**
    - Sandy: `mapTile_001.png` Top Left Corner (┌), `mapTile_002.png`
      Horizontal Top (─), `mapTile_003.png` Top Right Corner (rounded ┐),
      `mapTile_004.png` Vertical Bottom-Right Edge with chip missing in the
      bottom right, `mapTile_005.png` Vertical Bottom-Left Edge with chip
      missing in the bottom left, `mapTile_016.png` Vertical Middle-Right,
      `mapTile_017.png` Vertical Middle-Left, `mapTile_018.png` Middle,
      `mapTile_019.png` Vertical Top-Right Edge with chip missing in the top
      right, `mapTile_020.png` Vertical Top-Left Edge with chip missing in the
      top left, `mapTile_031.png` Bottom Left Corner (└), `mapTile_032.png`
      Horizontal Bottom (─), `mapTile_033.png` Bottom Right Corner (rounded
      ┘), `mapTile_046.png` Alternate Bottom Left Corner (└),
      `mapTile_047.png` Alternate Horizontal Bottom (─), `mapTile_048.png`
      Alternate Bottom Right Corner (rounded ┘).
    - Grassy: `mapTile_006.png` Top Left Corner (┌), `mapTile_007.png`
      Horizontal Top (─), `mapTile_008.png` Top Right Corner (rounded ┐),
      `mapTile_009.png` Vertical Bottom-Right Edge with chip missing in the
      bottom right, `mapTile_010.png` Vertical Bottom-Left Edge with chip
      missing in the bottom left, `mapTile_021.png` Vertical Middle-Right,
      `mapTile_022.png` Vertical Middle-Left, `mapTile_023.png` Middle,
      `mapTile_024.png` Vertical Top-Right Edge with chip missing in the top
      right, `mapTile_025.png` Vertical Top-Left Edge with chip missing in the
      top left, `mapTile_036.png` Bottom Left Corner (└), `mapTile_037.png`
      Horizontal Bottom (─), `mapTile_038.png` Bottom Right Corner (rounded
      ┘), `mapTile_051.png` Alternate Bottom Left Corner (└),
      `mapTile_052.png` Alternate Horizontal Bottom (─), `mapTile_053.png`
      Alternate Bottom Right Corner (rounded ┘).
    - Greyish Rocky: `mapTile_011.png` Top Left Corner (┌), `mapTile_012.png`
      Horizontal Top (─), `mapTile_013.png` Top Right Corner (rounded ┐),
      `mapTile_014.png` Vertical Bottom-Right Edge with chip missing in the
      bottom right, `mapTile_015.png` Vertical Bottom-Left Edge with chip
      missing in the bottom left, `mapTile_026.png` Vertical Middle-Right,
      `mapTile_027.png` Vertical Middle-Left, `mapTile_028.png` Middle,
      `mapTile_029.png` Vertical Top-Right Edge with chip missing in the top
      right, `mapTile_030.png` Vertical Top-Left Edge with chip missing in the
      top left, `mapTile_041.png` Bottom Left Corner (└), `mapTile_042.png`
      Horizontal Bottom (─), `mapTile_043.png` Bottom Right Corner (rounded
      ┘), `mapTile_056.png` Alternate Bottom Left Corner (└),
      `mapTile_057.png` Alternate Horizontal Bottom (─), `mapTile_058.png`
      Alternate Bottom Right Corner (rounded ┘).
    - Snowy: `mapTile_061.png` Top Left Corner (┌), `mapTile_062.png`
      Horizontal Top (─), `mapTile_063.png` Top Right Corner (rounded ┐),
      `mapTile_064.png` Vertical Bottom-Right Edge with chip missing in the
      bottom right, `mapTile_065.png` Vertical Bottom-Left Edge with chip
      missing in the bottom left, `mapTile_076.png` Vertical Middle-Right,
      `mapTile_077.png` Vertical Middle-Left, `mapTile_078.png` Middle,
      `mapTile_079.png` Vertical Top-Right Edge with chip missing in the top
      right, `mapTile_080.png` Vertical Top-Left Edge with chip missing in the
      top left, `mapTile_091.png` Bottom Left Corner (└), `mapTile_092.png`
      Horizontal Bottom (─), `mapTile_093.png` Bottom Right Corner (rounded
      ┘), `mapTile_106.png` Alternate Bottom Left Corner (└),
      `mapTile_107.png` Alternate Horizontal Bottom (─), `mapTile_108.png`
      Alternate Bottom Right Corner (rounded ┘).
    - Dirt: `mapTile_066.png` Top Left Corner (┌), `mapTile_067.png`
      Horizontal Top (─), `mapTile_068.png` Top Right Corner (rounded ┐),
      `mapTile_069.png` Vertical Bottom-Right Edge with chip missing in the
      bottom right, `mapTile_070.png` Vertical Bottom-Left Edge with chip
      missing in the bottom left, `mapTile_081.png` Vertical Middle-Right,
      `mapTile_082.png` Vertical Middle-Left, `mapTile_083.png` Middle,
      `mapTile_084.png` Vertical Top-Right Edge with chip missing in the top
      right, `mapTile_085.png` Vertical Top-Left Edge with chip missing in the
      top left, `mapTile_096.png` Bottom Left Corner (└), `mapTile_097.png`
      Horizontal Bottom (─), `mapTile_098.png` Bottom Right Corner (rounded
      ┘), `mapTile_111.png` Alternate Bottom Left Corner (└),
      `mapTile_112.png` Alternate Horizontal Bottom (─), `mapTile_113.png`
      Alternate Bottom Right Corner (rounded ┘).
    - Reddish Dirt/Rocky: `mapTile_071.png` Top Left Corner (┌),
      `mapTile_072.png` Horizontal Top (─), `mapTile_073.png` Top Right Corner
      (rounded ┐), `mapTile_074.png` Vertical Bottom-Right Edge with chip
      missing in the bottom right, `mapTile_075.png` Vertical Bottom-Left Edge
      with chip missing in the bottom left, `mapTile_086.png` Vertical
      Middle-Right, `mapTile_087.png` Vertical Middle-Left, `mapTile_088.png`
      Middle, `mapTile_089.png` Vertical Top-Right Edge with chip missing in
      the top right, `mapTile_090.png` Vertical Top-Left Edge with chip missing
      in the top left, `mapTile_101.png` Bottom Left Corner (└),
      `mapTile_102.png` Horizontal Bottom (─), `mapTile_103.png` Bottom Right
      Corner (rounded ┘), `mapTile_116.png` Alternate Bottom Left Corner (└),
      `mapTile_117.png` Alternate Horizontal Bottom (─), `mapTile_118.png`
      Alternate Bottom Right Corner (rounded ┘).
    - Water/Ice: `mapTile_171.png` Still Water/Ice, `mapTile_187.png` Flowing
      Water/Ice, `mapTile_188.png` Water with Simplified Caustics.

  - Add category/type metadata for `node`, `path`, `decoration`, `player`,
    `terrain`, and `water/ice` so the Overworld Palette can filter without
    inferring semantics from display text.
  - Add a YAML/data validation test that checks all 188 MapPack entries,
    detects duplicate IDs/names, verifies 64×64 source rectangles, and fails
    with the exact missing or mismatched tile.
  - **Acceptance:** all requested labels appear in the palette below their
    corresponding artwork; existing file IDs and source rectangles are
    unchanged; search/category filters use the new metadata; imports,
    saved brushes, undo/redo, and exports remain backward compatible.
  - **Solution (2026-08-13):** Added `MapPackMeta` metadata for all 188
    `mapTile_###.png` entries in `spritesheet_mapPack.yaml`, including semantic
    names and categories. The asset loader preserves filename IDs and attaches
    metadata to palette tiles.

### 28D. Cross-Editor Verification

- [~] **Task UX28.1 — Add a Shared Editor Layout and Palette Regression Matrix**
  - Add browser-runnable checks for large desktop, tablet, and 390×844 mobile
    layouts; panel scroll reachability; touch/wheel scrolling; collapsible
    panels; SVG icon labels; full-size tile rendering; tile name/ID labels;
    MapPack de-duplication; category relocation; and Project-in-View
    navigation.
  - Include a MapPack fixture that verifies every requested ID, semantic name,
    category, and 64×64 source rectangle.
  - **Acceptance:** the regression suite fails on clipped panel content,
    duplicate MapPack registration, missing labels/icons, wrong tab placement,
    or a changed tile ID/source rectangle.
  - **Progress (2026-08-13):** Extended
    `utils/overworld-regression.js` with 188-entry MapPack metadata,
    uniqueness, category, and 64×64 source-rectangle checks plus mounted
    palette/icon/label hooks. Manually verified the 390×844 and 1440×900
    DOM layout contracts: palette grids have scrollHeight greater than their
    viewport and panel collapse reduces section height. A standalone
    automated browser command for every breakpoint remains.

### 28E. Recommended Implementation Order

1. **Data contract first:** MAP28.6 and its YAML/category validation fixture.
2. **Shared layout foundation:** OW28.1, OW28.4, OW28.7, and MAP28.2.
3. **Palette behavior:** OW28.2–OW28.5 and MAP28.4–MAP28.5.
4. **Navigation and assets:** MAP28.1 and MAP28.3.
5. **Visual polish and verification:** OW28.6 and UX28.1.

## 🧪 Phase 29: Post-Review Remediation and Enhancement Tasks

These tasks are extracted from the 2026-08-13 professional review in
`Review.md`. They are intentionally separate from the completed Phase 28
implementation so future work can be planned without rewriting historical
status notes.

### 29A. State, Rendering, and Test Foundations

- [~] **Task PR29.1 — Route Remaining Editor Controls Through `commit()`** *(High)*
  - Status (2026-11-04, latest): "Move all tiles to Foreground" (`handleMoveToForeground` in `editor/layers.js`) wrote tile cells directly and could not be undone. It now commits `LAYER_MOVE_CONTENT`, whose reducer case in `editor/state.js` moves tiles between the two layers in one undo step (typed-array and 2D layers) and emits `tile-layer-changed` for both. `tests/state-direct-writes.mjs` now also flags cell-level writes such as `.data[r][c] =`; the allowlist covers only the rendering worker's mirror, the overworld regression fixture, and the navigation heap, each with a reason. Evidence: the guard and all 13 Node suites pass. Outstanding: a browser undo/redo check of the new command; the terrain-set and grid/collision audit; alias-write coverage (`const m = state.map; m.x = ...`); the dev-mode assertion; and the `layer-focus` / `handleSwitch` writes to `state.activeLayerIndex`, which are UI selection and should be exempted or moved explicitly.
  - Status (2026-11-04, later): `MAP_SETTINGS_UPDATE` now records a `map_settings` snapshot (name, tile size, backdrop) instead of the full-document JSON patch. `commit()` coalesces rapid edits to the same field (`ENTITY_UPDATE`, `NARRATIVE_UPDATE`, `LAYER_UPDATE`, `MAP_SETTINGS_UPDATE`; same target and field set, within 1 s) into one undo step, and undo/redo reset the window. Evidence: `tests/history-coalescing.mjs`. `tests/state-direct-writes.mjs` still does not catch writes through local aliases.
  - Status (2026-11-04): entity-animation edits go through `ENTITY_ANIMATION_SET` (snapshot type `entity_animations`). Map name, tile size, and background color go through `MAP_SETTINGS_UPDATE`; level music through `LEVEL_MUSIC_ASSIGN`; bulk and single sprite removal through `SPRITE_DELETE` (one undo step); layer scroll, solid, fit-to-grid, and tiling toggles through `LAYER_UPDATE`; narrative node properties and branches through `NARRATIVE_UPDATE` (text fields commit on change, not per key). `tests/state-direct-writes.mjs` scans `editor/` and `utils/` for direct writes to document paths and fails on any outside `state.js`. Outstanding: browser undo verification of the new commands; terrain-set and grid/collision audit beyond the scan's patterns; a runtime dev-mode assertion (the existing proxy in `state.js` watches only top-level objects and cannot see sprite, sound, or layer-array writes).
  - Audit map name, tile size, grid/collision toggles, palette mutations,
    layer controls, property edits, terrain sets, and selection-affecting
    controls for direct state mutation. Include the entity-animation editor,
    whose frame/state actions currently mutate state.entityAnimations directly.
  - Add explicit command types or grouped transactions where a control should
    participate in undo/redo, dirty-state tracking, autosave, collaboration,
    and revision history.
  - Add a development assertion/report that identifies direct writes with the
    originating control and expected command type.
  - **Acceptance:** every user-visible document mutation is undoable or is
    explicitly documented as view-only; dirty state and autosave behavior are
    consistent for map and Overworld controls.

- [~] **Task PR29.2 — Add an Indexed Overworld Tile Registry and Usage Cache** *(High)*
  - Status (2026-11-04, later): `sprite.tiles.find` call sites in canvas, Overworld, rendering worker, tile thumbnails, project panel, and entity alignment now use `findTileById`. Remaining: `utils/assets.js` terrain-name lookup and the helper's own fallback scan.
  - Status: `utils/tile-index.js` adds `findTileById` (cached ID→slot map with exact-scan fallback) and `countTileUsage` (per-document cache keyed on a new `state.revision`, which `commit`, `undo`, `redo`, and map load bump). Overworld drawing, the Overworld usage counts, and the canvas tile-status and tile-draw paths use them. Evidence: `tests/tile-index.mjs` (duplicates, in-place replacement, growth, typed vs. array layers, revision caching). Outstanding: per-layer incremental invalidation from sparse tile commands, palette lookups in `editor/palette.js`, and a profiled large-document measurement.
  - Replace per-cell `sprite.tiles.find()` calls in Overworld rendering with
    an ID-indexed tile map shared by the palette, canvas, and exporter.
  - Incrementally update usage counts from sparse tile commands and invalidate
    only affected layers/regions instead of rescanning every cell on render.
  - Preserve typed-layer IDs, tile animation metadata, palette transformations,
    and source rectangles.
  - **Acceptance:** rendering and palette updates remain correct for large
    Overworld documents, and profiling demonstrates no full-document usage
    scan or linear tile lookup on every frame.

- [~] **Task PR29.3 — Establish a Browser Regression Harness** *(High)*
  - Status (2026-11-04): `tests/browser/harness.py` serves the workspace, loads the real app in headless Chromium at 1440×900 and 390×844, and fails on page errors, console errors, same-origin 4xx/5xx, failed Overworld regression cases, missing Stomper sheets or frames or images, and phone horizontal overflow. Passed on both viewports on 2026-11-04 (about 1 minute per viewport). Run: `uv run --no-project --with playwright python tests/browser/harness.py` (first time: `python -m playwright install chromium`). Outstanding: export preflight through `validateExportData`, physics/navigation/state/storage checks, malformed MapPack metadata fixtures, fatal export diagnostic assertions, and a negative self-test that proves the harness fails on a broken asset.
  - Add a documented headless-browser command that loads the real import map,
    initializes assets through `utils/assets.js`, runs `runOverworldRegressionSuite`,
    export preflight, physics/navigation/state/storage checks, and responsive DOM
    assertions. Exercise all five Stomper sheets and verify their animation/FX
    frames reach the generated atlas.
  - Run the harness against desktop and 390×844 viewports and fail on console
    errors, missing local assets, malformed MapPack metadata, or fatal export
    diagnostics.
  - Keep the project build-step-free and do not add `node_modules` or a
    package manager requirement to the published app.
  - **Acceptance:** one repeatable command produces a pass/fail report outside
    the interactive preview and catches regressions in the primary editor and
    export paths.

### 29B. Shared UI and Diagnostics

- [ ] **Task PR29.4 — Extract a Shared Editor Panel Shell** *(Medium)*
  - Create one panel-shell component/style contract for title/header,
    collapse state, scroll containment, mobile behavior, focus restoration,
    and touch targets.
  - Migrate Map Editor Tools/Assets/Layers and Overworld Tools/Nodes/Layers/
    Palette to the shell without changing document behavior.
  - **Acceptance:** panel spacing, scrolling, collapse semantics, and
    accessibility attributes are defined once and a single fix applies to
    both editors.

- [~] **Task PR29.5 — Complete Diagnostics Focus Adapters** *(Medium)*
  - **Checkpoint (2026-11-06):** Fixed both focus indexes using state.map.levels instead of state.project.levels, and added the missing level action dispatcher. tests/asset-diagnostics.mjs exercises the actual dispatcher with the real resolver. Cross-document targets, YAML-entry focusing and browser focus acceptance remain.
  - Status (2026-11-04): `editor/diagnostic-focus.js` resolves issues (node, connection source, layer, entity, tile, level) to an owning view and object, or to a non-actionable reason. The Diagnostics panel disables non-actionable rows and shows the reason. Activation opens the owning view (`ui-request-view`), selects the layer or entity, centers the canvas (`canvas-center-on`), selects the tile, and reports through the status region. `tests/diagnostic-focus.mjs` passes. Outstanding: browser verification of each adapter, and a layer-focus fix (the `layer-focus` event had no listener before this change).
  - Add focus adapters for level, layer, tile, entity, node, connection,
    sprite, and export issues.
  - When a diagnostic row is activated, switch to the required view/panel,
    select the object, center the canvas when applicable, and announce the
    target through the status region.
  - **Acceptance:** every actionable diagnostic navigates to its source object;
    non-actionable warnings clearly identify why no focus target exists.

- [~] **Task PR29.6 — Add an Asset Manifest and Service-Worker Coverage Check** *(Medium)*
  - Status (2026-11-04): `tests/sw-coverage.mjs` now also requires every app module under `utils/`, `editor/`, and the root scripts to be precached. The first run found 14 modules missing from the offline cache (including `utils/sheet-metadata.js`, which this phase added); all are now listed, and `CACHE_NAME` is `platformer-studio-v35`. Outstanding: deriving the manifest from one source, and a browser-level offline check.
  - Status (2026-11-05): the cold-offline browser check (PR32.10) passes on `platformer-studio-v60`. Still outstanding: deriving the manifest from one source (PR32.9).
  - Status (2026-11-04, latest): the five Stomper PNG/YAML pairs (`sw.js` lines ~406–415) are precached, and `utils/module-loader.js` was added, with `CACHE_NAME` at `platformer-studio-v44`. `tests/sw-coverage.mjs` passes. Outstanding: deriving the manifest from one source (the list is still hand-maintained), and a browser-level offline check.
  - Status: `sw.js` now precaches the 14 local files that were missing (five Stomper sheet PNG/YAML pairs, Generic Platformer, and Kenney Blue16 addendum) and the cache is `platformer-studio-v34`. `tests/sw-coverage.mjs` checks all 302 referenced local assets against the precache list. Outstanding: deriving the list from a manifest instead of hand-maintaining it, and running the check in the browser harness or diagnostics.
  - Derive or validate the service-worker local asset list against every
    imported local module, default YAML/PNG, template, icon, and editor asset,
    including the five Stomper image/YAML pairs now loaded by `utils/assets.js`.
  - Fail diagnostics or the browser harness when a published local asset is
    absent from the offline cache manifest.
  - **Acceptance:** adding a local editor asset cannot silently make the
    installed PWA incomplete offline.

### 29C. Accessibility, Localization, and Export Trust

- [ ] **Task PR29.7 — Finish Specialized-Panel Accessibility and Localization** *(Medium)*
  - Extract new and legacy specialized-panel strings through `utils/i18n.js`
    and `locales/en.json`.
  - Replace prompt/confirm/alert flows with accessible modal/dialog
    components where the action is part of normal editor authoring.
  - Complete focus trapping, focus restoration, live announcements, reduced
    motion, and keyboard operation for palettes, diagnostics, dropdowns, and
    editor panels.
  - **Acceptance:** automated accessibility checks report no critical
    violations and changing locale updates every visible editor label.

- [x] **Task PR29.8 — Define and Enforce the Export Script Trust Boundary** *(High)*
  - Status: narrative conditions use a tokenizer and recursive-descent evaluator (`evaluateNarrativeExpression` in `export/templates/narrative.js.tpl`); `tests/narrative-expression.mjs` covers supported operators and rejects calls, property/prototype access, brackets, and malformed input. Decision (2026-11-04): custom entity and narrative scripts stay a trusted-code feature. `engine.js.tpl` keeps `new Function` for them, and that is the only remaining dynamic evaluator in shipped code. The editor script fields show a visible "Trusted project code" note, the import warning fires for imported scripts, and the export README states the boundary. Script edits now commit through `ENTITY_UPDATE` / `NARRATIVE_UPDATE` on change instead of mutating the object on every keystroke. Closed as accepted boundary: a sandboxed scripting option is deliberately not planned for this phase. Evidence is source and test based; it is not a runtime sandbox.
  - Document that custom entity/narrative scripts are trusted project code in
    exported games and cannot be treated as safe for untrusted imports.
  - Replace dynamic expression evaluation with a small allowlisted parser for
    supported operators, literals, variables, and comparisons.
  - Add import warnings, export-profile documentation, and regression cases
    for attempted function calls, property access, prototype access, and
    malformed expressions.
  - **Acceptance:** supported expressions behave identically without
    `new Function`; custom scripts have an explicit, visible trust warning and
    remain isolated from editor execution.

- [~] **Task PR29.9 — Expand Runtime Fixtures to Behavioral Parity Tests** *(High)*
  - **Current checkpoint (2026-11-04):** focused HTML behavior coverage now exists in `tests/stomper-runtime.mjs`, including real collision and full-loop spike/idle/draw-call checks. Generated Lua and production browser/editor-worker behavioral parity remain open; see PR31.8 and Review.md section 9.
  - Add deterministic frame/state fixtures for HTML and Lua covering collision
    boundaries, one-way tiles, moving platforms, wraps, animation timing,
    ladder growth, bombs, switch blocks, narrative timers, and Overworld
    progression. Include Phase 30 entity-backed obstacle collisions, Stomper
    movement modes, projectile consumption, coin/HUD accounting, door animation,
    and HUD sprite/visibility settings.
  - Compare state transitions and expected outcomes, not only source tokens.
  - **Acceptance:** export regressions identify the format, fixture, frame,
    entity/node, and expected-versus-actual state.

- [x] **Task PR29.10 — Validate MapPack Metadata During Asset Loading** *(Medium)*
  - Status (2026-11-04, implemented; automated evidence only): `utils/sheet-metadata.js` (`readSheetMetadata`) now also checks source frames against the 64×64 contract, flags duplicate display names (case- and whitespace-insensitive), and rejects categories outside the MapPack allowlist (`terrain`, `decoration`) when the YAML is the MapPack. It returns `{ metadata, issues, fatal }`. `utils/assets.js` logs warnings with `console.warn` and errors with `console.error`, names each entry by `MapPackMeta[index]` and id, and drops broken entries while the rest load. Evidence: `tests/sheet-metadata.mjs` and `tests/asset-paths.mjs` pass. No browser check. Caveat: fatal diagnostics go to the console only, not a diagnostics-panel entry, so the "surface before palette render" item is met only at console level.
  - Detect duplicate IDs, duplicate display names, unknown categories,
    malformed names, missing metadata, and source rectangles that differ from
    the declared 64×64 contract while loading `spritesheet_mapPack.yaml`.
  - Surface repair/fatal diagnostics before the palette is rendered and keep
    the stable filename ID unchanged.
  - **Acceptance:** malformed MapPack metadata cannot silently produce an
    unlabeled or miscategorized palette tile; the error identifies the exact
    YAML entry.

### 29D. Collaboration and Product Decisions

- [x] **Task PR29.0 — Record Product Decisions from Owner Review (2026-08-13)**
  - **Map Editor mobile behavior:** keep the current mobile drawer for the
    level editor. The existing Entities/Assets composition is acceptable on
    mobile; it does not need to adopt Overworld's per-section collapse model.
  - **Overworld layout:** make Overworld use the level editor's visual
    arrangement (tools at left, canvas in the center, layers/nodes/assets at
    right on desktop). Remove the Overworld-only panel-tab strip. On mobile,
    use the existing editor navigation/drawer affordance with extra safe-area
    spacing so controls do not crowd platform controls.
  - **Asset Browser taxonomy/order:** `Tiles`, `Terrain`, `Entities`,
    `MapPack`, `Sounds`, `MIDI`, `Prefabs`, `Templates`. MapPack is visible
    only when editing an Overworld document. The current level Entities/Assets
    panel remains the mobile presentation until the full browser is migrated.
  - **MapPack scope:** MapPack tiles are Overworld-only. A top-down level mode
    is future work and is explicitly out of scope for this cycle. Users may
    load/replace a custom Overworld PNG tileset; existing tile IDs are
    preserved by sheet position when possible.
  - **Export profiles:** officially support all three profiles: HTML/JS
    self-contained single-file, HTML/JS modular, and Lua/LÖVE. Keep shared
    preflight checks and report profile-specific warnings where parity is
    approximate.
  - **Custom scripts:** treat scripts authored in the project as trusted
    project code. Imported projects receive a visible warning recommending
    trusted sources; there is no sandbox restriction for an author who
    recognizes and accepts the warning.
  - **Revision history:** revisions mean named project snapshots plus
    per-document autosave checkpoints. Retain up to 30 revisions per project
    (or 256 MiB total, whichever is reached first); delete the oldest
    unpinned revisions first. Include user-authored binary assets required to
    restore a snapshot (PNG/SVG sprite sheets, sound samples, and MIDI
    bytes), deduplicated by content hash. Do not store generated thumbnails,
    atlas caches, or other rebuildable export artifacts in revisions.
  - **Collaboration:** prefer manual conflict review. Unrelated sparse edits
    may be previewed as merge candidates, but conflicting edits must be
    visibly reviewed with Accept/Keep choices. Last-write-wins is only a
    recovery fallback.
  - **Historical compatibility matrix:** support the formats already
    represented by the project and its migration code: legacy level-only
    JSON, legacy/root-level `.psproj`, current `.psproj` project snapshots,
    IndexedDB autosave snapshots, typed-array and string-grid layer data,
    binary-asset/MIDI snapshots, and versioned `.owproj` Overworld files.
    Unknown formats are rejected with a migration message rather than
    guessed.
  - **Telemetry visibility:** the editor telemetry view is available to any
    app user. Telemetry embedded in exported HTML (single-file or modular)
    and Lua builds is developer-only and disabled in normal builds.
  - **Virtualization policy (confirmed):** virtualize a
    palette/entity/template list at 250 cards, or sooner when estimated
    decoded thumbnails exceed roughly 32 MiB; virtualize large entity
    collections at 2,000 entities. These thresholds keep ordinary projects
    simple while avoiding hundreds/thousands of DOM nodes and decoded
    canvases in large projects. The tradeoff is slightly more complex
    keyboard focus and scroll anchoring, so virtualization should not
    activate for small lists.
  - **Localization priority:** after English, ship French, Spanish, then
    German. Further locales remain unscheduled until usage data identifies
    demand.

- [ ] **Task PR29.11 — Upgrade Collaboration to Operation-Level Merging** *(Medium)*
  - Add per-document revision IDs, operation IDs, sparse tile/node/layer
    operations, collaborator cursors, selected-object presence, conflict
    markers, and reversible accept/keep actions.
  - Merge unrelated edits automatically and present conflicting edits without
    replacing the entire project snapshot.
  - **Acceptance:** two users can edit unrelated Overworld cells/nodes
    concurrently without data loss, while a conflicting cell is highlighted
    and independently resolved.

- [ ] **Task PR29.12 — Specify Product Contracts for Deferred Enhancements** *(Implementation pending; decisions in PR29.0)*
  - Product decisions are recorded in PR29.0. Remaining work is to implement
    each contract and add its fixtures; do not reopen these choices while
    implementing unless new storage or runtime constraints are discovered.
  - **Acceptance:** every deferred enhancement has an owner, scope, data
    retention policy, supported-format list, and test fixture plan before
    implementation begins.

### 29E. Recommended Remediation Order

1. **Correctness and safety:** PR29.1, PR29.2, PR29.8, and PR29.10.
2. **Repeatable verification:** PR29.3, PR29.6, and PR29.9.
3. **UI quality:** PR29.4, PR29.5, and PR29.7.
4. **Collaboration and product policy:** PR29.11 followed by PR29.12.

## Phase 30: Stomper Entity and Tile Parity

Goal: bring the new Stomper entities and tile art to consistent behavior in the editor preview and exported runtimes without changing established behavior for other entities or tiles. Keep existing tile IDs, saved-map references, and unrelated asset definitions stable; make Stomper-specific rules additive and data-driven.

- [x] **Task PR30.1 — Lock the Stomper Asset Contract** *(High)*
  - Audited `assets/tiles/spritesheet-stomper-*.yaml` and source sheets against `https://github.com/Ray706/Stomper`, including the FX strips, spike frames, and horizontal shooter face. Existing gem/sapphire IDs are retained.
  - Added separate equal-sized frame entries for Stomper FX strips and the shooter face, retaining the shooter's original closed-frame ID. FX entries declare stable `fxAnimationId`, frame number, speed, loop, overlay anchor, and source-scale metadata.
  - Extended `utils/assets.js` to register named FX sequences and entity animation groups from those metadata fields. FX overlays resolve their event anchor at runtime instead of replacing the subject's base sprite.
  - **Acceptance:** passed source-rectangle bounds checks and the asset/sequence fixture in `tests/stomper-runtime.mjs`; all configured frames resolve to stable IDs without renaming existing map references.

- [x] **Task PR30.2 — Fix Gem Physics and HUD Accounting** *(High)*
  - Implemented stationary-versus-dropped collectible state in the HTML and Lua runtimes. Gems/sapphires remain fixed by default; only crate-emitted instances set `isPhysicsDrop`. Existing mushroom, heart, coin, and other item physics paths remain unchanged.
  - Pickup handling increments score and inventory once, updates the gem meter, and plays the configured collection FX. Door state uses collected gems, not the level-total count.
  - The HUD total is computed from placed gems plus unopened crate payload at level initialization. The total remains stable when a crate breaks, avoiding loss or double counting; the collected count remains separate and explicit door requirements remain authoritative.
  - **Acceptance:** passed the runtime behavior fixtures for stationary/drop physics, crate totals, exactly-once pickup, and collected-only door thresholds.

- [x] **Task PR30.3 — Restore Overlays, Tile Animation, and Animated FX** *(High)*
  - Added an FX overlay pass to `export/templates/renderer.js.tpl`. FX frames are anchored over or below their source entity and rendered after the entity pass without replacing its base sprite or changing collision.
  - Updated entity animation resolution for Stomper gem, sapphire, shooter-face, and projectile groups. `editor/rendering-worker.js` now resolves entity animation metadata for canvas previews as well as the HTML runtime.
  - FX instances have independent clocks and one-shot cleanup. Existing particle emitters remain on their prior path.
  - **Acceptance:** passed Node behavior tests for gem/sapphire frame advancement, FX frame selection, and one-shot cleanup; static entities retain their original draw path.

- [x] **Task PR30.4 — Keep Stomper Obstacles Composed and Functional** *(High)*
  - The HTML and Lua runtimes retain the spike block as the solid backing tile and draw a separate active spike overlay. The damage region is gated by the active-phase state; retracted spikes do not damage the player.
  - The shooting face uses metadata-backed closed/open frames, opens before firing, and emits one projectile from the configured mouth edge per cycle. Projectiles use the configured direction/speed and are removed on solid-tile, player, or world-bound collisions.
  - **Acceptance:** Node behavior tests cover the backing tile, active/retracted hazard collision, open-frame timing, and exactly-one shot. Lua map/entity templates parse and Lua source fixtures cover obstacle/HUD hooks; actual LÖVE execution remains part of PR30.6.

- [x] **Task PR30.5 — Add Optional, Configurable FX for Every Entity Type** *(High)*
  - Added shared event-to-animation-ID bindings for subtype/type defaults and per-instance overrides. The entity properties panel can inherit a default, select a named sequence, or explicitly disable an event; existing document serialization includes both instance properties and project FX defaults.
  - Wired walk, player stomp, enemy kill, block break, and item/player collection events. Defaults cover Stomper walk/stomp/kill/break, gem/sapphire pickups, and bronze/silver/gold coins; other entity types can opt in through the generic event hooks.
  - FX instances have independent clocks, anchors, offsets, facing flips, looping, and one-shot cleanup. They render in a visual overlay pass and do not participate in collision or gameplay state. No reference code/assets were copied, so no credit-file change was required.
  - **Acceptance:** Node tests cover player/enemy/other/coin bindings, per-instance disable, walk emission, loop frame wrap, and one-shot expiry. Export fixtures validate the named FX frame IDs.

- [~] **Task PR30.6 — Verify Cross-Runtime Parity and Legacy Safety** *(High)*
  - Add baseline compatibility cases before behavior changes, then extend `export/runtime-fixtures.js` with deterministic cases for static versus crate-dropped gems/sapphires (including settled drops), crate-aware HUD totals, exactly-once collection, animation advancement, overlay composition, FX bindings/lifetimes for player/enemy/coin/gem/other collectibles, persistent spike-block composition, and exactly-once shooter frame/projectile timing. Cover the editor preview plus HTML/JS and Lua/LÖVE exports.
  - Replace source-token-only checks for these cases with state/frame assertions where the runtime harness permits; report the failing runtime, fixture, frame, and expected/actual result.
  - Run compatibility fixtures for existing coins, powerups, enemies, hazards, blocks, and representative legacy tiles. Verify that entities with no FX binding retain their existing visuals and behavior. Do not rename/delete tile IDs, change unrelated YAML rectangles/flags, or broaden Stomper physics/render rules to other types as part of this work.
  - **Progress (2026-10-07):** Added `tests/stomper-runtime.mjs`. It executes the actual HTML engine/renderer templates and covers stationary/drop collectibles, gem totals and door thresholds, exactly-once pickup, legacy coin/mushroom behavior, animated gems/sapphires, spike collision phases, shooter timing, generic player/enemy/item FX bindings, loop/one-shot playback, and asset source-rectangle/sequence validity. Generated Lua map/entity templates parse with `luaparser`; export fixture contracts now also guard Lua coin accounting and FX frame looping.
  - **Update (2026-11-04):** the suite now covers additional Stomper movement/interaction cases, Kenney entity families, source-specific visuals/atlas references, five-second idle timing at multiple refresh rates, and a full HTML game-loop/spike/draw-call fixture. User Recording 2 and visual confirmation support the revised idle contract. These additions do not close executable Lua, production-loader, editor-worker, or browser-pixel verification.
  - **Remaining:** This is not yet full cross-runtime parity: Lua is source-validated but not behavior-executed, and the editor worker is not exercised by the Node runtime suite. PR30.7 tracks the confirmed Lua collision, movement, collection, projectile, animation, and HUD gaps. Run exported HTML and Lua games through a repeatable browser/LÖVE harness, then compare legacy hazards, powerups, and collection behavior. No LÖVE executable is available in this workspace.
  - **Acceptance:** Stomper and configured generic-FX cases agree across supported runtimes, existing behavior fixtures pass unchanged, and export preflight reports unsupported parity explicitly instead of silently omitting behavior.

- [~] **Task PR30.7 — Close Confirmed Lua/LÖVE Stomper Parity Gaps** *(High)*
  - Add entity-backed collision for solid Stomper obstacles in the Lua runtime while preserving tile-layer precedence and existing non-Stomper physics.
  - Port the configured Stomper player stomp, charged blast, wall-jump, and dash modes, including directional attacks against breakable Stomper obstacles and enemies.
  - Align Lua coin-delta consumption, projectile consumption on invincible-player overlap, entity animation frame timing/goalpost animation, and configurable gem-HUD visibility and icon sprites with the HTML runtime.
  - Add generated-map cases and executable LÖVE behavior checks for collision boundaries, mode transitions, score/coin/gem HUD state, shot lifetime, and animation frames. Keep PR30.6 partial until these cases pass against both runtimes.
  - **Acceptance:** representative Stomper maps produce matching gameplay state and visible state frames in HTML and LÖVE; legacy coin, powerup, enemy, and hazard fixtures remain unchanged.
  - **Progress (partial; PR-013, PR-015, PR-016, PR-017 done; PR-014 partial):**
    - **PR-013 (done):** `Map.getTileFlags` falls back to `Map.solidEntityAt` only when no tile layer covers the cell. Tile precedence is unchanged. The Lua Stomper solid subset is narrower than HTML `SOLID_ENTITY_BLOCK_SUBTYPES` (spike/shooting blocks, bridge platforms, crates, breakable bricks, `stomper_terrain` unless `solid=false`). That is deliberate, because broadening physics is out of scope. Pixel Frog `pfCellSolid` now reads `Map.getTileLayerFlags` (tile layers only), so non-Stomper physics is unchanged.
    - **PR-014 (partial):** `stomperMovement` in `export/lua-entities.js` runs for `player_stomper` only. It covers stomp, duck-charged blast (spin_jump), double-tap dash, wall slide and wall jump, hurt (`invincible=1.2`), and directional attacks that break crates/bricks and defeat enemies. Not ported: ladder-block extension and the full interaction-sheet logic, so the gap stays open.
    - **PR-015 (done):** the gameplay branch of `love.update` consumes `Entities.consumeCoinDelta()`.
    - **PR-016 (done):** a `stomper_projectile` is consumed on any player overlap. Only damage is gated on `invincible`, matching HTML. A Stomper player hit takes the HTML `damagePlayer` hurt state (`invincible` 1.2 s, `hurt` mode, knockback). Non-Stomper players keep `invincible = 2`.
    - **PR-017 (done):** frame selection mirrors HTML `renderer.js.tpl` (150 ms default, run 150/1.75 ms, `animationFrameMs` override, death holds the last frame). The goalpost clock advances in `Entities.update`. HUD mirrors only `showGems` and the gem icon sprites through `Map.hudConfig`. Not ported: the `showHearts`/`showLives`/`showCoins`/`showKeys`/`showLevelNumber`/`trackTime`/`showPowerup` layout options.
    - **Checks:** `tests/lua-stomper-solids.py` (18 checks), `tests/lua-stomper-modes.py` (22 checks: mode transitions, directional attacks, crate break, shot lifetime, coin delta) and `tests/lua-html-stomper-parity.py`. The first two run under lupa on Lua 5.5 with real builders. All three run in the `lua-stomper` CI job (`.github/workflows/tests.yml`).
    - **HTML-vs-Lua movement parity (done for x/y/vy/grounded/mode):** `tests/stomper-parity-html.mjs` drives the real HTML `PhysicsCore` and `engine-stomper.js.tpl` on a generated map (`fall`, `stomp`, `jump_walk`). `tests/lua-html-stomper-parity.py` replays the same inputs through the generated `entities.lua` and compares frame by frame. All three fixtures pass with 0 mismatches. Three Stomper movement gaps were closed to get there: walk and jump now read the `default` character config (`walkSpeed`, `jumpForce`, `resistance`) instead of hard-coded 120/-380/0.75; a grounded jump pauses the walk for that frame (HTML's walk is the else-branch of the jump); and walk-stop drag is `resistance^(dt*60)`. Landing uses the same shared physics as non-Stomper entities; the `1e-4` landing offset from `Physics` (`surfaceY = bot*ts - EPSILON`) is tolerated at `2e-4` and was not changed, because it is outside Stomper scope.
    - **Dash and blast parity (done):** `dash` (double-tap right on the floor) and `blast` (charged duck, then jump) are now HTML-vs-Lua fixtures, and both reach their mode before comparing. The blast launch was one gravity tick off in Lua: the launch branch now sets `gravity = false`, as the spin_jump frames do. The dash fixture stays inside the map, because HTML clamps at the right edge and Lua does not (shared world-bounds behaviour, not Stomper-specific, so it is not part of this work).
    - **HUD and shot fixtures (done):** `hud` (coin at x128 and gem at x120 on the floor, player walks right) compares `score`, `coins`, and `gems` per frame; both runtimes match. `shot` (a `stomper_projectile` moving left at 120·scale, into the falling player) compares `shotAlive`, `invincible`, `mode`, and `vy` per frame. The shot dies on frame 35 in both runtimes, the Stomper player enters `hurt` with `invincible` 1.2, and the damage matches. Known gap: the Stomper `hurt` decay (`vx *= 0.2^(dt*60)`) runs before `Physics.update` in Lua but after the position step in HTML, so x is one integration step off after the hit. Root cause (fixed): HTML's shared walk/drag step (`engine-player.js.tpl`, `resistance^(dt*60)` when no direction is held) runs before the hurt decay, so hurt lost one 0.7 factor per frame in Lua. The Lua hurt branch now applies walk input or drag before its 0.2 decay (Stomper hurt only; other Stomper modes are unchanged). The `shot` fixture compares x on every frame with no skip, and all seven fixtures report 0 mismatches.
    - **Animation-frame parity (done):** `tests/anim-frame-parity-html.mjs` drives the real HTML `Engine.resolveEntityTileId` with an entity `animTimer` (no wall clock). `tests/lua-anim-frame-parity.py` resolves the same 17 cases through the generated Lua `Entities.resolveTile` on Lua 5.5. Cases cover idle/walk/run/death frames, the 150 ms and 85.7 ms run timing, the `animationFrameMs` override, and death holding the last frame. All 17 match. The check runs in the `lua-stomper` CI job.
    - **Review.md PR-013, PR-015, PR-016, PR-017 (verified, already implemented):** PR-013 entity-backed Stomper solids feed `Map.getTileFlags` after tile layers (`Map.solidEntityAt`, `tests/lua-stomper-solids.py`); the generated-map `crate` fixture (`tests/lua-html-stomper-parity.py`) walks the player into a stomper crate and both runtimes stop at x=115.2 on every frame. PR-015 coin delta is consumed in the gameplay branch of `love.update` (`lua-world.js`) and tested in `lua-stomper-modes.py`. PR-016 a shot is consumed on overlap even while invincible, and only damage is gated (`lua-stomper-modes.py`). PR-017 `resolveTile` uses the HTML 150 ms / 85.7 ms run timing and the `animationFrameMs` override, and goalpost clocks advance (`lua-anim-frame-parity.py`, `lua-stomper-solids.py`). The Review.md text for these four cites old line numbers and an older Lua state, so it is stale.
    - **PR-014 ladder/interaction sheet: deferred.** The ladder block is generic block behaviour (`yellow_block_ladder`, HTML `engine-enemies.js.tpl`). Porting it to Lua would change every entity type, which is outside Stomper scope, so it is not ported. The Stomper modes listed in PR-014 (stomp, charged blast, wall jump, dash, directional attacks) are ported and tested.
    - **Still open for PR30.7:** HTML-vs-LÖVE execution on generated maps (no LÖVE executable here). PR30.7 stays `[~]` until that runs.
    - **Directional attacks (done in Lua harness):** dash left/right breaks the crate on that side, a charged blast breaks a brick above, and a block listed after an enemy in the hitbox still breaks before the enemy is defeated (HTML order). The Lua attack now runs two passes, blocks then enemies, as HTML does.
    - **Still open:** HTML-vs-LÖVE state/frame comparison on generated Stomper maps, execution in a LÖVE runtime (no executable is available here), PR30.6 stays `[~]`. The two Lua harnesses run in CI as the `lua-stomper` job (`.github/workflows/tests.yml`, lupa on Python 3.12).
    - **Next:** add an animation-frame fixture with an injected clock on the HTML side (`_resolveEntityAnimTile`), comparing resolved tile IDs with Lua `Entities.resolveTile`, including the death hold-last-frame case. The hurt x-ordering gap is fixed. PR30.7 stays partial until LÖVE execution is verified.

### PR30 Recommended Order

1. PR30.1 asset metadata and FX animation-ID contract; establish legacy baseline fixtures from PR30.6 before runtime changes.
2. PR30.2 collectible physics, pickup state, and HUD accounting.
3. PR30.5 generic FX bindings, configuration UI, and event lifecycle for all entity types.
4. PR30.3 overlay composition and animated tile/FX rendering.
5. PR30.4 spike-block and shooting-face behavior.
6. PR30.7 Lua/LÖVE parity remediation from the Phase 30 review.
7. PR30.6 cross-runtime regression coverage and legacy compatibility gate.

- [~] **Task KI — Known Issues: Kenney 16x16 Entities, Stomper Trace, Chains, Spikes** *(High)*
  - [x] KI-1: Kenney 16x16 Right Chain Block entity does not move to the right. (Fixed: falling branch of the moving-block update called `isSolid` without `callerEntity`, so the block's own footprint snapped it back; now passes `e`.)
  - [x] KI-2: Kenney 16x16 coin blocks and framed coin blocks do not use the Kenney 16x16 coin entity sprites. (Fixed: the block-content sprites ("coin-gold", "ui-heart-full", "kenney-16x16:bomb") were not packed into the atlas, so they drew as magenta; the exporter now includes them. Verified visually.)
  - [x] KI-3: Kenney 16x16 explosives blocks do not use the Kenney 16x16 bomb sprite ("kenney-16x16:bomb"). (Fixed: same atlas-packing cause as KI-2. Verified visually.)
  - [x] KI-4: Kenney 16x16 heart blocks do not use Kenney 16x16 hearts. (Fixed: same atlas-packing cause as KI-2; "ui-heart-full" is kept. Verified visually.)
  - [x] KI-5: The blue overlay is missing from the Stomper player entity during spin jump or spin attack. Sprite "Stomper_Player_trace" is a trace sprite that must be composited with the spin jump/attack sprite animation. (Fixed: the renderer already composites the trace over roll and spin_jump frames; the sprite was never packed into the atlas, so it drew as magenta. Now packed by the exporter. Verified visually.)
  - [ ] KI-6: Stomper player gets stuck on chain sprites. Use the walking animation while climbing these. (Fixed, pending playtest: climb-down was zeroed each frame because holding down on a grounded chain ran the Stomper's duck logic; that path is skipped while climbing. Climb now works on up and down chains: Y is clamped between the anchor block's edge and the moving brick. Grip starts only when the Stomper's centre is inside the chain's own column. Jumping off a vertical chain with a blocked top pushes sideways out of the column for 0.3s. Horizontal chains: jump is a real jump that clears the chain above, and holding down drops onto the chain below. Chain blocks are indestructible (spin dash, spin jump, stomp, blasts, star), and destroyed chains no longer grip. Chain bricks and their anchor blocks are always solid (no walking or falling through, no grab when jumping past an end block). Horizontal chains grip only the rope between the two end blocks, and pressing down on one drops instead of stomping. Reaching the top of an up chain keeps the Stomper on the chain, under the brick: the top-of-chain jump-off needs a fresh press, so climbing up on a held jump no longer ejects it. Holding down on a yellow or metal ladder climbs down instead of ducking. Stomper uses the walk pose on chains. Not yet playtested.)
  - [x] KI-7: New Kenney 16x16 Chain sprite addendum tiles do not draw when placed on a foreground layer. (Verified by the user on the Rocky Roads addendum tiles. Fix applied: tile IDs were resolved with a registry that returned 0 for IDs registered after the last index build, so the cell was stored empty. `getTileIndex` now registers on demand and `SPRITE_ADD` registers the sprite's tiles.)
  - [x] KI-8: Kenney Pixel Platformer entities for Toaster Spikes Left, Right, and Down are missing. Only the Toaster Spikes "Up" entity is available. (Fixed: entities panel registers all four directions; stomper-runtime test updated.)



## Phase 31: Captured Development Progress and Stabilization Checkpoint

This is a catch-up ledger of implemented changes visible in the current code,
not a claim that every change was made during this documentation pass. Refer
to section 9 of Review.md for architecture findings and evidence boundaries.

### 31A. Implemented changes since the last review

- [x] **Task PR31.1 — Capture Stomper HTML Runtime Integration**
  - Player modes now include charged duck/blast, stomp, spin/dash, spin jump,
    wall interaction/wall jump, and associated attack/FX paths. Walk/climb,
    ladder and chain interactions, trace composition, and directional attacks
    have specialized handling rather than relying on generic animations.
  - Stationary versus crate-dropped collectibles, stable crate-aware gem
    totals, collected-only door requirements, pickup accounting, directional
    spike backing/overlay composition, shooter timing/projectiles, and FX
    lifetimes are implemented and covered by focused behavior fixtures.
  - **Evidence:** engine/renderer templates, Stomper YAML sheets, entity
    definitions, and tests/stomper-runtime.mjs. Continues PR30.1–PR30.5.
  - **Boundary:** PR30.6 remains partial; PR30.7 remains open. KI-6 chain
    behavior has code/test coverage but its requested interactive playtest is
    still outstanding; do not mark that acceptance complete from Node alone.

- [x] **Task PR31.2 — Capture New Entity Families and Source-Specific Art**
  - Kenney 16x16 player/enemy/item/block/goal variants and Kenney Pixel
    Platformer entities are grouped by source. Added directional toaster
    spikes, oriented enemies, chain variants, and composite decorations/doors.
  - Source-specific block contents, spent sprites, break particles, springs,
    conveyors, ladder segments, flags, bombs, keys, and coins retain their
    own visual references. Atlas collection includes runtime-spawned and
    secondary art, including the Stomper trace and configured HUD/FX sprites.
  - Rocky Roads sheets and addenda supply terrain, props, HUD, and effect
    sequences; stable saved tile IDs are retained. Tile IDs added after index
    creation now register on demand instead of silently becoming empty cells.
  - **Evidence:** editor/entities-panel.js, utils/assets.js, editor/state.js,
    export/exporter.js, editor/rendering-worker.js, assets/tiles, Node fixtures.

- [x] **Task PR31.3 — Capture Yielding and Modal Rendering Suspension**
  - Preview opens a loading/progress view before serialization and yields
    before expensive work. Sprite bitmap creation uses concurrent batches of
    50 with event-loop yields between batches; atlas work reports progress.
  - Preview reuses its packed atlas instead of packing/encoding it twice;
    temporary bitmaps close in cleanup paths and preview Blob URLs are
    revoked when the modal unmounts.
  - Opening a modal pauses the map rendering worker through an explicit
    set-render-paused message; palette processing yields and debounces work.
  - **Evidence:** exporter, shell, canvas-editor, rendering-worker,
    palette-manager. These are implemented mitigations, not measured claims
    that every expensive stage is nonblocking. Follow-up PR31.10 is open.

- [x] **Task PR31.4 — Capture Level Recording, Playback, and Cutscenes**
  - Preview Record/Stop/Play controls communicate with the sandboxed game;
    completed recordings persist in project.recordings with events, sampled
    frames, duration, level/start context, and timestamps.
  - The Recordings view imports, renames, and deletes recordings. Start-screen
    demo selection and per-level post-completion cutscene assignment exist.
    Restart/reset and frame synchronization retain level/camera context.
  - New recording snapshots carry runtimeVersion, activeSpikeBlocks,
    kenneyIdleTime, and kenneyIdleFrame for timing diagnosis. These counters
    are diagnostic data, not playback inputs that overwrite the controller.
  - **Evidence:** editor/recordings.js, editor/project-panel.js,
    RecordingManager in engine.js.tpl, exporter preview/start-screen code.
  - **Boundary:** recordings are input/player-camera snapshots, not videos or
    full world-state replays. Follow-up PR31.11 covers the explicit contract.

- [x] **Task PR31.5 — Capture Current Overworld Authoring and Runtime**
  - Overworld has a normalized layered document, typed tile storage,
    layer visibility/locking, painting/selection tools, node/link properties,
    palette search/favorites/recent tiles, and mobile-aware panels.
  - Runtime navigation, node progression/locking, cleared-level persistence,
    level entry/return, and rendering paths are present in the HTML engine.
    Overworld entities and recording start context are supported in code.
  - **Evidence:** editor/overworld.js, editor/state.js,
    utils/overworld-regression.js, engine/renderer templates.
  - **Boundary:** this captures implemented capabilities, not closure of every
    OW27/OW28 acceptance criterion. Shared panel extraction, indexed usage,
    production-path tests, collaboration, and cross-export parity remain open.

- [x] **Task PR31.6 — Capture Project/View Menu and HUD Workflows**
  - View navigation exposes Project and Recordings; Project manages project
    import/download, level import, Save Map/Import Map as Level, duplication,
    switching, naming, local saves, start-screen options, and cutscene links.
  - HUD controls include lives/health separation, gems, keys, coins, level
    number, elapsed time, active powerup, layout presets/custom positions,
    and source-specific heart/coin/lives previews. Export/editor zoom and
    asset rescaling have explicit settings.
  - **Evidence:** shell.js, project-panel.js, properties-panel.js,
    utils/hud-styles.js and HTML renderer. Lua does not yet honor all settings.

- [x] **Task PR31.7 — Capture Sheet-Driven Behaviors and FX Defaults**
  - Project interaction sheets edit enemy/obstacle/block attacks, player
    damage, item contents/drops, conveyor carrying, and spring bouncing.
    CSV import/export and sparse overrides use INTERACTION_RULES_SET.
  - Character/enemy YAML configuration, named entity/FX frame metadata,
    subtype/type FX defaults, per-instance inherit/disable/override bindings,
    and source-specific content variants are implemented.
  - **Evidence:** interaction-sheets.js, block-contents.js,
    default-effects-sheets.js, utils/assets.js, engine.js.tpl.
  - **Boundary:** editor defaults and HTML defaults are still duplicated;
    arbitrary CSV round-trips and Lua sheet parity need dedicated tests/schema.
    See PR31.12; do not infer universal data-driven behavior from UI presence.

- [x] **Task PR31.8 — Capture Timing and Kenney Idle Resolution**
  - HTML simulation advances in fixed 1/60 s steps with a bounded accumulator;
    rendering remains separate. Physics values scale with the level tile size.
  - Kenney running uses double-tap state; poses resolve after collision so a
    landed player is not sent through a generic idle loop. Resolving a tile
    does not itself advance or turn the idle actor; missing-state fallback
    holds frame 2 and render-time tile animation cannot override idle poses.
  - Final idle contract: five seconds on frame 2, a 120 ms burst and one turn,
    then another full five-second hold. Movement leaves idle and re-entry
    starts a fresh hold; spike clocks are independent.
  - **Evidence:** Node tests at 30/60/120 Hz, real floor/block physics, full
    game-loop/spike/draw-pass integration, and the user's Recording 2 in
    tests/fixtures/recordings/Recorded_no2.psproj.json (28.461 s, 852 frames). Recorded turns
    occur at approximately 5.085, 10.217, 15.315, 20.447, and 25.546 s.
  - **Conclusion:** user-confirmed resolved. No Safari-specific timer defect
    or spike-induced idle acceleration was established. Earlier cache fixes
    are preventive delivery hardening, not a proven explanation of that report.

- [x] **Task PR31.9 — Capture Runtime Delivery Hardening**
  - Preview/export fetches templates using unique request URLs and no-store;
    critical editor/export module URLs are versioned. Service-worker updates
    bypass the HTTP script cache. Current cache is platformer-studio-v33 (asset relocation checkpoint).
  - Template fetches use network-first retrieval with one canonical offline
    copy, avoiding unbounded cache growth from request nonces. GET-only cache
    handling and the sandboxed preview boundary remain intact.
  - Source contracts reject a missing/replaced Kenney idle controller or
    renderer guard before a self-contained HTML bundle is accepted.
  - **Evidence:** index.html, app.js, shell.js, exporter.js,
    runtime-fixtures.js, sw.js. This is not full offline coverage or behavioral
    proof of every export profile; PR29.6 and PR30.6 remain outstanding.

### 31B. Highest-value follow-up work (not implemented in this pass)

- [~] **Task PR31.10 — Measure and Budget Expensive Authoring Processes** *(High)*
  - Status (2026-11-04): `utils/perf-budget.js` records bounded timing rings per process name and flags budget overruns. `serializeMap` (`serialize-map`, 250 ms budget) and `exportAsZip` (`export-zip`, 4 s budget) are instrumented. Samples are readable via `window.__platformerTimings()`. `tests/perf-budget.mjs` passes. Outstanding: bitmap collection, palette transforms, atlas packing, import, and Overworld redraw instrumentation; time-budgeted chunking with cancellation/generation IDs; measured small/large project numbers on desktop and iOS.
  - Instrument serialization, bitmap collection, palette transforms, atlas
    packing/encoding, ZIP creation, import, and Overworld redraw separately.
  - Prefer time-budgeted chunks and explicit cancellation/generation IDs;
    discard stale results safely, release resources in finally blocks, and
    resume the editor worker after success, failure, or cancellation.
  - Move only measured bottlenecks to workers. Preserve the existing
    postMessage/OffscreenCanvas fallback rather than requiring SAB or COOP.
  - **Acceptance:** reproducible small/large-project measurements on desktop
    and iOS; progress paints before heavy work, cancellation leaves no orphan
    bitmaps/URLs, and a modal never leaves rendering permanently suspended.

- [~] **Task PR31.11 — Specify and Test Recording Fidelity** *(High)*
  - Status (2026-11-04): exported recordings declare `version: 1` and a `capabilities` block (`inputReplay: true`, `diagnosticFrames`, `wholeWorldPlayback: false`). The runtime `RecordingManager.play()` refuses files declaring a version newer than `RECORDING_SCHEMA_VERSION` (1) with a console warning instead of replaying them with guessed rules. Outstanding: retention bounds, playback comparison through pause/restart/level transitions/cutscenes, and divergence reports (time, level, expected vs actual state).
  - Define input demo, player/camera correction, diagnostic snapshot, and
    full replay as distinct capabilities. Current implementation is the first
    three; do not label it deterministic whole-world/video playback.
  - Version the recording schema and runtime/behavior contract; preserve old
    recordings with explicit compatibility handling. Specify memory/retention
    bounds without silently dropping user data; support idle-only recordings.
  - Compare recording/playback through pause, restart, level transitions,
    Overworld start, cutscenes, end-of-stream, and changed behavior versions.
  - **Acceptance:** divergence reports identify time/frame, level, expected
    state, and actual state; user recordings remain importable and diagnostic
    fields do not override live gameplay clocks.

- [~] **Task PR31.12 — Centralize Interaction and Timing Contracts** *(High)*
  - Status (2026-11-04): CSV parsing and serialization moved to `utils/csv.js` (pure). `parseCsvDetailed` reports an unterminated quoted cell, and `applyCsv` in `editor/interaction-sheets.js` refuses the whole file instead of applying a partial table. `tests/csv.mjs` covers round-trip (commas, quotes, embedded newlines, CRLF/CR), blank lines, trimming, short rows, and malformed input. Outstanding: a single declarative rule schema feeding the editor sheets and the HTML/Lua defaults, sparse-override precedence tests, and explicit animation units.
  - Use one declarative schema for rule keys, values, defaults, descriptions,
    and migration. Feed editor sheets and generated HTML/Lua defaults from it
    rather than maintaining parallel hardcoded matrices.
  - Add CSV round-trip/invalid-value tests and sparse-override precedence
    tests. Represent animation units explicitly (seconds, milliseconds, fps)
    and keep pose resolution side-effect-free where possible.
  - **Acceptance:** every editable rule maps to a runtime-supported key;
    malformed CSV yields a useful diagnostic and cannot partially corrupt
    rules; default changes agree across editors and supported export profiles.

- [x] **Task PR31.13 — Keep Evidence and Documentation Current** *(Medium)*
  - **Checkpoint (2026-11-06):** Current checkpoint, dated implementation evidence, Review.md section 13, and docs/task-audit.md reconcile this pass. Open product/parity/browser work stays open; old dated claims are retained as history and superseded by the active checkpoint.
  - After each feature/fix checkpoint, update task status, source locations,
    acceptance evidence, known limitations, and review cross-references.
  - Separate implemented, automated-tested, source-validated, browser-tested,
    and user-confirmed claims; do not promote hypotheses to root causes.
  - **Acceptance:** new changes have a named ledger entry; open parity/playtest
    work remains visible, and no current summary contradicts its fixtures.

### 31C. Existing blockers and recommended order

1. **History integrity:** PR29.1 / PR-020 — animation state/frame edits still
   bypass commit/history; fix grouped commands and round-trip undo tests first.
2. **Executable quality gates:** PR29.3, PR29.9, PR30.6 — exercise real asset
   loading, atlas production, editor workers, standalone and embedded HTML,
   mobile inputs, and state-frame assertions. Source tokens are supplementary.
3. **Export trust/parity:** PR30.7 and PR29.8 — keep Lua limitations visible;
   close entity-backed collision, player modes, coin/HUD/projectile/animation
   gaps with executable LÖVE fixtures. Retain trusted-script boundaries.
4. **Processing and delivery:** PR31.10, PR29.2, PR29.6 — budget long tasks,
   index/cache Overworld lookups and counts, and derive/validate offline assets.
5. **Shared contracts:** PR31.11–PR31.12, PR29.10 — recording/schema versioning,
   rule/default parity, and loader-time asset metadata diagnostics.
6. **Workflow consistency:** PR29.4–PR29.5, PR29.7 — shared panel shell,
   actionable diagnostics, localization, keyboard/touch accessibility.
7. **Deferred scope:** PR29.11–PR29.12 — operation-level collaboration and
   approved product-contract implementation only after the correctness gates.

**Do not close:** PR30.6/PR30.7, KI-6, the full OW27/OW28 parity program, or
PR29.3 simply because a focused Node suite passes. This documentation update
changes no game/editor runtime behavior.


### Asset organization follow-up — PR31.14

- [x] **Task PR31.14 — Remove Active Dependencies on the Attachment Folder**
  - Moved 168 registered palettes to assets/palettes and seven shared license
    documents to assets/licenses/ansimuz. IDs, palette contents, license
    contents, and exported archive license paths remain unchanged.
  - Moved four referenced project/recording files to tests/fixtures/projects
    and tests/fixtures/recordings. Updated tests, the inspection script,
    documentation, and embedded fixture license references.
  - Updated catalog URLs and added the relocated runtime files plus the
    palette registry to service-worker precaching; cache bumped to v33.
    The explicit list now has 351 existing local paths. This supersedes the
    earlier 175-path count, but does not close missing Stomper coverage.
  - Kept legacy attachment-URL matching solely for migrating older saved
    projects; the application does not fetch those old SFX paths. Unreferenced
    attachments were not moved or deleted.
  - **Acceptance evidence:** node tests/asset-paths.mjs and node
    tests/stomper-runtime.mjs pass. The new asset-path suite checks palette
    parsing, runtime asset/license existence, fixture paths, precache inclusion,
    and legacy SFX migration. Future bundled dependencies belong in project
    asset/fixture folders, not the attachment staging folder.

## Phase 32: Review Follow-Up (2026-11-04, review cycle 2)

Converts every finding (F-1 to F-12) and enhancement (E-A to E-G) in Review.md
section 10 into a task. Status markers use the same rules as earlier phases:
`[x]` implemented with the evidence named, `[~]` partial, `[ ]` outstanding.

- [x] **Task PR32.1 — Worker Smoke Test (E-A, F-1)** *(High)*
  - Status (2026-11-04): `tests/worker-smoke.mjs` runs the real worker source in a Node VM with stubbed globals, places a tile through `update-sprites-batch` and `update-map`, renders two frames, and fails on any logged render error. It asserts a `drawImage` call for the placed tile. Mutation check: removing the worker's `findTileById` makes it exit 1.
  - Evidence: automated test only.
  - Load `editor/rendering-worker.js` in Node with stubbed `self`, `OffscreenCanvas`,
    and message events. Render one sample map with tiles and sprites.
  - Fail on any thrown error or `[Worker Render Error]` log.
  - **Acceptance:** a missing helper in the worker fails `node tests/` without a browser.

- [x] **Task PR32.2 — One Tile-Lookup Contract for Worker and Modules (E-B, F-2)** *(Medium)*
  - Status (2026-11-04): took the test option. `tests/worker-smoke.mjs` compares the worker's `findTileById` with `utils/tile-index.js` on duplicate, missing, and falsy IDs. Generating the worker copy is deferred.
  - Evidence: automated test only.
  - Either generate the worker copy from `utils/tile-index.js` or add a test that
    runs both implementations on the same fixtures and compares results.
  - **Acceptance:** changing `findTileById` semantics in one place fails a test if the other copy differs.

- [~] **Task PR32.3 — Runtime Document-Write Assertion and Alias Detection (E-D, F-3; carries PR29.1)** *(High)*
  - Status (2026-11-05): alias detection is done. `tests/state-direct-writes.mjs` exports `findAliases` and `aliasWriteRules` and checks one-level aliases of `map`, `project`, `sprites`, `sounds`, `midiFiles`, and `overworld`. A built-in self-check requires `m.width = 1` through an alias to be flagged and `m.selection = null` to pass. Output: 54 files scanned, 12 with document aliases. Runtime assertion now built (2026-11-05, see PR33.3): `utils/doc-guard.js` under `?devcheck`. Browser acceptance is partly met (2026-11-05): under `?devcheck` the guard is live and the boot, `undo`, `redo`, and `addLayer` report no violations (PR33.2). Still open: an alias write (`const m = state.map; m.x = ...`) reported in a real page, since the browser probe so far used a root reassignment.
  - Evidence: automated test (alias self-check, `tests/state-direct-writes.mjs`); runtime guard unit test (`tests/doc-guard.mjs`, 11 cases). Browser run of the guard still open.
  - Add a dev-only check (query flag or `?devcheck`) that reports writes to document
    roots (`map`, `layers`, `sprites`, `entityAnimations`, `levels`, `overworld`)
    made outside `commit()`, naming the control.
  - Extend `tests/state-direct-writes.mjs` to catch one-level aliases
    (`const m = state.map; m.x = ...`).
  - **Acceptance:** a deliberate alias write fails the Node test; the dev-only assertion reports the same write in a browser run.

- [~] **Task PR32.4 — Undo Verification for Remaining Commands (F-4; carries PR29.1)** *(High)*
  - Status (2026-11-05): `tests/level-undo.mjs` makes one tracked commit each for `LAYER_UPDATE`, `ENTITY_ANIMATION_SET`, and `SPRITE_DELETE`, then checks undo restores and redo reapplies the document (automated). `tests/reference-integrity.mjs` covers `LEVEL_DELETE` reference repair (undo not checked; the history patch functions are stubbed there). Still open in Node: `NARRATIVE_UPDATE`, `TERRAIN_SET_*`, `LEVEL_DELETE` undo, and any other command that uses the generic JSON-patch history path, because the real `fast-json-patch` package is not available to Node tests. Browser undo is still open.
  - Status: `LAYER_MOVE_CONTENT` (Move to Foreground) is implemented and guarded by
    `tests/state-direct-writes.mjs`. Node test `tests/layer-move-history.mjs` found a real bug: the `LAYER_` snapshot used a JSON round-trip, so undo turned flat `Int32Array` layers into plain objects. Both snapshot sites now use `cloneValue` (service worker bumped to v45). The test covers flat and nested layers, undo, and redo. Outstanding: browser undo/redo for it and for
    `ENTITY_ANIMATION_SET`, `SPRITE_DELETE`, `LAYER_UPDATE`, `NARRATIVE_UPDATE`; the
    terrain-set and grid/collision audit.
  - **Acceptance:** each listed command undoes and redoes to the same saved document in the browser.

- [x] **Task PR32.5 — Decide UI Selection State Versus Document State (F-3)** *(Medium)*
  - Decision (2026-11-05): `activeLayerIndex` is view state, not document data. Undo does not need to restore it, and it is not a document root for the guard. The header of `tests/state-direct-writes.mjs` lists it as transient, with the reason. Direct writes are in `editor/layers.js` (`handleSwitch`, `layer-focus`), `editor/diagnostics-panel.js`, `editor/shell.js` (default layer), and `app.js` (start layer). `editor/state.js` also writes it inside the layer move, delete, and restore paths; those paths are store-internal and already keep it in step with the document.
  - Evidence: source check (guard header and writer list above).
  - `editor/layers.js` writes `state.activeLayerIndex` directly (`layer-focus`,
    `handleSwitch`). Decide whether this is view state: if so, list it as an explicit
    exemption with a reason in `tests/state-direct-writes.mjs`; if not, route it through a command.
  - **Acceptance:** the guard's exemption list records every direct write that is intentionally allowed.

- [x] **Task PR32.6 — Browser Check for Move to Foreground (F-4)** *(High)*
  - Paint tiles on two layers, run Move to Foreground, undo, then redo. Confirm the
    canvas and the layer list match each step.
  - **Acceptance:** one recorded browser session with the expected cell counts.
  - Evidence (2026-11-05, `?devcheck` preview, Chromium headless): Background 1 painted with 3 cells, Background 2 with 2. Move to Foreground on Background 1 gave BG1 0 / FG 3. Undo (⟲) gave BG1 3 / FG 0. Redo (⟳) gave BG1 0 / FG 3. BG2 stayed at 2. `__docViolations` = 0 throughout. Counts came from a new devcheck-only read handle, `window.__psState` (set by `applyDocumentGuards`, inert without `?devcheck`). The 10 console errors were the websim host runtime, which logs "no websim host frame" when the preview URL is opened directly. The browser was closed after the run.

- [x] **Task PR32.7 — Remove the Root Scratch Script (F-10)** *(Low)*
  - Status (2026-11-04): `tmp_check.py` deleted. A workspace search found no code references, only the Tasks.md and Review.md mentions.
  - Evidence: source check.
  - Delete `tmp_check.py` from the project root, or move the useful check into
    `tests/` with a clear name and assertions.
  - **Acceptance:** no debug scripts remain in the project root.

- [x] **Task PR32.8 — Correct Stale Stomper Precache Claims (F-9)** *(Low)*
  - Status (2026-11-04): Review.md section 9 now marks the ten-path omission as
    superseded and PR-019 as resolved in code. Tasks.md PR29.6 records the Stomper
    pairs as precached (`sw.js` ~L406–415; `tests/sw-coverage.mjs` passes).
  - Evidence: source check and `node tests/sw-coverage.mjs`. No browser evidence.

- [~] **Task PR32.9 — Derive the Offline Asset Manifest From One Source (E-F, F-8; carries PR29.6)** *(Medium)*
  - **Checkpoint (2026-11-06):** Extended service-worker coverage to every export module and to existence of every precache entry; content hashes now read binary bytes. sw.js v74 canonicalizes module build queries, handles offline refresh rejection, bypasses API traffic, and only deletes this app’s caches. tests/sw-behavior.mjs covers these paths. Manifest generation and cold offline browser boot remain.
  - Status (2026-11-05, evidence: automated test mutation check): the catalogs in `utils/assets.js` and `editor/lospec-palettes.js` use literal paths, which `tests/sw-coverage.mjs` scans. Removing one catalog sheet's precache line makes the test fail with that path named; restoring it passes (302 referenced, 385 precached). Still open: flagging optional versus required assets, and the generated list.
  - Generate the `LOCAL_ASSETS` list from the same catalogs `utils/assets.js` and the
    palette registry use, or check the two for equality in `tests/sw-coverage.mjs`.
  - Flag optional versus required assets.
  - **Acceptance:** adding a sheet to the catalog without precaching it fails the test.

- [x] **Task PR32.10 — Cold-Offline Browser Check (F-8, F-12; carries PR29.6)** *(Medium)*
  - In a browser run, load the editor, go offline, reload, and confirm the editor
    shell, the palette, and the Stomper sheets render.
  - **Acceptance:** one recorded session naming the browser and the cache version.
  - Evidence (2026-11-05, Python Playwright, Chromium 154.0.8037.0, cache `platformer-studio-v60`): the editor loaded online with a controlling service worker, then the context went offline and the page reloaded. Results: title PlatformerStudio, 10 tab-switch buttons, 5 layer rows, 45 palette tiles, `#main-canvas` present, 0 request failures, and the SW still controlling. The `?devcheck` run then loaded `loadDefaultAssets()`, and all 5 Stomper sheets (`stomper-player`, `-enemies`, `-terrain`, `-world`, `-objects`) had frames and images (5/5). Script: `/tmp/h/offline.py`, not part of the project.

- [x] **Task PR32.11 — Retry and Named Errors for Relative Dynamic Imports (F-6; carries F27.13)** *(Medium)*
  - Status (2026-11-04, evidence: automated test + source check): `utils/module-loader.js` exports `importUtilModule` (for `utils/` files) and `importModuleFrom(baseUrl, path, label)` (caller-relative). Every raw `import()` outside the loader now goes through `importWithRetry`: `project-panel.js`, `shell.js`, `autosave.js`, `app.js`, `command-palette.js`, `midi-panel.js` (Ogg decoder, cache reset on failure), `palette.js` (`yaml`; `ui.js` now a static import, no cycle). `tests/module-loader.mjs` fails on any raw `import(` outside the loader. `CACHE_NAME` v48.
  - Route the relative `storage.js` and `assets.js` loads in `project-panel.js`,
    `shell.js`, and `autosave.js` through `importWithRetry`, passing a URL resolved
    from `import.meta.url`.
  - **Acceptance:** `tests/module-loader.mjs` covers a relative specifier, and a failed load shows a named message.

- [~] **Task PR32.12 — Surface MapPack and Sheet Diagnostics in the Panel (E-E, F-7; carries PR29.10)** *(Medium)*
  - **Checkpoint (2026-11-06):** utils/asset-diagnostics.js records per-sheet loader issues; Diagnostics includes severity, source YAML, tile ID and message. Successful reload removes stale issues. Removed false 64x64 warnings for non-MapPack sheets. tests/asset-diagnostics.mjs covers records and dispatch. Focus can select an existing tile, but an exact YAML-entry editor/focus target is still missing.
  - Status: `utils/assets.js` logs entry-level issues to the console (`MapPackMeta[index]`
    plus the ID). Outstanding: add these as diagnostics-panel entries whose focus target is the YAML entry.
  - **Acceptance:** a malformed YAML entry appears in the diagnostics panel with the exact entry.

- [x] **Task PR32.13 — Replace Blocking Dialogs With an Accessible Helper (E-C, F-5; carries PR29.7)** *(Medium)*
  - Status (2026-11-04, evidence: automated test + source check): `utils/dialogs.js` provides `showAlert`, `askConfirm` (with `danger`), and `askText` on a native `<dialog>` (modal focus trap, Escape cancels, focus returns to the opener). Every `alert`/`confirm`/`prompt` in `editor/`, `export/`, and the root is converted (zero remain; the count was about 34 call sites, not 20). Callers that now await were made `async`. `tests/native-dialogs.mjs` checks the helper against a DOM stub and fails on any bare dialog call. Not yet verified: how the dialogs look and behave in a real browser (PR32.14). `CACHE_NAME` v48.
  - Add `askConfirm` and `askText` (Promise-based, with focus trap and focus return).

    Replace the `alert`, `confirm`, and `prompt` calls under `editor/` (about 20 sites),
    starting with recording rename and delete and project load and delete.
  - **Acceptance:** no `alert(`, `confirm(`, or `prompt(` remains in `editor/` except as
    an explicit allowlisted entry with a reason, and a Node check enforces it.

- [~] **Task PR32.14 — Headless Browser Harness (E-G, F-12; carries PR29.3)** *(High)*
  - Status (2026-11-05, evidence: browser run): `tests/browser/harness.py` passed at desktop 1440×900 and phone 390×844 (about 150 s): Stomper sheets 5/5 at both viewports, Overworld regression 11/0, phone overflow 0px, no page or console errors. Re-run 2026-11-05 after the `state.js` guard refactor: desktop and phone both passed (the full run exceeds the 180 s tool limit, so each viewport ran on its own through a `/tmp` wrapper around `harness.py`). The `?devcheck` boot is clean (see PR33.2). Still open: the tile-placement and non-blank canvas assertion.
  - Add a dependency-light browser check (through `tools.bash` or the browser tools)
    that loads the real import map and worker, places a tile, and asserts the canvas is non-blank.
  - **Acceptance:** the harness runs on demand and reports pass or fail with the page's console errors.

- [x] **Task PR32.15 — Triage the Partial Backlog (F-11)** *(High, process)*
  - **Checkpoint (2026-11-06):** docs/task-audit.md inventories every remaining named top-level open/partial task with priority, owner role, scope and next action. Existing overlapping IDs are preserved and cross-referenced. Owner roles indicate responsibility, not a named person’s commitment.
  - For each top-level `[ ]` and `[~]` item, record one of: next action with an
    owner and scope, blocking reason, or closure with evidence. Start with Critical
    and High items.
  - **Acceptance:** no `[~]` item lacks a remaining-work list, and no `[ ]` item lacks a priority.

## Phase 33: Review Follow-Up (2026-11-04, review cycle 3)

Converts every open finding (F-13 to F-20) and enhancement (E-1 to E-8) from
Review.md section 11 into a task. Phase 32 is re-checked against cycle 3:
PR32.1, PR32.2, PR32.7, PR32.11, and PR32.13 are closed with the evidence
recorded there. PR32.3, PR32.4, PR32.5, PR32.6, PR32.8, PR32.9, PR32.10,
PR32.12, PR32.14, and PR32.15 are not closed. PR32.8 was marked `[x]` earlier
without a current check, so it is re-verified before it counts.

- [~] **Task PR33.1 — Pixel-Level Worker Check (E-1, F-15)** *(High)*
  - Status (2026-11-04): `tests/worker-smoke.mjs` records `drawImage` arguments and asserts placement. A tile in cell (0,0) composites at dest (0,0). A tile added at cell (2,1) composites at dest (32,16). The sprite crop reads from sheet origin with the 2 px gutter. Pixel sampling is still open: Node has no canvas implementation here, so colours are not checked.
  - Evidence: automated test (placement by argument, not pixels).
  - Render one fixture map through the worker VM into a recording canvas, sample
    a few pixels, and compare them to expected colours from the sprite fixtures.
  - **Acceptance:** a wrong-colour or misplaced tile fails `node tests/`.

- [~] **Task PR33.2 — Headless Browser Smoke Script (E-2, F-12, F-14)** *(High)*
  - Status (2026-11-05, evidence: browser run): a `?devcheck` session on the preview loaded the editor with 0 console errors. Boot recorded 0 document violations. A deliberate root reassignment (`state.overworld = state.overworld`) threw `[devcheck] state.overworld reassigned outside commit()` and was recorded, so the guard is live. Then `undo`, `redo`, and `addLayer` ran with no new violations, and the command log recorded `LAYER_ADD`. Not yet done: the script file itself, the palette, tile placement, reload, and offline steps, and a level switch under devcheck. The Diagnostics panel was not opened (the View menu did not respond to a click in that session).
  - One script run from `bash` with Playwright when available: load `/`, check
    the palette renders, place one tile, undo, reload, and confirm offline start
    after the service worker installs. Skip cleanly when Playwright is absent.
  - **Acceptance:** the script runs in CI-like conditions and prints pass/fail per step.

- [~] **Task PR33.3 — Runtime Document-Root Guard (E-3, F-3)** *(High)*
  - Status (2026-11-05, evidence: Node test, suite): built. `utils/doc-guard.js` holds a trusted-scope counter (`trusted`, `trustedAsync`), the devcheck flag, and `installDocumentGuard`. `editor/state.js` exports `commit`, `undo`, `redo`, `deserializeMap`, `switchLevel`, `resizeMap`, `resizeOverworld`, `normalizeProjectDocuments`, `repairProjectReferences`, and `cleanupSprites` as trusted wrappers around `*Unchecked` bodies. Under `?devcheck`, reassigning or writing `project`, `map`, `overworld`, or `sounds` outside trust throws and is recorded in `__docViolations`. The R80 proxy path was dead code (`applyImmutableProxies` was never called) and is now replaced. `tests/doc-guard.mjs` (11 cases) covers flag off, alias write, reassign, delete, trust scope (also across await), typed-array exemption, and the flag parser. Limits are documented in the module: nested writes are static-scan only, and proxied roots are not `===` to the raw level objects. Browser run (2026-11-05): under `?devcheck` the boot records 0 violations, a root reassignment throws and is recorded, and `undo`, `redo`, and `addLayer` leave no new violations (PR33.2). Also cleaned up: the R80 proxy path (`createImmutableProxy`, `wrapStateProperty`, `WATCHED_KEYS`, and the R70 `__warnIfNoCommit` helper) was never reachable and is removed. `installDocumentGuard` is idempotent, with a Node case (12 cases total). Still open: a level switch under devcheck, and an alias write reported in a real page. Fixed (2026-11-05): under `?devcheck` the guard's Proxy made `serializeMap()` fail (`DataCloneError` in autosave, because `sounds` is a guarded root). `utils/doc-guard.js` now exports `unguard()`, and `serializeMapData` passes `unguard(state.sounds)`. Autosave/IndexedDB save verified in the browser, and `tests/doc-guard.mjs` has a regression case (13 cases). Harness re-run (2026-11-05, after the entity-layer repair and `sw.js` v59): desktop and phone-390x844 both passed (Stomper 5/5, Overworld 11/0, phone overflow 0px).
  - Add a development-only proxy over `state.map`, `state.overworld`, and
    `state.project` that throws on direct writes made outside `commit()`.
    Coordinate with PR32.3, which owns the alias scan.
  - **Acceptance:** an alias write (`const m = state.map; m.width = 1`) throws in dev mode.
  - Design note (2026-11-05, not built): `state.js` writes the roots directly in about 21 load, normalize, and command sites, and `app.js:36` bootstraps `state.map`. A Proxy `set` trap alone would flag those. The guard needs a trusted scope: a depth counter that `commit()` and the load paths raise while they run, so only editor-code writes are reported. PR32.3's alias scan already catches the same pattern statically, so this guard is the runtime backstop. Build it behind a `?devcheck` flag, with a Node test that toggles the flag.

- [x] **Task PR33.4 — Split and Test the Exporter (E-4, F-17)** *(Medium)*
  - **Status (verified 2026-11-17, Node):** the orchestration and resource paths are exercised by `tests/phase51-resources.mjs` (stage-by-stage failure injection with the real `exportAsZipData`); the pure builders are tested by `tests/export-builders.mjs` and `tests/zip-structure.mjs`. Browser ZIP download not run.
  - **Checkpoint (2026-11-06):** Format separation and direct generator fixtures implemented; see PR34.8. Actual ZIP packaging and full browser orchestration remain, so this item is not closed.
  - Split `export/exporter.js` (3,258 lines) into one module per output format,
    with a shared core. Add a fixture test per format that checks the generated
    file list and required entry points.
  - **Acceptance:** no behaviour change; each format has a test.

- [x] **Task PR33.5 — Worker Tile Lookup Contract (E-5, F-2)** *(Medium)*
  - Status (2026-11-05): closed by a behavioural drift guard that runs on every test pass. `tests/worker-smoke.mjs` compares the worker's `findTileById` with `utils/tile-index.js` on fixed cases and on a seeded fuzz of 400 rounds (duplicate, missing, null, and mixed-type IDs, edited in place between lookups). Mutation-checked: making the worker copy return the last match exits 1. Generating the worker copy from the module is not done; the acceptance allows the checked-on-every-run form.
  - Evidence: automated test (mutation-checked).
  - **Acceptance:** either generated or checked in CI on every run.

- [~] **Task PR33.6 — MapPack and Sheet Diagnostics Panel (E-6, F-7)** *(Medium)*
  - **Checkpoint (2026-11-06):** Loader issues now reach Diagnostics with source and message; see PR32.12. Exact YAML-entry focusing remains.
  - Status (2026-11-04): structured MapPack issues exist and go to the console (PR29.10).
    The panel itself is PR32.12.
  - **Acceptance:** see PR32.12.

- [x] **Task PR33.7 — Busy Guard for Destructive Handlers (E-7, F-19)** *(Medium)*
  - Status (2026-11-05): `runExclusive(key, fn)` in `utils/dialogs.js` drops a repeat call with the same key while the first is pending, and releases the key on settle or throw. Applied to layer delete (`editor/layers.js`), sprite remove (`editor/palette.js`), and level delete (`editor/project-panel.js`). `tests/busy-guard.mjs` checks overlap drop, a different key not blocked, release after settle, release after throw, and that each handler calls `runExclusive`.
  - Evidence: automated test. Live double-click behaviour is not checked in a browser.
  - While a confirm or prompt is open, ignore repeated clicks on the same
    destructive control. Start with delete level, delete layer, and remove sprite.
  - **Acceptance:** a double click issues one confirm and at most one delete.

- [x] **Task PR33.8 — Derived Service-Worker Bump Check (E-8, F-20)** *(Low)*
  - Status (2026-11-04): `tests/sw-coverage.mjs` hashes every precached file (except `sw.js`) and compares it with `tests/sw-cache-baseline.json`. A content change without a `CACHE_NAME` change fails the test (mutation-checked: appending a comment to `utils/dialogs.js` exits 1). Refresh the baseline with `SW_BASELINE_UPDATE=1 node tests/sw-coverage.mjs` after the bump.
  - Evidence: automated test (mutation-checked).
  - Hash the contents of every `LOCAL_ASSETS` file in `tests/sw-coverage.mjs` and
    fail when the hash changes but `CACHE_NAME` does not. Store the last
    accepted hash next to the test.
  - **Acceptance:** changing a precached file without bumping `CACHE_NAME` fails the test.

- [ ] **Task PR33.9 — Overworld Authoring UI (F-13)** *(High)*
  - The contract test covers commands, not controls. Track the OW27 UI items
    (node properties, graph editor, prefab and stamp tools, multi-layer panel)
    under this finding. Do not close F-13 through the contract test alone.
  - **Acceptance:** each OW27 UI item has a visible control and a browser or
    interaction check.

- [~] **Task PR33.10 — Browser-Only Verification List (F-14)** *(Medium)*
  - Status (2026-11-04): listed in Review.md section 11. Dialog focus and look,
    live undo, offline start, and worker pixels are open. PR33.2 is the vehicle.
  - **Acceptance:** each item is checked in a browser session or marked unverified in its task.

- [~] **Task PR33.11 — Comment the Remaining Modules (F-16)** *(Medium)*
  - Status (2026-11-04): documented `editor/state.js` (commit pipeline), the
    worker message protocol and render loop, `utils/module-loader.js`,
    `utils/dialogs.js`, and `tests/overworld-contract.mjs`. Remaining: the other
    `editor/`, `utils/`, `export/`, and `tests/` modules, by file size.
  - **Acceptance:** every module has a header that states its role and each
    non-obvious function has a comment on how it works.

- [ ] **Task PR33.12 — Dialog Cancel-Path Browser Check (F-18, F-19)** *(Low)*
  - Confirm each converted destructive flow in a browser: Cancel and Escape leave
    the document unchanged, and OK applies once. Covers rename, delete, and export.
  - **Acceptance:** recorded per flow in the PR33.2 script or a manual checklist.

- [~] **Task PR33.13 — Black Map Canvas After Preview (user bug report)** *(High)*
  - Symptom: the map editor canvas turned black after the preview game ran.
  - Cause not confirmed. A fresh sandbox map stayed blue after Preview, Play was disabled in the preview modal, and no console errors appeared. Source review ruled out serialization writes, bitmap transfers, pause/resume ordering, and canvas remounts.
  - Leading hypothesis: the editor's 2D context was lost while the preview game used GPU and canvas memory. The worker uses an opaque (`alpha: false`) canvas, so a lost context shows black. The worker now listens for `contextlost` and `contextrestored`, skips frames while lost, and rebuilds chunk and tile caches on restore.
  - Evidence: automated test (`tests/worker-smoke.mjs` context-loss block; removing the `contextLost` guard fails it). Unverified in a browser.
  - **Acceptance:** in the live preview, run the game (Play, with some tiles painted) and close it. The editor canvas keeps its tiles. Repeat with a large map. If the black screen still reproduces, record the console output and `chrome://gpu` status and open a new task.



### 34. Review Cycle 4 Tasks (2026-11-05)

Tasks from `Review.md` section 12. IDs F-21 to F-31 and E-9 to E-12 refer to that section.

- [x] **Task PR34.1 — Map Resize Is Undoable, Capped, and Atomic** *(High)*
  - Problem found in the Node probe: `resizeMap` ran through `trusted()` with no `commit()`, so undo reverted only the background and left the map at its new size. An uncapped request (`resizeMap(1e5, 1e5)`) ran out of heap, and the old in-place loop could leave layers at mixed sizes after a mid-loop failure.
  - Fix: `MAP_RESIZE` command in `commitUnchecked` builds every new layer before assigning any. A `map_size` history snapshot stores width, height, and layers together, so one undo reverts the whole resize. `MAX_DOCUMENT_DIMENSION` = 20,480 per side (raised from 256 on 2026-11-05 at the user's request). `resizeMap` and `resizeOverworld` return false on an invalid size and change nothing. The regular-map W/H inputs carry `max` and report refused sizes.
  - Loading clamps oversized dimensions (`normalizeDocument`), and the validator reports `dimension-too-large` as a warning.
  - **Acceptance:** resize is undoable and redoable; refused sizes change nothing; typed and array layers keep their sizes; the 35-suite Node loop passes.
  - **Evidence (2026-11-05):** `tests/map-resize.mjs` (9 cases, including the overworld resize and cap, and the earlier-command survival check). Probe before the fix: after undo, `w/h 8 6`; the huge resize ran out of heap. After the fix: after undo, `w/h 4 3` with the earlier background kept; the huge resize returns false.
  - **Progress (2026-11-05):** `sw.js` is `platformer-studio-v70`, bumped for the `editor/state.js` and `utils/document-schema.js` change. `tests/sw-coverage.mjs` passes.

- [~] **Task PR34.2 — Restore Text Zoom in the Viewport Meta Tag** *(Medium)*
  - Review cycle 13 (R23-10): the 390 by 844 touch gesture run has not been done in a browser.
  - **Progress (2026-11-18):** a browser load at 390×844 (one navigate, snapshot, close) shows the viewport meta as `width=device-width, initial-scale=1.0` with no zoom lock, the page renders, and there are no console errors. The pinch and touch gesture run is still open.
  - **Checkpoint (2026-11-06):** The viewport already permits scaling in the supplied tree. Preserved it. Touch gesture acceptance remains unverified; no browser session was run under the project browser-use rules.
  - `index.html` sets `maximum-scale=1.0, user-scalable=no`, which blocks text zoom for low-vision users (WCAG 1.4.4). The overworld touch work (OW27.6) already uses `touch-action: none` on the canvas, so page pinch-zoom is not needed for editing.
  - Remove `maximum-scale` and `user-scalable=no`. Confirm that canvas pinch and two-finger pan still work on a phone viewport and that the page does not zoom under them.
  - **Acceptance:** the viewport meta allows user scaling; canvas gestures still work on a 390×844 touch viewport (checked in the PR33.2 script).
  - **Checkpoint (current):** `index.html` no longer carries `maximum-scale` or `user-scalable=no`. The Rust/WASM export's `index.html` (`export/rust-export.js`) also had them and is fixed; `tests/rust-export.mjs` and `tests/preview-trust.mjs` pass. Still outstanding: the 390×844 touch gesture run (browser, PR33.2).

- [~] **Task PR34.3 — Accessible Names and Roles for Toolbar, Canvas, and Dialogs** *(Medium)*
  - **Checkpoint (2026-11-06):** Added map-tool labels/pressed states, named canvas/panels/size fields, a polite status live region, labelled native dialogs, and shell modal focus trapping/restoration with background inertness. Global tool/undo shortcuts ignore modal and editable contexts. Live screen-reader, iframe focus, and phone checks remain.
  - `index.html` has no `aria-` attributes. `editor/shell.js` has 7 and `editor/toolbar.js` has 1. The canvas has no role or label, and the tool buttons and map-size inputs have no accessible names beyond visible text.
  - Add labels to icon-only buttons, `role`/`aria-label` on the canvas and panels, `aria-live` on the status line, and focus return after dialogs (`utils/dialogs.js`).
  - **Acceptance:** the PR33.2 browser script can find every toolbar control by its accessible name; the status line is announced.

- [x] **Task PR34.4 — Gate Diagnostic Console Output Behind `__DEV__`** *(Low)*
  - **Checkpoint (2026-11-06):** Transport diagnostics now use utils/dev-flags.js debugLog; SpriteManager already had a development gate. Production hook/log gating is checked by tests/dev-flags.mjs and source review.
  - `editor/state.js` line ~91 (`[SpriteManager] Active Blobs`) logs in production. `editor/canvas-editor.js` lines ~46, 50, and 53 log transport mode on every start.
  - Route them through the existing `__DEV__` gate or the diagnostics panel.
  - **Acceptance:** a production load writes no `console.log` from the editor except errors and intentional warnings.

- [x] **Task PR34.5 — Document and Test the Scriptable and Preview Trust Model** *(Medium)*
  - **Checkpoint (2026-11-06):** docs/trust-model.md documents script and iframe privileges. export/preview-protocol.js allowlists outbound controls and validates inbound source/origin/type. tests/preview-trust.mjs tests the protocol, executes the actual runtime script method, and inventories editor dynamic-compilation paths.
  - `export/templates/engine.js.tpl` (line ~1393) builds scriptable entity functions with `new Function`. This is intentional: the author writes the script, and it runs in the exported game. The trust boundary is not written down.
  - `export/exporter.js` (line ~359) sends recording-control messages with `postMessage(..., '*')` into a preview iframe that has no `allow-same-origin`. Only control types are sent, so this is low risk, but the choice is undocumented.
  - Write the boundary into `docs/` or the exporter header. Add a test that the preview message types are the allowlisted set, and that a scriptable entity runs only inside the generated runtime.
  - **Acceptance:** the trust model is documented; a test fails if a new message type or a new script-running path appears without an update to the list.

- [x] **Task PR34.6 — One Dev-Flags Module for Debug Globals** *(Low)*
  - **Checkpoint (2026-11-06):** utils/dev-flags.js owns development flags and optional state/timing hooks. Removed the global write override and canvas history global; bootstrap, asset loading, commands and drag writes use lexical trusted scopes. tests/dev-flags.mjs and tests/doc-guard.mjs pass. The documented async trusted-scope limitation remains a separate review concern.
  - Thirteen `window.X =` assignments exist. `window.__IMMUTABLE_OVERRIDE` is set in `editor/canvas-editor.js`, `editor/state.js`, `utils/assets.js`, and `app.js`, and it changes immutable-proxy warning behaviour. `window.__psState` and `window.__platformerTimings` are also debug hooks.
  - Move all debug hooks into one `utils/dev-flags.js` module that reads `__DEV__` and the `?devcheck` flag. Production builds should expose no override.
  - **Acceptance:** `grep 'window\.__'` finds only the dev-flags module; a production load leaves `__IMMUTABLE_OVERRIDE` unset.

- [x] **Task PR34.7 — Shared Versioned Storage Helper for localStorage** *(Low)*
  - **Checkpoint (2026-11-06):** utils/local-storage.js provides safe text/JSON/removal helpers, versioned JSON envelopes with legacy reads, and one storage diagnostic. Re-exported from utils/storage.js; migrated every direct editor localStorage caller, including tutorial and recent commands. Standalone game progression retains its independent guarded storage, so exported files remain self-contained. tests/local-storage.mjs covers blocked getters, malformed/future JSON, and serialization errors.
  - Nineteen `localStorage` calls use nine keys (`ps_theme`, `ps_locale`, `ps_nextId`, `ps_project_namespace`, `ps_overworld_recent`, `ps_overworld_favorites`, `ps_tutorial_seen`, `ps_autosave_time`, `ps_storage_version`), each with its own JSON parse and no shared quota or privacy-mode handling.
  - Add `utils/storage.js` helpers `readJSON(key, fallback)` and `writeJSON(key, value)` that catch quota and disabled-storage errors and report one diagnostic. Migrate call sites one module at a time.
  - **Acceptance:** no call site parses `localStorage` directly; a test simulates a throwing `setItem`.

- [~] **Task PR34.8 — Direct Node Coverage for `export/exporter.js`** *(Medium)*
  - **Checkpoint (2026-11-06):** Exporter split into HTML builders and Lua world/entity/media/utility modules; exporter.js is about 1,420 lines. tests/export-builders.mjs imports real builders for modular HTML, self-contained runtime compilation, Lua file content, pruning and escaping; Stomper fixtures now import the actual Lua builders. Real exportAsZip orchestration, atlas PNG bytes, and downloadable ZIP contents remain untested.
  - `export/exporter.js` is 3,258 lines, the largest file, and no Node suite imports it directly. Only the export-validation fixtures and `tests/stomper-runtime.mjs` reach its output.
  - Split it by output format (HTML, Lua, ZIP packaging, preview) and add one fixture test per format that checks the generated file list and key content. This is Review E-4 and F-17.
  - **Acceptance:** each output format has a Node test; `exporter.js` is under 1,500 lines or split into modules each under that size.

- [ ] **Task PR34.9 — Overworld Lua Runtime Parity** *(High)*
  - `buildLuaMain` (`export/exporter.js`) has no overworld runtime. `utils/export-validation.js` warns `lua-overworld-parity-review`, and the Lua profile reports `overworld: 'review'`. HTML has the state machine, transitions, and progression (OW27.15, OW27.17), so Lua exports of an overworld project do not play the same graph.
  - Port the overworld state machine, graph-driven movement, and the transition payload to the Lua runtime. Add transition fixtures that run in a Lua interpreter available to the build, or a documented Lua-to-JS mirror, since the Lua runtime cannot run in Node today.
  - **Acceptance:** a Lua export of an overworld project reaches the same node states and transitions as the HTML fixture for the same graph; the parity warning is removed only when those fixtures pass.

- [x] **Task PR34.10 — Schema-Driven `normalizeDocument` and `normalizeLayer`** *(Medium)*
  - `utils/document-schema.js` now validates documents and drives placement modes and legacy-type aliases, but `normalizeLayer` and `normalizeDocument` in `editor/state.js` are still hand-written.
  - Derive field defaults and repairs from `DOCUMENT_SCHEMA`, `LAYER_SCHEMA`, and `ENTITY_SCHEMA`, and let `tests/document-schema.mjs` assert that each repair the schema declares is applied. This completes OW27.1.
  - **Status (partial):** `tests/schema-repairs.mjs` loads the real `editor/state.js` and checks (1) every key `normalizeLayer` writes is in `LAYER_SCHEMA`, (2) every persisted key `normalizeDocument` writes is in `DOCUMENT_SCHEMA` (`selection` is transient and excluded), and (3) declared repairs apply on load. It found two real gaps, both fixed: `kind` was undeclared in the schema, and an array passed the `variables` repair (the validator rejects arrays; `normalizeDocument` now does too). Progress (2026-11-14): layer defaults (name, opacity, scroll speeds, placement mode) come from `LAYER_SCHEMA` `default` entries, the background colour from `DOCUMENT_SCHEMA.level.bgColor.default`, and the per-kind tile size from `DEFAULT_TILE_SIZE` in `utils/document-schema.js`. Still open: the overworld tileset, the document name defaults, and the tile-size default are not yet schema-declared `default` entries. `sw.js` at v187.
  - **Acceptance:** every repair in `normalizeDocument` has a schema entry and a test; `editor/state.js` has no field defaults that are absent from the schema.
  - **Evidence (2026-11-07, Node):** `normalizeLayer` now reads `LAYER_SCHEMA` defaults for every flag (missing flags take the default; present values keep their coercion). `normalizeDocument` reads `DOCUMENT_SCHEMA` (overworld `tileset`), `DEFAULT_DOCUMENT_NAME`, `DEFAULT_TILE_SIZE`, and `DEFAULT_FALLBACK_LAYER` from `utils/document-schema.js`. `tests/schema-repairs.mjs` asserts each repair, including the fallback layers for both kinds.

- [ ] **Task PR34.11 — Run the Browser Harness Where Playwright Is Installed (R22-01)** *(Medium)*
  - Cycle 12 addition (R22-01): the preview sandbox regression passed the whole Node suite. Add a browser smoke that opens the preview in a sandboxed frame (no `allow-same-origin`) and fails when the card never clears.
  - `tests/browser/harness.py` (PR29.3) checks page errors, same-origin 4xx/5xx, the overworld regression, Stomper sheets, and horizontal overflow at desktop and 390×844. The sandbox used for this cycle has no Playwright, so the harness has not run in this cycle.
  - Run it in an environment with Playwright and Chromium, record the result in the PR33.2 progress note, and add the PR34.2 and PR34.3 checks to it.
  - **Acceptance:** the harness passes on desktop and phone viewports, and its output is recorded in Tasks.md.


- [~] **Task PR34.12 — Total-Cell Budget for Large Maps** *(High)*
  - **Checkpoint (2026-11-06):** Added MAX_DOCUMENT_CELLS = 4,194,304 as a provisional conservative allocation ceiling, preserving the 20,480-per-side cap. Resize, normalization, import preflight, direct size/layer commands, new-map creation and extra imported entity layers check before allocation. Huge imports are refused before replacing state. tests/map-resize.mjs verifies no revision/dirty/data changes on refusal and supports 2048x256x7. Device calibration and aggregate project/pixel budgets remain; this default is not claimed as user-approved or measured device capacity.
  - The cap is per side, not per map. At 20,480 × 20,480 one cell count is 419,430,400. A typed layer (`Int32Array`) is about 1.6 GB, and a three-layer map is about 5 GB. An array-based layer needs far more. A resize to the cap can exhaust memory and crash the tab, even though the size check passes.
  - Add a total-cell budget (width × height × layer count) checked in `resizeMapUnchecked`, `resizeOverworldUnchecked`, and the load path. Refuse with a clear message before allocating. Pick the budget with the user.
  - Check that the render path (chunks, sprite blits) stays responsive on a large level. Canvas size and the worker's chunk planner must cope with at least one large map.
  - **Acceptance:** a resize that would exceed the budget is refused without allocating and leaves the document unchanged; a test covers the refusal; the chosen budget is documented.

- [~] **Task PR34.13 — Prune Empty Layers Before Preview and Export** *(Medium)*
  - **Checkpoint (2026-11-06):** Generator fixtures exposed and fixed an additional omission: the root active-level copy was not pruned. It now follows project.levels and overworld, with root scripts included in reference checks. tests/export-builders.mjs proves the pruned layers reach the actual Lua builder. Downloaded ZIP bytes and live preview equivalence remain unverified.
  - Rule (user decision, 2026-11-05): a tile, entity, mask, or decoration layer is dropped from the preview and export payload only when it is NOT referenced by any script (by id or name) AND has no tile, entity, or mask content. The project and the saved file keep every layer.
  - Exception: the first layer of each level is always kept, even when empty, because `engine.js.tpl` `getTile(name)` falls back to `layers[0]`. Dropping it would change what that fallback reads.
  - A script that indexes layers by number (`layers[`) turns pruning off for that payload, because removing a layer would shift the indices it relies on.
  - Code: `utils/layer-pruning.js` (`pruneEmptyLayers`), called from `previewGame()` and `exportAsZipData()` in `export/exporter.js` after `serializeMap()`. `serializeMap()` itself is unchanged, so saves are unaffected.
  - **Acceptance:** an export of a project with empty layers contains none of them; the preview and export output match for every visible layer; a Node test covers the pruning rules and the layer-reference check.
  - Progress (2026-11-05): pruning module and `tests/layer-pruning.mjs` (9 cases) pass. Wiring in both export paths is in place. Not yet verified: the bytes of a real exported ZIP and the browser preview. Overworld layers follow the same rule, which the user should confirm. Stays `[~]` until those checks run.
- [~] **Task PR34.14 — Device-Size Warning for Large Maps** *(Medium)*
  - A non-blocking "Large for this device" label in the map-size row when a level's cells (width × height × layers) or its full-map canvas pixels (width × tileSize × height × tileSize) exceed the limit for the device tier. It does not block editing.
  - Tier: a touch-first pointer or a viewport narrower than 900 px uses the small limits. `navigator.deviceMemory` is NOT used, because it is not available on iOS Safari and is not verified elsewhere. Limits sit in one constant set in `utils/device-limits.js` and are provisional estimates, not measured device limits. They are to be revised after real-device tests (see PR34.12 and PR34.16).
  - Code: `utils/device-limits.js` (`assessMapSize`, `deviceTier`), `editor/shell.js` (`mapSizeWarning`), `tests/device-limits.mjs`.
  - **Acceptance:** a level above the recommended size shows the label; a smaller level shows nothing; the thresholds live in one constant with a comment on how they were chosen; the threshold logic is covered by a Node test.
  - Progress (2026-11-05): label and tier logic are in; `tests/device-limits.mjs` passes. Not verified on a real phone, tablet, or iOS device. The 1024 × 40 × 7 map at 32 px is flagged on the small tier only. Stays `[~]` until device tests run.
- [~] **Task PR34.15 — Chunked Rendering for Large Levels** *(High)*
  - **Checkpoint (2026-11-06):** Source review confirms the worker already uses 16x16 chunks and viewport culling; the earlier no-chunking claim was incorrect. Added a 64 MiB / 512-entry LRU for chunk surfaces plus a bounded planning cache. tests/worker-smoke.mjs exercises byte accounting, recency, eviction, empty metadata and oversized entries. Pixel equivalence, rapid-scroll queue bounds, runtime margins and device measurements remain.
  - Split each layer into fixed-size chunks (for example 16 × 16 tiles, as SMW-style level chunks do). Draw only chunks that overlap the viewport plus a margin. Cache chunk canvases with a fixed cap and least-recently-used eviction. Invalidate a chunk when a cell in it changes. Do not build one full-map canvas per layer.
  - The margin must cover parallax layer offsets and the farthest enemy or hazard travel, so nothing pops in at the edge.
  - Depends on PR34.12 (budget) and PR34.16 (data layout). Keep the chunk size and margin in one constant with a comment on how they were chosen.
  - **Acceptance:** a 1024 × 40 level with 7 layers never allocates a canvas wider than the view plus margin; the output for visible cells matches a full render (pixel comparison in the browser harness); chunk-cache memory stays under the fixed cap while scrolling across the whole level; the margin test covers the maximum parallax offset.
- [~] **Task PR34.16 — Memory Optimization Investigation** *(Medium)*
  - **Checkpoint (2026-11-06):** Added reproducible tests/bench/memory.mjs and docs/memory-baseline.json for both requested sizes, comparing nested arrays, Int32, Uint16, Uint8 masks, sparse maps, chunk maps, shared empty buffers and lazy empty layers. No saved format changed. Node heap/arrayBuffer/raw-layout JSON measurements are documented in Review.md section 13; browser normalization peaks and production serialization sizes remain.
  - Candidates, all unmeasured in the browser: `Uint16Array` tile indices when the tile-ID space fits in 16 bits (check `utils/tile-index.js`); `Uint8Array` for masks; chunked or sparse storage aligned with PR34.15; avoiding the normalized copy made on load (the Node probe read about 2.3 MB for 7 layers at 1024 × 40, against about 1.15 MB for one typed copy, which suggests two copies, not yet verified); one shared zero buffer for empty layers; lazy allocation of layers.
  - Baseline (Node probe, single run, 2026-11-05): 1024 × 40 × 7 = 286,720 cells; typed Int32 ≈ 1.15 MB per copy; array-of-arrays heap rose from 4.6 MB to 9.3 MB; serialized JSON typed 0.58 MB, arrays 1.44 MB.
  - **Acceptance:** each option is measured for heap and serialized size at 1024 × 40 × 7 and at 2048 × 256 × 7, with numbers recorded in Review.md; no saved-file format change lands without a schema version bump and a migration test.
- [x] **Task PR34.17 — Pixel Adventure Import: License and Provenance Gate** *(High)*
  - Source: `https://github.com/Ray706/Pixel-Adventure`, a web re-implementation whose zip holds `src/*.js`, `data/levels.json` (18 levels), `Tasks.md`, `Review.md`, `ATTRIBUTION.md`, and the Pixel Frog art. Its ATTRIBUTION.md states that the upstream Unity project (salloom-domani) has no root license for project code. The Pixel Frog artwork is CC0 1.0.
  - Before any code or level data is copied, confirm who owns the code and whether it may be reused in this project. If it may not, reimplement from documented behavior and use the CC0 art only, keeping attribution.
  - **Acceptance:** a dated note in Review.md records the owner and the license decision; no source file or level JSON is copied before that decision.
  - **Reuse note:** the particle and one-way behaviour of the Pixel Frog platforms (PR34.22) uses values read from the Ray706 source under this decision.
  - **Closed (2026-11-06):** Raymond Curtis Dukes states that the Ray706 repository source code is Copyright (C) 2026/11/06 and may be reused under the MIT license. This decision is recorded in Review.md F-37 and CREDITS.md. The Unity project's ownership and license are not claimed here. Behavior remains reimplemented from the values in 34B; Pixel Frog sprites are CC0 1.0.
- [x] **Task PR34.18 — Import Obstacle and Hazard Entities** *(High)*
  - Split (2026-11-11): one task per entity, PR34.18a–PR34.18i below. Each has its upstream values (read from `src/game.js` and `src/render.js` in the Ray706 zip) and an acceptance check. PR34.18 closes when all nine are `[x]`.
  - Gap check (grep, 2026-11-05): this editor's `ENTITY_DEFS` (`editor/entities-panel.js`) and engine already have saws (`track_saw`, `saw`), moving and falling platforms (`moving_platform`, `falling_brick_spike`, `falling_grey_block`), spikes, `pop_up_spikes`, `chain_block`, and save points (`save_point`). Missing: Trampoline, Fan, Fruit collectibles, breakable Boxes (partial matches exist), Arrow (static upward knockback trap), Spike Head and Rock Head (moving heads with route direction and wall waits), Spiked Ball (pendulum on a chain), and Fire (solid base, lethal flame only, on/off timing).
  - Port only the missing types, mapped to existing kinds where one already fits. Keep the upstream's timing and speed values from its serialized data, verified against the upstream source before use.
  - Note: the upstream has no enemy, projectile, or powerup code (its R12–R15). Do not add placeholder behaviors for those.
  - **Acceptance:** each new subtype appears in the palette with a source-derived default; a Node test covers each behavior's timing; no existing entity changes behavior.
- [x] **Task PR34.18a — Pixel Frog Trampoline** *(Medium)*
  - Upstream (src/game.js, src/render.js, read 2026-11-11): solid trap, collider 1.55 × 0.48 tiles. A landing from above sets vy = 37 tiles/s, starts a 0.4 s bounce timer, shakes the camera, and emits 7 dust particles. Idle sprite `Traps/Trampoline/Idle.png`. While bouncing, `Traps/Trampoline/Jump (28x28).png` plays at 16 fps. Frame size 28×28, drawn at 1.75 tiles.
  - New kind: `pf_trampoline`. Atlas: `pfpa:traps-trampoline-idle`, `pfpa:traps-trampoline-jump-28x28`.
  - **Acceptance:** a Node test checks that landing sets vy to 37 and the bounce timer to 0.4 s, and that the jump frame runs for 0.4 s; the palette entry shows the idle frame; existing spring and bounce entities are unchanged.
  - **Built:** `pf_trampoline` (palette, `export/templates/pixel-frog-traps.js.tpl`, engine hooks, renderer, exporter atlas). `node tests/pixel-frog-traps.mjs` passes; `tests/stomper-runtime.mjs` and `tests/preview-scaling.mjs` pass. Not ported: the landing camera shake and the 7 dust particles (no shake helper or trap particle path yet). The landing sound is a placeholder (`jump`), not a sound slot. In-game bounce is unverified in a browser.

- [x] **Task PR34.18b — Pixel Frog Fan** *(Medium)*
  - Upstream: starts Off. The fan toggles every 5 s. While On, it pushes a player whose centre is within 1.25 tiles horizontally and whose y lies between the fan y and fan y + 14 tiles: vx += 30 × dt, vy += 90 × dt. On draws `Traps/Fan/On (24x8).png` at 8 fps; Off uses `Traps/Fan/Off.png`. Wind particles spawn every 0.12 s while On.
  - New kind: `pf_fan` (starts Off, 5 s period, 24×8 frames drawn at 1.5 × 0.5 tiles). Atlas: `pfpa:traps-fan-off`, `pfpa:traps-fan-on-24x8`. The period and start state are upstream values; the owner can change them in the editor.
  - **Acceptance:** a Node test checks the 5 s toggle, the push amounts while On, and that no push applies when Off or outside the column; the palette entry shows the Off frame.
  - **Built:** `pf_fan` (palette, starts Off by default, `startOn` and `period` props) in `export/templates/pixel-frog-traps.js.tpl`, with the push applied in `engine.js.tpl` (`updatePixelFrogTrap`). Wind puffs start every 0.12 s while On and use the platform dust sprite, since the atlas has no wind sprite. `node tests/pixel-frog-traps.mjs` passes, including the 5 s toggle, the push amounts, the column limits, and wind timing. Not done: Lua export for the trap kinds (same as PR34.18a), and an in-browser check of the fan push on the player.

- [x] **Task PR34.18c — Pixel Frog Fruit** *(Low)*
  - Upstream: fruit is a collectible item with sprite `Items/Fruits/<name>.png` and a `Collected.png` frame. Dropped fruit falls with gravity 42 tiles/s² and damping vx × 0.985 per frame, and lands on solid tiles. Collecting one adds 1 to the fruit count and shows "FRUIT +1".
  - New kinds: one `pf_fruit_<name>` per atlas entry `pfpa:items-fruits-<name>` (apple, bananas, cherries, kiwi, melon, orange, pineapple, strawberry).
  - **Acceptance:** a Node test checks that dropped fruit lands on a tile top and stops; the fruit count rises by 1 per pickup; each fruit kind appears in the palette.
  - **Built:** 8 `pf_fruit_<name>` palette items (`type: 'item'`) with the idle frames animated in the engine. Drop physics, damping, and landing live in `export/templates/pixel-frog-fruit.js.tpl` (`pixelFrogFruitStep`). Pickup adds to `inventory['pf_fruit_<name>']` (count via `pixelFrogFruitCount`), plays `collect_item`, and never heals. The "FRUIT +1" pop is a text effect (`drawFxText` in `renderer.js.tpl`). `node tests/pixel-frog-fruit.mjs` covers landing, wall stop, gravity, damping, pickup count, palette, and atlas frames. Not done: the fruit count is not shown in the HUD (the spec doesn't ask for it), the Lua export for fruit, the Collected sound slot (see the collectibles task), and an in-browser check of the pop.

- [x] **Task PR34.18d — Pixel Frog Boxes** *(Medium)*
  - **Built:** 4 `pf_box_*` palette obstacles (`editor/entities-panel.js`, source 'Pixel Frog'). Pure helpers in the new `export/templates/pixel-frog-boxes.js.tpl`, loaded after the fruit template by `export/exporter.js` (both bundle paths), `tests/stomper-runtime.mjs`, and `tests/preview-scaling.mjs`. Engine: boxes are solid obstacles, hit from the R117 head-bump check (`hitPixelFrogBox`), a rider standing on top is launched at vy -20 tiles/s, and the break removes the box with Break debris. The box fruit is a physics drop (`pf_fruit_<name>`, kind picked at random, because the spec names no kind). Box 1 and Box 3 drop their fruit on break and Box 2 drops one per hit. `pf_box_empty` reuses the Box 1 frames, since the atlas has no EmptyBox art. `node tests/pixel-frog-boxes.mjs` passes. Not done: the Lua export for boxes, an in-browser check of the bump and drop, and the Box debris sound (uses `block_hit` until a sound slot is set).
  - Upstream boxes: `Box1` and `EmptyBox` take 1 hit, `Box2` and `Box3` take 5. Each hit gives a 0.22 s hit animation and bumps a player standing on top to vy = 20. On break: `Box1` drops 3 fruit, `Box3` drops 7, `Box2` drops 1 fruit per hit. Break plays debris from `Items/Boxes/<variant>/Break.png` and the box is removed. Size: 1.3 × 1.25 tiles (`EmptyBox` 1.25 × 1.25).
  - New kinds: `pf_box_1`, `pf_box_2`, `pf_box_3`, `pf_box_empty`. Atlas: `pfpa:items-boxes-box<N>-idle`, `-hit-28x24`, `-break-28x24`. Hit and break counts come from the values above.
  - **Acceptance:** a Node test checks the hit counts, the fruit drops per variant, the top-bump vy of 20, and that a broken box is removed; the palette shows all four variants.

- [x] **Task PR34.18e — Pixel Frog Arrow** *(Low)*
  - **Built:** `pf_arrow` (palette, `export/templates/pixel-frog-traps.js.tpl`, engine hook in `updatePixelFrogTrap`). Idle frame is static. The first touch starts the 0.3 s hit (4 hit frames at 0.06 s), knocks the rider up at `knockback` tiles/s (default 12, a placeholder for the owner to pick), then the arrow is spent. `node tests/pixel-frog-traps.mjs` covers the touch, the timing, the second touch, the palette idle frame, and the art size. Not done: the Lua export for trap kinds (same as 18a and 18b) and an in-browser check of the knockback.
  - Upstream: an Arrow starts with a static idle frame (`Traps/Arrow/Idle (18x18).png`, 5 frames). Touching it once triggers a 0.3 s hit animation (frames 5–8 at 0.06 s each) and then it deactivates. The upstream default direction is up (`[0, 1]`). Size 0.9 × 0.9 tiles, drawn at 1.125 tiles.
  - New kind: `pf_arrow` (upward knockback trap). Atlas: `pfpa:traps-arrow-idle-18x18`, `pfpa:traps-arrow-hit-18x18`. Knockback strength is not in the upstream source; the owner picks it. Other directions are not part of this task.
  - **Acceptance:** a Node test checks that the first touch triggers the hit and that the arrow deactivates after 0.3 s; a second touch does nothing; the palette shows the idle frame.

- [x] **Task PR34.18f — Pixel Frog Spike Head** *(Medium)*
  - Upstream (`isMovingHead`, `updateMovingHead`): a moving head with a route direction. Speed default 0.35. Acceleration is motionSpeed += 50 × dt up to speed × 50. When blocked, it reverses direction and waits 1 s (`waitClock = 1`). Its ray length is 1.3 tiles. Collider: 8-point polygon from `SPIKE_HEAD_COLLIDER`, which covers the spikes. Size 2.68 × 2.66 tiles, drawn at 2.625 tiles. Idle `Traps/Spike Head/Idle.png` (54×52); blink and hit frames by direction.
  - New kind: `pf_spike_head` with a route direction and wall waits. Atlas: `pfpa:traps-spike-head-idle`, `-blink-54x52`, `-<side>-hit-54x52`. Hurts by spike contact, not by crushing.
  - **Acceptance:** a Node test checks the 1 s wall wait, the reverse on block, and that spike contact hurts while a top-down crush does not; the palette shows the idle frame.
  - **Built:** `export/templates/pixel-frog-heads.js.tpl` (shared with rock head g). The head is a solid obstacle with a route direction, a 0.35 tile/s speed, and 50 px/s² acceleration. A wall reverses it and waits 1 s. Spikes hurt from the side or below; the top is safe. `tests/pixel-frog-spike-head.mjs` passes, and the palette and exporter include the idle, blink, and hit frames.
  - **Open:** the 8-point `SPIKE_HEAD_COLLIDER` polygon and the 1.3-tile ray are not implemented (the head uses its axis-aligned box). Blink period (3 s), blink length (0.4 s), hit length (0.4 s), and the top tolerance (0.25 tile) are our own values, not upstream ones. Speed and accel units are tiles/s and tiles/s², converted at 16 px per tile. Lua export and an in-browser check are not done.

- [x] **Task PR34.18g — Pixel Frog Rock Head** *(Medium)*
  - Upstream (`isRockHead`): a crushing head with a route direction. Speed default 0.4. Collider: 2 × 2 tile square. Blocked: reverses, waits 1 s, camera shake 0.16 s. Crushes the player when the head is blocked with the player between it and the wall. The player can ride the top (`player.ridingEntity`). Sprites `Traps/Rock Head/` (42×42): Idle, Blink, hit frames by direction. Drawn at 2.625 tiles.
  - The name in the task list is "Rock Head"; the owner's "Block Head" request refers to this entity.
  - New kind: `pf_rock_head`. Crush and ride both use the upstream rules above. Atlas: `pfpa:traps-rock-head-idle`, `-blink-42x42`, `-<side>-hit-42x42`.
  - **Acceptance:** a Node test checks the 1 s wait, the reverse on block, that a crush kills, and that a rider stays on top while the head moves; the palette shows the idle frame.
  - **Built:** `export/templates/pixel-frog-heads.js.tpl` (shared route core with spike head f). The head is a solid obstacle, 2 × 2 tiles, with a 0.4 tile/s speed. A wall reverses it, waits 1 s, and shakes the camera 0.16 s. A player caught between the head and a wall is crushed through the crusher hurt path. A rider standing on top is carried, and horizontal moves are pushed through collisions. `tests/pixel-frog-rock-head.mjs` passes. The palette shows the idle frame, and the exporter includes the rock-head frames.
  - **Open:** the ride uses the engine's `_rideCarrier` path, not `player.ridingEntity` (the spec name). Blink, hit, and top-tolerance timings are our own values. The 2.625-tile draw size is not applied yet (the head draws at its 2 × 2 collider). Lua export and an in-browser crush and ride check are not done.

- [x] **Task PR34.18h — Pixel Frog Spiked Ball** *(Medium)*
  - Upstream (`drawPendulum`, pendulum update): a ball on a chain pivoting around an anchor. Angle swing: thetaZero × 100 / w × sin(w × 0.5 × t) degrees, or a continuous circle when `circleMotion` is set. Ball collider 1.7 × 1.7 tiles. Ball sprite `Traps/Spiked Ball/Spiked Ball.png` spins at 2.5 rad/s. Chain: `Traps/Spiked Ball/Chain.png`, one link every 0.5 tiles along the rope. Upstream pendulum length, w, and thetaZero come from level data, which is not used, so the owner picks the defaults.
  - New kind: `pf_spiked_ball` with anchor, length, w, thetaZero, and an optional circle mode. Atlas: `pfpa:traps-spiked-ball-spiked-ball`, `pfpa:traps-spiked-ball-chain`.
  - **Acceptance:** a Node test checks the ball position at fixed times against the swing formula, the link count of ceil(length ÷ 0.5), and the 2.5 rad/s spin; the palette shows the ball on its chain. 
  - **Built:** `export/templates/pixel-frog-traps.js.tpl` (the Spiked Ball helpers, with `pf_spiked_ball` in the trap set) and `engine.js.tpl` (`createPixelFrogSpikedBall`, `updatePixelFrogSpikedBall`). The ball is not solid. Its collider is 1.7 tiles and follows the swing, and touching it hurts through `hurtPlayer('hazard')`. The renderer draws the chain (one link per 0.5 tiles) and the spinning ball (2.5 rad/s). `tests/pixel-frog-spiked-ball.mjs` checks the swing formula at fixed times, the link count, the spin, circle mode, and the atlas and palette wiring. The palette shows the ball frame, and the exporter includes the ball and chain frames.
  - **Open:** the defaults (rope 3 tiles, w 1.5, thetaZero 0.45, a 30 degree swing) and the circle-mode angle (thetaZero + w × t) are our own values, since upstream takes them from level data. The ball draws at its 1.7-tile collider size, and the chain link size (half a tile) is not checked against the sprite. Lua export and an in-browser swing and hurt check are not done.

- [x] **Task PR34.18i — Pixel Frog Fire** *(Medium)*
  - Upstream (`isFire`, fire state): the fire starts Idle (Off sprite). Touch arms it: 1 s arming, then On for 2 s, then Idle again. The 0.3 s hit state (`Traps/Fire/Hit (16x32).png`) plays when touched. The On flame (`Traps/Fire/On (16x32).png`) is lethal only inside `fireFlameRect`; the solid base is the fire's collider 0.9 × 1.45 tiles. Animation 8 fps.
  - New kind: `pf_fire` (solid base, lethal flame only, on/off timing). Atlas: `pfpa:traps-fire-off`, `pfpa:traps-fire-on-16x32`, `pfpa:traps-fire-hit-16x32`. This is the Pixel Frog fire; the Big Flame `rr_fire` and small `rr_flame` are unchanged.
  - **Acceptance:** a Node test checks the 1 s arm, the 2 s On window, that the flame is lethal only while On, and that the base stays solid; the palette shows the Off frame; `rr_fire` and `rr_flame` are unchanged.
  - **Built:** `export/templates/pixel-frog-traps.js.tpl` (`PF_FIRE`, the fire state, and the fire frame and flame helpers, with `pf_fire` in the trap set and a solid base) and `engine.js.tpl` (`createPixelFrogTrap` and `updatePixelFrogTrap`, timed trigger and lethal flame). The base is solid and 0.9 × 1.45 tiles. A touch arms the fire: 1 s arming with the 0.3 s hit frames first, then 2 s On with the 3-frame flame at 8 fps, then Idle. Touches during arming or On do nothing. The flame is lethal only while On. `tests/pixel-frog-fire.mjs` checks the arm, On, and Idle timing, the lethality, the solid base, the frame cycle, and the atlas, palette, and exporter wiring. The palette shows the Off frame. `rr_fire` and `rr_flame` are unchanged.
  - **Open:** the flame rectangle (1 × 2 tiles, rising from the base's bottom edge) and the 2 px touch margin are our own values; the spec gives neither. A rider standing on top of an On fire is burned, because the flame overlaps the top of the base. Lua export and an in-browser check of the timing and the burn are not done.

- [ ] **Task PR34.19 — Import Player Behaviors** *(Medium)*
  - Upstream player: acceleration and friction, gravity, coyote time, fixed and double jump, wall slide and wall jump, and surface behavior on Sand, Mud, and Ice (Sand and Mud sink and slow the player; Ice keeps momentum). The engine already has wall jump (grep found it). The grep found no coyote time, no double jump, and no sand/mud/ice behavior: verify each before porting.
  - Four alternate character skins from upstream (Mask Dude, Ninja Frog, Pink Man, Virtual Guy) can be added as spawn subtypes. The Kenney players stay.
  - **Acceptance:** each behavior has a Node test whose values come from the verified source; the skins appear in the spawn palette; the existing Kenney player spawns behave as before.
- [ ] **Task PR34.20 — Import Effects** *(Medium)*
  - Effects to check against what exists: run dust (the engine has dust code, so confirm it matches the upstream), landing and ice dust, fan wind particles, falling-platform debris, box hit and break frames, checkpoint flag animation, sand and mud particles, and confetti on completion.
  - Use a pooled particle list with a hard cap (the upstream caps at 180) and match the editor's existing reduced-motion behavior, if it has one.
  - **Acceptance:** particle count stays at or below the cap under stress; decorative motion is off when reduced motion is on; each effect has a regression check.
  - Checkpoint flag and confetti are specified in PR34.24 and PR34.25. Close those items here when those tasks land.

### 34B. Pixel Frog Hazard and Goal Behaviors (2026-11-05)

Scope: saws, moving and falling platforms, spikes, save points, and the trophy goal with confetti. Behavior source: the Ray706 upstream, `https://github.com/Ray706/Pixel-Adventure`, a web re-implementation of the Pixel Frog demo. Its nested archive `pixel_adventure__salloom__by_RaymondDukes706.zip` holds the code (`src/game.js`, `src/render.js`). The upstream level designs (`data/levels.json`) are not used. Its sprites are CC0 Pixel Frog art, already imported as `pfpa:` atlases under `assets/tiles/pixel-frog-pixel-adventure/`, so no new art is needed. Timings and frame rates below were read from the upstream source on 2026-11-05. Where the upstream has no value, the task says so and the owner chooses it.

Rules for every task in 34B:
- Each Pixel Frog behavior is a new entity kind or subtype with its own palette entry. Existing kinds are not edited, repointed, or re-sprited: `saw`, `track_saw`, `moving_platform`, `falling_grey_block`, `save_point`, `goal_flag`, the existing spike kinds, and every Kenney, Stomper, and other-source entity. Existing saves load unchanged.
- Each new kind runs in both the HTML and Lua exports. Lua behavior needs a LÖVE runtime check (PR34.9).
- PR34.17 is closed. The owner’s dated MIT reuse statement is recorded in Review.md F-37 and CREDITS.md. Behavior is reimplemented from the values below; upstream source and level data are not copied.

- [x] **Task PR34.21 — Pixel Frog Saws: Oscillating and Looping Kinds** *(Medium)*
  - Upstream behavior: an oscillating saw moves between two points with a sine ease, `progress = (sin(t × speed + phase) + 1) / 2`. A looping saw moves at constant speed through a closed list of waypoints. The blade cycles 8 frames at 12 fps (frame = floor(t × 12) mod 8). The upstream has no off state for saws. The track is drawn as chain links 0.5 tiles apart, rotated to the track direction.
  - New kinds: `pf_saw_oscillate` (two-point track) and `pf_saw_loop` (waypoint loop). Art: `pfpa:traps-saw-on-38x38` (8 frames) for the blade and `pfpa:traps-saw-chain` (8×8) for links. Track speed and endpoints are set in the editor. The upstream speed lives in its level data, which is not used, so the owner picks the default.
  - Diagonal tracks: the upstream draws any angle. Collision for rotated blades depends on R84 (Review.md line 53), so axis-aligned tracks ship first.
  - **Acceptance:** both kinds appear in the palette with `pfpa:` frames; a Node test checks blade position at fixed timesteps against the sine formula (oscillate) and the constant-speed loop (waypoints); link count is round(track length ÷ 0.5); the blade frame is floor(t × 12) mod 8; `saw` and `track_saw` saves load unchanged.

- [~] **Task PR34.22 — Pixel Frog Platforms: Oscillating and Falling Kinds** *(Medium)*
  - Upstream oscillating platform: moves between two points at `speed` (code default 5 tiles/s) and waits `waitTime` (code default 1 s) at each end. Sprite: 8 frames at 8 fps (floor(t × 8)), brown or grey. The upstream draws no chain for platforms.
  - Upstream falling platform: shows On (4 frames at 8 fps) while idle. Standing on it starts a 0.5 s timer. When the timer ends it shows Off and falls with gravity 38 tiles/s² from an initial vy of −1, and it is removed once it drops 6 tiles below the level bottom. While intact it emits one Dust Particle puff every 0.22 s.
  - New kinds: `pf_platform_oscillate` with `pfpa:traps-platforms-brown-on-32x8` or `pfpa:traps-platforms-grey-on-32x8` (style prop), and `pf_platform_falling` with `pfpa:traps-falling-platforms-on-32x10` and its `-off` frame. Landing puffs stay with the engine's existing landing code.
  - On respawn the falling platform returns to On at its start position. The upstream does not show a reset, so the owner confirms this.
  - **Acceptance:** brown and grey palette entries exist; a Node test checks the falling timeline: stand, 0.5 s, Off, fall with vy starting at −1 and gravity 38, removal at 6 tiles below the bottom; the oscillating platform waits 1 s at each end at 5 tiles/s by default; ambient dust fires every 0.22 s while intact and stops once it falls.
  - **Built:** palette entries `pf_platform_oscillate` (brown, grey; `style` prop) and `pf_platform_falling` (`editor/entities-panel.js`, source 'Pixel Frog'). Timing helpers in the new `export/templates/pixel-frog-platforms.js.tpl`, loaded before `engine.js.tpl` by `export/exporter.js` (both bundle paths) and `tests/preview-scaling.mjs`. HTML: platforms are obstacles (not enemies, so no contact damage), carry the player via the existing moving-platform path.
  - **One-way (revision):** the player is never blocked from the side or below by a Pixel Frog platform. `isSolid` skips them unless the query is a landing from above (`fromAbove`), and `resolveCollisions` only collides when the entity is not rising and its previous bottom was at or above the platform top. This removes wall slides and wall jumps against platforms (`stomperWallDirection` sees no wall) and head bumps. `stomperAttack` skips them, so stomp, spin, wall spin and charged blast neither bump nor break them.
  - **Dust (revision):** the falling-platform puff ports the upstream `emitParticles` values read from `src/game.js` (landing-dust settings: spawn 0.18 tiles above the centre, spread 1.1 tiles, vy −4.2 tiles/s with ±1 spread, gravity 0.25 tiles/s², life 0.9 s, fade out, draw 0.24 tiles wide). Each puff moves under gravity like the upstream particle, instead of sitting still on a 4 fps animation. The same motion and draw settings are in `engine.js.tpl` (`spawnPixelFrogPlatformDust`, `updateEntityFx`, `drawFxInstances` in `renderer.js.tpl`) and `export/lua-entities.js`. The upstream values were used as constants; no upstream code is copied, and the licence basis is PR34.17. Lua (`export/lua-entities.js`): same timings; the player is held to the platform top while standing, because Lua has no entity-solid collision. Falling platform removes itself once 6 tiles below the level unless the Respawn option is on. `node tests/pixel-frog-platforms.mjs` passes.
  - **Options and placement (revision 2):** the platform properties panel gets Distance, Axis and Start Dir for the oscillating kind (Start Dir defaults to right; left or up sends the first leg the other way). The falling kind gets a Respawn checkbox, and enemies get one too (`props.respawn`, default off). A falling platform with Respawn on reappears On at its start cell 2 s after it falls, once the player is clear of that cell. An enemy with Respawn on comes back at its creation state 3 s after its death, once the player is clear of its spawn rect. Enemies that fall out of the level are not respawned. The sprite now draws at its two-cell collision size (drawTile stretched to the collision box), so the dust fan spawns over the platform and the player stands on the art instead of empty space (feet within 1.5 px of the top, no inset). Lua mirrors these rules in `export/lua-entities.js`. The node test checks the new props and the edited runtime lines. **Open:** a browser check of the dust fan and standing in the Build tab, and the LÖVE runtime check of the Lua behaviour (PR34.9).

- [~] **Task PR34.23 — Pixel Frog Spikes: Static Kinds** *(Low)*
  - Upstream spikes are static 16x16 tiles in four orientations (SpikesUp, Down, Left, Right) with no animation.
  - **Icon fix (PR34.23a, 2026-11-11):** the first build pointed down, left and right at the traps atlas frames traps-spikes-down, -left and -right. Checked pixel by pixel: the -left and -right cells hold horizontal bars from neighbouring art, not spikes, so the palette and canvas showed the wrong sprites. -down was clean but did not match the up frame's style, so it is replaced too.
  - Fix: a new 64x16 sheet pixel-frog-pixel-adventure-spikes.png (+ .yaml, atlas id pixel-frog-pixel-adventure-spikes) with four frames named pfpa:spikes-up, -down, -left, -right (frame-01). Up is an exact pixel copy of traps-spikes-idle. Down is up rotated 180 degrees; left is up rotated 90 degrees counter-clockwise; right is up rotated 90 degrees clockwise (Pillow, exact pixels, no redraw). The four palette entries use these frames. The traps atlas and its yaml are unchanged. Registered in utils/assets.js and the sw.js cache (v91).
  - **Built (2026-11-11):** palette entries `pf_spikes_up/down/left/right` (`editor/entities-panel.js`, source 'Pixel Frog', hp 99 so they are indestructible). Shared helpers in the new `export/templates/pixel-frog-hazards.js.tpl`, loaded before `engine.js.tpl` by `export/exporter.js` (both bundle paths) and `tests/preview-scaling.mjs`. HTML damage: `engine.js.tpl` hazard loop uses the full entity rect. Lua: `export/lua-entities.js` uses the same full rect. `node tests/pixel-frog-spikes.mjs` passes.
  - **Open:** the on-canvas orientation check in the editor (the user's report triggered this fix, so confirm in the Build tab) and the Lua run under LOVE (PR34.9) are not done yet. Status stays [~] until both are confirmed.
  - New kinds: `pf_spikes_up`, `pf_spikes_down`, `pf_spikes_left`, `pf_spikes_right`.
  - **Acceptance:** four palette entries show their orientation on the canvas; a Node test checks that the kill area covers the full 16×16 cell and nothing outside it; the existing spike kinds and their saved entries are unchanged.

- [ ] **Task PR34.24 — Pixel Frog Save Point Animation** *(Medium)*
  - Upstream checkpoint: No Flag until first touched. Touch starts Flag Out (26 frames at 20 fps, 1.3 s, frame = floor(elapsed × 20)), and when it ends Flag Idle loops (10 frames at 20 fps). A checkpoint activates once. The upstream checkpoint is visual only: respawn stays at the level spawn. The save behavior here is the owner's design, not the upstream's.
  - Sequence for this project: No Flag, then touch (save and Flag Out once), then the Flag Idle loop.
  - New kind: `pf_save_point` with `isCheckpoint: true`, so the existing HTML save code (`_activeCheckpoint` and `_playerSpawnPoint` in `export/templates/engine.js.tpl`) performs the save. That code is not changed. The 64×64 frames draw at 4 × 4 tiles, the upstream footprint.
  - Lua gap: `export/exporter.js` has no checkpoint handling (grep, 2026-11-05; only `spawnpoint` is exported). A Lua save point therefore does not respawn the player yet. That needs its own task before the kind is listed as working in Lua.
  - **Acceptance:** the save point shows No Flag before the first touch; the first touch saves, plays Flag Out once, then loops Flag Idle; a second touch on the same point does not replay Flag Out; a Node test checks that respawn returns the player to the saved point in HTML; `save_point`, `blue-flag-droop`, and `sign-save` entries are unchanged.

- [ ] **Task PR34.25 — Pixel Frog Trophy Goal: Animation and Confetti** *(Medium)*
  - Upstream trophy (its End marker): End (Idle) until touched. Touch plays End (Pressed), 8 frames at 20 fps for 0.4 s, then returns to End (Idle). The trophy is solid (collider 2.125 × 2.75 tiles); stepping on its top triggers confetti.
  - Confetti on every trophy touch: 96 pieces spawn 7.4 to 11.6 tiles above the player, spread ±11 tiles horizontally. They fall with gravity 3.5 to 5.5 tiles/s², live 5.5 s, cycle the 6 frames of `pfpa:other-confetti-16x16`, and spin at up to ±4 rad/s. The upstream fires confetti only on its final level (level 18); this project fires on every trophy touch by owner decision.
  - Trophy exit: the trophy uses the same goal fields as `goal_flag` (`nextMapId`, `condition`). After a trophy touch, wait until confetti has been falling for a few seconds before ending the level.
  - Particle cap: confetti shares the engine's particle list with dust. Use one named cap (the upstream uses 180) with a comment, and trim the oldest pieces first.
  - Reduced motion: no confetti, and End (Pressed) holds its last frame.
  - **Acceptance:** End (Pressed) plays once per touch and returns to End (Idle); the trophy is solid and only top contact triggers it; one 96-piece burst per touch, never per overlapping frame; level exit waits a few seconds after confetti starts; pieces live 5.5 s; the cap holds under stress; confetti shows in the HTML export and in the Lua export; the Lua burst passes the LÖVE check (PR34.9); reduced motion shows no confetti.

## Phase 35: Review Cycle 5 Remediation and Enhancement Tasks (2026-11-06)

Extracted from Review.md section 13. New remediation tasks are intentionally open;
this phase does not relabel the earlier feature backlog as completed. Responsibility
roles below are suggested ownership, not assignments to named people.

- [x] **Task PR35.1 — Save Durability and Revision Integrity** *(High; implemented during this checkpoint)*
  - Owner role: persistence maintainer. Scope: IndexedDB queue snapshots, transaction completion/abort handling, pending-data rehashing, binary fallback checksum versioning, and automatic/manual save dirty-state races.
  - Evidence: `tests/storage-transactions.mjs`, `tests/local-storage.mjs`, `tests/autosave-race.mjs`. Automatic saves coalesce while one save is pending; both save flows preserve newer edits. Old FNV records keep a compatibility reader.
  - Limits: modeled transactions are not a real IndexedDB run; load-time corruption handling is PR35.3.

- [x] **Task PR35.2 — Aggregate Project and Canvas Allocation Budgets (F-39)** *(High)* — confirmed by user 2026-11-14
  - Cycle 12 follow-up (R22-03): the palette sheet swap and the overworld tileset import read the header only after decoding. Both now call `readImageDimensions` and `assertSpriteBudget` before any decode; `tests/pre-decode-budget.mjs` checks the order. The shared helper is carried by PR59.1.
  - Owner role: document/rendering maintainer. Carry PR34.12 forward; retain the current conservative per-document ceiling until measurements justify changing it.
  - Account for all project levels, layer count, undo history, imported tileSize, decoded sprites, export atlases and chunk surfaces. Validate every entry point before allocation and report which budget failed.
  - Acceptance: huge multi-level projects and huge tile/image dimensions are refused with existing state/history preserved; ordinary 2048×256×7 fixtures still load where the documented budget permits; refusal and boundary tests cover new-map/import/resize/direct commands.
  - Status (2026-11-07, awaiting confirmation): project-wide document/cell budget, tile size cap (256px), sprite sheet caps (8192px per side, 32M total pixels, checked after decode, before state assignment), export atlas cap (32M total tile pixels, `assertAtlasBudget`, checked before any bitmap in `collectUsedTileBitmaps`), and undo history cap (96M serialized characters, `trimHistoryToBudget`, oldest entries dropped, newest kept; undo and redo trim too, so redo entries count). Tests: `tests/project-budget.mjs` (sections 1–8), `tests/history-budget.mjs`, `tests/project-import-rollback.mjs`. Remaining: sprite refusal runs after `loadImage` decode, so it is not pre-decode (state is preserved, but memory is spent first); sprite import refusal through `deserializeMap` is not tested in Node because `loadImage` needs a browser; chunk surfaces have a 64 MiB byte cap and 512-entry cap in `rendering-worker.js` (`tests/worker-smoke.mjs` covers the accounting) but no browser measurement; `new-map` has no separate state command (it goes through `deserializeMap`/`LEVEL_ADD`).
  - Pre-decode sprite budget (2026-11-07, in progress, awaiting confirmation):
    - [x] Header reader `utils/image-header.js`: PNG, GIF, JPEG and WebP sizes from the leading bytes (at most 512 KB read). Blobs, base64 data URLs and URLs (streamed, cancelled after the header) are supported. Unreadable headers return null.
    - [x] `deserializeMapUnchecked` (`editor/state.js`) reads every sheet's header and calls `assertSpriteBudget` before any `loadImage`. Sheets with unreadable headers still decode and get the post-decode check. Refusals roll back as before.
    - [x] Tests: `tests/image-header.mjs` (Pillow fixtures in `tests/fixtures/image-headers`, hand-built edge cases, bounded reads); `tests/sprite-import-budget.mjs` (real `editor/state.js`; refused sheets never reach `Image`, no object URLs created, state kept; unreadable-header fallback still refused).
    - [x] Service worker: `utils/image-header.js` precached, `CACHE_NAME` v113, baseline regenerated (`node tests/sw-coverage.mjs` passes). Full Node suite: 70 files, 0 failures.
    - [x] Upload path: the sprite file input in `editor/shell.js` reads the header and checks the project-wide sprite budget before decoding (refusal shows the budget message and creates no image). Wiring is checked by `tests/sprite-import-budget.mjs`; the live dialog is not browser-tested.
    - Header decision (user-confirmed): unreadable headers keep decode-then-check. They are not refused before decode; the post-decode budget check still applies.
    - [x] F-39 gap check (2026-11-14), each covered by a test: (1) `MAP_SETTINGS_UPDATE` tileSize refusal keeps the old size — `project-budget.mjs` §8; (2) imported level and overworld tileSize refused before any state is replaced — `project-budget.mjs` §11b (new; a scratch copy with the import checks removed fails it); (3) level sum across `project.levels`, through `LEVEL_ADD` and `deserializeMap` — `project-budget.mjs` §7 and §11; (4) decoded sprite pixels refused after decode with state kept — `sprite-import-budget.mjs` §4.
    - [x] Browser measurement: an over-budget 6000×6000 sheet (36.0M pixels, 681 KB PNG) through the real `deserializeMap` in the preview (2026-11-14). After: refused by the header check with `Sprite sheets exceed the limit of 33554432 total pixels`, 0 images decoded, 294 ms. Before (decode-first emulation: `loadImage` plus a draw, the pre-change order): decoded to 137 MB of RGBA pixels, 897 ms. The JS heap (`performance.memory`) stayed at 23 MB in both runs, so it does not show decoded bitmap memory; the 137 MB figure is computed from the decoded size. The "before" run emulates the old order with the current `loadImage`, since the old code is not kept. Tab stability was not tested; device measurements remain open.
    - [x] Command-boundary tests through the real `editor/state.js` (`tests/project-budget.mjs` sections 10–11, 2026-11-07): refused `OVERWORLD_SET`, `LEVEL_ADD` and `MAP_RESIZE` keep the overworld, level list and undo target; an over-budget import through `deserializeMap` (the new-map path, which has no separate state command) is refused before the level list or asset lock changes.
    - [x] Redo drop order in `trimHistoryToBudget` (2026-11-07, tested): the redo branch was unreachable because `commitUnchecked` clears `redoStack` before trimming and undo/redo never trimmed. Undo and redo now trim after they change the stacks, so a redo entry (a full snapshot, often much larger than the patch it undoes) counts toward the budget. Commit still clears redo first and trims history only. Drop order: the oldest undo entry, then the farthest redo entry; the newest entry stays. `tests/history-budget.mjs` fails before the change (all 40 redo entries kept) and passes after (33 kept).

- [ ] **Task PR35.3 — Recoverable Save-Integrity Failures (F-40, E-19)** *(High)*
  - Owner role: persistence maintainer. Replace console-only checksum mismatch acceptance with an explicit recoverable result and preserve the damaged record for recovery/export.
  - Specify last-good backup retention and show a restore/recover decision without silently overwriting either copy. Keep SHA-256, legacy FNV and current FNV version readers deterministic across context changes.
  - Acceptance: corrupt JSON and equal-length binary changes are detected in real IndexedDB; damaged records never silently become the live saved project; legacy fixtures remain recoverable; aborted writes leave the last-good record intact.
  - Status (2026-11-14, awaiting confirmation): `storage.loadProject` throws `ProjectIntegrityError` on a checksum mismatch. `loadProjectRecovering` sets the damaged record aside, keeps the last-good copy, and reports `ok`, `recovered`, `damaged` or `missing`; the autosave dialog reads that outcome (`editor/shell.js` ~234). `tests/integrity-recovery.mjs` and `tests/storage-transactions.mjs` pass. Evidence is a fake IndexedDB model only; real IndexedDB is still open.
  - Status (2026-11-14, F-40 coverage): no real-IndexedDB run this pass. Corrupt JSON, checksum mismatch on valid JSON, legacy `fnv1a:`, and backup cadence still rely on the fake-IndexedDB model. Manual testing covered only the regular load path. Open.

- [~] **Task PR35.4 — Stage and Atomically Publish Imports (F-41, E-18)** *(High)*
  - Owner role: document/asset maintainer. Complete schema repairs with PR34.10; stage parsed assets, tile registry, levels, overworld, audio and references before replacing live state.
  - Reject or consistently repair malformed collections/null records; roll back newly created object URLs on failure. Handle compact templates through the shared validated normalizer.
  - Acceptance: injected failure at each asynchronous import stage preserves the previous map, registry, assets, history and dirty flags; no stale Blob URLs remain; supported legacy/current formats round-trip through the real loader.
  - Status (2026-11-14): partial. `tests/project-import-rollback.mjs` injects one failure each at `sprites-changed`, `map-changed`, `zoom-changed` and `force-full-resync`, after live state is replaced, and checks restoration. Still open: staging before replacement, malformed or null collections, Blob URL cleanup on failure, compact templates, and the suite still uses the throwing fast-json-patch stub.
  - Status (2026-11-14, later): tests added to `tests/project-import-rollback.mjs`: a failed import revokes every blob URL it created (spied `URL.createObjectURL`/`revokeObjectURL`); a non-list `sprites` field is refused with the live project unchanged; `tileFlags: null` falls back to `{}`. Repaired and refused (user decision: repair `levels`): `levels` that is null, missing or empty now loads one blank level (`createBlankLevel` in `editor/state.js`) as the active map and in the level list; a previous map is not kept. A non-list `sounds` field is refused with a TypeError before any live change. Decided (user): missing sound names stay in the project dropdown, and the load-time dialog shows the sound name and file path, not only the id. Still open: the staging-order and compact-template (`utils/assets.js` ~73) tests. Checkbox left open.
  - Status (2026-11-14, staged import): partial. Failure injection now also covers the pre-publish `import-warning` stage (state untouched, retry succeeds). Compact `sprites:` manifest entries go through `utils/compact-sprites.js` (`normalizeCompactSpriteFields`): non-finite or negative crops and sizes fall back to defaults instead of leaking NaN. `tests/compact-sprites.mjs` covers the normalizer. Sprite and MIDI decode both finish before live state is replaced (see the staging-order status below).
  - Status (2026-11-14, missing sounds): implemented and tested, awaiting confirmation. Sound names survive delete, save and load (`state.project.soundNames`, merged by `utils/missing-audio.js`). A non-list `sounds` field is refused. `levels: null` or an empty list loads one blank level (repaired, not refused). Missing sounds are reported when a level opens or the project loads (`editor/shell.js`, `utils/dialogs.js` `openReportDialog`); the properties panel shows an unresolvable assignment as "(missing)". Tests: `tests/missing-sounds.mjs`, `tests/project-import-rollback.mjs`. Browser check run 2026-11-14 (headless preview, anonymous visitor): a project with an unknown sound id and a missing sampler file opened the missing-sounds dialog with both entries; the load-failed line shows the sample path. Decision (user): the dialog never shows a sound ID, because it tells the user nothing about which file to find or replace. An unnamed unknown sound is shown as "Unnamed sound" with its "Used in" location, which is the intended behavior.
  - Status (2026-11-14, staging order): MIDI decode is now staged. `editor/state.js` decodes `midiFiles` into a local list before any live field is replaced, then publishes it with the sprites. The legacy-layer count runs before `ensureTypedLayer` converts the arrays. It was unreachable before, so the `ps_storage_version` write and `legacy-layer-migrated` never fired. A failure after that write restores the previous version. `tests/import-staging-order.mjs` injects a MIDI-parser failure and a `force-full-resync` failure and checks that live state, sprite blob URLs and storage stay unchanged, that no publish event fires, and that a retry publishes. End-to-end `sprites:` template test: `tests/compact-sprites-loader.mjs` runs the real `loadDefaultAssets` with a compact manifest. Valid entries are kept in order, repeated names get their manifest index, invalid numbers normalize, and a failing sheet does not stop the others. Browser check run 2026-11-14 (headless preview, anonymous visitor): a project with an unknown sound id and a missing sampler file opened the missing-sounds dialog with both entries; the load-failed line shows the sample path. Decision (user): the dialog never shows a sound ID, because it tells the user nothing about which file to find or replace. An unnamed unknown sound is shown as "Unnamed sound" with its "Used in" location, which is the intended behavior.

- [x] **Task PR35.5 — Exercise Generic History With the Real Patch Dependency (F-42)** *(High)* — confirmed by user 2026-11-14
  - Owner role: history/test maintainer. Extend PR32.4 with the actual fast-json-patch implementation instead of treating a throwing stub as general history evidence.
  - Cover narrative changes/branches, terrain add/update/delete, project/level deletion, and sequences interleaving typed tiles, coalescing, undo, redo and remote applies.
  - Acceptance: restored serialized documents match the pre-edit fixture exactly and redo reapplies changes; mutations to patch direction/order fail tests; report which tests still stub dependencies.
  - Added (2026-11-07, awaiting confirmation): `tests/generic-patch-history.mjs` now covers typed `Int32Array` tile deltas (TILE_DRAW/TILE_ERASE) interleaved with patch entries, the `'full'` snapshot path (undo past a patch, redo it, undo the restored full entry, redo to the end), and a typed edit that discards the redo branch. Mutation check on a scratch copy: reversing the patch direction fails the test (`PROJECT_RENAME undo`), and dropping the previous typed tile on undo fails it (`undo reverts the erase`). Status was previously [x] without these cases; it returns to [ ] until confirmed.
  - Status (user-confirmed fix, 2026-11-07): generic undo was applying the forward patch to the post-edit document. The reverse patch is now computed after the edit (`editor/state.js` `commitUnchecked`, `pendingPatch`). `tests/generic-patch-history.mjs` loads the real vendored `fast-json-patch` 3.1.1 (`tests/vendor/fast-json-patch.js`) and covers PROJECT_RENAME, TERRAIN_SET_ADD and interleaved patch/snapshot undo and redo. Mutating the patch direction makes it fail (verified). Covered (2026-11-07, `node tests/generic-patch-history.mjs`): PROJECT_RENAME, TERRAIN_SET_ADD/UPDATE/DELETE, NARRATIVE_ADD, NARRATIVE_UPDATE branch, LEVEL_ADD/LEVEL_DELETE, coalesced NARRATIVE_UPDATE, remote apply via clearHistory, and interleaved patch/snapshot undo. Project deletion is not a history command (it is a storage operation, covered by PR35.3 tests), so it is not in scope here. Stub report: `generic-patch-history` stubs only `@tonejs/midi`; `fast-json-patch` is real. These 15 tests reference `fast-json-patch` and were not checked one by one; the ones using the throwing stub are the same class of evidence: dirty-state, history-coalescing, history-remote, id-fallback, layer-move-history, level-undo, map-resize, map-zoom-persistence, overworld-contract, overworld-history, overworld-regression, overworld-roundtrip, project-budget, project-import-rollback, reference-integrity. Their generic-patch paths are not verified against the real package.

- [ ] **Task PR35.6 — Consolidate Real Interaction and Runtime Acceptance (F-43, F-44, E-15)** *(High)*
  - Owner role: QA/runtime maintainer. Consolidate PR33.1/PR33.2/PR34.11 and OW27.20 acceptance without duplicating their implementation work.
  - When browser execution is authorized under the project rules, exercise the production import map/worker, tile placement/undo, preview close/context restoration, modal cancel/focus, 390×844 gestures, offline startup and sampled pixels. Two-editor collaboration requires editor identities; LÖVE parity needs executable Lua/LÖVE fixtures.
  - Acceptance: record environment/date and pass/fail per scenario, with explicit skips; retain capability warnings for unimplemented Lua behavior. Do not close PR34.9/PR30.7/PR34.18–PR34.25 through source-token tests.
  - Status (2026-11-14, browser pass, partial): run in the headless preview as an anonymous visitor, Chromium. Passed: cold load of `/` with 0 console errors (68 warnings, not inspected); no missing-sound dialog on the default project; no open dialog; 390×844 viewport has no horizontal overflow. Not run this pass: tile placement and undo, preview close and context restoration, modal cancel and focus, gestures, cold-offline startup, sampled rendered pixels. Skipped explicitly: two-editor collaboration (needs two signed-in editors) and LÖVE/Lua parity (no executable fixtures here). Checkbox left open.

- [ ] **Task PR35.7 — Incremental Minimap and Tile Usage (F-45, E-16)** *(Medium)*
  - Owner role: performance maintainer. Profile map-change handlers at both memory benchmark sizes, then update only changed cells/layers with invalidation on load, layer order, undo/redo and resize.
  - Reuse command revisions/change records rather than introducing a second mutation path; keep exact results for typed/string grids and overworld documents.
  - Acceptance: edit cost does not scale with every project cell on each paint; recorded timing and output fixtures agree with full recomputation; viewport-only changes do not rescan tile data.
  - Status (2026-11-14): open. `renderMinimap` (`editor/shell.js` ~50–90) still loops over every cell of every visible tile layer on `map-changed` and `zoom-changed`. `recomputeTileUsage` (`editor/state.js` ~2554) has one caller (state.js ~2415) and no incremental path.
  - Status (2026-11-14, later): implemented, awaiting confirmation. `utils/minimap-paint.js` paints occupancy into the minimap's own bitmap: a full paint on structural `map-changed` and when cells are under a pixel, and a dirty-cell repaint on `tile-cell-changed`. The `workerSynced` echo is ignored; entity drags pass `tilesUnchanged`. The viewport rectangle is drawn each paint. `tests/minimap-paint.mjs` checks the dirty repaint against a full repaint at fractional scales (a 3×3 clear was found to erase neighbour pixels, so the repaint now covers every cell whose box touches a cleared box). Not yet measured in the browser; `recomputeTileUsage` still rescans on every change. Checkbox left open.
    - Checks (2026-11-14): `tile-layer-changed` has live emitters (`editor/state.js`). The flood fill emits `map-changed` without cells, so it does a full rebuild. The cost test now bounds `isOccupied` calls per single-cell repaint (`tests/minimap-paint.mjs`). Side-by-side with the old `renderMinimap` not done (no pre-change copy). Checkbox left open.

- [~] **Task PR35.8 — Budget the Entire Render Cache and Cancel Stale Planning (F-46, E-13)** *(Medium)*
  - Owner role: rendering maintainer. Extend the chunk LRU with accounting/limits for isolated tiles, sprite bitmaps, in-flight planning jobs and obsolete generations.
  - Keep needed visible content while cancelling outdated work during rapid scrolling and document changes. Extend `tests/bench/memory.mjs` with normalization/serialization peaks and measured device results under PR34.16.
  - Chunk surfaces, browser memory (2026-11-14): not measured, closed as accounting-only by user choice. The worker has no stats message, and the preview is not cross-origin isolated, so `performance.measureUserAgentSpecificMemory` is unavailable. Accounting is covered by `tests/worker-smoke.mjs` only.
  - Status (2026-11-14): open. `isolatedTileCache` (`editor/rendering-worker.js` ~53) is an unbounded `Map` with no byte or age limit. Sprite bitmaps and in-flight planning jobs are not budgeted.
  - Status (2026-11-14, later): implemented and tested in `tests/worker-smoke.mjs`, awaiting confirmation. The isolated-tile cache is a `ChunkCache` (16 MiB, 1024 entries). Plan snapshots are one copy per layer per render generation. In-flight plans are capped at 128: the newest request is rejected when the cap is hit, and queued plans from an old generation are rejected as superseded; callers already clear their pending marker on rejection. `rendering-worker.js` is precached, so `sw.js` is at `platformer-studio-v116`. Checkbox left open.
  - Acceptance: repeated whole-level scrolling and sprite replacement reach a bounded retained-memory plateau; cache eviction/cancellation cannot change visible pixels; report actual device peaks separately from counters and Node estimates.
  - **Status (2026-11-07, audit):** Partial. The isolated-tile cache is bounded (`ChunkCache`, 16 MiB, 1024 entries; `tests/worker-smoke.mjs`). Stale planning jobs are rejected at the queue filter and the `pendingPlan.generation` check. Still open: sprite-bitmap budgeting, and on-device memory peaks (device scope, PR34.16).

- [x] **Task PR35.9 — Verify Packaged Exports and Failure Cleanup (F-47, E-14)** *(Medium)*
  - **Status (verified 2026-11-17, Node):** `tests/phase51-resources.mjs` runs the real `exportAsZipData` orchestration with stubs and injects a failure at each stage (fonts, audio, templates, pack, music, licenses, compression, download, and the changed-save/fonts/zip cases), checking that every tile bitmap is closed once. `tests/zip-structure.mjs` reopens the archives with Python `zipfile`, an independent reader. Browser download of a real ZIP is not run in this pass.
  - **Progress (Node slice):** `tests/zip-structure.mjs` builds the modular HTML and Lua file maps with the real builders (`export/html-builders.js`, `export/lua-*.js`), zips them with the vendored JSZip at the exporter's settings, and reopens the bytes with Python `zipfile` (independent of JSZip). It checks CRCs, the archived file set, that `index.html` → `game.js` resolves and parses, that the archived `game.js` bytes match the builder output, that every Lua module `main.lua` requires is present, that `map.lua` references the atlas, and that empty layers are pruned. Negative probe (game.js removed from the archive) fails. Node suite `TOTAL=93 FAILS=0` (includes `tests/zip-structure.mjs`); no precached change, so no `CACHE_NAME` bump.
  - **Outstanding:** failure injection through `exportAsZip` (asset, audio and template preparation failures and ZIP-generation failure) to prove bitmap, Blob URL and modal cleanup close exactly once (needs a DOM harness or browser); PNG sampled-pixel and atlas-dimension checks in real bytes; music/SFX reference and escaping checks in packaged bytes.
  - Owner role: exporter/test maintainer. Complete PR34.8/PR33.4 with direct production orchestration coverage for modular HTML, single-file HTML and Lua ZIPs.
  - Ensure bitmap/Blob URL/modal cleanup covers asset/audio/template preparation failures as well as ZIP-generation failures. Verify file lists, root/project pruning, atlas dimensions and sampled PNG pixels, music/SFX references and escaping in actual ZIP bytes.
  - Acceptance: open generated archives with an independent ZIP reader, fail on broken internal references, and inject failures at each stage to prove all owned resources close exactly once.

- [~] **Task PR35.10 — Narrow Async Document Trust (F-49; R22-08)** *(Medium)*
  - **Progress:** `utils/assets.js` no longer holds a long-lived `trustedAsync` across the default-asset load. Each synchronous write to a document root (`isProcessingAssets`, `characterConfigs`, `enemyBehaviors`, `isRestoringDocument`) runs in its own `trusted()` scope, and the awaited I/O runs outside trust. `tests/doc-guard.mjs` (15 cases) adds: an unrelated alias write during an await is rejected; a synchronous trusted write after the await passes; a rejected async scope releases trust. Negative probe: the old `trustedAsync` accepted the alias write (`threw:false, width:42`). `CACHE_NAME` `v148`; full Node suite `TOTAL=92 FAILS=0`.
  - **Outstanding:** `editor/state.js` still wraps `undo`, `redo` and `deserializeMap` in `trustedAsync` around their awaited restore paths (`restorePartialSnapshot`, `restoreSnapshot`, sprite image decoding). Those need synchronous commit scopes around each mutation. Browser check of an asset load under `?devcheck` is outstanding.
  - **API decision (2026-11-14):** `undo`, `redo` and `deserializeMap` stay async (they already return promises through `trustedAsync`). The unawaited top-level calls in 14 history and overworld tests now await, and all 14 pass. The remaining work is narrowing the trust scope: replace the long-lived `trustedAsync` around their awaited restore paths with synchronous commit scopes around each mutation. Dependent tests: `tests/history-*.mjs`, `tests/project-*.mjs`, `tests/layer-move-history.mjs`, `tests/map-resize.mjs`.
  - Owner role: state/asset maintainer. Replace long-lived trustedAsync authorization with synchronous publish/commit scopes around actual mutations; leave asynchronous I/O outside trust.
  - Preserve debug guard identity/serialization behavior and do not reinstate a mutable global override.
  - Acceptance: an unrelated alias write while an asset load awaits is rejected in devcheck, while legitimate load/undo/redo/publish paths pass; rejection and cancellation restore guard state.

- [x] **Task PR35.11 — Canonical Task Index and Review Coverage (F-50, E-20)** *(Low)*
  - **Done:** `docs/task-index.json` maps each overlapping follow-up (E-13…E-20, F-48) to one canonical task, maps every review finding in `Review.md` to a task that cites it, and records priority, owner role, scope and next action for each open item. `tests/task-index.mjs` enforces these rules and fails on unmapped findings, missing or contradictory canonical tasks, open-set drift, and header/index priority conflicts. Partial (`[~]`) items are indexed too (`partialItems`, checked by section 5 of the test; 96 entries). Some next actions are generic and some owners default to Project maintainer; refining them is a follow-up.
  - Owner role: project maintainer. Keep historical evidence, but choose one canonical task for overlapping follow-ups and derive current counts/status summaries from it.
  - Add a lightweight script checking unique new IDs, review finding/enhancement mappings, and that each remaining open item has a priority, owner role, scope and next action.
  - Acceptance: adding an unmapped review finding or conflicting duplicate current status fails the documentation check; generated summaries reproduce the current ledger counts.

### Existing tasks carrying the remaining enhancements

- E-13 → PR34.16 and PR35.8: production/device memory measurements.
- E-14 → PR34.8, PR33.4 and PR35.9: packaged artifact fixtures and cleanup.
- E-15 → A27.6, PR34.9, PR30.7 and PR35.6: executable capability evidence.
- E-16 → PR29.2 and PR35.7: incremental usage/minimap updates.
- E-17 → PR29.4, PR29.7 and A27.12: shared panels, specialized-panel localization, keyboard/mobile/accessibility contracts. Owner role: UI maintainer; next action: extract one small panel shell with semantic headings, focus behavior and existing layout preserved; migrate panels incrementally and verify the documented breakpoint/input matrix.
- E-18 → PR34.10 and PR35.4: schema defaults/repairs and staged import.
- E-19 → PR35.3: recoverable corruption handling.
- E-20 → PR35.11: canonical status and mapping checks.
- F-48 → PR32.12 and PR29.5: exact source-entry and cross-document diagnostics focus. Owner role: diagnostics maintainer; next action: attach source entry/index and document ID to issues, open the owning document/source view, and test stale/missing targets.

## Phase 36: Rust and WebAssembly Game Exports

Add Rust and browser WebAssembly as first-class game export targets alongside HTML and Lua. Proposed engine: **Macroquad**, using one Rust 2D runtime for native builds and `wasm32-unknown-unknown`; this keeps rendering/gameplay implementation shared and avoids maintaining separate native and browser engines. Pin the crate/toolchain and package the matching browser loader with its license instead of relying on an unversioned CDN. Macroquad's documented target/build flow is in its [project README](https://github.com/not-fl3/macroquad#wasm).

- [x] **Task PR36.1 — Define the Rust Export Contract** *(High; initial version implemented)*
  - Owner role: exporter/runtime maintainer. Map the normalized project document, atlas, audio, and entity data into a documented Rust export schema. Reuse existing validation, asset collection, pruning, and capability diagnostics; do not serialize editor-only state into the runtime.
  - Confirm the Macroquad version, minimum supported Rust toolchain, native targets, WASM target, and asset-loading conventions before generating output. Keep target-specific limitations visible in export diagnostics.
  - **Implementation:** runtime schema version 1 keeps only game levels/layers/entities, atlas mapping and tile flags. Generated crate names are normalized; direct versions are Macroquad 0.4.14, serde_json 1.0.140 and Rust 1.85.0. Profiles emit parity/unsupported-feature diagnostics.
  - **Acceptance:** representative projects produce deterministic manifests; unsupported features report actionable warnings/errors; generated identifiers and asset paths are safe and stable. Transitive Cargo dependencies still need a generated lockfile for fully reproducible builds.

- [~] **Task PR36.2 — Generate a Buildable Rust Game Project** *(High; starter runtime implemented)*
  - Owner role: Rust exporter maintainer. Add a `rust` ZIP export containing a Cargo project, shared Macroquad runtime, project data/assets, README/build commands, and required license notices. Keep game logic and rendering in the generated Rust source, with project content as data; do not generate a separate hand-maintained runtime for each map.
  - Implement the initial supported 2D feature set (tile/layer rendering, camera/parallax, player and supported entity behavior, collision, transitions, and audio) by mapping existing engine contracts. Version the generated format and keep browser/editor code out of the game package.
  - **Implementation:** emits Cargo source, versioned runtime JSON, atlas, sounds/music metadata, basic tile/entity drawing, camera follow, keyboard movement/jump and tile-flag collision. `EXPORT_LIMITATIONS.md` describes missing behavior.
  - **Scaling (v1371 audit):** the window opens at the render surface (e.g. 960×540) while the camera covers the Export Zoom world crop (240×135); frames are letterboxed with one uniform scale, so a resized window never stretches the picture or shows extra world. Walk speed, jump and gravity come from `map.json` `physics` (32px reference space × tileSize/32, character config chosen by tile-id prefix) instead of hard-coded tile multiples. The runtime now draws through an explicit view rather than `Camera2D`, so it makes no render-target Y-flip assumption.
  - **Remaining:** animation, entity-specific behavior, audio, narrative, overworld, level transitions and full parity are not implemented. The workspace has no Cargo/Rust compiler, so native compilation and launch remain unverified, including the rewritten drawing code. Springs, enemy speeds and other launch velocities do not exist in the Rust runtime yet. **Sprites (v1371 follow-up):** frames are no longer stretched to a single square cell. `draw_sprite` fits each frame inside its cell keeping its aspect ratio (or at a fixed pixel scale for single-tile decorations), centred horizontally and aligned per entity (`props.verticalAlign`, else top for platform/block/crate/brick subtypes and bottom otherwise), matching the HTML renderer's `drawTile`. `map.json` entities now carry a `render` block (alignment, decoration `parts`, the player/door stacked top tile, vertical flip), the player is placed on its hitbox like the HTML renderer and faces left/right, and composite entities draw from their parts. Not drawn: animation frames and entity-specific states. `tests/sprite-placement.mjs` compares the placement math with the real HTML renderer.
  - **Acceptance:** the archive opens independently, builds with the pinned toolchain for a documented native target, launches with bundled assets, and passes fixture checks for map dimensions, tile IDs, layers, entities, and transitions.

- [~] **Task PR36.3 — Build a Browser-Ready WASM Export** *(High; build package implemented)*
  - Owner role: build/export maintainer. Add a `wasm` export based on the same Rust project/runtime as PR36.2, targeting `wasm32-unknown-unknown`. Include the browser HTML/canvas shell, the version-matched Macroquad loader, generated game data/assets, and exact build/run instructions; emit a compiled `.wasm` artifact only through a reproducible, supported Rust build path.
  - Decide and document where compilation runs (trusted isolated build service or an explicit local build step) before presenting the export as a ready-to-play binary. Do not send project data to an unreviewed third-party compiler or imply that a source-only archive contains a compiled game. Pin toolchain/dependencies, set resource limits for hosted builds if used, and surface build failures without losing the project.
  - **Implementation:** the export contains the same Rust project, a locally bundled Macroquad 0.4.14 loader and MIT license, browser shell, wasm MIME headers and `build-wasm.sh`. It clearly states that this static editor does not compile Rust and that the archive does not yet contain `game.wasm`; compilation is a local Rust toolchain step.
  - **Remaining:** no trusted build service is available here, so there is no in-app `.wasm` artifact build. Local build and browser launch remain unverified, including canvas sizing and resize letterboxing in a real browser (the CSS aspect box and the in-runtime letterbox have not been exercised together).
  - **Acceptance:** a clean build produces a playable browser package with correct MIME/loader setup, no network dependency beyond the package itself, working keyboard/touch input and resize behavior, and no broken asset references. Verify it from a static HTTP server in a real browser; document any browser or hosting requirements.

- [~] **Task PR36.4 — Match Runtime Capabilities and Export UI** *(Medium; initial UI and diagnostics implemented)*
  - Owner role: UI/export validation maintainer. Add Rust and WASM to the existing export flow and validation profiles. Share engine/data code between the two targets; keep feature gaps explicit instead of silently dropping editor content. Reuse the existing export progress, cancellation, cleanup, and failure messaging patterns.
  - **Implementation:** export menu and Diagnostics profiles include Rust and WASM; warnings flag parity gaps, overworld and custom scripts; errors flow through the existing export failure UI and cleanup.
  - **Remaining:** targets are available as source packages without checking a local Rust install, and audio/animation/entity-feature-specific diagnostics need expansion.
  - **Acceptance:** each target appears only when its prerequisites are available; warnings identify affected project features; successful and failed exports preserve editor state and release temporary resources.

- [~] **Task PR36.5 — Verify Rust/WASM Artifacts and Parity** *(High; generator fixture added)*
  - Owner role: runtime QA maintainer. Add fixtures and direct packaged-artifact coverage for generated Cargo files, WASM build output, loader references, assets, and diagnostics. Compare deterministic gameplay/rendering cases across HTML, Rust-native, and WASM targets, marking unsupported behavior explicitly.
  - **Evidence:** `tests/rust-export.mjs` covers schema trimming, deterministic crate naming, pinned direct dependencies and generated Rust/WASM package file contents. It passed along with JS syntax checks for the changed modules.
  - **Scaling evidence (v1371):** the fixture now checks the generated constants for Export Zoom 0.5 at Map Zoom 400% (240×135 camera, 960×540 window), the absence of `Camera2D` and of hard-coded tile-relative velocities, the letterbox math (`fitWorldToWindow`), and `map.json` physics lookup by character prefix. These are generated-source checks, not rendered output.
  - **Remaining:** this fixture does not compile Rust or inspect a production ZIP. Native/WASM runtime parity, browser loading, audio, animation, transitions, malformed-input handling and build-failure injection remain unverified.
  - **Acceptance:** independently inspect ZIP contents; build and launch native Rust; build and load WASM in a browser; verify representative collision, animation, camera, level transition, and audio cases; test malformed/oversized inputs and build failures. Source-token checks alone do not count as runtime parity evidence.


- [~] **Task PR36.6 — Scaling and Launch-Velocity Audit Across Preview and Exports** *(High; fixes implemented, native/browser runs unverified)*
  - Owner role: runtime/export maintainer. Rule: Export Zoom sets the pre-magnification world crop; Map Zoom magnifies it into the output surface (240×135 crop at 400% → 960×540 surface, camera still 240×135). All targets size the surface from `renderWidth/Height` and the camera from `worldWidth/Height` in `export/export-resolution.js`.
  - **Implementation:** HTML export and preview already used the shared helper; the Engine now receives the clamped magnification. The helper treats null/0/non-numeric zoom as 1× (it previously clamped to 0.125×) and `exportZoom` is normalized on load, restore and serialize. Launch velocities authored in the 32px reference space are now scaled by `tileSize/32`: spring force (it was unscaled, so 16px levels launched ~4× as many tiles high), rotated-level stomp bounce, flyer wobble, brick-debris and dust launch speeds and gravity, generic enemy patrol and hop speed, and rope walkers. LÖVE: enemy gravity, stomp bounce and flyer wobble now scale, and the world is scissored to the crop so a resized window cannot show world beyond it. Rust: see PR36.2.
  - **Behavior change to confirm:** generic enemy patrol/hop speed on existing 16px levels is now half what it was (tiles per second now match 32px levels). Revert the `spd` lines in `engine.js.tpl` if the old feel was intended.
  - **Evidence:** `tests/stomper-runtime.mjs` (400% crop at 16/32/64px tiles, spring force and rise in tiles, Lua scaling), `tests/rust-export.mjs`, `tests/preview-scaling.mjs` (full generated preview page), `tests/player-jitter.mjs`, `tests/map-zoom-persistence.mjs` and `tests/sprite-placement.mjs`. The three stale source-token assertions in `stomper-runtime.mjs` that aborted the suite before any behavioral check ran were replaced with behavior checks.
  - **Player jitter at high magnification (fixed):** the camera was floored to whole world pixels while sprites rounded their own positions, and flipped (left-facing) sprites used an unsnapped fractional translate. At 400% the followed player flickered by one world pixel (four screen pixels) on 59 of 89 steady frames when moving right and landed on fractional pixels on every frame when moving left. The HTML renderer now snaps the camera and sprites to the device pixel grid (unchanged at 1×) and snaps the followed player relative to the camera; LÖVE snaps its camera translate the same way; Rust no longer floors its camera. `tests/player-jitter.mjs` fails on the original renderer and passes now.
  - **Map Zoom persistence (fixed):** the Map zoom slider value was never saved (only the Overworld viewport persisted), so a refresh returned to the default zoom and changed the preview/export magnification. The zoom is now restored when the editor loads and saved from user zoom actions only (slider, wheel, pinch, Fit), not from the startup `zoom-changed` emit that would overwrite it. Pan is still not persisted for the Map editor. `tests/map-zoom-persistence.mjs`.
  - **Reported, not reproduced:** a user report says 16px tiles still look too small in the preview at a 240×135 crop and 400% (expected 64px tiles, 15 × 8.4375 cells on a 960×540 surface). `tests/preview-scaling.mjs` builds the real self-contained preview page, runs its bootstrap, renderer and engine against a mock DOM, and measures the drawn tile: for Export Zoom 0.5, Map Zoom 400% and 16px tiles it draws 64×64 device pixels on a 960×540 canvas, and other zoom/tile combinations also match. Every preview and export now logs its real surface, crop, magnification and tile size to the console at startup, and the debug panel shows them. The panel opens with the backtick key or, on touch, from a **Scale check** button in the developer level select (down + long touch on the canvas, or F2); tapping the panel closes it. `tests/preview-scaling.mjs` drives that button flow. Open question: which values the user's browser reports (an Export Zoom other than 0.5×, or a different Map Zoom than the slider shows, would explain a smaller on-screen tile).
  - **Remaining:** LÖVE default walk speed/jump (120/-380) differ from the HTML defaults (200/-420) — a parity gap, unchanged. Rust composite/non-square sprites: fixed (see PR36.2), still unverified by a compile or a rendered frame. No fixture renders a frame in LÖVE, Rust or a browser, so letterboxing, scissoring and spring height are verified from source and arithmetic only. `tests/native-dialogs.mjs` (flags the vendored `mq_js_bundle`) and `tests/sw-behavior.mjs` fail on the untouched v1371 as well.
  - **Acceptance:** launch the same project in the preview, HTML export, LÖVE and Rust/WASM at several window shapes and tile sizes; the visible world area stays equal to the crop, and a spring/jump reaches the same height in tiles on 16/32/64px levels.


## Phase 37: Rocky Roads Asset Import

Register the 13 uploaded Rocky Roads sprite sheets (7 slime and 6 coin sheets) as tile sheets and add the slimes and coins as palette entities, following the existing Rocky Roads and Kenney 16x16 patterns.

- [x] **Task RR37.1 — Register Rocky Roads Slime and Coin Sheets** *(Medium; implemented)*
  - Owner role: asset maintainer. Add each uploaded PNG/YAML pair under the "Rocky Roads Asset Addendums" tile category.
  - **Implementation:** copied to `assets/tiles/spritesheet-rocky-roads-<slug>.{png,yaml}` and registered in `utils/assets.js` as `rocky-roads-<slug>` (16×16 cells). The `-B`, `-2` and `-B2` variants have distinct slugs and ids. Precached in `sw.js`; cache bumped to `platformer-studio-v78`.
  - **Duplicate names:** the B slime sheets share walk and death frame names with the base sheets, so their frames are renamed `Rocky-Roads-<Name>-Slime-B-<Walk|Death>-Frame-N`. The coin frame typo `Amingaish` is normalized to `Amigaish` in the copied YAML files.
  - **Acceptance:** all 13 sheets appear under the category; each frame id is unique in the tile registry; no sheet id reuses an existing one (`rocky-roads-water` already exists, so Water Slime uses `rocky-roads-water-slime-amigaish`). *Browser palette check not yet run.*

- [x] **Task RR37.2 — Tag Slime and Coin Animation Frames** *(Medium; implemented)*
  - Owner role: runtime/asset maintainer. Make the animation registry see these frames without changing the existing id scheme.
  - **Implementation:** slime walk frames go to `rocky_roads_<color>_slime[_b]` state `walk` (frames 1–4). Slime death frames go to state `death` (frames 1–3). Walk frames 3–4 also get hidden `idle` aliases (frames 1–2), so the walk frames double as idle. Coin frames go to `rocky_roads_<name>` state `idle` (6 or 8 frames).
  - **Acceptance:** `rebuildEntityAnimationTileMeta` yields walk, idle and death frame lists for each slime and idle lists for each coin. *Verified by code reading only.*

- [x] **Task RR37.3 — Add Rocky Roads Slime and Coin Palette Entries** *(Medium; done: coin and slime fixes confirmed in the preview)*
  - Owner role: entity palette maintainer. Add `source: 'Rocky Roads'` entries in the existing enemy and item categories.
  - **Slimes** (`editor/entities-panel.js`): Green, Green B, Fire, Fire B, Ice, Ice B and Water. They use the `walk` pattern at speed 0.375 (same as the Kenney slime), score 100, `direction: -1` (sprites face left), and `deathTileId` set to the last death frame with `deathDuration: 2`.
  - **Coins**: Gold Coin (100) and Gold Coin 2 (100); Silver Coin, Silver Coin 2, Silver Coin B and Silver Coin B2 (50). Values match the existing Gold (100) and Silver (50) coins. Behavior follows the Kenney Pixel Platformer coin (`kenneyPixelPlatformer`, `collect` fx none, `animationPrefix`).
  - **Fixed:** coin `defaultTileId`s lacked the `Rocky-Roads-` prefix, so coins were missing from the palette and map and the preview reported missing tile assets. The prefix is now added.
  - **Fixed:** the coins set `kenneyPixelPlatformer: true`, which made the browser engine return the static coin frame before the animation lookup. The flag is removed from new placements. Coins placed before that change keep the flag in their saved props, so `resolveEntityTileId` now lets any entity with its own registered `animationPrefix` skip that early return. Verified by a Node harness that loads the engine template and resolves old-prop coins through all six frames.
  - **Acceptance:** entries appear in the Rocky Roads source group with the defaults above, and the preview reports no missing tiles. *Confirmed in the preview.*

- [ ] **Task RR37.4 — Verify Slime Death and Idle Playback** *(Medium; open)*
  - Owner role: runtime maintainer. The death sequence currently shows one static sprite (`Death-Frame-3`) through `deathTileId`. The 3-frame `death` state is registered but the runtime's playback of that state was not verified.
  - **Fixed in code (root cause):** `updateEnemies` returns early for a dying enemy and never re-resolves its tile, so the enemy stayed pinned to `deathTileId` (one frame). Dying enemies now advance `animTimer` and re-resolve `tileId` each tick, so `death` frames play once and the last frame holds. Death without death frames still shows `deathTileId`. Verified by a Node harness that runs `updateEnemies` on a dying slime and sees all three death frames. The LÖVE export has no death handling, so its slimes still disappear on death; this is unchanged.
  - Next action: in the preview, confirm the walk cycle, the idle alias and that all three death frames play.
  - **Acceptance:** a stomped slime plays its death sequence (or the documented static fallback), and walk/idle frames animate without gaps.

- [x] **Task RR37.5 — Confirm Coin and Slime Gameplay and Export** *(Medium; closed 2026-11-10: user confirmed coin and slime gameplay and export in the map editor and both JS Previews. Matcher decision: leave `editor/state.js` (~line 2055) unchanged, since no old Rocky Roads saves exist)*
  - Owner role: QA maintainer. Place each new slime and coin in the editor, play through them in the preview, and check that coins award 100/50, slimes move left at the Kenney slime speed, and the exported game includes the frames and animations.
  - Also decide whether the upload filename matcher (`editor/state.js`, around line 2055) should recognize `Rocky_Roads_*` names; it does not today.
  - **Acceptance:** each new entity works in a playtest and export, and the matcher decision is recorded. Recorded: matcher unchanged.


## Phase 62: Rocky Roads Terrain Variants (2026-11-12)

- [x] **Task RR62.1 — Add Mirrored and Rotated Terrain Variants** *(Medium; implemented)*
  - Owner role: Art pipeline maintainer. For each of the 12 Rocky Roads Terrain sheets (desert, desert-b, desert-b2, dirt-b, dirt-b2, lava, lava-b, lava-b2, lava-b3, lava-b4, snow-b, snow-b2), add pre-rendered PNG/YAML variants under the `rocky-roads-terrain-addendums` category, following the RR37 import pattern. Base sheets are unchanged.
  - Each variant keeps the source layout and frame names, and transforms every 16x16 frame in place. Variants: `-flipx` (X mirror), `-flipy` (Y mirror), `-flipxy` (X+Y mirror), `-rot90`, `-rot270` (clockwise), `-flipx-rot90` and `-flipx-rot270` (rotations of the X mirror).
  - Dihedral dedupe: X+Y is pixel-identical to a 180° rotation, and rotations of the Y mirror equal rotations of the X mirror. So a separate rot180 sheet and the Y·rot and XY·rot sheets are omitted as duplicates. This gives 7 distinct sheets per base, 84 in total.
  - Registered in `utils/assets.js` and precached in `sw.js` (cache `platformer-studio-v220`).
  - **Acceptance:** each new variant appears in the palette under Rocky Roads addendums, its frames match the mirrored or rotated base frames, and `tests/sw-coverage.mjs` passes.
  - Next action: in the map editor, place one variant of each kind and confirm the orientation in the preview.

- [x] **Task RR62.2 — Terrain Variants for Grassland and Underwater** *(Medium; implemented)*
  - Owner role: Art pipeline maintainer. Applies the RR62.1 variants to Rocky Roads Terrain Grassland, Grassland B, Underwater and Underwater B: `-flipx`, `-flipy`, `-flipxy`, `-rot90`, `-rot270`, `-flipx-rot90`, `-flipx-rot270` (28 sheets). These sheets set no `width`/`height` per frame, so they use the header's 16x16 sprite size. Source sheets have no opaque pixels outside their frames. Base sheets are unchanged.
  - Registered in `utils/assets.js` and precached in `sw.js` (cache `platformer-studio-v221`).
  - **Acceptance:** the variants appear in the palette under Rocky Roads addendums, and `tests/sw-coverage.mjs` passes.
- [x] **Task RR62.3 — Draw Tool Places Entities and Decorations** *(Medium; implemented)*
  - The Entity tool merges into Draw. On a tile layer, Draw paints tiles. On an entity or decoration layer, Draw places the palette's selected entity or decoration, and clicking an existing one selects it. The separate Entity toolbar button, N key and tool-wheel slot are removed. Palette picks switch to Draw. Legacy `entity` tool values still work. The Overworld editor is unchanged.
  - **Acceptance:** on a Foreground layer Draw paints tiles; on Entity or Decoration layers it places the selected palette item, and no Entity button appears.

## Phase 38: Rocky Roads Hazards and Obstacles (2026-11-07)

Best-solution coding tasks for the Rocky Roads obstacle set. Shared decisions:

- All new hazards are indestructible: stomp, spin, star and blast never remove them. Add their subtypes to the indestructible set used by isIndestructibleSpike.
- Hazard behaviour lives in a new template, export/templates/rocky-roads-hazards.js.tpl, loaded before engine.js.tpl in the exporter template list. Pure helpers there can be tested in Node. engine.js.tpl only calls them.
- Scope for this phase: HTML preview and HTML export. LÖVE and Rust parity is a recorded follow-up (RR38.11).
- Enemy sprites face left. Flip when moving right.

- [x] **Task RR38.1 — Fire Hazard (static, animated, damaging)** *(High; closed 2026-11-10: user confirmed in JS Preview (modal and new tab) and the map editor; tests/rocky-roads-hazards.mjs passes)*
  - Subtype rr_fire, using the Big Flame Amigaish sheet (23x28, 6 frames, rocky-roads-big-flame-amigaish). Frames loop. Contact deals hazard damage. No movement.
  - **Acceptance:** the fire animates in the preview, hurts on contact, and cannot be stomped, spun or blasted away.

- [x] **Task RR38.2 — Small Flame Trail Hazard** *(High; closed 2026-11-10: user confirmed in JS Preview (modal and new tab) and the map editor; tests/rocky-roads-hazards.mjs passes)*
  - Subtype rr_flame, using the Flame Amigaish Anim sheet (16x16, 6 frames). It is a runtime-spawned fire used by RR38.7. It loops, deals hazard damage, and expires after a lifetime (4 seconds) so trails do not clutter the level.
  - **Acceptance:** a spawned flame animates, hurts on contact, and is removed when its lifetime ends.

- [x] **Task RR38.3 — Saws with Motion Option** *(High; closed 2026-11-10: user confirmed in JS Preview (modal and new tab) and the map editor; tests/rocky-roads-hazards.mjs passes)*
  - Subtype rr_saw, using Saw Amigaish (34x34, 3 frames) and the B sheet as a variant. Property motion: stationary (default), horizontal, or vertical. Property pathLength (cells, default 3) and speed (cells per second, default 2). Horizontal or vertical saws move from the placed cell along the path, reverse at each end, and never leave the path.
  - Indestructible. Contact deals hazard damage.
  - **Acceptance:** stationary saws do not move. Horizontal and vertical saws cover exactly pathLength cells and reverse. A Node check confirms the path endpoints.

- [x] **Task RR38.4 — Birds with Colour Speeds and Beak Damage** *(High; closed 2026-11-10: user confirmed in JS Preview (modal and new tab) and the map editor; tests/rocky-roads-hazards.mjs passes)*
  - Eight subtypes, one per bird colour (blue, brown, green, greyish, greyish-1, purple, red, yellow), each with a different default speed in the palette (the speed prop is editable). Birds fly in their facing direction, ignore gravity, and reverse at solid walls. Birds flip when flying right.
  - Damage only on a beak-first collision: the player overlaps the bird and the player's centre lies on the beak side (the direction of travel). Side, top, or tail contact does nothing.
  - Birds are indestructible.
  - **Acceptance:** each colour has a distinct speed. A beak-side overlap damages, and any other overlap does not. A Node check covers both cases.

- [x] **Task RR38.5 — Quicksand Zone** *(High; closed 2026-11-10: user confirmed in JS Preview (modal and new tab) and the map editor; tests/rocky-roads-hazards.mjs passes)*
  - Subtype rr_quicksand, using the Quicksand Amigaish Anim sheets (32x32, 8 frames, A and B variants). While the player overlaps the block, the player sinks at a constant rate toward the bottom of the block. Jumping is allowed while sinking and frees the player from the pull. Horizontal speed is halved while touching.
  - The quicksand is not damaging and is indestructible.
  - **Acceptance:** a player who stands in quicksand reaches the bottom of the block. A jump escapes. Horizontal speed inside is half the normal value in a Node check.

- [x] **Task RR38.6 — Sand Tornado B Lift** *(High; closed 2026-11-10: user confirmed in JS Preview (modal and new tab) and the map editor; tests/rocky-roads-hazards.mjs passes)*
  - Subtype rr_sand_tornado_b, using Sand Tornado Amigaish B (48x48, 8 frames). The rocky-roads-dust-b FX is drawn centred at the bottom of the sprite. Property motion: stationary (default) or horizontal, with pathLength and speed as for saws.
  - Inside the funnel, the player is lifted upward with some lateral drift. The player escapes by jumping. The lift is not damage.
  - Indestructible.
  - **Acceptance:** a player inside the funnel rises. A jump ends the lift. A Node check confirms the lift direction and the jump escape.

- [x] **Task RR38.7 — Fire Slime Flames** *(Medium; closed 2026-11-10: user confirmed in JS Preview (modal and new tab) and the map editor; tests/rocky-roads-hazards.mjs passes)*
  - Fire slimes (fire-slime-amigaish sheets) spawn an rr_flame every 0.5 cells of travel while walking. On death they spawn one rr_flame in front of the slime, on the ground in its facing direction. Trail flames burn for 4 seconds and then clear. The death flame never burns out: it stays in the level as an obstacle.
  - **Acceptance:** a Node check shows flames spaced 0.5 cells apart while walking, and exactly one death flame.

- [x] **Task RR38.8 — Fireball Launchers with Rotations** *(Medium; closed 2026-11-10: user confirmed in JS Preview (modal and new tab) and the map editor; tests/rocky-roads-hazards.mjs passes)*
  - Use the fireball sheet (fireball-amigaish-anim, 14x10, 4 frames). Rotation is applied at draw time from the entity's rotation in degrees (set from the launch direction), so no rotated sheets are generated. The sheet is registered in utils/assets.js.
  - Four launcher entities: Fireball Up, Down, Left and Right. Each spawns a fireball at its placed location, moving in its direction. Optional property frequency (seconds between shots, default 2).
  - Fireballs are indestructible hazards. They are removed on solid contact or after leaving the level bounds.
  - **Acceptance:** each launcher fires in its own direction from its placed cell at the frequency set. A Node check confirms the direction and interval.

- [x] **Task RR38.9 — Palette, Asset Registration and Service Worker** *(Medium; done: cache platformer-studio-v80. Every Rocky Roads sheet is precached, including the tornado trio and the sheets of the earlier Rocky Roads sets; tests/sw-coverage.mjs passes)*
  - Register every new sheet in utils/assets.js with the rocky-roads-asset-addendums category. Add palette entries in editor/entities-panel.js with defaultProps and defaultTileId. Add frame tagging for animated obstacles. Add precache entries and bump the cache name in sw.js to platformer-studio-v79.
  - **Acceptance:** every new entity appears in the palette with its sprite, and the service worker lists every new asset.

- [x] **Task RR38.10 — Node Harness and Regression Suites** *(Medium; done: tests/rocky-roads-hazards.mjs passes; stomper-runtime, worker-smoke, preview-trust, level-undo, preview-scaling, overworld-progress and overworld-transitions pass)*
  - Add tests/rocky-roads-hazards.mjs covering each rule in RR38.1 to RR38.8. Run node --check on each touched file and run the existing suites (stomper-runtime, worker-smoke, preview-trust, level-undo).
  - **Acceptance:** the new harness and existing suites pass.

- [x] **Task RR38.12 — Playtest Fixes: Birds, Dust, Fireballs and Sprite Scale** *(High; closed 2026-11-10: user confirmed in JS Preview and the map editor; RR38.1–38.8 closed the same day)*
  - **Birds** moving right faced left. Fixed: the renderer flips `rr_bird_*` when `direction > 0`.
  - **Tornado dust** showed magenta frames. The dust cycle used 17 frames, but the dust-b sheet has 8. Fixed: the cycle uses 8.
  - **Fireballs** all faced right, and a fireball hidden between shots drew the package emoji on terrain contact. Fixed: the renderer rotates `rr_fireball_*` by its `rotation`, and a hidden fireball keeps its tile and is skipped.
  - **Scale:** hazards were sized by cell ratio, so sprites looked inconsistent. Fixed: each hazard takes its sheet's art pixel size times `tileSize / 16`, the same scale as the 16px tiles. Ground hazards (fire, tornado) sit on the bottom of their cell; quicksand hangs from its cell's top-left corner; the rest are centred in it.
  - **Map editor:** Rocky Roads hazards were fitted into one 16px cell, so they looked smaller than in the preview. Fixed: `editor/rendering-worker.js` draws them at the same native size and placement as the game.
  - **Quicksand offset:** the preview drew quicksand 1 row up and half a cell left of its cell. Fixed: it anchors at its cell's top-left corner.
  - **Acceptance:** in the preview, birds moving right face right, the tornado dust uses only Rocky Roads frames, fireballs point along their launch direction and show the fireball sprite on terrain contact, and hazard sprites are the same scale as the tiles. Node checks cover the bird flip, dust count, fireball tile and rotation, and scale in `tests/rocky-roads-hazards.mjs`.

- [ ] **Task RR38.11 — Follow-up: LÖVE and Rust Parity** *(Low; open)*
  - Mirror the hazard behaviour and the enemy death playback in export/lua-entities.js and the Rust export. Not in this phase.
  - **Acceptance:** recorded as the open follow-up. Re-check when the LÖVE export is next prioritised.

## Phase 39: Crates, Lightning, Bird Riding and Small Flame (2026-11-08)

Best-solution coding tasks from the playtest. Shared rules: Phase 38 applies, so every new hazard is indestructible and sprites face left. Scope is the HTML preview and HTML export, with LÖVE and Rust parity under RR38.11.

- [x] **Task RR39.1 — Crates Keep Moving Past a Nudge** *(High; implemented 2026-11-14, awaiting live confirmation: `tests/rocky-roads-hazards.mjs` and `tests/stomper-runtime.mjs` pass)*
  - **Cause:** the right-hand push probes the cell at `floor((o.x + o.w) / ts)`. Once a crate sits off the cell grid (after a nudge, or while stacked or resting on a block), its own footprint covers that probe cell. `isSolid` is called without the crate as `callerEntity`, so the crate blocks itself and the push stops for good. The left push probes a cell the crate does not overlap, so it still works.
  - **Solution:** replace both probes with one helper. It checks the cell just past the leading edge (`o.x + o.w + 0.5` to the right, `o.x - 0.5` to the left) and passes `o` as `callerEntity`, so a crate never blocks itself. Other crates, blocks and walls still stop the push.
  - **Acceptance:** a crate nudged to a fractional x keeps moving right while B and Right are held. A crate with a solid directly in front stops. A Node check confirms the engine's push probes sit past the leading edge and pass the crate as the caller. Live confirmation of the nudged crate is still needed.

- [x] **Task RR39.2 — Rocky Roads Lightning Obstacle** *(High)*
  - Subtype `rr_lightning`, using the Lightning Amigaish Anim sheet (32x32, 24 frames, `rocky-roads-lightning-amigaish-anim`). It is a static, looping obstacle: contact deals hazard damage and it never moves.
  - Placement: the lightning is bottom-aligned. The tapped cell's bottom edge is the sprite's bottom edge, so the sprite rises above the tapped cell. The engine (`RR_GROUND_SUBTYPES`) and the editor renderer (`RR_GROUND_HAZARDS`) use the same rule.
  - Register the sheet's frames as `rocky_roads_lightning` in the hazard frame pattern in `utils/assets.js`, which currently omits Lightning. Add the palette entry `Rocky Roads Lightning` in `editor/entities-panel.js`, add the subtype to `RR_HAZARD_SUBTYPES` and `RR_ART_SIZE`, and add it to the editor's native-hazard list in `editor/rendering-worker.js`.
  - **Acceptance:** the lightning appears in the palette, animates in the preview, hurts on contact, and cannot be stomped, spun or blasted away. A Node check covers the hazard set and the art size.

- [x] **Task RR39.3 — Ride Birds by the Back** *(High)*
  - Birds keep their beak rule. A player who overlaps the beak side of a bird is hurt, at any height.
  - A player who falls onto a bird's back lands on it. The landing is valid when the player is falling, the player's centre is not on the beak side, and the player's bottom is within half a cell of the bird's top. The player then rides: the bird carries the player by its per-frame step, the player stays on the bird's top, and the player can walk along it.
  - The ride ends when the player jumps, walks off the bird's edge, or the bird is removed. Side and tail contact still does nothing.
  - Implementation lives in `export/templates/rocky-roads-hazards.js.tpl`: `rrFlyBird` records the step it moved, `rrCollide` makes the landing and the beak check, and `rrPlayerZones` carries the rider.
  - **Acceptance:** a Node check shows a landing on the back rides the bird, a landing with the centre on the beak side hurts, and a jump ends the ride. A beak overlap still hurts, and a tail overlap does nothing.

- [x] **Task RR39.4 — Small Flame Obstacle (Kept Separate from Big Flame)** *(High)*
  - Keep Big Flame (`rr_fire`) as it is. Add a palette obstacle `Rocky Roads Small Flame` with subtype `rr_flame`, using the Flame Amigaish Anim sheet (16x16, 6 frames, `rocky-roads-flame-amigaish-anim`) with the `rocky_roads_flame` animation prefix.
  - A placed small flame is permanent (lifetime Infinity). Only the trail flames from fire slimes (RR38.7) expire after 4 seconds.
  - **Acceptance:** Big Flame and Small Flame are two palette entries. A placed small flame animates, hurts on contact, and never expires. A Node check covers the lifetime.

- [x] **Task RR39.6 — Rider Height, Tornado Spin and Draw Order** *(High)*
  - **Rider height:** a rider on a bird sits with the player's feet 16 px above the bird sprite's midpoint. The bird is drawn above the player, so the bird covers the lower legs.
  - **Tornado spin:** while the funnel lifts the player, the player sprite spins and moves on a tall lengthwise oval (2 turns a second) while the funnel carries them up. It returns upright when the spin stops. Dust swirl was tried and dropped.
  - **Draw order:** birds and Rocky Roads quicksand are drawn above the player (weight 65, player 60), so quicksand covers the player.
  - **Acceptance:** Node checks cover the rider height, the spin starting and stopping, and the draw-order weights. A visual check in the preview is still needed.

- [x] **Task RR39.7 — Tornado Top** *(High)*
  - At the top edge of the funnel the player stops being lifted, holds that height and sweeps left to right across the funnel's width. The vertical oval is off there, so nothing bobs.
  - A jump in the funnel launches the player upward, so they do not drop to the bottom.
  - **Acceptance:** Node checks cover the single held height, the sweep, and the jump launch. The user confirmed the tornado looks okay for now.

- [ ] **Task RR39.5 — Parity Follow-up** *(Low; under RR38.11)*
  - LÖVE and Rust parity for lightning, bird riding and the crate fix is recorded under RR38.11.

## Phase 40: Entity Sound Settings (2026-11-09)

- [x] **Task SS40.1 — Respawn Sound Drop-down** *(High)*
  - The Respawn Sound drop-down for respawn-enabled enemies and falling platforms was empty, because it listed only sounds already added in the Sound Designer.
  - Every sound drop-down lists the project's sounds and the pre-packaged library. Choosing a library sound adds it to the project and assigns it.
  - **Acceptance:** the respawn drop-down on a respawn-enabled enemy and on a falling platform lists sounds, and a chosen sound plays on respawn in the web export.

- [x] **Task SS40.2 — Trigger-specific Sound Slots** *(High)*
  - Each entity type gets the sound slots that match its trigger: collectibles (collected), enemies (idle, defeated, respawn), blocks (bump), breakable blocks (break), other obstacles (collision), and players (spawn, jump, defeated).
  - Every drop-down has a hint and an "Open Sound Designer" button. The hint says sounds can be added or created there.
  - **Acceptance:** the Entity properties panel shows the slots for each type, and each slot plays only on its trigger.

- [x] **Task SS40.3 — Collected Sound for Collectibles** *(Medium)*
  - Collectibles (Hearts, Coins, Fruit, Keys, Gems, Stomper Gems, Stomper Sapphires, Bomb) get a Collected sound. It plays once when the item is collected and replaces the default pickup sound.
  - **Acceptance:** collecting an item with a Collected sound plays that sound, and items without one keep the default.

- [x] **Task SS40.4 — Enemy Idle and Defeated Sounds** *(Medium)*
  - Enemies get an Idle sound that loops only while the enemy is in the camera view. One loop plays per sound, so duplicate copies do not stack.
  - Enemies get a Defeated sound that plays once when the enemy is defeated, in place of the default enemy-death sound.
  - **Acceptance:** an off-screen enemy plays no idle loop, and the loop stops when the enemy leaves the view or is defeated.

- [x] **Task SS40.5 — Player and Stomper Sounds** *(Medium)*
  - Players get Spawn/Respawn, Jump and Defeated sounds.
  - The Stomper player gets Crouch, Charge Complete (separate slot), Charged Jump Release, Wall Jump, Wall Slide (loop while sliding), Power Stomp Start and Power Stomp Landing sounds.
  - **Acceptance:** each Stomper event plays its own sound once per event, and the wall slide loop stops when the wall slide ends.

- [x] **Task SS40.6 — Block Bump Sound** *(Low; closed 2026-11-10: user confirmed in JS Preview after the head-hit fix)*
  - Reopened 2026-11-10: the user's JS Preview test found the bump sound silent on every tested block. Cause: the first head hit on a block that releases contents (coin, heart, item) played only the pop-out and content sounds. Fixed in `engine.js.tpl`: every head hit from below plays the Bump sound (default block hit) once, a grey brick's final hit plays Break, and the duplicate bump calls are removed. Needs the user's JS Preview confirmation.
  - Block entities get a Bump sound that plays when the player hits the block from below, in place of the default block-hit sound.
  - Grey brick blocks also get a Bump sound, for hits that do not break them (Break stays for the final hit).
  - **Acceptance:** bumping a block, or a grey brick that is not yet broken, with a Bump sound plays that sound.

- [x] **Task SS40.7 — Obstacle Sort and Export Coverage** *(Medium)*
  - Obstacle subtypes are sorted into three groups: Block (bump), Breakable (break), and Obstacle (collision). Every slot's sound is exported, and the used-sound list covers the new fields.
  - **Acceptance:** a sound assigned to any new slot appears in the exported sounds.json. The Lua and Rust exports are not yet updated for these slots.

- [x] **Task SS40.8 — Block Pop Out Sound** *(Low)*
  - Blocks that release their contents (an item, an enemy or a placed entity) get a Pop Out sound that plays when the contents come out. This covers items released from a block's drop.
  - The Pop Out sound is separate from the released item's Collected sound. Both can be set independently.
  - **Acceptance:** a block with a Pop Out sound plays it when it releases an item, and blocks without one keep the default.

- [x] **Task SS40.9 — Bomb Sounds** *(Medium)*
  - The Bomb collectible gets a Collected sound, plus a Bomb Set sound (played when the player places the bomb) and a Bomb Explode sound (played when the placed bomb explodes).
  - The placed bomb uses the sounds of the last Bomb collected. Mouse-laid bombs keep the default sounds.
  - Bomb Explode has no default sound. A project chooses one if it wants an explosion sound.
  - **Acceptance:** placing and exploding a bomb plays the chosen Bomb Set and Bomb Explode sounds. Without a chosen sound, the placed bomb plays the default block hit sound for that action.

- [x] **Task SS40.10 — Crouch Sound Plays Once** *(Low)*
  - The Crouch sound plays once when the player starts crouching (normal or Stomper), not on every frame while crouched.
  - **Acceptance:** holding crouch plays the Crouch sound one time; releasing and pressing again plays it again.

- [x] **Task SS40.11 — Wall Slide Sound Replay Delay** *(Low)*
  - The Wall Slide sound plays once per slide instead of looping. It can play again only 2 seconds after the previous sound finished, while the slide continues.
  - **Acceptance:** a long wall slide plays the sound, waits 2 seconds after it ends, then plays again if still sliding.

- [x] **Task SS40.12 — Platform Collision Sound** *(Low)*
  - Moving, floating, stomper bridge and Pixel Frog platforms use a Collision Sound that plays when they newly touch a solid block or tile. Platforms no longer play it on player contact.
  - **Acceptance:** a moving platform that runs into a block or tile plays its Collision Sound once per contact. Platforms without a sound stay silent.

- [x] **Task SS40.13 — Moving Platform Rider Handoff** *(Medium)*
  - When moving platforms overlap, the player stays on the platform they are riding. Only one moving platform carries the player each frame, and it keeps the player until the player leaves its top.
  - **Acceptance:** standing on one of two overlapping moving platforms, the player moves with that platform and does not get passed to the other one.

- [x] **Task SS40.14 — Platform Rider Handoff Across Platform Types** *(Medium)*
  - SS40.13 covered only moving platforms. Pixel Frog platforms also carry the player, so an overlap between a Pixel Frog platform and a moving platform still handed the player between them. One rider is now chosen per frame across moving and Pixel Frog platforms.
  - **Acceptance:** standing where a horizontal Pixel Frog platform overlaps a vertical moving platform, the player stays on the platform they were riding.

## Phase 41 — Release Sounds

- [x] **Task SS41.1 — Spring Release Sound** *(Medium)*
  - **Done:** the Release Sound slot was already in the properties panel (`utils/entity-sound-slots.js`). The engine's player-launch path already played it. This pass fixed enemy and item launches, which played the hard-coded `'jump'` and ignored the slot; both paths now use `playSlot`. `tests/spring-release-sound.mjs` compiles the real engine and checks that a chosen sound plays for an enemy and an item launch, that an empty slot keeps `'jump'`, and that a spring launching nothing plays nothing. Negative probe confirmed (reverting the enemy path fails the test). `CACHE_NAME` bumped to `v146` for the precached engine change. Browser play-through of a spring with a chosen sound is not run.
  - Spring entities get a Release Sound in the properties panel. It plays when the spring launches the player or an entity.
  - An empty slot keeps the current spring launch sound.
  - **Acceptance:** a spring with a chosen Release Sound plays it on launch, and a spring without one plays the current sound.

- [x] **Task SS41.2 — Ladder Release Sound** *(Medium; closed 2026-11-10: user confirmed in JS Preview)*
  - Ladder blocks and Metal Ladder blocks get a Release Sound in the properties panel. It plays when the block releases its ladder, whether the ladder comes from a bump, a stomper hit, a spin, or a head hit.
  - An empty slot keeps the current sounds.
  - **Acceptance:** a ladder block with a chosen Release Sound plays it once when the ladder starts to extend, and a Metal Ladder block shows the same setting.
  - Status 2026-11-10: confirmed in JS Preview. The block bump sound failure found during this test is tracked in SS40.6.

## Phase 42 — Pixel Frog Entity Parity with Pixel Adventure (2026-11-10)

Reference: Ray706/Pixel-Adventure (MIT), `src/game.js`, `src/render.js`. Match behaviour and sprite scale only. Do not copy upstream level designs, and do not use the separate salloom-domani/Pixel-Adventure project. Pixel Frog art is CC0 1.0. Numbers below are in tiles and tiles/s unless noted. Tile size is the engine's tileSize.

Shared scale rule: a source sprite pixel is drawn at tileSize / 16 px, as Pixel Frog Platform, Platform 2, Falling Platform and Spikes (Up) already do. Use the reference draw sizes below where they differ from the sprite size.

Recommended order: PF42.5 (scale), PF42.3 (fire sides), PF42.2 (spike head), PF42.4 (rock head), PF42.1 (fruit).

- [x] **Task PF42.1 — Box Fruit Pop Parity** *(Medium; closed 2026-11-10: user confirmed in JS Preview; Node tests in tests/pixel-frog-fruit.mjs pass)*
  - Current: fruit pops out about 1 tile above the box top at 16 tiles/s, so it rises about 3 tiles. Reference: fruit starts at the box centre plus 0.4 tiles, with x jitter of ±0.175 tiles. It rises at 7 to 10 tiles/s with horizontal speed in ±3 tiles/s, falls under gravity 42 tiles/s², and loses horizontal speed at 0.985 per frame (60 fps).
  - Solution: in `spawnPixelFrogBoxFruit` (engine.js.tpl), start 0.4 tiles above the box centre, jitter x by ±0.175 tiles, and pick vy = -(7 + rand × 3) tiles/s and vx = (rand − 0.5) × 6 tiles/s (`pixelFrogBoxFruitDrop` in pixel-frog-boxes.js.tpl, constants in `PF_FRUIT`). Apply damping as `vx *= Math.pow(0.985, dt × 60)` so it is frame-rate independent. Keep the existing hits per box (Box 1 and Empty Box 1 hit, Box 2 one fruit per hit, Box 3 and Box 1 seven and three fruit on break, Box 3 seven on break). Move the constants into `pixel-frog-fruit.js.tpl` so the editor and exporter share them. A fruit that lands on solid terrain stops, becomes idle, and is collected when the player's centre (y − 0.25 tiles) is within 1.15 tiles of it.
  - **Acceptance:** breaking Box 1, 2 and 3 pops fruit that peaks about 0.6 to 1.2 tiles above its spawn point (v²/2g, g 42), drifts at most 3 tiles/s sideways, lands on terrain and waits to be collected. Node tests in `tests/pixel-frog-fruit.mjs` cover the speed ranges and the damping.

- [x] **Task PF42.2 — Spike Head Direction and Hit Shape** *(Medium; closed 2026-11-10 after a revision requested by the user: hurt uses the head's opaque sprite pixels, not the octagon. User confirmed in JS Preview; tests/pixel-frog-spike-head.mjs checks the direction options, the ray reverse and the pixel-row hurt)*
  - Reference: Spike Head moves in a line along its direction (default right, speed 0.35 tiles/s). It casts a 1.3-tile ray ahead to find a blocking tile, then reverses. It hurts only when the player's body overlaps its octagonal `SPIKE_HEAD_COLLIDER` (8 points, about ±1.38 tiles), not its full square.
  - Solution: add a Direction select to the properties panel for `pf_spike_head` with four values, Up, Down, Left and Right (saved as `props.direction`, default Right). Movement, ray check and reverse timing follow `updateMovingHead` in the reference. Revision (2026-11-10, requested by the user): death uses the head's opaque sprite pixels, not an octagon. `pixelFrogSpikeHeadHurts` in `pixel-frog-heads.js.tpl` checks the rider's box against each opaque pixel run of the current frame, so transparent pixels inside the box do not hurt. A rider on the spikes is hurt; a rider on the box top over clear air is not. Keep one palette entry.
  - **Acceptance (revised 2026-11-10):** each of the four directions in the panel moves the head along that axis, reverses on terrain, and only hurts when the player overlaps an opaque pixel of the sprite. A Node test covers the pixel-row hurt and the ray.

- [~] **Task PF42.3 — Fire Hits Only on Its Fire Side** *(High)*
  - Current: the flame is always the upward 1 × 2 tile column, so the fire hurts from above whatever way it faces. Reference: the fire's flame sits on the side named in its rotated variant (up, down, left, right). The palette has only the up-facing fire.
  - Solution: keep `pf_fire` as the up-facing variant for existing projects. Add `pf_fire_right`, `pf_fire_left` and `pf_fire_down` as palette entries beside it, using the Fire Off art rotated at draw time to face each side (`PF_FIRE_ANGLE`; no rotated art is shipped). Up and down flames are 1 × 2 tiles; left and right flames are 2 × 1 tiles. Each flame is anchored at the fire's back edge and points outward, as the up flame does: above (up), below (down), left of (left) or right of (right) the 0.9 × 1.45 base. `pixelFrogFireFlameRect` takes the side from the subtype and hurts only the player overlapping that rectangle while the fire is On. Add the subtypes to `PF_TRAP_SUBTYPES`, `PF_TRAP_EXPORT_SUBTYPES` and the solid list if needed, and update the engine and renderer for each side.
  - **Acceptance:** a right-facing fire hurts a player standing on its right side and does not hurt one above it. Palette shows four Fire entries, and the editor, preview and exports agree. Extend `tests/pixel-frog-fire.mjs`.
  - **Status (partial):** Node evidence passes: `tests/pixel-frog-fire.mjs` checks all four sides (only the outward cell burns while On, idle is not lethal, placement and 2×1 / 1×2 flame sizes), and `tests/pixel-frog-draw-rect.mjs` checks the export and palette sets. Wiring is in `pixel-frog-traps.js.tpl` (`PF_FIRE_ANGLE`), `engine.js.tpl` (hazard loop), `editor/rendering-worker.js` (rotated draw), `editor/entities-panel.js` (four palette entries) and `export/exporter.js`. Outstanding: browser check that each rotated flame is drawn on its side in the editor and preview, and that a player on the right of a right-facing fire is hurt in play. Native Lua/Rust parity is PR53.7.

- [x] **Task PF42.4 — Rock Head Directions and Clockwise Movement** *(Medium; closed 2026-11-10: user confirmed in JS Preview; Node tests in tests/pixel-frog-rock-head.mjs pass)*
  - Reference: Rock Head is a solid square (±1 tile collider). It moves in a line in its direction and crushes the player only when it moves into them, using the `rockHeadHitsPlayer` tolerance check. When it is blocked it turns. In screen coordinates (y down), clockwise turns (dx, dy) to (−dy, dx), so up becomes right, right becomes down, and so on. Counter-clockwise turns (dx, dy) to (dy, −dx).
  - Solution: give `pf_rock_head` the same Direction select as Spike Head (Up, Down, Left, Right) and a Movement select with Linear, Clockwise and Counter-clockwise, saved as `props.movement` (default Linear). In Clockwise or Counter-clockwise mode, a block turns the direction by the rule above instead of reversing. A block is a terrain tile or a solid block entity (box or solid block), checked with the same one-tile ray. Keep one palette entry per subtype.
  - **Acceptance:** a Clockwise Rock Head that starts moving right turns down when it hits a terrain tile or a box, then left, then up, and loops. Linear mode still reverses. Crush behaviour matches the reference test. Node tests cover the turn rule for both directions.

- [x] **Task PF42.5 — Scale Pixel Frog Entities Like the Platforms** *(High; closed 2026-11-10: user confirmed in JS Preview; tests/pixel-frog-draw-rect.mjs checks sizes at 16, 32 and 48, the editor drift guard, export-set membership and renderer/engine/worker wiring)*
  - Current: the editor (`editor/rendering-worker.js`) gives Box 1/2/3, Empty Box, Spike Head, Rock Head, Spiked Ball and Fire only the generic one-tile branch, so their art is the wrong size. Trampoline and arrow have explicit branches, but the preview and exports need the same rules.
  - Reference draw sizes (tiles): Box art 28 × 24 px at 1.55 × 1.35 (Empty Box uses Box 1 art). Spike Head and Rock Head 2.625 square. Spiked Ball 1.75 square, with chain links 0.5 tiles every 0.5 tiles. Fire 1 × 2 tiles from 16 × 32 px art. Trampoline 1.75 square from 28 × 28 px art. Arrow 1.125 square.
  - Solution: add one pure helper, `pixelFrogDrawRect(entity, tileSize)`, in `pixel-frog-traps.js.tpl` (box sizes in `PF_BOX_DRAW`, in `pixel-frog-boxes.js.tpl`). The engine, renderer and exporter use it directly. The editor worker cannot load template code, so it keeps an inline copy of the same numbers, and a drift test fails if they differ. It returns the art rectangle centred on the collision box, or on the bottom edge for trampolines, boxes and fire. Replace the trampoline/arrow special cases in `rendering-worker.js` with calls to the helper, and add branches for every subtype in the list above. Check each subtype in the exporter's lists so each is included in every export. Keep Pixel Frog Platform, Platform 2, Falling Platform and Spikes (Up) unchanged.
  - **Acceptance:** at tile sizes 16, 32 and 48, each listed entity's art in the map editor, preview game and every export matches its reference size in tiles, and sits on the same edge as the reference. The Pixel Frog Platform and Spikes (Up) art does not change. A Node test checks `pixelFrogDrawRect` for every subtype.

- [x] **Task PF42.6 — Arrow Bubble Directions and Despawn** *(Medium; closed 2026-11-10: user confirmed in JS Preview; Node tests in tests/pixel-frog-traps.mjs pass)*
  - Reference: a player who touches an arrow is pushed in the arrow's direction at 1350 × dt per frame on the axis, their vertical speed is reset first, the arrow's hit animation plays for 0.3 s, and the arrow then deactivates. Up, Down, Left and Right arrows exist.
  - Solution: add `pf_arrow_right`, `pf_arrow_down` and `pf_arrow_left` palette entries beside the up arrow (`pf_arrow`), and add them to `PF_TRAP_EXPORT_SUBTYPES`. Each variant uses the shipped bubble art, whose own arrow glyph points up, rotated at draw time (`PF_ARROW_ANGLE`: right +90°, down 180°, left −90°). No extra glyph is drawn. A bounce sets the player's velocity along the arrow's direction (`pixelFrogArrowBounce`, default 12 tiles/s, or the `knockback` prop), then the arrow goes into the hit state. When that finishes, the arrow is marked destroyed and no longer draws or triggers.
  - **Acceptance:** each arrow variant shows its glyph pointing the bounce direction in the editor, preview and every export. Bouncing on it sends the player that way and the arrow disappears. Node tests in `tests/pixel-frog-traps.mjs` cover the direction vectors, the rotation angles and the default speed.



## Phase 43 — Pixel Frog Sand, Mud and Ice Surfaces (2026-11-11)

Reference: Ray706/Pixel-Adventure (MIT), `src/game.js` (`currentSurface`, surface speed and sink, around lines 573 and 740–880) and `src/render.js` (draw order). Match behaviour and sprite scale only. Upstream places Sand, Mud and Ice as tile layers in `data/levels.json`; here they are Pixel Frog entities that the owner places, so no upstream level is used. Art is CC0 Pixel Frog, already imported as `pfpa:traps-sand-mud-ice-*` in `assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-traps.yaml`. Numbers are in tiles and tiles/s unless noted.

Shared scale rule: a source sprite pixel is drawn at tileSize / 16 px, as the other Pixel Frog entities do. Each 16 × 16 source cell is one tile at tileSize 16, 32 or 48.

Recommended order: PF43.1 (palette and art), PF43.2 (width and height), PF43.3 (scale), PF43.4 (collision), PF43.5 (surface control), PF43.6 (sink), PF43.7 (particles and draw order), PF43.8 (Lua).

- [x] **Task PF43.1 — Sand, Mud and Ice Entities and Art** *(Medium)*
  - Current: the editor has no sand, mud or ice entity. The sheet frames `traps-sand-mud-ice-sand-mud-ice-16x6:sand`, `:mud` and `:ice` are 48 × 80 px. Their top 48 × 48 px is a complete bordered tile (3 × 3 cells). The lower 48 × 32 px pattern is not a block edge and is not used.
  - Solution: add palette entries `pf_sand`, `pf_mud` and `pf_ice` (source 'Pixel Frog') in `editor/entities-panel.js`, each with default props `width: 1`, `height: 1`. Cut the art as a 9-slice of the top 3 × 3 cells: corners, edge runs and centre. Put the cell mapping in one pure helper, `pixelFrogSurfaceCells(w, h)`, that returns for each cell its source cell (column and row, 0 to 2) and its position. A width or height of 1 uses the centre cell.
  - **Acceptance:** Sand, Mud and Ice appear under Pixel Frog in the palette. A new block is 1 × 1 and draws its art. The Node test in `tests/pixel-frog-surfaces.mjs` checks the cell mapping for sizes 1 × 1, 1 × 3, 3 × 1 and 4 × 3.

- [x] **Task PF43.2 — Width and Height Options in the Properties Panel** *(Medium; implemented, awaiting live confirmation)*
  - Current: the properties panel has no width or height for Pixel Frog entities.
  - Solution: in `editor/properties-panel.js`, add a Width and a Height number row for `pf_sand`, `pf_mud` and `pf_ice`. Both are whole tiles from 1 to 40, saved as `props.width` and `props.height`, default 1. Changing either one redraws the block and updates its collision size at once. Values outside the range are clamped. Keep the rest of the panel as it is.
  - **Acceptance:** setting Width 4 and Height 2 gives a 4 × 2 tile block with the border on its outside edge. Saving, reloading and exporting keep the size.

- [x] **Task PF43.3 — Scale Surface Blocks in the Editor, Preview and Exports** *(High; implemented, awaiting live confirmation)*
  - Current: the editor (`editor/rendering-worker.js`), engine, renderer and exporter have no surface branch.
  - Solution: add `drawPixelFrogSurfaceBlock` (with `pixelFrogSurfaceTiles`) to a new `export/templates/pixel-frog-surfaces.js.tpl`, loaded before `engine.js.tpl` in `export/exporter.js` (both bundle paths) and in `tests/preview-scaling.mjs`. The block covers width × tileSize by height × tileSize, with each cell drawn at tileSize / 16 px per source pixel. The editor draws it with its own `drawPixelFrogSurfaceOnContext` in `editor/rendering-worker.js`, using the same cell rule. Add `pf_sand`, `pf_mud` and `pf_ice` to the exporter's used-tile and export lists, as the platforms are.
  - **Acceptance:** at tile sizes 16, 32 and 48, a block's art fills W × H tiles exactly, with cell edges on the tile grid, in the editor, preview and every export. The platform and spike art does not change.

- [x] **Task PF43.4 — Solid Surface Collision** *(Medium; implemented, awaiting live confirmation)*
  - Reference: upstream Sand, Mud and Ice are solid from every side, like the ground (`staticTileLayers`). The player stands on top, is stopped at the sides, and can be stopped from below.
  - Solution: make the blocks solid entities covering their full W × H tile rect, in `engine.js.tpl` (solid list, `isSolid`) and in the editor collision used for placement. They are not one-way, unlike the Pixel Frog platforms.
  - **Acceptance:** the player stands on a sand block, is stopped by its side and cannot pass through it from below. A Node test in `tests/pixel-frog-surfaces.mjs` checks the solid rect for a 3 × 2 block.

- [x] **Task PF43.5 — Surface Speed, Move Scale and Drag** *(High; implemented, awaiting live confirmation)*
  - Reference: `currentSurface()` is the surface block in the cell under the player's feet (the bottom edge minus 0.03 tiles). Sand sets max speed 4.5 and move scale 0.48, Mud 3.5 and 0.35, Ice 10 and 1; other ground uses 10 and 1. Drag comes from each surface: Sand drag 0.5 with end drag 1, Mud drag 1.1 (clamped to 1) with end drag 1, Ice drag 0 with end drag 0. The other ground uses end drag 0.3.
  - Solution: add `pixelFrogSurfaceControl(kind)` to `pixel-frog-surfaces.js.tpl`, returning { maxSpeed, moveScale, drag, endDrag }. The engine finds the surface from the entity cell under the feet, using the same footY rule, and applies it in the movement step (`vx` damping, the move push, and the max speed clamp). Surface blocks take priority over the ground entity under the feet.
  - **Acceptance:** a Node test checks each surface's values. In the preview, walking on Mud is slower than on Sand, and walking on Ice keeps its speed after the key is released.

- [x] **Task PF43.6 — Sinking in Sand and Mud** *(Medium; implemented, awaiting live confirmation)*
  - Reference: while grounded on Sand the player sinks by up to 0.58 tiles at 0.9 tiles/s. On Mud the limit is 0.8 tiles at 1.5 tiles/s. Off the surface the sink returns to 0 at 4 tiles/s. The sink only changes the drawn position, not the collision.
  - Solution: add the sink value `p._pfSink` to the engine's player update, using the rule above with the constants in `pixel-frog-surfaces.js.tpl`. The renderer draws the player lower by `_pfSink` tiles, so the sprite sinks in place, as upstream does. Ice never sinks.
  - **Acceptance:** standing on Sand, the player's sprite drops to 0.58 tiles below its normal place and rises back when it leaves. A Node test checks the sink timing.

- [x] **Task PF43.7 — Surface Particles and Draw Order** *(Low; implemented, awaiting live confirmation)*
  - Reference: jumping from Sand or Mud emits 8 particles (Sand or Mud Particle, spread 5 × 3, vy 3.2, gravity 8, life 0.48 s, size 0.3). Running on Sand or Mud emits a puff every 0.11 s (2 particles), on other ground every 0.15 s (1 particle). Ice emits a particle when speed is over 5 tiles/s. Sand and Mud draw in front of the player, Ice behind.
  - Solution: use the `pfpa:traps-sand-mud-ice-*-particle:frame-01` frames for the particles. Add these in `engine.js.tpl` and `renderer.js.tpl`, using the constants in `pixel-frog-surfaces.js.tpl`.
  - **Acceptance:** a jump from Sand shows the sand puff. Sand and Mud blocks cover the player's feet when the player stands in them.

- [x] **Task PF43.8 — Lua Export Parity** *(Medium; implemented, awaiting live confirmation)*
  - Current: the LÖVE export (`export/lua-entities.js`) has no surface blocks. Lua has no entity-solid collision, so the platforms hold the player to the platform top instead.
  - Solution: export the blocks as solid rects in the Lua world, with the same speed, move scale, drag and sink values from PF43.5 and PF43.6. Keep the same draw rect as PF43.3.
  - Gap (closed in code, runtime check open): the LÖVE side used to stand the player on top of a block only. `pfSurfaceSolid` in `export/lua-entities.js` now pushes the player out of a block from the sides and from below, as the HTML export does (PF43.4). The generated Lua compiles; running it in LÖVE is not checked yet, in the same way as PR34.9.
  - **Acceptance:** a Lua export with a sand block, a mud block and an ice block loads. The player's speed on each matches the HTML values. The LÖVE runtime check is listed as open in the same way as PR34.9.

## Phase 44: Spike Sherpa Slime (2026-11-14)

Best-solution coding tasks for the three Spike Sherpa Slime sheets (Raymond Dukes and Essssam, CC0). Sheets are 112x16 with 16x16 cells: walk frames at x 0, 16, 32, 48 and dead frames at x 64, 80, 96. Scope is the HTML preview and HTML export; LÖVE and Rust parity follows RR38.11.

- [x] **Task SH44.1 — Sheet Import, Naming and Registration** *(Medium)*
  - Move the three uploads into `assets/tiles/` as `spritesheet-rocky-roads-spike-sherpa-slime-amigaish.{png,yaml}`, `-amigaish-2` and `-amigaish-b`.
  - Normalise frame names to `Rocky-Roads-Spike-Sherpa-Slime[-2|-B]-(Walk|Death)-Frame-N`, the same pattern as the green slime. This drops "Amigaish" and fixes the `iFrame-1` typo in the B sheet.
  - Register the sheets in `utils/assets.js` (category `rocky-roads-asset-addendums`, 16x16). Extend the slime frame pattern so the frames tag as `rocky_roads_spike_sherpa_slime`, `_2` and `_b`, with walk and death states.
  - Add the sheets to the `sw.js` precache and bump `CACHE_NAME` to v122. Add a CREDITS.md entry.
  - **Acceptance:** the three sheets load in the Rocky Roads Asset Addendums tiles category, every frame resolves to its animation prefix, and `tests/sw-coverage.mjs` passes.

- [x] **Task SH44.2 — Enemies Palette Entries** *(Medium)*
  - Add three entries in `editor/entities-panel.js` under the Rocky Roads source, type `enemy`, in the Enemies section: `rr_spike_sherpa_slime`, `rr_spike_sherpa_slime_2` and `rr_spike_sherpa_slime_b`. Labels are "Rocky Roads Spike Sherpa Slime", "... 2" and "... B".
  - Build them with a factory like `makeRockyRoadsSlime`, using the same defaultProps (hp 1, speed 0.375, walk pattern, score 100, direction -1), `animationPrefix` and `deathTileId` (Death Frame 3), and `deathDuration` 2.
  - **Acceptance:** all three appear in the Rocky Roads Enemies section with their sprites and default tile IDs.

- [x] **Task SH44.3 — Movement Parity With Rocky Roads Slimes** *(Medium)*
  - The Sherpa slimes walk, turn at walls and ledges, fall, and die like the green and fire slimes. They take the generic walker path with the default interaction sheet (`'*'`), and are not hazards, fire slimes or spike slimes.
  - **Acceptance:** a Node check confirms the three subtypes are not hazards and are not in the fire set, and use the generic walk pattern.

- [x] **Task SH44.4 — Top Contact Hurts the Player** *(High)*
  - Landing on the top of a Sherpa slime hurts the player. The stomp does not defeat the slime, and the player does not bounce. This uses the same top geometry as stomping: the player is falling and the player's bottom is above 60% of the slime's height.
  - Attacks from above (stomp, power stomp, spin jump, charged blast from below) do not defeat a Sherpa from above, so the collision rule applies. Side and wall contact, and star invincibility, behave as they do for other Rocky Roads slimes.
  - Implementation: a helper `isSpikeSherpaSlime(e)` and a shared top-contact check in `export/templates/engine.js.tpl`. Use it in `checkPlayerEnemyCollisions()` before the stomp branch, and in the attack loop near line 3321.
  - Spin dash fix (confirmed in the preview): `isIndestructibleSpike()` matched any subtype containing "spike", so attacks skipped Sherpa slimes and side contact hurt the player. It now returns false for Sherpa slimes, so a side spin dash defeats them through the `'*'` interaction defaults, as it does for other slimes. Sherpas are also no longer star-immune through that helper. The `sw.js` cache is v123.
  - **Acceptance:** a Node check covers the helper, top contact damaging the player, side contact not damaging it, a stomp leaving the slime alive, and a side spin dash defeating it. Confirmed in the preview: a side spin dash kills, top landing hurts, and walking in from the side hurts. Rotated levels are tracked in SH44.6.

- [x] **Task SH44.5 — Harness and Regression Suites** *(Medium)*
  - Extend `tests/rocky-roads-hazards.mjs` with the palette, animation tagging, top-contact and movement checks. Run `rocky-roads-hazards`, `pixel-frog-surfaces`, `stomper-runtime`, `sw-coverage`, `preview-scaling` and `runtime-fixture-sources`.
  - **Acceptance:** every suite passes and the new checks cover SH44.1 to SH44.4.

- [x] **Task SH44.6 — Rotated-Level Top Contact** *(Medium; closed: the attack-loop skip is now gravity-relative and unified with the collision pass; `tests/sherpa-top-contact.mjs` covers upright and rotated gravity)*
  - Known gap: the collision pass decides top contact from gravity-relative geometry, but the attack-loop skip (`isSherpaTopLanding`) uses screen-space falling geometry. Check that a Sherpa in a rotated level still hurts on top, does not bounce, and is still defeated by a side spin dash.
  - **Acceptance:** confirmed in a rotated level in the preview, or the two checks are unified and a Node check covers the rotated case.


## Phase 45: Rocky Roads Lava, Saw Alignment and Saw Movement

Coding tasks from the Rocky Roads addendum sheets. Scope is the map editor, the HTML preview and the HTML export. LÖVE and Rust parity follows the Phase 44 convention and is tracked in PR45.4.

- [x] **Task RR45.1 — Rocky Roads Lava Entity** *(Medium)*
  - Add a "Rocky Roads Lava" entry to the Entities palette (`rr_lava`, type `obstacle`). Its props are `width` and `height` in cells (1-40, default 1), like the Pixel Frog sand, mud and ice blocks.
  - Art: the top row uses the lava animation frames (`Rocky-Roads-Lava-Anim-Amigaish-Frame-1..8`, 24x48 frames, 10 fps, looping). The rows below use `Rocky-Roads-BG-Swatch-Sunset-Orange` (16x16).
  - Scale: 1 art pixel = tileSize / 16 screen pixels, so a 16x16 tile fills one map grid cell. Each lava frame is drawn whole at its sheet size (24x48 art px, 1.5 x 3 cells). Frames tile side by side across the block's width, and the last frame is cropped at the block's right edge where it passes the Width setting. The band is cropped at the bottom edge too, and the rows below the band use the swatch.
  - Behaviour: contact hurts the player (`hazard`), using the whole block's rect, not the sprite. Draw from the same atlas mapping as the surface blocks.
  - **Acceptance:** a 4x2 lava block draws a 4-wide animated top row over a 2-row orange fill in the editor and the HTML preview. Touching it hurts the player.

- [x] **Task RR45.2 — Saw Alignment** *(Low)*
  - The Rocky Roads Saw and Saw B are centred in their cell and ignore the Alignment setting in the Properties panel. Make them respect it (top, centre, bottom) like the other sprites. Keep centred as the default so existing levels do not move.
  - Apply it in `rrCreateHazard` (`export/templates/rocky-roads-hazards.js.tpl`) and in `rendering-worker.js`.
  - **Acceptance:** setting Alignment to Top or Bottom moves the saw to that edge in the editor and in the HTML preview.

- [x] **Task RR45.3 — Saw Movement Settings** *(Medium)*
  - Add the Pixel Frog saw controls to the Rocky Roads Saw and Saw B in the Properties panel: "Axis" (Stationary, Left/Right, Up/Down), "Distance (Cells)" (`pathLength`), "Speed", and "Track Loop" (`trackLoop`). Track Loop wraps from the end of the path to the start. Without it, the saw bounces back and forth as it does now.
  - Reuse the `motion`, `pathLength` and `speed` props that `rrFollowPath` already reads. Add `trackLoop`.
  - **Acceptance:** Left/Right and Up/Down move the saw along its path, Stationary keeps it still, and Track Loop switches between bounce and wrap in the preview.

- [ ] **Task PR45.4 — Lava and Saw Parity in Lua and Rust Exports** *(Medium, open)*
  - The LÖVE and Rust exports do not yet render or run the Rocky Roads lava block or the saw movement and alignment from RR45.1 to RR45.3. Port them, using the same 16-px art scale and the same top-band rule.
  - Workspace check: no `.rs` or `.lua` files exist in this project, so the parity work has not started.
  - **Acceptance:** a Lua and a Rust export with a lava block and a Track Loop saw matches the HTML preview. Not checked yet.

## Phase 46: Rocky Roads Loop Saws

Coding tasks for Rocky Roads versions of Pixel Frog Saw (Loop). Scope is the map editor, the HTML preview and the HTML export. Lua and Rust parity is tracked in PR45.4.

- [x] **Task RR46.1 — Rocky Roads Loop Saw Entities** *(Medium)*
  - Add "Rocky Roads Saw (Loop)" (`rr_saw_loop`) and "Rocky Roads Saw B (Loop)" (`rr_saw_b_loop`) to the Entities palette. Their defaults match Pixel Frog Saw (Loop): Width 4 and Height 3 cells, Speed 3 tiles per second.
  - Behaviour: the blade rides a closed rectangle clockwise from its placed anchor, at constant speed, as `pf_saw_loop` does. The anchor follows the Alignment setting (centre by default). Contact hurts the player.
  - Art: the blade uses the Rocky Roads Saw and Saw B frames. The track uses the Pixel Frog chain link, since no Rocky Roads chain art exists.
  - **Acceptance:** a Node check confirms the rectangle, the cell dimensions, and that the blade returns to its anchor after one lap.

- [x] **Task RR46.2 — Loop Saw Properties** *(Low)*
  - The loop saws show Alignment, Width (Cells), Height (Cells), Speed and Track (Visible or Hidden), using the same controls as Pixel Frog Saw (Loop). Axis, Distance and Track Loop do not apply to them.
  - **Acceptance:** the Properties panel shows exactly those rows for both loop saws.

- [x] **Task RR46.3 — Loop Saw Rendering and Export** *(Medium)*
  - Runtime: `rrCreateHazard` and a loop follower in `rocky-roads-hazards.js.tpl`. Renderer: chain links along the track, drawn before the blade and hidden when Track is Hidden. Editor: the blade at rest on its anchor, as the Pixel Frog saw is drawn. Exporter: pack the chain link for the loop subtypes.
  - **Acceptance:** both loop saws move in the HTML preview and the JS Game Preview, and the track draws only when Track is Visible.

- [x] **Task RR46.4 — Harness** *(Low)*
  - Extend `tests/rocky-roads-hazards.mjs` with the loop path, the lap and the track visibility. Run `rocky-roads-hazards`, `pixel-frog-fire` and `sw-coverage`.

## Phase 47: Movement NPCs and NPC Spawner

Coding tasks for an NPC type with optional movement, first used for the Rocky Roads Clouds (which are currently decorations and cannot move). Movement NPCs have a direction and a speed, and a new NPC Spawner places them the way the Enemy Spawner places enemies. Scope is the map editor and the HTML preview / JS export. Lua and Rust parity is tracked in PR47.1.

Solution outline: a Movement NPC is a normal `npc` entity whose `props.movement` flag is on or off, so it reuses the existing NPC path (entity layer, Properties Dialogue row, sprite picker). Movement is a single runtime update in the engine, not a new collection. Clouds that leave the map wrap to the opposite edge, so no level needs a movement range. The spawner copies the enemy spawner's three settings and reads the Movement NPC palette list.

- [x] **Task MV47.1 — Movement NPC Entities** *(Low)*
  - Add three palette entries of type `npc` for the Rocky Roads Clouds (`rr_cloud_move_1..3`, labels "Rocky Roads Cloud 1 (Movement NPC)" and so on, art `Rocky-Roads-Clouds-Frame-1..3`). Defaults: `movement: true`, `direction: 'right'`, `speed: 1`.
  - The existing Rocky Roads cloud decorations stay as they are, so saved levels do not change.
  - **Acceptance:** each cloud entry is listed under NPCs, places as an NPC, and has the Movement NPC defaults.

- [x] **Task MV47.2 — Movement NPC Properties** *(Low)*
  - For any NPC with a `movement` prop, the Properties panel shows Movement (On/Off), Direction (Left, Right, Up, Down) and Speed (tiles per second, 0 to 10, step 0.1). Direction and Speed appear only when Movement is On. Dialogue stays as it is.
  - Use the existing `PropRow`, select and number-input patterns from the Pixel Frog saw and the NPC rows.
  - **Acceptance:** a friendly NPC without a `movement` prop shows no Movement rows. A cloud shows all three when Movement is On and only the Movement row when it is Off.

- [x] **Task MV47.3 — Movement NPC Runtime** *(Medium)*
  - Engine: `updateMovementNpcs(dt)` runs each frame beside `updateSpawners`. For each NPC with `props.movement === true` it moves `speed * tileSize` pixels per second along `direction`. When the NPC passes a map edge it reappears at the opposite edge, so no range is needed.
  - Movement NPCs without dialogue do not open an empty narrative box when the player presses Action. NPCs with dialogue behave as before.
  - **Acceptance:** a Movement NPC with Movement Off stays put. A Movement NPC moves at its speed in its direction, wraps at each edge, and does not open a dialogue box when it has no dialogue.

- [x] **Task MV47.4 — NPC Spawner** *(Medium)*
  - Add a logic entity `npc_spawner` labelled "NPC Spawner", next to the Enemy Spawner in the palette, with defaults `{ npcType: 'rr_cloud_move_1', interval: 5.0, maxSpawn: 5 }`.
  - Its Properties panel shows the same three rows as the Enemy Spawner: NPC Type (a select of the Movement NPC palette entries), Interval (s) and Max Count.
  - Runtime: `updateSpawners` spawns an NPC of `npcType` at the spawner cell every `interval` seconds, while fewer than `maxSpawn` of that spawner's NPCs are alive. Spawned NPCs take the Movement NPC defaults for direction and speed, and they wrap like placed ones.
  - The editor draws the spawner with the same marker style as the Enemy Spawner.
  - Exporter: pack the three cloud frames when the level has a Movement NPC or an NPC Spawner, since a spawner-only level has no placed cloud to pick the art from.
  - **Acceptance:** a spawner in a level spawns clouds at its interval, never above Max Count, and the spawned clouds move and wrap.

- [x] **Task MV47.5 — Harness** *(Low)*
  - Add `tests/movement-npcs.mjs`: the palette entries, the direction and speed maths, the edge wrap, Movement Off, the no-dialogue interaction rule, and the spawner interval and cap.
  - Run `movement-npcs`, `rocky-roads-hazards` and `sw-coverage`. Bump `CACHE_NAME` in `sw.js` when precached files change.
  - **Acceptance:** all listed tests pass.

- [x] **Task MV47.6 — Decimal Movement Speed** *(Low)*: Speed accepts decimals and 0, capped at 10 tiles/s.

- [x] **Task MV47.7 — Movement NPC Native Pixel Scale** *(Low)*: Movement NPC art draws at tileSize / 16 px per art pixel in the game, editor and spawner, so clouds span 4 cells by 1 at the 64x16 art size.

- [ ] **Task PR47.1 — Movement NPC and NPC Spawner Lua and Rust Parity** *(Medium, open)*
  - Export Movement NPCs and NPC Spawners in the Lua and Rust exports, matching the HTML preview.
  - **Acceptance:** a Lua and a Rust export with a Movement NPC and an NPC Spawner matches the HTML preview. Not checked yet.

## Phase 48: Kenney 16x16 Liquid Blocks (Lava, Water, Oil, Slime)

Coding tasks for six liquid blocks from the Kenney 16x16 tile set: Lava, Lava B, Water, Water B, Oil and Slime. Each is a block of width × height cells. The top row uses the top tile and the rows below use the bottom tile. Lava and Lava B hurt the player on contact. The other four are passive and never hurt. Scope is the map editor, the HTML preview and the JS export. Lua and Rust parity is tracked in PR48.1.

### Best coding solutions

- **Reuse the Rocky Roads hazard path (RR45.1).** Liquids are hazard-list entries (`k16_*`), so they get the same cell sizing (`_rrCols`, `_rrRows`) and the same static, indestructible behaviour as `rr_lava`. One set, `K16_LIQUID_HURTS`, decides damage. `rrCollide` returns early for the passive liquids.
- **Draw one static tile per cell.** Kenney tiles are static, so the draw is a plain grid with no clip or band maths like the animated Rocky Roads lava.
- **Keep the tile mapping in each draw site.** The editor and the HTML preview each hold a small top/bottom table, because the renderer module loads without the hazard helpers. This matches how the Pixel Frog surfaces are handled.
- **Pack both tiles in the exporter.** Any `k16_` subtype adds the top and bottom tiles to the used-tile set, so the atlas never falls back to magenta.

### Best coding tasks

- [x] **Task KL48.1 — Kenney 16x16 Liquid Entities** *(Low)*
  - Add six palette entries of type `obstacle` with source `Kenney 16x16`: Lava (`k16_lava`, `lava-top`), Lava B (`k16_lava_b`, `lava-top-b`), Water (`k16_water`, `water-top`), Water B (`k16_water_b`, `water-top-b`), Oil (`k16_oil`, `oil-top`) and Slime (`k16_slime`, `slime-top`). Defaults: `width: 1, height: 1`.
  - **Acceptance:** all six appear under Kenney 16x16 Sprites with the right top tile and the Width and Height defaults.

- [x] **Task KL48.2 — Liquid Width and Height** *(Low)*
  - The Properties panel shows Width (Tiles) and Height (Tiles) rows for all six liquids, using the same rows as `rr_lava`.
  - **Acceptance:** each liquid shows both rows, and a value outside 1 to 40 is clamped the way `rr_lava` clamps it.

- [x] **Task KL48.3 — Liquid Runtime and Drawing** *(Medium)*
  - `rrCreateHazard` sizes the liquid per cell. `rrCollide` hurts only Lava and Lava B, and the other four return early. The editor draws with `drawKenneyLiquidOnContext`, and the HTML preview with `drawKenneyLiquid`. Both draw the top tile on row 1 and the bottom tile on the rows below.
  - **Acceptance:** Lava and Lava B hurt the player on contact. Water, Water B, Oil and Slime never hurt, and the player passes through them. A 3 × 2 lava block draws 3 columns and 2 rows of tiles.

- [x] **Task KL48.4 — Liquid Export** *(Low)*
  - The exporter adds the top and bottom tiles (`K16_LIQUID_EXPORT_TILE_IDS`) whenever a level has a `k16_` entity.
  - **Acceptance:** a level with each liquid exports with no magenta tiles in the HTML preview or the JS export.

- [x] **Task KL48.5 — Harness** *(Low)*
  - Add `tests/kenney-liquids.mjs`: the six palette entries, the cell sizing, the damage rule (lava hurts, the others do not) and the drawing and packing wiring.
  - Run `kenney-liquids`, `rocky-roads-hazards` and `sw-coverage`. `CACHE_NAME` in `sw.js` is bumped because precached editor files changed.
  - **Acceptance:** all listed tests pass.

- [~] **Task PR48.1 — Kenney 16x16 Liquid Lua and Rust Parity** *(Medium, partial)*
  - Export the `k16_*` liquids in the Lua and Rust exports, matching the HTML preview: sizing, damage rule and tiles.
  - **Status (partial, Lua):** `export/lua-entities.js` sizes each `k16_*` block from `props.width`/`height` (1 to 40 cells, as `rrCellCount`), draws the top row with the cycling top frame at 4 fps and the rows below with the bottom tile, and damages only `k16_lava` and `k16_lava_b`. Sprite-sheet check: `lupa` ran the generated Lua on Lua 5.5 (sizing, lava hurt, water passive, invincibility kept, 2x3 draw order and frame cycle). `tests/lua-k16-liquids.mjs` checks the subtype, damage, and tile lists against `rocky-roads-hazards.js.tpl`. `sw.js` is at v166. Outstanding: the Rust export and a LÖVE run in a real native build. The same Lua table also covers `kpp_*` (PR49.1) and `k11_*` (PR50.1).
  - **Acceptance:** a Lua and a Rust export with each liquid matches the HTML preview. Not checked yet.

## Phase 49: Kenney Pixel Platformer Water and Green Sludge

Coding tasks for two liquid blocks from the Kenney Pixel Platformer 16 tile set: Water and Green Sludge. Each is a block of width × height cells. The top row cycles two animation frames and the rows below use the centre tile. Water is passable and harmless. Green Sludge is passable and hurts the player on contact, like Lava. Scope is the map editor, the HTML preview and the JS export. Lua and Rust parity is tracked in PR49.1.

### Best coding solutions

- **Extend the tile liquid family from Phase 48.** Both entities use the same hazard list, cell sizing and properties rows. Only the damage set and the tile table grow.
- **Animate only the top row.** The top row cycles its two frames at 4 fps on the hazard clock (`_rrClock`) that each hazard already keeps. The editor uses wall time, since it only redraws when something changes. Rows below use one static centre tile.
- **Use the `kenney-pixel-platformer-16:` tile IDs.** The exporter packs them like the other Pixel Platformer entities, so no magenta tiles appear.
- **Keep a separate palette list.** `KPP_LIQUIDS` uses source `Kenney Pixel Platformer`, so the Kenney 16x16 palette group stays as it was.

### Best coding tasks

- [x] **Task KPP49.1 — Water and Green Sludge Entities** *(Low)*
  - Add two palette entries of type `obstacle` with source `Kenney Pixel Platformer`: Water (`kpp_water`, top `Water-Frame-1`) and Green Sludge (`kpp_green_sludge`, top `Green-Sludge-Frame-1`). Defaults: `width: 1, height: 1`.
  - **Acceptance:** both appear under the Kenney Pixel Platformer source with Width and Height defaults.

- [x] **Task KPP49.2 — Liquid Width and Height** *(Low)*
  - The Properties panel shows Width (Tiles) and Height (Tiles) rows for both entities, like the Rocky Roads Lava row.
  - **Acceptance:** both entities show the two rows.

- [x] **Task KPP49.3 — Animated Top Row and Drawing** *(Medium)*
  - The top row cycles `Water-Frame-1` and `Water-Frame-2` (or `Green-Sludge-Frame-1` and `Green-Sludge-Frame-2`) at 4 fps. Rows below use `Water-Center` or `Green-Sludge-Center`. The editor and the HTML preview both draw this.
  - **Acceptance:** the top row alternates between its two frames in the editor and the HTML preview, and every row below shows the centre tile.

- [x] **Task KPP49.4 — Damage Rules** *(Low)*
  - Water passes without damage. Green Sludge is passable and hurts the player on contact, like Lava.
  - **Acceptance:** the player takes damage from Green Sludge and not from Water.

- [x] **Task KPP49.5 — Export** *(Low)*
  - The exporter packs the six frame and centre tiles when a level has either entity.
  - **Acceptance:** a level with Water or Green Sludge exports with no magenta tiles in the HTML preview or the JS export.

- [x] **Task KPP49.6 — Harness** *(Low)*
  - Extend `tests/kenney-liquids.mjs` with the two entities, their sizing, the damage rule, the animated top row and the packing. Run `kenney-liquids`, `rocky-roads-hazards` and `sw-coverage`. `CACHE_NAME` in `sw.js` is bumped because precached editor files changed.
  - **Acceptance:** all listed tests pass.

- [x] **Task KPP49.7 — Pixel Platformer Liquid Prefix Fix** *(Low)*
  - Pixel Platformer trees (`kpp_tree_*`) share the `kpp_` prefix with the water and sludge liquids. The renderer, editor worker, exporter and properties panel now match the two liquid subtypes exactly, so trees keep their normal draw path and get no liquid size or width/height rows.
  - **Acceptance:** `kpp_tree_green`, `kpp_tree_orange` and `kpp_tree_trunk` do not match the liquid branches; `tests/kenney-liquids.mjs` checks this.

- [~] **Task PR49.1 — Water and Green Sludge Lua and Rust Parity** *(Medium, partial)*
  - Export the `kpp_water` and `kpp_green_sludge` liquids in the Lua and Rust exports, matching the HTML preview: sizing, animated top row, damage rule and tiles.
  - **Status (partial, Lua):** the Lua liquid table in `export/lua-entities.js` covers both. Water is passive, green sludge hurts, the top row cycles its two frames at 4 fps, and rows below use the centre tile. Checked in Lua 5.5 and by `tests/lua-k16-liquids.mjs`. Outstanding: the Rust export and a native run.
  - **Acceptance:** a Lua and a Rust export with each liquid matches the HTML preview. Not checked yet.


## Phase 50: Kenney Platformer 1.1 Water and Lava

Coding tasks for four liquid blocks from the Kenney Platformer 1.1 Hazards / Levers tiles: Water A, Water B, Lava A and Lava B. Each is a block of width × height cells, like Rocky Roads Lava. The top row uses one tile and every row below repeats another: Water A is `water_top` over `water`, Water B is `water_top_low` over `water`, Lava A is `lava_top` over `lava`, and Lava B is `lava_top_low` over `lava`. Lava A and Lava B hurt the player on contact. Water A and Water B are passable and harmless. Scope is the map editor, the HTML preview and the JS export. Lua and Rust parity is tracked in PR50.1.

### Best coding solutions

- **Reuse the tile-liquid path from Phases 48 and 49.** The four entities use the same top-row-plus-body drawing, cell sizing, properties rows and hazard list as the Kenney 16x16 and Pixel Platformer liquids. Only the subtype prefix and the tile table grow.
- **Use a `k11_` subtype prefix.** It is short and distinct from `k16_` (Kenney 16x16) and `kpp_` (Kenney Pixel Platformer). The plain tile names resolve from `spritesheet-obstacles-default.yaml`, which the service worker already precaches.
- **Keep the existing damage sets.** Lava A and Lava B join the hurting set. Water A and Water B stay out of it, so they are passable and harmless.
- **Use distinct palette labels.** `Water` and `Lava` already exist for the Kenney 16x16 liquids, so the new labels say `Water A (Platformer 1.1)` and so on.

### Best coding tasks

- [x] **Task KP11.1 — Water and Lava Entities** *(Low)*
  - Add four palette entries of type `obstacle` with source `Kenney Platformer 1.1`: Water A (`k11_water`, top `water_top`), Water B (`k11_water_b`, top `water_top_low`), Lava A (`k11_lava`, top `lava_top`), and Lava B (`k11_lava_b`, top `lava_top_low`). Body rows use `water` for the water entries and `lava` for the lava entries. Defaults: `width: 1, height: 1`.
  - **Acceptance:** all four appear under the Kenney Platformer 1.1 source with Width and Height defaults.

- [x] **Task KP11.2 — Width and Height Settings** *(Low)*
  - The Properties panel shows Width (Tiles) and Height (Tiles) rows for all four entities, like the Rocky Roads Lava row.
  - **Acceptance:** each of the four entities shows both rows, and the values are used for the block size.

- [x] **Task KP11.3 — Top Row and Body Drawing** *(Low)*
  - The top row draws its top tile and every row below draws its body tile, in both the editor (rendering worker) and the HTML preview (renderer template).
  - **Acceptance:** a 2×3 water block shows the top tile across the top row and the body tile in the two rows below, in the editor and in the HTML preview.

- [x] **Task KP11.4 — Damage Rules** *(Low)*
  - Lava A and Lava B hurt the player on contact, like Rocky Roads Lava. Water A and Water B are passable and do not hurt.
  - **Acceptance:** the player takes damage from Lava A and Lava B and not from Water A or Water B.

- [x] **Task KP11.5 — Export Tile Packing** *(Low)*
  - The exporter packs the six top and body tiles (`water_top`, `water_top_low`, `water`, `lava_top`, `lava_top_low`, `lava`) when a level has any of the four entities.
  - **Acceptance:** a level with these entities exports with no missing tiles in the HTML preview or the JS export.

- [x] **Task KP11.6 — Harness** *(Low)*
  - Extend `tests/kenney-liquids.mjs` with the four entities: palette source and defaults, sizing, damage rules, the top and body tiles, and tile packing. Run `kenney-liquids`, `rocky-roads-hazards` and `sw-coverage`. Bump `CACHE_NAME` in `sw.js` because precached editor files change.
  - **Acceptance:** all listed tests pass.

- [~] **Task PR50.1 — Water and Lava Lua and Rust Parity** *(Medium, partial)*
  - Export the `k11_` liquids in the Lua and Rust exports, matching the HTML preview: sizing, top and body tiles, and the damage rule.
  - **Status (partial, Lua):** `k11_water`, `k11_water_b`, `k11_lava` and `k11_lava_b` are in the Lua liquid table. Both lava subtypes hurt and both water subtypes are passive. Checked in Lua 5.5 and by `tests/lua-k16-liquids.mjs`. Outstanding: the Rust export and a native run.
  - **Acceptance:** a Lua and a Rust export with each liquid matches the HTML preview. Not checked yet.


## Phase 51: Overworld Progression, Interface Assets, Fonts and Animation Director

**Implementation checkpoint: 13 implemented, 7 partial, 0 untouched.** Existing projects, recordings, narrative nodes and stable tile IDs are preserved. HTML is the executable reference; native Director parity is explicitly blocked/diagnosed, not silently claimed. Each item records its implementation/evidence boundary below. See [verification evidence](docs/phase51-verification.md), [review section 15](Review.md#15-phase-51-rendered-verification-and-follow-up-review), and Phase 52 for every remaining gap. The solution order below preserves the original planning rationale.

### Best coding solutions and implementation order

1. **Fix movement eligibility, not just lock visuals.** Trace clear → persist → refresh progression → select connected neighbor → move player. Use one traversal contract for keyboard, touch and pointer navigation. The current HTML selector combines alignment and world distance (`alignment * 100 - distance`, with a `score > -20` cutoff), so a distant connected node can be excluded even when unlocked. Verify with a failing behavioral fixture before changing it.
2. **Treat interfaces and fonts as reusable assets.** Add sibling palette sections beside Tiles, Entities and FX; reference assets by stable IDs. Store nine-slice definitions rather than baking every possible box size into images. Reuse asset storage, history, diagnostics and export collection rather than creating separate persistence paths.
3. **Use a versioned, declarative Director script.** A level supplies actor entities; typed timed directions supply behavior. Keep actor state separate from positional movement. Drive everything from the runtime simulation clock, not wall-clock timers or generated executable JavaScript.
4. **Deliver in dependency order:** OW51.1–2 → UI51.1–4 and FT51.1–4 → AD51.1–8 → QA51.1–2. HTML preview/export is the initial executable reference; other exports must either implement the contract or explicitly report unsupported features.

### 51A. Restore connected-node movement after clearing a level

- [x] **Task OW51.1 — Reproduce and Repair Cleared-Level Traversal** *(Critical)*
  - **Checkpoint:** Implemented: production traversal uses forward eligibility plus deterministic angle/distance/ID ranking and refreshes the selected node before entry. Actual-engine regressions cover 64/128/512-unit routes; device interaction evidence remains in QA51.1.
  - Owner: runtime maintainer. Inspect `resolveOverworldProgress`, `markLevelCleared`, return-to-overworld transitions and `updateOverworld` in `export/templates/engine.js.tpl`, plus editor connection metadata. Capture the active level ID, source node ID, cleared sets, directed edge, requirements and destination unlock state in a minimal failing fixture. Do not assume a displayed cleared badge proves all these agree.
  - Specifically test the current candidate expression `alignment * 100 - distance` and cutoff `score > -20`: it can reject a perfectly aligned connected neighbor more than 120 coordinate units away. Use an explicit forward-direction eligibility test and deterministic angular/distance tie-breaking; distance ranks eligible neighbors, never imposes an undocumented maximum route length.
  - Refresh derived progression before traversal after a clear/restore/transition. Move the visible player entity/cursor and authoritative current-node selection together. Resolve action/entry from the newly selected node, not a stale pre-movement reference. Reset held-input latches appropriately when returning from a level without allowing repeated unintended moves.
  - Preserve directed versus undirected connections, explicit edge requirements, uncleared-level gating and authored locks. Do not solve this by unlocking every node or permitting travel without a connection.
  - **Acceptance:** from A, B is inaccessible until A is cleared when the connection requires that progression; after clearing A, the player reaches connected B at 64, 128 and 512 coordinate-unit separations. Disconnected C and an unmet-requirement branch remain blocked. Reverse travel works only under the existing connection contract. Keyboard and supported touch/pointer paths agree.

- [~] **Task OW51.2 — Progression Regression and Persistence Coverage** *(High; depends on OW51.1)*
  - **Checkpoint:** Partial: actual progress/transition/persistence suites pass, including the long-route regression. `tests/overworld-persistence.mjs` (new) drives the real `loadClearedLevelIds`, `markLevelCleared` and `refreshOverworldProgress` through blocked localStorage (reads and writes throw: no crash, in-session clear still opens the successor), corrupt stored values (non-JSON, non-array, unknown or non-string IDs discarded), a repeat clear (no second write), and two nodes sharing one level. These are regression guards: they pass on the current code. A browser-driven complete clear → return → move → enter flow in both packaged and preview games remains PR52.3.
  - Owner: runtime QA maintainer. Extend `tests/overworld-progress.mjs` and `tests/overworld-transitions.mjs` using the actual runtime methods, not copied formulas or source-token checks. Cover first clear, repeat clear, branching, multiple nodes referencing one level, missing targets, canceled/failed transitions, held input, reload and blocked localStorage.
  - **Acceptance:** a test fails on the original reported traversal defect and passes on the repair; cleared state survives supported save/reload paths and inaccessible routes remain inaccessible. Exercise a complete clear → return → move → enter flow in HTML preview and packaged HTML export. Keep executable Lua parity tracked with PR34.9; unsupported targets must not silently claim support.

### 51B. Expandable dialogue boxes and interface wrappers

- [x] **Task UI51.1 — Nine-Slice Interface Asset Registry and Palette** *(High)*
  - **Checkpoint:** Implemented: Interfaces palette, stable nine-slot custom assets, editable size previews, commit-backed storage/history and missing-reference diagnostics. Production state/JSON-patch tests cover durable assets and reference remapping.
  - Owner: asset/UI maintainer. Add an **Interfaces** asset section beside Tiles, Entities and FX. Each definition has stable ID, name, source/category, nine tile references (`topLeft, topCenter, topRight, middleLeft, middleCenter, middleRight, bottomLeft, bottomCenter, bottomRight`), native tile size and content insets. Allow users to assign/reassign all nine slots from existing Tiles assets and preview different widths/heights.
  - Reference existing tile IDs; do not duplicate or rename underlying frames to fix display labels. Persist custom definitions and changes through commit-backed commands, autosave, project serialization and undo/redo. Missing/deleted tiles produce actionable diagnostics and safe previews rather than corrupting documents.
  - **Acceptance:** a custom wrapper can be created, resized, edited, undone/redone, saved/reloaded and selected for dialogue. Selecting a UI asset never paints it onto a terrain layer accidentally.

- [x] **Task UI51.2 — Register the Three Requested Orange Styles** *(High; depends on UI51.1)*
  - **Checkpoint:** Implemented: all 27 requested Orange assignments resolve against the real YAML; legacy bottom-left names and the Bttom alias are preserved. Expanded contact-sheet inspection is recorded in docs/phase51-interface-contact.png.
  - Owner: asset maintainer. Use the existing `kenney-pixel-platformer-amigaish-1` sheet in **Kenney Pixel Platformer Edits**. Resolve actual full tile IDs via the registry. The rows below are ordered left → center → right; each row maps to the corresponding nine-slice slots.

  | Style | Top row | Middle row | Bottom row |
  |---|---|---|---|
  | Orange 1 | Orange-28-Top-Left · Orange-29-Top-Middle · Orange-30-Top-Right | Orange-37-Middle-Left · Orange-38-Center · Orange-39-Middle-Right | Orange-46-Bottom-Right · Orange-47-Bottom-Middle · Orange-48-Bottom-Right |
  | Orange 2 | Orange-31-Top-Left · Orange-32-Top-Middle · Orange-33-Top-Right | Orange-40-Middle-Left · Orange-38-Center · Orange-42-Middle-Right | Orange-49-Bottom-Right · Orange-50-Bottom-Middle · Orange-51-Bottom-Right |
  | Orange 3 | Orange-34-Top-Left · Orange-35-Top-Middle · Orange-36-Top-Right | Orange-43-Middle-Left · Orange-38-Center · Orange-45-Middle-Right | Orange-52-Bottom-Left · Orange-53-Bottom-Middle · Orange-54-Bottom-Right |

  - **Naming compatibility:** Orange-46 and Orange-49 are bottom-left slots despite their legacy Bottom-Right names. Show corrected semantic labels without changing IDs. The user's `Orange-48-Bttom-Right` refers to the existing `Orange-48-Bottom-Right`; accept the typo as a lookup alias where needed, without adding a duplicate frame. Styles 2 and 3 intentionally use **Orange-38-Center**, not Orange-41 or Orange-44.
  - **Acceptance:** all 27 slot assignments resolve and previews show the requested corner/edge orientations. Existing projects referencing the legacy names load unchanged.

- [~] **Task UI51.3 — Shared Expandable Wrapper and Dialogue Rendering** *(High; depends on UI51.1–2)*
  - **Checkpoint:** Partial: shared native-corner clipped-repeat renderer now passes 12 exact browser RGBA comparisons at 1×/4× (three Orange styles × minimum/wide/tall/nonmultiple dimensions). Impossible viewport minima are diagnosed and overlapping speech is warned without changing font size. Full editor/packed-atlas equivalence and optional legacy narrative styling remain PR52.3/PR52.4/PR52.5.
  - Owner: rendering maintainer. Create a reusable nine-slice layout/draw helper for dialogue boxes and interface containers. Keep corners at native pixel scale, repeat edge/center tiles and clip partial final repeats without gaps; disable image smoothing. Enforce a minimum size that cannot overlap corners. Store explicit dimensions and units; keep preview/export scale handling consistent with `export/export-resolution.js`.
  - Separate frame drawing from text/content layout so an empty interface wrapper and a Speak box use the same asset. Honor content insets, line wrapping, explicit newlines, text bounds and screen-safe position clamping. Expose width/height in the authoring UI; expanding the box must not stretch corner art or increase font size.
  - **Acceptance:** all three styles render at minimum, wide, tall and non-tile-multiple dimensions with intact corners and no seams. Editor preview and HTML game agree at 1× and 4×; text stays inside padding. Existing narrative dialogue keeps its appearance unless explicitly assigned a new style.

- [x] **Task UI51.4 — Visually Audit Additional Interface Candidates** *(Medium; depends on UI51.2–3)*
  - **Checkpoint:** Implemented: nine additional complete presets (Yellow, Greyish and FlatBluish, three each) use explicit real-sheet mappings. The expanded 12-preset contact sheet was inspected; no additional sheets or ambiguous candidates are claimed verified.
  - Owner: asset maintainer. Inspect the actual sheet images in the same Tiles category and render contact-sheet samples before defining additional styles. Register only visually verified complete nine-slice sets, using explicit mappings rather than assuming consecutive frame numbers imply a valid box. Do not invent missing corners or change the three requested mappings.
  - **Acceptance:** every additional preset has recorded source sheet/slot references and an inspected expanded preview; incomplete/ambiguous candidates remain documented and unregistered. No additional presets are claimed verified by this planning task.

### 51C. Fonts as first-class palette assets

- [x] **Task FT51.1 — Font Registry, Palette and User Imports** *(High)*
  - **Checkpoint:** Implemented and desktop-render verified: the Fonts palette uses the shared production File importer; real TTF, genuine CFF OTF and PNG icon-font bytes pass native decode, dedicated IndexedDB close/reopen round-trip and fresh decode. Size/signature/grid refusal and commit-backed assets/history are tested; canceled imports prune orphan caches. Full palette-file-picker/project-save walkthrough and device matrix remain PR52.3/PR52.4; bulk project-font codec validation remains PR52.13.
  - Owner: asset/UI maintainer. Add a **Fonts** section with names, format and live specimen previews. Support user TTF, OTF and PNG bitmap-font spritesheets. Store stable font IDs and durable font bytes/image assets through the existing asset/persistence pipeline; object URLs and loaded FontFace instances are runtime caches, never saved identifiers.
  - For TTF/OTF, validate format/size and use FontFace loading with visible pending/error states. For PNG fonts, collect glyph order/character map, cell dimensions, columns, spacing, baseline/line height and optional per-glyph advances; an arbitrary PNG cannot be inferred as a usable font without metadata. Validate bounds and duplicate/missing glyphs before publishing the asset.
  - **Acceptance:** one font of each format imports, previews, saves/reloads and renders via the shared text adapter. Malformed/oversized imports leave project/history unchanged; deletion surfaces dependent dialogue references instead of silently dropping text.

- [x] **Task FT51.2 — Package the Seven Requested Google Pixel Fonts** *(High; depends on FT51.1)*
  - **Checkpoint:** Implemented: seven local Google Fonts binaries, upstream source records, SHA-256 manifest and OFL texts are present. The Start Screen font selector shares the registry; referenced bundled fonts/licenses are embedded by production packaging.
  - Owner: asset maintainer. Preload **Pixelify Sans, Press Start 2P, VT323, Silkscreen, Tiny5, Micro5 and Bytesized** as actual local TTF assets with their license/attribution files and recorded upstream source/version. Download verified upstream font files; Google Fonts CSS URLs are not TTF binaries. Use a documented default weight for each family and retain required variable-font metadata where applicable.
  - Migrate/bridge `pixel-fonts.yaml` and the existing Start Screen font-family settings to the same registry, preserving the three existing family names and appearance. Do not leave two divergent font lists or make new dialogue depend on Google Fonts network access.
  - **Acceptance:** all seven appear once in Fonts, load from project-local paths, work offline after packaging and remain usable in a self-contained exported game. Licenses accompany redistributed assets.

- [x] **Task FT51.3 — Shared Font Measurement and Text Drawing** *(High; depends on FT51.1–2 and UI51.3)*
  - **Checkpoint:** Implemented and desktop-render verified: real vector and PNG icon fonts render with the shared measurement/wrapping/drawing adapter after cache clearing and IndexedDB restoration; malformed vector/bitmap native decoding is rejected. Unit coverage includes advances, fallback geometry and bitmap baseline. This does not claim vector raster identity, a full alphabet PNG fixture or cross-browser/mobile typography; broader acceptance remains PR52.4.
  - Owner: text/rendering maintainer. Provide one measurement/wrapping interface for FontFace fonts and bitmap glyph fonts. Respect font size, advances, baseline, line height, newlines and spaces; draw bitmap glyphs crisply and define a visible missing-glyph fallback. Await required fonts before final layout to prevent late font loads shifting dialogue.
  - **Acceptance:** bitmap and TTF/OTF text wraps at the same measured boundaries used to draw it. Font/size changes preserve selected box dimensions and update the preview. Missing glyphs or failed loads produce diagnostics and a readable fallback, never an uncaught rendering error.

- [~] **Task FT51.4 — Font and Interface Dependency Packaging** *(High; depends on UI51.3 and FT51.3)*
  - **Checkpoint:** Partial: referenced font/wrapper packaging, one-command multi-level/UI-asset imports, typed collision remapping, cross-level links, failed-import rollback and one-step history pass. Export bitmap ownership now covers early preparation failures and settled late allocations. Remaining: actual offline downloaded artifacts (PR52.3) and native codec validation for fonts arriving through bulk project/level JSON (PR52.13).
  - Owner: exporter/persistence maintainer. Extend asset collection, project import/export/merge, ID remapping and reference validation to wrapper tiles and fonts. Include every referenced nine-slice tile and font binary in HTML preview, single-file and modular exports, including assets referenced only by a Director script. Reuse bounded allocation and resource cleanup paths.
  - **Acceptance:** after project round-trip and a merge with colliding IDs, Speak/interface references still resolve. Packaged exports render offline with no remote font requests or missing atlas tiles. Failed/canceled packaging releases temporary resources without changing the project.

### 51D. Supplemental Animation Director

- [x] **Task AD51.1 — Versioned Scene and Direction Data Contract** *(High)*
  - **Checkpoint:** Implemented: versioned declarative scenes, stable entity/direction references, explicit opt-in, separate channels, Pause barriers and strict validation. Real JSON-patch undo/redo, normalization, serialization and remapping pass; old recording/narrative data are retained.
  - Owner: state/runtime maintainer. Add a distinct Director scene/script associated with a level whose existing entities are actors, referenced by stable entity IDs, not labels or array positions. Keep recording-based cut scenes and narrative data intact; opt into Director playback explicitly instead of converting old scenes.
  - Define typed direction records with stable ID, actor ID where applicable, start time in seconds (finite nonnegative decimals), action type and action-specific payload. Timed intervals include duration or a documented derived duration. Use stable list order to break equal-time ties. Multiple directions may target one actor.
  - Define conflict policy: actor animation-state and movement channels can overlap; overlapping writes to the same actor/channel require an explicit diagnostic and deterministic resolution. Pause affects the scripted sequence, not the global game/render loop. Record exact timing semantics in the schema and editor labels rather than leaving them implicit.
  - **Acceptance:** normalization, serialization, undo/redo, autosave, duplication, level/entity deletion and reference repair cover Director data. Legacy projects have no active Director by default and round-trip unchanged.

- [~] **Task AD51.2 — Vertical Direction List and Actor/Action Selection** *(High; depends on AD51.1)*
  - **Checkpoint:** Partial: vertical expandable authoring, add/delete/reorder, supported-state selectors, separate Movement, import mapping and preview Play/Stop exist. Only the expanded row mounts its controls/canvas, and preview pixels are capped. Keyboard/touch, narrow layouts and 2,000-row interaction acceptance remain PR52.3/PR52.11.
  - Owner: editor UI maintainer. Add an **Animation Director** authoring view for the selected level. Show directions in a vertical list with time beside each direction, actor, action and an expandable action-specific editor. Provide add/delete/reorder using accessible buttons and commit-backed edits; expose scene play/stop for preview without replacing the existing recording controls.
  - Populate actors from the level's entities and state actions from each actor's registered animation/behavior states. Include **Walk, Run, Jump, Dash, Stomp and Crouch** when supported, plus every other available actor state; visibly explain unsupported states rather than silently substituting one. Put **Movement** on its own action path, independent of animation state.
  - **Acceptance:** one actor can have Walk, Movement, Speak and later Jump entries; different actors can act at the same time. Time/action edits and reordering undo/redo correctly. Keyboard/touch users can operate the list without drag-only controls, and long scripts scroll within the view.

- [x] **Task AD51.3 — Independent State and Decimal Movement Actions** *(High; depends on AD51.1–2)*
  - **Checkpoint:** Implemented: kinematic movement is independent of animation pose, uses tiles/second and exact decimal endpoints, and restores shared actor control/velocity safely. Actual runtime-adapter tests cover all eight vectors at 30/60/120 Hz and unequal overlapping state/movement intervals.
  - Owner: runtime maintainer. Implement actor state actions through registered state adapters, keeping animation/state duration separate from movement. Movement configures direction, nonnegative decimal distance in **tiles**, and positive decimal speed in **tiles/second**; display derived duration. Resolve direction consistently (including diagonals) and never round distance/speed to integers. Zero distance is a no-op; reject nonfinite/negative values and zero speed for nonzero movement.
  - For directed cut-scene movement, use a documented kinematic actor-control channel for the interval, suppressing ordinary AI/player position writes for that actor. Restore normal control afterward; do not let patrol AI and scripted motion fight each frame. State adapters must specify whether an action changes physics or only animation; do not invent missing states.
  - **Acceptance:** a 1.25-tile move at 0.5 tiles/second lasts 2.5 simulation seconds and stops at the exact intended endpoint without overshoot. Right/left/up/down/diagonal cases agree at varied frame rates; Walk state can play during movement and Crouch can occur without displacement.

- [x] **Task AD51.4 — Speak Direction with Interface and Font Assets** *(High; depends on AD51.2, UI51.3 and FT51.3)*
  - **Checkpoint:** Implemented: Speak stores actor, placement/offsets, style, dimensions, text, font and size; shared renderer follows actor coordinates and clamps to the viewport. Production draw-coordinate, serialization and script tests pass. Rendered/device comparison remains explicitly in QA51.1 and PR52.4.
  - Owner: dialogue/UI maintainer. Add Speak fields for actor, dialogue position (screen placement and actor-relative placement with offsets), interface style, explicit box width/height, text, font and font size. Use asset-ID selectors from Interfaces and Fonts, not duplicated hard-coded presets. Show a live preview using the shared box/text renderer.
  - Use authored start time and duration so speech has a predictable end; coordinate simultaneous speech deterministically without silently replacing another actor's dialogue. Render text as text/glyphs, never injected markup or executable content.
  - **Acceptance:** two actors speak in separate scheduled entries with different styles, positions, sizes, fonts and font sizes; all settings survive project/script round-trip and match HTML playback. Actor-relative dialogue follows the actor while moving and remains inside safe screen bounds.

- [~] **Task AD51.5 — Pause, Freeze Input and Unfreeze Input** *(High; depends on AD51.1–3)*
  - **Checkpoint:** Partial: deterministic Pause barriers and scene-owned keyboard/touch input gates, held-input clearing and cleanup are implemented/tested. `tests/director-input-freeze.mjs` (new) compiles the real engine template and checks that a scene freeze blocks every gameplay read (single and array forms), that overworld browsing is not frozen, that unfreezing restores input, and that a recording snapshot taken during a freeze records no held input (fixed: `RecordingManager.snapshot` previously captured raw keys). **Outstanding:** the runtime has no gamepad path at all (`grep` finds no gamepad input), so gamepad gating is not implemented, not merely untested; it needs an implementation plus device acceptance in PR52.3. Device acceptance is not claimed from keyboard tests.
  - Owner: runtime maintainer. Provide Pause with decimal seconds and explicit Freeze Player Input / Unfreeze Player Input directions. Specify Pause as a sequence barrier delaying subsequent list entries while already-active intervals and rendering continue; show effective scheduled times beside entries. Reject ambiguous ordering if it cannot be compiled deterministically.
  - Gate keyboard, touch and gamepad gameplay controls through one input-freeze contract while allowing Director movement and editor Stop/exit. Track scene-owned freezes separately from other game locks, clear held inputs on transitions, and restore only the lock the scene owns.
  - **Acceptance:** freeze → move/speak → pause → unfreeze works without accepting player movement during the frozen interval. Completion, Stop, errors and level changes release scene-owned locks; an unrelated pause/dialogue lock is not removed accidentally.

- [x] **Task AD51.6 — Visual Effects, Sound and Music Directions** *(High; depends on AD51.1–2)*
  - **Checkpoint:** Implemented: scene FX, one-shot sound/music, timed expiry and owned cleanup are covered by runtime tests; all five ordinary FX emitter paths preserve Director-owned effects under repeated 256-instance pressure. Zero volume, cue cancellation after scheduling/natural completion and idempotent prior-music restoration pass. Audible autoplay/device acceptance remains PR52.3, not inferred from mocks.
  - Owner: FX/audio maintainer. Add Spawn Visual Effect using FX palette IDs, actor-relative or level position and decimal effect duration. Use the existing effect registry/limits, remove scene-owned effects at expiry and release them on Stop.
  - Add Play Sound and Play Music using existing audio asset IDs and engine audio managers. Schedule from the scene clock, respect volume/mute and browser audio-gesture restrictions, and avoid duplicate playback after paused/resumed frames. Define scene-end ownership so pre-existing level music is not permanently lost or overlapping accidentally.
  - **Acceptance:** effect duration is independent of actor state/movement and expires on time. A sound fires once at its scheduled time, music starts at its cue, and Stop cleans up scene-owned audio/FX without stopping unrelated game sounds. Missing assets produce a located diagnostic rather than crashing playback.

- [x] **Task AD51.7 — Deterministic Playback Lifecycle and Level Integration** *(High; depends on AD51.3–6)*
  - **Checkpoint:** Implemented: simulation-clock scheduling, equal-time ordering, large-delta dispatch, exact interval ends, completion/Stop/transition cleanup and recording-driver guards are integrated. Runtime tests cover repeated construction/Stop, concurrent channels, restored velocities and retained cancelability of completed-scene sound tails. Existing recording/narrative suites pass.
  - Owner: runtime maintainer. Compile validated directions to a schedule and advance it from the simulation clock. Handle multiple due entries in a large frame exactly once; preserve simultaneous actor actions and Pause barrier semantics. Avoid one setTimeout per direction. Reset all scene-owned state on replay, Stop, level change, failure and preview close.
  - Make the Director level an explicit supplemental cut-scene type, with defined start/completion behavior routed through existing level-transition APIs. Preserve recording capture/playback and existing cut-scene entry/exit behavior; never start both cut-scene drivers for the same level unintentionally.
  - **Acceptance:** repeated playback gives the same actor positions, state sequence, speech intervals and cue counts at fixed simulated timestamps for 30/60/120 Hz and a long-frame case. Stopping/replaying does not accumulate actors, overlays, effects, audio handles or input locks. Ordinary levels and recording-based cut scenes retain their existing behavior.

- [x] **Task AD51.8 — Safe Direction Script Export and Import** *(High; depends on AD51.1–6)*
  - **Checkpoint:** Implemented: bounded versioned JSON scripts, dependency manifest, explicit typed reference mapping (including completion levels), pre-commit validation and one-command replacement. Sound/music IDs cannot collide in mapping; failure/cancel preserves the prior scene. Production remapping and history refusal tests pass.
  - Owner: persistence/UI maintainer. Provide JSON import/export of the versioned Director script, distinct from project export and recordings. Include a dependency manifest of actor, interface, font, FX and audio references. Standalone script files reference project assets; full project export remains the path for carrying binary assets.
  - Validate file size, schema/version, times, durations, action enums and references before any mutation. Preview unresolved references and let users map actors/assets; cancel/failure must preserve the original scene. Publish a successful import as one undoable operation. No eval, executable functions or silent name-based actor matching.
  - **Acceptance:** export/import preserves action order, decimal values, all Speak fields, dependencies and effective timing. Import into another level supports explicit actor remapping. Invalid/unknown versions and unresolved mandatory assets cannot partially overwrite a scene; undo restores the full pre-import script.

### 51E. Integration evidence and export capability gates

- [~] **Task QA51.1 — Behavioral Fixtures and End-to-End Authoring Acceptance** *(High; depends on OW51.2, FT51.4 and AD51.7–8)*
  - **Checkpoint:** Partial: the last full sweep passed 81/81 Node suites. The rendered proof passed three real formats, dedicated IndexedDB restoration/fresh native decode, 12 wrapper pixel comparisons and seven bundled native loads, with visual inspection. Full authoring/progression/audio/offline exported-game flow, mobile/AT and large-script measurements remain PR52.3/PR52.4/PR52.11.
  - Owner: QA maintainer. Add focused suites for interface slot resolution/layout, font import/metrics, Director normalization/scheduling/actions/lifecycle and script import rollback. Test production helpers/templates rather than restating implementation logic. Include missing actors/assets, malformed imports, minimum box size, large frame deltas, decimal motion, concurrent channels and same-channel conflicts.
  - Add a representative level with at least two actors: freeze input, Walk plus Movement, Speak using an Orange style and bundled font, Pause, Jump/Dash where supported, timed FX, sound, music and unfreeze. Exercise project save/reload, undo/redo, script round-trip and packaged offline HTML playback. Include keyboard/touch authoring and readable narrow-screen controls.
  - **Acceptance:** tests identify the direction/actor/time and expected-versus-actual result on failure. Record actual Node, browser interaction, pixel inspection and user-confirmation evidence separately; source checks do not count as executed gameplay or rendered-font proof. No task closes merely because its control exists.

- [~] **Task QA51.2 — Cross-Target Diagnostics, Resource Budgets and Delivery** *(High; depends on FT51.4 and AD51.7)*
  - **Checkpoint:** Partial: precise native-target blockers, strict byte/signature/grid validation, 16,777,216 aggregate bitmap-font pixels before decoding, settled resource cleanup, FX ownership and SW v137 inventory/network-only app-code policy pass focused regressions. Real native execution, downloaded offline artifacts and device peak-memory acceptance remain PR52.2/PR52.3/PR52.11; bulk native font validation remains PR52.13.
  - Owner: export/runtime maintainer. Extend export validation profiles for interface, font-format and Director-action capabilities across HTML, Lua/LÖVE and Rust/WASM. Port supported contracts with executable fixtures, or issue explicit feature/level/direction diagnostics before export; never silently remove scripts, dialogue styling, fonts or cues. Link outstanding runtime parity work to PR34.9 and Phase 36 rather than claiming a fresh universal parity implementation.
  - Apply existing project/image/audio/history budgets to imported fonts, wrappers, scripts and spawned effects. Bound live scene resources and revoke transient font/image/audio URLs. Follow the existing network-first HTML/JS/CSS service-worker policy and update local-asset coverage when implementation adds files, without introducing stale-code caches.
  - **Acceptance:** preview, single-file HTML and modular HTML include all required resources; unsupported export profiles name precise gaps. Lua/Rust/WASM support is only marked complete after actual runtime checks. Existing overworld, recordings, narrative, movement NPC, liquid, history and export suites remain passing; no new application build step is introduced.


## Phase 52: Phase 51 Review Remediation and Acceptance

**Current status: 8 implemented, 1 partial, 5 outstanding (14 total).** Review section 14 records the original R51-01–R51-11 findings; section 15 records current resolutions and adds R52-01–R52-03, extracted as PR52.12–PR52.14. Earlier findings remain historical, not current defects where the task is now checked. Older open phases are not implicitly closed.

- [x] **Task PR52.1 — Atomic Subset-Level Imports with UI Dependencies** *(High; R51-01; FT51.4)*
  - **Checkpoint:** Implemented: prepareLevelImport stages selected levels and required fonts/wrappers; LEVELS_IMPORT publishes one validated undoable batch. Tests cover separate asset namespaces, repeated actor IDs across levels, cross-selected-level links, missing dependencies and invalid second-level rollback. Missing wrapper sprites are explicitly refused with import-first/full-project guidance rather than silently rebound. Bulk native font decoding is separately PR52.13.
  - Stage selected levels and their referenced custom interfaces/fonts together, using one ID map across the batch. Carry referenced wrapper-tile dependencies or require explicit mapping; preserve cross-selected-level completion links. Detect collisions/missing assets instead of accidentally binding to an unrelated same-ID font.
  - Publish levels and assets as one undoable transaction. Cancel, malformed metadata, budget refusal or missing dependencies must leave all project roots/history unchanged.
  - **Acceptance:** import two connected Director levels with a custom PNG font/wrapper into a project containing colliding IDs; references resolve after save/reload and one undo restores the exact prior project. Include failed second-level import rollback.

- [ ] **Task PR52.2 — Executable Native Interface/Font/Director Contracts** *(High; R51-02; QA51.2)*
  - Extend the existing PR34.9/Phase 36 parity work with versioned interface/text/Director capability cases for Lua/LÖVE and Rust/WASM. Include movement, independent state, Speak, Pause/freeze, FX/audio and level completion; retain action/level/direction-located blockers for every unsupported case.
  - Carry PR50.1 liquid/native work separately; passing a Director port must not imply all older native parity gaps closed.
  - **Acceptance:** execute representative exported games in the actual target runtimes and compare fixed simulation timestamps/resources with HTML. Syntax/source-token tests alone cannot close parity.

- [ ] **Task PR52.3 — Full Authoring, Progression and Offline Artifact Acceptance** *(High; R51-03; OW51.2/QA51.1)*
  - Exercise real UI authoring/import/remapping, save/reload, undo/redo and clear → return → move → enter in preview and actual downloaded exports. Build a combined two-actor scene with distinct simultaneous speech, supported poses, decimal movement, freeze/Pause/unfreeze, timed FX, sound and music.
  - Unpack the actual modular ZIP and open actual self-contained output with network access blocked; inspect atlas/font/license/audio contents and verify scene completion/Stop/level changes. Check gesture-blocked audio and sound tails; exercise applicable keyboard, touch and gamepad paths without inventing unsupported device support.
  - **Acceptance:** record reproducible inputs, expected timestamps/positions/cue counts, network logs and observed outcomes separately from source/unit evidence. No remote font/asset request or silent export omission.

- [~] **Task PR52.4 — Real Font Formats and Rendered Pixel Acceptance** *(High; R51-04; UI51.3/FT51.1/FT51.3)*
  - **Checkpoint:** Desktop baseline executed: real TTF/CFF OTF/PNG icon-font Files use the production importer, survive a dedicated IndexedDB round-trip and fresh native decode; seven bundled fonts load; 12 real browser wrapper comparisons pass and the rendered page was inspected. Remaining: palette controls, production project persistence, broader PNG glyph/advance samples, packed runtime equivalence and mobile/browser matrix.
  - Use licensed real TTF, CFF OTF and PNG glyph fixtures through the real import controls. Verify headers, metadata, glyph advances, baseline, fallback glyphs, failed decoding and malformed/oversized refusal without a history mutation.
  - Compare editor/runtime boxes and text at minimum, wide, tall and nonmultiple dimensions, 1×/4× export scales, and representative browser/mobile font engines. Confirm PNG per-glyph metrics and durable round-trips; record font provenance.
  - **Acceptance:** rendered evidence demonstrates matching wrap boundaries, intact native corners, no seams/late reflow and readable fallback. Mock FontFace/canvas tests remain labeled mocks.

- [~] **Task PR52.5 — Opt-In Shared Styling for Legacy Narrative Boxes** *(Medium; R51-05; UI51.3)*
  - **Checkpoint (partial):** Data contract implemented in `utils/narrative-style.js`: a narrative node with no `style` key keeps the exact legacy path and gains no key; an explicit `style` (`styleId`, optional `fontId`, whole-number `width`/`height` 16–4096) is normalized and malformed values are refused. `narrativeStyleRefs` collects references only from styled nodes. Styled interface tiles join the atlas collection (`collectReferencedTileIds`), and styled interfaces and fonts join `referencedSceneStyles` and `packageSceneFonts`, so they package even without a Director scene. `tests/phase52-narrative-style.mjs` covers legacy identity, refusals, reference scope and packaging; history/import suites and sw-coverage (platformer-studio-v139) pass. **Outstanding:** the node-properties control to opt in; rendering of styled boxes in the editor preview and in the HTML/Lua narrative runtimes (the legacy DOM box has no atlas, so it needs packaged interface tiles); the unsupported-target gate for targets that cannot draw a styled box; and the browser pixel comparison against an equivalent Director Speak box, including the undo/round-trip check.
  - Add optional stable interface/font references and dimensions to existing narrative authoring/rendering using the shared helpers. Leave absent settings on the exact legacy renderer/appearance; do not migrate existing nodes implicitly.
  - Include new references in history, diagnostics, full-project/dependency packaging and unsupported-target gates.
  - **Acceptance:** an untouched old narrative scene is visually unchanged; one explicitly styled node matches an equivalent Director Speak box and survives round-trip/undo.

- [x] **Task PR52.6 — Shared FX Pool Ownership Under Pressure** *(High; R51-06; AD51.6/QA51.2)*
  - **Checkpoint:** Implemented: one reserveFxSlot admission policy protects authored FX; all five ordinary emitters evict only non-Director entries or refuse when none are available. Actual Engine methods survive repeated pressure with 128 protected effects, retain the 256 cap, and refuse an all-owned pool. Existing scene expiry/Stop-only cleanup regressions remain passing.
  - Replace ordinary emitter paths that blindly shift the first FX entry at the 256-instance limit with an explicit ownership/admission policy. Scheduled Director FX must not disappear early because an unrelated emitter evicts them; preserve the bounded global pool and unrelated effects.
  - Report a located capacity issue or apply a documented deterministic priority/reservation rule. Keep the existing compile-time 128-Director-FX ceiling and scene-only cleanup.
  - **Acceptance:** stress ambient emitters plus active Director FX through expiry, Stop, replay and transition; scheduled lifetime holds or a precise diagnostic identifies refused admission. No unrelated FX are removed by scene cleanup.

- [x] **Task PR52.7 — Tiny Viewports and Simultaneous Dialogue Layout** *(Medium; R51-07; UI51.3/AD51.4)*
  - **Checkpoint:** Implemented policy: shared sceneSpeechRect rejects a native corner minimum larger than the camera with a located actionable diagnostic; authoring warns on box/font clipping and intersecting simultaneous fixed-position speech. Stable script order layers intentional overlaps. Geometry tests and the 12 native-corner browser pixel cases pass; no mobile-device acceptance is inferred.
  - Define behavior when a custom wrapper native minimum exceeds the runtime viewport, and when separately valid simultaneous speech boxes obscure each other. Expose an authoring diagnostic or deterministic layout policy; never silently stretch corners or alter selected font size.
  - Preserve the existing 16-speech concurrency preflight limit and actor-follow semantics.
  - **Acceptance:** tiny camera/export resolutions, 128-pixel corner tiles, large fonts and multiple boxes have explicit expected bounds; pixel fixtures confirm the selected clipping/scaling/diagnostic policy.

- [x] **Task PR52.8 — Disabled Draft Scenes and Export Validation Scope** *(Medium; R51-08)*
  - **Checkpoint:** Implemented: disabled, schema-valid drafts keep reference/scheduling warnings without blocking ordinary export or fetching inactive runtime fonts/styles/cues. Corrupt schemas and active invalid scenes remain errors. Script/level imports retain strict mandatory-reference checks; warnings alone no longer disable Play or reject otherwise valid script imports.
  - Decide and document whether disabled Director drafts with unresolved references should block otherwise ordinary game export. Separate document-integrity errors from inactive runtime-reference warnings where safe; scope runtime resource collection consistently.
  - Keep strict script-import schema/reference checks and preserve drafts in project saves. Enabling a scene must restore all mandatory capability/reference errors.
  - **Acceptance:** disabled missing-actor/font drafts behave according to the documented policy in HTML and native preflight; active invalid scenes remain blocked with located diagnostics.

- [x] **Task PR52.9 — All-Path Export Resource Ownership and Cancellation** *(High; R51-09; FT51.4/QA51.2; carries PR35.9)*
  - **Checkpoint:** Implemented: shared all-settled bitmap batches close late successful allocations on failure/cancellation; idempotent disposal and a whole-preparation ZIP try/finally cover fonts/audio/templates/packing/compression/download. Actual orchestration with resource/UI/network stubs exercises 12 paths, including revision refusals; collector abort and late batch rejection are tested. No browser-native decode cancellation UI is claimed.
  - Give bitmap collection, font/audio/template preparation, atlas packing and ZIP generation one explicit cleanup owner from the first allocation. Await all in-flight batch allocations before disposal on a rejection; close every acquired ImageBitmap on success and every failure path.
  - Add cancellation/obsolete-request handling where supported without changing editor/project data. Test slow or failed font loading and document any intentionally noncancelable browser decoding.
  - **Acceptance:** inject failure at each real orchestration stage, including a late rejection in a 50-bitmap batch. All acquired resources close exactly once, no late allocation escapes cleanup, no unhandled rejection appears, and the project remains unchanged.

- [x] **Task PR52.10 — Actionable Map Pack Category Diagnostics** *(Medium; R51-10)*
  - **Checkpoint:** Implemented: shared MapPack contract accepts the six actual terrain/decoration/path/node/player/water roles. All 188 real metadata entries pass; an unknown role still emits an actionable warning. The latest main-editor page check has no console output/errors; stable IDs are unchanged.
  - Resolve the 68 startup warnings for the Map Pack path/node/player entries by classifying their intended asset role or correcting the manifest/schema. Do not rename stable frame IDs or hide truly unknown categories globally.
  - Keep asset-origin/context information and error visibility so new font/Director problems are not buried in repetitive known warnings.
  - **Acceptance:** normal startup has no known category noise; a deliberately unsupported category still produces one actionable diagnostic with source entry context.

- [ ] **Task PR52.11 — Large-Script and Accessible Authoring Measurements** *(Medium; R51-11; AD51.2/QA51.1)*
  - Measure actual 2,000-direction documents, many actors and large font metadata in the browser before further optimization. Check one-expanded-row behavior, bounded preview canvases, edit/compile latency, history memory and focus retention during reorder/delete/import.
  - Exercise keyboard-only, touch/narrow viewport and assistive-technology labeling. Add indexing/virtualization only if measurement warrants it; keep stable IDs and non-drag controls.
  - **Acceptance:** record device/browser, timing and peak-memory methodology plus focus/announcement outcomes; large imports must remain operable without mounting thousands of full-resolution canvases.


- [x] **Task PR52.12 — Export/Preview Revision Consistency and Job Ownership** *(High; R52-01)*
  - **Checkpoint:** Implemented: export/preview use the existing keyed single-flight helper; revision checks reject stale results rather than downloading mixed snapshots. ZIP guards run after serialization/collection and before compression/download; preview guards serialization and publication. Immediate success-modal closure replaces the delayed callback that could close a newer export.
  - Preserve one project revision across asynchronous font/audio/atlas work; dispose acquired resources on refusal and do not block or overwrite later editor changes.
  - **Acceptance/evidence:** actual export orchestration tests change revision during serialization, font preparation and compression; acquired resources close once and no stale download occurs. The actual export wrapper and existing runExclusive reject a duplicate queued job. Preview wiring compiles; a full browser concurrency walkthrough remains PR52.3.

- [~] **Task PR52.13 — Native Font Codec Validation During Bulk Imports** *(High; R52-02; FT51.4)*
  - **Checkpoint (partial):** Implemented: `verifyImportedFonts` in `utils/font-import.js` probes every font the bulk level, map-as-level and full-project imports add (`nativeDecodeFont`: FontFace for TTF/OTF, Image plus grid bounds for PNG) before `commit`/`deserializeMap`. Probes are discarded, so nothing reaches `document.fonts` or the scene cache. Concurrency is capped at 2; a failure stops new starts, waits for in-flight probes, and refuses the whole batch naming the font. Fonts the project already has are not re-probed. Project identity and revision are rechecked after the awaits. Node evidence (`tests/phase51-font-import.mjs`, injected probe): concurrency bound, late failure with all probes settled, project-change refusal, empty batch. `tests/phase51-history.mjs` and `sw-coverage` (platformer-studio-v138, baseline refreshed) pass. **Outstanding:** browser evidence that a valid-header truncated TTF/CFF/PNG inside a real bundle is refused with the old project and history intact, plus a real project-switch-during-readiness run. Node cannot run native FontFace or Image decoding.
  - Full-project and subset-level JSON imports currently validate embedded signatures, metadata, byte/pixel budgets and references, but do not run every incoming font through native FontFace/Image decoding before publish as the per-file Fonts importer does. Stage decoder readiness before any project/history mutation, or provide an explicit documented recovery/import policy for unusable fonts.
  - Bound decoding concurrency, settle all pending work on failure, prune staged faces/images, and recheck project identity/revision before the single atomic publish. Keep the aggregate PNG-pixel ceiling and avoid clobbering edits made while decoding.
  - **Acceptance:** a valid-header but truncated TTF/CFF/PNG inside a project/level bundle is rejected or explicitly routed through recovery without a partial publish. Test a late failed decode, project switch/edit during readiness, and successful real-format batch round-trip; keep old project/history intact on refusal.

- [x] **Task PR52.14 — Aggregate Bitmap-Font Decode Admission Budget** *(High; R52-03; QA51.2)*
  - **Checkpoint:** Implemented: PNG IHDR/grid dimensions and an aggregate 16,777,216-pixel ceiling (64 MiB nominal RGBA) are checked before native decoding; per-file byte limits use decoded base64 length. The File importer preflights the existing asset collection plus the new font, preventing small compressed files from bypassing document raster limits.
  - Keep metadata from overriding generated font ID, format or embedded source; prune successfully decoded but unpublished/canceled import cache entries.
  - **Acceptance/evidence:** focused tests refuse two nominal 4096×4096 PNG fonts before decoding, enforce exact 8 MiB/header/grid bounds, and retain real TTF/CFF/PNG import success. This is an admission bound, not a measured whole-editor/browser-codec peak-memory ceiling (PR52.11).


## Phase 53: Review Cycle 6 Remediation

Tasks extracted from `Review.md` section 16 (R16-01 to R16-11). Coding tasks change the project; remediation tasks close verification, release, and ledger gaps. Browser, device, and native-runtime acceptance is recorded in its own category and is not inferred from Node tests.

- [~] **Task PR53.1 — Split the Runtime Engine Template by Subsystem (R16-01)** *(High)*
  - **Progress:** `RecordingManager` and its recording helpers (formerly `engine.js.tpl` lines 354–766) moved to `export/templates/recording.js.tpl` (417 lines, under the 1,500 limit). `engine.js.tpl` is now 7,082 lines. Wired into the exporter's three bundle sites, `sw.js` `LOCAL_ASSETS`, and the suites that build the engine by hand (`director-input-freeze`, `stomper-runtime`, `overworld-*`, `sherpa-top-contact`, `preview-scaling`, `preview-trust`, `runtime-fixture-sources`, `spring-release-sound`). `CACHE_NAME` `v149`. Exporter bundle fix: the `engine` concatenation in `export/exporter.js` (`buildEngineJS` path) now includes `recording` before `engineSource`, so exported bundles define `RecordingManager`; `exporter.js` is precached, hence v148 then v149. Node evidence: `tests/sw-coverage.mjs` passes (490 referenced, 628 precached); full Node suite `TOTAL=93 FAILS=0`.
  - **Progress (second slice):** module-level rule helpers (entity/block/interaction constants, `isSherpaTopLanding`, `resolveOverworldProgress` and related pure functions; formerly `engine.js.tpl` lines 4–386) moved to `export/templates/engine-rules.js.tpl` (386 lines). Wired into the exporter's HTML bundle and `buildEngineJS`, `sw.js` `LOCAL_ASSETS`, and the 16 suites that concatenate or read the engine. `CACHE_NAME` `v150`. `engine.js.tpl` is now 6,698 lines. `tests/run-all.sh` runs every Node suite (`TOTAL=93`); `tests/sw-coverage.mjs` passes (490 referenced, 629 precached).
  - **Progress (third slice):** input methods (`setupInput`, `setupDevLevelSelectGesture`, `setupTouch`, `_readInput`, `isKeyDown`) moved to `export/templates/engine-input.js.tpl` (112 lines); the scene-Director step `updateDirector` moved to `engine-director.js.tpl` (24 lines); overworld navigation and progress methods (`enterOverworld`, `updateOverworld`, `loadClearedLevelIds`, `markLevelCleared`, `refreshOverworldProgress`) moved to `engine-overworld.js.tpl` (121 lines). Each group is a plain class body; `engine.js.tpl` copies its methods onto `Engine.prototype` at the end, so `this`, the class API and test method names are unchanged. Wired into the exporter (both the bundle and the runtime-fixture check, which previously missed the overworld calls), `sw.js` precache (`platformer-studio-v154`), and the suites that build the engine by hand. `sh tests/run-all.sh`: 95 suites, 0 failures.
  - **Progress (third and fourth slices):** input methods to `engine-input.js.tpl` (112 lines), `updateDirector` to `engine-director.js.tpl` (24 lines), overworld methods to `engine-overworld.js.tpl` (121 lines), and the Pixel Frog obstacle block (`createPixelFrogPlatform` through `updatePixelFrogPlatform`, including `hurtPlayerFromSpikeHead`) to `engine-pixel-frog-obstacles.js.tpl` (441 lines, `EnginePixelFrogObstacleMethods`). Each is copied onto `Engine.prototype` at the end of `engine.js.tpl`. `buildEngineJS()` in `export/exporter.js` now loads `engine-input`, `engine-director`, `engine-overworld` and `engine-pixel-frog-obstacles` before `engine.js.tpl`. Before that fix the exported `engine.js` threw a ReferenceError. The HTML bundle's `Promise.all` and the `engine` concatenation include the obstacle module too. `CACHE_NAME` `v159`. Node evidence only: `tests/sw-coverage.mjs` passes (490 referenced, 634 precached); the full Node suite was re-run after these slices. No browser run has been performed (PR53.8).
  - **Progress (fifth slice):** obstacle updates (`updateObstacles`) and conveyor belts (`conveyorDirection` through `updateConveyors`) moved to `engine-world-objects.js.tpl` (354 lines, `EngineWorldObjectMethods`), wired like the other mixins (`buildEngineJS()`, HTML bundle, `sw.js`, prototype-copy loop, hand-built and direct-read suites). `CACHE_NAME` `v160`; `tests/sw-coverage.mjs` passes (490 referenced, 635 precached); the full per-file Node loop is `TOTAL=97 FAILS=0`. No browser run (PR53.8).
  - **Progress (sixth slice):** enemy AI and defeat/respawn (`_getEntityPrefix`, `_updateWallWalker`, `_updateCeilingWalker`, `nearestBlockerTarget`, `updateSegmentedEnemy`, `isWaterAt`, `updateFish`, `updateEnemies`, `_spawnDrop`, `snapshotEnemy`, `retireEnemy`, `updateEnemyRespawn`, `markEnemyDead`, `killEnemy`) moved to `export/templates/engine-enemies.js.tpl` (1,204 lines, `EngineEnemyMethods`), and the obstacle, item, goal, warp, NPC and narrative collision checks (`checkObstacleCollisions` through `checkNarrativeNodes`) moved to `engine-collisions.js.tpl` (659 lines, `EngineCollisionMethods`). `engine.js.tpl` is now 3,832 lines. Both are wired like the other mixins (`buildEngineJS()`, HTML bundle, `sw.js` `LOCAL_ASSETS`, prototype-copy loop, and the hand-built and direct-read suites). `CACHE_NAME` `v161`. Full Node suite `TOTAL=97 FAILS=0`; `tests/sw-coverage.mjs` passes (490 referenced, 637 precached). `pixel-frog-spikes` now reads the damage loop from `engine-collisions.js.tpl`. No browser run (PR53.8). **Still over the limit:** `engine-enemies.js.tpl` is 1,204 lines (under 1,500), but `engine.js.tpl` (3,832) still holds `updatePlayer` (about 550 lines), the stomper block, `damagePlayer` and the block-interaction and spring code; those are the next slices.
  - **Progress (seventh and eighth slices):** stomper block (`updateStomperMovement` through `stunStomperEnemy`, plus `damagePlayer`, `applySideVerdict`) moved to `engine-stomper.js.tpl` (613 lines, `EngineStomperMethods`); block and enemy interaction rules, spring and conveyor interactions (`interactionOverrides` through `bumpEnemiesOn`) moved to `engine-interactions.js.tpl` (266 lines, `EngineInteractionMethods`); the player update and tile queries (`updatePlayer`, `resolveCollisions`, `isSolid`, `isDeadly`, `getTile*`, `hasLadderAt`, `getGoalTileAtPlayer`, `hasGroundSupportAt`) moved to `engine-player.js.tpl` (838 lines, `EnginePlayerMethods`); item, goalpost, bomb and block-destroy updates moved into `engine-world-objects.js.tpl` (644 lines); level setup, spawning, level switching, wrap handling (`applyLevelViewport`, `initEntities`, `switchLevel`, `playLevelCutscene`, `resetForRecording`, `handlePairedDoor`, `updateMovementNpcs`, `updateSpawners`, `checkWraps`) moved to `engine-level.js.tpl` (496 lines, `EngineLevelMethods`). `engine.js.tpl` is now 1,345 lines, under the 1,500-line limit. All new mixins are wired like the earlier ones (`buildEngineJS()`, HTML bundle, `sw.js` `LOCAL_ASSETS`, prototype-copy loop, and the 17 hand-built and direct-read suites); `runtime-fixture-sources.mjs` lists them by name. `CACHE_NAME` `v163`. Full Node suite `TOTAL=97 FAILS=0`; `tests/sw-coverage.mjs` passes (490 referenced, 641 precached). A scan of the 166 engine methods found no name defined in two mixins. **Remaining over the limit:** `renderer.js.tpl` is 1,597 lines (outside the engine split; tracked separately). No browser run yet (PR53.8).
  - **Progress (ninth slice):** the HUD and overworld drawing (`renderOverworld`, `drawFxInstances`, `drawFxText`, `renderHUD`, `drawText`) moved from `renderer.js.tpl` to `renderer-hud.js.tpl` (386 lines, `RendererHudMethods`, copied onto `Renderer.prototype`). `renderer.js.tpl` is now 1,218 lines. The HUD file is wired in the exporter (`buildRendererJS()` and the HTML bundle, which loads `renderer.js.tpl` and `renderer-hud.js.tpl` as separate `loadTemplate` entries), `sw.js` `LOCAL_ASSETS`, and the renderer-reading tests. `CACHE_NAME` v165. Full Node suite `TOTAL=97 FAILS=0`; `tests/sw-coverage.mjs` passes (490 referenced, 642 precached). **Every template in `export/templates/` is now under 1,500 lines** (largest: `engine.js.tpl` 1,345, `renderer.js.tpl` 1,218, `engine-enemies.js.tpl` 1,204). A scan found no method defined in two renderer or engine mixins.
  - **Outstanding:** the line-count limit is met for every template. Browser load of the exported HTML (PR53.8), Lua/Rust parity (PR53.7) and the memory baseline (PR53.11) are still open.
  - Current: `export/templates/engine.js.tpl` is 6,035 lines and still mixes physics, obstacles and enemies, collisions, the stomper, and player update glue. Next candidates: `updateObstacles`, `updateEnemies`, `resolveCollisions`.
  - Solution: extract one subsystem at a time into its own template module (input first, then Director, overworld progression, and recording), each imported by `engine.js.tpl`. Keep the exported class and public method names unchanged. Each extraction must keep the existing suites green and keep `tests/sw-coverage.mjs` passing (every new app module must be precached).
  - **Acceptance:** no extracted module exceeds 1,500 lines; `tests/sw-coverage.mjs` and the full Node suite pass after each extraction; the exported HTML still loads (checked in the browser under PR53.8).
  - **Seam map (not yet extracted):** the template already concatenates sibling templates at export time (`export/exporter.js` joins `pixel-frog-traps.js.tpl`, `pixel-frog-saws.js.tpl` and `renderer.js.tpl`), so a new subsystem template follows the same pattern. `engine.js.tpl` imports only `physics-core.js`. About 15 suites read `engine.js.tpl` by name (`tests/stomper-runtime.mjs` compiles it with an injected `PhysicsCore`; `tests/director-input-freeze.mjs` and `tests/overworld-*.mjs` concatenate it with `rocky-roads-hazards.js.tpl`). Extract `RecordingManager` first (lines ~354–773, self-contained), then the overworld progress helpers (~774+), each with its suites re-pointed and `sw.js` precached.
  - Review cycle 7: R17-06 (see Review.md section 17).

- [~] **Task PR53.2 — Behavioural Tests Replace Source-Text Contracts (R16-03)** *(Medium)*
  - Current: some suites (for example `tests/rocky-roads-hazards.mjs`) assert call-site wording and fail on a correct refactor.
  - Solution: find `assert.match(source, …)` checks in `tests/*.mjs`. Replace each with a compiled-template behaviour check where the behaviour is testable in Node. Keep a regex only where the contract is the source text itself (for example a generated file header).
  - **Acceptance:** a list of converted and retained source-text checks is recorded in `docs/task-audit.md`; a refactor that keeps behaviour does not break a converted suite.
  - **Status (partial):** `docs/task-audit.md` has a PR53.2 record. Converted: Rocky Roads palette, bird, saw, funnel and Sherpa top-contact behaviour. Open: crate push probe, draw-order weights and Sherpa attack-branch order in `tests/rocky-roads-hazards.mjs`, and about 57 other suites that still read source text.

- [x] **Task PR53.3 — Generated Task Ledger (R16-04)** *(Medium)*
  - Current: the top-level counts in `Tasks.md` do not match the frozen snapshots kept in earlier notes.
  - Solution: a script (`tests/task-ledger.mjs`) parses the checkbox lines and prints a single ledger of `[x]`, `[~]`, `[ ]` counts and the open IDs. The snapshot text is updated from the script output, not by hand.
  - **Acceptance:** the script's counts match a second independent count in the same run; the snapshot line in `Tasks.md` cites the script.
  - **Done:** `tests/task-ledger.mjs` counts top-level task lines line by line and cross-checks with a global regex; it fails on duplicate IDs (lowercase sub-IDs such as `E1a` are counted). Current output: 321 done, 89 partial, 46 open (`node tests/task-ledger.mjs --open --partial`).

- [x] **Task PR53.4 — Derive the Service-Worker Cache Name From Content (R16-05)** *(Medium)*
  - Current: `CACHE_NAME` in `sw.js` is bumped by hand and the baseline is refreshed separately.
  - Solution: a check script computes a hash of the precached file contents and fails with the exact new name to write when the hash changes. Keep the manual name as a fallback only if the hash is unchanged.
  - **Acceptance:** changing one precached file without a bump fails with a message naming the expected cache; no manual baseline step is needed for a normal edit.
  - **Done:** `tests/sw-coverage.mjs` now fails on a content change without a bump, naming the next cache (`platformer-studio-v144`). A bumped name refreshes `tests/sw-cache-baseline.json` automatically, so `SW_BASELINE_UPDATE` is no longer needed. Evidence: v144 run refreshed the baseline; a second run passed. `utils/viewport-meta.js` is precached (627 entries).

- [ ] **Task PR53.5 — Gamepad Input Path With Freeze Gating (R16-06; extends AD51.5)** *(High)*
  - Current: no gamepad input exists in the runtime.
  - Solution: add a `readGamepad()` source to `_readInput` (standard mapping: left stick and d-pad for left/right/up/down, A for jump, B or X for action), polled once per frame. Route it through the same `isKeyDown` freeze gate used by keyboard and touch. Keep it optional and off when no gamepad is connected.
  - **Acceptance:** Node test covers mapping and the freeze gate with a stubbed gamepad; the physical gamepad run is recorded under the device category (outstanding until a device is available).

- [x] **Task PR53.6 — One Viewport Source for Every Emitted HTML Shell (R16-07)** *(Medium)*
  - Current: `index.html` and the Rust export each write a viewport meta tag independently.
  - Solution: one exported constant (`VIEWPORT_META`) in a shared module, used by `export/html-builders.js`, `export/rust-export.js`, and the editor shell. A test scans every emitted `index.html` for `maximum-scale` and `user-scalable=no`.
  - **Acceptance:** the scan passes; no emitted shell defines its own viewport meta.
  - **Done:** `utils/viewport-meta.js` exports `VIEWPORT_META` (`width=device-width, initial-scale=1.0`). `export/html-builders.js` and `export/rust-export.js` import it. `index.html` is static and cannot import, so `tests/viewport-meta.mjs` requires its meta to equal the constant. The test also rejects any `maximum-scale` or `user-scalable=no` in `export/`, `editor/`, `utils/`, or `index.html`. Passes with `rust-export` and `preview-trust` suites. Pinch-zoom in a 390×844 browser is PR34.2's browser run.

- [ ] **Task PR53.7 — Lua and Rust Parity Batch (R16-08; carries PF42.3, PR45.4, PR47.1, PR48.1, PR49.1, PR50.1, PR30.7)** *(High)*
  - Current: the native exports lack the directional fire, lava and saw, movement NPC, liquid, and Stomper behaviours that the HTML runtime has.
  - Solution: implement each open parity item in `export/lua-*.js` and `export/rust-export.js`, in the order PF42.3, PR45.4, PR47.1, PR48.1, PR49.1, PR50.1, PR30.7. Each item adds a fixture compiled through the native generator and compared with the HTML runtime's expected output.
  - **Acceptance:** each carried item has a generator fixture under `tests/fixtures/`; the native build is recorded as outstanding until run in a Lua or Rust toolchain.
  - Review cycle 7: R17-10 (see Review.md section 17).
  - **Progress (Lua liquids, PR48.1 / PR49.1 / PR50.1):** `export/lua-entities.js` sizes `k16_*`, `kpp_water`, `kpp_green_sludge` and `k11_*` liquid blocks from `props.width`/`height` (1 to 40 cells), draws them, and applies the damage rule for lava, `k11_lava*` and green sludge only. Checked in Lua 5.5 through `lupa`, and by `tests/lua-k16-liquids.mjs`. `sw.js` is at v167. Still open in this batch: PF42.3 native fire-side parity (Lua), PR45.4 (`rr_lava` block and saw alignment), PR47.1 (Movement NPC and spawner), PR30.7 (Stomper Lua modes), and the Rust export for every item. Rust cannot be built here (no `cargo`/`rustc`), so Rust stays outstanding.

- [~] **Task PR53.8 — Browser Verification Run Where Playwright Is Installed (R16-02; closes PR33.2, PR34.11, PR33.10)** *(High)*
  - Current: the headless harness exists but has not been run in this environment; most `[~]` acceptance needs browser evidence.
  - Solution: run the existing browser harness (`tests/browser/`) on a machine with Playwright installed. Record each run's date, browser version, and results in `docs/phase51-verification.md` under the browser category. Include the editor load, a preview run, an export load, and the 390×844 touch gesture check.
  - **Acceptance:** a recorded run with the console-error count, the pass/fail list, and the screenshot path for each scenario; items closed only for the scenarios recorded.
  - Review cycle 7: R17-12 (see Review.md section 17).
  - Status (this cycle, browser): the editor loaded at `/` in the browser harness with 0 console errors and 0 warnings. The preview button did not open a visible preview in the harness, so the preview and exported-game load are not confirmed. Report-Only CSP violations were not observed in the console. Still open: confirm the preview and an exported HTML game in the browser, and enforce the CSP (PR54.4).

- [x] **Task PR53.9 — Gate Production Logging in the Editor (R16-09)** *(Low)*
  - Current: `editor/state.js` line 741 logs the history-GC message without the dev flag. Lines 123 and 133 are already gated by `__DEV__`.
  - Solution: gate line 741 with `__DEV__` (the same gate the neighbouring logs use).
  - **Acceptance:** a Node check fails if an `editor/` or `utils/` `console.log` is outside a dev-flag gate.
  - **Done:** `editor/state.js` line 741 is gated. `tests/console-gate.mjs` walks enclosing blocks (line 133 sits inside an `if (__DEV__)` block) and checks 3 `console.log` calls; a probe with an ungated call was confirmed to fail.

- [~] **Task PR53.10 — Vendored Library Provenance (R16-10)** *(Low)*
  - Current: vendored libraries in `vendor/`, `export/vendor/`, and `tests/vendor/` have no verified version or licence record.
  - Solution: check each file's header for name, version, and licence, and record them in `CREDITS.md`. Where a header is missing, record the source URL and the checksum.
  - **Acceptance:** `CREDITS.md` lists every vendored file with version, licence, and source; a test fails when a vendored file is absent from it.
  - **Status (partial):** `CREDITS.md` has a Vendored Libraries table with version, licence, source and SHA-256 for all three files. `tests/vendor-provenance.mjs` passes and fails on a missing row or a changed checksum. Open: `export/vendor/mq_js_bundle-0.4.14.js` has no licence in its header, so its licence cell is marked unverified until the upstream release is checked.

- [ ] **Task PR53.11 — Measured Memory and Large-Map Budgets in the Browser (R16-11; carries PR34.12, PR34.15, PR34.16)** *(Medium)*
  - Current: the Node budgets exist; `docs/memory-baseline.json` has not been refreshed from a browser run.
  - Solution: in the browser harness (PR53.8), load the largest fixture map, record heap and render-cache sizes, and write them to `docs/memory-baseline.json`. Fail the run when the measured values exceed the budget.
  - **Acceptance:** a recorded browser measurement with the fixture name and budget; items closed only for the measured fixtures.

## Phase 54: Review Cycle 7 Remediation

Tasks from the review cycle 7 findings in `Review.md` section 17. Each review ID (R17-xx) maps to one task in `docs/task-index.json`.

- [x] **Task PR54.1 — Remove the SFX/ and SfX/ Case Collision** *(High)*
  - Current: `SFX/` and `SfX/` differ only by case. `SfX/Stomper/` holds the Stomper pack and `SFX/` holds six other packs. Checkouts on case-insensitive filesystems can merge or drop files.
  - Solution: move `SfX/Stomper/` into `SFX/Stomper/`, delete the empty `SfX/`, and update every path in `utils/sfx-library.js` (`SfX/Stomper`), `sw.js`, and the tests. Add a Node test that fails when any two workspace paths differ only by case.
  - **Acceptance:** the case-collision test passes; `SfX/` no longer exists; the Stomper sounds still load in preview and in exports (`tests/sw-coverage.mjs` and the sound suites pass).
  - Done: moved the eight Stomper WAVs to `SFX/Stomper/`, updated `utils/sfx-library.js`, deleted `SfX/`, and added `tests/case-collision.mjs` (1,411 paths, no collisions).
  - Review cycle 7: R17-01 (see Review.md section 17).

- [x] **Task PR54.2 — Verify and Remove the Unreferenced Root Audio** *(Medium)*
  - Current: 32 audio files (about 62.9 MiB) sit at the project root, for example `SuperGrottoEscape.ogg`, `arcade.ogg` and `musicbox.mp3`. App code does not reference them; only `tests/fixtures` names some.
  - Solution: for each root audio file, search app code, manifests, `sw.js` and the sound catalogue by basename. Move every file with no reference into `scratch/` or delete it. Record the decision per file in `docs/task-index.json` notes.
  - **Acceptance:** a Node test fails if a root-level audio file has no reference; the root holds only the files the app uses; the precache and sound suites still pass.
  - Done: 31 of the 32 root audio files are used by `utils/music-library.js`; the review's 'unreferenced' claim was wrong for them. Only `SuperGrottoEscape.wav` (a duplicate of the `.ogg`) was unreferenced and was deleted.
  - Review cycle 7: R17-02 (see Review.md section 17).

- [x] **Task PR54.3 — Move Developer Scratch Out of uploads/** *(Medium)*
  - Current: `uploads/` holds 114 files (about 24 MiB), including Kenney spritesheet zips, PNGs and YAML. It is the folder platform attachments land in, and it is served with the project.
  - Solution: move the developer assets the app needs into `assets/` with their catalogue paths updated in `utils/assets.js`. Delete duplicate or unused uploads after a reference check. Document in `docs/trust-model.md` what `uploads/` is for.
  - Done: the user approved deleting unreferenced uploads. A source search (outside `docs/` and the Markdown notes) found no code that reads any of the 114 files; the only `uploads/` references are legacy path migrations that need no file. All 114 files were removed (22 byte-identical copies of `assets/`, and 92 unreferenced archives, sprites, JSON projects and CSV files). `uploads/` stays as the platform's attachment folder, and `docs/trust-model.md` documents it.
  - **Acceptance:** `uploads/` contains only platform attachment material; the asset catalogue resolves every path (a Node test checks it); the precache test passes.
  - Review cycle 7: R17-03 (see Review.md section 17).

- [~] **Task PR54.4 — Add Security Headers to the Static Host Config** *(High)*
  - Current: `_headers` sets COOP and COEP only. It has no Content-Security-Policy, X-Content-Type-Options, Referrer-Policy or frame-ancestors. The app loads code from esm.sh.
  - Solution: add `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a CSP that allows `'self'`, the esm.sh and jsdelivr origins used by the import map, and `worker-src 'self' blob:`. Start it as `Content-Security-Policy-Report-Only`, then enforce after a browser run. Test the file in Node.
  - **Acceptance:** a Node test parses `_headers` and checks each header on every route; the browser run (PR53.8) shows no CSP violations in the editor or in an exported game before enforcement.
  - Review cycle 7: R17-04 (see Review.md section 17).
  - Revised plan (cycle 8): the policy is decided in PR55.1, not as a single header change. Scripts stay as they are; the policy becomes `script-src 'self' https://esm.sh blob: 'unsafe-eval'` plus the exact editor import-map SHA-256 hash (no `'unsafe-inline'`), and the preview's inline engine moves to a blob script. Enforcement waits for the browser gate in PR55.1 steps 1 and 5. Implementation is prepared in report-only mode; `sh tests/run-all.sh` reports `TOTAL=101 FAILS=0`. The browser runbook is in `docs/verification.md`.
  - Status (this cycle, Node): `_headers` now sets `X-Content-Type-Options: nosniff`, `Referrer-Policy` and a `Content-Security-Policy-Report-Only` (script-src 'self' and esm.sh, no unsafe-eval or unsafe-inline). The inline service-worker script moved to `sw-register.js` (precached). `tests/security-headers.mjs` checks it. Still open: enforce the CSP after a browser run reports no violations; `style-src` keeps 'unsafe-inline' because exported games write inline style attributes; `frame-ancestors` is omitted so the Build preview can still embed the project.

- [~] **Task PR54.5 — Add a CI Workflow for the Node Suite** *(High)*
  - Current: the 93 Node suites run only by hand (`sh tests/run-all.sh`, about 100 seconds). No CI configuration exists, and about 61 suites assert on source text, so a pure move can break many of them.
  - Solution: add a CI workflow (for example `.github/workflows/tests.yml`) that runs `sh tests/run-all.sh` and `node tests/sw-coverage.mjs` on push and pull request, using Node 22. Add a short section to `docs/verification.md` on running the suite. Where text-contract suites break on a move, prefer behaviour checks.
  - **Acceptance:** the workflow file exists and runs the suite; a deliberate failure turns the workflow red in a test branch; the docs describe the command.
  - Review cycle 7: R17-05 (see Review.md section 17).
  - Status (this cycle): `.github/workflows/tests.yml` runs `sh tests/run-all.sh`, `node tests/sw-coverage.mjs` and `node tests/sw-behavior.mjs` on push and pull request with Node 22. The workflow has not run on a hosted runner yet (no CI host was available here), so a red-on-failure check is still open.

- [~] **Task PR54.6 — Enable Type Checking for the Editor and Export JavaScript** *(Medium)*
  - Current: `jsconfig.json` sets `checkJs: false` and `strict: false`. JSDoc types across `utils/`, `editor/` and `export/` are never enforced.
  - Solution: turn on `checkJs` for `utils/` first, fix the errors it reports, then extend to `export/` and `editor/`. Run `tsc --noEmit -p jsconfig.json` through a Node script in `tests/` that is skipped when `typescript` is not installed. Carries E14.
  - **Acceptance:** `utils/` passes `tsc --noEmit` with `checkJs` on; the plan for `export/` and `editor/` is recorded with error counts.
  - **Status (partial):** `tests/typecheck.mjs` runs TypeScript with `checkJs` over `utils/` (`tests/typecheck.tsconfig.json`, original scope restored) and fails only when an error count rises above `tests/typecheck-baseline.json` (down from 84 errors to 1 in `utils/project-merge.js`; `--update` rewrites it). Vendor module shapes live in `tests/typecheck-vendor.d.ts`. The check skips when TypeScript is absent and runs in CI (`.github/workflows/tests.yml`). The type-check found a real bug, fixed here: `utils/navigation.js` scored grounded jump arcs with an undefined `neighbor` (`ReferenceError`), now covered by `tests/navigation-jump-arcs.mjs`. Cycle 8 (done): the last `utils/` error is fixed (`project-merge.js` reads the length through an `any` view); `utils/` is at 0 errors and `tests/typecheck-baseline.json` is `{}`. Open: extend to `export/` (26 errors) and `editor/` (74 errors; see PR55.4) (`editor/state.js` errors already appear through imports).
  - Review cycle 7: R17-07 (see Review.md section 17).

- [ ] **Task PR54.7 — Audit ARIA and Alt Text in Specialised Editor Panels** *(Medium)*
  - Current: about 108 `aria-` or `role=` attributes exist across `editor/*.js`, but only 5 `alt=` attributes, and the specialised panels have not been audited. Carries PR29.7.
  - Solution: list every icon-only button and image in the editor panels, add accessible names and alt text, and check focus order with the keyboard in the browser harness (PR53.8).
  - **Acceptance:** a Node test fails on an icon-only control without an accessible name in the audited panels; a keyboard pass is recorded from the browser run.
  - Review cycle 7: R17-09 (see Review.md section 17).

- [~] **Task PR54.8 — Keep Internal Documents Out of the Served Project** *(Low)*
  - Current: `Tasks.md`, `Review.md`, `docs/`, `scratch/` (review screenshots) and `tests/` are inside the project root that the host serves.
  - Solution: check what the host serves. Move review screenshots out of `scratch/` into `docs/` only if they are needed, and exclude `tests/`, `Tasks.md` and `Review.md` from the served tree with the deploy config or `_headers` rules.
  - **Acceptance:** a Node test lists the served tree and fails when an internal-only path is reachable; the published site still loads its assets.
  - Review cycle 7: R17-13 (see Review.md section 17).
  - Status (this cycle): not changed. The host serves the whole project root, and there is no exclusion mechanism without a build step. Still open.

- [~] **Task PR54.9 — Write Specific Next Actions and Owners for Partial Items** *(Medium)*
  - Current: the `partialItems` index (96 entries) was generated from Tasks.md. Most next actions are generic and most owners default to 'Project maintainer'. Carries PR35.11.
  - Solution: for each partial item, rewrite the next action from its Tasks.md acceptance line, and assign the owner from the area of the code it touches. Keep the schema and the validator in `tests/task-index.mjs` unchanged.
  - **Acceptance:** no `partialItems` entry uses the generic next action text; owners are not the default for more than the items that truly have no owner; `node tests/task-index.mjs` passes.
  - **Status (partial):** the generic next action ("Complete the remaining acceptance items named in the task body.") is gone from all 102 `partialItems` entries; each now quotes its task's Acceptance line (or its Checkpoint/Status line). Owners were assigned from each item's area (overworld, export, UI, runtime, QA, build). 47 items still use the default owner `Project maintainer` because their area is not clear from the ID or title alone (for example E8, PR32.x, PR52.x); assign them when those tasks are next worked. `node tests/task-index.mjs` passes.
  - Review cycle 7: R17-14 (see Review.md section 17).

- [x] **Task PR54.10 — Derive the Service-Worker Cache Version Automatically** *(Low)*
  - Cycle 8 continuation: done through PR55.11. `SW_AUTO_BUMP=1 node tests/sw-coverage.mjs` rewrites `CACHE_NAME` and refreshes the baseline; without it the check fails with the next name. `sw.js` is now v178.
  - Current: `CACHE_NAME` in `sw.js` is bumped by hand (v149 to v150 this cycle). A missed bump serves stale files.
  - Solution: derive the cache name from a hash of the precache list, generated by a script in `tests/` or a `tests/sw-coverage.mjs` check that fails when the list changes without a new name.
  - **Acceptance:** `node tests/sw-coverage.mjs` fails when the precache list changes without a new cache name; the name is not bumped by hand.
  - Review cycle 7: R17-15 (see Review.md section 17).
  - Cycle 8 status: the content check caught a missed bump this cycle (PR30.7 hurt change shipped at v173); fixed with v174 and v175. The name is still typed by hand: automation is PR55.11.

  - Status (this cycle): `tests/sw-coverage.mjs` already fails when the precache list changes without a new `CACHE_NAME` (it failed on the v151 change and was re-baselined at v152). The name is still bumped by hand; deriving it automatically needs a generated file, which the no-build-step rule rules out for now.
## Phase 55 — Review Cycle 8 Remediation (from Review.md section 18)

Every finding R18-01 to R18-12 in [Review.md, section 18](Review.md#18-professional-project-review--review-cycle-8-after-the-tasks-sweep) is extracted to a task below. R18-13 is the positive finding and needs no task. Tasks are listed by priority.

- [x] **Task PR55.0 — Cycle 8 Verification Baseline (carries PR30.7, PR54.6, PR54.10)**
  - Review cycle 9: R19-11 (positive finding, the cache and external-library checks) is recorded here; no new task.
  - Done this cycle: `sw.js` bumped v173 → v174 (the PR30.7 hurt-mode change to precached `export/lua-entities.js` had shipped without a bump; `tests/sw-coverage.mjs` caught it) and v174 → v175 (the `utils/project-merge.js` type fix). Node: `sw-coverage`, `sw-behavior`, `security-headers`, `task-index` pass. `utils/` type check: 0 errors (`tests/typecheck-baseline.json` now `{}`).
  - Positive finding R18-13 (the Stomper HTML/Lua per-frame fixtures, the animation-frame parity, the service-worker behaviour and security-header suites) is kept as a strength and needs no remediation task.
  - **Acceptance:** `sh tests/run-all.sh` reports every suite green. Cycle 8 continuation: full run after the PR55.1 implementation reports `TOTAL=101 FAILS=0`; evidence and the outstanding browser gate are recorded in `docs/verification.md`.

- [~] **Task PR55.1 — Adopt a Scoped Script Policy for Author Scripts (R18-01; carries PR54.4)** *(High)*
  - Review cycle 9: R19-04 (the script policy trades injection defence for compatibility; enforcement waits on the browser gate) is carried here.
  - Decision (cycle 8 revision): keep author scripts as they are. Scripted entities and narrative nodes are not rewritten into a restricted evaluator. The runtime `new Function` (`export/templates/engine.js.tpl:509`) runs existing project code with full JavaScript semantics; a subset evaluator changes behaviour for every existing project, and its Lua and Rust behaviour is not defined. The policy is adjusted instead.
  - Constraint found this cycle: the preview is a blob document that the editor creates (`export/exporter.js:601-603`). A blob document inherits its creator's CSP, so the editor's `_headers` policy governs the preview. The preview's `selfContainedHtml` also puts the whole engine in an inline `<script>` (`export/html-builders.js:292`). A separate header for the game is not possible without a new same-origin route, so the scope is set in the one policy.
  - Chosen policy (replaces the report-only policy in PR54.4):
    - `script-src 'self' https://esm.sh blob: 'unsafe-eval'` plus a SHA-256 source for the exact editor import-map bytes. `'unsafe-eval'` preserves author JavaScript semantics (and also permits WebAssembly compilation). This is a compatibility trade-off, not an isolation boundary: CSP reduces some injection paths but does not make imported scripts safe.
    - No `'unsafe-inline'` in `script-src`. The preview engine becomes a blob script. Only the exact hash-authorized import map stays inline in the editor. Allowing same-origin/CDN/blob scripts still carries risk; these sources are not a substitute for injection prevention.
    - `style-src` keeps `'unsafe-inline'` for inline style attributes, as before.
    - `worker-src 'self' blob:` and the other directives are unchanged.
  - Steps:
    1. **Browser gate (PR55.7):** with the current report-only header, load a project that has a scripted entity and a narrative node. Collect `securitypolicyviolation` events. Confirm the blocked directives are `script-src` for `unsafe-eval` and for the preview's inline engine script. Verify blob inheritance and compare the old and revised policies in a header-capable test host; code preparation is complete but this browser gate has not run. Also list any inline `on*=` handlers in generated markup, since they would need `'unsafe-inline'` too.
    2. **Preview (code):** in the preview path only, build the engine as a blob script and reference it from the preview HTML with `<script src="blob:...">`. Downloads keep the inline form. A Node test calls the preview builder and asserts that it emits no inline `<script>` without `src`.
    3. **Hosted games (check, then code):** determine whether the publish path serves a self-contained export under `_headers`. If it does, publish the modular export instead (`export/exporter.js:707`, external `<script type="module" src>`), which needs no inline script.
    4. **Policy (code):** set `_headers` to the policy above and keep it report-only.
    5. **Enforce (PR54.4):** switch the header to `Content-Security-Policy` after the browser run reports zero violations in the editor, the preview, a scripted-entity game, a narrative game and a modular export.
  - Guardrails: `tests/security-headers.mjs` pins the `script-src` tokens exactly. It fails if `'unsafe-inline'` appears in `script-src`. It inventories editor, utility and export sources recursively and permits exactly one dynamic compilation site, in `export/templates/engine.js.tpl`; narrative scripts share that runtime path.
  - Residual risk (recorded as R18-01 in Review.md section 18): `'unsafe-eval'` is active on the editor origin. The preview retains its opaque-origin sandbox (no `allow-same-origin`), but scripts remain trusted project code. The observed narrative `innerHTML` writes only clear the list; this is not proof that all injection paths are safe. PR55.10 is an accessibility audit, not a security clearance; review DOM sinks and trusted external code separately before enforcement.
  - Rejected alternatives: (a) rewrite scripted entities into a restricted evaluator (breaking, and parity undefined); (b) a separate same-origin route for games (needs a backend or route work the static host does not provide). Revisit (b) only if the browser gate shows the blob policy cannot be enforced.
  - Implementation checkpoint: preview bootstrap externalization and URL ownership/cleanup are implemented. `tests/preview-csp.mjs` checks byte-for-byte bootstrap parity, escaped project data, no inline handlers/scripts in preview, download/modular compatibility and successful/error cleanup. `_headers` remains report-only, with the import-map SHA-256 hash pinned by `tests/security-headers.mjs`. No automatic hosted-game publish path was found in the export module; modular exports already use external scripts. Do not silently replace single-file downloads; their host must separately authorize the inline bootstrap (for example by its exact hash). Browser verification and enforcement remain open.
  - **Acceptance:** the pinned policy is in `_headers` and in `tests/security-headers.mjs`; the browser gate shows zero violations after enforcement in the five documents listed in step 5; the residual risk is recorded in Review.md section 18.

- [~] **Task PR55.2 — Keep Internal Material Out of the Served Root (R18-02; carries PR54.8)** *(High)*
  - Review cycle 9: R19-03 (internal material still reachable by URL).
  - Cycle 8 continuation (partial): `scratch/` moved to `docs/review-screenshots/`; the two code comments that cited it now point to `docs/phase51-interface-contact.png`. Still open: `tests/`, `docs/`, `Tasks.md`, `Review.md` and `.github/` remain reachable by URL, because the host (`_headers`, static) has no exclusion rule. The served-tree Node test is not yet written.
  - Current: `tests/` (27 MB), `docs/`, `scratch/`, `Tasks.md`, `Review.md` and `.github/` are reachable by URL.
  - Solution: move `scratch/` screenshots into `docs/` or delete them; move `tests/` and the planning documents to a directory the host does not publish, or add host-level exclusion rules. Keep `tests/run-all.sh` and CI working from the new location.
  - **Acceptance:** a Node test lists the served tree and fails when an internal-only path is reachable; the published site still loads all assets; CI runs the suite from the new location.

- [ ] **Task PR55.3 — Split the Largest Editor Modules (R18-03; carries PR29.4, PR33.11)** *(Medium)*
  - Review cycle 9: R19-06 (the largest editor modules are too large; rendering-worker grew from 2103 to 2111 lines).
  - Current: `editor/state.js` 2705 lines, `editor/rendering-worker.js` 2103, `editor/properties-panel.js` 1996, `editor/canvas-editor.js` 1537.
  - Solution: split `editor/state.js` into document model, command dispatch, persistence and selection modules, keeping the public exports stable. Split `rendering-worker.js` into the worker entry, the draw passes and the cache. Move each step behind the existing contract suites, replacing source-text checks with behaviour checks (PR55.8).
  - **Acceptance:** no editor module over 1,200 lines; `tests/overworld-contract.mjs` and the editor suites pass unchanged; the type-check error count does not rise.

- [x] **Task PR55.4 — Extend the Type-Check Ratchet to `editor/` and `export/` (R18-04; carries PR54.6)** *(Medium)*
  - Done this cycle: TS2304 is 0. Fixed the missing `useRef` import (`editor/properties-panel.js`), the out-of-scope tile bounds in the mask pass (`editor/rendering-worker.js`, each pass now derives its own), and the `JSZip` global read (`export/export-worker.js`). `tests/typecheck.tsconfig.json` now covers `utils/`, `editor/` and `export/`, excludes `export/vendor/`, and the baseline is 73 errors in `editor/` and `export/` (no `utils/` entries). Caveat: the previous config file was overwritten and its exact contents could not be recovered (no git), so the current file is a reconstruction covering the same scope.
  - Current: `utils/` is at 0 errors. Measured on this cycle: `editor/` 74 errors (40 TS2339, 11 TS2322, 10 TS2304), `export/` 26 errors (13 TS2339).
  - Solution: triage the 10 unresolved names (TS2304) first, because each may be a runtime `ReferenceError`; fix them, then the type mismatches; add `editor/` and `export/` in a separate wide scope (`tests/typecheck-wide.tsconfig.json`) and record its baseline, leaving the original utils scope untouched.
  - **Acceptance:** `tests/typecheck.mjs` covers `utils/`, `editor/` and `export/`; no TS2304 remains; the baseline reflects the final counts; the CI ratchet stays green.

- [ ] **Task PR55.5 — Reorganise Audio Under `assets/` and Remove Unneeded Duplicates (R18-05)** *(Medium)*
  - Review cycle 9: R19-08 (root audio and persisted asset paths).
  - Blocker found this cycle: the 31 root audio files are referenced by `utils/music-library.js` as their persisted `assetPath` and `data`. The export path maps them to `assets/music/`. A move therefore needs a migration for saved projects (`ensurePrepackagedMusic` matches by path and id) and a browser check of the music library. Not attempted without the browser gate.
  - Current: 31 audio files (54 MB) are loose in the project root. Six tracks exist as both mp3 and ogg.
  - Solution: move the tracks under `assets/music/`, update each single reference (`utils/sfx-library.js` and the music list), and keep both formats only where a browser fallback needs them. Re-run the precache coverage check and bump `CACHE_NAME`.
  - **Acceptance:** no audio file sits in the project root; every audio reference resolves; `node tests/sw-coverage.mjs` passes; the served size drops by the removed duplicates.

- [ ] **Task PR55.6 — Native LÖVE and Rust Runs as the Parity Acceptance Gate (R18-06; carries PR30.7, PR34.9, PR45.4, PR47.1, PR48.1, PR49.1, PR50.1, RR38.11, RR39.5, PR53.7)** *(High)*
  - Current: every Lua and Rust parity item is verified only by source contracts or lupa fixtures. No native runtime has executed.
  - Solution: in an environment with LÖVE and a Rust toolchain, run the existing fixtures (`tests/lua-html-stomper-parity.py`, `tests/lua-anim-frame-parity.py`, the Rust generator fixture) against a real LÖVE and cargo build, and record the result per item.
  - **Acceptance:** each parity item is marked executed-in-runtime or remains partial, with the run command and date in Tasks.md; PR30.7 closes only after the LÖVE run passes.

- [ ] **Task PR55.7 — Run the Browser Harness and CI Once on Hosted Infrastructure (R18-07; carries PR33.2, PR34.11, PR53.8, PR54.5, PR34.2)** *(High)*
  - Review cycle 9: R19-10 (browser, device, native and hosted-CI acceptance has not run).
  - Current: the browser harness, the 390×844 touch check and the hosted CI run have not executed. The CI workflow has never failed on purpose.
  - Solution: run `.github/workflows/tests.yml` on a hosted runner, push a deliberately failing test on a branch to confirm it turns red, and run the browser harness (`tests/browser-*` suites) where Playwright is installed, including the 390×844 gesture check.
  - **Acceptance:** a green workflow run and a recorded red run are linked from `docs/verification.md`; the browser run output is recorded with date and browser version.

- [ ] **Task PR55.8 — Replace Source-Text Contract Suites With Behaviour Checks (R18-08; carries PR53.2, PR54.5)** *(Medium)*
  - Review cycle 9: R19-07 (source-text tests cannot catch R19-01 or R19-02).
  - Current: about 61 suites assert on source strings. They break on refactors without proving behaviour.
  - Solution: as each module is split (PR55.3), convert its text contracts to behaviour checks that drive the module. Keep a text check only where the text itself is the contract (for example, a manifest or header).
  - **Acceptance:** the number of source-text-only suites is recorded in `docs/verification.md` and falls each cycle; no split is merged with a text-only test left for its behaviour.

- [~] **Task PR55.9 — Generate the Ledger and Retire Stale Checkpoint Paragraphs (R18-09; carries PR54.9)** *(Low)*
  - Review cycle 9: R19-09 (the header ledger is still hand-written).
  - Cycle 8 continuation (partial): the active checkpoint header now quotes the live ledger (331 done, 108 partial, 40 open, from `node tests/task-ledger.mjs`). The ledger block is still hand-written, not generated, and older checkpoint paragraphs have not moved to `docs/history.md`.
  - Current: Tasks.md is ~3,600 lines and Review.md ~1,200. The header quotes 321 done while `node tests/task-ledger.mjs` reports 330. Some checkpoint paragraphs contradict later sections (for example "overworld is editor-only").
  - Solution: make the header ledger a generated block from `tests/task-ledger.mjs`, move older checkpoint paragraphs into `docs/history.md`, and mark superseded claims with a link to the current section.
  - **Acceptance:** the header counts match `node tests/task-ledger.mjs` output exactly; no checkpoint paragraph contradicts a newer one without a "superseded" marker.

- [ ] **Task PR55.10 — Audit ARIA, Names and Keyboard Order in Specialised Panels (R18-10; carries PR54.7, PR29.7)** *(Medium)*
  - Current: 125 ARIA or role attributes exist. The properties, entities, FX and palette panels have not been listed for icon-only controls, missing names or focus order.
  - Solution: list every icon-only control in those panels, add accessible names, then run a keyboard pass in the browser harness (PR55.7).
  - **Acceptance:** a Node test fails on an icon-only control with no accessible name in the audited panels; the keyboard pass is recorded from the browser run.

- [x] **Task PR55.11 — Derive the Service-Worker Cache Name Automatically (R18-11; carries PR54.10)** *(Low)*
  - Done this cycle: `tests/sw-coverage.mjs` generates the next name with `SW_AUTO_BUMP=1 node tests/sw-coverage.mjs`, rewrites `CACHE_NAME` in `sw.js` and refreshes `tests/sw-cache-baseline.json`. A content change without the generator fails the check (verified). Cache is now v178.
  - Current: the check now catches a missed bump (it failed this cycle, then passed at v174 and v175), but the name is still typed by hand.
  - Solution: generate `CACHE_NAME` from the precache content hash with a script in `tests/` that rewrites the constant, and run it from the check's failure message or a pre-commit step.
  - **Acceptance:** a change to a precached file without running the generator fails the check; no bump is typed by hand.

- [x] **Task PR55.12 — Pin and Record Every External Library (R18-12; carries PR53.10)** *(Low)*
  - Done this cycle: `docs/vendor.md` lists every external host (esm.sh, Google Fonts, gstatic, and two outbound links) with its pinned version. `tests/external-pins.mjs` scans the app source and the import map, fails on an unpinned esm.sh import, and fails on any host not listed. Passes: 128 source files, 4 hosts.
  - Current: `vendor/jszip.min.js` is the only vendored library. Other libraries load from esm.sh and CDNs, and their versions are not all pinned in one list.
  - Solution: list every CDN import with its pinned version in `docs/vendor.md`, pin any floating version, and add a Node test that fails on an unpinned external import.
  - **Acceptance:** the Node test passes; every external host in the CSP appears in the provenance list.

## Phase 56 — Review Cycle 9 Remediation (from Review.md section 19)

Every finding R19-01 to R19-10 in [Review.md, section 19](Review.md#19-professional-project-review--review-cycle-9-after-the-phase-55-remediation) is extracted to a task. R19-01 and R19-02 were fixed in the cycle; their tasks are the coverage that would have caught them. R19-11 is a positive finding (see PR55.0). Tasks are listed by priority.

- [~] **Task PR56.1 — Smoke-Render Every Layer Type Without a Browser (R19-01, R19-02; carries EO19-01)** *(High)*
  - Current: the mask pass in `editor/rendering-worker.js` and the Hud layout designer in `editor/properties-panel.js` each had a defect (an out-of-scope tile bound and a missing `useRef` import). Both were fixed this cycle, and no suite exercised either path.
  - Solution: add a Node fixture that calls the worker's render entry for one project containing a mask, a parallax, a collision and a hud layer, and asserts that it completes without throwing. Add a second fixture that mounts `HudLayoutDesigner` through the vdom with a stub DOM, and asserts that it renders.
  - **Acceptance:** both fixtures fail on the pre-fix code (the out-of-scope bound and the missing import) and pass on the current code; `sh tests/run-all.sh` includes them.
  - Status (2026-11-14): partial. `tests/worker-smoke.mjs` now renders one frame with tile, decoration, mask (plus a hidden mask) and entity layers and fails on any render error. Parallax, collision and hud are not layer types in `utils/document-schema.js`, so they are not covered. The schema also omits `mask`, which the editor creates, so a mask layer draws but raises an `unknown-layer-type` warning on validation (R20-02). `tests/hud-designer-smoke.mjs` checks the defect class statically: dropping `useRef` from the vdom import makes it fail (verified). It does not mount `HudLayoutDesigner`, because the repo has no DOM (R20-03). The out-of-scope mask bound was not re-verified against pre-fix code. Checkbox left open.

- [x] **Task PR56.2 — Guard Verification Configs and Baselines Against Silent Overwrites (R19-05)** *(Medium)*
  - Done: `tests/typecheck-config.mjs` pins the include and exclude patterns, checkJs and skipLibCheck, and checks that every baseline entry is inside the checked scope and outside the vendor exclusion. Both config hashes are printed by the test and recorded in docs/verification.md. The original utils-only config was restored from the user's copy in revision 1546.
  - Current: `tests/typecheck.tsconfig.json` was overwritten during PR55.4 with a wider reconstruction. The original was restored from the user's copy in revision 1546; the wide scope moved to `tests/typecheck-wide.tsconfig.json`. No test had pinned the scope, so the overwrite went unnoticed.
  - Solution: add a Node test that pins the include and exclude patterns of both typecheck configs (`utils/` exact; the wide scope extends it with `editor/`, `export/` and the vendor exclusion) and the baseline files' scope, and fails on any silent change. Record both config hashes in `docs/verification.md`.
  - **Acceptance:** the test fails when an include or exclude pattern is removed; the recorded hash matches the file.

- [x] **Task PR56.3 — Burn Down the Editor and Export Type Errors (carries EO19-02)** *(Medium)*
  - Done this cycle: the wide baseline is 0 (was 62 in 23 groups; EO19-02's 73 was stale). The 62 errors were fixed by type-only JSDoc casts and typed defaults in `editor/` and `export/` (no runtime change). One `?build=` import in `export/exporter.js` carries a documented `@ts-expect-error`, because TypeScript cannot resolve query-suffixed specifiers. `strict` for `utils/` is a separate config, `tests/typecheck-strict.tsconfig.json`, with its own ratchet baseline `tests/typecheck-strict-baseline.json`. It started at 1187 errors in 133 groups and is at 518 in 59 groups after the file-by-file burn-down (`utils/` JSDoc, typed defaults, and arrow-parameter annotations in `editor/state.js`). The editor and export modules that `utils/` imports transitively are reduced in later tasks. Service worker bumped to v184 after the strict batch (v183 before; precached files changed; the typedef and strict-burn-down edits needed further bumps). `ENTITY_DEFS` is typed with an `EntityDef` typedef (`editor/entities-panel.js`) instead of `any[]`; `defaultProps` stays an open record because each family has its own keys.
  - Current: the wide baseline (`tests/typecheck-wide-baseline.json`) holds 62 errors in 23 groups in `editor/` and `export/`, down from 73. `utils/` has 0. The entityVerticalAlign ReferenceError (`editor/rendering-worker.js`, a real runtime bug) is fixed; the rest are type-only mismatches (no runtime effect found).
  - Solution: fix the errors file by file, starting with the largest groups, and lower `tests/typecheck-wide-baseline.json` after each file. Once the `editor/` and `export/` baseline is 0, turn on `strict` for `utils/` in a separate config.
  - **Acceptance:** each commit lowers the baseline and `node tests/typecheck.mjs` passes; no count rises.

## Phase 57 — Review Cycle 10 Remediation (from Review.md section 20)

- [x] **Task PR57.1 — Composite Each Mask Layer Once Per Frame (R20-01; EO20-01)** *(Medium)*
  - Done this cycle: the mask pass in the layer-order loop of `editor/rendering-worker.js` is the only one; the separate "Mask layers pass" was deleted. `tests/worker-smoke.mjs` counts `destination-in` assignments and asserts one per visible mask layer per frame (hidden masks excluded). Browser comparison of a mask project is tracked in PR57.8.
  - Current: `editor/rendering-worker.js` draws visible mask layers in the "Entities & Masks" loop (the R30.1 block, around line 1849) and again in the separate "Mask layers pass" (around line 1878). Both apply `destination-in` with the same bounds. A partly transparent mask is applied twice and its tile draws are doubled. Found by reading the code; not measured in a rendered frame.
  - Solution: keep one pass, in the layer-order loop, so mask order matches the rest of the frame. Delete the other. Add a `tests/worker-smoke.mjs` assertion that counts `destination-in` assignments: one per visible mask layer per frame.
  - **Acceptance:** the worker smoke test counts one composite per visible mask layer and passes. A before-and-after browser comparison of one mask project is tracked in PR57.8.

- [x] **Task PR57.2 — Make `mask` a Schema Layer Type (R20-02; EO20-02)** *(Medium)*
  - Done this cycle: `LAYER_TYPES` in `utils/document-schema.js` now includes `mask`, and the validator accepts it. `tests/document-schema.mjs` expects no issues for a level with tile, entity, decoration and mask layers (the old assertion that expected `unknown-layer-type` was replaced).
  - Current: the editor creates mask layers (`editor/layers.js` lines 39 and 73), `editor/state.js` normalizes them, and `editor/layer-export.js` exports them. `utils/document-schema.js` `LAYER_TYPES` lists only `tile`, `entity` and `decoration`. Running `validateDocumentSchema` on a level with one mask layer returns an `unknown-layer-type` warning (verified this cycle).
  - Solution: define the layer type list once, with `mask` included, and use it in the schema and in the editor's type checks. Add a test that validates a level with tile, entity, decoration and mask layers and expects no issues.
  - **Acceptance:** the validator returns no issues for a mask layer; the schema test passes; the saved shape of existing projects does not change.

- [x] **Task PR57.4 — Test the Real Single-Flight Helper, Not a Source Slice (R20-04; EO20-03)** *(Medium)*
  - Done this cycle: `tests/phase51-resources.mjs` imports `runExclusive` from `utils/dialogs.js`; the source slice for that helper was removed. The exporter wrapper check still reads source, because it is wiring that cannot be imported.
  - Current: `tests/phase51-resources.mjs` extracted `runExclusive` from source with `indexOf("/**")`. A JSDoc annotation added inside its signature during the strict type work made the slice end early, and the test failed with a SyntaxError. It was fixed by searching for a newline before the doc-comment opener, but the test still depends on source text.
  - Solution: import `runExclusive` from `utils/dialogs.js` directly, stubbing only the browser globals that the module touches at load. Keep source-text checks only for wiring that cannot be imported.
  - **Acceptance:** the test still passes after a JSDoc-only change to the signature of `runExclusive`, and it no longer slices source for that helper.

- [x] **Task PR57.5 — Separate Changelog Lines From Task Records and Derive the Counts (R20-05, R20-06; EO20-04)** *(Medium)*
  - Done this cycle: the 114 completed top-level entries that predated the Task format (Phase 14, Phase 20, Recently Completed) moved verbatim to [docs/changelog.md](docs/changelog.md). Raw `- [x]/[~]/[ ]` lines now equal the ledger total (489). `tests/task-ledger.mjs` fails on any other top-level checkbox and names the first one. The header's live-count sentence now points to the ledger.
  - Current: `grep -c '^- [x]' Tasks.md` returns 451, but `tests/task-ledger.mjs` reports 337 done Task records. The 114 extra lines are top-level changelog entries (for example "Pan tool added ..."). The header, the ledger and `docs/task-index.json` are kept by hand. One status change (PR56.1 from open to partial) broke `tests/task-index.mjs` until the index was edited by hand.
  - Solution: move changelog entries into a changelog section or file, so every top-level checkbox line is a Task record. Make `tests/task-ledger.mjs` the only source of the header counts. Have `tests/task-index.mjs` name the exact entry that disagrees.
  - **Acceptance:** the raw checkbox count equals the ledger total. `node tests/task-index.mjs` names the entry when an index item disagrees with Tasks.md.

- [ ] **Task PR57.6 — Decide the Strict Typecheck Baseline and Its Excluded-File Errors (R20-07)** *(Low)*
  - Current: `tests/typecheck-strict-baseline.json` still holds the older count of 156. The strict run now reports 3 errors, all in `utils/overworld-regression.js` (TS18046 at 20:38; TS2532 at 155:14 and 155:41). That file is a test file, and it was not edited in this cycle.
  - Solution: ask the owner whether the 3 errors should (a) be recorded in the baseline with a note, or (b) be excluded from the strict config as a test file. After the answer, run `node tests/typecheck.mjs --update` for strict only, then rerun the harness.
  - **Acceptance:** the baseline matches the owner's decision, the harness passes at the recorded count, and the decision is written to `docs/verification.md`.

- [x] **Task PR57.7 — Generate the Task Index From Tasks.md (EO20-05; carries PR55.9)** *(Low)*
  - Done this cycle: `node tests/task-ledger.mjs --write-index` rebuilds `openItems` and `partialItems` from Tasks.md, keeps each item's existing fields and priority from its header, and fails on a new item without owner, scope or next action. Run after this cycle's status changes; `tests/task-index.mjs` passes.
  - Current: `docs/task-index.json` `openItems` and `partialItems` are typed by hand and checked afterwards by `tests/task-index.mjs`.
  - Solution: add a `--write-index` mode to `tests/task-ledger.mjs` that builds the open and partial lists from Tasks.md, keeps each item's existing owner, scope and next action, and fails when a new item has none.
  - **Acceptance:** `node tests/task-ledger.mjs --write-index` followed by `node tests/task-index.mjs` passes with no hand edits.

- [ ] **Task PR57.8 — Browser-Check the HUD Default, Gem Sprite and Mask Changes (verification gap)** *(Medium)*
  - Current: the HUD defaults were consolidated into one constant in `editor/state.js`, and `hudLayoutPositions` now fills missing keys from defaults. Gem sprite names now default to `Stomper_Object_gems_gem-empty` and `Stomper_Object_gems_gem-taken`. Neither change has been checked in a browser. The mask pass change in PR57.1 also needs a visual check.
  - Solution: in the Build preview, open one project with no saved `hudConfig` and one with a saved partial `hudLayoutPositions`. Compare HUD placement, and the gem icons with `showGems` on, with the previous revision. Open one project with a semi-transparent mask layer and compare the frame before and after PR57.1.
  - **Acceptance:** each project shows the same HUD placement, gem sprites and mask result as before the change, or any difference is recorded and fixed.


## Phase 58 — Review Cycle 11 Remediation (from Review.md section 21)

- [x] **Task PR58.1 — Fail Fast on Service-Worker Cache Drift (R21-01; R22-05; EO21-01)** *(Medium)*
  - Current: `tests/run-all.sh` runs the cache check (`tests/sw-coverage.mjs`) last, after about 150 seconds of other suites, so a precached-file change is reported late.
  - Solution: run `sw-coverage.mjs` first in `tests/run-all.sh`, and print the exact bump command (`SW_AUTO_BUMP=1 node tests/sw-coverage.mjs`) at the top of the failure message.
  - **Acceptance:** a precached-file change fails the first step of the run, within a few seconds, and the message names the bump command.
  - **Done (Node):** `tests/run-all.sh` runs `tests/sw-coverage.mjs` before the other suites and prints `SW_AUTO_BUMP=1 node tests/sw-coverage.mjs` on failure. The failure path was verified by the passing order only; no deliberate cache drift was injected.

- [~] **Task PR58.2 — Drive Overworld and Level Normalization From the Schema (R21-02; EO21-02; carries OW27.1, PR34.10)** *(High)*
  - Review cycle 13 (R23-09): document-level and entity normalization still hand-written; the schema-driven repair covers the layer scalars only.
  - **Progress (2026-11-18):** scalar layer fields (visible, locked, solid, opacity, scroll speeds, infinite tiling, placementMode, name) are repaired by one schema rule, `repairLayerScalars` in `utils/document-schema.js`, called from `normalizeLayer`. `tests/schema-agreement.mjs` checks that repaired output passes `validateDocumentSchema` on both the level and the overworld, and that valid values are kept. Open: document-level fields (`normalizeDocument`: width, height, tileSize, bgColor, editor, overworld and level fields) and the entity repairs still use hand-written code.
  - Current: `DOCUMENT_SCHEMA` and `LAYER_SCHEMA` validate documents, but `normalizeDocument` and `normalizeLayer` in `editor/state.js` repair fields by hand.
  - Solution: write one repair step per schema field (default, clamp, alias), and have both normalizers call it. Keep the existing repairs as test cases.
  - **Acceptance:** for each schema field, a Node test shows that normalization and the validator agree, and the regular map and the overworld pass the same cases.

- [ ] **Task PR58.3 — Browser-Check Overworld Stamp, Undo and Diagnostics (R21-03; carries F27.1, OW27.5)** *(High)*
  - Current: the stamp tool, prefab brush and command log are covered in Node. No browser pass of stamp placement, undo or the per-command diagnostics output has been recorded.
  - Solution: in the Build preview on one overworld project, place a stamp, undo it, then run Diagnostics and read the Command log. Record the result in this task.
  - **Acceptance:** the stamp places and undoes once, the Command log shows the matching `OVERWORLD_*` entries, and no console errors appear. Any difference is recorded and fixed.

- [ ] **Task PR58.4 — Archive Completed Phase Bodies Out of Tasks.md (R21-04; EO21-03)** *(Medium)*
  - Review cycle 13 (R23-02): Tasks.md is about 3,740 lines; archive completed phase bodies.
  - Current: Tasks.md is about 3,650 lines and about 490 KB, and most of it is completed history.
  - Solution: move the bodies of fully completed phases into `docs/archive/` and leave a one-line pointer for each. Keep every open and partial task in Tasks.md. The ledger and index must still count the same.
  - **Acceptance:** `node tests/task-ledger.mjs` and `node tests/task-index.mjs` report the same counts before and after, and Tasks.md is under 1,000 lines.

- [x] **Task PR58.5 — Generate the Open-Findings List From the Index (R21-05; EO21-04)** *(Low)*
  - Current: Review.md has 21 sections, and the open findings are only recorded in the sections themselves.
  - Solution: add `node tests/task-ledger.mjs --open-findings`, which lists each finding in `docs/task-index.json` whose mapped task is still open or partial.
  - **Acceptance:** the command prints the open findings with their tasks, and the list is empty when every mapped task is done.
  - **Progress (2026-11-18):** `node tests/task-ledger.mjs --open-findings` prints each finding in `reviewMappings` whose task is open or partial (53 at the time) and the total. Done.

- [x] **Task PR58.6 — Split editor/state.js Along the Command Boundary (R21-06; carries PR55.3)** *(Medium)*
  - Review cycle 13 (R23-01): editor/state.js is still 2,721 lines; the split remains open.
  - Current: `editor/state.js` is 2723 lines. It holds the store, the command handlers, normalization, validation, HUD defaults and the commit log.
  - Solution: move the command handlers and the commit log into their own module, with `state.js` keeping the store and its exports. Keep all exports stable.
  - **Acceptance:** `editor/state.js` is under 1,500 lines, the full Node suite passes unchanged, and no import outside the editor changes.
  - **Status (2026-11-18):** Done (Node). `editor/state.js` is 1,180 lines (was 2,721). The commit log, command handlers, undo and redo moved to `editor/state-history.js`; normalization and validation to `editor/state-normalize.js`; partial and full snapshots to `editor/state-snapshot.js`. `state.js` keeps the store and its exports, and re-exports the moved public names, so no import outside the editor changes. The three new modules are in the `sw.js` precache (cache v198), and `docs/line-budgets.json` lowers the `state.js` ceiling to 1,180. Three source-text tests now read the module that holds the moved code (`overworld-contract`, `state-direct-writes`, `stomper-runtime`); no assertion was weakened.


## Phase 59 — Review Cycle 12 Remediation (from Review.md section 22)

- [x] **Task PR59.1 — Share One Pre-Decode Image Import Helper (R22-03; EO22-03; follow-up to PR35.2)** *(Medium)*
  - **Progress (2026-11-16):** `utils/budgeted-image.js` exports `checkImageBudget(file, otherSprites)`. The palette sheet swap, the overworld tileset import and the shell sprite import call it before any URL or decode. The module is in `sw.js` `LOCAL_ASSETS` (cache v194). `tests/budgeted-image.mjs` refuses over-budget headers and passes within-budget sheets; `tests/pre-decode-budget.mjs` checks each call site's order.
  - Current: the sprite-sheet swap in `editor/palette.js`, the overworld tileset import in `editor/overworld.js` and the sprite import in `editor/shell.js` each repeat the header read and budget check. The PR35.2 gap was found in two of the three copies.
  - Solution: add `utils/budgeted-image.js` exporting one `checkImageBudget(file, otherSprites)` that reads the header with `readImageDimensions` and calls `assertSpriteBudget`. Call it from the three import paths, add the module to `LOCAL_ASSETS` in `sw.js`, and bump the cache.
  - **Acceptance:** `tests/pre-decode-budget.mjs` checks that every import path calls the helper before any decode, and a Node test refuses an over-budget header without decoding it.

- [~] **Task PR59.2 — Remove or Justify blob: in the Script CSP (R22-02)** *(Medium)*
  - Review cycle 13 (R23-03): _headers still sends the CSP as report-only with unsafe-eval; enforcement waits for a browser CSP report run.
  - **Progress (2026-11-14):** `script-src` no longer lists `blob:` (`_headers`). `tests/security-headers.mjs` pins the new list and asserts that `blob:` is absent. Browser run: the Preview modal mounted its sandboxed iframe (`allow-scripts allow-popups allow-downloads`, no `allow-same-origin`) and the game ran; the console logged no CSP violations. Limit: the preview host served no CSP header (`content-security-policy` and `-report-only` were both null), so the browser run cannot show enforcement. Still open: a CSP report run on the published site.
  - Current: `_headers` still lists `blob:` in `script-src`, and its comment says the preview bootstrap uses blob scripts. The preview has been inline since the blob fix, and the render worker loads from a plain URL. `tests/security-headers.mjs` pins the `blob:` entry.
  - Solution: in a browser run (PR53.8), load the preview and an exported game with `blob:` removed from `script-src` and collect CSP reports. If there are none, drop `blob:`, correct the comment, and update the pinned list.
  - **Acceptance:** the browser run reports no CSP violation for the preview or the export, `tests/security-headers.mjs` pins the new list, and the comment matches the policy.

- [x] **Task PR59.3 — Regenerate or Remove docs/open-items.json (R22-06; EO22-02)** *(Low)*
  - **Progress (2026-11-16):** `docs/open-items.json` is now generated from the index by `node tests/task-ledger.mjs --write-index`, and `tests/task-index.mjs` fails when the copy differs from `openItems`.
  - Current: `docs/open-items.json` is a hand-copied list of open items. It has 43 entries and still lists PR35.8 as open after the index moved it to partial.
  - Solution: generate the file from `docs/task-index.json` inside `tests/task-index.mjs --write-index`, or delete it. The index stays the source of truth.
  - **Acceptance:** a Node check fails when `docs/open-items.json` differs from the index's `openItems`.

- [x] **Task PR59.4 — Regenerate the docs/task-audit.md Header From the Ledger (R22-07)** *(Low)*
  - **Progress (2026-11-16):** `tests/task-ledger.mjs` now compares the header's ledger counts with the computed ledger and fails when they differ; the header is updated to 345 done, 110 partial, 45 open.
  - Current: the `docs/task-audit.md` header says "2026-11-06" and "313 checked, 72 partial, 28 outstanding". Those counts are stale.
  - Solution: generate the counts line from the `node tests/task-ledger.mjs` output, or remove the counts from the header.
  - **Acceptance:** the header counts match `node tests/task-ledger.mjs` when the check runs.


## Phase 60 — Review Cycle 13 Remediation (from Review.md section 23)

- [x] **Task PR60.1 — One Shared Node Loader for the Editor State Tests (R23-04)** *(Medium)*
  - Current: 25 test files copy the same `fast-json-patch` stub and `localStorage` shim, and each loads `editor/state.js` by hand.
  - Solution: add `tests/helpers/load-editor-state.mjs` that registers the stub and exports the loaded `editor/state.js` and `utils/document-schema.js`. Move the suites that load the editor state to it.
  - **Acceptance:** `grep -l fast-json-patch tests/*.mjs` lists only the helper, and the migrated suites pass unchanged.
  - **Status (2026-11-18):** Done (Node). `tests/helpers/load-editor-state.mjs` exports `installEditorStubs({ jsonPatch, midi, yaml })`, `importRepo(path, options)` and the shared `storage` map. It registers the JSON-patch stub (`throw`, `noop` or `vendored`), the MIDI stub (`throw`, `buffer` or `controlled`), and the YAML stub only when asked. It also installs the localStorage shim. Stubs are process-wide, so a second call with different options fails. Deviation from the wording above: the helper does not import `editor/state.js` eagerly, because each suite must choose its stubs before that import. 25 suites migrated. Their inline copies, the vendored bundle loaders and the duplicate `storage` maps are gone; `map-zoom-persistence` keeps its own seeded store. Comments no longer name the package, so the grep lists only the helper. Full Node suite: 112 of 112 passed. `history-budget` takes about 90 s alone, close to the 120 s per-file limit in `tests/run-all.sh`.

- [x] **Task PR60.2 — Replace Source-Text Assertions With Behaviour Checks Where One Exists (R23-05)** *(Medium)*
  - Current: 31 of 111 Node suites read source files with `readFileSync`. Some assertions only prove that a string appears in a file.
  - Solution: for each source-text assertion, decide whether a behaviour check covers it. Replace the covered ones. Keep the rest as labelled contract tests (headers, the cache list, the build format).
  - **Acceptance:** each source-text assertion either has a behaviour check or a stated contract reason in its suite header.
  - **Status (2026-11-18):** Done (Node). All source-text assertions are either replaced by behaviour checks or carry a `// Source-text contract (PR60.2): <reason>` header. Replaced in this pass: `pixel-frog-draw-rect` (draw sizes now run the editor worker in a VM via `tests/helpers/worker-harness.mjs`; the export-set and renderer/engine wiring lines stay as labelled text) and `kenney-liquids` (palette, damage, cell counts, top and body tiles, frame choice and the editor worker draws now run in a VM; the HTML preview and exporter wiring stay as labelled text). `pixel-frog-saws` checks kit frame ids, which is behaviour, so it stays unlabelled. Measured earlier: 27 suites use `readFileSync`, 68 read files by any method. Full Node suite 112/112. Two gaps are left open and recorded here, not fixed: (1) the worker places a 0.9-tile arrow box on the cell's bottom edge, while the runtime centres it at the cell origin, which is a 0.1-tile difference in y; (2) the worker centres heads and the spiked ball on the 1-tile cell, while the runtime centres them on the entity box. The previous `kenney-liquids` version was compared line by line. Its text-only worker wiring checks (call site, cycle timing, worker liquid map) are covered by the VM draw runs; all of its HTML-preview, exporter, Platformer 1.1 and `kpp_` checks are kept.

- [x] **Task PR60.3 — Line Budget for Editor Modules (R23-06)** *(Medium)*
  - Current: six editor modules exceed 1,200 lines: `editor/state.js` 2,721, `editor/rendering-worker.js` 2,086, `editor/properties-panel.js` 1,997, `editor/canvas-editor.js` 1,537, `editor/entities-panel.js` 1,371, `editor/overworld.js` 1,322.
  - Solution: add a Node check with a per-file ceiling recorded in a file the check reads. A ceiling can only be lowered. Each split (PR58.6 for `state.js`) lowers its ceiling.
  - **Acceptance:** the check fails when a file grows past its recorded ceiling, and the ceilings are in the file the check reads.

  - **Status (2026-11-18):** Done (Node). `docs/line-budgets.json` records a ceiling for each of the six editor modules over 1,200 lines, set at its cycle-13 length. `tests/line-budget.mjs` fails when a budgeted file grows past its ceiling, when a ceiling sits above its baseline or more than 50 lines above the file, when a large editor module has no ceiling, or when a budgeted file is missing. Its self-test covers each rule. `editor/state.js` is the one with a split task (PR58.6), which must lower its ceiling when it lands.
- [x] **Task PR60.4 — Archive Closed Review Cycles Out of Review.md (R23-07)** *(Low)*
  - Current: `Review.md` is about 1,600 lines and 158 KB, across 13 cycles.
  - Solution: move cycles 1 to 10 to `docs/archive/review-cycles-1-10.md`, leave a one-line pointer for each, and update `tests/task-index.mjs` so every finding ID cited in the index resolves in `Review.md` or the archive.
  - **Acceptance:** `node tests/task-index.mjs` passes, and `Review.md` is under 800 lines.
  - **Progress/Status (2026-11-18):** Done (Node). Sections 1–20 of Review.md (the pre-cycle audits and cycles 2–10) moved verbatim to docs/archive/review-cycles-1-10.md. Each heading stays in Review.md with a one-line pointer, so existing Review.md#… anchors still resolve. Review.md is now 290 lines. tests/task-index.mjs reads both files, so R16–R20 IDs still resolve. Sections 1–9 predate the numbered cycles; they are archived with sections 10–20 because they cover the same earliest audits.

- [x] **Task PR60.5 — Ratchet the Strict Typecheck Baseline in editor/state.js (R23-08)** *(Medium)*
  - Current: `tests/typecheck-strict-baseline.json` records 57 errors for `editor/state.js` (32 are TS7053 and TS2783), and 25 for `utils/assets.js`. Nothing lowers the baseline when an error is fixed.
  - Solution: fix the TS7053 and TS2783 entries in `editor/state.js` first. Lower the recorded count in the same change, and have the check fail when the recorded count is higher than the real count.
  - **Acceptance:** the `editor/state.js` baseline is under 25 and the typecheck check passes.
  - **Status (2026-11-18):** Done (Node). The TS7053 and TS2783 entries in `editor/state.js` are gone from the strict baseline, which now records only the three real `utils/overworld-regression.js` errors. `utils/budgeted-image.js` narrows `file.name` with `'name' in file`, which clears its TS2339 regression. `tests/typecheck.mjs` fails when a recorded count is above the real count, and `--lower` lowers counts without accepting new errors.

## Phase 61 — Lua and Rust Parity Against the JS Modular Games (review of export runtimes)

Scope: the JS modular engine (`export/templates/engine*.js.tpl`) is the reference. The Lua exporter is `export/lua-*.js`; the Rust runtime is the string in `export/rust-export.js`. These tasks track gaps that are not yet in PR36.2, PR45.4, PR47.1, PR48.1–PR50.1, PR53.7 or PR55.6. Each names the task that already carries any overlap.

- [x] **Task PR61.1 — Lua Player Physics From characterConfigs** *(High)*
  - Current: `export/lua-entities.js` hard-codes `local SPEED = 120` and `local JUMP_FORCE = -380`. The JS engine (`engine-player.js.tpl`) reads `characterConfigs` by tile-ID prefix with defaults walkSpeed 200 and jumpForce -420, and the Rust runtime reads the same values. A level that sets a character's speed or jump plays differently in Lua.
  - Solution: emit `characterConfigs` into the Lua map data, look up the player's prefix the way `engine._getEntityPrefix` does, and fall back to the JS defaults. Scale by tileSize / 32 as the JS and Rust runtimes do.
  - **Acceptance:** a Node contract test shows the Lua output contains the characterConfigs lookup and the 200/-420 defaults, and a native run of one fixture level with a custom walkSpeed and jumpForce matches the JS engine's reported speed and jump height.
  - **Status (2026-11-18):** Partial (Node and Lua 5.5). The one-frame landing lag from PR61.6 is fixed: `Physics.resolveVertical` in `export/lua-world.js` compared against `bot * ts - EPSILON`, which pushed the feet into the air row, so the Lua landed a frame late. It now tests `feet >= surface - EPSILON`, as the HTML does. `buildLuaEntities` emits `CHARACTER_CONFIGS` and `CHARACTER_PREFIXES`. The player reads `cfg.walkSpeed`, `cfg.jumpForce` and `cfg.gravityScale` through the same prefix lookup as `_getEntityPrefix`, with 200 / -420 / 1 defaults. The `SPEED` and `JUMP_FORCE` constants are gone. `export/exporter.js` spreads `mapData` into `luaMapData`, so the keys reach the generator. `tests/lua-player-config.mjs` checks the generated text. Done (2026-11-18): the headless LÖVE run. The fixtures `player-walk-config` and `player-jump-config` run in LÖVE 11.3 (LuaJIT) through `tests/state-fixtures-love.mjs` and match the HTML engine frame by frame. The Lua Stomper reads the player's own config through `characterConfig` (walk, jump, resistance, `dashSpeed`, `stompSpeed`, `blastForce`, `wallJumpSpeed`, with the JS defaults); `tests/lua-stomper-modes.py` passes (22 checks).

- [x] **Task PR61.2 — Name Every Subtype the Lua and Rust Exports Drop** *(High)*
  - Current: export validation (`utils/export-validation.js`) warns about custom scripts and overworld review for Lua and Rust, but not about entity subtypes. These subtypes are handled in the JS templates and have no Lua or Rust handler: lever, bomb, spiny, clyde, track_saw, hill_bully, slime_block, snail, slime_wall and slime_ceiling, locked_door, small_door, paired_door, bonus_door, sign_exit, invisible_warp, invisible_paired_warp, lava_fireball, pop_up_spikes and kenney16_blocker. The exporter drops them without a warning. `EXPORT_LIMITATIONS.md` for Rust covers only the broad categories.
  - Solution: build one list of supported subtypes for each target from the same source as the handlers. For each level entity whose subtype is not on the target's list, add a warning with a code such as `lua-subtype-unsupported` or `rust-subtype-unsupported` that names the subtype and the entity's level. Generate the per-target list in `EXPORT_LIMITATIONS.md` from the same data.
  - **Acceptance:** a Node test exports a level that contains each listed subtype and checks that each one gets a named warning for Lua and Rust. The list in `EXPORT_LIMITATIONS.md` matches the warnings.
  - **Completion (continuation):** `collectExportSubtypeIssues` in `utils/export-subtypes.js` is now the common source for preflight and the generated limitations table in `export/limitations.js`. Lua packages now include `EXPORT_LIMITATIONS.md`; Rust and WASM packages retain their runtime-wide caveats and append the same per-level diagnostics. Repeated entities share a row within a level, but the same subtype in a second level is no longer silently omitted. Partial support has family-specific reasons (enemy movement is not described as a missing door camera). Authored labels are escaped in Markdown. `tests/export-limitations.mjs` exercises all 24 currently listed Lua names, all 3 prefixes, and 13 previously ported names across two levels, the Rust/WASM package builders and Lua report builder, de-duplication, empty reports and non-mutation. This closes the named-warning/report task, not gameplay parity; PR61.3, PR61.5–PR61.8 remain separate.
  - **Status (2026-11-18):** Partial (Node). `utils/export-subtypes.js` lists the subtypes the Lua export drops: 37 names and 3 prefixes, of which `locked_door`, `small_door`, `paired_door` and `invisible_paired_warp` are partial (`LUA_PARTIAL_SUBTYPES`: implemented in Lua, still warned about for the unported exit path or camera recentre), derived from the HTML dispatch literals and checked against `export/lua-*.js`. `utils/export-validation.js` emits `lua-subtype-unsupported` for those names, and `rust-subtype-unsupported` and `wasm-subtype-unsupported` for every entity subtype, once per subtype. `tests/export-subtype-support.mjs` checks the warnings and checks the list in both directions against the sources. Not done: `EXPORT_LIMITATIONS.md` in `export/rust-export.js` is still static text and is not generated from the list. The Rust runtime has no entity handling, so every subtype warns there. The list is a name check, not a per-entity behaviour check.

- [~] **Task PR61.3 — Lua Doors, Exit Signs and Warps (carries PR53.7)** *(Medium)*
  - Current: `export/lua-*.js` has no handler for locked_door, small_door, paired_door, bonus_door, sign_exit, invisible_warp or invisible_paired_warp. The JS engine (`engine-collisions.js.tpl`) handles all of them, and the warp handlers load another level or move the player to a paired entity.
  - Solution: port door gating (locked and small doors open on key or item, paired doors open with their partner, bonus doors open on a bonus condition), the sign exit, and the warp handlers into `lua-entities.js`. Use the same props as the JS engine. Warps that need a level change must go through the Lua level loader.
  - **Acceptance:** a headless state fixture (PR61.6) covers each door and warp. Each fixture produces the same open, closed, warp-target and player-position result as the JS engine.
  - **Status (2026-11-18):** Partial (Node and Lua 5.5), third slice. Ported: `bonus_door` and `sign_exit` triggers, the kenney16 flag hitbox (`goalHitbox`), the tile goal lookup (`tileGoalAt`, falling back when no goalpost overlaps), the flag raise timer and its ready exit (checked over every goalpost, as JS `flagReady` does), and the paired-door camera snap (`camera = player - view/2`). `recordLevelExit` sets `Entities.levelExit`; `markLevelCleared` is the only level-exit hook, and no level switch runs. Fixtures now compare the exit (`exit`) and camera (`camX`/`camY`) per frame: `bonus-door-exit`, `sign-exit-centre`, `kenney16-flag-raise` (flag exits 1.28 s after first touch, frame 138), and `paired-door-action` checks the snap. The runner's view is the export's `getExportResolution` world size, the same view the Lua export uses. Lua also now fires an opened `small_door` and `locked_door` on overlap, as JS does. Twelve fixtures pass on HTML and Lua. Still not ported (`invisible_warp` with `targetLevelId` is now ported, see the fourth slice): the level exit path (switchLevel, overworld, cutscenes), and handheld and Kenney16 crouch in the crouch guard (only `player_stomper` is guarded). Lua's door branch picks the first overlapping goalpost only, while JS `overlappingGoal` also considers the tile goal. Headless LÖVE not run.
  - **Status (2026-11-18), fourth slice:** `invisible_warp` with `targetLevelId` is ported and checked. Lua `checkPairedWarps` requests the target level on the first overlap, and `Entities.requestLevel` keeps the first request in a frame, as the JS `return` after `switchLevel` does. Level switches run after the update in `lua-world.js` (`applyPendingLevel`). The fixture `tests/state-fixtures/invisible-warp-level.json` walks onto a warp to `level-2` at frame 79 (checked exactly), and a second warp to `level-3` is never reached in the first request. The state fixture runners now record the requested level per frame (`level`, JS `switchLevel` stub and Lua `Entities.pendingLevelId`), and `state-fixtures.py` compares it every frame. Also checked and matching JS, with no change: `invisible_paired_warp` (`paired-warp`) and the goal lookup order (goalposts first, then the tile goal). Still not ported, so PR61.3 stays partial: the overworld return, the next-level-by-index policy, finish and the level cutscene (the JS exit path beyond `switchLevel`), and handheld and Kenney16 crouch in the crouch guard (JS `crouchHeld` also stops walking and blocks jumps and paired-door entry for those players; Lua guards only `player_stomper`). That crouch port changes the walk and ladder paths, so it needs its own fixtures. It is also blocked on ladders: Lua has no `climbable` or chain detection in the player code (`grep climbable export/lua-entities.js` is empty), so the JS `!onLadder && !onHChain` part of `crouchHeld` cannot be matched yet. Porting the guard alone would block jumps on ladders. Headless LÖVE not run.
  - Earlier slice. Action-key paired doors (`handlePairedDoor` on the action key, with `_lastGoalId` debounce), jump-key paired doors (R141 with `_jumpLocked`, R140 release) and `invisible_paired_warp` are in `lua-entities.js` with fixtures `paired-door-action`, `paired-door-jump` and `paired-warp`. Not ported in this slice: the camera recentre on paired doors (the Lua `camera` is not touched), the tile goal lookup (`getGoalTileAtPlayer`), the kenney16 flag hitbox, `bonus_door`, `sign_exit`, `invisible_warp` with `targetLevelId`, and the level exit. Known gap in the crouch guard: JS `crouchHeld` also covers handheld and Kenney16 players, which Lua does not port. First slice: `export/lua-entities.js` now sets `Entities.flags['key_<color>']` on key pickup (colour from `props.key_color`, then the subtype's second segment, then blue). A locked door opens on touch when its `keyColor` key is held, and the key is used up. A small door opens on touch. The runner and harness check per-door `doors` state each frame. Fixtures: `door-key-gating.json` and `door-no-key.json`. Not done (see the second slice above): `bonus_door`, `sign_exit`, `invisible_warp` with `targetLevelId`. The level exit path (`markLevelCleared`, `switchLevel`, overworld, finish game) is not ported. In JS an opened door is an exit on the next overlapping frame, so both runners stub that path as a no-op, and the Lua side does not reproduce it. Kenney key tiles (`Key` → `key_yellow`) are not checked. Headless LÖVE not run.

- [x] **Task PR61.4 — Lua Enemy and Hazard Families (carries PR45.4, PR47.1)** *(Medium)*
  - Current: complete for the PR61.4 enemy/hazard families. Native family movement, state, contact damage, segmented rule cells, star interactions, solid-entity/one-way collision, and segmented presentation now have headless JS/Lua comparisons. See the completion note; the dated slices below preserve the implementation history, not current gaps.
  - Solution: port one family at a time, in the order patrol walkers (spiny, snail, slime), then tracked and hopping enemies (clyde, track_saw, hill_bully), then timed hazards (pop_up_spikes, lava_fireball). Keep each family's constants and speeds from the JS template.
  - **Acceptance:** each family has one headless fixture (PR61.6) that checks its position, state and damage against the JS engine after a fixed number of frames.
  - **Completion (2026-11-18):** acceptance met. `tests/enemy-family-trace.py` runs 37 fixtures / 8,550 frames against the actual JS `updateEnemies` and `checkPlayerEnemyCollisions`, comparing position, velocity, height, direction, rotation, grounded/alive/stun/face state and real contact damage frame by frame. Every named family is represented, including both pokers, spiny, normal/wall/ceiling slimes and snails, rope riders, bully and timed hazards; frog now has an explicit shared-jumper fixture. Obstacle coverage includes landings, a floor-height solid wall, upward and downward one-way travel, tile pass-through, 16px tiles, compressed springs, switches, carry exemptions and entity-supported patrol edges. `tests/enemy-family-parity.py`: 360 actual contact/attack scenarios, all nine attack columns for segmented families, custom rule/damage overrides, star immunity, independent inset-hitbox probes, counted three-hit overrides, drops and kill score. `tests/segmented-draw-parity.py`: 384 poses compare actual JS/Lua tile and clip draw commands, including body sway, face selection, partial poker emergence and death faces. Authored poker death timers and one-drop-only retirement are covered; Clyde and bomb victims use the same drop/death infrastructure without awarding player kill score. New logic is separated into `export/lua-enemy-families.js` and `export/lua-enemy-lifecycle.js`; gameplay and tests share `Entities.updateEnemy`, collision and contact functions. The family suites also pass with minified export files under LuaJIT 2.1. `tests/physics-step-cap.py` checks the unchanged 100-step cap and analytic displacement/query counts. `kenney16_blocker` and `slime_block` are removed from unsupported/partial warnings; unrelated Stomper and fire-slime movement remain honestly partial. Re-run the 37-suite gate with `uv run --no-project --with lupa python tests/pr61-4.py`. Verification details and limits: [PR61.4 verification](docs/pr61-4-verification.md). This closes PR61.4 only; PR61.2 player health/state parity, PR61.3 remaining flow/item work and the other PR61 tasks are not implicitly closed.
  - **Generic patrol (ported, verified):** the Lua generic patrol now keeps ground grip (`applyGroundGrip`, mirroring `engine-enemies.js.tpl` ~1101 to 1125) and reverses at the world edge with the JS wall-hit rule (`physics-core.js.tpl` line 155, `direction` and `vx` flipped, state kept). `tests/patrol-parity.py` runs `tests/patrol-fixtures/ledge-turn.json` under lupa against the JS engine and checks x, y, direction and state per frame (0 failing). Known gap: `hasGroundSupportAt` in Lua counts tile solids only, not enemy or obstacle supports. The bomb fixtures still pin enemies to their spawn, because the blast is compared, not walking; unpinned, the enemies move and the two runs differ.
  - **Status (2026-11-18):** Partial (Node and Lua 5.5), second slice. Ported in `export/lua-entities.js`: `hill_bully` (`updateHillBully`, mirrors `_updateHillBully` in `engine-enemies.js.tpl`: 8-tile horizontal chase, edge reversal, height growth under the player, contact hazard). Its fixture is `tests/walker-fixtures/hill-bully.json` (chase, edge block at a hole, a stacked bully under a ledge, and an out-of-range idle bully), checked for x, y, direction, rotation and height per frame by `tests/walker-parity.py`. It is removed from `LUA_UNSUPPORTED_SUBTYPES`. Known: the edge-blocked bully flips direction every frame, as the JS N24 rule does. First slice: the wall and ceiling walkers (`slime_wall`, `slime_ceiling`, `snail_wall`, `snail_ceiling`; `updateWallWalker`/`updateCeilingWalker` mirror `_updateWallWalker`/`_updateCeilingWalker`) and spiny as a contact hazard (`CONTACT_HAZARD_ENEMIES`, it hurts on touch and cannot be stomped, as JS `isContactHazard`). Verified: `tests/walker-parity.py` runs `tests/walker-fixtures/*.json` (slime-wall, slime-ceiling, snail-wall, snail-ceiling) under lupa against the JS engine and checks x, y, direction and rotation per frame (0 failing). `tests/lua-spiny-contact.py` checks that a spiny touch hurts without a stomp (a targeted check, not a JS-parity fixture). Third slice: `clyde` (`updateClyde`, `followRope`, `killVictimsOnContact` in `export/lua-entities.js`; JS `_updateClyde`, `_followRope`, `_killVictimsOnContact` in `engine-enemies.js.tpl`). Rope data was already exported (`luaLayerRecords` keeps layer `data`), so the earlier rope blocker was wrong; `Map.getRopeTileAt` in `export/lua-world.js` looks up rope tiles without the visibility test that `getTileLayerFlags` applies. Fixture `tests/walker-fixtures/clyde.json` covers a vertical rope with flips at both ends, a horizontal rope (`rope-middle-rot90`), an off-rope idle, a victim kill, a non-victim overlap, and a `requiresWater` victim. `tests/walker-parity.py` pins victims to their fixture position in Lua each frame, as the JS harness never updates them, and compares alive state for all enemies (0 failing). Known gap, not Clyde-specific: Lua `defeatEnemy` has no drop, no `_dying` death state and no `deathTileId` path, which the JS `markEnemyDead` and `_spawnDrop` do; the fixture uses drop-free victims. Clyde is removed from `LUA_UNSUPPORTED_SUBTYPES`. Fourth slice: `track_saw`. The JS runtime moves track saws (editor `obstacle`) into the enemy list with `isTrackSaw` (`engine-level.js.tpl`), and runs them through the same `_updateClyde` as Clyde, so Lua does too: `Entities.load`'s obstacle pass flags them, the enemy loop includes them, and `updateClyde` handles them. Track saws are contact hazards (`CONTACT_HAZARD_ENEMIES`). Fixture `tests/walker-fixtures/track-saw.json` covers a vertical and a horizontal rope, a reversal at each end, a leftward saw with no speed prop (JS fallback 3), an off-rope saw, a goomba victim kill and a non-victim overlap. `tests/walker-parity.py` and `tests/walker-parity.mjs` pass (7 fixtures, 0 failing). Removed from `LUA_UNSUPPORTED_SUBTYPES`. Not ported: `slime_block`, `kenney16_blocker`. Not verified: walker contact damage is not compared with JS, and spiny has no JS-parity fixture.

  - **Status (2026-11-18), fifth slice:** Timed hazards `pop_up_spikes` and `lava_fireball`, ported in `export/lua-entities.js` (`updatePopUpSpikes`, `updateLavaFireball`, `dropDirection`; origins set in `Entities.buildLevel`). They are editor obstacles that run as enemies, flagged `isHazardEnemy` at load so the enemy loop and animation clock reach them. Both are always-deadly contact hazards: added to `CONTACT_HAZARD_ENEMIES`, so the player cannot stomp them (JS `engine-collisions.js.tpl` treats them as deadly on contact). Removed from `LUA_UNSUPPORTED_SUBTYPES` (`utils/export-subtypes.js`). Fixtures (PR61.6): `tests/hazard-fixtures/pop-up-spikes.json` (retracts and re-extends as the player walks away), `lava-fireball.json` (one jump, then stuck; loops since PR62.3), and `lava-fireball-jump-2.json` / `lava-fireball-jump-5.json` (loop with a set jump distance), and `spikes-fixed.json` (Kenney `spikes-small` stays fixed). `tests/hazard-parity.py` runs them against the JS `updateEnemies` under lupa and checks x, y, state, pop-up amount and damage per frame: 3 fixtures, 0 failing. The patrol and walker suites still pass. Known, mirrored from JS at the time: `lava_fireball` stayed in `'jump'` after one leap. Resolved by PR62.2 (JS) and PR62.3 (Lua): the fireball now rises `props.jumpDistance` tiles, returns to its origin and loops. Not verified: damage is an overlap check in the fixture; the Lua contact path (`CONTACT_HAZARD_ENEMIES`) is not run under the fixture's player, and `brick_fireball` is still unported.

  - **Status (2026-11-18), sixth check (no code change):** Re-ran the enemy suites: `tests/walker-parity.py` (7 fixtures), `tests/hazard-parity.py` (5) and `tests/patrol-parity.py` (1) all pass under lupa. Still missing in Lua: the segmented enemy family (`kenney16_blocker`, `kenney16_hill_poker`, `kenney16_red_hot_poker`, `SEGMENTED_ENEMY_SUBTYPES` in `engine-rules.js.tpl`). Lua has no segment setup (`engine-level.js.tpl` ~70: `_segments`, `_full`, `_baseY`), no `updateSegmentedEnemy` (blocker walk to a stand-off two tiles from `nearestBlockerTarget`, which picks the nearest goalpost or uncollected item; pop and sink for the pokers) and no segmented hit rules (`segmentedEnemyDefeated` in `engine-interactions.js.tpl`). `slime_block` also needs its seeded idle timer (JS uses `Math.random() * 2` in `engine-enemies.js.tpl` ~1044). Next step: port the blocker movement with a parity fixture. The walker harness (`tests/walker-parity.mjs`) would need the JS `resolveCollisions` (`engine-player.js.tpl` ~552), so it needs a small harness extension first.
  - **Status (2026-11-18), blocker slice:** `kenney16_blocker` walk ported in `export/lua-entities.js`: segment setup (`_segments` clamped 1 to 4, `_full`, `_baseY`, height and base kept on the floor), `nearestBlockerTarget` (goalposts first, then uncollected items, nearest centre wins), and `updateBlocker` (stand-off two tiles from the target, `props.speed` default 0.35, gravity, `Physics.update`). Its fixture is `tests/blocker-fixtures/blocker-walk.json` (600 frames, flat floor, goal flag), checked by `tests/blocker-parity.py` against `tests/blocker-parity.mjs` (JS through the real `resolveCollisions`) frame by frame and against an analytic `expect` block: 1 fixture, 0 failing. Finding: the JS blocker moves `x` twice per frame (an explicit `vx*dt` plus `PhysicsCore.update`'s `ent.x += vx*sdt`), so its effective speed is 42 px/s, not the authored 21 px/s. The Lua port matches this. `kenney16_blocker` stays in `LUA_UNSUPPORTED_SUBTYPES` (so export warns) and in `LUA_PARTIAL_SUBTYPES`. Still missing: stun, angry and face states; hit rules (`segmentedEnemyDefeated`); one-way platforms and solid obstacles in the blocker's collision (Lua uses tile solids only); `kenney16_hill_poker` and `kenney16_red_hot_poker`; `slime_block` (its idle timer uses `Math.random`, so it needs a seeded RNG on both sides first). Verified in the same pass: walker, hazard, patrol, state-fixture (Node and lupa), lua-stomper-modes and export-subtype-support suites all pass, ledger EXIT=0.

  - **Status (2026-11-18), blocker stun and hit slice:** the Lua contact and stomper paths now apply the JS sheet verdicts for `_segments` enemies: `stomp_above` dazes (`stunSegment`, 1.25 s, holds still, then resumes), a side spin or collateral with verdict `none` leaves the blocker alive and sets the angry timer to 0.8 s, and a stunned blocker does no contact damage. `stomperCollateral` now routes through the verdict, so a blocker next to a landing is no longer defeated. `stomperAttack` and `stomperCollateral` are exported as test seams. `tests/blocker-stun-parity.py` runs the real loader and attack functions: 13 checks, 0 failing. Findings: (1) in the JS rule table every non-star verdict for `kenney16_blocker` is `none` or `daze`, so the blocker can only be defeated by star, and the Lua has no star path (`starTime` absent). The three-hit defeat count is therefore unreachable for this subtype in both engines, and no check exercises it. (2) JS does not dedupe enemies per attack, so a spin re-dazes an overlapping blocker each frame; Lua does the same on purpose. Remaining gaps: star path, the blocker's solid-obstacle and one-way collision (Lua uses tile solids only), `slime_block` (needs a seeded idle timer), and the pokers.
  - **Status (2026-11-18), poker and slime slice:** (1) Pokers: `kenney16_hill_poker` and `kenney16_red_hot_poker` ported as segmented enemies in `export/lua-entities.js` (`POKER_CYCLE = 3.6`, `pokerRise`, `updatePoker`). The JS cycle (`engine-enemies.js.tpl` `updateSegmentedEnemy`) rises on breakpoints 1.0, 1.4, 3.2 and 3.6 s, and the stun and angry timers run before the cycle in both engines. `tests/poker-parity.py` runs 9 checks, 0 failing. `tests/blocker-fixtures/poker-cycle.json` runs both pokers through 330 frames in `tests/blocker-parity.py` against the analytic height `poker_height((frame+1)/60, full)`. (2) `slime_block` idle and leap ported (`updateJumper`, dispatched on `props.pattern == 'jump'`). The JS rule for a grounded jumper is: idle for `Math.random() * 2.0` s, then leap with `vy = -6.5 tiles/s` and `vx = direction * speed * 1.8`. Lua reads the same draw from the test seam `Entities.slimeRoll` (nil uses `math.random`). `tests/jumper-parity.py` runs two fixtures (1.0 s idle leaps on frame 62; 0.5 s idle leaps on frame 33 because 0.5 s is not exact at 60 Hz) against the JS engine frame by frame. `frog` shares the JS branch but is out of scope here. `slime_block` is listed as partial in `utils/export-subtypes.js`. (3) Found and fixed: the Lua main-loop walker speed (`local spd`) lacked the `physicsScale` factor the JS applies, so every walker was wrong at tile sizes other than 32. The existing walker, hazard, patrol and blocker fixtures all use tile 32, so they still pass. (4) Still open for PR61.4: the star path (now ported, see the star power-up bullet below), the solid-obstacle and one-way collision for segmented enemies and jumpers (Lua uses tile solids only), contact and stomp for slimes, and Lua `_face` on blockers and pokers (presentation only).
  - **Status (2026-11-18), star power-up slice:** the star is now a real Lua power-up, not a helper. `export/lua-entities.js` gives the player `starTime = 0` and sets it on pickup (`props.duration`, default 10 s, and 0 falls back to 10, as JS `item.props?.duration || 10`). The timer counts down by real time each frame and is active while above 0 (JS `runFrame`). While starred, contact defeats any enemy whose star verdict is `defeat` (the `'*'` enemy row, or its own row, from `engine-rules.js.tpl`); star-immune enemies (`isStarImmune`: indestructible spikes including `spiny`, track saw, blynken, wynken, steppable_block, nod) are skipped, and contact never hurts. A stomper's top landing still bounces off enemies that the star does not defeat (JS `stomperEnemyContact` branch). In `stomperAttack`, a star turns a `'none'` cell into `'defeat'` when the star row defeats (JS `interactionEnemyVerdict(starActive)`), and a star defeat counts no segment hit (JS `segmentedEnemyDefeated`). `isIndestructibleSpike` now matches JS fully (adds the `INDESTRUCTIBLE_SPIKE_SUBTYPES` set and the `tileId` check), which also changes the bomb blast to skip `spiny` as in JS. `tests/star-parity.py` runs 18 checks, 0 failing (pickup and duration, timer at frames 29 and 31, contact kill and no hurt, star-immune spiny, walker, top landing on a blocker, spin on a blocker in one hit, and the no-star controls). The expected values come from the JS rule rows and the timer arithmetic, not from a JS trace, so the star is checked against the JS source rather than a JS run. Regression: blocker-parity, blocker-stun-parity, poker-parity, jumper-parity, lua-stomper-modes, hazard-parity, walker-parity, patrol-parity, state-fixtures, lua-levers all green. Still open for PR61.4: the solid-obstacle and one-way collision for segmented enemies and jumpers, contact and stomp for slimes (the star path is done), the poker rule rows beyond `power_stomp` and `stomp_above`, poker contact damage, Lua `_face` on blockers and pokers (presentation only), and the frog jump branch scope (`props.pattern == 'jump'` also matches frog in Lua; JS shares it, so it is in step, but no frog fixture exists).

- [x] **Task PR61.5 — Lua Lever and Mouse Bomb** *(Medium)*
  - Current: lever (JS: `engine-collisions.js.tpl` line 47) and the mouse-laid bomb (`engine-enemies.js.tpl`, `mouse` with `props.laysBomb`) have no Lua handler. The Lua mouse handler lays no bomb.
  - Solution: port the lever's toggle of linked switch-controlled blocks, and the bomb's 1-second fuse, screen shake and area damage with its configurable drop.
  - **Acceptance:** a headless fixture toggles a lever and detonates a bomb, and the blocks and damaged entities match the JS engine.
  - **Completion (continuation):** acceptance met by actual runtime-stage comparisons, not only source-derived expectations. `tests/control-parity.py` runs 61 scenarios / 436 interaction steps against HTML `checkObstacleCollisions` and the same Lua dispatch used by `Entities.update`. It covers all built-in/control skins, custom art, missing/empty ids, lever cycles including duplicate/empty position lists, held-action locks, overlapping controls, conveyor turns at 16/32/64px, and rotation triggers. `tests/control-bomb-parity.py` runs 24 combined scenarios / 144 steps: a lever and custom switch fire, switch blocks toggle, then a bomb detonates; damaged entities, protected blocks, drops (including tile/position/velocity), custom sounds, sprite retirement and shake match HTML. Lua uses the inset player damage box, honours authored enemy/block sound slots and crate contents/Items & Drops overrides, preserves protected Kenney blocks, and clears live bombs and shake at level/restart boundaries. Control and blast logic is split into `export/lua-controls.js` and `export/lua-bombs.js`. Both suites also pass with the minified generated export under LuaJIT 2.1. The existing mouse-lay, bomb-blast, player-input, switch-block solidity and shared rotation/conveyor fixtures remain in the regression gate. Preflight now validates custom control frame references. Lever is removed from unsupported/partial warnings. Evidence and explicit limits: [PR61.5 verification](docs/pr61-5-verification.md). Actor movement, the browser ZIP orchestrator, particles, native Rust and a real LÖVE binary are not claimed by the new component tests; PR61.3/PR61.6–PR61.8 retain their separate gaps.
  - **Status (2026-11-18):** Partial (Node and Lua 5.5). Bomb blast, mouse-laid bombs, player bomb input and Kenney16 bombs are ported (see the Kenney16 note below). Ported in `export/lua-entities.js`: `Entities.placeBomb`, `updateBombs` (3 s fuse, 0.3 s shake, blast box `ts*3` centred on the bomb, damage to the player through the same hurt as contact damage, enemy kills except mouse, `yellow_block_ladder` and spikes, breaks of generic and Kenney breakable blocks in the `ts*2` box). Verified: `tests/bomb-blast-parity.py` runs `tests/bomb-fixtures/*.json` (blast-kills-and-breaks, blast-hurts-player, blast-spares-invincible-player) under lupa and matches `tests/bomb-blast-parity.mjs` (the JS blast) on the player hit, enemies alive and blocks destroyed (0 failing). Enemies are pinned to spawn in the Lua run, so the fixture compares the blast, not enemy walking or falling. Mouse-laid bomb (2026-11-18): `Entities.update` lays a bomb every 3 s at the mouse's feet, with fuse `props.bombDelay` (default 1.0 s), in the enemy patrol branch of `export/lua-entities.js`. `tests/mouse-bomb-parity.py` runs `tests/mouse-bomb-fixtures/*.json` (mouse-lays-bombs, mouse-default-fuse) under lupa against the JS mouse branch (`tests/mouse-bomb-parity.mjs`) and matches the mouse position, bomb count per frame, lay frames (181, 362) and each bomb's position and fuse: 2 fixtures, 0 failing. Player bomb input (2026-11-18): `Entities.updatePlayerBombs` in `export/lua-entities.js` ports `engine-collisions.js.tpl`. Hold action + down while grounded and nearly still for 0.5 s to set a bomb at the feet (once per hold, fuse 3 s); hold action + jump over a live bomb to pick it up. `tests/bomb-input-parity.py` runs `tests/bomb-input-fixtures/*.json` (place-and-pick-up, pick-up-overlapping-bomb) against `tests/bomb-input-parity.mjs` and matches the player's x, y, vy, grounded and bomb count per frame: 2 fixtures, 0 failing. The check found a Lua-only divergence, now fixed: plain players ground-pounded when holding down in the air (`vy = 500`, roll state). The JS ground-pound is stomper-only (`engine-stomper.js.tpl`), so the plain player now just falls. Kenney16 bomb and sound ids (2026-11-18, closed): Lua item pickup counts `kenney16_bomb` for a bomb item with `props.kenney16SpriteSet == 'bomb'` and captures `bombSetSoundId` and `bombExplodeSoundId` into `Entities.bombSounds` (reset per level, as JS `bombSounds`); `Entities.placeBomb` consumes one kenney16 bomb and sets `spriteSet = 'kenney16'`, plays the set sound (default `block_hit`) and stores `explodeSoundId` for the blast. `Entities.draw` draws bombs with the JS sprite choice (`bomb-red`/`bomb-yellow` for Kenney16, else `bomb`/`bomb_active`, flipping every 10 renders). `tests/bomb-input-fixtures/kenney16-bomb-sounds.json` checks kenney16 count, ammo, sounds and sprites per frame against JS (`tests/bomb-input-parity.py`, 3 fixtures, 0 failing). The mouse lay timing and default fuse (`props.bombDelay ?? 1.0`, every 3.0 s, no grounded check) were confirmed against `engine-enemies.js.tpl` ~1069. Lever and switch dispatch (2026-11-18): `Entities.update` runs `updateLeversAndSwitches` after the player moves, as `engine-collisions.js.tpl` does. Holding B over a `lever` cycles `props.validPositions` (default left, middle, right), sets `targetFlag`, and either turns a `conveyor` (`behavior` `conveyor`, `targetConveyorId`) or starts the `rotate_level` turn (default, from PR61.5a). A `switch` toggles `props.pressed`, sets `switch_<colour>` for `switch_blocks`, and shows or hides its `switch_block_<colour>` blocks (`tileId` nil when off); an active switch block is solid through `Map.solidEntityAt`. B fires once per hold (`_interactionLock`). `tests/lua-levers.mjs` writes the level and `tests/lua-levers.py` (lupa, in CI) checks 18 cases, 0 failing: lever cycling and wrap, the held-B lock, the flag, the rotate turn, the conveyor turn and tile, switch flags, tiles, and switch-block solidity on and off. The expected values come from reading the JS handlers, not from a JS run, so the JS side of the lever is not yet a shared fixture (it needs a PR61.6 state fixture). Historical follow-up, now resolved by the completion above: custom switch/lever tile ids are checked against the live HTML methods. Source inspection and overlapping-control traces confirm there is no JS interaction-loop break to port: every overlapping control can fire on the first action frame.

- [x] **Task PR61.5a — Lua Whole-Level Rotation (lever `rotate_level` parity)** *(Medium)*
  - Current: JS rotates the whole level. A lever or switch with `behavior` `rotate_level` (default) calls `rotateLevelFromTrigger` (`engine.js.tpl` ~578): `rotationDegrees` must be 45, 90, 180 or 270 (else 90), `rotationDirection` `counterclockwise` flips the sign, the duration is `0.22 + degrees/90 * 0.16`, the player's velocity is zeroed and `shakeTimer` is set to at least 0.22. While a transition runs, `advanceLevelRotation` (~534) eases `levelRotation` (quadratic in-out), freezes the rest of the frame (`engine.js.tpl` ~1182), and on finish wraps the angle into 0..360 and rebuilds `gravityDirection` from `getGravityDirection` (sin/cos of the angle times gravity). The player movement frame (`engine-player.js.tpl` ~143) and the renderer (`renderer.js.tpl` ~155) use the same angle, and `engine-collisions.js.tpl` ~196 checks `isLevelRotated`. Lua has none of this: `levelRotation`, `rotationTransition`, the gravity vector and the rotated draw are absent from `export/lua-entities.js` and `export/lua-world.js`.
  - Solution: (1) Lua state and `Entities.rotateLevelFromTrigger` plus `Entities.advanceLevelRotation` with the same easing, duration, wrap and freeze rules. (2) Gravity and player frame: use `getGravityDirection` and the rotated tangent in Lua player physics, only when `levelRotation` is non-zero, so unrotated levels keep the current path. (3) Draw the level under a rotation transform as `renderer.js.tpl` does, and skip the `canCullEntities` cull when rotated. (4) Conveyor turns: port `cycleConveyorDirection`/`setConveyorDirection` (`engine-world-objects.js.tpl` ~262) for the `conveyor` lever behaviour, with the `conveyorDirection` tile suffixes. (5) Reset `levelRotation` and `rotationTransition` in `buildLevel`, as `engine-level.js.tpl` ~310 does.
  - **Acceptance:** a state fixture (PR61.6) with a lever that rotates the level by 90 and another by 270 counter-clockwise checks `levelRotation`, the gravity vector, the player's x, y and grounded state per frame against the HTML engine (`tests/state-fixtures.py`). A conveyor-lever fixture checks the conveyor direction name and tile id. Each step lists its pass count in this entry.
  - **Status (2026-11-18), partial (Lua 5.5):** Steps (1), (2), (3) and (5) are ported. (1) `export/lua-entities.js` has `Entities.rotateLevelFromTrigger` and `Entities.advanceLevelRotation` with the JS duration `0.22 + degrees/90 * 0.16`, in-out easing, the freeze while a turn runs, the wrap to 0..360 and `gravityDirection` from `getGravityDirection`. (2) The player's gravity, input tangent and jump direction rotate, and collision stays in level-local axes. `export/lua-world.js` `physics.lua` gets `isMovingWithGravity` for a gravity vector, and clears `grounded` at the start of each update, as `PhysicsCore` does. (3) `love.draw` turns the world about the viewport centre, and tile culling widens while rotated (`renderer.js.tpl`); the player turns with the level. (5) `buildLevel` resets `levelRotation`, `rotationTransition` and `gravityDirection`. Test: `tests/lua-level-rotation.mjs` and `tests/lua-level-rotation.py`, 17 checks, 0 failing, in CI. Lever dispatch (2026-11-18, PR61.5): B over a lever now calls `rotateLevelFromTrigger` (default `rotate_level`), checked in `tests/lua-levers.py` (rotate turn starts, 90 by default). Not done: (4) conveyor turns are ported (`cycleConveyorDirection`, `setConveyorDirection`, `conveyorDirectionName` match `engine-world-objects.js.tpl` 238–268). The lever's `conveyor` branch is checked in `tests/lua-levers.py` (right to down, `belt_rot90`); a Kenney conveyor-set turn is not yet checked; the acceptance fixture of a 90 and a 270 turn through the PR61.6 state fixtures (`tests/state-fixtures.py`). **Deliberate behaviour change:** a Lua jump now sets `vx = -gx*jumpSpeed`, as the JS jump does, so a jump from standing still zeroes horizontal momentum. Closed (2026-11-18): `shakeTimer` on rotation is ported (`shakeTimer = math.max(shakeTimer, 0.22)` in `rotateLevelFromTrigger`, as the JS sets it), and the Lua physics step is now `ts*0.5` with the 100-step cap of `PhysicsCore`. Acceptance fixtures added: `tests/state-fixtures/lever-rotate-90-cw.json` and `lever-rotate-270-ccw.json` check `levelRotation`, gravity, x and grounded per frame. Pass counts: `tests/state-fixtures.mjs` 16 fixtures match in Node; `tests/state-fixtures.py` (lupa) 16 fixtures, 0 failing; `tests/lua-level-rotation.py` 7 checks pass; `tests/lua-levers.py` passes; `tests/lua-stomper-modes.py` 22 checks, 0 failures. Conveyor fixture (2026-11-18): `tests/state-fixtures/conveyor-lever-turns.json` has a conveyor lever (`behavior: conveyor`, `targetConveyorId: c1`) turn conveyor c1 twice, right -> down -> left. It checks the conveyor direction name and tile id per frame (`belt_rot90`, `belt_rot180`) and that the level does not turn. The state runners now record `conveyorDirection` and `conveyorTileId`; `Entities.conveyorDirectionName` is exported for the Lua side. Pass: `tests/state-fixtures.mjs` 17 fixtures; `tests/state-fixtures.py` 17 fixtures, 0 failing; `tests/lua-levers.py` passes. Kenney conveyor-set turn (2026-11-18): `tests/state-fixtures/conveyor-kenney-set-turn.json` turns a belt with `props.kenneyPixelPlatformerConveyorSet` twice through a conveyor lever. The direction changes right -> down -> left, and the tile id stays `belt` on every frame, because the Kenney set has no `_rot` tiles. The level does not turn. Pass: `tests/state-fixtures.mjs` 18 fixtures match; `tests/state-fixtures.py` 18 fixtures, 0 failing; `tests/lua-levers.py` passes. All PR61.5a acceptance items are now covered by fixtures.

- [~] **Task PR61.6 — Shared Headless State-Transition Fixtures for HTML, Lua and Rust** *(Medium)*
  - Current: `Tasks.md` line 782 lists full headless HTML/Lua state-transition fixtures as open. The HTML side has fixture contracts (`export/runtime-fixtures.js`), and Lua and Rust have shape checks only. The Lua runtime cannot run under Node, and the Rust runtime is not built in the test pipeline.
  - Solution: define one JSON fixture format for input sequences and expected state after N frames. Run it in Node for the HTML engine, in a headless LÖVE run for Lua, and in a native Rust build for Rust. Fixtures should cover player physics (PR61.1), doors and warps (PR61.3), enemy families (PR61.4) and the lever and bomb (PR61.5).
  - **Fix (2026-11-19):** the Lua walk-stop drag used a fixed `* 0.75` with no time scaling. It now uses `cfg.resistance ^ (dt * 60)`, as `engine-player.js.tpl` does (default 0.7). Found while tracing the PR66.2 fan fixture. All 20 state fixtures pass.
  - **Status (2026-11-18):** Partial (Node, Lua 5.5 and headless LÖVE 11.3). `tests/state-fixtures/*.json` holds the shared fixtures. `tests/state-fixtures.mjs` runs each one through the HTML engine (`tests/state-fixtures/runner.mjs`) and checks its expect block. `tests/state-fixtures.py` runs the same fixture through the generated Lua (`Entities.update` under lupa, Lua 5.5) and checks it frame by frame against the HTML trace. Thirteen fixtures pass with no known divergences. The newest is `goal-tile-under-plain-layer` (PR61.3): a goal tile under a plain tile layer exits, which needed `Map.hasGoalTileAt` in `export/lua-world.js` to check every visible layer, as `getGoalTileAtPlayer` does (the old lookup stopped at the topmost tile). The Lua exit chain now matches the HTML defaults: goal flags, goal tiles and bonus doors exit on overlap, checkpoints and `pf_trophy` never exit through that chain, and a stomper door exits only when active. The earlier fixtures: three PR61.1 player fixtures (walk, default walk, jump), two PR61.3 locked and small door fixtures, three PR61.3 paired-door and paired-warp fixtures, and a stomper crouch fixture (`paired-door-jump-crouch`: crouch blocks the paired-door jump and the jump itself, as JS `!crouchHeld` does for stompers). The HTML runner now sets a camera and viewport so `handlePairedDoor` can run. The jump fixture's one-frame landing lag was a Lua bug in `export/lua-world.js` (the EPSILON offset in the falling landing test), now fixed to match `physics-core.js.tpl`. Expect values were not tuned. Multi-level emit: the Lua export now writes `levels.lua` (`export/lua-levels.js`). It holds every project level keyed by id, with its size, pixel size, background colour, music id, layers (through the same `luaLayerRecords` mapper `buildLuaMap` uses), entities and narrative nodes, plus `Levels.startId` and `Levels.order`. `main.lua` requires it as `Levels`. `map.lua` and `entities.lua` still hold only the start level, so `Map.load` and `Entities.load` are unchanged. `tests/lua-levels.mjs` checks the generated text, and `tests/lua-levels.py` (lupa, in CI) loads it and checks `Levels.get`, `exists`, order, the start id, escaped names and per-level layers and entities. Level switch (first port step): `Entities.recordLevelExit` and `invisible_warp` with `targetLevelId` request a level by id (`Entities.requestLevel`, first request in a frame wins). `main.lua` applies it after `Entities.update` (`Entities.applyPendingLevel`): `Map.applyLevel` swaps the layers and size, `Entities.buildLevel` builds the target's entities and keeps inventory, flags and gems collected, as HTML `switchLevel` does. A missing target sets `Entities.levelError` and returns `gameState` to `overworld`. `tests/lua-level-switch.mjs` writes the generated files and `tests/lua-level-switch.py` (lupa, in CI) checks the exit switch, the warp switch, the missing-target error, and that `main.lua` compiles. Overworld progression rules: `export/lua-overworld.js` emits `overworld.lua`, with `Overworld.edgeIsOpen` and `Overworld.resolveProgress`, ported from `overworldEdgeIsOpen` and `resolveOverworldProgress` (`engine-rules.js.tpl`). `tests/lua-overworld-rules.mjs` runs the HTML rules on 16 graphs (including empty requirements, empty ids, directed and undirected edges, unknown endpoints and a missing overworld) and writes `cases.lua`; `tests/lua-overworld-rules.py` (lupa, in CI) checks the Lua rules give the same cleared set, unlocked set and open edges. `main.lua` does not require `overworld.lua` yet, because the overworld runtime (`updateOverworld`, `enterOverworld`) is not ported. Overworld progress in Lua (session only): `levels.lua` now carries `Levels.overworld` (the project's overworld, or nil). `Entities.currentLevelId` is set on load (the start level, as `map.lua` picks it) and on each switch. `recordLevelExit` marks the current level in `Entities.clearedLevelIds` before any switch, as HTML `markLevelCleared` does. `Overworld.authoredUnlocked` gives the authored unlock set. `tests/lua-level-switch.py` checks that clearing the start level unlocks its successor node through `Overworld.resolveProgress`. Not done: persistence (HTML saves cleared ids in `localStorage`; Lua keeps them in memory only), and the overworld screen. Not done: the cutscene deferral (`playLevelCutscene`), the recording guard, the overworld entry and return (`enterOverworld`, `updateOverworld`), the return node, the fade, and the score/progression policy. Of the 11 cases in `tests/overworld-transitions.mjs`, only the successful switch (case 6), the unknown-target result (case 7) and the missing-level error have a Lua check; the other eight and OW51 need the overworld runtime. Done: the Lua side runs in headless LÖVE 11.3 (`tests/state-fixtures-love.mjs`, 13 fixtures, 0 failing; needs `love`, run under `xvfb-run` when present). Not done: a Rust runner, and the enemy, lever and bomb fixtures (PR61.4–PR61.5, PR61.7). The runs are not yet listed in `docs/verification.md`. Overlap: the older "Build headless fixture levels" item (Tasks.md ~line 779) covers editor level fixtures, not state transitions; this task does not close it.
  - **Acceptance:** one fixture file runs for all three targets, and each target's result matches the expected state in the file. The three runs are listed in `docs/verification.md`.
  - **v1631 continuation:** native Rust fixture mode now shares the game simulation and passes six existing JSON fixtures plus 18 entity/scaling scenarios (24 scenarios / 1,154 frames). Both generated binaries compile on Rust 1.85.0. The real headless LÖVE 11.3 run now passes all 18 shared fixtures after adding the missing level/rotation/gravity/conveyor trace fields. CI retains all v1631 Lua checks and adds native Rust/LÖVE jobs. Full integrated target parity is still partial.

- [~] **Task PR61.7 — Rust Entity Dispatch for Items, Goals and Checkpoints (carries PR36.2, RR38.11)** *(Medium)*
  - Implemented on the v1631 baseline: all authored entity props and rotation reach map.json; spawn/draw coordinates convert from tiles to pixels. The generated game and native fixture executable share `src/simulation.rs` from `export/rust-simulation.js`: fixed 60 Hz stepping, scaled movement/jump/drag, rectangular tile collision, basic pickup effects/inventory/keys, checkpoint activation/spawn records, ordinary goal/tile-goal/centre-crossing exit detection, and player spring launches with compressed bounds, direction and scaled force.
  - **Body correction:** the actual `Engine.spawnPlayer` in `engine.js.tpl` uses 0.8 × 0.9 tiles. The old note inferred the player body from the generic 1 × 1 level entity base. Rust now matches the actual player (rather than its old 0.7 × 0.9) and the existing HTML fixture runner.
  - **Native evidence:** Rust 1.85.0 `cargo build --bins` compiled both generated binaries; `RUN_RUST_FIXTURES=1 node tests/rust-state-fixtures.mjs /tmp/pr61-native` passed 24 scenarios / 1,154 frames against HTML. Coverage: default/custom walk/jump, goal tiles under overlays, ordinary exits, pickup effects, checkpoint activation, and explicit up/down/left/right spring launch velocities at 16/32/64px. Dedicated CI repeats this run. Existing Lua PR61.4/PR61.5 implementation and completed status are retained.
  - Remaining integration: checkpoint death/respawn and persistence; applying exit requests/level switching/finish/overworld/cutscenes; physical items; delayed/gated goals; moving spring supports/other actors/sprite changes; damage, animation and audio. Tile shapes, ladders/chains and specialized player movement are not ported. Warnings and archive limitations retain these gaps. Native compilation/trace checks are not a graphical window or WASM run.
  - **Acceptance:** each entity kind needs a native fixture plus its integrated gameplay outcome. Activation/launch/detection checks above do not alone close the remaining respawn/level-flow work. See `docs/pr61-rust-verification.md`.

- [ ] **Task PR61.8 — Lua and Rust Gap Inventory Against the JS Modular Export** *(Planning)*
  - Current (read from the sources on 2026-11-18; the reference is `export/templates/engine*.js.tpl`). Each open item names the task or doc that carries it.
  - Lua, subtypes and entities:
    1. Current Lua gaps: 23 subtype names and 3 prefixes (`LUA_UNSUPPORTED_SUBTYPES`, `LUA_UNSUPPORTED_SUBTYPE_PREFIXES` in `utils/export-subtypes.js`). Partial and still warned: `locked_door`, `small_door`, `paired_door`, `invisible_paired_warp`, `bonus_door`, `sign_exit`. Doors and warps: PR61.3. Enemy and hazard families: PR61.4. Lever and bomb: PR61.5.
    2. PR61.4 is complete for the named enemy families, including entity-solid/one-way collision, contact/stomp/segmented interactions, lifecycle/drops and command-level presentation. Preserve the v1631 evidence and boundaries in `docs/pr61-4-verification.md`. PR61.5 controls and bombs are also complete for their component acceptance (`docs/pr61-5-verification.md`); neither checkbox is reopened by the Rust work.
    3. Stomper player: stomp, charged blast, wall jump and double-tap dash are only partly ported (PR-014). The Stomper reads its per-player config (`characterConfig`) for walk, jump, resistance, dash, stomp, blast and wall-jump speeds (PR61.1, closed).
    4. Level flow: a level exit or `invisible_warp` switches at once (PR61.6). Not ported: the cutscene deferral (`playLevelCutscene`), the recording guard in `switchLevel`, and the cutscene snapshot that restores score, lives, coins, inventory and flags.
    5. Overworld: the rules are ported in `overworld.lua`, and progress is kept in session only (PR61.6). Not ported: `updateOverworld` (node movement, action lock, transition timer and the error state), `enterOverworld`, the return node after a level, the fade, the overworld screen (`main.lua` does not require `overworld`), and the score and progression policy (the last level's `finishGame`).
    6. Persistence: the HTML saves cleared ids in `localStorage` at `levelProgressStorageKey`. Lua keeps them in memory, so progress is lost on restart.
    7. Start and spawn: OW27.17 spawn point is open (PR61.6).
    8. Fixtures: 18 shared state fixtures pass against HTML in lupa and real headless LÖVE 11.3. The 42-suite Lua regression gate, including minified LuaJIT family/control/blast checks, passes. Overworld-transitions cases 1-5, 8-11 and OW51 still need the overworld runtime.
    9. Minor: tile-goal ids differ (HTML `tile-goal:${tid}:${tx}:${ty}`, Lua `tile-goal:tx:ty`). Only matters if the ids are compared.
  - Rust, runtime and data:
    1. Runtime: shared fixed-step player/entity simulation now implements basic movement/jump/drag, rectangular tile collision, pickup effects, checkpoint activation, ordinary exit detection and player spring launches. PR61.7 remains partial for respawn, level flow and the other documented integration gaps. Enemies/hazards remain absent in Rust, independently of completed Lua PR61.4.
    2. Entity data prerequisite is implemented: all authored props and rotation reach map.json, and runtime coordinates convert from tile units to pixels.
    3. Level flow: the runtime loads only `activeLevelId` (or the first level). No level switch, no start screen, and no overworld data in `map.json`.
    4. Audio and music: `sounds.json` and `music.json` are written, but the runtime never reads them. No playback.
    5. Narrative, recordings, cutscenes and the director: absent.
    6. PR61.2 remains complete: the v1631 per-level issue collector and escaped report builder are preserved. Rust partial handlers now have accurate reasons/status from `utils/rust-export-support.js`; every non-empty subtype still warns. Lua family-specific reasons and completed-subtype removals remain intact.
    7. Native verification: both generated Rust binaries compile with Rust 1.85.0, and 24 native/HTML scenarios (1,154 frames) pass through the production simulation. No native graphical window or WASM run is claimed; the archive still has no compiled game.wasm.
    8. Pins: macroquad 0.4.14, serde_json 1.0.140, toolchain 1.85.0.
  - Solution: order the work so each step unblocks the next. Rust: export `props` into `map.json`, then PR61.7 (items, goals, checkpoints), then PR61.4 families, then the level switch and overworld, then audio. Lua: PR61.3, PR61.4 and PR61.5, then the overworld runtime (`updateOverworld`, `enterOverworld`, return node, fade), then persistence (`love.filesystem`, same key as `levelProgressStorageKey`), then the cutscene path.
  - **Acceptance:** every numbered item above is closed by its named task or a doc entry. Lua items close only with a lupa fixture or a headless LÖVE run. Rust items close only with a native build, and until one is possible the Rust status must say it is unverified. `tests/export-subtype-support.mjs` keeps the warnings matching the subtype list, and `EXPORT_LIMITATIONS.md` is updated when a Rust entry closes.

- [x] **Task PR62.1 — Lava Fireball Jump Distance (editor)** *(Low)*
  - Current: the lava fireball (`editor/entities-panel.js` line ~986) has `jumpForce` and `speed` defaults, but neither is read. Its arc height is fixed at 3 tiles in JS, Lua and the spawn code.
  - Solution: add a `jumpDistance` prop in tiles (default 3, range 1 to 12) to the Lava Fireball palette entry and a properties-panel row next to the existing controls. Keep `jumpForce` and `speed` alone; they are out of scope.
  - **Acceptance:** the new prop appears in the Lava Fireball properties, is saved with the level and defaults to 3 for existing levels.

- [x] **Task PR62.2 — Lava Fireball Jump Height and Loop (JS)** *(Medium)*
  - Current: `export/templates/engine-enemies.js.tpl` (~629) runs the lava arc only while `state === 'idle'`. The arc sets `state = 'jump'`, so after the first leap the fireball stops moving and sits at the top of its arc. It never loops.
  - Solution: the fireball rises `props.jumpDistance` tiles above its origin (default 3), drops back to the origin, and repeats. The arc runs in both `'idle'` and `'jump'`; the state is `'jump'` in the air and `'idle'` at rest. Keep the 2.0 s cycle and 0.8 s arc.
  - Scope: this covers jumping lava fireballs only. Do not change `brick_fireball` (fireball blocks), rocky-roads fireballs (`rocky-roads-hazards.js.tpl`) or stomper fireball spitters.
  - **Acceptance:** a fixture with `jumpDistance` 2 and 5 shows the peak at origin minus that many tiles, a return to the origin, and a second and third loop.

- [x] **Task PR62.3 — Lava Fireball Jump Height and Loop (Lua parity)** *(Medium)*
  - Current: `updateLavaFireball` in `export/lua-entities.js` mirrors the JS gate, so it inherits the stuck state. Its arc height is hard-coded to `ts * 3`.
  - Solution: read `props.jumpDistance` (default 3) and apply the same loop rule as PR62.2.
  - **Acceptance:** `tests/hazard-parity.py` passes on `lava-fireball.json` and on the new multi-loop fixtures, with x, y and state matching JS per frame.

- [~] **Task PR62.4 — Rust Export of Entity Props for Lava Fireballs** *(Medium)*
  - Current: `map.json` drops `props` (PR61.8 Rust item 2), so `jumpDistance` cannot reach the Rust runtime. The Rust runtime has no entity update (PR61.7 and PR61.4).
  - Solution: export `props` for obstacle entities into `map.json`, so the lava fireball's `jumpDistance` is available. Do not add Rust fireball behaviour until PR61.7 provides an entity update loop.
  - Evidence: `tests/rust-lava-props.mjs` (all authored entity props exported, including obstacle jumpDistance) and `tests/rust-export.mjs` pass. Status Partial: the Rust runtime still has no lava fireball behaviour, so the loop and jump distance do not run in Rust. Blocked by PR61.7 and PR61.4 for the behaviour. Native build verified: the generated crate builds with `cargo build` on Rust 1.85.0 (about 2.5 min here). `Cargo.toml` pins `fontdue` 0.9.3 and `ttf-parser` 0.21.1, because the newest releases need a newer rustc. Recorded in `EXPORT_LIMITATIONS.md`.
  - **Acceptance:** a Node check reads the generated `map.json` and finds `jumpDistance` on a lava fireball entity. Rust behaviour is recorded as unverified and blocked by PR61.7 in `EXPORT_LIMITATIONS.md`.

## Phase 63 — Slime Slick Trails

Scope: every Slime enemy (Kenney slimes, Rocky Roads slimes and Spike Sherpa slimes, and the base `slime` preset) gets an optional slick trail. The JS HTML export is the target. Lua and Rust slime support is still partial (PR61.4), so the slick is not added there.

- [x] **Task PR63.1 — Slime Slick Option and Style Picker (editor)** *(Medium; closed: `utils/slime-slick.js` holds the four styles; enemy panel gets a Slime Slick checkbox and a Slick Style select on every slime enemy; `tests/slime-slick.mjs` added)*
  - Current: slime enemies have no slick option. The four slimed-block styles ship in the "Kenney 16x16 Sprites" category (`kenney-16x16-amigaish-2-slime`, `-amigaish-slime`, `-amigaish-b-slime`, `-amigaish-b2-slime`).
  - Solution: add `utils/slime-slick.js` (`isSlimeEnemy`, the four styles with their frame prefixes and the 11-frame count). In `editor/properties-panel.js`, a slime enemy gets a "Leave slime slick" checkbox (`props.slimeSlick`, default off) and a style select (`props.slimeSlickStyle`, default "amigaish2"). Both apply to every slime source, so the presets need no change.
  - **Acceptance:** a Node test confirms `isSlimeEnemy` matches the Kenney, Rocky Roads, Spike Sherpa and base slime subtypes and rejects non-slimes. The panel writes both props.

- [x] **Task PR63.2 — Slime Slick Trail and Persistent Slimed Tiles (JS)** *(Medium; closed: `export/templates/slime-slick.js.tpl` marks contact cells; `engine-enemies.js.tpl` hook; `engine-level.js.tpl` reset; a marked tile is never re-marked)*
  - Current: the Rocky Roads fire slime drops flames through `rrFireSlimeTrail`, called from `engine-enemies.js.tpl`. Nothing marks the floor.
  - Solution: a new `export/templates/slime-slick.js.tpl`. A slime with `props.slimeSlick` marks the cell it is in contact with: below a walker, beside a wall slime, and above a ceiling slime. The cell is stored in `this.slimedTiles` for the level (reset in `engine-level.js.tpl`). A slimed cell is never restarted or replaced by a later slime, so it stays slimed. The hook sits in the enemy loop next to the fire-slime hook.
  - **Acceptance:** a headless run of a walking slime with the option on slimes the cells it crosses, and a second pass does not change their state. A slime with the option off slimes nothing.

- [x] **Task PR63.3 — Slimed Tile Animation and Overlay Rendering (JS)** *(Medium; closed: 11 frames at 12 fps, holds the last frame, drawn in `renderer.js.tpl` before the first entity layer. Timing uses `performance.now()`, so it does not pause with the game; not yet verified in the browser)*
  - Current: the slimed-block sheets are not drawn anywhere.
  - Solution: each slimed cell plays its 11 frames once at 12 fps from its own start time (`engine.slickClock`), then holds the last frame. The renderer draws them in the tile pass, after tile layers and before entities. The sprite covers the tile under it, and transparent pixels show that tile. The enemy is drawn after the overlay, so it is not covered.
  - **Acceptance:** the frame index for a given age is 0 at start, 10 after about 0.83 s, and stays at 10. A slimed cell redrawn later uses the same frame (no restart). The overlay does not cover a slime standing on it.

- [x] **Task PR63.4 — Slime Slick Player Effect (JS)** *(Medium; closed: `pixelFrogSurfaceAt` falls back to a slimed cell under the feet and returns `pf_ice`, so the slick has ice control)*
  - Current: the player's surface only checks Pixel Frog obstacles (`pixelFrogSurfaceAt`). Slimed cells are plain tiles, so they are not found.
  - Solution: when no Pixel Frog surface is under the feet, `pixelFrogSurfaceAt` returns a slick surface for a slimed cell under the feet, reusing the `pf_ice` control. The player is slowed exactly as on Pixel Frog ice.
  - **Acceptance:** a Node check confirms the `pf_ice` control applies to a slimed cell, and that normal floors are unchanged.

- [x] **Task PR63.5 — Export Packaging of Slimed Frames** *(Medium; closed: `exporter.js` adds the chosen style's 11 frames to the used set, registers `slime-slick.js.tpl` in both bundles, and `CREDITS.md` gets an Amigaish entry. Reopened and fixed: the preview bundle in `buildSelfContainedHtmlGame` never loaded `slime-slick.js.tpl`, so the renderer threw a ReferenceError after the background fill and the preview showed only the background. Now loaded once in the `Promise.all` list and in the engine concatenation; test harness lists updated.)*
  - Current: `export/exporter.js` ships only tile IDs it collects as used, so the slimed frames would be missing from the export.
  - Solution: add all four styles' frames to the used set in `exporter.js`, built from `utils/slime-slick.js`. Register the new template in both the `loadTemplate` list and the `buildDirectorJS` concatenation.
  - **Acceptance:** a Node test checks that an exported level with a slick slime ships the frames of the chosen style, and that the template is in the bundle.

## Phase 64 — Slime Tar and Sandpit

Scope: two new Slime enemy overlays. Tar slows the player; Sandpit gives the player the Pixel Frog sand control. The JS HTML export is the target, as in Phase 63.

- [x] **Task PR64.1 — Slime Tar and Sandpit Options (editor)** *(Small; closed: `isSlimeTarSubtype` and `isSandpitSubtype` in `utils/slime-slick.js`; the properties panel gets a Slime Tar checkbox for Rocky Roads Tar and Dark Slime, and a Sandpit checkbox for Yellow Slime; `tests/slime-tar-sandpit.mjs` added)*
  - Current: slimes have a Slime Slick option only. Tar and sandpit have no option.
  - Solution: the Slime Tar option (`props.slimeTar`, default off) shows for `rr_slime_tar` and `kenney16_slime_dark`. The Sandpit option (`props.slimeSand`, default off) shows for `kenney16_slime_yellow`. Both are plain checkboxes with no style picker.
  - **Acceptance:** a Node test confirms both subtype checks match and reject the right slimes, and the panel writes both props.

- [x] **Task PR64.2 — Slime Tar and Sandpit Sheets and Category (assets)** *(Small; closed: the uploads are copied to `assets/tiles/spritesheet-kenney-16x16-amigaish-b2-tar.{png,yaml}` (11 frames) and `assets/tiles/spritesheet-kenney-16x16-amigaish-sandpit.{png,yaml}` (19 frames); both are registered in `utils/assets.js` under `kenney-16x16`)*
  - Current: the uploads are zips with a 64x48 tar sheet and a 64x80 sandpit sheet, in the 16 px grid.
  - Solution: unzip into `assets/tiles/` under the names above, and register them in the "Kenney 16x16 Sprites" category as `kenney-16x16-amigaish-b2-tar` and `kenney-16x16-amigaish-sandpit`.
  - **Acceptance:** each frame id is unique in the registry, and each sheet's YAML holds every frame the runtime names.

- [x] **Task PR64.3 — Tar Trail, Slow, and One-Shot Overlay (JS)** *(Medium; closed: `slimeOverlayTrail` in `slime-slick.js.tpl` marks the solid cells a tar slime touches (`slimeTarTiles`, reset per level, never re-marked). `slimeTarSpeedScale` halves the walk speed of a grounded player on a marked cell, through the existing `updatePlayer` speed term. `drawSlimeOverlays` plays the 11 frames once at 12 fps and holds the last frame, drawn above the entities)*
  - Current: no tar overlay or slowdown exists.
  - Solution: tar marks the cell a slime contacts, like Slime Slick. The frame index is clamped to the last frame, so the animation does not repeat or restart when the slime returns. A player on a tarred cell is slowed to half speed.
  - **Acceptance:** the frame index is 0 at start, 10 after about 0.83 s, and stays at 10. A second pass does not change a marked cell. The speed term is 0.5 on tar and 1 elsewhere.

- [x] **Task PR64.4 — Sandpit Trail, Player Effect, and Sweep Overlay (JS)** *(Medium; closed: `slimeOverlayTrail` marks sandpit cells (`sandpitTiles`, reset per level). `pixelFrogSurfaceAt` returns `pf_sand` for a sandpit cell under the feet, so the player uses the Pixel Frog sand control. `drawSlimeOverlays` plays the 19 frames once, fills right to left as checked against the sheet, holds the last frame, and mirrors the sprite when the slime's first crossing moved right)*
  - Current: no sandpit exists.
  - Solution: sandpit marks the cell a slime contacts. Under the feet, it returns the `pf_sand` surface, which is the Pixel Frog control. The overlay draws the sweep over the tile tops. The sprite is flipped horizontally when the slime moved right, using a canvas transform around the draw call.
  - **Acceptance:** the sheet fills right to left (column 15 first, all 16 columns by frame 19), and the frame index holds at 18. A player on a sandpit cell gets the `pf_sand` control. The flip draws the mirrored cell in the right position.

- [x] **Task PR64.5 — Export Packaging and Credits (JS, docs)** *(Small; closed: `exporter.js` adds the tar and sandpit frames to the used set for both entity paths when the option is on; `CREDITS.md` credits both sheets to Raymond Dukes, CC0)*
  - Current: `exporter.js` ships only the frames the level uses.
  - Solution: add `slimeTarFrameIds()` and `sandpitFrameIds()` to the used set in both entity paths, next to the Slime Slick frames. Add the Tar and Sandpit sheets to the Kenney 16x16 Amigaish Slime credit section.
  - **Acceptance:** `tests/slime-tar-sandpit.mjs` checks both export paths and the credits entry. Lua and Rust are not updated, as in Phase 63.

- [ ] **Task PR64.6 — Browser Check of Tar and Sandpit (manual)** *(Small; open)*
  - Current: the Node tests check the contracts, not the in-page feel.
  - Solution: in the preview, walk a Dark Slime with Slime Tar on, and check the slowdown and one-shot overlay. Walk a Yellow Slime with Sandpit on, and check the sand sweep and the flip on a rightward crossing.
  - **Acceptance:** the user confirms the overlays and the slowdown look and feel right in the preview.

## Phase 65 — Rocky Roads Rotation, Spike Scale, and Slime Orientations

Scope: five Rocky Roads changes. Rocky Roads fireballs show their rotation in the map editor. Rocky Roads Spikes are scaled to the tile grid and come in rotated variants. Rocky Roads slimes get wall and upside-down variants modeled on the Kenney wall and upside-down slimes.

- [ ] **Task RR65.1 — Fireball Rotation in the Editor (editor)** *(Small; reopened: the editor spun fireballs by a `rotation` that no placed fireball had. `editor/rendering-worker.js` now spins `rr_fireball_*` by its direction (up -90, right 0, down 90, left 180), as the runtime sets `rotation` from the direction in `rocky-roads-hazards.js.tpl`; the earlier fix did not work in the preview)*
  - Current: the editor draws fireballs unrotated, while the runtime spins them.
  - Solution: the Rocky Roads hazard draw applies `ctx.rotate(spin)` around the cell centre when the subtype starts with `rr_fireball_`.
  - **Acceptance:** a fireball placed with a rotation shows that rotation in the map editor, as in the preview.

- [ ] **Task RR65.2 — Spike Scale in Runtime, Editor, and Export (JS)** *(Medium; closed: `RR_SPIKE_ART_CELLS_W` and `RR_SPIKE_ART_CELLS_H` in `engine-rules.js.tpl` set the 32x20 spike art to 2 by 1.25 cells, at the shared scale. `renderer.js.tpl` and `rendering-worker.js` draw the art to that size, not stretched into one cell)*
  - Current: the spike art was stretched into one 16 px cell, which distorted it.
  - Solution: the spike draw uses the shared scale (source pixel = tileSize / 16) and centres the art on its cell.
  - **Acceptance:** the art keeps its 32x20 aspect ratio at every tile size in the runtime and in the map editor.

- [ ] **Task RR65.3 — Rotated Spike Variants and Hitboxes (JS, Lua)** *(Medium; closed: `rr_spikes_{down,left,right}` and `rr_spikes_b_{down,left,right}` are added to the entity palette. `rockyRoadsSpikeDirection`, `rockyRoadsSpikeRotation` and `rockyRoadsSpikeHitbox` in `engine-rules.js.tpl` give each direction its rotation and hurt box, in the runtime, the collision check and `export/lua-entities.js`)*
  - Current: only the up-facing spike exists, and its hurt box assumes an upward spike.
  - Solution: each direction rotates the art about the cell centre and uses a hurt box on the side the spike points to. Rotated spikes stay Rocky Roads spikes (`isRockyRoadsSpike`), so they keep their damage and indestructible rules.
  - **Acceptance:** each direction hurts the player only on its pointed side in the runtime and in Lua.

- [ ] **Task RR65.4 — Wall and Upside-Down Rocky Roads Slimes (editor, JS)** *(Medium; closed: `withRockyRoadsOrientation` in `editor/entities-panel.js` derives `_wall` (rotation 90, `wall_vertical`) and `_ceiling` (rotation 180, `ceiling_horizontal`) variants for every Rocky Roads slime, scored 150 as the Kenney wall slimes are. `isSpikeSherpaSlime`, `rrIsFireSlime` and `isSlimeTarSubtype` strip the suffix, and `utils/export-subtypes.js` lists the fire variants as Lua-unsupported)*
  - Current: Rocky Roads slimes walk only along the floor.
  - Solution: each slime gets wall and upside-down variants with the same walk art and `walkerOrientation` as the Kenney wall and upside-down slimes. The fire, tar and spike sherpa checks match the base subtype.
  - **Acceptance:** each new variant walks along its wall or ceiling, and keeps its fire, tar, sherpa and slick behaviour.

- [ ] **Task RR65.5 — Browser Check of Rotations, Spikes, and Slime Variants (manual)** *(Small; open)*
  - Current: the Node and page checks do not show the in-page feel of rotated spikes and walkers.
  - Solution: in the preview, place a rotated fireball, each spike direction, and a wall and upside-down Rocky Roads slime, and check the art, hurt boxes and walking.
  - **Acceptance:** the user confirms the rotations, spike sizes and slime walks look right in the preview.
  - Open item: the Kenney Platformer 1.1 wall and upside-down slime frames were not located by name. The Rocky Roads variants reuse the walk art with rotation, as the Kenney wall slimes do.

- [ ] **Task RR65.6 — Kenney 16x16 Wall and Upside-Down Slimes (editor, utils)** *(Small; pending preview: `makeKenney16Enemy` in `editor/entities-panel.js` gives each Kenney 16x16 slime colour a `_wall` (rotation 90, `wall_vertical`) and `_ceiling` (rotation 180, `ceiling_horizontal`) variant, scored 150 as the Kenney `slime_wall` and `slime_ceiling` are. `isSandpitSubtype` in `utils/slime-slick.js` strips the suffix, so the yellow wall and upside-down slimes dig sand too. `tests/slime-tar-sandpit.mjs` covers this)*
  - Current: Kenney 16x16 slimes walk only along the floor.
  - Solution: the snail orientation path, extended to slimes, using the same walk art and `walkerOrientation` as the Kenney wall and upside-down slimes.
  - **Acceptance:** each Kenney 16x16 slime has a wall and an upside-down palette entry that walks its surface in the preview and in Lua.

- [ ] **Task RR65.7 — Rotated Variants of Every Obstacle (editor, JS, Lua)** *(Large; pending preview: `OBSTACLE_ART_TURNS` in `editor/entities-panel.js` appends 90°, 180° and 270° palette entries for every single-cell obstacle without a directional variant. Each keeps the base subtype and sets `artRotation`, which `canvas-editor.js` copies onto the placed entity. `rendering-worker.js` and `renderer.js.tpl` turn the obstacle art about its cell centre, and the palette preview reads `artRotation`. Physics never reads `artRotation`, so collision shapes are unchanged. Composite obstacles are skipped. Lua export is not yet updated)*
  - Current: most obstacles exist only in their default orientation. Some have rotated variants (springs, conveyors, stomper and pop-up spikes, Rocky Roads spikes and fireballs), so those are skipped.
  - Solution: for each obstacle palette entry without a rotated variant, add 90°, 180° and 270° entries. The variants use `artRotation` rather than `rotation`, because `physics-core.js.tpl` treats any non-zero `rotation` as a rotated collision box.
  - **Acceptance:** every obstacle has 90°, 180° and 270° palette entries that draw rotated in the map editor and in the preview. Hazards that hurt on one side keep their hurt box on the side they point to.
  - Open item: the Lua export does not draw `artRotation` yet, and the hurt boxes of rotated hazards other than Rocky Roads spikes still follow their unrotated subtype rules.
  - Next: check the variants in the preview, then add the Lua art turn in `export/lua-entities.js`.

- [ ] **Task RR65.8 — Slime Overlays Turn With Their Slime (JS)** *(Small; pending preview: `slimeSlickRotation` and `drawSlimeOverlayCell` in `export/templates/slime-slick.js.tpl` turn each slick, tar and sand mark about its cell centre, using the slime's rotation. Each mark stores its turn when it is placed, so wall and ceiling slimes leave marks that stay on their surface. Sand marks keep their flip after the turn. `tests/slime-tar-sandpit.mjs` checks this)*

- [ ] **Task RR65.9 — Rotated Collectibles, Decorations and Goal Posts (editor, JS)** *(Medium; pending preview: the RR65.7 variant loop now also covers `item`, `decoration` and `goalpost` entries that are single-cell and have no directional variant, adding 90°, 180° and 270° entries that keep the base subtype and set `artRotation`. `rendering-worker.js` and the runtime `drawEntityInternal` in `renderer.js.tpl` turn that art about its cell centre. Hurt boxes and pickup boxes never read `artRotation`)*
  - Current: collectibles, decorations and goal posts only face one way.
  - Solution: the same variant loop as RR65.7, widened to those types.
  - **Acceptance:** every single-cell collectible, decoration and goal post has 90°, 180° and 270° palette entries that draw rotated in the map editor and in the preview. Lua export is not yet updated.

- [ ] **Task RR65.10 — Palette Rotation Filter (editor, JS)** *(Small; pending preview: a rotation drop-down in the entity palette beside the source filter, with All Rotations, 0°, 90°, 180° and 270°. `paletteTurn` in `editor/entities-panel.js` reads the effective angle: `rotation`, the spike direction, the fireball direction, or `artRotation`)*
  - **Acceptance:** choosing 90° shows only entries drawn at 90°, and All Rotations shows everything.

- [ ] **Task RR65.11 — Palette Type Filter (editor, JS)** *(Small; pending preview: a type drop-down in the entity palette beside the source filter, with All Types, Player Spawn Points, Enemies, Collectibles, Decorations, Goal Posts, Logic and Particle Emitters. Obstacles and NPCs are not in the list, so they show only under All Types)*
  - Open question: the list in the request omits Obstacles and NPCs, and "Logic" is read here as the `logic` type. Confirm before adding them as options.
  - **Acceptance:** choosing a type shows only entries of that type, and the other filters still apply.

## Phase 66 — Lua and Rust Subtype and Option Parity (expands PR61.8)

Scope: the unsupported entity subtypes and unsupported entity options that the Lua and Rust exports do not carry, measured against the JS modular engine (`export/templates/*.js.tpl`). `utils/export-subtypes.js` is the source for the subtype names, and PR61.8 is the planning inventory. Option gaps came from a word-boundary check of every props name the templates read against `export/lua-*.js` and `export/rust-*.js`. Each task confirms its options in the JS source before it ports them. Overlaps are named, not duplicated: doors and warps stay in PR61.3, enemy families in PR61.4, levers and controls in PR61.5, and the Rust runtime gaps in PR61.7 and PR62.4.

Options come from the properties panel (`editor/properties-panel.js`, `editor/content-options.js`) where it exposes a named control (for example `maxSpawn`, `enemyType`, `npcType`, `hits`, `ladderHeight`, `respawnTime`, `fxBindings`, `trackVisible`, `isCustom`, `hp`, `effect`, `contentsProps`, `targetLevelId`, `nextMapId`). Some names are set only by palette defaults in `editor/entities-panel.js` and have no panel control: `startOn`, `period`, `knockback`, `force`, `animationPrefix`, `kenney16BlockKind`, `kenney16DoorTopTileId` and `deathDuration`. Each task says which kind its options are.

### Lua: unsupported subtypes (names from LUA_UNSUPPORTED_SUBTYPES that are not partial)

- [x] **Task PR66.1a — Lua Enemy Spawner (enemy_spawner: enemyType, maxSpawn, interval)** *(Medium; closed, split from PR66.1)*
  - Current: no Lua handler. The JS engine (`engine-level.js.tpl` ~416–437) spawns one enemy of `props.enemyType` every `interval` s (default 5) while the live count of that type is below `maxSpawn` (default 5). The spawned enemy has `direction: -1`, `state: 'walk'` and `props: { speed: 2, pattern: 'walk' }`.
  - Solution: port the timer, cap and spawn in `export/lua-entities.js`, and remove `enemy_spawner` from `LUA_UNSUPPORTED_SUBTYPES`. The tile comes from a data contract, not a Lua-side lookup: the exporter resolves each spawnable enemy subtype's first animation frame once (the same first step as `resolveEntityTileId`: the subtype key in `entityAnimations`) and writes it into the spawner row. Lua then animates it with its existing `resolveTile`. An enemy type with no direct animation key gets a named export warning instead of a silent wrong tile. Rust takes the same row.
  - **Acceptance:** a state fixture (PR61.6) spawns the same enemy at the same frame and tile-cell position as the HTML engine, and never exceeds maxSpawn. The fixture traces spawned enemies by spawn order, not by the random HTML id.
  - **Status (2026-12-17):** Partial. Done: `export/spawner-seeds.js` writes `props.seedTileId` on each `enemy_spawner` row, using the full JS seed chain (direct key, then legacy prefix, then subtype prefix, walk/idle/first frame), not only the direct key as first written here. `Entities.update` spawns walking enemies from the spawner before the player update, mirroring `updateSpawners`. Fixture `tests/state-fixtures/enemy-spawner-seed.json` passes in `state-fixtures.py` (21/21); spawned enemies are keyed `spawned#n`. `enemy_spawner` moved to the partial list in `utils/export-subtypes.js`. Not done: a named export warning for enemy types that do not resolve; a Rust row; a fixture assertion that `maxSpawn` is never exceeded. Known unrelated failures in `node --test`: `editor/` line budgets (rendering-worker, properties-panel, canvas-editor) and three scripts that need arguments.
  - **Progress (2026-12-20):** `export/spawner-seeds.js` now marks unresolved enemy types, and `collectExportSubtypeIssues` emits `lua-spawner-enemy-type-unresolved` instead of silently spawning a seedless enemy. The Rust fixed-step simulation also starts enemy-spawner timers and emits spawned enemies by `spawned#n`; native fixture coverage is added to `tests/rust-state-fixtures.mjs`.
  - **Acceptance closed (2026-12-20):** Lua and native Rust now spawn the seeded enemy at the interval, enforce maxSpawn, and trace spawned entities by spawn order. Native verification passed 25 scenarios / 1,304 frames against HTML, including `enemy-spawner-seed`.
- [ ] **Task PR66.1b — Lua NPC Spawner (npc_spawner: npcType, maxSpawn, interval)** *(Medium; open, blocked, split from PR66.1)*
  - Current: no Lua handler. The JS engine (`engine-level.js.tpl` ~397–414) spawns an NPC from `MOVEMENT_NPC_TEMPLATES[props.npcType]` into `this.npcs`, capped by the live count of its `spawnerId`.
  - Solution: port the NPC list and its movement (`updateMovementNpcs`, `sizeMovementNpc`), then the spawner on top of it, and remove `npc_spawner` from `LUA_UNSUPPORTED_SUBTYPES`.
  - **Acceptance:** a state fixture matches the NPC's x, y and direction per frame, and the spawn count never exceeds maxSpawn.
  - **Status (2026-11-19):** Blocked. Lua has no `npcs` list, no `updateMovementNpcs`, and no `MOVEMENT_NPC_TEMPLATES` side. This is a subsystem task (the NPC system), not a spawner task. Do it after PR66.1a, which does not depend on it.

- [ ] **Task PR66.2 — Lua Pixel Frog Fan (pf_fan: startOn, period)** *(Medium; open)*
  - Current: no Lua handler. `pixel-frog-traps.js.tpl` line 213 sets a 1.5 x 0.5 tile non-solid fan that runs from props.startOn (default Off) on props.period (default 5 s).
  - Solution: port the on and off timer and the push, using the same defaults.
  - **Acceptance:** a hazard fixture matches the HTML fan's on and off state and push per frame.
  - **Status (2026-11-19):** Partial. The Lua fan (`PFFan` in `export/lua-entities.js`) runs the on/off timer, the frame cycle and the lift and push with the JS defaults (`PF_FAN`). Fixture `tests/state-fixtures/pixel-frog-fan-lift.json` matches the HTML engine on x, y, vy and grounded across 150 frames, through both On and Off phases. Not done: the wind puffs are cosmetic particles, and Lua has no particle system, so they are not drawn. `pf_fan` stays on the partial list with that reason.

- [ ] **Task PR66.3 — Lua Pixel Frog Crushers (pf_rock_head, pf_spike_head, pf_spiked_ball)** *(Medium; open)*
  - Current: no Lua handler for the three crushers in `pixel-frog-traps.js.tpl`.
  - Solution: port each crusher's move and hit cycle from its JS template, with the same tile sizes and damage. Keep the three as separate subtype handlers.
  - **Acceptance:** one fixture per crusher matches the HTML engine's position, state and damage per frame.

- [ ] **Task PR66.4 — Lua Pixel Frog Trampoline (pf_trampoline: knockback)** *(Small; open)*
  - Current: no Lua handler. `pixel-frog-traps.js.tpl` line 393 bounces a rider along the arrow direction at props.knockback tiles/s (default 12).
  - Solution: port the bounce using the JS velocity and default.
  - **Acceptance:** a fixture matches the rider's velocity after the bounce.
  - **Status (2026-11-19):** Blocked. The trampoline is solid: the rider has to land on it through the normal collision path. The Lua solid check works on whole tile cells (`Map.solidEntityAt`), but the trampoline's box is 1.55 x 0.48 tiles at the cell bottom, so it cannot use that path without drifting from the JS. Needs a rect-based solid path first. Related: `pf_arrow`, `pf_arrow_right`, `pf_arrow_down`, `pf_arrow_left`, `pf_fire`, `pf_fire_right`, `pf_fire_down` and `pf_fire_left` had no Lua handler and no warning, so they were dropped silently. They are now on `LUA_UNSUPPORTED_SUBTYPES`, so the Lua export reports them.

- [~] **Task PR66.5 — Lua Rocky Roads Saws (rr_saw, rr_saw_b, rr_saw_loop, rr_saw_b_loop)** *(Medium; partial)*
  - Current: no Lua handler for rr_saw or rr_saw_b. The loop variants rr_saw_loop and rr_saw_b_loop are missing from `LUA_UNSUPPORTED_SUBTYPES`, so Lua drops them without a warning. Only `export/exporter.js` line 181 references them (the chain tile).
  - Solution: port all four saw subtypes. Add the loop variants to the unsupported list until they are ported, so the export warns instead of dropping them silently.
  - **Acceptance:** a hazard fixture matches position and contact per frame for each saw variant.
  - **Status (2026-11-19):** Partial. The silent drop is fixed: `rr_saw_loop` and `rr_saw_b_loop` are in `LUA_UNSUPPORTED_SUBTYPES` (`utils/export-subtypes.js`), so the Lua export names them in its warnings. `tests/export-subtype-support.mjs`, `tests/export-limitations.mjs`, `tests/export-builders.mjs` and `tests/rust-export.mjs` pass. The saw ports and the fixture are still open.

- [ ] **Task PR66.6 — Lua Rocky Roads Fire Slimes (rr_slime_fire and its wall, ceiling and B variants)** *(Medium; open)*
  - Current: six subtypes are listed: rr_slime_fire, rr_slime_fire_b, rr_slime_fire_wall, rr_slime_fire_ceiling, rr_slime_fire_b_wall, rr_slime_fire_b_ceiling. The Rocky Roads fire slime walks and burns (RR65.4, RR65.6).
  - Solution: port the walk on floor, wall and ceiling using the walker rules from PR61.4, and the fire contact. The JS rules are in `export/templates/rocky-roads-hazards.js.tpl`.
  - **Acceptance:** each of the six has a walker fixture matching x, y, direction and rotation per frame.

- [ ] **Task PR66.7 — Lua Rocky Roads Fireballs (rr_fireball_ prefix)** *(Medium; open)*
  - Current: the whole prefix is unsupported in Lua (`LUA_UNSUPPORTED_SUBTYPE_PREFIXES`). Rocky Roads fireballs are in `rocky-roads-hazards.js.tpl`.
  - Solution: port the fireball arc and its rule from `export/templates/rocky-roads-hazards.js.tpl` (the fireball direction variants are `rr_fireball_up|down|left|right`). brick_fireball is still unported (PR61.4) and is out of scope here.
  - **Acceptance:** a fixture for each fireball variant matches x, y and state per frame, and the prefix is removed from the list.

- [ ] **Task PR66.8 — Lua Rocky Roads Birds (rr_bird_ prefix)** *(Medium; open)*
  - Current: the whole prefix is unsupported in Lua. The birds are in `rocky-roads-hazards.js.tpl`.
  - Solution: port the flight path and contact.
  - **Acceptance:** a fixture matches the bird's position and contact per frame.

- [ ] **Task PR66.9 — Lua Rocky Roads Lava (rr_lava prefix)** *(Small; open)*
  - Current: the rr_lava prefix matches rr_lava, rr_lava_b and rr_lava_b2 in `editor/entities-panel.js`, all unsupported in Lua.
  - Solution: port the lava hazard from `export/templates/rocky-roads-hazards.js.tpl`.
  - **Acceptance:** each of the three lava variants has a contact fixture that matches the HTML engine.

- [ ] **Task PR66.10 — Lua Fire Slime Movement (slime_fire)** *(Medium; open, partial)*
  - Current: partial. The interaction and hazard cells are implemented; the dedicated movement is not (`LUA_PARTIAL_REASONS`).
  - Solution: port the movement from `engine-enemies.js.tpl`, reusing the walker rules from PR61.4.
  - **Acceptance:** a walker fixture matches x, y and direction per frame, and slime_fire leaves the partial list.

- [ ] **Task PR66.11 — Lua Stomper Walker and Flyer Movement (stomper_walker, stomper_flyer)** *(Medium; open, partial)*
  - Current: partial. Star contact is implemented; movement parity is not established (`LUA_PARTIAL_REASONS`).
  - Solution: port the walker and flyer movement from the JS Stomper templates, and check the star contact after it.
  - **Acceptance:** fixtures match x, y and state per frame for each of the two subtypes.

- [ ] **Task PR66.12 — Lua Handheld Player (player_handheld)** *(Medium; open)*
  - Current: no Lua handler. The handheld player (`editor/entities-panel.js` line 751) is a separate spawn type, and its crouch guard is not ported (PR61.3).
  - Solution: port the handheld player's physics and spawn as the JS engine does, reusing the player config path from PR61.1. The spawn is defined in `editor/entities-panel.js` line 751.
  - **Acceptance:** a PR61.6 fixture for the handheld player matches the HTML engine's walk and jump per frame.

- [x] **Task PR66.13 — Lua Turn Around (turn_around)** *(Small; done)*
  - Current: the JS turns an enemy once, on the first frame it overlaps a `turn_around` logic zone (`engine-enemies.js.tpl`, zone check after the stunned block). Lua now runs the same check in `updateEnemy` (`updateTurnZones` in `export/lua-entities.js`), and `turn_around` is removed from `LUA_UNSUPPORTED_SUBTYPES`.
  - Solution: done. The fixture harness now traces enemy `x` and `direction` for both engines.
  - **Acceptance:** met. `tests/state-fixtures/turn-around-zone.json` (the enemy reverses on frame 162 in both engines and does not reverse again inside the zone) passes under `uv run --no-project --with lupa python tests/state-fixtures.py` (19 of 19). `export-subtype-support`, `export-limitations`, `export-builders` and `rust-export` pass.
  - **Status (2026-11-19):** done for Lua. Rust is not covered by this item.


- Partial doors, warps and exit signs (locked_door, small_door, paired_door, bonus_door, sign_exit, invisible_warp, invisible_paired_warp) stay in PR61.3, which owns their level-flow remainder.

### Lua: unsupported entity options

- [ ] **Task PR66.14 — Lua Slime Slick and Sandpit (slimeSlick, slimeSlickStyle)** *(Medium; open)*
  - Current: Lua has no code for the slick, tar and sand marks from Phases 63 and 64. The JS templates `slime-slick.js.tpl` and `utils/slime-slick.js` read slimeSlick and slimeSlickStyle.
  - Solution: port the mark placement and the sandpit rule, using the JS defaults.
  - **Acceptance:** a fixture matches the mark positions and the sand dig per frame with the HTML engine.

- [ ] **Task PR66.15 — Lua Kenney Pixel Platformer Block State (kenneyPixelPlatformer, kenneyPixelPlatformerBlockKind, ladder, spent, sprung and unlocked tile ids)** *(Medium; open)*
  - Current: the Lua side reads no Kenney Pixel Platformer block options. The JS engine swaps tiles for the ladder, spent, sprung and unlocked states.
  - Solution: port the block kind and the tile swaps, using the tile ids the JS engine reads.
  - **Acceptance:** a state fixture shows each tile swap on the same frame as the HTML engine.

- [ ] **Task PR66.16 — Lua Kenney 16x16 Block Kind and Door Top Tile (kenney16BlockKind, kenney16DoorTopTileId)** *(Small; open)*
  - Current: no Lua read of these options.
  - Solution: port the block kind and the door top tile, with the JS defaults.
  - **Acceptance:** a fixture shows the block kind and the door top tile match the HTML engine.

- [ ] **Task PR66.17 — Lua Stomper Options (hits, ladderHeight, enemyType)** *(Medium; open, partial)*
  - Current: the JS Stomper reads props.hits, props.ladderHeight and props.enemyType (`engine-stomper.js.tpl` lines 315, 341 and 373). Lua does not.
  - Solution: port the hit count, the ladder height, and the enemy spawned when the block is hit. This is in addition to PR66.11.
  - **Acceptance:** a Stomper fixture matches the hit count, the ladder height and the spawned enemy per frame.

- [ ] **Task PR66.18 — Lua Heart Restore and Item Effect (hp, effect)** *(Small; open, blocked)*
  - **Status (2026-11-19):** Blocked. Lua has no health system: `export/lua-entities.js` has no `health` or `maxHealth`, and its item collection (~line 2330) has no heart branch. The JS heart (`engine-collisions.js.tpl` ~line 442) restores `props.hp` (default 1, capped at `maxHealth`). A Lua port needs the health state first, so it is a subsystem task, not a Small one. Reclassify it before starting.
  - Current: `engine-collisions.js.tpl` line 442 restores health by props.hp (default 1). Lua has no read of hp and no read of the effect option for items.
  - Solution: port the heart's hp restore and the item effect, with the JS defaults.
  - **Acceptance:** a pickup fixture matches the health and effect per frame with the HTML engine.

- [ ] **Task PR66.19 — Lua Brick Contents and Animation Prefix (contentsProps, animationPrefix)** *(Small; open)*
  - Current: Lua reads contents but not contentsProps or animationPrefix.
  - Solution: port the contentsProps passed to a spawned item and the animationPrefix override, with the JS defaults.
  - **Acceptance:** a fixture shows the spawned item carries the contentsProps values, and the animation uses the prefix.

- [ ] **Task PR66.20 — Lua Knockback and Force Options (knockback, force)** *(Small; open)*
  - Current: Lua reads neither option. `force` is used by the JS obstacle interaction (`engine-interactions.js.tpl` line 155). `knockback` is used by the Pixel Frog arrow and trampoline (PR66.4).
  - Solution: port force for the obstacle interaction, and knockback for the arrow. The trampoline's use is covered by PR66.4.
  - **Acceptance:** a fixture matches the force and knockback velocities with the HTML engine.

- Lua pathLength is covered by PR66.5, and the Lua loop-saw and pf fan timing options by PR66.2 and PR66.5.

### Rust: unsupported subtypes (every subtype outside rust-export-support.js is unsupported)

Rust has no enemy, hazard, door, switch or block runtime (RUST_RUNTIME_SCOPE). Each family below is one task. Its acceptance is a native fixture, because `cargo run --bin fixtures` is the only verifiable path (PR61.7).

- [ ] **Task PR66.21 — Rust Enemies and Walkers (all enemy subtypes)** *(Large; open)*
  - Current: no Rust enemy update. The Lua families are complete (PR61.4), so the logic can be shared through the same fixtures.
  - Solution: port the walker, patrol, fly, jump and hill-bully rules after PR61.7 provides the entity loop.
  - **Acceptance:** the PR61.4 fixtures pass in the native Rust fixture binary with the HTML trace.

- [ ] **Task PR66.22 — Rust Hazards (spikes, fireballs, saws, pop-up spikes, lava fireballs)** *(Large; open)*
  - Current: no Rust hazard behaviour. Lava fireballs keep jumpDistance but are static (PR62.4).
  - Solution: port the hazard rules after PR66.21, using the same fixtures as PR61.4 and PR62.3.
  - **Acceptance:** the hazard fixtures pass in the native fixture binary.

- [ ] **Task PR66.23 — Rust Doors, Gates, Switches, Levers and Keys (locked_door, small_door, paired_door, lever, switch and gates)** *(Large; open)*
  - Current: Rust has key and flag collection (`key_` subtypes are partial), but no door opening, switch state or lever rotation.
  - Solution: port the gating rules from PR61.3 and PR61.5, reading color, keyColor, locked, pressed, pairId, targetFlag and behavior.
  - **Acceptance:** the PR61.3 and PR61.5 fixtures pass in the native fixture binary.

- [ ] **Task PR66.24 — Rust Moving Platforms and Tracks (axis, range, speed, pattern, waitTime, startDir, motion, pathLength, trackVisible)** *(Large; open)*
  - Current: no Rust platform motion. The option names are read only by the Lua and HTML exports.
  - Solution: port the platform path rules, using the same values as the Lua export.
  - **Acceptance:** a native fixture matches the platform position per frame with the HTML engine.

- [ ] **Task PR66.25 — Rust Blocks, Crates and Breakable Tiles (contents, contentsProps, kenney16Block, kenney16BlockKind, kenney16Breakable, kenneyPixelPlatformerBlockKind, kenneyPixelPlatformerIndestructible)** *(Medium; open)*
  - Current: Rust has no block contents or breakable state.
  - Solution: port the break, contents and indestructible rules after PR61.7 provides the entity loop.
  - **Acceptance:** a native fixture shows the block breaks and releases its contents on the same frame as the HTML engine.

- [ ] **Task PR66.26 — Rust Kenney Tile Swaps (ladder, spent, sprung, unlocked, switch and conveyor tile ids, tileIdLeft, tileIdRight, tileIdPressed, tileIdReady)** *(Medium; open)*
  - Current: Rust reads none of the tile-id options.
  - Solution: port the tile swaps with the same ids the JS engine reads.
  - **Acceptance:** a native fixture shows each swap on the same frame as the HTML engine.

- [ ] **Task PR66.27 — Rust Level Flow Options (targetLevelId, nextMapId)** *(Medium; open)*
  - Current: exit detection records nextMapId, but targetLevelId is not read, and the level does not switch (`RUST_RUNTIME_SCOPE`).
  - Solution: after PR61.7's level flow item, read targetLevelId for warps and nextMapId for exits, and switch the level.
  - **Acceptance:** a native fixture reaches the target level on the same frame as the HTML engine.

- [ ] **Task PR66.28 — Rust Respawn, Death and Feedback Options (deathDuration, deathTileId, respawnTime, respawnFx, respawnSoundId, animationFrameMs, animationPrefix, hits, hp, knockback)** *(Medium; open)*
  - Current: Rust has no death or respawn timing and no hit count (PR61.7 notes respawn as open).
  - Solution: port the death and respawn timing after PR61.7. Animation and audio options wait for PR66.29.
  - **Acceptance:** a native fixture shows the respawn after respawnTime on the same frame as the HTML engine.

- [ ] **Task PR66.29 — Rust Audio and Animation Options (fxBindings, animationFrameMs, animationPrefix)** *(Medium; open)*
  - Current: Rust has no per-frame animation or audio playback (`RUST_RUNTIME_SCOPE` says audio and per-frame animation are not implemented).
  - Solution: port playback and the per-frame animation together with the audio and animation items of PR61.7.
  - **Acceptance:** the animation frame index matches the HTML engine per frame in a native fixture.

- [ ] **Task PR66.30 — Rust Spawners, NPCs and Enemy Types (enemyType, npcType, maxSpawn)** *(Medium; open)*
  - Current: no Rust spawner or NPC. Lua is covered by PR66.1.
  - Solution: port after PR66.21 and PR61.7.
  - **Acceptance:** a native fixture spawns the same entity count as the HTML engine.

- [ ] **Task PR66.31 — Rust Pixel Frog Traps, Fans and Crushers (pf_fan, pf_rock_head, pf_spike_head, pf_spiked_ball, pf_trampoline, knockback, period, startOn)** *(Large; open)*
  - Current: no Rust Pixel Frog traps. Lua is covered by PR66.2 to PR66.4.
  - Solution: port after PR66.21 and PR66.22, with the same rules as the Lua tasks.
  - **Acceptance:** native fixtures match the HTML engine for each trap.

- [ ] **Task PR66.32 — Rust Rocky Roads Entities (rr_fireball_, rr_bird_, rr_lava, rr_saw, rr_slime_fire families)** *(Large; open)*
  - Current: no Rust Rocky Roads entities. Lua is covered by PR66.5 to PR66.9.
  - Solution: port after PR66.21 and PR66.22.
  - **Acceptance:** native fixtures match the HTML engine for each family.

- [ ] **Task PR66.33 — Rust Slime Slick, Tar and Sandpit (slimeSlick, slimeSlickStyle, slime_fire, stomper_walker, stomper_flyer, stomper player)** *(Large; open)*
  - Current: no Rust slick or sandpit. Lua is covered by PR66.14 and PR66.10 to PR66.11.
  - Solution: port after PR66.21.
  - **Acceptance:** native fixtures match the HTML engine for the slick marks and the sand dig.

- [ ] **Task PR66.34 — Rust Custom Flag and Kenney Block Option Remainder (isCustom, respawn, position, color, direction)** *(Small; open)*
  - Current: several options are read by neither runtime. `isCustom` gates custom scripts, which the export warns about. `position` and `color` are read by the lever and switch (PR66.23).
  - Solution: decide which of these the Rust export must carry. Record the rest in `rust-export-support.js` as not applicable.
  - **Acceptance:** each option is either ported with a fixture or listed with a reason in `RUST_RUNTIME_SCOPE`.

- Rust subtypes that have partial support (player, coin, heart, 1up, bomb, star, spring, save_point, bonus_door, sign_exit, key and gem families) are tracked in PR61.7. Rust subtypes not listed above are covered by PR66.21 to PR66.33.

### Verification

- Each task that closes a subtype or option updates the matching list in `utils/export-subtypes.js` or `utils/rust-export-support.js`, and `tests/export-subtype-support.mjs` must still pass.
- Lua items close only with a lupa fixture or a headless LÖVE run. Rust items close only with a native fixture run through `cargo run --bin fixtures`, and until then the Rust status says it is unverified.
