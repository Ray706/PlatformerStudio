// PR35.2: aggregate project and canvas allocation budgets. Refuses oversized
// multi-level, layer, tile-size and whole-document inputs before any allocation,
// keeps the live state and history unchanged, and names the budget that failed.
// Loads the real utils/document-schema.js and editor/state.js in Node.
// Run: node tests/project-budget.mjs
// Source-text contract (PR60.2): checks the exporter collector order (budget before createImageBitmap); the budget functions are tested above.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// PR35.5 / F-42: the vendored real JSON-patch library, not a throwing stub (see installEditorStubs).
installEditorStubs({ jsonPatch: 'vendored' });

globalThis.window ??= globalThis;

const schema = await import(pathToFileURL(path.join(root, 'utils/document-schema.js')).href);
const { state, commit, undo, resizeMap, normalizeDocument, deserializeMap } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { assertProjectBudget, isWithinProjectBudget, assertTileSizeBudget, MAX_PROJECT_CELLS, MAX_PROJECT_DOCUMENTS, MAX_TILE_SIZE, MAX_DOCUMENT_CELLS } = schema;

// 1. The ordinary 2048x256x7 benchmark fixture is admitted, alone and with a second level.
assert.doesNotThrow(() => assertProjectBudget([{ width: 2048, height: 256, layerCount: 7 }]));
assert.doesNotThrow(() => assertProjectBudget([{ width: 2048, height: 256, layerCount: 7 }, { width: 40, height: 15, layerCount: 3 }]));

// 2. Many levels that are each within the document budget but exceed the project budget are refused, and the message names the project limit.
const big = { width: 2048, height: 1024, layerCount: 1 }; // 2M cells each
assert.equal(isWithinProjectBudget([big, big]), true, 'two 2M-cell levels fit the 16M project budget');
assert.equal(isWithinProjectBudget([big, big, big, big, big, big, big, big, big]), false, 'nine 2M-cell levels exceed it');
assert.throws(() => assertProjectBudget([big, big, big, big, big, big, big, big, big]), err => /total cells across all levels/.test(err.message));

// 3. Document count is capped.
const many = Array.from({ length: MAX_PROJECT_DOCUMENTS + 1 }, () => ({ width: 1, height: 1, layerCount: 1 }));
assert.throws(() => assertProjectBudget(many), err => /document limit/.test(err.message));
assert.doesNotThrow(() => assertProjectBudget(many.slice(0, MAX_PROJECT_DOCUMENTS)));

// 4. A single over-budget document is still refused with the per-document message.
assert.throws(() => assertProjectBudget([{ width: 20481, height: 1, layerCount: 1 }]), err => /allocation limit/.test(err.message));
assert.throws(() => assertProjectBudget([{ width: 4096, height: 4096, layerCount: 2 }]), err => /allocation limit/.test(err.message));
assert.equal(MAX_PROJECT_CELLS, 4 * MAX_DOCUMENT_CELLS);

// 5. Tile size: values up to the limit pass; larger values are refused.
assert.doesNotThrow(() => assertTileSizeBudget(MAX_TILE_SIZE));
assert.doesNotThrow(() => assertTileSizeBudget(32));
assert.doesNotThrow(() => assertTileSizeBudget(NaN), 'non-numeric values keep the old fallback');
assert.throws(() => assertTileSizeBudget(MAX_TILE_SIZE + 1), err => /Tile size/.test(err.message));
assert.throws(() => assertTileSizeBudget(1_000_000), err => /Tile size/.test(err.message));

// Live editor state: a project of one 40x15 level.
const grid = (w, h) => Array.from({ length: h }, () => new Array(w).fill(null));
state.map = normalizeDocument({ id: 'lvl', name: 'L', width: 40, height: 15, tileSize: 32, layers: [{ id: 'L1', name: 'Ground', type: 'tile', data: grid(40, 15) }] }, 'level');
state.project = { ...(state.project || {}), levels: [state.map], activeLevelId: 'lvl' };
const before = { width: state.map.width, height: state.map.height, layers: state.map.layers.length, revision: state.revision, historyLength: state.history?.length };

