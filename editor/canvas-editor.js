// editor/canvas-editor.js \u2014 Main canvas editor with all drawing tools
import { state, persistMapZoom, nextId, addLayer, commit, getTileAt, setTileAt, getTileIdFromIndex, getIndexToTileIdMap } from './state.js';
import { events } from '../utils/events.js';
import { findTileById } from '../utils/tile-index.js';
import { setStatus } from '../utils/ui.js';
import { getTileDrawRect } from '../utils/tile-rendering.js';
import { contentBadges } from './block-contents.js';
import { trusted } from '../utils/doc-guard.js';
import { debugLog } from '../utils/dev-flags.js';

// R20.2: Offscreen Rendering Worker
let renderWorker = null;
let _canvasInitialized = null;
let _workerGeneration = 0;
let _renderingPaused = false;
let _eventUnsubscribers = [];
let _documentListenersAttached = false;
let _panKeyHandler = null;
let _clipboardKeyHandler = null;

// Capture a gesture's history through the store; no bootstrap global required.
const getPushHistory = () => () => commit('CANVAS_START', null, true);

let canvas;
let isDragging = false;
let isPanning = false;
let longPressTimer = null;
let lastMousePos = null;
let selStart = null;
let moveDrag = null;

// Paste mode state (TASK-016)
let _pasteMode = false;
let _pasteGhostPos = null; // {tx, ty}

// E1d: Detect transport mode for SharedBuffer
// Detection order: (1) sab-sync, (2) sab-async, (3) postmessage
function _detectTransportMode() {
  // A SharedArrayBuffer constructor may exist even when the page is not
  // cross-origin isolated. In that case posting the buffer to a worker throws
  // and we would lose the first render, so prefer the universal delta path.
  const sabAvail = typeof SharedArrayBuffer !== 'undefined' &&
    (typeof crossOriginIsolated === 'undefined' || crossOriginIsolated);
  const waitAvail = typeof Atomics.wait === 'function';
  const waitAsyncAvail = typeof Atomics.waitAsync === 'function';

  if (sabAvail && waitAvail && !waitAsyncAvail) {
    debugLog('[E1d] Transport mode: sab-sync');
    return 'sab-sync';
  }
  if (sabAvail && waitAsyncAvail) {
    debugLog('[E1d] Transport mode: sab-async');
    return 'sab-async';
  }
  debugLog('[E1d] Transport mode: postmessage');
  return 'postmessage';
}

// E1d: Shared lock buffer for SAB synchronization
let _sabLockBuffer = null;

export function initCanvasEditor() {
  canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('main-canvas'));
  if (!canvas) return;
  // F27.9: shell remounts must not transfer the same canvas twice or attach a
  // second set of high-frequency DOM listeners.
  if (_canvasInitialized === canvas && renderWorker) return;
  if (renderWorker) shutdownCanvasEditor();
  _canvasInitialized = canvas;
  
  // R20.2: Initialize Worker and transfer canvas control
  const offscreen = canvas.transferControlToOffscreen();
  const generation = ++_workerGeneration;
  renderWorker = new Worker(new URL('./rendering-worker.js?animation=idle-hold-v3', import.meta.url));
  renderWorker.onerror = (error) => {
    if (generation !== _workerGeneration) return;
    console.error('[Canvas Worker] Render worker failed; restarting.', error);
    restartRenderWorker();
  };

  // E1d: Detect transport mode and create SAB lock if needed
  _transportMode = _detectTransportMode();
  const initPayload = { canvas: offscreen, transportMode: _transportMode };
  if (_transportMode.startsWith('sab-')) {
    _sabLockBuffer = new SharedArrayBuffer(4);
    initPayload.sabLock = new Int32Array(_sabLockBuffer);
  }
  renderWorker.postMessage({ type: 'init', payload: initPayload }, [offscreen]);
  if (_renderingPaused) {
    renderWorker.postMessage({ type: 'set-render-paused', payload: { paused: true } });
    _signalWorker();
  }

  resizeCanvas();

  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('mouseleave', () => { isDragging = false; isPanning = false; });
  window.addEventListener('mouseup', onMouseUp);
  
  // Touch support (Task M3) - including two-finger pan
  let _pinchStartDist = null;
  let _pinchStartZoom = null;
  let _lastTouchPos = null;

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (e.touches.length === 2) {
      // Two-finger: prepare for pinch-zoom and two-finger pan
      const t0 = e.touches[0], t1 = e.touches[1];
      _pinchStartDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      _pinchStartZoom = state.zoom;
      _lastTouchPos = { x: (t0.clientX + t1.clientX) / 2, y: (t0.clientY + t1.clientY) / 2 };
      isDragging = false;
      isPanning = true;
      lastMousePos = _lastTouchPos;
      return;
    }
    _pinchStartDist = null;
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent('mousedown', {
      clientX: touch.clientX,
      clientY: touch.clientY,
      button: 0
    });
    onMouseDown(mouseEvent);
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (e.touches.length === 2) {
      const t0 = e.touches[0], t1 = e.touches[1];
      const midX = (t0.clientX + t1.clientX) / 2;
      const midY = (t0.clientY + t1.clientY) / 2;

      // Pinch zoom
      if (_pinchStartDist && _pinchStartZoom) {
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const scale = dist / _pinchStartDist;
        const worldBefore = screenToWorld(midX, midY);
        state.zoom = Math.min(8, Math.max(0.125, _pinchStartZoom * scale));
        persistMapZoom();
        state.panX = worldBefore.x - midX / state.zoom;
        state.panY = worldBefore.y - midY / state.zoom;
        clampPan();
      }

      // Two-finger pan
      if (_lastTouchPos) {
        const dx = (midX - _lastTouchPos.x) / state.zoom;
        const dy = (midY - _lastTouchPos.y) / state.zoom;
        state.panX -= dx;
        state.panY -= dy;
        clampPan();
      }
      _lastTouchPos = { x: midX, y: midY };
      events.emit('zoom-changed');
      return;
    }
    _pinchStartDist = null;
    _lastTouchPos = null;
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent('mousemove', {
      clientX: touch.clientX,
      clientY: touch.clientY
    });
    onMouseMove(mouseEvent);
  }, { passive: false });

  canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    _pinchStartDist = null;
    _lastTouchPos = null;
    const mouseEvent = new MouseEvent('mouseup', {});
    onMouseUp(mouseEvent);
  }, { passive: false });

  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('resize', resizeCanvas);

  // Synchronization listeners
  _eventUnsubscribers = [
    events.on('tile-cell-changed', queueTileCellChange),
    events.on('tile-layer-changed', ({ layerId }) => _dirtyTileLayerIds.add(layerId)),
    events.on('tile-config-changed', () => {
      _needsTileConfigSync = true;
      syncStateToWorker();
    }),
    events.on('map-changed', change => {
      if (change?.fullSync) _needsFullSync = true;
      else if (!change?.workerSynced && !_pendingTileCellChanges.size && !_dirtyTileLayerIds.size) {
        _needsMetadataSync = true;
      }
      syncStateToWorker();
    }),
    events.on('worker-full-sync', () => {
      _needsFullSync = true;
      syncStateToWorker();
    }),
    events.on('zoom-changed', () => syncViewportToWorker()),
    events.on('layer-changed', () => syncStateToWorker()),
    events.on('sprites-changed', () => {
    syncSpritesToWorker();
    syncStateToWorker(); // Re-sync state to update worker's local map and animations
    }),
    events.on('selection-changed', () => syncSelectionToWorker(true)),
    events.on('tool-changed', (tool) => {
    _pasteMode = false;
    _pasteGhostPos = null;
    syncConfigToWorker();
    if (canvas) canvas.style.cursor = tool === 'pan' ? 'grab' : (tool === 'move' ? 'move' : 'crosshair');
    }),

  // RE-02 / KI-018: Handle force full resync signal from project import
    events.on('force-full-resync', () => {
    forceFullResync();
    }),

  // PR29.5: diagnostics focus adapters center the viewport on an object (world pixels).
    events.on('canvas-center-on', ({ x, y }) => {
    if (!canvas) return;
    state.panX = Math.max(0, x - (canvas.clientWidth / 2) / state.zoom);
    state.panY = Math.max(0, y - (canvas.clientHeight / 2) / state.zoom);
    events.emit('zoom-changed');
    })
  ];

  // Arrow key panning
  const PAN_STEP = 64;
  if (!_documentListenersAttached) {
    _panKeyHandler = (e) => {
    if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
    // Always allow arrow panning when pan tool is active, or with shift key
    const isPanTool = state.tool === 'pan';
    const shifted = e.shiftKey && !isPanTool;
    if (!isPanTool && !shifted) return;
    
    const step = PAN_STEP / state.zoom;
    switch (e.key) {
      case 'ArrowLeft':  e.preventDefault(); state.panX = Math.max(0, state.panX - step); events.emit('zoom-changed'); break;
      case 'ArrowRight': e.preventDefault(); state.panX = Math.max(0, state.panX + step); events.emit('zoom-changed'); break;
      case 'ArrowUp':    e.preventDefault(); state.panY = Math.max(0, state.panY - step); events.emit('zoom-changed'); break;
      case 'ArrowDown':  e.preventDefault(); state.panY = Math.max(0, state.panY + step); events.emit('zoom-changed'); break;
    }
    };
    document.addEventListener('keydown', _panKeyHandler);
  }

  // Initial syncs
  syncSpritesToWorker();
  syncStateToWorker();
  syncViewportToWorker();
  syncConfigToWorker();

  if (!_documentListenersAttached) {
    _clipboardKeyHandler = e => {
    if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
    if ((e.key === 'Delete' || e.key === 'Backspace')) {
      if (state.selectedObject) {
        deleteSelected();
      } else if (state.tool === 'select' && state.map.selection) {
        // TASK-016: Delete tiles in selection rect
        clearSelectionTiles();
      }
    }
    // TASK-016: Copy/Paste
    if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
      copySelection();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
      if (state.clipboard) { _pasteMode = true; setStatus('Click to paste. Esc to cancel.'); }
    }
    if (e.key === 'Escape') {
      _pasteMode = false; _pasteGhostPos = null; render();
    }
    };
    document.addEventListener('keydown', _clipboardKeyHandler);
  }
  _documentListenersAttached = true;

  render();
}

