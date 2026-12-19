// editor/block-contents.js — what a block can release when hit. One list shared by the
// Items & Drops sheet, the entity properties panel and the Contents overlay, so all of them
// offer the same choices. Runtime handling is in export/templates/engine.js.tpl
// (stomperHitBlockContents): 'ladder' and 'metal_ladder' raise a ladder, 'switch_<color>' sets
// a switch flag, 'enemy:<subtype>' releases an enemy, 'obstacle:<kind>' and 'door:<kind>'
// place a spring, switch, lever or door (CONTENT_ENTITIES), and anything else pops out as an item.

export const ENEMY_CHOICES = [
  ['clyde', 'Clyde'], ['slime_normal', 'Slime'], ['slime_wall', 'Wall Slime'], ['slime_ceiling', 'Upside-down Slime'],
  ['ladybug', 'Ladybug'], ['mouse', 'Mouse'], ['frog', 'Frog'], ['worm_normal', 'Worm'], ['worm_ring', 'Worm (Ring)'],
  ['bee', 'Bee'], ['fly', 'Fly'], ['stomper_walker', 'Stomper Walker'], ['stomper_flyer', 'Stomper Flyer'],
  ['fish_blue', 'Blue Fish'], ['fish_yellow', 'Yellow Fish'], ['fish_purple', 'Purple Fish'],
  ['slime_spike', 'Slime Spike'], ['slime_fire', 'Fire Slime'], ['snail', 'Snail'], ['snail_wall', 'Wall Snail'],
  ['snail_ceiling', 'Upside-down Snail'], ['barnacle', 'Barnacle'], ['slime_block', 'Slime Block'], ['hill_bully', 'Hill Bully'], ['kenney16_blocker', 'Blocker'], ['kenney16_hill_poker', 'Hill Poker'], ['kenney16_red_hot_poker', 'Red Hot Poker'],
];

// Entity templates for the contents that place a level entity. The engine mirrors these in
// CONTENT_ENTITIES (engine.js.tpl), and the overlay's option fields write into the same props.
export const CONTENT_ENTITIES = {
  'obstacle:spring': { type: 'obstacle', subtype: 'spring', tileId: 'spring', props: { force: 750, state: 'ready' } },
  'obstacle:switch': { type: 'obstacle', subtype: 'switch', tileId: 'switch_red', props: { color: 'red', pressed: false, targetFlag: '', persistent: false, behavior: 'switch_blocks', rotationDegrees: 90, rotationDirection: 'clockwise' } },
  'obstacle:lever': { type: 'obstacle', subtype: 'lever', tileId: 'lever-middle', props: { position: 'middle', validPositions: ['middle', 'left', 'right'], targetFlag: '', behavior: 'rotate_level', targetConveyorId: '', conveyorTurnDirection: 'clockwise', rotationDegrees: 90, rotationDirection: 'clockwise', kenney16SpriteSet: 'lever' } },
  'door:bonus_door': { type: 'goalpost', subtype: 'bonus_door', tileId: 'door-unlocked-bottom', props: { nextMapId: '', condition: 'none' } },
  'door:locked_door': { type: 'goalpost', subtype: 'locked_door', tileId: 'door-locked-bottom', props: { nextMapId: '', locked: true, keyColor: 'blue', condition: 'none' } },
  'door:small_door': { type: 'goalpost', subtype: 'small_door', tileId: 'door_closed_top', props: { nextMapId: '', condition: 'none' } },
};

export const CONTENT_GROUPS = [
  { label: 'Coins & power-ups', options: [
    ['coin_gold', 'Gold Coin'], ['coin_silver', 'Silver Coin'], ['coin_bronze', 'Bronze Coin'],
    ['heart', 'Heart'], ['1up', '1-Up'], ['mushroom', 'Mushroom'], ['fire_flower', 'Fire Flower'],
    ['star', 'Star (Invincible)'], ['bomb', 'Bomb'],
  ] },
  { label: 'Gems', options: [
    ['gem_blue', 'Blue Gem'], ['gem_green', 'Green Gem'], ['gem_red', 'Red Gem'], ['gem_yellow', 'Yellow Gem'],
    ['stomper_gem', 'Stomper Gem'], ['stomper_sapphire', 'Stomper Sapphire'],
  ] },
  { label: 'Keys', options: [
    ['key_blue', 'Blue Key'], ['key_green', 'Green Key'], ['key_red', 'Red Key'], ['key_yellow', 'Yellow Key'],
  ] },
  { label: 'Switches', options: [
    ['switch_red', 'Red Switch Entity'], ['switch_green', 'Green Switch Entity'],
    ['switch_blue', 'Blue Switch Entity'], ['switch_yellow', 'Yellow Switch Entity'],
  ] },
  { label: 'Ladders', options: [['ladder', 'Ladder'], ['metal_ladder', 'Metal Ladder']] },
  { label: 'Obstacles', options: [
    ['obstacle:spring', 'Spring'], ['obstacle:switch', 'Switch Obstacle'], ['obstacle:lever', 'Lever'],
    ['door:bonus_door', 'Bonus Door'], ['door:locked_door', 'Locked Door'], ['door:small_door', 'Small Door'],
  ] },
  { label: 'Enemies', options: ENEMY_CHOICES.map(([id, label]) => ['enemy:' + id, label]) },
];

