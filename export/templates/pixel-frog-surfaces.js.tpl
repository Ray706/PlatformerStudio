// Pixel Frog sand, mud and ice blocks (Phase 43). Pure helpers, loaded before engine.js.tpl so
// they can be tested in Node. Each block is an entity of props.width x props.height tiles (1-40).
// Surface rules follow Ray706 Pixel-Adventure src/game.js (MIT); the art is Pixel Frog (CC0).

const PF_SURFACE_SUBTYPES = new Set(['pf_sand', 'pf_mud', 'pf_ice']);
const PF_SURFACE_TILE_IDS = {
  pf_sand: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:sand',
  pf_mud: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:mud',
  pf_ice: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:ice'
};
const PF_SURFACE_PARTICLE_TILE_IDS = {
  pf_sand: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-particle:frame-01',
  pf_mud: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-mud-particle:frame-01',
  pf_ice: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-ice-particle:frame-01'
};
// speedScale: share of the walking speed (Ray706: sand 4.5 and mud 3.5 against 10 on other ground).
// moveScale: share of the gap to the target speed closed each 1/60 s (1 = at once, as on ground).
// endDrag: share of sideways speed lost each 1/60 s with no input (1 = stops at once, 0 = keeps sliding).
// sinkMax and sinkRate: how far the player sinks, in tiles, and how fast (Ray706: sand 0.58 at 0.9/s, mud 0.8 at 1.5/s).
const PF_SURFACE_CONTROL = {
  pf_sand: { speedScale: 0.45, moveScale: 0.48, endDrag: 1, sinkMax: 0.58, sinkRate: 0.9 },
  pf_mud: { speedScale: 0.35, moveScale: 0.35, endDrag: 1, sinkMax: 0.8, sinkRate: 1.5 },
  pf_ice: { speedScale: 1, moveScale: 1, endDrag: 0, sinkMax: 0, sinkRate: 0 }
};
// The player rises out of sand or mud at 4 tiles/s once off it (Ray706).
const PF_SURFACE_SINK_RECOVERY = 4;
// Puffs in tile units: Ray706 spawns sand, mud and ice particles while running, sliding and jumping.
// Sand and mud puff every 0.11 s while walking; ice every 0.15 s while fast.
const PF_SURFACE_PARTICLE = { sizeTiles: 0.3, lifeSeconds: 0.48, runInterval: 0.11, iceInterval: 0.15 };

function isPixelFrogSurface(entity) {
  return PF_SURFACE_SUBTYPES.has(String(entity?.subtype || ''));
}

function pixelFrogSurfaceControl(subtype) {
  return PF_SURFACE_CONTROL[subtype] || null;
}

// Block size in tiles from props.width and props.height: whole numbers 1-40, anything else is 1.
function pixelFrogSurfaceTiles(props) {
  const clamp = value => {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) ? Math.min(40, Math.max(1, n)) : 1;
  };
  return { w: clamp(props?.width), h: clamp(props?.height) };
}

// Source cell (0-2 across and down the frame's 3 x 3 block of 16 px cells) for each tile of a w x h block.
// Edge tiles take the edge cells, inner tiles the middle cell, and a 1-wide or 1-tall block its middle.
function pixelFrogSurfaceCells(w, h) {
  const pick = (i, n) => n === 1 ? 1 : i === 0 ? 0 : i === n - 1 ? 2 : 1;
  const cells = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) cells.push({ dx: x, dy: y, sx: pick(x, w), sy: pick(y, h) });
  }
  return cells;
}

// Draws a surface block from its frame's top 3 x 3 cells, one tile = ts px. mapping = { ax, ay }, the
// frame's atlas position. snap rounds device pixels (the renderer passes its own snapping).
function drawPixelFrogSurfaceBlock(ctx, img, mapping, ent, x, y, ts, snap = v => v) {
  const size = pixelFrogSurfaceTiles(ent.props);
  for (const c of pixelFrogSurfaceCells(size.w, size.h)) {
    ctx.drawImage(img, mapping.ax + c.sx * 16, mapping.ay + c.sy * 16, 16, 16,
      snap(x + c.dx * ts), snap(y + c.dy * ts), ts, ts);
  }
}

// Sink in tiles after one step: sinks while grounded on sand or mud, rises back otherwise.
function stepPixelFrogSink(sink, subtype, grounded, dt) {
  const ctl = PF_SURFACE_CONTROL[subtype];
  if (grounded && ctl && ctl.sinkMax > 0) return Math.min(ctl.sinkMax, sink + ctl.sinkRate * dt);
  return Math.max(0, sink - PF_SURFACE_SINK_RECOVERY * dt);
}

// Sideways speed on a surface. moving: a direction key is held, so tangent moves toward target.
// Otherwise the speed decays by endDrag (ice keeps sliding).
function stepPixelFrogSurfaceSpeed(tangent, target, subtype, dt, moving) {
  const ctl = PF_SURFACE_CONTROL[subtype];
  if (moving) return tangent + (target - tangent) * (1 - Math.pow(1 - ctl.moveScale, dt * 60));
  return tangent * Math.pow(1 - ctl.endDrag, dt * 60);
}
