// PR58.6: command handlers, commit log and undo/redo history. Moved out of editor/state.js unchanged.
import { normalizeExportZoom } from '../export/export-resolution.js';
import { __DEV__ } from '../utils/dev-flags.js';
import { validateDirector } from '../utils/director.js';
import { assertDocumentBudget, assertProjectBudget, assertTileSizeBudget, documentDimensions } from '../utils/document-schema.js';
import { events } from '../utils/events.js';
import { validateLevelImportBatch } from '../utils/level-import.js';
import { mergeSoundNames } from '../utils/missing-audio.js';
import { validateSceneAssets } from '../utils/scene-assets.js';
import { cloneValue, normalizeDocument, normalizeLayer } from './state-normalize.js';
import { capturePartialSnapshot, captureSnapshot, pickMapSettings, restorePartialSnapshot } from './state-snapshot.js';
import { copyLayerGrid, getDocumentTileAt, getTileIdFromIndex, getTileIndex, nextId, registerTileId, repairProjectReferences, setDocumentTileAt, spriteManager, state, switchLevel } from './state.js';
import { compare } from 'fast-json-patch';

// Undo/Redo Stacks (Task R16.1: JSON Patch Deltas)
/** @type {any[]} */
const history = [];

/** @type {any[]} */
const redoStack = [];

const MAX_HISTORY = 50;

// PR35.2: undo and redo entries together may hold at most this many serialized characters.
// When the limit is exceeded the oldest entries are dropped; the newest edit always stays.
const MAX_HISTORY_CHARACTERS = 96 * 1024 * 1024;

const historyEntryCharacters = new WeakMap();

// Rapid edits to the same field (typing in a number box, dragging a slider)
// share one undo step: the first change keeps the pre-edit snapshot and later
// changes inside the window add no entry.
const COALESCE_ACTIONS = new Set(['ENTITY_UPDATE', 'NARRATIVE_UPDATE', 'LAYER_UPDATE', 'MAP_SETTINGS_UPDATE']);

// PR35.2: actions that can grow the total allocation of the project.
const PROJECT_BUDGET_ACTIONS = new Set(['MAP_RESIZE', 'LAYER_ADD', 'LEVEL_ADD', 'OVERWORLD_SET', 'OVERWORLD_UPDATE', 'OVERWORLD_LAYER_ADD']);

// PR35.2: the documents the project would hold after `action`, as
// { width, height, layerCount }. The live map and overworld are read from state;
// the pending change is applied to them without touching state.
function projectBudgetDocuments(/** @type {any} */ action, /** @type {any} */ payload) {
  const map = /** @type {any} */ (state.map || {});
  const mapDoc = { width: map.width, height: map.height, layerCount: map.layers?.length ?? 0 };
  const overworld = state.overworld;
  const overworldDoc = overworld
    ? { width: overworld.width, height: overworld.height, layerCount: overworld.layers?.length ?? 0 } : null;
  if (action === 'MAP_RESIZE') Object.assign(mapDoc, { width: payload?.width, height: payload?.height });
  if (action === 'LAYER_ADD') mapDoc.layerCount += 1;
  if (action === 'OVERWORLD_LAYER_ADD' && overworldDoc) overworldDoc.layerCount += 1;
  if ((action === 'OVERWORLD_SET' || action === 'OVERWORLD_UPDATE') && overworldDoc) {
    const next = action === 'OVERWORLD_SET' ? payload : { ...overworld, ...payload };
    const { width, height } = documentDimensions(next, 'overworld');
    Object.assign(overworldDoc, { width, height, layerCount: Array.isArray(next?.layers) ? next.layers.length : 0 });
  }
  /** @type {any[]} */
  const docs = [];
  const levels = /** @type {any[]} */ (state.project?.levels || []);
  let mapSeen = false;
  for (const level of levels) {
    if (level.id === map.id) { docs.push(mapDoc); mapSeen = true; }
    else docs.push({ width: level.width, height: level.height, layerCount: level.layers?.length ?? 0 });
  }
  if (!mapSeen) docs.push(mapDoc);
  if (action === 'LEVEL_ADD') {
    docs.push({ width: payload?.width, height: payload?.height, layerCount: Array.isArray(payload?.layers) ? payload.layers.length : 0 });
  }
  if (overworldDoc) docs.push(overworldDoc);
  return docs;
}

const COALESCE_WINDOW_MS = 1000;

/** @type {any} */
let historyCoalesceKey = null;

let historyCoalesceAt = 0;

/**
 * Centralized mutation system (Task R3 & R9)
 * Uses granular snapshots for frequently modified state to minimize memory footprint.
 */
// R28.3: Track commit count for periodic GC
let _commitCount = 0;

/**
 * R28.3: Undo Stack Blob URL Reference Cleaner (R69.1-R69.2)
 * Scans undo history for sprite Blob URLs no longer in state.sprites and revokes them.
 */
function cleanOldHistory() {
  const activeBlobUrls = new Set(state.sprites.map(s => s.dataUrl).filter(u => u && u.startsWith('blob:')));
  const revokedUrls = new WeakSet(); // R69.2: Avoid double-revocation

  for (const snap of [...history, ...redoStack]) {
    if (snap.type === 'sprites' && Array.isArray(snap.data)) {
      for (const spriteSnap of snap.data) {
        const url = spriteSnap?.dataUrl;
        if (url && url.startsWith('blob:') && !activeBlobUrls.has(url)) {
          if (!revokedUrls.has(spriteSnap)) {
            try {
              URL.revokeObjectURL(url);
              revokedUrls.add(spriteSnap);
              if (__DEV__) console.log(`[HistoryGC] Revoked orphaned Blob: ${url.slice(0, 40)}...`);
            } catch (e) {
              // already revoked, ignore
            }
          }
        }
      }
    }
  }
}