// Starting contents per block type (mirrors INTERACTION_DEFAULT_CONTENTS in the engine).
export const DEFAULT_CONTENTS = {
  'yellow_block': 'coin_gold',
  'coin_block': 'coin_gold',
  'heart_block': 'heart',
  'switch_block_red': 'heart',
  'switch_block_yellow': 'coin_gold',
  'switch_block_blue': 'bomb',
  'switch_block_green': '1up',
  'lock_block_red': 'obstacle:switch',
  'lock_block_blue': 'obstacle:switch',
  'lock_block_green': 'obstacle:switch',
  'lock_block_yellow': 'obstacle:switch',
  'yellow-block': 'coin_gold',
  'yellow-block-b': 'coin_gold',
  'green-block': '1up',
  'red-block': 'heart',
  'blue-block': 'bomb',
  'grey-block': 'obstacle:lever',
  'grey-framed-block': 'obstacle:spring',
  'tan-block': 'coin_gold',
  'lightbrown-block': 'coin_gold',
};

// Block subtypes whose hit contents can be chosen per block (the Contents row and the overlay).
export const isContentBlockSubtype = (subtype = '') =>
  ['coin_block', 'heart_block', 'yellow_block', 'brown_brick_block', 'grey_brick_block'].includes(subtype) ||
  subtype.startsWith('switch_block_') || subtype.startsWith('lock_block_');

// Options a placed content entity takes, in the same field shapes as its normal entity panel.
// 'enemy' shares the enemy fields; 'spring' has none.
export const CONTENT_FIELDS = {
  enemy: ['hp', 'speed', 'pattern'],
  'door:bonus_door': ['warp', 'condition'],
  'door:small_door': ['warp', 'condition'],
  'door:locked_door': ['warp', 'condition', 'keyColor'],
  'obstacle:switch': ['color'],
  'obstacle:lever': ['position', 'targetFlag'],
};
export const contentHasOptions = (value) => !!value && (value.startsWith('enemy:') || value in CONTENT_FIELDS);
export const contentKey = (value) => value.startsWith('enemy:') ? 'enemy' : value;

const CONTENT_OPTIONS = CONTENT_GROUPS.flatMap(group => group.options);

// Collectibles an enemy can drop when defeated.
export const DROP_ITEMS = [
  ['coin_gold', 'Gold Coin'], ['coin_silver', 'Silver Coin'], ['coin_bronze', 'Bronze Coin'], ['heart', 'Heart'],
  ['1up', '1-Up'], ['mushroom', 'Mushroom'], ['fire_flower', 'Fire Flower'], ['star', 'Star (Invincible)'], ['bomb', 'Bomb'],
  ['gem_blue', 'Blue Gem'], ['gem_green', 'Green Gem'], ['gem_red', 'Red Gem'], ['gem_yellow', 'Yellow Gem'],
  ['stomper_gem', 'Stomper Gem'], ['stomper_sapphire', 'Stomper Sapphire'],
  ['key_blue', 'Blue Key'], ['key_green', 'Green Key'], ['key_red', 'Red Key'], ['key_yellow', 'Yellow Key'],
];

export const POWERUP_OPTIONS = [
  ['coin_gold', 'Gold Coin'],
  ['coin_silver', 'Silver Coin'],
  ['coin_bronze', 'Bronze Coin'],
  ['heart', 'Heart'],
  ['1up', '1-Up'],
  ['mushroom', 'Mushroom'],
  ['fire_flower', 'Fire Flower'],
  ['star', 'Star (Invincible)'],
  ['bomb', 'Bomb'],
  ['gem_blue', 'Blue Gem'],
  ['gem_green', 'Green Gem'],
  ['gem_red', 'Red Gem'],
  ['gem_yellow', 'Yellow Gem'],
  ['stomper_gem', 'Stomper Gem'],
  ['stomper_sapphire', 'Stomper Sapphire'],
  ['key_blue', 'Blue Key'],
  ['key_green', 'Green Key'],
  ['key_red', 'Red Key'],
  ['key_yellow', 'Yellow Key'],
];

export const contentLabel = (value) => CONTENT_OPTIONS.find(([v]) => v === value)?.[1] || POWERUP_OPTIONS.find(([v]) => v === value)?.[1] || '';
export const isBlockContent = (value) => CONTENT_OPTIONS.some(([v]) => v === value);
export const isDropItem = (value) => DROP_ITEMS.some(([v]) => v === value);

