// Moving-player jitter check. The camera follows the player with a smoothing
// lerp, so in steady state the player's screen position must not change. At high
// magnification a one-world-pixel mismatch between camera snapping and sprite
// rounding shows as a visible flicker (four screen pixels at 400%), and flipped
// sprites used unsnapped fractional translates.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = ((await readFile(path.join(root, 'export/templates/slime-slick.js.tpl'), 'utf8')) + '\n' +
  (await readFile(path.join(root, 'export/templates/rocky-roads-hazards.js.tpl'), 'utf8')) + '\n' +
  (await readFile(path.join(root, 'export/templates/pixel-frog-hazards.js.tpl'), 'utf8')) + '\n' +
  (await readFile(path.join(root, 'export/templates/pixel-frog-surfaces.js.tpl'), 'utf8')) + '\n' +
  (await readFile(path.join(root, 'export/templates/pixel-frog-traps.js.tpl'), 'utf8')) + '\n' +
  (await readFile(path.join(root, 'export/templates/pixel-frog-saws.js.tpl'), 'utf8')) + '\n' +
  (await readFile(path.join(root, 'export/templates/pixel-frog-fruit.js.tpl'), 'utf8')) + '\n' +
  (await readFile(path.join(root, 'export/templates/pixel-frog-boxes.js.tpl'), 'utf8')) + '\n' +
  (await readFile(path.join(root, 'export/templates/pixel-frog-heads.js.tpl'), 'utf8')) + '\n' +
  (await readFile(path.join(root, 'export/templates/renderer.js.tpl'), 'utf8')) + '\n' +
  (await readFile(path.join(root, 'export/templates/renderer-hud.js.tpl'), 'utf8')))
  .replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const Renderer = new Function(source + '\nreturn Renderer;')();

function mockCanvas() {
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const draws = [];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const impl = {
    save() { stack.push(m.slice()); }, restore() { m = stack.pop() || [1, 0, 0, 1, 0, 0]; },
    scale(x, y) { m = mul(m, [x, 0, 0, y, 0, 0]); }, translate(x, y) { m = mul(m, [1, 0, 0, 1, x, y]); },
    rotate(a) { const c = Math.cos(a), s = Math.sin(a); m = mul(m, [c, s, -s, c, 0, 0]); },
    setTransform(a, b, c, d, e, f) { m = [a, b, c, d, e, f]; }, resetTransform() { m = [1, 0, 0, 1, 0, 0]; },
    transform(a, b, c, d, e, f) { m = mul(m, [a, b, c, d, e, f]); },
    getTransform() { return { a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }; },
    drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
      const x0 = dx * m[0] + dy * m[2] + m[4], x1 = (dx + dw) * m[0] + dy * m[2] + m[4];
      draws.push({ sx, devX: Math.min(x0, x1), devW: Math.abs(x1 - x0) });
    }
  };
  return { ctx: new Proxy(impl, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true }), draws };
}

const TS = 16, W = 960, H = 540;
function steadyPositions(scale, facing) {
  const { ctx, draws } = mockCanvas();
  const renderer = new Renderer({ width: W, height: H, getContext: () => ctx }, {}, TS,
    { imgs: [{}], mapping: { p: { atlasIndex: 0, ax: 16, ay: 0, aw: 16, ah: 16 } } }, 'nearest', {});
  const map = { width: 400, height: 30, tileSize: TS, bgColor: '#000', layers: [{ id: 'e', name: 'Entities', type: 'entity', visible: true, data: [] }], entities: [] };
  const engine = { renderScale: scale, VW: W / scale, VH: H / scale, tileSize: TS, levelRotation: 0 };
  const player = { x: facing === -1 ? 1500 : 1000, y: 40, w: TS, h: TS, vx: 0, vy: 0, tileId: 'p', facing, state: 'idle', type: 'player', subtype: 'player', props: {} };
  const camera = { x: player.x - engine.VW / 2, y: 0 };
  const positions = [];
  for (let frame = 0; frame < 190; frame++) {
    player.x += (100 / 60) * (facing === -1 ? -1 : 1); // 100 px/s, a fractional step per frame
    camera.x += (player.x - engine.VW / 2 - camera.x) * 0.12;
    camera.x = Math.max(0, Math.min(camera.x, map.width * TS - engine.VW));
    draws.length = 0;
    renderer.render(map, camera, player, [], [], [], [], [], [], {}, [], engine, []);
    const sprite = draws.find(d => d.sx === 16);
    if (frame >= 100) { assert(sprite, 'player drawn'); positions.push(sprite.devX); }
  }
  return positions;
}

for (const scale of [4, 2, 1]) {
  for (const facing of [1, -1]) {
    const positions = steadyPositions(scale, facing);
    const label = scale * 100 + '% facing ' + (facing === 1 ? 'right' : 'left');
    assert.equal(new Set(positions).size, 1, 'player holds one screen position while following the camera (' + label + '): ' + [...new Set(positions)].join(','));
    assert(positions.every(value => Number.isInteger(value)), 'player lands on whole screen pixels (' + label + ')');
  }
}

console.log('player-jitter: a moving player holds a steady screen position at 100%, 200% and 400% in both facings');
