// PR66.1a: the first-frame tile of each enemy spawner's enemy, chosen at export.
// A spawned enemy has no tileId, so engine.js.tpl resolves it from its subtype alone:
// a direct entityAnimations entry, then the legacy map, then subtypeMap. The seed is that
// resolution's walk frame 0, which is what the HTML engine draws at animation time 0.
// Lua cannot run that lookup, so each enemy_spawner row carries the result as props.seedTileId.
// Keep LEGACY_PREFIX and SUBTYPE_PREFIX equal to the maps in engine.js.tpl (the fixture enemy-spawner-seed checks one entry of each).

const LEGACY_PREFIX = Object.freeze({
  goomba: 'slime_normal', koopa: 'snail', spiny: 'slime_spike', fly: 'fly',
  piranha: 'barnacle',
  player_beige: 'character_beige', player_green: 'character_green',
  player_pink: 'character_pink', player_purple: 'character_purple', player_yellow: 'character_yellow',
  player_handheld: 'HandheldPlayer', player_stomper: 'Stomper_Player'
});

const SUBTYPE_PREFIX = Object.freeze({
  worm_normal: 'worm_normal', worm_ring: 'worm_ring', mouse: 'mouse',
  snail: 'snail', snail_wall: 'snail', snail_ceiling: 'snail',
  slime_wall: 'slime_normal', slime_ceiling: 'slime_normal',
  slime_fire: 'slime_fire', slime_spike: 'slime_spike', slime_block: 'slime_block',
  ladybug: 'ladybug', clyde: 'clyde', bee: 'bee', fly: 'fly',
  stomper_gem: 'Stomper_Object_gems_gem', stomper_sapphire: 'Stomper_Object_star_zaphire',
  stomper_shooting_block: 'Stomper_Object_shooting_shooting-head',
  stomper_projectile: 'Stomper_Object_shooting_shoot'
});

// The animation prefix a subtype-only enemy resolves to, or null (engine.js.tpl resolveEntityTileId).
export function enemySpawnPrefix(subtype, entityAnimations) {
  if (!subtype) return null;
  if (entityAnimations[subtype]) return subtype;
  const legacy = LEGACY_PREFIX[subtype];
  if (legacy && entityAnimations[legacy]) return legacy;
  const mapped = SUBTYPE_PREFIX[subtype];
  return mapped || null;
}

// A spawned enemy starts in 'walk'. The fallbacks mirror engine.js.tpl resolveEntityTileId exactly:
// walk, else idle, else the first key; an empty list resolves to no tile.
function firstFrame(config) {
  let state = 'walk';
  if (!config[state]) state = 'idle';
  if (!config[state]) state = Object.keys(config)[0];
  const frames = config[state] || [];
  return frames.length ? frames[0] : null;
}

// The seed tile for an enemy subtype, or null when no animation resolves.
export function enemySpawnSeedTile(subtype, entityAnimations = {}) {
  const prefix = enemySpawnPrefix(subtype, entityAnimations);
  const config = prefix ? entityAnimations[prefix] : null;
  return config ? firstFrame(config) : null;
}

// Entity rows with props.seedTileId set on each enemy_spawner whose enemy resolves. Other rows pass through unchanged.
export function withEnemySpawnerSeeds(entities = [], entityAnimations = {}) {
  return entities.map(entity => {
    if (entity?.subtype !== 'enemy_spawner') return entity;
    // No enemyType means the engine spawns a subtype-less enemy with no tile, so no seed is written.
    const enemyType = entity.props?.enemyType;
    const seed = enemySpawnSeedTile(enemyType, entityAnimations || {});
    if (seed) return { ...entity, props: { ...(entity.props || {}), seedTileId: seed } };
    return enemyType ? { ...entity, props: { ...(entity.props || {}), unresolvedEnemyType: enemyType } } : entity;
  });
}
