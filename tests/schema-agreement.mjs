// PR58.2 / R21-02: for every scalar LAYER_SCHEMA field, normalization and the
// validator agree. Garbage input is repaired to a value the validator accepts,
// valid input is kept, and the regular map and the overworld get the same cases.
// Run: node tests/schema-agreement.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// JSON-patch library is only reached by the generic fallback; these inputs never take it.
installEditorStubs();


const schema = await import(pathToFileURL(path.join(root, 'utils/document-schema.js')).href);
const state = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { LAYER_SCHEMA, validateDocumentSchema, repairScalarField } = schema;
const { normalizeDocument } = state;

const scalarFields = Object.entries(LAYER_SCHEMA).filter(([, spec]) => 'default' in spec);
assert.ok(scalarFields.length >= 10, 'expected the scalar layer fields in LAYER_SCHEMA');

const garbage = { visible: 'yes', locked: 0, solid: null, opacity: 'high', scrollSpeedX: NaN, scrollSpeedY: '2', infiniteTilingX: 'on', infiniteTilingY: null, placementMode: 'diagonal', name: '' };
const valid = { visible: false, locked: true, solid: false, opacity: 0.5, scrollSpeedX: 2, scrollSpeedY: 0.25, infiniteTilingX: true, infiniteTilingY: true, placementMode: 'freeform', name: 'Sky' };

const layerIssues = (issues) => issues.filter(issue => issue.field && scalarFields.some(([field]) => field === issue.field));

for (const kind of ['level', 'overworld']) {
  // 1. Garbage fields are repaired, and the validator reports no issue on them.
  const repaired = normalizeDocument({ width: 2, height: 2, layers: [{ id: 'a', type: 'tile', data: [[null, null], [null, null]], ...garbage }] }, kind);
  const layer = repaired.layers[0];
  for (const [field, spec] of scalarFields) {
    assert.equal(repaired.layers[0][field] === undefined, false, kind + ': ' + field + ' was not written');
    if (spec.type === 'boolean') assert.equal(typeof layer[field], 'boolean', kind + ': ' + field + ' is not boolean after repair');
    if (spec.type === 'number') assert.equal(Number.isFinite(layer[field]), true, kind + ': ' + field + ' is not finite after repair');
  }
  assert.equal(layer.visible, true, 'garbage visible takes the not-false rule');
  assert.equal(layer.solid, true, 'null solid takes the default');
  assert.equal(layer.placementMode, LAYER_SCHEMA.placementMode.default, 'unknown placementMode falls back');
  assert.equal(layer.name, LAYER_SCHEMA.name.default, 'empty name takes the default');
  assert.deepEqual(layerIssues(validateDocumentSchema(repaired, kind)), [], kind + ': validator disagrees with the repaired layer');

  // 2. Valid values survive normalization unchanged.
  const kept = normalizeDocument({ width: 2, height: 2, layers: [{ id: 'b', type: 'tile', data: [[null, null], [null, null]], ...valid }] }, kind).layers[0];
  for (const [field, value] of Object.entries(valid)) assert.equal(kept[field], value, kind + ': ' + field + ' changed a valid value');
}

// 3. repairScalarField agrees with the rules stated in the schema.
assert.equal(repairScalarField(undefined, LAYER_SCHEMA.visible), true);
assert.equal(repairScalarField(0, LAYER_SCHEMA.visible), true, 'not-false keeps any non-false value as true');
assert.equal(repairScalarField(false, LAYER_SCHEMA.visible), false);
assert.equal(repairScalarField('x', LAYER_SCHEMA.locked), true, 'plain booleans use !!');
assert.equal(repairScalarField(Infinity, LAYER_SCHEMA.opacity), LAYER_SCHEMA.opacity.default);
assert.equal(repairScalarField('row', LAYER_SCHEMA.placementMode), 'row');

console.log('schema-agreement: scalar layer fields repair to validator-accepted values on the level and overworld');
