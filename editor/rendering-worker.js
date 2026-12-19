/**
 * editor/rendering-worker.js
 * OffscreenCanvas Rendering Worker for PlatformerStudio Editor.
 * Handles high-frequency drawing, animations, and culling off the main thread.
 *
 * How it works:
 *  - The main thread owns all document state. It never draws; it posts messages
 *    describing what changed, and this worker keeps a copy of what it needs.
 *  - Messages arrive on self.onmessage as { type, payload } (see the dispatcher
 *    below). Each handler stores the data it needs and marks what must be redrawn.
 *    The worker does not draw in response to every message; the render loop does.
 *  - Drawing is incremental. The map is cut into fixed-size chunks; each chunk is
 *    rendered once to an OffscreenCanvas and reused (getOrRenderChunk) until an
 *    edit invalidates it. render() then blits only the chunks in view, so a
 *    large map costs little per frame.
 *  - The render loop (startLoop) reschedules itself with requestAnimationFrame.
 *    While rendering is paused (set-render-paused) it polls on a 250 ms timer
 *    instead. noteActivity() raises an activity score on input; after about 1.2 s
 *    of quiet the loop is marked static when nothing is animating, which lets it
 *    skip redraws. Animated tiles and entities keep it awake.
 *  - tests/worker-smoke.mjs runs this file in a Node vm with stubbed canvas
 *    globals so the draw path is exercised without a browser.
 */

let canvas, ctx;
// Draw the editor-only logical-water SVG using its path data on OffscreenCanvas.
let waterSvgPath = null;
fetch(new URL('../assets/editor-water.svg', self.location.href))
  .then(response => response.text())
  .then(svg => {
    const path = /<path[^>]* d="([^"]+)"/.exec(svg)?.[1];
    if (path) { waterSvgPath = new Path2D(path); render(); }
  }).catch(error => console.warn('Water marker SVG could not load:', error));
function drawWaterMarker(context, x, y, size) {
  context.save();
  context.translate(x, y);
  context.scale(size / 24, size / 24);
  context.fillStyle = 'rgba(25, 155, 210, 0.14)';
  context.fillRect(2, 2, 20, 20);
  context.strokeStyle = '#63d9ff';
  context.lineWidth = 1.5;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  if (waterSvgPath) context.stroke(waterSvgPath);
  context.restore();
}
let sprites = new Map(); // id -> { bitmap, tileW, tileH, tiles }
// Classic workers cannot import utils/tile-index.js, so keep a local copy of the lookup.
function findTileById(tiles, id) {
  if (!Array.isArray(tiles) || id == null || id === '') return undefined;
  return tiles.find(tile => tile?.id === id);
}
let map = null;
let viewport = { panX: 0, panY: 0, zoom: 1 };
let tileFlags = {};
let tileAnimations = {};
let tileAnimSpeed = {};
let entityAnimations = {};
const entityAnimationTileMeta = new Map();
let _hasEntityAnimations = false;
let renderPaused = false;
let config = { showGrid: true, showCollision: false, showContents: false, rescaleMode: 'nearest' };
let contentBadges = []; // Contents overlay labels: { x, y, label, dim } in tile units
// Switch block outlines. Each dashed outline has a dark backing so it stays readable on the
// default blue background; the blue uses a pale tint for the same reason.
const SWITCH_OUTLINE_COLORS = { switch_block_red: '#ff4444', switch_block_yellow: '#ffdd00', switch_block_blue: '#9fe6ff', switch_block_green: '#44ff44' };
function strokeSwitchOutline(ctx, subtype, px, py, tileSize, withFill) {
  const color = SWITCH_OUTLINE_COLORS[subtype];
  const x = px + 4, y = py + 4, s = tileSize - 8;
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0, 16, 40, 0.85)';
  ctx.strokeRect(x, y, s, s);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.strokeRect(x, y, s, s);
  ctx.setLineDash([]);
  if (withFill) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.18;
    ctx.fillRect(x, y, s, s);
    ctx.globalAlpha = 1;
  }
}
let selectedObject = null;
let selectedTile = null;
let selection = null;
let clipboard = null;
let pasteGhostPos = null;

// E1: SharedBuffer abstraction — three transport modes
// 'sab-sync': synchronous Atomics.wait (Chrome-optimized, requires COOP/COEP)
// 'sab-async': Atomics.waitAsync (Safari 16.4+, requires COOP/COEP)
// 'postmessage': postMessage delta sync (universal fallback, no COOP/COEP needed)
const SharedBuffer = {
  mode: 'postmessage',
  _sabGrids: {},
  _sabInt32s: {},
  _sabWidth: 0,
  _sabHeight: 0,
  _sabTileIdMap: {},
  _sabTileIdReverse: {},
  /** @type {Int32Array | null} */
  _sabLock: null,
  /** @type {number} */
  _sabGen: 0,
  _pmGrids: {},
  _pmTileIdMap: {},

  init(mode, lock) {
    this.mode = mode;
    this._sabLock = lock;
    this._sabGen = 0;
  },

  _indexTileIds(tileIdMap) {
    for (const [tid, idx] of Object.entries(tileIdMap)) {
      this._sabTileIdMap[idx] = tid;
      this._sabTileIdReverse[tid] = parseInt(idx);
    }
  },

  setLayerGrid(layerId, sab, width, height, tileIdMap) {
    if (this.mode.startsWith('sab-')) {
      this._sabGrids[layerId] = sab;
      this._sabInt32s[layerId] = new Int32Array(sab);
      this._sabWidth = width;
      this._sabHeight = height;
      this._sabTileIdMap = {};
      this._sabTileIdReverse = {};
      this._indexTileIds(tileIdMap);
      if (map) {
        const layerIdx = map.layers.findIndex(l => l.id === layerId);
        if (layerIdx !== -1) {
          map.layers[layerIdx]._sabInt32 = this._sabInt32s[layerId];
          map.layers[layerIdx]._sabTileIdMap = this._sabTileIdMap;
          map.layers[layerIdx]._sabWidth = this._sabWidth;
        }
      }
    } else {
      this._pmGrids[layerId] = { width, height, data: new Int32Array(width * height) };
      this._pmTileIdMap = tileIdMap || {};
    }
  },

  updateTileIdMap(tileIdMap) {
    if (this.mode.startsWith('sab-')) {
      this._indexTileIds(tileIdMap);
      if (map) {
        for (const lid of Object.keys(this._sabGrids)) {
          const layer = map.layers.find(l => l.id === lid);
          if (layer) layer._sabTileIdMap = this._sabTileIdMap;
        }
      }
    } else {
      Object.assign(this._pmTileIdMap, tileIdMap);
    }
  },

  getTileId(layer, tx, ty) {
    if (!layer) return null;
    if (this.mode.startsWith('sab-')) {
      if (layer._sabInt32 && ty < this._sabHeight && tx < this._sabWidth) {
        const idx = layer._sabInt32[ty * this._sabWidth + tx];
        return idx ? (this._sabTileIdMap[idx] || null) : null;
      }
    }
    if (layer.data instanceof Int32Array) {
      const w = map ? map.width : 0;
      const idx = ty * w + tx;
      if (idx < 0 || idx >= layer.data.length) return null;
      const val = layer.data[idx];
      if (!val) return null;
      const tileIdMap = layer._sabTileIdMap || layer._tileIdMap || this._pmTileIdMap;
      return tileIdMap ? (tileIdMap[val] || null) : null;
    }
    if (this.mode === 'postmessage' && layer._pmData) {
      const w = map ? map.width : 0;
      const idx = ty * w + tx;
      if (idx < 0 || idx >= layer._pmData.length) return null;
      const val = layer._pmData[idx];
      if (!val) return null;
      return this._pmTileIdMap[val] || null;
    }
    return layer.data[ty]?.[tx] || null;
  },

  setTileId(layer, tx, ty, id) {
    if (!layer || tx < 0 || ty < 0) return;
    const width = layer._sabWidth || layer._pmWidth || (map ? map.width : 0);
    if (!width) return;
    const tileIndex = typeof id === 'number'
      ? id
      : (this._sabTileIdReverse[id] || this._pmTileIdMap[id] || 0);
    if (this.mode.startsWith('sab-') && layer._sabInt32) {
      Atomics.store(layer._sabInt32, ty * width + tx, Number(tileIndex) || 0);
      return;
    }
    if (this.mode === 'postmessage' && layer._pmData) {
      layer._pmData[ty * width + tx] = Number(tileIndex) || 0;
      return;
    }
    if (layer.data instanceof Int32Array) {
      layer.data[ty * width + tx] = Number(tileIndex) || 0;
    } else if (layer.data[ty]) {
      layer.data[ty][tx] = id || null;
    }
  },

  updateLayerData(layerId, data, width, height) {
    if (this.mode === 'postmessage' && map) {
      const layer = map.layers.find(l => l.id === layerId);
      if (layer) {
        layer._pmData = data;
        layer._pmWidth = width;
        layer._pmHeight = height;
      }
    }
  },

  waitForUpdate() {
    if (this.mode === 'sab-sync' && this._sabLock) {
      // Bound the synchronous wait so the worker can process metadata
      // messages that accompany shared tile grids.
      Atomics.wait(this._sabLock, 0, this._sabGen, 250);
      this._sabGen = Atomics.load(this._sabLock, 0);
    } else if (this.mode === 'sab-async' && this._sabLock) {
      const result = Atomics.waitAsync(this._sabLock, 0, this._sabGen);
      // waitAsync returns { async, value }; value is a Promise only when
      // async=true.
      if (result && result.async) {
        return result.value.then(() => {
          this._sabGen = Atomics.load(this._sabLock, 0);
        });
      }
      this._sabGen = Atomics.load(this._sabLock, 0);
      return Promise.resolve();
    }
    return Promise.resolve();
  }
};

/**
 * R79: Resolve a tile ID string from a layer at given coordinates.
 * Handles Int32Array, string[][], and SAB-backed layer data.
 */
function getTileId(layer, tx, ty) {
  return SharedBuffer.getTileId(layer, tx, ty);
}

const CHUNK_SIZE = 16;
// 16x16 cells keep rebuilds small. Limit cached RGBA surfaces to 64 MiB;
// empty chunks also count against the entry cap so scrolling cannot grow the
// metadata indefinitely. Map insertion order supplies least-recently-used eviction.
const CHUNK_CACHE_BYTES = 64 * 1024 * 1024;
const CHUNK_CACHE_ENTRIES = 512;
// F-46: isolated tile canvases share the chunk-cache policy (byte and entry caps, LRU).
const ISOLATED_TILE_CACHE_BYTES = 16 * 1024 * 1024;
const ISOLATED_TILE_CACHE_ENTRIES = 1024;
// F-46: in-flight chunk plans (queued plus running) are capped. Requests past the cap are
// rejected at once; their caller clears the pending marker and asks again on a later frame.
const PLAN_IN_FLIGHT_LIMIT = 128;
class ChunkCache extends Map {
  constructor(maxBytes = CHUNK_CACHE_BYTES, maxEntries = CHUNK_CACHE_ENTRIES) {
    super();
    this.maxBytes = maxBytes;
    this.maxEntries = maxEntries;
    this.bytes = 0;
  }
  sizeOf(value) { return value ? value.width * value.height * 4 : 0; }
  get(key) {
    const value = super.get(key);
    if (super.has(key)) {
      super.delete(key);
      super.set(key, value);
    }
    return value;
  }
  set(key, value) {
    this.delete(key);
    const size = this.sizeOf(value);
    // A surface larger than the whole budget is drawn once but never cached.
    if (size > this.maxBytes) return this;
    super.set(key, value);
    this.bytes += size;
    while (this.bytes > this.maxBytes || this.size > this.maxEntries) {
      this.delete(this.keys().next().value);
    }
    return this;
  }
  delete(key) {
    if (!super.has(key)) return false;
    this.bytes -= this.sizeOf(super.get(key));
    return super.delete(key);
  }
  clear() {
    super.clear();
    this.bytes = 0;
  }
}
const chunkCache = new ChunkCache();
const isolatedTileCache = new ChunkCache(ISOLATED_TILE_CACHE_BYTES, ISOLATED_TILE_CACHE_ENTRIES);
// One copy of each layer per render generation, shared by every chunk plan scheduled in it.
// The worker's layer data changes only with update-map, and update-map bumps the generation.
const planSnapshots = new Map();
function planSnapshotFor(layer) {
  const cached = planSnapshots.get(layer.id);
  if (cached && cached.generation === renderTaskGeneration && cached.source === layer.data) return cached.data;
  const data = layer.data instanceof Int32Array ? new Int32Array(layer.data) : layer.data;
  planSnapshots.set(layer.id, { generation: renderTaskGeneration, source: layer.data, data });
  return data;
}
const layerContentBoundsCache = new Map();
const chunkPlanCache = new Map();
function cacheChunkPlan(key, plan) {
  chunkPlanCache.delete(key);
  chunkPlanCache.set(key, plan);
  while (chunkPlanCache.size > CHUNK_CACHE_ENTRIES) {
    chunkPlanCache.delete(chunkPlanCache.keys().next().value);
  }
}
let renderTaskPool = null;
let renderTaskId = 0;
let renderTaskGeneration = 0;

