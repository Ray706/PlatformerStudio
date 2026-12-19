// PR34.14: device-aware size warning for large maps. Pure functions; callers
// read the window and pointer media query and pass them in, so Node tests can
// check the rules. The limits are provisional estimates, not measured device
// limits: tune them with real-device tests (see PR34.12 for the cell budget).
export const SMALL_DEVICE_LIMITS = Object.freeze({ cells: 4_000_000, canvasPixels: 16_777_216 });
export const LARGE_DEVICE_LIMITS = Object.freeze({ cells: 16_000_000, canvasPixels: 67_108_864 });
// Narrow viewports and touch-first pointers (phones and tablets, including iOS)
// use the small limits.
export const SMALL_SCREEN_WIDTH = 900;

export function deviceTier({ viewportWidth = 1280, coarsePointer = false } = {}) {
  return coarsePointer || viewportWidth < SMALL_SCREEN_WIDTH ? 'small' : 'large';
}

/**
 * Checks a level's size against the device tier.
 * cells = width * height * layerCount; canvasPixels = the area of a single
 * full-map canvas at tileSize px per tile (what the renderer uses today).
 */
/**
 * @param {{ width: number, height: number, layerCount: number, tileSize?: number, tier?: string }} size
 */
export function assessMapSize({ width, height, layerCount, tileSize = 32, tier = 'large' }) {
  const limits = tier === 'small' ? SMALL_DEVICE_LIMITS : LARGE_DEVICE_LIMITS;
  const cells = width * height * layerCount;
  const canvasPixels = (width * tileSize) * (height * tileSize);
  const reasons = [];
  if (cells > limits.cells) reasons.push('cells');
  if (canvasPixels > limits.canvasPixels) reasons.push('canvas');
  return { tier, cells, canvasPixels, limits, warn: reasons.length > 0, reasons };
}
