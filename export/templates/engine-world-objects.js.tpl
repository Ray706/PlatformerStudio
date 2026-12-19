// engine-world-objects.js.tpl — Obstacle updates and conveyor belts (PR53.1).
// Split out of engine.js.tpl. Concatenated before it in every bundle; the methods are
// copied onto Engine.prototype at the end of engine.js.tpl.
class EngineWorldObjectMethods {
  updateObstacles(dt) {
    const ts = this.tileSize;
    for (const o of this.obstacles) {
      if (o._directorControlled || o.destroyed) continue;
      if (isPixelFrogPlatform(o)) {
        this.updatePixelFrogPlatform(o, dt);
        continue;
      }
      if (isPixelFrogSaw(o)) {
        this.updatePixelFrogSaw(o, dt);
        continue;
      }
      if (isPixelFrogTrap(o)) {
        this.updatePixelFrogTrap(o, dt);
        continue;
      }
      if (isPixelFrogRouteHead(o)) { this.updatePixelFrogHead(o, dt); continue; }
      if (isPixelFrogBox(o)) {
        this.updatePixelFrogBox(o, dt);
        continue;
      }
      if (o.subtype === 'spring') {
        if (o._falling) {
          this.updateFallingSpring(o, dt);
          continue;
        }
        this.carrySpringBySupport(o);
      }
      o.animTimer = (o.animTimer || 0) + dt;
      if (o._stomperBumpTimer > 0) {
        o._stomperBumpTimer = Math.max(0, o._stomperBumpTimer - dt);
        const progress = 1 - o._stomperBumpTimer / 0.16;
        const offset = Math.sin(progress * Math.PI) * ts * 0.18;
        o.xOffset = (o._stomperBumpDirectionX || 0) * offset;
        o.yOffset = (o._stomperBumpDirectionY || 0) * offset;
        if (o._stomperBumpTimer === 0) {
          o.xOffset = 0;
          o.yOffset = 0;
        }
      }
      if (o.subtype === 'lava_fireball' && o.props?.kenney16FireballColor) o.tileId = this.resolveEntityTileId(o);

      if (o.subtype === 'stomper_spike_block' || o.subtype?.startsWith('stomper_spike_block_')) {
        const cycle = Math.max(0.5, Number(o.props?.cycleDuration) || 2);
        const activeFrom = Math.min(cycle, Math.max(0, Number(o.props?.activeFrom) || 1.1));
        o._spikeTimer = ((o._spikeTimer || 0) + dt) % cycle;
        o._spikesOut = o._spikeTimer >= activeFrom;
        o._spikeDirection = o.subtype.startsWith('stomper_spike_block_')
          ? o.subtype.slice('stomper_spike_block_'.length)
          : (['down', 'left', 'right'].includes(o.props?.direction) ? o.props.direction : 'up');
        o.tileId = o.baseTileId;
      }

      if (o.subtype === 'stomper_shooting_block' || o.subtype?.startsWith('stomper_shooting_block_')) {
        const directionByName = {
          up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
          left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
        };
        const variantDirection = o.subtype.startsWith('stomper_shooting_block_')
          ? o.subtype.slice('stomper_shooting_block_'.length)
          : null;
        let direction = { ...(directionByName[variantDirection] || directionByName[o.props?.direction]) };
        if (!direction.x && !direction.y) direction = { x: Number(o.props?.direction) < 0 ? -1 : 1, y: 0 };
        const muzzlePosition = candidate => ({
          x: candidate.x < 0 ? o.x - ts : candidate.x > 0 ? o.x + o.w : o.x + ((o.w || ts) - ts) / 2,
          y: candidate.y < 0 ? o.y - ts : candidate.y > 0 ? o.y + o.h : o.y + ((o.h || ts) - ts) / 2
        });
        const muzzleBlocked = candidate => {
          const muzzle = muzzlePosition(candidate);
          const tileX = Math.floor((muzzle.x + ts / 2) / ts);
          const tileY = Math.floor((muzzle.y + ts / 2) / ts);
          return tileX < 0 || tileX >= this.map.width || tileY < 0 || tileY >= this.map.height || this.isSolid(tileX, tileY);
        };
        const oppositeDirection = { x: -direction.x, y: -direction.y };
        if (o.subtype === 'stomper_shooting_block' && muzzleBlocked(direction) && !muzzleBlocked(oppositeDirection)) {
          direction = oppositeDirection;
        }
        o._shootDirection = direction;
        o._shotTimer = (o._shotTimer || 0) + dt;
        const firstDelay = Math.max(0.1, Number(o.props?.firstShotDelay) || 1.5);
        const interval = Math.max(0.2, Number(o.props?.interval) || 3);
        const shotAt = o._hasFired ? interval : firstDelay;
        const mouthOpenDuration = Math.min(0.3, Math.max(0.1, interval * 0.12));
        o._mouthOpenTimer = Math.max(0, (o._mouthOpenTimer || 0) - dt);
        o.state = (o._mouthOpenTimer > 0 ||
          (o._shotTimer >= Math.max(0, shotAt - mouthOpenDuration) && o._shotTimer < shotAt)) ? 'open' : 'idle';
        if (o._shotTimer >= shotAt) {
          o._shotTimer = 0;
          o._hasFired = true;
          o._mouthOpenTimer = mouthOpenDuration;
          o.state = 'open';
          const speed = Math.max(20, Number(o.props?.speed) || 120) * this.physicsScale;
          const muzzle = muzzlePosition(direction);
          this.enemies.push({
            type: 'enemy',
            subtype: 'stomper_projectile',
            layerId: o.layerId,
            x: muzzle.x,
            y: muzzle.y,
            w: ts,
            h: ts,
            vx: direction.x * speed,
            vy: direction.y * speed,
            projectileDirection: { ...direction },
            grounded: false,
            alive: true,
            direction,
            timer: 0,
            animTimer: 0,
            state: 'fly',
            tileId: 'Stomper_Object_shooting_shoot1',
            baseTileId: 'Stomper_Object_shooting_shoot1',
            props: { pattern: 'static' },
            isHazard: true
          });
        }
        o.tileId = this.resolveEntityTileId(o);
      }
      
      // Cooldown for springs to return to ready state
      if (o.subtype === 'spring' && o.props?.kenney16SpriteSet === 'spring' && o.state === 'sprung') {
        o._springTimer -= dt;
        if (o._springTimer <= 0) {
          o.state = 'idle';
          o.tileId = o.baseTileId = 'spring-up';
        }
      } else if (o.subtype === 'spring' && o.state === 'sprung') {
        o._springTimer -= dt;
        if (o._springTimer <= 0) {
          o.state = 'idle';
          o.tileId = o.baseTileId;
        }
      }

      // Switch blocks: toggle between solid sprite when active, invisible when not
      if (o.subtype && o.subtype.startsWith('switch_block_')) {
        const color = o.subtype.replace('switch_block_', '');
        const isActive = this.flags['switch_' + color];
        if (isActive) {
          o.tileId = o.baseTileId = o.props?.kenney16SpriteSet === 'switch_block'
            ? color + '-block'
            : 'block_' + color;
        } else {
          o.tileId = null;
        }
      }

      // Destroyable blocks: check for player bottom collision
      const isCrate = CRATE_SUBTYPES.has(o.subtype);

      // Crate physics: gravity, push with B, fall off cliffs, break on impact
      if (isCrate) {
        const p = this.player;

        // Gravity (skipped while being carried by a conveyor belt)
        if (!o._conveyorCarried) {
          o.vy = (o.vy || 0) + this.gravity * dt;
          o.vy = Math.min(o.vy, 800 * this.physicsScale);
        }
        const fallThisFrame = Math.abs(o.vy) * dt;

        // Pushing: B + Left when the crate is on the left, B + Right when on the right
        let pushing = false;
        if (p && this.isKeyDown('action')) {
          const overlapsY = o.y + o.h > p.y && o.y < p.y + p.h;
          const onRight = o.x >= p.x + p.w - 4 && o.x <= p.x + p.w + ts * 0.9;
          const onLeft = o.x + o.w <= p.x + 4 && o.x + o.w >= p.x - ts * 0.9;
          const cy = Math.floor((o.y + o.h / 2) / ts);
          // Probe the cell just past the leading edge. The crate is passed as the
          // caller so an off-grid crate never counts its own footprint as a blocker.
          const pushBlocked = (edgeX) => {
            const col = Math.floor(edgeX / ts);
            return col < 0 || col >= this.map.width || this.isSolid(col, cy, false, o.subtype, o);
          };
          if (overlapsY && onRight && this.isKeyDown('right')) {
            // Two crates in a row (or any solid in front) cannot be pushed
            if (!pushBlocked(o.x + o.w + 0.5)) { o.vx = 300 * this.physicsScale; pushing = true; }
          } else if (overlapsY && onLeft && this.isKeyDown('left')) {
            if (!pushBlocked(o.x - 0.5)) { o.vx = -300 * this.physicsScale; pushing = true; }
          }
        }
        if (!pushing) o.vx = (o.vx || 0) * Math.pow(0.05, dt * 60);

        // Resolve movement: stops on walls/solid crates, falls off cliffs, lands
        this.resolveCollisions(o, dt);

        // Break on impact after falling more than 3 cells
        if (o.grounded) {
          if ((o._fallDist || 0) > ts * 3) {
            this.destroyBlock(o);
            continue;
          }
          o._fallDist = 0;
        } else {
          o._fallDist = (o._fallDist || 0) + fallThisFrame;
        }
      }

      if (isGenericBreakableBlock(o)) {
        if (o._unbreakable || this.player?.subtype === 'player_stomper') continue;
        if (this.player && this.player.invincible <= 0) {
          // Bottom collision: player hits from below
          const vyBefore = this.player.vy;
          const headRect = { x: this.player.x + 4, y: this.player.y - 10, w: this.player.w - 8, h: 12 };
          if (vyBefore < 0 && rectsOverlap(headRect, o)) {
            o.yOffset = -10;
            this.player.vy = 0;
            setTimeout(() => {
              if (o && !o.destroyed) this.destroyBlock(o);
            }, 80);
          }
        }
      }

      o.tileId = this.resolveEntityTileId(o);
    }
  }

