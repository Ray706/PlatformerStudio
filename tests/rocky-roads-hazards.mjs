// Source-text contract (PR60.2): The push-probe calls are checked as text in the engine template; the rest of the suite runs the compiled templates.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');

const rectsOverlap = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const getPlayerDamageHitbox = p => ({ x: p.x, y: p.y, w: p.w, h: p.h });

const hazardSource = stripModule(await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl'));
const hazards = new Function('rectsOverlap', 'getPlayerDamageHitbox', hazardSource + '\nreturn { rrIsHazard, rrIsFireSlime, rrCreateHazard, rrFollowPath, rrFlyBird, rrUpdateHazard, rrCollide, rrPlayerZones, rrFireSlimeTrail, rrFireSlimeDeath, rrSpawnFlame, RR_BIRD_COLORS };')(rectsOverlap, getPlayerDamageHitbox);

const TS = 16;
const makeGame = (overrides = {}) => {
  const game = {
    tileSize: TS,
    map: { width: 200, height: 40 },
    physicsScale: 1,
    characterConfigs: {},
    enemies: [],
    hurts: [],
    keys: new Set(),
    isSolid: () => false,
    isKeyDown: code => game.keys.has(code),
    hurtPlayer(category) { this.hurts.push(category); },
    resolveEntityTileId: e => 'tile-' + e.subtype,
    _getEntityPrefix: () => 'player',
    ...overrides
  };
  return game;
};
const makeHazard = (hazards, game, subtype, x, y, props = {}) => {
  const base = { type: 'obstacle', subtype, x, y, w: TS, h: TS, props };
  return hazards.rrCreateHazard(game, base, { props });
};
const run = (seconds, dt, fn) => { for (let t = 0; t < seconds - 1e-9; t += dt) fn(dt); };

// Palette entries (editor/entities-panel.js)
const palSource = stripModule(await read('editor/entities-panel.js'));
const stub = { on: () => () => {} };
const ENTITY_DEFS = new Function('state', 'events', 'html', 'render', 'useState', 'useEffect', 'useRef', 'useMemo',
  palSource + '\nreturn ENTITY_DEFS;')({}, stub, () => '', () => {}, () => {}, () => {}, () => {}, () => {});
const rrDefs = ENTITY_DEFS.filter(def => typeof def.subtype === 'string' && def.subtype.startsWith('rr_'));

// 1. Every hazard palette subtype is recognised by the module, and slime subtypes are not hazards.
{
  const expectedHazards = ['rr_fire', 'rr_flame', 'rr_lightning', 'rr_saw', 'rr_saw_b', 'rr_quicksand', 'rr_quicksand_b', 'rr_sand_tornado_b', 'rr_lava', 'rr_saw_loop', 'rr_saw_b_loop',
    'rr_fireball_up', 'rr_fireball_down', 'rr_fireball_left', 'rr_fireball_right',
    'rr_bird_blue', 'rr_bird_brown', 'rr_bird_green', 'rr_bird_greyish', 'rr_bird_greyish_1', 'rr_bird_purple', 'rr_bird_red', 'rr_bird_yellow'];
  for (const subtype of expectedHazards) {
    assert(rrDefs.some(def => def.subtype === subtype), subtype + ' has a palette entry');
    assert(hazards.rrIsHazard({ subtype }), subtype + ' is a Rocky Roads hazard');
  }
  assert.equal(hazards.rrIsHazard({ subtype: 'rr_spikes' }), false, 'existing spikes are not hazards');
  assert.equal(hazards.rrIsFireSlime({ subtype: 'rr_slime_fire' }), true);
  assert.equal(hazards.rrIsFireSlime({ subtype: 'slime_fire' }), false, 'Kenney fire slime is not affected');
}

// Fire slimes exist in the palette and are recognised as fire slimes.
{
  assert(rrDefs.some(def => def.subtype === 'rr_slime_fire'), 'fire slime palette entry');
  assert(rrDefs.some(def => def.subtype === 'rr_slime_fire_b'), 'fire slime B palette entry');
}

// 2. Birds: eight colours, distinct palette speeds, Bird-Amigaish-<Colour> default tiles.
{
  const birds = rrDefs.filter(def => !def.artRotation && def.subtype.startsWith('rr_bird_'));
  assert.equal(birds.length, 8, 'eight bird palette entries');
  const speeds = new Set(birds.map(def => def.defaultProps.speed));
  assert.equal(speeds.size, 8, 'each colour has its own speed');
  for (const def of birds) {
    const colour = def.subtype.slice('rr_bird_'.length);
    const name = colour.split('_').map(p => p[0].toUpperCase() + p.slice(1)).join('-');
    assert.equal(def.defaultProps.animationPrefix, 'rocky_roads_bird_' + colour);
    assert.match(def.defaultTileId, /^Rocky-Roads-Bird-Amigaish-/);
  }
  assert.equal(rrDefs.find(def => def.subtype === 'rr_bird_blue').defaultProps.speed, 2.0);
  assert.equal(rrDefs.find(def => def.subtype === 'rr_bird_yellow').defaultProps.speed, 3.5);
}

// 3. Bird flight speed per colour, and turning at a wall.
{
  const game = makeGame();
  for (const def of rrDefs.filter(d => d.subtype.startsWith('rr_bird_'))) {
    const bird = makeHazard(hazards, game, def.subtype, 10 * TS, 5 * TS, def.defaultProps);
    const startX = bird.x;
    run(1, 1 / 60, dt => hazards.rrFlyBird(game, bird, dt));
    const moved = (startX - bird.x) / TS;
    assert(Math.abs(moved - def.defaultProps.speed) < 0.05, def.subtype + ' flies at its speed');
    assert.equal(bird.direction, -1, 'bird keeps its palette facing (left)');
    assert.equal(bird.y, 5 * TS + (TS - bird.h) / 2, 'birds ignore gravity (centred in their cell)');
  }
  const wallGame = makeGame({ isSolid: c => c >= 10 });
  const bird = makeHazard(hazards, wallGame, 'rr_bird_red', 8 * TS, 5 * TS, { speed: 3, direction: -1 });
  bird.direction = 1;
  run(1, 1 / 60, dt => hazards.rrFlyBird(wallGame, bird, dt));
  assert.equal(bird.direction, -1, 'bird turns at a solid wall');
  assert(bird.x + bird.w <= 10 * TS + 0.01, 'bird never enters the wall');
}

// 4. Birds hurt only beak-first.
{
  const game = makeGame();
  const bird = makeHazard(hazards, game, 'rr_bird_blue', 0, 0, { speed: 2 });
  bird.direction = 1;
  const ahead = { x: 8, y: 0, w: 16, h: 16 };
  const behind = { x: -8, y: 0, w: 16, h: 16 };
  hazards.rrCollide(game, bird, ahead);
  assert.deepEqual(game.hurts, ['flyer'], 'beak-first hit hurts');
  game.hurts.length = 0;
  hazards.rrCollide(game, bird, behind);
  assert.deepEqual(game.hurts, [], 'a hit from behind does not hurt');
}

// 5. Saws: stationary stays put; horizontal path runs 0..3 cells and bounces.
{
  const game = makeGame();
  // Saws are centred in their cell, so paths are measured from each saw's own start.
  const still = makeHazard(hazards, game, 'rr_saw', 5 * TS, 5 * TS, { motion: 'stationary', pathLength: 3, speed: 2 });
  const still0 = still.x;
  run(3, 0.01, dt => hazards.rrUpdateHazard(game, still, dt));
  assert.equal(still.x, still0, 'stationary saw does not move');
  const saw = makeHazard(hazards, game, 'rr_saw', 5 * TS, 5 * TS, { motion: 'horizontal', pathLength: 3, speed: 2 });
  const saw0 = saw.x;
  let maxX = 0;
  run(2, 0.01, dt => { hazards.rrUpdateHazard(game, saw, dt); maxX = Math.max(maxX, saw.x); });
  assert(Math.abs(maxX - (saw0 + 3 * TS)) < 0.5, 'path ends three cells from the origin');
  assert(Math.abs(saw.x - (saw0 + 2 * TS)) < 1, 'saw bounced back after the end');
  const vertical = makeHazard(hazards, game, 'rr_saw_b', 5 * TS, 5 * TS, { motion: 'vertical', pathLength: 2, speed: 1 });
  const vx0 = vertical.x, vy0 = vertical.y;
  run(1, 0.01, dt => hazards.rrUpdateHazard(game, vertical, dt));
  assert(Math.abs(vertical.y - (vy0 + TS)) < 1, 'vertical saw moves on y');
  assert.equal(vertical.x, vx0, 'vertical saw stays on x');
}

// 5b. Loop saws (RR46.1): a closed rectangle of width x height cells, clockwise from the anchor, one lap per perimeter.
{
  const pal = rrDefs.find(def => def.subtype === 'rr_saw_loop');
  assert(pal, 'loop saw palette entry');
  assert.deepEqual({ w: pal.defaultProps.width, h: pal.defaultProps.height, s: pal.defaultProps.speed }, { w: 4, h: 3, s: 3 }, 'loop saw defaults match Pixel Frog');
  assert(rrDefs.some(def => def.subtype === 'rr_saw_b_loop'), 'loop saw B palette entry');
  const game = makeGame();
  const loop = makeHazard(hazards, game, 'rr_saw_loop', 5 * TS, 5 * TS, { width: 4, height: 3, speed: 3 });
  const ax = 5 * TS + TS / 2, ay = 5 * TS + TS / 2;
  assert(loop._rrLoop, 'loop saw has a track');
  assert.equal(loop._rrLoop.path.length, 2 * (4 + 3) * TS, 'perimeter is 2 * (width + height) cells');
  assert.equal(loop._rrLoop.links.length, Math.round(14 / 0.5), 'one link every half cell');
  const centre = h => ({ x: h.x + h.w / 2, y: h.y + h.h / 2 });
  let c = centre(loop);
  assert(Math.abs(c.x - ax) < 1e-6 && Math.abs(c.y - ay) < 1e-6, 'centred on the anchor by default');
  run(1, 0.01, dt => hazards.rrUpdateHazard(game, loop, dt));
  c = centre(loop);
  assert(Math.abs(c.x - (ax + 3 * TS)) < 0.5 && Math.abs(c.y - ay) < 0.5, 'after 1 s at 3 cells/s the blade is 3 cells along the top edge');
  hazards.rrUpdateHazard(game, loop, 0.5);
  c = centre(loop);
  assert(Math.abs(c.x - (ax + 4 * TS)) < 0.5 && Math.abs(c.y - (ay + 0.5 * TS)) < 0.5, 'the corner turns down the right edge');
  // One full lap returns the blade to its anchor.
  const fresh = makeHazard(hazards, game, 'rr_saw_loop', 5 * TS, 5 * TS, { width: 4, height: 3, speed: 3 });
  hazards.rrUpdateHazard(game, fresh, 14 / 3);
  c = centre(fresh);
  assert(Math.abs(c.x - ax) < 0.01 && Math.abs(c.y - ay) < 0.01, 'one lap returns to the anchor');
  // Contact hurts the player like any saw.
  game.hurts.length = 0;
  hazards.rrCollide(game, loop, { x: loop.x, y: loop.y, w: 16, h: 16 });
  assert.deepEqual(game.hurts, ['hazard'], 'loop saw hurts on contact');
  // Alignment: top and bottom move the anchor to the cell's edge.
  const top = makeHazard(hazards, game, 'rr_saw_loop', 5 * TS, 5 * TS, { verticalAlign: 'top' });
  assert(Math.abs(centre(top).y - 5 * TS) < 1e-6, 'top alignment anchors on the cell top');
  const bottom = makeHazard(hazards, game, 'rr_saw_b_loop', 5 * TS, 5 * TS, { verticalAlign: 'bottom' });
  assert(Math.abs(centre(bottom).y - 6 * TS) < 1e-6, 'bottom alignment anchors on the cell bottom');
  // Track Hidden only hides the links; the blade still rides the track.
  const hidden = makeHazard(hazards, game, 'rr_saw_loop', 5 * TS, 5 * TS, { trackVisible: false });
  assert.equal(hidden._rrLoop.trackVisible, false, 'Track Hidden is kept on the saw');
  assert.equal(makeHazard(hazards, game, 'rr_saw_loop', 0, 0, {})._rrLoop.trackVisible, true, 'track is visible by default');
  // Defaults and clamping: fractions are kept, cells stay between 1 and 50, speed defaults to 3.
  const frac = makeHazard(hazards, game, 'rr_saw_loop', 0, 0, { width: 2.5, height: 3 });
  assert(Math.abs(frac._rrLoop.path.length - 2 * (2.5 + 3) * TS) < 1e-6, 'fractional width is kept');
  const none = makeHazard(hazards, game, 'rr_saw_loop', 0, 0, {});
  assert.equal(none._rrLoop.path.length, 14 * TS, 'missing width and height use 4 by 3');
  assert.equal(none._rrSpeed, 3, 'missing speed defaults to 3');
  const big = makeHazard(hazards, game, 'rr_saw_loop', 0, 0, { width: 99, height: 0 });
  assert.equal(big._rrLoop.path.length, 2 * (50 + 1) * TS, 'width clamps to 50 and height to 1');
}

// 6. Quicksand: sinks to the bottom unless the player jumps; slows walking.
{
  const game = makeGame();
  const sand = { type: 'obstacle', subtype: 'rr_quicksand', alive: true, x: 0, y: 0, w: 16, h: 48 };
  const p = { x: 0, y: 0, w: 16, h: 16, vy: 0, grounded: false, invincible: 0 };
  run(2, 1 / 60, () => { game.enemies = [sand]; hazards.rrPlayerZones(game, p, 1 / 60); });
  assert.equal(p.y, 32, 'player sinks to the bottom of the block');
  assert.equal(p._rrSlow, 0.5, 'walk speed halves in quicksand');
  assert.deepEqual(game.hurts, [], 'quicksand does not hurt');
  game.keys.add('jump');
  game.enemies = [sand];
  hazards.rrPlayerZones(game, p, 1 / 60);
  assert(p.vy < 0, 'jump in quicksand gives upward speed');
  assert(p.y <= 32, 'a jump does not sink the player further');
}

// 7. Sand tornado B: lifts the player; a jump escapes for a short time.
{
  const game = makeGame();
  const tornado = makeHazard(hazards, game, 'rr_sand_tornado_b', 0, 0, { motion: 'stationary', speed: 1 });
  Object.assign(tornado, { x: 0, y: -300, w: 48, h: 400 }); // tall enough to hold a second of lift
  const p = { x: 16, y: 40, w: 16, h: 16, vy: 0, grounded: true, invincible: 0 };
  game.enemies = [tornado];
  run(1, 1 / 60, dt => { hazards.rrPlayerZones(game, p, dt); game.enemies = [tornado]; });
  assert(p.y < 40 - 2.5 * TS, 'tornado lifts the player about three cells a second');
  assert.deepEqual(game.hurts, [], 'tornado does not hurt on contact');
  const q = { x: 16, y: 40, w: 16, h: 16, vy: 0, grounded: false, invincible: 0 };
  game.keys.add('jump');
  game.enemies = [tornado];
  hazards.rrPlayerZones(game, q, 1 / 60);
  game.keys.delete('jump');
  const liftStart = q.y;
  run(0.5, 1 / 60, dt => { game.enemies = [tornado]; hazards.rrPlayerZones(game, q, dt); });
  assert.equal(q.y, liftStart, 'no lift while escaping');
  run(1, 1 / 60, dt => { game.enemies = [tornado]; hazards.rrPlayerZones(game, q, dt); });
  assert(q.y < liftStart, 'lift resumes after the escape window');
}

// 7b. Sand tornado B: the lifted player spins; the spin stops and the player is upright once they leave the funnel.
{
  const game = makeGame();
  const tornado = makeHazard(hazards, game, 'rr_sand_tornado_b', 0, 0, { motion: 'stationary', speed: 1 });
  Object.assign(tornado, { x: 0, y: -300, w: 48, h: 400 });
  const p = { x: 16, y: 40, w: 16, h: 16, vy: 0, grounded: true, invincible: 0 };
  game.enemies = [tornado];
  run(0.5, 1 / 60, dt => { game.enemies = [tornado]; hazards.rrPlayerZones(game, p, dt); });
  assert(p._rrSpinOn === true && p._rrSpin > 0, 'the lifted player spins');
  const spin0 = p._rrSpin;
  run(0.1, 1 / 60, dt => { game.enemies = [tornado]; hazards.rrPlayerZones(game, p, dt); });
  assert(p._rrSpin !== spin0, 'the spin keeps turning while the player is lifted');
  game.enemies = [];
  run(1, 1 / 60, dt => hazards.rrPlayerZones(game, p, dt));
  assert.equal(p._rrSpinOn, false, 'the spin stops once the player leaves the funnel');
  assert.equal(p._rrSpin, 0, 'the player is upright again');
}

// 8. Fire slime: a flame every half cell walked; one flame on death.
{
  const game = makeGame();
  const slime = { type: 'enemy', subtype: 'rr_slime_fire', alive: true, _dying: false, x: 0, y: 0, w: 16, h: 16, direction: 1 };
  hazards.rrFireSlimeTrail(game, slime);
  slime.x += 8; hazards.rrFireSlimeTrail(game, slime);
  slime.x += 16; hazards.rrFireSlimeTrail(game, slime);
  const flames = game.enemies.filter(e => e.subtype === 'rr_flame');
  assert.equal(flames.length, 3, 'three flames for 1.5 cells walked');
  assert.equal(flames[0].props.animationPrefix, 'rocky_roads_flame');
  assert.equal(flames[0].tileId, 'Rocky-Roads-Flame-Amigaish-Frame-1');
  hazards.rrFireSlimeDeath(game, slime);
  const after = game.enemies.filter(e => e.subtype === 'rr_flame');
  assert.equal(after.length, 4, 'death leaves one flame');
  assert.equal(after[3].x, slime.x + slime.w, 'death flame sits in front of the slime');
  const flame = after[3];
  run(10, 0.05, dt => hazards.rrUpdateHazard(game, flame, dt));
  assert.equal(flame.alive, true, 'death flame stays as an obstacle');
  const trail = after[0];
  run(4.5, 0.05, dt => hazards.rrUpdateHazard(game, trail, dt));
  assert.equal(trail.alive, false, 'trail flame burns out after its lifetime');
}

// 9. Fireball launchers: rotation per direction, travel, range and respawn.
{
  const game = makeGame();
  const expected = { up: -90, down: 90, left: 180, right: 0 };
  for (const dir of Object.keys(expected)) {
    const ball = makeHazard(hazards, game, 'rr_fireball_' + dir, 10 * TS, 10 * TS, { frequency: 2 });
    assert.equal(Math.round(ball.rotation), expected[dir], 'fireball ' + dir + ' rotation');
  }
  const ball = makeHazard(hazards, game, 'rr_fireball_right', 10 * TS, 10 * TS, { frequency: 2 });
  const ball0 = ball.x;
  run(1, 1 / 60, dt => hazards.rrUpdateHazard(game, ball, dt));
  assert(Math.abs((ball.x - ball0) / TS - 4) < 0.05, 'fireball flies four cells a second');
  run(4, 1 / 60, dt => hazards.rrUpdateHazard(game, ball, dt));
  assert.equal(ball._rrHidden, true, 'fireball retires past its range');
  const fresh = makeHazard(hazards, game, 'rr_fireball_right', 10 * TS, 10 * TS, { frequency: 2 });
  const fresh0 = fresh.x;
  let steps = 0;
  while (!fresh._rrHidden && steps < 3000) { hazards.rrUpdateHazard(game, fresh, 1 / 60); steps++; }
  let waited = 0;
  while (fresh._rrHidden && waited < 600) { hazards.rrUpdateHazard(game, fresh, 1 / 60); waited++; }
  assert.equal(fresh._rrHidden, false, 'fireball respawns after its frequency');
  assert(waited / 60 >= 1.9 && waited / 60 <= 2.1, 'respawn waits about the frequency');
  assert(Math.abs(fresh.x - fresh0) < TS / 8, 'fireball respawns at its placed cell');
}

// Sand tornado B dust cycles through its 8 frames at the funnel base.
{
  const tornado = makeHazard(hazards, makeGame(), 'rr_sand_tornado_b', 0, 0, { motion: 'stationary' });
  const seen = new Set();
  const dustGame = makeGame();
  for (let i = 0; i < 120; i++) {
    hazards.rrUpdateHazard(dustGame, tornado, 1 / 60);
    seen.add(tornado._rrDustTile);
  }
  assert.equal(seen.size, 8, 'dust cycles all 8 frames');
  assert([...seen].every(t => /^Rocky-Roads-Dust-Amigaish-B-Frame-\d+$/.test(t)), 'dust uses the B frame names');
}

// Hazard sprites scale to the tile size by their art pixels; a hidden fireball keeps a real tile.
{
  const fb = makeHazard(hazards, makeGame(), 'rr_fireball_up', 0, 0, { frequency: 2 });
  assert.equal(fb.w, 14 * TS / 16, 'fireball width scales to the tile size');
  assert.equal(fb.h, 10 * TS / 16, 'fireball height scales to the tile size');
  hazards.rrUpdateHazard(makeGame(), fb, 1 / 60);
  const keep = fb.tileId;
  assert(keep, 'visible fireball has a tile');
  fb._rrHidden = true;
  hazards.rrUpdateHazard(makeGame(), fb, 1 / 60);
  assert.equal(fb.tileId, keep, 'hidden fireball keeps its tile');
}

// Small flame: a placed one is permanent, a spawned trail flame still expires after its lifetime.
{
  const game = makeGame();
  const placed = makeHazard(hazards, game, 'rr_flame', 5 * TS, 5 * TS);
  assert.equal(placed._rrLife, Infinity, 'placed small flame never expires');
  run(10, 1 / 60, dt => hazards.rrUpdateHazard(game, placed, dt));
  assert.equal(placed.alive, true, 'placed small flame stays after 10 seconds');
  hazards.rrSpawnFlame(game, 0, 0);
  const trail = game.enemies[game.enemies.length - 1];
  run(5, 1 / 60, dt => hazards.rrUpdateHazard(game, trail, dt));
  assert.equal(trail.alive, false, 'trail flame expires after its lifetime');
  assert(rrDefs.some(def => def.subtype === 'rr_flame' && def.defaultTileId === 'Rocky-Roads-Flame-Amigaish-Frame-1'), 'small flame palette entry');
  assert(rrDefs.some(def => def.subtype === 'rr_fire' && def.defaultTileId === 'Rocky-Roads-Big-Flame-Amigaish-Frame-1'), 'big flame palette entry kept');
}

// Lightning: a static damaging obstacle, indestructible through the hazard set.
{
  const game = makeGame();
  const bolt = makeHazard(hazards, game, 'rr_lightning', 40 * TS, 40 * TS);
  assert(hazards.rrIsHazard(bolt), 'lightning is a hazard');
  assert.equal(bolt.w, 32, 'lightning keeps its 32px art size at tile size 16');
  assert.equal(bolt.y + bolt.h, 40 * TS + TS, 'lightning bottom sits on the bottom edge of the tapped cell');
  const x0 = bolt.x, y0 = bolt.y;
  run(2, 1 / 60, dt => hazards.rrUpdateHazard(game, bolt, dt));
  assert.equal(bolt.x, x0, 'lightning does not move horizontally');
  assert.equal(bolt.y, y0, 'lightning does not move vertically');
  const p = { x: bolt.x + 4, y: bolt.y + 4, w: 12, h: 16, vy: 0 };
  hazards.rrCollide(game, bolt, p);
  assert.deepEqual(game.hurts, ['hazard'], 'lightning hurts on contact');
  assert(rrDefs.some(def => def.subtype === 'rr_lightning' && def.defaultTileId === 'Rocky-Roads-Lightning-Amigaish-Frame-1'), 'lightning palette entry');
}

// Bird riding: a falling player who lands on the back rides the bird; the beak side still hurts.
{
  const game = makeGame();
  const bird = makeHazard(hazards, game, 'rr_bird_blue', 0, 0, { direction: 1, speed: 1 });
  bird.x = 100; bird.y = 100; bird.direction = 1;
  // Landing on the back: centre (110) behind the beak centre (111), bottom 2px into the top edge.
  const p = { x: 104, y: 86, w: 12, h: 16, vy: 50 };
  hazards.rrCollide(game, bird, p);
  assert.deepEqual(game.hurts, [], 'landing on the back does not hurt');
  assert.equal(p.y, bird.y + bird.h / 2 - 16 - p.h, 'player is set 16px above the bird midpoint');
  assert.equal(p._rrRide, bird, 'player rides the bird');
  assert.equal(p.vy, 0, 'landing stops the fall');

  // The bird flies right and carries the rider by its step.
  const x0 = p.x;
  hazards.rrUpdateHazard(game, bird, 1 / 60);
  assert(bird._rrStep > 0, 'bird records its step');
  hazards.rrPlayerZones(game, p, 1 / 60);
  assert(Math.abs((p.x - x0) - bird._rrStep) < 1e-9, 'rider moves with the bird');
  assert.equal(p.y, bird.y + bird.h / 2 - 16 - p.h, 'rider stays 16px above the bird midpoint');
  assert.equal(p._rrRide, bird, 'rider still riding');

  // A jump ends the ride.
  p.vy = -300;
  hazards.rrPlayerZones(game, p, 1 / 60);
  assert.equal(p._rrRide, null, 'a jump ends the ride');

  // Walking off the back ends the ride.
  const walker = { x: 104, y: 84, w: 12, h: 16, vy: 0, _rrRide: bird };
  walker.x = bird.x + bird.w + 5;
  hazards.rrPlayerZones(game, walker, 1 / 60);
  assert.equal(walker._rrRide, null, 'walking off the back ends the ride');

  // The beak side hurts even when the player lands on it.
  const beakGame = makeGame();
  const beakPlayer = { x: 118, y: 86, w: 12, h: 16, vy: 50 };
  hazards.rrCollide(beakGame, bird, beakPlayer);
  assert.deepEqual(beakGame.hurts, ['flyer'], 'landing on the beak hurts');
  assert.equal(beakPlayer._rrRide, undefined, 'beak landing does not ride');

  // Side contact at mid-height and rising contact on the back do nothing.
  const sideGame = makeGame();
  hazards.rrCollide(sideGame, bird, { x: 90, y: 110, w: 12, h: 16, vy: 0 });
  assert.deepEqual(sideGame.hurts, [], 'tail-side contact does nothing');
  const risingGame = makeGame();
  const rising = { x: 104, y: 86, w: 12, h: 16, vy: -40 };
  hazards.rrCollide(risingGame, bird, rising);
  assert.equal(rising._rrRide, undefined, 'a rising player does not land');
  assert.deepEqual(risingGame.hurts, [], 'a rising player on the back is not hurt');
}

// Crates: the right push probes the leading edge and passes the crate as caller, so an off-grid crate never blocks itself.
{
  const engineSource = (await read('export/templates/engine-rules.js.tpl')) + '\n' + (await read('export/templates/engine-input.js.tpl')) + '\n' + (await read('export/templates/engine-director.js.tpl')) + '\n' + (await read('export/templates/engine-overworld.js.tpl')) + '\n' + (await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n' + (await read('export/templates/engine.js.tpl'));
  assert.match(engineSource, /pushBlocked\(o\.x \+ o\.w \+ 0\.5\)/, 'right push probes past the leading edge');
  assert.match(engineSource, /pushBlocked\(o\.x - 0\.5\)/, 'left push probes past the leading edge');
  assert.match(engineSource, /this\.isSolid\(col, cy, false, o\.subtype, o\)/, 'the push probe passes the crate as caller');
}

// 7c. Sand tornado B: at the top the player holds one height and sweeps across the funnel's width.
{
  const game = makeGame();
  const tornado = makeHazard(hazards, game, 'rr_sand_tornado_b', 0, 0, { motion: 'stationary', speed: 1 });
  Object.assign(tornado, { x: 0, y: -300, w: 48, h: 400 });
  const p = { x: 16, y: -298, w: 16, h: 16, vy: 0, grounded: false, invincible: 0 };
  const ys = new Set();
  const xs = [];
  run(3, 1 / 60, dt => {
    game.enemies = [tornado];
    hazards.rrPlayerZones(game, p, dt);
    if (p._rrAtTop) { ys.add(p.y); xs.push(p.x); }
  });
  assert(xs.length > 100, 'the player reaches the top of the funnel');
  assert.equal(ys.size, 1, 'at the top the player holds one height (no jitter)');
  assert(Math.min(...xs) >= 0 && Math.max(...xs) <= 48 - 16, 'at the top the player stays within the funnel width');
  assert(Math.max(...xs) - Math.min(...xs) > 20, 'at the top the player sweeps across the width');
}

// 7d. Sand tornado B: a jump in the funnel launches the player up instead of dropping them.
{
  const game = makeGame();
  const tornado = makeHazard(hazards, game, 'rr_sand_tornado_b', 0, 0, { motion: 'stationary', speed: 1 });
  Object.assign(tornado, { x: 0, y: -300, w: 48, h: 400 });
  const p = { x: 16, y: 0, w: 16, h: 16, vy: 0, grounded: false, invincible: 0 };
  game.keys.add('jump');
  game.enemies = [tornado];
  hazards.rrPlayerZones(game, p, 1 / 60);
  game.keys.delete('jump');
  assert(p.vy < 0, 'a jump in the funnel gives upward speed');
  run(0.4, 1 / 60, dt => {
    p.vy += 900 * dt;
    p.y += p.vy * dt;
    game.enemies = [tornado];
    hazards.rrPlayerZones(game, p, dt);
  });
  assert(p.y < -20, 'the jump carries the player up the funnel instead of dropping them');
}

// Draw order: birds and quicksand are weighted above the player.
{
  const rendererSource = await read('export/templates/renderer.js.tpl');
  assert.match(rendererSource, /if \(ent === player\) return 60;/, 'the player keeps weight 60');
  assert.match(rendererSource, /rr_quicksand_b'[^\n]*\|\|[^\n]*startsWith\('rr_bird_'\)\)\s*return 65;/, 'quicksand and birds are weighted 65, above the player');
  assert.match(rendererSource, /ent === player && ent\._rrSpinOn/, 'the player spins in the funnel');
}

// Spike Sherpa slimes: sheets, palette, frame tagging and the top-contact rule.
{
  const sherpaSubtypes = ['rr_spike_sherpa_slime', 'rr_spike_sherpa_slime_2', 'rr_spike_sherpa_slime_b'];
  const sheetFiles = ['amigaish', 'amigaish-2', 'amigaish-b'];
  const sherpaDefs = sherpaSubtypes.map(s => rrDefs.find(def => def.subtype === s));
  assert(sherpaDefs.every(Boolean), 'three Spike Sherpa palette entries');
  const assetsSource = await read('utils/assets.js');
  for (let i = 0; i < 3; i++) {
    const def = sherpaDefs[i];
    assert.equal(def.type, 'enemy', def.subtype + ' is an enemy');
    assert.equal(def.source, 'Rocky Roads', def.subtype + ' sits under Rocky Roads');
    assert.equal(hazards.rrIsHazard(def), false, def.subtype + ' is not a hazard');
    assert.equal(def.defaultProps.animationPrefix, 'rocky_roads_spike_sherpa_slime' + ['', '_2', '_b'][i]);
    const yaml = await read('assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-' + sheetFiles[i] + '.yaml');
    const names = [...yaml.matchAll(/^\s+- name: (\S+)/gm)].map(m => m[1]);
    assert.equal(names.length, 7, sheetFiles[i] + ' has 4 walk and 3 death frames');
    assert(names.every(n => /^Rocky-Roads-Spike-Sherpa-Slime(?:-2|-B)?-(?:Walk|Death)-Frame-\d$/.test(n)), sheetFiles[i] + ' uses the slime frame pattern');
    assert(names.includes(def.defaultTileId), def.subtype + ' default tile is in its sheet');
    assert(names.includes(def.defaultProps.deathTileId), def.subtype + ' death tile is in its sheet');
    assert(assetsSource.includes("'assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-" + sheetFiles[i] + ".png'"), sheetFiles[i] + ' is registered in utils/assets.js');
  }
  assert(assetsSource.includes("Spike-Sherpa-Slime(?:-2|-B|-Sandy|-Yellow)?)-(Walk|Death)-Frame-(\\d+)"), 'Sherpa frames tag as slime walk and death');

  const sherpaEngineSource = (await read('export/templates/engine-rules.js.tpl')) + '\n' + (await read('export/templates/engine-input.js.tpl')) + '\n' + (await read('export/templates/engine-director.js.tpl')) + '\n' + (await read('export/templates/engine-overworld.js.tpl')) + '\n' + (await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n' + (await read('export/templates/engine.js.tpl'));
  const helperStart = sherpaEngineSource.indexOf('function isSpikeSherpaSlime(entity)');
  const helperEnd = sherpaEngineSource.indexOf('function isIndestructibleSpike(entity)');
  assert(helperStart >= 0 && helperEnd > helperStart, 'Sherpa helpers sit before isIndestructibleSpike');
  const { isSpikeSherpaSlime, isSherpaTopLanding } = new Function(
    stripModule(sherpaEngineSource.slice(helperStart, helperEnd)) + '\nreturn { isSpikeSherpaSlime, isSherpaTopLanding };'
  )();
  for (const s of sherpaSubtypes) assert(isSpikeSherpaSlime({ subtype: s }), s + ' is a Sherpa');
  for (const s of ['rr_slime_green', 'rr_slime_fire_b', 'slime_spike', 'rr_spike_sherpa_slime_x']) assert(!isSpikeSherpaSlime({ subtype: s }), s + ' is not a Sherpa');
  const sherpa = { subtype: 'rr_spike_sherpa_slime', x: 0, y: 100, w: 16, h: 16 };
  assert(isSherpaTopLanding(sherpa, { vy: 2, y: 85, h: 16 }), 'falling onto the top is a top landing');
  assert(!isSherpaTopLanding(sherpa, { vy: 2, y: 95, h: 16 }), 'side contact is not a top landing');
  assert(!isSherpaTopLanding(sherpa, { vy: -2, y: 85, h: 16 }), 'rising into the slime is not a top landing');
  assert(!isSherpaTopLanding({ ...sherpa, subtype: 'rr_slime_green' }, { vy: 2, y: 85, h: 16 }), 'green slimes keep the stomp rule');
  assert.match(sherpaEngineSource, /if \(stomping && isSpikeSherpaSlime\(e\)\) \{\s*this\.damagePlayer\(\);\s*continue;/, 'top landing hurts the player before the stomp branch');
  assert.match(sherpaEngineSource, /if \(isSherpaTopLanding\(enemy, player, this\.gravityDirection\)\) continue;/, 'attacks leave top landings to the collision pass, using gravity (SH44.6)');
}

console.log('rocky-roads-hazards: all checks passed');
