/**
 * @param {any} tile
 * @param {number} cellSize
 * @param {string} [verticalAlign]
 */
export function getTileDrawRect(tile, cellSize, verticalAlign = 'top') {
  const size = Math.max(1, Number(cellSize) || 1);
  const sourceWidth = Math.max(1, Number(tile?.sw) || size);
  const sourceHeight = Math.max(1, Number(tile?.sh) || size);
  const rawRotation = Number(tile?.rotation) || 0;
  const rotation = ((rawRotation % 360) + 360) % 360;
  const swapsDimensions = rotation === 90 || rotation === 270;
  const orientedWidth = swapsDimensions ? sourceHeight : sourceWidth;
  const orientedHeight = swapsDimensions ? sourceWidth : sourceHeight;
  const scale = size / Math.max(orientedWidth, orientedHeight);
  const width = orientedWidth * scale;
  const height = orientedHeight * scale;
  const y = verticalAlign === 'center'
    ? (size - height) / 2
    : verticalAlign === 'bottom' ? size - height : 0;

  return {
    x: (size - width) / 2,
    y,
    width,
    height,
    rotation,
    unrotatedWidth: swapsDimensions ? height : width,
    unrotatedHeight: swapsDimensions ? width : height,
  };
}