  conveyorDirection(o) {
    const configuredDirection = o._conveyorDirection || o.props?.conveyorDirection;
    if (configuredDirection && ['right', 'down', 'left', 'up'].includes(configuredDirection)) {
      if (configuredDirection === 'down') return { x: 0, y: 1 };
      if (configuredDirection === 'left') return { x: -1, y: 0 };
      if (configuredDirection === 'up') return { x: 0, y: -1 };
      return { x: 1, y: 0 };
    }
    const tid = o.tileId || o.baseTileId || '';
    if (tid.includes('_rot90')) return { x: 0, y: 1 };    // down
    if (tid.includes('_rot180')) return { x: -1, y: 0 };  // left
    if (tid.includes('_rot270')) return { x: 0, y: -1 };  // up
    return { x: 1, y: 0 };                                // right (default)
  }

  conveyorDirectionName(o) {
    const configuredDirection = o._conveyorDirection || o.props?.conveyorDirection;
    if (configuredDirection && ['right', 'down', 'left', 'up'].includes(configuredDirection)) {
      return configuredDirection;
    }
    const tid = o.tileId || o.baseTileId || '';
    if (tid.includes('_rot90')) return 'down';
    if (tid.includes('_rot180')) return 'left';
    if (tid.includes('_rot270')) return 'up';
    return 'right';
  }

