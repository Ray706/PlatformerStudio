// engine-stomper.js.tpl — Stomper block, block-hit effects and player damage (PR53.1).
// Split out of engine.js.tpl. Concatenated before it in every bundle; the methods are
// copied onto Engine.prototype at the end of engine.js.tpl.
class EngineStomperMethods {
  updateStomperMovement(dt, p, cfg) {
    const controls = {
      left: this.isKeyDown('left'),
      right: this.isKeyDown('right'),
      down: this.isKeyDown('down'),
      jump: this.isKeyDown('jump')
    };
    const previous = p._stomperControls || {};
    const pressed = key => controls[key] && !previous[key];
    const leftPressed = pressed('left');
    const rightPressed = pressed('right');
    const downPressed = pressed('down');
    const jumpPressed = pressed('jump');
    p._stomperControls = controls;

    const ts = this.tileSize;
    const speedScale = this.physicsScale;
    const wallDirection = this.stomperWallDirection(p);
    let mode = p._stomperMode || 'normal';
    let modeTime = Number(p._stomperModeTime) || 0;
    let modeHandled = false;

    if (mode !== 'normal') {
      modeTime -= dt;
      if (mode === 'dash') {
        const direction = p._stomperModeDirection || p.facing || 1;
        p.vx = direction * (Number(cfg.dashSpeed) || 420) * speedScale;
        p.vy = 0;
        p.facing = direction;
        this.stomperAttack(p, direction > 0 ? 'right' : 'left', 'spin');
        p.state = 'roll';
        modeHandled = true;
        if (wallDirection === direction || modeTime <= 0) mode = 'normal';
      } else if (mode === 'stomp') {
        if (p.grounded) {
          this.playSlot(p, 'powerStompLandSoundId');
          this.stomperCollateral(p);
          mode = 'normal';
        } else {
          p.vx *= Math.pow(0.35, dt * 60);
          p.vy = (Number(cfg.stompSpeed) || 720) * speedScale;
          this.stomperAttack(p, 'down', 'stomp');
          p.state = 'roll';
          modeHandled = true;
        }
      } else if (mode === 'spin_jump') {
        p.vx *= Math.pow(0.55, dt * 60);
        p.vy = -(Number(cfg.blastForce) || 620) * speedScale;
        this.stomperAttack(p, 'up', 'spin_jump');
        p.state = 'spin_jump';
        modeHandled = true;
        if (p.y < (p._stomperSpinJumpStartY ?? p.y) - ts * 3 || p.grounded || modeTime <= 0) mode = 'normal';
      } else if (mode === 'wall_jump') {
        // Reference wall jump: a short horizontal kick that eases out while gravity
        // does the rest. No air control until landing, touching a wall while falling, or down.
        const direction = p._stomperModeDirection || 1;
        p.vx *= Math.pow(0.95, dt * 60);
        // Reference rises at half gravity (falls at full), so cancel half of this frame's gravity while rising.
        if (p.vy < 0) p.vy -= 0.5 * 800 * speedScale * dt;
        p.facing = direction;
        p.state = 'roll';
        // The wall spin defeats enemies in its path, and bumps or breaks blocks if the sheet says so.
        if (wallDirection) this.stomperAttack(p, wallDirection > 0 ? 'right' : 'left', 'wall_spin');
        if (downPressed && !p.grounded) {
          mode = 'normal'; // the normal branch below performs the down stomp this frame
        } else {
          modeHandled = true;
          if (p.grounded || (wallDirection && p.vy > 0) || modeTime <= 0) mode = 'normal';
        }
      } else if (mode === 'hurt') {
        p.vx *= Math.pow(0.2, dt * 60);
        p.state = 'hurt';
        modeHandled = true;
        if ((p.grounded && p.vy >= 0) || modeTime <= 0) mode = 'normal';
      }
      p._stomperModeTime = Math.max(0, modeTime);
    }

    if (mode === 'normal' && !modeHandled) {
      if (p.grounded && controls.down && !p._chainClimbing && !p._onClimbable) {
        p._stomperDuckCharge = (p._stomperDuckCharge || 0) + dt;
        p.vx = 0;
        p.vy = 0;
        if (p._stomperDuckCharge >= (Number(cfg.duckChargeSeconds) || 0.55) && !p._stomperChargeSounded) {
          p._stomperChargeSounded = true;
          this.playSlot(p, 'chargeCompleteSoundId');
        }
        if (p._stomperDuckCharge >= (Number(cfg.duckChargeSeconds) || 0.55) && jumpPressed) {
          mode = 'spin_jump';
          modeTime = 0.42;
          p._stomperSpinJumpStartY = p.y;
          p._stomperModeTime = modeTime;
          p._stomperAttackTargets = new Set();
          p.vy = -(Number(cfg.blastForce) || 620) * speedScale;
          this.playSlot(p, 'chargedJumpSoundId');
          this.stomperAttack(p, 'up', 'spin_jump');
          p.state = 'spin_jump';
        } else {
          p.state = p._stomperDuckCharge >= (Number(cfg.duckChargeSeconds) || 0.55)
            ? 'duck_charged'
            : 'duck';
        }
      } else {
        p._stomperDuckCharge = 0;
        p._stomperChargeSounded = false;
        if (!p.grounded && downPressed && !p._chainClimbing && !p._onHChain) {
          mode = 'stomp';
          p._stomperStompFxPlayed = false;
          p._stomperAttackTargets = new Set();
          modeTime = 1.5;
          p._stomperModeTime = modeTime;
          p.vx = 0;
          p.vy = (Number(cfg.stompSpeed) || 720) * speedScale;
          this.playSlot(p, 'powerStompStartSoundId');
          this.stomperAttack(p, 'down', 'stomp');
          p.state = 'roll';
        } else if (!p.grounded && jumpPressed && wallDirection) {
          mode = 'wall_jump';
          this.playSlot(p, 'wallJumpSoundId');
          p._stomperAttackTargets = new Set();
          modeTime = 3; // safety cap; the mode normally ends on landing or wall contact
          p._stomperModeTime = modeTime;
          p._stomperModeDirection = -wallDirection;
          // Reference wall jump, about 27 degrees off the wall: 200 px/s out and 100 px/s up
          // at 16px tiles, so 400 / 200 in the 32px reference units scaled by speedScale.
          p.vx = p._stomperModeDirection * (Number(cfg.wallJumpSpeed) || 400) * speedScale;
          p.vy = -200 * speedScale;
          p.facing = p._stomperModeDirection;
          p.state = 'roll';
          this.spawnStomperDust(p, wallDirection, 3);
        } else {
          p._stomperDashTapTime = Math.max(0, (p._stomperDashTapTime || 0) - dt);
          const tappedDirection = rightPressed ? 1 : (leftPressed ? -1 : 0);
          if (p.grounded && tappedDirection) {
            if (p._stomperDashTapDirection === tappedDirection && p._stomperDashTapTime > 0) {
              mode = 'dash';
              modeTime = 0.28;
              p._stomperAttackTargets = new Set();
              p._stomperModeTime = modeTime;
              p._stomperModeDirection = tappedDirection;
              p.vx = tappedDirection * (Number(cfg.dashSpeed) || 420) * speedScale;
              p.vy = 0;
              p.facing = tappedDirection;
              this.stomperAttack(p, tappedDirection > 0 ? 'right' : 'left', 'spin');
              p.state = 'roll';
            } else {
              p._stomperDashTapDirection = tappedDirection;
              p._stomperDashTapTime = 0.34;
            }
          }

          if (mode === 'normal') {
            if (!p.grounded) {
              p.state = wallDirection && p.vy > 0
                ? 'wall'
                : (p.vy < 0 ? 'jump' : 'fall');
              if (wallDirection && p.vy > 0) {
                p.facing = -wallDirection;
                // Reference wall slide caps the fall at 20 px/s at 16px tiles (40 in reference units).
                p.vy = Math.min(p.vy, 40 * speedScale);
              }
            } else if (this.isKeyDown('left') || this.isKeyDown('right')) {
              p.state = 'run';
            } else {
              p.state = 'idle';
            }
          }
        }
      }
    }

    this.updateStomperEffects(dt, p, wallDirection);
    this.updateWallSlideSound(p, mode === 'normal' && !p.grounded && !!wallDirection && p.vy > 0, dt);
    this.updateCrouchSound(p);
    p._stomperMode = mode;
    if (mode === 'normal' && !controls.down && p.grounded) p._stomperDuckCharge = 0;
  }

