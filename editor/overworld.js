import {
  state, commit, nextId, normalizeDocument, getTileIdFromIndex,
  serializeMap, validateOverworld, validateDocumentShape
} from './state.js';
import { repairGraph, autoLayoutNodes } from '../utils/overworld-graph.js';
import { floodFillCells } from '../utils/overworld-fill.js';
import { hitNode, hitEntity, nextNodeSelection } from '../utils/overworld-selection.js';
import { events } from '../utils/events.js';
import { getCollaborationSession } from '../utils/collaboration.js';
import { getCollaborationOverlay, setCollaborationOverlay, onCollaborationOverlay, peerNodeMarkers } from '../utils/overworld-presence.js';
import { readJSON, writeJSON } from '../utils/local-storage.js';
import { checkImageBudget } from '../utils/budgeted-image.js';
import { findTileById, countTileUsage } from '../utils/tile-index.js';
import { setStatus } from '../utils/ui.js';
import { html, useState, useRef, useEffect } from '../utils/vdom.js';
import { EntitiesPanel, ENTITY_DEFS } from './entities-panel.js';
import { FXPanel } from './fx-panel.js';

const DEFAULT_MAP = { width: 30, height: 20, tileSize: 64 };

function mapPack() {
  return state.sprites.find(sprite => sprite.id === 'default-overworld');
}

function ensureDocument() {
  return normalizeDocument(state.overworld || {
    ...DEFAULT_MAP, kind: 'overworld', name: 'Overworld', enabled: false
  }, 'overworld');
}

function tileAt(document, layer, tx, ty) {
  if (!layer || tx < 0 || ty < 0 || tx >= document.width || ty >= document.height) return null;
  if (layer.data instanceof Int32Array) return getTileIdFromIndex(layer.data[ty * document.width + tx]);
  return layer.data?.[ty]?.[tx] || null;
}

function activeLayer(document) {
  return document.layers.find(layer => layer.id === document.editor?.activeLayerId)
    || document.layers.find(layer => layer.type === 'tile')
    || document.layers[0];
}

function tileThumb({ sprite, tile }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !sprite?.img || !tile) return;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const width = Number(tile.sw) || 64;
    const height = Number(tile.sh) || 64;
    ctx.clearRect(0, 0, width, height);
    const scale = Math.min(width / tile.sw, height / tile.sh);
    ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh,
      (width - tile.sw * scale) / 2, (height - tile.sh * scale) / 2,
      tile.sw * scale, tile.sh * scale);
  }, [sprite, tile]);
  return html`<canvas ref=${ref} width=${Number(tile?.sw) || 64} height=${Number(tile?.sh) || 64}
    class="ow-palette-tile-image"></canvas>`;
}

