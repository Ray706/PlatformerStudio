// Rocky Roads hazards and obstacles. Loaded before engine.js.tpl: the engine
// calls these plain functions from its spawn, enemy, player and death code.
// Every hazard here is indestructible. Damage goes through game.hurtPlayer, so
// the existing damage and interaction tables still decide what hurts.

// Kenney 16x16 liquid blocks (K16): one tile per cell, the top row uses the first tile and rows below use the second.
// Lava hurts the player on contact; the other liquids are passive.
const K16_LIQUID_SUBTYPES = new Set(['k16_lava', 'k16_lava_b', 'k16_water', 'k16_water_b', 'k16_oil', 'k16_slime', 'kpp_water', 'kpp_green_sludge', 'k11_water', 'k11_water_b', 'k11_lava', 'k11_lava_b']);
const K16_LIQUID_HURTS = new Set(['k16_lava', 'k16_lava_b', 'kpp_green_sludge', 'k11_lava', 'k11_lava_b']);
// Tornados lift the player. Each subtype's Dust B FX is the sheet named here: the sand tornado uses the sand dust, the others the dark blue dust.
const RR_TORNADO_DUST = {
  rr_sand_tornado_b: 'Rocky-Roads-Dust-Amigaish-B-Frame-',
  rr_sand_tornado: 'Rocky-Roads-Sand-Dust-Amigaish-Frame-',
  rr_tornado: 'Rocky-Roads-Dark-Blue-Dust-Amigaish-Frame-',
  rr_tornado_2: 'Rocky-Roads-Dark-Blue-Dust-Amigaish-Frame-',
  rr_tornado_b2: 'Rocky-Roads-Dark-Blue-Dust-Amigaish-B-Frame-'
};
const RR_TORNADO_SUBTYPES = new Set(Object.keys(RR_TORNADO_DUST));
const RR_BIRD_COLORS = ['blue', 'brown', 'green', 'greyish', 'greyish_1', 'purple', 'red', 'yellow'];
const RR_HAZARD_SUBTYPES = new Set([
  'rr_fire', 'rr_flame', 'rr_lightning', 'rr_saw', 'rr_saw_b', 'rr_quicksand', 'rr_quicksand_b', ...RR_TORNADO_SUBTYPES, 'rr_lava', 'rr_lava_b', 'rr_lava_b2',
  'rr_saw_loop', 'rr_saw_b_loop',
  ...K16_LIQUID_SUBTYPES,
  'rr_fireball_up', 'rr_fireball_down', 'rr_fireball_left', 'rr_fireball_right',
  ...RR_BIRD_COLORS.map(color => 'rr_bird_' + color)
]);
const RR_ZONE_SUBTYPES = new Set(['rr_quicksand', 'rr_quicksand_b', ...RR_TORNADO_SUBTYPES]);
const RR_FLAME_LIFETIME = 4;        // seconds a trail flame burns before it goes out
const RR_FLAME_SPACING = 0.5;       // cells a fire slime walks between trail flames
const RR_QUICKSAND_SINK = 1.5;      // cells per second the player sinks
const RR_QUICKSAND_SLOW = 0.5;      // walk speed multiplier while in quicksand
const RR_QUICKSAND_JUMP = 0.8;      // jump impulse, as a fraction of the normal jump
const RR_TORNADO_LIFT = 3;          // cells per second the funnel lifts the player
const RR_TORNADO_DRIFT = 1;         // cells per second of sideways sway
const RR_TORNADO_SWAY_HZ = 0.8;     // sways per second
const RR_TORNADO_ESCAPE = 0.6;      // seconds without lift after a jump
const RR_TORNADO_TOP_HZ = 0.6;     // sweeps per second across the funnel's width once the player is at the top
const RR_SPIN_HZ = 2;               // turns per second of the player's spin inside a sand tornado
const RR_RIDE_LIFT = 16;            // pixels the rider's feet sit above the bird's midpoint
const RR_FIREBALL_SPEED = 4;        // cells per second
const RR_FIREBALL_RANGE = 16;       // cells a fireball travels before it retires
const RR_DEFAULT_SPEED = { bird: 1.5, saw: 2, tornado: 1 };
const RR_FIREBALL_DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const RR_TILE_ART_PX = 16;          // art pixels per tile edge: hazards scale by tileSize / 16
// Art pixel size of each hazard sprite, from the sheet YAMLs.
const RR_ART_SIZE = {
  rr_fire: [23, 28], rr_flame: [16, 16], rr_lightning: [32, 32], rr_saw: [34, 34], rr_saw_b: [34, 34], rr_saw_loop: [34, 34], rr_saw_b_loop: [34, 34],
  rr_quicksand: [32, 32], rr_quicksand_b: [32, 32], ...Object.fromEntries([...RR_TORNADO_SUBTYPES].map(s => [s, [48, 48]])),
  ...Object.fromEntries(['up', 'down', 'left', 'right'].map(d => ['rr_fireball_' + d, [14, 10]])),
  ...Object.fromEntries(RR_BIRD_COLORS.map(c => ['rr_bird_' + c, [22, 20]]))
};
// Hazards whose bottom edge sits on the bottom edge of the cell they were placed in (the tapped cell).
// Quicksand hangs from its cell's top-left corner, and the rest are centred in it.
const RR_GROUND_SUBTYPES = new Set(['rr_fire', ...RR_TORNADO_SUBTYPES, 'rr_lightning']);
const RR_CORNER_SUBTYPES = new Set(['rr_quicksand', 'rr_quicksand_b']);
// Saws follow the Alignment setting (top, centre or bottom); centre is the default.
const RR_ALIGN_SUBTYPES = new Set(['rr_saw', 'rr_saw_b', 'rr_saw_loop', 'rr_saw_b_loop']);
// Loop saws (RR46.1) ride a closed rectangle of width x height cells, as pf_saw_loop does.
const RR_LOOP_SUBTYPES = new Set(['rr_saw_loop', 'rr_saw_b_loop']);
const RR_LOOP_DEFAULT = { width: 4, height: 3, speed: 3 };
const RR_LOOP_LINK_SPACING = 0.5;  // cells between track links, as linkSpacingTiles in pixel-frog-saws.js.tpl
// Lava (RR45.1): the top row cuts this window from the lava frame, and each row below is the orange swatch.

