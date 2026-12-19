import { html, useState } from '../utils/vdom.js';
import {
  state,
  commit,
  serializeMap,
  getTileIdFromIndex,
  validateOverworld,
  getCommitLog
} from './state.js';
import { validateExportData } from '../utils/export-validation.js';
import { runOverworldRegressionSuite } from '../utils/overworld-regression.js';
import { events } from '../utils/events.js';
import { buildFocusIndex, resolveDiagnosticFocus } from './diagnostic-focus.js';
import { getAssetDiagnostics } from '../utils/asset-diagnostics.js';

function issueTarget(issue) {
  return issue.tileId || issue.nodeId || issue.layerId || issue.edgeId || issue.entityId || issue.levelId || '';
}

/** Opens the owning view and selects the object; returns a status message. */
export function focusDiagnosticIssue(issue) {
  const index = buildFocusIndex({
    overworld: state.overworld,
    layers: state.map?.layers,
    entities: state.map?.entities,
    levels: state.project?.levels,
    sprites: state.sprites
  });
  const plan = resolveDiagnosticFocus(issue, index);
  if (plan.action === 'none') {
    events.emit('ui-set-status', plan.reason);
    return plan;
  }
  if (plan.view) events.emit('ui-request-view', plan.view);
  if (plan.action === 'node') {
    events.emit('overworld-focus-node', plan.id);
  } else if (plan.action === 'layer') {
    events.emit('layer-focus', plan.id);
  } else if (plan.action === 'entity') {
    const entity = index.entities.get(plan.id);
    const layerIndex = state.map.layers.findIndex(layer => layer.type === 'entity' || layer.type === 'entities');
    if (layerIndex >= 0) {
      state.activeLayerIndex = layerIndex;
      events.emit('layer-changed');
    }
    state.selectedObject = entity;
    events.emit('selection-changed', entity);
    events.emit('canvas-center-on', { x: (entity.x + 0.5) * state.map.tileSize, y: (entity.y + 0.5) * state.map.tileSize });
  } else if (plan.action === 'tile') {
    state.selectedTile = index.tiles.get(plan.id);
    events.emit('tile-selected', state.selectedTile);
  } else if (plan.action === 'level') {
    commit('LEVEL_SWITCH', plan.id);
  }
  events.emit('ui-set-status', `Focused ${plan.label}${plan.reason ? '. ' + plan.reason : ''}`);
  return plan;
}

