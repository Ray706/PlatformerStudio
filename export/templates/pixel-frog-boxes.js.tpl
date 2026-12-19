// Pixel Frog boxes (PR34.18d). Pure helpers, loaded after pixel-frog-fruit.js.tpl and before
// engine.js.tpl so they can be tested in Node. Boxes are solid. A head hit from below plays a
// 0.22 s hit animation, bumps a rider standing on top, and counts toward breaking the box.
// Box 1 and Box 3 drop fruit on break; Box 2 drops one fruit per hit. Speeds are in tiles/s,
// times in seconds; the engine multiplies tiles by its tile size.
// EmptyBox has no art in the atlas yet, so pf_box_empty uses the Box 1 frames.

const PF_BOX_SUBTYPES = new Set(['pf_box_1', 'pf_box_2', 'pf_box_3', 'pf_box_empty']);
const PF_BOX_SHEET = 'pixel-frog-pixel-adventure-items:pfpa:';
const PF_BOX = { hitSeconds: 0.22, bumpTiles: 20, breakFps: 12 };
const PF_BOX_VARIANTS = {
  pf_box_1: { art: 'box1', hits: 1, fruitPerHit: 0, fruitOnBreak: 3, widthTiles: 1.3, heightTiles: 1.25 },
  pf_box_2: { art: 'box2', hits: 5, fruitPerHit: 1, fruitOnBreak: 0, widthTiles: 1.3, heightTiles: 1.25 },
  pf_box_3: { art: 'box3', hits: 5, fruitPerHit: 0, fruitOnBreak: 7, widthTiles: 1.3, heightTiles: 1.25 },
  pf_box_empty: { art: 'box1', hits: 1, fruitPerHit: 0, fruitOnBreak: 0, widthTiles: 1.25, heightTiles: 1.25 }
};
// Art draw size in tiles (upstream render.js: 1.55 × 1.35). The collision box is smaller.
const PF_BOX_DRAW = { wTiles: 1.55, hTiles: 1.35 };
// Frame counts per art set, from the atlas.
const PF_BOX_FRAMES = {
  box1: { hit: 3, break: 4 },
  box2: { hit: 4, break: 4 },
  box3: { hit: 2, break: 4 }
};

function isPixelFrogBox(entity) {
  return PF_BOX_SUBTYPES.has(String(entity?.subtype || ''));
}

function pixelFrogBoxVariant(subtype) {
  return PF_BOX_VARIANTS[subtype] || PF_BOX_VARIANTS.pf_box_1;
}

// Collision box in pixels, centred on its cell and sitting on the cell's bottom edge.
function pixelFrogBoxSize(subtype, tileSize) {
  const v = pixelFrogBoxVariant(subtype);
  return { w: v.widthTiles * tileSize, h: v.heightTiles * tileSize };
}

function createPixelFrogBoxState(subtype) {
  return { hitsLeft: pixelFrogBoxVariant(subtype).hits, hitTimer: 0, broken: false };
}

function stepPixelFrogBox(state, dt) {
  state.hitTimer = Math.max(0, state.hitTimer - dt);
}

// Art frame: the hit animation while hitTimer runs, otherwise idle.
function pixelFrogBoxFrameId(subtype, state) {
  const art = pixelFrogBoxVariant(subtype).art;
  if (state.hitTimer > 0) {
    const count = PF_BOX_FRAMES[art].hit;
    const elapsed = PF_BOX.hitSeconds - state.hitTimer;
    const index = Math.min(count - 1, Math.floor(elapsed / (PF_BOX.hitSeconds / count)));
    return PF_BOX_SHEET + 'items-boxes-' + art + '-hit-28x24:frame-0' + (index + 1);
  }
  return PF_BOX_SHEET + 'items-boxes-' + art + '-idle:frame-01';
}

function pixelFrogBoxBreakFrameIds(subtype) {
  const art = pixelFrogBoxVariant(subtype).art;
  return Array.from({ length: PF_BOX_FRAMES[art].break }, (_, i) => PF_BOX_SHEET + 'items-boxes-' + art + '-break-28x24:frame-0' + (i + 1));
}

// One head hit. Returns the fruit to drop now and whether this hit breaks the box.
function pixelFrogBoxHit(state, subtype) {
  if (state.broken) return { fruit: 0, broke: false };
  const v = pixelFrogBoxVariant(subtype);
  state.hitsLeft -= 1;
  state.hitTimer = PF_BOX.hitSeconds;
  const broke = state.hitsLeft <= 0;
  if (broke) state.broken = true;
  return { fruit: v.fruitPerHit + (broke ? v.fruitOnBreak : 0), broke };
}

// Upward launch (px/s; negative is up in the engine's y-down space) for a rider on the box.
function pixelFrogBoxBumpVy(tileSize) {
  return -PF_BOX.bumpTiles * tileSize;
}

// True when the rider stands on the box's top edge and is not moving up.
function pixelFrogBoxBumpsRider(box, rider, tileSize) {
  if (!box || !rider || rider.vy < 0) return false;
  const tolerance = Math.max(2, tileSize * 0.15);
  if (Math.abs(rider.y + rider.h - box.y) > tolerance) return false;
  return rider.x + rider.w > box.x && rider.x < box.x + box.w;
}

// One fruit popping out of a box: a random kind, with an x jitter (tiles), thrown up (-y) and sideways (tiles/s).
function pixelFrogBoxFruitDrop(random = Math.random) {
  const index = Math.min(PF_FRUIT_NAMES.length - 1, Math.floor(random() * PF_FRUIT_NAMES.length));
  const F = PF_FRUIT;
  return {
    subtype: 'pf_fruit_' + PF_FRUIT_NAMES[index],
    jitterTiles: (random() - 0.5) * F.dropJitterTiles,
    vxTiles: (random() - 0.5) * 2 * F.dropSpreadTiles,
    vyTiles: -(F.dropRiseMinTiles + random() * F.dropRiseRangeTiles)
  };
}
