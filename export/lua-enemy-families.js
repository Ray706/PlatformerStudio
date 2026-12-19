import { luaTableFromJson } from './lua-utils.js';

// PR61.4: mirrored default cells; tests/enemy-family-parity.mjs checks these against the JS sheets.
export const FAMILY_ENEMY_ROWS = {
  stomper_walker: {stomp_above:'daze',bump_block:'daze'},
  stomper_flyer: {stomp_above:'daze'},
  clyde: {power_stomp:'none',stomp_above:'none',spin:'none',spin_jump:'none',charged_blast_below:'none',wall_spin:'none',stomp_collateral:'none'},
  hill_bully: {power_stomp:'none',stomp_above:'none',spin:'none',spin_jump:'none',charged_blast_below:'none',wall_spin:'none',stomp_collateral:'none'},
  slime_block: {power_stomp:'none',stomp_above:'none',spin:'none',spin_jump:'none',charged_blast_below:'none',wall_spin:'daze',stomp_collateral:'none'},
  slime_spike: {power_stomp:'none',stomp_above:'none',stomp_collateral:'none'},
  slime_fire: {power_stomp:'none',stomp_above:'none',stomp_collateral:'none'},
  snail: {stomp_above:'daze',wall_spin:'daze'},
  snail_wall: {stomp_above:'daze',wall_spin:'daze'},
  snail_ceiling: {stomp_above:'none',wall_spin:'daze'},
};
// Static solid families used by resolveCollisions (Pixel Frog runtime actors keep their own update paths).
export const ENEMY_SOLID_SUBTYPES = ['blynken','wynken','falling_spikes',
  'stomper_spike_block','stomper_spike_block_up','stomper_spike_block_down','stomper_spike_block_left','stomper_spike_block_right',
  'stomper_shooting_block','stomper_shooting_block_up','stomper_shooting_block_down','stomper_shooting_block_left','stomper_shooting_block_right',
  'steppable_block','nod','coin_block','heart_block','enemy_block','yellow_block','spring','chain_block','floating_platform','moving_platform',
  'stomper_bridge_platform','falling_brick_spike','falling_grey_block','grey_brick_block','brick_fireball','brown_brick_block',
  'brown_plank_crate','brown_planks_crate','brown_crate','brown_warning_crate','stomper_crate','stomper_breakable_brick','yellow_block_ladder','conveyor',
  'switch_block_red','switch_block_yellow','switch_block_blue','switch_block_green','lock_block_red','lock_block_blue','lock_block_green','lock_block_yellow'];
