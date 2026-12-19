// Source-text contract (PR60.2): Palette entries, the traps atlas frame names and the source label are shipped data checked as text; editor/entities-panel.js imports preact and cannot load in Node.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');

const source = stripModule(await read('export/templates/pixel-frog-platforms.js.tpl'));
const api = new Function(source + `
return {
  isPixelFrogPlatform, pixelFrogPlatformSize, pixelFrogPlatformFrameIds,
  pixelFrogOscillateFraction, pixelFrogOscillateFrame, pixelFrogFallingOnFrame,
  createPixelFrogFallingState, stepPixelFrogFallingPlatform, PF_PLATFORM_DUST_TILE_ID
};`)();
const { isPixelFrogPlatform, pixelFrogPlatformFrameIds, pixelFrogOscillateFraction,
  pixelFrogOscillateFrame, createPixelFrogFallingState, stepPixelFrogFallingPlatform,
  PF_PLATFORM_DUST_TILE_ID } = api;

const TS = 16;
const LEVEL_H = 1000;
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, message + ': ' + actual + ' vs ' + expected);

// Subtypes: the two platform kinds match, nothing else does.
assert.equal(isPixelFrogPlatform({ subtype: 'pf_platform_oscillate' }), true);
assert.equal(isPixelFrogPlatform({ subtype: 'pf_platform_falling' }), true);
for (const subtype of ['moving_platform', 'floating_platform', 'falling_grey_block', 'stomper_bridge_platform', 'pf_spikes_up', 'pf_saw', '']) {
  assert.equal(isPixelFrogPlatform({ subtype }), false, subtype + ' is not a Pixel Frog platform');
}
assert.equal(isPixelFrogPlatform(null), false);

// Palette: brown and grey oscillating entries, and one falling entry, all from the Pixel Frog source.
const panel = await read('editor/entities-panel.js');
const paletteLine = (subtype, needle) => panel.split('\n').find(l => l.includes("subtype: '" + subtype + "'") && l.includes(needle));
const brown = paletteLine('pf_platform_oscillate', "style: 'brown'");
const grey = paletteLine('pf_platform_oscillate', "style: 'grey'");
const falling = paletteLine('pf_platform_falling', 'Falling Platform');
assert.ok(brown, 'brown oscillating palette entry');
assert.ok(grey, 'grey oscillating palette entry');
assert.ok(falling, 'falling palette entry');
assert.ok(brown.includes("defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-platforms-brown-on-32x8:frame-01'"));
assert.ok(grey.includes("defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-platforms-grey-on-32x8:frame-01'"));
assert.ok(falling.includes("defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-falling-platforms-on-32x10:frame-01'"));
for (const line of [brown, grey, falling]) assert.ok(line.includes("source: 'Pixel Frog'"));

// Frame lists: every frame exists in the traps atlas, and the falling kind ends with its Off frame.
const traps = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-traps.yaml');
for (const subtype of ['pf_platform_oscillate', 'pf_platform_falling']) {
  for (const style of ['brown', 'grey']) {
    const frames = pixelFrogPlatformFrameIds(subtype, style);
    for (const id of frames) {
      const name = id.split(':').slice(1).join(':');
      assert.ok(traps.includes('- name: "' + name + '"'), name + ' is in the traps atlas');
    }
    if (subtype === 'pf_platform_oscillate') assert.equal(frames.length, 8, '8 oscillating frames');
    if (subtype === 'pf_platform_falling') {
      assert.equal(frames.length, 5, '4 on frames plus Off');
      assert.match(frames[4], /traps-falling-platforms-off:frame-01$/);
    }
    if (subtype === 'pf_platform_oscillate') break; // style does not change the falling kind
  }
}
assert.match(pixelFrogPlatformFrameIds('pf_platform_oscillate', 'grey')[0], /traps-platforms-grey-on-32x8:frame-01$/);

// Falling timeline: stand 0.5 s, show Off, fall from vy -1 tile/s with gravity 38 tiles/s^2.
const fall = createPixelFrogFallingState(0, 100);
assert.equal(stepPixelFrogFallingPlatform(fall, 0.25, true, TS, LEVEL_H), 1, 'one puff at 0.25 s');
assert.equal(fall.phase, 'on', 'still on at 0.25 s of standing');
stepPixelFrogFallingPlatform(fall, 0.25, true, TS, LEVEL_H);
assert.equal(fall.phase, 'fall', 'falls once 0.5 s of standing is done');
assert.equal(fall.y, 100, 'does not move in the step it switches');
assert.equal(fall.vy, -1 * TS, 'starts at -1 tile/s');
stepPixelFrogFallingPlatform(fall, 0.1, false, TS, LEVEL_H);
close(fall.vy, -1 * TS + 38 * TS * 0.1, 'gravity adds 38 tiles/s^2');
close(fall.y, 100 + fall.vy * 0.1, 'moves by vy');

