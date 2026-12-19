/**
 * Optional Websim room collaboration for the editor.
 *
 * Collaboration is opt-in and has no effect when WebsimSocket is not present.
 * Project snapshots are sent as JSON strings because room state supports
 * objects, not arrays. Cursor/name data stays in per-client presence.
 */

/** @type {any} */
let activeSession = null;
/** Presence fields this client has published, merged across editors (OW27.18). */
let presenceState = {};

export function isCollaborationSupported() {
  return typeof (/** @type {any} */ (globalThis)).WebsimSocket === 'function';
}

export async function startCollaboration({
  onRemoteSnapshot,
  onPresence,
  onStatus
} = /** @type {{ onRemoteSnapshot?: Function, onPresence?: Function, onStatus?: Function }} */ ({})) {
  if (!isCollaborationSupported()) {
    throw new Error('Websim multiplayer is not available in this host.');
  }
  if (activeSession) return activeSession;

  const room = new (/** @type {any} */ (globalThis)).WebsimSocket();
  await room.initialize();

  const session = {
    room,
    clientId: room.clientId,
    peers: room.peers || {},
    /** @param {any} snapshot */
    publishSnapshot(snapshot) {
      room.updateRoomState({
        platformerStudio: {
          senderId: room.clientId,
          updatedAt: Date.now(),
          snapshot: JSON.stringify(snapshot)
        }
      });
    },
    /**
     * Merge fields into this client's presence. Fields from different editors
     * (project panel: projectId/levelId; overworld: overworldNodeId) must not
     * overwrite each other, so each call sends the full merged object.
     * @param {any} presence
     */
    publishPresence(presence) {
      presenceState = { ...presenceState, ...presence };
      room.updatePresence(presenceState);
    },
    close() {
      presenceState = {};
      unsubscribeRoom?.();
      unsubscribePresence?.();
      activeSession = null;
    }
  };

  const unsubscribeRoom = room.subscribeRoomState(/** @param {any} roomState */ (roomState) => {
    const packet = roomState?.platformerStudio;
    if (!packet?.snapshot || packet.senderId === room.clientId) return;
    try {
      onRemoteSnapshot?.(JSON.parse(packet.snapshot), packet.senderId);
    } catch (error) {
      console.error('[collaboration] Invalid remote project snapshot:', error);
      onStatus?.('Remote project update was invalid.');
    }
  });

  const unsubscribePresence = room.subscribePresence(/** @param {any} presence */ (presence) => {
    session.peers = room.peers || {};
    onPresence?.({ presence, peers: session.peers });
  });

  room.onmessage = /** @param {any} event */ (event) => {
    if (event.data?.type === 'connected' || event.data?.type === 'disconnected') {
      session.peers = room.peers || {};
      onPresence?.({ presence: room.presence, peers: session.peers });
    }
  };

  activeSession = session;
  onPresence?.({ presence: room.presence, peers: session.peers });
  onStatus?.('Connected');
  return session;
}

export function getCollaborationSession() {
  return activeSession;
}
