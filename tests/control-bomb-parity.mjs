// PR61.5 combined component fixture: real control dispatch, switch-block update and bomb blast.
// Actors are stationary: this checks interaction/blast outcomes, not their movement or render particles.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compileTemplate } from './state-fixtures/runner.mjs';
import { buildLuaEntities } from '../export/lua-entities.js';
import { buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { luaTableFromJson, minifyLua } from '../export/lua-utils.js';

const PhysicsCore = await compileTemplate('export/templates/physics-core.js.tpl','PhysicsCore');
const Engine = await compileTemplate('export/templates/engine.js.tpl','Engine',['PhysicsCore'],[PhysicsCore]);
const DT = 1/60;
const entity = (id,type,subtype,x,y,tileId,props={}) => ({id,type,subtype,x,y,tileId,props});
const rules = {contents:{brown_crate:'heart','variant-special':'coin_gold','no-loot':'__none__'},drops:{goomba:'coin_silver'}};
const combined = [
  entity('lever','obstacle','custom_lever',2,2,'centre',{isCustom:true,tileIdLeft:'left',tileIdRight:'right',behavior:'conveyor',targetConveyorId:'belt',targetFlag:'opened'}),
  entity('switch','obstacle','custom_switch',2,2,'ready',{isCustom:true,tileIdReady:'ready',tileIdPressed:'pressed',color:'red'}),
  entity('belt','obstacle','conveyor',8,6,'belt'),
  entity('block','obstacle','switch_block_red',7,6,'block_red'),
  entity('victim','enemy','goomba',3,2,'enemy',{drop:'coin_gold',defeatedSoundId:'defeat-custom'}),
  entity('brick','obstacle','grey_brick_block',3,2,'brick',{breakSoundId:'break-custom'})
];
const cases = [];
const add = (id, extra={}) => cases.push({id,tileSize:32,entities:structuredClone(combined),player:{x:2,y:2},bomb:{x:2.25,y:2.25,timer:DT*2},...extra});
for (const tileSize of [16,32,64]) add('combined-control-blast-'+tileSize,{tileSize});
add('body-edge-is-not-damage',{player:{x:4.15,y:2}});
add('vertical-edge-is-not-damage',{player:{x:2,y:4.15}});
add('invincible-player',{invincible:1});
add('custom-explosion-sound',{bomb:{x:2.25,y:2.25,timer:DT*2,explodeSoundId:'authored-boom'}});
add('empty-explosion-sound',{bomb:{x:2.25,y:2.25,timer:DT*2,explodeSoundId:''}});
for (const [name,props,tile] of [
  ['props-content',{contents:'1up'},'crate'],['sheet-content',{},'crate'],
  ['variant-wins',{},'variant-special'],['sheet-none',{},'no-loot'],
  ['unbreakable',{_unbreakable:true},'crate'],['empty-sound-falls-back',{breakSoundId:''},'crate']
]) {
  const e=entity('crate','obstacle','brown_crate',3,2,tile,props);
  if (props._unbreakable) {e._unbreakable=true;delete props._unbreakable;}
  add('crate-'+name,{entities:[e]});
}
for (const tile of ['grey-block','grey-framed-block','tan-block','tan-framed-block','lightbrown-block','lightbrown-framed-block','brown-block','brown-framed-block']) {
  add('protected-kenney-'+tile,{entities:[entity('brick','obstacle','grey_brick_block',3,2,tile)]});
}
add('enemy-sheet-drop',{entities:[entity('victim','enemy','goomba',3,2,'enemy')]});
add('dying-enemy-is-not-killed-twice',{entities:[{...entity('victim','enemy','goomba',3,2,'enemy'),_dying:true}]});

function run(c) {
  const ts=c.tileSize;
  let action=false;
  let sounds=[];
  const engine=Object.create(Engine.prototype);
  const all=structuredClone(c.entities).map(e=>({...e,x:e.x*ts,y:e.y*ts,w:ts,h:ts,vx:0,vy:0,alive:true,destroyed:false,baseTileId:e.tileId}));
  Object.assign(engine,{
    tileSize:ts,physicsScale:ts/32,flags:{},gameState:'playing',project:{interactionRules:rules},entityAnimations:{},characterConfigs:{},enemyBehaviors:{},
    player:{x:c.player.x*ts,y:c.player.y*ts,w:ts*.8,h:ts*.9,invincible:c.invincible||0,vx:0,vy:0,grounded:false},
    obstacles:all.filter(e=>e.type==='obstacle'),enemies:all.filter(e=>e.type==='enemy'),items:[],particleEmitters:[],
    bombs:[{x:c.bomb.x*ts,y:c.bomb.y*ts,w:ts/2,h:ts/2,timer:c.bomb.timer,explodeSoundId:c.bomb.explodeSoundId}],shakeTimer:0,
    audio:{play:id=>sounds.push(id)},isKeyDown:key=>key==='action'&&action,
    spawnEntityFx(){},killPlayer(){this.player.hit=true;this.player.invincible=2;this.audio.play('player_hurt');}
  });
  // loadLevel's gem-total pass resolves every empty block's variant before any sprite is destroyed.
  for (const o of engine.obstacles) if (!o.props.contents) engine.interactionContents(o.subtype,engine.interactionVariantOf(o));
  const trace=[];
  for (const held of [true,true,false,true,false,true]) {
    action=held;sounds=[];
    engine.checkObstacleCollisions();
    // Execute the real switch-block update only. Other actors are fixed at their spawn for this component fixture.
    const saved=engine.obstacles;
    engine.obstacles=saved.filter(e=>e.subtype.startsWith('switch_block_'));
    engine.updateObstacles(DT);engine.obstacles=saved;
    engine.updateBombs(DT);
    // Camera owns shake countdown in HTML; normalise its exhausted value to zero for comparison.
    engine.shakeTimer=Math.max(0,engine.shakeTimer-DT);
    trace.push({
      controls:all.filter(e=>e.type==='obstacle').map(e=>({tile:e.tileId||'',position:e.props.position||'',pressed:!!e.props.pressed,destroyed:!!e.destroyed,alive:!!e.alive})),
      flags:{...engine.flags},bombs:engine.bombs.length,hit:!!engine.player.hit,
      alive:engine.enemies.map(e=>!!e.alive),drops:engine.items.map(e=>({subtype:e.subtype,x:e.x,y:e.y,vx:e.vx||0,vy:e.vy||0,tile:e.tileId||'',exiting:!!e.isExitingBlock})),sounds:[...sounds],shake:engine.shakeTimer
    });
  }
  return trace;
}
const expected=cases.map(run);
assert.equal(expected[0][1].hit,true);
assert.deepEqual(expected[0][1].alive,[false]);
assert.equal(expected[0][1].drops[0].subtype,'coin_gold');
assert.equal(expected[0][0].flags.opened,true);
assert.equal(expected[0][0].controls[3].tile,'block_red');
assert.equal(expected[cases.findIndex(c=>c.id==='body-edge-is-not-damage')][1].hit,false);
assert.equal(expected[cases.findIndex(c=>c.id==='vertical-edge-is-not-damage')][1].hit,false);
const mapData={tileSize:32,width:12,height:8,layers:[],entities:[],tileFlags:{},atlas:{files:[],mapping:{}},project:{interactionRules:rules}};
if (process.argv[2]) {
  const out=process.argv[2];mkdirSync(out,{recursive:true});
  const compact=s=>process.env.LUA_TEST_MINIFY==='1'?minifyLua(s):s;
  for (const [name,source] of Object.entries({'entities.lua':buildLuaEntities(mapData),'map.lua':buildLuaMap(mapData),'physics.lua':buildLuaPhysics()})) writeFileSync(join(out,name),compact(source));
  writeFileSync(join(out,'cases.lua'),'return '+luaTableFromJson(cases));
  writeFileSync(join(out,'expected.json'),JSON.stringify(expected));
}
console.log('control-bomb-parity: '+cases.length+' HTML scenarios, '+expected.reduce((s,t)=>s+t.length,0)+' component steps');
