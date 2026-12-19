// Pixel Frog fruit (PR34.18c). Pure helpers, loaded before engine.js.tpl so they can be
// tested in Node. Each fruit is its own entity kind, pf_fruit_<name>. Picking one up adds 1
// to the fruit count (the inventory total across all kinds) and shows a "FRUIT +1" pop.

const PF_FRUIT_SHEET = 'pixel-frog-pixel-adventure-items:pfpa:';
const PF_FRUIT_NAMES = ['apple', 'bananas', 'cherries', 'kiwi', 'melon', 'orange', 'pineapple', 'strawberry'];
const PF_FRUIT_SUBTYPES = new Set(PF_FRUIT_NAMES.map((name) => 'pf_fruit_' + name));
const PF_FRUIT = {
  idleFrames: 17,
  idleFps: 17,
  collectFrames: 6,
  collectFps: 24,
  // Drawn at upstream scale (render.js drawFruit: scale * 1.5), centred on the collision cell.
  drawTiles: 1.5,
  // Dropped fruit: gravity in tiles/s^2, and vx is multiplied by dampingPerFrame per 1/60 s.
  gravityTiles: 42,
  dampingPerFrame: 0.985,
  popupText: 'FRUIT +1',
  popupSeconds: 0.8,
  popupRiseTiles: 1.5,
  // Box fruit pop (upstream spawnFruits): starts 0.4 tiles above the box centre, x jitter of ±0.175 tiles,
  // rises at 7 to 10 tiles/s and drifts at most 3 tiles/s sideways.
  dropStartTiles: 0.4,
  dropJitterTiles: 0.35,
  dropRiseMinTiles: 7,
  dropRiseRangeTiles: 3,
  dropSpreadTiles: 3,
};
const PF_FRUIT_EPSILON = 1e-6;

function isPixelFrogFruit(entity) {
  return PF_FRUIT_SUBTYPES.has(String(entity?.subtype || ''));
}

function pixelFrogFruitName(subtype) {
  return String(subtype || '').replace(/^pf_fruit_/, '');
}

function pixelFrogFruitFrameTileId(setName, index) {
  return PF_FRUIT_SHEET + setName + ':frame-' + String(index).padStart(2, '0');
}

// Idle animation frame for one fruit kind at a time in seconds (loops).
function pixelFrogFruitFrameId(subtype, seconds) {
  const index = Math.floor(Math.max(0, seconds) * PF_FRUIT.idleFps) % PF_FRUIT.idleFrames;
  return pixelFrogFruitFrameTileId('items-fruits-' + pixelFrogFruitName(subtype), index + 1);
}

// The shared Collected pop, played once on pickup.
function pixelFrogFruitCollectFrameIds() {
  return Array.from({ length: PF_FRUIT.collectFrames }, (_, i) => pixelFrogFruitFrameTileId('items-fruits-collected', i + 1));
}

// Total fruit held across every fruit kind in an inventory object.
function pixelFrogFruitCount(inventory) {
  let total = 0;
  for (const [key, count] of Object.entries(inventory || {})) {
    if (PF_FRUIT_SUBTYPES.has(key)) total += Number(count) || 0;
  }
  return total;
}

// True when any solid tile in row `row` touches the body's horizontal span.
function pixelFrogFruitRowSolid(x, w, row, tileSize, isSolidTile) {
  const first = Math.floor(x / tileSize);
  const last = Math.floor((x + w - PF_FRUIT_EPSILON) / tileSize);
  for (let col = first; col <= last; col++) {
    if (isSolidTile(col, row)) return true;
  }
  return false;
}

// Advances a dropped fruit body by one frame: gravity, damping, then tile collisions.
// body: { x, y, w, h, vx, vy }. A fall stops on a solid tile's top edge, a rise stops under a
// solid tile, and horizontal motion stops at a solid tile's side. Sets body.grounded.
function pixelFrogFruitStep(body, dt, tileSize, isSolidTile) {
  body.vy = (body.vy || 0) + PF_FRUIT.gravityTiles * tileSize * dt;
  body.vx = (body.vx || 0) * Math.pow(PF_FRUIT.dampingPerFrame, dt * 60);

  const nextX = body.x + body.vx * dt;
  const rowFirst = Math.floor(body.y / tileSize);
  const rowLast = Math.floor((body.y + body.h - PF_FRUIT_EPSILON) / tileSize);
  let blocked = false;
  for (let row = rowFirst; row <= rowLast && !blocked; row++) {
    blocked = pixelFrogFruitRowSolid(nextX, body.w, row, tileSize, isSolidTile);
  }
  if (blocked) body.vx = 0;
  else body.x = nextX;

  body.grounded = false;
  const nextY = body.y + body.vy * dt;
  if (body.vy > 0) {
    const oldBottom = body.y + body.h;
    const newBottom = nextY + body.h;
    const lastRow = Math.floor((newBottom - PF_FRUIT_EPSILON) / tileSize);
    for (let row = Math.floor(oldBottom / tileSize); row <= lastRow; row++) {
      if (pixelFrogFruitRowSolid(body.x, body.w, row, tileSize, isSolidTile)) {
        body.y = row * tileSize - body.h;
        body.vy = 0;
        body.vx = 0;
        body.grounded = true;
        return body;
      }
    }
  } else if (body.vy < 0) {
    const oldRow = Math.floor(body.y / tileSize);
    const newRow = Math.floor(nextY / tileSize);
    for (let row = oldRow - 1; row >= newRow; row--) {
      if (pixelFrogFruitRowSolid(body.x, body.w, row, tileSize, isSolidTile)) {
        body.y = (row + 1) * tileSize;
        body.vy = 0;
        return body;
      }
    }
  }
  body.y = nextY;
  return body;
}
