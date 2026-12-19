#!/usr/bin/env python3
# PR61.4 Kenney hill and red hot poker cycle, Lua side. Expected heights come from the JS cycle in
# engine-enemies.js.tpl updateSegmentedEnemy (3.6 s period: rise 1.0-1.4 s, hold to 3.2 s, sink to 3.6 s; the
# group is segments + 1 tiles tall), not from the Lua output. A stunned poker holds its cycle.
# Run: uv run --no-project --with lupa python tests/poker-parity.py
import os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

GEN = """import { buildLuaEntities } from './export/lua-entities.js';
import { buildLuaMap, buildLuaPhysics } from './export/lua-world.js';
import fs from 'fs';
const out = process.env.LUA_OUT;
const W = 24, H = 12;
const data = Array.from({ length: H }, () => Array(W).fill(null));
for (let x = 0; x < W; x++) data[10][x] = 'G';
const md = { tileSize: 16, width: W, height: H, layers: [{ name: 'bg', visible: true, type: 'tile', data }],
  tileFlags: { G: { solid: true } }, atlas: { files: [], mapping: {} }, sprites: [], project: {},
  entities: [
    { id: 'sp', type: 'spawnpoint', subtype: 'player_stomper', x: 2, y: 8, props: {} },
    { id: 'h', type: 'enemy', subtype: 'kenney16_hill_poker', x: 10, y: 9, props: { segments: 2 } },
    { id: 'r', type: 'enemy', subtype: 'kenney16_red_hot_poker', x: 16, y: 9, props: { segments: 2 } },
  ],
  entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}, bgColor: '#000000', editorZoom: 1 };
fs.writeFileSync(out + '/entities.lua', buildLuaEntities(md));
fs.writeFileSync(out + '/map.lua', buildLuaMap(md));
fs.writeFileSync(out + '/physics.lua', buildLuaPhysics());
"""

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Entities = require('entities')
local DT = 1 / 60
local CAM = { x = 0, y = 0 }
local NOINPUT = { left = false, right = false, jump = false, down = false }
local checks = {}
local function check(name, ok, detail)
  checks[#checks + 1] = { name, ok and true or false, detail or '' }
end
local function near(a, b, tol) return math.abs(a - b) < (tol or 0.6) end
local function freshWorld()
  Entities.load()
  local hill, red
  for _, e in ipairs(Entities.getEntities()) do
    if e.subtype == 'kenney16_hill_poker' then hill = e end
    if e.subtype == 'kenney16_red_hot_poker' then red = e end
  end
  return Entities.getPlayer(), hill, red
end
local function run(pl, frames)
  for _ = 1, frames do Entities.update(DT, pl, CAM, 0, 3, 0, nil, NOINPUT) end
end

-- Analytic height at time t (seconds since load) for a 48 px poker (segments 2, tile 16).
local FULL = 48
local function expectedH(t)
  local p = t % 3.6
  local k
  if p < 1 then k = 0 elseif p < 1.4 then k = (p - 1) / 0.4 elseif p < 3.2 then k = 1 else k = math.max(0, 1 - (p - 3.2) / 0.4) end
  return k * FULL
end

local pl, hill, red = freshWorld()
check('loaded both pokers', hill ~= nil and red ~= nil)
check('poker starts hidden (h 0, y at base)', hill.h == 0 and near(hill.y, hill._baseY, 0.01), 'h=' .. hill.h)
check('poker full height is segments+1 tiles', hill._full == 48 and red._full == 48, tostring(hill._full))

-- Sample the rise, hold and sink against the analytic height over 5.5 s (1.5 cycles).
local worst, t = 0, 0
for _ = 1, 330 do
  run(pl, 1)
  t = t + DT
  local d = math.abs(hill.h - expectedH(t))
  if d > worst then worst = d end
end
check('hill poker height matches the cycle over 5.5 s', worst < 0.6, 'worst |dh|=' .. string.format('%.3f', worst))
check('poker stays on its base (y = base - h)', near(hill.y, hill._baseY - hill.h, 0.01))
check('poker keeps vx and vy at zero', hill.vx == 0 and hill.vy == 0)

-- A stunned poker holds its height for the stun, then the cycle resumes.
-- Stun mid-rise (t = 1.2 s, h = 24), where a running cycle would change the height.
hill._popT = 1.2
run(pl, 1)
local rising = hill.h
check('mid-rise before the stun', rising > 1 and rising < 47, 'h=' .. string.format('%.2f', rising))
hill._stunned = true; hill._stunTimer = 1.25
local frozen = hill.h
run(pl, 60)
check('stunned poker holds its height for 1 s', near(hill.h, frozen, 0.01), 'h ' .. string.format('%.2f', frozen) .. ' -> ' .. string.format('%.2f', hill.h))
run(pl, 30)
check('stun ends after 1.25 s', hill._stunned == false)

local fails = 0
for _, c in ipairs(checks) do
  print((c[2] and 'PASS ' or 'FAIL ') .. c[1] .. (c[3] ~= '' and ('  ' .. c[3]) or ''))
  if not c[2] then fails = fails + 1 end
end
print(string.format('poker-parity: %d checks, %d failures', #checks, fails))
"""

def main():
    with tempfile.TemporaryDirectory() as out:
        env = dict(os.environ, LUA_OUT=out)
        subprocess.run(["node", "--input-type=module", "-e", GEN], cwd=ROOT, env=env, check=True)
        lua = LuaRuntime(unpack_returned_tuples=True)
        lua.globals().OUT = out
        lua.globals().love = lua.table_from({"graphics": lua.table(), "audio": lua.table(), "filesystem": lua.table()})
        lua.execute(LUA)

if __name__ == "__main__":
    main()
