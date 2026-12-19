// PR33.7: repeated activations of a destructive control must not queue a second
// confirm. Covers the runExclusive helper and that the destructive handlers use it.
// Source-text contract (PR60.2): destructive DOM handlers cannot be driven in Node; the test checks that each one calls runExclusive.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runExclusive } from '../utils/dialogs.js';

let release;
let runs = 0;
const slow = () => { runs++; return new Promise(r => { release = r; }); };

const first = runExclusive('k', slow);
const second = await runExclusive('k', slow);   // while the first is pending
assert.equal(second, undefined, 'overlapping call with the same key must be dropped');
assert.equal(runs, 1, 'handler must run once while pending');

const other = runExclusive('other', async () => 'x');
assert.equal(await other, 'x', 'a different key must not be blocked');

release('done');
assert.equal(await first, 'done');
assert.equal(await runExclusive('k', async () => 'again'), 'again', 'key must be released after settle');

await assert.rejects(runExclusive('e', async () => { throw new Error('boom'); }), /boom/);
assert.equal(await runExclusive('e', async () => 'ok'), 'ok', 'key must be released after a throw');

for (const [file, needle] of [
  ['editor/layers.js', "runExclusive(`layer-delete:"],
  ['editor/palette.js', "runExclusive(`sprite-delete:"],
  ['editor/project-panel.js', "runExclusive(`level-delete:"],
]) {
  assert.ok(readFileSync(file, 'utf8').includes(needle), file + ' must guard its destructive handler with runExclusive');
}

console.log('Busy guard test passed.');