export function shutdownCanvasEditor() {
  _workerGeneration++;
  renderWorker?.terminate();
  renderWorker = null;
  window.removeEventListener('resize', resizeCanvas);
  window.removeEventListener('mouseup', onMouseUp);
  _eventUnsubscribers.forEach(unsubscribe => unsubscribe?.());
  _eventUnsubscribers = [];
  if (_panKeyHandler) document.removeEventListener('keydown', _panKeyHandler);
  if (_clipboardKeyHandler) document.removeEventListener('keydown', _clipboardKeyHandler);
  _panKeyHandler = null;
  _clipboardKeyHandler = null;
  _documentListenersAttached = false;
  _needsFullSync = true;
  _needsMetadataSync = true;
  _lastMapStructureKey = null;
  _lastSentConfig = '';
  _lastLayerMetadata.clear();
  _lastSelectionState = null;
  _lastClipboardState = null;
  _pendingTileCellChanges.clear();
  _dirtyTileLayerIds.clear();
  _sharedGrids = {};
  _sharedGridInt32s = {};
  _sabLockBuffer = null;
  moveDrag = null;
}

export function setCanvasEditorRenderingPaused(paused) {
  _renderingPaused = !!paused;
  if (!renderWorker) return;
  renderWorker.postMessage({
    type: 'set-render-paused',
    payload: { paused: _renderingPaused }
  });
  _signalWorker();
}

function restartRenderWorker() {
  const currentCanvas = _canvasInitialized;
  if (!currentCanvas || !document.body.contains(currentCanvas)) return;
  // A transferred canvas cannot be transferred a second time. Recreate the
  // DOM node and let initCanvasEditor attach a fresh OffscreenCanvas.
  const replacement = currentCanvas.cloneNode(false);
  currentCanvas.replaceWith(replacement);
  _canvasInitialized = null;
  initCanvasEditor();
}

function resizeCanvas() {
  if (!canvas || !renderWorker) return;
  const wrap = canvas.parentElement;
  const w = wrap.clientWidth || 800;
  const h = wrap.clientHeight || 480;
  renderWorker.postMessage({ type: 'resize', payload: { width: w, height: h } });
}

// \u2500\u2500\u2500 Coordinate helpers \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function screenToWorld(sx, sy) {
  return {
    x: sx / state.zoom + state.panX,
    y: sy / state.zoom + state.panY,
  };
}

function worldToTile(wx, wy) {
  return {
    tx: Math.floor(wx / state.map.tileSize),
    ty: Math.floor(wy / state.map.tileSize),
  };
}

function getPlacementPosition(world, layer = getActiveLayer()) {
  const tileSize = state.map.tileSize;
  const mode = layer?.placementMode || 'grid';
  const snapped = worldToTile(world.x, world.y);
  const freeX = mode === 'row' || mode === 'freeform';
  const freeY = mode === 'column' || mode === 'freeform';
  if (!freeX && !freeY) return snapped;

  // Coordinates remain in tile units throughout the editor/runtime. Round
  // only to keep serialized positions compact and deterministic.
  // Leave bounds validation to the caller so clicks outside the map cannot
  // accidentally clamp an object onto the edge.
  return {
    x: freeX ? Math.round((world.x / tileSize) * 1000) / 1000 : snapped.tx,
    y: freeY ? Math.round((world.y / tileSize) * 1000) / 1000 : snapped.ty
  };
}

function isPlacementInBounds(position) {
  return position.x >= 0 && position.y >= 0 &&
    position.x < state.map.width && position.y < state.map.height;
}