function OverworldIcon({ name }) {
  return html`<svg class="ow-tool-icon" aria-hidden="true" focusable="false">
    <use href=${`assets/icons/overworld.svg#${name}`} />
  </svg>`;
}

function downloadBlob(name, content) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function OverworldEditor() {
  const [, rerender] = useState(0);
  const [selectedNode, setSelectedNode] = useState(null);
  const [selectedNodes, setSelectedNodes] = useState([]);
  const [tileSelection, setTileSelection] = useState(null);
  const [selectedTile, setSelectedTile] = useState(null);
  const [paletteKind, setPaletteKind] = useState('tiles');
  const [selectedEntityDef, setSelectedEntityDef] = useState(null);
  const [selectedOverworldEntity, setSelectedOverworldEntity] = useState(null);
  const [newLayerType, setNewLayerType] = useState('tile');
  const [tool, setTool] = useState('paint');
  const [selectedPrefabId, setSelectedPrefabId] = useState(null);
  const [mobileSheet, setMobileSheet] = useState('tools');
  const [collapsedPanels, setCollapsedPanels] = useState({});
  const [dragging, setDragging] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [collabTick, setCollabTick] = useState(0);
  const [hoverCell, setHoverCell] = useState(null);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favoriteTiles, setFavoriteTiles] = useState(() => {
    const saved = readJSON('ps_overworld_favorites', []);
    return new Set(Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : []);
  });
  const [recentTiles, setRecentTiles] = useState(() => {
    const saved = readJSON('ps_overworld_recent', []);
    return Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : [];
  });
  const canvasRef = useRef(null);
  const minimapRef = useRef(null);
  const fileRef = useRef(null);
  const tilesetFileRef = useRef(null);
  const mobileSheetRef = useRef(mobileSheet);
  const collapsedPanelsRef = useRef(collapsedPanels);
  const viewRef = useRef({ zoom: 1, panX: 0, panY: 0, dpr: 1 });
  const dragRef = useRef(null);
  const strokeRef = useRef(null);
  const clipboardRef = useRef(null);
  const pasteModeRef = useRef(false);
  const tileSelectionRef = useRef(null);
  const longPressRef = useRef(null);
  const hoverCellRef = useRef(null);

  mobileSheetRef.current = mobileSheet;
  collapsedPanelsRef.current = collapsedPanels;

  const document = ensureDocument();
  const layer = activeLayer(document);
  const prefabs = document.prefabs || [];
  const sprite = mapPack();
  const usageCounts = countTileUsage(document, {
    revision: state.revision,
    resolveTileId: index => getTileIdFromIndex(index),
  });
  const normalizedQuery = paletteQuery.trim().toLowerCase();
  const paletteTiles = (sprite?.tiles || [])
    .filter(tile => !tile.hidden)
    .filter(tile => !favoritesOnly || favoriteTiles.has(tile.id))
    .filter(tile => !normalizedQuery || `${tile.id} ${tile.name || ''} ${tile.category || ''}`.toLowerCase().includes(normalizedQuery));

  const selectPaletteTile = tileId => {
    setSelectedTile(tileId);
    setTool('paint');
    const nextRecent = [tileId, ...recentTiles.filter(id => id !== tileId)].slice(0, 12);
    setRecentTiles(nextRecent);
    writeJSON('ps_overworld_recent', nextRecent);
  };

  const toggleFavorite = tileId => {
    const next = new Set(favoriteTiles);
    if (next.has(tileId)) next.delete(tileId); else next.add(tileId);
    setFavoriteTiles(next);
    writeJSON('ps_overworld_favorites', [...next]);
  };

  const togglePanel = panelId => {
    setCollapsedPanels(previous => ({ ...previous, [panelId]: !previous[panelId] }));
  };

  const openPanel = panelId => {
    const wasCollapsed = !!collapsedPanels[panelId];
    setCollapsedPanels(previous => ({ ...previous, [panelId]: false }));
    setMobileSheet(current => current === panelId && !wasCollapsed ? null : panelId);
  };

  useEffect(() => {
    if (!state.overworld?.layers?.length) {
      commit('OVERWORLD_SET', { ...state.overworld, ...DEFAULT_MAP }, false);
    }
    const redraw = () => rerender(value => value + 1);
    const offMap = events.on('map-changed', redraw);
    const offOverworld = events.on('overworld-changed', redraw);
    const offSprites = events.on('sprites-changed', redraw);
    const offPanel = events.on('overworld-open-panel', panelId => {
      const currentPanel = mobileSheetRef.current;
      const isCollapsed = !!collapsedPanelsRef.current[panelId];
      if (panelId && currentPanel === panelId && !isCollapsed) {
        setMobileSheet(null);
        redraw();
        return;
      }
      if (panelId) {
        setCollapsedPanels(previous => ({ ...previous, [panelId]: false }));
      }
      setMobileSheet(panelId);
      redraw();
    });
    const offFocusNode = events.on('overworld-focus-node', nodeId => {
      if ((state.overworld?.nodes || []).some(node => node.id === nodeId)) {
        setSelectedNode(nodeId);
        setMobileSheet('nodes');
        redraw();
      }
    });
    const onKey = event => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
      const step = document.tileSize / viewRef.current.zoom;
      if (event.key === 'ArrowLeft') viewRef.current.panX -= step;
      else if (event.key === 'ArrowRight') viewRef.current.panX += step;
      else if (event.key === 'ArrowUp') viewRef.current.panY -= step;
      else if (event.key === 'ArrowDown') viewRef.current.panY += step;
      else return;
      event.preventDefault();
      clampPan();
      commit('OVERWORLD_UPDATE', {
        editor: {
          ...state.overworld.editor,
          zoom: viewRef.current.zoom,
          panX: viewRef.current.panX,
          panY: viewRef.current.panY
        }
      }, false);
      redraw();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      offMap(); offOverworld(); offSprites(); offPanel(); offFocusNode();
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const worldSize = () => ({
    width: document.width * document.tileSize,
    height: document.height * document.tileSize
  });

  const renderCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { zoom, panX, panY, dpr } = viewRef.current;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = document.bgColor || '#008EFD';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(zoom * dpr, 0, 0, zoom * dpr, -panX * zoom * dpr, -panY * zoom * dpr);

    for (const currentLayer of document.layers) {
      if (currentLayer.visible === false) continue;
      ctx.globalAlpha = Number.isFinite(currentLayer.opacity) ? currentLayer.opacity : 1;
      if (currentLayer.type === 'tile') {
        for (let ty = 0; ty < document.height; ty++) {
          for (let tx = 0; tx < document.width; tx++) {
            const id = tileAt(document, currentLayer, tx, ty);
            const found = id && findTileById(sprite?.tiles, id);
            if (found && sprite.img) {
              ctx.drawImage(sprite.img, found.sx, found.sy, found.sw, found.sh,
                tx * document.tileSize, ty * document.tileSize, document.tileSize, document.tileSize);
            }
          }
        }
      } else if (currentLayer.type === 'entity' || currentLayer.type === 'decoration') {
        for (const entity of document.entities || []) {
          if (entity.layerId !== currentLayer.id) continue;
          const previewPosition = dragRef.current?.kind === 'entity' && dragRef.current.id === entity.id
            ? dragRef.current
            : entity;
          const x = Number(previewPosition.previewX ?? previewPosition.x) * document.tileSize;
          const y = Number(previewPosition.previewY ?? previewPosition.y) * document.tileSize;
          const source = entity.tileId && state.sprites.map(owner => ({ owner, tile: findTileById(owner.tiles, entity.tileId) }))
            .find(entry => entry.tile && (entry.owner._paletteImg || entry.owner.img));
          if (source) {
            const width = Number(source.tile.sw) || document.tileSize;
            const height = Number(source.tile.sh) || document.tileSize;
            const scale = Math.min(document.tileSize / width, document.tileSize / height);
            const drawWidth = width * scale;
            const drawHeight = height * scale;
            ctx.drawImage(source.owner._paletteImg || source.owner.img, source.tile.sx, source.tile.sy, width, height,
              x + (document.tileSize - drawWidth) / 2, y + document.tileSize - drawHeight, drawWidth, drawHeight);
          } else {
            const def = ENTITY_DEFS.find(entry => entry.type === entity.type && entry.subtype === entity.subtype);
            ctx.fillStyle = 'rgba(16,24,32,.8)';
            ctx.fillRect(x + 4, y + 4, document.tileSize - 8, document.tileSize - 8);
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `${Math.max(12, document.tileSize * 0.5)}px sans-serif`;
            ctx.fillText(def?.icon || entity.subtype?.[0]?.toUpperCase() || '?', x + document.tileSize / 2, y + document.tileSize / 2);
          }
          if (selectedOverworldEntity === entity.id) {
            ctx.strokeStyle = '#00aaff';
            ctx.lineWidth = 3 / zoom;
            ctx.strokeRect(x, y, document.tileSize, document.tileSize);
          }
        }
      }
    }
    ctx.globalAlpha = 1;

    if (state.showGrid !== false) {
      ctx.strokeStyle = 'rgba(255,255,255,.12)';
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      for (let x = 0; x <= document.width; x++) {
        ctx.moveTo(x * document.tileSize, 0);
        ctx.lineTo(x * document.tileSize, document.height * document.tileSize);
      }
      for (let y = 0; y <= document.height; y++) {
        ctx.moveTo(0, y * document.tileSize);
        ctx.lineTo(document.width * document.tileSize, y * document.tileSize);
      }
      ctx.stroke();
    }

    ctx.setLineDash([8 / zoom, 6 / zoom]);
    for (const connection of document.connections || []) {
      const from = document.nodes.find(node => node.id === connection.from);
      const to = document.nodes.find(node => node.id === connection.to);
      if (!from || !to) continue;
      ctx.strokeStyle = connection.locked ? '#ffcc0088' : '#ffffff88';
      ctx.lineWidth = 3 / zoom;
      if (connection.requires) ctx.strokeStyle = '#ff8866aa';
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      if (connection.directed !== false) {
        // OW27.13: arrowhead at the target, just outside the node marker.
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        const tip = 14 / zoom;
        const size = 9 / zoom;
        const tipX = to.x - Math.cos(angle) * tip;
        const tipY = to.y - Math.sin(angle) * tip;
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - Math.cos(angle - 0.45) * size, tipY - Math.sin(angle - 0.45) * size);
        ctx.lineTo(tipX - Math.cos(angle + 0.45) * size, tipY - Math.sin(angle + 0.45) * size);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.setLineDash([]);

    for (const node of document.nodes || []) {
      const selected = selectedNodes.includes(node.id) || node.id === selectedNode;
      ctx.fillStyle = node.cleared ? '#44cc44' : (node.locked ? '#666' : '#ffcc00');
      ctx.strokeStyle = selected ? '#00aaff' : '#fff';
      ctx.lineWidth = (selected ? 4 : 2) / zoom;
      ctx.beginPath();
      ctx.arc(node.x, node.y, 12 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `${10 / zoom}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(node.label || '?', node.x, node.y + 24 / zoom);
    }
    // OW27.18: conflict outlines (red, dashed) and collaborator markers (magenta ring + names).
    const collab = getCollaborationOverlay();
    const peerMarkers = peerNodeMarkers(collab.peers, collab.selfId);
    ctx.lineWidth = 2 / zoom;
    for (const node of document.nodes || []) {
      const conflicted = collab.conflictNodeIds.has(node.id);
      const peersHere = peerMarkers.get(node.id);
      if (conflicted) {
        ctx.strokeStyle = '#ff4d4d';
        ctx.setLineDash([4 / zoom, 3 / zoom]);
        ctx.beginPath();
        ctx.arc(node.x, node.y, 18 / zoom, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (peersHere) {
        ctx.strokeStyle = '#ff66ff';
        ctx.beginPath();
        ctx.arc(node.x, node.y, 23 / zoom, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ff66ff';
        ctx.font = `${9 / zoom}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(peersHere.join(', '), node.x, node.y - 27 / zoom);
      }
    }
    ctx.setLineDash([]);
    if (tileSelection) {
      const minX = Math.min(tileSelection.x1, tileSelection.x2);
      const minY = Math.min(tileSelection.y1, tileSelection.y2);
      const width = Math.abs(tileSelection.x2 - tileSelection.x1) + 1;
      const height = Math.abs(tileSelection.y2 - tileSelection.y1) + 1;
      ctx.strokeStyle = '#00aaff';
      ctx.lineWidth = 3 / zoom;
      ctx.setLineDash([5 / zoom, 4 / zoom]);
      ctx.strokeRect(minX * document.tileSize, minY * document.tileSize,
        width * document.tileSize, height * document.tileSize);
      ctx.setLineDash([]);
    }
    if (hoverCell) {
      ctx.strokeStyle = '#ffffffaa';
      ctx.lineWidth = 2 / zoom;
      ctx.strokeRect(hoverCell.tx * document.tileSize + 1 / zoom, hoverCell.ty * document.tileSize + 1 / zoom,
        document.tileSize - 2 / zoom, document.tileSize - 2 / zoom);
    }
    if (showDiagnostics) {
      ctx.fillStyle = '#fff';
      ctx.font = `${Math.max(10, 10 / zoom)}px monospace`;
      ctx.textAlign = 'left';
      for (const node of document.nodes || []) {
        ctx.fillText(node.id.slice(0, 8), node.x + 16 / zoom, node.y - 12 / zoom);
      }
    }
    const minimap = minimapRef.current;
    if (minimap) {
      const miniCtx = minimap.getContext('2d');
      const sx = minimap.width / Math.max(1, worldSize().width);
      const sy = minimap.height / Math.max(1, worldSize().height);
      miniCtx.fillStyle = document.bgColor || '#008EFD';
      miniCtx.fillRect(0, 0, minimap.width, minimap.height);
      miniCtx.fillStyle = '#6fa65c';
      for (const currentLayer of document.layers) {
        if (currentLayer.visible === false || currentLayer.type !== 'tile') continue;
        for (let ty = 0; ty < document.height; ty++) for (let tx = 0; tx < document.width; tx++) {
          if (tileAt(document, currentLayer, tx, ty)) {
            miniCtx.fillRect(tx * document.tileSize * sx, ty * document.tileSize * sy,
              Math.max(1, document.tileSize * sx), Math.max(1, document.tileSize * sy));
          }
        }
      }
      const canvasWidth = canvas.clientWidth / zoom;
      const canvasHeight = canvas.clientHeight / zoom;
      miniCtx.strokeStyle = '#fff';
      miniCtx.strokeRect(panX * sx, panY * sy, canvasWidth * sx, canvasHeight * sy);
    }
    void width; void height;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let fitted = false;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      if (!fitted) {
        const size = worldSize();
        const storedZoom = Number(document.editor?.zoom);
        const hasStoredViewport = Number.isFinite(storedZoom) && storedZoom !== 1
          || Number(document.editor?.panX) !== 0 || Number(document.editor?.panY) !== 0;
        const fitZoom = Math.min(rect.width / size.width, rect.height / size.height);
        viewRef.current = {
          zoom: hasStoredViewport ? Math.max(.1, Math.min(8, storedZoom)) : fitZoom,
          panX: hasStoredViewport ? Number(document.editor?.panX) || 0 : 0,
          panY: hasStoredViewport ? Number(document.editor?.panY) || 0 : 0,
          dpr
        };
        clampPan();
        setZoomPercent(Math.round(viewRef.current.zoom * 100));
        fitted = true;
      } else {
        viewRef.current.dpr = dpr;
      }
      renderCanvas();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [document.width, document.height, document.tileSize]);

  useEffect(() => { renderCanvas(); }, [document, selectedNode, selectedNodes, selectedOverworldEntity, tileSelection, hoverCell, showDiagnostics, selectedTile, tool, dragging, collabTick]);

  // OW27.18: re-draw when collaborators or conflicts change, and publish the selected node.
  useEffect(() => onCollaborationOverlay(() => setCollabTick(n => n + 1)), []);
  useEffect(() => {
    setCollaborationOverlay({ selectedNodeId: selectedNode || null });
    getCollaborationSession()?.publishPresence({ overworldNodeId: selectedNode || null });
  }, [selectedNode]);
  useEffect(() => () => {
    setCollaborationOverlay({ selectedNodeId: null });
    getCollaborationSession()?.publishPresence({ overworldNodeId: null });
  }, []);

  const screenToWorld = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const view = viewRef.current;
    return {
      x: view.panX + (event.clientX - rect.left) / view.zoom,
      y: view.panY + (event.clientY - rect.top) / view.zoom
    };
  };

  const clampPan = () => {
    const canvas = canvasRef.current;
    const view = viewRef.current;
    if (!canvas) return;
    const width = canvas.clientWidth / view.zoom;
    const height = canvas.clientHeight / view.zoom;
    const size = worldSize();
    view.panX = Math.max(0, Math.min(view.panX, Math.max(0, size.width - width)));
    view.panY = Math.max(0, Math.min(view.panY, Math.max(0, size.height - height)));
  };

  const persistViewport = () => {
    const view = viewRef.current;
    commit('OVERWORLD_UPDATE', {
      editor: {
        ...state.overworld.editor,
        zoom: view.zoom,
        panX: view.panX,
        panY: view.panY
      }
    }, false);
  };

  const placeEntityAt = event => {
    if (!selectedEntityDef) {
      setStatus('Select an entity from the palette first.');
      return;
    }
    if (!layer || layer.locked) {
      setStatus('Select an unlocked entity layer to place entities.');
      return;
    }
    const isDecoration = selectedEntityDef.type === 'decoration';
    if (isDecoration ? layer.type !== 'decoration' : layer.type !== 'entity') {
      setStatus(isDecoration ? 'Select a Decoration layer.' : 'Select an Entity layer.');
      return;
    }
    const cell = cellFromEvent(event);
    if (cell.tx < 0 || cell.ty < 0 || cell.tx >= document.width || cell.ty >= document.height) return;
    const entity = {
      id: nextId(), type: selectedEntityDef.type, subtype: selectedEntityDef.subtype,
      x: cell.tx, y: cell.ty, layerId: layer.id,
      tileId: selectedEntityDef.defaultTileId || null,
      ...(selectedEntityDef.rotation ? { rotation: selectedEntityDef.rotation } : {}),
      props: { ...(selectedEntityDef.defaultProps || {}) }
    };
    commit('OVERWORLD_ENTITY_ADD', entity);
    setSelectedOverworldEntity(entity.id);
  };

  const paintAt = (event, erase = !selectedTile) => {
    const point = screenToWorld(event);
    const tx = Math.floor(point.x / document.tileSize);
    const ty = Math.floor(point.y / document.tileSize);
    if (!layer || layer.locked) return;
    if (layer.type === 'entity' || layer.type === 'decoration') {
      if (erase) {
        const entity = (document.entities || []).find(entry => entry.layerId === layer.id &&
          Math.floor(entry.x) === tx && Math.floor(entry.y) === ty);
        if (entity) commit('OVERWORLD_ENTITY_DELETE', entity.id);
      }
      return;
    }
    if (layer.type !== 'tile') return;
    const key = `${tx}:${ty}`;
    if (strokeRef.current && !strokeRef.current.cells.has(key)) {
      strokeRef.current.cells.set(key, {
        tx, ty, prevId: tileAt(document, layer, tx, ty),
        tileId: erase ? null : selectedTile
      });
    }
    commit(erase ? 'OVERWORLD_TILE_ERASE' : 'OVERWORLD_TILE_DRAW', {
      layerId: layer.id, tx, ty, tileId: selectedTile
    }, false);
  };

  const strokeCells = (cells, tileId) => {
    if (!layer || layer.type !== 'tile') return;
    const unique = new Map();
    for (const cell of cells) {
      if (cell.tx < 0 || cell.ty < 0 || cell.tx >= document.width || cell.ty >= document.height) continue;
      const key = `${cell.tx}:${cell.ty}`;
      if (!unique.has(key)) unique.set(key, {
        tx: cell.tx, ty: cell.ty,
        tileId: Object.prototype.hasOwnProperty.call(cell, 'tileId') ? cell.tileId : tileId,
        prevId: tileAt(document, layer, cell.tx, cell.ty)
      });
    }
    if (unique.size) commit('OVERWORLD_TILE_STROKE', { layerId: layer.id, cells: [...unique.values()] });
  };

  const fillAt = (event) => {
    const point = screenToWorld(event);
    const tx = Math.floor(point.x / document.tileSize);
    const ty = Math.floor(point.y / document.tileSize);
    const target = tileAt(document, layer, tx, ty);
    const replacement = selectedTile;
    if (!layer || layer.type !== 'tile' || target === replacement) return;
    const cells = floodFillCells({
      width: document.width, height: document.height, startX: tx, startY: ty,
      tileAt: (x, y) => tileAt(document, layer, x, y)
    });
    strokeCells(cells, replacement);
  };

  const eyedrop = event => {
    const point = screenToWorld(event);
    const tx = Math.floor(point.x / document.tileSize);
    const ty = Math.floor(point.y / document.tileSize);
    const id = tileAt(document, layer, tx, ty);
    if (id) {
      setSelectedTile(id);
      setTool('paint');
    }
  };

  const cellFromEvent = event => {
    const point = screenToWorld(event);
    return {
      tx: Math.floor(point.x / document.tileSize),
      ty: Math.floor(point.y / document.tileSize)
    };
  };

  const lineCells = (start, end) => {
    const cells = [];
    let x = start.tx, y = start.ty;
    const dx = Math.abs(end.tx - x), sx = x < end.tx ? 1 : -1;
    const dy = -Math.abs(end.ty - y), sy = y < end.ty ? 1 : -1;
    let error = dx + dy;
    while (true) {
      cells.push({ tx: x, ty: y });
      if (x === end.tx && y === end.ty) break;
      const twice = 2 * error;
      if (twice >= dy) { error += dy; x += sx; }
      if (twice <= dx) { error += dx; y += sy; }
    }
    return cells;
  };

  const rectCells = (start, end) => {
    const cells = [];
    const minX = Math.min(start.tx, end.tx), maxX = Math.max(start.tx, end.tx);
    const minY = Math.min(start.ty, end.ty), maxY = Math.max(start.ty, end.ty);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (x === minX || x === maxX || y === minY || y === maxY) cells.push({ tx: x, ty: y });
      }
    }
    return cells;
  };

  const onPointerDown = (event) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    clearTimeout(longPressRef.current);
    if (event.pointerType === 'touch' || event.pointerType === 'pen') {
      longPressRef.current = setTimeout(() => {
        const rect = canvasRef.current.getBoundingClientRect();
        events.emit('show-tool-wheel', { x: event.clientX - rect.left, y: event.clientY - rect.top });
        navigator.vibrate?.(35);
      }, 600);
    }
    if (event.button === 1 || event.button === 2 || tool === 'pan') {
      dragRef.current = { kind: 'pan', x: event.clientX, y: event.clientY,
        panX: viewRef.current.panX, panY: viewRef.current.panY };
      setDragging(true);
      return;
    }
    const point = screenToWorld(event);
    if (tool === 'entity') {
      placeEntityAt(event);
      return;
    }
    if (tool === 'select') {
      const hit = hitNode(document.nodes, point, viewRef.current.zoom);
      if (hit) {
        setSelectedOverworldEntity(null);
        const nextIds = nextNodeSelection(selectedNodes, hit.id, event.shiftKey);
        setSelectedNodes(nextIds);
        setSelectedNode(hit.id);
        if (nextIds.includes(hit.id)) {
          dragRef.current = {
            kind: 'node', ids: nextIds, x: point.x, y: point.y,
            before: state.overworld.nodes.filter(node => nextIds.includes(node.id))
              .map(node => ({ ...node }))
          };
        }
        setDragging(nextIds.includes(hit.id));
      } else {
        const entityHit = hitEntity(document, point);
        if (entityHit) {
          const entityLayer = document.layers.find(entry => entry.id === entityHit.layerId);
          setSelectedOverworldEntity(entityHit.id);
          setSelectedNode(null);
          setSelectedNodes([]);
          if (entityLayer?.locked) {
            dragRef.current = null;
            setDragging(false);
          } else {
            dragRef.current = { kind: 'entity', id: entityHit.id, x: point.x, y: point.y, beforeX: entityHit.x, beforeY: entityHit.y, previewX: entityHit.x, previewY: entityHit.y };
            setDragging(true);
          }
          return;
        }
        setSelectedOverworldEntity(null);
        const cell = cellFromEvent(event);
        dragRef.current = { kind: 'select-rect', start: cell };
        const nextSelection = { x1: cell.tx, y1: cell.ty, x2: cell.tx, y2: cell.ty };
        tileSelectionRef.current = nextSelection;
        setTileSelection(nextSelection);
        setSelectedNode(null);
        setSelectedNodes([]);
        setDragging(true);
      }
      return;
    }
    if (pasteModeRef.current && clipboardRef.current && layer?.type === 'tile') {
      const anchor = cellFromEvent(event);
      const cells = clipboardRef.current.cells
        .map(cell => ({ tx: anchor.tx + cell.dx, ty: anchor.ty + cell.dy, tileId: cell.tileId }))
        .filter(cell => cell.tx >= 0 && cell.ty >= 0 && cell.tx < document.width && cell.ty < document.height);
      if (cells.length) commit('OVERWORLD_TILE_STROKE', { layerId: layer.id, cells });
      pasteModeRef.current = false;
      return;
    }
    if (tool === 'stamp') {
      const prefab = prefabs.find(entry => entry.id === selectedPrefabId);
      if (prefab && layer?.type === 'tile') {
        const anchor = cellFromEvent(event);
        strokeCells((prefab.cells || []).map(cell => ({
          tx: anchor.tx + cell.dx, ty: anchor.ty + cell.dy, tileId: cell.tileId
        })), null);
      }
      return;
    }
    if (tool === 'fill') { fillAt(event); return; }
    if (tool === 'eyedrop') { eyedrop(event); return; }
    if (tool === 'line' || tool === 'rect') {
      dragRef.current = { kind: 'shape', shape: tool, start: cellFromEvent(event) };
      setDragging(true);
      return;
    }
    setDragging(true);
    if (tool === 'paint' || tool === 'erase') strokeRef.current = { layerId: layer?.id, cells: new Map() };
    paintAt(event, tool === 'erase');
  };

  const onPointerMove = (event) => {
    const hover = cellFromEvent(event);
    if (hoverCellRef.current?.tx !== hover.tx || hoverCellRef.current?.ty !== hover.ty) {
      hoverCellRef.current = hover;
      setHoverCell(hover);
    }
    if (Math.abs(event.movementX || 0) > 4 || Math.abs(event.movementY || 0) > 4) {
      clearTimeout(longPressRef.current);
    }
    if (!dragRef.current && !dragging) return;
    if (dragRef.current?.kind === 'pan') {
      const view = viewRef.current;
      view.panX = dragRef.current.panX - (event.clientX - dragRef.current.x) / view.zoom;
      view.panY = dragRef.current.panY - (event.clientY - dragRef.current.y) / view.zoom;
      clampPan();
      renderCanvas();
      return;
    }
    if (dragRef.current?.kind === 'entity') {
      const cell = cellFromEvent(event);
      dragRef.current.previewX = cell.tx;
      dragRef.current.previewY = cell.ty;
      renderCanvas();
      return;
    }
    if (dragRef.current?.kind === 'node') {
      const point = screenToWorld(event);
      const dx = point.x - dragRef.current.x;
      const dy = point.y - dragRef.current.y;
      for (const id of dragRef.current.ids) {
        const node = state.overworld.nodes.find(entry => entry.id === id);
        if (node) commit('OVERWORLD_NODE_UPDATE', {
          id,
          changes: { x: node.x + dx, y: node.y + dy }
        }, false);
      }
      dragRef.current.x = point.x;
      dragRef.current.y = point.y;
      return;
    }
    if (dragRef.current?.kind === 'select-rect') {
      const cell = cellFromEvent(event);
      const nextSelection = { x1: dragRef.current.start.tx, y1: dragRef.current.start.ty, x2: cell.tx, y2: cell.ty };
      tileSelectionRef.current = nextSelection;
      setTileSelection(nextSelection);
      return;
    }
    if (tool === 'paint' || tool === 'erase') paintAt(event, tool === 'erase');
  };

  const onPointerUp = (event) => {
    clearTimeout(longPressRef.current);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    if (dragRef.current?.kind === 'entity') {
      const drag = dragRef.current;
      if (drag.previewX !== drag.beforeX || drag.previewY !== drag.beforeY) {
        commit('OVERWORLD_ENTITY_MOVE', {
          id: drag.id, before: { x: drag.beforeX, y: drag.beforeY },
          changes: { x: drag.previewX, y: drag.previewY }
        });
      }
    }
    if (dragRef.current?.kind === 'shape') {
      const end = cellFromEvent(event);
      const cells = dragRef.current.shape === 'line'
        ? lineCells(dragRef.current.start, end)
        : rectCells(dragRef.current.start, end);
      strokeCells(cells, selectedTile);
    }
    if (dragRef.current?.kind === 'select-rect' && tileSelectionRef.current) {
      // Selection is view state: an untracked commit, so it adds no undo step and leaves the project clean.
      commit('OVERWORLD_UPDATE', { selection: tileSelectionRef.current }, false);
    }
    if (dragRef.current?.kind === 'node') {
      commit('OVERWORLD_NODE_MOVE', {
        before: {
          ...state.overworld,
          nodes: state.overworld.nodes.map(node => {
            const original = dragRef.current.before.find(entry => entry.id === node.id);
            return original ? { ...node, x: original.x, y: original.y } : { ...node };
          })
        },
        changes: dragRef.current.ids.map(id => {
          const node = state.overworld.nodes.find(entry => entry.id === id);
          return { id, x: node?.x, y: node?.y };
        })
      });
    }
    if (dragRef.current?.kind === 'pan') persistViewport();
    dragRef.current = null;
    if (strokeRef.current?.cells.size) {
      commit('OVERWORLD_TILE_STROKE', {
        layerId: strokeRef.current.layerId,
        cells: [...strokeRef.current.cells.values()]
      });
    }
    strokeRef.current = null;
    setDragging(false);
  };

  const onWheel = (event) => {
    event.preventDefault();
    const before = screenToWorld(event);
    const view = viewRef.current;
    view.zoom = Math.max(.1, Math.min(8, view.zoom * (event.deltaY < 0 ? 1.1 : .9)));
    setZoomPercent(Math.round(view.zoom * 100));
    const rect = canvasRef.current.getBoundingClientRect();
    view.panX = before.x - (event.clientX - rect.left) / view.zoom;
    view.panY = before.y - (event.clientY - rect.top) / view.zoom;
    clampPan();
    persistViewport();
    renderCanvas();
  };

  const repairOverworld = () => {
    const levelIds = new Set(state.project.levels.map(level => level.id));
    const { document: fixed, fixes } = repairGraph(document, { levelIds });
    if (!fixes.length) { setStatus('Graph: nothing to repair.'); return; }
    commit('OVERWORLD_SET', fixed);
    setStatus(`Graph: repaired ${fixes.length} issue${fixes.length === 1 ? '' : 's'}.`);
  };

  const layoutOverworld = () => {
    const changes = autoLayoutNodes(document, {
      spacing: document.tileSize * 4, rowSpacing: document.tileSize * 2, snap: document.tileSize
    });
    if (!changes.length) { setStatus('Graph: layout already clean.'); return; }
    commit('OVERWORLD_NODE_MOVE', { changes });
    setStatus(`Graph: moved ${changes.length} node${changes.length === 1 ? '' : 's'}.`);
  };

  const addNode = () => {
    const index = document.nodes.length;
    const node = {
      id: nextId(),
      label: `Level ${index + 1}`, x: document.tileSize * (3 + index % Math.max(1, document.width - 6)),
      y: document.tileSize * (3 + Math.floor(index / Math.max(1, document.width - 6))),
      levelId: state.project.levels[0]?.id || '', cleared: false, locked: index > 0, visible: true
    };
    commit('OVERWORLD_NODE_ADD', node);
    setSelectedNode(node.id);
  };

  const selectionCells = () => {
    if (!tileSelection) return [];
    const cells = [];
    const minX = Math.min(tileSelection.x1, tileSelection.x2);
    const maxX = Math.max(tileSelection.x1, tileSelection.x2);
    const minY = Math.min(tileSelection.y1, tileSelection.y2);
    const maxY = Math.max(tileSelection.y1, tileSelection.y2);
    for (let ty = minY; ty <= maxY; ty++) for (let tx = minX; tx <= maxX; tx++) cells.push({ tx, ty });
    return cells;
  };

  const copySelection = () => {
    const cells = selectionCells();
    if (!cells.length || !layer) return;
    const minX = Math.min(tileSelection.x1, tileSelection.x2);
    const minY = Math.min(tileSelection.y1, tileSelection.y2);
    clipboardRef.current = {
      width: Math.abs(tileSelection.x2 - tileSelection.x1) + 1,
      height: Math.abs(tileSelection.y2 - tileSelection.y1) + 1,
      cells: cells.map(cell => ({ dx: cell.tx - minX, dy: cell.ty - minY, tileId: tileAt(document, layer, cell.tx, cell.ty) }))
    };
    setStatus('Overworld selection copied.');
    rerender(value => value + 1);
  };

  const cutSelection = () => {
    copySelection();
    const cells = selectionCells();
    if (cells.length) strokeCells(cells, null);
  };

  const pasteSelection = () => {
    if (!clipboardRef.current) return;
    pasteModeRef.current = true;
    setTool('paint');
    setStatus('Click the overworld to paste.');
  };

  const saveOverworldPrefab = () => {
    const cells = selectionCells();
    if (!cells.length || !layer) return;
    const minX = Math.min(tileSelection.x1, tileSelection.x2);
    const minY = Math.min(tileSelection.y1, tileSelection.y2);
    const prefab = {
      id: nextId(),
      name: `Brush ${prefabs.length + 1}`,
      width: Math.abs(tileSelection.x2 - tileSelection.x1) + 1,
      height: Math.abs(tileSelection.y2 - tileSelection.y1) + 1,
      cells: cells.map(cell => ({
        dx: cell.tx - minX, dy: cell.ty - minY,
        tileId: tileAt(document, layer, cell.tx, cell.ty)
      })).filter(cell => cell.tileId),
      createdAt: Date.now()
    };
    if (prefab.cells.length) {
      commit('OVERWORLD_PREFAB_ADD', prefab);
      setSelectedPrefabId(prefab.id);
      setTool('stamp');
      setStatus(`Saved ${prefab.name}.`);
    }
  };

  const selectedNodeData = document.nodes.find(node => node.id === selectedNode);
  const selectedEntityData = (document.entities || []).find(entity => entity.id === selectedOverworldEntity);
  const selectedEntityLocked = !!document.layers.find(entry => entry.id === selectedEntityData?.layerId)?.locked;
  const updateSettings = changes => commit('OVERWORLD_UPDATE', changes);
  const addLayer = () => commit('OVERWORLD_LAYER_ADD', {
    name: newLayerType === 'entity' ? 'Entities' : newLayerType === 'decoration' ? 'Decorations' : `Layer ${document.layers.length + 1}`,
    type: newLayerType, solid: newLayerType === 'tile'
  });
  const updateLayer = changes => layer && commit('OVERWORLD_LAYER_UPDATE', { id: layer.id, changes });

  const exportOverworld = async () => {
    const data = await serializeMap(false);
    const standalone = {
      version: 1, kind: 'overworld', projectId: state.project.id || null,
      overworld: data.overworld
    };
    downloadBlob(`${document.name || 'overworld'}.owproj`, JSON.stringify(standalone, null, 2));
    setStatus('Overworld exported.');
  };

  const importOverworld = async file => {
    try {
      const parsed = JSON.parse(await file.text());
      const imported = parsed.overworld || (parsed.kind === 'overworld' ? parsed : null);
      if (!imported) throw new Error('The file does not contain an overworld document.');
      const issueCount = validateDocumentShape(imported, 'overworld').length;
      const migrated = normalizeDocument(imported, 'overworld');
      commit('OVERWORLD_SET', migrated);
      setStatus(issueCount ? `Overworld imported; repaired ${issueCount} structural issue${issueCount === 1 ? '' : 's'}.` : 'Overworld imported.');
    } catch (error) {
      setStatus(`Overworld import failed: ${error.message}`);
    }
  };

  const replaceOverworldTiles = async file => {
    if (!file) return;
    if (file.type !== 'image/png') {
      setStatus('Overworld tilesets must be PNG images.');
      return;
    }
    // PR35.2: refuse an over-budget tileset from its header before it is decoded.
    try {
      await checkImageBudget(file);
    } catch (error) {
      setStatus(`Overworld tileset refused: ${error.message}`);
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('The PNG could not be decoded.'));
        image.src = url;
      });
      const tileSize = Number(document.tileSize) || 64;
      if (img.width < tileSize || img.height < tileSize ||
          img.width % tileSize !== 0 || img.height % tileSize !== 0) {
        throw new Error(`Image dimensions must be multiples of ${tileSize}px.`);
      }
      if (img.width > 8192 || img.height > 8192) {
        throw new Error('Image dimensions cannot exceed 8192px.');
      }
      const current = mapPack();
      const previousTiles = current?.tiles || [];
      const cols = Math.floor(img.width / tileSize);
      const rows = Math.floor(img.height / tileSize);
      const tiles = [];
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const index = row * cols + col;
          const previous = previousTiles[index];
          tiles.push({
            id: previous?.id || `overworld_tile_${String(index + 1).padStart(3, '0')}`,
            name: previous?.name || `Custom tile ${index + 1}`,
            category: previous?.category || 'custom',
            tags: previous?.tags || [],
            sx: col * tileSize,
            sy: row * tileSize,
            sw: tileSize,
            sh: tileSize
          });
        }
      }
      const replacement = {
        ...(current || {}),
        id: 'default-overworld',
        name: file.name.replace(/\.png$/i, '') || 'Custom Overworld Tiles',
        isCustom: true,
        img,
        dataUrl: url,
        blob: file,
        tileW: tileSize,
        tileH: tileSize,
        tiles
      };
      commit('SPRITE_REPLACE', { id: 'default-overworld', sprite: replacement });
      events.emit('sprites-changed');
      events.emit('map-changed');
      setStatus(`Loaded ${file.name}; existing tile IDs were preserved by sheet position.`);
    } catch (error) {
      URL.revokeObjectURL(url);
      setStatus(`Overworld tileset load failed: ${error.message}`);
    }
  };

  return html`
    <div class="overworld-editor">
      <aside class=${`overworld-sidebar ${mobileSheet && !collapsedPanels[mobileSheet] ? '' : 'ow-sidebar-collapsed'}`}>
        <div class=${`ow-sheet-section ow-sheet-tools ${mobileSheet === 'tools' ? 'ow-sheet-active' : ''} ${collapsedPanels.tools ? 'ow-panel-collapsed' : ''}`}
          data-sheet="tools">
          <button class="ow-section-header editor-panel-header" aria-expanded=${!collapsedPanels.tools}
            aria-controls="overworld-tools-content" onClick=${() => togglePanel('tools')}>
            <span class="ow-section-title">Tools</span><span class="ow-collapse-indicator">${collapsedPanels.tools ? '▸' : '▾'}</span>
          </button>
          <div id="overworld-tools-content" class="ow-section-content">
          <div style="display:flex;gap:4px;flex-wrap:wrap;">
            ${[
              ['paint', 'Paint', 'paint'], ['erase', 'Erase', 'erase'], ['fill', 'Fill', 'fill'],
              ['entity', 'Entity', 'entity'], ['eyedrop', 'Pick', 'eyedrop'], ['line', 'Line', 'line'], ['rect', 'Rect', 'rect'],
              ['stamp', 'Stamp', 'stamp'], ['select', 'Select', 'nodes'], ['pan', 'Pan', 'pan']
            ].map(([id, label, icon]) => html`
              <button class=${`small-btn ow-tool-button ${tool === id ? 'accent' : ''}`}
                aria-label=${label} title=${label} onClick=${() => setTool(id)}>
                <${OverworldIcon} name=${icon} /><span>${label}</span>
              </button>
            `)}
            <button class="small-btn ow-tool-button" disabled=${!tileSelection} onClick=${copySelection}
              aria-label="Copy selection" title="Copy selection"><${OverworldIcon} name="copy" /><span>Copy</span></button>
            <button class="small-btn ow-tool-button" disabled=${!tileSelection} onClick=${cutSelection}
              aria-label="Cut selection" title="Cut selection"><${OverworldIcon} name="cut" /><span>Cut</span></button>
            <button class="small-btn ow-tool-button" disabled=${!clipboardRef.current} onClick=${pasteSelection}
              aria-label="Paste selection" title="Paste selection"><${OverworldIcon} name="paste" /><span>Paste</span></button>
            <label class="small-btn" style="display:flex;align-items:center;gap:3px;">
              <input type="checkbox" checked=${showDiagnostics} onChange=${event => setShowDiagnostics(event.target.checked)} /> Info
            </label>
          </div>
          <label style="display:flex;align-items:center;gap:6px;margin-top:8px;font-size:11px;">
            <input type="checkbox" checked=${document.enabled} onChange=${event => updateSettings({ enabled: event.target.checked })} />
            Enable in exported game
          </label>
          <div style="display:flex;gap:4px;margin-top:8px;">
            <button class="small-btn" onClick=${exportOverworld}>Export .owproj</button>
            <input ref=${fileRef} type="file" accept=".owproj,.json" style="display:none"
              onChange=${event => { const file = event.target.files?.[0]; if (file) importOverworld(file); event.target.value = ''; }} />
            <button class="small-btn" onClick=${() => fileRef.current?.click()}>Import</button>
          </div>
          </div>
        </div>

        <div class=${`ow-sheet-section ow-sheet-layers ${mobileSheet === 'layers' ? 'ow-sheet-active' : ''} ${collapsedPanels.layers ? 'ow-panel-collapsed' : ''}`}
          data-sheet="layers">
          <button class="ow-section-header editor-panel-header" aria-expanded=${!collapsedPanels.layers}
            aria-controls="overworld-layers-content" onClick=${() => togglePanel('layers')}>
            <span class="ow-section-title">Layers</span><span class="ow-collapse-indicator">${collapsedPanels.layers ? '▸' : '▾'}</span>
          </button>
          <div id="overworld-layers-content" class="ow-section-content">
          ${(document.layers || []).map((entry, index) => html`
            <div style="display:flex;gap:3px;align-items:center;margin:3px 0;">
              <button class="small-btn" style="flex:1;text-align:left;" onClick=${() =>
                updateSettings({ editor: { ...document.editor, activeLayerId: entry.id } })}>
                ${entry.id === layer?.id ? '▸ ' : ''}${entry.name} <small style="opacity:.65">${entry.type}</small>
              </button>
              <button class="small-btn" title="Move layer up" disabled=${index === 0}
                onClick=${() => commit('OVERWORLD_LAYER_MOVE', { from: index, to: index - 1 })}>↑</button>
              <button class="small-btn" title="Move layer down" disabled=${index === document.layers.length - 1}
                onClick=${() => commit('OVERWORLD_LAYER_MOVE', { from: index, to: index + 1 })}>↓</button>
              <button class="small-btn danger" title="Delete layer" disabled=${document.layers.length < 2}
                onClick=${() => commit('OVERWORLD_LAYER_DELETE', entry.id)}>×</button>
            </div>
          `)}
          <div style="display:flex;gap:4px;margin-top:4px;">
            <select aria-label="New layer type" value=${newLayerType} onChange=${event => setNewLayerType(event.target.value)} style="flex:1;min-width:0;">
              <option value="tile">Tile</option><option value="entity">Entity</option><option value="decoration">Decoration</option>
            </select>
            <button class="small-btn" onClick=${addLayer}>+ Add Layer</button>
          </div>
          ${layer && html`
            <div style="display:flex;gap:5px;margin-top:6px;">
              <input value=${layer.name} aria-label="Layer name"
                onInput=${event => updateLayer({ name: event.target.value })} style="flex:1;min-width:0;" />
              <input type="number" min="0" max="1" step=".05" value=${layer.opacity ?? 1}
                aria-label="Layer opacity" onInput=${event => updateLayer({ opacity: Number(event.target.value) })} style="width:58px;" />
            </div>
            <label style="display:flex;gap:5px;font-size:10px;margin-top:5px;">
              <input type="checkbox" checked=${layer.visible !== false} onChange=${event => updateLayer({ visible: event.target.checked })} /> Visible
            </label>
            <div style="display:flex;gap:8px;font-size:10px;margin-top:5px;">
              <label><input type="checkbox" checked=${!!layer.locked} onChange=${event => updateLayer({ locked: event.target.checked })} /> Locked</label>
              <label><input type="checkbox" checked=${layer.solid !== false} onChange=${event => updateLayer({ solid: event.target.checked })} /> Solid</label>
            </div>
            <div style="display:flex;gap:4px;margin-top:5px;">
              <input type="number" step=".05" value=${layer.scrollSpeedX ?? 1} aria-label="Scroll X"
                onInput=${event => updateLayer({ scrollSpeedX: Number(event.target.value) })} />
              <input type="number" step=".05" value=${layer.scrollSpeedY ?? 1} aria-label="Scroll Y"
                onInput=${event => updateLayer({ scrollSpeedY: Number(event.target.value) })} />
            </div>
            <label style="display:flex;gap:5px;font-size:10px;margin-top:5px;">
              <input type="checkbox" checked=${layer.infiniteTilingX} onChange=${event => updateLayer({ infiniteTilingX: event.target.checked })} /> Infinite X
            </label>
            <label style="display:flex;gap:5px;font-size:10px;margin-top:5px;">
              <input type="checkbox" checked=${layer.infiniteTilingY} onChange=${event => updateLayer({ infiniteTilingY: event.target.checked })} /> Infinite Y
            </label>
          `}
          </div>
        </div>

        <div class=${`ow-sheet-section ow-sheet-nodes ${mobileSheet === 'nodes' ? 'ow-sheet-active' : ''} ${collapsedPanels.nodes ? 'ow-panel-collapsed' : ''}`}
          data-sheet="nodes">
          <button class="ow-section-header editor-panel-header" aria-expanded=${!collapsedPanels.nodes}
            aria-controls="overworld-nodes-content" onClick=${() => togglePanel('nodes')}>
            <span class="ow-section-title">Nodes</span><span class="ow-collapse-indicator">${collapsedPanels.nodes ? '▸' : '▾'}</span>
          </button>
          <div id="overworld-nodes-content" class="ow-section-content">
          <div style="display:flex;gap:4px;">
            <button class="small-btn" onClick=${addNode}>+ Add Node</button>
            <button class="small-btn" onClick=${repairOverworld} title="Remove dangling, self, and duplicate links; restore a missing start node">Repair</button>
            <button class="small-btn" onClick=${layoutOverworld} title="Arrange unpinned nodes by distance from the start node">Layout</button>
            <button class="small-btn" onClick=${() => {
              const issues = validateOverworld(document);
              setStatus(issues.length ? `Overworld diagnostics: ${issues.length} issue${issues.length === 1 ? '' : 's'}.` : 'Overworld diagnostics: no issues.');
            }}>Validate</button>
            <button class="small-btn danger" disabled=${(!selectedNode && !selectedEntityData) || (!!selectedEntityData && selectedEntityLocked)}
              onClick=${() => {
                if (selectedEntityData) { commit('OVERWORLD_ENTITY_DELETE', selectedEntityData.id); setSelectedOverworldEntity(null); }
                else if (selectedNode) { commit('OVERWORLD_NODE_DELETE', selectedNode); setSelectedNode(null); }
              }}>Delete</button>
          </div>
          ${selectedNodeData && html`
            <div style="display:flex;flex-direction:column;gap:5px;margin-top:6px;">
              <input value=${selectedNodeData.label || ''} aria-label="Node label"
                onInput=${event => commit('OVERWORLD_NODE_UPDATE', { id: selectedNode, changes: { label: event.target.value } })} />
              <select value=${selectedNodeData.levelId || ''} aria-label="Target level"
                onChange=${event => commit('OVERWORLD_NODE_UPDATE', { id: selectedNode, changes: { levelId: event.target.value } })}>
                <option value="">No level target</option>
                ${state.project.levels.map(level => html`<option value=${level.id}>${level.name}</option>`)}
              </select>
              <label style="font-size:10px;"><input type="checkbox" checked=${!!selectedNodeData.locked}
                onChange=${event => commit('OVERWORLD_NODE_UPDATE', { id: selectedNode, changes: { locked: event.target.checked } })} /> Locked</label>
              <label style="font-size:10px;"><input type="checkbox" checked=${selectedNodeData.visible !== false}
                onChange=${event => commit('OVERWORLD_NODE_UPDATE', { id: selectedNode, changes: { visible: event.target.checked } })} /> Visible in exported game</label>
              <label style="font-size:10px;"><input type="checkbox" checked=${!!selectedNodeData.cleared}
                onChange=${event => commit('OVERWORLD_NODE_UPDATE', { id: selectedNode, changes: { cleared: event.target.checked } })} /> Cleared</label>
              <input value=${selectedNodeData.icon || ''} aria-label="Node icon" placeholder="Icon"
                onInput=${event => commit('OVERWORLD_NODE_UPDATE', { id: selectedNode, changes: { icon: event.target.value } })} />
              <input value=${selectedNodeData.reward || ''} aria-label="Node reward" placeholder="Reward"
                onInput=${event => commit('OVERWORLD_NODE_UPDATE', { id: selectedNode, changes: { reward: event.target.value } })} />
              <input value=${selectedNodeData.script || ''} aria-label="Node script" placeholder="Script event"
                onInput=${event => commit('OVERWORLD_NODE_UPDATE', { id: selectedNode, changes: { script: event.target.value } })} />
              <select aria-label="Connect selected node to"
                onChange=${event => { if (event.target.value) commit('OVERWORLD_CONNECTION_ADD', { from: selectedNode, to: event.target.value }); event.target.value = ''; }}>
                <option value="">Connect to…</option>
                ${document.nodes.filter(node => node.id !== selectedNode).map(node => html`<option value=${node.id}>${node.label}</option>`)}
              </select>
              ${(document.connections || []).filter(connection => connection.from === selectedNode || connection.to === selectedNode).map(connection => {
                const other = document.nodes.find(node => node.id === (connection.from === selectedNode ? connection.to : connection.from));
                return html`<div style="display:flex;flex-direction:column;gap:3px;border-top:1px solid #333;padding-top:4px;">
                  <button class="small-btn" style="text-align:left;" onClick=${() => commit('OVERWORLD_CONNECTION_DELETE', connection.id)}>
                    Remove path to ${other?.label || 'missing node'}
                  </button>
                  <label style="font-size:10px;"><input type="checkbox" checked=${connection.directed !== false}
                    onChange=${event => commit('OVERWORLD_CONNECTION_UPDATE', { id: connection.id, changes: { directed: event.target.checked } })} /> One-way</label>
                  <select aria-label="Requires cleared node" value=${connection.requires || ''}
                    onChange=${event => commit('OVERWORLD_CONNECTION_UPDATE', { id: connection.id, changes: { requires: event.target.value } })}>
                    <option value="">No requirement</option>
                    ${document.nodes.filter(node => node.id !== connection.from && node.id !== connection.to).map(node => html`<option value=${node.id}>Requires ${node.label} cleared</option>`)}
                  </select>
                </div>`;
              })}
            </div>
          `}
          </div>
        </div>

        <div class=${`ow-sheet-section ow-sheet-palette ${mobileSheet === 'palette' ? 'ow-sheet-active' : ''} ${collapsedPanels.palette ? 'ow-panel-collapsed' : ''}`}
          data-sheet="palette">
          <button class="ow-section-header editor-panel-header" aria-expanded=${!collapsedPanels.palette}
            aria-controls="overworld-palette-content" onClick=${() => togglePanel('palette')}>
            <span class="ow-section-title">Palette</span><span class="ow-collapse-indicator">${collapsedPanels.palette ? '▸' : '▾'}</span>
          </button>
          <div id="overworld-palette-content" class="ow-section-content">
          <select aria-label="Overworld asset panel" value=${paletteKind} onChange=${event => setPaletteKind(event.target.value)} style="width:100%;margin-bottom:6px;">
            <option value="tiles">Tiles</option><option value="entities">Entities</option><option value="fx">FX</option>
          </select>
          ${paletteKind === 'entities' ? html`
            <div style="max-height:50vh;overflow:auto;">
              <${EntitiesPanel} context="overworld" onSelectEntity=${def => { setSelectedEntityDef(def); setTool('entity'); setMobileSheet('tools'); }} />
              ${selectedEntityData && html`<div style="display:flex;align-items:center;gap:6px;margin:6px 0;padding:6px;background:var(--surface3);">
                <span style="flex:1;font-size:10px;">Selected: ${selectedEntityData.subtype}</span>
                <button class="small-btn danger" disabled=${selectedEntityLocked} onClick=${() => { commit('OVERWORLD_ENTITY_DELETE', selectedEntityData.id); setSelectedOverworldEntity(null); }}>Delete</button>
              </div>`}
            </div>
          ` : paletteKind === 'fx' ? html`
            <div style="max-height:50vh;overflow:auto;"><${FXPanel} /></div>
          ` : html`
          <div style="display:flex;gap:4px;">
            <input value=${paletteQuery} aria-label="Search map-pack tiles"
              placeholder="Search map-pack tiles…" onInput=${event => setPaletteQuery(event.target.value)}
              style="flex:1;min-width:0;" />
            <button class=${`small-btn ${favoritesOnly ? 'accent' : ''}`}
              aria-label="Show favorite map-pack tiles"
              onClick=${() => setFavoritesOnly(value => !value)}>★</button>
            <button class="small-btn" onClick=${() => tilesetFileRef.current?.click()}
              title="Replace the overworld tileset while preserving tile IDs">Load PNG</button>
            <input ref=${tilesetFileRef} type="file" accept="image/png" style="display:none"
              onChange=${event => { const file = event.target.files?.[0]; if (file) replaceOverworldTiles(file); event.target.value = ''; }} />
          </div>
        <div style="display:flex;justify-content:space-between;margin-top:4px;font-size:10px;color:var(--text-dim);">
            <span>${paletteTiles.length} tile${paletteTiles.length === 1 ? '' : 's'} · ${Object.keys(usageCounts).length} used</span>
            ${recentTiles.length ? html`<span title=${recentTiles.join(', ')}>recent: ${recentTiles.slice(0, 3).join(', ')}</span>` : null}
          </div>
          <div class="ow-palette-brush" style="padding:6px;border-bottom:1px solid var(--border);display:flex;gap:4px;">
          <select aria-label="Overworld brush" value=${selectedPrefabId || ''}
            onChange=${event => { setSelectedPrefabId(event.target.value || null); if (event.target.value) setTool('stamp'); }}>
            <option value="">Brush library…</option>
            ${prefabs.map(prefab => html`<option value=${prefab.id}>${prefab.name} (${prefab.width}×${prefab.height})</option>`)}
          </select>
          <button class="small-btn ow-tool-button" disabled=${!tileSelection} onClick=${saveOverworldPrefab}
            aria-label="Save brush" title="Save brush"><${OverworldIcon} name="save" /><span>Save Brush</span></button>
          <button class="small-btn danger ow-tool-button" onClick=${() => { setSelectedTile(null); setTool('erase'); }}
            aria-label="Erase brush" title="Erase brush"><${OverworldIcon} name="erase" /><span>Erase Brush</span></button>
          ${selectedPrefabId && html`<button class="small-btn danger" onClick=${() => { commit('OVERWORLD_PREFAB_DELETE', selectedPrefabId); setSelectedPrefabId(null); }}>×</button>`}
          </div>
          ${selectedTile && html`
            <div class="ow-selected-tile" role="status">
              <strong>${findTileById(sprite?.tiles, selectedTile)?.name || selectedTile}</strong>
              <span>${selectedTile} · used ${usageCounts[selectedTile] || 0}×</span>
            </div>
          `}
          <div class="ow-palette-grid">
          ${paletteTiles.map(tile => html`
            <div class=${`ow-palette-tile-card ${selectedTile === tile.id ? 'selected' : ''}`}
              title=${`${tile.name || tile.id} · ${tile.id} · used ${usageCounts[tile.id] || 0}×`}
              role="button" tabIndex="0" aria-label=${`Select ${tile.id}`}
              onClick=${() => selectPaletteTile(tile.id)}
              onKeyDown=${event => { if (event.key === 'Enter' || event.key === ' ') selectPaletteTile(tile.id); }}>
              <${tileThumb} sprite=${sprite} tile=${tile} />
              <span class="ow-palette-tile-name">${tile.name || 'Unnamed tile'}</span>
              <span class="ow-palette-tile-id">${tile.id}</span>
              <button class="small-btn ow-favorite-button"
                aria-label=${favoriteTiles.has(tile.id) ? `Unfavorite ${tile.id}` : `Favorite ${tile.id}`}
                onClick=${event => { event.stopPropagation(); toggleFavorite(tile.id); }}>
                ${favoriteTiles.has(tile.id) ? '★' : '☆'}
              </button>
              <span class="ow-palette-tile-usage">${usageCounts[tile.id] || 0}</span>
            </div>
          `)}
          </div>
          `}
          </div>
        </div>
      </aside>

      <main class="overworld-main">
        <div class="overworld-canvas-toolbar" style="display:flex;align-items:center;gap:8px;margin-bottom:8px;font-size:11px;color:var(--text-dim);">
          <span>${document.name} · ${document.width}×${document.height} · ${document.tileSize}px
            ${hoverCell ? ` · ${hoverCell.tx},${hoverCell.ty} ${tileAt(document, layer, hoverCell.tx, hoverCell.ty) || 'empty'}` : ''}</span>
          <canvas ref=${minimapRef} width="140" height="80" aria-label="Overworld minimap"
            style="width:140px;height:80px;image-rendering:pixelated;border:1px solid var(--border);" />
          <label style="display:flex;align-items:center;gap:4px;">Zoom
            <input type="range" min="10" max="800" value=${zoomPercent}
              onInput=${event => { viewRef.current.zoom = Number(event.target.value) / 100; setZoomPercent(Number(event.target.value)); clampPan(); persistViewport(); renderCanvas(); }} />
            <span>${zoomPercent}%</span>
          </label>
          <button class="small-btn" style="margin-left:auto;" onClick=${() => { viewRef.current.zoom = 1; setZoomPercent(100); viewRef.current.panX = 0; viewRef.current.panY = 0; persistViewport(); renderCanvas(); }}>1:1</button>
          <button class="small-btn" onClick=${() => {
            const canvas = canvasRef.current; if (!canvas) return;
            const size = worldSize(); viewRef.current.zoom = Math.min(canvas.clientWidth / size.width, canvas.clientHeight / size.height);
            setZoomPercent(Math.round(viewRef.current.zoom * 100));
            viewRef.current.panX = 0; viewRef.current.panY = 0; persistViewport(); renderCanvas();
          }}>Fit</button>
        </div>
        <div class="overworld-canvas-wrap">
          <canvas ref=${canvasRef} onPointerDown=${onPointerDown} onPointerMove=${onPointerMove}
            onPointerUp=${onPointerUp} onPointerCancel=${onPointerUp} onWheel=${onWheel}
            onPointerLeave=${() => { hoverCellRef.current = null; setHoverCell(null); }}
            onContextMenu=${event => event.preventDefault()}
            class="overworld-canvas" />
        </div>
      </main>
    </div>
  `;
}
