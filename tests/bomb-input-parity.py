#!/usr/bin/env python3
# PR61.5 player bomb input parity: runs tests/bomb-input-fixtures/*.json through the generated Lua
# (Entities.updatePlayerBombs via Entities.update, under lupa) and compares the per-frame player state and bomb
# count with the JS engine (tests/bomb-input-parity.mjs).
# Run: uv run --no-project --with lupa python tests/bomb-input-parity.py
import glob, json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DT = 1 / 60
TOL = 0.01

RUN = r"""
return function(fx, inputs)
  local Entities = require('entities')
  Entities.load()
  local pl = Entities.getPlayer()
  pl.x = fx.player_x; pl.y = fx.player_y; pl.vx = 0; pl.vy = 0; pl.grounded = false
  pl.invincible = 100000
  for _, b in ipairs(fx.bombs) do Entities.placeBomb(b.x, b.y) end
  local plays = {}
  local audio = { play = function(id) plays[#plays + 1] = id end }
  local rows = {}
  for i = 1, #inputs do
    local held = inputs[i]
    plays = {}
    Entities.update(fx.dt, pl, {x=0,y=0}, 0, 3, 0, audio, held)
    local snd, tiles, k16 = {}, {}, 0
    for j, s in ipairs(plays) do snd[j] = s end
    for j, b in ipairs(Entities.getBombs()) do
      tiles[j] = Entities.bombTile(b, i)
      if b.spriteSet == 'kenney16' then k16 = k16 + 1 end
    end
    rows[i] = { x = pl.x, y = pl.y, vy = pl.vy, grounded = pl.grounded and true or false, bombs = #Entities.getBombs(),
      k16 = k16, k16left = Entities.inventory.kenney16_bomb or 0, sounds = snd, tiles = tiles }
  end
  local bombs = {}
  for i, b in ipairs(Entities.getBombs()) do bombs[i] = { x = b.x, y = b.y, timer = b.timer } end
  return { rows = rows, bombs = bombs }
end
"""

def expand(fx):
    out = []
    for step in fx["inputs"]:
        hold = step.get("hold", [])
        for _ in range(step["frames"]):
            out.append({k: (k in hold) for k in ("left", "right", "jump", "down", "action")})
    return out

def spawn_tile(fx):
    s = next(e for e in fx["entities"] if e["type"] == "spawnpoint" and e["subtype"].startswith("player"))
    return s["x"], s["y"]

def js_result(path):
    out = subprocess.run(["node", "tests/bomb-input-parity.mjs", path], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return json.loads(out)

def lua_result(path, fx):
    out = tempfile.mkdtemp(prefix="bomb-input-")
    subprocess.run(["node", "tests/bomb-lua-files.mjs", path, out], cwd=ROOT, capture_output=True, text=True, check=True)
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute("package.path = OUT .. '/?.lua;' .. package.path")
    lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
    run = lua.execute(RUN)
    ts = fx["map"]["tileSize"]
    sx, sy = spawn_tile(fx)
    bombs = lua.table_from([lua.table_from({"x": b["x"], "y": b["y"]}) for b in fx.get("bombs", [])])
    res = run(lua.table_from({ "dt": DT, "player_x": sx * ts, "player_y": sy * ts, "bombs": bombs }), lua.table_from(expand(fx)))
    n = len(expand(fx))
    rows = [res["rows"][i] for i in range(1, n + 1)]
    bombs = [{"x": b["x"], "y": b["y"], "timer": b["timer"]} for b in (res["bombs"][i] for i in range(1, len(res["bombs"]) + 1))]
    return rows, bombs

def lst(t):
    # Lua array table (keys 1..n) -> Python list; nil -> [].
    return [] if t is None else [t[k] for k in sorted(t.keys())]

def compare(js, rows, bombs):
    problems = []
    for i, want in enumerate(js["trace"]):
        got = rows[i]
        for key in ("x", "y", "vy"):
            if abs(want[key] - got[key]) > TOL:
                problems.append("frame %d %s js=%s lua=%s" % (i + 1, key, want[key], got[key]))
                return problems
        if bool(want["grounded"]) != bool(got["grounded"]):
            problems.append("frame %d grounded js=%s lua=%s" % (i + 1, want["grounded"], got["grounded"]))
            return problems
        if want["bombs"] != int(got["bombs"]):
            problems.append("frame %d bombs js=%d lua=%d" % (i + 1, want["bombs"], got["bombs"]))
            return problems
        # Kenney16 bombs: count, kenney16 ammo left, bomb sounds (collect_* pickups are not part of this check), sprites.
        lua_sounds = [s for s in lst(got["sounds"]) if not s.startswith("collect_")]
        lua_tiles = lst(got["tiles"])
        if want["k16"] != int(got["k16"]) or want["k16left"] != int(got["k16left"]):
            problems.append("frame %d kenney16 js=%s/%s lua=%s/%s" % (i + 1, want["k16"], want["k16left"], got["k16"], got["k16left"]))
            return problems
        if want["sounds"] != lua_sounds:
            problems.append("frame %d sounds js=%s lua=%s" % (i + 1, want["sounds"], lua_sounds))
            return problems
        if want["tiles"] != lua_tiles:
            problems.append("frame %d bomb tiles js=%s lua=%s" % (i + 1, want["tiles"], lua_tiles))
            return problems
    if len(js["bombs"]) != len(bombs):
        problems.append("bombs left js=%d lua=%d" % (len(js["bombs"]), len(bombs)))
    return problems

def main():
    failing = 0
    files = sorted(glob.glob(os.path.join(ROOT, "tests", "bomb-input-fixtures", "*.json")))
    for path in files:
        name = os.path.basename(path)
        fx = json.load(open(path))
        js = js_result(path)
        rows, bombs = lua_result(path, fx)
        problems = compare(js, rows, bombs)
        placed = [i + 1 for i, r in enumerate(js["trace"]) if r["bombs"] > 0]
        if problems:
            failing += 1
            print("FAIL %s: %s" % (name, "; ".join(problems)))
        else:
            print("PASS %s: %d frames, first bomb at frame %s" % (name, len(js["trace"]), placed[0] if placed else "none"))
    print("bomb-input-parity: %d fixtures, %d failing" % (len(files), failing))
    return 1 if failing else 0

if __name__ == "__main__":
    sys.exit(main())
