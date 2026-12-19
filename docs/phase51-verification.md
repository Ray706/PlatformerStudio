# Phase 51 verification

## Current status and evidence provenance

**13 implemented / 7 partial Phase 51 tasks.** This is not universal native/device acceptance. Review.md section 15 supersedes section 14's historical 10/10 and 79-suite snapshot. Phase 52 contains every remaining/new finding: **8 implemented, 1 partial, 5 outstanding** out of 14.

The last completed full sweep passed **81/81 Node suites**, without failure or timeout. [Raw suite results](phase51-test-results.json) retain stdout/stderr and duration. This documentation-only continuation records the completed sweep and rendered check; it does not claim they were rerun merely for ledger changes.

### Reproduce

- Individual suites: node tests/phase51.mjs; node tests/phase51-history.mjs; node tests/phase51-resources.mjs; node tests/phase51-font-import.mjs; node tests/phase51-artifact.mjs.
- Full sweep: run each top-level tests/*.mjs in a separate Node process. Allow 150 seconds per suite; history-budget.mjs took about 63 seconds in the last run (earlier runs about 85). Its earlier 15-second timeout was a harness limit, not a reproduced history defect.
- Rendered proof: open [phase51-proof.html](../tests/fixtures/phase51-proof.html). Its JS records window.phase51Proof and a PASS/FAIL console summary. It uses actual font decoders and pixel reads, not mocked rendering.
- Standalone generated game: node tests/phase51-artifact.mjs --preview-fixture; open [phase51-preview.html](../tests/fixtures/phase51-preview.html). The generator is authoritative.
- Seven bundled fonts previously passed sha256sum -c SHA256SUMS in assets/fonts/. Their upstream sources/OFLs and default weights are present. Additional CFF test fixture source/hash/license and PNG icon provenance: tests/fixtures/phase51-fonts/SOURCES.md.

## Executed Node evidence

| Path | Executed | Limit |
|---|---|---|
| overworld-progress / overworld-transitions | Actual progression/persistence/transition methods, connected routes at 64/128/512 units and refreshed-node entry. | Not a device or packaged interactive clear/return walkthrough. |
| phase51 | Real preset/YAML mapping, clipped layout and budgets, vector/bitmap metrics, deterministic schedule/conflicts/Pause, eight movement vectors at 30/60/120 Hz, actual runtime ownership/cleanup, cue cancelability, actual audio-template zero volume with mocks, actor-relative draw coordinates, inactive-draft policy, tiny-view/overlap diagnostics, strict font signatures/bytes and aggregate PNG pixels. | DOM/canvas/audio/FontFace mocks are explicit here; they are not the separate real rendered proof. |
| phase51-history | Real editor commits and vendored fast-json-patch; scene/assets serialization/undo/redo, atomic level/UI batch import, typed collisions, repeated actor IDs in separate levels, cross-level links, missing dependencies and failed second-level rollback. | Does not natively decode bulk-imported fonts (PR52.13) or cover every old merge workflow. |
| phase51-font-import | Actual TTF/CFF OTF/PNG bytes through the production File importer; durable JSON bytes, file/grid/size refusals and decode-before-return contract. | Node injects the codec; browser codecs run separately below. |
| phase51-resources | Shared collector waits for late allocations before failure cleanup; abort/idempotent disposal; 12 real export-function paths with UI/network/resource stubs; revision refusal at serialization/font/compression and actual keyed single-flight wrapper; five actual Engine FX emitters under repeated capacity pressure. | No measured browser GPU-release latency, audible hardware or actual ZIP download/network-blocked deployment. |
| phase51-artifact | Exporter's actual async-preserving stripping and shared Director bundle; self-contained inline/module engine/bootstrap compilation. | Actual generated sources compile; this is not the whole downloaded artifact acceptance. |
| sheet-metadata and all other top-level suites | All 188 real MapPack entries validate, unknown roles still warn; existing movement/NPC/liquid/Stomper/recording/narrative/history/asset/import/export/renderer/SW suites pass. | Green regression tests do not close unrelated old phases or establish executable native parity. |

## Completed real-browser rendered proof

[Recorded observed results](phase51-rendered-results.json) came from the final 1536×850 rendered screenshot/check. That image was inspected; no second screenshot or new run was needed for this documentation follow-up.

Observed summary:

    {"ok":true,"formats":3,"indexedDB":true,"invalidDecodersRejected":2,"wrapperPixelComparisons":12,"bundledNativeLoads":7}

1. Real Files for VT323 TTF, genuine Adobe Source Code Pro CFF OTF and a PNG icon font use createSceneFont, the production palette's import helper.
2. Records pass JSON serialization and a dedicated browser IndexedDB write → close → reopen → read equality check. After clearing the font cache, all three restored formats decode afresh and render. The dedicated phase51-font-proof DB is deleted; production project storage is not modified by this fixture.
3. Native decoders reject deliberately truncated vector and PNG sources. Two console warnings from the negative OTF/OTS test are expected. The final run has no unexpected errors or failed network requests.
4. All seven bundled fonts reach loaded status through actual FontFace loading.
5. Three Orange styles × four logical sizes (32×32 minimum, 240×48 wide, 48×160 tall, 109×61 nonmultiple) pass **12 full RGBA comparisons**. Each native pixel matches all 16 pixels in its corresponding 4×4 enlarged block.
6. Visual inspection confirms readable TTF/CFF text, visible PNG icon glyphs and intact corner/edge samples at native/4× scale.

### What this proves—and does not

- The PNG fixture is a real **two-glyph icon font** (◤◥), cropped from existing licensed interface art; not a full alphabet/per-glyph-advance coverage claim.
- The pixel assertion covers wrapper rendering through the shared helper. It does not assert vector-font pixel identity or editor/packed-atlas/downloaded-export equivalence.
- The fixture constructs real Files and calls the actual import helper, but does not operate the palette file picker/metadata controls or the complete production project save/reload UI.
- This is one desktop browser, not mobile, touch/gamepad hardware, assistive technology, all language shaping or every font glyph.
- The earlier fixture-relative URL mistakes were corrected before the final passing check. Do not confuse those unsuccessful setup runs with the final result.

## Other browser/visual evidence

Earlier in this implementation cycle, Interfaces/12 styles, Fonts/seven families, Director/Add direction and real script File staging were reached interactively. The import/Play attempt caught the async-stripping issue, now fixed and covered by artifact tests. That remains reachability, not a full authoring walkthrough.

The latest main-editor page check reported no console output/errors: the former 68 known MapPack category warnings are fixed. The standalone two-actor game previously ran for 6.5 seconds without reported errors; it is not the complete combined FX/audio/distinct simultaneous-speech acceptance scene. [The expanded 12-preset contact sheet](phase51-interface-contact.png) is separate inspected source-art evidence.

No actual offline downloaded ZIP, audible autoplay/hardware, production project font round-trip through the UI, real mobile/AT/gamepad or executable LÖVE/Rust/WASM gameplay run is claimed.

## Current contracts and resource limits

- State selects a registered animation pose; Movement independently controls kinematic position in tiles/second. Exact decimal endpoints, separate channels and original velocity restoration are tested.
- Pause is a stable list-order barrier; active intervals continue. Earlier-than-prior-Pause entries and active conflicts are diagnosed. Inactive valid drafts retain warnings, while schema corruption and active invalid scenes remain errors; imports still require resolvable mandatory references.
- Completion resumes the level or uses its explicit next-level transition. Natural completion permits one-shot tails; Stop/level exit retains cancellation ownership. Prior music restores once only while scene-owned. Old narrative/recording data are preserved and conflicting playback drivers guarded.
- Fonts: exact 8 MiB per file; 24 MiB serialized UI asset collection; up to 128 custom fonts/interfaces each. PNG dimensions/grid are checked in IHDR before decode, at most 4096×4096 individually and **16,777,216 pixels across the document** (64 MiB nominal RGBA). Existing assets plus a staged File are preflighted. This does not measure whole-editor or codec peak memory.
- Script: version 1, 2 MiB and 2,000 directions; 16 active speech boxes and 128 Director FX. Global FX is capped at 256; all five ordinary emitter paths now protect authored FX instead of blindly shifting them.
- Wrappers: at most 4096 dimensions and 65,536 patches. Impossible viewport minima are diagnosed, not silently stretched; oversized content/fixed-position overlaps warn. Editor preview buffers are at most 512×256 and mount only for the expanded Director row.
- Bitmap batches settle every pending allocation before cleanup on failure/abort. ZIP preparation owns disposal across fonts/audio/templates/packing/compression/download. Revision guards and keyed single-flight jobs reject stale/mixed output and duplicate builds; no new native-font-decoder cancellation UI is claimed.
- SW **v137** lists the new production modules/fonts, keeps app HTML/JS/CSS/templates network-only/no-store, and retains static cache behavior. This prevents stale-code revisions; not a cold-offline editor guarantee.
- Lua/LÖVE and Rust/WASM do not execute Director scenes. Located export blockers remain until actual target runtime acceptance; no script is silently dropped.

## Remaining work and mapping

Phase 51 partial: OW51.2, UI51.3, FT51.4, AD51.2, AD51.5, QA51.1, QA51.2.

Phase 52 partial: PR52.4 (remaining format/UI/device matrix). Outstanding: PR52.2 (native ports), PR52.3 (full authoring/progression/offline/audible artifacts), PR52.5 (opt-in legacy narrative styling), PR52.11 (large-script/accessibility/device measurements), PR52.13 (bulk native font codec staging).

Review section 15 traces the original R51-01–R51-11 findings and extracts R52-01–R52-03 as PR52.12–PR52.14. Fix bulk codec staging without a race/partial publish, then complete actual artifacts and device acceptance. No earlier historical backlog is implicitly closed.
