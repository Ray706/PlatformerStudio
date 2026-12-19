// Source-text contract (PR60.2): Atlas frame names and palette entries are shipped file wiring; editor/entities-panel.js imports preact and cannot load in Node.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8');
const stripModule = (source) => source.split('\n').filter((line) => !/^\s*(import|export)\s/.test(line)).join('\n');

const fruit = stripModule(await read('export/templates/pixel-frog-fruit.js.tpl'));
const boxes = stripModule(await read('export/templates/pixel-frog-boxes.js.tpl'));
const api = new Function(fruit + '\n' + boxes + '\nreturn { PF_BOX, PF_BOX_VARIANTS, PF_FRUIT_NAMES, isPixelFrogBox, pixelFrogBoxSize, createPixelFrogBoxState, stepPixelFrogBox, pixelFrogBoxFrameId, pixelFrogBoxBreakFrameIds, pixelFrogBoxHit, pixelFrogBoxBumpVy, pixelFrogBoxBumpsRider, pixelFrogBoxFruitDrop, pixelFrogFruitFrameId };')();

const TS = 16;
const SUBTYPES = ['pf_box_1', 'pf_box_2', 'pf_box_3', 'pf_box_empty'];

// Hits to break, and total fruit over a full break.
function breakRun(subtype) {
  const state = api.createPixelFrogBoxState(subtype);
  let hits = 0;
  let fruit = 0;
  let broke = false;
  while (!broke) {
    const result = api.pixelFrogBoxHit(state, subtype);
    hits += 1;
    fruit += result.fruit;
    broke = result.broke;
    assert.ok(hits <= 10, subtype + ' never breaks');
  }
  return { hits, fruit, state };
}

assert.equal(breakRun('pf_box_1').hits, 1);
assert.equal(breakRun('pf_box_empty').hits, 1);
assert.equal(breakRun('pf_box_2').hits, 5);
assert.equal(breakRun('pf_box_3').hits, 5);

assert.equal(breakRun('pf_box_1').fruit, 3);
assert.equal(breakRun('pf_box_2').fruit, 5);
assert.equal(breakRun('pf_box_3').fruit, 7);
assert.equal(breakRun('pf_box_empty').fruit, 0);

// Box 3 drops nothing on its first four hits; the break hit drops all seven.
{
  const state = api.createPixelFrogBoxState('pf_box_3');
  for (let i = 0; i < 4; i++) assert.deepEqual(api.pixelFrogBoxHit(state, 'pf_box_3'), { fruit: 0, broke: false });
  assert.deepEqual(api.pixelFrogBoxHit(state, 'pf_box_3'), { fruit: 7, broke: true });
  assert.deepEqual(api.pixelFrogBoxHit(state, 'pf_box_3'), { fruit: 0, broke: false }, 'a broken box ignores hits');
}

// Hit timing: 0.22 s animation that steps through the hit frames, then idle.
{
  const state = api.createPixelFrogBoxState('pf_box_3');
  api.pixelFrogBoxHit(state, 'pf_box_3');
  assert.equal(api.pixelFrogBoxFrameId('pf_box_3', state), 'pixel-frog-pixel-adventure-items:pfpa:items-boxes-box3-hit-28x24:frame-01');
  api.stepPixelFrogBox(state, 0.15);
  assert.equal(api.pixelFrogBoxFrameId('pf_box_3', state), 'pixel-frog-pixel-adventure-items:pfpa:items-boxes-box3-hit-28x24:frame-02');
  api.stepPixelFrogBox(state, 0.1);
  assert.equal(state.hitTimer, 0);
  assert.equal(api.pixelFrogBoxFrameId('pf_box_3', state), 'pixel-frog-pixel-adventure-items:pfpa:items-boxes-box3-idle:frame-01');
  assert.equal(api.PF_BOX.hitSeconds, 0.22);
}

