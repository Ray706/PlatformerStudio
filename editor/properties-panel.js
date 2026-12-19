import { soundDisplayName } from '../utils/missing-audio.js';
import { state, commit } from './state.js';
import { events } from '../utils/events.js';
import { askConfirm, askText, showAlert } from '../utils/dialogs.js';
import { render as canvasRender } from './canvas-editor.js';
import { html, render, useState, useEffect, useRef } from '../utils/vdom.js';
import { ENTITY_DEFS } from './entities-panel.js';
import { CONTENT_GROUPS, POWERUP_OPTIONS, BLOCK_VARIANTS, DROP_ITEMS, CRATE_SUBTYPES, isContentBlockSubtype, isSpriteBlock } from './block-contents.js';
import { tileThumbUrl } from './tile-thumb.js';
import { ContentOptions } from './content-options.js';
import { getEntityVerticalAlign, hasNonCellSizedEntitySprite } from './entity-alignment.js';
import { commitOnBlurNumber } from './commit-on-blur-number.js';
import { getPrepackagedSfx } from '../utils/sfx-library.js';
import { entitySoundSlots, hasEntitySoundSlots } from '../utils/entity-sound-slots.js';
import { SLIME_SLICK_STYLES, DEFAULT_SLIME_SLICK_STYLE, isSlimeEnemySubtype, isSlimeTarSubtype, isSandpitSubtype } from '../utils/slime-slick.js';

const doRender = () => { try { canvasRender(); } catch(e) { events.emit('map-changed'); } };
const FX_BINDING_EVENTS = [
  ['walk', 'Walk Dust'],
  ['land', 'Landing'],
  ['stomp', 'Stomp'],
  ['hit', 'Hit'],
  ['kill', 'Defeated'],
  ['collect', 'Collect'],
  ['break', 'Break']
];


const HUD_LAYOUT_DEFAULTS = {
  health: { x: 0.13, y: 0.07 },
  lives: { x: 0.13, y: 0.16 },
  coins: { x: 0.13, y: 0.25 },
  gems: { x: 0.13, y: 0.35 },
  keys: { x: 0.86, y: 0.08 },
  levelNumber: { x: 0.5, y: 0.06 },
  levelTime: { x: 0.5, y: 0.15 },
  powerup: { x: 0.5, y: 0.9 }
};

const HUD_LAYOUT_ITEMS = [
  { id: 'health', label: 'Health HUD', preview: '♥  ♥  ♥', enabled: hud => hud.showHearts !== false },
  { id: 'lives', label: 'Lives counter', preview: 'PLAYER  ×3', enabled: hud => hud.showLives !== false },
  { id: 'coins', label: 'Coins counter', preview: 'COIN  12', enabled: hud => hud.showCoins !== false },
  { id: 'gems', label: 'Gems HUD', preview: 'GEM  1/3', enabled: hud => hud.showGems !== false },
  { id: 'keys', label: 'Keys HUD', preview: 'KEY  ×1', enabled: hud => hud.showKeys !== false },
  { id: 'levelNumber', label: 'Level number', preview: 'LEVEL  1', enabled: hud => hud.showLevelNumber === true },
  { id: 'levelTime', label: 'Level time', preview: '00:00', enabled: hud => hud.trackTime === true },
  { id: 'powerup', label: 'Powerup HUD', preview: '★  STAR', enabled: hud => hud.showPowerup === true }
];

function HudLayoutDesigner({ onClose }) {
  /** @type {Record<string, any>} */
  const hud = state.project.hudConfig || {};
  const [positions, setPositions] = useState(() => Object.fromEntries(
    Object.entries(HUD_LAYOUT_DEFAULTS).map(([id, point]) => [id, { ...point, ...(hud.hudLayoutPositions?.[id] || {}) }])
  ));
  const [selectedId, setSelectedId] = useState('health');
  const screenRef = useRef(null);
  const dragRef = useRef(null);

  const startDrag = (event, id) => {
    const screen = screenRef.current;
    const rect = screen?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    const point = positions[id] || HUD_LAYOUT_DEFAULTS[id];
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      offsetX: event.clientX - (rect.left + point.x * rect.width),
      offsetY: event.clientY - (rect.top + point.y * rect.height)
    };
    screen.setPointerCapture?.(event.pointerId);
    setSelectedId(id);
  };

  const moveDrag = event => {
    const drag = dragRef.current;
    const rect = screenRef.current?.getBoundingClientRect();
    if (!drag || !rect || drag.pointerId !== event.pointerId) return;
    const x = Math.max(0.06, Math.min(0.94, (event.clientX - rect.left - drag.offsetX) / rect.width));
    const y = Math.max(0.08, Math.min(0.92, (event.clientY - rect.top - drag.offsetY) / rect.height));
    setPositions(current => ({ ...current, [drag.id]: { x, y } }));
  };

  const stopDrag = event => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    screenRef.current?.releasePointerCapture?.(event.pointerId);
    dragRef.current = null;
  };

  const saveLayout = () => {
    commit('HUD_CONFIG_UPDATE', { hudStyle: 'custom', hudLayoutPositions: positions });
    onClose();
  };

  return html`
    <div role='presentation' style='position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:14px;background:rgba(4,8,15,.82);'>
      <section role='dialog' aria-modal='true' aria-labelledby='hud-layout-title' style='width:min(900px,calc(100vw - 28px));max-height:calc(100vh - 28px);overflow:auto;padding:16px;border:1px solid var(--border);border-radius:10px;background:var(--surface2);color:var(--text);box-shadow:0 20px 70px rgba(0,0,0,.55);'>
        <header style='display:flex;align-items:center;gap:12px;margin-bottom:6px;'>
          <h2 id='hud-layout-title' style='flex:1;margin:0;font-size:15px;'>HUD Layout Designer</h2>
          <button type='button' class='small-btn' onClick=${onClose} aria-label='Close HUD Layout Designer'>Close</button>
        </header>
        <p style='margin:0 0 12px;color:var(--text-dim);font-size:11px;'>Drag or touch each HUD element to place it. Dimmed elements are currently disabled.</p>
        <div ref=${screenRef} onPointerMove=${moveDrag} onPointerUp=${stopDrag} onPointerCancel=${stopDrag} style='position:relative;width:100%;aspect-ratio:16/9;min-height:180px;overflow:hidden;border:1px solid rgba(255,255,255,.35);border-radius:6px;touch-action:none;background:linear-gradient(180deg,#172a43 0%,#36617a 72%,#558c67 72%,#315c42 100%);box-shadow:inset 0 0 0 1px rgba(0,0,0,.35);'>
          <div aria-hidden='true' style='position:absolute;left:13%;bottom:28%;width:18%;height:8%;background:#74573d;border-top:4px solid #b58a57;'></div>
          <div aria-hidden='true' style='position:absolute;right:14%;bottom:42%;width:15%;height:8%;background:#74573d;border-top:4px solid #b58a57;'></div>
          ${HUD_LAYOUT_ITEMS.map(item => {
            const point = positions[item.id] || HUD_LAYOUT_DEFAULTS[item.id];
            const enabled = item.enabled(hud);
            const selected = selectedId === item.id;
            return html`
              <button type='button' key=${item.id} onPointerDown=${event => startDrag(event, item.id)} style=${'position:absolute;left:' + point.x * 100 + '%;top:' + point.y * 100 + '%;transform:translate(-50%,-50%);display:flex;flex-direction:column;gap:2px;min-width:70px;padding:5px 7px;border:1px solid ' + (selected ? 'var(--accent)' : 'rgba(255,255,255,.55)') + ';border-radius:4px;background:' + (selected ? 'rgba(0,170,255,.82)' : 'rgba(10,16,23,.82)') + ';color:#fff;text-align:center;font:10px monospace;white-space:nowrap;cursor:grab;touch-action:none;opacity:' + (enabled ? '1' : '.52') + ';box-shadow:0 2px 8px rgba(0,0,0,.35);'}>
                <span style='font-size:12px;font-weight:700;'>${item.preview}</span>
                <span style='font-size:8px;'>${item.label}</span>
                ${!enabled && html`<small style='font-size:7px;color:#d0d7df;'>OFF</small>`}
              </button>
            `;
          })}
        </div>
        <footer style='display:flex;justify-content:space-between;gap:8px;margin-top:12px;'>
          <button type='button' class='small-btn' onClick=${() => setPositions(Object.fromEntries(Object.entries(HUD_LAYOUT_DEFAULTS).map(([id, point]) => [id, { ...point }]))) }>Reset positions</button>
          <div style='display:flex;gap:8px;'>
            <button type='button' class='small-btn' onClick=${onClose}>Cancel</button>
            <button type='button' class='small-btn accent' onClick=${saveLayout}>Save Layout</button>
          </div>
        </footer>
      </section>
    </div>
  `;
}

export function PropertiesPanel() {
  const [selection, setSelection] = useState(null);
  const [hudDesignerOpen, setHudDesignerOpen] = useState(false);
  const [selectedTile, setSelectedTile] = useState(null);
  const [lockedTile, setLockedTile] = useState(null);
  const [updateTrigger, setUpdateTrigger] = useState(0);

  useEffect(() => {
    const unsubSelect = events.on('selection-changed', (obj) => {
      setSelection(obj);
      setSelectedTile(null);
      setLockedTile(null);
    });
    const unsubTile = events.on('tile-selected', (tile) => {
      setSelectedTile(tile);
      setSelection(null);
    });
    const unsubMap = events.on('map-changed', () => setUpdateTrigger(t => t + 1));
    return () => { unsubSelect(); unsubTile(); unsubMap(); };
  }, []);

  let content = html`<em style="color:#aaa;font-size:12px;">Nothing selected.</em>`;

  if (selectedTile || lockedTile) {
    const subject = lockedTile || selectedTile;
    content = html`
      <${TileProperties} 
        key=${subject.id} 
        tile=${subject} 
        isLocked=${!!lockedTile} 
        onToggleLock=${() => setLockedTile(lockedTile ? null : subject)} 
      />
    `;
  } else if (state.tool === 'collision') {
    content = html`<${CollisionStampProperties} />`;
  } else if (selection) {
    if (selection.branches !== undefined) {
      content = html`<${NarrativeProperties} node=${selection} />`;
    } else if (selection.type === 'particle') {
      content = html`<${ParticleProperties} ent=${selection} />`;
    } else {
      content = html`<${EntityProperties} ent=${selection} />`;
    }
  }

  return html`
    <div style="flex:1; overflow-y:auto; padding:8px; min-height:0; -webkit-overflow-scrolling: touch;">
      <button type="button" class="small-btn" style="width:100%;margin-bottom:8px;" onClick=${() => setHudDesignerOpen(true)}>Design HUD Layout</button>
      ${content}
      ${hudDesignerOpen && html`<${HudLayoutDesigner} onClose=${() => setHudDesignerOpen(false)} />`}
    </div>
  `;
}

function PropRow({ label, children }) {
  return html`
    <div class="prop-row">
      <label>${label}</label>
      ${children}
    </div>
  `;
}

async function exportTileAsPng(tile, sprite) {
  const sourceTile = tile?.tile;
  const sourceImage = sprite?._paletteImg || sprite?.img;
  if (!sourceTile || !sourceImage) return;

  try {
    const rotation = ((Number(sourceTile.rotation) || 0) % 360 + 360) % 360;
    const swapsDimensions = rotation === 90 || rotation === 270;
    const canvas = document.createElement('canvas');
    canvas.width = swapsDimensions ? sourceTile.sh : sourceTile.sw;
    canvas.height = swapsDimensions ? sourceTile.sw : sourceTile.sh;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    // A new canvas starts transparent. Draw only the selected source crop so
    // pixels outside the tile remain transparent in the exported PNG.
    if (rotation) {
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(rotation * Math.PI / 180);
      ctx.drawImage(
        sourceImage,
        sourceTile.sx, sourceTile.sy, sourceTile.sw, sourceTile.sh,
        -sourceTile.sw / 2, -sourceTile.sh / 2, sourceTile.sw, sourceTile.sh
      );
    } else if (sourceTile.flipX) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(
        sourceImage,
        sourceTile.sx, sourceTile.sy, sourceTile.sw, sourceTile.sh,
        0, 0, sourceTile.sw, sourceTile.sh
      );
    } else {
      ctx.drawImage(
        sourceImage,
        sourceTile.sx, sourceTile.sy, sourceTile.sw, sourceTile.sh,
        0, 0, sourceTile.sw, sourceTile.sh
      );
    }

    const safeName = String(tile.id || 'tile').replace(/[^a-z0-9_-]+/gi, '_');
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${safeName}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    console.error('Failed to export tile PNG:', error);
    await showAlert('Could not export this tile as a PNG.');
  }
}

