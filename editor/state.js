import { isTrustedWrite, trusted, trustedAsync, devcheckEnabled, installDocumentGuard, unguard } from '../utils/doc-guard.js';
import { compare, applyPatch } from 'fast-json-patch';
import { validateDirector } from '../utils/director.js';
import { validateSceneAssets } from '../utils/scene-assets.js';
import { validateLevelImportBatch } from '../utils/level-import.js';
import { events } from '../utils/events.js';
import { mergeSoundNames } from '../utils/missing-audio.js';
import { measureAsync } from '../utils/perf-budget.js';
import { importWithRetry } from '../utils/module-loader.js';
import { readImageDimensions } from '../utils/image-header.js';
import { repairLayerScalars, LAYER_SCHEMA, DOCUMENT_SCHEMA, DEFAULT_TILE_SIZE, DEFAULT_DOCUMENT_NAME, DEFAULT_FALLBACK_LAYER, validateDocumentSchema, documentDimensions, isWithinDocumentBudget, assertDocumentBudget, assertProjectBudget, isWithinProjectBudget, assertTileSizeBudget, assertSpriteBudget, LEGACY_LAYER_TYPE_ALIASES, PLACEMENT_MODES } from '../utils/document-schema.js';
import { analyzeGraph } from '../utils/overworld-graph.js';
import { readText, writeText } from '../utils/local-storage.js';
import { __DEV__, exposeDevHook } from '../utils/dev-flags.js';
import { normalizeExportZoom } from '../export/export-resolution.js';
import { commitUnchecked, projectBudgetDocuments, redoUnchecked, undoUnchecked } from './state-history.js';
import { cloneValue, normalizeDocument, normalizeProjectDocumentsUnchecked, repairProjectReferencesUnchecked } from './state-normalize.js';
import { createBlankLevel } from './state-snapshot.js';
export { normalizeDocument, normalizeLayer, remapImportedIds, validateDocumentShape, validateOverworld } from './state-normalize.js';
export { clearHistory, getCommitLog } from './state-history.js';
export { cloneDocumentForSerialization, cloneProjectForSerialization, copyLayerGrid, getDocumentTileAt, mergeEntityFxDefaults, setDocumentTileAt, spriteManager };
export { __DEV__ };

const DEFAULT_ENTITY_FX_DEFAULTS = {
  player_stomper: { walk: 'stomper.walk-dust', stomp: 'stomper.stomp-dust', land: 'stomper.land-dust' },
  stomper_walker: { walk: 'stomper.walk-dust', kill: 'stomper.hit' },
  stomper_flyer: { kill: 'stomper.hit' },
  stomper_gem: { collect: 'stomper.gem-collect' },
  stomper_sapphire: { collect: 'stomper.gem-collect' },
  stomper_crate: { break: 'stomper.hit' },
  stomper_breakable_brick: { break: 'stomper.hit' },
  coin_gold: { collect: 'collect.coin-gold' },
  coin_silver: { collect: 'collect.coin-silver' },
  coin_bronze: { collect: 'collect.coin-bronze' }
};

function mergeEntityFxDefaults(overrides = {}) {
  const merged = Object.fromEntries(Object.entries(DEFAULT_ENTITY_FX_DEFAULTS)
    .map(([key, bindings]) => [key, { ...bindings }]));
  for (const [key, bindings] of Object.entries(overrides || {})) {
    merged[key] = { ...(merged[key] || {}), ...(bindings || {}) };
  }
  return merged;
}

/**
 * R20.3: SpriteManager Lifecycle Controller
 * Manages Blob URL ref-counting and memory estimation to prevent leaks.
 */
class SpriteManager {
  constructor() {
    this.refRegistry = new Map(); // blobUrl -> refCount
    this.memoryUsage = 0; // Estimated bytes
  }

  acquire(/** @type {any} */ url, /** @type {any} */ width, /** @type {any} */ height) {
    if (!url || !url.startsWith('blob:')) return;
    const count = this.refRegistry.get(url) || 0;
    this.refRegistry.set(url, count + 1);
    
    // Rough estimate: 4 bytes per pixel (RGBA)
    if (count === 0 && width && height) {
      this.memoryUsage += width * height * 4;
    }
    this.logMemory();
  }

  release(/** @type {any} */ url, /** @type {any} */ width, /** @type {any} */ height) {
    if (!url || !url.startsWith('blob:')) return;
    const count = this.refRegistry.get(url);
    if (!count) return;

    if (count === 1) {
      URL.revokeObjectURL(url);
      this.refRegistry.delete(url);
      if (width && height) {
        this.memoryUsage -= width * height * 4;
      }
      if (__DEV__) console.log(`[SpriteManager] Revoked: ${url}`);
    } else {
      this.refRegistry.set(url, count - 1);
    }
    this.logMemory();
  }

  logMemory() {
    const mb = (this.memoryUsage / (1024 * 1024)).toFixed(2);
    if (__DEV__) {
      console.log(`[SpriteManager] Active Blobs: ${this.refRegistry.size} | Est. VRAM: ${mb}MB`);
    }
  }

  clear() {
    for (const url of this.refRegistry.keys()) {
      URL.revokeObjectURL(url);
    }
    this.refRegistry.clear();
    this.memoryUsage = 0;
  }
}

const spriteManager = new SpriteManager();

/** Built-in HUD layout. Saved projects override these key by key. */
const DEFAULT_HUD_CONFIG = {
  showLives: true,
  livesSprite: 'hud_player_beige',
  initialLives: 3,
  showHearts: true,
  maxHearts: 3,
  healthHudStyle: 'kenney-platformer-1.1',
  coinHudStyle: 'kenney-platformer-1.1',
  showCoins: true,
  showKeys: true,
  showGems: true,
  showLevelNumber: false,
  trackTime: false,
  showPowerup: false,
  hudStyle: 'top-left-column',
  hudLayoutPositions: {
    health: { x: 0.13, y: 0.07 },
    lives: { x: 0.13, y: 0.16 },
    coins: { x: 0.13, y: 0.25 },
    gems: { x: 0.13, y: 0.35 },
    keys: { x: 0.86, y: 0.08 },
    levelNumber: { x: 0.5, y: 0.06 },
    levelTime: { x: 0.5, y: 0.15 },
    powerup: { x: 0.5, y: 0.9 }
  },
  gemEmptySprite: 'Stomper_Object_gems_gem-empty',
  gemTakenSprite: 'Stomper_Object_gems_gem-taken'
};