/**
 * E18: A bounded pool for CPU-side chunk planning. The visible canvas and
 * ImageBitmaps stay in this worker; pool workers only enumerate tile draw
 * instructions for large maps. If Worker construction or a task fails, the
 * existing synchronous chunk renderer remains the fallback.
 */
class RenderTaskPool {
  constructor(size = 2) {
    this.workers = [];
    this.queue = [];
    this.pending = new Map();
    this.nextWorker = 0;
    try {
      const workerUrl = new URL('./render-task-worker.js', self.location.href);
      for (let i = 0; i < size; i++) {
        const worker = /** @type {Worker & { __busy?: boolean }} */ (new Worker(workerUrl));
        worker.onmessage = (event) => this._resolve(event.data);
        worker.onerror = (error) => {
          console.warn('[E18] Render task worker failed; using local chunk renderer.', error.message);
          this._rejectWorker(worker, error);
        };
        this.workers.push(worker);
      }
    } catch (error) {
      console.warn('[E18] Render task pool unavailable:', error.message);
      this.workers = [];
    }
  }

  request(payload) {
    if (!this.workers.length) return Promise.resolve(null);
    this._dropSuperseded();
    if (this.queue.length + this.pending.size >= PLAN_IN_FLIGHT_LIMIT) {
      return Promise.reject(new Error('Render plan dropped: in-flight limit.'));
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ id: ++renderTaskId, payload, generation: renderTaskGeneration, resolve, reject });
      this._pump();
    });
  }

  // Queued plans from an obsolete generation are rejected, never sent to a worker.
  _dropSuperseded() {
    if (!this.queue.some(task => task.generation !== renderTaskGeneration)) return;
    const live = [];
    for (const task of this.queue) {
      if (task.generation === renderTaskGeneration) live.push(task);
      else task.reject(new Error('Render plan superseded.'));
    }
    this.queue = live;
  }

  _pump() {
    this._dropSuperseded();
    while (this.queue.length && this.workers.length) {
      let worker = null;
      for (let i = 0; i < this.workers.length; i++) {
        const candidate = this.workers[(this.nextWorker + i) % this.workers.length];
        if (!candidate.__busy) {
          worker = candidate;
          this.nextWorker = (this.nextWorker + i + 1) % this.workers.length;
          break;
        }
      }
      if (!worker) break;
      const task = this.queue.shift();
      worker.__busy = true;
      this.pending.set(task.id, { ...task, worker });
      worker.postMessage({ id: task.id, payload: task.payload });
    }
  }

  _resolve(result) {
    const task = this.pending.get(result.id);
    if (!task) return;
    this.pending.delete(result.id);
    task.worker.__busy = false;
    if (result.error) task.reject(new Error(result.error));
    else task.resolve(result.cells || []);
    this._pump();
  }

  _rejectWorker(worker, error) {
    for (const [id, task] of this.pending) {
      if (task.worker === worker) {
        this.pending.delete(id);
        task.reject(error);
      }
    }
    worker.__busy = false;
  }

  close() {
    const error = new Error('Render task pool closed.');
    for (const task of this.pending.values()) task.reject(error);
    for (const task of this.queue) task.reject(error);
    this.workers.forEach(worker => worker.terminate());
    this.workers = [];
    this.queue = [];
    this.pending.clear();
  }
}

function ensureRenderTaskPool() {
  if (!renderTaskPool && map && map.width * map.height >= 40000) {
    renderTaskPool = new RenderTaskPool(2);
  }
  if (map && map.width * map.height < 40000 && renderTaskPool) {
    renderTaskPool.close();
    renderTaskPool = null;
  }
}

function scheduleChunkPlan(layer, cx, cy, tileSize) {
  if (!renderTaskPool || layer.type !== 'tile' || layer.scaleToGrid === false) return;
  const key = getChunkKey(layer.id, cx, cy);
  if (chunkPlanCache.has(key)) return;
  const data = planSnapshotFor(layer);
  const tileIdMap = layer._tileIdMap || SharedBuffer._pmTileIdMap || {};
  const pendingPlan = { pending: true, generation: renderTaskGeneration };
  cacheChunkPlan(key, pendingPlan);
  renderTaskPool.request({
    data,
    width: map.width,
    height: map.height,
    chunkX: cx,
    chunkY: cy,
    chunkSize: CHUNK_SIZE,
    tileIdMap,
    tilingX: false,
    tilingY: false
  }).then(cells => {
    if (chunkPlanCache.get(key) !== pendingPlan || pendingPlan.generation !== renderTaskGeneration) return;
    cacheChunkPlan(key, { cells, generation: pendingPlan.generation });
    chunkCache.delete(key);
    render();
  }).catch(() => {
    if (chunkPlanCache.get(key) === pendingPlan) chunkPlanCache.delete(key);
  });
}

// Message dispatcher. The main thread sends { type, payload } and each case is a
// small, self-contained update. Message types, grouped by purpose:
//   Setup:    init (hands over the OffscreenCanvas), resize, set-render-paused
//   Camera:   update-viewport (pan, zoom), update-selection, update-clipboard
//   Assets:   update-sprites, update-sprites-batch, clear-sprites (bitmaps and tile metadata)
//   Document: update-map, update-map-meta, update-layer, update-layer-meta,
//             update-tile-cells (grid edits), invalidate-chunks (drop cached chunks)
//   Config:   update-tile-config, update-config, update-content-badges
//   Shared:   update-shared-grid, shared-grid-updated, update-pm-grid
self.onmessage = async (e) => {
  const { type, payload } = e.data;

  switch (type) {
    case 'init':
      canvas = payload.canvas;
      ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      configureSampling(ctx);
      // Context-loss recovery: an opaque (alpha: false) canvas whose context is
      // lost shows black until its pixels are rebuilt. See onContextRestored().
      canvas.addEventListener('contextlost', onContextLost);
      canvas.addEventListener('contextrestored', onContextRestored);
      // E1d: Initialize SharedBuffer with transport mode from main thread
      if (payload.transportMode) {
        SharedBuffer.init(payload.transportMode, payload.sabLock || null);
      }
      startLoop();
      break;

    case 'set-render-paused':
      renderPaused = !!payload?.paused;
      if (!renderPaused) {
        // Returning from a paused state (e.g. the preview modal closed) rebuilds
        // the caches, so no chunk drawn before the pause can stay blank.
        invalidateAllChunks();
        isolatedTileCache.clear();
        render();
      }
      break;

    case 'resize':
      canvas.width = payload.width;
      canvas.height = payload.height;
      break;

    case 'update-viewport':
      Object.assign(viewport, payload);
      noteActivity(2);
      break;

    case 'update-sprites':
      // Payload is { id, bitmap, tiles, tileW, tileH }
      sprites.set(payload.id, payload);
      rebuildEntityAnimationTileMeta();
      for (const key of isolatedTileCache.keys()) {
        if (key.startsWith(`${payload.id}:`)) isolatedTileCache.delete(key);
      }
      noteActivity(1);
      // R50: Only invalidate chunks that contain tiles from updated sprite
      invalidateSpriteChunks(payload.id);
      // R27: Ensure we trigger a render call after receiving new assets
      render();
      break;

    case 'update-sprites-batch':
      // Payload is an array of { id, bitmap, tiles, tileW, tileH }.
      // Replaces the whole sprite set in one atomic swap (no clear-then-empty
      // window), preventing frame-to-frame flicker during palette/dither swaps.
      sprites = new Map();
      for (const p of payload) sprites.set(p.id, p);
      rebuildEntityAnimationTileMeta();
      isolatedTileCache.clear();
      noteActivity(1);
      invalidateAllChunks();
      render();
      break;

    case 'update-map':
      map = payload.map;
      layerContentBoundsCache.clear();
      ensureRenderTaskPool();
      renderTaskGeneration++;
      chunkPlanCache.clear();
      planSnapshots.clear();
      tileFlags = payload.tileFlags || {};
      tileAnimations = payload.tileAnimations || {};
      tileAnimSpeed = payload.tileAnimSpeed || {};
      entityAnimations = payload.entityAnimations || {};
      rebuildEntityAnimationTileMeta();
      _hasAnimations = Object.keys(tileAnimations).length > 0; // R74.2
      rebuildEntityAnimationTileMeta();
      noteActivity(3);
      // E1a: Store tile ID map on layers for all transport modes
      if (payload.tileIdMap && map) {
        for (const layer of map.layers) {
          if (layer.data instanceof Int32Array) {
            layer._tileIdMap = payload.tileIdMap;
          }
          if (SharedBuffer.mode === 'postmessage' && layer.data) {
            layer._pmData = layer.data instanceof Int32Array ? layer.data : null;
          }
        }
      }
      // R74.3: Detect static scene (no entities + no animations = throttle to 10fps)
      _isStatic = !_hasAnimations && !_hasEntityAnimations && (!map?.entities || map.entities.length === 0);
      invalidateAllChunks();
      break;

    case 'update-selection':
      selectedObject = payload.selectedObject;
      selectedTile = payload.selectedTile;
      selection = payload.selection;
      noteActivity(1);
      break;

    case 'update-tile-config':
      tileFlags = payload.tileFlags || {};
      tileAnimations = payload.tileAnimations || {};
      tileAnimSpeed = payload.tileAnimSpeed || {};
      _hasAnimations = Object.keys(tileAnimations).length > 0;
      invalidateAllChunks();
      noteActivity(2);
      break;

    case 'update-content-badges':
      contentBadges = payload || [];
      noteActivity(1);
      break;

    case 'update-config':
      Object.assign(config, payload);
      // Cached chunks contain already-scaled pixels, so a sampling change must
      // invalidate them before the next frame.
      invalidateAllChunks();
      noteActivity(1);
      break;
    
    case 'update-clipboard':
      clipboard = payload.clipboard;
      pasteGhostPos = payload.pasteGhostPos;
      break;
    
    case 'invalidate-chunks':
      invalidateAllChunks();
      break;

    case 'clear-sprites':
      sprites.clear();
      isolatedTileCache.clear();
      invalidateAllChunks();
      break;

    case 'update-layer-meta':
      if (map) {
        const layer = map.layers.find(candidate => candidate.id === payload.layerId);
        if (layer && payload.metadata) {
          Object.assign(layer, payload.metadata);
          invalidateLayerChunks(payload.layerId);
          noteActivity(2);
        }
      }
      break;

    case 'update-layer':
      // R45.4: Handle incremental layer update
      if (map) {
        const layerIdx = map.layers.findIndex(l => l.id === payload.layerId);
        if (layerIdx !== -1) {
          layerContentBoundsCache.delete(payload.layerId);
          if (payload.fullLayer) {
            const sabInt32 = map.layers[layerIdx]._sabInt32;
            const sabTileIdMap = map.layers[layerIdx]._sabTileIdMap;
            const sabWidth = map.layers[layerIdx]._sabWidth;
            const pmData = map.layers[layerIdx]._pmData;
            map.layers[layerIdx] = payload.fullLayer;
            if (sabInt32) {
              map.layers[layerIdx]._sabInt32 = sabInt32;
              map.layers[layerIdx]._sabTileIdMap = sabTileIdMap;
              map.layers[layerIdx]._sabWidth = sabWidth;
            }
            if (pmData) {
              map.layers[layerIdx]._pmData = pmData;
            }
            if (payload.tileIdMap) {
              map.layers[layerIdx]._tileIdMap = payload.tileIdMap;
            }
          } else {
            map.layers[layerIdx].data = payload.data;
            if (payload.tileIdMap) {
              map.layers[layerIdx]._tileIdMap = payload.tileIdMap;
            }
          }
          invalidateLayerChunks(payload.layerId);
          noteActivity(2);
        }
      }
      break;

    case 'update-tile-cells':
      if (map && Array.isArray(payload.cells)) {
        for (const cell of payload.cells) layerContentBoundsCache.delete(cell.layerId);
        const touchedChunks = [];
        for (const cell of payload.cells) {
          const layer = map.layers.find(candidate => candidate.id === cell.layerId);
          if (!layer || cell.tx < 0 || cell.ty < 0 || cell.tx >= map.width || cell.ty >= map.height) continue;
          const index = cell.ty * map.width + cell.tx;
          if (layer.data instanceof Int32Array) {
            layer.data[index] = Number(cell.value) || 0;
            if (layer._pmData) layer._pmData[index] = Number(cell.value) || 0;
            if (cell.tileId) {
              if (layer._tileIdMap) layer._tileIdMap[cell.value] = cell.tileId;
              SharedBuffer._pmTileIdMap[cell.value] = cell.tileId;
            }
          } else if (layer.data[cell.ty]) {
            layer.data[cell.ty][cell.tx] = cell.tileId || null;
          }
          if (layer._sabInt32) {
            if (cell.tileId && cell.sabValue) {
              SharedBuffer._sabTileIdMap[cell.sabValue] = cell.tileId;
              SharedBuffer._sabTileIdReverse[cell.tileId] = cell.sabValue;
            }
            Atomics.store(layer._sabInt32, index, Number(cell.sabValue) || 0);
          }
          touchedChunks.push(cell);
        }
        invalidateTileChunks(touchedChunks);
        if (touchedChunks.length) noteActivity(2);
      }
      break;

    // E1: Receive SharedArrayBuffer or postMessage grid from main thread
    case 'update-shared-grid':
      if (payload.sab && payload.layerId) {
        SharedBuffer.setLayerGrid(payload.layerId, payload.sab, payload.width, payload.height, payload.tileIdMap);
        invalidateAllChunks();
        noteActivity(2);
      }
      break;

    case 'shared-grid-updated':
      if (payload.tileIdMap) {
        SharedBuffer.updateTileIdMap(payload.tileIdMap);
        noteActivity(1);
      }
      break;

    // E1a: postMessage path — receive delta grid data
    case 'update-pm-grid':
      if (payload.layerId && payload.data) {
        SharedBuffer.updateLayerData(payload.layerId, payload.data, payload.width, payload.height);
        invalidateLayerChunks(payload.layerId);
        noteActivity(2);
      }
      break;

    case 'update-map-meta':
      // R45.4: Handle metadata update (dimensions, entities, etc.)
      if (map) {
        if (payload.width !== undefined) map.width = payload.width;
        if (payload.height !== undefined) map.height = payload.height;
        if (payload.tileSize !== undefined) map.tileSize = payload.tileSize;
        if (payload.bgColor !== undefined) map.bgColor = payload.bgColor;
        if (payload.entities !== undefined) map.entities = payload.entities;
        if (payload.narrativeNodes !== undefined) map.narrativeNodes = payload.narrativeNodes;
        rebuildEntityAnimationTileMeta();
        
        // Update static state check if entities changed
        _isStatic = !_hasAnimations && !_hasEntityAnimations && (!map.entities || map.entities.length === 0);
        noteActivity(2);
      }
      break;
  }
};

