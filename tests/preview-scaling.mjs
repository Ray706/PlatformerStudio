// Source-text contract (PR60.2): Runs the built preview in a mock DOM (behaviour); the dev-scale id and readout checks are text checks on index.html and the built panel string.
// End-to-end scaling check. Builds the real self-contained preview page (the
// generated bootstrap plus the bundled physics/renderer/engine templates), runs
// it against a minimal mock DOM, and measures what a tile actually draws as.
// It catches scaling bugs that source-text and per-module tests cannot, such as
// a correct helper whose value never reaches the renderer.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHTMLGame } from '../export/html-builders.js';
import { getExportResolution } from '../export/export-resolution.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const template = name => readFile(path.join(root, 'export/templates', name), 'utf8');
const stripEsm = src => src
  .replace(/^\s*export\s+(async\s+)?(class|function|const|let|var|default)\s+/gm, '$2 ')
  .replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '// inlined');
const bundle = (await Promise.all(['slime-slick.js.tpl', 'physics-core.js.tpl', 'audio.js.tpl', 'narrative.js.tpl', 'renderer.js.tpl', 'renderer-hud.js.tpl', 'rocky-roads-hazards.js.tpl', 'pixel-frog-hazards.js.tpl', 'pixel-frog-platforms.js.tpl', 'pixel-frog-surfaces.js.tpl', 'pixel-frog-traps.js.tpl', 'pixel-frog-saws.js.tpl', 'pixel-frog-fruit.js.tpl', 'pixel-frog-boxes.js.tpl', 'pixel-frog-heads.js.tpl', 'engine-rules.js.tpl', 'recording.js.tpl', 'engine-input.js.tpl', 'engine-director.js.tpl', 'engine-overworld.js.tpl', 'engine-pixel-frog-obstacles.js.tpl', 'engine-enemies.js.tpl', 'engine-collisions.js.tpl', 'engine-stomper.js.tpl', 'engine-interactions.js.tpl', 'engine-player.js.tpl', 'engine-level.js.tpl', 'engine-world-objects.js.tpl', 'engine.js.tpl'].map(template)))
  .map(stripEsm).join('\n')
  .replace('  start() {\n    // TASK-039', '  start() { globalThis.__engine = this;\n    // TASK-039'); // test-only hook

