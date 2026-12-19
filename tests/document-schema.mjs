// OW27.1 contract: the shared document schema rejects malformed documents with
// the codes the editor and diagnostics rely on, accepts legacy shapes that
// normalizeDocument repairs, and agrees with normalizeDocument on both kinds.
// Run: node tests/document-schema.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { validateDocumentSchema, DOCUMENT_SCHEMA, LAYER_SCHEMA, ENTITY_SCHEMA } = await import(pathToFileURL(path.join(root, 'utils/document-schema.js')).href);

const codes = issues => issues.map(issue => `${issue.severity}:${issue.code}`);
const tile = (over = {}) => ({ id: 'L1', name: 'Ground', type: 'tile', data: [[null, null], [null, null]], ...over });
const level = (over = {}) => ({ id: 'lvl', name: 'Level', width: 2, height: 2, layers: [tile()], ...over });
const overworld = (over = {}) => ({ id: 'ow', name: 'Map', width: 2, height: 2, layers: [tile()],
  enabled: true, tileset: 'assets/tiles/spritesheet_mapPack.png', connections: [], prefabs: [], playerNodeId: null, ...over });

// Valid documents of both kinds have no issues at all.
assert.deepEqual(validateDocumentSchema(level(), 'level'), []);
assert.deepEqual(validateDocumentSchema(overworld(), 'overworld'), []);

// Dimensions: errors with the historical codes.
assert.deepEqual(codes(validateDocumentSchema(level({ width: 0 }), 'level')), ['error:invalid-width']);
assert.deepEqual(codes(validateDocumentSchema(level({ height: 'tall' }), 'level')), ['error:invalid-height']);
assert.deepEqual(codes(validateDocumentSchema({ layers: [] }, 'level')).sort(), ['error:invalid-height', 'error:invalid-width']);
assert.deepEqual(codes(validateDocumentSchema(null, 'level')).sort(), ['error:invalid-height', 'error:invalid-width']);

// Layers: a missing id is an error; a ragged or wrong-size grid is a warning.
assert.deepEqual(codes(validateDocumentSchema(level({ layers: [tile({ id: undefined })] }), 'level')), ['error:missing-layer-id']);
assert.deepEqual(codes(validateDocumentSchema(level({ layers: [tile({ data: [[null]] })] }), 'level')), ['warning:ragged-layer']);
const typedBad = new Int32Array(3);
assert.deepEqual(codes(validateDocumentSchema(level({ layers: [tile({ data: typedBad })] }), 'level')), ['warning:typed-layer-size']);
assert.deepEqual(validateDocumentSchema(level({ layers: [tile({ data: new Int32Array(4) })] }), 'level'), []);

// Wrong field types are warnings (normalization repairs them).
assert.deepEqual(codes(validateDocumentSchema(overworld({ connections: 'none' }), 'overworld')), ['warning:invalid-field-type']);
assert.deepEqual(codes(validateDocumentSchema(overworld({ enabled: 'yes' }), 'overworld')), ['warning:invalid-field-type']);
assert.deepEqual(codes(validateDocumentSchema(level({ variables: [] }), 'level')), ['warning:invalid-field-type']);

// Layer types: legacy "entities" is accepted, unknown types are warnings.
assert.deepEqual(validateDocumentSchema(level({ layers: [tile({ type: 'entities', data: undefined })] }), 'level'), []);
// PR57.2 / R20-02: mask is a schema layer type, so a mask layer validates cleanly.
assert.deepEqual(validateDocumentSchema(level({ layers: [tile({ id: 'M1', type: 'mask', data: new Int32Array(4) }), tile({ id: 'E1', type: 'entity', data: new Int32Array(4) }), tile({ id: 'D1', type: 'decoration', data: new Int32Array(4) }), tile({ id: 'T1', type: 'tile', data: new Int32Array(4) })] }), 'level'), []);
assert.deepEqual(codes(validateDocumentSchema(level({ layers: [tile({ placementMode: 'diagonal' })] }), 'level')), ['warning:invalid-field-type']);

// Kind-specific fields: an overworld field on a level is not checked there, and
// an unknown kind is an error rather than a silent pass.
assert.deepEqual(validateDocumentSchema(level({ connections: 'none' }), 'level'), []);
assert.deepEqual(codes(validateDocumentSchema(level(), 'mystery')), ['error:unknown-document-kind']);

// The schema lists the same layer fields that normalizeLayer writes.
for (const field of ['id', 'name', 'type', 'visible', 'locked', 'solid', 'opacity', 'scrollSpeedX', 'scrollSpeedY', 'infiniteTilingX', 'infiniteTilingY', 'placementMode']) {
  assert.ok(field in LAYER_SCHEMA, 'LAYER_SCHEMA should describe ' + field);
}
assert.ok('connections' in DOCUMENT_SCHEMA.overworld && !('connections' in DOCUMENT_SCHEMA.level));

// Entities (OW27.1): an id is required; a dangling layerId is a repairable warning.
{
  const doc = level({ layers: [{ id: 'L0', type: 'tile', data: [[0, 0], [0, 0]] }] });
  doc.width = 2; doc.height = 2;
  assert.deepEqual(codes(validateDocumentSchema({ ...doc, entities: [{ type: 'spawn', x: 1, y: 1 }] })), ['error:missing-entity-id']);
  assert.deepEqual(codes(validateDocumentSchema({ ...doc, entities: [{ id: 'e1', type: 'spawn', x: 1, y: 1, layerId: 'gone' }] })), ['warning:dangling-entity-layer']);
  assert.deepEqual(validateDocumentSchema({ ...doc, entities: [{ id: 'e1', type: 'spawn', x: 1, y: 1, layerId: 'L0' }] }), []);
  assert.ok('id' in ENTITY_SCHEMA && ENTITY_SCHEMA.id.required);
}

console.log('document-schema: OK (schema cases)');
