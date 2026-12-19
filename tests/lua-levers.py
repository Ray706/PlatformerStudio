# PR61 levers and switches (Lua): loads the files tests/lua-levers.mjs writes and checks a lever pull, the B-held lock,
# conveyor turns, and switch blocks against engine-collisions.js.tpl and engine-world-objects.js.tpl under lupa (Lua 5.5).
# Run: node tests/lua-levers.mjs OUT && python tests/lua-levers.py OUT   (CI runs both with a temp OUT)
import os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PRELUDE = r"""
love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }
Sounds = { play = function() end, update = function() end }
package.path = OUT .. '/?.lua;' .. package.path
Map = require('map')
Entities = require('entities')
Levels = require('levels')
function FIND(s)
  for _, e in ipairs(Entities.getEntities()) do if e.subtype == s then return e end end
  error('no entity ' .. s)
end
function FINDID(id)
  for _, e in ipairs(Entities.getEntities()) do if e.id == id then return e end end
  error('no entity id ' .. id)
end
-- Move every control out of the way so only the one under test can overlap the player.
function PARK()
  for _, e in ipairs(Entities.getEntities()) do
    local s = e.subtype or ''
    if s == 'lever' or s == 'switch' or s == 'conveyor' then e.x = -1000; e.y = -1000 end
  end
end
function PLACE(e)
  local p = Entities.getPlayer()
  e.x = p.x; e.y = p.y
end
"""

DT = 1 / 60

def fresh(out):
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute(PRELUDE)
    lua.execute("Entities.load()")
    return lua

def frame(lua, action):
    flag = 'true' if action else 'false'
    lua.execute("Entities.update(%r, Entities.getPlayer(), {x=0,y=0}, 0, 3, 0, Sounds, {action=%s})" % (DT, flag))

def main():
    out = sys.argv[1] if len(sys.argv) > 1 else None
    if out is None:
        out = tempfile.mkdtemp(prefix="lua-levers-")
        subprocess.run(["node", "tests/lua-levers.mjs", out], cwd=ROOT, check=True)
    failures = []

    def check(name, cond):
        if not cond:
            failures.append(name)
            print("FAIL " + name)
        else:
            print("PASS " + name)

    # 1. Holding B on a lever moves it to the next valid position, sets its flag and starts a 90 degree turn.
    lua = fresh(out)
    lua.execute("PARK(); PLACE(FIND('lever'))")
    frame(lua, True)
    check("lever moves from middle to right", lua.eval("FIND('lever').props.position") == "right")
    check("lever tile shows the right position", lua.eval("FIND('lever').tileId") == "lever_right")
    check("lever sets its targetFlag", lua.eval("Entities.flags.doorOpen") is True)
    check("lever's default rotate_level starts a 90 degree turn", lua.eval("Entities.rotationTransition ~= nil and Entities.rotationTransition.to") == 90)

    # 2. The B-held lock: a held key fires once; the next press needs B released first; the cycle wraps.
    lua = fresh(out)
    lua.execute("PARK(); local c = FIND('lever'); c.props.behavior = 'conveyor'; c.props.targetConveyorId = 'none'; PLACE(c)")
    frame(lua, True)
    frame(lua, True)
    check("held B fires once", lua.eval("FIND('lever').props.position") == "right")
    frame(lua, False)
    frame(lua, True)
    check("released and pressed again wraps right to left", lua.eval("FIND('lever').props.position") == "left")
    check("wrapped lever tile shows left", lua.eval("FIND('lever').tileId") == "lever_left")

    # 3. A conveyor lever turns the conveyor with the matching id clockwise (right -> down).
    lua = fresh(out)
    lua.execute("PARK(); FIND('conveyor').id = 'c1'; local c = FINDID('lvc'); PLACE(c)")
    frame(lua, True)
    check("conveyor lever turns conveyor right to down", lua.eval("FIND('conveyor')._conveyorDirection") == "down")
    check("turned conveyor uses its _rot90 tile", lua.eval("FIND('conveyor').tileId") == "belt_rot90")
    check("conveyor lever does not start a level turn", lua.eval("Entities.rotationTransition == nil"))

    # 4. A switch with switch_blocks sets its colour's flag; the switch block shows and is solid while it is on.
    lua = fresh(out)
    lua.execute("PARK(); PLACE(FIND('switch'))")
    check("switch block starts hidden-off state", lua.eval("Map.solidEntityAt(4, 4)") is False)
    frame(lua, True)
    check("switch sets switch_red flag", lua.eval("Entities.flags.switch_red") is True)
    check("switch tile shows pressed", lua.eval("FIND('switch').tileId") == "switch_red_pressed")
    check("switch block shows its block tile", lua.eval("FIND('switch_block_red').tileId") == "block_red")
    check("active switch block is solid", lua.eval("Map.solidEntityAt(4, 4)") is True)
    frame(lua, False)
    frame(lua, True)
    check("second press switches the flag off", lua.eval("Entities.flags.switch_red") is False)
    check("switch block hides when off", lua.eval("FIND('switch_block_red').tileId") is None)
    check("inactive switch block is not solid", lua.eval("Map.solidEntityAt(4, 4)") is False)

    if failures:
        print("lua-levers: %d failing: %s" % (len(failures), ", ".join(failures)))
        sys.exit(1)
    print("lua-levers: all checks passed")

if __name__ == "__main__":
    main()
