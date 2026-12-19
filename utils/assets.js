/**
 * R71.1: Asset loading module extracted from app.js
 */
import { state, nextId, commit, loadImage } from '../editor/state.js';
import { events } from './events.js';
import { readSheetMetadata, MAP_PACK_CATEGORIES } from './sheet-metadata.js';
import { parse as parseYaml } from 'yaml';
import { trusted } from './doc-guard.js';
import { recordSheetDiagnostics } from './asset-diagnostics.js';
import { normalizeCompactSpriteFields } from './compact-sprites.js';

// MapPack roles come from the same validation contract as metadata tests.

/** @type {any} */
let activeDefaultAssets = null;

const KENNEY_PIXEL_PLATFORMER_LEGACY_ENTITY_TILE_IDS = new Set([
  'Coin-Frame-1', 'Coin-Frame-2', 'Heart', 'Gem', 'Key',
  'Tree-Leaves-Green-Block', 'Tree-Leaves-Block-Orange', 'Tree-Trunk-Green'
]);

function isTransparentCrop(/** @type {any} */ imageData, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ width, /** @type {any} */ height) {
  const right = Math.min(imageData.width, x + width);
  const bottom = Math.min(imageData.height, y + height);
  for (let py = Math.max(0, y); py < bottom; py++) {
    for (let px = Math.max(0, x); px < right; px++) {
      if (imageData.data[(py * imageData.width + px) * 4 + 3] !== 0) return false;
    }
  }
  return true;
}

export function waitForDefaultAssets() {
  return activeDefaultAssets || Promise.resolve();
}

export function loadDefaultAssets() {
  if (!activeDefaultAssets) {
    activeDefaultAssets = loadDefaultAssetsImpl().finally(() => { activeDefaultAssets = null; });
  }
  return activeDefaultAssets;
}

