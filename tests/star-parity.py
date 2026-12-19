#!/usr/bin/env python3
# PR61.4 star power-up, Lua side. The star is a real pickup (JS checkItemCollisions sets p.starTime = props.duration || 10),
# a per-frame countdown (JS engine.js.tpl runFrame), a contact rule that defeats instead of hurting
# (JS checkPlayerEnemyCollisions star branch), and a stomp rule that turns a 'none' cell into 'defeat' (JS
# interactionEnemyVerdict starActive). Expected values come from the JS rules and the timer arithmetic:
#   pickup: starTime = props.duration, or 10 when it is missing or 0.
#   countdown: 1/60 s per frame, so a 0.5 s star is active through frame 29 and expired by frame 31.
#   contact: a non-immune enemy with star verdict 'defeat' dies; spiny is star-immune; no contact hurts while starred.
#   stomp: a 'none' cell (kenney16_blocker spin) defeats the blocker at once under star, and counts no hit.
# Run: uv run --no-project --with lupa python tests/star-parity.py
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
    { id: 'star1', type: 'item', subtype: 'star', x: 1, y: 9, props: {} },
    { id: 'star2', type: 'item', subtype: 'star', x: 2, y: 9, props: { duration: 0.5 } },
    { id: 'b', type: 'enemy', subtype: 'kenney16_blocker', x: 10, y: 9, props: { speed: 0.35 } },
    { id: 'lb', type: 'enemy', subtype: 'ladybug', x: 14, y: 9, props: {} },
    { id: 'sy', type: 'enemy', subtype: 'spiny', x: 18, y: 9, props: {} },
    { id: 'pk', type: 'enemy', subtype: 'kenney16_hill_poker', x: 21, y: 9, props: {} },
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
local NOINPUT = { left = false, right = false, jump = false, down = false }
local function step(pl, n)
  for _ = 1, n or 1 do
    Entities.update(DT, pl, CAM, 0, 3, 0, nil, NOINPUT)
  end
end
-- Reload the map (real setup for every entity) and return the player and the entities by subtype.
local function freshWorld()
  Entities.load()
  local found = { items = {} }
  for _, e in ipairs(Entities.getEntities()) do
    if e.type == 'item' and e.subtype == 'star' then table.insert(found.items, e)
    elseif e.subtype then found[e.subtype] = e end
  end
  return Entities.getPlayer(), found
end
-- Put the player's box over an enemy from the side, grounded, with no vertical speed (a plain contact, not a stomp).
local function sideContact(pl, e)
  pl.x, pl.y, pl.vx, pl.vy = e.x + 2, e.y + e.h - pl.h, 0, 0
end

-- 1. Pickup sets the timer from props.duration; a missing duration gives 10 s.
local pw, f = freshWorld()
local defaultStar, shortStar
for _, it in ipairs(f.items) do
  if it.props and it.props.duration then shortStar = it else defaultStar = it end
end
pw.x, pw.y, pw.vx, pw.vy = defaultStar.x, defaultStar.y, 0, 0
step(pw, 1)
check('star pickup collects the item', defaultStar.collected == true)
check('star pickup with no duration lasts 10 s',
  pw.starTime ~= nil and pw.starTime <= 10 and pw.starTime >= 10 - DT - 1e-9, 'starTime=' .. tostring(pw.starTime))

-- 2. A 0.5 s star is active through frame 29 after pickup and expired by frame 31 (1/60 s per frame).
local sw, sf = freshWorld()
local short
for _, it in ipairs(sf.items) do
  if it.props and it.props.duration then short = it end
end
sw.x, sw.y, sw.vx, sw.vy = short.x, short.y, 0, 0
step(sw, 1)
check('short star pickup sets starTime to its duration', sw.starTime ~= nil and sw.starTime <= 0.5 and sw.starTime >= 0.5 - DT - 1e-9,
  'starTime=' .. tostring(sw.starTime))
-- Move the player off every item and every enemy so only the timer runs.
sw.x, sw.y = 200, 0
step(sw, 28)
check('short star still active at frame 29', sw.starTime > 0, 'starTime=' .. tostring(sw.starTime))
step(sw, 2)
check('short star expired by frame 31', sw.starTime <= 1e-9, 'starTime=' .. tostring(sw.starTime))

