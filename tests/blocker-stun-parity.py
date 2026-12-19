#!/usr/bin/env python3
# PR61.4 blocker stun and hit rules, Lua side. The blocker comes from the real map loader (Entities.load), so its
# setup fields match the game. Drives the Lua contact path (Entities.update under lupa), and the real stomperAttack /
# stomperCollateral. Expected values come from the JS rule table and timers, not from the Lua output:
#   engine-rules.js.tpl kenney16_blocker row: stomp_above 'daze'; power_stomp, spin, spin_jump,
#   charged_blast_below, bump_block, stomp_collateral 'none'.
#   engine-stomper.js.tpl stunStomperEnemy: _stunned for 1.25 s, vx 0.
#   engine-interactions.js.tpl segmentedEnemyDefeated: angry timer 0.8 s on a counted hit.
# Run: uv run --no-project --with lupa python tests/blocker-stun-parity.py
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
    { id: 'sp', type: 'spawnpoint', subtype: 'player_stomper', x: 4, y: 8, props: {} },
    { id: 'b', type: 'enemy', subtype: 'kenney16_blocker', x: 10, y: 9, props: { speed: 0.35 } },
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
local checks = {}
local function check(name, ok, detail)
  checks[#checks + 1] = { name, ok and true or false, detail or '' }
end
local function step(pl, n)
  for _ = 1, n or 1 do
    Entities.update(DT, pl, CAM, 0, 3, 0, nil, { left = false, right = false, jump = false, down = false })
  end
end
-- Reload the map (real setup for every entity) and return the player and the blocker.
local function freshWorld()
  Entities.load()
  local blocker
  for _, e in ipairs(Entities.getEntities()) do
    if e.subtype == 'kenney16_blocker' then blocker = e end
  end
  return Entities.getPlayer(), blocker
end

-- 1. Stomp from above: the player falls onto the blocker (contact path, stomp_above -> daze).
local pl, b = freshWorld()
pl.x, pl.y, pl.vx, pl.vy = 160, 100, 0, 0
local stunnedAt = nil
for i = 1, 90 do
  step(pl, 1)
  if b._stunned then stunnedAt = i; break end
end
check('stomp from above dazes the blocker', stunnedAt ~= nil, 'stunned after ' .. tostring(stunnedAt) .. ' frames')
check('stomp from above does not kill the blocker', b.alive == true)
check('stomp from above counts no defeat hit', (b._hits or 0) == 0, 'hits=' .. tostring(b._hits))
check('dazed blocker stun timer just under 1.25 s',
  b._stunTimer ~= nil and b._stunTimer > 1.25 - 2 * DT - 1e-6 and b._stunTimer <= 1.25 + 1e-6,
  'timer=' .. tostring(b._stunTimer))

-- 2. A stunned blocker holds still.
local x0 = b.x
local movedWhileStunned = false
for _ = 1, 40 do
  step(pl, 1)
  if b._stunned and math.abs(b.x - x0) > 1e-6 then movedWhileStunned = true end
end
check('stunned blocker holds still', not movedWhileStunned, 'x0=' .. x0 .. ' x=' .. b.x)

-- 3. The stun ends within 1.25 s (75 frames at 60 Hz, with slack).
local ended = false
for _ = 1, 60 do
  step(pl, 1)
  if not b._stunned then ended = true; break end
end
check('stun ends within 1.25 s', ended)

-- 4. A side spin is 'none' for a blocker: it stays alive and only turns angry (JS 'none' + _segments -> _angryTimer 0.8).
local sp, side = freshWorld()
-- JS interactionEnemyKey: a player whose bottom is at or above the enemy's mid-height gets stomp_above, so put the
-- feet just below mid-height (the blocker is 48 px tall). The side hitbox still reaches the blocker's body.
local mid = side.y + side.h * 0.5
side.x = 88
sp.x, sp.y = 100, mid + 4 - sp.h
local reach = sp.y + sp.h * 0.15 < side.y + side.h and sp.y + sp.h * 0.85 > side.y
check('side spin hitbox overlaps the blocker body', reach, 'player y=' .. sp.y .. ' blocker y=' .. side.y)
Entities.stomperAttack(sp, 'left', 'spin', nil)
check('side spin leaves the blocker alive', side.alive == true)
check('side spin does not daze the blocker', not side._stunned)
check('side spin turns the blocker angry for 0.8 s', math.abs((side._angryTimer or 0) - 0.8) < 1e-6,
  'angry=' .. tostring(side._angryTimer))

-- 5. A power-stomp landing next to the blocker is stomp_collateral 'none' (JS stomperCollateral): no daze, no defeat.
local cw, col = freshWorld()
col.x = 96
cw.x, cw.y = 80, 160 - cw.h
-- JS stomperCollateral: the zone is the tile column beside the landing, widened 4 px vertically. Check it reaches the blocker.
local ts = 16
local ccol = math.floor((cw.x + cw.w / 2) / ts)
local zoneX = (ccol + 1) * ts
local zoneReach = col.x < zoneX + ts and col.x + col.w > zoneX
check('collateral zone reaches the blocker', zoneReach, 'zoneX=' .. zoneX .. ' blocker x=' .. col.x)
Entities.stomperCollateral(cw, nil)
check('stomp collateral leaves the blocker alive', col.alive == true)
check('stomp collateral does not daze the blocker', not col._stunned)

-- 6. A stunned blocker does no contact damage (JS checkPlayerEnemyCollisions skips a stunned segmented enemy).
local dw, dz = freshWorld()
dz.x, dz.y = 160, 160 - dz.h
dz._stunned = true; dz._stunTimer = 1.25
dw.x, dw.y, dw.vx, dw.vy = 160 + 2, 160 - dw.h + 4, 0, 0
local lives0, inv0 = 3, dw.invincible
for _ = 1, 20 do
  Entities.update(DT, dw, CAM, 0, lives0, 0, nil, { left = false, right = false, jump = false, down = false })
end
check('stunned blocker overlapping the player is still stunned', dz._stunned == true)
check('stunned blocker does no contact damage', (dw.invincible or 0) <= inv0 and dw.alive ~= false)

-- 7. A charged blast from below (spin_jump, player below the blocker's mid-height): verdict 'none', so only the angry timer moves.
local bw, bl = freshWorld()
bl.x, bl.y = 160, 160 - bl.h
local bp = bw
bp.x, bp.y = 160, 160 + 10
Entities.stomperAttack(bp, 'up', 'spin_jump', nil)
check('charged blast from below leaves the blocker alive', bl.alive == true)
check('charged blast from below does not daze the blocker', not bl._stunned)
check('charged blast from below turns the blocker angry', math.abs((bl._angryTimer or 0) - 0.8) < 1e-6, 'angry=' .. tostring(bl._angryTimer))

return checks
"""

def main():
    out = tempfile.mkdtemp(prefix="blocker-stun-")
    env = dict(os.environ, LUA_OUT=out)
    subprocess.run(["node", "--input-type=module"], input=GEN, text=True, cwd=ROOT, env=env, check=True)
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
    results = lua.execute(LUA)
    failures = 0
    for i in range(1, len(results) + 1):
        name, ok, detail = results[i][1], results[i][2], results[i][3]
        failures += 0 if ok else 1
        print(("PASS " if ok else "FAIL ") + str(name) + ("" if ok else " (" + str(detail) + ")"))
    print("blocker-stun-parity: %d checks, %d failures" % (len(results), failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