function invalidateAllChunks() {
  chunkCache.clear();
  chunkPlanCache.clear();
  renderTaskGeneration++;
}

// Context-loss recovery (black-canvas fix). When the browser drops the 2D
// context (GPU reset, memory pressure, or another heavy canvas such as the
// preview game), the canvas stops accepting draws. render() skips frames while
// contextLost is set. On restore the browser gives back a blank context, so the
// cached chunk and tile canvases are rebuilt and the frame is repainted.
let contextLost = false;
// Cache canvases (chunks and isolated tiles) are separate GPU contexts. Their
// loss is not reported on the visible canvas, so their owners are tracked here:
// a lost cache canvas draws nothing, and the next frame rebuilds every cache.
let cacheCanvasLost = false;
function onCacheCanvasLost(event) {
  event?.preventDefault?.();
  cacheCanvasLost = true;
}
function createCacheCanvas(width, height) {
  const canvasForCache = new OffscreenCanvas(width, height);
  if (typeof canvasForCache.addEventListener === 'function') {
    canvasForCache.addEventListener('contextlost', onCacheCanvasLost);
  }
  return canvasForCache;
}
function onContextLost(event) {
  // preventDefault() asks the browser to restore the context instead of leaving
  // the canvas lost for good.
  event?.preventDefault?.();
  contextLost = true;
}
function onContextRestored() {
  contextLost = false;
  isolatedTileCache.clear();
  invalidateAllChunks();
  // A restored context starts with default state, so sampling must be reapplied.
  if (ctx) configureSampling(ctx);
  if (!renderPaused) render();
}

// R50.1/R50.2: Selective chunk invalidation for a specific layer
function invalidateLayerChunks(layerId) {
  for (const key of chunkCache.keys()) {
    if (key.startsWith(layerId + '_')) {
      chunkCache.delete(key);
    }
  }
  for (const key of chunkPlanCache.keys()) {
    if (key.startsWith(layerId + '_')) chunkPlanCache.delete(key);
  }
}

function invalidateTileChunks(cells) {
  for (const cell of cells) {
    const cx = Math.floor(cell.tx / CHUNK_SIZE);
    const cy = Math.floor(cell.ty / CHUNK_SIZE);
    const key = getChunkKey(cell.layerId, cx, cy);
    chunkCache.delete(key);
    chunkPlanCache.delete(key);
    if (map?.width && map?.height) {
      const chunksX = Math.ceil(map.width / CHUNK_SIZE);
      const chunksY = Math.ceil(map.height / CHUNK_SIZE);
      const tiledCX = ((cx % chunksX) + chunksX) % chunksX;
      const tiledCY = ((cy % chunksY) + chunksY) % chunksY;
      chunkCache.delete(cell.layerId + '_tiled_' + tiledCX + '_' + tiledCY);
    }
  }
}

// R50.1/R50.2: Selective chunk invalidation when a specific sprite updates
function invalidateSpriteChunks(spriteId) {
  // For sprite-based invalidation, we'd need to track which tiles belong
  // to which chunks. For now, invalidate all (conservative but safe).
  invalidateAllChunks();
}

// R74: Track whether any animations exist to skip ticking when static
let _hasAnimations = false;

const _animFrames = {};
function rebuildEntityAnimationTileMeta() {
  entityAnimationTileMeta.clear();
  entityAnimations = { ...entityAnimations };
  for (const sprite of sprites.values()) {
    for (const tile of sprite.tiles || []) {
      if (!tile?.id || !tile.parent || !tile.state) continue;
      entityAnimationTileMeta.set(tile.id, { parent: tile.parent, state: tile.state });
      const frames = ((entityAnimations[tile.parent] ||= {})[tile.state] ||= []);
      frames[Math.max(0, (Number(tile.frame) || 1) - 1)] = tile.id;
    }
  }
  for (const states of Object.values(entityAnimations)) {
    for (const state of Object.keys(states)) {
      states[state] = states[state].filter(Boolean);
    }
  }
  _hasEntityAnimations = (map?.entities || []).some(entity => {
    const meta = entityAnimationTileMeta.get(entity.baseTileId || entity.tileId);
    const frames = meta && entityAnimations[meta.parent]?.[entity.state || meta.state];
    return Array.isArray(frames) && frames.length > 1;
  });
}

function getKenney16PlayerColor(entity) {
  const subtype = /^player_kenney16_(blue|green|pink|yellow|beige)$/.exec(entity?.subtype || '');
  if (subtype) return subtype[1];
  const prefix = /^kenney16_player_(blue|green|pink|yellow|beige)$/.exec(entity?.props?.animationPrefix || '');
  if (prefix) return prefix[1];
  const tile = String(entity?.baseTileId || entity?.tileId || '').split(':').pop();
  const main = /^player-(blue|green|pink)-(?:idle|walk|jump|fall|climb|crouch|hurt|top)/.exec(tile);
  const extra = /^(yellow|beige)-player-(?:idle|walk|jump|fall|climb|crouch|hurt|top)/.exec(tile);
  return main?.[1] || extra?.[1] || null;
}

function getKenneyPlayerIdlePreview(entity) {
  const color = getKenney16PlayerColor(entity);
  if (!color) return null;
  // A placed spawnpoint is an editor marker, not a running actor. Hold idle 2
  // without a clock, so worker resyncs and selection changes cannot restart it.
  return {
    tileId: color === 'yellow' || color === 'beige'
      ? color + '-player-idle-right-2' : 'player-' + color + '-idle-2',
    facing: entity.facing === -1 ? -1 : 1
  };
}

function resolveAnimatedEntityTile(entity) {
  const kenneyIdle = getKenneyPlayerIdlePreview(entity);
  if (kenneyIdle) return kenneyIdle.tileId;
  const tileId = entity?.baseTileId || entity?.tileId;
  if (!tileId) return entity?.tileId || null;
  const meta = entityAnimationTileMeta.get(tileId) || entityAnimationTileMeta.get(entity.tileId);
  if (!meta) return entity.tileId || tileId;
  const states = entityAnimations[meta.parent];
  if (!states) return entity.tileId || tileId;
  const state = entity.state && states[entity.state] ? entity.state
    : entity.state === 'stunned' && states.idle ? 'idle' : meta.state;
  const frames = states[state] || [];
  if (!frames.length) return entity.tileId || tileId;
  const frame = frames[Math.floor(Date.now() / 150) % frames.length];
  return (typeof frame === 'object' ? frame.id : frame) || entity.tileId || tileId;
}

function tickAnimations() {
  if (!_hasAnimations) return; // R74.1: Skip entirely when no animations
  const now = Date.now();
  for (const [tileId, frames] of Object.entries(tileAnimations)) {
    if (!frames || !frames.length) continue;
    
    // R26.1: Improved multi-duration frame tick
    let totalDur = 0;
    const resolved = frames.map(f => {
      const d = (typeof f === 'object' ? f.duration : tileAnimSpeed[tileId]) || 150;
      totalDur += d;
      return d;
    });

    const cyclePos = now % totalDur;
    let elapsed = 0;
    let frameIdx = 0;
    for (let i = 0; i < resolved.length; i++) {
      elapsed += resolved[i];
      if (cyclePos < elapsed) {
        frameIdx = i;
        break;
      }
    }

    if (!_animFrames[tileId]) _animFrames[tileId] = { frame: 0 };
    _animFrames[tileId].frame = frameIdx;
  }
}

function resolveAnimatedTile(tileId) {
  if (/^(?:player-(?:blue|green|pink)-idle-[12]|(?:yellow|beige)-player-idle-right-[12])$/.test(tileId)) return tileId;
  const frames = tileAnimations[tileId];
  if (!frames || !frames.length) return tileId;
  const idx = _animFrames[tileId]?.frame || 0;
  const frame = frames[idx];
  return (typeof frame === 'object' ? frame.id : frame) || tileId;
}

function getLayerContentBounds(layer) {
  const cached = layerContentBoundsCache.get(layer.id);
  if (cached?.data === layer.data && cached.width === map.width && cached.height === map.height) {
    return cached.bounds;
  }

  let minX = map.width, minY = map.height, maxX = -1, maxY = -1;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!getTileId(layer, x, y)) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  const bounds = maxX < minX ? null : {
    x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1
  };
  layerContentBoundsCache.set(layer.id, {
    data: layer.data, width: map.width, height: map.height, bounds
  });
  return bounds;
}

function getLayerTileCoordinate(value, tiled, dimension, patternStart = 0, patternSize = dimension) {
  if (!tiled) return value >= 0 && value < dimension ? value : -1;
  const size = Math.max(1, Number(patternSize) || dimension);
  return patternStart + (((value - patternStart) % size) + size) % size;
}

function getChunkKey(layerId, cx, cy) {
  return `${layerId}_${cx}_${cy}`;
}