function rrIsHazard(e) {
  return !!e && RR_HAZARD_SUBTYPES.has(e.subtype);
}

// Rocky Roads fire slimes leave flames behind them, on the floor and on walls and ceilings.
const RR_FIRE_SLIME_SUBTYPES = new Set([
  'rr_slime_fire', 'rr_slime_fire_b',
  'rr_slime_fire_wall', 'rr_slime_fire_ceiling', 'rr_slime_fire_b_wall', 'rr_slime_fire_b_ceiling'
]);
function rrIsFireSlime(e) {
  return !!e && RR_FIRE_SLIME_SUBTYPES.has(e.subtype);
}

function rrNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && value !== '' && value !== null ? n : fallback;
}

// Lava Width and Height are 1 to 40 cells.
function rrCellCount(value) {
  const n = Math.floor(rrNumber(value, 1));
  return Math.min(40, Math.max(1, n));
}

// Saws centre by default; Top and Bottom come from the Alignment setting.
function rrSawAlign(props) {
  const a = props?.verticalAlign;
  return a === 'top' || a === 'bottom' ? a : 'center';
}

// Loop saw width and height in cells: 1 to 50, fractions allowed, as the Pixel Frog loop saw.
function rrLoopCells(value, fallback) {
  return Math.min(50, Math.max(1, rrNumber(value, fallback)));
}

