// Source-text contract (PR60.2): Palette entries for each fruit name are shipped file wiring; editor/entities-panel.js imports preact and cannot load in Node.
// Pixel Frog fruit (PR34.18c): landing, wall stop, damping, pickup count, palette and atlas frames.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8');
const stripModule = (source) => source.replace(/^export\s+/gm, '').replace(/^import .*$/gm, '');

const source = stripModule(await read('export/templates/pixel-frog-fruit.js.tpl'));
const api = new Function(source + `
return {
  PF_FRUIT, PF_FRUIT_NAMES, PF_FRUIT_SUBTYPES, isPixelFrogFruit, pixelFrogFruitFrameId,
  pixelFrogFruitCollectFrameIds, pixelFrogFruitCount, pixelFrogFruitStep,
};`)();

const TS = 16;
const NAMES = ['apple', 'bananas', 'cherries', 'kiwi', 'melon', 'orange', 'pineapple', 'strawberry'];

// Recognises every fruit kind and nothing else.
for (const name of NAMES) assert.equal(api.isPixelFrogFruit({ subtype: 'pf_fruit_' + name }), true, name);
assert.equal(api.isPixelFrogFruit({ subtype: 'heart' }), false);
assert.equal(api.isPixelFrogFruit({ subtype: 'pf_fruit_durian' }), false);
assert.equal(api.PF_FRUIT_NAMES.length, 8);

// Dropped fruit lands on a tile top and stops there.
{
  const floorRow = 5; // every column of row 5 is solid
  const isSolid = (tx, ty) => ty >= floorRow;
  const body = { x: 48, y: 0, w: 16, h: 16, vx: 0, vy: 0 };
  for (let i = 0; i < 300; i++) api.pixelFrogFruitStep(body, 1 / 60, TS, isSolid);
  assert.equal(body.y, floorRow * TS - body.h, 'fruit rests on the tile top');
  assert.equal(body.vy, 0, 'vertical speed is cleared on landing');
  assert.equal(body.grounded, true);
  const restY = body.y;
  for (let i = 0; i < 120; i++) api.pixelFrogFruitStep(body, 1 / 60, TS, isSolid);
  assert.equal(body.y, restY, 'fruit stays put once landed');
}

// Fruit does not fall through a gap; it lands on the first solid row below it.
{
  const isSolid = (tx, ty) => ty === 9;
  const body = { x: 0, y: 0, w: 16, h: 16, vx: 0, vy: 0 };
  for (let i = 0; i < 600; i++) api.pixelFrogFruitStep(body, 1 / 60, TS, isSolid);
  assert.equal(body.y, 9 * TS - body.h);
}

// Gravity is 42 tiles/s^2 (16 px tiles here), applied per step.
{
  const body = { x: 0, y: -100, w: 16, h: 16, vx: 0, vy: 0 };
  api.pixelFrogFruitStep(body, 1 / 60, TS, () => false);
  assert.ok(Math.abs(body.vy - api.PF_FRUIT.gravityTiles * TS / 60) < 1e-9, 'gravity per frame');
}

// Damping: vx keeps 0.985 of itself per 1/60 s frame.
{
  const body = { x: 0, y: -100, w: 16, h: 16, vx: 60, vy: 0 };
  for (let i = 0; i < 60; i++) api.pixelFrogFruitStep(body, 1 / 60, TS, () => false);
  assert.ok(Math.abs(body.vx - 60 * Math.pow(0.985, 60)) < 1e-9, 'vx damps by 0.985 per frame');
}

// A wall at column 5 stops horizontal motion at its side.
{
  const isSolid = (tx) => tx >= 5;
  const body = { x: 48, y: 0, w: 16, h: 16, vx: 100, vy: 0 };
  for (let i = 0; i < 120; i++) api.pixelFrogFruitStep(body, 1 / 60, TS, isSolid);
  assert.ok(body.x + body.w <= 5 * TS, 'fruit stops at the wall');
  assert.equal(body.vx, 0);
}

// Pickup count: each pickup adds exactly one to the fruit count.
{
  const inventory = { pf_fruit_kiwi: 2, key_blue: 4 };
  const before = api.pixelFrogFruitCount(inventory);
  assert.equal(before, 2);
  inventory.pf_fruit_melon = (inventory.pf_fruit_melon || 0) + 1;
  assert.equal(api.pixelFrogFruitCount(inventory), before + 1);
  inventory.pf_fruit_kiwi += 1;
  assert.equal(api.pixelFrogFruitCount(inventory), before + 2);
}

// Idle frames cycle 01..17 for the right fruit; the collect pop has 6 frames.
{
  assert.equal(api.pixelFrogFruitFrameId('pf_fruit_apple', 0), 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-apple:frame-01');
  assert.equal(api.pixelFrogFruitFrameId('pf_fruit_apple', 1 / 17), 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-apple:frame-02');
  assert.equal(api.pixelFrogFruitFrameId('pf_fruit_apple', 1), 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-apple:frame-01');
  assert.equal(api.pixelFrogFruitCollectFrameIds().length, 6);
}

// Every fruit kind has a palette entry in the entities panel.
{
  const panel = await read('editor/entities-panel.js');
  for (const name of NAMES) {
    assert.ok(panel.includes("subtype: 'pf_fruit_" + name + "'"), 'palette entry for ' + name);
  }
}

// Every atlas frame the fruit uses exists in the items sheet.
{
  const yaml = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-items.yaml');
  const has = (set, frame) => yaml.includes(`"pfpa:items-fruits-${set}:frame-${String(frame).padStart(2, '0')}"`);
  for (const name of NAMES) {
    for (let i = 1; i <= 17; i++) assert.ok(has(name, i), `atlas frame ${name} ${i}`);
  }
  for (let i = 1; i <= 6; i++) assert.ok(has('collected', i), `atlas frame collected ${i}`);
}

console.log('pixel-frog-fruit: ok');
