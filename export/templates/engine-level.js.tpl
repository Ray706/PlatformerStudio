// engine-level.js.tpl — level setup, entity spawning, level switching and wrap handling (PR53.1).
// Split out of engine.js.tpl; copied onto Engine.prototype at the end of engine.js.tpl.
class EngineLevelMethods {
  applyLevelViewport(level) {
    const nextTileSize = Math.max(1, Number(level?.tileSize) || this.tileSize || this.referenceTileSize);
    this.tileSize = nextTileSize;
    this.renderScale = this.editorZoom;
    this.VW = this.baseWorldViewportW;
    this.VH = this.baseWorldViewportH;
    this.renderer.tileSize = nextTileSize;
    this.renderer.uiTileSize = this.referenceTileSize;
    this.physicsScale = nextTileSize / 32;
    this.gravity = 800 * this.physicsScale;
  }

  initEntities() {
    this.directorRuntime?.stop();
    this.directorRuntime = null;
    this._directorLevelId = null;
    this.player = null;
    this.enemies = [];
    this.items = [];
    this.goalposts = [];
    this._pfTrophies = []; // Pixel Frog trophy bodies (PR34.25)
    this._pfTrophyFrozen = false;
    this.npcs = [];
    this.obstacles = [];
    this.decorations = [];
    this.narrativeNodes = [];
    this.particleEmitters = []; // R30.3/R36.5
    this.fxInstances = [];
    this.slimedTiles = new Map(); // Slime slick marks (slime-slick.js.tpl)
    this.slimeTarTiles = new Map(); // Slime tar marks (slime-slick.js.tpl)
    this.sandpitTiles = new Map(); // Sandpit marks (slime-slick.js.tpl)
    this.levelGemTotal = 0;
    this.bombs = []; // Explosive bombs placed by player or mouse
    this.bombSounds = {}; // Sound ids from the last collected bomb item
    this.turnZones = []; // Invisible blocks that reverse enemy direction

    for (const ent of (this.map.entities || [])) {
      const compositeParts = ent.props?.kenneyPixelPlatformerParts || [];
      const compositeWidth = ent.subtype === 'conveyor' && compositeParts.length
        ? Math.max(1, ...compositeParts.map(part => (Number(part.x) || 0) + 1))
        : 1;
      const compositeHeight = ent.subtype === 'conveyor' && compositeParts.length
        ? Math.max(1, ...compositeParts.map(part => (Number(part.y) || 0) + 1))
        : 1;
      const base = { 
        ...ent, 
        x: ent.x * this.tileSize, y: ent.y * this.tileSize, 
        w: this.tileSize * compositeWidth,
        h: this.tileSize * compositeHeight, 
        vx: 0, vy: 0, grounded: false, animTimer: 0, 
        state: ['stomper_gem', 'stomper_sapphire'].includes(ent.subtype) ? 'spin' : 'idle',
        baseTileId: ent.tileId, rotation: Number(ent.rotation) || 0, hit: false,
        _hitsLeft: ent.props?.hits ?? 1,
        _anchorY: (ent.subtype === 'chain_block') ? (ent.y - 1) * this.tileSize : null
      };
      switch (ent.type) {
        case 'spawnpoint': this.spawnPlayer(base); break;
        case 'enemy': 
          const eObj = { ...base, alive: true, direction: 1, timer: 0, isHazard: false };
          // Clyde, Blynken, Wynken and Saws are hazards by default
          if (ent.subtype === 'clyde' || ent.subtype === 'saw' || ent.subtype === 'track_saw') {
            eObj.isHazard = true;
            eObj.state = 'walk';
          }
          if (ent.subtype === 'hill_bully') {
            eObj.isHazard = true;
            eObj.state = 'idle';
            eObj._height = 1;
          }
          if (SEGMENTED_ENEMY_SUBTYPES.has(ent.subtype)) {
            eObj._segments = Math.max(1, Math.min(4, Math.round(Number(ent.props?.segments) || 2)));
            eObj._full = (eObj._segments + 1) * this.tileSize;
            eObj._baseY = eObj.y + eObj.h;
            eObj._faceTimer = 0;
            eObj._popT = 0;
            eObj._walkPhase = 0;
            eObj.isHazard = true;
            eObj.state = 'idle';
            if (ent.subtype === 'kenney16_blocker') {
              eObj.h = eObj._full;
              eObj.y = eObj._baseY - eObj._full;
            } else {
              eObj.h = 0;
              eObj.y = eObj._baseY;
            }
          }
          this.enemies.push(eObj); 
          break;
        case 'item': this.items.push({ ...base, collected: false }); break;
        case 'obstacle': 
          if (rrIsHazard(base)) { this.enemies.push(rrCreateHazard(this, base, ent)); break; }
          if (isPixelFrogPlatform(ent)) { this.obstacles.push(this.createPixelFrogPlatform(base, ent)); break; }
          if (isPixelFrogSaw(ent)) { this.obstacles.push(this.createPixelFrogSaw(base, ent)); break; }
          if (isPixelFrogTrap(ent)) { this.obstacles.push(this.createPixelFrogTrap(base, ent)); break; }
          if (isPixelFrogRouteHead(ent)) { this.obstacles.push(this.createPixelFrogHead(base, ent)); break; }
          if (isPixelFrogBox(ent)) { this.obstacles.push(this.createPixelFrogBox(base, ent)); break; }
          if (isPixelFrogSurface(ent)) { this.obstacles.push(this.createPixelFrogSurface(base, ent)); break; }
          const hazardSubtypes = ['track_saw', 'saw', 'blynken', 'wynken', 'falling_spikes', 'pop_up_spikes', 'steppable_block', 'nod', 'chain_block', 'floating_platform', 'moving_platform', 'falling_brick_spike', 'lava_fireball', 'brick_fireball', 'falling_grey_block', 'yellow_block_ladder'];
          if (hazardSubtypes.includes(ent.subtype)) {
            const hazard = { ...base, alive: true, direction: 1, timer: 0, isHazard: true };
            if (ent.subtype.includes('saw')) {
              hazard.isTrackSaw = true;
              hazard.state = 'walk';
            } else {
              hazard.state = 'idle';
              if (ent.subtype === 'chain_block') {
                const dropDirection = getDropDirection(ent);
                hazard._anchorX = dropDirection === 'right' ? hazard.x - this.tileSize
                  : dropDirection === 'left' ? hazard.x + this.tileSize : hazard.x;
                hazard._anchorY = dropDirection === 'down' ? hazard.y - this.tileSize
                  : dropDirection === 'up' ? hazard.y + this.tileSize : hazard.y;
              }
              if (ent.subtype === 'falling_brick_spike') {
                hazard._anchorY = hazard.y;
                hazard._anchorX = hazard.x;
                hazard._chainLength = 0;
                // Resolve the direction once when the runtime entity is
                // created. This keeps directional palette variants from
                // silently falling back to the default "down" path.
                hazard._dropDirection = getDropDirection(ent);
                hazard.props = {
                  ...(hazard.props || {}),
                  dropDirection: hazard._dropDirection
                };
                hazard._ignoreGravity = hazard._dropDirection === 'up';
              }
              if (ent.subtype === 'lava_fireball') {
                hazard._originY = hazard.y;
                hazard._timer = 0;
              }
              if (ent.subtype === 'brick_fireball') {
                hazard._angle = 0;
              }
              if (ent.subtype === 'yellow_block_ladder') {
                hazard._ladderExtended = false;
                hazard._ladderHeight = 0;
              }
              if (ent.subtype === 'falling_grey_block') {
                hazard._origin = { x: hazard.x, y: hazard.y };
              }
              if (ent.subtype === 'pop_up_spikes') {
                hazard._popUpOrigin = { x: hazard.x, y: hazard.y };
                hazard._popUpDirection = getDropDirection(ent);
                hazard._popUpAmount = 0;
              }
            }
            this.enemies.push(hazard);
            if (ent.subtype === 'chain_block') {
              // The anchor end of a chain is a solid block: the player can stand on it,
              // bump into it, and can't walk or fall through it. It doesn't collide with
              // its own moving brick (same _anchorFor rule as the falling brick spike).
              this.obstacles.push({
                type: 'obstacle', subtype: 'grey_brick_block',
                x: hazard._anchorX, y: hazard._anchorY, w: this.tileSize, h: this.tileSize,
                alive: true, destroyed: false,
                tileId: hazard.tileId, baseTileId: hazard.tileId,
                state: 'idle', animTimer: 0, hit: false, _unbreakable: true,
                _anchorFor: hazard.id
              });
            }
          } else {
            if (isStomperBreakable(ent)) {
              const destroyable = { ...base, alive: true, destroyed: false, _destroyTimer: 0 };
              this.obstacles.push(destroyable);
            } else {
              if (ent.subtype && ent.subtype.startsWith('switch_block_')) {
                base.tileId = null;
              }
              this.obstacles.push(base);
            }
          }
          break;
        case 'goalpost':
          if (isPixelFrogTrophy(base)) {
            applyPixelFrogTrophyBox(base, this.tileSize);
            this._pfTrophies.push(base);
          }
          this.goalposts.push(base);
          break;
        case 'npc': this.sizeMovementNpc(base); this.npcs.push(base); break;
        // Decorations are visual-only and intentionally stay out of physics,
        // interaction, and collision collections.
        case 'decoration': this.decorations.push(base); break;
        case 'particle': // R30.3/R36.5: Initialize particle emitter
          this.particleEmitters.push({
            ...base, particles: [], emitAccum: 0,
            p: ent.props || {}
          });
          break;
        case 'logic': // R103: Legacy switch blocks (kept for backward compat)
          if (ent.subtype && ent.subtype.startsWith('switch_block_')) {
            this.obstacles.push({ ...base, alive: true, tileId: null });
          } else if (ent.subtype === 'turn_around') {
            this.turnZones.push({ x: base.x, y: base.y, w: base.w, h: base.h });
          }
          break;
      }
    }
    if (!this.player) this.spawnPlayer({ x: this.tileSize, y: (this.map.height - 3) * this.tileSize });
    this.levelGemTotal = this.items.filter(item => item.subtype === 'stomper_gem').length +
      this.obstacles.reduce((total, obstacle) => total + (obstacle.subtype === 'stomper_crate'
        ? Math.max(0, Number(obstacle.props?.gemsSpawn ?? 3))
        : (obstacle.props?.contents || this.interactionContents(obstacle.subtype, this.interactionVariantOf(obstacle))) === 'stomper_gem' ? 1 : 0), 0);

    for (const node of (this.map.narrativeNodes || [])) {
      this.narrativeNodes.push({ ...node, x: node.x * this.tileSize, y: node.y * this.tileSize, w: this.tileSize, h: this.tileSize, triggered: false });
    }
  }

