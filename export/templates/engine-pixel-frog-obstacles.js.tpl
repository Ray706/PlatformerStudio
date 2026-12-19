// engine-pixel-frog-obstacles.js.tpl — Pixel Frog obstacle state and updates (PR53.1).
// Split out of engine.js.tpl. Concatenated before it in every bundle; the methods are
// copied onto Engine.prototype at the end of engine.js.tpl.
class EnginePixelFrogObstacleMethods {
  createPixelFrogPlatform(base, ent) {
    const ts = this.tileSize;
    const size = pixelFrogPlatformSize(ent.subtype, ts);
    const style = ent.props?.style === 'grey' ? 'grey' : 'brown';
    const frames = pixelFrogPlatformFrameIds(ent.subtype, style);
    // Sits on the bottom of its cell; the sprite may run into the cells to its right.
    const x = base.x;
    const y = base.y + ts - size.h;
    const platform = {
      type: 'obstacle', subtype: ent.subtype, props: { ...(ent.props || {}) },
      x, y, w: size.w, h: size.h, alive: true, destroyed: false,
      tileId: frames[0], baseTileId: frames[0], state: 'idle', animTimer: 0,
      _pfFrames: frames, _pfOrigin: { x, y }, _pfTime: 0,
      _pfRange: Math.max(1, Number(ent.props?.range) || 4),
      _pfSpeed: Math.max(0.1, Number(ent.props?.speed) || 5),
      _pfWait: Math.max(0, Number(ent.props?.waitTime ?? 1)),
      _pfVertical: ent.props?.axis === 'vertical',
      // Start Dir left/up sends the first leg the other way (default right/down).
      _pfStartNeg: ent.props?.startDir === 'left' || ent.props?.startDir === 'up'
    };
    if (ent.subtype === 'pf_platform_falling') platform._pfFall = createPixelFrogFallingState(x, y);
    return platform;
  }

  // Rider surface of a Pixel Frog platform. Falling platforms are flush with their collision top.
  // Moving platforms sit 4 scaled px below it; their art is drawn 2 scaled px up (renderer.js.tpl).
  pixelFrogPlatformTop(o) {
    if (o.subtype === 'pf_platform_falling') return o.y;
    return o.y + 4 * this.physicsScale;
  }

  // Dropped fruit: gravity, damping and landing on solid tiles (pixel-frog-fruit.js.tpl).
  stepPixelFrogFruitDrop(item, dt) {
    pixelFrogFruitStep(item, dt, this.tileSize, (tx, ty) => this.isSolid(tx, ty, true));
  }

  // Pixel Frog effects share the bounded pool without evicting Director-owned cues.
  pushPixelFrogFx(effect) {
    if (!this.reserveFxSlot()) return false;
    this.fxInstances.push({ animationId: null, loop: false, elapsed: 0, mode: 'overlay', anchor: 'center', offsetX: 0, offsetY: 0, sourceTileSize: 16, flipX: false, ...effect });
  }

  // Route heads (PR34.18f spike, PR34.18g rock): solid obstacles that move along a route. Their state lives in _pfHead.
  createPixelFrogHead(base, ent) {
    const ts = this.tileSize;
    const kind = pixelFrogHeadKind(ent);
    const size = pixelFrogHeadSize(kind, ts);
    const state = createPixelFrogHeadState(kind, ent.props);
    const tileId = pixelFrogHeadFrameId(state);
    return {
      type: 'obstacle', subtype: ent.subtype, props: { ...(ent.props || {}) },
      x: base.x + (ts - size.w) / 2, y: base.y, w: size.w, h: size.h,
      alive: true, destroyed: false, tileId, baseTileId: tileId, _pfHead: state
    };
  }

