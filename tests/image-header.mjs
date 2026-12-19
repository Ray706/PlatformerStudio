// PR35.2: sprite sheet sizes are read from file headers without decoding.
// Run: node tests/image-header.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { parseImageHeader, readImageDimensions, IMAGE_HEADER_BYTES } =
  await import(pathToFileURL(path.join(root, 'utils/image-header.js')).href);

// Hand-built headers, so edge cases are not limited to what an encoder writes.
const bytes = (...parts) => Uint8Array.from(parts.flat());
const ascii = text => [...text].map(c => c.charCodeAt(0));
const be16 = n => [(n >> 8) & 255, n & 255];
const be32 = n => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const le16 = n => [n & 255, (n >> 8) & 255];
const le24 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
const le32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];

const png = (w, h) => bytes([0x89], ascii('PNG\r\n\x1a\n'), be32(13), ascii('IHDR'), be32(w), be32(h), [8, 6, 0, 0, 0]);
const gif = (w, h) => bytes(ascii('GIF89a'), le16(w), le16(h), [0, 0, 0]);
const webpVp8x = (w, h) => bytes(ascii('RIFF'), [0, 0, 0, 0], ascii('WEBP'), ascii('VP8X'), [10, 0, 0, 0], [0x10, 0, 0, 0], le24(w - 1), le24(h - 1));
const webpVp8l = (w, h) => bytes(ascii('RIFF'), [0, 0, 0, 0], ascii('WEBP'), ascii('VP8L'), [5, 0, 0, 0], [0x2f], le32((w - 1) | ((h - 1) << 14)));
const webpVp8 = (w, h) => bytes(ascii('RIFF'), [0, 0, 0, 0], ascii('WEBP'), ascii('VP8 '), [10, 0, 0, 0], [0x10, 0, 0], [0x9d, 0x01, 0x2a], le16(w), le16(h));
// APP0, a 2000-byte COM segment, fill bytes before the frame header, then SOF.
const jpeg = (w, h, sofMarker = 0xc0) => bytes([0xff, 0xd8], [0xff, 0xe0], be16(16), ascii('JFIF\0'), [1, 1, 0, 0, 1, 0, 1, 0, 0],
  [0xff, 0xfe], be16(2002), new Array(2000).fill(0x41),
  [0xff, 0xff, sofMarker], be16(17), [8], be16(h), be16(w), [3, 1, 0x22, 0, 2, 0x11, 0, 3, 0x11, 0],
  [0xff, 0xda], be16(2), [0xff, 0xd9]);

const sizes = [[1, 1], [37, 19], [8193, 3], [640, 480]];
for (const [w, h] of sizes) {
  assert.deepEqual(parseImageHeader(png(w, h)), { width: w, height: h }, 'png ' + w + 'x' + h);
  assert.deepEqual(parseImageHeader(gif(w, h)), { width: w, height: h }, 'gif ' + w + 'x' + h);
  assert.deepEqual(parseImageHeader(webpVp8x(w, h)), { width: w, height: h }, 'vp8x ' + w + 'x' + h);
  assert.deepEqual(parseImageHeader(webpVp8l(w, h)), { width: w, height: h }, 'vp8l ' + w + 'x' + h);
  assert.deepEqual(parseImageHeader(webpVp8(w, h)), { width: w, height: h }, 'vp8 ' + w + 'x' + h);
  assert.deepEqual(parseImageHeader(jpeg(w, h)), { width: w, height: h }, 'jpeg ' + w + 'x' + h);
  assert.deepEqual(parseImageHeader(jpeg(w, h, 0xc2)), { width: w, height: h }, 'progressive jpeg ' + w + 'x' + h);
}

