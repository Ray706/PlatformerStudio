// PR61.6 level switch (Lua): builds a two-level project, writes map.lua, entities.lua, physics.lua and levels.lua,
// then tests/lua-level-switch.py loads them under lupa (Lua 5.5) and checks the switch.
// Usage: node tests/lua-level-switch.mjs [outDir]
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildLuaEntities } from '../export/lua-entities.js';
import { buildLuaMain, buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { buildLuaLevels } from '../export/lua-levels.js';
import { buildLuaOverworld } from '../export/lua-overworld.js';
import { minifyLua } from '../export/lua-utils.js';

const layer = (name, data) => ({ name, visible: true, type: 'tile', data });
const levelA = {
  id: 'lvl-a', name: 'A', width: 4, height: 3,
  layers: [layer('a-ground', [[0, 0, 0, 0], [0, 0, 0, 0], [1, 1, 1, 1]])],
  entities: [
    { id: 'sp-a', type: 'spawnpoint', subtype: 'start', x: 1, y: 1, w: 16, h: 16, props: {} },
    { id: 'door-a', type: 'goalpost', subtype: 'bonus_door', x: 1, y: 0, w: 16, h: 16, props: { nextMapId: 'lvl-b' } }
  ],
  narrativeNodes: []
};
const levelB = {
  id: 'lvl-b', name: 'B', width: 2, height: 2,
  layers: [layer('b-ground', [[2, 2], [3, 3]])],
  entities: [
    { id: 'sp-b', type: 'spawnpoint', subtype: 'start', x: 0, y: 0, w: 16, h: 16, props: {} },
    { id: 'warp-b', type: 'logic', subtype: 'invisible_warp', x: 0, y: 0, w: 16, h: 16, props: { targetLevelId: 'missing' } },
    { id: 'flag-b', type: 'goalpost', subtype: 'bonus_door', x: 1, y: 1, w: 16, h: 16, props: {} }
  ],
  narrativeNodes: []
};
const levelC = { id: 'lvl-c', name: 'C', width: 2, height: 2, layers: [layer('c-ground', [[4, 4], [4, 4]])], entities: [], narrativeNodes: [] };
const mapData = {
  tileSize: 16, width: 4, height: 3, bgColor: '#008EFD',
  startScreenConfig: { enabled: false },
  tileFlags: {}, tileAnimations: {}, tileAnimSpeed: {}, atlas: { files: [], mapping: {} }, sprites: [],
  entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}, characterConfigs: {}, editorZoom: 1,
  project: {
    activeLevelId: 'lvl-a',
    overworld: {
      enabled: true, playerNodeId: 'n-a',
      nodes: [{ id: 'n-a', levelId: 'lvl-a', x: 0, y: 0 }, { id: 'n-b', levelId: 'lvl-b', x: 1, y: 0, locked: true }],
      connections: [{ from: 'n-a', to: 'n-b' }]
    },
    levels: [levelA, levelB, levelC]
  }
};
// invisible_warp in level A too, aimed at level C, for the warp check.
mapData.project.levels[0] = { ...levelA, entities: [...levelA.entities, { id: 'warp-a', type: 'logic', subtype: 'invisible_warp', x: 2, y: 0, w: 16, h: 16, props: { targetLevelId: 'lvl-c' } }] };
mapData.entities = mapData.project.levels[0].entities;
mapData.layers = mapData.project.levels[0].layers;

const out = process.argv[2];
const files = {
  'map.lua': minifyLua(buildLuaMap(mapData)),
  'entities.lua': minifyLua(buildLuaEntities(mapData)),
  'physics.lua': minifyLua(buildLuaPhysics()),
  'levels.lua': minifyLua(buildLuaLevels(mapData)),
  'overworld.lua': minifyLua(buildLuaOverworld()),
  'main.lua': buildLuaMain(mapData)
};
assert(files['main.lua'].includes('Entities.applyPendingLevel()'), 'main.lua applies a pending level after the update');
assert(files['entities.lua'].includes('Entities.buildLevel'), 'entities.lua has buildLevel');
assert(files['entities.lua'].includes('Entities.applyPendingLevel'), 'entities.lua has applyPendingLevel');
assert(files['map.lua'].includes('Map.applyLevel'), 'map.lua has applyLevel');
if (out) {
  mkdirSync(out, { recursive: true });
  for (const [name, src] of Object.entries(files)) writeFileSync(join(out, name), src);
}
console.log('lua-level-switch: wrote ' + Object.keys(files).length + ' files');
