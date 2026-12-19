// Source-text contract (PR60.2): Atlas frame names and the palette entry are shipped file wiring; editor/entities-panel.js imports preact and cannot load in Node.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8');
const stripModule = (source) => source.split('\n').filter((line) => !/^\s*(import|export)\s/.test(line)).join('\n');
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-9, label + ': ' + actual + ' !== ' + expected);
const DT = 1 / 60;
const TS = 16;

const heads = stripModule(await read('export/templates/pixel-frog-heads.js.tpl'));
const api = new Function(heads + '\nreturn { pixelFrogRockHeadHits, PF_ROCK_HEAD, isPixelFrogRockHead, pixelFrogHeadSize, createPixelFrogHeadState, stepPixelFrogHead, pixelFrogHeadBlocked, pixelFrogHeadFrameId, pixelFrogHeadRiderOnTop, pixelFrogHeadCarryRider, pixelFrogRockHeadCrushes };')();

const K = api.PF_ROCK_HEAD;
const mk = (props) => api.createPixelFrogHeadState(K, props);

// Speed 0.4 upstream (tiles, as the Spike Head), 2 × 2 tile collider, drawn at 2.625.
close(mk({}).maxSpeed, 0.4 * 50, 'default max speed');
const size = api.pixelFrogHeadSize(K, TS);
close(size.w, 2 * TS, 'width'); close(size.h, 2 * TS, 'height');
close(K.drawTiles, 2.625, 'draw size');

// Wait and reverse on block; camera shake is 0.16 s.
const head = mk({});
for (let t = 0; t < 2 / DT; t++) api.stepPixelFrogHead(head, DT);
assert.equal(api.pixelFrogHeadBlocked(head), 'right');
assert.equal(head.dir, -1, 'reversed');
close(K.shakeSeconds, 0.16, 'shake');
for (let t = 0; t < 0.9 / DT; t++) assert.equal(api.stepPixelFrogHead(head, DT), 0, 'waits 1 s');
let moved = 0;
for (let t = 0; t < 0.2 / DT; t++) moved += api.stepPixelFrogHead(head, DT);
assert.ok(moved > 0, 'moves after the wait');

// Crush: a rider caught when the block is blocked, on the side it was moving toward, is crushed.
const block = { x: 200, y: 200, w: size.w, h: size.h };
const RIGHT = { dx: 1, dy: 0 }, LEFT = { dx: -1, dy: 0 };
const caught = { x: block.x + block.w - 6, y: block.y + 20, w: 8, h: 14, vy: 0 };
assert.equal(api.pixelFrogRockHeadCrushes(block, caught, RIGHT, TS, false), true, 'caught on the side it moves toward is crushed');
assert.equal(api.pixelFrogRockHeadCrushes(block, caught, LEFT, TS, false), false, 'blocked the other way: rider on the far side is spared');
const standing = { x: block.x + 8, y: block.y - 14, w: 8, h: 14, vy: 0 };
assert.equal(api.pixelFrogRockHeadCrushes(block, standing, RIGHT, TS, false), false, 'rider on top is not crushed');
assert.equal(api.pixelFrogRockHeadCrushes(block, { x: 0, y: 0, w: 8, h: 8, vy: 0 }, RIGHT, TS, false), false, 'far rider is not crushed');
assert.equal(api.pixelFrogRockHeadCrushes(block, caught, RIGHT, TS, true), false, 'a rider it carries is not crushed');
assert.equal(api.pixelFrogRockHeadCrushes(block, null, RIGHT, TS, false), false, 'no rider');

// Hits: a moving block hurts only a rider its leading face sweeps into, in its direction of travel.
const after = (b, d) => ({ ...b, x: b.x + d.dx, y: b.y + d.dy });
const hits = (rider, d, riding = false) => api.pixelFrogRockHeadHits(block, after(block, d), rider, d, TS, riding);
const STEP_R = { dx: 4, dy: 0 }, STEP_L = { dx: -4, dy: 0 }, STEP_U = { dx: 0, dy: -4 }, STEP_D = { dx: 0, dy: 4 };
const beside = { x: block.x + block.w, y: block.y + 20, w: 8, h: 14, vy: 0 };
assert.equal(hits(beside, STEP_R), true, 'moving right into a rider on its right');
assert.equal(hits(beside, STEP_L), false, 'moving left, away from a rider on its right');
assert.equal(hits({ ...beside, x: block.x - 8 }, STEP_R), false, 'moving right, away from a rider on its left');
assert.equal(hits({ ...beside, x: block.x - 8 }, STEP_L), true, 'moving left into a rider on its left');
assert.equal(hits({ x: block.x + 8, y: block.y - 18, w: 8, h: 14, vy: -2 }, STEP_U), true, 'moving up into a rider above');
assert.equal(hits({ x: block.x + 8, y: block.y + block.h + 4, w: 8, h: 14, vy: 0 }, STEP_D), true, 'moving down into a rider below');
assert.equal(hits(standing, STEP_R), false, 'a rider standing on its top is carried, not hit');
assert.equal(hits(beside, STEP_R, true), false, 'a rider it carries is not hit');
assert.equal(hits({ ...beside, x: block.x + block.w + 6 }, STEP_R), false, 'a rider beyond the reach of one step is not hit');

