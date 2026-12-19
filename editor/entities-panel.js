import { state } from './state.js';
import { events } from '../utils/events.js';
import { html, render, useState, useEffect, useRef, useMemo } from '../utils/vdom.js';

const SCRIBBLE_DECORATION_TILE_IDS = [
  'Scribble_Tree',
  'Scribble_TreeATop',
  'Scribble_TreeLeaves',
  'Scribble_TreeBranches',
  // The requested "TreeBottom" asset is named Scribble_TreeABottom in the
  // source sheet, so keep the source ID for reliable sprite lookup.
  'Scribble_TreeABottom',
  'Scribble_Bush',
  'Scribble_FenceLow',
  'Scribble_ArrowLeft',
  'Scribble_ArrowRight',
  'Scribble_ArrowDown',
  'Scribble_ArrowUp',
  'Scribble_ui_pointer',
  'Scribble_UI_TextBubble'
];
const KENNEY_DECORATION_TILE_IDS = [
  'blue-mushroom-large', 'blue-mushroom-medium', 'blue-mushroom-small',
  'cacti',
  'cyan-cacti', 'cyan-grass-1', 'cyan-grass-2',
  'cyan-shrub-1', 'cyan-shrub-2', 'cyan-shrub-3a', 'cyan-shrub-3b',
  'darkbrown-mushroom-large', 'darkbrown-mushroom-medium', 'darkbrown-mushroom-small',
  'grass-1', 'grass-2',
  'green-mushroom-large', 'green-mushroom-medium', 'green-mushroom-small',
  'grey-cacti', 'grey-grass-1', 'grey-grass-2',
  'grey-shrub-1', 'grey-shrub-2', 'grey-shrub-3a', 'grey-shrub-3b',
  'lightbrown-mushroom-large', 'lightbrown-mushroom-medium', 'lightbrown-mushroom-small',
  'mushroom-large', 'mushroom-medium', 'mushroom-small',
  'purple-cacti', 'purple-grass-1', 'purple-grass-2',
  'purple-mushroom-large', 'purple-mushroom-medium', 'purple-mushroom-small',
  'purple-shrub-1', 'purple-shrub-2', 'purple-shrub-3a', 'purple-shrub-3b',
  'red-mushroom-large', 'red-mushroom-medium', 'red-mushroom-small',
  'shrub-1', 'shrub-2', 'shrub-3a', 'shrub-3b',
  'yellow-cacti', 'yellow-grass-1', 'yellow-grass-2',
  'yellow-mushroom-large', 'yellow-mushroom-medium', 'yellow-mushroom-small',
  'yellow-shrub-1', 'yellow-shrub-2', 'yellow-shrub-3a', 'yellow-shrub-3b'
];

const makeDecorationDef = (tileId, source) => ({
  type: 'decoration',
  subtype: tileId,
  label: tileId,
  icon: '\u{1F33F}',
  defaultProps: {},
  defaultTileId: tileId,
  decorationSource: source
});

const KENNEY_16X16_ENEMY_PRESETS = {
  fly: { icon: '\u{1FAB0}', hp: 1, speed: 0.625, pattern: 'fly', score: 200 },
  fish: { icon: '\u{1F41F}', hp: 1, speed: 0.375, pattern: 'patrol', score: 150, requiresWater: true },
  snail: { icon: '\u{1F40C}', hp: 2, speed: 0.2, pattern: 'walk', score: 300 },
  slime: { icon: '\u{1F4A7}', hp: 1, speed: 0.375, pattern: 'walk', score: 100 }
};

const makeKenney16Enemy = (kind, color, orientation = null) => {
  const preset = KENNEY_16X16_ENEMY_PRESETS[kind];
  const animationPrefix = `kenney16_${kind}_${color}`;
  const snailOrientation = (kind === 'snail' || kind === 'slime') && orientation;
  const rotation = snailOrientation === 'wall' ? 90 : snailOrientation === 'ceiling' ? 180 : 0;
  const label = `${snailOrientation === 'wall' ? 'Wall ' : snailOrientation === 'ceiling' ? 'Upside-down ' : ''}${color[0].toUpperCase()}${color.slice(1)} ${kind[0].toUpperCase()}${kind.slice(1)}`;
  const deathTileId = kind === 'snail' ? `snail-${color}-shell` : `${kind}-${color}-dead`;
  return {
    type: 'enemy',
    subtype: `${animationPrefix}${snailOrientation ? `_${snailOrientation}` : ''}`,
    label, icon: preset.icon, source: 'Kenney 16x16',
    ...(rotation ? { rotation } : {}),
    defaultTileId: `${kind}-${color}-1`,
    defaultProps: {
      hp: preset.hp, speed: preset.speed,
      pattern: snailOrientation === 'wall' ? 'wall_vertical' : snailOrientation === 'ceiling' ? 'ceiling_horizontal' : preset.pattern,
      score: kind === 'slime' && snailOrientation ? 150 : snailOrientation === 'wall' ? 400 : snailOrientation === 'ceiling' ? 500 : preset.score,
      direction: snailOrientation ? 1 : -1, drop: '',
      animationPrefix, deathTileId, deathDuration: 2,
      ...(preset.requiresWater ? { requiresWater: true } : {}),
      ...(snailOrientation ? { walkerOrientation: snailOrientation } : {})
    }
  };
};

// Tile liquid blocks: the top row uses the first tile (animated frames cycle), rows below use the centre tile. Lava and Green Sludge hurt; the rest are passive.
const makeKenney16Liquid = (subtype, label, icon, topTileId, source = 'Kenney 16x16') => ({
  type: 'obstacle', subtype, label, icon, source,
  defaultTileId: topTileId, defaultProps: { width: 1, height: 1 }
});
const KENNEY_16X16_LIQUIDS = [
  makeKenney16Liquid('k16_lava', 'Lava', '\u{1F30B}', 'lava-top'),
  makeKenney16Liquid('k16_lava_b', 'Lava B', '\u{1F30B}', 'lava-top-b'),
  makeKenney16Liquid('k16_water', 'Water', '\u{1F4A7}', 'water-top'),
  makeKenney16Liquid('k16_water_b', 'Water B', '\u{1F4A7}', 'water-top-b'),
  makeKenney16Liquid('k16_oil', 'Oil', '\u{1F6E2}\uFE0F', 'oil-top'),
  makeKenney16Liquid('k16_slime', 'Slime', '\u{1F7E2}', 'slime-top')
];
const KPP_LIQUIDS = [
  makeKenney16Liquid('kpp_water', 'Water (Pixel Platformer)', '\u{1F4A7}', 'kenney-pixel-platformer-16:Water-Frame-1', 'Kenney Pixel Platformer'),
  makeKenney16Liquid('kpp_green_sludge', 'Green Sludge (Pixel Platformer)', '\u{1F9EA}', 'kenney-pixel-platformer-16:Green-Sludge-Frame-1', 'Kenney Pixel Platformer')
];
// Kenney Platformer 1.1 Hazards / Levers water and lava: top tile, then the body tile on each row below.
const K11_LIQUIDS = [
  makeKenney16Liquid('k11_water', 'Water A (Platformer 1.1)', '\u{1F4A7}', 'water_top', 'Kenney Platformer 1.1'),
  makeKenney16Liquid('k11_water_b', 'Water B (Platformer 1.1)', '\u{1F4A7}', 'water_top_low', 'Kenney Platformer 1.1'),
  makeKenney16Liquid('k11_lava', 'Lava A (Platformer 1.1)', '\u{1F30B}', 'lava_top', 'Kenney Platformer 1.1'),
  makeKenney16Liquid('k11_lava_b', 'Lava B (Platformer 1.1)', '\u{1F30B}', 'lava_top_low', 'Kenney Platformer 1.1')
];

const KENNEY_16X16_ENEMIES = [
  ...['blue', 'dark', 'red', 'yellow'].map(color => makeKenney16Enemy('fly', color)),
  ...['green', 'silver'].map(color => makeKenney16Enemy('fish', color)),
  ...['blue', 'yellow'].flatMap(color => [
    makeKenney16Enemy('snail', color),
    makeKenney16Enemy('snail', color, 'wall'),
    makeKenney16Enemy('snail', color, 'ceiling')
  ]),
  ...['blue', 'dark', 'green', 'pink', 'red', 'yellow'].flatMap(color => [
    makeKenney16Enemy('slime', color),
    makeKenney16Enemy('slime', color, 'wall'),
    makeKenney16Enemy('slime', color, 'ceiling')
  ])
];

const KENNEY_16X16_PLAYERS = ['blue', 'green', 'pink', 'yellow', 'beige'].map(color => {
  const prefix = `kenney16_player_${color}`;
  const topTileId = color === 'yellow' || color === 'beige'
    ? `${color}-player-top`
    : `player-${color}-top`;
  const idleTileId = color === 'yellow' || color === 'beige'
    ? `${color}-player-idle-right-1`
    : `player-${color}-idle-1`;
  return {
    type: 'spawnpoint', subtype: `player_kenney16_${color}`,
    label: `${color[0].toUpperCase()}${color.slice(1)} player`, icon: '\u{1F680}',
    source: 'Kenney 16x16 Players', defaultTileId: idleTileId,
    defaultProps: { name: `${color[0].toUpperCase()}${color.slice(1)} Player`, animationPrefix: prefix, kenney16PlayerTopTileId: topTileId }
  };
});

const makeKenney16Def = (type, subtype, label, icon, defaultTileId, defaultProps = {}, extra = {}) => ({
  type, subtype, label, icon, defaultProps, defaultTileId, source: 'Kenney 16x16', ...extra
});

const KENNEY_16X16_SEGMENTED_ENEMIES = [
  makeKenney16Def('enemy', 'kenney16_blocker', 'Blocker', '\u{1F9F1}', 'blocker-happy', {
    hp: 1, speed: 0.0875, pattern: 'track', segments: 2, score: 0, drop: '',
    segmentTileId: 'blocker-body',
    faceTileIds: { happy: 'blocker-happy', laugh: 'blocker-laugh', aghast: 'blocker-aghast', angry: 'blocker-angry', stunned: 'blocker-stunned' }
  }),
  makeKenney16Def('enemy', 'kenney16_hill_poker', 'Hill Poker', '\u26F0\uFE0F', 'hill-top-noface', {
    hp: 1, pattern: 'static', segments: 2, score: 200, drop: '', deathTileId: 'hill-top-hurt', deathDuration: 0.6,
    segmentTileId: 'hill-body',
    faceTileIds: { noface: 'hill-top-noface', aghast: 'hill-top-aghast', happy: 'hill-top-happy', joy: 'hill-top-joy', stunned: 'hill-top-stunned', hurt: 'hill-top-hurt' }
  }),
  makeKenney16Def('enemy', 'kenney16_red_hot_poker', 'Red Hot Poker', '\u{1F525}', 'poker-top-noface', {
    hp: 1, pattern: 'static', segments: 2, score: 200, drop: '', deathTileId: 'poker-top-hurt', deathDuration: 0.6,
    segmentTileId: 'poker-body',
    faceTileIds: { noface: 'poker-top-noface', aghast: 'poker-top-aghast', happy: 'poker-top-happy', joy: 'poker-top-joy', stunned: 'poker-top-stunned', hurt: 'poker-top-hurt' }
  })
];

const KENNEY_16X16_ITEMS = [
  ...[
    ['coin_bronze', 'Copper Coin', 'coin-copper', 10],
    ['coin_gold', 'Gold Coin', 'coin-gold', 100],
    ['coin_silver', 'Silver Coin', 'coin-silver', 50]
  ].map(([subtype, label, tileId, score]) => makeKenney16Def('item', subtype, label, '\u{1FA99}', tileId, { score, kenney16SpriteSet: 'coin' })),
  ...['blue', 'green', 'red', 'yellow'].map(color => makeKenney16Def(
    'item', 'gem_' + color, color[0].toUpperCase() + color.slice(1) + ' Gem', '\u{1F48E}', color + '-gem',
    { score: 500, collect_set: true }
  )),
  makeKenney16Def('item', 'star', 'Star (Invinc)', '\u2B50', 'kenney-16x16:star', { effect: 'invincible', duration: 10 }),
  makeKenney16Def('item', 'bomb', 'Bomb', '\u{1F4A3}', 'kenney-16x16:bomb', { effect: 'explode', kenney16SpriteSet: 'bomb' }),
  ...['blue', 'green', 'red', 'yellow'].map(color => makeKenney16Def(
    'item', 'key_' + color, color[0].toUpperCase() + color.slice(1) + ' Key', '\u{1F511}', color + '-key',
    { key_color: color }
  ))
];

const kenneyPixelPlatformerTileId = name => `kenney-pixel-platformer-16:${name}`;
const makeKenneyPixelPlatformerDecoration = (subtype, label, tileName, composition = null) => ({
  type: 'decoration',
  subtype: `kpp_${subtype}`,
  label,
  icon: '\u{1F33F}',
  defaultProps: {
    kenneyPixelPlatformer: true,
    ...(composition ? {
      kenneyPixelPlatformerParts: composition.map(([name, x, y]) => ({
        tileId: kenneyPixelPlatformerTileId(name), x, y
      }))
    } : {})
  },
  defaultTileId: kenneyPixelPlatformerTileId(tileName),
  source: 'Kenney Pixel Platformer',
  gameModes: ['top-down']
});

// Rocky Roads slimes: left-facing walkers with the same walk speed as the
// Kenney slimes. Walk frames 3-4 double as idle in the animation registry,
// and the death sequence uses its last frame as the static death sprite.
const makeRockyRoadsSlime = (color, isB = false) => {
  const key = color.toLowerCase();
  const base = `Rocky-Roads-${color}-Slime${isB ? '-B' : ''}`;
  const animationPrefix = `rocky_roads_${key}_slime${isB ? '_b' : ''}`;
  return {
    type: 'enemy',
    subtype: `rr_slime_${key}${isB ? '_b' : ''}`,
    label: `Rocky Roads ${color} Slime${isB ? ' B' : ''}`,
    icon: '\u{1F4A7}', source: 'Rocky Roads',
    defaultTileId: `${base}-Walk-Frame-1`,
    defaultProps: {
      hp: 1, speed: 0.375, pattern: 'walk', score: 100,
      direction: -1, drop: '',
      animationPrefix, deathTileId: `${base}-Death-Frame-3`, deathDuration: 2
    }
  };
};

// Spike Sherpa slimes walk like the other Rocky Roads slimes. Landing on their
// top hurts the player instead of defeating them (see engine isSpikeSherpaSlime).
const makeRockyRoadsSpikeSherpa = (variant = '') => {
  const suffix = variant === 'B' ? '-B' : variant ? `-${variant}` : '';
  const base = `Rocky-Roads-Spike-Sherpa-Slime${suffix}`;
  const tag = suffix.toLowerCase().replace(/-/g, '_');
  const animationPrefix = `rocky_roads_spike_sherpa_slime${tag}`;
  const labelSuffix = variant === 'B' ? ' B' : variant ? ` ${variant}` : '';
  return {
    type: 'enemy',
    subtype: `rr_spike_sherpa_slime${tag}`,
    label: `Rocky Roads Spike Sherpa Slime${labelSuffix}`,
    icon: '\u{1F4A7}', source: 'Rocky Roads',
    defaultTileId: `${base}-Walk-Frame-1`,
    defaultProps: {
      hp: 1, speed: 0.375, pattern: 'walk', score: 100,
      direction: -1, drop: '',
      animationPrefix, deathTileId: `${base}-Death-Frame-3`, deathDuration: 2
    }
  };
};

// Wall and upside-down variants of a Rocky Roads slime: the same walker turned,
// as the Kenney wall and upside-down slimes are (makeKenney16Enemy).
const ROCKY_ROADS_SLIME_ORIENTATIONS = {
  wall: { rotation: 90, pattern: 'wall_vertical', label: 'Wall' },
  ceiling: { rotation: 180, pattern: 'ceiling_horizontal', label: 'Upside-down' }
};
const withRockyRoadsOrientation = (def, orientation) => {
  const o = ROCKY_ROADS_SLIME_ORIENTATIONS[orientation];
  return {
    ...def,
    subtype: `${def.subtype}_${orientation}`,
    label: `${def.label} (${o.label})`,
    rotation: o.rotation,
    defaultProps: {
      ...def.defaultProps,
      pattern: o.pattern, score: 150, direction: 1, walkerOrientation: orientation
    }
  };
};
const ROCKY_ROADS_ENEMY_BASES = [
  makeRockyRoadsSlime('Green'), makeRockyRoadsSlime('Green', true),
  makeRockyRoadsSlime('Fire'), makeRockyRoadsSlime('Fire', true),
  makeRockyRoadsSlime('Ice'), makeRockyRoadsSlime('Ice', true),
  makeRockyRoadsSlime('Water'), makeRockyRoadsSlime('Tar'),
  makeRockyRoadsSpikeSherpa(), makeRockyRoadsSpikeSherpa('2'), makeRockyRoadsSpikeSherpa('B'),
  makeRockyRoadsSpikeSherpa('Sandy'), makeRockyRoadsSpikeSherpa('Yellow')
];
const ROCKY_ROADS_ENEMIES = ROCKY_ROADS_ENEMY_BASES.flatMap((def) => [
  def,
  ...['wall', 'ceiling'].map((orientation) => withRockyRoadsOrientation(def, orientation))
]);

