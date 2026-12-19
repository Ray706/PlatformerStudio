// engine-interactions.js.tpl — Block and enemy interaction rules, spring and conveyor interactions (PR53.1).
// Split out of engine.js.tpl. Concatenated before it in every bundle; the methods are
// copied onto Engine.prototype at the end of engine.js.tpl.
class EngineInteractionMethods {
  // Sheet lookups. The project's cells override the built-in starting values.
  interactionOverrides() {
    return this.project?.interactionRules || {};
  }

  // Which sheet row an enemy hit uses: a stomp is power_stomp, anything from above is stomp_above.
  interactionEnemyKey(attackType, player, enemy) {
    if (attackType === 'stomp') return 'power_stomp';
    if (player.y + player.h <= enemy.y + enemy.h * 0.5) return 'stomp_above';
    if (attackType === 'spin_jump' && enemy.y + enemy.h <= player.y + this.tileSize * 0.5) return 'charged_blast_below';
    return attackType;
  }

  // A jump from above, for any player: the Enemies sheet's stomp_above cell decides.
  // Returns true when the enemy stays up after the jump.
  jumpOnEnemy(e) {
    const verdict = this.interactionEnemyVerdict(e, 'stomp_above', false);
    if (verdict === 'daze') { this.stunStomperEnemy(e); return true; }
    if (verdict !== 'defeat') return true;
    // Segmented enemies take several defeat hits from a jump.
    if (e._segments) return !this.segmentedEnemyDefeated(e, false);
    this.killEnemy(e);
    return false;
  }

  // Counts a hit on a segmented enemy. Returns true when that hit defeats it.
  segmentedEnemyDefeated(enemy, starActive) {
    if (starActive) return true;
    enemy._hits = (enemy._hits || 0) + 1;
    enemy._angryTimer = 0.8;
    return enemy._hits >= SEGMENTED_ENEMY_HITS;
  }

  interactionEnemyVerdict(enemy, attackKey, starActive = false) {
    // Obstacles the Obstacles sheet lists read that sheet; every other entity reads the Enemies sheet.
    const rules = this.interactionOverrides();
    const isObstacle = enemy.type === 'obstacle' &&
      (Object.prototype.hasOwnProperty.call(INTERACTION_DEFAULT_OBSTACLES, enemy.subtype) ||
        Object.prototype.hasOwnProperty.call(rules.obstacles || {}, enemy.subtype));
    const defaults = isObstacle ? INTERACTION_DEFAULT_OBSTACLES : INTERACTION_DEFAULT_ENEMIES;
    const overrides = (isObstacle ? rules.obstacles : rules.enemies) || {};
    const merged = {
      ...defaults['*'],
      ...(defaults[enemy.subtype] || {}),
      ...(overrides['*'] || {}),
      ...(overrides[enemy.subtype] || {})
    };
    // Obstacles without a cell for an attack do not react to it.
    const verdict = merged[attackKey] || (isObstacle ? 'none' : 'defeat');
    // Star power beats an enemy's 'none' cells when the star row defeats it.
    if (verdict === 'none' && starActive && merged.star === 'defeat') return 'defeat';
    return verdict;
  }

  interactionBlockRule(attackKey) {
    const custom = this.interactionOverrides().blocks?.[attackKey] || {};
    return { ...(INTERACTION_DEFAULT_BLOCKS[attackKey] || {}), ...custom };
  }

  // The palette tile a block was placed with. Its Items & Drops row is keyed by it, so each
  // brick and crate variant has its own row. Captured once, so a hit that changes the tile keeps it.
  interactionVariantOf(obstacle) {
    if (obstacle._variantKey === undefined) obstacle._variantKey = obstacle.tileId || null;
    return obstacle._variantKey;
  }

  // Sheet choices win over the built-in starting contents. A variant's own row beats its subtype's row.
  interactionContents(subtype, variant = null) {
    const map = this.interactionOverrides().contents || {};
    const keys = [variant, subtype].filter(Boolean);
    const stored = keys.map(k => map[k]).find(Boolean);
    if (stored) return stored === INTERACTION_NONE ? '' : stored;
    return keys.map(k => INTERACTION_DEFAULT_CONTENTS[k]).find(Boolean) || '';
  }

  interactionDrop(subtype) {
    const drop = this.interactionOverrides().drops?.[subtype] || INTERACTION_DEFAULT_DROPS[subtype] || '';
    return drop === INTERACTION_NONE ? '' : drop;
  }

  // Side a block's contents pop out of: 'auto' follows the hit direction, or top, bottom, left, right.
  interactionSide(subtype, variant = null) {
    const map = this.interactionOverrides().sides || {};
    return (variant && map[variant]) || map[subtype] || 'auto';
  }

