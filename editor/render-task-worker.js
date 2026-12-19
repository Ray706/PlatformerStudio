/**
 * CPU-side chunk planner used by the editor render worker pool.
 *
 * It intentionally returns draw instructions rather than pixels: ImageBitmaps
 * remain owned by the OffscreenCanvas worker, while large map traversal can be
 * distributed without copying sprite memory between workers.
 */

self.onmessage = (event) => {
  const { id, payload } = event.data;
  try {
    const {
      data,
      width,
      height,
      chunkX,
      chunkY,
      chunkSize,
      tileIdMap,
      tilingX = false,
      tilingY = false
    } = payload;
    const cells = [];
    for (let row = 0; row < chunkSize; row++) {
      for (let col = 0; col < chunkSize; col++) {
        const worldX = chunkX * chunkSize + col;
        const worldY = chunkY * chunkSize + row;
        let sourceX = worldX;
        let sourceY = worldY;
        if (tilingX) sourceX = ((sourceX % width) + width) % width;
        if (tilingY) sourceY = ((sourceY % height) + height) % height;
        if (sourceX < 0 || sourceX >= width || sourceY < 0 || sourceY >= height) continue;

        const index = sourceY * width + sourceX;
        const value = Array.isArray(data)
          ? data[sourceY]?.[sourceX]
          : data[index];
        const tileId = typeof value === 'number'
          ? (tileIdMap?.[value] || null)
          : value;
        if (tileId) cells.push({ tileId, col, row });
      }
    }
    self.postMessage({ id, cells });
  } catch (error) {
    self.postMessage({ id, error: error.message || 'Chunk planning failed' });
  }
};