// Rocky Roads hazards: indestructible. Each subtype is handled by
// export/templates/rocky-roads-hazards.js.tpl. Birds have a distinct default speed per colour.
const makeRockyRoadsHazard = ({ subtype, label, base, animationPrefix, icon, props = {} }) => ({
  type: 'obstacle', subtype, label, icon, source: 'Rocky Roads',
  defaultTileId: `Rocky-Roads-${base}-Frame-1`,
  defaultProps: { animationPrefix, ...props }
});
const ROCKY_ROADS_BIRDS = [
  ['blue', 'Blue', 2.0], ['brown', 'Brown', 1.0], ['green', 'Green', 1.5], ['greyish', 'Greyish', 1.25],
  ['greyish_1', 'Greyish-1', 1.75], ['purple', 'Purple', 2.5], ['red', 'Red', 3.0], ['yellow', 'Yellow', 3.5]
].map(([key, name, speed]) => makeRockyRoadsHazard({
  subtype: `rr_bird_${key}`, label: `Rocky Roads ${name} Bird`, icon: '\u{1F426}',
  base: `Bird-Amigaish-${name}`, animationPrefix: `rocky_roads_bird_${key}`,
  props: { direction: -1, speed }
}));
const ROCKY_ROADS_HAZARDS = [
  makeRockyRoadsHazard({ subtype: 'rr_fire', label: 'Rocky Roads Fire', icon: '\u{1F525}', base: 'Big-Flame-Amigaish', animationPrefix: 'rocky_roads_big_flame' }),
  makeRockyRoadsHazard({ subtype: 'rr_flame', label: 'Rocky Roads Small Flame', icon: '\u{1F525}', base: 'Flame-Amigaish', animationPrefix: 'rocky_roads_flame' }),
  makeRockyRoadsHazard({ subtype: 'rr_lightning', label: 'Rocky Roads Lightning', icon: '\u{26A1}', base: 'Lightning-Amigaish', animationPrefix: 'rocky_roads_lightning' }),
  makeRockyRoadsHazard({ subtype: 'rr_lava', label: 'Rocky Roads Lava', icon: '\u{1F30B}', base: 'Lava-Anim-Amigaish', animationPrefix: 'rocky_roads_lava', props: { width: 1, height: 1 } }),
  makeRockyRoadsHazard({ subtype: 'rr_lava_b', label: 'Rocky Roads Lava B', icon: '🌋', base: 'Lava-Anim-Amigaish-B', animationPrefix: 'rocky_roads_lava_b', props: { width: 1, height: 1 } }),
  makeRockyRoadsHazard({ subtype: 'rr_lava_b2', label: 'Rocky Roads Lava B2', icon: '🌋', base: 'Lava-Anim-Amigaish-B2', animationPrefix: 'rocky_roads_lava_b2', props: { width: 1, height: 1 } }),
  makeRockyRoadsHazard({ subtype: 'rr_saw', label: 'Rocky Roads Saw', icon: '\u{2699}', base: 'Saw-Amigaish', animationPrefix: 'rocky_roads_saw', props: { motion: 'stationary', pathLength: 3, speed: 2 } }),
  makeRockyRoadsHazard({ subtype: 'rr_saw_b', label: 'Rocky Roads Saw B', icon: '\u{2699}', base: 'Saw-Amigaish-B', animationPrefix: 'rocky_roads_saw_b', props: { motion: 'stationary', pathLength: 3, speed: 2 } }),
  makeRockyRoadsHazard({ subtype: 'rr_saw_loop', label: 'Rocky Roads Saw (Loop)', icon: '\u{2699}', base: 'Saw-Amigaish', animationPrefix: 'rocky_roads_saw', props: { width: 4, height: 3, speed: 3 } }),
  makeRockyRoadsHazard({ subtype: 'rr_saw_b_loop', label: 'Rocky Roads Saw B (Loop)', icon: '\u{2699}', base: 'Saw-Amigaish-B', animationPrefix: 'rocky_roads_saw_b', props: { width: 4, height: 3, speed: 3 } }),
  makeRockyRoadsHazard({ subtype: 'rr_quicksand', label: 'Rocky Roads Quicksand', icon: '\u{1F3DC}', base: 'Quicksand-Amigaish', animationPrefix: 'rocky_roads_quicksand' }),
  makeRockyRoadsHazard({ subtype: 'rr_quicksand_b', label: 'Rocky Roads Quicksand B', icon: '\u{1F3DC}', base: 'Quicksand-Amigaish-B', animationPrefix: 'rocky_roads_quicksand_b' }),
  makeRockyRoadsHazard({ subtype: 'rr_sand_tornado_b', label: 'Rocky Roads Sand Tornado B', icon: '\u{1F32A}', base: 'Sand-Tornado-Amigaish-B', animationPrefix: 'rocky_roads_sand_tornado_b', props: { motion: 'stationary', pathLength: 3, speed: 1 } }),
  makeRockyRoadsHazard({ subtype: 'rr_sand_tornado', label: 'Rocky Roads Sand Tornado', icon: '\u{1F32A}', base: 'Sand-Tornado-Amigaish', animationPrefix: 'rocky_roads_sand_tornado', props: { motion: 'stationary', pathLength: 3, speed: 1 } }),
  makeRockyRoadsHazard({ subtype: 'rr_tornado', label: 'Rocky Roads Tornado', icon: '\u{1F32A}', base: 'Tornado-Amigaish', animationPrefix: 'rocky_roads_tornado', props: { motion: 'stationary', pathLength: 3, speed: 1 } }),
  makeRockyRoadsHazard({ subtype: 'rr_tornado_2', label: 'Rocky Roads Tornado 2', icon: '\u{1F32A}', base: 'Tornado-Amigaish-2', animationPrefix: 'rocky_roads_tornado_2', props: { motion: 'stationary', pathLength: 3, speed: 1 } }),
  makeRockyRoadsHazard({ subtype: 'rr_tornado_b2', label: 'Rocky Roads Tornado B2', icon: '\u{1F32A}', base: 'Tornado-Amigaish-B2', animationPrefix: 'rocky_roads_tornado_b2', props: { motion: 'stationary', pathLength: 3, speed: 1 } }),
  ...[['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right']].map(([dir, name]) => makeRockyRoadsHazard({
    subtype: `rr_fireball_${dir}`, label: `Rocky Roads Fireball ${name}`, icon: '\u{1F525}',
    base: 'Fireball-Amigaish', animationPrefix: 'rocky_roads_fireball', props: { frequency: 2 }
  })),
  ...ROCKY_ROADS_BIRDS
];

// Rocky Roads coins, valued like the existing Gold Coin (100) and Silver Coin (50).
const ROCKY_ROADS_COINS = [
  { subtype: 'rr_gold_coin', label: 'Rocky Roads Gold Coin', base: 'Gold-Coin-Amigaish', score: 100 },
  { subtype: 'rr_gold_coin_2', label: 'Rocky Roads Gold Coin 2', base: 'Gold-Coin-Amigaish-2', score: 100 },
  { subtype: 'rr_silver_coin', label: 'Rocky Roads Silver Coin', base: 'Silver-Coin-Amigaish', score: 50 },
  { subtype: 'rr_silver_coin_2', label: 'Rocky Roads Silver Coin 2', base: 'Silver-Coin-Amigaish-2', score: 50 },
  { subtype: 'rr_silver_coin_b', label: 'Rocky Roads Silver Coin B', base: 'Silver-Coin-Amigaish-B', score: 50 },
  { subtype: 'rr_silver_coin_b2', label: 'Rocky Roads Silver Coin B2', base: 'Silver-Coin-Amigaish-B2', score: 50 }
].map(({ subtype, label, base, score }) => ({
  type: 'item', subtype, label, icon: '\u{1FA99}',
  defaultProps: {
    score, fxBindings: { collect: '__none__' },
    animationPrefix: 'rocky_roads_' + base.replace(/-Amigaish/, '').toLowerCase().replace(/-/g, '_')
  },
  defaultTileId: `Rocky-Roads-${base}-Frame-1`, source: 'Rocky Roads'
}));

// Rocky Roads health hearts: collectibles that heal 1 HP, animated like the coins.
const ROCKY_ROADS_HEARTS = [
  { subtype: 'rr_heart', label: 'Rocky Roads Heart', base: 'Heart-Amigaish' },
  { subtype: 'rr_heart_b', label: 'Rocky Roads Heart B', base: 'Heart-Amigaish-B' }
].map(({ subtype, label, base }) => ({
  type: 'item', subtype, label, icon: '\u2764\uFE0F',
  defaultProps: {
    effect: 'heal', hp: 1, fxBindings: { collect: '__none__' },
    animationPrefix: 'rocky_roads_' + base.replace(/-Amigaish/, '').toLowerCase().replace(/-/g, '_')
  },
  defaultTileId: `Rocky-Roads-${base}-Frame-1`, source: 'Rocky Roads'
}));

const KENNEY_PIXEL_PLATFORMER_DECORATIONS = [
  ...[
    ['grass', 'Grass', 'Grass'],
    ['grass_2', 'Grass 2', 'Grass-2'],
    ['fir_tree', 'Fir Tree', 'Small-Fir-Tree'],
    ['cactus', 'Cactus', 'Cactus'],
    ['small_mushroom', 'Small Mushroom', 'Small-Mushroom'],
    ['taller_mushroom', 'Taller Mushroom', 'Taller-Mushroom'],
    ['grass_frosty', 'Grass Frosty', 'Grass-Frosty'],
    ['snowman', 'Snowman', 'Snow-man'],
    ['sign_left', 'Sign Left', 'Sign-Left'],
    ['sign_right', 'Sign Right', 'Sign-Right'],
    ['sign_arrow_left', 'Sign Arrow Left', 'Sign-Arrow-Left'],
    ['sign_arrow_right', 'Sign Arrow Right', 'Sign-Arrow-Right'],
    ['sign', 'Sign', 'Sign'],
    ['pumpkin', 'Pumpkin', 'Pumpkin-1'],
    ['pumpkin_unripe', 'Pumpkin Unripe', 'Pumpkins-Unripe'],
    ['pumpkin_ripe', 'Pumpkin Ripe', 'Pumpkin-Ripe'],
    ['watering_can', 'Watering Can', 'Watering-Can'],
    ['bucket_pale', 'Bucket Pale', 'Bucket-Pale'],
    ['fence', 'Fence', 'Fence-1'],
    ['fence_short', 'Fence Short', 'Fence-Short'],
    ['upright_barrel_1', 'Upright Barrel', 'Industrial-Decoration-1'],
    ['upright_barrel_2', 'Upright Barrel 2', 'Industrial-Decoration-2'],
    ['turnip_big', 'Turnip Big', 'Turnip-Big'],
    ['turnip_small', 'Turnip Small', 'Turnip-Small'],
    ['carrot_big', 'Carrot Big', 'Carrot-Big'],
    ['carrot_small', 'Carrot Small', 'Carrot-Small'],
    ['tomato_ripe', 'Tomato Ripe', 'Tomato-Ripe'],
    ['grain_ripe', 'Grain Ripe', 'Grain-Ripe'],
    ['corn_ripe', 'Corn Ripe', 'Corn-Ripe'],
    ['tomato_unripe', 'Tomato Unripe', 'Tomato-Unripe'],
    ['grain_almost_ripe', 'Grain Almost Ripe', 'Grain-Almost-Ripe'],
    ['corn_unripe', 'Corn Unripe', 'Corn-Unripe'],
    ['veggie_top', 'Veggie Top', 'Veggie-Top'],
    ['tomato_sprout', 'Tomato Sprout', 'Tomato-Sprout'],
    ['grain_sprout', 'Grain Sprout', 'Grain-Sprout'],
    ['corn_sapling', 'Corn Sapling', 'Corn-Sapling'],
    ['veggie_dead', 'Veggie Dead', 'Veggie-Dead'],
    ['tomato_dead', 'Tomato Dead', 'Tomato-Dead'],
    ['grain_dead', 'Grain Dead', 'Grain-Dead'],
    ['corn_dead', 'Corn Dead', 'Corn-Dead'],
    ['bale_1', 'Bale 1', 'Bale-1'],
    ['hay_roll', 'Hay Roll', 'Hay-Roll'],
    ['hay_bale', 'Hay Bale', 'Hay-Bale'],
    ['hay_pile', 'Hay Pile', 'Hay'],
    ['barrier_sign', 'Barrier Sign', 'Barrier-Sign']
  ].map(([subtype, label, tileName]) => makeKenneyPixelPlatformerDecoration(subtype, label, tileName)),
  makeKenneyPixelPlatformerDecoration('bale_2', 'Bale 2', 'Bale-Left', [
    ['Bale-Left', 0, 0], ['Bale-Right', 1, 0]
  ]),
  makeKenneyPixelPlatformerDecoration('shovel', 'Shovel', 'Base', [
    ['Tool-Handle', 0, -1], ['Base', 0, 0]
  ]),
  makeKenneyPixelPlatformerDecoration('sunflower', 'Sunflower', 'Sunflower-Stalk', [
    ['Sunflower-Top', 0, -1], ['Sunflower-Stalk', 0, 0]
  ]),
  makeKenneyPixelPlatformerDecoration('tall_sunflower', 'Tall Sunflower', 'Sunflower-Stalk', [
    ['Sunflower-Top', 0, -2], ['Sunflower-Stalk', 0, -1], ['Sunflower-Stalk', 0, 0]
  ]),
  makeKenneyPixelPlatformerDecoration('warning_sign', 'Warning Sign', 'Pole', [
    ['Sign-Top-Knob', 0, -3], ['Warning-Sign', 0, -2], ['Warning', 0, -1], ['Pole', 0, 0]
  ])
];

const makeKenneyPixelPlatformerObstacle = (subtype, label, tileName, props = {}, parts = null) => ({
  type: 'obstacle',
  subtype,
  label: `${label} (Pixel Platformer)`,
  icon: '\u{1F9F1}',
  defaultProps: {
    kenneyPixelPlatformer: true,
    ...props,
    ...(parts ? {
      kenneyPixelPlatformerParts: parts.map(([name, x, y]) => ({
        tileId: kenneyPixelPlatformerTileId(name), x, y
      }))
    } : {})
  },
  defaultTileId: kenneyPixelPlatformerTileId(tileName),
  source: 'Kenney Pixel Platformer',
  gameModes: ['platformer', 'top-down']
});

