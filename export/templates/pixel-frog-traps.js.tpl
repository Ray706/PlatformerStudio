// Pixel Frog traps (PR34.18a trampoline, PR34.18b fan, PR34.18e arrow). Pure helpers,
// loaded before engine.js.tpl so they can be tested in Node. Speeds are in tiles/s and
// tiles/s^2, times in seconds; the engine multiplies tiles by its tile size.

// Pixel Frog save point (PR34.24). Kept in this file so the Node tests load it with the trap helpers.
// No Flag until first touched. The first touch starts Flag Out (26 frames at 20 fps, once), then Flag Idle loops (10 frames at 20 fps).
// A later touch on the same point never replays Flag Out. Saving stays in the HTML checkpoint code (_activeCheckpoint); this only animates.
const PF_SAVE_SUBTYPE = 'pf_save_point';
const PF_SAVE_SHEET = 'pixel-frog-pixel-adventure-items:pfpa:';
const PF_SAVE_FPS = 20;
const PF_SAVE_DRAW_TILES = 4;
const PF_SAVE_FRAMES = {
  noFlag: PF_SAVE_SHEET + 'items-checkpoints-checkpoint-checkpoint-no-flag:frame-01',
  out: Array.from({ length: 26 }, (_, i) => PF_SAVE_SHEET + 'items-checkpoints-checkpoint-checkpoint-flag-out-64x64:frame-' + String(i + 1).padStart(2, '0')),
  idle: Array.from({ length: 10 }, (_, i) => PF_SAVE_SHEET + 'items-checkpoints-checkpoint-checkpoint-flag-idle-64x64:frame-' + String(i + 1).padStart(2, '0')),
};

function isPixelFrogSavePoint(entity) {
  return entity?.subtype === PF_SAVE_SUBTYPE;
}

function pixelFrogSavePointFrameId(entity) {
  if (!entity?._pfSaveStarted) return PF_SAVE_FRAMES.noFlag;
  const t = entity._pfSaveTimer || 0;
  const outSeconds = PF_SAVE_FRAMES.out.length / PF_SAVE_FPS;
  if (t < outSeconds) {
    return PF_SAVE_FRAMES.out[Math.min(PF_SAVE_FRAMES.out.length - 1, Math.floor(t * PF_SAVE_FPS))];
  }
  return PF_SAVE_FRAMES.idle[Math.floor((t - outSeconds) * PF_SAVE_FPS) % PF_SAVE_FRAMES.idle.length];
}

// isActive is true while this point is the player's saved checkpoint. The first active step starts Flag Out; later steps only advance the clock.
function stepPixelFrogSavePoint(entity, dt, isActive) {
  if (isActive && !entity._pfSaveStarted) {
    entity._pfSaveStarted = true;
    entity._pfSaveTimer = 0;
  }
  if (entity._pfSaveStarted) entity._pfSaveTimer = (entity._pfSaveTimer || 0) + dt;
  entity.tileId = pixelFrogSavePointFrameId(entity);
  return entity.tileId;
}

// The 64x64 flag draws at 4x4 tiles (upstream footprint), bottom-aligned to the entity's tile and centred on it. Offsets are from the entity's top-left.
function pixelFrogSavePointDrawRect(tileSize) {
  const s = PF_SAVE_DRAW_TILES * tileSize;
  return { x: tileSize / 2 - s / 2, y: tileSize - s, w: s, h: s };
}

// Pixel Frog trophy goal (PR34.25). A goalpost-typed subtype, so the goal exit code runs it.
// The body is solid (2.125 x 2.75 tiles, bottom-aligned to its cell). Stepping on top starts End (Pressed) once (8 frames at 20 fps) and one confetti burst.
// The exit waits PF_TROPHY_EXIT_DELAY seconds, and input is frozen from the touch until the level changes.
// Reduced motion (prefers-reduced-motion): no confetti, and End (Pressed) holds its last frame. Input is still frozen.
const PF_TROPHY_SUBTYPE = 'pf_trophy';
const PF_TROPHY_FPS = 20;
const PF_TROPHY_DRAW_TILES = 4;
const PF_TROPHY_BODY_W_TILES = 2.125;
const PF_TROPHY_BODY_H_TILES = 2.75;
const PF_TROPHY_EXIT_DELAY = 2.5;
const PF_TROPHY_IDLE_TILE_ID = 'pixel-frog-pixel-adventure-items:pfpa:items-checkpoints-end-end-idle:frame-01';
const PF_TROPHY_PRESS_TILE_IDS = Array.from({ length: 8 }, (_, i) => 'pixel-frog-pixel-adventure-items:pfpa:items-checkpoints-end-end-pressed-64x64:frame-' + String(i + 1).padStart(2, '0'));
const PF_CONFETTI_COUNT = 96;
const PF_CONFETTI_LIFE = 5.5;
const PF_CONFETTI_ABOVE_TILES = [7.4, 11.6];
const PF_CONFETTI_SPREAD_TILES = 11;
const PF_CONFETTI_GRAVITY_TILES = [3.5, 5.5];
const PF_CONFETTI_SPIN = 4;
const PF_CONFETTI_SIZE_TILES = 0.5;
const PF_CONFETTI_TILE_IDS = Array.from({ length: 6 }, (_, i) => 'pixel-frog-pixel-adventure-other:pfpa:other-confetti-16x16:frame-' + String(i + 1).padStart(2, '0'));
// Named cap on live particles across every emitter (dust and confetti). Upstream uses 180. The oldest particles go first.
const PF_PARTICLE_CAP = 180;

