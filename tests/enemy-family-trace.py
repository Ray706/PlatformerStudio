#!/usr/bin/env python3
"""PR61.4 end-to-end family ticks: position, state and actual player damage against JS each frame."""
import glob,json,os,subprocess,sys,tempfile
from importlib import import_module
LuaRuntime=import_module('lupa.'+os.environ.get('LUA_TEST_RUNTIME','lua55')).LuaRuntime
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LUA=r"""
package.path=OUT..'/?.lua;'..package.path
local E=require('entities')
return function(frames, probes, roll, initial, observers, flags, actorStates)
 E.load();E.slimeRoll=roll
 local p=E.getPlayer()
 local e
 for _,b in ipairs(E.getEntities()) do if b.id=='subject' then e=b end end
 for k,v in pairs(initial) do e[k]=v end
 for k,v in pairs(flags) do E.flags[k]=v end
 for _,b in ipairs(E.getEntities()) do for k,v in pairs(actorStates[b.id] or {}) do b[k]=v end end
 local rows={}
 for frame=1,frames do
  p.x=-10000;p.y=-10000;p.vx=0;p.vy=0;p.starTime=0;p.invincible=0;p.state='idle'
  for _,observer in ipairs(observers) do if observer.frame<=frame then p.x=observer.x;p.y=observer.y end end
  if e.alive then E.updateEnemy(e,1/60,p,nil) end
  local probe=probes[frame]
  if probe and probe.pose~='far' then
   p.x=e.x+4;p.y=e.y+e.h/2-p.h/2
   if probe.pose=='above' then p.x=e.x+3;p.y=e.y-p.h*.75;p.vy=100 end
   p.starTime=probe.star and 5 or 0
  end
  E.familyContact(e,p,nil)
  rows[frame]={x=e.x,y=e.y,w=e.w,h=e.h,vx=e.vx or 0,vy=e.vy or 0,grounded=e.grounded or false,alive=e.alive or false,state=e.state,
   rotation=e.rotation or 0,direction=e.direction,face=e._face or '',hits=e._hits or 0,stunned=e._stunned or false,angry=e._angryTimer or 0,
   dying=e._dying or false,deathTimer=e._deathTimer or 0,drops=0,
   pvx=p.vx,pvy=p.vy,damage=p.invincible>0}
  for _,b in ipairs(E.getEntities()) do if b.isEnemyDrop then rows[frame].drops=rows[frame].drops+1 end end
 end
 return rows
end
"""
def main():
 paths=sorted(glob.glob(ROOT+'/tests/enemy-family-fixtures/*.json'))
 paths=[p for p in paths if not p.endswith('interactions.json')]
 if len(sys.argv)>1:paths=sys.argv[1:]
 failures=0
 with tempfile.TemporaryDirectory() as tmp:
  for path in paths:
   with open(path)as f:fx=json.load(f)
   out=tmp+'/'+fx['id'];os.mkdir(out)
   js=subprocess.run(['node','tests/enemy-family-trace.mjs',path,out],cwd=ROOT,capture_output=True,text=True,check=True)
   expected=json.loads(js.stdout)['rows']
   rt=LuaRuntime(unpack_returned_tuples=True);rt.globals().OUT=out
   rt.execute('love={keyboard={isDown=function()return false end},graphics=setmetatable({},{__index=function()return function()end end})}')
   probes=rt.table_from({p['frame']:rt.table_from(p) for p in fx.get('probes',[])})
   actual=rt.execute(LUA)(fx['frames'],probes,fx.get('slimeRoll',.5),rt.table_from(fx.get('initial',{})),rt.table_from([rt.table_from(o) for o in fx.get('observers',[])]),rt.table_from(fx.get('flags',{})),rt.table_from({k:rt.table_from(v) for k,v in fx.get('actorStates',{}).items()}))
   problems=[]
   for i,row in enumerate(expected):
    for k,want in row.items():
     got=actual[i+1][k]
     ok=abs(want-got)<.002 if isinstance(want,(float,int)) and not isinstance(want,bool) else want==got
     if not ok:problems.append(f'frame {i+1} {k}: JS={want!r} Lua={got!r}')
   for ex in fx.get('expect',[]):
    for key,want in ex.items():
     if key=='frame':continue
     got=expected[ex['frame']-1][key]
     ok=abs(got-want)<.002 if isinstance(want,(float,int)) and not isinstance(want,bool) else want==got
     if not ok:problems.append(f"analytic anchor frame {ex['frame']} {key}: JS={got!r}, expected={want!r}")
   if problems:
    failures+=1;print('FAIL '+fx['id']);print('\n'.join(problems[:8]))
   else:print(f"PASS {fx['id']}: {len(expected)} frames, position/state/contact damage")
 print(f'enemy-family-trace: {len(paths)} fixtures, {failures} failing')
 return bool(failures)
if __name__=='__main__':sys.exit(main())
