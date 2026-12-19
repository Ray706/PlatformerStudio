#!/usr/bin/env python3
# PR61.6: runs every shared state fixture in tests/state-fixtures/ through the generated Lua
# (Entities.update on Lua 5.5 via lupa) and through the HTML engine (tests/state-fixtures/runner.mjs).
# Checks that the two traces agree frame by frame and that the Lua trace meets each expect block.
# Headless LOVE and native Rust runs are NOT covered here. Run: uv run --no-project --with lupa python tests/state-fixtures.py
import glob, json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOL = 2e-4  # same tolerance as lua-html-stomper-parity.py
EXPECT_TOL = 0.01

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Entities = require('entities')
local DT = 1 / 60
local CAM = { x = 0, y = 0 }
return function(frames)
  Entities.load()
  local pl = Entities.getPlayer()
  local trace = {}
  for i, f in ipairs(frames) do
    Entities.update(DT, pl, CAM, 0, 3, 0, nil, f)
    local doors = {}
    for _, e in ipairs(Entities.getEntities()) do
      if e.type == 'goalpost' and (e.subtype == 'locked_door' or e.subtype == 'small_door') then doors[e.id] = e.isOpened and true or false end
    end
    -- Spawned enemies (ids 'spawned_N') are keyed by spawn order, 'spawned#n', as runner.mjs does.
    local enemyStates, spawnedN = {}, 0
    for _, e in ipairs(Entities.getEntities()) do
      if e.type == 'enemy' then
        local key = e.id
        if string.sub(tostring(e.id), 1, 8) == 'spawned_' then key = 'spawned#' .. spawnedN; spawnedN = spawnedN + 1 end
        enemyStates[key] = { x = e.x, direction = e.direction }
      end
    end
    local conv = nil
    for _, e in ipairs(Entities.getEntities()) do if e.subtype == 'conveyor' then conv = e; break end end
    trace[i] = { enemies = enemyStates, x = pl.x, y = pl.y, vy = pl.vy, grounded = pl.grounded and true or false, doors = doors, exit = Entities.levelExit ~= nil, level = Entities.pendingLevelId or '', camX = CAM.x, camY = CAM.y, levelRotation = Entities.levelRotation or 0, gravityX = Entities.gravityDirection.x, gravityY = Entities.gravityDirection.y, conveyorDirection = conv and Entities.conveyorDirectionName(conv) or '', conveyorTileId = conv and conv.tileId or '' }
  end
  return trace
