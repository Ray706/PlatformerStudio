// PR35.11: canonical task index and review coverage. Fails when a review finding
// is unmapped, an overlap has no single canonical task, a canonical or mapped task
// is missing or contradicts Tasks.md status or priority, or an open task lacks
// priority, owner role, scope or next action. Run: node tests/task-index.mjs
// Source-text contract (PR60.2): checks the project tracker and docs, which are the contract under test.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = new URL('..', import.meta.url).pathname;
const read = name => readFileSync(join(root, name), 'utf8');
const tasksText = read('Tasks.md');
// Finding IDs resolve in Review.md or the archive of closed cycles (PR60.4).
const reviewText = read('Review.md') + '\n' + read('docs/archive/review-cycles-1-10.md');
const index = JSON.parse(read('docs/task-index.json'));

const TASK = /^- \[( |x|~)\] \*\*Task ([A-Za-z0-9][A-Za-z0-9.\-]*)(.*)$/;
const status = new Map();   // id -> ' ' | 'x' | '~'
const headers = new Map();  // id -> header line
const bodies = new Map();   // id -> body text (header plus indented lines)
const lines = tasksText.split('\n');
for (let k = 0; k < lines.length; k++) {
  const m = TASK.exec(lines[k]);
  if (!m) continue;
  const id = m[2].replace(/\.$/, '');
  assert.ok(!status.has(id), 'duplicate task ID in Tasks.md: ' + id);
  status.set(id, m[1]);
  headers.set(id, lines[k]);
  let end = k + 1;
  while (end < lines.length && !/^- \[( |x|~)\] \*\*Task /.test(lines[end]) && !/^## /.test(lines[end])) end++;
  bodies.set(id, lines.slice(k, end).join('\n'));
}

// 1. Every review finding cited in Review.md is mapped to a task that exists and cites it.
const findings = new Set(reviewText.match(/\bR\d{2}-\d{2}\b/g) || []);
const unmapped = [...findings].filter(id => !(id in index.reviewMappings));
assert.deepEqual(unmapped, [], 'review findings without a Phase task mapping: ' + unmapped.join(', '));
for (const [finding, task] of Object.entries(index.reviewMappings)) {
  assert.ok(status.has(task), finding + ' maps to missing task ' + task);
  assert.ok(bodies.get(task).includes(finding), finding + ' is mapped to ' + task + ', which does not cite it');
}
const stale = Object.keys(index.reviewMappings).filter(id => !findings.has(id));
assert.deepEqual(stale, [], 'mapped review findings no longer in Review.md: ' + stale.join(', '));

// 2. Each overlapping follow-up has exactly one canonical task, which exists and cites it.
for (const [follow, task] of Object.entries(index.canonicalFollowUps)) {
  assert.ok(status.has(task), follow + ' has missing canonical task ' + task);
  assert.ok(tasksText.includes(follow), follow + ' is not cited anywhere in Tasks.md');
}

// 3. The open set in Tasks.md equals the index's open items: no unmapped open work, no stale entries,
//    and an item marked done cannot still be listed as open.
const openInTasks = [...status].filter(([, s]) => s === ' ').map(([id]) => id).sort();
const openInIndex = Object.keys(index.openItems).sort();
assert.deepEqual(openInIndex.filter(id => !openInTasks.includes(id)), [], 'index lists items that are not open in Tasks.md');
assert.deepEqual(openInTasks.filter(id => !openInIndex.includes(id)), [], 'open tasks missing from the index: ' + openInTasks.filter(id => !openInIndex.includes(id)).join(', '));

// 4. Each open item has priority, owner role, scope and next action; the priority agrees with its header.
const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
const SCOPES = ['Node', 'browser', 'device', 'native', 'offline'];
for (const [id, item] of Object.entries(index.openItems)) {
  assert.ok(PRIORITIES.includes(item.priority), id + ': priority must be one of ' + PRIORITIES.join('/'));
  assert.ok(typeof item.owner === 'string' && item.owner.trim(), id + ': owner role missing');
  assert.ok(SCOPES.includes(item.scope), id + ': scope must be one of ' + SCOPES.join('/'));
  assert.ok(typeof item.nextAction === 'string' && item.nextAction.trim(), id + ': next action missing');
  const headerPriority = /\*\(([A-Za-z]+)[^)]*\)\*/.exec(headers.get(id) || '');
  if (headerPriority && PRIORITIES.includes(headerPriority[1])) {
    assert.equal(item.priority, headerPriority[1], id + ': index priority conflicts with the Tasks.md header');
  }
}

// 5. Each partial ([~]) item has the same metadata shape and priority agreement as an open item,
//    and no index entry refers to a task that is not partial.
const partialInTasks = [...status].filter(([, s]) => s === '~').map(([id]) => id).sort();
const partialInIndex = Object.keys(index.partialItems || {}).sort();
assert.deepEqual(partialInIndex.filter(id => !partialInTasks.includes(id)), [], 'partial index entries not partial in Tasks.md');
assert.deepEqual(partialInTasks.filter(id => !partialInIndex.includes(id)), [], 'partial tasks missing from the index: ' + partialInTasks.filter(id => !partialInIndex.includes(id)).join(', '));
for (const [id, item] of Object.entries(index.partialItems)) {
  assert.ok(PRIORITIES.includes(item.priority), id + ': partial priority must be one of ' + PRIORITIES.join('/'));
  assert.ok(typeof item.owner === 'string' && item.owner.trim(), id + ': partial owner role missing');
  assert.ok(SCOPES.includes(item.scope), id + ': partial scope must be one of ' + SCOPES.join('/'));
  assert.ok(typeof item.nextAction === 'string' && item.nextAction.trim(), id + ': partial next action missing');
  const headerPriority = /\*\(([A-Za-z]+)[^)]*\)\*/.exec(headers.get(id) || '');
  if (headerPriority && PRIORITIES.includes(headerPriority[1])) {
    assert.equal(item.priority, headerPriority[1], id + ': partial index priority conflicts with the Tasks.md header');
  }
}

// 5b. PR59.3: docs/open-items.json is a generated copy of the index's openItems; it must match exactly.
const openCopy = JSON.parse(read('docs/open-items.json'));
assert.deepEqual(openCopy.openItems, index.openItems, 'docs/open-items.json differs from docs/task-index.json openItems; run node tests/task-ledger.mjs --write-index');

// 6. Counts are derived from Tasks.md and reported; the open count matches the index.
const counts = { done: 0, partial: 0, open: 0 };
for (const s of status.values()) counts[s === 'x' ? 'done' : s === '~' ? 'partial' : 'open']++;
assert.equal(counts.open, Object.keys(index.openItems).length, 'open count disagrees with the index');
console.log(JSON.stringify({ ...counts, findingsMapped: findings.size, overlapsMapped: Object.keys(index.canonicalFollowUps).length, partialMapped: partialInIndex.length }));
console.log('task-index: ok');
