// Source-text contract (PR60.2): the diagnostics panel renders through the DOM, so its loader-issue wiring is checked as text; the focus dispatcher is run for real above.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recordSheetDiagnostics, getAssetDiagnostics } from '../utils/asset-diagnostics.js';
import { buildFocusIndex, resolveDiagnosticFocus } from '../editor/diagnostic-focus.js';

recordSheetDiagnostics('map', 'sheet.yaml', [
  { level: 'warn', id: 'tile', message: 'Wrong size' },
  { level: 'info', id: null, message: 'Summary' }
]);
assert.deepEqual(getAssetDiagnostics(), [{
  severity: 'warning', code: 'sheet-metadata', source: 'sheet.yaml',
  sheetId: 'map', tileId: 'tile', message: 'Wrong size'
}]);
getAssetDiagnostics()[0].message = 'mutated';
assert.equal(getAssetDiagnostics()[0].message, 'Wrong size');
recordSheetDiagnostics('map', 'sheet.yaml', []);
assert.deepEqual(getAssetDiagnostics(), [], 'successful reload clears obsolete issues');
recordSheetDiagnostics('map', 'sheet.yaml', Array.from({ length: 999 }, () => ({ level: 'error', message: 'bad entry' })));
assert.equal(getAssetDiagnostics().length, 200, 'per-sheet diagnostics are bounded');

// Exercise the real focus dispatcher with an actual resolver and fixture store.
const source = readFileSync(new URL('../editor/diagnostics-panel.js', import.meta.url), 'utf8');
const functionSource = source.slice(source.indexOf('export function focusDiagnosticIssue'), source.indexOf('export function DiagnosticsPanel'));
const state = { map: { layers: [], entities: [] }, project: { levels: [{ id: 'other-level' }] }, overworld: {}, sprites: [] };
const commands = [];
const emitted = [];
const focus = new Function('state', 'commit', 'events', 'buildFocusIndex', 'resolveDiagnosticFocus',
  functionSource.replace('export ', '') + '; return focusDiagnosticIssue;')(
  state, (...args) => commands.push(args), { emit: (...args) => emitted.push(args) }, buildFocusIndex, resolveDiagnosticFocus
);
assert.equal(focus({ levelId: 'other-level' }).action, 'level');
assert.deepEqual(commands, [['LEVEL_SWITCH', 'other-level']]);
assert(emitted.some(([name, view]) => name === 'ui-request-view' && view === 'map'));
assert(source.includes('...getAssetDiagnostics()'), 'diagnostics panel includes loader issues');
console.log('asset-diagnostics: loader records, stale removal, bounds, and actual level-focus dispatcher passed');
