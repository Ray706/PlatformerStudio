// Pixel Frog trophy goal (PR34.25): pure helpers from pixel-frog-traps.js.tpl, plus wiring contracts.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');

const traps = stripModule(await read('export/templates/pixel-frog-traps.js.tpl'));
const T = new Function(traps + `
return {
  PF_TROPHY_SUBTYPE, PF_TROPHY_FPS, PF_TROPHY_PRESS_TILE_IDS, PF_TROPHY_IDLE_TILE_ID, PF_TROPHY_EXIT_DELAY,
  PF_CONFETTI_COUNT, PF_CONFETTI_LIFE, PF_CONFETTI_TILE_IDS, PF_PARTICLE_CAP,
  isPixelFrogTrophy, applyPixelFrogTrophyBox, pixelFrogTrophyDrawRect, pixelFrogTrophyFrameId,
  pixelFrogTrophyTopContact, pixelFrogTrophyTouchStarted, pixelFrogTrophyExitReady, pixelFrogTrophyCoversCell,
  pixelFrogReducedMotion, createPixelFrogConfettiBurst, trimPixelFrogParticles, stepPixelFrogTrophy,
};
`)();

const TS = 16;
const frame = name => name.split(':').pop();
const rng = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// Atlas: every trophy and confetti frame must exist.
const atlas = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-items.yaml');
const otherAtlas = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-other.yaml');
assert.equal(T.PF_TROPHY_PRESS_TILE_IDS.length, 8, 'End (Pressed) has 8 frames');
assert.equal(T.PF_CONFETTI_TILE_IDS.length, 6, 'confetti cycles 6 frames');
for (const id of [T.PF_TROPHY_IDLE_TILE_ID, ...T.PF_TROPHY_PRESS_TILE_IDS]) {
  assert.ok(atlas.includes('"' + id.slice(id.indexOf('pfpa:')) + '"'), 'items atlas has ' + id);
}
for (const id of T.PF_CONFETTI_TILE_IDS) {
  assert.ok(otherAtlas.includes('"' + id.slice(id.indexOf('pfpa:')) + '"'), 'other atlas has ' + id);
}

// Constants from Tasks.md PR34.25.
assert.equal(T.PF_CONFETTI_COUNT, 96);
assert.equal(T.PF_CONFETTI_LIFE, 5.5);
assert.equal(T.PF_PARTICLE_CAP, 180, 'named particle cap');

// Subtype and solid body: 2.125 x 2.75 tiles, bottom-aligned in its cell.
assert.equal(T.isPixelFrogTrophy({ subtype: 'pf_trophy' }), true);
assert.equal(T.isPixelFrogTrophy({ subtype: 'goal_flag' }), false, 'goal_flag is untouched');
const trophy = { subtype: 'pf_trophy', x: 10 * TS, y: 4 * TS, w: TS, h: TS };
T.applyPixelFrogTrophyBox(trophy, TS);
assert.equal(trophy.w, 2.125 * TS);
assert.equal(trophy.h, 2.75 * TS);
assert.equal(trophy.y + trophy.h, 4 * TS + TS, 'body bottom sits on the cell bottom');
const art = T.pixelFrogTrophyDrawRect(trophy, TS);
assert.equal(art.w, 4 * TS);
assert.equal(art.h, 4 * TS);
assert.equal(art.y + art.h, trophy.h, 'art bottom aligns with body bottom');

// Solid cells: the body covers exactly the cells it overlaps.
assert.equal(T.pixelFrogTrophyCoversCell(trophy, 10, 4, TS), true);
assert.equal(T.pixelFrogTrophyCoversCell(trophy, 11, 4, TS), true, 'body spans into the next column');
assert.equal(T.pixelFrogTrophyCoversCell(trophy, 12, 4, TS), true, 'body reaches 0.125 tile into column 12');
assert.equal(T.pixelFrogTrophyCoversCell(trophy, 13, 4, TS), false, 'body does not cover column 13');
assert.equal(T.pixelFrogTrophyCoversCell(trophy, 10, 7, TS), false, 'body does not reach below its cell row');

