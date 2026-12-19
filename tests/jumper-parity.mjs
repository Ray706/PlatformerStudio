// PR61.4 jumper parity: runs the JS slime idle and leap (engine-enemies.js.tpl updateEnemies, 'jump' pattern, through
// resolveCollisions) over a fixture map and prints its trace. tests/jumper-parity.py runs the same fixture through the
// generated Lua (Entities.update under lupa) and compares frame by frame.
// Math.random is pinned to the fixture's slimeRoll so the slime idle draw is the same in both engines.
// CLI: node tests/jumper-parity.mjs <fixture.json> [outDir]  -> prints { trace }
import { readFile, writeFile } from 'node:fs/promises';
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

export async function runJumperTrace(fx) {
  const ts = fx.map.tileSize;
  const { md } = fixtureMap(fx);
  const player = { x: fx.player.x, y: fx.player.y, w: fx.player.w, h: fx.player.h, vx: 0, vy: 0, grounded: true, alive: true, invincible: 0 };
  const engine = Object.create(Methods.EnemyMethods.prototype);
  for (const name of Object.getOwnPropertyNames(Methods.PlayerMethods.prototype)) {
    if (name !== 'constructor' && !(name in engine)) engine[name] = Methods.PlayerMethods.prototype[name];
  }
  Object.assign(engine, {
    tileSize: ts, physicsScale: ts / 32, gravity: 800, player, map: md, tileFlags: md.tileFlags,
    enemies: [], obstacles: [], items: [], bombs: [], particleEmitters: [], turnZones: [], spawners: [], platforms: [],
    goalposts: [], director: null, enemyRespawns: [], sawBlades: [], hazards: [], coins: [], inventory: {}, entityAnimations: {}, enemyBehaviors: {}, characterConfigs: {},
    audio: { play() {} }, playSlot() {}, spawnEntityFx() {}, releaseSpringsResting() {}, checkWraps() {}, resolveEntityTileId(e) { return e.tileId; },
    score: 0, shakeTimer: 0, updateUI() {},
  });
  const roll = fx.slimeRoll;
  const realRandom = Math.random;
  if (roll !== undefined) Math.random = () => roll;
  try {
    engine.enemies = fx.entities.filter(e => e.type === 'enemy' && e.props?.pattern === 'jump').map(e => ({
      type: 'enemy', subtype: e.subtype, x: e.x * ts, y: e.y * ts, w: ts, h: ts, vx: 0, vy: 0, grounded: false, alive: true,
      direction: e.props?.direction ?? 1, timer: 0, animTimer: 0, isHazard: false, state: 'idle', props: e.props || {},
      tileId: e.subtype, baseTileId: e.subtype, _idleTimer: 0,
    }));
    const dt = 1 / 60;
    const trace = [];
    for (let f = 0; f < fx.frames; f++) {
      Object.assign(player, { x: fx.player.x, y: fx.player.y, vx: 0, vy: 0 });
      engine.updateEnemies(dt);
      trace.push(engine.enemies.map(e => ({ x: e.x, y: e.y, vy: e.vy, grounded: e.grounded, state: e.state, direction: e.direction })));
    }
    return trace;
  } finally {
    Math.random = realRandom;
  }
}

if (process.argv[1] && import.meta.url === 'file://' + pathModule.resolve(process.argv[1])) {
  const fx = JSON.parse(await readFile(process.argv[2], 'utf8'));
  if (process.argv[3]) for (const [name, text] of Object.entries(luaFiles(fx))) await writeFile(pathModule.join(process.argv[3], name), text);
  const trace = await runJumperTrace(fx);
  console.log(JSON.stringify({ trace }));
}
