// PR58.6: partial and full document snapshots for undo, redo and import rollback. Moved out of editor/state.js unchanged.
import { normalizeExportZoom } from '../export/export-resolution.js';
import { events } from '../utils/events.js';
import { mergeSoundNames } from '../utils/missing-audio.js';
import { importWithRetry } from '../utils/module-loader.js';
import { cloneValue, normalizeDocument } from './state-normalize.js';
import { buildTileIdIndex, cloneDocumentForSerialization, cloneProjectForSerialization, ensureTypedLayer, getDocumentTileAt, getTileIdFromIndex, getTileIndex, mergeEntityFxDefaults, nextId, repairProjectReferences, setDocumentTileAt, spriteManager, state } from './state.js';
import { applyPatch } from 'fast-json-patch';

// Map-level settings that MAP_SETTINGS_UPDATE may change. Snapshotting only
// these keeps name and backdrop edits out of the full-document JSON patch.
function pickMapSettings(/** @type {any} */ map) {
  return { name: map.name, tileSize: map.tileSize, bgColor: map.bgColor };
}

function capturePartialSnapshot(/** @type {any} */ reference) {
  if (reference.type === 'tile_delta') {
    const layer = state.map.layers[reference.lIdx];
    let curId = null;
    if (layer) {
      if (layer.data instanceof Int32Array) {
        const idx = reference.ty * state.map.width + reference.tx;
        curId = getTileIdFromIndex(layer.data[idx]);
      } else {
        curId = layer.data[reference.ty]?.[reference.tx] || null;
      }
    }
    return { type: 'tile_delta', layerId: reference.layerId, lIdx: reference.lIdx, tx: reference.tx, ty: reference.ty, prevId: curId };
  }
  if (reference.type === 'overworld_tile_delta') {
    const layer = state.overworld.layers.find(l => l.id === reference.layerId);
    return {
      type: 'overworld_tile_delta',
      layerId: reference.layerId,
      tx: reference.tx,
      ty: reference.ty,
      prevId: layer ? getDocumentTileAt(state.overworld, layer, reference.tx, reference.ty) : null
    };
  }
  if (reference.type === 'overworld_tiles') {
    const layer = state.overworld.layers.find(l => l.id === reference.layerId);
    return {
      type: 'overworld_tiles',
      layerId: reference.layerId,
      cells: (reference.cells || []).map((/** @type {any} */ cell) => ({
        tx: cell.tx, ty: cell.ty,
        prevId: layer ? getDocumentTileAt(state.overworld, layer, cell.tx, cell.ty) : null
      }))
    };
  }
  if (reference.type === 'overworld') {
    return { type: 'overworld', data: cloneValue(state.overworld) };
  }
  if (reference.type === 'tile') {
    const layer = state.map.layers[reference.lIdx];
    let data;
    if (layer) {
      if (layer.data instanceof Int32Array) {
        data = new Int32Array(layer.data);
      } else {
        data = layer.data.map((/** @type {any} */ r) => [...r]);
      }
    }
    return { type: 'tile', layerId: layer?.id, lIdx: reference.lIdx, data };
  }
  if (reference.type === 'entity_animations') {
    return { type: 'entity_animations', data: cloneValue(state.entityAnimations) };
  }
  if (reference.type === 'map_size') {
    return { type: 'map_size', width: state.map.width, height: state.map.height, layers: cloneValue(state.map.layers) };
  }
  if (reference.type === 'map_settings') {
    return { type: 'map_settings', data: pickMapSettings(state.map) };
  }
  if (reference.type === 'entities') {
    return { type: 'entities', data: JSON.parse(JSON.stringify(state.map.entities)) };
  }
  if (reference.type === 'entity_move') {
    const entity = state.map.entities.find(candidate => candidate.id === reference.id);
    return {
      type: 'entity_move',
      id: reference.id,
      beforeX: entity?.x,
      beforeY: entity?.y
    };
  }
  if (reference.type === 'layers') {
    // Same typed-array rule as the layer snapshot above: keep Int32Array data intact.
    return { type: 'layers', data: cloneValue(state.map.layers), activeIndex: state.activeLayerIndex };
  }
  if (reference.type === 'sprites') {
    // R20.3: Deep clone sprites to preserve ref-counting logic across undo/redo
    return { type: 'sprites', data: [...state.sprites] };
  }
  if (reference.type === 'music') {
    return { type: 'music', data: [...state.midiFiles] };
  }
  if (reference.type === 'patch') {
    return { type: 'full', data: captureSnapshot() };
  }
  return { type: 'full', data: captureSnapshot() };
}

