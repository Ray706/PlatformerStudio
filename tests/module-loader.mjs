// F27.13: importWithRetry resolves real modules and names the failed module.
// Run: node tests/module-loader.mjs
// Source-text contract (PR60.2): static lint: no module may use dynamic import() outside the loader.
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { importWithRetry, importUtilModule, importModuleFrom } = await import(pathToFileURL(path.join(root, 'utils/module-loader.js')).href);

const ok = await importWithRetry(pathToFileURL(path.join(root, 'utils/sheet-metadata.js')).href, { label: 'sheet metadata' });
assert.equal(typeof ok.readSheetMetadata, 'function', 'a real module should resolve with its exports');

const missing = pathToFileURL(path.join(root, 'utils/does-not-exist.js')).href;
const started = Date.now();
await assert.rejects(
  importWithRetry(missing, { label: 'Missing helper', delayMs: 5 }),
  error => {
    assert.match(error.message, /^Missing helper could not be loaded/);
    assert.equal(error.moduleSpecifier, missing);
    assert.ok(error.cause, 'the underlying error should be kept as cause');
    return true;
  }
);
assert.ok(Date.now() - started < 5000, 'retry delay should stay short');
// PR32.11: a relative utils/ specifier resolves from module-loader.js, so callers in
// editor/ and the root get the same module instance as a static import would.
const relative = await importUtilModule('sheet-metadata.js', 'Sheet metadata');
assert.equal(typeof relative.readSheetMetadata, 'function', 'relative utils/ specifier should load');
assert.equal(
  relative.readSheetMetadata,
  ok.readSheetMetadata,
  'relative and absolute loads should share one module instance'
);

// A missing utils/ module fails with the caller's label, not a bare import error.
await assert.rejects(
  importUtilModule('does-not-exist.js', 'Storage'),
  error => {
    assert.match(error.message, /^Storage could not be loaded/);
    assert.match(error.moduleSpecifier, /utils\/does-not-exist\.js$/);
    return true;
  }
);
// importModuleFrom resolves against a caller's own URL, the way editor/shell.js loads
// its siblings: '../utils/sheet-metadata.js' from editor/ must hit the same instance.
const editorBase = pathToFileURL(path.join(root, 'editor/shell.js')).href;
const fromEditor = await importModuleFrom(editorBase, '../utils/sheet-metadata.js', 'Sheet metadata');
assert.equal(fromEditor.readSheetMetadata, ok.readSheetMetadata, 'caller-relative load should share the instance');
// PR32.11 guard: outside utils/module-loader.js, lazy loads go through the helpers, so a
// failed load always carries a label. Raw import() calls are a regression.
const fs = await import('node:fs');
const offenders = [];
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'tests', '.git'].includes(entry.name) || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(full);
    else if (/\.(js|jsx)$/.test(entry.name) && full !== path.join(root, 'utils/module-loader.js')) {
      fs.readFileSync(full, 'utf8').split('\n').forEach((line, i) => {
        if (/(^|[^A-Za-z0-9_.$])import\(/.test(line) && !/^\s*(\/\/|\*)/.test(line)) offenders.push(path.relative(root, full) + ':' + (i + 1));
      });
    }
  }
}
scan(root);
assert.deepEqual(offenders, [], 'raw import() calls outside utils/module-loader.js');
console.log('module-loader tests passed.');
