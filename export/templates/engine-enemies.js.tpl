// engine-enemies.js.tpl — Enemy AI, enemy updates, and enemy defeat/respawn (PR53.1).
// Split out of engine.js.tpl. Concatenated before it in every bundle; the methods are
// copied onto Engine.prototype at the end of engine.js.tpl.
class EngineEnemyMethods {
  _getEntityPrefix(ent) {
    const lookupId = ent.baseTileId || ent.tileId;
    if (!lookupId) return null;
    const parts = lookupId.split('_');
    for (let i = parts.length; i > 0; i--) {
      const p = parts.slice(0, i).join('_');
      if (this.entityAnimations[p] || this.characterConfigs[p] || this.enemyBehaviors[p]) return p;
    }
    return null;
  }

  _updateWallWalker(e, dt) {
    const ts = this.tileSize;
    const entityTx = Math.floor((e.x + e.w / 2) / ts);
    const entityTy = Math.floor((e.y + e.h / 2) / ts);

    // Pick the wall once so a walker stays attached to the same side while it
    // travels across a long wall. An explicit wallSide can be supplied by
    // imported projects; otherwise adjacent solid terrain determines it.
    if (!e._wallSide) {
      const explicitSide = e.props?.wallSide;
      const leftSupported = this.isSolid(entityTx - 1, entityTy, false, e.subtype, e);
      const rightSupported = this.isSolid(entityTx + 1, entityTy, false, e.subtype, e);
      e._wallSide = explicitSide === 'right' || explicitSide === 'left'
        ? explicitSide
        : (leftSupported && !rightSupported ? 'left' : (rightSupported && !leftSupported ? 'right' : 'left'));
      e._wallHasSupport = leftSupported || rightSupported;
    }

    const wallTx = e._wallSide === 'right' ? entityTx + 1 : entityTx - 1;
    const hasWallSupport = (testY) => {
      if (!e._wallHasSupport) return true;
      const topRow = Math.floor((testY + 4) / ts);
      const bottomRow = Math.floor((testY + e.h - 4) / ts);
      for (let row = topRow; row <= bottomRow; row++) {
        if (!this.isSolid(wallTx, row, false, e.subtype, e)) return false;
      }
      return true;
    };

    const speed = Math.max(0, Number(e.props?.speed) || 1.5) * 60 * this.physicsScale;
    const direction = e.direction < 0 ? -1 : 1;
    const minY = 0;
    const maxY = Math.max(0, this.map.height * ts - e.h);
    const nextY = e.y + direction * speed * dt;
    const canMove = nextY >= minY && nextY <= maxY && hasWallSupport(nextY);

    e.vx = 0;
    e.vy = direction * speed;
    e.state = 'walk';
    if (canMove) {
      e.y = nextY;
    } else {
      e.y = direction > 0 ? Math.min(maxY, e.y) : Math.max(minY, e.y);
      e.direction = -direction;
      e.vy = -direction * speed;
    }

    // The sprite faces away from the wall: clockwise on a left wall and
    // counter-clockwise on a right wall.
    e.rotation = e._wallSide === 'right' ? 270 : 90;
  }

  _updateCeilingWalker(e, dt) {
    const ts = this.tileSize;
    const ceilingRow = Math.floor((e.y - 1) / ts);

    // A ceiling walker is authored one cell below a solid tile or block.
    // Keep the initial support state so an entity placed in open space still
    // behaves predictably, while supported walkers cannot leave the ceiling.
    if (e._ceilingHasSupport === undefined) {
      const leftCol = Math.floor((e.x + 4) / ts);
      const rightCol = Math.floor((e.x + e.w - 4) / ts);
      e._ceilingHasSupport = false;
      for (let col = leftCol; col <= rightCol; col++) {
        if (this.isSolid(col, ceilingRow, false, e.subtype, e)) {
          e._ceilingHasSupport = true;
          break;
        }
      }
    }

    const hasCeilingSupport = (testX) => {
      if (!e._ceilingHasSupport) return true;
      const leftCol = Math.floor((testX + 4) / ts);
      const rightCol = Math.floor((testX + e.w - 4) / ts);
      for (let col = leftCol; col <= rightCol; col++) {
        if (!this.isSolid(col, ceilingRow, false, e.subtype, e)) return false;
      }
      return true;
    };

    const speed = Math.max(0, Number(e.props?.speed) || 1.5) * 60 * this.physicsScale;
    const direction = e.direction < 0 ? -1 : 1;
    const minX = 0;
    const maxX = Math.max(0, this.map.width * ts - e.w);
    const nextX = e.x + direction * speed * dt;
    const canMove = nextX >= minX && nextX <= maxX && hasCeilingSupport(nextX);

    e.vx = direction * speed;
    e.vy = 0;
    e.state = 'walk';
    if (canMove) {
      e.x = nextX;
    } else {
      e.x = direction > 0 ? Math.min(maxX, e.x) : Math.max(minX, e.x);
      e.direction = -direction;
      e.vx = -direction * speed;
    }

    e.rotation = 180;
  }

  nearestBlockerTarget(player) {
    const px = player.x + player.w / 2;
    let best = null;
    let bestDist = Infinity;
    const targets = (this.goalposts || []).concat((this.items || []).filter(it => !it.collected));
    for (const t of targets) {
      const dist = Math.abs(t.x + this.tileSize / 2 - px);
      if (dist < bestDist) { bestDist = dist; best = t; }
    }
    return best;
  }

  // Blocker walks slowly to stand between the player and the nearest goal or item.
  // Hill and Red Hot Poker groups rise out of the ground together, hold, and sink back.
  updateSegmentedEnemy(e, dt) {
    const ts = this.tileSize;
    const p = this.player;
    const pcx = p.x + p.w / 2;
    const near = Math.abs(pcx - (e.x + ts / 2)) < ts * 6;
    if (near !== e._wasNear) e._faceTimer = 0;
    e._wasNear = near;
    e._faceTimer = (e._faceTimer || 0) + dt;
    e._angryTimer = Math.max(0, (e._angryTimer || 0) - dt);
    if (e._stunned) {
      e._stunTimer -= dt;
      if (e._stunTimer <= 0) { e._stunned = false; e._stunTimer = 0; }
    }
    if (e.subtype === 'kenney16_blocker') {
      let vx = 0;
      const target = e._stunned ? null : this.nearestBlockerTarget(p);
      if (target) {
        const tcx = target.x + ts / 2;
        const standCx = pcx < tcx ? tcx - ts * 2 : tcx + ts * 2;
        const dx = standCx - (e.x + ts / 2);
        if (Math.abs(dx) > 2) vx = Math.sign(dx) * (e.props?.speed || 0.35) * 60 * this.physicsScale;
      }
      e.vx = vx;
      e.x += vx * dt;
      if (vx) {
        e.direction = Math.sign(vx);
        e._walkPhase = (e._walkPhase || 0) + Math.abs(vx) * dt * 0.08;
      }
      e.vy += this.gravity * dt;
      this.resolveCollisions(e, dt);
      e._face = e._stunned ? 'stunned' : e._angryTimer > 0 ? 'angry' : near ? 'aghast' : ((e._faceTimer % 6) < 0.8 ? 'laugh' : 'happy');
      return;
    }
    const full = e._full || (e._segments + 1) * ts;
    if (!e._stunned) e._popT = ((e._popT || 0) + dt) % 3.6;
    const t = e._popT || 0;
    const k = t < 1 ? 0 : t < 1.4 ? (t - 1) / 0.4 : t < 3.2 ? 1 : Math.max(0, 1 - (t - 3.2) / 0.4);
    e.vx = 0;
    e.vy = 0;
    e.h = k * full;
    e.y = e._baseY - e.h;
    e._face = e._stunned ? 'stunned' : e._angryTimer > 0 ? 'hurt' : !near ? 'noface' : e._faceTimer < 0.8 ? 'aghast' : (Math.floor(e._faceTimer / 1.5) % 2 ? 'joy' : 'happy');
  }

  isWaterAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return false;
    // Logical water is independent of sprite layers and never renders in a game.
    if ((this.map.entities || []).some(e => e.type === 'logic' && e.subtype === 'water' &&
        Math.floor(e.x) === tx && Math.floor(e.y) === ty)) return true;
    return (this.map.layers || []).some(layer => layer.type === 'tile' && layer.visible !== false &&
      this.tileFlags?.[layer.data?.[ty]?.[tx]]?.liquid === true);
  }

  updateFish(e, dt) {
    const ts = this.tileSize;
    if (!e._waterOrigin) {
      const tx = Math.floor((e.x + e.w / 2) / ts);
      const ty = Math.floor((e.y + e.h / 2) / ts);
      if (!this.isWaterAt(tx, ty)) { e.alive = false; return; }
      e._waterOrigin = { x: e.x, y: e.y };
      e.direction = Number(e.props?.direction) < 0 ? -1 : (e.direction || 1);
    }
    if (e.subtype === 'fish_purple' || e.props?.pattern === 'attack') {
      const oldY = e.y;
      const jump = Math.max(0, Math.sin(e.timer * 1.5));
      e.x = e._waterOrigin.x;
      e.y = e._waterOrigin.y - jump * ts * 2.5;
      e.vx = 0;
      e.vy = dt > 0 ? (e.y - oldY) / dt : 0;
      e.state = jump === 0 ? 'swim' : e.vy < 0 ? 'attack' : 'dive';
    } else {
      e.y = e._waterOrigin.y;
      e.vy = 0;
      const speed = Math.max(0, Number(e.props?.speed ?? 1)) * 60 * this.physicsScale;
      let distance = speed * dt;
      // Small steps prevent a fast fish from tunnelling across a dry gap.
      while (distance > 0.0001) {
        const step = Math.min(distance, ts / 4);
        const nextX = e.x + e.direction * step;
        const frontX = nextX + (e.direction > 0 ? e.w - 0.001 : 0);
        const row = Math.floor((e.y + e.h / 2) / ts);
        if (!this.isWaterAt(Math.floor(frontX / ts), row)) {
          e.direction *= -1;
          break;
        }
        e.x = nextX;
        distance -= step;
      }
      e.vx = e.direction * speed;
      e.state = 'swim';
    }
    e.tileId = this.resolveEntityTileId(e);
  }

  // Rope tile id at a cell (first match across tile layers, JS and Lua alike), or null.
  _ropeTileAt(cx, cy) {
    for (const layer of this.map.layers) {
      if (layer.type === 'tile' && layer.data[cy]?.[cx]?.startsWith('rope')) return layer.data[cy][cx];
    }
    return null;
  }

  // Hazardous riders (Clyde and Saws) kill vulnerable enemies they overlap.
  _killVictimsOnContact(e) {
    const victimSubtypes = ['goomba', 'koopa', 'piranha', 'ladybug', 'frog', 'fish_', 'worm', 'mouse', 'snail', 'barnacle'];
    for (const target of this.enemies) {
      const isVulnerable = target.props?.requiresWater || victimSubtypes.some(s => target.subtype.includes(s));
      if (target.alive && !target._dying && isVulnerable && target !== e) {
        if (rectsOverlap(e, target)) {
          this._spawnDrop(target);
          this.markEnemyDead(target);
          this.playSlot(target, 'defeatedSoundId', 'enemy_die');
        }
      }
    }
  }

  // Clyde and Track Saws (rope riders, engine-level.js.tpl): on a rope they walk along it and reverse at its end; off a rope they stand still.
  _updateClyde(e, dt) {
    const ts = this.tileSize;
    e.state = 'walk';
    this._killVictimsOnContact(e);
    const cx = Math.floor((e.x + ts / 2) / ts);
    const cy = Math.floor((e.y + ts / 2) / ts);
    const ropeTile = this._ropeTileAt(cx, cy);
    if (ropeTile) this._followRope(e, dt, cx, cy, ropeTile);
    else { e.vx = 0; e.vy = 0; } // Clyde is always a hazard (engine-level.js.tpl)
    e.tileId = this.resolveEntityTileId(e);
  }

  // Rope walking for Clyde (and Track Saws): horizontal ropes (rot90/rot270) run along x, others along y.
  _followRope(e, dt, cx, cy, ropeTile) {
    const ts = this.tileSize;
    const spd = (e.props?.speed || 3) * 60 * this.physicsScale;
    const dir = e.direction || 1;
    const isHorizontal = ropeTile?.includes('rot90') || ropeTile?.includes('rot270');
    if (isHorizontal) {
      e.vx = dir * spd; e.vy = 0;
      const nextX = Math.floor((e.x + ts/2 + (dir * ts/2)) / ts);
      let hasNext = false;
      for (const layer of this.map.layers) {
        const tid = (layer.type === 'tile' && layer.data[cy]) ? layer.data[cy][nextX] : null;
        if (tid && tid.startsWith('rope')) { hasNext = true; break; }
      }
      if (!hasNext) { e.direction = -dir; e.vx = -e.vx; }
    } else if (ropeTile) {
      e.vy = dir * spd; e.vx = 0;
      const nextY = Math.floor((e.y + ts/2 + (dir * ts/2)) / ts);
      let hasNext = false;
      for (const layer of this.map.layers) {
        const tid = (layer.type === 'tile' && layer.data[nextY]) ? layer.data[nextY][cx] : null;
        if (tid && tid.startsWith('rope')) { hasNext = true; break; }
      }
      if (!hasNext) { e.direction = -dir; e.vy = -e.vy; }
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
  }

  _updateHillBully(e, dt) {
    const ts = this.tileSize;
    // Hill Bully: chases player horizontally, grows taller when player is above
    if (!e._origin) e._origin = { x: e.x, y: e.y };
    const px_hill = this.player.x + this.player.w/2;
    const py_hill = this.player.y + this.player.h/2;
    const dist_hill = Math.abs(px_hill - (e.x + ts/2));

    // Detect player proximity
    const isNear = dist_hill < ts * 8;
    if (isNear) {
      e.state = 'chase';
      e.tileId = 'hill_top_smile';
      // Chase horizontally
      const dir_hill = px_hill > (e.x + ts/2) ? 1 : -1;
      const blockedDirection = e._edgeBlockedDirection === dir_hill;
      e.vx = blockedDirection ? 0 : dir_hill * (e.props?.speed || 1.5) * 0.25 * 60 * this.physicsScale;
      e.direction = dir_hill;

      // Grow taller when player is above
      const playerAbove = py_hill < e.y;
      if (playerAbove) {
        // Stack body segments up to the row the player is standing on.
        const targetHeight = Math.max(1, Math.round(e.y / ts) - Math.floor(py_hill / ts) + 1);
        if (e._height < targetHeight) {
          e._height = Math.min(targetHeight, e._height + 0.5 * dt);
        }
      } else {
        if (e._height > 1) {
          e._height = Math.max(1, e._height - 0.5 * dt);
        }
      }
    } else {
      e.state = 'idle';
      e.tileId = 'hill_top';
      e.vx = 0;
      if (e._height > 1) {
        e._height = Math.max(1, e._height - 1 * dt);
      }
    }

    // Must have terrain beneath
    const belowTile = Math.floor((e.y + e.h + 1) / ts);
    const belowTx = Math.floor((e.x + ts/2) / ts);
    const lookAheadX = e.x + (e.vx >= 0 ? e.w + 2 : -2);
    const edgeLeft = Math.floor(lookAheadX / ts);
    const edgeRight = Math.floor((lookAheadX + Math.max(1, e.w - 2)) / ts);
    const hasEdgeSupport = this.isSolid(edgeLeft, belowTile, true) || this.isSolid(edgeRight, belowTile, true);
    if (!this.isSolid(belowTx, belowTile, true) || (Math.abs(e.vx) > 0 && !hasEdgeSupport)) {
      // N24: reverse at a terrain edge instead of walking into a fall.
      e.vx = 0;
      e._edgeBlockedDirection = e.direction;
      e.direction *= -1;
      e.state = 'turn';
    } else {
      e._edgeBlockedDirection = null;
      e.vy = 0;
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.tileId = this.resolveEntityTileId(e);
  }

  updateEnemies(dt) {
    const ts = this.tileSize;
    // Drop spent Rocky Roads hazards (flames) so the array does not grow.
    if (this.enemies.some(e => !e.alive && rrIsHazard(e))) this.enemies = this.enemies.filter(e => e.alive || !rrIsHazard(e));
    for (const e of this.enemies) {
      if (e._directorControlled) continue;
      if (!e.alive) { this.updateEnemyRespawn(e, dt); continue; }
      // First live update: keep the spawn state so props.respawn can restore it.
      if (!e._respawnSnap && e.props?.respawn && !rrIsHazard(e) && !e._segments) e._respawnSnap = this.snapshotEnemy(e);
      if (rrIsHazard(e)) { rrUpdateHazard(this, e, dt); continue; }
      if (rrIsFireSlime(e)) rrFireSlimeTrail(this, e);
      if (isSlimeSlickEnemy(e) && !e._dying) slimeSlickTrail(this, e);
      if (!e._dying) slimeOverlayTrail(this, e);
      if (e._segments && !e._dying) { this.updateSegmentedEnemy(e, dt); continue; }
      if (e._dying) {
        e._deathTimer -= dt;
        if (e._deathTimer <= 0) this.retireEnemy(e);
        else {
          e.animTimer = (e.animTimer || 0) + dt;
          e.tileId = this.resolveEntityTileId(e);
        }
        continue;
      }
      if (e._stunned && STOMPER_ENEMY_SUBTYPES.has(e.subtype)) {
        e._stunElapsed = (Number(e._stunElapsed) || 0) + dt;
        e._stunTimer -= dt;
        e.vx = 0;
        e.vy = 0;
        if (e._stunTimer <= 0) {
          e._stunned = false;
          e._stunTimer = 0;
          e.state = e.subtype === 'stomper_flyer' ? 'fly' : 'walk';
          e.tileId = e.baseTileId;
        } else {
          e.state = 'stunned';
          e.tileId = this.resolveEntityTileId(e);
        }
        continue;
      }

      // Invisible turn-around zones: reverse direction when first overlapping one
      if (this.turnZones.length) {
        let zone = null;
        for (const z of this.turnZones) {
          if (rectsOverlap(e, z)) { zone = z; break; }
        }
        if (zone && e._turnZone !== zone) {
          e._turnZone = zone;
          e.direction = -e.direction;
        } else if (!zone) {
          e._turnZone = null;
        }
      }

      e.preventTurnaround = !!e.isInsideWrap;

      e.timer += dt;
      e.animTimer = (e.animTimer || 0) + dt;

      if (e.subtype?.startsWith('fish_') || e.props?.requiresWater) {
        this.updateFish(e, dt);
        continue;
      }

      if (e.subtype === 'stomper_projectile') {
        e.tileId = this.resolveEntityTileId(e);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        const tx = Math.floor((e.x + e.w / 2) / ts);
        const ty = Math.floor((e.y + e.h / 2) / ts);
        if (e.x + e.w < 0 || e.x > this.map.width * ts || e.y + e.h < 0 || e.y > this.map.height * ts || this.isSolid(tx, ty)) {
          e.alive = false;
        }
        continue;
      }

      if (e.props?.walkerOrientation === 'wall' || e.subtype === 'slime_wall' || e.subtype === 'snail_wall') {
        this._updateWallWalker(e, dt);
        e.tileId = this.resolveEntityTileId(e);
        this.checkWraps(e, false, dt);
        continue;
      }
      if (e.props?.walkerOrientation === 'ceiling' || e.subtype === 'slime_ceiling' || e.subtype === 'snail_ceiling') {
        this._updateCeilingWalker(e, dt);
        e.tileId = this.resolveEntityTileId(e);
        this.checkWraps(e, false, dt);
        continue;
      }

      // Piranha/Barnacle Special behavior
      if (e.isPiranha) {
        e._piranhaTimer += dt;
        const cycle = 4.0;
        const t = e._piranhaTimer % cycle;
        const outDist = this.tileSize * 0.9;
        if (t < 1.0) { e.y = e._piranhaOriginY - (t * outDist); e.state = 'attack'; }
        else if (t < 2.5) { e.y = e._piranhaOriginY - outDist; e.state = 'attack'; }
        else if (t < 3.5) { e.y = e._piranhaOriginY - ((3.5 - t) * outDist); e.state = 'attack'; }
        else { e.y = e._piranhaOriginY; e.state = 'idle'; }
        e.tileId = this.resolveEntityTileId(e);
        continue;
      }

      // Exit phase (Straight vertical pop-up)
      if (e.isExitingBlock) {
        e.vx = 0;
        if (!e.isInsideWrap && !e._conveyorCarried && !e._ignoreGravity) e.vy += this.gravity * dt;
        this.resolveCollisions(e, dt);
        if (e.grounded || (e.props?.pattern === 'fly' && e.vy >= 0)) {
          e.isExitingBlock = false;
          if (e.props?.pattern === 'fly') e.vy = 0;
        }
        e.tileId = this.resolveEntityTileId(e);
        continue;
      }
      
      const cx = Math.floor((e.x + ts / 2) / ts);
      const cy = Math.floor((e.y + ts / 2) / ts);
      const ropeTile = this._ropeTileAt(cx, cy);
      const onRope = !!ropeTile;

      if (e.subtype === 'pop_up_spikes') {
        // Keep spikes tucked just behind their placement cell until the
        // player approaches, then ease them outward in their facing
        // direction. The moving entity rectangle doubles as the hazard
        // bounds, so retracted spikes are harmless until they emerge.
        const origin = e._popUpOrigin || { x: e.x, y: e.y };
        const direction = e._popUpDirection || getDropDirection(e);
        if (/spikes-(small|tall)$/.test(e.tileId || '')) {
          // Kenney 16x16 spikes are fixed hazards that stay in their placed cell.
          e.x = origin.x;
          e.y = origin.y;
          e.vx = 0;
          e.vy = 0;
          e.tileId = this.resolveEntityTileId(e);
          continue;
        }
        const range = Number(e.props?.triggerRange) || 4;
        const popUpSpeed = Math.max(0.5, Number(e.props?.popUpSpeed) || 10);
        const playerCX = this.player.x + this.player.w / 2;
        const playerCY = this.player.y + this.player.h / 2;
        const originCX = origin.x + ts / 2;
        const originCY = origin.y + ts / 2;
        const near = Math.abs(playerCX - originCX) <= range * ts &&
          Math.abs(playerCY - originCY) <= (range + 1) * ts;
        const target = near ? 1 : 0;
        const amount = e._popUpAmount || 0;
        e._popUpAmount = Math.max(0, Math.min(1,
          amount + (target - amount) * Math.min(1, dt * popUpSpeed)
        ));
        const inset = ts * (1 - e._popUpAmount);
        e.x = origin.x + (direction === 'left' ? inset : direction === 'right' ? -inset : 0);
        e.y = origin.y + (direction === 'up' ? inset : direction === 'down' ? -inset : 0);
        e.vx = 0;
        e.vy = 0;
        e.tileId = this.resolveEntityTileId(e);
        continue;
      }

      if (e.subtype === 'hill_bully') {
        this._updateHillBully(e, dt);
      } else if (e.subtype === 'clyde' || e.isTrackSaw) {
        this._updateClyde(e, dt);
      } else if (e.subtype === 'moving_platform') {
        e.state = 'walk';

        this._killVictimsOnContact(e);

        if (e.subtype === 'moving_platform') {
          if (!e._origin) e._origin = { x: e.x, y: e.y };
          const totalRange = (e.props?.range || 4) * ts;
          const speed = (e.props?.speed || 0.5);
          const axis = e.props?.axis || 'horizontal';
          const startDir = e.props?.startDir || (axis === 'horizontal' ? 'right' : 'down');
          
          const oldX = e.x;
          const oldY = e.y;

          // Smooth oscillation from 0 to 1 and back to 0
          const progress = (1 - Math.cos(e.timer * speed)) * 0.5;
          const offset = progress * totalRange;
          const multiplier = (startDir === 'left' || startDir === 'up') ? -1 : 1;

          if (axis === 'horizontal') {
            e.x = e._origin.x + (offset * multiplier);
            e.vx = (e.x - oldX) / dt;
            e.vy = 0;
          } else {
            e.y = e._origin.y + (offset * multiplier);
            e.vy = (e.y - oldY) / dt;
            e.vx = 0;
          }
          
          // Carry player
          const onTop = this._rideCarrier === e && this.player.vy >= 0 && 
                        this.player.x + this.player.w > e.x + 2 && 
                        this.player.x < e.x + e.w - 2 &&
                        Math.abs((this.player.y + this.player.h) - e.y) < 10;
          if (onTop) {
            const dx = e.x - oldX;
            const dy = e.y - oldY;
            
            const oldVX = this.player.vx;
            const oldVY = this.player.vy;

            // Move player horizontally with platform
            if (dx !== 0) {
              this.player.x += dx;
              // Set artificial velocity sign so PhysicsCore checks for clipping in the direction of platform movement
              this.player.vx = dx; 
              this.resolveCollisions(this.player, 0, true);
              this.player.vx = oldVX;
            }

            if (axis === 'vertical') {
              this.player.y = e.y - this.player.h;
              // If platform is moving UP, check if player is being squashed against a ceiling
              if (dy < 0) {
                this.player.vy = dy;
                this.resolveCollisions(this.player, 0, true);
                this.player.vy = oldVY;
              } else {
                this.player.vy = 0;
                this.player.grounded = true;
              }
            }
          }
          e.state = 'walk';
        }
        e.tileId = this.resolveEntityTileId(e);
      } else {
        const spd = (e.props?.speed || 2) * 60 * this.physicsScale;
        if (e.subtype === 'blynken' || e.subtype === 'wynken' || e.subtype === 'falling_spikes' || e.subtype === 'steppable_block' || e.subtype === 'nod' || e.subtype === 'chain_block' || e.subtype === 'floating_platform' || e.subtype === 'falling_brick_spike' || e.subtype === 'lava_fireball' || e.subtype === 'brick_fireball' || e.subtype === 'falling_grey_block' || e.subtype === 'yellow_block_ladder') {
          if (!e._origin) e._origin = { x: e.x, y: e.y };
          e.state = e.state || 'idle';
          
          const px = Math.floor((this.player.x + this.player.w/2) / ts);
          const tx = Math.floor((e.x + e.w/2) / ts);
          const range = e.props?.triggerRange || 4;

          if (e.subtype === 'chain_block' && e.state === 'idle') {
            const direction = getDropDirection(e);
            const playerY = Math.floor((this.player.y + this.player.h / 2) / ts);
            const entityY = Math.floor((e.y + e.h / 2) / ts);
            const closeAlongAxis = Math.abs(px - tx) < range;
            const closeAlongRow = Math.abs(playerY - entityY) < range;
            const approachedFromDirection = direction === 'down'
              ? closeAlongAxis && this.player.y > e.y - ts * 1.5
              : direction === 'up'
                ? closeAlongAxis && this.player.y + this.player.h < e.y + e.h + ts * 1.5
                : direction === 'left'
                  ? closeAlongRow && this.player.x + this.player.w < e.x + e.w + ts * 1.5
                  : closeAlongRow && this.player.x > e.x - ts * 1.5;
            if (approachedFromDirection) {
              e.state = 'shaking'; e._shakeTime = 0.6;
            }
            continue;
          }

          if (e.subtype === 'falling_brick_spike' && e.state === 'idle') {
            if (Math.abs(px - tx) < range && this.player.y > e.y - ts * 1.5) {
              e.state = 'shaking'; e._shakeTime = 0.6;
              this.obstacles.push({
                type: 'obstacle', subtype: 'grey_brick_block',
                x: e._anchorX, y: e._anchorY, w: ts, h: ts,
                alive: true, destroyed: false,
                tileId: e.props?.kenney16BrickTileId || 'bricks_grey',
                baseTileId: e.props?.kenney16BrickTileId || 'bricks_grey',
                state: 'idle', animTimer: 0, hit: false, _unbreakable: true,
                // Keep the fixed anchor solid for the player, but don't let
                // the moving brick collide with the anchor it came from.
                _anchorFor: e.id
              });
            }
            continue;
          }

          // Jumping lava fireballs: rise props.jumpDistance tiles, drop back to the
          // origin, and loop. The gate accepts 'jump' too; a leap must not freeze the loop.
          if (e.subtype === 'lava_fireball' && (e.state === 'idle' || e.state === 'jump')) {
            e._timer += dt;
            // Jump out of lava periodically
            const jumpInterval = 2.0;
            const jumpDuration = 0.8;
            const jumpDistance = Math.max(1, Number(e.props?.jumpDistance) || 3);
            const phase = e._timer % jumpInterval;
            if (phase < jumpDuration) {
              // Arc upward from origin
              const progress = phase / jumpDuration;
              const arcHeight = ts * jumpDistance;
              e.y = e._originY - Math.sin(progress * Math.PI) * arcHeight;
              e.x += Math.sin(progress * Math.PI * 2) * 20 * dt;
              e._rotation = Math.floor((e.animTimer || 0) / 0.15) % 4;
              e.state = 'jump';
            } else {
              e.y = e._originY;
              e.x = e._origin.x || e.x;
              e.state = 'idle';
            }
            continue;
          }

          if (e.subtype === 'brick_fireball' && e.state === 'idle') {
            e._angle = (e._angle || 0) + (e.props?.orbitSpeed || 2) * dt;
            // Orbit the fireball around the brick
            const orbitRadius = ts * 0.8;
            const fx = e.x + ts/2 + Math.cos(e._angle) * orbitRadius;
            const fy = e.y + ts/2 + Math.sin(e._angle) * orbitRadius;
            e._fireballX = fx;
            e._fireballY = fy;
            e._rotation = Math.floor((e.animTimer || 0) / 0.15) % 4;
            // Check fireball collision with player
            const fbRect = { x: fx - ts/2, y: fy - ts/2, w: ts, h: ts };
            if (this.player && this.player.invincible <= 0 && rectsOverlap(getPlayerDamageHitbox(this.player), fbRect)) {
              this.killPlayer();
            }
            continue;
          }

          if (e.subtype === 'yellow_block_ladder' && e.state === 'idle') {
            const headRect = { x: this.player.x + 4, y: this.player.y - 2, w: this.player.w - 8, h: 6 };
            if (rectsOverlap(headRect, { x: e.x, y: e.y + ts - 8, w: e.w, h: 8 })) {
              e.state = 'extending';
              e._ladderHeight = 0;
              e._ladderTarget = e.props?.ladderHeight || 5;
              this.playSlot(e, 'ladderReleaseSoundId', 'block_hit');
              // Spawn contents (if not ladder-only)
              const contents = e.props?.contents || 'ladder';
              if (contents !== 'ladder' && contents !== 'metal_ladder' && !this.releaseBlockEntity(e, contents)) {
                if (contents.startsWith('coin')) {
                  this.coins++;
                  this.inventory[contents] = (this.inventory[contents] || 0) + 1;
                  this.score += 100;
                  this.audio.play('collect_coin');
                }
                this.items.push({
                  type: 'item', subtype: contents,
                  x: e.x, y: e.y - 12, w: this.tileSize, h: this.tileSize,
                  vx: 0, vy: -400 * this.physicsScale, grounded: false,
                  animTimer: 0, state: 'idle',
                  tileId: contentTileId(contents), baseTileId: contentTileId(contents),
                  isPopping: contents.startsWith('coin'), life: 0.5,
                  isExitingBlock: !contents.startsWith('coin')
                });
              }
            }
            continue;
          }

          if (e.subtype === 'falling_grey_block' && e.state === 'idle') {
            if (Math.abs(px - tx) < (e.props?.triggerRange || 4) && this.player.y > e.y - ts * 0.5) {
              e.state = 'shaking'; e._shakeTime = 0.5;
            }
            continue;
          }

          if (e.subtype === 'nod') {
            // Nod behavior: sink slowly while player is on top, return slowly otherwise
            const onTop = this.player.vy >= 0 && 
                          this.player.x + this.player.w > e.x + 4 && 
                          this.player.x < e.x + e.w - 4 &&
                          Math.abs((this.player.y + this.player.h) - e.y) < 6;

            const sinkSpeed = 40; 
            const returnSpeed = 30;

            if (onTop) {
              const targetY = e._origin.y + this.tileSize;
              if (e.y < targetY) {
                const bx1 = Math.floor(e.x / ts), bx2 = Math.floor((e.x + e.w - 1) / ts);
                const by = Math.floor((e.y + e.h + 1) / ts);
                // R127: Nod ignores other hazards for floor checks while sinking
                const room = !this.isSolid(bx1, by, true, e.subtype) && !this.isSolid(bx2, by, true, e.subtype);
                if (room) {
                  e.y = Math.min(targetY, e.y + sinkSpeed * dt);
                  // Push player down with the block
                  this.player.y = e.y - this.player.h;
                }
              }
            } else if (e.y > e._origin.y) {
              e.y = Math.max(e._origin.y, e.y - returnSpeed * dt);
            }
            e.state = onTop ? 'walk' : 'idle';
          } else if (e.subtype === 'floating_platform') {
            const onTop = this.player.vy >= 0 && 
                          this.player.x + this.player.w > e.x + 4 && 
                          this.player.x < e.x + e.w - 4 &&
                          Math.abs((this.player.y + this.player.h) - e.y) < 6;

            const isSitting = onTop && Math.abs(this.player.vx) < 50;
            const sinkSpeed = 25; 
            const returnSpeed = 35;
            const maxSink = this.tileSize * 0.4;

            if (isSitting) {
              if (e.y < e._origin.y + maxSink) {
                const bx1 = Math.floor(e.x / ts), bx2 = Math.floor((e.x + e.w - 1) / ts);
                const by = Math.floor((e.y + e.h + 1) / ts);
                // R127: Platform ignores hazards for floor checks while sinking
                const room = !this.isSolid(bx1, by, true, e.subtype) && !this.isSolid(bx2, by, true, e.subtype);
                if (room) {
                  e.y = Math.min(e._origin.y + maxSink, e.y + sinkSpeed * dt);
                  this.player.y = e.y - this.player.h;
                }
              }
            } else if (e.y > e._origin.y) {
              e.y = Math.max(e._origin.y, e.y - returnSpeed * dt);
            }
            e.state = onTop ? 'walk' : 'idle';
          } else if (e.state === 'idle') {
            if (e.subtype === 'steppable_block') {
              // Steppable block countdown starts when player is on top
              const onTop = this.player.vy >= 0 && 
                            this.player.x + this.player.w > e.x + 2 && 
                            this.player.x < e.x + e.w - 2 &&
                            Math.abs((this.player.y + this.player.h) - e.y) < 5;
              if (onTop) {
                e.state = 'counting';
                // R114: Use dedicated countdown property to avoid conflicts with global timer increment.
                e.countdown = e.props?.timer || 3.0;
              }
            } else {
              // Fix trigger: ensure player is horizontally close AND actually below the block's current y level
              if (Math.abs(px - tx) < range && this.player.y > e.y - ts * 0.5) {
                if (e.subtype === 'falling_spikes') {
                  e.state = 'shaking'; e._shakeTime = 1.0;
                } else {
                  e.state = 'falling'; e.vy = 0;
                }
              }
            }
          } else if (e.state === 'counting') {
            // R114: Count down with a 250ms interval (4 units per second).
            e.countdown -= dt * 4;
            if (e.countdown < 0) {
              e.countdown = 0;
              e.state = 'falling';
              e.vy = 0;
            }
          } else if (e.state === 'shaking') {
            e._shakeTime -= dt;
            e.xOffset = (Math.random() - 0.5) * 4;
            if (e._shakeTime <= 0) {
              if (e.subtype === 'falling_brick_spike') {
                e.state = 'falling';
                e.vy = 0;
                e.vx = 0;
                e.xOffset = 0;
                // Set velocity based on drop direction
                const dir = getDropDirection(e);
                if (dir === 'down') { e.vy = 800 * this.physicsScale; }
                else if (dir === 'up') { e.vy = -800 * this.physicsScale; }
                else if (dir === 'left') { e.vx = -800 * this.physicsScale; }
                else if (dir === 'right') { e.vx = 800 * this.physicsScale; }
                e._ignoreGravity = dir === 'up';
              } else if (e.subtype === 'chain_block') {
                e.state = 'falling';
                e.vx = 0;
                e.vy = 0;
                e.xOffset = 0;
                const dir = getDropDirection(e);
                if (dir === 'up') e.vy = -800 * this.physicsScale;
                else if (dir === 'left') e.vx = -800 * this.physicsScale;
                else if (dir === 'right') e.vx = 800 * this.physicsScale;
              } else if (e.subtype === 'falling_grey_block') {
                e.state = 'falling'; e.vy = 600 * this.physicsScale; e.xOffset = 0;
              } else {
                e.state = 'falling'; e.vy = 0; e.xOffset = 0;
              }
            }
          } else if (e.state === 'falling') {
            const dir = getDropDirection(e);
            let hit = false;
            const mapPixelWidth = Math.max(0, this.map.width * ts);
            const mapPixelHeight = Math.max(0, this.map.height * ts);
            const maxEntityX = Math.max(0, mapPixelWidth - e.w);
            const maxEntityY = Math.max(0, mapPixelHeight - e.h);

            if (dir === 'right' || dir === 'left') {
              e.x += e.vx * dt;
              // isSolid only inspects tiles/entities, so an open level has no
              // collision cell at its outer edge. Stop there explicitly or a
              // horizontal spike can travel forever and grow an unbounded
              // chain trail in the renderer.
              if (dir === 'right' && e.x >= maxEntityX) {
                e.x = maxEntityX;
                hit = true;
              } else if (dir === 'left' && e.x <= 0) {
                e.x = 0;
                hit = true;
              } else {
                const side = dir === 'right' ? Math.floor((e.x + e.w) / ts) : Math.floor(e.x / ts) - 1;
                const checkY = [Math.floor(e.y / ts), Math.floor((e.y + e.h - 0.5) / ts)];
                for (const cy of checkY) {
                  // Pass the mover as callerEntity so its own (fractional) footprint
                  // is not mistaken for the wall ahead of it when moving right.
                  if (this.isSolid(side, cy, true, null, e)) {
                    e.x = dir === 'right' ? side * ts - e.w : (side + 1) * ts;
                    hit = true; break;
                  }
                }
              }
            } else if (dir === 'up') {
              // This is a ballistic launch, not a gravity-driven fall.
              // Keep the upward velocity fixed for the whole animation.
              e._ignoreGravity = true;
              e.vy = -800 * this.physicsScale;
              e.y += e.vy * dt;
              if (e.y <= 0) {
                e.y = 0;
                hit = true;
              } else {
                // The cell containing the moving block's top edge is the next
                // ceiling cell to test. Subtracting one skipped that cell and
                // made upward blocks tunnel through ceilings.
                const top = Math.floor(e.y / ts);
                const checkX = [Math.floor(e.x / ts), Math.floor((e.x + e.w - 0.5) / ts)];
                for (const cx of checkX) {
                  if (this.isSolid(cx, top, false, null, e)) {
                    e.y = (top + 1) * ts;
                    hit = true; break;
                  }
                }
                if (!hit) {
                  for (const other of [...this.enemies, ...this.obstacles]) {
                    if (other.alive !== false && other !== e && other._anchorFor !== e.id) {
                      if (rectsOverlap({ x: e.x, y: e.y - 1, w: e.w, h: e.h }, other)) {
                        e.y = other.y + other.h;
                        hit = true; break;
                      }
                    }
                  }
                }
              }
            } else {
              // Vertical movement: gravity, downward collision
              if (!e.isInsideWrap) {
                e.vy += (e.subtype === 'falling_spikes' ? 600 : (e.subtype === 'chain_block' ? 1800 : 1200)) * this.physicsScale * dt;
              }
              e.y += e.vy * dt;
              if (dir === 'down' && e.y >= maxEntityY) {
                e.y = maxEntityY;
                hit = true;
              } else {
                const b = Math.floor((e.y + e.h) / ts);
                const checkX = [Math.floor(e.x / ts), Math.floor((e.x + e.w - 0.5) / ts)];
                if (e.vy > 0) {
                  for (const cx of checkX) {
                    if (this.isSolid(cx, b, true)) { 
                      e.y = b * ts - e.h; hit = true; break; 
                    }
                  }
                  if (!hit) {
                    const blockSubtypes = ['blynken', 'wynken', 'falling_spikes', 'stomper_spike_block', 'stomper_spike_block_up', 'stomper_spike_block_down', 'stomper_spike_block_left', 'stomper_spike_block_right', 'stomper_shooting_block', 'stomper_shooting_block_up', 'stomper_shooting_block_down', 'stomper_shooting_block_left', 'stomper_shooting_block_right', 'stomper_bridge_platform', 'steppable_block', 'nod', 'coin_block', 'heart_block', 'enemy_block', 'yellow_block', 'grey_brick_block', 'brown_brick_block', 'brown_plank_crate', 'brown_planks_crate', 'brown_crate', 'brown_warning_crate', 'stomper_crate', 'stomper_breakable_brick'];
                    for (const other of [...this.enemies, ...this.obstacles]) {
                      if (other.alive !== false && blockSubtypes.includes(other.subtype) &&
                          other !== e && other._anchorFor !== e.id) {
                        if (rectsOverlap({ x: e.x, y: e.y + 1, w: e.w, h: e.h }, other)) {
                          e.y = other.y - e.h; hit = true; break;
                        }
                      }
                    }
                  }
                }
              }
            }
            if (hit) {
              e.vy = 0; 
              this.audio.play('block_hit');
              
              if (e.subtype === 'blynken' || e.subtype === 'wynken' || e.subtype === 'chain_block' || e.subtype === 'floating_platform' || e.subtype === 'falling_brick_spike' || e.subtype === 'falling_grey_block') {
                this.shakeTimer = 0.25;
              }

              // Kill nearby ground enemies (collateral damage)
              const impactRange = ts * 1.5;
              const excludedSubtypes = ['blynken', 'wynken', 'saw', 'track_saw', 'steppable_block', 'nod', 'floating_platform', 'moving_platform', 'chain_block', 'brick_fireball', 'lava_fireball', 'falling_grey_block', 'yellow_block_ladder'];
              for (const target of this.enemies) {
                if (target.alive && !target._dying && target !== e && !isIndestructibleSpike(target) && !excludedSubtypes.includes(target.subtype)) {
                  const dx = Math.abs((e.x + e.w / 2) - (target.x + target.w / 2));
                  const dy = Math.abs((e.y + e.h / 2) - (target.y + target.h / 2));
                  if (dx < impactRange && dy < impactRange) {
                    this._spawnDrop(target);
                    this.markEnemyDead(target);
                    this.playSlot(target, 'defeatedSoundId', 'enemy_die');
                    // No points awarded for environmental kills
                  }
                }
              }

              if (e.subtype === 'falling_spikes') { 
                e.state = 'dead'; 
              } else if (e.subtype === 'wynken') { 
                e.state = 'wait'; 
                e._waitTimer = 1.0; 
              } else if (e.subtype === 'falling_brick_spike') {
                e.state = 'landed';
                e.vy = 0;
                e.vx = 0;
              } else if (e.subtype === 'falling_grey_block') {
                e.state = 'dead';
                e.alive = false;
                this.audio.play('block_hit');
                this.shakeTimer = 0.25;
                // Spawn brick debris particles on impact
                const brickTiles = ['brick_grey', 'brick_grey_diagonal'];
                for (let i = 0; i < 4; i++) {
                  this.particleEmitters.push({
                    x: e.x + ts/2, y: e.y + ts/2, w: 0, h: 0,
                    particles: [], emitAccum: 0,
                    tileId: brickTiles[i % 2],
                    _lifetime: 0.25,
                    p: {
                      particleType: 'custom', emitRate: 8,
                      count: 4, lifetime: 0.5,
                      speedMin: 50 * this.physicsScale, speedMax: 150 * this.physicsScale,
                      angleMin: i * 90, angleMax: i * 90 + 30,
                      gravity: 200 * this.physicsScale, sizeStart: 1.2, sizeEnd: 0.4
                    }
                  });
                }
                // Spawn rock replacement
                this.obstacles.push({
                  type: 'obstacle', subtype: 'rock',
                  x: e.x, y: e.y, w: ts, h: ts,
                  state: 'idle', tileId: 'rock', baseTileId: 'rock'
                });
              } else {
                // Regular Blynken stays landed and does not return
                e.state = 'landed';
                e.vy = 0;
              }
            }
          } else if (e.state === 'wait') {
            e._waitTimer -= dt;
            if (e._waitTimer <= 0) e.state = 'rising';
          } else if (e.subtype === 'yellow_block_ladder' && e.state === 'extending') {
            e._ladderHeight = Math.min(e._ladderTarget, e._ladderHeight + 3 * dt);
            if (e._ladderHeight >= e._ladderTarget) {
              e.state = 'extended';
            }
            continue;
          } else if (e.state === 'rising') {
            const isPlayerOnTop = rectsOverlap(this.player, { x: e.x, y: e.y - 5, w: e.w, h: 5 });
            const riseSpd = isPlayerOnTop ? 30 : 60;
            e.y -= riseSpd * dt;
            
            // Limit rising if player is on it and it's close to origin
            if (e.subtype === 'wynken' && isPlayerOnTop) {
               if (e.y < e._origin.y + ts) e.y = e._origin.y + ts;
            }

            if (e.y <= e._origin.y) { e.y = e._origin.y; e.state = 'idle'; }
          }
          e.tileId = this.resolveEntityTileId(e);
          continue; 
        }

        if (e.subtype === 'fish_purple') {
          // Attack: Move up out of water and dive back down
          if (!e._origin) e._origin = { x: e.x, y: e.y };
          const cycle = (e.timer * 1.5) % (Math.PI * 2);
          const offsetY = Math.sin(cycle) * ts * 2.5;
          e.y = e._origin.y + offsetY;
          e.state = (offsetY < 0) ? 'attack' : 'dive';
          e.tileId = this.resolveEntityTileId(e);
          // Skip physics for this scripted aquatic movement
        } else if (e.subtype === 'ladybug') {
          // Walk + occasional hop
          e.vx = e.direction * spd;
          const hopTime = 3.0;
          const progress = e.timer % hopTime;
          if (progress < 1.0) {
            e.vy = -ts * 2; // "flying"
            e.state = 'fly';
          } else {
            if (!e.isInsideWrap && !e._conveyorCarried && !e._ignoreGravity) e.vy += this.gravity * dt;
            e.state = (Math.abs(e.vx) > 1) ? 'walk' : 'idle';
          }
          e.tileId = this.resolveEntityTileId(e);
          this.resolveCollisions(e, dt);
        } else {
          // Standard behaviors
          if (e.props?.pattern === 'static') { 
            e.vx = 0; 
            e.state = 'idle';
          } else if (e.props?.pattern === 'jump') {
            if (e.grounded) {
              e.vx = 0;
              if (e.state !== 'idle') {
                e.state = 'idle';
                // R120: Slime blocks remain stationary and wait for a random duration (max 2s)
                if (e.subtype === 'slime_block') {
                  e._idleTimer = Math.random() * 2.0;
                } else {
                  e._idleTimer = 1.2; // Default wait for other jumping entities
                }
              }

              if (e._idleTimer > 0) {
                e._idleTimer -= dt;
              } else {
                // Trigger next leap
                e.vy = -this.tileSize * 6.5;
                e.vx = e.direction * spd * 1.8;
                e.grounded = false;
                e.state = 'jump';
              }
            } else {
              e.state = 'jump';
            }
          } else if (e.props?.pattern === 'fly') { 
            e.vx = e.direction * spd; 
            e.vy = Math.sin(e.timer * 3) * 30 * this.physicsScale; 
            e.state = 'fly';
          } else if (e.subtype === 'mouse' && e.props?.laysBomb) {
            // Mouse lays bombs periodically
            e._bombTimer = (e._bombTimer || 0) + dt;
            if (e._bombTimer >= 3.0) {
              e._bombTimer = 0;
              this.bombs.push({
                x: e.x + ts/2 - ts/4, y: e.y + e.h - ts/2,
                w: ts/2, h: ts/2, timer: e.props?.bombDelay ?? 1.0
              });
              this.audio.play('block_hit');
            }
            e.vx = e.direction * spd; 
            e.state = 'walk';
          } else if (e.props?.pattern === 'patrol' && this.player) {
            // R64: A* pathfinding for patrol/follow enemies
            e._patrolFrame = (e._patrolFrame || 0) + 1;
            if (e._patrolFrame % 60 === 0 || !e._path) {
              const ex = Math.floor((e.x + ts / 2) / ts);
              const ey = Math.floor((e.y + ts / 2) / ts);
              const px = Math.floor((this.player.x + ts / 2) / ts);
              const py = Math.floor((this.player.y + ts / 2) / ts);
              e._path = this._astar({ x: ex, y: ey }, { x: px, y: py });
              e._pathIdx = 1;
            }
            if (e._path && e._path.length > 1) {
              e._pathIdx = Math.min(e._pathIdx || 1, e._path.length - 1);
              const target = e._path[e._pathIdx];
              const targetPx = target.x * ts + ts / 2;
              const targetPy = target.y * ts + ts / 2;
              const dx = targetPx - (e.x + ts / 2);
              const dy = targetPy - (e.y + ts / 2);
              if (Math.abs(dx) < ts * 0.3 && Math.abs(dy) < ts * 0.3) {
                e._pathIdx++;
              }
              e.vx = (dx > 0 ? 1 : dx < 0 ? -1 : e.direction) * spd;
              e.direction = e.vx > 0 ? 1 : e.vx < 0 ? -1 : e.direction;
            } else {
              e.vx = e.direction * spd;
            }
            e.state = 'walk';
          } else { 
            e.vx = e.direction * spd; 
            e.state = 'walk';
          }
          
          // Gravity for non-fliers
          if (e.state !== 'fly' && !e.isInsideWrap && !e._conveyorCarried && !e._ignoreGravity) e.vy += this.gravity * dt;

          e.tileId = this.resolveEntityTileId(e);
          // Ensure velocity is set for patrol enemies so they actually move, but don't force move for jumping or static enemies
          if (e.vx === 0 && e.props?.pattern !== 'static' && e.props?.pattern !== 'jump') {
            e.vx = e.direction * spd;
          }

          const pattern = e.props?.pattern;
          const isGroundWalker = (!pattern || pattern === 'walk' || pattern === 'patrol') &&
            !e.props?.requiresWater && !e.subtype?.startsWith('fish_');
          if (isGroundWalker && e.vx !== 0) {
            const direction = e.vx > 0 ? 1 : -1;
            const stepAhead = Math.max(1, Math.abs(e.vx * dt));
            const supportY = e.y + e.h + 1;
            const frontX = direction > 0
              ? e.x + e.w - 1 + stepAhead
              : e.x + 1 - stepAhead;
            const backX = direction > 0
              ? e.x + 1 - stepAhead
              : e.x + e.w - 1 + stepAhead;
            const supportedNow = this.hasGroundSupportAt(e.x + 1, supportY, e) ||
              this.hasGroundSupportAt(e.x + e.w - 1, supportY, e);
            if (supportedNow && !this.hasGroundSupportAt(frontX, supportY, e)) {
              if (this.hasGroundSupportAt(backX, supportY, e)) {
                e.direction = -direction;
                e.vx = -e.vx;
              } else {
                e.vx = 0;
              }
              e.state = 'turn';
            }
          }

          // R142: Disable collisions while inside wrap zones for enemies
          if (e.isInsideWrap) {
            e.x += e.vx * dt;
            e.y += e.vy * dt;
          } else {
            this.resolveCollisions(e, dt);
          }
        }
      }
      this.checkWraps(e, false, dt);
    }
  }

  _spawnDrop(e) {
    const drop = e.props?.drop || this.interactionDrop(e.subtype);
    if (!drop) return;
    const ts = this.tileSize;
    this.items.push({
      type: 'item', subtype: drop,
      x: e.x, y: e.y - ts/2, w: ts, h: ts,
      vx: 0, vy: -200 * this.physicsScale, grounded: false,
      animTimer: 0, state: 'idle',
      tileId: contentTileId(drop), baseTileId: contentTileId(drop),
      isPopping: false, collected: false
    });
  }

  // Enemy respawn (props.respawn): a dead enemy comes back at its spawn state after props.respawnTime s (default 3),
  // once its spawn point is clear of the player.
  snapshotEnemy(e) {
    return { ...e, props: { ...(e.props || {}) } };
  }

  retireEnemy(e) {
    e.alive = false;
    if (e.props?.respawn && e._respawnSnap) e._respawnTimer = respawnSeconds(e.props, 3);
  }

  updateEnemyRespawn(e, dt) {
    if (e._respawnTimer == null || !e._respawnSnap) return;
    e._respawnTimer -= dt;
    if (e._respawnTimer > 0) return;
    const snap = e._respawnSnap;
    if (this.player && this.player.alive !== false && rectsOverlap(this.player, { x: snap.x, y: snap.y, w: snap.w, h: snap.h })) {
      e._respawnTimer = 0;
      return;
    }
    for (const key of Object.keys(e)) {
      if (key !== '_respawnSnap' && !(key in snap)) delete e[key];
    }
    Object.assign(e, snap, { props: { ...snap.props } });
    this.spawnEntityFx(e, 'respawn');
    if (e.props?.respawnSoundId) this.audio?.play(e.props.respawnSoundId);
  }

  markEnemyDead(e) {
    if (!e || e.subtype === 'yellow_block_ladder' || e.alive === false || e._dying) return;
    if (rrIsFireSlime(e)) rrFireSlimeDeath(this, e);
    if (!e.props?.deathTileId) {
      this.retireEnemy(e);
      return;
    }
    e._dying = true;
    e._deathTimer = Math.max(0.1, Number(e.props.deathDuration) || 2);
    e.state = 'death';
    e.vx = 0;
    e.vy = 0;
    e.tileId = e.props.deathTileId;
    e.animTimer = 0;
  }

  killEnemy(e) {
    if (!e.alive || e._dying || e.subtype === 'yellow_block_ladder' || isIndestructibleSpike(e)) return;
    this.spawnEntityFx(e, 'kill');
    this._spawnDrop(e);
    this.markEnemyDead(e);
    this.score += e.props?.score || 100;
    this.playSlot(e, 'defeatedSoundId', 'enemy_die');
    this.updateUI();
  }
}