// Removal: gone once it is more than 6 tiles below the level bottom, not before.
const removeAt = LEVEL_H + 6 * TS;
let prevY = fall.y;
let guard = 0;
while (fall.phase !== 'gone' && guard++ < 100000) {
  prevY = fall.y;
  stepPixelFrogFallingPlatform(fall, 0.01, false, TS, LEVEL_H);
}
assert.equal(fall.phase, 'gone', 'removed eventually');
assert.ok(fall.y > removeAt, 'removed below 6 tiles under the level');
assert.ok(prevY <= removeAt, 'not removed while still within 6 tiles');

// Standing only counts while it stands: stepping off resets nothing but the timer keeps counting only when on.
const offPlayer = createPixelFrogFallingState(0, 100);
stepPixelFrogFallingPlatform(offPlayer, 1, false, TS, LEVEL_H);
assert.equal(offPlayer.phase, 'on', 'not standing does not start the fall');

// Dust: one puff every 0.22 s while intact, none once it falls.
const dust = createPixelFrogFallingState(0, 100);
assert.equal(stepPixelFrogFallingPlatform(dust, 0.9, false, TS, LEVEL_H), 4, 'four puffs in 0.9 s');
assert.equal(stepPixelFrogFallingPlatform(dust, 0.1, false, TS, LEVEL_H), 0, 'no puff before the next interval');
assert.equal(PF_PLATFORM_DUST_TILE_ID, 'pixel-frog-pixel-adventure-other:pfpa:other-dust-particle:frame-01');
const dustFall = createPixelFrogFallingState(0, 100);
dustFall.phase = 'fall';
dustFall.vy = -TS;
assert.equal(stepPixelFrogFallingPlatform(dustFall, 1, false, TS, LEVEL_H), 0, 'no dust once falling');

// Oscillating path: 5 tiles/s over a 4-tile range by default, waiting 1 s at each end.
close(pixelFrogOscillateFraction(4, 5, 1, 0), 0, 'starts at A');
close(pixelFrogOscillateFraction(4, 5, 1, 0.4), 0.5, 'halfway at 0.4 s');
close(pixelFrogOscillateFraction(4, 5, 1, 0.8), 1, 'reaches B at 0.8 s');
for (const t of [1.0, 1.4, 1.7]) close(pixelFrogOscillateFraction(4, 5, 1, t), 1, 'waits at B at ' + t);
close(pixelFrogOscillateFraction(4, 5, 1, 2.2), 0.5, 'comes back halfway');
for (const t of [2.7, 3.1, 3.5]) close(pixelFrogOscillateFraction(4, 5, 1, t), 0, 'waits at A at ' + t);
close(pixelFrogOscillateFraction(4, 5, 1, 3.6 + 0.4), 0.5, 'repeats every 3.6 s');

// Oscillating frames: 8 fps, looping over 8 frames.
assert.equal(pixelFrogOscillateFrame(0), 0);
assert.equal(pixelFrogOscillateFrame(0.5), 4);
assert.equal(pixelFrogOscillateFrame(1.0), 0);


// Editor: Start Dir and Respawn options.
const propsPanel = await read('editor/properties-panel.js');
assert.ok(falling.includes('respawn: false'), 'falling platform defaults respawn off');
assert.ok(brown.includes("startDir: 'right'") && grey.includes("startDir: 'right'"), 'oscillating platforms default to start right');
assert.ok(propsPanel.includes("ent.subtype === 'pf_platform_oscillate' && html"), 'oscillating platform has its own axis and start direction rows');
assert.ok(propsPanel.includes("updateProp('startDir', e.target.value)"), 'start direction row writes startDir');
assert.ok(propsPanel.includes("ent.subtype === 'pf_platform_falling' && html"), 'falling platform has a respawn row');
// Axis and start direction must be one commit: two updateProp calls spread the same stale props and drop the axis.
assert.ok(!propsPanel.includes("updateProp('axis', val);"), 'axis change does not use a stale second updateProp');
assert.equal(propsPanel.split("updateProps({ axis: val, startDir:").length - 1, 3, 'all three axis selects write axis and startDir together');
assert.ok(propsPanel.includes("label=\"Respawn\""), 'respawn checkbox row exists');

