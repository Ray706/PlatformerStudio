# PR61.6 overworld progression (Lua port): runs overworld.lua (Overworld.resolveProgress and
# Overworld.edgeIsOpen) on the graphs in cases.lua, whose expected results were computed by the HTML
# rules in tests/lua-overworld-rules.mjs. Run: python tests/lua-overworld-rules.py <outDir>
import os
import sys

from lupa import LuaRuntime as Runtime

out = sys.argv[1]
lua = Runtime(unpack_returned_tuples=True)
lua.execute("package.path = '" + os.path.abspath(out) + "/?.lua;' .. package.path")
Overworld = lua.eval("(require('overworld'))")
cases = lua.eval("(require('cases'))")


def as_list(t):
    """A Lua sequence of strings as a Python list (empty table -> [])."""
    if t is None:
        return []
    return [t[i] for i in range(1, len(t) + 1)]


def as_set(t):
    """A Lua set (keys with value true) as a sorted list."""
    if t is None:
        return []
    return sorted(k for k, v in t.items() if v is True)


failures = []
count = 0
for i in range(1, len(cases) + 1):
    c = cases[i]
    name = c["name"]
    cleared = set(as_list(c["cleared"]))
    authored = set(as_list(c["authored"]))
    cleared_set = lua.table()
    for x in cleared:
        cleared_set[x] = True
    authored_set = lua.table()
    for x in authored:
        authored_set[x] = True

    result = Overworld.resolveProgress(c["overworld"], cleared_set, authored_set)
    got_cleared = as_set(result["clearedNodeIds"])
    got_unlocked = as_set(result["unlockedNodeIds"])
    expect_cleared = as_list(c["expectCleared"])
    expect_unlocked = as_list(c["expectUnlocked"])
    if got_cleared != expect_cleared:
        failures.append(f"{name}: cleared {got_cleared} != {expect_cleared}")
    if got_unlocked != expect_unlocked:
        failures.append(f"{name}: unlocked {got_unlocked} != {expect_unlocked}")

    edges = c["overworld"]["connections"] if c["overworld"] is not None else None
    expect_edges = [c["expectEdges"][j] for j in range(1, len(c["expectEdges"]) + 1)] if c["expectEdges"] is not None else []
    if edges is not None:
        for j in range(1, len(edges) + 1):
            got = Overworld.edgeIsOpen(edges[j], result["clearedNodeIds"])
            if bool(got) != bool(expect_edges[j - 1]):
                failures.append(f"{name}: edge {j} open {bool(got)} != {bool(expect_edges[j - 1])}")
    count += 1

if failures:
    print("lua-overworld-rules: FAILED")
    for f in failures:
        print("  " + f)
    sys.exit(1)
print(f"lua-overworld-rules: all {count} graphs match the HTML rules")
