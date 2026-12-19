/**
 * utils/minimap-paint.js
 * Pure painting helpers for the editor minimap (F-45). No DOM: the minimap passes
 * a 2D context and an occupancy test, and tests pass fakes.
 *
 * A full repaint draws the background and every occupied cell. A dirty-cell repaint
 * redraws only the cells that changed. Cell boxes are rounded to whole pixels, so a
 * box can reach one pixel into its neighbours; the dirty repaint therefore clears and
 * redraws the 3x3 block around each changed cell. Below one pixel per cell (map larger
 * than the minimap) neighbours share pixels, so callers must do a full repaint there.
 */

export const MINIMAP_CELL_COLOR = '#4a7c3f';

export function minimapGeometry(/** @type {any} */ map, /** @type {any} */ mW, /** @type {any} */ mH) {
  const scaleX = mW / (map.width * map.tileSize);
  const scaleY = mH / (map.height * map.tileSize);
  return {
    width: map.width,
    height: map.height,
    tileSize: map.tileSize,
    mW,
    mH,
    scaleX,
    scaleY,
    exactCells: scaleX >= 1 && scaleY >= 1,
  };
}

export function cellBox(/** @type {any} */ g, /** @type {any} */ c, /** @type {any} */ r) {
  return [
    Math.floor(c * g.tileSize * g.scaleX),
    Math.floor(r * g.tileSize * g.scaleY),
    Math.max(1, Math.ceil(g.tileSize * g.scaleX)),
    Math.max(1, Math.ceil(g.tileSize * g.scaleY)),
  ];
}

/** Full repaint: background, then every occupied cell. Cost is proportional to the map. */
export function paintMinimapFull(/** @type {any} */ ctx, /** @type {any} */ g, /** @type {any} */ background, /** @type {any} */ isOccupied) {
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, g.mW, g.mH);
  ctx.fillStyle = MINIMAP_CELL_COLOR;
  for (let r = 0; r < g.height; r++) {
    for (let c = 0; c < g.width; c++) {
      if (isOccupied(c, r)) ctx.fillRect(...cellBox(g, c, r));
    }
  }
}

/**
 * Repaints the listed cell indexes (r * width + c). Cost is proportional to the changed
 * cells, not the map. Each changed cell's box is cleared, then every cell whose box
 * touches a cleared box is redrawn, because rounded boxes overlap their neighbours.
 * A pixel is green when any covering cell is occupied, so the result matches a full repaint.
 * Returns the number of cells repainted.
 */
export function paintMinimapCells(/** @type {any} */ ctx, /** @type {any} */ g, /** @type {any} */ background, /** @type {any} */ indexes, /** @type {any} */ isOccupied) {
  const cleared = [];
  const repaint = new Set();
  const touches = (/** @type {any} */ a, /** @type {any} */ b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  for (const index of indexes) {
    const c0 = index % g.width;
    const r0 = Math.floor(index / g.width);
    const box = cellBox(g, c0, r0);
    cleared.push(box);
    // Boxes are at most one pixel wider than the pitch, so neighbours within three cells can reach.
    for (let r = Math.max(0, r0 - 3); r <= Math.min(g.height - 1, r0 + 3); r++) {
      for (let c = Math.max(0, c0 - 3); c <= Math.min(g.width - 1, c0 + 3); c++) {
        if (touches(box, cellBox(g, c, r))) repaint.add(r * g.width + c);
      }
    }
  }
  // Clear every box first, then draw occupancy, so no clear erases a freshly drawn pixel.
  ctx.fillStyle = background;
  for (const box of cleared) ctx.fillRect(...box);
  ctx.fillStyle = MINIMAP_CELL_COLOR;
  for (const index of repaint) {
    const c = index % g.width;
    const r = Math.floor(index / g.width);
    if (isOccupied(c, r)) ctx.fillRect(...cellBox(g, c, r));
  }
  return repaint.size;
}
