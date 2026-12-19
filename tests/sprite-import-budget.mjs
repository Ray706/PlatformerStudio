// PR35.2: an over-budget sprite sheet is refused from its header, before any decode, and the
// project state is kept. Sheets whose header cannot be read still decode and hit the post-decode check.
// Loads the real editor/state.js (same harness as project-import-rollback.mjs).
// Run: node tests/sprite-import-budget.mjs
// Source-text contract (PR60.2): upload wiring in editor/shell.js needs a DOM; the helper behaviour is tested above.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
installEditorStubs();

globalThis.window ??= globalThis;

// Blob URLs are recorded so the fake decoder can read the bytes behind them.
const blobByUrl = new Map();
const blobUrlsCreated = [];
const realCreateObjectURL = URL.createObjectURL;
URL.createObjectURL = blob => {
  const url = realCreateObjectURL.call(URL, blob);
  blobByUrl.set(url, blob);
  blobUrlsCreated.push(url);
  return url;
};

// Decode stand-in: counts every decode, and reports the header size unless the test sets a decoded size.
const decodes = [];
const decodedSize = new Map();
class FakeImage {
  set src(url) {
    decodes.push(url);
    queueMicrotask(async () => {
      const blob = blobByUrl.get(url);
      if (!blob) return this.onerror?.(new Error('no blob for ' + url));
      const size = decodedSize.get(blob) ?? (await pixelSize(blob));
      this.width = size.width;
      this.height = size.height;
      this.onload?.();
    });
  }
}
globalThis.Image = FakeImage;

const { parseImageHeader } = await import(pathToFileURL(path.join(root, 'utils/image-header.js')).href);
async function pixelSize(blob) {
  return parseImageHeader(new Uint8Array(await blob.arrayBuffer())) ?? { width: 1, height: 1 };
}

const { state, deserializeMap } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);

// PNG header only: enough for the header reader, and far smaller than the sheet it describes.
function pngBlob(width, height) {
  const b = new Uint8Array(29);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(b.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  b[24] = 8; b[25] = 6;
  return new Blob([b], { type: 'image/png' });
}

const level = (id, name, width, height) => ({
  id, name, width, height, tileSize: 16,
  layers: [{ id: id + '-ground', name: 'Ground', visible: true, type: 'tile', solid: true,
    data: Array.from({ length: height }, () => Array(width).fill(null)) }],
  entities: [], narrativeNodes: []
});
const project = (name, sprites) => ({
  version: 1,
  project: { name, levels: [level(name + '-1', name, 4, 3)], activeLevelId: name + '-1' },
  sprites, sounds: [], tileFlags: {}, tileAnimations: {}, entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}
});
const sheet = (name, blob) => ({ name, dataUrl: blob, isCustom: true, tiles: [] });
const summary = () => ({
  name: state.project?.name,
  sprites: state.sprites.map(s => s.name),
  spriteRefs: state.sprites.map(s => s.img),
  mapWidth: state.map?.width,
  isDirty: state.isDirty,
});

// Baseline project with one ordinary sheet.
await deserializeMap(project('Base', [sheet('base.png', pngBlob(16, 16))]), { origin: 'test' });
const base = summary();
assert.equal(base.name, 'Base');
assert.equal(base.sprites.length, 1);
const decodedBase = decodes.length;

// 1. One sheet over the 8192px side limit is refused from its header, with no decode.
const beforeWide = blobUrlsCreated.length;
await assert.rejects(
  deserializeMap(project('Wide', [sheet('wide.png', pngBlob(16384, 16))]), { origin: 'test' }),
  /exceeds the 8192px side limit/
);
assert.equal(decodes.length, decodedBase, 'refused sheet was not decoded');
assert.deepEqual(summary(), base, 'state kept after a side-limit refusal');
assert.equal(blobUrlsCreated.length, beforeWide, 'no object URL created for the refused sheet');

// 2. Two sheets, each within the side limit, that together exceed the 32M total pixels.
const beforeTotal = blobUrlsCreated.length;
await assert.rejects(
  deserializeMap(project('Many', [sheet('a.png', pngBlob(4096, 4097)), sheet('b.png', pngBlob(4096, 4097))]), { origin: 'test' }),
  /exceed the limit of .* total pixels/
);
assert.equal(decodes.length, decodedBase, 'total-pixel refusal decoded nothing');
assert.equal(blobUrlsCreated.length, beforeTotal, 'total-pixel refusal created no object URLs');
assert.deepEqual(summary(), base, 'state kept after a total-pixel refusal');

// 3. Ordinary sheets still load, and each one is decoded once.
await deserializeMap(project('Fine', [sheet('x.png', pngBlob(512, 512)), sheet('y.png', pngBlob(640, 480))]), { origin: 'test' });
assert.equal(state.project.name, 'Fine');
assert.deepEqual(state.sprites.map(s => [s.name, s.img.width, s.img.height]), [['x.png', 512, 512], ['y.png', 640, 480]]);
assert.equal(decodes.length, decodedBase + 2, 'each ordinary sheet decoded once');

// 4. A sheet whose header cannot be read still decodes, and the post-decode check refuses it.
const unreadable = new Blob([new Uint8Array(64).fill(7)]);
decodedSize.set(unreadable, { width: 9000, height: 2 });
const beforeFallback = summary();
const decodesBeforeFallback = decodes.length;
await assert.rejects(
  deserializeMap(project('Opaque', [sheet('opaque.bin', unreadable)]), { origin: 'test' }),
  /exceeds the 8192px side limit/
);
assert.equal(decodes.length, decodesBeforeFallback + 1, 'unreadable header falls back to decode');
assert.deepEqual(summary(), beforeFallback, 'state kept after a post-decode refusal');

// Upload path (editor/shell.js): the header check runs before the file is decoded, and the
// refusal uses the same budget. shell.js needs a DOM to render, so this is a wiring check.
const { readFileSync } = await import('node:fs');
const shell = readFileSync(path.join(root, 'editor/shell.js'), 'utf8');
// PR59.1: the header read and budget check live in utils/budgeted-image.js (tests/budgeted-image.mjs).
const headerCheck = shell.indexOf('checkImageBudget(file, state.sprites)');
const decodeCall = shell.indexOf('const img = new Image();', headerCheck);
assert.ok(headerCheck > 0, 'upload checks the header through the shared helper');
assert.ok(shell.includes("import { checkImageBudget } from '../utils/budgeted-image.js'"), 'upload imports the shared helper');
assert.ok(decodeCall > headerCheck, 'upload decodes only after the header check');
const helperSource = readFileSync(path.join(root, 'utils/budgeted-image.js'), 'utf8');
assert.ok(helperSource.includes('readImageDimensions(file)') && helperSource.includes('assertSpriteBudget('), 'the helper reads the header and checks the project-wide budget');

console.log('sprite-import-budget: over-budget sheets refused from headers before decode, state kept, fallback decode still checked.');