async function loadDefaultAssetsImpl() {
  trusted(() => { state.isProcessingAssets = true; });
  try {
    const loadSheet = async (/** @type {any} */ imgUrl, /** @type {any} */ yamlUrl, /** @type {any} */ id, /** @type {any} */ name, tileW = 64, tileH = 64, category = null, /** @type {any} */ resource) => {
    try {
      const { values, error } = await resource;
      if (error) throw error;
      const [img, yamlText] = values;
      const parsedDocument = parseYaml(yamlText) || {};
      const { metadata } = readSheetMetadata(parsedDocument);
      /** @type {Array<any>} */
      const tiles = [];
      const simpleSprites = Array.isArray(parsedDocument.sprites)
        ? parsedDocument.sprites
        : Array.isArray(parsedDocument.frames) ? parsedDocument.frames : [];
      let terrainAlphaData = null;
      if (id === 'pixel-frog-pixel-adventure-terrain') {
        try {
          const imageWidth = img.naturalWidth || img.width;
          const imageHeight = img.naturalHeight || img.height;
          const canvas = document.createElement('canvas');
          canvas.width = imageWidth;
          canvas.height = imageHeight;
          const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { willReadFrequently: true }));
          context.drawImage(img, 0, 0);
          terrainAlphaData = context.getImageData(0, 0, imageWidth, imageHeight);
        } catch (error) {
          console.warn('Could not identify empty Pixel Frog terrain tiles:', error);
        }
      }

      // Some imported sheets use the compact `sprites:` format rather than
      // the older `SubTexture` format used by the bundled assets.
      if (simpleSprites.length > 0) {
        const usedSimpleSpriteIds = new Set();
        simpleSprites.forEach((/** @type {any} */ entry, /** @type {any} */ index) => {
          if (!entry || !entry.name) return;
          const requestedId = String(entry.name);
          // Compact manifests can contain two entries with the same display
          // name (for example, two variants of an end-cap). Tile IDs are
          // global in the editor, so keep the first name and suffix repeats
          // with their manifest index instead of dropping one on selection or
          // usage tracking.
          const hasKenney16DuplicateId = category === 'kenney-16x16' && (requestedId === 'star' || requestedId === 'bomb');
          let tileId = category === 'kenney-pixel-platformer-16' ||
            category === 'kenney-pixel-platformer-16-edits' ||
            category === 'generic-platformer' ||
            category === 'platformerstudio-terrain' ||
            category === 'pixel-frog-pixel-adventure' ||
            category === 'pixel-frog-pixel-adventure-backgrounds' ||
            category === 'rocky-roads-terrain-addendums' ||
            hasKenney16DuplicateId
            ? `${id}:${requestedId}` : requestedId;
          if (usedSimpleSpriteIds.has(tileId)) tileId = `${tileId}_${index}`;
          usedSimpleSpriteIds.add(tileId);
          // PR35.4: numeric fields go through the shared validator (no NaN or negative crops).
          const numeric = normalizeCompactSpriteFields({
            ...entry,
            width: entry.width ?? parsedDocument.sprite_width,
            height: entry.height ?? parsedDocument.sprite_height,
            frame: entry.frame,
            fxFrame: entry.fxFrame ?? entry.frame,
          }, { tileW, tileH });
          if (!numeric) return;
          const tile = {
            id: tileId,
            name: requestedId,
            ...numeric,
            parent: entry.parent || null,
            state: entry.state || null,
            fxAnimationId: entry.fxAnimationId || null,
            fxLoop: entry.fxLoop === true,
            fxMode: entry.fxMode || 'overlay',
            fxAnchor: entry.fxAnchor || 'center',
            hidden: !!entry.hidden,
            empty: id === 'pixel-frog-pixel-adventure-terrain' && terrainAlphaData
              ? isTransparentCrop(terrainAlphaData, numeric.sx, numeric.sy, numeric.sw, numeric.sh)
              : false,
            backgroundMode: entry.backgroundMode || null,
            tileAnimation: !!entry.tileAnimation,
          };

          const kenneyPixelFlagFrame = category === 'kenney-pixel-platformer-16'
            ? /^Flag-Frame-(1|2)$/.exec(requestedId) : null;
          if (kenneyPixelFlagFrame) {
            tile.parent = 'kenneyPixelPlatformerFlag';
            tile.state = 'idle';
            tile.frame = Number(kenneyPixelFlagFrame[1]);
          }
          const kenneyPixelCoinFrame = category === 'kenney-pixel-platformer-16'
            ? /^Coin-Frame-(1|2)$/.exec(requestedId)
            : null;
          if (kenneyPixelCoinFrame) {
            tile.parent = 'kenneyPixelPlatformerCoin';
            tile.state = 'idle';
            tile.frame = Number(kenneyPixelCoinFrame[1]);
          }

          // Rocky Roads slime and coin frames. Slime walk/death frames and
          // coin frames get parent/state so the animation registry can use
          // them. Slime walk frames 3-4 also get a hidden idle alias.
          const rockyRoadsSlimeFrame = category === 'rocky-roads-asset-addendums'
            ? /^Rocky-Roads-((?:Green|Fire|Ice|Water|Tar)-Slime(?:-B)?|Spike-Sherpa-Slime(?:-2|-B|-Sandy|-Yellow)?)-(Walk|Death)-Frame-(\d+)$/.exec(requestedId)
            : null;
          if (rockyRoadsSlimeFrame) {
            tile.parent = 'rocky_roads_' + rockyRoadsSlimeFrame[1].toLowerCase().replace(/-/g, '_');
            tile.state = rockyRoadsSlimeFrame[2] === 'Walk' ? 'walk' : 'death';
            tile.frame = Number(rockyRoadsSlimeFrame[3]);
          }
          const rockyRoadsCoinFrame = category === 'rocky-roads-asset-addendums'
            ? /^Rocky-Roads-((?:Gold|Silver)-Coin-Amigaish(?:-2|-B2|-B)?|Heart-Amigaish(?:-B)?)-Frame-(\d+)$/.exec(requestedId)
            : null;
          if (rockyRoadsCoinFrame) {
            tile.parent = 'rocky_roads_' + rockyRoadsCoinFrame[1].replace(/-Amigaish/, '').toLowerCase().replace(/-/g, '_');
            tile.state = 'idle';
            tile.frame = Number(rockyRoadsCoinFrame[2]);
          }
          // Rocky Roads hazard frames (fire, flame, lightning, fireball, tornado, quicksand, saw, bird) all play in the idle state.
          const rockyRoadsHazardFrame = category === 'rocky-roads-asset-addendums'
            ? /^Rocky-Roads-((?:Big-Flame|Flame|Fireball|Sand-Tornado|Tornado|Quicksand|Saw|Lightning)-Amigaish(?:-B2|-B|-2)?)-Frame-(\d+)$/.exec(requestedId)
            : null;
          if (rockyRoadsHazardFrame) {
            tile.parent = 'rocky_roads_' + rockyRoadsHazardFrame[1].replace(/-Amigaish/, '').toLowerCase().replace(/-/g, '_');
            tile.state = 'idle';
            tile.frame = Number(rockyRoadsHazardFrame[2]);
          }
          // Rocky Roads lava frames (RR45.1) animate as one entity: parent rocky_roads_lava, idle state.
          const rockyRoadsLavaFrame = category === 'rocky-roads-asset-addendums'
            ? /^Rocky-Roads-Lava-Anim-Amigaish(?:-(B2?))?-Frame-(\d+)$/.exec(requestedId)
            : null;
          if (rockyRoadsLavaFrame) {
            tile.parent = 'rocky_roads_lava' + (rockyRoadsLavaFrame[1] ? '_' + rockyRoadsLavaFrame[1].toLowerCase() : '');
            tile.state = 'idle';
            tile.frame = Number(rockyRoadsLavaFrame[2]);
          }
          // Birds are named Bird-Amigaish-<Colour>, so they need their own pattern.
          const rockyRoadsBirdFrame = category === 'rocky-roads-asset-addendums'
            ? /^Rocky-Roads-Bird-Amigaish-(Blue|Brown|Green|Greyish-1|Greyish|Purple|Red|Yellow)-Frame-(\d+)$/.exec(tile.id)
            : null;
          if (rockyRoadsBirdFrame) {
            tile.parent = 'rocky_roads_bird_' + rockyRoadsBirdFrame[1].toLowerCase().replace(/-/g, '_');
            tile.state = 'idle';
            tile.frame = Number(rockyRoadsBirdFrame[2]);
          }

          // The Handheld sheet has useful animation names but no explicit
          // animation metadata. Normalize those names into the same registry
          // used by the runtime’s player animation system.
          const handheldMatch = /^Hand(?:held|Held)_?Player_(Walk|Idle|Jump|Crouch|Climb|Happy)(?:_?([0-9]+))?$/i.exec(tile.id);
          if (handheldMatch) {
            tile.parent = 'HandheldPlayer';
            tile.state = handheldMatch[1].toLowerCase();
            tile.frame = Number(handheldMatch[2]) || 1;
          }

          // The Kenney 16x16 creature sheet names its two animation frames
          // consistently but does not include animation metadata.
          const kenneyEnemyFrame = category === 'kenney-16x16'
            ? /^(fly-(?:blue|dark|red|yellow)|fish-(?:green|silver)|slime-(?:blue|dark|green|pink|red|yellow)|snail-(?:blue|yellow))-(1|2)$/.exec(requestedId)
            : null;
          if (kenneyEnemyFrame) {
            tile.parent = `kenney16_${kenneyEnemyFrame[1].replace(/-/g, '_')}`;
            tile.state = kenneyEnemyFrame[1].startsWith('fly-') ? 'fly' : 'walk';
            tile.frame = Number(kenneyEnemyFrame[2]);
          }
          /** @type {any} */
          const kenneyMainPlayer = category === 'kenney-16x16'
            ? /^player-(blue|green|pink)-(climb-[12]|crouch|fall-[12]|hurt|idle-[12]|jump|walk-[12])$/.exec(requestedId)
            : null;
          /** @type {any} */
          const kenneyAddendumPlayer = category === 'kenney-16x16'
            ? /^(yellow|beige)-player-(climb-[12]|crouch-right|fall-right-[12]|hurt-right|idle-right-[12]|jump-right|jump-tight|walk-right-[12])$/.exec(requestedId)
            : null;
          if (kenneyMainPlayer || kenneyAddendumPlayer) {
            const color = kenneyMainPlayer ? kenneyMainPlayer[1] : kenneyAddendumPlayer[1];
            let pose = kenneyMainPlayer ? kenneyMainPlayer[2] : kenneyAddendumPlayer[2];
            const state = pose.startsWith('idle-') ? 'idle'
              : pose.startsWith('walk-') ? 'walk'
              : pose.startsWith('climb-') ? 'climb'
              : pose.startsWith('fall-') ? 'fall'
              : pose.startsWith('crouch') ? 'crouch'
              : pose.startsWith('hurt') ? 'hurt'
              : pose.startsWith('jump') ? 'jump' : null;
            if (state) {
              tile.parent = `kenney16_player_${color}`;
              tile.state = state;
              tile.frame = Number((pose.match(/([12])$/) || [])[1]) || (pose.includes('idle') ? 1 : 1);
              if (state === 'walk') tile.state = 'walk';
            }
          }
          const kenneyFireballFrame = category === 'kenney-16x16' && tileId === requestedId
            ? /^(blue|green|pink|red|yellow)-fireball-(1|2|3|4)$/.exec(requestedId)
            : null;
          if (kenneyFireballFrame) {
            tile.parent = 'kenney16_fireball_' + kenneyFireballFrame[1];
            tile.state = 'idle';
            tile.frame = Number(kenneyFireballFrame[2]);
          }

          tiles.push(tile);
          if (rockyRoadsSlimeFrame && rockyRoadsSlimeFrame[2] === 'Walk' && Number(rockyRoadsSlimeFrame[3]) >= 3) {
            tiles.push({ ...tile, id: tileId + '-idle', name: requestedId + ' (Idle)', state: 'idle', frame: Number(rockyRoadsSlimeFrame[3]) - 2, hidden: true });
          }
          if (category === 'kenney-pixel-platformer-16' && KENNEY_PIXEL_PLATFORMER_LEGACY_ENTITY_TILE_IDS.has(requestedId)) {
            tiles.push({ ...tile, id: requestedId, hidden: true, parent: null, state: null });
          }
          const shouldAddHorizontalFlip = category === 'mushroom-platforms' && (
            /left/i.test(requestedId) ||
            (id === 'mushroom-platform-thick-addendum-1' && /end/i.test(requestedId))
          );
          if (shouldAddHorizontalFlip) {
            const flippedId = `${tileId}_flipped`;
            tiles.push({
              ...tile,
              id: flippedId,
              name: `${requestedId} (Flipped)`,
              flipX: true,
            });
            usedSimpleSpriteIds.add(flippedId);
          }
        });
      }
      const lines = yamlText.split('\n');
      /** @type {any} */
      let current = null;
      const getVal = (/** @type {any} */ l) => {
        const parts = l.split(':');
        if (parts.length < 2) return '';
        return parts.slice(1).join(':').trim().replace(/^['"]|['"]$/g, '');
      };
      
      for (let line of (simpleSprites.length > 0 ? [] : lines)) {
        line = line.trim();
        if (line.startsWith("- '@name':") || line.startsWith("- @name:")) {
          if (current) {
            tiles.push(current);
            if (current.flipRequested) tiles.push({ ...current, id: current.id + '_flipped', flipX: true });
            if (current.rotateRequested) [90, 180, 270].forEach(deg => tiles.push({ ...current, id: `${current.id}_rot${deg}`, rotation: deg }));
          }
          current = { 
            id: getVal(line), sx: 0, sy: 0, sw: tileW, sh: tileH, 
            flipRequested: false, rotateRequested: false, 
            parent: null, emptyReplacement: null, hidden: false, sprungTile: null, breakParticles: null, pressedTile: null,
            state: null, frame: 1, liquid: false, fxAnimationId: null, fxFrame: 1,
            fxSpeed: 10, fxLoop: false, fxMode: 'overlay', fxAnchor: 'center',
            fxOffsetX: 0, fxOffsetY: 0, fxSourceTileSize: null
          };
        } else if (current && line.includes("'@state':")) { current.state = getVal(line); }
        else if (current && line.includes("'@frame':")) { current.frame = parseInt(getVal(line)) || 1; }
        else if (current && line.includes("'@fxAnimationId':")) { current.fxAnimationId = getVal(line); }
        else if (current && line.includes("'@fxFrame':")) { current.fxFrame = parseInt(getVal(line)) || 1; }
        else if (current && line.includes("'@fxSpeed':")) { current.fxSpeed = parseFloat(getVal(line)) || 10; }
        else if (current && line.includes("'@fxLoop':")) { current.fxLoop = getVal(line) === 'true'; }
        else if (current && line.includes("'@fxMode':")) { current.fxMode = getVal(line); }
        else if (current && line.includes("'@fxAnchor':")) { current.fxAnchor = getVal(line); }
        else if (current && line.includes("'@fxOffsetX':")) { current.fxOffsetX = parseFloat(getVal(line)) || 0; }
        else if (current && line.includes("'@fxOffsetY':")) { current.fxOffsetY = parseFloat(getVal(line)) || 0; }
        else if (current && line.includes("'@fxSourceTileSize':")) { current.fxSourceTileSize = parseFloat(getVal(line)) || null; }
        else if (current && line.includes("'@flip':")) { current.flipRequested = getVal(line) === 'true'; }
        else if (current && line.includes("'@rotate':")) { current.rotateRequested = getVal(line) === 'true'; }
        else if (current && line.includes("'@parent':")) { current.parent = getVal(line); }
        else if (current && line.includes("'@pressed':")) { current.pressedTile = getVal(line); }
        else if (current && line.includes("'@emptyReplacement':")) { current.emptyReplacement = getVal(line); }
        else if (current && line.includes("'@sprungTile':")) { current.sprungTile = getVal(line); }
        else if (current && line.includes("'@breakParticles':")) { current.breakParticles = getVal(line).split(','); }
        else if (current && line.includes("'@hidden':")) { current.hidden = getVal(line) === 'true'; }
        else if (current && line.includes("'@liquid':")) { current.liquid = getVal(line) === 'true'; }
        else if (current && (line.startsWith("'@x':") || line.startsWith("@x:"))) { current.sx = parseInt(getVal(line)) || 0; }
        else if (current && (line.startsWith("'@y':") || line.startsWith("@y:"))) { current.sy = parseInt(getVal(line)) || 0; }
        else if (current && (line.startsWith("'@width':") || line.startsWith("@width:"))) { current.sw = parseInt(getVal(line)) || tileW; }
        else if (current && (line.startsWith("'@height':") || line.startsWith("@height:"))) { current.sh = parseInt(getVal(line)) || tileH; }
      }
      if (current) {
        tiles.push(current);
        if (current.flipRequested) tiles.push({ ...current, id: current.id + '_flipped', flipX: true });
        if (current.rotateRequested) [90, 180, 270].forEach(deg => tiles.push({ ...current, id: `${current.id}_rot${deg}`, rotation: deg }));
      }

      // MapPack entries carry semantic display metadata in the same YAML
      // document. Keep the filename-based ID stable for existing projects
      // while exposing name/category/tags to palette and diagnostics UI.
      tiles.forEach(tile => {
        const entry = metadata.get(tile.id);
        if (entry) {
          tile.name = entry.name || tile.id;
          tile.category = entry.category || 'uncategorized';
          tile.tags = Array.isArray(entry.tags) ? entry.tags : [];
        } else if (!tile.name) {
          tile.name = tile.id;
        }
      });
      
      // Report metadata that cannot be used (bad entries, duplicates, IDs that
      // match no frame). Info-level notes stay out of the console.
      // Only the source frames are checked against the 64x64 contract; flipped
      // and rotated copies share their source size and would repeat warnings.
      const sourceFrames = tiles.filter(tile => !tile.flipX && tile.rotation === undefined);
      const isMapPack = String(yamlUrl).includes('spritesheet_mapPack');
      const metadataResult = readSheetMetadata(parsedDocument, {
        tileIds: new Set(tiles.map(tile => tile.id)),
        // Only MapPack promises uniform 64x64 frames. Other sheets deliberately
        // mix sprite sizes and must not produce false contract violations.
        frames: isMapPack ? sourceFrames.map(tile => ({ id: tile.id, sw: tile.sw, sh: tile.sh })) : null,
        categories: isMapPack ? MAP_PACK_CATEGORIES : null,
      });
      recordSheetDiagnostics(id, yamlUrl, metadataResult.issues);
      metadataResult.issues
        .filter(issue => issue.level !== 'info')
        .forEach(issue => (issue.level === 'error' ? console.error : console.warn)('[' + name + '] ' + issue.message));
      if (metadataResult.fatal) console.error('[' + name + '] MapPack metadata has errors; the broken entries were dropped and the rest load.');

      // R107: Update existing sheet if present, otherwise add new one
      const existing = state.sprites.find(s => s.id === id);
      // A user-loaded Overworld sheet is part of the project and must not be
      // silently replaced by the bundled default when a project is restored.
      if (existing?.isCustom && id === 'default-overworld') return;
      if (existing) {
        existing.img = img;
        existing.dataUrl = imgUrl;
        existing.tiles = tiles;
        existing.tileW = tileW;
        existing.tileH = tileH;
        if (category) existing.category = category;
      } else {
        commit('SPRITE_ADD', { id, name, category, img, dataUrl: imgUrl, tileW, tileH, tiles }, false);
      }

      // Build state-based animation library (R29.2 / R98)
      tiles.forEach(t => {
        if (t.state) {
          // Use the explicit @parent field for grouping animations. 
          // If missing, use a simpler prefix-based fallback instead of complex regex.
          const baseName = t.parent || t.id.split('_').slice(0, -1).join('_') || t.id;
          if (!state.entityAnimations[baseName]) state.entityAnimations[baseName] = {};
          if (!state.entityAnimations[baseName][t.state]) state.entityAnimations[baseName][t.state] = [];
          
          // Use the explicit frame number from YAML (1-based to 0-based).
          const frameIdx = t.frame ? (parseInt(t.frame) - 1) : state.entityAnimations[baseName][t.state].length;
          state.entityAnimations[baseName][t.state][frameIdx] = t.id;
        }
        if (t.tileAnimation && t.parent && t.state) {
          const animationFrames = tiles
            .filter(frame => frame.parent === t.parent && frame.state === t.state)
            .sort((a, b) => a.frame - b.frame)
            .map(frame => frame.id);
          if (animationFrames.length && !state.tileAnimations[t.id]) {
            state.tileAnimations[t.id] = animationFrames;
            state.tileAnimSpeed[t.id] = t.animationSpeed || 150;
          }
        }
        // R53.5: Propagate liquid flags
        if (t.liquid) {
          state.tileFlags[t.id] = state.tileFlags[t.id] || {};
          state.tileFlags[t.id].liquid = true;
        }
        if (t.sprungTile) {
          state.tileFlags[t.id] = state.tileFlags[t.id] || {};
          state.tileFlags[t.id].sprungTile = t.sprungTile;
        }
      });
    } catch (e) {
      console.warn(`Default sheet "${name}" failed to load:`, e);
    }
    };

    const sheets = [
      ['assets/tiles/spritesheet-tiles-default.png', 'assets/tiles/spritesheet-tiles-default.yaml', 'default-tiles', 'Default Tiles'],
      ['assets/tiles/spritesheet-tiles-default.png', 'assets/tiles/spritesheet-powerups-default.yaml', 'default-powerups', 'Powerups'],
      ['assets/tiles/spritesheet-enemies-default.png', 'assets/tiles/spritesheet-enemies-default.yaml', 'default-enemies', 'Default Enemies'],
      ['assets/tiles/spritesheet-tiles-default.png', 'assets/tiles/spritesheet-terrain-default.yaml', 'default-terrain', 'Terrain'],
      ['assets/tiles/spritesheet-tiles-default.png', 'assets/tiles/spritesheet-obstacles-default.yaml', 'default-obstacles', 'Obstacles'],
      ['assets/tiles/spritesheet-tiles-default.png', 'assets/tiles/spritesheet-goalposts-default.yaml', 'default-goals', 'Goals'],
      ['assets/tiles/spritesheet-tiles-default.png', 'assets/tiles/spritesheet-hud-default.yaml', 'default-hud', 'HUD'],
      ['assets/tiles/spritesheet-tiles-default.png', 'assets/tiles/spritesheet-stepables-default.yaml', 'default-stepables', 'Steppable Blocks'],
      ['assets/tiles/spritesheet-characters-default.png', 'assets/tiles/spritesheet-characters-default.yaml', 'default-characters', 'Characters', 128, 128],
      ['assets/tiles/spritesheet-backgrounds-default.png', 'assets/tiles/spritesheet-backgrounds-default.yaml', 'default-backgrounds', 'Backgrounds', 256, 256],
      ['assets/tiles/spritesheet-kenney-16x16.png', 'assets/tiles/spritesheet-kenney-16x16.yaml', 'kenney-16x16', 'Kenney 16x16 Sprites', 16, 16, 'kenney-16x16'],
      ['assets/tiles/kenney-16x16-addendum-1.png', 'assets/tiles/kenney-16x16-addendum-1.yaml', 'kenney-16x16-addendum-1', 'Kenney 16x16 Sprites · Addendum 1', 16, 16, 'kenney-16x16'],
      ['assets/tiles/spritesheet-kenney-16x16-addendum-chain.png', 'assets/tiles/spritesheet-kenney-16x16-addendum-chain.yaml', 'kenney-16x16-addendum-chain', 'Kenney 16x16 Sprites · Addendum Chain', 16, 16, 'kenney-16x16'],
      ['assets/tiles/spritesheet-kenney-16x16-addendum-chain-horizontal.png', 'assets/tiles/spritesheet-kenney-16x16-addendum-chain-horizontal.yaml', 'kenney-16x16-addendum-chain-horizontal', 'Kenney 16x16 Sprites · Addendum Chain Horizontal', 16, 16, 'kenney-16x16'],
      ['assets/tiles/spritesheet-left-right-bottom-addendum.png', 'assets/tiles/spritesheet-left-right-bottom-addendum.yaml', 'kenney-16x16-left-right-bottom-addendum', 'Kenney 16x16 · Left / Right / Bottom Addendum', 16, 16, 'kenney-16x16-left-right-bottom-addendum'],
      ['assets/tiles/spritesheet-liquids-anim-addendum.png', 'assets/tiles/spritesheet-liquids-anim-addendum.yaml', 'kenney-16x16-liquids-anim-addendum', 'Kenney 16x16 · Liquids (Animated)', 16, 16, 'kenney-16x16-liquids-anim-addendum'],
      ['assets/tiles/spritesheet-alt-liquid-anim-addendum.png', 'assets/tiles/spritesheet-alt-liquid-anim-addendum.yaml', 'kenney-16x16-alt-liquid-anim-addendum', 'Kenney 16x16 · Alt Liquids (Animated)', 16, 16, 'kenney-16x16-alt-liquid-anim-addendum'],
      ['assets/tiles/spritesheet-kenney-16x16-hud.png', 'assets/tiles/spritesheet-kenney-16x16-hud.yaml', 'kenney-16x16-hud', 'Kenney 16x16 HUD', 8, 8, 'kenney-16x16-hud'],
      ['assets/tiles/spritesheet-1bit-16x16.png', 'assets/tiles/spritesheet-1bit-16x16.yaml', '1bit-16x16', '1-Bit 16x16', 16, 16, '1bit-16x16'],
      ['assets/tiles/spritesheet-1bit-8x8.png', 'assets/tiles/spritesheet-1bit-8x8.yaml', '1bit-8x8', '1-Bit 8x8', 8, 8, '1bit-8x8'],
      ['assets/tiles/spritesheet-kenney-16x16-backgrounds-1.png', 'assets/tiles/spritesheet-kenney-16x16-backgrounds-1.yaml', 'kenney-16x16-backgrounds', 'Kenney 16x16 Backgrounds', 16, 16, 'kenney-16x16-backgrounds'],
      ['assets/tiles/Spritesheet_HandheldPlayer.png', 'assets/tiles/Spritesheet_HandheldPlayer.yaml', 'handheld-player', 'Handheld Player', 96, 96, 'handheld-player'],
      ['assets/tiles/Spritesheet-SimplifiedPlatformer.png', 'assets/tiles/spritesheet-SimplifiedPlatformer.yaml', 'simplified-platformer', 'Simplified Platformer', 64, 64, 'simplified-platformer'],
      ['assets/tiles/generic-platformer.png', 'assets/tiles/generic-platformer.yaml', 'generic-platformer', 'Generic Platformer', 32, 32, 'generic-platformer'],
      ['assets/tiles/Spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-1.png', 'assets/tiles/Spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-1.yaml', 'kenney-pixel-platformer-amigaish-1', 'Kenney Pixel Platformer · Amigaish 1', 16, 16, 'kenney-pixel-platformer-edits'],
      ['assets/tiles/spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-2.png', 'assets/tiles/spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-2.yaml', 'kenney-pixel-platformer-amigaish-2', 'Kenney Pixel Platformer · Amigaish 2', 16, 16, 'kenney-pixel-platformer-edits'],
      ['assets/tiles/spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-3.png', 'assets/tiles/spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-3.yaml', 'kenney-pixel-platformer-amigaish-3', 'Kenney Pixel Platformer · Amigaish 3', 16, 16, 'kenney-pixel-platformer-edits'],
      ['assets/tiles/spritesheet-Kenney-Pixel-Platformer-16.png', 'assets/tiles/spritesheet-Kenney-Pixel-Platformer-16.yaml', 'kenney-pixel-platformer-16', 'Kenney Pixel Platformer 16', 16, 16, 'kenney-pixel-platformer-16'],
      ['assets/tiles/spritesheet-Kenney-Pixel-Platformer-16x16-Amigaish.png', 'assets/tiles/spritesheet-Kenney-Pixel-Platformer-16x16-Amigaish.yaml', 'kenney-pixel-platformer-16-amigaish', 'Kenney Pixel Platformer 16 · Amigaish', 16, 16, 'kenney-pixel-platformer-16-edits'],
      ['assets/tiles/Amiga-16.png', 'assets/tiles/Amiga-16.yaml', 'kenney-pixel-platformer-16-amiga-16', 'Kenney Pixel Platformer 16 · Amiga-16', 16, 16, 'kenney-pixel-platformer-16-edits'],
      ['assets/tiles/Rebe16.png', 'assets/tiles/Rebe16.yaml', 'kenney-pixel-platformer-16-rebe16', 'Kenney Pixel Platformer 16 · Rebe16', 16, 16, 'kenney-pixel-platformer-16-edits'],
      ['assets/tiles/Blue-16.png', 'assets/tiles/Blue-16.yaml', 'kenney-pixel-platformer-16-blue-16', 'Kenney Pixel Platformer 16 · Blue-16', 16, 16, 'kenney-pixel-platformer-16-edits'],
      ['assets/tiles/kenney-pixel-platformer-blue16-addendum.png', 'assets/tiles/kenney-pixel-platformer-blue16-addendum.yaml', 'kenney-pixel-platformer-blue16-addendum', 'Kenney Pixel Platformer · Blue16 Addendum', 16, 16, 'kenney-pixel-platformer-16-edits'],
      ['assets/tiles/kenney-pixel-platformer-16-addendums.png', 'assets/tiles/kenney-pixel-platformer-16-addendums.yaml', 'kenney-pixel-platformer-16-addendums', 'Kenney Pixel Platformer 16 · Addendums', 16, 16, 'kenney-pixel-platformer-16'],
      ['assets/tiles/kenney-pixel-platformer-16-bubbles-addendum.png', 'assets/tiles/kenney-pixel-platformer-16-bubbles-addendum.yaml', 'kenney-pixel-platformer-16-bubbles-addendum', 'Kenney Pixel Platformer 16 · Bubbles Addendum', 8, 8, 'kenney-pixel-platformer-16'],
      ['assets/tiles/kenney-pixel-platformer-16-sludge-bubbles-addendum.png', 'assets/tiles/kenney-pixel-platformer-16-sludge-bubbles-addendum.yaml', 'kenney-pixel-platformer-16-sludge-bubbles-addendum', 'Kenney Pixel Platformer 16 · Sludge Bubbles Addendum', 8, 8, 'kenney-pixel-platformer-16'],
      ['assets/tiles/Kenney_Pixel_Platformer_Blocks_Crop_spritesheet.png', 'assets/tiles/Kenney_Pixel_Platformer_Blocks_Crop_spritesheet.yaml', 'kenney-pixel-platformer-blocks', 'Kenney Pixel Platformer Blocks', 16, 16, 'kenney-pixel-platformer-blocks'],
      ['assets/tiles/spritesheet_ScribblePlatformer.png', 'assets/tiles/spritesheet_ScribblePlatformer.yaml', 'scribble-platformer', 'Scribble Platformer', 64, 64, 'scribble-platformer'],
      // Keep the second Scribble sheet in the same category as the first.
      ['assets/tiles/Spritesheet_Scribble_part2.png', 'assets/tiles/Spritesheet_Scribble_part2.yaml', 'scribble-platformer-part2', 'Scribble Platformer · Part 2', 64, 64, 'scribble-platformer'],
      ['assets/tiles/spritesheet-mushroom-platforms-stalk-addendum-1.png', 'assets/tiles/spritesheet-mushroom-platforms-stalk-addendum-1.yaml', 'mushroom-platforms-stalk-addendum-1', 'Mushroom Platforms · Stalks', 32, 32, 'mushroom-platforms'],
      ['assets/tiles/spritesheet-mushroom-platform-thick-addendum-1.png', 'assets/tiles/spritesheet-mushroom-platform-thick-addendum-1.yaml', 'mushroom-platform-thick-addendum-1', 'Mushroom Platforms · Thick', 32, 32, 'mushroom-platforms'],
      ['assets/tiles/spritesheet_mapPack.png', 'assets/tiles/spritesheet_mapPack.yaml', 'default-overworld', 'Map Pack'],
      ['assets/tiles/spritesheet-stomper-player.png', 'assets/tiles/spritesheet-stomper-player.yaml', 'stomper-player', 'Stomper · Player', 32, 21, 'stomper-player'],
      ['assets/tiles/spritesheet-stomper-enemies.png', 'assets/tiles/spritesheet-stomper-enemies.yaml', 'stomper-enemies', 'Stomper · Enemies', 24, 24, 'stomper-enemies'],
      ['assets/tiles/spritesheet-stomper-terrain.png', 'assets/tiles/spritesheet-stomper-terrain.yaml', 'stomper-terrain', 'Stomper · Terrain', 16, 16, 'stomper-terrain'],
      ['assets/tiles/spritesheet-stomper-world.png', 'assets/tiles/spritesheet-stomper-world.yaml', 'stomper-world', 'Stomper · World', 64, 64, 'stomper-world'],
      ['assets/tiles/spritesheet-stomper-objects.png', 'assets/tiles/spritesheet-stomper-objects.yaml', 'stomper-objects', 'Stomper · Objects & Effects', 16, 16, 'stomper-objects'],
      ['assets/tiles/platformerstudio-terrain-no1.png', 'assets/tiles/platformerstudio-terrain-no1.yaml', 'platformerstudio-terrain-no1', 'PlatformerStudio Terrain · 1', 16, 16, 'platformerstudio-terrain'],
      ['assets/tiles/platformerstudio-terrain-no2.png', 'assets/tiles/platformerstudio-terrain-no2.yaml', 'platformerstudio-terrain-no2', 'PlatformerStudio Terrain · 2', 16, 16, 'platformerstudio-terrain'],
      ['assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-main-characters.png', 'assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-main-characters.yaml', 'pixel-frog-pixel-adventure-main-characters', 'Pixel Frog - Main Characters', 32, 32, 'pixel-frog-pixel-adventure'],
      ['assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-enemies.png', 'assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-enemies.yaml', 'pixel-frog-pixel-adventure-enemies', 'Pixel Frog - Enemies', 32, 32, 'pixel-frog-pixel-adventure'],
      ['assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-terrain.png', 'assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-terrain.yaml', 'pixel-frog-pixel-adventure-terrain', 'Pixel Frog - Terrain', 16, 16, 'pixel-frog-pixel-adventure'],
      ['assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-items.png', 'assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-items.yaml', 'pixel-frog-pixel-adventure-items', 'Pixel Frog - Items', 32, 32, 'pixel-frog-pixel-adventure'],
      ['assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-traps.png', 'assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-traps.yaml', 'pixel-frog-pixel-adventure-traps', 'Pixel Frog - Traps', 16, 16, 'pixel-frog-pixel-adventure'],
      ['assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-spikes.png', 'assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-spikes.yaml', 'pixel-frog-pixel-adventure-spikes', 'Pixel Frog - Spikes', 16, 16, 'pixel-frog-pixel-adventure'],
      ['assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-other.png', 'assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-other.yaml', 'pixel-frog-pixel-adventure-other', 'Pixel Frog - Other', 16, 16, 'pixel-frog-pixel-adventure'],
      ['assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-menu.png', 'assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-menu.yaml', 'pixel-frog-pixel-adventure-menu', 'Pixel Frog - Menu / UI', 19, 17, 'pixel-frog-pixel-adventure'],
      ['assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-backgrounds.png', 'assets/tiles/pixel-frog-pixel-adventure/pixel-frog-pixel-adventure-backgrounds.yaml', 'pixel-frog-pixel-adventure-backgrounds', 'Pixel Frog - Background Tiles', 64, 64, 'pixel-frog-pixel-adventure-backgrounds'],
      ['assets/tiles/spritesheet-kenney-16x16-amigaish-2-slime.png', 'assets/tiles/spritesheet-kenney-16x16-amigaish-2-slime.yaml', 'kenney-16x16-amigaish-2-slime', 'Kenney 16x16 Sprites · Amigaish 2 Slime', 16, 16, 'kenney-16x16'],
      ['assets/tiles/spritesheet-kenney-16x16-amigaish-slime.png', 'assets/tiles/spritesheet-kenney-16x16-amigaish-slime.yaml', 'kenney-16x16-amigaish-slime', 'Kenney 16x16 Sprites · Amigaish Slime', 16, 16, 'kenney-16x16'],
      ['assets/tiles/spritesheet-kenney-16x16-amigaish-b-slime.png', 'assets/tiles/spritesheet-kenney-16x16-amigaish-b-slime.yaml', 'kenney-16x16-amigaish-b-slime', 'Kenney 16x16 Sprites · Amigaish B Slime', 16, 16, 'kenney-16x16'],
      ['assets/tiles/spritesheet-kenney-16x16-amigaish-b2-slime.png', 'assets/tiles/spritesheet-kenney-16x16-amigaish-b2-slime.yaml', 'kenney-16x16-amigaish-b2-slime', 'Kenney 16x16 Sprites · Amigaish B2 Slime', 16, 16, 'kenney-16x16'],
      ['assets/tiles/spritesheet-kenney-16x16-amigaish-b2-tar.png', 'assets/tiles/spritesheet-kenney-16x16-amigaish-b2-tar.yaml', 'kenney-16x16-amigaish-b2-tar', 'Kenney 16x16 Sprites · Amigaish B2 Tar', 16, 16, 'kenney-16x16'],
      ['assets/tiles/spritesheet-kenney-16x16-amigaish-sandpit.png', 'assets/tiles/spritesheet-kenney-16x16-amigaish-sandpit.yaml', 'kenney-16x16-amigaish-sandpit', 'Kenney 16x16 Sprites · Amigaish Sandpit', 16, 16, 'kenney-16x16'],
      ['assets/tiles/spritesheet-rocky-roads-bubble-particle-anim.png', 'assets/tiles/spritesheet-rocky-roads-bubble-particle-anim.yaml', 'rocky-roads-bubble-particle-anim', 'Rocky Roads · Bubble Particle Anim', 5, 5, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-lava.png', 'assets/tiles/spritesheet-rocky-roads-lava.yaml', 'rocky-roads-lava', 'Rocky Roads · Lava', 24, 48, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-dust-b.png', 'assets/tiles/spritesheet-rocky-roads-dust-b.yaml', 'rocky-roads-dust-b', 'Rocky Roads · Dust B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-dust-b-sand.png', 'assets/tiles/spritesheet-rocky-roads-dust-b-sand.yaml', 'rocky-roads-dust-b-sand', 'Rocky Roads · Dust B Sand', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-dust-b-dark-blue.png', 'assets/tiles/spritesheet-rocky-roads-dust-b-dark-blue.yaml', 'rocky-roads-dust-b-dark-blue', 'Rocky Roads · Dust B Dark Blue', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-dust-b-dark-blue-b.png', 'assets/tiles/spritesheet-rocky-roads-dust-b-dark-blue-b.yaml', 'rocky-roads-dust-b-dark-blue-b', 'Rocky Roads · Dust B Dark Blue B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-walk-dust.png', 'assets/tiles/spritesheet-rocky-roads-walk-dust.yaml', 'rocky-roads-walk-dust', 'Rocky Roads · Walk Dust', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-hit.png', 'assets/tiles/spritesheet-rocky-roads-hit.yaml', 'rocky-roads-hit', 'Rocky Roads · Hit', 48, 48, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-green-slime-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-green-slime-amigaish.yaml', 'rocky-roads-green-slime-amigaish', 'Rocky Roads · Green Slime Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-green-slime-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-green-slime-amigaish-b.yaml', 'rocky-roads-green-slime-amigaish-b', 'Rocky Roads · Green Slime Amigaish B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-tar-slime-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-tar-slime-amigaish.yaml', 'rocky-roads-tar-slime-amigaish', 'Rocky Roads · Tar Slime Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-amigaish.yaml', 'rocky-roads-spike-sherpa-slime-amigaish', 'Rocky Roads · Spike Sherpa Slime Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-amigaish-2.png', 'assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-amigaish-2.yaml', 'rocky-roads-spike-sherpa-slime-amigaish-2', 'Rocky Roads · Spike Sherpa Slime Amigaish 2', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-amigaish-b.yaml', 'rocky-roads-spike-sherpa-slime-amigaish-b', 'Rocky Roads · Spike Sherpa Slime Amigaish B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-amigaish-b-sandy.png', 'assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-amigaish-b-sandy.yaml', 'rocky-roads-spike-sherpa-slime-amigaish-b-sandy', 'Rocky Roads · Spike Sherpa Slime Amigaish B Sandy', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-amigaish-b-yellow.png', 'assets/tiles/spritesheet-rocky-roads-spike-sherpa-slime-amigaish-b-yellow.yaml', 'rocky-roads-spike-sherpa-slime-amigaish-b-yellow', 'Rocky Roads · Spike Sherpa Slime Amigaish B Yellow', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-fire-slime-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-fire-slime-amigaish.yaml', 'rocky-roads-fire-slime-amigaish', 'Rocky Roads · Fire Slime Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-fire-slime-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-fire-slime-amigaish-b.yaml', 'rocky-roads-fire-slime-amigaish-b', 'Rocky Roads · Fire Slime Amigaish B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-ice-slime-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-ice-slime-amigaish.yaml', 'rocky-roads-ice-slime-amigaish', 'Rocky Roads · Ice Slime Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-ice-slime-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-ice-slime-amigaish-b.yaml', 'rocky-roads-ice-slime-amigaish-b', 'Rocky Roads · Ice Slime Amigaish B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-water-slime-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-water-slime-amigaish.yaml', 'rocky-roads-water-slime-amigaish', 'Rocky Roads · Water Slime Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-gold-coin-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-gold-coin-amigaish.yaml', 'rocky-roads-gold-coin-amigaish', 'Rocky Roads · Gold Coin Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-gold-coin-amigaish-2.png', 'assets/tiles/spritesheet-rocky-roads-gold-coin-amigaish-2.yaml', 'rocky-roads-gold-coin-amigaish-2', 'Rocky Roads · Gold Coin Amigaish 2', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-silver-coin-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-silver-coin-amigaish.yaml', 'rocky-roads-silver-coin-amigaish', 'Rocky Roads · Silver Coin Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-silver-coin-amigaish-2.png', 'assets/tiles/spritesheet-rocky-roads-silver-coin-amigaish-2.yaml', 'rocky-roads-silver-coin-amigaish-2', 'Rocky Roads · Silver Coin Amigaish 2', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-silver-coin-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-silver-coin-amigaish-b.yaml', 'rocky-roads-silver-coin-amigaish-b', 'Rocky Roads · Silver Coin Amigaish B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-silver-coin-amigaish-b2.png', 'assets/tiles/spritesheet-rocky-roads-silver-coin-amigaish-b2.yaml', 'rocky-roads-silver-coin-amigaish-b2', 'Rocky Roads · Silver Coin Amigaish B2', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-water.png', 'assets/tiles/spritesheet-rocky-roads-water.yaml', 'rocky-roads-water', 'Rocky Roads · Water', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-clouds.png', 'assets/tiles/spritesheet-rocky-roads-clouds.yaml', 'rocky-roads-clouds', 'Rocky Roads · Clouds', 64, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-shine.png', 'assets/tiles/spritesheet-rocky-roads-shine.yaml', 'rocky-roads-shine', 'Rocky Roads · Shine', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-sun.png', 'assets/tiles/spritesheet-rocky-roads-sun.yaml', 'rocky-roads-sun', 'Rocky Roads · Sun', 32, 32, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-splash-b.png', 'assets/tiles/spritesheet-rocky-roads-splash-b.yaml', 'rocky-roads-splash-b', 'Rocky Roads · Splash B', 48, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-hud-heart.png', 'assets/tiles/spritesheet-rocky-roads-hud-heart.yaml', 'rocky-roads-hud-heart', 'Rocky Roads · HUD Heart', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-hud-heart-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-hud-heart-amigaish-b.yaml', 'rocky-roads-hud-heart-amigaish-b', 'Rocky Roads · HUD Heart Amigaish B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-hud-heart-amigaish-2.png', 'assets/tiles/spritesheet-rocky-roads-hud-heart-amigaish-2.yaml', 'rocky-roads-hud-heart-amigaish-2', 'Rocky Roads · HUD Heart Amigaish 2', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-heart-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-heart-amigaish.yaml', 'rocky-roads-heart-amigaish', 'Rocky Roads · Heart Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-heart-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-heart-amigaish-b.yaml', 'rocky-roads-heart-amigaish-b', 'Rocky Roads · Heart Amigaish B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-shine-b.png', 'assets/tiles/spritesheet-rocky-roads-shine-b.yaml', 'rocky-roads-shine-b', 'Rocky Roads · Shine B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-shine-2-b.png', 'assets/tiles/spritesheet-rocky-roads-shine-2-b.yaml', 'rocky-roads-shine-2-b', 'Rocky Roads · Shine 2 B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-shine-3-b.png', 'assets/tiles/spritesheet-rocky-roads-shine-3-b.yaml', 'rocky-roads-shine-3-b', 'Rocky Roads · Shine 3 B', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-sun-b.png', 'assets/tiles/spritesheet-rocky-roads-sun-b.yaml', 'rocky-roads-sun-b', 'Rocky Roads · Sun B', 32, 32, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-hit-b.png', 'assets/tiles/spritesheet-rocky-roads-hit-b.yaml', 'rocky-roads-hit-b', 'Rocky Roads · Hit B', 48, 48, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-lava-b.png', 'assets/tiles/spritesheet-rocky-roads-lava-b.yaml', 'rocky-roads-lava-b', 'Rocky Roads · Lava B', 24, 48, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-lava-b2.png', 'assets/tiles/spritesheet-rocky-roads-lava-b2.yaml', 'rocky-roads-lava-b2', 'Rocky Roads · Lava B2', 24, 48, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-props.png', 'assets/tiles/spritesheet-rocky-roads-props.yaml', 'rocky-roads-props', 'Rocky Roads · Props', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-big-flame-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-big-flame-amigaish.yaml', 'rocky-roads-big-flame-amigaish', 'Rocky Roads · Big Flame Amigaish', 23, 28, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bird-amigaish-yellow-anim.png', 'assets/tiles/spritesheet-rocky-roads-bird-amigaish-yellow-anim.yaml', 'rocky-roads-bird-amigaish-yellow-anim', 'Rocky Roads · Bird Amigaish Yellow Anim', 22, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bird-amigaish-blue-anim.png', 'assets/tiles/spritesheet-rocky-roads-bird-amigaish-blue-anim.yaml', 'rocky-roads-bird-amigaish-blue-anim', 'Rocky Roads · Bird Amigaish Blue Anim', 22, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bird-amigaish-greyish-anim.png', 'assets/tiles/spritesheet-rocky-roads-bird-amigaish-greyish-anim.yaml', 'rocky-roads-bird-amigaish-greyish-anim', 'Rocky Roads · Bird Amigaish Greyish Anim', 22, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bird-amigaish-brown-anim.png', 'assets/tiles/spritesheet-rocky-roads-bird-amigaish-brown-anim.yaml', 'rocky-roads-bird-amigaish-brown-anim', 'Rocky Roads · Bird Amigaish Brown Anim', 22, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bird-amigaish-purple-anim.png', 'assets/tiles/spritesheet-rocky-roads-bird-amigaish-purple-anim.yaml', 'rocky-roads-bird-amigaish-purple-anim', 'Rocky Roads · Bird Amigaish Purple Anim', 22, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bird-amigaish-red-anim.png', 'assets/tiles/spritesheet-rocky-roads-bird-amigaish-red-anim.yaml', 'rocky-roads-bird-amigaish-red-anim', 'Rocky Roads · Bird Amigaish Red Anim', 22, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bird-amigaish-green-anim.png', 'assets/tiles/spritesheet-rocky-roads-bird-amigaish-green-anim.yaml', 'rocky-roads-bird-amigaish-green-anim', 'Rocky Roads · Bird Amigaish Green Anim', 22, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bird-amigaish-greyish-1-anim.png', 'assets/tiles/spritesheet-rocky-roads-bird-amigaish-greyish-1-anim.yaml', 'rocky-roads-bird-amigaish-greyish-1-anim', 'Rocky Roads · Bird Amigaish Greyish 1 Anim', 22, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-tornado-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-tornado-amigaish.yaml', 'rocky-roads-tornado-amigaish', 'Rocky Roads · Tornado Amigaish', 48, 48, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-tornado-amigaish-2.png', 'assets/tiles/spritesheet-rocky-roads-tornado-amigaish-2.yaml', 'rocky-roads-tornado-amigaish-2', 'Rocky Roads · Tornado Amigaish 2', 48, 48, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-tornado-amigaish-b2.png', 'assets/tiles/spritesheet-rocky-roads-tornado-amigaish-b2.yaml', 'rocky-roads-tornado-amigaish-b2', 'Rocky Roads · Tornado Amigaish B2', 48, 48, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-lightning-amigaish-anim.png', 'assets/tiles/spritesheet-rocky-roads-lightning-amigaish-anim.yaml', 'rocky-roads-lightning-amigaish-anim', 'Rocky Roads · Lightning Amigaish Anim', 32, 32, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-sand-tornado-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-sand-tornado-amigaish.yaml', 'rocky-roads-sand-tornado-amigaish', 'Rocky Roads · Sand Tornado Amigaish', 48, 48, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-sand-tornado-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-sand-tornado-amigaish-b.yaml', 'rocky-roads-sand-tornado-amigaish-b', 'Rocky Roads · Sand Tornado Amigaish B', 48, 48, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-flame-amigaish-anim.png', 'assets/tiles/spritesheet-rocky-roads-flame-amigaish-anim.yaml', 'rocky-roads-flame-amigaish-anim', 'Rocky Roads · Flame Amigaish Anim', 16, 16, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-frog-green-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-frog-green-amigaish.yaml', 'rocky-roads-frog-green-amigaish', 'Rocky Roads · Frog Green Amigaish', 29, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-frog-orange-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-frog-orange-amigaish.yaml', 'rocky-roads-frog-orange-amigaish', 'Rocky Roads · Frog Orange Amigaish', 29, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-frog-red-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-frog-red-amigaish.yaml', 'rocky-roads-frog-red-amigaish', 'Rocky Roads · Frog Red Amigaish', 29, 20, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bat-brown-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-bat-brown-amigaish-b.yaml', 'rocky-roads-bat-brown-amigaish-b', 'Rocky Roads · Bat Brown Amigaish B', 24, 18, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bat-purple-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-bat-purple-amigaish-b.yaml', 'rocky-roads-bat-purple-amigaish-b', 'Rocky Roads · Bat Purple Amigaish B', 24, 18, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bat-maroon-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-bat-maroon-amigaish.yaml', 'rocky-roads-bat-maroon-amigaish', 'Rocky Roads · Bat Maroon Amigaish', 24, 18, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-bat-greyish-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-bat-greyish-amigaish-b.yaml', 'rocky-roads-bat-greyish-amigaish-b', 'Rocky Roads · Bat Greyish Amigaish B', 24, 18, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-saw-amigaish-anim.png', 'assets/tiles/spritesheet-rocky-roads-saw-amigaish-anim.yaml', 'rocky-roads-saw-amigaish-anim', 'Rocky Roads · Saw Amigaish Anim', 34, 34, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-saw-amigaish-b-anim.png', 'assets/tiles/spritesheet-rocky-roads-saw-amigaish-b-anim.yaml', 'rocky-roads-saw-amigaish-b-anim', 'Rocky Roads · Saw Amigaish B Anim', 34, 34, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-quicksand-amigaish-anim.png', 'assets/tiles/spritesheet-rocky-roads-quicksand-amigaish-anim.yaml', 'rocky-roads-quicksand-amigaish-anim', 'Rocky Roads · Quicksand Amigaish Anim', 32, 32, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-quicksand-amigaish-b-anim.png', 'assets/tiles/spritesheet-rocky-roads-quicksand-amigaish-b-anim.yaml', 'rocky-roads-quicksand-amigaish-b-anim', 'Rocky Roads · Quicksand Amigaish B Anim', 32, 32, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-fireball-amigaish-anim.png', 'assets/tiles/spritesheet-rocky-roads-fireball-amigaish-anim.yaml', 'rocky-roads-fireball-amigaish-anim', 'Rocky Roads · Fireball Amigaish Anim', 14, 10, 'rocky-roads-asset-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-grassland.png', 'assets/tiles/spritesheet-rocky-roads-grassland.yaml', 'rocky-roads-terrain-grassland', 'Rocky Roads · Terrain Grassland', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-grassland-b.png', 'assets/tiles/spritesheet-rocky-roads-grassland-b.yaml', 'rocky-roads-terrain-grassland-b', 'Rocky Roads · Terrain Grassland B', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-underwater.png', 'assets/tiles/spritesheet-rocky-roads-underwater.yaml', 'rocky-roads-terrain-underwater', 'Rocky Roads · Terrain Underwater', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-underwater-b.png', 'assets/tiles/spritesheet-rocky-roads-underwater-b.yaml', 'rocky-roads-terrain-underwater-b', 'Rocky Roads · Terrain Underwater B', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-flipx.yaml', 'rocky-roads-terrain-grassland-flipx', 'Rocky Roads · Terrain Grassland Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-flipy.yaml', 'rocky-roads-terrain-grassland-flipy', 'Rocky Roads · Terrain Grassland Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-flipxy.yaml', 'rocky-roads-terrain-grassland-flipxy', 'Rocky Roads · Terrain Grassland Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-rot90.yaml', 'rocky-roads-terrain-grassland-rot90', 'Rocky Roads · Terrain Grassland Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-rot270.yaml', 'rocky-roads-terrain-grassland-rot270', 'Rocky Roads · Terrain Grassland Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-flipx-rot90.yaml', 'rocky-roads-terrain-grassland-flipx-rot90', 'Rocky Roads · Terrain Grassland Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-flipx-rot270.yaml', 'rocky-roads-terrain-grassland-flipx-rot270', 'Rocky Roads · Terrain Grassland Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-flipx.yaml', 'rocky-roads-terrain-grassland-b-flipx', 'Rocky Roads · Terrain Grassland B Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-flipy.yaml', 'rocky-roads-terrain-grassland-b-flipy', 'Rocky Roads · Terrain Grassland B Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-flipxy.yaml', 'rocky-roads-terrain-grassland-b-flipxy', 'Rocky Roads · Terrain Grassland B Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-rot90.yaml', 'rocky-roads-terrain-grassland-b-rot90', 'Rocky Roads · Terrain Grassland B Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-rot270.yaml', 'rocky-roads-terrain-grassland-b-rot270', 'Rocky Roads · Terrain Grassland B Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-flipx-rot90.yaml', 'rocky-roads-terrain-grassland-b-flipx-rot90', 'Rocky Roads · Terrain Grassland B Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-grassland-b-flipx-rot270.yaml', 'rocky-roads-terrain-grassland-b-flipx-rot270', 'Rocky Roads · Terrain Grassland B Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-flipx.yaml', 'rocky-roads-terrain-underwater-flipx', 'Rocky Roads · Terrain Underwater Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-flipy.yaml', 'rocky-roads-terrain-underwater-flipy', 'Rocky Roads · Terrain Underwater Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-flipxy.yaml', 'rocky-roads-terrain-underwater-flipxy', 'Rocky Roads · Terrain Underwater Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-rot90.yaml', 'rocky-roads-terrain-underwater-rot90', 'Rocky Roads · Terrain Underwater Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-rot270.yaml', 'rocky-roads-terrain-underwater-rot270', 'Rocky Roads · Terrain Underwater Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-flipx-rot90.yaml', 'rocky-roads-terrain-underwater-flipx-rot90', 'Rocky Roads · Terrain Underwater Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-flipx-rot270.yaml', 'rocky-roads-terrain-underwater-flipx-rot270', 'Rocky Roads · Terrain Underwater Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-flipx.yaml', 'rocky-roads-terrain-underwater-b-flipx', 'Rocky Roads · Terrain Underwater B Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-flipy.yaml', 'rocky-roads-terrain-underwater-b-flipy', 'Rocky Roads · Terrain Underwater B Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-flipxy.yaml', 'rocky-roads-terrain-underwater-b-flipxy', 'Rocky Roads · Terrain Underwater B Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-rot90.yaml', 'rocky-roads-terrain-underwater-b-rot90', 'Rocky Roads · Terrain Underwater B Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-rot270.yaml', 'rocky-roads-terrain-underwater-b-rot270', 'Rocky Roads · Terrain Underwater B Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-flipx-rot90.yaml', 'rocky-roads-terrain-underwater-b-flipx-rot90', 'Rocky Roads · Terrain Underwater B Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-underwater-b-flipx-rot270.yaml', 'rocky-roads-terrain-underwater-b-flipx-rot270', 'Rocky Roads · Terrain Underwater B Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert.yaml', 'rocky-roads-terrain-desert', 'Rocky Roads · Terrain Desert', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b.yaml', 'rocky-roads-terrain-desert-b', 'Rocky Roads · Terrain Desert B', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b2.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b2.yaml', 'rocky-roads-terrain-desert-b2', 'Rocky Roads · Terrain Desert B2', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b.yaml', 'rocky-roads-terrain-dirt-b', 'Rocky Roads · Terrain Dirt B', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2.yaml', 'rocky-roads-terrain-dirt-b2', 'Rocky Roads · Terrain Dirt B2', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava.yaml', 'rocky-roads-terrain-lava', 'Rocky Roads · Terrain Lava', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b.yaml', 'rocky-roads-terrain-lava-b', 'Rocky Roads · Terrain Lava B', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b2.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b2.yaml', 'rocky-roads-terrain-lava-b2', 'Rocky Roads · Terrain Lava B2', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b3.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b3.yaml', 'rocky-roads-terrain-lava-b3', 'Rocky Roads · Terrain Lava B3', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b4.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b4.yaml', 'rocky-roads-terrain-lava-b4', 'Rocky Roads · Terrain Lava B4', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b.yaml', 'rocky-roads-terrain-snow-b', 'Rocky Roads · Terrain Snow B', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b2.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b2.yaml', 'rocky-roads-terrain-snow-b2', 'Rocky Roads · Terrain Snow B2', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-flipx.yaml', 'rocky-roads-terrain-desert-flipx', 'Rocky Roads · Terrain Desert Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-flipy.yaml', 'rocky-roads-terrain-desert-flipy', 'Rocky Roads · Terrain Desert Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-flipxy.yaml', 'rocky-roads-terrain-desert-flipxy', 'Rocky Roads · Terrain Desert Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-rot90.yaml', 'rocky-roads-terrain-desert-rot90', 'Rocky Roads · Terrain Desert Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-rot270.yaml', 'rocky-roads-terrain-desert-rot270', 'Rocky Roads · Terrain Desert Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-flipx-rot90.yaml', 'rocky-roads-terrain-desert-flipx-rot90', 'Rocky Roads · Terrain Desert Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-flipx-rot270.yaml', 'rocky-roads-terrain-desert-flipx-rot270', 'Rocky Roads · Terrain Desert Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b-flipx.yaml', 'rocky-roads-terrain-desert-b-flipx', 'Rocky Roads · Terrain Desert B Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b-flipy.yaml', 'rocky-roads-terrain-desert-b-flipy', 'Rocky Roads · Terrain Desert B Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b-flipxy.yaml', 'rocky-roads-terrain-desert-b-flipxy', 'Rocky Roads · Terrain Desert B Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b-rot90.yaml', 'rocky-roads-terrain-desert-b-rot90', 'Rocky Roads · Terrain Desert B Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b-rot270.yaml', 'rocky-roads-terrain-desert-b-rot270', 'Rocky Roads · Terrain Desert B Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b-flipx-rot90.yaml', 'rocky-roads-terrain-desert-b-flipx-rot90', 'Rocky Roads · Terrain Desert B Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b-flipx-rot270.yaml', 'rocky-roads-terrain-desert-b-flipx-rot270', 'Rocky Roads · Terrain Desert B Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-flipx.yaml', 'rocky-roads-terrain-desert-b2-flipx', 'Rocky Roads · Terrain Desert B2 Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-flipy.yaml', 'rocky-roads-terrain-desert-b2-flipy', 'Rocky Roads · Terrain Desert B2 Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-flipxy.yaml', 'rocky-roads-terrain-desert-b2-flipxy', 'Rocky Roads · Terrain Desert B2 Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-rot90.yaml', 'rocky-roads-terrain-desert-b2-rot90', 'Rocky Roads · Terrain Desert B2 Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-rot270.yaml', 'rocky-roads-terrain-desert-b2-rot270', 'Rocky Roads · Terrain Desert B2 Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-flipx-rot90.yaml', 'rocky-roads-terrain-desert-b2-flipx-rot90', 'Rocky Roads · Terrain Desert B2 Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-desert-b2-flipx-rot270.yaml', 'rocky-roads-terrain-desert-b2-flipx-rot270', 'Rocky Roads · Terrain Desert B2 Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-flipx.yaml', 'rocky-roads-terrain-dirt-b-flipx', 'Rocky Roads · Terrain Dirt B Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-flipy.yaml', 'rocky-roads-terrain-dirt-b-flipy', 'Rocky Roads · Terrain Dirt B Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-flipxy.yaml', 'rocky-roads-terrain-dirt-b-flipxy', 'Rocky Roads · Terrain Dirt B Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-rot90.yaml', 'rocky-roads-terrain-dirt-b-rot90', 'Rocky Roads · Terrain Dirt B Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-rot270.yaml', 'rocky-roads-terrain-dirt-b-rot270', 'Rocky Roads · Terrain Dirt B Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-flipx-rot90.yaml', 'rocky-roads-terrain-dirt-b-flipx-rot90', 'Rocky Roads · Terrain Dirt B Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b-flipx-rot270.yaml', 'rocky-roads-terrain-dirt-b-flipx-rot270', 'Rocky Roads · Terrain Dirt B Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-flipx.yaml', 'rocky-roads-terrain-dirt-b2-flipx', 'Rocky Roads · Terrain Dirt B2 Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-flipy.yaml', 'rocky-roads-terrain-dirt-b2-flipy', 'Rocky Roads · Terrain Dirt B2 Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-flipxy.yaml', 'rocky-roads-terrain-dirt-b2-flipxy', 'Rocky Roads · Terrain Dirt B2 Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-rot90.yaml', 'rocky-roads-terrain-dirt-b2-rot90', 'Rocky Roads · Terrain Dirt B2 Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-rot270.yaml', 'rocky-roads-terrain-dirt-b2-rot270', 'Rocky Roads · Terrain Dirt B2 Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-flipx-rot90.yaml', 'rocky-roads-terrain-dirt-b2-flipx-rot90', 'Rocky Roads · Terrain Dirt B2 Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-dirt-b2-flipx-rot270.yaml', 'rocky-roads-terrain-dirt-b2-flipx-rot270', 'Rocky Roads · Terrain Dirt B2 Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-flipx.yaml', 'rocky-roads-terrain-lava-flipx', 'Rocky Roads · Terrain Lava Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-flipy.yaml', 'rocky-roads-terrain-lava-flipy', 'Rocky Roads · Terrain Lava Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-flipxy.yaml', 'rocky-roads-terrain-lava-flipxy', 'Rocky Roads · Terrain Lava Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-rot90.yaml', 'rocky-roads-terrain-lava-rot90', 'Rocky Roads · Terrain Lava Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-rot270.yaml', 'rocky-roads-terrain-lava-rot270', 'Rocky Roads · Terrain Lava Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-flipx-rot90.yaml', 'rocky-roads-terrain-lava-flipx-rot90', 'Rocky Roads · Terrain Lava Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-flipx-rot270.yaml', 'rocky-roads-terrain-lava-flipx-rot270', 'Rocky Roads · Terrain Lava Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b-flipx.yaml', 'rocky-roads-terrain-lava-b-flipx', 'Rocky Roads · Terrain Lava B Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b-flipy.yaml', 'rocky-roads-terrain-lava-b-flipy', 'Rocky Roads · Terrain Lava B Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b-flipxy.yaml', 'rocky-roads-terrain-lava-b-flipxy', 'Rocky Roads · Terrain Lava B Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b-rot90.yaml', 'rocky-roads-terrain-lava-b-rot90', 'Rocky Roads · Terrain Lava B Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b-rot270.yaml', 'rocky-roads-terrain-lava-b-rot270', 'Rocky Roads · Terrain Lava B Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b-flipx-rot90.yaml', 'rocky-roads-terrain-lava-b-flipx-rot90', 'Rocky Roads · Terrain Lava B Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b-flipx-rot270.yaml', 'rocky-roads-terrain-lava-b-flipx-rot270', 'Rocky Roads · Terrain Lava B Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-flipx.yaml', 'rocky-roads-terrain-lava-b2-flipx', 'Rocky Roads · Terrain Lava B2 Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-flipy.yaml', 'rocky-roads-terrain-lava-b2-flipy', 'Rocky Roads · Terrain Lava B2 Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-flipxy.yaml', 'rocky-roads-terrain-lava-b2-flipxy', 'Rocky Roads · Terrain Lava B2 Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-rot90.yaml', 'rocky-roads-terrain-lava-b2-rot90', 'Rocky Roads · Terrain Lava B2 Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-rot270.yaml', 'rocky-roads-terrain-lava-b2-rot270', 'Rocky Roads · Terrain Lava B2 Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-flipx-rot90.yaml', 'rocky-roads-terrain-lava-b2-flipx-rot90', 'Rocky Roads · Terrain Lava B2 Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b2-flipx-rot270.yaml', 'rocky-roads-terrain-lava-b2-flipx-rot270', 'Rocky Roads · Terrain Lava B2 Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-flipx.yaml', 'rocky-roads-terrain-lava-b3-flipx', 'Rocky Roads · Terrain Lava B3 Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-flipy.yaml', 'rocky-roads-terrain-lava-b3-flipy', 'Rocky Roads · Terrain Lava B3 Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-flipxy.yaml', 'rocky-roads-terrain-lava-b3-flipxy', 'Rocky Roads · Terrain Lava B3 Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-rot90.yaml', 'rocky-roads-terrain-lava-b3-rot90', 'Rocky Roads · Terrain Lava B3 Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-rot270.yaml', 'rocky-roads-terrain-lava-b3-rot270', 'Rocky Roads · Terrain Lava B3 Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-flipx-rot90.yaml', 'rocky-roads-terrain-lava-b3-flipx-rot90', 'Rocky Roads · Terrain Lava B3 Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b3-flipx-rot270.yaml', 'rocky-roads-terrain-lava-b3-flipx-rot270', 'Rocky Roads · Terrain Lava B3 Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-flipx.yaml', 'rocky-roads-terrain-lava-b4-flipx', 'Rocky Roads · Terrain Lava B4 Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-flipy.yaml', 'rocky-roads-terrain-lava-b4-flipy', 'Rocky Roads · Terrain Lava B4 Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-flipxy.yaml', 'rocky-roads-terrain-lava-b4-flipxy', 'Rocky Roads · Terrain Lava B4 Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-rot90.yaml', 'rocky-roads-terrain-lava-b4-rot90', 'Rocky Roads · Terrain Lava B4 Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-rot270.yaml', 'rocky-roads-terrain-lava-b4-rot270', 'Rocky Roads · Terrain Lava B4 Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-flipx-rot90.yaml', 'rocky-roads-terrain-lava-b4-flipx-rot90', 'Rocky Roads · Terrain Lava B4 Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-lava-b4-flipx-rot270.yaml', 'rocky-roads-terrain-lava-b4-flipx-rot270', 'Rocky Roads · Terrain Lava B4 Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b-flipx.yaml', 'rocky-roads-terrain-snow-b-flipx', 'Rocky Roads · Terrain Snow B Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b-flipy.yaml', 'rocky-roads-terrain-snow-b-flipy', 'Rocky Roads · Terrain Snow B Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b-flipxy.yaml', 'rocky-roads-terrain-snow-b-flipxy', 'Rocky Roads · Terrain Snow B Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b-rot90.yaml', 'rocky-roads-terrain-snow-b-rot90', 'Rocky Roads · Terrain Snow B Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b-rot270.yaml', 'rocky-roads-terrain-snow-b-rot270', 'Rocky Roads · Terrain Snow B Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b-flipx-rot90.yaml', 'rocky-roads-terrain-snow-b-flipx-rot90', 'Rocky Roads · Terrain Snow B Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b-flipx-rot270.yaml', 'rocky-roads-terrain-snow-b-flipx-rot270', 'Rocky Roads · Terrain Snow B Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-flipx.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-flipx.yaml', 'rocky-roads-terrain-snow-b2-flipx', 'Rocky Roads · Terrain Snow B2 Flip X', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-flipy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-flipy.yaml', 'rocky-roads-terrain-snow-b2-flipy', 'Rocky Roads · Terrain Snow B2 Flip Y', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-flipxy.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-flipxy.yaml', 'rocky-roads-terrain-snow-b2-flipxy', 'Rocky Roads · Terrain Snow B2 Flip XY', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-rot90.yaml', 'rocky-roads-terrain-snow-b2-rot90', 'Rocky Roads · Terrain Snow B2 Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-rot270.yaml', 'rocky-roads-terrain-snow-b2-rot270', 'Rocky Roads · Terrain Snow B2 Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-flipx-rot90.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-flipx-rot90.yaml', 'rocky-roads-terrain-snow-b2-flipx-rot90', 'Rocky Roads · Terrain Snow B2 Flip X Rot 90', 16, 16, 'rocky-roads-terrain-addendums'],
      ['assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-flipx-rot270.png', 'assets/tiles/spritesheet-rocky-roads-terrain-snow-b2-flipx-rot270.yaml', 'rocky-roads-terrain-snow-b2-flipx-rot270', 'Rocky Roads · Terrain Snow B2 Flip X Rot 270', 16, 16, 'rocky-roads-terrain-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-clouds-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-bg-clouds-amigaish.yaml', 'rocky-roads-bg-clouds-amigaish', 'Rocky Roads · BG Clouds Amigaish', 256, 128, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-desert-sky-1-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-bg-desert-sky-1-amigaish.yaml', 'rocky-roads-bg-desert-sky-1-amigaish', 'Rocky Roads · BG Desert Sky 1 Amigaish', 256, 128, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-desert-sky-2-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-bg-desert-sky-2-amigaish.yaml', 'rocky-roads-bg-desert-sky-2-amigaish', 'Rocky Roads · BG Desert Sky 2 Amigaish', 256, 128, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-desert-sky-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-bg-desert-sky-amigaish-b.yaml', 'rocky-roads-bg-desert-sky-amigaish-b', 'Rocky Roads · BG Desert Sky Amigaish B', 256, 128, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-mountains-2-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-bg-mountains-2-amigaish.yaml', 'rocky-roads-bg-mountains-2-amigaish', 'Rocky Roads · BG Mountains 2 Amigaish', 256, 128, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-mountains-2-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-bg-mountains-2-amigaish-b.yaml', 'rocky-roads-bg-mountains-2-amigaish-b', 'Rocky Roads · BG Mountains 2 Amigaish B', 256, 128, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-mountains-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-bg-mountains-amigaish.yaml', 'rocky-roads-bg-mountains-amigaish', 'Rocky Roads · BG Mountains Amigaish', 256, 128, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-mountains-amigaish-2.png', 'assets/tiles/spritesheet-rocky-roads-bg-mountains-amigaish-2.yaml', 'rocky-roads-bg-mountains-amigaish-2', 'Rocky Roads · BG Mountains Amigaish 2', 256, 128, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-mountains-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-bg-mountains-amigaish-b.yaml', 'rocky-roads-bg-mountains-amigaish-b', 'Rocky Roads · BG Mountains Amigaish B', 256, 128, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-trees-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-bg-trees-amigaish.yaml', 'rocky-roads-bg-trees-amigaish', 'Rocky Roads · BG Trees Amigaish', 256, 128, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-swatch-mountain-blue.png', 'assets/tiles/spritesheet-rocky-roads-bg-swatch-mountain-blue.yaml', 'rocky-roads-bg-swatch-mountain-blue', 'Rocky Roads · BG Swatch Mountain Blue', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-swatch-sunset-yellow.png', 'assets/tiles/spritesheet-rocky-roads-bg-swatch-sunset-yellow.yaml', 'rocky-roads-bg-swatch-sunset-yellow', 'Rocky Roads · BG Swatch Sunset Yellow', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-swatch-cloud-violet.png', 'assets/tiles/spritesheet-rocky-roads-bg-swatch-cloud-violet.yaml', 'rocky-roads-bg-swatch-cloud-violet', 'Rocky Roads · BG Swatch Cloud Violet', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-swatch-mountain-maroon.png', 'assets/tiles/spritesheet-rocky-roads-bg-swatch-mountain-maroon.yaml', 'rocky-roads-bg-swatch-mountain-maroon', 'Rocky Roads · BG Swatch Mountain Maroon', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-swatch-dark-mountain-blue.png', 'assets/tiles/spritesheet-rocky-roads-bg-swatch-dark-mountain-blue.yaml', 'rocky-roads-bg-swatch-dark-mountain-blue', 'Rocky Roads · BG Swatch Dark Mountain Blue', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-swatch-sunset-citrus.png', 'assets/tiles/spritesheet-rocky-roads-bg-swatch-sunset-citrus.yaml', 'rocky-roads-bg-swatch-sunset-citrus', 'Rocky Roads · BG Swatch Sunset Citrus', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-swatch-sunset-orange.png', 'assets/tiles/spritesheet-rocky-roads-bg-swatch-sunset-orange.yaml', 'rocky-roads-bg-swatch-sunset-orange', 'Rocky Roads · BG Swatch Sunset Orange', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-swatch-tree-green.png', 'assets/tiles/spritesheet-rocky-roads-bg-swatch-tree-green.yaml', 'rocky-roads-bg-swatch-tree-green', 'Rocky Roads · BG Swatch Tree Green', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-bg-swatch-sunset-red.png', 'assets/tiles/spritesheet-rocky-roads-bg-swatch-sunset-red.yaml', 'rocky-roads-bg-swatch-sunset-red', 'Rocky Roads · BG Swatch Sunset Red', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-cactus-projectile-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-cactus-projectile-amigaish.yaml', 'rocky-roads-cactus-projectile-amigaish', 'Rocky Roads · Cactus Projectile Amigaish', 8, 7, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-cactus-projectile-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-cactus-projectile-amigaish-b.yaml', 'rocky-roads-cactus-projectile-amigaish-b', 'Rocky Roads · Cactus Projectile Amigaish B', 8, 7, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-cactus-projectile-amigaish-2.png', 'assets/tiles/spritesheet-rocky-roads-cactus-projectile-amigaish-2.yaml', 'rocky-roads-cactus-projectile-amigaish-2', 'Rocky Roads · Cactus Projectile Amigaish 2', 8, 7, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-projectile-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-projectile-amigaish.yaml', 'rocky-roads-projectile-amigaish', 'Rocky Roads · Projectile Amigaish', 14, 10, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-projectile-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-projectile-amigaish-b.yaml', 'rocky-roads-projectile-amigaish-b', 'Rocky Roads · Projectile Amigaish B', 14, 10, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-spikes-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-spikes-amigaish.yaml', 'rocky-roads-spikes-amigaish', 'Rocky Roads · Spikes Amigaish', 32, 20, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-spikes-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-spikes-amigaish-b.yaml', 'rocky-roads-spikes-amigaish-b', 'Rocky Roads · Spikes Amigaish B', 32, 20, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-banana-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-banana-amigaish.yaml', 'rocky-roads-banana-amigaish', 'Rocky Roads · Banana Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-banana-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-banana-amigaish-b.yaml', 'rocky-roads-banana-amigaish-b', 'Rocky Roads · Banana Amigaish B', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-apple-amigaish.png', 'assets/tiles/spritesheet-rocky-roads-apple-amigaish.yaml', 'rocky-roads-apple-amigaish', 'Rocky Roads · Apple Amigaish', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-apple-amigaish-2.png', 'assets/tiles/spritesheet-rocky-roads-apple-amigaish-2.yaml', 'rocky-roads-apple-amigaish-2', 'Rocky Roads · Apple Amigaish 2', 16, 16, 'rocky-roads-asset-addendums'],
  ['assets/tiles/spritesheet-rocky-roads-apple-amigaish-b.png', 'assets/tiles/spritesheet-rocky-roads-apple-amigaish-b.yaml', 'rocky-roads-apple-amigaish-b', 'Rocky Roads · Apple Amigaish B', 16, 16, 'rocky-roads-asset-addendums'],
    ];
    // Start image/YAML requests together, but install sheets in the original order.
    const resources = sheets.map(([imgUrl, yamlUrl]) =>
      Promise.all([loadImage(imgUrl), fetch(/** @type {string} */ (yamlUrl)).then(response => {
        if (!response.ok) throw new Error(`Failed to load ${yamlUrl}: ${response.status}`);
        return response.text();
      })]).then(values => ({ values }), error => ({ error }))
    );
    for (let i = 0; i < sheets.length; i++) {
      const sheet = /** @type {any[]} */ (sheets[i]);
      await loadSheet(sheet[0], sheet[1], sheet[2], sheet[3], sheet[4] ?? 64, sheet[5] ?? 64, sheet[6] ?? null, resources[i]);
    }

    // R76/R77: Load Configuration YAMLs
    try {
    const [charYaml, enemyYaml] = await Promise.all([
      fetch('character-configs.yaml').then(r => r.text()),
      fetch('enemy-behaviors.yaml').then(r => r.text())
    ]);
    const characters = parseYaml(charYaml).characters || {};
    const behaviors = parseYaml(enemyYaml).behaviors || {};
    trusted(() => { state.characterConfigs = characters; state.enemyBehaviors = behaviors; });
    } catch (e) {
      console.warn("Failed to load configuration YAMLs:", e);
    }
  
  // R105: Finalize animations by removing sparse holes caused by non-sequential frame indices in YAML
    Object.values(state.entityAnimations).forEach(animStates => {
    Object.keys(animStates).forEach(st => {
      animStates[st] = animStates[st].filter((/** @type {any} */ fid) => fid !== undefined);
    });
    });

    // Compile named FX animations from explicit YAML frame metadata.
    for (const sprite of state.sprites) {
      for (const tile of sprite.tiles || []) {
        if (!tile.fxAnimationId) continue;
        const animation = state.fxAnimations[tile.fxAnimationId] ||= {
          frames: [], fps: tile.fxSpeed || 10, loop: tile.fxLoop === true,
          mode: tile.fxMode || 'overlay', anchor: tile.fxAnchor || 'center',
          offsetX: tile.fxOffsetX || 0, offsetY: tile.fxOffsetY || 0,
          sourceTileSize: tile.fxSourceTileSize || null
        };
        animation.frames[tile.fxFrame - 1] = tile.id;
      }
    }
    Object.values(state.fxAnimations).forEach(animation => {
      animation.frames = (animation.frames || []).filter(Boolean);
    });

    const preserveCleanDocument = !state.hasUserChanges && !state.isDirty;
    const previousRestoring = state.isRestoringDocument;
    if (preserveCleanDocument) trusted(() => { state.isRestoringDocument = true; });
    try {
      events.emit('sprites-changed');
      events.emit('map-changed');
    } finally {
      trusted(() => { state.isRestoringDocument = previousRestoring; });
    }

  // R36.4: Add default terrain auto-tile mappings if none exist
    if (state.terrainSets.length === 0) {
    const terrainSprite = state.sprites.find(s => s.id === 'default-terrain');
    if (terrainSprite) {
      /** @type {Record<number, any>} */
      const tileMap = {};
      // Map canonical 47 masks to terrain tile IDs if they exist
      const findTile = (/** @type {any} */ name) => terrainSprite.tiles.find((/** @type {any} */ t) => t.id === name)?.id || null;
      const grass = findTile('grass_center');
      const dirt = findTile('dirt_center');
      const stone = findTile('stone_center');
      const water = findTile('water');
      
      // Grass terrain set
      if (grass) {
        // Simplified mapping for common masks
        [0, 4, 16, 20, 64, 68, 80, 84].forEach(mask => { if (!tileMap[mask]) tileMap[mask] = grass; });
      }
      
      if (Object.keys(tileMap).length > 0) {
        commit('TERRAIN_SET_ADD', {
          id: nextId(),
          name: 'Default Grass',
          tileMap
        }, false);
      }
    }
    }
  } finally {
    // F27.5: failed image/YAML/config loads must never leave autosave locked.
    trusted(() => { state.isProcessingAssets = false; });
  }
}
