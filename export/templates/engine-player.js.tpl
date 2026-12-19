// engine-player.js.tpl — player update, collision resolution and tile queries (PR53.1).
// Split out of engine.js.tpl; copied onto Engine.prototype at the end of engine.js.tpl.
class EnginePlayerMethods {
  updatePlayer(dt) {
    if (this.player?._directorControlled) return;
    const p = this.player;
    if (!p || this.gameState === 'narrative') return;
    const wasGrounded = p.grounded;
    // Sand, mud and ice under the feet (Ray706 currentSurface). Read before this step's movement.
    const surfaceBlock = p.grounded ? this.pixelFrogSurfaceAt(p) : null;
    const surfaceCtl = pixelFrogSurfaceControl(surfaceBlock?.subtype);
    p._pfSink = stepPixelFrogSink(p._pfSink || 0, surfaceBlock?.subtype, p.grounded, dt);
    if (p._healthRefillTimer > 0) {
      p._healthRefillTimer = Math.max(0, p._healthRefillTimer - dt);
      if (p._healthRefillTimer === 0 && this.lives > 0 && this.health === 0) {
        this.health = this.maxHealth;
        this.updateUI();
      }
    }

    // R76: Drive player physics from configurable YAML
    const prefix = this._getEntityPrefix(p);
    const cfg = this.characterConfigs[prefix] || this.characterConfigs['default'] || { walkSpeed: 200, jumpForce: -420, gravityScale: 1.0 };
    // Character speeds are authored in the 32px reference space, like jump
    // force and gravity. Keep traversal speed equal in tiles per second when
    // the project uses 16px or 64px cells.
    let speed = (cfg.walkSpeed || 200) * this.physicsScale * (p._rrSlow || 1) * slimeTarSpeedScale(this, p);
    const isKenney16Player = !!getKenney16PlayerColor(p);
    if (isKenney16Player) {
      p._kenneyTapTimer = Math.max(0, (p._kenneyTapTimer || 0) - dt);
      const direction = this.isKeyDown('left') ? -1 : (this.isKeyDown('right') ? 1 : 0);
      const justPressed = direction && direction !== (p._kenneyDirectionDown || 0);
      if (justPressed) {
        if (p._kenneyTapDirection === direction && p._kenneyTapTimer > 0) {
          p._kenneyRunning = true;
          p._kenneyTapTimer = 0;
        } else {
          p._kenneyTapDirection = direction;
          p._kenneyTapTimer = 0.32;
          p._kenneyRunning = false;
        }
      }
      if (!direction || (p._kenneyDirectionDown && direction !== p._kenneyDirectionDown)) p._kenneyRunning = false;
      p._kenneyDirectionDown = direction;
      speed *= p._kenneyRunning ? 0.8 * 1.75 : 0.8;
    }
    const jumpForce = (cfg.jumpForce || -420) * this.physicsScale;
    const gravityScale = cfg.gravityScale || 1.0;

    const ts = this.tileSize;
    const ptx = Math.floor((p.x + p.w / 2) / ts);
    const pty = Math.floor((p.y + p.h / 2) / ts);
    const currentTileFlags = this.getClimbableTileFlagsAt(ptx, pty) || this.getTileFlagsAt(ptx, pty);
    
    // After jumping off a chain the player can't re-grab it for a moment.
    if (p._chainDetachTime > 0) p._chainDetachTime = Math.max(0, p._chainDetachTime - dt);
    if (p._arrowLaunchTime > 0) p._arrowLaunchTime = Math.max(0, p._arrowLaunchTime - dt);
    const chainEnt = (p._chainDetachTime > 0) ? null : this.enemies.find(e => {
      if (e.alive === false || e._dying || e.destroyed) return false;
      if ((e.subtype !== 'chain_block' && e.subtype !== 'falling_brick_spike') || e.state === 'idle') return false;
      const dir = getDropDirection(e);
      if (dir === 'left' || dir === 'right') return false;
      const anchorY = e._anchorY ?? e.y;
      const chainTop = Math.min(anchorY, e.y) + ts;
      const chainBottom = Math.max(anchorY, e.y);
      // The Up variant reverses the span, so use the bounds between the
      // anchor and moving brick rather than assuming the chain hangs down.
      // Grip only when the Stomper's centre is inside the chain's own column, so it
      // doesn't latch while still visually over the column to the left.
      return Math.floor((p.x + p.w/2) / ts) === Math.floor((e.x + ts/2) / ts) &&
        p.y + p.h > chainTop &&
        p.y < chainBottom;
    }) || null;
    const inChain = !!chainEnt;
    const onYellowLadder = [...this.enemies, ...this.obstacles].some(e =>
      e.subtype === 'yellow_block_ladder' && e.alive !== false && !e.destroyed &&
      (e.state === 'extending' || e.state === 'extended') &&
      Math.abs((p.x + p.w/2) - (e.x + ts/2)) < ts * 0.4 &&
      p.y + p.h > e.y - (e._ladderHeight || 0) * ts &&
      p.y < e.y
    );
    // Horizontal chains (e.g. a Grey Brick Spike firing left/right): the chain
    // hangs horizontally at the block's row between the anchor and the block.
    const inHChain = p._chainDetachTime > 0 ? false : this.enemies.some(e => {
      if (e.alive === false || e._dying || e.destroyed) return false;
      if ((e.subtype !== 'chain_block' && e.subtype !== 'falling_brick_spike') || e.state === 'idle') return false;
      const dir = getDropDirection(e);
      if (dir !== 'left' && dir !== 'right') return false;
      const aX = (e._anchorX != null) ? e._anchorX : e.x;
      const aY = (e._anchorY != null) ? e._anchorY : e.y;
      // Player's body must overlap the chain row and be horizontally within its span
      if (p.y + p.h < aY + ts * 0.2 || p.y > aY + ts) return false;
      if (Math.abs((p.y + p.h / 2) - (aY + ts / 2)) > ts * 0.6) return false;
      // Only the rope between the two end blocks grips. The end blocks are solid,
      // so jumping past one must not snatch the player.
      const minX = Math.min(aX, e.x) + ts;
      const maxX = Math.max(aX, e.x);
      const pCX = p.x + p.w / 2;
      return pCX > minX && pCX < maxX;
    });
    const onLadder = (currentTileFlags && currentTileFlags.climbable) || inChain || onYellowLadder;
    const onHChain = inHChain && !inChain && !onYellowLadder && !(currentTileFlags && currentTileFlags.climbable);
    const isHandheldPlayer = p.subtype === 'player_handheld' || prefix === 'HandheldPlayer';
    const isStomperPlayer = p.subtype === 'player_stomper' || prefix === 'Stomper_Player';
    // Vertical chains (up or down): the Stomper sprite is drawn bottom-aligned to its hitbox, so its
    // top sits at p.y + p.h - ts. Keep the sprite between the anchor block's edge and the moving brick.
    const chainVertical = !!chainEnt && chainEnt._anchorY != null;
    const chainTopY = chainVertical ? Math.min(chainEnt._anchorY, chainEnt.y) + ts : 0;
    const chainBottomY = chainVertical ? Math.max(chainEnt._anchorY, chainEnt.y) : 0;
    const chainClimb = chainVertical && isStomperPlayer && !onYellowLadder && !(currentTileFlags && currentTileFlags.climbable);
    const chainTopBlocked = chainClimb && p.y <= chainTopY + ts - p.h + 0.5;
    // Read by updateStomperMovement: holding down on a chain climbs instead of ducking.
    p._chainClimbing = chainClimb;
    // Read by updateStomperMovement: pressing down on a horizontal chain drops, it doesn't stomp.
    p._onHChain = onHChain;
    // Read by updateStomperMovement: on any ladder or chain, down climbs instead of ducking.
    p._onClimbable = onLadder || onHChain;
    p._onLadder = !!(onYellowLadder || currentTileFlags?.climbable);

    const jumpHeld = this.isKeyDown('jump');
    // A fresh press (not a jump that's been held since climbing): used to jump off a chain's top.
    const jumpEdge = jumpHeld && !p._jumpWasHeld;
    if (surfaceBlock && p.grounded) {
      // Ray706: a jump throws 8 puffs, spread 5 x 3 tiles/s around vy 3.2, gravity 8.
      if (jumpEdge) {
        for (let i = 0; i < 8; i++) this.spawnPixelFrogSurfaceParticle(p, surfaceBlock.subtype, (Math.random() - 0.5) * 5, 3.2 + (Math.random() - 0.5) * 3, 8);
      }
      p._pfSurfaceDust = (p._pfSurfaceDust || 0) - dt;
      // Sand and mud puff while walking; ice puffs while moving faster than 5 tiles/s.
      const isIce = surfaceBlock.subtype === 'pf_ice';
      const surfaceMoving = isIce ? Math.abs(p.vx) / this.tileSize > 5 : p.state === 'walk';
      if (surfaceMoving && p._pfSurfaceDust <= 0) {
        p._pfSurfaceDust = isIce ? PF_SURFACE_PARTICLE.iceInterval : PF_SURFACE_PARTICLE.runInterval;
        const count = isIce ? 1 : 2;
        for (let i = 0; i < count; i++) this.spawnPixelFrogSurfaceParticle(p, surfaceBlock.subtype, -(p.facing || 1) * 0.8, 0.8, 4);
      }
    }
    p._jumpWasHeld = jumpHeld;
    const crouchHeld = (isHandheldPlayer || isStomperPlayer || isKenney16Player) && !onLadder && !onHChain && p.grounded && this.isKeyDown('down');
    // R140: Clear jump lock once user releases key
    if (!jumpHeld) p._jumpLocked = false;

    const rotationRadians = this.levelRotation * Math.PI / 180;
    const gravityMagnitude = Math.hypot(this.gravityDirection.x, this.gravityDirection.y) || this.gravity;
    const gravityX = this.gravityDirection.x / gravityMagnitude;
    const gravityY = this.gravityDirection.y / gravityMagnitude;
    // The local tangent that maps to screen-right after the level transform.
    const screenRightX = Math.cos(rotationRadians);
    const screenRightY = -Math.sin(rotationRadians);
    p.gravityDirection = { ...this.gravityDirection };
    p.gravityVector = { x: gravityX, y: gravityY };

    const tangentVelocity = p.vx * screenRightX + p.vy * screenRightY;
    const gravityVelocity = p.vx * gravityX + p.vy * gravityY;
    // Sand and mud slow the walking speed and ease into it; ice keeps the speed it has (pixel-frog-surfaces.js.tpl).
    const surfaceSpeed = surfaceCtl ? speed * surfaceCtl.speedScale : speed;
    const setScreenHorizontalVelocity = direction => {
      const targetTangent = direction * surfaceSpeed;
      const tangent = surfaceCtl ? stepPixelFrogSurfaceSpeed(tangentVelocity, targetTangent, surfaceBlock.subtype, dt, true) : targetTangent;
      p.vx = gravityX * gravityVelocity + screenRightX * tangent;
      p.vy = gravityY * gravityVelocity + screenRightY * tangent;
    };

    // A side arrow's thrust holds for its launch time: keys and drag leave its velocity alone.
    if (p._arrowLaunchTime > 0) {
      // Keep the bounce velocity set by updatePixelFrogTrap.
    } else if (this.isKeyDown('left')) {
      setScreenHorizontalVelocity(-1);
      p.facing = -1;
      p.state = (onLadder || onHChain) ? 'climb' : (isKenney16Player && p._kenneyRunning ? 'run' : 'walk');
    } else if (this.isKeyDown('right')) {
      setScreenHorizontalVelocity(1);
      p.facing = 1;
      p.state = (onLadder || onHChain) ? 'climb' : (isKenney16Player && p._kenneyRunning ? 'run' : 'walk');
    } else {
      const drag = Math.pow(cfg.resistance || 0.7, dt * 60);
      const surfaceTangent = surfaceCtl ? stepPixelFrogSurfaceSpeed(tangentVelocity, 0, surfaceBlock.subtype, dt, false) : tangentVelocity * drag;
      const slowedTangent = (p._chainDetachTime > 0 && p._chainDetachDir) ? p._chainDetachDir * speed : surfaceTangent;
      p.vx = gravityX * gravityVelocity + screenRightX * slowedTangent;
      p.vy = gravityY * gravityVelocity + screenRightY * slowedTangent;
      p.state = 'idle';
    }

    if (onHChain || onLadder) {
      // Climbing ladders/ropes/chains: move up, down, left, or right while gripping.
      // Stomper uses its walking pose on chains; ladders keep the climb pose.
      const chainOnly = inChain && !onYellowLadder && !(currentTileFlags && currentTileFlags.climbable);
      p.grounded = true;
      p.state = isStomperPlayer && chainOnly ? 'walk' : 'climb';
      if (onHChain) {
        // Horizontal chain: a real jump clears the chain above (not a slow climb); holding down
        // drops off onto whatever chain is below.
        if (jumpHeld && !p._jumpLocked) {
          p.vy = -Math.abs(jumpForce) * 1.3;
          p.grounded = false;
          p._jumpLocked = true;
          p._chainDetachTime = 0.45;
          p._chainDetachDir = 0;
        } else if (this.isKeyDown('down')) {
          p.vy = speed;
          p.grounded = false;
          p._chainDetachTime = 0.25;
          p._chainDetachDir = 0;
        } else { p.vy = 0; }
      } else if (jumpEdge && !p._jumpLocked && chainClimb && chainTopBlocked) {
        // Anchor block above: push sideways off the chain column and let gravity take over.
        p.vy = 0;
        p.grounded = false;
        p._jumpLocked = true;
        p._chainDetachTime = 0.3;
        p._chainDetachDir = p.facing === -1 ? -1 : 1;
      } else if (jumpHeld && !p._jumpLocked) { p.vy = -speed; }
      else if (this.isKeyDown('down')) { p.vy = speed; }
      else { p.vy = 0; }
    } else {
      if (!p.grounded) p.state = 'jump';
      else if (crouchHeld) {
        p.state = 'crouch';
        p.vx = 0;
      }
      if (jumpHeld && p.grounded && !p._jumpLocked && !crouchHeld) {
        // R141: Check for paired door overlap first to prioritize entry over jumping
        let door = null;
        for (const g of this.goalposts) {
          if (g.subtype === 'paired_door' && rectsOverlap(p, g)) {
            door = g; break;
          }
        }
        if (door && p._lastGoalId !== door.id) {
          this.handlePairedDoor(door);
        } else {
          const jumpSpeed = Math.abs(jumpForce);
          p.vx = -gravityX * jumpSpeed;
          p.vy = -gravityY * jumpSpeed;
          p.grounded = false;
          this.playSlot(p, 'jumpSoundId', 'jump');
        }
      }
      // R142: Disable gravity while inside a wrap entity to allow floating through portals
      // Also disable gravity while being carried by a conveyor (no gravity on belts).
      if (!p.isInsideWrap && !p._conveyorCarried) {
        // Apply screen-down gravity in level-local coordinates. PhysicsCore
        // resolves both axes, so 90°/270° rotations fall along the level's
        // local X axis while still appearing vertically downward on screen.
        p.vx += this.gravityDirection.x * gravityScale * dt;
        p.vy += this.gravityDirection.y * gravityScale * dt;
      }
      const maxGravitySpeed = 800 * this.physicsScale;
      const currentGravitySpeed = p.vx * gravityX + p.vy * gravityY;
      if (currentGravitySpeed > maxGravitySpeed) {
        const excess = currentGravitySpeed - maxGravitySpeed;
        p.vx -= gravityX * excess;
        p.vy -= gravityY * excess;
      }
    }

    if (isStomperPlayer) this.updateStomperMovement(dt, p, cfg);

    p.animTimer = (p.animTimer || 0) + dt;
    // Kenney poses are selected after physics, once the true resting state is known.
    if (!isKenney16Player) p.tileId = this.resolveEntityTileId(p);

    const vyBefore = p.vy;
    // R142: Disable collisions while inside wrap zones
    if (p.isInsideWrap) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    } else {
      this.resolveCollisions(p, dt);
    }
    if (chainClimb) {
      const minY = chainTopY + ts - p.h, maxY = chainBottomY - p.h;
      if (p.y < minY) p.y = minY;
      if (p.y > maxY) p.y = maxY;
    }

