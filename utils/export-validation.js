/**
 * Export preflight helpers.
 *
 * These functions deliberately accept serialized data and plain tile-id sets
 * so they can be reused by the browser exporter, fixture checks, and future
 * command-line validation without importing editor state.
 */

import { directorIssues } from './director-validation.js';
import { sceneInterfaces } from './scene-assets.js';
import { narrativeStyleRefs } from './narrative-style.js';
import { collectExportSubtypeIssues } from './export-subtypes.js';

export const EXPORT_PROFILES = {
  'html-self-contained': {
    label: 'HTML / JS (single file)',
    description: 'One index.html with inlined runtime, atlas, and sound data.',
    capabilities: { externalFiles: false, overworld: true, customScripts: true }
  },
  'html-modular': {
    label: 'HTML / JS (modular)',
    description: 'Separate runtime modules and asset files for hosting/editing.',
    capabilities: { externalFiles: true, overworld: true, customScripts: true }
  },
  lua: {
    label: 'LÖVE / Lua',
    description: 'Lua runtime with documented parity warnings for approximations.',
    capabilities: { externalFiles: true, overworld: 'review', customScripts: 'review' }
  },
  rust: {
    label: 'Rust / Cargo project',
    description: 'Buildable Macroquad project with a starter runtime and explicit parity limitations.',
    capabilities: { externalFiles: true, overworld: false, customScripts: false, audio: false }
  },
  wasm: {
    label: 'WebAssembly / Rust build package',
    description: 'Macroquad browser shell and Rust source; build game.wasm with the included script.',
    capabilities: { externalFiles: true, overworld: false, customScripts: false, audio: false }
  }
};

function isTileGrid(/** @type {any} */ layer, /** @type {any} */ width, /** @type {any} */ height) {
  if (layer?.data instanceof Int32Array) return layer.data.length === width * height;
  return Array.isArray(layer?.data) &&
    layer.data.length === height &&
    layer.data.every((/** @type {any} */ row) => Array.isArray(row) && row.length === width);
}

function eachTileId(/** @type {any} */ document, /** @type {any} */ callback, decodeTileId = (/** @type {any} */ value) => value) {
  if (!document) return;
  const width = Math.max(0, Number(document.width) || 0);
  const height = Math.max(0, Number(document.height) || 0);
  for (const layer of document.layers || []) {
    if (layer.type !== 'tile') continue;
    if (layer.data instanceof Int32Array) {
      // Serialized exports normally contain rows. Accept typed arrays too so
      // preflight can run before serialization in a preview path.
      for (const value of layer.data) if (value) callback(decodeTileId(value), layer);
    } else {
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const value = layer.data?.[y]?.[x];
          // Serialized documents contain string IDs while live worker
          // documents may contain integer tile indices. Do not pass an
          // already-decoded string through the integer decoder.
          if (value) callback(typeof value === 'number' ? decodeTileId(value) : value, layer);
        }
      }
    }
  }
}

