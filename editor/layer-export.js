import { state, getTileAt } from './state.js';
import { getTileDrawRect } from '../utils/tile-rendering.js';

/**
 * Rasterize editor layers to a standalone PNG.
 *
 * Exports deliberately use the map's native pixel dimensions rather than the
 * viewport canvas dimensions, so zoom, pan, grid, collision overlays, and
 * selections never leak into downloaded artwork.
 */

function safeFilename(value, fallback = 'map') {
  const name = String(value || fallback)
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return name || fallback;
}

function findTile(tileId) {
  if (!tileId) return null;
  for (const sprite of state.sprites || []) {
    const tile = (sprite.tiles || []).find(candidate => candidate.id === tileId);
    if (tile && sprite.img) return { sprite, tile };
  }
  return null;
}

function drawTile(ctx, tileId, px, py, cellSize, scaleToGrid = true) {
  const match = findTile(tileId);
  if (!match) return false;

  const { sprite, tile } = match;
  const rect = scaleToGrid === false
    ? {
        x: 0, y: 0,
        width: Number(tile.sw) || cellSize,
        height: Number(tile.sh) || cellSize,
        rotation: ((Number(tile.rotation) || 0) % 360 + 360) % 360,
        unrotatedWidth: Number(tile.sw) || cellSize,
        unrotatedHeight: Number(tile.sh) || cellSize,
      }
    : getTileDrawRect(tile, cellSize, state.tileFlags?.[tileId]?.verticalAlign);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (rect.rotation) {
    ctx.translate(px + rect.x + rect.width / 2, py + rect.y + rect.height / 2);
    ctx.rotate(rect.rotation * Math.PI / 180);
    ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh,
      -rect.unrotatedWidth / 2, -rect.unrotatedHeight / 2, rect.unrotatedWidth, rect.unrotatedHeight);
  } else if (tile.flipX) {
    ctx.translate(px + rect.x + rect.width, py + rect.y);
    ctx.scale(-1, 1);
    ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh, 0, 0, rect.width, rect.height);
  } else {
    ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh,
      px + rect.x, py + rect.y, rect.width, rect.height);
  }
  ctx.restore();
  return true;
}

function drawTileLayer(ctx, map, layer) {
  const width = Number(map.width) || 0;
  const height = Number(map.height) || 0;
  const tileSize = Number(map.tileSize) || 1;
  const tilingX = !!layer.infiniteTilingX;
  const tilingY = !!layer.infiniteTilingY;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sourceX = tilingX ? x % width : x;
      const sourceY = tilingY ? y % height : y;
      const tileId = getTileAt(layer, sourceX, sourceY);
      if (tileId) {
        drawTile(ctx, tileId, x * tileSize, y * tileSize, tileSize, layer.scaleToGrid !== false);
      }
    }
  }
}