  interactionPopPlacement(obstacle, subtype, hitDirection) {
    const ts = this.tileSize;
    const scale = this.physicsScale;
    const side = this.interactionSide(subtype, this.interactionVariantOf(obstacle));
    const automaticSide = { up: 'top', down: 'bottom', left: 'left', right: 'right' }[hitDirection] || 'top';
    const where = side === 'auto' ? automaticSide : side;
    if (where === 'bottom') return { x: obstacle.x, y: obstacle.y + ts, vx: 0, vy: 300 * scale };
    if (where === 'left') return { x: obstacle.x - ts, y: obstacle.y, vx: -180 * scale, vy: -120 * scale };
    if (where === 'right') return { x: obstacle.x + obstacle.w, y: obstacle.y, vx: 180 * scale, vy: -120 * scale };
    return { x: obstacle.x, y: obstacle.y - ts * 0.5, vx: 0, vy: -300 * scale };
  }

  // Player damage sheet. The state is the strongest one the player is in.
  playerDamageState(p, stomping = false) {
    if (p.starTime > 0) return 'star';
    if (stomping) return 'stomp';
    if (p.state === 'duck_charged') return 'charged';
    if (p.state === 'duck' || p.state === 'crouch') return 'duck';
    return 'normal';
  }

  interactionHurts(category, state) {
    const cell = this.interactionOverrides().damage?.[category]?.[state] ||
      INTERACTION_DEFAULT_DAMAGE[category]?.[state] || 'hurt';
    return cell === 'hurt';
  }

  hurtPlayer(category, stomping = false) {
    if (this.player?._directorControlled) return;
    if (!this.player) return;
    if (this.interactionHurts(category, this.playerDamageState(this.player, stomping))) this.damagePlayer();
  }

  // Flying enemies and fireballs use the flyer row of the damage and belt sheets.
  interactionEnemyCategory(e) {
    const flying = e.subtype === 'fly' || e.subtype === 'stomper_flyer' || e.subtype === 'lava_fireball' ||
      e.subtype === 'brick_fireball' || e.props?.pattern === 'fly' || e.state === 'fly';
    return flying ? 'flyer' : 'walker';
  }

  interactionConveyorCarries(category) {
    const custom = this.interactionOverrides().conveyor?.[category];
    return typeof custom === 'boolean' ? custom : INTERACTION_DEFAULT_CONVEYOR[category] !== false;
  }

  interactionSpringBounces(category) {
    const custom = this.interactionOverrides().spring?.[category];
    return typeof custom === 'boolean' ? custom : INTERACTION_DEFAULT_SPRING[category] === true;
  }

  conveyorCategoryOf(ent) {
    if (ent === this.player) return 'player';
    if (ent.type === 'goalpost') return 'goalpost';
    if (ent.type === 'item') return ['mushroom', '1up', 'heart'].includes(ent.subtype) ? 'physical' : 'item';
    if (ent.subtype === 'spring') return 'spring';
    if (ent.type === 'enemy') return this.interactionEnemyCategory(ent);
    return 'block';
  }

  // Spring force is authored in the 32px reference space (px/s), exactly like
  // jumpForce and gravity, so it scales with the level's tile size. Without
  // this a 16px level launched the player four times as many tiles high.
  springForce(obs, dir) {
    let force = obs.props?.force || 750;
    if ((dir === 'left' || dir === 'right') && (!obs.props?.force || obs.props.force === 6000)) force = 10000;
    return force * this.physicsScale;
  }

  // Springs launch enemies and items the spring sheet lets bounce, the same way they launch the player.
  springLaunchOthers(obs, dir, hitRect) {
    const movers = [];
    for (const e of this.enemies) if (e.alive && !e._dying && !rrIsHazard(e)) movers.push([e, this.interactionEnemyCategory(e)]);
    for (const i of this.items) if (!i.collected && !i.isPopping) movers.push([i, 'item']);
    const force = this.springForce(obs, dir);
    let launched = false;
    for (const [m, category] of movers) {
      if (!this.interactionSpringBounces(category)) continue;
      const near = { x: m.x - 2, y: m.y - 2, w: m.w + 4, h: m.h + 4 };
      if (!rectsOverlap(near, hitRect)) continue;
      const vx = m.vx || 0;
      const vy = m.vy || 0;
      if (dir === 'up' && vy >= 0 && m.y + m.h >= hitRect.y - 5) {
        m.vy = -force; m.y = hitRect.y - m.h; m.grounded = false; launched = true;
      } else if (dir === 'down' && vy <= 0 && m.y <= hitRect.y + hitRect.h + 5) {
        m.vy = force; m.y = hitRect.y + hitRect.h; launched = true;
      } else if (dir === 'left' && vx >= 0 && m.x + m.w >= hitRect.x - 5) {
        m.vx = -force; m.x = hitRect.x - m.w; launched = true;
      } else if (dir === 'right' && vx <= 0 && m.x <= hitRect.x + hitRect.w + 5) {
        m.vx = force; m.x = hitRect.x + hitRect.w; launched = true;
      }
    }
    if (launched && obs.state !== 'sprung') {
      this.playSlot(obs, 'springReleaseSoundId', 'jump');
      obs.state = 'sprung';
      obs._springTimer = obs.props?.kenney16SpriteSet === 'spring' ? 0.16 : 0.5;
      const flags = this.tileFlags[obs.baseTileId] || {};
      if (flags.sprungTile) {
        obs.tileId = flags.sprungTile + (obs.tileId.includes('_rot') ? '_rot' + obs.tileId.split('_rot')[1] : '');
      } else if (obs.props?.kenney16SpriteSet === 'spring') {
        obs.tileId = 'spring-sprung';
      } else if (obs.props?.kenneyPixelPlatformerSpring) {
        obs.tileId = obs.props.kenneyPixelPlatformerSprungTileId || obs.tileId;
      }
    }
  }

