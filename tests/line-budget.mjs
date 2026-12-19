// PR60.3 / R23-06: editor modules over the line threshold must have a ceiling in docs/line-budgets.json.
// A ceiling can only go down: it may not exceed its baseline, a file may not grow past its ceiling, and a
// ceiling may not sit more than the slack above the file (lower it after a shrink). A new large editor module
// without a ceiling fails too. The pure checker is exercised with synthetic inputs before the real repository run.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import assert from 'node:assert/strict';

const root = new URL('..', import.meta.url).pathname;

// Lines in a file: the number of newline-terminated lines (a trailing newline does not add one).
export function countLines(text) {
  if (text.length === 0) return 0;
  return text.endsWith('\n') ? text.split('\n').length - 1 : text.split('\n').length;
}

// Returns a list of problems. oversized: editor files over the threshold. counts: file -> line count.
export function checkLineBudgets(budgets, counts, oversized) {
  const problems = [];
  const { threshold, slack, files } = budgets;
  for (const file of oversized) {
    if (!files[file]) problems.push(file + ' is over ' + threshold + ' lines and has no ceiling in docs/line-budgets.json');
  }
  for (const [file, entry] of Object.entries(files)) {
    const lines = counts[file];
    if (lines === undefined) { problems.push(file + ' is in the budget but does not exist'); continue; }
    if (lines > entry.ceiling) problems.push(file + ' grew to ' + lines + ' lines, past its ceiling of ' + entry.ceiling);
    if (entry.ceiling > entry.baseline) problems.push(file + ' ceiling ' + entry.ceiling + ' is above its baseline ' + entry.baseline + ' (ceilings can only be lowered)');
    if (entry.ceiling - lines > slack) problems.push(file + ' is ' + lines + ' lines but its ceiling is ' + entry.ceiling + '; lower the ceiling to within ' + slack + ' lines');
  }
  return problems;
}

// Self-test: the checker must fail on each rule and pass on a clean state.
{
  const budgets = { threshold: 1200, slack: 50, files: { 'editor/a.js': { ceiling: 1300, baseline: 1300 } } };
  const oversizedA = ['editor/a.js'];
  assert.deepEqual(checkLineBudgets(budgets, { 'editor/a.js': 1290 }, oversizedA), [], 'clean file passes');
  assert.equal(checkLineBudgets(budgets, { 'editor/a.js': 1301 }, oversizedA).length, 1, 'growth past the ceiling fails');
  assert.equal(checkLineBudgets(budgets, { 'editor/a.js': 1200 }, oversizedA).length, 1, 'a shrink without a lowered ceiling fails');
  assert.equal(checkLineBudgets(budgets, { 'editor/a.js': 1290, 'editor/b.js': 1500 }, ['editor/a.js', 'editor/b.js']).length, 1, 'an unbudgeted large module fails');
  assert.equal(checkLineBudgets(budgets, {}, oversizedA).length, 1, 'a missing budgeted file fails');
  const raised = { threshold: 1200, slack: 50, files: { 'editor/a.js': { ceiling: 1310, baseline: 1300 } } };
  assert.equal(checkLineBudgets(raised, { 'editor/a.js': 1290 }, oversizedA).length, 1, 'a ceiling above its baseline fails');
  assert.equal(countLines('a\nb\n'), 2, 'trailing newline is not a line');
  assert.equal(countLines('a\nb'), 2, 'last line without newline counts');
}

const budgets = JSON.parse(readFileSync(join(root, 'docs/line-budgets.json'), 'utf8'));
const editorDir = join(root, 'editor');
const counts = {};
const oversized = [];
for (const name of readdirSync(editorDir)) {
  if (!name.endsWith('.js')) continue;
  const file = relative(root, join(editorDir, name)).split('\\').join('/');
  const lines = countLines(readFileSync(join(editorDir, name), 'utf8'));
  counts[file] = lines;
  if (lines > budgets.threshold) oversized.push(file);
}
for (const file of Object.keys(budgets.files)) {
  if (counts[file] === undefined) {
    try { counts[file] = countLines(readFileSync(join(root, file), 'utf8')); } catch { /* reported as missing */ }
  }
}
const problems = checkLineBudgets(budgets, counts, oversized);
assert.deepEqual(problems, [], 'line budgets hold:\n' + problems.join('\n'));
console.log('line-budget: ' + oversized.length + ' editor modules over ' + budgets.threshold + ' lines, all within their ceilings');