function drawEntity(ctx, entity, tileSize) {
  const px = Number(entity.x) * tileSize;
  const py = Number(entity.y) * tileSize;
  if (!Number.isFinite(px) || !Number.isFinite(py)) return;

  if (entity.type === 'particle') {
    const colors = { fire: '#ff4400', smoke: '#888888', sparkle: '#ffff00', custom: '#00aaff' };
    const color = colors[entity.subtype] || colors.custom;
    ctx.save();
    ctx.fillStyle = `${color}66`;
    ctx.fillRect(px, py, tileSize, tileSize);
    ctx.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(
        px + tileSize * (0.2 + (i % 3) * 0.25),
        py + tileSize * (0.25 + (i / 5) * 0.55),
        tileSize * 0.08,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (entity.type === 'goalpost') {
    if (entity.props?.kenney16FlagColor) {
      const color = entity.props.kenney16FlagColor;
      drawTile(ctx, color + '-pole-base', px, py, tileSize);
      drawTile(ctx, color + '-pole-mid', px, py - tileSize, tileSize);
      drawTile(ctx, color + '-pole-top', px, py - tileSize * 2, tileSize);
      drawTile(ctx, entity.tileId, px + tileSize / 2, py, tileSize);
      return;
    }
    const tileId = entity.subtype === 'bonus_door' ? 'door_open' : (
      entity.subtype === 'locked_door' ? 'door_closed' : null
    );
    const topId = entity.subtype === 'bonus_door' ? 'door_open_top' : (
      entity.subtype === 'locked_door' ? 'door_closed_top' : null
    );
    if (tileId) drawTile(ctx, tileId, px, py, tileSize);
    if (topId) drawTile(ctx, topId, px, py - tileSize, tileSize);
    if (tileId || topId) return;
  }

  if (entity.tileId && drawTile(ctx, entity.tileId, px, py, tileSize)) return;

  const colors = {
    spawnpoint: '#00aaff',
    enemy: '#ff4444',
    item: '#ffcc00',
    obstacle: '#ff8800',
    npc: '#33cc66',
    goalpost: '#aa44ff',
  };
  const color = colors[entity.type] || '#888888';
  ctx.save();
  ctx.fillStyle = `${color}88`;
  ctx.fillRect(px + 1, py + 1, tileSize - 2, tileSize - 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.max(8, tileSize * 0.3)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(entity.type || '?').charAt(0).toUpperCase(), px + tileSize / 2, py + tileSize / 2);
  ctx.restore();
}

function drawEntityLayer(ctx, map, layer) {
  const tileSize = Number(map.tileSize) || 1;
  const entityLayers = (map.layers || []).filter(candidate =>
    candidate.type === 'entity' || candidate.type === 'entities'
  );
  const decorationLayers = (map.layers || []).filter(candidate => candidate.type === 'decoration');
  const entities = [...(map.entities || []).filter(entity => {
    if (entity.layerId) return entity.layerId === layer.id;
    if (entity.type === 'decoration') {
      return layer.id === decorationLayers[0]?.id ||
        (!decorationLayers.length && layer.id === entityLayers[0]?.id);
    }
    return layer.id === entityLayers[0]?.id;
  })].sort((a, b) => {
    const dy = (Number(a.y) || 0) - (Number(b.y) || 0);
    return dy || String(a.id || '').localeCompare(String(b.id || ''));
  });
  entities.forEach(entity => drawEntity(ctx, entity, tileSize));
}

function drawLayerContent(ctx, map, layer) {
  if (layer.type === 'tile' || layer.type === 'mask') {
    drawTileLayer(ctx, map, layer);
  } else if (layer.type === 'entity' || layer.type === 'entities' || layer.type === 'decoration') {
    drawEntityLayer(ctx, map, layer);
  }
}

function createExportCanvas(map) {
  const width = Math.max(1, Math.floor(Number(map.width) * Number(map.tileSize)));
  const height = Math.max(1, Math.floor(Number(map.height) * Number(map.tileSize)));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function downloadCanvas(canvas, filename) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error('The browser could not create a PNG.'));
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve();
    }, 'image/png');
  });
}

export async function exportLayerAsPng(layer) {
  if (!layer) return;
  const { canvas, ctx } = createExportCanvas(state.map);
  drawLayerContent(ctx, state.map, layer);
  await downloadCanvas(canvas, `${safeFilename(state.map.name, 'map')}-${safeFilename(layer.name, 'layer')}.png`);
}

export async function exportAllLayersAsPng({ transparentBackground = false } = {}) {
  const map = state.map;
  const { canvas, ctx } = createExportCanvas(map);
  if (!transparentBackground) {
    ctx.fillStyle = map.bgColor || '#008EFD';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Match the editor's compositing order: tile artwork first, then entities,
  // then masks. Hidden layers stay excluded, just as they are in the viewport.
  const visibleLayers = (map.layers || []).filter(layer => layer.visible !== false);
  visibleLayers
    .filter(layer => layer.type === 'tile')
    .forEach(layer => drawTileLayer(ctx, map, layer));
  visibleLayers
    .filter(layer => layer.type === 'entity' || layer.type === 'entities' || layer.type === 'decoration')
    .forEach(layer => drawEntityLayer(ctx, map, layer));
  visibleLayers
    .filter(layer => layer.type === 'mask')
    .forEach(layer => {
      // A mask is useful as a standalone exported layer. In the composite it
      // clips the existing artwork, matching destination-in in the editor.
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      drawTileLayer(ctx, map, layer);
      ctx.restore();
    });

  await downloadCanvas(canvas, `${safeFilename(map.name, 'map')}-all-layers.png`);
}
