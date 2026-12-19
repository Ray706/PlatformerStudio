import { state, nextId, loadImage, commit } from './state.js';
import { events } from '../utils/events.js';
import { askConfirm, askText, showAlert, runExclusive } from '../utils/dialogs.js';
import { showModal, hideModal, setStatus } from '../utils/ui.js';
import { checkImageBudget } from '../utils/budgeted-image.js';
import { html, useState, useEffect, useMemo, useRef, useCallback } from '../utils/vdom.js';
import { EntitiesPanel } from './entities-panel.js';
import { FXPanel } from './fx-panel.js';
import { InterfacesPanel, FontsPanel } from './scene-assets-panel.js';
import { getTileDrawRect } from '../utils/tile-rendering.js';
import { findTileById } from '../utils/tile-index.js';
import { importWithRetry } from '../utils/module-loader.js';

export function Palette() {
  const [search, setSearch] = useState('');
  const [updateTrigger, setUpdateTrigger] = useState(0);
  const [animationTick, setAnimationTick] = useState(0);
  const [activeTab, setActiveTab] = useState('sprites');
  const [assetTab, setAssetTab] = useState('tiles');
  const [showHidden, setShowHidden] = useState(false);
  const triggerUpdate = useCallback(() => setUpdateTrigger(value => value + 1), []);

  useEffect(() => {
    const unsubTile = events.on('tile-selected', triggerUpdate);
    const unsubMap = events.on('map-changed', triggerUpdate);
    const unsubTileConfig = events.on('tile-config-changed', () => {
      if (Object.keys(state.tileAnimations || {}).length > 0) startInterval();
      else stopInterval();
      triggerUpdate();
    });

    // Synced animation tick \u2014 only run when animations are registered (TD-007)
    const intervalRef = { id: null };
    const startInterval = () => {
      if (intervalRef.id) return;
      intervalRef.id = setInterval(() => {
        // The modal preview is an interactive game sharing this page's main
        // thread. Avoid rebuilding every animated tile preview behind it.
        if (document.getElementById('modal-overlay')) return;
        if (document.getElementById('palette-grid')) setAnimationTick(tick => tick + 1);
      }, 150);
    };
    const stopInterval = () => {
      if (intervalRef.id) { clearInterval(intervalRef.id); intervalRef.id = null; }
    };
    if (Object.keys(state.tileAnimations || {}).length > 0) startInterval();

    const unsubSprites = events.on('sprites-changed', () => {
      if (Object.keys(state.tileAnimations || {}).length > 0) startInterval();
      else stopInterval();
      triggerUpdate();
    });

    return () => {
      unsubTile(); unsubMap(); unsubTileConfig(); unsubSprites();
      stopInterval();
    };
  }, []);

  const listTab = assetTab === 'backgrounds' ? 'backgrounds' : activeTab;
  const filteredSprites = useMemo(() => {
    const s = search.toLowerCase();
    return state.sprites.filter(sprite => {
      const id = (sprite.id || '').toLowerCase();
      const name = (sprite.name || '').toLowerCase();
      
      const isTerrain = id === 'default-terrain' || name.includes('terrain');
      const isObstacles = id === 'default-obstacles' || name.includes('obstacle');
      const isBackground = id === 'default-backgrounds' || name.includes('background') || id.startsWith('rocky-roads-bg-');
      const isHUD = id === 'default-hud' || name.includes('hud');
      const isCharacter = id === 'default-characters' || name.includes('character');
      const isEnemy = id === 'default-enemies' || name.includes('enemy');
      const isPowerup = id === 'default-powerups' || name.includes('powerup') || name.includes('item');
      const isGoal = id === 'default-goals' || name.includes('goal');
      const isStepables = id === 'default-stepables' || name.includes('steppable');
      const isMapPack = id === 'default-overworld' || name.includes('map pack') || name.includes('mappack');
      const isKenney16x16 = sprite.category === 'kenney-16x16' || id === 'kenney-16x16';
      const isKenney16x16Hud = sprite.category === 'kenney-16x16-hud' || id === 'kenney-16x16-hud';
      const isKenney16x16Backgrounds = sprite.category === 'kenney-16x16-backgrounds' || id === 'kenney-16x16-backgrounds';
      const isHandheldPlayer = sprite.category === 'handheld-player' || id === 'handheld-player' || name.includes('handheld player');
      const isSimplifiedPlatformer = sprite.category === 'simplified-platformer' || id === 'simplified-platformer' || name.includes('simplified platformer');
      const isGenericPlatformer = sprite.category === 'generic-platformer';
      const isScribblePlatformer = sprite.category === 'scribble-platformer' || id === 'scribble-platformer' || name.includes('scribble platformer');
      const isMushroomPlatforms = sprite.category === 'mushroom-platforms' || id.startsWith('mushroom-platform');
      const isKenney16x16LeftRightBottom = sprite.category === 'kenney-16x16-left-right-bottom-addendum' || id === 'kenney-16x16-left-right-bottom-addendum';
      const isKenney16x16LiquidsAnim = sprite.category === 'kenney-16x16-liquids-anim-addendum' || id === 'kenney-16x16-liquids-anim-addendum';
      const isKenney16x16AltLiquidAnim = sprite.category === 'kenney-16x16-alt-liquid-anim-addendum' || id === 'kenney-16x16-alt-liquid-anim-addendum';
      const isRockyRoadsAddendums = sprite.category === 'rocky-roads-asset-addendums';
      const isRockyRoadsTerrainAddendums = sprite.category === 'rocky-roads-terrain-addendums';
      const isKenneyPixelPlatformer16 = sprite.category === 'kenney-pixel-platformer-16';
      const isKenneyPixelPlatformer16Edits = sprite.category === 'kenney-pixel-platformer-16-edits';
      const isKenneyPixelPlatformerEdits = sprite.category === 'kenney-pixel-platformer-edits';
      const isKenneyPixelPlatformerBlocks = sprite.category === 'kenney-pixel-platformer-blocks';
      const isStomperPlayer = sprite.category === 'stomper-player';
      const isStomperEnemies = sprite.category === 'stomper-enemies';
      const isStomperTerrain = sprite.category === 'stomper-terrain';
      const isStomperWorld = sprite.category === 'stomper-world';
      const isStomperObjects = sprite.category === 'stomper-objects';
      const isPixelFrog = sprite.category === 'pixel-frog-pixel-adventure';
      const isPlatformerStudioTerrain = sprite.category === 'platformerstudio-terrain';
      const is1Bit16 = sprite.category === '1bit-16x16' || id === '1bit-16x16';
      const is1Bit8 = sprite.category === '1bit-8x8' || id === '1bit-8x8';
      
      const nameMatch = name.includes(s) || sprite.tags?.some(tag => tag.toLowerCase().includes(s));
      if (search && !nameMatch) return false;

      // Filter based on active tab
      if (listTab === 'sprites') {
        return !(isTerrain || isObstacles || isBackground || isHUD || isCharacter || isEnemy || isPowerup || isGoal || isStepables || isMapPack || isKenney16x16 || isKenney16x16Hud || isKenney16x16Backgrounds || isKenney16x16LeftRightBottom || isKenney16x16LiquidsAnim || isKenney16x16AltLiquidAnim || isRockyRoadsAddendums || isRockyRoadsTerrainAddendums || isKenneyPixelPlatformer16 || isKenneyPixelPlatformer16Edits || isKenneyPixelPlatformerEdits || isKenneyPixelPlatformerBlocks || isHandheldPlayer || isSimplifiedPlatformer || isGenericPlatformer || isScribblePlatformer || isMushroomPlatforms || isStomperPlayer || isStomperEnemies || isStomperTerrain || isStomperWorld || isStomperObjects || isPixelFrog || isPlatformerStudioTerrain || is1Bit16 || is1Bit8);
      }
      if (listTab === 'terrain') return isTerrain;
      if (listTab === 'obstacles') return isObstacles;
      if (listTab === 'backgrounds') return isBackground;
      if (listTab === 'hud') return isHUD;
      if (listTab === 'characters') return isCharacter;
      if (listTab === 'enemies') return isEnemy;
      if (listTab === 'powerups') return isPowerup;
      if (listTab === 'goals') return isGoal;
      if (listTab === 'stepables') return isStepables;
      if (listTab === 'handheld-player') return isHandheldPlayer;
      if (listTab === 'simplified-platformer') return isSimplifiedPlatformer;
      if (listTab === 'generic-platformer') return isGenericPlatformer;
      if (listTab === 'scribble-platformer') return isScribblePlatformer;
      if (listTab === 'mushroom-platforms') return isMushroomPlatforms;
      if (listTab === 'kenney-16x16') return isKenney16x16;
      if (listTab === 'kenney-16x16-hud') return isKenney16x16Hud;
      if (listTab === 'kenney-16x16-backgrounds') return isKenney16x16Backgrounds;
      if (listTab === 'kenney-16x16-left-right-bottom-addendum') return isKenney16x16LeftRightBottom;
      if (listTab === 'kenney-16x16-liquids-anim-addendum') return isKenney16x16LiquidsAnim;
      if (listTab === 'kenney-16x16-alt-liquid-anim-addendum') return isKenney16x16AltLiquidAnim;
      if (listTab === 'rocky-roads-asset-addendums') return isRockyRoadsAddendums;
      if (listTab === 'rocky-roads-terrain-addendums') return isRockyRoadsTerrainAddendums;
      if (listTab === 'kenney-pixel-platformer-16') return isKenneyPixelPlatformer16;
      if (listTab === 'kenney-pixel-platformer-16-edits') return isKenneyPixelPlatformer16Edits;
      if (listTab === 'kenney-pixel-platformer-edits') return isKenneyPixelPlatformerEdits;
      if (listTab === 'kenney-pixel-platformer-blocks') return isKenneyPixelPlatformerBlocks;
      if (listTab === 'stomper-player') return isStomperPlayer;
      if (listTab === 'stomper-enemies') return isStomperEnemies;
      if (listTab === 'stomper-terrain') return isStomperTerrain;
      if (listTab === 'stomper-world') return isStomperWorld;
      if (listTab === 'stomper-objects') return isStomperObjects;
      if (listTab === 'pixel-frog-pixel-adventure') return isPixelFrog;
      if (listTab === 'platformerstudio-terrain') return isPlatformerStudioTerrain;
      if (listTab === '1bit-16x16') return is1Bit16;
      if (listTab === '1bit-8x8') return is1Bit8;

      return false;
    });
  }, [search, state.sprites, updateTrigger, activeTab, assetTab]);

  const handleImport = () => {
    const input = document.getElementById('file-sprite');
    input.click();
  };

  const handleAddTerrain = async () => {
    const name = await askText('Terrain set name:');
    if (!name) return;
    const newSet = {
      id: nextId(),
      name,
      tileMap: {} // mask -> tileId
    };
    state.terrainSets.push(newSet);
    setUpdateTrigger(t => t + 1);
  };

  const pruneUnused = async () => {
    const unused = state.sprites.filter(s => {
      return s.tiles.every(t => !state.tileUsageCount[t.id]);
    });
    if (unused.length === 0) {
      setStatus('No unused sprites to prune.');
      return;
    }
    const names = unused.map(s => s.name).join(', ');
    if (!(await askConfirm(`Remove ${unused.length} unused sprite sheet(s)?\n\n${names}`, { okLabel: 'Remove', danger: true }))) return;
    commit('SPRITE_DELETE', unused.map(s => s.id));
    events.emit('sprites-changed');
    setStatus(`Pruned ${unused.length} unused sprite sheet(s).`);
  };

  return html`
    <div style="display:flex; flex-direction:column; flex:1; min-height:0;">
      <div class="asset-panel-tabs">
        <select aria-label="Asset panel" value=${assetTab} onChange=${event => setAssetTab(event.target.value)}>
          <option value="tiles">Tiles</option>
          <option value="entities">Entities</option>
          <option value="fx">FX</option>
          <option value="interfaces">Interfaces</option>
          <option value="fonts">Fonts</option>
          <option value="backgrounds">Backgrounds</option>
        </select>
      </div>
      ${assetTab === 'entities' ? html`
        <div class="assets-embedded-panel">
          <${EntitiesPanel} />
        </div>
      ` : assetTab === 'interfaces' ? html`<div class="assets-embedded-panel"><${InterfacesPanel} /></div>
      ` : assetTab === 'fonts' ? html`<div class="assets-embedded-panel"><${FontsPanel} /></div>
      ` : assetTab === 'fx' ? html`
        <div class="assets-embedded-panel"><${FXPanel} /></div>
      ` : html`
      ${assetTab !== 'backgrounds' && html`
      <div style="display:flex; flex-direction:column; background:var(--surface); border-bottom:1px solid var(--border); padding:6px; flex-shrink:0;">
        <div style="font-size:10px; color:var(--text-dim); text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px; display:flex; justify-content:space-between; align-items:center;">
          Category
          ${activeTab === 'terrain' && html`<button class="small-btn accent" onClick=${handleAddTerrain} style="padding:0 4px; font-size:9px;">+ New Set</button>`}
        </div>
        <select 
          value=${activeTab} 
          onInput=${e => setActiveTab(e.target.value)}
          style="width:100%; background:var(--surface2); border:1px solid var(--border); color:var(--text); padding:4px 8px; border-radius:4px; font-size:12px; cursor:pointer; outline:none;"
        >
          <option value="sprites">Main Sprites / Blocks</option>
          <option value="characters">Characters</option>
          <option value="handheld-player">Handheld Player</option>
          <option value="simplified-platformer">Simplified Platformer</option>
          <option value="generic-platformer">Generic Platformer</option>
          <option value="pixel-frog-pixel-adventure">Pixel Frog - Pixel Adventure</option>
          <option value="platformerstudio-terrain">PlatformerStudio Terrain</option>
          <option value="scribble-platformer">Scribble Platformer</option>
          <option value="mushroom-platforms">Kenney 16x16 Mushroom Platforms Addendum</option>
          <option value="enemies">Enemies</option>
          <option value="powerups">Powerups / Items</option>
          <option value="goals">Goals / Flags</option>
          <option value="hud">HUD / UI</option>
          <option value="kenney-16x16">Kenney 16x16 Sprites</option>
          <option value="kenney-16x16-left-right-bottom-addendum">Kenney 16x16 Left / Right / Bottom Addendum</option>
          <option value="kenney-16x16-liquids-anim-addendum">Kenney 16x16 Liquids (Animated)</option>
          <option value="kenney-16x16-alt-liquid-anim-addendum">Kenney 16x16 Alt Liquids (Animated)</option>
          <option value="rocky-roads-asset-addendums">Rocky Roads Asset Addendums</option>
          <option value="rocky-roads-terrain-addendums">Rocky Roads Terrain Addendums</option>
          <option value="kenney-pixel-platformer-16">Kenney Pixel Platformer 16</option>
          <option value="kenney-pixel-platformer-16-edits">Kenney Pixel Platformer 16 Edits</option>
          <option value="kenney-pixel-platformer-edits">Kenney Pixel Platformer Edits</option>
          <option value="kenney-pixel-platformer-blocks">Kenney Pixel Platformer Blocks</option>
          <option value="kenney-16x16-hud">Kenney 16x16 HUD</option>
          <option value="1bit-16x16">1-Bit 16x16</option>
          <option value="1bit-8x8">1-Bit 8x8</option>
          <option value="stomper-player">Stomper · Player (CC0)</option>
          <option value="stomper-enemies">Stomper · Enemies (CC0)</option>
          <option value="stomper-terrain">Stomper · Terrain (CC0)</option>
          <option value="stomper-world">Stomper · World (CC0)</option>
          <option value="stomper-objects">Stomper · Objects &amp; Effects (CC0)</option>
          <option value="terrain">Terrain Sheets</option>
          <option value="obstacles">Hazards / Levers</option>
          <option value="backgrounds">Background Parallax</option>
          <option value="kenney-16x16-backgrounds">Kenney 16x16 Backgrounds</option>
          <option value="stepables">Steppable Blocks</option>
          <option value="custom">Custom Imports</option>
        </select>
      </div>
      `}

      <div style="padding:4px; display:flex; flex-direction:column; gap:6px; margin:4px 0; flex-shrink:0;">
        <div style="display:flex; gap:4px;">
          <input 
            type="text" 
            placeholder="Search items..."
            value=${search}
            onInput=${e => setSearch(e.target.value)}
            style="flex:1; background:var(--surface2); border:1px solid var(--border); color:var(--text); padding:4px 8px; border-radius:4px; font-size:11px;"
          />
          <button class="small-btn" onClick=${handleImport} title="Import Spritesheet">+</button>
        </div>
        <div style="display:flex; gap:4px; align-items:center;">
          <label style="display:flex; align-items:center; gap:6px; font-size:10px; color:var(--text-dim); cursor:pointer; flex:1;">
            <input type="checkbox" checked=${showHidden} onChange=${e => setShowHidden(e.target.checked)} />
            Show hidden tiles (frames/particles)
          </label>
          <button class="small-btn" onClick=${pruneUnused} title="Remove sprites with no tiles placed in any level" style="font-size:9px;">Prune Unused</button>
        </div>
      </div>

      <div id="palette-grid" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:12px; min-height:0; padding:4px;">
        ${filteredSprites.length === 0 && activeTab !== 'terrain' ? html`
          <div style="color:var(--text-dim); font-size:11px; text-align:center; padding:20px;">
            No sprites found in this category.
          </div>
        ` : filteredSprites.map(sprite => html`
          <${SpriteSection}
            key=${sprite.id}
            sprite=${sprite}
            showHidden=${showHidden}
            animationTick=${animationTick}
            layoutVersion=${search + ':' + updateTrigger + ':' + showHidden}
            update=${triggerUpdate}
          />
        `)}

        ${activeTab === 'terrain' && html`
          <div style="border-top:1px solid var(--border); margin-top:8px; padding:12px 0 0;">
            <div class="panel-title" style="padding:0 8px; margin-bottom:8px;">Auto-Tiling Sets</div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${state.terrainSets.length === 0 ? html`
                <div style="color:var(--text-dim); font-size:11px; text-align:center; padding:10px;">
                  No terrain sets defined. Click [+] above to create one.
                </div>
              ` : state.terrainSets.map(set => html`
                <${TerrainSection} key=${set.id} set=${set} update=${() => setUpdateTrigger(t => t + 1)} />
              `)}
            </div>
          </div>
        `}
      </div>
      `}
    </div>
  `;
}

