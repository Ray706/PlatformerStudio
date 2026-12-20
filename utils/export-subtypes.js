/**
 * Entity subtypes whose behaviour the HTML runtime dispatches on by name, but
 * which the Lua and Rust exporters do not implement (PR61.2).
 *
 * The lists are checked against the sources by tests/export-subtype-support.mjs:
 * a name listed here must still be missing from the Lua export and still be
 * dispatched on in the HTML templates, so the list cannot silently go stale.
 *
 * Rust has partial player/entity handling; its warnings distinguish partial handlers
 * from static art while preserving the per-level diagnostics and Lua inventory.
 * Lua generically runs items and enemies, so only the names below are reported.
 */

import { rustSubtypeMessage, rustSubtypeSupport } from './rust-export-support.js';
import { enemySpawnSeedTile } from '../export/spawner-seeds.js';

export const LUA_UNSUPPORTED_SUBTYPES = Object.freeze([
  'bonus_door', 'invisible_paired_warp',
  'invisible_warp', 'locked_door',
  'npc_spawner', 'paired_door', 'pf_arrow', 'pf_arrow_right', 'pf_arrow_down', 'pf_arrow_left', 'pf_fan', 'pf_fire', 'pf_fire_right', 'pf_fire_down', 'pf_fire_left', 'pf_rock_head', 'pf_spike_head',
  'pf_spiked_ball', 'pf_trampoline', 'player_handheld', 'rr_saw',
  'rr_saw_b', 'rr_saw_b_loop', 'rr_saw_loop', 'rr_slime_fire', 'rr_slime_fire_b', 'rr_slime_fire_wall', 'rr_slime_fire_ceiling', 'rr_slime_fire_b_wall', 'rr_slime_fire_b_ceiling', 'sign_exit',
  'slime_fire', 'small_door',
  'stomper_flyer', 'stomper_walker'
]);

// Partial subtypes stay in both lists so export warnings retain their precise status.
// Doors/warps: PR61.3 level-flow remainder. Lever and custom controls pass control-parity.py (PR61.5).
// Stomper walker/flyer: star contact rules only; movement parity is not established.
// slime_fire: interaction/hazard cells only; its dedicated movement remains unported.
// PR61.4 completed kenney16_blocker and slime_block (enemy-family-trace.py and enemy-family-parity.py).
export const LUA_PARTIAL_SUBTYPES = Object.freeze(['locked_door', 'small_door', 'paired_door', 'invisible_paired_warp', 'bonus_door', 'sign_exit', 'invisible_warp', 'stomper_walker', 'stomper_flyer', 'slime_fire', 'pf_fan', 'enemy_spawner']);

export const LUA_UNSUPPORTED_SUBTYPE_PREFIXES = Object.freeze([
  'rr_fireball_', 'rr_bird_', 'rr_lava'
]);

// Per-family reasons, rather than a door-specific message attached to every partial subtype.
/** @type {Readonly<Record<string, string>>} */
const LUA_PARTIAL_REASONS = Object.freeze({
  locked_door: 'Level exit cutscenes and overworld return are not implemented.',
  small_door: 'Level exit cutscenes and overworld return are not implemented.',
  paired_door: 'Handheld and Kenney16 crouch/ladder entry guards are not implemented.',
  invisible_paired_warp: 'Warp transition presentation and complete level-flow parity need review.',
  bonus_door: 'Level exit cutscenes and overworld return are not implemented.',
  sign_exit: 'Level exit cutscenes and overworld return are not implemented.',
  invisible_warp: 'Level switching is implemented; cutscene deferral and overworld return are not.',
  stomper_walker: 'Star contact rules are implemented; dedicated movement parity is not established.',
  stomper_flyer: 'Star contact rules are implemented; dedicated movement parity is not established.',
  slime_fire: 'Interaction and hazard rules are implemented; dedicated movement is not.',
  pf_fan: 'Lift and push match the HTML engine; the wind puffs are not drawn.',
  enemy_spawner: 'Spawns walking enemies with the HTML seed tile; unresolved enemy types and named export warnings need review.'
});

// One diagnostic per subtype per level, used by preflight AND the packaged report.
// Keeping the code, support status and reason here makes those two views agree by construction.
export function collectExportSubtypeIssues(/** @type {any} */ mapData, /** @type {string} */ format) {
  if (!['lua', 'rust', 'wasm'].includes(format)) return [];
  const issues = [];
  for (const level of mapData?.project?.levels || []) {
    const seen = new Set();
    for (const entity of level.entities || []) {
      const subtype = entity?.subtype;
      if (typeof subtype !== 'string' || !subtype || seen.has(subtype)) continue;
      seen.add(subtype);
      const unresolvedEnemyType = entity.props?.unresolvedEnemyType ||
        (subtype === 'enemy_spawner' && entity.props?.enemyType &&
          !entity.props?.seedTileId &&
          !enemySpawnSeedTile(entity.props.enemyType, mapData.entityAnimations || level.entityAnimations || {}) ? entity.props.enemyType : null);
      if (format === 'lua' && unresolvedEnemyType) {
        issues.push({
          severity: 'warning',
          code: 'lua-spawner-enemy-type-unresolved',
          subtype,
          levelId: level.id,
          support: 'partial',
          message: 'Enemy spawner enemyType "' + String(unresolvedEnemyType) + '" has no resolved export animation seed; Lua will create the enemy without a seed tile.'
        });
      }
      if (format === 'lua' && !luaUnsupportedSubtype(subtype)) continue;
      const partial = format === 'lua' ? LUA_PARTIAL_SUBTYPES.includes(subtype) : rustSubtypeSupport(subtype) === 'partial';
      const message = format !== 'lua'
        ? rustSubtypeMessage(subtype)
        : partial
          ? 'Entity subtype ' + subtype + ' is partly implemented in the Lua export. ' + LUA_PARTIAL_REASONS[subtype]
          : 'Entity subtype ' + subtype + ' has no dedicated Lua handler; its HTML-specific behaviour is missing (generic behaviour or static art may remain).';
      issues.push({ severity: 'warning', code: format + '-subtype-unsupported', subtype,
        levelId: level.id, support: partial ? 'partial' : 'unsupported', message });
    }
  }
  return issues;
}

export function luaUnsupportedSubtype(/** @type {string} */ subtype) {
  if (!subtype) return false;
  if (LUA_UNSUPPORTED_SUBTYPES.includes(subtype)) return true;
  return LUA_UNSUPPORTED_SUBTYPE_PREFIXES.some(prefix => subtype.startsWith(prefix));
}
