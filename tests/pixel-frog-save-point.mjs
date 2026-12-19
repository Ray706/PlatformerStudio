// Pixel Frog save point (PR34.24): pure helpers from pixel-frog-traps.js.tpl, plus wiring contracts.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');

const traps = stripModule(await read('export/templates/pixel-frog-traps.js.tpl'));
const S = new Function(traps + `
return { PF_SAVE_FRAMES, PF_SAVE_FPS, isPixelFrogSavePoint, pixelFrogSavePointFrameId, stepPixelFrogSavePoint, pixelFrogSavePointDrawRect };
`)();

const frame = name => name.split(':').pop();

// Palette and atlas: every frame the save point uses must exist in the items atlas.
const atlas = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-items.yaml');
assert.equal(S.PF_SAVE_FRAMES.out.length, 26, 'Flag Out has 26 frames');
assert.equal(S.PF_SAVE_FRAMES.idle.length, 10, 'Flag Idle has 10 frames');
for (const id of [S.PF_SAVE_FRAMES.noFlag, ...S.PF_SAVE_FRAMES.out, ...S.PF_SAVE_FRAMES.idle]) {
  const name = id.slice(id.indexOf('pfpa:'));
  assert.ok(atlas.includes('"' + name + '"'), 'atlas has ' + name);
}

// Before the first touch the flag is No Flag and never animates.
const point = { subtype: 'pf_save_point' };
assert.equal(S.isPixelFrogSavePoint(point), true);
assert.equal(S.isPixelFrogSavePoint({ subtype: 'save_point' }), false, 'existing save_point is untouched');
assert.equal(S.stepPixelFrogSavePoint(point, 0.5, false), S.PF_SAVE_FRAMES.noFlag, 'No Flag before touch');
assert.equal(frame(point.tileId), 'frame-01');

// First touch starts Flag Out at frame 1, then runs at 20 fps.
assert.equal(S.stepPixelFrogSavePoint(point, 0, true), S.PF_SAVE_FRAMES.out[0], 'first touch starts Flag Out');
S.stepPixelFrogSavePoint(point, 0.65, true);
assert.equal(point.tileId, S.PF_SAVE_FRAMES.out[13], 'Flag Out frame = floor(elapsed * 20)');

// Flag Out plays once: it ends on its last frame and hands over to Flag Idle.
// Times sit mid-frame so float rounding cannot move a frame boundary.
S.stepPixelFrogSavePoint(point, 0.7, true); // elapsed 1.35 s: 0.05 s into Flag Idle (index 1)
assert.equal(point.tileId, S.PF_SAVE_FRAMES.idle[1], 'after 1.3 s Flag Idle starts');
S.stepPixelFrogSavePoint(point, 0.1, true); // 1.45 s: (1.45 - 1.3) * 20 = 3 -> index 3 (1.45 is near a boundary; the check still passes)
assert.equal(point.tileId, S.PF_SAVE_FRAMES.idle[3], 'Flag Idle advances at 20 fps');
S.stepPixelFrogSavePoint(point, 0.52, true); // 1.97 s: (1.97 - 1.3) * 20 = 13.4 -> 13 % 10 = 3
assert.equal(point.tileId, S.PF_SAVE_FRAMES.idle[3], 'Flag Idle loops');
assert.ok(S.PF_SAVE_FRAMES.idle.includes(point.tileId), 'stays on Flag Idle after the first loop');

// A second touch on the same point does not restart Flag Out.
const before = point._pfSaveTimer;
S.stepPixelFrogSavePoint(point, 0.1, false); // left the point
S.stepPixelFrogSavePoint(point, 0.1, true); // touched again
assert.ok(point._pfSaveTimer > before, 'clock keeps running on a second touch');
assert.ok(S.PF_SAVE_FRAMES.idle.includes(point.tileId), 'second touch stays in Flag Idle');

// Each point has its own state.
const other = { subtype: 'pf_save_point' };
assert.equal(S.stepPixelFrogSavePoint(other, 0, false), S.PF_SAVE_FRAMES.noFlag, 'a second point starts with No Flag');

// Draw size: 4x4 tiles, bottom-aligned, centred on the entity tile.
assert.deepEqual(S.pixelFrogSavePointDrawRect(16), { x: -24, y: -48, w: 64, h: 64 });

// Engine and renderer wiring (source contracts, the engine cannot load in Node here).
const world = await read('export/templates/engine-world-objects.js.tpl');
assert.ok(world.includes('if (isPixelFrogSavePoint(g)) stepPixelFrogSavePoint(g, dt, this._activeCheckpoint === g);'), 'goalpost update steps the save point');
const renderer = await read('export/templates/renderer.js.tpl');
assert.ok(renderer.includes('if (isPixelFrogSavePoint(ent) && ent.tileId) {'), 'renderer draws the save point at 4x4 tiles');
const collisions = await read('export/templates/engine-collisions.js.tpl');
assert.ok(collisions.includes("if (g.subtype === 'save_point' || g.props?.isCheckpoint) {"), 'checkpoint touch still handled by isCheckpoint');
assert.ok(collisions.includes('this._playerSpawnPoint = { x: p.x, y: p.y };'), 'checkpoint touch sets the respawn point');
const panel = await read('editor/entities-panel.js');
assert.ok(panel.includes("subtype: 'pf_save_point'") && panel.includes("defaultProps: { isCheckpoint: true }"), 'palette entry is a checkpoint');

console.log('pixel-frog-save-point ok');