/**
 * UI for a single Terrain Set (R18.1)
 */
function TerrainSection({ set, update }) {
  const isSelected = state.selectedTerrainSet?.id === set.id;

  const selectSet = () => {
    state.selectedTerrainSet = set;
    state.tool = 'terrain';
    events.emit('tool-changed', 'terrain');
    update();
  };

  const removeSet = async (e) => {
    e.stopPropagation();
    if (!(await askConfirm(`Delete terrain set "${set.name}"?`, { okLabel: 'Delete', danger: true }))) return;
    state.terrainSets = state.terrainSets.filter(s => s.id !== set.id);
    if (state.selectedTerrainSet?.id === set.id) state.selectedTerrainSet = null;
    update();
  };

  const openEditor = (e) => {
    e.stopPropagation();
    showTerrainEditor(set, update);
  };

  return html`
    <div class=${`entity-def-card ${isSelected ? 'selected' : ''}`} style="margin:0 4px; padding:10px;">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <div style="font-weight:600; font-size:12px;">\u{1FA84} ${set.name}</div>
        <div style="display:flex; gap:4px;">
           <button class="small-btn" onClick=${openEditor}>Edit</button>
           <button class="small-btn danger" onClick=${removeSet}>\u2715</button>
        </div>
      </div>
      <div style="font-size:10px; color:var(--text-dim); margin-top:4px;">
        Tiles mapped: ${Object.keys(set.tileMap).length} / 47
      </div>
      <button class="small-btn accent" style="width:100%; margin-top:8px;" onClick=${selectSet}>
        ${isSelected ? 'Active' : 'Select for Brush'}
      </button>
    </div>
  `;
}

