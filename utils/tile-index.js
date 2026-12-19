// Shared tile lookup and usage counting (PR29.2).
//
// Both helpers are pure: they take the data they read as arguments, so the
// Overworld canvas, the palette, the status bar, and tests can share them
// without importing editor state.

/** @type {WeakMap<object, { slots: Map<string | number, number>, length: number }>} */
const indexCache = new WeakMap();

/**
 * Find a tile by ID in a sprite's tile list. Equivalent to
 * `tiles.find(tile => tile.id === id)` (first match wins), but uses a cached
 * ID-to-slot map so per-cell draw loops avoid a linear scan.
 */
/**
 * @param {any[] | null | undefined} tiles
 * @param {string | number | null | undefined} id
 * @returns {any}
 */
export function findTileById(tiles, id) {
  if (!Array.isArray(tiles) || id == null || id === '') return undefined;
  let entry = indexCache.get(tiles);
  if (!entry) {
    entry = { slots: new Map(), length: -1 };
    indexCache.set(tiles, entry);
  }
  let slot = entry.slots.get(id);
  if (slot !== undefined && tiles[slot]?.id === id) return tiles[slot];
  if (entry.length !== tiles.length) {
    // The list changed shape: rebuild, keeping the first occurrence of each ID.
    entry.slots.clear();
    for (let i = 0; i < tiles.length; i++) {
      const tileId = tiles[i]?.id;
      if (tileId !== undefined && !entry.slots.has(tileId)) entry.slots.set(tileId, i);
    }
    entry.length = tiles.length;
    slot = entry.slots.get(id);
    if (slot !== undefined) return tiles[slot];
  }
  // Same length but a miss or a replaced slot: fall back to the exact scan.
  return tiles.find(tile => tile?.id === id);
}

/** @type {WeakMap<object, { revision: number, layers: unknown, counts: Record<string, number> }>} */
const usageCache = new WeakMap();

/**
 * Count how many cells use each tile ID across the tile layers of a document.
 *
 * `resolveTileId(index)` maps a palette index stored in a typed layer to a tile
 * ID; array layers already store tile IDs and are counted as-is. Results are cached
 * per document and per `revision`; callers bump the revision after any
 * committed or restored change, so repeated renders reuse one scan.
 */
/**
 * @param {{ width?: number, height?: number, layers?: Array<{ type?: string, data?: any } | null> } | null | undefined} document
 * @param {{ revision?: number, resolveTileId?: (value: any) => string | null | undefined }} [options]
 * @returns {Record<string, number>}
 */
export function countTileUsage(document, { revision = 0, resolveTileId = index => index } = {}) {
  if (!document || typeof document !== 'object') return {};
  const cached = usageCache.get(document);
  if (cached && cached.revision === revision && cached.layers === document.layers) return cached.counts;

  const counts = /** @type {Record<string, number>} */ ({});
  const width = Math.max(0, Number(document.width) || 0);
  const height = Math.max(0, Number(document.height) || 0);
  const cellCount = width * height;
  for (const layer of document.layers || []) {
    if (layer?.type !== 'tile' || !layer.data) continue;
    if (ArrayBuffer.isView(layer.data)) {
      // Count raw values first, then resolve each distinct value once.
      const raw = new Map();
      const typed = /** @type {ArrayLike<number>} */ (/** @type {unknown} */ (layer.data));
      const limit = Math.min(cellCount, typed.length);
      for (let i = 0; i < limit; i++) {
        const value = typed[i];
        if (value) raw.set(value, (raw.get(value) || 0) + 1);
      }
      for (const [value, n] of raw) {
        const tileId = resolveTileId(value);
        if (tileId) counts[tileId] = (counts[tileId] || 0) + n;
      }
    } else {
      for (let ty = 0; ty < height; ty++) {
        const row = layer.data[ty];
        if (!row) continue;
        for (let tx = 0; tx < width; tx++) {
          const tileId = row[tx];
          if (tileId) counts[tileId] = (counts[tileId] || 0) + 1;
        }
      }
    }
  }
  usageCache.set(document, { revision, layers: document.layers, counts });
  return counts;
}