function hudConfigDefaults() {
  return cloneValue(DEFAULT_HUD_CONFIG);
}

/**
 * Saved values win over defaults; missing layout positions fall back per key.
 * @param {any} saved
 */
function mergeHudConfig(saved) {
  const base = hudConfigDefaults();
  const source = saved || {};
  return {
    ...base,
    ...source,
    hudLayoutPositions: { ...base.hudLayoutPositions, ...(source.hudLayoutPositions || {}) }
  };
}

/**
 * Project document shape. Declared fields are typed; extra keys (uiAssets, soundNames,
 * interactionRules, startScreenConfig, ...) come in from saved projects and are untyped.
 * @typedef {{ [key: string]: any, name: string, levels: any[], activeLevelId: any, recordings: any[], exportZoom: number, rescaleMode: string, hudConfig: any, bobCollectibles: boolean }} ProjectState
 */

/**
 * R70: Global application state.
 * @readonly Properties marked with [readonly] should not be mutated outside commit().
 * In development mode, direct mutations will log warnings.
 */
export const state = {
  project: /** @type {ProjectState} */ ({
    name: 'New Project',
    levels: /** @type {any[]} */ ([]), // array of map objects
    activeLevelId: null,
    recordings: /** @type {any[]} */ ([]),
    exportZoom: 1,
    // Asset/entity resampling used by the editor and generated game preview.
    // "nearest" preserves hard pixel edges; "bicubic" opts into the browser's
    // highest-quality filtered canvas sampling.
    rescaleMode: 'nearest',
    hudConfig: hudConfigDefaults(),
    bobCollectibles: true,
  }),
  // N19/N21: Optional overworld progression map.
  overworld: {
    id: null,
    kind: 'overworld',
    name: 'Overworld',
    enabled: false,
    width: 30,
    height: 20,
    tileSize: 64,
    bgColor: '#008EFD',
    layers: /** @type {any[]} */ ([]),
    entities: /** @type {any[]} */ ([]),
    nodes: /** @type {any[]} */ ([]),
    connections: /** @type {any[]} */ ([]),
    prefabs: /** @type {any[]} */ ([]),
    variables: /** @type {Record<string, any>} */ ({}),
    selection: null,
    editor: { activeLayerId: null, zoom: 1, panX: 0, panY: 0 },
    tileset: 'assets/tiles/spritesheet_mapPack.png',
    playerNodeId: null
  },
  // Current active map reference
  map: {
    id: null,
    name: 'Untitled',
    width: 40,
    height: 15,
    tileSize: 32,
    bgColor: '#008EFD',
    layers: /** @type {any[]} */ ([]),
    entities: /** @type {any[]} */ ([]),
    narrativeNodes: /** @type {any[]} */ ([]),
    variables: /** @type {Record<string, any>} */ ({}), // R22.2: Global level variables for logic/math
    levelMusicId: null,
  },
  // Active layer index
  activeLayerIndex: 0,
  // Selected tool
  tool: 'draw', // draw | erase | select | move | fill | entity | narrative
  // Selected tile from palette
  selectedTile: null, // { id, name, img }
  // Selected entity type to place
  selectedEntityDef: null,
  // Selected object on canvas (entity/narrative node)
  selectedObject: null,
  // Palette sprites
  sprites: /** @type {any[]} */ ([]), // { id, name, category, img (HTMLImageElement), dataUrl, tileW, tileH, tiles:[{id,sx,sy,sw,sh}] }
  // Sounds
  sounds: /** @type {any[]} */ ([]), // { id, name, wave, freq, attack, decay, sustain, release, assignedTo }
  // Music library (MIDI plus imported Ogg/MP3 background tracks).
  // MIDI entries retain their parsed `midi` object; audio entries use
  // { type: 'audio', mimeType, data, loop, volume }.
  midiFiles: /** @type {any[]} */ ([]),
  activeMidiId: null,
  midiFile: null,
  midiTracks: /** @type {any[]} */ ([]),
  // Viewport
  zoom: 1,
  panX: 0,
  panY: 0,
  // Per-tile collision/property flags (TASK-033)
  tileFlags: /** @type {Record<string, any>} */ ({}), // tileId -> { solid, deadly, passThrough, climbable, liquid, goal, shape }
  // Tile animations (TASK-034)
  tileAnimations: /** @type {Record<string, any>} */ ({}), // tileId -> [tileId, tileId, ...] (animation frames)
  tileAnimSpeed: /** @type {Record<string, number>} */ ({}),  // tileId -> ms per frame (default 150)
  entityAnimations: /** @type {Record<string, any>} */ ({}), // prefix -> state -> [tileId, ...]
  fxAnimations: /** @type {Record<string, any>} */ ({}), // stable animation ID -> { frames, fps, loop, anchor/offset metadata }
  entityFxDefaults: mergeEntityFxDefaults(), // subtype/type -> event -> fx animation ID (null disables)
  characterConfigs: {}, // astronaut_type -> { walkSpeed, jumpForce, ... }
  enemyBehaviors: {},    // enemy_type -> { movement, speed, ... }
  terrainSets: /** @type {any[]} */ ([]),    // { id, name, tileMap: { mask: tileId } }
  // R30.2: Prefab Library
  prefabs: /** @type {any[]} */ ([]),       // { id, name, thumbnail, layers: [{data:[[tid,...]]}], entities: [{...}] }
  // Grid/UI
  showGrid: true,
  showContents: false,
  toolWheelConfig: ['draw', 'erase', 'fill', 'select', 'move', 'pan', 'eyedrop'], // R23.2: Customizable mobile wheel
  // R23.3: Theme Engine Config
  themeConfig: {
    accent: '#00aaff',
    surface: '#1a1a1a',
    bg: '#111111',
    text: '#e8e8e8',
    // Default editor background color — used for the canvas backdrop and
    // as the starting bgColor for newly created maps/levels.
    editorBg: '#008EFD'
  },
  clipboard: null,
  isDirty: false,
  // Bumped on every committed, undone, redone, or loaded change; derived caches key on it (PR29.2).
  revision: 0,
  isProcessingAssets: false, // Save-lock for autosave (Task R5)
  // R97: Track whether the user has made any manual changes yet
  hasUserChanges: false,
  isRestoringDocument: false,
  lastMutationOrigin: 'bootstrap',
  // R100/R102: Attract Mode & Start Screen
  attractModeData: null,
  startScreenConfig: {
    enabled: false,
    title: 'My Game',
    titleImageDataUrl: null,
    titleImageName: null,
    titleTileId: null,
    bgColor: '#111111',
    showPressStart: true,
    fontFamily: 'Press Start 2P',
    startLevelId: null,
    recordingId: null
  },
  // Internal counters
  _nextId: 1,
  // R79: Typed layer migration flag
  HAS_TYPED_LAYERS: false,
  // R85: Asset Utilization - tracks how many times each tile ID is placed
  tileUsageCount: /** @type {Record<string, number>} */ ({}), // tileId -> count
};