export function DiagnosticsPanel() {
  const [format, setFormat] = useState('html-modular');
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const runDiagnostics = async () => {
    setRunning(true);
    setError('');
    try {
      const data = await serializeMap(false);
      const knownTileIds = state.sprites.flatMap(sprite => (sprite.tiles || []).map(tile => tile.id));
      const exportResult = validateExportData({
        mapData: data,
        knownTileIds,
        format,
        decodeTileId: getTileIdFromIndex
      });
      const overworldIssues = validateOverworld(state.overworld)
        .map(issue => ({ ...issue, source: 'overworld' }));
      const regression = runOverworldRegressionSuite();
      setResult({
        issues: [...getAssetDiagnostics(), ...overworldIssues, ...exportResult.issues],
        commands: getCommitLog().reverse(),
        regression,
        ranAt: new Date()
      });
    } catch (err) {
      console.error('Diagnostics failed:', err);
      setResult(null);
      setError(err?.message || String(err));
    } finally {
      setRunning(false);
    }
  };

  const issues = result?.issues || [];
  const errors = issues.filter(issue => issue.severity === 'error');
  const warnings = issues.filter(issue => issue.severity === 'warning');
  const focusIndex = buildFocusIndex({
    overworld: state.overworld,
    layers: state.map?.layers,
    entities: state.map?.entities,
    levels: state.project?.levels,
    sprites: state.sprites
  });
  const focusPlans = issues.map(issue => resolveDiagnosticFocus(issue, focusIndex));

  return html`
    <div class="diagnostics-panel tab-container">
      <div class="tab-header">
        <div>
          <h2>Diagnostics</h2>
          <p class="diagnostics-subtitle">Validate document structure, references, assets, and export readiness.</p>
        </div>
        <div class="diagnostics-actions">
          <label>Export profile
            <select value=${format} onChange=${event => setFormat(event.target.value)}>
              <option value="html-self-contained">HTML / JS (single file)</option>
              <option value="html-modular">HTML / JS (modular)</option>
              <option value="rust">Rust / Cargo project</option>
              <option value="wasm">WebAssembly / Rust build package</option>
              <option value="lua">LÖVE / Lua</option>
            </select>
          </label>
          <button class="hdr-btn accent" disabled=${running} onClick=${runDiagnostics}>
            ${running ? 'Checking…' : 'Run Diagnostics'}
          </button>
        </div>
      </div>
      ${error ? html`
        <div class="diagnostics-empty" role="alert">Diagnostics could not finish: ${error}</div>
      ` : !result ? html`
        <div class="diagnostics-empty">Run diagnostics to inspect the active project.</div>
      ` : html`
        <div class="diagnostics-summary" role="status">
          <span class=${errors.length ? 'diagnostic-count error' : 'diagnostic-count'}>${errors.length} errors</span>
          <span class=${warnings.length ? 'diagnostic-count warning' : 'diagnostic-count'}>${warnings.length} warnings</span>
          <span class="diagnostics-time">${result.ranAt.toLocaleTimeString()}</span>
        </div>
        ${issues.length ? html`
          <div class="diagnostics-list">
            ${issues.map((issue, index) => {
              const plan = focusPlans[index];
              const actionable = plan.action !== 'none';
              return html`
              <button class=${`diagnostic-row ${issue.severity || 'warning'} ${actionable ? '' : 'non-actionable'}`}
                disabled=${!actionable}
                onClick=${() => focusDiagnosticIssue(issue)}
                title=${[issue.source, issue.message, actionable ? `Focus ${plan.label}` : plan.reason].filter(Boolean).join('\n')}>
                <span class="diagnostic-severity">${(issue.severity || 'warning').toUpperCase()}</span>
                <span class="diagnostic-code">${issue.code || 'unknown'}</span>
                <span class="diagnostic-target">${issue.message || issueTarget(issue) || plan.reason}</span>
                <span class="diagnostic-index">#${index + 1}</span>
              </button>
            `;})}
          </div>
        ` : html`
          <div class="diagnostics-success">No document or export issues found.</div>
        `}
        <details class="diagnostics-commands">
          <summary>Command log (${result.commands.length} recent)</summary>
          <p class="diagnostics-subtitle">Newest first. Blocked, failed, and untracked commands are marked; tracked commands are undoable.</p>
          <div class="diagnostics-list">
            ${result.commands.map((entry, index) => html`
              <div class=${`diagnostic-row ${entry.error ? 'error' : entry.blocked ? 'warning' : 'info'} non-actionable`}
                title=${entry.error || (entry.blocked ? 'Blocked: the document was not changed' : '')}>
                <span class="diagnostic-severity">${entry.error ? 'FAILED' : entry.blocked ? 'BLOCKED' : entry.tracked ? 'UNDO' : 'SYSTEM'}</span>
                <span class="diagnostic-code">${entry.action}</span>
                <span class="diagnostic-target">rev ${entry.revision}${entry.coalesced ? ' · merged' : ''}</span>
                <span class="diagnostic-index">#${result.commands.length - index}</span>
              </div>
            `)}
          </div>
        </details>
        <div class=${`diagnostics-regression ${result.regression.ok ? 'passed' : 'failed'}`}>
          Overworld regression checks: ${result.regression.passed} passed,
          ${result.regression.failed} failed.
        </div>
      `}
    </div>
  `;
}
