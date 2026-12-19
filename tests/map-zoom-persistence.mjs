// The Map Zoom slider also sets the preview/export magnification, so it must
// survive a page refresh. Restored once when the state module loads; saved only
// from user zoom actions (not from the startup zoom-changed emit).
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// JSON-patch library is a browser import-map dependency; these paths never reach it.
installEditorStubs();
globalThis.window ??= globalThis;

const store = new Map([['ps_project_namespace', 'ns_test'], ['ps_map_zoom:ns_test', '4']]);
globalThis.localStorage = {
  getItem: key => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: key => { store.delete(key); }
};

const { state, persistMapZoom } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
assert.equal(state.zoom, 4, 'zoom is restored from storage when the editor loads');

state.zoom = 2.5;
persistMapZoom();
persistMapZoom(); // rapid wheel/slider events collapse into one write
await new Promise(resolve => setTimeout(resolve, 300));
assert.equal(store.get('ps_map_zoom:ns_test'), '2.5', 'a user zoom change is saved');

console.log('map-zoom-persistence: Map Zoom is restored on load and saved on user zoom changes');