// 6. Resize past the project budget is refused, returns false from the command, and leaves state untouched.
assert.equal(resizeMap(20480, 20480), false, 'whole-document size refused by the command');
assert.equal(state.map.width, before.width);
assert.equal(state.map.height, before.height);
assert.equal(state.revision, before.revision, 'no revision bump on refusal');

// 7. Commit-level refusal: an over-budget LEVEL_ADD throws before anything changes.
const extraLevels = Array.from({ length: 8 }, (_, i) => ({ id: 'big' + i, name: 'B' + i, width: 2048, height: 1024, tileSize: 32, layers: [{ id: 'x', type: 'tile', data: [] }] }));
state.project.levels = [state.map, ...extraLevels.slice(0, 7)];
const levelsBefore = state.project.levels.length;
const revBefore = state.revision;
assert.throws(() => commit('LEVEL_ADD', { id: 'overflow', name: 'O', width: 2048, height: 1024, tileSize: 32, layers: [{ id: 'l', type: 'tile', data: [] }] }), err => /total cells|allocation limit/.test(err.message));
assert.equal(state.project.levels.length, levelsBefore, 'no level added on refusal');
assert.equal(state.revision, revBefore, 'revision unchanged');

// 8. Oversized tile size is refused for settings updates and new levels; the old value survives.
const tileBefore = state.map.tileSize;
assert.throws(() => commit('MAP_SETTINGS_UPDATE', { tileSize: MAX_TILE_SIZE + 1 }), err => /Tile size/.test(err.message));
assert.equal(state.map.tileSize, tileBefore);
assert.throws(() => commit('LEVEL_ADD', { id: 'ts', name: 'T', width: 4, height: 4, tileSize: 100000, layers: [] }), err => /Tile size/.test(err.message));

// 9. Ordinary edits still work and undo still restores the earlier size.
state.project.levels = [state.map];
assert.equal(resizeMap(44, 16), true);
assert.equal(state.map.width, 44);
await undo();
assert.equal(state.map.width, before.width, 'undo restores width after an admitted resize');



// 10. Refused commands keep the undo target: the last admitted edit is the one undone.
commit('MAP_SETTINGS_UPDATE', { bgColor: '#abcdef' }, true);
state.project.levels = [state.map];
const overworldBefore = JSON.stringify(state.overworld);
assert.throws(() => commit('OVERWORLD_SET', { width: 4096, height: 4096, tileSize: 32, layers: [{ id: 'o1', name: 'O', type: 'tile', data: [] }, { id: 'o2', name: 'P', type: 'tile', data: [] }] }), err => /limit/.test(err.message));
assert.equal(JSON.stringify(state.overworld), overworldBefore, 'refused overworld replacement leaves the overworld unchanged');
assert.throws(() => commit('LEVEL_ADD', { id: 'huge', name: 'H', width: 20481, height: 1, tileSize: 32, layers: [] }), err => /limit/.test(err.message));
assert.equal(state.map.bgColor, '#abcdef', 'refused commands did not touch the live map');
const sizeBeforeResize = [state.map.width, state.map.height];
assert.equal(await resizeMap(20481, 1), false, 'refused MAP_RESIZE reports false');
assert.deepEqual([state.map.width, state.map.height], sizeBeforeResize, 'refused MAP_RESIZE keeps the map size');
await undo();
assert.notEqual(state.map.bgColor, '#abcdef', 'undo reverts the last admitted edit, not a refused one');

// 11. Import through deserializeMap: an over-budget project is refused before any state is replaced.
const levelsBeforeImport = state.project.levels;
const overImport = { project: { levels: Array.from({ length: 9 }, (_, i) => ({ id: 'i' + i, name: 'I' + i, width: 2048, height: 1024, tileSize: 32, layers: [{ id: 'a', name: 'A', type: 'tile', data: [] }] })) } };
await assert.rejects(deserializeMap(overImport), err => /limit|budget/i.test(err.message));
assert.equal(state.project.levels, levelsBeforeImport, 'refused import keeps the live level list');
assert.equal(state.isProcessingAssets, false, 'refused import does not leave the asset lock set');