-- 3. Starred contact defeats a blocker on the side and does not hurt the player.
local cw, c = freshWorld()
cw.starTime = 5
sideContact(cw, c.kenney16_blocker)
step(cw, 1)
check('star side contact defeats the blocker in one hit', c.kenney16_blocker.alive == false, 'alive=' .. tostring(c.kenney16_blocker.alive))
check('star side contact counts no hit', (c.kenney16_blocker._hits or 0) == 0)
check('star contact never hurts the player', (cw.invincible or 0) == 0, 'invincible=' .. tostring(cw.invincible))

-- 4. Control: the same contact without star hurts the player and leaves the blocker alive.
local nw, n = freshWorld()
nw.starTime = 0
sideContact(nw, n.kenney16_blocker)
step(nw, 1)
check('without star the blocker survives side contact', n.kenney16_blocker.alive == true)
check('without star side contact hurts the player', (nw.invincible or 0) > 0, 'invincible=' .. tostring(nw.invincible))

-- 5. Starred contact defeats a walker (ladybug) and ignores invincibility.
local lw, l = freshWorld()
lw.starTime = 5
lw.invincible = 2
sideContact(lw, l.ladybug)
step(lw, 1)
check('star defeats a walker on contact through invincibility', l.ladybug.alive == false, 'alive=' .. tostring(l.ladybug.alive))

-- 6. Star-immune spiny (contact hazard, in the star-immune set) survives starred contact.
local yw, y = freshWorld()
yw.starTime = 5
sideContact(yw, y.spiny)
step(yw, 1)
check('star does not defeat spiny', y.spiny.alive == true, 'alive=' .. tostring(y.spiny.alive))
check('star contact with spiny does not hurt', (yw.invincible or 0) == 0)

-- 7. Starred top landing on a blocker kills it (contact star branch runs before the stomp dazes).
local tw, t = freshWorld()
tw.starTime = 5
local tb = t.kenney16_blocker
-- Damage hitbox bottom is feet - 0.175*h; penetrate by 0.2*h so the JS hitbox actually touches.
tw.x, tw.y, tw.vx, tw.vy = tb.x + 1, tb.y - tw.h * 0.8, 0, 200
step(tw, 1)
check('star top landing defeats the blocker, not a daze', tb.alive == false and not tb._stunned,
  'alive=' .. tostring(tb.alive) .. ' stunned=' .. tostring(tb._stunned))

-- 8. Starred spin on a blocker: stomperAttack 'none' becomes 'defeat' under star (no hit counted).
local spw, sp = freshWorld()
spw.starTime = 5
local spb = sp.kenney16_blocker
spw.subtype = 'player_stomper'
-- Feet below the blocker's mid-height (else the key is stomp_above) and the side hitbox reaches its body.
spw.x, spw.y = spb.x + 12, spb.y + spb.h * 0.5 + 4 - spw.h
Entities.stomperAttack(spw, 'left', 'spin', nil)
check('star spin defeats the blocker in one hit', spb.alive == false, 'alive=' .. tostring(spb.alive))
check('star spin counts no hit on the blocker', (spb._hits or 0) == 0, 'hits=' .. tostring(spb._hits))

-- 9. Control: the same spin without star leaves the blocker alive and angry (the 'none' cell).
local csw, cs = freshWorld()
csw.starTime = 0
local csb = cs.kenney16_blocker
csw.subtype = 'player_stomper'
csw.x, csw.y = csb.x + 12, csb.y + csb.h * 0.5 + 4 - csw.h
Entities.stomperAttack(csw, 'left', 'spin', nil)
check('without star the spin leaves the blocker alive', csb.alive == true)
check('without star the spin turns the blocker angry', math.abs((csb._angryTimer or 0) - 0.8) < 1e-6, 'angry=' .. tostring(csb._angryTimer))

return checks
"""

def main():
    out = tempfile.mkdtemp(prefix="star-parity-")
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
    print("star-parity: %d checks, %d failures" % (len(results), failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
