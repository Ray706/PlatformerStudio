// Source-text contract (PR60.2): the HTML preview and the exporter are checked as text, because they are classic templates and exporter code wired by name. Liquid draws in the editor worker are checked by running it in a VM (tests/helpers/worker-harness.mjs).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';
import { loadRenderingWorker, drawImages } from './helpers/worker-harness.mjs';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');

const rectsOverlap = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const getPlayerDamageHitbox = p => ({ x: p.x, y: p.y, w: p.w, h: p.h });

const hazardSource = stripModule(await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl'));
const hazards = new Function('rectsOverlap', 'getPlayerDamageHitbox', hazardSource + '\nreturn { rrIsHazard, rrCreateHazard, rrCollide };')(rectsOverlap, getPlayerDamageHitbox);

const TS = 16;
const makeGame = () => ({
  tileSize: TS, map: { width: 200, height: 40 }, physicsScale: 1, characterConfigs: {}, enemies: [], hurts: [],
  keys: new Set(), isSolid: () => false, isKeyDown: () => false,
  hurtPlayer(category) { this.hurts.push(category); },
  resolveEntityTileId: e => 'tile-' + e.subtype, _getEntityPrefix: () => 'player'
});
const makeLiquid = (game, subtype, width = 1, height = 1) =>
  hazards.rrCreateHazard(game, { type: 'obstacle', subtype, x: 64, y: 96, w: TS, h: TS, props: { width, height } }, { props: { width, height } });

// 1. Palette: twelve liquids with the right source, top tile and size defaults.
const palSource = stripModule(await read('editor/entities-panel.js'));
const stub = { on: () => () => {} };
const ENTITY_DEFS = new Function('state', 'events', 'html', 'render', 'useState', 'useEffect', 'useRef', 'useMemo',
  palSource + '\nreturn ENTITY_DEFS;')({}, stub, () => '', () => {}, () => {}, () => {}, () => {}, () => {});
const expected = {
  k16_lava: ['Kenney 16x16', 'lava-top'], k16_lava_b: ['Kenney 16x16', 'lava-top-b'], k16_water: ['Kenney 16x16', 'water-top'],
  k16_water_b: ['Kenney 16x16', 'water-top-b'], k16_oil: ['Kenney 16x16', 'oil-top'], k16_slime: ['Kenney 16x16', 'slime-top'],
  kpp_water: ['Kenney Pixel Platformer', 'kenney-pixel-platformer-16:Water-Frame-1'],
  kpp_green_sludge: ['Kenney Pixel Platformer', 'kenney-pixel-platformer-16:Green-Sludge-Frame-1'],
  k11_water: ['Kenney Platformer 1.1', 'water_top'], k11_water_b: ['Kenney Platformer 1.1', 'water_top_low'],
  k11_lava: ['Kenney Platformer 1.1', 'lava_top'], k11_lava_b: ['Kenney Platformer 1.1', 'lava_top_low']
};
const liquidDefs = ENTITY_DEFS.filter(def => !def.artRotation && Object.hasOwn(expected, def.subtype));
assert.equal(liquidDefs.length, Object.keys(expected).length, 'every liquid palette entry is listed');
for (const [subtype, [source, top]] of Object.entries(expected)) {
  const def = liquidDefs.find(d => d.subtype === subtype);
  assert(def, subtype + ' has a palette entry');
  assert.equal(def.source, source, subtype + ' source');
  assert.equal(def.type, 'obstacle', subtype + ' type');
  assert.equal(def.defaultTileId, top, subtype + ' top tile');
  assert.equal(def.defaultProps.width, 1, subtype + ' width default');
  assert.equal(def.defaultProps.height, 1, subtype + ' height default');
  assert(hazards.rrIsHazard({ subtype }), subtype + ' is in the hazard list');
}

// 2. Size: width and height are cells of tileSize.
{
  const game = makeGame();
  const lava = makeLiquid(game, 'k16_lava', 3, 2);
  assert.equal(lava.w, 3 * TS, 'lava spans width cells');
  assert.equal(lava.h, 2 * TS, 'lava spans height cells');
  const sludge = makeLiquid(game, 'kpp_green_sludge', 4, 1);
  assert.equal(sludge.w, 4 * TS, 'green sludge spans width cells');
  assert.equal(sludge.h, TS, 'green sludge spans height cells');
  const water = makeLiquid(game, 'kpp_water', 2, 3);
  assert.equal(water.w, 2 * TS, 'water spans width cells');
  assert.equal(water.h, 3 * TS, 'water spans height cells');
  const lavaA = makeLiquid(game, 'k11_lava', 3, 2);
  assert.equal(lavaA.w, 3 * TS, 'Platformer 1.1 lava spans width cells');
  assert.equal(lavaA.h, 2 * TS, 'Platformer 1.1 lava spans height cells');
}

// 3. Damage: lava, lava B and green sludge hurt on contact; water, water B, oil and slime never do.
{
  for (const subtype of ['k16_lava', 'k16_lava_b', 'kpp_green_sludge', 'k11_lava', 'k11_lava_b']) {
    const game = makeGame();
    const liquid = makeLiquid(game, subtype, 2, 2);
    hazards.rrCollide(game, liquid, { x: liquid.x + 4, y: liquid.y + 4, w: 12, h: 12 });
    assert.deepEqual(game.hurts, ['hazard'], subtype + ' hurts the player');
  }
  for (const subtype of ['k16_water', 'k16_water_b', 'k16_oil', 'k16_slime', 'kpp_water', 'k11_water', 'k11_water_b']) {
    const game = makeGame();
    const liquid = makeLiquid(game, subtype, 2, 2);
    hazards.rrCollide(game, liquid, { x: liquid.x + 4, y: liquid.y + 4, w: 12, h: 12 });
    assert.deepEqual(game.hurts, [], subtype + ' does not hurt the player');
  }
}

// 4. HTML preview: both Pixel Platformer liquids cycle two frames and use a centre tile below (renderer template, checked as text).
const renderer = await read('export/templates/renderer.js.tpl');
const rendererLiquids = renderer.slice(renderer.indexOf('drawKenneyLiquid(ent, ex, ey, ts) {'), renderer.indexOf('drawRockyRoadsLava(ent, ex, ey, ts) {'));
for (const name of ['Water-Frame-1', 'Water-Frame-2', 'Water-Center', 'Green-Sludge-Frame-1', 'Green-Sludge-Frame-2', 'Green-Sludge-Center']) {
  assert(rendererLiquids.includes('kenney-pixel-platformer-16:' + name), 'HTML preview draws ' + name);
}
assert.match(rendererLiquids, /const topTile = tiles\.top\[Math\.floor\(\(ent\._rrClock \|\| 0\) \* 4\) % tiles\.top\.length\];/, 'HTML preview cycles the top row on the hazard clock');
assert.match(rendererLiquids, /r === 0 \? topTile : tiles\.bottom/, 'HTML preview draws the centre tile below the top row');

// 5. Editor worker: run it. Every liquid is drawn in cells: the top row uses the top tile, lower rows use the body tile.
const LIQUID_TILES = [
  { id: 'lava-top', sw: 16 }, { id: 'lava-top-b', sw: 15 }, { id: 'lava-bottom', sw: 8 }, { id: 'lava-bottom-b', sw: 7 },
  { id: 'water-top', sw: 16 }, { id: 'water-top-b', sw: 15 }, { id: 'water-bottom', sw: 8 }, { id: 'water-bottom-b', sw: 7 },
  { id: 'oil-top', sw: 16 }, { id: 'oil-bottom', sw: 8 }, { id: 'slime-top', sw: 16 }, { id: 'slime-bottom', sw: 8 },
  { id: 'kenney-pixel-platformer-16:Water-Frame-1', sw: 16 }, { id: 'kenney-pixel-platformer-16:Water-Frame-2', sw: 12 },
  { id: 'kenney-pixel-platformer-16:Water-Center', sw: 8 },
  { id: 'kenney-pixel-platformer-16:Green-Sludge-Frame-1', sw: 16 }, { id: 'kenney-pixel-platformer-16:Green-Sludge-Frame-2', sw: 12 },
  { id: 'kenney-pixel-platformer-16:Green-Sludge-Center', sw: 8 },
  { id: 'water_top', sw: 16 }, { id: 'water_top_low', sw: 15 }, { id: 'water', sw: 8 },
  { id: 'lava_top', sw: 16 }, { id: 'lava_top_low', sw: 15 }, { id: 'lava', sw: 8 }
];
const worker = loadRenderingWorker();
const CELL = 4;
// Draws one liquid entity of width x height cells at tile (4, 4), at worker time `now` (ms).
function drawLiquid(subtype, tileId, width, height, now) {
  const result = worker.renderEntities({
    tileSize: TS, tiles: LIQUID_TILES, now,
    entities: [{ id: 'e', type: 'obstacle', subtype, tileId, x: CELL, y: CELL, w: TS, h: TS, props: { layerId: 'E', width, height } }],
  });
  assert.deepEqual(result.errors, [], subtype + ' draws without errors');
  return drawImages(result.calls);
}
// The source size of each cell in a row, as a list of rows: [[16, 16, 16], [8, 8, 8]].
function rowsOf(draws) {
  const rows = new Map();
  for (const d of draws) {
    const row = Math.round((d.dy - CELL * TS) / TS);
    rows.set(row, [...(rows.get(row) ?? []), d.sw]);
  }
  return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, sw]) => sw);
}