function showTerrainEditor(set, onUpdate) {
  showModal(html`<${TerrainEditorDialog} set=${set} onUpdate=${onUpdate} />`);
}

function TerrainEditorDialog({ set, onUpdate }) {
  const [, forceUpdate] = useState(0);
  const canonical47 = [
    0, 1, 4, 5, 7, 16, 17, 20, 21, 23, 28, 29, 31, 64, 65, 68, 69, 71, 79, 80, 81, 84, 85, 87, 92, 93, 95, 112, 113, 116, 117, 119, 124, 125, 127, 193, 197, 199, 209, 213, 215, 221, 223, 241, 245, 247, 253, 255
  ];

  const mapTile = (mask) => {
    if (state.selectedTile) {
      set.tileMap[mask] = state.selectedTile.id;
      onUpdate();
      forceUpdate(n => n + 1);
    }
  };

  return html`
    <div style="width:90vw; max-width:1000px; height:80vh; display:flex; flex-direction:column;">
      <div style="margin-bottom:16px;">
        <h2 style="font-size:16px;">Terrain Editor: ${set.name}</h2>
        <p style="font-size:12px; color:var(--text-dim); margin-top:4px;">
          Select a tile in the palette, then click a slot below to map it to that neighbor configuration.
        </p>
      </div>
      <div style="flex:1; overflow:auto; display:grid; grid-template-columns:repeat(auto-fill, minmax(64px, 1fr)); gap:8px; padding:12px; background:var(--bg); border-radius:4px;">
        ${canonical47.map(mask => {
          const tid = set.tileMap[mask];
          let tilePreview = null;
          if (tid) {
            for (const s of state.sprites) {
              const t = findTileById(s.tiles, tid);
              if (t) {
                tilePreview = html`<${TilePreview} sprite=${s} tile=${t} />`;
                break;
              }
            }
          }

          return html`
            <div class="entity-card" style="width:64px; height:84px; padding:4px;" onClick=${() => mapTile(mask)}>
              <div style="width:44px; height:44px; background:#111; border:1px dashed #333; margin-bottom:4px; display:flex; align-items:center; justify-content:center;">
                ${tilePreview}
              </div>
              <div style="font-size:9px; color:#888;">Mask: ${mask}</div>
            </div>
          `;
        })}
      </div>
    </div>
  `;
}

