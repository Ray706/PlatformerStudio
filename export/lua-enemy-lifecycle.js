import {luaTableFromJson} from './lua-utils.js';
export const ENEMY_DEFAULT_DROPS = {
  "clyde": "1up",
  "slime_normal": "heart",
  "slime_wall": "heart",
  "slime_ceiling": "heart",
  "ladybug": "heart",
  "mouse": "bomb",
  "frog": "coin_gold",
  "worm_normal": "coin_gold",
  "worm_ring": "coin_silver",
  "bee": "heart",
  "fly": "heart",
  "fish_blue": "coin_gold",
  "fish_yellow": "coin_gold",
  "fish_purple": "coin_gold",
  "slime_spike": "coin_silver",
  "slime_fire": "coin_silver",
  "snail": "heart",
  "snail_wall": "heart",
  "snail_ceiling": "heart",
  "barnacle": "coin_silver",
  "slime_block": "coin_silver",
  "hill_bully": "1up"
};
const LIFECYCLE = `
local ENEMY_DEFAULT_DROPS = __DEFAULT_DROPS__
local ENEMY_DROP_OVERRIDES = __DROP_OVERRIDES__
local function retireEnemy(e)
  e.alive=false
  if e.respawnSnap then e.respawnTimer=respawnSeconds(e.props,3) end
end
local function spawnEnemyDrop(e)
  local drop=e.props.drop
  if not drop or drop=='' then
    drop=ENEMY_DROP_OVERRIDES[e.subtype] or ENEMY_DEFAULT_DROPS[e.subtype] or ''
    if drop=='__none__' then drop='' end
  end
  if drop=='' then return end
  local standIns={['1up']='green-mushroom-small',mushroom='generic-platformer:Mushroom-Small',fire_flower='generic-platformer:Flower'}
  local tid=standIns[drop] or drop
  table.insert(entities,{type='item',subtype=drop,x=e.x,y=e.y-Map.tileSize/2,w=Map.tileSize,h=Map.tileSize,vx=0,vy=-200*physicsScale,
    grounded=false,animTimer=0,state='idle',tileId=tid,baseTileId=tid,alive=true,props={},collected=false,isPopping=false,isEnemyDrop=true})
end
local function markEnemyDead(e)
  if not e or not e.alive or e._dying or e.subtype=='yellow_block_ladder' then return end
  local tid=e.props.deathTileId
  if not tid or tid=='' then retireEnemy(e);return end
  e._dying=true;e._deathTimer=math.max(0.1,tonumber(e.props.deathDuration) or 2)
  if tonumber(e.props.deathDuration)==0 then e._deathTimer=2 end
  e.state='death';e.vx=0;e.vy=0;e.tileId=tid;e.animTimer=0
end
local function defeatEnemy(e,audio)
  if not e.alive or e._dying or e.subtype=='yellow_block_ladder' or isIndestructibleSpike(e) then return end
  spawnFx(e,'kill');spawnEnemyDrop(e);markEnemyDead(e)
  local score=tonumber(e.props.score) or 100
  Entities.scoreDelta=Entities.scoreDelta+(score~=0 and score or 100)
  if audio then audio.play('enemy_die') end
end
`;
export function buildLuaEnemyLifecycle(mapData){return LIFECYCLE.replace('__DEFAULT_DROPS__',luaTableFromJson(ENEMY_DEFAULT_DROPS)).replace('__DROP_OVERRIDES__',luaTableFromJson(mapData.project?.interactionRules?.drops || {}));}
export const LUA_SEGMENT_DRAW = `
local function drawSegmentedEnemy(e)
  local ts=Map.tileSize
  local n=e._segments or 1
  local body=e.props.segmentTileId
  local face=(e.props.faceTileIds or {})[e._dying and 'hurt' or e._face] or e.tileId
  if not body or not face then return end
  if e.subtype=='kenney16_blocker' then
    local function sway(k) return e.vx~=0 and math.sin((e._walkPhase or 0)-k*0.7)*ts*0.12 or 0 end
    for k=0,n-1 do Map.drawTile(body,e.x+sway(k),e.y+e.h-(k+1)*ts,ts,ts) end
    Map.drawTile(face,e.x+sway(n),e.y,ts,ts)
    return
  end
  if e.h<=0.5 then return end
  local full=(n+1)*ts
  local base=e.y+e.h
  local hidden=full-e.h
  -- World-space stencil follows the camera transform, including whole-level rotation.
  love.graphics.push('all')
  love.graphics.stencil(function() love.graphics.rectangle('fill',e.x-ts,base-full-ts,ts*3,full+ts) end,'replace',1)
  love.graphics.setStencilTest('greater',0)
  for k=0,n-1 do Map.drawTile(body,e.x,base-(k+1)*ts+hidden,ts,ts) end
  Map.drawTile(face,e.x,base-full+hidden,ts,ts)
  love.graphics.pop()
end
Entities.drawSegmentedEnemy=drawSegmentedEnemy
`;
