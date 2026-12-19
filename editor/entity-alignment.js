import { findTileById } from '../utils/tile-index.js';

const VALID_ENTITY_ALIGNMENTS = new Set(['top', 'center', 'bottom']);

export function getDefaultEntityVerticalAlign(entity) {
  const subtype = String(entity?.subtype || '').toLowerCase();
  if (subtype === 'pf_saw_loop' || subtype === 'pf_saw_oscillate') return 'center';
  // Rocky Roads saws are centred in the runtime, so their default matches it (RR45.2).
  if (subtype === 'rr_saw' || subtype === 'rr_saw_b' || subtype === 'rr_saw_loop' || subtype === 'rr_saw_b_loop') return 'center';
  return /platform|block|crate|brick/.test(subtype) ? 'top' : 'bottom';
}

export function getEntityVerticalAlign(entity) {
  const alignment = entity?.props?.verticalAlign;
  return VALID_ENTITY_ALIGNMENTS.has(alignment)
    ? alignment
    : getDefaultEntityVerticalAlign(entity);
}

export function hasNonCellSizedEntitySprite(entity, sprites, cellSize) {
  if (!entity?.tileId) return false;
  for (const sprite of sprites || []) {
    const tile = findTileById(sprite.tiles, entity.tileId);
    if (tile) {
      const width = Number(tile.sw);
      const height = Number(tile.sh);
      if (!(width > 0) || !(height > 0)) return false;
      return width !== Number(cellSize) || height !== Number(cellSize);
    }
  }
  return false;
}
