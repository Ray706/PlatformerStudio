// PR35.2: read an image's pixel size from its file header, without decoding it.
// Sprite sheets are checked against the document-schema budget before any decode allocates memory.
// Only the first IMAGE_HEADER_BYTES of a source are read. Unknown or unreadable headers return null,
// and the caller then decodes the image and applies the post-decode check.

export const IMAGE_HEADER_BYTES = 512 * 1024;

const u16be = (/** @type {any} */ b, /** @type {any} */ i) => (b[i] << 8) | b[i + 1];
const u16le = (/** @type {any} */ b, /** @type {any} */ i) => b[i] | (b[i + 1] << 8);
const u24le = (/** @type {any} */ b, /** @type {any} */ i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const u32le = (/** @type {any} */ b, /** @type {any} */ i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24));
const u32be = (/** @type {any} */ b, /** @type {any} */ i) => (b[i] * 0x1000000) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]);

function hasAscii(/** @type {any} */ b, /** @type {any} */ offset, /** @type {any} */ text) {
  for (let k = 0; k < text.length; k++) {
    if (b[offset + k] !== text.charCodeAt(k)) return false;
  }
  return true;
}

function size(/** @type {any} */ width, /** @type {any} */ height) {
  return Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0
    ? { width, height }
    : null;
}

function parsePng(/** @type {any} */ b) {
  if (b.length < 24 || !hasAscii(b, 12, 'IHDR')) return null;
  return size(u32be(b, 16), u32be(b, 20));
}

function parseGif(/** @type {any} */ b) {
  if (b.length < 10) return null;
  return size(u16le(b, 6), u16le(b, 8));
}

function parseWebp(/** @type {any} */ b) {
  if (b.length < 25) return null;
  if (hasAscii(b, 12, 'VP8X')) return b.length < 30 ? null : size(1 + u24le(b, 24), 1 + u24le(b, 27));
  if (hasAscii(b, 12, 'VP8L')) {
    if (b[20] !== 0x2f) return null;
    const bits = u32le(b, 21);
    return size((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
  }
  if (hasAscii(b, 12, 'VP8 ')) {
    if (b.length < 30 || b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return size(u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff);
  }
  return null;
}

// Start-of-frame markers, excluding DHT (C4), JPG (C8) and DAC (CC).
const isFrameMarker = (/** @type {any} */ marker) => marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

function parseJpeg(/** @type {any} */ b) {
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    while (i < b.length && b[i] === 0xff) i++; // fill bytes before a marker
    if (i >= b.length) return null;
    const marker = b[i++];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue; // standalone
    if (marker === 0xd9 || marker === 0xda) return null; // end of image or scan data before any frame header
    if (i + 2 > b.length) return null;
    const length = u16be(b, i);
    if (length < 2) return null;
    if (isFrameMarker(marker)) {
      if (i + 7 > b.length) return null;
      return size(u16be(b, i + 5), u16be(b, i + 3));
    }
    i += length;
  }
  return null;
}

/** Parse width and height from the leading bytes of a PNG, GIF, JPEG or WebP file. */
export function parseImageHeader(/** @type {any} */ bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 10) return null;
  if (bytes[0] === 0x89 && hasAscii(bytes, 1, 'PNG')) return parsePng(bytes);
  if (hasAscii(bytes, 0, 'GIF8')) return parseGif(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return parseJpeg(bytes);
  if (hasAscii(bytes, 0, 'RIFF') && hasAscii(bytes, 8, 'WEBP')) return parseWebp(bytes);
  return null;
}

function decodeBase64DataUrlPrefix(/** @type {any} */ dataUrl) {
  const comma = dataUrl.indexOf(',');
  if (comma < 0 || !/;base64$/i.test(dataUrl.slice(0, comma))) return null;
  // 4 base64 characters decode to 3 bytes, so this prefix is a whole number of groups.
  const chars = dataUrl.slice(comma + 1, comma + 1 + Math.floor(IMAGE_HEADER_BYTES / 3) * 4);
  const text = atob(chars.slice(0, chars.length - (chars.length % 4)));
  return Uint8Array.from(text, ch => ch.charCodeAt(0));
}

async function readUrlPrefix(/** @type {any} */ url) {
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    await response.body?.cancel?.();
    return null;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < IMAGE_HEADER_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
  } finally {
    // Stop the download once the header has been read; servers ignoring Range requests send the full file.
    await reader.cancel().catch(() => {});
  }
  const out = new Uint8Array(Math.min(total, IMAGE_HEADER_BYTES));
  let offset = 0;
  for (const chunk of chunks) {
    const take = Math.min(chunk.length, out.length - offset);
    out.set(chunk.subarray(0, take), offset);
    offset += take;
    if (offset >= out.length) break;
  }
  return out;
}

/** Leading bytes of a Blob, data URL or URL, at most IMAGE_HEADER_BYTES. */
export async function readImageHeaderBytes(/** @type {any} */ source) {
  if (source instanceof Blob) return new Uint8Array(await source.slice(0, IMAGE_HEADER_BYTES).arrayBuffer());
  if (typeof source !== 'string') return null;
  if (source.startsWith('data:')) return decodeBase64DataUrlPrefix(source);
  return readUrlPrefix(source);
}

/** Width and height from the header, or null when the header cannot be read. Never throws. */
export async function readImageDimensions(/** @type {any} */ source) {
  try {
    const bytes = await readImageHeaderBytes(source);
    return bytes ? parseImageHeader(bytes) : null;
  } catch {
    return null;
  }
}
