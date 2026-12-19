// SS41.1: a spring's Release Sound plays when it launches the player, an enemy or an item.
// An empty slot keeps the current spring launch sound ('jump'). Compiles the real engine template.
// Run: node tests/spring-release-sound.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const hazards = (await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-hazards.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-platforms.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-surfaces.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-traps.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-saws.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-fruit.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-boxes.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-heads.js.tpl')) + '\n';
const source = (hazards + await read('export/templates/engine-rules.js.tpl') + '\n' + await read('export/templates/recording.js.tpl') + '\n' + await read('export/templates/engine-input.js.tpl') + '\n' + await read('export/templates/engine-director.js.tpl') + '\n' + await read('export/templates/engine-overworld.js.tpl') + '\n' + await read('export/templates/engine-pixel-frog-obstacles.js.tpl') + '\n' + await read('export/templates/engine-enemies.js.tpl') + '\n' + await read('export/templates/engine-collisions.js.tpl') + '\n' + await read('export/templates/engine-stomper.js.tpl') + '\n' + await read('export/templates/engine-interactions.js.tpl') + '\n' + await read('export/templates/engine-player.js.tpl') + '\n' + await read('export/templates/engine-level.js.tpl') + '\n' + await read('export/templates/engine-world-objects.js.tpl') + '\n' + await read('export/templates/engine.js.tpl'))
  .replace(/^import .*;[ \t]*$/gm, '')
  .replace(/^\s*export\s+/gm, '');
const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const { Engine } = new Function('PhysicsCore', source + '\nreturn { Engine };')({ EPSILON: 0.0001, rectsOverlap });

// Build a bare engine: only the fields springLaunchOthers and the spring branch read.
function makeEngine(played) {
  const e = Object.create(Engine.prototype);
  e.audio = { play: id => played.push(id) };
  e.tileSize = 32;
  e.physicsScale = 1;
  e.gravityDirection = { x: 0, y: 1 };
  e.enemies = [];
  e.items = [];
  e.tileFlags = {};
  e.interactionOverrides = () => ({});
  e.springForce = () => 600;
  e.interactionSpringBounces = () => true;
  e.interactionEnemyCategory = () => 'enemy';
  return e;
}
const spring = props => ({ subtype: 'spring', x: 100, y: 100, w: 32, h: 16, state: 'idle', tileId: 'spring-up', props, baseTileId: 'spring-up' });
const hitRect = { x: 100, y: 100, w: 32, h: 6 };

// 1. An enemy launched by a spring with a Release Sound plays that sound.
{
  const played = [];
  const e = makeEngine(played);
  e.enemies = [{ alive: true, _dying: false, x: 104, y: 84, w: 16, h: 16, vx: 0, vy: 0 }];
  const obs = spring({ springReleaseSoundId: 'sfx_custom_spring' });
  e.springLaunchOthers(obs, 'up', hitRect);
  assert.deepEqual(played, ['sfx_custom_spring'], 'enemy launch plays the chosen Release Sound');
}
// 2. An enemy launched by a spring without a Release Sound keeps the current launch sound.
{
  const played = [];
  const e = makeEngine(played);
  e.enemies = [{ alive: true, _dying: false, x: 104, y: 84, w: 16, h: 16, vx: 0, vy: 0 }];
  e.springLaunchOthers(spring({}), 'up', hitRect);
  assert.deepEqual(played, ['jump'], 'empty slot keeps the current spring launch sound');
}
// 3. An item launched by a spring with a Release Sound plays that sound.
{
  const played = [];
  const e = makeEngine(played);
  e.items = [{ collected: false, isPopping: false, x: 104, y: 84, w: 16, h: 16, vx: 0, vy: 0 }];
  e.springLaunchOthers(spring({ springReleaseSoundId: 'sfx_custom_spring' }), 'up', hitRect);
  assert.deepEqual(played, ['sfx_custom_spring'], 'item launch plays the chosen Release Sound');
}
// 4. A spring that launches nothing plays nothing.
{
  const played = [];
  const e = makeEngine(played);
  e.springLaunchOthers(spring({ springReleaseSoundId: 'sfx_custom_spring' }), 'up', hitRect);
  assert.deepEqual(played, [], 'no launch, no sound');
}
console.log('spring-release-sound: enemy and item launches use the Release Sound; an empty slot keeps the default');
