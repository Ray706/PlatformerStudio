// Regression (PR54.6 type-check finding): Navigation.getPath's grounded jump-arc branch
// scored its landing tile with an undefined name `neighbor`, so any grounded enemy path
// that reached a jump arc threw a ReferenceError. This suite drives that branch.
import assert from 'node:assert/strict';
import { Navigation } from '../utils/navigation.js';

// 9 wide, 7 high. Floor at y = 6. A one-tile wall at x = 4 (y = 5) blocks walking.
const width = 9;
const height = 7;
const solid = (x, y) => y >= 6 || (x === 4 && y === 5);
const start = { x: 2, y: 5 };
const end = { x: 6, y: 5 };

const path = Navigation.getPath(start, end, width, height, solid, {
  maxJumpHeight: 2,
  maxJumpDistance: 2,
  isGrounded: true
});
assert.ok(Array.isArray(path) && path.length > 1, 'grounded jump arcs find a path around the wall');
assert.deepEqual(path[0], start);
assert.deepEqual(path[path.length - 1], end);
for (const step of path) assert.equal(solid(step.x, step.y), false, 'path never enters a solid tile');

// Without jump arcs the same wall blocks the route only if no detour exists; keep the
// result well-defined for both calls.
const walkOnly = Navigation.getPath(start, end, width, height, solid, {});
assert.ok(walkOnly === null || Array.isArray(walkOnly), 'walk-only search returns a path or null');

console.log('navigation-jump-arcs: grounded jump-arc pathing passed');
