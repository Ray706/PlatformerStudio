// Source-text contract (PR60.2): Palette entries, atlas frame names and the exporter subtype are shipped file wiring; editor/entities-panel.js imports preact and cannot load in Node.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-6, label + ': ' + actual + ' !== ' + expected);
const TS = 16;
const DT = 0.01;

const traps = stripModule(await read('export/templates/pixel-frog-traps.js.tpl'));
const api = new Function(traps + '\nreturn { PF_FIRE, PF_TRAP_FRAMES, isPixelFrogTrap, isPixelFrogSolidTrap, pixelFrogTrapSize, pixelFrogTrapDrawRect, pixelFrogTrapFrameId, createPixelFrogFireState, stepPixelFrogFire, pixelFrogFireTouched, pixelFrogFireFrameId, pixelFrogFireFlameRect, pixelFrogFireBurns, pixelFrogFireSide, pixelFrogFireHurtRect, pixelFrogTrapPlacement };')();

// Run for a number of seconds, with a fixed touch flag.
const advance = (state, seconds, touched = false) => {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) api.stepPixelFrogFire(state, DT, touched);
};

// Constants.
assert.equal(api.PF_FIRE.armSeconds, 1);
assert.equal(api.PF_FIRE.onSeconds, 2);
assert.equal(api.PF_FIRE.hitSeconds, 0.3);
assert.equal(api.PF_FIRE.fps, 8);

// Base: one tile, solid, a trap.
const size = api.pixelFrogTrapSize('pf_fire', TS);
close(size.w, TS, 'base width');
close(size.h, TS, 'base height');
const fire = { subtype: 'pf_fire', x: 100, y: 200, w: size.w, h: size.h };
assert.equal(api.isPixelFrogTrap(fire), true);
assert.equal(api.isPixelFrogSolidTrap(fire), true, 'base is solid');
assert.equal(api.isPixelFrogSolidTrap({ subtype: 'pf_arrow' }), false, 'arrow stays non-solid');
assert.equal(api.isPixelFrogSolidTrap({ subtype: 'pf_spiked_ball' }), false, 'ball stays non-solid');

// Art: 1 x 2 tiles, bottom aligned to the base.
const art = api.pixelFrogTrapDrawRect(fire, TS);
close(art.w, TS, 'art width');
close(art.h, 2 * TS, 'art height');
close(art.y + art.h, fire.h, 'art bottom sits on the base bottom');

// Idle: no arming without a touch, Off frame.
const s = api.createPixelFrogFireState();
advance(s, 5, false);
assert.equal(s.phase, 'idle');
assert.equal(api.pixelFrogFireFrameId(s), api.PF_TRAP_FRAMES.fireOff);
assert.equal(api.pixelFrogTrapFrameId('pf_fire', s), api.PF_TRAP_FRAMES.fireOff);

// Touch arms it: 1 s arming, then 2 s On, then Idle.
api.stepPixelFrogFire(s, DT, true);
assert.equal(s.phase, 'arming');
advance(s, 0.9);
assert.equal(s.phase, 'arming', 'still arming at 0.9 s');
advance(s, 0.2);
assert.equal(s.phase, 'on', 'On by 1.1 s');
advance(s, 1.7);
assert.equal(s.phase, 'on', 'still On at 2.8 s after the touch');
advance(s, 0.4);
assert.equal(s.phase, 'idle', 'Idle again after the 2 s On window');

// A touch during arming or On does nothing.
const a = api.createPixelFrogFireState();
api.stepPixelFrogFire(a, DT, true);
advance(a, 0.5, true);
advance(a, 0.6, false);
assert.equal(a.phase, 'on', 'a touch during arming does not restart it');
const b = api.createPixelFrogFireState();
api.stepPixelFrogFire(b, DT, true);
advance(b, 1.5);
advance(b, 1.0, true);
assert.equal(b.phase, 'on', 'a touch during On does not extend it');
advance(b, 0.6);
assert.equal(b.phase, 'idle', 'ends at the original 3 s mark');

// Hit frames play over the first 0.3 s of arming, then the Off frame.
const h = api.createPixelFrogFireState();
api.stepPixelFrogFire(h, DT, true);
h.timer = 0.1;
assert.equal(api.pixelFrogFireFrameId(h), api.PF_TRAP_FRAMES.fireHit[0], 'hit frame 1');
h.timer = 0.2;
assert.equal(api.pixelFrogFireFrameId(h), api.PF_TRAP_FRAMES.fireHit[1], 'hit frame 2');
h.timer = 0.5;
assert.equal(api.pixelFrogFireFrameId(h), api.PF_TRAP_FRAMES.fireOff, 'Off after the hit');

