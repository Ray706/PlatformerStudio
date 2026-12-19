/**
 * Runtime parity fixture contracts.
 *
 * These are intentionally small source-level contracts. They run during
 * export generation and catch accidental template regressions before a user
 * downloads a game. Full frame-by-frame fixtures can build on this table
 * without changing the exporter API.
 */

const HTML_FIXTURES = [
  {
    id: 'kenney-player-idle-controller',
    feature: 'Kenney player five-second idle pauses',
    sources: ['engine'],
    tokens: ['updateKenneyPlayerIdle(player, dt)', 'player._kenneyIdleTime +=',
      'const pauseDuration = 5;', 'const cycleDuration = pauseDuration + burstDuration;',
      'player._kenneyIdleFrame = turns > 0 && phase < 0.12 ? 1 : 2;',
      'this.updateKenneyPlayerIdle(p, dt);']
  },
  {
    id: 'kenney-player-idle-renderer',
    feature: 'simulation-selected Kenney idle frames',
    sources: ['renderer'],
    tokens: ['Player poses are already selected by', 'idle-right-[12]', 'return tileId;']
  },
  {
    id: 'physics-slopes-circles',
    feature: 'slopes and circles',
    sources: ['physics'],
    tokens: ['slope_up', "shape === 'circle'", 'obbOverlap']
  },
  {
    id: 'switch-blocks',
    feature: 'switch blocks',
    sources: ['engine', 'renderer'],
    tokens: ['switch_block_', 'switch_', 'isSolid']
  },
  {
    id: 'ladder-bombs',
    feature: 'ladders and bombs',
    sources: ['engine', 'renderer'],
    tokens: ['yellow_block_ladder', 'this.bombs', 'ladder_middle']
  },
  {
    id: 'parallax-animations',
    feature: 'parallax and animations',
    sources: ['renderer'],
    tokens: ['scrollSpeedX', '_tileAnimations', 'infiniteTiling']
  },
  {
    id: 'wrap-portals',
    feature: 'wrap portals',
    sources: ['engine', 'renderer'],
    tokens: ['checkWraps', 'wrapEntities', '_lastWrapId']
  },
  {
    id: 'overworld-runtime',
    feature: 'overworld transitions',
    sources: ['engine', 'renderer'],
    tokens: ['overworldState', 'renderOverworld', 'overworldTransition', 'resolveOverworldProgress', 'refreshOverworldProgress']
  },
  {
    id: 'narrative-timers',
    feature: 'narrative timers',
    sources: ['narrative'],
    tokens: ["node.type === 'timer'", 'setTimeout']
  },
  {
    id: 'stomper-collectibles',
    feature: 'Stomper gem physics and HUD totals',
    sources: ['engine'],
    tokens: ['item.isPhysicsDrop === true', 'levelGemTotal', 'gemsCollected', 'stomper_gem']
  },
  {
    id: 'stomper-animations-and-fx',
    feature: 'entity animation and generic FX playback',
    sources: ['engine', 'renderer'],
    tokens: ['Stomper_Object_gems_gem', 'getEntityFxBinding', 'spawnEntityFx', 'updateEntityFx', 'drawFxInstances']
  },
  {
    id: 'stomper-obstacles',
    feature: 'Stomper spike block and shooter',
    sources: ['engine', 'renderer'],
    tokens: ['_spikesOut', '_spikeDirection', 'stomper_spike_block_', 'stomper_spikes_', 'spikeDirection', 'Stomper_Terrain_spikes_out', '_mouthOpenTimer', 'stomper_projectile', 'Stomper_Object_shooting_shoot', 'stomper_shooting_block_', 'projectileDirection', 'getStomperFireDirection', 'direction.x < 0', 'assignedLayerIsVisible', 'collisionHitbox = e.subtype']
  },
  {
    id: 'project-hud-settings',
    feature: 'Project HUD visibility and health/lives separation',
    sources: ['engine', 'renderer'],
    tokens: ['hudConfig.showLives', 'hudConfig.showHearts', 'hudConfig.showCoins', 'hudConfig.showGems', 'hudConfig.showLevelNumber', 'hudConfig.trackTime', 'hudConfig.showPowerup', 'hudLayoutPositions', 'levelElapsedSeconds', 'livesSprite', 'maxHealth', 'health: this.health']
  }
];

