// Lua module for the overworld progression rules (overworld.lua).
// The rules are static Lua text: they take their data as arguments.
export const OVERWORLD_LUA = `-- Overworld progression rules (ported from engine-rules.js.tpl overworldEdgeIsOpen and
-- resolveOverworldProgress). Pure: takes the overworld and the cleared level ids, returns the
-- derived cleared and unlocked node-id sets. Sets are Lua tables keyed by id with value true.
local Overworld = {}

-- JS truthiness: nil, false and the empty string are falsy.
local function truthy(v)
  return v ~= nil and v ~= false and v ~= ""
end

-- A set is a table whose keys are ids; only true values count as members.
local function has(set, id)
  return truthy(id) and set[id] == true
end

-- An edge with no requirement, or whose requirement is cleared, is open.
function Overworld.edgeIsOpen(edge, clearedNodeIds)
  return not truthy(edge.requires) or has(clearedNodeIds, edge.requires)
end

-- Derive progress from the authored overworld, the cleared level ids and the authored unlocks.
-- Returns { clearedNodeIds = set, unlockedNodeIds = set }.
function Overworld.resolveProgress(overworld, clearedLevelIds, authoredUnlockedNodeIds)
  local nodes = (overworld and overworld.nodes) or {}
  local connections = (overworld and overworld.connections) or {}
  local playerNodeId = overworld and overworld.playerNodeId

  local nodeIds = {}
  for _, node in ipairs(nodes) do nodeIds[node.id] = true end

  local clearedNodeIds = {}
  for _, node in ipairs(nodes) do
    if truthy(node.levelId) and has(clearedLevelIds, node.levelId) then
      clearedNodeIds[node.id] = true
    end
  end

  local unlockedNodeIds = {}
  for id, v in pairs(authoredUnlockedNodeIds or {}) do
    if v == true then unlockedNodeIds[id] = true end
  end
  if has(nodeIds, playerNodeId) then unlockedNodeIds[playerNodeId] = true end
  for id in pairs(clearedNodeIds) do unlockedNodeIds[id] = true end

  for _, edge in ipairs(connections) do
    local crossings = { { edge.from, edge.to } }
    if edge.directed == false then
      crossings[2] = { edge.to, edge.from }
    end
    for _, c in ipairs(crossings) do
      local from, to = c[1], c[2]
      if has(clearedNodeIds, from) and has(nodeIds, to) and Overworld.edgeIsOpen(edge, clearedNodeIds) then
        unlockedNodeIds[to] = true
      end
    end
  end

  return { clearedNodeIds = clearedNodeIds, unlockedNodeIds = unlockedNodeIds }
end

-- Authored unlocks: every node not marked locked, as a set keyed by id (HTML _authoredUnlockedNodeIds).
function Overworld.authoredUnlocked(overworld)
  local set = {}
  for _, node in ipairs((overworld and overworld.nodes) or {}) do
    if node.locked ~= true then set[node.id] = true end
  end
  return set
end

return Overworld
`;

export function buildLuaOverworld() {
  return OVERWORLD_LUA;
}
