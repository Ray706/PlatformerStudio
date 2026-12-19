// Source-text contract (PR60.2): Lua/HTML parity contract: the tile sets, clamp and damage set in two generated languages are compared as text.
// PR48.1: Kenney 16x16 liquids in the Lua export must match the HTML runtime
// (rocky-roads-hazards.js.tpl): the same subtypes, the same damage set, the same
// tile names and the same cell-count clamp. Behaviour was also run in Lua 5.5.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';
import { buildLuaEntities } from '../export/lua-entities.js';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const hazards = await readFile(pathModule.join(root, 'export/templates/rocky-roads-hazards.js.tpl'), 'utf8');
const lua = buildLuaEntities({ entities: [] });

const setOf = (name) => {
  const match = hazards.match(new RegExp('const ' + name + " = new Set\\(\\[([^\\]]*)\\]\\)"));
  assert.ok(match, name + ' missing from rocky-roads-hazards.js.tpl');
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
};
const htmlLiquids = setOf('K16_LIQUID_SUBTYPES');
const htmlHurts = setOf('K16_LIQUID_HURTS');

const luaBlock = lua.slice(lua.indexOf('local K16_LIQUID_TILES = {'), lua.indexOf('local function drawK16Liquid(e)'));
const luaLiquids = [...luaBlock.matchAll(/((?:k16|kpp|k11)_[a-z_]+)=\{top=/g)].map((m) => m[1]).sort();
const luaHurts = [...luaBlock.matchAll(/K16_LIQUID_HURTS = \{([^}]*)\}/g)];
assert.equal(luaHurts.length, 1, 'one K16_LIQUID_HURTS table');
const luaHurtList = [...luaHurts[0][1].matchAll(/((?:k16|kpp|k11)_[a-z_]+)=true/g)].map((m) => m[1]).sort();

assert.deepEqual(luaLiquids, htmlLiquids, 'Lua liquid subtypes match the HTML list');
assert.deepEqual(luaHurtList, htmlHurts, 'Lua damage set matches the HTML list');

// Tile names used by the HTML liquid renderer (renderer.js.tpl drawKenneyLiquid).
for (const tile of ['kenney-pixel-platformer-16:Water-Center', 'kenney-pixel-platformer-16:Green-Sludge-Center', 'water_top', 'lava_top_low', 'lava-top', 'lava-bottom', 'lava-top-b', 'lava-bottom-b', 'water-top', 'water-bottom', 'water-top-b', 'water-bottom-b', 'oil-top', 'oil-bottom', 'slime-top', 'slime-bottom']) {
  assert.ok(luaBlock.includes("'" + tile + "'"), 'Lua tile ' + tile);
}

// Sizing clamp mirrors rrCellCount (integer, 1 to 40).
assert.ok(hazards.includes('return Math.min(40, Math.max(1, n));'), 'HTML clamp');
assert.ok(lua.includes('return math.min(40, math.max(1, n))'), 'Lua clamp');

// Lava hurts, other liquids are passive: only the hurt table gates damage.
assert.ok(lua.includes('if not K16_LIQUID_HURTS[e.subtype] or not pl or pl.invincible > 0 then return end'));

console.log('lua-liquids: ok (' + htmlLiquids.length + ' liquids, ' + htmlHurts.length + ' damaging)');
