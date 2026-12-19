// OW27.1: one declarative schema for every document kind ("level" and
// "overworld") and for their layers. The regular map and the overworld are both
// documents; they are checked by the same validator, and only the fields that
// differ are listed per kind. A field spec is:
//   { type, required?, code?, values? }
// - type: string | nullableString | boolean | number | positiveInt | array | object
//         | enum | tileGrid (tile layer cells, rectangular or typed)
// - required: the field must exist, and a wrong or missing value is an error.
//   Anything else (wrong type, unknown enum value) is a warning that
//   normalization repairs.
// - An absent optional field is not an issue: normalizeDocument fills it in.
// - `code` names the issue; it defaults to missing-field / invalid-field-type.
// Pure module: no state, no DOM, so it runs in Node tests and in the editor.

// Every layer type the editor creates and normalizes. `mask` is created by editor/layers.js
// and composited by the render worker (PR57.2 / R20-02).
export const LAYER_TYPES = Object.freeze(['tile', 'mask', 'entity', 'decoration']);
// Legacy saves used "entities" for entity layers; normalizeLayer() rewrites it
// through this map, so both names stay valid in the schema.
export const LEGACY_LAYER_TYPE_ALIASES = /** @type {Record<string, string>} */ (Object.freeze({ entities: 'entity' }));
const LEGACY_LAYER_TYPES = Object.freeze(Object.keys(LEGACY_LAYER_TYPE_ALIASES));
export const PLACEMENT_MODES = Object.freeze(['grid', 'row', 'column', 'freeform']);

// Largest width or height a document may have. Editing, saving and loading all
// allocate width*height cells per layer, so an unchecked size can exhaust memory.
// Bundled projects are at most 40 tiles per side.
export const MAX_DOCUMENT_DIMENSION = 20480;
// Provisional safety ceiling: 4M slots ~= 16 MiB of Int32 cells or 32 MiB
// of array references, before history and object overhead. This admits the
// 2048x256x7 benchmark while refusing multi-gigabyte grids before allocation.
// This is an allocation limit, not a guarantee of responsiveness on every phone.
export const MAX_DOCUMENT_CELLS = 4_194_304;
/**
 * @param {number} width
 * @param {number} height
 * @param {number} [layerCount]
 */
export function isWithinDocumentBudget(width, height, layerCount = 1) {
  return isValidDocumentSize(width, height) && Number.isSafeInteger(layerCount) &&
    layerCount >= 0 && width * height * Math.max(1, layerCount) <= MAX_DOCUMENT_CELLS;
}

/**
 * @param {number} width
 * @param {number} height
 * @param {number} [layerCount]
 */
export function assertDocumentBudget(width, height, layerCount = 1) {
  if (!isWithinDocumentBudget(width, height, layerCount)) {
    throw new RangeError(`Map exceeds the allocation limit: ${MAX_DOCUMENT_CELLS.toLocaleString('en-US')} total cells, ${MAX_DOCUMENT_DIMENSION} tiles per side.`);
  }
}

// PR35.2: budgets that apply to the whole project, not one document. A project
// keeps every level and the overworld in memory at once, so the per-document
// limit alone lets a project with many levels exhaust memory.
export const MAX_PROJECT_DOCUMENTS = 256;
export const MAX_PROJECT_CELLS = 4 * MAX_DOCUMENT_CELLS;
// Tile sizes are pixels per tile; anything above this is refused before any
// atlas, chunk or preview bitmap is sized from it.
export const MAX_TILE_SIZE = 256;

// documents: iterable of { width, height, layerCount }. Throws RangeError naming
// the budget that failed; never allocates.
/** @param {any} documents */
export function assertProjectBudget(documents) {
  let count = 0;
  let cells = 0;
  for (const doc of documents) {
    count++;
    if (count > MAX_PROJECT_DOCUMENTS) {
      throw new RangeError(`Project exceeds the document limit: ${MAX_PROJECT_DOCUMENTS} levels and overworld in total.`);
    }
    const layerCount = doc?.layerCount ?? 1;
    assertDocumentBudget(doc?.width, doc?.height, layerCount);
    cells += doc.width * doc.height * Math.max(1, layerCount);
    if (cells > MAX_PROJECT_CELLS) {
      throw new RangeError(`Project exceeds the allocation limit: ${MAX_PROJECT_CELLS.toLocaleString('en-US')} total cells across all levels and the overworld.`);
    }
  }
}

