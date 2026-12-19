import { importUtilModule } from '../utils/module-loader.js';
import { assertDocumentBudget } from '../utils/document-schema.js';
import { prepareLevelImport, collectLevelUiAssets } from '../utils/level-import.js';
import { verifyImportedFonts } from '../utils/font-import.js';
import { askConfirm, askText, runExclusive } from '../utils/dialogs.js';
import { state, nextId, addLayer, serializeMap, deserializeMap, commit, remapImportedIds, validateDocumentShape, normalizeDocument, clearHistory } from './state.js';
import { events } from '../utils/events.js';
import { findTileById } from '../utils/tile-index.js';
import { setStatus } from '../utils/ui.js';
import { html, useState, useEffect, useRef } from '../utils/vdom.js';
import { t } from '../utils/i18n.js';
import { startCollaboration, isCollaborationSupported, getCollaborationSession } from '../utils/collaboration.js';
import { setCollaborationOverlay, getCollaborationOverlay, conflictedNodeIds } from '../utils/overworld-presence.js';
import { COIN_HUD_STYLES, HEALTH_HUD_STYLES, coinHudStyle, healthHudStyle } from '../utils/hud-styles.js';
import { InteractionSheets } from './interaction-sheets.js';
import { DefaultEffectsSheets } from './default-effects-sheets.js';

/**
 * PIE-01: Download the current project as a .psproj file.
 */
async function downloadProjectAsPsproj() {
  setStatus('Serializing project...');
  try {
    const data = await serializeMap(false);
    // Remove binary blobs for JSON serialization
    delete data.sprites?.blob;
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = String(state.project.name || 'project')
      .replace(/[^a-z0-9._-]+/gi, '_').replace(/^[-.]+|[-.]+$/g, '') || 'project';
    a.download = `${safeName}.psproj`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setStatus(`Project exported as "${a.download}" (${(blob.size / 1024).toFixed(1)} KB)`);
  } catch (e) {
    console.error('Export failed:', e);
    setStatus('Export failed: ' + e.message);
  }
}

async function downloadMapFile(levelId = state.project.activeLevelId || state.map.id) {
  try {
    const data = await serializeMap(true);
    const level = data.project?.levels?.find(entry => entry.id === levelId);
    if (!level) throw new Error('The active map is not in the project level list.');
    const blob = new Blob([JSON.stringify({ format: 'platformerstudio-map', version: 1, level, uiAssets:collectLevelUiAssets([level], data.project?.uiAssets) }, null, 2)], {
      type: 'application/json;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = String(level.name || 'map')
      .replace(/[^a-z0-9._-]+/gi, '_').replace(/^[-.]+|[-.]+$/g, '') || 'map';
    a.href = url;
    a.download = safeName + '.psmap';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setStatus('Map saved as "' + a.download + '".');
  } catch (e) {
    console.error('Map export failed:', e);
    setStatus('Map export failed: ' + (e.message || 'Unable to save map'));
  }
}

/**
 * PIE-02: Import a .psproj / .json file into the editor.
 * Shows confirmation if current project is dirty.
 */
async function importProjectFile(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);

    // Validate file structure
    if (!data.project) {
      setStatus('Invalid project file: missing "project" field.');
      return;
    }
    if (!data.sprites && !data.layers) {
      setStatus('Invalid project file: no sprite or level data found.');
      return;
    }

    if (state.isDirty) {
      const proceed = await askConfirm('Current project has unsaved changes. Replace it?', { okLabel: 'Replace', danger: true });
      if (!proceed) return;
    }

    // PR52.13: every incoming font must decode natively before anything is replaced.
    const importTarget = state.project;
    const importRevision = state.revision;
    await verifyImportedFonts(data.project.uiAssets?.fonts, {
      isCurrent: () => state.project === importTarget && state.revision === importRevision,
    });
    const shapeIssues = [
      ...(data.project.levels || []).flatMap(level => validateDocumentShape(level, 'level')),
      ...(data.overworld ? validateDocumentShape(data.overworld, 'overworld') : [])
    ];
    setStatus('Importing project...');
    await deserializeMap(remapImportedIds(data), { origin: 'import' });
    setStatus(`Project "${data.project.name || 'Imported'}" loaded${shapeIssues.length ? `; repaired ${shapeIssues.length} structural issue${shapeIssues.length === 1 ? '' : 's'}` : ' successfully'}.`);
  } catch (e) {
    console.error('Import failed:', e);
    setStatus('Import failed: ' + (e.message || 'Invalid JSON format'));
  }
}

// Only fonts the batch adds; fonts already in the project were decoded when they were imported.
function newFontsFor(batch) {
  const existing = new Set((state.project.uiAssets?.fonts || []).map(font => font.id));
  return batch.uiAssets.fonts.filter(font => !existing.has(font.id));
}

function stageImportedLevels(data, levels) {
  return prepareLevelImport(data, levels, { project:state.project, overworld:state.overworld, knownTileIds:state.sprites.flatMap(s=>(s.tiles || []).map(t=>t.id)), entityAnimations:state.entityAnimations, fxAnimations:state.fxAnimations, sounds:state.sounds, midiFiles:state.midiFiles }, { remap:remapImportedIds, normalize:normalizeDocument, nextId });
}

/**
 * PIE-04: Import levels from another project file into the current project.
 */
