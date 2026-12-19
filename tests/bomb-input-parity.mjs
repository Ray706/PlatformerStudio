// PR61.5 bomb input parity: runs the JS player bomb rules (engine-collisions.js.tpl checkObstacleCollisions
// with engine.js.tpl placeBomb) over tests/bomb-input-fixtures/*.json and prints the per-frame trace for
// tests/bomb-input-parity.py, which compares it with the generated Lua (Entities.updatePlayerBombs).
// CLI: node tests/bomb-input-parity.mjs <fixture.json> -> { trace }; no argument = self-check of every fixture.
import { readFile, readdir } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileTemplate, fixtureMap, expandInputs } from './state-fixtures/runner.mjs';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');

// Same sprite choice as renderer.js.tpl's bomb draw (the frame flips every 10 renders).
function bombTile(b, frame) {
  const active = Math.floor(frame / 10) % 2 === 0;
  if (b.spriteSet === 'kenney16') return active ? 'bomb-red' : 'bomb-yellow';
  return active ? 'bomb' : 'bomb_active';
}

export async function runBombInput(fx) {
  const PhysicsCore = await compileTemplate('export/templates/physics-core.js.tpl', 'PhysicsCore');
  const Engine = await compileTemplate('export/templates/engine.js.tpl', 'Engine', ['PhysicsCore'], [PhysicsCore]);
  const { TS, W, H, md } = fixtureMap(fx);
  const SCALE = TS / 32;
  const spawn = fx.entities.find(e => e.type === 'spawnpoint' && String(e.subtype).startsWith('player'));
  const engine = Object.create(Engine.prototype);
  engine.markLevelCleared = () => {};
  engine.switchLevel = () => {};
  engine.enterOverworld = () => {};
  engine.playLevelCutscene = () => {};
  const held = {};
  const plays = [];
  Object.assign(engine, {
    tileSize: TS, editorZoom: 1, referenceTileSize: TS, renderScale: 1, recording: { mode: 'off' }, camera: { x: 0, y: 0 },
    VW: 320, VH: 240, physicsScale: SCALE, levelRotation: 0, gravity: 800 * SCALE, gravityDirection: { x: 0, y: 800 * SCALE },
    project: { hudConfig: {}, levels: [{ id: 'fixture' }] }, activeLevelId: 'fixture', clearedLevelIds: new Set(), characterConfigs: fx.characterConfigs || {},
    entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}, fxInstances: [], particleEmitters: [],
    items: [], goalposts: [], npcs: [], decorations: [], turnZones: [], obstacles: [], bombs: [], enemies: [],
    bombSounds: {}, inventory: {}, score: 0, coins: 0, lives: 3, health: 3, maxHealth: 3, flags: {}, gameState: 'playing',
    audio: { play: id => plays.push(id) }, renderer: {}, updateUI() {}, spawnEntityFx() {}, spawnPixelFrogFruitPop() {}, playCollect() {}, spawnParticles() {}, playSlot() {}, releaseBlockEntity() {},
    tileFlags: md.tileFlags,
    map: { width: W, height: H, layers: md.layers, entities: fx.entities, narrativeNodes: [] },
  });
  engine.isKeyDown = key => !!held[key];
  engine.items = (fx.entities || []).filter(e => e.type === 'item').map(e => ({
    subtype: e.subtype, x: e.x * TS, y: e.y * TS, w: TS, h: TS, props: e.props || {}, collected: false, isPopping: false
  }));
  // Fixture bombs (pixel x/y) start live, with the default 3 s fuse, as Entities.placeBomb does in Lua.
  for (const b of fx.bombs || []) engine.bombs.push({ x: b.x, y: b.y, w: TS / 2, h: TS / 2, timer: 3.0, explodeSoundId: null });
  engine.player = { subtype: spawn.subtype, x: spawn.x * TS, y: spawn.y * TS, w: TS * 0.8, h: TS * 0.9, vx: 0, vy: 0, grounded: false, facing: 1, animTimer: 0, invincible: 100000 };
  const dt = 1 / 60;
  const trace = [];
  for (const frame of expandInputs(fx)) {
    Object.keys(held).forEach(k => delete held[k]);
    Object.assign(held, frame);
    plays.length = 0;
    engine.updatePlayer(dt);
    engine.checkItemCollisions();
    engine.checkObstacleCollisions();
    engine.updateBombs(dt);
    const p = engine.player;
    const renderFrame = trace.length + 1;
    trace.push({ x: p.x, y: p.y, vy: p.vy, grounded: !!p.grounded, bombs: engine.bombs.length,
      k16: engine.bombs.filter(b => b.spriteSet === 'kenney16').length, k16left: engine.inventory.kenney16_bomb || 0,
      sounds: plays.filter(s => !s.startsWith('collect_')), tiles: engine.bombs.map(b => bombTile(b, renderFrame)) });
  }
  return { trace, bombs: engine.bombs.map(b => ({ x: b.x, y: b.y, timer: b.timer })) };
}

if (process.argv[1] && import.meta.url === 'file://' + pathModule.resolve(process.argv[1])) {
  if (process.argv[2]?.endsWith('.json')) {
    console.log(JSON.stringify(await runBombInput(JSON.parse(await readFile(process.argv[2], 'utf8')))));
  } else {
    const dir = pathModule.join(root, 'tests/bomb-input-fixtures');
    let fails = 0, n = 0;
    for (const name of (await readdir(dir)).filter(f => f.endsWith('.json')).sort()) {
      n++;
      const r = await runBombInput(JSON.parse(await readFile(pathModule.join(dir, name), 'utf8')));
      const fx = JSON.parse(await readFile(pathModule.join(dir, name), 'utf8'));
      const live = (fx.bombs?.length || 0) > 0 || r.trace.some(t => t.bombs > 0);
      if (!live) { fails++; console.log('FAIL ' + name + ' (no bomb was placed or given)'); }
    }
    console.log('bomb-input-parity: ' + n + ' fixtures, ' + fails + ' failing');
    if (fails) process.exit(1);
  }
}
