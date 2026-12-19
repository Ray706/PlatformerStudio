import { state, commit } from './state.js';
import { events } from '../utils/events.js';
import { askConfirm, askText, showAlert, runExclusive } from '../utils/dialogs.js';
import { html, render, useState, useEffect } from '../utils/vdom.js';
import { exportLayerAsPng, exportAllLayersAsPng } from './layer-export.js';
import { hideModal, showModal, setStatus } from '../utils/ui.js';

const LAYER_TYPE_LABELS = {
  tile: 'Tile',
  mask: 'Mask',
  decoration: 'Decoration',
  entity: 'Entity',
  entities: 'Entity'
};

function LayerOptionsDialog() {
  const [name, setName] = useState(`Layer ${state.map.layers.length + 1}`);
  const [type, setType] = useState('tile');
  const [solid, setSolid] = useState(true);
  const [placementMode, setPlacementMode] = useState('grid');
  const [error, setError] = useState('');

  const objectLayer = type === 'decoration' || type === 'entity';

  const handleTypeChange = (nextType) => {
    setType(nextType);
    setSolid(nextType === 'tile');
  };

  const handleCreate = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter a layer name.');
      return;
    }
    commit('LAYER_ADD', {
      name: trimmedName,
      type,
      solid: type === 'mask' || objectLayer ? false : solid,
      placementMode
    });
    events.emit('map-changed');
    hideModal();
  };

  return html`
    <div class="layer-options-dialog">
      <h2>New Layer</h2>
      <div class="layer-options-form">
        <label>
          <span>Name</span>
          <input
            type="text"
            value=${name}
            autofocus
            onInput=${e => { setName(e.target.value); setError(''); }}
            onKeyDown=${e => { if (e.key === 'Enter') handleCreate(); }}
          />
        </label>
        <label>
          <span>Type</span>
          <select value=${type} onChange=${e => handleTypeChange(e.target.value)}>
            <option value="tile">Tile</option>
            <option value="mask">Mask</option>
            <option value="decoration">Decoration</option>
            <option value="entity">Entity</option>
          </select>
        </label>
        <label class=${`layer-option-check ${objectLayer ? 'disabled' : ''}`}>
          <input
            type="checkbox"
            checked=${solid}
            disabled=${type === 'mask' || objectLayer}
            onChange=${e => setSolid(e.target.checked)}
          />
          <span>Solid</span>
        </label>
        <label>
          <span>Placement</span>
          <select value=${placementMode} onChange=${e => setPlacementMode(e.target.value)}>
            <option value="grid">Snap to Grid</option>
            <option value="row">Snap to Row</option>
            <option value="column">Snap to Column</option>
            <option value="freeform">Freeform</option>
          </select>
        </label>
        ${objectLayer && html`
          <p class="layer-options-help">
            ${type === 'decoration'
              ? 'Only decoration entities can be placed on this layer.'
              : 'Gameplay entities can be placed on this layer.'}
          </p>
        `}
        ${error && html`<div class="layer-options-error">${error}</div>`}
      </div>
      <div class="layer-options-actions">
        <button class="hdr-btn" onClick=${hideModal}>Cancel</button>
        <button class="hdr-btn accent" onClick=${handleCreate}>Add Layer</button>
      </div>
    </div>
  `;
}

// Named export for manual triggering if needed, though Preact handles its own re-renders
export function renderLayers() {
  events.emit('map-changed');
}

