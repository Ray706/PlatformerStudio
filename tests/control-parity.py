#!/usr/bin/env python3
"""PR61.5: real HTML control traces versus the production Lua dispatch (Lua 5.5 / LuaJIT)."""
import json, os, subprocess, sys, tempfile
from importlib import import_module
LuaRuntime = import_module('lupa.' + os.environ.get('LUA_TEST_RUNTIME', 'lua55')).LuaRuntime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUN = r"""
package.path = OUT .. '/?.lua;' .. package.path
local E = require('entities')
return function()
  local traces = {}
  for _, c in ipairs(require('cases')) do
    local Map = require('map')
    Map.tileSize = c.tileSize
    E.load()
    E.buildLevel(c.entities)
    local p = E.getPlayer()
    p.x=c.tileSize*2;p.y=c.tileSize*2;p.w=c.tileSize*.8;p.h=c.tileSize*.9;p.vx=10;p.vy=20;p.grounded=true
    local rows = {}
    for _,step in ipairs(c.steps) do
      local action = step
      p.x = c.tileSize*2
      if type(step)=='table' then action=step.action;p.x=step.x*c.tileSize end
      local sounds = {}
      E.updateLeversAndSwitches(p, action, {play=function(id) sounds[#sounds+1]=id end})
      local controls = {}
      for _,e in ipairs(E.getEntities()) do
        controls[#controls+1]={tile=e.tileId or '',position=e.props.position or '',pressed=e.props.pressed or false,direction=e.props.conveyorDirection or ''}
      end
      local flags = {}
      for k,v in pairs(E.flags) do flags[k]=v end
      rows[#rows+1]={controls=controls,flags=flags,locked=E._interactionLock or false,sounds=sounds,
        rotation=E.rotationTransition and E.rotationTransition.to or 0,duration=E.rotationTransition and E.rotationTransition.duration or 0,
        vx=p.vx,vy=p.vy,grounded=p.grounded}
    end
    traces[#traces+1]=rows
  end
  return traces
end
"""
def matches(want, got, path=''):
    if isinstance(want, dict):
        if set(want) != set(got.keys()): return path + ': keys differ'
        for key, value in want.items():
            problem = matches(value, got[key], path + '.' + key)
            if problem: return problem
    elif isinstance(want, list):
        if len(want) != len(got): return path + ': lengths differ'
        for i, value in enumerate(want):
            problem = matches(value, got[i+1], path + '[' + str(i) + ']')
            if problem: return problem
    elif isinstance(want, (float, int)) and not isinstance(want, bool):
        if not isinstance(got, (float, int)) or abs(want-got)>1e-8: return f'{path}: HTML={want!r} Lua={got!r}'
    elif want != got: return f'{path}: HTML={want!r} Lua={got!r}'
    return None

def main():
    with tempfile.TemporaryDirectory(prefix='control-parity-') as out:
        result = subprocess.run(['node','tests/control-parity.mjs',out],cwd=ROOT,capture_output=True,text=True,check=True)
        print(result.stdout.strip())
        with open(out+'/expected.json') as f: expected=json.load(f)
        lua=LuaRuntime(unpack_returned_tuples=True)
        lua.globals().OUT=out
        actual=lua.execute(RUN)()
        problems=[]
        for i, trace in enumerate(expected):
            problem=matches(trace,actual[i+1],f'case {i}')
            if problem: problems.append(problem)
        for problem in problems: print('FAIL '+problem)
        print(f'control-parity: {len(expected)} scenarios, {len(problems)} mismatches')
        return bool(problems)
if __name__=='__main__': sys.exit(main())
