// Smoke test for editor/rendering-worker.js (PR32.1).
//
// Classic workers cannot be imported, so this test evaluates the worker source
// in a Node VM with stubbed worker globals (self, fetch, Path2D, a 2D context
// recorder, requestAnimationFrame). It drives the real self.onmessage handler
// through init, sprite upload, and map update, then runs one render pass.
//
// It fails if any render-time error is logged (the worker's render() reports
// failures with console.error) or if the expected draw calls never happen.
// This would have caught the earlier missing-helper ReferenceError.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findTileById as sharedFindTileById } from '../utils/tile-index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const workerPath = path.join(here, '..', 'editor', 'rendering-worker.js');
const source = fs.readFileSync(workerPath, 'utf8');

// Recorder for any 2D-context-like object: every method call is counted by name,
// property reads return a callable so chained calls never throw, and numeric
// reads (width, height, measurements) return 0.
// drawImageArgs collects the numeric arguments of every drawImage call (PR33.1).
const drawImageArgs = [];
// Every assignment to globalCompositeOperation, so a test can count mask composites.
const compositeSets = [];
function makeRecorder(counts) {
  const callable = (name) => new Proxy(function () {}, {
    get(_target, prop) {
      if (prop === Symbol.toPrimitive) return () => 0;
      if (prop === 'then') return undefined;
      if (prop === 'width' || prop === 'height' || prop === 'length') return 0;
      return callable(String(prop));
    },
    apply(_target, _this, _args) {
      counts[name] = (counts[name] || 0) + 1;
      if (name === 'drawImage') drawImageArgs.push(_args.filter(a => typeof a === 'number'));
      return callable(name);
    },
    set(_target, prop, value) {
      if (prop === 'globalCompositeOperation') compositeSets.push(value);
      return true;
    },
  });
  return callable('ctx');
}

const drawCounts = {};
const errors = [];
const warnings = [];
const frames = [];
// The worker registers contextlost / contextrestored listeners on the canvas (black-canvas fix).
const canvasListeners = {};
const canvas = {
  width: 320,
  height: 240,
  getContext: () => makeRecorder(drawCounts),
  addEventListener: (type, fn) => { (canvasListeners[type] ||= []).push(fn); },
};
const fireCanvasEvent = (type, event = {}) => { for (const fn of canvasListeners[type] || []) fn(event); };

class FakePath2D { constructor(d) { this.d = d; } }
// Chunk and isolated-tile canvases are created with OffscreenCanvas; the recorder counts their draws too.
// Cache canvases: every construction is counted, and their contextlost listeners are kept
// so a test can simulate a silent GPU loss of one cache canvas.
let offscreenConstructions = 0;
const cacheCanvasListeners = [];
class FakeOffscreenCanvas {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    offscreenConstructions++;
  }
  getContext() { return makeRecorder(drawCounts); }
  addEventListener(type, fn) { if (type === 'contextlost') cacheCanvasListeners.push(fn); }
}

const sandbox = {
  self: { postMessage() {}, location: { href: pathToFileURL(workerPath).href } },
  fetch: async () => ({ text: async () => '<svg><path d="M0 0 L24 24"/></svg>' }),
  Path2D: FakePath2D,
  OffscreenCanvas: FakeOffscreenCanvas,
  URL,
  requestAnimationFrame: (cb) => { frames.push(cb); return frames.length; },
  setTimeout: () => 0,
  clearTimeout: () => {},
  console: {
    log() {},
    info() {},
    debug() {},
    warn: (...args) => warnings.push(args.join(' ')),
    error: (...args) => errors.push(args.join(' ')),
  },
};
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: 'rendering-worker.js' });

// Exercise the actual worker cache implementation with tiny budgets. A read
// refreshes recency; replacements/deletions update the byte count; null chunks
// and oversized canvases cannot bypass the cap.
const ChunkCache = vm.runInContext('ChunkCache', sandbox);
{
  const cache = new ChunkCache(32, 3);
  const surface = () => ({ width: 2, height: 2 }); // 16 bytes
  cache.set('a', surface()).set('b', surface());
  cache.get('a');
  cache.set('c', surface());
  assert.equal(cache.has('b'), false, 'least recently used surface evicted');
  assert.equal(cache.bytes, 32);
  cache.set('a', null);
  assert.equal(cache.bytes, 16, 'replacement releases old byte count');
  cache.set('huge', { width: 100, height: 100 });
  assert.equal(cache.has('huge'), false);
  for (let i = 0; i < 100; i++) cache.set('empty-' + i, null);
  assert.equal(cache.size, 3, 'empty chunk metadata is bounded');
  assert.equal(cache.bytes, 0);
  cache.clear();
  assert.equal(cache.size, 0);
  assert.equal(cache.bytes, 0);
}