// Refusals: anything unreadable returns null, so the caller decodes and the post-decode check applies.
assert.equal(parseImageHeader(bytes(ascii('not an image at all'))), null);
assert.equal(parseImageHeader(new Uint8Array(0)), null);
assert.equal(parseImageHeader(png(0, 10)), null, 'zero width');
assert.equal(parseImageHeader(png(10, 0)), null, 'zero height');
assert.equal(parseImageHeader(png(10, 10).slice(0, 20)), null, 'truncated png');
assert.equal(parseImageHeader(bytes([0x89], ascii('PNG\r\n\x1a\n'), be32(13), ascii('IDAT'), be32(5), be32(5), [8, 6, 0, 0, 0])), null, 'png without IHDR');
assert.equal(parseImageHeader(jpeg(10, 10).slice(0, 30)), null, 'truncated jpeg');
assert.equal(parseImageHeader(bytes([0xff, 0xd8], [0xff, 0xda], be16(2), [0xff, 0xc0], be16(17), [8], be16(10), be16(10))), null, 'scan before frame header');
assert.equal(parseImageHeader(bytes([0xff, 0xd8], [0x00, 0x00, 0xff, 0xc0], be16(17), [8], be16(10), be16(10))), null, 'junk between markers');
const badVp8l = webpVp8l(10, 10); badVp8l[20] = 0x2e;
assert.equal(parseImageHeader(badVp8l), null, 'vp8l without signature byte');
const badVp8 = webpVp8(10, 10); badVp8[23] = 0x00;
assert.equal(parseImageHeader(badVp8), null, 'vp8 without start code');

// Real encoder output, written by Pillow (tests/fixtures/image-headers).
const fixtureDir = path.join(root, 'tests/fixtures/image-headers');
const fixtures = {
  'png-37x19.png': [37, 19],
  'jpeg-45x23-progressive-icc.jpg': [45, 23],
  'gif-13x7.gif': [13, 7],
  'webp-lossy-33x21.webp': [33, 21],
  'webp-lossless-33x21.webp': [33, 21],
  'webp-alpha-33x21.webp': [33, 21],
};
for (const [name, [w, h]] of Object.entries(fixtures)) {
  const data = readFileSync(path.join(fixtureDir, name));
  assert.deepEqual(parseImageHeader(new Uint8Array(data)), { width: w, height: h }, 'fixture ' + name);
  const dims = await readImageDimensions(new Blob([data]));
  assert.deepEqual(dims, { width: w, height: h }, 'blob ' + name);
}

// Data URLs: base64 is read from its prefix only.
const bigPng = new Uint8Array(3 * 1024 * 1024);
bigPng.set(png(4096, 4097));
const dataUrl = 'data:image/png;base64,' + Buffer.from(bigPng).toString('base64');
assert.deepEqual(await readImageDimensions(dataUrl), { width: 4096, height: 4097 }, 'base64 data URL');
assert.equal(await readImageDimensions('data:image/png,%89PNG'), null, 'non-base64 data URL');

// URLs: the stream is cancelled once the header budget is read.
const originalFetch = globalThis.fetch;
let pulled = 0;
const total = 3 * 1024 * 1024;
const body = new ReadableStream({
  pull(controller) {
    if (pulled >= total) return controller.close();
    const chunk = new Uint8Array(64 * 1024);
    if (pulled === 0) chunk.set(png(40, 30));
    pulled += chunk.length;
    controller.enqueue(chunk);
  },
});
try {
  globalThis.fetch = async () => new Response(body, { status: 200 });
  assert.deepEqual(await readImageDimensions('assets/tiles/example.png'), { width: 40, height: 30 }, 'url stream');
  assert.ok(pulled <= IMAGE_HEADER_BYTES + 2 * 64 * 1024, 'read stopped near the header budget, pulled ' + pulled);

  globalThis.fetch = async () => new Response(null, { status: 404 });
  assert.equal(await readImageDimensions('missing.png'), null, 'http error');

  globalThis.fetch = async () => { throw new TypeError('network down'); };
  assert.equal(await readImageDimensions('offline.png'), null, 'network failure');
} finally {
  globalThis.fetch = originalFetch;
}

assert.equal(await readImageDimensions(undefined), null, 'no source');
assert.equal(await readImageDimensions({}), null, 'non-string source');
assert.ok(IMAGE_HEADER_BYTES <= 1024 * 1024, 'header budget stays small');

console.log('image-header: PNG, GIF, JPEG and WebP headers, refusals, data URLs and bounded URL reads.');
