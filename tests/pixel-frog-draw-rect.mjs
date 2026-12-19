// Source-text contract (PR60.2): the export subtype sets and the renderer and engine call sites are checked as text, because they are wiring between classic templates that are not imported. Draw sizes are checked by running the editor worker in a VM (tests/helpers/worker-harness.mjs).
// Pixel Frog draw sizes (PF42.5): every scaled entity draws at its reference size in tiles, on the reference edge,
// in the runtime helper pixelFrogDrawRect, and the editor worker draws the same rectangles.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';
import { loadRenderingWorker, drawImages } from './helpers/worker-harness.mjs';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const stripModule = text => text.replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-6, label + ': ' + actual + ' !== ' + expected);

const sources = await Promise.all(['pixel-frog-fruit', 'pixel-frog-boxes', 'pixel-frog-traps', 'pixel-frog-saws', 'pixel-frog-heads']
  .map(name => read('export/templates/' + name + '.js.tpl')));
const api = new Function(sources.map(stripModule).join('\n') + `
return { pixelFrogDrawRect, pixelFrogBoxSize, pixelFrogFireArt, PF_BOX_DRAW, PF_SPIKED_BALL, PF_SPIKE_HEAD, PF_ROCK_HEAD, PF_TRAMPOLINE, PF_ARROW, PF_FIRE };`)();

// Entity sizes in tiles, from the editor's entity definitions (entitySize in upstream game.js).
const SIZES = {
  pf_spike_head: [2.68, 2.66], pf_rock_head: [2, 2], pf_spiked_ball: [1.7, 1.7],
  pf_trampoline: [1.55, 0.48], pf_arrow: [0.9, 0.9], pf_saw_oscillate: [38 / 16, 38 / 16], pf_saw_loop: [38 / 16, 38 / 16]
};

for (const ts of [16, 32, 48]) {
  // Boxes: 1.55 × 1.35 tiles, centred across and resting on the entity's bottom edge.
  for (const subtype of ['pf_box_1', 'pf_box_2', 'pf_box_3', 'pf_box_empty']) {
    const size = api.pixelFrogBoxSize(subtype, ts);
    const entity = { subtype, w: size.w, h: size.h };
    const r = api.pixelFrogDrawRect(entity, ts);
    close(r.w, 1.55 * ts, subtype + ' width @' + ts);
    close(r.h, 1.35 * ts, subtype + ' height @' + ts);
    close(r.x + r.w / 2, entity.w / 2, subtype + ' centred @' + ts);
    close(r.y + r.h, entity.h, subtype + ' bottom edge @' + ts);
  }

  // Heads and the spiked ball: centred squares.
  const squares = [['pf_spike_head', 2.625], ['pf_rock_head', 2.625], ['pf_spiked_ball', 1.75]];
  for (const [subtype, tiles] of squares) {
    const [w, h] = SIZES[subtype] ? SIZES[subtype].map(v => v * ts) : [ts, ts];
    const entity = { subtype, w, h };
    const r = api.pixelFrogDrawRect(entity, ts);
    close(r.w, tiles * ts, subtype + ' size @' + ts);
    close(r.h, tiles * ts, subtype + ' height @' + ts);
    close(r.x + r.w / 2, entity.w / 2, subtype + ' centred x @' + ts);
    close(r.y + r.h / 2, entity.h / 2, subtype + ' centred y @' + ts);
  }

  // Trampoline: 1.75 tile art on its bottom edge. Arrow: 1.125 tile art, centred.
  const tramp = { subtype: 'pf_trampoline', w: 1.55 * ts, h: 0.48 * ts };
  const tr = api.pixelFrogDrawRect(tramp, ts);
  close(tr.w, 1.75 * ts, 'trampoline size @' + ts);
  close(tr.y + tr.h, tramp.h, 'trampoline bottom edge @' + ts);
  const arrow = { subtype: 'pf_arrow', w: 0.9 * ts, h: 0.9 * ts };
  const ar = api.pixelFrogDrawRect(arrow, ts);
  close(ar.w, 1.125 * ts, 'arrow size @' + ts);
  close(ar.x + ar.w / 2, arrow.w / 2, 'arrow centred @' + ts);

  // Fire: 1 × 2 tile art for every side, before rotation.
  for (const subtype of ['pf_fire', 'pf_fire_right', 'pf_fire_down', 'pf_fire_left']) {
    const fire = { subtype, w: ts, h: ts };
    const art = api.pixelFrogFireArt(fire, ts);
    close(art.w, ts, subtype + ' art width @' + ts);
    close(art.h, 2 * ts, subtype + ' art height @' + ts);
  }
}