function getOrRenderChunk(layer, cx, cy, tileSize) {
  // If scaling is disabled, sprites can bleed out of chunks, so we skip chunking.
  if (layer.scaleToGrid === false) return null;

  const key = getChunkKey(layer.id, cx, cy);
  if (chunkCache.has(key)) return chunkCache.get(key);

  const plan = chunkPlanCache.get(key);
  if (!plan || plan.pending) {
    scheduleChunkPlan(layer, cx, cy, tileSize);
  }

  const chunkCanvas = createCacheCanvas(CHUNK_SIZE * tileSize, CHUNK_SIZE * tileSize);
  const cctx = chunkCanvas.getContext('2d');
  cctx.imageSmoothingEnabled = false;

  const startX = cx * CHUNK_SIZE;
  const startY = cy * CHUNK_SIZE;

  let hasContent = false;
  if (plan && !plan.pending) {
    for (const cell of plan.cells) {
      if (!tileAnimations[cell.tileId]) {
        drawTileOnContext(cctx, cell.tileId, cell.col * tileSize, cell.row * tileSize, tileSize, tileSize);
        hasContent = true;
      }
    }
  } else {
    for (let r = 0; r < CHUNK_SIZE; r++) {
      for (let c = 0; c < CHUNK_SIZE; c++) {
        const tx = startX + c, ty = startY + r;
        const tid = getTileId(layer, tx, ty);
        if (tid && !tileAnimations[tid]) {
          drawTileOnContext(cctx, tid, c * tileSize, r * tileSize, tileSize, tileSize);
          hasContent = true;
        }
      }
    }
  }

  if (!hasContent) {
    chunkCache.set(key, null);
    return null;
  }

  chunkCache.set(key, chunkCanvas);
  return chunkCanvas;
}

// R56.1/R56.2: Render a tiled layer chunk with modulo-wrapped source coordinates
function renderTiledChunk(layer, srcCX, srcCY, mapWidth, mapHeight, tileSize) {
  // If scaling is disabled, sprites can bleed out of chunks, so we skip chunking.
  if (layer.scaleToGrid === false) return null;

  const chunkCanvas = createCacheCanvas(CHUNK_SIZE * tileSize, CHUNK_SIZE * tileSize);
  const cctx = chunkCanvas.getContext('2d');
  cctx.imageSmoothingEnabled = false;

  const startTX = srcCX * CHUNK_SIZE;
  const startTY = srcCY * CHUNK_SIZE;

  let hasContent = false;
  for (let r = 0; r < CHUNK_SIZE; r++) {
    for (let c = 0; c < CHUNK_SIZE; c++) {
      const tx = startTX + c;
      const ty = startTY + r;
      const srcTX = ((tx % mapWidth) + mapWidth) % mapWidth;
      const srcTY = ((ty % mapHeight) + mapHeight) % mapHeight;

      let tid;
      if (SharedBuffer.mode.startsWith('sab-') && layer._sabInt32 && srcTY < SharedBuffer._sabHeight && srcTX < SharedBuffer._sabWidth) {
        const idx = layer._sabInt32[srcTY * layer._sabWidth + srcTX];
        tid = idx ? (SharedBuffer._sabTileIdMap[idx] || null) : null;
      } else {
        tid = SharedBuffer.getTileId(layer, srcTX, srcTY);
      }
      if (tid && !tileAnimations[tid]) {
        drawTileOnContext(cctx, tid, c * tileSize, r * tileSize, tileSize, tileSize);
        hasContent = true;
      }
    }
  }
  return hasContent ? chunkCanvas : null;
}

// Segmented enemies (Blocker, Hill Poker, Red Hot Poker) show as one composite:
// the head in the placed cell, and the body segments in the cells below it.
const SEGMENTED_ENEMY_BODY_TILES = {
  kenney16_blocker: 'blocker-body',
  kenney16_hill_poker: 'hill-body',
  kenney16_red_hot_poker: 'poker-body'
};
function getEntityCompositionParts(ent) {
  if (['decoration', 'obstacle'].includes(ent.type)) {
    const parts = ent.props?.kenneyPixelPlatformerParts;
    return Array.isArray(parts) && parts.length ? parts : null;
  }
  if (ent.type === 'enemy' && SEGMENTED_ENEMY_BODY_TILES[ent.subtype] && ent.tileId) {
    const body = ent.props?.segmentTileId || SEGMENTED_ENEMY_BODY_TILES[ent.subtype];
    const segments = Math.max(1, Math.min(4, Math.round(Number(ent.props?.segments) || 2)));
    const parts = [{ tileId: ent.tileId, x: 0, y: 0 }];
    for (let k = 1; k <= segments; k++) parts.push({ tileId: body, x: 0, y: k });
    return parts;
  }
  return null;
}

// Rocky Roads hazards draw at native size (tileSize / 16 per art pixel) and are placed the same
// way the game places them (export/templates/rocky-roads-hazards.js.tpl).
// Fireball spin in degrees, the angle of travel the runtime derives from each direction (rocky-roads-hazards.js.tpl).
const RR_FIREBALL_SPIN = { up: -90, down: 90, left: 180, right: 0 };
const RR_NATIVE_HAZARD_RE = /^rr_(fire|flame|lightning|saw|saw_b|saw_loop|saw_b_loop|quicksand|quicksand_b|sand_tornado_b|sand_tornado|tornado|tornado_2|tornado_b2|bird_[a-z]+|fireball_(up|down|left|right))$/;
const RR_CORNER_HAZARDS = new Set(['rr_quicksand', 'rr_quicksand_b']);
const RR_GROUND_HAZARDS = new Set(['rr_fire', 'rr_sand_tornado_b', 'rr_sand_tornado', 'rr_tornado', 'rr_tornado_2', 'rr_tornado_b2', 'rr_lightning']);
const RR_ALIGN_HAZARDS = new Set(['rr_saw', 'rr_saw_b', 'rr_saw_loop', 'rr_saw_b_loop']);
const RR_LOOP_SAW_HAZARDS = new Set(['rr_saw_loop', 'rr_saw_b_loop']);
function drawRockyRoadsHazard(targetCtx, tileId, subtype, px, py, tileSize, verticalAlign) {
  if (!tileId) return false;
  const scale = tileSize / 16;
  for (const sprite of sprites.values()) {
    const tile = findTileById(sprite.tiles, tileId);
    if (!tile || !sprite.bitmap) continue;
    try {
      const source = getIsolatedTile(sprite, tile);
      const w = Math.max(1, Number(tile.sw) || 16) * scale;
      const h = Math.max(1, Number(tile.sh) || 16) * scale;
      const corner = RR_CORNER_HAZARDS.has(subtype);
      const x = corner ? 0 : (tileSize - w) / 2;
      // Saws follow the Alignment setting; centre is the default, as in the runtime.
      const align = RR_ALIGN_HAZARDS.has(subtype) ? (verticalAlign === 'top' || verticalAlign === 'bottom' ? verticalAlign : 'center') : null;
      // Loop saws centre their blade on the anchor (cell middle, top or bottom edge), as in the game.
      const y = RR_LOOP_SAW_HAZARDS.has(subtype) ? (align === 'top' ? 0 : align === 'bottom' ? tileSize : tileSize / 2) - h / 2
        : corner || align === 'top' ? 0
        : align === 'bottom' ? tileSize - h
        : RR_GROUND_HAZARDS.has(subtype) ? tileSize - h : (tileSize - h) / 2;
      targetCtx.save();
      configureSampling(targetCtx);
      targetCtx.drawImage(source, 2, 2, tile.sw, tile.sh, px + x, py + y, w, h);
      targetCtx.restore();
      return true;
    } catch (e) {
      return false;
    }
  }
  return false;
}

// Rocky Roads lava block (RR45.1): the top row cuts the surface band from the animated frame, the rows below are the orange swatch.
// Same cells as drawRockyRoadsLava in renderer.js.tpl, at tileSize px per cell.
function findSpriteTileSource(tileId) {
  if (!tileId) return null;
  for (const sprite of sprites.values()) {
    const tile = findTileById(sprite.tiles, tileId);
    if (!tile || !sprite.bitmap) continue;
    try {
      return { source: getIsolatedTile(sprite, tile), tile };
    } catch (e) {
      return null;
    }
  }
  return null;
}
// Tile liquid blocks (k16_ and kpp_): the top row cycles its frames (4 fps), rows below use the centre tile. Same cells as drawKenneyLiquid in renderer.js.tpl.
const K16_LIQUID_EDITOR_TILES = {
  k16_lava: { top: ['lava-top'], bottom: 'lava-bottom' }, k16_lava_b: { top: ['lava-top-b'], bottom: 'lava-bottom-b' },
  k16_water: { top: ['water-top'], bottom: 'water-bottom' }, k16_water_b: { top: ['water-top-b'], bottom: 'water-bottom-b' },
  k16_oil: { top: ['oil-top'], bottom: 'oil-bottom' }, k16_slime: { top: ['slime-top'], bottom: 'slime-bottom' },
  kpp_water: { top: ['kenney-pixel-platformer-16:Water-Frame-1', 'kenney-pixel-platformer-16:Water-Frame-2'], bottom: 'kenney-pixel-platformer-16:Water-Center' },
  kpp_green_sludge: { top: ['kenney-pixel-platformer-16:Green-Sludge-Frame-1', 'kenney-pixel-platformer-16:Green-Sludge-Frame-2'], bottom: 'kenney-pixel-platformer-16:Green-Sludge-Center' },
  k11_water: { top: ['water_top'], bottom: 'water' }, k11_water_b: { top: ['water_top_low'], bottom: 'water' },
  k11_lava: { top: ['lava_top'], bottom: 'lava' }, k11_lava_b: { top: ['lava_top_low'], bottom: 'lava' }
};
function drawKenneyLiquidOnContext(targetCtx, ent, px, py, tileSize) {
  const tiles = K16_LIQUID_EDITOR_TILES[ent.subtype];
  if (!tiles) return false;
  const topTile = tiles.top[Math.floor(performance.now() / 250) % tiles.top.length];
  const cellCount = (value) => {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) ? Math.min(40, Math.max(1, n)) : 1;
  };
  const cols = cellCount(ent.props?.width), rows = cellCount(ent.props?.height);
  let drawn = false;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      drawn = drawTileOnContext(targetCtx, r === 0 ? topTile : tiles.bottom, px + c * tileSize, py + r * tileSize, tileSize) || drawn;
    }
  }
  return drawn;
}
function drawRockyRoadsLavaOnContext(targetCtx, ent, px, py, tileSize) {
  const cellCount = (value) => {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) ? Math.min(40, Math.max(1, n)) : 1;
  };
  const cols = cellCount(ent.props?.width), rows = cellCount(ent.props?.height);
  const frame = findSpriteTileSource(resolveAnimatedEntityTile(ent));
  const swatch = findSpriteTileSource('Rocky-Roads-BG-Swatch-Sunset-Orange');
  if (!frame || !swatch) return false;
  const gutter = 2; // getIsolatedTile pads each tile by 2 px
  const s = tileSize / 16;
  const bandW = 24 * s, bandH = 48 * s;
  const areaW = cols * tileSize, areaH = rows * tileSize;
  targetCtx.save();
  configureSampling(targetCtx);
  targetCtx.beginPath();
  targetCtx.rect(px, py, areaW, areaH);
  targetCtx.clip();
  for (let y = bandH; y < areaH; y += tileSize) {
    for (let x = 0; x < areaW; x += tileSize) targetCtx.drawImage(swatch.source, gutter, gutter, 16, 16, px + x, py + y, tileSize, tileSize);
  }
  for (let x = 0; x < areaW; x += bandW) targetCtx.drawImage(frame.source, gutter, gutter, 24, 48, px + x, py, bandW, bandH);
  targetCtx.restore();
  return true;
}

// Sand, mud and ice block (Phase 43): the frame's top 3 x 3 cells at tileSize px per tile, as the runtime draws them.
// Cell rules mirror pixelFrogSurfaceCells in export/templates/pixel-frog-surfaces.js.tpl.
function drawPixelFrogSurfaceOnContext(targetCtx, ent, px, py, tileSize) {
  const clamp = value => {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) ? Math.min(40, Math.max(1, n)) : 1;
  };
  const w = clamp(ent.props?.width), h = clamp(ent.props?.height);
  const pick = (i, n) => n === 1 ? 1 : i === 0 ? 0 : i === n - 1 ? 2 : 1;
  for (const sprite of sprites.values()) {
    const tile = findTileById(sprite.tiles, ent.tileId);
    if (!tile || !sprite.bitmap) continue;
    const source = getIsolatedTile(sprite, tile);
    const gutter = 2; // getIsolatedTile pads each tile by 2 px
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        targetCtx.drawImage(source, gutter + pick(x, w) * 16, gutter + pick(y, h) * 16, 16, 16, px + x * tileSize, py + y * tileSize, tileSize, tileSize);
      }
    }
    return true;
  }
  return false;
}

