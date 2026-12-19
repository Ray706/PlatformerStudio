// Layout comparison only; it does not change the saved format or editor storage.
// Run: node tests/bench/memory.mjs > docs/memory-baseline.json
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const child = process.argv.includes('--sample');
if (!child) {
  const results = [];
  for (const [width, height] of [[1024, 40], [2048, 256]]) {
    for (const layout of ['nested', 'int32', 'uint16', 'mask8', 'sparse', 'chunks', 'shared-empty', 'lazy-empty']) {
      const result = execFileSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), '--sample', String(width), String(height), layout], { encoding: 'utf8' });
      results.push(JSON.parse(result));
    }
  }
  console.log(JSON.stringify({ node: process.version, platform: process.platform, note: 'Isolated processes; GC before/after; heapUsed plus arrayBuffers delta. 7 layers, 512 occupied cells per layer except explicitly empty layouts. Raw layout JSON size, not .psproj size. Not browser/device memory.', results }, null, 2));
} else {
  const width = Number(process.argv[3]);
  const height = Number(process.argv[4]);
  const layout = process.argv[5];
  const count = width * height;
  global.gc();
  const before = process.memoryUsage();
  const begin = performance.now();
  let shared;
  const layers = Array.from({ length: 7 }, () => {
    if (layout === 'lazy-empty') return null;
    if (layout === 'shared-empty') return shared ||= new Int32Array(count);
    if (layout === 'nested') return Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => y * width + x < 512 ? 'tile' : null));
    if (layout === 'sparse') return new Map(Array.from({ length: 512 }, (_, index) => [index, 'tile']));
    if (layout === 'chunks') {
      const chunks = new Map();
      for (let index = 0; index < 512; index++) {
        const x = index % width, y = Math.floor(index / width);
        const key = `${Math.floor(x / 16)},${Math.floor(y / 16)}`;
        if (!chunks.has(key)) chunks.set(key, new Int32Array(256));
        chunks.get(key)[(y % 16) * 16 + (x % 16)] = 1;
      }
      return chunks;
    }
    const Constructor = layout === 'int32' ? Int32Array : layout === 'uint16' ? Uint16Array : Uint8Array;
    const data = new Constructor(count);
    data.fill(1, 0, 512);
    return data;
  });
  const allocationMs = performance.now() - begin;
  global.gc();
  const after = process.memoryUsage();
  const json = JSON.stringify(layers, (_, value) => value instanceof Map ? [...value] : ArrayBuffer.isView(value) ? [...value] : value);
  console.log(JSON.stringify({ width, height, layers: 7, layout,
    heapBytes: Math.max(0, after.heapUsed - before.heapUsed),
    arrayBufferBytes: Math.max(0, after.arrayBuffers - before.arrayBuffers),
    jsonBytes: Buffer.byteLength(json), allocationMs: Math.round(allocationMs * 100) / 100 }));
}
