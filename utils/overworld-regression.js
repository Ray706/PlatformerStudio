import {
  normalizeDocument,
  validateDocumentShape,
  registerTileId,
  getTileIndex,
  getTileIdFromIndex,
  state
} from '../editor/state.js';
import { validateExportData } from './export-validation.js';

function assert(/** @type {any} */ condition, /** @type {any} */ message) {
  if (!condition) throw new Error(message);
}

function runCase(/** @type {any} */ name, /** @type {any} */ test) {
  try {
    test();
    return { name, ok: true };
  } catch (error) {
    return { name, ok: false, error: error.message };
  }
}

function gridCells(/** @type {any} */ selection) {
  const minX = Math.min(selection.x1, selection.x2);
  const maxX = Math.max(selection.x1, selection.x2);
  const minY = Math.min(selection.y1, selection.y2);
  const maxY = Math.max(selection.y1, selection.y2);
  const cells = [];
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) cells.push({ tx, ty });
  }
  return cells;
}

/**
 * Browser-runnable, dependency-free regression checks for the overworld
 * document contract. The suite intentionally uses the same normalization and
 * export preflight functions as production code.
 */
export function runOverworldRegressionSuite() {
  const tileA = 'regression_tile_a';
  const tileB = 'regression_tile_b';
  registerTileId(tileA);
  registerTileId(tileB);

  const results = [
    runCase('ragged layers are repaired', () => {
      const document = normalizeDocument({
        id: 'fixture-overworld',
        width: 3,
        height: 2,
        layers: [{ id: 'fixture-layer', type: 'tile', data: [[tileA], [tileB, tileA, tileB, tileA]] }]
      }, 'overworld');
      const layer = document.layers[0];
      assert(layer.data instanceof Int32Array, 'overworld layers must use Int32Array');
      assert(layer.data.length === 6, 'repaired layer must match document dimensions');
      assert(getTileIdFromIndex(layer.data[0]) === tileA, 'first tile was not preserved');
      assert(getTileIdFromIndex(layer.data[4]) === tileA, 'second row was not clipped correctly');
      assert(validateDocumentShape(document, 'overworld').every(issue => issue.code !== 'ragged-layer'),
        'normalized layer still reports a ragged shape');
    }),
    runCase('typed tile ids round-trip', () => {
      const encoded = getTileIndex(tileA);
      assert(encoded > 0, 'tile registry did not allocate an index');
      assert(getTileIdFromIndex(encoded) === tileA, 'tile registry round-trip failed');
    }),
    runCase('MapPack metadata covers every visible tile', () => {
      const sprite = state.sprites.find(entry => entry.id === 'default-overworld');
      // The MapPack sprite sheet is a browser bootstrap asset; Node runs skip this case.
      if (!sprite && typeof document === 'undefined') return;
      assert(sprite, 'default MapPack sprite sheet is not loaded');
      const tiles = sprite.tiles.filter((/** @type {any} */ tile) => /^mapTile_\d{3}\.png$/.test(tile.id));
      if (sprite.isCustom) {
        assert(sprite.tiles.length > 0, 'custom Overworld tileset has no tiles');
        const customIds = new Set(sprite.tiles.map((/** @type {any} */ tile) => tile.id));
        assert(customIds.size === sprite.tiles.length, 'custom Overworld tile IDs are not unique');
        assert(sprite.tiles.every((/** @type {any} */ tile) => tile.name && tile.sw === sprite.tileW && tile.sh === sprite.tileH),
          'custom Overworld tile metadata or source rectangles are incomplete');
        return;
      }
      assert(tiles.length === 188, `expected 188 MapPack tiles, found ${tiles.length}`);
      const ids = new Set(tiles.map((/** @type {any} */ tile) => tile.id));
      assert(ids.size === 188, 'MapPack tile IDs are not unique');
      assert(tiles.every((/** @type {any} */ tile) => tile.name && tile.category), 'MapPack semantic metadata is incomplete');
      assert(tiles.every((/** @type {any} */ tile) => tile.sw === 64 && tile.sh === 64), 'MapPack source rectangles are not 64x64');
    }),
    runCase('editor layout hooks are present when Overworld is mounted', () => {
      if (typeof document === 'undefined') return;
      const root = document.querySelector('.overworld-editor');
      if (!root) return;
      assert(root.querySelector('.ow-palette-grid'), 'Overworld palette grid is missing');
      assert(root.querySelector('.ow-tool-icon'), 'Overworld SVG tool icons are missing');
      assert(root.querySelector('.ow-palette-tile-name'), 'Overworld tile labels are missing');
      assert(root.querySelector('.ow-palette-tile-id'), 'Overworld tile IDs are missing');
    }),
    runCase('resize preserves typed overlap and rectangular invariants', () => {
      const original = normalizeDocument({
        id: 'resize-fixture',
        width: 2,
        height: 2,
        layers: [{ id: 'resize-layer', type: 'tile', data: [[tileA, tileB], [tileB, tileA]] }]
      }, 'overworld');
      const resized = normalizeDocument({
        ...original,
        width: 3,
        height: 1,
        layers: original.layers
      }, 'overworld');
      const layer = resized.layers[0];
      assert(layer.data.length === 3, 'resized layer has the wrong typed length');
      assert(getTileIdFromIndex(layer.data[0]) === tileA, 'resize lost the first tile');
      assert(getTileIdFromIndex(layer.data[1]) === tileB, 'resize lost the second tile');
      assert(validateDocumentShape(resized, 'overworld').every(issue => issue.code !== 'typed-layer-size'),
        'resized layer violates the typed-layer invariant');
    }),
    runCase('sparse strokes and rectangular selection preserve tile payloads', () => {
      const document = normalizeDocument({
        id: 'stroke-fixture',
        width: 4,
        height: 3,
        layers: [{ id: 'stroke-layer', type: 'tile', data: [] }]
      }, 'overworld');
      const layer = document.layers[0];
      const selection = { x1: 1, y1: 0, x2: 2, y2: 1 };
      const cells = gridCells(selection);
      const stroke = cells.map((cell, index) => ({
        ...cell,
        tileId: index % 2 ? tileA : tileB,
        prevId: null
      }));
      for (const cell of stroke) {
        layer.data[cell.ty * document.width + cell.tx] = getTileIndex(cell.tileId);
      }
      assert(cells.length === 4, 'selection did not produce a 2x2 region');
      assert(getTileIdFromIndex(layer.data[1]) === tileB, 'stroke missed the first selected cell');
      assert(getTileIdFromIndex(layer.data[6]) === tileA, 'stroke missed the last selected cell');
      assert(stroke.every(cell => cell.prevId === null && cell.tileId), 'stroke payload is not sparse');
    }),
    runCase('brush payload can be stamped without losing offsets', () => {
      const selection = { x1: 0, y1: 1, x2: 1, y2: 2 };
      const cells = gridCells(selection);
      const brush = cells.map(cell => ({
        dx: cell.tx - selection.x1,
        dy: cell.ty - selection.y1,
        tileId: tileA
      }));
      const anchor = { tx: 2, ty: 0 };
      const stamped = brush.map(cell => ({
        tx: anchor.tx + cell.dx,
        ty: anchor.ty + cell.dy,
        tileId: cell.tileId
      }));
      assert(stamped[0].tx === 2 && stamped[0].ty === 0, 'brush anchor offset changed');
      assert(stamped.at(-1).tx === 3 && stamped.at(-1).ty === 1, 'brush dimensions changed');
    }),
    runCase('overworld graph export references remain valid', () => {
      const level = { id: 'fixture-level', width: 1, height: 1, tileSize: 16, layers: [] };
      const overworld = normalizeDocument({
        id: 'fixture-overworld',
        width: 2,
        height: 1,
        enabled: true,
        playerNodeId: 'node-a',
        nodes: [
          { id: 'node-a', levelId: level.id, x: 8, y: 8 },
          { id: 'node-b', levelId: level.id, x: 24, y: 8 }
        ],
        connections: [{ id: 'edge-a-b', from: 'node-a', to: 'node-b' }],
        layers: []
      }, 'overworld');
      const result = validateExportData({
        mapData: { project: { levels: [level] }, overworld },
        knownTileIds: [tileA],
        decodeTileId: getTileIdFromIndex
      });
      assert(result.ok, result.errors.map(issue => issue.code).join(', '));
    }),
    runCase('missing runtime assets are reported', () => {
      const document = normalizeDocument({
        id: 'fixture-overworld',
        width: 1,
        height: 1,
        layers: [{ id: 'fixture-layer', type: 'tile', data: [[tileB]] }]
      }, 'overworld');
      const result = validateExportData({
        mapData: {
          project: { levels: [{ id: 'fixture-level', width: 1, height: 1, tileSize: 16, layers: [] }] },
          overworld: document
        },
        knownTileIds: [tileA],
        decodeTileId: getTileIdFromIndex
      });
      assert(result.errors.some(issue => issue.code === 'missing-tile-asset'),
        'missing tile asset was not reported');
    }),
    runCase('broken level and paired-entity references are reported', () => {
      const level = {
        id: 'fixture-level',
        width: 1,
        height: 1,
        tileSize: 16,
        layers: [],
        entities: [{
          id: 'entity-a',
          props: { nextMapId: 'deleted-level', pairedEntityId: 'deleted-entity' }
        }]
      };
      const result = validateExportData({
        mapData: { project: { levels: [level] } },
        knownTileIds: []
      });
      assert(result.errors.some(issue => issue.code === 'missing-level-reference'),
        'missing level reference was not reported');
      assert(result.errors.some(issue => issue.code === 'missing-entity-reference'),
        'missing paired-entity reference was not reported');
    })
  ];

  return {
    ok: results.every(result => result.ok),
    passed: results.filter(result => result.ok).length,
    failed: results.filter(result => !result.ok).length,
    results
  };
}