// Other Pixel Frog entities are not affected by the helper.
assert.equal(api.pixelFrogDrawRect({ subtype: 'pf_platform_oscillate', w: 32, h: 16 }, 16), null);

// Editor worker: run it on one entity per shape, in a one-cell box at tile (4, 4), and compare what it draws
// with the runtime rectangle for a one-cell entity at the same place. The worker draws from the cell origin.
const worker = loadRenderingWorker();
const CELL = 4;
function drawOne(subtype, type, ts, props = {}) {
  const result = worker.renderEntities({
    tileSize: ts, tiles: [{ id: 'sprite' }],
    entities: [{ id: 'e', type, subtype, tileId: 'sprite', x: CELL, y: CELL, w: ts, h: ts, props: { layerId: 'E', ...props } }],
  });
  assert.deepEqual(result.errors, [], subtype + ' draws without errors @' + ts);
  // Rotated art is drawn after a translate to its centre; the last translate is that origin (0, 0 otherwise).
  const origin = result.calls.filter(c => c.name === 'translate').at(-1);
  const draws = drawImages(result.calls);
  draws.origin = origin ? { x: origin.args[0], y: origin.args[1] } : { x: 0, y: 0 };
  return draws;
}
const inCell = (draw, ts, origin = { x: 0, y: 0 }) => ({ x: origin.x + draw.dx - CELL * ts, y: origin.y + draw.dy - CELL * ts, w: draw.dw, h: draw.dh });
const sameRect = (actual, expected, label) => {
  close(actual.x, expected.x, label + ' x'); close(actual.y, expected.y, label + ' y');
  close(actual.w, expected.w, label + ' w'); close(actual.h, expected.h, label + ' h');
};

for (const ts of [16, 32, 48]) {
  for (const subtype of ['pf_box_1', 'pf_box_2', 'pf_box_3', 'pf_box_empty']) {
    const draws = drawOne(subtype, 'decoration', ts);
    assert.equal(draws.length, 1, subtype + ' draws once @' + ts);
    sameRect(inCell(draws[0], ts), api.pixelFrogDrawRect({ subtype, w: ts, h: ts }, ts), subtype + ' @' + ts);
  }
  for (const subtype of ['pf_spike_head', 'pf_rock_head']) {
    const draws = drawOne(subtype, 'obstacle', ts);
    assert.equal(draws.length, 1, subtype + ' draws once @' + ts);
    sameRect(inCell(draws[0], ts), api.pixelFrogDrawRect({ subtype, w: ts, h: ts }, ts), subtype + ' @' + ts);
  }
  // The spiked ball hangs on its chain in the worker, so only its size and centre line are compared.
  {
    const draws = drawOne('pf_spiked_ball', 'obstacle', ts, { ropeTiles: 3 });
    const ball = draws.at(-1);
    close(ball.dw, 1.75 * ts, 'spiked ball width @' + ts);
    close(ball.dh, 1.75 * ts, 'spiked ball height @' + ts);
    close(ball.dx + ball.dw / 2, CELL * ts + ts / 2, 'spiked ball centred x @' + ts);
  }
  for (const subtype of ['pf_fire', 'pf_fire_right', 'pf_fire_down', 'pf_fire_left']) {
    const draws = drawOne(subtype, 'obstacle', ts);
    assert.equal(draws.length, 1, subtype + ' draws once @' + ts);
    close(draws[0].dw, ts, subtype + ' art width @' + ts);
    close(draws[0].dh, 2 * ts, subtype + ' art height @' + ts);
  }
  {
    // Save point: 64x64 flag art at 4x4 tiles, centred on the cell and bottom-aligned (pixelFrogSavePointDrawRect).
    const draws = drawOne('pf_save_point', 'goalpost', ts, { isCheckpoint: true });
    assert.equal(draws.length, 1, 'save point draws once @' + ts);
    const flag = inCell(draws[0], ts);
    close(flag.w, 4 * ts, 'save point width @' + ts);
    close(flag.h, 4 * ts, 'save point height @' + ts);
    close(flag.x + flag.w / 2, ts / 2, 'save point centred x @' + ts);
    close(flag.y + flag.h, ts, 'save point bottom edge @' + ts);
  }
  {
    // Trophy: 4x4 tiles art on the 2.125 x 2.75 tile body at the cell's bottom, centred across the body.
    const draws = drawOne('pf_trophy', 'goalpost', ts);
    assert.equal(draws.length, 1, 'trophy draws once @' + ts);
    const art = inCell(draws[0], ts);
    close(art.w, 4 * ts, 'trophy width @' + ts);
    close(art.h, 4 * ts, 'trophy height @' + ts);
    close(art.x + art.w / 2, 2.125 * ts / 2, 'trophy centred on body @' + ts);
    close(art.y + art.h, ts, 'trophy bottom edge @' + ts);
  }
  {
    // Arrow: the art is centred across the cell as the runtime centres it on a 0.9-tile box at the cell origin.
    // Down the cell the worker puts the 0.9-tile box on the cell's bottom edge, so its y centre is one cell height
    // less 0.45 tiles. The runtime places the box from the entity, so this y convention is the worker's own.
    const draws = drawOne('pf_arrow', 'obstacle', ts);
    assert.equal(draws.length, 1, 'arrow draws once @' + ts);
    const arrow = inCell(draws[0], ts, draws.origin);
    close(arrow.w, 1.125 * ts, 'arrow width @' + ts);
    close(arrow.x + arrow.w / 2, api.pixelFrogDrawRect({ subtype: 'pf_arrow', w: 0.9 * ts, h: 0.9 * ts }, ts).x + arrow.w / 2, 'arrow x centre @' + ts);
    close(arrow.x + arrow.w / 2, 0.45 * ts, 'arrow x centre on the 0.9-tile box @' + ts);
    close(arrow.y + arrow.h / 2, ts - 0.45 * ts, 'arrow y centre on the bottom edge @' + ts);
  }
  {
    const draws = drawOne('pf_fruit_apple', 'item', ts);
    assert.equal(draws.length, 1, 'fruit draws once @' + ts);
    sameRect(inCell(draws[0], ts), api.pixelFrogDrawRect({ subtype: 'pf_fruit_apple', type: 'item', w: ts, h: ts }, ts), 'fruit @' + ts);
  }
}