const KENNEY_PIXEL_PLATFORMER_OBSTACLES = [
  makeKenneyPixelPlatformerObstacle('spring', 'Spring', 'Spring-Ready', {
    force: 750, state: 'ready', kenneyPixelPlatformerSpring: true,
    kenneyPixelPlatformerSprungTileId: kenneyPixelPlatformerTileId('Spring-Sprung')
  }),
  ...[
    ['left', 'Level-Left'], ['middle', 'Lever-Middle'], ['right', 'lever-Right']
  ].map(([position, tileName]) => makeKenneyPixelPlatformerObstacle(
    'lever', 'Lever ' + (position === 'middle' ? 'Center' : position[0].toUpperCase() + position.slice(1)), tileName,
    { position, validPositions: ['left', 'middle', 'right'], targetFlag: '', behavior: 'rotate_level',
      targetConveyorId: '', conveyorTurnDirection: 'clockwise', rotationDegrees: 90,
      rotationDirection: 'clockwise', kenneyPixelPlatformerLever: true }
  )),
  makeKenneyPixelPlatformerObstacle('stomper_spikes', 'Spikes', 'Spikes', {
    spikeDirection: 'up', score: 0
  }),
  makeKenneyPixelPlatformerObstacle('yellow_block', 'Yellow Block', 'Yellow-Block', {
    hits: 1, contents: 'coin_gold', kenneyPixelPlatformerBlockKind: 'yellow',
    kenneyPixelPlatformerSpentTileId: kenneyPixelPlatformerTileId('Spent-Block')
  }),
  makeKenneyPixelPlatformerObstacle('heart_block', 'Exclamation Block', 'Yellow-Exclam-Block', {
    hits: 1, contents: 'heart', kenneyPixelPlatformerBlockKind: 'exclam',
    kenneyPixelPlatformerSpentTileId: kenneyPixelPlatformerTileId('Spent-Exclam-Block')
  }),
  makeKenneyPixelPlatformerObstacle('coin_block', 'Coin Block', 'Yellow-Coin-Block', {
    hits: 1, contents: 'coin_gold', kenneyPixelPlatformerBlockKind: 'coin',
    kenneyPixelPlatformerSpentTileId: kenneyPixelPlatformerTileId('Spent-Coin-Block')
  }),
  makeKenneyPixelPlatformerObstacle('lock_block_yellow', 'Yellow Lock Block', 'Lock-Block', {
    hits: 1, locked: true, keyColor: 'yellow',
    kenneyPixelPlatformerBlockKind: 'lock',
    kenneyPixelPlatformerUnlockedTileId: kenneyPixelPlatformerTileId('Yellow-Block'),
    kenneyPixelPlatformerSpentTileId: kenneyPixelPlatformerTileId('Spent-Block')
  }),
  makeKenneyPixelPlatformerObstacle('brown_crate', 'Crate', 'Crate', {
    contents: '', score: 0,
    kenneyPixelPlatformerBreakParticles: [
      kenneyPixelPlatformerTileId('Particle-Brown-Brick'),
      kenneyPixelPlatformerTileId('Particle-Brown-Brick-2')
    ]
  }),
  makeKenneyPixelPlatformerObstacle('brown_brick_block', 'Breakable Brick Block', 'Brick-Block', {
    score: 0,
    kenneyPixelPlatformerBreakParticles: [
      kenneyPixelPlatformerTileId('Particle-Brown-Brick'),
      kenneyPixelPlatformerTileId('Particle-Brown-Brick-2')
    ]
  }),
  makeKenneyPixelPlatformerObstacle('switch', 'Switch', 'Switch-Up', {
    color: 'yellow', pressed: false, targetFlag: '', persistent: false, behavior: 'switch_blocks',
    kenneyPixelPlatformerSwitchReadyTileId: kenneyPixelPlatformerTileId('Switch-Up'),
    kenneyPixelPlatformerSwitchPressedTileId: kenneyPixelPlatformerTileId('Switch-Down')
  }),
  makeKenneyPixelPlatformerObstacle('floating_platform', 'Bridge Platform', 'Platform-Bridge', {
    speed: 0, range: 0, axis: 'horizontal', pattern: 'static', score: 0
  }),
  makeKenneyPixelPlatformerObstacle('floating_platform', 'Platform', 'Platform', {
    speed: 0, range: 0, axis: 'horizontal', pattern: 'static', score: 0
  }),
  makeKenneyPixelPlatformerObstacle('floating_platform', 'Snow Cloud Platform', 'Snow-4', {
    speed: 0, range: 0, axis: 'horizontal', pattern: 'static', score: 0
  }),
  ...[
    ['Metal Block (Warning Strip)', 'Metal-Warning', true],
    ['Warning Block', 'Warning-Block', true],
    ['Warning Block 2', 'Warning-Block-2', true]
  ].map(([label, tileName, indestructible]) => makeKenneyPixelPlatformerObstacle(
    'grey_brick_block', label, tileName, {
      score: 0,
      ...(indestructible ? { kenneyPixelPlatformerIndestructible: true } : {})
    }
  )),
  ...[
    { label: 'Conveyor 1', set: 1, tile: 'Conveyor-1-Middle', parts: [['Conveyor-1-Left', 0, 0], ['Conveyor-1-Middle', 1, 0], ['Conveyor-1-Right', 2, 0]], flipY: true },
    { label: 'Conveyor 2', set: 2, tile: 'Conveyor-2-Middle-1', parts: [['Conveyor-2-Left', 0, 0], ['Conveyor-2-Middle-1', 1, 0], ['Conveyor-2-Right', 2, 0]] },
    { label: 'Conveyor 3', set: 3, tile: 'Conveyor-3-Middle', parts: [['Conveyor-3-Left', 0, 0], ['Conveyor-3-Middle', 1, 0], ['Conveyor-3-Right', 2, 0]] },
    // The sheet names the fourth set's middle/right pieces as Conveyor-5.
    { label: 'Conveyor 4', set: 4, tile: 'Conveyor-5-Middle-1', parts: [['Conveyor-4-Left', 0, 0], ['Conveyor-5-Middle-1', 1, 0], ['Conveyor-5-Right', 2, 0]] }
  ].map(({ label, set, tile, parts, flipY }) => makeKenneyPixelPlatformerObstacle(
    'conveyor', label, tile,
    { speed: 80, conveyorDirection: 'right', kenneyPixelPlatformerConveyorSet: set, ...(flipY ? { kenneyPixelPlatformerFlipY: true } : {}) },
    parts
  )),
  ...[
    { label: 'Short Conveyor 1', set: 1, tile: 'Conveyor-1-Left', parts: [['Conveyor-1-Left', 0, 0], ['Conveyor-1-Right', 1, 0]], flipY: true },
    { label: 'Short Conveyor 2', set: 2, tile: 'Conveyor-2-Left', parts: [['Conveyor-2-Left', 0, 0], ['Conveyor-2-Right', 1, 0]] },
    { label: 'Short Conveyor 3', set: 3, tile: 'Conveyor-3-Left', parts: [['Conveyor-3-Left', 0, 0], ['Conveyor-3-Right', 1, 0]] },
    { label: 'Short Conveyor 4', set: 4, tile: 'Conveyor-4-Left', parts: [['Conveyor-4-Left', 0, 0], ['Conveyor-5-Right', 1, 0]] }
  ].map(({ label, set, tile, parts, flipY }) => makeKenneyPixelPlatformerObstacle(
    'conveyor', label, tile,
    { speed: 80, conveyorDirection: 'right', kenneyPixelPlatformerConveyorSet: set, ...(flipY ? { kenneyPixelPlatformerFlipY: true } : {}) },
    parts
  )),
  makeKenneyPixelPlatformerObstacle('yellow_block_ladder', 'Yellow Ladder Block', 'Yellow-Block', {
    ladderHeight: 5, contents: 'ladder', kenneyPixelPlatformerIndestructible: true,
    kenneyPixelPlatformerLadderTopTileId: kenneyPixelPlatformerTileId('Ladder-Top'),
    kenneyPixelPlatformerLadderMiddleTileId: kenneyPixelPlatformerTileId('Ladder-Middle')
  }),
  makeKenneyPixelPlatformerObstacle('yellow_block_ladder', 'Metal Ladder Block', 'Metal-Warning', {
    ladderHeight: 5, contents: 'ladder', kenneyPixelPlatformerIndestructible: true,
    kenneyPixelPlatformerLadderTopTileId: kenneyPixelPlatformerTileId('Ladder-Metal-Top'),
    kenneyPixelPlatformerLadderMiddleTileId: kenneyPixelPlatformerTileId('Ladder-Metal-Middle')
  }),
  ...['up', 'down', 'left', 'right'].map(direction => makeKenneyPixelPlatformerObstacle(
    'stomper_spike_block_' + direction, 'Toaster Spikes (' + direction[0].toUpperCase() + direction.slice(1) + ')', 'Yellow-Block', {
      cycleDuration: 2, activeFrom: 1.1, score: 0,
      kenneyPixelPlatformerSpikeTileId: kenneyPixelPlatformerTileId('Spikes')
    }
  ))
];

const KENNEY_PIXEL_PLATFORMER_ENTITIES = [
  { type: 'item', subtype: 'coin_gold', label: 'Gold Coin (Pixel Platformer)', icon: '\u{1FA99}', defaultProps: { score: 100, fxBindings: { collect: '__none__' }, kenneyPixelPlatformer: true, animationPrefix: 'kenneyPixelPlatformerCoin' }, defaultTileId: 'kenney-pixel-platformer-16:Coin-Frame-1', source: 'Kenney Pixel Platformer', gameModes: ['platformer', 'top-down'] },
  { type: 'item', subtype: 'heart', label: 'Heart (Pixel Platformer)', icon: '\u2764\uFE0F', defaultProps: { effect: 'heal', hp: 1, kenneyPixelPlatformer: true }, defaultTileId: 'kenney-pixel-platformer-16:Heart', source: 'Kenney Pixel Platformer', gameModes: ['platformer', 'top-down'] },
  { type: 'item', subtype: 'gem_blue', label: 'Gem (Pixel Platformer)', icon: '\u{1F48E}', defaultProps: { score: 500, kenneyPixelPlatformer: true }, defaultTileId: 'kenney-pixel-platformer-16:Gem', source: 'Kenney Pixel Platformer', gameModes: ['platformer', 'top-down'] },
  { type: 'item', subtype: 'key_yellow', label: 'Yellow Key (Pixel Platformer)', icon: '\u{1F511}', defaultProps: { key_color: 'yellow', kenneyPixelPlatformer: true }, defaultTileId: 'kenney-pixel-platformer-16:Key', source: 'Kenney Pixel Platformer', gameModes: ['platformer', 'top-down'] },
  { type: 'decoration', subtype: 'kpp_tree_green', label: 'Green Tree Canopy (Pixel Platformer)', icon: '\u{1F333}', defaultProps: { kenneyPixelPlatformer: true }, defaultTileId: 'kenney-pixel-platformer-16:Tree-Leaves-Green-Block', source: 'Kenney Pixel Platformer', gameModes: ['top-down'] },
  { type: 'decoration', subtype: 'kpp_tree_orange', label: 'Orange Tree Canopy (Pixel Platformer)', icon: '\u{1F333}', defaultProps: { kenneyPixelPlatformer: true }, defaultTileId: 'kenney-pixel-platformer-16:Tree-Leaves-Block-Orange', source: 'Kenney Pixel Platformer', gameModes: ['top-down'] },
  { type: 'decoration', subtype: 'kpp_tree_trunk', label: 'Tree Trunk (Pixel Platformer)', icon: '\u{1F333}', defaultProps: { kenneyPixelPlatformer: true }, defaultTileId: 'kenney-pixel-platformer-16:Tree-Trunk-Green', source: 'Kenney Pixel Platformer', gameModes: ['top-down'] },
  ...KENNEY_PIXEL_PLATFORMER_DECORATIONS
];

const KENNEY_16X16_BRICKS = [
  ...[
    ['grey-brick-block', 'Grey Brick Block', 'grey_brick_block'],
    ['red-brick-block', 'Red Brick Block', 'brown_brick_block'],
    ['yellow-bricks', 'Yellow Bricks', 'brown_brick_block'],
    ['tan-bricks', 'Tan Bricks', 'brown_brick_block'],
    ['bricks-dark-castle', 'Dark Castle Bricks', 'brown_brick_block'],
    ['bricks-darker-castle', 'Darker Castle Bricks', 'brown_brick_block'],
    ['bricks-grey-castle', 'Grey Castle Bricks', 'grey_brick_block'],
    ['bricks-white-castle', 'White Castle Bricks', 'grey_brick_block'],
    ['darkbrown-castle', 'Dark Brown Castle Block', 'brown_brick_block'],
    ['lightbrown-castle', 'Light Brown Castle Block', 'brown_brick_block'],
    ['tan-castle', 'Tan Castle Block', 'brown_brick_block'],
    ['yellow-castle', 'Yellow Castle Block', 'brown_brick_block'],
    ['yellow-block', 'Yellow Block', 'brown_brick_block'],
    ['yellow-block-b', 'Yellow Block (B)', 'brown_brick_block'],
    ['yellow-framed-block', 'Yellow Framed Block', 'brown_brick_block'],
    ['green-block', 'Green Block', 'brown_brick_block'],
    ['red-block', 'Red Block', 'brown_brick_block'],
    ['blue-block', 'Blue Block', 'brown_brick_block'],
    ['grey-block', 'Grey Block', 'grey_brick_block'],
    ['grey-framed-block', 'Grey Framed Block', 'grey_brick_block'],
    ['tan-block', 'Tan Block', 'brown_brick_block'],
    ['tan-framed-block', 'Tan Framed Block', 'brown_brick_block'],
    ['lightbrown-block', 'Light Brown Block', 'brown_brick_block'],
    ['lightbrown-framed-block', 'Light Brown Framed Block', 'brown_brick_block'],
    ['brown-block', 'Brown Block', 'brown_brick_block'],
    ['brown-framed-block', 'Brown Framed Block', 'brown_brick_block']
  ].map(([tileId, label, subtype]) => makeKenney16Def(
    'obstacle', subtype, tileId === 'darkbrown-castle' ? 'Dark Brown Castle Bricks' : label, '\u{1F9F1}', tileId, {
      score: 0,
      kenney16Block: true,
      kenney16Breakable: tileId === 'bricks-grey-castle' || tileId === 'darkbrown-castle'
    }
  )),
  ...[
    ['brown', 'coin', ''], ['brown', 'coin', 'b'], ['brown', 'exclam', ''], ['brown', 'exclam', '2'], ['brown', 'explos', ''], ['brown', 'explos', 'b'],
    ['darkbrown', 'coin', ''], ['darkbrown', 'coin', 'b'], ['darkbrown', 'exclam', ''], ['darkbrown', 'exclam', 'b'], ['darkbrown', 'explos', ''], ['darkbrown', 'explos', 'b'],
    ['grey', 'coin', ''], ['grey', 'coin', 'b'], ['grey', 'exclam', ''], ['grey', 'exclam', 'b'], ['grey', 'explos', ''], ['grey', 'explos', 'b'],
    ['tan', 'coin', ''], ['tan', 'coin', 'b'], ['tan', 'exclam', ''], ['tan', 'exclam', 'b'], ['tan', 'explos', ''], ['tan', 'explos', 'b'],
    ['yellow', 'coin', ''], ['yellow', 'coin', 'b'], ['yellow', 'exclam', ''], ['yellow', 'exclam', 'b'], ['yellow', 'explos', ''], ['yellow', 'explos', 'b']
  ].map(([color, kind, variant]) => {
    const display = {
      coin: ['Coin', 'coin_block', '\u{1F4B0}', 'coin_gold'],
      exclam: ['Heart', 'heart_block', '\u2764\uFE0F', 'heart'],
      explos: ['Explosive', 'yellow_block', '\u{1F4A3}', 'bomb']
    }[kind];
    const variantLabel = variant ? ' (' + (variant === '2' ? '2' : variant.toUpperCase()) + ')' : '';
    const tileId = color + '-' + kind + (variant ? '-' + variant : '') + '-block';
    return makeKenney16Def(
      'obstacle', display[1], (color === 'darkbrown' ? 'Dark Brown' : color[0].toUpperCase() + color.slice(1)) + ' ' + display[0] + ' Block' + variantLabel,
      display[2], tileId, {
        hits: 1, contents: display[3], kenney16SpriteSet: 'block',
        kenney16BlockKind: kind, kenney16BlockVariant: variant
      }
    );
  }),
  ...[
    ['crate-b', 'Brown Crate (B)', 'brown_crate'],
    ['crate-plank', 'Brown Plank Crate', 'brown_plank_crate'],
    ['crate-planks', 'Brown Planks Crate', 'brown_planks_crate'],
    ['crate-slats', 'Brown Slatted Crate', 'brown_crate']
  ].map(([tileId, label, subtype]) => makeKenney16Def(
    'obstacle', subtype, label, '\u{1F4E6}', tileId, { score: 0, contents: '' }
  )),
  ...['blue', 'green', 'red', 'yellow'].map(color => makeKenney16Def(
    'obstacle', 'lock_block_' + color, color[0].toUpperCase() + color.slice(1) + ' Lock Block', '\u{1F512}', color + '-lock-block',
    { locked: true, keyColor: color, kenney16SpriteSet: 'lock' }
  )),
  ...['blue', 'green', 'red', 'yellow'].flatMap(color => ['plain', 'b'].map(variant => makeKenney16Def(
    'obstacle', 'switch', color[0].toUpperCase() + color.slice(1) + ' Switch' + (variant === 'b' ? ' (B)' : ''), '\u{1F518}',
    color + '-switch' + (variant === 'b' ? '-b' : ''),
    { color, pressed: false, targetFlag: '', persistent: false, behavior: 'switch_blocks', rotationDegrees: 90, rotationDirection: 'clockwise', kenney16SpriteSet: 'switch', kenney16SwitchVariant: variant }
  ))),
  ...['left', 'middle', 'right'].map(position => makeKenney16Def(
    'obstacle', 'lever', 'Lever (' + position[0].toUpperCase() + position.slice(1) + ')', '\u{1F579}\uFE0F', 'lever-' + position,
    { position, validPositions: ['middle', 'left', 'right'], targetFlag: '', behavior: 'rotate_level', targetConveyorId: '', conveyorTurnDirection: 'clockwise', rotationDegrees: 90, rotationDirection: 'clockwise', kenney16SpriteSet: 'lever' }
  )),
  ...(/** @type {[string, number, number][]} */ ([
    ['up', 0, 750], ['right', 90, 10000], ['down', 180, 750], ['left', 270, 10000]
  ])).map(([direction, rotation, force]) => makeKenney16Def(
    'obstacle', 'spring', 'Spring (' + direction[0].toUpperCase() + direction.slice(1) + ')', '\u2B06\uFE0F', 'spring-down',
    { force, state: 'ready', kenney16SpriteSet: 'spring', kenney16SpringDirection: direction }, { rotation }
  )),
  ...['small', 'tall'].flatMap(size => ['up', 'right', 'down', 'left'].map(direction => {
    const rotations = { up: 0, right: 90, down: 180, left: 270 };
    const arrows = { up: '\u2B06\uFE0F', right: '\u27A1\uFE0F', down: '\u2B07\uFE0F', left: '\u2B05\uFE0F' };
    return makeKenney16Def(
      'obstacle', 'pop_up_spikes', size[0].toUpperCase() + size.slice(1) + ' Spikes (' + direction[0].toUpperCase() + direction.slice(1) + ')', arrows[direction],
      'spikes-' + size, { hp: 99, pattern: 'pop_up', triggerRange: 4, popUpSpeed: 10, score: 0, dropDirection: direction },
      { rotation: rotations[direction], dropDirection: direction }
    );
  })),
  ...['blue', 'green', 'pink', 'red', 'yellow'].map(color => makeKenney16Def(
    'obstacle', 'lava_fireball', color[0].toUpperCase() + color.slice(1) + ' Fireball', '\u{1F525}', color + '-fireball-1',
    { jumpForce: -600, speed: 100, score: 200, animationPrefix: 'kenney16_fireball_' + color, kenney16FireballColor: color }
  ))
];

