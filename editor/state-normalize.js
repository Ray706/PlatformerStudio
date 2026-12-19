// PR58.6: document normalization, remapping and validation. Moved out of editor/state.js unchanged.
import { validateDirector } from '../utils/director.js';
import { DEFAULT_DOCUMENT_NAME, DEFAULT_FALLBACK_LAYER, DEFAULT_TILE_SIZE, DOCUMENT_SCHEMA, LEGACY_LAYER_TYPE_ALIASES, assertDocumentBudget, documentDimensions, repairLayerScalars, validateDocumentSchema } from '../utils/document-schema.js';
import { analyzeGraph } from '../utils/overworld-graph.js';
import { ensureTypedLayer, getTileIndex, nextId, repairProjectReferences, state } from './state.js';

/** @returns {any} */
function cloneValue(/** @type {any} */ value) {
  if (value instanceof Int32Array) return new Int32Array(value);
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (Array.isArray(value)) return value.map(cloneValue);
  if (value && typeof value === 'object') {
    /** @type {Record<string, any>} */
    const result = {};
    for (const [key, child] of Object.entries(value)) result[key] = cloneValue(child);
    return result;
  }
  return value;
}

/**
 * Normalize a document's rectangular layer invariant. This is shared by
 * regular levels and the overworld so imports, templates, resize, and undo
 * cannot leave ragged or zero-width grids behind.
 *
 * @typedef {Object} EditorDocument
 * @property {string} id
 * @property {'level'|'overworld'} kind
 * @property {string} name
 * @property {number} width
 * @property {number} height
 * @property {number} tileSize
 * @property {Array<Object>} layers
 * @property {Array<Object>} entities
 * @property {Array<Object>} nodes
 * @property {Object} variables
 * @property {Object} editor
 */
export function normalizeLayer(/** @type {any} */ layer, /** @type {any} */ width, /** @type {any} */ height, { typed = false } = {}) {
  assertDocumentBudget(width, height);
  const next = { ...layer };
  if (Object.hasOwn(LEGACY_LAYER_TYPE_ALIASES, next.type)) next.type = LEGACY_LAYER_TYPE_ALIASES[next.type];
  if (next.type === 'tile') {
    const source = next.data;
    if (typed || source instanceof Int32Array) {
      const data = new Int32Array(Math.max(0, width * height));
      if (source instanceof Int32Array) {
        data.set(source.subarray(0, data.length));
      } else if (Array.isArray(source)) {
        for (let y = 0; y < height; y++) {
          const row = Array.isArray(source[y]) ? source[y] : [];
          for (let x = 0; x < width; x++) data[y * width + x] = getTileIndex(row[x]);
        }
      }
      next.data = data;
    } else {
      const data = Array.from({ length: height }, (_, y) => {
        const row = Array.isArray(source?.[y]) ? source[y] : [];
        return Array.from({ length: width }, (_, x) => row[x] || null);
      });
      next.data = data;
    }
  } else {
    const source = Array.isArray(next.data) ? next.data : [];
    next.data = Array.from({ length: height }, (_, y) => {
      const row = Array.isArray(source[y]) ? source[y] : [];
      return Array.from({ length: width }, (_, x) => row[x] ?? null);
    });
  }
  next.id ||= nextId();
  // PR58.2: every scalar field with a LAYER_SCHEMA default is repaired by one
  // shared rule (repairLayerScalars), which validateDocumentSchema also follows.
  Object.assign(next, repairLayerScalars(next));
  return next;
}

