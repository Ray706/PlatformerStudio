// editor/prefab-panel.js \u2014 R30.2: Prefab Library
// Allows saving clusters of tiles and entities as reusable prefabs.
import { state, commit, nextId, getTileAt, markUserEdit } from './state.js';
import { events } from '../utils/events.js';
import { html, useState, useEffect } from '../utils/vdom.js';
import { askConfirm, askText } from '../utils/dialogs.js';

/**
 * Capture the current selection (from canvas-editor) as a prefab.
 * Expects state to have a `selection` object with x1, y1, x2, y2.
 */
export async function captureSelectionAsPrefab() {
  const sel = state.selection;
  if (!sel) return;

  const x1 = Math.min(sel.x1, sel.x2);
  const y1 = Math.min(sel.y1, sel.y2);
  const x2 = Math.max(sel.x1, sel.x2);
  const y2 = Math.max(sel.y1, sel.y2);
  const w = x2 - x1 + 1;
  const h = y2 - y1 + 1;

  // Capture tile data from all visible tile layers within selection bounds
  const layers = [];
  for (const layer of state.map.layers) {
    if (layer.type !== 'tile' || !layer.visible) continue;
    const data = [];
    for (let r = 0; r < h; r++) {
      const row = [];
      for (let c = 0; c < w; c++) {
        row.push(getTileAt(layer, x1 + c, y1 + r));
      }
      data.push(row);
    }
    // Only include layers that have content in the selection
    if (data.some(row => row.some(t => t !== null))) {
      layers.push({ name: layer.name, data });
    }
  }

  // Capture entities within selection bounds
  const entities = state.map.entities
    .filter(e => e.x >= x1 && e.x <= x2 && e.y >= y1 && e.y <= y2)
    .map(e => ({ ...e, x: e.x - x1, y: e.y - y1 }));

  // Capture narrative nodes within bounds
  const narrativeNodes = (state.map.narrativeNodes || [])
    .filter(n => n.x >= x1 && n.x <= x2 && n.y >= y1 && n.y <= y2)
    .map(n => ({ ...n, x: n.x - x1, y: n.y - y1 }));

  const name = await askText('Prefab name:', `Prefab ${state.prefabs.length + 1}`);
  if (!name) return;

  const prefab = {
    id: nextId(),
    name,
    width: w,
    height: h,
    layers,
    entities,
    narrativeNodes,
    createdAt: Date.now()
  };

  commit('PREFAB_ADD', prefab);
  events.emit('map-changed');
  return prefab;
}

/**
 * Place a prefab at the given tile coordinates.
 */
export function placePrefab(prefab, tx, ty) {
  // One undo step for the whole placement: snapshot first, then untracked writes.
  commit('CANVAS_START', null, true);
  // Place tiles
  for (const layer of prefab.layers) {
    // Find matching layer or use active
    let targetLayer = state.map.layers.find(l => l.name === layer.name);
    if (!targetLayer) targetLayer = state.map.layers[state.activeLayerIndex];
    if (!targetLayer || targetLayer.type !== 'tile') continue;

    const lIdx = state.map.layers.indexOf(targetLayer);
    for (let r = 0; r < layer.data.length; r++) {
      for (let c = 0; c < layer.data[r].length; c++) {
        const tid = layer.data[r][c];
        if (!tid) continue;
        const mapX = tx + c;
        const mapY = ty + r;
        if (mapY >= 0 && mapY < state.map.height && mapX >= 0 && mapX < state.map.width) {
          commit('TILE_DRAW', { lIdx, tx: mapX, ty: mapY, tileId: tid }, false);
        }
      }
    }
  }

  // Place entities
  for (const ent of (prefab.entities || [])) {
    const targetLayer = ent.type === 'decoration'
      ? state.map.layers.find(layer => layer.type === 'decoration')
      : state.map.layers.find(layer => layer.type === 'entity' || layer.type === 'entities');
    if (ent.type === 'decoration' && !targetLayer) continue;
    const newEnt = {
      ...ent,
      id: nextId(),
      x: tx + ent.x,
      y: ty + ent.y,
      layerId: targetLayer?.id || undefined,
    };
    delete newEnt.createdAt; // Don't copy metadata
    commit('ENTITY_ADD', newEnt, false);
  }

  // Place narrative nodes
  for (const node of (prefab.narrativeNodes || [])) {
    const newNode = {
      ...node,
      id: nextId(),
      x: tx + node.x,
      y: ty + node.y,
    };
    commit('NARRATIVE_ADD', newNode, false);
  }

  markUserEdit();
  events.emit('map-changed');
}

export function PrefabPanel() {
  const [updateTrigger, setUpdateTrigger] = useState(0);

  useEffect(() => {
    const unsub = events.on('map-changed', () => setUpdateTrigger(t => t + 1));
    return unsub;
  }, []);

  const deletePrefab = async (id) => {
    if (!(await askConfirm('Delete this prefab?', { okLabel: 'Delete', danger: true }))) return;
    commit('PREFAB_DELETE', id);
  };

  const placeAtOrigin = (prefab) => {
    placePrefab(prefab, 0, 0);
  };

  const hasSelection = state.selection != null;

  return html`
    <div style="max-width:900px;">
      <h2 style="margin-bottom:12px;font-size:15px;">Prefab Library</h2>
      <p style="color:#888;font-size:12px;margin-bottom:12px;">
        Save tile/entity clusters as reusable prefabs. Select tiles on the canvas first, then click "Save Selection as Prefab".
      </p>

      <button 
        class="small-btn accent" 
        style="margin-bottom:16px; width:100%; padding:8px;"
        disabled=${!hasSelection}
        onClick=${async () => {
          const result = await captureSelectionAsPrefab();
          if (result) setUpdateTrigger(t => t + 1);
        }}
      >${hasSelection ? 'Save Selection as Prefab' : '(Select an area on canvas first)'}</button>

      ${state.prefabs.length === 0 ? html`
        <div style="text-align:center; padding:24px; color:#666; font-size:13px;">
          No prefabs yet. Select tiles on the canvas and save them here.
        </div>
      ` : html`
        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:10px;">
          ${state.prefabs.map(prefab => html`
            <div style="background:var(--surface2); border:1px solid var(--border); border-radius:6px; padding:10px; display:flex; flex-direction:column; gap:6px;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-weight:600; font-size:13px;">${prefab.name}</span>
                <span style="font-size:10px; color:var(--text-dim);">${prefab.width}x${prefab.height}</span>
              </div>
              <div style="font-size:10px; color:#888;">
                ${prefab.layers.length} layer(s), ${prefab.entities?.length || 0} entit${prefab.entities?.length === 1 ? 'y' : 'ies'}
              </div>
              <div style="display:flex; gap:4px; margin-top:auto;">
                <button class="small-btn" style="flex:1;" onClick=${() => placeAtOrigin(prefab)}>Place at (0,0)</button>
                <button class="small-btn danger" style="padding:0 8px;" onClick=${async () => { await deletePrefab(prefab.id); setUpdateTrigger(t => t + 1); }}>\u2715</button>
              </div>
            </div>
          `)}
        </div>
      `}
    </div>
  `;
}
