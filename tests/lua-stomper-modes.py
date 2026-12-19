#!/usr/bin/env python3
# PR30.7 / PR-014..016: frame-by-frame state checks for the Lua Stomper player and shots.
# Builds map.lua/entities.lua/physics.lua with the real builders, then drives Entities.update
# with recordedInput on Lua 5.5 via lupa. Runs in CI as the lua-stomper job (needs Python + lupa).
# Run: uv run --no-project --with lupa python tests/lua-stomper-modes.py
import os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

GEN = """import { buildLuaEntities } from './export/lua-entities.js';
import { buildLuaMap, buildLuaPhysics } from './export/lua-world.js';
import fs from 'fs';
const out = process.env.LUA_OUT;
const W = 12, H = 8;
const data = Array.from({ length: H }, () => Array(W).fill(null));
for (let x = 0; x < W; x++) data[5][x] = 'G';
for (let y = 1; y <= 4; y++) data[y][5] = 'G';
const md = { tileSize: 16, width: W, height: H, layers: [{ name: 'bg', visible: true, type: 'tile', data }],
  tileFlags: { G: { solid: true } }, atlas: { files: [], mapping: {} }, sprites: [], project: {},
  entities: [{ id: 'sp', type: 'spawnpoint', subtype: 'player_stomper', x: 4, y: 4, props: {} }],
  entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}, bgColor: '#000000', editorZoom: 1 };
fs.writeFileSync(out + '/entities.lua', buildLuaEntities(md));
fs.writeFileSync(out + '/map.lua', buildLuaMap(md));
fs.writeFileSync(out + '/physics.lua', buildLuaPhysics());
"""

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Map = require('map')
local Entities = require('entities')
local results = {}
local function check(name, got, want) results[#results + 1] = { name, got, want } end
local DT = 1 / 60
local PS = Map.tileSize / 32
local CAM = { x = 0, y = 0 }

local function fresh()
  Entities.load()
  return Entities.getPlayer()
end
local function add(e)
  e.alive = e.alive ~= false
  e.props = e.props or {}
  e.animTimer = 0
  table.insert(Entities.getEntities(), e)
  return e
end
-- One gameplay frame with the given held controls.
local function step(pl, left, right, jump, down, n)
  for _ = 1, n or 1 do
    Entities.update(DT, pl, CAM, 0, 3, 0, nil, { left = left, right = right, jump = jump, down = down })
  end
end
local function settle(pl)
  -- Stand on the floor (top y = 80) before the mode checks.
  step(pl, false, false, false, false, 60)
end

-- PR-014 stomp: a mid-air down press starts the stomp, and a landing ends it.
local pl = fresh()
pl.x, pl.y = 64, 30
step(pl, false, false, false, false, 1)
local was = pl._stomperMode
step(pl, false, false, false, true, 1)
check('stomp: down while airborne enters stomp', pl._stomperMode, 'stomp')
check('stomp: fall speed is stompSpeed (720 units)', math.abs(pl.vy - 720 * PS) < 1e-6, true)
step(pl, false, false, false, false, 120)
check('stomp: landing ends stomp', pl._stomperMode, 'normal')

-- PR-014 stomp attack: a stomp that lands on a crate breaks it (Stomper breakable obstacle).
pl = fresh()
pl.x, pl.y = 64, 20
local crate = add({ type = 'obstacle', subtype = 'stomper_crate', x = 64, y = 64, w = 16, h = 16, alive = true, props = { gemsSpawn = 3 } })
step(pl, false, false, false, false, 1)
step(pl, false, false, false, true, 1)
step(pl, false, false, false, false, 120)
check('stomp attack breaks crate below the landing', crate.destroyed == true, true)

-- PR-014 charged blast: hold down until charged, then jump -> spin_jump.
pl = fresh()
settle(pl)
check('settled on floor: grounded', pl.grounded, true)
step(pl, false, false, false, true, 40)
check('duck charge: charged after 0.55 s', pl._stomperDuckCharge >= 0.55, true)
check('duck charge: state duck_charged', pl.state, 'duck_charged')
step(pl, false, false, true, true, 1)
check('charged blast: jump while charged -> spin_jump', pl._stomperMode, 'spin_jump')
check('charged blast: launches upward at blastForce', pl.vy < 0, true)

-- PR-014 wall jump: airborne against a wall, jump -> wall_jump away from it.
pl = fresh()
pl.x, pl.y = 68, 40
step(pl, false, false, false, false, 1)
step(pl, false, false, true, false, 1)
check('wall jump: airborne jump against wall -> wall_jump', pl._stomperMode, 'wall_jump')
check('wall jump: kicks away from the wall (left)', pl.vx < 0, true)

-- PR-014 double-tap dash: tap right, release, tap right again within 0.34 s -> dash.
pl = fresh()
pl.x = 40
settle(pl)
step(pl, false, true, false, false, 1)
step(pl, false, false, false, false, 2)
step(pl, false, true, false, false, 1)
check('dash: double tap right -> dash mode', pl._stomperMode, 'dash')
check('dash: speed is dashSpeed (420 units) right', math.abs(pl.vx - 420 * PS) < 1e-6, true)

-- PR-014 hurt: a non-stomp enemy overlap sends a Stomper into hurt mode.
pl = fresh()
settle(pl)
add({ type = 'enemy', subtype = 'slime', x = pl.x, y = pl.y, w = 16, h = 16, alive = true, props = {}, vx = 0, vy = 0, grounded = false, direction = 1, timer = 0, state = 'idle', tileId = 'x', baseTileId = 'x' })
step(pl, false, false, false, false, 1)
check('hurt: side overlap -> hurt mode', pl._stomperMode, 'hurt')

-- PR-016: a shot overlapping an invincible player is consumed, and does not hurt.
pl = fresh()
settle(pl)
pl.invincible = 1
local shot = add({ type = 'enemy', subtype = 'stomper_projectile', x = pl.x, y = pl.y, w = 16, h = 16, alive = true, props = { pattern = 'static' }, vx = 0, vy = 0, direction = 1, projectileDirection = { x = 1, y = 0 }, state = 'fly', tileId = 'x', baseTileId = 'x' })
step(pl, false, false, false, false, 1)
check('shot: consumed on overlap while invincible', shot.alive, false)
check('shot: no hurt while invincible', pl._stomperMode ~= 'hurt', true)

-- PR-015: a coin pickup in gameplay adds to the coin delta.
pl = fresh()
settle(pl)
add({ type = 'item', subtype = 'coin', x = pl.x, y = pl.y, w = 16, h = 16, alive = true, collected = false, props = {}, state = 'idle', tileId = 'x', baseTileId = 'x' })
step(pl, false, false, false, false, 1)
check('coin: gameplay pickup reaches coin delta', Entities.consumeCoinDelta(), 1)

-- PR-014 directional attacks (HTML stomperAttack hitboxes): a dash right/left breaks the block in that direction.
pl = fresh()
pl.x = 40
settle(pl)
local crateR = add({ type = 'obstacle', subtype = 'stomper_crate', x = 56, y = 64, w = 16, h = 16, alive = true, props = { gemsSpawn = 0 } })
step(pl, false, true, false, false, 1)
step(pl, false, false, false, false, 2)
step(pl, false, true, false, false, 1)
step(pl, false, false, false, false, 20)
check('directional: dash right breaks crate on the right', crateR.destroyed == true, true)

pl = fresh()
pl.x = 40
settle(pl)
local crateL = add({ type = 'obstacle', subtype = 'stomper_crate', x = 24, y = 64, w = 16, h = 16, alive = true, props = { gemsSpawn = 0 } })
step(pl, true, false, false, false, 1)
step(pl, false, false, false, false, 2)
step(pl, true, false, false, false, 1)
step(pl, false, false, false, false, 20)
check('directional: dash left breaks crate on the left', crateL.destroyed == true, true)

-- Charged blast (spin_jump) breaks a brick directly above the player.
pl = fresh()
pl.x = 40
settle(pl)
local brick = add({ type = 'obstacle', subtype = 'stomper_breakable_brick', x = 40, y = 48, w = 16, h = 16, alive = true, props = {} })
step(pl, false, false, false, true, 40)
step(pl, false, false, true, true, 1)
step(pl, false, false, false, false, 5)
check('directional: charged blast up breaks brick above', brick.destroyed == true, true)

-- HTML breaks every block in the hitbox before defeating an enemy, whatever the list order.
pl = fresh()
pl.x = 40
settle(pl)
local slime = { type = 'enemy', subtype = 'slime', x = 24, y = 64, w = 16, h = 16, alive = true, props = {}, vx = 0, vy = 0, grounded = false, direction = 1, timer = 0, state = 'idle', tileId = 'x', baseTileId = 'x', animTimer = 0 }
table.insert(Entities.getEntities(), slime)
local crateO = add({ type = 'obstacle', subtype = 'stomper_crate', x = 24, y = 64, w = 16, h = 16, alive = true, props = { gemsSpawn = 0 } })
step(pl, true, false, false, false, 1)
step(pl, false, false, false, false, 2)
step(pl, true, false, false, false, 1)
step(pl, false, false, false, false, 20)
check('directional: dash left defeats the enemy in the hitbox', slime.alive, false)
check('directional: block listed after the enemy still breaks', crateO.destroyed == true, true)

return results
"""

def main():
    out = tempfile.mkdtemp(prefix="lua-stomper-modes-")
    env = dict(os.environ, LUA_OUT=out)
    subprocess.run(["node", "--input-type=module"], input=GEN, text=True, cwd=ROOT, env=env, check=True)
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
    results = lua.execute(LUA)
    failures = 0
    for i in range(1, len(results) + 1):
        name, got, want = results[i][1], results[i][2], results[i][3]
        ok = got == want
        failures += 0 if ok else 1
        print(("PASS " if ok else "FAIL ") + str(name) + " got=" + str(got) + " want=" + str(want))
    print("lua-stomper-modes: %d checks, %d failures" % (len(results), failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
