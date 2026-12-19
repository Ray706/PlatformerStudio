# PlatformerStudio Professional Technical Review & Improvement Strategy

> **Current checkpoint: review cycle 13 (section 23).** Sections 1–20 (cycles 1–10) are archived in docs/archive/review-cycles-1-10.md. Sections 21–23 hold the current findings.

> **Historical update:** 2026-10-07 — Phase 30 Stomper implementation and cross-runtime review.

---

## 1. Executive Summary

> Archived in docs/archive/review-cycles-1-10.md (section 1).

## 2. Architectural Strengths

> Archived in docs/archive/review-cycles-1-10.md (section 2).

## 3. Known Limitations & Enhancement Opportunities

> Archived in docs/archive/review-cycles-1-10.md (section 3).

## 4. Task Completion Summary

> Archived in docs/archive/review-cycles-1-10.md (section 4).

## 5. Final Recommendations

> Archived in docs/archive/review-cycles-1-10.md (section 5).

## 6. Phase 25: New Entity & Feature Audit

> Archived in docs/archive/review-cycles-1-10.md (section 6).

## 7. Current Professional Audit — 2026-08-13

> Archived in docs/archive/review-cycles-1-10.md (section 7).

## 8. Current Professional Audit — 2026-10-07

> Archived in docs/archive/review-cycles-1-10.md (section 8).

## 9. Current State Review — 2026-11-04

> Archived in docs/archive/review-cycles-1-10.md (section 9).

## 10. Professional Project Review — 2026-11-04 (review cycle 2)

> Archived in docs/archive/review-cycles-1-10.md (section 10).

## 11. Professional Project Review — 2026-11-04 (review cycle 3)

> Archived in docs/archive/review-cycles-1-10.md (section 11).

## 12. Professional Project Review — 2026-11-05 (review cycle 4)

> Archived in docs/archive/review-cycles-1-10.md (section 12).

## 13. Professional Project Review — 2026-11-06 (review cycle 5)

> Archived in docs/archive/review-cycles-1-10.md (section 13).

## 14. Professional Project Review — Phase 51

> Archived in docs/archive/review-cycles-1-10.md (section 14).

## 15. Phase 51 Rendered Verification and Follow-Up Review

> Archived in docs/archive/review-cycles-1-10.md (section 15).

## 16. Professional Project Review — Review Cycle 6 (Tasks Sweep)

> Archived in docs/archive/review-cycles-1-10.md (section 16).

## 17. Professional Project Review — Review Cycle 7 (after the PR53.1 engine split)

> Archived in docs/archive/review-cycles-1-10.md (section 17).

## 18. Professional Project Review — Review Cycle 8 (after the Tasks sweep)

> Archived in docs/archive/review-cycles-1-10.md (section 18).

## 19. Professional Project Review — Review Cycle 9 (after the Phase 55 remediation)

> Archived in docs/archive/review-cycles-1-10.md (section 19).

## 20. Professional Project Review — Review Cycle 10 (after the PR56 remediation)

> Archived in docs/archive/review-cycles-1-10.md (section 20).

## 21. Professional Project Review — Review Cycle 11 (after the PR57 remediation)

Scope: the whole workspace after the PR57 coding pass (mask composite, `mask` schema type, the real single-flight import, changelog separation, a generated task index), plus the four Critical items still open in Tasks.md. Method: the full Node suite and both service-worker checks run as CI does, the ledger and index checks, line counts, and a read of the overworld command and normalizer paths.

### 21.1 Evidence snapshot

| Measure | Result (this cycle) |
| --- | --- |
| Node suites | `sh tests/run-all.sh`: 104 of 104 passed after the service-worker cache bump to `platformer-studio-v186`. `tests/sw-coverage.mjs` and `tests/sw-behavior.mjs` pass. |
| Ledger | `node tests/task-ledger.mjs`: 342 done, 110 partial, 43 open (after the Phase 58 tasks were added). Raw top-level checkboxes now equal the ledger total (489); the 114 changelog entries moved to `docs/changelog.md`. |
| Task index | `node tests/task-index.mjs` passes. `--write-index` regenerates the open and partial lists from Tasks.md. |
| Largest modules | `editor/state.js` 2723 lines, `editor/rendering-worker.js` 2086, `editor/properties-panel.js` 1997, `editor/canvas-editor.js` 1537. |
| Review record | `Review.md` is about 150 KB over 21 sections. Tasks.md is about 3,650 lines. |

### 21.2 Findings

**R21-01 — The service-worker cache bump is a manual step that fails late (Medium, process).**
The mask fix in PR57.1 changed a precached file. `tests/sw-coverage.mjs` then failed inside the full run, after about 150 seconds, with a message that asked for `SW_AUTO_BUMP=1`. Every change to a precached file has the same cost. The fix is to check this first, so the failure is quick and the command is printed. Task PR58.1.

