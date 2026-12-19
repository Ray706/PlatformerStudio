// Source-text contract (PR60.2): Checks the order of calls inside renderer.js.tpl (sampling is re-applied at the start of render); the renderer runs only in a browser.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

// PR33.13: resizing a canvas or losing its context resets smoothing to on, which blurs pixel art.
// The preview renderer must re-apply its sampling every frame, not only in the constructor.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(path.join(root, 'export/templates/renderer.js.tpl'), 'utf8');
const body = source.replace(/^export class Renderer/m, 'class Renderer');
const Renderer = new Function(body + '\nreturn Renderer;')();

function fakeCanvas() {
  const ctx = { imageSmoothingEnabled: true, imageSmoothingQuality: 'low' };
  return { width: 64, height: 64, getContext: () => ctx, ctx };
}

for (const [mode, expectSmoothing] of [['nearest', false], ['bicubic', true]]) {
  const canvas = fakeCanvas();
  const renderer = new Renderer(canvas, {}, 16, { img: null, mapping: {} }, mode);
  assert.equal(canvas.ctx.imageSmoothingEnabled, expectSmoothing, mode + ': constructor sets sampling');
  // Simulated context reset (for example after canvas.width is assigned): smoothing reverts to on.
  canvas.ctx.imageSmoothingEnabled = true;
  renderer._applySampling();
  assert.equal(canvas.ctx.imageSmoothingEnabled, expectSmoothing, mode + ': sampling is re-applied');
}

const renderBody = source.slice(source.indexOf('  render(map, camera'));
const firstLines = renderBody.split('\n').slice(0, 12).join('\n');
assert.ok(/this\._applySampling\(\);/.test(firstLines), 'render() must re-apply sampling at the start of each frame');

console.log('pixel-art-sampling: all checks passed');