function TileProperties({ tile, isLocked, onToggleLock }) {
  const [flags, setFlags] = useState(state.tileFlags[tile.id] || {});
  const [animFrames, setAnimFrames] = useState(state.tileAnimations[tile.id] || []);
  const [speed, setSpeed] = useState(state.tileAnimSpeed[tile.id] || 150);
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [metadataCopyStatus, setMetadataCopyStatus] = useState('Copy');

  const commitConfig = () => {
    commit('TILE_CONFIG_UPDATE', {
      flags: state.tileFlags,
      animations: state.tileAnimations,
      speeds: state.tileAnimSpeed
    });
  };

  useEffect(() => {
    const interval = setInterval(() => {
      // Keep the editor from doing animation-driven component updates while
      // the game preview is running in its modal iframe.
      if (document.getElementById('modal-overlay')) return;
      if (animFrames.length > 0) {
        const now = Date.now();
        let totalDur = 0;
        const resolved = animFrames.map(f => {
          const d = (typeof f === 'object' ? f.duration : speed) || 150;
          totalDur += d;
          return d;
        });
        const cycle = now % totalDur;
        let elapsed = 0;
        for (let i = 0; i < resolved.length; i++) {
          elapsed += resolved[i];
          if (cycle < elapsed) {
            setActiveFrameIdx(i);
            break;
          }
        }
      }
    }, 50);
    return () => clearInterval(interval);
  }, [animFrames, speed]);

  const allFlags = [
    { key: 'solid', label: 'Solid (blocks movement)', default: true },
    { key: 'deadly', label: 'Deadly (kills player)' },
    { key: 'passThrough', label: 'Pass-Through (top only)' },
    { key: 'climbable', label: 'Climbable (ladder)' },
    { key: 'liquid', label: 'Liquid (water / lava behavior)' },
    { key: 'goal', label: 'Goal (complete level on touch)' },
    { key: 'breakable', label: 'Breakable' },
    { key: 'animated', label: 'Animated (use anim frames)' },
  ];

  const toggleFlag = (key, def) => {
    const newFlags = { ...flags, [key]: flags[key] !== undefined ? !flags[key] : !def };
    state.tileFlags[tile.id] = newFlags;
    setFlags(newFlags);
    commitConfig();
    doRender();
  };

  const setShape = (shape) => {
    const newFlags = { ...flags, shape };
    state.tileFlags[tile.id] = newFlags;
    setFlags(newFlags);
    commitConfig();
    doRender();
  };

  const setVerticalAlign = (verticalAlign) => {
    const newFlags = { ...flags, verticalAlign };
    state.tileFlags[tile.id] = newFlags;
    setFlags(newFlags);
    commitConfig();
    doRender();
  };

  const addAnimFrame = () => {
    const paletteTile = state.selectedTile;
    if (!paletteTile) return;
    const current = animFrames.map(f => (typeof f === 'object' ? { ...f } : { id: f, duration: speed }));
    const newFrames = [...current, { id: paletteTile.id, duration: speed }];
    state.tileAnimations[tile.id] = newFrames;
    setAnimFrames(newFrames);
    commitConfig();
    doRender();
  };

  const removeAnimFrame = (idx) => {
    const newFrames = [...animFrames];
    newFrames.splice(idx, 1);
    if (newFrames.length === 0) {
      delete state.tileAnimations[tile.id];
      setAnimFrames([]);
    } else {
      state.tileAnimations[tile.id] = newFrames;
      setAnimFrames(newFrames);
    }
    commitConfig();
    doRender();
  };

  const moveAnimFrame = (idx, dir) => {
    const newFrames = [...animFrames];
    const target = idx + dir;
    if (target < 0 || target >= newFrames.length) return;
    [newFrames[idx], newFrames[target]] = [newFrames[target], newFrames[idx]];
    state.tileAnimations[tile.id] = newFrames;
    setAnimFrames(newFrames);
    commitConfig();
    doRender();
  };

  const updateSpeed = (val) => {
    const s = parseInt(val) || 150;
    state.tileAnimSpeed[tile.id] = s;
    setSpeed(s);
    commitConfig();
  };

  const sprite = state.sprites.find(s => s.id === tile.spriteId);
  const sourceTile = tile.tile;
  const exportTile = state.selectedTile || tile;
  const exportSprite = state.sprites.find(s => s.id === exportTile.spriteId) || sprite;
  const sharedNames = sprite ? sprite.tiles
    .filter(t => t.sx === sourceTile.sx && t.sy === sourceTile.sy && t.sw === sourceTile.sw && t.sh === sourceTile.sh)
    .map(t => t.id) : [sourceTile.id];
  const copySpriteMetadata = async () => {
    const imagePath = sprite?.dataUrl?.split('/').pop() || 'unknown';
    const quote = value => JSON.stringify(String(value));
    const metadata = [
      `'@imagePath': ${quote(imagePath)}`,
      `'@name': ${quote(sharedNames.join(', '))}`,
      `'@x': '${sourceTile.sx}'`,
      `'@y': '${sourceTile.sy}'`,
      `'@width': '${sourceTile.sw}'`,
      `'@height': '${sourceTile.sh}'`
    ].join('\n');
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(metadata);
        copied = true;
      }
    } catch {}
    if (!copied) {
      const textarea = document.createElement('textarea');
      textarea.value = metadata;
      textarea.setAttribute('readonly', '');
      textarea.style.cssText = 'position:fixed;left:-10000px;top:0;opacity:0;';
      document.body.appendChild(textarea);
      textarea.select();
      try { copied = document.execCommand('copy'); } catch {}
      textarea.remove();
    }
    setMetadataCopyStatus(copied ? 'Copied' : 'Copy failed');
  };

  return html`
    <div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <div style="font-weight:700; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
          Tile: ${tile.name}
        </div>
        <button 
          class=${`small-btn ${isLocked ? 'accent' : ''}`} 
          onClick=${onToggleLock}
          title=${isLocked ? "Unlock subject" : "Lock subject for animation editing"}
          style="padding: 2px 6px;"
        >
          ${isLocked ? '\u{1F512}' : '\u{1F513}'}
        </button>
      </div>
      
      <div style="margin-bottom:12px; background:var(--surface3); border:1px solid var(--border); border-radius:4px; padding:6px; font-family:'Space Mono', monospace; font-size:10px; line-height:1.4;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;font-family:'Noto Sans',sans-serif;">
          <div style="color:var(--text-dim);text-transform:uppercase;font-size:9px;">Sprite Metadata</div>
          <button class="small-btn" onClick=${copySpriteMetadata} title="Copy Sprite Metadata" aria-live="polite" style="padding:2px 7px;font-size:9px;">${metadataCopyStatus}</button>
        </div>
        <div style="overflow-x:auto; white-space:nowrap; scrollbar-width:none;">
          <div title="Source texture file"><span style="color:var(--accent);">@imagePath:</span> ${sprite?.dataUrl?.split('/').pop() || 'unknown'}</div>
          <div title="YAML name(s) for this coordinate"><span style="color:var(--accent);">@name:</span> ${sharedNames.join(', ')}</div>
          <div><span style="color:var(--accent);">@x:</span> ${sourceTile.sx} <span style="color:var(--accent); margin-left:8px;">@y:</span> ${sourceTile.sy}</div>
          <div><span style="color:var(--accent);">@width:</span> ${sourceTile.sw} <span style="color:var(--accent); margin-left:8px;">@height:</span> ${sourceTile.sh}</div>
        </div>
      </div>
      <button
        class="small-btn accent"
        style="width:100%; margin-bottom:12px;"
        disabled=${!exportSprite?.img}
        onClick=${() => exportTileAsPng(exportTile, exportSprite)}
        title="Download the selected tile as a transparent PNG"
      >
        Export Tile PNG
      </button>
      
      ${Number(sourceTile.sw) !== Number(sourceTile.sh) && html`
        <div style="margin:10px 0 12px;">
          <div style="font-weight:600;font-size:11px;color:#aaa;text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px;">Tile Alignment</div>
          <select
            value=${flags.verticalAlign || 'top'}
            onChange=${e => setVerticalAlign(e.target.value)}
            style="width:100%;background:#222;border:1px solid #333;color:#e8e8e8;padding:4px;border-radius:3px;font-size:12px;"
          >
            <option value="center">Center</option>
            <option value="top">Top-align</option>
            <option value="bottom">Bottom-align</option>
          </select>
        </div>
      `}
      <div style="font-weight:600;font-size:11px;color:#aaa;text-transform:uppercase;letter-spacing:.5px;margin:10px 0 6px;">Tile Behavior</div>
      ${allFlags.map(f => html`
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
          <input 
            type="checkbox" 
            id=${`flag-${f.key}`} 
            checked=${flags[f.key] !== undefined ? flags[f.key] : (f.default || false)} 
            onInput=${() => toggleFlag(f.key, f.default)}
          />
          <label for=${`flag-${f.key}`} style="font-size:12px;">${f.label}</label>
        </div>
      `)}

      <div style="font-weight:600;font-size:11px;color:#aaa;text-transform:uppercase;letter-spacing:.5px;margin:10px 0 6px;">Collision Shape</div>
      <select 
        value=${flags.shape || 'box'} 
        onChange=${e => setShape(e.target.value)}
        style="width:100%;background:#222;border:1px solid #333;color:#e8e8e8;padding:4px;border-radius:3px;font-size:12px;margin-bottom:10px;"
      >
        <option value="box">Box (Square)</option>
        <option value="slope_up">Slope Up (\u25E2)</option>
        <option value="slope_down">Slope Down (\u25E3)</option>
        <option value="slope_up_ceil">Slope Up Ceiling (\u25E5)</option>
        <option value="slope_down_ceil">Slope Down Ceiling (\u25E4)</option>
        <option value="half_box_horizontal_top">Half-Box Horizontal Top</option>
        <option value="half_box_horizontal_bottom">Half-Box Horizontal Bottom</option>
        <option value="half_box_vertical_left">Half-Box Vertical Left</option>
        <option value="half_box_vertical_right">Half-Box Vertical Right</option>
        <option value="circle">Circle / Rounded</option>
      </select>

      <div style="font-weight:600;font-size:11px;color:#aaa;text-transform:uppercase;letter-spacing:.5px;margin:10px 0 6px;">Animation Timeline</div>
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px;font-size:12px;">
        <label style="color:#aaa;font-size:11px;">Speed (ms):</label>
        <input 
          type="number" 
          value=${speed} 
          min="20" max="5000" 
          style="width:70px;background:#222;border:1px solid #333;color:#e8e8e8;padding:2px 4px;border-radius:3px;font-size:12px;"
          onInput=${e => updateSpeed(e.target.value)}
        />
      </div>

      <div style="display:flex; flex-direction:column; gap:4px; margin-bottom:12px; max-height:200px; overflow-y:auto; background:var(--surface3); padding:4px; border-radius:4px;">
        ${animFrames.length === 0 ? html`
          <div style="font-size:11px; color:#666; text-align:center; padding:10px;">No frames. Select tiles in palette and click Add.</div>
        ` : animFrames.map((frame, idx) => {
          const fId = typeof frame === 'object' ? frame.id : frame;
          const fDur = typeof frame === 'object' ? frame.duration : speed;
          const isActive = idx === activeFrameIdx;
          return html`
            <div style=${`display:flex; align-items:center; gap:8px; padding:4px; background:${isActive ? 'var(--surface)':'var(--surface2)'}; border:1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}; border-radius:3px; transition: background 0.1s;`}>
              <div style=${`width:24px; height:24px; background:var(--bg); border-radius:2px; display:flex; align-items:center; justify-content:center; font-size:10px; color:${isActive ? 'var(--accent)' : '#888'}; font-weight:${isActive?'bold':'normal'};`}>
                 ${idx + 1}
              </div>
              <div style="flex:1; display:flex; flex-direction:column; min-width:0;">
                <span style="font-size:9px; color:#aaa; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${fId}</span>
                <div style="display:flex; align-items:center; gap:4px;">
                  <span style="font-size:8px; color:var(--text-dim);">Duration:</span>
                  <input 
                    type="number" 
                    value=${fDur} 
                    style="width:45px; height:14px; font-size:9px; background:#111; border:none; color:var(--accent); padding:0 2px;"
                    onInput=${e => {
                      const newFrames = [...animFrames];
                      if (typeof newFrames[idx] !== 'object') newFrames[idx] = { id: newFrames[idx], duration: speed };
                      newFrames[idx].duration = parseInt(e.target.value) || 10;
                      state.tileAnimations[tile.id] = newFrames;
                      setAnimFrames(newFrames);
                    }}
                  />
                </div>
              </div>
              <div style="display:flex; gap:2px;">
                <button class="small-btn" style="padding:0 4px;" onClick=${() => moveAnimFrame(idx, -1)}>\u25B2</button>
                <button class="small-btn" style="padding:0 4px;" onClick=${() => moveAnimFrame(idx, 1)}>\u25BC</button>
                <button class="small-btn danger" style="padding:0 4px;" onClick=${() => removeAnimFrame(idx)}>\u2715</button>
              </div>
            </div>
          `;
        })}
      </div>

      <button class="small-btn accent" style="width:100%;" onClick=${addAnimFrame}>
        + Add ${state.selectedTile?.id === tile.id ? 'Self' : 'Selected'} as Frame
      </button>
      ${animFrames.length > 0 && html`
        <button class="small-btn danger" style="width:100%; margin-top:6px;" onClick=${async () => { if (await askConfirm('Clear all frames?', { okLabel: 'Clear', danger: true })) { state.tileAnimations[tile.id] = []; setAnimFrames([]); doRender(); } }}>\u2715 Clear Timeline</button>
      `}
    </div>
  `;
}