  setConveyorDirection(o, direction) {
    const directions = ['right', 'down', 'left', 'up'];
    if (!o || o.subtype !== 'conveyor' || !directions.includes(direction)) return false;
    const sourceTile = o.baseTileId || o.tileId || 'conveyor';
    const baseTile = sourceTile.replace(/_rot(?:90|180|270)$/, '');
    const suffix = { right: '', down: '_rot90', left: '_rot180', up: '_rot270' }[direction];
    o._conveyorDirection = direction;
    o.props = { ...(o.props || {}), conveyorDirection: direction };
    o.tileId = o.props.kenneyPixelPlatformerConveyorSet ? (o.baseTileId || baseTile) : baseTile + suffix;
    return true;
  }

  cycleConveyorDirection(o, turnDirection = 'clockwise') {
    const directions = ['right', 'down', 'left', 'up'];
    const current = directions.indexOf(this.conveyorDirectionName(o));
    const step = turnDirection === 'counterclockwise' ? -1 : 1;
    const next = directions[(current + step + directions.length) % directions.length];
    return this.setConveyorDirection(o, next);
  }

  // Horizontal belts (Right/Left) carry entities standing on the cell above.
  // Vertical belts (Up/Down) carry entities touching either their left or right side.
  onConveyor(ent, o, dir) {
    if (dir.x !== 0) {
      return ent.x + ent.w > o.x + 2 &&
             ent.x < o.x + o.w - 2 &&
             Math.abs((ent.y + ent.h) - o.y) < 10;
    }
    const touchesLeft = Math.abs((ent.x + ent.w) - o.x) < 10;
    const touchesRight = Math.abs(ent.x - (o.x + o.w)) < 10;
    if (!touchesLeft && !touchesRight) return false;
    return ent.y + ent.h > o.y + 2 && ent.y < o.y + o.h - 2;
  }