  switchLevel(levelId, { skipCutscene = false } = {}) {
    const nextLevel = this.project.levels.find(l => l.id === levelId);
    if (!nextLevel) {
      this.overworldState = 'error';
      this.gameState = 'overworld';
      return false;
    }
    if (this.recording.mode === 'playing' && !this._syncingRecordingFrame) return false;
    if (!skipCutscene && this.playLevelCutscene(() => {
      this.switchLevel(levelId, { skipCutscene: true });
    })) return true;
    clearTimeout(this._gameOverReturnTimer);
    this._gameOverReturnTimer = null;
    this._gameOverRestartPromptShown = false;
    this.hideRestartModal();
    if (!this._syncingRecordingFrame) this.audio.play('goalpost');
    this.map = nextLevel;
    this.activeLevelId = levelId;
    this.levelElapsedSeconds = 0;
    this.applyLevelViewport(nextLevel);
    this.camera = { x: 0, y: 0 };
    this.levelRotation = 0;
    this.rotationTransition = null;
    this.gravityDirection = this.getGravityDirection();
    this._interactionLock = false;
    this.gameState = 'playing';
    this.overworldState = 'level';
    this.overworldTransition = null;
    this.initEntities();
    this.audio?.setBackgroundMusic(this.map?.levelMusicId);
    this.updateUI();
    return true;
  }