function findEntityAtWorld(world, ignoreWater = false) {
  const tileSize = state.map.tileSize;
  const x = world.x / tileSize;
  const y = world.y / tileSize;
  const layer = getActiveLayer();
  return [...state.map.entities]
    .filter(ent => {
      if (ignoreWater && ent.type === 'logic' && ent.subtype === 'water') return false;
      if (ent.layerId) return ent.layerId === layer?.id;
      if (ent.type === 'decoration') return layer?.type === 'decoration';
      return layer?.type === 'entity' || layer?.type === 'entities';
    })
    .sort((a, b) => {
      const dy = b.y - a.y;
      return dy !== 0 ? dy : (a.id < b.id ? 1 : -1);
    })
    .find(ent => x >= ent.x && x < ent.x + 1 && y >= ent.y && y < ent.y + 1);
}

// \u2500\u2500\u2500 Mouse events \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

// Draw paints tiles on tile layers and places the palette's entity or decoration
// on entity and decoration layers. The legacy 'entity' tool id behaves the same way.
function isObjectDrawMode() {
  if (state.tool === 'entity') return true;
  if (state.tool !== 'draw') return false;
  const layer = getActiveLayer();
  return layer?.type === 'entity' || layer?.type === 'entities' || layer?.type === 'decoration';
}

function onMouseDown(e) {
  e.preventDefault();
  const pos = getPos(e);
  lastMousePos = pos;

  // Task R19.2: Mobile Long-Press Detection
  if (e.pointerType === 'touch' || e.type === 'touchstart' || (e instanceof MouseEvent && e.button === 0)) {
    clearTimeout(longPressTimer);
    longPressTimer = setTimeout(() => {
      const world = screenToWorld(pos.x, pos.y);
      const { tx, ty } = worldToTile(world.x, world.y);
      onLongPress(tx, ty, pos);
    }, 600);
  }

  if (e.button === 1 || (e.button === 0 && e.altKey) || state.tool === 'pan') {
    isPanning = true;
    lastMousePos = pos; // ensure lastMousePos is set before returning
    canvas.style.cursor = 'grabbing';
    return;
  }

  isDragging = true;
  const world = screenToWorld(pos.x, pos.y);
  const { tx, ty } = worldToTile(world.x, world.y);
  const placement = getPlacementPosition(world);

  // R24.1: Unified Selection (Z-Sorting Hit Test)
  // When placing/selecting, check top-most visual entity first
  if (state.tool === 'move') {
    const existing = findEntityAtWorld(world);
    if (!existing) {
      isDragging = false;
      setStatus('Select an entity or decoration to move.');
      render();
      return;
    }
    state.selectedObject = existing;
    events.emit('selection-changed', existing);
    const layer = getEntityLayer(existing) || getActiveLayer();
    if (!canEditLayer(layer)) {
      isDragging = false;
      render();
      return;
    }
    moveDrag = {
      object: existing,
      layer,
      startWorld: world,
      beforeX: existing.x,
      beforeY: existing.y,
      moved: false
    };
    canvas.style.cursor = 'grabbing';
    render();
    return;
  }

  const objectMode = isObjectDrawMode();
  if (objectMode || state.tool === 'select') {
    const def = state.selectedEntityDef;
    const placingFish = objectMode && (def?.subtype?.startsWith('fish_') || def?.defaultProps?.requiresWater);
    const existing = findEntityAtWorld(world, placingFish);
    
    if (existing) {
      state.selectedObject = existing;
      events.emit('selection-changed', existing);
      if (objectMode) {
        isDragging = false; // Don't place a new one if selecting existing
        render();
        return;
      }
    }
  }

  if (e.button === 2) {
    // Right-click erase in draw mode
    if (state.tool === 'draw') { eraseTile(tx, ty, world); render(); }
    return;
  }

  // TASK-016: paste mode intercepts click
  if (_pasteMode && state.clipboard) {
    getPushHistory()();
    pasteClipboard(tx, ty);
    _pasteMode = false; _pasteGhostPos = null;
    render(); return;
  }

  switch (state.tool) {
    case 'draw':
      if (objectMode) { placeEntity(placement.x ?? placement.tx, placement.y ?? placement.ty); render(); break; }
      getPushHistory()(); drawTile(tx, ty); render(); break;
    case 'erase':   getPushHistory()(); eraseTile(tx, ty, world); render(); break;
    case 'fill':    getPushHistory()(); fillTool(tx, ty); render(); break;
    case 'eyedrop': eyedropTool(tx, ty); break;
    case 'select':
      selStart = { tx, ty };
      state.map.selection = { x1: tx, y1: ty, x2: tx, y2: ty };
      render(); break;
    case 'entity':  placeEntity(placement.x ?? placement.tx, placement.y ?? placement.ty); render(); break;
    case 'terrain': getPushHistory()(); drawTerrain(tx, ty); render(); break;
    case 'narrative': placeNarrativeNode(placement.x ?? placement.tx, placement.y ?? placement.ty); render(); break;
    case 'collision': collisionStamp(tx, ty); render(); break;
  }
}

function collisionStamp(tx, ty) {
  if (!inBounds(tx, ty)) return;
  const layer = getActiveLayer();
  if (!layer || layer.type !== 'tile') return;
  const tid = getTileAt(layer, tx, ty);
  if (!tid) return;

  // Use the shape currently selected in state.collisionStampShape (defaults to box)
  const shape = state.collisionStampShape || 'box';
  const currentFlags = state.tileFlags[tid] || {};
  
  state.tileFlags[tid] = {
    ...currentFlags,
    shape,
    solid: shape !== 'none'
  };

  events.emit('tile-config-changed');
  events.emit('map-changed');
}

let _mouseRequest = null;
function onMouseMove(e) {
  // R24.2: Event Bus Optimization (Throttled Input)
  if (_mouseRequest) return;
  _mouseRequest = requestAnimationFrame(() => {
    _mouseRequest = null;
    const pos = getPos(e);

    // Task R19.2: Cancel long press on move
    if (isDragging || isPanning || (lastMousePos && Math.abs(pos.x - lastMousePos.x) > 5)) {
      clearTimeout(longPressTimer);
    }

    if (isPanning && lastMousePos) {
      const dx = (pos.x - lastMousePos.x) / state.zoom;
      const dy = (pos.y - lastMousePos.y) / state.zoom;
      state.panX -= dx;
      state.panY -= dy;
      clampPan();
      lastMousePos = pos;
      events.emit('zoom-changed');
      return;
    }

    const world = screenToWorld(pos.x, pos.y);
    const { tx, ty } = worldToTile(world.x, world.y);

    // Update status bar
    const coordEl = document.getElementById('status-coords');
    if (coordEl) coordEl.textContent = `x: ${tx}, y: ${ty}`;

    const layer = getActiveLayer();
    const tileEl = document.getElementById('status-tile');
    if (tileEl && layer && layer.type === 'tile') {
      const tid = inBounds(tx, ty) ? getTileAt(layer, tx, ty) : null;
      if (tid) {
        for (const sprite of state.sprites) {
          const t = findTileById(sprite.tiles, tid);
          if (t) { tileEl.textContent = `tile: ${sprite.name} [${t.sx},${t.sy}]`; break; }
        }
      } else {
        tileEl.textContent = 'tile: none';
      }
    }

    if (_pasteMode) {
      _pasteGhostPos = { tx, ty };
      render(); return;
    }

    if (!isDragging) { render(); return; }

    switch (state.tool) {
      case 'draw':  if (!isObjectDrawMode()) { drawTile(tx, ty); render(); } break;
      case 'erase': eraseTile(tx, ty, world); render(); break;
      case 'move':  updateMovePosition(world); render(); break;
      case 'select':
        if (selStart) {
          state.map.selection = { x1: selStart.tx, y1: selStart.ty, x2: tx, y2: ty };
          render();
        }
        break;
    }
    lastMousePos = pos;
  });
}