export function collectReferencedTileIds(/** @type {any} */ mapData, decodeTileId = (/** @type {any} */ value) => value) {
  const ids = new Set();
  const styleIds = new Set((mapData?.project?.levels || []).filter((/** @type {any} */ l) => l.director?.enabled).flatMap((/** @type {any} */ l) => (l.director?.directions || []).filter((/** @type {any} */ d) => d.type === 'speak').map((/** @type {any} */ d) => d.styleId)));
  // PR52.5: styled narrative boxes pull their interface tiles into the atlas too.
  for (const id of narrativeStyleRefs(mapData?.project?.levels).styleIds) styleIds.add(id);
  for (const style of sceneInterfaces(mapData?.project).filter(s => styleIds.has(s.id))) for (const id of Object.values(style.slots)) ids.add(id);
  const addDocument = (/** @type {any} */ document) => {
    eachTileId(document, (/** @type {any} */ id) => { if (id) ids.add(id); }, decodeTileId);
    for (const entity of document?.entities || []) {
      if (entity.tileId) ids.add(entity.tileId);
      if (entity.props?.tileId) ids.add(entity.props.tileId);
      for (const part of entity.props?.kenneyPixelPlatformerParts || []) {
        if (part.tileId) ids.add(part.tileId);
      }
      for (const key of [
        'tileIdLeft', 'tileIdRight', 'tileIdPressed', 'tileIdReady',
        'kenney16DoorTopTileId', 'kenney16PlayerTopTileId',
        'kenneyPixelPlatformerSpentTileId', 'kenneyPixelPlatformerUnlockedTileId',
        'kenneyPixelPlatformerSprungTileId', 'kenneyPixelPlatformerSwitchReadyTileId',
        'kenneyPixelPlatformerSwitchPressedTileId', 'kenneyPixelPlatformerLadderTopTileId',
        'kenneyPixelPlatformerLadderMiddleTileId', 'kenneyPixelPlatformerSpikeTileId', 'kenney16ChainTileId', 'kenney16ChainSpikeTileId'
      ]) {
        const tileId = entity.props?.[key];
        if (tileId) ids.add(tileId);
      }
      for (const tileId of entity.props?.kenneyPixelPlatformerBreakParticles || []) {
        if (tileId) ids.add(tileId);
      }
    }
    for (const node of document?.narrativeNodes || []) {
      if (node.portraitTileId) ids.add(node.portraitTileId);
    }
    for (const prefab of document?.prefabs || []) {
      for (const cell of prefab.cells || []) if (cell.tileId) ids.add(cell.tileId);
    }
  };

  for (const level of mapData?.project?.levels || []) addDocument(level);
  addDocument(mapData?.overworld);
  for (const frames of Object.values(mapData?.tileAnimations || {})) {
    for (const frame of frames || []) {
      const id = typeof frame === 'object' ? frame?.id : frame;
      if (id) ids.add(id);
    }
  }
  for (const states of Object.values(mapData?.entityAnimations || {})) {
    for (const frames of Object.values(states || {})) {
      for (const frame of frames || []) {
        const id = typeof frame === 'object' ? frame?.id : frame;
        if (id) ids.add(id);
      }
    }
  }
  return ids;
}

function inspectDocument(/** @type {any} */ document, /** @type {any} */ kind, /** @type {any} */ issues) {
  if (!document) return;
  const width = Number(document.width);
  const height = Number(document.height);
  if (!Number.isInteger(width) || width < 1) {
    issues.push({ severity: 'error', code: 'invalid-width', kind });
  }
  if (!Number.isInteger(height) || height < 1) {
    issues.push({ severity: 'error', code: 'invalid-height', kind });
  }
  if (!Number.isInteger(Number(document.tileSize)) || Number(document.tileSize) < 1) {
    issues.push({ severity: 'error', code: 'invalid-tile-size', kind });
  }
  for (const layer of document.layers || []) {
    if (!layer?.id) issues.push({ severity: 'error', code: 'missing-layer-id', kind });
    if (layer?.type === 'tile' && !isTileGrid(layer, width, height)) {
      issues.push({ severity: 'error', code: 'invalid-layer-dimensions', kind, layerId: layer?.id });
    }
  }
}

/**
 * Validate a serialized project before atlas generation.
 *
 * Errors are deterministic and actionable; warnings describe features that
 * can still export but may need a closer parity review in the target runtime.
 */
/**
 * @param {{ mapData?: any, knownTileIds?: any[], format?: string, decodeTileId?: (value: any) => any }} [options]
 */
