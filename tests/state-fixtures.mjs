// PR61.6: each shared state fixture is well formed, and its HTML run matches its expect block.
// The Lua run of the same fixtures is tests/state-fixtures.py (lupa, Lua 5.5).
import assert from 'node:assert/strict';
import { loadFixtures, validateFixture, runHtml, checkExpect, expandInputs } from './state-fixtures/runner.mjs';

const fixtures = await loadFixtures();
assert(fixtures.length >= 3, 'expected at least 3 state fixtures, found ' + fixtures.length);
for (const fx of fixtures) {
  assert.deepEqual(validateFixture(fx), [], fx.file + ' is malformed');
  const trace = await runHtml(fx);
  assert.equal(trace.length, expandInputs(fx).length, fx.id + ' trace length');
  assert.deepEqual(checkExpect(fx, trace), [], fx.id + ' HTML run matches its expect block');
}
console.log('state-fixtures: ' + fixtures.length + ' fixtures, HTML runs match their expect blocks');