    this.checkWraps(p, true, dt);

    if (isStomperPlayer && !wasGrounded && p.grounded && p.state !== 'climb' &&
        p._stomperMode === 'stomp' && !p._stomperStompFxPlayed) {
      p._stomperStompFxPlayed = true;
      this.spawnEntityFx(p, 'stomp', { x: p.x + p.w / 2, y: p.y + p.h });
    }

    // R117: Check for item block headbutts (moved after resolution for 100% reliability)
    // Triggers if we were moving up and got stopped by a ceiling
    if (vyBefore < 0 && p.vy >= 0) {
      const headRect = { x: p.x + 4, y: p.y - 10, w: p.w - 8, h: 12 };
      for (const obs of [...this.obstacles]) {
        if (isPixelFrogRouteHead(obs)) continue; // heads are not head-bump blocks
        if (isPixelFrogBox(obs)) {
          if (rectsOverlap(headRect, obs)) this.hitPixelFrogBox(obs);
          continue;
        }
        const isCoinBlock = obs.subtype === 'coin_block';
        const isHeartBlock = obs.subtype === 'heart_block';
        const isEnemyBlock = obs.subtype === 'enemy_block';
        const isKppLockBlock = obs.props?.kenneyPixelPlatformerBlockKind === 'lock';
        const isKppUnlockedLockBlock = isKppLockBlock && obs.props?.locked === false;
        const isYellowBlock = obs.subtype === 'yellow_block' || isKppUnlockedLockBlock;
        const isSwitchBlock = obs.subtype && obs.subtype.startsWith('switch_block_');
        const isLockBlock = obs.subtype && obs.subtype.startsWith('lock_block_');
        
        // Brick blocks take part only when they have contents, set on the block or in the Items & Drops sheet.
        const isBrickBlock = BRICK_BLOCK_SUBTYPES.includes(obs.subtype);
        const brickContents = isBrickBlock ? (obs.props?.contents || this.interactionContents(obs.subtype, this.interactionVariantOf(obs)) || '') : '';
        if (isBrickBlock && !brickContents) continue;
        if (isBrickBlock && obs._hitsLeft == null) obs._hitsLeft = Math.max(1, Number(obs.props?.hits) || 1);

        if (!(isCoinBlock || isHeartBlock || isEnemyBlock || isYellowBlock || isSwitchBlock || isLockBlock || isBrickBlock)) continue;
        if (!rectsOverlap(headRect, obs)) continue;

        const color = isSwitchBlock ? obs.subtype.replace('switch_block_', '') : null;
        const isSwitchSolid = isSwitchBlock && this.flags['switch_' + color];
        const canHit = obs._hitsLeft > 0 && (!isSwitchBlock || isSwitchSolid);
        
        // Kill any enemy standing on top of this block (works even if block is empty)
        // R122: Do not kill enemies if the block is an Enemy Block
        if (!isEnemyBlock) {
          const killRect = { x: obs.x, y: obs.y - 10, w: obs.w, h: 15 };
          const excludedFromBump = ['floating_platform', 'moving_platform', 'chain_block', 'blynken', 'wynken', 'nod'];
          for (const enemy of this.enemies) {
            if (enemy.alive && !isIndestructibleSpike(enemy) && !excludedFromBump.includes(enemy.subtype) &&
                !(p.subtype === 'player_stomper' && STOMPER_ENEMY_SUBTYPES.has(enemy.subtype)) &&
                rectsOverlap(killRect, enemy)) {
              this.killEnemy(enemy);
            }
          }
        }

        if (isLockBlock && (obs.props?.locked ?? true)) {
            const color = obs.props?.keyColor || obs.subtype.replace('lock_block_', '') || 'blue';
            if (this.flags['key_' + color]) {
              obs.props.locked = false;
              this.flags['key_' + color] = false;
              const keySub = 'key_' + color;
              if (this.inventory[keySub] > 0) this.inventory[keySub]--;
              this.audio.play('powerup');
              const colorMap = { red: 'block_red', yellow: 'block_yellow', blue: 'block_blue', green: 'block_green' };
              obs.tileId = obs.baseTileId = isKppLockBlock
                ? (obs.props.kenneyPixelPlatformerUnlockedTileId || 'kenney-pixel-platformer-16:Yellow-Block')
                : obs.props?.kenney16SpriteSet === 'lock'
                  ? color + '-block'
                  : colorMap[color] || 'block_yellow';
              const contents = obs.props?.contents || 'coin_gold';
              const blockPop = this.interactionPopPlacement(obs, obs.subtype || '', 'up');
              if (!isKppLockBlock && !contents.startsWith('switch_')) this.playSlot(obs, 'popOutSoundId');
              if (isKppLockBlock) {
                // The unlocked block keeps its contents until the next hit.
                obs._hitsLeft = Math.max(1, Number(obs._hitsLeft) || 1);
              } else if (contents.startsWith('switch_')) {
                const switchColor = contents.replace('switch_', '');
                this.flags['switch_' + switchColor] = true;
                this.playSlot(obs, 'bumpSoundId', 'block_hit');
              } else if (!this.releaseBlockEntity(obs, contents, 'up')) {
                this.items.push({
                  type: 'item', subtype: contents,
                  x: blockPop.x, y: blockPop.y, w: ts, h: ts,
                  vx: blockPop.vx, vy: blockPop.vy, grounded: false,
                  animTimer: 0, state: 'idle',
                  tileId: contentTileId(contents), baseTileId: contentTileId(contents),
                  isPopping: false, isExitingBlock: true
                });
              }
            } else {
              this.playSlot(obs, 'bumpSoundId', 'block_hit');
            }
        } else if (canHit && (!isLockBlock || isKppLockBlock)) {
          obs._hitsLeft--;
          // Every head hit from below is a bump, including the one that releases contents.
          // A grey brick's final hit breaks it instead.
          if (obs._hitsLeft > 0 || obs.subtype !== 'grey_brick_block') this.playSlot(obs, 'bumpSoundId', 'block_hit');
          else this.playSlot(obs, 'breakSoundId', 'block_hit');
          if (obs._hitsLeft <= 0) {
            obs.hit = true;
            const kenney16SpentTileId = getKenney16SpentTileId(obs);
            if (obs.props?.kenneyPixelPlatformerSpentTileId || kenney16SpentTileId) {
              obs.tileId = obs.baseTileId = obs.props?.kenneyPixelPlatformerSpentTileId || kenney16SpentTileId;
            } else if (isCoinBlock) obs.tileId = obs.baseTileId = 'block_coin';
            else if (isHeartBlock) obs.tileId = obs.baseTileId = 'block_exclamation';
            else if (isEnemyBlock) obs.tileId = obs.baseTileId = 'block_strong_empty';
            // Standard yellow and switch blocks keep their existing empty appearance.
          }

          const hasConfiguredContent = obs.props?.kenney16SpriteSet === 'block' || !!obs.props?.kenneyPixelPlatformerBlockKind;
          const sheetContents = this.interactionContents(obs.subtype, this.interactionVariantOf(obs));
          const contents = hasConfiguredContent
            ? (obs.props?.contents || getKenneyBlockKindContents(obs))
            : isYellowBlock ? (obs.props?.contents || sheetContents || 'coin_gold')
              : isCoinBlock ? (sheetContents || 'coin_gold') : isHeartBlock ? (sheetContents || 'heart')
                : isSwitchBlock ? (obs.props?.contents || sheetContents || 'coin_gold')
                  : isBrickBlock ? brickContents : null;

          const kenney16Visual = getKenney16BlockContentVisual(obs, contents);
          const blockPop = this.interactionPopPlacement(obs, obs.subtype || '', 'up');
          if (contents === 'ladder' || contents === 'metal_ladder') {
            this.activateBlockLadder(obs, BLOCK_LADDER_TILES[contents] || null);
            continue;
          }

          if (contents && !contents.startsWith('switch_')) this.playSlot(obs, 'popOutSoundId');
          if (this.releaseBlockEntity(obs, contents, 'up')) {
            // An enemy or placed entity came out of the block instead of an item.
          } else if (contents && contents.startsWith('coin')) {
            this.coins++;
            this.inventory[contents] = (this.inventory[contents] || 0) + 1;
            this.score += 100;
            this.audio.play('collect_coin');
            // Spawn popping visual item
            this.items.push({
              type: 'item', subtype: contents,
              x: blockPop.x, y: blockPop.y, w: this.tileSize, h: this.tileSize,
              vx: blockPop.vx, vy: blockPop.vy, grounded: false,
              animTimer: 0, state: 'idle',
              tileId: contentTileId(contents, kenney16Visual), baseTileId: contentTileId(contents, kenney16Visual),
              props: kenney16Visual?.props, isPopping: true, life: 0.5
            });
          } else if (contents === 'heart') {
            this.audio.play('powerup');
            // Spawn physical heart that pops up and lands on top (R118)
            this.items.push({
              type: 'item', subtype: 'heart',
              x: blockPop.x, y: blockPop.y, w: this.tileSize, h: this.tileSize,
              vx: blockPop.vx, vy: blockPop.vy, grounded: false,
              animTimer: 0, state: 'idle',
              tileId: kenney16Visual?.tileId || 'heart', baseTileId: kenney16Visual?.tileId || 'heart',
              props: kenney16Visual?.props,
              isPopping: false, isExitingBlock: true
            });
          } else if (contents && !contents.startsWith('switch_')) {
            // Spawn configurable physical powerup from a content block
            this.audio.play('powerup');
            this.items.push({
              type: 'item', subtype: contents,
              x: blockPop.x, y: blockPop.y, w: this.tileSize, h: this.tileSize,
              vx: blockPop.vx, vy: blockPop.vy, grounded: false,
              animTimer: 0, state: 'idle',
              tileId: contentTileId(contents, kenney16Visual), baseTileId: contentTileId(contents, kenney16Visual),
              props: kenney16Visual?.props, isPopping: false, isExitingBlock: true
            });
          } else if (contents?.startsWith('switch_')) {
            this.flags['switch_' + contents.replace('switch_', '')] = true;
          } else if (isEnemyBlock) {
            const enemySubtype = obs.props?.enemyType || 'slime_normal';
            let spawnedTileId = null;

            // R119: Improved spawned tile resolution. 
            let prefix = enemySubtype;
            const mapping = { goomba: 'slime_normal', koopa: 'snail', spiny: 'slime_spike', fly: 'fly', piranha: 'barnacle' };
            if (mapping[prefix]) prefix = mapping[prefix];

            if (this.entityAnimations[prefix]) {
              spawnedTileId = this.entityAnimations[prefix].idle?.[0] || this.entityAnimations[prefix].walk?.[0];
            } else {
              // Fallback: search for related prefixes
              for (const p in this.entityAnimations) {
                if (prefix.includes(p) || p.includes(prefix)) {
                  spawnedTileId = this.entityAnimations[p].idle?.[0] || this.entityAnimations[p].walk?.[0];
                  if (spawnedTileId) break;
                }
              }
            }

            // Resolve default behavior pattern
            let pattern = 'walk';
            if (enemySubtype === 'fly' || enemySubtype === 'bee') pattern = 'fly';
            else if (enemySubtype === 'frog' || enemySubtype === 'slime_block') pattern = 'jump';
            else if (enemySubtype.startsWith('fish')) pattern = 'patrol';
            else if (enemySubtype === 'barnacle' || enemySubtype === 'piranha' || enemySubtype === 'clyde') pattern = 'static';

            const spawned = {
              id: 'spawned_' + Math.random(),
              type: 'enemy', subtype: enemySubtype,
              x: obs.x, y: obs.y - 4, w: this.tileSize, h: this.tileSize,
              vx: 0, vy: (pattern === 'fly' ? -150 : -300) * this.physicsScale, grounded: false, 
              alive: true, direction: 1, timer: 0,
              tileId: spawnedTileId, baseTileId: spawnedTileId,
              animTimer: 0, state: pattern === 'fly' ? 'fly' : 'walk', 
              props: { speed: 0.5, pattern: pattern },
              isHazard: (enemySubtype === 'clyde' || enemySubtype === 'saw' || enemySubtype === 'track_saw'),
              isExitingBlock: true 
            };

            // Barnacle / Piranha special behavior
            if (enemySubtype === 'piranha' || enemySubtype === 'barnacle') {
              spawned.state = 'idle';
              spawned.isPiranha = true;
              spawned._piranhaTimer = 0;
              spawned._piranhaOriginY = obs.y; // Ensure they cycle through the block like a pipe
              spawned.vy = 0;
              spawned.vx = 0;
              spawned.isExitingBlock = false;
            } else if (enemySubtype.startsWith('fish')) {
              // Out of water check
              const ctx = Math.floor((obs.x + this.tileSize/2) / this.tileSize);
              const cty = Math.floor((obs.y - this.tileSize/2) / this.tileSize);
              let hasWater = false;
              for(let dy=-1; dy<=1; dy++) {
                for(let dx=-1; dx<=1; dx++) {
                  if (this.isWaterAt(ctx+dx, cty+dy)) { hasWater = true; break; }
                }
              }
              if (!hasWater) {
                spawned.state = 'idle';
                spawned.props.pattern = 'static';
                spawned.vx = 0;
                spawned.isExitingBlock = false;
              }
            }

            this.enemies.push(spawned);
          }
        } else {
          // Already empty: just make hit sound
          this.playSlot(obs, 'bumpSoundId', 'block_hit');
        }
          
        this.updateUI();

        // Visual bump effect: applies to all active blocks, but only to non-enemy blocks when empty
        if (canHit || isLockBlock || !isEnemyBlock) {
          obs.yOffset = -10;
          setTimeout(() => { if (obs) obs.yOffset = 0; }, 80);
          // A spring resting on the block bumps up with it instead of sinking into it.
          for (const other of this.obstacles) {
            if (other === obs || other.destroyed || other.subtype !== 'spring') continue;
            const restingOnBlock = Math.abs(other.y + other.h - obs.y) < 2 && other.x < obs.x + obs.w && other.x + other.w > obs.x;
            if (!restingOnBlock) continue;
            other.yOffset = -10;
            setTimeout(() => { if (other) other.yOffset = 0; }, 80);
          }
        }
        
        p.vy = 0; 
        break; 
      }
    }

