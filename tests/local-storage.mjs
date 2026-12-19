import assert from 'node:assert/strict';
import { readText, writeText, removeStored, readJSON, writeJSON } from '../utils/local-storage.js';
import { storage } from '../utils/storage.js';

const values = new Map();
globalThis.localStorage = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: key => values.delete(key)
};
assert.equal(readText('missing', 'fallback'), 'fallback');
assert.equal(writeText('theme', 'dark'), true);
assert.equal(readText('theme'), 'dark');
assert.equal(writeJSON('recent', ['one']), true);
assert.equal(JSON.parse(values.get('recent')).psStorageVersion, 1);
assert.deepEqual(readJSON('recent', []), ['one']);
values.set('legacy', '["old"]');
assert.deepEqual(readJSON('legacy', []), ['old']);
values.set('future', '{"psStorageVersion":999,"value":["future"]}');
assert.deepEqual(readJSON('future', []), []);
assert.equal(removeStored('theme'), true);
assert.equal(readText('theme'), null);
const warnings = [];
const warn = console.warn;
console.warn = (...args) => warnings.push(args);
try {
  values.set('bad', '{');
  assert.deepEqual(readJSON('bad', []), []);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('disabled storage'); }
  });
  assert.equal(readText('key', 'safe'), 'safe');
  assert.equal(writeText('key', 'value'), false);
  assert.equal(removeStored('key'), false);
  assert.equal(writeJSON('key', { value: 1n }), false);
  assert.equal(warnings.length, 1, 'storage failures produce only one diagnostic');
} finally {
  console.warn = warn;
  delete globalThis.localStorage;
}
// Integrity fallback must detect a same-size binary change without Web Crypto.
const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined });
try {
  const a = await storage._calculateChecksum({ bytes: new Uint8Array([1, 2]) });
  const b = await storage._calculateChecksum({ bytes: new Uint8Array([2, 1]) });
  assert.notEqual(a, b, 'fallback checksums must include bytes, not only sizes');
} finally {
  if (originalCrypto) Object.defineProperty(globalThis, 'crypto', originalCrypto);
  else delete globalThis.crypto;
}
// Queued saves own an immutable snapshot, even if the caller edits while waiting.
const save = storage._saveProjectNow;
const saved = [];
let release;
storage._saveProjectNow = async (id, data) => {
  if (id === 'first') await new Promise(resolve => { release = resolve; });
  saved.push([id, data]);
};
try {
  const first = storage.saveProject('first', { value: 1 });
  const input = { value: 2 };
  const second = storage.saveProject('second', input);
  input.value = 99;
  release();
  await Promise.all([first, second]);
  assert.deepEqual(saved, [['first', { value: 1 }], ['second', { value: 2 }]]);
} finally {
  storage._saveProjectNow = save;
}
console.log('local-storage: preferences, failures, binary integrity, and queued snapshots passed');
