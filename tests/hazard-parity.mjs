// PR61.6 hazard parity: runs the JS timed hazards (engine-enemies.js.tpl pop_up_spikes and lava_fireball branches,
// through the real updateEnemies) over a fixture map and prints each hazard's trace.
// tests/hazard-parity.py runs the same fixture through the generated Lua and compares frame by frame.
// Damage comes from the real checkPlayerEnemyCollisions, with independent pinned-player probes each frame.
// CLI: node tests/hazard-parity.mjs <fixture.json>  -> prints { trace, players }
// Self-check (no .json argument): every hazard fixture runs and yields a trace of the right length.
import { readFile, readdir } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath } from 'node:url';
import { familyEngine } from './enemy-family-engine.mjs';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const strip = src => src.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const rulesSource = strip(await read('export/templates/engine-rules.js.tpl'));
const hazardsSource = strip(await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl'));
const playerSource = strip(await read('export/templates/engine-player.js.tpl'));
const physicsSource = strip(await read('export/templates/physics-core.js.tpl'));
const pixelFrogSource = (await Promise.all(['boxes', 'fruit', 'hazards', 'heads', 'platforms', 'saws', 'surfaces', 'traps'].map(n => read(`export/templates/pixel-frog-${n}.js.tpl`)))).map(strip).join('\n');
const enemySource = strip(await read('export/templates/engine-enemies.js.tpl'));
const HazardMethods = new Function(
  'const rectsOverlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;' +
  hazardsSource + '\n' + pixelFrogSource + '\n' + rulesSource + '\n' + physicsSource + '\n' + playerSource + '\n' + enemySource +
  '\nreturn { EnemyMethods: EngineEnemyMethods, PlayerMethods: EnginePlayerMethods, getDropDirection };')();

const HAZARDS = new Set(['pop_up_spikes', 'lava_fireball']);

// The player's rectangle for a frame: fixture tile coordinates, with optional playerPath steps ({ frame, x, y }).
export function playerRect(fx, f) {
  const ts = fx.map.tileSize;
  let p = fx.player;
  for (const step of fx.playerPath ?? []) if (step.frame <= f) p = step;
  return { x: p.x * ts, y: p.y * ts, w: ts * 0.8, h: ts * 0.9 };
}

export function runHazards(fx) {
  const ts = fx.map.tileSize;
  const H = fx.map.tiles.length;
  const W = Math.max(...fx.map.tiles.map(r => r.length));
  const solid = (tx, ty) => ty >= 0 && ty < H && tx >= 0 && tx < W && fx.map.tiles[ty][tx] === '#';
  const engine = familyEngine(fx);
  const player = engine.player;
  // Placed as engine-level.js.tpl buildLevel does: timed hazards are obstacles in the editor and enemies at runtime.
  engine.enemies = fx.entities.filter(e => e.type === 'obstacle' && HAZARDS.has(e.subtype)).map(e => {
    const h = { subtype: e.subtype, type: 'obstacle', x: e.x * ts, y: e.y * ts, w: ts, h: ts, vx: 0, vy: 0, grounded: false, alive: true,
      direction: 1, timer: 0, animTimer: 0, isHazard: true, state: e.state ?? 'idle', props: e.props || {},
      tileId: e.tileId ?? e.subtype, baseTileId: e.tileId ?? e.subtype };
    if (h.subtype === 'lava_fireball') { h._originY = h.y; h._timer = 0; }
    if (h.subtype === 'pop_up_spikes') { h._popUpOrigin = { x: h.x, y: h.y }; h._popUpDirection = HazardMethods.getDropDirection(h); h._popUpAmount = 0; }
    return h;
  });
  const dt = 1 / 60;
  const trace = [], players = [];
  for (let f = 0; f < fx.frames; f++) {
    const p = playerRect(fx, f);
    Object.assign(player, p, { vx: 0, vy: 0, grounded: true, invincible: 0 });
    players.push(p);
    // Every frame is an independent contact probe, not a playthrough with health depletion.
    engine.health=3; engine.lives=3; engine.gameState='playing';
    engine.updateEnemies(dt);
    engine.checkPlayerEnemyCollisions();
    trace.push(engine.enemies.map(e => ({
      x: e.x, y: e.y, state: e.state ?? '', amount: e._popUpAmount || 0,
      hit: player.invincible > 0 ? 1 : 0,
    })));
  }
  return { trace, players };
}

if (process.argv[1] && import.meta.url === 'file://' + pathModule.resolve(process.argv[1])) {
  if (!process.argv[2]?.endsWith('.json')) {
    const dir = pathModule.resolve(pathModule.dirname(process.argv[1]), 'hazard-fixtures');
    let fails = 0, n = 0;
    for (const name of (await readdir(dir)).filter(f => f.endsWith('.json')).sort()) {
      n++;
      const fx = JSON.parse(await readFile(pathModule.join(dir, name), 'utf8'));
      const { trace } = runHazards(fx);
      const ok = Array.isArray(trace) && trace.length === fx.frames && trace.every(f => f.every(s => Number.isFinite(s.x) && Number.isFinite(s.y)));
      if (!ok) { fails++; console.log('FAIL ' + name); }
    }
    console.log('hazard-parity: ' + n + ' fixtures, ' + fails + ' failing');
    if (fails) process.exit(1);
  } else {
    const [file, outDir] = process.argv.slice(2);
    const fx = JSON.parse(await readFile(file, 'utf8'));
    if (outDir) {
      const { writeFile } = await import('node:fs/promises');
      const { luaFiles } = await import('./state-fixtures/runner.mjs');
      for (const [name, text] of Object.entries(luaFiles(fx))) await writeFile(pathModule.join(outDir, name), text);
    }
    console.log(JSON.stringify(runHazards(fx)));
  }
}