// PR33.3: document roots that the devcheck guard protects.
const DOCUMENT_ROOTS = ['project', 'map', 'overworld', 'sounds'];

/**
 * PR33.3: installs the devcheck write guard on the document roots. It is a no-op
 * unless the page was opened with ?devcheck, so production pays nothing. Safe to
 * call again: keys that are already guarded are skipped.
 */
export function applyDocumentGuards() {
  installDocumentGuard(state, DOCUMENT_ROOTS, { enabled: devcheckEnabled() });
  // PR32.6: devcheck-only read handle so browser checks can count cells and layers.
  if (devcheckEnabled()) exposeDevHook('state', state);
}

// F27.6: each tab gets a random token (kept in sessionStorage, so reloads keep it but a
// new tab gets its own). Two tabs can read the same shared counter at the same moment, but
// their IDs still differ because the token differs. No cross-tab lock is needed.
/** @type {string | null} */
let fallbackTabToken = null;
function getFallbackTabToken() {
  if (fallbackTabToken) return fallbackTabToken;
  let token = null;
  try { token = sessionStorage.getItem('ps_tab'); } catch {}
  if (!token) {
    token = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    try { sessionStorage.setItem('ps_tab', token); } catch {}
  }
  fallbackTabToken = token;
  return token;
}

export function nextId() {
  // Use crypto.randomUUID if available to avoid cross-session ID collisions (TASK-008)
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    const namespace = getProjectNamespace();
    return `${namespace}_${crypto.randomUUID()}`;
  }
  // F27.6: fallback counter is shared across tabs on this origin. Re-read the stored
  // high-water mark before each increment so two tabs never issue the same sequence.
  let stored = 0;
  stored = Number(readText('ps_nextId')) || 0;
  state._nextId = Math.max(state._nextId, stored) + 1;
  const now = Date.now();
  const id = `${getProjectNamespace()}_id_${getFallbackTabToken()}_${state._nextId}_${now}`;
  writeText('ps_nextId', state._nextId);
  return id;
}

