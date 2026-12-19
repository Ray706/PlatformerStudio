/**
 * Overworld collaboration overlays (OW27.18).
 *
 * Two pieces of shared state reach the overworld canvas:
 *  - peer markers: which overworld node each collaborator has selected, read from
 *    the per-client presence field `overworldNodeId`;
 *  - conflict outlines: node ids named by a three-way merge conflict path such as
 *    `overworld.nodes[n3].label` (see utils/project-merge.js).
 *
 * Pure apart from the small overlay store, so Node tests can run it directly.
 */

const NODE_PATH = /^overworld\.nodes\[([^\]]+)\]/;

/** Node id named by a merge conflict path, or null when the path is not an overworld node. */
export function overworldNodeIdFromPath(/** @type {string} */ path) {
  const match = NODE_PATH.exec(String(path || ''));
  return match ? match[1] : null;
}

/** Set of node ids named by a list of conflict paths. */
export function conflictedNodeIds(/** @type {string[]} */ paths) {
  const ids = new Set();
  for (const path of paths || []) {
    const id = overworldNodeIdFromPath(path);
    if (id) ids.add(id);
  }
  return ids;
}

/**
 * Peer markers keyed by node id. `peers` is the room's peer map; each entry may
 * carry its presence directly or under `presence`. The local client is skipped.
 * @returns {Map<string, string[]>} node id -> labels of collaborators on that node
 */
export function peerNodeMarkers(/** @type {Record<string, any>} */ peers, /** @type {string | null} */ selfId) {
  const markers = new Map();
  for (const [clientId, peer] of Object.entries(peers || {})) {
    if (clientId === selfId) continue;
    const presence = peer?.presence ?? peer;
    const nodeId = presence?.overworldNodeId;
    if (typeof nodeId !== 'string' || !nodeId) continue;
    const label = String(peer?.username || peer?.name || 'Collaborator');
    if (!markers.has(nodeId)) markers.set(nodeId, []);
    markers.get(nodeId).push(label);
  }
  return markers;
}

/** Shared overlay store; the project panel writes it and the overworld canvas reads it. */
let overlay = { peers: {}, selfId: null, selectedNodeId: null, conflictNodeIds: new Set() };
const listeners = new Set();

export function setCollaborationOverlay(/** @type {Partial<typeof overlay>} */ next) {
  overlay = { ...overlay, ...next };
  for (const fn of listeners) fn(overlay);
}

export function getCollaborationOverlay() {
  return overlay;
}

/** Subscribe to overlay changes. Returns an unsubscribe function. */
export function onCollaborationOverlay(/** @type {(o: typeof overlay) => void} */ fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
