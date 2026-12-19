// OW27.20: the Lua export does not run the overworld. The export must say so (warning
// lua-overworld-parity-review) and its profile must not claim full overworld support.
// HTML export keeps the overworld with no parity warning. Run: node tests/overworld-lua-parity.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { validateExportData, EXPORT_PROFILES } = await import(
  pathToFileURL(path.join(root, 'utils/export-validation.js')).href
);

const mapData = {
  project: { levels: [{ id: 'l1', name: 'L1', width: 2, height: 2, layers: [] }] },
  overworld: { enabled: true, nodes: [], connections: [], layers: [], entities: [] }
};

const lua = validateExportData({ mapData, format: 'lua' });
assert.ok(lua.warnings.some(issue => issue.code === 'lua-overworld-parity-review'),
  'Lua export with an enabled overworld must warn about parity');

const html = validateExportData({ mapData, format: 'html' });
assert.equal(html.warnings.some(issue => issue.code === 'lua-overworld-parity-review'), false,
  'HTML export must not carry the Lua parity warning');

assert.equal(EXPORT_PROFILES.lua.capabilities.overworld, 'review',
  'Lua profile must mark overworld as review, not full support');
assert.equal(EXPORT_PROFILES['html-self-contained'].capabilities.overworld, true);

// A project with the overworld disabled needs no parity warning in Lua either.
const disabled = validateExportData({ mapData: { ...mapData, overworld: { enabled: false } }, format: 'lua' });
assert.equal(disabled.warnings.some(issue => issue.code === 'lua-overworld-parity-review'), false);

console.log('overworld-lua-parity: all checks passed');
