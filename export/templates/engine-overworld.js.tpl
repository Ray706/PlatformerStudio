// engine-overworld.js.tpl — Overworld navigation and level-progress persistence (PR53.1).
// Split out of engine.js.tpl. Concatenated before it in every bundle; the methods are
// copied onto Engine.prototype at the end of engine.js.tpl.
class EngineOverworldMethods {
  loadClearedLevelIds() {
    const validLevelIds = new Set((this.project.levels || []).map(level => level.id));
    try {
      const stored = JSON.parse(localStorage.getItem(this.levelProgressStorageKey) || '[]');
      return new Set((Array.isArray(stored) ? stored : []).filter(id => validLevelIds.has(id)));
    } catch {
      return new Set();
    }
  }

  markLevelCleared(levelId = this.activeLevelId) {
    if (!levelId || this.clearedLevelIds.has(levelId)) return;
    this.clearedLevelIds.add(levelId);
    try {
      localStorage.setItem(this.levelProgressStorageKey, JSON.stringify([...this.clearedLevelIds]));
    } catch {
      // Progress remains available for this game session if browser storage is blocked.
    }
    this.refreshOverworldProgress();
  }

  // Derives node.cleared and node.locked from the persisted cleared set, so progress
  // survives reloads and a restart. Authored lock state comes from _authoredUnlockedNodeIds.
  refreshOverworldProgress() {
    this.overworldProgress = resolveOverworldProgress(this.overworld, this.clearedLevelIds || new Set(), this._authoredUnlockedNodeIds);
    for (const node of this.overworld?.nodes || []) {
      node.cleared = this.overworldProgress.clearedNodeIds.has(node.id);
      node.locked = !this.overworldProgress.unlockedNodeIds.has(node.id);
    }
  }

  enterOverworld(nodeId = null) {
    this.directorRuntime?.stop();
    if (!this.overworld?.enabled || !(this.overworld.nodes || []).length) {
      this.gameState = 'won';
      return;
    }
    const index = nodeId
      ? this.overworld.nodes.findIndex(node => node.id === nodeId)
      : -1;
    if (index >= 0) this.overworldCursor = index;
    this.overworldMode = true;
    this.overworldState = 'browsing';
    this.gameState = 'overworld';
    this._overworldActionLock = false;
    this._overworldMoveLock = false;
  }

  updateOverworld(dt) {
    const nodes = this.overworld?.nodes || [];
    if (!nodes.length) return;
    let current = nodes[this.overworldCursor] || nodes[0];
    const pressed = (key) => this.isKeyDown(key);
    if (this.overworldState === 'error') {
      if (pressed('action') || pressed('jump')) this.overworldState = 'browsing';
      return;
    }

    const direction = pressed('left') ? { x: -1, y: 0 }
      : pressed('right') ? { x: 1, y: 0 }
      : pressed('up') ? { x: 0, y: -1 }
      : pressed('down') ? { x: 0, y: 1 }
      : null;
    if (direction && !this._overworldMoveLock) {
      // Only unlocked nodes reached through open connections can be moved to.
      // directed === false connections can be crossed from either end.
      const progress = this.overworldProgress;
      const outgoing = (this.overworld.connections || [])
        .flatMap(edge => {
          if (edge.from === current.id) return [[edge.to, edge]];
          if (edge.to === current.id && edge.directed === false) return [[edge.from, edge]];
          return [];
        })
        .filter(([id, edge]) => progress.unlockedNodeIds.has(id) && overworldEdgeIsOpen(edge, progress.clearedNodeIds))
        .map(([id]) => nodes.find(node => node.id === id))
        .filter(Boolean);
      const candidates = outgoing
        .map(node => {
          const dx = node.x - current.x, dy = node.y - current.y;
          const distance = Math.hypot(dx, dy) || 1;
          const alignment = (dx * direction.x + dy * direction.y) / distance;
          return { node, alignment, distance };
        })
        // Route length must never make an unlocked connected node unreachable.
        .filter(candidate => candidate.alignment > 1e-6)
        .sort((a, b) => b.alignment - a.alignment || a.distance - b.distance || String(a.node.id).localeCompare(String(b.node.id)));
      const next = candidates[0]?.node;
      if (next) { this.overworldCursor = nodes.indexOf(next); current = next; }
      this._overworldMoveLock = true;
    }
    if (!direction) this._overworldMoveLock = false;

    const action = pressed('action') || pressed('jump');
    if (action && !this._overworldActionLock) {
      this._overworldActionLock = true;
      if (current?.levelId && this.overworldProgress.unlockedNodeIds.has(current.id)) {
        this.overworldState = 'loading';
        this.overworldTransition = { nodeId: current.id, levelId: current.levelId, timer: 0.18 };
      }
    }
    if (!action) this._overworldActionLock = false;
    if (this.overworldTransition) {
      this.overworldTransition.timer -= Math.max(0, dt || 0);
      if (this.overworldTransition.timer <= 0) {
        const transition = this.overworldTransition;
        this.overworldTransition = null;
        this.overworldMode = false;
        if (!this.switchLevel(transition.levelId)) {
          this.overworldMode = true;
          this.overworldCursor = Math.max(0, nodes.findIndex(node => node.id === transition.nodeId));
          this.overworldState = 'error';
          this.gameState = 'overworld';
        }
      }
    }
  }
}