// Top bump: a rider standing on the box is launched up at 20 tiles/s.
assert.equal(api.pixelFrogBoxBumpVy(TS), -20 * TS);
{
  const box = { x: 32, y: 64, w: 1.3 * TS, h: 1.25 * TS };
  const standing = { x: 36, y: box.y - 14, w: 12, h: 14, vy: 0 };
  assert.equal(api.pixelFrogBoxBumpsRider(box, standing, TS), true);
  assert.equal(api.pixelFrogBoxBumpsRider(box, { ...standing, vy: -5 }, TS), false, 'a rider moving up is not bumped');
  assert.equal(api.pixelFrogBoxBumpsRider(box, { ...standing, x: 0 }, TS), false, 'a rider beside the box is not bumped');
  assert.equal(api.pixelFrogBoxBumpsRider(box, { ...standing, y: box.y - 40 }, TS), false, 'a rider well above is not bumped');
  assert.equal(api.pixelFrogBoxBumpsRider(box, null, TS), false);
}

// Sizes: 1.3 x 1.25 tiles, EmptyBox 1.25 x 1.25.
assert.deepEqual(api.pixelFrogBoxSize('pf_box_2', TS), { w: 1.3 * TS, h: 1.25 * TS });
assert.deepEqual(api.pixelFrogBoxSize('pf_box_empty', TS), { w: 1.25 * TS, h: 1.25 * TS });

// Drops: a random fruit kind, thrown up.
{
  const first = api.pixelFrogBoxFruitDrop(() => 0);
  assert.equal(first.subtype, 'pf_fruit_apple');
  assert.ok(first.vyTiles < 0);
  assert.equal(api.pixelFrogBoxFruitDrop(() => 0.999).subtype, 'pf_fruit_strawberry');
  assert.equal(api.pixelFrogBoxFruitDrop(() => 0.5).vxTiles, 0);
  // Upstream spawnFruits: rise 7 to 10 tiles/s, drift ±3 tiles/s, jitter ±0.175 tiles.
  const low = api.pixelFrogBoxFruitDrop(() => 0);
  const high = api.pixelFrogBoxFruitDrop(() => 0.9999);
  assert.ok(Math.abs(low.vyTiles + 7) < 1e-9, 'min rise 7 tiles/s');
  assert.ok(high.vyTiles < -9.99 && high.vyTiles >= -10, 'max rise just under 10 tiles/s');
  assert.ok(Math.abs(low.vxTiles + 3) < 1e-9, 'max drift left 3 tiles/s');
  assert.ok(Math.abs(low.jitterTiles + 0.175) < 1e-9, 'jitter left 0.175 tiles');
  assert.ok(Math.abs(high.jitterTiles - 0.175) < 1e-3, 'jitter right 0.175 tiles');
}

// Kinds.
for (const s of SUBTYPES) assert.equal(api.isPixelFrogBox({ subtype: s }), true, s);
assert.equal(api.isPixelFrogBox({ subtype: 'pf_fruit_apple' }), false);
assert.equal(api.isPixelFrogBox({ subtype: 'pf_trampoline' }), false);
assert.equal(api.isPixelFrogBox(null), false);

// Every frame the boxes use exists in the items atlas.
{
  const atlas = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-items.yaml');
  // The YAML keys frames as "pfpa:...", without the sheet name the tile IDs carry.
  const has = (id) => assert.ok(atlas.includes('"' + id.replace(/^pixel-frog-pixel-adventure-items:/, '') + '"'), 'missing atlas frame ' + id);
  for (const s of SUBTYPES) {
    const state = api.createPixelFrogBoxState(s);
    has(api.pixelFrogBoxFrameId(s, state));
    state.hitTimer = 0.01;
    has(api.pixelFrogBoxFrameId(s, state));
    for (const id of api.pixelFrogBoxBreakFrameIds(s)) has(id);
  }
  for (const name of api.PF_FRUIT_NAMES) has(api.pixelFrogFruitFrameId('pf_fruit_' + name, 0));
}

// Palette shows all four kinds.
{
  const panel = await read('editor/entities-panel.js');
  for (const s of SUBTYPES) assert.ok(panel.includes("subtype: '" + s + "'"), 'palette missing ' + s);
}

console.log('pixel-frog-boxes: ok');