/** @param {any} documents */
export function isWithinProjectBudget(documents) {
  try {
    assertProjectBudget(documents);
    return true;
  } catch {
    return false;
  }
}

/** @param {number} tileSize */
export function assertTileSizeBudget(tileSize) {
  if (Number.isFinite(tileSize) && tileSize > MAX_TILE_SIZE) {
    throw new RangeError(`Tile size exceeds the limit of ${MAX_TILE_SIZE} pixels.`);
  }
}

// PR35.2: sprite sheets are decoded as RGBA, so each side and the summed pixel count
// of all sheets in a project are capped. Checked after decode, before any state changes.
export const MAX_SPRITE_SIDE = 8192;
export const MAX_SPRITE_TOTAL_PIXELS = 32 * 1024 * 1024;

/** @param {any[]} [sprites] */
export function assertSpriteBudget(sprites = []) {
  let total = 0;
  for (const sprite of sprites) {
    const width = Number(sprite?.img?.width) || 0;
    const height = Number(sprite?.img?.height) || 0;
    if (width > MAX_SPRITE_SIDE || height > MAX_SPRITE_SIDE) {
      throw new RangeError(`Sprite sheet "${sprite.name ?? sprite.id ?? ''}" exceeds the ${MAX_SPRITE_SIDE}px side limit.`);
    }
    total += width * height;
  }
  if (total > MAX_SPRITE_TOTAL_PIXELS) {
    throw new RangeError(`Sprite sheets exceed the limit of ${MAX_SPRITE_TOTAL_PIXELS} total pixels.`);
  }
}

// PR35.2: export atlases hold every distinct tile used by the project. The total pixel area is
// capped before any tile bitmap or atlas canvas is allocated.
export const MAX_ATLAS_TOTAL_PIXELS = 32 * 1024 * 1024;

/** @param {any[]} [tiles] */
export function assertAtlasBudget(tiles = []) {
  let total = 0;
  for (const tile of tiles) {
    total += Math.max(0, Number(tile?.sw) || 0) * Math.max(0, Number(tile?.sh) || 0);
  }
  if (total > MAX_ATLAS_TOTAL_PIXELS) {
    throw new RangeError(`Tiles used by the export exceed the atlas limit of ${MAX_ATLAS_TOTAL_PIXELS} total pixels.`);
  }
}

// Shared by load preflight and normalization; preflight never allocates a grid.
/**
 * @param {any} [source]
 * @param {string} [kind]
 */
export function documentDimensions(source = {}, kind = 'level') {
  /**
   * @param {any} value
   * @param {number} fallback
   */
  const clamp = (value, fallback) => Math.min(MAX_DOCUMENT_DIMENSION, Math.max(1, Number.parseInt(value, 10) || fallback));
  return {
    width: clamp(source?.width, kind === 'overworld' ? 30 : 40),
    height: clamp(source?.height, kind === 'overworld' ? 20 : 15)
  };
}
/**
 * @param {number} width
 * @param {number} height
 */
export function isValidDocumentSize(width, height) {
  return Number.isInteger(width) && Number.isInteger(height) &&
    width >= 1 && height >= 1 && width <= MAX_DOCUMENT_DIMENSION && height <= MAX_DOCUMENT_DIMENSION;
}

const COMMON_DOCUMENT_FIELDS = Object.freeze({
  // kind is the discriminator normalizeDocument stamps on every document.
  kind: { type: 'enum', values: ['level', 'overworld'] },
  id: { type: 'string' },
  name: { type: 'string' },
  width: { type: 'positiveInt', required: true, code: 'invalid-width' },
  height: { type: 'positiveInt', required: true, code: 'invalid-height' },
  tileSize: { type: 'positiveInt' },
  bgColor: { type: 'string', default: '#008EFD' },
  layers: { type: 'array' },
  entities: { type: 'array' },
  nodes: { type: 'array' },
  narrativeNodes: { type: 'array' },
  variables: { type: 'object' },
  editor: { type: 'object' }
});

export const DOCUMENT_SCHEMA = Object.freeze({
  level: Object.freeze({
    ...COMMON_DOCUMENT_FIELDS,
    levelMusicId: { type: 'nullableString' },
    cutsceneRecordingId: { type: 'nullableString' }
  }),
  overworld: Object.freeze({
    ...COMMON_DOCUMENT_FIELDS,
    enabled: { type: 'boolean' },
    tileset: { type: 'string', default: 'assets/tiles/spritesheet_mapPack.png' },
    connections: { type: 'array' },
    prefabs: { type: 'array' },
    playerNodeId: { type: 'nullableString' }
  })
});

