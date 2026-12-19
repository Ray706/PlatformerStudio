// PR61.5: actual HTML control methods versus the production Lua control dispatch.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compileTemplate } from './state-fixtures/runner.mjs';
import { buildLuaEntities } from '../export/lua-entities.js';
import { buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { luaTableFromJson, minifyLua } from '../export/lua-utils.js';
import { collectReferencedTileIds, validateExportData } from '../utils/export-validation.js';

const PhysicsCore = await compileTemplate('export/templates/physics-core.js.tpl', 'PhysicsCore');
const Engine = await compileTemplate('export/templates/engine.js.tpl', 'Engine', ['PhysicsCore'], [PhysicsCore]);
const DT = 1 / 60;
const cases = [];
const lever = (props = {}, subtype = 'lever') => ({ id: 'control', type: 'obstacle', subtype, x: 2, y: 2, tileId: 'centre', props });
const sw = (props = {}, subtype = 'switch') => lever(props, subtype);
const belt = (props = {}, tileId = 'belt_rot90') => ({ id: 'belt', type: 'obstacle', subtype: 'conveyor', x: 6, y: 4, tileId, props });
const add = (id, entities, extra = {}) => cases.push({ id, tileSize: 32, entities, steps: [true, true, false, true, false, true, false, true], ...extra });
for (const [skin, props] of Object.entries({generic: {}, kenney16: {kenney16SpriteSet:'lever'}, pixel: {kenneyPixelPlatformerLever:true}, custom: {isCustom:true,tileIdLeft:'custom-left',tileIdRight:'custom-right'}})) {
  add('lever-' + skin, [lever({...props, targetFlag:'opened', behavior:'conveyor'})]);
}
for (const props of [{}, {kenney16SpriteSet:'lever'}, {kenneyPixelPlatformerLever:true}, {isCustom:true}]) {
  add('empty-position-list-' + cases.length, [lever({...props,validPositions:[],targetFlag:'opened',behavior:'conveyor'})]);
}
add('empty-position-uses-middle', [lever({position:'',behavior:'conveyor'})]);
add('duplicate-position-first-index', [lever({validPositions:['left','middle','left','right'], position:'left', behavior:'conveyor'})]);
add('unknown-position-first-entry', [lever({validPositions:['right','left'], position:'missing', behavior:'conveyor'})]);
add('custom-empty-position-default', [lever({position:'', isCustom:true, tileIdRight:'', tileIdLeft:'', behavior:'conveyor'}, 'custom_lever')]);
add('custom-missing-tiles-keep-art', [lever({isCustom:true, behavior:'conveyor'}, 'custom_lever')]);
for (const tileSize of [16,32,64]) {
  for (const direction of ['clockwise','counterclockwise']) {
    for (const start of ['right','down','left','up']) {
      add('conveyor-' + [tileSize,direction,start].join('-'), [lever({behavior:'conveyor',targetConveyorId:'belt',conveyorTurnDirection:direction}), belt({conveyorDirection:start})], {tileSize});
    }
  }
}
add('conveyor-suffix', [lever({behavior:'conveyor',targetConveyorId:'belt'}), belt()]);
add('conveyor-kenney-set', [lever({behavior:'conveyor',targetConveyorId:'belt'}), belt({kenneyPixelPlatformerConveyorSet:true})]);
add('conveyor-first-matching-id', [lever({behavior:'conveyor',targetConveyorId:'belt'}), belt(), belt({conveyorDirection:'left'}, 'other')]);
for (const [skin, props] of Object.entries({
  generic:{}, kenney16:{kenney16SpriteSet:'switch'}, variantB:{kenney16SpriteSet:'switch',kenney16SwitchVariant:'b'},
  pixel:{kenneyPixelPlatformerSwitchReadyTileId:'ready',kenneyPixelPlatformerSwitchPressedTileId:'pressed'},
  pixelEmpty:{kenneyPixelPlatformerSwitchReadyTileId:'',kenneyPixelPlatformerSwitchPressedTileId:'unused'},
  customFalse:{isCustom:''},
  custom:{isCustom:true,tileIdReady:'authored-ready',tileIdPressed:'authored-pressed'},
  customMissing:{isCustom:true}, customEmpty:{isCustom:true,tileIdReady:'',tileIdPressed:''}
})) {
  add('switch-' + skin, [sw({...props,color:'red',targetFlag:'opened'}, skin.startsWith('custom') ? 'custom_switch' : 'switch')]);
}
add('switch-empty-pressed-default', [sw({pressed:''})]);
add('switch-empty-colour-default', [sw({color:''})]);
add('switch-false-does-not-rotate', [sw({pressed:true,color:'green'})]);
add('overlapping-switches-both-fire', [sw({color:'blue',targetFlag:'shared'}), {...sw({color:'green',targetFlag:'shared',pressed:true}),id:'second'}]);
add('lock-only-consumed-on-overlap', [sw({color:'blue'})], {steps:[{action:true,x:0}, true, true, false, true]});
for (const degrees of [45,90,180,270,100]) {
  add('rotation-' + degrees, [lever({rotationDegrees:degrees,rotationDirection:'counterclockwise'})], {steps:[true]});
}
add('switch-rotation-no-block-flag', [sw({color:'red',behavior:'rotate_level',rotationDegrees:180,targetFlag:'turned'})], {steps:[true]});
add('overlap-two-rotations-first-wins', [lever({rotationDegrees:45}), {...sw({behavior:'rotate_level',rotationDegrees:270}),id:'second'}], {steps:[true]});

function run(c) {
  const engine = Object.create(Engine.prototype);
  const ts = c.tileSize;
  let action = false;
  let sounds = [];
  Object.assign(engine, {
    tileSize:ts, physicsScale:ts/32, gameState:'playing', flags:{}, bombs:[],
    player:{x:ts*2,y:ts*2,w:ts*.8,h:ts*.9,vx:10,vy:20,grounded:true},
    levelRotation:0, gravity:800*ts/32, gravityDirection:{x:0,y:800*ts/32}, shakeTimer:0,
    isKeyDown:key => key === 'action' && action, audio:{play:id => sounds.push(id)},
    obstacles:structuredClone(c.entities).map(e => ({...e,x:e.x*ts,y:e.y*ts,w:ts,h:ts,baseTileId:e.tileId,alive:true,destroyed:false})),
  });
  return c.steps.map(step => {
    action = typeof step === 'boolean' ? step : step.action;
    engine.player.x = (typeof step === 'object' ? step.x : 2)*ts;
    sounds = [];
    engine.checkObstacleCollisions();
    return {
      controls:engine.obstacles.map(e => ({tile:e.tileId ?? '',position:e.props.position ?? '',pressed:e.props.pressed ?? false,direction:e.props.conveyorDirection ?? ''})),
      flags:{...engine.flags}, locked:!!engine._interactionLock, sounds:[...sounds],
      rotation:engine.rotationTransition?.to ?? 0, duration:engine.rotationTransition?.duration ?? 0,
      vx:engine.player.vx,vy:engine.player.vy,grounded:engine.player.grounded
    };
  });
}
const assetMap = {project:{levels:[{id:'custom',width:1,height:1,tileSize:32,layers:[],entities:[lever({tileIdLeft:'left',tileIdRight:'right',tileIdReady:'ready',tileIdPressed:'pressed'})]}]}};
assert.deepEqual([...collectReferencedTileIds(assetMap)].sort(), ['centre','left','pressed','ready','right']);
assert.deepEqual(validateExportData({mapData:assetMap,format:'lua',knownTileIds:['centre']}).errors.filter(e=>e.code==='missing-tile-asset').map(e=>e.tileId).sort(),['left','pressed','ready','right']);
const expected = cases.map(run);
assert.equal(expected[cases.findIndex(c => c.id==='duplicate-position-first-index')][0].controls[0].position, 'middle');
assert.equal(expected[cases.findIndex(c => c.id==='custom-empty-position-default')][0].controls[0].tile, 'centre');
assert.equal(expected[cases.findIndex(c => c.id==='overlapping-switches-both-fire')][0].sounds.length, 2, 'JS does not break after the first overlapping control');
const mapData = {tileSize:32,width:12,height:8,layers:[],entities:[],tileFlags:{},atlas:{files:[],mapping:{}}};
if (process.argv[2]) {
  const out = process.argv[2]; mkdirSync(out,{recursive:true});
  const compact = source => process.env.LUA_TEST_MINIFY === '1' ? minifyLua(source) : source;
  for (const [name,source] of Object.entries({'entities.lua':buildLuaEntities(mapData),'map.lua':buildLuaMap(mapData),'physics.lua':buildLuaPhysics()})) writeFileSync(join(out,name),compact(source));
  writeFileSync(join(out,'cases.lua'), 'return ' + luaTableFromJson(cases));
  writeFileSync(join(out,'expected.json'), JSON.stringify(expected));
}
console.log('control-parity: ' + cases.length + ' HTML scenarios, ' + expected.reduce((sum,trace)=>sum+trace.length,0) + ' control steps');
