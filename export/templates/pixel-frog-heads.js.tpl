// Pixel Frog moving heads (PR34.18f Spike Head, PR34.18g Rock Head). Pure helpers shared by the
// engine and tests/pixel-frog-spike-head.mjs and tests/pixel-frog-rock-head.mjs. Upstream (Ray706 game.js)
// positions and speeds are in tiles, so a Spike Head at speed 0.35 runs at 0.35 × 50 = 17.5 tiles/s.

const PF_HEAD_SHEET = 'pixel-frog-pixel-adventure-traps:pfpa:';
const PF_HEAD_ACCEL = 50; // upstream: motionSpeed += 50 × dt, capped at speed × 50 (tiles/s, tiles/s²)

// Frame names for a head sprite set: idle (1 frame), blink (4), and four hit sets (4 each).
function pixelFrogHeadFrameSet(name, size) {
  const base = PF_HEAD_SHEET + 'traps-' + name + '-';
  return {
    idle: base + 'idle:frame-01',
    blink: Array.from({ length: 4 }, (_, i) => base + 'blink-' + size + ':frame-0' + (i + 1)),
    hit: (side) => Array.from({ length: 4 }, (_, i) => base + side + '-hit-' + size + ':frame-0' + (i + 1))
  };
}

// Shared route tuning. Timing values not given upstream (blink, hit length, top tolerance) are ours.
const PF_SPIKE_HEAD = {
  kind: 'spike',
  defaultSpeed: 0.35,
  sizeTiles: { w: 2.68, h: 2.66 },
  drawTiles: 2.625,
  waitSeconds: 1,
  hitSeconds: 0.4,
  blinkEverySeconds: 3,
  blinkSeconds: 0.4,
  // The solid box stops a rider flush against it, so contact is tested with the rider widened by this margin.
  touchMarginTiles: 0.03, // the box is 0.0275 tile wider than the drawn square: tolerance for flush contact
  frames: pixelFrogHeadFrameSet('spike-head', '54x52')
};

const PF_ROCK_HEAD = {
  kind: 'rock',
  defaultSpeed: 0.4,
  sizeTiles: { w: 2, h: 2 },
  drawTiles: 2.625,
  waitSeconds: 1,
  shakeSeconds: 0.16,    // camera shake when blocked
  hitSeconds: 0.4,
  blinkEverySeconds: 3,
  blinkSeconds: 0.4,
  topToleranceTiles: 0.25, // a rider whose feet are within this of the top stands on it
  hitToleranceTiles: 0.045, // upstream rockHeadHitsPlayer tolerance
  crushMarginTiles: 0.25, // a rider this close to the block's footprint, below its top, is squeezed
  frames: pixelFrogHeadFrameSet('rock-head', '42x42')
};

function isPixelFrogSpikeHead(entity) {
  return entity?.subtype === 'pf_spike_head';
}

function isPixelFrogRockHead(entity) {
  return entity?.subtype === 'pf_rock_head';
}

function isPixelFrogRouteHead(entity) {
  return isPixelFrogSpikeHead(entity) || isPixelFrogRockHead(entity);
}

function pixelFrogHeadKind(entity) {
  if (isPixelFrogSpikeHead(entity)) return PF_SPIKE_HEAD;
  if (isPixelFrogRockHead(entity)) return PF_ROCK_HEAD;
  return null;
}

function pixelFrogHeadSize(kind, tileSize) {
  return { w: kind.sizeTiles.w * tileSize, h: kind.sizeTiles.h * tileSize };
}

// Cardinal steps in screen coordinates (y grows downwards).
const PF_HEAD_STEPS = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] };

// Route state. direction is one of left, right, up, down (default right). speed is in upstream units.
// movement (Rock Head only): linear reverses when blocked; clockwise and counter turn 90 degrees instead.
function createPixelFrogHeadState(kind, props) {
  const direction = PF_HEAD_STEPS[props?.direction] ? props.direction : 'right';
  const movement = kind.kind === 'rock' && ['linear', 'clockwise', 'counter'].includes(props?.movement) ? props.movement : 'linear';
  const speed = Number(props?.speed);
  const upstreamSpeed = speed > 0 ? speed : kind.defaultSpeed;
  const [dx, dy] = PF_HEAD_STEPS[direction];
  return {
    kind,
    movement,
    dx,
    dy,
    axis: dx ? 'x' : 'y',
    dir: dx || dy,
    maxSpeed: upstreamSpeed * 50, // tiles/s
    speed: 0,
    waitTimer: 0,
    hitTimer: 0,
    hitSide: null,
    clock: 0
  };
}