function drawTileOnContext(targetCtx, tileId, px, py, dw, dh, verticalAlign, pixelScale = 0) {
  if (!tileId) return false;
  const cellWidth = dw;
  const cellHeight = dh !== undefined ? dh : dw;

  for (const sprite of sprites.values()) {
    const tile = findTileById(sprite.tiles, tileId);
    if (tile && sprite.bitmap) {
      try {
        const source = getIsolatedTile(sprite, tile);
        const flags = tileFlags[tileId] || {};
        const fitsGridCell = cellWidth === cellHeight;
        const size = fitsGridCell ? cellWidth : Math.min(cellWidth, cellHeight);
        const sourceWidth = Math.max(1, Number(tile.sw) || size);
        const sourceHeight = Math.max(1, Number(tile.sh) || size);
        const rotation = ((Number(tile.rotation) || 0) % 360 + 360) % 360;
        const swapsDimensions = rotation === 90 || rotation === 270;
        const orientedWidth = swapsDimensions ? sourceHeight : sourceWidth;
        const orientedHeight = swapsDimensions ? sourceWidth : sourceHeight;
        // pixelScale > 0 draws at a fixed px-per-source-pixel size (decorations), not fitted to the cell
        const scale = pixelScale > 0 ? pixelScale : fitsGridCell ? size / Math.max(orientedWidth, orientedHeight) : 1;
        const drawWidth = fitsGridCell ? orientedWidth * scale : cellWidth;
        const drawHeight = fitsGridCell ? orientedHeight * scale : cellHeight;
        const dx = fitsGridCell ? (cellWidth - drawWidth) / 2 : 0;
        const alignment = verticalAlign || flags.verticalAlign || 'top';
        const dy = !fitsGridCell ? 0 : alignment === 'center' ? (cellHeight - drawHeight) / 2
          : alignment === 'bottom' ? cellHeight - drawHeight : 0;
        const unrotatedWidth = fitsGridCell
          ? (swapsDimensions ? drawHeight : drawWidth) : cellWidth;
        const unrotatedHeight = fitsGridCell
          ? (swapsDimensions ? drawWidth : drawHeight) : cellHeight;

        targetCtx.save();
        configureSampling(targetCtx);
        if (rotation) {
          targetCtx.translate(px + dx + drawWidth / 2, py + dy + drawHeight / 2);
          targetCtx.rotate((rotation * Math.PI) / 180);
          targetCtx.drawImage(source, 2, 2, tile.sw, tile.sh,
            -unrotatedWidth / 2, -unrotatedHeight / 2, unrotatedWidth, unrotatedHeight);
        } else if (tile.flipX) {
          targetCtx.translate(px + dx + drawWidth, py + dy);
          targetCtx.scale(-1, 1);
          targetCtx.drawImage(source, 2, 2, tile.sw, tile.sh, 0, 0, drawWidth, drawHeight);
        } else {
          targetCtx.drawImage(source, 2, 2, tile.sw, tile.sh,
            px + dx, py + dy, drawWidth, drawHeight);
        }
        return true;
      } catch (e) {
        // Bitmap might be detached or invalid
        return false;
      } finally {
        targetCtx.restore();
      }
    }
  }
  return false;
}

function getEntityVerticalAlign(entity) {
  const alignment = entity.props?.verticalAlign;
  if (alignment === 'top' || alignment === 'center' || alignment === 'bottom') return alignment;
  const subtype = String(entity.subtype || '').toLowerCase();
  return /platform|block|crate|brick/.test(subtype) ? 'top' : 'bottom';
}

function getSpriteTile(tileId) {
  for (const sprite of sprites.values()) {
    const tile = findTileById(sprite.tiles, tileId);
    if (tile) return tile;
  }
  return null;
}

function findHorizontalBackgroundTile(layer) {
  if (layer.solid !== false && !/background/i.test(layer.name || '')) return null;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const tileId = getTileId(layer, x, y);
      if (tileId && getSpriteTile(tileId)?.backgroundMode === 'horizontal') return tileId;
    }
  }
  return null;
}

function getIsolatedTile(sprite, tile) {
  const key = `${sprite.id}:${tile.id}`;
  const cached = isolatedTileCache.get(key);
  if (cached) return cached;

  const gutter = 2;
  const isolated = createCacheCanvas(tile.sw + gutter * 2, tile.sh + gutter * 2);
  const ictx = isolated.getContext('2d');
  ictx.imageSmoothingEnabled = false;
  ictx.drawImage(sprite.bitmap, tile.sx, tile.sy, tile.sw, tile.sh, gutter, gutter, tile.sw, tile.sh);
  ictx.drawImage(isolated, gutter, gutter, tile.sw, 1, gutter, 0, tile.sw, gutter);
  ictx.drawImage(isolated, gutter, gutter + tile.sh - 1, tile.sw, 1, gutter, gutter + tile.sh, tile.sw, gutter);
  ictx.drawImage(isolated, gutter, gutter, 1, tile.sh, 0, gutter, gutter, tile.sh);
  ictx.drawImage(isolated, gutter + tile.sw - 1, gutter, 1, tile.sh, gutter + tile.sw, gutter, gutter, tile.sh);
  isolatedTileCache.set(key, isolated);
  return isolated;
}

function configureSampling(targetCtx) {
  const filtered = config.rescaleMode === 'bicubic';
  targetCtx.imageSmoothingEnabled = filtered;
  if (filtered && 'imageSmoothingQuality' in targetCtx) {
    targetCtx.imageSmoothingQuality = 'high';
  }
}