// commit() is the single write path for document state. Every user edit, system
// update and undo/redo step goes through it, in this order:
//   1. Guard: block non-asset commits while assets are processing (autosave
//      waits for the full load; asset registration itself is allowed through).
//   2. Bump state.revision and, for user commits (track=true), set dirty flags.
//   3. Coalesce: rapid repeats of the same action on the same target within
//      COALESCE_WINDOW_MS merge into one history entry, so a drag is one undo step.
//   4. Snapshot: when tracking, capture the minimum needed to undo this action
//      (a per-tile delta, a cell list, or a cloned document). Snapshots that
//      cannot be recorded cheaply fall back to cloning.
//   5. Apply: a switch over the action name runs the reducer that changes state.
//   6. Emit: publish change events (map-changed, tile-layer-changed,
//      overworld-changed, ...) so views, autosave and collaboration update.
// Reducers must not be bypassed; tests/state-direct-writes.mjs fails when code
// writes cell data directly.
// F27.1 diagnostics: a bounded per-command log. Each commit() records its action,
// the revision it produced, whether it was tracked for undo, whether it coalesced
// into the previous history entry, and whether it was blocked or threw. Support can
// read it with getCommitLog() when a user reports a missing undo step or stale view.
const COMMIT_LOG_LIMIT = 200;

/** @type {any[]} */
const commitLog = [];

function recordCommit(/** @type {any} */ entry) {
  commitLog.push({ at: Date.now(), revision: state.revision, ...entry });
  if (commitLog.length > COMMIT_LOG_LIMIT) commitLog.shift();
}

/** Newest-last copy of the command log. Entries are plain objects, safe to inspect. */
export function getCommitLog() {
  return commitLog.map(entry => ({ ...entry }));
}

