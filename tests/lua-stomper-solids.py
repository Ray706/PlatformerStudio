#!/usr/bin/env python3
# PR30.7 / PR-013: behaviour check for entity-backed Stomper solids in the Lua runtime.
# Generates map.lua/entities.lua/physics.lua with the real builders, then runs the Lua
# queries on Lua 5.5 via lupa. Runs in CI as the lua-stomper job (needs Python + lupa).
# Run: uv run --no-project --with lupa python tests/lua-stomper-solids.py
import os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

GEN = """import { buildLuaEntities } from './export/lua-entities.js';
import { buildLuaMap, buildLuaPhysics } from './export/lua-world.js';
import fs from 'fs';
const out = process.env.LUA_OUT;
const row = () => [null, null, null, null, null, null];
const data = [row(), row(), row(), row(), row(), row()];
data[2][2] = 'T';
const md = { tileSize: 16, width: 6, height: 6, layers: [{ name: 'bg', visible: true, type: 'tile', data }],
  tileFlags: { T: { solid: false } }, entities: [], atlas: { files: [], mapping: {} }, sprites: [], project: { hudConfig: { showGems: false } },
  entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}, bgColor: '#000000', editorZoom: 1 };
fs.writeFileSync(out + '/entities.lua', buildLuaEntities(md));
fs.writeFileSync(out + '/map.lua', buildLuaMap(md));
fs.writeFileSync(out + '/physics.lua', buildLuaPhysics());
"""

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Map = require('map')
local Entities = require('entities')
local ents = Entities.getEntities()
local results = {}
local function E(sub, x, y, props, extra)
  local e = { type = 'obstacle', subtype = sub, x = x, y = y, w = 16, h = 16, alive = true, props = props or {} }
  for k, v in pairs(extra or {}) do e[k] = v end
  table.insert(ents, e)
end
local function check(name, got, want)
  results[#results + 1] = { name, got, want }
end
local function solid(tx, ty)
  local f = Map.getTileFlags(tx, ty)
  return f ~= nil and f.solid ~= false
end
E('stomper_crate', 48, 48, {})
check('crate cell solid', solid(3, 3), true)
check('crate neighbour open', solid(2, 3), false)
E('stomper_breakable_brick', 64, 64, {}, { destroyed = true })
check('destroyed brick open', solid(4, 4), false)
E('stomper_terrain', 0, 80, { solid = false })
check('terrain solid=false open', solid(0, 5), false)
E('stomper_terrain', 16, 80, {})
check('terrain default solid', solid(1, 5), true)
E('coin_block', 80, 16, {})
check('non-stomper coin_block open', solid(5, 1), false)
E('stomper_crate', 32, 32, {})
check('tile precedence: tile flags win over entity', Map.getTileFlags(2, 2).solid, false)

-- Animation frames (PR-017): same clock as the HTML engine (150 ms, run 150/1.75 ms, death holds).
Map.entityAnimations = { goal = { active = {'f1', 'f2', 'f3'}, idle = {'f0'} },
  spin = { idle = {'s1', 's2'}, run = {'r1', 'r2', 'r3'}, death = {'d1', 'd2', 'd3'} } }
Map.entityAnimationTileMeta = { base_goal = { parent = 'goal', state = 'active' }, base_spin = { parent = 'spin', state = 'idle' } }
local function frameOf(tile, state, t, props)
  return Entities.resolveTile({ tileId = 'x', baseTileId = tile, state = state, animTimer = t, props = props or {} })
end
check('frame at 0 ms', frameOf('base_goal', 'active', 0), 'f1')
check('frame at 149 ms', frameOf('base_goal', 'active', 0.149), 'f1')
check('frame at 150 ms', frameOf('base_goal', 'active', 0.15), 'f2')
check('frame at 310 ms', frameOf('base_goal', 'active', 0.31), 'f3')
check('frame wraps at 450 ms', frameOf('base_goal', 'active', 0.45), 'f1')
check('run clock 85.7 ms: 90 ms -> r2', frameOf('base_spin', 'run', 0.09), 'r2')
check('animationFrameMs 100: 110 ms -> f2', frameOf('base_goal', 'active', 0.11, { animationFrameMs = 100 }), 'f2')
check('death plays once, holds d3 at 1 s', frameOf('base_spin', 'death', 1.0), 'd3')

-- Goalpost clock advances in Entities.update (PR-017: stomper_door was never advanced).
local goal = { type = 'goalpost', subtype = 'stomper_door', x = 0, y = 0, w = 16, h = 16, alive = true,
  props = { requiredGems = 0 }, tileId = 'f1', baseTileId = 'base_goal', state = 'active', animTimer = 0 }
table.insert(ents, goal)
local ok, err = pcall(Entities.update, 0.2, nil, { x = 0, y = 0 })
check('Entities.update runs without a player: ' .. tostring(err), ok, true)
check('goalpost clock advanced by dt', math.abs((goal.animTimer or 0) - 0.2) < 1e-9, true)
check('goalpost animates to f2 after 200 ms', Entities.resolveTile(goal), 'f2')
return results
"""

def main():
    out = tempfile.mkdtemp(prefix="lua-stomper-")
    env = dict(os.environ, LUA_OUT=out)
    subprocess.run(["node", "--input-type=module"], input=GEN, text=True, cwd=ROOT, env=env, check=True)
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    results = lua.execute(LUA)
    failures = 0
    for i in range(1, len(results) + 1):
        name, got, want = results[i][1], results[i][2], results[i][3]
        ok = got == want
        failures += 0 if ok else 1
        print(("PASS " if ok else "FAIL ") + str(name) + " got=" + str(got) + " want=" + str(want))
    print("lua-stomper-solids: %d checks, %d failures" % (len(results), failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
