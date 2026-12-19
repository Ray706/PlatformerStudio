// Pixel Frog platforms (PR34.22). Pure helpers, loaded before engine.js.tpl so
// they can be tested in Node. Each platform is its own entity kind:
// pf_platform_oscillate (brown or grey, set by props.style) and pf_platform_falling.
// Timings are in tiles and seconds; the engine converts tiles to pixels.

const PF_PLATFORM_SUBTYPES = new Set(['pf_platform_oscillate', 'pf_platform_falling']);
const PF_PLATFORM_DUST_TILE_ID = 'pixel-frog-pixel-adventure-other:pfpa:other-dust-particle:frame-01';
const PF_PLATFORM_OSCILLATE_FPS = 8;
const PF_PLATFORM_FALL_FPS = 8;
const PF_PLATFORM_FALL = { standDelay: 0.5, gravityTiles: 38, startVyTiles: -1, removeBelowTiles: 6 };
const PF_PLATFORM_DUST_INTERVAL = 0.22;
// Seconds a fallen platform waits before reappearing at its spawn cell (props.respawn).
const PF_PLATFORM_RESPAWN_DELAY = 2;
// Dust puff from Ray706 Pixel-Adventure src/game.js (falling platform): spawned at
// centre + 0.18 tiles up, spread 1.1 tiles across, moving down at 4.2 tiles/s with
// gravity 0.25 tiles/s^2, fading over 0.9 s, drawn at 0.24 tiles.
const PF_PLATFORM_DUST_PARTICLE = { yOffset: 0.18, originX: 1.1, originY: 0.2, startLowerTiles: 0.5, vy: -4.2, spreadVy: 2, spreadVx: 0.8, gravity: 0.25, life: 0.9, sizeTiles: 0.24 };

function isPixelFrogPlatform(entity) {
  return PF_PLATFORM_SUBTYPES.has(String(entity?.subtype || ''));
}

// Sprite size in pixels for a tile size: the sheets are 32 px wide at 16 px per tile.
function pixelFrogPlatformSize(subtype, tileSize) {
  return {
    w: tileSize * 2,
    h: tileSize * (subtype === 'pf_platform_falling' ? 10 : 8) / 16
  };
}

// Frame tile IDs for a platform kind. Oscillating platforms have 8 "on" frames
// in brown or grey. Falling platforms have 4 "on" frames plus one "off" frame.
function pixelFrogPlatformFrameIds(subtype, style) {
  const sheet = 'pixel-frog-pixel-adventure-traps:pfpa:';
  const frames = [];
  if (subtype === 'pf_platform_falling') {
    for (let i = 1; i <= 4; i++) frames.push(`${sheet}traps-falling-platforms-on-32x10:frame-0${i}`);
    frames.push(`${sheet}traps-falling-platforms-off:frame-01`);
    return frames;
  }
  const color = style === 'grey' ? 'grey' : 'brown';
  for (let i = 1; i <= 8; i++) frames.push(`${sheet}traps-platforms-${color}-on-32x8:frame-0${i}`);
  return frames;
}

// Position along the oscillation path as a 0..1 fraction. The platform moves from
// A to B at speedTiles, waits waitSeconds at B, moves back, and waits at A.
// Mirror the path at the current time: a blocked platform keeps its spot and
// runs the same path the other way, so the next step moves it back.
function pixelFrogReverseTime(t, rangeTiles, speedTiles, waitSeconds) {
  const range = Math.max(1, Number(rangeTiles) || 4);
  const speed = Math.max(0.1, Number(speedTiles) || 5);
  const wait = Math.max(0, Number(waitSeconds) || 0);
  const travel = range / speed;
  const cycle = 2 * (travel + wait);
  const u = ((t % cycle) + cycle) % cycle;
  return t + 2 * travel + wait - 2 * u;
}

function pixelFrogOscillateFraction(rangeTiles, speedTiles, waitSeconds, t) {
  const range = Math.max(1, Number(rangeTiles) || 4);
  const speed = Math.max(0.1, Number(speedTiles) || 5);
  const wait = Math.max(0, Number(waitSeconds) || 0);
  const travel = range / speed;
  const cycle = 2 * (travel + wait);
  const u = ((t % cycle) + cycle) % cycle;
  if (u < travel) return u / travel;
  if (u < travel + wait) return 1;
  if (u < 2 * travel + wait) return 1 - (u - travel - wait) / travel;
  return 0;
}

// Oscillating platform frame index (8 fps, looping).
function pixelFrogOscillateFrame(t) {
  return Math.floor(t * PF_PLATFORM_OSCILLATE_FPS) % 8;
}

// Falling platform "on" frame index (8 fps, looping over the 4 on-frames).
function pixelFrogFallingOnFrame(t) {
  return Math.floor(t * PF_PLATFORM_FALL_FPS) % 4;
}

// Creates the runtime state for a falling platform. Positions are in pixels.
function createPixelFrogFallingState(x, y) {
  return { phase: 'on', time: 0, standTimer: 0, vy: 0, y: y, x: x, dustTimer: 0 };
}

// Advances a falling platform by dt seconds. standing is true while the player is on it.
// Returns the number of dust puffs to spawn during this step (only while intact).
// Phases: 'on' -> 'fall' (after 0.5 s of standing) -> 'gone' (6 tiles below the level).
function stepPixelFrogFallingPlatform(state, dt, standing, tileSize, levelHeightPx) {
  let puffs = 0;
  if (state.phase === 'on') {
    state.time += dt;
    if (standing) state.standTimer += dt;
    state.dustTimer += dt;
    while (state.dustTimer >= PF_PLATFORM_DUST_INTERVAL) {
      state.dustTimer -= PF_PLATFORM_DUST_INTERVAL;
      puffs++;
    }
    if (state.standTimer >= PF_PLATFORM_FALL.standDelay) {
      state.phase = 'fall';
      state.vy = PF_PLATFORM_FALL.startVyTiles * tileSize;
    }
    return puffs;
  }
  if (state.phase === 'fall') {
    state.vy += PF_PLATFORM_FALL.gravityTiles * tileSize * dt;
    state.y += state.vy * dt;
    if (state.y > levelHeightPx + PF_PLATFORM_FALL.removeBelowTiles * tileSize) state.phase = 'gone';
  }
  return puffs;
}
