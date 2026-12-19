// editor/tile-thumb.js — Sprite thumbnails for a palette tile id, cut from the loaded sprite
// sheets. Returns a data URL, or null until the sheet that holds the tile has loaded.
import { state } from './state.js';
import { events } from '../utils/events.js';
import { findTileById } from '../utils/tile-index.js';

const cache = new Map();
const watching = new WeakSet();

export function tileThumbUrl(tileId) {
  if (!tileId) return null;
  for (const sprite of state.sprites || []) {
    const tile = findTileById(sprite.tiles, tileId);
    if (!tile || !sprite.img) continue;
    const hit = cache.get(tileId);
    if (hit && hit.img === sprite.img) return hit.url;
    if (!sprite.img.complete || !sprite.img.naturalWidth) {
      // Tell the sheets to draw again once this sheet has loaded.
      if (!watching.has(sprite.img)) {
        watching.add(sprite.img);
        sprite.img.addEventListener('load', () => events.emit('thumbs-changed'), { once: true });
      }
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = tile.sw;
    canvas.height = tile.sh;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh, 0, 0, tile.sw, tile.sh);
    const url = canvas.toDataURL();
    cache.set(tileId, { img: sprite.img, url });
    return url;
  }
  return null;
}
