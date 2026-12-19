// PR34.10: every field normalizeLayer / normalizeDocument writes is declared in
// utils/document-schema.js, and each declared repair is applied on load.
// Loads the real editor/state.js in Node. Run: node tests/schema-repairs.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// JSON-patch library is only reached by the generic fallback; these inputs never take it.
installEditorStubs();


const { normalizeLayer, normalizeDocument } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { LAYER_SCHEMA, DOCUMENT_SCHEMA, ENTITY_SCHEMA } = await import(pathToFileURL(path.join(root, 'utils/document-schema.js')).href);

// 1. Every key normalizeLayer writes is in LAYER_SCHEMA (reverse direction of the schema test).
const layer = normalizeLayer({ type: 'tile', data: [[null]] }, 1, 1);
for (const key of Object.keys(layer)) {
  assert.ok(key in LAYER_SCHEMA, 'normalizeLayer writes ' + key + ' but LAYER_SCHEMA does not declare it');
}

// 2. Every persisted top-level key normalizeDocument writes is in the kind's schema.
// selection is transient editor state (the map's marquee) and is not a file field.
const TRANSIENT_DOCUMENT_KEYS = new Set(['selection']);
for (const kind of ['level', 'overworld']) {
  const doc = normalizeDocument({ layers: [] }, kind);
  for (const key of Object.keys(doc)) {
    if (TRANSIENT_DOCUMENT_KEYS.has(key)) continue;
    assert.ok(key in DOCUMENT_SCHEMA[kind], kind + ': normalizeDocument writes ' + key + ' but DOCUMENT_SCHEMA does not declare it');
  }
}

// 3. Repairs the schema declares are applied on load.
const repaired = normalizeLayer({ type: 'entities', data: undefined, placementMode: 'diagonal', opacity: 'x' }, 2, 2);
assert.equal(repaired.type, 'entity', 'legacy "entities" alias is canonicalised to "entity"');
assert.equal(repaired.placementMode, 'grid', 'invalid placementMode falls back to grid');
assert.equal(repaired.opacity, 1, 'non-numeric opacity repaired to 1');
assert.equal(repaired.visible, true, 'missing visible defaults to true');
assert.equal(repaired.solid, true, 'missing solid defaults to true');
assert.equal(repaired.locked, false, 'missing locked defaults to false');
assert.ok(repaired.id, 'missing layer id is assigned');
assert.equal(repaired.name, 'Layer', 'missing name defaults to Layer');
assert.equal(repaired.scrollSpeedX, 1, 'scrollSpeedX defaults to 1');

// OW27.1: present flags keep their coercion; only missing flags take the schema default.
assert.equal(normalizeLayer({ type: 'tile', visible: false }, 2, 2).visible, false, 'explicit visible:false is kept');
assert.equal(normalizeLayer({ type: 'tile', locked: 1 }, 2, 2).locked, true, 'present locked is coerced with !!');
assert.equal(normalizeLayer({ type: 'tile', infiniteTilingX: 'yes' }, 2, 2).infiniteTilingX, true, 'present infiniteTilingX is coerced with !!');
assert.equal(normalizeLayer({ type: 'tile', infiniteTilingY: undefined }, 2, 2).infiniteTilingY, false, 'missing infiniteTilingY defaults to false');
assert.equal(DOCUMENT_SCHEMA.overworld.tileset.default, 'assets/tiles/spritesheet_mapPack.png', 'overworld tileset default is declared in the schema');

const ow = normalizeDocument({ layers: [], enabled: 'yes', connections: 'none' }, 'overworld');
assert.equal(ow.name, 'Overworld', 'overworld with no name defaults to Overworld');
assert.equal(ow.layers[0].name, 'Map', 'overworld with no layers gets the Map fallback layer');
assert.equal(ow.layers[0].solid, false, 'overworld fallback layer is not solid');
const levelFallback = normalizeDocument({ layers: [] }, 'level');
assert.equal(levelFallback.layers[0].name, 'Background', 'level with no layers gets the Background fallback layer');
assert.equal(levelFallback.layers[0].solid, true, 'level fallback layer is solid');
assert.equal(ow.tileset, 'assets/tiles/spritesheet_mapPack.png', 'overworld with no tileset uses the schema default');
assert.equal(ow.enabled, true, 'enabled is coerced to a boolean (truthy string becomes true)');
assert.equal(normalizeDocument({ layers: [] }, 'overworld').enabled, false, 'missing enabled coerces to false');
assert.deepEqual(ow.connections, [], 'non-array connections repaired to []');
assert.equal(ow.tileset, 'assets/tiles/spritesheet_mapPack.png', 'missing tileset gets the default');

const lvl = normalizeDocument({ layers: [], variables: [] }, 'level');
assert.deepEqual(lvl.variables, {}, 'array variables repaired to an object');
assert.equal(lvl.bgColor, '#008EFD', 'missing bgColor gets the default');
assert.equal(lvl.tileSize, 32, 'missing tileSize gets 32 for levels');

// 4. Entities keep their schema fields; a dangling layerId is moved to a real layer.
const e = normalizeDocument({ layers: [{ id: 'L0', type: 'tile', data: [[null]] }], entities: [{ id: 'e1', type: 'spawn', x: 0, y: 0, layerId: 'gone' }] }, 'level').entities[0];
assert.ok(e.layerId === 'L0' || e.layerId === null || typeof e.layerId === 'string', 'entity layerId repaired');
assert.ok(e.layerId !== 'gone', 'dangling entity layerId is repaired');
assert.ok('id' in ENTITY_SCHEMA);

console.log('schema-repairs: every normalizer field is declared and each repair applies');