// 11b. Imported tile sizes: an oversized level or overworld tileSize is refused before any state is replaced.
const overworldBeforeImport = state.overworld;
const tileLevelImport = { project: { levels: [{ id: 't1', name: 'T1', width: 8, height: 8, tileSize: MAX_TILE_SIZE + 1, layers: [] }] } };
await assert.rejects(deserializeMap(tileLevelImport), err => /Tile size/.test(err.message));
assert.equal(state.project.levels, levelsBeforeImport, 'refused level tile size keeps the live level list');
const tileOverworldImport = { project: { levels: [{ id: 't2', name: 'T2', width: 8, height: 8, tileSize: 32, layers: [] }], overworld: { id: 'ow', name: 'OW', width: 8, height: 8, tileSize: MAX_TILE_SIZE + 1, layers: [] } } };
await assert.rejects(deserializeMap(tileOverworldImport), err => /Tile size/.test(err.message));
assert.equal(state.overworld, overworldBeforeImport, 'refused overworld tile size keeps the live overworld');
assert.equal(state.project.levels, levelsBeforeImport, 'refused overworld tile size keeps the live level list');

// 6. Sprite sheets: each side and the summed pixel count are capped; within the limits they pass.
const { assertSpriteBudget, MAX_SPRITE_SIDE, MAX_SPRITE_TOTAL_PIXELS } = schema;
const sheet = (width, height) => ({ name: 'sheet', img: { width, height } });
assert.doesNotThrow(() => assertSpriteBudget([sheet(2048, 2048), sheet(1024, 1024)]));
assert.throws(() => assertSpriteBudget([sheet(MAX_SPRITE_SIDE + 1, 16)]), err => /side limit/.test(err.message));
assert.throws(() => assertSpriteBudget([sheet(16, MAX_SPRITE_SIDE + 1)]), err => /side limit/.test(err.message));
const sideSheet = Math.floor(Math.sqrt(MAX_SPRITE_TOTAL_PIXELS / 2));
assert.doesNotThrow(() => assertSpriteBudget([sheet(sideSheet, sideSheet), sheet(sideSheet, sideSheet)]));
assert.throws(() => assertSpriteBudget([sheet(sideSheet, sideSheet), sheet(sideSheet, sideSheet), sheet(64, 64)]), err => /total pixels/.test(err.message));
// 7. Export atlases: the summed area of the distinct tiles is capped before any bitmap is allocated.
const { assertAtlasBudget, MAX_ATLAS_TOTAL_PIXELS } = schema;
const tile = (sw, sh) => ({ sw, sh });
assert.doesNotThrow(() => assertAtlasBudget([]));
assert.doesNotThrow(() => assertAtlasBudget(Array.from({ length: 2000 }, () => tile(16, 16))));
assert.doesNotThrow(() => assertAtlasBudget([tile(MAX_ATLAS_TOTAL_PIXELS, 1)]));
assert.throws(() => assertAtlasBudget([tile(MAX_ATLAS_TOTAL_PIXELS, 1), tile(1, 1)]), err => /atlas limit/.test(err.message));
assert.throws(() => assertAtlasBudget(Array.from({ length: 200000 }, () => tile(256, 256))), err => /atlas limit/.test(err.message));

// 8. Exporter wiring: the budget runs in the shared tile collector, before any createImageBitmap call.
const exporterSource = readFileSync(path.join(root, 'export/exporter.js'), 'utf8');
const collector = exporterSource.slice(exporterSource.indexOf('async function collectUsedTileBitmaps'), exporterSource.indexOf('function closeTileBitmaps'));
assert.ok(collector.indexOf('assertAtlasBudget(') > 0, 'collector checks the atlas budget');
assert.ok(collector.indexOf('assertAtlasBudget(') < collector.indexOf('createImageBitmap('), 'atlas check precedes bitmap creation');

console.log('project-budget: all checks passed (aggregate, document-count, tile-size, command refusal, sprite sheets, export atlas wiring)');