function isPixelFrogTrophy(entity) {
  return entity?.subtype === PF_TROPHY_SUBTYPE;
}

// Sets the solid body on a trophy entity: bottom-aligned in its cell.
function applyPixelFrogTrophyBox(entity, tileSize) {
  const h = PF_TROPHY_BODY_H_TILES * tileSize;
  entity.w = PF_TROPHY_BODY_W_TILES * tileSize;
  entity.h = h;
  entity.y = entity.y + tileSize - h;
}

// Art for the trophy: 4x4 tiles centred on the body and bottom-aligned (same scale as the save point).
function pixelFrogTrophyDrawRect(entity, tileSize) {
  const s = PF_TROPHY_DRAW_TILES * tileSize;
  return { x: (entity.w - s) / 2, y: entity.h - s, w: s, h: s };
}

function pixelFrogTrophyFrameId(entity) {
  const t = entity._pfTrophyTimer;
  if (t == null) return PF_TROPHY_IDLE_TILE_ID;
  const i = Math.floor(t * PF_TROPHY_FPS);
  if (i < PF_TROPHY_PRESS_TILE_IDS.length) return PF_TROPHY_PRESS_TILE_IDS[i];
  return entity._pfTrophyHold ? PF_TROPHY_PRESS_TILE_IDS[PF_TROPHY_PRESS_TILE_IDS.length - 1] : PF_TROPHY_IDLE_TILE_ID;
}

// True while the player stands on the trophy's top edge (falling or resting, not rising).
function pixelFrogTrophyTopContact(entity, player, tileSize) {
  if (!player || (player.vy || 0) < 0) return false;
  if (Math.abs(player.y + player.h - entity.y) > tileSize * 0.25) return false;
  const inset = tileSize * 0.25;
  return player.x + player.w > entity.x + inset && player.x < entity.x + entity.w - inset;
}

// Returns true only on the step a touch starts. Leaving the top re-arms the trophy.
function pixelFrogTrophyTouchStarted(entity, contact) {
  if (!contact) {
    entity._pfTrophyTouch = false;
    return false;
  }
  if (entity._pfTrophyTouch) return false;
  entity._pfTrophyTouch = true;
  return true;
}

function pixelFrogTrophyExitReady(entity) {
  return entity?._pfTrophyExitIn === 0 && !entity._pfTrophyExited;
}

// True when a trophy's solid body covers cell (tx, ty).
function pixelFrogTrophyCoversCell(entity, tx, ty, tileSize) {
  const etx = Math.floor(entity.x / tileSize);
  const maxEtx = Math.floor((entity.x + entity.w - 1) / tileSize);
  const ety = Math.floor(entity.y / tileSize);
  const maxEty = Math.floor((entity.y + entity.h - 1) / tileSize);
  return tx >= etx && tx <= maxEtx && ty >= ety && ty <= maxEty;
}

// Reduced motion is the OS prefers-reduced-motion setting. Node has no window, so it is off there.
function pixelFrogReducedMotion() {
  try {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    return !!(mq && mq.matches);
  } catch (_) {
    return false;
  }
}

