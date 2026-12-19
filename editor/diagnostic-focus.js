/**
 * Diagnostics focus adapters (PR29.5).
 *
 * Maps one diagnostic issue to the editor target that owns it. The resolver is
 * pure: it reads a prebuilt index and returns a plan, so it can be tested in
 * Node. diagnostics-panel.js executes the plan through the shared event bus.
 *
 * Plan shape:
 *   { action, id, view, label, reason }
 *   action: 'node' | 'edge' | 'layer' | 'entity' | 'tile' | 'level' | 'none'
 *   view:   shell view to open first ('map' | 'overworld' | 'palette') or null
 */

export function buildFocusIndex({ overworld, layers = [], entities = [], levels = [], sprites = [] } = /** @type {any} */ ({})) {
  const index = {
    nodes: new Set(),
    edges: new Map(), // edgeId -> from node id
    layers: new Map(), // layerId -> layer index
    entities: new Map(), // entityId -> entity
    tiles: new Map(), // tileId -> { id, spriteId, name, tile }
    levels: new Set()
  };
  for (const node of overworld?.nodes || []) index.nodes.add(node.id);
  for (const edge of overworld?.connections || []) index.edges.set(edge.id, edge.from);
  layers.forEach((layer, position) => { if (layer?.id) index.layers.set(layer.id, position); });
  for (const entity of entities) if (entity?.id) index.entities.set(entity.id, entity);
  for (const level of levels) if (level?.id) index.levels.add(level.id);
  for (const sprite of sprites) {
    for (const tile of sprite.tiles || []) {
      if (tile?.id && !index.tiles.has(tile.id)) {
        index.tiles.set(tile.id, { id: tile.id, spriteId: sprite.id, name: sprite.name, tile });
      }
    }
  }
  return index;
}

const NONE = reason => ({ action: 'none', id: null, view: null, label: '', reason });

/**
 * @param {object} issue diagnostic issue from validateExportData / validateOverworld
 * @param {ReturnType<typeof buildFocusIndex>} index
 */
export function resolveDiagnosticFocus(issue, index) {
  if (!issue) return NONE('No diagnostic selected.');

  const nodeId = issue.nodeId || issue.node?.id;
  if (nodeId) {
    if (index.nodes.has(nodeId)) {
      return { action: 'node', id: nodeId, view: 'overworld', label: `node ${nodeId}`, reason: '' };
    }
    return NONE(`Node ${nodeId} no longer exists.`);
  }

  const edgeId = issue.edgeId || issue.edge?.id;
  if (edgeId) {
    if (index.edges.has(edgeId)) {
      // Connections have no selection of their own: focus the source node.
      const from = index.edges.get(edgeId);
      if (index.nodes.has(from)) {
        return { action: 'node', id: from, view: 'overworld', label: `connection ${edgeId}`, reason: 'Focused the connection source node.' };
      }
    }
    return NONE(`Connection ${edgeId} has no source node to focus.`);
  }

  const layerId = issue.layerId || issue.layer?.id;
  if (layerId) {
    if (index.layers.has(layerId)) {
      return { action: 'layer', id: layerId, view: 'map', label: `layer ${layerId}`, reason: '' };
    }
    return NONE(`Layer ${layerId} no longer exists.`);
  }

  const entityId = issue.entityId || issue.entity?.id;
  if (entityId) {
    if (index.entities.has(entityId)) {
      return { action: 'entity', id: entityId, view: 'map', label: `entity ${entityId}`, reason: '' };
    }
    return NONE(`Entity ${entityId} no longer exists.`);
  }

  const tileId = issue.tileId;
  if (tileId) {
    if (index.tiles.has(tileId)) {
      return { action: 'tile', id: tileId, view: 'palette', label: `tile ${tileId}`, reason: '' };
    }
    return NONE(`Tile ${tileId} is not in any loaded sprite sheet.`);
  }

  const levelId = issue.levelId;
  if (levelId) {
    if (index.levels.has(levelId)) {
      return { action: 'level', id: levelId, view: 'map', label: `level ${levelId}`, reason: '' };
    }
    return NONE(`Level ${levelId} no longer exists.`);
  }

  return NONE('Document-wide warning: no single object owns this issue.');
}