function TilePreview({ sprite, tile }) {
  const canvasRef = (el) => {
    if (!el) return;
    const ctx = el.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 44, 44);
    ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh, 0, 0, 44, 44);
  };
  return html`<canvas ref=${canvasRef} width="44" height="44" style="width:44px; height:44px; image-rendering:pixelated;"></canvas>`;
}

function SpriteSection({ sprite, showHidden, animationTick, layoutVersion, update }) {
  const [isExpanded, setIsExpanded] = useState(true);

  const toggleExpand = () => {
    setIsExpanded(!isExpanded);
    update();
  };

  const swapSheetImage = () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/png';
    input.onchange = async (e) => {
      const file = /** @type {HTMLInputElement} */ (e.target).files[0];
      if (!file) return;
      // R73.1: Validate file type
      if (file.type !== 'image/png') {
        setStatus('Only PNG images are supported.');
        return;
      }
      // PR35.2: refuse an over-budget sheet from its header before it is decoded.
      try {
        await checkImageBudget(file, state.sprites.filter(s => s !== sprite));
      } catch (err) {
        setStatus(err.message);
        return;
      }
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImage(url);
        // R73.2: Validate dimensions
        if (!img.width || !img.height || img.width < 1 || img.height < 1) {
          setStatus('Invalid image dimensions.');
          URL.revokeObjectURL(url);
          return;
        }
        if (img.width > 8192 || img.height > 8192) {
          setStatus('Image too large (max 8192x8192).');
          URL.revokeObjectURL(url);
          return;
        }
        sprite.img = img;
        sprite.dataUrl = url;
        events.emit('sprites-changed');
        update();
        setStatus(`Swapped image for sheet: ${sprite.name}`);
      } catch (err) {
        // R73.3: Error handling for image loading
        setStatus('Failed to load image: ' + err.message);
        URL.revokeObjectURL(url);
      }
    };
    input.click();
  };

  // PR33.7: runExclusive drops repeated clicks while the confirm is open.
  const removeSprite = (e) => {
    e.stopPropagation();
    return runExclusive(`sprite-delete:${sprite.id}`, async () => {
      if (!(await askConfirm(`Remove sprite "${sprite.name}"?`, { okLabel: 'Remove', danger: true }))) return;
      commit('SPRITE_DELETE', sprite.id);
      events.emit('sprites-changed');
    });
  };

  const editTags = async (e) => {
    e.stopPropagation();
    const tags = await askText('Enter tags (comma separated):', (sprite.tags || []).join(', '));
    if (tags !== null) {
      sprite.tags = tags.split(',').map(t => t.trim()).filter(t => t);
      update();
    }
  };

  return html`
    <div class="palette-section">
      <div class="palette-header" onClick=${toggleExpand} style="cursor:pointer; user-select:none; display:flex; align-items:center; gap:6px;">
        <span style="font-size:10px; opacity:0.6;">${isExpanded ? '\u25BC' : '\u25B6'}</span>
        <span style="font-weight:600;">${sprite.name}</span>
        <div style="display:flex; gap:4px; margin-left:auto;">
           <button class="small-btn" onClick=${(e) => { e.stopPropagation(); swapSheetImage(); }} title="Swap Sheet Image" style="padding:1px 4px; font-size:9px;">\u{1F504}</button>
           <button class="small-btn" onClick=${editTags} title="Edit Tags" style="padding:1px 4px; font-size:9px;">\u{1F3F7}\uFE0F</button>
           <button class="small-btn" onClick=${() => showResliceDialog(sprite, update)} title="Re-slice" style="padding:1px 4px; font-size:9px;">\u229E</button>
           <button class="small-btn danger" onClick=${removeSprite} title="Delete" style="padding:1px 4px; font-size:9px;">\u2715</button>
        </div>
      </div>
      
      ${sprite.tags && sprite.tags.length > 0 && html`
        <div style="display:flex; flex-wrap:wrap; gap:4px; padding:2px 4px;">
          ${sprite.tags.map(tag => html`
            <span style="background:var(--surface3); color:var(--accent); font-size:9px; padding:1px 5px; border-radius:10px;">${tag}</span>
          `)}
        </div>
      `}

      ${isExpanded && html`
        <${VirtualizedTileGrid}
          sprite=${sprite}
          showHidden=${showHidden}
          animationTick=${animationTick}
          layoutVersion=${layoutVersion}
        />
      `}
    </div>
  `;
}