// Top-contact only: standing on the top edge counts, the side or a rising player does not.
const player = { x: trophy.x + 4, y: trophy.y - 16, w: 12, h: 16, vy: 0 };
assert.equal(T.pixelFrogTrophyTopContact(trophy, player, TS), true, 'standing on top');
assert.equal(T.pixelFrogTrophyTopContact(trophy, { ...player, vy: -200 }, TS), false, 'rising through the top does not count');
assert.equal(T.pixelFrogTrophyTopContact(trophy, { ...player, x: trophy.x - 40, y: trophy.y - 4 }, TS), false, 'side contact does not count');

// One-shot trigger: a touch starts once, and only leaving the top re-arms it.
const edge = {};
assert.equal(T.pixelFrogTrophyTouchStarted(edge, true), true, 'first touch fires');
assert.equal(T.pixelFrogTrophyTouchStarted(edge, true), false, 'staying on top does not re-fire');
assert.equal(T.pixelFrogTrophyTouchStarted(edge, false), false);
assert.equal(T.pixelFrogTrophyTouchStarted(edge, true), true, 'a new touch after leaving re-arms');

// Engine step: one burst per touch, End (Pressed) plays once, the exit waits, and input freezes.
function makeEngine(playerPos) {
  return {
    tileSize: TS,
    player: { ...playerPos, w: 12, h: 16, vy: 0 },
    particleEmitters: [],
    _pfTrophyFrozen: false,
  };
}
const engine = makeEngine({ x: trophy.x + 4, y: trophy.y - 16 });
const g = { ...trophy, subtype: 'pf_trophy' };
g.tileId = null;
T.stepPixelFrogTrophy(engine, g, 0);
assert.equal(engine.particleEmitters.length, 1, 'one burst on the first touch');
assert.equal(engine.particleEmitters[0].particles.length, T.PF_CONFETTI_COUNT, '96 pieces');
assert.equal(engine._pfTrophyFrozen, true, 'input freezes on touch');
assert.equal(g.tileId, T.PF_TROPHY_PRESS_TILE_IDS[0], 'End (Pressed) starts on touch');

// Overlapping frames do not spawn again.
for (let i = 0; i < 30; i++) T.stepPixelFrogTrophy(engine, g, 1 / 60);
assert.equal(engine.particleEmitters.length, 1, 'still one burst while standing on top');

// Press animation: 8 frames at 20 fps, then End (Idle).
assert.equal(g.tileId, T.PF_TROPHY_IDLE_TILE_ID, 'End (Pressed) ends back on End (Idle)');

// Exit waits PF_TROPHY_EXIT_DELAY seconds from the touch.
assert.equal(T.pixelFrogTrophyExitReady(g), false, 'no exit before the delay');
for (let i = 0; i < Math.ceil(T.PF_TROPHY_EXIT_DELAY * 60) + 2; i++) T.stepPixelFrogTrophy(engine, g, 1 / 60);
assert.equal(T.pixelFrogTrophyExitReady(g), true, 'exit ready after the delay');

// Confetti piece ranges, gravity and spin come from Tasks.md.
const burst = T.createPixelFrogConfettiBurst({ x: 100, y: 200, w: 12, h: 16 }, TS, rng(7));
for (const pt of burst.particles) {
  const above = (100 + 16 - pt.y) / TS; // from the player's top (y 200)
  assert.ok(pt.y <= 200 && pt.y >= 200 - 11.6 * TS - 1e-6, 'spawn height within 7.4-11.6 tiles');
  assert.ok(above >= 0);
  assert.ok(Math.abs(pt.x - 106) <= 11 * TS + 1e-6, 'horizontal spread within 11 tiles');
  assert.ok(pt.g >= 3.5 * TS - 1e-6 && pt.g <= 5.5 * TS + 1e-6, 'gravity 3.5-5.5 tiles/s^2');
  assert.ok(Math.abs(pt.spin) <= 4 + 1e-9, 'spin within +/-4 rad/s');
  assert.equal(pt.life, 5.5);
  assert.ok(T.PF_CONFETTI_TILE_IDS.includes(pt.tileId), 'piece uses a confetti frame');
}
assert.equal(new Set(burst.particles.map(pt => pt.tileId)).size, 6, 'all 6 confetti frames are used');

