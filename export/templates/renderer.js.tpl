// renderer.js — Optimized Canvas rendering (TASK-R4)
const RENDER_DROP_DIRECTIONS = new Set(['down', 'up', 'left', 'right']);

function getRendererDropDirection(entity) {
  const direction = entity?._dropDirection ??
    entity?.props?.dropDirection ??
    entity?.dropDirection;
  return RENDER_DROP_DIRECTIONS.has(direction) ? direction : 'down';
}

function getRuntimeEntityVerticalAlign(entity) {
  const alignment = entity?.props?.verticalAlign;
  if (alignment === 'top' || alignment === 'center' || alignment === 'bottom') return alignment;
  const subtype = String(entity?.subtype || '').toLowerCase();
  return /platform|block|crate|brick/.test(subtype) ? 'top' : 'bottom';
}

function getStomperFireDirection(entity) {
  const runtimeDirection = entity?._shootDirection || entity?.projectileDirection;
  if (runtimeDirection && (runtimeDirection.x || runtimeDirection.y)) return runtimeDirection;
  const variant = entity?.subtype?.startsWith('stomper_shooting_block_')
    ? entity.subtype.slice('stomper_shooting_block_'.length)
    : entity?.props?.direction;
  if (variant === 'up') return { x: 0, y: -1 };
  if (variant === 'down') return { x: 0, y: 1 };
  if (variant === 'left' || Number(variant) < 0) return { x: -1, y: 0 };
  if (variant === 'right' || Number(variant) > 0) return { x: 1, y: 0 };
  return { x: Math.sign(Number(entity?.vx) || 1), y: Math.sign(Number(entity?.vy) || 0) };
}

function getLayerTileCoordinate(value, tiled, dimension, patternStart = 0, patternSize = dimension) {
  if (!tiled) return value >= 0 && value < dimension ? value : -1;
  const size = Math.max(1, Number(patternSize) || dimension);
  return patternStart + (((value - patternStart) % size) + size) % size;
}

export class Renderer {
  constructor(canvas, sprites, tileSize, atlas, rescaleMode = 'nearest', tileFlags = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = sprites;
    this.tileSize = tileSize;
    this.atlas = atlas; // { img, mapping }
    this.tileFlags = tileFlags || {};
    this._entityVerticalAlign = null;
    this.rescaleMode = rescaleMode === 'bicubic' ? 'bicubic' : 'nearest';
    this.ctx.imageSmoothingEnabled = this.rescaleMode === 'bicubic';
    if (this.rescaleMode === 'bicubic' && 'imageSmoothingQuality' in this.ctx) {
      this.ctx.imageSmoothingQuality = 'high';
    }
    this.frame = 0;
    this._layerContentBoundsCache = new WeakMap();
  }

  _applySampling() {
    const ctx = this.ctx;
    const bicubic = this.rescaleMode === 'bicubic';
    ctx.imageSmoothingEnabled = bicubic;
    if (bicubic && 'imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
  }

  drawHillBully(ent, ex, ey, ts) {
    const height = Math.max(1, Number(ent._height) || 1);
    const top = ey - (height - 1) * ts;
    // Add whole body tiles at the bottom of the composite, then raise the
    // entire stack continuously. Clip the buried part at the standing row.
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ex, top, ts, height * ts);
    ctx.clip();
    for (let i = 0; i < Math.ceil(height); i++) {
      this.drawTile(i === 0 ? ent.tileId : 'hill', ex, top + i * ts, ts, ts);
    }
    ctx.restore();
  }

  getLayerContentBounds(layer, width, height) {
    const cached = this._layerContentBoundsCache.get(layer);
    if (cached?.data === layer.data && cached.width === width && cached.height === height) {
      return cached.bounds;
    }

    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const tileId = layer.data instanceof Int32Array
          ? layer.data[y * width + x]
          : layer.data?.[y]?.[x];
        if (!tileId) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
    const bounds = maxX < minX ? null : {
      x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1
    };
    this._layerContentBoundsCache.set(layer, {
      data: layer.data, width, height, bounds
    });
    return bounds;
  }