end
"""

def expand(fx):
    out = []
    for step in fx["inputs"]:
        hold = step.get("hold", [])
        for _ in range(step["frames"]):
            out.append({k: (k in hold) for k in ("left", "right", "jump", "down", "action")})
    return out

def lua_frames(frames):
    body = ",".join("{left=%s,right=%s,jump=%s,down=%s,action=%s}" % tuple("true" if f[k] else "false" for k in ("left", "right", "jump", "down", "action")) for f in frames)
    return "{" + body + "}"

def html_trace(path):
    res = subprocess.run(["node", "tests/state-fixtures/runner.mjs", path, OUT_DIR_HOLDER[0]], cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(res.stdout.strip().splitlines()[-1])["trace"]

OUT_DIR_HOLDER = [None]

def check_expect(fx, trace):
    problems = []
    for e in fx["expect"]:
        row = trace[e["frame"] - 1] if e["frame"] - 1 < len(trace) else None
        if row is None:
            problems.append("%s frame %d is past the end of the run" % (fx["id"], e["frame"]))
            continue
        for key, want in e.items():
            if key == "frame":
                continue
            got = row[key]
            if key == "doors":
                ok = all(got.get(k) == v for k, v in want.items())
            elif key == "enemies":
                ok = all(k in got and all(abs(got[k][f] - v) <= EXPECT_TOL if isinstance(v, (int, float)) else got[k][f] == v for f, v in fields.items()) for k, fields in want.items())
            elif isinstance(want, bool):
                ok = got is want
            elif isinstance(want, (int, float)):
                ok = isinstance(got, (int, float)) and abs(got - want) <= EXPECT_TOL
            elif want in ("<0", ">0"):
                ok = isinstance(got, (int, float)) and (got < 0 if want == "<0" else got > 0)
            else:
                ok = got == want
            if not ok:
                problems.append("%s frame %d %s=%s want %s" % (fx["id"], e["frame"], key, got, want))
    return problems

def main():
    paths = sorted(glob.glob(os.path.join(ROOT, "tests", "state-fixtures", "*.json")))
    if not paths:
        print("state-fixtures.py: no fixtures found")
        return 1
    failures = 0
    for path in paths:
        with open(path) as f:
            fx = json.load(f)
        out = tempfile.mkdtemp(prefix="state-fixture-")
        OUT_DIR_HOLDER[0] = out
        html = html_trace(path)  # also writes map.lua, entities.lua and physics.lua into out
        frames = expand(fx)
        if len(html) != len(frames):
            print("FAIL %s: HTML trace has %d frames, want %d" % (fx["id"], len(html), len(frames)))
            failures += 1
            continue
        lua = LuaRuntime(unpack_returned_tuples=True)
        lua.globals().OUT = out
        lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
        run = lua.execute(LUA)
        lua_rows = run(lua.eval(lua_frames(frames)))
        trace = []
        for i in range(1, len(frames) + 1):
            row = lua_rows[i]
            trace.append({"x": row["x"], "y": row["y"], "vy": row["vy"], "grounded": row["grounded"], "enemies": {k: {"x": float(v["x"]), "direction": float(v["direction"])} for k, v in row["enemies"].items()}, "doors": {k: bool(v) for k, v in row["doors"].items()}, "exit": bool(row["exit"]), "level": row["level"], "camX": row["camX"], "camY": row["camY"], "levelRotation": float(row["levelRotation"]), "gravityX": float(row["gravityX"]), "gravityY": float(row["gravityY"]), "conveyorDirection": row["conveyorDirection"], "conveyorTileId": row["conveyorTileId"]})
        # knownLuaDivergence lists (frame, field) pairs where the Lua is known to differ. They are
        # reported as XFAIL. Any other difference fails, and a listed pair that no longer differs fails too.
        known = {(d["frame"], d["key"]): d.get("reason", "") for d in fx.get("knownLuaDivergence", [])}
        seen = set()
        problems = []
        xfails = []
        for i, (h, l) in enumerate(zip(html, trace)):
            diffs = []
            for key in ("x", "y", "vy"):
                if abs(h[key] - l[key]) > TOL:
                    diffs.append((key, "%.6f" % h[key], "%.6f" % l[key]))
            if bool(h["grounded"]) != bool(l["grounded"]):
                diffs.append(("grounded", str(h["grounded"]), str(l["grounded"])))
            if h["doors"] != l["doors"]:
                diffs.append(("doors", str(h["doors"]), str(l["doors"])))
            if set(h["enemies"]) != set(l["enemies"]):
                diffs.append(("enemies", str(sorted(h["enemies"])), str(sorted(l["enemies"]))))
            for eid in sorted(set(h["enemies"]) & set(l["enemies"])):
                for key in ("x", "direction"):
                    if abs(h["enemies"][eid][key] - l["enemies"][eid][key]) > TOL:
                        diffs.append((eid + "." + key, "%.6f" % h["enemies"][eid][key], "%.6f" % l["enemies"][eid][key]))
            for key in ("camX", "camY", "levelRotation", "gravityX", "gravityY"):
                if abs(h[key] - l[key]) > TOL:
                    diffs.append((key, "%.6f" % h[key], "%.6f" % l[key]))
            for key in ("conveyorDirection", "conveyorTileId"):
                if h.get(key, "") != l[key]:
                    diffs.append((key, repr(h.get(key, "")), repr(l[key])))
            if bool(h.get("exit")) != bool(l["exit"]):
                diffs.append(("exit", str(bool(h.get("exit"))), str(l["exit"])))
            if h.get("level", "") != l["level"]:
                diffs.append(("level", repr(h.get("level", "")), repr(l["level"])))
            for key, want, got in diffs:
                where = "%s frame %d %s html=%s lua=%s" % (fx["id"], i + 1, key, want, got)
                if (i + 1, key) in known:
                    seen.add((i + 1, key))
                    xfails.append(where)
                else:
                    problems.append(where)
        for frame, key in sorted(set(known) - seen):
            problems.append("%s frame %d %s is listed as a known divergence but no longer differs: remove the entry" % (fx["id"], frame, key))
        problems += check_expect(fx, trace)
        status = "FAIL" if problems else ("XFAIL" if xfails else "PASS")
        print("%s %s: %d frames" % (status, fx["id"], len(trace)))
        for p in problems[:10]:
            print("  " + p)
        if xfails:
            print("  known divergence (%d fields): %s" % (len(xfails), next(iter(known.values()))))
        failures += 1 if problems else 0
    print("state-fixtures: %d fixtures, %d failing" % (len(paths), failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