// Every scaled subtype is in an export set (so it is exported), and the renderer and engine call the helpers.
{
  const exporter = await read('export/exporter.js');
  const setOf = name => {
    const m = exporter.match(new RegExp('const ' + name + ' = new Set\\((\\[[^\\]]*\\])\\)'));
    assert.ok(m, 'exporter.js defines ' + name);
    return JSON.parse(m[1].replace(/'/g, '"'));
  };
  const exported = [...setOf('PF_TRAP_EXPORT_SUBTYPES'), ...setOf('PF_HEAD_EXPORT_SUBTYPES'), ...setOf('PF_BOX_EXPORT_SUBTYPES')];
  const scaled = ['pf_box_1', 'pf_box_2', 'pf_box_3', 'pf_box_empty', 'pf_spike_head', 'pf_rock_head', 'pf_spiked_ball',
    'pf_fire', 'pf_fire_right', 'pf_fire_down', 'pf_fire_left', 'pf_trampoline', 'pf_arrow', 'pf_arrow_right', 'pf_arrow_down', 'pf_arrow_left'];
  for (const subtype of scaled) assert.ok(exported.includes(subtype), subtype + ' is in an export subtype set');
  const renderer = await read('export/templates/renderer.js.tpl');
  assert.ok(renderer.includes('pixelFrogDrawRect(ent, ts)'), 'renderer.js.tpl draws scaled entities with pixelFrogDrawRect');
  const engine = ((await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n' + (await read('export/templates/engine.js.tpl')));
  assert.ok(engine.includes('pixelFrogBoxSize(ent.subtype, ts)'), 'engine.js.tpl sizes boxes with pixelFrogBoxSize');
  // The editor worker draws every one of these subtypes (checked above by drawing each one).
  for (const subtype of ['pf_box_1', 'pf_spike_head', 'pf_rock_head', 'pf_spiked_ball', 'pf_fire', 'pf_trampoline', 'pf_arrow']) {
    assert.equal(drawOne(subtype, 'obstacle', 16, { ropeTiles: 3 }).length >= 1, true, 'rendering-worker draws ' + subtype);
  }
}

console.log('pixel-frog-draw-rect: ok');
