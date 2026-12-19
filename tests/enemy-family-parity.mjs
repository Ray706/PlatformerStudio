import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {familyEngine} from './enemy-family-engine.mjs';
import {luaFiles} from './state-fixtures/runner.mjs';
import {minifyLua} from '../export/lua-utils.js';
const exported = text => process.env.LUA_TEST_MINIFY ? minifyLua(text) : text;
import {FAMILY_ENEMY_ROWS,ENEMY_SOLID_SUBTYPES} from '../export/lua-enemy-families.js';
import assert from 'node:assert/strict';
import {ENEMY_DEFAULT_DROPS} from '../export/lua-enemy-lifecycle.js';
const {cases}=JSON.parse(await readFile('tests/enemy-family-fixtures/interactions.json','utf8'));
const fx={id:'family-interactions',map:{tileSize:32,tiles:Array(16).fill('.'.repeat(32))},entities:[]};
const obstacle=new Set(['track_saw','pop_up_spikes','lava_fireball']);
for(const subtype of new Set(cases.map(c=>c.subtype))) fx.entities.push({id:subtype,type:obstacle.has(subtype)?'obstacle':'enemy',subtype,x:8,y:6,props:{pattern:'static'}});
fx.entities.push({id:'spawn',type:'spawnpoint',subtype:'player_stomper',x:1,y:1});
// Independent source drift guards: sheet defaults and all static entity-solid predicates.
const rules=await readFile('export/templates/engine-rules.js.tpl','utf8');
for(const [sub,row] of Object.entries(FAMILY_ENEMY_ROWS)) for(const [key,value] of Object.entries(row)) {
  const line=rules.split('\n').find(l=>l.trim().startsWith(sub+':'));
  assert.ok(line?.includes(key+": '"+value+"'"),sub+' '+key+' drift');
}
const dropText=rules.split('const INTERACTION_DEFAULT_DROPS = {')[1].split('};')[0];
assert.deepEqual(Object.fromEntries([...dropText.matchAll(/'([^']+)': '([^']+)'/g)].map(m=>[m[1],m[2]])),ENEMY_DEFAULT_DROPS);
const solidText=rules.split('const SOLID_ENTITY_BLOCK_SUBTYPES = new Set([')[1].split(']);')[0];
assert.deepEqual([...solidText.matchAll(/'([^']+)'/g)].map(m=>m[1]).sort(),[...ENEMY_SOLID_SUBTYPES].sort());
export function place(c,e,p){
  Object.assign(e,{x:256,y:160,w:32,h:e._segments?96:32,vx:0,vy:0,alive:true,state:'idle',_stunned:!!c.stunned});
  Object.assign(p,{x:e.x+4,y:e.y+e.h/2-14.4,vx:0,vy:0,starTime:c.star?5:0,invincible:0,state:'idle'});
  if(c.pose==='above'){p.x=e.x+3;p.y=e.y-p.h*.75;p.vy=100;}
  if(c.pose==='front'){e.vx=60;p.x=e.x+20;}
  if(c.pose==='back'){e.vx=60;p.x=e.x-12;}
  if(c.pose==='outside')p.x=e.x+33;
  if(c.pose==='edge')p.x=e.x-p.w+1;
  if(c.kind==='attack'){
    p.x=e.x+e.w-4;p.y=e.y+e.h/2+4-p.h;
    if(c.key==='power_stomp'||c.key==='stomp_above'){p.x=e.x+2;p.y=e.y-p.h+4;}
    if(c.key==='charged_blast_below'){p.x=e.x+2;p.y=e.y+e.h+2;}
    if(c.key==='stomp_collateral'){p.x=e.x-32;p.y=e.y+4;}
  }
}
export function snapshot(e,p,engine){return {score:engine.score,drops:engine.items.length,x:e.x,y:e.y,h:e.h,state:e.state,alive:!!e.alive,stunned:!!e._stunned,hits:e._hits||0,angry:e._angryTimer||0,pvx:p.vx,pvy:p.vy,invincible:p.invincible};}
const rows=[];
for(const c of cases){
  const engine=familyEngine({...fx,rules:c.rules}), e=engine.enemies.find(e=>e.subtype===c.subtype),p=engine.player;
  engine.enemies=[e];engine.obstacles=[];
  place(c,e,p);
  const seq=[];
  for(let i=0;i<(c.repeats||1);i++){
    if(c.kind==='contact')engine.checkPlayerEnemyCollisions();
    else if(c.key==='star'){p.starTime=5;engine.checkPlayerEnemyCollisions();}
    else if(c.key==='bump_block')engine.applySideVerdict(e,c.key);
    else if(c.key==='stomp_collateral')engine.stomperCollateral(p);
    else engine.stomperAttack(p,c.key==='power_stomp'?'down':['stomp_above','spin_jump','charged_blast_below'].includes(c.key)?'up':'left',
      c.key==='power_stomp'?'stomp':['stomp_above','charged_blast_below'].includes(c.key)?'spin_jump':c.key);
    seq.push(snapshot(e,p,engine));
  }
  rows.push({id:c.id,seq});
}
// Analytic anchors, separate from parity (never derive expectations from generated Lua).
const got=id=>rows.find(r=>r.id===id).seq[0];
assert.equal(got('slime_block-above-normal').alive,true);
assert.equal(got('slime_block-above-normal').pvy,-250);
assert.equal(got('spiny-above-normal').invincible,1.2);
assert.equal(got('kenney16_hill_poker-spin-normal').alive,true);
assert.equal(got('kenney16_blocker-stomp_above-normal').stunned,true);
assert.equal(got('slime_normal-edge-normal').invincible,0);
assert.equal(got('kenney16_blocker-spin-star').alive,false);
if(process.argv[2]){
  await mkdir(process.argv[2],{recursive:true});
  const groups = new Map();
  for(const c of cases){const key=JSON.stringify(c.rules||{});if(!groups.has(key))groups.set(key,groups.size);c.group=groups.get(key);}
  for(const [rules,group] of groups){
    const dir=process.argv[2]+'/'+group; await mkdir(dir,{recursive:true});
    for(const [name,text] of Object.entries(luaFiles({...fx,rules:JSON.parse(rules)}))) await writeFile(dir+'/'+name,exported(text));
  }
  await writeFile(process.argv[2]+'/cases.json',JSON.stringify(cases));
}
console.log(JSON.stringify({rows}));
