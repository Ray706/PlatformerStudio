// engine-collisions.js.tpl — Player/enemy, obstacle, item, goal and trigger collision checks (PR53.1).
// Split out of engine.js.tpl. Concatenated before it in every bundle; the methods are
// copied onto Engine.prototype at the end of engine.js.tpl.
class EngineCollisionMethods {
  checkObstacleCollisions() {
    if (this.player?._directorControlled) return;
    if (!this.player || this.gameState !== 'playing') return;
    const p = this.player;
    const ts = this.tileSize;
    for (const obs of this.obstacles) {
      if (!obs.props?.collisionSoundId || this.isBlockPlatform(obs)) continue;
      const touching = rectsOverlap(p, obs);
      if (touching && !obs._soundTouching) this.playSlot(obs, 'collisionSoundId');
      obs._soundTouching = touching;
    }

    // Player bomb placement: hold B (action) + Down when standing still on ground
    if (this.isKeyDown('action') && this.isKeyDown('down') && this.player.grounded && Math.abs(this.player.vx) < 10) {
      if (!this.player._bombHoldTime) this.player._bombHoldTime = 0;
      this.player._bombHoldTime += 0.016;
      if (this.player._bombHoldTime >= 0.5 && !this.player._bombPlaced) {
        this.player._bombPlaced = true;
        this.placeBomb();
      }
    } else {
      this.player._bombHoldTime = 0;
      this.player._bombPlaced = false;
    }

    // Pick up a placed bomb: hold B (action) + Up over an un-exploded bomb
    if (this.isKeyDown('action') && this.isKeyDown('jump')) {
      for (let i = this.bombs.length - 1; i >= 0; i--) {
        const b = this.bombs[i];
        if (!b) continue;
        if (b.timer > 0 && rectsOverlap(p, b)) {
          this.bombs.splice(i, 1);
          this.audio.play('powerup');
          break;
        }
      }
    }
    const actionPressed = this.isKeyDown('action');
    if (!actionPressed) this._interactionLock = false;
    const canInteract = actionPressed && !this._interactionLock;

    for (const obs of this.obstacles) {
      if (obs.subtype === 'lever' || obs.subtype === 'switch' || obs.subtype.includes('custom_')) {
        const overlapsInteraction = rectsOverlap(p, obs);
        // All switch obstacles (and levers/custom switches) use the same trigger: B held while overlapping.
        const shouldPressSwitch = overlapsInteraction && canInteract;
        if (shouldPressSwitch) {
          // Interact logic (switches/levers)
          if (obs.subtype.includes('lever')) {
            const positions = obs.props?.validPositions || ['left', 'middle', 'right'];
            const curIdx = positions.indexOf(obs.props.position || 'middle');
            const nextPosition = positions[(curIdx + 1) % positions.length];
            obs.props.position = nextPosition;
            if (!obs.props.isCustom) {
              obs.tileId = obs.props?.kenneyPixelPlatformerLever
                ? { left: 'kenney-pixel-platformer-16:Level-Left', middle: 'kenney-pixel-platformer-16:Lever-Middle', right: 'kenney-pixel-platformer-16:lever-Right' }[nextPosition]
                : obs.props?.kenney16SpriteSet === 'lever'
                  ? 'lever-' + nextPosition
                  : nextPosition === 'left' ? 'lever_left' : (nextPosition === 'right' ? 'lever_right' : 'lever');
            } else {
              const customTile = nextPosition === 'left' ? obs.props.tileIdLeft :
                (nextPosition === 'right' ? obs.props.tileIdRight : obs.baseTileId);
              if (customTile) obs.tileId = customTile;
            }
            if (obs.props?.targetFlag) this.flags[obs.props.targetFlag] = true;
            if ((obs.props?.behavior || 'rotate_level') === 'conveyor') {
              const targetConveyor = this.obstacles.find(candidate =>
                candidate.subtype === 'conveyor' &&
                candidate.id === obs.props?.targetConveyorId
              );
              if (targetConveyor) {
                this.cycleConveyorDirection(targetConveyor, obs.props?.conveyorTurnDirection);
              }
            } else {
              this.rotateLevelFromTrigger(obs);
            }
            this.audio.play('block_hit');
          } else {
            obs.props.pressed = !obs.props.pressed;
            const behavior = obs.props?.behavior || 'switch_blocks';
            // R103: Toggle the corresponding flag only when this switch is
            // configured to control switch-block solidity.
            const color = obs.props?.color;
            if (behavior === 'switch_blocks' && color && obs.props.pressed) {
              this.flags['switch_' + color] = true;
            } else if (behavior === 'switch_blocks' && color) {
              this.flags['switch_' + color] = false;
            }
            if (!obs.props.isCustom) {
              if (obs.props?.kenneyPixelPlatformerSwitchReadyTileId) {
                obs.tileId = obs.props.pressed
                  ? obs.props.kenneyPixelPlatformerSwitchPressedTileId
                  : obs.props.kenneyPixelPlatformerSwitchReadyTileId;
              } else if (obs.props?.kenney16SpriteSet === 'switch') {
                const switchBaseId = (obs.props?.color || 'blue') + '-switch' + (obs.props?.kenney16SwitchVariant === 'b' ? '-b' : '');
                obs.tileId = switchBaseId + (obs.props.pressed ? '-down' : '');
              } else {
                obs.tileId = `switch_${obs.props?.color || 'blue'}${obs.props.pressed ? '_pressed' : ''}`;
              }
            } else {
              const customTile = obs.props.pressed ? obs.props.tileIdPressed : obs.props.tileIdReady;
              if (customTile) obs.tileId = customTile;
            }
            if (obs.props?.targetFlag) this.flags[obs.props.targetFlag] = !!obs.props.pressed;
            if (behavior === 'rotate_level') {
              this.rotateLevelFromTrigger(obs);
            }
            this.audio.play('block_hit');
          }
          this._interactionLock = true;
        }
      }

      if (obs.subtype === 'spring') {
        // Detect direction based on tileId suffix or rotation
        let dir = obs.props?.kenney16SpringDirection || 'up';
        const rotation = ((Number(obs.rotation) || 0) % 360 + 360) % 360;
        if (!obs.props?.kenney16SpringDirection) {
          if (obs.tileId.includes('rot90') || rotation === 90) dir = 'right';
          else if (obs.tileId.includes('rot180') || obs.tileId === 'spring-down' || rotation === 180) dir = 'down';
          else if (obs.tileId.includes('rot270') || rotation === 270) dir = 'left';
        }

        // R123: Define hit-rect to match visible sprite area (ignore transparent space)
        const thick = this.tileSize * 0.4;
        let sx = obs.x, sy = obs.y, sw = obs.w, sh = obs.h;
        if (obs.state !== 'sprung') {
          if (dir === 'right') { sw = thick; }
          else if (dir === 'down') { sh = thick; }
          else if (dir === 'left') { sx = obs.x + obs.w - thick; sw = thick; }
          else { sy = obs.y + obs.h - thick; sh = thick; }
        }
        const hitRect = { x: sx, y: sy, w: sw, h: sh };
        this.springLaunchOthers(obs, dir, hitRect);
        const checkRect = { x: p.x - 2, y: p.y - 2, w: p.w + 4, h: p.h + 4 };

        if (rectsOverlap(checkRect, hitRect)) {
          // R124: Significantly higher default force for horizontal springs to push ~5 cells 
          // (Compensates for high physics drag at default values)
          const force = this.springForce(obs, dir);

          let triggered = false;

          if (dir === 'up' && p.vy >= 0 && p.y + p.h >= sy - 5) {
            p.vy = -force;
            p.y = sy - p.h;
            triggered = true;
          } else if (dir === 'down' && p.vy <= 0 && p.y <= sy + sh + 5) {
            p.vy = force;
            p.y = sy + sh;
            triggered = true;
          } else if (dir === 'left' && p.vx >= 0 && p.x + p.w >= sx - 5) {
            p.vx = -force;
            p.x = sx - p.w;
            triggered = true;
          } else if (dir === 'right' && p.vx <= 0 && p.x <= sx + sw + 5) {
            p.vx = force;
            p.x = sx + sw;
            triggered = true;
          }

          if (triggered && obs.state !== 'sprung') {
            this.playSlot(obs, 'springReleaseSoundId', 'jump');
            obs.state = 'sprung';
            obs._springTimer = obs.props?.kenney16SpriteSet === 'spring' ? 0.16 : 0.5;
            
            // Visual swap using metadata propagated to tileFlags
            const flags = this.tileFlags[obs.baseTileId] || {};
            if (flags.sprungTile) {
              let sprungId = flags.sprungTile;
              if (obs.tileId.includes('_rot')) {
                const rot = obs.tileId.split('_rot')[1];
                sprungId += '_rot' + rot;
              }
              obs.tileId = sprungId;
            } else if (obs.props?.kenney16SpriteSet === 'spring') {
              obs.tileId = 'spring-sprung';
            } else if (obs.props?.kenneyPixelPlatformerSpring) {
              obs.tileId = obs.props.kenneyPixelPlatformerSprungTileId || obs.tileId;
            }
          }
        }
      }
    }
  }