function render() {
  if (renderPaused || contextLost || !canvas || !ctx || !map) return;
  try {
    if (cacheCanvasLost) {
      cacheCanvasLost = false;
      invalidateAllChunks();
      isolatedTileCache.clear();
    }
    // A reset context reverts to smoothing on; pixel-art sampling is set every frame.
    configureSampling(ctx);
    tickAnimations();

  const { width, height, tileSize, bgColor, layers, entities, narrativeNodes } = map;
  const { panX, panY, zoom } = viewport;

  ctx.fillStyle = bgColor || '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-Math.floor(panX), -Math.floor(panY));

  const vW = canvas.width / zoom;
  const vH = canvas.height / zoom;

  for (const layer of layers) {
    if (!layer.visible || layer.type !== 'tile') continue;
    // Parallax is disabled in the editor for precise tile placement (R108)
    const sx = 1; 
    const sy = 1;

    ctx.save();
    ctx.translate(panX * (1 - sx), panY * (1 - sy));
    
    const layerPanX = panX * sx;
    const layerPanY = panY * sy;
    const tilingX = !!(layer.infiniteTilingX || layer.infiniteTiling);
    const tilingY = !!(layer.infiniteTilingY || layer.infiniteTiling);
    const isBackgroundLayer = layer.solid === false || /background/i.test(layer.name || '');
    const contentBounds = isBackgroundLayer && (tilingX || tilingY)
      ? getLayerContentBounds(layer)
      : null;

    const startChunkX = Math.floor(layerPanX / (CHUNK_SIZE * tileSize));
    const endChunkX   = Math.floor((layerPanX + vW) / (CHUNK_SIZE * tileSize));
    const startChunkY = Math.floor(layerPanY / (CHUNK_SIZE * tileSize));
    const endChunkY   = Math.floor((layerPanY + vH) / (CHUNK_SIZE * tileSize));

    const startTileX = Math.floor(layerPanX / tileSize);
    const endTileX   = Math.floor((layerPanX + vW) / tileSize);
    const startTileY = Math.floor(layerPanY / tileSize);
    const endTileY   = Math.floor((layerPanY + vH) / tileSize);
    const horizontalBackgroundId = findHorizontalBackgroundTile(layer);

    if (horizontalBackgroundId) {
      const resolvedBackgroundId = resolveAnimatedTile(horizontalBackgroundId);
      const backgroundTile = getSpriteTile(resolvedBackgroundId);
      if (backgroundTile?.sw && backgroundTile?.sh) {
        const backgroundHeight = vH;
        const backgroundScale = backgroundHeight / backgroundTile.sh;
        const backgroundWidth = backgroundTile.sw * backgroundScale;
        const firstX = tilingX ? Math.floor(layerPanX / backgroundWidth) * backgroundWidth : 0;
        const firstY = tilingY ? Math.floor(layerPanY / backgroundHeight) * backgroundHeight : 0;
        const endX = tilingX ? layerPanX + vW : backgroundWidth;
        const endY = tilingY ? layerPanY + vH : backgroundHeight;
        for (let y = firstY; y < endY; y += backgroundHeight) {
          for (let x = firstX; x < endX; x += backgroundWidth) {
            drawTileOnContext(ctx, resolvedBackgroundId, x, y, backgroundWidth, backgroundHeight);
          }
        }
      }
      for (let ty = startTileY; ty <= endTileY; ty++) {
        for (let tx = startTileX; tx <= endTileX; tx++) {
          const srcTX = getLayerTileCoordinate(tx, tilingX, width,
            contentBounds?.x || 0, contentBounds?.width || width);
          const srcTY = getLayerTileCoordinate(ty, tilingY, height,
            contentBounds?.y || 0, contentBounds?.height || height);
          if (srcTX < 0 || srcTY < 0) continue;
          const tid = getTileId(layer, srcTX, srcTY);
          if (!tid || getSpriteTile(tid)?.backgroundMode === 'horizontal') continue;
          const resolvedId = resolveAnimatedTile(tid);
          drawTileOnContext(ctx, resolvedId, tx * tileSize, ty * tileSize, tileSize, tileSize);
        }
      }
    } else if (layer.scaleToGrid !== false && tilingX && tilingY && !contentBounds) {
      // R56.1/R56.2: Chunk-based rendering for tiling layers
      const totalChunksX = Math.ceil(width / CHUNK_SIZE);
      const totalChunksY = Math.ceil(height / CHUNK_SIZE);
      const visStartCX = Math.floor(startTileX / CHUNK_SIZE);
      const visEndCX   = Math.floor(endTileX / CHUNK_SIZE);
      const visStartCY = Math.floor(startTileY / CHUNK_SIZE);
      const visEndCY   = Math.floor(endTileY / CHUNK_SIZE);

      for (let cy = visStartCY; cy <= visEndCY; cy++) {
        for (let cx = visStartCX; cx <= visEndCX; cx++) {
          const srcCX = ((cx % totalChunksX) + totalChunksX) % totalChunksX;
          const srcCY = ((cy % totalChunksY) + totalChunksY) % totalChunksY;
          const key = `${layer.id}_tiled_${srcCX}_${srcCY}`;
          let chunk = chunkCache.get(key);
          if (chunk === undefined) {
            chunk = renderTiledChunk(layer, srcCX, srcCY, width, height, tileSize);
            chunkCache.set(key, chunk);
          }
          if (chunk) {
            ctx.drawImage(chunk, cx * CHUNK_SIZE * tileSize, cy * CHUNK_SIZE * tileSize);
          }
        }
      }
      // Draw animated tiles tile-by-tile (not cached in chunks)
      for (let ty = startTileY; ty <= endTileY; ty++) {
        for (let tx = startTileX; tx <= endTileX; tx++) {
          const srcTX = ((tx % width) + width) % width;
          const srcTY = ((ty % height) + height) % height;
          let tid;
          if (SharedBuffer.mode.startsWith('sab-') && layer._sabInt32 && srcTY < SharedBuffer._sabHeight && srcTX < SharedBuffer._sabWidth) {
            const idx = layer._sabInt32[srcTY * layer._sabWidth + srcTX];
            tid = idx ? (SharedBuffer._sabTileIdMap[idx] || null) : null;
          } else {
            tid = SharedBuffer.getTileId(layer, srcTX, srcTY);
          }
          if (tid && tileAnimations[tid]) {
            const resolvedId = resolveAnimatedTile(tid);
            drawTileOnContext(ctx, resolvedId, tx * tileSize, ty * tileSize, tileSize, tileSize);
          }
        }
      }
    } else {
      // Non-tiling or Non-scaled layers: tile-by-tile rendering
      for (let ty = startTileY; ty <= endTileY; ty++) {
        for (let tx = startTileX; tx <= endTileX; tx++) {
          const srcTX = getLayerTileCoordinate(tx, tilingX, width,
            contentBounds?.x || 0, contentBounds?.width || width);
          const srcTY = getLayerTileCoordinate(ty, tilingY, height,
            contentBounds?.y || 0, contentBounds?.height || height);
          if (srcTX < 0 || srcTY < 0) continue;
          
          let tid;
          if (SharedBuffer.mode.startsWith('sab-') && layer._sabInt32 && srcTY < SharedBuffer._sabHeight && srcTX < SharedBuffer._sabWidth) {
            const idx = layer._sabInt32[srcTY * layer._sabWidth + srcTX];
            tid = idx ? (SharedBuffer._sabTileIdMap[idx] || null) : null;
          } else {
            tid = SharedBuffer.getTileId(layer, srcTX, srcTY);
          }
          
          if (tid) {
            const resolvedId = resolveAnimatedTile(tid);
            if (layer.scaleToGrid === false) {
              // Find tile dimensions for 1:1 draw
              let dw = tileSize, dh = tileSize;
              for (const s of sprites.values()) {
                const t = findTileById(s.tiles, resolvedId);
                if (t) { dw = t.sw; dh = t.sh; break; }
              }
              drawTileOnContext(ctx, resolvedId, tx * tileSize, ty * tileSize, dw, dh);
            } else {
              drawTileOnContext(ctx, resolvedId, tx * tileSize, ty * tileSize, tileSize, tileSize);
            }
          }
        }
      }
    }
    ctx.restore();
  }

  // Entities & Masks rendering pass — respects layer order
  for (const layer of layers) {
    // Entities Pass
    if (layer.visible && (layer.type === 'entity' || layer.type === 'entities' || layer.type === 'decoration')) {
      const fallbackEntityLayer = layers.find(candidate =>
        (candidate.type === 'entity' || candidate.type === 'entities') && candidate.visible
      );
      const fallbackDecorationLayer = layers.find(candidate =>
        candidate.type === 'decoration' && candidate.visible
      );
      const layerEntities = (entities || []).filter(entity => {
        const assignedLayer = entity.layerId
          ? layers.find(candidate => candidate.id === entity.layerId)
          : null;
        if (entity.type === 'decoration') {
          if (assignedLayer && ['entity', 'entities', 'decoration'].includes(assignedLayer.type)) {
            return assignedLayer.visible && assignedLayer.id === layer.id;
          }
          return layer.id === fallbackDecorationLayer?.id ||
            (!fallbackDecorationLayer && layer.id === fallbackEntityLayer?.id);
        }
        if (entity.layerId) return entity.layerId === layer.id;
        return layer.id === fallbackEntityLayer?.id;
      });
      const sortedEntities = [...layerEntities].sort((a, b) => {
        // R95: Secondary sort by unique ID for entities at the same Y
        const dy = a.y - b.y;
        return dy !== 0 ? dy : (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
      });
      for (const ent of sortedEntities) {
        const px = ent.x * tileSize, py = ent.y * tileSize;
        const isSelected = selectedObject && selectedObject.id === ent.id;
        const entityVerticalAlign = getEntityVerticalAlign(ent);

        if (ent.type === 'particle') {
          const pColors = { fire: '#ff4400', smoke: '#888888', sparkle: '#ffff00', custom: '#00aaff' };
          const pColor = pColors[ent.subtype] || pColors.custom;
          ctx.fillStyle = pColor + '66';
          ctx.fillRect(px, py, tileSize, tileSize);
          for (let i = 0; i < 5; i++) {
            const dx = tileSize * 0.2 + Math.sin(Date.now() / 200 + i * 1.3) * tileSize * 0.25;
            const dy = tileSize * (0.3 + (i / 5) * 0.5);
            ctx.globalAlpha = 0.4 + Math.sin(Date.now() / 300 + i) * 0.3;
            ctx.beginPath();
            ctx.arc(px + dx, py + dy, tileSize * 0.08, 0, Math.PI * 2);
            ctx.fillStyle = pColor;
            ctx.fill();
          }
          ctx.globalAlpha = 1.0;
          if (isSelected) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2/zoom;
            ctx.strokeRect(px, py, tileSize, tileSize);
          }
          continue;
        }

        if (ent.type === 'logic' && ent.subtype === 'water') continue;

        // RR65.7 / RR65.9: artRotation turns item, obstacle, goal and decoration art about its cell centre; hurt boxes never read it.
        const artTurn = ['item', 'obstacle', 'goalpost', 'decoration'].includes(ent.type) ? (Number(ent.artRotation) || 0) : 0;
        if (artTurn) {
          ctx.save();
          const acx = px + tileSize / 2, acy = py + tileSize / 2;
          ctx.translate(acx, acy);
          ctx.rotate(artTurn * Math.PI / 180);
          ctx.translate(-acx, -acy);
        }
        let tileDrawn = false;
        const composition = getEntityCompositionParts(ent);
        if (composition && composition.length) {
          let drewPart = false;
          for (const part of composition) {
            const partX = px + (Number(part.x) || 0) * tileSize;
            const partY = py + (Number(part.y) || 0) * tileSize;
            if (ent.props?.kenneyPixelPlatformerFlipY === true) {
              ctx.save();
              ctx.translate(partX, partY + tileSize);
              ctx.scale(1, -1);
              drewPart = drawTileOnContext(ctx, part.tileId, 0, 0, tileSize) || drewPart;
              ctx.restore();
            } else {
              drewPart = drawTileOnContext(ctx, part.tileId, partX, partY, tileSize) || drewPart;
            }
          }
          tileDrawn = drewPart;
        }
        // Kenney 16x16 doors carry their own bottom sprite; only generic door sprites are hard-coded below
        const usesKenneyDoorArt = Boolean(ent.tileId) && !ent.tileId.startsWith('door_');
        if (!tileDrawn && ent.type === 'goalpost') {
          if (ent.props?.kenney16FlagColor) {
            const color = ent.props.kenney16FlagColor;
            drawTileOnContext(ctx, color + '-pole-base', px, py, tileSize);
            drawTileOnContext(ctx, color + '-pole-mid', px, py - tileSize, tileSize);
            drawTileOnContext(ctx, color + '-pole-top', px, py - tileSize * 2, tileSize);
            drawTileOnContext(ctx, ent.tileId, px + tileSize / 2, py, tileSize, undefined, entityVerticalAlign);
            tileDrawn = true;
          } else if (ent.props?.kenney16DoorTopTileId) {
            drawTileOnContext(ctx, ent.props.kenney16DoorTopTileId, px, py - tileSize, tileSize);
          } else if (ent.subtype === 'bonus_door' && !usesKenneyDoorArt) {
            drawTileOnContext(ctx, 'door_open', px, py, tileSize);
            drawTileOnContext(ctx, 'door_open_top', px, py - tileSize, tileSize);
            tileDrawn = true;
          } else if (ent.subtype === 'locked_door' && !usesKenneyDoorArt) {
            drawTileOnContext(ctx, 'door_closed', px, py, tileSize);
            drawTileOnContext(ctx, 'door_closed_top', px, py - tileSize, tileSize);
            tileDrawn = true;
          }
        }

        if ((ent.subtype === 'stomper_spikes' || ent.subtype?.startsWith('stomper_spikes_')) && ent.tileId) {
          const direction = ent.subtype.startsWith('stomper_spikes_')
            ? ent.subtype.slice('stomper_spikes_'.length)
            : (ent.props?.spikeDirection || 'up');
          const rotation = direction === 'down' ? Math.PI
            : direction === 'left' ? -Math.PI / 2
              : direction === 'right' ? Math.PI / 2 : 0;
          ctx.save();
          ctx.translate(px + tileSize / 2, py + tileSize / 2);
          ctx.rotate(rotation);
          drawTileOnContext(ctx, ent.tileId, -tileSize / 2, -tileSize / 2, tileSize, undefined, entityVerticalAlign);
          ctx.restore();
          tileDrawn = true;
        }

        if ((ent.subtype === 'stomper_spike_block' || ent.subtype?.startsWith('stomper_spike_block_')) && ent.tileId) {
          drawTileOnContext(ctx, ent.tileId, px, py, tileSize, undefined, entityVerticalAlign);
          const direction = ent.subtype.startsWith('stomper_spike_block_')
            ? ent.subtype.slice('stomper_spike_block_'.length)
            : (ent.props?.direction || 'up');
          const spikeX = direction === 'left' ? px - tileSize : (direction === 'right' ? px + tileSize : px);
          const spikeY = direction === 'up' ? py - tileSize : (direction === 'down' ? py + tileSize : py);
          const rotation = direction === 'down' ? Math.PI
            : direction === 'left' ? -Math.PI / 2
              : direction === 'right' ? Math.PI / 2 : 0;
          ctx.save();
          ctx.translate(spikeX + tileSize / 2, spikeY + tileSize / 2);
          ctx.rotate(rotation);
          drawTileOnContext(ctx, ent.props?.kenneyPixelPlatformerSpikeTileId || 'Stomper_Terrain_spikes_out', -tileSize / 2, -tileSize / 2, tileSize);
          ctx.restore();
          tileDrawn = true;
        }

        // Switch blocks: dashed outline always in editor (solid sprite only at runtime)
        if (!tileDrawn && ent.subtype && ent.subtype.startsWith('switch_block_')) {
          strokeSwitchOutline(ctx, ent.subtype, px, py, tileSize, true);
          tileDrawn = true;
        }

        const kenneyIdle = getKenneyPlayerIdlePreview(ent);
        if (!tileDrawn && kenneyIdle && ent.tileId) {
          // Flip the whole two-part player together, not just its lower sprite.
          ctx.save();
          ctx.translate(px + (kenneyIdle.facing < 0 ? tileSize : 0), py);
          if (kenneyIdle.facing < 0) ctx.scale(-1, 1);
          tileDrawn = drawTileOnContext(ctx, kenneyIdle.tileId, 0, 0, tileSize, undefined, entityVerticalAlign);
          if (ent.props?.kenney16PlayerTopTileId) {
            drawTileOnContext(ctx, ent.props.kenney16PlayerTopTileId, 0, -tileSize, tileSize);
          }
          ctx.restore();
        }

        if (!tileDrawn && ent.tileId && /^rr_spikes(_b)?(_(up|down|left|right))?$/.test(ent.subtype || '')) {
          // Same art and placement as the runtime spike branch (renderer.js.tpl): shared scale, turned about the cell centre.
          const dir = (/_(up|down|left|right)$/.exec(ent.subtype) || [])[1] || 'up';
          const rot = { down: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }[dir] || 0;
          ctx.save();
          ctx.translate(px + tileSize / 2, py + tileSize / 2);
          ctx.rotate(rot);
          drawTileOnContext(ctx, ent.tileId, -tileSize, -tileSize * 0.75, tileSize * 2, tileSize * 1.25);
          ctx.restore();
          tileDrawn = true;
        }
        if (!tileDrawn && ent.tileId && ent.type === 'obstacle' && RR_NATIVE_HAZARD_RE.test(ent.subtype || '')) {
          // Fireballs turn about the cell centre by their direction, as the runtime sets rotation from it (rocky-roads-hazards.js.tpl).
          const spin = ent.subtype.startsWith('rr_fireball_') ? (RR_FIREBALL_SPIN[ent.subtype.slice('rr_fireball_'.length)] || 0) : 0;
          if (spin) {
            ctx.save();
            const cx = px + tileSize / 2, cy = py + tileSize / 2;
            ctx.translate(cx, cy);
            ctx.rotate(spin * Math.PI / 180);
            ctx.translate(-cx, -cy);
          }
          tileDrawn = drawRockyRoadsHazard(ctx, resolveAnimatedEntityTile(ent), ent.subtype, px, py, tileSize, ent.props?.verticalAlign);
          if (spin) ctx.restore();
        }
        if (!tileDrawn && ent.tileId && (ent.subtype?.startsWith('k16_') || (ent.subtype === 'kpp_water' || ent.subtype === 'kpp_green_sludge') || ent.subtype?.startsWith('k11_'))) {
          tileDrawn = drawKenneyLiquidOnContext(ctx, ent, px, py, tileSize);
        }
        if (!tileDrawn && ent.tileId && ent.subtype?.startsWith('rr_lava')) {
          tileDrawn = drawRockyRoadsLavaOnContext(ctx, ent, px, py, tileSize);
        }
        if (!tileDrawn && ent.tileId && (ent.subtype === 'pf_platform_oscillate' || ent.subtype === 'pf_platform_falling')) {
          // Match the runtime (pixelFrogPlatformSize in pixel-frog-platforms.js.tpl): two cells wide, sitting on the
          // bottom of its cell, stretched to its 32px-wide sprite at tileSize / 16 px per source pixel. Moving
          // platforms are lifted 2 scaled px, as in the renderer.
          const pfHeight = tileSize * (ent.subtype === 'pf_platform_falling' ? 10 : 8) / 16;
          const pfLift = ent.subtype === 'pf_platform_oscillate' ? 2 * (tileSize / 32) : 0;
          tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), px, py + tileSize - pfHeight - pfLift, tileSize * 2, pfHeight);
        }
        if (!tileDrawn && ent.tileId && (ent.subtype === 'pf_sand' || ent.subtype === 'pf_mud' || ent.subtype === 'pf_ice')) {
          drawPixelFrogSurfaceOnContext(ctx, ent, px, py, tileSize);
        } else if (!tileDrawn && ent.tileId && ent.subtype?.startsWith('pf_fire')) {
          // Match the runtime's fire art (pixelFrogFireArt and pixelFrogTrapPlacement in pixel-frog-traps.js.tpl). The base
          // is 0.9 × 1.45 tiles, or 1.45 × 0.9 when sideways. Up and down bases are centred across the cell and sit on the
          // bottom or hang from the top. Sideways bases are flush with the cell edge away from their flame (left on the right
          // edge, right on the left edge) and sit on the bottom edge. The 1 × 2 tile art is centred on the flame and turned to face its side.
          const fireSide = { pf_fire: 'up', pf_fire_right: 'right', pf_fire_down: 'down', pf_fire_left: 'left' }[ent.subtype];
          const sideways = fireSide === 'left' || fireSide === 'right';
          const bw = sideways ? 1.45 : 0.9, bh = sideways ? 0.9 : 1.45;
          const bx = fireSide === 'right' ? 0 : fireSide === 'left' ? 1 - bw : (1 - bw) / 2, by = fireSide === 'down' ? 0 : 1 - bh;
          const rw = sideways ? 2 : 1, rh = sideways ? 1 : 2;
          const rx = fireSide === 'right' ? 0 : fireSide === 'left' ? bw - 2 : (bw - 1) / 2;
          const ry = sideways ? bh - 1 : (fireSide === 'down' ? 0 : bh - 2);
          const fcx = bx + rx + rw / 2, fcy = by + ry + rh / 2;
          const angle = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[fireSide];
          ctx.save();
          ctx.translate(px + fcx * tileSize, py + fcy * tileSize);
          ctx.rotate(angle);
          tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), -tileSize / 2, -tileSize, tileSize, 2 * tileSize);
          ctx.restore();
        }
        if (!tileDrawn && ent.tileId && ent.subtype?.startsWith('pf_box_')) {
          // Boxes draw 1.55 × 1.35 tiles (upstream render.js), centred across the cell and sitting on its bottom edge.
          tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), px - 0.275 * tileSize, py - 0.35 * tileSize, 1.55 * tileSize, 1.35 * tileSize);
        }
        if (!tileDrawn && ent.tileId && ent.subtype === 'pf_spiked_ball') {
          // Spiked ball at rest, as the runtime places it (createPixelFrogSpikedBall): the chain is anchored at the
          // cell centre and the ball hangs ropeTiles below it. Links sit every 0.5 tiles (pixel-frog-traps.js.tpl).
          const rope = Math.max(0, Number(ent.props?.ropeTiles) || 3);
          const ax = px + tileSize / 2, ay = py + tileSize / 2;
          const chainId = 'pixel-frog-pixel-adventure-traps:pfpa:traps-spiked-ball-chain:frame-01';
          for (let i = 0; i < Math.ceil(rope / 0.5); i++) {
            const d = Math.min((i + 0.5) * 0.5, rope) * tileSize;
            drawTileOnContext(ctx, chainId, ax - tileSize / 4, ay + d - tileSize / 4, tileSize / 2, tileSize / 2);
          }
          const bs = 1.75 * tileSize;
          tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), ax - bs / 2, ay + rope * tileSize - bs / 2, bs, bs);
        }
        if (!tileDrawn && ent.tileId && ent.subtype === 'pf_save_point') {
          // Pixel Frog save point: 64x64 flag art at 4x4 tiles, centred on the cell and bottom-aligned (pixelFrogSavePointDrawRect).
          const s = 4 * tileSize;
          tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), px + tileSize / 2 - s / 2, py + tileSize - s, s, s);
        }
        if (!tileDrawn && ent.tileId && ent.subtype === 'pf_trophy') {
          // Pixel Frog trophy: a 2.125 x 2.75 tile solid body, bottom-aligned in its cell. Art is 4x4 tiles centred on that body (pixelFrogTrophyDrawRect).
          const s = 4 * tileSize;
          const bodyLeft = px, bodyTop = py + tileSize - 2.75 * tileSize;
          tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), bodyLeft + (2.125 * tileSize - s) / 2, bodyTop + 2.75 * tileSize - s, s, s);
        }
        if (!tileDrawn && ent.tileId && ent.subtype?.startsWith('pf_saw_')) {
          // Saw blade at rest on its placed cell, 2.375 tiles (PF_SAW.drawTiles in pixel-frog-saws.js.tpl).
          const bs = (38 / 16) * tileSize;
          const sawAlign = ent.props?.verticalAlign;
          const sawY = sawAlign === 'top' ? py : sawAlign === 'bottom' ? py + tileSize : py + tileSize / 2;
          tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), px + (tileSize - bs) / 2, sawY - bs / 2, bs, bs);
        }
        if (!tileDrawn && ent.tileId && (ent.subtype === 'pf_spike_head' || ent.subtype === 'pf_rock_head')) {
          // Heads draw 2.625 tiles and the spiked ball 1.75, centred on the cell (pixelFrogDrawRect in the runtime).
          const s = (ent.subtype === 'pf_spiked_ball' ? 1.75 : 2.625) * tileSize;
          tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), px + (tileSize - s) / 2, py + (tileSize - s) / 2, s, s);
        }
        if (!tileDrawn && ent.tileId && ent.subtype?.startsWith('pf_fruit_')) {
          // Fruit draws 1.5 tiles (upstream render.js drawFruit), centred on its cell.
          const fs = 1.5 * tileSize;
          tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), px + (tileSize - fs) / 2, py + (tileSize - fs) / 2, fs, fs);
        }
        // Arrow variants: sprite rotation matching PF_ARROW_ANGLE in pixel-frog-traps.js.tpl (up art is the base).
        const pfArrowAngle = { pf_arrow: 0, pf_arrow_right: Math.PI / 2, pf_arrow_down: Math.PI, pf_arrow_left: -Math.PI / 2 }[ent.subtype];
        if (!tileDrawn && ent.tileId && (ent.subtype === 'pf_trampoline' || ent.subtype === 'pf_fan' || pfArrowAngle !== undefined)) {
          // Match the runtime (pixelFrogTrapDrawRect in pixel-frog-traps.js.tpl). The runtime box sits on the cell's
          // bottom edge: trampoline art (1.75 tiles) sits on that edge, arrow art (1.125) is centred on its 0.9-tile box.
          const trapArt = ent.subtype === 'pf_trampoline' ? { x: -0.1, y: -0.75, s: 1.75 }
            : pfArrowAngle !== undefined ? { x: -0.1125, y: -0.0125, s: 1.125 }
              : { x: 0, y: 0.5, w: 1.5, h: 0.5 };
          const tw = trapArt.w ?? trapArt.s, th = trapArt.h ?? trapArt.s;
          if (pfArrowAngle !== undefined) {
            // Rotate about the art's centre (0.45, 0.55) tiles, the runtime's arrow centre.
            const cx = px + (trapArt.x + trapArt.s / 2) * tileSize, cy = py + (trapArt.y + trapArt.s / 2) * tileSize;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(pfArrowAngle);
            tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), -tw * tileSize / 2, -th * tileSize / 2, tw * tileSize, th * tileSize);
            ctx.restore();
          } else {
            tileDrawn = drawTileOnContext(ctx, resolveAnimatedEntityTile(ent), px + trapArt.x * tileSize, py + trapArt.y * tileSize, tw * tileSize, th * tileSize);
          }
        }
        if (!tileDrawn && ent.tileId) {
          const renderTileId = resolveAnimatedEntityTile(ent);
          // Decorations keep the native pixel scale of their sprite: one 16px source pixel = tileSize / 16 px
          const nativePixelScale = (ent.type === 'decoration' || (ent.type === 'npc' && ent.props?.movement !== undefined)) ? tileSize / 16 : 0;
          const isStomperEnemy = ent.subtype === 'stomper_walker' || ent.subtype === 'stomper_flyer';
          const isStomperSpitter = ent.subtype?.startsWith('stomper_shooting_block');
          const spitterDirection = isStomperSpitter
            ? (ent.subtype.slice('stomper_shooting_block_'.length) || ent.props?.direction || 'left')
            : null;
          const shouldFlip = isStomperSpitter
            ? spitterDirection === 'left' || Number(spitterDirection) < 0
            : isStomperEnemy
              ? (ent.direction ?? ent.props?.direction ?? -1) < 0
              : (ent.props?.direction === 1 || ent.direction === 1);
          const isWallWalker = ent.subtype === 'slime_wall' || ent.subtype === 'snail_wall';
          const isCeilingWalker = ent.subtype === 'slime_ceiling' || ent.subtype === 'snail_ceiling';
          const rotation = Number(ent.rotation) || (isStomperSpitter
            ? (spitterDirection === 'up' ? -90 : (spitterDirection === 'down' ? 90 : 0))
            : (isCeilingWalker ? 180 : (isWallWalker ? 90 : 0)));
          if (isWallWalker || isCeilingWalker || rotation) {
            ctx.save();
            ctx.translate(px + tileSize / 2, py + tileSize / 2);
            ctx.rotate(rotation * Math.PI / 180);
            const movingDirection = ent.direction < 0 ? -1 : (ent.props?.direction < 0 ? -1 : 1);
            const shouldFlip = isStomperSpitter
              ? spitterDirection === 'left' || Number(spitterDirection) < 0
              : isCeilingWalker
                ? movingDirection < 0
                : (isWallWalker
                  ? (rotation === 90 ? movingDirection > 0 : movingDirection < 0)
                  : ent.direction === 1);
            if (shouldFlip) ctx.scale(-1, 1);
            tileDrawn = drawTileOnContext(ctx, renderTileId, -tileSize / 2, -tileSize / 2, tileSize, undefined, entityVerticalAlign, nativePixelScale);
            ctx.restore();
          } else if (shouldFlip) {
            ctx.save();
            ctx.translate(px + tileSize, py);
            ctx.scale(-1, 1);
            tileDrawn = drawTileOnContext(ctx, renderTileId, 0, 0, tileSize, undefined, entityVerticalAlign, nativePixelScale);
            ctx.restore();
          } else {
            tileDrawn = drawTileOnContext(ctx, renderTileId, px, py, tileSize, undefined, entityVerticalAlign, nativePixelScale);
          }
        }
        if (!kenneyIdle && ent.subtype?.startsWith('player_kenney16_') && ent.props?.kenney16PlayerTopTileId && tileDrawn) {
          drawTileOnContext(ctx, ent.props.kenney16PlayerTopTileId, px, py - tileSize, tileSize);
        }
        if (artTurn) ctx.restore();
        if (!tileDrawn) {
          const colors = { spawnpoint: '#00aaff', enemy: '#ff4444', item: '#ffcc00', obstacle: '#ff8800', npc: '#33cc66', goalpost: '#aa44ff' };
          ctx.fillStyle = (colors[ent.type] || '#888') + '88';
          ctx.fillRect(px + 1, py + 1, tileSize - 2, tileSize - 2);
          ctx.fillStyle = '#fff';
          ctx.font = `${Math.max(8, tileSize * 0.3)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(ent.type.charAt(0).toUpperCase(), px + tileSize/2, py + tileSize/2 + 4);
        }
        if (isSelected) {
          const selectedParts = getEntityCompositionParts(ent) || [];
          const minPartX = Math.min(0, ...selectedParts.map(part => Number(part.x) || 0));
          const minPartY = Math.min(ent.props?.kenney16PlayerTopTileId ? -1 : 0, ...selectedParts.map(part => Number(part.y) || 0));
          const maxPartX = Math.max(0, ...selectedParts.map(part => Number(part.x) || 0));
          const maxPartY = Math.max(0, ...selectedParts.map(part => Number(part.y) || 0));
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2/zoom;
          ctx.strokeRect(
            px + minPartX * tileSize, py + minPartY * tileSize,
            tileSize * (maxPartX - minPartX + 1), tileSize * (maxPartY - minPartY + 1)
          );
        }
      }
      
      // 1. Entities Pass
      for (const ent of sortedEntities) {
        const px = ent.x * tileSize, py = ent.y * tileSize;
        const isSelected = selectedObject && selectedObject.id === ent.id;
        const entityVerticalAlign = getEntityVerticalAlign(ent);

        if (ent.type === 'logic') {
          const isSwitchBlock = ent.subtype && SWITCH_OUTLINE_COLORS[ent.subtype];
          if (ent.subtype === 'water') {
            drawWaterMarker(ctx, px, py, tileSize);
          } else if (isSwitchBlock) {
            if (ent.tileId && drawTileOnContext(ctx, ent.tileId, px, py, tileSize, undefined, entityVerticalAlign)) {
            } else {
              strokeSwitchOutline(ctx, ent.subtype, px, py, tileSize, true);
            }
          } else {
            const colors = { enemy_spawner: '#ff4444', npc_spawner: '#ffaa33', enemy_wrap_h: '#00ffaa', enemy_wrap_v: '#00ffaa', player_wrap_h: '#00aaff', player_wrap_v: '#00aaff' };
            ctx.strokeStyle = colors[ent.subtype] || '#fff';
            ctx.setLineDash([2, 2]);
            ctx.strokeRect(px + 4, py + 4, tileSize - 8, tileSize - 8);
            ctx.setLineDash([]);
            ctx.fillStyle = ctx.strokeStyle;
            ctx.font = `bold ${Math.floor(tileSize * 0.4)}px sans-serif`;
            ctx.textAlign = 'center';
            const symbol = ent.subtype.includes('spawner') ? 'S' : (ent.subtype.includes('_h') ? 'H' : 'V');
            ctx.fillText(symbol, px + tileSize / 2, py + tileSize / 2 + 5);
          }
          
          if (isSelected) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2/zoom;
            ctx.strokeRect(px, py, tileSize, tileSize);
          }
          continue;
        }
        
        // Standard entity rendering is handled in the loop above this one in the actual file.
        // This specific block was duplicate/broken. Logic entities have been handled.
      }

      // 2. Narrative Pass
      for (const node of (narrativeNodes || [])) {
        const cx = node.x * tileSize + tileSize / 2;
        const cy = node.y * tileSize + tileSize / 2;
        const isSelected = selectedObject && selectedObject.id === node.id;
        const colors = { dialogue: '#ffaa00', logic: '#00aaff', action: '#ff4444', timer: '#44ff44' };
        
        ctx.fillStyle = (colors[node.type] || '#ffaa00') + 'cc';
        ctx.beginPath();
        ctx.arc(cx, cy, tileSize / 4, 0, Math.PI * 2);
        ctx.fill();
        
        if (isSelected) {
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2 / zoom;
          ctx.stroke();
        }
      }
      continue;
    }

    // R30.1: Render mask layers with destination-in composite (lighting/fog effects)
    if (!layer.visible || layer.type !== 'mask') continue;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    const startTileX = Math.floor(panX / tileSize);
    const endTileX   = Math.floor((panX + vW) / tileSize);
    const startTileY = Math.floor(panY / tileSize);
    const endTileY   = Math.floor((panY + vH) / tileSize);
    // Parallax disabled in editor for masks as well
    const sx = 1;
    const sy = 1;
    ctx.translate(panX * (1 - sx), panY * (1 - sy));
    for (let ty = startTileY; ty <= endTileY; ty++) {
      for (let tx = startTileX; tx <= endTileX; tx++) {
        let srcTX = tx, srcTY = ty;
        if (tx < 0 || tx >= width) continue;
        if (ty < 0 || ty >= height) continue;
        const tid = getTileId(layer, srcTX, srcTY);
        if (tid) {
          const resolvedId = resolveAnimatedTile(tid);
          drawTileOnContext(ctx, resolvedId, tx * tileSize, ty * tileSize, tileSize);
        }
      }
    }
    ctx.restore();
  }


  // Overlays
  if (config.showGrid) {
    ctx.strokeStyle = 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 1/zoom;
    for (let x = 0; x <= width; x++) {
      ctx.beginPath(); ctx.moveTo(x*tileSize, 0); ctx.lineTo(x*tileSize, height*tileSize); ctx.stroke();
    }
    for (let y = 0; y <= height; y++) {
      ctx.beginPath(); ctx.moveTo(0, y*tileSize); ctx.lineTo(width*tileSize, y*tileSize); ctx.stroke();
    }
  }

  if (selection) {
    ctx.strokeStyle = '#00aaff';
    ctx.lineWidth = 2/zoom;
    ctx.strokeRect(
      Math.min(selection.x1, selection.x2) * tileSize, 
      Math.min(selection.y1, selection.y2) * tileSize,
      (Math.abs(selection.x2 - selection.x1) + 1) * tileSize,
      (Math.abs(selection.y2 - selection.y1) + 1) * tileSize
    );
  }

  // Contents overlay: what each block or crate releases when hit.
  if (config.showContents && contentBadges.length) {
    ctx.save();
    ctx.font = `bold ${11 / zoom}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const badge of contentBadges) {
      const cx = badge.x * tileSize + tileSize / 2;
      const by = badge.y * tileSize - 2 / zoom;
      const w = ctx.measureText(badge.label).width + 8 / zoom;
      const h = 13 / zoom;
      ctx.globalAlpha = badge.dim ? 0.55 : 0.92;
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(cx - w / 2, by - h, w, h);
      ctx.fillStyle = badge.dim ? '#c8d3e0' : '#ffd24a';
      ctx.fillText(badge.label, cx, by - 1 / zoom);
    }
    ctx.restore();
  }

  // R10.1: Collision Overlay rendering
  if (config.showCollision) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    const startTileX = Math.floor(panX / tileSize);
    const endTileX   = Math.floor((panX + vW) / tileSize);
    const startTileY = Math.floor(panY / tileSize);
    const endTileY   = Math.floor((panY + vH) / tileSize);

    for (let ty = startTileY; ty <= endTileY; ty++) {
      for (let tx = startTileX; tx <= endTileX; tx++) {
        if (tx < 0 || tx >= width || ty < 0 || ty >= height) continue;
        
        // Collision is global per tile ID; find top tile ID at this coordinate
        let tid = null;
        for (let i = layers.length - 1; i >= 0; i--) {
          const l = layers[i];
          // FIX: Respect layer.solid flag in collision overlay
          if (l.visible && l.type === 'tile' && l.solid !== false) {
            tid = getTileId(l, tx, ty);
            if (tid) break;
          }
        }

        if (tid) {
          const flags = tileFlags[tid] || {};
          // Default to solid if not explicitly disabled and not climbable
          const isActuallySolid = (flags.solid !== false && !flags.climbable) || flags.shape;
          
          if (isActuallySolid || flags.deadly || flags.passThrough || flags.climbable) {
            const px = tx * tileSize, py = ty * tileSize;
            const shape = flags.shape || 'box';
            
            if (flags.deadly) ctx.fillStyle = '#ff3300';
            else if (flags.climbable) ctx.fillStyle = '#00aaff';
            else if (flags.passThrough) ctx.fillStyle = '#ffff00';
            else ctx.fillStyle = '#00ff44';
            
            if (shape === 'box') {
              ctx.fillRect(px, py, tileSize, tileSize);
            } else if (shape === 'slope_up') {
              ctx.beginPath(); ctx.moveTo(px, py + tileSize); ctx.lineTo(px + tileSize, py); ctx.lineTo(px + tileSize, py + tileSize); ctx.closePath(); ctx.fill();
            } else if (shape === 'slope_down') {
              ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + tileSize, py + tileSize); ctx.lineTo(px, py + tileSize); ctx.closePath(); ctx.fill();
            } else if (shape === 'slope_up_ceil') {
              ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + tileSize, py); ctx.lineTo(px, py + tileSize); ctx.closePath(); ctx.fill();
            } else if (shape === 'slope_down_ceil') {
              ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + tileSize, py); ctx.lineTo(px + tileSize, py + tileSize); ctx.closePath(); ctx.fill();
            } else if (shape === 'half_box_horizontal_top') {
              ctx.fillRect(px, py, tileSize, tileSize / 2);
            } else if (shape === 'half_box_horizontal_bottom') {
              ctx.fillRect(px, py + tileSize / 2, tileSize, tileSize / 2);
            } else if (shape === 'half_box_vertical_left') {
              ctx.fillRect(px, py, tileSize / 2, tileSize);
            } else if (shape === 'half_box_vertical_right') {
              ctx.fillRect(px + tileSize / 2, py, tileSize / 2, tileSize);
            } else if (shape === 'circle') {
              ctx.beginPath(); ctx.arc(px + tileSize/2, py + tileSize/2, tileSize/2, 0, Math.PI*2); ctx.fill();
            }
          }
        }
      }
    }
    ctx.restore();
  }

  if (pasteGhostPos && clipboard) {
    ctx.globalAlpha = 0.5;
    const { tx, ty } = pasteGhostPos;
    for (const t of clipboard.tiles) {
      if (t.tileId) drawTileOnContext(ctx, t.tileId, (tx + t.dx) * tileSize, (ty + t.dy) * tileSize, tileSize);
    }
    ctx.globalAlpha = 1.0;
  }

    ctx.restore();
  } catch (err) {
    console.error('[Worker Render Error]:', err);
    // Attempt to recover by stopping the current frame, but let the loop continue
    ctx.restore();
  }
}

