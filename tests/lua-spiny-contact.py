#!/usr/bin/env python3
# PR61.4 spiny: in the generated Lua, a player landing on a spiny is hurt (no stomp kill), as the
# JS engine's isContactHazard rule does. Run: uv run --no-project --with lupa python tests/lua-spiny-contact.py
import json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Entities = require('entities')
return function()
  Entities.load()
  local pl = Entities.getPlayer()
  local spiny
  for _, e in ipairs(Entities.getEntities()) do
    if e.type == 'enemy' and e.subtype == 'spiny' then spiny = e end
  end
  -- Drop the player straight onto the spiny from above.
  -- The inset damage hitbox ends 0.175*h above the feet; enter by 0.25*h, not merely a full-body graze.
  pl.x = spiny.x; pl.y = spiny.y - pl.h * 0.75; pl.vy = 300; pl.grounded = false; pl.invincible = 0
  Entities.update(1/60, pl, {x=0,y=0}, 0, 3, 0, nil, {left=false,right=false,jump=false,down=false,action=false})
  return { alive = spiny.alive, invincible = pl.invincible, vy = pl.vy }
end
"""

fx = {
    "id": "spiny-contact",
    "map": {"tileSize": 32, "tiles": ["..........", "..........", "..........", "##########"]},
    "entities": [
        {"type": "spawnpoint", "subtype": "player_default", "x": 1, "y": 1, "props": {}},
        {"type": "enemy", "subtype": "spiny", "x": 4, "y": 2, "props": {"speed": 1.5}},
    ],
    "inputs": [{"frames": 1}],
    "expect": [],
}

def main():
    out = tempfile.mkdtemp(prefix="spiny-contact-")
    path = os.path.join(out, "fixture.json")
    with open(path, "w") as f:
        json.dump(fx, f)
    subprocess.run(["node", "tests/state-fixtures/runner.mjs", path, out], cwd=ROOT, capture_output=True, text=True, check=True)
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
    res = lua.execute(LUA)()
    ok = res["alive"] is True and res["invincible"] > 0
    print(("PASS" if ok else "FAIL") + " spiny contact: alive=%s invincible=%s" % (res["alive"], res["invincible"]))
    return 0 if ok else 1

if __name__ == "__main__":
    sys.exit(main())
