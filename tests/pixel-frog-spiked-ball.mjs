// Source-text contract (PR60.2): Atlas frame names and palette entries are shipped file wiring; editor/entities-panel.js imports preact and cannot load in Node.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-9, label + ': ' + actual + ' !== ' + expected);
const TS = 16;

const traps = stripModule(await read('export/templates/pixel-frog-traps.js.tpl'));
const api = new Function(traps + '\nreturn { PF_SPIKED_BALL, isPixelFrogSpikedBall, createPixelFrogSpikedBallState, stepPixelFrogSpikedBall, pixelFrogSpikedBallAngle, pixelFrogSpikedBallOffset, pixelFrogSpikedBallLinks, pixelFrogSpikedBallLinkCount, pixelFrogSpikedBallRect, pixelFrogSpikedBallHurts };')();
const K = api.PF_SPIKED_BALL;

assert.equal(api.isPixelFrogSpikedBall({ subtype: 'pf_spiked_ball' }), true);
assert.equal(api.isPixelFrogSpikedBall({ subtype: 'pf_arrow' }), false);

// Defaults: rope 3 tiles, w 1.5, thetaZero 0.45 (a 30 degree swing), straight down at t = 0.
const s = api.createPixelFrogSpikedBallState({}, 100, 50);
assert.equal(s.ropeTiles, 3);
assert.equal(s.circle, false);
const start = api.pixelFrogSpikedBallOffset(s, TS);
close(start.x, 0, 'start x');
close(start.y, 3 * TS, 'start y');

// Swing formula: degrees = thetaZero × 100 / w × sin(w × 0.5 × t), ball = anchor + rope × (sin, cos).
for (const t of [0, 0.7, 1.9, 5.3]) {
  s.t = t;
  const deg = 0.45 * 100 / 1.5 * Math.sin(1.5 * 0.5 * t);
  const rad = deg * Math.PI / 180;
  close(api.pixelFrogSpikedBallAngle(s), rad, 'angle at ' + t);
  const off = api.pixelFrogSpikedBallOffset(s, TS);
  close(off.x, 3 * TS * Math.sin(rad), 'x at ' + t);
  close(off.y, 3 * TS * Math.cos(rad), 'y at ' + t);
}

// Peak swing is thetaZero × 100 / w = 30 degrees.
s.t = Math.PI / 1.5;
close(api.pixelFrogSpikedBallAngle(s) * 180 / Math.PI, 30, 'peak swing');

// Link count is ceil(length / 0.5); links sit along the rope.
assert.equal(api.pixelFrogSpikedBallLinkCount(3), 6);
assert.equal(api.pixelFrogSpikedBallLinkCount(2.2), 5);
const links = api.pixelFrogSpikedBallLinks(s, TS);
assert.equal(links.length, 6);
const last = links[links.length - 1];
close(Math.hypot(last.x, last.y), 2.75 * TS, 'last link distance');

// Spin: 2.5 rad/s, wrapped to a full turn.
const spin = api.createPixelFrogSpikedBallState({}, 0, 0);
for (let i = 0; i < 60; i++) api.stepPixelFrogSpikedBall(spin, 1 / 60);
close(spin.t, 1, 'clock after 1 s');
close(spin.spin, K.spinRadPerSecond, 'spin after 1 s');
for (let i = 0; i < 120; i++) api.stepPixelFrogSpikedBall(spin, 1 / 60);
close(spin.spin, (2.5 * 3) % (Math.PI * 2), 'spin after 3 s wraps');

// Circle mode: angle = thetaZero + w × t, a full turn per 2π / w seconds.
const c = api.createPixelFrogSpikedBallState({ circleMotion: true, thetaZero: 0, w: 2 }, 0, 0);
assert.equal(c.circle, true);
c.t = 1.5;
close(api.pixelFrogSpikedBallAngle(c), 3, 'circle angle');
assert.equal(api.createPixelFrogSpikedBallState({ circleMotion: 'true' }, 0, 0).circle, true);

// Bad props fall back to defaults.
const bad = api.createPixelFrogSpikedBallState({ w: 0, ropeTiles: 'x' }, 0, 0);
assert.equal(bad.w, 1.5);
assert.equal(bad.ropeTiles, 3);

// Collider 1.7 tiles; touching it hurts, distant riders are safe.
const rect = api.pixelFrogSpikedBallRect(100, 100, TS);
close(rect.w, K.ballTiles * TS, 'ball width');
assert.equal(api.pixelFrogSpikedBallHurts(rect, { x: 100, y: 100, w: 10, h: 10 }), true);
assert.equal(api.pixelFrogSpikedBallHurts(rect, { x: 500, y: 500, w: 10, h: 10 }), false);
assert.equal(api.pixelFrogSpikedBallHurts(rect, null), false);

// Atlas frames and palette wiring.
const yaml = await read('assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-traps.yaml');
for (const name of ['pfpa:traps-spiked-ball-spiked-ball:frame-01', 'pfpa:traps-spiked-ball-chain:frame-01']) {
  assert.ok(yaml.includes('"' + name + '"'), 'atlas frame ' + name);
}
const panel = await read('editor/entities-panel.js');
assert.ok(panel.includes("subtype: 'pf_spiked_ball'"), 'palette entry');
assert.ok(panel.includes('traps-spiked-ball-spiked-ball:frame-01'), 'palette shows the ball frame');

console.log('pixel-frog-spiked-ball ok');