// One burst: PF_CONFETTI_COUNT pieces spread over the player's head. Each piece carries its own gravity, spin and frame.
function createPixelFrogConfettiBurst(player, tileSize, rand = Math.random) {
  const ts = tileSize;
  const cx = player.x + player.w / 2;
  const particles = [];
  for (let i = 0; i < PF_CONFETTI_COUNT; i++) {
    const above = PF_CONFETTI_ABOVE_TILES[0] + rand() * (PF_CONFETTI_ABOVE_TILES[1] - PF_CONFETTI_ABOVE_TILES[0]);
    const gTiles = PF_CONFETTI_GRAVITY_TILES[0] + rand() * (PF_CONFETTI_GRAVITY_TILES[1] - PF_CONFETTI_GRAVITY_TILES[0]);
    particles.push({
      x: cx + (rand() * 2 - 1) * PF_CONFETTI_SPREAD_TILES * ts,
      y: player.y - above * ts,
      vx: 0,
      vy: 0,
      g: gTiles * ts,
      rot: rand() * Math.PI * 2,
      spin: (rand() * 2 - 1) * PF_CONFETTI_SPIN,
      tileId: PF_CONFETTI_TILE_IDS[i % PF_CONFETTI_TILE_IDS.length],
      life: PF_CONFETTI_LIFE,
      maxLife: PF_CONFETTI_LIFE,
      sizeStart: PF_CONFETTI_SIZE_TILES,
      sizeEnd: PF_CONFETTI_SIZE_TILES,
    });
  }
  return { p: { emitRate: 0, count: 0 }, tileId: null, particles };
}

// Trims live particles to PF_PARTICLE_CAP, oldest first: earlier emitters, then earlier particles in each.
function trimPixelFrogParticles(emitters) {
  let total = 0;
  for (const em of emitters) total += em.particles?.length || 0;
  for (const em of emitters) {
    while (total > PF_PARTICLE_CAP && em.particles?.length) {
      em.particles.shift();
      total--;
    }
    if (total <= PF_PARTICLE_CAP) break;
  }
}

// Per-step trophy update, called from updateGoalposts. Starts a touch on the rising edge, then advances the press clock and exit timer.
function stepPixelFrogTrophy(engine, g, dt) {
  const reduced = pixelFrogReducedMotion();
  if (pixelFrogTrophyTouchStarted(g, pixelFrogTrophyTopContact(g, engine.player, engine.tileSize))) {
    g._pfTrophyTimer = 0;
    g._pfTrophyHold = reduced;
    g._pfTrophyExitIn = PF_TROPHY_EXIT_DELAY;
    engine._pfTrophyFrozen = true;
    if (!reduced) {
      engine.particleEmitters.push(createPixelFrogConfettiBurst(engine.player, engine.tileSize));
      trimPixelFrogParticles(engine.particleEmitters);
    }
  }
  if (g._pfTrophyTimer != null) g._pfTrophyTimer += dt;
  if (g._pfTrophyExitIn > 0) g._pfTrophyExitIn = Math.max(0, g._pfTrophyExitIn - dt);
  g.tileId = pixelFrogTrophyFrameId(g);
}

const PF_TRAP_SUBTYPES = new Set(['pf_trampoline', 'pf_fan', 'pf_arrow', 'pf_arrow_right', 'pf_arrow_down', 'pf_arrow_left', 'pf_spiked_ball', 'pf_fire', 'pf_fire_right', 'pf_fire_down', 'pf_fire_left']);
const PF_TRAP_SHEET = 'pixel-frog-pixel-adventure-traps:pfpa:';
const PF_TRAP_FRAMES = {
  trampolineIdle: PF_TRAP_SHEET + 'traps-trampoline-idle:frame-01',
  trampolineJump: Array.from({ length: 8 }, (_, i) => PF_TRAP_SHEET + 'traps-trampoline-jump-28x28:frame-0' + (i + 1)),
  fanOff: PF_TRAP_SHEET + 'traps-fan-off:frame-01',
  fanOn: Array.from({ length: 4 }, (_, i) => PF_TRAP_SHEET + 'traps-fan-on-24x8:frame-0' + (i + 1)),
  arrowIdle: PF_TRAP_SHEET + 'traps-arrow-idle-18x18:frame-01',
  arrowHit: Array.from({ length: 4 }, (_, i) => PF_TRAP_SHEET + 'traps-arrow-hit-18x18:frame-0' + (i + 1)),
  fireOff: PF_TRAP_SHEET + 'traps-fire-off:frame-01',
  fireOn: Array.from({ length: 3 }, (_, i) => PF_TRAP_SHEET + 'traps-fire-on-16x32:frame-0' + (i + 1)),
  fireHit: Array.from({ length: 4 }, (_, i) => PF_TRAP_SHEET + 'traps-fire-hit-16x32:frame-0' + (i + 1))
};
// Trampoline: solid, 1.55 x 0.48 tiles on the bottom of its cell. A landing from above launches
// the rider at 37 tiles/s and starts a 0.4 s bounce; the jump frames play at 16 fps during it.
const PF_TRAMPOLINE = { widthTiles: 1.55, heightTiles: 0.48, drawTiles: 1.75, bounceTiles: 37, bounceSeconds: 0.4, jumpFps: 16 };
// Fan: 1.5 x 0.5 tiles, not solid. props.startOn (default Off) and props.period (default 5 s) set its
// toggle. While On it pushes riders whose centre is within 1.25 tiles of its centre column and
// up to 14 tiles above it, adding vx += 30 * dt and vy += 90 * dt (upward lift).
// Wind puffs rise from the fan's mouth every 0.12 s while On (no wind sprite in the atlas, so the dust particle is used).
const PF_FAN = { widthTiles: 1.5, heightTiles: 0.5, defaultPeriod: 5, columnHalfTiles: 1.25, reachTiles: 14, pushXTiles: 30, pushYTiles: 90, fps: 8, windIntervalSeconds: 0.12, windRiseTiles: 3, windLifeSeconds: 0.6 };
const PF_FAN_WIND_TILE_ID = 'pixel-frog-pixel-adventure-other:pfpa:other-dust-particle:frame-01';
// Arrow: 0.9 tiles, drawn at 1.125. The first touch plays a 0.3 s hit animation with an upward
// knockback (props.knockback in tiles/s; the owner picks it), then the arrow is spent.
const PF_ARROW = { sizeTiles: 0.9, drawTiles: 1.125, hitSeconds: 0.3, hitFrameSeconds: 0.06, defaultKnockbackTiles: 12, launchSeconds: 0.3 };
// Bounce direction of each arrow (cardinal unit step). The bubble art's own arrow glyph points up.
const PF_ARROW_DIRS = { pf_arrow: [0, -1], pf_arrow_right: [1, 0], pf_arrow_down: [0, 1], pf_arrow_left: [-1, 0] };
// Sprite rotation (radians, clockwise on screen) that turns the up-pointing glyph to each direction.
const PF_ARROW_ANGLE = { pf_arrow: 0, pf_arrow_right: Math.PI / 2, pf_arrow_down: Math.PI, pf_arrow_left: -Math.PI / 2 };