  // Conveyor belts carry any entity touching them in the belt's direction.
  // Entities are marked `_conveyorCarried` so their gravity is suppressed while
  // riding (no gravity on vertical belts, no fighting the belt on horizontal
  // belts). Static collectibles/goal posts are marked `_conveyorFall` so they
  // fall once carried past the end of a belt instead of hanging in mid-air.
  updateConveyors(dt) {
    const allEntities = [];
    if (this.player) allEntities.push(this.player);
    for (const e of this.enemies) if (!rrIsHazard(e)) allEntities.push(e);
    for (const it of this.items) allEntities.push(it);
    for (const g of this.goalposts) allEntities.push(g);
    for (const ob of this.obstacles) allEntities.push(ob);
    for (const ent of allEntities) ent._conveyorCarried = false;

    for (const o of this.obstacles) {
      if (o.subtype !== 'conveyor' || o.destroyed) continue;
      const dir = this.conveyorDirection(o);
      const speed = o.props?.speed ?? 80;
      if (!speed) continue;
      const dx = dir.x * speed * dt;
      const dy = dir.y * speed * dt;
      if (!dx && !dy) continue;

      const candidates = [];
      if (this.player) candidates.push(this.player);
      for (const e of this.enemies) if (e.alive && !rrIsHazard(e)) candidates.push(e);
      for (const it of this.items) if (!it.collected) candidates.push(it);
      for (const g of this.goalposts) candidates.push(g);
      // A conveyor never carries another conveyor.
      for (const ob of this.obstacles) if (ob !== o && !ob.destroyed && ob.subtype !== 'conveyor') candidates.push(ob);

      for (const ent of candidates) {
        if (ent._directorControlled) continue;
        if (!this.onConveyor(ent, o, dir)) continue;
        if (!this.interactionConveyorCarries(this.conveyorCategoryOf(ent))) continue;
        // Only vertical belts (up/down) act against gravity: an entity riding a
        // horizontal (left/right) belt still falls, so it drops off the end of
        // the belt or over empty space instead of hovering.
        const isPhysicalItem = ent.type === 'item' && ['mushroom', '1up', 'heart'].includes(ent.subtype);
        if (ent.type === 'goalpost' || (ent.type === 'item' && !isPhysicalItem)) {
          ent._conveyorFall = true;
        }
        if (dx) {
          ent.x += dx;
          if (ent === this.player || ent.type === 'enemy') {
            const oldVX = ent.vx;
            ent.vx = dx;
            this.resolveCollisions(ent, 0, true);
            ent.vx = oldVX;
          }
        }
        if (dy) {
          o._carryActive = true;
          ent._conveyorCarried = true;
          ent.y += dy;
          // Never carry entities above the top of the map.
          if (ent.y < 0) ent.y = 0;
          if (ent === this.player || ent.type === 'enemy') {
            const oldVY = ent.vy;
            ent.vy = dy;
            this.resolveCollisions(ent, 0, true);
            ent.vy = oldVY;
          }
          if (ent === this.player) ent.grounded = true;
        }
      }
      o._carryActive = false;
    }
  }