// Ride: a rider on the top face stays on top as the block moves.
const rider = { x: block.x + 10, y: block.y - 14, w: 8, h: 14, vy: 0 };
assert.equal(api.pixelFrogHeadRiderOnTop(block, rider, TS), true, 'feet on top rides');
assert.equal(api.pixelFrogHeadRiderOnTop(block, { ...rider, vy: -3 }, TS), false, 'jumping rider does not ride');
assert.equal(api.pixelFrogHeadRiderOnTop(block, { ...rider, x: 400 }, TS), false, 'rider away from block');
const moved2 = { ...block, x: block.x + 3 };
api.pixelFrogHeadCarryRider(moved2, rider, 3);
assert.equal(rider.y, moved2.y - rider.h, 'carried rider sits on the top');
assert.equal(rider.x, block.x + 13, 'carried rider moves with the block');
assert.equal(rider.grounded, true);

// Kind and atlas.
assert.equal(api.isPixelFrogRockHead({ subtype: 'pf_rock_head' }), true);
const yaml = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-traps.yaml');
const names = [K.frames.idle, ...K.frames.blink, ...['top', 'bottom', 'left', 'right'].flatMap(s => K.frames.hit(s))];
for (const id of names) {
  const name = id.replace('pixel-frog-pixel-adventure-traps:', '');
  assert.ok(yaml.includes('"' + name + '"'), 'atlas frame ' + name);
}
const panel = await read('editor/entities-panel.js');
assert.ok(panel.includes("subtype: 'pf_rock_head'"), 'palette entry');

// Movement (PF42.4): clockwise turns (dx, dy) to (-dy, dx) in screen space, so right becomes down, and so on.
// Counter-clockwise is the reverse turn. Linear reverses. Each block turns or reverses once, then waits.
const turnOnBlock = (movement, props) => {
  const head = api.createPixelFrogHeadState(K, { ...props, movement });
  api.pixelFrogHeadBlocked(head);
  return [head.dx || 0, head.dy || 0]; // -0 is harmless in the engine; normalise it for deepEqual
};
assert.deepEqual(turnOnBlock('clockwise', { direction: 'right' }), [0, 1], 'clockwise: right -> down');
assert.deepEqual(turnOnBlock('clockwise', { direction: 'down' }), [-1, 0], 'clockwise: down -> left');
assert.deepEqual(turnOnBlock('clockwise', { direction: 'left' }), [0, -1], 'clockwise: left -> up');
assert.deepEqual(turnOnBlock('clockwise', { direction: 'up' }), [1, 0], 'clockwise: up -> right');
assert.deepEqual(turnOnBlock('counter', { direction: 'right' }), [0, -1], 'counter: right -> up');
assert.deepEqual(turnOnBlock('counter', { direction: 'up' }), [-1, 0], 'counter: up -> left');
assert.deepEqual(turnOnBlock('linear', { direction: 'right' }), [-1, 0], 'linear reverses');

// Defaults: movement is linear, and an unknown movement falls back to linear.
assert.equal(mk({}).movement, 'linear', 'default movement');
assert.equal(mk({ movement: 'spin' }).movement, 'linear', 'unknown movement');
assert.equal(mk({ movement: 'clockwise' }).movement, 'clockwise', 'clockwise kept');

// A clockwise head loops through all four directions, and the hit side follows the blocked step.
const loop = mk({ direction: 'right', movement: 'clockwise' });
const sides = [];
for (let i = 0; i < 4; i++) sides.push(api.pixelFrogHeadBlocked(loop));
assert.deepEqual(sides, ['right', 'bottom', 'left', 'top'], 'hit sides follow the turn');
assert.deepEqual([loop.dx || 0, loop.dy || 0], [1, 0], 'loop returns to right');

console.log('pixel-frog-rock-head ok');