// Pixel Platformer liquids: the top frame cycles on the worker clock (250 ms per frame).
assert.deepEqual(rowsOf(drawLiquid('k16_lava', 'lava-top', 3, 2, 1000)), [[16, 16, 16], [8, 8, 8]], 'lava 3x2: top row, then body');
assert.deepEqual(rowsOf(drawLiquid('k16_water', 'water-top', 2, 3, 1000)), [[16, 16], [8, 8], [8, 8]], 'water 2x3: one top row, two body rows');
assert.deepEqual(rowsOf(drawLiquid('k16_water_b', 'water-top-b', 1, 1, 1000)), [[15]], 'single B water cell uses the top tile only');
assert.deepEqual(rowsOf(drawLiquid('k11_lava_b', 'lava_top_low', 2, 2, 1000)), [[15, 15], [8, 8]], 'Platformer 1.1 lava B top row, then body');
assert.deepEqual(rowsOf(drawLiquid('k11_water', 'water_top', 1, 2, 1000)), [[16], [8]], 'Platformer 1.1 water 1x2');
assert.deepEqual(rowsOf(drawLiquid('kpp_green_sludge', 'kenney-pixel-platformer-16:Green-Sludge-Frame-1', 4, 1, 1000)), [[16, 16, 16, 16]], 'green sludge 4x1 top row');