// Drift guard (PR32.2): the worker keeps its own copy of findTileById because classic
// workers cannot import utils/tile-index.js. Top-level function declarations in a
// classic script become globals of the VM context, so the copy can be compared directly.
{
  const sample = [
    { id: 'a', sx: 0 }, { id: 'b', sx: 1 }, { id: 'a', sx: 2 }, null, { id: 0, sx: 3 },
  ];
  for (const id of ['a', 'b', 'missing', 0, '', null, undefined]) {
    assert.equal(
      sandbox.findTileById(sample, id),
      sharedFindTileById(sample, id),
      'worker and shared findTileById disagree for id ' + JSON.stringify(id),
    );
  }
  assert.equal(sandbox.findTileById(null, 'a'), undefined);

  // PR33.5 fuzz: seeded random tile lists with duplicate, missing, and mixed-type IDs,
  // edited in place between lookups (the cache in utils/tile-index.js must not go stale).
  let seed = 1234567;
  const rand = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const pool = ['a', 'b', 'c', 'd', 0, 1, '1', null, undefined, ''];
  const list = [];
  for (let round = 0; round < 400; round++) {
    const roll = rand(4);
    if (roll === 0 || list.length === 0) list.push({ id: pool[rand(pool.length)], sx: round });
    else if (roll === 1) list.splice(rand(list.length), 1);
    else if (roll === 2) list[rand(list.length)] = { id: pool[rand(pool.length)], sx: -round };
    else list.push(null);
    for (const id of pool) {
      assert.equal(
        sandbox.findTileById(list, id),
        sharedFindTileById(list, id),
        'fuzz round ' + round + ': worker and shared findTileById disagree for id ' + JSON.stringify(id),
      );
    }
  }
}

const send = (type, payload) => sandbox.self.onmessage({ data: { type, payload } });
// Each frame advances a fake clock by a full second so the worker's static-scene
// throttle (about 10 fps, 100 ms) never skips a render the test expects.
let fakeClock = 1000;
const runFrame = () => { fakeClock += 1000; const pending = frames.splice(0); for (const cb of pending) cb(fakeClock); };

// One 16x16 sprite sheet with a single tile, and a 4x4 tile layer with one cell set.
const spriteBitmap = { width: 64, height: 64 };
const tiles = [{ id: 'ground', sx: 0, sy: 0, sw: 16, sh: 16 }];
await send('init', { canvas, transportMode: 'postmessage' });
await send('update-sprites-batch', [{ id: 'sheet', bitmap: spriteBitmap, tiles, tileW: 16, tileH: 16 }]);
await send('update-map', {
  map: {
    width: 4, height: 4, tileSize: 16, bgColor: '#123456', entities: [], narrativeNodes: [],
    layers: [{ id: 'L1', name: 'Terrain', type: 'tile', visible: true, solid: true, data: [['ground', null, null, null], [null, null, null, null], [null, null, null, null], [null, null, null, null]] }],
  },
  tileFlags: {}, tileAnimations: {}, tileAnimSpeed: {}, entityAnimations: {},
  tileIdMap: {},
});
runFrame();

assert.deepEqual(errors, [], 'render must not log errors: ' + errors.join(' | '));
assert.ok((drawCounts.fillRect || 0) > 0, 'background fill should run');
assert.ok((drawCounts.drawImage || 0) > 0, 'the placed ground tile should be drawn with drawImage');
assert.ok(frames.length > 0, 'render loop should keep scheduling frames');

// A second upload of the same sprite and a viewport change must also render cleanly.
await send('update-viewport', { panX: 8, panY: 8, zoom: 2 });
runFrame();
assert.deepEqual(errors, [], 'render after viewport change must not log errors');

// Placement check (PR33.1): the isolated tile is cropped from the sheet with a
// 2 px gutter (editor/rendering-worker.js, gutter = 2), and the chunk composite
// reads it at source offset (2,2) and draws it at its cell position. So a tile in
// cell (cx, cy) must appear as a drawImage call with dest (cx * 16, cy * 16).
const gutter = 2;
const tileSize = 16;
const tileCellOffsets = (dx, dy) => [gutter, gutter, tileSize, tileSize, dx, dy, tileSize, tileSize];
assert.ok(
  drawImageArgs.some(a => a.length === 8 && a.every((v, i) => v === tileCellOffsets(0, 0)[i])),
  'cell (0,0) tile must be composited at origin: ' + JSON.stringify(drawImageArgs.slice(0, 12)),
);
// Source crop from the sprite sheet: the sheet rect of 'ground' is (0,0,16,16).
assert.ok(
  drawImageArgs.some(a => a.length === 8 && a[0] === 0 && a[1] === 0 && a[2] === 16 && a[3] === 16 && a[4] === gutter && a[5] === gutter),
  'the ground sprite must be cropped from sheet origin into the isolated tile',
);