export const LUA_ENEMY_COLLISION = `
local ENEMY_SOLIDS = ${luaTableFromJson(Object.fromEntries(ENEMY_SOLID_SUBTYPES.map(s => [s, true])))}
local function enemySolid(b)
  return ENEMY_SOLIDS[b.subtype] or (b.subtype == 'stomper_terrain' and b.props.solid ~= false) or
    b.subtype == 'pf_platform_oscillate' or b.subtype == 'pf_platform_falling' or PF_SURFACE_CONTROL[b.subtype] ~= nil
end
local function enemyCollisionMap(ent, dt)
  local ts = Map.tileSize
  return {tileSize=ts, getTileFlags=function(tx, ty)
    if tx < 0 or tx >= Map.width or ty < 0 then return {solid=true} end
    local tile = Map.getTileLayerFlags(tx, ty, true)
    if tile then return tile end
    -- JS visits runtime enemies before obstacles, regardless of authored entity order.
    for pass=1,2 do
      for _, b in ipairs(entities) do
        local runtimeEnemy = b.type == 'enemy' or b.isTrackSaw or b.isHazardEnemy
        if ((pass == 1 and runtimeEnemy) or (pass == 2 and b.type == 'obstacle' and not runtimeEnemy)) and
            b ~= ent and b.alive ~= false and not b.destroyed and not b._carryActive and enemySolid(b) then
          local row = math.floor(b.y / ts)
          if math.abs(ty-row) <= 2 and tx >= math.floor(b.x/ts) and tx <= math.floor((b.x+b.w-1)/ts) and
              ty >= row and ty <= math.floor((b.y+b.h-1)/ts) then
            local sub = b.subtype
            local crate = sub == 'brown_plank_crate' or sub == 'brown_planks_crate' or sub == 'brown_crate' or sub == 'brown_warning_crate'
            local pf = sub == 'pf_platform_oscillate' or sub == 'pf_platform_falling'
            local surface = b.y + (sub == 'pf_platform_oscillate' and ts / 8 or 0)
            local oneWay = pf or sub == 'floating_platform' or sub == 'moving_platform' or sub == 'stomper_bridge_platform' or
              (sub == 'chain_block' and dropDirection(b) == 'down' and b._anchorY and ty == math.floor(b._anchorY/ts))
            local allowed = not crate or (ent.x < b.x+b.w and ent.x+ent.w > b.x and ent.y < b.y+b.h and ent.y+ent.h > b.y-1)
            if pf and (ent.vy < 0 or ent.y+ent.h-ent.vy*dt > surface+1) then allowed=false end
            if oneWay and ent.y+ent.h > surface+10 then allowed=false end
            if sub ~= 'chain_block' and b.state == 'falling' and ent.y+ent.h > b.y+10 then allowed=false end
            local color = string.match(sub, '^switch_block_(.+)$')
            if color and not Entities.flags['switch_'..color] then allowed=false end
            if allowed then
              local top, bottom, left, right = surface, b.y+b.h, b.x, b.x+b.w
              if sub == 'spring' and b.state ~= 'sprung' then
                local tid, rotation = b.tileId or '', (tonumber(b.rotation) or 0) % 360
                local dir = b.props.kenney16SpringDirection
                if not dir then
                  if string.find(tid,'rot90',1,true) or rotation == 90 then dir='right'
                  elseif string.find(tid,'rot180',1,true) or tid == 'spring-down' or rotation == 180 then dir='down'
                  elseif string.find(tid,'rot270',1,true) or rotation == 270 then dir='left' else dir='up' end
                end
                if dir == 'right' then right=left+ts*0.4 elseif dir == 'left' then left=right-ts*0.4
                elseif dir == 'down' then bottom=top+ts*0.4 else top=bottom-ts*0.4 end
              end
              return {solid=true, passThrough=oneWay, surfaceY=top, ceilingY=bottom, leftX=left, rightX=right}
            end
          end
        end
      end
    end
  end}
end
local function resolveEnemyCollisions(e, dt)
  Physics.update(e, enemyCollisionMap(e, dt), dt)
end
`;

