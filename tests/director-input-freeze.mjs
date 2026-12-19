// AD51.5: scene-owned input freeze through the real engine template.
// Checks that a Director freeze blocks gameplay reads (isKeyDown), that recordings do not capture
// held keys while frozen, that overworld browsing is not frozen, and that unfreezing restores input.
// Run: node tests/director-input-freeze.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const source = (await readFile(pathModule.join(root, 'export/templates/slime-slick.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/rocky-roads-hazards.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-rules.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/recording.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-input.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-director.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-overworld.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-pixel-frog-obstacles.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-enemies.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-collisions.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-stomper.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-interactions.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-player.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-level.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine-world-objects.js.tpl'), 'utf8')) + '\n' + (await readFile(pathModule.join(root, 'export/templates/engine.js.tpl'), 'utf8'))
  .replace(/^import .*;[ \t]*$/gm, '')
  .replace(/^\s*export\s+/gm, '');
const { Engine, RecordingManager } = new Function('PhysicsCore', source + '\nreturn { Engine, RecordingManager };')({
  EPSILON: 0.0001,
  rectsOverlap: () => false
});

function makeEngine({ frozen = false, overworld = false, keys = {} } = {}) {
  return {
    keys: { ...keys },
    _touch: {},
    _directorInputFrozen: frozen,
    overworldMode: overworld,
    _devLevelGesturePending: false,
    _readInput: Engine.prototype._readInput,
    isKeyDown: Engine.prototype.isKeyDown,
    recording: null
  };
}

// Held keys are read normally when nothing freezes input.
{
  const e = makeEngine({ keys: { ArrowRight: true, KeyE: true } });
  assert.equal(e.isKeyDown('right'), true);
  assert.equal(e.isKeyDown('action'), true);
}

// A scene freeze blocks gameplay reads for every control, including held keys.
{
  const e = makeEngine({ frozen: true, keys: { ArrowRight: true, Space: true, KeyE: true } });
  for (const code of ['left', 'right', 'up', 'jump', 'down', 'action']) {
    assert.equal(e.isKeyDown(code), false, code + ' is blocked while frozen');
  }
  assert.equal(e.isKeyDown(['right', 'jump']), false, 'the array form is gated by the same freeze');
}

// Overworld browsing is not frozen by a scene that is only active in a level.
{
  const e = makeEngine({ frozen: true, overworld: true, keys: { ArrowRight: true } });
  assert.equal(e.isKeyDown('right'), true, 'overworld browsing keeps its input');
}

// Unfreezing restores input without any other state change.
{
  const e = makeEngine({ frozen: true, keys: { ArrowLeft: true } });
  assert.equal(e.isKeyDown('left'), false);
  e._directorInputFrozen = false;
  assert.equal(e.isKeyDown('left'), true, 'input returns after unfreeze');
}

// Recording: a snapshot taken during a freeze records no held input.
{
  const engine = makeEngine({ frozen: true, keys: { ArrowRight: true, KeyE: true } });
  engine._readInput = Engine.prototype._readInput;
  const recorder = Object.create(RecordingManager.prototype);
  recorder.engine = engine;
  const frozen = recorder.snapshot();
  assert.deepEqual(frozen, { left: false, right: false, up: false, jump: false, down: false, action: false },
    'frozen snapshot carries no held input');

  engine._directorInputFrozen = false;
  const free = recorder.snapshot();
  assert.equal(free.right, true, 'unfrozen snapshot records held input');
  assert.equal(free.action, true);
}

console.log('director-input-freeze: freeze blocks gameplay reads, recordings skip frozen input, overworld and unfreeze behave');
