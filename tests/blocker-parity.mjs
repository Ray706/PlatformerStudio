// PR61.4 blocker parity: runs the JS Kenney blocker walk (engine-enemies.js.tpl updateSegmentedEnemy, blocker branch,
// through the real resolveCollisions) over a fixture map and prints its trace. tests/blocker-parity.py runs the same
// fixture through the generated Lua (Entities.update under lupa) and compares frame by frame.
// The player is pinned here; enemy-family-trace.py additionally compares face/state/contact, and
// enemy-family-parity.py runs the real JS/Lua attack and stun paths (all nine sheet columns).
// CLI: node tests/blocker-parity.mjs <fixture.json> [outDir]  -> prints { trace } (outDir also gets the Lua files)
// Self-check (no argument): every blocker fixture runs and yields a trace of the fixture's length.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureMap, luaFiles } from './state-fixtures/runner.mjs';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const strip = src => src.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const rulesSource = strip(await read('export/templates/engine-rules.js.tpl'));
const hazardsSource = strip(await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl'));
const playerSource = strip(await read('export/templates/engine-player.js.tpl'));
const physicsSource = strip(await read('export/templates/physics-core.js.tpl'));
const pixelFrogSource = (await Promise.all(['boxes', 'fruit', 'hazards', 'heads', 'platforms', 'saws', 'surfaces', 'traps'].map(n => read(`export/templates/pixel-frog-${n}.js.tpl`)))).map(strip).join('\n');
const enemySource = strip(await read('export/templates/engine-enemies.js.tpl'));
const Methods = new Function(
  'const rectsOverlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;' +
  hazardsSource + '\n' + pixelFrogSource + '\n' + rulesSource + '\n' + physicsSource + '\n' + playerSource + '\n' + enemySource +
  '\nreturn { EnemyMethods: EngineEnemyMethods, PlayerMethods: EnginePlayerMethods };')();

const SEGMENTED = new Set(['kenney16_blocker', 'kenney16_hill_poker', 'kenney16_red_hot_poker']);

export function runBlocker(fx) {
  const ts = fx.map.tileSize;
  const { md } = fixtureMap(fx);
  const engine = Object.create(Methods.EnemyMethods.prototype);
  for (const name of Object.getOwnPropertyNames(Methods.PlayerMethods.prototype)) {
    if (name !== 'constructor' && !(name in engine)) engine[name] = Methods.PlayerMethods.prototype[name];
  }
  const player = { x: fx.player.x, y: fx.player.y, w: fx.player.w, h: fx.player.h, vx: 0, vy: 0, grounded: true, alive: true, invincible: 0 };
  Object.assign(engine, {
    tileSize: ts, physicsScale: 1, gravity: 800, player, map: md, tileFlags: md.tileFlags,
    enemies: [], obstacles: [], items: [], bombs: [], particleEmitters: [], turnZones: [], spawners: [], platforms: [],
    goalposts: fx.entities.filter(e => e.type === 'goalpost').map(e => ({ x: e.x * ts, y: e.y * ts, w: ts, h: ts, subtype: e.subtype })),
    director: null, enemyRespawns: [], sawBlades: [], hazards: [], coins: [], inventory: {}, entityAnimations: {}, enemyBehaviors: {}, characterConfigs: {},
    audio: { play() {} }, playSlot() {}, spawnEntityFx() {}, releaseSpringsResting() {}, checkWraps() {}, resolveEntityTileId(e) { return e.tileId; },
    score: 0, shakeTimer: 0, updateUI() {},
  });
  // Set up as engine-level.js.tpl does for segmented enemies: the segments set the height, the base stays on the floor.
  engine.enemies = fx.entities.filter(e => e.type === 'enemy' && SEGMENTED.has(e.subtype)).map(e => {
    const props = e.props || {};
    const segs = Math.min(4, Math.max(1, Math.round(props.segments || 2)));
    const full = (segs + 1) * ts;
    const baseY = e.y * ts + ts;
    return { type: 'enemy', subtype: e.subtype, x: e.x * ts, y: baseY - full, w: ts, h: full, vx: 0, vy: 0, grounded: false, alive: true,
      direction: 1, timer: 0, animTimer: 0, isHazard: true, state: 'idle', props, tileId: e.subtype, baseTileId: e.subtype,
      _segments: segs, _full: full, _baseY: baseY, _faceTimer: 0, _popT: 0, _walkPhase: 0 };
  });
  const dt = 1 / 60;
  const trace = [];
  for (let f = 0; f < fx.frames; f++) {
    Object.assign(player, { x: fx.player.x, y: fx.player.y, vx: 0, vy: 0 });
    for (const e of engine.enemies) engine.updateSegmentedEnemy(e, dt);
    trace.push(engine.enemies.map(e => ({ x: e.x, y: e.y, h: e.h, direction: e.direction })));
  }
  return trace;
}

if (process.argv[1] && import.meta.url === 'file://' + pathModule.resolve(process.argv[1])) {
  if (!process.argv[2]?.endsWith('.json')) {
    const dir = pathModule.resolve(pathModule.dirname(process.argv[1]), 'blocker-fixtures');
    let fails = 0, n = 0;
    for (const name of (await readdir(dir)).filter(f => f.endsWith('.json')).sort()) {
      n++;
      const fx = JSON.parse(await readFile(pathModule.join(dir, name), 'utf8'));
      const trace = runBlocker(fx);
      const ok = trace.length === fx.frames && trace.every(f => f.every(s => Number.isFinite(s.x) && Number.isFinite(s.y)));
      if (!ok) { fails++; console.log('FAIL ' + name); }
    }
    console.log('blocker-parity: ' + n + ' fixtures, ' + fails + ' failing');
    if (fails) process.exit(1);
  } else {
    const fx = JSON.parse(await readFile(process.argv[2], 'utf8'));
    if (process.argv[3]) for (const [name, text] of Object.entries(luaFiles(fx))) await writeFile(pathModule.join(process.argv[3], name), text);
    console.log(JSON.stringify({ trace: runBlocker(fx) }));
  }
}