function onMouseUp(e) {
  clearTimeout(longPressTimer);
  if (moveDrag) {
    const { object, beforeX, beforeY, moved } = moveDrag;
    if (moved && (object.x !== beforeX || object.y !== beforeY)) {
      commit('ENTITY_MOVE', {
        id: object.id,
        changes: { x: object.x, y: object.y },
        before: { x: beforeX, y: beforeY }
      });
      events.emit('map-changed');
    }
    moveDrag = null;
  }
  if (isDragging) {
    // Tile edits have already been sent to the worker as each frame is drawn.
    const layer = getActiveLayer();
    const workerSynced = layer?.type === 'tile' &&
      ['draw', 'erase', 'fill', 'terrain'].includes(state.tool);
    events.emit('map-changed', { workerSynced });
  }
  isDragging = false;
  isPanning = false;
  selStart = null;
  canvas.style.cursor = state.tool === 'pan' ? 'grab' : (state.tool === 'move' ? 'move' : 'crosshair');
}

function onWheel(e) {
  e.preventDefault();
  const pos = getPos(e);
  const worldBefore = screenToWorld(pos.x, pos.y);
  const factor = e.deltaY < 0 ? 1.15 : 0.87;
  state.zoom = Math.min(8, Math.max(0.125, state.zoom * factor));
  persistMapZoom();
  state.panX = worldBefore.x - pos.x / state.zoom;
  state.panY = worldBefore.y - pos.y / state.zoom;
  clampPan();
  events.emit('zoom-changed');
}

function clampPan() {
  const { width, height, tileSize } = state.map;
  const maxX = Math.max(0, width * tileSize - canvas.width / state.zoom);
  const maxY = Math.max(0, height * tileSize - canvas.height / state.zoom);
  state.panX = Math.max(0, Math.min(state.panX, maxX));
  state.panY = Math.max(0, Math.min(state.panY, maxY));
}

// \u2500\u2500\u2500 Tools \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

function inBounds(tx, ty) {
  return tx >= 0 && ty >= 0 && tx < state.map.width && ty < state.map.height;
}

function getActiveLayer() {
  return state.map.layers[state.activeLayerIndex] || null;
}

function isEntityLayer(layer) {
  return layer?.type === 'entity' || layer?.type === 'entities';
}

function canEditLayer(layer) {
  if (!layer?.locked) return true;
  setStatus('Layer is locked. Unlock it to edit.');
  return false;
}

function getEntityLayer(entity) {
  return state.map.layers.find(layer => layer.id === entity?.layerId) ||
    state.map.layers.find(layer => entity?.type === 'decoration'
      ? layer.type === 'decoration'
      : isEntityLayer(layer));
}

function updateMovePosition(world) {
  if (!moveDrag) return;
  const { object, layer, startWorld, beforeX, beforeY } = moveDrag;
  if (layer?.locked) return;
  const tileSize = state.map.tileSize;
  const mode = layer?.placementMode || 'grid';
  const freeX = mode === 'row' || mode === 'freeform';
  const freeY = mode === 'column' || mode === 'freeform';
  const rawX = beforeX + (world.x - startWorld.x) / tileSize;
  const rawY = beforeY + (world.y - startWorld.y) / tileSize;
  const x = Math.max(0, Math.min(
    Math.max(0, state.map.width - 1),
    freeX ? Math.round(rawX * 1000) / 1000 : Math.round(rawX)
  ));
  const y = Math.max(0, Math.min(
    Math.max(0, state.map.height - 1),
    freeY ? Math.round(rawY * 1000) / 1000 : Math.round(rawY)
  ));
  if (object.x === x && object.y === y) return;

  trusted(() => {
    object.x = x;
    object.y = y;
  });
  moveDrag.moved = true;
  events.emit('map-changed', { tilesUnchanged: true });
}

function drawTile(tx, ty) {
  if (!inBounds(tx, ty) || !state.selectedTile) return;
  if (state.selectedTile.spriteId === 'default-overworld') {
    setStatus('MapPack tiles are available only in the Overworld Editor.');
    return;
  }
  const layer = getActiveLayer();
  if (!layer || layer.type !== 'tile' || !canEditLayer(layer)) return;
  if (getTileAt(layer, tx, ty) === state.selectedTile.id) return;
  
  commit('TILE_DRAW', { lIdx: state.activeLayerIndex, tx, ty, tileId: state.selectedTile.id });
  clearChunk(layer.id, tx, ty);
  events.emit('tile-placed', { tx, ty });
}

/**
 * R18.1: Blob Tiling (47-tile) Logic
 */
function drawTerrain(tx, ty) {
  if (!inBounds(tx, ty) || !state.selectedTerrainSet) return;
  const layer = getActiveLayer();
  if (!layer || layer.type !== 'tile' || !canEditLayer(layer)) return;

  const set = state.selectedTerrainSet;
  // Place the "seed" tile (doesn't matter which, bitmasking will fix it)
  // We use a specific marker tile or just pick one from the set.
  const defaultTileId = Object.values(set.tileMap)[0];
  setTileAt(layer, tx, ty, defaultTileId);
  
  // Update the 3x3 region around the placement
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      updateTerrainTile(tx + dx, ty + dy, layer, set);
    }
  }
  events.emit('map-changed');
}

function updateTerrainTile(tx, ty, layer, set) {
  if (!inBounds(tx, ty)) return;
  
  const currentTileId = getTileAt(layer, tx, ty);
  const setTileIds = new Set(Object.values(set.tileMap));
  if (!setTileIds.has(currentTileId)) return;

  // Calculate 8-neighbor bitmask
  // Standard Blob bitmask mapping:
  // N=1, E=4, S=16, W=64 (Cardinals)
  // NE=2, SE=8, SW=32, NW=128 (Corners)
  
  const isMatch = (nx, ny) => {
    if (!inBounds(nx, ny)) return true; // Bounds count as matching terrain
    return setTileIds.has(getTileAt(layer, nx, ny));
  };

  const N = isMatch(tx, ty - 1);
  const S = isMatch(tx, ty + 1);
  const E = isMatch(tx + 1, ty);
  const W = isMatch(tx - 1, ty);
  
  let mask = 0;
  if (isMatch(tx, ty - 1)) mask |= 1;
  if (isMatch(tx + 1, ty - 1) && isMatch(tx, ty - 1) && isMatch(tx + 1, ty)) mask |= 2;
  if (isMatch(tx + 1, ty)) mask |= 4;
  if (isMatch(tx + 1, ty + 1) && isMatch(tx + 1, ty) && isMatch(tx, ty + 1)) mask |= 8;
  if (isMatch(tx, ty + 1)) mask |= 16;
  if (isMatch(tx - 1, ty + 1) && isMatch(tx, ty + 1) && isMatch(tx - 1, ty)) mask |= 32;
  if (isMatch(tx - 1, ty)) mask |= 64;
  if (isMatch(tx - 1, ty - 1) && isMatch(tx, ty - 1) && isMatch(tx - 1, ty)) mask |= 128;

  // Map 256 possible masks to the 47 canonical tiles
  const mappedId = set.tileMap[mask] || set.tileMap[0] || currentTileId;
  setTileAt(layer, tx, ty, mappedId);
  clearChunk(layer.id, tx, ty);
}

