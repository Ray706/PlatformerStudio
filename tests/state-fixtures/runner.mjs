// PR61.6 shared state-transition fixtures. One JSON file per scenario in tests/state-fixtures/.
// HTML side: this module runs the JS engine's updatePlayer per input frame. CLI:
//   node tests/state-fixtures/runner.mjs <fixture.json> [outDir]
// prints { trace } and, when outDir is given, writes the Lua map files the Lua run loads.
// Lua side: tests/state-fixtures.py (lupa, Lua 5.5). Headless LOVE and native Rust runs are not wired yet.
import { buildLuaEntities } from '../../export/lua-entities.js';
import { buildLuaMap, buildLuaPhysics } from '../../export/lua-world.js';
import { getExportResolution } from '../../export/export-resolution.js';
import { withEnemySpawnerSeeds } from '../../export/spawner-seeds.js';
// The camera view is the export's world size (what the Lua export uses), not a fixed 320x240.
const EXPORT_VIEW = getExportResolution(1, 1);
import { readFile, readdir, writeFile } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const TOL_EXPECT = 0.01;
const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '../..');
const fixtureDir = pathModule.join(root, 'tests/state-fixtures');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
export const compileTemplate = async (relative, exportName, args = [], values = []) => {
  const hazards = (await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-hazards.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-platforms.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-surfaces.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-traps.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-saws.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-fruit.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-boxes.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-heads.js.tpl')) + '\n' + (await read('export/templates/engine-rules.js.tpl') + '\n' + await read('export/templates/recording.js.tpl')) + '\n';
  const engineMixins = (await read('export/templates/engine-input.js.tpl')) + '\n' + (await read('export/templates/engine-director.js.tpl')) + '\n' + (await read('export/templates/engine-overworld.js.tpl')) + '\n' + (await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n';
  const source = (hazards + engineMixins + await read(relative))
    .replace(/^import .*;[ \t]*$/gm, '')
    .replace(/^\s*export\s+/gm, '');
  return new Function(...args, source + '\nreturn ' + exportName + ';')(...values);
};
const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
// Door state is reported per door id. Only these two subtypes gate in PR61.3 so far.
const DOOR_SUBTYPES = ['locked_door', 'small_door'];
const entityRow = TS => e => ({ id: e.id, type: e.type, subtype: e.subtype, x: e.x * TS, y: e.y * TS, w: TS, h: TS, props: e.props || {}, tileId: e.tileId, baseTileId: e.tileId, rotation: Number(e.rotation) || 0, collected: false, isOpened: false });
const enemyRow = TS => e => ({ ...entityRow(TS)(e), alive: true, direction: Number(e.props?.direction) || 1, vx: 0, vy: 0, grounded: false, timer: 0, animTimer: 0, state: 'walk' });
// Spawned enemies (ids 'spawned_*') are keyed by spawn order, 'spawned#n', so the random JS ids match the Lua counter.
const enemyStates = engine => { let n = 0; return Object.fromEntries(engine.enemies.map(e => [e.id.startsWith('spawned_') ? 'spawned#' + n++ : e.id, { x: e.x, direction: e.direction }])); };
const doorStates = engine => Object.fromEntries(engine.goalposts.filter(g => DOOR_SUBTYPES.includes(g.subtype)).map(g => [g.id, !!g.isOpened]));

export async function loadFixtures() {
  const files = (await readdir(fixtureDir)).filter(f => f.endsWith('.json')).sort();
  return Promise.all(files.map(async file => ({ file, ...JSON.parse(await readFile(pathModule.join(fixtureDir, file), 'utf8')) })));
}

const EXPECT_KEYS = ['frame', 'x', 'y', 'vy', 'grounded', 'doors', 'enemies', 'exit', 'level', 'camX', 'camY', 'levelRotation', 'gravityX', 'gravityY', 'conveyorDirection', 'conveyorTileId'];
export function validateFixture(fx) {
  const problems = [];
  if (typeof fx.id !== 'string' || !fx.id) problems.push('missing id');
  if (!fx.map || !(fx.map.tileSize > 0) || !Array.isArray(fx.map.tiles)) problems.push('map needs tileSize and tiles');
  if (!Array.isArray(fx.entities) || !fx.entities.some(e => e.type === 'spawnpoint' && String(e.subtype).startsWith('player'))) problems.push('needs a player spawnpoint');
  if (!Array.isArray(fx.inputs) || fx.inputs.some(s => !(s.frames > 0))) problems.push('every inputs step needs frames > 0');
  if (!Array.isArray(fx.expect) || fx.expect.length === 0) problems.push('needs an expect list');
  for (const e of fx.expect || []) for (const key of Object.keys(e)) if (!EXPECT_KEYS.includes(key)) problems.push('unknown expect field ' + key);
  for (const e of fx.expect || []) if (e.doors !== undefined && (typeof e.doors !== 'object' || Object.values(e.doors).some(v => typeof v !== 'boolean'))) problems.push('doors needs an object of booleans');
  for (const d of fx.knownLuaDivergence || []) if (!(d.frame > 0) || !['x', 'y', 'vy', 'grounded'].includes(d.key) || !d.reason) problems.push('knownLuaDivergence needs frame, key and reason');
  return problems;
}

// One { left, right, jump, down, action } object per frame, from the steps' hold lists.
export function expandInputs(fx) {
  const out = [];
  for (const step of fx.inputs) {
    const hold = step.hold || [];
    for (let i = 0; i < step.frames; i++) out.push({ left: hold.includes('left'), right: hold.includes('right'), jump: hold.includes('jump'), down: hold.includes('down'), action: hold.includes('action') });
  }
  return out;
}

const TILE_IDS = { '#': 'G', X: 'F', o: 'P', r: 'rope-middle', h: 'rope-middle-rot90' };
const TILE_FLAGS = { G: { solid: true }, F: { solid: false, goal: true }, P: { solid: false }, 'rope-middle': { solid: false }, 'rope-middle-rot90': { solid: false } };

export function fixtureMap(fx) {
  const TS = fx.map.tileSize;
  const H = fx.map.tiles.length;
  const W = Math.max(...[...fx.map.tiles, ...(fx.map.overlay || [])].map(row => row.length));
  // Legend: # solid, X goal tile, o plain tile. fx.map.overlay is an optional top tile layer of the same size.
  const ids = {...TILE_IDS, ...(fx.map.tileIds || {})};
  const toData = rows => rows.map(row => [...row.padEnd(W, '.')].map(c => ids[c] ?? null));
  const layers = [{ name: 'bg', visible: true, type: 'tile', data: toData(fx.map.tiles) }];
  if (fx.map.overlay) layers.push({ name: 'overlay', visible: true, type: 'tile', data: toData(fx.map.overlay) });
  const md = { tileSize: TS, width: W, height: H, layers,
    tileFlags: {...TILE_FLAGS, ...(fx.map.tileFlags || {})}, atlas: { files: [], mapping: {} }, sprites: [], project: {interactionRules: fx.rules || {}},
    characterConfigs: fx.characterConfigs || {}, entities: fx.entities, entityAnimations: fx.entityAnimations || {}, fxAnimations: {}, entityFxDefaults: {}, bgColor: '#000000', editorZoom: 1 };
  // PR66.1a: the export seeds each enemy_spawner from entityAnimations, as the real export does.
  md.entities = withEnemySpawnerSeeds(fx.entities, md.entityAnimations);
  return { TS, W, H, md };
}

export function luaFiles(fx) {
  const { md } = fixtureMap(fx);
  return { 'entities.lua': buildLuaEntities(md), 'map.lua': buildLuaMap(md), 'physics.lua': buildLuaPhysics() };
}

export async function runHtml(fx) {
  const PhysicsCore = await compileTemplate('export/templates/physics-core.js.tpl', 'PhysicsCore');
  const Engine = await compileTemplate('export/templates/engine.js.tpl', 'Engine', ['PhysicsCore'], [PhysicsCore]);
  const { TS, W, H, md } = fixtureMap(fx);
  const SCALE = TS / 32;
  const spawn = fx.entities.find(e => e.type === 'spawnpoint' && String(e.subtype).startsWith('player'));
  const engine = Object.create(Engine.prototype);
  // Level exit: markLevelCleared is the exit every goal calls first; the trace reports which goal fired (exit key).
  // switchLevel is recorded, not run: the trace reports the first requested level (level key), as Lua's requestLevel does.
  // The overworld and cutscene stay stubs (PR61.3 gap).
  engine.markLevelCleared = () => { engine.exitGoalId = engine.exitGoalId || 'fired'; };
  engine.switchLevel = id => { engine.levelRequestId = engine.levelRequestId || String(id); };
  engine.enterOverworld = () => {};
  engine.playLevelCutscene = () => {};
  Object.assign(engine, {
    tileSize: TS, editorZoom: 1, referenceTileSize: TS, renderScale: 1, recording: { mode: 'off' }, camera: { x: 0, y: 0 }, VW: EXPORT_VIEW.worldWidth, VH: EXPORT_VIEW.worldHeight,
    physicsScale: SCALE, levelRotation: 0, gravity: 800 * SCALE, gravityDirection: { x: 0, y: 800 * SCALE },
    project: { hudConfig: {}, levels: [{ id: 'fixture' }] }, activeLevelId: 'fixture', clearedLevelIds: new Set(), characterConfigs: fx.characterConfigs || {},
    entityAnimations: fx.entityAnimations || {}, fxAnimations: {}, entityFxDefaults: {}, fxInstances: [], particleEmitters: [],
    items: fx.entities.filter(e => e.type === 'item').map(entityRow(TS)), enemies: fx.entities.filter(e => e.type === 'enemy').map(enemyRow(TS)), turnZones: fx.entities.filter(e => e.type === 'logic' && e.subtype === 'turn_around').map(entityRow(TS)), obstacles: fx.entities.filter(e => e.type === 'obstacle' && e.subtype !== 'pf_fan').map(entityRow(TS)), goalposts: fx.entities.filter(e => e.type === 'goalpost').map(entityRow(TS)), npcs: [], decorations: [],
    inventory: {}, score: 0, coins: 0, lives: 3, health: 3, maxHealth: 3, flags: {}, gameState: 'playing',
    audio: { play() {} }, renderer: {}, updateUI() {}, spawnEntityFx() {}, spawnPixelFrogFruitPop() {}, playCollect() {}, spawnParticles() {},
    tileFlags: md.tileFlags,
    map: { width: W, height: H, layers: md.layers, entities: fx.entities, narrativeNodes: [] },
  });
  // Pixel Frog fans are built as engine-level.js.tpl builds them, so the fan's rect and state match the real engine.
  engine.obstacles.push(...fx.entities.filter(e => e.subtype === 'pf_fan').map(ent => engine.createPixelFrogTrap({ x: ent.x * TS, y: ent.y * TS }, ent)));
  const held = {};
  engine.isKeyDown = key => !!held[key];
  engine.player = { subtype: spawn.subtype, x: spawn.x * TS, y: spawn.y * TS, w: TS * 0.8, h: TS * 0.9, vx: 0, vy: 0, grounded: false, facing: 1, animTimer: 0, invincible: 0 };
  const trace = [];
  for (const frame of expandInputs(fx)) {
    Object.keys(held).forEach(k => delete held[k]);
    Object.assign(held, frame);
    // Whole-level rotation (PR61.5a): the simulation freezes while a turn runs, as engine.update does.
    if (engine.rotationTransition) {
      engine.advanceLevelRotation(1 / 60);
    } else {
      engine.updateSpawners(1 / 60);
      engine.updatePlayer(1 / 60);
      engine.updateEnemies(1 / 60);
      engine.updateGoalposts(1 / 60);
      engine.updateObstacles(1 / 60);
      engine.checkObstacleCollisions();
      engine.checkItemCollisions();
      engine.checkGoalpostCollisions();
      engine.checkInvisibleWarpCollisions();
    }
    const p = engine.player;
    // The first conveyor obstacle (PR61.5a): its direction name and tile id, '' when the level has none.
    const cv = engine.obstacles.find(o => o.subtype === 'conveyor');
    trace.push({ vx: p.vx, score: engine.score, coins: engine.coins, lives: engine.lives, health: engine.health, inventory: { ...engine.inventory }, flags: { ...engine.flags }, checkpoint: engine._activeCheckpoint?.id || null, spawnX: engine._playerSpawnPoint?.x ?? spawn.x * TS, spawnY: engine._playerSpawnPoint?.y ?? spawn.y * TS, x: p.x, y: p.y, vy: p.vy, grounded: !!p.grounded, enemies: enemyStates(engine), doors: doorStates(engine), exit: !!engine.exitGoalId, level: engine.levelRequestId || '', camX: engine.camera.x, camY: engine.camera.y, levelRotation: engine.levelRotation, gravityX: engine.gravityDirection.x, gravityY: engine.gravityDirection.y, conveyorDirection: cv ? engine.conveyorDirectionName(cv) : '', conveyorTileId: cv ? cv.tileId : '' });
  }
  return trace;
}

// Returns a list of problems. Numbers match within TOL_EXPECT; '<0' and '>0' check the sign; other values match exactly.
export function checkExpect(fx, trace, tol = TOL_EXPECT) {
  const problems = [];
  for (const e of fx.expect) {
    const row = trace[e.frame - 1];
    if (!row) { problems.push(fx.id + ' frame ' + e.frame + ' is past the end of the run'); continue; }
    for (const [key, want] of Object.entries(e)) {
      if (key === 'frame') continue;
      const got = row[key];
      let ok;
      if (key === 'doors') ok = Object.entries(want).every(([id, v]) => (got || {})[id] === v);
      else if (key === 'enemies') ok = Object.entries(want).every(([id, fields]) => { const st = (got || {})[id]; return !!st && Object.entries(fields).every(([f, v]) => typeof v === 'number' ? Math.abs(st[f] - v) <= tol : st[f] === v); });
      else if (typeof want === 'number') ok = typeof got === 'number' && Math.abs(got - want) <= tol;
      else if (want === '<0' || want === '>0') ok = typeof got === 'number' && (want === '<0' ? got < 0 : got > 0);
      else ok = got === want;
      if (!ok) problems.push(fx.id + ' frame ' + e.frame + ' ' + key + '=' + got + ' want ' + want);
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(pathModule.resolve(process.argv[1])).href) {
  const [file, outDir] = process.argv.slice(2);
  const fx = JSON.parse(await readFile(file, 'utf8'));
  if (outDir) for (const [name, text] of Object.entries(luaFiles(fx))) await writeFile(pathModule.join(outDir, name), text);
  console.log(JSON.stringify({ trace: await runHtml(fx) }));
}
