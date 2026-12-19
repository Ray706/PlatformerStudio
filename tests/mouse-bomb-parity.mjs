// PR61.5 mouse bomb parity: runs the JS mouse branch (engine-enemies.js.tpl updateEnemies) over a fixture
// and prints each frame's mouse position plus the bomb count, so tests/mouse-bomb-parity.py can compare the
// generated Lua (lua-entities.js updateEnemies). CLI: node tests/mouse-bomb-parity.mjs <fixture.json> -> { trace }
import { readFile } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileTemplate, fixtureMap } from './state-fixtures/runner.mjs';

export async function runMouseBombs(fx) {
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
  Object.assign(engine, {
    tileSize: TS, editorZoom: 1, referenceTileSize: TS, renderScale: 1, recording: { mode: 'off' }, camera: { x: 0, y: 0 },
    VW: 320, VH: 240, physicsScale: SCALE, levelRotation: 0, gravity: 800 * SCALE, gravityDirection: { x: 0, y: 800 * SCALE },
    project: { hudConfig: {}, levels: [{ id: 'fixture' }] }, activeLevelId: 'fixture', clearedLevelIds: new Set(), characterConfigs: fx.characterConfigs || {},
    entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}, fxInstances: [], particleEmitters: [],
    items: [], goalposts: [], npcs: [], decorations: [], turnZones: [], obstacles: [], bombs: [],
    enemies: fx.entities.filter(e => e.type === 'enemy').map(e => ({ id: e.id, type: 'enemy', subtype: e.subtype, x: e.x * TS, y: e.y * TS, w: TS, h: TS, vx: 0, vy: 0, direction: e.direction ?? 1, alive: true, grounded: false, state: 'idle', timer: 0, props: e.props || {}, tileId: e.tileId, baseTileId: e.tileId, animTimer: 0 })),
    inventory: {}, score: 0, coins: 0, lives: 3, health: 3, maxHealth: 3, flags: {}, gameState: 'playing',
    audio: { play() {} }, renderer: {}, updateUI() {}, spawnEntityFx() {}, spawnPixelFrogFruitPop() {}, playCollect() {}, spawnParticles() {}, playSlot() {}, releaseBlockEntity() {},
    tileFlags: md.tileFlags,
    map: { width: W, height: H, layers: md.layers, entities: fx.entities, narrativeNodes: [] },
  });
  engine.isKeyDown = () => false;
  engine.player = { subtype: spawn.subtype, x: spawn.x * TS, y: spawn.y * TS, w: TS * 0.8, h: TS * 0.9, vx: 0, vy: 0, grounded: false, facing: 1, animTimer: 0, invincible: 100000 };
  const dt = 1 / 60;
  const trace = [];
  for (let f = 0; f < fx.frames; f++) {
    const before = engine.bombs.length;
    engine.updateEnemies(dt);
    engine.updateBombs(dt);
    const m = engine.enemies[0];
    trace.push({ x: m.x, y: m.y, bombs: engine.bombs.length, laid: engine.bombs.length > before });
  }
  return { trace, bombs: engine.bombs.map(b => ({ x: b.x, y: b.y, timer: b.timer })) };
}

if (process.argv[1] && import.meta.url === 'file://' + pathModule.resolve(process.argv[1])) {
  if (process.argv[2]?.endsWith('.json')) {
    const fx = JSON.parse(await readFile(process.argv[2], 'utf8'));
    console.log(JSON.stringify(await runMouseBombs(fx)));
  } else {
    // Self-check: every mouse fixture runs and lays bombs (parity is tests/mouse-bomb-parity.py).
    const { readdirSync } = await import('node:fs');
    const dir = pathModule.resolve(pathModule.dirname(process.argv[1]), 'mouse-bomb-fixtures');
    let fails = 0, n = 0;
    for (const name of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
      n++;
      const r = await runMouseBombs(JSON.parse(await readFile(pathModule.join(dir, name), 'utf8')));
      const ok = r.trace.length > 0 && r.trace.some(t => t.laid);
      if (!ok) { fails++; console.log('FAIL ' + name); }
    }
    console.log('mouse-bomb-parity: ' + n + ' fixtures, ' + fails + ' failing');
    if (fails) process.exit(1);
  }
}