async function runPage(exportZoom, mapZoom, tileSize) {
  const cols = 60, rows = 30;
  const data = Array.from({ length: rows }, () => Array(cols).fill('t'));
  const level = {
    id: 'l', name: 'L', width: cols, height: rows, tileSize, bgColor: '#222',
    layers: [{ id: 'g', name: 'g', type: 'tile', visible: true, data, scrollSpeedX: 1, scrollSpeedY: 1 }],
    entities: [{ id: 'p', type: 'player', subtype: 'player', x: tileSize * 3, y: tileSize * 3, w: tileSize, h: tileSize, tileId: 't' }],
    narrativeNodes: []
  };
  const mapData = {
    project: { name: 'T', activeLevelId: 'l', levels: [level], exportZoom, rescaleMode: 'nearest' },
    editorZoom: mapZoom, tileSize,
    atlas: { files: ['data:image/png;base64,AAAA'], tileSize, mapping: { t: { atlasIndex: 0, ax: 0, ay: 0, aw: tileSize, ah: tileSize } }, atlasWidth: tileSize, atlasHeight: tileSize },
    tileFlags: { t: { solid: true } }, characterConfigs: { default: { walkSpeed: 200, jumpForce: -420 } }, id: 'l', ...level
  };
  const html = buildHTMLGame(mapData, [], bundle);
  const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(code => code.length > 2000);
  assert.equal(scripts.length, 1, 'one inline game script');

  const draws = [];
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const ctxImpl = {
    save() { stack.push(m.slice()); }, restore() { m = stack.pop() || [1, 0, 0, 1, 0, 0]; },
    scale(x, y) { m = mul(m, [x, 0, 0, y, 0, 0]); }, translate(x, y) { m = mul(m, [1, 0, 0, 1, x, y]); },
    rotate(a) { const c = Math.cos(a), s = Math.sin(a); m = mul(m, [c, s, -s, c, 0, 0]); },
    setTransform(a, b, c, d, e, f) { m = [a, b, c, d, e, f]; }, resetTransform() { m = [1, 0, 0, 1, 0, 0]; },
    transform(a, b, c, d, e, f) { m = mul(m, [a, b, c, d, e, f]); },
    drawImage(img, ...a) {
      if (a.length !== 8) return;
      const [, , sw, sh, , , dw, dh] = a;
      draws.push({ sw, sh, devW: dw * m[0], devH: dh * m[3] });
    },
    measureText() { return { width: 10 }; }, createLinearGradient() { return stub(); }, createPattern() { return {}; },
    getImageData() { return { data: new Uint8ClampedArray(4) }; }
  };
  const ctx = () => new Proxy(ctxImpl, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
  const sty = () => new Proxy({ setProperty(k, v) { this[k] = v; }, removeProperty() {}, getPropertyValue: () => '' }, { get: (t, k) => (k in t ? t[k] : ''), set: (t, k, v) => { t[k] = v; return true; } });
  function stub(extra = {}) {
    const t = { ...extra };
    return new Proxy(function () {}, {
      get(_, k) { if (k in t) return t[k]; if (k === Symbol.toPrimitive) return () => 0; if (k === 'then') return undefined; if (k === 'length') return 0; if (k === Symbol.iterator) return function* () {}; return (t[k] = stub()); },
      set(_, k, v) { t[k] = v; return true; }, apply() { return stub(); }, construct() { return stub(); }, has() { return true; }
    });
  }
  const canvasEl = { width: 300, height: 150, style: sty(), tabIndex: 0, getContext: ctx, addEventListener() {}, removeEventListener() {}, focus() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }), setAttribute() {}, toDataURL: () => '', captureStream: () => stub() };
  const listeners = {};
  const registry = {};
  class FakeEl {
    constructor() {
      this.children = []; this.style = sty(); this.listeners = {}; this.dataset = {}; this.textContent = ''; this._id = ''; this._cls = new Set();
      this.classList = { add: c => this._cls.add(c), remove: c => this._cls.delete(c), contains: c => this._cls.has(c), toggle() {} };
      this.getContext = ctx;
    }
    get id() { return this._id; }
    set id(v) { this._id = v; registry[v] = this; }
    appendChild(c) { this.children.push(c); return c; }
    append(...c) { this.children.push(...c); }
    replaceChildren(...c) { this.children = c; }
    addEventListener(t, f) { (this.listeners[t] ??= []).push(f); }
    removeEventListener() {}
    setAttribute() {}
    focus() {}
    click() { for (const f of this.listeners.click || []) f({ target: this, preventDefault() {}, stopPropagation() {} }); }
  }
  const fakeEl = () => new Proxy(new FakeEl(), { get: (t, k) => (k in t ? t[k] : stub()) });
  const trackedIds = new Set(['dev-level-select', 'dev-level-list', 'dev-level-resume', 'dev-scale-check']);
  const doc = new Proxy({
    getElementById: id => {
      if (id === 'gameCanvas') return canvasEl;
      if (registry[id]) return registry[id];
      if (id === 'r87-debug-panel') return null; // absent until the engine creates it
      if (trackedIds.has(id)) { const el = fakeEl(); el.id = id; return registry[id]; }
      return stub({ style: sty(), classList: stub(), dataset: {}, addEventListener() {} });
    },
    createElement: () => fakeEl(),
    addEventListener: (t, f) => { (listeners['d' + t] ??= []).push(f); }, removeEventListener() {},
    documentElement: { clientWidth: 1280, clientHeight: 720, style: {} }, body: stub({ style: sty(), classList: stub() }), head: stub(),
    querySelector: () => stub({ style: sty(), classList: stub(), addEventListener() {} }), querySelectorAll: () => [],
    readyState: 'complete', fonts: { ready: Promise.resolve(), load: () => Promise.resolve() }, title: '', hidden: false
  }, { get: (t, k) => (k in t ? t[k] : stub()), set: (t, k, v) => { t[k] = v; return true; } });
  const raf = [];
  const store = {};
  const localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem(k) { delete store[k]; } };
  const win = new Proxy({
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener: (t, f) => { (listeners['w' + t] ??= []).push(f); }, removeEventListener() {},
    requestAnimationFrame: f => { raf.push(f); return raf.length; }, cancelAnimationFrame() {}, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    visualViewport: null, location: { href: 'http://x/', search: '', hash: '', pathname: '/' }, parent: null, localStorage,
    setTimeout: (f, ms) => { if (!ms) Promise.resolve().then(f); return 1; }, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, postMessage() {}, open() {}
  }, { get: (t, k) => (k in t ? t[k] : globalThis[k]), set: (t, k, v) => { t[k] = v; return true; }, has: () => true });
  class FakeImage { constructor() { this.width = tileSize; this.height = tileSize; } set src(v) { this._s = v; Promise.resolve().then(() => this.onload && this.onload()); } get src() { return this._s; } addEventListener(t, f) { if (t === 'load') Promise.resolve().then(f); } decode() { return Promise.resolve(); } }
  const infoLines = [];
  const pageConsole = { ...console, info: (...a) => infoLines.push(a.join(' ')), log() {}, warn() {}, error: (...a) => infoLines.push('ERROR ' + a.join(' ')) };
  const env = {
    document: doc, window: win, Image: FakeImage, localStorage, requestAnimationFrame: win.requestAnimationFrame, cancelAnimationFrame() {}, console: pageConsole,
    navigator: { userAgent: 'node', maxTouchPoints: 0, getGamepads: () => [], clipboard: {} },
    AudioContext: class { constructor() { return stub({ state: 'running', currentTime: 0, destination: stub(), sampleRate: 44100 }); } },
    fetch: () => Promise.reject(new Error('no fetch')), self: win, getComputedStyle: () => ({ getPropertyValue: () => '' }),
    createImageBitmap: () => Promise.resolve({ width: tileSize, height: tileSize, close() {} }),
    OffscreenCanvas: class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx(); } },
    ResizeObserver: class { observe() {} disconnect() {} }, CustomEvent: class {}, Event: class {}, history: { replaceState() {} }
  };
  const names = Object.keys(env);
  delete globalThis.__engine;
  await new Function(...names, '"use strict";return (async()=>{' + scripts[0] + '\n})()')(...names.map(n => env[n]));
  await new Promise(resolve => setTimeout(resolve, 50));
  for (const f of [...(listeners.dDOMContentLoaded || []), ...(listeners.wload || [])]) await f({});
  await new Promise(resolve => setTimeout(resolve, 100));
  const engine = globalThis.__engine;
  assert(engine, 'engine started');
  engine.gameState = 'playing';
  let t = 1000;
  for (let i = 0; i < 12 && raf.length; i++) { const f = raf.shift(); draws.length = 0; t += 16; f(t); if (draws.length > 20) break; }
  const tile = draws.find(d => d.sw === tileSize && d.sh === tileSize);
  assert(tile, 'a tile was drawn');
  // Touch flow: the developer level select has a Scale check button that opens the readout.
  assert(html.includes('id="dev-scale-check"'), 'developer level select offers a Scale check button');
  const button = registry['dev-scale-check'];
  assert(button && button.listeners.click?.length, 'Scale check button is wired');
  button.click();
  for (let i = 0; i < 3 && !registry['r87-debug-panel']; i++) { raf.shift()(t += 16); }
  raf.shift()(t += 16);
  const panel = registry['r87-debug-panel'];
  assert(panel, 'Scale check opens the readout panel without a keyboard');
  const panelText = panel.children.map(child => child.textContent).join('\n');
  panel.click();
  raf.shift()(t += 16);
  assert.equal(panel.style.display, 'none', 'tapping the panel closes it');
  return { canvas: [canvasEl.width, canvasEl.height], engine, tile: [tile.devW, tile.devH], infoLines, panelText };
}

