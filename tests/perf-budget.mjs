// PR31.10: timing samples are bounded, record failures, and flag budget overruns.
import assert from 'node:assert/strict';
import { recordTiming, measureAsync, measureSync, getTimingSummary, clearTimings } from '../utils/perf-budget.js';

clearTimings();
for (let i = 0; i < 30; i++) recordTiming('serialize-map', i);
const summary = getTimingSummary()['serialize-map'];
assert.equal(summary.count, 20, 'ring keeps the newest 20 samples');
assert.equal(summary.maxMs, 29);
assert.equal(summary.budgetMs, 250);
assert.equal(summary.overBudget, false);

recordTiming('export-zip', 5000);
assert.equal(getTimingSummary()['export-zip'].overBudget, true);

// A process that throws still records its sample and rethrows.
await assert.rejects(measureAsync('custom-task', async () => { throw new Error('boom'); }), /boom/);
assert.equal(getTimingSummary()['custom-task'].count, 1);
assert.equal(getTimingSummary()['custom-task'].budgetMs, null);

assert.equal(measureSync('custom-sync', () => 42), 42);
assert.equal(getTimingSummary()['custom-sync'].count, 1);

clearTimings();
assert.deepEqual(getTimingSummary(), {});
console.log('Perf budget tests passed.');
