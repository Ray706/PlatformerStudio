// PR61.6 overworld progression (Lua port): the HTML rules (engine-rules.js.tpl overworldEdgeIsOpen and
// resolveOverworldProgress) are run on a set of overworld graphs, and their results are written as
// cases.lua next to overworld.lua. tests/lua-overworld-rules.py (lupa) runs the Lua rules on the same
// graphs and checks they match. Usage: node tests/lua-overworld-rules.mjs <outDir>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { buildLuaOverworld } from '../export/lua-overworld.js';
import { minifyLua, luaTableFromJson } from '../export/lua-utils.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv[2];
assert(outDir, 'usage: node tests/lua-overworld-rules.mjs <outDir>');
mkdirSync(outDir, { recursive: true });

const rulesSource = readFileSync(path.join(root, 'export/templates/engine-rules.js.tpl'), 'utf8')
  .replace(/^\s*export\s+/gm, '');
const { overworldEdgeIsOpen, resolveOverworldProgress } = new Function(rulesSource + '\nreturn { overworldEdgeIsOpen, resolveOverworldProgress };')();

const node = (id, levelId, extra = {}) => ({ id, label: id, levelId, x: 0, y: 0, locked: false, ...extra });
const base = {
  enabled: true,
  playerNodeId: 'A',
  nodes: [
    node('A', 'l1'), node('B', 'l2'), node('C', 'l3'), node('D', 'l4'), node('E', 'l5'), node('F')
  ],
  connections: [
    { from: 'A', to: 'B' },
    { from: 'A', to: 'C', requires: 'D' },
    { from: 'B', to: 'E', directed: false }
  ]
};
const authored = ['A', 'B', 'C', 'D', 'E', 'F'];

const cases = [
  { name: 'fresh save', overworld: base, cleared: [], authored: ['A'] },
  { name: 'start cleared', overworld: base, cleared: ['l1'], authored: ['A'] },
  { name: 'requirement met', overworld: base, cleared: ['l1', 'l4'], authored: ['A'] },
  { name: 'undirected from E', overworld: base, cleared: ['l5'], authored: ['A'] },
  { name: 'undirected from B', overworld: base, cleared: ['l2'], authored: ['A'] },
  { name: 'authored unlocks', overworld: base, cleared: [], authored },
  { name: 'playerNodeId not a node', overworld: { ...base, playerNodeId: 'ghost' }, cleared: [], authored: [] },
  { name: 'unknown authored id', overworld: base, cleared: [], authored: ['ghost'] },
  { name: 'connection to unknown node', overworld: { ...base, connections: [{ from: 'A', to: 'ghost' }] }, cleared: ['l1'], authored: [] },
  { name: 'empty requires string is open', overworld: { ...base, connections: [{ from: 'A', to: 'C', requires: '' }] }, cleared: ['l1'], authored: [] },
  { name: 'empty levelId never clears', overworld: { ...base, nodes: [node('A', ''), node('B', 'l2')], connections: [{ from: 'A', to: 'B' }] }, cleared: [''], authored: ['A'] },
  { name: 'directed defaults to one way', overworld: { ...base, connections: [{ from: 'B', to: 'A' }] }, cleared: ['l2'], authored: ['B'] },
  { name: 'undirected with explicit true', overworld: { ...base, connections: [{ from: 'A', to: 'B', directed: true }] }, cleared: ['l1'], authored: [] },
  { name: 'no overworld', overworld: null, cleared: ['l1'], authored: ['A'] },
  { name: 'empty overworld', overworld: { nodes: [], connections: [] }, cleared: [], authored: [] },
  { name: 'chain of requirements', overworld: { playerNodeId: 'A', nodes: [node('A', 'l1'), node('B', 'l2'), node('C', 'l3')], connections: [{ from: 'A', to: 'B', requires: 'A' }, { from: 'B', to: 'C', requires: 'B' }] }, cleared: ['l1', 'l2'], authored: [] }
];

const cleanOverworld = ow => ow ? JSON.parse(JSON.stringify(ow)) : null;

const lua = [];
for (const c of cases) {
  const clearedLevelIds = new Set(c.cleared);
  const authoredSet = new Set(c.authored);
  const result = resolveOverworldProgress(cleanOverworld(c.overworld), clearedLevelIds, authoredSet);
  const clearedNodeIds = [...result.clearedNodeIds].sort();
  const unlockedNodeIds = [...result.unlockedNodeIds].sort();
  const edges = (c.overworld?.connections || []).map(edge => ({
    edge,
    open: overworldEdgeIsOpen(edge, result.clearedNodeIds)
  }));
  lua.push({
    name: c.name,
    overworld: c.overworld,
    cleared: c.cleared,
    authored: c.authored,
    expectCleared: clearedNodeIds,
    expectUnlocked: unlockedNodeIds,
    expectEdges: edges.map(e => e.open)
  });
}

const casesLua = 'return ' + luaTableFromJson(lua) + '\n';
writeFileSync(path.join(outDir, 'overworld.lua'), minifyLua(buildLuaOverworld()));
writeFileSync(path.join(outDir, 'cases.lua'), casesLua);
console.log('lua-overworld-rules: wrote ' + cases.length + ' cases');