// The fire subtype names the side its flame sits on. Side variants rotate the whole fire.
const PF_FIRE_SIDES = { pf_fire: 'up', pf_fire_right: 'right', pf_fire_down: 'down', pf_fire_left: 'left' };
// Canvas rotation (radians, clockwise on screen) that turns the up-facing art to face each side.
const PF_FIRE_ANGLE = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };

function isPixelFrogFire(entity) {
  return Object.prototype.hasOwnProperty.call(PF_FIRE_SIDES, String(entity?.subtype || ''));
}

function pixelFrogFireSide(entity) {
  return PF_FIRE_SIDES[entity?.subtype] || 'up';
}

function isPixelFrogTrap(entity) {
  return PF_TRAP_SUBTYPES.has(String(entity?.subtype || ''));
}

// Only the trampoline is solid. Fans and arrows are walked through.
function isPixelFrogSolidTrap(entity) {
  return entity?.subtype === 'pf_trampoline' || isPixelFrogFire(entity);
}

// Collision box size in pixels for a trap kind.
function pixelFrogTrapSize(subtype, tileSize) {
  if (subtype === 'pf_trampoline') return { w: PF_TRAMPOLINE.widthTiles * tileSize, h: PF_TRAMPOLINE.heightTiles * tileSize };
  if (subtype === 'pf_fan') return { w: PF_FAN.widthTiles * tileSize, h: PF_FAN.heightTiles * tileSize };
  if (PF_FIRE_SIDES[subtype]) {
    const sideways = PF_FIRE_SIDES[subtype] === 'left' || PF_FIRE_SIDES[subtype] === 'right';
    return sideways
      ? { w: PF_FIRE.baseHTiles * tileSize, h: PF_FIRE.baseWTiles * tileSize }
      : { w: PF_FIRE.baseWTiles * tileSize, h: PF_FIRE.baseHTiles * tileSize };
  }
  return { w: PF_ARROW.sizeTiles * tileSize, h: PF_ARROW.sizeTiles * tileSize };
}

// Art rectangle in pixels, relative to the collision box. Trampoline art sits on the box's
// bottom edge; arrow art is centred on it; fan art fills the box.
function pixelFrogTrapDrawRect(entity, tileSize) {
  if (entity.subtype === 'pf_trampoline') {
    const s = PF_TRAMPOLINE.drawTiles * tileSize;
    return { x: (entity.w - s) / 2, y: entity.h - s, w: s, h: s };
  }
  if (isPixelFrogFire(entity)) return pixelFrogFireBounds(entity, tileSize);
  if (isPixelFrogArrow(entity)) {
    const s = PF_ARROW.drawTiles * tileSize;
    return { x: (entity.w - s) / 2, y: (entity.h - s) / 2, w: s, h: s };
  }
  return { x: 0, y: 0, w: entity.w, h: entity.h };
}

function pixelFrogTrapOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Current art frame for a trap of this kind in this state.
function pixelFrogTrapFrameId(subtype, state) {
  if (subtype === 'pf_trampoline') return pixelFrogTrampolineFrameId(state);
  if (subtype === 'pf_fan') return pixelFrogFanFrameId(state);
  if (PF_FIRE_SIDES[subtype]) return pixelFrogFireFrameId(state);
  return pixelFrogArrowFrameId(state);
}

// Trampoline ------------------------------------------------------------------
function createPixelFrogTrampolineState() {
  return { timer: 0, armed: true };
}

// Launch velocity in px/s (negative is up in the engine's y-down space).
function pixelFrogTrampolineLaunchVy(tileSize) {
  return -PF_TRAMPOLINE.bounceTiles * tileSize;
}

// True while a rider comes down onto the top edge. Riders with vy >= 0 whose bottom edge is at
// the top edge, or within the distance they fall this step, count as landing.
function pixelFrogTrampolineLanding(rider, trap, dt) {
  if (!rider || rider.vy < 0) return false;
  const reach = Math.max(5, rider.vy * dt + 2);
  const bottom = rider.y + rider.h;
  if (bottom < trap.y - reach || bottom > trap.y + 5) return false;
  return rider.x + rider.w > trap.x && rider.x < trap.x + trap.w;
}

// Advances the bounce timer. Returns true on the step a landing starts a bounce. A rider who
// stays on the trampoline does not re-trigger it until they have left and landed again.
function stepPixelFrogTrampoline(state, dt, landing) {
  state.timer = Math.max(0, state.timer - dt);
  if (!landing) {
    state.armed = true;
    return false;
  }
  if (!state.armed) return false;
  state.armed = false;
  state.timer = PF_TRAMPOLINE.bounceSeconds;
  return true;
}

function pixelFrogTrampolineFrameId(state) {
  if (state.timer <= 0) return PF_TRAP_FRAMES.trampolineIdle;
  const frame = Math.floor((PF_TRAMPOLINE.bounceSeconds - state.timer) * PF_TRAMPOLINE.jumpFps);
  return PF_TRAP_FRAMES.trampolineJump[Math.min(PF_TRAP_FRAMES.trampolineJump.length - 1, frame)];
}

// Fan -------------------------------------------------------------------------
function createPixelFrogFanState(props) {
  const period = Number(props?.period);
  return { on: props?.startOn === true, period: period > 0 ? period : PF_FAN.defaultPeriod, timer: 0, time: 0, windTimer: 0 };
}

// Toggles On/Off every period seconds. Returns the number of wind puffs that start this step:
// one every 0.12 s while On, none while Off.
function stepPixelFrogFan(state, dt) {
  state.time += dt;
  state.timer += dt;
  while (state.timer >= state.period) {
    state.timer -= state.period;
    state.on = !state.on;
  }
  if (!state.on) {
    state.windTimer = 0;
    return 0;
  }
  state.windTimer += dt;
  let puffs = 0;
  while (state.windTimer >= PF_FAN.windIntervalSeconds) {
    state.windTimer -= PF_FAN.windIntervalSeconds;
    puffs++;
  }
  return puffs;
}

function pixelFrogFanFrameId(state) {
  if (!state.on) return PF_TRAP_FRAMES.fanOff;
  return PF_TRAP_FRAMES.fanOn[Math.floor(state.time * PF_FAN.fps) % PF_TRAP_FRAMES.fanOn.length];
}

// Velocity change in px/s that a running fan gives a rider this step. Zero when Off, or when the
// rider is outside the column. The lift is negative vy because y grows downward in the engine.
function pixelFrogFanPush(state, fan, rider, tileSize, dt) {
  const none = { vx: 0, vy: 0 };
  if (!state.on || !rider) return none;
  const fanCentreX = fan.x + fan.w / 2;
  const riderCentreX = rider.x + rider.w / 2;
  if (Math.abs(riderCentreX - fanCentreX) > PF_FAN.columnHalfTiles * tileSize) return none;
  const riderCentreY = rider.y + rider.h / 2;
  if (riderCentreY > fan.y || riderCentreY < fan.y - PF_FAN.reachTiles * tileSize) return none;
  return { vx: PF_FAN.pushXTiles * tileSize * dt, vy: -PF_FAN.pushYTiles * tileSize * dt };
}

// Arrow -----------------------------------------------------------------------
function createPixelFrogArrowState() {
  return { phase: 'idle', timer: 0 };
}

function pixelFrogArrowTouched(arrow, rider) {
  return !!rider && pixelFrogTrapOverlap(arrow, rider);
}

function isPixelFrogArrow(entity) {
  return !!PF_ARROW_DIRS[entity?.subtype];
}

