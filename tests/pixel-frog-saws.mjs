import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-6, label + ': ' + actual + ' !== ' + expected);
const TS = 16;

const traps = stripModule(await read('export/templates/pixel-frog-traps.js.tpl'));
const saws = stripModule(await read('export/templates/pixel-frog-saws.js.tpl'));
const others = ['pixel-frog-fruit.js.tpl', 'pixel-frog-boxes.js.tpl', 'pixel-frog-heads.js.tpl'].map(name => read('export/templates/' + name));
const api = new Function(traps + '\n' + saws + '\n' + (await Promise.all(others)).map(stripModule).join('\n') + '\nreturn { PF_SAW, PF_TRAP_SUBTYPES, isPixelFrogSaw, isPixelFrogTrap, pixelFrogDrawRect, createPixelFrogSawPath, pixelFrogSawPointAt, pixelFrogSawOscillateProgress, createPixelFrogSawState, stepPixelFrogSaw, pixelFrogSawFrameIndex, pixelFrogSawBlade, pixelFrogSawHurts };')();
const K = api.PF_SAW;

// Kinds
assert.equal(api.isPixelFrogSaw({ subtype: 'pf_saw_oscillate' }), true);
assert.equal(api.isPixelFrogSaw({ subtype: 'pf_saw_loop' }), true);
assert.equal(api.isPixelFrogSaw({ subtype: 'saw' }), false);
assert.equal(api.isPixelFrogSaw({ subtype: 'track_saw' }), false);
assert.equal(api.isPixelFrogTrap({ subtype: 'pf_saw_loop' }), false);

// Frames: 8 blade frames at 12 fps, index wraps.
assert.equal(K.bladeFrames.length, 8);
assert.equal(api.pixelFrogSawFrameIndex(0), 0);
assert.equal(api.pixelFrogSawFrameIndex(1 / 12 + 1e-9), 1);
assert.equal(api.pixelFrogSawFrameIndex(8 / 12 + 1e-9), 0);

// Open oscillate track: horizontal, 4 cells, starts at the placed centre.
const op = api.createPixelFrogSawPath('pf_saw_oscillate', { range: 4 }, 100, 50, TS);
assert.equal(op.closed, false);
close(op.length, 4 * TS, 'oscillate length');
close(api.pixelFrogSawPointAt(op, 0).x, 100, 'oscillate start x');
close(api.pixelFrogSawPointAt(op, 4 * TS).x, 100 + 4 * TS, 'oscillate end x');
close(api.pixelFrogSawPointAt(op, 99999).x, 100 + 4 * TS, 'open track clamps');

// Vertical axis.
const ov = api.createPixelFrogSawPath('pf_saw_oscillate', { range: 2, axis: 'vertical' }, 0, 0, TS);
close(ov.length, 2 * TS, 'vertical length');
close(api.pixelFrogSawPointAt(ov, 2 * TS).y, 2 * TS, 'vertical end y');

// Oscillate progress: sine ease, 0 at t=0 and 1 at the half period, back at 0 after one full period.
close(api.pixelFrogSawOscillateProgress(0, 2), 0, 'progress t=0');
close(api.pixelFrogSawOscillateProgress(Math.PI / 2, 2), 1, 'progress half period');
close(api.pixelFrogSawOscillateProgress(Math.PI, 2), 0, 'progress full period');
const mid = api.pixelFrogSawOscillateProgress(Math.PI / 4, 2);
assert.ok(mid > 0 && mid < 1);

// Oscillate blade: moves between the ends and stays on the track.
const so = api.createPixelFrogSawState('pf_saw_oscillate', { range: 4, speed: 2 }, 0, 0, TS);
for (let i = 0; i < 200; i++) {
  api.stepPixelFrogSaw(so, 0.037);
  const b = api.pixelFrogSawBlade(so);
  assert.ok(b.x >= -1e-6 && b.x <= 4 * TS + 1e-6, 'oscillate stays on track');
  close(b.y, 0, 'oscillate y');
}

// Loop track: closed rectangle, 4 by 3 cells, perimeter 14 cells, wraps.
const lp = api.createPixelFrogSawPath('pf_saw_loop', { width: 4, height: 3 }, 0, 0, TS);
assert.equal(lp.closed, true);
close(lp.length, 14 * TS, 'loop perimeter');
close(api.pixelFrogSawPointAt(lp, 4 * TS).x, 4 * TS, 'loop corner 1 x');
close(api.pixelFrogSawPointAt(lp, 7 * TS).y, 3 * TS, 'loop corner 2 y');
close(api.pixelFrogSawPointAt(lp, 14 * TS).x, 0, 'loop wraps to start');
close(api.pixelFrogSawPointAt(lp, -TS).x, 0, 'loop negative wraps');

