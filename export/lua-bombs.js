import { luaTableFromJson } from './lua-utils.js';

// PR61.5: bomb blast stage, inserted in entities.lua after the shared enemy/drop helpers.
const BOMB_UPDATE = `
-- Generic crates use their authored contents, then the variant/subtype Items & Drops row.
local BOMB_CONTENTS = __BOMB_CONTENTS__
local CRATE_SUBTYPES = {brown_plank_crate=true,brown_planks_crate=true,brown_crate=true,brown_warning_crate=true}
local BOMB_DEFAULT_CONTENTS = {['yellow-block']='coin_gold',['yellow-block-b']='coin_gold',['green-block']='1up',
  ['red-block']='heart',['blue-block']='bomb',['grey-block']='obstacle:lever',['grey-framed-block']='obstacle:spring',
  ['tan-block']='coin_gold',['lightbrown-block']='coin_gold'}
local function nonEmpty(value) return value ~= nil and value ~= false and value ~= '' and value ~= 0 end
local function spawnBombCrateContents(o)
  local contents = o.props.contents
  if not nonEmpty(contents) and CRATE_SUBTYPES[o.subtype] then
    local variant = o._variantKey
    local stored = variant and BOMB_CONTENTS[variant]
    if not nonEmpty(stored) then stored = BOMB_CONTENTS[o.subtype] end
    if nonEmpty(stored) then contents = stored == '__none__' and '' or stored
    else contents = (variant and BOMB_DEFAULT_CONTENTS[variant]) or BOMB_DEFAULT_CONTENTS[o.subtype] end
  end
  if not nonEmpty(contents) then return end
  local tid = ({['1up']='green-mushroom-small',mushroom='generic-platformer:Mushroom-Small',fire_flower='generic-platformer:Flower'})[contents] or contents
  table.insert(entities,{type='item',subtype=contents,x=o.x,y=o.y-Map.tileSize/2,w=Map.tileSize,h=Map.tileSize,vx=0,vy=-200*physicsScale,
    grounded=false,animTimer=0,state='idle',tileId=tid,baseTileId=tid,alive=true,props={},collected=false,isPopping=false,isExitingBlock=true,
    isPhysicsDrop=contents=='stomper_gem' or contents=='stomper_sapphire'})
end

local function updateBombs(dt, pl, audio)
  local ts = Map.tileSize
  for i = #bombs, 1, -1 do
    local b = bombs[i]
    b.timer = b.timer - dt
    if b.timer <= 0 then
      shakeTimer = 0.3
      if audio then audio.play(nonEmpty(b.explodeSoundId) and b.explodeSoundId or 'block_hit') end
      local blast = { x = b.x - ts, y = b.y - ts, w = ts * 3, h = ts * 3 }
      -- damagePlayer: the same hurt as contact damage (Stomper hurt state, or a plain 2 s invincibility).
      local hitbox = pl and {x=pl.x+pl.w*0.375, y=pl.y+pl.h*0.175, w=pl.w*0.25, h=pl.h*0.65}
      if pl and pl.invincible <= 0 and overlapsRect(blast, hitbox) then
        if pl.subtype == 'player_stomper' then
          pl.invincible = 1.2
          pl._stomperMode = 'hurt'; pl._stomperModeTime = 0.55; pl.state = 'hurt'
          pl.vx = -(pl.facing or 1) * 260 * physicsScale; pl.vy = -260 * physicsScale; pl.grounded = false
        else
          pl.invincible = 2
        end
        pl._bombHit = true
        spawnFx(pl, 'hurt')
        if audio then audio.play('player_hurt') end
      end
      for _, e in ipairs(entities) do
        if e.type == 'enemy' and e.alive and not e._dying and not BOMB_ENEMY_IMMUNE[e.subtype] and not isIndestructibleSpike(e) and overlapsRect(blast, e) then
          spawnEnemyDrop(e); markEnemyDead(e)
          if audio then audio.play((e.props.defeatedSoundId and e.props.defeatedSoundId ~= '' and e.props.defeatedSoundId) or 'enemy_die') end
        end
      end
      local box = { x = b.x - ts / 2, y = b.y - ts / 2, w = ts * 2, h = ts * 2 }
      for _, o in ipairs(entities) do
        if o.type == 'obstacle' and not o.destroyed and not o._unbreakable and isGenericBreakable(o) and overlapsRect(o, box) then
          o.destroyed = true
          o.alive = false
          o._variantKey = o._variantKey or o.tileId
          o.tileId = nil
          spawnFx(o, 'break')
          if audio then audio.play((o.props.breakSoundId and o.props.breakSoundId ~= '' and o.props.breakSoundId) or 'block_hit') end
          shakeTimer = 0.15
          spawnBombCrateContents(o)
        end
      end
      table.remove(bombs, i)
    end
  end
  if shakeTimer > 0 then shakeTimer = math.max(0, shakeTimer - dt) end
end

Entities.updateBombs = updateBombs
`;
export function buildLuaBombUpdate(mapData) {
  return BOMB_UPDATE.replace('__BOMB_CONTENTS__', luaTableFromJson(mapData.project?.interactionRules?.contents || {}));
}