const PALETTE_TILE_SIZE = 46;
const PALETTE_TILE_GAP = 4;
const PALETTE_ROW_HEIGHT = PALETTE_TILE_SIZE + PALETTE_TILE_GAP;
const PALETTE_OVERSCAN_ROWS = 3;

function shouldExcludeEmptyPixelFrogTerrain(sprite, tile) {
  return sprite.category === 'pixel-frog-pixel-adventure' &&
    sprite.id === 'pixel-frog-pixel-adventure-terrain' && tile.empty === true;
}

function VirtualizedTileGrid({ sprite, showHidden, animationTick, layoutVersion }) {
  const gridRef = useRef(null);
  const [columns, setColumns] = useState(1);
  const [nearViewport, setNearViewport] = useState(false);
  const [visibleRows, setVisibleRows] = useState({ start: 0, end: 10 });
  const tiles = useMemo(
    () => sprite.tiles.filter(tile => (showHidden || !tile.hidden) && !shouldExcludeEmptyPixelFrogTerrain(sprite, tile)),
    [sprite, showHidden]
  );
  const rowCount = Math.ceil(tiles.length / columns);

  useEffect(() => {
    const grid = gridRef.current;
    const scrollRoot = grid?.closest('#palette-grid');
    if (!grid || !scrollRoot) return;
    let frame = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const nextColumns = Math.max(1, Math.floor(
          (grid.clientWidth + PALETTE_TILE_GAP) / (PALETTE_TILE_SIZE + PALETTE_TILE_GAP)
        ));
        setColumns(current => current === nextColumns ? current : nextColumns);
      });
    });
    resizeObserver.observe(scrollRoot);
    return () => {
      resizeObserver.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const grid = gridRef.current;
    const scrollRoot = grid?.closest('#palette-grid');
    if (!grid || !scrollRoot) return;
    let frame = 0;
    let listening = false;
    const updateVisibleRows = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const gridRect = grid.getBoundingClientRect();
        const rootRect = scrollRoot.getBoundingClientRect();
        const viewportTop = rootRect.top + scrollRoot.clientTop;
        const viewportBottom = viewportTop + scrollRoot.clientHeight;
        const firstVisible = Math.floor((viewportTop - gridRect.top) / PALETTE_ROW_HEIGHT);
        const lastVisible = Math.ceil((viewportBottom - gridRect.top) / PALETTE_ROW_HEIGHT);
        const start = Math.max(0, Math.min(rowCount, firstVisible - PALETTE_OVERSCAN_ROWS));
        const end = Math.max(start, Math.min(rowCount, lastVisible + PALETTE_OVERSCAN_ROWS));
        setVisibleRows(current => current.start === start && current.end === end
          ? current
          : { start, end });
      });
    };
    const startListening = () => {
      if (listening) return;
      listening = true;
      scrollRoot.addEventListener('scroll', updateVisibleRows, { passive: true });
      updateVisibleRows();
    };
    const stopListening = () => {
      if (!listening) return;
      listening = false;
      scrollRoot.removeEventListener('scroll', updateVisibleRows);
    };

    if (typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      startListening();
    } else {
      const observer = new IntersectionObserver(entries => {
        const isNear = entries.some(entry => entry.isIntersecting);
        setNearViewport(isNear);
        if (isNear) startListening();
        else stopListening();
      }, { root: scrollRoot, rootMargin: '500px 0px' });
      observer.observe(grid);
      return () => {
        observer.disconnect();
        stopListening();
        if (frame) cancelAnimationFrame(frame);
      };
    }

    return () => {
      stopListening();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [rowCount, layoutVersion]);

  const firstIndex = Math.min(tiles.length, visibleRows.start * columns);
  const lastIndex = Math.min(tiles.length, visibleRows.end * columns);
  return html`
    <div ref=${gridRef} class="palette-grid"
      style=${'position:relative; width:100%; height:' + rowCount * PALETTE_ROW_HEIGHT + 'px; flex:0 0 auto;'}>
      ${nearViewport && tiles.slice(firstIndex, lastIndex).map((tile, offset) => {
        const index = firstIndex + offset;
        return html`
          <${TileItem} key=${tile.id} tile=${tile} sprite=${sprite}
            animationTick=${animationTick}
            left=${(index % columns) * PALETTE_ROW_HEIGHT}
            top=${Math.floor(index / columns) * PALETTE_ROW_HEIGHT} />
        `;
      })}
    </div>
  `;
}

