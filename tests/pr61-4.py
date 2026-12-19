#!/usr/bin/env python3
"""Repeatable PR61.4 gate. Run: uv run --no-project --with lupa python tests/pr61-4.py"""
import os,shutil,subprocess,sys,tempfile
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PYTHON=['physics-step-cap','enemy-family-parity','enemy-family-trace','segmented-draw-parity','star-parity',
 'blocker-stun-parity','blocker-parity','poker-parity','jumper-parity','walker-parity','patrol-parity','hazard-parity',
 'lua-spiny-contact','lua-stomper-modes','lua-stomper-solids','lua-html-stomper-parity','lua-anim-frame-parity',
 'control-parity','control-bomb-parity','state-fixtures','lua-levers','lua-level-rotation','lua-level-switch','lua-levels',
 'bomb-blast-parity','bomb-input-parity','mouse-bomb-parity']
NODE=['state-fixtures','export-subtype-support','lua-levels','lua-level-switch','lua-player-config','lua-k16-liquids','export-limitations','task-ledger']
def main():
 failed=[]
 temp=tempfile.TemporaryDirectory()
 jobs=[([sys.executable,'tests/'+n+'.py'],None) for n in PYTHON]+[(['node','tests/'+n+'.mjs'],None) for n in NODE]
 jobs += [(['node','tests/lua-overworld-rules.mjs',temp.name],None),([sys.executable,'tests/lua-overworld-rules.py',temp.name],None)]
 jobs += [([sys.executable,'tests/'+n+'.py'],'luajit21') for n in ['enemy-family-parity','enemy-family-trace','segmented-draw-parity','control-parity','control-bomb-parity']]
 try:
  for cmd,runtime in jobs:
   env=dict(os.environ)
   if runtime:env.update(LUA_TEST_RUNTIME=runtime,LUA_TEST_MINIFY='1')
   p=subprocess.run(cmd,cwd=ROOT,text=True,capture_output=True,env=env)
   print(('PASS ' if p.returncode==0 else 'FAIL ')+' '.join(cmd[1:])+(' [LuaJIT, minified export]' if runtime else ''),flush=True)
   if p.returncode:
    failed.append(cmd[-1]);print(p.stdout);print(p.stderr)
   else:
    lines=p.stdout.strip().splitlines()
    if lines:print('  '+lines[-1],flush=True)
 finally:
  shutil.rmtree(ROOT+'/tests/__pycache__',ignore_errors=True)
  temp.cleanup()
 print(f'PR61.4 regression gate: {len(jobs)} suites, {len(failed)} failures')
 return bool(failed)
if __name__=='__main__':sys.exit(main())