**R21-02 — The overworld normalizers are hand-written, so the schema does not drive normalization (High, correctness).**
`ENTITY_SCHEMA` and `LAYER_SCHEMA` validate documents, but `normalizeDocument` and `normalizeLayer` in `editor/state.js` repair them by hand. A field can therefore pass the validator and still be normalized in a different way from the schema. OW27.1 and PR34.10 stay partial for this reason. Task PR58.2.

**R21-03 — Two Critical overworld items are partial only for lack of a browser pass (High, verification).**
F27.1 (diagnostics per command, operation-level collaboration) and OW27.5 (stamp placement and undo, shortcut parity) have code and Node evidence. Neither has a browser check. The outstanding parts are small and can be checked in one session. Task PR58.3.

**R21-04 — Tasks.md is too large to read in one pass (Medium, process).**
Tasks.md is about 3,650 lines and about 490 KB. Phase 51 to 57 hold most of the text, and nearly all of it is completed history. A reader, or an agent, must page through it to find the open work. The ledger and index stay correct, but the file is hard to use. Task PR58.4.

**R21-05 — Review.md has no index of open findings (Low, process).**
Each cycle adds a section. The only way to find which findings are still open is to read the sections and the index. Task PR58.5.

**R21-06 — `editor/state.js` is still the largest module and keeps growing (Medium, maintainability).**
It holds the document store, the command handlers, normalization, validation, HUD defaults and the commit log. It has grown in each of the last three cycles (R19-06 and R20 note the growth). Splitting it along the command boundary is the change that lowers the cost of F27.1 and OW27.1. Carries PR55.3. Task PR58.6.

### 21.3 Opportunities for enhancement

- **EO21-01 — Fail fast on cache drift.** Run the service-worker check first and print the bump command. Task PR58.1.
- **EO21-02 — One source for normalization.** Derive normalization from the schema. Task PR58.2.
- **EO21-03 — Archive completed phases.** Keep open and partial work in Tasks.md and move closed phase bodies to `docs/archive/`. Task PR58.4.
- **EO21-04 — Generate the open-findings list.** Derive it from `docs/task-index.json`. Task PR58.5.

### 21.4 Verification gaps

- The mask change and the HUD defaults are still unchecked in a browser (PR57.8).
- The overworld stamp and the diagnostics per command are unchecked in a browser (PR58.3).
- Lua, Rust, the browser gate and the hosted workflow remain unrun, as in cycle 10 (PR55.6, PR55.7).

### 21.5 Task mapping

| Finding | Task |
| --- | --- |
| R21-01 | PR58.1 |
| R21-02 | PR58.2 |
| R21-03 | PR58.3 |
| R21-04 | PR58.4 |
| R21-05 | PR58.5 |
| R21-06 | PR58.6 |

---

## 22. Professional Project Review — Review Cycle 12 (after the PR58.1 and PR35.2 pre-decode passes)

Scope: the whole workspace after the cycle 11 pass, plus a focused check of the preview hang (the sandboxed preview frame and its blob script), the CSP that still allows `blob:`, the sprite and tileset import paths against PR35.2, the overworld presence work (OW27.18), and the documentation that mirrors the task index. Method: the full Node suite run alone, the task index and ledger checks, a read of the export preview, the CSP and its pinned test, and the import call sites.

### 22.1 Evidence snapshot

| Measure | Result (this cycle) |
| --- | --- |
| Node suites | `sh tests/run-all.sh`: 107 of 107 passed, after the service-worker bump to `platformer-studio-v193`. The cache check now runs first. |
| Ledger | `node tests/task-ledger.mjs`: 345 done, 109 partial, 45 open. |
| Task index | `node tests/task-index.mjs` checks the mappings. |
| Preview | The preview script is inline. The blob script fix is user-confirmed (the card clears). |
| Largest module | `editor/state.js` 2724 lines, unchanged since cycle 11. |

### 22.2 Findings

**R22-01 — The preview hang passed the whole Node suite (High, verification).**
The sandboxed preview (`export/exporter.js`, `sandbox="allow-scripts allow-popups allow-downloads"`) refused a parent-created blob script, and no test caught it. `tests/preview-trust.mjs` checks the sandbox attribute by regex, and no test loads the preview in a sandboxed frame. The fix is only proven by the user's run. Task PR34.11, which adds a browser smoke of the preview in a sandboxed frame.

**R22-02 — `blob:` is still allowed in `script-src` after the preview stopped using blob scripts (Medium, security).**
`_headers` still lists `blob:` in `script-src`, and its comment says the preview bootstrap uses blob scripts. Since the fix the preview is inline, and the render worker loads from a plain URL. The entry is pinned by `tests/security-headers.mjs`. The policy is Report-Only, so this does not block anything, but it is wider than needed. Removing it needs a browser CSP report run (PR53.8). Task PR59.2.