async function importLevelsFromFile(file) {
  const importTarget = state.project;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data.project?.levels || data.project.levels.length === 0) {
      setStatus('No levels found in the selected file.');
      return;
    }

    const levels = data.project.levels;
    const levelNames = levels.map((l, i) => `${i + 1}. ${l.name}`).join('\n');
    const selection = await askText(
      `Select levels to import (comma-separated numbers):\n${levelNames}\n\nOr press Cancel to import all.`,
      Array.from({length: levels.length}, (_, i) => i + 1).join(',')
    );
    if (selection === null) return;

    const indices = selection.split(',').map(s => parseInt(s.trim()) - 1).filter(i => i >= 0 && i < levels.length);
    if (indices.length === 0) return;

    if (state.isProcessingAssets) throw new Error('Assets are still loading; retry when loading finishes.');
    if (state.project !== importTarget) throw new Error('Project changed while selecting imports; select the file again.');
    const selected = [...new Set(indices)].map(idx => levels[idx]);
    const batch = stageImportedLevels(data, selected);
    await verifyImportedFonts(newFontsFor(batch), { isCurrent: () => state.project === importTarget });
    commit('LEVELS_IMPORT', batch);
    setStatus(`Imported ${indices.length} level(s) from "${data.project.name || 'external'}"`);
    events.emit('map-changed');
  } catch (e) {
    console.error('Level import failed:', e);
    setStatus('Level import failed: ' + (e.message || 'Invalid file'));
  }
}

async function importMapAsLevel(file) {
  const importTarget = state.project;
  try {
    const data = JSON.parse(await file.text());
    const levels = data.project?.levels || [];
    const sourceLevel = data.level || data.map ||
      levels.find(level => level.id === data.project?.activeLevelId) || levels[0] || data;
    if (!sourceLevel || !Array.isArray(sourceLevel.layers)) {
      setStatus('Invalid map file: no map layers found.');
      return;
    }

    if (state.isProcessingAssets) throw new Error('Assets are still loading; retry when loading finishes.');
    if (state.project !== importTarget) throw new Error('Project changed while reading imports; select the file again.');
    const batch = stageImportedLevels(data, [sourceLevel]);
    batch.activeLevelId = batch.levels[0].id;
    await verifyImportedFonts(newFontsFor(batch), { isCurrent: () => state.project === importTarget });
    commit('LEVELS_IMPORT', batch);
    const level = batch.levels[0];
    setStatus('Imported "' + level.name + '" as a level.');
  } catch (e) {
    console.error('Map import failed:', e);
    setStatus('Map import failed: ' + (e.message || 'Invalid file'));
  }
}

async function loadTemplateProject(template) {
  const response = await fetch(template.file);
  if (!response.ok) throw new Error(`Template "${template.name}" could not be loaded.`);
  const data = await response.json();
  // deserializeMap normalizes compact grids after the allocation preflight.
  // Expanding them here would allocate unvalidated template dimensions twice.
  return data;
}

