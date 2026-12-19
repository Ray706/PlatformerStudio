// Source-text contract (PR60.2): Palette frame names per subtype are shipped file wiring; editor/entities-panel.js imports preact and cannot load in Node.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');

const source = stripModule(await read('export/templates/pixel-frog-traps.js.tpl'));
const api = new Function(source + `
return {
  PF_TRAP_FRAMES, PF_TRAMPOLINE, PF_FAN, PF_ARROW, isPixelFrogTrap, isPixelFrogSolidTrap,
  pixelFrogTrapSize, pixelFrogTrapDrawRect, pixelFrogTrapFrameId,
  createPixelFrogTrampolineState, pixelFrogTrampolineLaunchVy, pixelFrogTrampolineLanding,
  stepPixelFrogTrampoline, pixelFrogTrampolineFrameId,
  createPixelFrogFanState, stepPixelFrogFan, pixelFrogFanFrameId, pixelFrogFanPush,
  createPixelFrogArrowState, pixelFrogArrowTouched, pixelFrogArrowBounce, pixelFrogArrowDir, isPixelFrogArrow,
  pixelFrogArrowAngle, PF_ARROW_DIRS, PF_ARROW_ANGLE, stepPixelFrogArrow, pixelFrogArrowFrameId
};`)();
const T = api;
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, message + ': ' + actual + ' vs ' + expected);
const TS = 16;
const JUMP = T.PF_TRAP_FRAMES.trampolineJump;
const FAN_ON = T.PF_TRAP_FRAMES.fanOn;
const HIT = T.PF_TRAP_FRAMES.arrowHit;

// Subtypes: the three trap kinds match, nothing else does. Only the trampoline is solid.
for (const subtype of ['pf_trampoline', 'pf_fan', 'pf_arrow']) assert.equal(T.isPixelFrogTrap({ subtype }), true, subtype);
for (const subtype of ['pf_spikes_up', 'pf_platform_oscillate', 'moving_platform', '']) assert.equal(T.isPixelFrogTrap({ subtype }), false, subtype);
assert.equal(T.isPixelFrogSolidTrap({ subtype: 'pf_trampoline' }), true);
assert.equal(T.isPixelFrogSolidTrap({ subtype: 'pf_fan' }), false);
assert.equal(T.isPixelFrogSolidTrap({ subtype: 'pf_arrow' }), false);

// Trampoline: collider 1.55 x 0.48 tiles; landing launches at 37 tiles/s; 0.4 s bounce.
const tramp = { subtype: 'pf_trampoline', x: 64, y: 200, ...T.pixelFrogTrapSize('pf_trampoline', TS) };
close(tramp.w, 1.55 * TS, 'trampoline width');
close(tramp.h, 0.48 * TS, 'trampoline height');
close(T.pixelFrogTrampolineLaunchVy(TS), -37 * TS, 'launch vy');
const rider = (y, vy, x = 66) => ({ x, y, w: 10, h: 14, vy });
const standing = { x: 64, y: 200 - 14, w: 10, h: 14 };
assert.equal(T.pixelFrogTrampolineLanding(rider(200 - 14, 400), tramp, 1 / 60), true, 'landing from above');
assert.equal(T.pixelFrogTrampolineLanding(rider(200 - 14, -50), tramp, 1 / 60), false, 'rising through is not a landing');
assert.equal(T.pixelFrogTrampolineLanding(rider(100, 0), tramp, 1 / 60), false, 'far above is not a landing');
assert.equal(T.pixelFrogTrampolineLanding(rider(200 - 14, 400, 200), tramp, 1 / 60), false, 'off to the side is not a landing');

const bounce = T.createPixelFrogTrampolineState();
assert.equal(T.stepPixelFrogTrampoline(bounce, 1 / 60, true), true, 'first landing bounces');
close(bounce.timer, 0.4, 'bounce timer after landing');
assert.equal(T.stepPixelFrogTrampoline(bounce, 1 / 60, true), false, 'standing does not re-trigger');
assert.equal(T.stepPixelFrogTrampoline(bounce, 1 / 60, false), false, 'leaving re-arms');
assert.equal(T.stepPixelFrogTrampoline(bounce, 1 / 60, true), true, 'a new landing after leaving bounces again');
close(bounce.timer, 0.4, 'timer restarts on the new bounce');