  playLevelCutscene(onComplete) {
    if (this.recording.mode === 'playing') return false;
    const currentLevel = this.project.levels.find(level => level.id === this.activeLevelId);
    const cutscene = this.recordings.find(recording =>
      recording.id === currentLevel?.cutsceneRecordingId &&
      Array.isArray(recording.events) &&
      recording.events.length
    );
    if (!cutscene) return false;

    const progress = {
      score: this.score,
      lives: this.lives,
      coins: this.coins,
      inventory: cloneRecordingData(this.inventory),
      flags: cloneRecordingData(this.flags)
    };
    return this.recording.play(cutscene, {
      levelId: cutscene.levelId || this.activeLevelId,
      startInOverworld: !!cutscene.startInOverworld,
      onComplete: () => {
        this.score = progress.score;
        this.lives = progress.lives;
        this.coins = progress.coins;
        this.inventory = progress.inventory;
        this.flags = progress.flags;
        onComplete?.();
      }
    });
  }

  resetForRecording(levelId = this.activeLevelId, startInOverworld = false) {
    clearTimeout(this._gameOverReturnTimer);
    this._gameOverReturnTimer = null;
    this._gameOverRestartPromptShown = false;
    this.hideRestartModal();
    // Restore runtime-mutable level data as well as the player's spawn state.
    for (const level of this.project.levels || []) {
      const initial = this._initialLevelStates.get(level.id);
      if (!initial) continue;
      level.entities = cloneRecordingData(initial.entities);
      level.narrativeNodes = cloneRecordingData(initial.narrativeNodes);
      level.variables = cloneRecordingData(initial.variables);
    }
    this.overworld = cloneRecordingData(this._initialOverworldState);
    this.project.overworld = this.overworld;
    this.refreshOverworldProgress();

    const level = this.project.levels.find(candidate => candidate.id === levelId) ||
      this.project.levels[0];
    if (!level) return false;
    this.map = level;
    this.activeLevelId = level.id;
    this.applyLevelViewport(level);
    this.score = 0;
    this.levelElapsedSeconds = 0;
    const initialLives = Number(this.project.hudConfig?.initialLives);
    this.lives = Number.isFinite(initialLives) ? Math.max(0, initialLives) : 3;
    this.health = this.maxHealth;
    this.coins = 0;
    this.inventory = {};
    this.flags = {};
    for (const key of Object.keys(this.keys)) this.keys[key] = false;
    for (const key of Object.keys(this._touch || {})) this._touch[key] = false;
    this.camera = { x: 0, y: 0 };
    this.shakeTimer = 0;
    this.levelRotation = 0;
    this.rotationTransition = null;
    this.gravityDirection = this.getGravityDirection();
    this._interactionLock = false;
    this._overworldActionLock = false;
    this._overworldMoveLock = false;
    this.overworldCursor = Math.max(
      0,
      (this.overworld?.nodes || []).findIndex(node => node.id === this.overworld?.playerNodeId)
    );
    this.overworldMode = !!startInOverworld &&
      !!this.overworld?.enabled &&
      (this.overworld.nodes || []).length > 0;
    this.overworldState = this.overworldMode ? 'browsing' : 'level';
    this.overworldTransition = null;
    this.gameState = this.overworldMode ? 'overworld' : 'playing';
    this._animState = {};

    if (this.narrative) {
      this.narrative.nodes = this.map.narrativeNodes || [];
      this.narrative.vars = this.map.variables || {};
      this.narrative.onClose = null;
      if (this.narrative.box) this.narrative.box.style.display = 'none';
      this.narrative.choicesEl?.replaceChildren();
    }

    this.initEntities();
    if (!this.overworldMode) this.audio?.setBackgroundMusic(this.map?.levelMusicId);
    this.updateUI();
    return true;
  }

