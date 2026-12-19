// Source-text contract (PR60.2): Build wiring: checks that exporter.js concatenates the surface template into the engine bundle. The helper behaviour is checked in code.
// Node checks for the Pixel Frog sand, mud and ice helpers (Phase 43).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const src = await readFile(new URL('../export/templates/pixel-frog-surfaces.js.tpl', import.meta.url), 'utf8');
const api = new Function(src + '\nreturn { PF_SURFACE_CONTROL, PF_SURFACE_TILE_IDS, PF_SURFACE_PARTICLE_TILE_IDS, isPixelFrogSurface, pixelFrogSurfaceControl, pixelFrogSurfaceTiles, pixelFrogSurfaceCells, drawPixelFrogSurfaceBlock, stepPixelFrogSink, stepPixelFrogSurfaceSpeed };')();

// Subtypes and tile ids
assert.equal(api.isPixelFrogSurface({ subtype: 'pf_sand' }), true);
assert.equal(api.isPixelFrogSurface({ subtype: 'pf_mud' }), true);
assert.equal(api.isPixelFrogSurface({ subtype: 'pf_ice' }), true);
assert.equal(api.isPixelFrogSurface({ subtype: 'pf_platform_oscillate' }), false);
assert.equal(api.isPixelFrogSurface(null), false);
for (const k of ['pf_sand', 'pf_mud', 'pf_ice']) {
  assert.match(api.PF_SURFACE_TILE_IDS[k], /traps-sand-mud-ice-sand-mud-ice-16x6:(sand|mud|ice)$/);
  assert.match(api.PF_SURFACE_PARTICLE_TILE_IDS[k], /traps-sand-mud-ice-(sand|mud|ice)-particle:frame-01$/);
}

// Width and height: whole numbers 1-40, default 1
assert.deepEqual(api.pixelFrogSurfaceTiles({}), { w: 1, h: 1 });
assert.deepEqual(api.pixelFrogSurfaceTiles({ width: 5, height: 3 }), { w: 5, h: 3 });
assert.deepEqual(api.pixelFrogSurfaceTiles({ width: 0, height: 99 }), { w: 1, h: 40 });
assert.deepEqual(api.pixelFrogSurfaceTiles({ width: '4.7', height: 'x' }), { w: 4, h: 1 });

// 9-slice cells: corners, edges and inner cells
assert.deepEqual(api.pixelFrogSurfaceCells(1, 1), [{ dx: 0, dy: 0, sx: 1, sy: 1 }]);
const grid = api.pixelFrogSurfaceCells(3, 2);
assert.equal(grid.length, 6);
assert.deepEqual(grid[0], { dx: 0, dy: 0, sx: 0, sy: 0 });
assert.deepEqual(grid[1], { dx: 1, dy: 0, sx: 1, sy: 0 });
assert.deepEqual(grid[2], { dx: 2, dy: 0, sx: 2, sy: 0 });
assert.deepEqual(grid[5], { dx: 2, dy: 1, sx: 2, sy: 2 });
const column = api.pixelFrogSurfaceCells(1, 3);
assert.deepEqual(column.map(c => [c.sx, c.sy]), [[1, 0], [1, 1], [1, 2]]);
const row = api.pixelFrogSurfaceCells(3, 1);
assert.deepEqual(row.map(c => [c.sx, c.sy]), [[0, 1], [1, 1], [2, 1]]);
const big = api.pixelFrogSurfaceCells(4, 3);
assert.equal(big.length, 12);
assert.deepEqual(big.find(c => c.dx === 1 && c.dy === 1), { dx: 1, dy: 1, sx: 1, sy: 1 });
assert.deepEqual(big.find(c => c.dx === 3 && c.dy === 2), { dx: 3, dy: 2, sx: 2, sy: 2 });

// Control values follow Ray706 (sand 4.5 and mud 3.5 against 10)
assert.equal(api.pixelFrogSurfaceControl('pf_sand').speedScale, 0.45);
assert.equal(api.pixelFrogSurfaceControl('pf_mud').speedScale, 0.35);
assert.equal(api.pixelFrogSurfaceControl('pf_ice').speedScale, 1);
assert.equal(api.pixelFrogSurfaceControl('pf_crate'), null);

// Sinking
let s = 0;
for (let i = 0; i < 600; i++) s = api.stepPixelFrogSink(s, 'pf_mud', true, 1 / 60);
assert.ok(Math.abs(s - 0.8) < 1e-9, 'mud sinks to 0.8 tiles');
let t = 0;
for (let i = 0; i < 600; i++) t = api.stepPixelFrogSink(t, 'pf_sand', true, 1 / 60);
assert.ok(Math.abs(t - 0.58) < 1e-9, 'sand sinks to 0.58 tiles');
assert.equal(api.stepPixelFrogSink(0.5, 'pf_ice', true, 1 / 60) < 0.5, true, 'ice never sinks');
assert.ok(api.stepPixelFrogSink(0.5, null, false, 1 / 60) < 0.5, 'rises off the surface');
assert.equal(api.stepPixelFrogSink(0, null, false, 1), 0, 'never below zero');

// Sideways speed
let v = 0;
for (let i = 0; i < 120; i++) v = api.stepPixelFrogSurfaceSpeed(v, 4.5, 'pf_sand', 1 / 60, true);
assert.ok(Math.abs(v - 4.5) < 1e-3, 'sand reaches its target speed');
assert.equal(api.stepPixelFrogSurfaceSpeed(10, 0, 'pf_ice', 1 / 60, false), 10, 'ice keeps sliding');
assert.ok(Math.abs(api.stepPixelFrogSurfaceSpeed(10, 0, 'pf_sand', 1 / 60, false)) < 1e-9, 'sand stops at once');
assert.equal(api.stepPixelFrogSurfaceSpeed(3, 10, 'pf_ice', 1 / 60, true), 10, 'ice reaches speed at once');

// Drawing: 9 cells per block, each one tile
const calls = [];
const ctx = { drawImage: (...a) => calls.push(a) };
const fn = new Function('api', 'ctx', 'calls', 'return api.drawPixelFrogSurfaceBlock(ctx, "img", { ax: 100, ay: 50 }, { props: { width: 2, height: 2 } }, 0, 0, 16);');
fn(api, ctx, calls);
assert.equal(calls.length, 4);
assert.deepEqual(calls[0], ['img', 100, 50, 16, 16, 0, 0, 16, 16]);
assert.deepEqual(calls[3], ['img', 132, 82, 16, 16, 16, 16, 16, 16]);

console.log('pixel-frog-surfaces: all checks passed');

// Regression: the exporter's Promise.all destructuring must match its loadTemplate calls one for one.
{
  const exporterSrc = await readFile(new URL('../export/exporter.js', import.meta.url), 'utf8');
  const block = exporterSrc.match(/const \[([^\]]+)\] = await Promise\.all\(\[([\s\S]*?)\]\);/);
  assert.ok(block, 'exporter bundle Promise.all found');
  const names = block[1].split(',').map(s => s.trim()).filter(Boolean);
  const calls = (block[2].match(/loadTemplate\('[^']+'\)/g) || []).length;
  assert.equal(names.length, calls, 'every loadTemplate result has one destructured name');
  assert.ok(exporterSrc.includes("const engine = (await buildDirectorJS())") && exporterSrc.includes("pfSurfaces + '\\n' + pfTraps"), 'surfaces template is concatenated before traps');
}
console.log('exporter bundle destructuring matches loadTemplate calls');
