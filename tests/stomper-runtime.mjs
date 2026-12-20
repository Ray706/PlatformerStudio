// Source-text contract (PR60.2): Mixed suite. Engine and renderer behaviour runs through compiled templates; the palette, panel, asset-loader and cache-policy assertions check shipped file wiring. editor/entities-panel.js imports utils/vdom.js (preact), which Node cannot load.
import { buildLuaMap, buildLuaPhysics } from '../export/lua-world.js';
import { buildLuaEntities } from '../export/lua-entities.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(pathModule.join(root, relative), 'utf8');
const compileTemplate = async (relative, exportName, args = [], values = []) => {
  const hazards = relative.endsWith('renderer.js.tpl')
    ? (await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl')) + '\n' + (await read('export/templates/engine-rules.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-surfaces.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-traps.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-saws.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-fruit.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-boxes.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-heads.js.tpl')) + '\n'
    : relative.endsWith('engine.js.tpl')
    ? (await read('export/templates/slime-slick.js.tpl')) + '\n' + (await read('export/templates/rocky-roads-hazards.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-hazards.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-platforms.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-surfaces.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-traps.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-saws.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-fruit.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-boxes.js.tpl')) + '\n' + (await read('export/templates/pixel-frog-heads.js.tpl')) + '\n' + (await read('export/templates/engine-rules.js.tpl') + '\n' + await read('export/templates/recording.js.tpl')) + '\n'
    : '';
  const engineMixins = relative.endsWith('engine.js.tpl')
    ? (await read('export/templates/engine-input.js.tpl')) + '\n' + (await read('export/templates/engine-director.js.tpl')) + '\n' + (await read('export/templates/engine-overworld.js.tpl')) + '\n' + (await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n'
    : '';
  const source = (hazards + engineMixins + await read(relative) + (relative.endsWith('renderer.js.tpl') ? '\n' + await read('export/templates/renderer-hud.js.tpl') : ''))
    .replace(/^import .*;[ \t]*$/gm, '')
    .replace(/^\s*export\s+/gm, '');
  return new Function(...args, source + '\nreturn ' + exportName + ';')(...values);
};

const rectsOverlap = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const PhysicsCore = { EPSILON: 0.0001, rectsOverlap };
const Engine = await compileTemplate('export/templates/engine.js.tpl', 'Engine', ['PhysicsCore'], [PhysicsCore]);
const Renderer = await compileTemplate('export/templates/renderer.js.tpl', 'Renderer');
const { collectReferencedTileIds } = await import('../utils/export-validation.js');
const entityPaletteSource = await read('editor/entities-panel.js');
const platformerEntityDefinitions = await compileTemplate(
  'editor/entities-panel.js', 'ENTITY_DEFS',
  ['state', 'events', 'html', 'render', 'useState', 'useEffect', 'useRef', 'useMemo'],
  [{}, { on: () => () => {} }, () => '', () => {}, () => {}, () => {}, () => {}, () => {}]
);
const kenneyPixelPlatformerEntities = platformerEntityDefinitions.filter(entity => entity.source === 'Kenney Pixel Platformer');
const pixelPlatformerEntity = label => kenneyPixelPlatformerEntities.find(entity => entity.label === label);
const getEntityPreviewParts = await compileTemplate(
  'editor/entities-panel.js', 'getEntityPreviewParts',
  ['state', 'events', 'html', 'render', 'useState', 'useEffect', 'useRef', 'useMemo'],
  [{}, { on: () => () => {} }, () => '', () => {}, () => {}, () => {}, () => {}, () => {}]
);
for (const suffix of ['', '-castle']) {
  for (const height of ['short', 'tall']) {
    const label = height[0].toUpperCase() + height.slice(1) + ' Unlocked' + (suffix ? ' Castle' : '') + ' Door';
    const def = platformerEntityDefinitions.find(entity => entity.source === 'Kenney 16x16' && entity.label === label);
    assert(def, label + ' is available as a combined palette entity');
    assert.equal(def.defaultTileId, 'door-unlocked-bottom' + suffix);
    assert.equal(def.defaultProps.kenney16DoorTopTileId, 'door-unlocked-' + height + '-top' + suffix);
    const parts = getEntityPreviewParts(def);
    assert.equal(parts.length, 2, 'combined door icon includes both tiles');
    assert.equal(parts[0].y, -1);
    assert.equal(parts[1].y, 0);
    assert(collectReferencedTileIds({ project: { levels: [{ entities: [{ tileId: def.defaultTileId, props: def.defaultProps }] }] } }).has(def.defaultProps.kenney16DoorTopTileId), 'door tops are included in export validation');
  }
}
const iconDraws = [];
const iconContext = { clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, drawImage(...args) { iconDraws.push(args); } };
const PreviewCard = await compileTemplate('editor/entities-panel.js', 'EntityCard',
  ['state', 'events', 'html', 'render', 'useState', 'useEffect', 'useRef', 'useMemo'],
  [{}, { on: () => () => {} }, () => '', () => {}, () => {}, effect => effect(), () => ({ current: { getContext: () => iconContext } }), () => {}]);
for (const label of ['Short Unlocked Door', 'Tall Unlocked Castle Door', 'Short Locked Door', 'Blocker', 'Hill Poker', 'Red Hot Poker', 'Bonus Door']) {
  const def = platformerEntityDefinitions.find(entity => entity.label === label);
  assert(def, label + ' is retained in the entity palette');
  const parts = getEntityPreviewParts(def);
  assert(parts?.length >= 2, label + ' has a composite preview');
  const lookup = new Map(parts.map(part => [part.tileId, { sprite: { img: part.tileId }, tile: { sx: 0, sy: 0, sw: 16, sh: 16 } }]));
  iconDraws.length = 0;
  PreviewCard({ def, tileLookup: lookup });
  assert.equal(iconDraws.length, parts.length, label + ' icon actually draws every part');
  assert.deepEqual(iconDraws.map(draw => draw[0]), parts.map(part => part.tileId), 'icon draws the correct sprite assets in composite order');
}
const assetLoaderSource = await read('utils/assets.js');
const engineTemplateSource = (await read('export/templates/engine-rules.js.tpl')) + '\n' + (await read('export/templates/engine-input.js.tpl')) + '\n' + (await read('export/templates/engine-director.js.tpl')) + '\n' + (await read('export/templates/engine-overworld.js.tpl')) + '\n' + (await read('export/templates/engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await read('export/templates/engine-enemies.js.tpl')) + '\n' + (await read('export/templates/engine-collisions.js.tpl')) + '\n' + (await read('export/templates/engine-stomper.js.tpl')) + '\n' + (await read('export/templates/engine-interactions.js.tpl')) + '\n' + (await read('export/templates/engine-player.js.tpl')) + '\n' + (await read('export/templates/engine-level.js.tpl')) + '\n' + (await read('export/templates/engine-world-objects.js.tpl')) + '\n' + (await read('export/templates/engine.js.tpl'));
const projectPanelSource = await read('editor/project-panel.js');
const shellSource = await read('editor/shell.js');
const propertiesPanelSource = await read('editor/properties-panel.js');
const rendererTemplateSource = (await read('export/templates/renderer.js.tpl')) + '\n' + (await read('export/templates/renderer-hud.js.tpl'));
const editorRenderWorkerSource = await read('editor/rendering-worker.js');
const exporterSource = (await Promise.all(['export/exporter.js', 'export/html-builders.js', 'export/lua-world.js', 'export/lua-entities.js', 'export/lua-media.js'].map(read))).join('\n');
const paletteSource = await read('editor/palette.js');
assert(paletteSource.includes("import { EntitiesPanel } from './entities-panel.js';"), 'the map editor palette imports the entity panel');
assert(paletteSource.includes('<${EntitiesPanel} />'), 'the Entities asset tab renders the entity panel');
assert(engineTemplateSource.includes('const restartLevelId = levelSelect.value || this.activeLevelId ||'), 'restart modal defaults to the level where game over occurred');
assert(engineTemplateSource.includes('this.renderScale = this.editorZoom') && engineTemplateSource.includes('this.VW = this.baseWorldViewportW'), 'export uses editor magnification and crops to the output viewport');
assert(exporterSource.includes('mapData.editorZoom = state.zoom') && exporterSource.includes('getExportResolution(mapData.project?.exportZoom, mapData.editorZoom)'), 'preview and HTML exports receive the editor zoom through the shared resolution helper');
{
  const { getExportResolution } = await import('../export/export-resolution.js');
  const crop = getExportResolution(0.5, 4);
  assert.deepEqual([crop.worldWidth, crop.worldHeight, crop.renderWidth, crop.renderHeight], [240, 135, 960, 540], 'Export Zoom 0.5 at 400% keeps a 240x135 world crop on a 960x540 surface');
  assert.deepEqual(getExportResolution(null, null), getExportResolution(1, 1), 'unset Export Zoom and Map Zoom fall back to 1x instead of the 0.125x minimum');
  assert.equal(getExportResolution(2, 1).renderWidth, 960, 'Export Zoom 2x at 100% renders 960 wide with a 960 world crop');
}
assert(exporterSource.includes('editorZoom,\n') && !exporterSource.includes('editorZoom: mapData.editorZoom'), 'HTML builders pass the clamped magnification to the Engine');
assert(exporterSource.includes('love.graphics.scale(presentationScale)') && exporterSource.includes('love.graphics.setScissor(insetX, insetY'), 'LÖVE exports letterbox one uniform scale and scissor out everything beyond the world crop');
{
  const luaEntitiesSource = await read('export/lua-entities.js');
  const luaEnemyFamiliesSource = await read('export/lua-enemy-families.js');
  const luaRuntimeSource = luaEntitiesSource + '\n' + luaEnemyFamiliesSource;
  assert(!/GRAVITY \* dt/.test(luaEntitiesSource), 'LOVE enemy gravity scales with tile size');
  assert(exporterSource.includes('math.floor(camera.x * presentationScale + 0.5) / presentationScale'), 'LOVE camera snaps to the screen pixel grid, not world pixels');
  assert(/pl\.vy\s*=?\s*-?250\s*\*\s*physicsScale/.test(luaRuntimeSource), 'LOVE stomp bounce scales with tile size');
  assert(luaEntitiesSource.includes('math.sin(e.timer * 3) * 30 * physicsScale'), 'LOVE flyer wobble scales with tile size');
}
assert(projectPanelSource.includes("updateHud('showLevelNumber'") && projectPanelSource.includes("updateHud('trackTime'") && projectPanelSource.includes("updateHud('showPowerup'"), 'Project panel controls level number, elapsed time, and active powerup HUD visibility');
assert(projectPanelSource.includes('Bottom-Horizontal Row') && projectPanelSource.includes('Top-Horizontal Row') && projectPanelSource.includes('Top-Right aligned column'), 'Project panel offers the requested HUD layouts');
assert(projectPanelSource.includes("updateHud('coinHudStyle'") && projectPanelSource.includes('Coin HUD preview'), 'Project panel offers a live coin HUD style selector');
assert(propertiesPanelSource.includes('Design HUD Layout') && propertiesPanelSource.includes('setPointerCapture'), 'Properties panel exposes the touch-friendly HUD designer');
assert(entityPaletteSource.includes("['decoration', 'enemy', 'spawnpoint', 'obstacle', 'goalpost', 'item'].includes(type)"), 'obstacles, goals, and collectibles render in source subcategories');
assert(entityPaletteSource.includes("def.type === 'item' && ['mushroom', 'fire_flower', '1up'].includes(def.subtype)"), 'legacy powerups use the Generic collectibles subcategory');
assert(entityPaletteSource.includes("['item', 'obstacle', 'goalpost'].includes(def.type) ? 'Kenney Platformer 1.1'"), 'non-Stomper obstacles, goals, and collectibles use the Kenney subcategory');
assert(shellSource.includes("commit('LEVEL_ADD', newMap)") && shellSource.includes("commit('LEVEL_SWITCH', newMap.id)"), 'the New Map dialog adds and activates a project level');
assert(projectPanelSource.includes('async function downloadMapFile') && projectPanelSource.includes('async function importMapAsLevel') && projectPanelSource.includes('Import Map as Level'), 'the Project panel can save a map file and import it as a level');
for (const direction of ['up', 'down', 'left', 'right']) {
  assert(entityPaletteSource.includes('stomper_shooting_block_' + direction), 'missing ' + direction + ' Stomper spitter palette entity');
  assert(entityPaletteSource.includes('stomper_spike_block_' + direction), 'missing ' + direction + ' Stomper toaster palette entity');
  const titleDirection = direction[0].toUpperCase() + direction.slice(1);
  assert(entityPaletteSource.includes("label: 'Spikes " + titleDirection + "'"), 'missing ' + direction + ' spike label');
  assert(entityPaletteSource.includes("label: 'Spitter " + titleDirection + "'"), 'missing ' + direction + ' spitter label');
  if (direction !== 'up') {
    assert(entityPaletteSource.includes("subtype: 'stomper_spikes_" + direction + "'"), 'missing fixed Stomper spikes facing ' + direction);
  }
}
assert(entityPaletteSource.includes('drawPreviewTile(spikes'), 'toaster palette preview shows its directional spikes');
assert(entityPaletteSource.includes("source: 'Kenney 16x16'") && entityPaletteSource.includes("makeKenney16Enemy('snail', color, 'wall')") && entityPaletteSource.includes("makeKenney16Enemy('snail', color, 'ceiling')"), 'Kenney 16x16 enemies have their own source group and rotated snail variants');
assert(assetLoaderSource.includes('kenneyEnemyFrame') && assetLoaderSource.includes("tile.state = kenneyEnemyFrame[1].startsWith('fly-') ? 'fly' : 'walk'"), 'Kenney 16x16 fly and ground-enemy tiles load as two-frame animations');
assert(assetLoaderSource.includes('kenneyFireballFrame'), 'Kenney 16x16 fireball frames load as entity animations');
assert(assetLoaderSource.includes("category === 'kenney-pixel-platformer-16'") && assetLoaderSource.includes("tile.parent = 'kenneyPixelPlatformerCoin'"), 'both Kenney Pixel Platformer coin frames load as an entity animation');
assert(entityPaletteSource.includes("animationPrefix: 'kenneyPixelPlatformerCoin'"), 'new Kenney Pixel Platformer coins use their two-frame animation');
assert(entityPaletteSource.includes("subtype: 'key_yellow', label: 'Yellow Key (Pixel Platformer)'"), 'Kenney Pixel Platformer key targets the yellow key counter');
assert(rendererTemplateSource.includes("if (entity.type === 'decoration')") && rendererTemplateSource.includes("assignedLayer && ['entity', 'entities', 'decoration'].includes(assignedLayer.type)"), 'preview renderer routes decorations to valid visible object layers');
assert(editorRenderWorkerSource.includes("if (entity.type === 'decoration')") && editorRenderWorkerSource.includes('fallbackDecorationLayer'), 'editor renderer routes decorations to a visible fallback layer');
const kenneyPixelDecorationTiles = [
  'Grass', 'Grass-2', 'Small-Fir-Tree', 'Cactus', 'Small-Mushroom', 'Taller-Mushroom',
  'Grass-Frosty', 'Snow-man', 'Sign-Left', 'Sign-Right', 'Sign-Arrow-Left', 'Sign-Arrow-Right',
  'Sign', 'Pumpkin-1', 'Pumpkins-Unripe', 'Pumpkin-Ripe', 'Watering-Can', 'Bucket-Pale',
  'Fence-1', 'Fence-Short', 'Industrial-Decoration-1', 'Industrial-Decoration-2',
  'Turnip-Big', 'Turnip-Small', 'Carrot-Big', 'Carrot-Small', 'Tomato-Ripe', 'Grain-Ripe', 'Corn-Ripe',
  'Tomato-Unripe', 'Grain-Almost-Ripe', 'Corn-Unripe', 'Veggie-Top', 'Tomato-Sprout', 'Grain-Sprout',
  'Corn-Sapling', 'Veggie-Dead', 'Tomato-Dead', 'Grain-Dead', 'Corn-Dead', 'Bale-1', 'Bale-Left',
  'Bale-Right', 'Hay-Roll', 'Hay-Bale', 'Hay', 'Tool-Handle', 'Base', 'Sunflower-Top',
  'Sunflower-Stalk', 'Barrier-Sign', 'Sign-Top-Knob', 'Warning-Sign', 'Warning', 'Pole'
];
const kenneyPixelYaml = await read('assets/tiles/spritesheet-Kenney-Pixel-Platformer-16.yaml');
for (const tileName of kenneyPixelDecorationTiles) {
  assert(kenneyPixelYaml.includes('- name: ' + tileName), 'missing Kenney Pixel Platformer decoration sprite ' + tileName);
  assert(entityPaletteSource.includes(tileName), 'missing Kenney Pixel Platformer decoration palette mapping for ' + tileName);
}
const compositionTile = 'kenney-pixel-platformer-16:Sunflower-Top';
const spentTile = 'kenney-pixel-platformer-16:Spent-Block';
const debrisTile = 'kenney-pixel-platformer-16:Particle-Brown-Brick-2';
const runtimeSpriteTile = 'kenney-pixel-platformer-16:Spring-Sprung';
const referencedKenneyTiles = collectReferencedTileIds({ project: { levels: [{ entities: [{
  type: 'decoration', tileId: 'kenney-pixel-platformer-16:Sunflower-Stalk',
  props: {
    kenneyPixelPlatformerParts: [{ tileId: compositionTile, x: 0, y: -1 }],
    kenneyPixelPlatformerSpentTileId: spentTile,
    kenneyPixelPlatformerBreakParticles: [debrisTile],
    kenneyPixelPlatformerSprungTileId: runtimeSpriteTile,
    kenney16ChainTileId: 'rope-middle'
  }
}] }] } });
assert(referencedKenneyTiles.has(compositionTile), 'composite decoration sprites are included in export validation');
assert(referencedKenneyTiles.has(spentTile) && referencedKenneyTiles.has(debrisTile) && referencedKenneyTiles.has(runtimeSpriteTile), 'alternate Pixel Platformer sprites are included in export validation');
assert(referencedKenneyTiles.has('rope-middle'), 'Kenney 16x16 chain sprites are included in export validation');
assert(exporterSource.includes('kenneyPixelPlatformerParts'), 'composite decoration sprites are included in preview atlases');
assert(entityPaletteSource.includes("['fence_short', 'Fence Short', 'Fence-Short']"), 'short fence is available in Pixel Platformer decorations');
assert(entityPaletteSource.includes("'Upright Barrel', 'Industrial-Decoration-1'") && entityPaletteSource.includes("'Upright Barrel 2', 'Industrial-Decoration-2'"), 'both upright industrial barrels are available in Pixel Platformer decorations');
for (const decorationLabel of ['Fence Short', 'Upright Barrel', 'Upright Barrel 2']) {
  assert(pixelPlatformerEntity(decorationLabel)?.type === 'decoration', 'missing Pixel Platformer decoration ' + decorationLabel);
}
for (const obstacleLabel of ['Spring (Pixel Platformer)', 'Lever Left (Pixel Platformer)', 'Lever Center (Pixel Platformer)', 'Lever Right (Pixel Platformer)', 'Spikes (Pixel Platformer)', 'Yellow Block (Pixel Platformer)', 'Exclamation Block (Pixel Platformer)', 'Coin Block (Pixel Platformer)', 'Yellow Lock Block (Pixel Platformer)', 'Crate (Pixel Platformer)', 'Breakable Brick Block (Pixel Platformer)', 'Switch (Pixel Platformer)', 'Bridge Platform (Pixel Platformer)', 'Platform (Pixel Platformer)', 'Snow Cloud Platform (Pixel Platformer)', 'Metal Block (Warning Strip) (Pixel Platformer)', 'Warning Block (Pixel Platformer)', 'Warning Block 2 (Pixel Platformer)', 'Conveyor 1 (Pixel Platformer)', 'Conveyor 2 (Pixel Platformer)', 'Conveyor 3 (Pixel Platformer)', 'Conveyor 4 (Pixel Platformer)', 'Short Conveyor 1 (Pixel Platformer)', 'Short Conveyor 2 (Pixel Platformer)', 'Short Conveyor 3 (Pixel Platformer)', 'Short Conveyor 4 (Pixel Platformer)', 'Yellow Ladder Block (Pixel Platformer)', 'Metal Ladder Block (Pixel Platformer)', 'Toaster Spikes (Up) (Pixel Platformer)', 'Toaster Spikes (Down) (Pixel Platformer)', 'Toaster Spikes (Left) (Pixel Platformer)', 'Toaster Spikes (Right) (Pixel Platformer)']) {
  assert(pixelPlatformerEntity(obstacleLabel)?.type === 'obstacle', 'missing Pixel Platformer obstacle ' + obstacleLabel);
}
assert(pixelPlatformerEntity('Conveyor 1 (Pixel Platformer)').defaultProps.kenneyPixelPlatformerParts.length === 3, 'Conveyor 1 assembles its left, middle, and right tiles');
assert.equal(pixelPlatformerEntity('Conveyor 1 (Pixel Platformer)').defaultProps.kenneyPixelPlatformerFlipY, true, 'Conveyor 1 is vertically flipped');
assert.equal(pixelPlatformerEntity('Short Conveyor 1 (Pixel Platformer)').defaultProps.kenneyPixelPlatformerFlipY, true, 'Short Conveyor 1 is vertically flipped');
assert(pixelPlatformerEntity('Conveyor 2 (Pixel Platformer)').defaultProps.kenneyPixelPlatformerParts.length === 3, 'Conveyor 2 omits its second middle segment');
assert(pixelPlatformerEntity('Conveyor 4 (Pixel Platformer)').defaultProps.kenneyPixelPlatformerParts.length === 3, 'Conveyor 4 omits its second middle segment');
for (let set = 1; set <= 4; set++) {
  assert.equal(pixelPlatformerEntity('Short Conveyor ' + set + ' (Pixel Platformer)').defaultProps.kenneyPixelPlatformerParts.length, 2, 'short Conveyor ' + set + ' is assembled from only its ends');
}
assert.equal(pixelPlatformerEntity('Metal Block (Warning Strip) (Pixel Platformer)').defaultProps.kenneyPixelPlatformerIndestructible, true, 'Pixel Platformer metal warning blocks are indestructible');
assert.equal(pixelPlatformerEntity('Yellow Ladder Block (Pixel Platformer)').defaultProps.kenneyPixelPlatformerIndestructible, true, 'Pixel Platformer ladder blocks are indestructible');
assert.equal(pixelPlatformerEntity('Metal Ladder Block (Pixel Platformer)').defaultProps.kenneyPixelPlatformerIndestructible, true, 'Pixel Platformer warning ladder blocks are indestructible');
assert(entityPaletteSource.includes("tileLookup.get(def.defaultProps?.kenneyPixelPlatformerSpikeTileId)"), 'Pixel Platformer toaster icon uses its Kenney spike sprite');
assert(rendererTemplateSource.includes('drawLadderSegment(rungTile') && !rendererTemplateSource.includes("ts + 1, 'top', true"), 'ladder rungs fill exact one-cell pitch without stretching into neighbours');
const metalLadder = pixelPlatformerEntity('Metal Ladder Block (Pixel Platformer)');
assert.equal(metalLadder.defaultTileId, 'kenney-pixel-platformer-16:Metal-Warning', 'metal ladder block uses the warning metal block sprite');
assert.equal(metalLadder.defaultProps.kenneyPixelPlatformerLadderTopTileId, 'kenney-pixel-platformer-16:Ladder-Metal-Top', 'metal ladder block uses the metal ladder cap');
assert.equal(metalLadder.defaultProps.kenneyPixelPlatformerLadderMiddleTileId, 'kenney-pixel-platformer-16:Ladder-Metal-Middle', 'metal ladder block uses the metal ladder middle');
const kenney16BlockEntities = platformerEntityDefinitions.filter(entity => !entity.artRotation && entity.source === 'Kenney 16x16' && entity.defaultProps?.kenney16Block);
assert.deepEqual(kenney16BlockEntities.filter(entity => entity.defaultProps.kenney16Breakable).map(entity => entity.defaultTileId).sort(), ['bricks-grey-castle', 'darkbrown-castle'], 'only grey and dark-brown castle bricks are breakable in the Kenney 16x16 brick set');
const kenney16ChainBlock = platformerEntityDefinitions.find(entity => entity.label === 'Chain Block (Down)');
assert.equal(kenney16ChainBlock.defaultProps.kenney16ChainTileId, 'Kenney-16x16-Addendum-Chain-Middle', 'chain blocks use the Kenney 16x16 addendum chain sprite, not rope');
assert(rendererTemplateSource.includes('kenney16ChainTileId') && exporterSource.includes('kenney16ChainTileId'), 'custom Kenney 16x16 chain sprites render and are packed');
assert.equal(kenney16ChainBlock.defaultProps.kenney16ChainSpikeTileId, 'spikes-tall', 'chain blocks use the Kenney 16x16 spike sprite');
assert(engineTemplateSource.includes('/^(?:Amigaish-)?(?:Metal-Warning|Warning-Block(?:-2)?)$/'), 'metal warning blocks stay unbreakable on both Pixel Platformer sheets');
assert((await read('editor/state-normalize.js')).includes("entity.props?.kenneyPixelPlatformerConveyorSet === 1"), 'saved Conveyor 1 pieces get the vertical flip flag on load');
assert(rendererTemplateSource.includes('ctx.scale(1, -1)') && editorRenderWorkerSource.includes('ctx.scale(1, -1)'), 'vertically flipped composite sprites render in both editor and runtime');
assert(propertiesPanelSource.includes('kenneyPixelPlatformerConveyorSet ? null') && propertiesPanelSource.includes('value=\"left\">Left'), 'Pixel Platformer conveyors expose only left/right direction choices');
assert(rendererTemplateSource.includes('kenneyPixelPlatformerLadderTopTileId') && rendererTemplateSource.includes('kenneyPixelPlatformerSpikeTileId'), 'Pixel Platformer ladder and toaster sprites are used at runtime');
assert(engineTemplateSource.includes('kenneyPixelPlatformerBreakParticles'), 'Pixel Platformer breakables use their source-sheet debris sprites');
assert(entityPaletteSource.includes("makeKenney16Def('item', 'bomb', 'Bomb'") && !entityPaletteSource.includes("['Red Bomb'") && !entityPaletteSource.includes("['Yellow Bomb'"), 'Kenney 16x16 bombs use one entity rather than separate animation frames');
assert(entityPaletteSource.includes("color + '-flag-droop'") && !entityPaletteSource.includes('(Frame 2)') && !entityPaletteSource.includes('(Drooping)'), 'Kenney 16x16 waving and raising frames are not separate goal entities');
assert(entityPaletteSource.includes("'spring', 'Spring ('") && entityPaletteSource.includes("'spring-down'"), 'Kenney 16x16 springs start from their compressed frame');
assert(rendererTemplateSource.includes("'bomb-red'") && rendererTemplateSource.includes("'bomb-yellow'"), 'Kenney bomb visuals flicker between red and yellow frames');
assert(entityPaletteSource.includes("'yellow-framed-block'") && entityPaletteSource.includes("'falling_grey_block'") && entityPaletteSource.includes("'brick_fireball'"), 'Kenney 16x16 timed, falling, and orbiting-fireball obstacles are registered');
assert(engineTemplateSource.includes('kenney16BrickTileId') && rendererTemplateSource.includes('kenney16OrbitFireballColor'), 'Kenney falling bricks and orbiting fireballs retain their sprite set at runtime');
assert(exporterSource.includes("color + '-flag-1', color + '-flag-2'"), 'Kenney waving flag frames are included in exported atlases');
const makeEngine = () => {
  const engine = Object.create(Engine.prototype);
  Object.assign(engine, {
    tileSize: 16,
    editorZoom: 1,
    referenceTileSize: 16,
    renderScale: 1,
    baseViewportW: 480,
    baseViewportH: 270,
    VW: 480,
    VH: 270,
    physicsScale: 1,
    gravity: 800,
    map: { width: 100, height: 30, entities: [], narrativeNodes: [] },
    project: { bobCollectibles: false, hudConfig: { showLives: true, livesSprite: 'hud_player_beige', showHearts: true, maxHearts: 3, showCoins: true, showGems: true } },
    gravityDirection: { x: 0, y: 800 },
    entityAnimations: {
      Stomper_Object_gems_gem: { spin: ['gem1', 'gem2', 'gem3', 'gem4', 'gem5', 'gem6'] },
      Stomper_Object_star_zaphire: { spin: ['s1', 's2', 's3', 's4'] },
      'Stomper_Object_shooting_shooting-head': { idle: ['closed'], open: ['open'] },
      'Stomper_Object_shooting_shoot': { fly: ['shoot1', 'shoot2', 'shoot3'] }
    },
    fxAnimations: {
      'test.coin': { frames: ['fx1', 'fx2'], fps: 10, sourceTileSize: 16, anchor: 'center' },
      'test.walk': { frames: ['fx1', 'fx2'], fps: 10, sourceTileSize: 16, anchor: 'bottom' },
      'test.hit': { frames: ['fx1', 'fx2'], fps: 10, sourceTileSize: 16, anchor: 'center' },
      'test.stomp': { frames: ['fx1', 'fx2'], fps: 10, sourceTileSize: 16, anchor: 'center' },
      'collect.other': { frames: ['fx1', 'fx2'], fps: 10, sourceTileSize: 16, anchor: 'center' }
    },
    entityFxDefaults: {
      coin_gold: { collect: 'test.coin' },
      player_stomper: { walk: 'test.walk', stomp: 'test.stomp' },
      stomper_walker: { walk: 'test.walk', kill: 'test.hit' },
      item: { collect: 'collect.other' }
    },
    fxInstances: [],
    particleEmitters: [],
    items: [],
    enemies: [],
    turnZones: [],
    obstacles: [],
    goalposts: [],
    npcs: [],
    decorations: [],
    inventory: {},
    score: 0,
    coins: 0,
    lives: 3,
    health: 3,
    maxHealth: 3,
    flags: {},
    audio: { play() {} },
    renderer: {},
    resolveCollisions(item, dt) {
      item.y += item.vy * dt;
      item.grounded = false;
    }
  });
  return engine;
};

{
  const terrainManifest = await read('assets/tiles/spritesheet-stomper-terrain.yaml');
  const terrainIds = [...terrainManifest.matchAll(/name: "([^"]+)"/g)].map(match => match[1]);
  for (const id of ['Stomper_Terrain_1_2', 'Stomper_Terrain_1_3', 'Stomper_Terrain_2_3', 'Stomper_Terrain_2_7', 'Stomper_Terrain_3_7']) {
    assert(!terrainIds.includes(id), 'redundant fully empty terrain tile is removed: ' + id);
  }
  assert(terrainIds.includes('Stomper_Terrain_1_1'), 'first empty Stomper terrain tile is retained');
  for (const id of ['Stomper_Terrain_spikes', 'Stomper_Terrain_spikes_in']) {
    assert(!platformerEntityDefinitions.some(def => def.subtype === 'stomper_terrain' && def.defaultTileId === id), 'duplicate terrain spike entity is removed');
  }
  for (const id of terrainIds.filter(id => !['Stomper_Terrain_spikes', 'Stomper_Terrain_spikes_in'].includes(id))) {
    assert(platformerEntityDefinitions.some(def => def.defaultTileId === id && (def.source === 'Stomper' || def.decorationSource === 'Stomper')), 'all retained terrain tiles have a Stomper entity: ' + id);
  }
  assert(platformerEntityDefinitions.some(def => def.type === 'decoration' && def.defaultTileId === 'Stomper_World_plant'), 'the world plant is a decoration');
  for (const tile of ['Door-1', 'Door-2', 'Door-Industrial', 'Door-Industrial-Open', 'Flag-Frame-1']) {
    assert(kenneyPixelPlatformerEntities.some(def => def.type === 'goalpost' && def.defaultTileId === 'kenney-pixel-platformer-16:' + tile), 'Pixel Platformer goal is available: ' + tile);
  }
  for (const source of ['Stomper', 'Kenney Pixel Platformer']) {
    for (const direction of ['up', 'down', 'left', 'right']) {
      const def = platformerEntityDefinitions.find(def => def.source === source && def.subtype === 'stomper_spike_block_' + direction);
      const spikeTile = source === 'Stomper' ? 'Stomper_Terrain_spikes_out' : def.defaultProps.kenneyPixelPlatformerSpikeTileId;
      const lookup = new Map([def.defaultTileId, spikeTile].map(tileId => [tileId, { sprite: { img: tileId }, tile: { sx: 0, sy: 0, sw: 16, sh: 16 } }]));
      iconDraws.length = 0;
      PreviewCard({ def, tileLookup: lookup });
      assert.deepEqual(iconDraws.map(draw => draw[0]), [def.defaultTileId, spikeTile], source + ' directional spikes preview remains a composite');
    }
  }
  for (const color of ['blue', 'green', 'pink', 'beige', 'yellow']) {
    const engine = makeEngine();
    const prefix = 'kenney16_player_' + color;
    const tilePrefix = color === 'yellow' || color === 'beige' ? color + '-player-idle-right-' : 'player-' + color + '-idle-';
    const frames = [tilePrefix + '1', tilePrefix + '2'];
    engine.entityAnimations[prefix] = { idle: frames, walk: ['walk1', 'walk2'] };
    const player = { subtype: 'player_kenney16_' + color, props: { animationPrefix: prefix }, state: 'idle', animTimer: 0, facing: 1, tileId: 'idle1' };
    const tick = time => { engine.updateKenneyPlayerIdle(player, time - player.animTimer); player.animTimer = time; };
    assert.equal(engine.resolveEntityTileId(player), frames[1]);
    for (const t of [0.16, 1, 3, 4.99]) {
      tick(t);
      assert.equal(engine.resolveEntityTileId(player), frames[1], 'idle 2 is held, not looped');
      assert.equal(player.facing, 1);
    }
    tick(5.01);
    assert.equal(engine.resolveEntityTileId(player), frames[0], 'the first about-face pose starts after five idle seconds');
    assert.equal(player.facing, -1);
    tick(5.3);
    assert.equal(engine.resolveEntityTileId(player), frames[1]);
    assert.equal(player.facing, -1, 'direction is held throughout the five-second pause');
    tick(10.13);
    assert.equal(engine.resolveEntityTileId(player), frames[0]);
    assert.equal(player.facing, 1);
  }
  {
    let now = 10000;
    const source = editorRenderWorkerSource.slice(editorRenderWorkerSource.indexOf('function getKenney16PlayerColor'), editorRenderWorkerSource.indexOf('function resolveAnimatedEntityTile'));
    const idlePreview = new Function('Date', source + ';return getKenneyPlayerIdlePreview;')({ now: () => now });
    for (const color of ['blue', 'green', 'pink', 'beige', 'yellow']) {
      now = 10000;
      const player = { subtype: 'player_kenney16_' + color };
      assert(idlePreview(player).tileId.endsWith('-2'));
      for (const time of [160, 350, 700, 999]) {
        now = 10000 + time;
        const preview = idlePreview(player);
        assert(preview.tileId.endsWith('-2'), 'editor holds idle 2 between about-faces');
        assert.equal(preview.facing, 1);
      }
      now = 11001;
      assert(idlePreview(player).tileId.endsWith('-2'));
      assert.equal(idlePreview(player).facing, 1, 'editor markers remain static instead of running an idle loop');
      now = 11400;
      assert(idlePreview(player).tileId.endsWith('-2'));
      assert.equal(idlePreview(player).facing, 1);
      now = 12001;
      assert.equal(idlePreview(player).facing, 1);
    }
    const olderPlacement = { id: 'existing-player', type: 'spawnpoint', subtype: 'player_blue', tileId: 'player-blue-idle-1', props: {} };
    for (let i = 0; i < 150; i++) {
      now += 16;
      assert.equal(idlePreview({ ...olderPlacement }).tileId, 'player-blue-idle-2', 'cloned older placements stay on idle 2 across worker resyncs');
    }
    const engine = makeEngine();
    const actor = { ...olderPlacement, baseTileId: olderPlacement.tileId, state: 'idle', animTimer: 0, facing: 1 };
    assert.equal(engine.resolveEntityTileId(actor), 'player-blue-idle-2', 'older sprite-based placements get the idle controller even without a canonical subtype or registry');
    actor.animTimer = 0.7;
    engine.updateKenneyPlayerIdle(actor, 0.7);
    for (let i = 0; i < 100; i++) {
      assert.equal(engine.resolveEntityTileId(actor), 'player-blue-idle-2');
      assert.equal(actor.facing, 1, 'repeated resolutions never advance or flip the player');
    }
    actor.animTimer = 5.05;
    engine.updateKenneyPlayerIdle(actor, 4.35);
    for (let i = 0; i < 100; i++) {
      assert.equal(engine.resolveEntityTileId(actor), 'player-blue-idle-1');
      assert.equal(actor.facing, -1, 'five elapsed seconds flip exactly once, not once per resolver call');
    }
    actor.animTimer = 5.7;
    engine.updateKenneyPlayerIdle(actor, 0.65);
    assert.equal(engine.resolveEntityTileId(actor), 'player-blue-idle-2');
    assert.equal(actor.facing, -1);
    actor.animTimer = 10.7;
    engine.updateKenneyPlayerIdle(actor, 5);
    assert.equal(engine.resolveEntityTileId(actor), 'player-blue-idle-2');
    assert.equal(actor.facing, 1);
    engine.entityAnimations.kenney16_player_blue = { idle: ['player-blue-idle-1', 'player-blue-idle-2'] };
    actor.state = 'jump';
    engine.updateKenneyPlayerIdle(actor, 1 / 60);
    for (let i = 0; i < 180; i++) {
      actor.animTimer = i / 60;
      assert.equal(engine.resolveEntityTileId(actor), 'player-blue-idle-2', 'missing jump frames must not fall back to looping idle animation');
      assert.equal(actor.facing, 1, 'the generic animation resolver never changes facing');
    }
    actor.state = 'idle';
    engine.updateKenneyPlayerIdle(actor, 0.5);
    assert.equal(engine.resolveEntityTileId(actor), 'player-blue-idle-2');
    assert.equal(actor.facing, 1, 'landing starts a fresh five-second hold before the next turn');
    const renderer = Object.create(Renderer.prototype);
    renderer._tileAnimations = { 'player-blue-idle-2': ['player-blue-idle-1', 'player-blue-idle-2'] };
    renderer._animState = { 'player-blue-idle-2': { frame: 0 } };
    assert.equal(renderer._resolveAnimTile('player-blue-idle-2'), 'player-blue-idle-2', 'saved tile animations cannot override a resolved idle 2 pose');
    assert(exporterSource.includes("{ cache: 'no-store' }") && !exporterSource.includes('if (_tplCache[name])'), 'previews load fresh runtime templates instead of memoizing the old engine');
  }
  const waterDef = platformerEntityDefinitions.find(def => def.type === 'logic' && def.subtype === 'water');
  assert.equal(waterDef.editorIcon, 'assets/editor-water.svg');
  assert(!waterDef.defaultTileId, 'water has no game sprite');
  assert(editorRenderWorkerSource.includes('new Path2D(path)') && editorRenderWorkerSource.includes('drawWaterMarker(ctx, px, py, tileSize)'), 'water SVG is drawn on the editor canvas');
  const waterEngine = makeEngine();
  waterEngine.tileFlags = { liquid: { liquid: true, solid: false } };
  waterEngine.map.layers = [];
  waterEngine.map.entities = [1, 2, 3, 5].map(x => ({ type: 'logic', subtype: 'water', x, y: 4 }));
  assert(waterEngine.isWaterAt(2, 4));
  assert(!waterEngine.isWaterAt(4, 4), 'a dry gap remains dry');
  for (const subtype of ['fish_blue', 'fish_yellow', 'kenney16_fish_green']) {
    const fish = { subtype, alive: true, x: 16, y: 64, w: 16, h: 16, direction: 1, timer: 0, tileId: 'fish', props: { speed: 2, requiresWater: true } };
    let moved = false;
    for (let i = 0; i < 360; i++) {
      fish.timer += 1 / 60;
      waterEngine.updateFish(fish, 1 / 60);
      moved ||= fish.x > 17;
      assert(fish.x >= 16 && fish.x + fish.w <= 64.001, 'horizontal fish stays within connected water cells');
      assert.equal(fish.y, 64, 'horizontal fish does not fall');
    }
    assert(moved, 'horizontal fish swims through adjacent water cells');
  }
  const jumpingFish = { subtype: 'fish_purple', alive: true, x: 32, y: 64, w: 16, h: 16, direction: 1, timer: 0, tileId: 'fish', props: { pattern: 'attack' } };
  waterEngine.updateFish(jumpingFish, 1 / 60);
  jumpingFish.timer = Math.PI / 3;
  waterEngine.updateFish(jumpingFish, 1 / 60);
  assert(jumpingFish.y < 64, 'vertical fish can jump out of its water cell');
  jumpingFish.timer = Math.PI;
  waterEngine.updateFish(jumpingFish, 1 / 60);
  assert.equal(jumpingFish.y, 64, 'vertical fish returns to its water origin');
  const dryFish = { ...jumpingFish, x: 64, _waterOrigin: undefined, alive: true };
  waterEngine.updateFish(dryFish, 1 / 60);
  assert.equal(dryFish.alive, false, 'vertical fish must originate on water');
  const fastFish = { subtype: 'fish_blue', alive: true, x: 16, y: 64, w: 16, h: 16, direction: 1, timer: 0, tileId: 'fish', props: { speed: 100 } };
  waterEngine.updateFish(fastFish, 2);
  assert(fastFish.x + fastFish.w <= 64, 'fast fish cannot tunnel across dry gaps');
  waterEngine.map.layers = [{ type: 'tile', visible: true, data: [[], [], [], [], [null, null, null, null, 'liquid']] }];
  assert(waterEngine.isWaterAt(4, 4), 'existing liquid tile water still works');
  const invisibleWaterEngine = makeEngine();
  invisibleWaterEngine.map.entities = [{ id: 'water1', type: 'logic', subtype: 'water', x: 1, y: 4, props: {} }];
  invisibleWaterEngine.initEntities();
  for (const collection of ['enemies', 'items', 'goalposts', 'obstacles', 'decorations']) {
    assert(!invisibleWaterEngine[collection].some(e => e.subtype === 'water'), 'logical water never enters a game-rendered collection');
  }
  const canvasSource = await read('editor/canvas-editor.js');
  const hitTestSource = canvasSource.slice(canvasSource.indexOf('function findEntityAtWorld('), canvasSource.indexOf('function onMouseDown(', canvasSource.indexOf('function findEntityAtWorld(')));
  const placementState = { map: { tileSize: 16, entities: [
    { id: 'water1', type: 'logic', subtype: 'water', x: 1, y: 4, layerId: 'entities' }
  ] } };
  const hitTest = new Function('state', 'getActiveLayer', hitTestSource + ';return findEntityAtWorld;')(placementState, () => ({ id: 'entities', type: 'entity' }));
  assert.equal(hitTest({ x: 20, y: 68 }, true), undefined, 'water does not intercept clicks when placing fish');
  assert.equal(hitTest({ x: 20, y: 68 }, false).id, 'water1', 'water remains selectable with the normal selection tool');
}

{
  for (const label of ['Save Sign', 'Blue Save Flag', 'Save Point', 'Pixel Frog Save Point']) {
    const def = platformerEntityDefinitions.find(entity => entity.label === label);
    const engine = makeEngine();
    engine.gameState = 'playing';
    engine.recording = { mode: 'idle' };
    engine.tileFlags = {};
    engine.player = { subtype: 'player_beige', x: 80, y: 48, w: 12, h: 14, invincible: 0, facing: 1 };
    engine._playerSpawnPoint = { x: 16, y: 16 };
    const goal = { type: def.type, subtype: def.subtype, x: 80, y: 48, w: 16, h: 16, props: { ...def.defaultProps, nextMapId: 'other' } };
    engine.goalposts = [goal];
    engine.isKeyDown = () => false;
    engine.markLevelCleared = () => { throw new Error('save points must not complete levels'); };
    engine.switchLevel = () => { throw new Error('save points must not switch levels'); };
    let sounds = 0;
    engine.audio.play = () => sounds++;
    engine.checkGoalpostCollisions();
    assert.deepEqual(engine._playerSpawnPoint, { x: 80, y: 48 }, label + ' sets the respawn checkpoint');
    assert.equal(engine.gameState, 'playing');
    engine.checkGoalpostCollisions();
    assert.equal(sounds, 1, 'holding overlap does not repeatedly activate the save point');
    if (def.defaultProps.kenney16FlagColor) {
      goal._kenney16FlagRaiseTimer = 2;
      engine.checkGoalpostCollisions();
      assert.equal(engine.gameState, 'playing', 'finishing the save flag animation does not finish the level');
    }
    engine.player.x = 250;
    engine.player.y = 90;
    engine.health = 1;
    engine.damagePlayer();
    assert.equal(engine.player.x, 80, label + ' is the respawn location after losing a life');
    assert.equal(engine.player.y, 48);
  }
}

{
  const realPhysics = await compileTemplate('export/templates/physics-core.js.tpl', 'PhysicsCore');
  const LadderEngine = await compileTemplate('export/templates/engine.js.tpl', 'Engine', ['PhysicsCore'], [realPhysics]);
  {
    const engine = makeEngine();
    engine.resolveCollisions = LadderEngine.prototype.resolveCollisions;
    engine.gameState = 'playing';
    engine.levelRotation = 0;
    engine.characterConfigs = {};
    engine.enemyBehaviors = {};
    engine.isKeyDown = () => false;
    engine.checkWraps = () => {};
    engine.tileFlags = { floor: { solid: true } };
    engine.map.layers = [{ type: 'tile', visible: true, data: Array.from({ length: 30 }, (_, y) => y >= 6 ? Array(100).fill('floor') : []) }];
    engine.entityAnimations.kenney16_player_blue = { idle: ['player-blue-idle-1', 'player-blue-idle-2'], jump: ['player-blue-jump'] };
    engine.spawnPlayer({ x: 32, y: 80, subtype: 'player_kenney16_blue', tileId: 'player-blue-idle-1', props: { animationPrefix: 'kenney16_player_blue' } });
    const flips = [];
    let previousFacing = engine.player.facing;
    for (let i = 0; i < 1000; i++) {
      engine.updatePlayer(1 / 60);
      if (engine.player.facing !== previousFacing) flips.push(i);
      previousFacing = engine.player.facing;
      if (engine.player.state === 'idle' && (engine.player._kenneyIdleTime < 5 - 1e-9 || (engine.player._kenneyIdleTime - 5 + 1e-9) % 5.12 > 0.2)) {
        assert.equal(engine.player.tileId, 'player-blue-idle-2', 'full player update with real floor physics holds idle 2');
      }
    }
    assert(flips.length === 3, 'full preview player physics waits five seconds between idle bursts');
    for (let i = 1; i < flips.length; i++) assert(Math.abs(flips[i] - flips[i - 1] - 307.2) <= 1, 'actual idle direction changes include a 120 ms burst and five-second hold');
  }
  const build = (generated = false) => {
    const engine = makeEngine();
    engine.resolveCollisions = LadderEngine.prototype.resolveCollisions;
    engine.tileFlags = { rung: { solid: false, climbable: true }, wall: { solid: true } };
    const ladderRows = Array.from({ length: 10 }, (_, y) => y >= 1 && y <= 7 ? [null, 'rung'] : []);
    engine.map.layers = generated ? [] : [
      { type: 'tile', visible: true, data: ladderRows },
      { type: 'tile', visible: true, data: [[], [], [], [null, 'wall']] }
    ];
    engine.obstacles = [{ subtype: 'brown_brick_block', x: 16, y: 48, w: 16, h: 16, alive: true }];
    if (generated) engine.enemies = [{ subtype: 'yellow_block_ladder', x: 16, y: 128, w: 16, h: 16,
      state: 'extended', _ladderHeight: 7, alive: true }];
    engine.player = { type: 'player', subtype: 'player_stomper', x: 18, y: 72, w: 12, h: 12,
      vx: 0, vy: -60, grounded: false, _onLadder: true };
    return engine;
  };
  for (const generated of [false, true]) {
    const engine = build(generated);
    if (!generated) {
      assert.equal(engine.getTileFlagsAt(1, 3).solid, true, 'the overlapping block is the topmost tile');
      assert.equal(engine.getClimbableTileFlagsAt(1, 3).climbable, true, 'ladder detection sees through the overlapping tile layer');
    }
    assert.equal(engine.hasLadderAt(1, 3), true, 'both tile and released ladders cover overlapping blocks');
    for (let i = 0; i < 35; i++) engine.resolveCollisions(engine.player, 1 / 60);
    assert(Math.abs(engine.player.y - 37) < 0.001, 'player climbs upward through tile and entity blocks without stopping');
    engine.player.vy = 60;
    for (let i = 0; i < 35; i++) engine.resolveCollisions(engine.player, 1 / 60);
    assert(Math.abs(engine.player.y - 72) < 0.001, 'player climbs downward through the same overlapping blocks');

    const normal = build(generated);
    normal.player._onLadder = false;
    for (let i = 0; i < 35; i++) normal.resolveCollisions(normal.player, 1 / 60);
    assert(normal.player.y >= 64, 'normal player movement still collides with the block');

    const adjacent = build(generated);
    adjacent.player.x = 34;
    adjacent.obstacles.push({ subtype: 'brown_brick_block', x: 32, y: 48, w: 16, h: 16, alive: true });
    for (let i = 0; i < 35; i++) adjacent.resolveCollisions(adjacent.player, 1 / 60);
    assert(adjacent.player.y >= 64, 'ladder pass-through does not disable neighbouring wall collisions');

    const other = build(generated);
    const enemy = { ...other.player, type: 'enemy', subtype: 'slime_normal' };
    for (let i = 0; i < 35; i++) other.resolveCollisions(enemy, 1 / 60);
    assert(enemy.y >= 64, 'other actors do not gain ladder pass-through');
  }
}

{
  const engine = makeEngine();
  const spring = {
    subtype: 'spring',
    baseTileId: 'kenney-pixel-platformer-16:Spring-Ready',
    tileId: 'kenney-pixel-platformer-16:Spring-Sprung',
    props: { kenneyPixelPlatformer: true }
  };
  assert.equal(engine.resolveEntityTileId(spring), 'kenney-pixel-platformer-16:Spring-Sprung', 'Pixel Platformer spring state sprites survive animation resolution');
}

{
  const engine = makeEngine();
  const conveyorDef = pixelPlatformerEntity('Conveyor 4 (Pixel Platformer)');
  const shortConveyorDef = pixelPlatformerEntity('Short Conveyor 4 (Pixel Platformer)');
  engine.map = {
    width: 100, height: 30, narrativeNodes: [],
    entities: [
      {
        type: 'obstacle', subtype: conveyorDef.subtype, x: 2, y: 3,
        tileId: conveyorDef.defaultTileId, props: structuredClone(conveyorDef.defaultProps)
      },
      {
        type: 'obstacle', subtype: shortConveyorDef.subtype, x: 6, y: 3,
        tileId: shortConveyorDef.defaultTileId, props: structuredClone(shortConveyorDef.defaultProps)
      }
    ]
  };
  engine.initEntities();
  const conveyor = engine.obstacles[0];
  const shortConveyor = engine.obstacles[1];
  assert.equal(conveyor.w, 48, 'shortened Pixel Platformer conveyors have a three-tile collision footprint');
  assert.equal(shortConveyor.w, 32, 'short Pixel Platformer conveyors have a two-tile collision footprint');
  assert.equal(engine.setConveyorDirection(conveyor, 'left'), true, 'Pixel Platformer conveyor direction can be set');
  assert.equal(engine.conveyorDirection(conveyor).x, -1, 'leftward conveyor direction carries to the left');
  assert.equal(conveyor.tileId, conveyor.baseTileId, 'changing conveyor direction preserves its assembled source tiles');
}


{
  const engine = makeEngine();
  const player = { subtype: 'player_stomper', x: 0, y: 0, w: 16, h: 16, facing: 1 };
  engine.player = player;
  engine.updateUI = () => {};
  const breakables = [
    'brown_crate', 'brown_plank_crate', 'brown_planks_crate', 'brown_warning_crate',
    'grey_brick_block', 'brown_brick_block', 'stomper_crate', 'stomper_breakable_brick'
  ];
  for (const subtype of breakables) {
    const obstacle = {
      type: 'obstacle', subtype, x: 16, y: 0, w: 16, h: 16,
      props: subtype === 'stomper_crate' ? { gemsSpawn: 0 } : {}
    };
    engine.obstacles = [obstacle];
    assert.equal(engine.stomperAttack(player, 'right', 'spin'), true, subtype + ' breaks on a Stomper spin');
    assert.equal(obstacle.destroyed, true, subtype + ' is destroyed by a Stomper spin');
  }

  const stompedBlock = { type: 'obstacle', subtype: 'stomper_crate', x: 0, y: 16, w: 16, h: 16, props: { gemsSpawn: 0 } };
  engine.obstacles = [stompedBlock];
  assert.equal(engine.stomperAttack(player, 'down', 'stomp'), true, 'Stomper stomp breaks its gem crate');
  assert.equal(stompedBlock.destroyed, true, 'Stomper stomp destroys the gem crate');

  const protectedBlock = { type: 'obstacle', subtype: 'stomper_breakable_brick', x: 0, y: -16, w: 16, h: 16, props: {} };
  engine.obstacles = [protectedBlock];
  assert.equal(engine.stomperAttack(player, 'up', 'blast'), false, 'upward hits are not Stomper block-breaking attacks');
  assert.equal(protectedBlock.destroyed, undefined, 'upward hits leave Stomper bricks intact');
  assert.equal(engine.stomperAttack({ ...player, subtype: 'player_beige' }, 'right', 'spin'), false, 'only the Stomper player can use Stomper attacks');

  const conveyor = { type: 'obstacle', subtype: 'conveyor', x: 16, y: 0, w: 16, h: 16, props: {} };
  engine.obstacles = [conveyor];
  assert.equal(engine.stomperAttack(player, 'right', 'spin'), false, 'conveyors are not attack-breakable');
  engine.destroyBlock(conveyor);
  assert.equal(conveyor.destroyed, undefined, 'conveyors are indestructible through the shared destruction path');

  for (const subtype of ['stomper_crate', 'stomper_breakable_brick']) {
    const blockAbove = { type: 'obstacle', subtype, x: 0, y: -16, w: 16, h: 16, props: subtype === 'stomper_crate' ? { gemsSpawn: 0 } : {} };
    engine.obstacles = [blockAbove];
    player._stomperAttackTargets = new Set();
    assert.equal(engine.stomperAttack(player, 'up', 'spin_jump'), true, subtype + ' breaks on a charged spin jump from below');
    assert.equal(blockAbove.destroyed, true, subtype + ' is destroyed by a charged spin jump');
  }
  const metalStrip = { type: 'obstacle', subtype: 'grey_brick_block', x: 16, y: 0, w: 16, h: 16, props: { kenneyPixelPlatformer: true, kenneyPixelPlatformerIndestructible: true }, tileId: 'Metal-Warning' };
  engine.obstacles = [metalStrip];
  assert.equal(engine.stomperAttack(player, 'right', 'spin'), false, 'Metal Block (Warning Strip) is not breakable by a Stomper spin');
  engine.destroyBlock(metalStrip);
  assert.equal(metalStrip.destroyed, undefined, 'Metal Block (Warning Strip) is indestructible');
}

{
  const engine = makeEngine();
  engine.updateUI = () => {};
  engine.player = { subtype: 'player_stomper', x: 1000, y: 1000, w: 16, h: 16, invincible: 0 };
  const gemCrate = { type: 'obstacle', subtype: 'stomper_crate', x: 16, y: 16, w: 16, h: 16, props: { gemsSpawn: 0 } };
  const stomperBrick = { type: 'obstacle', subtype: 'stomper_breakable_brick', x: 32, y: 16, w: 16, h: 16, props: {} };
  engine.obstacles = [gemCrate, stomperBrick];
  engine.bombs = [{ timer: 0, x: 24, y: 24 }];
  engine.updateBombs(0);
  assert.equal(gemCrate.destroyed, undefined, 'bombs cannot break Stomper gem crates');
  assert.equal(stomperBrick.destroyed, undefined, 'bombs cannot break Stomper bricks');
}

{
  const engine = makeEngine();
  engine.player = { subtype: 'player_stomper', x: 0, y: 16, w: 16, h: 16, vx: 0, vy: -100, invincible: 0 };
  engine.obstacles = [{ type: 'obstacle', subtype: 'grey_brick_block', x: 0, y: 0, w: 16, h: 16, props: {} }];
  engine.resolveCollisions = () => {};
  engine.updateObstacles(0);
  assert.equal(engine.obstacles[0].destroyed, undefined, 'Stomper head hits do not break generic bricks');
  assert.equal(engine.obstacles[0].yOffset, undefined, 'Stomper head hits do not trigger the block-bump animation');
}

{
  for (const subtype of ['stomper_walker', 'stomper_flyer']) {
    const engine = makeEngine();
    engine.updateUI = () => {};
    const prefix = subtype === 'stomper_walker' ? 'Stomper_Walking' : 'Stomper_Flying';
    const enemy = {
      type: 'enemy', subtype, x: 16, y: 16, w: 16, h: 16,
      vx: 0, vy: subtype === 'stomper_flyer' ? -40 : 0, alive: true,
      state: subtype === 'stomper_flyer' ? 'fly' : 'walk',
      tileId: prefix + (subtype === 'stomper_flyer' ? '_flying1' : '_walk1'),
      baseTileId: prefix + (subtype === 'stomper_flyer' ? '_flying1' : '_walk1'),
      props: {}
    };
    engine.player = {
      type: 'player', subtype: 'player_stomper', x: 16, y: 4, w: 16, h: 16,
      vx: 0, vy: 100, invincible: 0, starTime: 0
    };
    engine.enemies = [enemy];
    engine.checkPlayerEnemyCollisions();
    assert.equal(enemy.alive, true, subtype + ' survives a regular jump');
    assert.equal(enemy._stunned, true, subtype + ' is stunned by a regular jump');
    assert.equal(enemy.tileId, prefix + '_stunt1', subtype + ' displays its first stunned sprite');
    assert.equal(engine.player.vy, -250, 'a regular jump bounces off the stunned enemy');
    engine.updateEnemies(0.25);
    assert.equal(enemy.tileId, prefix + '_stunt2', subtype + ' animates its second stunned sprite');
    engine.updateEnemies(1);
    assert.equal(enemy._stunned, false, subtype + ' recovers after the stun duration');
    engine.player.y = 4;
    engine.player.vy = 100;
    engine.player.starTime = 1;
    engine.checkPlayerEnemyCollisions();
    assert.equal(enemy.alive, false, subtype + ' is defeated by a star-powered jump (the CSV star row defeats every enemy)');

    for (const attack of [
      { direction: 'right', type: 'spin', x: 16, y: 0 },
      { direction: 'down', type: 'stomp', x: 0, y: 16 }
    ]) {
      const target = { ...enemy, x: attack.x, y: attack.y, alive: true, _stunned: false };
      const player = { type: 'player', subtype: 'player_stomper', x: 0, y: 0, w: 16, h: 16, facing: 1 };
      engine.enemies = [target];
      engine.player = player;
      assert.equal(engine.stomperAttack(player, attack.direction, attack.type), true, subtype + ' is hit by a ' + attack.type);
      assert.equal(target.alive, false, subtype + ' is killed by a ' + attack.type);
    }
  }
}

{
  // Spike Sherpa slimes have "spike" in their subtype but are enemies: a side spin dash defeats them.
  for (const subtype of ['rr_spike_sherpa_slime', 'rr_spike_sherpa_slime_2', 'rr_spike_sherpa_slime_b']) {
    const engine = makeEngine();
    engine.updateUI = () => {};
    let hurts = 0;
    engine.damagePlayer = () => { hurts++; };
    const enemy = { type: 'enemy', subtype, x: 48, y: 0, w: 16, h: 16, vx: 0, vy: 0, alive: true, state: 'walk', tileId: 'Rocky-Roads-Spike-Sherpa-Slime-Walk-Frame-1', baseTileId: 'Rocky-Roads-Spike-Sherpa-Slime-Walk-Frame-1', props: {} };
    const player = { type: 'player', subtype: 'player_stomper', x: 0, y: 0, w: 16, h: 16, vx: 0, vy: 0, facing: 1, grounded: true, invincible: 0, starTime: 0, state: 'roll' };
    engine.player = player;
    engine.enemies = [enemy];
    for (let frame = 0; frame < 60 && enemy.alive && !hurts; frame++) {
      player.x += 7;
      engine.stomperAttack(player, 'right', 'spin');
      if (enemy.alive) enemy.x -= 0.375;
      engine.checkPlayerEnemyCollisions();
    }
    assert.equal(enemy.alive, false, subtype + ' is defeated by a side spin dash');
    assert.equal(hurts, 0, subtype + ' does not hurt the player on a side spin dash approach');
  }
}

{
  // Grey brick fireballs are obstacles: attacks cannot destroy them unless the Obstacles sheet says so.
  const engine = makeEngine();
  const fireball = { type: 'obstacle', subtype: 'brick_fireball', x: 0, y: 0, w: 16, h: 16, alive: true, _stunned: false, props: {}, tileId: 'fireball', baseTileId: 'fireball' };
  const player = { type: 'player', subtype: 'player_stomper', x: 0, y: 0, w: 16, h: 16, facing: 1 };
  for (const attack of [
    { direction: 'right', type: 'spin', x: 16, y: 0 },
    { direction: 'down', type: 'stomp', x: 0, y: 16 }
  ]) {
    const target = { ...fireball, x: attack.x, y: attack.y };
    engine.project = {};
    engine.enemies = [target];
    engine.player = { ...player };
    engine.stomperAttack(engine.player, attack.direction, attack.type);
    assert.equal(target.alive, true, 'brick fireball survives a ' + attack.type + ' by default');
  }
  const overridden = { ...fireball, x: 16, y: 0 };
  engine.project = { interactionRules: { obstacles: { brick_fireball: { spin: 'defeat' } } } };
  engine.enemies = [overridden];
  engine.player = { ...player };
  engine.stomperAttack(engine.player, 'right', 'spin');
  assert.equal(overridden.alive, false, 'the Obstacles sheet can make a brick fireball destructible');
}

{
  const engine = makeEngine();
  engine.gameState = 'playing';
  engine.player = { x: 0, y: 8, oldY: 7, w: 16, h: 16, grounded: false, vx: 0, vy: 0 };
  engine.isKeyDown = () => false;
  const platformSwitch = {
    type: 'obstacle', subtype: 'switch', x: 0, y: 16, w: 16, h: 16,
    tileId: 'kenney-pixel-platformer-16:Switch-Up',
    props: {
      kenneyPixelPlatformerSwitchReadyTileId: 'kenney-pixel-platformer-16:Switch-Up',
      kenneyPixelPlatformerSwitchPressedTileId: 'kenney-pixel-platformer-16:Switch-Down',
      color: 'yellow', pressed: false, behavior: 'switch_blocks'
    }
  };
  engine.map.layers = [];
  engine.getTileFlagsAt = () => null;
  engine.obstacles = [platformSwitch];
  assert.equal(engine.isSolid(0, 1), false, 'Pixel Platformer switches are not solid platforms');
  engine.checkObstacleCollisions();
  assert.equal(platformSwitch.props.pressed, false, 'touching a Pixel Platformer switch without B does not press it');
  engine.isKeyDown = (key) => key === 'action';
  engine.checkObstacleCollisions();
  assert.equal(platformSwitch.props.pressed, true, 'B while touching a Pixel Platformer switch presses it');
  engine.checkObstacleCollisions();
  assert.equal(platformSwitch.props.pressed, true, 'holding B does not toggle a Pixel Platformer switch repeatedly');
  assert.equal(platformSwitch.tileId, 'kenney-pixel-platformer-16:Switch-Down', 'pressed Pixel Platformer switches use the down sprite');
  assert.equal(engine.flags.switch_yellow, true, 'Pixel Platformer switches update their switch-block flag');
  engine.isKeyDown = () => false;
  engine.player.x = 32;
  engine.checkObstacleCollisions();
  engine.player.x = 0;
  engine.isKeyDown = (key) => key === 'action';
  engine.checkObstacleCollisions();
  assert.equal(platformSwitch.props.pressed, false, 'pressing B again on a Pixel Platformer switch toggles it');
}


{
  const engine = makeEngine();
  engine.updateUI = () => {};
  const k16BreakableDefs = platformerEntityDefinitions.filter(entity =>
    entity.source === 'Kenney 16x16' && entity.defaultProps?.kenney16Breakable
  );
  for (const def of k16BreakableDefs) {
    const obstacle = {
      type: 'obstacle', subtype: def.subtype, tileId: def.defaultTileId,
      baseTileId: def.defaultTileId, x: 16, y: 16, w: 16, h: 16,
      props: structuredClone(def.defaultProps)
    };
    engine.destroyBlock(obstacle);
    assert.equal(obstacle.destroyed, true, def.label + ' remains breakable');
  }
  const nonBreakableDef = platformerEntityDefinitions.find(entity =>
    entity.source === 'Kenney 16x16' && entity.defaultTileId === 'grey-brick-block'
  );
  const nonBreakable = {
    type: 'obstacle', subtype: nonBreakableDef.subtype, tileId: nonBreakableDef.defaultTileId,
    baseTileId: nonBreakableDef.defaultTileId, x: 16, y: 16, w: 16, h: 16,
    props: structuredClone(nonBreakableDef.defaultProps)
  };
  engine.destroyBlock(nonBreakable);
  assert.equal(nonBreakable.destroyed, undefined, 'other Kenney 16x16 bricks are indestructible');
  const legacyK16Block = {
    type: 'obstacle', subtype: 'brown_brick_block', tileId: 'red-brick-block',
    baseTileId: 'red-brick-block', x: 16, y: 16, w: 16, h: 16, props: { score: 0 }
  };
  engine.destroyBlock(legacyK16Block);
  assert.equal(legacyK16Block.destroyed, undefined, 'legacy placed Kenney 16x16 blocks preserve source-specific indestructibility');

  const metalBlockDef = pixelPlatformerEntity('Metal Block (Warning Strip) (Pixel Platformer)');
  const metalBlock = {
    type: 'obstacle', subtype: metalBlockDef.subtype, tileId: metalBlockDef.defaultTileId,
    baseTileId: metalBlockDef.defaultTileId, x: 16, y: 16, w: 16, h: 16,
    props: structuredClone(metalBlockDef.defaultProps)
  };
  engine.destroyBlock(metalBlock);
  assert.equal(metalBlock.destroyed, undefined, 'Pixel Platformer metal warning blocks cannot be destroyed');
  for (const label of ['Warning Block (Pixel Platformer)', 'Warning Block 2 (Pixel Platformer)']) {
    const warningDef = pixelPlatformerEntity(label);
    const warningBlock = {
      type: 'obstacle', subtype: warningDef.subtype, tileId: warningDef.defaultTileId,
      baseTileId: warningDef.defaultTileId, x: 16, y: 16, w: 16, h: 16,
      props: structuredClone(warningDef.defaultProps)
    };
    engine.destroyBlock(warningBlock);
    assert.equal(warningBlock.destroyed, undefined, label + ' cannot be destroyed');
  }
  // Saves placed before the indestructible flag existed still match by tile name.
  const staleWarning = {
    type: 'obstacle', subtype: 'grey_brick_block', tileId: 'kenney-pixel-platformer-16:Warning-Block',
    baseTileId: 'kenney-pixel-platformer-16:Warning-Block', x: 16, y: 16, w: 16, h: 16, props: { score: 0 }
  };
  engine.destroyBlock(staleWarning);
  assert.equal(staleWarning.destroyed, undefined, 'stale Warning Block saves stay unbreakable');

  const ladderDef = pixelPlatformerEntity('Metal Ladder Block (Pixel Platformer)');
  const ladderBlock = {
    type: 'obstacle', subtype: ladderDef.subtype, tileId: ladderDef.defaultTileId,
    baseTileId: ladderDef.defaultTileId, x: 16, y: 16, w: 16, h: 16,
    props: structuredClone(ladderDef.defaultProps)
  };
  engine.destroyBlock(ladderBlock);
  assert.equal(ladderBlock.destroyed, undefined, 'warning ladder blocks cannot be destroyed');
}

{
  const engine = makeEngine();
  const player = { subtype: 'player_stomper', x: 0, y: 0, w: 16, h: 16, facing: 1 };
  const kenney16Block = {
    type: 'obstacle', subtype: 'coin_block', tileId: 'grey-coin-block', baseTileId: 'grey-coin-block',
    x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1,
    props: { kenney16SpriteSet: 'block', kenney16BlockKind: 'coin', contents: 'coin_gold' }
  };
  engine.player = player;
  engine.obstacles = [kenney16Block];
  assert.equal(engine.stomperAttack(player, 'right', 'spin'), true, 'Stomper spin hits a Kenney 16x16 content block');
  assert.equal(kenney16Block.tileId, 'darkbrown-coin-block', 'used Kenney 16x16 content blocks switch to the dark-brown matching sprite');
  assert.equal(engine.coins, 1, 'Stomper spin pops the block coin out');
  engine.updateObstacles(0.04);
  assert(kenney16Block.xOffset < 0, 'spin-hit blocks bump opposite the attack direction');
  engine.updateObstacles(0.12);
  assert.equal(kenney16Block.xOffset, 0, 'spin-hit blocks return to their original position');

  const pixelBlockDef = pixelPlatformerEntity('Coin Block (Pixel Platformer)');
  const pixelBlock = {
    type: 'obstacle', subtype: pixelBlockDef.subtype, tileId: pixelBlockDef.defaultTileId,
    baseTileId: pixelBlockDef.defaultTileId, x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1,
    props: structuredClone(pixelBlockDef.defaultProps)
  };
  engine.player = { ...player, _stomperAttackTargets: new Set() };
  engine.obstacles = [pixelBlock];
  assert.equal(engine.stomperAttack(engine.player, 'right', 'spin'), true, 'Stomper spin also activates a Pixel Platformer content block');
  assert.equal(pixelBlock.tileId, pixelBlockDef.defaultProps.kenneyPixelPlatformerSpentTileId, 'Pixel Platformer blocks retain their source spent sprite');

  const lock = {
    type: 'obstacle', subtype: 'lock_block_red', x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1,
    props: { kenney16SpriteSet: 'lock', locked: false, contents: 'coin_gold' }
  };
  const itemCountBeforeLock = engine.items.length;
  engine.player = { ...player, _stomperAttackTargets: new Set() };
  engine.obstacles = [lock];
  assert.equal(engine.stomperAttack(engine.player, 'right', 'spin'), false, 'Stomper spin leaves every lock block untouched');
  assert.equal(engine.items.length, itemCountBeforeLock, 'lock blocks do not eject contents during a spin attack');
}

{
  const engine = makeEngine();
  const ladderBlock = {
    type: 'obstacle', subtype: 'heart_block', tileId: 'yellow-exclam-b-block',
    baseTileId: 'yellow-exclam-b-block', x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1,
    props: { kenney16SpriteSet: 'block', kenney16BlockKind: 'exclam', contents: 'ladder', ladderHeight: 3 }
  };
  const player = { subtype: 'player_stomper', x: 0, y: 0, w: 16, h: 16, facing: 1 };
  engine.obstacles = [ladderBlock];
  assert.equal(engine.stomperAttack(player, 'right', 'spin'), true, 'Stomper spin releases a ladder from a Kenney 16x16 block');
  assert.equal(ladderBlock.tileId, 'darkbrown-exclam-b-block', 'ladder blocks use their matching spent block sprite');
  assert.equal(ladderBlock.subtype, 'yellow_block_ladder', 'released ladder enters the existing ladder extension state');
  assert(!engine.obstacles.includes(ladderBlock) && engine.enemies.includes(ladderBlock), 'released ladder has one runtime entity');
  assert.equal(ladderBlock.props.kenneyPixelPlatformerLadderTopTileId, 'ladder-top', 'Kenney ladders use the source-specific top sprite');
}

{
  // Heart and Coin content blocks store no contents prop; their kind decides what comes out.
  const player = { subtype: 'player_stomper', x: 0, y: 0, w: 16, h: 16, facing: 1 };
  const heart16 = { type: 'obstacle', subtype: 'heart_block', tileId: 'brown-exclam-block', baseTileId: 'brown-exclam-block', x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1,
    props: { kenney16SpriteSet: 'block', kenney16BlockKind: 'exclam', kenney16BlockVariant: '' } };
  const coin16 = { type: 'obstacle', subtype: 'coin_block', tileId: 'brown-coin-block', baseTileId: 'brown-coin-block', x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1,
    props: { kenney16SpriteSet: 'block', kenney16BlockKind: 'coin', kenney16BlockVariant: '' } };
  const heartPixel = { type: 'obstacle', subtype: 'heart_block', tileId: 'kenney-pixel-platformer-16:Yellow-Exclam-Block', baseTileId: 'kenney-pixel-platformer-16:Yellow-Exclam-Block', x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1,
    props: { kenneyPixelPlatformer: true, hits: 1, kenneyPixelPlatformerBlockKind: 'exclam', kenneyPixelPlatformerSpentTileId: 'kenney-pixel-platformer-16:Spent-Exclam-Block' } };
  const coinPixel = { type: 'obstacle', subtype: 'coin_block', tileId: 'kenney-pixel-platformer-16:Yellow-Coin-Block', baseTileId: 'kenney-pixel-platformer-16:Yellow-Coin-Block', x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1,
    props: { kenneyPixelPlatformer: true, hits: 1, kenneyPixelPlatformerBlockKind: 'coin', kenneyPixelPlatformerSpentTileId: 'kenney-pixel-platformer-16:Spent-Coin-Block' } };
  const greenBlock = { type: 'obstacle', subtype: 'brown_brick_block', tileId: 'green-block', baseTileId: 'green-block', x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1, props: {} };
  const oneUpEngine = makeEngine();
  oneUpEngine.player = { ...player, _stomperAttackTargets: new Set() };
  oneUpEngine.obstacles = [greenBlock];
  assert.equal(oneUpEngine.stomperAttack(oneUpEngine.player, 'right', 'spin'), true, 'green block is hit');
  const releasedOneUp = oneUpEngine.items.find(item => item.subtype === '1up');
  assert(releasedOneUp && releasedOneUp.tileId === 'green-mushroom-small' && releasedOneUp.baseTileId === 'green-mushroom-small', 'green block 1-Up draws the green mushroom sprite instead of the missing 1up tile');
  const oneUpPickup = makeEngine();
  oneUpPickup.player = { ...player, _stomperAttackTargets: new Set() };
  oneUpPickup.lives = 3;
  oneUpPickup.items = [{ type: 'item', subtype: '1up', tileId: 'green-mushroom-small', baseTileId: 'green-mushroom-small', x: player.x, y: player.y, w: player.w, h: player.h, props: {} }];
  oneUpPickup.checkItemCollisions();
  assert.equal(oneUpPickup.lives, 4, 'collecting a 1-Up adds a life');
  assert.equal(oneUpPickup.inventory['1up'], undefined, 'collecting a 1-Up does not add a 1-Up to the inventory');
  for (const [color, contents, tileId] of [['red', 'heart', 'ui-heart-full'], ['yellow', 'coin_gold', 'coin-gold'], ['blue', 'bomb', 'kenney-16x16:bomb']]) {
    const switchEngine = makeEngine();
    switchEngine.player = { ...player, _stomperAttackTargets: new Set() };
    switchEngine.flags['switch_' + color] = true;
    switchEngine.obstacles = [{ type: 'obstacle', subtype: 'switch_block_' + color, tileId: color + '-block', baseTileId: color + '-block', x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1, props: { kenney16SpriteSet: 'switch_block' } }];
    assert.equal(switchEngine.stomperAttack(switchEngine.player, 'right', 'spin'), true, 'switch_block_' + color + ' is hit');
    const releasedSwitch = switchEngine.items.find(item => item.subtype === contents);
    assert(releasedSwitch && releasedSwitch.tileId === tileId && releasedSwitch.baseTileId === tileId, 'Kenney 16x16 ' + color + ' switch block releases the Kenney ' + contents + ' visual');
  }
  for (const [blockTile, contents, pickupTile, spriteSet] of [
    ['yellow-block', 'coin_gold', 'coin-gold', 'coin'],
    ['blue-block', 'bomb', 'kenney-16x16:bomb', 'bomb'],
    ['red-block', 'heart', 'ui-heart-full', 'heart']
  ]) {
    const def = platformerEntityDefinitions.find(entity => entity.source === 'Kenney 16x16' && entity.defaultTileId === blockTile && entity.defaultProps?.kenney16Block);
    assert(def, blockTile + ' remains in the Kenney 16x16 palette');
    for (const props of [structuredClone(def.defaultProps), {}]) {
      const engine = makeEngine();
      const block = { type: def.type, subtype: def.subtype, tileId: blockTile, baseTileId: blockTile,
        x: 16, y: 0, w: 16, h: 16, props };
      assert.equal(engine.stomperHitBlockContents(block, player, 'up'), true, blockTile + ' releases its contents');
      const item = engine.items.find(item => item.subtype === contents);
      assert(item, blockTile + ' releases ' + contents);
      assert.equal(item.tileId, pickupTile, blockTile + ' uses the matching Kenney 16x16 collectible, including old placements');
      assert.equal(item.baseTileId, pickupTile);
      assert.equal(item.props.kenney16SpriteSet, spriteSet, 'pickup animation props match the 16x16 sprite set');
      assert.equal(engine.resolveEntityTileId(item), pickupTile, 'animation resolution retains the correct collectible');
    }
  }
  for (const tileId of ['coin_gold', 'heart', 'bomb']) {
    assert(platformerEntityDefinitions.some(entity => entity.type === 'item' && entity.defaultTileId === tileId), 'Kenney Platformer 1.1 ' + tileId + ' is preserved');
  }
  assert(/ent\.subtype === '1up'\) return 70;/.test(rendererTemplateSource), '1-Up draws in front of all other entities');
  {
    const engineSourceForHill = engineTemplateSource;
    assert(engineSourceForHill.includes('Math.round(e.y / ts) - Math.floor(py_hill / ts) + 1'), 'Hill Bully grows to the row the player is on');
    assert(!engineSourceForHill.includes('_maxHeight'), 'Hill Bully has no height cap');
    assert(engineSourceForHill.includes('(e.props?.speed || 1.5) * 0.25 * 60'), 'Hill Bully moves at 25% of its previous speed');
    const draws = [];
    const clips = [];
    const hillRenderer = Object.create(Renderer.prototype);
    hillRenderer.ctx = { save() {}, restore() {}, beginPath() {}, clip() {}, rect(...args) { clips.push(args); } };
    hillRenderer.drawTile = (...args) => draws.push(args);
    for (const height of [1, 1.5, 1.99, 2, 2.01, 2.5]) {
      draws.length = 0;
      hillRenderer.drawHillBully({ _height: height, tileId: 'hill_top_smile' }, 32, 160, 16);
      assert.equal(draws[0][0], 'hill_top_smile', 'the face remains at the composite top');
      assert.equal(draws[0][2], 160 - (height - 1) * 16, 'Hill Bully head rises continuously, including across whole-cell heights');
      assert.equal(draws.length, Math.ceil(height), 'extra body tiles are appended below the head');
      for (let i = 1; i < draws.length; i++) {
        assert.equal(draws[i][0], 'hill');
        assert.equal(draws[i][2], draws[0][2] + i * 16, 'body tiles move with the head without stretching');
      }
      const clip = clips.at(-1);
      assert.equal(clip[1] + clip[3], 176, 'the buried body is clipped at the fixed ground line');
    }
  }
  for (const [contents, tileId] of [['mushroom', 'generic-platformer:Mushroom-Small'], ['fire_flower', 'generic-platformer:Flower']]) {
    const powerEngine = makeEngine();
    powerEngine.player = { ...player, _stomperAttackTargets: new Set() };
    powerEngine.obstacles = [{ type: 'obstacle', subtype: 'brown_brick_block', tileId: 'brown-block', baseTileId: 'brown-block', x: 16, y: 0, w: 16, h: 16, _hitsLeft: 1, props: { contents } }];
    assert.equal(powerEngine.stomperAttack(powerEngine.player, 'right', 'spin'), true, contents + ' block is hit');
    const released = powerEngine.items.find(item => item.subtype === contents);
    assert(released && released.tileId === tileId && released.baseTileId === tileId, contents + ' block releases an item that draws its own sprite');
  }
  for (const [block, label] of [[heart16, 'Kenney 16x16 heart'], [heartPixel, 'Pixel Platformer heart']]) {
    const engine = makeEngine();
    const before = engine.items.length;
    engine.player = { ...player, _stomperAttackTargets: new Set() };
    engine.obstacles = [block];
    assert.equal(engine.stomperAttack(engine.player, 'right', 'spin'), true, label + ' block is hit');
    assert.equal(engine.items.length, before + 1, label + ' block releases its heart item');
  }
  for (const [block, label] of [[coin16, 'Kenney 16x16 coin'], [coinPixel, 'Pixel Platformer coin']]) {
    const engine = makeEngine();
    engine.player = { ...player, _stomperAttackTargets: new Set() };
    engine.obstacles = [block];
    assert.equal(engine.stomperAttack(engine.player, 'right', 'spin'), true, label + ' block is hit');
    assert.equal(engine.coins, 1, label + ' block pops out a coin');
  }
}

{
  const engine = makeEngine();
  const player = {
    subtype: 'player_stomper', x: 0, y: 16, w: 16, h: 16, grounded: true,
    vx: 0, vy: 0, facing: 1, _stomperDuckCharge: 0.8,
    _stomperControls: { down: true, jump: false }
  };
  const brick = { type: 'obstacle', subtype: 'brown_brick_block', x: 0, y: 0, w: 16, h: 16, props: {} };
  const keys = { down: true, jump: true };
  engine.isSolid = () => false;
  engine.isKeyDown = key => !!keys[key];
  engine.obstacles = [brick];
  engine.updateStomperMovement(1 / 60, player, { duckChargeSeconds: 0.55, blastForce: 620 });
  assert.equal(player._stomperMode, 'spin_jump', 'charged down-then-jump release has a distinct spin-jump state');
  assert.equal(brick.destroyed, true, 'the charged spin jump breaks generic breakable blocks from below');
}

{
  const engine = makeEngine();
  const debris = [
    'kenney-pixel-platformer-16:Particle-Brown-Brick',
    'kenney-pixel-platformer-16:Particle-Brown-Brick-2'
  ];
  engine.destroyBlock({
    type: 'obstacle', subtype: 'brown_crate', x: 16, y: 16, w: 16, h: 16,
    props: { contents: '', kenneyPixelPlatformerBreakParticles: debris }
  });
  assert.deepEqual(engine.particleEmitters.map(emitter => emitter.tileId), [debris[0], debris[1], debris[0], debris[1]], 'Pixel Platformer crates break into the two requested Kenney brick particle sprites');
}

{
  const { getExportResolution } = await import('../export/export-resolution.js');
  const crop = getExportResolution(0.5, 4);
  const engine = makeEngine();
  engine.baseViewportW = crop.renderWidth;
  engine.baseViewportH = crop.renderHeight;
  engine.baseWorldViewportW = crop.worldWidth;
  engine.baseWorldViewportH = crop.worldHeight;
  engine.editorZoom = crop.renderScale;
  engine.referenceTileSize = 16;
  for (const tileSize of [16, 32, 64]) {
    engine.applyLevelViewport({ tileSize });
    assert.equal(engine.renderScale, 4, tileSize + 'px level tiles render at the editor zoom');
    assert.equal(engine.VW, 240, tileSize + 'px tiles at 400% zoom keep a 240px pre-magnification world crop');
    assert.equal(engine.VH, 135, tileSize + 'px tiles at 400% zoom keep a 135px pre-magnification world crop');
    assert.equal(engine.baseViewportW, 960, 'the output surface stays 960 wide');
    assert.equal(engine.baseViewportH, 540, 'the output surface stays 540 tall');
  }
}

{
  // Launch velocities are authored in the 32px reference space and must scale
  // with the level's tile size so a spring throws the same number of tiles.
  const engine = makeEngine();
  const up = { props: { force: 750 } };
  const sideDefault = { props: {} };
  for (const [tileSize, scale] of [[16, 0.5], [32, 1], [64, 2]]) {
    engine.physicsScale = scale;
    assert.equal(engine.springForce(up, 'up'), 750 * scale, tileSize + 'px springs scale their vertical force');
    assert.equal(engine.springForce(sideDefault, 'right'), 10000 * scale, tileSize + 'px springs scale the default horizontal force');
    const rise = (engine.springForce(up, 'up') ** 2) / (2 * 800 * scale) / tileSize;
    assert.ok(Math.abs(rise - (750 ** 2) / (2 * 800) / 32) < 1e-9, tileSize + 'px springs rise the same number of tiles');
  }
  for (const source of [engineTemplateSource]) {
    assert(!/const bounceSpeed = 250;/.test(source), 'rotated stomp bounce is scaled');
    assert(/const force = this\.springForce\(obs, dir\);/.test(source), 'the player spring path uses the scaled helper');
  }
}

{
  const engine = makeEngine();
  engine.entityAnimations.kenney16_fireball_red = { idle: ['red-fireball-1', 'red-fireball-2', 'red-fireball-3', 'red-fireball-4'] };
  const fireball = {
    type: 'obstacle', subtype: 'lava_fireball',
    props: { animationPrefix: 'kenney16_fireball_red' },
    tileId: 'red-fireball-1', baseTileId: 'red-fireball-1', state: 'idle', animTimer: 0.16
  };
  assert.equal(engine.resolveEntityTileId(fireball), 'red-fireball-2', 'Kenney 16x16 fireballs advance through their animation frames');
}

{
  const engine = makeEngine();
  engine.entityAnimations.kenneyPixelPlatformerCoin = { idle: [
    'kenney-pixel-platformer-16:Coin-Frame-1',
    'kenney-pixel-platformer-16:Coin-Frame-2'
  ] };
  const coin = {
    type: 'item', subtype: 'coin_gold', state: 'idle', animTimer: 0.16,
    tileId: 'kenney-pixel-platformer-16:Coin-Frame-1',
    baseTileId: 'kenney-pixel-platformer-16:Coin-Frame-1',
    props: { kenneyPixelPlatformer: true }
  };
  assert.equal(engine.resolveEntityTileId(coin), 'kenney-pixel-platformer-16:Coin-Frame-2', 'Kenney Pixel Platformer coins, including older placed ones, advance between both frames');
}

{
  const engine = makeEngine();
  const flag = {
    type: 'goalpost', subtype: 'goal_flag', tileId: 'red-flag-droop', baseTileId: 'red-flag-droop',
    x: 32, y: 64, w: 16, h: 16, state: 'idle', animTimer: 0, props: { kenney16FlagColor: 'red' }
  };
  engine.goalposts = [flag];
  engine.updateGoalposts(0.8);
  assert.equal(flag.tileId, 'red-flag-droop', 'Kenney flags stay at their base before player contact');
  engine.player = { x: 40, y: 32, w: 16, h: 16 };
  engine.recording = { mode: 'idle' };
  engine.isKeyDown = () => false;
  engine.getGoalTileAtPlayer = () => null;
  engine.checkGoalpostCollisions();
  assert.equal(flag._kenney16FlagStarted, true, 'touching the flagpole starts its raise animation');
  engine.updateGoalposts(0.8);
  assert.equal(flag.tileId, 'red-flag-1', 'Kenney flags finish raising into their first wave frame');
  engine.updateGoalposts(0.16);
  assert.equal(flag.tileId, 'red-flag-2', 'Kenney flags alternate between both waving frames');
}

{
  const engine = makeEngine();
  engine.player = { x: 0, y: 0, w: 16, h: 16 };
  engine.items = [{ type: 'item', subtype: 'bomb', x: 0, y: 0, w: 16, h: 16, props: { kenney16SpriteSet: 'bomb' } }];
  engine.spawnEntityFx = () => {};
  engine.updateUI = () => {};
  engine.checkItemCollisions();
  assert.equal(engine.inventory.kenney16_bomb, 1, 'collecting the Kenney bomb selects its matching placed-bomb visuals');
  engine.bombs = [];
  engine.placeBomb();
  assert.equal(engine.bombs[0].spriteSet, 'kenney16', 'placed Kenney bombs use the animated red/yellow sprite set');
  assert.equal(engine.inventory.kenney16_bomb, 0, 'placing a Kenney bomb consumes its visual style token');
}

{
  const engine = makeEngine();
  engine.player = { x: 0, y: 8, w: 16, h: 16, vx: 0, vy: 100, grounded: false };
  engine.gameState = 'playing';
  engine.isKeyDown = () => false;
  engine.tileFlags = {};
  const spring = {
    type: 'obstacle', subtype: 'spring', x: 0, y: 16, w: 16, h: 16, rotation: 0,
    state: 'idle', tileId: 'spring-down', baseTileId: 'spring-down',
    props: { force: 750, kenney16SpriteSet: 'spring', kenney16SpringDirection: 'up' }
  };
  engine.obstacles = [spring];
  engine.checkObstacleCollisions();
  assert.equal(spring.tileId, 'spring-sprung', 'triggering a Kenney spring shows its sprung frame');
  engine.updateObstacles(0.2);
  assert.equal(spring.tileId, 'spring-up', 'Kenney springs settle on the raised frame after the sprung frame');
}

{
  const engine = makeEngine();
  engine.player = { x: 0, y: 16, oldY: 16, w: 16, h: 16, vx: 0, vy: 0, grounded: false };
  engine.gameState = 'playing';
  engine.isKeyDown = () => false;
  const switchEntity = {
    type: 'obstacle', subtype: 'switch', x: 12, y: 16, w: 16, h: 16, tileId: 'red-switch',
    props: { color: 'red', pressed: false, behavior: 'switch_blocks', kenney16SpriteSet: 'switch', kenney16SwitchVariant: 'plain' }
  };
  const switchBlock = {
    type: 'obstacle', subtype: 'switch_block_red', x: 32, y: 0, w: 16, h: 16, tileId: null, baseTileId: 'red-block',
    props: { switchColor: 'red', solid: false, contents: 'heart', kenney16SpriteSet: 'switch_block' }
  };
  engine.obstacles = [switchEntity, switchBlock];
  engine.checkObstacleCollisions();
  assert.notEqual(engine.flags.switch_red, true, 'side contact does not activate a Kenney switch');

  engine.player = { x: 12, y: 8, oldY: 7, w: 16, h: 16, vx: 0, vy: 0, grounded: true };
  engine.checkObstacleCollisions();
  assert.notEqual(engine.flags.switch_red, true, 'overlapping a Kenney switch without B does not activate it');
  engine.isKeyDown = (key) => key === 'action';
  engine.checkObstacleCollisions();
  assert.equal(engine.flags.switch_red, true, 'B while overlapping a Kenney switch activates it');
  assert.equal(switchEntity.tileId, 'red-switch-down', 'an activated Kenney switch uses its pressed frame');
  engine.updateObstacles(1 / 60);
  assert.equal(switchBlock.tileId, 'red-block', 'an active Kenney switch fills its dashed block with the solid sprite');
}

{
  const engine = makeEngine();
  engine.map.layers = [];
  engine.player = { x: 10000, y: 10000, w: 16, h: 16, invincible: 0 };
  const fireballBlock = {
    type: 'obstacle', subtype: 'brick_fireball', x: 16, y: 16, w: 16, h: 16,
    alive: true, isHazard: true, state: 'idle', animTimer: 0, props: { orbitSpeed: 2, kenney16OrbitFireballColor: 'red' }
  };
  engine.enemies = [fireballBlock];
  engine.updateEnemies(0.14);
  assert.equal(fireballBlock._rotation, 0, 'Kenney block fireball rotation holds for a normal enemy frame interval');
  engine.updateEnemies(0.02);
  assert.equal(fireballBlock._rotation, 1, 'Kenney block fireball rotates at the normal enemy walking cadence');
}

{
  const engine = makeEngine();
  engine.entityAnimations.kenney16_fly_blue = { fly: ['fly-blue-1', 'fly-blue-2'] };
  const fly = {
    type: 'enemy', subtype: 'kenney16_fly_blue',
    props: { animationPrefix: 'kenney16_fly_blue', deathTileId: 'fly-blue-dead', deathDuration: 2 },
    tileId: 'fly-blue-1', baseTileId: 'fly-blue-1', state: 'fly', animTimer: 0.2,
    alive: true, vx: 40, vy: -20
  };
  assert.equal(engine.resolveEntityTileId(fly), 'fly-blue-2', 'Kenney 16x16 flies resolve their second animation frame');
  engine.spawnEntityFx = () => {};
  engine._spawnDrop = () => {};
  engine.updateUI = () => {};
  engine.enemies = [fly];
  engine.killEnemy(fly);
  assert.equal(fly.tileId, 'fly-blue-dead', 'killed Kenney enemies switch to their dead frame');
  assert.equal(fly.alive, true, 'dead frames remain visible during their display timer');
  engine.updateEnemies(1.5);
  assert.equal(fly.alive, true, 'dead frame remains visible for two seconds');
  engine.updateEnemies(0.5);
  assert.equal(fly.alive, false, 'dead enemy is removed when the display timer expires');
}

{
  const engine = makeEngine();
  engine.map = { width: 8, height: 8, layers: [] };
  engine.getTileFlagsAt = (_tx, ty) => ty === 2 ? { solid: false } : null;
  engine.obstacles = [{
    type: 'obstacle', subtype: 'coin_block', x: 0, y: 32, w: 16, h: 16, alive: true
  }];
  const walker = {
    type: 'enemy', subtype: 'test-walker', x: 12, y: 16, w: 8, h: 16,
    vx: 0, vy: 0, grounded: true, direction: 1, timer: 0, animTimer: 0, alive: true,
    props: { pattern: 'walk', speed: 1 }
  };
  engine.enemies = [walker];
  engine.resolveCollisions = () => {};
  engine.checkWraps = () => {};
  engine.updateEnemies(1 / 60);
  assert.equal(walker.direction, -1, 'walkers turn before leaving a solid block entity');
  assert.equal(walker.vx, -60, 'ledge detection reverses horizontal motion over block entities');
}

{
  const element = () => ({
    style: {}, hidden: false, children: [], listeners: {}, value: '',
    setAttribute() {},
    addEventListener(type, listener) { this.listeners[type] = listener; },
    append(...children) { this.children.push(...children); },
    appendChild(child) { this.children.push(child); },
    replaceChildren(...children) { this.children.splice(0, this.children.length, ...children); },
    focus() {}
  });
  const level = (id, entities = []) => ({
    id, width: 40, height: 20, tileSize: 16, entities, layers: [], narrativeNodes: [], variables: {}
  });
  const startLevel = level('start');
  const arena = level('arena', [
    { id: 'player', type: 'spawnpoint', subtype: 'player_stomper', x: 1, y: 1, tileId: 'Stomper_Player_run1', props: {} },
    { id: 'toaster', type: 'obstacle', subtype: 'stomper_spike_block_right', x: 4, y: 4, tileId: 'Stomper_Terrain_spike-block', props: { cycleDuration: 1, activeFrom: 0.01 } },
    { id: 'fixed-spikes', type: 'obstacle', subtype: 'stomper_spikes_left', x: 12, y: 8, tileId: 'Stomper_Terrain_spikes_out', props: { score: 0, spikeDirection: 'left' } },
    { id: 'spitter', type: 'obstacle', subtype: 'stomper_shooting_block_left', x: 8, y: 4, tileId: 'Stomper_Object_shooting_shooting-head', props: { firstShotDelay: 0.1, interval: 1, direction: 'left', speed: 100 } }
  ]);
  const engine = makeEngine();
  Object.assign(engine, {
    project: { levels: [startLevel, arena], hudConfig: { initialLives: 3 }, overworld: null },
    map: arena,
    activeLevelId: 'arena',
    levelElapsedSeconds: 42,
    startScreenConfig: { startLevelId: 'start' },
    referenceTileSize: 16,
    maxHealth: 3,
    keys: {},
    _touch: {},
    _initialLevelStates: new Map([startLevel, arena].map(map => [map.id, JSON.parse(JSON.stringify({
      entities: map.entities, narrativeNodes: map.narrativeNodes, variables: map.variables
    }))])),
    _initialOverworldState: null,
    clearedLevelIds: new Set(),
    audio: { play() {}, setBackgroundMusic() {} },
    renderer: {},
    recording: { mode: 'idle' }
  });
  const hadDocument = Object.prototype.hasOwnProperty.call(globalThis, 'document');
  const originalDocument = globalThis.document;
  globalThis.document = { createElement: element, body: element() };
  try {
    engine.setupRestartModal();
    engine.showRestartModal();
    assert.deepEqual(engine._restartModalLevelSelect.children.map(option => option.value), ['start', 'arena'], 'restart modal offers the current and cleared levels');
    engine._restartModalButton.listeners.click();
  } finally {
    if (hadDocument) globalThis.document = originalDocument;
    else delete globalThis.document;
  }
  assert.equal(engine.activeLevelId, 'arena', 'restart returns to the level where the player died');
  assert.equal(engine.levelElapsedSeconds, 0, 'restarting a level resets its elapsed HUD timer');
  const toaster = engine.obstacles.find(obstacle => obstacle.id === 'toaster');
  const fixedSpikes = engine.obstacles.find(obstacle => obstacle.id === 'fixed-spikes');
  const spitter = engine.obstacles.find(obstacle => obstacle.id === 'spitter');
  assert.deepEqual([toaster.x, toaster.y, fixedSpikes.x, fixedSpikes.y, spitter.x, spitter.y], [64, 64, 192, 128, 128, 64], 'restart rebuilds Stomper hazards at their authored tile positions');
  engine.updateObstacles(0.11);
  assert.equal(toaster._spikesOut, true, 'restarted toaster resumes its spike cycle');
  const projectile = engine.enemies.find(enemy => enemy.subtype === 'stomper_projectile');
  assert(projectile && projectile.vx < 0, 'restarted spitter fires in its authored direction');
  engine.player = { x: 80, y: 64, w: 16, h: 16, subtype: 'player_stomper', invincible: 0, starTime: 0, vx: 0, vy: 0, facing: 1 };
  engine.checkPlayerEnemyCollisions();
  assert(engine.player.invincible > 0, 'restarted toaster retains its collision damage');
  engine.player.invincible = 0;
  engine.player.x = projectile.x;
  engine.player.y = projectile.y;
  engine.checkPlayerEnemyCollisions();
  assert.equal(projectile.alive, false, 'restarted spitter projectile collides with and is consumed by the player');
  engine.player.invincible = 0;
  engine.player.x = 194;
  engine.player.y = 128;
  engine.checkPlayerEnemyCollisions();
  assert(engine.player.invincible > 0, 'restarted fixed spikes retain their directional collision');
}

{
  const engine = makeEngine();
  engine.map.entities = [
    { id: 'gem', type: 'item', subtype: 'stomper_gem', x: 1, y: 2, tileId: 'Stomper_Object_gems_gem1', props: {} },
    { id: 'crate', type: 'obstacle', subtype: 'stomper_crate', x: 3, y: 2, tileId: 'Stomper_Object_crates_crate', props: { gemsSpawn: 3 } },
    { id: 'door', type: 'goalpost', subtype: 'stomper_door', x: 8, y: 2, tileId: 'door', props: { requiredGems: 2 } }
  ];
  engine.initEntities();
  assert.equal(engine.levelGemTotal, 4, 'placed gems and crate contents form the level total');
  const door = engine.goalposts[0];
  engine.updateGoalposts(0);
  assert.equal(door.state, 'idle', 'door stays locked below its explicit requirement');
  engine.inventory.stomper_gem = 2;
  engine.updateGoalposts(0);
  assert.equal(door.state, 'active', 'door opens at its explicit requirement, independently of the HUD total');
  engine.updateUI();
  assert.equal(engine.renderer.hudData.gemsRequired, 4, 'HUD total includes placed gems and unopened crate payload');
}

{
  const engine = makeEngine();
  const gem = {
    type: 'item', subtype: 'stomper_gem', x: 2, y: 7, w: 16, h: 16,
    vx: 0, vy: 0, grounded: false, animTimer: 0, state: 'spin',
    tileId: 'Stomper_Object_gems_gem1', baseTileId: 'Stomper_Object_gems_gem1', collected: false
  };
  engine.items = [gem];
  engine.updateItems(0.15);
  assert.equal(gem.y, 7, 'placed gems do not receive gravity');
  assert.equal(gem.tileId, 'gem2', 'gem frames advance from the stable base tile');
  const sapphire = { ...gem, subtype: 'stomper_sapphire', tileId: 'Stomper_Object_star_zaphire1', baseTileId: 'Stomper_Object_star_zaphire1', animTimer: 0 };
  engine.items = [sapphire];
  engine.updateItems(0.15);
  assert.equal(sapphire.y, 7, 'placed sapphires do not receive gravity');
  assert.equal(sapphire.tileId, 's2', 'sapphire frames advance');
}

{
  const engine = makeEngine();
  const crate = { subtype: 'stomper_crate', x: 32, y: 32, w: 16, h: 16, props: { gemsSpawn: 2 } };
  engine.destroyBlock(crate);
  assert.equal(engine.items.length, 2, 'crate emits the configured number of gems');
  assert(engine.items.every(item => item.isPhysicsDrop), 'only crate-emitted gems opt into gravity');
  engine.items.forEach(item => { item.grounded = false; });
  const initialVy = engine.items[0].vy;
  engine.updateItems(0.1);
  assert(engine.items.every(item => item.vy > initialVy && item.y !== 32 - 16 * 0.4), 'crate-emitted gems enter the physics path');
}

{
  const engine = makeEngine();
  const item = {
    type: 'item', subtype: 'stomper_gem', x: 0, y: 0, w: 16, h: 16,
    collected: false, props: { score: 200 }, tileId: 'gem1', baseTileId: 'gem1'
  };
  engine.items = [item];
  engine.player = { x: 0, y: 0, w: 16, h: 16 };
  engine.checkItemCollisions();
  engine.checkItemCollisions();
  assert.equal(engine.inventory.stomper_gem, 1, 'pickup updates gem inventory once');
  assert.equal(engine.score, 200, 'pickup score is awarded once');
}

{
  const engine = makeEngine();
  const legacyCoin = { type: 'item', subtype: 'coin', x: 0, y: 0, w: 16, h: 16, collected: false, props: {}, vx: 0, vy: 0 };
  engine.items = [legacyCoin];
  delete engine.entityFxDefaults.item;
  engine.player = { x: 0, y: 0, w: 16, h: 16 };
  engine.checkItemCollisions();
  assert.equal(engine.coins, 1, 'legacy coin behavior remains active');
  assert.equal(engine.fxInstances.length, 0, 'unbound legacy coin pickups remain visually unchanged');
}

{
  const engine = makeEngine();
  const legacyMushroom = { type: 'item', subtype: 'mushroom', x: 0, y: 0, w: 16, h: 16, collected: false, props: {}, vx: 0, vy: 0, grounded: false };
  engine.items = [legacyMushroom];
  engine.updateItems(0.1);
  assert(legacyMushroom.y > 0 && legacyMushroom.vx === 80, 'legacy mushroom movement remains unchanged');
}

{
  const engine = makeEngine();
  engine.items = [{ type: 'item', subtype: 'coin_gold', x: 0, y: 0, w: 16, h: 16, collected: false, props: {} }];
  engine.player = { x: 0, y: 0, w: 16, h: 16 };
  engine.checkItemCollisions();
  assert.equal(engine.coins, 1, 'coin subtypes increment the coin HUD count');
  assert.equal(engine.inventory.coin_gold, 1, 'coin subtypes are tracked in inventory');
}

{
  const engine = makeEngine();
  engine.spawnEntityFx = () => false;
  engine.updateUI = () => {};
  engine.player = { x: 0, y: 0, w: 16, h: 16 };
  engine.items = [
    { type: 'item', subtype: 'coin_gold', x: 0, y: 0, w: 16, h: 16, collected: false, baseTileId: 'kenney-pixel-platformer-16:Coin-Frame-1', props: { kenneyPixelPlatformer: true } },
    { type: 'item', subtype: 'key_blue', x: 0, y: 0, w: 16, h: 16, collected: false, baseTileId: 'kenney-pixel-platformer-16:Key', props: { key_color: 'blue', kenneyPixelPlatformer: true } },
    { type: 'item', subtype: 'gem_blue', x: 0, y: 0, w: 16, h: 16, collected: false, baseTileId: 'kenney-pixel-platformer-16:Gem', props: { kenneyPixelPlatformer: true } }
  ];
  engine.checkItemCollisions();
  engine.checkItemCollisions();
  assert.equal(engine.coins, 1, 'Kenney Pixel Platformer coin pickups increment the coin HUD once');
  assert.equal(engine.inventory.coin_gold, 1, 'Kenney Pixel Platformer coins update inventory');
  assert.equal(engine.inventory.key_yellow, 1, 'Kenney Pixel Platformer keys increment the yellow key count');
  assert.equal(engine.flags.key_yellow, true, 'Kenney Pixel Platformer keys set the yellow key flag');
  assert.equal(engine.inventory.gem_blue, 1, 'Kenney Pixel Platformer gems increment the blue gem count once');
}

{
  const engine = makeEngine();
  const spikes = {
    subtype: 'stomper_spike_block', x: 0, y: 32, w: 16, h: 16,
    baseTileId: 'spike-block', tileId: 'spike-block', props: { cycleDuration: 1, activeFrom: 0.2 }
  };
  engine.obstacles = [spikes];
  engine.updateObstacles(0.3);
  assert.equal(spikes._spikesOut, true, 'spikes enter their active phase');
  assert.equal(spikes.tileId, 'spike-block', 'spike phase never replaces the backing block');
  engine.player = { subtype: 'player_stomper', x: 0, y: 20, w: 16, h: 16, invincible: 0, starTime: 0, vx: 0, vy: 0, facing: 1 };
  engine.gameState = 'playing';
  engine.checkPlayerEnemyCollisions();
  assert(engine.player.invincible > 0, 'active spikes damage the player in the overlay region');
  spikes._spikesOut = false;
  engine.player.invincible = 0;
  engine.checkPlayerEnemyCollisions();
  assert.equal(engine.player.invincible, 0, 'retracted spikes have no hazard collision');
}

{
  const cases = [
    { subtype: 'stomper_spikes', direction: 'up', x: 0, y: 32, player: { x: 0, y: 40 } },
    { subtype: 'stomper_spikes_down', direction: 'down', x: 32, y: 32, player: { x: 32, y: 32 } },
    { subtype: 'stomper_spikes_left', direction: 'left', x: 64, y: 32, player: { x: 66, y: 32 } },
    { subtype: 'stomper_spikes_right', direction: 'right', x: 96, y: 32, player: { x: 96, y: 32 } }
  ];
  for (const test of cases) {
    const engine = makeEngine();
    engine.obstacles = [{
      subtype: test.subtype, x: test.x, y: test.y, w: 16, h: 16,
      tileId: 'Stomper_Terrain_spikes_out', props: { spikeDirection: test.direction }
    }];
    engine.player = { ...test.player, subtype: 'player_stomper', w: 16, h: 16, invincible: 0, starTime: 0, vx: 0, vy: 0, facing: 1 };
    engine.gameState = 'playing';
    engine.checkPlayerEnemyCollisions();
    assert(engine.player.invincible > 0, test.subtype + ' damages from its facing side');
  }
}

{
  const cases = [
    { subtype: 'stomper_spike_block_down', x: 32, y: 32, player: { x: 32, y: 48 } },
    { subtype: 'stomper_spike_block_left', x: 64, y: 32, player: { x: 48, y: 32 } },
    { subtype: 'stomper_spike_block_right', x: 96, y: 32, player: { x: 112, y: 32 } }
  ];
  for (const test of cases) {
    const engine = makeEngine();
    const spikes = {
      subtype: test.subtype, x: test.x, y: test.y, w: 16, h: 16,
      tileId: 'Stomper_Terrain_spike-block', props: { cycleDuration: 1, activeFrom: 0.2 }
    };
    engine.obstacles = [spikes];
    engine.updateObstacles(0.3);
    engine.player = { ...test.player, subtype: 'player_stomper', w: 16, h: 16, invincible: 0, starTime: 0, vx: 0, vy: 0, facing: 1 };
    engine.gameState = 'playing';
    engine.checkPlayerEnemyCollisions();
    assert(engine.player.invincible > 0, test.subtype + ' damages from its matching side');
    assert.equal(spikes._spikeDirection, test.subtype.slice('stomper_spike_block_'.length), test.subtype + ' keeps its cardinal direction');
  }
}

{
  const engine = makeEngine();
  const shooter = {
    subtype: 'stomper_shooting_block', x: 64, y: 16, w: 16, h: 16, layerId: 'entities',
    baseTileId: 'Stomper_Object_shooting_shooting-head',
    tileId: 'Stomper_Object_shooting_shooting-head',
    props: { firstShotDelay: 0.2, interval: 0.5, direction: -1, speed: 100 }
  };
  engine.obstacles = [shooter];
  engine.updateObstacles(0.19);
  assert.equal(shooter.state, 'open', 'face opens before firing');
  engine.updateObstacles(0.02);
  engine.updateObstacles(0.02);
  assert.equal(engine.enemies.filter(entity => entity.subtype === 'stomper_projectile').length, 1, 'open frame emits exactly one projectile per cycle');
  assert.equal(shooter.state, 'open', 'shooter remains visibly open during its firing pulse');
  assert.equal(shooter.tileId, 'open', 'runtime resolves the open-mouth frame');
  const projectile = engine.enemies.find(entity => entity.subtype === 'stomper_projectile');
  assert.deepEqual(
    { x: projectile.x, y: projectile.y, w: projectile.w, h: projectile.h },
    { x: 48, y: 16, w: 16, h: 16 },
    'projectile launches at full tile size clear of the shooter muzzle'
  );
  engine.updateEnemies(0.2);
  assert.equal(projectile.alive, true, 'projectile travels away from the shooter');
  assert.equal(projectile.layerId, shooter.layerId, 'projectile stays on the spitter entity layer');
  assert.equal(projectile.tileId, 'shoot2', 'projectile advances to its second fireball frame');
  engine.updateEnemies(0.15);
  assert.equal(projectile.tileId, 'shoot3', 'projectile advances to its third fireball frame');
}

{
  const engine = makeEngine();
  engine.map.layers = [{ id: 'entities', type: 'entity', visible: true, data: [] }];
  engine.map.entities = [{
    id: 'spitter', type: 'obstacle', subtype: 'stomper_shooting_block',
    x: 4, y: 2, tileId: 'Stomper_Object_shooting_shooting-head', layerId: 'entities',
    props: { firstShotDelay: 0.1, interval: 0.5, direction: 1, speed: 100 }
  }];
  engine.initEntities();
  assert.equal(engine.obstacles.length, 1, 'placed spitter initializes as a runtime obstacle');
  engine.updateObstacles(0.11);
  const placedProjectile = engine.enemies.find(entity => entity.subtype === 'stomper_projectile');
  assert(placedProjectile, 'placed spitter emits through the runtime obstacle update');
  assert.equal(placedProjectile.layerId, 'entities', 'spawned fireball inherits its source layer');
}

{
  const engine = makeEngine();
  engine.player = { subtype: 'player_beige', x: 72, y: 16, w: 16, h: 16, invincible: 0, facing: 1, state: 'idle' };
  engine._playerSpawnPoint = { x: 24, y: 40 };
  engine.gameState = 'playing';
  engine.updateUI();
  engine.damagePlayer();
  assert.equal(engine.health, 2, 'damage reduces health hearts independently');
  assert.equal(engine.lives, 3, 'a lost heart does not consume a life');
  assert.equal(engine.player.x, 72, 'health damage keeps the player at the hit position');
  assert.equal(engine.player.y, 16, 'health damage does not return the player to spawn');
  engine.player.invincible = 0;
  engine.health = 1;
  engine.damagePlayer();
  assert.equal(engine.lives, 2, 'empty health consumes one life');
  assert.equal(engine.health, 0, 'empty hearts remain visible during recovery');
  assert.deepEqual([engine.player.x, engine.player.y], [24, 40], 'losing a life immediately returns the player to spawn');
  assert.equal(engine.player.vx, 0, 'respawn clears horizontal momentum');
  engine.player.invincible = 0;
  engine.player.x = 96;
  engine.player.y = 48;
  engine.health = 1;
  engine.lives = 1;
  engine.damagePlayer();
  assert.equal(engine.gameState, 'dead', 'final health loss leaves the game over in place');
  assert.deepEqual([engine.player.x, engine.player.y], [96, 48], 'final game over does not respawn without remaining lives');
  let timerCallback;
  let timerDelay;
  let scheduledTimers = 0;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  globalThis.setTimeout = (callback, delay) => {
    timerCallback = callback;
    timerDelay = delay;
    scheduledTimers++;
    return 1;
  };
  globalThis.clearTimeout = () => {};
  engine.showRestartModal = () => { engine.restartModalShown = true; };
  try {
    engine.checkGameOverReturnTimer();
    assert.equal(timerDelay, 5000, 'restart prompt waits five seconds after game over');
    timerCallback();
    assert.equal(engine.restartModalShown, true, 'game over displays the restart modal');
    assert.equal(engine.gameState, 'dead', 'showing restart does not automatically restart the level');
    engine.checkGameOverReturnTimer();
    assert.equal(scheduledTimers, 1, 'the restart modal does not get rescheduled every five seconds');
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
}

{
  const engine = makeEngine();
  engine.health = 1;
  engine.lives = 2;
  engine.player = { x: 0, y: 0, w: 16, h: 16, invincible: 0, starTime: 0 };
  engine.items = [{ type: 'item', subtype: 'heart', x: 0, y: 0, w: 16, h: 16, collected: false, props: {} }];
  engine.checkItemCollisions();
  assert.equal(engine.health, 2, 'heart pickups restore health');
  assert.equal(engine.lives, 2, 'heart pickups do not add lives');
}

{
  const renderer = Object.create(Renderer.prototype);
  const calls = [];
  renderer.ctx = {};
  renderer.canvas = { width: 480, height: 270 };
  renderer.tileSize = 16;
  renderer.uiTileSize = 16;
  renderer.drawTile = (id, ...args) => calls.push({ type: 'tile', id, args });
  renderer.drawText = (text, ...args) => calls.push({ type: 'text', text, args });
  renderer.hudData = {
    lives: 2, health: 1, maxHealth: 3, score: 12, coins: 4,
    gemsCollected: 1, gemsRequired: 3, inventory: {},
    hudConfig: { showLives: true, livesSprite: 'custom-life', showHearts: true, showCoins: true, showGems: true }
  };
  renderer.renderHUD('playing');
  assert(calls.some(call => call.type === 'tile' && call.id === 'custom-life'), 'lives HUD uses the selected sprite');
  assert(calls.some(call => call.type === 'text' && call.text === 'X2'), 'lives HUD shows an x and count');
  assert.equal(calls.filter(call => call.type === 'tile' && (call.id === 'hud_heart' || call.id === 'hud_heart_empty')).length, 3, 'health HUD draws heart slots independently');
  assert(!calls.some(call => call.type === 'text' && call.text === 'GEMS'), 'gem sprites do not need a label');

  for (const [style, full, half, empty] of [
    ['kenney-platformer-1.1', 'hud_heart', 'hud_heart_half', 'hud_heart_empty'],
    ['kenney-pixel-platformer', 'kenney-pixel-platformer-16:Heart', 'kenney-pixel-platformer-16:UI-Half-Heart', 'kenney-pixel-platformer-16:UI-Empty-Heart'],
    ['kenney-16x16', 'ui-heart-full', 'ui-heart-50', 'ui-heart-empty']
  ]) {
    calls.length = 0;
    renderer.hudData.health = 1.5;
    renderer.hudData.hudConfig.healthHudStyle = style;
    renderer.renderHUD('playing');
    assert.deepEqual(calls.filter(call => call.type === 'tile' && [full, half, empty].includes(call.id)).map(call => call.id), [full, half, empty], style + ' renders full, half and empty hearts');
    calls.length = 0;
    renderer.hudData.hudConfig.hudStyle = 'top-row';
    renderer.renderHUD('playing');
    assert(calls.some(call => call.type === 'tile' && call.id === full), style + ' renders in the compact HUD');
    renderer.hudData.hudConfig.hudStyle = 'top-left-column';
  }

  for (const [style, tile] of [
    ['kenney-platformer-1.1', 'hud_coin'],
    ['kenney-pixel-platformer', 'kenney-pixel-platformer-16:Coin-Frame-1'],
    ['kenney-16x16', 'coin-gold']
  ]) {
    calls.length = 0;
    renderer.hudData.hudConfig.coinHudStyle = style;
    renderer.renderHUD('playing');
    assert(calls.some(call => call.type === 'tile' && call.id === tile), style + ' renders the selected coin HUD sprite');
  }

  calls.length = 0;
  renderer.hudData.inventory = { gem_blue: 1, coin_silver: 1 };
  renderer.hudData.hudConfig = { showLives: false, showHearts: false, showCoins: false, showGems: false };
  renderer.renderHUD('playing');
  assert.equal(calls.filter(call => call.type === 'tile').length, 0, 'disabled lives, health, coin, and gem HUDs draw no icons');

  calls.length = 0;
  renderer.hudData = {
    lives: 2, health: 2, maxHealth: 3, score: 0, coins: 0,
    gemsCollected: 0, gemsRequired: 0, inventory: { key_blue: 1 },
    hudConfig: {
      showLives: false, showHearts: false, showCoins: false, showGems: false,
      showKeys: true, showLevelNumber: true, trackTime: true, showPowerup: true,
      hudStyle: 'custom', hudLayoutPositions: {
        keys: { x: 0.2, y: 0.3 }, levelNumber: { x: 0.5, y: 0.1 },
        levelTime: { x: 0.5, y: 0.2 }, powerup: { x: 0.8, y: 0.9 }
      }
    }
  };
  renderer.renderHUD('playing', {
    project: { levels: [{ id: 'first' }, { id: 'second' }] }, activeLevelId: 'second',
    levelElapsedSeconds: 65, player: { starTime: 4, power: 'normal' }
  });
  assert(calls.some(call => call.type === 'text' && call.text === 'LEVEL 2'), 'HUD can show the current level number');
  assert(calls.some(call => call.type === 'text' && call.text === '01:05'), 'HUD can show elapsed level time');
  assert(calls.some(call => call.type === 'text' && call.text === 'STAR'), 'HUD can show the active powerup');
  const keyIcon = calls.find(call => call.type === 'tile' && call.id === 'hud_key_blue');
  assert(keyIcon && keyIcon.args[1] === 81, 'custom layout positions the keys HUD from normalized screen coordinates');

  calls.length = 0;
  renderer.drawEmoji = (emoji, ...args) => calls.push({ type: 'emoji', emoji, args });
  renderer.atlas = { mapping: {} };
  renderer.hudData = {
    lives: 0, health: 0, maxHealth: 3, score: 0, coins: 0, gemsCollected: 0, gemsRequired: 0,
    inventory: { mushroom: 1, fire_flower: 1, '1up': 1 },
    hudConfig: { showLives: false, showHearts: false, showCoins: true, showGems: false, showKeys: false }
  };
  renderer.renderHUD('playing');
  assert(!calls.some(call => call.type === 'tile' && ['mushroom', 'fire_flower', '1up'].includes(call.id)), 'legacy inventory items never request missing atlas tile IDs');
  const expectedHudEmoji = [0x1F338, 0x1F344].map(code => String.fromCodePoint(code)).sort();
  assert.deepEqual(calls.filter(call => call.type === 'emoji').map(call => call.emoji).sort(), expectedHudEmoji, 'legacy inventory items use their matching HUD emoji fallbacks, and 1-Ups never show in the inventory');
}

{
  const variants = [
    { subtype: 'stomper_shooting_block_up', x: 64, y: 48, vx: 0, vy: -100 },
    { subtype: 'stomper_shooting_block_down', x: 64, y: 80, vx: 0, vy: 100 },
    { subtype: 'stomper_shooting_block_left', x: 48, y: 64, vx: -100, vy: 0 },
    { subtype: 'stomper_shooting_block_right', x: 80, y: 64, vx: 100, vy: 0 }
  ];
  for (const variant of variants) {
    const engine = makeEngine();
    engine.map.entities = [{
      id: variant.subtype, type: 'obstacle', subtype: variant.subtype,
      x: 4, y: 4, tileId: 'Stomper_Object_shooting_shooting-head',
      props: { firstShotDelay: 0.1, direction: variant.subtype.split('_').at(-1), speed: 100 }
    }];
    engine.initEntities();
    engine.updateObstacles(0.11);
    const projectile = engine.enemies.find(entity => entity.subtype === 'stomper_projectile');
    assert(projectile, variant.subtype + ' emits a fireball');
    assert.deepEqual({ x: projectile.x, y: projectile.y, vx: projectile.vx, vy: projectile.vy }, { x: variant.x, y: variant.y, vx: variant.vx, vy: variant.vy }, variant.subtype + ' fires along its cardinal axis');
  }
}

{
  const engine = makeEngine();
  engine.map.entities = [{
    id: 'edge-spitter', type: 'obstacle', subtype: 'stomper_shooting_block',
    x: 0, y: 2, tileId: 'Stomper_Object_shooting_shooting-head',
    props: { firstShotDelay: 0.1, direction: -1, speed: 100 }
  }];
  engine.initEntities();
  engine.updateObstacles(0.11);
  const edgeProjectile = engine.enemies.find(entity => entity.subtype === 'stomper_projectile');
  assert(edgeProjectile, 'spitter at the map edge still emits a projectile');
  assert.equal(edgeProjectile.vx, 100, 'blocked default direction reverses toward the open map');
  assert.equal(edgeProjectile.x, 16, 'edge projectile starts inside the map');
}

{
  const engine = makeEngine();
  let projectileDamage = 0;
  engine.player = { x: 70, y: 16, w: 16, h: 16, invincible: 0, starTime: 0, state: 'idle' };
  engine.damagePlayer = () => { projectileDamage++; };
  const projectile = { subtype: 'stomper_projectile', x: 80, y: 16, w: 16, h: 16, alive: true };
  engine.enemies = [projectile];
  engine.checkPlayerEnemyCollisions();
  assert.equal(projectileDamage, 1, 'fireball contact uses the full player body');
  assert.equal(projectile.alive, false, 'fireball is consumed on player contact');
}

{
  const engine = makeEngine();
  const coin = { type: 'item', subtype: 'coin_gold', x: 0, y: 0, w: 16, h: 16, props: {} };
  assert.equal(engine.spawnEntityFx(coin, 'collect'), true, 'subtype default binds a coin pickup FX');
  const silent = { ...coin, props: { fxBindings: { collect: '__none__' } } };
  assert.equal(engine.spawnEntityFx(silent, 'collect'), false, 'per-instance None overrides the subtype default');
  engine.updateEntityFx(0.21);
  assert.equal(engine.fxInstances.length, 0, 'one-shot effect instances expire');
  assert.equal(engine.spawnEntityFx({ type: 'item', subtype: 'custom_pickup', x: 0, y: 0, w: 16, h: 16, props: {} }, 'collect'), true, 'generic item types can use an event default');
  assert.equal(engine.spawnEntityFx({ type: 'player', subtype: 'player_stomper', x: 0, y: 0, w: 16, h: 16, props: {} }, 'stomp'), true, 'player stomp can use an event default');
  assert.equal(engine.spawnEntityFx({ type: 'enemy', subtype: 'stomper_walker', x: 0, y: 0, w: 16, h: 16, props: {} }, 'kill'), true, 'enemy kill can use an event default');
  engine.player = { type: 'player', subtype: 'player_stomper', x: 0, y: 0, w: 16, h: 16, grounded: true, vx: 20, vy: 0 };
  engine.updateEntityFx(0.16);
  engine.updateEntityFx(0.16);
  assert(engine.fxInstances.some(effect => effect.animationId === 'test.walk'), 'walking emits a configured dust event');
}

{
  const draws = [];
  const context = {
    imageSmoothingEnabled: false,
    drawImage(...args) { draws.push(args); },
    save() {}, restore() {}, translate() {}, scale() {}, clearRect() {}, fillRect() {}
  };
  const renderer = new Renderer({ getContext: () => context, width: 100, height: 100 }, {}, 16, {
    imgs: [{}], mapping: {
      fx1: { atlasIndex: 0, ax: 1, ay: 0, aw: 16, ah: 16 },
      fx2: { atlasIndex: 0, ax: 2, ay: 0, aw: 16, ah: 16 }
    }
  });
  renderer.drawFxInstances({ fxInstances: [{ frames: ['fx1', 'fx2'], fps: 10, elapsed: 0.11, x: 48, y: 32, anchor: 'bottom', sourceTileSize: 16 }] }, 16);
  assert.equal(draws.length, 1, 'renderer draws the active FX frame');
  assert.equal(draws[0][1], 2, 'renderer advances to the elapsed animation frame');
  assert.equal(draws[0][5], 40, 'FX stays in world coordinates for the render camera transform');
  assert.equal(draws[0][6], 16, 'bottom-anchored FX stays at the entity ground position');
  renderer.drawFxInstances({ fxInstances: [{ frames: ['fx1', 'fx2'], fps: 10, elapsed: 0.21, loop: true, x: 8, y: 8, anchor: 'center', sourceTileSize: 16 }] }, 16);
  assert.equal(draws[1][1], 1, 'looping FX wraps to the first frame');
}

const parseManifest = text => {
  const entries = [];
  let current = null;
  for (let line of text.split(/\r?\n/)) {
    if (line.startsWith('  - ')) {
      if (current) entries.push(current);
      current = {};
      line = line.slice(4);
    }
    if (!current || !line.includes(':')) continue;
    const separator = line.indexOf(':');
    const key = line.slice(0, separator).trim().replace(/[\'"@]/g, '');
    let value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, '');
    if (value === 'true') value = true;
    else if (value === 'false') value = false;
    else if (/^-?\d+(?:\.\d+)?$/.test(value)) value = Number(value);
    current[key] = value;
  }
  if (current) entries.push(current);
  return entries;
};

const entityAnimations = {};
const fxAnimations = {};
const spriteTiles = [];
for (const path of [
  'assets/tiles/spritesheet-stomper-objects.yaml',
  'assets/tiles/spritesheet-stomper-enemies.yaml',
  'assets/tiles/spritesheet-stomper-terrain.yaml',
  'assets/tiles/spritesheet-powerups-default.yaml'
]) {
  const entries = parseManifest(await read(path));
  const imagePath = path.includes('powerups-default')
    ? 'assets/tiles/spritesheet-tiles-default.png'
    : path.replace(/\.yaml$/, '.png');
  const image = await readFile(pathModule.join(root, imagePath));
  const imageWidth = image.readUInt32BE(16);
  const imageHeight = image.readUInt32BE(20);
  for (const tile of entries) {
    if (!tile.name) continue;
    tile.id = tile.name;
    tile.sx = Number(tile.x) || 0;
    tile.sy = Number(tile.y) || 0;
    tile.sw = Number(tile.width) || 64;
    tile.sh = Number(tile.height) || 64;
    assert(tile.sx + tile.sw <= imageWidth && tile.sy + tile.sh <= imageHeight, `${path}:${tile.id} frame is outside its sheet`);
    spriteTiles.push(tile);
    if (tile.parent && tile.state) {
      const states = entityAnimations[tile.parent] ||= {};
      const frames = states[tile.state] ||= [];
      frames[(Number(tile.frame) || 1) - 1] = tile.id;
    }
    if (tile.fxAnimationId) {
      const animation = fxAnimations[tile.fxAnimationId] ||= { frames: [], fps: Number(tile.fxSpeed) || 10 };
      animation.frames[(Number(tile.fxFrame) || Number(tile.frame) || 1) - 1] = tile.id;
    }
  }
}
for (const states of Object.values(entityAnimations)) {
  for (const state of Object.keys(states)) states[state] = states[state].filter(Boolean);
}
for (const animation of Object.values(fxAnimations)) animation.frames = animation.frames.filter(Boolean);
const sprites = [{ tiles: spriteTiles }];
for (const id of [
  'Stomper_Terrain_spike-block', 'Stomper_Terrain_spikes_out',
  'Stomper_Object_shooting_shooting-head', 'Stomper_Object_shooting_shooting-head-open',
  'Stomper_Object_shooting_shoot1', 'Stomper_Object_shooting_shoot2', 'Stomper_Object_shooting_shoot3',
  'Stomper_Object_gems_gem1', 'Stomper_Object_star_zaphire1',
  'Stomper_Flying_stunt1', 'Stomper_Flying_stunt2',
  'Stomper_Walking_stunt1', 'Stomper_Walking_stunt2'
]) assert(spriteTiles.some(tile => tile.id === id), `required Stomper asset is missing: ${id}`);
assert.deepEqual(entityAnimations.Stomper_Walking.stunt, ['Stomper_Walking_stunt1', 'Stomper_Walking_stunt2'], 'walker stunt frames are registered for atlas packing');
assert.deepEqual(entityAnimations.Stomper_Flying.stunt, ['Stomper_Flying_stunt1', 'Stomper_Flying_stunt2'], 'flyer stunt frames are registered for atlas packing');
const fixtureSource = await read('export/runtime-fixtures.js');
const fixtureModule = await import('data:text/javascript;base64,' + Buffer.from(fixtureSource).toString('base64'));
const htmlSources = Object.fromEntries(await Promise.all([
  ['physics', 'export/templates/physics-core.js.tpl'],
  ['narrative', 'export/templates/narrative.js.tpl'],
  ['renderer', ['export/templates/renderer.js.tpl', 'export/templates/renderer-hud.js.tpl']],
  ['engine', ['export/templates/engine-input.js.tpl', 'export/templates/engine-director.js.tpl', 'export/templates/engine-overworld.js.tpl', 'export/templates/engine-pixel-frog-obstacles.js.tpl', 'export/templates/engine-enemies.js.tpl', 'export/templates/engine-collisions.js.tpl', 'export/templates/engine-stomper.js.tpl', 'export/templates/engine-interactions.js.tpl', 'export/templates/engine-player.js.tpl', 'export/templates/engine-level.js.tpl', 'export/templates/engine-world-objects.js.tpl', 'export/templates/engine.js.tpl']]
].map(async ([key, paths]) => [key, (await Promise.all([paths].flat().map(read))).join('\n')])));
const htmlResult = fixtureModule.validateRuntimeFixtures({ format: 'html', sources: htmlSources, fxAnimations, entityAnimations, sprites });
assert.equal(htmlResult.ok, true, fixtureModule.formatRuntimeFixtureIssues(htmlResult));

assert(exporterSource.includes("'spring-sprung'") && exporterSource.includes("color + '-pole-base'") && exporterSource.includes("color + '-switch-down'"), 'the preview atlas includes Kenney flag, spring, and switch state sprites');
assert(entityPaletteSource.includes("'switch_block_' + color") && entityPaletteSource.includes("'Chain Block ('"), 'Kenney switch blocks and directional chain blocks are registered');
assert(engineTemplateSource.includes('e.alive = false;') && engineTemplateSource.includes("kenney16SpriteSet === 'switch_block'"), 'falling blocks are removed after rock replacement and Kenney switches fill matching blocks');
assert(exporterSource.includes('if (e.props?.deathTileId) usedTileIds.add(e.props.deathTileId)'), 'export packs enemy death sprites stored in entity props');
assert(['gem_blue', 'key_blue', 'star', 'mushroom', 'Stomper_Object_gems_gem1'].every(id => exporterSource.includes("'" + id + "'")), 'block contents that are not placed on the map still have their sprites packed');
assert(['green-mushroom-small', 'hill', 'hill_top', 'hill_top_smile', 'hill-body'].every(id => exporterSource.includes("'" + id + "'")), 'Hill Bully and Kenney 1-Up tiles are packed into the preview atlas');
assert(engineTemplateSource.includes("'1up': { tileId: 'green-mushroom-small'"), 'Kenney 16x16 green blocks release the green mushroom 1-Up');
assert(rendererTemplateSource.includes("['bonus_door', 'locked_door', 'small_door'].includes(ent.subtype) && ent.tileId"), 'Kenney 16x16 doors draw their own tile in the game preview');
const kenneyDoorEntity = label => platformerEntityDefinitions.find(entity => entity.label === label);
const combinedDoorChecks = [
  ['Short Yellow Door', 'yellow-door-bottom', 'yellow-door-short-top'],
  ['Tall Yellow Door', 'yellow-door-bottom', 'yellow-door-tall-top'],
  ['Short Blue Door', 'blue-door-bottom', 'blue-door-short-top'],
  ['Tall Green Arched Door', 'green-door-arched-bottom', 'green-door-arched-tall-top'],
  ['Short Locked Castle Door', 'door-locked-bottom-castle', 'door-locked-short-top-castle'],
  ['Tall Locked Door', 'door-locked-bottom', 'door-locked-tall-top']
];
const blockKindPaletteChecks = [
  ['kenneyPixelPlatformerBlockKind', 'yellow', 'coin_gold'],
  ['kenneyPixelPlatformerBlockKind', 'exclam', 'heart'],
  ['kenneyPixelPlatformerBlockKind', 'coin', 'coin_gold']
];
for (const [key, kind, contents] of blockKindPaletteChecks) {
  const entries = platformerEntityDefinitions.filter(entity => (entity.defaultProps || {})[key] === kind);
  assert(entries.length > 0 && entries.every(entity => entity.defaultProps.contents === contents), 'Pixel Platformer ' + kind + ' blocks place with their ' + contents + ' contents');
}
for (const [label, bottom, top] of combinedDoorChecks) {
  const door = kenneyDoorEntity(label);
  assert(door && door.defaultTileId === bottom && door.defaultProps?.kenney16DoorTopTileId === top, label + ' is one palette entity made of its bottom and top door pieces');
}
assert(rendererTemplateSource.includes('kenney16DoorTopTileId') && editorRenderWorkerSource.includes('kenney16DoorTopTileId') && exporterSource.includes('kenney16DoorTopTileId'), 'combined Kenney doors draw and pack both pieces in preview, canvas and export');
assert(editorRenderWorkerSource.includes('usesKenneyDoorArt') && editorRenderWorkerSource.includes("ent.subtype === 'bonus_door' && !usesKenneyDoorArt"), 'editor canvas draws Kenney doors instead of hard-coded generic door sprites');
assert(exporterSource.includes('Object.values(state.fxAnimations || {})'), 'export atlas collector includes named FX frames directly');
assert(exporterSource.includes('RUNTIME_WARNINGS.md'), 'Lua preflight warnings are included in generated exports');
const luaMap = buildLuaMap({ tileSize: 16, width: 20, height: 15, layers: [], sprites, tileFlags: {}, tileAnimations: {}, tileAnimSpeed: {}, entityAnimations, fxAnimations, entityFxDefaults: {}, atlas: { files: [], mapping: {}, atlasWidth: 32, atlasHeight: 32 } });
const luaEntities = buildLuaEntities({ entities: [] });
const luaResult = fixtureModule.validateRuntimeFixtures({
  format: 'lua',
  sources: { map: luaMap, entities: luaEntities, physics: buildLuaPhysics() },
  fxAnimations, entityAnimations, sprites
});
assert.equal(luaResult.warnings.length, 0, fixtureModule.formatRuntimeFixtureIssues(luaResult));

console.log('Stomper runtime, asset metadata, HTML, and Lua fixture tests passed.');


// Regression: the supplied level rests on entity blocks, not a tile floor.
// Exercise that exact setup through the real physics and player-update path.
{
  const saved = JSON.parse(await read('tests/fixtures/projects/New_Project.psproj_5.json'));
  const realPhysics = await compileTemplate('export/templates/physics-core.js.tpl', 'PhysicsCore');
  const PreviewEngine = await compileTemplate('export/templates/engine.js.tpl', 'Engine', ['PhysicsCore'], [realPhysics]);
  const engine = makeEngine();
  const level = structuredClone(saved.project.levels[0]);
  Object.assign(engine, {
    map: level, tileSize: level.tileSize, physicsScale: level.tileSize / 32,
    gravity: 800 * level.tileSize / 32,
    gravityDirection: { x: 0, y: 800 * level.tileSize / 32 },
    gameState: 'playing', levelRotation: 0,
    characterConfigs: saved.characterConfigs, enemyBehaviors: {},
    entityAnimations: saved.entityAnimations, tileFlags: saved.tileFlags
  });
  engine.resolveCollisions = PreviewEngine.prototype.resolveCollisions;
  engine.isKeyDown = () => false;
  engine.checkWraps = () => {};
  engine.initEntities();
  const flips = [];
  const bursts = [];
  let lastFacing = engine.player.facing;
  let burstLength = 0;
  for (let step = 0; step < 1600; step++) {
    engine.updatePlayer(1 / 60);
    if (engine.player.facing !== lastFacing) flips.push(step);
    lastFacing = engine.player.facing;
    if (engine.player.tileId === 'player-blue-idle-1') burstLength++;
    else if (burstLength) { bursts.push(burstLength); burstLength = 0; }
    if (engine.player.state === 'idle') {
      const elapsed = engine.player._kenneyIdleTime;
      const turns = elapsed >= 5 - 1e-9 ? Math.floor((elapsed - 5 + 1e-9) / 5.12) + 1 : 0;
      const phase = Math.max(0, elapsed - 5 - (turns - 1) * 5.12);
      assert.equal(engine.player.tileId, turns > 0 && phase < 0.12
        ? 'player-blue-idle-1' : 'player-blue-idle-2', 'attached level holds idle 2 outside each short burst');
    }
  }
  assert.equal(flips.length, 5, 'attached level turns five times in nearly 27 idle seconds');
  for (let i = 1; i < flips.length; i++) assert(Math.abs(flips[i] - flips[i - 1] - 307.2) <= 1);
  assert.equal(bursts.length, 5);
  assert(bursts.every(length => length >= 7 && length <= 8), 'each animation burst lasts about 120 ms, not a continuous loop');
  assert(exporterSource.includes('crypto.randomUUID()') && exporterSource.includes('&request='), 'each preview bypasses stale runtime responses even under an older service worker');
}


// Guard the real preview bundle against mixing a new exporter with an old runtime.
{
  const fixture = await compileTemplate('export/runtime-fixtures.js', 'validateRuntimeFixtures');
  const sources = {
    physics: await read('export/templates/physics-core.js.tpl'),
    narrative: await read('export/templates/narrative.js.tpl'),
    renderer: rendererTemplateSource,
    engine: engineTemplateSource
  };
  assert(fixture({ sources }).ok);
  assert(engineTemplateSource.includes('const pauseDuration = 5'), 'preview engine retains the five-second idle pause');
  assert(!engineTemplateSource.replace('const pauseDuration = 5', 'const pauseDuration = 0').includes('const pauseDuration = 5'), 'a continuous idle-loop engine is rejected by the source contract');
  for (const hz of [30, 60, 120]) {
    const engine = makeEngine();
    const actor = { subtype: 'player_kenney16_blue', state: 'idle', facing: 1 };
    let previousFacing = 1;
    const flips = [];
    for (let frame = 1; frame <= hz * 26; frame++) {
      engine.updateKenneyPlayerIdle(actor, 1 / hz);
      if (actor.facing !== previousFacing) flips.push(frame / hz);
      previousFacing = actor.facing;
      const elapsed = actor._kenneyIdleTime;
      const phase = elapsed < 5 - 1e-9 ? 5 : Math.max(0, elapsed - 5 - Math.floor((elapsed - 5 + 1e-9) / 5.12) * 5.12);
      if (phase >= 0.12) assert.equal(engine.resolveEntityTileId(actor), 'player-blue-idle-2');
    }
    assert.equal(flips.length, 5, hz + ' Hz gives five bursts separated by five-second idle pauses');
    flips.forEach((time, i) => assert(Math.abs(time - (5 + i * 5.12)) <= 1 / hz + 1e-8));
  }
}


// Full runtime integration, including the spike cycle and the canvas draw pass.
{
  const saved = JSON.parse(await read('tests/fixtures/projects/New_Project.psproj_5.json'));
  const physics = await compileTemplate('export/templates/physics-core.js.tpl', 'PhysicsCore');
  const RuntimeEngine = await compileTemplate('export/templates/engine.js.tpl', 'Engine', ['PhysicsCore'], [physics]);
  for (const method of ['setupInput', 'setupRecordingControls', 'setupRestartModal', 'updateUI', 'updateDebugPanel']) RuntimeEngine.prototype[method] = () => {};
  const oldDocument = globalThis.document;
  const oldRAF = globalThis.requestAnimationFrame;
  const oldError = console.error;
  let nextFrame;
  const errors = [];
  const context = new Proxy({ measureText: () => ({ width: 0 }) }, { get(target, key) { return target[key] ?? (() => {}); } });
  const canvas = { width: 480, height: 270, getContext: () => context };
  const mapping = Object.fromEntries(saved.sprites.flatMap(sprite => sprite.tiles.map(tile => [tile.id, { ax: tile.sx, ay: tile.sy, aw: tile.sw, ah: tile.sh, atlasIndex: 0 }])));
  const renderer = new Renderer(canvas, {}, saved.tileSize, { imgs: [{}], mapping }, 'nearest', saved.tileFlags);
  const drawTile = renderer.drawTile.bind(renderer);
  let renderedPose;
  let renderedSpikes = 0;
  renderer.drawTile = (id, ...args) => {
    if (/^player-blue-idle-[12]$/.test(id)) renderedPose = renderer._resolveAnimTile(id);
    if (id === 'Stomper_Terrain_spikes_out' || id === 'kenney-pixel-platformer-16:Spikes') renderedSpikes++;
    return drawTile(id, ...args);
  };
  try {
    globalThis.document = { addEventListener() {}, getElementById: () => null };
    globalThis.requestAnimationFrame = callback => { nextFrame = callback; };
    console.error = (...args) => errors.push(args.map(String).join(' '));
    const engine = new RuntimeEngine({ ...saved, project: structuredClone(saved.project), activeLevelId: saved.project.activeLevelId,
      canvas, renderer, VIEWPORT_W: 480, VIEWPORT_H: 270,
      audio: { play() {}, setBackgroundMusic() {} }, narrative: { update() {} } });
    engine.start();
    const turns = [];
    let facing = engine.player.facing;
    for (let i = 0; i <= 1600; i++) {
      renderedPose = null;
      nextFrame(1000 + i * 1000 / 60);
      if (engine.player.facing !== facing) turns.push(i);
      facing = engine.player.facing;
      if (engine.player.state === 'idle' && renderedPose) {
        assert.equal(renderedPose, engine.player.tileId, 'spike rendering does not reanimate the player pose');
      }
    }
    engine.recording.mode = 'recording';
    engine.recording.captureFrame();
    const snapshot = engine.recording.frames.at(-1);
    assert.equal(snapshot.runtimeVersion, 'kenney-idle-spike-trace-1');
    assert.equal(snapshot.kenneyIdleTime, engine.player._kenneyIdleTime);
    assert.equal(snapshot.kenneyIdleFrame, engine.player._kenneyIdleFrame);
    assert.equal(snapshot.activeSpikeBlocks, engine.obstacles.filter(obstacle => obstacle._spikesOut).length);
    assert.deepEqual(errors, [], 'full preview loop runs without exceptions when the spikes extend');
    assert(renderedSpikes > 0, 'the renderer actually drew extended spikes');
    assert(turns.length === 5, 'full runtime maintains five-second idle pauses after spikes animate');
    for (let i = 1; i < turns.length; i++) assert(Math.abs(turns[i] - turns[i - 1] - 307.2) <= 1);
  } finally {
    console.error = oldError;
    if (oldDocument === undefined) delete globalThis.document; else globalThis.document = oldDocument;
    if (oldRAF === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = oldRAF;
  }
}