// Cardinal unit step the arrow sends its rider in. Up is the base subtype.
function pixelFrogArrowDir(entity) {
  return PF_ARROW_DIRS[entity?.subtype] || PF_ARROW_DIRS.pf_arrow;
}

// Bounce velocity in px/s: the rider leaves along the arrow's direction at props.knockback tiles/s (default 12).
function pixelFrogArrowBounce(props, dir, tileSize) {
  const knock = Number(props?.knockback);
  const speed = (knock > 0 ? knock : PF_ARROW.defaultKnockbackTiles) * tileSize;
  return { vx: dir[0] * speed, vy: dir[1] * speed };
}

// Canvas rotation that points the arrow art along its bounce direction.
function pixelFrogArrowAngle(entity) {
  return PF_ARROW_ANGLE[entity?.subtype] ?? 0;
}

// Returns true on the step the first touch starts the hit. The hit runs for 0.3 s, then the
// arrow is spent and ignores further touches.
function stepPixelFrogArrow(state, dt, touched) {
  if (state.phase === 'idle') {
    if (!touched) return false;
    state.phase = 'hit';
    state.timer = 0;
    return true;
  }
  if (state.phase === 'hit') {
    state.timer += dt;
    if (state.timer >= PF_ARROW.hitSeconds) state.phase = 'spent';
  }
  return false;
}

function pixelFrogArrowFrameId(state) {
  if (state.phase !== 'hit') return PF_TRAP_FRAMES.arrowIdle;
  const n = PF_TRAP_FRAMES.arrowHit.length;
  return PF_TRAP_FRAMES.arrowHit[Math.min(n - 1, Math.floor(state.timer / PF_ARROW.hitFrameSeconds))];
}

// Fire (PR34.18i): a solid base with a flame above it. Touching the base arms the fire: 1 s of arming
// (the 0.3 s hit animation plays first), then the flame is On for 2 s, then the fire is Idle again.
// The flame is lethal only while On. Touches during arming or On do nothing. Animation runs at 8 fps.
// Base: 0.9 x 1.45 tiles (sideways 1.45 x 0.9), centred across its cell and sitting on the bottom edge. Down
// fires hang from the top edge instead. Flame: 1 x 2 tiles from the base's outer edge.
const PF_FIRE = { baseWTiles: 1, baseHTiles: 1, flameWTiles: 1, flameHTiles: 1, armSeconds: 1, onSeconds: 2, hitSeconds: 0.3, fps: 8, touchMarginPx: 2 };

function createPixelFrogFireState() {
  return { phase: 'idle', timer: 0 };
}

// Solid edges for a fire base, snapped to whole pixels so a standing rider sits flush. The base only
// catches a rider whose body overlaps it sideways, so a jump past its side passes by instead of landing on top.
function pixelFrogFireBaseEdges(entity) {
  return { solid: true, surfaceY: Math.round(entity.y), ceilingY: Math.round(entity.y + entity.h), leftX: Math.round(entity.x), rightX: Math.round(entity.x + entity.w), overlapX: true };
}

// A rider on the base, or within a small margin of it, arms an idle fire.
function pixelFrogFireTouched(entity, rider) {
  if (!rider) return false;
  const m = PF_FIRE.touchMarginPx;
  return pixelFrogTrapOverlap({ x: entity.x - m, y: entity.y - m, w: entity.w + 2 * m, h: entity.h + 2 * m }, rider);
}

function stepPixelFrogFire(state, dt, touched) {
  if (state.phase === 'idle') {
    if (touched) { state.phase = 'arming'; state.timer = 0; }
    return;
  }
  state.timer += dt;
  if (state.phase === 'arming' && state.timer >= PF_FIRE.armSeconds) {
    state.phase = 'on';
    state.timer -= PF_FIRE.armSeconds;
  }
  if (state.phase === 'on' && state.timer >= PF_FIRE.onSeconds) {
    state.phase = 'idle';
    state.timer = 0;
  }
}

function pixelFrogFireFrameId(state) {
  if (state.phase === 'on') {
    const on = PF_TRAP_FRAMES.fireOn;
    return on[Math.floor(state.timer * PF_FIRE.fps) % on.length];
  }
  if (state.phase === 'arming' && state.timer < PF_FIRE.hitSeconds) {
    const hit = PF_TRAP_FRAMES.fireHit;
    return hit[Math.min(hit.length - 1, Math.floor(state.timer * PF_FIRE.fps))];
  }
  return PF_TRAP_FRAMES.fireOff;
}