const KENNEY_16X16_SPECIAL_OBSTACLES = [
  makeKenney16Def('obstacle', 'yellow_block_ladder', 'Yellow Ladder Block (16x16)', '\u{1FA9C}', 'yellow-block', {
    ladderHeight: 5, contents: 'ladder', kenney16SpriteSet: 'block', kenneyPixelPlatformerIndestructible: true,
    kenneyPixelPlatformerLadderTopTileId: 'ladder-top',
    kenneyPixelPlatformerLadderMiddleTileId: 'ladder-middle'
  }),
  makeKenney16Def('obstacle', 'steppable_block', 'Timed Block', '\u23F3', 'yellow-framed-block', {
    timer: 3.0, pattern: 'step_timer', score: 0
  }),
  ...[
    ['red', 'Red', '\u{1F534}', 'heart'],
    ['yellow', 'Yellow', '\u{1F7E1}', 'coin_gold'],
    ['blue', 'Blue', '\u{1F535}', 'bomb'],
    ['green', 'Green', '\u{1F7E2}', '1up']
  ].map(([color, label, icon, contents]) => makeKenney16Def(
    'obstacle', 'switch_block_' + color, label + ' Switch Block', icon, color + '-block',
    { switchColor: color, solid: false, kenney16SpriteSet: 'switch_block' }
  )),
  ...['down', 'up', 'left', 'right'].map(direction => makeKenney16Def(
    'obstacle', 'chain_block', 'Chain Block (' + direction[0].toUpperCase() + direction.slice(1) + ')', '\u{26D3}',
    'bricks-grey-castle', {
      triggerRange: 4, score: 500, dropDirection: direction,
      kenney16ChainTileId: direction === 'left' || direction === 'right'
        ? 'Kenney-16x16-Addendum-Chain-Middle-Horizontal'
        : 'Kenney-16x16-Addendum-Chain-Middle',
      kenney16ChainSpikeTileId: 'spikes-tall'
    }, { dropDirection: direction }
  )),
  ...['down', 'up', 'left', 'right'].map(direction => makeKenney16Def(
    'obstacle', 'falling_brick_spike', 'Grey Castle Brick Spike (' + direction[0].toUpperCase() + direction.slice(1) + ')', '\u{1F4A2}',
    'bricks-grey-castle', { triggerRange: 4, dropDirection: direction, score: 500, kenney16BrickTileId: 'bricks-grey-castle' },
    { dropDirection: direction }
  )),
  makeKenney16Def('obstacle', 'falling_grey_block', 'Falling Grey Block', '\u{1FAA8}', 'bricks-grey-castle', {
    triggerRange: 4, score: 0
  }),
  makeKenney16Def('obstacle', 'brick_fireball', 'Grey Brick + Fireball', '\u{1F525}', 'bricks-grey-castle', {
    orbitSpeed: 2, score: 200, kenney16OrbitFireballColor: 'red'
  })
];

const makeKenney16CombinedDoor = (name, keyColor, topBase, bottomTileId, topSuffix = '') => ['short', 'tall'].map(height => makeKenney16Def(
  'goalpost', 'locked_door', height[0].toUpperCase() + height.slice(1) + ' ' + name, '\u{1F512}', bottomTileId,
  { nextMapId: '', locked: true, keyColor, kenney16DoorTopTileId: topBase + '-' + height + '-top' + topSuffix }
));

const KENNEY_16X16_COMBINED_DOORS = [
  ...makeKenney16CombinedDoor('Blue Door', 'blue', 'blue-door', 'blue-door-bottom'),
  ...makeKenney16CombinedDoor('Blue Arched Door', 'blue', 'blue-door-arched', 'blue-door-arched-bottom'),
  ...makeKenney16CombinedDoor('Green Door', 'green', 'green-door', 'green-door-bottom'),
  ...makeKenney16CombinedDoor('Green Arched Door', 'green', 'green-door-arched', 'green-door-arched-bottom'),
  ...makeKenney16CombinedDoor('Yellow Door', 'yellow', 'yellow-door', 'yellow-door-bottom'),
  ...makeKenney16CombinedDoor('Yellow Arched Door', 'yellow', 'yellow-door-arched', 'yellow-door-arched-bottom'),
  ...makeKenney16CombinedDoor('Locked Door', 'blue', 'door-locked', 'door-locked-bottom'),
  ...makeKenney16CombinedDoor('Locked Castle Door', 'blue', 'door-locked', 'door-locked-bottom-castle', '-castle')
];

const KENNEY_16X16_GOALS = [
  ...['blue', 'green', 'red', 'yellow'].map(color => makeKenney16Def(
    'goalpost', 'goal_flag', color[0].toUpperCase() + color.slice(1) + ' Goal Flag', '\u{1F6A9}', color + '-flag-droop',
    { nextMapId: '', condition: 'none', kenney16FlagColor: color }
  )),
  makeKenney16Def('goalpost', 'save_point', 'Blue Save Flag', '\u{1F4BE}', 'blue-flag-droop', { isCheckpoint: true, kenney16FlagColor: 'blue' }),
  makeKenney16Def('goalpost', 'exit_sign', 'Exit Sign', '\u{1FAA7}', 'sign-exit', { nextMapId: '', condition: 'none' }),
  makeKenney16Def('goalpost', 'save_point', 'Save Sign', '\u{1F4BE}', 'sign-save', { isCheckpoint: true }),
  ...KENNEY_16X16_COMBINED_DOORS,
  ...['', '-castle'].flatMap(suffix => ['short', 'tall'].map(height => makeKenney16Def(
    'goalpost', 'bonus_door', height[0].toUpperCase() + height.slice(1) + ' Unlocked' + (suffix ? ' Castle' : '') + ' Door', '\u{1F6AA}',
    'door-unlocked-bottom' + suffix,
    { nextMapId: '', condition: 'none', kenney16DoorTopTileId: 'door-unlocked-' + height + '-top' + suffix }
  ))),
];

/**
 * One palette entry. `defaultProps` is open because each family carries its own prop keys;
 * the fields below are the ones the editor, the exporter and the palette read.
 * @typedef {{
 *   type: string,
 *   subtype: string,
 *   label: string,
 *   icon: string,
 *   defaultTileId?: string,
 *   defaultProps?: Record<string, any>,
 *   source?: string,
 *   decorationSource?: string,
 *   rotation?: number,
 *   movementNpc?: boolean,
 *   isCheckpoint?: boolean,
 *   [extra: string]: any
 * }} EntityDef
 */