// Called once when the level loads. base is the entity spread with its pixel position.
function rrCreateHazard(game, base, ent) {
  const ts = game.tileSize;
  const scale = ts / RR_TILE_ART_PX;
  const lava = base.subtype?.startsWith('rr_lava') || K16_LIQUID_SUBTYPES.has(base.subtype);
  const loop = RR_LOOP_SUBTYPES.has(base.subtype);
  const cols = lava ? rrCellCount(ent.props?.width) : loop ? rrLoopCells(ent.props?.width, RR_LOOP_DEFAULT.width) : 1;
  const rows = lava ? rrCellCount(ent.props?.height) : loop ? rrLoopCells(ent.props?.height, RR_LOOP_DEFAULT.height) : 1;
  const [artW, artH] = lava ? [cols * RR_TILE_ART_PX, rows * RR_TILE_ART_PX] : (RR_ART_SIZE[base.subtype] || [RR_TILE_ART_PX, RR_TILE_ART_PX]);
  const w = artW * scale, h = artH * scale;
  // Sprites keep their pixel ratio to the 16px tiles.
  const corner = RR_CORNER_SUBTYPES.has(base.subtype);
  const align = RR_ALIGN_SUBTYPES.has(base.subtype) ? rrSawAlign(ent.props) : null;
  // Loop saws centre their blade on the anchor: the cell's middle, or its top or bottom edge, as the Pixel Frog loop does.
  const anchorX = base.x + ts / 2;
  const anchorY = align === 'top' ? base.y : align === 'bottom' ? base.y + ts : base.y + ts / 2;
  const loopPath = loop ? rrLoopPath(anchorX, anchorY, cols, rows, ts) : null;
  // Lava fills whole cells from its placed cell, down and to the right.
  const x = loop ? anchorX - w / 2 : corner || lava ? base.x : base.x + (ts - w) / 2;
  const y = loop ? anchorY - h / 2 : corner || lava ? base.y
    : align === 'top' ? base.y
    : align === 'bottom' ? base.y + ts - h
    : RR_GROUND_SUBTYPES.has(base.subtype) ? base.y + ts - h : base.y + (ts - h) / 2;
  const e = {
    ...base, x, y, w, h, alive: true, timer: 0, isHazard: true, direction: 1, state: 'idle',
    vx: 0, vy: 0, grounded: false, hit: false,
    _hitsLeft: 1, _rrOriginX: x, _rrOriginY: y,
    _rrDir: 1, _rrS: 0, _rrClock: 0, _rrHidden: false, _rrRespawn: 0, _rrTravel: 0,
    _rrSpeed: 0, _rrDx: 0, _rrDy: 0, _rrFrequency: 0,
    // A placed small flame stays for good; trail flames are spawned with a lifetime.
    _rrLife: Infinity, _rrStep: 0, _rrRide: null, _rrCols: cols, _rrRows: rows,
    // Loop saws keep their track: the blade's distance along it, the track links, and whether the track is drawn.
    _rrLoop: loopPath ? { path: loopPath, links: rrLoopLinks(loopPath, ts), trackVisible: ent.props?.trackVisible !== false, s: 0 } : null
  };
  e.animTimer = 0;
  if (e.subtype.startsWith('rr_bird_')) {
    e.direction = rrNumber(ent.props?.direction, -1) >= 0 ? 1 : -1;
    e._rrSpeed = rrNumber(ent.props?.speed, RR_DEFAULT_SPEED.bird);
    e.state = 'idle';
  } else if (e.subtype === 'rr_saw' || e.subtype === 'rr_saw_b') {
    e._rrSpeed = rrNumber(ent.props?.speed, RR_DEFAULT_SPEED.saw);
  } else if (loop) {
    e._rrSpeed = rrNumber(ent.props?.speed, RR_LOOP_DEFAULT.speed);
  } else if (RR_TORNADO_SUBTYPES.has(e.subtype)) {
    e._rrSpeed = rrNumber(ent.props?.speed, RR_DEFAULT_SPEED.tornado);
  } else if (e.subtype.startsWith('rr_fireball_')) {
    const [dx, dy] = RR_FIREBALL_DIRS[e.subtype.slice('rr_fireball_'.length)] || [0, -1];
    e._rrDx = dx; e._rrDy = dy;
    e.rotation = Math.atan2(dy, dx) * 180 / Math.PI;
    e._rrFrequency = Math.max(0, rrNumber(ent.props?.frequency, 2));
  }
  return e;
}

