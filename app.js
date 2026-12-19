import { 
  state, nextId, addLayer, resizeMap, serializeMap, deserializeMap, 
  undo as doUndo, redo as doRedo, commit, recomputeTileUsage
} from './editor/state.js';
import { initEditorShell } from './editor/shell.js?build=kenney-idle-v6';
import { exportAsZip } from './export/exporter.js?build=rust-wasm-exports-v1';
import { setStatus } from './utils/ui.js';
import { events } from './utils/events.js';
import { importUtilModule, importModuleFrom } from './utils/module-loader.js';
// R71: Extracted modules
import { loadDefaultAssets } from './utils/assets.js';
import { initAutosave } from './utils/autosave.js';
import { ensurePrepackagedMusic } from './utils/music-library.js';
import { ensurePrepackagedSfx } from './utils/sfx-library.js';
import { readText } from './utils/local-storage.js';
import { trusted } from './utils/doc-guard.js';

let isBootstrapping = true;

export function pushHistory() {
  commit('CANVAS_SNAPSHOT', null, true);
}

// \u2500\u2500 Bootstrap default map \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
trusted(() => {
if (!state.project.levels || state.project.levels.length === 0) {
  const levelId = nextId();
  const firstLevel = {
    id: levelId, name: 'Level 1', width: 40, height: 15,
    tileSize: 64, bgColor: state.themeConfig.editorBg || '#008EFD',
    layers: [], entities: [], narrativeNodes: [],
    variables: { score: 0, lives: 3, coins: 0 },
    levelMusicId: null
  };
  state.project.levels = [firstLevel];
  state.project.activeLevelId = levelId;
  state.map = firstLevel;
  
  // R11.1: Multi-depth background layers
  commit('LAYER_ADD', { name: 'Background 3', type: 'tile', solid: false }, false);
  state.map.layers[0].scrollSpeedX = 0.2;
  commit('LAYER_ADD', { name: 'Background 2', type: 'tile', solid: false }, false);
  state.map.layers[1].scrollSpeedX = 0.5;
  commit('LAYER_ADD', { name: 'Background 1', type: 'tile', solid: false }, false);
  state.map.layers[2].scrollSpeedX = 0.8;
  commit('LAYER_ADD', { name: 'Foreground', type: 'tile', solid: true }, false);
  state.map.layers[3].scrollSpeedX = 1.0;
  commit('LAYER_ADD', { name: 'Entities', type: 'entities', solid: false }, false);
  
  state.activeLayerIndex = 4; // Start on Entities
  recomputeTileUsage();
} else {
  // If restoring, find foreground to set as default active
  const fgIdx = state.map.layers.findIndex(l => l.name === 'Foreground');
  if (fgIdx !== -1) state.activeLayerIndex = fgIdx;
}
state.showGrid = true;
});

// End synchronous bootstrap phase
isBootstrapping = false;

// \u2500\u2500 Init Editor Shell \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
// The bundled music catalog is restored after every project load. Keep it
// lazy: entries point at their packaged files until a preview/export needs
// their bytes.
ensurePrepackagedMusic(state, commit, events);
events.on('map-changed', () => ensurePrepackagedMusic(state, commit, events));
ensurePrepackagedSfx(state, commit, events);
events.on('map-changed', () => ensurePrepackagedSfx(state, commit, events));

initEditorShell();

// R71.3: App.js now only handles initial bootstrapping and core event listeners
loadDefaultAssets();
initAutosave(events);

// \u2500\u2500 Tutorial \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
async function checkTutorial() {
  const tutorialSeen = readText('ps_tutorial_seen');
  if (tutorialSeen) return;
  try {
    const { storage } = await importUtilModule('storage.js', 'Storage');
    const projects = await storage.listProjects();
    if (projects.length === 0) {
      setTimeout(() => {
        importModuleFrom(import.meta.url, './tutorial.js', 'Tutorial').then(m => m.startTutorial());
      }, 1500);
    }
  } catch (e) {
    console.error("Tutorial check failed:", e);
  }
}
checkTutorial();

// F27.3: dirty state is owned by commit() (tracked user edits) and markUserEdit();
// this listener only refreshes tile usage, so system commits never dirty a project.
events.on('map-changed', () => {
  if (isBootstrapping || state.isRestoringDocument) return;
  recomputeTileUsage();
});

// Global error boundary
window.onerror = (msg, url, lineNo, columnNo, error) => {
  console.error('[Global Error]:', msg, error);
  setStatus(`Error: ${msg}`);
  return false;
};

window.onunhandledrejection = (event) => {
  console.error('[Unhandled Rejection]:', event.reason);
  setStatus(`Error: ${event.reason?.message || 'Async failure'}`);
};