function eraseTile(tx, ty, world = null) {
  if (!inBounds(tx, ty)) return;
  const layer = getActiveLayer();
  if (!layer || !canEditLayer(layer)) return;

  // Only delete what is on the currently selected layer
  if (isEntityLayer(layer) || layer.type === 'decoration') {
    const existing = world
      ? findEntityAtWorld(world)
      : state.map.entities.find(e => {
        if (e.layerId) return e.layerId === layer.id && e.x === tx && e.y === ty;
        if (e.type === 'decoration') return layer.type === 'decoration' && e.x === tx && e.y === ty;
        return isEntityLayer(layer) && e.x === tx && e.y === ty;
      });
    if (existing) {
      commit('ENTITY_DELETE', existing.id);
      if (state.selectedObject === existing) {
        state.selectedObject = null;
        events.emit('selection-changed', null);
      }
    }
    return;
  }

  if (layer.type === 'tile' && !layer.locked) {
    if (!getTileAt(layer, tx, ty)) return;
    commit('TILE_ERASE', { lIdx: state.activeLayerIndex, tx, ty });
    clearChunk(layer.id, tx, ty);
  }
}

function fillTool(tx, ty) {
  if (!inBounds(tx, ty) || !state.selectedTile) return;
  if (state.selectedTile.spriteId === 'default-overworld') {
    setStatus('MapPack tiles are available only in the Overworld Editor.');
    return;
  }
  const layer = getActiveLayer();
  if (!layer || layer.type !== 'tile' || !canEditLayer(layer)) return;
  const targetId = getTileAt(layer, tx, ty);
  const newId = state.selectedTile.id;
  if (targetId === newId) return;
  
  const stack = [[tx, ty]];
  const mapWidth = state.map.width;
  const mapHeight = state.map.height;
  const visited = new Uint8Array(mapWidth * mapHeight);
  const limit = mapWidth * mapHeight;
  let count = 0;

  while (stack.length > 0 && count < limit) {
    const [cx, cy] = stack.pop();
    if (cx < 0 || cy < 0 || cx >= mapWidth || cy >= mapHeight) continue;
    const k = cy * mapWidth + cx;
    if (visited[k]) continue;
    visited[k] = 1;
    
    if (inBounds(cx, cy) && getTileAt(layer, cx, cy) === targetId) {
      setTileAt(layer, cx, cy, newId);
      clearChunk(layer.id, cx, cy);
      count++;
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
  }
  events.emit('map-changed');
}

function eyedropTool(tx, ty) {
  if (!inBounds(tx, ty)) return;
  const layer = getActiveLayer();
  if (!layer || layer.type !== 'tile') return;
  const tid = getTileAt(layer, tx, ty);
  if (!tid) return;
  // Find tile in sprites
  for (const sprite of state.sprites) {
    const tile = findTileById(sprite.tiles, tid);
    if (tile) {
      state.selectedTile = { id: tid, spriteId: sprite.id, name: sprite.name, tile };
      events.emit('tile-selected', state.selectedTile);
      break;
    }
  }
}

function placeEntity(x, y) {
  if (!isPlacementInBounds({ x, y })) return;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  const layer = getActiveLayer();
  const def = state.selectedEntityDef;
  if (!def) {
    setStatus("Select an entity from the Entities Palette first.");
    return;
  }
  const isDecoration = def.type === 'decoration';
  if (isDecoration ? layer?.type !== 'decoration' : !isEntityLayer(layer)) {
    setStatus(isDecoration
      ? "Select a 'Decoration' layer to place decorations."
      : "Select an 'Entity' layer to place entities.");
    return;
  }
  if (!canEditLayer(layer)) return;
  // Note: R24.1 checks existing entities in onMouseDown before calling this
  // Placement restrictions
  if (def.subtype?.startsWith('fish_') || def.defaultProps?.requiresWater === true) {
    const isLiquid = state.map.layers.some(tileLayer =>
      tileLayer.type === 'tile' && tileLayer.visible !== false &&
      state.tileFlags[getTileAt(tileLayer, tx, ty)]?.liquid === true
    );
    const isWaterCell = state.map.entities.some(entity =>
      entity.type === 'logic' && entity.subtype === 'water' &&
      Math.floor(entity.x) === tx && Math.floor(entity.y) === ty
    );
    if (!isLiquid && !isWaterCell) {
      setStatus("Fish can only be placed in water!");
      return;
    }
  }

  const ent = {
    id: nextId(),
    type: def.type,
    subtype: def.subtype,
    x, y,
    layerId: layer.id,
    tileId: def.defaultTileId || null,
    ...(def.rotation ? { rotation: def.rotation } : {}),
    ...(def.artRotation ? { artRotation: def.artRotation } : {}),
    ...(def.dropDirection ? { dropDirection: def.dropDirection } : {}),
    // Keep the directional variant explicit as well as in props. Runtime
    // exports can then preserve the Up palette choice even if older project
    // data omitted the optional props object.
    props: {
      ...def.defaultProps,
      ...(def.dropDirection ? { dropDirection: def.dropDirection } : {})
    },
  };
  commit('ENTITY_ADD', ent);
  state.selectedObject = ent;
  events.emit('selection-changed', ent);
}

function placeNarrativeNode(x, y) {
  if (!isPlacementInBounds({ x, y })) return;
  const existing = state.map.narrativeNodes.find(n =>
    x >= n.x && x < n.x + 1 && y >= n.y && y < n.y + 1
  );
  if (existing) {
    state.selectedObject = existing;
    events.emit('selection-changed', existing);
    return;
  }
  const node = {
    id: nextId(),
    label: `Node ${state.map.narrativeNodes.length + 1}`,
    x, y,
    text: '',
    branches: [],
    conditionFlag: '',
    setFlag: '',
  };
  commit('NARRATIVE_ADD', node);
  state.selectedObject = node;
  events.emit('selection-changed', node);
}

function deleteSelected() {
  if (!state.selectedObject) return;
  const obj = state.selectedObject;
  if (state.map.entities.includes(obj)) {
    if (!canEditLayer(getEntityLayer(obj))) return;
    commit('ENTITY_DELETE', obj.id);
  } else if (state.map.narrativeNodes.includes(obj)) {
    commit('NARRATIVE_DELETE', obj.id);
  }
  state.selectedObject = null;
  events.emit('selection-changed', null);
}

// \u2500\u2500\u2500 Copy / Paste / Clear Selection (TASK-016) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

function copySelection() {
  if (!state.map.selection) return;
  const { x1, y1, x2, y2 } = state.map.selection;
  const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
  const w = maxX - minX + 1, h = maxY - minY + 1;

  const layer = getActiveLayer();
  if (!layer || layer.type !== 'tile') return;

  const tiles = [];
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tid = getTileAt(layer, minX + dx, minY + dy);
      tiles.push({ dx, dy, tileId: tid });
    }
  }
  state.clipboard = { w, h, tiles };
  setStatus(`Copied ${w}\u00D7${h} region. Ctrl+V to paste.`);
}