export const LUA_FAMILY_CONTACT = `
local function familyContact(e, pl, audio)
  if not pl or not e.alive or e._dying then return end
  local hitbox = {x=pl.x+pl.w*0.375, y=pl.y+pl.h*0.175, w=pl.w*0.25, h=pl.h*0.65}
  if not Physics.rectsOverlap(hitbox, e) then return end
  local function hurt(category, stomping)
    local state = (pl.starTime or 0) > 0 and 'star' or stomping and 'stomp' or
      pl.state == 'duck_charged' and 'charged' or (pl.state == 'duck' or pl.state == 'crouch') and 'duck' or 'normal'
    local custom = ((FAMILY_OVERRIDES.damage or {})[category] or {})[state]
    local safe = category == 'dazed' or ((category == 'walker' or category == 'flyer') and (state == 'star' or state == 'stomp')) or
      (category == 'flyer' and (state == 'duck' or state == 'charged'))
    if (custom and custom ~= 'hurt') or (not custom and safe) or (pl.invincible or 0) > 0 then return end
    if pl.subtype == 'player_stomper' then
      pl.invincible=1.2; pl._stomperMode='hurt'; pl._stomperModeTime=0.55; pl.state='hurt'
      pl.vx=-(pl.facing or 1)*260*physicsScale; pl.vy=-260*physicsScale; pl.grounded=false
    else
      pl.invincible=1.2; pl.state='hurt'; pl.vx=-(pl.facing or 1)*160*physicsScale; pl.vy=-180*physicsScale; pl.grounded=false
    end
    spawnFx(pl, 'hurt'); if audio then audio.play('player_hurt') end
  end
  if e._stunned then hurt('dazed'); return end
  local flying = e.subtype == 'fly' or e.subtype == 'stomper_flyer' or e.subtype == 'lava_fireball' or
    e.subtype == 'brick_fireball' or e.props.pattern == 'fly' or e.state == 'fly'
  if flying and (pl.state == 'duck' or pl.state == 'crouch' or pl.state == 'duck_charged') then
    local state = pl.state == 'duck_charged' and 'charged' or 'duck'
    if (((FAMILY_OVERRIDES.damage or {}).flyer or {})[state] or 'safe') ~= 'hurt' then return end
  end
  if (pl.starTime or 0) > 0 then
    if pl.subtype == 'player_stomper' and STAR_STOMPER_SUBTYPES[e.subtype] then
      if starVerdict(e) == 'defeat' then defeatEnemy(e,audio)
      elseif pl.vy>0 and pl.y+pl.h<e.y+e.h*0.6 then stunSegment(e);pl.vy=-250*physicsScale end
      return
    end
    if not isStarImmune(e) and starVerdict(e) == 'defeat' then defeatEnemy(e, audio) end
    return
  end
  if (pl.invincible or 0) > 0 then return end
  local tid = e.tileId or ''
  if CONTACT_HAZARD_ENEMIES[e.subtype] or e.subtype == 'slime_fire' or e.subtype == 'slime_spike' or
      string.find(tid, 'slime_fire',1,true) or string.find(tid,'slime_spike',1,true) then
    hurt(e.subtype == 'lava_fireball' and 'flyer' or e.subtype == 'pop_up_spikes' and 'crusher' or 'hazard'); return
  end
  local category = flying and 'flyer' or 'walker'
  local gx, gy = 0, 1
  if pl.gravityVector then
    local len=math.sqrt(pl.gravityVector.x^2+pl.gravityVector.y^2)
    if len > 0 then gx=pl.gravityVector.x/len; gy=pl.gravityVector.y/len end
  end
  local dx,dy=pl.x+pl.w/2-(e.x+e.w/2),pl.y+pl.h/2-(e.y+e.h/2)
  local speed=math.sqrt((e.vx or 0)^2+(e.vy or 0)^2)
  if speed > 1 then
    local face=(dx*(e.vx or 0)+dy*(e.vy or 0))/speed
    local side=(dx*-(e.vy or 0)+dy*(e.vx or 0))/speed
    if face > 0 and face >= math.abs(side) then hurt(category); return end
  end
  local rotated=math.abs((Entities.levelRotation or 0)%360)>0.001
  local gv=(pl.vx or 0)*gx+(pl.vy or 0)*gy
  local projection=-dx*gx-dy*gy
  local headbutt=rotated and gv < -1 and projection < 0
  local stomping=(rotated and ((gv>1 and projection>0) or headbutt)) or
    (not rotated and pl.vy>0 and pl.y+pl.h<e.y+e.h*0.6)
  if stomping then
    local custom=(((FAMILY_OVERRIDES.damage or {})[category] or {}).stomp)
    if custom == 'hurt' then hurt(category, true); return end
    if e._segments then jumpOnSegment(e)
    elseif familyVerdict(e,'stomp_above') == 'defeat' then defeatEnemy(e,audio) end
    if rotated then local sign=headbutt and 1 or -1; pl.vx=gx*250*physicsScale*sign; pl.vy=gy*250*physicsScale*sign
    else pl.vy=-250*physicsScale end
  else hurt(category) end
end
Entities.familyContact = familyContact
Entities.resolveEnemyCollisions = resolveEnemyCollisions


`;

export function buildLuaFamilyRules(mapData) {
  return `
local FAMILY_ROWS = ${luaTableFromJson(FAMILY_ENEMY_ROWS)}
local FAMILY_OVERRIDES = ${luaTableFromJson(mapData.project?.interactionRules || {})}
local function familyVerdict(e, key)
  local custom = FAMILY_OVERRIDES.enemies or {}
  local row, all = custom[e.subtype] or {}, custom["*"] or {}
  local defaults = FAMILY_ROWS[e.subtype] or {}
  return row[key] or all[key] or defaults[key] or (key == "bump_block" and "none" or "defeat")
end
`;
}
