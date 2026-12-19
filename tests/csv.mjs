// PR31.12: CSV round-trip and malformed-input contracts for the interaction sheets.
import assert from 'node:assert/strict';
import { parseCsv, parseCsvDetailed, toCsv } from '../utils/csv.js';

// Round-trip: commas, quotes, embedded newlines survive toCsv -> parseCsv.
const table = [
  ['attack', 'all', 'note'],
  ['power_stomp', 'true', 'plain'],
  ['spin', 'false', 'has, comma'],
  ['star', 'true', 'say "hi"'],
  ['bump_block', 'false', 'line one\nline two'],
];
const text = toCsv(table);
assert.deepEqual(parseCsv(text), table);

// CRLF and bare CR line endings parse the same as LF.
assert.deepEqual(parseCsv('a,b\r\nc,d\r\n'), [['a', 'b'], ['c', 'd']]);
assert.deepEqual(parseCsv('a,b\rc,d'), [['a', 'b'], ['c', 'd']]);

// Blank lines are dropped; cells are trimmed; empty cells are kept.
assert.deepEqual(parseCsv('  a , b \n\n\n c,,d\n'), [['a', 'b'], ['c', '', 'd']]);

// Unterminated quotes are an error with no partial rows, so the caller can refuse the file.
const broken = parseCsvDetailed('attack,all\nspin,"true\nstar,false\n');
assert.deepEqual(broken.rows, []);
assert.match(broken.error, /Unterminated quoted cell after row 2/);
assert.equal(parseCsvDetailed('a,b\n').error, null);

// Short rows are returned as-is; the sheet applier decides what is missing.
assert.deepEqual(parseCsv('a,b,c\nd\n'), [['a', 'b', 'c'], ['d']]);

// Empty input yields no rows.
assert.deepEqual(parseCsv(''), []);
assert.deepEqual(parseCsv('\n\n'), []);

console.log('CSV tests passed.');
