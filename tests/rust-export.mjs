import assert from 'node:assert/strict';
import { buildRustProjectFiles, RUST_EXPORT_VERSIONS } from '../export/rust-export.js';
import { getExportResolution, fitWorldToWindow } from '../export/export-resolution.js';

const level = {
  id: 'level-one', name: 'Start', width: 2, height: 1, tileSize: 16,
  bgColor: '#123456', editorOnly: 'drop me',
  layers: [{
    id: 'ground-layer', type: 'tile', visible: true,
    data: [['ground-tile', null]], scrollSpeedX: 1, scrollSpeedY: 1,
    editorSelection: [1, 2]
  }],
  entities: [{ id: 'spawn', type: 'spawnpoint', x: 16, y: 0, tileId: null, script: 'editor-only' }],
  narrativeNodes: [{ id: 'dialogue', text: 'editor-only' }]
};
const mapData = {
  project: { name: 'A Test Game', activeLevelId: level.id, levels: [level] },
  atlas: {
    files: ['atlas_0.png'],
    mapping: { 'ground-tile': { ax: 2, ay: 2, aw: 16, ah: 16, atlasIndex: 0 } },
    atlasWidth: 4096, atlasHeight: 64
  },
  tileFlags: { 'ground-tile': { solid: true } },
  sprites: [{ dataUrl: 'editor-only-image' }],
  editorZoom: 4
};

assert.equal(RUST_EXPORT_VERSIONS.macroquad, '0.4.14');
const native = buildRustProjectFiles({ name: '9 / Rust Game', mapData, format: 'rust' });
assert.equal(native.crate, 'game_9_rust_game');
assert.equal(native.files['Cargo.toml'].includes('macroquad = "=0.4.14"'), true);
assert.equal(native.files['rust-toolchain.toml'].includes('1.85.0'), true);
assert(native.files['src/simulation.rs'].includes('fn solid_at'));
assert(native.files['src/main.rs'].includes('sim.step(&map, &level, input, 1.0/60.0)'));
assert(native.files['src/bin/fixtures.rs'].includes('sim.step(map,level'));
const nativeMap = JSON.parse(native.files['map.json']);
assert.equal(nativeMap.runtimeSchemaVersion, 1);
assert.equal(nativeMap.project.levels[0].layers[0].data[0][0], 'ground-tile');
assert.equal('editorOnly' in nativeMap.project.levels[0], false);
assert.equal('editorSelection' in nativeMap.project.levels[0].layers[0], false);
assert.equal('narrativeNodes' in nativeMap.project.levels[0], false);
assert.equal('sprites' in nativeMap, false);
assert.equal(native.files['index.html'], undefined);

const wasm = buildRustProjectFiles({
  name: 'A Test Game', mapData, format: 'wasm', loaderSource: 'function load() {}',
  macroquadLicense: 'MIT license text'
});
assert(wasm.files['index.html'].includes('load("game.wasm")'));
assert(wasm.files['build-wasm.sh'].includes('wasm32-unknown-unknown'));
assert.equal(wasm.files['mq_js_bundle.js'], 'function load() {}');
assert.equal(wasm.files['licenses/macroquad/LICENSE-MIT.txt'], 'MIT license text');
assert(wasm.files['WASM.md'].includes('does not contain a compiled WASM binary'));