  // Dust puffs at the wall edge, near the feet (slide and wall-jump launch).
  spawnStomperDust(p, side, count) {
    const list = p._stomperDust || (p._stomperDust = []);
    const edgeX = side > 0 ? p.x + p.w : p.x;
    const baseY = p.y + p.h - 6;
    for (let i = 0; i < count; i++) {
      list.push({
        x: edgeX + (Math.random() * 6 - 3),
        y: baseY + (Math.random() * 3 - 1.5),
        vx: (Math.random() * 2 - 1) * 12 * this.physicsScale,
        vy: -(Math.random() * 10 + 4) * this.physicsScale,
        age: 0,
        life: 0.35
      });
    }
  }

  // Afterimages of the spin overlay (roll / spin_jump, which covers stomp and wall jump)
  // and the wall-slide dust, every 5 frames like the reference.
  updateStomperEffects(dt, p, wallDirection) {
    const ghosts = p._stomperGhosts || (p._stomperGhosts = []);
    const dust = p._stomperDust || (p._stomperDust = []);
    for (let i = ghosts.length - 1; i >= 0; i--) {
      ghosts[i].age += dt;
      if (ghosts[i].age >= ghosts[i].life) ghosts.splice(i, 1);
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i];
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.age >= d.life) dust.splice(i, 1);
    }
    if (p.state === 'roll' || p.state === 'spin_jump') {
      // Frame-based cadence like the reference: every simulation frame while stomping or
      // spinning, every 6 frames during a wall jump. The loop runs at a fixed 60 Hz.
      p._stomperGhostFrames = (p._stomperGhostFrames || 0) + 1;
      if (p._stomperGhostFrames >= (p._stomperMode === 'wall_jump' ? 6 : 1)) {
        p._stomperGhostFrames = 0;
        ghosts.push({ x: p.x, y: p.y, facing: p.facing, age: 0, life: 0.5 });
      }
    } else {
      p._stomperGhostFrames = 0;
    }
    if (p.state === 'wall' && !p.grounded && p.vy > 0 && wallDirection) {
      p._stomperDustTimer = (p._stomperDustTimer || 0) + dt;
      if (p._stomperDustTimer >= 5 / 60) {
        p._stomperDustTimer = 0;
        this.spawnStomperDust(p, wallDirection, 1);
      }
    } else {
      p._stomperDustTimer = 0;
    }
  }

  damagePlayer() {
    const p = this.player;
    if (!p || p.invincible > 0 || this.gameState !== 'playing') return;
    this.health = Math.max(0, this.health - 1);
    if (p.subtype === 'player_stomper') {
      p._stomperMode = 'hurt';
      p._stomperModeTime = 0.55;
      p.state = 'hurt';
      p.vx = -(p.facing || 1) * 260 * this.physicsScale;
      p.vy = -260 * this.physicsScale;
    } else {
      p.state = 'hurt';
      p.vx = -(p.facing || 1) * 160 * this.physicsScale;
      p.vy = -180 * this.physicsScale;
    }
    p.grounded = false;
    p.invincible = 1.2;
    if (this.health === 0) {
      this.lives = Math.max(0, this.lives - 1);
      if (this.lives > 0) {
        const spawn = this._playerSpawnPoint || {
          x: this.tileSize,
          y: (this.map.height - 3) * this.tileSize
        };
        p.x = spawn.x;
        p.y = spawn.y;
        p.oldX = spawn.x;
        p.oldY = spawn.y;
        p.vx = 0;
        p.vy = 0;
        p.grounded = false;
        p.state = 'idle';
        p.animTimer = 0;
        p.invincible = 1.2;
        p._healthRefillTimer = 1.2;
        if (p.subtype === 'player_stomper') {
          p._stomperMode = 'normal';
          p._stomperModeTime = 0;
        }
      } else this.gameState = 'dead';
    }
    this.playSlot(this.player, 'defeatedSoundId', 'player_die');
    this.updateUI();
  }

  stomperWallDirection(player) {
    const ts = this.tileSize;
    const topRow = Math.floor((player.y + player.h * 0.25) / ts);
    const bottomRow = Math.floor((player.y + player.h * 0.75) / ts);
    const leftColumn = Math.floor((player.x - 1) / ts);
    const rightColumn = Math.floor((player.x + player.w + 1) / ts);
    for (let row = topRow; row <= bottomRow; row++) {
      if (this.isSolid(leftColumn, row)) return -1;
      if (this.isSolid(rightColumn, row)) return 1;
    }
    return 0;
  }

  activateBlockLadder(obstacle, tiles = null) {
    const props = obstacle.props || (obstacle.props = {});
    if (tiles) {
      props.kenneyPixelPlatformerLadderTopTileId = tiles.top;
      props.kenneyPixelPlatformerLadderMiddleTileId = tiles.middle;
    } else if (props.kenney16SpriteSet === 'block') {
      props.kenneyPixelPlatformerLadderTopTileId = 'ladder-top';
      props.kenneyPixelPlatformerLadderMiddleTileId = 'ladder-middle';
    } else if (props.kenneyPixelPlatformer === true) {
      props.kenneyPixelPlatformerLadderTopTileId ||= 'kenney-pixel-platformer-16:Ladder-Top';
      props.kenneyPixelPlatformerLadderMiddleTileId ||= 'kenney-pixel-platformer-16:Ladder-Middle';
    } else {
      props.kenneyPixelPlatformerLadderTopTileId ||= 'ladder_top';
      props.kenneyPixelPlatformerLadderMiddleTileId ||= 'ladder_middle';
    }
    this.playSlot(obstacle, 'ladderReleaseSoundId');
    obstacle.subtype = 'yellow_block_ladder';
    obstacle.state = 'extending';
    obstacle._ladderHeight = 0;
    obstacle._ladderTarget = Math.max(1, Number(props.ladderHeight) || 5);
    obstacle.alive = true;
    const obstacleIndex = this.obstacles.indexOf(obstacle);
    if (obstacleIndex >= 0) this.obstacles.splice(obstacleIndex, 1);
    this.enemies.push(obstacle);
  }

  stomperHitBlockContents(obstacle, player, direction) {
    const subtype = obstacle.subtype || '';
    const props = obstacle.props || {};
    const isLockBlock = subtype.startsWith('lock_block_') || props.kenney16SpriteSet === 'lock' ||
      props.kenneyPixelPlatformerBlockKind === 'lock';
    if (isLockBlock || obstacle.destroyed) return false;

    const isCoinBlock = subtype === 'coin_block';
    const isHeartBlock = subtype === 'heart_block';
    const isEnemyBlock = subtype === 'enemy_block';
    const isYellowBlock = subtype === 'yellow_block';
    const isSwitchBlock = subtype.startsWith('switch_block_');
    const isContentBlock = isCoinBlock || isHeartBlock || isEnemyBlock || isYellowBlock || isSwitchBlock ||
      !!props.kenneyPixelPlatformerBlockKind || props.kenney16SpriteSet === 'block' || BRICK_BLOCK_SUBTYPES.includes(subtype);
    if (!isContentBlock) return false;
    if (isSwitchBlock && !this.flags['switch_' + subtype.replace('switch_block_', '')]) return false;

    const contents = props.contents || this.interactionContents(subtype, this.interactionVariantOf(obstacle));
    if (!contents && !isEnemyBlock) return false;
    const hitsLeft = Math.max(0, Number(obstacle._hitsLeft ?? props.hits ?? 1));
    if (!hitsLeft) return false;
    obstacle._hitsLeft = hitsLeft - 1;

    const bumpDirection = direction === 'right' ? [-1, 0]
      : direction === 'left' ? [1, 0]
        : direction === 'up' ? [0, 1] : [0, -1];
    obstacle._stomperBumpTimer = 0.16;
    obstacle._stomperBumpDirectionX = bumpDirection[0];
    obstacle._stomperBumpDirectionY = bumpDirection[1];

    if (obstacle._hitsLeft <= 0) {
      obstacle.hit = true;
      const kenney16SpentTileId = getKenney16SpentTileId(obstacle);
      const spentTileId = props.kenneyPixelPlatformerSpentTileId || kenney16SpentTileId ||
        (isCoinBlock ? 'block_coin' : isHeartBlock ? 'block_exclamation' : isEnemyBlock ? 'block_strong_empty' : null);
      if (spentTileId) obstacle.tileId = obstacle.baseTileId = spentTileId;
    }

    this.playSlot(obstacle, 'bumpSoundId', isEnemyBlock ? 'block_hit' : 'powerup');
    if (contents && !contents.startsWith('switch_') && contents !== 'ladder' && contents !== 'metal_ladder') this.playSlot(obstacle, 'popOutSoundId');
    const kenney16Visual = getKenney16BlockContentVisual(obstacle, contents);
    if (contents === 'ladder' || contents === 'metal_ladder') {
      this.activateBlockLadder(obstacle, contents === 'metal_ladder' ? { top: 'kenney-pixel-platformer-16:Ladder-Metal-Top', middle: 'kenney-pixel-platformer-16:Ladder-Metal-Middle' } : null);
      return true;
    }
    if (contents.startsWith('switch_')) {
      const color = contents.replace('switch_', '');
      this.flags['switch_' + color] = true;
      return true;
    }
    if (isEnemyBlock) {
      this.spawnBlockEnemy(obstacle, props.enemyType || 'slime_normal', null, direction);
      return true;
    }
    if (contents.startsWith('enemy:')) {
      this.spawnBlockEnemy(obstacle, contents.slice('enemy:'.length), props.contentsProps, direction);
      return true;
    }
    if (contents.startsWith('obstacle:') || contents.startsWith('door:')) {
      return this.spawnBlockContentEntity(obstacle, contents, props.contentsProps, direction);
    }
    if (contents.startsWith('coin')) {
      this.coins++;
      this.inventory[contents] = (this.inventory[contents] || 0) + 1;
      this.score += 100;
      const pop = this.interactionPopPlacement(obstacle, subtype, direction);
      this.items.push({
        type: 'item', subtype: contents, x: pop.x, y: pop.y,
        w: this.tileSize, h: this.tileSize, vx: pop.vx, vy: pop.vy, grounded: false,
        animTimer: 0, state: 'idle', tileId: contentTileId(contents, kenney16Visual), baseTileId: contentTileId(contents, kenney16Visual),
        props: kenney16Visual?.props, isPopping: true, life: 0.5
      });
      return true;
    }
    const pop = this.interactionPopPlacement(obstacle, subtype, direction);
    this.items.push({
      type: 'item', subtype: contents, x: pop.x,
      y: pop.y,
      w: this.tileSize, h: this.tileSize, vx: pop.vx, vy: pop.vy, grounded: false,
      animTimer: 0, state: 'idle', tileId: contentTileId(contents, kenney16Visual), baseTileId: contentTileId(contents, kenney16Visual),
      props: kenney16Visual?.props, isPopping: false, collected: false, isExitingBlock: true, isPhysicsDrop: contents === 'stomper_gem' || contents === 'stomper_sapphire'
    });
    return true;
  }

  // Releases an enemy out of a block; it pops up and walks off.
  spawnBlockEnemy(obstacle, enemySubtype, options = null, direction = 'up') {
    const pop = this.interactionPopPlacement(obstacle, obstacle.subtype || '', direction);
    this.enemies.push({
      type: 'enemy',
      subtype: enemySubtype,
      x: pop.x,
      y: pop.y,
      w: this.tileSize,
      h: this.tileSize,
      vx: pop.vx,
      vy: pop.vy,
      grounded: false,
      alive: true,
      direction: 1,
      timer: 0,
      animTimer: 0,
      state: 'walk',
      tileId: null,
      baseTileId: null,
      props: { speed: 2, pattern: 'walk', ...(options || {}) },
      isExitingBlock: true,
    });
  }

  // Blocks release an enemy or a placed entity (spring, switch, lever, door) instead of an item.
  releaseBlockEntity(block, contents, direction = 'up') {
    if (!contents) return false;
    if (contents === 'ladder' || contents === 'metal_ladder') {
      this.activateBlockLadder(block, BLOCK_LADDER_TILES[contents] || null);
      return true;
    }
    if (contents.startsWith('enemy:')) {
      this.spawnBlockEnemy(block, contents.slice('enemy:'.length), block.props?.contentsProps, direction);
      return true;
    }
    if (contents.startsWith('obstacle:') || contents.startsWith('door:')) {
      return this.spawnBlockContentEntity(block, contents, block.props?.contentsProps, direction);
    }
    return false;
  }

  // A block releases a spring, switch obstacle, lever or door. It appears on the tile above
  // the block, and its options come from the block's contentsProps (same keys as the entity panel).
  spawnBlockContentEntity(obstacle, contents, contentsProps = null, direction = 'up') {
    const template = INTERACTION_CONTENT_ENTITIES[contents];
    if (!template) return false;
    const props = { ...template.props, ...(contentsProps || {}) };
    const tileId = template.subtype === 'switch' ? 'switch_' + (props.color || 'red')
      : template.subtype === 'lever' ? 'lever-' + (props.position || 'middle')
        : template.tileId;
    this._blockContentSeq = (this._blockContentSeq || 0) + 1;
    const pop = this.interactionPopPlacement(obstacle, obstacle.subtype || '', direction);
    const leavesThroughTop = pop.vx === 0 && pop.vy < 0;
    const base = {
      id: 'block-content-' + this._blockContentSeq,
      type: template.type, subtype: template.subtype, props,
      x: pop.x, y: leavesThroughTop ? obstacle.y - this.tileSize : pop.y, w: this.tileSize, h: this.tileSize,
      vx: leavesThroughTop ? 0 : pop.vx, vy: leavesThroughTop ? 0 : pop.vy, grounded: false, animTimer: 0, state: 'idle',
      tileId, baseTileId: tileId, rotation: 0, hit: false,
      alive: true, destroyed: false, _hitsLeft: 1, _anchorY: null,
    };
    if (template.type === 'goalpost') this.goalposts.push(base);
    else this.obstacles.push(base);
    return true;
  }

  stomperRecoilBlock(obstacle, direction) {
    const bumpDirection = direction === 'right' ? [-1, 0]
      : direction === 'left' ? [1, 0]
        : direction === 'up' ? [0, 1] : [0, -1];
    obstacle._stomperBumpTimer = 0.16;
    obstacle._stomperBumpDirectionX = bumpDirection[0];
    obstacle._stomperBumpDirectionY = bumpDirection[1];
    this.playSlot(obstacle, 'bumpSoundId', 'block_hit');
  }

  stomperAttack(player, direction, attackType) {
    const allowed = attackType === 'spin' || attackType === 'stomp' || attackType === 'spin_jump' || attackType === 'wall_spin';
    if (player?.subtype !== 'player_stomper' || !allowed ||
        ((attackType === 'spin' || attackType === 'wall_spin') && direction !== 'left' && direction !== 'right') ||
        (attackType === 'stomp' && direction !== 'down') ||
        (attackType === 'spin_jump' && direction !== 'up')) return false;

    const ts = this.tileSize;
    const range = ts * 0.7;
    // The charged blast (spin_jump) bumps whatever touches the player: above, left or right.
    const hitbox = attackType === 'spin_jump'
      ? { x: player.x - range, y: player.y - range, w: player.w + range * 2, h: player.h + range }
      : direction === 'left'
      ? { x: player.x - range, y: player.y + player.h * 0.15, w: range, h: player.h * 0.7 }
      : direction === 'right'
        ? { x: player.x + player.w, y: player.y + player.h * 0.15, w: range, h: player.h * 0.7 }
        : direction === 'up'
          ? { x: player.x + player.w * 0.15, y: player.y - range, w: player.w * 0.7, h: range }
          : { x: player.x + player.w * 0.15, y: player.y + player.h, w: player.w * 0.7, h: range };
    const attackTargets = player._stomperAttackTargets ||= new Set();

    // Ladder blocks that have not extended yet live in the enemies list, so
    // a spin (side) or spin jump (below) hit extends them like a head bump.
    if (attackType === 'spin' || attackType === 'spin_jump') {
      for (const ladder of this.enemies) {
        if (ladder.subtype !== 'yellow_block_ladder' || ladder.state !== 'idle' || attackTargets.has(ladder)) continue;
        if (!rectsOverlap(hitbox, ladder)) continue;
        attackTargets.add(ladder);
        if ((ladder.props?.contents || 'ladder') === 'ladder') {
          ladder.state = 'extending';
          ladder._ladderHeight = 0;
          ladder._ladderTarget = ladder.props?.ladderHeight || 5;
          this.playLadderRelease(ladder, 'block_hit');
          return true;
        }
      }
    }

    let hitSomething = false;
    for (const obstacle of this.obstacles) {
      if (obstacle.destroyed || obstacle._unbreakable || obstacle.subtype === 'conveyor') continue;
      // Pixel Frog platforms are not blocks: stomps, spins and blasts pass through them.
      if (isPixelFrogPlatform(obstacle)) continue;
      if (!rectsOverlap(hitbox, obstacle)) continue;

      // Every block the attack touches releases its contents, and every breakable one breaks.
      if (obstacle.subtype === 'yellow_block_ladder' ||
          obstacle.props?.kenneyPixelPlatformerIndestructible === true) continue;
      if (attackTargets.has(obstacle)) continue;
      attackTargets.add(obstacle);
      // A down stomp hits from above; the spin and charged blast hit from the side or below.
      const hitDirection = attackType === 'stomp' ? 'down'
        : attackType === 'spin' || attackType === 'wall_spin' ? direction : this.blastDirectionFor(player, obstacle);
      const blockKey = attackType === 'stomp' ? 'power_stomp'
        : attackType === 'spin_jump' && hitDirection === 'up' ? 'charged_blast_below' : attackType;
      const rule = this.interactionBlockRule(blockKey);
      if (rule.bump) this.bumpEnemiesOn(obstacle, player);
      const breaks = rule.break && isStomperBreakable(obstacle);
      const released = (rule.bump || breaks) ? this.stomperHitBlockContents(obstacle, player, hitDirection) : false;
      if (breaks) {
        if (attackType === 'stomp' && !player._stomperStompFxPlayed) {
          player._stomperStompFxPlayed = true;
          this.spawnEntityFx(player, 'stomp', { x: obstacle.x + obstacle.w / 2, y: obstacle.y });
        }
        this.destroyBlock(obstacle);
        hitSomething = true;
      } else if (released) {
        hitSomething = true;
      } else if (rule.bump && attackType !== 'stomp' && isSpinRecoilBlock(obstacle)) {
        this.stomperRecoilBlock(obstacle, hitDirection);
        hitSomething = true;
      }
    }
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.subtype === 'yellow_block_ladder' || !rectsOverlap(hitbox, enemy)) continue;
      if (isIndestructibleSpike(enemy) && !SPIKE_SLIME_SUBTYPES.has(enemy.subtype)) continue;
      // A landing from above is left to the collision pass, which hurts the player.
      if (isSherpaTopLanding(enemy, player, this.gravityDirection)) continue;
      // The interaction sheet decides whether this attack defeats, dazes, or misses the enemy.
      const verdict = this.interactionEnemyVerdict(enemy, this.interactionEnemyKey(attackType, player, enemy), player.starTime > 0);
      if (verdict === 'daze') {
        this.stunStomperEnemy(enemy);
        continue;
      }
      if (verdict === 'none' && enemy._segments) enemy._angryTimer = 0.8;
      if (verdict !== 'defeat') continue;
      if (enemy._segments && !this.segmentedEnemyDefeated(enemy, player.starTime > 0)) { hitSomething = true; continue; }
      if (attackType === 'stomp' && !player._stomperStompFxPlayed) {
        player._stomperStompFxPlayed = true;
        this.spawnEntityFx(player, 'stomp', { x: enemy.x + enemy.w / 2, y: enemy.y });
      }
      this.killEnemy(enemy);
      return true;
    }
    return hitSomething;
  }

  // A power stomp that lands also hits the enemies on the tiles directly left and right of its landing spot.
  stomperCollateral(player) {
    const ts = this.tileSize;
    const col = Math.floor((player.x + player.w / 2) / ts);
    for (const side of [-1, 1]) {
      const zone = { x: (col + side) * ts, y: player.y, w: ts, h: player.h };
      for (const enemy of [...this.enemies]) {
        if (!enemy.alive || enemy.subtype === 'yellow_block_ladder') continue;
        const overlapsX = enemy.x < zone.x + zone.w && enemy.x + enemy.w > zone.x;
        const overlapsY = enemy.y < zone.y + zone.h + 4 && enemy.y + enemy.h > zone.y - 4;
        if (overlapsX && overlapsY) this.applySideVerdict(enemy, 'stomp_collateral');
      }
    }
  }

  // Side hits (bumped blocks, stomp collateral) use the sheet verdict without the star override.
  applySideVerdict(enemy, attackKey) {
    const verdict = this.interactionEnemyVerdict(enemy, attackKey, false);
    if (verdict === 'daze') this.stunStomperEnemy(enemy);
    else if (verdict === 'defeat') this.killEnemy(enemy);
  }

  stunStomperEnemy(enemy) {
    if (!enemy || !(STOMPER_ENEMY_SUBTYPES.has(enemy.subtype) || enemy._segments)) return;
    enemy._stunned = true;
    enemy._stunTimer = 1.25;
    enemy._stunElapsed = 0;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.state = 'stunned';
    enemy.tileId = this.resolveEntityTileId(enemy);
  }
}