  checkPlayerEnemyCollisions() {
    if (this.player?._directorControlled) return;
    if (!this.player) return;
    const p = this.player;
    const isStar = p.starTime > 0;
    const isLevelRotated = Math.abs((this.levelRotation || 0) % 360) > 0.001;
    const gravityVector = p.gravityVector || { x: 0, y: 1 };
    const gravityLength = Math.hypot(gravityVector.x, gravityVector.y) || 1;
    const gravityX = gravityVector.x / gravityLength;
    const gravityY = gravityVector.y / gravityLength;
    const playerCenterX = p.x + p.w / 2;
    const playerCenterY = p.y + p.h / 2;
    
    for (const e of this.enemies) {
      if (!e.alive || e._dying) continue;
      if (rrIsHazard(e)) { rrCollide(this, e, p); continue; }
      // A dazed walker only hurts the player if the damage sheet says so.
      if (e._stunned) {
        if (rectsOverlap(getPlayerDamageHitbox(p), e)) this.hurtPlayer('dazed');
        continue;
      }
      // Ducking keeps the player clear of flying enemies and fireballs.
      const flyingOrFireball = e.subtype === 'fly' || e.subtype === 'stomper_flyer' || e.subtype === 'lava_fireball' ||
        e.subtype === 'brick_fireball' || e.props?.pattern === 'fly' || e.state === 'fly';
      if (flyingOrFireball && (p.state === 'duck' || p.state === 'duck_charged' || p.state === 'crouch') &&
        this.interactionHurts('flyer', this.playerDamageState(p)) === false) continue;
      const collisionHitbox = e.subtype === 'stomper_projectile' ? p : getPlayerDamageHitbox(p);
      if (rectsOverlap(collisionHitbox, e)) {
        if (e.subtype === 'stomper_projectile') {
          this.hurtPlayer('projectile');
          e.alive = false;
          continue;
        }

        const stomperEnemyContact = p.subtype === 'player_stomper' && STOMPER_ENEMY_SUBTYPES.has(e.subtype);

        // Star power cannot kill Stomper enemies; a normal top landing still stuns them.
        if (isStar && stomperEnemyContact) {
          if (this.interactionEnemyVerdict(e, 'star') === 'defeat') {
            this.killEnemy(e);
            continue;
          }
          if (p.vy > 0 && p.y + p.h < e.y + e.h * 0.6) {
            this.jumpOnEnemy(e);
            p.vy = -250 * this.physicsScale;
          }
          continue;
        }

        // Star Powerup kills most enemies on contact
        if (isStar) {
          // Differentiation: Environmental hazards are invincible to the Star powerup
          const isInvincibleToStar = isIndestructibleSpike(e) || e.isTrackSaw || e.subtype === 'blynken' || e.subtype === 'wynken' || e.subtype === 'steppable_block' || e.subtype === 'nod';
          if (isInvincibleToStar) {
            continue;
          }
          if (this.interactionEnemyVerdict(e, 'star') !== 'defeat') continue;
          this.killEnemy(e);
          continue;
        }

        if (p.invincible > 0) continue;

        // R78: Hazardous/spiky enemies damage the player even on a stomp.
        // Match by subtype as well as the current animation frame so the
        // hazard face keeps its damage behavior after level rotation and
        // during animation/frame changes.
        const isContactHazard = e.subtype === 'slime_fire' ||
                                e.subtype === 'slime_spike' ||
                                e.tileId?.includes('slime_fire') ||
                                e.tileId?.includes('slime_spike') ||
                                e.subtype === 'spiny' ||
                                e.subtype === 'clyde' ||
                                e.subtype === 'hill_bully' ||
                                e.isTrackSaw;
        if (isContactHazard) {
          this.hurtPlayer('hazard');
          continue;
        }

        // Block logic: crushing damage or spike damage
        if (e.subtype === 'blynken' || e.subtype === 'wynken' || e.subtype === 'falling_spikes' || e.subtype === 'pop_up_spikes' || e.subtype === 'steppable_block' || e.subtype === 'nod' || e.subtype === 'chain_block' || e.subtype === 'floating_platform' || e.subtype === 'moving_platform' || e.subtype === 'falling_brick_spike' || e.subtype === 'lava_fireball' || e.subtype === 'falling_grey_block' || e.subtype === 'yellow_block_ladder') {
          // Nod and platforms are non-lethal (R115)
          if (e.subtype === 'nod' || e.subtype === 'floating_platform' || e.subtype === 'moving_platform') continue;
          
          // Crushed if block is falling fast and player is underneath
          if (e.vy > 100 && p.y + p.h > e.y + e.h * 0.4) {
            this.hurtPlayer('crusher', p.vy > 0);
          } else if (e.subtype === 'falling_spikes' || e.subtype === 'pop_up_spikes') {
            // Falling spikes (or stationary floor spikes) are always deadly on contact
            this.hurtPlayer('crusher', p.vy > 0);
          } else if (e.subtype === 'falling_brick_spike') {
            // Brick with spikes is deadly when moving
            if (Math.abs(e.vy) > 50 || Math.abs(e.vx) > 50) {
              this.hurtPlayer('crusher', p.vy > 0);
            }
          } else if (e.subtype === 'lava_fireball') {
            // Fireball is always deadly
            this.hurtPlayer('flyer');
          } else if (e.subtype === 'falling_grey_block') {
            // Falling grey block damages player when moving
            if (e.vy > 50) {
              this.hurtPlayer('crusher', p.vy > 0);
            }
          }
          continue;
        }

        // Project the contact onto the current gravity axis. A rotated wall
        // walker can become a floor enemy, so vertical-only stomp checks
        // would incorrectly treat a gravity-axis landing as a side hit.
        const enemyCenterX = e.x + e.w / 2;
        const enemyCenterY = e.y + e.h / 2;
        const enemyFromPlayerAlongGravity =
          (enemyCenterX - playerCenterX) * gravityX +
          (enemyCenterY - playerCenterY) * gravityY;
        const playerGravityVelocity = p.vx * gravityX + p.vy * gravityY;
        const enemyMovementLength = Math.hypot(e.vx || 0, e.vy || 0);
        let enemyFaceCollision = false;
        if (enemyMovementLength > 1) {
          const enemyMoveX = e.vx / enemyMovementLength;
          const enemyMoveY = e.vy / enemyMovementLength;
          const playerFromEnemyX = playerCenterX - enemyCenterX;
          const playerFromEnemyY = playerCenterY - enemyCenterY;
          const faceProjection = playerFromEnemyX * enemyMoveX +
            playerFromEnemyY * enemyMoveY;
          const sideProjection = playerFromEnemyX * -enemyMoveY +
            playerFromEnemyY * enemyMoveX;
          // Only classify the leading half-space as the enemy's face. This
          // keeps a top/back stomp from becoming a front-face collision when
          // the player approaches diagonally.
          enemyFaceCollision = faceProjection > 0 &&
            faceProjection >= Math.abs(sideProjection);
        }
        const stomperTopLanding = stomperEnemyContact && p.vy > 0 &&
          p.y + p.h < e.y + e.h * 0.6;
        if (enemyFaceCollision && !stomperTopLanding) {
          // The enemy's leading face is dangerous regardless of level
          // rotation or whether the player is jumping/falling.
          this.hurtPlayer(this.interactionEnemyCategory(e));
          continue;
        }

        const rotatedStomp = isLevelRotated &&
          playerGravityVelocity > 1 &&
          enemyFromPlayerAlongGravity > 0;

        // When a normal floor enemy is rotated onto the ceiling, the player
        // reaches its back while jumping against gravity. Treat that
        // rotated head-butt as the same enemy defeat as a normal stomp.
        const rotatedHeadbutt = isLevelRotated &&
          playerGravityVelocity < -1 &&
          enemyFromPlayerAlongGravity < 0;

        const stomping = isLevelRotated
          ? (rotatedStomp || rotatedHeadbutt)
          : (p.vy > 0 && p.y + p.h < e.y + e.h * 0.6);
        if (stomping && isSpikeSherpaSlime(e)) {
          this.damagePlayer();
          continue;
        }
        if (stomping && this.interactionHurts(this.interactionEnemyCategory(e), 'stomp')) {
          this.damagePlayer();
          continue;
        }
        if (stomping) {
          // The Enemies sheet decides what a jump does, whichever player jumps.
          this.jumpOnEnemy(e);
          if (isLevelRotated) {
            const bounceSpeed = 250 * this.physicsScale;
            const bounceDirection = rotatedHeadbutt ? 1 : -1;
            p.vx = gravityX * bounceSpeed * bounceDirection;
            p.vy = gravityY * bounceSpeed * bounceDirection;
          } else {
            p.vy = -250 * this.physicsScale;
          }
        } else {
          this.hurtPlayer(this.interactionEnemyCategory(e));
        }
      }
    }

    if (p.invincible <= 0) {
      for (const obstacle of this.obstacles) {
        if (obstacle.destroyed) continue;
        let hazardRect = null;
        if (obstacle.subtype === 'stomper_spikes' || obstacle.subtype?.startsWith('stomper_spikes_')) {
          const direction = obstacle.subtype.startsWith('stomper_spikes_')
            ? obstacle.subtype.slice('stomper_spikes_'.length)
            : (obstacle.props?.spikeDirection || 'up');
          if (direction === 'down') hazardRect = { x: obstacle.x, y: obstacle.y, w: obstacle.w, h: obstacle.h * 0.75 };
          else if (direction === 'left') hazardRect = { x: obstacle.x + obstacle.w * 0.25, y: obstacle.y, w: obstacle.w * 0.75, h: obstacle.h };
          else if (direction === 'right') hazardRect = { x: obstacle.x, y: obstacle.y, w: obstacle.w * 0.75, h: obstacle.h };
          else hazardRect = { x: obstacle.x, y: obstacle.y + obstacle.h * 0.25, w: obstacle.w, h: obstacle.h * 0.75 };
        } else if (isRockyRoadsSpike(obstacle)) {
          hazardRect = rockyRoadsSpikeHitbox(obstacle);
        } else if (isPixelFrogSpike(obstacle)) {
          hazardRect = pixelFrogSpikeRect(obstacle);
        } else if ((obstacle.subtype === 'stomper_spike_block' || obstacle.subtype?.startsWith('stomper_spike_block_')) && obstacle._spikesOut) {
          const thickness = obstacle.w * 0.5;
          const direction = obstacle._spikeDirection || 'up';
          if (direction === 'down') hazardRect = { x: obstacle.x, y: obstacle.y + obstacle.h, w: obstacle.w, h: thickness };
          else if (direction === 'left') hazardRect = { x: obstacle.x - thickness, y: obstacle.y, w: thickness, h: obstacle.h };
          else if (direction === 'right') hazardRect = { x: obstacle.x + obstacle.w, y: obstacle.y, w: thickness, h: obstacle.h };
          else hazardRect = { x: obstacle.x, y: obstacle.y - thickness, w: obstacle.w, h: thickness };
        }
        if (hazardRect && rectsOverlap(getPlayerDamageHitbox(p), hazardRect)) {
          this.hurtPlayer('spikes');
          break;
        }
      }
    }
  }

