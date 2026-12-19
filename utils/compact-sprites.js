// PR35.4: shared, validated normalizer for compact `sprites:` manifest entries.
// Coordinates and sizes must be finite and non-negative; anything else falls back to the
// sheet default (or 0) instead of leaking NaN or a negative crop into the tile registry.

/** @param {unknown} value @param {number} fallback */
export function finiteNonNegative(value, fallback = 0) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Offsets may be negative or fractional; only non-finite values fall back to 0. @param {unknown} value */
export function finiteSigned(value) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

/**
 * Normalize the numeric crop and animation fields of one compact entry.
 * Returns null for entries that are not objects, so callers can skip them.
 * @param {any} entry
 * @param {{ sheetWidth?: number, sheetHeight?: number, tileW: number, tileH: number }} defaults
 */
export function normalizeCompactSpriteFields(entry, { tileW, tileH }) {
  if (!entry || typeof entry !== 'object') return null;
  const width = finiteNonNegative(entry.width, 0) || tileW;
  const height = finiteNonNegative(entry.height, 0) || tileH;
  return {
    sx: finiteNonNegative(entry.x, 0),
    sy: finiteNonNegative(entry.y, 0),
    sw: width,
    sh: height,
    frame: finiteNonNegative(entry.frame, 0) || 1,
    fxFrame: finiteNonNegative(entry.fxFrame, 0) || finiteNonNegative(entry.frame, 0) || 1,
    fxSpeed: finiteNonNegative(entry.fxSpeed, 0) || 10,
    fxOffsetX: finiteSigned(entry.fxOffsetX),
    fxOffsetY: finiteSigned(entry.fxOffsetY),
    fxSourceTileSize: finiteNonNegative(entry.fxSourceTileSize, 0) || null,
    animationSpeed: finiteNonNegative(entry.animationSpeed, 0) || null,
  };
}