function EntityProperties({ ent }) {
  const [, setThumbTick] = useState(0);
  useEffect(() => events.on('thumbs-changed', () => setThumbTick(n => n + 1)), []);
  const stypes = { 
    spawnpoint: ['player', 'player_handheld', 'player_stomper'],
    enemy: ['goomba','koopa','spiny','piranha','stomper_walker','stomper_flyer','custom'], 
    item: [
      'coin_gold','coin_silver','coin_bronze',
      'gem_blue','gem_green','gem_red','gem_yellow',
      'stomper_gem','stomper_sapphire',
      'heart','star','bomb',
      'key_blue','key_green','key_red','key_yellow',
      'mushroom','fire_flower','1up','custom'
    ],
    obstacle: ['spring', 'lever', 'switch', 'custom_lever', 'custom_switch', 'stomper_spikes', 'stomper_spikes_down', 'stomper_spikes_left', 'stomper_spikes_right', 'stomper_spike_block', 'stomper_spike_block_up', 'stomper_spike_block_down', 'stomper_spike_block_left', 'stomper_spike_block_right', 'stomper_bridge_platform', 'stomper_shooting_block', 'stomper_shooting_block_up', 'stomper_shooting_block_down', 'stomper_shooting_block_left', 'stomper_shooting_block_right', 'stomper_crate', 'stomper_breakable_brick'],
    npc: ['friendly','shopkeeper','quest_giver'], 
    goalpost: ['goal_flag', 'save_point', 'pf_save_point', 'pf_trophy', 'bonus_door', 'locked_door', 'paired_door', 'exit_sign', 'stomper_door'],
    decoration: ENTITY_DEFS.filter(def => def.type === 'decoration').map(def => def.subtype),
    logic: ['enemy_spawner', 'npc_spawner', 'enemy_wrap_h', 'enemy_wrap_v', 'player_wrap_h', 'player_wrap_v']
  };
  const options = stypes[ent.type] || ['custom'];

  const updateEnt = (changes) => commit('ENTITY_UPDATE', { id: ent.id, changes });

  const deleteEnt = () => {
    commit('ENTITY_DELETE', ent.id);
    state.selectedObject = null;
    events.emit('selection-changed', null);
  };

  const assignTile = () => {
    if (state.selectedTile) {
      updateEnt({ tileId: state.selectedTile.id });
    }
  };

  const updateProp = (k, v) => updateEnt({ props: { ...ent.props, [k]: v } });
  // Writes several props in one commit; separate updateProp calls would each spread the same stale ent.props.
  const updateProps = (changes) => updateEnt({ props: { ...ent.props, ...changes } });
  const showSpriteAlignment = hasNonCellSizedEntitySprite(ent, state.sprites, state.map.tileSize);
  const verticalAlign = getEntityVerticalAlign(ent);
  const fxBindings = ent.props.fxBindings || {};
  const fxChoices = Object.entries(state.fxAnimations || {})
    .filter(([, animation]) => Array.isArray(animation.frames) && animation.frames.length)
    .sort(([a], [b]) => a.localeCompare(b));
  const defaultFx = event => {
    const subtypeDefaults = state.entityFxDefaults?.[ent.subtype] || {};
    if (Object.prototype.hasOwnProperty.call(subtypeDefaults, event)) {
      return subtypeDefaults[event] && subtypeDefaults[event] !== '__none__' ? subtypeDefaults[event] : '';
    }
    const typeDefault = state.entityFxDefaults?.[ent.type]?.[event];
    if (typeDefault) return typeDefault !== '__none__' ? typeDefault : '';
    const projectDefault = state.entityFxDefaults?.__project__?.[event];
    return projectDefault && projectDefault !== '__none__' ? projectDefault : '';
  };
  const setFxDefault = (event, animationId) => {
    const key = ent.subtype || ent.type;
    const nextDefaults = {
      ...state.entityFxDefaults,
      [key]: { ...(state.entityFxDefaults?.[key] || {}), [event]: animationId || null }
    };
    commit('ENTITY_FX_DEFAULTS_UPDATE', nextDefaults);
  };
  // Sound drop-down: project sounds first, then pre-packaged library sounds not yet added.
  // Picking a library sound adds it to the project, then assigns it.
  const chooseSound = (key, value) => {
    if (value.startsWith('lib:')) {
      const id = value.slice(4);
      const entry = getPrepackagedSfx().find(item => item.id === id);
      if (!entry) return;
      if (!state.sounds.some(sound => sound.id === id)) {
        commit('SOUND_UPDATE', [...state.sounds, { ...entry, license: entry.license ? { ...entry.license } : undefined }]);
      }
      updateProp(key, id);
      return;
    }
    updateProp(key, value || null);
  };
  const soundSelect = (key, label) => {
    // PR35.4: an assignment whose sound is gone stays visible, marked as missing.
    const current = ent.props[key] || '';
    const dangling = current && !state.sounds.some(sound => String(sound.id) === String(current));
    const addedIds = new Set(state.sounds.map(sound => sound.id));
    const libraryByPack = new Map();
    for (const entry of getPrepackagedSfx()) {
      if (addedIds.has(entry.id)) continue;
      const list = libraryByPack.get(entry.pack) || [];
      list.push(entry);
      libraryByPack.set(entry.pack, list);
    }
    return html`
      <${PropRow} label=${label}>
        <select value=${ent.props[key] || ''} onChange=${e => chooseSound(key, e.target.value)}>
          <option value="">(none)</option>
          ${dangling && html`<option value=${current}>${soundDisplayName(current, state.sounds, state.project.soundNames)} (missing)</option>`}
          ${state.sounds.map(s => html`<option value=${s.id}>${s.name}</option>`)}
          ${[...libraryByPack].map(([pack, entries]) => html`
            <optgroup label=${'Library: ' + pack}>
              ${entries.map(entry => html`<option value=${'lib:' + entry.id}>${entry.name}</option>`)}
            </optgroup>
          `)}
        </select>
      <//>
    `;
  };
  const soundHint = html`
    <div style="font-size:11px;color:#aaa;margin-top:4px;">Sounds can be added or created in the Sound Designer.</div>
    <button class="small-btn" style="margin-top:4px;width:100%;" onClick=${() => events.emit('ui-request-view', 'sound')}>Open Sound Designer</button>
  `;
  // Respawn controls for respawning platforms and enemies. Blank time keeps the default (placeholder).
  const respawnRows = defaultSeconds => html`
    ${ent.props.respawn && html`
      <${PropRow} label="Respawn Time (s)">
        <input type="number" min="0" step="0.5" placeholder=${String(defaultSeconds)} value=${ent.props.respawnTime ?? ''} onChange=${e => updateProp('respawnTime', e.target.value === '' ? '' : parseFloat(e.target.value))} />
      <//>
      <${PropRow} label="Respawn FX">
        <select value=${ent.props.respawnFx || '__none__'} onChange=${e => updateProp('respawnFx', e.target.value === '__none__' ? null : e.target.value)}>
          <option value="__none__">None</option>
          ${fxChoices.map(([id]) => html`<option value=${id}>${id}</option>`)}
        </select>
      <//>
      ${soundSelect('respawnSoundId', 'Respawn Sound')}
      ${soundHint}
    `}
  `;

  const setFxOverride = (event, value) => {
    const nextBindings = { ...fxBindings };
    if (value === '__default__') delete nextBindings[event];
    else nextBindings[event] = value === '__none__' ? '__none__' : value;
    updateProp('fxBindings', nextBindings);
  };

  return html`
    <div>
      <div style="display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:8px;font-size:12px;">
        ${ent.tileId && tileThumbUrl(ent.tileId) && html`<img src=${tileThumbUrl(ent.tileId)} alt="" style="width:32px;height:32px;image-rendering:pixelated;flex:none;" />`}
        <span>Entity: ${ent.type}</span>
      </div>
      <${PropRow} label="ID">
        <span style="font-size:10px;color:#888;">${ent.id}</span>
      <//>
      <${PropRow} label="Subtype">
        <select value=${ent.subtype} onChange=${e => updateEnt({ subtype: e.target.value })}>
          ${options.map(o => html`<option value=${o}>${o}</option>`)}
        </select>
      <//>
      <${PropRow} label="Name">
        <input type="text" value=${ent.props.name || ''} onInput=${e => updateProp('name', e.target.value)} />
      <//>
      ${(showSpriteAlignment || ent.subtype === 'pf_saw_loop' || ent.subtype === 'pf_saw_oscillate' || ent.subtype === 'rr_saw' || ent.subtype === 'rr_saw_b' || ent.subtype === 'rr_saw_loop' || ent.subtype === 'rr_saw_b_loop') && html`
        <${PropRow} label="Alignment">
          <select value=${verticalAlign} onChange=${e => updateProp('verticalAlign', e.target.value)}>
            <option value="top">Top-aligned</option>
            <option value="center">Center-aligned</option>
            <option value="bottom">Bottom-aligned</option>
          </select>
        <//>
      `}

      <div style="margin:10px 0;padding:8px;background:var(--surface2);border-radius:5px;">
        <div style="font-weight:700;font-size:11px;margin-bottom:6px;">Optional FX</div>
        ${FX_BINDING_EVENTS.map(([event, label]) => {
          const isOverridden = Object.prototype.hasOwnProperty.call(fxBindings, event);
          const value = isOverridden ? (fxBindings[event] || '__none__') : '__default__';
          return html`<${PropRow} label=${label}>
            <div style="display:flex;gap:4px;min-width:0;">
              <select style="min-width:0;flex:1;" value=${value} onChange=${e => setFxOverride(event, e.target.value)}>
                <option value="__default__">Type default${defaultFx(event) ? ` (${defaultFx(event)})` : ' (none)'}</option>
                <option value="__none__">None</option>
                ${fxChoices.map(([id]) => html`<option value=${id}>${id}</option>`)}
              </select>
              <button class="small-btn" title="Use this sequence as the subtype default" onClick=${() => {
                const selected = value === '__default__' ? defaultFx(event) : value === '__none__' ? '' : value;
                setFxDefault(event, selected || '__none__');
              }}>Default</button>
            </div>
          <//>`;
        })}
      </div>

      ${ent.subtype === 'spring' ? html`
        <${PropRow} label="Initial State">
          <select value=${ent.props.state || 'ready'} onChange=${e => updateProp('state', e.target.value)}>
            <option value="ready">Ready (Set)</option>
            <option value="sprung">Sprung (Need Reset)</option>
          </select>
        <//>
      ` : null}

      ${ent.subtype === 'conveyor' ? html`
        <${PropRow} label="Direction">
          <select value=${ent.props.conveyorDirection || (ent.tileId?.includes('_rot90') ? 'down' : ent.tileId?.includes('_rot180') ? 'left' : ent.tileId?.includes('_rot270') ? 'up' : 'right')} onChange=${e => updateProp('conveyorDirection', e.target.value)}>
            <option value="right">Right</option>
            <option value="left">Left</option>
            ${ent.props.kenneyPixelPlatformerConveyorSet ? null : html`
              <option value="down">Down</option>
              <option value="up">Up</option>
            `}
          </select>
        <//>
        <${PropRow} label="Speed (px/s)">
          <input type="range" min="0" max="300" step="10" value=${ent.props.speed ?? 80} onInput=${e => updateProp('speed', parseInt(e.target.value))} />
          <input type="number" min="0" max="600" value=${ent.props.speed ?? 80} style="width:60px;" onInput=${e => updateProp('speed', parseInt(e.target.value))} />
        <//>
      ` : null}

      ${(ent.subtype === 'coin_block' || ent.subtype === 'heart_block' || ent.subtype === 'enemy_block' || ent.subtype === 'yellow_block' || ent.subtype?.startsWith('switch_block_') || ent.subtype?.startsWith('lock_block_')) ? html`
        ${(ent.subtype === 'coin_block' || ent.subtype === 'heart_block' || ent.subtype === 'enemy_block' || ent.subtype === 'yellow_block') && html`
          <${PropRow} label=${ent.subtype === 'coin_block' ? "Coins" : (ent.subtype === 'heart_block' ? "Hearts" : "Hits")}>
            <input type="number" min="1" max="99" value=${ent.props.hits ?? 1} onInput=${e => updateProp('hits', parseInt(e.target.value) || 1)} />
          <//>
        `}
        ${isContentBlockSubtype(ent.subtype) && html`
          <${PropRow} label="Contents">
            <select value=${ent.props.contents || ''} onChange=${e => updateProp('contents', e.target.value)}>
              <option value="">Default (${BLOCK_VARIANTS.find(v => v.id === ent.tileId)?.label || 'Interaction Sheet'})</option>
              ${CONTENT_GROUPS.map(group => html`
                <optgroup label=${group.label}>
                  ${group.options.map(([value, label]) => html`<option value=${value}>${label}</option>`)}
                </optgroup>
              `)}
            </select>
          <//>
          <${ContentOptions} value=${ent.props.contents || ''} options=${ent.props.contentsProps || {}} levels=${state.project.levels || []} onChange=${v => updateProp('contentsProps', v)} />
        `}
        ${CRATE_SUBTYPES.includes(ent.subtype) && html`
          <${PropRow} label="Contents">
            <select value=${ent.props.contents || ''} onChange=${e => updateProp('contents', e.target.value)}>
              <option value="">Default (${BLOCK_VARIANTS.find(v => v.id === ent.tileId)?.label || 'Interaction Sheet'})</option>
              ${DROP_ITEMS.map(([value, label]) => html`<option value=${value}>${label}</option>`)}
            </select>
          <//>
        `}
        ${ent.subtype === 'enemy_block' && html`
          <${PropRow} label="Enemy">
            <select value=${ent.props.enemyType || 'goomba'} onChange=${e => updateProp('enemyType', e.target.value)}>
              ${ENTITY_DEFS
                .filter(d => d.type === 'enemy')
                .map(d => html`<option value=${d.subtype}>${d.label}</option>`)
              }
            </select>
          <//>
        `}
        ${ent.subtype?.startsWith('lock_block_') && html`
          <${PropRow} label="Key Color">
            <select value=${ent.props.keyColor || 'blue'} onChange=${e => updateProp('keyColor', e.target.value)}>
              ${['blue', 'green', 'red', 'yellow'].map(c => html`<option value=${c}>${c}</option>`)}
            </select>
          <//>
        `}
      ` : null}

      ${(ent.subtype === 'brown_plank_crate' || ent.subtype === 'brown_planks_crate' || ent.subtype === 'brown_crate') && html`
        <${PropRow} label="Contents (Powerup)">
          <select value=${ent.props.contents || ''} onChange=${e => updateProp('contents', e.target.value)}>
            <option value="">(None)</option>
            ${POWERUP_OPTIONS.map(([v, l]) => html`<option value=${v}>${l}</option>`)}
          </select>
        <//>
      `}
      ${ent.subtype === 'brown_warning_crate' && html`
        <${PropRow} label="Contains Enemy">
          <select value=${ent.props.enemyType || 'slime_normal'} onChange=${e => updateProp('enemyType', e.target.value)}>
            ${ENTITY_DEFS.filter(d => d.type === 'enemy').map(d => html`<option value=${d.subtype}>${d.label}</option>`)}
          </select>
        <//>
      `}
      ${ent.subtype === 'stomper_crate' && html`
        <${PropRow} label="Gems Spawn">
          <input type="number" min="0" max="20" value=${ent.props.gemsSpawn ?? 3} onInput=${e => updateProp('gemsSpawn', Math.max(0, parseInt(e.target.value) || 0))} />
        <//>
      `}
      ${ent.subtype?.startsWith('stomper_shooting_block') && html`
        ${ent.subtype === 'stomper_shooting_block' && html`<${PropRow} label="Fires Toward"><select value=${ent.props.direction ?? -1} onChange=${e => updateProp('direction', Number(e.target.value))}><option value="-1">Left</option><option value="1">Right</option></select><//>`}
        <${PropRow} label="Projectile Speed">
          <input type="number" min="20" max="600" value=${ent.props.speed ?? 120} onInput=${e => updateProp('speed', parseInt(e.target.value) || 120)} />
        <//>
        <${PropRow} label="Shot Interval (s)">
          <input type="number" min="0.2" step="0.1" value=${ent.props.interval ?? 3} onInput=${e => updateProp('interval', Math.max(0.2, parseFloat(e.target.value) || 3))} />
        <//>
      `}
      ${ent.subtype?.startsWith('stomper_spike_block') && html`
        <${PropRow} label="Cycle (s)">
          <input type="number" min="0.5" step="0.1" value=${ent.props.cycleDuration ?? 2} onInput=${e => updateProp('cycleDuration', Math.max(0.5, parseFloat(e.target.value) || 2))} />
        <//>
      `}

      ${(ent.subtype === 'lever' || ent.subtype === 'custom_lever') ? html`
        <div>
          <${PropRow} label="Position">
            <select value=${ent.props.position || 'middle'} onChange=${e => {
              const pos = e.target.value;
              updateProp('position', pos);
              
              if (!ent.props.isCustom) {
                // Update default visual tile preview
                let tid = 'lever';
                if (ent.props.kenneyPixelPlatformerLever) {
                  tid = { left: 'kenney-pixel-platformer-16:Level-Left', middle: 'kenney-pixel-platformer-16:Lever-Middle', right: 'kenney-pixel-platformer-16:lever-Right' }[pos] || tid;
                } else if (pos === 'left') tid = 'lever_left';
                else if (pos === 'right') tid = 'lever_right';
                updateEnt({ tileId: tid });
              } else {
                // For custom levers, swap between user-assigned tile IDs
                const mapping = { middle: ent.tileId, left: ent.props.tileIdLeft, right: ent.props.tileIdRight };
                if (mapping[pos]) updateEnt({ tileId: mapping[pos] });
              }
            }}>
              <option value="middle">Middle</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
            </select>
          <//>

          ${ent.props.isCustom && html`
            <div style="background:var(--surface3); padding:8px; border-radius:4px; margin:8px 0; display:flex; flex-direction:column; gap:4px;">
              <div style="font-size:10px; color:var(--text-dim); text-transform:uppercase;">Custom Sprites</div>
              <button class="small-btn" onClick=${() => { if(state.selectedTile) updateEnt({ tileId: state.selectedTile.id }); }}>Set Middle (Default)</button>
              <button class="small-btn" onClick=${() => { if(state.selectedTile) updateProp('tileIdLeft', state.selectedTile.id); }}>Set Left Sprite</button>
              <button class="small-btn" onClick=${() => { if(state.selectedTile) updateProp('tileIdRight', state.selectedTile.id); }}>Set Right Sprite</button>
            </div>
          `}

          <${PropRow} label="Target Flag">
            <input type="text" value=${ent.props.targetFlag || ''} onInput=${e => updateProp('targetFlag', e.target.value)} placeholder="e.g. secret_door_open" />
          <//>
          <${PropRow} label="Behavior">
            <select value=${ent.props.behavior || 'rotate_level'} onChange=${e => updateProp('behavior', e.target.value)}>
              <option value="rotate_level">Rotate Level</option>
              <option value="conveyor">Change Conveyor Direction</option>
            </select>
          <//>
          ${(ent.props.behavior || 'rotate_level') === 'conveyor' ? html`
            <${PropRow} label="Target Conveyor">
              <select value=${ent.props.targetConveyorId || ''} onChange=${e => updateProp('targetConveyorId', e.target.value)}>
                <option value="">Choose conveyor...</option>
                ${(state.map.entities || []).filter(e => e.subtype === 'conveyor').map(conveyor => html`
                  <option value=${conveyor.id}>${conveyor.props?.name || conveyor.id}</option>
                `)}
              </select>
            <//>
            <${PropRow} label="Turn Direction">
              <select value=${ent.props.conveyorTurnDirection || 'clockwise'} onChange=${e => updateProp('conveyorTurnDirection', e.target.value)}>
                <option value="clockwise">Clockwise 90°</option>
                <option value="counterclockwise">Counter-clockwise 90°</option>
              </select>
            <//>
          ` : html`<${LevelRotationProperties} ent=${ent} updateProp=${updateProp} />`}
          <div style="font-size:10px; color:var(--text-dim); margin-top:8px;">Valid Positions:</div>
          <div style="display:flex; gap:8px; margin-top:4px;">
            ${['middle','left','right'].map(p => html`
              <label style="display:flex; align-items:center; gap:4px; font-size:11px;">
                <input 
                  type="checkbox" 
                  checked=${(ent.props.validPositions || []).includes(p)} 
                  onChange=${e => {
                    const current = ent.props.validPositions || [];
                    const next = e.target.checked ? [...current, p] : current.filter(x => x !== p);
                    updateProp('validPositions', next);
                  }}
                />
                ${p}
              </label>
            `)}
          </div>
        </div>
      ` : null}

      ${(ent.subtype === 'switch' || ent.subtype === 'custom_switch') ? html`
        <div>
          ${!ent.props.isCustom && html`
            <${PropRow} label="Color">
              <select value=${ent.props.color || 'blue'} onChange=${e => {
                const color = e.target.value;
                updateProp('color', color);
                updateEnt({ tileId: ent.props.kenney16SpriteSet === 'switch'
                  ? color + '-switch' + (ent.props.kenney16SwitchVariant === 'b' ? '-b' : '') + (ent.props.pressed ? '-down' : '')
                  : 'switch_' + color + (ent.props.pressed ? '_pressed' : '') });
              }}>
                <option value="blue">Blue</option>
                <option value="green">Green</option>
                <option value="red">Red</option>
                <option value="yellow">Yellow</option>
              </select>
            <//>
          `}
          <${PropRow} label="State">
            <select value=${ent.props.pressed ? 'pressed' : 'ready'} onChange=${e => {
              const isPressed = e.target.value === 'pressed';
              updateProp('pressed', isPressed);
              
              if (!ent.props.isCustom) {
                const color = ent.props.color || 'blue';
                updateEnt({ tileId: ent.props.kenney16SpriteSet === 'switch'
                  ? color + '-switch' + (ent.props.kenney16SwitchVariant === 'b' ? '-b' : '') + (isPressed ? '-down' : '')
                  : 'switch_' + color + (isPressed ? '_pressed' : '') });
              } else {
                const mapping = { ready: ent.props.tileIdReady, pressed: ent.props.tileIdPressed };
                const tid = isPressed ? ent.props.tileIdPressed : (ent.props.tileIdReady || ent.tileId);
                if (tid) updateEnt({ tileId: tid });
              }
            }}>
              <option value="ready">Ready</option>
              <option value="pressed">Pressed</option>
            </select>
          <//>
          
          ${ent.props.isCustom && html`
            <div style="background:var(--surface3); padding:8px; border-radius:4px; margin:8px 0; display:flex; flex-direction:column; gap:4px;">
              <div style="font-size:10px; color:var(--text-dim); text-transform:uppercase;">Custom Sprites</div>
              <button class="small-btn" onClick=${() => { if(state.selectedTile) updateProp('tileIdReady', state.selectedTile.id); }}>Set Ready Sprite</button>
              <button class="small-btn" onClick=${() => { if(state.selectedTile) updateProp('tileIdPressed', state.selectedTile.id); }}>Set Pressed Sprite</button>
            </div>
          `}
          <${PropRow} label="Persistent">
            <input type="checkbox" checked=${ent.props.persistent} onChange=${e => updateProp('persistent', e.target.checked)} />
          <//>
          <${PropRow} label="Target Flag">
            <input type="text" value=${ent.props.targetFlag || ''} onInput=${e => updateProp('targetFlag', e.target.value)} />
          <//>
          <${PropRow} label="Behavior">
            <select value=${ent.props.behavior || 'switch_blocks'} onChange=${e => updateProp('behavior', e.target.value)}>
              <option value="switch_blocks">Toggle Switch Blocks</option>
              <option value="rotate_level">Rotate Level</option>
            </select>
          <//>
          ${(ent.props.behavior || 'switch_blocks') === 'rotate_level' &&
            html`<${LevelRotationProperties} ent=${ent} updateProp=${updateProp} />`}
        </div>
      ` : null}

      ${ent.subtype === 'moving_platform' && html`
        <div>
          <${PropRow} label="Speed">
            <input type="range" min="0.1" max="5" step="0.1" value=${ent.props.speed || 0.5} onInput=${e => updateProp('speed', parseFloat(e.target.value))} />
            <input type="number" step="0.1" value=${ent.props.speed || 0.5} style="width:50px;" onInput=${e => updateProp('speed', parseFloat(e.target.value))} />
          <//>
          <${PropRow} label="Distance (Cells)">
            <input type="number" min="1" max="50" value=${ent.props.range || 4} onInput=${e => updateProp('range', parseInt(e.target.value))} />
          <//>
          <${PropRow} label="Axis">
            <select value=${ent.props.axis || 'horizontal'} onChange=${e => {
              const val = e.target.value;
              updateProps({ axis: val, startDir: val === 'horizontal' ? 'right' : 'down' });
            }}>
              <option value="horizontal">Left/Right</option>
              <option value="vertical">Up/Down</option>
            </select>
          <//>
          <${PropRow} label="Start Dir">
            <select value=${ent.props.startDir} onChange=${e => updateProp('startDir', e.target.value)}>
              ${ent.props.axis === 'vertical' ? html`
                <option value="down">Down</option>
                <option value="up">Up</option>
              ` : html`
                <option value="right">Right</option>
                <option value="left">Left</option>
              `}
            </select>
          <//>
        </div>
      `}

      ${ent.subtype === 'pf_saw_oscillate' && html`
        <div>
          <${PropRow} label="Distance (Cells)">
            <input type="number" min="1" max="50" value=${ent.props.range || 4} onInput=${e => updateProp('range', parseInt(e.target.value))} />
          <//>
          <${PropRow} label="Axis">
            <select value=${ent.props.axis || 'horizontal'} onChange=${e => updateProp('axis', e.target.value)}>
              <option value="horizontal">Left/Right</option>
              <option value="vertical">Up/Down</option>
            </select>
          <//>
          <${PropRow} label="Speed">
            <input type="number" min="0.1" max="20" step="0.1" value=${ent.props.speed || 2} onInput=${e => updateProp('speed', parseFloat(e.target.value))} />
          <//>
        </div>
      `}
      ${(ent.subtype === 'rr_saw' || ent.subtype === 'rr_saw_b') && html`
        <${PropRow} label="Axis">
          <select value=${ent.props.motion || 'stationary'} onChange=${e => updateProp('motion', e.target.value)}>
            <option value="stationary">Stationary</option>
            <option value="horizontal">Left/Right</option>
            <option value="vertical">Up/Down</option>
          </select>
        <//>
        <${PropRow} label="Distance (Cells)">
          <input type="number" min="1" max="50" step="0.5" value=${ent.props.pathLength || 3} onInput=${e => updateProp('pathLength', parseFloat(e.target.value))} />
        <//>
        <${PropRow} label="Speed">
          <input type="number" min="0.1" max="20" step="0.1" value=${ent.props.speed || 2} onInput=${e => updateProp('speed', parseFloat(e.target.value))} />
        <//>
        <${PropRow} label="Track Loop">
          <input type="checkbox" checked=${ent.props.trackLoop === true} onChange=${e => updateProp('trackLoop', e.target.checked)} />
        <//>
      `}
      ${(ent.subtype === 'pf_saw_loop' || ent.subtype === 'rr_saw_loop' || ent.subtype === 'rr_saw_b_loop') && html`
        <div>
          <${PropRow} label="Width (Cells)">
            ${commitOnBlurNumber({ value: ent.props.width || 4, step: 0.1, onCommit: v => updateProp('width', v) })}
          <//>
          <${PropRow} label="Height (Cells)">
            ${commitOnBlurNumber({ value: ent.props.height || 3, step: 0.1, onCommit: v => updateProp('height', v) })}
          <//>
          <${PropRow} label="Speed">
            <input type="number" min="0.1" max="30" step="0.1" value=${ent.props.speed || 3} onInput=${e => updateProp('speed', parseFloat(e.target.value))} />
          <//>
          <${PropRow} label="Track">
            <select value=${ent.props.trackVisible === false ? 'hidden' : 'visible'} onChange=${e => updateProp('trackVisible', e.target.value === 'visible')}>
              <option value="visible">Visible</option>
              <option value="hidden">Hidden</option>
            </select>
          <//>
        </div>
      `}
      ${(ent.subtype === 'pf_sand' || ent.subtype === 'pf_mud' || ent.subtype === 'pf_ice' || ent.subtype?.startsWith('rr_lava') || ent.subtype?.startsWith('k16_') || (ent.subtype === 'kpp_water' || ent.subtype === 'kpp_green_sludge') || ent.subtype?.startsWith('k11_')) && html`
        <div>
          <${PropRow} label="Width (Tiles)">
            <input type="number" min="1" max="40" value=${ent.props.width || 1} onInput=${e => updateProp('width', parseInt(e.target.value))} />
          <//>
          <${PropRow} label="Height (Tiles)">
            <input type="number" min="1" max="40" value=${ent.props.height || 1} onInput=${e => updateProp('height', parseInt(e.target.value))} />
          <//>
        </div>
      `}
      ${ent.subtype === 'pf_platform_oscillate' && html`
        <div>
          <${PropRow} label="Distance (Cells)">
            <input type="number" min="1" max="50" value=${ent.props.range || 4} onInput=${e => updateProp('range', parseInt(e.target.value))} />
          <//>
          <${PropRow} label="Axis">
            <select value=${ent.props.axis || 'horizontal'} onChange=${e => {
              const val = e.target.value;
              updateProps({ axis: val, startDir: val === 'horizontal' ? 'right' : 'down' });
            }}>
              <option value="horizontal">Left/Right</option>
              <option value="vertical">Up/Down</option>
            </select>
          <//>
          <${PropRow} label="Start Dir">
            <select value=${ent.props.startDir || (ent.props.axis === 'vertical' ? 'down' : 'right')} onChange=${e => updateProp('startDir', e.target.value)}>
              ${ent.props.axis === 'vertical' ? html`
                <option value="down">Down</option>
                <option value="up">Up</option>
              ` : html`
                <option value="right">Right</option>
                <option value="left">Left</option>
              `}
            </select>
          <//>
        </div>
      `}

      ${(ent.subtype === 'pf_spike_head' || ent.subtype === 'pf_rock_head') && html`
        <div>
          <${PropRow} label="Direction">
            <select value=${ent.props.direction || (ent.subtype === 'pf_rock_head' ? 'down' : 'right')} onChange=${e => updateProp('direction', e.target.value)}>
              <option value="up">Up</option>
              <option value="down">Down</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
            </select>
          <//>
          ${ent.subtype === 'pf_rock_head' && html`
            <${PropRow} label="Movement">
              <select value=${ent.props.movement || 'linear'} onChange=${e => updateProp('movement', e.target.value)}>
                <option value="linear">Linear</option>
                <option value="clockwise">Clockwise</option>
                <option value="counter">Counter-clockwise</option>
              </select>
            <//>
          `}
        </div>
      `}
      ${ent.subtype === 'pf_platform_falling' && html`
        <div>
          <${PropRow} label="Respawn">
            <input type="checkbox" checked=${!!ent.props.respawn} onChange=${e => updateProp('respawn', e.target.checked)} />
          <//>
          ${respawnRows(2)}
        </div>
      `}

      ${ent.subtype === 'yellow_block_ladder' && html`
        <div>
          <${PropRow} label="Ladder Height (cells)">
            <input type="number" min="1" max="20" value=${ent.props.ladderHeight || 5} onInput=${e => updateProp('ladderHeight', parseInt(e.target.value))} />
          <//>
          <${PropRow} label="Contents">
            <select value=${ent.props.contents || 'ladder'} onChange=${e => updateProp('contents', e.target.value)}>
              <option value="ladder">Ladder</option>
              <option value="coin_gold">Gold Coin</option>
              <option value="coin_silver">Silver Coin</option>
              <option value="coin_bronze">Bronze Coin</option>
              <option value="heart">Heart</option>
              <option value="1up">1-Up</option>
              <option value="mushroom">Mushroom</option>
              <option value="star">Star</option>
              <option value="bomb">Bomb</option>
            </select>
          <//>
        </div>
      `}

      ${ent.subtype === 'lava_fireball' && html`
        <div>
          <${PropRow} label="Jump Distance (cells)">
            <input
              type="number"
              min="1"
              max="12"
              step="1"
              value=${ent.props.jumpDistance ?? 3}
              onInput=${e => updateProp('jumpDistance', Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1)))}
            />
          <//>
        </div>
      `}

      ${ent.subtype === 'pop_up_spikes' && html`
        <div>
          <${PropRow} label="Trigger Distance (cells)">
            <input
              type="number"
              min="1"
              max="50"
              step="1"
              value=${ent.props.triggerRange ?? 4}
              onInput=${e => updateProp('triggerRange', Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 1)))}
            />
          <//>
          <${PropRow} label="Pop-up Speed">
            <input
              type="range"
              min="0.5"
              max="20"
              step="0.5"
              value=${ent.props.popUpSpeed ?? 10}
              onInput=${e => updateProp('popUpSpeed', parseFloat(e.target.value) || 10)}
            />
            <input
              type="number"
              min="0.5"
              max="20"
              step="0.5"
              value=${ent.props.popUpSpeed ?? 10}
              style="width:60px;"
              onInput=${e => updateProp('popUpSpeed', Math.max(0.5, Math.min(20, parseFloat(e.target.value) || 0.5)))}
            />
          <//>
        </div>
      `}

      ${ent.type === 'enemy' && html`
        <div>
          <${PropRow} label="HP">
            <input type="number" min="1" value=${ent.props.hp || 1} onInput=${e => updateProp('hp', parseInt(e.target.value))} />
          <//>
          <${PropRow} label="Speed">
            ${commitOnBlurNumber({ value: ent.props.speed || 2, step: 0.5, onCommit: v => updateProp('speed', v) })}
          <//>
          <${PropRow} label="Pattern">
            <select value=${ent.props.pattern} onChange=${e => updateProp('pattern', e.target.value)}>
              ${['walk','patrol','jump','fly','static','track'].map(p => html`<option value=${p}>${p}</option>`)}
            </select>
          <//>
          <${PropRow} label="Drops">
            <select value=${ent.props.drop || ''} onChange=${e => updateProp('drop', e.target.value)}>
              <option value="">(Nothing)</option>
              <option value="coin_gold">Gold Coin</option>
              <option value="coin_silver">Silver Coin</option>
              <option value="coin_bronze">Bronze Coin</option>
              <option value="heart">Heart</option>
              <option value="star">Star</option>
              <option value="bomb">Bomb</option>
              <option value="1up">1-Up</option>
            </select>
          <//>
          <${PropRow} label="Respawn">
            <input type="checkbox" checked=${!!ent.props.respawn} onChange=${e => updateProp('respawn', e.target.checked)} />
          <//>
          ${respawnRows(3)}
          ${isSlimeEnemySubtype(ent.subtype) && html`
            <${PropRow} label="Slime Slick">
              <input type="checkbox" checked=${!!ent.props.slimeSlick} onChange=${e => updateProp('slimeSlick', e.target.checked)} />
            <//>
            ${ent.props.slimeSlick && html`
              <${PropRow} label="Slick Style">
                <select value=${ent.props.slimeSlickStyle || DEFAULT_SLIME_SLICK_STYLE} onChange=${e => updateProp('slimeSlickStyle', e.target.value)}>
                  ${SLIME_SLICK_STYLES.map(style => html`<option value=${style.id}>${style.label}</option>`)}
                </select>
              <//>
            `}
          `}
          ${isSlimeTarSubtype(ent.subtype) && html`
            <${PropRow} label="Slime Tar">
              <input type="checkbox" checked=${!!ent.props.slimeTar} onChange=${e => updateProp('slimeTar', e.target.checked)} />
            <//>
          `}
          ${isSandpitSubtype(ent.subtype) && html`
            <${PropRow} label="Sandpit">
              <input type="checkbox" checked=${!!ent.props.slimeSand} onChange=${e => updateProp('slimeSand', e.target.checked)} />
            <//>
          `}
          ${ent.subtype === 'blynken' && html`
            <${PropRow} label="Range">
              <input type="number" value=${ent.props.triggerRange || 4} onInput=${e => updateProp('triggerRange', parseInt(e.target.value))} />
            <//>
          `}
          ${ent.subtype === 'mouse' && html`
            <${PropRow} label="Lays Bomb">
              <input type="checkbox" checked=${ent.props.laysBomb} onChange=${e => updateProp('laysBomb', e.target.checked)} />
            <//>
            <${PropRow} label="Bomb Delay (s)">
              <input type="number" step="0.1" value=${ent.props.bombDelay ?? 1.0} onInput=${e => updateProp('bombDelay', parseFloat(e.target.value))} />
            <//>
          `}
          ${ent.subtype === 'falling_brick_spike' && html`
            <${PropRow} label="Drop Direction">
              <select value=${ent.props.dropDirection || 'down'} onChange=${e => updateProp('dropDirection', e.target.value)}>
                <option value="down">Down</option>
                <option value="up">Up</option>
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            <//>
            <${PropRow} label="Range">
              <input type="number" value=${ent.props.triggerRange || 4} onInput=${e => updateProp('triggerRange', parseInt(e.target.value))} />
            <//>
          `}
          ${ent.subtype === 'falling_grey_block' && html`
            <${PropRow} label="Contains">
              <select value=${ent.props.contents || ''} onChange=${e => updateProp('contents', e.target.value)}>
                <option value="">(Nothing)</option>
                <option value="coin_gold">Gold Coin</option>
                <option value="coin_silver">Silver Coin</option>
                <option value="coin_bronze">Bronze Coin</option>
                <option value="heart">Heart</option>
                <option value="1up">1-Up</option>
                <option value="mushroom">Mushroom</option>
                <option value="fire_flower">Fire Flower</option>
                <option value="star">Star (Invincible)</option>
                <option value="bomb">Bomb</option>
                <option value="gem_blue">Blue Gem</option>
                <option value="gem_green">Green Gem</option>
                <option value="gem_red">Red Gem</option>
                <option value="gem_yellow">Yellow Gem</option>
                <option value="key_blue">Blue Key</option>
                <option value="key_green">Green Key</option>
                <option value="key_red">Red Key</option>
                <option value="key_yellow">Yellow Key</option>
              </select>
            <//>
          `}
          ${ent.subtype === 'saw' && html`
            <${PropRow} label="Stationary">
              <input type="checkbox" checked=${ent.props.stationary} onChange=${e => updateProp('stationary', e.target.checked)} />
            <//>
          `}
          ${ent.subtype === 'moving_platform' && html`
            <div>
              <${PropRow} label="Speed">
                <input type="range" min="0.1" max="5" step="0.1" value=${ent.props.speed || 0.5} onInput=${e => updateProp('speed', parseFloat(e.target.value))} />
                <input type="number" step="0.1" value=${ent.props.speed || 0.5} style="width:50px;" onInput=${e => updateProp('speed', parseFloat(e.target.value))} />
              <//>
              <${PropRow} label="Distance (Cells)">
                <input type="number" min="1" max="50" value=${ent.props.range || 4} onInput=${e => updateProp('range', parseInt(e.target.value))} />
              <//>
              <${PropRow} label="Axis">
                <select value=${ent.props.axis || 'horizontal'} onChange=${e => {
                  const val = e.target.value;
                  updateProps({ axis: val, startDir: val === 'horizontal' ? 'right' : 'down' });
                }}>
                  <option value="horizontal">Left/Right</option>
                  <option value="vertical">Up/Down</option>
                </select>
              <//>
              <${PropRow} label="Start Dir">
                <select value=${ent.props.startDir} onChange=${e => updateProp('startDir', e.target.value)}>
                  ${ent.props.axis === 'vertical' ? html`
                    <option value="down">Down</option>
                    <option value="up">Up</option>
                  ` : html`
                    <option value="right">Right</option>
                    <option value="left">Left</option>
                  `}
                </select>
              <//>
            </div>
          `}
        </div>
      `}

      <${PropRow} label="Score">
        <input type="number" min="0" value=${ent.props.score ?? 100} onInput=${e => updateProp('score', parseInt(e.target.value))} />
      <//>

      ${ent.type === 'npc' && html`
        <${PropRow} label="Dialogue">
          <textarea value=${ent.props.dialogue || ''} onInput=${e => updateProp('dialogue', e.target.value)} />
        <//>
      `}

      ${ent.type === 'npc' && ent.props.movement !== undefined && html`
        <${PropRow} label="Movement">
          <input type="checkbox" checked=${ent.props.movement === true} onChange=${e => updateProp('movement', e.target.checked)} />
        <//>
        ${ent.props.movement === true && html`
          <${PropRow} label="Direction">
            <select value=${ent.props.direction || 'right'} onChange=${e => updateProp('direction', e.target.value)}>
              <option value="left">Left</option>
              <option value="right">Right</option>
              <option value="up">Up</option>
              <option value="down">Down</option>
            </select>
          <//>
          <${PropRow} label="Speed (tiles/s)">
            ${commitOnBlurNumber({ value: ent.props.speed ?? 1, step: 0.1, allowZero: true, onCommit: v => updateProp('speed', Math.min(10, v)) })}
          <//>
        `}
      `}

      ${ent.type === 'goalpost' && html`
        <div>
          ${ent.subtype === 'stomper_door' && html`
            <${PropRow} label="Gems to Open">
              <input type="number" min="0" max="999" value=${ent.props.requiredGems ?? 3} onInput=${e => updateProp('requiredGems', Math.max(0, parseInt(e.target.value) || 0))} />
            <//>
          `}
          ${ent.subtype !== 'paired_door' && html`
            <${PropRow} label="Warp To">
              <select value=${ent.props.nextMapId || ''} onChange=${e => updateProp('nextMapId', e.target.value)}>
                <option value="">(None - End Game)</option>
                ${state.project.levels.map(lvl => html`<option value=${lvl.id}>${lvl.name}</option>`)}
              </select>
            <//>
          `}
          <${PropRow} label="Condition">
            <select value=${ent.props.condition || 'none'} onChange=${e => updateProp('condition', e.target.value)}>
              ${['none','all_enemies','all_items','custom'].map(c => html`<option value=${c}>${c}</option>`)}
            </select>
          <//>
          ${ent.subtype === 'locked_door' && html`
            <${PropRow} label="Key Color">
              <select value=${ent.props.keyColor || 'blue'} onChange=${e => updateProp('keyColor', e.target.value)}>
                ${['blue', 'green', 'red', 'yellow'].map(c => html`<option value=${c}>${c}</option>`)}
              </select>
            <//>
          `}
          ${ent.subtype === 'paired_door' && html`
             <${PropRow} label="Target Door">
                <select value=${ent.props.pairId || ''} onChange=${e => updateProp('pairId', e.target.value)}>
                   <option value="">(Select target)</option>
                   ${state.map.entities
                     .filter(other => other.subtype === 'paired_door' && other.id !== ent.id)
                     .map(other => html`<option value=${other.id}>${other.props.name || other.id.slice(0,8)}</option>`)
                   }
                </select>
             <//>
          `}
        </div>
      `}

      ${ent.type === 'logic' && html`
        <div>
          ${ent.subtype === 'enemy_spawner' && html`
            <div>
              <${PropRow} label="Enemy Type">
                <select value=${ent.props.enemyType || 'slime_normal'} onChange=${e => updateProp('enemyType', e.target.value)}>
                   ${ENTITY_DEFS.filter(d => d.type === 'enemy').map(d => html`<option value=${d.subtype}>${d.label}</option>`)}
                </select>
              <//>
              <${PropRow} label="Interval (s)">
                 <input type="number" step="0.5" value=${ent.props.interval ?? 5.0} onInput=${e => updateProp('interval', parseFloat(e.target.value))} />
              <//>
              <${PropRow} label="Max Count">
                 <input type="number" value=${ent.props.maxSpawn ?? 5} onInput=${e => updateProp('maxSpawn', parseInt(e.target.value))} />
              <//>
            </div>
          `}
          ${ent.subtype === 'npc_spawner' && html`
            <div>
              <${PropRow} label="NPC Type">
                <select value=${ent.props.npcType || 'rr_cloud_move_1'} onChange=${e => updateProp('npcType', e.target.value)}>
                   ${ENTITY_DEFS.filter(d => d.movementNpc).map(d => html`<option value=${d.subtype}>${d.label}</option>`)}
                </select>
              <//>
              <${PropRow} label="Interval (s)">
                 <input type="number" step="0.5" value=${ent.props.interval ?? 5.0} onInput=${e => updateProp('interval', parseFloat(e.target.value))} />
              <//>
              <${PropRow} label="Max Count">
                 <input type="number" value=${ent.props.maxSpawn ?? 5} onInput=${e => updateProp('maxSpawn', parseInt(e.target.value))} />
              <//>
            </div>
          `}
          ${ent.subtype.includes('wrap') && html`
             <${PropRow} label="Pair Target">
                <select value=${ent.props.pairId || ''} onChange=${e => updateProp('pairId', e.target.value)}>
                   <option value="">(Select target)</option>
                   ${state.map.entities
                     .filter(other => other.subtype === ent.subtype && other.id !== ent.id)
                     .map(other => html`<option value=${other.id}>${other.props.name || other.id.slice(0,8)}</option>`)
                   }
                </select>
             <//>
          `}
          ${ent.subtype === 'invisible_warp' && html`
            <${PropRow} label="Warp To Level">
              <select value=${ent.props.targetLevelId || ''} onChange=${e => updateProp('targetLevelId', e.target.value)}>
                <option value="">(None)</option>
                ${state.project.levels.map(lvl => html`<option value=${lvl.id}>${lvl.name}</option>`)}
              </select>
            <//>
          `}
          ${ent.subtype === 'invisible_paired_warp' && html`
            <${PropRow} label="Pair Target">
              <select value=${ent.props.pairId || ''} onChange=${e => updateProp('pairId', e.target.value)}>
                <option value="">(Select target)</option>
                ${state.map.entities
                  .filter(other => other.subtype === 'invisible_paired_warp' && other.id !== ent.id)
                  .map(other => html`<option value=${other.id}>${other.props.name || other.id.slice(0,8)}</option>`)
                }
              </select>
            <//>
          `}
        </div>
      `}

      ${hasEntitySoundSlots(ent)
        ? html`
          ${entitySoundSlots(ent).map(slot => soundSelect(slot.key, slot.label))}
          ${soundHint}
        `
        : html`
          ${soundSelect('soundId', 'Sound')}
          ${soundHint}
        `}

      ${isSpriteBlock(ent) && tileThumbUrl(ent.tileId) && html`
        <div style="margin-top:8px;"><img src=${tileThumbUrl(ent.tileId)} alt="" style="width:32px;height:32px;image-rendering:pixelated;" /></div>
      `}
      <div style="font-size:11px;color:#aaa;margin-top:8px;">
        Sprite tile: ${ent.tileId || 'none'}
      </div>
      <button class="small-btn" style="margin-top:6px;width:100%;" onClick=${assignTile}>Assign Selected Tile</button>
      
      ${(ent.type === 'npc' || ent.subtype === 'shopkeeper') && html`
        <button class="small-btn accent" style="margin-top:4px;width:100%;" onClick=${async () => {
          if (state.selectedTile) {
            updateEnt({ tileId: state.selectedTile.id });
          } else {
            await showAlert('Select a sprite (character or enemy) from the Palette first!');
          }
        }}>Set Custom Sprite</button>
      `}

      <!-- R29.2: Entity State Machine Editor -->
      <${EntityStateMachineEditor} ent=${ent} updateEnt=${updateEnt} updateProp=${updateProp} />

      <button class="small-btn danger" style="margin-top:8px;width:100%;" onClick=${deleteEnt}>\u2715 Delete Entity</button>
    </div>
  `;
}