// Flame rectangle on the fire's side, relative to the base box: one tile past the base's outward edge, centred across.
// The flame is the only non-solid part of the fire and is its hurt zone. Up and down flames are 1 × 1 tile;
// left and right flames are 1 × 1 tile too, beside the base.
function pixelFrogFireFlameLocal(entity, tileSize) {
  const side = pixelFrogFireSide(entity);
  const across = PF_FIRE.flameWTiles * tileSize, long = PF_FIRE.flameHTiles * tileSize;
  if (side === 'left' || side === 'right') {
    return { x: side === 'right' ? entity.w : -long, y: (entity.h - across) / 2, w: long, h: across };
  }
  return { x: (entity.w - across) / 2, y: side === 'down' ? entity.h : -long, w: across, h: long };
}

// Unrotated art (1 × 2 tiles: the flame tile over the base tile), centred on the base and flame together, and the
// canvas angle that turns it to face its side.
function pixelFrogFireArt(entity, tileSize) {
  const r = pixelFrogFireFlameLocal(entity, tileSize);
  const side = pixelFrogFireSide(entity);
  const sideways = side === 'left' || side === 'right';
  const cx = (entity.w / 2 + r.x + r.w / 2) / 2, cy = (entity.h / 2 + r.y + r.h / 2) / 2;
  const across = sideways ? r.h : r.w;
  const along = (sideways ? entity.w : entity.h) + (sideways ? r.w : r.h);
  return { cx, cy, w: across, h: along, angle: PF_FIRE_ANGLE[side] };
}

// The base and flame together: the fire's drawn bounds, relative to the base box.
function pixelFrogFireBounds(entity, tileSize) {
  const f = pixelFrogFireFlameLocal(entity, tileSize);
  const x = Math.min(0, f.x), y = Math.min(0, f.y);
  return { x, y, w: Math.max(entity.w, f.x + f.w) - x, h: Math.max(entity.h, f.y + f.h) - y };
}

// Absolute flame rectangle in the level, for hit tests.
function pixelFrogFireFlameRect(entity, tileSize) {
  const r = pixelFrogFireFlameLocal(entity, tileSize);
  return { x: entity.x + r.x, y: entity.y + r.y, w: r.w, h: r.h };
}

// Where a trap's box sits in its cell. Fire bases are centred across the cell; up, left and right bases sit on
// the bottom edge and down bases hang from the top edge. Other traps sit on the bottom edge at the cell's x.
function pixelFrogTrapPlacement(subtype, cell, size, tileSize) {
  if (!PF_FIRE_SIDES[subtype]) return { x: cell.x, y: cell.y + tileSize - size.h };
  const side = PF_FIRE_SIDES[subtype];
  // Sideways bases sit flush with the cell edge their flame does not reach past: the left base on the cell's right edge,
  // the right base on its left edge. Their flame then covers this cell and the neighbour on its outward side.
  if (side === 'left') return { x: cell.x + tileSize - size.w, y: cell.y + tileSize - size.h };
  if (side === 'right') return { x: cell.x, y: cell.y + tileSize - size.h };
  return { x: cell.x + (tileSize - size.w) / 2, y: side === 'down' ? cell.y : cell.y + tileSize - size.h };
}

// Hurt zone: the flame tile on the fire's outward side. The base's own tile and the other neighbours never hurt.
function pixelFrogFireHurtRect(entity, tileSize) {
  return pixelFrogFireFlameRect(entity, tileSize);
}

// Lethal only while On, and only to a rider inside the outward cell.
function pixelFrogFireBurns(state, entity, rider, tileSize) {
  return state.phase === 'on' && !!rider && pixelFrogTrapOverlap(pixelFrogFireHurtRect(entity, tileSize), rider);
}

// Spiked Ball (PR34.18h) ------------------------------------------------------
// A ball on a chain that swings around an anchor (the cell centre). Upstream: the angle in degrees is
// thetaZero × 100 / w × sin(w × 0.5 × t). The collider is 1.7 tiles, the chain has a link every 0.5 tiles,
// and the ball spins at 2.5 rad/s. The ball is not solid; touching it hurts. props: ropeTiles (default 3),
// w (default 1.5), thetaZero (default 0.45, a 30 degree swing), circleMotion (true turns the ball through
// full circles: angle = thetaZero + w × t, in radians).
const PF_SPIKED_BALL = {
  ballTiles: 1.7, drawTiles: 1.75, linkSpacingTiles: 0.5, spinRadPerSecond: 2.5,
  defaultRopeTiles: 3, defaultW: 1.5, defaultThetaZero: 0.45,
  ballFrame: PF_TRAP_SHEET + 'traps-spiked-ball-spiked-ball:frame-01',
  chainFrame: PF_TRAP_SHEET + 'traps-spiked-ball-chain:frame-01'
};

