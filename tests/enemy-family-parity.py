#!/usr/bin/env python3
"""PR61.4: actual JS collision/attack methods versus generated Lua, not table-only expectations."""
import json, os, subprocess, sys, tempfile
from importlib import import_module
LuaRuntime=import_module('lupa.'+os.environ.get('LUA_TEST_RUNTIME','lua55')).LuaRuntime
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LUA=r"""
package.path=OUT..'/?.lua;'..package.path
local E=require('entities')
return function(c)
  E.load()
  local p=E.getPlayer()
  local e
  for _,b in ipairs(E.getEntities()) do if b.subtype==c.subtype then e=b end end
  e.x=256;e.y=160;e.w=32;e.h=e._segments and 96 or 32;e.vx=0;e.vy=0;e.alive=true;e.state='idle';e._stunned=c.stunned or false
  p.x=e.x+4;p.y=e.y+e.h/2-14.4;p.vx=0;p.vy=0;p.starTime=c.star and 5 or 0;p.invincible=0;p.state='idle'
  if c.pose=='above' then p.x=e.x+3;p.y=e.y-p.h*.75;p.vy=100 end
  if c.pose=='front' then e.vx=60;p.x=e.x+20 end
  if c.pose=='back' then e.vx=60;p.x=e.x-12 end
  if c.pose=='outside' then p.x=e.x+33 end
  if c.pose=='edge' then p.x=e.x-p.w+1 end
  if c.kind=='attack' then
    p.x=e.x+e.w-4;p.y=e.y+e.h/2+4-p.h
    if c.key=='power_stomp' or c.key=='stomp_above' then p.x=e.x+2;p.y=e.y-p.h+4 end
    if c.key=='charged_blast_below' then p.x=e.x+2;p.y=e.y+e.h+2 end
    if c.key=='stomp_collateral' then p.x=e.x-32;p.y=e.y+4 end
  end
  -- Isolate the case's enemy, as on JS's runtime list; other placed actors are inactive.
  for _,b in ipairs(E.getEntities()) do if b~=e then b.alive=false end end
  local seq={}
  for i=1,(c.repeats or 1) do
    if c.kind=='contact' then E.familyContact(e,p,nil)
    elseif c.key=='star' then p.starTime=5;E.familyContact(e,p,nil)
    elseif c.key=='bump_block' then E.applySideVerdict(e,c.key,nil)
    elseif c.key=='stomp_collateral' then E.stomperCollateral(p,nil)
    else
      local dir=c.key=='power_stomp' and 'down' or (c.key=='stomp_above' or c.key=='spin_jump' or c.key=='charged_blast_below') and 'up' or 'left'
      local attack=c.key=='power_stomp' and 'stomp' or (c.key=='stomp_above' or c.key=='charged_blast_below') and 'spin_jump' or c.key
      E.stomperAttack(p,dir,attack,nil)
    end
    local drops=0
    for _,b in ipairs(E.getEntities()) do if b.isEnemyDrop then drops=drops+1 end end
    seq[i]={score=E.scoreDelta,drops=drops,x=e.x,y=e.y,h=e.h,state=e.state,alive=e.alive,stunned=e._stunned or false,hits=e._hits or 0,angry=e._angryTimer or 0,pvx=p.vx,pvy=p.vy,invincible=p.invincible}
  end
  return seq
end
"""
def main():
    failures=[]
    with tempfile.TemporaryDirectory() as out:
        js=subprocess.run(['node','tests/enemy-family-parity.mjs',out],cwd=ROOT,capture_output=True,text=True,check=True)
        rows=json.loads(js.stdout)['rows']
        with open(out+'/cases.json') as f: cases=json.load(f)
        runtimes={}
        for c,expected in zip(cases,rows):
            g=c['group']
            if g not in runtimes:
                rt=LuaRuntime(unpack_returned_tuples=True)
                rt.globals().OUT=out+'/'+str(g)
                rt.execute('love={keyboard={isDown=function() return false end},graphics=setmetatable({},{__index=function() return function() end end})}')
                runtimes[g]=(rt,rt.execute(LUA))
            rt,run=runtimes[g]
            actual=run(rt.table_from(c))
            for i,row in enumerate(expected['seq']):
                for k,want in row.items():
                    got=actual[i+1][k]
                    ok=abs(got-want)<0.002 if isinstance(want,(float,int)) and not isinstance(want,bool) else got==want
                    if not ok: failures.append(f"{c['id']} hit {i+1} {k}: JS={want!r} Lua={got!r}")
        for f in failures[:30]: print('FAIL '+f)
        print(f'enemy-family-parity: {len(cases)} scenarios, {len(failures)} mismatches')
    return bool(failures)
if __name__=='__main__': sys.exit(main())