/** @type {EntityDef[]} */
export const ENTITY_DEFS = [
  // Players & Spawns
  ...KENNEY_16X16_PLAYERS,
  { type: 'spawnpoint', subtype: 'player_beige', label: 'Beige player (Oozi)', icon: '\u{1F680}', defaultProps: { name: 'Oozi' }, defaultTileId: 'character_beige_front', source: 'Kenney Platformer 1.1' },
  { type: 'spawnpoint', subtype: 'player_green', label: 'Green player (Oopi)', icon: '\u{1F680}', defaultProps: { name: 'Oopi' }, defaultTileId: 'character_green_front', source: 'Kenney Platformer 1.1' },
  { type: 'spawnpoint', subtype: 'player_pink', label: 'Pink player (Oodi)', icon: '\u{1F680}', defaultProps: { name: 'Oodi' }, defaultTileId: 'character_pink_front', source: 'Kenney Platformer 1.1' },
  { type: 'spawnpoint', subtype: 'player_purple', label: 'Purple player (Oobi)', icon: '\u{1F680}', defaultProps: { name: 'Oobi' }, defaultTileId: 'character_purple_front', source: 'Kenney Platformer 1.1' },
  { type: 'spawnpoint', subtype: 'player_yellow', label: 'Yellow player (Ooli)', icon: '\u{1F680}', defaultProps: { name: 'Ooli' }, defaultTileId: 'character_yellow_front', source: 'Kenney Platformer 1.1' },
  { type: 'spawnpoint', subtype: 'player_handheld', label: 'Handheld player', icon: '\u{1F4F1}', defaultProps: { name: 'Handheld Player' }, defaultTileId: 'HandheldPlayer_Idle', source: 'Simplified Platformer' },
  { type: 'spawnpoint', subtype: 'player_stomper', label: 'Stomper Player', icon: '\u{1F3C3}', defaultProps: { name: 'Stomper' }, defaultTileId: 'Stomper_Player_run1', source: 'Stomper' },
  
  // Basic Walkers
  { type: 'enemy', subtype: 'clyde', label: 'Clyde', icon: '\u{1F47B}', defaultProps: { hp: 1, speed: 0.75, pattern: 'track', score: 200, stationary: false, direction: -1, drop: '' }, defaultTileId: 'clyde_a' },
  { type: 'enemy', subtype: 'slime_normal', label: 'Slime', icon: '\u{1F4A7}', defaultProps: { hp: 1, speed: 0.375, pattern: 'walk', score: 100, direction: -1, drop: '' }, defaultTileId: 'slime_normal_walk_a' },
  { type: 'enemy', subtype: 'slime_wall', label: 'Wall Slime', icon: '\u{1F4A7}', rotation: 90, defaultProps: { hp: 1, speed: 0.375, pattern: 'wall_vertical', score: 150, direction: 1, drop: '' }, defaultTileId: 'slime_normal_walk_a' },
  { type: 'enemy', subtype: 'slime_ceiling', label: 'Upside-down Slime', icon: '\u{1F4A7}', rotation: 180, defaultProps: { hp: 1, speed: 0.375, pattern: 'ceiling_horizontal', score: 150, direction: 1, drop: '' }, defaultTileId: 'slime_normal_walk_a' },
  { type: 'enemy', subtype: 'ladybug', label: 'Ladybug', icon: '\u{1F41E}', defaultProps: { hp: 1, speed: 0.3, pattern: 'walk', score: 150, direction: -1, drop: '' }, defaultTileId: 'ladybug_walk_a' },
  { type: 'enemy', subtype: 'mouse', label: 'Mouse', icon: '\u{1F42D}', defaultProps: { hp: 1, speed: 0.55, pattern: 'walk', score: 200, direction: -1, drop: '' }, defaultTileId: 'mouse_walk_a' },
  { type: 'enemy', subtype: 'frog', label: 'Frog', icon: '\u{1F438}', defaultProps: { hp: 1, speed: 0.45, pattern: 'jump', score: 200, direction: -1, drop: '' }, defaultTileId: 'frog_idle' },
  { type: 'enemy', subtype: 'worm_normal', label: 'Worm', icon: '\u{1F41B}', defaultProps: { hp: 1, speed: 0.25, pattern: 'walk', score: 100, direction: -1, drop: '' }, defaultTileId: 'worm_normal_move_a' },
  { type: 'enemy', subtype: 'worm_ring', label: 'Worm (Ring)', icon: '\u{1F48D}', defaultProps: { hp: 1, speed: 0.25, pattern: 'walk', score: 150, direction: -1, drop: '' }, defaultTileId: 'worm_ring_move_a' },

  // Flying-type
  { type: 'enemy', subtype: 'bee', label: 'Bee', icon: '\u{1F41D}', defaultProps: { hp: 1, speed: 0.5, pattern: 'fly', score: 200, direction: -1, drop: '' }, defaultTileId: 'bee_a' },
  { type: 'enemy', subtype: 'fly', label: 'Fly', icon: '\u{1FAB0}', defaultProps: { hp: 1, speed: 0.625, pattern: 'fly', score: 200, direction: -1, drop: '' }, defaultTileId: 'fly_a' },
  { type: 'enemy', subtype: 'stomper_walker', label: 'Stomper Walker', icon: '\u{1F47E}', defaultProps: { hp: 1, speed: 1.5, pattern: 'walk', score: 100, direction: -1, drop: '' }, defaultTileId: 'Stomper_Walking_walk1' },
  { type: 'enemy', subtype: 'stomper_flyer', label: 'Stomper Flyer', icon: '\u{1F47E}', defaultProps: { hp: 1, speed: 2, pattern: 'fly', score: 200, direction: -1, drop: '' }, defaultTileId: 'Stomper_Flying_flying1' },

  // Aquatic
  { type: 'enemy', subtype: 'fish_blue', label: 'Blue Fish', icon: '\u{1F41F}', defaultProps: { hp: 1, speed: 0.25, pattern: 'patrol', score: 100, drop: '' }, defaultTileId: 'fish_blue_swim_a' },
  { type: 'enemy', subtype: 'fish_yellow', label: 'Yellow Fish', icon: '\u{1F420}', defaultProps: { hp: 1, speed: 0.5, pattern: 'patrol', score: 150, drop: '' }, defaultTileId: 'fish_yellow_swim_a' },
  { type: 'enemy', subtype: 'fish_purple', label: 'Purple Fish', icon: '\u{1F421}', defaultProps: { hp: 1, pattern: 'attack', score: 200, drop: '' }, defaultTileId: 'fish_purple_up' },

  // Spiny-type (Hurt when jumping on)
  { type: 'enemy', subtype: 'slime_spike', label: 'Slime Spike', icon: '\u{1F335}', defaultProps: { hp: 1, speed: 0.375, pattern: 'walk', score: 200, direction: -1, drop: '' }, defaultTileId: 'slime_spike_walk_a' },
  { type: 'enemy', subtype: 'slime_fire', label: 'Fire Slime', icon: '\u{1F525}', defaultProps: { hp: 1, speed: 0.45, pattern: 'walk', score: 250, direction: -1, drop: '' }, defaultTileId: 'slime_fire_walk_a' },

  // Koopa-type (Shells)
  { type: 'enemy', subtype: 'snail', label: 'Snail', icon: '\u{1F40C}', defaultProps: { hp: 2, speed: 0.2, pattern: 'walk', score: 300, direction: -1, drop: '' }, defaultTileId: 'snail_walk_a' },
  { type: 'enemy', subtype: 'snail_wall', label: 'Wall Snail', icon: '\u{1F40C}', rotation: 90, defaultProps: { hp: 2, speed: 0.2, pattern: 'wall_vertical', score: 400, direction: 1, drop: '' }, defaultTileId: 'snail_walk_a' },
  { type: 'enemy', subtype: 'snail_ceiling', label: 'Upside-down Snail', icon: '\u{1F40C}', rotation: 180, defaultProps: { hp: 2, speed: 0.2, pattern: 'ceiling_horizontal', score: 500, direction: 1, drop: '' }, defaultTileId: 'snail_walk_a' },
  ...KENNEY_16X16_LIQUIDS,
  ...KPP_LIQUIDS,
  ...K11_LIQUIDS,
  ...KENNEY_16X16_ENEMIES,
  ...ROCKY_ROADS_ENEMIES,
  ...KENNEY_16X16_SEGMENTED_ENEMIES,

  // Piranha-type (Stationary/Plant)
  { type: 'enemy', subtype: 'barnacle', label: 'Barnacle', icon: '\u{1F9B7}', defaultProps: { hp: 1, pattern: 'static', score: 200, drop: '' }, defaultTileId: 'barnacle_attack_a' },

  // Thwimp-type
  { type: 'enemy', subtype: 'slime_block', label: 'Slime Block', icon: '\u{1F9CA}', defaultProps: { hp: 1, speed: 0.5, pattern: 'jump', score: 300, direction: -1, drop: '' }, defaultTileId: 'slime_block_walk_a' },

  // Items - Coins
  ...KENNEY_16X16_ITEMS,
  ...KENNEY_PIXEL_PLATFORMER_ENTITIES,
  { type: 'item', subtype: 'coin_gold', label: 'Gold Coin', icon: '\u{1FA99}', defaultProps: { score: 100 }, defaultTileId: 'coin_gold' },
  { type: 'item', subtype: 'coin_silver', label: 'Silver Coin', icon: '\u{1FA99}', defaultProps: { score: 50 }, defaultTileId: 'coin_silver' },
  { type: 'item', subtype: 'coin_bronze', label: 'Bronze Coin', icon: '\u{1FA99}', defaultProps: { score: 10 }, defaultTileId: 'coin_bronze' },
  
  // Items - Gems (Dragon Coins / Special)
  { type: 'item', subtype: 'gem_blue', label: 'Blue Gem', icon: '\u{1F48E}', defaultProps: { score: 500, collect_set: true }, defaultTileId: 'gem_blue' },
  { type: 'item', subtype: 'gem_green', label: 'Green Gem', icon: '\u{1F48E}', defaultProps: { score: 500, collect_set: true }, defaultTileId: 'gem_green' },
  { type: 'item', subtype: 'gem_red', label: 'Red Gem', icon: '\u{1F48E}', defaultProps: { score: 500, collect_set: true }, defaultTileId: 'gem_red' },
  { type: 'item', subtype: 'gem_yellow', label: 'Yellow Gem', icon: '\u{1F48E}', defaultProps: { score: 500, collect_set: true }, defaultTileId: 'gem_yellow' },
  { type: 'item', subtype: 'stomper_gem', label: 'Stomper Gem', icon: '\u{1F48E}', defaultProps: { score: 200 }, defaultTileId: 'Stomper_Object_gems_gem1', source: 'Stomper' },
  { type: 'item', subtype: 'stomper_sapphire', label: 'Stomper Sapphire', icon: '\u{1F48E}', defaultProps: { score: 500 }, defaultTileId: 'Stomper_Object_star_zaphire1', source: 'Stomper' },
  
  ...ROCKY_ROADS_COINS,
  ...ROCKY_ROADS_HEARTS,
  ...ROCKY_ROADS_HAZARDS,

  // Items - Powerups
  { type: 'item', subtype: 'heart', label: 'Heart (+HP)', icon: '\u2764\uFE0F', defaultProps: { effect: 'heal', hp: 1 }, defaultTileId: 'heart' },
  { type: 'item', subtype: 'rr_banana', label: 'Rocky Roads Banana', icon: '\u{1F34C}', defaultProps: { effect: 'heal', hp: 2 }, defaultTileId: 'Rocky-Roads-Banana-Amigaish', source: 'Rocky Roads' },
  { type: 'item', subtype: 'rr_banana_b', label: 'Rocky Roads Banana B', icon: '\u{1F34C}', defaultProps: { effect: 'heal', hp: 2 }, defaultTileId: 'Rocky-Roads-Banana-Amigaish-B', source: 'Rocky Roads' },
  { type: 'item', subtype: 'rr_apple', label: 'Rocky Roads Apple', icon: '\u{1F34E}', defaultProps: { effect: 'heal', hp: 1 }, defaultTileId: 'Rocky-Roads-Apple-Amigaish', source: 'Rocky Roads' },
  { type: 'item', subtype: 'rr_apple_2', label: 'Rocky Roads Apple 2', icon: '\u{1F34E}', defaultProps: { effect: 'heal', hp: 1 }, defaultTileId: 'Rocky-Roads-Apple-Amigaish-2', source: 'Rocky Roads' },
  { type: 'item', subtype: 'rr_apple_b', label: 'Rocky Roads Apple B', icon: '\u{1F34E}', defaultProps: { effect: 'heal', hp: 1 }, defaultTileId: 'Rocky-Roads-Apple-Amigaish-B', source: 'Rocky Roads' },
  { type: 'item', subtype: 'star', label: 'Star (Invinc)', icon: '\u2B50', defaultProps: { effect: 'invincible', duration: 10 }, defaultTileId: 'star' },
  { type: 'item', subtype: 'bomb', label: 'Bomb', icon: '\u{1F4A3}', defaultProps: { effect: 'explode' }, defaultTileId: 'bomb' },
  
  // Items - Keys
  { type: 'item', subtype: 'key_blue', label: 'Blue Key', icon: '\u{1F511}', defaultProps: { key_color: 'blue' }, defaultTileId: 'key_blue' },
  { type: 'item', subtype: 'key_green', label: 'Green Key', icon: '\u{1F511}', defaultProps: { key_color: 'green' }, defaultTileId: 'key_green' },
  { type: 'item', subtype: 'key_red', label: 'Red Key', icon: '\u{1F511}', defaultProps: { key_color: 'red' }, defaultTileId: 'key_red' },
  { type: 'item', subtype: 'key_yellow', label: 'Yellow Key', icon: '\u{1F511}', defaultProps: { key_color: 'yellow' }, defaultTileId: 'key_yellow' },

  // Items - Legacy/Misc
  { type: 'item', subtype: 'mushroom', label: 'Mushroom', icon: '\u{1F344}', defaultProps: { score: 1000, effect: 'grow' }, defaultTileId: 'generic-platformer:Mushroom-Small' },
  { type: 'item', subtype: 'fire_flower', label: 'Fire Flower', icon: '\u{1F338}', defaultProps: { score: 1000, effect: 'fire' }, defaultTileId: 'generic-platformer:Flower' },
  { type: 'item', subtype: '1up', label: '1-Up', icon: '\u{1F49A}', defaultProps: { score: 0, effect: 'extra_life' }, defaultTileId: 'green-mushroom-small' },

  // NPCs
  { type: 'npc', subtype: 'friendly', label: 'NPC (Friendly)', icon: '\u{1F4AC}', defaultProps: { name: 'NPC', dialogue: 'Hello!' } },
  { type: 'npc', subtype: 'shopkeeper', label: 'Shopkeeper', icon: '\u{1F6D2}', defaultProps: { name: 'Shop', dialogue: 'Welcome to my shop!' } },
  { type: 'npc', subtype: 'rr_cloud_move_1', label: 'Rocky Roads Cloud 1 (Movement NPC)', icon: '\u2601\uFE0F', defaultTileId: 'Rocky-Roads-Clouds-Frame-1', movementNpc: true, defaultProps: { movement: true, direction: 'right', speed: 1 } },
  { type: 'npc', subtype: 'rr_cloud_move_2', label: 'Rocky Roads Cloud 2 (Movement NPC)', icon: '\u2601\uFE0F', defaultTileId: 'Rocky-Roads-Clouds-Frame-2', movementNpc: true, defaultProps: { movement: true, direction: 'right', speed: 1 } },
  { type: 'npc', subtype: 'rr_cloud_move_3', label: 'Rocky Roads Cloud 3 (Movement NPC)', icon: '\u2601\uFE0F', defaultTileId: 'Rocky-Roads-Clouds-Frame-3', movementNpc: true, defaultProps: { movement: true, direction: 'right', speed: 1 } },

  // Goalposts
  ...KENNEY_16X16_GOALS,
  ...['Door-1', 'Door-2', 'Door-Industrial', 'Door-Industrial-Open'].map(name => ({
    type: 'goalpost', subtype: 'bonus_door', label: name.replaceAll('-', ' ') + ' (Pixel Platformer)',
    icon: '\u{1F6AA}', defaultTileId: kenneyPixelPlatformerTileId(name), source: 'Kenney Pixel Platformer',
    defaultProps: { nextMapId: '', condition: 'none', kenneyPixelPlatformer: true }
  })),
  { type: 'goalpost', subtype: 'goal_flag', label: 'Flag (Pixel Platformer)', icon: '\u{1F6A9}',
    defaultTileId: kenneyPixelPlatformerTileId('Flag-Frame-1'), source: 'Kenney Pixel Platformer',
    defaultProps: { nextMapId: '', condition: 'none', animationPrefix: 'kenneyPixelPlatformerFlag' } },
  { type: 'goalpost', subtype: 'goal_flag', label: 'Goal Flag', icon: '\u{1F6A9}', defaultProps: { nextMapId: '', condition: 'none' }, defaultTileId: 'flag_red_a' },
  { type: 'goalpost', subtype: 'save_point', label: 'Save Point', icon: '\u{1F4BE}', defaultProps: { isCheckpoint: true }, defaultTileId: 'flag_blue_a' },
  { type: 'goalpost', subtype: 'pf_save_point', label: 'Pixel Frog Save Point', icon: '\u{1F4BE}', defaultProps: { isCheckpoint: true }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-checkpoints-checkpoint-checkpoint-no-flag:frame-01', source: 'Pixel Frog' },
  { type: 'goalpost', subtype: 'pf_trophy', label: 'Pixel Frog Trophy', icon: '\u{1F3C6}', defaultProps: {}, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-checkpoints-end-end-idle:frame-01', source: 'Pixel Frog' },
  { type: 'goalpost', subtype: 'bonus_door', label: 'Bonus Door', icon: '\u{1F6AA}', defaultProps: { nextMapId: '', condition: 'none' }, defaultTileId: 'door_open' },
  { type: 'goalpost', subtype: 'locked_door', label: 'Locked Door', icon: '\u{1F512}', defaultProps: { nextMapId: '', locked: true, keyColor: 'blue' }, defaultTileId: 'door_closed' },
  { type: 'goalpost', subtype: 'small_door', label: 'Small Door', icon: '\u{1F6AA}', defaultProps: { nextMapId: '', condition: 'none' }, defaultTileId: 'door_closed_top' },
  { type: 'goalpost', subtype: 'paired_door', label: 'Paired Door', icon: '\u{1F6AA}', defaultProps: { pairId: '' }, defaultTileId: 'door_closed_top' },
  { type: 'goalpost', subtype: 'exit_sign', label: 'Exit Sign', icon: '\u{1FAA7}', defaultProps: { nextMapId: '', condition: 'none' }, defaultTileId: 'sign_exit' },
  { type: 'goalpost', subtype: 'stomper_door', label: 'Stomper Warp Door', icon: '\u{1F6AA}', defaultProps: { nextMapId: '', condition: 'none', requiredGems: 3 }, defaultTileId: 'Stomper_Object_door_door', source: 'Stomper' },

  // Visual-only terrain decorations. These are entities so they can use the
  // layer's placement modes without affecting the tile collision grid.
  { type: 'decoration', subtype: 'snow', label: 'Snow', icon: '\u2744\uFE0F', defaultProps: {}, defaultTileId: 'snow', decorationSource: 'Kenney Platformer 1.1' },
  { type: 'decoration', subtype: 'bush', label: 'Bush', icon: '\u{1F333}', defaultProps: {}, defaultTileId: 'bush', decorationSource: 'Kenney Platformer 1.1' },
  { type: 'decoration', subtype: 'cactus', label: 'Cactus', icon: '\u{1F335}', defaultProps: {}, defaultTileId: 'cactus', decorationSource: 'Kenney Platformer 1.1' },
  { type: 'decoration', subtype: 'fence', label: 'Fence', icon: '\u{1F6A7}', defaultProps: {}, defaultTileId: 'fence', decorationSource: 'Kenney Platformer 1.1' },
  { type: 'decoration', subtype: 'fence_broken', label: 'Broken Fence', icon: '\u{1F6A7}', defaultProps: {}, defaultTileId: 'fence_broken', decorationSource: 'Kenney Platformer 1.1' },
  { type: 'decoration', subtype: 'grass', label: 'Grass', icon: '\u{1F33F}', defaultProps: {}, defaultTileId: 'grass', decorationSource: 'Kenney Platformer 1.1' },
  { type: 'decoration', subtype: 'grass_purple', label: 'Purple Grass', icon: '\u{1F33F}', defaultProps: {}, defaultTileId: 'grass_purple', decorationSource: 'Kenney Platformer 1.1' },
  { type: 'decoration', subtype: 'mushroom_brown', label: 'Brown Mushroom', icon: '\u{1F344}', defaultProps: {}, defaultTileId: 'mushroom_brown', decorationSource: 'Kenney Platformer 1.1' },
  { type: 'decoration', subtype: 'mushroom_red', label: 'Red Mushroom', icon: '\u{1F344}', defaultProps: {}, defaultTileId: 'mushroom_red', decorationSource: 'Kenney Platformer 1.1' },
  ...SCRIBBLE_DECORATION_TILE_IDS.map(tileId => makeDecorationDef(tileId, 'Kenney Scribble Platformer')),
  makeDecorationDef('GrassDecoration', 'Kenney Simplified Platformer'),
  ...KENNEY_DECORATION_TILE_IDS.map(tileId => makeDecorationDef(tileId, 'Kenney 16x16')),
  { type: 'decoration', subtype: 'stomper_world_plant', label: 'Stomper World Plant', icon: '\u{1F33F}', defaultProps: {}, defaultTileId: 'Stomper_World_plant', decorationSource: 'Stomper' },
  { type: 'decoration', subtype: 'stomper_plant', label: 'Stomper Plant', icon: '\u{1F33F}', defaultProps: {}, defaultTileId: 'Stomper_Terrain_3_5', decorationSource: 'Stomper' },
  { type: 'decoration', subtype: 'stomper_large_plant', label: 'Stomper Large Plant', icon: '\u{1F33F}', defaultProps: {}, defaultTileId: 'Stomper_World_plant', decorationSource: 'Stomper' },
  { type: 'decoration', subtype: 'stomper_ceiling_chain_1', label: 'Stomper Ceiling Chain (1)', icon: '\u{26D3}', defaultProps: {}, defaultTileId: 'Stomper_Terrain_2_4', decorationSource: 'Stomper' },
  { type: 'decoration', subtype: 'stomper_ceiling_chain_2', label: 'Stomper Ceiling Chain (2)', icon: '\u{26D3}', defaultProps: {}, defaultTileId: 'Stomper_Terrain_2_5', decorationSource: 'Stomper' },
  { type: 'decoration', subtype: 'rr_cloud_1', label: 'Rocky Roads Cloud 1', icon: '\u2601\uFE0F', defaultProps: {}, defaultTileId: 'Rocky-Roads-Clouds-Frame-1', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_cloud_2', label: 'Rocky Roads Cloud 2', icon: '\u2601\uFE0F', defaultProps: {}, defaultTileId: 'Rocky-Roads-Clouds-Frame-2', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_cloud_3', label: 'Rocky Roads Cloud 3', icon: '\u2601\uFE0F', defaultProps: {}, defaultTileId: 'Rocky-Roads-Clouds-Frame-3', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_sun', label: 'Rocky Roads Sun', icon: '\u2600\uFE0F', defaultProps: {}, defaultTileId: 'Rocky-Roads-Sun-Amigaish-Frame-1', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_sun_b', label: 'Rocky Roads Sun B', icon: '☀️', defaultProps: {}, defaultTileId: 'Rocky-Roads-Sun-Amigaish-B-Frame-1', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_sign', label: 'Rocky Roads Sign', icon: '\u{1FAA7}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Sign-Amigaish', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_sign_b', label: 'Rocky Roads Sign B', icon: '\u{1FAA7}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Sign-Amigaish-B', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_arrow_sign', label: 'Rocky Roads Arrow Sign', icon: '\u{1FAA7}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Arrow-Sign-Amigaish', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_arrow_sign_b', label: 'Rocky Roads Arrow Sign B', icon: '\u{1FAA7}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Arrow-Sign-Amigaish-B', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_bush', label: 'Rocky Roads Bush', icon: '\u{1F333}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Bush-Amigaish', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_bush_b', label: 'Rocky Roads Bush B', icon: '\u{1F333}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Bush-Amigaish-B', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_bush_2', label: 'Rocky Roads Bush 2', icon: '\u{1F333}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Bush-Amigaish-2', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_log_wall', label: 'Rocky Roads Log Wall', icon: '\u{1FAB5}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Log-Wall-Amigaish', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_log_wall_b', label: 'Rocky Roads Log Wall B', icon: '\u{1FAB5}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Log-Wall-Amigaish-B', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_palm_2', label: 'Rocky Roads Palm Tree 2', icon: '\u{1F334}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Palm-Tree-Amigaish-2', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_palm_2_alt', label: 'Rocky Roads Palm Tree 2 Alt', icon: '\u{1F334}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Palm-Tree-Amigaish-2-2', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_palm_b', label: 'Rocky Roads Palm Tree B', icon: '\u{1F334}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Palm-Tree-Amigaish-B', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_tree_3', label: 'Rocky Roads Tree 3', icon: '\u{1F333}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Tree-2-Amigaish', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_tree_3_alt', label: 'Rocky Roads Tree 3 Alt', icon: '\u{1F333}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Tree-2-Amigaish-2', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_tree', label: 'Rocky Roads Tree', icon: '\u{1F333}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Tree-Amigaish', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_tree_2', label: 'Rocky Roads Tree 2', icon: '\u{1F333}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Tree-Amigaish-2', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_tree_b', label: 'Rocky Roads Tree B', icon: '\u{1F333}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Tree-Amigaish-B', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_tree_b_2', label: 'Rocky Roads Tree B 2', icon: '\u{1F333}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Tree-Amigaish-B-2', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_rock', label: 'Rocky Roads Rock', icon: '\u{1FAA8}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Rock-Amigaish', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_rock_b', label: 'Rocky Roads Rock B', icon: '\u{1FAA8}', defaultProps: {}, defaultTileId: 'Rocky-Roads-Rock-Amigaish-B', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_trunk', label: 'Rocky Roads Tree Trunk', icon: '\u{1FAB5}', defaultProps: {}, defaultTileId: 'Rocky-Roads-tree-trunk-Amigaish', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_trunk_2', label: 'Rocky Roads Tree Trunk 2', icon: '\u{1FAB5}', defaultProps: {}, defaultTileId: 'Rocky-Roads-tree-trunk-Amigaish-2', decorationSource: 'Rocky Roads' },
  { type: 'decoration', subtype: 'rr_trunk_b', label: 'Rocky Roads Tree Trunk B', icon: '\u{1FAB5}', defaultProps: {}, defaultTileId: 'Rocky-Roads-tree-trunk-Amigaish-B', decorationSource: 'Rocky Roads' },

  // Logic & Utility
  { type: 'logic', subtype: 'water', label: 'Water', icon: '\u{1F4A7}', editorIcon: 'assets/editor-water.svg', defaultProps: {} },
  { type: 'logic', subtype: 'enemy_spawner', label: 'Enemy Spawner', icon: '\u2699\uFE0F', defaultProps: { enemyType: 'slime_normal', interval: 5.0, maxSpawn: 5 } },
  { type: 'logic', subtype: 'npc_spawner', label: 'NPC Spawner', icon: '\u{1F4A8}', defaultProps: { npcType: 'rr_cloud_move_1', interval: 5.0, maxSpawn: 5 } },
  { type: 'logic', subtype: 'enemy_wrap_h', label: 'Enemy Wrap H', icon: '\u2194\uFE0F', defaultProps: { pairId: '' } },
  { type: 'logic', subtype: 'enemy_wrap_v', label: 'Enemy Wrap V', icon: '\u2195\uFE0F', defaultProps: { pairId: '' } },
  { type: 'logic', subtype: 'player_wrap_h', label: 'Player Wrap H', icon: '\u2194\uFE0F', defaultProps: { pairId: '' } },
  { type: 'logic', subtype: 'player_wrap_v', label: 'Player Wrap V', icon: '\u2195\uFE0F', defaultProps: { pairId: '' } },
  { type: 'logic', subtype: 'turn_around', label: 'Enemy Turn-Around', icon: '\u{1F504}', defaultProps: { } },

  // Obstacles (Interactive/Non-collectible)
  ...KENNEY_16X16_BRICKS,
  ...KENNEY_16X16_SPECIAL_OBSTACLES,
  ...KENNEY_PIXEL_PLATFORMER_OBSTACLES,
  { type: 'obstacle', subtype: 'yellow_block', label: 'Yellow Item Block', icon: '\u{1F7E8}', defaultProps: { hits: 1 }, defaultTileId: 'block_yellow' },
  { type: 'obstacle', subtype: 'coin_block', label: 'Coin Block', icon: '\u{1F4B0}', defaultProps: { hits: 1 }, defaultTileId: 'block_coin_active' },
  { type: 'obstacle', subtype: 'heart_block', label: 'Heart Block', icon: '\u2764\uFE0F', defaultProps: { hits: 1 }, defaultTileId: 'block_exclamation_active' },
  { type: 'obstacle', subtype: 'enemy_block', label: 'Enemy Block', icon: '\u{1F47E}', defaultProps: { hits: 1, enemyType: 'goomba' }, defaultTileId: 'block_strong_danger_active' },
  // Hazards
  { type: 'obstacle', subtype: 'blynken', label: 'Blynken', icon: '\u{1F9F1}', defaultProps: { hp: 99, pattern: 'fall', score: 500, triggerRange: 4 }, defaultTileId: 'blynken_idle' },
  { type: 'obstacle', subtype: 'wynken', label: 'Wynken', icon: '\u{1F9F1}', defaultProps: { hp: 99, pattern: 'fall_return', score: 500, triggerRange: 4 }, defaultTileId: 'blynken_idle' },
  { type: 'obstacle', subtype: 'falling_spikes', label: 'Falling Spikes', icon: '\u23CF\uFE0F', defaultProps: { hp: 99, pattern: 'fall_simple', score: 0 }, defaultTileId: 'block_spikes' },
  { type: 'obstacle', subtype: 'stomper_spikes', label: 'Stomper Spikes (Up)', icon: '\u2B06\uFE0F', defaultProps: { score: 0, spikeDirection: 'up' }, defaultTileId: 'Stomper_Terrain_spikes_out', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_spikes_down', label: 'Stomper Spikes (Down)', icon: '\u2B07\uFE0F', defaultProps: { score: 0, spikeDirection: 'down' }, defaultTileId: 'Stomper_Terrain_spikes_out', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_spikes_left', label: 'Stomper Spikes (Left)', icon: '\u2B05\uFE0F', defaultProps: { score: 0, spikeDirection: 'left' }, defaultTileId: 'Stomper_Terrain_spikes_out', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_spikes_right', label: 'Stomper Spikes (Right)', icon: '\u27A1\uFE0F', defaultProps: { score: 0, spikeDirection: 'right' }, defaultTileId: 'Stomper_Terrain_spikes_out', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_spike_block_left', label: 'Spikes Left', icon: '\u2B05\uFE0F', defaultProps: { cycleDuration: 2, activeFrom: 1.1, score: 0 }, defaultTileId: 'Stomper_Terrain_spike-block', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_spike_block_right', label: 'Spikes Right', icon: '\u27A1\uFE0F', defaultProps: { cycleDuration: 2, activeFrom: 1.1, score: 0 }, defaultTileId: 'Stomper_Terrain_spike-block', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_spike_block_up', label: 'Spikes Up', icon: '\u2B06\uFE0F', defaultProps: { cycleDuration: 2, activeFrom: 1.1, score: 0 }, defaultTileId: 'Stomper_Terrain_spike-block', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_spike_block_down', label: 'Spikes Down', icon: '\u2B07\uFE0F', defaultProps: { cycleDuration: 2, activeFrom: 1.1, score: 0 }, defaultTileId: 'Stomper_Terrain_spike-block', source: 'Stomper' },
  // Directional pop-up spikes use the rotated variants generated from the
  // standalone `spikes` obstacle sprite. Keep each direction as a separate
  // palette entry so placement does not require a follow-up properties edit.
  { type: 'obstacle', subtype: 'pop_up_spikes', label: 'Pop-up Spikes (Up)', icon: '\u2B06\uFE0F', dropDirection: 'up', defaultProps: { hp: 99, pattern: 'pop_up', triggerRange: 4, popUpSpeed: 10, score: 0 }, defaultTileId: 'spikes' },
  { type: 'obstacle', subtype: 'pop_up_spikes', label: 'Pop-up Spikes (Down)', icon: '\u2B07\uFE0F', dropDirection: 'down', defaultProps: { hp: 99, pattern: 'pop_up', triggerRange: 4, popUpSpeed: 10, score: 0 }, defaultTileId: 'spikes_rot180' },
  { type: 'obstacle', subtype: 'pop_up_spikes', label: 'Pop-up Spikes (Left)', icon: '\u2B05\uFE0F', dropDirection: 'left', defaultProps: { hp: 99, pattern: 'pop_up', triggerRange: 4, popUpSpeed: 10, score: 0 }, defaultTileId: 'spikes_rot270' },
  { type: 'obstacle', subtype: 'pop_up_spikes', label: 'Pop-up Spikes (Right)', icon: '\u27A1\uFE0F', dropDirection: 'right', defaultProps: { hp: 99, pattern: 'pop_up', triggerRange: 4, popUpSpeed: 10, score: 0 }, defaultTileId: 'spikes_rot90' },
  { type: 'obstacle', subtype: 'rr_spikes', label: 'Rocky Roads Spikes', icon: '\u26A0\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'Rocky-Roads-Spikes-Amigaish', source: 'Rocky Roads' },
  { type: 'obstacle', subtype: 'rr_spikes_b', label: 'Rocky Roads Spikes B', icon: '\u26A0\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'Rocky-Roads-Spikes-Amigaish-B', source: 'Rocky Roads' },
  { type: 'obstacle', subtype: 'rr_spikes_down', label: 'Rocky Roads Spikes (Down)', icon: '\u2B07\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'Rocky-Roads-Spikes-Amigaish', source: 'Rocky Roads' },
  { type: 'obstacle', subtype: 'rr_spikes_b_down', label: 'Rocky Roads Spikes B (Down)', icon: '\u2B07\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'Rocky-Roads-Spikes-Amigaish-B', source: 'Rocky Roads' },
  { type: 'obstacle', subtype: 'rr_spikes_left', label: 'Rocky Roads Spikes (Left)', icon: '\u2B05\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'Rocky-Roads-Spikes-Amigaish', source: 'Rocky Roads' },
  { type: 'obstacle', subtype: 'rr_spikes_b_left', label: 'Rocky Roads Spikes B (Left)', icon: '\u2B05\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'Rocky-Roads-Spikes-Amigaish-B', source: 'Rocky Roads' },
  { type: 'obstacle', subtype: 'rr_spikes_right', label: 'Rocky Roads Spikes (Right)', icon: '\u27A1\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'Rocky-Roads-Spikes-Amigaish', source: 'Rocky Roads' },
  { type: 'obstacle', subtype: 'rr_spikes_b_right', label: 'Rocky Roads Spikes B (Right)', icon: '\u27A1\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'Rocky-Roads-Spikes-Amigaish-B', source: 'Rocky Roads' },
  { type: 'obstacle', subtype: 'pf_spikes_up', label: 'Pixel Frog Spikes (Up)', icon: '\u2B06\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-spikes:pfpa:spikes-up:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_spikes_down', label: 'Pixel Frog Spikes (Down)', icon: '\u2B07\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-spikes:pfpa:spikes-down:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_spikes_left', label: 'Pixel Frog Spikes (Left)', icon: '\u2B05\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-spikes:pfpa:spikes-left:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_spikes_right', label: 'Pixel Frog Spikes (Right)', icon: '\u27A1\uFE0F', defaultProps: { hp: 99, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-spikes:pfpa:spikes-right:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_platform_oscillate', label: 'Pixel Frog Platform (Brown)', icon: '\u2194\uFE0F', defaultProps: { style: 'brown', range: 4, speed: 5, waitTime: 1, axis: 'horizontal', startDir: 'right', score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-platforms-brown-on-32x8:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_platform_oscillate', label: 'Pixel Frog Platform (Grey)', icon: '\u2194\uFE0F', defaultProps: { style: 'grey', range: 4, speed: 5, waitTime: 1, axis: 'horizontal', startDir: 'right', score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-platforms-grey-on-32x8:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_platform_falling', label: 'Pixel Frog Falling Platform', icon: '\u2B07\uFE0F', defaultProps: { score: 0, respawn: false }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-falling-platforms-on-32x10:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_sand', label: 'Pixel Frog Sand', icon: '\u{1F3DC}\uFE0F', defaultProps: { width: 1, height: 1, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:sand', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_mud', label: 'Pixel Frog Mud', icon: '\u{1F7EB}', defaultProps: { width: 1, height: 1, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:mud', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_ice', label: 'Pixel Frog Ice', icon: '\u{1F9CA}', defaultProps: { width: 1, height: 1, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:ice', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_trampoline', label: 'Pixel Frog Trampoline', icon: '\u{1F9F1}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-trampoline-idle:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_fan', label: 'Pixel Frog Fan', icon: '\u{1F4A8}', defaultProps: { startOn: false, period: 5, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-fan-off:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_arrow', label: 'Pixel Frog Arrow (Up)', icon: '\u2B06\uFE0F', defaultProps: { knockback: 12, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-arrow-idle-18x18:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_arrow_right', label: 'Pixel Frog Arrow (Right)', icon: '➡️', defaultProps: { knockback: 12, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-arrow-idle-18x18:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_arrow_down', label: 'Pixel Frog Arrow (Down)', icon: '⬇️', defaultProps: { knockback: 12, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-arrow-idle-18x18:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_arrow_left', label: 'Pixel Frog Arrow (Left)', icon: '⬅️', defaultProps: { knockback: 12, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-arrow-idle-18x18:frame-01', source: 'Pixel Frog' },
  { type: 'item', subtype: 'pf_fruit_apple', label: 'Pixel Frog Apple', icon: '\u{1F34E}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-apple:frame-01', source: 'Pixel Frog' },
  { type: 'item', subtype: 'pf_fruit_bananas', label: 'Pixel Frog Bananas', icon: '\u{1F34C}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-bananas:frame-01', source: 'Pixel Frog' },
  { type: 'item', subtype: 'pf_fruit_cherries', label: 'Pixel Frog Cherries', icon: '\u{1F352}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-cherries:frame-01', source: 'Pixel Frog' },
  { type: 'item', subtype: 'pf_fruit_kiwi', label: 'Pixel Frog Kiwi', icon: '\u{1F95D}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-kiwi:frame-01', source: 'Pixel Frog' },
  { type: 'item', subtype: 'pf_fruit_melon', label: 'Pixel Frog Melon', icon: '\u{1F348}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-melon:frame-01', source: 'Pixel Frog' },
  { type: 'item', subtype: 'pf_fruit_orange', label: 'Pixel Frog Orange', icon: '\u{1F34A}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-orange:frame-01', source: 'Pixel Frog' },
  { type: 'item', subtype: 'pf_fruit_pineapple', label: 'Pixel Frog Pineapple', icon: '\u{1F34D}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-pineapple:frame-01', source: 'Pixel Frog' },
  { type: 'item', subtype: 'pf_fruit_strawberry', label: 'Pixel Frog Strawberry', icon: '\u{1F353}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-fruits-strawberry:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_box_1', label: 'Pixel Frog Box 1', icon: '\u{1F4E6}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-boxes-box1-idle:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_box_2', label: 'Pixel Frog Box 2', icon: '\u{1F4E6}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-boxes-box2-idle:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_box_3', label: 'Pixel Frog Box 3', icon: '\u{1F4E6}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-boxes-box3-idle:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_box_empty', label: 'Pixel Frog Empty Box', icon: '\u{1F4E6}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-items:pfpa:items-boxes-box1-idle:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_spike_head', label: 'Pixel Frog Spike Head', icon: '\u{1F531}', defaultProps: { direction: 'right', score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-spike-head-idle:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_rock_head', label: 'Pixel Frog Rock Head', icon: '\u{1FAA8}', defaultProps: { direction: 'down', movement: 'linear', score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-rock-head-idle:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_spiked_ball', label: 'Pixel Frog Spiked Ball', icon: '\u{26D3}', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-spiked-ball-spiked-ball:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_fire', label: 'Pixel Frog Fire', icon: '🔥', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-fire-off:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_fire_right', label: 'Pixel Frog Fire Right', icon: '🔥', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-fire-off:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_fire_down', label: 'Pixel Frog Fire Down', icon: '🔥', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-fire-off:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_fire_left', label: 'Pixel Frog Fire Left', icon: '🔥', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-fire-off:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_saw_oscillate', label: 'Pixel Frog Saw (Back and Forth)', icon: '\u{1FA9A}', defaultProps: { range: 4, axis: 'horizontal', speed: 2, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-saw-on-38x38:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'pf_saw_loop', label: 'Pixel Frog Saw (Loop)', icon: '\u{1FA9A}', defaultProps: { width: 4, height: 3, speed: 3, score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-saw-on-38x38:frame-01', source: 'Pixel Frog' },
  { type: 'obstacle', subtype: 'nod', label: 'Nod', icon: '\u{1F634}', defaultProps: { hp: 99, pattern: 'fall_step', score: 0 }, defaultTileId: 'nod_idle' },
  { type: 'obstacle', subtype: 'floating_platform', label: 'Floating Platform', icon: '\u{1F6A3}', defaultProps: { hp: 99, pattern: 'sink', score: 0 }, defaultTileId: 'bridge' },
  { type: 'obstacle', subtype: 'stomper_bridge_platform', label: 'Stomper Bridge Platform', icon: '\u{1F309}', defaultProps: { score: 0 }, defaultTileId: 'Stomper_Terrain_4_7', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_shooting_block_up', label: 'Spitter Up', icon: '\u{1F4A8}', defaultProps: { direction: 'up', speed: 120, interval: 3, firstShotDelay: 1.5, score: 0 }, defaultTileId: 'Stomper_Object_shooting_shooting-head', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_shooting_block_down', label: 'Spitter Down', icon: '\u{1F4A8}', defaultProps: { direction: 'down', speed: 120, interval: 3, firstShotDelay: 1.5, score: 0 }, defaultTileId: 'Stomper_Object_shooting_shooting-head', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_shooting_block_left', label: 'Spitter Left', icon: '\u{1F4A8}', defaultProps: { direction: 'left', speed: 120, interval: 3, firstShotDelay: 1.5, score: 0 }, defaultTileId: 'Stomper_Object_shooting_shooting-head', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_shooting_block_right', label: 'Spitter Right', icon: '\u{1F4A8}', defaultProps: { direction: 'right', speed: 120, interval: 3, firstShotDelay: 1.5, score: 0 }, defaultTileId: 'Stomper_Object_shooting_shooting-head', source: 'Stomper' },
  { type: 'obstacle', subtype: 'moving_platform', label: 'Moving Platform', icon: '\u2194\uFE0F', defaultProps: { speed: 0.5, range: 4, axis: 'horizontal', startDir: 'right' }, defaultTileId: 'bridge' },
  { type: 'obstacle', subtype: 'steppable_block', label: 'Timed Block', icon: '\u23F3', defaultProps: { timer: 3.0, pattern: 'step_timer', score: 0 }, defaultTileId: 'block_strong_empty_active' },
  { type: 'obstacle', subtype: 'chain_block', label: 'Chain Block', icon: '\u{26D3}', defaultProps: { triggerRange: 4, score: 500 }, defaultTileId: 'bricks_grey' },
  ...['up', 'left', 'right'].map(direction => ({
    type: 'obstacle', subtype: 'chain_block',
    label: 'Chain Block (' + direction[0].toUpperCase() + direction.slice(1) + ')',
    icon: '\u{26D3}', dropDirection: direction,
    defaultProps: { triggerRange: 4, score: 500, dropDirection: direction }, defaultTileId: 'bricks_grey'
  })),
  { type: 'obstacle', subtype: 'track_saw', label: 'Track Saw', icon: '\u2699\uFE0F', defaultProps: { speed: 3.0, direction: 1 }, defaultTileId: 'saw_a' },

  // Grey Brick with Spike + Chain (4 rotations)
  { type: 'obstacle', subtype: 'falling_brick_spike', label: 'Grey Brick Spike (Down)', icon: '\u{1F4A2}', dropDirection: 'down', defaultProps: { triggerRange: 4, dropDirection: 'down', score: 500 }, defaultTileId: 'bricks_grey' },
  { type: 'obstacle', subtype: 'falling_brick_spike', label: 'Grey Brick Spike (Up)', icon: '\u{1F4A2}', dropDirection: 'up', defaultProps: { triggerRange: 4, dropDirection: 'up', score: 500 }, defaultTileId: 'bricks_grey' },
  { type: 'obstacle', subtype: 'falling_brick_spike', label: 'Grey Brick Spike (Left)', icon: '\u{1F4A2}', dropDirection: 'left', defaultProps: { triggerRange: 4, dropDirection: 'left', score: 500 }, defaultTileId: 'bricks_grey' },
  { type: 'obstacle', subtype: 'falling_brick_spike', label: 'Grey Brick Spike (Right)', icon: '\u{1F4A2}', dropDirection: 'right', defaultProps: { triggerRange: 4, dropDirection: 'right', score: 500 }, defaultTileId: 'bricks_grey' },

  // Fireball (jumps out of lava)
  { type: 'obstacle', subtype: 'lava_fireball', label: 'Lava Fireball', icon: '\u{1F525}', defaultProps: { jumpForce: -600, speed: 100, score: 200, jumpDistance: 3 }, defaultTileId: 'fireball' },

  // Grey Brick Block with circling fireball
  { type: 'obstacle', subtype: 'brick_fireball', label: 'Grey Brick + Fireball', icon: '\u{1F525}', defaultProps: { orbitSpeed: 2, score: 200 }, defaultTileId: 'bricks_grey' },

  // Ladder-inside-Yellow-Block
  { type: 'obstacle', subtype: 'yellow_block_ladder', label: 'Yellow Block (Ladder)', icon: '\u{1F9FB}', defaultProps: { ladderHeight: 5, contents: 'ladder' }, defaultTileId: 'block_yellow' },

  // Invisible Player Warp Entities
  { type: 'logic', subtype: 'invisible_warp', label: 'Invisible Player Warp', icon: '\u{1F3C3}', defaultProps: { targetLevelId: '' } },
  { type: 'logic', subtype: 'invisible_paired_warp', label: 'Invisible Paired Warp', icon: '\u{1F3C3}', defaultProps: { pairId: '' } },

  // Falling Grey Block
  { type: 'obstacle', subtype: 'falling_grey_block', label: 'Falling Grey Block', icon: '\u{1FAA8}', defaultProps: { triggerRange: 4, score: 0 }, defaultTileId: 'bricks_grey' },

  // Destroyable Blocks & Crates
  { type: 'obstacle', subtype: 'grey_brick_block', label: 'Grey Brick Block', icon: '\u{1F9F1}', defaultProps: { score: 0 }, defaultTileId: 'bricks_grey' },
  { type: 'obstacle', subtype: 'brown_brick_block', label: 'Brown Brick Block', icon: '\u{1F9F1}', defaultProps: { score: 0 }, defaultTileId: 'bricks_brown' },
  { type: 'obstacle', subtype: 'stomper_breakable_brick', label: 'Stomper Breakable Brick', icon: '\u{1F9F1}', defaultProps: { score: 50, gemsSpawn: 0 }, defaultTileId: 'Stomper_Object_crates_brick', source: 'Stomper' },
  { type: 'obstacle', subtype: 'stomper_crate', label: 'Stomper Gem Crate', icon: '\u{1F4E6}', defaultProps: { score: 100, gemsSpawn: 3 }, defaultTileId: 'Stomper_Object_crates_crate', source: 'Stomper' },
  { type: 'obstacle', subtype: 'brown_plank_crate', label: 'Brown Plank Crate', icon: '\u{1F4E6}', defaultProps: { score: 0, contents: '' }, defaultTileId: 'block_plank' },
  { type: 'obstacle', subtype: 'brown_planks_crate', label: 'Brown Planks Crate', icon: '\u{1F4E6}', defaultProps: { score: 0, contents: '' }, defaultTileId: 'block_planks' },
  { type: 'obstacle', subtype: 'brown_crate', label: 'Brown Crate', icon: '\u{1F4E6}', defaultProps: { score: 0, contents: '' }, defaultTileId: 'block_empty' },
  { type: 'obstacle', subtype: 'brown_warning_crate', label: 'Brown Warning Crate', icon: '\u{26A0}\uFE0F', defaultProps: { score: 0, enemyType: 'slime_normal' }, defaultTileId: 'block_empty_warning' },

  // Hill Bully
  { type: 'enemy', subtype: 'hill_bully', label: 'Hill Bully', icon: '\u{26F0}\uFE0F', defaultProps: { hp: 3, speed: 0.375, pattern: 'track', score: 500, direction: -1, drop: '' }, defaultTileId: 'hill_top' },

  { type: 'obstacle', subtype: 'lever', label: 'Lever', icon: '\u{1F579}\uFE0F', defaultProps: { position: 'middle', validPositions: ['middle','left','right'], targetFlag: '', behavior: 'rotate_level', targetConveyorId: '', conveyorTurnDirection: 'clockwise', rotationDegrees: 90, rotationDirection: 'clockwise' }, defaultTileId: 'lever' },
  { type: 'obstacle', subtype: 'switch', label: 'Blue Switch', icon: '\u{1F518}', defaultProps: { color: 'blue', pressed: false, targetFlag: '', persistent: false, behavior: 'switch_blocks', rotationDegrees: 90, rotationDirection: 'clockwise' }, defaultTileId: 'switch_blue' },
  { type: 'obstacle', subtype: 'switch', label: 'Green Switch', icon: '\u{1F518}', defaultProps: { color: 'green', pressed: false, targetFlag: '', persistent: false, behavior: 'switch_blocks', rotationDegrees: 90, rotationDirection: 'clockwise' }, defaultTileId: 'switch_green' },
  { type: 'obstacle', subtype: 'switch', label: 'Red Switch', icon: '\u{1F518}', defaultProps: { color: 'red', pressed: false, targetFlag: '', persistent: false, behavior: 'switch_blocks', rotationDegrees: 90, rotationDirection: 'clockwise' }, defaultTileId: 'switch_red' },
  { type: 'obstacle', subtype: 'switch', label: 'Yellow Switch', icon: '\u{1F518}', defaultProps: { color: 'yellow', pressed: false, targetFlag: '', persistent: false, behavior: 'switch_blocks', rotationDegrees: 90, rotationDirection: 'clockwise' }, defaultTileId: 'switch_yellow' },

  { type: 'obstacle', subtype: 'spring', label: 'Spring (Up)', icon: '\u2B06\uFE0F', defaultProps: { force: 750, state: 'ready' }, defaultTileId: 'spring' },
  { type: 'obstacle', subtype: 'spring', label: 'Spring (Right)', icon: '\u27A1\uFE0F', defaultProps: { force: 10000, state: 'ready' }, defaultTileId: 'spring_rot90' },
  { type: 'obstacle', subtype: 'spring', label: 'Spring (Down)', icon: '\u2B07\uFE0F', defaultProps: { force: 750, state: 'ready' }, defaultTileId: 'spring_rot180' },
  { type: 'obstacle', subtype: 'spring', label: 'Spring (Left)', icon: '\u2B05\uFE0F', defaultProps: { force: 10000, state: 'ready' }, defaultTileId: 'spring_rot270' },

  // Conveyor belts (4 rotations; unrotated = RIGHT; rot90=DOWN, rot180=LEFT, rot270=UP)
  { type: 'obstacle', subtype: 'conveyor', label: 'Conveyor (Right)', icon: '\u27A1\uFE0F', defaultProps: { speed: 80 }, defaultTileId: 'conveyor' },
  { type: 'obstacle', subtype: 'conveyor', label: 'Conveyor (Down)', icon: '\u2B07\uFE0F', defaultProps: { speed: 80 }, defaultTileId: 'conveyor_rot90' },
  { type: 'obstacle', subtype: 'conveyor', label: 'Conveyor (Left)', icon: '\u2B05\uFE0F', defaultProps: { speed: 80 }, defaultTileId: 'conveyor_rot180' },
  { type: 'obstacle', subtype: 'conveyor', label: 'Conveyor (Up)', icon: '\u2B06\uFE0F', defaultProps: { speed: 80 }, defaultTileId: 'conveyor_rot270' },

  // Custom Obstacles
  { type: 'obstacle', subtype: 'custom_lever', label: 'Custom Lever', icon: '\u{1F6E0}\uFE0F', defaultProps: { isCustom: true, position: 'middle', validPositions: ['middle','left','right'], behavior: 'rotate_level', targetConveyorId: '', conveyorTurnDirection: 'clockwise', rotationDegrees: 90, rotationDirection: 'clockwise' } },
  { type: 'obstacle', subtype: 'custom_switch', label: 'Custom Switch', icon: '\u{1F6E0}\uFE0F', defaultProps: { isCustom: true, color: 'custom', pressed: false, persistent: false, behavior: 'switch_blocks', rotationDegrees: 90, rotationDirection: 'clockwise' } },

  // R103: Switch-Toggle Blocks
  { type: 'obstacle', subtype: 'switch_block_red', label: 'Red Switch Block', icon: '\u{1F534}', defaultProps: { switchColor: 'red', solid: false }, defaultTileId: 'block_switch_red_dashed' },
  { type: 'obstacle', subtype: 'switch_block_yellow', label: 'Yellow Switch Block', icon: '\u{1F7E1}', defaultProps: { switchColor: 'yellow', solid: false }, defaultTileId: 'block_switch_yellow_dashed' },
  { type: 'obstacle', subtype: 'switch_block_blue', label: 'Blue Switch Block', icon: '\u{1F535}', defaultProps: { switchColor: 'blue', solid: false }, defaultTileId: 'block_switch_blue_dashed' },
  { type: 'obstacle', subtype: 'switch_block_green', label: 'Green Switch Block', icon: '\u{1F7E2}', defaultProps: { switchColor: 'green', solid: false }, defaultTileId: 'block_switch_green_dashed' },

  // Lock Blocks
  { type: 'obstacle', subtype: 'lock_block_yellow', label: 'Yellow Lock Block', icon: '\u{1F512}', defaultProps: { locked: true, keyColor: 'yellow' }, defaultTileId: 'lock_yellow' },
  { type: 'obstacle', subtype: 'lock_block_blue', label: 'Blue Lock Block', icon: '\u{1F512}', defaultProps: { locked: true, keyColor: 'blue' }, defaultTileId: 'lock_blue' },
  { type: 'obstacle', subtype: 'lock_block_green', label: 'Green Lock Block', icon: '\u{1F512}', defaultProps: { locked: true, keyColor: 'green' }, defaultTileId: 'lock_green' },
  { type: 'obstacle', subtype: 'lock_block_red', label: 'Red Lock Block', icon: '\u{1F512}', defaultProps: { locked: true, keyColor: 'red' }, defaultTileId: 'lock_red' },

  // R30.3/R36.5: Particle Emitters
  { type: 'particle', subtype: 'fire', label: 'Fire', icon: '\u{1F525}', defaultProps: { particleType: 'fire', emitRate: 30, lifetime: 0.8, speedMin: 20, speedMax: 60, angleMin: 250, angleMax: 290, gravity: -80, sizeStart: 0.6, sizeEnd: 0.1, colorStart: '#ff6600', colorEnd: '#ff000033', count: 50 } },
  { type: 'particle', subtype: 'smoke', label: 'Smoke', icon: '\u{1F4A8}', defaultProps: { particleType: 'smoke', emitRate: 10, lifetime: 2.0, speedMin: 10, speedMax: 30, angleMin: 240, angleMax: 300, gravity: -20, sizeStart: 0.3, sizeEnd: 0.8, colorStart: '#88888888', colorEnd: '#88888800', count: 30 } },
  { type: 'particle', subtype: 'sparkle', label: 'Sparkles', icon: '\u2728', defaultProps: { particleType: 'sparkle', emitRate: 20, lifetime: 1.0, speedMin: 30, speedMax: 80, angleMin: 0, angleMax: 360, gravity: 50, sizeStart: 0.2, sizeEnd: 0.0, colorStart: '#ffffff', colorEnd: '#ffff0088', count: 40 } },
  { type: 'particle', subtype: 'custom', label: 'Custom Emitter', icon: '\u{1F387}', defaultProps: { particleType: 'custom', emitRate: 15, lifetime: 1.5, speedMin: 15, speedMax: 45, angleMin: 0, angleMax: 360, gravity: 0, sizeStart: 0.4, sizeEnd: 0.0, colorStart: '#00aaff', colorEnd: '#00aaff00', count: 40 } },
];

// Expose each retained terrain tile exactly once, keeping specialized entities above.
const STOMPER_TERRAIN_ENTITY_TILES = ["Stomper_Terrain_1_1","Stomper_Terrain_1_4","Stomper_Terrain_1_5","Stomper_Terrain_1_6","Stomper_Terrain_1_7","Stomper_Terrain_1_8","Stomper_Terrain_2_1","Stomper_Terrain_2_2","Stomper_Terrain_2_4","Stomper_Terrain_2_5","Stomper_Terrain_2_6","Stomper_Terrain_2_8","Stomper_Terrain_3_1","Stomper_Terrain_3_2","Stomper_Terrain_3_3","Stomper_Terrain_3_4","Stomper_Terrain_3_5","Stomper_Terrain_3_6","Stomper_Terrain_3_8","Stomper_Terrain_4_1","Stomper_Terrain_4_2","Stomper_Terrain_4_3","Stomper_Terrain_4_4","Stomper_Terrain_4_5","Stomper_Terrain_4_6","Stomper_Terrain_4_7","Stomper_Terrain_4_8","Stomper_Terrain_slime-block","Stomper_Terrain_spike-block","Stomper_Terrain_spikes_out"];
for (const tileId of STOMPER_TERRAIN_ENTITY_TILES) {
  if (ENTITY_DEFS.some(def => def.source === 'Stomper' || def.decorationSource === 'Stomper' ? def.defaultTileId === tileId : false)) continue;
  const empty = tileId === 'Stomper_Terrain_1_1';
  ENTITY_DEFS.push({
    type: empty ? 'decoration' : 'obstacle', subtype: 'stomper_terrain',
    label: empty ? 'Empty Terrain' : 'Terrain ' + tileId.replace('Stomper_Terrain_', '').replaceAll('_', ' '),
    icon: '\u{1F9F1}', defaultTileId: tileId, source: 'Stomper',
    defaultProps: { solid: !empty, score: 0 }
  });
}

// RR65.7: every obstacle without a directional variant gets 90, 180 and 270 degree art variants.
// Variants keep the base subtype and differ only by artRotation, which only drawing code reads.
// Physics and hurt boxes never read artRotation, so directional hazards keep the side they point to.
const ART_TURN_TYPES = ['obstacle', 'item', 'goalpost', 'decoration'];
const OBSTACLE_ART_TURNS = [90, 180, 270];
const hasDirectionalVariant = def => def.rotation !== undefined || def.dropDirection !== undefined || def.defaultProps?.spikeDirection !== undefined;
for (const def of ENTITY_DEFS.filter(def => ART_TURN_TYPES.includes(def.type) && def.defaultTileId && !def.artRotation && !hasDirectionalVariant(def) && !def.defaultProps?.kenneyPixelPlatformerParts)) {
  for (const turn of OBSTACLE_ART_TURNS) {
    ENTITY_DEFS.push({ ...def, label: `${def.label} (${turn}\u00B0)`, artRotation: turn, defaultProps: { ...def.defaultProps } });
  }
}

export function entitySource(def, tileLookup = null) {
  const declaredSource = def.source || def.decorationSource;
  if (declaredSource) return declaredSource === 'Stomper Enemies' ? 'Stomper' : declaredSource;
  const category = tileLookup?.get(def.defaultTileId)?.sprite?.category || '';
  if (category.startsWith('kenney-pixel-platformer')) return 'Kenney Pixel Platformer';
  if (category.startsWith('kenney-16x16')) return 'Kenney 16x16';
  if (category.startsWith('stomper')) return 'Stomper';
  return def.type === 'enemy'
    ? (def.subtype.startsWith('stomper_') ? 'Stomper' : 'Kenney Platformer 1.1')
    : def.type === 'item' && ['mushroom', 'fire_flower', '1up'].includes(def.subtype)
      ? 'Generic'
      : ['item', 'obstacle', 'goalpost'].includes(def.type) ? 'Kenney Platformer 1.1' : 'Other';
}

export function entityModes(def) {
  if (Array.isArray(def.gameModes)) return def.gameModes;
  if (['decoration', 'item', 'npc', 'spawnpoint'].includes(def.type)) return ['platformer', 'top-down'];
  return ['platformer'];
}

export function getEntityPreviewParts(def) {
  const props = def.defaultProps || {};
  if (props.kenneyPixelPlatformerParts?.length) return props.kenneyPixelPlatformerParts;
  const top = props.kenney16DoorTopTileId || props.kenney16PlayerTopTileId ||
    (def.defaultTileId === 'door_open' ? 'door_open_top' : def.defaultTileId === 'door_closed' ? 'door_closed_top' : null);
  if (top) return [
    { tileId: top, x: 0, y: -1 },
    { tileId: def.defaultTileId, x: 0, y: 0 }
  ];
  if (props.segmentTileId) {
    const segments = Math.max(1, Math.min(32, Math.round(Number(props.segments) || 2)));
    return [
      { tileId: def.defaultTileId, x: 0, y: -segments },
      ...Array.from({ length: segments }, (_, i) => ({ tileId: props.segmentTileId, x: 0, y: -i }))
    ];
  }
  return null;
}

function EntityCard({ def, isSelected, onClick, tileLookup }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !def.defaultTileId) return;
    const ctx = el.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 44, 44);
    
    let found = false;
    const drawPreviewTile = (match, x, y, size, rotation = 0, flipY = false) => {
      const { sprite, tile } = match;
      ctx.save();
      ctx.translate(x + size / 2, y + size / 2);
      ctx.rotate(rotation * Math.PI / 180);
      if (flipY) ctx.scale(1, -1);
      ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh, -size / 2, -size / 2, size, size);
      ctx.restore();
    };
    const isSwitchBlockPreview = def.subtype?.startsWith('switch_block_') &&
      (def.defaultTileId?.startsWith('block_switch_') || def.defaultProps?.kenney16SpriteSet === 'switch_block');
    const composition = getEntityPreviewParts(def);
    if (Array.isArray(composition) && composition.length) {
      const minX = Math.min(...composition.map(part => Number(part.x) || 0));
      const minY = Math.min(...composition.map(part => Number(part.y) || 0));
      const maxX = Math.max(...composition.map(part => Number(part.x) || 0));
      const maxY = Math.max(...composition.map(part => Number(part.y) || 0));
      const size = Math.min(44 / (maxX - minX + 1), 44 / (maxY - minY + 1));
      const startX = (44 - (maxX - minX + 1) * size) / 2;
      const startY = (44 - (maxY - minY + 1) * size) / 2;
      const matches = composition.map(part => tileLookup.get(part.tileId));
      if (matches.every(Boolean)) {
        composition.forEach((part, index) => drawPreviewTile(
          matches[index],
          startX + ((Number(part.x) || 0) - minX) * size,
          startY + ((Number(part.y) || 0) - minY) * size,
          size,
          0,
          def.defaultProps?.kenneyPixelPlatformerFlipY === true
        ));
        found = true;
      }
    }
    const kenney16FlagColor = def.defaultProps?.kenney16FlagColor;
    if (kenney16FlagColor) {
      const poleTiles = ['pole-top', 'pole-mid', 'pole-base'].map(part => tileLookup.get(kenney16FlagColor + '-' + part));
      const flag = tileLookup.get(def.defaultTileId);
      if (poleTiles.every(Boolean) && flag) {
        poleTiles.forEach((tile, index) => drawPreviewTile(tile, 15, 1 + index * 14, 14));
        drawPreviewTile(flag, 22, 29, 14);
        found = true;
      }
    }
    const toasterDirection = def.subtype?.startsWith('stomper_spike_block_')
      ? def.subtype.slice('stomper_spike_block_'.length)
      : null;
    if (toasterDirection) {
      const block = tileLookup.get(def.defaultTileId);
      const spikes = tileLookup.get(def.defaultProps?.kenneyPixelPlatformerSpikeTileId) ||
        (def.source === 'Stomper' ? tileLookup.get('Stomper_Terrain_spikes_out') : null);
      if (block && spikes) {
        const positions = {
          up: { block: [13, 22], spikes: [13, 4], rotation: 0 },
          down: { block: [13, 4], spikes: [13, 22], rotation: 180 },
          left: { block: [22, 13], spikes: [4, 13], rotation: -90 },
          right: { block: [4, 13], spikes: [22, 13], rotation: 90 }
        }[toasterDirection];
        if (positions) {
          drawPreviewTile(block, ...positions.block, 18);
          drawPreviewTile(spikes, ...positions.spikes, 18, positions.rotation);
          found = true;
        }
      }
    }
    const kenneyPlayerTop = def.defaultProps?.kenney16PlayerTopTileId;
    if (!found && kenneyPlayerTop) {
      const bottom = tileLookup.get(def.defaultTileId);
      const top = tileLookup.get(kenneyPlayerTop);
      if (bottom && top) {
        drawPreviewTile(top, 11, 0, 22);
        drawPreviewTile(bottom, 11, 22, 22);
        found = true;
      }
    }
    // R103: Switch blocks always render as dashed outlines, not spritesheet pixels
    if (!found && isSwitchBlockPreview) {
      // Draw switch blocks as outlines in the fallback below.
    } else if (!found) {
      const match = tileLookup.get(def.defaultTileId);
      if (match) {
        const { sprite, tile } = match;
        ctx.save();
        const directionRotation = { up: 0, right: 90, down: 180, left: 270 };
        const entityRotation = Number(def.rotation) || directionRotation[def.defaultProps?.spikeDirection] || Number(def.artRotation) || 0;
        if (tile.rotation || entityRotation) {
          ctx.translate(22, 22);
          ctx.rotate(((entityRotation + (tile.rotation || 0)) * Math.PI) / 180);
          const isWallWalker = def.defaultProps?.walkerOrientation === 'wall' || def.subtype === 'slime_wall' || def.subtype === 'snail_wall';
          const isCeilingWalker = def.defaultProps?.walkerOrientation === 'ceiling' || def.subtype === 'slime_ceiling' || def.subtype === 'snail_ceiling';
          const movingDirection = Number(def.defaultProps?.direction) < 0 ? -1 : 1;
          const shouldFlip = isCeilingWalker
            ? movingDirection < 0
            : (isWallWalker
              ? ((entityRotation || 0) === 90 ? movingDirection > 0 : movingDirection < 0)
              : false);
          if (shouldFlip) ctx.scale(-1, 1);
          ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh, -22, -22, 44, 44);
        } else if (tile.flipX) {
          ctx.translate(44, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh, 0, 0, 44, 44);
        } else {
          ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh, 0, 0, 44, 44);
        }
        ctx.restore();
        found = true;
      }
    }
    
    if (!found) {
      if (isSwitchBlockPreview) {
        const colors = { red: '#ff4444', yellow: '#ffdd00', blue: '#9fe6ff', green: '#44ff44' };
        const color = colors[def.subtype.slice('switch_block_'.length)] || '#fff';
        ctx.strokeStyle = color;
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 2;
        ctx.strokeRect(4, 4, 36, 36);
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.15;
        ctx.fillRect(4, 4, 36, 36);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#444';
        ctx.fillRect(8, 8, 28, 28);
      }
    }
  }, [def, tileLookup]);

  return html`
    <div 
      class=${`entity-card ${isSelected ? 'selected' : ''}`}
      onClick=${onClick}
      style="width:84px; height:100px; padding:6px;"
    >
      ${def.editorIcon ? html`<img src=${def.editorIcon} alt="" width="44" height="44" style="margin-bottom:4px;" />` : def.defaultTileId ? html`
        <div style="width:44px; height:44px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
          <canvas ref=${canvasRef} width="44" height="44" style="width:44px; height:44px; image-rendering:pixelated;"></canvas>
        </div>
      ` : html`
        <div class="entity-card-icon" style="font-size:24px;">${def.icon}</div>
      `}
      <div class="entity-card-name" style="font-size:10px; line-height:1.2; height:2.4em; overflow:hidden;">${def.label}</div>
      <div class="entity-card-type" style="font-size:8px; opacity:0.7;">${def.type}</div>
    </div>
  `;
}

const PALETTE_TYPE_FILTERS = [
  ['spawnpoint', 'Player Spawn Points'], ['enemy', 'Enemies'], ['item', 'Collectibles'], ['decoration', 'Decorations'],
  ['goalpost', 'Goal Posts'], ['logic', 'Logic'], ['particle', 'Particle Emitters']
];
const PALETTE_FIREBALL_TURN = { up: 270, down: 90, left: 180, right: 0 };
const PALETTE_SPIKE_TURN = { up: 0, right: 90, down: 180, left: 270 };
// The turn an entity is drawn at, in degrees 0-359, for the rotation filter.
function paletteTurn(def) {
  const fireball = /^rr_fireball_(up|down|left|right)$/.exec(def.subtype || '');
  const turn = Number(def.rotation) || PALETTE_SPIKE_TURN[def.defaultProps?.spikeDirection] || (fireball ? PALETTE_FIREBALL_TURN[fireball[1]] : 0) || Number(def.artRotation) || 0;
  return ((turn % 360) + 360) % 360;
}

export function EntitiesPanel({ context = 'platformer', onSelectEntity }) {
  const [search, setSearch] = useState('');
  const [selectedDefinition, setSelectedDefinition] = useState(state.selectedEntityDef || null);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [rotationFilter, setRotationFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState(() => context === 'overworld' ? 'top-down' : 'all');
  const [updateTrigger, setUpdateTrigger] = useState(0);

  useEffect(() => {
    // Rerender when sprites are loaded so previews appear
    const unsub = events.on('sprites-changed', () => setUpdateTrigger(t => t + 1));
    const unsubMap = events.on('map-changed', () => setUpdateTrigger(t => t + 1));
    
    // Check if sprites are already loaded
    if (state.sprites.length > 0) setUpdateTrigger(t => t + 1);
    
    return () => { unsub(); unsubMap(); };
  }, []);

  const tileLookup = useMemo(() => {
    const lookup = new Map();
    for (const sprite of state.sprites) {
      if (!sprite.img) continue;
      for (const tile of sprite.tiles || []) {
        if (!lookup.has(tile.id)) lookup.set(tile.id, { sprite, tile });
      }
    }
    return lookup;
  }, [updateTrigger, state.sprites, state.sprites.length]);

  const sectionLabels = { spawnpoint: 'Spawn Points', enemy: 'Enemies', item: 'Collectibles', obstacle: 'Obstacles', npc: 'NPCs', goalpost: 'Goal Posts', decoration: 'Decorations', particle: 'Particle Emitters', logic: 'Logic' };
  const sourceOptions = [...new Set(ENTITY_DEFS.map(def => entitySource(def, tileLookup)))].sort((a, b) => a.localeCompare(b));
  const matchesFilters = def => {
    const modes = entityModes(def);
    const source = entitySource(def, tileLookup);
    const text = `${def.label} ${def.type} ${source}`.toLowerCase();
    return (sourceFilter === 'all' || source === sourceFilter) &&
      (typeFilter === 'all' || def.type === typeFilter) &&
      (rotationFilter === 'all' || String(paletteTurn(def)) === rotationFilter) &&
      (modeFilter === 'all' || modes.includes(modeFilter)) &&
      (!search || text.includes(search));
  };
  const sections = {};
  for (const def of ENTITY_DEFS) {
    if (!matchesFilters(def)) continue;
    (sections[def.type] ||= []).push(def);
  }

  const onSelect = def => {
    setSelectedDefinition(def);
    if (onSelectEntity) {
      onSelectEntity(def);
      return;
    }
    state.selectedEntityDef = def;
    state.tool = 'draw';
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.tool-btn')).forEach(button => button.classList.toggle('active', button.dataset.tool === 'draw'));
    events.emit('tool-changed', 'draw');
  };

  const renderCards = defs => defs.map(def => html`
    <${EntityCard}
      key=${def.label + def.subtype}
      def=${def}
      isSelected=${selectedDefinition === def}
      onClick=${() => onSelect(def)}
      tileLookup=${tileLookup}
    />
  `);

  return html`
    <div style="max-width:900px">
      <h2 style="margin-bottom:8px;font-size:15px;">Entity Palette</h2>
      <p style="color:#888;font-size:11px;margin-bottom:8px;">${context === 'overworld' ? 'Select an entity, then place it on an entity layer.' : 'Select an entity, then use the Entity tool (N) on the canvas.'}</p>
      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;">
        <select aria-label="Filter entities by source" value=${sourceFilter} onChange=${event => setSourceFilter(event.target.value)} style="flex:1;min-width:120px;">
          <option value="all">All Sources</option>
          ${sourceOptions.map(source => html`<option value=${source}>${source}</option>`)}
        </select>
        <select aria-label="Filter entities by type" value=${typeFilter} onChange=${event => setTypeFilter(event.target.value)} style="flex:1;min-width:120px;">
          <option value="all">All Types</option>
          ${PALETTE_TYPE_FILTERS.map(([value, label]) => html`<option value=${value}>${label}</option>`)}
        </select>
        <select aria-label="Filter entities by rotation" value=${rotationFilter} onChange=${event => setRotationFilter(event.target.value)} style="flex:1;min-width:105px;">
          <option value="all">All Rotations</option>
          <option value="0">0\u00B0</option>
          <option value="90">90\u00B0</option>
          <option value="180">180\u00B0</option>
          <option value="270">270\u00B0</option>
        </select>
        <select aria-label="Filter entities by game type" value=${modeFilter} onChange=${event => setModeFilter(event.target.value)} style="flex:1;min-width:105px;">
          <option value="all">All Entities</option>
          <option value="platformer">Platformer Entities</option>
          <option value="top-down">Top-down Entities</option>
        </select>
      </div>
      <input type="text" placeholder="Search entities..." value=${search}
        onInput=${event => setSearch(event.target.value.toLowerCase())}
        style="width:100%;background:var(--surface2);border:1px solid var(--border);color:var(--text);padding:5px 10px;border-radius:4px;margin-bottom:12px;font-size:12px;" />

      ${Object.entries(sections).map(([type, defs]) => {
        if (['decoration', 'enemy', 'spawnpoint', 'obstacle', 'goalpost', 'item'].includes(type)) {
          const grouped = new Map();
          for (const def of defs) {
            const source = entitySource(def, tileLookup);
            if (!grouped.has(source)) grouped.set(source, []);
            grouped.get(source).push(def);
          }
          return html`<div class="entity-section" key=${type}><h3>${sectionLabels[type]}</h3>
            ${[...grouped.entries()].map(([source, sourceDefs]) => html`
              <div class="entity-subsection" key=${source}><h4>${source}</h4><div class="entity-grid">${renderCards(sourceDefs)}</div></div>
            `)}
          </div>`;
        }
        return html`<div class="entity-section" key=${type}><h3>${sectionLabels[type] || type}</h3><div class="entity-grid">${renderCards(defs)}</div></div>`;
      })}
      ${Object.keys(sections).length === 0 && html`<div style="padding:16px;color:var(--text-dim);font-size:11px;">No entities match these filters.</div>`}
    </div>
  `;
}
