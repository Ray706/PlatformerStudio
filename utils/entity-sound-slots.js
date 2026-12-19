// entity-sound-slots.js — which sound slots an entity shows in the properties panel.
// Shared by the editor (properties panel) and the exporter (used-sound list).
// Each slot key is a prop name on the entity; the runtime reads the same name.

export const BUMP_BLOCK_SUBTYPES = new Set([
  'yellow_block', 'coin_block', 'heart_block', 'enemy_block', 'steppable_block',
  'yellow_block_ladder', 'brick_fireball',
  'lock_block_blue', 'lock_block_green', 'lock_block_red', 'lock_block_yellow',
  'switch_block_blue', 'switch_block_green', 'switch_block_red', 'switch_block_yellow'
]);

export const BREAKABLE_SUBTYPES = new Set([
  'brown_crate', 'brown_plank_crate', 'brown_planks_crate', 'brown_warning_crate',
  'stomper_crate', 'brown_brick_block', 'grey_brick_block', 'stomper_breakable_brick'
]);

// Every other obstacle subtype (springs, levers, spikes, saws, falling and
// moving blocks, chains, ...) is a collision obstacle.
/** @param {string} subtype @returns {'breakable' | 'bump' | 'collision'} */
export function obstacleSoundGroup(subtype) {
  if (BREAKABLE_SUBTYPES.has(subtype)) return 'breakable';
  if (BUMP_BLOCK_SUBTYPES.has(subtype)) return 'bump';
  return 'collision';
}

export const BUMP_SLOT = { key: 'bumpSoundId', label: 'Bump Sound' };
export const BREAK_SLOT = { key: 'breakSoundId', label: 'Break Sound' };
export const COLLISION_SLOT = { key: 'collisionSoundId', label: 'Collision Sound' };
// Plays when a block releases its contents (an item, enemy or placed entity).
export const POP_OUT_SLOT = { key: 'popOutSoundId', label: 'Pop Out Sound' };

// A spring plays its release sound when it launches something. A ladder block plays its
// release sound when it releases its ladder (Ladder Block and Metal Ladder Block share the subtype).
export const SPRING_RELEASE_SLOT = { key: 'springReleaseSoundId', label: 'Release Sound' };
export const LADDER_RELEASE_SLOT = { key: 'ladderReleaseSoundId', label: 'Release Sound' };

// Platforms take a collision sound for when they hit a solid block or tile.
export const PLATFORM_COLLISION_SLOT = { key: 'collisionSoundId', label: 'Collision Sound (hits block or tile)' };
/** @param {unknown} subtype */
export function isPlatformSubtype(subtype) {
  const s = String(subtype || '');
  return s === 'floating_platform' || s === 'moving_platform' || s === 'stomper_bridge_platform' || s.startsWith('pf_platform');
}

// Grey brick is breakable, but it also takes a bump on hits that do not break it.
/** @param {string} subtype */
export function obstacleSoundSlots(subtype) {
  if (isPlatformSubtype(subtype)) return [PLATFORM_COLLISION_SLOT];
  if (subtype === 'grey_brick_block') return [BUMP_SLOT, BREAK_SLOT, POP_OUT_SLOT];
  if (subtype === 'spring') return [SPRING_RELEASE_SLOT, COLLISION_SLOT];
  if (subtype === 'yellow_block_ladder') return [BUMP_SLOT, LADDER_RELEASE_SLOT];
  const group = obstacleSoundGroup(subtype);
  if (group === 'bump') return [BUMP_SLOT, POP_OUT_SLOT];
  if (group === 'breakable') return [BREAK_SLOT, POP_OUT_SLOT];
  return [COLLISION_SLOT];
}

export const OBSTACLE_SLOTS = [BUMP_SLOT, BREAK_SLOT, COLLISION_SLOT, POP_OUT_SLOT, SPRING_RELEASE_SLOT, LADDER_RELEASE_SLOT];

export const PLAYER_SLOTS = [
  { key: 'spawnSoundId', label: 'Spawn / Respawn Sound' },
  { key: 'jumpSoundId', label: 'Jump Sound' },
  { key: 'defeatedSoundId', label: 'Defeated Sound' }
];

export const STOMPER_SLOTS = [
  { key: 'crouchSoundId', label: 'Crouch Sound' },
  { key: 'chargeCompleteSoundId', label: 'Charge Complete Sound' },
  { key: 'chargedJumpSoundId', label: 'Charged Jump Release Sound' },
  { key: 'wallJumpSoundId', label: 'Wall Jump Sound' },
  { key: 'wallSlideSoundId', label: 'Wall Slide Sound (loops)' },
  { key: 'powerStompStartSoundId', label: 'Power Stomp Start Sound' },
  { key: 'powerStompLandSoundId', label: 'Power Stomp Landing Sound' }
];

export const ENEMY_SLOTS = [
  { key: 'idleSoundId', label: 'Idle Sound (loops in view)' },
  { key: 'defeatedSoundId', label: 'Defeated Sound' }
];

export const COLLECT_SLOTS = [
  { key: 'collectSoundId', label: 'Collected Sound' }
];

// The bomb collectible also sets the sounds of the bombs the player places and explodes.
export const BOMB_SLOTS = [
  { key: 'bombSetSoundId', label: 'Bomb Set Sound' },
  { key: 'bombExplodeSoundId', label: 'Bomb Explode Sound' }
];

// Slot list for one entity. Respawn is separate: it shows when respawn is on.
/** @param {{ type?: string, subtype?: string } | null | undefined} ent */
export function entitySoundSlots(ent) {
  if (!ent) return [];
  if (ent.type === 'spawnpoint') {
    return ent.subtype === 'player_stomper'
      ? [...PLAYER_SLOTS, ...STOMPER_SLOTS]
      : PLAYER_SLOTS;
  }
  if (ent.type === 'item') return ent.subtype === 'bomb' ? [...COLLECT_SLOTS, ...BOMB_SLOTS] : COLLECT_SLOTS;
  if (ent.type === 'enemy') return ENEMY_SLOTS;
  if (ent.type === 'obstacle') return obstacleSoundSlots(ent.subtype ?? '');
  return [];
}

/** @param {{ type?: string, subtype?: string } | null | undefined} ent */
export function hasEntitySoundSlots(ent) {
  return entitySoundSlots(ent).length > 0;
}

// Every prop name that can hold a sound id, used by the exporter.
export const ENTITY_SOUND_PROP_KEYS = [
  'soundId', 'respawnSoundId',
  ...PLAYER_SLOTS, ...STOMPER_SLOTS, ...ENEMY_SLOTS, ...COLLECT_SLOTS, ...BOMB_SLOTS,
  ...OBSTACLE_SLOTS
].map(slot => (typeof slot === 'string' ? slot : slot.key));
