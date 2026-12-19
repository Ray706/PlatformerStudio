import { buildLuaEntities } from '../export/lua-entities.js';
import { buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { readFile, writeFile } from 'node:fs/promises';
import pathModule from 'node:path';
import { fileURLToPath } from 'node:url';

// PR30.7 animation-frame parity (HTML side). Usage: node tests/anim-frame-parity-html.mjs <luaOutDir>
// Writes map.lua/entities.lua/physics.lua with the same entity animation table the cases use, then
// prints the frame each case resolves to through the real Engine.resolveEntityTileId. The Python driver
// (tests/lua-anim-frame-parity.py) resolves the same entities through Entities.resolveTile on Lua 5.5.
// The HTML side reads the entity's animTimer, not the wall clock, so the frames are deterministic.
const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const compileTemplate = async (relative, exportName, args = [], values = []) => {
  const hazards = (await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-hazards.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-platforms.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-surfaces.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-traps.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-saws.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-fruit.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-boxes.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-heads.js.tpl')) + '\n' + (await read('export/templates/engine-rules.js.tpl') + '\n' + await read('export/templates/recording.js.tpl')) + '\n';
  const engineMixins = (await read('export/templates/engine-input.js.tpl')) + '\n' + (await read('export/templates/engine-director.js.tpl')) + '\n' + (await read('export/templates/engine-overworld.js.tpl')) + '\n' + (await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n';
  const source = (hazards + engineMixins + await read(relative))
    .replace(/^import .*;[ \t]*$/gm, '')
    .replace(/^\s*export\s+/gm, '');
  return new Function(...args, source + '\nreturn ' + exportName + ';')(...values);
};
const PhysicsCore = await compileTemplate('export/templates/physics-core.js.tpl', 'PhysicsCore');
const Engine = await compileTemplate('export/templates/engine.js.tpl', 'Engine', ['PhysicsCore'], [PhysicsCore]);

// One generic test entity family: 3-frame idle, 2-frame walk, 3-frame death. Tile IDs are not renamed by this test.
const PARENT = 'Test_Anim';
const ENTITY_ANIMATIONS = {
  [PARENT]: { idle: ['Test_Anim_idle1', 'Test_Anim_idle2', 'Test_Anim_idle3'], walk: ['Test_Anim_walk1', 'Test_Anim_walk2'], run: ['Test_Anim_run1', 'Test_Anim_run2', 'Test_Anim_run3'], death: ['Test_Anim_death1', 'Test_Anim_death2', 'Test_Anim_death3'] },
};
const TILE_IDS = Object.entries(ENTITY_ANIMATIONS[PARENT]).flatMap(([state, ids]) => ids.map(id => ({ id, parent: PARENT, state })));
const sprites = [{ id: PARENT, tiles: TILE_IDS }];

// Cases: state, animTimer (seconds), props. Frame boundaries are 150 ms (walk/idle/death), 150/1.75 ms (run), or props.animationFrameMs.
const CASES = [
  { name: 'idle frame 0 at 0 s', state: 'idle', t: 0 },
  { name: 'idle frame 0 just before 150 ms', state: 'idle', t: 0.149 },
  { name: 'idle frame 1 at 150 ms', state: 'idle', t: 0.15 },
  { name: 'idle frame 2 at 300 ms', state: 'idle', t: 0.3 },
  { name: 'idle loops to frame 0 at 450 ms', state: 'idle', t: 0.45 },
  { name: 'idle loops to frame 1 at 600 ms', state: 'idle', t: 0.6 },
  { name: 'walk frame 1 at 150 ms', state: 'walk', t: 0.15 },
  { name: 'walk loops to frame 0 at 300 ms', state: 'walk', t: 0.3 },
  { name: 'run at 0.1 s uses 85.7 ms frames (frame 1)', state: 'run', t: 0.1 },
  { name: 'run at 0.2 s uses 85.7 ms frames (frame 2)', state: 'run', t: 0.2 },
  { name: 'run at 0.3 s uses 85.7 ms frames (frame 0)', state: 'run', t: 0.3 },
  { name: 'animationFrameMs 100 override at 0.25 s (frame 2)', state: 'idle', t: 0.25, props: { animationFrameMs: 100 } },
  { name: 'death frame 0 at 0 s', state: 'death', t: 0 },
  { name: 'death frame 1 at 150 ms', state: 'death', t: 0.15 },
  { name: 'death frame 2 at 300 ms', state: 'death', t: 0.3 },
  { name: 'death holds the last frame at 450 ms', state: 'death', t: 0.45 },
  { name: 'death holds the last frame at 3 s', state: 'death', t: 3 },
];

const engine = Object.create(Engine.prototype);
Object.assign(engine, { entityAnimations: ENTITY_ANIMATIONS, fxAnimations: {}, tileSize: 16, renderer: {}, _directorControlled: false });
const results = CASES.map(c => {
  const ent = { subtype: 'test_anim', state: c.state, animTimer: c.t, props: c.props || {}, tileId: 'Test_Anim_idle1', baseTileId: 'Test_Anim_idle1' };
  return { name: c.name, state: c.state, t: c.t, props: c.props || {}, html: engine.resolveEntityTileId(ent) };
});

const W = 4, H = 4, TS = 16;
const data = Array.from({ length: H }, () => Array(W).fill(null));
const md = { tileSize: TS, width: W, height: H, layers: [{ name: 'bg', visible: true, type: 'tile', data }],
  tileFlags: {}, atlas: { files: [], mapping: {} }, sprites, project: {},
  entities: [], entityAnimations: ENTITY_ANIMATIONS, fxAnimations: {}, entityFxDefaults: {}, bgColor: '#000000', editorZoom: 1 };
const outDir = process.argv[2];
if (outDir) {
  await writeFile(outDir + '/entities.lua', buildLuaEntities(md));
  await writeFile(outDir + '/map.lua', buildLuaMap(md));
  await writeFile(outDir + '/physics.lua', buildLuaPhysics());
}
console.log(JSON.stringify({ cases: results }));