// Export Zoom 0.5 + Map Zoom 400%: 240x135 world crop, 960x540 render surface.
{
  const zoomed = buildRustProjectFiles({
    name: 'Zoomed', format: 'rust',
    mapData: { ...mapData, project: { ...mapData.project, exportZoom: 0.5 }, editorZoom: 4 }
  });
  const source = zoomed.files['src/main.rs'];
  assert(source.includes('const WORLD_VIEWPORT_WIDTH: f32 = 240.0;'), 'camera covers 240 world pixels');
  assert(source.includes('const WORLD_VIEWPORT_HEIGHT: f32 = 135.0;'), 'camera covers 135 world pixels');
  assert(source.includes('const RENDER_WIDTH: i32 = 960;') && source.includes('const RENDER_HEIGHT: i32 = 540;'), 'surface is 960x540');
  assert(source.includes('window_width: RENDER_WIDTH,') && source.includes('window_height: RENDER_HEIGHT,'), 'window opens at the render surface size');
  const zoomedMap = JSON.parse(zoomed.files['map.json']);
  assert.deepEqual(zoomedMap.project.resolution, getExportResolution(0.5, 4));
  assert.equal(zoomedMap.project.exportZoom, 0.5);
  assert(zoomed.files['README.md'].includes('240\u00D7135') && zoomed.files['README.md'].includes('960\u00D7540'));

  // A resized window must not stretch the crop or reveal extra world.
  assert(!source.includes('Camera2D'), 'no window-stretching Camera2D');
  assert(source.includes('View::fit_window()') && source.includes('(width / WORLD_VIEWPORT_WIDTH).min(height / WORLD_VIEWPORT_HEIGHT)'), 'uniform letterbox scale');
  assert(source.includes('draw_rectangle(view_right, view.top'), 'letterbox bars cover everything outside the crop');
  assert(!/WORLD_VIEWPORT_(WIDTH|HEIGHT)\)\.max\(0\.0\)\)\s*\.floor\(\)/.test(source), 'camera is not floored to world pixels (the followed player would wobble)');

  // Movement is read from map.json in 32px reference space, never hard-coded per tile.
  assert(!/(gravity|vy|walk|jump|speed|fall)[^;\n]*tile_size \* \d+(\.\d+)?/.test(source), 'no hard-coded tile-relative velocities');
  const simulation = zoomed.files['src/simulation.rs'];
  assert(simulation.includes('physics_scale = ts /'), 'physics scale from tile size');
  assert(simulation.includes('walk_speed') && simulation.includes('jump_speed') && simulation.includes('max_fall_speed'));
}

{
  const a = getExportResolution(0.5, 4);
  assert.deepEqual(
    { ...fitWorldToWindow(960, 540, a), viewWidth: undefined, viewHeight: undefined },
    { scale: 4, left: 0, top: 0, viewWidth: undefined, viewHeight: undefined });
  const wide = fitWorldToWindow(1280, 540, a);
  assert.equal(wide.scale, 4); assert.equal(wide.left, 160); assert.equal(wide.top, 0);
  const tall = fitWorldToWindow(960, 800, a);
  assert.equal(tall.scale, 4); assert.equal(tall.left, 0); assert.equal(tall.top, 130);
  assert.deepEqual(getExportResolution(null, 0), getExportResolution(1, 1), 'unset zoom values fall back to 1x');
}

// Physics block: character config lookup by tile-id prefix, then default.
{
  const withPlayer = (tileId, configs) => JSON.parse(buildRustProjectFiles({
    name: 'P', format: 'rust',
    mapData: {
      ...mapData, characterConfigs: configs,
      project: { ...mapData.project, levels: [{ ...level, entities: [{ id: 'pl', type: 'player', x: 0, y: 0, tileId }] }] }
    }
  }).files['map.json']).physics;
  const configs = { default: { walkSpeed: 200, jumpForce: -420 }, character_pink: { walkSpeed: 250, jumpForce: -380, gravityScale: 0.9 } };
  assert.deepEqual(withPlayer('character_pink_idle', configs),
    { referenceTileSize: 32, gravity: 800, maxFallSpeed: 800, gravityScale: 0.9, walkSpeed: 250, jumpForce: -380, resistance: 0.7 });
  assert.equal(withPlayer('character_beige_idle', configs).walkSpeed, 200);
  assert.equal(withPlayer('anything', undefined).jumpForce, -420);
}

console.log('rust-export: deterministic runtime schema and Rust/WASM package contents passed');