function LevelRotationProperties({ ent, updateProp }) {
  return html`
    <div style="margin-top:8px; padding-top:8px; border-top:1px solid var(--border);">
      <div style="font-size:10px; color:var(--text-dim); margin-bottom:5px;">
        When activated, rotate the whole level while keeping player gravity down-screen.
      </div>
      <${PropRow} label="Level Rotation">
        <select
          value=${String(ent.props.rotationDegrees ?? 90)}
          onChange=${e => updateProp('rotationDegrees', Number(e.target.value))}
        >
          <option value="45">45°</option>
          <option value="90">90°</option>
          <option value="180">180°</option>
          <option value="270">270°</option>
        </select>
      <//>
      <${PropRow} label="Direction">
        <select
          value=${ent.props.rotationDirection || 'clockwise'}
          onChange=${e => updateProp('rotationDirection', e.target.value)}
        >
          <option value="clockwise">Clockwise</option>
          <option value="counterclockwise">Counter-clockwise</option>
        </select>
      <//>
    </div>
  `;
}

/**
 * R29.2: Entity State Machine Editor
 * Provides a UI to define state-to-animation mappings for entities.
 * e.g. "walk" -> [tile_walk_a, tile_walk_b], "idle" -> [tile_idle_a]
 * This creates entries in state.entityAnimations using the entity's tileId prefix.
 */
