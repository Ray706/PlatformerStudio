import { buildLuaEntities } from '../export/lua-entities.js';
import { buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { readFile, writeFile } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath } from 'node:url';

// PR30.7 cross-runtime parity (HTML side). Usage: node tests/stomper-parity-html.mjs <luaOutDir> <scenario>
// Writes map.lua/entities.lua/physics.lua into <luaOutDir> from the SAME map description used below,
// then prints the HTML engine's per-frame player trace as JSON.
const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const compileTemplate = async (relative, exportName, args = [], values = []) => {
  const hazards = (await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-hazards.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-platforms.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-surfaces.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-traps.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-saws.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-fruit.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-boxes.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-heads.js.tpl')) + '\n' + (await read('export/templates/engine-rules.js.tpl') + '\n' + await read('export/templates/recording.js.tpl')) + '\n';
  const engineMixins = (await read('export/templates/engine-input.js.tpl')) + '\n' + (await read('export/templates/engine-director.js.tpl')) + '\n' + (await read('export/templates/engine-overworld.js.tpl')) + '\n' + (await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n';
  const source = (hazards + engineMixins + await read(relative))
    .replace(/^import .*;[ \t]*$/gm, '')
    .replace(/^\s*export\s+/gm, '');
  return new Function(...args, source + '\nreturn ' + exportName + ';')(...values);
};
const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const PhysicsCore = await compileTemplate('export/templates/physics-core.js.tpl', 'PhysicsCore');
const Engine = await compileTemplate('export/templates/engine.js.tpl', 'Engine', ['PhysicsCore'], [PhysicsCore]);

// Shared map: 12x14 cells, solid floor on tile row 12 (y 192..208), player spawn at (64, 30). Tall enough that a jump peak stays inside the level.
const W = 12, H = 14, TS = 16;
const data = Array.from({ length: H }, () => Array(W).fill(null));
for (let x = 0; x < W; x++) data[12][x] = 'G';
const SCALE = TS / 32;
const md = { tileSize: TS, width: W, height: H, layers: [{ name: 'bg', visible: true, type: 'tile', data }],
  tileFlags: { G: { solid: true } }, atlas: { files: [], mapping: {} }, sprites: [], project: {},
  // Entity positions are in cells for buildLuaEntities: x 4 and y 30/16 are pixels 64 and 30.
  entities: [{ id: 'sp', type: 'spawnpoint', subtype: 'player_stomper', x: 4, y: 30 / TS, props: {} }],
  entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}, bgColor: '#000000', editorZoom: 1 };
const outDir = process.argv[2];
if (outDir) {
  await writeFile(outDir + '/entities.lua', buildLuaEntities(md));
  await writeFile(outDir + '/map.lua', buildLuaMap(md));
  await writeFile(outDir + '/physics.lua', buildLuaPhysics());
}

// Scenarios: a list of per-frame held inputs. The Python driver reads them from this script's output, so they are defined once.
const SCENARIOS = {
  fall: Array.from({ length: 90 }, () => ({})),
  stomp: [{}, {}, { down: true }, ...Array.from({ length: 120 }, () => ({}))],
  // Walk right, jump up, come back down onto the floor.
  // Double-tap right on the floor starts a dash; it runs out and the player keeps walking.
  dash: [...Array.from({ length: 120 }, () => ({})), { right: true }, ...Array.from({ length: 4 }, () => ({})), { right: true }, ...Array.from({ length: 20 }, () => ({ right: true })), ...Array.from({ length: 60 }, () => ({}))],
  // Duck on the floor until the charge completes (0.55 s), then jump to launch the charged blast.
  blast: [...Array.from({ length: 120 }, () => ({})), ...Array.from({ length: 40 }, () => ({ down: true })), { down: true, jump: true }, ...Array.from({ length: 80 }, () => ({}))],
  jump_walk: [{ right: true }, ...Array.from({ length: 20 }, () => ({ right: true })), { right: true, jump: true }, ...Array.from({ length: 30 }, () => ({ right: true })), ...Array.from({ length: 80 }, () => ({}))],
  // Walk right into a solid stomper crate on the floor; the crate stops the player at its left face.
  crate: [...Array.from({ length: 60 }, () => ({})), ...Array.from({ length: 60 }, () => ({ right: true }))]
};
// Pickup and shot fixtures: the world (items, enemies, projectiles) updates each frame after the player.
const pickupInputs = [...Array.from({ length: 10 }, () => ({})), ...Array.from({ length: 40 }, () => ({ right: true })), ...Array.from({ length: 30 }, () => ({}))];
SCENARIOS.hud = pickupInputs;
SCENARIOS.shot = Array.from({ length: 80 }, () => ({}));
const worldSetup = {
  crate: { items: [], enemies: [], obstacles: [
    { type: 'obstacle', subtype: 'stomper_crate', x: 128, y: 176, w: TS, h: TS, alive: true, destroyed: false, props: { gemsSpawn: 0 }, tileId: 'crate' },
  ] },
  hud: { items: [
    { type: 'item', subtype: 'coin', x: 128, y: 176, w: TS, h: TS, props: { score: 100 }, tileId: 'coin' },
    { type: 'item', subtype: 'stomper_gem', x: 120, y: 176, w: TS, h: TS, props: { score: 200 }, tileId: 'gem' },
  ], enemies: [] },
  shot: { items: [], enemies: [
    { type: 'enemy', subtype: 'stomper_projectile', x: 96, y: 112, w: TS, h: TS, vx: -120 * SCALE, vy: 0, alive: true, props: { pattern: 'static' }, tileId: 'shot', direction: -1, projectileDirection: { x: -1, y: 0 }, grounded: false, timer: 0, animTimer: 0 },
  ] },
};
const scenario = process.argv[3] || 'fall';
const inputs = SCENARIOS[scenario];

const engine = Object.create(Engine.prototype);
Object.assign(engine, {
  tileSize: TS, editorZoom: 1, referenceTileSize: TS, renderScale: 1,
  physicsScale: SCALE, levelRotation: 0, gravity: 800 * SCALE, gravityDirection: { x: 0, y: 800 * SCALE },
  project: { hudConfig: {} }, characterConfigs: { default: { walkSpeed: 200, jumpForce: -420, resistance: 0.7, gravityScale: 1 } },
  entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}, fxInstances: [], particleEmitters: [],
  items: [], enemies: [], turnZones: [], obstacles: [], goalposts: [], npcs: [], decorations: [],
  inventory: {}, score: 0, coins: 0, lives: 3, health: 3, maxHealth: 3, flags: {}, gameState: 'playing',
  audio: { play() {} }, renderer: {}, updateUI() {}, spawnEntityFx() {}, spawnPixelFrogFruitPop() {}, playCollect() {}, spawnParticles() {},
  tileFlags: { G: { solid: true } },
  map: { width: W, height: H, layers: md.layers, entities: [], narrativeNodes: [] },
});
const held = {};
engine.isKeyDown = key => !!held[key];
if (worldSetup[scenario]) {
  engine.items = worldSetup[scenario].items.map(i => ({ ...i, tileId: i.tileId }));
  engine.enemies = worldSetup[scenario].enemies.map(e => ({ ...e }));
  engine.obstacles = (worldSetup[scenario].obstacles || []).map(o => ({ ...o }));
}
engine.player = { subtype: 'player_stomper', x: 64, y: 30, w: TS * 0.8, h: TS * 0.9, vx: 0, vy: 0, grounded: false, facing: 1, animTimer: 0, invincible: 0 };
const trace = [];
for (const frame of inputs) {
  Object.keys(held).forEach(k => delete held[k]);
  Object.assign(held, frame);
  engine.updatePlayer(1 / 60);
  if (worldSetup[scenario]) {
    engine.updateEnemies(1 / 60);
    engine.updateItems(1 / 60);
    engine.checkItemCollisions();
    engine.checkPlayerEnemyCollisions();
  }
  const p = engine.player;
  const shot = engine.enemies.find(e => e.subtype === 'stomper_projectile');
  trace.push({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, grounded: !!p.grounded, mode: p._stomperMode || 'normal',
    score: engine.score, coins: engine.coins, gems: Number(engine.inventory.stomper_gem) || 0, lives: engine.lives, health: engine.health, invincible: +(p.invincible || 0).toFixed(4),
    shotX: shot ? shot.x : null, shotAlive: shot ? !!shot.alive : null });
}
console.log(JSON.stringify({ scenario, inputs, trace, world: worldSetup[scenario] ? worldSetup[scenario].items.concat(worldSetup[scenario].enemies, worldSetup[scenario].obstacles || []).map(e => ({ type: e.type, subtype: e.subtype, x: e.x, y: e.y, w: e.w, h: e.h, vx: e.vx || 0, vy: e.vy || 0, props: e.props || {} })) : [] }));