  checkItemCollisions() {
    if (this.player?._directorControlled) return;
    if (!this.player) return;
    const p = this.player;
    for (const item of this.items) {
      if (item.collected || item.isPopping) continue;
      if (rectsOverlap(p, item)) {
        item.collected = true;
        if (isPixelFrogFruit(item)) this.spawnPixelFrogFruitPop(item);
        else this.spawnEntityFx(item, 'collect');
        this.spawnEntityFx(p, 'collect');
        this.score += item.props?.score || 100;
        const isKenneyPixelPlatformerItem = item.props?.kenneyPixelPlatformer === true;
        const kenneyTileName = (item.baseTileId || item.tileId || '').split(':').pop();
        const kenneySubtype = isKenneyPixelPlatformerItem
          ? ({ 'Coin-Frame-1': 'coin_gold', Key: 'key_yellow', Gem: 'gem_blue' })[kenneyTileName]
          : null;
        const sub = kenneySubtype || item.subtype || 'item';
        if (sub !== '1up') this.inventory[sub] = (this.inventory[sub] || 0) + 1;

        if (sub === 'coin' || sub.startsWith('coin_')) { 
          this.coins++; 
          this.playCollect(item, 'collect_coin'); 
        } else if (sub === 'bomb') {
          this.inventory['bomb'] = (this.inventory['bomb'] || 0) + 1;
          if (item.props?.kenney16SpriteSet === 'bomb') {
            this.inventory.kenney16_bomb = (this.inventory.kenney16_bomb || 0) + 1;
          }
          this.bombSounds = { setSoundId: item.props?.bombSetSoundId || null, explodeSoundId: item.props?.bombExplodeSoundId || null };
          this.playCollect(item, 'collect_item');
        } else if (sub === '1up') {
          this.lives++;
          this.playCollect(item, 'powerup');
        } else if (isPixelFrogFruit(item)) {
          // Fruit is counted in the inventory (pf_fruit_<name>) and never heals.
          this.playCollect(item, 'collect_item');
        } else if (sub === 'heart' || item.props?.effect === 'heal') {
          // Hearts restore health by their props.hp (default 1).
          this.health = Math.min(this.health + Math.max(1, Number(item.props?.hp) || 1), this.maxHealth);
          this.playCollect(item, 'powerup');
        } else if (sub.startsWith('key_')) {
          const color = isKenneyPixelPlatformerItem
            ? 'yellow'
            : item.props?.key_color || sub.split('_')[1] || 'blue';
          this.flags['key_' + color] = true;
          this.playCollect(item, 'collect_item');
        } else if (sub === 'star') {
          p.starTime = item.props?.duration || 10;
          this.playCollect(item, 'powerup');
        } else { 
          this.playCollect(item, 'collect_item'); 
        }
        this.updateUI();
      }
    }
  }