  updateItems(dt) {
    for (const item of this.items) {
      if (item._directorControlled || item.collected) continue;
      item.animTimer = (item.animTimer || 0) + dt;
      item.tileId = this.resolveEntityTileId(item);
      if (isPixelFrogFruit(item)) item.tileId = pixelFrogFruitFrameId(item.subtype, item.animTimer);

      // Block contents (gems, keys, bombs, stars, flowers, ...) pop out of the block with their
      // launch velocity, then land on top of it or fall off its side before they settle.
      if (item.isExitingBlock) {
        item.yOffset = 0;
        if (!item._conveyorCarried) {
          item.vy = Math.min((item.vy || 0) + this.gravity * dt, 600 * this.physicsScale);
        }
        if (item.vy < 0) {
          // Still rising out of the block. Only the vertical rise uses collision, so a solid
          // block overhead stops the item (it bumps the ceiling and falls back toward the
          // block it exited). Horizontal motion stays free while it clears its own block.
          const vx = item.vx || 0;
          item.vx = 0;
          this.resolveCollisions(item, dt);
          item.vx = vx;
          item.x += vx * dt;
        } else {
          this.resolveCollisions(item, dt);
        }
        if (item.alive === false || item.y > this.map.height * this.tileSize) {
          item.collected = true;
        } else if (item.grounded) {
          item.isExitingBlock = false;
          item.vx = 0;
          item.vy = 0;
        }
        continue;
      }

      // Dropped fruit (PR34.18c) falls with its own gravity, damping and tile landing.
      if (isPixelFrogFruit(item) && item.isPhysicsDrop === true) {
        this.stepPixelFrogFruitDrop(item, dt);
        if (item.y > this.map.height * this.tileSize) item.collected = true;
        continue;
      }
      const sub = item.subtype || '';
      const isPhysicalType = sub === 'mushroom' || sub === '1up' || sub === 'heart' || item.isPhysicsDrop === true;
      const isPopping = item.isPopping;
      const isBobbingType = item.type === 'item' && !isPhysicalType && !isPopping;

      if (isPopping) {
        item.vy += 1200 * this.physicsScale * dt; // Pop-coin gravity
        item.y += item.vy * dt;
        item.life -= dt;
        if (item.life <= 0) item.collected = true; // Cleanup visual effect
      }

      if ((isBobbingType || (isPhysicalType && item.grounded)) && this.project.bobCollectibles !== false) {
        item.yOffset = Math.sin(item.animTimer * 5) * (this.tileSize * 0.1);
      } else {
        item.yOffset = 0;
      }

      if (isPhysicalType) {
        if (!item._conveyorCarried) {
          // Initialize movement for physical powerups (mushrooms slide, hearts stay centered)
          if (!item._initialized) {
            if (sub === 'mushroom' || sub === '1up') {
              item.vx = 80 * this.physicsScale;
              item.direction = 1; // Used by PhysicsCore for bouncing
            } else {
              item.vx = 0;
            }
            item._initialized = true;
          }
          item.vy += this.gravity * dt;
          item.vy = Math.min(item.vy, 600 * this.physicsScale);
          this.resolveCollisions(item, dt);
          item.direction = item.vx > 0 ? 1 : (item.vx < 0 ? -1 : item.direction);

          // Mark collected if it falls out of world bounds (resolveCollisions sets .alive=false)
          if (item.alive === false || item.y > this.map.height * this.tileSize) {
            item.collected = true;
          }
        }
      } else if (isBobbingType && !item._conveyorCarried && item._conveyorFall) {
        // Static collectibles carried off a conveyor fall until they land.
        item.vy = (item.vy || 0) + this.gravity * dt;
        item.vy = Math.min(item.vy, 600 * this.physicsScale);
        this.resolveCollisions(item, dt);
        if (item.grounded) { item._conveyorFall = false; item.vy = 0; }
        if (item.alive === false || item.y > this.map.height * this.tileSize) {
          item.collected = true;
        }
      }
    }
  }