function pasteClipboard(tx, ty) {
  if (!state.clipboard) return;
  const layer = getActiveLayer();
  if (!layer || layer.type !== 'tile' || !canEditLayer(layer)) return;
  const { tiles } = state.clipboard;
  for (const { dx, dy, tileId } of tiles) {
    const cx = tx + dx, cy = ty + dy;
    if (inBounds(cx, cy)) {
      setTileAt(layer, cx, cy, tileId);
      clearChunk(layer.id, cx, cy);
    }
  }
  events.emit('map-changed');
}

function clearSelectionTiles() {
  if (!state.map.selection) return;
  const layer = getActiveLayer();
  if (!layer || layer.type !== 'tile' || !canEditLayer(layer)) return;
  getPushHistory()();
  const { x1, y1, x2, y2 } = state.map.selection;
  const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      if (inBounds(cx, cy)) {
        setTileAt(layer, cx, cy, null);
        clearChunk(layer.id, cx, cy);
      }
    }
  }
  events.emit('map-changed');
}

function onLongPress(tx, ty, pos) {
  // R19.2: Trigger Tool Wheel on mobile long press
  events.emit('show-tool-wheel', { x: pos.x, y: pos.y });
  if (navigator.vibrate) navigator.vibrate(40);
}

// \u2500\u2500\u2500 Animated tile frame tracker (TASK-034) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
const _animFrames = {}; // tileId -> current frame index
let _lastAnimTick = 0;

function tickAnimations() {
  const now = Date.now();
  for (const [tileId, frames] of Object.entries(state.tileAnimations || {})) {
    if (!frames.length) continue;
    const speed = state.tileAnimSpeed?.[tileId] || 150;
    if (!_animFrames[tileId]) _animFrames[tileId] = { frame: 0, last: now };
    if (now - _animFrames[tileId].last >= speed) {
      _animFrames[tileId].frame = (_animFrames[tileId].frame + 1) % frames.length;
      _animFrames[tileId].last = now;
    }
  }
}

function resolveAnimatedTile(tileId) {
  const frames = state.tileAnimations?.[tileId];
  if (!frames || !frames.length) return tileId;
  const idx = _animFrames[tileId]?.frame || 0;
  return frames[idx] || tileId;
}

// \u2500\u2500\u2500 TASK-R4: Canvas Chunking \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
const CHUNK_SIZE = 16; // 16x16 tiles per chunk
const _chunkCache = new Map(); // layerId_cx_cy -> canvas

function getChunkKey(layerId, cx, cy) {
  return `${layerId}_${cx}_${cy}`;
}

function clearChunk(layerId, tx, ty) {
  const cx = Math.floor(tx / CHUNK_SIZE);
  const cy = Math.floor(ty / CHUNK_SIZE);
  _chunkCache.delete(getChunkKey(layerId, cx, cy));
}

export function invalidateAllChunks() {
  if (renderWorker) renderWorker.postMessage({ type: 'invalidate-chunks' });
}

function getOrRenderChunk(layer, cx, cy, tileSize) {
  const key = getChunkKey(layer.id, cx, cy);
  if (_chunkCache.has(key)) return _chunkCache.get(key);

  const chunkCanvas = document.createElement('canvas');
  chunkCanvas.width = CHUNK_SIZE * tileSize;
  chunkCanvas.height = CHUNK_SIZE * tileSize;
  const cctx = chunkCanvas.getContext('2d');
  cctx.imageSmoothingEnabled = false;

  const startX = cx * CHUNK_SIZE;
  const startY = cy * CHUNK_SIZE;

  let hasContent = false;
  for (let r = 0; r < CHUNK_SIZE; r++) {
    for (let c = 0; c < CHUNK_SIZE; c++) {
      const tx = startX + c, ty = startY + r;
      const tid = getTileAt(layer, tx, ty);
      if (tid) {
        // Resolve anim tile for static chunk if we want, but usually chunks are for static parts.
        // For the editor, we'll draw the base tile and overlay animations if needed, 
        // or just let animation-heavy tiles stay dynamic.
        const isAnimated = state.tileAnimations?.[tid];
        if (!isAnimated) {
          drawTileOnContext(cctx, tid, c * tileSize, r * tileSize, tileSize);
          hasContent = true;
        }
      }
    }
  }

  if (!hasContent) {
    _chunkCache.set(key, null);
    return null;
  }

  _chunkCache.set(key, chunkCanvas);
  return chunkCanvas;
}

function drawTileOnContext(targetCtx, tileId, px, py, size) {
  for (const sprite of state.sprites) {
    const tile = findTileById(sprite.tiles, tileId);
    if (tile && sprite.img) {
      const rect = getTileDrawRect(tile, size, state.tileFlags[tileId]?.verticalAlign);
      targetCtx.save();
      if (rect.rotation) {
        targetCtx.translate(px + rect.x + rect.width / 2, py + rect.y + rect.height / 2);
        targetCtx.rotate((rect.rotation * Math.PI) / 180);
        targetCtx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh,
          -rect.unrotatedWidth / 2, -rect.unrotatedHeight / 2, rect.unrotatedWidth, rect.unrotatedHeight);
      } else if (tile.flipX) {
        targetCtx.translate(px + rect.x + rect.width, py + rect.y);
        targetCtx.scale(-1, 1);
        targetCtx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh, 0, 0, rect.width, rect.height);
      } else {
        targetCtx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh,
          px + rect.x, py + rect.y, rect.width, rect.height);
      }
      targetCtx.restore();
      return;
    }
  }
}

// \u2500\u2500\u2500 Worker Communication \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

export function render() {
  // Legacy alias for compatibility, most logic is now pushed via events
  syncStateToWorker();
}

async function syncSpritesToWorker() {
  if (!renderWorker) return;
  if (state.sprites.length === 0) {
    renderWorker.postMessage({ type: 'clear-sprites' });
    return;
  }

  // R: Build the complete set of ImageBitmaps BEFORE touching the worker so
  // the swap is atomic. This avoids clearing the worker's sprite map and
  // leaving it momentarily empty while bitmaps are created asynchronously,
  // which caused frame-to-frame flicker (e.g. on player/entity animation
  // frames) whenever a palette or dither mode was applied.
  const entries = [];
  for (const sprite of state.sprites.filter(s => s.img)) {
    try {
      const bmp = await createImageBitmap(sprite.img);
      entries.push({ id: sprite.id, bitmap: bmp, tiles: sprite.tiles, tileW: sprite.tileW, tileH: sprite.tileH });
    } catch (e) {
      console.warn("Failed to create ImageBitmap for worker:", sprite.name);
    }
  }
  if (entries.length === 0) return;
  renderWorker.postMessage({ type: 'update-sprites-batch', payload: entries });
}