// Particle cap: oldest pieces go first, across emitters.
const emitters = [
  { particles: Array.from({ length: 150 }, (_, i) => ({ id: 'old' + i })) },
  { particles: Array.from({ length: 150 }, (_, i) => ({ id: 'new' + i })) },
];
T.trimPixelFrogParticles(emitters);
const total = emitters.reduce((n, em) => n + em.particles.length, 0);
assert.equal(total, T.PF_PARTICLE_CAP, 'cap holds');
assert.equal(emitters[0].particles[0].id, 'old120', 'oldest trimmed first');
assert.equal(emitters[1].particles.at(-1).id, 'new149', 'newest kept');

// Reduced motion: no confetti, and End (Pressed) holds its last frame.
const priorWindow = globalThis.window;
globalThis.window = { matchMedia: () => ({ matches: true }) };
try {
  assert.equal(T.pixelFrogReducedMotion(), true);
  const quiet = makeEngine({ x: trophy.x + 4, y: trophy.y - 16 });
  const gq = { ...trophy, subtype: 'pf_trophy' };
  T.stepPixelFrogTrophy(quiet, gq, 0);
  assert.equal(quiet.particleEmitters.length, 0, 'reduced motion: no confetti');
  assert.equal(quiet._pfTrophyFrozen, true, 'reduced motion still freezes input');
  for (let i = 0; i < 60 * 3; i++) T.stepPixelFrogTrophy(quiet, gq, 1 / 60);
  assert.equal(gq.tileId, T.PF_TROPHY_PRESS_TILE_IDS.at(-1), 'reduced motion holds the last End (Pressed) frame');
} finally {
  if (priorWindow === undefined) delete globalThis.window; else globalThis.window = priorWindow;
}
assert.equal(T.pixelFrogReducedMotion(), false, 'no window: reduced motion off');

// Wiring contracts (source text).
const collisions = await read('export/templates/engine-collisions.js.tpl');
assert.ok(collisions.includes('if (isPixelFrogTrophy(g)) {\n        if (!pixelFrogTrophyExitReady(g)) continue;'), 'exit waits for the delay');
assert.ok(collisions.includes('triggered = true;\n        g._pfTrophyExited = true;'), 'trophy exit triggers');
const save = collisions.indexOf("g.subtype === 'save_point' || g.props?.isCheckpoint");
assert.ok(save > collisions.indexOf('isPixelFrogTrophy(g)'), 'trophy gate runs before the checkpoint early exit');
const input = await read('export/templates/engine-input.js.tpl');
assert.ok(input.includes('if (this._pfTrophyFrozen) return false;'), 'isKeyDown honours the trophy freeze');
const player_ = await read('export/templates/engine-player.js.tpl');
assert.ok(player_.includes('pixelFrogTrophyCoversCell(t, tx, ty, this.tileSize)'), 'trophy solid in isSolid');
const level = await read('export/templates/engine-level.js.tpl');
assert.ok(level.includes('applyPixelFrogTrophyBox(base, this.tileSize)'), 'trophy box applied on load');
const renderer = await read('export/templates/renderer.js.tpl');
assert.ok(renderer.includes('if (pt.rot) {'), 'renderer spins confetti');
const engineTpl = await read('export/templates/engine.js.tpl');
assert.ok(engineTpl.includes('pt.vy += (pt.g ?? gravity) * dt;'), 'per-piece gravity');
const exporter = await read('export/exporter.js');
assert.ok(exporter.includes("if (e.subtype === 'pf_trophy') PF_TROPHY_EXPORT_TILE_IDS"), 'exporter emits trophy frames');
const panel = await read('editor/entities-panel.js');
assert.ok(panel.includes("subtype: 'pf_trophy'"), 'palette has the trophy');

console.log('pixel-frog-trophy: ok');
