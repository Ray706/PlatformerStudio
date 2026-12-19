import { hexToRgbLua, escapeLuaString, luaTableFromJson } from './lua-utils.js';

export function buildLuaNarrative(mapData) {
  return `-- narrative.lua
-- R17.2 Ported Narrative Manager to Lua runtime
local Narrative = {}
local nodes = ${luaTableFromJson(mapData.narrativeNodes || [])}
local active = nil
local onClose = nil
local font = nil
local choiceFont = nil

function Narrative.load()
  font = love.graphics.newFont(14)
  choiceFont = love.graphics.newFont(12)
end

function Narrative.startDialogue(text)
  active = { text = text, branches = {} }
end

function Narrative.startNode(node, callback)
  active = node; onClose = callback
end

function Narrative.draw()
  if not active then return end
  local W, H = love.graphics.getWidth(), love.graphics.getHeight()
  local boxW, boxH = 400, 120
  local boxX, boxY = (W - boxW)/2, H - boxH - 20
  
  love.graphics.setColor(0,0,0,0.9)
  love.graphics.rectangle('fill', boxX, boxY, boxW, boxH, 8, 8)
  love.graphics.setColor(1,1,1)
  love.graphics.rectangle('line', boxX, boxY, boxW, boxH, 8, 8)
  
  love.graphics.setFont(font)
  love.graphics.printf(active.text or '', boxX + 15, boxY + 15, boxW - 30)
  
  love.graphics.setFont(choiceFont)
  if not active.branches or #active.branches == 0 then
    love.graphics.printf('[Enter] Continue', boxX + 15, boxY + boxH - 25, boxW - 30, 'right')
  else
    for i, b in ipairs(active.branches) do
      love.graphics.printf(string.format('%d) %s', i, b.label or ''), boxX + 15, boxY + 60 + (i-1)*16, boxW - 30)
    end
  end
end

function Narrative.keypressed(key)
  if not active then return end
  if key=='return' or key=='space' then
    if not active.branches or #active.branches==0 then
      local cb=onClose; active=nil; if cb then cb(nil) end
    end
  end
  for i=1,9 do
    if key==tostring(i) and active.branches and active.branches[i] then
      local branch=active.branches[i]; local cb=onClose
      active=nil; if cb then cb(branch) end
    end
  end
end

function Narrative.isActive() return active ~= nil end

return Narrative
`;
}

export function buildLuaSounds(soundsData) {
  return `-- sounds.lua
-- R21.2 Procedural Audio & ADSR Synthesizer for L\u00D6VE 2D
local Sounds = {}
local defs = ${luaTableFromJson(soundsData || [])}
local sources = {} -- action/id -> source

function Sounds.load()
  local sampleRate = 44100
  for _, snd in ipairs(defs) do
    local wave = snd.wave or 'square'
    if wave == 'sampler' and snd.sampleData then
      local src = love.audio.newSource(snd.sampleData, 'static')
      sources[snd.id] = src
      if snd.assignedTo and snd.assignedTo ~= "" then
        sources[snd.assignedTo] = src
      end
    else
    local duration = snd.duration or 0.3
    local sampleCount = math.ceil(duration * sampleRate)
    local data = love.sound.newSoundData(sampleCount, sampleRate, 16, 1)
    
    local freq = snd.freq or 440
    local freqEnd = snd.freqEnd or freq
    local volume = snd.volume or 0.5
    
    -- ADSR Times
    local atk = snd.attack or 0.01
    local dec = snd.decay or 0.1
    local sus = snd.sustain or 0.3
    local rel = snd.release or 0.2
    
    local atkSamples = math.floor(atk * sampleRate)
    local decSamples = math.floor(dec * sampleRate)
    local relSamples = math.floor(rel * sampleRate)
    local susLevel = volume * sus

    local phase = 0
    for i = 0, sampleCount - 1 do
      local t = i / sampleRate
      
      -- 1. ADSR Envelope calculation
      local env = 0
      if i < atkSamples then
        env = (i / atkSamples) * volume
      elseif i < atkSamples + decSamples then
        local decT = (i - atkSamples) / decSamples
        env = volume - (volume - susLevel) * decT
      elseif i > sampleCount - relSamples then
        local relT = (i - (sampleCount - relSamples)) / relSamples
        env = susLevel * (1 - relT)
      else
        env = susLevel
      end
      
      -- 2. Frequency sweep
      local currentFreq = freq + (freqEnd - freq) * (i / sampleCount)
      phase = phase + (currentFreq / sampleRate)
      
      -- 3. Wave Generation
      local sample = 0
      if wave == 'sine' then
        sample = math.sin(phase * 2 * math.pi)
      elseif wave == 'square' then
        sample = (phase % 1.0 < 0.5) and 1 or -1
      elseif wave == 'sawtooth' then
        sample = (phase % 1.0) * 2 - 1
      elseif wave == 'triangle' then
        sample = math.abs((phase % 1.0) * 4 - 2) - 1
      end
      
      data:setSample(i, sample * env)
    end
    
    local src = love.audio.newSource(data)
    sources[snd.id] = src
    if snd.assignedTo and snd.assignedTo ~= "" then
      sources[snd.assignedTo] = src
    end
    end
  end
end

function Sounds.play(action)
  local src = sources[action]
  if src then
    src:stop()
    src:play()
  end
end

function Sounds.update(dt) end

return Sounds
`;
}

