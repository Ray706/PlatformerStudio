// Runs the HTML runtime fixture validator on the real templates, as the exporter bundles them.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRuntimeFixtures } from '../export/runtime-fixtures.js';

const read = name => readFile(new URL('../export/templates/' + name, import.meta.url), 'utf8');
const [physics, narrative, renderer, rrHazards, pfHazards, pfPlatforms, pfSurfaces, pfTraps, pfSaws, pfFruit, pfBoxes, pfHeads, engineRules, recording, engineInput, engineDirector, engineOverworld, enginePixelFrogObstacles, engineEnemies, engineCollisions, engineStomper, engineInteractions, enginePlayer, engineLevel, engineWorldObjects, engineSource] = await Promise.all([
  'slime-slick.js.tpl', 'physics-core.js.tpl', 'narrative.js.tpl', 'renderer.js.tpl', 'rocky-roads-hazards.js.tpl', 'pixel-frog-hazards.js.tpl',
  'pixel-frog-platforms.js.tpl', 'pixel-frog-surfaces.js.tpl', 'pixel-frog-traps.js.tpl', 'pixel-frog-saws.js.tpl',
  'pixel-frog-fruit.js.tpl', 'pixel-frog-boxes.js.tpl', 'pixel-frog-heads.js.tpl', 'engine-rules.js.tpl', 'recording.js.tpl', 'engine-input.js.tpl', 'engine-director.js.tpl', 'engine-overworld.js.tpl', 'engine-pixel-frog-obstacles.js.tpl', 'engine-enemies.js.tpl', 'engine-collisions.js.tpl', 'engine-stomper.js.tpl', 'engine-interactions.js.tpl', 'engine-player.js.tpl', 'engine-level.js.tpl', 'engine-world-objects.js.tpl', 'engine.js.tpl',
].map(read));
const rendererHud = await read('renderer-hud.js.tpl');
const engine = [rrHazards, pfHazards, pfPlatforms, pfSurfaces, pfTraps, pfSaws, pfFruit, pfBoxes, pfHeads, engineRules, recording, engineInput, engineDirector, engineOverworld, enginePixelFrogObstacles, engineEnemies, engineCollisions, engineStomper, engineInteractions, enginePlayer, engineLevel, engineWorldObjects, engineSource].join('\n');
const result = validateRuntimeFixtures({ format: 'html', sources: { physics, narrative, renderer: renderer + '\n' + rendererHud, engine }, fxAnimations: {}, entityAnimations: {}, sprites: [] });
// Only the source contracts (ids without ':') are checked here; per-asset fixtures need the project's real animation data.
const sourceIssues = (result.errors ?? []).filter(issue => !issue.fixture.includes(':'));
assert.deepEqual(sourceIssues, [], JSON.stringify(sourceIssues, null, 2));
console.log('runtime fixtures: all HTML source contracts pass');
