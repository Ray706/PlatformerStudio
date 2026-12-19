// PR34.14: device tier and map-size warning rules. Run: node tests/device-limits.mjs
import assert from 'node:assert/strict';
import { assessMapSize, deviceTier, SMALL_DEVICE_LIMITS, LARGE_DEVICE_LIMITS } from '../utils/device-limits.js';

// Tier: touch-first or narrow viewports count as small.
assert.equal(deviceTier({ viewportWidth: 390, coarsePointer: true }), 'small', 'phone');
assert.equal(deviceTier({ viewportWidth: 1280, coarsePointer: true }), 'small', 'touch laptop');
assert.equal(deviceTier({ viewportWidth: 800, coarsePointer: false }), 'small', 'narrow window');
assert.equal(deviceTier({ viewportWidth: 1280, coarsePointer: false }), 'large', 'desktop');
assert.equal(deviceTier({}), 'large', 'defaults to large');

// Small map: no warning on either tier.
{
  const r = assessMapSize({ width: 40, height: 15, layerCount: 3, tier: 'small' });
  assert.equal(r.warn, false);
  assert.deepEqual(r.reasons, []);
}

// The 1024 x 40 x 7 case: cells are fine on both tiers; the 32 px canvas is
// 32768 x 1280 = 41.9M px, over the small limit and under the large one.
{
  const small = assessMapSize({ width: 1024, height: 40, layerCount: 7, tileSize: 32, tier: 'small' });
  assert.equal(small.cells, 286720);
  assert.equal(small.canvasPixels, 32768 * 1280);
  assert.equal(small.warn, true);
  assert.deepEqual(small.reasons, ['canvas']);
  const large = assessMapSize({ width: 1024, height: 40, layerCount: 7, tileSize: 32, tier: 'large' });
  assert.equal(large.warn, false);
}

// Cell limit on its own.
{
  const r = assessMapSize({ width: 2100, height: 2000, layerCount: 1, tileSize: 1, tier: 'small' });
  assert.ok(r.cells > SMALL_DEVICE_LIMITS.cells);
  assert.ok(r.reasons.includes('cells'));
  assert.equal(r.warn, true);
}

// Limits are the same objects the tiers select.
assert.equal(assessMapSize({ width: 1, height: 1, layerCount: 1, tier: 'large' }).limits, LARGE_DEVICE_LIMITS);
assert.equal(assessMapSize({ width: 1, height: 1, layerCount: 1, tier: 'small' }).limits, SMALL_DEVICE_LIMITS);

console.log('device-limits: all checks passed');