  // Blocker: body segments under a face, swaying as it walks.
  // Hill and Red Hot Poker: body segments and a head that rise out of the ground as one group.
  drawSegmentedEnemy(ent, ex, ey) {
    const ctx = this.ctx;
    const ts = this.tileSize;
    const n = ent._segments || 1;
    const body = ent.props?.segmentTileId;
    const faces = ent.props?.faceTileIds || {};
    const face = faces[ent._dying ? 'hurt' : ent._face] || ent.tileId;
    if (!body || !face) return;
    if (ent.subtype === 'kenney16_blocker') {
      const sway = (k) => (ent.vx ? Math.sin((ent._walkPhase || 0) - k * 0.7) * ts * 0.12 : 0);
      for (let k = 0; k < n; k++) this.drawTile(body, ex + sway(k), ey + ent.h - (k + 1) * ts, ts, ts);
      this.drawTile(face, ex + sway(n), ey, ts, ts);
      return;
    }
    if (ent.h <= 0.5) return;
    const full = (n + 1) * ts;
    const baseY = ey + ent.h;
    const hidden = full - ent.h;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ex - ts, baseY - full - ts, ts * 3, full + ts);
    ctx.clip();
    for (let k = 0; k < n; k++) this.drawTile(body, ex, baseY - (k + 1) * ts + hidden, ts, ts);
    this.drawTile(face, ex, baseY - full + hidden, ts, ts);
    ctx.restore();
  }

  render(map, camera, player, enemies, items, goalposts, npcs, obstacles, narrativeNodes, gameState, particleEmitters, engine, decorations = []) {
    const ctx = this.ctx;
    const ts = this.tileSize;
    const { x: cx, y: cy } = camera;
    const renderScale = Math.max(0.001, Number(engine?.renderScale) || 1);
    const worldViewportWidth = this.canvas.width / renderScale;
    const worldViewportHeight = this.canvas.height / renderScale;
    this.frame++;
    // Resizing a canvas or losing its context resets smoothing to on, which blurs
    // pixel art. Sampling is therefore set on every frame, not only in the constructor.
    this._applySampling();

    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = map.bgColor || '#5c94fc';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.save();
    // Rotate the complete level in screen space. All simulated entities,
    // including enemies, share this transform, so enemy movement remains
    // aligned to the level while player gravity follows the new down axis.
    const levelRotation = Number(engine?.levelRotation) || 0;
    if (levelRotation) {
      ctx.translate(this.canvas.width / 2, this.canvas.height / 2);
      ctx.rotate(levelRotation * Math.PI / 180);
      ctx.translate(-this.canvas.width / 2, -this.canvas.height / 2);
    }
    ctx.scale(renderScale, renderScale);
    // Snap the camera to the device pixel grid rather than to whole world pixels.
    // At 400% one world pixel is four screen pixels, so flooring the camera while
    // sprites round their own positions made the player flicker between
    // neighbouring pixels as the camera followed it. At 1x this is whole pixels.
    const snapCamera = value => Math.round(value * renderScale) / renderScale;
    ctx.translate(-snapCamera(cx), -snapCamera(cy));

    // Entities (Z-Sorting based on specific category weights and Y position)
    const getZWeight = (ent) => {
      if (ent === player) return 60;
      // Rocky Roads birds and quicksand sit above the player: a rider looks seated in the bird, and quicksand covers the player.
      if ((ent.subtype || '') === 'rr_quicksand' || (ent.subtype || '') === 'rr_quicksand_b' || (ent.subtype || '').startsWith('rr_bird_')) return 65;
      if (ent.type === 'item' && ent.subtype === '1up') return 70;
      if (ent.type === 'item') return 50;
      if (ent.type === 'enemy' && !ent.isHazard) return 40;
      if (ent.subtype === 'spring') return 30;
      // Sand and mud draw over the player, who sinks into them.
      if (ent.subtype === 'pf_sand' || ent.subtype === 'pf_mud') return 65;
      // Rocky Roads lava draws over the player.
      if (ent.subtype?.startsWith('rr_lava') || ent.subtype?.startsWith('k16_') || (ent.subtype === 'kpp_water' || ent.subtype === 'kpp_green_sludge') || ent.subtype?.startsWith('k11_')) return 65;
      const isPlatform = ent.subtype === 'floating_platform' || ent.subtype === 'moving_platform' || ent.subtype === 'stomper_bridge_platform' || ent.subtype === 'pf_platform_oscillate' || ent.subtype === 'pf_platform_falling';
      if (isPlatform) return 10;
      if (ent.subtype === 'chain_block') return 5;
      if (ent.subtype && ent.subtype.startsWith('switch_block_')) return 20;
      return 20;
    };

    const wrapEntities = (map.entities || []).filter(entity => entity.subtype && entity.subtype.includes('wrap'));
    const canCullEntities = !levelRotation;
    const viewLeft = cx;
    const viewTop = cy;
    const viewRight = cx + worldViewportWidth;
    const viewBottom = cy + worldViewportHeight;
    const isInRenderRange = (entity) => {
      if (!canCullEntities || !Number.isFinite(entity.x) || !Number.isFinite(entity.y)) return true;
      // Keep a generous margin for sprites drawn beyond their hitbox.
      const margin = ts * 2;
      let left = entity.x;
      let top = entity.y;
      let right = entity.x + (entity.w || ts);
      let bottom = entity.y + (entity.h || ts);

      for (const part of entity.props?.kenneyPixelPlatformerParts || []) {
        const partLeft = entity.x + (Number(part.x) || 0) * ts;
        const partTop = entity.y + (Number(part.y) || 0) * ts;
        left = Math.min(left, partLeft);
        top = Math.min(top, partTop);
        right = Math.max(right, partLeft + ts);
        bottom = Math.max(bottom, partTop + ts);
      }
      if (entity.subtype === 'chain_block' || entity.subtype === 'falling_brick_spike') {
        const anchorX = Number.isFinite(entity._anchorX) ? entity._anchorX : entity.x;
        const anchorY = Number.isFinite(entity._anchorY) ? entity._anchorY : entity.y - ts;
        left = Math.min(left, anchorX);
        top = Math.min(top, anchorY);
        right = Math.max(right, anchorX + ts);
        bottom = Math.max(bottom, anchorY + ts);
      }
      if (entity.subtype === 'hill_bully') {
        top -= Math.max(0, (Number(entity._height) || 1) - 1) * ts;
      }
      if (entity.subtype === 'yellow_block_ladder') {
        top -= Math.max(0, Number(entity._ladderHeight) || 0) * ts;
      }
      if (Number.isFinite(entity._fireballX) && Number.isFinite(entity._fireballY)) {
        left = Math.min(left, entity._fireballX - ts);
        top = Math.min(top, entity._fireballY - ts);
        right = Math.max(right, entity._fireballX + ts);
        bottom = Math.max(bottom, entity._fireballY + ts);
      }

      // Wrapped actors can be drawn on the opposite side of the level.
      if (wrapEntities.length && (entity === player || entity.type === 'enemy')) return true;
      return right + margin >= viewLeft && left - margin <= viewRight &&
        bottom + margin >= viewTop && top - margin <= viewBottom;
    };

    const sortedEntities = [
      player,
      ...enemies.filter(e => e.alive && !e._rrHidden && isInRenderRange(e)),
      ...items.filter(i => !i.collected && isInRenderRange(i)),
      ...goalposts,
      ...npcs,
      ...(obstacles || []).filter(o => o.alive !== false && !o.destroyed),
      ...(decorations || [])
    ].filter(entity => entity && isInRenderRange(entity)).sort((a, b) => {
      const wa = getZWeight(a);
      const wb = getZWeight(b);
      if (wa !== wb) return wa - wb;
      return (a.zBottom ?? a.y + (a.h || ts)) - (b.zBottom ?? b.y + (b.h || ts));
    });
    const entityLayer = map.layers.find(layer =>
      (layer.type === 'entity' || layer.type === 'entities') && layer.visible
    );
    const decorationLayer = map.layers.find(layer => layer.type === 'decoration' && layer.visible);
    const entitiesForLayer = (layer) => sortedEntities.filter(entity => {
      const assignedLayer = entity.layerId
        ? map.layers.find(candidate => candidate.id === entity.layerId)
        : null;
      if (entity.type === 'decoration') {
        if (assignedLayer && ['entity', 'entities', 'decoration'].includes(assignedLayer.type)) {
          return assignedLayer.visible && assignedLayer.id === layer.id;
        }
        return layer.id === decorationLayer?.id ||
          (!decorationLayer && layer.id === entityLayer?.id);
      }
      if (entity.layerId) {
        const assignedLayerIsVisible = assignedLayer &&
          (assignedLayer.type === 'entity' || assignedLayer.type === 'entities') &&
          assignedLayer.visible;
        if (assignedLayerIsVisible) return entity.layerId === layer.id;
        if (entity.subtype === 'stomper_projectile') return layer.id === entityLayer?.id;
        return entity.layerId === layer.id;
      }
      return layer.id === entityLayer?.id;
    });

    // RE-01/TD-021: Merge tile layers and entity rendering into a single ordered pass
    // that respects map.layers order. Entities only render when we encounter an
    // 'entities'-type layer in the correct position.
    let entityIndex = 0;
    let slimeSlicksDrawn = false;
    for (const layer of map.layers) {
      if (!layer.visible) continue;

      if (layer.type === 'entity' || layer.type === 'entities' || layer.type === 'decoration') {
        // Render entities at this point in the layer stack
        const isOverlapping = (a, bx, by, bw, bh) => (a.x < bx + bw && a.x + (a.w || ts) > bx && a.y < by + bh && a.y + (a.h || ts) > by);

        for (const ent of entitiesForLayer(layer)) {
          const portal = wrapEntities.find(w => {
            const isPlayer = ent === player;
            if (isPlayer && !w.subtype.startsWith('player')) return false;
            if (!isPlayer && !w.subtype.startsWith('enemy')) return false;
            return isOverlapping(ent, w.x * ts, w.y * ts, ts, ts);
          });

          const drawInternal = (offsetX = 0, offsetY = 0) => {
            const ex = ent.x + (ent.xOffset || 0) + offsetX;
            const ey = ent.y + (ent.yOffset || 0) + offsetY;

            if (ent === player) {
              const blink = player.invincible > 0 && Math.floor(this.frame / 4) % 2 === 0;
              const star = player.starTime > 0;
              if (player.subtype === 'player_stomper' && offsetX === 0 && offsetY === 0) {
                this.drawStomperEffects(ctx, player, levelRotation);
              }
              if (!blink) {
                ctx.save();
                if (star) {
                  const hue = (this.frame * 12) % 360;
                  ctx.filter = `hue-rotate(${hue}deg) brightness(1.2)`;
                }
                if (player.tileId) {
                  const pw = ts, ph = ts;
                  const stomperWallDirection = player.subtype === 'player_stomper' && player.state === 'wall'
                    ? (engine?.stomperWallDirection?.(player) || 0)
                    : 0;
                  // The 32px wall pose has 10px of transparent side padding;
                  // move that visible edge to the player hitbox at wall contact.
                  const wallContactOffset = stomperWallDirection * Math.max(0, ts * (10 / 32) - (pw - player.w) / 2);
                  const px = ex - (pw - player.w)/2 + wallContactOffset;
                  // Sand and mud sink the player into the block (pixel-frog-surfaces.js.tpl).
                  const py = ey - (ph - player.h) + (player._pfSink || 0) * ts;
                  // The camera follows the player, so snap the sprite relative to the
                  // camera. Snapping the two independently lets their rounding phases
                  // differ, which flips a sprite that is holding still on screen by a
                  // pixel every few frames.
                  const followX = snapCamera(cx) + this._snapPx(px - cx, renderScale);
                  const followY = snapCamera(cy) + this._snapPx(py - cy, renderScale);
                  // KI-5: the blue trace is composited over every spin frame (roll and spin jump).
                  const stomperSpinning = player.subtype === 'player_stomper' && (player.state === 'roll' || player.state === 'spin_jump');
                  const drawPlayerSprite = (sx, sy) => {
                    this.drawTile(player.tileId, sx, sy, pw, ph);
                    const kenneyTop = player.props?.kenney16PlayerTopTileId;
                    if (kenneyTop && player.state !== 'crouch') this.drawTile(kenneyTop, sx, sy - ts, pw, ph);
                    if (stomperSpinning) this.drawTile('Stomper_Player_trace', sx, sy, pw, ph);
                  };
                  if (levelRotation) {
                    // The level transform correctly rotates the player's
                    // position, but the player sprite should stay upright
                    // like it is in an unrotated level.
                    ctx.translate(px + pw / 2, py + ph / 2);
                    ctx.rotate(-levelRotation * Math.PI / 180);
                    if (player.facing === -1) ctx.scale(-1, 1);
                    drawPlayerSprite(-pw / 2, -ph / 2);
                  } else if (player.facing === -1) {
                    ctx.translate(this._snapPx(followX + pw, this._deviceScale()), this._snapPx(followY, this._deviceScale())); ctx.scale(-1,1);
                    drawPlayerSprite(0, 0);
                  } else {
                    drawPlayerSprite(followX, followY);
                  }
                } else {
                  if (levelRotation) {
                    ctx.translate(ex + player.w / 2, ey + player.h / 2);
                    ctx.rotate(-levelRotation * Math.PI / 180);
                    ctx.fillStyle = '#e74c3c';
                    ctx.fillRect(-player.w / 2, -player.h / 2, player.w, player.h);
                  } else {
                    ctx.fillStyle = '#e74c3c';
                    ctx.fillRect(Math.floor(ex), Math.floor(ey), player.w, player.h);
                  }
                }
                ctx.restore();
              }
              if (player.subtype === 'player_stomper' && offsetX === 0 && offsetY === 0) {
                this.drawStomperDust(ctx, player);
              }
            } else if (ent.subtype === 'chain_block' || ent.subtype === 'falling_brick_spike') {
              const anchorY = (ent._anchorY !== undefined && ent._anchorY !== null) ? ent._anchorY : (ent.y - ts);
              const anchorX = (ent._anchorX !== undefined && ent._anchorX !== null) ? ent._anchorX : ent.x;
              const dir = getRendererDropDirection(ent);
              // Draw chain trail
              if (dir === 'right' || dir === 'left') {
                const startX = Math.min(anchorX, ex);
                const endX = Math.max(anchorX, ex);
                const maxSegments = Math.max(1, (map.width || 1) + 2);
                let segments = 0;
                for (let x = startX; x < endX && segments < maxSegments; x += ts, segments++) {
                  ctx.save();
                  ctx.translate(x + ts/2, ey + ts/2);
                  // The Kenney 16x16 horizontal chain sprite is already drawn sideways; only other chains are rotated.
                  if (ent.props?.kenney16ChainTileId !== 'Kenney-16x16-Addendum-Chain-Middle-Horizontal') ctx.rotate(90 * Math.PI / 180);
                  this.drawTile(ent.props?.kenney16ChainTileId || 'chain', -ts/2, -ts/2, ts, ts);
                  ctx.restore();
                }
              } else {
                // The moving brick may travel either below or above its
                // anchor. Draw the chain between the two positions in either
                // direction instead of assuming the block only falls down.
                const startY = Math.min(anchorY, ey) + ts;
                const endY = Math.max(anchorY, ey);
                const maxSegments = Math.max(1, (map.height || 1) + 2);
                let segments = 0;
                for (let y = startY; y < endY && segments < maxSegments; y += ts, segments++) {
                  this.drawTile(ent.props?.kenney16ChainTileId || 'chain', ex, y, ts, ts);
                }
              }
              this.drawTile(ent.tileId, ex, ey, ts);
              // Draw spikes on the side based on drop direction
              const spikeRot = dir === 'down' ? 180 : (dir === 'left' ? 270 : (dir === 'right' ? 90 : 0));
              let spikeW = ts, spikeH = ts, spikeCX = ex + ts/2, spikeCY = ey + ts * 1.5;
              if (dir === 'up') { spikeCX = ex + ts/2; spikeCY = ey - ts * 0.5; }
              else if (dir === 'left') { spikeCX = ex - ts * 0.5; spikeCY = ey + ts/2; }
              else if (dir === 'right') { spikeCX = ex + ts * 1.5; spikeCY = ey + ts/2; }
              ctx.save();
              ctx.translate(spikeCX, spikeCY);
              ctx.rotate(spikeRot * Math.PI / 180);
              this.drawTile(ent.props?.kenney16ChainSpikeTileId || 'spikes-tall', -spikeW/2, -spikeH/2, spikeW, spikeH);
              ctx.restore();
              // Draw anchor brick at original position (on top of spikes)
              this.drawTile(ent.tileId, anchorX + offsetX, anchorY + offsetY, ts);
            } else if (ent.type === 'goalpost') {
              if (isPixelFrogSavePoint(ent) && ent.tileId) {
                // Pixel Frog save point: 64x64 flag art at 4x4 tiles (PR34.24).
                const art = pixelFrogSavePointDrawRect(ts);
                this.drawTile(ent.tileId, ex + art.x, ey + art.y, art.w, art.h, 'top', true);
              } else if (isPixelFrogTrophy(ent) && ent.tileId) {
                // Pixel Frog trophy (PR34.25): 4x4-tile art on a solid 2.125 x 2.75 tile body.
                const art = pixelFrogTrophyDrawRect(ent, ts);
                this.drawTile(ent.tileId, ex + art.x, ey + art.y, art.w, art.h, 'top', true);
              } else if (ent.props?.kenney16FlagColor) {
                const color = ent.props.kenney16FlagColor;
                const raiseProgress = Math.max(0, Math.min(1, Number(ent._kenney16FlagRaiseProgress) || 0));
                const easedProgress = 1 - Math.pow(1 - raiseProgress, 2);
                this.drawTile(color + '-pole-base', ex, ey, ts, ts);
                this.drawTile(color + '-pole-mid', ex, ey - ts, ts, ts);
                this.drawTile(color + '-pole-top', ex, ey - ts * 2, ts, ts);
                this.drawTile(ent.tileId, ex + ts / 2, ey - ts * 2 * easedProgress, ts, ts);
              } else if (ent.props?.kenney16DoorTopTileId) {
                // Kenney 16x16 combined door: bottom section here, top section stacked above it
                this.drawTile(ent.tileId, ex, ey, ts);
                this.drawTile(ent.props.kenney16DoorTopTileId, ex, ey - ts, ts);
              } else if (['bonus_door', 'locked_door', 'small_door'].includes(ent.subtype) && ent.tileId && !ent.tileId.startsWith('door_')) {
                // Kenney 16x16 doors carry their own tile; draw it like the editor canvas does
                this.drawTile(ent.tileId, ex, ey, ts);
              } else if (ent.subtype === 'bonus_door') {
                this.drawTile('door_open', ex, ey, ts);
                this.drawTile('door_open_top', ex, ey - ts, ts);
              } else if (ent.subtype === 'locked_door') {
                const opened = ent.isOpened;
                this.drawTile(opened ? 'door_open' : 'door_closed', ex, ey, ts);
                this.drawTile(opened ? 'door_open_top' : 'door_closed_top', ex, ey - ts, ts);
              } else if (ent.subtype === 'small_door') {
                const opened = ent.isOpened;
                this.drawTile(opened ? 'door_open_top' : 'door_closed_top', ex, ey, ts);
              } else if (ent.tileId) {
                this.drawTile(ent.tileId, ex, ey, ts);
              } else {
                this.drawEmoji('🏁', ex + ts/2, ey + ts/2, ts);
              }
            } else if (ent.subtype === 'lava_fireball') {
              const rot = (ent._rotation || 0) * 90;
              ctx.save();
              ctx.translate(ex + ts/2, ey + ts/2);
              ctx.rotate(rot * Math.PI / 180);
              this.drawTile(ent.props?.kenney16FireballColor ? ent.tileId : 'fireball', -ts/2, -ts/2, ts, ts);
              ctx.restore();
            } else if (ent.subtype === 'brick_fireball') {
              this.drawTile(ent.tileId, ex, ey, ts);
              // Draw orbiting fireball
              if (ent._fireballX !== undefined) {
                const rot = (ent._rotation || 0) * 90;
                const color = ent.props?.kenney16OrbitFireballColor;
                const frame = Math.floor((ent.animTimer || 0) * 1000 / 150) % 4 + 1;
                const fireballTile = color ? color + '-fireball-' + frame : 'fireball';
                ctx.save();
                ctx.translate(ent._fireballX, ent._fireballY);
                ctx.rotate(rot * Math.PI / 180);
                this.drawTile(fireballTile, -ts/2, -ts/2, ts, ts);
                ctx.restore();
              }
            } else if (ent.subtype === 'yellow_block_ladder' && (ent.state === 'extending' || ent.state === 'extended')) {
              const ladderHeight = (ent._ladderHeight || 0);
              // The Kenney 16x16 block has transparent corner pixels: a middle rail behind it shows through
              // as the ladder starts to emerge, and stays there after the ladder is out.
              if (ent.props?.kenney16SpriteSet === 'block' && ladderHeight > 0.01) {
                this.drawTile(ent.props?.kenneyPixelPlatformerLadderMiddleTileId || 'ladder-middle', ex, ey, ts);
              }
              this.drawTile(ent.tileId, ex, ey, ts);
              // Draw ladder rungs above the block
              const fullRungs = Math.floor(ladderHeight);
              const fraction = ladderHeight - fullRungs;
              const hasPartialTip = fraction > 0.01;
              for (let i = 1; i <= fullRungs; i++) {
                const ladderY = ey - i * ts;
                const isCompletedTip = !hasPartialTip && i === fullRungs;
                const rungTile = isCompletedTip
                  ? (ent.props?.kenneyPixelPlatformerLadderTopTileId || 'ladder_top')
                  : (ent.props?.kenneyPixelPlatformerLadderMiddleTileId ||
                    (i === 1 ? 'ladder_bottom' : 'ladder_middle'));
                this.drawLadderSegment(rungTile, ex, ladderY, ts, isCompletedTip);
              }
              // Reveal the top cap from the block upward so the animated tip
              // stays at the leading edge as each rung is added.
              if (hasPartialTip) {
                const partialY = ey - (fullRungs + 1) * ts;
                ctx.save();
                ctx.beginPath();
                const partialCellTop = Math.round(partialY);
                ctx.rect(Math.round(ex), partialCellTop + Math.round(ts * (1 - fraction)), ts, Math.max(1, Math.round(ts * fraction)));
                ctx.clip();
                const partialTile = fullRungs === 0
                  ? (ent.props?.kenneyPixelPlatformerLadderMiddleTileId || 'ladder_bottom')
                  : (ent.props?.kenneyPixelPlatformerLadderTopTileId || 'ladder_top');
                this.drawLadderSegment(partialTile, ex, partialY, ts, fullRungs > 0);
                ctx.restore();
              }
            } else if (ent.subtype === 'hill_bully') {
              this.drawHillBully(ent, ex, ey, ts);
            } else if (ent.type === 'enemy' && ent._segments) {
              this.drawSegmentedEnemy(ent, ex, ey);
            } else if (ent.type === 'enemy') {
              if (ent.tileId) {
                if (ent.subtype === 'stomper_projectile') {
                  const direction = getStomperFireDirection(ent);
                  ctx.save();
                  ctx.translate(ex + ent.w / 2, ey + ent.h / 2);
                  if (direction.y) ctx.rotate(direction.y < 0 ? -Math.PI / 2 : Math.PI / 2);
                  else if (direction.x < 0) ctx.scale(-1, 1);
                  this.drawTile(ent.tileId, -ts / 2, -ts / 2, ts);
                  ctx.restore();
                } else {
                  ctx.save();
                  const isWallWalker = ent.props?.walkerOrientation === 'wall' || ent.subtype === 'slime_wall' || ent.subtype === 'snail_wall';
                const isCeilingWalker = ent.props?.walkerOrientation === 'ceiling' || ent.subtype === 'slime_ceiling' || ent.subtype === 'snail_ceiling';
                const isStomperEnemy = ent.subtype === 'stomper_walker' || ent.subtype === 'stomper_flyer';
                const movingDirection = ent.vx < 0 ? -1 : (ent.vx > 0 ? 1 : (ent.direction < 0 ? -1 : 1));
                const rotation = Number(ent.rotation) || (isCeilingWalker ? 180 : (isWallWalker ? (ent._wallSide === 'right' ? 270 : 90) : 0));
                if (isWallWalker || isCeilingWalker || rotation) {
                  ctx.translate(ex + ent.w / 2, ey + ent.h / 2);
                  ctx.rotate(rotation * Math.PI / 180);
                  // The source slime/snail sprites face left when unflipped.
                  // After rotating, the flip needed to face movement depends
                  // on which wall/surface the entity is attached to.
                  const movingDirection = ent.direction < 0 ? -1 : 1;
                  const shouldFlip = isCeilingWalker
                    ? movingDirection < 0
                    : (isWallWalker
                      ? (rotation === 90 ? movingDirection > 0 : movingDirection < 0)
                      : ent.direction === 1);
                  if (shouldFlip) ctx.scale(-1, 1);
                  this.drawTile(ent.tileId, -ts / 2, -ts / 2, ts);
                } else if (isStomperEnemy ? movingDirection < 0 : ent.direction === 1) { ctx.translate(this._snapPx(ex + ent.w, this._deviceScale()), this._snapPx(ey, this._deviceScale())); ctx.scale(-1, 1); this.drawTile(ent.tileId, 0, 0, ts); }
                else { this.drawTile(ent.tileId, ex, ey, ts); }
                ctx.restore();
                }
              } else {
                const icons = { goomba:'👾', slime_normal:'👾', slime_wall:'👾', slime_ceiling:'👾', slime_spike:'🌵', slime_fire:'🔥', koopa:'🐢', snail:'🐌', snail_wall:'🐌', snail_ceiling:'🐌', piranha:'🌿', barnacle:'🌿', fly:'🦅', bee:'🐝', ladybug:'🐞', mouse:'🐭', frog:'🐸', worm_normal:'🐛', worm_ring:'🐛', clyde: '👻', custom:'👿' };
                this.drawEmoji(icons[ent.subtype] || '👾', ex + ent.w/2, ey + ent.h/2, ent.w);
              }
            } else if (ent.subtype && ent.subtype.startsWith('switch_block_')) {
              const colorMap = { switch_block_red: '#ff4444', switch_block_yellow: '#ffdd00', switch_block_blue: '#4488ff', switch_block_green: '#44ff44' };
              const color = colorMap[ent.subtype] || '#fff';
              const isSolid = engine && engine.flags && engine.flags['switch_' + ent.subtype.replace('switch_block_', '')];
              if (isSolid && ent.tileId) {
                this.drawTile(ent.tileId, ex, ey, ts);
              } else {
                ctx.save();
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.setLineDash([3, 3]);
                ctx.strokeRect(ex + 4, ey + 4, ts - 8, ts - 8);
                ctx.setLineDash([]);
                ctx.fillStyle = color;
                ctx.globalAlpha = 0.12;
                ctx.fillRect(ex + 4, ey + 4, ts - 8, ts - 8);
                ctx.globalAlpha = 1;
                ctx.restore();
              }
            } else if (ent.type === 'item' || ent.type === 'obstacle') {
              if (ent._rrDustTile) this.drawTile(ent._rrDustTile, ex + ent.w / 2 - ts / 2, ey + ent.h - ts / 2, ts);
              const compositeParts = ent.props?.kenneyPixelPlatformerParts;
              if (isPixelFrogSaw(ent) && ent._pfSaw) {
                // Pixel Frog saw (PR34.21): chain links along the track, then the spinning blade on top.
                const saw = ent._pfSaw;
                const ox = ex - ent.x, oy = ey - ent.y;
                const trackLinks = ent.props?.trackVisible === false ? [] : saw.links;
                for (const link of trackLinks) {
                  ctx.save();
                  ctx.translate(ox + link.x, oy + link.y);
                  ctx.rotate(link.angle);
                  this.drawTile(PF_SAW.chainFrame, -ts / 4, -ts / 4, ts / 2, ts / 2);
                  ctx.restore();
                }
                const bs = PF_SAW.drawTiles * ts;
                this.drawTile(ent.tileId, ex + ent.w / 2 - bs / 2, ey + ent.h / 2 - bs / 2, bs, bs);
              } else if (isPixelFrogSpikedBall(ent) && ent._pfBall) {
                // The chain runs from the anchor to the ball. The ball spins around its centre.
                const ball = ent._pfBall;
                const ax = ex + (ball.anchorX - ent.x), ay = ey + (ball.anchorY - ent.y);
                for (const link of pixelFrogSpikedBallLinks(ball, ts)) this.drawTile(PF_SPIKED_BALL.chainFrame, ax + link.x - ts / 4, ay + link.y - ts / 4, ts / 2, ts / 2);
                ctx.save();
                ctx.translate(ex + ent.w / 2, ey + ent.h / 2);
                ctx.rotate(ball.spin);
                const bs = PF_SPIKED_BALL.drawTiles * ts;
                this.drawTile(ent.tileId, -bs / 2, -bs / 2, bs, bs);
                ctx.restore();
              } else if (isPixelFrogFire(ent) && ent.tileId) {
                // Flames face their side: the 1 × 2 tile art is drawn unrotated, then turned about its centre.
                const art = pixelFrogFireArt(ent, ts);
                ctx.save();
                ctx.translate(ex + art.cx, ey + art.cy);
                ctx.rotate(art.angle);
                this.drawTile(ent.tileId, -art.w / 2, -art.h / 2, art.w, art.h, 'top', true);
                ctx.restore();
              } else if (isPixelFrogTrap(ent) && ent.tileId) {
                const art = pixelFrogTrapDrawRect(ent, ts);
                if (isPixelFrogArrow(ent)) {
                  // Arrow variants turn the bubble's own up-pointing glyph to the bounce direction.
                  ctx.save();
                  ctx.translate(ex + art.x + art.w / 2, ey + art.y + art.h / 2);
                  ctx.rotate(pixelFrogArrowAngle(ent));
                  this.drawTile(ent.tileId, -art.w / 2, -art.h / 2, art.w, art.h, 'top', true);
                  ctx.restore();
                } else {
                  this.drawTile(ent.tileId, ex + art.x, ey + art.y, art.w, art.h, 'top', true);
                }
              } else if (isPixelFrogSurface(ent) && ent.tileId) {
                const surfaceMap = this.atlas.mapping[this._resolveAnimTile(ent.tileId)];
                if (surfaceMap) {
                  const ds = this._deviceScale();
                  drawPixelFrogSurfaceBlock(ctx, this.atlas.imgs[surfaceMap.atlasIndex || 0], surfaceMap, ent, ex, ey, ts, v => this._snapPx(v, ds));
                }
              } else if (pixelFrogDrawRect(ent, ts) && ent.tileId) {
                // Boxes and heads draw at upstream scale, not one cell (pixelFrogDrawRect in pixel-frog-traps.js.tpl).
                const art = pixelFrogDrawRect(ent, ts);
                this.drawTile(ent.tileId, ex + art.x, ey + art.y, art.w, art.h, 'top', true);
              } else if ((ent.subtype === 'pf_platform_oscillate' || ent.subtype === 'pf_platform_falling') && ent.tileId) {
                // Pixel Frog platforms draw at their collision size (two cells wide), as in the Ray706 source.
                // Moving platforms are drawn 2 scaled px up so the art's top row meets the rider's feet.
                const pfLift = ent.subtype === 'pf_platform_oscillate' ? 2 * (this.tileSize / 32) : 0;
                this.drawTile(ent.tileId, ex, ey - pfLift, ent.w, ent.h, 'top', true);
              } else if (ent.type === 'obstacle' && Array.isArray(compositeParts) && compositeParts.length) {
                for (const part of compositeParts) {
                  const partX = ex + (Number(part.x) || 0) * ts;
                  const partY = ey + (Number(part.y) || 0) * ts;
                  if (ent.props?.kenneyPixelPlatformerFlipY === true) {
                    ctx.save();
                    ctx.translate(partX, partY + ts);
                    ctx.scale(1, -1);
                    this.drawTile(part.tileId, 0, 0, ts);
                    ctx.restore();
                  } else {
                    this.drawTile(part.tileId, partX, partY, ts);
                  }
                }
              } else if (ent.subtype === 'spring' && ent.props?.kenney16SpriteSet === 'spring') {
                ctx.save();
                ctx.translate(ex + ts / 2, ey + ts / 2);
                ctx.rotate((Number(ent.rotation) || 0) * Math.PI / 180);
                this.drawTile(ent.tileId, -ts / 2, -ts / 2, ts, ts);
                ctx.restore();
              } else if (ent.subtype?.startsWith('stomper_shooting_block') && ent.tileId) {
                const direction = getStomperFireDirection(ent);
                ctx.save();
                ctx.translate(ex + ts / 2, ey + ts / 2);
                if (direction.y) ctx.rotate(direction.y < 0 ? -Math.PI / 2 : Math.PI / 2);
                else if (direction.x < 0) ctx.scale(-1, 1);
                this.drawTile(ent.tileId, -ts / 2, -ts / 2, ts);
                ctx.restore();
              } else if (ent.subtype === 'stomper_spikes' || ent.subtype?.startsWith('stomper_spikes_')) {
                const direction = ent.subtype.startsWith('stomper_spikes_')
                  ? ent.subtype.slice('stomper_spikes_'.length)
                  : (ent.props?.spikeDirection || 'up');
                const rotation = direction === 'down' ? Math.PI
                  : direction === 'left' ? -Math.PI / 2
                    : direction === 'right' ? Math.PI / 2 : 0;
                ctx.save();
                ctx.translate(ex + ts / 2, ey + ts / 2);
                ctx.rotate(rotation);
                this.drawTile(ent.tileId, -ts / 2, -ts / 2, ts);
                ctx.restore();
              } else if (ent.subtype === 'stomper_spike_block' || ent.subtype?.startsWith('stomper_spike_block_')) {
                this.drawTile(ent.baseTileId || ent.tileId, ex, ey, ts);
                if (ent._spikesOut) {
                  const direction = ent._spikeDirection || ent.subtype.slice('stomper_spike_block_'.length) || 'up';
                  const spikeX = direction === 'left' ? ex - ts : (direction === 'right' ? ex + ts : ex);
                  const spikeY = direction === 'up' ? ey - ts : (direction === 'down' ? ey + ts : ey);
                  const rotation = direction === 'down' ? Math.PI
                    : direction === 'left' ? -Math.PI / 2
                      : direction === 'right' ? Math.PI / 2 : 0;
                  ctx.save();
                  ctx.translate(spikeX + ts / 2, spikeY + ts / 2);
                  ctx.rotate(rotation);
                  this.drawTile(ent.props?.kenneyPixelPlatformerSpikeTileId || 'Stomper_Terrain_spikes_out', -ts / 2, -ts / 2, ts);
                  ctx.restore();
                }
              } else if (ent.subtype === 'pop_up_spikes' && /spikes-(small|tall)$/.test(ent.tileId || '')) {
                // Kenney 16x16 spikes share one upright sprite for every direction; turn it to face its drop direction.
                const direction = getRendererDropDirection(ent);
                const rotation = direction === 'down' ? 180 : direction === 'left' ? 270 : direction === 'right' ? 90 : 0;
                ctx.save();
                ctx.translate(ex + ts / 2, ey + ts / 2);
                ctx.rotate(rotation * Math.PI / 180);
                this.drawTile(ent.tileId, -ts / 2, -ts / 2, ts);
                ctx.restore();
              } else if ((ent.subtype?.startsWith('k16_') || (ent.subtype === 'kpp_water' || ent.subtype === 'kpp_green_sludge') || ent.subtype?.startsWith('k11_')) && ent.tileId) {
                this.drawKenneyLiquid(ent, ex, ey, ts);
              } else if (ent.subtype?.startsWith('rr_lava') && ent.tileId) {
                this.drawRockyRoadsLava(ent, ex, ey, ts);
              } else if (ent._rrLoop && ent.tileId) {
                // Rocky Roads loop saw (RR46.1): chain links along the track, hidden when Track is Hidden, then the blade.
                const loop = ent._rrLoop;
                const ox = ex - ent.x, oy = ey - ent.y;
                if (loop.trackVisible) {
                  for (const link of loop.links) {
                    ctx.save();
                    ctx.translate(ox + link.x, oy + link.y);
                    ctx.rotate(link.angle);
                    this.drawTile(PF_SAW.chainFrame, -ts / 4, -ts / 4, ts / 2, ts / 2);
                    ctx.restore();
                  }
                }
                this.drawRockyRoadsHazard(ent, ex, ey, ts);
              } else if (isRockyRoadsSpike(ent) && ent.tileId) {
                ctx.save();
                ctx.translate(ex + ts / 2, ey + ts / 2);
                ctx.rotate(rockyRoadsSpikeRotation(rockyRoadsSpikeDirection(ent)));
                this.drawTile(ent.tileId, -ts * RR_SPIKE_ART_CELLS_W / 2, -ts * 0.75, ts * RR_SPIKE_ART_CELLS_W, ts * RR_SPIKE_ART_CELLS_H);
                ctx.restore();
              } else if (ent.isHazard && ent.tileId) {
                this.drawRockyRoadsHazard(ent, ex, ey, ts);
              } else if (ent.tileId) {
                this.drawTile(ent.tileId, ex, ey, ts);
                if (ent.subtype === 'steppable_block' && ent.state === 'counting') {
                  const count = Math.ceil(ent.countdown || 0);
                  const overlayId = 'hud_character_' + Math.max(0, Math.min(9, count));
                  this.drawTile(overlayId, ex, ey, ts);
                }
              } else {
                const icons = { coin:'🪙', mushroom:'🍄', star:'⭐', fire_flower:'🌸', '1up':'💚', lever: '🕹️', switch: '🔘', spring: '⬆️' };
                this.drawEmoji(icons[ent.subtype] || '📦', ex + ts/2, ey + ts/2, ts * 0.8);
              }
            } else if (ent.type === 'npc') {
              if (ent.tileId && ent.props?.movement !== undefined) { this.drawTile(ent.tileId, ex, ey, ts, ts, undefined, false, ts / 16); }
              else if (ent.tileId) { this.drawTile(ent.tileId, ex, ey, ts); }
              else { this.drawEmoji('💬', ex + ts/2, ey + ts/2, ts); }
            } else if (ent.type === 'decoration') {
              const parts = ent.props?.kenneyPixelPlatformerParts;
              if (Array.isArray(parts) && parts.length) {
                for (const part of parts) {
                  const partX = ex + (Number(part.x) || 0) * ts;
                  const partY = ey + (Number(part.y) || 0) * ts;
                  if (ent.props?.kenneyPixelPlatformerFlipY === true) {
                    ctx.save();
                    ctx.translate(partX, partY + ts);
                    ctx.scale(1, -1);
                    this.drawTile(part.tileId, 0, 0, ts);
                    ctx.restore();
                  } else {
                    this.drawTile(part.tileId, partX, partY, ts);
                  }
                }
              } else if (ent.tileId) {
                // Native pixel scale: one 16px source pixel = ts / 16 px
                this.drawTile(this._resolveEntityAnimTile(ent.tileId), ex, ey, ts, ts, undefined, false, ts / 16);
              }
            }
          };

          const drawEntityInternal = (offsetX = 0, offsetY = 0) => {
            const previousAlignment = this._entityVerticalAlign;
            this._entityVerticalAlign = getRuntimeEntityVerticalAlign(ent);
            // Sand tornado: the player spins and moves on a tall lengthwise oval as the funnel lifts them (see rrUpdateSpin).
            const spinning = ent === player && ent._rrSpinOn;
            if (spinning) {
              const cx = ent.x + (ent.xOffset || 0) + ent.w / 2 + offsetX;
              const cy = ent.y + ent.h / 2 + offsetY;
              const a = ent._rrSpin || 0;
              ctx.save();
              ctx.translate(cx + (ent._rrAtTop ? 0 : Math.cos(a) * ts * 0.15), cy + (ent._rrAtTop ? 0 : Math.sin(a) * ts * 0.6));
              ctx.rotate(a);
              ctx.translate(-cx, -cy);
            }
            // RR65.7 / RR65.9: artRotation turns item, obstacle, goal and decoration art about its cell centre; hurt boxes never read it.
            const artTurn = ['item', 'obstacle', 'goalpost', 'decoration'].includes(ent.type) ? (Number(ent.artRotation) || 0) : 0;
            if (artTurn) {
              ctx.save();
              const acx = ent.x + (ent.xOffset || 0) + (ent.w || ts) / 2 + offsetX;
              const acy = ent.y + (ent.yOffset || 0) + (ent.h || ts) / 2 + offsetY;
              ctx.translate(acx, acy);
              ctx.rotate(artTurn * Math.PI / 180);
              ctx.translate(-acx, -acy);
            }
            try {
              drawInternal(offsetX, offsetY);
            } finally {
              if (artTurn) ctx.restore();
              if (spinning) ctx.restore();
              this._entityVerticalAlign = previousAlignment;
            }
          };

          if (portal && ent._lastWrapId !== portal.id) {
            const target = map.entities.find(e => e.id === (portal.props?.pairId));
            if (target) {
              const isHorizontal = portal.subtype.includes('_h');
              const dx = (target.x - portal.x) * ts;
              const dy = (target.y - portal.y) * ts;

              let clipX, clipY, ghostOffsetX, ghostOffsetY;
              if (isHorizontal) {
                if (ent.vx < 0) {
                  clipX = portal.x * ts;
                  ghostOffsetX = dx + ts;
                } else {
                  clipX = (portal.x + 1) * ts;
                  ghostOffsetX = dx - ts;
                }
              } else {
                if (ent.vy < 0) {
                  clipY = portal.y * ts;
                  ghostOffsetY = dy + ts;
                } else {
                  clipY = (portal.y + 1) * ts;
                  ghostOffsetY = dy - ts;
                }
              }

              ctx.save();
              ctx.beginPath();
              if (isHorizontal) {
                if (ent.vx < 0) ctx.rect(clipX, -100000, 200000, 200000);
                else            ctx.rect(-100000, -100000, clipX + 100000, 200000);
              } else {
                if (ent.vy < 0) ctx.rect(-100000, clipY, 200000, 200000);
                else            ctx.rect(-100000, -100000, 200000, clipY + 100000);
              }
              ctx.clip();
              drawEntityInternal(0, 0);
              ctx.restore();

              const ghostClipX = isHorizontal ? clipX + ghostOffsetX : 0;
              const ghostClipY = !isHorizontal ? clipY + ghostOffsetY : 0;
              ctx.save();
              ctx.beginPath();
              if (isHorizontal) {
                if (ent.vx < 0) ctx.rect(-100000, -100000, ghostClipX + 100000, 200000);
                else            ctx.rect(ghostClipX, -100000, 200000, 200000);
              } else {
                if (ent.vy < 0) ctx.rect(-100000, -100000, 200000, ghostClipY + 100000);
                else            ctx.rect(-100000, ghostClipY, 200000, 200000);
              }
              ctx.clip();
              drawEntityInternal(ghostOffsetX, ghostOffsetY);
              ctx.restore();
            } else {
              drawEntityInternal(0, 0);
            }
          } else {
            drawEntityInternal(0, 0);
          }
        }

        // Slime slicks sit above the entities of the first entity layer, so they draw after it.
        if (!slimeSlicksDrawn) {
          slimeSlicksDrawn = true;
          drawSlimeSlicks(this, engine?.slimedTiles, ts, performance.now());
          drawSlimeOverlays(this, engine, ts, performance.now());
        }

        // Render bombs (cycle bomb / bomb_active sprites while set)
        if (engine && engine.bombs) {
          for (const b of engine.bombs) {
            const active = Math.floor(this.frame / 10) % 2 === 0;
            if (b.spriteSet === 'kenney16') {
              this.drawTile(active ? 'bomb-red' : 'bomb-yellow', b.x, b.y, b.w, b.h);
            } else {
              this.drawTile(active ? 'bomb' : 'bomb_active', b.x, b.y, b.w, b.h);
            }
          }
        }

        // R30.3/R36.5: Render particle emitters at entities layer position
        if (particleEmitters) {
          for (const em of particleEmitters) {
            const p = em.p || {};
            const colorStart = p.colorStart || '#ff6600';
            const colorEnd = p.colorEnd || '#ff000033';
            for (const pt of (em.particles || [])) {
              const t = 1 - (pt.life / pt.maxLife);
              const size = (pt.sizeStart + (pt.sizeEnd - pt.sizeStart) * t) * ts;
              if (size <= 0) continue;
              const alpha = 1 - t;
              ctx.globalAlpha = alpha;
              ctx.fillStyle = t < 0.5 ? colorStart : colorEnd;
              const pieceTile = pt.tileId || em.tileId;
              if (pieceTile) {
                if (pt.rot) {
                  // Confetti spins around its centre.
                  ctx.save();
                  ctx.translate(pt.x, pt.y);
                  ctx.rotate(pt.rot);
                  this.drawTile(pieceTile, -size / 2, -size / 2, size, size);
                  ctx.restore();
                } else {
                  this.drawTile(pieceTile, pt.x - size/2, pt.y - size/2, size, size);
                }
              } else {
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, Math.max(1, size / 2), 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
          ctx.globalAlpha = 1.0;
        }
        continue;
      }

      // Tile layer rendering
      const sx = layer.scrollSpeedX !== undefined ? layer.scrollSpeedX : 1;
      const sy = layer.scrollSpeedY !== undefined ? layer.scrollSpeedY : 1;
      const tilingX = !!(layer.infiniteTilingX || layer.infiniteTiling);
      const tilingY = !!(layer.infiniteTilingY || layer.infiniteTiling);
      const isBackgroundLayer = layer.solid === false || /background/i.test(layer.name || '');
      const contentBounds = isBackgroundLayer && (tilingX || tilingY)
        ? this.getLayerContentBounds(layer, map.width, map.height)
        : null;
      const pcx = cx * sx;
      const pcy = cy * sy;

      ctx.save();
      ctx.translate(Math.floor(cx - pcx), Math.floor(cy - pcy));

      let horizontalBackgroundId = null;
      if (layer.solid === false || /background/i.test(layer.name || '')) {
        for (let row = 0; row < (layer.data || []).length && !horizontalBackgroundId; row++) {
          for (const tileId of layer.data[row] || []) {
            if (tileId && this.atlas.mapping[tileId]?.backgroundMode === 'horizontal') {
              horizontalBackgroundId = tileId;
              break;
            }
          }
        }
      }

      const startCol = Math.floor(pcx / ts);
      const endCol = Math.ceil((pcx + worldViewportWidth) / ts);
      const startRow = Math.floor(pcy / ts);
      const endRow = Math.ceil((pcy + worldViewportHeight) / ts);

      if (horizontalBackgroundId) {
        const backgroundFrame = this.atlas.mapping[this._resolveAnimTile(horizontalBackgroundId)] ||
          this.atlas.mapping[horizontalBackgroundId];
        if (backgroundFrame?.aw && backgroundFrame?.ah) {
          const backgroundScale = worldViewportHeight / backgroundFrame.ah;
          const backgroundWidth = backgroundFrame.aw * backgroundScale;
          const firstX = tilingX ? Math.floor(pcx / backgroundWidth) * backgroundWidth : 0;
          const firstY = tilingY ? Math.floor(pcy / worldViewportHeight) * worldViewportHeight : 0;
          const endX = tilingX ? pcx + worldViewportWidth : backgroundWidth;
          const endY = tilingY ? pcy + worldViewportHeight : worldViewportHeight;
          for (let y = firstY; y < endY; y += worldViewportHeight) {
            for (let x = firstX; x < endX; x += backgroundWidth) {
              this.drawTile(horizontalBackgroundId, x, y, backgroundWidth, worldViewportHeight);
            }
          }
        }
      }

      for (let r = startRow; r <= endRow; r++) {
        for (let c = startCol; c <= endCol; c++) {
          const srcC = getLayerTileCoordinate(c, tilingX, map.width,
            contentBounds?.x || 0, contentBounds?.width || map.width);
          const srcR = getLayerTileCoordinate(r, tilingY, map.height,
            contentBounds?.y || 0, contentBounds?.height || map.height);
          if (srcC < 0 || srcR < 0) continue;
          const tid = layer.data[srcR]?.[srcC];
          if (tid && this.atlas.mapping[tid]?.backgroundMode !== 'horizontal') {
            if (horizontalBackgroundId && tid === horizontalBackgroundId) continue;
            const resolvedId = this._resolveAnimTile(tid);
            if (layer.scaleToGrid === false) {
              const mapping = this.atlas.mapping[resolvedId];
              const dw = mapping ? mapping.aw : ts;
              const dh = mapping ? mapping.ah : ts;
              this.drawTile(tid, c * ts, r * ts, dw, dh);
            } else {
              this.drawTile(tid, c * ts, r * ts, ts, ts);
            }
          }
        }
      }
      ctx.restore();
    }

    // FX stays in world space; the active render transform applies the camera.
    this.drawFxInstances(engine, ts);
    ctx.restore();

    this.renderHUD(gameState, engine);

    // TASK-039: Pause overlay
    if (gameState === 'paused') {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PAUSED', this.canvas.width / 2, this.canvas.height / 2);
    }
    if (gameState === 'dead' || gameState === 'won') {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.68)';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        gameState === 'dead' ? 'GAME OVER' : 'GAME COMPLETE',
        this.canvas.width / 2,
        this.canvas.height / 2
      );
      ctx.restore();
    }
  }

  // Pixels per world unit under the current transform (1 outside the magnified world pass).
  _deviceScale() {
    const transform = typeof this.ctx.getTransform === 'function' ? this.ctx.getTransform() : null;
    const scale = transform ? Math.hypot(transform.a, transform.b) : 1;
    return Number.isFinite(scale) && scale > 0 ? scale : 1;
  }

  _snapPx(value, scale = 1) {
    return Math.round(value * scale) / scale;
  }

  // Rocky Roads hazards: art scaled to the level's tile size (tileSize / 16 per art pixel).
  // Birds flip to face right; fireballs turn to their launch direction (sprites face right).
  // Lava block (RR45.1): the animated lava frames are drawn whole (24x48 art px, one art px = ts / 16 screen px),
  // tiled across the block's width and cropped at its right and bottom edges. Cell rows below the lava band use the orange swatch.
  drawKenneyLiquid(ent, ex, ey, ts) {
    // Tile liquid blocks: Kenney 16x16 (k16_) and Kenney Pixel Platformer (kpp_). The top row cycles its frames on the hazard clock (4 fps); rows below use the centre tile.
    const tiles = {
      k16_lava: { top: ['lava-top'], bottom: 'lava-bottom' }, k16_lava_b: { top: ['lava-top-b'], bottom: 'lava-bottom-b' },
      k16_water: { top: ['water-top'], bottom: 'water-bottom' }, k16_water_b: { top: ['water-top-b'], bottom: 'water-bottom-b' },
      k16_oil: { top: ['oil-top'], bottom: 'oil-bottom' }, k16_slime: { top: ['slime-top'], bottom: 'slime-bottom' },
      kpp_water: { top: ['kenney-pixel-platformer-16:Water-Frame-1', 'kenney-pixel-platformer-16:Water-Frame-2'], bottom: 'kenney-pixel-platformer-16:Water-Center' },
      kpp_green_sludge: { top: ['kenney-pixel-platformer-16:Green-Sludge-Frame-1', 'kenney-pixel-platformer-16:Green-Sludge-Frame-2'], bottom: 'kenney-pixel-platformer-16:Green-Sludge-Center' },
      k11_water: { top: ['water_top'], bottom: 'water' }, k11_water_b: { top: ['water_top_low'], bottom: 'water' },
      k11_lava: { top: ['lava_top'], bottom: 'lava' }, k11_lava_b: { top: ['lava_top_low'], bottom: 'lava' }
    }[ent.subtype];
    if (!tiles) return;
    const topTile = tiles.top[Math.floor((ent._rrClock || 0) * 4) % tiles.top.length];
    const cols = ent._rrCols || 1, rows = ent._rrRows || 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) this.drawTile(r === 0 ? topTile : tiles.bottom, ex + c * ts, ey + r * ts, ts);
    }
  }

  drawRockyRoadsLava(ent, ex, ey, ts) {
    // Local, since the renderer module loads without the Rocky Roads hazard helpers.
    const swatchTileId = 'Rocky-Roads-BG-Swatch-Sunset-Orange';
    const frameW = 24, frameH = 48; // lava frame size in the tiles sheet
    const surface = this.atlas.mapping[this._resolveAnimTile(ent.tileId)];
    const swatch = this.atlas.mapping[swatchTileId];
    if (!surface || !swatch) return;
    const ctx = this.ctx;
    const surfaceImg = this.atlas.imgs[surface.atlasIndex || 0];
    const swatchImg = this.atlas.imgs[swatch.atlasIndex || 0];
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const s = ts / 16;
    const bandW = frameW * s, bandH = frameH * s;
    const areaW = (ent._rrCols || 1) * ts, areaH = (ent._rrRows || 1) * ts;
    ctx.beginPath();
    ctx.rect(ex, ey, areaW, areaH);
    ctx.clip();
    for (let y = bandH; y < areaH; y += ts) {
      for (let x = 0; x < areaW; x += ts) ctx.drawImage(swatchImg, swatch.ax, swatch.ay, 16, 16, ex + x, ey + y, ts, ts);
    }
    for (let x = 0; x < areaW; x += bandW) ctx.drawImage(surfaceImg, surface.ax, surface.ay, frameW, frameH, ex + x, ey, bandW, bandH);
    ctx.restore();
  }

  drawRockyRoadsHazard(ent, ex, ey, ts) {
    const scale = ts / 16;
    const flipX = ent.subtype.startsWith('rr_bird_') && ent.direction > 0;
    const spin = ent.subtype.startsWith('rr_fireball_') ? (Number(ent.rotation) || 0) : 0;
    if (!flipX && !spin) {
      this.drawTile(ent.tileId, ex, ey, ent.w, ent.h, undefined, false, scale);
      return;
    }
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(ex + ent.w / 2, ey + ent.h / 2);
    if (spin) ctx.rotate(spin * Math.PI / 180);
    if (flipX) ctx.scale(-1, 1);
    this.drawTile(ent.tileId, -ent.w / 2, -ent.h / 2, ent.w, ent.h, undefined, false, scale);
    ctx.restore();
  }

  drawTile(tileId, px, py, displayW, displayH, verticalAlign, stretch = false, pixelScale = 0) {
    const resolvedId = this._resolveAnimTile(tileId);
    const mapping = this.atlas.mapping[resolvedId];
    if (mapping) {
      const atlasImg = this.atlas.imgs[mapping.atlasIndex || 0];
      const sw = Math.max(1, Number(mapping.aw) || 1);
      const sh = Math.max(1, Number(mapping.ah) || 1);
      const dw = Math.max(1, Number(displayW) || this.tileSize);
      const dh = Math.max(1, Number(displayH) || dw);
      // pixelScale > 0 keeps a fixed px-per-source-pixel size (decorations) instead of fitting the cell
      const scale = pixelScale > 0 ? pixelScale : Math.min(dw / sw, dh / sh);
      const drawW = stretch ? dw : sw * scale;
      const drawH = stretch ? dh : sh * scale;
      const flags = this.tileFlags[resolvedId] || this.tileFlags[tileId] || {};
      const alignment = verticalAlign || this._entityVerticalAlign || flags.verticalAlign || 'top';
      const offsetY = alignment === 'center' ? (dh - drawH) / 2
        : alignment === 'bottom' ? dh - drawH : 0;
      const drawX = px + (dw - drawW) / 2;
      const drawY = py + offsetY;
      // Snap to the device pixel grid (whole pixels at 1x), so a sprite that
      // moves in fractions of a world pixel never lands between screen pixels.
      const ds = this._deviceScale();
      this.ctx.drawImage(atlasImg, mapping.ax, mapping.ay, sw, sh,
        this._snapPx(drawX, ds), this._snapPx(drawY, ds),
        Math.max(1 / ds, this._snapPx(drawW, ds)), Math.max(1 / ds, this._snapPx(drawH, ds)));
      return;
    }
    this.ctx.fillStyle = '#f0f';
    this.ctx.fillRect(px, py, displayW || this.tileSize, displayH || displayW || this.tileSize);
  }

  // Ladder rungs sit exactly one cell apart. Kenney ladder middles have an
  // empty top row, so their opaque rows fill the cell (no overlap into the
  // rung above or the block). Caps keep their proportions and sit on the
  // bottom edge of their cell so they meet the rung below.
  // Spin afterimages of the blue trace (fading) and wall dust puffs, in level space.
  drawStomperEffects(ctx, p, levelRotation) {
    const pw = this.tileSize, ph = this.tileSize;
    for (const g of p._stomperGhosts || []) {
      const gx = g.x - (pw - p.w) / 2;
      const gy = g.y - (ph - p.h);
      ctx.save();
      ctx.globalAlpha = 0.6 * (1 - g.age / g.life);
      if (levelRotation) {
        ctx.translate(gx + pw / 2, gy + ph / 2);
        ctx.rotate(-levelRotation * Math.PI / 180);
        if (g.facing === -1) ctx.scale(-1, 1);
        this.drawTile('Stomper_Player_trace', -pw / 2, -ph / 2, pw, ph);
      } else if (g.facing === -1) {
        ctx.translate(gx + pw, gy);
        ctx.scale(-1, 1);
        this.drawTile('Stomper_Player_trace', 0, 0, pw, ph);
      } else {
        this.drawTile('Stomper_Player_trace', gx, gy, pw, ph);
      }
      ctx.restore();
    }
  }

  // Wall dust is drawn after the sprite so puffs sit in front of the feet.
  drawStomperDust(ctx, p) {
    const dust = p._stomperDust || [];
    if (dust.length) {
      ctx.save();
      ctx.fillStyle = '#e8dfcc';
      for (const d of dust) {
        ctx.globalAlpha = 0.8 * (1 - d.age / d.life);
        ctx.beginPath();
        ctx.arc(d.x, d.y, 1.5 + d.age * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawLadderSegment(tileId, px, py, size, isCap) {
    const resolvedId = this._resolveAnimTile(tileId);
    const mapping = this.atlas.mapping[resolvedId];
    if (!mapping) {
      this.drawTile(tileId, px, py, size, size, 'top');
      return;
    }
    const atlasImg = this.atlas.imgs[mapping.atlasIndex || 0];
    const sw = Math.max(1, Number(mapping.aw) || 1);
    const sh = Math.max(1, Number(mapping.ah) || 1);
    const x = Math.round(px);
    const y = Math.round(py);
    const cell = Math.max(1, Math.round(size));
    if (isCap) {
      const drawH = Math.max(1, Math.round(sh * cell / sw));
      this.ctx.drawImage(atlasImg, mapping.ax, mapping.ay, sw, sh, x, y + cell - drawH, cell, drawH);
      return;
    }
    const rows = this._ladderOpaqueRows(resolvedId, mapping, atlasImg, sw, sh);
    this.ctx.drawImage(atlasImg, mapping.ax, mapping.ay + rows.top, sw, rows.bottom - rows.top, x, y, cell, cell);
  }

  _ladderOpaqueRows(tileId, mapping, atlasImg, sw, sh) {
    this._ladderRowCache = this._ladderRowCache || {};
    if (this._ladderRowCache[tileId]) return this._ladderRowCache[tileId];
    let range = { top: 0, bottom: sh };
    try {
      const canvas = typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(sw, sh)
        : Object.assign(document.createElement('canvas'), { width: sw, height: sh });
      const cctx = canvas.getContext('2d', { willReadFrequently: true });
      cctx.drawImage(atlasImg, mapping.ax, mapping.ay, sw, sh, 0, 0, sw, sh);
      const data = cctx.getImageData(0, 0, sw, sh).data;
      const rowHasPixels = r => {
        for (let c = 0; c < sw; c++) if (data[(r * sw + c) * 4 + 3] > 0) return true;
        return false;
      };
      let top = 0;
      while (top < sh && !rowHasPixels(top)) top++;
      let bottom = sh;
      while (bottom > top && !rowHasPixels(bottom - 1)) bottom--;
      if (bottom > top) range = { top, bottom };
    } catch {
      // Unreadable atlas (e.g. tainted canvas): keep the full tile.
    }
    this._ladderRowCache[tileId] = range;
    return range;
  }

  // Decorations such as the animated Rocky Roads Sun store their frames in
  // entityAnimations (parent/state/frame), not tileAnimations. Frame lists are
  // indexed by frame id, and the frame advances every 150ms like the editor.
  _resolveEntityAnimTile(tileId) {
    const anims = this._entityAnimations || {};
    if (this._entityFrameIndexSource !== anims) {
      const index = {};
      for (const states of Object.values(anims)) {
        for (const frames of Object.values(states || {})) {
          const list = (frames || []).filter(Boolean);
          list.forEach(id => { index[id] = list; });
        }
      }
      this._entityFrameIndex = index;
      this._entityFrameIndexSource = anims;
    }
    const frames = this._entityFrameIndex[tileId];
    if (!frames || frames.length < 2) return tileId;
    return frames[Math.floor(Date.now() / 150) % frames.length];
  }

  _resolveAnimTile(tileId) {
    // Player poses are already selected by the player's simulation clock. A saved
    // tile-animation binding must not re-loop the resolved idle frame afterward.
    if (/^(?:player-(?:blue|green|pink)-idle-[12]|(?:yellow|beige)-player-idle-right-[12])$/.test(tileId)) return tileId;
    const frames = (this._tileAnimations || {})[tileId];
    if (!frames || !frames.length) return tileId;
    const state = (this._animState || {})[tileId];
    const idx = state ? state.frame : 0;
    const frame = frames[idx];
    return (typeof frame === 'object' ? frame.id : frame) || tileId;
  }

  drawEmoji(emoji, cx, cy, size) {
    const ctx = this.ctx;
    ctx.font = `${size * 0.85}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, cx, cy);
  }
}
