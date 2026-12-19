// PR35.4: an end-to-end run of the real loadDefaultAssets with a compact `sprites:` manifest.
// The stomper-terrain sheet's YAML is replaced by a fixture; every other default sheet fails to load,
// which also checks that one bad sheet does not stop the rest. The YAML stub parses JSON, which is
// valid YAML, so the fixture is written as JSON.
// Loads the real utils/assets.js and editor/state.js (JSON-patch library and MIDI stubs as in import-staging-order.mjs).
// Run: node tests/compact-sprites-loader.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
installEditorStubs({ midi: 'buffer', yaml: true });

globalThis.window ??= globalThis;

// Only the fixture sheet's PNG loads; every other sheet's image fails.
const FIXTURE_PNG = 'assets/tiles/spritesheet-stomper-terrain.png';
const FIXTURE_YAML = 'assets/tiles/spritesheet-stomper-terrain.yaml';
globalThis.Image = class {
  width = 128; height = 128; naturalWidth = 128; naturalHeight = 128;
  set src(url) { queueMicrotask(() => (String(url) === FIXTURE_PNG ? this.onload?.() : this.onerror?.())); }
};

// The compact manifest. Expected tile IDs are listed below; invalid entries are skipped or fall back.
const fixture = {
  sprite_width: 16,
  sprite_height: 16,
  sprites: [
    { name: 'crate', x: 0, y: 0, width: 16, height: 16 },
    { name: 'crate-b', x: 16, y: 0, width: 16, height: 16, frame: 2, fxSpeed: 8, animationSpeed: 4 },
    { name: 'bad-x', x: 'abc', y: -4, width: -8, height: 'NaN' },
    { name: 'dup', x: 32, y: 0, width: 16, height: 16 },
    { name: 'dup', x: 48, y: 0, width: 16, height: 16 },
    null,
    'not-an-object',
    { x: 0, y: 0, width: 16, height: 16 }
  ]
};

const realFetch = globalThis.fetch;
globalThis.fetch = async url => {
  const u = String(url);
  const reply = (body, ok = true) => ({ ok, status: ok ? 200 : 404, text: async () => body });
  if (u === FIXTURE_YAML) return reply(JSON.stringify(fixture));
  if (u === 'character-configs.yaml' || u === 'enemy-behaviors.yaml') return reply('{}');
  return reply('', false);
};

// Failed sheets log through console; silence them so the output is only the result.
const originalWarn = console.warn;
const originalError = console.error;
console.warn = () => {};
console.error = () => {};

const { state } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { loadDefaultAssets } = await import(pathToFileURL(path.join(root, 'utils/assets.js')).href);

await loadDefaultAssets();
console.warn = originalWarn;
console.error = originalError;
globalThis.fetch = realFetch;

const sheet = state.sprites.find(s => s.id === 'stomper-terrain');
assert.ok(sheet, 'the fixture sheet is installed even though other sheets failed');
const tiles = new Map(sheet.tiles.map(t => [t.id, t]));
assert.deepEqual([...tiles.keys()], ['crate', 'crate-b', 'bad-x', 'dup', 'dup_4'],
  'valid entries keep their order; duplicate names get the manifest index; nameless and non-object entries are skipped');

const crate = tiles.get('crate');
assert.deepEqual({ sx: crate.sx, sy: crate.sy, sw: crate.sw, sh: crate.sh }, { sx: 0, sy: 0, sw: 16, sh: 16 });

const crateB = tiles.get('crate-b');
assert.equal(crateB.sx, 16);
assert.equal(crateB.frame, 2);
assert.equal(crateB.fxSpeed, 8);
assert.equal(crateB.animationSpeed, 4);

const bad = tiles.get('bad-x');
assert.equal(bad.sx, 0, 'non-numeric x falls back to 0');
assert.equal(bad.sy, 0, 'negative y falls back to 0');
assert.equal(bad.sw, 16, 'negative width falls back to the tile width');
assert.equal(bad.sh, 16, 'NaN height falls back to the tile height');
for (const t of sheet.tiles) {
  for (const v of [t.sx, t.sy, t.sw, t.sh, t.frame, t.fxFrame, t.fxSpeed]) {
    assert.ok(Number.isFinite(v) && v >= 0, t.id + ' has a non-negative finite value: ' + v);
  }
}

console.log('compact-sprites-loader: a compact sprites: manifest loads through loadDefaultAssets with valid entries kept and invalid values normalized.');
