import { hexToRgbLua, escapeLuaString, luaTableFromJson } from './lua-utils.js';
import { buildLuaFamilyRules, LUA_ENEMY_COLLISION, LUA_FAMILY_CONTACT } from './lua-enemy-families.js';
import { buildLuaEnemyLifecycle, LUA_SEGMENT_DRAW } from './lua-enemy-lifecycle.js';
import { LUA_CONTROLS } from './lua-controls.js';
import { buildLuaBombUpdate } from './lua-bombs.js';

// Every key the JS engine's _getEntityPrefix can match: characterConfigs, entityAnimations and enemyBehaviors.
function luaCharacterPrefixKeys(mapData) {
  const keys = {};
  for (const source of [mapData.characterConfigs, mapData.entityAnimations, mapData.enemyBehaviors]) {
    if (source && typeof source === 'object') for (const key of Object.keys(source)) keys[key] = true;
  }
  return keys;
}

// Id of the level the start map comes from (HTML: startLevelId when the start screen is on, else activeLevelId).
function luaStartLevelId(mapData) {
  const config = mapData.startScreenConfig || {};
  const levels = mapData.project?.levels || [];
  const named = config.enabled && config.startLevelId && levels.find(level => level.id === config.startLevelId);
  const id = named ? named.id : mapData.project?.activeLevelId;
  return id ? luaTableFromJson(id) : 'nil';
}