  handlePairedDoor(door) {
    const pairId = door.props?.pairId;
    if (!pairId) return;
    const target = this.goalposts.find(g => g.id === pairId);
    if (target) {
      this.audio.play('goalpost');
      this.player.x = target.x;
      this.player.y = target.y;
      // R140: Reset velocity and grounding to prevent a jump triggered by the 
      // entry input from carrying over to the destination.
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.grounded = true;
      this.camera.x = this.player.x - this.VW / 2;
      this.camera.y = this.player.y - this.VH / 2;
      this.player.invincible = 0.5;
      // Mark target ID to prevent immediate reciprocal warp
      this.player._lastGoalId = target.id;
      // R140: Lock jump on exit so player must re-press the jump key to jump again
      this.player._jumpLocked = true;
    }
  }

  // Movement NPCs draw at native pixel scale: one art pixel = tileSize / 16 px, the same scale a 16px tile gets in a cell.
  sizeMovementNpc(npc) {
    const art = MOVEMENT_NPC_TEMPLATES[npc.subtype];
    if (!art || npc.props?.movement === undefined) return;
    const scale = this.tileSize / 16;
    npc.w = art.width * scale;
    npc.h = art.height * scale;
  }

  // Movement NPCs step along their direction at their speed (tiles per second). Past a map edge they reappear on the opposite side.
  updateMovementNpcs(dt) {
    const ts = this.tileSize;
    const worldW = this.map.width * ts;
    const worldH = this.map.height * ts;
    for (const npc of this.npcs) {
      if (npc._directorControlled || npc.props?.movement !== true) continue;
      const [dx, dy] = MOVEMENT_NPC_DIRECTIONS[npc.props.direction] || MOVEMENT_NPC_DIRECTIONS.right;
      const step = Math.max(0, Number(npc.props.speed) || 0) * ts * dt;
      npc.x += dx * step;
      npc.y += dy * step;
      if (npc.x > worldW) npc.x = -npc.w;
      else if (npc.x + npc.w < 0) npc.x = worldW;
      if (npc.y > worldH) npc.y = -npc.h;
      else if (npc.y + npc.h < 0) npc.y = worldH;
    }
  }

