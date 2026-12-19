#!/usr/bin/env python3
# PR30.7 cross-runtime parity: the same generated Stomper map and per-frame inputs run through the
# HTML engine (tests/stomper-parity-html.mjs, Node) and the generated Lua (Entities.update on Lua 5.5
# via lupa). Compares position, vertical speed, grounded, and Stomper mode frame by frame.
# Run: uv run --no-project --with lupa python tests/lua-html-stomper-parity.py
import json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Lua's shared Physics lands 0.0001 px above a tile edge (surfaceY = edge - EPSILON); HTML lands on the
# edge. That offset affects every entity and is existing non-Stomper behaviour, so the tolerance allows it.
TOL = 2e-4
SCENARIOS = ["fall", "stomp", "jump_walk", "dash", "blast", "hud", "shot", "crate"]
# Fields compared per frame. Movement fields use TOL; the rest are exact.
# lives/health are not compared: Lua models a hit as invincibility only (no health counter yet).
EXACT = ("grounded", "mode", "score", "coins", "gems", "shotAlive", "invincible")

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Map = require('map')
local Entities = require('entities')
Entities.load()
local pl = Entities.getPlayer()
local CAM = { x = 0, y = 0 }
local DT = 1 / 60
-- World entities (items, shots) come from the same list the HTML fixture used.
local world = {}
for _, w in ipairs(WORLD) do
  local e = { type = w.type, subtype = w.subtype, x = w.x, y = w.y, w = w.w, h = w.h, vx = w.vx, vy = w.vy,
    props = w.props, alive = true, collected = false, animTimer = 0, timer = 0, grounded = false, facing = 1 }
  if w.subtype == 'stomper_projectile' then e.projectileDirection = { x = w.vx / (math.abs(w.vx) > 0 and math.abs(w.vx) or 1), y = 0 } end
  table.insert(Entities.getEntities(), e)
  world[#world + 1] = e
end
local score, coins = 0, 0
local frames = {}
for i, inp in ipairs(INPUTS) do
  Entities.update(DT, pl, CAM, score, 3, coins, nil, { left = inp.left or false, right = inp.right or false, jump = inp.jump or false, down = inp.down or false })
  score = score + Entities.consumeScoreDelta()
  coins = coins + Entities.consumeCoinDelta()
  local shotAlive = nil
  for _, e in ipairs(world) do if e.subtype == 'stomper_projectile' then shotAlive = e.alive and true or false end end
  frames[i] = { x = pl.x, y = pl.y, vy = pl.vy, grounded = pl.grounded and true or false, mode = pl._stomperMode or 'normal',
    score = score, coins = coins, gems = Entities.gemsCollected or 0, invincible = pl.invincible or 0,
    shotAlive = shotAlive }
end
return frames
"""

def lua_inputs(inputs):
    def one(f):
        return "{" + ", ".join("%s = true" % k for k in ("left", "right", "jump", "down") if f.get(k)) + "}"
    return "{" + ", ".join(one(f) for f in inputs) + "}"

def lua_world(items):
    def one(w):
        props = "{" + ", ".join('%s = %s' % (k, json.dumps(v) if isinstance(v, str) else str(v).lower() if isinstance(v, bool) else v) for k, v in w["props"].items()) + "}"
        return ("{type = %s, subtype = %s, x = %r, y = %r, w = %r, h = %r, vx = %r, vy = %r, props = %s}"
                % (json.dumps(w["type"]), json.dumps(w["subtype"]), float(w["x"]), float(w["y"]), float(w["w"]), float(w["h"]), float(w["vx"]), float(w["vy"]), props))
    return "{" + ", ".join(one(w) for w in items) + "}"

def run_scenario(name):
    out = tempfile.mkdtemp(prefix="lua-html-parity-")
    proc = subprocess.run(["node", "tests/stomper-parity-html.mjs", out, name], cwd=ROOT, text=True, capture_output=True, check=True)
    html = json.loads(proc.stdout.strip().splitlines()[-1])
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
    lua.execute("INPUTS = " + lua_inputs(html["inputs"]))
    lua.execute("WORLD = " + lua_world(html.get("world", [])))
    frames = lua.execute(LUA)
    lua_trace = []
    for i in range(1, len(html["inputs"]) + 1):
        f = frames[i]
        lua_trace.append({"x": f["x"], "y": f["y"], "vy": f["vy"], "grounded": bool(f["grounded"]), "mode": f["mode"],
                          "score": f["score"], "coins": f["coins"], "gems": f["gems"],
                          "invincible": f["invincible"], "shotAlive": f["shotAlive"]})
    # Every field is compared on every frame, including x during the Stomper hurt knockback.
    failures = []
    for i, (h, l) in enumerate(zip(html["trace"], lua_trace), start=1):
        for key in ("x", "y", "vy"):
            if abs(float(h[key]) - float(l[key])) > TOL:
                failures.append((i, key, h[key], l[key]))
        for key in EXACT:
            if key == "invincible":
                # HTML decrements invincibility per frame with the same dt; compare with TOL.
                if abs(float(h[key]) - float(l[key])) > TOL:
                    failures.append((i, key, h[key], l[key]))
            elif h[key] != l[key]:
                failures.append((i, key, h[key], l[key]))
    return len(html["trace"]), failures

def main():
    total_failures = 0
    for name in SCENARIOS:
        frames, failures = run_scenario(name)
        total_failures += len(failures)
        if failures:
            frame, key, want, got = failures[0]
            print("FAIL html-vs-lua fixture=%s frame=%d field=%s html=%r lua=%r (%d mismatches total)" % (name, frame, key, want, got, len(failures)))
        else:
            print("PASS html-vs-lua fixture=%s frames=%d" % (name, frames))
    print("lua-html-stomper-parity: %d scenarios, %d mismatches" % (len(SCENARIOS), total_failures))
    return 1 if total_failures else 0

if __name__ == "__main__":
    sys.exit(main())