function EntityStateMachineEditor({ ent, updateEnt, updateProp }) {
  const [updateTrigger, setUpdateTrigger] = useState(0);
  const [animPrefix, setAnimPrefix] = useState('');

  useEffect(() => {
    // Auto-detect animation prefix from current tileId
    if (ent.tileId) {
      const parts = ent.tileId.split('_');
      // Find the longest prefix that already has an animation config
      let found = '';
      for (let i = parts.length; i > 1; i--) {
        const p = parts.slice(0, i).join('_');
        if (state.entityAnimations[p]) { found = p; break; }
      }
      if (!found && parts.length > 1) {
        // Default: strip the last segment (usually the variant letter)
        found = parts.slice(0, -1).join('_');
      }
      setAnimPrefix(found);
    }
  }, [ent.tileId]);

  const DEFAULT_STATES = ['idle', 'walk', 'run', 'jump', 'fly', 'attack', 'death', 'hurt'];

  // Get current animation config for this prefix
  const getConfig = () => {
    const prefix = animPrefix || '';
    if (!prefix) return null;
    return state.entityAnimations[prefix] || null;
  };

  // Every edit builds a copy of this prefix's state map and writes it through
  // commit(), so undo, redo and autosave see it like any other editor change.
  // An empty map removes the prefix entirely.
  const copyStates = () => JSON.parse(JSON.stringify(getConfig() || {}));
  const writeStates = nextStates => {
    if (!animPrefix) return;
    const isEmpty = !nextStates || Object.keys(nextStates).length === 0;
    commit('ENTITY_ANIMATION_SET', { prefix: animPrefix, states: isEmpty ? null : nextStates });
    events.emit('map-changed');
    setUpdateTrigger(t => t + 1);
  };

  // Add a state entry with the currently selected tile
  const addStateFrame = (stateName) => {
    if (!animPrefix || !state.selectedTile) return;
    const next = copyStates();
    next[stateName] = [...(next[stateName] || []), state.selectedTile.id];
    writeStates(next);
  };

  // Remove a frame from a state
  const removeFrame = (stateName, idx) => {
    const next = copyStates();
    if (!next[stateName]) return;
    next[stateName].splice(idx, 1);
    if (next[stateName].length === 0) delete next[stateName];
    writeStates(next);
  };

  // Add a new custom state
  const addCustomState = async () => {
    if (!animPrefix) return;
    const name = await askText('Enter state name (e.g. "swim", "dig"):');
    const next = copyStates();
    if (name && !next[name]) {
      next[name] = [];
      writeStates(next);
    }
  };

  // Remove a state entirely
  const removeState = (stateName) => {
    if (!getConfig()) return;
    const next = copyStates();
    delete next[stateName];
    writeStates(next);
  };

  const config = getConfig();
  const activeStates = config ? Object.keys(config) : [];
  const hasAnyConfig = Object.keys(state.entityAnimations).length > 0;

  return html`
    <div style="margin-top:12px; border-top:1px solid var(--border); padding-top:10px;">
      <div style="font-weight:600;font-size:11px;color:#aaa;text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px;">
        Animation State Machine (R29.2)
      </div>
      <p style="font-size:10px;color:var(--text-dim);margin-bottom:8px;line-height:1.4;">
        Map entity states (walk, idle, etc.) to tile animation frames. The prefix is auto-detected from the entity's sprite name.
      </p>

      <${PropRow} label="Anim Prefix">
        <input 
          type="text" 
          value=${animPrefix} 
          onInput=${e => setAnimPrefix(e.target.value)} 
          placeholder="e.g. slime_normal"
          style="font-size:11px; font-family:monospace;"
        />
      <//>

      ${animPrefix && html`
        <div style="max-height:200px; overflow-y:auto; margin-bottom:8px;">
          ${DEFAULT_STATES.filter(s => !activeStates.includes(s)).length > 0 && html`
            <div style="display:flex; flex-wrap:wrap; gap:3px; margin-bottom:6px;">
              <span style="font-size:9px; color:#666; width:100%; margin-bottom:2px;">Quick-add state:</span>
              ${DEFAULT_STATES.filter(s => !activeStates.includes(s)).map(s => html`
                <button 
                  class="small-btn" 
                  style="padding:1px 6px; font-size:10px;" 
                  onClick=${() => { const next = copyStates(); next[s] = []; writeStates(next); }}
                >+ ${s}</button>
              `)}
            </div>
          `}

          ${activeStates.map(stateName => html`
            <div style="background:var(--surface3); padding:6px; border-radius:4px; margin-bottom:4px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                <span style="font-size:11px; font-weight:600; color:var(--accent);">${stateName}</span>
                <button class="small-btn danger" style="padding:0 4px; font-size:9px;" onClick=${() => removeState(stateName)}>\u2715</button>
              </div>
              <div style="display:flex; flex-wrap:wrap; gap:3px; margin-bottom:4px;">
                ${(config[stateName] || []).map((tileId, idx) => html`
                  <div style="display:flex; align-items:center; gap:2px; background:var(--surface); padding:2px 4px; border-radius:3px; border:1px solid var(--border);">
                    <span style="font-size:9px; color:#ccc; max-width:80px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${tileId}</span>
                    <button style="background:none;border:none;color:#f44;cursor:pointer;font-size:10px;padding:0;line-height:1;" onClick=${() => removeFrame(stateName, idx)}>\u2715</button>
                  </div>
                `)}
              </div>
              <button 
                class="small-btn" 
                style="font-size:9px; padding:1px 6px; width:100%;"
                onClick=${() => addStateFrame(stateName)}
                disabled=${!state.selectedTile}
              >${state.selectedTile ? '+ Add Selected Tile' : '(Select a tile first)'}</button>
            </div>
          `)}
        </div>

        <div style="display:flex; gap:4px;">
          <button class="small-btn" style="font-size:10px; flex:1;" onClick=${addCustomState}>+ Custom State</button>
        </div>
      `}

      ${hasAnyConfig && html`
        <div style="margin-top:8px; font-size:9px; color:var(--text-dim);">
          Registered prefixes: ${Object.keys(state.entityAnimations).join(', ')}
        </div>
      `}

      <div style="margin-top:12px; border-top:1px solid var(--border); padding-top:10px;">
        <div style="font-weight:600;font-size:11px;color:#aaa;text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px;">
          R92: Custom Script
        </div>
        <div style="font-size:10px;color:#888;margin-bottom:4px;">Trusted project code: it runs in exported games with full page access.</div>
        <textarea 
          value=${ent.script || ''}
          onChange=${e => commit('ENTITY_UPDATE', { id: ent.id, changes: { script: e.target.value } })}
          placeholder="// Custom JS: entity, engine, audio available&#10;e.g. if (entity.x > 400) engine.flags.won = true;"
          style="height:60px; font-family:monospace; font-size:11px; width:100%; background:var(--surface3); border:1px solid var(--border); color:var(--text); border-radius:3px; padding:4px;"
        />
      </div>
    </div>
  `;
}