    if (isKenney16Player) {
      // Collision resolution can land a player whose pre-physics state was
      // jump. Do not send that resting actor through the generic frame loop.
      if (p.grounded && !onLadder && !onHChain && !crouchHeld &&
          !this.isKeyDown('left') && !this.isKeyDown('right') &&
          p.state !== 'hurt' && Math.abs(p.vy) < 0.001) p.state = 'idle';
      this.updateKenneyPlayerIdle(p, dt);
      p.tileId = this.resolveEntityTileId(p);
    }
    rrPlayerZones(this, p, dt);
    if (p.invincible > 0) p.invincible -= dt;
  }

  resolveCollisions(ent, dt, forceImmediate = false) {
    const mapW = this.map.width;
    const mapH = this.map.height;
    const ts = this.tileSize;

    // R128: Define collision logic for entities and tiles
    const collisionCallback = (tx, ty) => {
      // Hard map borders (Left, Right, Top)
      if (tx < 0 || tx >= mapW || ty < 0) {
        return { solid: true };
      }

      // Only the player gripping a ladder can pass through overlapping solids.
      // Keep borders, off-ladder blocks, chains, and other actors unchanged.
      if (ent === this.player && ent._onLadder && this.hasLadderAt(tx, ty)) return null;

      // Find top-most tile at this cell to get flags
      for (let i = (this.map.layers || []).length - 1; i >= 0; i--) {
        const layer = this.map.layers[i];
        if (!layer.visible || layer.type !== 'tile' || layer.solid === false) continue;
        const tid = (layer.data && layer.data[ty]) ? layer.data[ty][tx] : null;
        if (tid) {
          return this.tileFlags[tid] || { solid: true };
        }
      }

      // Treat falling blocks and stationary Blynken/Wynken as solid objects for other entities
      for (const e of [...this.enemies, ...this.obstacles]) {
        if ((e.alive === false) || e === ent) continue;
          const solidSubtypes = ['blynken', 'wynken', 'falling_spikes', 'stomper_spike_block', 'stomper_spike_block_up', 'stomper_spike_block_down', 'stomper_spike_block_left', 'stomper_spike_block_right', 'stomper_shooting_block', 'stomper_shooting_block_up', 'stomper_shooting_block_down', 'stomper_shooting_block_left', 'stomper_shooting_block_right', 'steppable_block', 'nod', 'coin_block', 'heart_block', 'enemy_block', 'yellow_block', 'spring', 'chain_block', 'floating_platform', 'moving_platform', 'stomper_bridge_platform', 'falling_brick_spike', 'falling_grey_block', 'grey_brick_block', 'brick_fireball', 'brown_brick_block', 'brown_plank_crate', 'brown_planks_crate', 'brown_crate', 'brown_warning_crate', 'stomper_crate', 'stomper_breakable_brick', 'yellow_block_ladder', 'conveyor', 'switch_block_red', 'switch_block_yellow', 'switch_block_blue', 'switch_block_green', 'lock_block_red', 'lock_block_blue', 'lock_block_green', 'lock_block_yellow'];
        if (solidSubtypes.includes(e.subtype) || isSolidEntityBlock(e)) {
          // A conveyor carrying an entity doesn't block that entity (e.g. vertical belts)
          if (e._carryActive) continue;
          // Optimize: Check if enemy coordinates are even roughly in the same tile before math
          const ety = Math.floor(e.y / this.tileSize);
          if (Math.abs(ty - ety) > 2) continue;

          // Crates can be pushed/fall off-grid, so their rectangle only collides
          // where it actually overlaps the moving entity (no tile-span overhang).
          if (e.subtype === 'brown_plank_crate' || e.subtype === 'brown_planks_crate' || e.subtype === 'brown_crate' || e.subtype === 'brown_warning_crate') {
            const pxOverlap = ent.x < e.x + e.w && ent.x + ent.w > e.x;
            const pyOverlap = ent.y < e.y + e.h && ent.y + ent.h > e.y - 1;
            if (!pxOverlap || !pyOverlap) continue;
          }

          // Improved check: detect if tile query (tx, ty) overlaps with actual block AABB
          const ex1 = Math.floor(e.x / this.tileSize), ex2 = Math.floor((e.x + e.w - 1) / this.tileSize);
          const ey1 = Math.floor(e.y / this.tileSize), ey2 = Math.floor((e.y + e.h - 1) / this.tileSize);
          
          if (tx >= ex1 && tx <= ex2 && ty >= ey1 && ty <= ey2) {
            // Pixel Frog platforms are one-way: they block only a landing from above, never sides or heads.
            // Pixel Frog platforms land on their rider surface (pixelFrogPlatformTop), not the collision top.
            const pfTop = isPixelFrogPlatform(e) ? this.pixelFrogPlatformTop(e) : e.y;
            if (isPixelFrogPlatform(e)) {
              const vy = ent.vy || 0;
              const prevBottom = ent.y + ent.h - vy * dt;
              if (vy < 0 || prevBottom > pfTop + 1) continue;
            }
            const isPlatform = e.subtype === 'floating_platform' || e.subtype === 'moving_platform' || e.subtype === 'stomper_bridge_platform' || isPixelFrogPlatform(e);
            // Chain block top anchor is one-way
            const isChainTop = e.subtype === 'chain_block' && getDropDirection(e) === 'down' &&
              e._anchorY != null && ty === Math.floor(e._anchorY / this.tileSize);
            const isOneWay = isPlatform || isChainTop;
            
            if (isOneWay && ent.y + ent.h > pfTop + 10) continue;

            // R123: Adjust solid bounds for compressed springs to match visual sprite (no "floating" on transparent space)
            if (e.subtype === 'spring' && e.state !== 'sprung') {
              const tid = e.tileId || '';
              const rotation = ((Number(e.rotation) || 0) % 360 + 360) % 360;
              const springDirection = e.props?.kenney16SpringDirection ||
                (tid.includes('rot90') || rotation === 90 ? 'right' :
                  (tid.includes('rot180') || tid === 'spring-down' || rotation === 180 ? 'down' :
                    (tid.includes('rot270') || rotation === 270 ? 'left' : 'up')));
              let sY = e.y, cY = e.y + e.h, lX = e.x, rX = e.x + e.w;
              const thick = this.tileSize * 0.4;
              if (springDirection === 'right') { lX = e.x; rX = e.x + thick; }
              else if (springDirection === 'down') { sY = e.y; cY = e.y + thick; }
              else if (springDirection === 'left') { lX = e.x + e.w - thick; rX = e.x + e.w; }
              else { sY = e.y + e.h - thick; cY = e.y + e.h; }
              return { solid: true, surfaceY: sY, ceilingY: cY, leftX: lX, rightX: rX };
            }

            // Block is solid unless it's strictly falling AND the entity is not on top of it
            // Chain blocks are always solid, even while the brick is moving.
            if (e.subtype === 'chain_block' || e.state !== 'falling' || (ent.y + ent.h <= e.y + 10)) {
              // R103: Switch blocks are only solid when the corresponding switch is pressed
              if (e.subtype.startsWith('switch_block_')) {
                const color = e.subtype.replace('switch_block_', '');
                if (!this.flags['switch_' + color]) continue;
              }
              if (isPixelFrogFire(e)) return pixelFrogFireBaseEdges(e);
              // Return surface/boundary overrides to prevent "mid-air" standing and ghost-collisions
              // Route heads (Spike/Rock) gate vertical contact on horizontal overlap, so a rider beside one is not landed on or bumped by it.
              return { 
                solid: true, 
                passThrough: isOneWay,
                surfaceY: pfTop, 
                ceilingY: e.y + e.h,
                leftX: e.x, 
                rightX: e.x + e.w,
                overlapX: isPixelFrogRouteHead(e)
              };
            }
          }
        }
      }

      return null;
    };

    if (forceImmediate) {
      // High-precision correction pass for displacements (e.g. platform carrying)
      PhysicsCore.resolveVertical(ent, ts, collisionCallback);
      PhysicsCore.resolveHorizontal(ent, ts, collisionCallback);
    } else {
      PhysicsCore.update(ent, this.map, dt, ts, collisionCallback);
    }

    // Post-collision checks (deadly tiles, etc.)
    if (ent === this.player) {
      const hitbox = getPlayerDamageHitbox(ent);
      const minX = Math.floor(hitbox.x / ts);
      const maxX = Math.floor((hitbox.x + hitbox.w - 0.001) / ts);
      const minY = Math.floor(hitbox.y / ts);
      const maxY = Math.floor((hitbox.y + hitbox.h - 0.001) / ts);
      let touchesDeadlyTile = false;
      for (let ty = minY; ty <= maxY && !touchesDeadlyTile; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
          if (this.isDeadly(tx, ty)) {
            touchesDeadlyTile = true;
            break;
          }
        }
      }
      if (touchesDeadlyTile) this.killPlayer();
    }

    // World bounds
    ent.x = Math.max(0, Math.min(ent.x, this.map.width * ts - ent.w));
    if (ent.y > this.map.height * ts) { 
      if (ent === this.player) this.killPlayer(); 
      else {
        this._spawnDrop(ent);
        if (ent.type === 'enemy') this.markEnemyDead(ent);
        else ent.alive = false;
      }
    }
  }

  isSolid(tx, ty, fromAbove = false, callerSubtype = null, callerEntity = null) {
    const flags = this.getTileFlagsAt(tx, ty);
    if (flags) {
      if (flags.solid === false) return false;
      if (flags.climbable) return false; // Ladders are not solid
      if (flags.passThrough && !fromAbove) return false;
      return true;
    }

    // R121: Check for solid entity blocks if no tile is present
    
    // R127: Platforms and heavy hazards ignore other hazards for manual solid checks
    const shouldIgnoreHazards = ['floating_platform', 'moving_platform', 'stomper_bridge_platform', 'nod', 'blynken', 'wynken', 'falling_spikes', 'chain_block'].includes(callerSubtype);
    const hazardList = ['blynken', 'wynken', 'falling_spikes', 'nod', 'floating_platform', 'moving_platform', 'chain_block'];

    for (const e of [...this.enemies, ...this.obstacles]) {
      // Moving hazards must not collide with their own footprint when they
      // query the cell they are entering (especially on upward launches).
      if (e === callerEntity) continue;
      if (e.alive !== false && isSolidEntityBlock(e)) {
        // Pixel Frog platforms are one-way: they only block a landing from above.
        if (isPixelFrogPlatform(e) && !fromAbove) continue;
        if (shouldIgnoreHazards && hazardList.includes(e.subtype)) continue;
        const etx = Math.floor(e.x / this.tileSize);
        const maxEtx = Math.floor((e.x + (e.w || this.tileSize) - 1) / this.tileSize);
        const ety = Math.floor(e.y / this.tileSize);
        // Sand, mud and ice blocks are tall: they block every row they cover.
        const maxEty = Math.floor((e.y + (e.h || this.tileSize) - 1) / this.tileSize);
        const inRow = isPixelFrogSurface(e) || isPixelFrogRouteHead(e) ? ty >= ety && ty <= maxEty : ety === ty;
        if (tx >= etx && tx <= maxEtx && inRow) {
          if (e.subtype.startsWith('switch_block_')) {
            const color = e.subtype.replace('switch_block_', '');
            if (!this.flags['switch_' + color]) return false;
          }
          return true;
        }
      }
    }
    for (const t of this._pfTrophies || []) {
      if (pixelFrogTrophyCoversCell(t, tx, ty, this.tileSize)) return true;
    }
    return false;
  }

  isDeadly(tx, ty) {
    const flags = this.getTileFlagsAt(tx, ty);
    return flags ? !!flags.deadly : false;
  }

  getTile(layerName, tx, ty) {
    const layer = this.map.layers.find(l => l.name === layerName) || this.map.layers[0];
    if (!layer || ty < 0 || ty >= this.map.height || tx < 0 || tx >= this.map.width) return null;
    return layer.data[ty]?.[tx] || null;
  }

  getTileFlagsAt(tx, ty) {
    if (!this.map || !this.map.layers) return null;
    for (let i = this.map.layers.length - 1; i >= 0; i--) {
      const layer = this.map.layers[i];
      if (!layer.visible || layer.type !== 'tile' || layer.solid === false) continue;
      if (ty < 0 || ty >= this.map.height || tx < 0 || tx >= this.map.width) continue;
      const tid = layer.data[ty]?.[tx];
      if (tid) return this.tileFlags[tid] || {};
    }
    return null;
  }

  getClimbableTileFlagsAt(tx, ty) {
    // A solid tile on another layer must not hide the ladder beneath it.
    if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return null;
    for (const layer of this.map.layers || []) {
      if (!layer.visible || layer.type !== 'tile' || layer.solid === false) continue;
      const flags = this.tileFlags?.[layer.data?.[ty]?.[tx]];
      if (flags?.climbable) return flags;
    }
    return null;
  }

  hasLadderAt(tx, ty) {
    if (this.getClimbableTileFlagsAt(tx, ty)) return true;
    const ts = this.tileSize;
    return [...this.enemies, ...this.obstacles].some(e =>
      e.subtype === 'yellow_block_ladder' && e.alive !== false && !e.destroyed &&
      (e.state === 'extending' || e.state === 'extended') &&
      tx * ts < e.x + ts && (tx + 1) * ts > e.x &&
      ty * ts < e.y && (ty + 1) * ts > e.y - (e._ladderHeight || 0) * ts
    );
  }

  // Goal tiles behave like an implicit goal flag entity. Check every tile
  // cell overlapped by the player's body so a goal can be placed directly in
  // a tile layer without requiring a separate goalpost entity.
  getGoalTileAtPlayer() {
    const p = this.player;
    const ts = this.tileSize;
    if (!p || !this.map?.layers || !ts) return null;

    const minTx = Math.floor(p.x / ts);
    const maxTx = Math.floor((p.x + p.w - 0.001) / ts);
    const minTy = Math.floor(p.y / ts);
    const maxTy = Math.floor((p.y + p.h - 0.001) / ts);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (tx < 0 || tx >= this.map.width || ty < 0 || ty >= this.map.height) continue;
        // Prefer the topmost visible tile when layers overlap.
        for (let i = this.map.layers.length - 1; i >= 0; i--) {
          const layer = this.map.layers[i];
          if (!layer.visible || layer.type !== 'tile') continue;
          const tid = layer.data?.[ty]?.[tx];
          if (tid && this.tileFlags[tid]?.goal) {
            return {
              id: `tile-goal:${tid}:${tx}:${ty}`,
              type: 'goalpost',
              subtype: 'goal_tile',
              x: tx * ts,
              y: ty * ts,
              w: ts,
              h: ts,
              tileId: tid,
              props: {}
            };
          }
        }
      }
    }
    return null;
  }

  hasGroundSupportAt(x, y, callerEntity) {
    const tx = Math.floor(x / this.tileSize);
    const ty = Math.floor(y / this.tileSize);
    if (this.isSolid(tx, ty, true, callerEntity?.subtype, callerEntity)) return true;
    const footY = y - 1;
    return [...this.enemies, ...this.obstacles].some(block =>
      block !== callerEntity && block.alive !== false &&
      isSolidEntityBlock(block) &&
      x >= block.x && x < block.x + (block.w || this.tileSize) &&
      Math.abs(footY - block.y) <= 2
    );
  }
}