function drawTilePreview(canvas, tile, sprite) {
  if (!canvas || !sprite.img) return;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 44, 44);
  let resolvedId = tile.id;
  if (sprite.previewAnims !== false) {
    const frames = state.tileAnimations?.[tile.id];
    if (frames?.length) {
      const speed = state.tileAnimSpeed?.[tile.id] || 150;
      const durations = frames.map(frame => (typeof frame === 'object' ? frame.duration : speed) || 150);
      const totalDuration = durations.reduce((sum, duration) => sum + duration, 0);
      let elapsed = Date.now() % totalDuration;
      let frameIndex = 0;
      for (let index = 0; index < durations.length; index++) {
        if (elapsed < durations[index]) { frameIndex = index; break; }
        elapsed -= durations[index];
      }
      const frame = frames[frameIndex];
      resolvedId = typeof frame === 'object' ? frame.id : frame;
    }
  }
  let drawImg = sprite.img;
  let drawTile = tile;
  if (resolvedId !== tile.id) {
    for (const candidate of state.sprites) {
      const frameTile = findTileById(candidate.tiles, resolvedId);
      if (frameTile) { drawImg = candidate.img; drawTile = frameTile; break; }
    }
  }
  const rect = getTileDrawRect(drawTile, 44, 'center');
  ctx.save();
  if (rect.rotation) {
    ctx.translate(rect.x + rect.width / 2, rect.y + rect.height / 2);
    ctx.rotate((rect.rotation * Math.PI) / 180);
    ctx.drawImage(drawImg, drawTile.sx, drawTile.sy, drawTile.sw, drawTile.sh,
      -rect.unrotatedWidth / 2, -rect.unrotatedHeight / 2, rect.unrotatedWidth, rect.unrotatedHeight);
  } else if (drawTile.flipX) {
    ctx.translate(rect.x + rect.width, rect.y);
    ctx.scale(-1, 1);
    ctx.drawImage(drawImg, drawTile.sx, drawTile.sy, drawTile.sw, drawTile.sh, 0, 0, rect.width, rect.height);
  } else {
    ctx.drawImage(drawImg, drawTile.sx, drawTile.sy, drawTile.sw, drawTile.sh,
      rect.x, rect.y, rect.width, rect.height);
  }
  ctx.restore();
}