/** @type {string | null} */
let _projectNamespace = null;
function getProjectNamespace() {
  if (_projectNamespace) return _projectNamespace;
  try {
    _projectNamespace = readText('ps_project_namespace');
    if (!_projectNamespace) {
      _projectNamespace = `ps_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      writeText('ps_project_namespace', _projectNamespace);
    }
  } catch {
    _projectNamespace = `ps_${Date.now().toString(36)}`;
  }
  return _projectNamespace;
}

// The Map Zoom slider also sets the exported/previewed magnification, so it must
// survive a refresh. It is saved only from user zoom actions (slider, wheel,
// pinch, Fit): the generic zoom-changed event also fires at startup with the
// default value, which would overwrite the stored zoom before it is read.
const mapZoomKey = () => 'ps_map_zoom:' + getProjectNamespace();
(function restoreStoredMapZoom() {
  const stored = Number(readText(mapZoomKey()));
  if (Number.isFinite(stored) && stored > 0) state.zoom = Math.min(8, Math.max(0.125, stored));
})();
/** @type {any} */
let mapZoomTimer = null;
export function persistMapZoom() {
  clearTimeout(mapZoomTimer);
  mapZoomTimer = setTimeout(() => { writeText(mapZoomKey(), state.zoom); }, 150);
  /** @type {any} */ (mapZoomTimer)?.unref?.();
}

export function addLayer(name = 'Layer', type = 'tile', solid = true) {
  commit('LAYER_ADD', { name, type, solid });
}

export function getActiveLayer() {
  return state.map.layers[state.activeLayerIndex] || null;
}

// Copy a tile or entity grid into a newW x newH grid without modifying the source.
function copyLayerGrid(/** @type {any} */ layer, /** @type {any} */ width, /** @type {any} */ height, /** @type {any} */ newW, /** @type {any} */ newH) {
  const data = layer.data;
  if (data instanceof Int32Array) {
    const out = new Int32Array(newW * newH);
    for (let r = 0; r < Math.min(newH, height); r++) {
      for (let c = 0; c < Math.min(newW, width); c++) out[r * newW + c] = data[r * width + c];
    }
    return out;
  }
  if (Array.isArray(data)) {
    return Array.from({ length: newH }, (_, r) => Array.from({ length: newW }, (_, c) => {
      const row = r < height && Array.isArray(data[r]) ? data[r] : [];
      return (c < width ? row[c] : undefined) ?? null;
    }));
  }
  return data;
}

// PR34.1: map resize is a MAP_RESIZE command, so undo/redo and the dirty flag see it.
// Returns false, and changes nothing, for a size outside the document limits.
function resizeMapUnchecked(/** @type {any} */ newW, /** @type {any} */ newH) {
  const width = Number.parseInt(newW, 10);
  const height = Number.parseInt(newH, 10);
  if (!isWithinDocumentBudget(width, height, state.map.layers.length)) return false;
  if (!isWithinProjectBudget(projectBudgetDocuments('MAP_RESIZE', { width, height }))) return false;
  if (width === state.map.width && height === state.map.height) return true;
  commitUnchecked('MAP_RESIZE', { width, height });
  return true;
}

function resizeOverworldUnchecked(/** @type {any} */ newW, /** @type {any} */ newH) {
  const width = Number.parseInt(newW, 10);
  const height = Number.parseInt(newH, 10);
  if (!isWithinDocumentBudget(width, height, state.overworld.layers.length)) return false;
  if (!isWithinProjectBudget(projectBudgetDocuments('OVERWORLD_UPDATE', { width, height }))) return false;
  const next = normalizeDocument({
    ...state.overworld,
    width,
    height,
    layers: state.overworld.layers.map(layer => ({
      ...layer,
      data: copyLayerGrid(layer, state.overworld.width, state.overworld.height, width, height)
    }))
  }, 'overworld');
  commit('OVERWORLD_SET', next);
  return true;
}

/**
 * Helper to convert a Blob/File to a Base64 data: URI.
 */
export function blobToDataUrl(/** @type {any} */ blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function cloneDocumentForSerialization(/** @type {any} */ document) {
  if (!document) return document;
  const clone = cloneValue(document);
  for (const layer of clone.layers || []) {
    if (layer.type === 'tile' && layer.data instanceof Int32Array) {
      layer.data = typedToLayerData(layer.data, clone.width, clone.height);
    }
  }
  return clone;
}

function cloneProjectForSerialization(/** @type {any} */ project) {
  const clone = cloneValue(project || {});
  clone.levels = (project?.levels || []).map((/** @type {any} */ level) => cloneDocumentForSerialization(level));
  const activeIndex = clone.levels.findIndex((/** @type {any} */ level) => level.id === state.map.id);
  if (activeIndex !== -1) clone.levels[activeIndex] = cloneDocumentForSerialization(state.map);
  return clone;
}

/**
 * Serializes the current project.
 * @param {boolean} binary - If true, keeps binary data as Blobs (best for IndexedDB). 
 *                           If false, converts to Base64/Arrays (best for JSON export).
 */
export async function serializeMap(binary = false) {
  return measureAsync('serialize-map', () => serializeMapData(binary));
}

async function serializeMapData(binary = false) {
  // F27.8: clone typed layers instead of temporarily mutating live project
  // data while awaiting binary conversion.
  const projectClone = cloneProjectForSerialization(state.project);
  // Older projects do not have this setting yet. Persist a canonical value so
  // generated previews and re-imports behave deterministically.
  projectClone.rescaleMode = projectClone.rescaleMode === 'bicubic' ? 'bicubic' : 'nearest';
  projectClone.exportZoom = normalizeExportZoom(projectClone.exportZoom);
  
  // R71.3: Ensure binary assets are converted to strings for file exports
  const serializedSprites = await Promise.all(state.sprites.map(async s => {
    // Palette filters bake a replacement PNG into _paletteApplied. Prefer it
    // during serialization so saved projects and exports never fall back to
    // an original Blob/file URL.
    let dataUrl = s._paletteApplied || s.dataUrl;
    // Persist raw user assets as binary for IndexedDB and as Base64 for file
    // exports. Blob URLs are session-scoped and cannot restore a custom
    // Overworld sheet after a reload.
    if (!s._paletteApplied && s.blob instanceof Blob) {
      if (binary) {
        dataUrl = s.blob;
      } else {
        try {
          dataUrl = await blobToDataUrl(s.blob);
        } catch (e) {
          console.warn(`[serializeMap] Failed to Base64 encode sprite: ${s.name}`);
        }
      }
    }
    return {
      id: s.id, 
      name: s.name, 
      category: s.category || null,
      isCustom: !!s.isCustom,
      dataUrl: dataUrl,
      tileW: s.tileW, 
      tileH: s.tileH, 
      tiles: s.tiles
    };
  }));

  const serializedMidi = await Promise.all(state.midiFiles.map(async m => {
    const isAudio = m?.type === 'audio' || m?.kind === 'audio' || !!m?.mimeType;
    let data = null;
    if (isAudio) {
      if (m.data instanceof Blob) {
        data = binary ? m.data : await blobToDataUrl(m.data);
      } else if (typeof m.data === 'string') {
        // Keep data URLs intact for imported projects that already use them.
        data = m.data;
      } else if (m.data != null) {
        const bytes = m.data instanceof ArrayBuffer ? new Uint8Array(m.data) : new Uint8Array(m.data);
        const audioBlob = new Blob([bytes], { type: m.mimeType || 'audio/mpeg' });
        data = binary ? audioBlob : await blobToDataUrl(audioBlob);
      }
    // PI-017: Fallback to existing m.data array if m.midi is null (re-import case)
    } else if (m.midi) {
      try {
        const bytes = m.midi.toArray();
        data = binary ? new Blob([bytes]) : Array.from(bytes);
      } catch(e) {
        console.warn('[serializeMap] Failed to serialize MIDI file:', m.name, e);
      }
    } else if (m.data) {
      data = binary ? (m.data instanceof Blob ? m.data : new Blob([new Uint8Array(m.data)])) : Array.from(m.data);
    }
    return {
      id: m.id,
      name: m.name,
      type: isAudio ? 'audio' : 'midi',
      mimeType: isAudio ? (m.mimeType || 'audio/mpeg') : undefined,
      prepackaged: isAudio ? !!m.prepackaged : undefined,
      assetPath: isAudio ? (m.assetPath || undefined) : undefined,
      pack: isAudio ? (m.pack || undefined) : undefined,
      license: isAudio ? (m.license || undefined) : undefined,
      loop: isAudio ? m.loop !== false : undefined,
      volume: isAudio ? Math.max(0, Math.min(1, Number(m.volume ?? 1))) : undefined,
      data,
      tracks: m.tracks || []
    };
  }));

  return {
    version: 3,
    project: projectClone,
    tileSize: state.map.tileSize || 32,
    sprites: serializedSprites,
    sounds: unguard(state.sounds),
    midiFiles: serializedMidi,
    tileFlags: state.tileFlags,
    tileAnimations: state.tileAnimations,
    tileAnimSpeed: state.tileAnimSpeed,
    entityAnimations: state.entityAnimations,
    fxAnimations: state.fxAnimations,
    entityFxDefaults: state.entityFxDefaults,
    terrainSets: state.terrainSets,
    themeConfig: state.themeConfig,
    prefabs: state.prefabs,
    characterConfigs: state.characterConfigs,
    enemyBehaviors: state.enemyBehaviors,
    startScreenConfig: state.startScreenConfig,
    attractModeData: state.attractModeData,
    overworld: cloneDocumentForSerialization(state.overworld),
    // Ensure top-level copies for engine compatibility
    variables: state.map.variables || {},
    narrativeNodes: state.map.narrativeNodes || []
  };
}

/**
 * R16.3: SpriteManager - Revokes Blob URLs to prevent memory leaks.
 */
function cleanupSpritesUnchecked() {
  spriteManager.clear();
}

// PR35.4: the live fields a project import replaces.
const IMPORT_STATE_KEYS = [
  'sprites', 'sounds', 'tileFlags', 'tileAnimations', 'tileAnimSpeed', 'entityAnimations',
  'fxAnimations', 'entityFxDefaults', 'terrainSets', 'prefabs', 'characterConfigs',
  'enemyBehaviors', 'overworld', 'midiFiles', 'project', 'startScreenConfig',
  'attractModeData', 'map', 'activeLayerIndex', 'selectedObject', 'isDirty',
  'hasUserChanges', 'revision', 'tileUsageCount'
];

function captureImportState() {
  return Object.fromEntries(IMPORT_STATE_KEYS.map(key => [key, /** @type {Record<string, any>} */ (state)[key]]));
}

/**
 * PR35.4: undo a failed import. Restores the captured live fields, releases the
 * sprite references this import acquired and revokes blob URLs it created that no
 * sprite holds. The previous sprites keep their references.
 */
function rollbackFailedImport(/** @type {any} */ snapshot, /** @type {any} */ createdUrls, /** @type {any} */ acquiredSprites) {
  for (const sprite of acquiredSprites) {
    spriteManager.release(sprite.dataUrl, sprite.img?.width, sprite.img?.height);
  }
  for (const url of createdUrls) {
    if (!spriteManager.refRegistry.has(url)) URL.revokeObjectURL(url);
  }
  Object.assign(state, snapshot);
  buildTileIdIndex();
}

async function deserializeMapUnchecked(/** @type {any} */ data, { origin = 'restore' } = {}) {
  if (!data) return;
  // Inspect every incoming document before replacing sprites, state, or history.
  // Account for the entity layer the importer adds to the active regular level.
  const incomingLevels = data.project?.levels || (data.layers ? [data] : []);
  const incomingDocs = [];
  for (const level of incomingLevels) {
    const { width, height } = documentDimensions(level);
    const layers = Array.isArray(level?.layers) ? level.layers : [];
    const needsEntityLayer = !layers.some((/** @type {any} */ layer) => ['entity', 'entities'].includes(layer?.type));
    const layerCount = Math.max(1, layers.length) + Number(needsEntityLayer);
    assertDocumentBudget(width, height, layerCount);
    assertTileSizeBudget(Number.parseInt(level?.tileSize, 10));
    incomingDocs.push({ width, height, layerCount });
  }
  const incomingOverworld = data.overworld || data.project?.overworld;
  if (incomingOverworld) {
    const { width, height } = documentDimensions(incomingOverworld, 'overworld');
    const layerCount = Array.isArray(incomingOverworld.layers) ? incomingOverworld.layers.length : 0;
    assertDocumentBudget(width, height, layerCount);
    assertTileSizeBudget(Number.parseInt(incomingOverworld.tileSize, 10));
    incomingDocs.push({ width, height, layerCount });
  }
  if (data.project?.uiAssets) validateSceneAssets(data.project.uiAssets);
  for (const level of incomingLevels) if (level?.director) validateDirector(level.director);
  // Refuse the whole import when the combined project is too large; nothing is replaced yet.
  assertProjectBudget(incomingDocs);
  state.isProcessingAssets = true;
  state.lastMutationOrigin = origin;
  let legacyStringLayerCount = 0;
  // PR35.4: the storage version this import overwrites, restored if the import rolls back.
  let storageVersionBefore = null;
  const countCustomScripts = (/** @type {any} */ project) => {
    let count = 0;
    for (const level of project?.levels || []) {
      count += (level.entities || []).filter((/** @type {any} */ entity) => entity?.script).length;
      count += (level.narrativeNodes || []).filter((/** @type {any} */ node) => node?.script).length;
    }
    const overworld = project?.overworld;
    count += (overworld?.nodes || []).filter((/** @type {any} */ node) => node?.script).length;
    return count;
  };

  // R142: Robust support for legacy psproj formats where root might be the level object
  if (data.layers && !data.project) {
    data = {
      version: data.version || 1,
      project: {
        name: data.name || 'Legacy Project',
        levels: [data],
        activeLevelId: data.id || 'level-1'
      },
      tileSize: data.tileSize || 32,
      sprites: data.sprites || [],
      sounds: data.sounds || [],
      tileFlags: data.tileFlags || {},
      tileAnimations: data.tileAnimations || {},
      entityAnimations: data.entityAnimations || {},
      fxAnimations: data.fxAnimations || {},
      entityFxDefaults: data.entityFxDefaults || {}
    };
  }

  // PR35.4: every live field the import replaces is captured first, so a failure at any
  // stage can restore the previous map, registry, assets and flags (see rollbackFailedImport).
  const liveBefore = captureImportState();
  /** @type {any[]} */
const createdUrls = [];
  const acquiredSprites = [];
  const previousSprites = state.sprites || [];
  try {
    const importedScriptCount = countCustomScripts({
      ...(data.project || data),
      overworld: data.overworld || data.project?.overworld
    });
    if (importedScriptCount > 0) {
      events.emit('import-warning', {
        count: importedScriptCount,
        message: `Imported project contains ${importedScriptCount} custom script${importedScriptCount === 1 ? '' : 's'}. Review third-party scripts before exporting; user-authored scripts can be trusted.`
      });
    }
    // Stage assets first. Live sprites and their blob URLs stay valid until the import succeeds.
    const restoredSprites = data.sprites || [];
    // PR35.4: a sound list that is not a list is refused before any live state changes.
    if (data.sounds != null && !Array.isArray(data.sounds)) throw new TypeError('Project sounds must be a list.');
    // PR35.2: read each sheet's size from its header and refuse over-budget sheets before any decode.
    // Sheets whose header cannot be read still decode, and the post-decode check below covers them.
    const headerSizes = await Promise.all(restoredSprites.map(async (/** @type {any} */ sd) => {
      const img = await readImageDimensions(spriteSourceFor(sd));
      return img && { name: sd.name, img };
    }));
    assertSpriteBudget(headerSizes.filter(Boolean));
    const loadedSprites = await Promise.all(restoredSprites.map(async (/** @type {any} */ sd) => {
      const source = spriteSourceFor(sd);
      let url = source;
      let blob = sd.blob || null;
      try {
        if (source instanceof Blob) {
          blob = source;
          url = URL.createObjectURL(blob);
          createdUrls.push(url);
        }
        const img = await loadImage(url);
        return { ...sd, img, dataUrl: url, blob };
      } catch (e) {
        if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url);
        console.error('Failed to load sprite:', sd.name, e);
        return null;
      }
    }));
    // Refuse over-budget sprite sheets before any live state changes (rolls back via the catch below).
    assertSpriteBudget(loadedSprites.filter(Boolean));
    // PR35.4: decode MIDI into a local list first; live state is replaced only after every decode succeeds.
    const stagedMidi = [];
    if (data.midiFiles && data.midiFiles.length > 0) {
      const { Midi } = await importWithRetry('@tonejs/midi', { label: 'MIDI parser' });
      for (const md of data.midiFiles) {
        try {
          const isAudio = md?.type === 'audio' || md?.kind === 'audio' || !!md?.mimeType;
          if (isAudio) {
            let audioData = md.data ?? md.bytes ?? [];
            if (audioData instanceof Blob) {
              audioData = Array.from(new Uint8Array(await audioData.arrayBuffer()));
            } else if (audioData instanceof ArrayBuffer) {
              audioData = Array.from(new Uint8Array(audioData));
            }
            stagedMidi.push({
              id: md.id,
              name: md.name,
              type: 'audio',
              mimeType: md.mimeType || 'audio/mpeg',
              prepackaged: !!md.prepackaged,
              assetPath: md.assetPath || undefined,
              pack: md.pack || undefined,
              license: md.license || undefined,
              loop: md.loop !== false,
              volume: Number(md.volume ?? 1),
              data: audioData,
              tracks: []
            });
            continue;
          }
          let buf;
          if (md.data instanceof Blob) {
            buf = await md.data.arrayBuffer();
          } else if (md.bytes) {
            buf = new Uint8Array(md.bytes).buffer;
          } else if (md.data) {
            buf = new Uint8Array(md.data).buffer;
          }
          if (buf) {
            stagedMidi.push({ id: md.id, name: md.name, type: 'midi', midi: new Midi(buf), data: md.data, tracks: md.tracks || [] });
          }
        } catch(e) {
          console.error("Failed to load MIDI:", md.name, e);
        }
      }
    }

    state.sprites = loadedSprites.filter(Boolean);
    for (const sprite of state.sprites) {
      spriteManager.acquire(sprite.dataUrl, sprite.img.width, sprite.img.height);
      acquiredSprites.push(sprite);
    }
    state.midiFiles = stagedMidi;
    
    state.sounds = data.sounds || [];
    state.tileFlags = data.tileFlags || {};
    state.tileAnimations = data.tileAnimations || {};
    state.tileAnimSpeed = data.tileAnimSpeed || {};
    state.entityAnimations = data.entityAnimations || {};
    state.fxAnimations = data.fxAnimations || state.fxAnimations || {};
    state.entityFxDefaults = mergeEntityFxDefaults(data.entityFxDefaults);
    state.terrainSets = data.terrainSets || [];
    state.prefabs = data.prefabs || []; 
    state.characterConfigs = data.characterConfigs || {};
    state.enemyBehaviors = data.enemyBehaviors || {};
    state.overworld = data.overworld || state.overworld;

    // Build the tile registry before normalizing typed layers so string IDs
    // from legacy files are converted to real indices rather than zeros.
    buildTileIdIndex();
    state.project = data.project || state.project;
    state.project.soundNames = mergeSoundNames(state.project.soundNames, state.sounds);
    state.project.recordings ||= [];
    state.project.hudConfig = mergeHudConfig(state.project.hudConfig);
    state.project.rescaleMode = state.project.rescaleMode === 'bicubic' ? 'bicubic' : 'nearest';
    state.project.exportZoom = normalizeExportZoom(state.project.exportZoom);
    state.overworld = normalizeDocument(data.overworld || state.overworld, 'overworld');
    // PR35.4: a null, missing or empty level list is repaired to one blank level, so the
    // map editor shows that level instead of keeping the previous project's map.
    if (!Array.isArray(state.project.levels) || state.project.levels.length === 0) {
      state.project.levels = [createBlankLevel()];
    }
    state.project.levels = (state.project.levels || []).map(level => normalizeDocument(level, 'level'));
    // PR35.4: count legacy array layers before ensureTypedLayer converts them, or the migration marker never fires.
    for (const level of state.project.levels) for (const layer of (level.layers || [])) if (layer.type === 'tile' && Array.isArray(layer.data)) legacyStringLayerCount++;
    state.project.levels.forEach(level => (level.layers || []).forEach(ensureTypedLayer));
    state.project.activeLevelId ||= state.project.levels[0]?.id || null;
    if (!state.project.recordings.length) {
      const legacyRecording = data.attractModeData || data.project?.attractModeData;
      if (Array.isArray(legacyRecording) && legacyRecording.length) {
        state.project.recordings.push({
          id: nextId(),
          name: 'Legacy Recording',
          levelId: state.project.activeLevelId,
          events: cloneValue(legacyRecording),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }
    }
    state.startScreenConfig = {
      enabled: false,
      title: 'My Game',
      titleImageDataUrl: null,
      titleImageName: null,
      titleTileId: null,
      bgColor: '#111111',
      showPressStart: true,
      fontFamily: 'Press Start 2P',
      startLevelId: state.project.activeLevelId,
      recordingId: null,
      ...(data.startScreenConfig || state.project.startScreenConfig || {})
    };
    state.attractModeData = data.attractModeData || state.project.attractModeData || null;

    // R79: migrate all regular level layers to Int32Array
    if (state.project.levels) {
      for (const lvl of state.project.levels) {
        if (!lvl.entities) lvl.entities = [];
        for (const layer of (lvl.layers || [])) {
          if (layer.type === 'tile') {
            ensureTypedLayer(layer);
          }
        }
      }
    }
    // F27.4 / OW27.3: keep the overworld on the same rectangular typed grid
    // invariant as regular tile layers.
    state.overworld = normalizeDocument(state.overworld, 'overworld');
    repairProjectReferences();
    state.HAS_TYPED_LAYERS = true;
    
    if (state.project.levels && state.project.levels.length > 0) {
      const activeId = state.project.activeLevelId || state.project.levels[0].id;
      const targetLevel = state.project.levels.find(l => l.id === activeId) || state.project.levels[0];
      
      if (!targetLevel.layers) targetLevel.layers = [];
      if (!targetLevel.narrativeNodes) targetLevel.narrativeNodes = [];
      if (!targetLevel.variables) targetLevel.variables = {};

      state.map = targetLevel;
      state.project.activeLevelId = targetLevel.id;
      
      if (!state.map.layers.some(l => l.type === 'entity' || l.type === 'entities')) {
        const data = Array.from({ length: state.map.height }, () => new Array(state.map.width).fill(null));
        state.map.layers.push({ id: nextId(), name: 'Entities', visible: true, type: 'entity', solid: false, data, scrollSpeedX: 1, scrollSpeedY: 1, placementMode: 'grid' });
      }

      state.activeLayerIndex = Math.max(0, state.map.layers.findIndex(l => l.type === 'entity' || l.type === 'entities'));
      state.selectedObject = null;
    }

    state.isDirty = false;
    state.hasUserChanges = false;
    state.revision++;
    state.isRestoringDocument = origin !== 'user';
    events.emit('sprites-changed');
    events.emit('map-changed');
    events.emit('zoom-changed');
    if (legacyStringLayerCount > 0) {
      const STORAGE_VERSION = '4';
      let priorVersion = 0;
      try {
        storageVersionBefore = readText('ps_storage_version', '0');
        priorVersion = Number(storageVersionBefore);
        writeText('ps_storage_version', STORAGE_VERSION);
      } catch (e) {
        // Storage may be unavailable in private browsing or test runners.
      }
      if (priorVersion < Number(STORAGE_VERSION)) {
        events.emit('legacy-layer-migrated', { count: legacyStringLayerCount });
      }
    }
    // The new assets are live: release the previous sprites' references now.
    // Their blob URLs are revoked only when nothing else holds them.
    for (const old of previousSprites) {
      spriteManager.release(old.dataUrl, old.img?.width, old.img?.height);
    }
    // RE-02 / KI-018: Signal worker to fully resync after project import
    events.emit('force-full-resync');
    state.isRestoringDocument = false;
    events.emit('project-loaded');
  } catch(err) {
    console.error("Critical error in deserializeMap:", err);
    if (storageVersionBefore !== null) {
      try { writeText('ps_storage_version', storageVersionBefore); } catch (e) { /* storage unavailable */ }
    }
    rollbackFailedImport(liveBefore, createdUrls, acquiredSprites);
    throw err;
  } finally {
    state.isRestoringDocument = false;
    state.isProcessingAssets = false;
  }
}

function switchLevelUnchecked(/** @type {any} */ id) {
  const level = state.project.levels.find(l => l.id === id);
  if (!level) return;
  // Keep the same kind of layer selected on the new level (Entities stays Entities,
  // Foreground stays Foreground), so the active tool still has a layer to work on.
  const kindOf = (/** @type {any} */ type) => (type === 'entities' ? 'entity' : type);
  const previous = getActiveLayer();
  const layers = level.layers || [];
  let nextIndex = 0;
  if (previous) {
    const sameName = layers.findIndex((/** @type {any} */ l) => kindOf(l.type) === kindOf(previous.type) && l.name === previous.name);
    const sameKind = layers.findIndex((/** @type {any} */ l) => kindOf(l.type) === kindOf(previous.type));
    nextIndex = sameName >= 0 ? sameName : Math.max(0, sameKind);
  }
  state.project.activeLevelId = id;
  state.map = level;
  state.activeLayerIndex = nextIndex;
  state.selectedObject = null;
  recomputeTileUsage();
  events.emit('level-switched');
}

// Bundled sheets were moved out of the root and uploads directory.
// Resolve saved paths before requesting them instead of waiting for a 404.
function resolveBundledSpriteUrl(/** @type {any} */ sd) {
  const url = sd.dataUrl;
  if (!sd.isCustom && typeof url === 'string' &&
      /^(?:uploads\/)?(?:[Ss]pritesheet[-_]|Kenney_Pixel_Platformer_Blocks_Crop_spritesheet|kenney-16x16-addendum-1)[^/]*\.png$/.test(url)) {
    return `assets/tiles/${url.split('/').pop()}`;
  }
  return url;
}

// The bytes a sprite loads from: a Blob when one is stored, otherwise a URL or path.
function spriteSourceFor(/** @type {any} */ sd) {
  if (sd.dataUrl instanceof Blob) return sd.dataUrl;
  if (sd.blob instanceof Blob) return sd.blob;
  return resolveBundledSpriteUrl(sd);
}

export function loadImage(/** @type {any} */ url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image asset at: ${url}`));
    img.src = url;
  });
}

