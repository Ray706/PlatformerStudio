// PR35.9 (Node slice): archives produced from the real export builders are reopened by an
// independent reader (Python zipfile, not JSZip) and every internal reference must resolve.
// Browser-only stages (asset fetch, bitmap/Blob cleanup, modal) are NOT covered here.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from '../vendor/jszip.min.js';
import { buildHTMLGame, buildGameJS } from '../export/html-builders.js';
import { buildLuaMain, buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { buildLuaLevels } from '../export/lua-levels.js';
import { buildLuaOverworld } from '../export/lua-overworld.js';
import { buildLuaEntities } from '../export/lua-entities.js';
import { buildLuaNarrative, buildLuaSounds } from '../export/lua-media.js';
import { minifyLua } from '../export/lua-utils.js';
import { pruneEmptyLayers } from '../utils/layer-pruning.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const level = {
  id: 'level-one', name: 'Test', width: 2, height: 2, tileSize: 16,
  bgColor: '#123456', entities: [], narrativeNodes: [],
  layers: [
    { id: 'ground', name: 'Ground', type: 'tile', visible: true, data: [['tile', null], [null, null]] },
    { id: 'empty', name: 'Empty', type: 'tile', visible: true, data: [[null, null], [null, null]] }
  ]
};
const input = {
  ...level, project: { name: 'Zip Check', levels: [level], recordings: [] },
  atlas: { files: ['atlas_0.png'], mapping: { tile: { ax: 0, ay: 0, aw: 16, ah: 16, atlasIndex: 0 } }, atlasWidth: 16, atlasHeight: 16 }
};
const { mapData } = pruneEmptyLayers(input);
const html = buildHTMLGame(mapData, [], null);
const lua = {
  'main.lua': minifyLua(buildLuaMain(mapData)), 'map.lua': minifyLua(buildLuaMap(mapData)),
  'physics.lua': minifyLua(buildLuaPhysics()), 'entities.lua': minifyLua(buildLuaEntities(mapData)),
  'narrative.lua': minifyLua(buildLuaNarrative(mapData)), 'sounds.lua': minifyLua(buildLuaSounds([])),
  'levels.lua': minifyLua(buildLuaLevels(mapData)), 'overworld.lua': minifyLua(buildLuaOverworld())
};
const modularFiles = { 'index.html': html, 'game.js': buildGameJS(mapData), 'README.md': 'readme' };
const luaFiles = { ...lua, 'README.md': 'readme' };

// Build archives exactly as the exporter does (JSZip, DEFLATE level 6).
async function zipBytes(files) {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) zip.file(name, content);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

const dir = mkdtempSync(path.join(tmpdir(), 'zip-check-'));
try {
  const modularZip = path.join(dir, 'modular.zip');
  const luaZip = path.join(dir, 'lua.zip');
  writeFileSync(modularZip, await zipBytes(modularFiles));
  writeFileSync(luaZip, await zipBytes(luaFiles));

  // Independent reader: Python zipfile reads names, CRCs and contents from the raw bytes.
  const reader = `
import json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
bad = z.testzip()
out = {"names": z.namelist(), "bad": bad, "files": {n: z.read(n).decode("utf-8") for n in z.namelist()}}
print(json.dumps(out))
`;
  const readArchive = file => {
    const r = spawnSync('python3', ['-c', reader, file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };

  // Modular: index.html references ./game.js, which must be in the archive and parse.
  const mod = readArchive(modularZip);
  assert.equal(mod.bad, null, 'CRC check must pass for every entry');
  assert.deepEqual([...mod.names].sort(), ['README.md', 'game.js', 'index.html']);
  assert(mod.files['index.html'].includes('src="./game.js"'), 'index.html must reference game.js');
  for (const ref of [...mod.files['index.html'].matchAll(/src="\.\/([^"]+)"/g)].map(m => m[1])) {
    assert(mod.names.includes(ref), 'broken reference in archive: ' + ref);
  }
  const syntax = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: mod.files['game.js'], encoding: 'utf8' });
  assert.equal(syntax.status, 0, 'game.js in the archive must parse: ' + syntax.stderr);
  assert.equal(JSON.stringify(mod.files['game.js']), JSON.stringify(buildGameJS(mapData)), 'archived bytes match the builder output');

  // Lua: every module main.lua requires must exist in the archive.
  const lu = readArchive(luaZip);
  assert.equal(lu.bad, null);
  for (const name of Object.keys(lua)) assert(lu.names.includes(name), 'missing ' + name);
  const required = [...lu.files['main.lua'].matchAll(/require\(?["']([\w.]+)["']\)?/g)].map(m => m[1].replace(/\./g, '/') + '.lua');
  assert.equal(required.length, 5, 'main.lua must require map, entities, sounds, narrative and levels');
  for (const ref of required) assert(lu.names.includes(ref), 'main.lua requires missing ' + ref);
  assert(lu.files['map.lua'].includes('atlas_0.png'), 'map.lua must reference the atlas file');
  assert(!lu.files['map.lua'].includes('Empty'), 'empty layers stay out of the archive');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log('zip-structure: modular and Lua archives reopen with an independent reader; references resolve');