async function restorePartialSnapshot(/** @type {any} */ snap) {
  if (snap.type === 'tile_delta') {
    const layer = state.map.layers[snap.lIdx];
    if (layer) {
      if (layer.data instanceof Int32Array) {
        const idx = snap.ty * state.map.width + snap.tx;
        layer.data[idx] = snap.prevId ? getTileIndex(snap.prevId) : 0;
      } else {
        layer.data[snap.ty][snap.tx] = snap.prevId;
      }
      events.emit('tile-cell-changed', {
        layerId: layer.id, tx: snap.tx, ty: snap.ty, tileId: snap.prevId
      });
    }
  } else if (snap.type === 'map_size') {
    state.map.width = snap.width;
    state.map.height = snap.height;
    state.map.layers = snap.layers;
    for (const layer of state.map.layers) {
      if (layer.type === 'tile') events.emit('tile-layer-changed', { layerId: layer.id });
    }
    events.emit('map-changed');
  } else if (snap.type === 'map_settings') {
    Object.assign(state.map, snap.data);
    events.emit('map-changed');
  } else if (snap.type === 'tile') {
    const layer = state.map.layers[snap.lIdx];
    if (layer) {
      layer.data = snap.data;
      events.emit('tile-layer-changed', { layerId: layer.id });
    }
  } else if (snap.type === 'overworld_tile_delta') {
    const layer = state.overworld.layers.find(l => l.id === snap.layerId);
    if (layer) setDocumentTileAt(state.overworld, layer, snap.tx, snap.ty, snap.prevId);
    events.emit('overworld-changed', { action: 'UNDO_TILE' });
  } else if (snap.type === 'overworld_tiles') {
    const layer = state.overworld.layers.find(l => l.id === snap.layerId);
    if (layer) {
      for (const cell of snap.cells || []) setDocumentTileAt(
        state.overworld, layer, cell.tx, cell.ty, cell.prevId
      );
    }
    events.emit('overworld-changed', { action: 'UNDO_STROKE' });
  } else if (snap.type === 'overworld') {
    state.overworld = normalizeDocument(snap.data, 'overworld');
    events.emit('overworld-changed', { action: 'UNDO_RESTORE' });
  } else if (snap.type === 'entity_animations') {
    state.entityAnimations = snap.data || {};
    events.emit('map-changed');
  } else if (snap.type === 'entities') {
    state.map.entities = snap.data;
  } else if (snap.type === 'entity_move') {
    const entity = state.map.entities.find(candidate => candidate.id === snap.id);
    if (entity) {
      entity.x = snap.beforeX;
      entity.y = snap.beforeY;
    }
  } else if (snap.type === 'layers') {
    state.map.layers = snap.data;
    state.activeLayerIndex = snap.activeIndex;
    for (const layer of state.map.layers) {
      if (layer.type === 'tile') events.emit('tile-layer-changed', { layerId: layer.id });
    }
  } else if (snap.type === 'sprites') {
    // R20.3: Compare old and new sprites to release/acquire refs
    const oldSprites = state.sprites;
    const newSprites = snap.data;
    
    // Release ones that are gone
    oldSprites.forEach(os => {
      if (!newSprites.find((/** @type {any} */ ns) => ns.id === os.id)) {
        spriteManager.release(os.dataUrl, os.img?.width, os.img?.height);
      }
    });
    // Acquire ones that are back
    newSprites.forEach((/** @type {any} */ ns) => {
      if (!oldSprites.find(os => os.id === ns.id)) {
        spriteManager.acquire(ns.dataUrl, ns.img?.width, ns.img?.height);
      }
    });
    
    state.sprites = newSprites;
    events.emit('sprites-changed');
  } else if (snap.type === 'music') {
    state.midiFiles = snap.data || [];
  } else if (snap.type === 'patch') {
    const current = JSON.parse(captureSnapshot());
    // snap.patch is the reverse patch (post-edit -> pre-edit), so undo applies it directly.
    const result = applyPatch(current, snap.patch).newDocument;
    await restoreSnapshot(JSON.stringify(result));
    events.emit('worker-full-sync');
  } else {
    await restoreSnapshot(snap.data);
    events.emit('worker-full-sync');
  }
}

// PR35.4: the level a project gets when its level list is null, missing or empty.
function createBlankLevel() {
  return {
    id: nextId(), name: 'Level 1', width: 40, height: 15, tileSize: 32,
    bgColor: state.themeConfig?.editorBg || '#008EFD',
    layers: [], entities: [], narrativeNodes: [], variables: {}, levelMusicId: null,
  };
}