/**
 * R79: Get tile ID string from a layer at given coordinates, handling both
 * Int32Array and string[][] formats.
 */
export function getTileAt(/** @type {any} */ layer, /** @type {any} */ tx, /** @type {any} */ ty) {
  if (!layer) return null;
  const w = state.map.width;
  if (layer.data instanceof Int32Array) {
    const idx = ty * w + tx;
    if (idx < 0 || idx >= layer.data.length) return null;
    return getTileIdFromIndex(layer.data[idx]);
  }
  return layer.data[ty]?.[tx] || null;
}

function getDocumentTileAt(/** @type {any} */ document, /** @type {any} */ layer, /** @type {any} */ tx, /** @type {any} */ ty) {
  if (!document || !layer || tx < 0 || ty < 0 || tx >= document.width || ty >= document.height) return null;
  if (layer.data instanceof Int32Array) {
    return getTileIdFromIndex(layer.data[ty * document.width + tx]);
  }
  return layer.data?.[ty]?.[tx] || null;
}

function setDocumentTileAt(/** @type {any} */ document, /** @type {any} */ layer, /** @type {any} */ tx, /** @type {any} */ ty, /** @type {any} */ tileId) {
  if (!document || !layer || tx < 0 || ty < 0 || tx >= document.width || ty >= document.height) return;
  if (layer.data instanceof Int32Array) {
    layer.data[ty * document.width + tx] = tileId ? getTileIndex(tileId) : 0;
  } else if (layer.data?.[ty]) {
    layer.data[ty][tx] = tileId || null;
  }
}