const LUA_FIXTURES = [
  {
    id: 'lua-physics-shapes',
    feature: 'Lua slopes and circles',
    sources: ['physics'],
    tokens: ["flags.shape == 'slope_up'", "flags.shape == 'circle'", 'EPSILON']
  },
  {
    id: 'lua-parallax-tiling',
    feature: 'Lua parallax and tiling',
    sources: ['map'],
    tokens: ['scrollSpeedX', 'infiniteTiling', 'tileQuads']
  },
  {
    id: 'lua-enemy-variants',
    feature: 'Lua enemy behavior variants',
    sources: ['entities'],
    tokens: ['math.sin', 'fish', 'ladybug']
  },
  {
    id: 'lua-stomper-fx',
    feature: 'Lua Stomper animation and FX parity',
    sources: ['map', 'entities'],
    tokens: ['fxAnimations', 'entityFxDefaults', 'spawnFx', 'drawFx', 'isPhysicsDrop', 'coinDelta', '% #fx.frames']
  },
  {
    id: 'lua-stomper-obstacles',
    feature: 'Lua Stomper spikes, shooter, and gem HUD',
    sources: ['entities'],
    tokens: ['spikesOut', 'stomper_spike_block_', 'stomper_spikes_', 'spikeHit', 'spikeDirection', 'stomper_projectile', 'gemsTotal', 'stomper_gem', 'stomper_shooting_block_up', 'projectileDirection', 'direction.y']
  }
];

function checkFixture(fixture, sources, severity) {
  const missing = [];
  const combined = fixture.sources.map(name => sources[name] || '').join('\n');
  for (const token of fixture.tokens) {
    if (!combined.includes(token)) missing.push(token);
  }
  return missing.length
    ? { severity, fixture: fixture.id, feature: fixture.feature, missing }
    : null;
}

export function validateRuntimeFixtures({ format = 'html', sources = {}, fxAnimations, entityAnimations, sprites } = /** @type {any} */ ({})) {
  const fixtures = format === 'lua' ? LUA_FIXTURES : HTML_FIXTURES;
  const severity = format === 'lua' ? 'warning' : 'error';
  const issues = fixtures.map(fixture => checkFixture(fixture, sources, severity)).filter(Boolean);

  if (fxAnimations) {
    const requiredFx = [
      'stomper.hit', 'stomper.jump-dust', 'stomper.land-dust',
      'stomper.stomp-dust', 'stomper.walk-dust', 'stomper.gem-collect',
      'collect.other', 'collect.coin-gold', 'collect.coin-silver', 'collect.coin-bronze'
    ];
    for (const id of requiredFx) {
      const animation = fxAnimations[id];
      if (!Array.isArray(animation?.frames) || !animation.frames.length || !(Number(animation.fps) > 0)) {
        issues.push({ severity, fixture: `fx-animation:${id}`, feature: 'FX asset sequence', missing: ['valid frames and positive fps'] });
      }
    }
  }

  if (entityAnimations) {
    /** @type {Array<[string, string, number]>} */
    const requiredEntityAnimations = [
      ['Stomper_Object_gems_gem', 'spin', 6],
      ['Stomper_Object_star_zaphire', 'spin', 4],
      ['Stomper_Object_shooting_shooting-head', 'idle', 1],
      ['Stomper_Object_shooting_shooting-head', 'open', 1],
      ['Stomper_Object_shooting_shoot', 'fly', 3]
    ];
    for (const [parent, state, minFrames] of requiredEntityAnimations) {
      const frames = entityAnimations[parent]?.[state];
      if (!Array.isArray(frames) || frames.length < minFrames || frames.some(frame => !frame)) {
        issues.push({ severity, fixture: `entity-animation:${parent}:${state}`, feature: 'Stomper entity frames', missing: [`${minFrames} contiguous frames`] });
      }
    }
  }

  if (sprites) {
    const tileById = new Map((sprites || []).flatMap(sprite => (sprite.tiles || []).map(tile => [tile.id, tile])));
    const sequences = [
      ...Object.entries(fxAnimations || {}).map(([id, animation]) => [`fx:${id}`, animation.frames || []]),
      ...Object.entries(entityAnimations || {}).flatMap(([parent, states]) =>
        Object.entries(states || {}).map(([state, frames]) => [`entity:${parent}:${state}`, frames || []]))
    ];
    for (const [id, frames] of sequences) {
      const tiles = frames.map(frame => tileById.get(typeof frame === 'object' ? frame.id : frame));
      if (tiles.some(tile => !tile)) {
        issues.push({ severity, fixture: `sequence-tile:${id}`, feature: 'animation atlas inputs', missing: ['one or more frame tile IDs'] });
        continue;
      }
      if (tiles.some(tile => !(Number(tile.sw) > 0) || !(Number(tile.sh) > 0)) ||
          tiles.some(tile => tile.sw !== tiles[0].sw || tile.sh !== tiles[0].sh)) {
        issues.push({ severity, fixture: `sequence-size:${id}`, feature: 'animation frame dimensions', missing: ['positive equal-sized source rectangles'] });
      }
    }
  }

  return {
    format,
    issues,
    errors: issues.filter(issue => issue.severity === 'error'),
    warnings: issues.filter(issue => issue.severity === 'warning'),
    ok: !issues.some(issue => issue.severity === 'error')
  };
}

export function formatRuntimeFixtureIssues(result) {
  if (!result?.issues?.length) return 'Runtime fixture contracts passed.';
  return result.issues.map(issue =>
    `${issue.severity.toUpperCase()}: ${issue.feature} (${issue.fixture}) missing ${issue.missing.join(', ')}`
  ).join('\n');
}