// Moves the sprite along its placed path. Stationary hazards never move.
function rrFollowPath(game, e, dt) {
  const motion = e.props?.motion;
  if (motion !== 'horizontal' && motion !== 'vertical') return;
  const ts = game.tileSize;
  const length = Math.max(0, rrNumber(e.props?.pathLength, 3)) * ts;
  const step = e._rrSpeed * ts * dt;
  e._rrS += e._rrDir * step;
  if (e.props?.trackLoop === true && length > 0) {
    // Track Loop wraps from the end of the path back to its start instead of turning around.
    e._rrS = ((e._rrS % length) + length) % length;
  } else {
    if (e._rrS >= length) { e._rrS = length; e._rrDir = -1; }
    if (e._rrS <= 0) { e._rrS = 0; e._rrDir = 1; }
  }
  if (motion === 'horizontal') e.x = e._rrOriginX + e._rrS;
  else e.y = e._rrOriginY + e._rrS;
}

// Closed rectangle for a loop saw: its top-left corner is the anchor, traced clockwise, as the Pixel Frog loop track.
function rrLoopPath(ax, ay, cols, rows, ts) {
  const w = cols * ts, h = rows * ts;
  const corners = [{ x: ax, y: ay }, { x: ax + w, y: ay }, { x: ax + w, y: ay + h }, { x: ax, y: ay + h }];
  const segments = [];
  let length = 0;
  for (let i = 0; i < corners.length; i++) {
    const from = corners[i], to = corners[(i + 1) % corners.length];
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    segments.push({ from, to, len, start: length, angle: Math.atan2(to.y - from.y, to.x - from.x) });
    length += len;
  }
  return { segments, length };
}

// Point and heading at distance s along the loop. s wraps, so the blade laps the track.
function rrLoopPointAt(path, s) {
  const L = path.length;
  const d = ((s % L) + L) % L;
  let seg = path.segments[path.segments.length - 1];
  for (const g of path.segments) {
    if (d < g.start + g.len) { seg = g; break; }
  }
  const f = seg.len > 0 ? (d - seg.start) / seg.len : 0;
  return { x: seg.from.x + (seg.to.x - seg.from.x) * f, y: seg.from.y + (seg.to.y - seg.from.y) * f, angle: seg.angle };
}

// Track links spread evenly every 0.5 cells, each turned to its segment.
function rrLoopLinks(path, ts) {
  const count = Math.max(1, Math.round(path.length / (RR_LOOP_LINK_SPACING * ts)));
  const links = [];
  for (let i = 0; i < count; i++) links.push(rrLoopPointAt(path, (i * path.length) / count));
  return links;
}

// Loop saws move at Speed tiles per second round their track, wrapping at each corner.
function rrFollowLoop(game, e, dt) {
  const ts = game.tileSize;
  const loop = e._rrLoop;
  loop.s += e._rrSpeed * ts * dt;
  const p = rrLoopPointAt(loop.path, loop.s);
  e.x = p.x - e.w / 2;
  e.y = p.y - e.h / 2;
}

// Birds fly in the direction they face, ignore gravity and turn at solid walls.
function rrFlyBird(game, e, dt) {
  const ts = game.tileSize;
  const step = e.direction * e._rrSpeed * ts * dt;
  const row = Math.floor((e.y + e.h / 2) / ts);
  const frontCol = Math.floor((e.direction > 0 ? e.x + e.w + step : e.x + step) / ts);
  const outside = frontCol < 0 || frontCol >= game.map.width;
  if (outside || game.isSolid(frontCol, row)) {
    e.direction *= -1;
    e._rrStep = 0;
    return;
  }
  e.x += step;
  e._rrStep = step;
}