  // Which side of the player a charged blast's target sits on: above, left or right.
  blastDirectionFor(player, obstacle) {
    if (obstacle.y + obstacle.h <= player.y + this.tileSize * 0.5) return 'up';
    return obstacle.x + obstacle.w / 2 < player.x + player.w / 2 ? 'left' : 'right';
  }

  // A spring resting on a crate or breakable block rides along with it.
  carrySpringBySupport(s) {
    if (!s._support) {
      s._support = this.obstacles.find((b) => b !== s && !b.destroyed &&
        (GENERIC_BREAKABLE_SUBTYPES.has(b.subtype) || STOMPER_ONLY_BREAKABLE_SUBTYPES.has(b.subtype)) &&
        Math.abs(s.y + s.h - b.y) < 2 && s.x < b.x + b.w && s.x + s.w > b.x) || null;
      if (!s._support) return;
      s._supportOffsetX = s.x - s._support.x;
    }
    s.x = s._support.x + s._supportOffsetX;
    s.y = s._support.y - s.h;
  }

  // A spring resting on a block that breaks falls down with it.
  releaseSpringsResting(block) {
    for (const s of this.obstacles) {
      if (s.subtype !== 'spring' || s.destroyed || s._falling) continue;
      const restingOn = s._support === block ||
        (Math.abs(s.y + s.h - block.y) < 2 && s.x < block.x + block.w && s.x + s.w > block.x);
      if (restingOn) {
        s._support = null;
        s._falling = true;
        s.vy = 0;
      }
    }
  }

  updateFallingSpring(o, dt) {
    const ts = this.tileSize;
    const prevBottom = o.y + o.h;
    o.vy = Math.min((o.vy || 0) + this.gravity * dt, 800 * this.physicsScale);
    o.y += o.vy * dt;
    const bottom = o.y + o.h;
    const row = Math.floor(bottom / ts);
    const cols = [Math.floor(o.x / ts), Math.floor((o.x + o.w - 1) / ts)];
    let landY = null;
    if (prevBottom <= row * ts + 1 && cols.some((cx) => this.isSolid(cx, row, true))) landY = row * ts - o.h;
    for (const other of this.obstacles) {
      if (other === o || other.destroyed) continue;
      if (!GENERIC_BREAKABLE_SUBTYPES.has(other.subtype) && !STOMPER_ONLY_BREAKABLE_SUBTYPES.has(other.subtype)) continue;
      if (!(other.x < o.x + o.w && other.x + other.w > o.x)) continue;
      if (other.y >= prevBottom - 1 && other.y <= bottom) {
        const y = other.y - o.h;
        if (landY === null || y < landY) landY = y;
      }
    }
    if (landY !== null) {
      o.y = landY;
      o.vy = 0;
      o._falling = false;
    }
    if (o.y > (this.map.height || 0) * ts + ts * 4) o.destroyed = true;
  }

  // A bumped block hits the enemies standing on it or overlapping it with their Bump block verdict.
  bumpEnemiesOn(obstacle, player) {
    for (const enemy of [...this.enemies]) {
      if (!enemy.alive || enemy.subtype === 'yellow_block_ladder') continue;
      const overlapsX = enemy.x < obstacle.x + obstacle.w && enemy.x + enemy.w > obstacle.x;
      const overlapsY = enemy.y < obstacle.y + obstacle.h + 4 && enemy.y + enemy.h > obstacle.y - 4;
      if (overlapsX && overlapsY) this.applySideVerdict(enemy, 'bump_block');
    }
  }
}
