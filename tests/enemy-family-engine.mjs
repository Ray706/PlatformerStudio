// Headless real JS engine; only audiovisual/DOM services are stubbed.
import {compileTemplate, fixtureMap} from './state-fixtures/runner.mjs';
const Physics = await compileTemplate('export/templates/physics-core.js.tpl','PhysicsCore');
const Engine = await compileTemplate('export/templates/engine.js.tpl','Engine',['PhysicsCore'],[Physics]);
export function familyEngine(fx) {
  const {md,W,H,TS:ts}=fixtureMap(fx), scale=ts/32;
  const engine=Object.create(Engine.prototype);
  const row=e=>({id:e.id,type:e.type,subtype:e.subtype,x:e.x*ts,y:e.y*ts,w:ts,h:ts,vx:0,vy:0,grounded:false,
    alive:true,collected:false,direction:e.props?.direction??1,timer:0,animTimer:0,state:'idle',props:e.props||{},tileId:e.tileId||e.subtype,baseTileId:e.tileId||e.subtype});
  Object.assign(engine,{tileSize:ts,physicsScale:scale,gravity:800*scale,gravityDirection:{x:0,y:800*scale},levelRotation:0,
    project:{interactionRules:fx.rules||{}},map:{...md,width:W,height:H},tileFlags:md.tileFlags,flags:{},health:3,maxHealth:3,lives:3,gameState:'playing',
    enemies:[],obstacles:[],items:[],goalposts:[],bombs:[],enemyRespawns:[],sawBlades:[],hazards:[],coins:0,
    platforms:[],spawners:[],turnZones:[],particleEmitters:[],inventory:{},entityAnimations:{},enemyBehaviors:{},characterConfigs:{},
    director:null,score:0,shakeTimer:0,audio:{play(){}},playSlot(){},spawnEntityFx(){},releaseSpringsResting(){},checkWraps(){},
    resolveEntityTileId(e){return e.tileId;},updateUI(){},camera:{x:0,y:0}});
  for(const def of fx.entities){
    if(def.type==='spawnpoint') continue;
    const e=row(def);
    if(e.subtype==='track_saw'){e.isTrackSaw=true;e.state='walk';}
    if(e.subtype==='lava_fireball'){e._originY=e.y;e._origin={x:e.x,y:e.y};e._timer=0;}
    if(e.subtype==='pop_up_spikes'){e._popUpOrigin={x:e.x,y:e.y};e._popUpDirection='down';e._popUpAmount=0;}
    if(e.subtype.startsWith('kenney16_') && /blocker|poker/.test(e.subtype)){
      e._segments=Math.max(1,Math.min(4,Math.round(e.props.segments||2)));e._full=(e._segments+1)*ts;e._baseY=e.y+ts;
      e._faceTimer=0;e._walkPhase=0;e._popT=0;e.h=e.subtype==='kenney16_blocker'?e._full:0;e.y=e._baseY-e.h;e.isHazard=true;
    }
    const list=e.type==='enemy'||e.isTrackSaw||['pop_up_spikes','lava_fireball'].includes(e.subtype)?'enemies':e.type==='obstacle'?'obstacles':e.type==='item'?'items':'goalposts';
    engine[list].push(e);
  }
  engine.player={subtype:'player_stomper',x:-10000,y:-10000,w:ts*.8,h:ts*.9,vx:0,vy:0,grounded:false,alive:true,invincible:0,starTime:0,facing:1,state:'idle',...fx.player};
  return engine;
}
