// PR35.4: a project import is staged. A failure injected at any later stage restores the
// previous map, levels, sprites, flags and tile registry, and a later import still succeeds.
// Loads the real editor/state.js (same JSON-patch library stub as project-budget.mjs).
// Run: node tests/project-import-rollback.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
installEditorStubs();

globalThis.window ??= globalThis;

const { state, deserializeMap } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { events } = await import(pathToFileURL(path.join(root, 'utils/events.js')).href);

const level = (id, name, width, height) => ({
  id, name, width, height, tileSize: 16,
  layers: [{ id: id + '-ground', name: 'Ground', visible: true, type: 'tile', solid: true,
    data: Array.from({ length: height }, () => Array(width).fill(null)) }],
  entities: [], narrativeNodes: []
});
const project = (name, levels) => ({
  version: 1,
  project: { name, levels, activeLevelId: levels[0].id },
  sprites: [], sounds: [], tileFlags: {}, tileAnimations: {}, entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}
});

const summary = () => ({
  name: state.project?.name,
  levelIds: (state.project?.levels || []).map(l => l.id),
  mapWidth: state.map?.width,
  sprites: state.sprites,
  isDirty: state.isDirty,
  hasUserChanges: state.hasUserChanges,
});

// A stage that throws once, after the live state has been replaced.
function failOnce(eventName) {
  let armed = true;
  const off = events.on(eventName, () => {
    if (!armed) return;
    armed = false;
    throw new Error(`injected failure at ${eventName}`);
  });
  return { off, fired: () => !armed };
}

await deserializeMap(project('Alpha', [level('a-1', 'Alpha 1', 4, 3)]), { origin: 'test' });
const before = summary();
assert.equal(before.name, 'Alpha');
assert.equal(before.mapWidth, 4);

for (const stage of ['sprites-changed', 'map-changed', 'zoom-changed', 'force-full-resync']) {
  const injected = failOnce(stage);
  await assert.rejects(
    deserializeMap(project('Beta', [level('b-1', 'Beta 1', 9, 9), level('b-2', 'Beta 2', 5, 5)]), { origin: 'test' }),
    new RegExp(`injected failure at ${stage}`),
    `failure at ${stage} is reported`
  );
  injected.off();
  assert.equal(injected.fired(), true, `${stage} was reached`);
  const after = summary();
  assert.deepEqual({ ...after, sprites: undefined }, { ...before, sprites: undefined }, `state restored after ${stage}`);
  assert.equal(after.sprites, before.sprites, 'sprite list is the previous array');
  assert.equal(state.isProcessingAssets, false, 'assets flag cleared');
}

// A later import still succeeds after the rollbacks.
await deserializeMap(project('Gamma', [level('g-1', 'Gamma 1', 6, 2)]), { origin: 'test' });
assert.equal(state.project.name, 'Gamma');
assert.equal(state.map.width, 6);

// Budget refusal happens before any staging, so the live project is untouched too.
const huge = project('Huge', Array.from({ length: 9 }, (_, i) => level('h-' + i, 'H' + i, 2048, 1024)));
await assert.rejects(deserializeMap(huge, { origin: 'test' }), err => err instanceof RangeError);
assert.equal(state.project.name, 'Gamma', 'refused import leaves the project in place');


// F-41: a failed import revokes every blob URL it created, and a sprite sheet
// that loads keeps its URL only while the live state holds it.
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
if (!globalThis.Image || !globalThis.Image.__stub) {
  globalThis.Image = class {
    static __stub = true;
    width = 1; height = 1;
    set src(url) {
      queueMicrotask(() => (String(url).startsWith('blob:') ? this.onload?.() : this.onerror?.()));
    }
  };
}
const created = [];
const revoked = new Set();
const realCreate = URL.createObjectURL;
const realRevoke = URL.revokeObjectURL;
URL.createObjectURL = blob => { const url = realCreate.call(URL, blob); created.push(url); return url; };
URL.revokeObjectURL = url => { revoked.add(url); return realRevoke.call(URL, url); };
const sheet = (id, name) => ({ id, name, blob: new Blob([PNG_1X1], { type: 'image/png' }) });

