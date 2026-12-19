// PR35.4: compact `sprites:` manifest entries go through the shared validated normalizer.
// Run: node tests/compact-sprites.mjs
// Source-text contract (PR60.2): utils/assets.js loads images through the browser; the wiring to the shared normalizer is checked as text. Normalizer behaviour is tested above.
import assert from 'node:assert/strict';
import { normalizeCompactSpriteFields, finiteNonNegative, finiteSigned } from '../utils/compact-sprites.js';

const base = { tileW: 16, tileH: 16 };

// Valid entries keep their values.
{
  const f = normalizeCompactSpriteFields({ name: 'a', x: 32, y: 48, width: 24, height: 20, frame: 3, fxSpeed: 12, fxOffsetX: -2.5, fxOffsetY: 4, animationSpeed: 6 }, base);
  assert.deepEqual(
    { sx: f.sx, sy: f.sy, sw: f.sw, sh: f.sh, frame: f.frame, fxSpeed: f.fxSpeed, fxOffsetX: f.fxOffsetX, fxOffsetY: f.fxOffsetY, animationSpeed: f.animationSpeed },
    { sx: 32, sy: 48, sw: 24, sh: 20, frame: 3, fxSpeed: 12, fxOffsetX: -2.5, fxOffsetY: 4, animationSpeed: 6 }
  );
}

// Missing and malformed numbers fall back to the defaults instead of NaN.
{
  const f = normalizeCompactSpriteFields({ name: 'b', x: 'abc', y: null, width: undefined, height: '' }, base);
  assert.equal(f.sx, 0);
  assert.equal(f.sy, 0);
  assert.equal(f.sw, 16, 'width falls back to the tile width');
  assert.equal(f.sh, 16, 'height falls back to the tile height');
  assert.equal(f.frame, 1);
  assert.equal(f.fxSpeed, 10);
  assert.equal(f.fxSourceTileSize, null);
  assert.equal(f.animationSpeed, null);
}

// Negative or infinite crops never reach the tile registry.
{
  const f = normalizeCompactSpriteFields({ name: 'c', x: -8, y: Infinity, width: -4, height: NaN }, base);
  assert.equal(f.sx, 0, 'negative x falls back');
  assert.equal(f.sy, 0, 'infinite y falls back');
  assert.equal(f.sw, 16, 'negative width falls back to the tile width');
  assert.equal(f.sh, 16, 'NaN height falls back to the tile height');
  for (const v of [f.sx, f.sy, f.sw, f.sh, f.frame, f.fxFrame, f.fxSpeed]) assert.ok(Number.isFinite(v) && v >= 0, 'non-negative finite: ' + v);
}

// Non-object manifest entries are skipped by the caller.
assert.equal(normalizeCompactSpriteFields(null, base), null);
assert.equal(normalizeCompactSpriteFields('tile', base), null);

// Helpers.
assert.equal(finiteNonNegative('7'), 7);
assert.equal(finiteNonNegative(' '), 0);
assert.equal(finiteSigned('-3.5'), -3.5);
assert.equal(finiteSigned(NaN), 0);

// The asset loader uses the shared normalizer rather than its own Number(...) fallbacks.
const { readFileSync } = await import('node:fs');
const { fileURLToPath } = await import('node:url');
const path = await import('node:path');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets = readFileSync(path.join(root, 'utils/assets.js'), 'utf8');
assert.ok(assets.includes("import { normalizeCompactSpriteFields } from './compact-sprites.js'"), 'assets.js imports the shared normalizer');
assert.ok(assets.includes('...numeric,'), 'tile crop fields come from the normalizer');
assert.ok(!/sx: Number\(entry\.x\)/.test(assets), 'no inline Number(entry.x) fallback remains');

console.log('compact-sprites: valid entries kept, malformed and negative values fall back, loader uses the shared normalizer.');
