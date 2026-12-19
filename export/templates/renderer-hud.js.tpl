// renderer-hud.js.tpl — overworld map, FX overlays, HUD and text drawing (PR53.1).
// Split out of renderer.js.tpl; copied onto Renderer.prototype after the class is defined.
class RendererHudMethods {
  renderOverworld(overworld, cursorIndex = 0, engine = null) {
    const ctx = this.ctx;
    const ts = overworld?.tileSize || this.tileSize;
    const width = overworld?.width || 0;
    const height = overworld?.height || 0;
    const nodes = overworld?.nodes || [];
    const current = nodes[cursorIndex] || nodes[0];
    const renderScale = Math.max(0.001, Number(engine?.renderScale) || 1);
    const worldViewportWidth = this.canvas.width / renderScale;
    const worldViewportHeight = this.canvas.height / renderScale;
    const worldWidth = Math.max(1, width * ts);
    const worldHeight = Math.max(1, height * ts);
    const cameraX = Math.max(0, Math.min((Number(current?.x) || 0) - worldViewportWidth / 2, worldWidth - worldViewportWidth));
    const cameraY = Math.max(0, Math.min((Number(current?.y) || 0) - worldViewportHeight / 2, worldHeight - worldViewportHeight));
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = overworld?.bgColor || '#18324a';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save();
    ctx.scale(renderScale, renderScale);
    ctx.translate(-Math.floor(cameraX), -Math.floor(cameraY));
    const layers = (overworld?.layers || []).filter(layer => layer.visible !== false && layer.type === 'tile');
    for (const layer of layers) {
      const scrollX = Number.isFinite(layer.scrollSpeedX) ? layer.scrollSpeedX : 1;
      const scrollY = Number.isFinite(layer.scrollSpeedY) ? layer.scrollSpeedY : 1;
      const infiniteX = !!(layer.infiniteTilingX || layer.infiniteTiling);
      const infiniteY = !!(layer.infiniteTilingY || layer.infiniteTiling);
      const offsetX = Math.floor((scrollX - 1) * 0);
      const offsetY = Math.floor((scrollY - 1) * 0);
      const startCol = Math.max(0, Math.floor(cameraX / ts));
      const endCol = Math.min(width, Math.ceil((cameraX + worldViewportWidth) / ts));
      const startRow = Math.max(0, Math.floor(cameraY / ts));
      const endRow = Math.min(height, Math.ceil((cameraY + worldViewportHeight) / ts));
      ctx.globalAlpha = Number.isFinite(layer.opacity) ? layer.opacity : 1;
      for (let y = startRow; y < endRow; y++) {
        for (let x = startCol; x < endCol; x++) {
          let sourceX = x, sourceY = y;
          if (infiniteX) sourceX = ((x % width) + width) % width;
          if (infiniteY) sourceY = ((y % height) + height) % height;
          const tid = layer.data?.[sourceY]?.[sourceX];
          if (tid) this.drawTile(tid, x * ts + offsetX, y * ts + offsetY, ts, ts);
        }
      }
    }
    ctx.globalAlpha = 1;

    const entityLayers = (overworld?.layers || []).filter(layer =>
      layer.visible !== false && (layer.type === 'entity' || layer.type === 'decoration')
    );
    for (const entity of overworld?.entities || []) {
      const assignedLayer = entity.layerId
        ? (overworld.layers || []).find(layer => layer.id === entity.layerId)
        : entityLayers.find(layer => entity.type === 'decoration'
          ? layer.type === 'decoration'
          : layer.type === 'entity');
      if (assignedLayer && assignedLayer.visible === false) continue;
      if (entity.layerId && !assignedLayer) continue;
      if (!entity.tileId) continue;
      this.drawTile(entity.tileId, Number(entity.x) * ts, Number(entity.y) * ts, ts);
    }

    // Draw progression routes behind nodes. Direction is encoded by the
    // connection metadata and remains graph-driven in the engine.
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3;
    for (const connection of overworld?.connections || []) {
      const from = (overworld.nodes || []).find(node => node.id === connection.from);
      const to = (overworld.nodes || []).find(node => node.id === connection.to);
      if (!from || !to) continue;
      ctx.strokeStyle = connection.locked ? '#ffcc0088' : '#ffffff88';
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      if (connection.directed !== false) {
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        const ax = to.x - Math.cos(angle) * 14, ay = to.y - Math.sin(angle) * 14;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - Math.cos(angle - .5) * 8, ay - Math.sin(angle - .5) * 8);
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - Math.cos(angle + .5) * 8, ay - Math.sin(angle + .5) * 8);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    ctx.font = `${Math.max(12, Math.floor(ts * 0.24))}px monospace`;
    ctx.textAlign = 'center';
    for (const [index, node] of (overworld?.nodes || []).entries()) {
      if (node.visible === false) continue;
      const selected = index === cursorIndex;
      ctx.strokeStyle = selected ? '#fff' : '#ffffff88';
      ctx.fillStyle = node.cleared ? '#44cc44' : (node.locked ? '#666' : '#ffcc00');
      ctx.lineWidth = selected ? 4 : 2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, selected ? 16 : 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      if (node.tileId) this.drawTile(node.tileId, node.x - ts * .4, node.y - ts * .4, ts * .8, ts * .8);
      ctx.fillText(node.label || `Level ${index + 1}`, node.x, node.y + 30);
    }
    if (current && current.visible !== false) {
      ctx.strokeStyle = '#00aaff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(current.x, current.y - 22, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.fillText('Select a level  •  Enter / A to play', 10, 22);
    if (overworld?.runtimeState === 'error') {
      ctx.fillStyle = 'rgba(0,0,0,.72)';
      ctx.fillRect(0, 0, this.canvas.width, 48);
      ctx.fillStyle = '#ffcc00';
      ctx.textAlign = 'center';
      ctx.fillText('Level unavailable — press Enter to return', this.canvas.width / 2, 28);
    }
  }

  drawFxInstances(engine, tileSize) {
    const effects = engine?.fxInstances || [];
    for (const effect of effects) {
      if (effect.text) { this.drawFxText(effect, tileSize); continue; }
      const frames = effect.frames || [];
      if (!frames.length) continue;
      const frameIndex = effect.loop
        ? Math.floor(effect.elapsed * effect.fps) % frames.length
        : Math.min(frames.length - 1, Math.floor(effect.elapsed * effect.fps));
      const frame = frames[frameIndex];
      const tileId = typeof frame === 'object' ? frame.id : frame;
      const mapping = this.atlas.mapping[tileId];
      if (!mapping) continue;
      const scale = effect.sizeTiles
        ? effect.sizeTiles * tileSize / Math.max(1, mapping.aw)
        : tileSize / Math.max(1, Number(effect.sourceTileSize) || 16);
      const width = mapping.aw * scale;
      const height = mapping.ah * scale;
      const x = effect.x + (Number(effect.offsetX) || 0) * tileSize - width / 2;
      const y = effect.anchor === 'bottom'
        ? effect.y + (Number(effect.offsetY) || 0) * tileSize - height
        : effect.y + (Number(effect.offsetY) || 0) * tileSize - height / 2;
      this.ctx.globalAlpha = effect.fade && effect.lifetime ? Math.max(0, 1 - effect.elapsed / effect.lifetime) : 1;
      if (effect.flipX) {
        this.ctx.save();
        this.ctx.translate(x + width, y);
        this.ctx.scale(-1, 1);
        this.drawTile(tileId, 0, 0, width, height);
        this.ctx.restore();
      } else {
        this.drawTile(tileId, x, y, width, height);
      }
    }
    this.ctx.globalAlpha = 1;
  }

  // Floating pop text such as "FRUIT +1" (PR34.18c), centred on effect.x/y in world space.
  drawFxText(effect, tileSize) {
    const size = Math.max(8, Math.round(tileSize * 0.5));
    const width = Array.from(effect.text).length * size * 0.65;
    const alpha = effect.fade && effect.lifetime ? Math.max(0, 1 - effect.elapsed / effect.lifetime) : 1;
    this.ctx.save();
    this.ctx.globalAlpha = alpha;
    this.drawText(effect.text, effect.x - width / 2, effect.y - size / 2, size);
    this.ctx.restore();
  }

  renderHUD(gameState, engine) {
    const hud = this.hudData || { lives: 3, health: 3, maxHealth: 3, score: 0, coins: 0, inventory: {} };
    const hudConfig = hud.hudConfig || {};
    const ts = Math.max(16, Math.round((this.uiTileSize || this.tileSize) * 0.4));
    const width = this.canvas.width;
    const height = this.canvas.height;
    const inventory = hud.inventory || {};
    const compact = ['top-row', 'bottom-row'].includes(hudConfig.hudStyle);
    const keyTypes = ['key_blue', 'key_green', 'key_red', 'key_yellow'];
    const gemTypes = ['gem_blue', 'gem_green', 'gem_red', 'gem_yellow'];
    const keys = keyTypes.filter(id => Number(inventory[id]) > 0);
    const colorGems = gemTypes.filter(id => Number(inventory[id]) > 0);
    const levels = engine?.project?.levels || [];
    const levelIndex = levels.findIndex(level => level.id === engine?.activeLevelId);
    const levelNumber = levelIndex >= 0 ? levelIndex + 1 : 1;
    const elapsed = Math.max(0, Math.floor(Number(engine?.levelElapsedSeconds) || 0));
    const timeLabel = String(Math.floor(elapsed / 60)).padStart(2, '0') + ':' + String(elapsed % 60).padStart(2, '0');
    const player = engine?.player;
    const activePowerup = Number(player?.starTime) > 0
      ? 'STAR'
      : (player?.power && player.power !== 'normal' ? String(player.power).toUpperCase() : '');
    const elements = [];
    if (hudConfig.showHearts !== false) elements.push('health');
    if (hudConfig.showLives !== false) elements.push('lives');
    if (hudConfig.showCoins !== false) elements.push('coins');
    if (hudConfig.showGems !== false) elements.push('gems');
    if (hudConfig.showKeys !== false && keys.length) elements.push('keys');
    if (hudConfig.showLevelNumber === true) elements.push('levelNumber');
    if (hudConfig.trackTime === true) elements.push('levelTime');
    if (hudConfig.showPowerup === true && activePowerup) elements.push('powerup');

    const defaultPositions = {
      health: { x: 0.13, y: 0.07 }, lives: { x: 0.13, y: 0.16 },
      coins: { x: 0.13, y: 0.25 }, gems: { x: 0.13, y: 0.35 },
      keys: { x: 0.86, y: 0.08 }, levelNumber: { x: 0.5, y: 0.06 },
      levelTime: { x: 0.5, y: 0.15 }, powerup: { x: 0.5, y: 0.9 }
    };
    const layoutStyle = hudConfig.hudStyle || 'top-left-column';
    const textWidth = text => Array.from(String(text).toUpperCase()).reduce((sum, char) =>
      sum + (char === ' ' ? ts * 0.4 : (/^[0-9X*%]$/.test(char) ? ts * 0.72 : ts * 0.65)), 0);
    const drawCenteredText = (text, centerX, y) => this.drawText(text, centerX - textWidth(text) / 2, y, ts);
    const drawIconAndText = (iconId, text, centerX, y) => {
      const labelWidth = textWidth(text);
      const groupWidth = ts + 4 + labelWidth;
      const startX = centerX - groupWidth / 2;
      if (iconId) this.drawTile(iconId, startX, y, ts);
      this.drawText(text, startX + ts + 4, y, ts);
      return groupWidth;
    };
    const maxHearts = Math.max(1, Number(hud.maxHealth) || 3);
    const healthCount = Math.max(0, Number(hud.health) || 0);
    const heartTiles = {
      'kenney-pixel-platformer': ['kenney-pixel-platformer-16:Heart', 'kenney-pixel-platformer-16:UI-Half-Heart', 'kenney-pixel-platformer-16:UI-Empty-Heart'],
      'kenney-16x16': ['ui-heart-full', 'ui-heart-50', 'ui-heart-empty'],
      'rocky-roads': ['Rocky-Roads-HUD-Heart-Full', 'Rocky-Roads-HUD-Heart-Half', 'Rocky-Roads-HUD-Heart-Empty'],
      'rocky-roads-amigaish-b': ['Rocky-Roads-HUD-Heart-Amigaish-B-Full', 'Rocky-Roads-HUD-Heart-Amigaish-B-Half', 'Rocky-Roads-HUD-Heart-Amigaish-B-Empty'],
      'rocky-roads-amigaish-2': ['Rocky-Roads-HUD-Heart-Amigaish-2-Full', 'Rocky-Roads-HUD-Heart-Amigaish-2-Half', 'Rocky-Roads-HUD-Heart-Amigaish-2-Empty']
    }[hudConfig.healthHudStyle] || ['hud_heart', 'hud_heart_half', 'hud_heart_empty'];
    const coinTile = {
      'kenney-pixel-platformer': 'kenney-pixel-platformer-16:Coin-Frame-1',
      'kenney-16x16': 'coin-gold'
    }[hudConfig.coinHudStyle] || 'hud_coin';
    const gemCount = Math.max(0, Number(hud.gemsCollected) || 0);
    const gemSlots = Math.min(20, Math.max(0, Number(hud.gemsRequired ?? 3) || 0));
    const gemSlotSize = Math.min(ts, Math.max(7, width / Math.max(gemSlots + 2, 1)));
    const compactGemParts = [
      { icon: gemCount > 0 ? (hudConfig.gemTakenSprite || 'Stomper_Object_gems_gem-taken') : (hudConfig.gemEmptySprite || 'Stomper_Object_gems_gem-empty'), text: gemCount + '/' + gemSlots },
      ...colorGems.map(gem => ({ icon: gem, text: 'X' + inventory[gem] }))
    ];
    const elementWidth = id => {
      if (id === 'health') return compact ? ts + 4 + textWidth(healthCount + '/' + maxHearts) : maxHearts * (ts + 2) - 2;
      if (id === 'lives') return ts + 4 + textWidth('X' + Math.max(0, Number(hud.lives) || 0));
      if (id === 'coins') return ts + 4 + textWidth(String(Math.max(0, Number(hud.coins) || 0)));
      if (id === 'gems') return compact
        ? compactGemParts.reduce((sum, part) => sum + ts + 4 + textWidth(part.text), 0) + Math.max(0, compactGemParts.length - 1) * 5
        : gemSlots * (gemSlotSize + 1) + (colorGems.length ? 8 : 0) + colorGems.reduce((sum, gem) => sum + ts + 4 + textWidth('X' + inventory[gem]), 0);
      if (id === 'keys') return keys.reduce((sum, key) => sum + ts + 4 + textWidth('X' + inventory[key]), 0) + Math.max(0, keys.length - 1) * 5;
      if (id === 'levelNumber') return textWidth('LEVEL ' + levelNumber);
      if (id === 'levelTime') return textWidth(timeLabel);
      return ts + 4 + textWidth(activePowerup);
    };
    const pointFor = (id, index) => {
      if (layoutStyle === 'custom') {
        const point = { ...defaultPositions[id], ...(hudConfig.hudLayoutPositions?.[id] || {}) };
        return { x: point.x * width, y: point.y * height };
      }
      if (layoutStyle === 'top-row' || layoutStyle === 'bottom-row') {
        return {
          x: width * (index + 0.5) / Math.max(elements.length, 1),
          y: layoutStyle === 'top-row' ? ts * 0.55 : height - ts * 3.4
        };
      }
      const spacing = Math.min(ts + 8, Math.max(ts + 4, (height - ts * 2) / Math.max(elements.length, 1)));
      const itemWidth = elementWidth(id);
      return {
        x: layoutStyle === 'top-right-column' ? width - 10 - itemWidth / 2 : 10 + itemWidth / 2,
        y: ts * 0.35 + spacing * (index + 0.5)
      };
    };

    elements.forEach((id, index) => {
      const { x, y } = pointFor(id, index);
      if (id === 'health') {
        if (compact) {
          drawIconAndText(healthCount >= 1 ? heartTiles[0] : healthCount > 0 ? heartTiles[1] : heartTiles[2], healthCount + '/' + maxHearts, x, y);
        } else {
          const iconSize = Math.min(ts, Math.max(8, width / Math.max(maxHearts + 2, 1)));
          const startX = x - (maxHearts * (iconSize + 2) - 2) / 2;
          for (let i = 0; i < maxHearts; i++) {
            this.drawTile(healthCount - i >= 1 ? heartTiles[0] : healthCount - i > 0 ? heartTiles[1] : heartTiles[2], startX + i * (iconSize + 2), y, iconSize);
          }
        }
      } else if (id === 'lives') {
        drawIconAndText(hudConfig.livesSprite ?? 'hud_player_beige', 'X' + Math.max(0, Number(hud.lives) || 0), x, y);
      } else if (id === 'coins') {
        drawIconAndText(coinTile, String(Math.max(0, Number(hud.coins) || 0)), x, y);
      } else if (id === 'gems') {
        if (compact) {
          const widths = compactGemParts.map(part => ts + 4 + textWidth(part.text));
          const groupWidth = widths.reduce((sum, partWidth) => sum + partWidth, 0) + Math.max(0, compactGemParts.length - 1) * 5;
          let drawX = x - groupWidth / 2;
          compactGemParts.forEach((part, partIndex) => {
            drawIconAndText(part.icon, part.text, drawX + widths[partIndex] / 2, y);
            drawX += widths[partIndex] + 5;
          });
        } else {
          const slotSize = gemSlotSize;
          const slotWidth = gemSlots * (slotSize + 1);
          const colorWidths = colorGems.map(gem => ts + 4 + textWidth('X' + inventory[gem]));
          const colorWidth = colorWidths.reduce((sum, itemWidth) => sum + itemWidth, 0);
          let drawX = x - (slotWidth + (colorGems.length ? 8 + colorWidth : 0)) / 2;
          for (let i = 0; i < gemSlots; i++) {
            const iconId = i < gemCount
              ? (hudConfig.gemTakenSprite || 'Stomper_Object_gems_gem-taken')
              : (hudConfig.gemEmptySprite || 'Stomper_Object_gems_gem-empty');
            this.drawTile(iconId, drawX + i * (slotSize + 1), y, slotSize);
          }
          drawX += slotWidth + (colorGems.length ? 8 : 0);
          colorGems.forEach((gem, index) => {
            drawIconAndText(gem, 'X' + inventory[gem], drawX + colorWidths[index] / 2, y);
            drawX += colorWidths[index];
          });
        }
      } else if (id === 'keys') {
        const keyWidths = keys.map(key => ts + 4 + textWidth('X' + inventory[key]));
        const keyWidth = keyWidths.reduce((sum, itemWidth) => sum + itemWidth, 0) + Math.max(0, keys.length - 1) * 5;
        let drawX = x - keyWidth / 2;
        keys.forEach((key, keyIndex) => {
          drawIconAndText('hud_key_' + key.split('_')[1], 'X' + inventory[key], drawX + keyWidths[keyIndex] / 2, y);
          drawX += keyWidths[keyIndex] + 5;
        });
      } else if (id === 'levelNumber') {
        drawCenteredText('LEVEL ' + levelNumber, x, y);
      } else if (id === 'levelTime') {
        drawCenteredText(timeLabel, x, y);
      } else if (id === 'powerup') {
        drawIconAndText(activePowerup === 'STAR' ? 'star' : activePowerup.toLowerCase(), activePowerup, x, y);
      }
    });

    this.drawText('SCORE' + String(hud.score).padStart(6, '0'), 10, height - ts - 6, ts);

    let inventoryX = width - 10;
    const inventoryY = 10;
    const inventoryItems = ['mushroom', 'fire_flower', 'star', 'bomb', 'coin_silver', 'coin_bronze'];
    const inventoryEmoji = { mushroom: '🍄', fire_flower: '🌸' };
    for (const item of inventoryItems.reverse()) {
      if (hudConfig.showCoins === false && (item === 'coin_silver' || item === 'coin_bronze')) continue;
      const count = Number(inventory[item]) || 0;
      if (count <= 0) continue;
      const text = 'X' + count;
      const countWidth = textWidth(text);
      this.drawText(text, inventoryX - countWidth, inventoryY, ts);
      const iconX = inventoryX - countWidth - ts - 4;
      const resolvedItem = this._resolveAnimTile(item);
      if (this.atlas?.mapping?.[resolvedItem]) this.drawTile(item, iconX, inventoryY, ts);
      else if (inventoryEmoji[item]) this.drawEmoji(inventoryEmoji[item], iconX + ts / 2, inventoryY + ts / 2, ts);
      inventoryX -= countWidth + ts + 15;
    }
  }

  drawText(str, px, py, size) {
    let curX = px;
    for (const char of str.toUpperCase()) {
      let tid = null;
      if (char >= '0' && char <= '9') tid = 'hud_character_' + char;
      else if (char === 'X' || char === '*') tid = 'hud_character_multiply';
      else if (char === '%') tid = 'hud_character_percent';
      
      if (tid) {
        this.drawTile(tid, curX, py, size);
        curX += size * 0.72;
      } else if (char !== ' ') {
        // KI-010 / R57.3: Fallback bitmap font for alphabetic chars (S,C,O,R,E etc.)
        this.ctx.save();
        this.ctx.font = `bold ${Math.floor(size * 0.85)}px monospace`;
        this.ctx.fillStyle = '#ffffff';
        this.ctx.textBaseline = 'top';
        this.ctx.textAlign = 'left';
        this.ctx.fillText(char, curX, py);
        this.ctx.restore();
        curX += size * 0.65;
      } else {
        curX += size * 0.4;
      }
    }
  }
}

for (const name of Object.getOwnPropertyNames(RendererHudMethods.prototype)) {
  if (name !== 'constructor') Renderer.prototype[name] = RendererHudMethods.prototype[name];
}
