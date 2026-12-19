// Source-text contract (PR60.2): Rust runtime contract: checks that the Rust export contains the placement calls; the Rust runtime is not run in Node.
// Composite and non-square sprites in the Rust export. The HTML renderer fits a
// frame inside its cell keeping the aspect ratio (or draws it at a fixed pixel
// scale), aligns it vertically, and draws composite entities from their parts and
// stacked top tile. The Rust runtime must do the same instead of squeezing every
// frame into one square cell.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRustProjectFiles, entityRenderInfo } from '../export/rust-export.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rendererSource = (await readFile(path.join(root, 'export/templates/renderer.js.tpl'), 'utf8'))
  .replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const Renderer = new Function(rendererSource + '\nreturn Renderer;')();

// JS port of the Rust draw_sprite placement (kept line-for-line with the Rust source).
function rustPlacement({ sw, sh, cellW, cellH, align, pixelScale }) {
  const scale = pixelScale ?? Math.min(cellW / sw, cellH / sh);
  const drawW = sw * scale;
  const drawH = sh * scale;
  const offsetY = align === 'center' ? (cellH - drawH) * 0.5 : align === 'bottom' ? cellH - drawH : 0;
  return { x: (cellW - drawW) * 0.5, y: offsetY, w: drawW, h: drawH };
}

function htmlPlacement({ sw, sh, cellW, cellH, align, pixelScale }) {
  const calls = [];
  const ctx = new Proxy({ drawImage: (img, sx, sy, w, h, dx, dy, dw, dh) => calls.push({ x: dx, y: dy, w: dw, h: dh }) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
  const renderer = new Renderer({ width: 960, height: 540, getContext: () => ctx }, {}, cellW,
    { imgs: [{}], mapping: { w: { atlasIndex: 0, ax: 0, ay: 0, aw: sw, ah: sh } } }, 'nearest', {});
  renderer.drawTile('w', 0, 0, cellW, cellH, align, false, pixelScale ?? 0);
  return calls[0];
}

const cases = [
  { name: 'tall frame, bottom', sw: 24, sh: 32, cellW: 16, cellH: 16, align: 'bottom' },
  { name: 'tall narrow frame, center', sw: 16, sh: 32, cellW: 16, cellH: 16, align: 'center' },
  { name: 'wide frame, bottom', sw: 32, sh: 16, cellW: 16, cellH: 16, align: 'bottom' },
  { name: 'wide frame, top', sw: 32, sh: 16, cellW: 16, cellH: 16, align: 'top' },
  { name: 'square frame fills the cell', sw: 16, sh: 16, cellW: 16, cellH: 16, align: 'top' },
  { name: 'fixed pixel scale (decoration), bottom', sw: 8, sh: 24, cellW: 32, cellH: 32, align: 'bottom', pixelScale: 2 }
];
for (const c of cases) {
  const expected = htmlPlacement(c);
  const actual = rustPlacement(c);
  assert.deepEqual({ x: actual.x, y: actual.y, w: actual.w, h: actual.h }, expected, 'Rust placement matches the HTML renderer: ' + c.name);
}
// The old behavior stretched every frame to the cell; a 24x32 frame must keep its aspect.
assert.notDeepEqual(rustPlacement(cases[0]).w / rustPlacement(cases[0]).h, 1, 'non-square frames are not forced square');

// The Rust source implements exactly that math and composite drawing.
const bundle = buildRustProjectFiles({
  name: 'Composite', format: 'rust',
  mapData: {
    project: { name: 'C', activeLevelId: 'l', levels: [{
      id: 'l', name: 'L', width: 10, height: 10, tileSize: 16, layers: [],
      entities: [
        { id: 'p', type: 'player', subtype: 'player', x: 16, y: 16, tileId: 'player_body', props: { kenney16PlayerTopTileId: 'player_head' } },
        { id: 'd', type: 'decoration', subtype: 'deco', x: 32, y: 32, props: { kenneyPixelPlatformerParts: [{ tileId: 'tree_a', x: 0, y: -2 }, { tileId: 'tree_b', x: 0, y: -1 }, { tileId: 'tree_c', x: 0, y: 0 }], kenneyPixelPlatformerFlipY: true } },
        { id: 'b', type: 'obstacle', subtype: 'moving_platform', x: 48, y: 48, tileId: 'plat' },
        { id: 'e', type: 'enemy', subtype: 'slime', x: 64, y: 64, tileId: 'slime', props: { verticalAlign: 'center' } }
      ]
    }] },
    atlas: { files: [], mapping: {} }
  }
});
const source = bundle.files['src/main.rs'];
for (const needle of [
  'fn draw_sprite(',
  'place.pixel_scale.unwrap_or_else(|| (place.cell_w / sw).min(place.cell_h / sh))',
  'Align::Bottom => place.cell_h - draw_h',
  'Align::Center => (place.cell_h - draw_h) * 0.5',
  'let draw_x = x + (place.cell_w - draw_w) * 0.5;',
  'fn draw_entity(',
  'pixel_scale: Some(tile_size / 16.0)',
  'r.get("topTileId")',
  'y - tile_size, &base',
  'flip_x: place.flip_x',
  'draw_entity(&map, &atlases, Some(tile_id), Some("player"), player_render'
]) assert(source.includes(needle), 'Rust runtime contains: ' + needle);
assert(!source.includes('dest_size: Some(vec2((right - left).max(1.0), (bottom - top).max(1.0))),\n        source: Some(Rect::new(sx, sy, sw, sh)),\n        ..Default::default()'), 'sprites are no longer stretched to a single cell');

const level = JSON.parse(bundle.files['map.json']).project.levels[0];
const byId = Object.fromEntries(level.entities.map(entity => [entity.id, entity.render]));
assert.deepEqual(byId.p, { verticalAlign: 'bottom', topTileId: 'player_head' }, 'player carries its stacked top tile');
assert.deepEqual(byId.d.parts, [{ tileId: 'tree_a', x: 0, y: -2 }, { tileId: 'tree_b', x: 0, y: -1 }, { tileId: 'tree_c', x: 0, y: 0 }], 'decoration carries its parts');
assert.equal(byId.d.flipY, true);
assert.equal(byId.b.verticalAlign, 'top', 'platform-like subtypes align to the top, like getRuntimeEntityVerticalAlign');
assert.equal(byId.e.verticalAlign, 'center', 'an explicit verticalAlign prop wins');
assert.deepEqual(entityRenderInfo({ subtype: 'coin', props: { kenney16DoorTopTileId: 'door_top' } }), { verticalAlign: 'bottom', topTileId: 'door_top' }, 'door top tile is exported');

console.log('sprite-placement: Rust sprites keep their aspect ratio and composite entities draw from their parts');
