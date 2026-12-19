#!/usr/bin/env python3
# PR30.7 animation-frame parity: the same entity animation cases resolved by the HTML engine
# (tests/anim-frame-parity-html.mjs, real Engine.resolveEntityTileId) and by the generated Lua
# Entities.resolveTile on Lua 5.5 via lupa. Both use the entity's animTimer, so frames are deterministic.
# Run: uv run --no-project --with lupa python tests/lua-anim-frame-parity.py
import json, os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

LUA = r"""
package.path = OUT .. '/?.lua;' .. package.path
local Map = require('map')
local Entities = require('entities')
local out = {}
for i, c in ipairs(CASES) do
  local e = { subtype = 'test_anim', state = c.state, animTimer = c.t, props = c.props or {},
    tileId = 'Test_Anim_idle1', baseTileId = 'Test_Anim_idle1' }
  out[i] = Entities.resolveTile(e)
end
return out
"""

def lua_literal(cases):
    rows = []
    for c in cases:
        props = c.get("props") or {}
        props_lua = "{ " + ", ".join("%s = %s" % (k, repr(v)) for k, v in props.items()) + " }" if props else "{}"
        rows.append('{ name = "%s", state = "%s", t = %r, props = %s }' % (c["name"], c["state"], float(c["t"]), props_lua))
    return "{ " + ", ".join(rows) + " }"

def main():
    out = tempfile.mkdtemp(prefix="lua-anim-parity-")
    proc = subprocess.run(["node", "tests/anim-frame-parity-html.mjs", out], cwd=ROOT, capture_output=True, text=True, check=True)
    html_cases = json.loads(proc.stdout)["cases"]
    lua = LuaRuntime(unpack_returned_tuples=True)
    lua.globals().OUT = out
    lua.execute("love = { keyboard = { isDown = function() return false end }, graphics = setmetatable({}, { __index = function() return function() end end }) }")
    lua.globals().CASES = lua.eval(lua_literal(html_cases))
    frames = lua.execute(LUA)
    failures = 0
    for i, c in enumerate(html_cases, start=1):
        got = frames[i]
        want = c["html"]
        ok = got == want
        failures += 0 if ok else 1
        print(("PASS " if ok else "FAIL ") + c["name"] + " html=" + want + " lua=" + str(got))
    print("lua-anim-frame-parity: %d checks, %d failures" % (len(html_cases), failures))
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
