export const HEALTH_HUD_STYLES = {
  'kenney-platformer-1.1': {
    label: 'Kenney Platformer 1.1', sheet: 'default-hud',
    full: 'hud_heart', half: 'hud_heart_half', empty: 'hud_heart_empty'
  },
  'kenney-pixel-platformer': {
    label: 'Kenney Pixel Platformer', sheet: 'kenney-pixel-platformer-16',
    full: 'kenney-pixel-platformer-16:Heart',
    half: 'kenney-pixel-platformer-16:UI-Half-Heart',
    empty: 'kenney-pixel-platformer-16:UI-Empty-Heart'
  },
  'kenney-16x16': {
    label: 'Kenney 16x16', sheet: 'kenney-16x16',
    full: 'ui-heart-full', half: 'ui-heart-50', empty: 'ui-heart-empty'
  },
  'rocky-roads': {
    label: 'Rocky Roads', sheet: 'rocky-roads-hud-heart',
    full: 'Rocky-Roads-HUD-Heart-Full', half: 'Rocky-Roads-HUD-Heart-Half', empty: 'Rocky-Roads-HUD-Heart-Empty'
  },
  'rocky-roads-amigaish-b': {
    label: 'Rocky Roads Amigaish B', sheet: 'rocky-roads-hud-heart-amigaish-b',
    full: 'Rocky-Roads-HUD-Heart-Amigaish-B-Full', half: 'Rocky-Roads-HUD-Heart-Amigaish-B-Half', empty: 'Rocky-Roads-HUD-Heart-Amigaish-B-Empty'
  },
  'rocky-roads-amigaish-2': {
    label: 'Rocky Roads Amigaish 2', sheet: 'rocky-roads-hud-heart-amigaish-2',
    full: 'Rocky-Roads-HUD-Heart-Amigaish-2-Full', half: 'Rocky-Roads-HUD-Heart-Amigaish-2-Half', empty: 'Rocky-Roads-HUD-Heart-Amigaish-2-Empty'
  }
};

/** @param {string} value */
export function healthHudStyle(value) {
  return /** @type {Record<string, any>} */ (HEALTH_HUD_STYLES)[value] || HEALTH_HUD_STYLES['kenney-platformer-1.1'];
}

export const COIN_HUD_STYLES = {
  'kenney-platformer-1.1': {
    label: 'Kenney Platformer 1.1', sheet: 'default-hud', tile: 'hud_coin'
  },
  'kenney-pixel-platformer': {
    label: 'Kenney Pixel Platformer', sheet: 'kenney-pixel-platformer-16',
    tile: 'kenney-pixel-platformer-16:Coin-Frame-1'
  },
  'kenney-16x16': {
    label: 'Kenney 16x16', sheet: 'kenney-16x16', tile: 'coin-gold'
  }
};

/** @param {string} value */
export function coinHudStyle(value) {
  return /** @type {Record<string, any>} */ (COIN_HUD_STYLES)[value] || COIN_HUD_STYLES['kenney-platformer-1.1'];
}
