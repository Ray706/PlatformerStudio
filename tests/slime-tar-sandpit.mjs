// Slime tar and sandpit (Phase 64): subtypes, frame tables, and runtime hook contract.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';
import {
  SLIME_TAR_FRAME_COUNT, SANDPIT_FRAME_COUNT, isSlimeTarSubtype, isSandpitSubtype,
  slimeTarFrameIds, sandpitFrameIds
} from '../utils/slime-slick.js';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');

// Tar: the Rocky Roads Tar Slime and the Kenney 16x16 Dark Slime. Sandpit: the Kenney 16x16 Yellow Slime.
assert.equal(isSlimeTarSubtype('rr_slime_tar'), true);
assert.equal(isSlimeTarSubtype('kenney16_slime_dark'), true);
assert.equal(isSlimeTarSubtype('rr_slime_blue'), false);
assert.equal(isSandpitSubtype('kenney16_slime_yellow'), true);
assert.equal(isSandpitSubtype('kenney16_slime_dark'), false);
assert.equal(isSandpitSubtype('kenney16_slime_yellow_wall'), true);
assert.equal(isSandpitSubtype('kenney16_slime_yellow_ceiling'), true);

// Frame tables match the sheets, and every frame name appears in its YAML.
assert.equal(slimeTarFrameIds().length, SLIME_TAR_FRAME_COUNT);
assert.equal(sandpitFrameIds().length, SANDPIT_FRAME_COUNT);
assert.equal(SLIME_TAR_FRAME_COUNT, 11);
assert.equal(SANDPIT_FRAME_COUNT, 19);
const tarYaml = await read('assets/tiles/spritesheet-kenney-16x16-amigaish-b2-tar.yaml');
for (const id of slimeTarFrameIds()) assert.match(tarYaml, new RegExp('name: ' + id + '$', 'm'), id);
const sandYaml = await read('assets/tiles/spritesheet-kenney-16x16-amigaish-sandpit.yaml');
for (const id of sandpitFrameIds()) assert.match(sandYaml, new RegExp('name: ' + id + '$', 'm'), id);

// Both sheets are registered under the Kenney 16x16 category.
const assets = await read('utils/assets.js');
assert.match(assets, /'kenney-16x16-amigaish-b2-tar', 'Kenney 16x16 Sprites · Amigaish B2 Tar', 16, 16, 'kenney-16x16'/);
assert.match(assets, /'kenney-16x16-amigaish-sandpit', 'Kenney 16x16 Sprites · Amigaish Sandpit', 16, 16, 'kenney-16x16'/);

// Packaging: the exporter ships the frames of each enabled option, in both export paths.
const exporter = await read('export/exporter.js');
assert.equal(exporter.split('slimeTarFrameIds().forEach').length - 1, 2);
assert.equal(exporter.split('sandpitFrameIds().forEach').length - 1, 2);

// Runtime: the enemy hook, the level reset, the player's surface and speed, and the renderer pass.
const enemies = await read('export/templates/engine-enemies.js.tpl');
assert.match(enemies, /if \(!e\._dying\) slimeOverlayTrail\(this, e\);/);
const level = await read('export/templates/engine-level.js.tpl');
assert.match(level, /this\.slimeTarTiles = new Map\(\)/);
assert.match(level, /this\.sandpitTiles = new Map\(\)/);
const obstacles = await read('export/templates/engine-pixel-frog-obstacles.js.tpl');
assert.match(obstacles, /sandpitTiles\?\.has\(col \+ ',' \+ row\)\) return \{ subtype: 'pf_sand'/);
const player = await read('export/templates/engine-player.js.tpl');
assert.match(player, /\(p\._rrSlow \|\| 1\) \* slimeTarSpeedScale\(this, p\)/);
const renderer = await read('export/templates/renderer.js.tpl');
assert.match(renderer, /drawSlimeOverlays\(this, engine, ts, performance\.now\(\)\)/);
const tpl = await read('export/templates/slime-slick.js.tpl');
assert.match(tpl, /if \(tar && !game\.slimeTarTiles\.has\(key\)\)/);
assert.match(tpl, /if \(sand && !game\.sandpitTiles\.has\(key\)\)/);
assert.match(tpl, /Math\.min\(count - 1/);
assert.match(tpl, /function drawSlimeOverlayCell\(/);
assert.match(tpl, /if \(flip\) ctx\.scale\(-1, 1\)/);
assert.match(tpl, /rot: slimeSlickRotation\(e\)|rot, start: now, flip/);

console.log('slime tar and sandpit tests passed');