  updateGoalposts(dt) {
    const ts = this.tileSize;
    for (const g of this.goalposts) {
      if (g._directorControlled) continue;
      g.animTimer = (g.animTimer || 0) + dt;
      if (g.subtype === 'stomper_door') {
        const requiredGems = Math.max(0, Number(g.props?.requiredGems ?? 3));
        const gemsTaken = Number(this.inventory.stomper_gem) || 0;
        g.state = gemsTaken >= requiredGems ? 'active' : 'idle';
      }
      g.tileId = this.resolveEntityTileId(g);
      // Pixel Frog save point (PR34.24): No Flag until touched, then Flag Out once and Flag Idle.
      if (isPixelFrogSavePoint(g)) stepPixelFrogSavePoint(g, dt, this._activeCheckpoint === g);
      if (isPixelFrogTrophy(g)) stepPixelFrogTrophy(this, g, dt);
      const kenney16FlagColor = g.props?.kenney16FlagColor;
      if (kenney16FlagColor) {
        const raiseDuration = 0.8;
        if (g._kenney16FlagStarted) {
          g._kenney16FlagRaiseTimer = (g._kenney16FlagRaiseTimer || 0) + dt;
          g._kenney16FlagRaiseProgress = Math.min(1, g._kenney16FlagRaiseTimer / raiseDuration);
        } else {
          g._kenney16FlagRaiseTimer = 0;
          g._kenney16FlagRaiseProgress = 0;
        }
        if (g._kenney16FlagRaiseProgress < 1) {
          g.tileId = kenney16FlagColor + '-flag-droop';
        } else {
          const waveFrame = Math.floor((g._kenney16FlagRaiseTimer - raiseDuration) / 0.16) % 2 + 1;
          g.tileId = kenney16FlagColor + '-flag-' + waveFrame;
        }
      }
      // Goal posts carried off a conveyor fall until they land.
      if (!g._conveyorCarried && g._conveyorFall) {
        g.vy = (g.vy || 0) + this.gravity * dt;
        g.vy = Math.min(g.vy, 600 * this.physicsScale);
        this.resolveCollisions(g, dt);
        if (g.grounded) { g._conveyorFall = false; g.vy = 0; }
      }
    }
  }

