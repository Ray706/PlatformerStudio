// PR59.1: the one pre-decode check for imported sprite sheets and tilesets. It reads the
// image header (never decoding the pixels) and refuses the file when its size would break the
// sprite budget. Every import path calls this before it creates an object URL or an Image.
import { readImageDimensions } from './image-header.js';
import { assertSpriteBudget } from './document-schema.js';

/**
 * Checks an imported image against the sprite budget before it is decoded.
 * @param {File|Blob} file the picked image
 * @param {any[]} [otherSprites] sprites already in the project (the budget is project-wide)
 * @returns {Promise<{width: number, height: number} | null>} the header size, or null when unreadable
 *   (an unreadable header is not refused here; the decode step reports it)
 * @throws {RangeError} when the sheet exceeds the side or total-pixel limit
 */
export async function checkImageBudget(file, otherSprites = []) {
  const size = await readImageDimensions(file);
  // PR60.5: 'name' in file narrows Blob | File; a plain Blob has no name, so the value is undefined as before.
  const name = 'name' in file ? file.name : undefined;
  if (size) assertSpriteBudget([...otherSprites, { name, img: size }]);
  return size;
}
