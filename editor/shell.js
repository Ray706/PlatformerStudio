import { importUtilModule, importModuleFrom } from '../utils/module-loader.js';
import { readText, writeText, removeStored } from '../utils/local-storage.js';
import { html, render, useState, useEffect, useRef, createPortal } from '../utils/vdom.js';
import { MAX_DOCUMENT_DIMENSION, MAX_DOCUMENT_CELLS, MAX_TILE_SIZE, isWithinDocumentBudget } from '../utils/document-schema.js';
import { checkImageBudget } from '../utils/budgeted-image.js';
import { assessMapSize, deviceTier } from '../utils/device-limits.js';
import { state, persistMapZoom, addLayer, resizeMap, serializeMap, deserializeMap, undo as doUndo, redo as doRedo, commit, nextId, getTileAt } from './state.js';
import { loadDefaultAssets, waitForDefaultAssets } from '../utils/assets.js';
import { events } from '../utils/events.js';
import { Toolbar } from './toolbar.js';
import { LayersPanel } from './layers.js';
import { Palette } from './palette.js';
import { PropertiesPanel } from './properties-panel.js';
import { SoundPanel } from './sound-panel.js';
import { MidiPanelApp } from './midi-panel.js';

// PR34.14: a small note in the map-size row when the level is large for this device.
// It does not block editing. Limits are provisional (see utils/device-limits.js).
function mapSizeWarning(map) {
  const coarsePointer = !!window.matchMedia?.('(pointer: coarse)')?.matches;
  const result = assessMapSize({
    width: map.width, height: map.height, layerCount: map.layers.length,
    tileSize: map.tileSize || 32, tier: deviceTier({ viewportWidth: window.innerWidth, coarsePointer }),
  });
  if (!result.warn) return null;
  const detail = `${result.cells.toLocaleString()} cells, ${result.canvasPixels.toLocaleString()} canvas px on a ${result.tier} screen`;
  return html`<span role="status" title=${detail} style="margin-left:8px;color:#b45309;font-size:12px">Large for this device</span>`;
}
import { ProjectPanel } from './project-panel.js';
import { PrefabPanel } from './prefab-panel.js';
import { initCanvasEditor, shutdownCanvasEditor, setCanvasEditorRenderingPaused } from './canvas-editor.js';
import { CommandPalette } from './command-palette.js';
import { ToolWheel } from './tool-wheel.js';
import { PaletteManager } from './palette-manager.js';
import { OverworldEditor } from './overworld.js';
import { DiagnosticsPanel } from './diagnostics-panel.js';
import { t, loadLocale } from '../utils/i18n.js';
import { PanelErrorBoundary } from './error-boundary.js';
import { RecordingsPanel } from './recordings.js';
import { DirectorPanel } from './director-panel.js';
import { sceneFonts } from '../utils/scene-assets.js';
import { minimapGeometry, paintMinimapCells, paintMinimapFull } from '../utils/minimap-paint.js';
import { findMissingSounds, missingSoundLines, missingSoundKey } from '../utils/missing-audio.js';
import { openReportDialog } from '../utils/dialogs.js';

export function initEditorShell() {
  const container = document.getElementById('app');
  render(html`<${EditorShell} />`, container);
}

