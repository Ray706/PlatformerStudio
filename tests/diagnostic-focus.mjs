// PR29.5: diagnostics focus adapters resolve every actionable issue to its owner.
import assert from 'node:assert/strict';
import { buildFocusIndex, resolveDiagnosticFocus } from '../editor/diagnostic-focus.js';

const index = buildFocusIndex({
  overworld: {
    nodes: [{ id: 'n1' }, { id: 'n2' }],
    connections: [{ id: 'e1', from: 'n1', to: 'n2' }, { id: 'e2', from: 'gone', to: 'n2' }]
  },
  layers: [{ id: 'L-bg' }, { id: 'L-ent' }],
  entities: [{ id: 'ent-1', x: 3, y: 4 }],
  levels: [{ id: 'lvl-1' }],
  sprites: [{ id: 'sheet', name: 'Sheet', tiles: [{ id: 'tile-a' }, { id: 'tile-a' }] }]
});

const cases = [
  [{ code: 'unreachable-node', nodeId: 'n2' }, { action: 'node', id: 'n2', view: 'overworld' }],
  [{ code: 'duplicate-node-id', node: { id: 'n1' } }, { action: 'node', id: 'n1', view: 'overworld' }],
  [{ code: 'self-link', edgeId: 'e1' }, { action: 'node', id: 'n1', view: 'overworld' }],
  [{ code: 'missing-overworld-link', edge: { id: 'e1' } }, { action: 'node', id: 'n1', view: 'overworld' }],
  [{ code: 'missing-layer-id', layerId: 'L-ent' }, { action: 'layer', id: 'L-ent', view: 'map' }],
  [{ code: 'ragged-layer', layer: { id: 'L-bg' } }, { action: 'layer', id: 'L-bg', view: 'map' }],
  [{ code: 'missing-entity-reference', entityId: 'ent-1' }, { action: 'entity', id: 'ent-1', view: 'map' }],
  [{ code: 'missing-tile-asset', tileId: 'tile-a' }, { action: 'tile', id: 'tile-a', view: 'palette' }],
  [{ code: 'missing-level-reference', levelId: 'lvl-1' }, { action: 'level', id: 'lvl-1', view: 'map' }]
];
for (const [issue, expected] of cases) {
  const plan = resolveDiagnosticFocus(issue, index);
  assert.equal(plan.action, expected.action, issue.code);
  assert.equal(plan.id, expected.id, issue.code);
  assert.equal(plan.view, expected.view, issue.code);
}

// Missing targets and document-wide warnings are non-actionable and explain why.
const missing = resolveDiagnosticFocus({ code: 'missing-overworld-level', nodeId: 'ghost' }, index);
assert.equal(missing.action, 'none');
assert.match(missing.reason, /no longer exists/);
const edgeWithoutSource = resolveDiagnosticFocus({ code: 'missing-overworld-link', edgeId: 'e2' }, index);
assert.equal(edgeWithoutSource.action, 'none');
const global = resolveDiagnosticFocus({ code: 'lua-overworld-parity-review', severity: 'warning' }, index);
assert.equal(global.action, 'none');
assert.match(global.reason, /Document-wide/);
assert.equal(resolveDiagnosticFocus(null, index).action, 'none');

console.log('Diagnostic focus tests passed.');