**R22-03 — Two image import paths decoded before the PR35.2 budget check (High, correctness; resolved this cycle).**
The shell's sprite-sheet import read the header first. The palette's sheet swap (`editor/palette.js`) and the overworld tileset import (`editor/overworld.js`) decoded the full image and only then checked size, so an over-budget file was allocated before it was refused. Both now read the header with `readImageDimensions` and call `assertSpriteBudget` before any decode. `tests/pre-decode-budget.mjs` checks the order in all three paths. The three copies of the check should share one helper. Task PR35.2 (cited as a follow-up), with PR59.1 for the shared helper.

**R22-04 — The overworld presence peer shape is assumed, not verified (Critical item, verification).**
`utils/overworld-presence.js` `peerNodeMarkers` reads each room peer as `peer.presence ?? peer` with `username` or `name`. The Websim peer shape was not confirmed, so collaborator markers may be empty in a real room. Task OW27.18 records the assumption, and the two-editor run must confirm it.

**R22-05 — The cache check ran last, after about 150 seconds (Medium, process; resolved this cycle).**
`tests/run-all.sh` now runs `tests/sw-coverage.mjs` first and prints the bump command on failure. Task PR58.1 (cycle 11 finding), closed.

**R22-06 — `docs/open-items.json` is a second copy that drifts (Low, process).**
It is a hand-copied list of the open items. It still lists PR35.8 as open after the index moved it to partial, so two machine-read files disagree. Task PR59.3.

**R22-07 — The `docs/task-audit.md` header counts are stale (Low, process).**
The header says "2026-11-06" and "313 checked, 72 partial, 28 outstanding". The ledger says 345 done, 109 partial and 45 open. Task PR59.4.

**R22-08 — The PR35.10 blocker was recorded in the audit only (Medium, process).**
The reason `undo`, `redo` and `deserializeMap` stay synchronous (about 11 history tests and their callers) was in `docs/task-audit.md`, not in Tasks.md. Tasks.md now records the blocker and the dependent tests. Task PR35.10.

### 22.3 Opportunities for enhancement

- **EO22-01 — Test the preview as a sandboxed frame.** A browser smoke that loads the preview with the exact sandbox attribute would have caught the hang. Task PR34.11.
- **EO22-02 — One source for the open-item list.** Generate `docs/open-items.json` from the index, or delete it. Task PR59.3.
- **EO22-03 — One budgeted import helper.** Sprite sheets, the palette swap and the overworld tileset should call one `checkImageBudget`. Task PR59.1.
- **EO22-04 — Tighter script policy.** Remove `blob:` from `script-src` once the browser run shows it is unused. Task PR59.2.

### 22.4 Verification gaps

- The preview fix is proven only by the user's own run. There is no automated sandboxed-frame test (PR34.11).
- The CSP reports for the preview and an exported game are not recorded in a browser run (PR53.8, PR59.2).
- The overworld peer shape and the two-editor run need a live Websim room (OW27.18).
- The PR35.2 pre-decode order is checked by source order (`tests/pre-decode-budget.mjs`), not by a decode trace in a browser.
- Lua, Rust, the browser gate and the hosted workflow remain unrun, as in cycles 10 and 11 (PR55.6, PR55.7).

### 22.5 Task mapping

| Finding | Task |
| --- | --- |
| R22-01 | PR34.11 |
| R22-02 | PR59.2 |
| R22-03 | PR35.2 (follow-up PR59.1) |
| R22-04 | OW27.18 |
| R22-05 | PR58.1 |
| R22-06 | PR59.3 |
| R22-07 | PR59.4 |
| R22-08 | PR35.10 |

### 22.6 Test result

- `sh tests/run-all.sh`: 107 of 107 passed, after the cache bump to `platformer-studio-v193`.
- `node tests/pre-decode-budget.mjs`: passes.
- `node tests/task-ledger.mjs`: 345 done, 109 partial, 45 open.


## 23. Professional Project Review — Review Cycle 13 (after the PR58.2, PR58.5 and PR59 pass)

### 23.1 Scope and method

This cycle reviews the code, the test harness, the documentation, the headers and the task tracker as they stand after the audit pass. Evidence came from the files and from these commands, all run on the current tree:

- `node tests/task-ledger.mjs`: 351 done, 110 partial, 39 open before this cycle's new tasks.
- `node tests/task-ledger.mjs --open-findings`: 52 review findings still map to an open or partial task.
- `node tests/schema-agreement.mjs` (new) and `node tests/schema-repairs.mjs`: pass.
- `sh tests/run-all.sh`: 111 Node suites, all pass after the cache bump to `platformer-studio-v197`.
- Line counts for `editor/*.js`, `Tasks.md` and `Review.md`; a count of test files that read source text or copy the `fast-json-patch` stub; a search for `innerHTML` in the editor; a read of `_headers` and `tests/typecheck-strict-baseline.json`.

