// Slime slick: the slimed-block sheets in the "Kenney 16x16 Sprites" category.
// The runtime copy of these prefixes lives in export/templates/slime-slick.js.tpl.
export const SLIME_SLICK_FRAME_COUNT = 11;
export const DEFAULT_SLIME_SLICK_STYLE = 'amigaish2';
export const SLIME_SLICK_STYLES = [
  { id: 'amigaish2', label: 'Amigaish 2 Slime', prefix: 'Slimed-Block-Amigaish-2-Frame-' },
  { id: 'amigaish', label: 'Amigaish Slime', prefix: 'Slimed-Block-Amigaish-Frame-' },
  { id: 'amigaishB', label: 'Amigaish B Slime', prefix: 'Slimed-Block-Amigaish-B-Frame-' },
  { id: 'amigaishB2', label: 'Amigaish B2 Slime', prefix: 'Slimed-Block-Amigaish-B2-Frame-' }
];

// Slime tar (Rocky Roads Tar Slime, Kenney 16x16 Dark Slime): plays once, then holds its last frame.
export const SLIME_TAR_FRAME_COUNT = 11;
export const SLIME_TAR_FRAME_PREFIX = 'Slimed-Block-Tar-Amigaish-B2-Frame-';
export function isSlimeTarSubtype(subtype) {
  // Wall and upside-down tar slimes (rr_slime_tar_wall, rr_slime_tar_ceiling) are slick too.
  const base = String(subtype || '').replace(/_(wall|ceiling)$/, '');
  return base === 'rr_slime_tar' || base === 'kenney16_slime_dark';
}
export function slimeTarFrameIds() {
  return Array.from({ length: SLIME_TAR_FRAME_COUNT }, (_, i) => SLIME_TAR_FRAME_PREFIX + (i + 1));
}

// Sandpit (Kenney 16x16 Yellow Slime): frames fill the tile tops right to left, then hold.
export const SANDPIT_FRAME_COUNT = 19;
export const SANDPIT_FRAME_PREFIX = 'Sand-Amigaish-B-Frame-';
// Yellow Slime and the Rocky Roads Spike Sherpa Sandy and Yellow slimes dig sand.
const SANDPIT_SUBTYPES = new Set(['kenney16_slime_yellow', 'rr_spike_sherpa_slime_sandy', 'rr_spike_sherpa_slime_yellow']);
export function isSandpitSubtype(subtype) {
  // Wall and upside-down variants (_wall, _ceiling) dig sand too.
  return SANDPIT_SUBTYPES.has(String(subtype || '').replace(/_(wall|ceiling)$/, ''));
}
export function sandpitFrameIds() {
  return Array.from({ length: SANDPIT_FRAME_COUNT }, (_, i) => SANDPIT_FRAME_PREFIX + (i + 1));
}

export function isSlimeEnemySubtype(subtype) {
  return /slime/i.test(String(subtype || ''));
}

export function slimeSlickStyleId(id) {
  return SLIME_SLICK_STYLES.some(style => style.id === id) ? id : DEFAULT_SLIME_SLICK_STYLE;
}

// Every frame of one style, in play order.
export function slimeSlickFrameIds(styleId) {
  const style = SLIME_SLICK_STYLES.find(s => s.id === slimeSlickStyleId(styleId));
  return Array.from({ length: SLIME_SLICK_FRAME_COUNT }, (_, i) => style.prefix + (i + 1));
}
