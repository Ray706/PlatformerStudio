// Slime slick (Phase 63): style table, frame names, and runtime hook contract.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';
import {
  SLIME_SLICK_STYLES, SLIME_SLICK_FRAME_COUNT, DEFAULT_SLIME_SLICK_STYLE,
  isSlimeEnemySubtype, slimeSlickStyleId, slimeSlickFrameIds
} from '../utils/slime-slick.js';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');

// Every slime enemy source counts: Kenney, Rocky Roads, Spike Sherpa, base slime.
for (const subtype of ['slime_normal', 'slime_wall', 'slime_ceiling', 'slime_fire', 'kenney16_slime_green', 'rr_slime_blue', 'rr_spike_sherpa_slime']) {
  assert.equal(isSlimeEnemySubtype(subtype), true, subtype);
}
assert.equal(isSlimeEnemySubtype('snail_normal'), false);
assert.equal(isSlimeEnemySubtype('rr_lava'), false);

assert.deepEqual(SLIME_SLICK_STYLES.map(s => s.label), ['Amigaish 2 Slime', 'Amigaish Slime', 'Amigaish B Slime', 'Amigaish B2 Slime']);
assert.equal(DEFAULT_SLIME_SLICK_STYLE, 'amigaish2');
assert.equal(slimeSlickStyleId('nope'), 'amigaish2');

// Each style has 11 frames, and every frame name appears in its sheet's YAML.
const sheetYaml = {
  amigaish2: 'assets/tiles/spritesheet-kenney-16x16-amigaish-2-slime.yaml',
  amigaish: 'assets/tiles/spritesheet-kenney-16x16-amigaish-slime.yaml',
  amigaishB: 'assets/tiles/spritesheet-kenney-16x16-amigaish-b-slime.yaml',
  amigaishB2: 'assets/tiles/spritesheet-kenney-16x16-amigaish-b2-slime.yaml'
};
for (const style of SLIME_SLICK_STYLES) {
  const ids = slimeSlickFrameIds(style.id);
  assert.equal(ids.length, SLIME_SLICK_FRAME_COUNT);
  const yaml = await read(sheetYaml[style.id]);
  for (const id of ids) assert.ok(yaml.includes('name: ' + id + '\n') || yaml.includes('name: ' + id + '\r\n') || new RegExp('name: ' + id + '$', 'm').test(yaml), id);
}

// Runtime contract: the enemy loop, the level reset, the player surface, and the renderer pass.
const enemies = await read('export/templates/engine-enemies.js.tpl');
assert.match(enemies, /isSlimeSlickEnemy\(e\) && !e\._dying\) slimeSlickTrail\(this, e\)/);
const level = await read('export/templates/engine-level.js.tpl');
assert.match(level, /this\.slimedTiles = new Map\(\)/);
const obstacles = await read('export/templates/engine-pixel-frog-obstacles.js.tpl');
assert.match(obstacles, /slimedTiles\?\.has\(col \+ ',' \+ row\)\) return \{ subtype: 'pf_ice'/);
const renderer = await read('export/templates/renderer.js.tpl');
assert.match(renderer, /drawSlimeSlicks\(this, engine\?\.slimedTiles/);
// The slick draws after the entity loop, so it sits above the entities.
assert.match(renderer, /drawEntityInternal\(0, 0\);\n\s+\}\n\s+\}\n\n\s+\/\/ Slime slicks[^\n]*\n\s+if \(!slimeSlicksDrawn\)/);
// Atlas: level entities and overworld entities both pack the slick frames.
const exporter = await read('export/exporter.js');
assert.equal(exporter.split('slimeSlickFrameIds(e.props.slimeSlickStyle)').length - 1, 1);
assert.equal(exporter.split('slimeSlickFrameIds(entity.props.slimeSlickStyle)').length - 1, 1);
const tpl = await read('export/templates/slime-slick.js.tpl');
assert.match(tpl, /game\.slimedTiles\.has|slimedTiles\.has\(key\)/);
assert.match(tpl, /SLIME_SLICK_FRAME_COUNT - 1/);

console.log('slime-slick tests passed');