export function LayersPanel() {
  const [layers, setLayers] = useState(state.map.layers);
  const [activeIndex, setActiveIndex] = useState(state.activeLayerIndex);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const [dropIndex, setDropIndex] = useState(null);
  const [transparentBackground, setTransparentBackground] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    const unsub = events.on('map-changed', () => {
      setLayers([...state.map.layers]);
      setActiveIndex(state.activeLayerIndex);
      forceUpdate(n => n + 1);
    });
    // PR29.5: diagnostics focus adapters select a layer by id.
    const unsubFocus = events.on('layer-focus', layerId => {
      const idx = state.map.layers.findIndex(layer => layer.id === layerId);
      if (idx >= 0) {
        state.activeLayerIndex = idx;
        setActiveIndex(idx);
        events.emit('layer-changed');
        forceUpdate(n => n + 1);
      }
    });
    return () => { unsub(); unsubFocus(); };
  }, []);

  const handleAdd = () => {
    showModal(html`<${LayerOptionsDialog} />`);
  };

  const handleSwitch = (idx) => {
    state.activeLayerIndex = idx;
    setActiveIndex(idx);
    document.getElementById('status-layer').textContent = `layer: ${state.map.layers[idx].name}`;
    events.emit('layer-changed');
    forceUpdate(n => n + 1);
  };

  const toggleVisibility = (e, idx) => {
    e.stopPropagation();
    const layer = state.map.layers[idx];
    commit('LAYER_UPDATE', { idx, changes: { visible: layer.visible === false } });
    events.emit('map-changed');
  };

  const toggleLock = (e, idx) => {
    e.stopPropagation();
    const layer = state.map.layers[idx];
    commit('LAYER_UPDATE', { idx, changes: { locked: !layer.locked } });
    events.emit('map-changed');
  };

  const toggleTilingX = (e, idx) => {
    e.stopPropagation();
    commit('LAYER_UPDATE', { idx, changes: { infiniteTilingX: e.target.checked } });
  };

  const toggleTilingY = (e, idx) => {
    e.stopPropagation();
    commit('LAYER_UPDATE', { idx, changes: { infiniteTilingY: e.target.checked } });
  };

  // PR33.7: runExclusive drops repeated clicks while the confirm is open.
  const deleteLayer = (e, idx) => {
    e.stopPropagation();
    if (state.map.layers.length <= 1) return;
    return runExclusive(`layer-delete:${state.map.layers[idx]?.id ?? idx}`, async () => {
      if (await askConfirm(`Delete layer "${state.map.layers[idx].name}"?`, { okLabel: 'Delete', danger: true })) {
        commit('LAYER_DELETE', idx);
      }
    });
  };

  const moveLayer = (e, idx, dir) => {
    e.stopPropagation();
    const to = idx + dir;
    if (to >= 0 && to < state.map.layers.length) {
      commit('LAYER_MOVE', { from: idx, to });
      events.emit('map-changed');
    }
  };

  const handleDragStart = (e, idx) => {
    if (e.target.closest?.('button, input, select')) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
    setDragIndex(idx);
  };

  const handleDragOver = (e, idx) => {
    if (dragIndex === null || dragIndex === idx) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDropIndex(idx);
  };

  const handleDrop = (e, idx) => {
    e.preventDefault();
    const from = dragIndex ?? Number(e.dataTransfer.getData('text/plain'));
    if (Number.isInteger(from) && from !== idx &&
        from >= 0 && from < state.map.layers.length) {
      commit('LAYER_MOVE', { from, to: idx });
      events.emit('map-changed');
    }
    setDragIndex(null);
    setDropIndex(null);
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDropIndex(null);
  };

  const handleMoveToForeground = async (e, idx) => {
    e.stopPropagation();
    const source = state.map.layers[idx];
    const target = state.map.layers.find(l => l.name === 'Foreground');
    if (source?.locked || target?.locked) {
      setStatus('Unlock the source and Foreground layers before moving content.');
      return;
    }
    if (!source || !target || source === target) {
      await showAlert('Source or Target layer not found, or they are the same.');
      return;
    }
    if (!(await askConfirm(`Move all tiles from "${source.name}" to "Foreground"? Source will be cleared.`, { okLabel: 'Move' }))) return;
    
    commit('LAYER_MOVE_CONTENT', { from: idx, to: state.map.layers.indexOf(target) });
    events.emit('map-changed');
  };

  const clearLayer = async (e, idx) => {
    e.stopPropagation();
    if (state.map.layers[idx]?.locked) {
      setStatus('Unlock this layer before clearing it.');
      return;
    }
    if (!(await askConfirm('Clear all tiles on this layer?', { okLabel: 'Clear', danger: true }))) return;
    commit('LAYER_CLEAR', idx);
    events.emit('map-changed');
  };

  const offsetLayer = async (e, idx) => {
    e.stopPropagation();
    if (state.map.layers[idx]?.locked) {
      setStatus('Unlock this layer before offsetting its contents.');
      return;
    }
    const input = await askText('Enter offset (dx,dy):', '1,0');
    if (!input) return;
    const [dx, dy] = input.split(',').map(n => parseInt(n.trim()));
    if (isNaN(dx) || isNaN(dy)) return;
    commit('LAYER_OFFSET', { idx, dx, dy });
  };

  const updatePlacementMode = (e, idx) => {
    e.stopPropagation();
    commit('LAYER_UPDATE', {
      idx,
      changes: { placementMode: e.target.value }
    });
    events.emit('map-changed');
  };

  const handleExportLayer = async (e, layer) => {
    e.stopPropagation();
    if (exporting) return;
    setExporting(true);
    try {
      await exportLayerAsPng(layer);
    } catch (error) {
      console.error('Layer PNG export failed:', error);
      await showAlert('Could not export this layer as a PNG.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportAll = async (e) => {
    e.stopPropagation();
    if (exporting) return;
    setExporting(true);
    try {
      await exportAllLayersAsPng({ transparentBackground });
    } catch (error) {
      console.error('All-layers PNG export failed:', error);
      await showAlert('Could not export the layers as a PNG.');
    } finally {
      setExporting(false);
    }
  };

  return html`
    <div style="display:flex; flex-direction:column; ${isCollapsed ? 'flex:0 0 auto;' : 'flex:1;'} min-height:0;">
      <div class="panel-title editor-panel-header" style="flex-shrink:0; cursor:pointer;" onClick=${() => setIsCollapsed(!isCollapsed)}>
        Layers
        <span style="margin-left:4px; font-size:9px; opacity:0.5;">${isCollapsed ? '\u25B6' : '\u25BC'}</span>
        <button class="small-btn" onClick=${(e) => { e.stopPropagation(); handleAdd(); }} style="margin-left:auto; padding:2px 6px;">+</button>
      </div>

      ${!isCollapsed && html`
        <div style="display:flex; align-items:center; gap:6px; padding:5px 4px; border-bottom:1px solid var(--border); flex-shrink:0;">
          <button class="small-btn" onClick=${handleExportAll} disabled=${exporting} aria-label="Export all visible layers as PNG" title="Export all visible layers as one PNG">
            ${exporting ? 'Exporting...' : 'All PNG'}
          </button>
          <label style="display:flex; align-items:center; gap:3px; font-size:10px; color:var(--text-dim); cursor:pointer;" title="Leave the map background transparent">
            <input type="checkbox" checked=${transparentBackground} onClick=${e => e.stopPropagation()} onChange=${e => setTransparentBackground(e.target.checked)} />
            Transparent BG
          </label>
        </div>
      `}
      
      <div id="layers-list" class=${isCollapsed ? 'hidden' : ''} style="display:flex; flex-direction:column; gap:2px; flex:1; overflow-y:auto; overflow-x:hidden; padding:0 4px 8px; -webkit-overflow-scrolling: touch; touch-action: pan-y;">
        ${layers.map((layer, idx) => html`
          <div key=${layer.id}>
            <div 
              class=${`layer-item ${idx === activeIndex ? 'active' : ''}`}
              onClick=${() => handleSwitch(idx)}
              draggable="true"
              onDragStart=${e => handleDragStart(e, idx)}
              onDragOver=${e => handleDragOver(e, idx)}
              onDrop=${e => handleDrop(e, idx)}
              onDragEnd=${handleDragEnd}
              style=${`padding:6px; font-size:11px; ${dropIndex === idx ? 'outline:1px dashed var(--accent); outline-offset:-1px;' : ''}`}
              title="Drag to reorder layer"
            >
              <button
                class="layer-icon-btn"
                onClick=${e => toggleVisibility(e, idx)}
                aria-label=${layer.visible === false ? `Show ${layer.name}` : `Hide ${layer.name}`}
                aria-pressed=${layer.visible !== false}
                title=${layer.visible === false ? 'Show layer' : 'Hide layer'}
              >${layer.visible === false ? '\u25CB' : '\u25C9'}</button>
              <button
                class="layer-icon-btn ${layer.locked ? 'locked' : ''}"
                onClick=${e => toggleLock(e, idx)}
                aria-label=${layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                aria-pressed=${!!layer.locked}
                title=${layer.locked ? 'Unlock layer' : 'Lock layer'}
              >${layer.locked ? '\u{1F512}' : '\u{1F513}'}</button>
              
              <span 
                style="flex:1; margin:0 6px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"
                onDblClick=${async (e) => {
                  e.stopPropagation();
                  const n = await askText('Rename layer:', layer.name);
                  if (n) commit('LAYER_RENAME', { idx, name: n });
                }}
              >
                ${layer.name}
              </span>
              <span class="layer-type-badge">${LAYER_TYPE_LABELS[layer.type] || layer.type}</span>

              <div class="layer-actions" style="display:flex; gap:2px;">
                <button class="small-btn" onClick=${(e) => handleExportLayer(e, layer)} disabled=${exporting} aria-label=${`Export ${layer.name} as PNG`} title=${`Export ${layer.name} as PNG`} style="padding:0 3px; font-size:9px;">⇩</button>
                ${layer.type === 'tile' && layer.name !== 'Foreground' && html`
                  <button class="small-btn" onClick=${(e) => handleMoveToForeground(e, idx)} title="Move content to Foreground" style="padding:0 2px; font-size:9px;">\u2197\uFE0F</button>
                `}
                <button class="small-btn" onClick=${(e) => moveLayer(e, idx, -1)} style="padding:0 2px; font-size:9px;">\u25B2</button>
                <button class="small-btn" onClick=${(e) => moveLayer(e, idx, 1)} style="padding:0 2px; font-size:9px;">\u25BC</button>
                <button class="small-btn danger" onClick=${(e) => deleteLayer(e, idx)} style="padding:0 2px; font-size:9px;">\u2715</button>
              </div>
            </div>

            ${idx === activeIndex && html`
              <div style="background:var(--surface3); padding:6px; border-bottom:1px solid var(--border); font-size:10px;">
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
                  <span>Scroll X</span>
                  <input 
                    type="range" min="0" max="2" step="0.05" 
                    value=${layer.scrollSpeedX || 1} 
                    onChange=${e => commit('LAYER_UPDATE', { idx, changes: { scrollSpeedX: parseFloat(e.target.value) } })}
                    style="flex:1; height:4px;"
                  />
                  <span style="width:24px;">${(layer.scrollSpeedX || 1).toFixed(2)}</span>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span>Scroll Y</span>
                  <input 
                    type="range" min="0" max="2" step="0.05" 
                    value=${layer.scrollSpeedY || 1} 
                    onChange=${e => commit('LAYER_UPDATE', { idx, changes: { scrollSpeedY: parseFloat(e.target.value) } })}
                    style="flex:1; height:4px;"
                  />
                  <span style="width:24px;">${(layer.scrollSpeedY || 1).toFixed(2)}</span>
                </div>
                <div style="display:flex; align-items:center; gap:12px; margin-top:4px; flex-wrap: wrap;">
                  <label style="display:flex; align-items:center; gap:4px; width:100%;">
                    <span>Placement</span>
                    <select
                      value=${['grid', 'row', 'column', 'freeform'].includes(layer.placementMode) ? layer.placementMode : 'grid'}
                      onClick=${e => e.stopPropagation()}
                      onChange=${e => updatePlacementMode(e, idx)}
                      style="flex:1; min-width:0;"
                      title="Grid: snap X and Y · Row: snap Y · Column: snap X · Freeform: snap neither"
                    >
                      <option value="grid">Snap to Grid</option>
                      <option value="row">Snap to Row</option>
                      <option value="column">Snap to Column</option>
                      <option value="freeform">Freeform</option>
                    </select>
                  </label>
                  <label style="display:flex; align-items:center; gap:4px;">
                    <input 
                      type="checkbox" 
                      checked=${layer.infiniteTilingX || false} 
                      onInput=${e => toggleTilingX(e, idx)}
                    />
                    <span>Tile X</span>
                  </label>
                  <label style="display:flex; align-items:center; gap:4px;">
                    <input 
                      type="checkbox" 
                      checked=${layer.infiniteTilingY || false} 
                      onInput=${e => toggleTilingY(e, idx)}
                    />
                    <span>Tile Y</span>
                  </label>
                  <label style="display:flex; align-items:center; gap:4px;">
                    <input 
                      type="checkbox" 
                      checked=${layer.solid !== false} 
                      onChange=${e => commit('LAYER_UPDATE', { idx, changes: { solid: e.target.checked } })}
                    />
                    <span>Solid</span>
                  </label>
                  <label style="display:flex; align-items:center; gap:4px;">
                    <input 
                      type="checkbox" 
                      checked=${layer.scaleToGrid !== false} 
                      onChange=${e => { commit('LAYER_UPDATE', { idx, changes: { scaleToGrid: e.target.checked } }); events.emit('map-changed'); }}
                    />
                    <span>Fit to Grid</span>
                  </label>
                </div>
                <div style="display:flex; gap:4px; margin-top:6px; border-top:1px solid var(--border); padding-top:6px;">
                  <button class="small-btn" onClick=${(e) => offsetLayer(e, idx)} title="Offset layer contents">Offset...</button>
                  <button class="small-btn danger" onClick=${e => clearLayer(e, idx)} disabled=${!!layer.locked}>Clear All</button>
                </div>
              </div>
            `}
          </div>
        `)}
      </div>
    </div>
  `;
}
