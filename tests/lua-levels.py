#!/usr/bin/env python3
# Multi-level Lua data: runs tests/lua-levels.mjs to write levels.lua, then loads it under Lua 5.5 (lupa)
# and checks Levels.get / exists / order / start id, the layer and entity data, and escaped ids.
# Run: uv run --no-project --with lupa python tests/lua-levels.py
import os, subprocess, sys, tempfile
from lupa import LuaRuntime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = tempfile.mkdtemp(prefix='lua-levels-')
subprocess.run(['node', 'tests/lua-levels.mjs', out], cwd=ROOT, check=True)

lua = LuaRuntime(unpack_returned_tuples=True)
lua.execute("package.path = '" + out.replace(chr(92), '/') + "/?.lua;' .. package.path")
Levels = lua.eval("(require('levels'))")  # parentheses: Lua 5.5 require returns two values

def check(cond, label):
    if not cond:
        print('FAIL ' + label)
        sys.exit(1)
    print('PASS ' + label)

check(Levels.startId == 'lvl-b', 'start id is the enabled start level')
order = [Levels.order[i + 1] for i in range(len(Levels.order))]
check(order == ['lvl-a', 'lvl-b', 'end'], 'order keeps project order')
check(Levels.exists('lvl-a') and Levels.exists('end'), 'exists is true for every project level')
check(not Levels.exists('missing'), 'exists is false for an unknown id')
check(Levels.get('missing') is None, 'get returns nil for an unknown id')

b = Levels.get('lvl-b')
check(b.name == 'Second "quoted"', 'name keeps its quotes')
check(b.index == 2 and b.width == 2 and b.height == 2, 'index and size')
check(b.widthPx == 32 and b.heightPx == 32, 'pixel size uses tileSize 16')
check(abs(b.bgColor[1] - 1.0) < 1e-9 and abs(b.bgColor[2]) < 1e-9, 'level bgColor overrides the project one')
check(b.levelMusicId == 'music-1' and b.cutsceneRecordingId == 'rec-1', 'music and cutscene ids')
check(b.layers[1].data[2][1] == 3 and b.layers[1].type == 'tile', 'layer data is per level')
check(b.layers[1].opacity == 1 and b.layers[1].scrollSpeedX == 1, 'layer defaults match buildLuaMap')
check(b.entities[1].id == 'e1' and b.entities[1].subtype == 'goal_flag', 'entities are per level')
check(b.narrativeNodes[1].id == 'n1', 'narrative nodes are per level')

a = Levels.get('lvl-a')
check(abs(a.bgColor[3] - 0.99) < 1e-9 and a.bgColor[1] == 0, 'level without bgColor falls back to the project colour (#008EFD)')
check(a.layers[1].data[3][4] == 1, 'first level keeps its own layers')
check(Levels.get('end').width == 4 and Levels.get('end').height == 3, 'missing size falls back to the project size')

print('lua-levels: all checks passed')
