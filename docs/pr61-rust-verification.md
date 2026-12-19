# PR61 continuation from v1631

This work starts from the user's reset **v1631** workspace. It does not restore the older Tasks.md, Lua implementations, preflight architecture or limitations reports. PR61.2, PR61.4, PR61.5 and PR61.5a retain their completed status. PR61.6/PR61.7 remain partial; PR61 as a whole is not complete.

## Preserved v1631 work

- Lua family movement/contact, entity solids/one-way collision, lifecycle/drop handling and segmented presentation.
- Extracted Lua controls and bomb gameplay modules and their combined scenarios.
- The shared per-subtype-per-level issue collector, family-specific Lua partial reasons and Markdown-escaped limitations tables.
- Existing LuaJIT/minifier checks, CI steps and PR61.4/PR61.5 verification notes.

The Lua gameplay modules, export/limitations.js, export/exporter.js and utils/export-validation.js are not rewritten by this continuation. New Rust diagnostics extend the existing collector rather than replacing it with first-level-only warnings or a separate table format.

## New Rust implementation

The game and display-free fixture binary both import emitted src/simulation.rs from export/rust-simulation.js. They share construction, movement, collision and entity updates; there is no test-only physics implementation. The game accumulates wall time into fixed 60 Hz ticks, while the fixtures supply input at exactly 1/60 s.

Implemented: basic walk/jump/drag, rectangular tile collision, authored entity props and rotation, correct tile-to-pixel coordinates, pickup score/inventory/key/heal/life effects, checkpoint activation/spawn records, ordinary exit/goal-tile detection, and directional player spring launches. The actual HTML player hitbox is 0.8 × 0.9 tiles in Engine.spawnPlayer, not the generic 1 × 1 level base record; Rust now matches it.

The existing report builder receives updated target-wide scope and Rust partial descriptions. All non-empty Rust/WASM subtypes still warn. Unknown labels retain unsupported diagnostics and Markdown escaping.

## Executed checks on this v1631 continuation

- Rust 1.85.0: cargo build --bins compiles both generated game and fixture executables.
- RUN_RUST_FIXTURES=1 node tests/rust-state-fixtures.mjs /tmp/pr61-native: **24 scenarios, 1,154 frames, no mismatches** against the HTML engine (numeric tolerance 0.00001).
- Six existing shared JSON fixtures cover default/custom walk and jump, overlay goal lookup and ordinary exits. Eighteen additional cases cover pickups, checkpoint activation and all four spring directions at 16/32/64px. Every spring case explicitly requires the launch velocity; down springs are approached by jumping upward, not an idle overlap.
- Per-frame fields: position, velocity, grounded, score, coins, lives, health, inventory, flags, checkpoint id/spawn, exit and level request. Pickup cases explicitly check once-only coins and score. Damaged-health healing, repeated spring cooldown cycles and moving supports are not established by these cases.
- uv run --no-project --with lupa python tests/pr61-4.py: **42 suites, zero failures**, preserving v1631 family/control/blast comparisons including minified LuaJIT.
- Native LÖVE 11.3 under xvfb-run: **18 shared fixtures, zero failures**. The stale trace harness now emits and compares level requests, rotation, gravity and conveyor fields, as the lupa runner already did. CI installs the native dependencies and uses REQUIRE_LOVE=1; missing LÖVE cannot silently skip there.
- TypeScript ratchets: utils/wide zero errors, strict unchanged three-error baseline. Task ledger/index pass with 365 done, 114 partial, 39 open.

The ordinary Node Rust test reports its native comparison as skipped unless RUN_RUST_FIXTURES=1. A dedicated Rust CI job builds both binaries and enables the comparison. The workflow has not been executed on GitHub in this session. No native graphical window, WASM run, screenshot, browser ZIP download or full-runtime visual parity is claimed.

## Reproduce

Install Rust 1.85.0 and the Macroquad native build dependencies, then run:

- RUN_RUST_FIXTURES=1 node tests/rust-state-fixtures.mjs /tmp/pr61-native
- uv run --no-project --with lupa python tests/pr61-4.py
- REQUIRE_LOVE=1 node tests/state-fixtures-love.mjs (requires love and xvfb)
- node tests/export-limitations.mjs
- node tests/export-subtype-support.mjs
- node tests/rust-export.mjs

The exported headless executable accepts stdin JSON with a generated map.json object and expanded input frames: {"map": {...}, "inputs": [{"left": false, "right": true, "jump": false}]}. Run cargo run --bin fixtures < fixture-input.json. Output is a per-frame trace, without a graphics context.

## Remaining work

Checkpoint records do not yet drive death/respawn or persistence. Exit requests do not yet switch the displayed level or finish/return to an overworld. Rust enemy/hazard damage, shaped tiles, ladders/chains, specialized players, physical items, delayed/gated goals, moving springs/other actors/sprite swaps, audio and animation remain missing. Lua PR61.3 and integrated level/overworld/cutscene/persistence policy are separate remaining tasks; completed Lua PR61.4/PR61.5 acceptance is not reopened.

The known unrelated properties-panel line-budget overrun is not hidden by raising its ceiling. Trace-helper CLIs are excluded from run-all.sh and remain exercised by their Python parity drivers.
