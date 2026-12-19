// F-45: a dirty-cell minimap repaint must match a full repaint pixel for pixel,
// and must touch only the changed cells' neighbourhoods.
import assert from 'node:assert/strict';
import { MINIMAP_CELL_COLOR, minimapGeometry, paintMinimapCells, paintMinimapFull } from '../utils/minimap-paint.js';

const BG = '#008EFD';

// Pixel model of a 2D context: fillRect writes the current colour into the pixels it covers.
function pixelContext(mW, mH) {
  const pixels = new Uint8Array(mW * mH);
  let colour = 0;
  let calls = 0;
  const ctx = {
    set fillStyle(value) { colour = value === MINIMAP_CELL_COLOR ? 1 : 2; },
    get fillStyle() { return colour === 1 ? MINIMAP_CELL_COLOR : BG; },
    fillRect(x, y, w, h) {
      calls++;
      for (let py = Math.max(0, y); py < Math.min(mH, y + h); py++) {
        for (let px = Math.max(0, x); px < Math.min(mW, x + w); px++) pixels[py * mW + px] = colour;
      }
    },
  };
  return { ctx, pixels, calls: () => calls };
}

// Deterministic pseudo-random generator so failures reproduce.
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

const map = { width: 64, height: 48, tileSize: 16 };
const cells = map.width * map.height;

for (const [mW, mH] of [[1024, 768], [1500, 1100], [1000, 750], [1100, 800]]) {
  const g = minimapGeometry(map, mW, mH);
  const random = rng(mW * 31 + mH);
  const occupied = new Uint8Array(cells);
  for (let i = 0; i < cells; i++) occupied[i] = random() < 0.35 ? 1 : 0;
  const isOccupied = (c, r) => occupied[r * map.width + c] === 1;

  const incremental = pixelContext(mW, mH);
  paintMinimapFull(incremental.ctx, g, BG, isOccupied);

  for (let round = 0; round < 25; round++) {
    const changed = new Set();
    const count = 1 + Math.floor(random() * 6);
    for (let k = 0; k < count; k++) {
      const index = Math.floor(random() * cells);
      changed.add(index);
      occupied[index] = random() < 0.5 ? 1 : 0;
    }
    incremental.calls(); // keep the counter moving; calls are measured below
    paintMinimapCells(incremental.ctx, g, BG, changed, isOccupied);

    const full = pixelContext(mW, mH);
    paintMinimapFull(full.ctx, g, BG, isOccupied);
    // First-mismatch scan: assert.deepEqual over a million typed-array entries is far too slow.
    let mismatch = -1;
    for (let i = 0; i < full.pixels.length && mismatch < 0; i++) if (incremental.pixels[i] !== full.pixels[i]) mismatch = i;
    assert.equal(mismatch, -1, `${mW}x${mH} round ${round}: dirty repaint differs from full repaint at pixel ${mismatch}`);
  }
}

// Cost: one changed cell repaints at most its 3x3 block, never the whole map.
{
  const g = minimapGeometry(map, 1024, 768);
  const probe = pixelContext(1024, 768);
  const all = () => true;
  const fullCalls = (() => { const p = pixelContext(1024, 768); paintMinimapFull(p.ctx, g, BG, all); return p.calls(); })();
  const repainted = paintMinimapCells(probe.ctx, g, BG, [10 * map.width + 20], all);
  assert.ok(repainted <= 9, 'one cell repaints at most nine cells');
  assert.ok(probe.calls() <= 1 + 9 + 1, 'one changed cell issues only a few fills');
  assert.ok(probe.calls() * 100 < fullCalls, 'a single-cell edit costs far less than a full repaint');
}

// Cost on the overlapping-box path: a single-cell edit asks isOccupied only about the
// cells near it (at most the 7x7 neighbourhood), never the 3072 cells of the full loop.
{
  const g = minimapGeometry(map, 1100, 800);
  let asks = 0;
  const spy = (c, r) => { asks++; return false; };
  const probe = pixelContext(1100, 800);
  paintMinimapCells(probe.ctx, g, BG, [30 * map.width + 40], spy);
  assert.ok(asks >= 1, 'the changed cell is checked');
  assert.ok(asks <= 49, `single-cell repaint asked isOccupied ${asks} times; the neighbourhood is at most 49`);
  assert.ok(asks * 10 < cells, 'far fewer checks than the full map');
}

// Below one pixel per cell, the helper reports that a full repaint is needed.
assert.equal(minimapGeometry(map, 256, 192).exactCells, false);
assert.equal(minimapGeometry(map, 1024, 768).exactCells, true);

console.log('Minimap paint test passed.');
