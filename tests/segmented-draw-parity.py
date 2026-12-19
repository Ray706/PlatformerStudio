#!/usr/bin/env python3
import json,os,subprocess,sys,tempfile
from importlib import import_module
LuaRuntime=import_module('lupa.'+os.environ.get('LUA_TEST_RUNTIME','lua55')).LuaRuntime
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LUA=r"""
package.path=OUT..'/?.lua;'..package.path
local calls={}
love={graphics=setmetatable({
 stencil=function(fn)fn()end,
 rectangle=function(_,x,y,w,h) calls[#calls+1]={kind='clip',x=x,y=y,w=w,h=h} end
},{__index=function()return function()end end})}
local E=require('entities')
local Map=require('map')
Map.drawTile=function(tile,x,y,w,h)calls[#calls+1]={kind=tile,x=x,y=y,w=w,h=h}end
return function(e)calls={};E.drawSegmentedEnemy(e);return calls end
"""
def convert(rt,v):
 if isinstance(v,dict):return rt.table_from({k:convert(rt,x) for k,x in v.items()})
 if isinstance(v,list):return rt.table_from([convert(rt,x) for x in v])
 return v
def main():
 failures=[]
 with tempfile.TemporaryDirectory() as out:
  js=subprocess.run(['node','tests/segmented-draw-parity.mjs',out],cwd=ROOT,capture_output=True,text=True,check=True)
  cases=json.loads(js.stdout)['cases']
  rt=LuaRuntime();rt.globals().OUT=out;run=rt.execute(LUA)
  for i,c in enumerate(cases):
   calls=run(convert(rt,c['e']))
   if len(calls)!=len(c['calls']):failures.append(f'pose {i}: count JS={len(c["calls"])} Lua={len(calls)}');continue
   for j,want in enumerate(c['calls']):
    for k,v in want.items():
     got=calls[j+1][k]
     if (abs(got-v)>1e-8 if isinstance(v,(float,int)) else got!=v):failures.append(f'pose {i} draw {j} {k}: JS={v} Lua={got}')
  for f in failures[:10]:print('FAIL '+f)
  print(f'segmented-draw-parity: {len(cases)} poses, {len(failures)} mismatches')
 return bool(failures)
if __name__=='__main__':sys.exit(main())