export function validateExportData({
  mapData,
  knownTileIds = [],
  format = 'html',
  decodeTileId = value => value
} = {}) {
  /** @type {Array<any>} */
  const issues = directorIssues(mapData || {});
  const levels = mapData?.project?.levels || [];
  if (!levels.length) {
    issues.push({ severity: 'error', code: 'no-levels' });
  }
  levels.forEach((/** @type {any} */ level) => inspectDocument(level, 'level', issues));
  if (mapData?.overworld) inspectDocument(mapData.overworld, 'overworld', issues);

  const known = new Set(knownTileIds);
  const referenced = collectReferencedTileIds(mapData, decodeTileId);
  for (const tileId of referenced) {
    if (!known.has(tileId)) {
      issues.push({ severity: 'error', code: 'missing-tile-asset', tileId });
    }
  }

  const levelIds = new Set(levels.map((/** @type {any} */ level) => level.id).filter(Boolean));
  const overworldTileIds = new Set(
    (mapData?.sprites || []).find((/** @type {any} */ sprite) => sprite.id === 'default-overworld')?.tiles?.map((/** @type {any} */ tile) => tile.id) || []
  );
  for (const level of levels) {
    eachTileId(level, (/** @type {any} */ tileId) => {
      if (overworldTileIds.has(tileId)) {
        issues.push({
          severity: 'error',
          code: 'overworld-only-tile-in-level',
          tileId,
          levelId: level.id
        });
      }
    }, decodeTileId);
  }
  for (const level of levels) {
    const entityIds = new Set((level.entities || []).map((/** @type {any} */ entity) => entity.id).filter(Boolean));
    for (const entity of level.entities || []) {
      for (const key of ['levelId', 'nextMapId', 'warpLevelId']) {
        const target = entity.props?.[key];
        if (target && !levelIds.has(target)) {
          issues.push({ severity: 'error', code: 'missing-level-reference', entityId: entity.id, target });
        }
      }
      for (const key of ['pairedEntityId', 'pairId']) {
        const target = entity.props?.[key];
        if (target && !entityIds.has(target)) {
          issues.push({ severity: 'error', code: 'missing-entity-reference', entityId: entity.id, target });
        }
      }
    }
  }

  const overworld = mapData?.overworld;
  if (overworld?.enabled) {
    const nodeIds = new Set((overworld.nodes || []).map((/** @type {any} */ node) => node.id).filter(Boolean));
    if (!overworld.playerNodeId) {
      issues.push({ severity: 'warning', code: 'missing-overworld-start' });
    } else if (!nodeIds.has(overworld.playerNodeId)) {
      issues.push({ severity: 'error', code: 'invalid-overworld-start' });
    }
    for (const node of overworld.nodes || []) {
      if (node.levelId && !levelIds.has(node.levelId)) {
        issues.push({ severity: 'error', code: 'missing-overworld-level', nodeId: node.id });
      }
    }
    for (const edge of overworld.connections || []) {
      if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) {
        issues.push({ severity: 'error', code: 'missing-overworld-link', edgeId: edge.id });
      }
    }
  }

  if (['lua','rust','wasm'].includes(format)) {
    for (const level of levels) if (level.director?.enabled) {
      for (const d of level.director.directions || []) issues.push({ severity: 'error', code: format + '-director-not-supported', levelId: level.id, directionId: d.id, message: 'Director action ' + d.type + ' is not implemented in this target. Use HTML or disable the scene.' });
    }
  }
  if (format === 'lua' && mapData?.overworld?.enabled) {
    issues.push({ severity: 'warning', code: 'lua-overworld-parity-review' });
  }
  const hasCustomScripts = levels.some((/** @type {any} */ level) =>
    [...(level.entities || []), ...(level.narrativeNodes || [])].some(entry => entry?.script)
  ) || (mapData?.overworld?.nodes || []).some((/** @type {any} */ node) => node?.script);
  if (format === 'lua' && hasCustomScripts) {
    issues.push({ severity: 'warning', code: 'lua-custom-script-review' });
  }
  if (format === 'rust' || format === 'wasm') {
    issues.push({ severity: 'warning', code: `${format}-runtime-parity-review` });
    if (mapData?.overworld?.enabled) {
      issues.push({ severity: 'warning', code: `${format}-overworld-not-implemented` });
    }
    if (hasCustomScripts) {
      issues.push({ severity: 'warning', code: `${format}-custom-scripts-not-implemented` });
    }
  }
  issues.push(...collectExportSubtypeIssues(mapData, format));
  if (mapData?.themeConfig && typeof mapData.themeConfig !== 'object') {
    issues.push({ severity: 'error', code: 'invalid-theme-config' });
  }

  const errors = issues.filter(issue => issue.severity === 'error');
  const warnings = issues.filter(issue => issue.severity === 'warning');
  return { issues, errors, warnings, ok: errors.length === 0 };
}

export function formatExportDiagnostics(/** @type {any} */ result) {
  if (!result?.issues?.length) return 'No export diagnostics.';
  return result.issues.map((/** @type {any} */ issue) => {
    const target = issue.tileId || issue.nodeId || issue.layerId || issue.edgeId || issue.levelId || '';
    return `${issue.severity.toUpperCase()}: ${issue.code}${target ? ` (${target})` : ''}${issue.directionId ? ' direction ' + issue.directionId : ''}${issue.message ? ': ' + issue.message : ''}`;
  }).join('\n');
}
