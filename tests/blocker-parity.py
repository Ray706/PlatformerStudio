#!/usr/bin/env python3
# PR61.4 blocker parity: runs every fixture in tests/blocker-fixtures/ through the JS Kenney blocker walk
# (tests/blocker-parity.mjs) and through the generated Lua (Entities.update under lupa, Lua 5.5), compares the blocker
# positions frame by frame, and checks both traces against the fixture's analytic expect block.
# Run: uv run --no-project --with lupa python tests/blocker-parity.py
import glob, json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOL = 2e-3

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Entities = require('entities')
local DT = 1 / 60
local CAM = { x = 0, y = 0 }
return function(frames, fixturePlayer)
  Entities.load()
  local pl = Entities.getPlayer()
  local blockers = {}
  for _, e in ipairs(Entities.getEntities()) do
    if e.subtype == 'kenney16_blocker' or e.subtype == 'kenney16_hill_poker' or e.subtype == 'kenney16_red_hot_poker' then table.insert(blockers, e) end
  end
  local trace = {}
  for i = 1, frames do
    -- The player is pinned at the fixture position, as in the JS harness.
    pl.x, pl.y, pl.w, pl.h = fixturePlayer.x, fixturePlayer.y, fixturePlayer.w, fixturePlayer.h
    pl.vx, pl.vy = 0, 0
    Entities.update(DT, pl, CAM, 0, 3, 0, nil, {left=false,right=false,jump=false,down=false,action=false})
    local row = {}
    for j, e in ipairs(blockers) do row[j] = { x = e.x, y = e.y, h = e.h, direction = e.direction } end
    trace[i] = row
  end
  return trace
end
"""

def html_trace(path, out):
    res = subprocess.run(["node", "tests/blocker-parity.mjs", path, out], cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(res.stdout.strip().splitlines()[-1])["trace"]

def poker_height(t, full):
    # Analytic poker height at time t (s): the JS cycle formula (engine-enemies.js.tpl updateSegmentedEnemy).
    p = t % 3.6
    k = 0 if p < 1 else (p - 1) / 0.4 if p < 1.4 else 1 if p < 3.2 else max(0, 1 - (p - 3.2) / 0.4)
    return k * full

def check_expect(fx, html, problems, label):
    ex = fx.get("expect")
    if not ex:
        return
    frames = fx["frames"]
    if "cycle" in ex:
        # Poker fixture: every poker's height at every frame matches the analytic cycle (time = (frame + 1) / 60).
        for i in range(frames):
            want = poker_height((i + 1) / 60, ex["full"])
            for j, s in enumerate(html[i]):
                if abs(s["h"] - want) > TOL:
                    problems.append("%s: frame %d poker %d h %.4f, expected %.4f" % (label, i + 1, j, s["h"], want))
                    return
        return
    if abs(html[59][0]["x"] - ex["frame60X"]) > TOL:
        problems.append("%s: frame 60 x %.4f, expected %.4f" % (label, html[59][0]["x"], ex["frame60X"]))
    if abs(html[ex["stopFrame"] - 1][0]["x"] - ex["finalX"]) > TOL or abs(html[-1][0]["x"] - ex["finalX"]) > TOL:
        problems.append("%s: final x not %.4f (stop frame %d, last frame %.4f)" % (label, ex["finalX"], ex["stopFrame"], html[-1][0]["x"]))
    for i in range(frames):
        if abs(html[i][0]["y"] - ex["y"]) > TOL or html[i][0]["direction"] != ex["direction"]:
            problems.append("%s: frame %d y/direction off the expected %s / %s" % (label, i + 1, ex["y"], ex["direction"]))
            break

def main():
    paths = sorted(glob.glob(os.path.join(ROOT, "tests", "blocker-fixtures", "*.json")))
    if not paths:
        print("blocker-parity.py: no fixtures found")
        return 1
    failures = 0
    for path in paths:
        with open(path) as f:
            fx = json.load(f)
        out = tempfile.mkdtemp(prefix="blocker-parity-")
        html = html_trace(path, out)  # also writes map.lua, entities.lua and physics.lua into out
        lua = LuaRuntime(unpack_returned_tuples=True)
        lua.globals().OUT = out
        lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
        rows = lua.execute(LUA)(fx["frames"], lua.table_from(fx["player"]))
        problems = []
        check_expect(fx, html, problems, fx["id"] + " html")
        for i, h in enumerate(html):
            if len(h) != len(rows[i + 1]):
                problems.append("%s frame %d: entity count html=%d lua=%d" % (fx["id"], i + 1, len(h), len(rows[i + 1])))
                break
            for j in range(len(h)):
                hw, lw = h[j], rows[i + 1][j + 1]
                for key in ("x", "y", "h"):
                    if abs(hw[key] - lw[key]) > TOL:
                        problems.append("%s frame %d entity %d %s html=%.4f lua=%.4f" % (fx["id"], i + 1, j, key, hw[key], lw[key]))
                if hw["direction"] != lw["direction"]:
                    problems.append("%s frame %d entity %d direction html=%s lua=%s" % (fx["id"], i + 1, j, hw["direction"], lw["direction"]))
        status = "FAIL" if problems else "PASS"
        print("%s %s: %d frames" % (status, fx["id"], len(html)))
        for p in problems[:10]:
            print("  " + p)
        failures += 1 if problems else 0
    print("blocker-parity: %d fixtures, %d failing" % (len(paths), failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