function commitUnchecked(/** @type {any} */ action, /** @type {any} */ payload, track = true) {
  // Save-lock integrity (Task R16.2)
  // FIX (2026-07-20): The isProcessingAssets flag is meant to prevent
  // AUTOSAVE from firing during asset loading \u2014 NOT to block the asset
  // mutations themselves. Previously this check blocked ALL commits
  // including the SPRITE_ADD that loadDefaultAssets() itself makes, which
  // caused sprites to silently fail to load (state.sprites stayed empty,
  // the palette showed "No sprites found", and entity thumbnails rendered
  // as blank gray squares).
  //
  // Asset-related actions must be allowed through during asset processing.
  // Overworld tile edits are independent of sprite registration, so painting
  // remains usable as soon as the MapPack is available. Autosave still waits
  // for the full asset load to finish.
  const PROCESSING_ALLOWED_ACTIONS = new Set([
    'SPRITE_ADD', 'SPRITE_REPLACE', 'SPRITE_DELETE',
    'TERRAIN_SET_ADD', 'TERRAIN_SET_UPDATE', 'TERRAIN_SET_DELETE',
    'TILE_CONFIG_UPDATE',
    'MIDI_UPDATE',
    'OVERWORLD_SET', 'OVERWORLD_TILE_DRAW', 'OVERWORLD_TILE_ERASE', 'OVERWORLD_TILE_STROKE',
    'CANVAS_SNAPSHOT', 'CANVAS_START',
  ]);
  if (state.isProcessingAssets && !PROCESSING_ALLOWED_ACTIONS.has(action)) {
    console.warn("State mutation blocked: System is currently processing assets.", action);
    recordCommit({ action, tracked: !!track, blocked: true });
    return;
  }
  // Validate before dirty flags, revision, snapshots, or any grid allocation.
  // A refusal throws before any state changes, so the project and history stay as they were.
  if (action === 'DIRECTOR_SET') validateDirector(payload);
  if (action === 'UI_ASSETS_SET') validateSceneAssets(payload);
  if (action === 'LEVELS_IMPORT') validateLevelImportBatch(payload, { project:state.project, overworld:state.overworld, knownTileIds:state.sprites.flatMap(s => (s.tiles || []).map((/** @type {any} */ t) => t.id)), entityAnimations:state.entityAnimations, fxAnimations:state.fxAnimations, sounds:state.sounds, midiFiles:state.midiFiles });
  if (action === 'MAP_RESIZE') assertDocumentBudget(payload?.width, payload?.height, state.map.layers.length);
  if (action === 'LAYER_ADD') assertDocumentBudget(state.map.width, state.map.height, state.map.layers.length + 1);
  if (action === 'OVERWORLD_LAYER_ADD') assertDocumentBudget(state.overworld.width, state.overworld.height, state.overworld.layers.length + 1);
  if (action === 'LEVEL_ADD') assertDocumentBudget(payload?.width, payload?.height, Array.isArray(payload?.layers) ? payload.layers.length : 0);
  if (action === 'OVERWORLD_SET' || action === 'OVERWORLD_UPDATE') {
    const next = action === 'OVERWORLD_SET' ? payload : { ...state.overworld, ...payload };
    const { width, height } = documentDimensions(next, 'overworld');
    assertDocumentBudget(width, height, Array.isArray(next?.layers) ? next.layers.length : 0);
  }
  // PR35.2: whole-project budget for every action that grows a level or the overworld.
  if (PROJECT_BUDGET_ACTIONS.has(action)) assertProjectBudget(projectBudgetDocuments(action, payload));
  if (action === 'MAP_SETTINGS_UPDATE') assertTileSizeBudget(Number.parseInt(payload?.tileSize, 10));
  if (action === 'LEVEL_ADD') assertTileSizeBudget(Number.parseInt(payload?.tileSize, 10));
  state.revision++;

  // R97: Track first user-initiated change (skip bootstrap commits)
  if (track && action !== 'CANVAS_SNAPSHOT' && action !== 'CANVAS_START') {
    state.hasUserChanges = true;
    state.isDirty = true;
    state.lastMutationOrigin = 'user';
  }

  const coalesceKey = COALESCE_ACTIONS.has(action)
    ? `${action}:${payload?.id ?? payload?.idx ?? ''}:${Object.keys((action === 'MAP_SETTINGS_UPDATE' ? payload : payload?.changes) || {}).sort().join(',')}`
    : null;
  const nowMs = Date.now();
  const coalesced = !!track && coalesceKey !== null && coalesceKey === historyCoalesceKey
    && nowMs - historyCoalesceAt < COALESCE_WINDOW_MS;
  if (coalesced) historyCoalesceAt = nowMs;

  // PR35.5: a generic JSON patch is finished after the edit applies (see below).
  let pendingPatch = null;
  if (track && !coalesced) {
    // R16.1: Efficient Delta Snapshots
    // R90: Sparse delta history for TILE_DRAW to reduce memory
    let snapshot = null;
    if (action === 'TILE_DRAW' || action === 'TILE_ERASE') {
      const layer = state.map.layers[payload.lIdx];
      let prevId = null;
      if (layer) {
        if (layer.data instanceof Int32Array) {
          const idx = payload.ty * state.map.width + payload.tx;
          prevId = getTileIdFromIndex(layer.data[idx]);
        } else {
          prevId = layer.data[payload.ty]?.[payload.tx] || null;
        }
      }
      snapshot = { type: 'tile_delta', layerId: layer?.id, lIdx: payload.lIdx, tx: payload.tx, ty: payload.ty, prevId };
    } else if (action === 'OVERWORLD_TILE_DRAW' || action === 'OVERWORLD_TILE_ERASE') {
      const layer = state.overworld.layers.find(l => l.id === payload.layerId);
      const prevId = layer ? getDocumentTileAt(state.overworld, layer, payload.tx, payload.ty) : null;
      snapshot = { type: 'overworld_tile_delta', layerId: payload.layerId, tx: payload.tx, ty: payload.ty, prevId };
    } else if (action === 'OVERWORLD_TILE_STROKE') {
      snapshot = {
        type: 'overworld_tiles',
        layerId: payload.layerId,
        cells: (payload.cells || []).map((/** @type {any} */ cell) => ({
          tx: cell.tx, ty: cell.ty,
          prevId: cell.prevId ?? getDocumentTileAt(
            state.overworld,
            state.overworld.layers.find(layer => layer.id === payload.layerId),
            cell.tx, cell.ty
          )
        }))
      };
    } else if (action === 'OVERWORLD_NODE_MOVE') {
      snapshot = { type: 'overworld', data: cloneValue(payload.before || state.overworld) };
    } else if (action.startsWith('OVERWORLD_')) {
      snapshot = { type: 'overworld', data: cloneValue(state.overworld) };
    } else if (action === 'SPRITE_ADD' || action === 'SPRITE_REPLACE' || action === 'SPRITE_DELETE') {
      snapshot = { type: 'sprites', data: [...state.sprites] };
    } else if (action === 'MIDI_UPDATE') {
      // Keep imported audio bytes as Blob/typed data references instead of
      // expanding a potentially large Ogg/MP3 into a JSON patch.
      snapshot = { type: 'music', data: [...state.midiFiles] };
    } else if (action === 'ENTITY_MOVE') {
      snapshot = {
        type: 'entity_move',
        id: payload.id,
        beforeX: payload.before?.x,
        beforeY: payload.before?.y
      };
    } else if (action === 'ENTITY_ANIMATION_SET') {
      snapshot = { type: 'entity_animations', data: cloneValue(state.entityAnimations) };
    } else if (action === 'MAP_RESIZE') {
      // Size and layer data restore together, so one undo reverts the whole resize.
      snapshot = { type: 'map_size', width: state.map.width, height: state.map.height, layers: cloneValue(state.map.layers) };
    } else if (action === 'MAP_SETTINGS_UPDATE') {
      snapshot = { type: 'map_settings', data: pickMapSettings(state.map) };
    } else if (action.startsWith('ENTITY_')) {
      snapshot = { type: 'entities', data: JSON.parse(JSON.stringify(state.map.entities)) };
    } else if (action.startsWith('LAYER_')) {
      // cloneValue keeps Int32Array layer data typed; JSON round-trips would turn it into a plain object.
      snapshot = { type: 'layers', data: cloneValue(state.map.layers), activeIndex: state.activeLayerIndex };
    } else {
      // Use JSON Patch for everything else. The stored patch must turn the
      // post-edit document back into the pre-edit one, so it is computed from the
      // document after the switch below has applied the edit (PR35.5).
      snapshot = { type: 'patch', patch: null };
      pendingPatch = { snapshot, beforePrimal: JSON.parse(captureSnapshot()) };
    }

    history.push(snapshot);
    if (history.length > MAX_HISTORY) history.shift();
    redoStack.length = 0;
    historyCoalesceKey = coalesceKey;
    historyCoalesceAt = nowMs;

    // R28.3: Periodic GC every 10 commits (R69.1)
    _commitCount++;
    if (_commitCount % 10 === 0) {
      cleanOldHistory();
    }
  }

  try {
    switch (action) {
    case 'PROJECT_RENAME':
      state.project.name = payload;
      break;
    case 'PROJECT_SET_ID':
      state.project.id = payload;
      break;
    case 'MAP_RESIZE': {
      // PR34.1: resizeMap() validated the size. Every new layer is built before
      // any is assigned, so a failure cannot leave layers at mixed sizes.
      const { width: newW, height: newH } = payload;
      const { width, height } = state.map;
      const layers = state.map.layers.map(layer => {
        const typed = layer.type === 'tile' && (layer.data instanceof Int32Array || state.HAS_TYPED_LAYERS);
        return normalizeLayer({ ...layer, data: copyLayerGrid(layer, width, height, newW, newH) }, newW, newH, { typed });
      });
      state.map.width = newW;
      state.map.height = newH;
      state.map.layers = layers;
      events.emit('map-changed');
      break;
    }
    case 'MAP_SETTINGS_UPDATE': {
      // PR29.1: map-level settings (name, tile size, backdrop) are commands so
      // undo/redo and the dirty flag see them. Only known keys are applied.
      const changes = payload || {};
      if ('name' in changes) state.map.name = String(changes.name ?? '');
      if ('tileSize' in changes) state.map.tileSize = Math.max(1, parseInt(changes.tileSize, 10) || state.map.tileSize);
      if ('bgColor' in changes) state.map.bgColor = String(changes.bgColor);
      events.emit('map-changed');
      break;
    }
    case 'LEVEL_MUSIC_ASSIGN':
      state.map.levelMusicId = payload ?? null;
      events.emit('map-changed');
      break;
    case 'EXPORT_ZOOM_UPDATE':
      state.project.exportZoom = normalizeExportZoom(payload);
      break;
    case 'RESCALE_MODE_UPDATE':
      state.project.rescaleMode = payload === 'bicubic' ? 'bicubic' : 'nearest';
      // The editor renderer lives in a worker, so make the setting take effect
      // immediately even though this is a project-level (not map-level) value.
      events.emit('map-changed');
      break;
    case 'BOB_COLLECTIBLES_UPDATE':
      state.project.bobCollectibles = payload;
      break;
    case 'LEVELS_IMPORT': {
      const batch = cloneValue(payload);
      state.project.levels.push(...batch.levels);
      state.project.uiAssets = batch.uiAssets;
      if (batch.activeLevelId) switchLevel(batch.activeLevelId);
      break;
    }
    case 'LEVEL_ADD':
      state.project.levels.push(payload);
      break;
    case 'LEVEL_DELETE':
      state.project.levels = state.project.levels.filter(l => l.id !== payload);
      for (const level of state.project.levels) if (level.director?.nextLevelId === payload) level.director = { ...level.director, nextLevelId: '' };
      state.project.recordings = (state.project.recordings || []).map(recording =>
        recording.levelId === payload ? { ...recording, levelId: null } : recording
      );
      if (state.overworld) {
        state.overworld.nodes = (state.overworld.nodes || []).map(node =>
          node.levelId === payload ? { ...node, levelId: '', locked: true } : node
        );
      }
      repairProjectReferences();
      break;
    case 'LEVEL_CUTSCENE_UPDATE': {
      const level = state.project.levels.find(entry => entry.id === payload?.levelId);
      if (level) level.cutsceneRecordingId = payload.recordingId || null;
      break;
    }
    case 'LEVEL_RENAME':
      const lvl = state.project.levels.find(l => l.id === payload.id);
      if (lvl) lvl.name = payload.name;
      break;
    case 'LEVEL_SWITCH':
      switchLevel(payload);
      events.emit('map-changed');
      break;
    case 'LAYER_ADD':
      const { name, type, solid, placementMode } = payload;
      const normalizedType = ['tile', 'mask', 'decoration', 'entity', 'entities'].includes(type)
        ? (type === 'entities' ? 'entity' : type)
        : 'tile';
      const { width, height } = state.map;
      const data = (normalizedType === 'tile' && state.HAS_TYPED_LAYERS) ? new Int32Array(width * height) : Array.from({ length: height }, () => new Array(width).fill(null));
      const layer = { 
        id: nextId(), name, visible: true, type: normalizedType, data, 
        solid: solid !== undefined ? solid : !['mask', 'decoration', 'entity'].includes(normalizedType),
        scrollSpeedX: 1, scrollSpeedY: 1, 
        infiniteTilingX: false, infiniteTilingY: false,
        scaleToGrid: true,
        placementMode: ['grid', 'row', 'column', 'freeform'].includes(placementMode)
          ? placementMode
          : 'grid'
      };
      state.map.layers.push(layer);
      break;
    case 'LAYER_UPDATE':
      const updatedLayer = state.map.layers[payload?.idx];
      if (updatedLayer) {
        const changes = { ...(payload.changes || {}) };
        if ('placementMode' in changes) {
          changes.placementMode = ['grid', 'row', 'column', 'freeform'].includes(changes.placementMode)
            ? changes.placementMode
            : 'grid';
        }
        Object.assign(updatedLayer, changes);
      }
      break;
    case 'LAYER_RENAME':
      const lay = state.map.layers[payload.idx];
      if (lay) lay.name = payload.name;
      break;
    case 'LAYER_DELETE':
      state.map.layers.splice(payload, 1);
      state.activeLayerIndex = Math.min(state.activeLayerIndex, state.map.layers.length - 1);
      break;
    case 'LAYER_MOVE':
      const { from, to } = payload;
      if (to < 0 || to >= state.map.layers.length) break;
      const layerToMove = state.map.layers[from];
      state.map.layers.splice(from, 1);
      state.map.layers.splice(to, 0, layerToMove);
      // Ensure activeLayerIndex follows the moved layer if it was the one being moved
      if (state.activeLayerIndex === from) {
        state.activeLayerIndex = to;
      } else if (state.activeLayerIndex > from && state.activeLayerIndex <= to) {
        state.activeLayerIndex--;
      } else if (state.activeLayerIndex < from && state.activeLayerIndex >= to) {
        state.activeLayerIndex++;
      }
      break;
    case 'LAYER_CLEAR':
      const cl = state.map.layers[payload];
      if (cl && cl.type === 'tile') {
        if (cl.data instanceof Int32Array) {
          cl.data.fill(0);
        } else {
          cl.data = cl.data.map((/** @type {any} */ row) => row.map(() => null));
        }
      }
      break;
    case 'LAYER_MOVE_CONTENT': {
      // PR29.1: "Move all tiles to Foreground" as one undoable step. The layer
      // snapshot taken before this command restores both layers on undo.
      const from = state.map.layers[payload?.from];
      const to = state.map.layers[payload?.to];
      if (from && to && from !== to && from.type === 'tile' && to.type === 'tile') {
        const isFlat = from.data instanceof Int32Array;
        for (let r = 0; r < state.map.height; r++) {
          for (let c = 0; c < state.map.width; c++) {
            if (isFlat) {
              const i = r * state.map.width + c;
              if (from.data[i]) { to.data[i] = from.data[i]; from.data[i] = 0; }
            } else if (from.data[r] && from.data[r][c]) {
              to.data[r][c] = from.data[r][c];
              from.data[r][c] = null;
            }
          }
        }
      }
      break;
    }
    case 'LAYER_OFFSET':
      const { idx: oIdx, dx, dy } = payload;
      const oLayer = state.map.layers[oIdx];
      if (oLayer && oLayer.type === 'tile') {
        if (oLayer.data instanceof Int32Array) {
          const { width: w, height: h } = state.map;
          const newData = new Int32Array(w * h);
          for (let r = 0; r < h; r++) {
            for (let c = 0; c < w; c++) {
              const oldR = r - dy;
              const oldC = c - dx;
              if (oldR >= 0 && oldR < h && oldC >= 0 && oldC < w) {
                newData[r * w + c] = oLayer.data[oldR * w + oldC];
              }
            }
          }
          oLayer.data = newData;
        } else {
          const newData = Array.from({ length: state.map.height }, () => new Array(state.map.width).fill(null));
          for (let r = 0; r < state.map.height; r++) {
            for (let c = 0; c < state.map.width; c++) {
              const oldR = r - dy;
              const oldC = c - dx;
              if (oldR >= 0 && oldR < state.map.height && oldC >= 0 && oldC < state.map.width) {
                newData[r][c] = oLayer.data[oldR][oldC];
              }
            }
          }
          oLayer.data = newData;
        }
      }
      break;
    case 'TILE_DRAW':
      const { lIdx, tx, ty, tileId } = payload;
      const layer_d = state.map.layers[lIdx];
      if (layer_d) {
        if (layer_d.data instanceof Int32Array) {
          const idx = ty * state.map.width + tx;
          layer_d.data[idx] = tileId ? getTileIndex(tileId) : 0;
        } else if (layer_d.data[ty]) {
          layer_d.data[ty][tx] = tileId;
        }
        events.emit('tile-cell-changed', { layerId: layer_d.id, tx, ty, tileId });
      }
      break;
    case 'TILE_ERASE':
      const { lIdx: eIdx, tx: etx, ty: ety } = payload;
      const layer_e = state.map.layers[eIdx];
      if (layer_e) {
        if (layer_e.data instanceof Int32Array) {
          layer_e.data[ety * state.map.width + etx] = 0;
        } else if (layer_e.data[ety]) {
          layer_e.data[ety][etx] = null;
        }
        events.emit('tile-cell-changed', { layerId: layer_e.id, tx: etx, ty: ety, tileId: null });
      }
      break;
    case 'ENTITY_ANIMATION_SET': {
      // Replaces one prefix's state->frames map (null removes the prefix).
      // Always replaces the whole object so undo/redo snapshots stay exact.
      const nextAnimations = { ...state.entityAnimations };
      if (payload.states) nextAnimations[payload.prefix] = cloneValue(payload.states);
      else delete nextAnimations[payload.prefix];
      state.entityAnimations = nextAnimations;
      break;
    }
    case 'ENTITY_FX_DEFAULTS_UPDATE':
      state.entityFxDefaults = payload || {};
      break;
    case 'ENTITY_UPDATE':
      const targetEnt = state.map.entities.find(e => e.id === payload.id);
      if (targetEnt) {
        Object.assign(targetEnt, payload.changes);
      }
      break;
    case 'ENTITY_MOVE':
      const movedEnt = state.map.entities.find(e => e.id === payload.id);
      if (movedEnt) {
        Object.assign(movedEnt, payload.changes || {});
      }
      break;
    case 'ENTITY_ADD':
      state.map.entities.push(payload);
      break;
    case 'ENTITY_DELETE':
      state.map.entities = state.map.entities.filter(e => e.id !== payload);
      break;
    case 'NARRATIVE_UPDATE':
      const targetNode = state.map.narrativeNodes.find(n => n.id === payload.id);
      if (targetNode) {
        Object.assign(targetNode, payload.changes);
      }
      break;
    case 'NARRATIVE_ADD':
      const newNode = {
        type: 'dialogue', // dialogue | logic | action | timer
        ...payload
      };
      state.map.narrativeNodes.push(newNode);
      break;
    case 'NARRATIVE_DELETE':
      state.map.narrativeNodes = state.map.narrativeNodes.filter(n => n.id !== payload);
      break;
    case 'VARIABLE_UPDATE':
      state.map.variables[payload.key] = payload.value;
      break;
    case 'VARIABLE_DELETE':
      delete state.map.variables[payload];
      break;
    case 'HUD_CONFIG_UPDATE':
      state.project.hudConfig ||= /** @type {any} */ ({});
      Object.assign(state.project.hudConfig, payload);
      events.emit('map-changed');
      break;
    case 'INTERACTION_RULES_SET':
      state.project.interactionRules = payload;
      events.emit('map-changed');
      break;
    case 'SOUND_UPDATE':
      state.sounds = payload;
      state.project.soundNames = mergeSoundNames(state.project.soundNames, payload);
      events.emit('map-changed');
      break;
    case 'MIDI_UPDATE':
      state.midiFiles = payload;
      break;
    case 'TILE_CONFIG_UPDATE':
      state.tileFlags = payload.flags;
      state.tileAnimations = payload.animations;
      state.tileAnimSpeed = payload.speeds;
      break;
    case 'TERRAIN_SET_ADD':
      state.terrainSets.push(payload);
      break;
    case 'TERRAIN_SET_UPDATE':
      const tsIdx = state.terrainSets.findIndex(s => s.id === payload.id);
      if (tsIdx !== -1) state.terrainSets[tsIdx] = payload;
      break;
    case 'TERRAIN_SET_DELETE':
      state.terrainSets = state.terrainSets.filter(s => s.id !== payload);
      break;
    // R30.2: Prefab Library commits
    case 'PREFAB_ADD':
      state.prefabs.push(payload);
      break;
    case 'PREFAB_DELETE':
      state.prefabs = state.prefabs.filter(p => p.id !== payload);
      break;
    case 'SPRITE_ADD':
      state.sprites.push(payload);
      // KI-7: make the sprite's tile IDs resolvable before any cell references them.
      for (const tile of payload.tiles || []) registerTileId(tile.id);
      spriteManager.acquire(payload.dataUrl, payload.img?.width, payload.img?.height);
      break;
    case 'SPRITE_REPLACE': {
      const spriteIndex = state.sprites.findIndex(sprite => sprite.id === payload.id);
      if (spriteIndex === -1) {
        state.sprites.push(payload.sprite);
        spriteManager.acquire(payload.sprite.dataUrl, payload.sprite.img?.width, payload.sprite.img?.height);
        break;
      }
      const previousSprite = state.sprites[spriteIndex];
      spriteManager.release(previousSprite.dataUrl, previousSprite.img?.width, previousSprite.img?.height);
      state.sprites[spriteIndex] = payload.sprite;
      spriteManager.acquire(payload.sprite.dataUrl, payload.sprite.img?.width, payload.sprite.img?.height);
      events.emit('sprites-changed');
      break;
    }
    case 'SPRITE_DELETE': {
      // Accepts one ID or an array (bulk prune is one undo step).
      /** @type {Set<any>} */
      const ids = new Set(Array.isArray(payload) ? payload : [payload]);
      for (const spr of state.sprites) {
        if (ids.has(spr.id)) spriteManager.release(spr.dataUrl, spr.img?.width, spr.img?.height);
      }
      state.sprites = state.sprites.filter(s => !ids.has(s.id));
      if (state.selectedTile && ids.has(/** @type {any} */ (state.selectedTile).spriteId)) state.selectedTile = null;
      break;
    }
    case 'THEME_UPDATE':
      const { mapBgColor, ...themeChanges } = payload || {};
      state.themeConfig = { ...state.themeConfig, ...themeChanges };
      if (mapBgColor) state.map.bgColor = mapBgColor;
      break;
    case 'START_SCREEN_UPDATE':
      state.startScreenConfig = { ...state.startScreenConfig, ...payload };
      break;
    case 'DIRECTOR_SET':
      /** @type {any} */ (state.map).director = cloneValue(payload);
      break;
    case 'UI_ASSETS_SET':
      state.project.uiAssets = cloneValue(payload);
      break;
    case 'RECORDING_ADD':
      state.project.recordings ||= [];
      state.project.recordings.push({ ...payload, id: payload?.id || nextId() });
      break;
    case 'RECORDING_UPDATE': {
      const recording = (state.project.recordings || []).find(entry => entry.id === payload?.id);
      if (recording) Object.assign(recording, payload.changes || {});
      break;
    }
    case 'RECORDING_DELETE': {
      state.project.recordings = (state.project.recordings || []).filter(entry => entry.id !== payload);
      if (state.startScreenConfig.recordingId === payload) {
        state.startScreenConfig = { ...state.startScreenConfig, recordingId: null };
      }
      for (const level of state.project.levels || []) {
        if (level.cutsceneRecordingId === payload) level.cutsceneRecordingId = null;
      }
      break;
    }
    case 'ATTRACT_MODE_UPDATE':
      state.attractModeData = payload;
      break;
    case 'OVERWORLD_SET':
      state.overworld = normalizeDocument(payload, 'overworld');
      break;
    case 'OVERWORLD_UPDATE':
      state.overworld = normalizeDocument({ ...state.overworld, ...(payload || {}) }, 'overworld');
      break;
    case 'OVERWORLD_TILE_DRAW':
    case 'OVERWORLD_TILE_ERASE': {
      const owLayer = state.overworld.layers.find(l => l.id === payload.layerId);
      if (owLayer) setDocumentTileAt(state.overworld, owLayer, payload.tx, payload.ty,
        action === 'OVERWORLD_TILE_ERASE' ? null : payload.tileId);
      break;
    }
    case 'OVERWORLD_TILE_STROKE': {
      const strokeLayer = state.overworld.layers.find(l => l.id === payload.layerId);
      if (strokeLayer) {
        for (const cell of payload.cells || []) setDocumentTileAt(
          state.overworld, strokeLayer, cell.tx, cell.ty, cell.tileId
        );
      }
      break;
    }
    case 'OVERWORLD_ENTITY_ADD':
      state.overworld.entities.push({ ...payload, id: payload?.id || nextId() });
      break;
    case 'OVERWORLD_ENTITY_UPDATE': {
      const entity = state.overworld.entities.find(entry => entry.id === payload?.id);
      if (entity) Object.assign(entity, payload.changes || {});
      break;
    }
    case 'OVERWORLD_ENTITY_MOVE': {
      const entity = state.overworld.entities.find(entry => entry.id === payload?.id);
      if (entity) Object.assign(entity, payload.changes || {});
      break;
    }
    case 'OVERWORLD_ENTITY_DELETE':
      state.overworld.entities = state.overworld.entities.filter(entity => entity.id !== payload);
      break;
    case 'OVERWORLD_PREFAB_ADD':
      state.overworld.prefabs.push({ id: payload?.id || nextId(), ...payload });
      break;
    case 'OVERWORLD_PREFAB_DELETE':
      state.overworld.prefabs = state.overworld.prefabs.filter(prefab => prefab.id !== payload);
      break;
    case 'OVERWORLD_LAYER_ADD': {
      const layer = normalizeLayer({
        id: nextId(), name: payload?.name || 'Layer', type: payload?.type || 'tile',
        visible: true, solid: payload?.solid !== false, opacity: 1,
        scrollSpeedX: 1, scrollSpeedY: 1, infiniteTilingX: false, infiniteTilingY: false
      }, state.overworld.width, state.overworld.height, { typed: true });
      state.overworld.layers.push(layer);
      state.overworld.editor = { ...state.overworld.editor, activeLayerId: layer.id };
      break;
    }
    case 'OVERWORLD_LAYER_UPDATE': {
      const layer = state.overworld.layers.find(l => l.id === payload?.id);
      if (layer) Object.assign(layer, payload.changes || {});
      break;
    }
    case 'OVERWORLD_LAYER_DELETE': {
      if (state.overworld.layers.length > 1) {
        state.overworld.layers = state.overworld.layers.filter(l => l.id !== payload);
        if (!state.overworld.layers.some(l => l.id === state.overworld.editor.activeLayerId)) {
          state.overworld.editor = { ...state.overworld.editor, activeLayerId: state.overworld.layers[0].id };
        }
      }
      break;
    }
    case 'OVERWORLD_LAYER_MOVE': {
      const fromIndex = payload?.from;
      const toIndex = payload?.to;
      if (Number.isInteger(fromIndex) && Number.isInteger(toIndex) &&
          fromIndex >= 0 && toIndex >= 0 &&
          fromIndex < state.overworld.layers.length && toIndex < state.overworld.layers.length) {
        const [moved] = state.overworld.layers.splice(fromIndex, 1);
        state.overworld.layers.splice(toIndex, 0, moved);
      }
      break;
    }
    case 'OVERWORLD_NODE_ADD':
      state.overworld.nodes.push({ ...payload, id: payload?.id || nextId() });
      break;
    case 'OVERWORLD_NODE_UPDATE': {
      const node = state.overworld.nodes.find(n => n.id === payload?.id);
      if (node) Object.assign(node, payload.changes || {});
      break;
    }
    case 'OVERWORLD_NODE_MOVE':
      for (const change of payload?.changes || []) {
        const node = state.overworld.nodes.find(entry => entry.id === change.id);
        if (node) Object.assign(node, { x: change.x, y: change.y });
      }
      break;
    case 'OVERWORLD_NODE_DELETE':
      state.overworld.nodes = state.overworld.nodes.filter(n => n.id !== payload);
      state.overworld.connections = state.overworld.connections.filter(c => c.from !== payload && c.to !== payload);
      if (state.overworld.playerNodeId === payload) state.overworld.playerNodeId = null;
      break;
    case 'OVERWORLD_CONNECTION_ADD': {
      const connection = payload || {};
      if (connection.from && connection.to &&
          state.overworld.nodes.some(n => n.id === connection.from) &&
          state.overworld.nodes.some(n => n.id === connection.to) &&
          !state.overworld.connections.some(c => c.from === connection.from && c.to === connection.to)) {
        state.overworld.connections.push({ id: nextId(), directed: true, ...connection });
      }
      break;
    }
    case 'OVERWORLD_CONNECTION_DELETE':
      state.overworld.connections = state.overworld.connections.filter(c => c.id !== payload);
      break;
    case 'OVERWORLD_CONNECTION_UPDATE': {
      // OW27.13: only whitelisted connection metadata can change through this command.
      const connection = state.overworld.connections.find(c => c.id === payload?.id);
      const changes = payload?.changes || {};
      if (connection) {
        if (typeof changes.directed === 'boolean') connection.directed = changes.directed;
        if (typeof changes.requires === 'string') connection.requires = changes.requires;
      }
      break;
    }
    case 'OVERWORLD_PROGRESS_UPDATE':
      state.overworld = {
        ...state.overworld,
        playerNodeId: payload?.playerNodeId ?? state.overworld.playerNodeId,
        nodes: state.overworld.nodes.map(node => node.id === payload?.nodeId
          ? { ...node, cleared: payload.cleared ?? node.cleared, locked: payload.locked ?? node.locked }
          : node)
      };
      break;
    case 'CANVAS_SNAPSHOT':
    case 'CANVAS_START':
      // History snapshots are captured before mutation; no-op state update
      break;
    }
    if (pendingPatch) {
      pendingPatch.snapshot.patch = compare(JSON.parse(captureSnapshot()), pendingPatch.beforePrimal);
      pendingPatch.beforePrimal = null;
    }
    if (action === 'LAYER_MOVE_CONTENT') {
      for (const idx of [payload?.from, payload?.to]) {
        const moved = state.map.layers[idx];
        if (moved?.type === 'tile') events.emit('tile-layer-changed', { layerId: moved.id });
      }
    }
    if (action === 'LAYER_CLEAR' || action === 'LAYER_OFFSET') {
      const layerIndex = action === 'LAYER_CLEAR' ? payload : payload?.idx;
      const changedLayer = state.map.layers[layerIndex];
      if (changedLayer?.type === 'tile') {
        events.emit('tile-layer-changed', { layerId: changedLayer.id });
      }
    }
    if (action === 'TILE_CONFIG_UPDATE') events.emit('tile-config-changed');
    if (action === 'ENTITY_UPDATE' || action === 'ENTITY_FX_DEFAULTS_UPDATE') events.emit('map-changed');
  } catch (error) {
    // A failed edit must not leave an undo entry that has no reverse patch.
    if (pendingPatch && history[history.length - 1] === pendingPatch.snapshot) history.pop();
    recordCommit({ action, tracked: !!track, coalesced: !!coalesced, error: String(/** @type {any} */ (error)?.message ?? error) });
    throw error;
  }
  if (action.startsWith('OVERWORLD_')) {
    repairProjectReferences();
    events.emit('overworld-changed', { action, payload });
    const silentSystemMutation = !track && action === 'OVERWORLD_SET';
    const previousRestoring = state.isRestoringDocument;
    if (silentSystemMutation) state.isRestoringDocument = true;
    try {
      events.emit('map-changed');
    } finally {
      state.isRestoringDocument = previousRestoring;
    }
  }
  if (track && !coalesced) trimHistoryToBudget();
  recordCommit({ action, tracked: !!track, coalesced: !!coalesced });
}

