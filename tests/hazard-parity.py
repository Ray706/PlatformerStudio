#!/usr/bin/env python3
# PR61.6 hazard parity: runs every fixture in tests/hazard-fixtures/ through the JS timed hazards
# (tests/hazard-parity.mjs: real updateEnemies for pop_up_spikes and lava_fireball) and through the generated
# Lua (Entities.update under lupa, Lua 5.5), then checks each hazard's position, state, popUp amount and
# damage (the actual inset-hitbox contact path, not an overlap surrogate) frame by frame.
# Run: uv run --no-project --with lupa python tests/hazard-parity.py
import glob, json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOL = 2e-3

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Entities = require('entities')
local DT = 1 / 60
local CAM = { x = 0, y = 0 }
return function(players)
  Entities.load()
  local pl = Entities.getPlayer()
  local hz = {}
  for _, e in ipairs(Entities.getEntities()) do
    if e.isHazardEnemy then table.insert(hz, e) end
  end
  local trace = {}
  for i, p in ipairs(players) do
    -- The player is placed at the fixture rectangle each frame, standing and at rest, as the JS harness has it.
    pl.x, pl.y, pl.w, pl.h = p.x, p.y, p.w, p.h
    pl.vx, pl.vy, pl.grounded, pl.invincible = 0, 0, true, 0
    for _, e in ipairs(hz) do if e.alive then Entities.updateEnemy(e, DT, pl, nil) end end
    local row = {}
    for j, e in ipairs(hz) do
      row[j] = { x = e.x, y = e.y, state = e.state or '', amount = e._popUpAmount or 0, hit = ((pl.invincible or 0) > 0) and 1 or 0 }
    end
    trace[i] = row
  end
  return trace
end
"""

def html_trace(path, out):
    res = subprocess.run(["node", "tests/hazard-parity.mjs", path, out], cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(res.stdout.strip().splitlines()[-1])

def main():
    paths = sorted(glob.glob(os.path.join(ROOT, "tests", "hazard-fixtures", "*.json")))
    if not paths:
        print("hazard-parity.py: no fixtures found")
        return 1
    failures = 0
    for path in paths:
        with open(path) as f:
            fx = json.load(f)
        out = tempfile.mkdtemp(prefix="hazard-parity-")
        js = html_trace(path, out)  # also writes map.lua, entities.lua and physics.lua into out
        html, players = js["trace"], js["players"]
        lua = LuaRuntime(unpack_returned_tuples=True)
        lua.globals().OUT = out
        lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
        rows = lua.execute(LUA)(lua.table_from([lua.table_from(p) for p in players]))
        problems = []
        for i, h in enumerate(html):
            if len(h) != len(rows[i + 1]):
                problems.append("%s frame %d hazard count html=%d lua=%d" % (fx["id"], i + 1, len(h), len(rows[i + 1])))
                break
            for j, hw in enumerate(h):
                lw = rows[i + 1][j + 1]
                for key in ("x", "y", "amount", "hit"):
                    if abs(hw[key] - lw[key]) > TOL:
                        problems.append("%s frame %d hazard %d %s html=%.4f lua=%.4f" % (fx["id"], i + 1, j, key, hw[key], lw[key]))
                if hw["state"] != lw["state"]:
                    problems.append("%s frame %d hazard %d state html=%s lua=%s" % (fx["id"], i + 1, j, hw["state"], lw["state"]))
        hits = sum(hw["hit"] for h in html for hw in h)
        status = "FAIL" if problems else "PASS"
        print("%s %s: %d frames, %d damage frames" % (status, fx["id"], len(html), hits))
        for p in problems[:10]:
            print("  " + p)
        failures += 1 if problems else 0
    print("hazard-parity: %d fixtures, %d failing" % (len(paths), failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