// Second tile at cell (col 2, row 1). Expect a composite at dest (32, 16).
drawImageArgs.length = 0;
const withSecondTile = [
  ['ground', null, null, null],
  [null, null, 'ground', null],
  [null, null, null, null],
  [null, null, null, null],
];
await send('update-map', {
  map: {
    width: 4, height: 4, tileSize: 16, bgColor: '#123456', entities: [], narrativeNodes: [],
    layers: [{ id: 'L1', name: 'Terrain', type: 'tile', visible: true, solid: true, data: withSecondTile }],
  },
  tileFlags: {}, tileAnimations: {}, tileAnimSpeed: {}, entityAnimations: {},
  tileIdMap: {},
});
runFrame();
assert.deepEqual(errors, [], 'render after map edit must not log errors');
assert.ok(
  drawImageArgs.some(a => a.length === 8 && a.every((v, i) => v === tileCellOffsets(32, 16)[i])),
  'cell (2,1) tile must be composited at dest (32,16); calls: ' + JSON.stringify(drawImageArgs.slice(0, 12)),
);

// Context loss (black-canvas fix): while the context is lost the worker must not draw,
// and on restore it must rebuild its caches and repaint.
assert.ok(canvasListeners.contextlost?.length, 'worker must listen for contextlost');
assert.ok(canvasListeners.contextrestored?.length, 'worker must listen for contextrestored');
let prevented = false;
fireCanvasEvent('contextlost', { preventDefault: () => { prevented = true; } });
assert.ok(prevented, 'contextlost must be preventDefault()ed so the browser restores the context');
const fillsBeforeLoss = drawCounts.fillRect || 0;
send('update-viewport', { panX: 4, panY: 0, zoom: 1 });
runFrame();
assert.equal(drawCounts.fillRect || 0, fillsBeforeLoss, 'no frame may draw while the context is lost');
fireCanvasEvent('contextrestored');
assert.ok((drawCounts.fillRect || 0) > fillsBeforeLoss, 'contextrestored must repaint the frame');
assert.deepEqual(errors, [], 'context restore must not log errors');

// Cache-canvas loss: a chunk canvas losing its context is not reported on the visible canvas,
// so the next frame must rebuild the chunk and isolated-tile caches.
assert.ok(cacheCanvasListeners.length > 0, 'cache canvases must listen for contextlost');
runFrame();
const constructionsBeforeSteady = offscreenConstructions;
runFrame();
assert.equal(offscreenConstructions, constructionsBeforeSteady, 'a steady frame must reuse cached canvases');
for (const fn of cacheCanvasListeners) fn({ preventDefault() {} });
runFrame();
assert.ok(offscreenConstructions > constructionsBeforeSteady, 'a lost cache canvas must be rebuilt on the next frame');
assert.deepEqual(errors, [], 'cache-canvas rebuild must not log errors');

// Resuming from the paused state (preview modal closed) rebuilds caches before drawing.
send('set-render-paused', { paused: true });
const constructionsBeforeResume = offscreenConstructions;
send('set-render-paused', { paused: false });
assert.ok(offscreenConstructions > constructionsBeforeResume, 'resume must rebuild cached chunks');
assert.deepEqual(errors, [], 'resume must not log errors');

// F-46: isolated tile canvases share the byte and entry caps (LRU). Four 4 MB tiles fit a 16 MB cap.
{
  const isolatedTileCache = vm.runInContext('isolatedTileCache', sandbox);
  const getIsolatedTile = vm.runInContext('getIsolatedTile', sandbox);
  assert.equal(isolatedTileCache.maxBytes, 16 * 1024 * 1024);
  const sprite = { id: 'sprite-cap', bitmap: {} };
  for (let i = 0; i < 12; i++) getIsolatedTile(sprite, { id: 't' + i, sx: 0, sy: 0, sw: 1000, sh: 1000 });
  assert.ok(isolatedTileCache.bytes <= isolatedTileCache.maxBytes, 'isolated tiles stay under the byte cap');
  assert.equal(isolatedTileCache.size, 4, 'four 4 MB tiles fill the cap');
  assert.equal(isolatedTileCache.has('sprite-cap:t0'), false, 'oldest isolated tile evicted');
  assert.ok(isolatedTileCache.has('sprite-cap:t11'), 'newest isolated tile kept');
  isolatedTileCache.clear();
}

