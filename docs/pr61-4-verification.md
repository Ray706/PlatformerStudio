# PR61.4 — Enemy and hazard family parity

PR61.4 is complete against its acceptance criteria: each named family has a headless fixture comparing **position, state and contact damage** with the JS engine at fixed frame counts. This is not a claim that the entire Lua export now matches HTML.

## Reproduce

Run with Node and a temporary lupa dependency:

```sh
uv run --no-project --with lupa python tests/pr61-4.py
```

The gate runs 37 suites, preserves failing exit codes and removes tests/__pycache__. The three new family suites run twice: raw generated files in Lua 5.5, then the production minifier output in LuaJIT 2.1 (the Lua 5.1-compatible VM used by LÖVE).

## Evidence

| Suite | Coverage |
| --- | --- |
| enemy-family-trace.py | 37 fixtures, 8,550 frames per VM; actual JS updateEnemies / checkPlayerEnemyCollisions versus the same generated-Lua enemy tick and contact functions gameplay uses. |
| enemy-family-parity.py | 360 scenarios per VM: real contact and Stomper attack methods, all nine segmented attack columns, normal/star controls, custom cells and damage overrides, three-hit overrides, inset hitboxes, kill score and drop counts. |
| segmented-draw-parity.py | 384 poses per VM: actual JS Renderer.drawSegmentedEnemy versus the Lua draw helper, comparing face/body tiles, sway coordinates and clipping rectangles. |
| physics-step-cap.py | Four JS/Lua cases with independently calculated displacement and collision-query counts, including positive/negative extreme velocities capped at 100 substeps. No gameplay constants were changed to fit a test. |
| Existing regressions | Star pickup/timing, blocker stun, poker cycles, seeded jumpers, walkers, patrol, hazards, bombs, Stomper movement/solids/animation, state fixtures, levers, level rotation/switching, overworld rules, export warnings and task ledger. |

### Family fixtures

The JSON data lives in tests/enemy-family-fixtures/. Each named family has a full-contact trace: spiny; snail, snail_wall, snail_ceiling; slime_normal, slime_wall, slime_ceiling, slime_block; clyde; track_saw; hill_bully; kenney16_blocker; both Kenney pokers; pop_up_spikes; lava_fireball. Frog also has a fixture, resolving the previously undocumented shared jump-pattern branch.

Additional fixtures cover native solid-entity landing and walls; upward/downward one-way travel; tile pass-through; switch state; carrier exemption; compressed springs; 16px tile scaling; entity-supported ledge reversal; near/far face transitions and stun expiry; authored poker death durations and suppression of duplicate drops.

### Independent expectations

Parity is not the only oracle. Fixtures contain analytic anchors for landing surfaces, ceiling correction, wall position, spring thickness and initial upward velocity. The interaction suite independently asserts slime-block stomp survival/bounce, hazard damage, blocker daze, poker spin survival, star defeat and the inset-hitbox edge miss. Default family cells, solid-subtype membership and drop tables are checked for drift against the JS source.

Two initial fixture assumptions were corrected from source and geometry, not from Lua output: a blocker launched at -500 px/s clears a platform 160px high and lands back on its top; a lone suspended brick cannot remain a wall once the blocker falls below it, so the wall fixture uses a column reaching the floor.

## Implementation boundaries

- export/lua-enemy-families.js holds the native-family rule lookup, per-mover solid-entity query and contact logic. The query does not mutate the shared Map object or collide with the mover itself. Tile-layer precedence, hard borders, pixel bounds, one-way rules, compressed springs, switch flags and carrier exemptions follow JS.
- export/lua-enemy-lifecycle.js holds drop spawning, death-state retirement and segmented drawing. Authored poker death durations are exercised, rather than replacing all enemies with death-animation-free stand-ins. Ordinary kill score and Clyde/bomb victim retirement remain distinct as in JS.
- Lua Physics accepts boundary overrides and pass-through flags. Tile layer solid=false survives serialization. The existing substep cap and JS blocker's explicit double horizontal integration are preserved.
- Older hazard fixtures now call real JS and Lua contact paths instead of assuming a full-body AABB overlap necessarily hurts. Independent probes reset JS health/lives each frame; they do not secretly become a playthrough that stops damaging after game-over.
- Completed blocker and slime-block warnings are removed. Stomper walker/flyer and slime_fire retain partial warnings for movement not established by this task.

## Limits

These are deterministic headless tests, not a human playtest. LuaJIT executes the minified generated files, but the native graphical LÖVE binary is not available here. The draw suite verifies commands and clipping geometry, not GPU pixels. No native-rendered screenshot is claimed.

The gate verifies enemy movement/contact and drop creation. It does not certify every combination with unrelated Pixel Frog hazard motion, full item/drop motion, global player health/life accounting, or remaining goal/overworld flow. Those existing PR61.2/PR61.3 and other task boundaries remain separate. Only PR61.4's checkbox changes.
