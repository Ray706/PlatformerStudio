// Slime slick. A slime with props.slimeSlick marks the solid tiles it walks across.
// Each marked tile keeps one slimed-block sprite that plays once and then holds its last frame.
// A marked tile stays slimed for the rest of the level, and keeps its first style and start time.
const SLIME_SLICK_FRAME_COUNT = 11;
const SLIME_SLICK_FPS = 12;
const SLIME_SLICK_PREFIXES = {
  amigaish2: 'Slimed-Block-Amigaish-2-Frame-',
  amigaish: 'Slimed-Block-Amigaish-Frame-',
  amigaishB: 'Slimed-Block-Amigaish-B-Frame-',
  amigaishB2: 'Slimed-Block-Amigaish-B2-Frame-'
};

function isSlimeSlickEnemy(e) {
  return !!e?.props?.slimeSlick && /slime/i.test(String(e.subtype || ''));
}

function slimeSlickFrameId(style, ageMs) {
  const prefix = SLIME_SLICK_PREFIXES[style] || SLIME_SLICK_PREFIXES.amigaish2;
  const index = Math.min(SLIME_SLICK_FRAME_COUNT - 1, Math.max(0, Math.floor((ageMs / 1000) * SLIME_SLICK_FPS)));
  return prefix + (index + 1);
}

// Cells on the slime's contact edge: below a walker, beside a wall slime, above a ceiling slime.
function slimeSlickContactCells(game, e) {
  const ts = game.tileSize;
  const cells = [];
  const orientation = e.props?.walkerOrientation;
  if (orientation === 'wall' || e.subtype === 'slime_wall') {
    const col = Math.floor((e.x + e.w / 2) / ts) + (e._wallSide === 'right' ? 1 : -1);
    const top = Math.floor((e.y + 4) / ts);
    const bottom = Math.floor((e.y + e.h - 4) / ts);
    for (let row = top; row <= bottom; row++) cells.push([col, row]);
    return cells;
  }
  const isCeiling = orientation === 'ceiling' || e.subtype === 'slime_ceiling';
  // A jumping slime only touches the ground while it is standing on it.
  if (!isCeiling && e.props?.pattern === 'jump' && !e.grounded) return cells;
  const row = isCeiling ? Math.floor((e.y - 1) / ts) : Math.floor((e.y + e.h + 1) / ts);
  const left = Math.floor((e.x + 4) / ts);
  const right = Math.floor((e.x + e.w - 4) / ts);
  for (let col = left; col <= right; col++) cells.push([col, row]);
  return cells;
}

// The turn of a slime's art, as the renderer draws it: walls and ceilings turn it, a floor slime stands upright.
function slimeSlickRotation(e) {
  const isWall = e.props?.walkerOrientation === 'wall' || e.subtype === 'slime_wall' || e.subtype === 'snail_wall';
  const isCeiling = e.props?.walkerOrientation === 'ceiling' || e.subtype === 'slime_ceiling' || e.subtype === 'snail_ceiling';
  return Number(e.rotation) || (isCeiling ? 180 : (isWall ? (e._wallSide === 'right' ? 270 : 90) : 0));
}

// Draws a slick sprite over one cell, turned about the cell centre like the slime that made it.
function drawSlimeOverlayCell(renderer, id, col, row, ts, rotation, flip = false) {
  const ctx = renderer.ctx;
  ctx.save();
  ctx.translate((col + 0.5) * ts, (row + 0.5) * ts);
  if (rotation) ctx.rotate(rotation * Math.PI / 180);
  if (flip) ctx.scale(-1, 1);
  renderer.drawTile(id, -ts / 2, -ts / 2, ts, ts, 'top', true);
  ctx.restore();
}

