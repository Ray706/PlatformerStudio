// Pixel Frog saws (PR34.21): pf_saw_oscillate (two-point sine track) and pf_saw_loop (closed
// rectangular waypoint loop). Pure helpers, loaded before engine.js.tpl so Node tests can run them.
// Blade frames play 8 frames at 12 fps. Track distances are in cells, speeds in tiles/s
// (pf_saw_loop) or radians/s (pf_saw_oscillate). The engine multiplies tiles by its tile size.
// Values come from Ray706/Pixel-Adventure (MIT) via the PR34.17 reuse statement; the default
// speeds and the hit radius are owner choices, since the upstream track data is not used.

const PF_SAW_SUBTYPES = new Set(['pf_saw_oscillate', 'pf_saw_loop']);
const PF_SAW = {
  bladeFrames: Array.from({ length: 8 }, (_, i) => 'pixel-frog-pixel-adventure-traps:pfpa:traps-saw-on-38x38:frame-0' + (i + 1)),
  chainFrame: 'pixel-frog-pixel-adventure-traps:pfpa:traps-saw-chain:frame-01',
  bladeFps: 12,
  drawTiles: 38 / 16,
  hitRadiusTiles: 0.95,
  linkSpacingTiles: 0.5,
  oscillate: { range: 4, speed: 2 },
  loop: { width: 4, height: 3, speed: 3 }
};

function isPixelFrogSaw(entity) {
  return PF_SAW_SUBTYPES.has(String(entity?.subtype || ''));
}

function pixelFrogSawNumber(value, fallback, min, max) {
  if (value === '' || value == null) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// Pixel Frog saw alignment in its cell: the saw rests on the cell's top edge, centre (default) or bottom edge, and its track starts there.
function pixelFrogSawAnchorY(entity, cellY, tileSize) {
  const alignment = isPixelFrogSaw(entity) ? entity.props?.verticalAlign : undefined;
  if (alignment === 'top') return cellY;
  if (alignment === 'bottom') return cellY + tileSize;
  return cellY + tileSize / 2;
}

// Track in world pixels. The saw's placed anchor (ax, ay) is the first waypoint.
// Oscillate: a straight line of props.range cells, horizontal unless props.axis is 'vertical'.
// Loop: a closed rectangle of props.width by props.height cells, clockwise from the start.
function createPixelFrogSawPath(subtype, props, ax, ay, tileSize) {
  const points = [];
  let closed = false;
  if (subtype === 'pf_saw_loop') {
    const w = pixelFrogSawNumber(props?.width, PF_SAW.loop.width, 1, 50) * tileSize;
    const h = pixelFrogSawNumber(props?.height, PF_SAW.loop.height, 1, 50) * tileSize;
    points.push({ x: ax, y: ay }, { x: ax + w, y: ay }, { x: ax + w, y: ay + h }, { x: ax, y: ay + h });
    closed = true;
  } else {
    const range = pixelFrogSawNumber(props?.range, PF_SAW.oscillate.range, 1, 50) * tileSize;
    const vertical = props?.axis === 'vertical';
    points.push({ x: ax, y: ay }, { x: ax + (vertical ? 0 : range), y: ay + (vertical ? range : 0) });
  }
  const segments = [];
  let length = 0;
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segments.push({ from: a, to: b, len, angle: Math.atan2(b.y - a.y, b.x - a.x), start: length });
    length += len;
  }
  return { points, segments, closed, length };
}

// Point at arc length s (px) along the track. Closed tracks wrap; open tracks clamp to their ends.
function pixelFrogSawPointAt(path, s) {
  const L = path.length;
  let d = path.closed && L > 0 ? ((s % L) + L) % L : Math.min(L, Math.max(0, s));
  const segs = path.segments;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (d <= seg.start + seg.len || i === segs.length - 1) {
      const f = seg.len > 0 ? Math.min(1, Math.max(0, (d - seg.start) / seg.len)) : 0;
      return { x: seg.from.x + (seg.to.x - seg.from.x) * f, y: seg.from.y + (seg.to.y - seg.from.y) * f, angle: seg.angle };
    }
  }
  const p = path.points[0];
  return { x: p.x, y: p.y, angle: 0 };
}

// Oscillate progress 0..1: progress = (sin(t * speed + phase) + 1) / 2, phase -PI/2 so the saw starts at its first end.
function pixelFrogSawOscillateProgress(t, speed) {
  return (Math.sin(t * speed - Math.PI / 2) + 1) / 2;
}

function createPixelFrogSawState(subtype, props, ax, ay, tileSize) {
  const isLoop = subtype === 'pf_saw_loop';
  const speed = isLoop
    ? pixelFrogSawNumber(props?.speed, PF_SAW.loop.speed, 0.1, 30)
    : pixelFrogSawNumber(props?.speed, PF_SAW.oscillate.speed, 0.1, 20);
  const path = createPixelFrogSawPath(subtype, props, ax, ay, tileSize);
  // Chain links: round(track length / 0.5 tiles) links spread evenly along the track, each turned to its segment.
  const count = Math.round(path.length / (PF_SAW.linkSpacingTiles * tileSize));
  const links = [];
  for (let i = 0; i < count; i++) links.push(pixelFrogSawPointAt(path, (i * path.length) / count));
  return { subtype, isLoop, speed, path, links, tileSize, t: 0 };
}

function stepPixelFrogSaw(state, dt) {
  state.t += dt;
}

function pixelFrogSawFrameIndex(t) {
  return Math.floor(t * PF_SAW.bladeFps) % PF_SAW.bladeFrames.length;
}

// Blade centre (world px), blade frame id and the frame index. Loop: constant speed round the rectangle.
// Oscillate: sine ease between the two ends.
function pixelFrogSawBlade(state) {
  const ts = state.tileSize;
  const s = state.isLoop
    ? state.t * state.speed * ts
    : pixelFrogSawOscillateProgress(state.t, state.speed) * state.path.length;
  const p = pixelFrogSawPointAt(state.path, s);
  const index = pixelFrogSawFrameIndex(state.t);
  return { x: p.x, y: p.y, frame: PF_SAW.bladeFrames[index], index };
}

// Hit test: the blade is a circle; the rider's rectangle is hurt when the circle reaches it.
function pixelFrogSawHurts(cx, cy, radius, rider) {
  if (!rider) return false;
  const nx = Math.max(rider.x, Math.min(cx, rider.x + rider.w));
  const ny = Math.max(rider.y, Math.min(cy, rider.y + rider.h));
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy < radius * radius;
}