// A fireball flies from its placed cell and retires on a solid tile or past its range.
// It waits frequency seconds, then respawns at the placed cell.
function rrUpdateFireball(game, e, dt) {
  const ts = game.tileSize;
  if (e._rrHidden) {
    e._rrRespawn -= dt;
    if (e._rrRespawn <= 0) {
      e._rrHidden = false;
      e.x = e._rrOriginX; e.y = e._rrOriginY; e._rrTravel = 0;
    }
    return;
  }
  const distance = RR_FIREBALL_SPEED * dt;
  e.x += e._rrDx * distance * ts;
  e.y += e._rrDy * distance * ts;
  e._rrTravel += distance;
  const cx = Math.floor((e.x + e.w / 2) / ts);
  const cy = Math.floor((e.y + e.h / 2) / ts);
  const blocked = cx < 0 || cy < 0 || cx >= game.map.width || cy >= game.map.height || game.isSolid(cx, cy);
  if (blocked || e._rrTravel > RR_FIREBALL_RANGE) {
    e._rrHidden = true;
    e._rrRespawn = e._rrFrequency;
  }
}

// Per-frame update for every Rocky Roads hazard. Called from updateEnemies.
function rrUpdateHazard(game, e, dt) {
  e.animTimer = (e.animTimer || 0) + dt;
  e._rrClock += dt;
  if (RR_TORNADO_SUBTYPES.has(e.subtype)) {
    // Dust FX drawn at the funnel base: 8 frames at 12 fps (each sheet has 8).
    e._rrDustTile = RR_TORNADO_DUST[e.subtype] + (Math.floor(e._rrClock * 12) % 8 + 1);
  }
  if (e.subtype === 'rr_flame') {
    e._rrLife -= dt;
    if (e._rrLife <= 0) { e.alive = false; return; }
  } else if (RR_LOOP_SUBTYPES.has(e.subtype)) {
    rrFollowLoop(game, e, dt);
  } else if (e.subtype === 'rr_saw' || e.subtype === 'rr_saw_b' || RR_TORNADO_SUBTYPES.has(e.subtype)) {
    rrFollowPath(game, e, dt);
  } else if (e.subtype.startsWith('rr_bird_')) {
    rrFlyBird(game, e, dt);
  } else if (e.subtype.startsWith('rr_fireball_')) {
    rrUpdateFireball(game, e, dt);
    // A hidden fireball keeps its last tile: the renderer skips it while hidden.
    if (!e._rrHidden) {
      const fireTile = game.resolveEntityTileId(e);
      if (fireTile) e.tileId = fireTile;
    }
    return;
  }
  const tileId = game.resolveEntityTileId(e);
  if (tileId) e.tileId = tileId;
}

// A falling player whose body reaches a bird's back from above lands on it.
// The player's bottom must be within half a cell of the bird's top, with the centre above the bird's middle.
// The rider's feet sit RR_RIDE_LIFT pixels above the bird's midpoint, so the bird covers the lower legs.
function rrRideY(game, e) {
  return e.y + e.h / 2 - RR_RIDE_LIFT;
}

function rrTryRide(game, e, p, hitbox) {
  if (p._rrRide === e) return;
  const bottom = hitbox.y + hitbox.h;
  const falling = (p.vy || 0) >= 0;
  const above = hitbox.y + hitbox.h / 2 < e.y + e.h / 2;
  if (!falling || !above || bottom - e.y > game.tileSize * 0.5) return;
  p.y += rrRideY(game, e) - bottom;
  p.vy = 0;
  p.grounded = true;
  p._rrRide = e;
}

