// engine-rules.js.tpl — shared entity, block, interaction and overworld rule helpers for the runtime.
// Extracted from engine.js.tpl (PR53.1). Plain script: concatenated before engine.js.tpl in every bundle.
// Pure functions and constants only; no state, no imports.

function getKenney16PlayerColor(entity) {
  const subtype = /^player_kenney16_(blue|green|pink|yellow|beige)$/.exec(entity?.subtype || '');
  if (subtype) return subtype[1];
  const prefix = /^kenney16_player_(blue|green|pink|yellow|beige)$/.exec(entity?.props?.animationPrefix || '');
  if (prefix) return prefix[1];
  const tile = String(entity?.baseTileId || entity?.tileId || '').split(':').pop();
  const main = /^player-(blue|green|pink)-(?:idle|walk|jump|fall|climb|crouch|hurt|top)/.exec(tile);
  const extra = /^(yellow|beige)-player-(?:idle|walk|jump|fall|climb|crouch|hurt|top)/.exec(tile);
  return main?.[1] || extra?.[1] || null;
}

// Movement NPCs (Rocky Roads Clouds): unit step per direction, the art each spawnable type uses, and the defaults a spawned NPC gets.
const MOVEMENT_NPC_DIRECTIONS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const MOVEMENT_NPC_TEMPLATES = {
  rr_cloud_move_1: { tileId: 'Rocky-Roads-Clouds-Frame-1', width: 64, height: 16 },
  rr_cloud_move_2: { tileId: 'Rocky-Roads-Clouds-Frame-2', width: 64, height: 16 },
  rr_cloud_move_3: { tileId: 'Rocky-Roads-Clouds-Frame-3', width: 64, height: 16 },
};
const MOVEMENT_NPC_DEFAULT_PROPS = { movement: true, direction: 'right', speed: 1 };

const DROP_DIRECTIONS = new Set(['down', 'up', 'left', 'right']);

function getDropDirection(entity) {
  const direction = entity?._dropDirection ??
    entity?.props?.dropDirection ??
    entity?.dropDirection;
  return DROP_DIRECTIONS.has(direction) ? direction : 'down';
}

const INDESTRUCTIBLE_SPIKE_SUBTYPES = new Set([
  'falling_spikes',
  'pop_up_spikes',
  'falling_brick_spike',
  'slime_spike',
  'spiny'
]);

const CRATE_SUBTYPES = new Set([
  'brown_plank_crate', 'brown_planks_crate', 'brown_crate', 'brown_warning_crate'
]);
const GENERIC_BREAKABLE_SUBTYPES = new Set([
  'grey_brick_block', 'brown_brick_block', ...CRATE_SUBTYPES
]);
const KENNEY_16X16_BLOCK_TILE_IDS = new Set([
  'grey-brick-block', 'red-brick-block', 'yellow-bricks', 'tan-bricks',
  'bricks-dark-castle', 'bricks-darker-castle', 'bricks-grey-castle', 'bricks-white-castle',
  'darkbrown-castle', 'lightbrown-castle', 'tan-castle', 'yellow-castle',
  'yellow-block', 'yellow-block-b', 'yellow-framed-block', 'green-block', 'red-block', 'blue-block',
  'grey-block', 'grey-framed-block', 'tan-block', 'tan-framed-block',
  'lightbrown-block', 'lightbrown-framed-block', 'brown-block', 'brown-framed-block'
]);
const KENNEY_16X16_BREAKABLE_BLOCK_TILE_IDS = new Set(['bricks-grey-castle', 'darkbrown-castle']);
const STOMPER_ONLY_BREAKABLE_SUBTYPES = new Set([
  'stomper_crate', 'stomper_breakable_brick'
]);
function isGenericBreakableBlock(entity) {
  if (!GENERIC_BREAKABLE_SUBTYPES.has(entity?.subtype)) return false;
  const props = entity.props || {};
  const tileName = String(entity.baseTileId || entity.tileId || '').split(':').pop();
  if (props.kenneyPixelPlatformerIndestructible === true || /^(?:Amigaish-)?(?:Metal-Warning|Warning-Block(?:-2)?)$/.test(tileName)) return false;
  if (props.kenney16Block === true) return props.kenney16Breakable === true;
  if (KENNEY_16X16_BLOCK_TILE_IDS.has(tileName)) return KENNEY_16X16_BREAKABLE_BLOCK_TILE_IDS.has(tileName);
  return true;
}

