// Source-text contract (PR60.2): Atlas frame names and palette entries are shipped file wiring; editor/entities-panel.js imports preact and cannot load in Node.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8');
const stripModule = (source) => source.split('\n').filter((line) => !/^\s*(import|export)\s/.test(line)).join('\n');
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-9, label + ': ' + actual + ' !== ' + expected);
const DT = 1 / 60;
const TS = 16;

const heads = stripModule(await read('export/templates/pixel-frog-heads.js.tpl'));
const api = new Function(heads + '\nreturn { PF_SPIKE_HEAD, isPixelFrogSpikeHead, isPixelFrogRouteHead, pixelFrogHeadSize, createPixelFrogHeadState, stepPixelFrogHead, pixelFrogHeadDelta, pixelFrogHeadBlocked, pixelFrogHeadFrameId, pixelFrogSpikeHeadHurts, pixelFrogSpikeHeadRuns };')();

const K = api.PF_SPIKE_HEAD;
const mk = (props) => api.createPixelFrogHeadState(K, props);

// Route state and speed: upstream units are tiles, so 0.35 upstream = 0.35 × 50 = 17.5 tiles/s max.
const right = mk({});
assert.equal(right.axis, 'x');
assert.equal(right.dir, 1);
close(right.maxSpeed, 0.35 * 50, 'default max speed');
assert.equal(mk({ direction: 'up' }).axis, 'y');
assert.equal(mk({ direction: 'up' }).dir, -1);
assert.equal(mk({ direction: 'bogus' }).dir, 1, 'bad direction falls back to right');
close(mk({ speed: 0.7 }).maxSpeed, 0.7 * 50, 'speed prop');

// Acceleration: speed grows by 50 tiles/s² and is capped at the max.
const step = api.stepPixelFrogHead(right, DT);
close(right.speed, 50 * DT, 'first step accelerates');
close(step, right.speed * DT, 'distance is speed × dt');
for (let i = 0; i < 600; i++) api.stepPixelFrogHead(right, DT);
close(right.speed, right.maxSpeed, 'speed caps at max');

// Wall: the head reverses, waits 1 s with no movement, then moves the other way.
assert.equal(api.pixelFrogHeadBlocked(right), 'right', 'moving right hits with the right side');
assert.equal(right.dir, -1, 'reversed');
assert.equal(right.speed, 0, 'stopped on block');
for (let i = 0; i < 30; i++) assert.equal(api.stepPixelFrogHead(right, DT), 0, 'no movement during the wait');
for (let t = 0; t < 0.5 / DT; t++) assert.equal(api.stepPixelFrogHead(right, DT), 0, 'still waiting before 1 s');
let moved = 0;
for (let t = 0; t < 0.6 / DT; t++) moved += api.stepPixelFrogHead(right, DT);
assert.ok(moved > 0, 'moves again after the 1 s wait');
const back = mk({ direction: 'up' });
assert.equal(api.pixelFrogHeadBlocked(back), 'top', 'moving up hits with the top');
assert.equal(back.dir, 1, 'reversed to down');

// Delta: horizontal moves x, vertical moves y, in px.
const d = api.pixelFrogHeadDelta(mk({ direction: 'left' }), 0.5, TS);
close(d.dx, -8, 'left delta x'); close(d.dy, 0, 'left delta y');
close(api.pixelFrogHeadDelta(mk({ direction: 'down' }), 0.5, TS).dy, 8, 'down delta y');

