/**
 * R71.2: Autosave module extracted from app.js
 */
import { state, serializeMap } from '../editor/state.js';
import { setStatus } from './ui.js';
import { importUtilModule } from './module-loader.js';
import { writeText } from './local-storage.js';

/** @type {number | undefined} */
/** @type {ReturnType<typeof setTimeout> | undefined} */
let _autosaveTimer;
/** @type {Array<(() => void) | undefined>} */
let _listeners = [];
/** @type {Promise<unknown> | null} */
let saveInFlight = null;

function forceSaveNow() {
  if (saveInFlight) return saveInFlight;
  saveInFlight = saveCurrentRevision()
    .then(saved => {
      if (saved && _listeners.length && state.isDirty && state.hasUserChanges) scheduleAutosave();
    })
    .finally(() => { saveInFlight = null; });
  return saveInFlight;
}

async function saveCurrentRevision() {
  if (state.isProcessingAssets) return;
  const revision = state.revision;
  try {
    const { storage } = await importUtilModule('storage.js', 'Storage');
    const data = await serializeMap(true);
    await storage.saveProject('autosave', data);
    writeText('ps_autosave_time', new Date().toISOString());
    if (state.revision === revision) {
      setStatus('Saved');
      state.isDirty = false;
    }
    return true;
  } catch(e) {
    console.error("Autosave failed:", e);
    return false;
  }
}

function scheduleAutosave() {
  clearTimeout(_autosaveTimer);
  // R97: Don't autosave until user has made at least one change
  if (!state.hasUserChanges) return;
  _autosaveTimer = setTimeout(async () => {
    if (state.isProcessingAssets) {
      scheduleAutosave(); 
      return;
    }
    await forceSaveNow();
  }, 2000);
}

function handleVisibilityChange() {
  if (document.visibilityState === 'hidden' && state.isDirty && state.hasUserChanges) {
    forceSaveNow();
  }
}

function handlePageHide() {
  if (state.isDirty && state.hasUserChanges) forceSaveNow();
}

/** @param {BeforeUnloadEvent} e */
function handleBeforeUnload(e) {
  if (state.isDirty && state.hasUserChanges) {
    forceSaveNow();
    e.preventDefault();
    e.returnValue = '';
  }
}

/** @param {{ on: (name: string, fn: (...args: any[]) => void) => (() => void) | undefined }} events */
export function initAutosave(events) {
  disposeAutosave();
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', handlePageHide);
  window.addEventListener('beforeunload', handleBeforeUnload);
  _listeners = [
    events.on('map-changed', () => scheduleAutosave()),
    events.on('force-save-immediate', forceSaveNow)
  ];
}

export function disposeAutosave() {
  clearTimeout(_autosaveTimer);
  _autosaveTimer = undefined;
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('pagehide', handlePageHide);
  window.removeEventListener('beforeunload', handleBeforeUnload);
  _listeners.forEach(off => off?.());
  _listeners = [];
}
