// Source-text contract (PR60.2): Palette entries and the spike atlas entry layout are shipped file wiring; editor/entities-panel.js imports preact and cannot load in Node.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const rectsOverlap = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const hazardSource = stripModule(await read('export/templates/pixel-frog-hazards.js.tpl'));
const { isPixelFrogSpike, pixelFrogSpikeRect } = new Function(hazardSource + '\nreturn { isPixelFrogSpike, pixelFrogSpikeRect };')();

const TS = 16;
const SUBTYPES = ['pf_spikes_up', 'pf_spikes_down', 'pf_spikes_left', 'pf_spikes_right'];

// Subtypes: the four orientations are spikes, nothing else is.
for (const subtype of SUBTYPES) assert.equal(isPixelFrogSpike({ subtype }), true, subtype);
for (const subtype of ['spikes', 'rr_spikes', 'rr_spikes_b', 'stomper_spikes_up', 'pop_up_spikes', 'pf_saw', 'pf_spikes', '']) {
  assert.equal(isPixelFrogSpike({ subtype }), false, subtype + ' is not a Pixel Frog spike');
}
assert.equal(isPixelFrogSpike(null), false);
assert.equal(isPixelFrogSpike({}), false);

// Kill area: exactly the placed 16x16 cell, for every orientation.
for (const subtype of SUBTYPES) {
  const cell = { subtype, x: 32, y: 48, w: TS, h: TS };
  assert.deepEqual(pixelFrogSpikeRect(cell), { x: 32, y: 48, w: TS, h: TS }, subtype + ' covers the full cell');
}

// Overlap behaviour at the edges of the cell.
const cell = pixelFrogSpikeRect({ subtype: 'pf_spikes_up', x: 32, y: 48, w: TS, h: TS });
const player = (x, y) => ({ x, y, w: 12, h: 14 });
assert.equal(rectsOverlap(player(32 + 2, 48 + 2), cell), true, 'inside the cell hurts');
assert.equal(rectsOverlap(player(32 - 12, 48 + 2), cell), false, 'flush left of the cell is safe');
assert.equal(rectsOverlap(player(32 + TS, 48 + 2), cell), false, 'right of the cell is safe');
assert.equal(rectsOverlap(player(32 + 2, 48 - 14), cell), false, 'flush above the cell is safe');
assert.equal(rectsOverlap(player(32 + 2, 48 + TS), cell), false, 'below the cell is safe');

// Atlas: the spike sheet holds one 16x16 frame per direction, laid out
// left to right as up, down, left, right, and its PNG is 64x16.
const sheetYaml = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-spikes.yaml');
['up', 'down', 'left', 'right'].forEach((variant, i) => {
  const name = 'pfpa:spikes-' + variant + ':frame-01';
  const block = sheetYaml.split('- name: "' + name + '"')[1];
  assert.ok(block, name + ' is in the spike sheet');
  const entry = block.slice(0, 120);
  assert.match(entry, /width: 16\n/, name + ' is 16 wide');
  assert.match(entry, /height: 16\n/, name + ' is 16 tall');
  assert.ok(entry.includes('x: ' + (i * 16) + '\n'), name + ' sits at x ' + (i * 16));
});
const png = await readFile(pathModule.join(root, 'assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-spikes.png'));
assert.equal(png.readUInt32BE(16), 64, 'spike sheet PNG is 64 wide');
assert.equal(png.readUInt32BE(20), 16, 'spike sheet PNG is 16 tall');

// Palette: four entries, each pointing at its own sheet frame and the Pixel Frog source.
const panel = await read('editor/entities-panel.js');
for (const [subtype, variant] of [['pf_spikes_up', 'up'], ['pf_spikes_down', 'down'], ['pf_spikes_left', 'left'], ['pf_spikes_right', 'right']]) {
  const line = panel.split('\n').find(l => l.includes("subtype: '" + subtype + "'"));
  assert.ok(line, subtype + ' has a palette entry');
  assert.ok(line.includes("defaultTileId: 'pixel-frog-pixel-adventure-spikes:pfpa:spikes-" + variant + ":frame-01'"), subtype + ' uses its sheet frame');
  assert.ok(line.includes("source: 'Pixel Frog'"), subtype + ' is in the Pixel Frog source');
}

// Wiring: the HTML damage loop and the Lua export both use the full-cell rect.
const engine = await read('export/templates/engine-collisions.js.tpl') + '\n' + await read('export/templates/engine-stomper.js.tpl') + '\n' + await read('export/templates/engine-interactions.js.tpl') + '\n' + await read('export/templates/engine-player.js.tpl') + '\n' + await read('export/templates/engine-level.js.tpl');
assert.ok(engine.includes('} else if (isPixelFrogSpike(obstacle)) {\n          hazardRect = pixelFrogSpikeRect(obstacle);'), 'engine damage loop uses the Pixel Frog rect');
const lua = await read('export/lua-entities.js');
assert.ok(lua.includes("elseif string.match(e.subtype or '', '^pf_spikes_') then\n        local spikeHit = {x=e.x, y=e.y, w=e.w, h=e.h}"), 'Lua export uses the full-cell rect');

console.log('pixel-frog-spikes: all checks passed');
