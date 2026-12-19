/**
 * OW27.14: pure graph helpers for the overworld progression graph.
 *
 * No state, DOM, or commit() access. Callers pass a document and receive either
 * diagnostics or a new document / position changes that they commit themselves,
 * so every repair stays one undoable command.
 */

/** @param {{ nodes?: Array<{ id: string }> } | null | undefined} document */
function nodeIdSet(document) {
  return nodeIds(document?.nodes || []);
}

/** @param {Array<{ id: string }>} nodes */
function nodeIds(nodes) {
  return new Set(nodes.map(node => node.id));
}

/** Nodes reachable from the start node by following directed connections. */
/** @param {any} document */
export function reachableNodeIds(document) {
  const start = document?.playerNodeId;
  const reachable = new Set();
  if (!start) return reachable;
  const edges = document.connections || [];
  const queue = [start];
  reachable.add(start);
  while (queue.length) {
    const current = queue.shift();
    for (const edge of edges) {
      if (edge.from === current && !reachable.has(edge.to)) {
        reachable.add(edge.to);
        queue.push(edge.to);
      }
    }
  }
  return reachable;
}

/**
 * Graph diagnostics beyond the basic checks in validateOverworld: levels no node
 * points at, and locked nodes with no way out (a locked dead end the player can
 * never leave once they reach it).
 */
/**
 * @param {any} document
 * @param {{ levelIds?: Iterable<string> | null }} [options]
 */
export function analyzeGraph(document, { levelIds = null } = {}) {
  const issues = [];
  const nodes = document?.nodes || [];
  const connections = document?.connections || [];
  const outgoing = new Map(nodes.map((/** @type {any} */ node) => [node.id, 0]));
  for (const edge of connections) {
    if (outgoing.has(edge.from)) outgoing.set(edge.from, outgoing.get(edge.from) + 1);
  }
  const referencedLevels = new Set(nodes.map((/** @type {any} */ node) => node.levelId).filter(Boolean));
  for (const edge of connections) {
    if (edge.requires && !nodeIds(nodes).has(edge.requires)) {
      issues.push({ severity: 'warning', code: 'dangling-requirement', connectionId: edge.id });
    }
  }
  if (levelIds) {
    for (const levelId of levelIds) {
      if (!referencedLevels.has(levelId)) issues.push({ severity: 'info', code: 'orphaned-level', levelId });
    }
  }
  for (const node of nodes) {
    if (node.locked && !node.cleared && (outgoing.get(node.id) || 0) === 0) {
      issues.push({ severity: 'warning', code: 'locked-dead-end', node });
    }
  }
  return issues;
}

/**
 * Repairs common graph mistakes without touching positions or manual content:
 * drops dangling, self, and duplicate connections; clears a start node that no
 * longer exists; and clears level targets that point at deleted levels.
 * Returns { document, fixes } where fixes lists what changed (empty when clean).
 */
/**
 * @param {any} document
 * @param {{ levelIds?: Set<string> | null }} [options]
 */
export function repairGraph(document, { levelIds = null } = {}) {
  const fixes = [];
  const next = structuredClone(document);
  const ids = nodeIdSet(next);
  const seen = new Set();
  const kept = [];
  for (const edge of next.connections || []) {
    const key = `${edge.from}->${edge.to}`;
    if (!ids.has(edge.from) || !ids.has(edge.to)) {
      fixes.push({ code: 'dangling-link', connectionId: edge.id });
    } else if (edge.from === edge.to) {
      fixes.push({ code: 'self-link', connectionId: edge.id });
    } else if (seen.has(key)) {
      fixes.push({ code: 'duplicate-link', connectionId: edge.id });
    } else {
      seen.add(key);
      kept.push(edge);
    }
  }
  for (const edge of kept) {
    if (edge.requires && !ids.has(edge.requires)) {
      fixes.push({ code: 'dangling-requirement', connectionId: edge.id });
      edge.requires = '';
    }
  }
  next.connections = kept;
  if (next.playerNodeId && !ids.has(next.playerNodeId)) {
    fixes.push({ code: 'invalid-start-node', nodeId: next.playerNodeId });
    next.playerNodeId = null;
  }
  if (!next.playerNodeId && next.nodes?.length) {
    next.playerNodeId = next.nodes[0].id;
    fixes.push({ code: 'missing-start-node', nodeId: next.playerNodeId });
  }
  if (levelIds) {
    for (const node of next.nodes || []) {
      if (node.levelId && !levelIds.has(node.levelId)) {
        fixes.push({ code: 'missing-level', nodeId: node.id, levelId: node.levelId });
        node.levelId = '';
      }
    }
  }
  return { document: next, fixes };
}

/**
 * Auto-layout by depth: each node goes into the column equal to its shortest
 * distance from the start node, rows follow the original node order. Pinned
 * nodes keep their position. Unreachable nodes go in a final column. Positions
 * snap to `snap` pixels. Returns position changes only: [{ id, x, y }].
 */
/**
 * @param {any} document
 * @param {{ spacing?: number, rowSpacing?: number, snap?: number, origin?: { x: number, y: number } }} [options]
 */
export function autoLayoutNodes(document, { spacing = 96, rowSpacing = 64, snap = 16, origin = { x: 32, y: 32 } } = {}) {
  const nodes = document?.nodes || [];
  const edges = document?.connections || [];
  const depth = new Map();
  if (document?.playerNodeId && nodeIdSet(document).has(document.playerNodeId)) {
    depth.set(document.playerNodeId, 0);
    const queue = [document.playerNodeId];
    while (queue.length) {
      const current = queue.shift();
      for (const edge of edges) {
        if (edge.from === current && !depth.has(edge.to)) {
          depth.set(edge.to, depth.get(current) + 1);
          queue.push(edge.to);
        }
      }
    }
  }
  const unreachableColumn = depth.size ? Math.max(...depth.values()) + 1 : 0;
  const columns = new Map();
  for (const node of nodes) {
    const column = depth.has(node.id) ? depth.get(node.id) : unreachableColumn;
    if (!columns.has(column)) columns.set(column, []);
    columns.get(column).push(node);
  }
  /** @param {number} value */
  const snapTo = value => (snap > 1 ? Math.round(value / snap) * snap : value);
  /** @type {any[]} */
  const changes = [];
  for (const [column, members] of columns) {
    members.forEach((/** @type {any} */ node, /** @type {number} */ row) => {
      if (node.pinned) return;
      const x = snapTo(origin.x + column * spacing);
      const y = snapTo(origin.y + row * rowSpacing);
      if (node.x !== x || node.y !== y) changes.push({ id: node.id, x, y });
    });
  }
  return changes;
}