// Frame choice: the worker clock is in ms, so 250 ms steps to the second frame, and 500 ms wraps back.
const frame = now => drawLiquid('kpp_water', 'kenney-pixel-platformer-16:Water-Frame-1', 1, 1, now).map(d => d.sw);
assert.deepEqual(frame(1000), [16], 'Water frame 1 at 1000 ms');
assert.deepEqual(frame(250), [12], 'Water frame 2 at 250 ms');
assert.deepEqual(frame(500), [16], 'Water frame 1 again at 500 ms');

// Cell counts are clamped to 1..40 (widths below 1 draw one cell, wider than 40 draw forty).
assert.equal(drawLiquid('k16_water', 'water-top', 0, 1, 1000).length, 1, 'width 0 draws one cell');
assert.equal(drawLiquid('k16_water', 'water-top', 100, 1, 1000).length, 40, 'width 100 draws forty cells');

// Exporter packaging (exporter code, checked as text).
const workerSource = await read('editor/rendering-worker.js');
const exporter = await read('export/exporter.js');
assert.match(exporter, /K16_LIQUID_EXPORT_TILE_IDS\.forEach/, 'exporter packs liquid tiles');
for (const name of ['Water-Frame-1', 'Water-Frame-2', 'Water-Center', 'Green-Sludge-Frame-1', 'Green-Sludge-Frame-2', 'Green-Sludge-Center']) {
  assert(exporter.includes('kenney-pixel-platformer-16:' + name), 'exporter packs ' + name);
}
assert.match(exporter, /startsWith\('k11_'\)\) K16_LIQUID_EXPORT_TILE_IDS/, 'exporter packs Platformer 1.1 liquids');
for (const [name, top, body] of [['water', 'water_top', 'water'], ['water_b', 'water_top_low', 'water'], ['lava', 'lava_top', 'lava'], ['lava_b', 'lava_top_low', 'lava']]) {
  assert(exporter.includes(`'${top}'`) && exporter.includes(`'${body}'`), `exporter packs ${top} and ${body}`);
  assert(rendererLiquids.includes(`k11_${name}: { top: ['${top}'], bottom: '${body}' }`), `HTML preview draws k11_${name}`);
}

// 6. Regression: Pixel Platformer trees (kpp_tree_*) are decorations, not liquids, so no liquid branch may match them by prefix.
for (const [file, src] of [['renderer', renderer], ['worker', workerSource], ['exporter', exporter]]) {
  assert(!src.includes("startsWith('kpp_')"), file + ' does not match kpp_ by prefix');
}
assert(!renderer.includes("startsWith('kpp_')") && !(await read('editor/properties-panel.js')).includes("startsWith('kpp_')"), 'properties panel does not match kpp_ by prefix');
for (const subtype of ['kpp_tree_green', 'kpp_tree_orange', 'kpp_tree_trunk']) {
  assert(!Object.hasOwn(expected, subtype), subtype + ' is not a liquid');
}

console.log('kenney-liquids: all checks passed');
