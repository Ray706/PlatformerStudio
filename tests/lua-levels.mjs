// Multi-level Lua data (levels.lua): builds a project with three levels and checks the emitted module.
// Usage: node tests/lua-levels.mjs [outDir]. With outDir, also writes levels.lua there for tests/lua-levels.py (lupa).
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildLuaLevels } from '../export/lua-levels.js';
import { minifyLua } from '../export/lua-utils.js';

const mapData = {
  tileSize: 16,
  width: 4,
  height: 3,
  bgColor: '#008EFD',
  startScreenConfig: { enabled: true, startLevelId: 'lvl-b' },
  project: {
    levels: [
      { id: 'lvl-a', name: 'First', width: 4, height: 3, layers: [{ name: 'ground', visible: true, type: 'tile', data: [[1, 0, 0, 0], [1, 1, 0, 0], [1, 1, 1, 1]] }], entities: [], narrativeNodes: [] },
      { id: 'lvl-b', name: 'Second "quoted"', width: 2, height: 2, bgColor: '#FF0000', levelMusicId: 'music-1', cutsceneRecordingId: 'rec-1',
        layers: [{ name: 'ground', visible: true, type: 'tile', data: [[1, 2], [3, 4]] }],
        entities: [{ id: 'e1', type: 'goalpost', subtype: 'goal_flag', x: 1, y: 1, w: 16, h: 16, props: {} }],
        narrativeNodes: [{ id: 'n1', x: 0, y: 0 }] },
      { id: 'end', name: 'End', layers: undefined, entities: undefined }
    ]
  }
};

const src = buildLuaLevels(mapData);
assert(src.startsWith('-- levels.lua'), 'header comment');
assert(src.includes('Levels.startId = "lvl-b"'), 'start level id');
assert(src.includes('Levels.order = {'), 'order table');
assert(src.includes('["lvl-b"]'), 'ids are bracketed keys');
assert(src.includes('Second \\"quoted\\"') || src.includes('Second \\"quoted'), 'quotes in names are escaped');
assert(src.includes('function Levels.get(id)'), 'get accessor');
assert(src.includes('function Levels.exists(id)'), 'exists accessor');
assert(src.trimEnd().endsWith('return Levels'), 'module returns Levels');
assert(src.includes('widthPx=') || src.includes('["widthPx"]'), 'widthPx emitted');
assert(src.includes('["bgColor"]') || src.includes('bgColor'), 'bgColor emitted');
// The fallback: 'end' has no width/height, so it takes the project size; no layers gives an empty list.
assert(src.includes('["end"]'), 'level without layers still emitted');
assert(!src.includes('Levels.startId = nil'), 'start id set when enabled');

const off = buildLuaLevels({ ...mapData, startScreenConfig: { enabled: false, startLevelId: 'lvl-b' } });
assert(off.includes('Levels.startId = nil'), 'start id nil when start screen is disabled');

const min = minifyLua(src);
assert(min.length < src.length, 'minified output is smaller');

if (process.argv[2]) {
  mkdirSync(process.argv[2], { recursive: true });
  writeFileSync(join(process.argv[2], 'levels.lua'), min);
}
console.log('lua-levels: ok (3 levels, minified ' + min.length + ' bytes)');
