# PR61.5a whole-level rotation (Lua): loads the files tests/lua-level-rotation.mjs writes and checks the turn
# against engine.js.tpl (rotateLevelFromTrigger, advanceLevelRotation, getGravityDirection) under lupa (Lua 5.5).
# Run: node tests/lua-level-rotation.mjs OUT && python tests/lua-level-rotation.py OUT   (CI runs both with a temp OUT)
import math, os, subprocess, sys, tempfile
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

DT = 1 / 60

def fresh(out):
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute(PRELUDE)
    lua.execute("Entities.load()")
    return lua

def frame(lua, dt=DT):
    lua.execute("Entities.update(%r, Entities.getPlayer(), {x=0,y=0}, 0, 3, 0, Sounds, {})" % dt)

def main():
    out = sys.argv[1] if len(sys.argv) > 1 else None
    if out is None:
        out = tempfile.mkdtemp(prefix="lua-level-rotation-")
        subprocess.run(["node", "tests/lua-level-rotation.mjs", out], cwd=ROOT, check=True)
    failures = []

    def check(name, cond):
        if not cond:
            failures.append(name)
            print("FAIL " + name)
        else:
            print("PASS " + name)

    def near(a, b, tol=1e-6):
        return abs(a - b) <= tol

    # 1. Trigger parameters: duration = 0.22 + (degrees/90)*0.16; invalid degrees fall back to 90; counterclockwise goes negative.
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={rotationDegrees=90}}, nil)")
    check("90 deg duration is 0.38", near(lua.eval("Entities.rotationTransition.duration"), 0.38))
    check("90 deg turns clockwise to +90", lua.eval("Entities.rotationTransition.to") == 90)
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={rotationDegrees=180}}, nil)")
    check("180 deg duration is 0.54", near(lua.eval("Entities.rotationTransition.duration"), 0.54))
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={rotationDegrees=45}}, nil)")
    check("45 deg duration is 0.30", near(lua.eval("Entities.rotationTransition.duration"), 0.30))
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={rotationDegrees=270}}, nil)")
    check("270 deg duration is 0.70", near(lua.eval("Entities.rotationTransition.duration"), 0.70))
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={rotationDegrees=30}}, nil)")
    check("unsupported degrees fall back to 90", near(lua.eval("Entities.rotationTransition.duration"), 0.38))
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={rotationDegrees=90, rotationDirection='counterclockwise'}}, nil)")
    check("counterclockwise turns to -90", lua.eval("Entities.rotationTransition.to") == -90)

    # 2. A turn already running refuses a second one.
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={}}, nil)")
    check("second trigger is refused while turning", lua.eval("Entities.rotateLevelFromTrigger({props={}}, nil)") is False)

    # 3. Ease: halfway through the time the angle is halfway through the turn (in-out quadratic gives 0.5 at p=0.5).
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={}}, nil)")
    lua.execute("Entities.advanceLevelRotation(0.19, nil)")
    check("halfway through the turn the level is at 45 deg", near(lua.eval("Entities.levelRotation"), 45, 1e-6))

    # 4. The simulation freezes while the level turns: the player does not move during a turn.
    lua = fresh(out)
    lua.execute("local p = Entities.getPlayer(); p.vy = 300")
    x0, y0 = lua.eval("Entities.getPlayer().x"), lua.eval("Entities.getPlayer().y")
    lua.execute("Entities.rotateLevelFromTrigger({props={}}, Entities.getPlayer())")
    frame(lua)
    check("player is frozen during the turn", lua.eval("Entities.getPlayer().x") == x0 and lua.eval("Entities.getPlayer().y") == y0)

    # 5. The turn completes: angle snaps to 90, gravity points along +x at the scaled gravity (800 * tileSize/32).
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={rotationDegrees=90}}, nil)")
    for _ in range(40):
        if lua.eval("Entities.rotationTransition") is None:
            break
        lua.execute("Entities.advanceLevelRotation(1/60, nil)")
    check("turn completes and clears the transition", lua.eval("Entities.rotationTransition") is None)
    check("angle snaps to 90", near(lua.eval("Entities.levelRotation"), 90))
    gx, gy = lua.eval("Entities.gravityDirection.x"), lua.eval("Entities.gravityDirection.y")
    check("gravity follows the turn to +x", near(gx, 400, 1e-6) and abs(gy) < 1e-6)

    # 6. Counterclockwise from 0 ends at 270 (normalised), gravity along -x.
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={rotationDegrees=90, rotationDirection='counterclockwise'}}, nil)")
    for _ in range(40):
        if lua.eval("Entities.rotationTransition") is None:
            break
        lua.execute("Entities.advanceLevelRotation(1/60, nil)")
    check("counterclockwise turn normalises to 270", near(lua.eval("Entities.levelRotation"), 270))
    check("gravity follows the turn to -x", near(lua.eval("Entities.gravityDirection.x"), -400, 1e-6))

    # 7. After a 90 degree turn the player falls along the new gravity axis (+x), not down.
    lua = fresh(out)
    lua.execute("Entities.rotateLevelFromTrigger({props={rotationDegrees=90}}, nil)")
    for _ in range(40):
        if lua.eval("Entities.rotationTransition") is None:
            break
        lua.execute("Entities.advanceLevelRotation(1/60, nil)")
    lua.execute("local p = Entities.getPlayer(); p.x = 16; p.y = 16; p.vx = 0; p.vy = 0; p.grounded = false")
    y0 = lua.eval("Entities.getPlayer().y")
    for _ in range(10):
        frame(lua)
    check("falls along +x after a 90 degree turn", lua.eval("Entities.getPlayer().vx") > 0)
    check("does not accelerate down the old axis", abs(lua.eval("Entities.getPlayer().y") - y0) < 1e-3)

    if failures:
        print("lua-level-rotation: %d failing" % len(failures))
        sys.exit(1)
    print("lua-level-rotation: all checks passed")

if __name__ == "__main__":
    main()
