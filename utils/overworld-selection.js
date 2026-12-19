// OW27.20: overworld selection rules as pure functions, so the hit-test and toggle
// behaviour of the select tool has Node coverage. editor/overworld.js calls these from
// its pointer handler; it still owns the React state and drag bookkeeping.

// Screen-pixel radius for picking a node, converted to world units by zoom.
export const NODE_HIT_RADIUS_PX = 20;

// The node under a world point, or null. Nodes earlier in the list win ties.
/**
 * @param {Array<{ x: number, y: number, id?: string }> | null | undefined} nodes
 * @param {{ x: number, y: number }} point
 * @param {number} [zoom]
 * @param {number} [radiusPx]
 */
export function hitNode(nodes, point, zoom = 1, radiusPx = NODE_HIT_RADIUS_PX) {
  const radius = radiusPx / (zoom || 1);
  return (nodes || []).find(node => Math.hypot(node.x - point.x, node.y - point.y) <= radius) || null;
}

// Next node selection after a click on hitId. Plain click selects only that node.
// Shift-click toggles it in or out of the current selection.
/**
 * @param {string[] | Set<string>} selectedIds
 * @param {any} hitId
 * @param {boolean} additive
 */
export function nextNodeSelection(selectedIds, hitId, additive) {
  const current = Array.isArray(selectedIds) ? selectedIds : [];
  if (!additive) return [hitId];
  return current.includes(hitId) ? current.filter(id => id !== hitId) : [...current, hitId];
}

// The topmost visible entity whose tile contains the world point, or null.
// Entities on hidden layers are not hit. Later entries draw on top, so they win.
/**
 * @param {any} document
 * @param {{ x: number, y: number }} point
 */
export function hitEntity(document, point) {
  const entities = document?.entities || [];
  const layers = document?.layers || [];
  const size = document?.tileSize;
  if (!size) return null;
  for (let i = entities.length - 1; i >= 0; i--) {
    const entity = entities[i];
    const layer = layers.find((/** @type {any} */ entry) => entry.id === entity.layerId);
    if (layer?.visible === false) continue;
    const inside = point.x >= entity.x * size && point.x < (entity.x + 1) * size &&
      point.y >= entity.y * size && point.y < (entity.y + 1) * size;
    if (inside) return entity;
  }
  return null;
}
