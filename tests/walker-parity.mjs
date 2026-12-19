// PR61.4 walker parity: runs the JS wall and ceiling walker updates (engine-enemies.js.tpl
// _updateWallWalker / _updateCeilingWalker) over a fixture map and prints each walker's trace.
// tests/walker-parity.py runs the same fixture through the generated Lua and compares frame by frame.
// CLI: node tests/walker-parity.mjs <fixture.json>  -> prints { trace }
import { readFile } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureMap } from './state-fixtures/runner.mjs';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const source = (await read('export/templates/engine-enemies.js.tpl'))
  .replace(/^import .*;[ \t]*$/gm, '')
  .replace(/^\s*export\s+/gm, '');
const EnemyMethods = new Function(source + '\nreturn EngineEnemyMethods;')();
// Globals the enemy template calls: the Rocky Roads fire-slime helpers (rocky-roads-hazards.js.tpl) and the
// platform rectsOverlap (engine.js.tpl -> PhysicsCore.rectsOverlap, axis-aligned path).
const rrSource = (await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl'))
  .replace(/^import .*;[ \t]*$/gm, '')
  .replace(/^\s*export\s+/gm, '');
const rr = new Function(rrSource + '\nreturn { rrIsFireSlime, rrFireSlimeDeath };')();
globalThis.rrIsFireSlime = rr.rrIsFireSlime;
globalThis.rrFireSlimeDeath = rr.rrFireSlimeDeath;
globalThis.rectsOverlap ??= (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function walkerMap(fx) {
  const ts = fx.map.tileSize;
  const H = fx.map.tiles.length;
  const W = Math.max(...fx.map.tiles.map(r => r.length));
  const solid = (tx, ty) => ty >= 0 && ty < H && tx >= 0 && tx < W && fx.map.tiles[ty][tx] === '#';
  return { ts, W, H, solid };
}

// Enemies the engine drives in this harness (walkers, hill_bully, clyde, track_saw). Other enemies are victims: they are
// traced but not updated here, so a fixture keeps them static (props.pattern 'static', on the floor).
const isDriven = e => e.subtype.endsWith('_wall') || e.subtype.endsWith('_ceiling') || e.subtype === 'hill_bully' || e.subtype === 'clyde' || e.subtype === 'track_saw';
// Track saws are obstacles in the editor but enemies in the JS runtime (engine-level.js.tpl): they are walkers here.
const isWalkerEntity = e => e.type === 'enemy' || e.subtype === 'track_saw';

export function runWalkers(fx) {
  const { ts, W, H, solid } = walkerMap(fx);
  const { md } = fixtureMap(fx);
  const engine = Object.create(EnemyMethods.prototype);
  Object.assign(engine, {
    tileSize: ts, physicsScale: 1, map: { width: W, height: H, layers: md.layers },
    isSolid: (tx, ty) => solid(tx, ty),
    resolveEntityTileId: e => e.tileId,
    interactionDrop: () => null,
    playSlot: () => {},
    player: fx.player ?? { x: -1e9, y: -1e9, w: 0, h: 0 },
  });
  const walkers = fx.entities.filter(isWalkerEntity).map(e => ({
    subtype: e.subtype, x: e.x * ts, y: e.y * ts, w: ts, h: ts, direction: e.props?.direction ?? 1, timer: 0, _height: 1,
    props: e.props || {}, alive: true, state: 'idle', rotation: 0, tileId: e.subtype, isTrackSaw: e.subtype === 'track_saw',
  }));
  engine.enemies = walkers;
  const dt = 1 / 60;
  const trace = [];
  for (let f = 0; f < fx.frames; f++) {
    for (const w of walkers) {
      if (!w.alive || !isDriven(w)) continue;
      if (w.subtype === 'clyde' || w.isTrackSaw) engine._updateClyde(w, dt);
      else if (w.subtype.endsWith('_wall')) engine._updateWallWalker(w, dt);
      else if (w.subtype === 'hill_bully') engine._updateHillBully(w, dt);
      else engine._updateCeilingWalker(w, dt);
    }
    trace.push(walkers.map(w => ({ x: w.x, y: w.y, direction: w.direction, rotation: w.rotation, height: w._height, alive: w.alive ? 1 : 0 })));
  }
  return trace;
}

if (process.argv[1] && import.meta.url === 'file://' + pathModule.resolve(process.argv[1])) {
  const [file, outDir] = process.argv.slice(2);
  if (!file?.endsWith('.json')) {
    // Self-check: every walker fixture runs and produces a trace of the right length (parity is tests/walker-parity.py).
    const { readdirSync } = await import('node:fs');
    const dir = pathModule.resolve(pathModule.dirname(process.argv[1]), 'walker-fixtures');
    let fails = 0, n = 0;
    for (const name of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
      n++;
      const fx = JSON.parse(await readFile(pathModule.join(dir, name), 'utf8'));
      const trace = runWalkers(fx);
      // trace: one entry per frame, each an array of { x, y, direction, rotation } for the walkers.
      const ok = Array.isArray(trace) && trace.length === fx.frames && trace.every(f => Array.isArray(f) && f.length >= 1 && f.every(s => Number.isFinite(s.x) && Number.isFinite(s.y)));
      if (!ok) { fails++; console.log('FAIL ' + name); }
    }
    console.log('walker-parity: ' + n + ' fixtures, ' + fails + ' failing');
    if (fails) process.exit(1);
  } else {
    const fx = JSON.parse(await readFile(file, 'utf8'));
    if (outDir) {
      const { writeFile } = await import('node:fs/promises');
      const { luaFiles } = await import('./state-fixtures/runner.mjs');
      for (const [name, text] of Object.entries(luaFiles(fx))) await writeFile(pathModule.join(outDir, name), text);
    }
    console.log(JSON.stringify({ trace: runWalkers(fx) }));
  }
}