// The case from the bug report: 16px grid, 240x135 crop (Export Zoom 0.5), Map Zoom 400%.
{
  const r = await runPage(0.5, 4, 16);
  assert.deepEqual(r.canvas, [960, 540], 'output render surface is 960x540');
  assert.deepEqual([r.engine.VW, r.engine.VH], [240, 135], 'camera still covers 240x135 world pixels');
  assert.equal(r.engine.renderScale, 4);
  assert.deepEqual(r.tile, [64, 64], 'a 16x16 cell draws as 64x64 device pixels');
  assert.equal(r.canvas[0] / r.tile[0], 15, '15 cells across');
  assert.equal(r.canvas[1] / r.tile[1], 8.4375, '8.4375 cells down');
  for (const expected of ['Surface 960x540', 'Camera 240x135 world px', 'Magnification 400%', 'Tile 16px -> 64px', 'Cells 15 x 8.4375']) {
    assert(r.panelText.includes(expected), 'Scale check readout shows "' + expected + '": ' + JSON.stringify(r.panelText));
  }
  const info = r.infoLines.find(line => line.includes('[PlatformerStudio] render surface'));
  assert(info && info.includes('960x540') && info.includes('240x135') && info.includes('Export Zoom 0.5') && info.includes('400%') && info.includes('64px wide') && info.includes('15 x 8.4375'), 'startup log states the real values: ' + info);
}

// Every combination keeps surface = crop x magnification, and tiles = tile size x magnification.
for (const [exportZoom, mapZoom, tileSize] of [[0.5, 4, 32], [1, 2, 16], [1, 1, 16], [2, 1, 16], [0.25, 4, 16]]) {
  const expected = getExportResolution(exportZoom, mapZoom);
  const r = await runPage(exportZoom, mapZoom, tileSize);
  const label = exportZoom + '/' + mapZoom + '/' + tileSize;
  assert.deepEqual(r.canvas, [expected.renderWidth, expected.renderHeight], 'surface ' + label);
  assert.deepEqual([r.engine.VW, r.engine.VH], [expected.worldWidth, expected.worldHeight], 'camera crop ' + label);
  assert.deepEqual(r.tile, [tileSize * mapZoom, tileSize * mapZoom], 'tile device size ' + label);
}

console.log('preview-scaling: generated preview page draws 16px tiles at 64px for a 240x135 crop on a 960x540 surface');
