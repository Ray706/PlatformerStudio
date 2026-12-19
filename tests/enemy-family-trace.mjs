import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {familyEngine} from './enemy-family-engine.mjs';
import {luaFiles} from './state-fixtures/runner.mjs';
import {minifyLua} from '../export/lua-utils.js';
const exported = text => process.env.LUA_TEST_MINIFY ? minifyLua(text) : text;
const fx=JSON.parse(await readFile(process.argv[2],'utf8'));
const engine=familyEngine(fx),dt=1/60;
const e=engine.enemies[0],p=engine.player;
Object.assign(e,fx.initial||{});
Object.assign(engine.flags,fx.flags||{});
for(const b of [...engine.enemies,...engine.obstacles])Object.assign(b,fx.actorStates?.[b.id]||{});
const rows=[],random=Math.random;
Math.random=()=>fx.slimeRoll??.5;
try{
 for(let frame=1;frame<=fx.frames;frame++){
  Object.assign(p,{x:-10000,y:-10000,vx:0,vy:0,starTime:0,invincible:0,state:'idle'});
  for(const observer of fx.observers||[])if(observer.frame<=frame)Object.assign(p,{x:observer.x,y:observer.y});
  // A probe samples a real contact after this frame's movement, not before it.
  engine.updateEnemies(dt);
  const probe=fx.probes?.find(pr=>pr.frame===frame);
  if(probe && probe.pose!=='far'){
   p.x=e.x+4;p.y=e.y+e.h/2-p.h/2;
   if(probe.pose==='above'){p.x=e.x+3;p.y=e.y-p.h*.75;p.vy=100;}
   p.starTime=probe.star?5:0;
  }
  engine.checkPlayerEnemyCollisions();
  rows.push({x:e.x,y:e.y,w:e.w,h:e.h,vx:e.vx||0,vy:e.vy||0,grounded:!!e.grounded,alive:!!e.alive,state:e.state,
   rotation:e.rotation||0,direction:e.direction,face:e._face||'',hits:e._hits||0,stunned:!!e._stunned,angry:e._angryTimer||0,
   dying:!!e._dying,deathTimer:e._deathTimer||0,drops:engine.items.length,
   pvx:p.vx,pvy:p.vy,damage:p.invincible>0});
 }
}finally{Math.random=random;}
if(process.argv[3]){
 await mkdir(process.argv[3],{recursive:true});
 for(const [name,text] of Object.entries(luaFiles(fx)))await writeFile(process.argv[3]+'/'+name,exported(text));
}
console.log(JSON.stringify({rows}));