// Jump frames run for 0.4 s, at 16 fps, then the idle frame returns.
const jumpState = T.createPixelFrogTrampolineState();
T.stepPixelFrogTrampoline(jumpState, 0, true);
assert.equal(T.pixelFrogTrampolineFrameId(jumpState), JUMP[0], 'first jump frame at landing');
jumpState.timer = 0.4 - 0.07; assert.equal(T.pixelFrogTrampolineFrameId(jumpState), JUMP[1], 'second jump frame at 1/16 s');
jumpState.timer = 0.4 - 0.2; assert.equal(T.pixelFrogTrampolineFrameId(jumpState), JUMP[3], 'frame after 0.2 s');
jumpState.timer = 0.01; assert.notEqual(T.pixelFrogTrampolineFrameId(jumpState), T.PF_TRAP_FRAMES.trampolineIdle, 'still jumping at 0.01 s left');
jumpState.timer = 0; assert.equal(T.pixelFrogTrampolineFrameId(jumpState), T.PF_TRAP_FRAMES.trampolineIdle, 'idle after 0.4 s');
const ticks = T.createPixelFrogTrampolineState();
T.stepPixelFrogTrampoline(ticks, 0, true);
let steps = 0; while (ticks.timer > 0) { T.stepPixelFrogTrampoline(ticks, 0.01, false); steps++; }
assert.ok(steps * 0.01 >= 0.4 - 1e-9 && steps * 0.01 <= 0.41 + 1e-9, 'bounce lasts 0.4 s (in steps of 0.01 s)');

// Fan: starts Off, toggles every 5 s, pushes only while On and inside the column.
const fanState = T.createPixelFrogFanState(undefined);
assert.equal(fanState.on, false, 'fan starts Off');
close(fanState.period, 5, 'fan period');
for (let i = 0; i < 49; i++) T.stepPixelFrogFan(fanState, 0.1);
assert.equal(fanState.on, false, 'still Off at 4.9 s');
for (let i = 0; i < 2; i++) T.stepPixelFrogFan(fanState, 0.1);
assert.equal(fanState.on, true, 'On at 5.1 s');
for (let i = 0; i < 50; i++) T.stepPixelFrogFan(fanState, 0.1);
assert.equal(fanState.on, false, 'Off again at 10.1 s');
const fastFan = T.createPixelFrogFanState({ startOn: true, period: 2 });
assert.equal(fastFan.on, true, 'startOn prop');
close(fastFan.period, 2, 'period prop');

const fan = { subtype: 'pf_fan', x: 100, y: 200, ...T.pixelFrogTrapSize('pf_fan', TS) };
close(fan.w, 1.5 * TS, 'fan width');
close(fan.h, 0.5 * TS, 'fan height');
const on = { on: true };
const off = { on: false };
const dt = 1 / 60;
const inColumn = { x: fan.x + fan.w / 2 - 5, y: 150, w: 10, h: 14 };
const push = T.pixelFrogFanPush(on, fan, inColumn, TS, dt);
close(push.vx, 30 * TS * dt, 'vx push while On');
close(push.vy, -90 * TS * dt, 'vy lift while On');
assert.deepEqual(T.pixelFrogFanPush(off, fan, inColumn, TS, dt), { vx: 0, vy: 0 }, 'no push while Off');
assert.deepEqual(T.pixelFrogFanPush(on, fan, { ...inColumn, x: fan.x + 200 }, TS, dt), { vx: 0, vy: 0 }, 'no push outside the 1.25-tile column');
assert.deepEqual(T.pixelFrogFanPush(on, fan, { ...inColumn, y: fan.y + 4 }, TS, dt), { vx: 0, vy: 0 }, 'no push below the fan');
assert.deepEqual(T.pixelFrogFanPush(on, fan, { ...inColumn, y: fan.y - 14 * TS - 40 }, TS, dt), { vx: 0, vy: 0 }, 'no push beyond 14 tiles up');
assert.equal(T.pixelFrogFanFrameId(off), T.PF_TRAP_FRAMES.fanOff, 'Off frame');
assert.equal(T.pixelFrogFanFrameId({ on: true, time: 0 }), FAN_ON[0], 'On frame 1 at 0 s');
assert.equal(T.pixelFrogFanFrameId({ on: true, time: 1 / 8 }), FAN_ON[1], 'On frame 2 at 8 fps');

// Fan wind: one puff per 0.12 s while On (8 in one second), none while Off.
const windFan = T.createPixelFrogFanState({ startOn: true });
let puffs = 0;
for (let i = 0; i < 60; i++) puffs += T.stepPixelFrogFan(windFan, 1 / 60);
assert.equal(puffs, 8, 'eight wind puffs in 1 s while On');
const offFan = T.createPixelFrogFanState({});
assert.equal(T.stepPixelFrogFan(offFan, 1), 0, 'no wind puffs while Off');

// Arrow: first touch starts the 0.3 s hit and knocks up; the second touch does nothing.
const arrow = { subtype: 'pf_arrow', x: 0, y: 0, ...T.pixelFrogTrapSize('pf_arrow', TS) };
close(arrow.w, 0.9 * TS, 'arrow size');
const arrowState = T.createPixelFrogArrowState();
assert.equal(T.pixelFrogArrowTouched(arrow, { x: 4, y: 4, w: 4, h: 4 }), true, 'overlap counts as a touch');
assert.equal(T.pixelFrogArrowTouched(arrow, { x: 40, y: 40, w: 4, h: 4 }), false, 'no touch when apart');
assert.equal(T.stepPixelFrogArrow(arrowState, dt, true), true, 'first touch triggers the hit');
close(T.pixelFrogArrowBounce({}, [0, -1], TS).vy, -12 * TS, 'default knockback is upward');
close(T.pixelFrogArrowBounce({ knockback: 3 }, [0, -1], TS).vy, -3 * TS, 'knockback prop');

