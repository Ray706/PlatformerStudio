#!/usr/bin/env python3
# PR61.4 walker parity: runs every fixture in tests/walker-fixtures/ through the JS wall and
# ceiling walker updates (tests/walker-parity.mjs) and through the generated Lua (Entities.update
# under lupa, Lua 5.5), then checks the enemy positions frame by frame.
# Run: uv run --no-project --with lupa python tests/walker-parity.py
import glob, json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOL = 2e-3

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Entities = require('entities')
local DT = 1 / 60
local CAM = { x = 0, y = 0 }
return function(frames, fixturePlayer, pins)
  Entities.load()
  local pl = Entities.getPlayer()
  local walkers = {}
  for _, e in ipairs(Entities.getEntities()) do
    if e.type == 'enemy' or e.isTrackSaw then
      table.insert(walkers, e)
    end
  end
  local trace = {}
  for i = 1, frames do
    if fixturePlayer then
      pl.x, pl.y, pl.w, pl.h = fixturePlayer.x, fixturePlayer.y, fixturePlayer.w, fixturePlayer.h
      pl.vx, pl.vy = 0, 0
    end
    -- Victims (not driven by the JS harness) are held at their fixture position, as the JS harness never updates them.
    for j, e in ipairs(walkers) do
      if pins[j] then e.x, e.y, e.vx, e.vy = pins[j].x, pins[j].y, 0, 0 end
    end
    Entities.update(DT, pl, CAM, 0, 3, 0, nil, {left=false,right=false,jump=false,down=false,action=false})
    local row = {}
    for j, e in ipairs(walkers) do row[j] = { x = e.x, y = e.y, direction = e.direction, rotation = e.rotation or 0, height = e._height or 1, alive = e.alive and 1 or 0 } end
    trace[i] = row
  end
  return trace
end
"""

def is_walker(e):
    # Enemies, and track saws (obstacles in the editor, enemies in the JS runtime).
    return e["type"] == "enemy" or e["subtype"] == "track_saw"

def is_driven(subtype):
    # Same rule as isDriven in tests/walker-parity.mjs.
    return subtype.endswith('_wall') or subtype.endswith('_ceiling') or subtype in ('hill_bully', 'clyde', 'track_saw')

def pins_for(fx):
    # One entry per enemy in fixture order: the fixture position for victims, false for driven enemies.
    ts = fx["map"]["tileSize"]
    pins = []
    for e in [e for e in fx["entities"] if is_walker(e)]:
        pins.append(False if is_driven(e["subtype"]) else {"x": e["x"] * ts, "y": e["y"] * ts})
    return {i + 1: p for i, p in enumerate(pins) if p}

def html_trace(path, out):
    res = subprocess.run(["node", "tests/walker-parity.mjs", path, out], cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(res.stdout.strip().splitlines()[-1])["trace"]

def main():
    paths = sorted(glob.glob(os.path.join(ROOT, "tests", "walker-fixtures", "*.json")))
    if not paths:
        print("walker-parity.py: no fixtures found")
        return 1
    failures = 0
    for path in paths:
        with open(path) as f:
            fx = json.load(f)
        out = tempfile.mkdtemp(prefix="walker-parity-")
        html = html_trace(path, out)  # also writes map.lua, entities.lua and physics.lua into out
        lua = LuaRuntime(unpack_returned_tuples=True)
        lua.globals().OUT = out
        lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
        rows = lua.execute(LUA)(fx["frames"], lua.table_from(fx["player"]) if fx.get("player") else None, lua.table_from(pins_for(fx)))
        problems = []
        # Only the driven entities (walkers, hill_bully, clyde) are compared by position: the JS harness does not run
        # the rest of the enemy loop, so victims keep their fixture position in JS. Every enemy is compared by alive.
        driven = [is_driven(e["subtype"]) for e in fx["entities"] if is_walker(e)]
        for i, h in enumerate(html):
            for j, hw in enumerate(h):
                lw = rows[i + 1][j + 1]
                if abs(hw["alive"] - lw["alive"]) > TOL:
                    problems.append("%s frame %d walker %d alive html=%s lua=%s" % (fx["id"], i + 1, j, hw["alive"], lw["alive"]))
                if not driven[j]:
                    continue
                for key in ("x", "y", "height"):
                    if abs(hw[key] - lw[key]) > TOL:
                        problems.append("%s frame %d walker %d %s html=%.4f lua=%.4f" % (fx["id"], i + 1, j, key, hw[key], lw[key]))
                if hw["direction"] != lw["direction"]:
                    problems.append("%s frame %d walker %d direction html=%s lua=%s" % (fx["id"], i + 1, j, hw["direction"], lw["direction"]))
        status = "FAIL" if problems else "PASS"
        print("%s %s: %d frames" % (status, fx["id"], len(html)))
        for p in problems[:10]:
            print("  " + p)
        failures += 1 if problems else 0
    print("walker-parity: %d fixtures, %d failing" % (len(paths), failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
