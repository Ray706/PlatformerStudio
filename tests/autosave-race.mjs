// Source-text contract (PR60.2): the manual-save handler is a closure inside editor/project-panel.js; its body is extracted and run above, and the remaining wiring is checked as text.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const handlers = new Map();
let releaseSave;
let writes = 0;
let serialized;
globalThis.__autosaveFixture = {
  state: { revision: 1, isDirty: true, hasUserChanges: true, isProcessingAssets: false },
  serializeMap: async () => (serialized = { revision: globalThis.__autosaveFixture.state.revision }),
  storage: {
    saveProject: async () => { writes++; await new Promise(resolve => { releaseSave = resolve; }); }
  }
};
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (context.parentURL?.endsWith('/utils/autosave.js')) {
    const source = {
      '../editor/state.js': 'export const state=globalThis.__autosaveFixture.state; export const serializeMap=globalThis.__autosaveFixture.serializeMap;',
      './module-loader.js': 'export async function importUtilModule(){ return { storage: globalThis.__autosaveFixture.storage }; }',
      './ui.js': 'export function setStatus(){}',
      './local-storage.js': 'export function writeText(){return true;}'
    }[specifier];
    if (source) return { url: 'data:text/javascript,'+encodeURIComponent(source), shortCircuit:true };
  }
  return next(specifier, context);
}`));
globalThis.document = { addEventListener() {}, removeEventListener() {} };
globalThis.window = { addEventListener() {}, removeEventListener() {} };
const { initAutosave, disposeAutosave } = await import('../utils/autosave.js');
const events = { on: (name, callback) => {
  handlers.set(name, callback);
  return () => handlers.delete(name);
} };
initAutosave(events);
const state = globalThis.__autosaveFixture.state;
try {
  const save = handlers.get('force-save-immediate');
  const first = save();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(serialized, { revision: 1 });
  state.revision = 2;
  const overlapping = save();
  assert.equal(first, overlapping, 'overlapping autosaves share one flight');
  assert.equal(writes, 1);
  releaseSave();
  await first;
  assert.equal(state.isDirty, true, 'saving an older revision cannot clear a newer edit');
  const fresh = save();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(serialized, { revision: 2 });
  releaseSave();
  await fresh;
  assert.equal(state.isDirty, false, 'the current revision can clear dirty state');
} finally {
  disposeAutosave();
}
// The manual browser-save handler has the same revision contract.
const projectSource = readFileSync(new URL('../editor/project-panel.js', import.meta.url), 'utf8');
const handlerSource = projectSource.slice(projectSource.indexOf('  const handleSaveBrowser ='), projectSource.indexOf('  const duplicateLevel ='));
state.project = { id: 'project', name: 'Fixture' };
state.isDirty = true;
const manualSave = new Function('state', 'importUtilModule', 'nextId', 'commit', 'serializeMap', 'loadList', 'setStatus', 'setUpdateTrigger', 'events',
  handlerSource + '; return handleSaveBrowser;')(
  state, async () => ({ storage: globalThis.__autosaveFixture.storage }), () => 'project',
  () => { state.revision++; }, globalThis.__autosaveFixture.serializeMap,
  async () => {}, () => {}, () => {}, { emit() {} }
);
const staleManual = manualSave();
await new Promise(resolve => setImmediate(resolve));
state.revision++;
releaseSave();
await staleManual;
assert.equal(state.isDirty, true, 'manual save must preserve edits made during its write');
const freshManual = manualSave();
await new Promise(resolve => setImmediate(resolve));
releaseSave();
await freshManual;
assert.equal(state.isDirty, false);
console.log('autosave-race: automatic and manual save revisions, overlap, and edits during save passed');