function pixelFrogSpikedBallNumber(value, fallback) {
  const n = Number(value);
  return value === undefined || value === null || value === '' || !Number.isFinite(n) ? fallback : n;
}

function isPixelFrogSpikedBall(entity) {
  return entity?.subtype === 'pf_spiked_ball';
}

// Art rectangle in pixels, relative to the entity's collision box, for Pixel Frog entities that draw at
// upstream scale (Ray706 render.js). Boxes sit on their bottom edge and are centred across. Heads and the
// spiked ball are centred on their collision box. Traps use pixelFrogTrapDrawRect. Returns null for others.
function pixelFrogDrawRect(entity, tileSize) {
  const centred = (sizeTiles) => {
    const s = sizeTiles * tileSize;
    return { x: (entity.w - s) / 2, y: (entity.h - s) / 2, w: s, h: s };
  };
  if (isPixelFrogBox(entity)) {
    const w = PF_BOX_DRAW.wTiles * tileSize, h = PF_BOX_DRAW.hTiles * tileSize;
    return { x: (entity.w - w) / 2, y: entity.h - h, w, h };
  }
  if (isPixelFrogFruit(entity)) return centred(PF_FRUIT.drawTiles);
  if (isPixelFrogSpikeHead(entity)) return centred(PF_SPIKE_HEAD.drawTiles);
  if (isPixelFrogRockHead(entity)) return centred(PF_ROCK_HEAD.drawTiles);
  // The spiked ball is listed as a trap, so it is checked before the trap fallback.
  if (isPixelFrogSpikedBall(entity)) return centred(PF_SPIKED_BALL.drawTiles);
  if (isPixelFrogSaw(entity)) return centred(PF_SAW.drawTiles);
  if (isPixelFrogTrap(entity)) return pixelFrogTrapDrawRect(entity, tileSize);
  return null;
}

function createPixelFrogSpikedBallState(props, anchorX, anchorY) {
  const w = pixelFrogSpikedBallNumber(props?.w, PF_SPIKED_BALL.defaultW);
  return {
    anchorX, anchorY,
    ropeTiles: Math.max(0, pixelFrogSpikedBallNumber(props?.ropeTiles, PF_SPIKED_BALL.defaultRopeTiles)),
    w: w > 0 ? w : PF_SPIKED_BALL.defaultW,
    thetaZero: pixelFrogSpikedBallNumber(props?.thetaZero, PF_SPIKED_BALL.defaultThetaZero),
    circle: props?.circleMotion === true || props?.circleMotion === 'true',
    t: 0,
    spin: 0
  };
}

// Advances the swing clock and the spin.
function stepPixelFrogSpikedBall(state, dt) {
  state.t += dt;
  state.spin = (state.spin + PF_SPIKED_BALL.spinRadPerSecond * dt) % (Math.PI * 2);
}

// Rope angle from straight down, in radians.
function pixelFrogSpikedBallAngle(state) {
  if (state.circle) return state.thetaZero + state.w * state.t;
  const degrees = state.thetaZero * 100 / state.w * Math.sin(state.w * 0.5 * state.t);
  return degrees * Math.PI / 180;
}

// Ball centre in px, relative to the anchor.
function pixelFrogSpikedBallOffset(state, tileSize) {
  const len = state.ropeTiles * tileSize;
  const a = pixelFrogSpikedBallAngle(state);
  return { x: len * Math.sin(a), y: len * Math.cos(a) };
}

function pixelFrogSpikedBallLinkCount(ropeTiles) {
  return Math.ceil(ropeTiles / PF_SPIKED_BALL.linkSpacingTiles);
}

// Chain link centres in px, relative to the anchor: one per 0.5 tiles, each at its segment's middle.
function pixelFrogSpikedBallLinks(state, tileSize) {
  const count = pixelFrogSpikedBallLinkCount(state.ropeTiles);
  const a = pixelFrogSpikedBallAngle(state);
  const links = [];
  for (let i = 0; i < count; i++) {
    const d = Math.min((i + 0.5) * PF_SPIKED_BALL.linkSpacingTiles, state.ropeTiles) * tileSize;
    links.push({ x: d * Math.sin(a), y: d * Math.cos(a) });
  }
  return links;
}

// Collision box of the ball centred at (cx, cy) in px.
function pixelFrogSpikedBallRect(cx, cy, tileSize) {
  const size = PF_SPIKED_BALL.ballTiles * tileSize;
  return { x: cx - size / 2, y: cy - size / 2, w: size, h: size };
}

// A rider touching the ball is hurt.
function pixelFrogSpikedBallHurts(ballRect, rider) {
  return !!rider && pixelFrogTrapOverlap(ballRect, rider);
}