// F-46: the render task pool caps in-flight plans, and a new generation rejects every queued
// plan from the old one before any worker sees it. Fake workers never answer, so work stays in flight.
{
  const sent = [];
  class FakeWorker {
    constructor() { this.__busy = false; }
    postMessage(message) { sent.push(message); }
    terminate() {}
  }
  sandbox.Worker = FakeWorker;
  const RenderTaskPool = vm.runInContext('RenderTaskPool', sandbox);
  const limit = vm.runInContext('PLAN_IN_FLIGHT_LIMIT', sandbox);
  const pool = new RenderTaskPool(2);
  const outcomes = [];
  const track = (promise) => promise.then(() => outcomes.push('ok'), error => outcomes.push(error.message));
  for (let i = 0; i < limit + 30; i++) track(pool.request({ i }));
  assert.equal(pool.pending.size, 2, 'two workers take two plans');
  assert.equal(pool.queue.length + pool.pending.size, limit, 'in-flight plans are capped');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(outcomes.filter(text => text.includes('in-flight limit')).length, 30, 'plans past the cap are rejected at once');
  vm.runInContext('renderTaskGeneration++', sandbox);
  track(pool.request({ fresh: true }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(outcomes.filter(text => text === 'Render plan superseded.').length, limit - 2, 'queued plans of the old generation are rejected');
  assert.equal(pool.queue.length, 1, 'only the new generation stays queued');
  assert.equal(sent.length, 2, 'superseded plans never reached a worker');
  pool.close();
}

// F-46: chunk plans in one generation share one copy of the layer data.
{
  const planSnapshotFor = vm.runInContext('planSnapshotFor', sandbox);
  const layer = { id: 'snap-layer', data: vm.runInContext('new Int32Array(16)', sandbox) };
  const first = planSnapshotFor(layer);
  assert.equal(planSnapshotFor(layer), first, 'one copy per generation');
  assert.notEqual(first, layer.data, 'the plan works on a copy');
  vm.runInContext('renderTaskGeneration++', sandbox);
  assert.notEqual(planSnapshotFor(layer), first, 'a new generation copies again');
}

// PR56.1 / R19-01: one frame per layer type the schema defines (tile, decoration, mask, entity).
// Parallax, collision and hud are not layer types in utils/document-schema.js, so they are not
// rendered from layers here. A render error on any layer type fails this test.
{
  const grid = (cells) => cells.map(row => row.slice());
  await send('update-map', {
    map: {
      width: 4, height: 4, tileSize: 16, bgColor: '#123456', narrativeNodes: [],
      entities: [{ id: 'e1', type: 'enemy', subtype: 'slime', x: 16, y: 16, w: 16, h: 16, props: {} }],
      layers: [
        { id: 'L1', name: 'Terrain', type: 'tile', visible: true, solid: true, data: grid([['ground', null, null, null], [null, null, null, null], [null, null, null, null], [null, null, null, null]]) },
        { id: 'L2', name: 'Decor', type: 'decoration', visible: true, solid: false, data: grid([[null, 'ground', null, null], [null, null, null, null], [null, null, null, null], [null, null, null, null]]) },
        { id: 'L3', name: 'Mask', type: 'mask', visible: true, solid: false, data: grid([['ground', 'ground', 'ground', 'ground'], [null, null, null, null], [null, null, null, null], [null, null, null, null]]) },
        { id: 'L4', name: 'Entities', type: 'entity', visible: true, solid: false, data: grid([[null, null, null, null], [null, 'ground', null, null], [null, null, null, null], [null, null, null, null]]) },
        { id: 'L5', name: 'Hidden mask', type: 'mask', visible: false, solid: false, data: grid([['ground', null, null, null], [null, null, null, null], [null, null, null, null], [null, null, null, null]]) },
      ],
    },
    tileFlags: {}, tileAnimations: {}, tileAnimSpeed: {}, entityAnimations: {},
    tileIdMap: {},
  });
  compositeSets.length = 0;
  runFrame();
  assert.deepEqual(errors, [], 'rendering every layer type must not log errors: ' + errors.join(' | '));
  // PR57.1 / R20-01: each visible mask layer composites exactly once per frame (the hidden one never).
  const maskComposites = compositeSets.filter(op => op === 'destination-in').length;
  assert.equal(maskComposites, 1, 'one destination-in composite per visible mask layer per frame, got ' + maskComposites);
}

console.log('Worker smoke test passed. draw calls:', JSON.stringify(drawCounts), 'warnings:', warnings.length);
