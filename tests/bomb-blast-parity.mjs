// PR61.5 bomb blast parity: runs the JS updateBombs (engine-world-objects.js.tpl) over a fixture and
// prints the blast outcome. tests/bomb-blast-parity.py runs the same fixture through the generated Lua.
// CLI: node tests/bomb-blast-parity.mjs <fixture.json>  -> prints { result }
import { readFile } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath } from 'node:url';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const source = (await read('export/templates/engine-world-objects.js.tpl'))
  .replace(/^import .*;[ \t]*$/gm, '')
  .replace(/^\s*export\s+/gm, '');
const rulesSource = (await read('export/templates/engine-rules.js.tpl'))
  .replace(/^import .*;[ \t]*$/gm, '')
  .replace(/^\s*export\s+/gm, '');
// Real blast rules (isGenericBreakableBlock, isIndestructibleSpike, getPlayerDamageHitbox) come from engine-rules.js.tpl.
const hazardsSource = (await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl'))
  .replace(/^import .*;[ \t]*$/gm, '')
  .replace(/^\s*export\s+/gm, '');
const WorldMethods = new Function(
  'const rectsOverlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;' +
  hazardsSource + '\n' + rulesSource + '\n' + source + '\nreturn EngineWorldObjectMethods;')();

export function runBlast(fx) {
  const ts = fx.map.tileSize;
  const engine = Object.create(WorldMethods.prototype);
  const player = { ...fx.player, x: fx.player.x * ts, y: fx.player.y * ts, w: ts * 0.8, h: ts * 0.9, invincible: fx.player.invincible ?? 0, alive: true };
  Object.assign(engine, {
    tileSize: ts, physicsScale: 1, audio: null, shakeTimer: 0, player,
    bombs: fx.bombs.map(b => ({ x: b.x * ts, y: b.y * ts, w: ts / 2, h: ts / 2, timer: b.timer ?? 3.0 })),
    enemies: fx.entities.filter(e => e.type === 'enemy').map(e => ({ subtype: e.subtype, x: e.x * ts, y: e.y * ts, w: ts, h: ts, alive: true, props: e.props || {} })),
    obstacles: fx.entities.filter(e => e.type === 'obstacle').map(e => ({ subtype: e.subtype, x: e.x * ts, y: e.y * ts, w: ts, h: ts, destroyed: false, props: e.props || {} })),
    // damagePlayer's invincibility gate is real; the hit is recorded so both engines compare "was hit".
    killPlayer() { if (player.invincible <= 0) { player.hit = true; player.invincible = 2; } },
    markEnemyDead(e) { e.alive = false; },
    playSlot() {}, spawnEntityFx() {}, releaseSpringsResting() {}, _spawnDrop() {},
    particleEmitters: [], physicsScale: 1,
  });
  const dt = 1 / 60;
  for (let f = 0; f < fx.frames; f++) engine.updateBombs(dt);
  return {
    playerHit: player.hit === true,
    bombsLeft: engine.bombs.length,
    enemiesAlive: engine.enemies.map(e => e.alive),
    obstaclesDestroyed: engine.obstacles.map(o => o.destroyed),
  };
}

if (process.argv[1] && import.meta.url === 'file://' + pathModule.resolve(process.argv[1])) {
  if (process.argv[2]?.endsWith('.json')) {
    const fx = JSON.parse(await readFile(process.argv[2], 'utf8'));
    console.log(JSON.stringify({ result: runBlast(fx) }));
  } else {
    // Self-check: every bomb fixture runs and its blast result is well-formed (parity is tests/bomb-blast-parity.py).
    const { readdirSync } = await import('node:fs');
    const dir = pathModule.resolve(pathModule.dirname(process.argv[1]), 'bomb-fixtures');
    let fails = 0, n = 0;
    for (const name of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
      n++;
      const r = runBlast(JSON.parse(await readFile(pathModule.join(dir, name), 'utf8')));
      const ok = typeof r.playerHit === 'boolean' && r.bombsLeft === 0 && Array.isArray(r.enemiesAlive) && Array.isArray(r.obstaclesDestroyed);
      if (!ok) { fails++; console.log('FAIL ' + name, JSON.stringify(r)); }
    }
    console.log('bomb-blast-parity: ' + n + ' fixtures, ' + fails + ' failing');
    if (fails) process.exit(1);
  }
}
