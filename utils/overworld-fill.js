/**
 * OW27.20: pure flood fill for overworld tile layers.
 *
 * No state, DOM, or commit() access. The editor reads tiles through tileAt and commits
 * the returned cells as one OVERWORLD_TILE_STROKE, so one fill stays one undo step.
 */

/**
 * Returns the 4-connected cells that share the start cell's value.
 *
 * @param {object} options
 * @param {number} options.width   Grid width in tiles.
 * @param {number} options.height  Grid height in tiles.
 * @param {number} options.startX  Start column; out-of-bounds starts return [].
 * @param {number} options.startY  Start row.
 * @param {(x: number, y: number) => *} options.tileAt  Reads the value at a cell.
 * @returns {Array<{tx: number, ty: number}>}
 */
export function floodFillCells({ width, height, startX, startY, tileAt }) {
  if (!(width > 0) || !(height > 0)) return [];
  if (!Number.isInteger(startX) || !Number.isInteger(startY)) return [];
  if (startX < 0 || startY < 0 || startX >= width || startY >= height) return [];
  const target = tileAt(startX, startY);
  const visited = new Uint8Array(width * height);
  const cells = [];
  /** @type {number[][]} */
  const stack = [[startX, startY]];
  while (stack.length) {
    const [x, y] = /** @type {number[]} */ (stack.pop());
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    const index = y * width + x;
    if (visited[index]) continue;
    visited[index] = 1;
    if (tileAt(x, y) !== target) continue;
    cells.push({ tx: x, ty: y });
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return cells;
}