/**
 * R79: Set tile ID on a layer at given coordinates, handling both
 * Int32Array and string[][] formats.
 */
export function setTileAt(/** @type {any} */ layer, /** @type {any} */ tx, /** @type {any} */ ty, /** @type {any} */ tileId) {
  if (!layer || layer.locked) return;
  const w = state.map.width;
  let changed = false;
  if (layer.data instanceof Int32Array) {
    const idx = ty * w + tx;
    if (idx >= 0 && idx < layer.data.length) {
      const nextIndex = tileId ? getTileIndex(tileId) : 0;
      changed = layer.data[idx] !== nextIndex;
      layer.data[idx] = nextIndex;
    }
  } else if (layer.data[ty]) {
    changed = layer.data[ty][tx] !== tileId;
    layer.data[ty][tx] = tileId;
  }
  if (changed) events.emit('tile-cell-changed', { layerId: layer.id, tx, ty, tileId: tileId || null });
}

// R70.3: Typed array infrastructure for gradual layer data migration.
// Provides integer-ID \u2194 string-ID mapping and conversion utilities.
// Layer data can be migrated to Int32Array incrementally per-layer.
/** @type {Record<string, number>} */
let _tileIdToIndex = {};
/** @type {Record<number, string>} */
let _indexToTileId = {};
let _nextTileIndex = 1; // 0 reserved for null/empty