// On frames cycle through 3 frames at 8 fps.
const o = { phase: 'on', timer: 0 };
o.timer = 0.1; assert.equal(api.pixelFrogFireFrameId(o), api.PF_TRAP_FRAMES.fireOn[0]);
o.timer = 0.2; assert.equal(api.pixelFrogFireFrameId(o), api.PF_TRAP_FRAMES.fireOn[1]);
o.timer = 0.4; assert.equal(api.pixelFrogFireFrameId(o), api.PF_TRAP_FRAMES.fireOn[0], 'cycle wraps');

// Flame: one tile above the base, on its top edge, centred.
const flame = api.pixelFrogFireFlameRect(fire, TS);
close(flame.w, TS, 'flame width');
close(flame.h, TS, 'flame height');
close(flame.y + flame.h, fire.y, 'flame sits on the base top edge');

// Lethal only while On, and only inside the flame.
const inside = { x: flame.x + 2, y: flame.y + 4, w: 6, h: 6 };
const far = { x: 400, y: 400, w: 10, h: 10 };
const on = { phase: 'on', timer: 0 };
const idle = api.createPixelFrogFireState();
const arming = { phase: 'arming', timer: 0.5 };
assert.equal(api.pixelFrogFireBurns(on, fire, inside, TS), true, 'On burns inside the flame');
assert.equal(api.pixelFrogFireBurns(on, fire, far, TS), false, 'On does not burn outside the flame');
assert.equal(api.pixelFrogFireBurns(on, fire, null, TS), false, 'no rider');
assert.equal(api.pixelFrogFireBurns(arming, fire, inside, TS), false, 'arming is not lethal');
assert.equal(api.pixelFrogFireBurns(idle, fire, inside, TS), false, 'idle is not lethal');

// Touch: a rider on the base (or just beside it) arms the fire; a distant rider does not.
const onBase = { x: 100, y: 190, w: 10, h: 10 };
assert.equal(api.pixelFrogFireTouched(fire, onBase), true, 'standing on the base touches');
assert.equal(api.pixelFrogFireTouched(fire, far), false, 'far rider does not touch');
assert.equal(api.pixelFrogFireTouched(fire, null), false, 'no rider does not touch');