// Loop speed: tiles/s, so after 1 s the blade has moved speed tiles along the track.
const sl = api.createPixelFrogSawState('pf_saw_loop', { width: 4, height: 3, speed: 3 }, 0, 0, TS);
api.stepPixelFrogSaw(sl, 1);
const bl = api.pixelFrogSawBlade(sl);
close(bl.x, 3 * TS, 'loop after 1s x');
close(bl.y, 0, 'loop after 1s y');

// Chain links: one per 0.5 tiles along the track, evenly spaced.
assert.equal(so.links.length, Math.round(4 / 0.5));
assert.equal(sl.links.length, Math.round(14 / 0.5));
close(sl.links[1].x, 0.5 * TS, 'second link x');
close(sl.links[1].angle, 0, 'link on the top edge faces right');

// Defaults for missing or bad props.
const defaults = api.createPixelFrogSawState('pf_saw_loop', {}, 0, 0, TS);
assert.equal(defaults.speed, 3);
assert.equal(api.createPixelFrogSawState('pf_saw_oscillate', { range: 'x' }, 0, 0, TS).path.length, 4 * TS);
assert.equal(api.createPixelFrogSawState('pf_saw_loop', { speed: 0 }, 0, 0, TS).speed, 0.1);

// Hit test: circle against the rider's box.
const rider = { x: 0, y: 0, w: 10, h: 10 };
assert.equal(api.pixelFrogSawHurts(5, 5, 1, rider), true, 'inside');
assert.equal(api.pixelFrogSawHurts(12, 5, 3, rider), true, 'side overlap');
assert.equal(api.pixelFrogSawHurts(14, 5, 3, rider), false, 'side clear');
assert.equal(api.pixelFrogSawHurts(13, 13, 4, rider), false, 'corner clear');
assert.equal(api.pixelFrogSawHurts(13, 13, 5, rider), true, 'corner touch');
assert.equal(api.pixelFrogSawHurts(5, 5, 1, null), false, 'no rider');

// Draw rect: centred on the cell at 2.375 tiles.
const dr = api.pixelFrogDrawRect({ subtype: 'pf_saw_loop', x: 0, y: 0, w: 1.9 * TS, h: 1.9 * TS }, TS);
close(dr.w, K.drawTiles * TS, 'saw draw width');
close(dr.x + dr.w / 2, 0.95 * TS, 'saw draw centred');

// Frame ids use the saw art.
assert.ok(K.bladeFrames.every(id => id.includes('traps-saw-on-38x38')));
assert.ok(K.chainFrame.includes('traps-saw-chain'));

// Fixed-timestep checks: blade position against the closed formulas.
const DT = 1 / 60;
const seesaw = api.createPixelFrogSawState('pf_saw_oscillate', { range: 4, speed: 2 }, 0, 0, TS);
for (let i = 1; i <= 360; i++) {
  api.stepPixelFrogSaw(seesaw, DT);
  const t = i * DT;
  const expected = 4 * TS * ((Math.sin(t * 2 - Math.PI / 2) + 1) / 2);
  close(api.pixelFrogSawBlade(seesaw).x, expected, 'oscillate blade at t=' + t.toFixed(4));
}

// Loop at constant speed: distance travelled equals speed * t, wrapped on the perimeter.
const loopFixed = api.createPixelFrogSawState('pf_saw_loop', { width: 4, height: 3, speed: 3 }, 0, 0, TS);
for (let i = 1; i <= 600; i++) {
  api.stepPixelFrogSaw(loopFixed, DT);
  const t = i * DT;
  const expectedPoint = api.pixelFrogSawPointAt(lp, 3 * TS * t);
  const b = api.pixelFrogSawBlade(loopFixed);
  close(b.x, expectedPoint.x, 'loop x at t=' + t.toFixed(4));
  close(b.y, expectedPoint.y, 'loop y at t=' + t.toFixed(4));
}

// Blade frame: floor(t * 12) mod 8.
for (const [t, frame] of [[0, 0], [0.083, 0], [0.084, 1], [0.5, 6], [0.75, 1], [1, 4], [1.5, 2]]) {
  assert.equal(api.pixelFrogSawFrameIndex(t), frame, 'frame at t=' + t);
}

// Chain link count is round(track length / 0.5 tiles) for both kinds.
assert.equal(api.createPixelFrogSawState('pf_saw_oscillate', { range: 7 }, 0, 0, TS).links.length, Math.round(7 / 0.5));
assert.equal(api.createPixelFrogSawState('pf_saw_loop', { width: 5, height: 2 }, 0, 0, TS).links.length, Math.round(14 / 0.5));

console.log('pixel-frog-saws ok');