function Minimap() {
  const canvasRef = useRef(null);

  useEffect(() => {
    // F-45: the minimap keeps its own bitmap. Tile edits repaint only their cells, and
    // a full repaint runs only for changes that carry no cell detail. The viewport
    // rectangle is drawn on every paint, so panning and zooming stay cheap.
    const bitmap = document.createElement('canvas');
    const dirtyCells = new Set();
    let needsFull = true;
    let frame = 0;
    const isOccupied = (c, r) => state.map.layers.some(layer => layer.visible && layer.type === 'tile' && getTileAt(layer, c, r));

    const paint = () => {
      frame = 0;
      const canvas = canvasRef.current;
      const { width, height, bgColor } = state.map;
      if (!canvas || !width || !height) return;
      const g = minimapGeometry(state.map, canvas.width, canvas.height);
      if (bitmap.width !== canvas.width || bitmap.height !== canvas.height) {
        bitmap.width = canvas.width;
        bitmap.height = canvas.height;
        needsFull = true;
      }
      const bg = bgColor || '#008EFD';
      const bitmapCtx = bitmap.getContext('2d');
      if (needsFull || (dirtyCells.size && !g.exactCells)) {
        paintMinimapFull(bitmapCtx, g, bg, isOccupied);
        needsFull = false;
      } else if (dirtyCells.size) {
        paintMinimapCells(bitmapCtx, g, bg, dirtyCells, isOccupied);
      }
      dirtyCells.clear();

      const mCtx = canvas.getContext('2d');
      mCtx.drawImage(bitmap, 0, 0);
      const { panX, panY, zoom } = state;
      const vpEl = document.getElementById('canvas-viewport');
      if (vpEl) {
        const vpW = vpEl.clientWidth / zoom;
        const vpH = vpEl.clientHeight / zoom;
        mCtx.strokeStyle = 'rgba(255,255,255,0.8)';
        mCtx.lineWidth = 1;
        mCtx.strokeRect(panX * g.scaleX, panY * g.scaleY, vpW * g.scaleX, vpH * g.scaleY);
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };

    const offCells = events.on('tile-cell-changed', ({ tx, ty }) => {
      dirtyCells.add(ty * state.map.width + tx);
      schedule();
    });
    const offLayers = events.on('tile-layer-changed', () => { needsFull = true; schedule(); });
    const offMap = events.on('map-changed', change => {
      // A worker-sync echo announces a stroke whose cells were already reported.
      if (change?.workerSynced) return;
      if (!change?.tilesUnchanged) needsFull = true;
      schedule();
    });
    const offZoom = events.on('zoom-changed', schedule);
    schedule();

    return () => {
      offCells(); offLayers(); offMap(); offZoom();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const handleClick = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) / canvas.width;
    const my = (e.clientY - rect.top) / canvas.height;
    const { width, height, tileSize } = state.map;
    const vpEl = document.getElementById('canvas-viewport');
    const vpW = vpEl ? vpEl.clientWidth / state.zoom : 0;
    const vpH = vpEl ? vpEl.clientHeight / state.zoom : 0;
    state.panX = Math.max(0, mx * width * tileSize - vpW / 2);
    state.panY = Math.max(0, my * height * tileSize - vpH / 2);
    events.emit('zoom-changed');
  };

  return html`<canvas ref=${canvasRef} width="98" height="55" onClick=${handleClick} style="cursor:pointer"></canvas>`;
}

function NavIcon({ name }) {
  return html`<svg class="mobile-nav-icon" aria-hidden="true" focusable="false">
    <use href=${`assets/icons/overworld.svg#${name}`} />
  </svg>`;
}

// PR35.4: sounds already reported this session, so a level switch shows only new problems.
const shownMissingSounds = new Set();
let missingSoundDialogOpen = false;
async function checkMissingSounds() {
  if (missingSoundDialogOpen) return;
  // Only the active level is scanned, so each level reports its own problems once.
  const levelId = state.map.id;
  const missing = await findMissingSounds({ levels: [state.map], sounds: state.sounds, soundNames: state.project.soundNames });
  const fresh = missing.filter(entry => !shownMissingSounds.has(`${levelId}|${missingSoundKey(entry)}`));
  if (!fresh.length) return;
  fresh.forEach(entry => shownMissingSounds.add(`${levelId}|${missingSoundKey(entry)}`));
  missingSoundDialogOpen = true;
  try {
    await openReportDialog({ title: 'Missing sounds. Add the sound file or change the assignment.', lines: missingSoundLines(fresh) });
  } finally {
    missingSoundDialogOpen = false;
  }
}

function RestoreAutosaveDialog({ autosave, timestamp, onClose, onStartFresh, setStatusText }) {
  const [restoring, setRestoring] = useState(false);
  const [stage, setStage] = useState('An autosave was found.');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const restore = async () => {
    if (restoring) return;
    setRestoring(true);
    setError('');
    setStage('Restoring project data...');
    setProgress(12);
    try {
      await new Promise(resolve => setTimeout(resolve, 0));
      await waitForDefaultAssets();
      await deserializeMap(autosave, { origin: 'autosave-restore' });
      setProgress(72);
      setStage('Loading default assets...');
      await loadDefaultAssets();
      setProgress(100);
      setStage('Restore complete.');
      events.emit('map-changed');
      events.emit('zoom-changed');
      setStatusText('Autosave restored.');
      setTimeout(onClose, 350);
    } catch (e) {
      console.error(e);
      setError('Restore failed. You can close this dialog and try again.');
      setStage('Restore failed.');
      setProgress(0);
      setRestoring(false);
    }
  };

  return html`
    <div style="text-align:center; min-width:min(320px, 80vw);">
      <h2 style="margin-bottom:12px;font-size:15px;">Restore Autosave?</h2>
      <p style="color:var(--text-dim);font-size:13px;margin-bottom:16px;">An autosave was found from <strong>${timestamp}</strong>.</p>
      ${restoring && html`
        <div class="autosave-restore-status" role="status" aria-live="polite">
          <span class="autosave-restore-spinner" aria-hidden="true"></span>
          <span>${stage}</span>
        </div>
      `}
      ${(restoring || error) && html`
        <div class="autosave-progress-track" role="progressbar" aria-label="Autosave restore progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${progress}>
          <div style=${`width:${progress}%;`}></div>
        </div>
      `}
      ${error && html`<p style="margin:10px 0;color:var(--danger);font-size:12px;">${error}</p>`}
      <div style="display:flex;gap:8px;justify-content:center;margin-top:16px;">
        <button type="button" class="hdr-btn accent" onClick=${event => { event.preventDefault(); event.stopPropagation(); void restore(); }} disabled=${restoring}>${restoring ? 'Restoring…' : 'Restore'}</button>
        <button type="button" class="hdr-btn" disabled=${restoring} onClick=${onStartFresh}>Start Fresh</button>
      </div>
    </div>
  `;
}

function EditorShell() {
  const [view, setView] = useState('map'); // map | project | sound | midi | diagnostics
  const [mobilePanel, setMobilePanel] = useState('map'); // tools | map | palette | layers
  const [theme, setTheme] = useState(readText('ps_theme', 'dark'));
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [modal, setModal] = useState({ open: false, content: null });
  const [status, setStatusText] = useState('');
  const [zoomLabel, setZoomLabel] = useState(Math.round(state.zoom * 100) + '%');
  const [mapDims, setMapDims] = useState({ w: state.map.width, h: state.map.height });
  const [isPropsCollapsed, setIsPropsCollapsed] = useState(true);
  const [migrationNotice, setMigrationNotice] = useState(null);
  const [, setLocaleVersion] = useState(0);
  const fileInputRef = useRef(null);

  useEffect(() => {
    // Initial mount logic
    initCanvasEditor();
    loadLocale(readText('ps_locale', 'en'));
    // R40.3: SoundPanel is now a Preact component rendered in the tab-sound div
    
    // Sync theme
    document.documentElement.setAttribute('data-theme', theme);

    // Global UI listeners
    const unsubModal = events.on('ui-show-modal', (c) => setModal({ open: true, content: c }));
    const unsubHide = events.on('ui-hide-modal', () => setModal({ open: false, content: null }));
    const unsubStatus = events.on('ui-set-status', (s) => {
      setStatusText(s);
      setTimeout(() => setStatusText(prev => prev === s ? '' : prev), 3000);
    });
    const unsubZoom = events.on('zoom-changed', (z) => setZoomLabel(Math.round((z || state.zoom) * 100) + '%'));
    const unsubMap = events.on('map-changed', () => setMapDims({ w: state.map.width, h: state.map.height }));
    const unsubMigration = events.on('legacy-layer-migrated', ({ count }) => {
      setMigrationNotice(`Migrated ${count} legacy tile layer${count === 1 ? '' : 's'} to optimized storage.`);
    });
    const unsubImportWarning = events.on('import-warning', ({ message }) => {
      setMigrationNotice(message);
    });
    const unsubLocale = events.on('locale-changed', () => setLocaleVersion(v => v + 1));
    // PR29.5: focus adapters open the owning shell view before selecting its object.
    const unsubViewRequest = events.on('ui-request-view', (requested) => switchView(requested));
    // PR35.4: report sounds that cannot be played when a project loads or a level is opened.
    let missingSoundTimer = 0;
    const scheduleMissingSoundCheck = () => {
      clearTimeout(missingSoundTimer);
      missingSoundTimer = setTimeout(() => checkMissingSounds().catch(err => console.error('Missing-sound check failed', err)), 300);
    };
    const unsubProjectLoaded = events.on('project-loaded', () => { shownMissingSounds.clear(); scheduleMissingSoundCheck(); });
    const unsubLevelSwitched = events.on('level-switched', scheduleMissingSoundCheck);
    // App start: check the default or restored project once (restores also emit project-loaded).
    scheduleMissingSoundCheck();

    const handleGlobalKeys = (e) => {
      if (document.querySelector('[aria-modal="true"], dialog[open]') || e.target.isContentEditable) return;
      if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'Escape') setModal({ open: false, content: null });
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'z') { e.preventDefault(); doUndo().then(() => setStatusText('Undo')); }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) { e.preventDefault(); doRedo().then(() => setStatusText('Redo')); }
    };

    document.addEventListener('keydown', handleGlobalKeys);

    // R24.3: Refactored Autosave check into Preact effect
    const checkAutosave = async () => {
      const savedTime = readText('ps_autosave_time');
      if (!savedTime) return;
      const { storage } = await importUtilModule('storage.js', 'Storage');
      // PR35.3: a damaged autosave is never restored silently; the user sees why.
      const recovery = await storage.loadProjectRecovering('autosave');
      if (recovery.status === 'damaged') {
        setStatusText('The autosave failed its integrity check and was set aside.');
        return;
      }
      const autosave = recovery.status === 'ok' || recovery.status === 'recovered' ? recovery.data : null;
      if (recovery.status === 'recovered') setStatusText('Autosave was damaged; offering the last good copy.');
      if (autosave) {
        const ts = new Date(savedTime).toLocaleString();
        setModal({
          open: true,
          content: html`<${RestoreAutosaveDialog}
            autosave=${autosave}
            timestamp=${ts}
            onClose=${() => setModal({ open: false })}
            onStartFresh=${() => {
              storage.deleteProject('autosave');
              removeStored('ps_autosave_time');
              setModal({ open: false });
            }}
            setStatusText=${setStatusText}
          />`
        });
      }
    };
    checkAutosave();

    return () => {
      unsubModal(); unsubHide(); unsubStatus(); unsubZoom(); unsubMap(); unsubMigration(); unsubImportWarning(); unsubLocale(); unsubViewRequest(); unsubProjectLoaded(); unsubLevelSwitched(); clearTimeout(missingSoundTimer);
      document.removeEventListener('keydown', handleGlobalKeys);
      shutdownCanvasEditor();
    };
  }, []);

  useEffect(() => {
    setCanvasEditorRenderingPaused(modal.open);
  }, [modal.open]);

  useEffect(() => {
    if (!modal.open) return;
    const opener = /** @type {HTMLElement | null} */ (document.activeElement);
    const box = document.getElementById('modal-box');
    const app = document.getElementById('app');
    const wasInert = app?.inert;
    if (app) app.inert = true;
    const controls = () => /** @type {Array<HTMLElement & { disabled?: boolean }>} */ (Array.from(box.querySelectorAll('button, a[href], input, select, textarea, iframe, [tabindex]')))
      .filter(element => !element.disabled && element.tabIndex >= 0 && element.getClientRects().length);
    const onKey = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setModal({ open: false, content: null });
      } else if (event.key === 'Tab') {
        const items = controls();
        const first = items[0] || box;
        const last = items.at(-1) || box;
        if (event.shiftKey && (document.activeElement === first || document.activeElement === box)) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === box)) {
          event.preventDefault(); first.focus();
        }
      }
    };
    box.addEventListener('keydown', onKey);
    (controls()[0] || box).focus();
    return () => {
      box.removeEventListener('keydown', onKey);
      if (app) app.inert = wasInert;
      if (opener?.isConnected) opener.focus();
    };
  }, [modal.open]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    writeText('ps_theme', theme);
  }, [theme]);

  // R23.3: Theme Engine Applicator
  useEffect(() => {
    const root = document.documentElement;
    const config = state.themeConfig;
    if (theme === 'dark') {
      root.style.setProperty('--accent', config.accent);
      root.style.setProperty('--surface', config.surface);
      root.style.setProperty('--bg', config.bg);
      root.style.setProperty('--text', config.text);
    } else {
      // For light theme, we reset to defaults or provide a light-variant logic
      root.style.removeProperty('--accent');
      root.style.removeProperty('--surface');
      root.style.removeProperty('--bg');
      root.style.removeProperty('--text');
    }
  }, [state.themeConfig, theme]);

  const toggleTheme = () => setTheme(t => t === 'dark' ? 'light' : 'dark');

  const switchView = (v) => {
    setView(v);
    setIsMenuOpen(false);
  };

  const importStartScreenTitleImage = event => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if ((file.type && file.type !== 'image/png') || !file.name.toLowerCase().endsWith('.png')) {
      setStatusText('Choose a PNG image for the title.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const image = new Image();
      image.onload = () => {
        if (!image.width || !image.height || image.width > 8192 || image.height > 8192) {
          setStatusText('Invalid title image dimensions (max 8192x8192).');
          return;
        }
        commit('START_SCREEN_UPDATE', {
          titleImageDataUrl: dataUrl,
          titleImageName: file.name,
          titleTileId: null
        });
        events.emit('map-changed');
        setStatusText(`Loaded title image "${file.name}".`);
      };
      image.onerror = () => setStatusText('Failed to load title image.');
      image.src = dataUrl;
    };
    reader.onerror = () => setStatusText('Failed to read title image.');
    reader.readAsDataURL(file);
  };

  const handleNewMap = () => {
    const CreateDialog = () => {
      const [name, setName] = useState('Untitled');
      const [w, setW] = useState(40);
      const [h, setH] = useState(15);
      const [ts, setTs] = useState(32);
      const [bg, setBg] = useState(state.themeConfig.editorBg || '#008EFD');

      const onCreate = () => {
        if (!isWithinDocumentBudget(w, h, 3)) {
          setStatusText(`New map exceeds the size limit (${MAX_DOCUMENT_CELLS.toLocaleString()} total cells across layers).`);
          return;
        }
        if (!Number.isInteger(ts) || ts < 1 || ts > MAX_TILE_SIZE) {
          setStatusText(`Tile size must be between 1 and ${MAX_TILE_SIZE} pixels.`);
          return;
        }
        const newMap = { id: nextId(), name, width: w, height: h, tileSize: ts, bgColor: bg, layers: [], entities: [], narrativeNodes: [], variables: {}, levelMusicId: null };
        // PR35.2: the commit refuses over-budget projects before changing state; show why instead of failing silently.
        try {
          commit('LEVEL_ADD', newMap);
        } catch (error) {
          setStatusText(error?.message || 'New map exceeds the project limit.');
          return;
        }
        commit('LEVEL_SWITCH', newMap.id);
        commit('LAYER_ADD', { name: 'Background', type: 'tile', solid: false }, false);
        commit('LAYER_ADD', { name: 'Foreground', type: 'tile', solid: true }, false);
        commit('LAYER_ADD', { name: 'Entities', type: 'entity', solid: false }, false);
        state.activeLayerIndex = 2; // Default to Entities layer
        state.selectedTile = null;
        state.selectedObject = null;
        events.emit('map-changed');
        setModal({ open: false });
        setStatusText('New map "' + name + '" created.');
      };

      return html`
        <div style="display:flex;flex-direction:column;gap:12px;">
          <h2 style="margin-bottom:4px;font-size:16px;">New Map</h2>
          <div class="prop-row"><label>Name</label><input type="text" value=${name} onInput=${e => setName(e.target.value)} /></div>
          <div class="prop-row"><label>Width</label><input type="number" value=${w} onInput=${e => setW(parseInt(e.target.value))} /></div>
          <div class="prop-row"><label>Height</label><input type="number" value=${h} onInput=${e => setH(parseInt(e.target.value))} /></div>
          <div class="prop-row"><label>Tile Size</label>
            <select value=${ts} onChange=${e => setTs(parseInt(e.target.value))}>
              <option value="16">16px</option><option value="32">32px</option><option value="48">48px</option><option value="64">64px</option>
            </select>
          </div>
          <div class="prop-row"><label>BG Color</label><input type="color" value=${bg} onInput=${e => setBg(e.target.value)} /></div>
          <button class="hdr-btn accent" style="margin-top:8px;" onClick=${onCreate}>Create Map</button>
        </div>
      `;
    };

    setModal({ open: true, content: html`<${CreateDialog} />` });
  };

  const handleZoomFit = () => {
    const wrap = document.getElementById('canvas-viewport');
    // R89: Use ResizeObserver instead of RAF retry hack
    if (!wrap || wrap.clientWidth === 0 || wrap.clientHeight === 0) {
      // If viewport hasn't rendered yet, attach a one-time ResizeObserver
      const observer = new ResizeObserver(() => {
        observer.disconnect();
        handleZoomFit();
      });
      if (wrap) observer.observe(wrap);
      return;
    }
    const { width, height, tileSize } = state.map;
    const fitZoom = Math.min(wrap.clientWidth / (width * tileSize), wrap.clientHeight / (height * tileSize), 4);
    state.zoom = Math.max(0.125, fitZoom * 0.95);
    state.panX = 0; state.panY = 0;
    persistMapZoom();
    events.emit('zoom-changed', state.zoom);
  };

  const showShortcuts = () => {
    setModal({ open: true, content: html`
      <h2 style="margin-bottom:14px;font-size:15px;">Keyboard Shortcuts</h2>
      <table class="shortcut-table">
        <thead><tr><th>Key</th><th>Action</th></tr></thead>
        <tbody>
          <tr><td>D / E / F</td><td>Draw / Erase / Fill</td></tr>
          <tr><td>S / N / V</td><td>Select / Entity / Logic</td></tr>
          <tr><td>P</td><td>Pan Tool</td></tr>
          <tr><td>I</td><td>Eyedropper</td></tr>
          <tr><td>Ctrl+C / V</td><td>Copy / Paste</td></tr>
          <tr><td>Ctrl+Z / Y</td><td>Undo / Redo</td></tr>
          <tr><td>Alt + Drag</td><td>Pan Viewport</td></tr>
          <tr><td>Middle Click + Drag</td><td>Pan Viewport</td></tr>
          <tr><td>Arrow Keys (Pan tool)</td><td>Pan Left/Right/Up/Down</td></tr>
          <tr><td>Shift + Arrow Keys</td><td>Pan Left/Right/Up/Down</td></tr>
          <tr><td>Wheel</td><td>Zoom In/Out</td></tr>
        </tbody>
      </table>
    ` });
  };

  const portalTarget = document.getElementById('modal-root');

  return html`
    <div id="app-inner" class=${`theme-${theme}`}>
      <header id="header">
        <div class="header-left">
          <${CommandPalette} />
          <span class="logo" style="cursor:pointer" onClick=${() => importModuleFrom(import.meta.url, '../tutorial.js', 'Tutorial').then(m => m.startTutorial())}>
            \u2B1B PlatformerStudio
          </span>
          <div class="tab-dropdown-container">
            <button class="hdr-btn accent" onClick=${() => setIsMenuOpen(!isMenuOpen)}>
              View: ${view.charAt(0).toUpperCase() + view.slice(1)} \u25BE
            </button>
            <div class=${`dropdown ${isMenuOpen ? '' : 'hidden'}`}>
              <button class=${`tab-switch-btn ${view === 'project' ? 'active' : ''}`} onClick=${() => switchView('project')}>${t('nav.project', 'Project')}</button>
              <button class=${`tab-switch-btn ${view === 'map' ? 'active' : ''}`} onClick=${() => switchView('map')}>${t('nav.map', 'Map')}</button>
              <button class=${`tab-switch-btn ${view === 'sound' ? 'active' : ''}`} onClick=${() => switchView('sound')}>${t('nav.sound', 'Sound')}</button>
              <button class=${`tab-switch-btn ${view === 'midi' ? 'active' : ''}`} onClick=${() => switchView('midi')}>${t('nav.music', 'Music')}</button>
              <button class=${`tab-switch-btn ${view === 'prefabs' ? 'active' : ''}`} onClick=${() => switchView('prefabs')}>${t('nav.prefabs', 'Prefabs')}</button>
              <button class=${`tab-switch-btn ${view === 'startscreen' ? 'active' : ''}`} onClick=${() => switchView('startscreen')}>${t('nav.startScreen', 'Start Screen')}</button>
              <button class=${`tab-switch-btn ${view === 'recordings' ? 'active' : ''}`} onClick=${() => switchView('recordings')}>Recordings</button>
              <button class=${`tab-switch-btn ${view === 'director' ? 'active' : ''}`} onClick=${() => switchView('director')}>Animation Director</button>
              <button class=${`tab-switch-btn ${view === 'palette' ? 'active' : ''}`} onClick=${() => switchView('palette')}>${t('nav.palette', 'Palette')}</button>
              <button class=${`tab-switch-btn ${view === 'overworld' ? 'active' : ''}`} onClick=${() => switchView('overworld')}>${t('nav.overworld', 'Overworld')}</button>
              <button class=${`tab-switch-btn ${view === 'diagnostics' ? 'active' : ''}`} onClick=${() => switchView('diagnostics')}>Diagnostics</button>
            </div>
          </div>
        </div>

        <div class="header-right">
          <div class="header-btns-scroll">
            <button class="hdr-btn" onClick=${() => doUndo().then(() => setStatusText('Undo'))} title="Undo (Ctrl+Z)">\u27F2</button>
            <button class="hdr-btn" onClick=${() => doRedo().then(() => setStatusText('Redo'))} title="Redo (Ctrl+Y)">\u27F3</button>
            <div style="width:1px; height:20px; background:var(--border); margin:0 4px;"></div>
            <button id="btn-new-map" class="hdr-btn" onClick=${handleNewMap}>New Map</button>
            <button id="btn-zoom-fit" class="hdr-btn" title="Fit map to viewport" onClick=${handleZoomFit}>\u22A1 Fit</button>
            <button class="hdr-btn" title="Toggle theme" onClick=${toggleTheme}>${theme === 'dark' ? '\u{1F319}' : '\u2600\uFE0F'}</button>
            <button class="hdr-btn" title="Keyboard shortcuts" onClick=${showShortcuts} onContextMenu=${(e) => { e.preventDefault(); importModuleFrom(import.meta.url, '../tutorial.js', 'Tutorial').then(m => m.startTutorial()); }}>?</button>
            <button class="hdr-btn accent" onClick=${() => importModuleFrom(import.meta.url, '../export/exporter.js?build=rust-wasm-exports-v1', 'Exporter').then(m => m.previewGame())}>\u25B6 Preview</button>
            <button id="btn-export-map" class="hdr-btn accent" onClick=${(e) => { e.stopPropagation(); setIsExportOpen(!isExportOpen); }}>Export Game \u25BE</button>
          </div>
          <div class=${`dropdown ${isExportOpen ? '' : 'hidden'}`} style="right:0;">
            <button onClick=${() => { importModuleFrom(import.meta.url, '../export/exporter.js?build=rust-wasm-exports-v1', 'Exporter').then(m => m.exportAsZip('html-self-contained')); setIsExportOpen(false); }}>HTML / JS (single file)</button>
            <button onClick=${() => { importModuleFrom(import.meta.url, '../export/exporter.js?build=rust-wasm-exports-v1', 'Exporter').then(m => m.exportAsZip('html-modular')); setIsExportOpen(false); }}>HTML / JS (modular)</button>
            <button onClick=${() => { importModuleFrom(import.meta.url, '../export/exporter.js?build=rust-wasm-exports-v1', 'Exporter').then(m => m.exportAsZip('lua')); setIsExportOpen(false); }}>LÖVE / Lua</button>
            <button onClick=${() => { importModuleFrom(import.meta.url, '../export/exporter.js?build=rust-wasm-exports-v1', 'Exporter').then(m => m.exportAsZip('rust')); setIsExportOpen(false); }}>Rust / Cargo project</button>
            <button onClick=${() => { importModuleFrom(import.meta.url, '../export/exporter.js?build=rust-wasm-exports-v1', 'Exporter').then(m => m.exportAsZip('wasm')); setIsExportOpen(false); }}>WebAssembly / Rust build package</button>
          </div>
        </div>
      </header>
      ${migrationNotice && html`
        <div role="status" style="position:fixed; top:52px; left:50%; transform:translateX(-50%); z-index:80; display:flex; align-items:center; gap:10px; padding:8px 12px; background:var(--surface2); border:1px solid var(--accent); border-radius:6px; box-shadow:0 4px 16px rgba(0,0,0,.25); font-size:11px;">
          <span>${migrationNotice}</span>
          <button class="small-btn" onClick=${() => setMigrationNotice(null)}>Dismiss</button>
        </div>
      `}

      <div id="workspace" class=${view === 'map' ? '' : 'hidden'}>
        <aside id="toolbox" class=${mobilePanel === 'tools' ? 'open' : ''}>
          <div id="toolbox-scroll">
            <div class="panel-title editor-panel-header">Tools</div>
            <${PanelErrorBoundary} name="Toolbar"><${Toolbar} /></${PanelErrorBoundary}>
            <div id="minimap-panel">
              <div class="panel-title" style="padding:4px 6px;">Minimap</div>
              <${Minimap} />
            </div>
          </div>
        </aside>

        <div id="viewport-wrap" onClick=${() => {
          if (mobilePanel !== 'map') {
            setMobilePanel('map');
            setStatusText('');
          }
        }}>
          <div id="canvas-controls">
            <label>Name: <input type="text" value=${state.map.name} style="width:100px" onChange=${e => commit('MAP_SETTINGS_UPDATE', { name: e.target.value })} /></label>
            <span style="border-left: 1px solid var(--border); height: 20px; margin: 0 8px;"></span>
            <label>Zoom: <input type="range" min="0.25" max="4" step="0.25" value=${state.zoom} onInput=${e => { state.zoom = parseFloat(e.target.value); persistMapZoom(); events.emit('zoom-changed', state.zoom); }} /></label>
            <span>${zoomLabel}</span>
            <label style="margin-left:12px">Grid:
              <select value=${state.map.tileSize} onChange=${e => commit('MAP_SETTINGS_UPDATE', { tileSize: parseInt(e.target.value, 10) })}>
                <option value="16">16px</option>
                <option value="32">32px</option>
                <option value="48">48px</option>
                <option value="64">64px</option>
              </select>
            </label>
            <label style="margin-left:12px">W: <input aria-label="Map width" type="number" min="1" max=${MAX_DOCUMENT_DIMENSION} value=${mapDims.w} style="width:50px" onInput=${e => setMapDims({ ...mapDims, w: parseInt(e.target.value) })} /></label>
            <label>H: <input aria-label="Map height" type="number" min="1" max=${MAX_DOCUMENT_DIMENSION} value=${mapDims.h} style="width:50px" onInput=${e => setMapDims({ ...mapDims, h: parseInt(e.target.value) })} /></label>
            <button class="small-btn" onClick=${() => (resizeMap(mapDims.w, mapDims.h) ? setStatusText(`Resized to ${mapDims.w}x${mapDims.h}`) : setStatusText(`Map size must be 1 to ${MAX_DOCUMENT_DIMENSION} tiles per side and at most ${MAX_DOCUMENT_CELLS.toLocaleString()} total cells across layers`))}>Apply</button>
            ${mapSizeWarning(state.map)}
            <input type="color" value=${state.map.bgColor} style="margin-left:8px;width:24px;height:24px;border:none;background:none;padding:0;cursor:pointer;" title="Background Color" onChange=${e => commit('MAP_SETTINGS_UPDATE', { bgColor: e.target.value })} />
            ${(state.themeConfig.paletteColors || []).length > 0 ? html`
              ${state.themeConfig.paletteColors.map(c => html`
                <button title=${`Default BG: ${c}`} onClick=${() => { commit('THEME_UPDATE', { editorBg: c, mapBgColor: c }); events.emit('map-changed'); }} style="margin-left:4px;width:20px;height:20px;border:2px solid ${state.themeConfig.editorBg === c ? 'var(--accent)' : 'transparent'};background:${c};border-radius:3px;cursor:pointer;padding:0;vertical-align:middle;" />
              `)}
            ` : html`
              <input type="color" value=${state.themeConfig.editorBg || '#008EFD'} style="margin-left:8px;width:24px;height:24px;border:1px solid var(--border);background:none;padding:0;cursor:pointer;" title="Default Editor Background (used for new maps)" onInput=${e => { commit('THEME_UPDATE', { editorBg: e.target.value, mapBgColor: e.target.value }); events.emit('map-changed'); }} />
            `}
            <label style="margin-left:12px"><input type="checkbox" checked=${state.showGrid} onChange=${e => { state.showGrid = e.target.checked; events.emit('map-changed'); }} /> Grid</label>
            <label style="margin-left:12px"><input type="checkbox" checked=${state.showCollision} onChange=${e => { state.showCollision = e.target.checked; events.emit('map-changed'); }} /> Collision</label>
            <label style="margin-left:12px"><input type="checkbox" checked=${state.showContents} onChange=${e => { state.showContents = e.target.checked; events.emit('map-changed'); }} /> Contents</label>
          </div>
          <div id="canvas-viewport">
            <canvas id="main-canvas" role="img" aria-label="Level map canvas" tabIndex="0"></canvas>
          </div>
        </div>

        <aside id="right-panel" aria-label="Map panels" class=${(mobilePanel === 'palette' || mobilePanel === 'layers') ? 'open' : ''}>
          <div id="palette-panel" role="region" aria-label="Asset palette" class=${`map-assets-panel ${mobilePanel === 'layers' ? 'hidden' : ''}`}>
            <div class="panel-title editor-panel-header">
              Assets
              <button class="small-btn" onClick=${() => document.getElementById('file-sprite').click()}>+ Import</button>
              <input type="file" id="file-sprite" accept="image/png" multiple style="display:none" onChange=${(e) => {
                const files = Array.from(e.target.files);
                files.forEach(file => {
                  if (file.type !== 'image/png') {
                    setStatusText('Only PNG images are supported.');
                    return;
                  }
                  // PR35.2/PR59.1: refuse an over-budget sheet from its header before it is decoded.
                  checkImageBudget(file, state.sprites).then(() => {
                  const url = URL.createObjectURL(file);
                  const img = new Image();
                  img.onload = () => {
                    if (!img.width || !img.height || img.width > 8192 || img.height > 8192) {
                      setStatusText('Invalid image dimensions (max 8192x8192).');
                      URL.revokeObjectURL(url);
                      return;
                    }
                    const tw = state.map.tileSize, th = state.map.tileSize;
                    const cols = Math.floor(img.width / tw), rows = Math.floor(img.height / th);
                    const tiles = [];
                    for(let r=0; r<rows; r++) for(let c=0; c<cols; c++) tiles.push({ id: nextId(), sx: c*tw, sy: r*th, sw: tw, sh: th });
                    commit('SPRITE_ADD', { id: nextId(), name: file.name, img, dataUrl: url, tileW: tw, tileH: th, tiles });
                  };
                  img.onerror = () => {
                    setStatusText('Failed to load sprite image.');
                    URL.revokeObjectURL(url);
                  };
                  img.src = url;
                  }, (err) => setStatusText(err.message));
                });
              }} />
            </div>
            <${PanelErrorBoundary} name="Palette"><${Palette} /></${PanelErrorBoundary}>
          </div>
          <div id="layers-panel" role="region" aria-label="Map layers" class=${mobilePanel === 'palette' ? 'hidden' : ''}>
            <${PanelErrorBoundary} name="Layers"><${LayersPanel} /></${PanelErrorBoundary}>
          </div>
          <div id="properties-panel" role="region" aria-label="Selection properties" class=${mobilePanel === 'layers' ? 'hidden' : ''} style=${isPropsCollapsed ? 'flex: 0 0 auto; min-height: 0;' : ''}>
            <div class="panel-title" onClick=${() => setIsPropsCollapsed(!isPropsCollapsed)} style="cursor:pointer; user-select:none; display:flex; align-items:center;">
              Properties
              <span style="margin-left:auto; font-size:10px; opacity:0.6;">${isPropsCollapsed ? '\u25B6' : '\u25BC'}</span>
            </div>
            <div style=${isPropsCollapsed ? 'display:none' : 'flex:1; display:flex; flex-direction:column; min-height:0;'}>
              <${PanelErrorBoundary} name="Properties"><${PropertiesPanel} /></${PanelErrorBoundary}>
            </div>
          </div>
        </aside>
      </div>

      <${ToolWheel} />

      <div id="tab-project" class=${view === 'project' ? 'tab-panel' : 'tab-panel hidden'}>
         <${PanelErrorBoundary} name="Project"><${ProjectPanel} /></${PanelErrorBoundary}>
      </div>
      <div id="tab-sound" class=${view === 'sound' ? 'tab-panel' : 'tab-panel hidden'}>
        <${PanelErrorBoundary} name="Sound"><${SoundPanel} /></${PanelErrorBoundary}>
      </div>
      <div id="tab-midi" class=${view === 'midi' ? 'tab-panel' : 'tab-panel hidden'}>
         <${PanelErrorBoundary} name="MIDI"><${MidiPanelApp} /></${PanelErrorBoundary}>
      </div>
      <div id="tab-prefabs" class=${view === 'prefabs' ? 'tab-panel' : 'tab-panel hidden'}>
         <${PanelErrorBoundary} name="Prefabs"><${PrefabPanel} /></${PanelErrorBoundary}>
      </div>

      <div id="tab-palette" class=${view === 'palette' ? 'tab-panel' : 'tab-panel hidden'}>
        <${PanelErrorBoundary} name="Palette Manager"><${PaletteManager} /></${PanelErrorBoundary}>
      </div>
      <div id="tab-overworld" class=${view === 'overworld' ? 'tab-panel' : 'tab-panel hidden'}>
        <${PanelErrorBoundary} name="Overworld"><${OverworldEditor} /></${PanelErrorBoundary}>
      </div>
      <div id="tab-diagnostics" class=${view === 'diagnostics' ? 'tab-panel' : 'tab-panel hidden'}>
        <${PanelErrorBoundary} name="Diagnostics"><${DiagnosticsPanel} /></${PanelErrorBoundary}>
      </div>
      <div id="tab-startscreen" class=${view === 'startscreen' ? 'tab-panel' : 'tab-panel hidden'}>
        <div class="tab-container" style="max-width:600px;">
          <div class="tab-header"><h2>Start Screen Builder</h2></div>
          <div style="background:var(--surface2); border:1px solid var(--border); border-radius:8px; padding:16px; display:flex; flex-direction:column; gap:12px;">
            <label style="display:flex; align-items:center; gap:8px; font-size:12px; cursor:pointer;">
              <input type="checkbox" checked=${state.startScreenConfig?.enabled === true}
                onChange=${e => { commit('START_SCREEN_UPDATE', { enabled: e.target.checked }); events.emit('map-changed'); }} />
              Include start screen in the exported game
            </label>
            <div class="prop-row">
              <label>Start Level</label>
              <select value=${state.startScreenConfig?.startLevelId || state.project.activeLevelId || state.project.levels[0]?.id || ''}
                onChange=${e => {
                  const levelId = e.target.value || null;
                  commit('START_SCREEN_UPDATE', {
                    startLevelId: levelId
                  });
                  events.emit('map-changed');
                }}
                style="flex:1;">
                ${state.project.levels.map((level, index) => html`<option value=${level.id}>${level.name} (Level ${index + 1})</option>`)}
              </select>
            </div>
            <div class="prop-row">
              <label>Demo Recording</label>
              <select value=${state.startScreenConfig?.recordingId || ''}
                onChange=${e => {
                  const recordingId = e.target.value || null;
                  commit('START_SCREEN_UPDATE', { recordingId });
                  events.emit('map-changed');
                }}
                style="flex:1;">
                <option value="">None</option>
                ${(state.project.recordings || [])
                  .map(recording => html`<option value=${recording.id}>${recording.name}</option>`)}
              </select>
            </div>
            <div class="prop-row">
              <label>Title</label>
              <input type="text" value=${state.startScreenConfig?.title || 'My Game'}
                onInput=${e => { commit('START_SCREEN_UPDATE', { title: e.target.value }); events.emit('map-changed'); }}
                style="flex:1;" />
            </div>
            <div style="display:flex;flex-direction:column;gap:7px;">
              <label style="font-size:12px;">Title Image</label>
              <input
                id="start-screen-title-image-file"
                type="file"
                accept="image/png,.png"
                onChange=${importStartScreenTitleImage}
                style="display:none;"
              />
              <div style="display:flex;align-items:stretch;gap:8px;">
                <button
                  type="button"
                  onClick=${() => document.getElementById('start-screen-title-image-file')?.click()}
                  aria-label=${state.startScreenConfig?.titleImageDataUrl ? 'Replace title image' : 'Choose a title image'}
                  style="flex:1;min-width:0;min-height:88px;display:flex;align-items:center;gap:12px;padding:10px;border:1px solid var(--border);border-radius:6px;background:var(--surface);color:var(--text);text-align:left;cursor:pointer;"
                >
                  ${state.startScreenConfig?.titleImageDataUrl
                    ? html`
                      <img
                        src=${state.startScreenConfig.titleImageDataUrl}
                        alt=""
                        style="flex:0 0 116px;width:116px;height:64px;object-fit:contain;image-rendering:pixelated;background:rgba(0,0,0,.16);border-radius:3px;"
                      />
                      <span style="min-width:0;display:flex;flex-direction:column;gap:5px;">
                        <strong style="font-size:11px;overflow-wrap:anywhere;">${state.startScreenConfig.titleImageName || 'Custom title image'}</strong>
                        <span style="font-size:10px;color:var(--text-dim);">Click to replace</span>
                      </span>
                    `
                    : html`
                      <span aria-hidden="true" style="flex:0 0 116px;width:116px;height:64px;display:grid;place-items:center;border:1px dashed var(--border);border-radius:3px;background:rgba(0,0,0,.12);font-size:28px;color:var(--text-dim);">＋</span>
                      <span style="font-size:11px;color:var(--text-dim);">Choose a custom PNG title image</span>
                    `}
                </button>
                ${state.startScreenConfig?.titleImageDataUrl && html`
                  <button
                    type="button"
                    class="small-btn"
                    onClick=${() => {
                      commit('START_SCREEN_UPDATE', {
                        titleImageDataUrl: null,
                        titleImageName: null
                      });
                      events.emit('map-changed');
                    }}
                    aria-label="Remove title image"
                  >Remove</button>
                `}
              </div>
            </div>
            <div class="prop-row">
              <label>Background</label>
              <input type="color" value=${state.startScreenConfig?.bgColor || '#111111'}
                onInput=${e => { commit('START_SCREEN_UPDATE', { bgColor: e.target.value }); events.emit('map-changed'); }} />
            </div>
            <div class="prop-row">
              <label>Font</label>
              <select value=${state.startScreenConfig?.fontFamily || 'Press Start 2P'}
                onChange=${e => { commit('START_SCREEN_UPDATE', { fontFamily: e.target.value }); events.emit('map-changed'); }}
                style="flex:1;">
                ${sceneFonts(state.project).filter(f=>f.format!=='png').map(f=>html`<option value=${f.name}>${f.name}</option>`)}
              </select>
            </div>
            <label style="display:flex; align-items:center; gap:8px; font-size:12px; cursor:pointer;">
              <input type="checkbox" checked=${state.startScreenConfig?.showPressStart !== false}
                onChange=${e => { commit('START_SCREEN_UPDATE', { showPressStart: e.target.checked }); events.emit('map-changed'); }} />
              Show "Press Start" button
            </label>
            <p style="font-size:10px; color:var(--text-dim);">The selected demo loops behind the start screen.</p>
          </div>
        </div>
      </div>
      <div id="tab-director" class=${view === 'director' ? 'tab-panel' : 'tab-panel hidden'}>
        ${view === 'director' && html`<${PanelErrorBoundary} name="Animation Director"><${DirectorPanel} /></${PanelErrorBoundary}>`}
      </div>
      <div id="tab-recordings" class=${view === 'recordings' ? 'tab-panel' : 'tab-panel hidden'}>
        <${PanelErrorBoundary} name="Recordings"><${RecordingsPanel} /></${PanelErrorBoundary}>
      </div>

      <footer id="statusbar">
        <span id="status-coords">x: 0, y: 0</span>
        <span id="status-tile">tile: none</span>
        <span id="status-layer">layer: none</span>
        <span id="status-dims">${state.map.width}\u00D7${state.map.height}</span>
        <span id="status-msg" role="status" aria-live="polite" aria-atomic="true" style="margin-left:auto; color:var(--accent);">${status}</span>
      </footer>

      ${(modal.open && portalTarget) ? createPortal(html`
        <div id="modal-overlay" onClick=${() => setModal({ open: false })}>
          <div id="modal-box" role="dialog" aria-modal="true" aria-label="Editor dialog" tabIndex="-1" onClick=${e => e.stopPropagation()}>
            <button id="modal-close" aria-label="Close dialog" onClick=${() => setModal({ open: false })}>\u2715</button>
            <div id="modal-content">${modal.content}</div>
          </div>
        </div>
      `, portalTarget) : null}

      <!-- Mobile Navigation -->
      <nav id="mobile-nav">
        ${view === 'overworld' ? html`
          <button class="m-nav-btn" onClick=${() => events.emit('overworld-open-panel', 'tools')}><${NavIcon} name="tools" /><span>Tools</span></button>
          <button class="m-nav-btn active" onClick=${() => events.emit('overworld-open-panel', null)}><${NavIcon} name="map" /><span>Map</span></button>
          <button class="m-nav-btn" onClick=${() => events.emit('overworld-open-panel', 'palette')}><${NavIcon} name="assets" /><span>Assets</span></button>
          <button class="m-nav-btn" onClick=${() => events.emit('overworld-open-panel', 'layers')}><${NavIcon} name="layers" /><span>Layers</span></button>
          <button class="m-nav-btn" onClick=${() => events.emit('overworld-open-panel', 'nodes')}><${NavIcon} name="nodes" /><span>Nodes</span></button>
        ` : html`
          <button class=${`m-nav-btn ${mobilePanel === 'tools' ? 'active' : ''}`} onClick=${() => { 
            if (mobilePanel === 'tools') setMobilePanel('map');
            else { setView('map'); setMobilePanel('tools'); }
          }}><${NavIcon} name="tools" /><span>Tools</span></button>
          
          <button class=${`m-nav-btn ${mobilePanel === 'map' && view === 'map' ? 'active' : ''}`} onClick=${() => { 
            setView('map'); setMobilePanel('map'); 
          }}><${NavIcon} name="map" /><span>Map</span></button>
          
          <button class=${`m-nav-btn ${mobilePanel === 'palette' ? 'active' : ''}`} onClick=${() => { 
            if (mobilePanel === 'palette') setMobilePanel('map');
            else { setView('map'); setMobilePanel('palette'); }
          }}><${NavIcon} name="assets" /><span>Assets</span></button>
          
          <button class=${`m-nav-btn ${mobilePanel === 'layers' ? 'active' : ''}`} onClick=${() => { 
            if (mobilePanel === 'layers') setMobilePanel('map');
            else { setView('map'); setMobilePanel('layers'); }
          }}><${NavIcon} name="layers" /><span>Layers</span></button>
        `}
      </nav>
    </div>
  `;
}
