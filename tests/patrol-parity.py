#!/usr/bin/env python3
# PR61.4 generic patrol parity: runs every fixture in tests/patrol-fixtures/ through the JS generic
# patrol (tests/patrol-parity.mjs: real updateEnemies, ground grip and collisions) and through the generated
# Lua (Entities.update under lupa, Lua 5.5), then checks every enemy's position, direction and state frame by frame.
# Run: uv run --no-project --with lupa python tests/patrol-parity.py
import glob, json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOL = 2e-3

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Entities = require('entities')
local DT = 1 / 60
local CAM = { x = 0, y = 0 }
return function(frames)
  Entities.load()
  local pl = Entities.getPlayer()
  local enemies = {}
  for _, e in ipairs(Entities.getEntities()) do
    if e.type == 'enemy' then table.insert(enemies, e) end
  end
  local trace = {}
  for i = 1, frames do
    Entities.update(DT, pl, CAM, 0, 3, 0, nil, {left=false,right=false,jump=false,down=false,action=false})
    local row = {}
    for j, e in ipairs(enemies) do row[j] = { x = e.x, y = e.y, direction = e.direction, state = e.state or '' } end
    trace[i] = row
  end
  return trace
end
"""

def html_trace(path, out):
    res = subprocess.run(["node", "tests/patrol-parity.mjs", path, out], cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(res.stdout.strip().splitlines()[-1])["trace"]

def main():
    paths = sorted(glob.glob(os.path.join(ROOT, "tests", "patrol-fixtures", "*.json")))
    if not paths:
        print("patrol-parity.py: no fixtures found")
        return 1
    failures = 0
    for path in paths:
        with open(path) as f:
            fx = json.load(f)
        out = tempfile.mkdtemp(prefix="patrol-parity-")
        html = html_trace(path, out)  # also writes map.lua, entities.lua and physics.lua into out
        lua = LuaRuntime(unpack_returned_tuples=True)
        lua.globals().OUT = out
        lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
        rows = lua.execute(LUA)(fx["frames"])
        problems = []
        for i, h in enumerate(html):
            for j, hw in enumerate(h):
                lw = rows[i + 1][j + 1]
                for key in ("x", "y"):
                    if abs(hw[key] - lw[key]) > TOL:
                        problems.append("%s frame %d enemy %d %s html=%.4f lua=%.4f" % (fx["id"], i + 1, j, key, hw[key], lw[key]))
                if hw["direction"] != lw["direction"]:
                    problems.append("%s frame %d enemy %d direction html=%s lua=%s" % (fx["id"], i + 1, j, hw["direction"], lw["direction"]))
                if hw["state"] != lw["state"]:
                    problems.append("%s frame %d enemy %d state html=%s lua=%s" % (fx["id"], i + 1, j, hw["state"], lw["state"]))
        status = "FAIL" if problems else "PASS"
        print("%s %s: %d frames" % (status, fx["id"], len(html)))
        for p in problems[:10]:
            print("  " + p)
        failures += 1 if problems else 0
    print("patrol-parity: %d fixtures, %d failing" % (len(paths), failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