/**
 * PR35.2: drop entries until undo and redo together fit the character budget. Called after every
 * commit, undo and redo. Commit clears the redo stack first, so a new edit trims history only;
 * undo and redo can grow the redo stack and trim it. Drop order: the oldest undo entry, then the
 * farthest redo entry. The newest entry always stays.
 */
function trimHistoryToBudget() {
  const costOf = (/** @type {any} */ entry) => {
    if (!historyEntryCharacters.has(entry)) {
      let size = 0;
      try { size = JSON.stringify(entry)?.length ?? 0; } catch { size = 0; }
      historyEntryCharacters.set(entry, size);
    }
    return historyEntryCharacters.get(entry);
  };
  let total = [...history, ...redoStack].reduce((sum, entry) => sum + costOf(entry), 0);
  while (total > MAX_HISTORY_CHARACTERS && history.length + redoStack.length > 1) {
    const dropped = history.length > 1 ? history.shift() : redoStack.shift();
    total -= costOf(dropped);
  }
}

async function undoUnchecked() {
  if (history.length === 0) return;
  historyCoalesceKey = null;
  const snap = history.pop();
  const current = capturePartialSnapshot(snap);
  redoStack.push(current);
  // Undo creates a redo entry, often a full snapshot far larger than the patch it replaces.
  trimHistoryToBudget();
  await restorePartialSnapshot(snap);
  state.revision++;
  events.emit('map-changed');
}

async function redoUnchecked() {
  if (redoStack.length === 0) return;
  historyCoalesceKey = null;
  const snap = redoStack.pop();
  const current = capturePartialSnapshot(snap);
  history.push(current);
  trimHistoryToBudget();
  await restorePartialSnapshot(snap);
  state.revision++;
  events.emit('map-changed');
}

/**
 * OW27.18: drop undo and redo history. Called when a remote project state is applied, so a
 * later undo can only revert local edits made after it, never a peer's work.
 */
export function clearHistory() {
  history.length = 0;
  redoStack.length = 0;
  historyCoalesceKey = null;
  historyCoalesceAt = 0;
}

export { commitUnchecked, projectBudgetDocuments, redoUnchecked, undoUnchecked };
