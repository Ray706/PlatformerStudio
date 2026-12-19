// PR61.2: Lua and Rust exports name every entity subtype they drop.
// Checks the validator warnings, and that the list in utils/export-subtypes.js still matches the
// sources: each listed name must be missing from the Lua export and still dispatched on in the HTML templates.
import { readFileSync, readdirSync } from 'node:fs';
import { validateExportData } from '../utils/export-validation.js';
import { LUA_UNSUPPORTED_SUBTYPES, LUA_PARTIAL_SUBTYPES, LUA_UNSUPPORTED_SUBTYPE_PREFIXES, luaUnsupportedSubtype } from '../utils/export-subtypes.js';

const fail = [];
const check = (ok, message) => { if (!ok) fail.push(message); };

const level = {
  id: 'l1', width: 4, height: 4, tileSize: 32, layers: [],
  entities: [
    { id: 'a', type: 'obstacle', subtype: 'lever', x: 0, y: 0 },
    { id: 'b', type: 'item', subtype: 'coin', x: 1, y: 0 },
    { id: 'c', type: 'enemy', subtype: 'rr_fireball_up', x: 2, y: 0 },
    { id: 'd', type: 'obstacle', subtype: 'pf_platform_oscillate', x: 3, y: 0 },
    { id: 'e', type: 'spawnpoint', subtype: 'player', x: 0, y: 1 }
  ]
};
const mapData = { project: { levels: [level] } };

const lua = validateExportData({ mapData, knownTileIds: [], format: 'lua' });
const luaCodes = lua.warnings.filter(w => w.code === 'lua-subtype-unsupported').map(w => w.subtype).sort();
check(JSON.stringify(luaCodes) === JSON.stringify(['rr_fireball_up']),
  'lua warnings should name rr_fireball_up only (lever parity is complete), got ' + JSON.stringify(luaCodes));
check(lua.ok, 'subtype warnings must not block the Lua export');

const rust = validateExportData({ mapData, knownTileIds: [], format: 'rust' });
const rustCodes = rust.warnings.filter(w => w.code === 'rust-subtype-unsupported').map(w => w.subtype).sort();
check(JSON.stringify(rustCodes) === JSON.stringify(['coin', 'lever', 'pf_platform_oscillate', 'player', 'rr_fireball_up'].sort()),
  'rust should drop every entity subtype, got ' + JSON.stringify(rustCodes));

const html = validateExportData({ mapData, knownTileIds: [], format: 'html' });
check(!html.issues.some(i => i.code.includes('subtype-unsupported')), 'HTML export must not warn about subtypes');

check(luaUnsupportedSubtype('rr_fireball_down') && !luaUnsupportedSubtype('coin') && !luaUnsupportedSubtype(''),
  'luaUnsupportedSubtype prefix and empty-name handling');

// Drift guard: the list must match the sources in both directions.
const luaSource = readdirSync('export').filter(f => f.startsWith('lua-') && f.endsWith('.js'))
  .map(f => readFileSync('export/' + f, 'utf8')).join('\n');
const templateSource = readdirSync('export/templates').filter(f => f.endsWith('.js.tpl'))
  .map(f => readFileSync('export/templates/' + f, 'utf8')).join('\n');
for (const name of LUA_UNSUPPORTED_SUBTYPES) {
  if (LUA_PARTIAL_SUBTYPES.includes(name)) {
    check(luaSource.includes(name), name + ' is listed as partial but has no Lua gating source');
  } else {
    check(!luaSource.includes(name), name + ' is now in the Lua export: remove it from utils/export-subtypes.js or list it as partial');
  }
  check(templateSource.includes("'" + name + "'"), name + ' is no longer dispatched on in the HTML templates: remove it');
}
for (const prefix of LUA_UNSUPPORTED_SUBTYPE_PREFIXES) {
  check(!luaSource.includes(prefix), prefix + ' is now in the Lua export: remove it from utils/export-subtypes.js');
  check(templateSource.includes(prefix), prefix + ' is no longer dispatched on in the HTML templates: remove it');
}

if (fail.length) {
  console.error('export-subtype-support: FAIL');
  for (const f of fail) console.error('  - ' + f);
  process.exit(1);
}
console.log('export-subtype-support: ok (' + LUA_UNSUPPORTED_SUBTYPES.length + ' exact, ' + LUA_UNSUPPORTED_SUBTYPE_PREFIXES.length + ' prefix names checked)');
