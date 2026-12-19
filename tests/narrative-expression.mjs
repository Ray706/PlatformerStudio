// Trust-boundary regression tests for narrative conditions (PR29.8).
// Imports the exported narrative template directly and checks that supported
// expressions evaluate correctly and unsafe input is rejected without running code.
// Run: node tests/narrative-expression.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(path.join(root, 'export/templates/narrative.js.tpl'), 'utf8');
const mod = await import('data:text/javascript,' + encodeURIComponent(source));
const { evaluateNarrativeExpression: evaluate, NarrativeManager } = mod;
const vars = { gold: 12, name: 'Ada', flag: true, zero: 0 };

// Supported behavior.
assert.equal(evaluate('gold >= 10', vars), true);
assert.equal(evaluate('gold * 2 + 1 == 25', vars), true);
assert.equal(evaluate('(gold - 2) % 5 == 0', vars), true);
assert.equal(evaluate('name == "Ada" && flag', vars), true);
assert.equal(evaluate("name == 'Bob' || !flag", vars), false);
assert.equal(evaluate('-gold < 0', vars), true);
assert.equal(evaluate('1.5 + 1.5 === 3', vars), true);
assert.equal(evaluate('true & !false', vars), true);
assert.equal(evaluate('zero != 0', vars), false);

// Unsafe or malformed input must throw (the manager turns this into false).
const rejected = [
  ['constructor', 'Unknown variable'],
  ['gold.toString', 'Unexpected'],
  ['gold[0]', 'Unexpected'],
  ['alert(1)', 'Function calls'],
  ['gold(1)', 'Function calls'],
  ['"a" + (', 'Unexpected end'],
  ['process.exit()', 'Unexpected'],
  ['1; alert(1)', 'Unexpected'],
  ['gold = 3', 'Unexpected'],
  ['`x`', 'Unexpected'],
  ['gold ? 1 : 2', 'Unexpected'],
  ['', 'Empty'],
  ['"unterminated', 'Unexpected'],
  ['__proto__', 'Unknown variable'],
  ['toString', 'Unknown variable'],
];
for (const [expr, message] of rejected) {
  assert.throws(() => evaluate(expr, vars), err => err.message.includes(message), 'expected rejection: ' + expr);
}

// Variable values that are objects or functions are not readable as expressions.
assert.throws(() => evaluate('obj', { obj: { x: 1 } }), /not a number/);

// The manager reports unsafe expressions as false instead of throwing.
const originalError = console.error;
console.error = () => {};
try {
  const manager = Object.create(NarrativeManager.prototype);
  manager.vars = vars;
  assert.equal(manager.evaluateExpression('alert(1)'), false);
  assert.equal(manager.evaluateExpression('gold > 5'), true);
  assert.equal(manager.evaluateExpression(''), true);
} finally {
  console.error = originalError;
}
console.log('Narrative expression tests passed.');
