// PR59.1: a Node test that runs the shared pre-decode helper on real PNG headers. An over-budget
// sheet is refused from its header alone; a sheet within budget passes and reports its size.
// Only the first bytes of each file are built here, so nothing is decoded.
import assert from 'node:assert/strict';
import { checkImageBudget } from '../utils/budgeted-image.js';
import { MAX_SPRITE_SIDE, MAX_SPRITE_TOTAL_PIXELS } from '../utils/document-schema.js';

// A PNG signature plus an IHDR chunk: enough for readImageDimensions, which reads only the header.
function pngHeader(width, height) {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0x00, 0x00, 0x00, 0x0d], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12); // IHDR
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes[24] = 8; // bit depth
  bytes[25] = 6; // RGBA
  return bytes;
}
const fileOf = (name, width, height) => new File([pngHeader(width, height)], name, { type: 'image/png' });

// 1. Within budget: resolves with the header size and no error.
const small = await checkImageBudget(fileOf('sheet.png', 256, 128));
assert.deepEqual(small, { width: 256, height: 128 });

// 2. One side over the limit is refused from the header.
await assert.rejects(checkImageBudget(fileOf('wide.png', MAX_SPRITE_SIDE + 1, 16)), RangeError);

// 3. Total pixels across the project are refused, counting sheets already loaded.
const big = Math.sqrt(MAX_SPRITE_TOTAL_PIXELS / 2) + 1; // two of these sheets exceed the total
const existing = [{ name: 'a.png', img: { width: big, height: big } }];
await assert.rejects(checkImageBudget(fileOf('b.png', big, big), existing), RangeError);

// 4. An unreadable header is not refused by the budget; the decode step reports it.
const junk = new File([new Uint8Array([1, 2, 3])], 'junk.png', { type: 'image/png' });
assert.equal(await checkImageBudget(junk), null);

console.log('budgeted-image: ok');
