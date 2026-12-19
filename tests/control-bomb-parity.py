#!/usr/bin/env python3
"""PR61.5: combined control and blast fixture, actual runtime stages, actors pinned at spawn."""
import importlib.util, json, os, subprocess, sys, tempfile
sys.dont_write_bytecode = True
from importlib import import_module
LuaRuntime=import_module('lupa.'+os.environ.get('LUA_TEST_RUNTIME','lua55')).LuaRuntime
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec=importlib.util.spec_from_file_location('control_parity',os.path.join(ROOT,'tests','control-parity.py'))
helper=importlib.util.module_from_spec(spec);spec.loader.exec_module(helper)
RUN=r"""
package.path=OUT..'/?.lua;'..package.path
local E=require('entities')
return function()
  local traces={}
  for _,c in ipairs(require('cases')) do
    local Map=require('map');Map.tileSize=c.tileSize
    E.load();E.buildLevel(c.entities)
    local p=E.getPlayer();p.x=c.player.x*c.tileSize;p.y=c.player.y*c.tileSize;p.w=c.tileSize*.8;p.h=c.tileSize*.9;p.invincible=c.invincible or 0
    for i,e in ipairs(E.getEntities()) do e._unbreakable=c.entities[i]._unbreakable;e._dying=c.entities[i]._dying end
    -- No inventory consumption or placement timing is tested here; player bomb input has its own suite.
    E.bombSounds.explodeSoundId=c.bomb.explodeSoundId
    E.placeBomb(c.bomb.x*c.tileSize,c.bomb.y*c.tileSize)
    local bombs=E.getBombs();bombs[#bombs].timer=c.bomb.timer
    local trace={}
    for _,action in ipairs({true,true,false,true,false,true}) do
      local sounds={};local audio={play=function(id)sounds[#sounds+1]=id end}
      E.updateLeversAndSwitches(p,action,audio)
      E.updateBombs(1/60,p,audio)
      local controls,alive,drops={},{},{}
      for _,e in ipairs(E.getEntities()) do
        if e.type=='obstacle' then controls[#controls+1]={tile=e.tileId or '',position=e.props.position or '',pressed=e.props.pressed and true or false,destroyed=e.destroyed and true or false,alive=e.alive and true or false} end
        if e.type=='enemy' then alive[#alive+1]=e.alive and true or false end
        if e.type=='item' then drops[#drops+1]={subtype=e.subtype,x=e.x,y=e.y,vx=e.vx or 0,vy=e.vy or 0,tile=e.tileId or '',exiting=e.isExitingBlock and true or false} end
      end
      local flags={};for k,v in pairs(E.flags) do flags[k]=v end
      trace[#trace+1]={controls=controls,flags=flags,bombs=#E.getBombs(),hit=p._bombHit and true or false,alive=alive,drops=drops,sounds=sounds,shake=E.getShake()}
    end
    traces[#traces+1]=trace
  end
  return traces
end
"""
def main():
    with tempfile.TemporaryDirectory(prefix='control-bomb-') as out:
        res=subprocess.run(['node','tests/control-bomb-parity.mjs',out],cwd=ROOT,capture_output=True,text=True,check=True)
        print(res.stdout.strip())
        with open(out+'/expected.json') as f:expected=json.load(f)
        lua=LuaRuntime(unpack_returned_tuples=True);lua.globals().OUT=out
        actual=lua.execute(RUN)();problems=[]
        for i,trace in enumerate(expected):
            p=helper.matches(trace,actual[i+1],f'case {i}')
            if p:problems.append(p)
        # Runtime level/restart boundary: a live bomb, blast shake and interaction lock must not leak.
        lua.execute("local E=require('entities'); E.placeBomb(0,0); E.rotateLevelFromTrigger({props={}},E.getPlayer()); E.buildLevel({})")
        if lua.eval("#require('entities').getBombs()")!=0:problems.append('buildLevel did not clear live bombs')
        if lua.eval("require('entities').getShake()")!=0:problems.append('buildLevel did not clear camera shake')
        if lua.eval("require('entities')._interactionLock"):problems.append('buildLevel did not clear interaction lock')
        for p in problems:print('FAIL '+p)
        print(f'control-bomb-parity: {len(expected)} scenarios, {len(problems)} mismatches')
        return bool(problems)
if __name__=='__main__':sys.exit(main())