export function buildLuaEntities(mapData) {
  return `-- entities.lua
local Entities = {}
local Map = require('map')
local Physics = require('physics')

local entities = {}
local player = nil
-- Level-owned transients must be in lexical scope for buildLevel, not declared below it.
local bombs = {}
local shakeTimer = 0

-- Stomper obstacles are entity-backed solids (mirrors SOLID_ENTITY_BLOCK_SUBTYPES / isSolidEntityBlock in the HTML engine).
local STOMPER_SOLID_SUBTYPES = {
  stomper_spike_block=true, stomper_spike_block_up=true, stomper_spike_block_down=true,
  stomper_spike_block_left=true, stomper_spike_block_right=true,
  stomper_shooting_block=true, stomper_shooting_block_up=true, stomper_shooting_block_down=true,
  stomper_shooting_block_left=true, stomper_shooting_block_right=true,
  stomper_bridge_platform=true, stomper_crate=true, stomper_breakable_brick=true
}
local function isStomperSolidEntity(b)
  if b.alive == false or b.destroyed then return false end
  if b.subtype == 'stomper_terrain' then return not (b.props and b.props.solid == false) end
  return STOMPER_SOLID_SUBTYPES[b.subtype] == true
end
-- Switch blocks are solid only while their colour's flag is on (engine-player.js.tpl isSwitchSolid).
local function isActiveSwitchBlock(b)
  if b.alive == false or b.destroyed or not b.subtype then return false end
  local color = string.match(b.subtype, '^switch_block_(.+)$')
  return color ~= nil and Entities.flags['switch_' .. color] == true
end
-- Consulted by Map.getTileFlags only when no tile layer has a tile in the cell (tile precedence is preserved).
Map.solidEntityAt = function(tx, ty)
  for _, b in ipairs(entities) do
    if (isStomperSolidEntity(b) or isActiveSwitchBlock(b)) and b.y and b.x then
      local ety = math.floor(b.y / Map.tileSize)
      if ety == ty then
        local etx = math.floor(b.x / Map.tileSize)
        local maxEtx = math.floor((b.x + (b.w or Map.tileSize) - 1) / Map.tileSize)
        if tx >= etx and tx <= maxEtx then return true end
      end
    end
  end
  return false
end

local GRAVITY = 800
-- Character configs (HTML engine-player.js.tpl, Rust runtime): the player's tile prefix picks walkSpeed,
-- jumpForce and gravityScale; the JS defaults are 200 / -420 / 1. Values are in the 32px reference space.
local CHARACTER_CONFIGS = ${luaTableFromJson(mapData.characterConfigs || {})}
local CHARACTER_PREFIXES = ${luaTableFromJson(luaCharacterPrefixKeys(mapData))}
local function configNumber(value, fallback)
  local n = tonumber(value)
  if n == nil or n == 0 then return fallback end
  return n
end
-- Same lookup as _getEntityPrefix: the longest underscore-separated prefix of the tile id that is a known key.
local function entityPrefix(ent)
  local id = ent.baseTileId or ent.tileId
  if not id or id == '' then return nil end
  local parts, start = {}, 1
  while true do
    local i = string.find(id, '_', start, true)
    if not i then table.insert(parts, string.sub(id, start)); break end
    table.insert(parts, string.sub(id, start, i - 1))
    start = i + 1
  end
  for i = #parts, 1, -1 do
    local p = table.concat(parts, '_', 1, i)
    if CHARACTER_PREFIXES[p] then return p end
  end
  return nil
end
local function characterConfig(ent)
  local cfg = CHARACTER_CONFIGS[entityPrefix(ent) or ''] or CHARACTER_CONFIGS['default'] or {}
  return {
    walkSpeed = configNumber(cfg.walkSpeed, 200),
    jumpForce = configNumber(cfg.jumpForce, -420),
    gravityScale = configNumber(cfg.gravityScale, 1),
    resistance = configNumber(cfg.resistance, 0.7),
    dashSpeed = configNumber(cfg.dashSpeed, 420),
    stompSpeed = configNumber(cfg.stompSpeed, 720),
    blastForce = configNumber(cfg.blastForce, 620),
    wallJumpSpeed = configNumber(cfg.wallJumpSpeed, 400),
  }
end
local physicsScale = 1
local fxInstances = {}
local function isWaterAt(tx, ty)
  if tx < 0 or ty < 0 or tx >= Map.width or ty >= Map.height then return false end
  for _, cell in ipairs(entities) do
    if cell.type == 'logic' and cell.subtype == 'water' and
      math.floor(cell.x / Map.tileSize) == tx and math.floor(cell.y / Map.tileSize) == ty then return true end
  end
  local flags = Map.getTileFlags(tx, ty)
  return flags and flags.liquid == true
end
Entities.gemsCollected = 0
Entities.gemsTotal = 0
Entities.gemsRequired = 3
Entities.inventory = {}
Entities.scoreDelta = 0
Entities.coinDelta = 0

function Entities.consumeScoreDelta()
  local delta = Entities.scoreDelta or 0
  Entities.scoreDelta = 0
  return delta
end

function Entities.consumeCoinDelta()
  local delta = Entities.coinDelta or 0
  Entities.coinDelta = 0
  return delta
end

local function resolveTile(entity)
  local tileId = entity.baseTileId or entity.tileId
  local meta = Map.entityAnimationTileMeta[tileId or ''] or Map.entityAnimationTileMeta[entity.tileId or '']
  if not meta then return entity.tileId end
  local states = Map.entityAnimations[meta.parent]
  if not states then return entity.tileId end
  local state = entity.state or meta.state
  local frames = states[state] or states[meta.state] or {}
  if #frames == 0 then return entity.tileId end
  -- Same frame clock as the HTML engine (engine-stomper / engine.js.tpl): 150 ms per frame,
  -- run 150/1.75 ms, props.animationFrameMs overrides; death plays once and holds its last frame.
  local speedMs = tonumber(entity.props and entity.props.animationFrameMs) or 0
  if speedMs <= 0 then speedMs = (state == 'run') and (150 / 1.75) or 150 end
  local step = math.floor((entity.animTimer or 0) * 1000 / speedMs)
  local idx
  if state == 'death' then idx = math.min(step, #frames - 1) else idx = step % #frames end
  return frames[idx + 1] or entity.tileId
end
Entities.resolveTile = resolveTile

local function getFxId(entity, event)
  if event == 'respawn' then
    local v = entity.props and entity.props.respawnFx
    return (v and v ~= '__none__') and v or nil
  end
  local bindings = entity.props and entity.props.fxBindings or {}
  if bindings[event] ~= nil then
    return bindings[event] ~= '__none__' and bindings[event] or nil
  end
  local subtypeDefaults = Map.entityFxDefaults[entity.subtype or ''] or {}
  if subtypeDefaults[event] ~= nil then
    return subtypeDefaults[event] ~= '__none__' and subtypeDefaults[event] or nil
  end
  local typeDefaults = Map.entityFxDefaults[entity.type or ''] or {}
  if typeDefaults[event] ~= nil then
    return typeDefaults[event] ~= '__none__' and typeDefaults[event] or nil
  end
  local projectDefaults = Map.entityFxDefaults['__project__'] or {}
  return projectDefaults[event] ~= '__none__' and projectDefaults[event] or nil
end

local function spawnFx(entity, event)
  local id = getFxId(entity, event)
  local def = id and Map.fxAnimations[id]
  if not def or not def.frames or #def.frames == 0 then return end
  local anchor = def.anchor or 'center'
  local x = entity.x + (entity.w or Map.tileSize) / 2
  local y = entity.y + (anchor == 'bottom' and (entity.h or Map.tileSize) or (entity.h or Map.tileSize) / 2)
  table.insert(fxInstances, {
    frames=def.frames, fps=math.max(1, tonumber(def.fps) or 10), elapsed=0,
    loop=def.loop == true, lifetime=def.loop == true and 2 or (#def.frames / math.max(1, tonumber(def.fps) or 10)),
    x=x, y=y, anchor=anchor, offsetX=tonumber(def.offsetX) or 0, offsetY=tonumber(def.offsetY) or 0,
    sourceTileSize=tonumber(def.sourceTileSize) or 16, flipX=(entity.facing or entity.direction or 1) < 0
  })
  if #fxInstances > 256 then table.remove(fxInstances, 1) end
end

local function updateFx(dt)
  for i = #fxInstances, 1, -1 do
    local fx = fxInstances[i]
    fx.elapsed = fx.elapsed + dt
    if fx.motion then
      fx.motion.vy = fx.motion.vy - fx.motion.gravity * dt
      fx.x = fx.x + fx.motion.vx * Map.tileSize * dt
      fx.y = fx.y - fx.motion.vy * Map.tileSize * dt
    end
    if fx.fall then
      -- Confetti (PR34.25): y-down, per-piece gravity in px/s^2, spin in rad/s.
      fx.fall.vy = fx.fall.vy + fx.fall.g * dt
      fx.rot = (fx.rot or 0) + (fx.spin or 0) * dt
      fx.y = fx.y + fx.fall.vy * dt
    end
    if fx.lifetime and fx.elapsed >= fx.lifetime then table.remove(fxInstances, i) end
  end
end

local function drawFx()
  for _, fx in ipairs(fxInstances) do
    local frame = fx.loop and (math.floor(fx.elapsed * fx.fps) % #fx.frames + 1) or math.min(#fx.frames, math.floor(fx.elapsed * fx.fps) + 1)
    local tileId = fx.frames[frame]
    local sourceW, sourceH = Map.getTileDimensions(tileId)
    local scale = fx.sizeTiles and (fx.sizeTiles * Map.tileSize / math.max(1, sourceW)) or (Map.tileSize / math.max(1, fx.sourceTileSize))
    local width, height = sourceW * scale, sourceH * scale
    local x = fx.x + fx.offsetX * Map.tileSize - width / 2
    local y = fx.y + fx.offsetY * Map.tileSize - (fx.anchor == 'bottom' and height or height / 2)
    local alpha = (fx.fade and fx.lifetime) and math.max(0, 1 - fx.elapsed / fx.lifetime) or 1
    love.graphics.setColor(1, 1, 1, alpha)
    if fx.rot then
      love.graphics.push()
      love.graphics.translate(x + width / 2, y + height / 2)
      love.graphics.rotate(fx.rot)
      Map.drawTile(tileId, -width / 2, -height / 2, width, height)
      love.graphics.pop()
    elseif fx.flipX then
      love.graphics.push()
      love.graphics.translate(x + width, y)
      love.graphics.scale(-1, 1)
      Map.drawTile(tileId, 0, 0, width, height)
      love.graphics.pop()
    else
      Map.drawTile(tileId, x, y, width, height)
    end
  end
  love.graphics.setColor(1, 1, 1, 1)
end

-- Pixel Frog platforms (PR34.22). Mirrors pixel-frog-platforms.js.tpl in the HTML export.
local PF_PLATFORM_DUST = 'pixel-frog-pixel-adventure-other:pfpa:other-dust-particle:frame-01'
local PF_PLATFORM_RESPAWN_DELAY = 2

-- Respawn wait in seconds from props.respawnTime; blank or invalid keeps the default.
local function respawnSeconds(props, fallback)
  local v = props and props.respawnTime
  if v == nil or v == '' then return fallback end
  local n = tonumber(v)
  if n == nil then return fallback end
  return math.max(0, n)
end

-- Mirror of pixelFrogReverseTime in pixel-frog-platforms.js.tpl.
local function pfReverseTime(t, rangeTiles, speedTiles, waitSeconds)
  local range = math.max(1, tonumber(rangeTiles) or 4)
  local speed = math.max(0.1, tonumber(speedTiles) or 5)
  local wait = math.max(0, tonumber(waitSeconds) or 0)
  local travel = range / speed
  local cycle = 2 * (travel + wait)
  local u = t % cycle
  return t + 2 * travel + wait - 2 * u
end

-- Solid block subtypes for platform movement (mirrors the JS collision list; Pixel Frog platforms are excluded).
local PF_SOLID_BLOCK_SUBTYPES = {
  blynken=true, wynken=true, falling_spikes=true, stomper_spike_block=true, stomper_spike_block_up=true,
  stomper_spike_block_down=true, stomper_spike_block_left=true, stomper_spike_block_right=true,
  stomper_shooting_block=true, stomper_shooting_block_up=true, stomper_shooting_block_down=true,
  stomper_shooting_block_left=true, stomper_shooting_block_right=true, steppable_block=true, nod=true,
  coin_block=true, heart_block=true, enemy_block=true, yellow_block=true, spring=true, chain_block=true,
  floating_platform=true, moving_platform=true, stomper_bridge_platform=true, falling_brick_spike=true,
  falling_grey_block=true, grey_brick_block=true, brick_fireball=true, brown_brick_block=true,
  brown_plank_crate=true, brown_planks_crate=true, brown_crate=true, brown_warning_crate=true,
  stomper_crate=true, stomper_breakable_brick=true, yellow_block_ladder=true, conveyor=true,
  switch_block_red=true, switch_block_yellow=true, switch_block_blue=true, switch_block_green=true,
  lock_block_red=true, lock_block_blue=true, lock_block_green=true, lock_block_yellow=true
}

local function pfCellSolid(tx, ty, self)
  local flags = Map.getTileLayerFlags(tx, ty)
  if flags then return flags.solid ~= false end
  for _, b in ipairs(entities) do
    if b ~= self and b.alive ~= false and not b.destroyed then
      local solid = PF_SOLID_BLOCK_SUBTYPES[b.subtype] or (b.subtype == 'stomper_terrain' and not (b.props and b.props.solid == false))
      if solid and math.floor(b.y / Map.tileSize) == ty then
        local ex1 = math.floor(b.x / Map.tileSize)
        local ex2 = math.floor((b.x + b.w - 1) / Map.tileSize)
        if tx >= ex1 and tx <= ex2 then return true end
      end
    end
  end
  return false
end

-- True when the platform would newly enter a solid cell from its last clear spot.
local function pfPlatformBlocked(e, fromX, fromY)
  local ts = Map.tileSize
  local nx0, ny0 = math.floor(e.x / ts), math.floor(e.y / ts)
  local nx1, ny1 = math.floor((e.x + e.w - 0.001) / ts), math.floor((e.y + e.h - 0.001) / ts)
  local ox0, oy0 = math.floor(fromX / ts), math.floor(fromY / ts)
  local ox1, oy1 = math.floor((fromX + e.w - 0.001) / ts), math.floor((fromY + e.h - 0.001) / ts)
  for ty = ny0, ny1 do
    for tx = nx0, nx1 do
      local wasInside = tx >= ox0 and tx <= ox1 and ty >= oy0 and ty <= oy1
      if not wasInside and pfCellSolid(tx, ty, e) then return true end
    end
  end
  return false
end
local PF_TRAPS = 'pixel-frog-pixel-adventure-traps:pfpa:'

local function pfPlatformFrames(subtype, style)
  local frames = {}
  if subtype == 'pf_platform_falling' then
    for i = 1, 4 do frames[#frames+1] = PF_TRAPS .. 'traps-falling-platforms-on-32x10:frame-0' .. i end
    frames[#frames+1] = PF_TRAPS .. 'traps-falling-platforms-off:frame-01'
  else
    local color = style == 'grey' and 'grey' or 'brown'
    for i = 1, 8 do frames[#frames+1] = PF_TRAPS .. 'traps-platforms-' .. color .. '-on-32x8:frame-0' .. i end
  end
  return frames
end

-- 0..1 position on the path: move A to B, wait, move back, wait at A.
local function pfOscillateFraction(range, speed, wait, t)
  local travel = range / speed
  local cycle = 2 * (travel + wait)
  local u = t % cycle
  if u < travel then return u / travel
  elseif u < travel + wait then return 1
  elseif u < 2 * travel + wait then return 1 - (u - travel - wait) / travel
  end
  return 0
end

-- Dust puff from Ray706 Pixel-Adventure src/game.js (falling platform); see PF_PLATFORM_DUST_PARTICLE in the HTML export.
local PF_PLATFORM_DUST_PARTICLE = { yOffset=0.18, originX=1.1, originY=0.2, startLowerTiles=0.5, vy=-4.2, spreadVy=2, spreadVx=0.8, gravity=0.25, life=0.9, sizeTiles=0.24 }

local function pfPlatformDust(e)
  local P = PF_PLATFORM_DUST_PARTICLE
  local ts = Map.tileSize
  local function rnd(spread) return (math.random() - 0.5) * spread end
  if #fxInstances >= 256 then table.remove(fxInstances, 1) end
  table.insert(fxInstances, {
    frames={PF_PLATFORM_DUST}, fps=1, elapsed=0, loop=false, lifetime=P.life,
    x=e.x + e.w / 2 + rnd(P.originX) * ts, y=e.y + e.h / 2 + (P.startLowerTiles - P.yOffset - rnd(P.originY)) * ts,
    motion={vx=rnd(P.spreadVx), vy=P.vy + rnd(P.spreadVy), gravity=P.gravity},
    sizeTiles=P.sizeTiles, fade=true, anchor='center', offsetX=0, offsetY=0, pfParticle=true,
    sourceTileSize=16, flipX=false
  })
end

-- Falling platform timeline: stand 0.5 s, then fall from vy -1 tile/s at 38 tiles/s^2.
-- Returns the number of dust puffs to spawn this step (only while intact).
local function pfFallStep(f, dt, standing, ts, levelH)
  local puffs = 0
  if f.phase == 'on' then
    f.time = f.time + dt
    if standing then f.standTimer = f.standTimer + dt end
    f.dustTimer = f.dustTimer + dt
    while f.dustTimer >= 0.22 do f.dustTimer = f.dustTimer - 0.22; puffs = puffs + 1 end
    if f.standTimer >= 0.5 then f.phase = 'fall'; f.vy = -1 * ts end
  elseif f.phase == 'fall' then
    f.vy = f.vy + 38 * ts * dt
    f.y = f.y + f.vy * dt
    if f.y > levelH + 6 * ts then f.phase = 'gone' end
  end
  return puffs
end

-- Sand, mud and ice blocks (Phase 43). Mirrors pixel-frog-surfaces.js.tpl (speed, drag, sink, 3 x 3 cell draw).
-- Lua has no entity-solid collision: a player landing on a block is held to its top, but its sides are not solid.
local PF_SURFACE_CONTROL = {
  pf_sand={speedScale=0.45, moveScale=0.48, endDrag=1, sinkMax=0.58, sinkRate=0.9},
  pf_mud={speedScale=0.35, moveScale=0.35, endDrag=1, sinkMax=0.8, sinkRate=1.5},
  pf_ice={speedScale=1, moveScale=1, endDrag=0, sinkMax=0, sinkRate=0},
}
local PF_SURFACE_SINK_RECOVERY = 4
local PF_SURFACE_TILES = {
  pf_sand='pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:sand',
  pf_mud='pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:mud',
  pf_ice='pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:ice',
}
local PF_SURFACE_PARTICLES = {
  pf_sand='pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-particle:frame-01',
  pf_mud='pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-mud-particle:frame-01',
  pf_ice='pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-ice-particle:frame-01',
}
local PF_SURFACE_PARTICLE = {sizeTiles=0.5, lifeSeconds=0.6, runInterval=0.15}

-- Block size in tiles from props.width / props.height (whole numbers 1-40, anything else 1).
local function pfSurfaceTiles(props)
  local function clamp(v)
    local n = math.floor(tonumber(v) or 1)
    return math.min(40, math.max(1, n))
  end
  return clamp(props and props.width), clamp(props and props.height)
end

-- Source cell 0-2 for tile i of an n-tile run: edges take the edge cells, inner tiles the middle, a 1-tile run its middle.
local function pfSurfaceCell(i, n)
  if n == 1 then return 1 end
  if i == 0 then return 0 end
  if i == n - 1 then return 2 end
  return 1
end

local function initPixelFrogSurface(e)
  local ts = Map.tileSize
  local w, h = pfSurfaceTiles(e.props)
  e.w, e.h = w * ts, h * ts
  e.pfSurface = {w=w, h=h}
  e.tileId = PF_SURFACE_TILES[e.subtype]
  e.baseTileId = e.tileId
end

local function drawPixelFrogSurface(e)
  local ts = Map.tileSize
  local w, h = e.pfSurface.w, e.pfSurface.h
  for dy = 0, h - 1 do
    for dx = 0, w - 1 do
      Map.drawTileRect(e.tileId, pfSurfaceCell(dx, w) * 16, pfSurfaceCell(dy, h) * 16, 16, 16, e.x + dx * ts, e.y + dy * ts, ts, ts)
    end
  end
end

-- One puff at the feet, motion in tiles/s (y up), as the other FX.
local function pfSurfaceDust(pl, subtype, vx, vy, gravity)
  local ts = Map.tileSize
  local P = PF_SURFACE_PARTICLE
  if #fxInstances >= 256 then table.remove(fxInstances, 1) end
  table.insert(fxInstances, {
    frames={PF_SURFACE_PARTICLES[subtype]}, fps=1, elapsed=0, loop=false, lifetime=P.lifeSeconds,
    x=pl.x + pl.w / 2 + (math.random() - 0.5) * ts * 0.6, y=pl.y + pl.h - ts * 0.2,
    motion={vx=vx, vy=vy, gravity=gravity},
    sizeTiles=P.sizeTiles, fade=true, anchor='center', offsetX=0, offsetY=0, pfParticle=true,
    sourceTileSize=16, flipX=false
  })
end

-- Surface blocks are solid from every side, as in the HTML export. Standing on top is handled below;
-- any other overlap is pushed out along the shallowest axis (sides stop the player, the underside stops a jump).
local function pfSurfaceSolid(pl, e)
  local ox = math.min(pl.x + pl.w - e.x, e.x + e.w - pl.x)
  local oy = math.min(pl.y + pl.h - e.y, e.y + e.h - pl.y)
  if ox <= 0 or oy <= 0 then return end
  -- Feet within 2 px of the top: a landing, so the top check handles it.
  if pl.y + pl.h - e.y <= 2 then return end
  if ox < oy then
    if pl.x + pl.w / 2 < e.x + e.w / 2 then pl.x = e.x - pl.w else pl.x = e.x + e.w end
    pl.vx = 0
  elseif pl.y + pl.h / 2 < e.y + e.h / 2 then
    pl.y = e.y - pl.h
    pl.vy = 0
    pl.grounded = true
  else
    pl.y = e.y + e.h
    if pl.vy < 0 then pl.vy = 0 end
  end
end

-- After Physics.update: stand the player on the block it lands on, sink it, and puff while it moves.
local function updatePixelFrogSurfaceState(pl, dt, keyMoving, fast)
  for _, e in ipairs(entities) do
    if e.pfSurface and e.type == 'obstacle' and e.alive ~= false and not e.destroyed then
      pfSurfaceSolid(pl, e)
    end
  end
  local feet = pl.y + pl.h
  local prevFeet = pl._pfFeet or feet
  local onBlock = nil
  for _, e in ipairs(entities) do
    if e.pfSurface and e.type == 'obstacle' and e.alive ~= false and not e.destroyed then
      local overlapX = pl.x + pl.w > e.x and pl.x < e.x + e.w
      local landing = pl.vy >= 0 and prevFeet <= e.y + 2 and feet >= e.y - 1.5
      local resting = pl._surface == e and pl.vy >= 0 and feet >= e.y - 1.5 and feet <= e.y + 2
      if overlapX and (landing or resting) then onBlock = e; break end
    end
  end
  if onBlock then
    pl.y = onBlock.y - pl.h
    pl.vy = 0
    pl.grounded = true
  end
  pl._surface = onBlock
  pl._pfFeet = pl.y + pl.h
  local ctl = onBlock and PF_SURFACE_CONTROL[onBlock.subtype]
  local sink = pl._pfSink or 0
  if ctl and ctl.sinkMax > 0 then sink = math.min(ctl.sinkMax, sink + ctl.sinkRate * dt)
  else sink = math.max(0, sink - PF_SURFACE_SINK_RECOVERY * dt) end
  pl._pfSink = sink
  if onBlock and ((onBlock.subtype == 'pf_ice' and fast) or (onBlock.subtype ~= 'pf_ice' and keyMoving)) then
    pl._pfDust = (pl._pfDust or 0) - dt
    if pl._pfDust <= 0 then
      pl._pfDust = PF_SURFACE_PARTICLE.runInterval
      pfSurfaceDust(pl, onBlock.subtype, -(pl.facing or 1) * 0.8, 0.8, 4)
    end
  end
end

local function initPixelFrogPlatform(e)
  local ts = Map.tileSize
  local style = (e.props and e.props.style == 'grey') and 'grey' or 'brown'
  local frames = pfPlatformFrames(e.subtype, style)
  local h = e.subtype == 'pf_platform_falling' and ts * 10 / 16 or ts * 8 / 16
  e.w = ts * 2
  e.h = h
  e.y = e.y + ts - h
  local props = e.props or {}
  e.pf = {
    frames=frames, originX=e.x, originY=e.y, time=0,
    range=math.max(1, tonumber(props.range) or 4),
    speed=math.max(0.1, tonumber(props.speed) or 5),
    wait=math.max(0, tonumber(props.waitTime) or 1),
    vertical=props.axis == 'vertical',
    startNeg=props.startDir == 'left' or props.startDir == 'up'
  }
  if e.subtype == 'pf_platform_falling' then
    e.pf.fall = {phase='on', time=0, standTimer=0, vy=0, x=e.x, y=e.y, dustTimer=0}
  end
  e.tileId = frames[1]
  e.baseTileId = frames[1]
end

local function updatePixelFrogPlatform(e, dt, pl, audio)
  local ts = Map.tileSize
  local f = e.pf
  local oldX, oldY = e.x, e.y
  -- A rider stands 4 scaled px into the platform top (2 px lower than before, so the feet sit on the drawn top instead of floating above it).
  local drop = 4 * physicsScale
  -- Exact standing: the player's feet are on the platform (within 1.5 px of the rider height) and their body overlaps the platform.
  local feet = pl and (pl.y + pl.h) or 0
  local standing = pl ~= nil and pl.vy >= 0 and pl.x + pl.w > e.x and pl.x < e.x + e.w
    and feet >= e.y - 1.5 and feet <= e.y + drop + 1.5
  if e.subtype == 'pf_platform_falling' then
    if f.fall.phase == 'gone' then
      if not (e.props and e.props.respawn) then return end
      -- Respawn (props.respawn): back at the spawn cell after props.respawnTime s (default 2), once the player is clear of it.
      f.respawnTimer = (f.respawnTimer or respawnSeconds(e.props, PF_PLATFORM_RESPAWN_DELAY)) - dt
      if f.respawnTimer > 0 then return end
      if pl ~= nil and pl.alive ~= false and Physics.rectsOverlap(pl, {x=f.originX, y=f.originY, w=e.w, h=e.h}) then f.respawnTimer = 0; return end
      f.respawnTimer = nil
      f.fall = {phase='on', time=0, standTimer=0, vy=0, x=f.originX, y=f.originY, dustTimer=0}
      e.x, e.y, e.alive = f.originX, f.originY, true
      e.tileId = f.frames[1]
      spawnFx(e, 'respawn')
      if audio and e.props and e.props.respawnSoundId then audio.play(e.props.respawnSoundId) end
      return
    end
    local puffs = pfFallStep(f.fall, dt, standing, ts, Map.heightPx)
    e.x, e.y = f.fall.x, f.fall.y
    if f.fall.phase == 'on' then
      e.tileId = f.frames[(math.floor(f.fall.time * 8) % 4) + 1]
    else
      e.tileId = f.frames[5]
    end
    for _ = 1, puffs do pfPlatformDust(e) end
    if f.fall.phase == 'gone' then
      e.alive = false
      if not (e.props and e.props.respawn) then e.destroyed = true end
      return
    end
  else
    f.time = f.time + dt
    local travel = (f.startNeg and -1 or 1) * pfOscillateFraction(f.range, f.speed, f.wait, f.time) * f.range * ts
    e.x = f.originX + (f.vertical and 0 or travel)
    e.y = f.originY + (f.vertical and travel or 0)
    if pfPlatformBlocked(e, oldX, oldY) then
      -- Stop and reverse: hold the last clear spot and run the path the other way.
      f.time = pfReverseTime(f.time - dt, f.range, f.speed, f.wait)
      e.x, e.y = oldX, oldY
    end
    e.tileId = f.frames[(math.floor(f.time * 8) % 8) + 1]
  end
  -- Lua has no entity-solid collision, so a player standing here is held to the top
  -- and carried by the platform's movement (HTML uses resolveCollisions for this).
  if standing then
    pl.x = pl.x + (e.x - oldX)
    pl.y = e.y + drop - pl.h
    pl.vy = 0
    pl.grounded = true
  end
end

-- Pixel Frog fan (PR34.18), mirrors createPixelFrogFanState, stepPixelFrogFan and pixelFrogFanPush in pixel-frog-traps.js.tpl.
-- Not solid: it toggles On/Off every period seconds and, while On, lifts and pushes a rider in its column.
-- The JS wind puffs are cosmetic particles and are not drawn here (Lua has no particle system).
-- Kept in one table: the main chunk of entities.lua is at Lua's 200-local limit.
local PFFan = {}
PFFan.cfg = { widthTiles = 1.5, heightTiles = 0.5, defaultPeriod = 5, columnHalfTiles = 1.25, reachTiles = 14, pushXTiles = 30, pushYTiles = 90, fps = 8 }
PFFan.off = PF_TRAPS .. 'traps-fan-off:frame-01'

function PFFan.onFrame(i) return PF_TRAPS .. 'traps-fan-on-24x8:frame-0' .. i end

function PFFan.init(e)
  local ts = Map.tileSize
  local p = e.props or {}
  local period = tonumber(p.period)
  e.pfFan = {on = p.startOn == true, period = (period and period > 0) and period or PFFan.cfg.defaultPeriod, timer = 0, time = 0}
  e.w, e.h = PFFan.cfg.widthTiles * ts, PFFan.cfg.heightTiles * ts
  e.y = e.y + ts - e.h
  e.tileId = e.pfFan.on and PFFan.onFrame(1) or PFFan.off
end

function PFFan.step(st, dt)
  st.time = st.time + dt
  st.timer = st.timer + dt
  while st.timer >= st.period do
    st.timer = st.timer - st.period
    st.on = not st.on
  end
end

-- Velocity change for a rider this step: zero when Off, or when the rider is outside the column or reach.
function PFFan.push(st, fan, rider, ts, dt)
  if not st.on or not rider then return 0, 0 end
  local fanCentreX = fan.x + fan.w / 2
  local riderCentreX = rider.x + rider.w / 2
  if math.abs(riderCentreX - fanCentreX) > PFFan.cfg.columnHalfTiles * ts then return 0, 0 end
  local riderCentreY = rider.y + rider.h / 2
  if riderCentreY > fan.y or riderCentreY < fan.y - PFFan.cfg.reachTiles * ts then return 0, 0 end
  return PFFan.cfg.pushXTiles * ts * dt, -PFFan.cfg.pushYTiles * ts * dt
end

function PFFan.update(e, dt, pl)
  local st = e.pfFan
  local ts = Map.tileSize
  PFFan.step(st, dt)
  e.tileId = st.on and PFFan.onFrame(math.floor(st.time * PFFan.cfg.fps) % 4 + 1) or PFFan.off
  if pl then
    local vx, vy = PFFan.push(st, e, pl, ts, dt)
    pl.vx = pl.vx + vx
    pl.vy = pl.vy + vy
  end
end

-- Pixel Frog saws (PR34.21), mirrors pixel-frog-saws.js.tpl. Not solid; the blade is a circle that hurts on contact.
local PF_SAW_BLADE = 'pixel-frog-pixel-adventure-traps:pfpa:traps-saw-on-38x38:frame-0'
local PF_SAW_CHAIN = 'pixel-frog-pixel-adventure-traps:pfpa:traps-saw-chain:frame-01'
local PF_SAW_DRAW_TILES = 38 / 16
local PF_SAW_HIT_TILES = 0.95
local PF_SAW_LINK_TILES = 0.5
local PF_SAW_FPS = 12

-- Rocky Roads saws share the timing and contact contract with the HTML hazard:
-- straight saws ping-pong on their authored axis, loop saws lap a closed rectangle.
local function pfSawNumber(value, fallback, minV, maxV)
  local n = tonumber(value)
  if value == nil or value == '' or n == nil then return fallback end
  return math.min(maxV, math.max(minV, n))
end

-- Two-argument atan, written out because LOVE's Lua has no math.atan2.
local function pfSawAngle(y, x)
  if x > 0 then return math.atan(y / x) end
  if x < 0 then return math.atan(y / x) + (y >= 0 and math.pi or -math.pi) end
  if y > 0 then return math.pi / 2 end
  if y < 0 then return -math.pi / 2 end
  return 0
end

-- Track in world pixels; the saw's placed centre is the first waypoint.
-- Pixel Frog saw alignment in its cell: top edge, centre (default) or bottom edge.
local function pfSawAnchorY(e, ts)
  local a = e.props and e.props.verticalAlign
  if a == 'top' then return e.y end
  if a == 'bottom' then return e.y + ts end
  return e.y + ts / 2
end

local function pfSawPath(e, ts)
  local p = e.props or {}
  local pts, closed = {}, false
  local ax, ay = e.x + ts / 2, pfSawAnchorY(e, ts)
  if e.subtype == 'pf_saw_loop' then
    local w = pfSawNumber(p.width, 4, 1, 50) * ts
    local h = pfSawNumber(p.height, 3, 1, 50) * ts
    pts = {{x=ax, y=ay}, {x=ax + w, y=ay}, {x=ax + w, y=ay + h}, {x=ax, y=ay + h}}
    closed = true
  else
    local range = pfSawNumber(p.range, 4, 1, 50) * ts
    local vertical = p.axis == 'vertical'
    pts = {{x=ax, y=ay}, {x=ax + (vertical and 0 or range), y=ay + (vertical and range or 0)}}
  end
  local segs, length = {}, 0
  local count = closed and #pts or #pts - 1
  for i = 1, count do
    local a, b = pts[i], pts[(i % #pts) + 1]
    local len = math.sqrt((b.x - a.x) ^ 2 + (b.y - a.y) ^ 2)
    segs[#segs + 1] = {from=a, to=b, len=len, angle=pfSawAngle(b.y - a.y, b.x - a.x), start=length}
    length = length + len
  end
  return {closed=closed, segs=segs, length=length}
end

local function pfSawPointAt(path, s)
  local L = path.length
  local d
  if path.closed and L > 0 then d = s % L else d = math.min(L, math.max(0, s)) end
  local n = #path.segs
  for i, seg in ipairs(path.segs) do
    if d <= seg.start + seg.len or i == n then
      local f = 0
      if seg.len > 0 then f = math.min(1, math.max(0, (d - seg.start) / seg.len)) end
      return {x=seg.from.x + (seg.to.x - seg.from.x) * f, y=seg.from.y + (seg.to.y - seg.from.y) * f, angle=seg.angle}
    end
  end
  return {x=path.segs[1].from.x, y=path.segs[1].from.y, angle=0}
end

local pfSawBlade

local function initPixelFrogSaw(e)
  local ts = Map.tileSize
  local p = e.props or {}
  local isLoop = e.subtype == 'pf_saw_loop'
  local speed
  if isLoop then speed = pfSawNumber(p.speed, 3, 0.1, 30) else speed = pfSawNumber(p.speed, 2, 0.1, 20) end
  local path = pfSawPath(e, ts)
  local count = math.floor(path.length / (PF_SAW_LINK_TILES * ts) + 0.5)
  local links = {}
  for i = 0, count - 1 do links[#links + 1] = pfSawPointAt(path, i * path.length / count) end
  e.pfSaw = {t=0, isLoop=isLoop, speed=speed, path=path, links=links}
  local r = PF_SAW_HIT_TILES * ts
  local blade = pfSawBlade(e)
  e.w, e.h = 2 * r, 2 * r
  e.x, e.y = blade.x - r, blade.y - r
  e.tileId = blade.frame
end

pfSawBlade = function(e)
  local saw = e.pfSaw
  local ts = Map.tileSize
  local s
  if saw.isLoop then
    s = saw.t * saw.speed * ts
  else
    s = ((math.sin(saw.t * saw.speed - math.pi / 2) + 1) / 2) * saw.path.length
  end
  local p = pfSawPointAt(saw.path, s)
  local index = math.floor(saw.t * PF_SAW_FPS) % 8
  return {x=p.x, y=p.y, frame=PF_SAW_BLADE .. tostring(index + 1)}
end

local function updatePixelFrogSaw(e, dt, pl, audio)
  local saw = e.pfSaw
  if not saw then return end
  saw.t = saw.t + dt
  local ts = Map.tileSize
  local blade = pfSawBlade(e)
  local r = PF_SAW_HIT_TILES * ts
  e.x, e.y, e.tileId = blade.x - r, blade.y - r, blade.frame
  if pl and pl.invincible <= 0 then
    local nx = math.max(pl.x, math.min(blade.x, pl.x + pl.w))
    local ny = math.max(pl.y, math.min(blade.y, pl.y + pl.h))
    local dx, dy = blade.x - nx, blade.y - ny
    if dx * dx + dy * dy < r * r then
      pl.invincible = 2
      if audio then audio.play('player_die') end
    end
  end
end

-- Kenney liquid blocks (k16_, kpp_water/kpp_green_sludge, k11_), mirror K16_LIQUID_SUBTYPES / K16_LIQUID_HURTS in rocky-roads-hazards.js.tpl.
-- Lava and green sludge hurt on contact; the other liquids are passive. The top row cycles its frames at 4 fps, rows below use the bottom tile.
local K16_LIQUID_TILES = {
  k16_lava={top={'lava-top'}, bottom='lava-bottom'}, k16_lava_b={top={'lava-top-b'}, bottom='lava-bottom-b'},
  k16_water={top={'water-top'}, bottom='water-bottom'}, k16_water_b={top={'water-top-b'}, bottom='water-bottom-b'},
  k16_oil={top={'oil-top'}, bottom='oil-bottom'}, k16_slime={top={'slime-top'}, bottom='slime-bottom'},
  kpp_water={top={'kenney-pixel-platformer-16:Water-Frame-1', 'kenney-pixel-platformer-16:Water-Frame-2'}, bottom='kenney-pixel-platformer-16:Water-Center'},
  kpp_green_sludge={top={'kenney-pixel-platformer-16:Green-Sludge-Frame-1', 'kenney-pixel-platformer-16:Green-Sludge-Frame-2'}, bottom='kenney-pixel-platformer-16:Green-Sludge-Center'},
  k11_water={top={'water_top'}, bottom='water'}, k11_water_b={top={'water_top_low'}, bottom='water'},
  k11_lava={top={'lava_top'}, bottom='lava'}, k11_lava_b={top={'lava_top_low'}, bottom='lava'}
}
local K16_LIQUID_HURTS = {k16_lava=true, k16_lava_b=true, kpp_green_sludge=true, k11_lava=true, k11_lava_b=true}
local function k16CellCount(value)
  local n = math.floor(tonumber(value) or 1)
  return math.min(40, math.max(1, n))
end

local function drawK16Liquid(e)
  local tiles = K16_LIQUID_TILES[e.subtype]
  if not tiles then return end
  local ts = Map.tileSize
  local clock = (e.liquidClock or 0) * 4
  local topTile = tiles.top[(math.floor(clock) % #tiles.top) + 1]
  for r = 0, e.liquidRows - 1 do
    for c = 0, e.liquidCols - 1 do
      Map.drawTile(r == 0 and topTile or tiles.bottom, e.x + c * ts, e.y + r * ts, ts, ts)
    end
  end
end

local function updateK16Liquid(e, dt, pl, audio)
  e.liquidClock = (e.liquidClock or 0) + dt
  if not K16_LIQUID_HURTS[e.subtype] or not pl or pl.invincible > 0 then return end
  if Physics.rectsOverlap(pl, e) then
    pl.invincible = 2
    spawnFx(pl, 'hurt')
    if audio then audio.play('player_hurt') end
  end
end

local function drawPixelFrogSaw(e)
  local ts = Map.tileSize
  local links = (e.props and e.props.trackVisible == false) and {} or e.pfSaw.links
  for _, link in ipairs(links) do
    love.graphics.push()
    love.graphics.translate(link.x, link.y)
    love.graphics.rotate(link.angle)
    Map.drawTile(PF_SAW_CHAIN, -ts / 4, -ts / 4, ts / 2, ts / 2)
    love.graphics.pop()
  end
  local bs = PF_SAW_DRAW_TILES * ts
  Map.drawTile(e.tileId, e.x + e.w / 2 - bs / 2, e.y + e.h / 2 - bs / 2, bs, bs)
end

-- Pixel Frog save point and trophy (PR34.24 / PR34.25). Mirrors pixel-frog-traps.js.tpl.
local PF_GOAL_SHEET = 'pixel-frog-pixel-adventure-items:pfpa:'
local PF_GOAL_FPS = 20
local PF_GOAL_DRAW_TILES = 4
local PF_SAVE_NO_FLAG = PF_GOAL_SHEET .. 'items-checkpoints-checkpoint-checkpoint-no-flag:frame-01'
local PF_SAVE_OUT, PF_SAVE_IDLE, PF_TROPHY_PRESS = {}, {}, {}
for i = 1, 26 do PF_SAVE_OUT[i] = PF_GOAL_SHEET .. string.format('items-checkpoints-checkpoint-checkpoint-flag-out-64x64:frame-%02d', i) end
for i = 1, 10 do PF_SAVE_IDLE[i] = PF_GOAL_SHEET .. string.format('items-checkpoints-checkpoint-checkpoint-flag-idle-64x64:frame-%02d', i) end
local PF_TROPHY_IDLE = PF_GOAL_SHEET .. 'items-checkpoints-end-end-idle:frame-01'
for i = 1, 8 do PF_TROPHY_PRESS[i] = PF_GOAL_SHEET .. string.format('items-checkpoints-end-end-pressed-64x64:frame-%02d', i) end
local PF_TROPHY_BODY_W, PF_TROPHY_BODY_H = 2.125, 2.75
local PF_TROPHY_EXIT_DELAY = 2.5
local PF_CONFETTI_COUNT, PF_CONFETTI_LIFE = 96, 5.5
local PF_CONFETTI_ABOVE = {7.4, 11.6}
local PF_CONFETTI_SPREAD = 11
local PF_CONFETTI_GRAVITY = {3.5, 5.5}
local PF_CONFETTI_SPIN, PF_CONFETTI_SIZE = 4, 0.5
local PF_CONFETTI_TILES = {}
for i = 1, 6 do PF_CONFETTI_TILES[i] = string.format('pixel-frog-pixel-adventure-other:pfpa:other-confetti-16x16:frame-%02d', i) end
local PF_PARTICLE_CAP = 180

-- Dust and confetti share one cap; the oldest pfParticle entries go first.
local function pfCapParticles()
  local count = 0
  for _, fx in ipairs(fxInstances) do if fx.pfParticle then count = count + 1 end end
  local i = 1
  while count > PF_PARTICLE_CAP and i <= #fxInstances do
    if fxInstances[i].pfParticle then table.remove(fxInstances, i); count = count - 1 else i = i + 1 end
  end
end

-- One burst over the player's head (createPixelFrogConfettiBurst). Pieces fall y-down with their own gravity.
local function spawnPixelFrogConfetti(pl)
  local ts = Map.tileSize
  local cx = pl.x + pl.w / 2
  for i = 1, PF_CONFETTI_COUNT do
    local above = PF_CONFETTI_ABOVE[1] + math.random() * (PF_CONFETTI_ABOVE[2] - PF_CONFETTI_ABOVE[1])
    local gTiles = PF_CONFETTI_GRAVITY[1] + math.random() * (PF_CONFETTI_GRAVITY[2] - PF_CONFETTI_GRAVITY[1])
    table.insert(fxInstances, {
      frames=PF_CONFETTI_TILES, fps=8, elapsed=0, loop=true, lifetime=PF_CONFETTI_LIFE,
      x=cx + (math.random() * 2 - 1) * PF_CONFETTI_SPREAD * ts, y=pl.y - above * ts,
      fall={vy=0, g=gTiles * ts}, spin=(math.random() * 2 - 1) * PF_CONFETTI_SPIN, rot=math.random() * math.pi * 2,
      sizeTiles=PF_CONFETTI_SIZE, fade=true, anchor='center', offsetX=0, offsetY=0,
      sourceTileSize=16, flipX=false, pfParticle=true
    })
  end
  pfCapParticles()
end

-- Save point (stepPixelFrogSavePoint): the flag stays down until the checkpoint is active, then Flag Out once, then Flag Idle.
local function updatePixelFrogSavePoint(e, dt, pl)
  if pl and Entities.activeCheckpoint ~= e and Physics.rectsOverlap(pl, e) then
    Entities.activeCheckpoint = e
    Entities.spawnPoint = {x=pl.x, y=pl.y}
  end
  if Entities.activeCheckpoint == e and not e._pfSaveStarted then
    e._pfSaveStarted = true
    e._pfSaveTimer = 0
  end
  if e._pfSaveStarted then e._pfSaveTimer = (e._pfSaveTimer or 0) + dt end
  if not e._pfSaveStarted then
    e.tileId = PF_SAVE_NO_FLAG
    return
  end
  local t = e._pfSaveTimer or 0
  local outSeconds = #PF_SAVE_OUT / PF_GOAL_FPS
  if t < outSeconds then
    e.tileId = PF_SAVE_OUT[math.min(#PF_SAVE_OUT, math.floor(t * PF_GOAL_FPS) + 1)]
  else
    e.tileId = PF_SAVE_IDLE[math.floor((t - outSeconds) * PF_GOAL_FPS) % #PF_SAVE_IDLE + 1]
  end
end

-- Trophy top contact (pixelFrogTrophyTopContact): the player is falling or resting on the top edge.
local function pfGoalTopContact(e, pl)
  if not pl or (pl.vy or 0) < 0 then return false end
  if math.abs(pl.y + pl.h - e.y) > Map.tileSize * 0.25 then return false end
  local inset = Map.tileSize * 0.25
  return pl.x + pl.w > e.x + inset and pl.x < e.x + e.w - inset
end

-- Trophy body is solid (pixelFrogTrophyCoversCell): land on top, push out of the sides and underside.
local function pfTrophySolid(pl, e, dt)
  if not pl or pl.alive == false then return end
  local ox = math.min(pl.x + pl.w - e.x, e.x + e.w - pl.x)
  local oy = math.min(pl.y + pl.h - e.y, e.y + e.h - pl.y)
  if ox <= 0 or oy <= 0 then return end
  local vy = pl.vy or 0
  local feetBefore = pl.y + pl.h - vy * dt
  if vy >= 0 and feetBefore <= e.y + 2 then
    pl.y = e.y - pl.h; pl.vy = 0; pl.grounded = true
  elseif ox < oy then
    if pl.x + pl.w / 2 < e.x + e.w / 2 then pl.x = e.x - pl.w else pl.x = e.x + e.w end
    pl.vx = 0
  elseif pl.y + pl.h / 2 < e.y + e.h / 2 then
    pl.y = e.y - pl.h; pl.vy = 0; pl.grounded = true
  else
    pl.y = e.y + e.h
    if pl.vy < 0 then pl.vy = 0 end
  end
end

-- Trophy (stepPixelFrogTrophy): a touch starts End (Pressed) once, one confetti burst and the exit timer, and freezes input.
local function updatePixelFrogTrophy(e, dt, pl)
  pfTrophySolid(pl, e, dt)
  local contact = pfGoalTopContact(e, pl)
  if contact and not e._pfTouch then
    e._pfTouch = true
    e._pfTimer = 0
    e._pfExitIn = PF_TROPHY_EXIT_DELAY
    Entities.trophyFrozen = true
    spawnPixelFrogConfetti(pl)
  elseif not contact then
    e._pfTouch = false
  end
  if e._pfTimer then e._pfTimer = e._pfTimer + dt end
  if e._pfExitIn and e._pfExitIn > 0 then e._pfExitIn = math.max(0, e._pfExitIn - dt) end
  local i = e._pfTimer and math.floor(e._pfTimer * PF_GOAL_FPS) or nil
  if i and i < #PF_TROPHY_PRESS then e.tileId = PF_TROPHY_PRESS[i + 1] else e.tileId = PF_TROPHY_IDLE end
  -- Exit is ready once the delay has run and the player overlaps the body. Lua has no level change yet, so this only records it.
  if e._pfExitIn == 0 and not e._pfExited and pl and Physics.rectsOverlap(pl, e) then
    e._pfExited = true
    Entities.trophyExited = e
  end
end

-- Art is 4x4 tiles: the save point centred on its cell, the trophy centred on its body and bottom-aligned (same as the HTML renderer).
local function drawPixelFrogGoal(e)
  local ts = Map.tileSize
  local s = PF_GOAL_DRAW_TILES * ts
  if e.subtype == 'pf_trophy' then
    Map.drawTile(e.tileId, e.x + (e.w - s) / 2, e.y + e.h - s, s, s)
  else
    Map.drawTile(e.tileId, e.x + ts / 2 - s / 2, e.y + ts - s, s, s)
  end
end

-- Mirrors engine-rules.js.tpl getDropDirection: the resolved drop direction, defaulting to 'down'.
local DROP_DIRECTIONS = { down = true, up = true, left = true, right = true }
local function dropDirection(e)
  local d = e._dropDirection or (e.props and e.props.dropDirection) or e.dropDirection
  if DROP_DIRECTIONS[d] then return d end
  return 'down'
end

function Entities.load()
  Entities.gemsCollected = 0
  Entities.inventory = {}
  Entities.flags = {}
  Entities.scoreDelta = 0
  Entities.coinDelta = 0
  Entities.pendingLevelId = nil
  Entities.levelError = nil
  Entities.clearedLevelIds = Entities.clearedLevelIds or {}
  Entities.currentLevelId = ${luaStartLevelId(mapData)}
  Entities.buildLevel(${luaTableFromJson(mapData.entities || [])})
end

-- Builds one level's entities from its definition list. Level switches call this; inventory, flags and gems collected carry over.
function Entities.buildLevel(defs)
  bombs = {}
  shakeTimer = 0
  entities = {}
  player = nil
  fxInstances = {}
  Entities.gemsTotal = 0
  Entities.gemsRequired = 3
  Entities.trophyFrozen = false
  Entities.trophyExited = nil
  Entities.activeCheckpoint = nil
  Entities.spawnPoint = nil
  Entities.levelExit = nil
  Entities.bombSounds = {}
  local ts = Map.tileSize
  physicsScale = ts / 32
  -- A new level starts unrotated (engine-level.js.tpl).
  Entities.levelRotation = 0
  Entities.rotationTransition = nil
  Entities._interactionLock = false
  Entities.gravityDirection = {x = 0, y = GRAVITY * physicsScale}
  for _, def in ipairs(defs) do
    local e = {
      id=def.id, type=def.type, subtype=def.subtype or '',
      x=def.x*ts, y=def.y*ts, w=ts, h=ts,
      vx=0, vy=0, grounded=false,
      alive=true, collected=false, destroyed=false,
      direction=def.props and def.props.direction or 1, timer=0, animTimer=0,
      state=def.state or 'idle', props=def.props or {},
      tileId=def.tileId, baseTileId=def.tileId, _variantKey=def.tileId, isPhysicsDrop=def.isPhysicsDrop == true
    }
    -- Track saws are obstacles in the editor but enemies in the JS runtime (engine-level.js.tpl): hazard riders.
    if e.type == 'obstacle' and e.subtype == 'track_saw' then e.isTrackSaw = true; e.isHazard = true; e.state = 'walk' end
    -- Timed hazards are obstacles in the editor but enemies in the JS runtime (engine-level.js.tpl hazardSubtypes -> this.enemies).
    if e.type == 'obstacle' and (e.subtype == 'pop_up_spikes' or e.subtype == 'lava_fireball') then e.isHazardEnemy = true; e.isHazard = true end
    -- Kenney blockers are tall segmented enemies in the JS runtime (engine-level.js.tpl SEGMENTED_ENEMY_SUBTYPES): the segments set the height and the base stays on the floor.
    if e.type == 'enemy' and (e.subtype == 'kenney16_blocker' or e.subtype == 'kenney16_hill_poker' or e.subtype == 'kenney16_red_hot_poker') then
      local s = (e.props or {}).segments
      if type(s) ~= 'number' or s ~= s or s == 0 then s = 2 end
      s = math.max(1, math.min(4, math.floor(s + 0.5)))
      e._segments = s; e._full = (s + 1) * ts; e._baseY = e.y + e.h
      e._popT = 0; e._faceTimer = 0; e._walkPhase = 0
      e.isHazard = true; e.state = 'idle'
      if e.subtype == 'kenney16_blocker' then
        e.h = e._full; e.y = e._baseY - e._full
      else
        e.h = 0; e.y = e._baseY
      end
    end
    if e.type == 'obstacle' and string.match(e.subtype, '^pf_platform_') then initPixelFrogPlatform(e) end
    if e.type == 'obstacle' and PF_SURFACE_CONTROL[e.subtype] then initPixelFrogSurface(e) end
    if e.type == 'obstacle' and string.match(e.subtype, '^pf_saw_') then initPixelFrogSaw(e) end
    if e.type == 'obstacle' and e.subtype == 'pf_fan' then PFFan.init(e) end
    if e.type == 'goalpost' and e.subtype == 'pf_trophy' then e.w = PF_TROPHY_BODY_W * ts; e.h = PF_TROPHY_BODY_H * ts; e.y = e.y + ts - e.h end
    if e.type == 'obstacle' and K16_LIQUID_TILES[e.subtype] then
      e.liquidCols = k16CellCount(e.props.width)
      e.liquidRows = k16CellCount(e.props.height)
      e.w, e.h = e.liquidCols * ts, e.liquidRows * ts
    end
    -- Hazard origins (engine-level.js.tpl): lava fireballs jump from their placed cell, pop-up spikes retract into it.
    if e.subtype == 'lava_fireball' then e._originY = e.y; e._timer = 0; e._origin = {x=e.x, y=e.y} end
    if e.subtype == 'pop_up_spikes' then e._popUpOrigin = {x=e.x, y=e.y}; e._popUpDirection = dropDirection(e); e._popUpAmount = 0 end
    if e.type == 'enemy' and e.props.respawn and not e._segments then
      local snap = {}
      for k,v in pairs(e) do snap[k]=v end
      snap.props={}
      for k,v in pairs(e.props) do snap.props[k]=v end
      e.respawnSnap=snap
    end
    if def.type == 'spawnpoint' then
      player = {id=e.id, subtype=e.subtype, props=e.props, x=e.x, y=e.y, w=ts*0.8, h=ts*0.9, vx=0, vy=0, grounded=false, facing=1, invincible=0, starTime=0, tileId=e.tileId, baseTileId=e.tileId, state='idle', animTimer=0}
    else
      table.insert(entities, e)
    end
  end
  if not player then player = {x=ts, y=(Map.height-3)*ts, w=Map.tileSize*0.8, h=Map.tileSize*0.9, vx=0, vy=0, grounded=false, facing=1, invincible=0, props={}, state='idle', animTimer=0} end
  player._cfg = characterConfig(player)
  for _, e in ipairs(entities) do
    if e.type == 'item' and e.subtype == 'stomper_gem' then Entities.gemsTotal = Entities.gemsTotal + 1 end
    if e.type == 'obstacle' and e.subtype == 'stomper_crate' then
      Entities.gemsTotal = Entities.gemsTotal + math.max(0, tonumber(e.props.gemsSpawn) or 3)
    elseif e.type == 'obstacle' and e.props.contents == 'stomper_gem' then
      Entities.gemsTotal = Entities.gemsTotal + 1
    elseif e.type == 'goalpost' and e.subtype == 'stomper_door' then
      Entities.gemsRequired = math.max(0, tonumber(e.props.requiredGems) or 3)
    end
  end
  Entities.gemsRequired = math.max(Entities.gemsRequired, Entities.gemsTotal)
end

function Entities.getPlayer() return player end
function Entities.getEntities() return entities end
function Entities.getFx() return fxInstances end

-- Stomper player modes (PR-014): mirrors engine-stomper.js.tpl updateStomperMovement / stomperAttack /
-- stomperCollateral / damagePlayer. Non-Stomper players never reach this code.
-- Per-player speeds come from characterConfig (HTML engine-stomper.js.tpl reads cfg.dashSpeed etc.).
local STOMPER = { duckChargeSeconds = 0.55 }
local STOMPER_BREAKABLE = { stomper_crate = true, stomper_breakable_brick = true }

local function breakStomperBlock(e, audio)
  e.destroyed = true
  spawnFx(e, 'break')
  if audio then audio.play('block_smash') end
  local count = e.subtype == 'stomper_crate' and math.max(0, math.min(20, tonumber(e.props.gemsSpawn) or 3)) or 0
  local launch = {{-120,-220},{120,-220},{0,-300}}
  for i=1,count do
    local impulse = launch[(i-1) % #launch + 1]
    table.insert(entities, {type='item', subtype='stomper_gem', x=e.x, y=e.y-Map.tileSize*0.4, w=Map.tileSize, h=Map.tileSize, vx=impulse[1], vy=impulse[2], grounded=false, alive=true, isPhysicsDrop=true, settled=false, collected=false, animTimer=0, state='spin', tileId='Stomper_Object_gems_gem1', baseTileId='Stomper_Object_gems_gem1', props={score=200}})
  end
end

-- Mirrors engine-rules.js.tpl isIndestructibleSpike for enemies (spike sherpa slimes take attacks).
-- The Rocky Roads hazard test (rrIsHazard) has no Lua side: those subtypes are unsupported in the export.
local INDESTRUCTIBLE_SPIKE_SUBTYPES = { falling_spikes = true, pop_up_spikes = true, falling_brick_spike = true, slime_spike = true, spiny = true }
local function isIndestructibleSpike(e)
  if string.match(e.subtype or '', '^rr_spike_sherpa_slime') then return false end
  local sub = e.subtype or ''
  return sub == 'chain_block' or INDESTRUCTIBLE_SPIKE_SUBTYPES[sub] or string.find(sub, 'spike', 1, true) ~= nil
    or string.find(e.tileId or '', 'spike', 1, true) ~= nil
end

${buildLuaEnemyLifecycle(mapData)}

-- Segmented enemies (kenney16_blocker) read their interaction cells from the Enemies sheet (JS engine-rules.js.tpl
-- SEGMENTED_ENEMY_SUBTYPES and the default rows; the blocker's are copied here). The stun is 1.25 s (JS stunStomperEnemy).
local SEGMENT_VERDICTS = {
  kenney16_blocker = { power_stomp='none', stomp_above='daze', spin='none', spin_jump='none', charged_blast_below='none', wall_spin='none', star='defeat', bump_block='none', stomp_collateral='none' },
  kenney16_hill_poker = { power_stomp='none', stomp_above='none', spin='none', spin_jump='none', charged_blast_below='none', wall_spin='none', star='defeat', bump_block='none', stomp_collateral='none' },
  kenney16_red_hot_poker = { power_stomp='none', stomp_above='none', spin='none', spin_jump='none', charged_blast_below='none', wall_spin='none', star='defeat', bump_block='none', stomp_collateral='none' },
}
${buildLuaFamilyRules(mapData)}
local SEGMENTED_ENEMY_HITS = 3
local function segmentVerdict(e, key)
  local row = SEGMENT_VERDICTS[e.subtype]
  local custom = FAMILY_OVERRIDES.enemies or {}
  return (custom[e.subtype] or {})[key] or (custom['*'] or {})[key] or (row and row[key]) or 'none'
end
-- Star verdict (JS interactionEnemyVerdict with 'star'). Segmented enemies read their row. Other enemies default to
-- 'defeat' (engine-rules.js.tpl '*' row) unless their own row says 'none' for star (the rows engine-rules.js.tpl 172-186).
local STAR_STOMPER_SUBTYPES = { stomper_walker = true, stomper_flyer = true }
local STAR_NONE_SUBTYPES = { track_saw = true, blynken = true, wynken = true, falling_spikes = true, pop_up_spikes = true,
  steppable_block = true, nod = true, chain_block = true, floating_platform = true, moving_platform = true,
  falling_brick_spike = true, falling_grey_block = true, lava_fireball = true, brick_fireball = true }
local function starVerdict(e)
  if e._segments then return segmentVerdict(e, 'star') end
  local obstacles=FAMILY_OVERRIDES.obstacles or {}
  if e.type == 'obstacle' and (STAR_NONE_SUBTYPES[e.subtype] or obstacles[e.subtype]) then
    return (obstacles[e.subtype] or {}).star or (obstacles['*'] or {}).star or 'none'
  end
  return familyVerdict(e, 'star')
end
-- JS interactionEnemyKey: a stomp is power_stomp; anything from above is stomp_above; a blast from below is charged_blast_below.
local function segmentAttackKey(p, e, attackType)
  if attackType == 'stomp' then return 'power_stomp' end
  if p.y + p.h <= e.y + e.h * 0.5 then return 'stomp_above' end
  if attackType == 'spin_jump' and e.y + e.h <= p.y + Map.tileSize * 0.5 then return 'charged_blast_below' end
  return attackType
end
local function stunSegment(e)
  e._stunned = true
  e._stunTimer = 1.25
  e.vx = 0; e.vy = 0
  e.state = 'stunned'
end
-- JS segmentedEnemyDefeated (no star here): counts a hit and returns true when it defeats the enemy.
local function segmentHit(e)
  e._hits = (e._hits or 0) + 1
  e._angryTimer = 0.8
  return e._hits >= SEGMENTED_ENEMY_HITS
end
-- JS jumpOnEnemy for a segmented enemy: the stomp_above cell dazes it, or counts a hit (JS does not kill here).
local function jumpOnSegment(e)
  local verdict = segmentVerdict(e, 'stomp_above')
  if verdict == 'daze' then stunSegment(e)
  elseif verdict == 'defeat' then segmentHit(e) end
end

local function stomperWallDirection(p)
  local ts = Map.tileSize
  local topRow = math.floor((p.y + p.h * 0.25) / ts)
  local bottomRow = math.floor((p.y + p.h * 0.75) / ts)
  local leftCol = math.floor((p.x - 1) / ts)
  local rightCol = math.floor((p.x + p.w + 1) / ts)
  local function solidAt(c, r)
    local f = Map.getTileFlags(c, r)
    return f ~= nil and (f.solid ~= false or (f.shape ~= nil and f.shape ~= 'none'))
  end
  for row = topRow, bottomRow do
    if solidAt(leftCol, row) then return -1 end
    if solidAt(rightCol, row) then return 1 end
  end
  return 0
end

-- Attack hitboxes as in stomperAttack. Breakable blocks break and enemies are defeated;
-- each target is hit once per mode. A defeated enemy ends the attack, as in the HTML engine.
local function stomperAttack(p, direction, attackType, audio)
  local allowed = attackType == 'spin' or attackType == 'stomp' or attackType == 'spin_jump' or attackType == 'wall_spin'
  if p.subtype ~= 'player_stomper' or not allowed or
      ((attackType == 'spin' or attackType == 'wall_spin') and direction ~= 'left' and direction ~= 'right') or
      (attackType == 'stomp' and direction ~= 'down') or (attackType == 'spin_jump' and direction ~= 'up') then return false end
  local ts = Map.tileSize
  local range = ts * 0.7
  local hb
  if attackType == 'spin_jump' then hb = {x=p.x-range, y=p.y-range, w=p.w+range*2, h=p.h+range}
  elseif direction == 'left' then hb = {x=p.x-range, y=p.y+p.h*0.15, w=range, h=p.h*0.7}
  elseif direction == 'right' then hb = {x=p.x+p.w, y=p.y+p.h*0.15, w=range, h=p.h*0.7}
  elseif direction == 'up' then hb = {x=p.x+p.w*0.15, y=p.y-range, w=p.w*0.7, h=range}
  else hb = {x=p.x+p.w*0.15, y=p.y+p.h, w=p.w*0.7, h=range} end
  p._stomperAttackTargets = p._stomperAttackTargets or {}
  local targets = p._stomperAttackTargets
  local hit = false
  -- As in HTML: every breakable block in the hitbox breaks first, then the first enemy is defeated.
  for _, e in ipairs(entities) do
    if not targets[e] and e.type == 'obstacle' and STOMPER_BREAKABLE[e.subtype] and not e.destroyed and Physics.rectsOverlap(hb, e) then
      targets[e] = true
      breakStomperBlock(e, audio)
      hit = true
    end
  end
  for _, e in ipairs(entities) do
    if not targets[e] and e.type == 'enemy' and e.alive and e.subtype ~= 'stomper_projectile' and Physics.rectsOverlap(hb, e) then
      if isIndestructibleSpike(e) and e.subtype ~= 'slime_spike' and e.subtype ~= 'slime_fire' then
        -- Indestructible hazards ignore attacks, including a powered star spin.
      elseif e._segments then
        -- JS stomperAttack: the sheet decides daze, miss (angry) or a counted defeat hit. Segmented enemies are not
        -- deduped per attack, as in JS, so a blast that keeps touching them re-dazes them.
        local starOn = (p.starTime or 0) > 0
        local verdict = segmentVerdict(e, segmentAttackKey(p, e, attackType))
        -- JS interactionEnemyVerdict(starActive): a star turns a 'none' cell into 'defeat' when the star row is 'defeat'.
        if verdict == 'none' and starOn and starVerdict(e) == 'defeat' then verdict = 'defeat' end
        if verdict == 'daze' then stunSegment(e)
        elseif verdict == 'none' then e._angryTimer = 0.8
        elseif verdict == 'defeat' then
          -- JS segmentedEnemyDefeated: a star defeats at once and does not count a hit.
          if starOn or segmentHit(e) then defeatEnemy(e, audio); return true end
          hit = true
        end
      else
        local verdict = familyVerdict(e, segmentAttackKey(p, e, attackType))
        if verdict == 'none' and (p.starTime or 0) > 0 and familyVerdict(e, 'star') == 'defeat' then verdict = 'defeat' end
        if verdict == 'defeat' then
          targets[e] = true
          defeatEnemy(e, audio)
          return true
        end
      end
    end
  end
  return hit
end

-- A landing power stomp also defeats enemies on the columns directly beside it.
local function stomperCollateral(p, audio)
  local ts = Map.tileSize
  local col = math.floor((p.x + p.w / 2) / ts)
  for _, side in ipairs({-1, 1}) do
    local zx, zy, zw, zh = (col + side) * ts, p.y, ts, p.h
    for _, e in ipairs(entities) do
      if e.type == 'enemy' and e.alive and e.subtype ~= 'stomper_projectile' then
        local overlapsX = e.x < zx + zw and e.x + e.w > zx
        local overlapsY = e.y < zy + zh + 4 and e.y + e.h > zy - 4
        if overlapsX and overlapsY then
          if e._segments then
            local verdict = segmentVerdict(e, 'stomp_collateral')
            if verdict == 'daze' then stunSegment(e) elseif verdict == 'defeat' then defeatEnemy(e, audio) end
          elseif familyVerdict(e, 'stomp_collateral') == 'defeat' then
            defeatEnemy(e, audio)
          end
        end
      end
    end
  end
end

-- Runs one frame of the Stomper mode machine. Sets vx/vy/state and the mode fields; gravity and
-- wall-slide caps are applied here because the Stomper branch replaces the generic movement.
local function stomperMovement(p, dt, left, right, jump, down, audio)
  local ps = physicsScale
  local cfg = p._cfg or characterConfig(p)
  local ts = Map.tileSize
  local prev = p._stomperControls or {}
  p._stomperControls = {left=left, right=right, down=down, jump=jump}
  local leftP = left and not prev.left
  local rightP = right and not prev.right
  local downP = down and not prev.down
  local jumpP = jump and not prev.jump
  local wall = stomperWallDirection(p)
  local mode = p._stomperMode or 'normal'
  local modeTime = tonumber(p._stomperModeTime) or 0
  local handled = false
  local gravity = true

  -- HTML engine-player.js.tpl: a grounded jump sets vx = -gravityX * jumpSpeed (0 under down gravity), so the walk pauses for that frame.
  local jumpedThisFrame = jump and p.grounded and not down
  if jumpedThisFrame then
    p.vx = 0
    p.vy = cfg.jumpForce * ps; p.grounded = false
  end

  if mode ~= 'normal' then
    modeTime = modeTime - dt
    if mode == 'dash' then
      local dir = p._stomperModeDirection or p.facing or 1
      p.vx = dir * cfg.dashSpeed * ps; p.facing = dir
      stomperAttack(p, dir > 0 and 'right' or 'left', 'spin', audio)
      p.state = 'roll'; handled = true
      if wall == dir or modeTime <= 0 then mode = 'normal' end
    elseif mode == 'stomp' then
      if p.grounded then
        stomperCollateral(p, audio)
        p._stompImpact = true
        mode = 'normal'
      else
        p.vx = p.vx * (0.35 ^ (dt * 60))
        p.vy = cfg.stompSpeed * ps
        stomperAttack(p, 'down', 'stomp', audio)
        p.state = 'roll'; handled = true; gravity = false
      end
    elseif mode == 'spin_jump' then
      p.vx = p.vx * (0.55 ^ (dt * 60))
      p.vy = -cfg.blastForce * ps
      stomperAttack(p, 'up', 'spin_jump', audio)
      p.state = 'spin_jump'; handled = true; gravity = false
      if p.y < (p._stomperSpinJumpStartY or p.y) - ts * 3 or p.grounded or modeTime <= 0 then mode = 'normal' end
    elseif mode == 'wall_jump' then
      local dir = p._stomperModeDirection or 1
      p.vx = p.vx * (0.95 ^ (dt * 60))
      if p.vy < 0 then p.vy = p.vy - 0.5 * GRAVITY * ps * dt end
      p.facing = dir
      p.state = 'roll'
      if wall ~= 0 then stomperAttack(p, wall > 0 and 'right' or 'left', 'wall_spin', audio) end
      if downP and not p.grounded then
        mode = 'normal'
      else
        handled = true
        if p.grounded or (wall ~= 0 and p.vy > 0) or modeTime <= 0 then mode = 'normal' end
      end
    elseif mode == 'hurt' then
      -- HTML runs the shared walk/drag step before this hurt decay, so hurt keeps walk input and resistance drag too.
      if jumpedThisFrame then
        -- The grounded jump owns vx this frame.
      elseif left then p.vx = -cfg.walkSpeed * ps; p.facing = -1
      elseif right then p.vx = cfg.walkSpeed * ps; p.facing = 1
      else p.vx = p.vx * cfg.resistance ^ (dt * 60) end
      p.vx = p.vx * (0.2 ^ (dt * 60))
      p.state = 'hurt'; handled = true
      if (p.grounded and p.vy >= 0) or modeTime <= 0 then mode = 'normal' end
    end
    p._stomperModeTime = math.max(0, modeTime)
  end

  if mode == 'normal' and not handled then
    if p.grounded and down then
      p._stomperDuckCharge = (p._stomperDuckCharge or 0) + dt
      -- Gravity stays on while ducking: collision resets vy each frame, which keeps the player grounded.
      p.vx = 0
      local charged = p._stomperDuckCharge >= STOMPER.duckChargeSeconds
      if charged and jumpP then
        mode = 'spin_jump'; modeTime = 0.42
        p._stomperSpinJumpStartY = p.y
        p._stomperModeTime = modeTime
        p._stomperAttackTargets = {}
        p.vy = -cfg.blastForce * ps; p.grounded = false
        stomperAttack(p, 'up', 'spin_jump', audio)
        p.state = 'spin_jump'; gravity = false
      else
        p.state = charged and 'duck_charged' or 'duck'
      end
    else
      p._stomperDuckCharge = 0
      if jumpedThisFrame then
        -- The grounded jump owns vx this frame (HTML: the walk is the else-branch of the jump).
      elseif left then p.vx = -cfg.walkSpeed * ps; p.facing = -1
      elseif right then p.vx = cfg.walkSpeed * ps; p.facing = 1
      else p.vx = p.vx * cfg.resistance ^ (dt * 60) end
      if not p.grounded and downP then
        mode = 'stomp'; p._stomperAttackTargets = {}; modeTime = 1.5
        p._stomperModeTime = modeTime
        p.vx = 0; p.vy = cfg.stompSpeed * ps; gravity = false
        stomperAttack(p, 'down', 'stomp', audio)
        p.state = 'roll'
      elseif not p.grounded and jumpP and wall ~= 0 then
        mode = 'wall_jump'; p._stomperAttackTargets = {}; modeTime = 3
        p._stomperModeTime = modeTime
        p._stomperModeDirection = -wall
        p.vx = p._stomperModeDirection * cfg.wallJumpSpeed * ps
        p.vy = -200 * ps
        p.facing = p._stomperModeDirection
        p.state = 'roll'
      else
        p._stomperDashTapTime = math.max(0, (p._stomperDashTapTime or 0) - dt)
        local tapped = rightP and 1 or (leftP and -1 or 0)
        if p.grounded and tapped ~= 0 then
          if p._stomperDashTapDirection == tapped and p._stomperDashTapTime > 0 then
            mode = 'dash'; modeTime = 0.28
            p._stomperAttackTargets = {}
            p._stomperModeTime = modeTime
            p._stomperModeDirection = tapped
            p.vx = tapped * cfg.dashSpeed * ps; p.facing = tapped
            stomperAttack(p, tapped > 0 and 'right' or 'left', 'spin', audio)
            p.state = 'roll'
          else
            p._stomperDashTapDirection = tapped
            p._stomperDashTapTime = 0.34
          end
        end
        if mode == 'normal' then
          if not p.grounded then
            p.state = (wall ~= 0 and p.vy > 0) and 'wall' or (p.vy < 0 and 'jump' or 'fall')
            if wall ~= 0 and p.vy > 0 then p.facing = -wall end
          elseif left or right then p.state = 'run'
          else p.state = 'idle' end
        end
      end
    end
  end

  if gravity then p.vy = math.min(p.vy + GRAVITY * ps * dt, 800 * ps) end
  -- Wall slide caps the fall at 40 units (20 px/s at 16px tiles).
  if mode == 'normal' and not p.grounded and wall ~= 0 and p.vy > 0 then p.vy = math.min(p.vy, 40 * ps) end
  if mode == 'normal' and p.grounded and not down then p._stomperDuckCharge = 0 end
  p._stomperMode = mode
  if mode == 'normal' then p._stomperModeTime = 0 end
end

-- PR61.3 paired doors and invisible paired warps: the HTML handlePairedDoor (engine-level.js.tpl) and
-- checkInvisibleWarpCollisions (engine-collisions.js.tpl). The player is moved to the target and the jump is locked.
local function findEntityById(id)
  if id == nil or id == '' then return nil end
  for _, e in ipairs(entities) do
    if e.id == id then return e end
  end
  return nil
end

-- Kenney16 flags have a tall hitbox above their cell (HTML checkGoalpostCollisions); other goalposts use their own rect.
local function goalHitbox(e)
  if e.props and e.props.kenney16FlagColor then
    return {x=e.x, y=e.y - Map.tileSize * 2, w=Map.tileSize * 1.5, h=Map.tileSize * 3}
  end
  return e
end

-- Tile goal under the player: the topmost visible tile layer's cell with the goal flag (HTML getGoalTileAtPlayer).
local function tileGoalAt(pl)
  if not pl or not Map.tileSize then return nil end
  local ts = Map.tileSize
  local minTx, maxTx = math.floor(pl.x / ts), math.floor((pl.x + pl.w - 0.001) / ts)
  local minTy, maxTy = math.floor(pl.y / ts), math.floor((pl.y + pl.h - 0.001) / ts)
  for ty = minTy, maxTy do
    for tx = minTx, maxTx do
      if Map.hasGoalTileAt(tx, ty) then
        return {id='tile-goal:' .. tostring(tx) .. ':' .. tostring(ty), type='goalpost', subtype='goal_tile', x=tx*ts, y=ty*ts, w=ts, h=ts, props={}}
      end
    end
  end
  return nil
end

-- Level exit (HTML engine-collisions exit path). The exit is recorded; a goal with props.nextMapId also asks for
-- that level, applied after the frame by Entities.applyPendingLevel. The overworld return, the next-level-by-index
-- policy, finish and the level cutscene are not ported.
function recordLevelExit(goal)
  Entities.levelExit = goal
  -- HTML markLevelCleared(activeLevelId): the level is cleared before any switch.
  if Entities.currentLevelId then Entities.clearedLevelIds[Entities.currentLevelId] = true end
  local nextId = goal.props and goal.props.nextMapId
  if nextId and nextId ~= '' then Entities.requestLevel(nextId) end
end

-- The first request in a frame wins, as the HTML exit returns before a second switch can run.
function Entities.requestLevel(levelId)
  if Entities.pendingLevelId == nil then Entities.pendingLevelId = levelId end
end

-- HTML switchLevel for Lua. A missing level sets levelError (HTML overworldState 'error') and does not switch.
-- Inventory, flags and score carry over; only the map and the level's entities change.
function Entities.applyPendingLevel()
  -- Required here, not at load: harnesses that only run Entities.update do not write levels.lua.
  local Levels = require('levels')
  local levelId = Entities.pendingLevelId
  if levelId == nil then return false end
  Entities.pendingLevelId = nil
  local level = Levels.get(levelId)
  if not level then
    Entities.levelError = levelId
    return false
  end
  Map.applyLevel(level)
  Entities.buildLevel(level.entities)
  Entities.currentLevelId = levelId
  return true
end

local function handlePairedDoor(pl, door, audio, camera)
  local target = findEntityById(door.props and door.props.pairId)
  if not target or target.type ~= 'goalpost' then return end
  if audio then audio.play('goalpost') end
  pl.x = target.x; pl.y = target.y
  pl.vx = 0; pl.vy = 0; pl.grounded = true
  -- HTML handlePairedDoor snaps the camera onto the arrival point; updateCamera clamps it next frame.
  if camera then camera.x = pl.x - Map.viewW / 2; camera.y = pl.y - Map.viewH / 2 end
  pl.invincible = 0.5
  pl._lastGoalId = target.id
  pl._jumpLocked = true
end

-- Only the first overlapping paired warp counts, as the HTML loop returns after it.
local function checkPairedWarps(pl, audio)
  for _, e in ipairs(entities) do
    -- invisible_warp with targetLevelId (HTML checkInvisibleWarpCollisions): asks for that level, the first one wins.
    local targetLevel = e.props and e.props.targetLevelId
    if e.subtype == 'invisible_warp' and targetLevel and targetLevel ~= '' and Physics.rectsOverlap(pl, e) then
      Entities.requestLevel(targetLevel)
      return
    end
    local pid = e.props and e.props.pairId
    if e.type == 'logic' and e.subtype == 'invisible_paired_warp' and pid and pid ~= '' and Physics.rectsOverlap(pl, e) then
      local target = findEntityById(pid)
      if target then
        if audio then audio.play('goalpost') end
        pl.x = target.x; pl.y = target.y
        pl.vx = 0; pl.vy = 0
        pl.invincible = 0.5
        pl._jumpLocked = true
      end
      return
    end
  end
end

${LUA_ENEMY_COLLISION}

-- Wall and ceiling walkers (slime_wall, snail_wall, slime_ceiling, snail_ceiling), ported from
-- engine-enemies.js.tpl _updateWallWalker / _updateCeilingWalker.
local function walkerSolid(tx, ty)
  local flags = Map.getTileFlags(tx, ty)
  if flags then return flags.solid ~= false end
  return false
end

-- Contact hazards hurt on touch and cannot be stomped (mirrors engine-collisions.js.tpl isContactHazard).
-- Always deadly on touch, never stomped (JS engine-collisions: pop_up_spikes and lava_fireball hurt on contact).
local CONTACT_HAZARD_ENEMIES = { spiny = true, hill_bully = true, clyde = true, track_saw = true, pop_up_spikes = true, lava_fireball = true }

-- Ground grip for generic walkers (engine-enemies.js.tpl isGroundWalker block): a walker that stands on
-- support turns at a ledge when the cell ahead has no support, or stops if neither side is supported.
local function hasGroundSupportAt(x, y, caller)
  local ts = Map.tileSize
  if walkerSolid(math.floor(x / ts), math.floor(y / ts)) then return true end
  for _, b in ipairs(entities) do
    if b ~= caller and b.alive ~= false and not b.destroyed and enemySolid(b) then
      local color=string.match(b.subtype, '^switch_block_(.+)$')
      if (not color or Entities.flags['switch_'..color]) and x >= b.x and x < b.x+b.w and math.abs(y-1-b.y)<=2 then return true end
    end
  end
  return false
end

local function applyGroundGrip(e, dt)
  if e.vx == 0 then return end
  local direction = e.vx > 0 and 1 or -1
  local stepAhead = math.max(1, math.abs(e.vx * dt))
  local supportY = e.y + e.h + 1
  local frontX, backX
  if direction > 0 then
    frontX = e.x + e.w - 1 + stepAhead
    backX = e.x + 1 - stepAhead
  else
    frontX = e.x + 1 - stepAhead
    backX = e.x + e.w - 1 + stepAhead
  end
  local supportedNow = hasGroundSupportAt(e.x + 1, supportY, e) or hasGroundSupportAt(e.x + e.w - 1, supportY, e)
  if supportedNow and not hasGroundSupportAt(frontX, supportY, e) then
    if hasGroundSupportAt(backX, supportY, e) then
      e.direction = -direction
      e.vx = -e.vx
    else
      e.vx = 0
    end
    e.state = 'turn'
  end
end

local function isWallWalker(e)
  return (e.props and e.props.walkerOrientation == 'wall') or e.subtype == 'slime_wall' or e.subtype == 'snail_wall'
end

local function isCeilingWalker(e)
  return (e.props and e.props.walkerOrientation == 'ceiling') or e.subtype == 'slime_ceiling' or e.subtype == 'snail_ceiling'
end

local function updateWallWalker(e, dt)
  local ts = Map.tileSize
  local entityTx = math.floor((e.x + e.w / 2) / ts)
  local entityTy = math.floor((e.y + e.h / 2) / ts)
  if not e._wallSide then
    local explicit = e.props and e.props.wallSide
    local leftSupported = walkerSolid(entityTx - 1, entityTy)
    local rightSupported = walkerSolid(entityTx + 1, entityTy)
    if explicit == 'right' or explicit == 'left' then e._wallSide = explicit
    elseif leftSupported and not rightSupported then e._wallSide = 'left'
    elseif rightSupported and not leftSupported then e._wallSide = 'right'
    else e._wallSide = 'left' end
    e._wallHasSupport = leftSupported or rightSupported
  end
  local wallTx = e._wallSide == 'right' and (entityTx + 1) or (entityTx - 1)
  local function hasWallSupport(testY)
    if not e._wallHasSupport then return true end
    local topRow = math.floor((testY + 4) / ts)
    local bottomRow = math.floor((testY + e.h - 4) / ts)
    for row = topRow, bottomRow do
      if not walkerSolid(wallTx, row) then return false end
    end
    return true
  end
  local speed = math.max(0, tonumber(e.props.speed) or 1.5) * 60 * physicsScale
  local direction = e.direction < 0 and -1 or 1
  local minY = 0
  local maxY = math.max(0, Map.height * ts - e.h)
  local nextY = e.y + direction * speed * dt
  local canMove = nextY >= minY and nextY <= maxY and hasWallSupport(nextY)
  e.vx = 0
  e.vy = direction * speed
  e.state = 'walk'
  if canMove then
    e.y = nextY
  else
    if direction > 0 then e.y = math.min(maxY, e.y) else e.y = math.max(minY, e.y) end
    e.direction = -direction
    e.vy = -direction * speed
  end
  e.rotation = e._wallSide == 'right' and 270 or 90
end

local function updateCeilingWalker(e, dt)
  local ts = Map.tileSize
  local ceilingRow = math.floor((e.y - 1) / ts)
  if e._ceilingHasSupport == nil then
    e._ceilingHasSupport = false
    local leftCol = math.floor((e.x + 4) / ts)
    local rightCol = math.floor((e.x + e.w - 4) / ts)
    for col = leftCol, rightCol do
      if walkerSolid(col, ceilingRow) then e._ceilingHasSupport = true; break end
    end
  end
  local function hasCeilingSupport(testX)
    if not e._ceilingHasSupport then return true end
    local leftCol = math.floor((testX + 4) / ts)
    local rightCol = math.floor((testX + e.w - 4) / ts)
    for col = leftCol, rightCol do
      if not walkerSolid(col, ceilingRow) then return false end
    end
    return true
  end
  local speed = math.max(0, tonumber(e.props.speed) or 1.5) * 60 * physicsScale
  local direction = e.direction < 0 and -1 or 1
  local minX = 0
  local maxX = math.max(0, Map.width * ts - e.w)
  local nextX = e.x + direction * speed * dt
  local canMove = nextX >= minX and nextX <= maxX and hasCeilingSupport(nextX)
  e.vx = direction * speed
  e.vy = 0
  e.state = 'walk'
  if canMove then
    e.x = nextX
  else
    if direction > 0 then e.x = math.min(maxX, e.x) else e.x = math.max(minX, e.x) end
    e.direction = -direction
    e.vx = -direction * speed
  end
  e.rotation = 180
end

-- Hill Bully (hill_bully), ported from engine-enemies.js.tpl _updateHillBully: chases the player horizontally
-- within 8 tiles, grows taller while the player is above, and reverses at terrain edges. Contact hurts the player.
local function updateHillBully(e, dt, pl)
  local ts = Map.tileSize
  local px = pl.x + pl.w / 2
  local py = pl.y + pl.h / 2
  local cx = e.x + ts / 2
  local dist = math.abs(px - cx)
  local speed = tonumber(e.props.speed)
  if not speed or speed == 0 then speed = 1.5 end
  if e._height == nil then e._height = 1 end
  if dist < ts * 8 then
    e.state = 'chase'
    e.tileId = 'hill_top_smile'
    local dir = px > cx and 1 or -1
    local blocked = e._edgeBlockedDirection == dir
    e.vx = blocked and 0 or dir * speed * 0.25 * 60 * physicsScale
    e.direction = dir
    if py < e.y then
      local targetHeight = math.max(1, math.floor(e.y / ts + 0.5) - math.floor(py / ts) + 1)
      if e._height < targetHeight then e._height = math.min(targetHeight, e._height + 0.5 * dt) end
    elseif e._height > 1 then
      e._height = math.max(1, e._height - 0.5 * dt)
    end
  else
    e.state = 'idle'
    e.tileId = 'hill_top'
    e.vx = 0
    if e._height > 1 then e._height = math.max(1, e._height - dt) end
  end
  local belowTile = math.floor((e.y + e.h + 1) / ts)
  local belowTx = math.floor(cx / ts)
  local lookAheadX = e.x + ((e.vx >= 0) and (e.w + 2) or -2)
  local edgeLeft = math.floor(lookAheadX / ts)
  local edgeRight = math.floor((lookAheadX + math.max(1, e.w - 2)) / ts)
  local hasEdgeSupport = walkerSolid(edgeLeft, belowTile) or walkerSolid(edgeRight, belowTile)
  if not walkerSolid(belowTx, belowTile) or (math.abs(e.vx) > 0 and not hasEdgeSupport) then
    e.vx = 0
    e._edgeBlockedDirection = e.direction
    e.direction = -e.direction
    e.state = 'turn'
  else
    e._edgeBlockedDirection = nil
    e.vy = 0
  end
  e.x = e.x + e.vx * dt
  e.y = e.y + (e.vy or 0) * dt
end

-- Bombs (PR61.5), mirrors engine-world-objects.js.tpl updateBombs and engine-rules.js.tpl isGenericBreakableBlock.
-- A bomb fuses for 3 s, then blasts a 3-tile box centred on it: it kills the player, defeats enemies
-- (except mouse, yellow_block_ladder and indestructible spikes) and breaks generic breakable blocks
-- in the 2-tile box around it.
local BOMB_FUSE = 3.0
local BOMB_ENEMY_IMMUNE = { mouse = true, yellow_block_ladder = true }
local GENERIC_BREAKABLE = { grey_brick_block = true, brown_brick_block = true, brown_crate = true, brown_plank_crate = true, brown_planks_crate = true, brown_warning_crate = true }
local KENNEY16_BLOCK_TILES = { ['grey-brick-block'] = true, ['red-brick-block'] = true, ['yellow-bricks'] = true, ['tan-bricks'] = true, ['bricks-dark-castle'] = true, ['bricks-darker-castle'] = true, ['bricks-grey-castle'] = true, ['bricks-white-castle'] = true, ['darkbrown-castle'] = true, ['lightbrown-castle'] = true, ['tan-castle'] = true, ['yellow-castle'] = true, ['yellow-block'] = true, ['yellow-block-b'] = true, ['yellow-framed-block'] = true, ['green-block'] = true, ['red-block'] = true, ['blue-block'] = true, ['grey-block'] = true, ['grey-framed-block'] = true, ['tan-block'] = true, ['tan-framed-block'] = true, ['lightbrown-block'] = true, ['lightbrown-framed-block'] = true, ['brown-block'] = true, ['brown-framed-block'] = true }
local KENNEY16_BREAKABLE_TILES = { ['bricks-grey-castle'] = true, ['darkbrown-castle'] = true }

-- JS isInvincibleToStar (engine-collisions.js.tpl): the star passes through these. Hazards and spikes are immune,
-- and so are the bounce-free track saw, blynken, wynken, steppable_block and nod. Spike sherpa slimes are not immune.
local STAR_IMMUNE_SUBTYPES = { blynken = true, wynken = true, steppable_block = true, nod = true }
local function isStarImmune(e)
  if e.isTrackSaw or STAR_IMMUNE_SUBTYPES[e.subtype] then return true end
  return isIndestructibleSpike(e)
end
local function isGenericBreakable(e)
  if not GENERIC_BREAKABLE[e.subtype] then return false end
  local props = e.props or {}
  local tileName = string.match(tostring(e.baseTileId or e.tileId or ''), '([^:]+)$') or ''
  if props.kenneyPixelPlatformerIndestructible == true or tileName == 'Metal-Warning' or tileName == 'Warning-Block' or tileName == 'Amigaish-Metal-Warning' or tileName == 'Amigaish-Warning-Block' or tileName == 'Warning-Block-2' or tileName == 'Amigaish-Warning-Block-2' then return false end
  if props.kenney16Block == true then return props.kenney16Breakable == true end
  if KENNEY16_BLOCK_TILES[tileName] then return KENNEY16_BREAKABLE_TILES[tileName] == true end
  return true
end

-- Sound ids from the last collected bomb item (JS engine-level.js.tpl bombSounds); reset per level.
Entities.bombSounds = {}

-- JS engine.js.tpl placeBomb: a bomb from the Kenney16 bomb item consumes one kenney16_bomb and uses its sprite set.
function Entities.placeBomb(x, y)
  local ts = Map.tileSize
  local usesKenney16 = (Entities.inventory.kenney16_bomb or 0) > 0
  if usesKenney16 then Entities.inventory.kenney16_bomb = Entities.inventory.kenney16_bomb - 1 end
  table.insert(bombs, { x = x, y = y, w = ts / 2, h = ts / 2, timer = BOMB_FUSE,
    explodeSoundId = Entities.bombSounds.explodeSoundId, spriteSet = usesKenney16 and 'kenney16' or nil })
end

function Entities.getBombs() return bombs end

-- Player bombs (JS engine-collisions.js.tpl checkObstacleCollisions): hold action + down while still on the
-- ground for 0.5 s to set a bomb at the feet; hold action + jump over a live bomb to pick it up.
-- The hold counter steps 0.016 per frame as the JS does.
local BOMB_HOLD_TIME = 0.5
function Entities.updatePlayerBombs(pl, down, jump, action, audio)
  if action and down and pl.grounded and math.abs(pl.vx) < 10 then
    pl._bombHoldTime = (pl._bombHoldTime or 0) + 0.016
    if pl._bombHoldTime >= BOMB_HOLD_TIME and not pl._bombPlaced then
      pl._bombPlaced = true
      local ts = Map.tileSize
      local bx = math.floor((pl.x + pl.w / 2) / ts) * ts
      local by = math.floor((pl.y + pl.h) / ts) * ts
      Entities.placeBomb(bx + ts / 4, by)
      if audio then audio.play(Entities.bombSounds.setSoundId or 'block_hit') end
    end
  else
    pl._bombHoldTime = 0
    pl._bombPlaced = false
  end
  if action and jump then
    for i = #bombs, 1, -1 do
      local b = bombs[i]
      if b.timer > 0 and Physics.rectsOverlap(pl, b) then
        table.remove(bombs, i)
        if audio then audio.play('powerup') end
        break
      end
    end
  end
end
function Entities.getShake() return shakeTimer end

local function overlapsRect(a, b)
  return a.x < b.x + b.w and b.x < a.x + a.w and a.y < b.y + b.h and b.y < a.y + a.h
end

-- Clyde (clyde), ported from engine-enemies.js.tpl updateEnemies' shared hazard branch, _updateClyde,
-- _followRope and _killVictimsOnContact. Clyde kills the enemies it overlaps, rope-walks while on a rope,
-- and stands still elsewhere. Victims drop their contents and enter their authored death state, without kill score.
local VICTIM_SUBTYPES = { 'goomba', 'koopa', 'piranha', 'ladybug', 'frog', 'fish_', 'worm', 'mouse', 'snail', 'barnacle' }

local function killVictimsOnContact(e, audio)
  for _, target in ipairs(entities) do
    local vulnerable = (target.props and target.props.requiresWater) and true or false
    if not vulnerable and target.subtype then
      for _, s in ipairs(VICTIM_SUBTYPES) do
        if string.find(target.subtype, s, 1, true) then vulnerable = true; break end
      end
    end
    if target.type == 'enemy' and target.alive and not target._dying and vulnerable and target ~= e and overlapsRect(e, target) then
      spawnEnemyDrop(target); markEnemyDead(target)
      if audio then audio.play('enemy_die') end
    end
  end
end

-- Rope walking: horizontal ropes (rot90 / rot270) run along x, all others along y. Reverses at the rope's end.
local function followRope(e, dt, tx, ty, ropeTile)
  local ts = Map.tileSize
  local speed = tonumber(e.props and e.props.speed) or 3
  if speed == 0 then speed = 3 end -- JS: speed || 3
  local spd = speed * 60 * physicsScale
  local dir = e.direction or 1
  if string.find(ropeTile, 'rot90', 1, true) or string.find(ropeTile, 'rot270', 1, true) then
    e.vx = dir * spd
    e.vy = 0
    local nextX = math.floor((e.x + ts / 2 + dir * ts / 2) / ts)
    if not Map.getRopeTileAt(nextX, ty) then e.direction = -dir; e.vx = -e.vx end
  else
    e.vy = dir * spd
    e.vx = 0
    local nextY = math.floor((e.y + ts / 2 + dir * ts / 2) / ts)
    if not Map.getRopeTileAt(tx, nextY) then e.direction = -dir; e.vy = -e.vy end
  end
  e.x = e.x + e.vx * dt
  e.y = e.y + e.vy * dt
end

local function updateClyde(e, dt, audio)
  e.state = 'walk'
  killVictimsOnContact(e, audio)
  local ts = Map.tileSize
  local cx = math.floor((e.x + ts / 2) / ts)
  local cy = math.floor((e.y + ts / 2) / ts)
  local rope = Map.getRopeTileAt(cx, cy)
  if rope then
    followRope(e, dt, cx, cy, rope)
  else
    e.vx = 0
    e.vy = 0
  end
  e.tileId = e.baseTileId or e.tileId
end

-- Pop-up spikes (engine-enemies.js.tpl pop_up_spikes branch): ease out of their origin cell in the drop
-- direction while the player is near, and back in when not. Kenney spikes-small/spikes-tall stay fixed.
local function updatePopUpSpikes(e, dt, pl)
  local ts = Map.tileSize
  local origin = e._popUpOrigin or {x=e.x, y=e.y}
  local direction = e._popUpDirection or dropDirection(e)
  local tid = e.tileId or ''
  if string.match(tid, 'spikes%-small$') or string.match(tid, 'spikes%-tall$') then
    e.x, e.y, e.vx, e.vy = origin.x, origin.y, 0, 0
    return
  end
  local range = tonumber(e.props and e.props.triggerRange) or 4
  if range == 0 then range = 4 end
  local popUpSpeed = tonumber(e.props and e.props.popUpSpeed) or 10
  if popUpSpeed == 0 then popUpSpeed = 10 end
  popUpSpeed = math.max(0.5, popUpSpeed)
  local near = false
  if pl then
    local playerCX = pl.x + pl.w / 2
    local playerCY = pl.y + pl.h / 2
    local originCX = origin.x + ts / 2
    local originCY = origin.y + ts / 2
    near = math.abs(playerCX - originCX) <= range * ts and math.abs(playerCY - originCY) <= (range + 1) * ts
  end
  local target = near and 1 or 0
  local amount = e._popUpAmount or 0
  e._popUpAmount = math.max(0, math.min(1, amount + (target - amount) * math.min(1, dt * popUpSpeed)))
  local inset = ts * (1 - e._popUpAmount)
  local dx, dy = 0, 0
  if direction == 'left' then dx = inset elseif direction == 'right' then dx = -inset end
  if direction == 'up' then dy = inset elseif direction == 'down' then dy = -inset end
  e.x = origin.x + dx
  e.y = origin.y + dy
  e.vx, e.vy = 0, 0
  e.tileId = e.baseTileId or e.tileId
end

-- Lava fireball (engine-enemies.js.tpl lava_fireball branch): rises props.jumpDistance tiles
-- (default 3) for 0.8 s every 2 s, drops back to its origin and loops. The gate accepts 'jump' too,
-- so a leap does not freeze the fireball (PR62.3).
local function updateLavaFireball(e, dt)
  local ts = Map.tileSize
  if e.state == 'idle' or e.state == 'jump' then
    local jumpDistance = tonumber(e.props and e.props.jumpDistance) or 3
    if jumpDistance == 0 then jumpDistance = 3 end -- JS: Number(x) || 3
    jumpDistance = math.max(1, jumpDistance)
    e._timer = (e._timer or 0) + dt
    local phase = e._timer % 2.0
    if phase < 0.8 then
      local progress = phase / 0.8
      e.y = e._originY - math.sin(progress * math.pi) * ts * jumpDistance
      e.x = e.x + math.sin(progress * math.pi * 2) * 20 * dt
      e._rotation = math.floor((e.animTimer or 0) / 0.15) % 4
      e.state = 'jump'
    else
      e.y = e._originY
      e.x = e._origin.x or e.x
      e.state = 'idle'
    end
  end
  e.tileId = e.baseTileId or e.tileId
end

${buildLuaBombUpdate(mapData)}
-- Level rotation (PR61.5a, engine.js.tpl): the level turns about the viewport centre and gravity follows it.
Entities.levelRotation = 0
Entities.gravityDirection = {x = 0, y = GRAVITY * physicsScale}
Entities.rotationTransition = nil
local ROTATION_DEGREES = {[45] = true, [90] = true, [180] = true, [270] = true}

function Entities.getGravityDirection()
  local r = Entities.levelRotation * math.pi / 180
  return {x = math.sin(r) * GRAVITY * physicsScale, y = math.cos(r) * GRAVITY * physicsScale}
end

-- Eased in-out quadratic, as the HTML engine.
local function easeLevelRotation(p)
  if p < 0.5 then return 2 * p * p end
  return 1 - (-2 * p + 2) ^ 2 / 2
end

-- Advances a running turn. On its last frame the angle snaps to 0-360, gravity is recomputed and the
-- player is released from the old gravity.
function Entities.advanceLevelRotation(dt, pl)
  local t = Entities.rotationTransition
  if not t then return false end
  t.elapsed = math.min(t.duration, t.elapsed + dt)
  local linear = t.duration > 0 and t.elapsed / t.duration or 1
  if linear >= 1 then
    Entities.levelRotation = ((t.to % 360) + 360) % 360
    Entities.rotationTransition = nil
    Entities.gravityDirection = Entities.getGravityDirection()
    if pl then
      pl.gravityDirection = {x = Entities.gravityDirection.x, y = Entities.gravityDirection.y}
      pl.vx = 0; pl.vy = 0; pl.grounded = false
    end
    return false
  end
  Entities.levelRotation = t.from + (t.to - t.from) * easeLevelRotation(linear)
  return true
end

-- Starts a turn from a rotate_level trigger (JS rotateLevelFromTrigger). Returns false if one is already running.
function Entities.rotateLevelFromTrigger(trigger, pl)
  if Entities.rotationTransition then return false end
  local props = trigger and trigger.props or {}
  local requested = tonumber(props.rotationDegrees)
  local degrees = (requested and ROTATION_DEGREES[requested]) and requested or 90
  local direction = props.rotationDirection == 'counterclockwise' and -1 or 1
  local from = Entities.levelRotation
  Entities.rotationTransition = {from = from, to = from + degrees * direction, elapsed = 0, duration = 0.22 + (degrees / 90) * 0.16}
  shakeTimer = math.max(shakeTimer, 0.22)
  if pl then pl.vx = 0; pl.vy = 0; pl.grounded = false end
  return true
end

-- Velocity along the level's screen-right axis (the tangent input moves along) and a setter that keeps the
-- gravity-axis speed (JS setScreenHorizontalVelocity).
local function playerTangent(pl, sRx, sRy) return pl.vx * sRx + pl.vy * sRy end
local function setPlayerTangent(pl, tangent, gx, gy, sRx, sRy)
  local gv = pl.vx * gx + pl.vy * gy
  pl.vx = gx * gv + sRx * tangent
  pl.vy = gy * gv + sRy * tangent
end

${LUA_CONTROLS}
${LUA_FAMILY_CONTACT}

-- Blocker target (engine-enemies.js.tpl nearestBlockerTarget): the nearest goalpost, else the nearest uncollected item.
-- Two passes keep the JS order on ties (goalposts first).
local function nearestBlockerTarget(pl, ts)
  local px = pl.x + pl.w / 2
  local best, bestDist = nil, math.huge
  for pass = 1, 2 do
    for _, t in ipairs(entities) do
      local match = (pass == 1 and t.type == 'goalpost') or (pass == 2 and t.type == 'item' and not t.collected)
      if match then
        local dist = math.abs(t.x + ts / 2 - px)
        if dist < bestDist then bestDist = dist; best = t end
      end
    end
  end
  return best
end

-- Kenney blocker walk (engine-enemies.js.tpl updateSegmentedEnemy, blocker branch): walk to a stand-off two tiles
-- from the target, then gravity and collision through the shared enemy-local query (tiles, one-ways and solid entities).
-- The explicit advance before physics is intentional JS parity; timers and presentation follow the same frame clock.
local function updateBlocker(e, dt, pl)
  local ts = Map.tileSize
  local pcx = pl.x + pl.w / 2
  local near = math.abs(pcx-(e.x+ts/2)) < ts*6
  if near ~= e._wasNear then e._faceTimer=0 end
  e._wasNear=near; e._faceTimer=(e._faceTimer or 0)+dt
  local vx = 0
  -- JS updateSegmentedEnemy: the angry face and the stun count down; a stunned blocker holds still.
  e._angryTimer = math.max(0, (e._angryTimer or 0) - dt)
  if e._stunned then
    e._stunTimer = (e._stunTimer or 0) - dt
    if e._stunTimer <= 0 then e._stunned = false; e._stunTimer = 0 end
  end
  local target = (not e._stunned) and nearestBlockerTarget(pl, ts) or nil
  if target then
    local tcx = target.x + ts / 2
    local standCx = (pcx < tcx) and (tcx - ts * 2) or (tcx + ts * 2)
    local dx = standCx - (e.x + ts / 2)
    if math.abs(dx) > 2 then
      local sp = (e.props or {}).speed
      if type(sp) ~= 'number' or sp == 0 then sp = 0.35 end
      vx = (dx > 0 and 1 or -1) * sp * 60 * physicsScale
    end
  end
  e.vx = vx
  e.x = e.x + vx * dt
  if vx ~= 0 then e.direction = vx > 0 and 1 or -1; e._walkPhase=(e._walkPhase or 0)+math.abs(vx)*dt*0.08 end
  e.vy = e.vy + GRAVITY * physicsScale * dt
  resolveEnemyCollisions(e, dt)
  e._face = e._stunned and 'stunned' or e._angryTimer>0 and 'angry' or near and 'aghast' or (e._faceTimer%6<0.8 and 'laugh' or 'happy')
end

-- Kenney hill and red hot pokers (engine-enemies.js.tpl updateSegmentedEnemy, non-blocker branch): the group rises out of
-- the ground, holds, and sinks back on a 3.6 s cycle. The cycle freezes while the poker is stunned.
local POKER_CYCLE = 3.6
local function pokerRise(t)
  if t < 1 then return 0 end
  if t < 1.4 then return (t - 1) / 0.4 end
  if t < 3.2 then return 1 end
  return math.max(0, 1 - (t - 3.2) / 0.4)
end
local function updatePoker(e, dt, pl)
  local near=math.abs(pl.x+pl.w/2-(e.x+Map.tileSize/2))<Map.tileSize*6
  if near ~= e._wasNear then e._faceTimer=0 end
  e._wasNear=near; e._faceTimer=(e._faceTimer or 0)+dt
  e._angryTimer = math.max(0, (e._angryTimer or 0) - dt)
  if e._stunned then
    e._stunTimer = (e._stunTimer or 0) - dt
    if e._stunTimer <= 0 then e._stunned = false; e._stunTimer = 0 end
  end
  if not e._stunned then e._popT = ((e._popT or 0) + dt) % POKER_CYCLE end
  local k = pokerRise(e._popT or 0)
  e.vx = 0
  e.vy = 0
  e.h = k * e._full
  e.y = e._baseY - e.h
  e._face = e._stunned and 'stunned' or e._angryTimer>0 and 'hurt' or not near and 'noface' or e._faceTimer<0.8 and 'aghast' or (math.floor(e._faceTimer/1.5)%2==1 and 'joy' or 'happy')
end

-- Jumping enemies (JS engine-enemies.js.tpl updateSegmentedEnemy-adjacent 'jump' pattern): sit on the ground
-- for a wait, then leap. slime_block waits a random 0-2 s (R120); other jumpers wait 1.2 s.
-- Entities.slimeRoll (test seam) pins the 0-1 draw; nil uses math.random like JS.
local function updateJumper(e, dt, spd)
  if e.grounded then
    e.vx = 0
    if e.state ~= 'idle' then
      e.state = 'idle'
      if e.subtype == 'slime_block' then
        e._idleTimer = (Entities.slimeRoll or math.random()) * 2.0
      else
        e._idleTimer = 1.2
      end
    end
    if e._idleTimer > 0 then
      e._idleTimer = e._idleTimer - dt
    else
      e.vy = -Map.tileSize * 6.5
      e.vx = e.direction * spd * 1.8
      e.grounded = false
      e.state = 'jump'
    end
  else
    e.state = 'jump'
  end
  e.vy = e.vy + GRAVITY * physicsScale * dt
  resolveEnemyCollisions(e, dt)
end

-- Exposed for the blocker stun and hit harness (tests/blocker-stun-parity.py); the same functions the frame loop calls.
Entities.stomperAttack = stomperAttack
Entities.stomperCollateral = stomperCollateral
Entities.applySideVerdict = function(e, key, audio)
  local verdict = e._segments and segmentVerdict(e, key) or familyVerdict(e, key)
  if verdict == 'daze' and e._segments then stunSegment(e)
  elseif verdict == 'defeat' then defeatEnemy(e, audio) end
end

-- One enemy tick, shared by gameplay and the headless JS/Lua family fixtures.
-- Invisible turn-around zones (engine-enemies.js.tpl): an enemy reverses once when it first overlaps a zone,
-- and re-arms after it leaves. Hazards and segmented enemies are excluded, as the HTML engine's hazard branch does.
local function updateTurnZones(e)
  local zone = nil
  for _, z in ipairs(entities) do
    if z.type == 'logic' and z.subtype == 'turn_around' and Physics.rectsOverlap(e, z) then zone = z; break end
  end
  if zone and e._turnZone ~= zone then
    e._turnZone = zone
    e.direction = -e.direction
  elseif not zone then
    e._turnZone = nil
  end
end

local function updateEnemy(e, dt, pl, audio)
  if e._dying then
    e._deathTimer=e._deathTimer-dt
    if e._deathTimer<=0 then retireEnemy(e) else e.animTimer=(e.animTimer or 0)+dt end
    return
  end
      e.animTimer = (e.animTimer or 0) + dt
      -- Turn zones run before the per-type dispatch, as in engine-enemies.js.tpl (stunned stompers skip them).
      if not e.isHazard and not e._segments and not e._stunned then updateTurnZones(e) end
      if e.subtype == 'stomper_projectile' then
        e.x = e.x + e.vx * dt
        e.y = e.y + e.vy * dt
        local tx = math.floor((e.x + e.w / 2) / Map.tileSize)
        local ty = math.floor((e.y + e.h / 2) / Map.tileSize)
        local tileFlags = Map.getTileFlags(tx, ty)
        if e.x < -Map.tileSize or e.x > Map.widthPx + Map.tileSize or e.y < -Map.tileSize or e.y > Map.heightPx + Map.tileSize or (tileFlags and tileFlags.solid ~= false) then e.alive = false end
        -- The shot is consumed on any overlap (matches the HTML engine); only the damage is gated by invincibility.
        if pl and Physics.rectsOverlap(pl, e) then
          e.alive = false
          if pl.invincible <= 0 then
            -- Stomper players take the HTML damagePlayer hurt state (1.2 s invincibility, knockback).
            if pl.subtype == 'player_stomper' then
              pl.invincible = 1.2
              pl._stomperMode = 'hurt'; pl._stomperModeTime = 0.55; pl.state = 'hurt'
              pl.vx = -(pl.facing or 1) * 260 * physicsScale; pl.vy = -260 * physicsScale; pl.grounded = false
            else
              pl.invincible = 2
            end
            if audio then audio.play('player_die') end
          end
        end
      else
      local spd = (e.props.speed or 2) * 60 * physicsScale
      e.timer = e.timer + dt

      -- R35.4: Enemy behavior variants matching JS runtime
      if e._segments and e.subtype == 'kenney16_blocker' then
        updateBlocker(e, dt, pl)
      elseif e._segments then
        updatePoker(e, dt, pl)
      elseif isWallWalker(e) then
        updateWallWalker(e, dt)
        e.tileId = e.baseTileId or e.tileId
      elseif isCeilingWalker(e) then
        updateCeilingWalker(e, dt)
        e.tileId = e.baseTileId or e.tileId
      elseif e.subtype == 'clyde' or e.isTrackSaw then
        updateClyde(e, dt, audio)
      elseif e.subtype == 'hill_bully' then
        updateHillBully(e, dt, pl)
      elseif e.subtype == 'pop_up_spikes' then
        updatePopUpSpikes(e, dt, pl)
      elseif e.subtype == 'lava_fireball' then
        updateLavaFireball(e, dt)
      elseif string.match(e.subtype or '', '^fish_') or e.props.requiresWater then
        if not e._waterOrigin then
          if not isWaterAt(math.floor((e.x + e.w/2) / Map.tileSize), math.floor((e.y + e.h/2) / Map.tileSize)) then e.alive = false end
          e._waterOrigin = {x=e.x, y=e.y}
          e.direction = tonumber(e.props.direction) or e.direction or 1
        end
        if e.alive then
          if e.subtype == 'fish_purple' or e.props.pattern == 'attack' then
            local jump = math.max(0, math.sin(e.timer * 1.5))
            local oldY = e.y
            e.x = e._waterOrigin.x
            e.y = e._waterOrigin.y - jump * Map.tileSize * 2.5
            e.vx = 0
            e.vy = dt > 0 and (e.y - oldY) / dt or 0
            e.state = jump == 0 and 'swim' or (e.vy < 0 and 'attack' or 'dive')
          else
            e.y = e._waterOrigin.y
            e.vy = 0
            local speed = math.max(0, tonumber(e.props.speed) or 1) * 60 * physicsScale
            local distance = speed * dt
            while distance > 0.0001 do
              local step = math.min(distance, Map.tileSize / 4)
              local nextX = e.x + e.direction * step
              local frontX = nextX + (e.direction > 0 and (e.w - 0.001) or 0)
              if not isWaterAt(math.floor(frontX / Map.tileSize), math.floor((e.y + e.h/2) / Map.tileSize)) then
                e.direction = -e.direction
                break
              end
              e.x = nextX
              distance = distance - step
            end
            e.vx = e.direction * speed
            e.state = 'swim'
          end
        end
      elseif e.subtype == 'ladybug' then
        -- Ladybug: walk + occasional hop
        e.vx = e.direction * spd
        local hopTime = 3.0
        local progress = e.timer % hopTime
        if progress < 1.0 then
          e.vy = -Map.tileSize * 2
        else
          e.vy = e.vy + GRAVITY * physicsScale * dt
        end
        resolveEnemyCollisions(e, dt)
      elseif e.props.pattern == 'static' then
        e.vx = 0
        e.vy = e.vy + GRAVITY * physicsScale * dt
        resolveEnemyCollisions(e, dt)
      elseif e.props.pattern == 'jump' then
        updateJumper(e, dt, spd)
      elseif e.props.pattern == 'fly' then
        -- Fly sinewave
        e.vx = e.direction * spd
        e.vy = math.sin(e.timer * 3) * 30 * physicsScale
        -- No gravity for fliers
      else
        -- Standard patrol
        -- Mouse lays bombs (JS engine-enemies.js.tpl mouse branch): every 3 s, at its feet, with props.bombDelay fuse.
        if e.subtype == 'mouse' and e.props.laysBomb then
          e._bombTimer = (e._bombTimer or 0) + dt
          if e._bombTimer >= 3.0 then
            e._bombTimer = 0
            table.insert(bombs, { x = e.x + Map.tileSize / 2 - Map.tileSize / 4, y = e.y + e.h - Map.tileSize / 2, w = Map.tileSize / 2, h = Map.tileSize / 2, timer = tonumber(e.props.bombDelay) or 1.0 })
            if audio then audio.play('block_hit') end
          end
        end
        e.vx = e.direction * spd
        e.state = 'walk'
        e.vy = e.vy + GRAVITY * physicsScale * dt
        if (not e.props.pattern or e.props.pattern == 'walk' or e.props.pattern == 'patrol') and not e.props.requiresWater and not string.find(e.subtype, '^fish_') then
          applyGroundGrip(e, dt)
        end
        resolveEnemyCollisions(e, dt)
        -- World bounds (JS resolveCollisions): x stays inside the map's left and right edges.
        local maxX = Map.width * Map.tileSize - e.w
        if e.x > maxX then e.x = maxX; if e.direction then e.direction = -1; e.vx = -e.vx else e.vx = 0 end end
        if e.x < 0 then e.x = 0; if e.direction then e.direction = 1; e.vx = -e.vx else e.vx = 0 end end
      end
      
      familyContact(e, pl, audio)
      if e.alive and e.grounded and math.abs(e.vx or 0) > 8 then
        e._walkFxTimer = (e._walkFxTimer or 0) + dt
        if e._walkFxTimer >= 0.3 then e._walkFxTimer = e._walkFxTimer % 0.3; spawnFx(e, 'walk') end
      else e._walkFxTimer = 0 end
      end
end
Entities.updateEnemy = updateEnemy

function Entities.update(dt, pl, camera, score, lives, coins, audio, recordedInput)
  -- The simulation freezes while a turn runs; the turn itself advances (engine.js.tpl rotationWasActive).
  if Entities.rotationTransition then
    Entities.advanceLevelRotation(dt, pl)
    return
  end
  -- PR66.1a: enemy spawners (engine-level.js.tpl updateSpawners) run before the player and the enemies, as in JS.
  -- A spawned enemy starts walking left at its spawner's cell, with the seed tile the export wrote (props.seedTileId).
  -- JS "or" defaults (the JS engine's || operator): a falsy 0 also takes the default.
  local spawnPending = {}
  for _, sp in ipairs(entities) do
    if sp.subtype == 'enemy_spawner' and sp.props then
      sp._spawnAccum = (sp._spawnAccum or 0) + dt
      local interval = sp.props.interval
      if not interval or interval == 0 then interval = 5.0 end
      if sp._spawnAccum >= interval then
        sp._spawnAccum = 0
        local enemyType = sp.props.enemyType
        local live = 0
        for _, e in ipairs(entities) do
          if e.type == 'enemy' and e.subtype == enemyType and e.alive then live = live + 1 end
        end
        local maxSpawn = sp.props.maxSpawn
        if not maxSpawn or maxSpawn == 0 then maxSpawn = 5 end
        if live < maxSpawn then
          local seed = sp.props.seedTileId
          Entities._spawnSeq = (Entities._spawnSeq or 0) + 1
          table.insert(spawnPending, {id='spawned_'..Entities._spawnSeq, type='enemy', subtype=enemyType, x=sp.x, y=sp.y, w=Map.tileSize, h=Map.tileSize, vx=0, vy=0, grounded=false, alive=true, direction=-1, timer=0, animTimer=0, state='walk', props={speed=2, pattern='walk'}, tileId=seed, baseTileId=seed})
        end
      end
    end
  end
  for _, s in ipairs(spawnPending) do table.insert(entities, s) end
  local actionHeld = false
  if pl then
    local left, right, jump, down, action
    if recordedInput then
      left, right, jump, down = recordedInput.left, recordedInput.right, recordedInput.jump, recordedInput.down
      action = recordedInput.action
    else
      left = love.keyboard.isDown('left','a')
      right = love.keyboard.isDown('right','d')
      jump = love.keyboard.isDown('up','w','space')
      down = love.keyboard.isDown('down','s')
      action = love.keyboard.isDown('e','x')
    end
    if Entities.trophyFrozen then left, right, jump, down, action = false, false, false, false, false end
    actionHeld = action and true or false
    -- R140: the jump lock clears once the jump key is released.
    if not jump then pl._jumpLocked = false end
    local cfg = pl._cfg or characterConfig(pl)
    -- Level-local gravity (PR61.5a): gravityVector is the unit gravity axis that Physics reads.
    local gDir = Entities.gravityDirection
    local gMag = math.sqrt(gDir.x * gDir.x + gDir.y * gDir.y)
    local gx, gy = gDir.x / gMag, gDir.y / gMag
    local rotRad = Entities.levelRotation * math.pi / 180
    local sRx, sRy = math.cos(rotRad), -math.sin(rotRad)
    pl.gravityDirection = {x = gDir.x, y = gDir.y}
    pl.gravityVector = {x = gx, y = gy}
    local isStomper = pl.subtype == 'player_stomper'
    if isStomper then
      stomperMovement(pl, dt, left, right, jump, down, audio)
    else
    -- Sand and mud slow the walk and ease into it; ice keeps its speed (pixel-frog-surfaces.js.tpl).
    local surfaceCtl = pl.grounded and pl._surface and PF_SURFACE_CONTROL[pl._surface.subtype]
    if surfaceCtl then
      local target = 0
      if left then target = -cfg.walkSpeed*physicsScale*surfaceCtl.speedScale; pl.facing=-1
      elseif right then target = cfg.walkSpeed*physicsScale*surfaceCtl.speedScale; pl.facing=1 end
      if left or right then setPlayerTangent(pl, playerTangent(pl, sRx, sRy) + (target - playerTangent(pl, sRx, sRy)) * (1 - (1 - surfaceCtl.moveScale) ^ (dt*60)), gx, gy, sRx, sRy)
      else setPlayerTangent(pl, playerTangent(pl, sRx, sRy) * (1 - surfaceCtl.endDrag) ^ (dt*60), gx, gy, sRx, sRy) end
    elseif left then setPlayerTangent(pl, -cfg.walkSpeed*physicsScale, gx, gy, sRx, sRy); pl.facing=-1
    elseif right then setPlayerTangent(pl, cfg.walkSpeed*physicsScale, gx, gy, sRx, sRy); pl.facing=1
    -- Idle drag matches engine-player.js.tpl: cfg.resistance per 1/60 s (default 0.7).
    else setPlayerTangent(pl, playerTangent(pl, sRx, sRy) * cfg.resistance ^ (dt*60), gx, gy, sRx, sRy) end
    -- R141: a grounded jump onto a paired door enters the door instead of jumping.
    local door = nil
    -- Crouching blocks the whole jump block, the door entry and the jump itself (JS: !crouchHeld).
    -- Only the stomper crouches in Lua (JS crouchHeld also covers handheld and Kenney16 players, not ported).
    local crouchHeld = pl.subtype == 'player_stomper' and pl.grounded and down and true or false
    if jump and pl.grounded and not pl._jumpLocked and not crouchHeld then
      for _, e in ipairs(entities) do
        if e.type == 'goalpost' and e.subtype == 'paired_door' and Physics.rectsOverlap(pl, e) then door = e; break end
      end
    end
    if door and pl._lastGoalId ~= door.id then
      handlePairedDoor(pl, door, audio, camera)
    elseif jump and pl.grounded and not pl._jumpLocked and not crouchHeld then
      -- JS: the jump is along the gravity axis, so a grounded jump clears the tangent speed (vx = 0 unrotated).
      local jumpSpeed = math.abs(cfg.jumpForce*physicsScale)
      pl.vx = -gx*jumpSpeed; pl.vy = -gy*jumpSpeed; pl.grounded=false
      if pl._surface then for i=1,5 do pfSurfaceDust(pl, pl._surface.subtype, (math.random()-0.5)*3, 1+math.random()*1.5, 6) end end
    end
    -- Only the stomper ground-pounds (updateStomperMovement, engine-stomper.js.tpl); a plain player holding down
    -- in the air just falls, as the JS engine does.
    pl.vx = pl.vx + gDir.x*cfg.gravityScale*dt; pl.vy = pl.vy + gDir.y*cfg.gravityScale*dt
    -- Gravity-axis speed is capped at 800 (scaled), as engine-player.js.tpl does.
    local curGravity = pl.vx*gx + pl.vy*gy
    local maxGravity = 800*physicsScale
    if curGravity > maxGravity then local excess = curGravity - maxGravity; pl.vx = pl.vx - gx*excess; pl.vy = pl.vy - gy*excess end
    pl.state = (not pl.grounded and (pl.vy < 0 and 'jump' or 'fall') or ((left or right) and 'run' or 'idle'))
    end
    pl.animTimer = (pl.animTimer or 0) + dt
    Physics.update(pl, Map, dt)
    updatePixelFrogSurfaceState(pl, dt, left or right, math.abs(pl.vx) > 0.5*cfg.walkSpeed*physicsScale)
    if pl.grounded and pl._stomping then pl._stompImpact = true end
    if pl.grounded and (left or right) then
      pl._walkFxTimer = (pl._walkFxTimer or 0) + dt
      if pl._walkFxTimer >= 0.3 then pl._walkFxTimer = pl._walkFxTimer % 0.3; spawnFx(pl, 'walk') end
    else pl._walkFxTimer = 0 end
    if pl.invincible > 0 then pl.invincible = pl.invincible - dt end
    -- JS engine.js.tpl runFrame: the star counts down by real time and is active while it is above 0.
    if (pl.starTime or 0) > 0 then pl.starTime = pl.starTime - dt end
    Entities.updatePlayerBombs(pl, down, jump, action, audio)
    if pl.y > Map.heightPx then 
      if Entities.spawnPoint then pl.x=Entities.spawnPoint.x; pl.y=Entities.spawnPoint.y; else pl.y=0; pl.x=64; end; pl.vy=0; 
      if audio then audio.play('player_die') end
    end
  end
  
  -- Levers and switches use the frame's B state after the player moved (engine-collisions.js.tpl).
  updateLeversAndSwitches(pl, actionHeld, audio)

  -- A turn started during the player's update freezes the rest of the frame (engine.js.tpl).
  if Entities.rotationTransition then return end

  -- Enemy respawn (props.respawn): a stomped enemy returns to its spawn state 3 s later, once the spawn point is clear of the player.
  for _, e in ipairs(entities) do
    if e.type == 'enemy' and not e.alive and e.respawnTimer then
      e.respawnTimer = e.respawnTimer - dt
      if e.respawnTimer <= 0 then
        local s = e.respawnSnap
        if pl and Physics.rectsOverlap(pl, {x=s.x, y=s.y, w=s.w, h=s.h}) then
          e.respawnTimer = 0
        else
          for k in pairs(e) do if k ~= 'respawnSnap' and s[k] == nil then e[k]=nil end end
          for k, v in pairs(s) do e[k] = v end
          e.respawnTimer = nil
          spawnFx(e, 'respawn')
          if audio and e.props and e.props.respawnSoundId then audio.play(e.props.respawnSoundId) end
        end
      end
    end
  end

  for _, e in ipairs(entities) do
    -- Every entity advances its animation clock (goalposts such as stomper_door included).
    if e.type ~= 'enemy' and not e.isTrackSaw and not e.isHazardEnemy then e.animTimer = (e.animTimer or 0) + dt end
    if (e.type=='enemy' or e.isTrackSaw or e.isHazardEnemy) and e.alive then
      updateEnemy(e, dt, pl, audio)
    elseif e.type == 'item' and not e.collected then
      e.animTimer = (e.animTimer or 0) + dt
      if e.isPhysicsDrop and not e.settled then
        e.vy = math.min((e.vy or 0) + GRAVITY * physicsScale * dt, 800 * physicsScale)
        Physics.update(e, Map, dt)
        if e.grounded then
          e.vy = e.vy * -0.45
          if math.abs(e.vy) < 20 then e.vy = 0; e.settled = true end
        end
      end
      if pl and Physics.rectsOverlap(pl, e) then
        e.collected = true
        spawnFx(e, 'collect')
        spawnFx(pl, 'collect')
        local subtype = e.subtype or 'item'
        Entities.inventory[subtype] = (Entities.inventory[subtype] or 0) + 1
        Entities.scoreDelta = Entities.scoreDelta + (tonumber(e.props.score) or 100)
        if string.sub(subtype, 1, 4) == 'key_' then
          -- Same colour rule as checkItemCollisions: props.key_color, else the segment after key_, else blue.
          local color = e.props.key_color
          if color == nil or color == '' then color = string.match(subtype, '^key_([^_]*)') end
          if color == nil or color == '' then color = 'blue' end
          Entities.flags['key_' .. color] = true
        end
        -- JS checkItemCollisions bomb branch: a Kenney16 bomb item also adds a kenney16_bomb; the item sets the bomb sounds.
        if subtype == 'bomb' then
          local props = e.props or {}
          if props.kenney16SpriteSet == 'bomb' then
            Entities.inventory.kenney16_bomb = (Entities.inventory.kenney16_bomb or 0) + 1
          end
          Entities.bombSounds = { setSoundId = props.bombSetSoundId, explodeSoundId = props.bombExplodeSoundId }
        end
        if subtype == 'stomper_gem' then Entities.gemsCollected = Entities.gemsCollected + 1 end
        -- JS checkItemCollisions: the star lasts props.duration seconds (default 10).
        if subtype == 'star' and pl then
          local duration = tonumber(e.props.duration)
          pl.starTime = (duration and duration ~= 0) and duration or 10
        end
        if subtype == 'coin' or string.sub(subtype, 1, 5) == 'coin_' then Entities.coinDelta = Entities.coinDelta + 1 end
        if subtype == 'bomb' then
          if audio then audio.play('collect_item') end
        elseif audio then
          audio.play('collect_coin')
        end
      end
    elseif e.type == 'obstacle' and not e.destroyed then
      if string.match(e.subtype or '', '^pf_platform_') then
        updatePixelFrogPlatform(e, dt, pl, audio)
      elseif e.pfFan then
        PFFan.update(e, dt, pl)
      elseif e.pfSaw then
        updatePixelFrogSaw(e, dt, pl, audio)
      elseif K16_LIQUID_TILES[e.subtype] then
        updateK16Liquid(e, dt, pl, audio)
      elseif e.subtype == 'stomper_spikes' or string.match(e.subtype or '', '^stomper_spikes_') then
        local direction = string.match(e.subtype or '', '^stomper_spikes_(%a+)$') or ((e.props and e.props.spikeDirection) or 'up')
        local spikeHit
        if direction == 'down' then spikeHit = {x=e.x, y=e.y, w=e.w, h=e.h*0.75}
        elseif direction == 'left' then spikeHit = {x=e.x+e.w*0.25, y=e.y, w=e.w*0.75, h=e.h}
        elseif direction == 'right' then spikeHit = {x=e.x, y=e.y, w=e.w*0.75, h=e.h}
        else spikeHit = {x=e.x, y=e.y+e.h*0.25, w=e.w, h=e.h*0.75} end
        if pl and pl.invincible <= 0 and Physics.rectsOverlap(pl, spikeHit) then pl.invincible = 2; if audio then audio.play('player_die') end end
      elseif string.match(e.subtype or '', '^pf_spikes_') then
        local spikeHit = {x=e.x, y=e.y, w=e.w, h=e.h}
        if pl and pl.invincible <= 0 and Physics.rectsOverlap(pl, spikeHit) then pl.invincible = 2; if audio then audio.play('player_die') end end
      elseif e.subtype == 'rr_spikes' or string.match(e.subtype or '', '^rr_spikes_') then
        local dir = string.match(e.subtype or '', '^rr_spikes_b_(%a+)$') or string.match(e.subtype or '', '^rr_spikes_(%a+)$') or 'up'
        local spikeHit
        if dir == 'down' then spikeHit = {x=e.x, y=e.y, w=e.w, h=e.h*0.75}
        elseif dir == 'left' then spikeHit = {x=e.x+e.w*0.25, y=e.y, w=e.w*0.75, h=e.h}
        elseif dir == 'right' then spikeHit = {x=e.x, y=e.y, w=e.w*0.75, h=e.h}
        else spikeHit = {x=e.x, y=e.y+e.h*0.25, w=e.w, h=e.h*0.75} end
        if pl and pl.invincible <= 0 and Physics.rectsOverlap(pl, spikeHit) then pl.invincible = 2; if audio then audio.play('player_die') end end
      elseif e.subtype == 'stomper_spike_block' or string.match(e.subtype or '', '^stomper_spike_block_') then
        local cycle = math.max(0.5, tonumber(e.props.cycleDuration) or 2)
        local activeFrom = math.min(cycle, tonumber(e.props.activeFrom) or 1.1)
        e.timer = (e.timer + dt) % cycle
        e.spikesOut = e.timer >= activeFrom
        e.spikeDirection = string.match(e.subtype or '', '^stomper_spike_block_(%a+)$') or
          (e.props.direction == 'down' or e.props.direction == 'left' or e.props.direction == 'right') and e.props.direction or 'up'
        if e.spikesOut and pl and pl.invincible <= 0 then
          local thickness = (e.w or Map.tileSize) * 0.5
          local direction = e.spikeDirection
          local spikeHit
          if direction == 'down' then spikeHit = {x=e.x, y=e.y+e.h, w=e.w, h=thickness}
          elseif direction == 'left' then spikeHit = {x=e.x-thickness, y=e.y, w=thickness, h=e.h}
          elseif direction == 'right' then spikeHit = {x=e.x+e.w, y=e.y, w=thickness, h=e.h}
          else spikeHit = {x=e.x, y=e.y-thickness, w=e.w, h=thickness} end
          if Physics.rectsOverlap(pl, spikeHit) then pl.invincible = 2; if audio then audio.play('player_die') end end
        end
      elseif e.subtype == 'stomper_shooting_block' or string.match(e.subtype or '', '^stomper_shooting_block_') then
        local directions = {
          stomper_shooting_block_up={x=0,y=-1}, stomper_shooting_block_down={x=0,y=1},
          stomper_shooting_block_left={x=-1,y=0}, stomper_shooting_block_right={x=1,y=0},
          up={x=0,y=-1}, down={x=0,y=1}, left={x=-1,y=0}, right={x=1,y=0}
        }
        local direction = directions[e.subtype] or directions[e.props.direction]
        if not direction then
          local configured = tonumber(e.props.direction)
          direction = {x=(not configured or configured < 0) and -1 or 1,y=0}
        end
        local function muzzlePosition(dir)
          return {
            x=dir.x < 0 and e.x-Map.tileSize or (dir.x > 0 and e.x+e.w or e.x+((e.w or Map.tileSize)-Map.tileSize)/2),
            y=dir.y < 0 and e.y-Map.tileSize or (dir.y > 0 and e.y+e.h or e.y+((e.h or Map.tileSize)-Map.tileSize)/2)
          }
        end
        local function muzzleBlocked(dir)
          local muzzle = muzzlePosition(dir)
          local tx = math.floor((muzzle.x + Map.tileSize / 2) / Map.tileSize)
          local ty = math.floor((muzzle.y + Map.tileSize / 2) / Map.tileSize)
          if tx < 0 or tx >= Map.width or ty < 0 or ty >= Map.height then return true end
          local flags = Map.getTileFlags(tx, ty)
          return flags and flags.solid ~= false
        end
        local opposite = {x=-direction.x,y=-direction.y}
        if e.subtype == 'stomper_shooting_block' and muzzleBlocked(direction) and not muzzleBlocked(opposite) then direction = opposite end
        e.shootDirection = direction
        e.shotTimer = (e.shotTimer or 0) + dt
        local firstDelay = math.max(0.1, tonumber(e.props.firstShotDelay) or 1.5)
        local interval = math.max(0.2, tonumber(e.props.interval) or 3)
        local shotAt = e.hasFired and interval or firstDelay
        local mouthOpenDuration = math.min(0.3, math.max(0.1, interval * 0.12))
        e.openTimer = math.max(0, (e.openTimer or 0) - dt)
        e.state = (e.openTimer > 0 or e.shotTimer >= shotAt - mouthOpenDuration) and 'open' or 'idle'
        if e.shotTimer >= shotAt then
          e.shotTimer = 0; e.hasFired = true; e.openTimer = mouthOpenDuration; e.state = 'open'
          local muzzle = muzzlePosition(direction)
          local speed = (tonumber(e.props.speed) or 120) * physicsScale
          table.insert(entities, {type='enemy', subtype='stomper_projectile', x=muzzle.x, y=muzzle.y, w=Map.tileSize, h=Map.tileSize, vx=direction.x * speed, vy=direction.y * speed, direction=direction.x ~= 0 and direction.x or direction.y, projectileDirection={x=direction.x,y=direction.y}, alive=true, props={pattern='static'}, tileId='Stomper_Object_shooting_shoot1', baseTileId='Stomper_Object_shooting_shoot1', state='fly', animTimer=0})
        end
      elseif (e.subtype == 'stomper_crate' or e.subtype == 'stomper_breakable_brick') and pl and (pl._stomping or pl._stompImpact) and Physics.rectsOverlap(pl, e) then
        e.destroyed = true
        spawnFx(e, 'break')
        if audio then audio.play('block_smash') end
        local count = e.subtype == 'stomper_crate' and math.max(0, math.min(20, tonumber(e.props.gemsSpawn) or 3)) or 0
        local launch = {{-120,-220},{120,-220},{0,-300}}
        for i=1,count do
          local impulse = launch[(i-1) % #launch + 1]
          table.insert(entities, {type='item', subtype='stomper_gem', x=e.x, y=e.y-Map.tileSize*0.4, w=Map.tileSize, h=Map.tileSize, vx=impulse[1], vy=impulse[2], grounded=false, alive=true, isPhysicsDrop=true, settled=false, collected=false, animTimer=0, state='spin', tileId='Stomper_Object_gems_gem1', baseTileId='Stomper_Object_gems_gem1', props={score=200}})
        end
      end
    elseif e.type == 'goalpost' and e.subtype == 'pf_save_point' then
      updatePixelFrogSavePoint(e, dt, pl)
    elseif e.type == 'goalpost' and e.subtype == 'pf_trophy' then
      updatePixelFrogTrophy(e, dt, pl)
    elseif e.type == 'goalpost' and e.subtype == 'stomper_door' then
      e.state = Entities.gemsCollected >= math.max(0, tonumber(e.props.requiredGems) or 3) and 'active' or 'idle'
    end
    -- Kenney16 flag: the raise timer runs once the player touches it (updateGoalposts in HTML).
    if e.type == 'goalpost' and e.props and e.props.kenney16FlagColor then
      if e._kenney16FlagStarted then e._kenney16FlagRaiseTimer = (e._kenney16FlagRaiseTimer or 0) + dt end
    end
  end
  -- PR61.3: as checkGoalpostCollisions, only the first overlapping goalpost counts. A small door opens on
  -- touch; a locked door opens on touch with its keyColor key, which is then used up.
  -- A paired door is entered with the action key, not on touch; the door just arrived at is not re-entered
  -- until the player leaves every goalpost (HTML checkGoalpostCollisions).
  if pl then
    local first = nil
    for _, e in ipairs(entities) do
      if e.type == 'goalpost' and Physics.rectsOverlap(pl, goalHitbox(e)) then first = e; break end
    end
    if first and first.props and first.props.kenney16FlagColor and not first._kenney16FlagStarted then
      first._kenney16FlagStarted = true; first._kenney16FlagRaiseTimer = 0
    end
    -- A Kenney16 flag exits once its raise has finished, overlap or not (JS flagReady lets a ready flag through the loop).
    for _, e in ipairs(entities) do
      if e.type == 'goalpost' and e.props and e.props.kenney16FlagColor and e._kenney16FlagStarted and (e._kenney16FlagRaiseTimer or 0) >= 1.28 and not e._kenney16FlagCompleted then
        e._kenney16FlagCompleted = true
        recordLevelExit(e)
      end
    end
    if not first then pl._lastGoalId = nil end
    updateBombs(dt, pl, audio)
    -- Tile goal: a goal tile under the player counts as a goalpost, as getGoalTileAtPlayer does in HTML.
    if not first then first = tileGoalAt(pl) end
    if first then
      if first.subtype == 'paired_door' then
        if actionHeld and pl._lastGoalId ~= first.id then handlePairedDoor(pl, first, audio, camera) end
      elseif first.subtype == 'small_door' and not first.isOpened then
        first.isOpened = true
      elseif first.subtype == 'small_door' then
        -- Once open, an overlapped small door clears the level (HTML: opened doors fall through to triggered = isOverlapping).
        recordLevelExit(first)
      elseif first.subtype == 'locked_door' and not first.isOpened then
        local color = first.props.keyColor or 'blue'
        if Entities.flags['key_' .. color] then
          first.isOpened = true
          Entities.flags['key_' .. color] = false
        end
      elseif first.subtype == 'locked_door' then
        recordLevelExit(first)
      elseif first.props and first.props.kenney16FlagColor then
        -- Kenney16 flags exit in the loop above, once their raise has finished.
      elseif (first.props and first.props.isCheckpoint) or first.subtype == 'save_point' then
        -- Save points and signs are checkpoints, never exits (HTML checkGoalpostCollisions).
      elseif first.subtype == 'pf_trophy' then
        -- The trophy exits from updatePixelFrogTrophy once its delay has run.
      elseif first.subtype == 'stomper_door' then
        if first.state == 'active' then recordLevelExit(first) end
      elseif first.subtype == 'sign_exit' then
        -- A sign exits once the player is past its centre line (HTML checkGoalpostCollisions).
        if pl.x > first.x + Map.tileSize * 0.5 then recordLevelExit(first) end
      elseif first.subtype == 'bonus_door' then
        -- A bonus door clears the level on overlap (HTML checkGoalpostCollisions default: triggered = isOverlapping).
        recordLevelExit(first)
      else
        -- Goal flags and goal tiles trigger on overlap (HTML default: triggered = isOverlapping).
        recordLevelExit(first)
      end
    end
    checkPairedWarps(pl, audio)
  end
  if pl then pl._stompImpact = false; if pl.grounded then pl._stomping = false end end
  updateFx(dt)
end

-- Bomb sprites (JS renderer.js.tpl): Kenney16 bombs cycle bomb-red/bomb-yellow, others bomb/bomb_active,
-- flipping every 10 renders.
${LUA_SEGMENT_DRAW}

local drawFrame = 0
function Entities.bombTile(b, frame)
  local active = math.floor(frame / 10) % 2 == 0
  if b.spriteSet == 'kenney16' then return active and 'bomb-red' or 'bomb-yellow' end
  return active and 'bomb' or 'bomb_active'
end

function Entities.draw()
  drawFrame = drawFrame + 1
  for _, e in ipairs(entities) do
    local visible = (e.type == 'enemy' and e.alive) or
      (e.type == 'item' and not e.collected) or
      (e.type == 'obstacle' and not e.destroyed) or e.type == 'goalpost' or
      e.type == 'npc' or e.type == 'decoration'
    if visible then
      if e._segments then
        drawSegmentedEnemy(e)
      elseif e.subtype == 'pf_save_point' or e.subtype == 'pf_trophy' then
        drawPixelFrogGoal(e)
      elseif e.subtype == 'stomper_spikes' or string.match(e.subtype or '', '^stomper_spikes_') then
        local direction = string.match(e.subtype or '', '^stomper_spikes_(%a+)$') or ((e.props and e.props.spikeDirection) or 'up')
        love.graphics.push()
        love.graphics.translate(e.x + e.w / 2, e.y + e.h / 2)
        if direction == 'down' then love.graphics.rotate(math.pi)
        elseif direction == 'left' then love.graphics.rotate(-math.pi / 2)
        elseif direction == 'right' then love.graphics.rotate(math.pi / 2) end
        Map.drawTile(e.tileId, -e.w / 2, -e.h / 2, e.w, e.h)
        love.graphics.pop()
      elseif e.subtype == 'stomper_spike_block' or string.match(e.subtype or '', '^stomper_spike_block_') then
        Map.drawTile(e.baseTileId or e.tileId, e.x, e.y, e.w, e.h)
        if e.spikesOut then
          local direction = e.spikeDirection or 'up'
          local spikeX = direction == 'left' and e.x - Map.tileSize or (direction == 'right' and e.x + e.w or e.x)
          local spikeY = direction == 'up' and e.y - Map.tileSize or (direction == 'down' and e.y + e.h or e.y)
          love.graphics.push()
          love.graphics.translate(spikeX + Map.tileSize / 2, spikeY + Map.tileSize / 2)
          if direction == 'down' then love.graphics.rotate(math.pi)
          elseif direction == 'left' then love.graphics.rotate(-math.pi / 2)
          elseif direction == 'right' then love.graphics.rotate(math.pi / 2) end
          Map.drawTile('Stomper_Terrain_spikes_out', -Map.tileSize / 2, -Map.tileSize / 2, Map.tileSize, Map.tileSize)
          love.graphics.pop()
        end
      elseif e.pfSurface then
        -- Sand and mud draw over the player (below); ice draws under it.
        if e.subtype == 'pf_ice' then drawPixelFrogSurface(e) end
      elseif e.pfSaw then
        drawPixelFrogSaw(e)
      elseif K16_LIQUID_TILES[e.subtype] then
        drawK16Liquid(e)
      elseif e.tileId then
        local tileId = resolveTile(e) or e.tileId
        local direction = e.projectileDirection or e.shootDirection
        if not direction and (e.subtype == 'stomper_shooting_block' or string.match(e.subtype or '', '^stomper_shooting_block_')) then
          local directions = {
            stomper_shooting_block_up={x=0,y=-1}, stomper_shooting_block_down={x=0,y=1},
            stomper_shooting_block_left={x=-1,y=0}, stomper_shooting_block_right={x=1,y=0},
            up={x=0,y=-1}, down={x=0,y=1}, left={x=-1,y=0}, right={x=1,y=0}
          }
          direction = directions[e.subtype] or directions[e.props and e.props.direction]
          if not direction then
            local configured = tonumber(e.props and e.props.direction)
            direction = {x=(not configured or configured < 0) and -1 or 1,y=0}
          end
        end
        if direction then
          local w, h = e.w or Map.tileSize, e.h or Map.tileSize
          love.graphics.push()
          love.graphics.translate(e.x + w / 2, e.y + h / 2)
          if direction.y ~= 0 then love.graphics.rotate(direction.y < 0 and -math.pi / 2 or math.pi / 2)
          elseif direction.x < 0 then love.graphics.scale(-1, 1) end
          Map.drawTile(tileId, -w / 2, -h / 2, w, h)
          love.graphics.pop()
        else
          Map.drawTile(tileId, e.x, e.y, e.w or Map.tileSize, e.h or Map.tileSize)
        end
      else
        local colors = {enemy={0.9,0.2,0.2},item={0.9,0.7,0.1},obstacle={1.0,0.5,0.0},goalpost={0.6,0.2,0.9},npc={0.2,0.8,0.4},decoration={0.3,0.8,0.3}}
        love.graphics.setColor(colors[e.type] or {0.5,0.5,0.5})
        love.graphics.rectangle('fill', e.x, e.y, e.w, e.h)
        love.graphics.setColor(1,1,1)
      end
    end
  end
  if player then
    -- The player sinks into sand and mud (drawn only, as in the HTML export).
    local sinkY = player.y + (player._pfSink or 0) * Map.tileSize
    if player.tileId then Map.drawTile(resolveTile(player) or player.tileId, player.x, sinkY, player.w, player.h)
    else
      love.graphics.setColor(0.9,0.2,0.2)
      love.graphics.rectangle('fill', player.x, sinkY, player.w, player.h)
      love.graphics.setColor(1,1,1)
    end
  end
  -- Sand and mud draw over the player.
  for _, e in ipairs(entities) do
    if e.pfSurface and e.subtype ~= 'pf_ice' and e.alive ~= false and not e.destroyed then drawPixelFrogSurface(e) end
  end
  for _, b in ipairs(bombs) do
    Map.drawTile(Entities.bombTile(b, drawFrame), b.x, b.y, b.w, b.h)
  end
  drawFx()
end

return Entities
`;
}