  // Moves a route head along its path. A wall reverses it, starts the wait and plays the hit.
  // Spikes hurt a rider touching them from the side or below; the top face is safe. A rock head
  // carries a rider standing on top and crushes one caught between it and a wall.
  updatePixelFrogHead(o, dt) {
    const state = o._pfHead;
    if (!state) return;
    const ts = this.tileSize;
    const p = this.player;
    const dist = stepPixelFrogHead(state, dt);
    if (dist > 0) {
      const delta = pixelFrogHeadDelta(state, dist, ts);
      const next = { x: o.x + delta.dx, y: o.y + delta.dy, w: o.w, h: o.h };
      if (this.pixelFrogHeadBlockedAt(next, o)) {
        this.playSlot(o, 'collisionSoundId');
        pixelFrogHeadBlocked(state);
        if (isPixelFrogRockHead(o)) {
          this.shakeTimer = Math.max(this.shakeTimer || 0, state.kind.shakeSeconds);
          if (p && p.alive !== false && pixelFrogRockHeadCrushes(o, p, delta, ts, this._rideCarrier === o)) this.hurtPlayer('crusher');
        }
      } else {
        const from = { x: o.x, y: o.y, w: o.w, h: o.h };
        o.x = next.x; o.y = next.y;
        if (isPixelFrogRockHead(o) && p && p.alive !== false && pixelFrogRockHeadHits(from, next, p, delta, ts, this._rideCarrier === o)) this.hurtPlayer('crusher');
        if (isPixelFrogRockHead(o) && this._rideCarrier === o && p) {
          const oldVX = p.vx;
          if (delta.dx) { p.x += delta.dx; p.vx = delta.dx; this.resolveCollisions(p, 0, true); p.vx = oldVX; }
          pixelFrogHeadCarryRider(o, p, 0);
        }
      }
    }
    o.tileId = pixelFrogHeadFrameId(state);
    if (isPixelFrogSpikeHead(o) && pixelFrogSpikeHeadHurts(o, p, ts, o.tileId)) this.hurtPlayerFromSpikeHead(o, p);
  }

  // Spike Head contact: the usual hazard hit, then the rider is knocked away from the head (up and out).
  // The knock replaces damagePlayer's facing-based push only when the hit actually landed.
  hurtPlayerFromSpikeHead(head, p) {
    const before = p.invincible || 0;
    this.hurtPlayer('hazard');
    if (!(p.invincible > 0) || before > 0) return;
    const ps = this.physicsScale;
    const side = Math.sign((p.x + p.w / 2) - (head.x + head.w / 2)) || -(p.facing || 1);
    p.vx = side * 160 * ps;
    p.vy = -180 * ps;
    p.grounded = false;
  }

