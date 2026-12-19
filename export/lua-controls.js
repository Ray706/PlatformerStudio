// PR61.5: shared Lua control dispatch, inserted into entities.lua in its runtime scope.
export const LUA_CONTROLS = `
-- Levers, switches and conveyor direction (engine-collisions.js.tpl, engine-world-objects.js.tpl).
-- Holding B while overlapping one toggles it; the lock stops a held key from firing again until B is released.
-- JSON properties use JS truthiness for optional ids/defaults (Lua treats empty strings and 0 as true).
local function controlValue(value, fallback)
  if value == nil or value == false or value == '' or value == 0 then return fallback end
  return value
end
local LEVER_TILES_KENNEY = {left='kenney-pixel-platformer-16:Level-Left', middle='kenney-pixel-platformer-16:Lever-Middle', right='kenney-pixel-platformer-16:lever-Right'}
local CONVEYOR_DIRECTIONS = {'right', 'down', 'left', 'up'}
local CONVEYOR_SUFFIX = {right='', down='_rot90', left='_rot180', up='_rot270'}

local function conveyorDirectionName(o)
  local configured = controlValue(o._conveyorDirection) or (o.props and controlValue(o.props.conveyorDirection))
  if configured and CONVEYOR_SUFFIX[configured] then return configured end
  local tid = controlValue(o.tileId) or controlValue(o.baseTileId, '')
  if string.find(tid, '_rot90', 1, true) then return 'down' end
  if string.find(tid, '_rot180', 1, true) then return 'left' end
  if string.find(tid, '_rot270', 1, true) then return 'up' end
  return 'right'
end

Entities.conveyorDirectionName = conveyorDirectionName

local function setConveyorDirection(o, direction)
  if not o or o.subtype ~= 'conveyor' or not CONVEYOR_SUFFIX[direction] then return false end
  local baseTile = controlValue(o.baseTileId) or controlValue(o.tileId, 'conveyor')
  for _, s in ipairs({'_rot90', '_rot180', '_rot270'}) do
    if string.sub(baseTile, -#s) == s then baseTile = string.sub(baseTile, 1, -#s - 1); break end
  end
  o._conveyorDirection = direction
  o.props = o.props or {}
  o.props.conveyorDirection = direction
  if controlValue(o.props.kenneyPixelPlatformerConveyorSet) then
    o.tileId = controlValue(o.baseTileId, baseTile)
  else
    o.tileId = baseTile .. CONVEYOR_SUFFIX[direction]
  end
  return true
end

local function cycleConveyorDirection(o, turnDirection)
  local current = 0
  local name = conveyorDirectionName(o)
  for i, d in ipairs(CONVEYOR_DIRECTIONS) do if d == name then current = i - 1 end end
  local step = turnDirection == 'counterclockwise' and -1 or 1
  return setConveyorDirection(o, CONVEYOR_DIRECTIONS[((current + step) % 4) + 1])
end

local function setLeverTile(o, nextPosition)
  local props = o.props or {}
  if not controlValue(props.isCustom) then
    if controlValue(props.kenneyPixelPlatformerLever) then
      o.tileId = LEVER_TILES_KENNEY[nextPosition]
    elseif props.kenney16SpriteSet == 'lever' then
      o.tileId = 'lever-' .. (nextPosition or 'undefined')
    elseif nextPosition == 'left' then o.tileId = 'lever_left'
    elseif nextPosition == 'right' then o.tileId = 'lever_right'
    else o.tileId = 'lever' end
  else
    local customTile
    if nextPosition == 'left' then customTile = props.tileIdLeft
    elseif nextPosition == 'right' then customTile = props.tileIdRight
    else customTile = o.baseTileId end
    if controlValue(customTile) then o.tileId = customTile end
  end
end

local function pullLever(o, pl, audio)
  local props = o.props or {}
  local positions = controlValue(props.validPositions) or {'left', 'middle', 'right'}
  local n = #positions
  local current = controlValue(props.position, 'middle')
  local jsIdx = -1 -- zero-based index as JS indexOf (-1 when absent)
  for i, p in ipairs(positions) do if p == current then jsIdx = i - 1; break end end
  local nextPosition = n > 0 and positions[((jsIdx + 1) % n) + 1] or nil
  props.position = nextPosition
  setLeverTile(o, nextPosition)
  if controlValue(props.targetFlag) then Entities.flags[props.targetFlag] = true end
  if (controlValue(props.behavior, 'rotate_level')) == 'conveyor' then
    for _, c in ipairs(entities) do
      if c.subtype == 'conveyor' and c.id == props.targetConveyorId then
        cycleConveyorDirection(c, props.conveyorTurnDirection)
        break
      end
    end
  else
    Entities.rotateLevelFromTrigger(o, pl)
  end
  if audio then audio.play('block_hit') end
end

local function pressSwitch(o, pl, audio)
  local props = o.props or {}
  props.pressed = not controlValue(props.pressed)
  local behavior = controlValue(props.behavior, 'switch_blocks')
  local color = controlValue(props.color)
  if behavior == 'switch_blocks' and color then
    Entities.flags['switch_' .. color] = props.pressed and true or false
  end
  if not controlValue(props.isCustom) then
    if controlValue(props.kenneyPixelPlatformerSwitchReadyTileId) then
      if props.pressed then o.tileId = props.kenneyPixelPlatformerSwitchPressedTileId
      else o.tileId = props.kenneyPixelPlatformerSwitchReadyTileId end
    elseif props.kenney16SpriteSet == 'switch' then
      o.tileId = (controlValue(props.color, 'blue')) .. '-switch' .. (props.kenney16SwitchVariant == 'b' and '-b' or '') .. (props.pressed and '-down' or '')
    else
      o.tileId = 'switch_' .. (controlValue(props.color, 'blue')) .. (props.pressed and '_pressed' or '')
    end
  else
    local customTile
    if props.pressed then customTile = props.tileIdPressed else customTile = props.tileIdReady end
    if controlValue(customTile) then o.tileId = customTile end
  end
  if controlValue(props.targetFlag) then Entities.flags[props.targetFlag] = props.pressed and true or false end
  if behavior == 'rotate_level' then Entities.rotateLevelFromTrigger(o, pl) end
  if audio then audio.play('block_hit') end
end

-- Switch blocks show their sprite while their colour's flag is on (engine-world-objects.js.tpl).
local function updateSwitchBlockTiles()
  for _, e in ipairs(entities) do
    local color = e.type == 'obstacle' and e.subtype and string.match(e.subtype, '^switch_block_(.+)$')
    if color then
      if Entities.flags['switch_' .. color] then
        local tid = (e.props and e.props.kenney16SpriteSet == 'switch_block') and (color .. '-block') or ('block_' .. color)
        e.tileId = tid
        e.baseTileId = tid
      else
        e.tileId = nil
      end
    end
  end
end

local function updateLeversAndSwitches(pl, actionHeld, audio)
  if not actionHeld then Entities._interactionLock = false end
  local canInteract = actionHeld and not Entities._interactionLock
  if pl and canInteract then
    for _, o in ipairs(entities) do
      local sub = o.subtype or ''
      local isControl = o.type == 'obstacle' and o.alive ~= false and not o.destroyed and
        (sub == 'lever' or sub == 'switch' or string.find(sub, 'custom_', 1, true) ~= nil)
      if isControl and Physics.rectsOverlap(pl, o) then
        if string.find(sub, 'lever', 1, true) then pullLever(o, pl, audio) else pressSwitch(o, pl, audio) end
        -- JS computes canInteract once before the loop: every overlapping control fires this frame.
        Entities._interactionLock = true
      end
    end
  end
  updateSwitchBlockTiles()
end

Entities.updateLeversAndSwitches = updateLeversAndSwitches
`;