  updateBombs(dt) {
    const ts = this.tileSize;
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      if (!b) continue;
      b.timer -= dt;
      if (b.timer <= 0) {
        // Explode
        this.shakeTimer = 0.3;
        this.audio?.play(b.explodeSoundId || 'block_hit');
        const blastRect = { x: b.x - ts, y: b.y - ts, w: ts * 3, h: ts * 3 };
        
        // Damage player if caught in blast
        if (this.player && rectsOverlap(getPlayerDamageHitbox(this.player), blastRect) && this.player.invincible <= 0) {
          this.killPlayer();
        }
        
        // Damage enemies caught in blast
        for (const e of this.enemies) {
          if (e.alive && !e._dying && e.subtype !== 'mouse' && e.subtype !== 'yellow_block_ladder' && !isIndestructibleSpike(e) && rectsOverlap({ x: e.x, y: e.y, w: e.w, h: e.h }, blastRect)) {
            this._spawnDrop(e);
            this.markEnemyDead(e);
            this.playSlot(e, 'defeatedSoundId', 'enemy_die');
          }
        }
        
        // Destroy destructible blocks caught in blast
        for (const o of this.obstacles) {
          if (!o.destroyed && isGenericBreakableBlock(o)) {
            if (rectsOverlap({ x: o.x, y: o.y, w: o.w, h: o.h }, { x: b.x - ts/2, y: b.y - ts/2, w: ts*2, h: ts*2 })) {
              this.destroyBlock(o);
            }
          }
        }
        
        this.bombs.splice(i, 1);
      }
    }
  }

  destroyBlock(o) {
    if (!o || o.destroyed || o._unbreakable || o.subtype === 'conveyor' ||
        o.props?.kenneyPixelPlatformerIndestructible === true ||
        (GENERIC_BREAKABLE_SUBTYPES.has(o.subtype) && !isGenericBreakableBlock(o)) ||
        o.subtype === 'yellow_block_ladder') return;
    const ts = this.tileSize;
    o.destroyed = true;
    o.alive = false;
    o.tileId = null;
    this.releaseSpringsResting(o);
    this.playSlot(o, 'breakSoundId', 'block_hit');
    this.shakeTimer = 0.15;
    this.spawnEntityFx(o, 'break');
    
    const isStomperBreakable = o.subtype === 'stomper_crate' || o.subtype === 'stomper_breakable_brick';
    if (isStomperBreakable) {
      const offsets = [[-0.16, -0.2], [0.16, -0.2], [-0.16, 0.08], [0.16, 0.08]];
      offsets.forEach(([offsetX, offsetY], i) => {
        const direction = i % 2 === 0 ? -1 : 1;
        this.particleEmitters.push({
          x: o.x + ts / 2,
          y: o.y + ts / 2,
          w: 0,
          h: 0,
          tileId: 'Stomper_Object_crates_brick',
          particles: [{
            x: o.x + ts * (0.5 + offsetX),
            y: o.y + ts * (0.5 + offsetY),
            vx: direction * 70 * this.physicsScale,
            vy: -210 * this.physicsScale,
            life: 3,
            maxLife: 3,
            sizeStart: 0.42,
            sizeEnd: 0.42
          }],
          emitAccum: 0,
          p: { emitRate: 0, count: 1, lifetime: 3, gravity: 1000 * this.physicsScale, sizeStart: 0.42, sizeEnd: 0.42 }
        });
      });
    } else {
      const isGrey = o.subtype === 'grey_brick_block';
      const kenneyBreakParticles = o.props?.kenneyPixelPlatformerBreakParticles;
      const brickTiles = Array.isArray(kenneyBreakParticles) && kenneyBreakParticles.length
        ? kenneyBreakParticles
        : isGrey ? ['brick_grey', 'brick_grey_diagonal'] : ['brick_brown', 'brick_brown_diagonal'];
      for (let i = 0; i < 4; i++) {
        this.particleEmitters.push({
          x: o.x + ts/2, y: o.y + ts/2, w: 0, h: 0,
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
    }
    
    // Spawn collectible/enemy if crate. A crate with no contents of its own uses its Items & Drops row.
    const crateSheetContents = ['brown_plank_crate', 'brown_planks_crate', 'brown_crate', 'brown_warning_crate'].includes(o.subtype)
      ? this.interactionContents(o.subtype, this.interactionVariantOf(o)) : '';
    const crateContents = o.props?.contents || crateSheetContents;
    if (crateContents) {
      const contents = crateContents;
      this.items.push({
        type: 'item', subtype: contents,
        x: o.x, y: o.y - ts/2, w: ts, h: ts,
        vx: 0, vy: -200 * this.physicsScale, grounded: false,
        animTimer: 0, state: 'idle',
        tileId: contentTileId(contents), baseTileId: contentTileId(contents),
        isPopping: false, collected: false, isExitingBlock: true,
        isPhysicsDrop: contents === 'stomper_gem' || contents === 'stomper_sapphire'
      });
    }
    if (o.subtype === 'stomper_crate') {
      const gemCount = Math.max(0, Math.min(20, Number(o.props?.gemsSpawn ?? 3)));
      const launchPattern = [[-120, -220], [120, -220], [0, -300]];
      for (let i = 0; i < gemCount; i++) {
        const [vx, vy] = launchPattern[i % launchPattern.length];
        this.items.push({
          type: 'item',
          subtype: 'stomper_gem',
          x: o.x,
          y: o.y - ts * 0.4,
          w: ts,
          h: ts,
          vx: vx * this.physicsScale,
          vy: vy * this.physicsScale,
          grounded: false,
          animTimer: 0,
          state: 'spin',
          props: { score: 200 },
          tileId: 'Stomper_Object_gems_gem1',
          baseTileId: 'Stomper_Object_gems_gem1',
          _initialized: true,
          isPhysicsDrop: true,
          isPopping: false,
          collected: false
        });
      }
    }
    if (o.subtype === 'brown_warning_crate' && o.props?.enemyType) {
      const enemySubtype = o.props.enemyType;
      this.enemies.push({
        type: 'enemy', subtype: enemySubtype,
        x: o.x, y: o.y, w: ts, h: ts,
        vx: 0, vy: -200 * this.physicsScale, grounded: false, alive: true,
        direction: -1, timer: 0, animTimer: 0, state: 'walk',
        props: { speed: 2, pattern: 'walk' },
        isHazard: false, isExitingBlock: true
      });
    }
  }
}