// Advances the timers and speed. Returns how far the head travels this step, in tiles.
function stepPixelFrogHead(state, dt) {
  state.clock += dt;
  state.hitTimer = Math.max(0, state.hitTimer - dt);
  if (state.waitTimer > 0) {
    state.waitTimer = Math.max(0, state.waitTimer - dt);
    state.speed = 0;
    return 0;
  }
  state.speed = Math.min(state.maxSpeed, state.speed + PF_HEAD_ACCEL * dt);
  return state.speed * dt;
}

// Movement delta in px for a step of distTiles along the route.
function pixelFrogHeadDelta(state, distTiles, tileSize) {
  return { dx: state.dx * distTiles * tileSize, dy: state.dy * distTiles * tileSize };
}

// The head was stopped by a wall: it reverses, waits, and plays the hit on the side that touched.
// Returns the side name (left, right, top, bottom).
function pixelFrogHeadBlocked(state) {
  const side = state.dx > 0 ? 'right' : state.dx < 0 ? 'left' : state.dy > 0 ? 'bottom' : 'top';
  state.hitSide = side;
  // Clockwise maps (dx, dy) to (-dy, dx): right -> down -> left -> up. Counter is the reverse turn.
  if (state.movement === 'clockwise') [state.dx, state.dy] = [-state.dy, state.dx];
  else if (state.movement === 'counter') [state.dx, state.dy] = [state.dy, -state.dx];
  else [state.dx, state.dy] = [-state.dx, -state.dy];
  state.axis = state.dx ? 'x' : 'y';
  state.dir = state.dx || state.dy;
  state.speed = 0;
  state.waitTimer = state.kind.waitSeconds;
  state.hitTimer = state.kind.hitSeconds;
  return side;
}

function pixelFrogHeadFrameId(state) {
  const { frames, hitSeconds, blinkEverySeconds, blinkSeconds } = state.kind;
  if (state.hitTimer > 0 && state.hitSide) {
    const hit = frames.hit(state.hitSide);
    const elapsed = hitSeconds - state.hitTimer;
    return hit[Math.min(hit.length - 1, Math.floor(elapsed / (hitSeconds / hit.length)))];
  }
  const phase = state.clock % blinkEverySeconds;
  const blinkStart = blinkEverySeconds - blinkSeconds;
  if (phase >= blinkStart) {
    const blink = frames.blink;
    return blink[Math.min(blink.length - 1, Math.floor((phase - blinkStart) / (blinkSeconds / blink.length)))];
  }
  return frames.idle;
}

function pixelFrogHeadRectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// True when the rider's feet are on the head's top face and they overlap horizontally.
function pixelFrogHeadRiderOnTop(head, rider, tileSize) {
  const feet = rider.y + rider.h;
  const tol = PF_ROCK_HEAD.topToleranceTiles * tileSize;
  return rider.vy >= 0 && rider.x + rider.w > head.x + 2 && rider.x < head.x + head.w - 2 &&
    feet >= head.y - 1.5 && feet <= head.y + tol;
}

// Carries a rider standing on a head by dx and sets them on its top face.
function pixelFrogHeadCarryRider(head, rider, dx) {
  rider.x += dx;
  rider.y = head.y - rider.h;
  rider.vy = 0;
  rider.grounded = true;
  return rider;
}