// Atlas frames, palette entry, and exporter wiring.
const yaml = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-traps.yaml');
for (const name of ['pfpa:traps-fire-off:frame-01', 'pfpa:traps-fire-on-16x32:frame-03', 'pfpa:traps-fire-hit-16x32:frame-04']) {
  assert.ok(yaml.includes('"' + name + '"'), 'atlas frame ' + name);
}
const panel = await read('editor/entities-panel.js');
assert.ok(panel.includes("subtype: 'pf_fire'"), 'palette entry');
assert.ok(panel.includes("subtype: 'pf_fire', label: 'Pixel Frog Fire', icon: '🔥', defaultProps: { score: 0 }, defaultTileId: 'pixel-frog-pixel-adventure-traps:pfpa:traps-fire-off:frame-01'"), 'palette shows the Off frame');
assert.ok(panel.includes("subtype: 'rr_fire'") || panel.includes("subtype: 'rr_flame'") || panel.includes("'rr_fire'"), 'Rocky Roads fire entries still present');
const exporter = await read('export/exporter.js');
assert.ok(exporter.includes("'pf_fire'"), 'exporter subtype');
assert.ok(exporter.includes("'traps-fire-off:frame-01'"), 'exporter Off frame');
assert.ok(exporter.includes('traps-fire-on-16x32:frame-0'), 'exporter On frames');
assert.ok(exporter.includes('traps-fire-hit-16x32:frame-0'), 'exporter hit frames');
const engine = ((await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n' + (await read('export/templates/engine.js.tpl')));
assert.ok(engine.includes('isPixelFrogFire(o)'), 'engine updates the fire');
assert.ok(engine.includes('isPixelFrogFire(ent) ? createPixelFrogFireState()'), 'engine creates the fire state');

// Hurt zone: only the single cell on the fire's outward side. Every other cell, including the base's own, is safe.
for (const subtype of ['pf_fire', 'pf_fire_right', 'pf_fire_down', 'pf_fire_left']) {
  const side = api.pixelFrogFireSide({ subtype });
  const cell = { x: 200, y: 200 };
  const size = api.pixelFrogTrapSize(subtype, TS);
  const at = api.pixelFrogTrapPlacement(subtype, cell, size, TS);
  const f = { subtype, x: at.x, y: at.y, w: size.w, h: size.h };
  const on = { phase: 'on', timer: 0 };
  const centre = (c) => ({ x: c.x + TS / 2 - 2, y: c.y + TS / 2 - 2, w: 4, h: 4 });
  const cells = {
    own: cell,
    above: { x: cell.x, y: cell.y - TS }, below: { x: cell.x, y: cell.y + TS },
    left: { x: cell.x - TS, y: cell.y }, right: { x: cell.x + TS, y: cell.y }
  };
  const outward = { up: 'above', down: 'below', left: 'left', right: 'right' }[side];
  for (const [name, c] of Object.entries(cells)) {
    const burns = api.pixelFrogFireBurns(on, f, centre(c), TS);
    assert.equal(burns, name === outward, side + ' hurts only the ' + outward + ' cell (' + name + ')');
  }
  assert.equal(api.pixelFrogFireBurns(api.createPixelFrogFireState(), f, centre(cells[outward]), TS), false, side + ' idle is not lethal');
}

// Placement: sideways bases sit flush on the edge away from their flame and centre across; down bases hang from the top.
{
  const cell = { x: 200, y: 200 };
  const sizeR = api.pixelFrogTrapSize('pf_fire_right', TS);
  const right = api.pixelFrogTrapPlacement('pf_fire_right', cell, sizeR, TS);
  close(right.y + sizeR.h, cell.y + TS, 'sideways base on the bottom edge');
  close(right.x, cell.x, 'right base on the cell\'s left edge');
close(api.pixelFrogTrapPlacement('pf_fire_left', cell, sizeR, TS).x + sizeR.w, cell.x + TS, 'left base on the cell\'s right edge');
  const sizeD = api.pixelFrogTrapSize('pf_fire_down', TS);
  const down = api.pixelFrogTrapPlacement('pf_fire_down', cell, sizeD, TS);
  close(down.y, cell.y, 'down base hangs from the top edge');
  const df = api.pixelFrogFireFlameRect({ subtype: 'pf_fire_down', ...down, w: sizeD.w, h: sizeD.h }, TS);
  close(df.y, cell.y + TS, 'down flame starts below the base');
  const sizeU = api.pixelFrogTrapSize('pf_fire', TS);
  const up = api.pixelFrogTrapPlacement('pf_fire', cell, sizeU, TS);
  const uf = api.pixelFrogFireFlameRect({ subtype: 'pf_fire', ...up, w: sizeU.w, h: sizeU.h }, TS);
  close(uf.y + uf.h, cell.y, 'up flame sits on the base');
  const sizeL = api.pixelFrogTrapSize('pf_fire_left', TS);
  const left = api.pixelFrogTrapPlacement('pf_fire_left', cell, sizeL, TS);
  const lf = api.pixelFrogFireFlameRect({ subtype: 'pf_fire_left', ...left, w: sizeL.w, h: sizeL.h }, TS);
  close(lf.y + lf.h / 2, cell.y + 0.5 * TS, 'sideways flame centred on its cell');
}
const rightFire = { subtype: 'pf_fire_right', x: 200, y: 200, ...api.pixelFrogTrapSize('pf_fire_right', TS) };
const rf = api.pixelFrogFireFlameRect(rightFire, TS);
close(rf.x, rightFire.x + TS, 'right flame starts past the base');
assert.ok(rf.x + rf.w > rightFire.x + rightFire.w, 'right flame reaches past the right edge');
close(rf.w, TS, 'sideways flame is 1 tile long');
close(rf.h, TS, 'sideways flame is 1 tile across');
const upFire = { subtype: 'pf_fire', x: 200, y: 200, ...api.pixelFrogTrapSize('pf_fire', TS) };
const uf = api.pixelFrogFireFlameRect(upFire, TS);
close(uf.w, TS, 'up flame is 1 tile across');
close(uf.h, TS, 'up flame is 1 tile tall');

console.log('pixel-frog-fire ok');
