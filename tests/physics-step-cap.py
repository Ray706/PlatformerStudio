#!/usr/bin/env python3
"""Guard shared substep count and the 100-step cap without tuning any gameplay constants."""
import json,math,os,subprocess,sys,tempfile
from lupa import LuaRuntime
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS=r"""
import {compileTemplate} from './tests/state-fixtures/runner.mjs';
import {buildLuaPhysics} from './export/lua-world.js';
import {writeFileSync} from 'node:fs';
const P=await compileTemplate('export/templates/physics-core.js.tpl','PhysicsCore');
const cases=[{vx:0,vy:0},{vx:960,vy:0},{vx:6000000,vy:8000000},{vx:-6000000,vy:-8000000}];
const rows=cases.map(c=>{
 let queries=0;const e={x:0,y:0,w:32,h:32,...c};
 P.update(e,{},1/60,32,()=>{queries++;return null;});
 return {...c,x:e.x,y:e.y,queries};
});
writeFileSync(process.env.OUT+'/physics.lua',buildLuaPhysics());
console.log(JSON.stringify(rows));
"""
LUA=r"""
package.path=OUT..'/?.lua;'..package.path
local P=require('physics')
return function(vx,vy)
 local queries=0
 local e={x=0,y=0,w=32,h=32,vx=vx,vy=vy}
 P.update(e,{tileSize=32,getTileFlags=function()queries=queries+1;return nil end},1/60)
 return e.x,e.y,queries
end
"""
def main():
 with tempfile.TemporaryDirectory() as out:
  js=subprocess.run(['node','--input-type=module','-e',JS],cwd=ROOT,env=dict(os.environ,OUT=out),capture_output=True,text=True,check=True)
  rows=json.loads(js.stdout)
  rt=LuaRuntime(unpack_returned_tuples=True);rt.globals().OUT=out;run=rt.execute(LUA)
  for row in rows:
   x,y,q=run(row['vx'],row['vy'])
   steps=min(100,max(1,math.ceil(math.hypot(row['vx'],row['vy'])/60/16)))
   want=steps*(6 if row['vx'] else 3)
   assert q==row['queries']==want,(q,row,want)
   assert abs(x-row['x'])<1e-6 and abs(y-row['y'])<1e-6
   assert abs(x-row['vx']/60)<1e-6 and abs(y-row['vy']/60)<1e-6
 print('physics-step-cap: 4 JS/Lua cases, analytic displacement and query counts match (100-step cap)')
if __name__=='__main__':main()