// R45: Delta diffing - track last sent layer data to send only changes
let _needsFullSync = true;
let _needsMetadataSync = true;
let _needsTileConfigSync = true;
let _lastMapStructureKey = null;
const _lastLayerMetadata = new Map();
const _pendingTileCellChanges = new Map();
const _dirtyTileLayerIds = new Set();

function queueTileCellChange({ layerId, tx, ty, tileId }) {
  const layer = state.map.layers.find(candidate => candidate.id === layerId);
  if (!layer) return;
  let layerChanges = _pendingTileCellChanges.get(layerId);
  if (!layerChanges) _pendingTileCellChanges.set(layerId, layerChanges = new Map());
  const value = layer.data instanceof Int32Array
    ? layer.data[ty * state.map.width + tx]
    : undefined;
  layerChanges.set(ty * state.map.width + tx, {
    tx, ty, tileId, value, sabValue: tileId ? _getTileIndex(tileId) : 0
  });
}

/**
 * RE-02 / KI-018 / TD-020: Force a full resync of worker caches.
 * Clears delta tracking and synchronizes all state to the worker afresh.
 * Wire this into all project import and restoration paths.
 */
export function forceFullResync() {
  _needsFullSync = true;
  _needsMetadataSync = true;
  _lastMapStructureKey = null;
  _lastSentConfig = '';
  _lastLayerMetadata.clear();
  _lastSelectionState = null;
  _lastClipboardState = null;
  _pendingTileCellChanges.clear();
  _dirtyTileLayerIds.clear();
  _sharedGrids = {};
  _sharedGridInt32s = {};
  _sharedWidth = 0;
  _sharedHeight = 0;
  if (renderWorker) {
    renderWorker.postMessage({ type: 'invalidate-chunks' });
    renderWorker.postMessage({ type: 'clear-sprites' });
  }
  // Re-sync everything
  syncSpritesToWorker().then(() => {
    syncStateToWorker();
    syncViewportToWorker();
    syncConfigToWorker();
    syncSelectionToWorker();
  });
}

// E1: SharedArrayBuffer tile grid for zero-copy worker communication
// Transport mode is now determined by _detectTransportMode() at init time.
// Falls back to postMessage when SharedArrayBuffer is unavailable (no COOP/COEP headers).
let _sabSupported = typeof SharedArrayBuffer !== 'undefined';
let _transportMode = 'postmessage';
let _tileIdMap = new Map(); // tileId(string) -> int index
let _tileIdReverseMap = new Map(); // int index -> tileId(string)
let _tileIdCounter = 0;
let _sharedGrids = {}; // R82: layerId -> SharedArrayBuffer
let _sharedGridInt32s = {}; // R82: layerId -> Int32Array view
let _sharedWidth = 0;
let _sharedHeight = 0;

function _signalWorker() {
  if (!_sabLockBuffer || !_transportMode.startsWith('sab-')) return;
  const lock = new Int32Array(_sabLockBuffer);
  Atomics.store(lock, 0, Atomics.load(lock, 0) + 1);
  Atomics.notify(lock, 0);
}

/**
 * R31.1: Resolve a tile ID string to an integer index, or allocate a new one.
 */
function _getTileIndex(tileId) {
  if (!tileId) return 0; // 0 = empty
  let idx = _tileIdMap.get(tileId);
  if (idx === undefined) {
    idx = ++_tileIdCounter;
    _tileIdMap.set(tileId, idx);
    _tileIdReverseMap.set(idx, tileId);
  }
  return idx;
}

/**
 * E1: Try to sync tile data via SharedArrayBuffer for ALL visible tile layers.
 * Returns true if SAB sync was used for at least one layer.
 */
function _syncViaSharedArray() {
  if (!_transportMode.startsWith('sab-')) return false;

  const w = state.map.width;
  const h = state.map.height;
  if (_sharedWidth !== w || _sharedHeight !== h) {
    _sharedGrids = {};
    _sharedGridInt32s = {};
    _sharedWidth = w;
    _sharedHeight = h;
  }

  let anySynced = false;
  for (const layer of state.map.layers) {
    if (!layer.visible || layer.type !== 'tile') continue;
    try {
      if (!_sharedGrids[layer.id]) {
        const sab = new SharedArrayBuffer(w * h * 4);
        _sharedGrids[layer.id] = sab;
        _sharedGridInt32s[layer.id] = new Int32Array(sab);
        renderWorker.postMessage({
          type: 'update-shared-grid',
          payload: {
            sab,
            width: w,
            height: h,
            tileIdMap: Object.fromEntries(_tileIdMap),
            layerId: layer.id
          }
        });
      }

      const int32 = _sharedGridInt32s[layer.id];
      for (let index = 0; index < w * h; index++) {
        const rawId = layer.data instanceof Int32Array
          ? getTileIdFromIndex(layer.data[index])
          : layer.data[Math.floor(index / w)]?.[index % w];
        Atomics.store(int32, index, rawId ? _getTileIndex(rawId) : 0);
      }
      anySynced = true;
    } catch (e) {
      _transportMode = 'postmessage';
      console.warn('[E1] SharedArrayBuffer not available, falling back to postMessage:', e.message);
      return false;
    }
  }

  if (anySynced) {
    renderWorker.postMessage({ type: 'shared-grid-updated', payload: { tileIdMap: Object.fromEntries(_tileIdMap) } });
    _signalWorker();
  }
  return anySynced;
}

// Strip non-clonable properties from a layer before sending to worker
function _layerMetadata(layer) {
  return {
    id: layer.id,
    name: layer.name,
    type: layer.type,
    visible: layer.visible,
    locked: layer.locked,
    solid: layer.solid,
    scaleToGrid: layer.scaleToGrid,
    placementMode: layer.placementMode,
    infiniteTilingX: layer.infiniteTilingX,
    infiniteTilingY: layer.infiniteTilingY,
    scrollSpeedX: layer.scrollSpeedX,
    scrollSpeedY: layer.scrollSpeedY,
    sortOrder: layer.sortOrder
  };
}

function _sanitizeLayerForClone(layer) {
  if (!layer) return layer;
  return { ..._layerMetadata(layer), data: layer.data };
}

// Strip non-clonable properties from the entire map before sending to worker
function _sanitizeMapForClone(mapData) {
  if (!mapData) return mapData;
  const safe = { id: mapData.id, name: mapData.name, width: mapData.width, height: mapData.height, tileSize: mapData.tileSize, bgColor: mapData.bgColor, levelMusic: mapData.levelMusic, entities: mapData.entities, narrativeNodes: mapData.narrativeNodes, variables: mapData.variables, selection: mapData.selection };
  safe.layers = (mapData.layers || []).map(l => _sanitizeLayerForClone(l));
  return safe;
}

