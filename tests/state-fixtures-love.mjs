// PR61.1 / PR61.6: runs every shared state fixture in tests/state-fixtures/ through the generated Lua
// under a real headless LOVE (LuaJIT), and checks it frame by frame against the HTML engine
// (tests/state-fixtures/runner.mjs). Same comparison as tests/state-fixtures.py (lupa, Lua 5.5).
// Needs the 'love' binary. Runs under xvfb-run when it is on PATH, otherwise love runs directly.
// Run: node tests/state-fixtures-love.mjs
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkExpect, expandInputs, luaFiles, runHtml, TOL_EXPECT } from './state-fixtures/runner.mjs';

const probe = spawnSync('love', ['--version'], { encoding: 'utf8' });
if (probe.error || probe.status !== 0) {
  const message = 'state-fixtures-love: native LÖVE is unavailable';
  if (process.env.REQUIRE_LOVE === '1') throw new Error(message);
  console.log(message + ' (SKIPPED; install love and xvfb)');
  process.exit(0);
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE_DIR = path.join(ROOT, 'tests', 'state-fixtures');
const TOL = 2e-4;
const KEYS = ['left', 'right', 'jump', 'down', 'action'];

// The game's main.lua: runs every frame of the fixture and prints one ROW line per frame.
const MAIN_LUA = `
local Entities = require('entities')
local frames = require('frames')
local DT = 1 / 60
local CAM = { x = 0, y = 0 }

function love.load()
  Entities.load()
  local pl = Entities.getPlayer()
  for i, f in ipairs(frames) do
    Entities.update(DT, pl, CAM, 0, 3, 0, nil, f)
    local doors = {}
    for _, e in ipairs(Entities.getEntities()) do
      if e.type == 'goalpost' and (e.subtype == 'locked_door' or e.subtype == 'small_door') then
        doors[#doors + 1] = tostring(e.id) .. '=' .. ((e.isOpened and '1') or '0')
      end
    end
    local conv = nil
    for _, e in ipairs(Entities.getEntities()) do if e.subtype == 'conveyor' then conv = e; break end end
    local enemies = {}
    local spawnedN = 0
    for _, e in ipairs(Entities.getEntities()) do
      if e.type == 'enemy' then
        local key = tostring(e.id)
        if string.sub(key, 1, 8) == 'spawned_' then key = 'spawned#' .. spawnedN; spawnedN = spawnedN + 1 end
        enemies[#enemies + 1] = key .. '=' .. tostring(e.x) .. ':' .. tostring(e.direction or 1)
      end
    end
    print(string.format('ROW|%d|%.9g|%.9g|%.9g|%d|%d|%.9g|%.9g|%s|%s|%.9g|%.9g|%.9g|%s|%s|%s', i, pl.x, pl.y, pl.vy or 0,
      pl.grounded and 1 or 0, Entities.levelExit ~= nil and 1 or 0, CAM.x, CAM.y, table.concat(doors, ';'),
      Entities.pendingLevelId or '', Entities.levelRotation or 0, Entities.gravityDirection.x, Entities.gravityDirection.y,
      conv and Entities.conveyorDirectionName(conv) or '', conv and conv.tileId or '', table.concat(enemies, ';')))
  end
  love.event.quit(0)
end
`;

function framesLua(frames) {
  const rows = frames.map(f => '{' + KEYS.map(k => k + '=' + (f[k] ? 'true' : 'false')).join(',') + '}');
  return 'return {' + rows.join(',') + '}\n';
}

function runLove(dir) {
  const env = { ...process.env, SDL_AUDIODRIVER: 'dummy' };
  let res = spawnSync('xvfb-run', ['-a', 'love', dir], { env, encoding: 'utf8', timeout: 90000 });
  if (res.error && res.error.code === 'ENOENT') res = spawnSync('love', [dir], { env, encoding: 'utf8', timeout: 90000 });
  if (res.error) throw res.error;
  return res;
}

function parseRows(stdout) {
  const rows = [];
  for (const line of stdout.split('\n')) {
    if (!line.startsWith('ROW|')) continue;
    const [, i, x, y, vy, grounded, exit, camX, camY, doors, level, levelRotation, gravityX, gravityY, conveyorDirection, conveyorTileId, enemies] = line.split('|');
    const doorMap = {};
    for (const part of (doors || '').split(';').filter(Boolean)) {
      const [id, v] = part.split('=');
      doorMap[id] = v === '1';
    }
    const enemyMap = {};
    for (const part of (enemies || '').split(';').filter(Boolean)) {
      const [id, state] = part.split('=');
      const [enemyX, direction] = (state || '').split(':');
      enemyMap[id] = { x: +enemyX, direction: +direction };
    }
    rows[Number(i) - 1] = { x: +x, y: +y, vy: +vy, grounded: grounded === '1', exit: exit === '1', camX: +camX, camY: +camY, doors: doorMap, enemies: enemyMap, level, levelRotation: +levelRotation, gravityX: +gravityX, gravityY: +gravityY, conveyorDirection, conveyorTileId };
  }
  return rows;
}

const paths = readdirSync(FIXTURE_DIR).filter(f => f.endsWith('.json')).sort().map(f => path.join(FIXTURE_DIR, f));
let failures = 0;
for (const file of paths) {
  const fx = JSON.parse(readFileSync(file, 'utf8'));
  const frames = expandInputs(fx).map(f => Object.fromEntries(KEYS.map(k => [k, !!f[k]])));
  const dir = mkdtempSync(path.join(tmpdir(), 'love-fixture-'));
  for (const [name, text] of Object.entries(luaFiles(fx))) writeFileSync(path.join(dir, name), text);
  writeFileSync(path.join(dir, 'frames.lua'), framesLua(frames));
  writeFileSync(path.join(dir, 'main.lua'), MAIN_LUA);
  writeFileSync(path.join(dir, 'conf.lua'), 'function love.conf(t) t.window = { width = 320, height = 240 } end\n');

  const html = await runHtml(fx);
  const res = runLove(dir);
  const lua = parseRows(res.stdout || '');
  const problems = [];
  if (res.status !== 0 || lua.length !== frames.length || lua.some(r => !r)) {
    problems.push('LOVE printed ' + lua.filter(Boolean).length + ' frame rows, want ' + frames.length + '. stderr: ' + (res.stderr || '').split('\n').filter(l => /error/i.test(l)).slice(0, 3).join(' | '));
  } else {
    const known = new Map((fx.knownLuaDivergence || []).map(d => [d.frame + ':' + d.key, d.reason || '']));
    const seen = new Set();
    for (let i = 0; i < html.length; i++) {
      const h = html[i], l = lua[i];
      const diffs = [];
      for (const k of ['x', 'y', 'vy', 'camX', 'camY', 'levelRotation', 'gravityX', 'gravityY']) if (Math.abs(h[k] - l[k]) > TOL) diffs.push([k, h[k], l[k]]);
      if (!!h.grounded !== !!l.grounded) diffs.push(['grounded', h.grounded, l.grounded]);
      if (JSON.stringify(h.doors) !== JSON.stringify(l.doors)) diffs.push(['doors', JSON.stringify(h.doors), JSON.stringify(l.doors)]);
      if (!!h.exit !== !!l.exit) diffs.push(['exit', !!h.exit, l.exit]);
      for (const k of ['level', 'conveyorDirection', 'conveyorTileId']) if (h[k] !== l[k]) diffs.push([k, h[k], l[k]]);
      for (const [key, want, got] of diffs) {
        const tag = (i + 1) + ':' + key;
        if (known.has(tag)) { seen.add(tag); continue; }
        problems.push(fx.id + ' frame ' + (i + 1) + ' ' + key + ' html=' + want + ' love=' + got);
      }
    }
    for (const tag of known.keys()) if (!seen.has(tag)) problems.push(fx.id + ' ' + tag + ' is listed as a known divergence but no longer differs');
    problems.push(...checkExpect(fx, lua, TOL_EXPECT));
  }
  const status = problems.length ? 'FAIL' : 'PASS';
  if (problems.length) failures++;
  console.log(status + ' ' + fx.id + ': ' + frames.length + ' frames');
  for (const p of problems.slice(0, 10)) console.log('  ' + p);
}
console.log('state-fixtures-love: ' + paths.length + ' fixtures, ' + failures + ' failing');
process.exitCode = failures ? 1 : 0;
