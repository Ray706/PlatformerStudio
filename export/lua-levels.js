// Multi-level Lua data: every project level as a record keyed by id (levels.lua).
// Map.load and Entities.load still read the start level from map.lua and entities.lua;
// levels.lua gives every level's layers, entities and narrative nodes so a level switch can read them.
import { hexToRgbLua, luaTableFromJson } from './lua-utils.js';

// Layer records for Lua tile drawing and collision. buildLuaMap and buildLuaLevels both use this.
export function luaLayerRecords(layers) {
  return (layers || []).map(l => ({
    name: l.name,
    visible: l.visible,
    solid: l.solid,
    type: l.type || 'tile',
    data: l.data,
    scrollSpeedX: l.scrollSpeedX !== undefined ? l.scrollSpeedX : 1,
    scrollSpeedY: l.scrollSpeedY !== undefined ? l.scrollSpeedY : 1,
    infiniteTiling: !!l.infiniteTiling,
    infiniteTilingX: !!l.infiniteTilingX,
    infiniteTilingY: !!l.infiniteTilingY,
    opacity: l.opacity !== undefined ? l.opacity : 1
  }));
}

function rgbArray(hex) {
  const [r, g, b] = hexToRgbLua(hex).split(', ').map(Number);
  return [r, g, b];
}

export function buildLuaLevels(mapData) {
  const levels = mapData.project?.levels || [];
  const startConfig = mapData.startScreenConfig || {};
  const startId = startConfig.enabled && startConfig.startLevelId ? startConfig.startLevelId : null;
  const tileSize = Number(mapData.tileSize) || 32;
  const byId = {};
  levels.forEach((level, index) => {
    const width = level.width || mapData.width;
    const height = level.height || mapData.height;
    byId[level.id] = {
      id: level.id,
      name: level.name || '',
      index: index + 1,
      width,
      height,
      widthPx: width * tileSize,
      heightPx: height * tileSize,
      bgColor: rgbArray(level.bgColor || mapData.bgColor || '#008EFD'),
      levelMusicId: level.levelMusicId || null,
      cutsceneRecordingId: level.cutsceneRecordingId || null,
      layers: luaLayerRecords(level.layers),
      entities: level.entities || [],
      narrativeNodes: level.narrativeNodes || []
    };
  });
  return [
    '-- levels.lua',
    '-- Every project level as data, keyed by id. Levels.order is the project order.',
    '-- map.lua and entities.lua still hold the start level; Levels.get(id) gives any level for a switch.',
    'local Levels = {}',
    'Levels.startId = ' + (startId ? luaTableFromJson(startId) : 'nil'),
    'Levels.order = ' + luaTableFromJson(levels.map(level => level.id)),
    'Levels.overworld = ' + (mapData.project?.overworld ? luaTableFromJson(mapData.project.overworld) : 'nil'),
    'Levels.byId = ' + luaTableFromJson(byId),
    'function Levels.get(id) return Levels.byId[id] end',
    'function Levels.exists(id) return Levels.byId[id] ~= nil end',
    'return Levels',
    ''
  ].join('\n');
}