function TileItem({ tile, sprite, animationTick, left, top }) {
  const isSelected = state.selectedTile?.id === tile.id;
  const usageCount = state.tileUsageCount?.[tile.id] || 0;
  const canvasRef = useRef(null);
  const animation = sprite.previewAnims !== false ? state.tileAnimations?.[tile.id] : null;
  const animationSpeed = state.tileAnimSpeed?.[tile.id] || 150;
  const previewTick = animation?.length ? animationTick : -1;

  useEffect(() => {
    drawTilePreview(canvasRef.current, tile, sprite);
  }, [tile, sprite.img, sprite.previewAnims, animation, animationSpeed, previewTick]);

  const selectTile = () => {
    state.selectedTile = { id: tile.id, spriteId: sprite.id, name: sprite.name, tile };
    document.getElementById('status-tile').textContent = `tile: ${sprite.name}`;
    events.emit('tile-selected', state.selectedTile);
  };

  return html`
    <div class="palette-tile-wrap" style=${'position:absolute; left:' + left + 'px; top:' + top + 'px; width:' + PALETTE_TILE_SIZE + 'px; height:' + PALETTE_TILE_SIZE + 'px; margin:0;'}>
      ${usageCount > 0 ? html`
        <span style="position:absolute; top:-2px; right:-2px; background:var(--accent); color:#000; font-size:8px; font-weight:700; padding:1px 4px; border-radius:6px; line-height:1; z-index:2; pointer-events:none;">${usageCount}</span>
      ` : ''}
      <canvas 
        ref=${canvasRef}
        width="44" height="44" 
        class=${`palette-tile ${isSelected ? 'selected' : ''}`}
        onClick=${selectTile}
        title=${`${sprite.name} [${tile.sx},${tile.sy}]` + (usageCount > 0 ? ` (${usageCount}x)` : '')}
      />
    </div>
  `;
}

function showResliceDialog(sprite, onUpdate) {
  showModal(html`<${ResliceDialog} sprite=${sprite} onUpdate=${onUpdate} />`);
}

function getSpriteImageSize(image) {
  return {
    width: image?.naturalWidth || image?.width || 0,
    height: image?.naturalHeight || image?.height || 0,
  };
}

function safeAssetFilename(value, fallback = 'spritesheet') {
  return String(value || fallback)
    .replace(/[^a-z0-9._-]+/gi, '_')
    .replace(/^[-.]+|[-.]+$/g, '') || fallback;
}

function getResliceManifest(sprite, tileW, tileH, imageWidth, imageHeight) {
  const cols = Math.floor(imageWidth / tileW);
  const rows = Math.floor(imageHeight / tileH);
  const sourceTiles = sprite.tiles || [];
  const baseId = safeAssetFilename(sprite.id || sprite.name, 'spritesheet');
  const tiles = [];

  // Index source rectangles once (first match wins, as with a linear find)
  // so the grid loop does not rescan every existing tile for each cell.
  const rectIndex = new Map();
  for (const tile of sourceTiles) {
    const key = `${tile.sx},${tile.sy},${tile.sw},${tile.sh}`;
    if (!rectIndex.has(key)) rectIndex.set(key, tile);
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * tileW;
      const y = row * tileH;
      const existing = rectIndex.get(`${x},${y},${tileW},${tileH}`);
      const id = existing?.id || `${baseId}_${col}_${row}`;
      // `name` keeps the YAML compatible with the editor's compact sprites
      // loader; `id` makes the exported tile identifier explicit.
      tiles.push({ name: id, id, width: tileW, height: tileH, x, y });
    }
  }
  return tiles;
}

function getResliceGridPositions(sprite, tileW, tileH, imageWidth, imageHeight) {
  const xPositions = new Set();
  const yPositions = new Set();
  const matchingTiles = (sprite.tiles || []).filter(tile =>
    !tile.rotation &&
    !tile.flipX &&
    Number(tile.sw) === tileW &&
    Number(tile.sh) === tileH
  );

  // Preserve the source sheet's actual crop coordinates when the current
  // slice size matches existing tiles. Compact sheets remain contiguous;
  // atlas gutters are represented by the real coordinates instead of
  // accumulating a one-pixel drift on every cell.
  for (const tile of matchingTiles) {
    if (Number.isFinite(tile.sx)) {
      xPositions.add(tile.sx);
      xPositions.add(tile.sx + tileW);
    }
    if (Number.isFinite(tile.sy)) {
      yPositions.add(tile.sy);
      yPositions.add(tile.sy + tileH);
    }
  }

  const fallbackX = [];
  const fallbackY = [];
  for (let x = 0; x <= imageWidth; x += tileW) fallbackX.push(x);
  for (let y = 0; y <= imageHeight; y += tileH) fallbackY.push(y);

  const xs = (xPositions.size > 1 ? [...xPositions] : fallbackX)
    .filter(x => x >= 0 && x <= imageWidth)
    .sort((a, b) => a - b);
  const ys = (yPositions.size > 1 ? [...yPositions] : fallbackY)
    .filter(y => y >= 0 && y <= imageHeight)
    .sort((a, b) => a - b);
  return { xs, ys };
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (canvas.toBlob) {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG encoding failed')), 'image/png');
      return;
    }
    fetch(canvas.toDataURL('image/png'))
      .then(response => response.blob())
      .then(resolve, reject);
  });
}