// Tile size a document gets when its stored value is missing or invalid, per kind.
export const DEFAULT_TILE_SIZE = Object.freeze({ level: 32, overworld: 64 });
// Layer a document gets when it has no layers (PR34.10): name and solid flag per kind.
export const DEFAULT_FALLBACK_LAYER = Object.freeze({
  level: Object.freeze({ name: 'Background', solid: true }),
  overworld: Object.freeze({ name: 'Map', solid: false })
});
// Name a document gets when its stored name is missing (OW27.1).
export const DEFAULT_DOCUMENT_NAME = Object.freeze({ level: 'Untitled', overworld: 'Overworld' });

// PR34.10: the single source for repaired defaults. normalizeLayer and normalizeDocument
// read these fields instead of repeating the literals.
export const LAYER_SCHEMA = Object.freeze({
  id: { type: 'string', required: true, code: 'missing-layer-id' },
  name: { type: 'string', default: 'Layer' },
  type: { type: 'enum', values: [...LAYER_TYPES, ...LEGACY_LAYER_TYPES], code: 'unknown-layer-type' },
  visible: { type: 'boolean', default: true, coerce: 'not-false' },
  locked: { type: 'boolean', default: false },
  solid: { type: 'boolean', default: true, coerce: 'not-false' },
  opacity: { type: 'number', default: 1 },
  scrollSpeedX: { type: 'number', default: 1 },
  scrollSpeedY: { type: 'number', default: 1 },
  infiniteTilingX: { type: 'boolean', default: false },
  infiniteTilingY: { type: 'boolean', default: false },
  placementMode: { type: 'enum', values: PLACEMENT_MODES, default: 'grid' },
  // Tile grids are checked against the document size by tileGridIssue().
  data: { type: 'tileGrid' }
});

/**
 * PR58.2 / R21-02: repair one scalar layer field from its LAYER_SCHEMA spec.
 * A missing field takes the default. A present value is kept when it already
 * matches the spec type; otherwise it is coerced by the spec's rule:
 * 'not-false' (visible, solid) treats anything but false as true, and
 * booleans otherwise use !!. Numbers must be finite, enums must be members.
 * @param {any} value
 * @param {any} spec
 */
export function repairScalarField(value, spec) {
  switch (spec.type) {
    case 'boolean':
      if (value === undefined) return spec.default;
      return spec.coerce === 'not-false' ? value !== false : !!value;
    case 'number':
      return Number.isFinite(value) ? value : spec.default;
    case 'enum':
      return spec.values.includes(value) ? value : spec.default;
    case 'string':
      return value || spec.default;
    default:
      return value;
  }
}

/**
 * Repair every LAYER_SCHEMA field that declares a default. Fields without a
 * default (id, type, data) are left to their own normalizer.
 * @param {any} layer
 * @returns {Record<string, any>}
 */
export function repairLayerScalars(layer) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const [field, spec] of Object.entries(LAYER_SCHEMA)) {
    if (!('default' in spec)) continue;
    out[field] = repairScalarField(layer?.[field], spec);
  }
  return out;
}

// Entity records in document.entities. Every entity needs an id; a dangling
// layerId is repaired by normalizeDocument (moved to the default layer).
export const ENTITY_SCHEMA = Object.freeze({
  id: { type: 'string', required: true, code: 'missing-entity-id' },
  type: { type: 'string' },
  subtype: { type: 'string' },
  x: { type: 'number' },
  y: { type: 'number' },
  layerId: { type: 'nullableString' },
  props: { type: 'object' }
});

/**
 * @param {any} value
 * @param {any} spec
 */
function matchesType(value, spec) {
  switch (spec.type) {
    case 'string': return typeof value === 'string';
    case 'nullableString': return value === null || typeof value === 'string';
    case 'boolean': return typeof value === 'boolean';
    case 'number': return Number.isFinite(value);
    case 'positiveInt': return Number.isInteger(value) && value >= 1;
    case 'array': return Array.isArray(value);
    case 'object': return value !== null && typeof value === 'object' && !Array.isArray(value);
    case 'enum': return spec.values.includes(value);
    default: return true;
  }
}

/**
 * @param {any} layer
 * @param {number} width
 * @param {number} height
 */