  updateSpawners(dt) {
    for (const ent of this.map.entities) {
      if (ent.subtype === 'npc_spawner') {
        ent._spawnAccum = (ent._spawnAccum || 0) + dt;
        const interval = ent.props?.interval || 5.0;
        if (ent._spawnAccum >= interval) {
          ent._spawnAccum = 0;
          const template = MOVEMENT_NPC_TEMPLATES[ent.props?.npcType];
          const liveCount = this.npcs.filter(n => n.spawnerId === ent.id).length;
          if (template && liveCount < (ent.props.maxSpawn ?? 5)) {
            const spawned = {
              id: 'spawned_npc_' + Math.random(), spawnerId: ent.id,
              type: 'npc', subtype: ent.props.npcType, tileId: template.tileId,
              props: { ...MOVEMENT_NPC_DEFAULT_PROPS },
              x: ent.x * this.tileSize, y: ent.y * this.tileSize, w: this.tileSize, h: this.tileSize,
              vx: 0, vy: 0, grounded: false, animTimer: 0, state: 'idle'
            };
            this.sizeMovementNpc(spawned);
            this.npcs.push(spawned);
          }
        }
      } else if (ent.subtype === 'enemy_spawner') {
        ent._spawnAccum = (ent._spawnAccum || 0) + dt;
        const interval = ent.props?.interval || 5.0;
        if (ent._spawnAccum >= interval) {
          ent._spawnAccum = 0;
          const currentCount = this.enemies.filter(e => e.subtype === ent.props.enemyType && e.alive).length;
          if (currentCount < (ent.props.maxSpawn || 5)) {
            const spawnData = {
              id: 'spawned_' + Math.random(),
              type: 'enemy', subtype: ent.props.enemyType,
              x: ent.x * this.tileSize, y: ent.y * this.tileSize, w: this.tileSize, h: this.tileSize,
              vx: 0, vy: 0, grounded: false, alive: true, direction: -1, timer: 0,
              animTimer: 0, state: 'walk', props: { speed: 2, pattern: 'walk' }
            };
            this.enemies.push(spawnData);
          }
        }
      }
    }
  }