function ResliceDialog({ sprite, onUpdate }) {
  const [w, setW] = useState(sprite.tileW);
  const [h, setH] = useState(sprite.tileH);
  const [isExporting, setIsExporting] = useState(false);
  const canvasRef = useRef(null);
  const gridCanvasRef = useRef(null);
  const previewFrameRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gridCanvas = gridCanvasRef.current;
    const previewFrame = previewFrameRef.current;
    if (!canvas || !gridCanvas || !previewFrame) return;
    const sourceImage = sprite._paletteImg || sprite.img;
    const { width, height } = getSpriteImageSize(sourceImage);
    if (!width || !height) return;
    // Keep the preview at an even integer scale so source pixels and grid
    // boundaries cannot land on fractional display coordinates.
    const previewScale = 2;
    canvas.width = width * previewScale;
    canvas.height = height * previewScale;
    gridCanvas.width = canvas.width;
    gridCanvas.height = canvas.height;
    // The frame and both canvases share the exact same integer dimensions and
    // origin. The outer wrapper only scrolls; it never scales the preview.
    previewFrame.style.width = `${canvas.width}px`;
    previewFrame.style.height = `${canvas.height}px`;
    canvas.style.width = `${canvas.width}px`;
    canvas.style.height = `${canvas.height}px`;
    gridCanvas.style.width = `${canvas.width}px`;
    gridCanvas.style.height = `${canvas.height}px`;

    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(sourceImage, 0, 0, canvas.width, canvas.height);

    // Draw a half-CSS-pixel marker centered on each tile boundary. Keeping
    // the marker to one backing pixel avoids creating a visible gutter or
    // margin between otherwise compact tiles.
    const cellW = Math.max(1, Math.floor(Number(w) || 1));
    const cellH = Math.max(1, Math.floor(Number(h) || 1));
    const { xs, ys } = getResliceGridPositions(sprite, cellW, cellH, width, height);
    const gridLineSize = 1;
    const gridCtx = gridCanvas.getContext('2d');
    gridCtx.clearRect(0, 0, gridCanvas.width, gridCanvas.height);
    gridCtx.fillStyle = 'rgba(0, 255, 255, 0.9)';
    // Compact sheets start at the first source pixel; there is no inset
    // margin to compensate for, so the grid origin is explicitly (0, 0).
    for (const x of xs) {
      gridCtx.fillRect(
        x * previewScale - gridLineSize / 2,
        0,
        gridLineSize,
        gridCanvas.height
      );
    }
    for (const y of ys) {
      gridCtx.fillRect(
        0,
        y * previewScale - gridLineSize / 2,
        gridCanvas.width,
        gridLineSize
      );
    }
  }, [w, h, sprite.img, sprite._paletteImg]);

  const apply = () => {
    const sourceImage = sprite._paletteImg || sprite.img;
    const { width, height } = getSpriteImageSize(sourceImage);
    const tileW = Math.max(1, Math.floor(Number(w) || 1));
    const tileH = Math.max(1, Math.floor(Number(h) || 1));
    sprite.tileW = tileW; sprite.tileH = tileH;
    const cols = Math.floor(width / tileW);
    const rows = Math.floor(height / tileH);
    sprite.tiles = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      sprite.tiles.push({ id: nextId(), sx: c * tileW, sy: r * tileH, sw: tileW, sh: tileH });
    }
    onUpdate();
    events.emit('sprites-changed');
    hideModal();
  };

  const exportSpritesheet = async () => {
    if (isExporting) return;
    const sourceImage = sprite._paletteImg || sprite.img;
    const { width, height } = getSpriteImageSize(sourceImage);
    const tileW = Math.max(1, Math.floor(Number(w) || 1));
    const tileH = Math.max(1, Math.floor(Number(h) || 1));
    if (!sourceImage || !width || !height) return;

    setIsExporting(true);
    try {
      const [{ default: JSZip }, { stringify: stringifyYaml }] = await Promise.all([
        importWithRetry('jszip', { label: 'ZIP library' }),
        importWithRetry('yaml', { label: 'YAML library' }),
      ]);

      const imageCanvas = document.createElement('canvas');
      imageCanvas.width = width;
      imageCanvas.height = height;
      const imageCtx = imageCanvas.getContext('2d');
      imageCtx.imageSmoothingEnabled = false;
      imageCtx.drawImage(sourceImage, 0, 0, width, height);
      const pngBlob = await canvasToBlob(imageCanvas);

      const manifest = getResliceManifest(sprite, tileW, tileH, width, height);
      const yamlText = stringifyYaml({ sprites: manifest });
      const zip = new JSZip();
      const baseName = safeAssetFilename(sprite.name || sprite.id, 'spritesheet');
      zip.file(`${baseName}.png`, pngBlob);
      zip.file(`${baseName}.yaml`, yamlText);

      const zipBlob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${baseName}-resliced.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (error) {
      console.error('Spritesheet export failed:', error);
      await showAlert('Could not export the spritesheet ZIP.');
    } finally {
      setIsExporting(false);
    }
  };

  return html`
    <div style="min-width:300px; padding: 10px;">
      <h3 style="margin-bottom:12px;">Re-slice: ${sprite.name}</h3>
      <div style="display:flex; gap:12px; margin-bottom:12px;">
        <label style="font-size:12px;">W: <input type="number" value=${w} onInput=${e => setW(parseInt(e.target.value) || 8)} style="width:60px;"/></label>
        <label style="font-size:12px;">H: <input type="number" value=${h} onInput=${e => setH(parseInt(e.target.value) || 8)} style="width:60px;"/></label>
      </div>
      <div style="max-width:100%; overflow:auto; border:1px solid var(--border); margin-bottom:16px;">
        <div ref=${previewFrameRef} style="position:relative; display:block; padding:0; margin:0;">
          <canvas ref=${canvasRef} style="position:absolute; left:0; top:0; display:block; image-rendering:pixelated;"></canvas>
          <canvas ref=${gridCanvasRef} style="position:absolute; left:0; top:0; display:block; image-rendering:pixelated; pointer-events:none;"></canvas>
        </div>
      </div>
      <div style="display:flex; gap:8px; justify-content: flex-end;">
        <button class="hdr-btn" onClick=${() => hideModal()}>Cancel</button>
        <button class="hdr-btn" disabled=${isExporting} onClick=${exportSpritesheet}>
          ${isExporting ? 'Exporting…' : 'Export Spritesheet ZIP'}
        </button>
        <button class="hdr-btn accent" onClick=${apply}>Apply Reslice</button>
      </div>
    </div>
  `;
}

async function rasterizeSVG(url) {
  const img = await loadImage(url);
  const canvas = document.createElement('canvas');
  canvas.width = img.width || 256; canvas.height = img.height || 256;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

function fileToDataUrl(file) {
  return new Promise(res => {
    const r = new FileReader();
    r.onload = e => res(e.target.result);
    r.readAsDataURL(file);
  });
}
