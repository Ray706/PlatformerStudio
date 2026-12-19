// PR56.2: pin the type-check scopes so a silent change of include or exclude patterns fails the
// suite. The ratchet (tests/typecheck.mjs) only compares error counts; this guards what is counted.
// tests/typecheck.tsconfig.json is the original utils/-only scope and is pinned exactly; the wider
// editor/ and export/ scope lives in tests/typecheck-wide.tsconfig.json and extends it.
// Prints each config's SHA-256 so docs/verification.md can record it.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const read = (name) => readFile(new URL('./' + name, import.meta.url), 'utf8');
const utilsText = await read('typecheck.tsconfig.json');
const wideText = await read('typecheck-wide.tsconfig.json');
const utils = JSON.parse(utilsText);
const wide = JSON.parse(wideText);
const strictText = await read('typecheck-strict.tsconfig.json');
const strict = JSON.parse(strictText);
const baseline = JSON.parse(await read('typecheck-baseline.json'));
const wideBaseline = JSON.parse(await read('typecheck-wide-baseline.json'));
const strictBaseline = JSON.parse(await read('typecheck-strict-baseline.json'));

assert.deepEqual(utils.include, ['../utils/**/*.js', 'typecheck-vendor.d.ts'], 'utils typecheck include scope changed');
assert.equal(utils.exclude, undefined, 'utils typecheck must not add an exclude');
assert.equal(utils.compilerOptions.checkJs, true, 'checkJs must stay on');
assert.equal(utils.compilerOptions.skipLibCheck, true, 'skipLibCheck must stay on');

assert.equal(wide.extends, './typecheck.tsconfig.json', 'wide config must extend the utils config');
assert.deepEqual(wide.include, [
  '../utils/**/*.js',
  '../editor/**/*.js',
  '../export/**/*.js',
  'typecheck-vendor.d.ts',
], 'wide typecheck include scope changed');
assert.deepEqual(wide.exclude, ['../export/vendor/**'], 'wide typecheck exclude scope changed');

assert.equal(strict.extends, './typecheck.tsconfig.json', 'strict config must extend the utils config');
assert.equal(strict.compilerOptions.strict, true, 'strict config must keep strict on');
assert.deepEqual(strict.include, utils.include, 'strict typecheck include scope changed');
assert.equal(strict.exclude, undefined, 'strict typecheck must not add an exclude');
// The strict program also checks the editor/ and export/ modules that utils/ imports, so its
// baseline is not limited to utils/. Only the vendor exclusion is asserted here.
for (const key of Object.keys(strictBaseline)) {
  assert.ok(!key.startsWith('export/vendor/'), 'strict baseline entry inside the vendor exclusion: ' + key);
}

const scopes = ['editor/', 'export/', 'utils/'];
for (const key of Object.keys(wideBaseline)) {
  const file = key.split('|')[0];
  assert.ok(scopes.some(s => file.startsWith(s)), 'wide baseline entry outside the checked scope: ' + key);
  assert.ok(!file.startsWith('export/vendor/'), 'wide baseline entry inside the vendor exclusion: ' + key);
}
for (const key of Object.keys(baseline)) {
  assert.ok(key.startsWith('utils/'), 'utils baseline entry outside utils/: ' + key);
}

const sha = (text) => createHash('sha256').update(text).digest('hex');
console.log('typecheck-config: scopes pinned; utils sha256 ' + sha(utilsText) + '; wide sha256 ' + sha(wideText) + '; strict sha256 ' + sha(strictText));
