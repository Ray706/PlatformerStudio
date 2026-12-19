// SH44.6: Spike Sherpa top contact is gravity-relative, so rotated levels match upright levels.
// Compiles the real engine template and checks isSherpaTopLanding for upright and rotated gravity.
// Run: node tests/sherpa-top-contact.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const source = (await readFile(pathModule.join(root, 'export/templates/slime-slick.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/rocky-roads-hazards.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-rules.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/recording.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-input.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-director.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-overworld.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-pixel-frog-obstacles.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-enemies.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-collisions.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-stomper.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-interactions.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-player.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-level.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-world-objects.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine.js.tpl'), 'utf8'))
  .replace(/^import .*;[ \t]*$/gm, '')
  .replace(/^\s*export\s+/gm, '');
const { isSherpaTopLanding } = new Function('PhysicsCore', source + '\nreturn { isSherpaTopLanding };')({
  EPSILON: 0.0001,
  rectsOverlap: () => false
});

const sherpa = { subtype: 'rr_spike_sherpa_slime', x: 100, y: 100, w: 16, h: 16 };
const upright = { x: 0, y: 1 };

// Upright: falling onto the upper 60% of the slime is a top landing.
assert.equal(isSherpaTopLanding(sherpa, { x: 100, y: 80, w: 12, h: 12, vx: 0, vy: 40 }, upright), true, 'falling onto the top');
// Upright: rising through it is not a top landing.
assert.equal(isSherpaTopLanding(sherpa, { x: 100, y: 80, w: 12, h: 12, vx: 0, vy: -40 }, upright), false, 'rising');
// Upright: the player's bottom is below the 60% line, so the side is hit, not the top.
assert.equal(isSherpaTopLanding(sherpa, { x: 100, y: 99, w: 12, h: 12, vx: 0, vy: 40 }, upright), false, 'side contact');
// Non-Sherpa enemies are never top-landing exceptions.
assert.equal(isSherpaTopLanding({ ...sherpa, subtype: 'slime' }, { x: 100, y: 80, w: 12, h: 12, vx: 0, vy: 40 }, upright), false, 'other enemies');

// Rotated 180 degrees: gravity points up. The top is now the slime's bottom edge, and falling is moving up.
const flipped = { x: 0, y: -1 };
// The player is below the slime, moving up, with its top edge reaching the slime's lower 60%.
assert.equal(isSherpaTopLanding(sherpa, { x: 100, y: 118, w: 12, h: 12, vx: 0, vy: -40 }, flipped), true, 'gravity-up landing from below');
assert.equal(isSherpaTopLanding(sherpa, { x: 100, y: 118, w: 12, h: 12, vx: 0, vy: 40 }, flipped), false, 'moving away under gravity-up');

// Rotated 90 degrees: gravity points right. A landing from the left is the top contact.
const right = { x: 1, y: 0 };
assert.equal(isSherpaTopLanding(sherpa, { x: 80, y: 100, w: 12, h: 12, vx: 40, vy: 0 }, right), true, 'gravity-right landing from the left');
assert.equal(isSherpaTopLanding(sherpa, { x: 80, y: 100, w: 12, h: 12, vx: -40, vy: 0 }, right), false, 'moving away under gravity-right');
// Screen-space vy is irrelevant when gravity is sideways: a player falling straight down is not falling in gravity-right.
assert.equal(isSherpaTopLanding(sherpa, { x: 80, y: 100, w: 12, h: 12, vx: 0, vy: 40 }, right), false, 'screen-down motion is not falling under gravity-right');

console.log('sherpa-top-contact: upright matches legacy, rotated gravity uses the same contact rule');
