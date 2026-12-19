#!/usr/bin/env python3
# PR61.5 mouse bomb parity: runs each tests/mouse-bomb-fixtures/*.json through the generated Lua (lupa) and
# compares the mouse's walk and its bomb-laying schedule frame by frame with the JS engine
# (tests/mouse-bomb-parity.mjs, the engine-enemies.js.tpl mouse branch).
# Run: uv run --no-project --with lupa python tests/mouse-bomb-parity.py
import glob, json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DT = 1 / 60
TOL = 0.01

RUN = r"""
return function(fx)
  local Entities = require('entities')
  Entities.load()
  local pl = Entities.getPlayer()
  pl.invincible = 100000
  local m
  for _, e in ipairs(Entities.getEntities()) do if e.type == 'enemy' then m = e end end
  local xs, ys, counts = {}, {}, {}
  for i = 1, fx.frames do
    Entities.update(fx.dt, pl, {x=0,y=0}, 0, 3, 0, nil, {left=false,right=false,jump=false,down=false,action=false})
    xs[i] = m.x; ys[i] = m.y; counts[i] = #Entities.getBombs()
  end
  local bombs = {}
  for i, b in ipairs(Entities.getBombs()) do bombs[i] = { x = b.x, y = b.y, timer = b.timer } end
  return { xs = xs, ys = ys, counts = counts, bombs = bombs }
end
"""

def js_result(path):
    out = subprocess.run(["node", "tests/mouse-bomb-parity.mjs", path], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return json.loads(out)

def lua_result(path):
    out = tempfile.mkdtemp(prefix="mouse-bomb-")
    fx = json.load(open(path))
    subprocess.run(["node", "tests/bomb-lua-files.mjs", path, out], cwd=ROOT, capture_output=True, text=True, check=True)
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute("package.path = OUT .. '/?.lua;' .. package.path")
    lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
    lua.execute("require('state')") if False else None
    args = lua.table_from({ "frames": fx["frames"], "dt": DT })
    res = lua.execute(RUN)(args)
    n = fx["frames"]
    xs = [res["xs"][i] for i in range(1, n + 1)]
    ys = [res["ys"][i] for i in range(1, n + 1)]
    counts = [int(res["counts"][i]) for i in range(1, n + 1)]
    bombs = [{"x": b["x"], "y": b["y"], "timer": b["timer"]} for b in (res["bombs"][i] for i in range(1, len(res["bombs"]) + 1))]
    return {"xs": xs, "ys": ys, "counts": counts, "bombs": bombs}

def compare(js, lu):
    problems = []
    trace = js["trace"]
    for i, row in enumerate(trace):
        if abs(row["x"] - lu["xs"][i]) > TOL or abs(row["y"] - lu["ys"][i]) > TOL:
            problems.append("frame %d pos js=(%s,%s) lua=(%s,%s)" % (i + 1, row["x"], row["y"], lu["xs"][i], lu["ys"][i]))
            break
    for i, row in enumerate(trace):
        if row["bombs"] != lu["counts"][i]:
            problems.append("frame %d bomb count js=%d lua=%d" % (i + 1, row["bombs"], lu["counts"][i]))
            break
    if len(js["bombs"]) != len(lu["bombs"]):
        problems.append("bombs left js=%d lua=%d" % (len(js["bombs"]), len(lu["bombs"])))
    else:
        for a, b in zip(js["bombs"], lu["bombs"]):
            if abs(a["x"] - b["x"]) > TOL or abs(a["y"] - b["y"]) > TOL or abs(a["timer"] - b["timer"]) > TOL:
                problems.append("bomb js=%s lua=%s" % (json.dumps(a), json.dumps(b)))
    return problems

def main():
    failing = 0
    files = sorted(glob.glob(os.path.join(ROOT, "tests", "mouse-bomb-fixtures", "*.json")))
    for path in files:
        name = os.path.basename(path)
        js = js_result(path)
        lu = lua_result(path)
        problems = compare(js, lu)
        laid = [i + 1 for i, r in enumerate(js["trace"]) if r["laid"]]
        if problems:
            failing += 1
            print("FAIL %s: %s" % (name, "; ".join(problems)))
        else:
            print("PASS %s: %d frames, bombs laid at frames %s" % (name, len(js["trace"]), laid))
    print("mouse-bomb-parity: %d fixtures, %d failing" % (len(files), failing))
    return 1 if failing else 0

if __name__ == "__main__":
    sys.exit(main())