  checkGoalpostCollisions() {
    if (this.player?._directorControlled) return;
    if (!this.player) return;
    if (this.recording.mode === 'playing') return;
    const p = this.player;
    const actionPressed = this.isKeyDown('action');
    const jumpPressed = this.isKeyDown('jump');
    const tileGoal = this.getGoalTileAtPlayer();
    const goals = tileGoal ? [...this.goalposts, tileGoal] : this.goalposts;

    let overlappingGoal = null;
    for (const g of goals) {
      const goalHitbox = g.props?.kenney16FlagColor
        ? { x: g.x, y: g.y - this.tileSize * 2, w: this.tileSize * 1.5, h: this.tileSize * 3 }
        : g;
      if (rectsOverlap(p, goalHitbox)) {
        overlappingGoal = g;
        break;
      }
    }

    if (overlappingGoal?.props?.kenney16FlagColor && !overlappingGoal._kenney16FlagStarted) {
      overlappingGoal._kenney16FlagStarted = true;
      overlappingGoal._kenney16FlagRaiseTimer = 0;
    }

    // Reset paired door debounce if we aren't touching a door
    if (!overlappingGoal) {
      p._lastGoalId = null;
    }

    for (const g of goals) {
      const isOverlapping = (overlappingGoal === g);
      const isKenney16Flag = !!g.props?.kenney16FlagColor;
      const flagReady = isKenney16Flag && g._kenney16FlagStarted &&
        Number(g._kenney16FlagRaiseTimer) >= 1.28 && !g._kenney16FlagCompleted;
      // Pixel Frog trophy (PR34.25): exits only once its delay is over, so touching it alone does nothing.
      if (isPixelFrogTrophy(g)) {
        if (!pixelFrogTrophyExitReady(g)) continue;
      } else if (!isOverlapping && !flagReady) continue;

      // Save signs/flags are checkpoints, never exits (even with nextMapId set).
      if (g.subtype === 'save_point' || g.props?.isCheckpoint) {
        if (isOverlapping && this._activeCheckpoint !== g) {
          this._activeCheckpoint = g;
          g._checkpointActivated = true;
          this._playerSpawnPoint = { x: p.x, y: p.y };
          this.audio.play('powerup');
        }
        continue;
      }

      if (g.subtype === 'stomper_door' && g.state !== 'active') continue;

      if (g.subtype === 'paired_door') {
        // R141: Jump key door entry is prioritized in the physics step; handle 'Action' key here.
        if (p._lastGoalId !== g.id && actionPressed) {
          this.handlePairedDoor(g);
        }
        continue;
      }

      if (g.subtype === 'locked_door' && !g.isOpened) {
        const color = g.props?.keyColor || 'blue';
        if (this.flags['key_' + color]) {
          g.isOpened = true;
          this.audio.play('powerup');
          this.flags['key_' + color] = false; // Consume key
        }
        continue;
      }

      if (g.subtype === 'small_door' && !g.isOpened) {
        g.isOpened = true;
        this.audio.play('powerup');
        continue;
      }

      let triggered = false;
      if (isPixelFrogTrophy(g)) {
        triggered = true;
        g._pfTrophyExited = true;
      } else if (isKenney16Flag) {
        triggered = flagReady;
      } else if (g.subtype === 'sign_exit') {
        if (p.x > g.x + this.tileSize * 0.5) triggered = true;
      } else if (g.subtype === 'bonus_door' || g.subtype === 'locked_door' || g.subtype === 'small_door') {
        triggered = isOverlapping;
      } else {
        triggered = isOverlapping;
      }

      if (triggered) {
        if (isKenney16Flag) g._kenney16FlagCompleted = true;
        this.markLevelCleared(this.activeLevelId);
        if (g.props?.nextMapId) {
          this.switchLevel(g.props.nextMapId);
        } else if (this.overworld?.enabled) {
          const completedLevelId = this.activeLevelId;
          const returnToOverworld = () => {
            if (this.activeLevelId !== completedLevelId) {
              this.switchLevel(completedLevelId, { skipCutscene: true });
            }
            const completed = (this.overworld.nodes || []).find(n => n.levelId === completedLevelId);
            if (completed) {
              this.overworldCursor = Math.max(0, this.overworld.nodes.indexOf(completed));
            }
            this.enterOverworld(completed?.id || this.overworld.playerNodeId);
          };
          if (!this.playLevelCutscene(returnToOverworld)) returnToOverworld();
        } else {
          const currentLevelIndex = this.project.levels.findIndex(level => level.id === this.activeLevelId);
          const nextLevel = this.project.levels[currentLevelIndex + 1];
          if (nextLevel) {
            this.switchLevel(nextLevel.id);
          } else {
            const completedLevelId = this.activeLevelId;
            const finishGame = () => {
              if (this.activeLevelId !== completedLevelId) {
                this.switchLevel(completedLevelId, { skipCutscene: true });
              }
              this.gameState = 'won';
              this.audio.play('goalpost');
            };
            if (!this.playLevelCutscene(finishGame)) finishGame();
          }
        }
        break;
      }
    }
  }

