export const EXPORT_BASE_WIDTH = 480;
export const EXPORT_BASE_HEIGHT = 270;
export const MIN_EXPORT_SCALE = 0.125;
export const MAX_EXPORT_SCALE = 8;
// Character physics (gravity, jump, walk speed, spring force) is authored in
// a 32px reference grid and scaled by tileSize / REFERENCE_TILE_SIZE.
export const REFERENCE_TILE_SIZE = 32;

/**
 * @param {unknown} value
 * @returns {number}
 */
function normalizeScale(value) {
  // null, '', 0 and negatives mean "not set"; Number(null) is 0, which would
  // otherwise clamp to the 0.125 minimum and silently export a 60x34 crop.
  if (value === null || value === undefined || value === '') return 1;
  const scale = Number(value);
  if (!Number.isFinite(scale) || scale <= 0) return 1;
  return Math.max(MIN_EXPORT_SCALE, Math.min(MAX_EXPORT_SCALE, scale));
}

export const normalizeExportZoom = normalizeScale;
export const normalizeMagnification = normalizeScale;

/**
 * @param {unknown} tileSize
 * @returns {number}
 */
export function getPhysicsScale(tileSize) {
  const size = Number(tileSize);
  return (Number.isFinite(size) && size > 0 ? size : REFERENCE_TILE_SIZE) / REFERENCE_TILE_SIZE;
}

/**
 * Export Zoom chooses the pre-magnification world crop. Editor zoom magnifies
 * that crop into the output surface; it must not change the world area seen.
 *
 * Example: Export Zoom 0.5 and Map Zoom 400% give a 240x135 world crop and a
 * 960x540 render surface. Every target (HTML, Lua, Rust, WASM) must size its
 * surface from renderWidth/renderHeight and its camera from worldWidth/worldHeight.
 */
export function getExportResolution(exportZoom = 1, magnification = 1) {
  const worldScale = normalizeExportZoom(exportZoom);
  const pixelScale = normalizeMagnification(magnification);
  const worldWidth = Math.max(1, Math.round(EXPORT_BASE_WIDTH * worldScale));
  const worldHeight = Math.max(1, Math.round(EXPORT_BASE_HEIGHT * worldScale));
  return {
    worldWidth,
    worldHeight,
    renderScale: pixelScale,
    renderWidth: Math.max(1, Math.round(worldWidth * pixelScale)),
    renderHeight: Math.max(1, Math.round(worldHeight * pixelScale))
  };
}

/**
 * Letterboxed placement of the world crop inside a window or canvas of any
 * size. Native targets (LOVE, Macroquad) use the same math at run time; this
 * copy exists so the behavior can be tested without a Lua or Rust toolchain.
 * The scale is uniform, so a resized window never stretches the crop and never
 * reveals extra world beyond worldWidth x worldHeight.
 */
/**
 * @param {number} windowWidth
 * @param {number} windowHeight
 * @param {{ worldWidth: number, worldHeight: number }} resolution
 */
export function fitWorldToWindow(windowWidth, windowHeight, resolution) {
  const width = Math.max(1, Number(windowWidth) || 1);
  const height = Math.max(1, Number(windowHeight) || 1);
  const scale = Math.min(width / resolution.worldWidth, height / resolution.worldHeight);
  const viewWidth = resolution.worldWidth * scale;
  const viewHeight = resolution.worldHeight * scale;
  return {
    scale,
    left: Math.round((width - viewWidth) / 2),
    top: Math.round((height - viewHeight) / 2),
    viewWidth,
    viewHeight
  };
}
