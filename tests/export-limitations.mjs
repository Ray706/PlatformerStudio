// PR61.2: execute preflight and the package builders against the complete named gap inventory.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateExportData } from '../utils/export-validation.js';
import { LUA_UNSUPPORTED_SUBTYPES, LUA_PARTIAL_SUBTYPES, LUA_UNSUPPORTED_SUBTYPE_PREFIXES, collectExportSubtypeIssues } from '../utils/export-subtypes.js';
import { buildExportLimitations, buildLuaLimitations, limitationCell } from '../export/limitations.js';
import { buildRustProjectFiles } from '../export/rust-export.js';
import { rustSubtypeSupport } from '../utils/rust-export-support.js';

const names = [...LUA_UNSUPPORTED_SUBTYPES, ...LUA_UNSUPPORTED_SUBTYPE_PREFIXES.map(p => p + 'fixture'),
  'lever', 'coin', 'bomb', 'spiny', 'clyde', 'track_saw', 'hill_bully', 'slime_block', 'snail', 'slime_wall',
  'slime_ceiling', 'lava_fireball', 'pop_up_spikes', 'kenney16_blocker', 'player', 'heart', 'star', 'spring', '1up', 'future_unknown'];
const entities = names.map((subtype, i) => ({ id: 'entity-' + i, type: 'obstacle', subtype, x: 0, y: 0 }));
const level = id => ({ id, width: 4, height: 4, tileSize: 32, layers: [], entities: structuredClone([...entities, entities[0]]) });
const mapData = { project: { activeLevelId: 'first', levels: [level('first'), level('second')] }, atlas: { files: [], mapping: {} } };
const before = JSON.stringify(mapData);
const expectedLua = [...LUA_UNSUPPORTED_SUBTYPES, ...LUA_UNSUPPORTED_SUBTYPE_PREFIXES.map(p => p + 'fixture')];

function reportRows(report) {
  return report.split('\n').filter(l => l.startsWith('| ') && !l.startsWith('| Subtype') && !l.startsWith('| ---'));
}
function checkReport(report, issues) {
  assert.deepEqual(reportRows(report), issues.map(i => '| ' + [i.subtype, i.levelId, i.support, i.message].map(limitationCell).join(' | ') + ' |'));
}
for (const format of ['lua', 'rust', 'wasm']) {
  const warnings = validateExportData({ mapData, format }).warnings.filter(i => i.code === format + '-subtype-unsupported');
  const issues = collectExportSubtypeIssues(mapData, format);
  assert.deepEqual(issues, warnings, 'preflight and report must use identical diagnostics');
  const expected = format === 'lua' ? expectedLua : names;
  assert.equal(issues.length, expected.length * 2, 'one row per subtype per level, not per entity or only the first level');
  for (const id of ['first', 'second']) {
    assert.deepEqual(issues.filter(i => i.levelId === id).map(i => i.subtype), expected);
  }
  for (const issue of issues) {
    assert.equal(issue.support, format === 'lua' ? (LUA_PARTIAL_SUBTYPES.includes(issue.subtype) ? 'partial' : 'unsupported') : rustSubtypeSupport(issue.subtype));
    assert(!issue.message.includes('undefined'), 'every partial subtype has a reason');
  }
  const report = format === 'lua' ? buildLuaLimitations(mapData)
    : buildRustProjectFiles({ name: 'Parity', mapData, format }).files['EXPORT_LIMITATIONS.md'];
  checkReport(report, warnings);
  assert(report.includes('runtime') && report.includes('parity'), 'keep target-wide caveats as well as the named table');
}
assert.equal(JSON.stringify(mapData), before, 'report/preflight generation does not mutate authored data');
assert.deepEqual(collectExportSubtypeIssues(mapData, 'html'), []);
assert.deepEqual(collectExportSubtypeIssues(undefined, 'lua'), []);
assert.deepEqual(collectExportSubtypeIssues({ project: { levels: [{ entities: [null, {}, {subtype: 1}, {subtype: ''}] }] } }, 'rust'), []);
const noWarnings = buildLuaLimitations({ project: { levels: [ {entities: [{subtype: 'coin'}]} ] } });
assert(noWarnings.includes('No named subtype warnings'));
assert(noWarnings.includes('not a guarantee'), 'an empty gap table must not imply full parity');
const rustPartial = collectExportSubtypeIssues(mapData, 'rust');
assert(rustPartial.find(i => i.subtype === 'coin').message.includes('partial'));
assert(rustPartial.find(i => i.subtype === 'future_unknown').message.includes('no subtype-specific'));
for (const format of ['rust', 'wasm']) {
  const packaged = buildRustProjectFiles({ name: 'Parity', mapData, format }).files;
  assert(packaged['src/main.rs'].includes('Simulation::new(&map, &level)'));
  assert(packaged['EXPORT_LIMITATIONS.md'].includes('same fixed-step simulation'));
  assert(packaged['EXPORT_LIMITATIONS.md'].includes('cargo run --bin fixtures'));
  assert(packaged['EXPORT_LIMITATIONS.md'].includes('does not switch the displayed level'));
}
const partial = collectExportSubtypeIssues(mapData, 'lua');
assert(partial.find(i => i.subtype === 'slime_fire').message.includes('movement'));
assert(!partial.find(i => i.subtype === 'slime_fire').message.includes('camera'));
assert(partial.find(i => i.subtype === 'paired_door').message.includes('crouch'));

// Authored labels cannot add table rows or HTML to the packaged Markdown.
const odd = 'odd|name\n<script>_x_*' + String.fromCharCode(96) + '\\';
const oddData = { project: { levels: [{ id: odd, entities: [{subtype: odd}] }] } };
const oddReport = buildExportLimitations(oddData, 'rust');
assert.equal(reportRows(oddReport).length, 1);
assert.equal(reportRows(oddReport)[0].split('|').length, 6, 'four cells only');
assert(!oddReport.includes('<script>') && oddReport.includes('&lt;script&gt;'));
assert(oddReport.includes('&#96;') && oddReport.includes('&#92;'));
// Package integration for the browser-only Lua orchestration (runtime modules are otherwise DOM-free).
const exporter = readFileSync(new URL('../export/exporter.js', import.meta.url), 'utf8');
assert(exporter.includes("files['EXPORT_LIMITATIONS.md'] = buildLuaLimitations(luaMapData)"));
console.log('export-limitations: complete named inventory, two levels, Rust/WASM packages, Lua builder, escaping and non-mutation passed');
