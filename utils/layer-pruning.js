// PR34.13: empty-layer pruning for the preview and export payloads only.
// The project keeps every layer; this module returns a new payload with the
// unused layers removed. It is pure (no DOM, no state) so Node tests can use it.
//
// A layer is removed only when ALL of these hold:
//   - it has no non-zero cell and no entity whose layerId is the layer's id;
//   - no custom script mentions its id or name (case-insensitive);
//   - it is not the document's first layer. The engine's getTile(name) falls
//     back to layers[0], so removing layer 0 would change which tiles it reads.
// If any script reads layers by index (layers[...]), nothing is pruned, because
// removing a layer would shift the indices that script depends on.

function collectScriptText(/** @type {any} */ mapData) {
  /** @type {any[]} */
  const sources = [];
  const addFrom = (/** @type {any} */ doc) => {
    for (const entry of [...(doc?.entities || []), ...(doc?.narrativeNodes || []), ...(doc?.nodes || [])]) {
      if (typeof entry?.script === 'string' && entry.script.trim()) sources.push(entry.script);
    }
  };
  for (const level of mapData?.project?.levels || []) addFrom(level);
  addFrom(mapData);
  addFrom(mapData?.overworld);
  return sources;
}

function hasCellContent(/** @type {any} */ layer) {
  const data = layer?.data;
  if (!data) return false;
  if (ArrayBuffer.isView(data)) {
    const cells = /** @type {any} */ (data);
    for (let i = 0; i < cells.length; i++) if (cells[i]) return true;
    return false;
  }
  if (Array.isArray(data)) {
    for (const row of data) {
      if (!Array.isArray(row)) continue;
      for (const cell of row) if (cell) return true;
    }
  }
  return false;
}

function isLayerReferenced(/** @type {any} */ layer, /** @type {any} */ scriptsLower) {
  const keys = [layer.id, layer.name]
    .filter(value => value !== undefined && value !== null && String(value).trim() !== '')
    .map(value => String(value).toLowerCase());
  return keys.some(key => scriptsLower.some((/** @type {any} */ script) => script.includes(key)));
}

function pruneDocument(/** @type {any} */ doc, /** @type {any} */ scriptsLower, /** @type {any} */ scriptsUseIndex) {
  if (!doc || !Array.isArray(doc.layers) || doc.layers.length === 0) return doc;
  if (scriptsUseIndex) return doc;
  const entities = doc.entities || [];
  const layers = doc.layers.filter((/** @type {any} */ layer, /** @type {any} */ index) => {
    if (index === 0) return true;
    if (entities.some((/** @type {any} */ entity) => entity?.layerId === layer.id)) return true;
    if (hasCellContent(layer)) return true;
    return isLayerReferenced(layer, scriptsLower);
  });
  if (layers.length === doc.layers.length) return doc;
  return { ...doc, layers };
}

/**
 * Returns a copy of a serialized map payload with empty, unreferenced layers
 * removed from every level and from the overworld. The input is not mutated.
 * @param {object} mapData - Output of serializeMap().
 * @returns {{ mapData: object, removed: number }}
 */
export function pruneEmptyLayers(/** @type {any} */ mapData) {
  if (!mapData) return { mapData, removed: 0 };
  const scripts = collectScriptText(mapData);
  const scriptsLower = scripts.map(script => script.toLowerCase());
  const scriptsUseIndex = scripts.some(script => /\blayers\s*\[/.test(script));
  let removed = 0;
  const countingPrune = (/** @type {any} */ doc) => {
    const pruned = pruneDocument(doc, scriptsLower, scriptsUseIndex);
    if (pruned !== doc) removed += doc.layers.length - pruned.layers.length;
    return pruned;
  };
  const project = mapData.project
    ? { ...mapData.project, levels: (mapData.project.levels || []).map(countingPrune) }
    : mapData.project;
  const overworld = mapData.overworld ? countingPrune(mapData.overworld) : mapData.overworld;
  // Serialized payloads also carry the active level at the root. Lua and
  // legacy consumers read that copy rather than project.levels.
  const root = pruneDocument(mapData, scriptsLower, scriptsUseIndex);
  const duplicatesLevel = (mapData.project?.levels || []).some((/** @type {any} */ level) =>
    level.id && level.id === (mapData.id || mapData.project?.activeLevelId));
  if (root !== mapData && !duplicatesLevel) removed += mapData.layers.length - root.layers.length;
  return { mapData: { ...root, project, overworld }, removed };
}