/**
 * R30.3/R36.5: Particle Emitter Properties Editor
 * Provides a dedicated property editor for particle emitter entities
 * with controls for emission rate, lifetime, speed, angle, gravity, size, and color.
 */
function ParticleProperties({ ent }) {
  const p = ent.props || {};
  const updateProp = (k, v) => {
    commit('ENTITY_UPDATE', { id: ent.id, changes: { props: { ...ent.props, [k]: v } } });
  };
  const deleteEnt = () => {
    commit('ENTITY_DELETE', ent.id);
    state.selectedObject = null;
    events.emit('selection-changed', null);
  };

  const PARTICLE_TYPES = ['fire', 'smoke', 'sparkle', 'custom'];
  const numProp = (label, key, min, max, step) => html`
    <${PropRow} label=${label}>
      <input type="number" min=${min} max=${max} step=${step || 1} value=${p[key] ?? 0}
        onInput=${e => updateProp(key, parseFloat(e.target.value) || 0)}
        style="width:80px;" />
    <//>
  `;

  return html`
    <div>
      <div style="font-weight:700;margin-bottom:8px;font-size:12px;">Particle Emitter</div>

      <${PropRow} label="Preset">
        <select value=${p.particleType || 'custom'} onChange=${e => {
          const type = e.target.value;
          const presets = {
            fire:    { particleType:'fire', emitRate:30, lifetime:0.8, speedMin:20, speedMax:60, angleMin:250, angleMax:290, gravity:-80, sizeStart:0.6, sizeEnd:0.1, colorStart:'#ff6600', colorEnd:'#ff000033', count:50 },
            smoke:   { particleType:'smoke', emitRate:10, lifetime:2.0, speedMin:10, speedMax:30, angleMin:240, angleMax:300, gravity:-20, sizeStart:0.3, sizeEnd:0.8, colorStart:'#88888888', colorEnd:'#88888800', count:30 },
            sparkle: { particleType:'sparkle', emitRate:20, lifetime:1.0, speedMin:30, speedMax:80, angleMin:0, angleMax:360, gravity:50, sizeStart:0.2, sizeEnd:0.0, colorStart:'#ffffff', colorEnd:'#ffff0088', count:40 },
            custom:  { particleType:'custom', emitRate:15, lifetime:1.5, speedMin:15, speedMax:45, angleMin:0, angleMax:360, gravity:0, sizeStart:0.4, sizeEnd:0.0, colorStart:'#00aaff', colorEnd:'#00aaff00', count:40 },
          };
          const preset = presets[type] || presets.custom;
          commit('ENTITY_UPDATE', { id: ent.id, changes: { props: { ...ent.props, ...preset } } });
        }}>
          ${PARTICLE_TYPES.map(t => html`<option value=${t}>${t.charAt(0).toUpperCase() + t.slice(1)}</option>`)}
        </select>
      <//>

      <div style="font-weight:600;font-size:10px;color:#aaa;text-transform:uppercase;margin:10px 0 6px;letter-spacing:.5px;">Emission</div>
      ${numProp('Rate (per sec)', 'emitRate', 1, 200, 5)}
      ${numProp('Max Particles', 'count', 5, 500, 5)}
      ${numProp('Lifetime (s)', 'lifetime', 0.1, 10, 0.1)}

      <div style="font-weight:600;font-size:10px;color:#aaa;text-transform:uppercase;margin:10px 0 6px;letter-spacing:.5px;">Velocity</div>
      ${numProp('Speed Min', 'speedMin', 0, 500, 5)}
      ${numProp('Speed Max', 'speedMax', 0, 500, 5)}
      ${numProp('Angle Min', 'angleMin', 0, 360, 5)}
      ${numProp('Angle Max', 'angleMax', 0, 360, 5)}
      ${numProp('Gravity', 'gravity', -500, 500, 10)}

      <div style="font-weight:600;font-size:10px;color:#aaa;text-transform:uppercase;margin:10px 0 6px;letter-spacing:.5px;">Appearance</div>
      ${numProp('Size Start', 'sizeStart', 0, 3, 0.05)}
      ${numProp('Size End', 'sizeEnd', 0, 3, 0.05)}
      <${PropRow} label="Color Start">
        <div style="display:flex;gap:4px;align-items:center;">
          <input type="color" value=${(p.colorStart || '#ff6600').slice(0, 7)}
            onInput=${e => updateProp('colorStart', e.target.value)} />
          <span style="font-size:9px;color:#888;font-family:monospace;">${p.colorStart || '#ff6600'}</span>
        </div>
      <//>
      <${PropRow} label="Color End">
        <div style="display:flex;gap:4px;align-items:center;">
          <input type="color" value=${(p.colorEnd || '#ff0000').slice(0, 7)}
            onInput=${e => updateProp('colorEnd', e.target.value)} />
          <span style="font-size:9px;color:#888;font-family:monospace;">${p.colorEnd || '#ff0000'}</span>
        </div>
      <//>

      <div style="font-weight:600;font-size:10px;color:#aaa;text-transform:uppercase;margin:10px 0 6px;letter-spacing:.5px;">Tile Sprite (optional)</div>
      <div style="font-size:10px;color:var(--text-dim);margin-bottom:4px;">
        Sprite tile: ${ent.tileId || 'none (uses colored dots)'}
      </div>
      <button class="small-btn" style="width:100%;margin-bottom:8px;" onClick=${() => {
        if (state.selectedTile) commit('ENTITY_UPDATE', { id: ent.id, changes: { tileId: state.selectedTile.id } });
      }}>Assign Selected Tile as Particle</button>

      <div style="font-size:10px; color:var(--text-dim); margin:8px 0; padding:6px; background:var(--surface3); border-radius:4px;">
        Particles are rendered at runtime by the exported game engine. They appear as a visual-only effect at the emitter's tile position.
      </div>

      <button class="small-btn danger" style="margin-top:8px;width:100%;" onClick=${deleteEnt}>Delete Emitter</button>
    </div>
  `;
}