function captureSnapshot() {
  // R42.1: Capture full serializable state including entities, narrativeNodes, variables
  return JSON.stringify({
    project: cloneProjectForSerialization(state.project),
    hudConfig: state.project.hudConfig,
    sounds: state.sounds,
    midiFiles: state.midiFiles.map(m => {
      const isAudio = m?.type === 'audio' || m?.kind === 'audio' || !!m?.mimeType;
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
        volume: isAudio ? Number(m.volume ?? 1) : undefined,
        tracks: m.tracks || [],
        bytes: !isAudio && m.midi ? Array.from(m.midi.toArray()) : null,
        data: isAudio && (Array.isArray(m.data) || typeof m.data === 'string') ? m.data : null
      };
    }),
    tileFlags: state.tileFlags,
    tileAnimations: state.tileAnimations,
    tileAnimSpeed: state.tileAnimSpeed,
    fxAnimations: state.fxAnimations,
    entityFxDefaults: state.entityFxDefaults,
    terrainSets: state.terrainSets,
    themeConfig: state.themeConfig,
    characterConfigs: state.characterConfigs,
    enemyBehaviors: state.enemyBehaviors,
    startScreenConfig: state.startScreenConfig,
    attractModeData: state.attractModeData,
    overworld: cloneDocumentForSerialization(state.overworld),
    // R42.1: Include map-level collections in full snapshot
    entities: state.map.entities,
    narrativeNodes: state.map.narrativeNodes,
    variables: state.map.variables
  });
}

async function restoreSnapshot(/** @type {any} */ json) {
  const data = JSON.parse(json);
  state.project = data.project || state.project;
  state.project.recordings ||= [];
  state.project.rescaleMode = state.project.rescaleMode === 'bicubic' ? 'bicubic' : 'nearest';
  state.project.exportZoom = normalizeExportZoom(state.project.exportZoom);
  buildTileIdIndex();
  state.project.levels = (state.project.levels || []).map(level => normalizeDocument(level, 'level'));
  state.project.levels.forEach(level => (level.layers || []).forEach(ensureTypedLayer));
  state.project.activeLevelId ||= state.project.levels[0]?.id || null;
  const legacyRecording = data.attractModeData || data.project?.attractModeData;
  if (!state.project.recordings.length && Array.isArray(legacyRecording) && legacyRecording.length) {
    state.project.recordings.push({
      id: nextId(),
      name: 'Legacy Recording',
      levelId: state.project.activeLevelId,
      events: cloneValue(legacyRecording),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  }
  state.sounds = data.sounds;
  state.project.soundNames = mergeSoundNames(state.project.soundNames, state.sounds);
  state.tileFlags = data.tileFlags;
  state.tileAnimations = data.tileAnimations;
  state.tileAnimSpeed = data.tileAnimSpeed;
  state.fxAnimations = data.fxAnimations || state.fxAnimations || {};
  state.entityFxDefaults = mergeEntityFxDefaults(data.entityFxDefaults);
  state.terrainSets = data.terrainSets || [];
  state.themeConfig = data.themeConfig || state.themeConfig;
  state.characterConfigs = data.characterConfigs || {};
  state.enemyBehaviors = data.enemyBehaviors || {};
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
  state.attractModeData = legacyRecording || null;
  state.overworld = normalizeDocument(data.overworld || state.overworld, 'overworld');
  // R42.2: Restore entities, narrativeNodes, variables from snapshot
  if (data.entities) state.map.entities = data.entities;
  if (data.narrativeNodes) state.map.narrativeNodes = data.narrativeNodes;
  if (data.variables) state.map.variables = data.variables;
  
  // Re-establish the active level pointer
  const activeId = state.project.activeLevelId || (state.project.levels[0] ? state.project.levels[0].id : null);
  if (activeId) {
    const level = state.project.levels.find(l => l.id === activeId);
    if (level) state.map = level;
  }
  state.map = state.project.levels.find(level => level.id === activeId) || state.map;
  repairProjectReferences();

  // Restore MIDI and imported audio data.
  const { Midi } = await importWithRetry('@tonejs/midi', { label: 'MIDI parser' });
  state.midiFiles = (data.midiFiles || []).flatMap((/** @type {any} */ m) => {
    const isAudio = m?.type === 'audio' || m?.kind === 'audio' || !!m?.mimeType;
    if (isAudio) {
      return [{
        id: m.id,
        name: m.name,
        type: 'audio',
        mimeType: m.mimeType || 'audio/mpeg',
        prepackaged: !!m.prepackaged,
        assetPath: m.assetPath || undefined,
        pack: m.pack || undefined,
        license: m.license || undefined,
        loop: m.loop !== false,
        volume: Number(m.volume ?? 1),
        data: m.data || m.bytes || [],
        tracks: []
      }];
    }
    return [{
      id: m.id, name: m.name, tracks: m.tracks || [],
      midi: m.bytes ? new Midi(new Uint8Array(m.bytes).buffer) : null
    }];
  });

  // Force full sync to UI and worker
  events.emit('map-changed');
  events.emit('zoom-changed');
}

export { capturePartialSnapshot, captureSnapshot, createBlankLevel, pickMapSettings, restorePartialSnapshot };