// A rider stays on the bird's back and moves with it. The ride ends on a jump,
// when the player walks off an edge, or when the bird is gone.
function rrCarryRider(game, p) {
  const bird = p._rrRide;
  if (!bird) return;
  const hitbox = getPlayerDamageHitbox(p);
  const overBird = hitbox.x + hitbox.w > bird.x && hitbox.x < bird.x + bird.w;
  if (!bird.alive || bird._rrHidden || !overBird || (p.vy || 0) < 0) {
    p._rrRide = null;
    return;
  }
  p.x += bird._rrStep || 0;
  p.y += rrRideY(game, bird) - (hitbox.y + hitbox.h);
  p.vy = 0;
  p.grounded = true;
}

// Contact damage for a hazard touching the player. Quicksand and tornado
// are zones, handled by rrPlayerZones, so they never hurt here.
function rrCollide(game, e, p) {
  if (e._rrHidden || RR_ZONE_SUBTYPES.has(e.subtype)) return;
  if (K16_LIQUID_SUBTYPES.has(e.subtype) && !K16_LIQUID_HURTS.has(e.subtype)) return;
  const hitbox = getPlayerDamageHitbox(p);
  if (!rectsOverlap(hitbox, e)) return;
  if (e.subtype.startsWith('rr_bird_')) {
    // The beak side hurts at any height. Any other contact is a landing on the back, which rides the bird.
    const playerCenter = p.x + p.w / 2;
    const birdCenter = e.x + e.w / 2;
    if ((playerCenter - birdCenter) * e.direction > 0) { game.hurtPlayer('flyer'); return; }
    rrTryRide(game, e, p, hitbox);
    return;
  }
  if (e.subtype === 'rr_fireball_up' || e.subtype === 'rr_fireball_down' ||
      e.subtype === 'rr_fireball_left' || e.subtype === 'rr_fireball_right') {
    game.hurtPlayer('flyer');
    return;
  }
  game.hurtPlayer('hazard');
}

// Post-physics effects on the player: quicksand sinks and slows, tornados lift.
// Sets p._rrSlow, which updatePlayer reads for walk speed on the next frame.
// While the funnel lifts the player, the player spins. The renderer turns and circles the sprite
// (p._rrSpin is the angle); the spin stops on a jump or once the player leaves the funnel.
function rrUpdateSpin(p, dt, active) {
  p._rrSpinOn = !!active;
  if (!active) p._rrAtTop = false;
  p._rrSpin = active ? ((p._rrSpin || 0) + Math.PI * 2 * RR_SPIN_HZ * dt) % (Math.PI * 2) : 0;
}