function CollisionStampProperties() {
  const [shape, setShape] = useState(state.collisionStampShape || 'box');

  const updateShape = (s) => {
    state.collisionStampShape = s;
    setShape(s);
  };

  return html`
    <div>
      <div style="font-weight:700;margin-bottom:8px;font-size:12px;">Collision Painter</div>
      <p style="font-size:11px;color:#aaa;margin-bottom:12px;">Click tiles on the map to set their collision shape.</p>
      
      <${PropRow} label="Stamp Shape">
        <select value=${shape} onChange=${e => updateShape(e.target.value)}>
          <option value="box">Box (Square)</option>
          <option value="slope_up">Slope Up (\u25E2)</option>
          <option value="slope_down">Slope Down (\u25E3)</option>
          <option value="slope_up_ceil">Slope Up Ceiling (\u25E5)</option>
          <option value="slope_down_ceil">Slope Down Ceiling (\u25E4)</option>
          <option value="half_box_horizontal_top">Half-Box Horizontal Top</option>
          <option value="half_box_horizontal_bottom">Half-Box Horizontal Bottom</option>
          <option value="half_box_vertical_left">Half-Box Vertical Left</option>
          <option value="half_box_vertical_right">Half-Box Vertical Right</option>
          <option value="circle">Circle / Rounded</option>
          <option value="none">None (Sensor/Pass-through)</option>
        </select>
      <//>

      <div style="margin-top:16px; padding:8px; background:var(--surface3); border-radius:4px; font-size:11px; color:#aaa;">
        <strong>Note:</strong> Changes apply to all tiles of the same type globally.
      </div>
    </div>
  `;
}

