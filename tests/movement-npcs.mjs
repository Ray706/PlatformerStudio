// Source-text contract (PR60.2): editor panels and the exporter are DOM and generator code; the engine methods are run for real above.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');

const engine = (await read('export/templates/engine-rules.js.tpl')) + '\n' + (await read('export/templates/engine-input.js.tpl')) + '\n' + (await read('export/templates/engine-director.js.tpl')) + '\n' + (await read('export/templates/engine-overworld.js.tpl')) + '\n' + (await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n' + (await read('export/templates/engine.js.tpl'));
const panel = await read('editor/entities-panel.js');
const props = await read('editor/properties-panel.js');
const exporter = await read('export/exporter.js');

// Pull one method out of the engine class: from its signature to the closing class-level brace.
const methodSource = name => {
  const start = engine.indexOf('\n  ' + name + '(');
  assert.ok(start >= 0, name + ' exists in engine.js.tpl');
  const end = engine.indexOf('\n  }\n', start);
  return engine.slice(start, end + 5);
};
const constSource = engine.slice(engine.indexOf('const MOVEMENT_NPC_DIRECTIONS'), engine.indexOf('const DROP_DIRECTIONS'));
const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const build = () => new Function('rectsOverlap', constSource + '\nreturn {\n' +
  [methodSource('sizeMovementNpc'), methodSource('updateMovementNpcs'), methodSource('updateSpawners'), methodSource('checkNPCCollisions')].join(',\n') + '\n};')(rectsOverlap);

const TS = 16;
const newEngine = (extra = {}) => Object.assign(build(), {
  tileSize: TS,
  map: { width: 200, height: 40, entities: [] },
  npcs: [], enemies: [], player: null, gameState: 'playing',
  narrative: { calls: [], startDialogue(text) { this.calls.push(text); } },
  isKeyDown: () => false
}, extra);
const cloud = (over = {}) => ({ id: 'c', type: 'npc', subtype: 'rr_cloud_move_1', x: 320, y: 320, w: TS, h: TS, props: { movement: true, direction: 'right', speed: 1 }, ...over });
const spawnerEntity = (over = {}) => ({ id: 's1', type: 'logic', subtype: 'npc_spawner', x: 5, y: 6, props: { npcType: 'rr_cloud_move_2', interval: 2, maxSpawn: 2, ...over } });

// MV47.1 palette: three cloud Movement NPCs keep their decorations and gain NPC entries
for (const n of [1, 2, 3]) {
  assert.ok(panel.includes("subtype: 'rr_cloud_" + n + "'"), 'cloud decoration ' + n + ' kept');
  assert.match(panel, new RegExp("subtype: 'rr_cloud_move_" + n + "'[^\\n]*defaultTileId: 'Rocky-Roads-Clouds-Frame-" + n + "'[^\\n]*movementNpc: true[^\\n]*movement: true, direction: 'right', speed: 1"));
}
assert.match(panel, /type: 'npc', subtype: 'rr_cloud_move_1'/);

// MV47.2 Properties: Movement, Direction and Speed rows for NPCs with a movement prop
assert.ok(props.includes("label=\"Movement\""), 'Movement row');
assert.ok(props.includes("label=\"Speed (tiles/s)\""), 'Speed row');
assert.ok(props.includes("ent.props.movement !== undefined"), 'rows only for NPCs with a movement prop');

// MV47.4 spawner palette, properties, runtime hook and export packing
assert.match(panel, /subtype: 'npc_spawner'[^\n]*npcType: 'rr_cloud_move_1', interval: 5.0, maxSpawn: 5/);
assert.ok(props.includes("label=\"NPC Type\""), 'NPC Type row');
assert.ok(props.includes("ENTITY_DEFS.filter(d => d.movementNpc)"), 'spawner lists Movement NPCs');
assert.ok(engine.includes('this.updateMovementNpcs(dt);'), 'movement runs each frame');
assert.ok(exporter.includes("npc_spawner') MOVEMENT_NPC_EXPORT_TILE_IDS"), 'exporter packs cloud art for spawners');

// MV47.3 movement
{
  const e = newEngine({ npcs: [cloud()] });
  e.updateMovementNpcs(0.5);
  assert.equal(e.npcs[0].x, 328, 'speed 1 tile/s moves 8px in 0.5s');
  assert.equal(e.npcs[0].y, 320);
}
{
  const e = newEngine({ npcs: [cloud({ props: { movement: true, direction: 'up', speed: 2 } })] });
  e.updateMovementNpcs(0.5);
  assert.equal(e.npcs[0].y, 304, 'up moves negative y');
  assert.equal(e.npcs[0].x, 320);
}
{
  const e = newEngine({ npcs: [cloud({ props: { movement: true, direction: 'down', speed: 2 } })] });
  e.updateMovementNpcs(0.5);
  assert.equal(e.npcs[0].y, 336, 'down moves positive y');
}
{
  const e = newEngine({ npcs: [cloud({ props: { movement: true, direction: 'left', speed: 1 } })] });
  e.updateMovementNpcs(0.5);
  assert.equal(e.npcs[0].x, 312, 'left moves negative x');
}
{
  const e = newEngine({ npcs: [cloud({ props: { movement: false, direction: 'right', speed: 5 } })] });
  e.updateMovementNpcs(1);
  assert.equal(e.npcs[0].x, 320, 'Movement Off stays put');
}
{
  const e = newEngine({ npcs: [{ id: 'f', type: 'npc', subtype: 'friendly', x: 320, y: 320, w: TS, h: TS, props: { name: 'NPC', dialogue: 'Hello!' } }] });
  e.updateMovementNpcs(1);
  assert.equal(e.npcs[0].x, 320, 'NPCs without a movement prop do not move');
}
{
  const e = newEngine({ npcs: [cloud({ props: { movement: true, direction: 'right', speed: 0 } })] });
  e.updateMovementNpcs(1);
  assert.equal(e.npcs[0].x, 320, 'speed 0 stays put');
}
{
  const e = newEngine({ npcs: [cloud({ props: { movement: true, direction: 'sideways', speed: 1 } })] });
  e.updateMovementNpcs(0.5);
  assert.equal(e.npcs[0].x, 328, 'unknown direction falls back to right');
}
{ // wrap right: worldW = 200 * 16 = 3200
  const e = newEngine({ npcs: [cloud({ x: 3199 })] });
  e.updateMovementNpcs(1);
  assert.equal(e.npcs[0].x, -16, 'past the right edge reappears at the left');
}
{ // wrap left
  const e = newEngine({ npcs: [cloud({ x: 0, props: { movement: true, direction: 'left', speed: 2 } })] });
  e.updateMovementNpcs(1);
  assert.equal(e.npcs[0].x, 3200, 'past the left edge reappears at the right');
}
{ // wrap down: worldH = 40 * 16 = 640
  const e = newEngine({ npcs: [cloud({ y: 639, props: { movement: true, direction: 'down', speed: 1 } })] });
  e.updateMovementNpcs(1);
  assert.equal(e.npcs[0].y, -16, 'past the bottom edge reappears at the top');
}
{ // wrap up
  const e = newEngine({ npcs: [cloud({ y: 0, props: { movement: true, direction: 'up', speed: 2 } })] });
  e.updateMovementNpcs(1);
  assert.equal(e.npcs[0].y, 640, 'past the top edge reappears at the bottom');
}

// MV47.3 interaction: Movement NPCs without dialogue never open an empty box
{
  const e = newEngine({ isKeyDown: () => true, player: { x: 320, y: 320, w: TS, h: TS }, npcs: [cloud()] });
  e.checkNPCCollisions();
  assert.deepEqual(e.narrative.calls, [], 'a cloud without dialogue opens nothing');
}
{
  const e = newEngine({ isKeyDown: () => true, player: { x: 320, y: 320, w: TS, h: TS }, npcs: [cloud({ props: { movement: true, direction: 'right', speed: 1, dialogue: 'Hi there' } })] });
  e.checkNPCCollisions();
  assert.deepEqual(e.narrative.calls, ['Hi there'], 'a Movement NPC with dialogue still talks');
}
{
  const e = newEngine({ isKeyDown: () => true, player: { x: 0, y: 0, w: TS, h: TS }, npcs: [{ id: 'f', type: 'npc', subtype: 'friendly', x: 0, y: 0, w: TS, h: TS, props: { name: 'NPC', dialogue: 'Hello!' } }] });
  e.checkNPCCollisions();
  assert.deepEqual(e.narrative.calls, ['Hello!'], 'friendly NPCs still talk');
}

// MV47.4 spawner: interval, cap, art and defaults
{
  const e = newEngine({ map: { width: 200, height: 40, entities: [spawnerEntity()] } });
  e.updateSpawners(1);
  assert.equal(e.npcs.length, 0, 'nothing before the interval');
  e.updateSpawners(1);
  assert.equal(e.npcs.length, 1, 'one cloud at the interval');
  const c = e.npcs[0];
  assert.equal(c.subtype, 'rr_cloud_move_2');
  assert.equal(c.tileId, 'Rocky-Roads-Clouds-Frame-2');
  assert.equal(c.x, 80);
  assert.equal(c.y, 96);
  assert.deepEqual(c.props, { movement: true, direction: 'right', speed: 1 });
  for (let i = 0; i < 10; i++) e.updateSpawners(1);
  assert.equal(e.npcs.filter(n => n.spawnerId === 's1').length, 2, 'never above Max Count');
}
{
  const e = newEngine({ map: { width: 200, height: 40, entities: [spawnerEntity({ npcType: 'nope' })] } });
  e.updateSpawners(10);
  assert.equal(e.npcs.length, 0, 'an unknown NPC type spawns nothing');
}
{ // a spawned cloud moves and wraps like a placed one
  const e = newEngine({ map: { width: 200, height: 40, entities: [spawnerEntity({ interval: 1, maxSpawn: 1 })] } });
  e.updateSpawners(1);
  const before = e.npcs[0].x;
  e.updateMovementNpcs(1);
  assert.equal(e.npcs[0].x, before + TS, 'spawned cloud moves right at 1 tile/s');
  assert.equal(e.npcs[0].props.movement, true);
  e.isKeyDown = () => true;
  e.player = { x: e.npcs[0].x, y: e.npcs[0].y, w: TS, h: TS };
  e.checkNPCCollisions();
  assert.deepEqual(e.narrative.calls, [], 'spawned clouds never open dialogue, even with the player on them');
}

// Decimal speed and native pixel scale for Movement NPCs
{
  const e = newEngine({ npcs: [cloud({ props: { movement: true, direction: 'right', speed: 0.5 } })] });
  e.updateMovementNpcs(1);
  assert.equal(e.npcs[0].x, 320 + 8, 'speed 0.5 tiles/s moves 8px in one second');
}
{
  const e = newEngine({ tileSize: 16 });
  const n = cloud();
  e.sizeMovementNpc(n);
  assert.equal(n.w, 64, '64 art px at 16px tiles = 64px');
  assert.equal(n.h, 16);
}
{
  const e = newEngine({ tileSize: 32 });
  const n = cloud({ subtype: 'rr_cloud_move_3' });
  e.sizeMovementNpc(n);
  assert.equal(n.w, 128, 'each art pixel is tileSize / 16 px, so 4 cells wide at 32px');
  assert.equal(n.h, 32, 'and 1 cell tall');
}
{
  const e = newEngine({ tileSize: 16 });
  const friendly = { id: 'f', type: 'npc', subtype: 'friendly', x: 0, y: 0, w: TS, h: TS, props: { name: 'NPC' } };
  e.sizeMovementNpc(friendly);
  assert.equal(friendly.w, TS, 'non-movement NPCs keep their size');
}
{
  const e = newEngine({ tileSize: 16, map: { width: 200, height: 40, entities: [spawnerEntity({ interval: 1, maxSpawn: 1 })] } });
  e.updateSpawners(1);
  assert.equal(e.npcs[0].w, 64, 'spawned clouds use the same native size');
  assert.equal(e.npcs[0].h, 16);
}
{
  const fs = await import('node:fs');
  const read = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.ok(read('../export/templates/renderer.js.tpl').includes("ent.props?.movement !== undefined) { this.drawTile(ent.tileId, ex, ey, ts, ts, undefined, false, ts / 16); }"), 'renderer draws Movement NPC art at native pixel scale');
  assert.ok(read('../editor/rendering-worker.js').includes("(ent.type === 'npc' && ent.props?.movement !== undefined)) ? tileSize / 16 : 0"), 'editor draws Movement NPC art at native pixel scale');
  const props = read('../editor/properties-panel.js');
  assert.ok(props.includes("commitOnBlurNumber({ value: ent.props.speed ?? 1, step: 0.1, allowZero: true, onCommit: v => updateProp('speed', Math.min(10, v)) })"), 'speed accepts decimals and zero, capped at 10');
  assert.ok(read('../editor/commit-on-blur-number.js').includes('allowZero ? next >= 0 : next > 0'), 'shared number box can allow zero');
}

console.log('movement-npcs: all checks passed');