/** @returns {any} */
export function normalizeDocument(/** @type {any} */ document, kind = 'level') {
  const source = document || {};
  // Sizes are clamped, not rejected: an oversized document still loads, and
  // validateDocumentSchema reports dimension-too-large as a warning.
  const { width, height } = documentDimensions(source, kind);
  assertDocumentBudget(width, height, Array.isArray(source.layers) ? source.layers.length : 0);
  /** @type {any} */
  const normalized = {
    id: source.id || nextId(),
    kind,
    name: source.name || DEFAULT_DOCUMENT_NAME[kind === 'overworld' ? 'overworld' : 'level'],
    width,
    height,
    tileSize: Math.max(1, Number.parseInt(source.tileSize, 10) || DEFAULT_TILE_SIZE[kind === 'overworld' ? 'overworld' : 'level']),
    bgColor: source.bgColor || DOCUMENT_SCHEMA.level.bgColor.default,
    layers: (Array.isArray(source.layers) ? source.layers : []).map((/** @type {any} */ layer) => normalizeLayer(layer, width, height, {
      typed: kind === 'overworld' || layer?.data instanceof Int32Array
    })),
    entities: Array.isArray(source.entities) ? cloneValue(source.entities) : [],
    nodes: Array.isArray(source.nodes) ? cloneValue(source.nodes) : [],
    narrativeNodes: Array.isArray(source.narrativeNodes) ? cloneValue(source.narrativeNodes) : [],
    variables: source.variables && typeof source.variables === 'object' && !Array.isArray(source.variables) ? cloneValue(source.variables) : {},
    selection: source.selection || null,
    editor: {
      activeLayerId: source.editor?.activeLayerId || null,
      zoom: Number.isFinite(source.editor?.zoom) ? source.editor.zoom : 1,
      panX: Number.isFinite(source.editor?.panX) ? source.editor.panX : 0,
      panY: Number.isFinite(source.editor?.panY) ? source.editor.panY : 0
    }
  };
  if (kind === 'overworld') {
    normalized.enabled = !!source.enabled;
    normalized.tileset = source.tileset || DOCUMENT_SCHEMA.overworld.tileset.default;
    normalized.connections = Array.isArray(source.connections) ? cloneValue(source.connections) : [];
    normalized.prefabs = Array.isArray(source.prefabs) ? cloneValue(source.prefabs) : [];
    normalized.playerNodeId = source.playerNodeId || null;
  } else {
    normalized.levelMusicId = source.levelMusicId || null;
    normalized.cutsceneRecordingId = source.cutsceneRecordingId || null;
    if (source.director) normalized.director = cloneValue(validateDirector(source.director));
  }
  const entityLayer = normalized.layers.find((/** @type {any} */ layer) => layer.type === 'entity');
  const decorationLayer = normalized.layers.find((/** @type {any} */ layer) => layer.type === 'decoration');
  normalized.entities = normalized.entities.map((/** @type {any} */ entity) => {
    // Conveyor 1 pieces are drawn vertically flipped. Entities placed before
    // the flag existed have no stored flag, so backfill it on load.
    const isConveyor1 = entity.subtype === 'conveyor' &&
      entity.props?.kenneyPixelPlatformerConveyorSet === 1 &&
      !('kenneyPixelPlatformerFlipY' in (entity.props || {}));
    if (isConveyor1) return { ...entity, props: { ...entity.props, kenneyPixelPlatformerFlipY: true } };
    // Chain blocks saved before the Pixel Platformer chain and Kenney 16x16
    // spikes existed still carry the old rope tile and no spike tile.
    if (entity.subtype === 'chain_block') {
      const props = entity.props || {};
      /** @type {Record<string, any>} */
      const backfill = {};
      if (!props.kenney16ChainSpikeTileId) backfill.kenney16ChainSpikeTileId = 'spikes-tall';
      if (props.kenney16ChainTileId === 'rope-middle' || props.kenney16ChainTileId === 'kenney-pixel-platformer-16:Chain-Vert-Middle') {
        backfill.kenney16ChainTileId = 'Kenney-16x16-Addendum-Chain-Middle';
      }
      // Left/right chains use the horizontal chain tile; keep placed ones in step.
      if ((props.dropDirection === 'left' || props.dropDirection === 'right') && props.kenney16ChainTileId === 'Kenney-16x16-Addendum-Chain-Middle') {
        backfill.kenney16ChainTileId = 'Kenney-16x16-Addendum-Chain-Middle-Horizontal';
      }
      if (Object.keys(backfill).length) return { ...entity, props: { ...props, ...backfill } };
    }
    return entity;
  }).map((/** @type {any} */ entity) => ({
    ...entity,
    // Legacy entities had no layer reference, and entities whose layer was
    // deleted point at nothing. Keep them visible on the appropriate default
    // layer while new placements remain layer-specific.
    layerId: (entity.layerId && normalized.layers.some((/** @type {any} */ layer) => layer.id === entity.layerId) && entity.layerId) ||
      (entity.type === 'decoration'
        ? (decorationLayer?.id || entityLayer?.id || null)
        : (entityLayer?.id || null))
  }));
  if (!normalized.layers.length) {
    normalized.layers.push(normalizeLayer({
      id: nextId(), name: DEFAULT_FALLBACK_LAYER[kind === 'overworld' ? 'overworld' : 'level'].name,
      type: 'tile', solid: DEFAULT_FALLBACK_LAYER[kind === 'overworld' ? 'overworld' : 'level'].solid
    }, width, height, { typed: kind === 'overworld' }));
  }
  if (!normalized.editor.activeLayerId || !normalized.layers.some((/** @type {any} */ l) => l.id === normalized.editor.activeLayerId)) {
    normalized.editor.activeLayerId = normalized.layers[0].id;
  }
  return normalized;
}