### 23.2 Findings

**R23-01 (High, Editor): editor/state.js is still 2,721 lines.** PR58.2 moved the layer scalars to the schema, but the store, the command handlers, normalization, validation and the commit log remain in one module. This is the largest single file in the editor, and every change to it reloads the same surface. The split (PR58.6) is still open. Task PR58.6.

**R23-02 (Medium, Docs): Tasks.md is 3,743 lines.** The file keeps the full text of every completed phase, so a reader has to scroll past closed work to reach open items. PR58.4 proposes archiving completed phase bodies with one-line pointers. Task PR58.4.

**R23-03 (High, Security): the CSP is still report-only.** `_headers` sends `Content-Security-Policy-Report-Only` and keeps `'unsafe-eval'` and a `sha256` hash in `script-src`. The PR59.2 note is now consistent: `script-src` carries no `blob:` source. Enforcement still waits for a browser report run on a deployed URL, because the preview host sends no CSP header. Task PR59.2.

**R23-04 (Medium, Tests): the editor-state loader is copied into the tests.** 25 test files copy the same `fast-json-patch` stub and `localStorage` shim. The new `tests/schema-agreement.mjs` needed the same block, which shows the cost. A shared helper would keep the stub in one place. Task PR60.1.

**R23-05 (Medium, Tests): 31 of 111 Node suites read source text.** Many of these assertions only prove that a string appears in a file. They pass after a behaviour regresses and fail after a harmless rename. Some are useful contracts (headers, the cache list, the build format), so each one needs a decision: keep it as a labelled contract, or replace it with a behaviour check. Task PR60.2.

**R23-06 (Medium, Editor): six editor modules exceed 1,200 lines.** The sizes are editor/state.js 2,721, editor/rendering-worker.js 2,086, editor/properties-panel.js 1,997, editor/canvas-editor.js 1,537, editor/entities-panel.js 1,371 and editor/overworld.js 1,322. No check limits file size, so the list grows without any signal. Task PR60.3.

**R23-07 (Low, Docs): Review.md keeps every cycle.** It is 1,580 lines and about 158 KB, with 104 headings across 13 cycles. Each cycle appends, which makes the file harder to read and to search. Closed cycles can move to an archive with the finding IDs still resolvable. Task PR60.4.

**R23-08 (Medium, Build): the strict typecheck baseline records 57 errors in editor/state.js.** `tests/typecheck-strict-baseline.json` lists 32 of them as TS7053 and TS2783, and 25 in utils/assets.js. The baseline is a ratchet, but nothing lowers it when an error is fixed. Task PR60.5.

**R23-09 (Medium, Editor): normalization is only partly schema-driven.** `repairLayerScalars` now covers the layer scalars. `normalizeDocument` still writes width, height, tileSize, bgColor, editor state, the overworld and level fields, and the entity repairs by hand. A repair for one field can still drift from the validator. Task PR58.2 (partial).

**R23-10 (Medium, Verification): the browser-only acceptance steps have not run.** The 390 by 844 touch gesture (PR34.2), the screen-reader, iframe-focus and phone checks (PR34.3), the CSP report (PR59.2) and the black-canvas reproduction (PR33.13) are all still open. The Node suites cannot prove them. Tasks PR34.2 and PR34.3.

### 23.3 Verified strengths (no task)

- `innerHTML` does not appear in any editor module, so the editor builds its DOM without string injection.
- The ZIP export path has per-stage failure injection (PR35.9, PR33.4) and checks that tile bitmaps are closed once.
- The task tracker is now consistent: `task-ledger` counts, the audit header, `docs/open-items.json` and the index agree, and `tests/task-index.mjs` enforces it.

### 23.4 Verification gaps

- The browser passes listed in R23-10 are not run.
- The real IndexedDB path (PR35.3) is still tested only against the model, so the F-40 coverage claim remains partial.
- `tests/typecheck-strict-baseline.json` is not reduced by any check (R23-08).

### 23.5 Task mapping

| Finding | Task |
| --- | --- |
| R23-01 | PR58.6 |
| R23-02 | PR58.4 |
| R23-03 | PR59.2 |
| R23-04 | PR60.1 |
| R23-05 | PR60.2 |
| R23-06 | PR60.3 |
| R23-07 | PR60.4 |
| R23-08 | PR60.5 |
| R23-09 | PR58.2 |
| R23-10 | PR34.2 |

### 23.6 Test result

- `sh tests/run-all.sh`: 111 of 111 Node suites passed after the schema change and the cache bump to `platformer-studio-v197`.
- `node tests/schema-agreement.mjs`: passes.
- `node tests/task-ledger.mjs`: 351 done, 110 partial, 39 open before the Phase 60 tasks were added.

