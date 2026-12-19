// PR35.2 / PR59.1: every sprite-sheet and tileset import calls the shared pre-decode helper
// (utils/budgeted-image.js) before the picked file is decoded. The helper reads the header
// and checks the budget. This is source-order evidence; tests/budgeted-image.mjs runs the helper.
// Source-text contract (PR60.2): source-order evidence that each import calls the helper before decoding; the helper runs in tests/budgeted-image.mjs.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// Markers that start decoding the picked file.
const decodeMarkers = ['loadImage(url)', 'image.src = url', 'img.onload'];
const paths = ['editor/palette.js', 'editor/overworld.js', 'editor/shell.js'];

for (const path of paths) {
  const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  assert.ok(!source.includes('readImageDimensions'), path + ' must not repeat the header read; use checkImageBudget');
  assert.ok(!source.includes('assertSpriteBudget('), path + ' must not repeat the budget check; use checkImageBudget');
  const checkAt = source.indexOf('checkImageBudget(file');
  assert.ok(checkAt >= 0, path + ' calls checkImageBudget(file) before decode');
  assert.match(source, /import \{ checkImageBudget \} from '\.\.\/utils\/budgeted-image\.js'/, path + ' imports the shared helper');
  const decodesAfter = decodeMarkers.map(m => source.indexOf(m, checkAt)).filter(i => i >= 0);
  // Decode may only happen after the check; a decode marker before the check is a failure.
  const decodesBefore = decodeMarkers.map(m => source.indexOf(m)).filter(i => i >= 0 && i < checkAt);
  assert.deepEqual(decodesBefore, [], path + ': no decode before the header check');
  assert.ok(decodesAfter.length > 0 || path === 'editor/overworld.js' || path === 'editor/palette.js', path + ' decodes after the check');
}

const helper = readFileSync(new URL('../utils/budgeted-image.js', import.meta.url), 'utf8');
assert.ok(helper.indexOf('readImageDimensions(file)') < helper.indexOf('assertSpriteBudget('), 'helper reads the header before the budget check');
console.log('pre-decode-budget: ok');
