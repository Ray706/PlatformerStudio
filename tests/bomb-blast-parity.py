#!/usr/bin/env python3
# PR61.5 bomb blast parity: runs each tests/bomb-fixtures/*.json through the generated Lua (lupa) and
# compares the blast outcome with the JS updateBombs result from tests/bomb-blast-parity.mjs.
# Run: uv run --no-project --with lupa python tests/bomb-blast-parity.py
import glob, json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DT = 1 / 60

RUN = r"""
return function(fx)
  local Entities = require('entities')
  Entities.load()
  local pl = Entities.getPlayer()
  pl.x = fx.player_x; pl.y = fx.player_y; pl.invincible = fx.player_invincible
  for _, b in ipairs(fx.bombs) do Entities.placeBomb(b.x, b.y) end
  -- Enemies and obstacles are pinned to their spawn each frame: the blast is compared, not walking or falling.
  -- The JS bomb harness does not walk enemies either, so pinning keeps the two runs comparable.
  local spawn = {}
  for _, e in ipairs(Entities.getEntities()) do spawn[e] = { x = e.x, y = e.y } end
  local frames = fx.frames
  for _ = 1, frames do
    Entities.update(fx.dt, pl, {x=0,y=0}, 0, 3, 0, nil, {left=false,right=false,jump=false,down=false,action=false})
    for _, e in ipairs(Entities.getEntities()) do
      if e.type == 'enemy' and e.alive ~= false and spawn[e] then e.x = spawn[e].x; e.y = spawn[e].y end
    end
  end
  local enemiesAlive, obstaclesDestroyed = {}, {}
  for _, e in ipairs(Entities.getEntities()) do
    if e.type == 'enemy' then table.insert(enemiesAlive, e.alive ~= false) end
    if e.type == 'obstacle' then table.insert(obstaclesDestroyed, e.destroyed == true) end
  end
  return { playerHit = pl._bombHit == true, bombsLeft = #Entities.getBombs(), enemiesAlive = enemiesAlive, obstaclesDestroyed = obstaclesDestroyed }
end
"""

def js_result(path):
    out = subprocess.run(["node", "tests/bomb-blast-parity.mjs", path], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return json.loads(out)["result"]

def lua_result(path):
    out = tempfile.mkdtemp(prefix="bomb-blast-")
    fx = json.load(open(path))
    subprocess.run(["node", "tests/bomb-lua-files.mjs", path, out], cwd=ROOT, capture_output=True, text=True, check=True)
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute("package.path = OUT .. '/?.lua;' .. package.path")
    lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
    ts = fx["map"]["tileSize"]
    args = {
        "player_x": fx["player"]["x"] * ts, "player_y": fx["player"]["y"] * ts,
        "player_invincible": fx["player"].get("invincible", 0),
        "bombs": [{"x": b["x"] * ts, "y": b["y"] * ts} for b in fx["bombs"]],
        "frames": fx["frames"], "dt": DT,
    }
    args["bombs"] = lua.table_from([lua.table_from(b) for b in args["bombs"]])
    tbl = lua.table_from(args)
    res = lua.execute(RUN)(tbl)
    return {
        "playerHit": res["playerHit"],
        "bombsLeft": res["bombsLeft"],
        "enemiesAlive": [bool(v) for v in res["enemiesAlive"].values()],
        "obstaclesDestroyed": [bool(v) for v in res["obstaclesDestroyed"].values()],
    }

def main():
    failing = 0
    files = sorted(glob.glob(os.path.join(ROOT, "tests", "bomb-fixtures", "*.json")))
    for path in files:
        name = os.path.basename(path)
        js = js_result(path)
        lu = lua_result(path)
        if js == lu:
            print("PASS %s: %s" % (name, json.dumps(js)))
        else:
            failing += 1
            print("FAIL %s\n  js:  %s\n  lua: %s" % (name, json.dumps(js), json.dumps(lu)))
    print("bomb-blast-parity: %d fixtures, %d failing" % (len(files), failing))
    return 1 if failing else 0

if __name__ == "__main__":
    sys.exit(main())