function isStomperBreakable(entity) {
  return isGenericBreakableBlock(entity) || STOMPER_ONLY_BREAKABLE_SUBTYPES.has(entity?.subtype);
}

function isSpinRecoilBlock(entity) {
  const subtype = entity?.subtype || '';
  const props = entity?.props || {};
  if (subtype.startsWith('lock_block_') || props.kenney16SpriteSet === 'lock' ||
      props.kenneyPixelPlatformerBlockKind === 'lock') return false;
  if (subtype === 'yellow_block_ladder' || subtype === 'conveyor') return false;
  return !/spike|shooting|spring|platform|fireball/.test(subtype);
}

// Kenney 16x16 content blocks release the Kenney 16x16 pickups, not the generic sprites.
const KENNEY_16X16_BLOCK_CONTENT_VISUALS = {
  coin_gold: { tileId: 'coin-gold', props: { kenney16SpriteSet: 'coin' } },
  heart: { tileId: 'ui-heart-full', props: { kenney16SpriteSet: 'heart' } },
  bomb: { tileId: 'kenney-16x16:bomb', props: { effect: 'explode', kenney16SpriteSet: 'bomb' } },
  '1up': { tileId: 'green-mushroom-small', props: {} }
};
// Kenney Pixel Platformer content blocks release the same pickups the editor places
// (Coin-Frame-1 animates through its coin prefix; Gem and Key are keyed by name on collect).
const KENNEY_PIXEL_PLATFORMER_BLOCK_CONTENT_VISUALS = {
  coin_gold: { tileId: 'kenney-pixel-platformer-16:Coin-Frame-1', props: { kenneyPixelPlatformer: true, animationPrefix: 'kenneyPixelPlatformerCoin', fxBindings: { collect: '__none__' } } },
  heart: { tileId: 'kenney-pixel-platformer-16:Heart', props: { kenneyPixelPlatformer: true, effect: 'heal', hp: 1 } },
  gem_blue: { tileId: 'kenney-pixel-platformer-16:Gem', props: { kenneyPixelPlatformer: true, score: 500 } },
  key_yellow: { tileId: 'kenney-pixel-platformer-16:Key', props: { kenneyPixelPlatformer: true, key_color: 'yellow' } }
};
// Kenney content blocks that do not store contents in props release what their kind shows.
const KENNEY_BLOCK_KIND_CONTENTS = { coin: 'coin_gold', exclam: 'heart', explos: 'bomb', yellow: 'coin_gold' };
function getKenneyBlockKindContents(block) {
  if (block?.props?.kenney16SpriteSet === 'block') return KENNEY_BLOCK_KIND_CONTENTS[block.props.kenney16BlockKind] || '';
  if (block?.props?.kenneyPixelPlatformerBlockKind) return KENNEY_BLOCK_KIND_CONTENTS[block.props.kenneyPixelPlatformerBlockKind] || '';
  return '';
}
// Items whose bare content id has no sprite of its own draw a stand-in sprite.
const ITEM_STAND_IN_TILE_IDS = {
  '1up': 'green-mushroom-small',
  mushroom: 'generic-platformer:Mushroom-Small',
  fire_flower: 'generic-platformer:Flower'
};
function contentTileId(contents, visual = null) {
  return visual?.tileId || ITEM_STAND_IN_TILE_IDS[contents] || contents;
}
function getKenney16BlockContentVisual(block, contents) {
  const tileId = String(block?.baseTileId || block?.tileId || '').split(':').pop();
  if (block?.props?.kenney16Block === true || KENNEY_16X16_BLOCK_TILE_IDS.has(tileId) ||
      block?.props?.kenney16SpriteSet === 'block' || block?.props?.kenney16SpriteSet === 'switch_block') {
    return KENNEY_16X16_BLOCK_CONTENT_VISUALS[contents] || null;
  }
  if (block?.props?.kenneyPixelPlatformerBlockKind && block.props.kenneyPixelPlatformerBlockKind !== 'lock') {
    return KENNEY_PIXEL_PLATFORMER_BLOCK_CONTENT_VISUALS[contents] || null;
  }
  return null;
}
function getKenney16SpentTileId(entity) {
  const tileId = String(entity?.baseTileId || entity?.tileId || '').split(':').pop();
  const match = /^(?:brown|darkbrown|grey|tan|yellow)-(coin|exclam|explos)(?:-(b|2))?-block$/.exec(tileId);
  if (!match) return null;
  const variant = match[2] === 'b' ? '-b' : '';
  return 'darkbrown-' + match[1] + variant + '-block';
}
const STOMPER_ENEMY_SUBTYPES = new Set(['stomper_walker', 'stomper_flyer']);
const SPIKE_SLIME_SUBTYPES = new Set(['slime_spike', 'slime_fire']);
const SEGMENTED_ENEMY_SUBTYPES = new Set(['kenney16_blocker', 'kenney16_hill_poker', 'kenney16_red_hot_poker']);
// Interaction sheets. These are the built-in starting values; the project's
// interactionRules override individual cells. Verdicts: 'defeat', 'daze', 'none'.
// Blocker and poker groups take this many attack hits from a 'defeat' cell; a star still defeats them at once.
const SEGMENTED_ENEMY_HITS = 3;

