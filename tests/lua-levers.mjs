// PR61 levers and switches (Lua): builds a level with a lever, a conveyor, a switch and a switch block, and writes
// the Lua files that tests/lua-levers.py loads under lupa (Lua 5.5) to check them against engine-collisions.js.tpl
// (lever positions, B-held lock, conveyor turns, switch blocks) and engine-world-objects.js.tpl.
// Usage: node tests/lua-levers.mjs [outDir]
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildLuaEntities } from '../export/lua-entities.js';
import { buildLuaMain, buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { buildLuaLevels } from '../export/lua-levels.js';
import { buildLuaOverworld } from '../export/lua-overworld.js';
import { minifyLua } from '../export/lua-utils.js';

// Empty cells are null (as in project data); the floor is one solid tile id on the bottom row.
const air = [null, null, null, null, null, null];
const floor = [air, air, air, air, air, ['ground', 'ground', 'ground', 'ground', 'ground', 'ground']];
const level = {
  id: 'lvl-lev', name: 'Levers', width: 6, height: 6,
  layers: [{ name: 'ground', visible: true, type: 'tile', data: floor }],
  entities: [
    { id: 'sp', type: 'spawnpoint', subtype: 'start', x: 2, y: 2, w: 16, h: 16, props: {} },
    { id: 'lv', type: 'obstacle', subtype: 'lever', x: 96, y: 48, w: 16, h: 16, tileId: 'lever_left',
      props: { position: 'middle', targetFlag: 'doorOpen' } },
    { id: 'lvc', type: 'obstacle', subtype: 'lever', x: 96, y: 48, w: 16, h: 16, tileId: 'lever_left',
      props: { position: 'middle', behavior: 'conveyor', targetConveyorId: 'c1' } },
    { id: 'cv', type: 'obstacle', subtype: 'conveyor', x: 128, y: 64, w: 16, h: 16, tileId: 'belt', props: {} },
    { id: 'sw', type: 'obstacle', subtype: 'switch', x: 96, y: 48, w: 16, h: 16, tileId: 'switch_red',
      props: { color: 'red', behavior: 'switch_blocks' } },
    { id: 'sb', type: 'obstacle', subtype: 'switch_block_red', x: 4, y: 4, w: 16, h: 16, tileId: 'block_red', props: {} }
  ],
  narrativeNodes: []
};
const mapData = {
  tileSize: 16, width: 6, height: 6, bgColor: '#008EFD',
  startScreenConfig: { enabled: false },
  tileFlags: {}, tileAnimations: {}, tileAnimSpeed: {}, atlas: { files: [], mapping: {} }, sprites: [],
  entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}, characterConfigs: {}, editorZoom: 1,
  project: { activeLevelId: 'lvl-lev', overworld: { enabled: false }, levels: [level] }
};
mapData.entities = level.entities;
mapData.layers = level.layers;

const out = process.argv[2];
const files = {
  'map.lua': minifyLua(buildLuaMap(mapData)),
  'entities.lua': minifyLua(buildLuaEntities(mapData)),
  'physics.lua': minifyLua(buildLuaPhysics()),
  'levels.lua': minifyLua(buildLuaLevels(mapData)),
  'overworld.lua': minifyLua(buildLuaOverworld()),
  'main.lua': buildLuaMain(mapData)
};
assert(files['entities.lua'].includes('updateLeversAndSwitches') || files['entities.lua'].includes('pullLever'), 'entities.lua has the lever dispatch');
if (out) {
  mkdirSync(out, { recursive: true });
  for (const [name, src] of Object.entries(files)) writeFileSync(join(out, name), src);
}
console.log('lua-levers: wrote ' + Object.keys(files).length + ' files');
