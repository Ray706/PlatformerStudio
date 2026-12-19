// PR61.1: the Lua player reads walkSpeed, jumpForce and gravityScale from characterConfigs
// (matching engine-player.js.tpl), not hard-coded constants. Checks generated source text only;
// Lua runtime behaviour is verified in headless LÖVE, which this test does not run.
import { readFileSync } from 'node:fs';
import { buildLuaEntities } from '../export/lua-entities.js';

const fail = [];
const check = (ok, message) => { if (!ok) fail.push(message); };

const lua = buildLuaEntities({
  characterConfigs: { pf_frog: { walkSpeed: 150, jumpForce: -300, gravityScale: 1 } },
  entityAnimations: { pf_bunny: { idle: [] } },
  enemyBehaviors: { slime_normal: { speed: 2 } }
});

// Config tables and the prefix list are emitted from the map data.
check(/local CHARACTER_CONFIGS = \{/.test(lua), 'CHARACTER_CONFIGS table missing');
check(lua.includes('"pf_frog"') || lua.includes('pf_frog='), 'pf_frog config not emitted');
check(/local CHARACTER_PREFIXES = \{[^}]*pf_bunny/.test(lua), 'entityAnimations key pf_bunny not in CHARACTER_PREFIXES');
check(/local CHARACTER_PREFIXES = \{[^}]*slime_normal/.test(lua), 'enemyBehaviors key slime_normal not in CHARACTER_PREFIXES');

// The hard-coded speed and jump constants are gone.
check(!/local SPEED\s*=/.test(lua), 'local SPEED constant still present');
check(!/local JUMP_FORCE\s*=/.test(lua), 'local JUMP_FORCE constant still present');
check(!/\bSPEED\b/.test(lua), 'SPEED still referenced');
check(!/\bJUMP_FORCE\b/.test(lua), 'JUMP_FORCE still referenced');

// Walk, jump and gravity read the resolved config.
check(lua.includes('cfg.walkSpeed'), 'walk does not read cfg.walkSpeed');
check(lua.includes('cfg.jumpForce'), 'jump does not read cfg.jumpForce');
check(lua.includes('cfg.gravityScale'), 'gravity does not read cfg.gravityScale');

// JS defaults (engine-player.js.tpl line 23) are the fallback.
check(lua.includes('configNumber(cfg.walkSpeed, 200)'), 'walkSpeed fallback is not 200');
check(lua.includes('configNumber(cfg.jumpForce, -420)'), 'jumpForce fallback is not -420');
check(lua.includes('configNumber(cfg.gravityScale, 1)'), 'gravityScale fallback is not 1');

// Lookup mirrors _getEntityPrefix: longest underscore prefix, zero or missing values fall back.
check(lua.includes('for i = #parts, 1, -1 do'), 'prefix lookup is not longest-first');

// Player is given its config on load and update uses it.
check(lua.includes('player._cfg = characterConfig(player)'), 'player._cfg not set in Entities.load');
check(lua.includes('local cfg = pl._cfg or characterConfig(pl)'), 'update does not resolve the player config');

// The real export path passes the keys through: exporter.js spreads mapData into luaMapData.
const exporter = readFileSync('export/exporter.js', 'utf8');
check(/const luaMapData = \{\s*\.\.\.mapData,/.test(exporter), 'exporter luaMapData no longer spreads mapData, so characterConfigs may not reach Lua');

if (fail.length) {
  console.error('lua-player-config: FAIL');
  for (const f of fail) console.error('  - ' + f);
  process.exit(1);
}
console.log('lua-player-config: ok');