const INTERACTION_DEFAULT_ENEMIES = {
  '*': { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  clyde: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  slime_normal: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  slime_wall: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  slime_ceiling: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  ladybug: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  mouse: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  frog: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  worm_normal: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  worm_ring: { power_stomp: 'defeat', stomp_above: 'none', spin: 'defeat', spin_jump: 'none', charged_blast_below: 'defeat', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  bee: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  fly: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  stomper_walker: { power_stomp: 'defeat', stomp_above: 'daze', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'daze', stomp_collateral: 'defeat' },
  stomper_flyer: { power_stomp: 'defeat', stomp_above: 'daze', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  fish_blue: { power_stomp: 'none', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'none', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  fish_yellow: { power_stomp: 'none', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'none', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  fish_purple: { power_stomp: 'none', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'none', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  slime_spike: { power_stomp: 'none', stomp_above: 'none', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  slime_fire: { power_stomp: 'none', stomp_above: 'none', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  snail: { power_stomp: 'defeat', stomp_above: 'daze', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'daze', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  snail_wall: { power_stomp: 'defeat', stomp_above: 'daze', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'daze', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  snail_ceiling: { power_stomp: 'defeat', stomp_above: 'none', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'daze', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  barnacle: { power_stomp: 'none', stomp_above: 'none', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'daze', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  slime_block: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'daze', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  kenney16_blocker: { power_stomp: 'none', stomp_above: 'daze', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  kenney16_hill_poker: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  kenney16_red_hot_poker: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  hill_bully: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
};
// Hazard obstacles (in the enemy list) read the Obstacles sheet. They start with the enemy row,
const INTERACTION_DEFAULT_OBSTACLES = {
  '*': { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  track_saw: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  blynken: { power_stomp: 'defeat', stomp_above: 'none', spin: 'defeat', spin_jump: 'none', charged_blast_below: 'defeat', wall_spin: 'none', star: 'none' },
  wynken: { power_stomp: 'defeat', stomp_above: 'none', spin: 'defeat', spin_jump: 'none', charged_blast_below: 'defeat', wall_spin: 'none', star: 'none' },
  falling_spikes: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  pop_up_spikes: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  steppable_block: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  nod: { power_stomp: 'defeat', stomp_above: 'none', spin: 'defeat', spin_jump: 'none', charged_blast_below: 'defeat', wall_spin: 'none', star: 'none' },
  chain_block: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  floating_platform: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  moving_platform: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  falling_brick_spike: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  falling_grey_block: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  lava_fireball: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  brick_fireball: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
};
// Block rules: bump releases contents and bumps enemies on the block, break destroys breakable blocks.
const INTERACTION_DEFAULT_BLOCKS = {
  power_stomp: { bump: true, break: true },
  spin: { bump: true, break: true },
  spin_jump: { bump: true, break: true },
  charged_blast_below: { bump: true, break: true },
  wall_spin: { bump: true, break: true },
};
// Starting contents for item blocks. Placed blocks with no contents of their own use these.
const INTERACTION_NONE = '__none__';
const INTERACTION_DEFAULT_CONTENTS = {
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
// Starting drops for enemies. Blank means nothing.
const INTERACTION_DEFAULT_DROPS = {
  'clyde': '1up',
  'slime_normal': 'heart',
  'slime_wall': 'heart',
  'slime_ceiling': 'heart',
  'ladybug': 'heart',
  'mouse': 'bomb',
  'frog': 'coin_gold',
  'worm_normal': 'coin_gold',
  'worm_ring': 'coin_silver',
  'bee': 'heart',
  'fly': 'heart',
  'fish_blue': 'coin_gold',
  'fish_yellow': 'coin_gold',
  'fish_purple': 'coin_gold',
  'slime_spike': 'coin_silver',
  'slime_fire': 'coin_silver',
  'snail': 'heart',
  'snail_wall': 'heart',
  'snail_ceiling': 'heart',
  'barnacle': 'coin_silver',
  'slime_block': 'coin_silver',
  'hill_bully': '1up',
};

// Player damage sheet: hurt or safe for each enemy/hazard group in each player state.
// Entities a block can release (mirrors CONTENT_ENTITIES in editor/block-contents.js).
const INTERACTION_CONTENT_ENTITIES = {
  'obstacle:spring': { type: 'obstacle', subtype: 'spring', tileId: 'spring', props: { force: 750, state: 'ready' } },
  'obstacle:switch': { type: 'obstacle', subtype: 'switch', tileId: 'switch_red', props: { color: 'red', pressed: false, targetFlag: '', persistent: false, behavior: 'switch_blocks', rotationDegrees: 90, rotationDirection: 'clockwise' } },
  'obstacle:lever': { type: 'obstacle', subtype: 'lever', tileId: 'lever-middle', props: { position: 'middle', validPositions: ['middle', 'left', 'right'], targetFlag: '', behavior: 'rotate_level', targetConveyorId: '', conveyorTurnDirection: 'clockwise', rotationDegrees: 90, rotationDirection: 'clockwise', kenney16SpriteSet: 'lever' } },
  'door:bonus_door': { type: 'goalpost', subtype: 'bonus_door', tileId: 'door-unlocked-bottom', props: { nextMapId: '', condition: 'none' } },
  'door:locked_door': { type: 'goalpost', subtype: 'locked_door', tileId: 'door-locked-bottom', props: { nextMapId: '', locked: true, keyColor: 'blue', condition: 'none' } },
  'door:small_door': { type: 'goalpost', subtype: 'small_door', tileId: 'door_closed_top', props: { nextMapId: '', condition: 'none' } },
};
// Ladder contents a block can release: a plain ladder, or the metal one with its own tiles.
const BLOCK_LADDER_TILES = {
  metal_ladder: { top: 'kenney-pixel-platformer-16:Ladder-Metal-Top', middle: 'kenney-pixel-platformer-16:Ladder-Metal-Middle' }
};
// Brown and grey brick blocks (Tan, Light Brown, Brown and Grey palette blocks) can hold contents.
const BRICK_BLOCK_SUBTYPES = ['brown_brick_block', 'grey_brick_block'];

const INTERACTION_DEFAULT_DAMAGE = {
  walker: { normal: 'hurt', duck: 'hurt', charged: 'hurt', star: 'safe', stomp: 'safe' },
  flyer: { normal: 'hurt', duck: 'safe', charged: 'safe', star: 'safe', stomp: 'safe' },
  hazard: { normal: 'hurt', duck: 'hurt', charged: 'hurt', star: 'hurt', stomp: 'hurt' },
  crusher: { normal: 'hurt', duck: 'hurt', charged: 'hurt', star: 'hurt', stomp: 'hurt' },
  projectile: { normal: 'hurt', duck: 'safe', charged: 'safe', star: 'hurt', stomp: 'hurt' },
  spikes: { normal: 'hurt', duck: 'hurt', charged: 'hurt', star: 'hurt', stomp: 'hurt' },
  dazed: { normal: 'safe', duck: 'safe', charged: 'safe', star: 'safe', stomp: 'safe' },
};
// Belts carry every group by default. Springs bounce the player and walkers by default.
const INTERACTION_DEFAULT_CONVEYOR = { player: true, walker: true, flyer: true, physical: true, item: true, goalpost: true, block: true, spring: true };
const INTERACTION_DEFAULT_SPRING = { player: true, walker: true, flyer: false, physical: false, item: false };

const SOLID_ENTITY_BLOCK_SUBTYPES = new Set([
  'blynken', 'wynken', 'falling_spikes',
  'stomper_spike_block', 'stomper_spike_block_up', 'stomper_spike_block_down', 'stomper_spike_block_left', 'stomper_spike_block_right',
  'stomper_shooting_block', 'stomper_shooting_block_up', 'stomper_shooting_block_down', 'stomper_shooting_block_left', 'stomper_shooting_block_right',
  'steppable_block', 'nod', 'coin_block', 'heart_block', 'enemy_block', 'yellow_block', 'spring', 'chain_block',
  'floating_platform', 'moving_platform', 'stomper_bridge_platform', 'falling_brick_spike', 'falling_grey_block',
  'grey_brick_block', 'brick_fireball', 'brown_brick_block', 'brown_plank_crate', 'brown_planks_crate',
  'brown_crate', 'brown_warning_crate', 'stomper_crate', 'stomper_breakable_brick', 'yellow_block_ladder', 'conveyor',
  'switch_block_red', 'switch_block_yellow', 'switch_block_blue', 'switch_block_green',
  'lock_block_red', 'lock_block_blue', 'lock_block_green', 'lock_block_yellow'
]);

function isSolidEntityBlock(entity) {
  return (entity?.subtype === 'stomper_terrain' && entity.props?.solid !== false) || SOLID_ENTITY_BLOCK_SUBTYPES.has(entity?.subtype) || isPixelFrogPlatform(entity) || isPixelFrogSurface(entity) || isPixelFrogSolidTrap(entity) || isPixelFrogBox(entity) || isPixelFrogRouteHead(entity);
}

// Respawn wait in seconds from props.respawnTime; blank or invalid keeps the default.
function respawnSeconds(props, fallback) {
  const v = props?.respawnTime;
  if (v === '' || v == null) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

// Spike Sherpa slimes (rr_spike_sherpa_slime, _2, _b, _sandy, _yellow) hurt the player who lands
// on their top. The landing does not defeat them and the player does not bounce.
function isSpikeSherpaSlime(entity) {
  return !!entity && /^rr_spike_sherpa_slime(?:_2|_b|_sandy|_yellow)?(?:_wall|_ceiling)?$/.test(entity.subtype || '');
}

// Same top geometry as a normal stomp: falling onto the upper 60% of the slime, measured along gravity.
// SH44.6: gravity-relative, so a rotated level uses the same top contact as the collision pass.
// For gravity (0, 1) this reduces to the screen-space test (vy > 0, bottom above 60% of the height).
function isSherpaTopLanding(enemy, p, gravity = { x: 0, y: 1 }) {
  if (!isSpikeSherpaSlime(enemy)) return false;
  const magnitude = Math.hypot(gravity.x, gravity.y) || 1;
  const gx = gravity.x / magnitude, gy = gravity.y / magnitude;
  // Missing geometry counts as 0 so partial probe objects keep the screen-space result.
  const num = value => (Number.isFinite(value) ? value : 0);
  const falling = num(p.vx) * gx + num(p.vy) * gy > 0;
  // Extent of each box along the gravity axis (half-size projected onto gravity).
  const pw = num(p.w), ph = num(p.h), ew = num(enemy.w), eh = num(enemy.h);
  const pExt = Math.abs(gx) * pw / 2 + Math.abs(gy) * ph / 2;
  const eExt = Math.abs(gx) * ew / 2 + Math.abs(gy) * eh / 2;
  const pBottom = (num(p.x) + pw / 2) * gx + (num(p.y) + ph / 2) * gy + pExt;
  const eTop = (num(enemy.x) + ew / 2) * gx + (num(enemy.y) + eh / 2) * gy - eExt;
  return falling && pBottom < eTop + eExt * 2 * 0.6;
}

function isIndestructibleSpike(entity) {
  // Spike Sherpa slimes are enemies whose name contains "spike": they take attacks like other slimes.
  if (isSpikeSherpaSlime(entity)) return false;
  if (rrIsHazard(entity)) return true;
  const subtype = String(entity?.subtype || '');
  const tileId = String(entity?.tileId || '');
  // Chain blocks are rope anchors: spin dash, spin jump, stomp and blasts never destroy them.
  return subtype === 'chain_block' || INDESTRUCTIBLE_SPIKE_SUBTYPES.has(subtype) ||
    subtype.includes('spike') ||
    tileId.includes('spike');
}

// Rocky Roads spikes are static floor hazards (rr_spikes, rr_spikes_b, ...).
function isRockyRoadsSpike(entity) {
  const subtype = String(entity?.subtype || '');
  return subtype === 'rr_spikes' || subtype.startsWith('rr_spikes_');
}

// Rocky Roads spikes come in four directions: rr_spikes / rr_spikes_b point up,
// rr_spikes[_b]_down, _left and _right are the rotated variants.
// The 32x20 spike art is drawn at the shared scale (source pixel = tileSize / 16):
// two cells wide, 1.25 cells tall, centred on its cell and turned about the cell centre.
const RR_SPIKE_ART_CELLS_W = 2;
const RR_SPIKE_ART_CELLS_H = 1.25;
function rockyRoadsSpikeDirection(entity) {
  const m = /^rr_spikes(?:_b)?_(up|down|left|right)$/.exec(String(entity?.subtype || ''));
  return m ? m[1] : 'up';
}
function rockyRoadsSpikeRotation(direction) {
  return direction === 'down' ? Math.PI
    : direction === 'left' ? -Math.PI / 2
      : direction === 'right' ? Math.PI / 2 : 0;
}
// The part of the spike that hurts: the body inside its own cell, on the side it points to.
function rockyRoadsSpikeHitbox(e) {
  const direction = rockyRoadsSpikeDirection(e);
  if (direction === 'down') return { x: e.x, y: e.y, w: e.w, h: e.h * 0.75 };
  if (direction === 'left') return { x: e.x + e.w * 0.25, y: e.y, w: e.w * 0.75, h: e.h };
  if (direction === 'right') return { x: e.x, y: e.y, w: e.w * 0.75, h: e.h };
  return { x: e.x, y: e.y + e.h * 0.25, w: e.w, h: e.h * 0.75 };
}

function getPlayerDamageHitbox(player) {
  if (!player) return null;
  const width = player.w * 0.25;
  const height = player.h * 0.65;
  return {
    x: player.x + (player.w - width) / 2,
    y: player.y + (player.h - height) / 2,
    w: width,
    h: height
  };
}


// OW27.15: overworld progression rules. Pure, so Node tests can run them.
// A node is cleared when its level is in the persisted cleared set. A node is
// unlocked when it was authored unlocked, is the start, is cleared, or is the
// far end of an open connection leaving a cleared node. A connection is open
// when it has no requirement or its required node is cleared. A connection with
// directed === false can be crossed in either direction.
function overworldEdgeIsOpen(edge, clearedNodeIds) {
  return !edge.requires || clearedNodeIds.has(edge.requires);
}

function resolveOverworldProgress(overworld, clearedLevelIds, authoredUnlockedNodeIds) {
  const nodes = overworld?.nodes || [];
  const nodeIds = new Set(nodes.map(node => node.id));
  const clearedNodeIds = new Set(nodes
    .filter(node => node.levelId && clearedLevelIds.has(node.levelId))
    .map(node => node.id));
  const unlockedNodeIds = new Set(authoredUnlockedNodeIds || []);
  if (nodeIds.has(overworld?.playerNodeId)) unlockedNodeIds.add(overworld.playerNodeId);
  for (const id of clearedNodeIds) unlockedNodeIds.add(id);
  for (const edge of overworld?.connections || []) {
    const crossings = edge.directed === false
      ? [[edge.from, edge.to], [edge.to, edge.from]]
      : [[edge.from, edge.to]];
    for (const [from, to] of crossings) {
      if (clearedNodeIds.has(from) && nodeIds.has(to) && overworldEdgeIsOpen(edge, clearedNodeIds)) {
        unlockedNodeIds.add(to);
      }
    }
  }
  return { clearedNodeIds, unlockedNodeIds };
}