function syncStateToWorker() {
  if (!renderWorker) return;
  syncConfigToWorker();
  syncContentBadgesToWorker();

  const layerIds = state.map.layers.map(layer => layer.id).join('|');
  const structureKey = String(state.map.id) + ':' + state.map.width + 'x' + state.map.height + ':' + layerIds;
  if (structureKey !== _lastMapStructureKey) {
    _lastMapStructureKey = structureKey;
    _needsFullSync = true;
  }

  if (_needsFullSync) {
    if (_transportMode.startsWith('sab-')) {
      _sharedGrids = {};
      _sharedGridInt32s = {};
      _sharedWidth = 0;
      _sharedHeight = 0;
    }
    const safeMap = _sanitizeMapForClone(state.map);
    renderWorker.postMessage({
      type: 'update-map',
      payload: {
        map: safeMap,
        tileFlags: { ...state.tileFlags },
        tileAnimations: { ...state.tileAnimations },
        tileAnimSpeed: { ...state.tileAnimSpeed },
        entityAnimations: { ...state.entityAnimations },
        tileIdMap: getIndexToTileIdMap()
      }
    });
    // Attach and initialize shared grids only after the worker has its map.
    if (_transportMode.startsWith('sab-')) _syncViaSharedArray();
    _lastLayerMetadata.clear();
    for (const layer of state.map.layers) {
      _lastLayerMetadata.set(layer.id, JSON.stringify(_layerMetadata(layer)));
    }
    _pendingTileCellChanges.clear();
    _dirtyTileLayerIds.clear();
    _needsFullSync = false;
    _needsMetadataSync = false;
    _needsTileConfigSync = false;
    _signalWorker();
    syncSelectionToWorker();
    return;
  }

  let sentUpdate = false;
  if (_dirtyTileLayerIds.size) {
    if (_transportMode.startsWith('sab-')) _syncViaSharedArray();
    for (const layerId of _dirtyTileLayerIds) {
      const layer = state.map.layers.find(candidate => candidate.id === layerId);
      if (!layer) continue;
      const metadata = _layerMetadata(layer);
      const payload = { layerId, data: layer.data, fullLayer: _sanitizeLayerForClone(layer) };
      if (layer.data instanceof Int32Array) payload.tileIdMap = getIndexToTileIdMap();
      renderWorker.postMessage({ type: 'update-layer', payload });
      _lastLayerMetadata.set(layerId, JSON.stringify(metadata));
      sentUpdate = true;
    }
    _dirtyTileLayerIds.clear();
    _pendingTileCellChanges.clear();
  }

  if (_pendingTileCellChanges.size) {
    const cells = [];
    for (const [layerId, changes] of _pendingTileCellChanges) {
      for (const change of changes.values()) cells.push({ layerId, ...change });
    }
    _pendingTileCellChanges.clear();
    if (cells.length) {
      renderWorker.postMessage({ type: 'update-tile-cells', payload: { cells } });
      sentUpdate = true;
    }
  }

  if (_needsTileConfigSync) {
    renderWorker.postMessage({
      type: 'update-tile-config',
      payload: {
        tileFlags: { ...state.tileFlags },
        tileAnimations: { ...state.tileAnimations },
        tileAnimSpeed: { ...state.tileAnimSpeed }
      }
    });
    _needsTileConfigSync = false;
    sentUpdate = true;
  }

  if (_needsMetadataSync) {
    renderWorker.postMessage({
      type: 'update-map-meta',
      payload: {
        width: state.map.width,
        height: state.map.height,
        tileSize: state.map.tileSize,
        bgColor: state.map.bgColor,
        entities: state.map.entities,
        narrativeNodes: state.map.narrativeNodes
      }
    });
    for (const layer of state.map.layers) {
      const metadata = _layerMetadata(layer);
      const signature = JSON.stringify(metadata);
      if (_lastLayerMetadata.get(layer.id) === signature) continue;
      renderWorker.postMessage({ type: 'update-layer-meta', payload: { layerId: layer.id, metadata } });
      _lastLayerMetadata.set(layer.id, signature);
    }
    _needsMetadataSync = false;
    sentUpdate = true;
  }

  if (sentUpdate) _signalWorker();
  syncSelectionToWorker();
}

function syncViewportToWorker() {
  if (!renderWorker) return;
  renderWorker.postMessage({
    type: 'update-viewport',
    payload: {
      panX: state.panX,
      panY: state.panY,
      zoom: state.zoom
    }
  });
  _signalWorker();
}

let _lastSentConfig = '';
let _lastSentBadges = '';

// The Contents overlay's labels travel on their own message, so moving a block does not
// invalidate the worker's cached chunks the way a config change does.
function syncContentBadgesToWorker() {
  if (!renderWorker) return;
  const badges = state.showContents
    ? contentBadges(state.map.entities || [], state.project?.interactionRules?.contents || {})
    : [];
  const signature = JSON.stringify(badges);
  if (signature === _lastSentBadges) return;
  _lastSentBadges = signature;
  renderWorker.postMessage({ type: 'update-content-badges', payload: badges });
  _signalWorker();
}

function syncConfigToWorker() {
  if (!renderWorker) return;
  const payload = {
    showGrid: state.showGrid !== undefined ? state.showGrid : true,
    showCollision: state.showCollision !== undefined ? state.showCollision : false,
    showContents: !!state.showContents,
    rescaleMode: state.project?.rescaleMode === 'bicubic' ? 'bicubic' : 'nearest'
  };
  const signature = JSON.stringify(payload);
  if (signature === _lastSentConfig) return;
  _lastSentConfig = signature;
  renderWorker.postMessage({ type: 'update-config', payload });
  _signalWorker();
}

let _lastSelectionState = null;
let _lastClipboardState = null;

function syncSelectionToWorker(force = false) {
  if (!renderWorker) return;
  let sent = false;
  const selectedObject = state.selectedObject;
  const selection = state.map.selection;
  const selectionState = [
    selectedObject,
    selectedObject?.x,
    selectedObject?.y,
    state.selectedTile,
    selection
  ];
  if (force || !_lastSelectionState || selectionState.some((value, index) => value !== _lastSelectionState[index])) {
    renderWorker.postMessage({
      type: 'update-selection',
      payload: { selectedObject, selectedTile: state.selectedTile, selection }
    });
    _lastSelectionState = selectionState;
    sent = true;
  }

  const clipboardState = [state.clipboard, _pasteGhostPos?.tx, _pasteGhostPos?.ty];
  if (force || !_lastClipboardState || clipboardState.some((value, index) => value !== _lastClipboardState[index])) {
    renderWorker.postMessage({
      type: 'update-clipboard',
      payload: { clipboard: state.clipboard, pasteGhostPos: _pasteGhostPos }
    });
    _lastClipboardState = clipboardState;
    sent = true;
  }
  if (sent) _signalWorker();
}

// NOTE: drawTileOnCanvas, drawEntityIcon, drawNarrativeNode, drawNarrativeConnections,
// drawGrid, and drawCollisionOverlay have been removed (R41.1-R41.3).
// All rendering is handled by the OffscreenCanvas Worker (rendering-worker.js).
// These functions referenced an undefined `ctx` variable and would throw ReferenceError.