// Hurt: only opaque sprite pixels hurt. The head's drawn square is centred in its box (pixelFrogDrawRect).
const size = api.pixelFrogHeadSize(K, TS);
close(size.w, 2.68 * TS, 'head width'); close(size.h, 2.66 * TS, 'head height');
const head = { x: 100, y: 100, w: size.w, h: size.h };
const s = K.drawTiles * TS;
const left = head.x + (head.w - s) / 2, top = head.y + (head.h - s) / 2;
const sx = s / 54, sy = s / 52;
const runs = api.pixelFrogSpikeHeadRuns(K.frames.idle);
const opaqueAt = (c, r) => runs[r].some(([c0, c1]) => c >= c0 && c < c1);
// A 1 × 1 px rider box centred on sprite pixel (c, r).
const riderOn = (c, r) => ({ x: left + (c + 0.5) * sx - 0.5, y: top + (r + 0.5) * sy - 0.5, w: 1, h: 1 });
let opaque = null;
for (let r = 0; r < 52 && !opaque; r++) if (runs[r].length) opaque = { c: runs[r][0][0], r };
assert.ok(opaque, 'idle frame has opaque pixels');
assert.equal(api.pixelFrogSpikeHeadHurts(head, riderOn(opaque.c, opaque.r), TS, K.frames.idle), true, 'rider on an opaque pixel hurts');
// Find a transparent pixel with transparent neighbours, low on the sprite (below the top face), inside the box.
let clear = null;
for (let r = 30; r < 50 && !clear; r++) for (let c = 2; c < 52 && !clear; c++) {
  let ok = true;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (opaqueAt(c + dc, r + dr)) ok = false;
  if (ok) clear = { c, r };
}
assert.ok(clear, 'idle frame has an empty pixel away from the spikes');
assert.equal(api.pixelFrogSpikeHeadHurts(head, riderOn(clear.c, clear.r), TS, K.frames.idle), false, 'empty pixel inside the box does not hurt');
assert.equal(api.pixelFrogSpikeHeadHurts(head, { x: 0, y: 0, w: 8, h: 8 }, TS, K.frames.idle), false, 'no overlap, no hurt');
assert.equal(api.pixelFrogSpikeHeadHurts(head, null, TS, K.frames.idle), false, 'no rider');
// A rider pressed flush against the solid box touches the head's right-most opaque pixels.
const edgeFrame = K.frames.hit('bottom')[0]; // spikes reach the sprite's right edge in this frame
const edgeRuns = api.pixelFrogSpikeHeadRuns(edgeFrame);
const edgeRow = edgeRuns.findIndex((row) => row.length && row[row.length - 1][1] === 54);
assert.ok(edgeRow >= 0, 'bottom-hit frame has a pixel on its right edge');
const yEdge = top + (edgeRow + 0.5) * sy;
assert.equal(api.pixelFrogSpikeHeadHurts(head, { x: head.x + head.w, y: yEdge - 4, w: 8, h: 8 }, TS, edgeFrame), true, 'flush side contact hurts');
// Every side hurts, the top included: a rider standing on the spikes (feet 0.5 px into the top pixel row) is hurt.
const topRow = runs.findIndex((row) => row.length);
const topCol = runs[topRow][0][0];
const onSpikes = { x: left + (topCol + 0.5) * sx - 0.5, y: top + topRow * sy + 0.5 - 14, w: 1, h: 14 };
assert.equal(api.pixelFrogSpikeHeadHurts(head, onSpikes, TS, K.frames.idle), true, 'standing on the spikes hurts');
// Feet on the box top over empty air (no opaque pixel under them) do not hurt.
const aboveAir = { x: head.x + 0, y: head.y - 14, w: 1, h: 14 };
assert.equal(api.pixelFrogSpikeHeadHurts(head, aboveAir, TS, K.frames.idle), false, 'feet on the box top, clear of the sprite, do not hurt');

// Frames: idle at rest, the hit frames for the blocked side, blink near the end of each period.
const framed = mk({});
assert.equal(api.pixelFrogHeadFrameId(framed), K.frames.idle, 'idle at rest');
api.pixelFrogHeadBlocked(framed);
assert.ok(K.frames.hit('right').includes(api.pixelFrogHeadFrameId(framed)), 'hit frame on block');
framed.hitTimer = 0;
framed.clock = 2.9;
assert.ok(K.frames.blink.includes(api.pixelFrogHeadFrameId(framed)), 'blink near 2.9 s');

// Kind checks.
assert.equal(api.isPixelFrogSpikeHead({ subtype: 'pf_spike_head' }), true);
assert.equal(api.isPixelFrogSpikeHead({ subtype: 'pf_rock_head' }), false);
assert.equal(api.isPixelFrogRouteHead({ subtype: 'pf_rock_head' }), true);

// Atlas and palette.
const yaml = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-traps.yaml');
const names = [K.frames.idle, ...K.frames.blink, ...['top', 'bottom', 'left', 'right'].flatMap(s => K.frames.hit(s))];
for (const id of names) {
  const name = id.replace('pixel-frog-pixel-adventure-traps:', '');
  assert.ok(yaml.includes('"' + name + '"'), 'atlas frame ' + name);
}
const props = await read('editor/properties-panel.js');
for (const dir of ['up', 'down', 'left', 'right']) assert.ok(props.includes('<option value="' + dir + '">'), 'direction option ' + dir);
const panel = await read('editor/entities-panel.js');
assert.ok(panel.includes("subtype: 'pf_spike_head'"), 'palette entry');

console.log('pixel-frog-spike-head ok');