function tileGridIssue(layer, width, height) {
  if (layer.data instanceof Int32Array) {
    return layer.data.length === Math.max(0, width * height) ? null : 'typed-layer-size';
  }
  const rect = Array.isArray(layer.data) && layer.data.length === height &&
    layer.data.every((/** @type {any} */ row) => Array.isArray(row) && row.length === width);
  return rect ? null : 'ragged-layer';
}

/**
 * Validate a document of the given kind against DOCUMENT_SCHEMA and LAYER_SCHEMA.
 * Returns issues shaped as { severity, code, field?, layer? }. Errors mean the
 * document cannot be used as-is; warnings mean normalization will repair it.
 * The overworld graph checks (links, start node) are not part of the schema and
 * are added by the caller.
 * @returns {Array<{ severity: string, code: string, field?: string, layer?: any, entity?: any }>}
 */
/**
 * @param {any} document
 * @param {string} [kind]
 */
export function validateDocumentSchema(document, kind = 'level') {
  const schema = /** @type {Record<string, any>} */ (DOCUMENT_SCHEMA)[kind];
  if (!schema) return [{ severity: 'error', code: 'unknown-document-kind', field: kind }];
  const issues = [];
  if (!document || typeof document !== 'object') {
    return [{ severity: 'error', code: 'invalid-width' }, { severity: 'error', code: 'invalid-height' }];
  }
  for (const [field, spec] of Object.entries(schema)) {
    const value = document[field];
    if (value === undefined) {
      if (spec.required) issues.push({ severity: 'error', code: spec.code || 'missing-field', field });
      continue;
    }
    if (!matchesType(value, spec)) {
      issues.push({ severity: spec.required ? 'error' : 'warning', code: spec.code || 'invalid-field-type', field });
    }
  }
  const width = Number(document.width);
  const height = Number(document.height);
  const dimensionsValid = Number.isInteger(width) && width >= 1 && Number.isInteger(height) && height >= 1;
  // Oversized dimensions are clamped by normalizeDocument, so this is a warning.
  if (dimensionsValid && !isValidDocumentSize(width, height)) {
    issues.push({ severity: 'warning', code: 'dimension-too-large', field: width > MAX_DOCUMENT_DIMENSION ? 'width' : 'height' });
  }
  if (dimensionsValid && width * height * Math.max(1, Array.isArray(document.layers) ? document.layers.length : 0) > MAX_DOCUMENT_CELLS) {
    issues.push({ severity: 'error', code: 'document-cell-budget', field: 'layers' });
  }
  for (const layer of Array.isArray(document.layers) ? document.layers : []) {
    if (!layer || typeof layer !== 'object') {
      issues.push({ severity: 'error', code: 'missing-layer-id', layer });
      continue;
    }
    for (const [field, spec] of /** @type {Array<[string, any]>} */ (Object.entries(LAYER_SCHEMA))) {
      if (field === 'data') continue;
      const value = layer[field];
      if (value === undefined) {
        if (spec.required) issues.push({ severity: 'error', code: spec.code || 'missing-field', field, layer });
        continue;
      }
      if (!matchesType(value, spec)) {
        issues.push({ severity: spec.required ? 'error' : 'warning', code: spec.code || 'invalid-field-type', field, layer });
      }
    }
    if (layer.type === 'tile' && dimensionsValid) {
      const code = tileGridIssue(layer, width, height);
      if (code) issues.push({ severity: 'warning', code, field: 'data', layer });
    }
  }
  const layerIds = new Set((Array.isArray(document.layers) ? document.layers : []).map((/** @type {any} */ layer) => layer?.id));
  for (const entity of Array.isArray(document.entities) ? document.entities : []) {
    if (!entity || typeof entity !== 'object') {
      issues.push({ severity: 'error', code: 'missing-entity-id', entity });
      continue;
    }
    for (const [field, spec] of /** @type {Array<[string, any]>} */ (Object.entries(ENTITY_SCHEMA))) {
      const value = entity[field];
      if (value === undefined) {
        if (spec.required) issues.push({ severity: 'error', code: spec.code || 'missing-field', field, entity });
        continue;
      }
      if (!matchesType(value, spec)) {
        issues.push({ severity: spec.required ? 'error' : 'warning', code: spec.code || 'invalid-field-type', field, entity });
      }
    }
    if (entity.layerId && layerIds.size && !layerIds.has(entity.layerId)) {
      issues.push({ severity: 'warning', code: 'dangling-entity-layer', field: 'layerId', entity });
    }
  }
  return issues;
}
