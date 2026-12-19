// Source-text contract (PR60.2): the export templates are read as generator input only; the generated output is checked by behaviour.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { buildHTMLGame, buildGameJS } from '../export/html-builders.js';
import { buildLuaMain, buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { buildLuaEntities } from '../export/lua-entities.js';
import { buildLuaNarrative, buildLuaSounds } from '../export/lua-media.js';
import { luaTableFromJson, minifyLua } from '../export/lua-utils.js';
import { pruneEmptyLayers } from '../utils/layer-pruning.js';

const level = {
  id: 'level-one', name: 'Test', width: 2, height: 2, tileSize: 16,
  bgColor: '#123456', entities: [], narrativeNodes: [],
  layers: [
    { id: 'ground', name: 'Ground', type: 'tile', visible: true, data: [['tile', null], [null, null]] },
    { id: 'empty', name: 'Empty', type: 'tile', visible: true, data: [[null, null], [null, null]] }
  ]
};
const input = {
  ...level, project: { name: '</title><script>bad()</script>', levels: [level], recordings: [] },
  atlas: { files: ['atlas_0.png'], mapping: { tile: { ax: 0, ay: 0, aw: 16, ah: 16, atlasIndex: 0 } }, atlasWidth: 16, atlasHeight: 16 }
};
const { mapData } = pruneEmptyLayers(input);
assert.equal(input.layers.length, 2, 'output pruning must not change the save');

// Modular output: execute no game logic; compile the actual generated module.
const modular = buildHTMLGame(mapData, [], null);
assert(modular.includes('src="./game.js"'));
assert(!modular.includes('<title></title><script>bad()'));
assert(modular.includes('&lt;/title&gt;'));
const moduleSource = buildGameJS(mapData);
const syntax = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: moduleSource, encoding: 'utf8' });
assert.equal(syntax.status, 0, syntax.stderr);

// Self-contained output: parse its inline project JSON and compile the full
// real runtime bundle, not a synthetic substitute.
const stripESM = source => source.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const bundle = ['physics-core', 'audio', 'narrative', 'renderer', 'engine']
  .map(name => stripESM(readFileSync(new URL(`../export/templates/${name}.js.tpl`, import.meta.url), 'utf8'))).join('\n');
const single = buildHTMLGame(mapData, [], bundle);
assert(!single.includes('src="./game.js"'));
assert(!single.includes('bad()</script>'), 'inline JSON must escape script-closing data');
const scripts = [...single.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(match => match[1]);
assert(scripts.length > 0);
for (const script of scripts) new vm.Script(script);

// Lua builders are now imported directly, including the real serializer.
const files = {
  'main.lua': buildLuaMain(mapData), 'map.lua': buildLuaMap(mapData),
  'physics.lua': buildLuaPhysics(), 'entities.lua': buildLuaEntities(mapData),
  'narrative.lua': buildLuaNarrative(mapData), 'sounds.lua': buildLuaSounds([])
};
assert.deepEqual(Object.keys(files).sort(), ['entities.lua', 'main.lua', 'map.lua', 'narrative.lua', 'physics.lua', 'sounds.lua']);
assert(files['main.lua'].includes('function love.load()'));
assert(files['map.lua'].includes('atlas_0.png'));
assert(files['map.lua'].includes('ground'));
assert(!files['map.lua'].includes('Empty'), 'empty layers do not reach Lua output');
for (const source of Object.values(files)) assert(minifyLua(source).length > 0);
assert.equal(minifyLua('local a = 1 - -2 -- comment\n return a'), 'local a = 1 - -2 return a');
assert.equal(minifyLua('local s = [=[ -- literal\n text ]=] --[==[ comment ]==]\n return s'), 'local s = [=[ -- literal\n text ]=] return s');
assert.equal(luaTableFromJson({ end: 1, 'a"\n': '\0\r\n' }), '{\n  ["end"]=1,\n  ["a\\"\\010"]="\\000\\013\\010"\n}');
console.log('export-builders: modular HTML, self-contained runtime, Lua files, and escaping passed');