// Opaque-pixel masks (alpha > 0) of every Spike Head frame, read from the traps atlas. Each frame is 54 x 52
// sprite pixels; each row is 14 hex digits (56 bits, MSB first, the last 2 bits unused).
const PF_SPIKE_HEAD_MASK_W = 54;
const PF_SPIKE_HEAD_MASKS = {
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-blink-54x52:frame-01': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00001010100000', '00003838380000', '00003838380000', '00007c7c7c0000', '00007c7c7c0000', '0000fefefe0000', '0000fefefe0000', '0003ffffff8000', '0007ffffffc000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '0007ffffffc000', '0003ffffff8000', '0000fefefe0000', '0000fefefe0000', '00007c7c7c0000', '00007c7c7c0000', '00003838380000', '00003838380000', '00001010100000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-blink-54x52:frame-02': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00001010100000', '00003838380000', '00003838380000', '00007c7c7c0000', '00007c7c7c0000', '0000fefefe0000', '0000fefefe0000', '0003ffffff8000', '0007ffffffc000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '0007ffffffc000', '0003ffffff8000', '0000fefefe0000', '0000fefefe0000', '00007c7c7c0000', '00007c7c7c0000', '00003838380000', '00003838380000', '00001010100000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-blink-54x52:frame-03': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00001010100000', '00003838380000', '00003838380000', '00007c7c7c0000', '00007c7c7c0000', '0000fefefe0000', '0000fefefe0000', '0003ffffff8000', '0007ffffffc000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '0007ffffffc000', '0003ffffff8000', '0000fefefe0000', '0000fefefe0000', '00007c7c7c0000', '00007c7c7c0000', '00003838380000', '00003838380000', '00001010100000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-blink-54x52:frame-04': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00001010100000', '00003838380000', '00003838380000', '00007c7c7c0000', '00007c7c7c0000', '0000fefefe0000', '0000fefefe0000', '0003ffffff8000', '0007ffffffc000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '0007ffffffc000', '0003ffffff8000', '0000fefefe0000', '0000fefefe0000', '00007c7c7c0000', '00007c7c7c0000', '00003838380000', '00003838380000', '00001010100000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-bottom-hit-54x52:frame-01': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00020010008000', '0007003801c000', '0007003801c000', '000f807c03e000', '000f807c03e000', '001fc0fe07f000', '001fc0fe07f000', '007ffffffffc00', '00fffffffffe00', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '00fffffffffe00', '00fffffffffe00', '007ffffffffc00', '001fc0fe07f000', '001fc0fe07f000', '000f807c03e000', '000f807c03e000', '0007003801c000', '0007003801c000', '00020010008000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-bottom-hit-54x52:frame-02': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00020010008000', '0007003801c000', '0007003801c000', '000f807c03e000', '000f807c03e000', '001fc0fe07f000', '001fc0fe07f000', '007ffffffffc00', '00fffffffffe00', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '00fffffffffe00', '00fffffffffe00', '007ffffffffc00', '001fc0fe07f000', '001fc0fe07f000', '000f807c03e000', '000f807c03e000', '0007003801c000', '0007003801c000', '00020010008000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-bottom-hit-54x52:frame-03': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00008010020000', '0001c038070000', '0001c038070000', '0003e07c0f8000', '0003e07c0f8000', '0007f0fe1fc000', '0007f0fe1fc000', '001ffffffff000', '003ffffffff800', '00fffffffffe00', '03ffffffffff80', '0fffffffffffe0', '1ffffffffffff0', '0fffffffffffe0', '03ffffffffff80', '00fffffffffe00', '00fffffffffe00', '03ffffffffff80', '0fffffffffffe0', '1ffffffffffff0', '0fffffffffffe0', '03ffffffffff80', '00fffffffffe00', '00fffffffffe00', '03ffffffffff80', '0fffffffffffe0', '1ffffffffffff0', '0fffffffffffe0', '03ffffffffff80', '00fffffffffe00', '003ffffffff800', '003ffffffff800', '001ffffffff000', '0007f0fe1fc000', '0007f0fe1fc000', '0003e07c0f8000', '0003e07c0f8000', '0001c038070000', '0001c038070000', '00008010020000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-bottom-hit-54x52:frame-04': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00002010080000', '000070381c0000', '000070381c0000', '0000f87c3e0000', '0000f87c3e0000', '0001fcfe7f0000', '0001fcfe7f0000', '0007ffffffc000', '000fffffffe000', '003ffffffff800', '00fffffffffe00', '03ffffffffff80', '07ffffffffffc0', '03ffffffffff80', '00fffffffffe00', '003ffffffff800', '000fffffffe000', '003ffffffff800', '00fffffffffe00', '03ffffffffff80', '07ffffffffffc0', '03ffffffffff80', '00fffffffffe00', '003ffffffff800', '000fffffffe000', '003ffffffff800', '00fffffffffe00', '03ffffffffff80', '07ffffffffffc0', '03ffffffffff80', '00fffffffffe00', '003ffffffff800', '000fffffffe000', '000fffffffe000', '0007ffffffc000', '0001fcfe7f0000', '0001fcfe7f0000', '0000f87c3e0000', '0000f87c3e0000', '000070381c0000', '000070381c0000', '00002010080000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-idle:frame-01': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00001010100000', '00003838380000', '00003838380000', '00007c7c7c0000', '00007c7c7c0000', '0000fefefe0000', '0000fefefe0000', '0003ffffff8000', '0007ffffffc000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '001ffffffff000', '007ffffffffc00', '01ffffffffff00', '03ffffffffff80', '01ffffffffff00', '007ffffffffc00', '001ffffffff000', '0007ffffffc000', '0007ffffffc000', '0003ffffff8000', '0000fefefe0000', '0000fefefe0000', '00007c7c7c0000', '00007c7c7c0000', '00003838380000', '00003838380000', '00001010100000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-left-hit-54x52:frame-01': ['00000000000000', '00001041000000', '000038e3800000', '000038e3800000', '00007df7c00000', '00007df7c00000', '0000ffffe00000', '0000ffffe00000', '0003fffff00000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '001ffffffe0000', '007fffffff8000', '01ffffffffe000', '03fffffffff000', '01ffffffffe000', '007fffffff8000', '001ffffffe0000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '001ffffffe0000', '007fffffff8000', '01ffffffffe000', '03fffffffff000', '01ffffffffe000', '007fffffff8000', '001ffffffe0000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '001ffffffe0000', '007fffffff8000', '01ffffffffe000', '03fffffffff000', '01ffffffffe000', '007fffffff8000', '001ffffffe0000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '0003fffff00000', '0000ffffe00000', '0000ffffe00000', '00007df7c00000', '00007df7c00000', '000038e3800000', '000038e3800000', '00001041000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-left-hit-54x52:frame-02': ['00000000000000', '00001041000000', '000038e3800000', '000038e3800000', '00007df7c00000', '00007df7c00000', '0000ffffe00000', '0000ffffe00000', '0003fffff00000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '001ffffffe0000', '007fffffff8000', '01ffffffffe000', '03fffffffff000', '01ffffffffe000', '007fffffff8000', '001ffffffe0000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '001ffffffe0000', '007fffffff8000', '01ffffffffe000', '03fffffffff000', '01ffffffffe000', '007fffffff8000', '001ffffffe0000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '001ffffffe0000', '007fffffff8000', '01ffffffffe000', '03fffffffff000', '01ffffffffe000', '007fffffff8000', '001ffffffe0000', '0007fffff80000', '0007fffff80000', '0007fffff80000', '0003fffff00000', '0000ffffe00000', '0000ffffe00000', '00007df7c00000', '00007df7c00000', '000038e3800000', '000038e3800000', '00001041000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-left-hit-54x52:frame-03': ['00000000000000', '00000000000000', '00000000000000', '00001020400000', '00003870e00000', '00003870e00000', '00007cf9f00000', '00007cf9f00000', '0000fffff80000', '0000fffff80000', '0003fffffc0000', '0007fffffe0000', '0007fffffe0000', '001fffffff8000', '007fffffffe000', '01fffffffff800', '03fffffffffc00', '01fffffffff800', '007fffffffe000', '001fffffff8000', '0007fffffe0000', '0007fffffe0000', '0007fffffe0000', '001fffffff8000', '007fffffffe000', '01fffffffff800', '03fffffffffc00', '01fffffffff800', '007fffffffe000', '001fffffff8000', '0007fffffe0000', '0007fffffe0000', '0007fffffe0000', '001fffffff8000', '007fffffffe000', '01fffffffff800', '03fffffffffc00', '01fffffffff800', '007fffffffe000', '001fffffff8000', '0007fffffe0000', '0007fffffe0000', '0003fffffc0000', '0000fffff80000', '0000fffff80000', '00007cf9f00000', '00007cf9f00000', '00003870e00000', '00003870e00000', '00001020400000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-left-hit-54x52:frame-04': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00001010100000', '00003838380000', '00003838380000', '00007c7c7c0000', '00007c7c7c0000', '0000fefefe0000', '0000fefefe0000', '0003ffffff0000', '0007ffffff8000', '0007ffffff8000', '001fffffffe000', '007ffffffff800', '01fffffffffe00', '03ffffffffff00', '01fffffffffe00', '007ffffffff800', '001fffffffe000', '0007ffffff8000', '0007ffffff8000', '001fffffffe000', '007ffffffff800', '01fffffffffe00', '03ffffffffff00', '01fffffffffe00', '007ffffffff800', '001fffffffe000', '0007ffffff8000', '0007ffffff8000', '001fffffffe000', '007ffffffff800', '01fffffffffe00', '03ffffffffff00', '01fffffffffe00', '007ffffffff800', '001fffffffe000', '0007ffffff8000', '0007ffffff8000', '0003ffffff0000', '0000fefefe0000', '0000fefefe0000', '00007c7c7c0000', '00007c7c7c0000', '00003838380000', '00003838380000', '00001010100000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-right-hit-54x52:frame-01': ['00000000000000', '00000082080000', '000001c71c0000', '000001c71c0000', '000003efbe0000', '000003efbe0000', '000007ffff0000', '000007ffff0000', '00001fffff8000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '0000fffffff000', '0003fffffffc00', '000fffffffff00', '001fffffffff80', '000fffffffff00', '0003fffffffc00', '0000fffffff000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '0000fffffff000', '0003fffffffc00', '000fffffffff00', '001fffffffff80', '000fffffffff00', '0003fffffffc00', '0000fffffff000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '0000fffffff000', '0003fffffffc00', '000fffffffff00', '001fffffffff80', '000fffffffff00', '0003fffffffc00', '0000fffffff000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '00001fffff8000', '000007ffff0000', '000007ffff0000', '000003efbe0000', '000003efbe0000', '000001c71c0000', '000001c71c0000', '00000082080000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-right-hit-54x52:frame-02': ['00000000000000', '00000082080000', '000001c71c0000', '000001c71c0000', '000003efbe0000', '000003efbe0000', '000007ffff0000', '000007ffff0000', '00001fffff8000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '0000fffffff000', '0003fffffffc00', '000fffffffff00', '001fffffffff80', '000fffffffff00', '0003fffffffc00', '0000fffffff000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '0000fffffff000', '0003fffffffc00', '000fffffffff00', '001fffffffff80', '000fffffffff00', '0003fffffffc00', '0000fffffff000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '0000fffffff000', '0003fffffffc00', '000fffffffff00', '001fffffffff80', '000fffffffff00', '0003fffffffc00', '0000fffffff000', '00003fffffc000', '00003fffffc000', '00003fffffc000', '00001fffff8000', '000007ffff0000', '000007ffff0000', '000003efbe0000', '000003efbe0000', '000001c71c0000', '000001c71c0000', '00000082080000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-right-hit-54x52:frame-03': ['00000000000000', '00000000000000', '00000000000000', '00000204080000', '0000070e1c0000', '0000070e1c0000', '00000f9f3e0000', '00000f9f3e0000', '00001fffff0000', '00001fffff0000', '00007fffff8000', '0000ffffffc000', '0000ffffffc000', '0003fffffff000', '000ffffffffc00', '003fffffffff00', '007fffffffff80', '003fffffffff00', '000ffffffffc00', '0003fffffff000', '0000ffffffc000', '0000ffffffc000', '0000ffffffc000', '0003fffffff000', '000ffffffffc00', '003fffffffff00', '007fffffffff80', '003fffffffff00', '000ffffffffc00', '0003fffffff000', '0000ffffffc000', '0000ffffffc000', '0000ffffffc000', '0003fffffff000', '000ffffffffc00', '003fffffffff00', '007fffffffff80', '003fffffffff00', '000ffffffffc00', '0003fffffff000', '0000ffffffc000', '0000ffffffc000', '00007fffff8000', '00001fffff0000', '00001fffff0000', '00000f9f3e0000', '00000f9f3e0000', '0000070e1c0000', '0000070e1c0000', '00000204080000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-right-hit-54x52:frame-04': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000808080000', '00001c1c1c0000', '00001c1c1c0000', '00003e3e3e0000', '00003e3e3e0000', '00007f7f7f0000', '00007f7f7f0000', '0001ffffff8000', '0003ffffffc000', '0003ffffffc000', '000ffffffff000', '003ffffffffc00', '00ffffffffff00', '01ffffffffff80', '00ffffffffff00', '003ffffffffc00', '000ffffffff000', '0003ffffffc000', '0003ffffffc000', '000ffffffff000', '003ffffffffc00', '00ffffffffff00', '01ffffffffff80', '00ffffffffff00', '003ffffffffc00', '000ffffffff000', '0003ffffffc000', '0003ffffffc000', '000ffffffff000', '003ffffffffc00', '00ffffffffff00', '01ffffffffff80', '7fffffffffff00', '7f7ffffffffc00', '3e3ffffffffc00', '3e3ffffffffe00', '1c1ffffffffc00', '1c1dfffffff000', '08087f7fffc000', '00007f7f7f0000', '00003e3e3ec000', '00003e3e3ef000', '00001c1cfcfc00', '00001c1ffcfe00', '0000080ff8fc00', '00000003f0f000', '00000000f0c000', '00000000300000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-top-hit-54x52:frame-01': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00020010008000', '0007003801c000', '0007003801c000', '000f807c03e000', '000f807c03e000', '001fc0fe07f000', '001fc0fe07f000', '007ffffffffc00', '00fffffffffe00', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '00fffffffffe00', '00fffffffffe00', '007ffffffffc00', '001fc0fe07f000', '001fc0fe07f000', '000f807c03e000', '000f807c03e000', '0007003801c000', '0007003801c000', '00020010008000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-top-hit-54x52:frame-02': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00020010008000', '0007003801c000', '0007003801c000', '000f807c03e000', '000f807c03e000', '001fc0fe07f000', '001fc0fe07f000', '007ffffffffc00', '00fffffffffe00', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '0fffffffffffe0', '3ffffffffffff8', '7ffffffffffffc', '3ffffffffffff8', '0fffffffffffe0', '03ffffffffff80', '00fffffffffe00', '00fffffffffe00', '007ffffffffc00', '001fc0fe07f000', '001fc0fe07f000', '000f807c03e000', '000f807c03e000', '0007003801c000', '0007003801c000', '00020010008000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-top-hit-54x52:frame-03': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00008010020000', '0001c038070000', '0001c038070000', '0003e07c0f8000', '0003e07c0f8000', '0007f0fe1fc000', '0007f0fe1fc000', '001ffffffff000', '003ffffffff800', '00fffffffffe00', '03ffffffffff80', '0fffffffffffe0', '1ffffffffffff0', '0fffffffffffe0', '03ffffffffff80', '00fffffffffe00', '00fffffffffe00', '03ffffffffff80', '0fffffffffffe0', '1ffffffffffff0', '0fffffffffffe0', '03ffffffffff80', '00fffffffffe00', '00fffffffffe00', '03ffffffffff80', '0fffffffffffe0', '1ffffffffffff0', '0fffffffffffe0', '03ffffffffff80', '00fffffffffe00', '003ffffffff800', '003ffffffff800', '001ffffffff000', '0007f0fe1fc000', '0007f0fe1fc000', '0003e07c0f8000', '0003e07c0f8000', '0001c038070000', '0001c038070000', '00008010020000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000'],
  'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-top-hit-54x52:frame-04': ['00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00002010080000', '000070381c0000', '000070381c0000', '0000f87c3e0000', '0000f87c3e0000', '0001fcfe7f0000', '0001fcfe7f0000', '0007ffffffc000', '000fffffffe000', '003ffffffff800', '00fffffffffe00', '03ffffffffff80', '07ffffffffffc0', '03ffffffffff80', '00fffffffffe00', '003ffffffff800', '000fffffffe000', '003ffffffff800', '00fffffffffe00', '03ffffffffff80', '07ffffffffffc0', '03ffffffffff80', '00fffffffffe00', '003ffffffff800', '000fffffffe000', '003ffffffff800', '00fffffffffe00', '03ffffffffff80', '07ffffffffffc0', '03ffffffffff80', '00fffffffffe00', '003ffffffff800', '000fffffffe000', '000fffffffe000', '0007ffffffc000', '0001fcfe7f0000', '0001fcfe7f0000', '0000f87c3e0000', '0000f87c3e0000', '000070381c0000', '000070381c0000', '00002010080000', '00000000000000', '00000000000000', '00000000000000', '00000000000000', '00000000000000']
};

// Spikes hurt only when the rider's box touches an opaque pixel of the head's current frame, so the empty
// space around the spikes is safe. A rider standing on the top face is not hurt, so a top-down crush does not hurt.
const PF_SPIKE_HEAD_MASK_RUNS = {};

// Runs of opaque columns per sprite row, as [[c0, c1), ...] for each row. Cached per frame.
function pixelFrogSpikeHeadRuns(frameId) {
  if (PF_SPIKE_HEAD_MASK_RUNS[frameId]) return PF_SPIKE_HEAD_MASK_RUNS[frameId];
  const hex = PF_SPIKE_HEAD_MASKS[frameId];
  if (!hex) return null;
  const rows = hex.map((row) => {
    const runs = [];
    let start = -1;
    for (let c = 0; c <= PF_SPIKE_HEAD_MASK_W; c++) {
      const on = c < PF_SPIKE_HEAD_MASK_W && ((parseInt(row[c >> 2], 16) >> (3 - (c & 3))) & 1) === 1;
      if (on && start < 0) start = c;
      if (!on && start >= 0) { runs.push([start, c]); start = -1; }
    }
    return runs;
  });
  PF_SPIKE_HEAD_MASK_RUNS[frameId] = rows;
  return rows;
}

function pixelFrogSpikeHeadHurts(head, rider, tileSize, frameId) {
  if (!rider) return false;
  const m = PF_SPIKE_HEAD.touchMarginTiles * tileSize;
  const touch = { x: rider.x - m, y: rider.y - m, w: rider.w + 2 * m, h: rider.h + 2 * m };
  const rows = pixelFrogSpikeHeadRuns(frameId || PF_SPIKE_HEAD.frames.idle);
  if (!rows) return false;
  // The frame is drawn centred in a square of drawTiles (pixelFrogDrawRect), so one sprite pixel is sx by sy.
  const s = PF_SPIKE_HEAD.drawTiles * tileSize;
  const left = head.x + (head.w - s) / 2, top = head.y + (head.h - s) / 2;
  const sx = s / PF_SPIKE_HEAD_MASK_W, sy = s / rows.length;
  let touching = false;
  for (let r = 0; r < rows.length && !touching; r++) {
    const y0 = top + r * sy, y1 = y0 + sy;
    if (y1 <= touch.y || y0 >= touch.y + touch.h) continue;
    for (const [c0, c1] of rows[r]) {
      const x0 = left + c0 * sx, x1 = left + c1 * sx;
      if (x1 > touch.x && x0 < touch.x + touch.w) { touching = true; break; }
    }
  }
  return touching;
}

// A moving Rock Head hurts a rider its leading face sweeps into, in the direction it moves (upstream
// rockHeadHitsPlayer). A rider on its top face, or carried by it (riding), is never hit. `from` and `next` are the
// head's boxes before and after the step, `delta` the step in px.
function pixelFrogRockHeadHits(from, next, rider, delta, tileSize, riding) {
  if (!rider || riding || pixelFrogHeadRiderOnTop(from, rider, tileSize)) return false;
  const t = PF_ROCK_HEAD.hitToleranceTiles * tileSize;
  const overlapY = rider.y + rider.h > from.y + t && rider.y < from.y + from.h - t;
  const overlapX = rider.x + rider.w > from.x + t && rider.x < from.x + from.w - t;
  if (delta.dx > 0) {
    const a = from.x + from.w, b = next.x + next.w;
    return overlapY && rider.x >= a - t && rider.x <= b + t && rider.x + rider.w > a + t;
  }
  if (delta.dx < 0) {
    const a = from.x, b = next.x;
    return overlapY && rider.x + rider.w <= a + t && rider.x + rider.w >= b - t && rider.x < a - t;
  }
  if (delta.dy > 0) {
    const a = from.y + from.h, b = next.y + next.h;
    return overlapX && rider.y >= a - t && rider.y <= b + t && rider.y + rider.h > a + t;
  }
  if (delta.dy < 0) {
    const a = from.y, b = next.y;
    return overlapX && rider.y + rider.h <= a + t && rider.y + rider.h >= b - t && rider.y < a - t;
  }
  return false;
}

// A blocked Rock Head crushes a rider caught between it and a wall: the rider overlaps its footprint (widened by a
// margin), is not standing on top, and sits on the side it was moving toward. Call only when blocked.
function pixelFrogRockHeadCrushes(head, rider, delta, tileSize, riding) {
  if (!rider || riding) return false;
  const m = PF_ROCK_HEAD.crushMarginTiles * tileSize;
  const wide = { x: head.x - m, y: head.y - m, w: head.w + 2 * m, h: head.h + 2 * m };
  if (!pixelFrogHeadRectsOverlap(wide, rider)) return false;
  if (rider.y + rider.h <= head.y + PF_ROCK_HEAD.topToleranceTiles * tileSize) return false;
  if (delta.dx) {
    const side = rider.x + rider.w / 2 - (head.x + head.w / 2);
    return delta.dx > 0 ? side >= 0 : side <= 0;
  }
  const side = rider.y + rider.h / 2 - (head.y + head.h / 2);
  return delta.dy > 0 ? side >= 0 : side <= 0;
}