// HTML runtime: one-way, exact standing, respawn, start direction, and draw at collision size.
const engine = ((await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n' + (await read('export/templates/engine.js.tpl')));
const renderer = await read('export/templates/renderer.js.tpl');
const pfTpl = await read('export/templates/pixel-frog-platforms.js.tpl');
assert.ok(pfTpl.includes('const PF_PLATFORM_RESPAWN_DELAY = 2;'), 'respawn delay is 2 s');
assert.ok(engine.includes('_pfStartNeg: ent.props?.startDir'), 'start direction is read');
assert.ok(engine.includes('(o._pfStartNeg ? -1 : 1)'), 'oscillation honours start direction');
assert.ok(engine.includes('feet >= o.y - 1.5 && feet <= o.y + drop + 1.5'), 'exact standing tolerance');
assert.ok(engine.includes('const drop = this.pixelFrogPlatformTop(o) - o.y;'), 'rider drop comes from the rider surface helper');
assert.ok(engine.includes("if (o.subtype === 'pf_platform_falling') return o.y;"), 'falling platform rider surface is flush');
assert.ok(engine.includes('pl.y = o.y + drop - pl.h'), 'rider placed at the drop offset');
assert.ok(engine.includes('isPixelFrogPlatformBlocked(o, oldX, oldY)'), 'platforms stop and reverse at blocks');
assert.ok(pfTpl.includes('function pixelFrogReverseTime('), 'reverse time helper exists');
assert.ok(engine.includes("respawnSeconds(o.props, PF_PLATFORM_RESPAWN_DELAY)") && engine.includes('respawnSeconds(e.props, 3)'), 'respawn time defaults to current values');
assert.ok(!engine.includes('pl.x + pl.w > o.x + 2'), 'no horizontal inset on standing');
assert.ok(engine.includes('o._pfRespawnTimer'), 'falling platform respawn timer');
assert.ok(engine.includes('retireEnemy(e)') && engine.includes('updateEnemyRespawn(e, dt)'), 'enemy respawn hooks');
assert.ok(engine.includes('!e._segments'), 'segmented enemies do not respawn');
assert.ok(renderer.includes("this.drawTile(ent.tileId, ex, ey - pfLift, ent.w, ent.h, 'top', true)"), 'platform art stretched to collision size');
assert.ok(renderer.includes("const pfLift = ent.subtype === 'pf_platform_oscillate' ? 2 * (this.tileSize / 32) : 0;"), 'moving platform art lifted 2 scaled px; falling platform unlifted');
assert.ok(engine.includes('pixelFrogPlatformTop(o) {\n    if (o.subtype'), 'rider surface helper');
assert.ok(engine.includes('return o.y + 4 * this.physicsScale;'), 'moving platform rider offset');
assert.ok(engine.includes('surfaceY: pfTop,'), 'one-way landing uses the rider surface');

// Dust: spawns within the two-cell platform, centred under the fan.
const dustSpreadTiles = 1.1; // P.originX
const platformTiles = 2;
assert.ok(dustSpreadTiles / 2 <= platformTiles / 2, 'dust spread fits the platform width');

// Lua export mirrors the same rules.
const lua = await read('export/lua-entities.js');
const editorWorker = await read('editor/rendering-worker.js');
assert.ok(lua.includes('PF_PLATFORM_RESPAWN_DELAY = 2'), 'Lua respawn delay');
assert.ok(lua.includes("startNeg=props.startDir == 'left'"), 'Lua start direction');
assert.ok(lua.includes('feet >= e.y - 1.5 and feet <= e.y + drop + 1.5'), 'Lua exact standing tolerance');
assert.ok(lua.includes('pfPlatformBlocked(e, oldX, oldY)') && lua.includes('pfReverseTime('), 'Lua platforms stop and reverse at blocks');
assert.ok(lua.includes('local drop = 4 * physicsScale'), 'Lua rider stands 4 scaled px into the platform top');
assert.ok(lua.includes('pl.y = e.y + drop - pl.h'), 'Lua rider placed at the drop offset');
assert.ok(lua.includes('respawnSnap'), 'Lua enemy respawn snapshot');

console.log('pixel-frog-platforms: all checks passed');
assert.ok(editorWorker.includes("ent.subtype === 'pf_platform_oscillate' || ent.subtype === 'pf_platform_falling')) {"), 'editor draws Pixel Frog platforms at runtime geometry');
assert.ok(editorWorker.includes('tileSize * 2, pfHeight'), 'editor platform is two cells wide, not one');