function rrPlayerZones(game, p, dt) {
  const ts = game.tileSize;
  p._rrSlow = 1;
  rrCarryRider(game, p);
  const jumpHeld = game.isKeyDown('jump');
  const jumpEdge = jumpHeld && !p._rrJumpHeld;
  p._rrJumpHeld = jumpHeld;
  p._rrEscape = Math.max(0, (p._rrEscape || 0) - dt);
  if (jumpEdge) p._rrEscape = RR_TORNADO_ESCAPE;

  let quicksand = null;
  let tornado = null;
  for (const e of game.enemies) {
    if (!e.alive || e._rrHidden || !RR_ZONE_SUBTYPES.has(e.subtype)) continue;
    if (!rectsOverlap(p, e)) continue;
    if (RR_TORNADO_SUBTYPES.has(e.subtype)) tornado = e;
    else quicksand = e;
  }
  rrUpdateSpin(p, dt, !!tornado && p._rrEscape <= 0);

  if (tornado) {
    if (jumpEdge) {
      // A jump in the funnel launches the player upward; the funnel does not lift them for RR_TORNADO_ESCAPE.
      const cfg = game.characterConfigs?.[game._getEntityPrefix?.(p)] || game.characterConfigs?.default || {};
      const jumpForce = Number(cfg.jumpForce) || -420;
      p.vy = jumpForce * (game.physicsScale || 1);
      p.grounded = false;
    }
    if (p._rrEscape <= 0) {
      p.grounded = false;
      p.vy = 0;
      if (p.y <= tornado.y) {
        // At the top the player holds the top edge and sweeps left to right across the funnel's width.
        // The position is set outright each frame, so nothing pushes against it and it does not jitter.
        p._rrTopT = (p._rrTopT || 0) + dt;
        const span = Math.max(0, tornado.w - p.w);
        p.y = tornado.y;
        p.x = tornado.x + span / 2 + Math.sin(p._rrTopT * Math.PI * 2 * RR_TORNADO_TOP_HZ) * span / 2;
        p._rrAtTop = true;
      } else {
        const sway = Math.sin(tornado._rrClock * Math.PI * 2 * RR_TORNADO_SWAY_HZ);
        p.x += sway * RR_TORNADO_DRIFT * ts * dt;
        p.y = Math.max(tornado.y, p.y - RR_TORNADO_LIFT * ts * dt);
        p._rrAtTop = false;
        p._rrTopT = 0;
      }
    } else {
      p._rrAtTop = false;
      p._rrTopT = 0;
    }
    return;
  }

  if (quicksand) {
    p._rrSlow = RR_QUICKSAND_SLOW;
    if (jumpEdge) {
      // A jump in quicksand always works, even when the player is not grounded.
      const cfg = game.characterConfigs?.[game._getEntityPrefix(p)] || game.characterConfigs?.default || {};
      const jumpForce = Number(cfg.jumpForce) || -420;
      p.vy = Math.min(p.vy, jumpForce * game.physicsScale * RR_QUICKSAND_JUMP);
    }
    if (p.vy >= 0) {
      const bottom = quicksand.y + quicksand.h - p.h;
      if (p.y < bottom) p.y = Math.min(bottom, p.y + RR_QUICKSAND_SINK * ts * dt);
      else p.y = bottom;
      p.vy = 0;
    }
  }
}

// A fire slime drops a flame every RR_FLAME_SPACING cells it walks.
function rrFireSlimeTrail(game, e) {
  if (!e.alive || e._dying) return;
  const ts = game.tileSize;
  if (e._rrTrailX === undefined) { e._rrTrailX = e.x; e._rrTrailDist = 0; return; }
  e._rrTrailDist += Math.abs(e.x - e._rrTrailX);
  e._rrTrailX = e.x;
  const spacing = RR_FLAME_SPACING * ts;
  while (e._rrTrailDist >= spacing) {
    e._rrTrailDist -= spacing;
    rrSpawnFlame(game, e.x, e.y + e.h - ts);
  }
}

// A dying fire slime leaves one flame on the ground in front of it. It never burns out:
// it stays in the level as an obstacle.
function rrFireSlimeDeath(game, e) {
  const ts = game.tileSize;
  const x = e.direction > 0 ? e.x + e.w : e.x - ts;
  rrSpawnFlame(game, x, e.y + e.h - ts, Infinity);
}

// life is the seconds the flame burns; Infinity keeps it for good.
function rrSpawnFlame(game, x, y, life = RR_FLAME_LIFETIME) {
  const ts = game.tileSize;
  const tileId = 'Rocky-Roads-Flame-Amigaish-Frame-1';
  game.enemies.push({
    type: 'obstacle', subtype: 'rr_flame', x, y, w: ts, h: ts,
    alive: true, isHazard: true, direction: 1, state: 'idle', timer: 0,
    vx: 0, vy: 0, grounded: false, hit: false, _hitsLeft: 1,
    tileId, baseTileId: tileId, rotation: 0, animTimer: 0,
    props: { animationPrefix: 'rocky_roads_flame' },
    _rrLife: life, _rrClock: 0, _rrS: 0, _rrDir: 1,
    _rrOriginX: x, _rrOriginY: y, _rrHidden: false
  });
}