/** Register a tile ID string and return its integer index. */
export function registerTileId(/** @type {any} */ tileId) {
  if (!tileId || _tileIdToIndex[tileId]) return _tileIdToIndex[tileId] || 0;
  _tileIdToIndex[tileId] = _nextTileIndex;
  _indexToTileId[_nextTileIndex] = tileId;
  _nextTileIndex++;
  return _tileIdToIndex[tileId];
}

/** Look up the string tile ID for a given integer index. */
export function getTileIdFromIndex(/** @type {any} */ index) {
  return _indexToTileId[index] || null;
}

/**
 * Look up the integer index for a given tile ID string. Returns 0 only for empty IDs.
 * KI-7: unknown IDs are registered on demand. Sheets that finish loading after the last
 * buildTileIdIndex() pass (default sheets load asynchronously) previously mapped to 0,
 * so their placed tiles were stored as empty and never drew.
 */
export function getTileIndex(/** @type {any} */ tileId) {
  if (!tileId) return 0;
  return registerTileId(tileId);
}

/** Return the full index-to-tileId map for worker communication. */
export function getIndexToTileIdMap() {
  return { ..._indexToTileId };
}

/** Build the tile ID index from all currently loaded sprites. */
export function buildTileIdIndex() {
  _tileIdToIndex = {};
  _indexToTileId = {};
  _nextTileIndex = 1;
  for (const sprite of state.sprites) {
    for (const tile of (sprite.tiles || [])) {
      registerTileId(tile.id);
    }
  }
  return { _tileIdToIndex, _indexToTileId, _nextTileIndex };
}

