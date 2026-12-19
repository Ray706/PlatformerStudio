// Behaviour harness for editor/rendering-worker.js (PR60.2). Classic workers cannot be imported, so
// this evaluates the real worker source in a Node VM with stubbed worker globals, drives its
// self.onmessage handler, and records the calls the worker makes on its main 2D context. Calls on
// offscreen cache canvases are not recorded, so a test sees only what reaches the page canvas.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const workerPath = path.join(root, 'editor', 'rendering-worker.js');

// Returns a fresh worker. renderEntities() sends one map to it and renders one frame.
export function loadRenderingWorker() {
  const source = fs.readFileSync(workerPath, 'utf8');
  const mainCalls = [];
  const errors = [];
  const warnings = [];
  const frames = [];
  let now = 0;

  // A callable recorder: any property read returns another recorder, so chained calls never throw.
  // Numeric arguments are kept. Calls are logged only for the main canvas (owner 'main').
  const recorder = (owner, name = 'ctx') => new Proxy(function () {}, {
    get(_target, prop) {
      if (prop === Symbol.toPrimitive) return () => 0;
      if (prop === 'then') return undefined;
      if (prop === 'width' || prop === 'height' || prop === 'length') return 0;
      return recorder(owner, String(prop));
    },
    apply(_target, _this, args) {
      if (owner === 'main') mainCalls.push({ name, args: args.filter(a => typeof a === 'number') });
      return recorder(owner, name);
    },
    set() { return true; },
  });

  const canvas = { width: 320, height: 240, getContext: () => recorder('main'), addEventListener() {} };

  class FakePath2D { constructor(d) { this.d = d; } }
  class FakeOffscreenCanvas {
    constructor(width, height) { this.width = width; this.height = height; }
    getContext() { return recorder('cache'); }
    addEventListener() {}
  }

  const sandbox = {
    self: { postMessage() {}, location: { href: pathToFileURL(workerPath).href } },
    fetch: async () => ({ text: async () => '<svg><path d="M0 0 L24 24"/></svg>' }),
    Path2D: FakePath2D,
    OffscreenCanvas: FakeOffscreenCanvas,
    URL,
    performance: { now: () => now },
    requestAnimationFrame: cb => { frames.push(cb); return frames.length; },
    setTimeout: () => 0,
    clearTimeout: () => {},
    console: {
      log() {}, info() {}, debug() {},
      warn: (...args) => warnings.push(args.join(' ')),
      error: (...args) => errors.push(args.join(' ')),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'rendering-worker.js' });

  const send = (type, payload) => sandbox.self.onmessage({ data: { type, payload } });

  // Renders one frame of the given entities on a 16x16 map with one entity layer.
  // tiles: [{ id, sw, sh }] in one sprite sheet (sw/sh set the source size, so a test can tell
  // tiles apart from the drawImage arguments). now: the worker clock in ms (default: advances 1 s).
  function renderEntities({ tileSize = 16, entities = [], tiles = [], now: at } = {}) {
    send('init', { canvas, transportMode: 'postmessage' });
    send('update-sprites-batch', [{
      id: 'sheet',
      bitmap: { width: 256, height: 256 },
      tiles: tiles.map((t, i) => ({ id: t.id, sx: (i % 16) * 16, sy: Math.floor(i / 16) * 16, sw: t.sw ?? 16, sh: t.sh ?? 16 })),
      tileW: 16, tileH: 16,
    }]);
    send('update-map', {
      map: {
        width: 16, height: 16, tileSize, bgColor: '#000000', entities, narrativeNodes: [],
        layers: [{ id: 'E', name: 'Entities', type: 'entity', visible: true, solid: false, data: [] }],
      },
      tileFlags: {}, tileAnimations: {}, tileAnimSpeed: {}, entityAnimations: {}, tileIdMap: {},
    });
    mainCalls.length = 0;
    errors.length = 0;
    now = at ?? now + 1000;
    // Init and map updates each queue a frame; only the newest one renders, so one call is one frame.
    frames.splice(0).at(-1)?.(now);
    return { calls: mainCalls.splice(0), errors: [...errors], warnings: [...warnings] };
  }

  return { renderEntities, errors, warnings };
}

// The drawImage calls of a frame, each as { sw, sh, dx, dy, dw, dh } (source size and destination).
export function drawImages(calls) {
  return calls
    .filter(c => c.name === 'drawImage' && c.args.length >= 8)
    .map(c => {
      const a = c.args.slice(-8);
      return { sw: a[2], sh: a[3], dx: a[4], dy: a[5], dw: a[6], dh: a[7] };
    });
}