function normalizeProjectDocumentsUnchecked() {
  state.project.levels = (state.project.levels || []).map(level => normalizeDocument(level, 'level'));
  state.project.levels.forEach(level => (level.layers || []).forEach(ensureTypedLayer));
  state.overworld = normalizeDocument(state.overworld, 'overworld');
  state.project.activeLevelId ||= state.project.levels[0]?.id || null;
  const active = state.project.levels.find(level => level.id === state.project.activeLevelId);
  if (active) state.map = active;
  repairProjectReferences();
}

/**
 * Remap all IDs in an imported project and its references. This is deliberately
 * explicit instead of relying on random UUIDs: importing the same file twice
 * must never reuse node, layer, entity, prefab, or connection references.
 */
// Gives every imported id a fresh id. F27.6: when one import reuses an old id on two
// objects, the first occurrence keeps the mapped id that references point to, and each later
// occurrence gets its own fresh id. Without this the two objects would share one new id.
export function remapImportedIds(/** @type {any} */ data) {
  const next = cloneValue(data);
  const ids = new Map();
  const collect = (/** @type {any} */ value) => {
    if (!value || typeof value !== 'object') return;
    if (value.id && typeof value.id === 'string' && !ids.has(value.id)) ids.set(value.id, nextId());
    for (const child of Object.values(value)) collect(child);
  };
  collect(next.project);
  collect(next.overworld);
  collect(next.prefabs);
  const occurrences = new Map();
  /** @type {(value: any, key?: string) => any} */
  const remap = (value, key = '') => {
    if (!value || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(item => remap(item, key));
    if (typeof value.id === 'string' && ids.has(value.id)) {
      const seen = occurrences.get(value.id) || 0;
      occurrences.set(value.id, seen + 1);
      value.id = seen === 0 ? ids.get(value.id) : nextId();
    }
    for (const [field, child] of Object.entries(value)) {
      if (field === 'id') continue;
      if (typeof child === 'string' && /(?:Id|from|to|target|source|pair|return|start|node|level|warp|next)/i.test(field) && ids.has(child)) value[field] = ids.get(child);
      else if (child && typeof child === 'object') remap(child, field);
    }
    return value;
  };
  return remap(next);
}

function repairProjectReferencesUnchecked() {
  state.project.recordings ||= [];
  const levelIds = new Set((state.project.levels || []).map(level => level.id));
  const recordingIds = new Set((state.project.recordings || []).map(recording => recording.id));
  if (!levelIds.has(state.project.activeLevelId)) {
    state.project.activeLevelId = state.project.levels[0]?.id || null;
  }
  const fallbackLevelId = state.project.activeLevelId;
  const activeLevel = state.project.levels.find(level => level.id === state.project.activeLevelId);
  if (activeLevel) state.map = activeLevel;
  state.project.recordings = (state.project.recordings || []).map(recording => ({
    ...recording,
    levelId: recording.levelId === null || recording.levelId === ''
      ? null
      : recording.levelId && levelIds.has(recording.levelId)
        ? recording.levelId
        : fallbackLevelId
  }));
  state.startScreenConfig = {
    ...state.startScreenConfig,
    titleImageDataUrl: state.startScreenConfig?.titleImageDataUrl || null,
    titleImageName: state.startScreenConfig?.titleImageName || null,
    startLevelId: state.startScreenConfig?.startLevelId && levelIds.has(state.startScreenConfig.startLevelId)
      ? state.startScreenConfig.startLevelId
      : fallbackLevelId,
    recordingId: recordingIds.has(state.startScreenConfig?.recordingId)
      ? state.startScreenConfig.recordingId
      : null
  };
  // Recording assignments are independent of the level that uses them.
  for (const level of state.project.levels || []) {
    const cutscene = (state.project.recordings || []).find(recording => recording.id === level.cutsceneRecordingId);
    if (level.cutsceneRecordingId && !cutscene) {
      level.cutsceneRecordingId = null;
    }
  }
  const nodeIds = new Set((state.overworld?.nodes || []).map(node => node.id));
  if (state.overworld) {
    state.overworld.nodes = (state.overworld.nodes || []).map(node => ({
      ...node,
      levelId: node.levelId && levelIds.has(node.levelId) ? node.levelId : '',
      locked: node.levelId && !levelIds.has(node.levelId) ? true : node.locked !== false
    }));
    state.overworld.connections = (state.overworld.connections || []).filter(connection =>
      nodeIds.has(connection.from) && nodeIds.has(connection.to) && connection.from !== connection.to
    );
    if (state.overworld.playerNodeId && !nodeIds.has(state.overworld.playerNodeId)) state.overworld.playerNodeId = null;
  }
  for (const level of state.project.levels || []) {
    for (const entity of level.entities || []) {
      for (const key of ['levelId', 'nextMapId', 'warpLevelId']) {
        if (entity.props?.[key] && !levelIds.has(entity.props[key])) entity.props[key] = '';
      }
      for (const key of ['pairedEntityId', 'pairId']) {
        if (entity.props?.[key] && !level.entities.some((/** @type {any} */ candidate) => candidate.id === entity.props[key])) entity.props[key] = '';
      }
    }
  }
}

export function validateOverworld(document = state.overworld) {
  const issues = [];
  const nodes = document?.nodes || [];
  const connections = document?.connections || [];
  const levelIds = new Set((state.project.levels || []).map(level => level.id));
  const nodeIds = new Set();
  for (const node of nodes) {
    if (!node.id || nodeIds.has(node.id)) issues.push({ severity: 'error', code: 'duplicate-node-id', node });
    nodeIds.add(node.id);
    if (node.levelId && !levelIds.has(node.levelId)) {
      issues.push({ severity: 'error', code: 'missing-level', node });
    }
  }
  const edgeKeys = new Set();
  for (const edge of connections) {
    const key = `${edge.from}->${edge.to}`;
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) issues.push({ severity: 'error', code: 'missing-node-link', edge });
    if (edge.from === edge.to) issues.push({ severity: 'warning', code: 'self-link', edge });
    if (edgeKeys.has(key)) issues.push({ severity: 'warning', code: 'duplicate-link', edge });
    edgeKeys.add(key);
  }
  if (nodes.length && !document.playerNodeId) issues.push({ severity: 'warning', code: 'missing-start-node' });
  if (document.playerNodeId && !nodeIds.has(document.playerNodeId)) {
    issues.push({ severity: 'error', code: 'invalid-start-node' });
  }
  /** @type {Set<any>} */
  const reachable = new Set(document.playerNodeId ? [document.playerNodeId] : []);
  /** @type {any[]} */
  const queue = [...reachable];
  while (queue.length) {
    const current = queue.shift();
    for (const edge of connections.filter(item => item.from === current)) {
      if (!reachable.has(edge.to)) { reachable.add(edge.to); queue.push(edge.to); }
    }
  }
  for (const node of nodes) {
    if (document.playerNodeId && !reachable.has(node.id)) {
      issues.push({ severity: 'warning', code: 'unreachable-node', node });
    }
  }
  // OW27.14: orphaned levels and locked dead ends.
  issues.push(...analyzeGraph(document, { levelIds }));
  return issues;
}

/**
 * OW27.1: the shared document validator. Level maps and overworlds pass the same
 * declarative schema (utils/document-schema.js); the overworld adds graph checks.
 */
export function validateDocumentShape(/** @type {any} */ document, kind = 'level') {
  const issues = /** @type {any[]} */ (validateDocumentSchema(document, kind));
  if (kind === 'overworld' && document) issues.push(...validateOverworld(document));
  return issues;
}

export { cloneValue, normalizeProjectDocumentsUnchecked, repairProjectReferencesUnchecked };