/**
 * R85: Recompute tile usage counts across all levels and tile layers.
 * Scans every layer in every level and counts how many times each tile ID appears.
 */
export function recomputeTileUsage() {
  state.tileUsageCount = {};
  if (!state.project || !state.project.levels) return;
  for (const level of state.project.levels) {
    for (const layer of (level.layers || [])) {
      if (layer.type !== 'tile') continue;
      const w = level.width || state.map.width;
      const h = level.height || state.map.height;
      if (layer.data instanceof Int32Array) {
        for (let i = 0; i < layer.data.length; i++) {
          const tid = getTileIdFromIndex(layer.data[i]);
          if (tid) {
            state.tileUsageCount[tid] = (state.tileUsageCount[tid] || 0) + 1;
          }
        }
      } else if (Array.isArray(layer.data)) {
        for (let r = 0; r < layer.data.length; r++) {
          const row = layer.data[r];
          if (!row) continue;
          for (let c = 0; c < row.length; c++) {
            const tid = row[c];
            if (tid) {
              state.tileUsageCount[tid] = (state.tileUsageCount[tid] || 0) + 1;
            }
          }
        }
      }
    }
  }
}

/** Convert a layer's string[][] data to a flat Int32Array. Returns { data, width, height }. */
export function layerDataToTyped(/** @type {any} */ layer) {
  const w = layer.data[0]?.length || 0;
  const h = layer.data.length;
  const arr = new Int32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      arr[y * w + x] = getTileIndex(layer.data[y]?.[x]);
    }
  }
  return { data: arr, width: w, height: h };
}

/** Convert a flat Int32Array back to string[][]. */
export function typedToLayerData(/** @type {any} */ arr, /** @type {any} */ w, /** @type {any} */ h) {
  const data = Array.from({ length: h }, () => new Array(w).fill(null));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = arr[y * w + x];
      if (idx) data[y][x] = getTileIdFromIndex(idx);
    }
  }
  return data;
}

/**
 * R79: Ensure a layer's data is Int32Array, converting string[][] if needed.
 * Returns the layer with converted data (mutates in place).
 */
export function ensureTypedLayer(/** @type {any} */ layer) {
  if (!layer || layer.data instanceof Int32Array) return layer;
  if (layer.type === 'tile' && Array.isArray(layer.data)) {
    const result = layerDataToTyped(layer);
    layer.data = result.data;
  }
  return layer;
}

// PR33.3: public write entry points. Each runs its *Unchecked body inside a trusted
// scope (utils/doc-guard.js), so under ?devcheck only writes made outside these
// paths are reported.
export function commit(/** @type {any} */ action, /** @type {any} */ payload, track = true) { return trusted(() => commitUnchecked(action, payload, track)); }

/**
 * F27.3: explicit dirty marker for user edits made through untracked commits
 * (for example prefab placement). System commits (asset loads, default layers,
 * sound library seeding) must not call this.
 */
export function markUserEdit() {
  state.hasUserChanges = true;
  state.isDirty = true;
  state.lastMutationOrigin = 'user';
}
export function undo() { return trustedAsync(() => undoUnchecked()); }
export function redo() { return trustedAsync(() => redoUnchecked()); }
export function normalizeProjectDocuments() { return trusted(() => normalizeProjectDocumentsUnchecked()); }
export function repairProjectReferences() { return trusted(() => repairProjectReferencesUnchecked()); }
export function resizeMap(/** @type {any} */ newW, /** @type {any} */ newH) { return trusted(() => resizeMapUnchecked(newW, newH)); }
export function resizeOverworld(/** @type {any} */ newW, /** @type {any} */ newH) { return trusted(() => resizeOverworldUnchecked(newW, newH)); }
export function cleanupSprites() { return trusted(() => cleanupSpritesUnchecked()); }
export function deserializeMap(/** @type {any} */ data, /** @type {any} */ options) { return trustedAsync(() => deserializeMapUnchecked(data, options)); }
export function switchLevel(/** @type {any} */ id) { return trusted(() => switchLevelUnchecked(id)); }

// Install the devcheck guard last, once every root and wrapper exists.
applyDocumentGuards();