  checkInvisibleWarpCollisions() {
    if (this.player?._directorControlled) return;
    if (!this.player) return;
    const p = this.player;
    for (const ent of this.map.entities) {
      if (ent.subtype === 'invisible_warp' && ent.props?.targetLevelId) {
        const warpRect = { x: ent.x * this.tileSize, y: ent.y * this.tileSize, w: this.tileSize, h: this.tileSize };
        if (rectsOverlap(p, warpRect)) {
          this.switchLevel(ent.props.targetLevelId);
          return;
        }
      }
      if (ent.subtype === 'invisible_paired_warp' && ent.props?.pairId) {
        const warpRect = { x: ent.x * this.tileSize, y: ent.y * this.tileSize, w: this.tileSize, h: this.tileSize };
        if (rectsOverlap(p, warpRect)) {
          const target = this.map.entities.find(e => e.id === ent.props.pairId);
          if (target) {
            this.audio.play('goalpost');
            p.x = target.x * this.tileSize;
            p.y = target.y * this.tileSize;
            p.vx = 0; p.vy = 0;
            p.invincible = 0.5;
            p._jumpLocked = true;
          }
          return;
        }
      }
    }
  }

  checkNPCCollisions() {
    if (this.player?._directorControlled) return;
    if (!this.player) return;
    const now = performance.now();
    const actionPressed = this.isKeyDown('action');
    for (const npc of this.npcs) {
      // Movement NPCs without dialogue (the clouds) are scenery: they never open an empty dialogue box.
      if (npc.props?.movement !== undefined && !npc.props?.dialogue) continue;
      // TASK-043: Only trigger if player is in range AND not on cooldown
      if (rectsOverlap(this.player, npc) && actionPressed) {
        if (!npc._lastInteract || now - npc._lastInteract > 800) {
          npc._lastInteract = now;
          this.narrative.startDialogue(npc.props?.dialogue || '', npc.tileId);
          this.gameState = 'narrative';
          this.narrative.onClose = () => { this.gameState = 'playing'; };
        }
      }
      // TASK-043: Reset cooldown when player leaves NPC bounds
      if (!rectsOverlap(this.player, npc)) {
        npc._lastInteract = null;
      }
    }
  }

  checkNarrativeNodes() {
    if (this.player?._directorControlled) return;
    if (!this.player) return;
    for (const node of this.narrativeNodes) {
      if (!node.triggered && rectsOverlap(this.player, node)) {
        if (node.conditionFlag && !this.flags[node.conditionFlag]) continue;
        node.triggered = true;
        this.narrative.startNode(node, (branch) => {
          if (node.setFlag) this.flags[node.setFlag] = true;
          const target = this.narrativeNodes.find(n => n.id === branch?.targetId);
          if (target) { target.triggered = false; }
          this.gameState = 'playing';
        });
        this.gameState = 'narrative';
      }
    }
  }
}