// Marks the solid tiles a slime touches. Runs each frame before the slime moves.
function slimeSlickTrail(game, e) {
  if (!game.slimedTiles) game.slimedTiles = new Map();
  const style = SLIME_SLICK_PREFIXES[e.props?.slimeSlickStyle] ? e.props.slimeSlickStyle : 'amigaish2';
  const rot = slimeSlickRotation(e);
  for (const [col, row] of slimeSlickContactCells(game, e)) {
    const key = col + ',' + row;
    if (game.slimedTiles.has(key)) continue;
    if (!game.isSolid(col, row, false, e.subtype, e)) continue;
    game.slimedTiles.set(key, { col, row, style, rot, start: performance.now() });
  }
}

// Slime tar and sandpit. Each marked tile keeps its first sprite and start time for the level.
// Tar slows a player standing on it. Sandpit gives the player the Pixel Frog sand control.
const SLIME_TAR_SPEED_SCALE = 0.5;
const SLIME_TAR_PREFIX = 'Slimed-Block-Tar-Amigaish-B2-Frame-';
const SLIME_TAR_FRAMES = 11;
const SANDPIT_PREFIX = 'Sand-Amigaish-B-Frame-';
const SANDPIT_FRAMES = 19;
const SLIME_OVERLAY_FPS = 12;

// Plays once and holds the last frame.
function slimeOverlayFrameId(prefix, count, ageMs) {
  const index = Math.min(count - 1, Math.max(0, Math.floor((ageMs / 1000) * SLIME_OVERLAY_FPS)));
  return prefix + (index + 1);
}

// Marks the solid tiles under a tar or sandpit slime. A marked tile is never re-marked.
function slimeOverlayTrail(game, e) {
  const tar = !!e?.props?.slimeTar;
  const sand = !!e?.props?.slimeSand;
  if (!tar && !sand) return;
  if (!game.slimeTarTiles) game.slimeTarTiles = new Map();
  if (!game.sandpitTiles) game.sandpitTiles = new Map();
  const flip = (e.vx || e.props?.direction || -1) > 0;
  const rot = slimeSlickRotation(e);
  for (const [col, row] of slimeSlickContactCells(game, e)) {
    const key = col + ',' + row;
    if (!game.isSolid(col, row, false, e.subtype, e)) continue;
    const now = performance.now();
    if (tar && !game.slimeTarTiles.has(key)) game.slimeTarTiles.set(key, { col, row, rot, start: now });
    if (sand && !game.sandpitTiles.has(key)) game.sandpitTiles.set(key, { col, row, rot, start: now, flip });
  }
}

// Speed multiplier for a grounded player standing on a tarred tile.
function slimeTarSpeedScale(game, p) {
  if (!game.slimeTarTiles || !game.slimeTarTiles.size || !p.grounded) return 1;
  const ts = game.tileSize;
  const col = Math.floor((p.x + p.w / 2) / ts);
  const row = Math.floor((p.y + p.h + 0.1 * ts) / ts);
  return game.slimeTarTiles.has(col + ',' + row) ? SLIME_TAR_SPEED_SCALE : 1;
}

// Tar and sandpit sprites draw over their cells, like slimed tiles. Sand flips when the slime travelled right.
function drawSlimeOverlays(renderer, game, ts, now) {
  if (!game) return;
  if (game.slimeTarTiles) {
    for (const t of game.slimeTarTiles.values()) {
      drawSlimeOverlayCell(renderer, slimeOverlayFrameId(SLIME_TAR_PREFIX, SLIME_TAR_FRAMES, now - t.start), t.col, t.row, ts, t.rot);
    }
  }
  if (game.sandpitTiles) {
    for (const s of game.sandpitTiles.values()) {
      const id = slimeOverlayFrameId(SANDPIT_PREFIX, SANDPIT_FRAMES, now - s.start);
      drawSlimeOverlayCell(renderer, id, s.col, s.row, ts, s.rot, s.flip);
    }
  }
}

// Draws each slimed tile over its cell. The renderer calls this after the entities, so the slick sits on top of them.
function drawSlimeSlicks(renderer, slimedTiles, ts, now) {
  if (!slimedTiles || !slimedTiles.size) return;
  for (const slick of slimedTiles.values()) {
    drawSlimeOverlayCell(renderer, slimeSlickFrameId(slick.style, now - slick.start), slick.col, slick.row, ts, slick.rot);
  }
}