{
  const beforeSprites = state.sprites;
  const injected = failOnce('sprites-changed');
  created.length = 0;
  await assert.rejects(
    deserializeMap({ ...project('Sheets', [level('s-1', 'Sheet 1', 3, 3)]), sprites: [sheet(901, 'Hero'), sheet(902, 'Tiles')] }, { origin: 'test' }),
    /injected failure at sprites-changed/
  );
  injected.off();
  assert.equal(created.length, 2, 'both sheets created blob URLs');
  for (const url of created) assert.ok(revoked.has(url), 'blob URL revoked after the failed import: ' + url);
  assert.equal(state.sprites, beforeSprites, 'live sprite list restored');
  assert.equal(state.project.name, 'Gamma', 'live project restored');
}

// Malformed collections: a non-list sprite field is refused before any live change,
// and a null tile-flag map falls back to an empty map.
{
  const beforeName = state.project.name;
  const beforeWidth = state.map.width;
  const badSprites = project('Broken', [level('br-1', 'Broken 1', 5, 4)]);
  badSprites.sprites = 'not-a-list';
  await assert.rejects(deserializeMap(badSprites, { origin: 'test' }), TypeError);
  assert.equal(state.project.name, beforeName, 'refused sprite field leaves the project name');
  assert.equal(state.map.width, beforeWidth, 'refused sprite field leaves the map');
  assert.equal(state.isProcessingAssets, false, 'assets flag cleared after refusal');

  const badSounds = project('Sounds', [level('so-1', 'Sounds 1', 5, 4)]);
  badSounds.sounds = 'not-a-sound-list';
  await assert.rejects(deserializeMap(badSounds, { origin: 'test' }), TypeError);
  assert.equal(state.project.name, 'Gamma', 'refused sound field leaves the project name');
  assert.equal(state.isProcessingAssets, false, 'assets flag cleared after sound refusal');

  const nullFlags = project('Flags', [level('f-1', 'Flags 1', 5, 4)]);
  nullFlags.tileFlags = null;
  await deserializeMap(nullFlags, { origin: 'test' });
  assert.deepEqual(state.tileFlags, {}, 'null tile flags fall back to an empty map');
}
URL.createObjectURL = realCreate;
URL.revokeObjectURL = realRevoke;

// PR35.4: a null level list loads one blank level as the active map and in the level list.
{
  const nullLevels = project('NoLevels', [level('n-1', 'N1', 6, 6)]);
  nullLevels.project.levels = null;
  nullLevels.project.activeLevelId = 'n-1';
  await deserializeMap(nullLevels, { origin: 'test' });
  assert.equal(state.project.levels.length, 1, 'one blank level in the level list');
  assert.equal(state.map.id, state.project.levels[0].id, 'blank level is the active map');
  assert.equal(state.map.width, 40, 'blank level has the default width');
  assert.equal(state.map.height, 15, 'blank level has the default height');
  assert.ok(!state.project.levels.some(l => l.id === 'n-1'), 'previous map is not kept');
  assert.ok(state.map.layers.some(l => l.type === 'entity'), 'blank level has an entity layer');
}

// PR35.4: a failure before publish (the import-warning stage runs before any live field is
// replaced) leaves the previous project, levels and sprites exactly as they were.
{
  const beforeName = state.project.name;
  const beforeLevels = state.project.levels.map(l => l.id);
  const beforeSprites = state.sprites;
  const scripted = project('Scripted', [level('sc-1', 'Scripted 1', 7, 7)]);
  scripted.project.levels[0].entities = [{ id: 'sc-e', type: 'npc', x: 0, y: 0, script: 'return 1;' }];
  const injected = failOnce('import-warning');
  await assert.rejects(deserializeMap(scripted, { origin: 'test' }), /injected failure at import-warning/);
  injected.off();
  assert.equal(injected.fired(), true, 'import-warning stage was reached');
  assert.equal(state.project.name, beforeName, 'pre-publish failure keeps the project name');
  assert.deepEqual(state.project.levels.map(l => l.id), beforeLevels, 'pre-publish failure keeps the level list');
  assert.equal(state.sprites, beforeSprites, 'pre-publish failure keeps the sprite list');
  assert.equal(state.isProcessingAssets, false, 'assets flag cleared after pre-publish failure');
  // The same file imports once the listener is gone.
  await deserializeMap(scripted, { origin: 'test' });
  assert.equal(state.project.name, 'Scripted', 'retry after the injected failure succeeds');
}

console.log('project-import-rollback: injected failures at each stage restored the previous state; later imports succeed');