  checkWraps(ent, isPlayer = false, dt = 0.016) {
    const ts = this.tileSize;
    let isOverlappingAnyWrap = false;
    ent.isInsideWrap = false;

    for (const wrap of this.map.entities) {
      if (!wrap.subtype || !wrap.subtype.includes('wrap')) continue;
      if (isPlayer && !wrap.subtype.startsWith('player')) continue;
      if (!isPlayer && !wrap.subtype.startsWith('enemy')) continue;

      const wrapRect = { x: wrap.x * ts, y: wrap.y * ts, w: ts, h: ts };
      if (rectsOverlap(ent, wrapRect)) {
        isOverlappingAnyWrap = true;
        ent.isInsideWrap = true;

        // Debounce: don't warp if we are still inside the target of the last warp
        if (ent._lastWrapId === wrap.id) continue;

        const pairId = wrap.props?.pairId;
        if (!pairId) continue;
        const target = this.map.entities.find(e => e.id === pairId);
        if (!target) continue;

        const dx = (target.x - wrap.x) * ts;
        const dy = (target.y - wrap.y) * ts;

        // R142: Robust crossing detection using actual movement (oldX -> currentX)
        const oldCX = (ent.oldX || ent.x) + ent.w / 2;
        const oldCY = (ent.oldY || ent.y) + ent.h / 2;
        const ecx = ent.x + ent.w / 2;
        const ecy = ent.y + ent.h / 2;

        if (wrap.subtype.includes('_h')) {
          // Wrap from outer edge of cell to opposite edge of target cell
          const wrapLeft = wrap.x * ts;
          const crossedLeft = ent.vx < 0 && oldCX >= wrapLeft && ecx < wrapLeft;

          const wrapRight = (wrap.x + 1) * ts;
          const crossedRight = ent.vx > 0 && oldCX <= wrapRight && ecx > wrapRight;

          if (crossedLeft || crossedRight) {
            const offset = crossedLeft ? (dx + ts) : (dx - ts);
            ent.x += offset;
            ent._lastWrapId = target.id;
            // Restore integer direction state for animation
            if (ent.vx > 0) ent.direction = 1;
            else if (ent.vx < 0) ent.direction = -1;
          }
        } else {
          const wrapTop = wrap.y * ts;
          const crossedUp = ent.vy < 0 && oldCY >= wrapTop && ecy < wrapTop;

          const wrapBottom = (wrap.y + 1) * ts;
          const crossedDown = ent.vy > 0 && oldCY <= wrapBottom && ecy > wrapBottom;

          if (crossedUp || crossedDown) {
            const offset = crossedUp ? (dy + ts) : (dy - ts);
            ent.y += offset;
            ent._lastWrapId = target.id;
          }
        }
        return;
      }
    }

    if (!isOverlappingAnyWrap) {
      ent._lastWrapId = null;
    }
  }
}
