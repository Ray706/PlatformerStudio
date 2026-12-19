import assert from 'node:assert/strict';
import {
  overworldNodeIdFromPath, conflictedNodeIds, peerNodeMarkers,
  setCollaborationOverlay, getCollaborationOverlay, onCollaborationOverlay
} from '../utils/overworld-presence.js';

// Conflict paths name the node id in brackets.
assert.equal(overworldNodeIdFromPath('overworld.nodes[n3].label'), 'n3');
assert.equal(overworldNodeIdFromPath('overworld.nodes[n3]'), 'n3');
assert.equal(overworldNodeIdFromPath('overworld.theme'), null);
assert.equal(overworldNodeIdFromPath('levels[a].tiles'), null);
assert.equal(overworldNodeIdFromPath(''), null);
assert.deepEqual([...conflictedNodeIds(['overworld.nodes[a].x', 'overworld.nodes[a].y', 'overworld.nodes[b].cleared', 'sprites[s1].name'])].sort(), ['a', 'b']);
assert.equal(conflictedNodeIds(undefined).size, 0);

// Peers: presence may sit directly on the entry or under `presence`; the local client is skipped.
const peers = {
  self: { username: 'me', presence: { overworldNodeId: 'n1' } },
  p1: { username: 'Ada', presence: { overworldNodeId: 'n2' } },
  p2: { name: 'Lin', overworldNodeId: 'n2' },
  p3: { username: 'Quiet', presence: { status: 'editing' } },
  p4: { username: 'Blank', presence: { overworldNodeId: '' } }
};
const markers = peerNodeMarkers(peers, 'self');
assert.deepEqual(markers.get('n2'), ['Ada', 'Lin']);
assert.equal(markers.has('n1'), false, 'the local client is not drawn as a peer');
assert.equal(markers.size, 1);
assert.equal(peerNodeMarkers(null, 'self').size, 0);

// Overlay store notifies subscribers and merges partial updates.
let seen = 0;
const off = onCollaborationOverlay(() => { seen++; });
setCollaborationOverlay({ selfId: 'self' });
setCollaborationOverlay({ conflictNodeIds: new Set(['n2']) });
assert.equal(seen, 2);
assert.equal(getCollaborationOverlay().selfId, 'self');
assert.ok(getCollaborationOverlay().conflictNodeIds.has('n2'));
off();
setCollaborationOverlay({ selfId: null });
assert.equal(seen, 2, 'unsubscribed listeners stop receiving updates');
// Presence merges across editors: the overworld node and the project fields both survive.
const sent = [];
globalThis.WebsimSocket = class {
  clientId = 'self'; peers = {}; presence = {};
  async initialize() {}
  subscribeRoomState() { return () => {}; }
  subscribePresence() { return () => {}; }
  updatePresence(p) { sent.push(p); }
};
const { startCollaboration, getCollaborationSession } = await import('../utils/collaboration.js');
await startCollaboration({});
const session = getCollaborationSession();
session.publishPresence({ projectId: 'p1', levelId: 'L1', status: 'editing' });
session.publishPresence({ overworldNodeId: 'n2' });
assert.deepEqual(sent.at(-1), { projectId: 'p1', levelId: 'L1', status: 'editing', overworldNodeId: 'n2' });
session.publishPresence({ overworldNodeId: null });
assert.equal(sent.at(-1).overworldNodeId, null);
assert.equal(sent.at(-1).projectId, 'p1', 'clearing the node keeps the project fields');
session.close();
assert.equal(getCollaborationSession(), null);
console.log('overworld-presence: conflict paths, peer markers, overlay store and presence merging passed');