// Brown crates release a powerup from POWERUP_OPTIONS instead of the block list.
export const CRATE_SUBTYPES = ['brown_plank_crate', 'brown_planks_crate', 'brown_crate'];

// Brick and crate palette entries that each have their own Items & Drops row and sprite. The id
// is the palette tile id a block is placed with (KENNEY_16X16_BRICKS and the crate defs in
// entities-panel.js), so every variant can have its own contents and side. Older rules keyed by
// subtype still apply where a variant has no row of its own.
export const BLOCK_VARIANTS = [
  { id: 'grey-brick-block', label: 'Grey Brick Block', subtype: 'grey_brick_block' },
  { id: 'red-brick-block', label: 'Red Brick Block', subtype: 'brown_brick_block' },
  { id: 'yellow-bricks', label: 'Yellow Bricks', subtype: 'brown_brick_block' },
  { id: 'tan-bricks', label: 'Tan Bricks', subtype: 'brown_brick_block' },
  { id: 'bricks-dark-castle', label: 'Dark Castle Bricks', subtype: 'brown_brick_block' },
  { id: 'bricks-darker-castle', label: 'Darker Castle Bricks', subtype: 'brown_brick_block' },
  { id: 'bricks-grey-castle', label: 'Grey Castle Bricks', subtype: 'grey_brick_block' },
  { id: 'bricks-white-castle', label: 'White Castle Bricks', subtype: 'grey_brick_block' },
  { id: 'darkbrown-castle', label: 'Dark Brown Castle Bricks', subtype: 'brown_brick_block' },
  { id: 'lightbrown-castle', label: 'Light Brown Castle Block', subtype: 'brown_brick_block' },
  { id: 'tan-castle', label: 'Tan Castle Block', subtype: 'brown_brick_block' },
  { id: 'yellow-castle', label: 'Yellow Castle Block', subtype: 'brown_brick_block' },
  { id: 'yellow-block', label: 'Yellow Block', subtype: 'brown_brick_block' },
  { id: 'yellow-block-b', label: 'Yellow Block (B)', subtype: 'brown_brick_block' },
  { id: 'yellow-framed-block', label: 'Yellow Framed Block', subtype: 'brown_brick_block' },
  { id: 'green-block', label: 'Green Block', subtype: 'brown_brick_block' },
  { id: 'red-block', label: 'Red Block', subtype: 'brown_brick_block' },
  { id: 'blue-block', label: 'Blue Block', subtype: 'brown_brick_block' },
  { id: 'grey-block', label: 'Grey Block', subtype: 'grey_brick_block' },
  { id: 'grey-framed-block', label: 'Grey Framed Block', subtype: 'grey_brick_block' },
  { id: 'tan-block', label: 'Tan Block', subtype: 'brown_brick_block' },
  { id: 'tan-framed-block', label: 'Tan Framed Block', subtype: 'brown_brick_block' },
  { id: 'lightbrown-block', label: 'Light Brown Block', subtype: 'brown_brick_block' },
  { id: 'lightbrown-framed-block', label: 'Light Brown Framed Block', subtype: 'brown_brick_block' },
  { id: 'brown-block', label: 'Brown Block', subtype: 'brown_brick_block' },
  { id: 'brown-framed-block', label: 'Brown Framed Block', subtype: 'brown_brick_block' },
  { id: 'crate-b', label: 'Brown Crate (B)', subtype: 'brown_crate' },
  { id: 'crate-plank', label: 'Brown Plank Crate', subtype: 'brown_plank_crate' },
  { id: 'crate-planks', label: 'Brown Planks Crate', subtype: 'brown_planks_crate' },
  { id: 'crate-slats', label: 'Brown Slatted Crate', subtype: 'brown_crate' },
];

// Blocks and crates that show their sprite in the Properties panel.
export const isSpriteBlock = (ent) =>
  BLOCK_VARIANTS.some(v => v.id === ent?.tileId) || isContentBlockSubtype(ent?.subtype || '') || CRATE_SUBTYPES.includes(ent?.subtype);

// What each content block or crate releases, as small labels for the Contents overlay.
// Blocks with no explicit contents show their starting contents dimmed.
export function contentBadges(entities = [], contents = {}) {
  const badges = [];
  for (const ent of entities) {
    const sub = ent.subtype || '';
    const props = ent.props || {};
    let value = '';
    let dim = false;
    if (isContentBlockSubtype(sub)) {
      value = props.contents || contents[sub] || DEFAULT_CONTENTS[sub] || '';
      dim = !props.contents;
    } else if (sub === 'enemy_block') {
      value = 'enemy:' + (props.enemyType || 'slime_normal');
    } else if (CRATE_SUBTYPES.includes(sub)) {
      value = props.contents || '';
    } else {
      continue;
    }
    const label = contentLabel(value);
    if (label) badges.push({ x: ent.x, y: ent.y, label, dim });
  }
  return badges;
}