function NarrativeProperties({ node }) {
  const [updateTrigger, setUpdateTrigger] = useState(0);
  const nodeType = node.type || 'dialogue';

  // Every node edit is one NARRATIVE_UPDATE command, so undo/redo and the
  // dirty flag see it. Text fields commit on change (blur or Enter), not per key.
  const patch = (changes) => {
    commit('NARRATIVE_UPDATE', { id: node.id, changes });
    setUpdateTrigger(t => t + 1);
  };

  const addBranch = () => patch({ branches: [...(node.branches || []), { label: '', targetId: '' }] });

  const setBranch = (idx, changes) => patch({
    branches: (node.branches || []).map((br, i) => (i === idx ? { ...br, ...changes } : br)),
  });

  const removeBranch = (idx) => patch({ branches: (node.branches || []).filter((_, i) => i !== idx) });

  const updateType = (newType) => {
    const changes = { type: newType };
    if (newType === 'logic' && !node.branches) {
      changes.branches = [{ label: 'True', targetId: '' }, { label: 'False', targetId: '' }];
    }
    patch(changes);
  };

  const varList = Object.keys(state.map.variables || {});

  return html`
    <div>
      <div style="font-weight:700;margin-bottom:8px;font-size:12px;">Logic / Narrative Node</div>
      
      <${PropRow} label="Type">
        <select value=${nodeType} onChange=${e => updateType(e.target.value)}>
          <option value="dialogue">Dialogue (Text)</option>
          <option value="logic">Logic (Branching)</option>
          <option value="action">Action (Execute)</option>
          <option value="timer">Timer (Delay)</option>
        </select>
      <//>

      <${PropRow} label="Label">
        <input type="text" value=${node.label} onChange=${e => patch({ label: e.target.value })} />
      <//>

      ${nodeType === 'dialogue' && html`
        <div style="margin-top:8px;">
          <${PropRow} label="Text">
            <textarea value=${node.text || ''} onChange=${e => patch({ text: e.target.value })} style="height:60px;" />
          <//>
          <button class="small-btn" style="width:100%; margin-top:4px;" onClick=${() => { if (state.selectedTile) patch({ portraitTileId: state.selectedTile.id }); }}>
            Assign Portrait Tile
          </button>
        </div>
      `}

      ${nodeType === 'logic' && html`
        <div style="margin-top:8px;">
          <div style="font-size:11px; color:#aaa; margin-bottom:4px; text-transform:uppercase;">Condition</div>
          <select value=${node.logicMode || 'flag'} onChange=${e => patch({ logicMode: e.target.value })}>
            <option value="flag">Check Flag</option>
            <option value="variable">Compare Variable</option>
            <option value="expression">Expression (Advanced)</option>
          </select>
          
          ${node.logicMode === 'expression' ? html`
            <div style="margin-top:8px;">
              <div style="font-size:11px; color:#aaa; margin-bottom:4px; text-transform:uppercase;">JS Expression</div>
              <textarea 
                value=${node.expression || ''} 
                onChange=${e => patch({ expression: e.target.value })} 
                placeholder="e.g. score >= 10 && has_key"
                style="height:50px; font-family:monospace; font-size:12px; width:100%;"
              />
              <div style="font-size:10px; color:var(--text-dim); margin-top:4px; display:flex; flex-wrap:wrap; gap:4px;">
                Helper: ${varList.length === 0 ? 'none' : varList.map(v => html`
                  <span 
                    style="background:var(--surface3); padding:1px 4px; border-radius:3px; cursor:pointer;"
                    onClick=${() => patch({ expression: (node.expression || '') + v })}
                  >${v}</span>
                `)}
              </div>
            </div>
          ` : node.logicMode === 'variable' ? html`
            <div style="display:flex; gap:4px; margin-top:6px;">
              <select style="flex:1" value=${node.varKey} onChange=${e => patch({ varKey: e.target.value })}>
                <option value="">(Var)</option>
                ${varList.map(v => html`<option value=${v}>${v}</option>`)}
              </select>
              <select style="width:50px;" value=${node.varOp} onChange=${e => patch({ varOp: e.target.value })}>
                <option value="==">==</option><option value="!=">!=</option>
                <option value=">">></option><option value="<"><</option>
                <option value=">=">>=</option><option value="<="><=</option>
              </select>
              <input type="text" style="width:60px;" value=${node.varValue} placeholder="Val" onChange=${e => patch({ varValue: e.target.value })} />
            </div>
          ` : html`
            <${PropRow} label="If Flag" style="margin-top:6px;">
              <input type="text" value=${node.conditionFlag || ''} onChange=${e => patch({ conditionFlag: e.target.value })} />
            <//>
          `}
        </div>
      `}

      ${nodeType === 'action' && html`
        <div style="margin-top:8px;">
          <div style="font-size:11px; color:#aaa; margin-bottom:4px; text-transform:uppercase;">Flags</div>
          <${PropRow} label="Set">
            <input type="text" value=${node.setFlag || ''} onChange=${e => patch({ setFlag: e.target.value })} />
          <//>
          <${PropRow} label="Clear">
            <input type="text" value=${node.clearFlag || ''} onChange=${e => patch({ clearFlag: e.target.value })} />
          <//>
          
          <div style="font-size:11px; color:#aaa; margin:10px 0 4px; text-transform:uppercase;">Math / Variables</div>
          <div style="display:flex; gap:4px;">
            <select style="flex:1" value=${node.mathVar} onChange=${e => patch({ mathVar: e.target.value })}>
              <option value="">(None)</option>
              ${varList.map(v => html`<option value=${v}>${v}</option>`)}
            </select>
            <select style="width:45px;" value=${node.mathOp} onChange=${e => patch({ mathOp: e.target.value })}>
              <option value="=">=</option><option value="+">+</option><option value="-">-</option>
              <option value="*">*</option><option value="/">/</option>
            </select>
            <input type="text" style="width:60px;" value=${node.mathValue} placeholder="Val" onChange=${e => patch({ mathValue: e.target.value })} />
          </div>

          <div style="font-size:11px; color:#aaa; margin:10px 0 4px; text-transform:uppercase;">System Action</div>
          <select value=${node.actionType || 'none'} onChange=${e => patch({ actionType: e.target.value })}>
            <option value="none">None</option>
            <option value="teleport">Teleport Player</option>
            <option value="win">Win Level</option>
            <option value="die">Kill Player</option>
            <option value="play_sound">Play Sound</option>
          </select>
          ${node.actionType === 'teleport' && html`
             <div style="font-size:10px; color:var(--text-dim); margin:4px 0;">Use context menu to pick coords...</div>
          `}
        </div>
      `}

      ${nodeType === 'timer' && html`
        <${PropRow} label="Delay (ms)">
          <input type="number" value=${node.delay || 1000} onChange=${e => patch({ delay: parseInt(e.target.value, 10) || 0 })} />
        <//>
      `}

      <div style="font-weight:600;font-size:11px;margin:12px 0 6px;color:#aaa;text-transform:uppercase;">Outputs / Branches</div>
      <div class="branch-list">
        ${(node.branches || []).map((br, i) => html`
          <div class="branch-row" style="margin-bottom:4px;display:flex;gap:4px;">
            <input type="text" value=${br.label} placeholder="Label" style="width:70px;" onChange=${e => setBranch(i, { label: e.target.value })} />
            <select value=${br.targetId} style="flex:1" onChange=${e => setBranch(i, { targetId: e.target.value })}>
              <option value="">\u2192 (none)</option>
              ${state.map.narrativeNodes.filter(n => n.id !== node.id).map(n => html`
                <option value=${n.id}>${n.label}</option>
              `)}
            </select>
            <button class="small-btn danger" onClick=${() => removeBranch(i)}>\u2715</button>
          </div>
        `)}
      </div>
      <button class="small-btn" style="margin-top:4px;" onClick=${addBranch}>+ Output</button>

      <div style="margin-top:12px; border-top:1px solid var(--border); padding-top:10px;">
        <div style="font-weight:600;font-size:11px;color:#aaa;text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px;">
          R92: Custom Script
        </div>
        <div style="font-size:10px;color:#888;margin-bottom:4px;">Trusted project code: it runs in exported games with full page access.</div>
        <textarea 
          value=${node.script || ''}
          onChange=${e => commit('NARRATIVE_UPDATE', { id: node.id, changes: { script: e.target.value } })}
          placeholder="// Custom JS: node, engine, audio available&#10;e.g. engine.coins += 10;"
          style="height:50px; font-family:monospace; font-size:11px; width:100%; background:var(--surface3); border:1px solid var(--border); color:var(--text); border-radius:3px; padding:4px;"
        />
      </div>

      <button class="small-btn danger" style="margin-top:16px;width:100%;" onClick=${() => {
        commit('NARRATIVE_DELETE', node.id);
        events.emit('selection-changed', null);
        doRender();
      }}>\u2715 Delete Node</button>
    </div>
  `;
}
