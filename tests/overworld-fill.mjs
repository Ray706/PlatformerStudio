// OW27.20: overworld flood fill (utils/overworld-fill.js) is 4-connected, bounded, and
// only replaces cells that match the start value. Run: node tests/overworld-fill.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { floodFillCells } = await import(pathToFileURL(path.join(root, 'utils/overworld-fill.js')).href);

// Build a grid from rows of strings: '.' = 0, '#' = 1 (wall), letters = other tile values.
function grid(rows) {
  const height = rows.length;
  const width = rows[0].length;
  const data = rows.map(row => [...row].map(ch => (ch === '.' ? 0 : ch === '#' ? 1 : ch.charCodeAt(0))));
  return { width, height, tileAt: (x, y) => data[y][x] };
}
const key = cell => cell.tx + ',' + cell.ty;
const fillKeys = (rows, sx, sy) => {
  const g = grid(rows);
  return new Set(floodFillCells({ width: g.width, height: g.height, startX: sx, startY: sy, tileAt: g.tileAt }).map(key));
};

// 1. Fills the whole open room, stops at walls.
{
  const keys = fillKeys(['..#', '..#', '###'], 0, 0);
  assert.deepEqual([...keys].sort(), ['0,0', '0,1', '1,0', '1,1']);
}

// 2. Diagonal contact does not connect (4-connected only).
{
  const keys = fillKeys(['.#', '#.'], 0, 0);
  assert.deepEqual([...keys], ['0,0']);
}

// 3. Starting on a wall fills only walls connected to it.
{
  const keys = fillKeys(['.#.', '.#.', '.#.'], 1, 0);
  assert.deepEqual([...keys].sort(), ['1,0', '1,1', '1,2']);
}

// 4. Cells with a different value inside the region are not returned, even if enclosed.
{
  const keys = fillKeys(['....', '.a..', '....'], 0, 0);
  assert.equal(keys.has('1,1'), false, 'other-valued cell must not be filled');
  assert.equal(keys.size, 11);
}

// 5. Out-of-bounds, non-integer, and empty grids return nothing and do not throw.
{
  const g = grid(['..', '..']);
  assert.deepEqual(floodFillCells({ width: 2, height: 2, startX: -1, startY: 0, tileAt: g.tileAt }), []);
  assert.deepEqual(floodFillCells({ width: 2, height: 2, startX: 2, startY: 0, tileAt: g.tileAt }), []);
  assert.deepEqual(floodFillCells({ width: 2, height: 2, startX: 0.5, startY: 0, tileAt: g.tileAt }), []);
  assert.deepEqual(floodFillCells({ width: 0, height: 0, startX: 0, startY: 0, tileAt: g.tileAt }), []);
}

// 6. A large open grid fills every cell exactly once (no duplicates, no overflow).
{
  const width = 200;
  const height = 150;
  const cells = floodFillCells({ width, height, startX: 10, startY: 10, tileAt: () => 0 });
  assert.equal(cells.length, width * height);
  assert.equal(new Set(cells.map(key)).size, width * height);
}

console.log('overworld-fill: all checks passed');
