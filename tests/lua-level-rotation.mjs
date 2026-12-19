// PR61.5a whole-level rotation (Lua): builds a small level with a floor and writes the Lua files that
// tests/lua-level-rotation.py loads under lupa (Lua 5.5) to check the turn against engine.js.tpl.
// Usage: node tests/lua-level-rotation.mjs [outDir]
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildLuaEntities } from '../export/lua-entities.js';
import { buildLuaMain, buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { buildLuaLevels } from '../export/lua-levels.js';
import { buildLuaOverworld } from '../export/lua-overworld.js';
import { minifyLua } from '../export/lua-utils.js';

// Empty cells are null (as in project data); the floor is one solid tile id.
const air = [null, null, null, null, null, null];
const floor = [air, air, air, air, air, ['ground', 'ground', 'ground', 'ground', 'ground', 'ground']];
const level = {
  id: 'lvl-r', name: 'R', width: 6, height: 6,
  layers: [{ name: 'ground', visible: true, type: 'tile', data: floor }],
  entities: [{ id: 'sp', type: 'spawnpoint', subtype: 'start', x: 2, y: 2, w: 16, h: 16, props: {} }],
  narrativeNodes: []
};
const mapData = {
  tileSize: 16, width: 6, height: 6, bgColor: '#008EFD',
  startScreenConfig: { enabled: false },
  tileFlags: {}, tileAnimations: {}, tileAnimSpeed: {}, atlas: { files: [], mapping: {} }, sprites: [],
  entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}, characterConfigs: {}, editorZoom: 1,
  project: { activeLevelId: 'lvl-r', overworld: { enabled: false }, levels: [level] }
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
assert(files['entities.lua'].includes('Entities.rotateLevelFromTrigger'), 'entities.lua has rotateLevelFromTrigger');
assert(files['entities.lua'].includes('Entities.advanceLevelRotation'), 'entities.lua has advanceLevelRotation');
assert(files['physics.lua'].includes('isMovingWithGravity'), 'physics.lua has gravity-aware grounding');
assert(files['main.lua'].includes('Entities.applyPendingLevel()'), 'main.lua applies a pending level after the update');
if (out) {
  mkdirSync(out, { recursive: true });
  for (const [name, src] of Object.entries(files)) writeFileSync(join(out, name), src);
}
console.log('lua-level-rotation: wrote ' + Object.keys(files).length + ' files');
