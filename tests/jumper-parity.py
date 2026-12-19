#!/usr/bin/env python3
# PR61.4 jumper parity: runs every fixture in tests/jumper-fixtures/ through the JS slime idle and leap
# (tests/jumper-parity.mjs, engine-enemies.js.tpl updateEnemies 'jump' pattern) and through the generated Lua
# (Entities.update under lupa, Lua 5.5), compares each jumper frame by frame, and checks both against the fixture's
# analytic expect block (landing frame and leap frame from the idle draw).
# Run: uv run --no-project --with lupa python tests/jumper-parity.py
import glob, json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOL = 2e-3

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Entities = require('entities')
local DT = 1 / 60
local CAM = { x = 0, y = 0 }
return function(frames, fixturePlayer, slimeRoll)
  Entities.slimeRoll = slimeRoll
  Entities.load()
  local pl = Entities.getPlayer()
  local jumpers = {}
  for _, e in ipairs(Entities.getEntities()) do
    if e.props and e.props.pattern == 'jump' then table.insert(jumpers, e) end
  end
  local trace = {}
  for i = 1, frames do
    -- The player is pinned at the fixture position, as in the JS harness.
    pl.x, pl.y, pl.w, pl.h = fixturePlayer.x, fixturePlayer.y, fixturePlayer.w, fixturePlayer.h
    pl.vx, pl.vy = 0, 0
    Entities.update(DT, pl, CAM, 0, 3, 0, nil, {left=false,right=false,jump=false,down=false,action=false})
    local row = {}
    for j, e in ipairs(jumpers) do row[j] = { x = e.x, y = e.y, vy = e.vy, grounded = e.grounded, state = e.state, direction = e.direction } end
    trace[i] = row
  end
  return trace
end
"""

def html_trace(path, out):
    res = subprocess.run(["node", "tests/jumper-parity.mjs", path, out], cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(res.stdout.strip().splitlines()[-1])["trace"]

def lua_trace(fx, out):
    rt = LuaRuntime(unpack_returned_tuples=True)
    rt.globals()["OUT"] = out
    run = rt.execute(LUA)
    player = fx["player"]
    lua_player = rt.table_from({"x": player["x"], "y": player["y"], "w": player["w"], "h": player["h"]})
    rows = run(fx["frames"], lua_player, fx.get("slimeRoll"))
    trace = []
    for i in range(1, fx["frames"] + 1):
        row = rows[i]
        frame = []
        j = 1
        while row[j] is not None:
            s = row[j]
            frame.append({"x": s["x"], "y": s["y"], "vy": s["vy"], "grounded": bool(s["grounded"]), "state": s["state"], "direction": s["direction"]})
            j += 1
        trace.append(frame)
    return trace

def first_frame(trace, pred):
    for i, row in enumerate(trace):
        if row and pred(row[0], trace[i - 1][0] if i else None):
            return i + 1
    return -1

def check(fx, html, lua, problems, label):
    ex = fx.get("expect", {})
    if len(html) != len(lua):
        problems.append("%s: trace length %d (JS) vs %d (Lua)" % (label, len(html), len(lua)))
        return
    for i, (hrow, lrow) in enumerate(zip(html, lua)):
        if len(hrow) != len(lrow):
            problems.append("%s: frame %d has %d jumpers (JS) vs %d (Lua)" % (label, i + 1, len(hrow), len(lrow)))
            return
        for j, (h, l) in enumerate(zip(hrow, lrow)):
            for k in ("x", "y", "vy"):
                if abs(h[k] - l[k]) > TOL:
                    problems.append("%s: frame %d jumper %d %s JS %.4f Lua %.4f" % (label, i + 1, j, k, h[k], l[k]))
                    return
            for k in ("grounded", "state", "direction"):
                if h[k] != l[k]:
                    problems.append("%s: frame %d jumper %d %s JS %r Lua %r" % (label, i + 1, j, k, h[k], l[k]))
                    return
    if "leapFrame" in ex:
        leap = first_frame(html, lambda s, p: (not s["grounded"]) and s["vy"] < 0 and p is not None and p["grounded"])
        if leap != ex["leapFrame"]:
            problems.append("%s: leap frame %d, expected %d" % (label, leap, ex["leapFrame"]))
    if "landFrame" in ex:
        land = first_frame(html, lambda s, p: s["grounded"])
        if land != ex["landFrame"]:
            problems.append("%s: land frame %d, expected %d" % (label, land, ex["landFrame"]))

def main():
    total = 0
    failures = 0
    with tempfile.TemporaryDirectory() as out:
        names = sorted(glob.glob(os.path.join(ROOT, "tests", "jumper-fixtures", "*.json")))
        if len(sys.argv) > 1:
            names = [os.path.join(ROOT, a) if not os.path.isabs(a) else a for a in sys.argv[1:]]
        for path in names:
            with open(path) as f:
                fx = json.load(f)
            total += 1
            label = fx.get("id", os.path.basename(path))
            fout = os.path.join(out, label)
            os.makedirs(fout, exist_ok=True)
            html = html_trace(path, fout)
            lua = lua_trace(fx, fout)
            problems = []
            check(fx, html, lua, problems, label)
            if problems:
                failures += 1
                print("FAIL %s" % label)
                for p in problems[:5]:
                    print("  " + p)
            else:
                print("PASS %s (%d frames, leap at frame %d)" % (label, fx["frames"], first_frame(html, lambda s, p: (not s["grounded"]) and s["vy"] < 0 and p is not None and p["grounded"])))
    print("jumper-parity: %d fixtures, %d failing" % (total, failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
