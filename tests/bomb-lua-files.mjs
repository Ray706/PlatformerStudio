// Writes the generated Lua module files for a bomb fixture (map + entities, no player trace).
// CLI: node tests/bomb-lua-files.mjs <fixture.json> <outDir>
import { readFile, writeFile } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLuaEntities } from '../export/lua-entities.js';
import { buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { fixtureMap } from './state-fixtures/runner.mjs';

const [file, outDir] = process.argv.slice(2);
if (process.argv[1] && import.meta.url === 'file://' + pathModule.resolve(process.argv[1])) {
  const fx = JSON.parse(await readFile(file, 'utf8'));
  const { md } = fixtureMap(fx);
  const files = { 'entities.lua': buildLuaEntities(md), 'map.lua': buildLuaMap(md), 'physics.lua': buildLuaPhysics() };
  for (const [name, text] of Object.entries(files)) await writeFile(pathModule.join(outDir, name), text);
}