export function ProjectPanel() {
  const [browserProjects, setBrowserProjects] = useState([]);
  const [updateTrigger, setUpdateTrigger] = useState(0);
  const fileInputRef = useRef(null);
  const levelImportRef = useRef(null);
  const mapImportRef = useRef(null);
  const [dropActive, setDropActive] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [collaboration, setCollaboration] = useState({ session: null, peers: {}, status: 'Not connected' });
  // OW27.18: keep the overworld overlay (conflict outlines, peer markers) in step with the session.
  useEffect(() => {
    setCollaborationOverlay({ conflictNodeIds: new Set(collaboration.conflict ? conflictedNodeIds(collaboration.conflict.conflicts) : []) });
  }, [collaboration.conflict]);
  useEffect(() => {
    if (!collaboration.session) setCollaborationOverlay({ peers: {}, selfId: null });
  }, [collaboration.session]);
  const collaborationRef = useRef(null);
  const conflictRef = useRef(null);
  const applyRemoteRef = useRef(null);
  const applyingRemoteRef = useRef(false);
  // OW27.18: the last snapshot both peers agreed on. Used as the base for a three-way merge.
  const syncedBaseRef = useRef(null);
  // Wire and merge format is JSON-safe (serializeMap(false)): Blob sprites and sounds become
  // data URLs, so a peer receives their pixels. A binary=true snapshot would JSON-stringify each
  // Blob to {} and break custom sprites on the other side.
  const publishLocalSnapshot = async (session) => {
    const snapshot = await serializeMap(false);
    session.publishSnapshot(snapshot);
    syncedBaseRef.current = JSON.parse(JSON.stringify(snapshot));
  };
  const broadcastTimerRef = useRef(null);
  /** @type {Record<string, any>} */
  const hud = state.project.hudConfig || {};
  const heartStyle = healthHudStyle(hud.healthHudStyle);
  const coinStyle = coinHudStyle(hud.coinHudStyle);
  const hudTilePreview = (sheetId, tileId, title) => {
    const sheet = state.sprites.find(sprite => sprite.id === sheetId && sprite.tiles?.some(entry => entry.id === tileId)) || state.sprites.find(sprite => sprite.tiles?.some(entry => entry.id === tileId));
    const tile = findTileById(sheet?.tiles, tileId);
    const image = sheet?.img;
    if (!tile || !image) return null;
    const scale = 32 / Math.max(tile.sw, tile.sh);
    return html`<span title=${title} style=${{
      display: 'inline-block', width: '32px', height: '32px',
      backgroundImage: `url(${image.src})`,
      backgroundSize: `${image.width * scale}px ${image.height * scale}px`,
      backgroundPosition: `${-tile.sx * scale}px ${-tile.sy * scale}px`,
      backgroundRepeat: 'no-repeat', imageRendering: 'pixelated'
    }} />`;
  };

  // FIX (2026-07-20): Extract loadList so it can be called after save/delete/load
  // operations to refresh the IDB project list immediately. Previously the list
  // was only loaded once on mount, so newly-saved projects didn't appear until
  // the user navigated away and back.
  const loadList = async () => {
    try {
      const { storage } = await importUtilModule('storage.js', 'Storage');
      const list = await storage.listProjects();
      setBrowserProjects(list.filter(id => id !== 'autosave'));
    } catch (e) {
      console.error('Failed to load IDB project list:', e);
    }
  };

  useEffect(() => {
    loadList();
    fetch('./templates/index.json')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Template catalog unavailable')))
      .then(catalog => setTemplates(catalog.templates || []))
      .catch(error => console.warn('[templates] Failed to load catalog:', error));
    const unsub = events.on('map-changed', () => setUpdateTrigger(t => t + 1));
    const unsubStorage = events.on('storage-changed', () => loadList());
    const unsubLocale = events.on('locale-changed', () => setUpdateTrigger(t => t + 1));

    const broadcastProject = async () => {
      const session = collaborationRef.current;
      if (!session || applyingRemoteRef.current || conflictRef.current) return;
      clearTimeout(broadcastTimerRef.current);
      broadcastTimerRef.current = setTimeout(async () => {
        try {
          await publishLocalSnapshot(session);
          session.publishPresence({
            projectId: state.project.id || null,
            levelId: state.project.activeLevelId || state.map.id,
            status: 'editing'
          });
        } catch (error) {
          console.warn('[collaboration] Failed to publish project:', error);
        }
      }, 800);
    };
    const unsubCollaborationMap = events.on('map-changed', broadcastProject);

    // PIE-03: Global drag-and-drop handlers for project import
    const handleDragOver = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDropActive(true); };
    const handleDragEnter = (e) => { e.preventDefault(); setDropActive(true); };
    const handleDragLeave = (e) => { e.preventDefault(); setDropActive(false); };
    const handleDrop = async (e) => {
      e.preventDefault();
      setDropActive(false);
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      const name = file.name.toLowerCase();
      if (!name.endsWith('.psproj') && !name.endsWith('.json')) {
        setStatus('Please drop a .psproj or .json file.');
        return;
      }
      await importProjectFile(file);
    };
    document.addEventListener('dragover', handleDragOver);
    document.addEventListener('dragenter', handleDragEnter);
    document.addEventListener('dragleave', handleDragLeave);
    document.addEventListener('drop', handleDrop);

    return () => {
      unsub();
      unsubStorage();
      unsubLocale();
      unsubCollaborationMap();
      clearTimeout(broadcastTimerRef.current);
      collaborationRef.current?.close();
      applyRemoteRef.current = null;
      conflictRef.current = null;
      document.removeEventListener('dragover', handleDragOver);
      document.removeEventListener('dragenter', handleDragEnter);
      document.removeEventListener('dragleave', handleDragLeave);
      document.removeEventListener('drop', handleDrop);
    };
  }, []);

  const useTemplate = async (template) => {
    if (state.isDirty && !(await askConfirm(t('project.templateConfirm', 'Replace the current project with this template?'), { okLabel: 'Replace', danger: true }))) return;
    try {
      setStatus(`Loading "${template.name}"...`);
      const data = await loadTemplateProject(template);
      await deserializeMap(remapImportedIds(data), { origin: 'template' });
      const { loadDefaultAssets } = await importUtilModule('assets.js', 'Assets');
      await loadDefaultAssets();
      state.isDirty = false;
      events.emit('sprites-changed');
      events.emit('zoom-changed');
      setStatus(t('status.templateLoaded', 'Template "{name}" loaded.', { name: template.name }));
    } catch (error) {
      console.error('[templates] Failed to load template:', error);
      setStatus(`Template load failed: ${error.message}`);
    }
  };

  const connectCollaboration = async () => {
    if (collaborationRef.current) {
      collaborationRef.current.close();
      collaborationRef.current = null;
      conflictRef.current = null;
      applyRemoteRef.current = null;
      setCollaboration({ session: null, peers: {}, status: t('project.offline', 'Not connected') });
      setStatus(t('status.collaborationStopped', 'Collaboration disconnected.'));
      return;
    }
    if (!isCollaborationSupported()) {
      setStatus(t('status.collaborationUnavailable', 'Live collaboration is unavailable in this host.'));
      return;
    }
    try {
      const applyRemoteSnapshot = async (snapshot, { keepDirty = false } = {}) => {
        applyingRemoteRef.current = true;
        try {
          await deserializeMap(snapshot, { origin: 'remote' });
          // OW27.18: undo snapshots predate the remote state; drop them so undo cannot revert peer work.
          clearHistory();
          const { loadDefaultAssets } = await importUtilModule('assets.js', 'Assets');
          await loadDefaultAssets();
          if (!keepDirty) state.isDirty = false;
          syncedBaseRef.current = JSON.parse(JSON.stringify(snapshot));
          conflictRef.current = null;
          setCollaboration(current => ({ ...current, conflict: null, status: t('project.connected', 'Connected') }));
          setStatus('Remote project update applied.');
        } finally {
          applyingRemoteRef.current = false;
        }
      };
      applyRemoteRef.current = applyRemoteSnapshot;
      // OW27.18: merge a remote snapshot into local edits when no leaf conflicts.
      // Returns false (and leaves state alone) when a human review is needed.
      // Returns { ok, conflictCount, conflicts } so the review UI can name the conflicting paths.
      const mergeRemoteSnapshot = async (remote) => {
        const base = syncedBaseRef.current;
        if (!base) return { ok: false, conflictCount: 0, conflicts: [] };
        try {
          const { mergeSnapshots } = await importUtilModule('project-merge.js', 'ProjectMerge');
          const local = JSON.parse(JSON.stringify(await serializeMap(false)));
          const { merged, conflictCount, conflicts } = mergeSnapshots(base, local, remote);
          if (conflictCount > 0) return { ok: false, conflictCount, conflicts };
          await applyRemoteSnapshot(merged, { keepDirty: true });
          collaborationRef.current?.publishSnapshot(merged);
          setStatus('Merged remote changes with your edits.');
          return { ok: true, conflictCount: 0, conflicts: [] };
        } catch (error) {
          console.warn('[collaboration] Merge failed; asking for review instead:', error);
          return { ok: false, conflictCount: 0, conflicts: [] };
        }
      };
      const session = await startCollaboration({
        onRemoteSnapshot: async (snapshot, senderId) => {
          if (applyingRemoteRef.current) return;
          const merge = state.isDirty ? await mergeRemoteSnapshot(snapshot) : null;
          if (merge?.ok) return;
          if (state.isDirty) {
            const review = { snapshot, senderId, conflictCount: merge?.conflictCount || 0, conflicts: merge?.conflicts || [] };
            conflictRef.current = review;
            setCollaboration(current => ({
              ...current,
              conflict: review,
              status: 'Remote changes waiting for review'
            }));
            setStatus('Remote changes detected. Review the collaboration conflict before continuing.');
            return;
          }
          await applyRemoteSnapshot(snapshot);
        },
        onPresence: ({ peers }) => {
          setCollaborationOverlay({ peers: peers || {}, selfId: getCollaborationSession()?.clientId ?? null });
          setCollaboration(current => ({ ...current, peers: peers || {} }));
        },
        onStatus: (status) => {
          setCollaboration(current => ({ ...current, status }));
        }
      });
      collaborationRef.current = session;
      conflictRef.current = null;
      setCollaboration({ session, peers: session.peers || {}, conflict: null, status: t('project.connected', 'Connected') });
      if (!session.room.roomState?.platformerStudio?.snapshot) {
        await publishLocalSnapshot(session);
      }
      session.publishPresence({
        projectId: state.project.id || null,
        levelId: state.project.activeLevelId || state.map.id,
        status: 'editing',
        overworldNodeId: getCollaborationOverlay().selectedNodeId ?? null
      });
      setStatus(t('status.collaborationStarted', 'Collaboration connected.'));
    } catch (error) {
      console.error('[collaboration] Failed to connect:', error);
      setStatus(t('status.collaborationFailed', 'Could not connect to collaboration room.'));
    }
  };

  const handleSaveBrowser = async () => {
    const { storage } = await importUtilModule('storage.js', 'Storage');
    const id = state.project.id || nextId();
    commit('PROJECT_SET_ID', id);
    const revision = state.revision;
    const data = await serializeMap(true);
    await storage.saveProject(id, data);
    if (state.revision === revision) state.isDirty = false;
    await loadList();
    setStatus(`Project "${state.project.name}" saved.${state.revision === revision ? '' : ' Newer edits are still unsaved.'}`);
    setUpdateTrigger(t => t + 1);
    // Emit event so other components (if any) can refresh too.
    events.emit('storage-changed');
  };

  const duplicateLevel = level => {
    const duplicate = remapImportedIds({ project: { levels: [level] } }).project.levels[0];
    duplicate.name = `${level.name} Copy`;
    commit('LEVEL_ADD', duplicate);
    events.emit('map-changed');
    setStatus(`Duplicated level as "${duplicate.name}".`);
  };

  const handleNewLevel = async () => {
    const name = await askText('Level name:', `Level ${state.project.levels.length + 1}`);
    if (!name) return;
    const newLvl = {
      id: nextId(), name, width: 40, height: 15, tileSize: 32, bgColor: state.themeConfig.editorBg || '#008EFD',
      layers: [], entities: [], narrativeNodes: [], variables: {}, levelMusicId: null
    };
    const data = () => Array.from({ length: 15 }, () => new Array(40).fill(null));
    newLvl.layers = [
      { id: nextId(), name: 'Background 3', visible: true, type: 'tile', solid: false, data: data(), scrollSpeedX: 0.2, scrollSpeedY: 1, placementMode: 'grid' },
      { id: nextId(), name: 'Background 2', visible: true, type: 'tile', solid: false, data: data(), scrollSpeedX: 0.5, scrollSpeedY: 1, placementMode: 'grid' },
      { id: nextId(), name: 'Background 1', visible: true, type: 'tile', solid: false, data: data(), scrollSpeedX: 0.8, scrollSpeedY: 1, placementMode: 'grid' },
      { id: nextId(), name: 'Foreground', visible: true, type: 'tile', solid: true, data: data(), scrollSpeedX: 1, scrollSpeedY: 1, placementMode: 'grid' },
      { id: nextId(), name: 'Entities', visible: true, type: 'entity', solid: false, data: data(), scrollSpeedX: 1, scrollSpeedY: 1, placementMode: 'grid' }
    ];
    commit('LEVEL_ADD', newLvl);
    events.emit('map-changed');
  };

  const updateHud = (key, val) => {
    commit('HUD_CONFIG_UPDATE', { [key]: val });
  };

  return html`
    <div class="tab-container" style="max-width:1000px">
      <div class="tab-header">
        <h2>${t('project.title', 'Project Studio')}</h2>
        <div style="display:flex; gap:8px; flex-wrap: wrap;">
          <button class="hdr-btn accent" onClick=${handleSaveBrowser}>\u{1F4BE} ${t('project.saveBrowser', 'Save to Browser')}</button>
          <button class="hdr-btn" onClick=${downloadProjectAsPsproj}>\u{1F4E4} ${t('project.download', 'Download .psproj')}</button>
          <input ref=${fileInputRef} type="file" accept=".psproj,.json" style="display:none" onChange=${async (e) => { const f = e.target.files?.[0]; if (f) await importProjectFile(f); e.target.value = ''; }} />
          <button class="hdr-btn" onClick=${() => fileInputRef.current?.click()}>\u{1F4E5} ${t('project.import', 'Import Project')}</button>
          <input ref=${levelImportRef} type="file" accept=".psproj,.json" style="display:none" onChange=${async (e) => { const f = e.target.files?.[0]; if (f) await importLevelsFromFile(f); e.target.value = ''; }} />
          <button class="hdr-btn" onClick=${() => levelImportRef.current?.click()}>\u{1F4C2} ${t('project.importLevels', 'Import Levels')}</button>
        </div>
      </div>
      
      <!-- PIE-03: Drag-and-drop zone overlay -->
      ${dropActive ? html`
        <div
          style="position:fixed; inset:0; z-index:9999; background:rgba(0,170,255,0.1); border:4px dashed var(--accent); display:flex; align-items:center; justify-content:center; pointer-events:none;"
        >
          <div style="background:var(--surface2); padding:24px 48px; border-radius:12px; font-size:18px; color:var(--accent); font-weight:600;">
            Drop .psproj or .json file here
          </div>
        </div>
      ` : null}
      
      <div style="display:flex; flex-wrap:wrap; gap:24px;">
        <div style="flex: 1 1 450px; display:flex; flex-direction:column; gap:20px;">

          <div style="background:var(--surface2); border:1px solid var(--border); border-radius:8px; padding:16px;">
            <h3 style="margin-bottom:12px; font-size:11px; text-transform:uppercase; color:var(--text-dim);">${t('project.templateGallery', 'Template Gallery')}</h3>
            ${templates.length === 0
              ? html`<div style="font-size:11px; color:var(--text-dim);">${t('project.noTemplates', 'No templates available.')}</div>`
              : html`<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:8px;">
                ${templates.map(template => html`
                  <button class="small-btn" style="text-align:left; min-height:64px; padding:10px;" onClick=${() => useTemplate(template)}>
                    <strong style="display:block; color:var(--text);">${template.name}</strong>
                    <span style="display:block; margin-top:4px; white-space:normal; color:var(--text-dim); font-size:10px;">${template.description}</span>
                  </button>
                `)}
              </div>`}
          </div>

          <div style="background:var(--surface2); border:1px solid var(--border); border-radius:8px; padding:16px;">
            <div style="display:flex; align-items:center; gap:8px;">
              <h3 style="margin:0; font-size:11px; text-transform:uppercase; color:var(--text-dim);">${t('project.collaboration', 'Live Collaboration')}</h3>
              <span style="margin-left:auto; font-size:10px; color:var(--text-dim);">${collaboration.status}</span>
            </div>
            <div style="display:flex; align-items:center; gap:8px; margin-top:10px;">
              <button class="small-btn ${collaboration.session ? 'danger' : 'accent'}" onClick=${connectCollaboration}>
                ${collaboration.session ? t('project.disconnect', 'Disconnect') : t('project.connect', 'Connect')}
              </button>
              ${collaboration.session && html`<span style="font-size:10px; color:var(--text-dim);">${t('project.peers', '{count} collaborator(s) connected', { count: Math.max(0, Object.keys(collaboration.peers || {}).length - 1) })}</span>`}
            </div>
            ${collaboration.conflict && html`
              <div role="alert" style="margin-top:10px;padding:10px;border:1px solid #d89b32;background:rgba(216,155,50,.12);border-radius:5px;font-size:11px;">
                <strong>Remote changes need review</strong>
                <div style="color:var(--text-dim);margin:4px 0 8px;">Your local edits are preserved until you choose how to resolve this snapshot.</div>
                ${collaboration.conflict.conflicts?.length > 0 && html`
                  <div style="color:var(--text-dim);margin:0 0 8px;">
                    ${collaboration.conflict.conflictCount} conflicting field${collaboration.conflict.conflictCount === 1 ? '' : 's'}:
                    <ul style="margin:4px 0 0 14px;padding:0;max-height:120px;overflow:auto;">
                      ${collaboration.conflict.conflicts.map(path => html`<li><code>${path}</code></li>`)}
                    </ul>
                  </div>
                `}
                <div style="display:flex;gap:5px;">
                  <button class="small-btn accent" onClick=${() => applyRemoteRef.current?.(collaboration.conflict.snapshot)}>Accept remote</button>
                  <button class="small-btn" onClick=${async () => {
                    conflictRef.current = null;
                    setCollaboration(current => ({ ...current, conflict: null, status: t('project.connected', 'Connected') }));
                    const session = collaborationRef.current;
                    if (session) await publishLocalSnapshot(session);
                    setStatus('Kept local edits and published them to collaborators.');
                  }}>Keep local</button>
                </div>
              </div>
            `}
          </div>
          
          <div class="project-settings" style="background:var(--surface2); border:1px solid var(--border); border-radius:8px; padding:16px;">
            <h3 style="margin-bottom:12px; font-size:11px; text-transform:uppercase; color:var(--text-dim);">${t('project.configuration', 'Project Configuration')}</h3>
            <div class="prop-row">
              <label style="flex: 0 0 60px;">Name</label>
              <input type="text" value=${state.project.name} onInput=${e => { commit('PROJECT_RENAME', e.target.value); }} style="flex:1;" />
            </div>
            <div class="prop-row" style="margin-top:8px;">
              <label style="flex: 0 0 80px; font-size:11px; color:var(--text-dim);">Export Zoom</label>
              <select value=${state.project.exportZoom || 1} onChange=${e => { commit('EXPORT_ZOOM_UPDATE', parseFloat(e.target.value)); }} style="flex:1;">
                <option value="0.5">0.5\u00D7 (240\u00D7135)</option>
                <option value="1">1\u00D7 (480\u00D7270)</option>
                <option value="1.5">1.5\u00D7 (720\u00D7405)</option>
                <option value="2">2\u00D7 (960\u00D7540)</option>
                <option value="3">3\u00D7 (1440\u00D7810)</option>
                <option value="4">4\u00D7 (1920\u00D71080)</option>
              </select>
            </div>
            <p style="font-size:10px; color:var(--text-dim); margin-top:4px;">Controls the canvas resolution of the exported game.</p>
            <div class="prop-row" style="margin-top:12px;">
              <label style="flex: 0 0 80px; font-size:11px; color:var(--text-dim);">Asset Scaling</label>
              <select
                value=${state.project.rescaleMode || 'nearest'}
                onChange=${e => { commit('RESCALE_MODE_UPDATE', e.target.value); }}
                style="flex:1;"
              >
                <option value="nearest">Nearest Neighbor (pixel crisp)</option>
                <option value="bicubic">Bicubic (smooth)</option>
              </select>
            </div>
            <p style="font-size:10px; color:var(--text-dim); margin-top:4px;">Used when assets and entities are resized to the level grid, including the game preview.</p>
            <div class="prop-row" style="margin-top:12px;">
              <label style="display:flex; align-items:center; gap:8px; font-size:12px; cursor:pointer;">
                <input type="checkbox" checked=${state.project.bobCollectibles} onChange=${e => { commit('BOB_COLLECTIBLES_UPDATE', e.target.checked); }} />
                Bobbing Collectibles
              </label>
            </div>
          </div>

          <${InteractionSheets} />

          <${DefaultEffectsSheets} />

          <div style="background:var(--surface2); border:1px solid var(--border); border-radius:8px; padding:16px;">
            <h3 style="margin-bottom:12px; font-size:11px; text-transform:uppercase; color:var(--text-dim);">HUD & UI Editor</h3>
            <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:12px;">
               <label style="display:flex; align-items:center; gap:8px; font-size:12px;">
                 <input type="checkbox" checked=${hud.showLives} onChange=${e => updateHud('showLives', e.target.checked)} /> Show Lives
               </label>
               <label style="display:flex; align-items:center; gap:8px; font-size:12px;">
                 <input type="checkbox" checked=${hud.showHearts} onChange=${e => updateHud('showHearts', e.target.checked)} /> Show Health
               </label>
               <label style="display:flex; align-items:center; gap:8px; font-size:12px;">
                 <input type="checkbox" checked=${hud.showCoins} onChange=${e => updateHud('showCoins', e.target.checked)} /> Show Coins
               </label>
               <label style="display:flex; align-items:center; gap:8px; font-size:12px;">
                 <input type="checkbox" checked=${hud.showKeys} onChange=${e => updateHud('showKeys', e.target.checked)} /> Show Keys
               </label>
               <label style="display:flex; align-items:center; gap:8px; font-size:12px;">
                 <input type="checkbox" checked=${hud.showGems !== false} onChange=${e => updateHud('showGems', e.target.checked)} /> Show Gems
               </label>
               <label style="display:flex; align-items:center; gap:8px; font-size:12px;">
                 <input type="checkbox" checked=${hud.showLevelNumber === true} onChange=${e => updateHud('showLevelNumber', e.target.checked)} /> Show Level Number
               </label>
               <label style="display:flex; align-items:center; gap:8px; font-size:12px;">
                 <input type="checkbox" checked=${hud.trackTime === true} onChange=${e => updateHud('trackTime', e.target.checked)} /> Show Elapsed Time
               </label>
               <label style="display:flex; align-items:center; gap:8px; font-size:12px;">
                 <input type="checkbox" checked=${hud.showPowerup === true} onChange=${e => updateHud('showPowerup', e.target.checked)} /> Show Active Powerup
               </label>
            </div>
            <div style="margin-top:12px;">
              <div class="prop-row">
                <label>HUD Style</label>
                <select value=${hud.hudStyle || 'top-left-column'} onChange=${e => updateHud('hudStyle', e.target.value)}>
                  <option value="top-left-column">Top Left aligned column</option>
                  <option value="top-right-column">Top-Right aligned column</option>
                  <option value="bottom-row">Bottom-Horizontal Row</option>
                  <option value="top-row">Top-Horizontal Row</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
            </div>
            <div style="margin-top:12px;">
              <div class="prop-row">
                <label>Health HUD Style</label>
                <select value=${hud.healthHudStyle || 'kenney-platformer-1.1'} onChange=${e => updateHud('healthHudStyle', e.target.value)}>
                  ${Object.entries(HEALTH_HUD_STYLES).map(([value, style]) => html`<option value=${value}>${style.label}</option>`)}
                </select>
              </div>
              <div aria-label="Health HUD preview: full, half, empty" style="display:flex;align-items:center;gap:8px;padding:8px 0 12px;">
                ${hudTilePreview(heartStyle.sheet, heartStyle.full, 'Full heart')}
                ${hudTilePreview(heartStyle.sheet, heartStyle.half, 'Half heart')}
                ${hudTilePreview(heartStyle.sheet, heartStyle.empty, 'Empty heart')}
              </div>
              <div class="prop-row">
                <label>Coin HUD Style</label>
                <select value=${hud.coinHudStyle || 'kenney-platformer-1.1'} onChange=${e => updateHud('coinHudStyle', e.target.value)}>
                  ${Object.entries(COIN_HUD_STYLES).map(([value, style]) => html`<option value=${value}>${style.label}</option>`)}
                </select>
              </div>
              <div aria-label="Coin HUD preview" style="display:flex;align-items:center;gap:8px;padding:8px 0 12px;">
                ${hudTilePreview(coinStyle.sheet, coinStyle.tile, 'Coin')}
              </div>
              <div class="prop-row">
                <label>Lives Sprite</label>
                <select value=${hud.livesSprite ?? ''} onChange=${e => updateHud('livesSprite', e.target.value)}>
                  <option value="">Blank</option>
                  ${(state.sprites.find(s => s.id === 'default-hud')?.tiles || []).filter(t => t.id.startsWith('hud_player')).map(t => html`<option value=${t.id}>${t.id}</option>`)}
                  ${state.sprites.flatMap(s => s.tiles || []).filter(t => t.id === 'Stomper_Player_run1').map(t => html`<option value=${t.id}>${t.id}</option>`)}
                </select>
              </div>
              <div aria-label="Lives preview" style="display:flex;align-items:center;gap:8px;padding:8px 0 12px;">
                ${hudTilePreview('default-hud', hud.livesSprite ?? 'hud_player_beige', 'Lives')}
              </div>
              <div class="prop-row">
                <label>Gem Empty</label>
                <select value=${hud.gemEmptySprite || 'Stomper_Object_gems_gem-empty'} onChange=${e => updateHud('gemEmptySprite', e.target.value)}>
                  ${(state.sprites.find(s => s.id === 'stomper-objects')?.tiles || []).filter(t => t.id === 'Stomper_Object_gems_gem-empty').map(t => html`<option value=${t.id}>${t.id}</option>`)}
                </select>
              </div>
              <div aria-label="Gem Empty preview" style="display:flex;align-items:center;gap:8px;padding:8px 0 12px;">
                ${hudTilePreview('stomper-objects', hud.gemEmptySprite || 'Stomper_Object_gems_gem-empty', 'Gem Empty')}
              </div>
              <div class="prop-row">
                <label>Gem Taken</label>
                <select value=${hud.gemTakenSprite || 'Stomper_Object_gems_gem-taken'} onChange=${e => updateHud('gemTakenSprite', e.target.value)}>
                  ${(state.sprites.find(s => s.id === 'stomper-objects')?.tiles || []).filter(t => t.id === 'Stomper_Object_gems_gem-taken').map(t => html`<option value=${t.id}>${t.id}</option>`)}
                </select>
              </div>
              <div aria-label="Gem Taken preview" style="display:flex;align-items:center;gap:8px;padding:8px 0 12px;">
                ${hudTilePreview('stomper-objects', hud.gemTakenSprite || 'Stomper_Object_gems_gem-taken', 'Gem Taken')}
              </div>
            </div>
          </div>

          <div style="background:var(--surface2); border:1px solid var(--border); border-radius:8px; padding:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
              <h3 style="font-size:11px; text-transform:uppercase; color:var(--text-dim);">${t('project.levelLibrary', 'Level Library')}</h3>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="small-btn" onClick=${() => downloadMapFile()}>Save Map</button>
                <input ref=${mapImportRef} type="file" accept=".psmap,.json" style="display:none" onChange=${async e => { const file = e.target.files?.[0]; if (file) await importMapAsLevel(file); e.target.value = ''; }} />
                <button class="small-btn" onClick=${() => mapImportRef.current?.click()}>Import Map as Level</button>
                <button class="small-btn accent" onClick=${handleNewLevel}>${t('project.addLevel', '+ Add Level')}</button>
              </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:6px;">
              ${state.project.levels.map(lvl => html`
                <div style=${`display:flex; align-items:center; gap:10px; padding:10px; background:var(--surface3); border:1px solid ${state.project.activeLevelId === lvl.id ? 'var(--accent)' : 'var(--border)'}; border-radius:6px;`}>
                  <div style="flex:1;">
                    <div style="font-weight:600; font-size:13px;">${lvl.name}</div>
                    <div style="font-size:10px; color:var(--text-dim);">${lvl.width}x${lvl.height} tiles</div>
                    <label style="display:flex;align-items:center;gap:8px;margin-top:7px;font-size:10px;color:var(--text-dim);">
                      Cutscene after this level
                      <select value=${lvl.cutsceneRecordingId || ''}
                        onChange=${e => {
                          commit('LEVEL_CUTSCENE_UPDATE', { levelId: lvl.id, recordingId: e.target.value || null });
                          events.emit('map-changed');
                        }}>
                        <option value="">None</option>
                        ${(state.project.recordings || [])
                          .map(recording => html`<option value=${recording.id}>${recording.name}</option>`)}
                      </select>
                    </label>
                  </div>
                  <div style="display:flex; gap:4px; flex-wrap:wrap; justify-content:flex-end;">
                    <button class="small-btn" disabled=${state.project.activeLevelId === lvl.id} onClick=${() => commit('LEVEL_SWITCH', lvl.id)}>Switch</button>
                    <button class="small-btn" onClick=${() => duplicateLevel(lvl)}>Duplicate</button>
                    <button class="small-btn" onClick=${async () => {
                      const n = await askText('Rename:', lvl.name);
                      if (n) {
                        commit('LEVEL_RENAME', { id: lvl.id, name: n });
                        events.emit('map-changed');
                      }
                    }}>Rename</button>
                    <button class="small-btn danger" onClick=${() => runExclusive(`level-delete:${lvl.id}`, async () => {
                      if (await askConfirm('Delete level?', { okLabel: 'Delete', danger: true })) {
                        commit('LEVEL_DELETE', lvl.id);
                        events.emit('map-changed');
                      }
                    })}>\u2715</button>
                  </div>
                </div>
              `)}
            </div>
          </div>
        </div>

        <div style="flex: 1 1 350px; display:flex; flex-direction:column; gap:20px;">
           <div style="background:var(--surface2); border:1px solid var(--border); border-radius:8px; padding:16px;">
             <h3 style="margin-bottom:12px; font-size:11px; text-transform:uppercase; color:var(--text-dim);">${t('project.savedProjects', 'Local Storage (IDB)')}</h3>
             <div style="display:flex; flex-direction:column; gap:6px;">
               ${browserProjects.length === 0 ? html`<div style="text-align:center; padding:12px; font-size:11px; color:var(--text-dim);">${t('project.noSavedProjects', 'No saved projects found.')}</div>` : browserProjects.map(id => html`
                 <div style="display:flex; justify-content:space-between; align-items:center; padding:8px; background:var(--surface3); border-radius:4px;">
                    <span style="font-size:12px;">${id === state.project.id ? '\u2B50 ' : ''}${id}</span>
                    <div style="display:flex; gap:4px;">
                      <button class="small-btn" onClick=${async () => { if (!(await askConfirm('Load?', { okLabel: 'Load' }))) return; const {storage}=await importUtilModule('storage.js', 'Storage'); const recovery = await storage.loadProjectRecovering(id); if (recovery.status === 'missing' || recovery.status === 'damaged') { events.emit('ui-set-status', recovery.status === 'missing' ? 'That project no longer exists.' : 'This project failed its integrity check and was set aside. It was not loaded.'); return; } if (recovery.status === 'recovered' && !(await askConfirm('The saved copy is damaged. Load the last good copy instead?', { okLabel: 'Load last good copy' }))) return; const {loadDefaultAssets}=await importUtilModule('assets.js', 'Assets'); await deserializeMap(recovery.data, { origin: 'restore' }); await loadDefaultAssets(); await loadList(); setUpdateTrigger(t=>t+1); events.emit('sprites-changed'); events.emit('zoom-changed'); events.emit('layer-changed'); }}>Load</button>
                      <button class="small-btn danger" onClick=${async () => { if (await askConfirm('Delete?', { okLabel: 'Delete', danger: true })) { const {storage}=await importUtilModule('storage.js', 'Storage'); await storage.deleteProject(id); await loadList(); setUpdateTrigger(t=>t+1); } }}>\u2715</button>
                    </div>
                 </div>
               `)}
             </div>
           </div>

           <div style="background:var(--surface2); border:1px solid var(--border); border-radius:8px; padding:16px;">
             <h3 style="margin-bottom:12px; font-size:11px; text-transform:uppercase; color:var(--text-dim);">Theme Customizer</h3>
             <div style="display:flex; flex-direction:column; gap:8px;">
               ${['accent', 'surface', 'bg', 'text'].map(p => html`
                 <div class="prop-row">
                   <label style="text-transform:capitalize;">${p}</label>
                   <input type="color" value=${state.themeConfig[p]} onInput=${e => { commit('THEME_UPDATE', {[p]: e.target.value}); }} />
                 </div>
               `)}
             </div>
           </div>
        </div>
      </div>
    </div>
  `;
}