// R74.3: Static scene detection for battery-saving RAF throttle
let _isStatic = false;
let _staticResumeTimer = null;
const STATIC_FPS_INTERVAL = 1000 / 10; // 10fps for static scenes
let _activityScore = 0;

// E3: Use recent editor activity to keep the worker responsive after
// viewport movement, selection changes, sprite swaps, and tile edits. The
// score decays instead of relying on a single coarse inactivity timeout.
function noteActivity(weight = 1) {
  _activityScore = Math.min(10, _activityScore + weight);
  _isStatic = false;
  clearTimeout(_staticResumeTimer);
  _staticResumeTimer = setTimeout(() => {
    _activityScore *= 0.25;
    _isStatic = !_hasAnimations && !_hasEntityAnimations &&
      (!map?.entities || map.entities.length === 0) &&
      _activityScore < 0.1;
  }, 1200);
}

function startLoop() {
  const schedulePausedLoop = (loop) => {
    setTimeout(() => requestAnimationFrame(loop), 250);
  };

  // E1b/E1c: SAB sync paths — wait for main thread signal before rendering
  if (SharedBuffer.mode === 'sab-sync') {
    const syncLoop = () => {
      if (renderPaused) return schedulePausedLoop(syncLoop);
      SharedBuffer.waitForUpdate();
      if (renderPaused) return schedulePausedLoop(syncLoop);
      render();
      requestAnimationFrame(syncLoop);
    };
    requestAnimationFrame(syncLoop);
    return;
  }

  if (SharedBuffer.mode === 'sab-async') {
    const asyncLoop = () => {
      if (renderPaused) return schedulePausedLoop(asyncLoop);
      SharedBuffer.waitForUpdate().then(() => {
        if (renderPaused) return schedulePausedLoop(asyncLoop);
        render();
        requestAnimationFrame(asyncLoop);
      });
    };
    requestAnimationFrame(asyncLoop);
    return;
  }

  // E1a: postMessage path — standard RAF loop
  let lastRenderTime = 0;
  const loop = (timestamp) => {
    if (renderPaused) {
      schedulePausedLoop(loop);
      return;
    }
    // R74.3: Throttle to 10fps when scene is static (no entities, no animations)
    if (_isStatic) {
      if (timestamp - lastRenderTime < STATIC_FPS_INTERVAL) {
        requestAnimationFrame(loop);
        return;
      }
    }
    lastRenderTime = timestamp;
    render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