// Arrow variants: each bounce follows the arrow's own direction, and the art turns to match.
for (const [subtype, dir] of [['pf_arrow', [0, -1]], ['pf_arrow_right', [1, 0]], ['pf_arrow_down', [0, 1]], ['pf_arrow_left', [-1, 0]]]) {
  assert.equal(T.isPixelFrogArrow({ subtype }), true, subtype + ' is an arrow');
  assert.deepEqual(T.PF_ARROW_DIRS[subtype], dir, subtype + ' direction');
  assert.equal(T.isPixelFrogTrap({ subtype }), true, subtype + ' is a trap');
  const b = T.pixelFrogArrowBounce({}, dir, TS);
  close(b.vx, dir[0] * 12 * TS, subtype + ' bounce vx');
  close(b.vy, dir[1] * 12 * TS, subtype + ' bounce vy');
  close(T.pixelFrogArrowAngle({ subtype }), T.PF_ARROW_ANGLE[subtype], subtype + ' art angle');
}
close(T.PF_ARROW_ANGLE.pf_arrow_right, Math.PI / 2, 'right art is a quarter turn clockwise');
close(T.PF_ARROW_ANGLE.pf_arrow_down, Math.PI, 'down art is a half turn');
close(T.PF_ARROW_ANGLE.pf_arrow_left, -Math.PI / 2, 'left art is a quarter turn counter-clockwise');
assert.equal(T.isPixelFrogArrow({ subtype: 'pf_fan' }), false);
assert.equal(T.pixelFrogArrowFrameId(arrowState), HIT[0], 'hit frame at 0 s');
for (let i = 0; i < 15; i++) assert.equal(T.stepPixelFrogArrow(arrowState, 0.01, true), false, 'no second trigger during the hit');
assert.equal(arrowState.phase, 'hit', 'still hitting at 0.15 s');
assert.equal(T.pixelFrogArrowFrameId(arrowState), HIT[2], 'hit frame at 0.15 s');
for (let i = 0; i < 16; i++) T.stepPixelFrogArrow(arrowState, 0.01, true);
assert.equal(arrowState.phase, 'spent', 'deactivated after 0.3 s');
assert.equal(T.stepPixelFrogArrow(arrowState, dt, true), false, 'second touch does nothing');
assert.equal(T.pixelFrogArrowFrameId(arrowState), T.PF_TRAP_FRAMES.arrowIdle, 'spent arrow shows the idle frame');
assert.equal(T.pixelFrogArrowFrameId(T.createPixelFrogArrowState()), T.PF_TRAP_FRAMES.arrowIdle, 'static idle frame at start');

// Art placement: trampoline art is 1.75 tiles, bottom-aligned on the collider; arrow art is centred.
const tArt = T.pixelFrogTrapDrawRect(tramp, TS);
close(tArt.w, 1.75 * TS, 'trampoline art width');
close(tArt.y + tArt.h, tramp.h, 'trampoline art sits on the bottom edge');
const aArt = T.pixelFrogTrapDrawRect(arrow, TS);
close(aArt.w, 1.125 * TS, 'arrow art width');
close(aArt.x + aArt.w / 2, arrow.w / 2, 'arrow art is centred');

// Frames: the atlas ids that the palette and exporter use.
assert.equal(JUMP.length, 8, 'trampoline jump frames');
assert.equal(FAN_ON.length, 4, 'fan on frames');
assert.equal(HIT.length, 4, 'arrow hit frames');
assert.equal(T.PF_TRAP_FRAMES.trampolineIdle, 'pixel-frog-pixel-adventure-traps:pfpa:traps-trampoline-idle:frame-01');
assert.equal(T.pixelFrogTrapFrameId('pf_arrow', arrowState), T.PF_TRAP_FRAMES.arrowIdle);

// Palette: each kind shows its idle or Off frame.
const panel = await read('editor/entities-panel.js');
for (const [subtype, frame] of [['pf_trampoline', 'traps-trampoline-idle:frame-01'], ['pf_fan', 'traps-fan-off:frame-01'], ['pf_arrow', 'traps-arrow-idle-18x18:frame-01']]) {
  const line = panel.split('\n').find(l => l.includes("subtype: '" + subtype + "'"));
  assert.ok(line, 'palette entry for ' + subtype);
  assert.ok(line.includes(frame), 'palette frame for ' + subtype);
}
console.log('pixel-frog-traps: all checks passed');