  // True when the rect overlaps a solid tile for a head (its own footprint is skipped).
  pixelFrogHeadBlockedAt(rect, self) {
    const ts = this.tileSize;
    const x0 = Math.floor(rect.x / ts), x1 = Math.floor((rect.x + rect.w - 1) / ts);
    const y0 = Math.floor(rect.y / ts), y1 = Math.floor((rect.y + rect.h - 1) / ts);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (this.isSolid(tx, ty, false, self.subtype, self)) return true;
      }
    }
    return false;
  }

  createPixelFrogBox(base, ent) {
    const ts = this.tileSize;
    const size = pixelFrogBoxSize(ent.subtype, ts);
    const state = createPixelFrogBoxState(ent.subtype);
    const tileId = pixelFrogBoxFrameId(ent.subtype, state);
    return {
      type: 'obstacle', subtype: ent.subtype, props: { ...(ent.props || {}) },
      x: base.x + (ts - size.w) / 2, y: base.y + ts - size.h, w: size.w, h: size.h,
      alive: true, destroyed: false, tileId, baseTileId: tileId, _pfBox: state
    };
  }

  updatePixelFrogBox(o, dt) {
    if (!o._pfBox) return;
    stepPixelFrogBox(o._pfBox, dt);
    o.tileId = pixelFrogBoxFrameId(o.subtype, o._pfBox);
  }

  // A head hit from below: hit animation, the box's sound, a bump for a rider on top, fruit, and the break.
  hitPixelFrogBox(box) {
    const state = box._pfBox;
    if (!state || state.broken || box.destroyed) return;
    const ts = this.tileSize;
    const result = pixelFrogBoxHit(state, box.subtype);
    box.tileId = pixelFrogBoxFrameId(box.subtype, state);
    this.playSlot(box, 'bumpSoundId', 'block_hit');
    if (pixelFrogBoxBumpsRider(box, this.player, ts)) this.player.vy = pixelFrogBoxBumpVy(ts);
    for (let i = 0; i < result.fruit; i++) this.spawnPixelFrogBoxFruit(box);
    if (result.broke) this.breakPixelFrogBox(box);
  }

  // Fruit pops out of the box centre, 0.4 tiles up, as a physics drop (see stepPixelFrogFruitDrop).
  spawnPixelFrogBoxFruit(box) {
    const ts = this.tileSize;
    const drop = pixelFrogBoxFruitDrop();
    const tileId = pixelFrogFruitFrameId(drop.subtype, 0);
    const cx = box.x + box.w / 2 + drop.jitterTiles * ts;
    const cy = box.y + box.h / 2 - PF_FRUIT.dropStartTiles * ts;
    this.items.push({
      type: 'item', subtype: drop.subtype,
      x: cx - ts / 2, y: cy - ts / 2, w: ts, h: ts,
      vx: drop.vxTiles * ts, vy: drop.vyTiles * ts, grounded: false,
      animTimer: 0, state: 'spin', props: { score: 0 },
      tileId, baseTileId: tileId, _initialized: true,
      isPhysicsDrop: true, isPopping: false, collected: false
    });
  }

  // Removes the box and plays its Break debris.
  breakPixelFrogBox(box) {
    const ts = this.tileSize;
    box.destroyed = true;
    box.alive = false;
    box.tileId = null;
    this.playSlot(box, 'breakSoundId', 'block_hit');
    this.shakeTimer = 0.15;
    const frames = pixelFrogBoxBreakFrameIds(box.subtype);
    this.pushPixelFrogFx({ animationId: null, frames, fps: PF_BOX.breakFps, lifetime: frames.length / PF_BOX.breakFps, fade: false, motion: null, x: box.x + box.w / 2, y: box.y + box.h / 2, sizeTiles: box.w / ts });
  }

  // Fruit pickup (PR34.18c): the Collected pop, and "FRUIT +1" rising above it.
  spawnPixelFrogFruitPop(item) {
    const frames = pixelFrogFruitCollectFrameIds();
    const x = item.x + item.w / 2;
    const y = item.y + item.h / 2;
    const effects = [
      { frames, fps: PF_FRUIT.collectFps, lifetime: frames.length / PF_FRUIT.collectFps, fade: false, motion: null, x, y, sizeTiles: 1 },
      { text: PF_FRUIT.popupText, frames: frames.slice(0, 1), fps: 1, lifetime: PF_FRUIT.popupSeconds, fade: true, motion: { vx: 0, vy: PF_FRUIT.popupRiseTiles, gravity: 0 }, x, y: y - this.tileSize / 2 },
    ];
    for (const effect of effects) this.pushPixelFrogFx(effect);
  }

  // Sand, mud and ice block: props.width x props.height tiles, solid from every side.
  createPixelFrogSurface(base, ent) {
    const size = pixelFrogSurfaceTiles(ent.props);
    return {
      ...base, alive: true, subtype: ent.subtype, props: { ...(ent.props || {}) },
      w: size.w * this.tileSize, h: size.h * this.tileSize,
      tileId: PF_SURFACE_TILE_IDS[ent.subtype]
    };
  }

  // The sand, mud or ice block whose top the player stands on, or null.
  pixelFrogSurfaceAt(p) {
    const ts = this.tileSize;
    const col = Math.floor((p.x + p.w / 2) / ts);
    const row = Math.floor((p.y + p.h + 0.1 * ts) / ts);
    for (const o of this.obstacles) {
      if (o.alive === false || !isPixelFrogSurface(o)) continue;
      const ox = Math.floor(o.x / ts), oy = Math.floor(o.y / ts);
      const ex = Math.floor((o.x + o.w - 1) / ts), ey = Math.floor((o.y + o.h - 1) / ts);
      if (col >= ox && col <= ex && row >= oy && row <= ey) return o;
    }
    // A sandpit tile under the feet plays the same as Pixel Frog sand.
    if (this.sandpitTiles?.has(col + ',' + row)) return { subtype: 'pf_sand', slimed: true };
    // A slimed tile under the feet plays the same as Pixel Frog ice.
    if (this.slimedTiles?.has(col + ',' + row)) return { subtype: 'pf_ice', slimed: true };
    return null;
  }

  // One sand, mud or ice puff at the player's feet. Motion is in tiles/s, y up, as the platform dust.
  spawnPixelFrogSurfaceParticle(p, subtype, vx, vy, gravity) {
    const ts = this.tileSize;
    if (!this.reserveFxSlot()) return false;
    this.fxInstances.push({
      animationId: null, frames: [PF_SURFACE_PARTICLE_TILE_IDS[subtype]], fps: 1, loop: false, elapsed: 0, lifetime: PF_SURFACE_PARTICLE.lifeSeconds,
      mode: 'overlay', anchor: 'center',
      x: p.x + p.w / 2 + (Math.random() - 0.5) * ts * 0.6,
      y: p.y + p.h - ts * 0.2,
      motion: { vx, vy, gravity },
      sizeTiles: PF_SURFACE_PARTICLE.sizeTiles, fade: true,
      offsetX: 0, offsetY: 0, sourceTileSize: 16, flipX: false
    });
  }

  spawnPixelFrogPlatformDust(o) {
    const P = PF_PLATFORM_DUST_PARTICLE;
    const ts = this.tileSize;
    const rnd = (spread) => (Math.random() - 0.5) * spread;
    if (!this.reserveFxSlot()) return false;
    this.fxInstances.push({
      animationId: null, frames: [PF_PLATFORM_DUST_TILE_ID], fps: 1, loop: false, elapsed: 0, lifetime: P.life,
      mode: 'overlay', anchor: 'center',
      x: o.x + o.w / 2 + rnd(P.originX) * ts,
      y: o.y + o.h / 2 + (P.startLowerTiles - P.yOffset - rnd(P.originY)) * ts,
      // Tile units, y up as in the source; updateEntityFx converts to pixels.
      motion: { vx: rnd(P.spreadVx), vy: P.vy + rnd(P.spreadVy), gravity: P.gravity },
      sizeTiles: P.sizeTiles, fade: true,
      offsetX: 0, offsetY: 0, sourceTileSize: 16, flipX: false
    });
  }

  // One wind puff rising from across the fan's mouth. Uses the same effect path as the platform dust.
  spawnPixelFrogFanWind(o) {
    const ts = this.tileSize;
    if (!this.reserveFxSlot()) return false;
    this.fxInstances.push({
      animationId: null, frames: [PF_FAN_WIND_TILE_ID], fps: 1, loop: false, elapsed: 0, lifetime: PF_FAN.windLifeSeconds,
      mode: 'overlay', anchor: 'center',
      x: o.x + o.w / 2 + (Math.random() - 0.5) * o.w * 0.6,
      y: o.y,
      // Tile units, y up; no gravity, so the puff rises at a steady speed.
      motion: { vx: 0, vy: PF_FAN.windRiseTiles, gravity: 0 },
      sizeTiles: PF_PLATFORM_DUST_PARTICLE.sizeTiles, fade: true,
      offsetX: 0, offsetY: 0, sourceTileSize: 16, flipX: false
    });
  }

  // A platform path is blocked when it would newly enter a solid tile or block entity.
  isPixelFrogPlatformBlocked(o, fromX, fromY) {
    const ts = this.tileSize;
    const cells = (x, y) => ({
      x0: Math.floor(x / ts), x1: Math.floor((x + o.w - 0.001) / ts),
      y0: Math.floor(y / ts), y1: Math.floor((y + o.h - 0.001) / ts)
    });
    const now = cells(o.x, o.y), before = cells(fromX, fromY);
    for (let ty = now.y0; ty <= now.y1; ty++) {
      for (let tx = now.x0; tx <= now.x1; tx++) {
        const wasInside = tx >= before.x0 && tx <= before.x1 && ty >= before.y0 && ty <= before.y1;
        if (!wasInside && this.isSolid(tx, ty, false, o.subtype, o)) return true;
      }
    }
    return false;
  }

  // Pixel Frog traps (PR34.18a trampoline, b fan, e arrow). Rules live in pixel-frog-traps.js.tpl.
  createPixelFrogTrap(base, ent) {
    if (isPixelFrogSpikedBall(ent)) return this.createPixelFrogSpikedBall(base, ent);
    const ts = this.tileSize;
    const size = pixelFrogTrapSize(ent.subtype, ts);
    const state = ent.subtype === 'pf_trampoline' ? createPixelFrogTrampolineState()
      : ent.subtype === 'pf_fan' ? createPixelFrogFanState(ent.props)
        : isPixelFrogFire(ent) ? createPixelFrogFireState()
        : createPixelFrogArrowState();
    const frame = pixelFrogTrapFrameId(ent.subtype, state);
    const at = pixelFrogTrapPlacement(ent.subtype, base, size, ts);
    return {
      type: 'obstacle', subtype: ent.subtype, props: { ...(ent.props || {}) },
      x: at.x, y: at.y, w: size.w, h: size.h,
      alive: true, destroyed: false, tileId: frame, baseTileId: frame, _pfState: state
    };
  }

  // Pixel Frog saws (PR34.21): not solid. The blade follows its track and its circle hurts on contact. Rules in pixel-frog-saws.js.tpl.
  createPixelFrogSaw(base, ent) {
    const ts = this.tileSize;
    const state = createPixelFrogSawState(ent.subtype, ent.props, base.x + ts / 2, pixelFrogSawAnchorY(ent, base.y, ts), ts);
    const blade = pixelFrogSawBlade(state);
    const r = PF_SAW.hitRadiusTiles * ts;
    return {
      type: 'obstacle', subtype: ent.subtype, props: { ...(ent.props || {}) },
      x: blade.x - r, y: blade.y - r, w: 2 * r, h: 2 * r,
      alive: true, destroyed: false, zBottom: base.y + ts, tileId: blade.frame, baseTileId: blade.frame, _pfSaw: state
    };
  }

  updatePixelFrogSaw(o, dt) {
    const saw = o._pfSaw;
    if (!saw) return;
    const ts = this.tileSize;
    stepPixelFrogSaw(saw, dt);
    const blade = pixelFrogSawBlade(saw);
    const r = PF_SAW.hitRadiusTiles * ts;
    o.x = blade.x - r; o.y = blade.y - r; o.tileId = blade.frame;
    const p = this.player;
    if (p && p.alive !== false && pixelFrogSawHurts(blade.x, blade.y, r, p)) this.hurtPlayer('hazard');
  }

  // Spiked balls (PR34.18h): not solid. The ball's collider follows its swing; touching it hurts.
  createPixelFrogSpikedBall(base, ent) {
    const ts = this.tileSize;
    const ax = base.x + ts / 2, ay = base.y + ts / 2;
    const state = createPixelFrogSpikedBallState(ent.props, ax, ay);
    const c = pixelFrogSpikedBallOffset(state, ts);
    const rect = pixelFrogSpikedBallRect(ax + c.x, ay + c.y, ts);
    return {
      type: 'obstacle', subtype: ent.subtype, props: { ...(ent.props || {}) },
      x: rect.x, y: rect.y, w: rect.w, h: rect.h,
      alive: true, destroyed: false, tileId: PF_SPIKED_BALL.ballFrame, baseTileId: PF_SPIKED_BALL.ballFrame, _pfBall: state
    };
  }

  updatePixelFrogSpikedBall(o, dt) {
    const ball = o._pfBall;
    if (!ball) return;
    const ts = this.tileSize;
    stepPixelFrogSpikedBall(ball, dt);
    const c = pixelFrogSpikedBallOffset(ball, ts);
    const rect = pixelFrogSpikedBallRect(ball.anchorX + c.x, ball.anchorY + c.y, ts);
    o.x = rect.x; o.y = rect.y;
    const p = this.player;
    if (p && p.alive !== false && pixelFrogSpikedBallHurts(rect, p)) this.hurtPlayer('hazard');
  }

  updatePixelFrogTrap(o, dt) {
    if (isPixelFrogSpikedBall(o)) { this.updatePixelFrogSpikedBall(o, dt); return; }
    const ts = this.tileSize;
    const p = this.player;
    const st = o._pfState;
    if (o.subtype === 'pf_trampoline') {
      if (stepPixelFrogTrampoline(st, dt, pixelFrogTrampolineLanding(p, o, dt))) {
        p.vy = pixelFrogTrampolineLaunchVy(ts);
        this.audio.play('jump');
      }
    } else if (o.subtype === 'pf_fan') {
      const puffs = stepPixelFrogFan(st, dt);
      for (let i = 0; i < puffs; i++) this.spawnPixelFrogFanWind(o);
      const push = pixelFrogFanPush(st, o, p, ts, dt);
      p.vx += push.vx;
      p.vy += push.vy;
    } else if (isPixelFrogFire(o)) {
      stepPixelFrogFire(st, dt, pixelFrogFireTouched(o, p));
      if (pixelFrogFireBurns(st, o, p, ts)) this.hurtPlayer('hazard');
    } else if (isPixelFrogArrow(o)) {
      if (stepPixelFrogArrow(st, dt, pixelFrogArrowTouched(o, p))) {
        const b = pixelFrogArrowBounce(o.props, pixelFrogArrowDir(o), ts);
        p.vx = b.vx;
        p.vy = b.vy;
        p.grounded = false;
        p._arrowLaunchTime = PF_ARROW.launchSeconds;
        this.audio.play('block_hit');
      }
    }
    if (st.phase === 'spent') o.destroyed = true;
    o.tileId = pixelFrogTrapFrameId(o.subtype, st);
  }

  updatePixelFrogPlatform(o, dt) {
    const ts = this.tileSize;
    const pl = this.player;
    const oldX = o.x, oldY = o.y;
    // Riders stand on pixelFrogPlatformTop (flush on falling platforms, 4 scaled px below on moving ones).
    const drop = this.pixelFrogPlatformTop(o) - o.y;
    // Standing is decided once per frame by pickPlatformRider, before any platform moves.
    const standing = this._rideCarrier === o;
    if (o.subtype === 'pf_platform_falling') {
      if (o._pfFall.phase === 'gone') {
        if (!o.props?.respawn) return;
        // Respawn: back at the spawn cell once the wait is over and the player is clear of it.
        o._pfRespawnTimer = (o._pfRespawnTimer ?? respawnSeconds(o.props, PF_PLATFORM_RESPAWN_DELAY)) - dt;
        if (o._pfRespawnTimer > 0) return;
        const origin = o._pfOrigin;
        if (pl && pl.alive !== false && rectsOverlap(pl, { x: origin.x, y: origin.y, w: o.w, h: o.h })) { o._pfRespawnTimer = 0; return; }
        o._pfRespawnTimer = null;
        o._pfFall = createPixelFrogFallingState(origin.x, origin.y);
        o.x = origin.x; o.y = origin.y; o.alive = true;
        o.tileId = o._pfFrames[pixelFrogFallingOnFrame(0)];
        this.spawnEntityFx(o, 'respawn');
        if (o.props?.respawnSoundId) this.audio?.play(o.props.respawnSoundId);
        return;
      }
      const puffs = stepPixelFrogFallingPlatform(o._pfFall, dt, standing, ts, this.map.height * ts);
      o.x = o._pfFall.x;
      o.y = o._pfFall.y;
      o.tileId = o._pfFall.phase === 'on' ? o._pfFrames[pixelFrogFallingOnFrame(o._pfFall.time)] : o._pfFrames[4];
      for (let i = 0; i < puffs; i++) this.spawnPixelFrogPlatformDust(o);
      if (o._pfFall.phase === 'gone') { o.alive = false; if (!o.props?.respawn) o.destroyed = true; return; }
    } else {
      o._pfTime += dt;
      const travel = (o._pfStartNeg ? -1 : 1) * pixelFrogOscillateFraction(o._pfRange, o._pfSpeed, o._pfWait, o._pfTime) * o._pfRange * ts;
      o.x = o._pfOrigin.x + (o._pfVertical ? 0 : travel);
      o.y = o._pfOrigin.y + (o._pfVertical ? travel : 0);
      if (this.isPixelFrogPlatformBlocked(o, oldX, oldY)) {
        this.playSlot(o, 'collisionSoundId');
        // Stop and reverse: hold the last clear spot and run the path the other way.
        o._pfTime = pixelFrogReverseTime(o._pfTime - dt, o._pfRange, o._pfSpeed, o._pfWait);
        o.x = oldX; o.y = oldY;
      }
      o.tileId = o._pfFrames[pixelFrogOscillateFrame(o._pfTime)];
    }
    const dx = o.x - oldX, dy = o.y - oldY;
    if (standing && (dx || dy) && pl) {
      if (dx !== 0) {
        const oldVX = pl.vx;
        pl.x += dx;
        pl.vx = dx;
        this.resolveCollisions(pl, 0, true);
        pl.vx = oldVX;
      }
      pl.y = o.y + drop - pl.h;
      pl.vy = 0;
      pl.grounded = true;
    }
  }
}
