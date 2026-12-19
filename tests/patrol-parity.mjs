// PR61.4 generic patrol parity: runs the JS updateEnemies (engine-enemies.js.tpl) over a fixture map with the
// real resolveCollisions/isSolid/hasGroundSupportAt (engine-player.js.tpl) and prints each enemy's trace.
// tests/patrol-parity.py runs the same fixture through the generated Lua and compares frame by frame.
// CLI: node tests/patrol-parity.mjs <fixture.json>  -> prints { trace }
// Self-check (no .json argument): every patrol fixture runs and yields a trace of the right length.
import { readFile, readdir } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath } from 'node:url';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const strip = src => src.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const rulesSource = strip(await read('export/templates/engine-rules.js.tpl'));
const hazardsSource = strip(await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl'));
const playerSource = strip(await read('export/templates/engine-player.js.tpl'));
const physicsSource = strip(await read('export/templates/physics-core.js.tpl'));
// Pixel-frog predicates used by isSolidEntityBlock; the engine bundles them, so the harness loads them too.
const pixelFrogSource = (await Promise.all(['boxes', 'fruit', 'hazards', 'heads', 'platforms', 'saws', 'surfaces', 'traps'].map(n => read(`export/templates/pixel-frog-${n}.js.tpl`)))).map(strip).join('\n');
const enemySource = strip(await read('export/templates/engine-enemies.js.tpl'));
const PatrolMethods = new Function(
  'const rectsOverlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;' +
  hazardsSource + '\n' + pixelFrogSource + '\n' + rulesSource + '\n' + physicsSource + '\n' + playerSource + '\n' + enemySource +
  '\nreturn { EnemyMethods: EngineEnemyMethods, PlayerMethods: EnginePlayerMethods };')();

export function runPatrol(fx) {
  const ts = fx.map.tileSize;
  const H = fx.map.tiles.length;
  const W = Math.max(...fx.map.tiles.map(r => r.length));
  const solid = (tx, ty) => ty >= 0 && ty < H && tx >= 0 && tx < W && fx.map.tiles[ty][tx] === '#';
  const engine = Object.create(PatrolMethods.EnemyMethods.prototype);
  for (const name of Object.getOwnPropertyNames(PatrolMethods.PlayerMethods.prototype)) {
    if (name !== 'constructor' && !(name in engine)) engine[name] = PatrolMethods.PlayerMethods.prototype[name];
  }
  // The player is parked far outside the fixture with full invincibility: enemies never touch it.
  const dummy = { x: -10000, y: -10000, w: ts * 0.8, h: ts * 0.9, vx: 0, vy: 0, grounded: false, alive: true, invincible: 1e9 };
  Object.assign(engine, {
    tileSize: ts, physicsScale: 1, gravity: 0, map: { width: W, height: H },
    isSolid: (tx, ty) => solid(tx, ty), player: dummy, map: { width: W, height: H, layers: [], tileSize: ts },
    enemies: [], obstacles: [], items: [], bombs: [], particleEmitters: [], turnZones: [], spawners: [], platforms: [],
    director: null, enemyRespawns: [], sawBlades: [], hazards: [],
    audio: { play() {} }, playSlot() {}, spawnEntityFx() {}, releaseSpringsResting() {},
    checkWraps() {}, resolveEntityTileId(e) { return e.subtype; }, tileFlags: {}, inventory: {}, coins: [], goalposts: [], entityAnimations: {}, enemyBehaviors: {}, characterConfigs: {}, score: 0, shakeTimer: 0, updateUI() {}, interactionDrop() { return null; }, releaseBlockEntity() {}, nearestBlockerTarget() { return null; }, isWaterAt() { return false; }, _rideCarrier() {}, killPlayer() {}, markEnemyDead(e) { e.alive = false; },
    _spawnDrop() {}, updateSegmentedEnemy() {}, updateFish() {},
  });
  engine.enemies = fx.entities.filter(e => e.type === 'enemy').map(e => ({
    subtype: e.subtype, x: e.x * ts, y: e.y * ts, w: ts, h: ts, vx: 0, vy: 0, direction: e.props?.direction ?? 1,
    timer: 0, props: e.props || {}, alive: true, state: 'idle', grounded: false, tileId: e.subtype,
  }));
  const dt = 1 / 60;
  const trace = [];
  for (let f = 0; f < fx.frames; f++) {
    engine.updateEnemies(dt);
    trace.push(engine.enemies.map(e => ({ x: e.x, y: e.y, vx: e.vx, direction: e.direction, state: e.state })));
  }
  return trace;
}

if (process.argv[1] && import.meta.url === 'file://' + pathModule.resolve(process.argv[1])) {
  if (!process.argv[2]?.endsWith('.json')) {
    const dir = pathModule.resolve(pathModule.dirname(process.argv[1]), 'patrol-fixtures');
    let fails = 0, n = 0;
    for (const name of (await readdir(dir)).filter(f => f.endsWith('.json')).sort()) {
      n++;
      const fx = JSON.parse(await readFile(pathModule.join(dir, name), 'utf8'));
      const trace = runPatrol(fx);
      const ok = Array.isArray(trace) && trace.length === fx.frames && trace.every(f => f.every(s => Number.isFinite(s.x) && Number.isFinite(s.y)));
      if (!ok) { fails++; console.log('FAIL ' + name); }
    }
    console.log('patrol-parity: ' + n + ' fixtures, ' + fails + ' failing');
    if (fails) process.exit(1);
  } else {
    const [file, outDir] = process.argv.slice(2);
    const fx = JSON.parse(await readFile(file, 'utf8'));
    if (outDir) {
      const { writeFile } = await import('node:fs/promises');
      const { luaFiles } = await import('./state-fixtures/runner.mjs');
      for (const [name, text] of Object.entries(luaFiles(fx))) await writeFile(pathModule.join(outDir, name), text);
    }
    console.log(JSON.stringify({ trace: runPatrol(fx) }));
  }
}
