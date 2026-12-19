// Lua export contract for Pixel Frog save point and trophy (PR34.24 / PR34.25).
// Checks the generated entities.lua: constants, frame lists, trophy body, confetti and freeze wiring.
import assert from 'node:assert/strict';
import { buildLuaEntities } from '../export/lua-entities.js';
import { pruneEmptyLayers } from '../utils/layer-pruning.js';

const level = {
  id: 'goal-level', name: 'Goal', width: 8, height: 4, tileSize: 16,
  bgColor: '#123456', narrativeNodes: [],
  entities: [
    { id: 'save-1', type: 'goalpost', subtype: 'pf_save_point', x: 2, y: 2, tileId: 'pixel-frog-pixel-adventure-items:pfpa:items-checkpoints-checkpoint-checkpoint-no-flag:frame-01', props: { isCheckpoint: true } },
    { id: 'trophy-1', type: 'goalpost', subtype: 'pf_trophy', x: 5, y: 2, tileId: 'pixel-frog-pixel-adventure-items:pfpa:items-checkpoints-end-end-idle:frame-01', props: {} }
  ],
  layers: [
    { id: 'ground', name: 'Ground', type: 'tile', visible: true, data: [['tile', null], [null, null]] }
  ]
};
const input = {
  ...level, project: { name: 'Goal', levels: [level], recordings: [] },
  atlas: { files: ['atlas_0.png'], mapping: { tile: { ax: 0, ay: 0, aw: 16, ah: 16, atlasIndex: 0 } }, atlasWidth: 16, atlasHeight: 16 }
};
const { mapData } = pruneEmptyLayers(input);
const lua = buildLuaEntities(mapData);

// Frame lists: save point 26 out + 10 idle, trophy 8 press, 6 confetti frames.
// Frame names are built with string.format, so check the patterns and the loop bounds.
for (const pattern of ['flag-out-64x64:frame-%02d', 'flag-idle-64x64:frame-%02d', 'end-end-pressed-64x64:frame-%02d', 'other-confetti-16x16:frame-%02d']) {
  assert(lua.includes(pattern), 'missing frame pattern ' + pattern);
}
for (const bound of ['for i = 1, 26 do', 'for i = 1, 10 do', 'for i = 1, 8 do', 'for i = 1, 6 do']) {
  assert(lua.includes(bound), 'missing frame loop ' + bound);
}
assert(lua.includes('local PF_GOAL_FPS = 20'));
assert(lua.includes('local PF_GOAL_DRAW_TILES = 4'));
assert(/PF_TROPHY_BODY_W, PF_TROPHY_BODY_H = 2\.125, 2\.75/.test(lua), 'trophy body size');
assert(/PF_TROPHY_EXIT_DELAY\s*=\s*2\.5/.test(lua), 'exit delay');
assert(/PF_CONFETTI_COUNT,\s*PF_CONFETTI_LIFE\s*=\s*96,\s*5\.5/.test(lua), 'confetti count and life');
assert(/PF_CONFETTI_ABOVE\s*=\s*\{7\.4, 11\.6\}/.test(lua), 'confetti height band');
assert(/PF_CONFETTI_SPREAD\s*=\s*11/.test(lua), 'confetti spread');
assert(/PF_CONFETTI_GRAVITY\s*=\s*\{3\.5, 5\.5\}/.test(lua), 'confetti gravity band');
assert(/PF_PARTICLE_CAP\s*=\s*180/.test(lua), 'shared particle cap');

// Entity dispatch: init sizes the trophy body, update and draw branch per subtype.
assert(lua.includes("e.type == 'goalpost' and e.subtype == 'pf_trophy' then e.w = PF_TROPHY_BODY_W * ts"));
assert(lua.includes("updatePixelFrogSavePoint(e, dt, pl)"));
assert(lua.includes("updatePixelFrogTrophy(e, dt, pl)"));
assert(lua.includes("drawPixelFrogGoal(e)"));

// Trophy input freeze and checkpoint respawn wiring.
assert(lua.includes('if Entities.trophyFrozen then left, right, jump, down, action = false, false, false, false, false end'));
assert(lua.includes('if Entities.spawnPoint then pl.x=Entities.spawnPoint.x'));

// Confetti falls y-down with per-piece gravity and spin.
assert(lua.includes('fx.fall.vy = fx.fall.vy + fx.fall.g * dt'));
assert(lua.includes('fx.y = fx.y + fx.fall.vy * dt'));
assert(lua.includes('if fx.rot then'));
console.log('pixel-frog-goal-lua: ok');
