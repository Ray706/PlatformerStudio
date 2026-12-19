# PR61.6 level switch (Lua): loads the files tests/lua-level-switch.mjs writes and checks the switch under lupa (Lua 5.5).
# Run: node tests/lua-level-switch.mjs OUT && python tests/lua-level-switch.py OUT   (CI runs both with a temp OUT)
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
"""

def fresh(out):
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute(PRELUDE)
    return lua

def frame(lua):
    # One frame as main.lua's love.update does it: Entities.update, then the pending level switch.
    lua.execute("Entities.update(1/60, Entities.getPlayer(), {x=0,y=0}, 0, 3, 0, Sounds, {})")

def apply(lua):
    lua.execute("if Entities.applyPendingLevel() then Sounds.play('goalpost') end")

def check_main_compiles(out):
    # main.lua is not run here (it needs LOVE); it must at least compile as Lua 5.5.
    with open(os.path.join(out, "main.lua")) as f:
        src = f.read()
    lua = LuaRuntime(unpack_returned_tuples=True)
    ok, err = lua.eval("function(src) local f, e = load(src, '=main.lua') return f ~= nil, e end")(src)
    if not ok:
        print("FAIL main.lua does not compile: " + str(err))
        return False
    return True

def main():
    out = sys.argv[1] if len(sys.argv) > 1 else None
    if out is None:
        out = tempfile.mkdtemp(prefix="lua-level-switch-")
        subprocess.run(["node", "tests/lua-level-switch.mjs", out], cwd=ROOT, check=True)
    failures = []

    def check(name, cond):
        if not cond:
            failures.append(name)
            print("FAIL " + name)

    # 1. Bonus door in lvl-a exits to lvl-b on overlap; the switch swaps the map and the player spawn.
    lua = fresh(out)
    lua.execute("Entities.load()")
    check("start level width is 4", lua.eval("Map.width") == 4)
    lua.execute("Entities.inventory.key_red = 1; Entities.flags.seen = true")
    frame(lua)
    check("door requests lvl-b", lua.eval("Entities.pendingLevelId") == "lvl-b")
    check("map unchanged until applied", lua.eval("Map.width") == 4)
    apply(lua)
    check("switch sets lvl-b width", lua.eval("Map.width") == 2)
    check("switch sets lvl-b height", lua.eval("Map.height") == 2)
    check("switch builds lvl-b entities", lua.eval("Entities.getPlayer().x") == 0)
    check("switch keeps inventory", lua.eval("Entities.inventory.key_red") == 1)
    check("switch keeps flags", lua.eval("Entities.flags.seen") == True)
    check("switch sets the current level", lua.eval("Entities.currentLevelId") == "lvl-b")
    check("exit marks lvl-a cleared", lua.eval("Entities.clearedLevelIds['lvl-a'] == true") == True)
    lua.execute("OW = require('overworld'); PROG = OW.resolveProgress(Levels.overworld, Entities.clearedLevelIds, OW.authoredUnlocked(Levels.overworld))")
    check("clearing lvl-a unlocks n-b", lua.eval("PROG.unlockedNodeIds['n-b'] == true") == True)
    check("clearing lvl-a clears n-a", lua.eval("PROG.clearedNodeIds['n-a'] == true") == True)
    check("no pending level after apply", lua.eval("Entities.pendingLevelId") is None)
    check("no level error on a valid switch", lua.eval("Entities.levelError") is None)

    # 2. invisible_warp in lvl-b to a missing level sets levelError and does not switch.
    lua = fresh(out)
    lua.execute("Entities.load(); Entities.requestLevel('lvl-b'); Entities.applyPendingLevel()")
    check("setup reaches lvl-b", lua.eval("Map.width") == 2)
    # The player lands one row down from its spawn (y 16 -> 1.6), into the warp cell at (0,0).
    lua.execute("Entities.getPlayer().y = 16")
    frame(lua)
    check("warp to missing requests level", lua.eval("Entities.pendingLevelId") == "missing")
    apply(lua)
    check("missing level sets levelError", lua.eval("Entities.levelError") == "missing")
    check("missing level keeps the map", lua.eval("Map.width") == 2)

    # 3. invisible_warp in lvl-a to lvl-c: the player overlapping the warp requests lvl-c.
    lua = fresh(out)
    lua.execute("Entities.load()")
    # The player lands one row up from its spawn (y 16 -> 1.6), into the warp cell at (2,0).
    lua.execute("local p = Entities.getPlayer(); p.x = 32; p.y = 16")
    frame(lua)
    check("warp to lvl-c requests level", lua.eval("Entities.pendingLevelId") == "lvl-c")
    apply(lua)
    check("warp to lvl-c switches map", lua.eval("Map.width") == 2 and lua.eval("Map.height") == 2)

    # 4. Levels.get: unknown id is nil, known id has its size.
    lua = fresh(out)
    check("Levels.get unknown is nil", lua.eval("Levels.get('nope')") is None)
    check("Levels.get known has widthPx", lua.eval("Levels.get('lvl-b').widthPx") == 32)

    if not check_main_compiles(out):
        failures.append("main.lua compiles")

    if failures:
        print("lua-level-switch: %d failing" % len(failures))
        return 1
    print("lua-level-switch: all checks passed")
    return 0

if __name__ == "__main__":
    sys.exit(main())
