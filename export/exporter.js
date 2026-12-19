import { collectBitmapBatches, disposeTileBitmaps, createPreviewResources } from './resource-lifecycle.js';
import { buildHTMLGame as renderHTMLGame, buildGameJS } from './html-builders.js';
import { buildLuaMain, buildLuaMap, buildLuaPhysics } from './lua-world.js';
import { buildLuaEntities } from './lua-entities.js';
import { withEnemySpawnerSeeds } from './spawner-seeds.js';
import { buildLuaLimitations } from './limitations.js';
import { buildLuaLevels } from './lua-levels.js';
import { buildLuaOverworld } from './lua-overworld.js';
import { buildLuaNarrative, buildLuaSounds } from './lua-media.js';
import { ENTITY_SOUND_PROP_KEYS } from '../utils/entity-sound-slots.js';
import { slimeSlickFrameIds, slimeTarFrameIds, sandpitFrameIds } from '../utils/slime-slick.js';
import { minifyLua } from './lua-utils.js';
import { assertAtlasBudget } from '../utils/document-schema.js';
import { sendRecordingCommand, isRecordingStateMessage } from './preview-protocol.js';
export { minifyLua } from './lua-utils.js';

// Preserve the editor-theme fallback while keeping the builders DOM-free.
const buildHTMLGame = (mapData, soundsData, bundledJS, options) => renderHTMLGame(mapData, soundsData, bundledJS, state.themeConfig, options);

import { importWithRetry } from '../utils/module-loader.js';
import { state, serializeMap, getTileIdFromIndex, commit, nextId } from '../editor/state.js';
import { referencedSceneStyles, packageSceneFonts } from './scene-packaging.js';
import { bundleDirectorSources } from './director-bundle.js';
import { ENTITY_DEFS } from '../editor/entities-panel.js';
import { showModal, hideModal, setStatus } from '../utils/ui.js';
import { showAlert, runExclusive } from '../utils/dialogs.js';
import { html, useState, useEffect, useRef } from '../utils/vdom.js';
import { events } from '../utils/events.js';
import { measureAsync } from '../utils/perf-budget.js';
import { pruneEmptyLayers } from '../utils/layer-pruning.js';
import { validateExportData, formatExportDiagnostics } from '../utils/export-validation.js';
// The ?build= query is a cache-busting revision. TypeScript cannot resolve query-suffixed specifiers, so this one import is exempt.
// @ts-expect-error query-suffixed module specifier
import { validateRuntimeFixtures, formatRuntimeFixtureIssues } from './runtime-fixtures.js?build=kenney-idle-v6';
import { getMusicLicenseDocuments, musicLicenseIndex } from '../utils/music-library.js';
import { coinHudStyle, healthHudStyle } from '../utils/hud-styles.js';
import { buildRustProjectFiles } from './rust-export.js';

// Pixel Frog platform frames (PR34.22). Mirrors pixelFrogPlatformFrameIds and
// PF_PLATFORM_DUST_TILE_ID in export/templates/pixel-frog-platforms.js.tpl.
const PF_TRAP_EXPORT_SUBTYPES = new Set(['pf_trampoline', 'pf_fan', 'pf_arrow', 'pf_arrow_right', 'pf_arrow_down', 'pf_arrow_left', 'pf_spiked_ball', 'pf_fire', 'pf_fire_right', 'pf_fire_down', 'pf_fire_left', 'pf_saw_oscillate', 'pf_saw_loop']);
// Frames the trap kinds draw (PR34.18a–e); keep in sync with PF_TRAP_FRAMES in pixel-frog-traps.js.tpl.
const PF_TRAP_EXPORT_TILE_IDS = [
  'traps-trampoline-idle:frame-01',
  ...Array.from({ length: 8 }, (_, i) => `traps-trampoline-jump-28x28:frame-0${i + 1}`),
  'traps-fan-off:frame-01',
  ...Array.from({ length: 4 }, (_, i) => `traps-fan-on-24x8:frame-0${i + 1}`),
  'traps-spiked-ball-spiked-ball:frame-01',
  'traps-spiked-ball-chain:frame-01',
  'traps-fire-off:frame-01',
  ...Array.from({ length: 3 }, (_, i) => `traps-fire-on-16x32:frame-0${i + 1}`),
  ...Array.from({ length: 4 }, (_, i) => `traps-fire-hit-16x32:frame-0${i + 1}`),
  ...Array.from({ length: 8 }, (_, i) => `traps-saw-on-38x38:frame-0${i + 1}`),
  'traps-saw-chain:frame-01',
  'traps-saw-off:frame-01',
  'traps-arrow-idle-18x18:frame-01',
  ...Array.from({ length: 4 }, (_, i) => `traps-arrow-hit-18x18:frame-0${i + 1}`)
].map(name => 'pixel-frog-pixel-adventure-traps:pfpa:' + name);
// Route head frames (PR34.18f spike, PR34.18g rock). Keep in sync with PF_SPIKE_HEAD and PF_ROCK_HEAD in pixel-frog-heads.js.tpl.
const PF_HEAD_EXPORT_SUBTYPES = new Set(['pf_spike_head', 'pf_rock_head']);
const PF_HEAD_EXPORT_SETS = [['spike-head', '54x52'], ['rock-head', '42x42']];
const PF_HEAD_EXPORT_TILE_IDS = PF_HEAD_EXPORT_SETS.flatMap(([name, size]) => [
  'traps-' + name + '-idle:frame-01',
  ...Array.from({ length: 4 }, (_, i) => 'traps-' + name + '-blink-' + size + ':frame-0' + (i + 1)),
  ...['top', 'bottom', 'left', 'right'].flatMap(side => Array.from({ length: 4 }, (_, i) => 'traps-' + name + '-' + side + '-hit-' + size + ':frame-0' + (i + 1)))
]).map(name => 'pixel-frog-pixel-adventure-traps:pfpa:' + name);
// Box frames (PR34.18d): idle, hit and break frames for the three box sets. EmptyBox uses the Box 1 frames.
// Keep in sync with pixel-frog-boxes.js.tpl. Boxes drop fruit, so using one also exports the fruit frames.
const PF_BOX_EXPORT_SUBTYPES = new Set(['pf_box_1', 'pf_box_2', 'pf_box_3', 'pf_box_empty']);
const PF_BOX_EXPORT_TILE_IDS = [
  ...(/** @type {[string, number][]} */ ([['box1', 3], ['box2', 4], ['box3', 2]])).flatMap(([art, hits]) => [
    'pixel-frog-pixel-adventure-items:pfpa:items-boxes-' + art + '-idle:frame-01',
    ...Array.from({ length: hits }, (_, i) => 'pixel-frog-pixel-adventure-items:pfpa:items-boxes-' + art + '-hit-28x24:frame-0' + (i + 1)),
    ...Array.from({ length: 4 }, (_, i) => 'pixel-frog-pixel-adventure-items:pfpa:items-boxes-' + art + '-break-28x24:frame-0' + (i + 1))
  ])
];
// Trophy frames (PR34.25): End (Idle), End (Pressed) and the confetti pieces. Keep in sync with pixel-frog-traps.js.tpl.
const PF_TROPHY_EXPORT_TILE_IDS = [
  'pixel-frog-pixel-adventure-items:pfpa:items-checkpoints-end-end-idle:frame-01',
  ...Array.from({ length: 8 }, (_, i) => 'pixel-frog-pixel-adventure-items:pfpa:items-checkpoints-end-end-pressed-64x64:frame-' + String(i + 1).padStart(2, '0')),
  ...Array.from({ length: 6 }, (_, i) => 'pixel-frog-pixel-adventure-other:pfpa:other-confetti-16x16:frame-' + String(i + 1).padStart(2, '0')),
];
// Save point frames (PR34.24): No Flag, Flag Out and Flag Idle. Keep in sync with PF_SAVE_FRAMES in pixel-frog-traps.js.tpl.
const PF_SAVE_EXPORT_TILE_IDS = [
  'items-checkpoints-checkpoint-checkpoint-no-flag:frame-01',
  ...Array.from({ length: 26 }, (_, i) => 'items-checkpoints-checkpoint-checkpoint-flag-out-64x64:frame-' + String(i + 1).padStart(2, '0')),
  ...Array.from({ length: 10 }, (_, i) => 'items-checkpoints-checkpoint-checkpoint-flag-idle-64x64:frame-' + String(i + 1).padStart(2, '0')),
].map(name => 'pixel-frog-pixel-adventure-items:pfpa:' + name);
// Fruit frames (PR34.18c): idle frames for each fruit kind plus the shared Collected pop. Keep in sync with pixel-frog-fruit.js.tpl.
const PF_FRUIT_EXPORT_SUBTYPES = new Set(['apple', 'bananas', 'cherries', 'kiwi', 'melon', 'orange', 'pineapple', 'strawberry'].map(name => 'pf_fruit_' + name));
const PF_FRUIT_EXPORT_TILE_IDS = [
  ...['apple', 'bananas', 'cherries', 'kiwi', 'melon', 'orange', 'pineapple', 'strawberry'].flatMap(name =>
    Array.from({ length: 17 }, (_, i) => `items-fruits-${name}:frame-${String(i + 1).padStart(2, '0')}`)),
  ...Array.from({ length: 6 }, (_, i) => `items-fruits-collected:frame-${String(i + 1).padStart(2, '0')}`),
].map(name => 'pixel-frog-pixel-adventure-items:pfpa:' + name);
// Sand, mud and ice blocks and their particles (pixel-frog-surfaces.js.tpl).
const PF_SURFACE_TILE_IDS_EXPORT = {
  pf_sand: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:sand',
  pf_mud: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:mud',
  pf_ice: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-mud-ice-16x6:ice',
};
const PF_SURFACE_PARTICLE_TILE_IDS_EXPORT = {
  pf_sand: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-sand-particle:frame-01',
  pf_mud: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-mud-particle:frame-01',
  pf_ice: 'pixel-frog-pixel-adventure-traps:pfpa:traps-sand-mud-ice-ice-particle:frame-01',
};
const PF_SURFACE_EXPORT_TILE_IDS = [
  ...Object.values(PF_SURFACE_TILE_IDS_EXPORT),
  ...Object.values(PF_SURFACE_PARTICLE_TILE_IDS_EXPORT),
];
const PF_PLATFORM_EXPORT_TILE_IDS = (() => {
  const sheet = 'pixel-frog-pixel-adventure-traps:pfpa:';
  const ids = ['pixel-frog-pixel-adventure-other:pfpa:other-dust-particle:frame-01'];
  for (let i = 1; i <= 8; i++) {
    ids.push(sheet + 'traps-platforms-brown-on-32x8:frame-0' + i);
    ids.push(sheet + 'traps-platforms-grey-on-32x8:frame-0' + i);
  }
  for (let i = 1; i <= 4; i++) ids.push(sheet + 'traps-falling-platforms-on-32x10:frame-0' + i);
  ids.push(sheet + 'traps-falling-platforms-off:frame-01');
  return ids;
})();

// Rocky Roads lava (RR45.1): the animated frames the lava cycles through, plus the swatch that fills rows below the band.
const RR_LAVA_EXPORT_TILE_IDS = [
  'Rocky-Roads-BG-Swatch-Sunset-Orange',
  ...Array.from({ length: 16 }, (_, i) => 'Rocky-Roads-Lava-Anim-Amigaish-Frame-' + (i + 1)),
];
const RR_LAVA_B_EXPORT_TILE_IDS = [
  'Rocky-Roads-BG-Swatch-Sunset-Orange',
  ...Array.from({ length: 16 }, (_, i) => 'Rocky-Roads-Lava-Anim-Amigaish-B-Frame-' + (i + 1)),
];
const RR_LAVA_B2_EXPORT_TILE_IDS = [
  'Rocky-Roads-BG-Swatch-Sunset-Orange',
  ...Array.from({ length: 16 }, (_, i) => 'Rocky-Roads-Lava-Anim-Amigaish-B2-Frame-' + (i + 1)),
];

// Tile liquid blocks (k16_ and kpp_): every top frame and centre tile of each liquid.
const K16_LIQUID_EXPORT_TILE_IDS = [
  'lava-top', 'lava-bottom', 'lava-top-b', 'lava-bottom-b',
  'water-top', 'water-bottom', 'water-top-b', 'water-bottom-b',
  'oil-top', 'oil-bottom', 'slime-top', 'slime-bottom',
  'kenney-pixel-platformer-16:Water-Frame-1', 'kenney-pixel-platformer-16:Water-Frame-2', 'kenney-pixel-platformer-16:Water-Center',
  'kenney-pixel-platformer-16:Green-Sludge-Frame-1', 'kenney-pixel-platformer-16:Green-Sludge-Frame-2', 'kenney-pixel-platformer-16:Green-Sludge-Center',
  'water_top', 'water_top_low', 'water', 'lava_top', 'lava_top_low', 'lava'
];

// Rocky Roads loop saws (RR46.1) draw their track with the Pixel Frog chain link: no Rocky Roads chain art exists.
const RR_LOOP_SAW_CHAIN_TILE_ID = 'pixel-frog-pixel-adventure-traps:pfpa:traps-saw-chain:frame-01';

// Movement NPC spawners (MV47.4) pick their cloud art at runtime, so a spawner-only level has no placed cloud to pack it.
const MOVEMENT_NPC_EXPORT_TILE_IDS = ['Rocky-Roads-Clouds-Frame-1', 'Rocky-Roads-Clouds-Frame-2', 'Rocky-Roads-Clouds-Frame-3'];

/**
 * R48.1: Shared utility to collect all used tile bitmaps from the current project.
 * Eliminates ~80 lines of duplicated code between previewGame() and exportAsZip().
 */
async function collectUsedTileBitmaps(onProgress = null) {
  const usedTileIds = new Set();
  for (const style of referencedSceneStyles(state.project)) for (const id of Object.values(style.slots)) usedTileIds.add(id);

  state.project.levels.forEach(lvl => {
    lvl.layers.forEach(l => {
      if (l.type === 'tile') {
        if (l.data instanceof Int32Array) {
          for (let i = 0; i < l.data.length; i++) {
            const tid = l.data[i] ? getTileIdFromIndex(l.data[i]) : null;
            if (tid) usedTileIds.add(tid);
          }
        } else {
          l.data.flat().forEach(tid => { if (tid) usedTileIds.add(tid); });
        }
      }
    });
    lvl.entities.forEach(e => {
      if (e.tileId) usedTileIds.add(e.tileId);
      if (e.subtype === 'pf_platform_oscillate' || e.subtype === 'pf_platform_falling') PF_PLATFORM_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (PF_SURFACE_TILE_IDS_EXPORT[e.subtype]) PF_SURFACE_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (e.subtype === 'rr_lava') RR_LAVA_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (e.subtype === 'rr_lava_b') RR_LAVA_B_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (e.subtype === 'rr_lava_b2') RR_LAVA_B2_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (e.subtype?.startsWith('k16_') || (e.subtype === 'kpp_water' || e.subtype === 'kpp_green_sludge') || e.subtype?.startsWith('k11_')) K16_LIQUID_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (e.subtype === 'rr_saw_loop' || e.subtype === 'rr_saw_b_loop') usedTileIds.add(RR_LOOP_SAW_CHAIN_TILE_ID);
      if (e.subtype === 'npc_spawner') MOVEMENT_NPC_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (PF_TRAP_EXPORT_SUBTYPES.has(e.subtype)) PF_TRAP_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (PF_FRUIT_EXPORT_SUBTYPES.has(e.subtype)) PF_FRUIT_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (PF_HEAD_EXPORT_SUBTYPES.has(e.subtype)) PF_HEAD_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (e.subtype === 'pf_save_point') PF_SAVE_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (e.subtype === 'pf_trophy') PF_TROPHY_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      if (PF_BOX_EXPORT_SUBTYPES.has(e.subtype)) {
        PF_BOX_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
        PF_FRUIT_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      }
      for (const part of e.props?.kenneyPixelPlatformerParts || []) {
        if (part.tileId) usedTileIds.add(part.tileId);
      }
      for (const key of [
        'kenneyPixelPlatformerSpentTileId', 'kenneyPixelPlatformerUnlockedTileId',
        'kenneyPixelPlatformerSprungTileId', 'kenneyPixelPlatformerSwitchReadyTileId',
        'kenneyPixelPlatformerSwitchPressedTileId', 'kenneyPixelPlatformerLadderTopTileId',
        'kenneyPixelPlatformerLadderMiddleTileId', 'kenneyPixelPlatformerSpikeTileId', 'kenney16ChainTileId', 'kenney16ChainSpikeTileId'
      ]) {
        const tileId = e.props?.[key];
        if (tileId) usedTileIds.add(tileId);
      }
      for (const tileId of e.props?.kenneyPixelPlatformerBreakParticles || []) {
        if (tileId) usedTileIds.add(tileId);
      }
      if (e.props?.deathTileId) usedTileIds.add(e.props.deathTileId);
      if (e.props?.kenney16DoorTopTileId) usedTileIds.add(e.props.kenney16DoorTopTileId);
      if (e.props?.segmentTileId) usedTileIds.add(e.props.segmentTileId);
      if (e.props?.kenney16PlayerTopTileId) usedTileIds.add(e.props.kenney16PlayerTopTileId);
      if (e.props?.slimeSlick) slimeSlickFrameIds(e.props.slimeSlickStyle).forEach(id => usedTileIds.add(id));
      if (e.props?.slimeTar) slimeTarFrameIds().forEach(id => usedTileIds.add(id));
      if (e.props?.slimeSand) sandpitFrameIds().forEach(id => usedTileIds.add(id));
      Object.values(e.props?.faceTileIds || {}).forEach(id => { if (id) usedTileIds.add(id); });
      // Interactive entities can swap to a configured state sprite at
      // runtime, so collect those alternate frames even when they are not
      // the entity's initial tile.
      if (e.subtype === 'custom_lever') {
        [e.props?.tileIdLeft, e.props?.tileIdRight].forEach(id => {
          if (id) usedTileIds.add(id);
        });
      }
      if (e.subtype === 'custom_switch') {
        [e.props?.tileIdPressed, e.props?.tileIdReady].forEach(id => {
          if (id) usedTileIds.add(id);
        });
      }
    });
    lvl.narrativeNodes.forEach(n => { if (n.portraitTileId) usedTileIds.add(n.portraitTileId); });
  });
  if (state.startScreenConfig?.titleTileId) {
    usedTileIds.add(state.startScreenConfig.titleTileId);
  }
  // N20/N21: Include map-pack tiles used by the optional overworld.
  for (const layer of state.overworld?.layers || []) {
    if (layer.type !== 'tile') continue;
    if (layer.data instanceof Int32Array) {
      for (const value of layer.data) {
        const tid = value ? getTileIdFromIndex(value) : null;
        if (tid) usedTileIds.add(tid);
      }
    } else {
      for (const row of layer.data || []) {
        for (const tid of row || []) if (tid) usedTileIds.add(tid);
      }
    }
  }

  for (const entity of state.overworld?.entities || []) {
    if (entity.tileId) usedTileIds.add(entity.tileId);
    if (entity.subtype === 'pf_platform_oscillate' || entity.subtype === 'pf_platform_falling') PF_PLATFORM_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
    if (PF_SURFACE_TILE_IDS_EXPORT[entity.subtype]) PF_SURFACE_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
    if (PF_TRAP_EXPORT_SUBTYPES.has(entity.subtype)) PF_TRAP_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
    if (PF_FRUIT_EXPORT_SUBTYPES.has(entity.subtype)) PF_FRUIT_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
    if (PF_HEAD_EXPORT_SUBTYPES.has(entity.subtype)) PF_HEAD_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
    if (entity.subtype === 'pf_save_point') PF_SAVE_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
    if (entity.subtype === 'pf_trophy') PF_TROPHY_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
    if (PF_BOX_EXPORT_SUBTYPES.has(entity.subtype)) {
      PF_BOX_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
      PF_FRUIT_EXPORT_TILE_IDS.forEach(id => usedTileIds.add(id));
    }
    for (const part of entity.props?.kenneyPixelPlatformerParts || []) {
      if (part.tileId) usedTileIds.add(part.tileId);
    }
    for (const key of [
      'kenneyPixelPlatformerSpentTileId', 'kenneyPixelPlatformerUnlockedTileId',
      'kenneyPixelPlatformerSprungTileId', 'kenneyPixelPlatformerSwitchReadyTileId',
      'kenneyPixelPlatformerSwitchPressedTileId', 'kenneyPixelPlatformerLadderTopTileId',
      'kenneyPixelPlatformerLadderMiddleTileId', 'kenneyPixelPlatformerSpikeTileId', 'kenney16ChainTileId', 'kenney16ChainSpikeTileId'
    ]) {
      const tileId = entity.props?.[key];
      if (tileId) usedTileIds.add(tileId);
    }
    for (const tileId of entity.props?.kenneyPixelPlatformerBreakParticles || []) {
      if (tileId) usedTileIds.add(tileId);
    }
    if (entity.props?.deathTileId) usedTileIds.add(entity.props.deathTileId);
    if (entity.props?.kenney16DoorTopTileId) usedTileIds.add(entity.props.kenney16DoorTopTileId);
    if (entity.props?.slimeSlick) slimeSlickFrameIds(entity.props.slimeSlickStyle).forEach(id => usedTileIds.add(id));
    if (entity.props?.slimeTar) slimeTarFrameIds().forEach(id => usedTileIds.add(id));
    if (entity.props?.slimeSand) sandpitFrameIds().forEach(id => usedTileIds.add(id));
    if (entity.props?.segmentTileId) usedTileIds.add(entity.props.segmentTileId);
    Object.values(entity.props?.faceTileIds || {}).forEach(id => { if (id) usedTileIds.add(id); });
  }

  // HUD sprites always needed
  ['hud_heart', 'hud_heart_empty', 'hud_coin', 'hud_character_multiply', 'hud_character_percent', 'hud_key_blue', 'hud_key_green', 'hud_key_red', 'hud_key_yellow'].forEach(id => usedTileIds.add(id));
  /** @type {Record<string, any>} */
  const hudConfig = state.project.hudConfig || {};
  const heartTiles = healthHudStyle(hudConfig.healthHudStyle);
  [heartTiles.full, heartTiles.half, heartTiles.empty].forEach(id => usedTileIds.add(id));
  usedTileIds.add(coinHudStyle(hudConfig.coinHudStyle).tile);
  if (hudConfig.showPowerup === true) usedTileIds.add('star');
  [
    hudConfig.gemEmptySprite || 'Stomper_Object_gems_gem-empty',
    hudConfig.gemTakenSprite || 'Stomper_Object_gems_gem-taken'
  ].forEach(id => { if (id) usedTileIds.add(id); });
  for (let i = 0; i <= 9; i++) usedTileIds.add('hud_character_' + i);

  // Essential interactive & state-change tiles (always include to prevent magenta boxes at runtime)
  [
    'door_open', 'door_open_top', 'door_closed', 'door_closed_top',
    'lever', 'lever_left', 'lever_right',
    'switch_blue', 'switch_blue_pressed',
    'switch_green', 'switch_green_pressed',
    'switch_red', 'switch_red_pressed',
    'switch_yellow', 'switch_yellow_pressed',
    'conveyor', 'conveyor_rot90', 'conveyor_rot180', 'conveyor_rot270',
    'block_coin', 'block_coin_active', 'block_exclamation', 'block_exclamation_active',
    'block_strong_empty', 'block_strong_empty_active', 'block_strong_danger', 'block_strong_danger_active',
    'block_empty', 'block_empty_active',
    'coin_gold', 'coin_silver', 'coin_bronze', 'heart', 'bomb', 'bomb_active', 'bomb-red', 'bomb-yellow',
    // Every item a block can release (editor/block-contents.js CONTENT_GROUPS): not every one is placed on the map,
    // so its sprite would be missing and the released item would be invisible.
    'coin_silver', 'coin_bronze', 'mushroom', 'fire_flower', 'generic-platformer:Mushroom-Small', 'generic-platformer:Flower', '1up', 'star', 'green-mushroom-small', 'hill', 'hill_top', 'hill_top_smile', 'hill-body', 'bomb',
    'gem_blue', 'gem_green', 'gem_red', 'gem_yellow', 'Stomper_Object_gems_gem1', 'Stomper_Object_star_zaphire1',
    'key_blue', 'key_green', 'key_red', 'key_yellow',
    // Kenney 16x16 block contents and the Stomper spin trace are looked up by name at runtime.
    'coin-gold', 'ui-heart-full', 'kenney-16x16:bomb', 'Stomper_Player_trace',
    // Kenney Pixel Platformer block contents (coin, heart, blue gem, yellow key) are spawned at runtime.
    'kenney-pixel-platformer-16:Coin-Frame-1', 'kenney-pixel-platformer-16:Heart', 'kenney-pixel-platformer-16:Gem', 'kenney-pixel-platformer-16:Key',
    'spring_out', 'spring_out_rot90', 'spring_out_rot180', 'spring_out_rot270',
    'spring-sprung', 'spring-up', 'spring',
    // Tiles that block contents can release (see CONTENT_ENTITIES in editor/block-contents.js).
    'lever-left', 'lever-middle', 'lever-right', 'door-unlocked-bottom', 'door-locked-bottom', 'door_closed_top',
    ...['blue', 'green', 'red', 'yellow'].flatMap(color => [
      color + '-pole-base', color + '-pole-mid', color + '-pole-top',
      color + '-flag-1', color + '-flag-2',
      color + '-switch-down', color + '-switch-b-down'
    ]),
    'chain', 'spikes', 'rope-middle', 'Kenney-16x16-Addendum-Chain-Middle', 'Kenney-16x16-Addendum-Chain-Middle-Horizontal',
    'ladder_bottom', 'ladder_middle', 'ladder_top', 'ladder-middle', 'ladder-top',
    // Block content "metal ladder" (engine BLOCK_LADDER_TILES / activateBlockLadder) spawns these at runtime.
    'kenney-pixel-platformer-16:Ladder-Metal-Top', 'kenney-pixel-platformer-16:Ladder-Metal-Middle',
    'block_red', 'block_green', 'block_blue', 'block_yellow',
    'lock_red', 'lock_green', 'lock_blue', 'lock_yellow',
    'block_switch_red_dashed', 'block_switch_yellow_dashed', 'block_switch_blue_dashed', 'block_switch_green_dashed',
    'brick_brown', 'brick_brown_diagonal', 'brick_grey', 'brick_grey_diagonal',
    'rock'
  ].forEach(id => usedTileIds.add(id));
  // HUD player icons
  if (hudConfig.livesSprite) usedTileIds.add(hudConfig.livesSprite);
  for (const s of state.sprites) {
    if (s.id === 'default-hud') {
      s.tiles.forEach(t => { if (t.id.startsWith('hud_player')) usedTileIds.add(t.id); });
    }
  }

  // Tile animation frames
  Object.entries(state.tileAnimations).forEach(([tid, frames]) => {
    usedTileIds.add(tid);
    frames.forEach(f => {
      const fid = (typeof f === 'object') ? f.id : f;
      if (fid) usedTileIds.add(fid);
    });
  });

  // ALL entity animation frames from the registry (fix: don't require entity to be placed)
  // Ensure we also grab every frame for every entity definition in the palette
  Object.values(state.entityAnimations).forEach(animStates => {
    Object.values(animStates).forEach(stateFrames => {
      stateFrames.forEach(fid => { if (fid) usedTileIds.add(fid); });
    });
  });
  // FX frames are a separate registry: include them directly rather than
  // relying on FX tiles also appearing in entityAnimations.
  Object.values(state.fxAnimations || {}).forEach(animation => {
    (animation.frames || []).forEach(frame => {
      const frameId = typeof frame === 'object' ? frame.id : frame;
      if (frameId) usedTileIds.add(frameId);
    });
  });
  
  // Explicitly add any default tiles mentioned in the Entity palette definitions
  for (const sprite of state.sprites) {
    if (sprite.tiles) {
      sprite.tiles.forEach(t => {
        // Check if any entity definition uses this tile as its default
        const isDefault = ENTITY_DEFS.some(d => d.defaultTileId === t.id);
        if (isDefault) usedTileIds.add(t.id);
      });
    }
  }

  // Index tiles once instead of scanning every spritesheet for every ID.
  // Projects commonly have many sheets, while the preview only needs a
  // relatively small subset of their tiles.
  const tileSources = new Map();
  for (const sprite of state.sprites) {
    for (const tile of sprite.tiles || []) {
      if (!tileSources.has(tile.id) && (sprite._paletteImg || sprite.img)) {
        tileSources.set(tile.id, { image: sprite._paletteImg || sprite.img, tile });
      }
    }
  }

  // R75: Batch bitmap creation with periodic yields to prevent main thread blocking.
  // Create each batch concurrently so a large asset library does not make
  // preview generation wait on hundreds of serial createImageBitmap calls.
  const tileIdsArr = Array.from(usedTileIds);
  // PR35.2: refuse before any tile bitmap is allocated.
  assertAtlasBudget(tileIdsArr.map(tid => tileSources.get(tid)?.tile).filter(Boolean));
  return collectBitmapBatches(tileIdsArr, tileSources, {
    createBitmap: /** @type {(image: any, sx: number, sy: number, sw: number, sh: number) => Promise<ImageBitmap>} */ ((image, sx, sy, sw, sh) => createImageBitmap(image, sx, sy, sw, sh)),
    onProgress:percent => {
      if (onProgress) onProgress(percent, percent === 100 ? 'Sprites collected.' : 'Collecting sprites...');
      else setStatus('Collecting tiles... ' + percent + '%');
    }
  });
}

function closeTileBitmaps(tileBitmaps) {
  disposeTileBitmaps(tileBitmaps);
}

/**
 * Keep the editor responsive while the preview's atlas and runtime are built.
 */
function PreviewLoadingModal() {
  const [status, setStatusText] = useState('Starting preview build...');
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const unsub = events.on('preview-build-progress', (data) => {
      if (data?.message) setStatusText(data.message);
      if (Number.isFinite(data?.progress)) setProgress(Math.max(0, Math.min(100, data.progress)));
    });
    return unsub;
  }, []);

  return html`
    <div class="preview-loading-dialog" role="status" aria-live="polite">
      <h2 style="margin-bottom:12px; font-size:16px;">Preparing Game Preview</h2>
      <div class="preview-loading-indicator" aria-hidden="true">
        <span class="preview-build-spinner"></span>
      </div>
      <div class="preview-loading-status">${status}</div>
      <div
        class="preview-build-progress"
        role="progressbar"
        aria-label="Preview build progress"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow=${Math.round(progress)}
      >
        <div class="preview-build-progress-fill" style=${`width:${progress}%;`}></div>
      </div>
      <div class="preview-build-progress-label">${Math.round(progress)}%</div>
    </div>
  `;
}

function emitPreviewProgress(progress, message) {
  events.emit('preview-build-progress', { progress, message });
  setStatus(message);
}

function PreviewErrorModal({ message }) {
  return html`
    <div role="alert" style="min-width:min(320px, 80vw);max-width:560px;">
      <h2 style="margin-bottom:12px;font-size:16px;">Game preview failed</h2>
      <p style="color:var(--text-dim);font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;">${message}</p>
      <button class="small-btn" style="margin-top:16px;" onClick=${() => hideModal()}>Close</button>
    </div>
  `;
}

/**
 * Generates a full preview of the game in a new browser tab.
 */
function PreviewModal({ previewUrl, previewResources, initialRecording, onRecordData }) {
  const iframeRef = useRef(null);
  const [recordStatus, setRecordStatus] = useState('idle');
  const [recordedData, setRecordedData] = useState(null);

  useEffect(() => {
    const onMessage = event => {
      if (!isRecordingStateMessage(event, iframeRef.current?.contentWindow, window.location.origin)) return;
      const message = event.data || {};
      if (message.type !== 'record-state') return;
      setRecordStatus(message.status || 'idle');
      if (message.reason === 'recording-complete' && Array.isArray(message.data)) {
        const completed = {
          events: message.data,
          frames: Array.isArray(message.frames) ? message.frames : [],
          levelId: message.levelId,
          startInOverworld: message.startInOverworld === true,
          durationMs: Number.isFinite(Number(message.durationMs))
            ? Math.max(0, Number(message.durationMs))
            : undefined
        };
        setRecordedData(completed);
        if (onRecordData) onRecordData(completed);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onRecordData]);

  useEffect(() => () => {
    // F27.12: revoke the blob as soon as the portal/modal unmounts.
    previewResources.dispose();
  }, [previewResources]);

  const sendRecordingMessage = (type, data = null) => {
    // The preview iframe is sandboxed without allow-same-origin, so its
    // origin is opaque and cannot be addressed with the editor's origin.
    sendRecordingCommand(iframeRef.current?.contentWindow, type, data);
  };

  return html`
    <div class="preview-modal" style="width:100%; max-width:100%; height:min(600px, calc(80vh - 48px)); max-height:100%; min-width:0; min-height:0; display:flex; flex-direction:column; overflow:hidden; user-select:none; -webkit-user-select:none;">
      <div style="display:flex; justify-content:space-between; align-items:center; padding:10px; background:var(--surface2); border-bottom:1px solid var(--border); user-select:none; -webkit-user-select:none;">
        <span style="font-weight:bold; font-size:14px;">Game Preview</span>
        <div style="display:flex; gap:8px; align-items:center;">
          <button
            class=${`small-btn${recordStatus === 'recording' ? ' recording-active' : ''}`}
            aria-pressed=${recordStatus === 'recording'}
            onClick=${() => sendRecordingMessage('record-start')}
            title=${recordStatus === 'recording' ? 'Recording preview input' : 'Record preview input'}
          >● Record</button>
          <button class="small-btn" onClick=${() => sendRecordingMessage('record-stop')} disabled=${recordStatus !== 'recording' && recordStatus !== 'playing'}>Stop</button>
          <button
            class=${`small-btn${recordStatus === 'playing' ? ' playback-active' : ''}`}
            aria-pressed=${recordStatus === 'playing'}
            onClick=${() => sendRecordingMessage('record-play', recordedData || initialRecording)}
            disabled=${recordStatus === 'recording' || recordStatus === 'playing' || !(recordedData?.events?.length || initialRecording?.events?.length)}
            title=${recordStatus === 'playing' ? 'Playing recording' : 'Play recording'}
          >Play</button>
          <a href=${previewUrl} target="_blank" rel="noopener" style="font-size:11px; color:var(--accent); text-decoration:underline; user-select:none; -webkit-user-select:none;">Open in new tab</a>
          <button class="small-btn danger" onClick=${() => hideModal()}>Close</button>
        </div>
      </div>
      <iframe 
        ref=${iframeRef}
        title="Game preview"
        tabIndex="0"
        onLoad=${() => iframeRef.current?.contentWindow?.focus()}
        style="flex:1; min-width:0; min-height:0; width:100%; border:none; background:#000; user-select:auto; -webkit-user-select:auto;" 
        src=${previewUrl}
        sandbox="allow-scripts allow-popups allow-downloads"
      ></iframe>
      <div style="display:flex; flex-direction:column; gap:3px; padding:8px; background:var(--surface3); font-size:10px; color:var(--text-dim); text-align:center; user-select:none; -webkit-user-select:none;">
        <div>Note: Audio may require interaction inside the preview to start.</div>
        <div>
          Note: <a href=${previewUrl} target="_blank" rel="noopener" style="color:var(--accent); text-decoration:underline;">Open in a new tab</a> for smoother controls and animation.
        </div>
      </div>
    </div>
  `;
}

export async function previewGame(options = {}) {
  return runExclusive('game-preview', () => buildPreviewGame(options));
}

async function buildPreviewGame({ director = false } = {}) {
  const previewResources = createPreviewResources();
  const previewRevision = state.revision;
  const assertPreviewRevision = () => { if (state.revision !== previewRevision) throw new Error("Project changed while building the preview. Play again to capture the current project."); };
  // Show feedback before serialization/atlas work starts. On larger projects
  // this work can take a few seconds, and waiting to mount the modal makes
  // the editor appear to have crashed.
  showModal(html`<${PreviewLoadingModal} />`);
  try {
  // Let the modal paint before the first serialization step starts.
  await new Promise(resolve => setTimeout(resolve, 0));
  emitPreviewProgress(5, 'Serializing levels...');
  // PR34.13: preview output drops empty, unreferenced layers; the project keeps them.
  const mapData = pruneEmptyLayers(await serializeMap()).mapData;
  assertPreviewRevision();
  if (director) {
    mapData.startScreenConfig = { ...(mapData.startScreenConfig || {}), enabled: false };
    mapData.overworld = { ...(mapData.overworld || {}), enabled: false };
  }
  mapData.editorZoom = state.zoom;
  emitPreviewProgress(22, 'Validating project data...');
  const preflight = validateExportData({
    mapData,
    knownTileIds: state.sprites.flatMap(sprite => (sprite.tiles || []).map(tile => tile.id)),
    decodeTileId: getTileIdFromIndex,
    format: 'html'
  });
  if (!preflight.ok) {
    throw new Error(`Preview blocked by export diagnostics:\n${formatExportDiagnostics(preflight)}`);
  }
  if (preflight.warnings.length) {
    console.warn('[Export preflight]', formatExportDiagnostics(preflight));
  }
  emitPreviewProgress(28, 'Collecting sprites...');

  // R48.2: Use shared tile bitmap collector
  const usedTileBitmaps = await collectUsedTileBitmaps((percent, message) => {
    emitPreviewProgress(28 + percent * 0.37, message);
  });

  // E15: Use the same adaptive packer as ZIP exports so preview and
  // deployment agree when the project needs more than one 4096px atlas.
  let atlasResult;
  let selfContainedHtml;
  try {
    emitPreviewProgress(67, 'Packing texture atlas...');
    atlasResult = await packAtlasMainThread(usedTileBitmaps, state.map.tileSize, (percent, message) => {
      emitPreviewProgress(67 + percent * 0.13, message);
    });
  } catch (error) {
    closeTileBitmaps(usedTileBitmaps);
    throw error;
  }

  // FIX (2026-07-21): Use buildSelfContainedHtmlGame to produce a single
  // HTML string, then create a Blob URL from it. This avoids the srcdoc
  // size limit (~2MB in some browsers) and the charset issues that caused
  // emoji to render as mojibake in the iframe.
  // Pass the already-packed atlas through so preview generation does not
  // rasterize and Base64-encode every atlas twice (which can exhaust the
  // editor tab on projects with many sprites).
  try {
    selfContainedHtml = await buildSelfContainedHtmlGame(
      mapData,
      getSelectedSoundEntries(mapData, state.sounds),
      usedTileBitmaps,
      atlasResult,
      (progress, message) => emitPreviewProgress(progress, message),
      { scriptURLForSource: previewResources.createScriptURL }
    );
  } finally {
    closeTileBitmaps(usedTileBitmaps);
  }

  assertPreviewRevision();
  // Create a Blob URL so the iframe can load the preview as a full document.
  const previewUrl = previewResources.createDocumentURL(selfContainedHtml);
  emitPreviewProgress(100, 'Preview ready.');

  const runtimeStartLevelId = state.startScreenConfig?.enabled
    ? (state.startScreenConfig.startLevelId || mapData.project?.activeLevelId)
    : mapData.project?.activeLevelId;
  const initialRecording = (state.project.recordings || []).find(recording =>
    recording.id === state.startScreenConfig?.recordingId
  ) || [...(state.project.recordings || [])].reverse().find(recording =>
    recording.levelId === runtimeStartLevelId &&
    recording.startInOverworld !== true
  ) || null;

  showModal(html`<${PreviewModal}
    previewUrl=${previewUrl}
    previewResources=${previewResources}
    initialRecording=${initialRecording}
    onRecordData=${data => {
      const now = new Date().toISOString();
      const recordingNames = new Set((state.project.recordings || []).map(entry => entry.name));
      let recordingNumber = (state.project.recordings || []).length + 1;
      while (recordingNames.has(`Recording ${recordingNumber}`)) recordingNumber++;
      const recording = {
        id: nextId(),
        name: `Recording ${recordingNumber}`,
        levelId: data.levelId || state.project.activeLevelId,
        startInOverworld: data.startInOverworld === true,
        durationMs: data.durationMs,
        events: data.events,
        frames: data.frames || [],
        createdAt: now,
        updatedAt: now
      };
      commit('RECORDING_ADD', recording);
      commit('ATTRACT_MODE_UPDATE', data.events);
      events.emit('map-changed');
      setStatus(`Saved "${recording.name}" (${data.events.length} input changes).`);
    }}
  />`);

  // PreviewModal revokes previewUrl when it unmounts. No timer revokes it here:
  // a timed revoke broke the open modal's iframe reloads and "Open in new tab"
  // once the preview had been open for ten minutes (PR33.13).
  setStatus('Preview loaded.');
  } catch (error) {
    previewResources.dispose();
    console.error('Preview failed to build:', error);
    const message = error instanceof Error ? error.message : String(error);
    showModal(html`<${PreviewErrorModal} message=${message} />`);
    setStatus('Preview failed to load.');
  }
}

export async function exportAsZip(format = 'html-modular') {
  return runExclusive('export-zip', () => measureAsync('export-zip', () => exportAsZipData(format)));
}

async function exportAsZipData(format = 'html-modular') {
  // Keep the legacy "html" entry point as an alias for modular HTML.
  if (format === 'html') format = 'html-modular';
  const isHtml = format === 'html-modular' || format === 'html-self-contained';
  const isSelfContained = format === 'html-self-contained';
  const isRust = format === 'rust' || format === 'wasm';
  let usedTileBitmaps;
  const sourceRevision = state.revision;
  const sourceZoom = state.zoom;
  const assertCurrentRevision = () => { if (state.revision !== sourceRevision) throw new Error('Project changed while exporting. Export again to capture the current project.'); };
  try {
    if (state.isProcessingAssets) throw new Error('Assets are still loading; export when loading finishes.');
    // PR34.13: export output drops empty, unreferenced layers; the project keeps them.
    const mapData = pruneEmptyLayers(await serializeMap()).mapData;
    assertCurrentRevision();
    mapData.editorZoom = sourceZoom;
    const selectedSounds = getSelectedSoundEntries(mapData, state.sounds);
    const ts = mapData.tileSize || state.map.tileSize || 32;
    const preflight = validateExportData({
      mapData,
      knownTileIds: state.sprites.flatMap(sprite => (sprite.tiles || []).map(tile => tile.id)),
      decodeTileId: getTileIdFromIndex,
      format
    });
    if (!preflight.ok) {
      setStatus('Export blocked: fix export diagnostics.');
      await showAlert(`Export preflight failed:\n${formatExportDiagnostics(preflight)}`);
      return;
    }
    if (preflight.warnings.length) {
      console.warn('[Export preflight]', formatExportDiagnostics(preflight));
    }

    // 1. Identify and extract used tiles as ImageBitmaps
    setStatus('Preparing assets...');
    usedTileBitmaps = await collectUsedTileBitmaps();
    assertCurrentRevision();

    // 2. Prepare file contents
    const files = {};
    if (isHtml) {
      await packageSceneFonts(mapData);
      const fontLicenses = (mapData.project.uiAssets?.fonts || []).filter(f => f.licenseText);
      if (fontLicenses.length) files['FONT_LICENSES.txt'] = fontLicenses.map(f => f.name + '\n' + f.licenseText).join('\n\n');
    }
    const selectedSoundExport = !isSelfContained
      ? await prepareSoundsForExport(selectedSounds, { selfContained: false })
      : { entries: [], files: {} };
    if (isHtml) {
      // Modular multi-file export: separate .js files loaded via <script type="module">.
      if (!isSelfContained) {
        files['physics-core.js'] = await buildPhysicsCoreJS();
        files['audio.js'] = await buildAudioJS();
        files['narrative.js'] = await buildNarrativeJS();
        files['renderer.js'] = await buildRendererJS();
        // R83: Bundle navigation.js for runtime A* pathfinding
        const navJs = await fetch('./utils/navigation.js').then(r => r.text());
        files['navigation.js'] = navJs;
        files['engine.js'] = await buildEngineJS();
        files['game.js'] = buildGameJS(mapData);
        files['index.html'] = buildHTMLGame(mapData, selectedSoundExport.entries, null);
        files['.htaccess'] = buildHtaccess();
        files['_headers'] = buildCloudflareHeaders();
      }
      files['README.md'] = buildReadme(isSelfContained ? 'html-self-contained' : 'html-modular');
      const runtimeFixtures = validateRuntimeFixtures({
        format: 'html',
        fxAnimations: mapData.fxAnimations,
        entityAnimations: mapData.entityAnimations,
        sprites: mapData.sprites,
        sources: isSelfContained ? {
          physics: await buildPhysicsCoreJS(),
          narrative: await buildNarrativeJS(),
          renderer: await buildRendererJS(),
          engine: await buildEngineJS()
        } : {
          physics: files['physics-core.js'],
          narrative: files['narrative.js'],
          renderer: files['renderer.js'],
          engine: files['engine.js']
        }
      });
      if (!runtimeFixtures.ok) {
        throw new Error(`Runtime fixture validation failed:\n${formatRuntimeFixtureIssues(runtimeFixtures)}`);
      }
    } else if (format === 'lua') {
      files['README.md'] = buildReadme('lua');
    }

    // 3. Pack atlas and generate ZIP on the main thread.
    // (Previously used a Worker, but that crashed due to importScripts path
    // resolution issues on some hosting platforms.)
    showModal(html`<${ExportProgressDialog} worker=${null} />`);

    setStatus('Packing texture atlas...');
    const atlasResult = await packAtlasMainThread(usedTileBitmaps, ts);

    if (isSelfContained) {
      files['index.html'] = await buildSelfContainedHtmlGame(
        mapData,
        selectedSounds,
        usedTileBitmaps,
        atlasResult
      );
      Object.assign(files, await buildMusicLicenseFiles(getSelectedMusicEntries(mapData)));
      Object.assign(files, await buildSfxLicenseFiles(selectedSounds));
    }

    // Add atlas PNGs to the file list
    const atlasFiles = [];
    if (!isSelfContained) {
      atlasResult.atlases.forEach((atlas, i) => {
        const filename = `atlas_${i}.png`;
        files[filename] = atlas.blob;
        atlasFiles.push(filename);
      });
    }

    // Lua needs the final atlas mapping and dimensions. Generate it after
    // packing, then minify only the runtime sources (README stays readable).
    if (format === 'lua') {
      const luaStartConfig = mapData.startScreenConfig || {};
      if (typeof luaStartConfig.titleImageDataUrl === 'string' &&
        luaStartConfig.titleImageDataUrl.startsWith('data:image/png')) {
        const titleImageResponse = await fetch(luaStartConfig.titleImageDataUrl);
        if (titleImageResponse.ok) files['title-image.png'] = await titleImageResponse.blob();
      }
      const luaStartLevel = luaStartConfig.enabled && luaStartConfig.startLevelId
        ? mapData.project?.levels?.find(level => level.id === luaStartConfig.startLevelId)
        : null;
      const luaMapData = {
        ...mapData,
        ...(luaStartLevel || {}),
        atlas: {
          files: atlasFiles,
          tileSize: ts,
          mapping: atlasResult.mapping,
          atlasWidth: atlasResult.atlasWidth,
          atlasHeight: atlasResult.atlasHeight
        }
      };
      // PR66.1a: Lua cannot resolve a subtype-only enemy's tile, so each enemy_spawner carries its seed (props.seedTileId).
      // Applied to the start entities and to every level's entities, which levels.lua reads.
      const luaSeedAnimations = mapData.entityAnimations || {};
      luaMapData.entities = withEnemySpawnerSeeds(luaMapData.entities, luaSeedAnimations);
      if (luaMapData.project?.levels) {
        luaMapData.project = {
          ...luaMapData.project,
          levels: luaMapData.project.levels.map(level => ({ ...level, entities: withEnemySpawnerSeeds(level.entities, luaSeedAnimations) }))
        };
      }
      files['EXPORT_LIMITATIONS.md'] = buildLuaLimitations(luaMapData);
      files['main.lua'] = minifyLua(buildLuaMain(luaMapData));
      files['map.lua'] = minifyLua(buildLuaMap(luaMapData));
      files['physics.lua'] = minifyLua(buildLuaPhysics());
      files['entities.lua'] = minifyLua(buildLuaEntities(luaMapData));
      files['narrative.lua'] = minifyLua(buildLuaNarrative(luaMapData));
      files['sounds.lua'] = minifyLua(buildLuaSounds(selectedSoundExport.entries));
      files['levels.lua'] = minifyLua(buildLuaLevels(luaMapData));
      files['overworld.lua'] = minifyLua(buildLuaOverworld());
      files['recordings.json'] = JSON.stringify({
        recordings: mapData.project?.recordings || [],
        levels: (mapData.project?.levels || []).map(level => ({
          id: level.id,
          name: level.name,
          cutsceneRecordingId: level.cutsceneRecordingId || null
        })),
        startScreenConfig: mapData.startScreenConfig || {}
      }, null, 2);
      const runtimeFixtures = validateRuntimeFixtures({
        format: 'lua',
        fxAnimations: mapData.fxAnimations,
        entityAnimations: mapData.entityAnimations,
        sprites: mapData.sprites,
        sources: {
          map: files['map.lua'],
          physics: files['physics.lua'],
          entities: files['entities.lua']
        }
      });
      if (runtimeFixtures.warnings.length) {
        const warningReport = formatRuntimeFixtureIssues(runtimeFixtures);
        console.warn('[Lua runtime fixtures]', warningReport);
        files['RUNTIME_WARNINGS.md'] = [
          '# Lua Runtime Fixture Warnings',
          '',
          'The Lua export was generated, but the following runtime contracts were not verified by preflight:',
          '',
          warningReport,
          ''
        ].join('\n');
      }
    }

    // Build export map with atlas metadata
    const musicExport = isSelfContained
      ? null
      : await prepareMusicForExport(getSelectedMusicEntries(mapData), { selfContained: false });

    const exportMap = {
      ...mapData,
      ...(musicExport ? { midiFiles: musicExport.entries } : {}),
      atlas: {
        files: atlasFiles,
        tileSize: ts,
        mapping: atlasResult.mapping,
        atlasWidth: atlasResult.atlasWidth,
        atlasHeight: atlasResult.atlasHeight,
      },
      tileFlags: state.tileFlags,
      tileAnimations: state.tileAnimations,
      tileAnimSpeed: state.tileAnimSpeed,
      entityAnimations: state.entityAnimations,
      fxAnimations: state.fxAnimations,
      entityFxDefaults: state.entityFxDefaults,
      // Keep the export tree immutable and JSON-safe; serializeMap already
      // converts typed overworld layers to rectangular arrays.
      overworld: mapData.overworld,
    };

    if (!isSelfContained) {
      files['map.json'] = JSON.stringify(exportMap, null, 2);
      files['sounds.json'] = JSON.stringify(selectedSoundExport.entries, null, 2);
      Object.assign(files, selectedSoundExport.files);
      Object.assign(files, await buildSfxLicenseFiles(selectedSounds));
      // Keep the complete music library and its packaged audio/license files
      // alongside the map so modular exports can play assigned tracks.
      files['music.json'] = JSON.stringify(musicExport.entries, null, 2);
      Object.assign(files, musicExport.files);
    }

    if (isRust) {
      const [loaderSource, macroquadLicense] = format === 'wasm'
        ? await Promise.all([
          fetch('./export/vendor/mq_js_bundle-0.4.14.js').then(response => {
          if (!response.ok) throw new Error('The pinned Macroquad WebAssembly loader is missing.');
          return response.text();
          }),
          fetch('./export/licenses/macroquad/LICENSE-MIT.txt').then(response => {
            if (!response.ok) throw new Error('The Macroquad WebAssembly loader license is missing.');
            return response.text();
          })
        ])
        : ['', ''];
      const generated = buildRustProjectFiles({
        name: mapData.project?.name || 'PlatformerStudio Game',
        format,
        mapData: exportMap,
        soundExport: selectedSoundExport,
        musicExport,
        loaderSource,
        macroquadLicense
      });
      Object.assign(files, generated.files);
      if (format === 'wasm' && !loaderSource.trim()) {
        throw new Error('The pinned Macroquad WebAssembly loader is empty.');
      }
    }

    if (Object.keys(usedTileBitmaps).some(id => id.startsWith('pixel-frog-pixel-adventure-'))) {
      const credits = await fetch('./CREDITS.md');
      if (credits.ok) {
        files['licenses/assets/README.md'] = await credits.text();
        files['README.md'] += '\n\n## Art Credits\n\nSee [licenses/assets/README.md](licenses/assets/README.md) for asset attribution and license details.\n';
      }
    }

    // Refuse mixed snapshots instead of exporting live registries changed during awaits.
    assertCurrentRevision();
    // Generate ZIP
    events.emit('export-progress-update', { msg: 'Compressing ZIP...', progress: 85 });
    const { default: JSZip } = await importWithRetry('jszip', { label: 'ZIP library' });
    const zip = new JSZip();
    for (const [name, content] of Object.entries(files)) {
      zip.file(name, content);
    }

    const blob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    }, (metadata) => {
      events.emit('export-progress-update', {
        msg: `Compressing: ${metadata.percent.toFixed(0)}%`,
        progress: 85 + (metadata.percent * 0.14),
      });
    });

    events.emit('export-progress-update', { msg: 'Complete!', progress: 100 });
    const safeName = String(mapData.project?.name || 'project')
      .replace(/[^a-z0-9._-]+/gi, '_').replace(/^[-.]+|[-.]+$/g, '') || 'project';
    assertCurrentRevision();
    downloadBlob(blob, `platformer-${safeName}.zip`);
    hideModal();
    setStatus('Export complete \u2713');
  } catch (err) {
    closeTileBitmaps(usedTileBitmaps);
    console.error('Export failed:', err);
    await showAlert('Export failed: ' + err.message);
    hideModal();
  } finally {
    closeTileBitmaps(usedTileBitmaps);
  }
}

/**
 * Pack tiles into atlas canvas(es) on the main thread.
 * Mirrors the worker's packAtlas logic but runs without a Worker context.
 */
async function packAtlasMainThread(usedTileBitmaps, tileSize, onProgress = null) {
  const MAX_ATLAS_SIZE = 4096;
  // Keep a small extruded edge around every source image. Filtered sampling
  // (and fractional canvas scaling on mobile) otherwise blends transparent
  // atlas pixels or the neighboring tile into the asset, creating dark seams.
  const ATLAS_GUTTER = 2;
  const ids = Object.keys(usedTileBitmaps);
  const horizontalBackgroundIds = new Set(
    state.sprites.flatMap(sprite => (sprite.tiles || [])
      .filter(tile => tile.backgroundMode === 'horizontal')
      .map(tile => tile.id))
  );
  const atlases = [];
  const mapping = {};

  let currentAtlasIndex = 0;
  let curX = 0, curY = 0, maxRowH = 0;

  let canvas = document.createElement('canvas');
  canvas.width = MAX_ATLAS_SIZE;
  canvas.height = MAX_ATLAS_SIZE;
  let ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let tileIndex = 0; tileIndex < ids.length; tileIndex++) {
    const id = ids[tileIndex];
    const bmp = usedTileBitmaps[id];
    const bw = bmp.width || bmp.naturalWidth || tileSize;
    const bh = bmp.height || bmp.naturalHeight || tileSize;

    const packedW = bw + ATLAS_GUTTER * 2;
    const packedH = bh + ATLAS_GUTTER * 2;
    if (curX + packedW > MAX_ATLAS_SIZE) {
      curX = 0;
      curY += maxRowH;
      maxRowH = 0;
    }
    if (curY + packedH > MAX_ATLAS_SIZE) {
      // Current atlas full â commit and start a new one
      const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
      atlases.push({ blob });
      currentAtlasIndex++;
      curX = 0; curY = 0; maxRowH = 0;
      canvas = document.createElement('canvas');
      canvas.width = MAX_ATLAS_SIZE;
      canvas.height = MAX_ATLAS_SIZE;
      ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
    }

    // Render transformed variants into an isolated bitmap first, then
    // extrude its edge pixels into the atlas gutter. This keeps rotation and
    // flip variants seam-free as well as ordinary tiles.
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = bw;
    tileCanvas.height = bh;
    const tileCtx = tileCanvas.getContext('2d');
    tileCtx.imageSmoothingEnabled = false;
    const isRot = id.includes('_rot');
    const isFlipped = id.endsWith('_flipped');
    if (isRot) {
      const m = id.match(/_rot(\d+)/);
      const deg = m ? parseInt(m[1], 10) : 0;
      tileCtx.save();
      tileCtx.translate(bw / 2, bh / 2);
      tileCtx.rotate((deg * Math.PI) / 180);
      tileCtx.translate(-bw / 2, -bh / 2);
      tileCtx.drawImage(bmp, 0, 0);
      tileCtx.restore();
    } else if (isFlipped) {
      tileCtx.save();
      tileCtx.translate(bw, 0);
      tileCtx.scale(-1, 1);
      tileCtx.drawImage(bmp, 0, 0);
      tileCtx.restore();
    } else {
      tileCtx.drawImage(bmp, 0, 0);
    }

    const innerX = curX + ATLAS_GUTTER;
    const innerY = curY + ATLAS_GUTTER;
    ctx.drawImage(tileCanvas, innerX, innerY);
    // Edge extrusion is intentionally done with smoothing disabled so the
    // gutter contains exact copies of the source edge pixels.
    ctx.drawImage(tileCanvas, 0, 0, bw, 1, innerX, curY, bw, ATLAS_GUTTER);
    ctx.drawImage(tileCanvas, 0, bh - 1, bw, 1, innerX, innerY + bh, bw, ATLAS_GUTTER);
    ctx.drawImage(tileCanvas, 0, 0, 1, bh, curX, innerY, ATLAS_GUTTER, bh);
    ctx.drawImage(tileCanvas, bw - 1, 0, 1, bh, innerX + bw, innerY, ATLAS_GUTTER, bh);

    mapping[id] = {
      ax: innerX,
      ay: innerY,
      atlasIndex: currentAtlasIndex,
      aw: bw,
      ah: bh,
      ...(horizontalBackgroundIds.has(id) ? { backgroundMode: 'horizontal' } : {})
    };
    curX += packedW;
    maxRowH = Math.max(maxRowH, packedH);
    if (onProgress) {
      const percent = Math.round((Object.keys(mapping).length / Math.max(ids.length, 1)) * 100);
      onProgress(percent, `Packing texture atlas... ${percent}%`);
      // Give the loading dialog a chance to repaint between larger batches.
      if (tileIndex % 24 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  // Final atlas (always push at least one, even if empty)
  const finalBlob = await new Promise(res => canvas.toBlob(res, 'image/png'));
  atlases.push({ blob: finalBlob });

  const atlasHeight = Math.min(MAX_ATLAS_SIZE, Math.max(maxRowH, curY + maxRowH) || MAX_ATLAS_SIZE);
  if (onProgress) onProgress(100, 'Texture atlas packed.');
  return { atlases, mapping, atlasWidth: MAX_ATLAS_SIZE, atlasHeight };
}

function ExportProgressDialog({ worker }) {
  const [status, setStatusText] = useState('Preparing export...');
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const unsub = events.on('export-progress-update', (data) => {
      if (data.msg) setStatusText(data.msg);
      if (data.progress !== undefined) setProgress(data.progress);
    });
    return unsub;
  }, []);

  return html`
    <div style="text-align:center; padding:20px; min-width:300px; user-select:none; -webkit-user-select:none;">
      <h2 style="margin-bottom:12px; font-size:16px;">Exporting Project</h2>
      <div style="color:var(--text-dim); margin-bottom:20px; font-size:13px; min-height:1.5em;">${status}</div>
      <div style="width:100%; height:8px; background:var(--surface3); border-radius:4px; overflow:hidden;">
        <div style=${`width:${progress}%; height:100%; background:var(--accent); transition: width 0.3s;`}></div>
      </div>
    </div>
  `;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * FIX (2026-07-20): Build a SINGLE self-contained index.html file.
 *
 * The previous export produced separate .js files loaded via
 * <script type="module">. This failed on many static hosting platforms
 * because:
 *   1. Some hosts serve .js with the wrong MIME type ("text/plain")
 *      which blocks ES module loading.
 *   2. Some hosts have path/CORS quirks that break relative imports.
 *   3. Atlas PNGs were separate files \u2014 any 404 broke the whole game.
 *
 * This function produces a single HTML file with:
 *   \u2022 All 5 runtime templates concatenated into ONE inline <script> block
 *     (stripping `export`/`import` keywords so they share scope).
 *   \u2022 All atlas PNGs inlined as base64 `data:` URIs.
 *   \u2022 All sound sampleData blob: URLs pre-converted to `data:` URIs.
 *
 * The resulting index.html loads on ANY static host with zero external
 * network requests.
 */
async function buildSelfContainedHtmlGame(mapData, soundsData, usedTileBitmaps, packedAtlas = null, onProgress = null, htmlOptions) {
  await packageSceneFonts(mapData);
  // E15: Keep self-contained exports on the shared adaptive packing path.
  const atlasResult = packedAtlas || await packAtlasMainThread(usedTileBitmaps, mapData.tileSize || state.map.tileSize);
  if (onProgress) onProgress(82, 'Inlining atlas images...');
  const atlasDataUrls = await Promise.all(atlasResult.atlases.map(atlas => blobToDataUrl(atlas.blob)));

  // 2. Prepare only the selected sound effects and inline their sample bytes.
  const selectedMusicEntries = getSelectedMusicEntries(mapData);
  const hasSoundEffects = Array.isArray(soundsData) && soundsData.length > 0;
  if (onProgress) {
    onProgress(
      87,
      hasSoundEffects || selectedMusicEntries.length
        ? 'Preparing selected audio...'
        : 'No audio assets selected; skipping audio bundling.'
    );
  } else if (hasSoundEffects || selectedMusicEntries.length) {
    setStatus('Preparing selected audio...');
  }
  const soundExport = hasSoundEffects
    ? await prepareSoundsForExport(soundsData, { selfContained: true })
    : { entries: [], files: {} };
  const musicExport = selectedMusicEntries.length
    ? await prepareMusicForExport(selectedMusicEntries, { selfContained: true })
    : { entries: [], files: {} };

  // 3. Build a deep copy of mapData with the atlas inlined as a data URL.
  const selfContainedMap = {
    ...mapData,
    midiFiles: musicExport.entries,
    atlas: {
      files: atlasDataUrls,  // data: URIs instead of filenames
      tileSize: mapData.tileSize || 32,
      mapping: atlasResult.mapping,
      atlasWidth: atlasResult.atlasWidth,
      atlasHeight: atlasResult.atlasHeight,
    },
  };

  // 4. Read all 5 runtime templates and concatenate them into one JS string.
  if (onProgress) onProgress(93, 'Bundling runtime scripts...');
  else setStatus('Bundling runtime scripts...');
  const [slimeSlick, physicsCore, audio, narrative, renderer, rendererHud, rrHazards, pfHazards, pfPlatforms, pfSurfaces, pfTraps, pfSaws, pfFruit, pfBoxes, pfHeads, rules, recording, engineInput, engineDirector, engineOverworld, enginePixelFrogObstacles, engineEnemies, engineCollisions, engineStomper, engineInteractions, enginePlayer, engineLevel, engineWorldObjects, engineSource] = await Promise.all([
    loadTemplate('slime-slick.js.tpl'),
    loadTemplate('physics-core.js.tpl'),
    loadTemplate('audio.js.tpl'),
    loadTemplate('narrative.js.tpl'),
    loadTemplate('renderer.js.tpl'),
    loadTemplate('renderer-hud.js.tpl'),
    loadTemplate('rocky-roads-hazards.js.tpl'),
    loadTemplate('pixel-frog-hazards.js.tpl'),
    loadTemplate('pixel-frog-platforms.js.tpl'),
    loadTemplate('pixel-frog-surfaces.js.tpl'),
    loadTemplate('pixel-frog-traps.js.tpl'),
    loadTemplate('pixel-frog-saws.js.tpl'),
    loadTemplate('pixel-frog-fruit.js.tpl'),
    loadTemplate('pixel-frog-boxes.js.tpl'),
    loadTemplate('pixel-frog-heads.js.tpl'),
    loadTemplate('engine-rules.js.tpl'),
    loadTemplate('recording.js.tpl'),
    loadTemplate('engine-input.js.tpl'),
    loadTemplate('engine-director.js.tpl'),
    loadTemplate('engine-overworld.js.tpl'),
    loadTemplate('engine-pixel-frog-obstacles.js.tpl'),
    loadTemplate('engine-enemies.js.tpl'),
    loadTemplate('engine-collisions.js.tpl'),
    loadTemplate('engine-stomper.js.tpl'),
    loadTemplate('engine-interactions.js.tpl'),
    loadTemplate('engine-player.js.tpl'),
    loadTemplate('engine-level.js.tpl'),
    loadTemplate('engine-world-objects.js.tpl'),
    loadTemplate('engine.js.tpl'),
  ]);
  const engine = (await buildDirectorJS()) + '\n' + slimeSlick + '\n' + rrHazards + '\n' + pfHazards + '\n' + pfPlatforms + '\n' + pfSurfaces + '\n' + pfTraps + '\n' + pfSaws + '\n' + pfFruit + '\n' + pfBoxes + '\n' + pfHeads + '\n' + rules + '\n' + recording + '\n' + engineInput + '\n' + engineDirector + '\n' + engineOverworld + '\n' + enginePixelFrogObstacles + '\n' + engineEnemies + '\n' + engineCollisions + '\n' + engineStomper + '\n' + engineInteractions + '\n' + enginePlayer + '\n' + engineLevel + '\n' + engineWorldObjects + '\n' + engineSource;
  const runtimeFixtures = validateRuntimeFixtures({
    format: 'html',
    fxAnimations: mapData.fxAnimations,
    entityAnimations: mapData.entityAnimations,
    sprites: mapData.sprites,
    sources: { physics: physicsCore, narrative, renderer: renderer + '\n' + rendererHud, engine }
  });
  if (!runtimeFixtures.ok) {
    throw new Error(`Runtime fixture validation failed:\n${formatRuntimeFixtureIssues(runtimeFixtures)}`);
  }

  // Strip `export ` and `import { ... } from '...'` so all five files share
  // one scope inside a single <script> block.
  const stripEsm = (src) => src
    .replace(/^\s*export\s+(async\s+)?(class|function|const|let|var|default)\s+/gm, '$1$2 ')
    .replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '// (inlined above)');

  const bundledJS = [
    '// \u2550\u2550 physics-core.js \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550',
    stripEsm(physicsCore),
    '',
    '// \u2550\u2550 audio.js \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550',
    stripEsm(audio),
    '',
    '// \u2550\u2550 narrative.js \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550',
    stripEsm(narrative),
    '',
    '// \u2550\u2550 renderer.js \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550',
    stripEsm(renderer + '\n' + rendererHud),
    '',
    '// \u2550\u2550 engine.js \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550',
    stripEsm(engine),
  ].join('\n');

  // 5. Delegate to the existing buildHTMLGame() with bundledJS (non-null).
  //    When bundledJS is a string, buildHTMLGame uses a single <script>
  //    block instead of <script type="module"> with separate .js files.
  return buildHTMLGame(selfContainedMap, soundExport.entries || [], bundledJS, htmlOptions);
}

/**
 * Convert a Blob to a base64 data: URL.
 */
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Prepare background music for either kind of export.
 *
 * Built-in tracks are kept as small relative paths in modular exports and
 * copied into assets/music. Self-contained exports inline their bytes. MIDI
 * and user-imported audio retain the existing serialized representation.
 */
function getSelectedMusicEntries(mapData) {
  const assignedIds = new Set(
    (mapData?.project?.levels || [])
      .map(level => level?.levelMusicId)
      .filter(Boolean)
  );
  for (const level of mapData?.project?.levels || []) for (const d of (level.director?.enabled ? level.director.directions : []) || []) if (d.type === 'music') assignedIds.add(d.assetId);
  if (assignedIds.size === 0) return [];
  return (mapData?.midiFiles || []).filter(entry => assignedIds.has(entry?.id));
}

function getSelectedSoundEntries(mapData, sounds) {
  const usedIds = new Set(
    (sounds || [])
      .filter(sound => sound?.assignedTo)
      .map(sound => sound.id)
  );
  const levels = mapData?.project?.levels || [];
  for (const level of levels) {
    for (const d of (level.director?.enabled ? level.director.directions : []) || []) if (d.type === 'sound') usedIds.add(d.assetId);
    for (const entity of level?.entities || []) {
      for (const key of ENTITY_SOUND_PROP_KEYS) {
        if (entity?.props?.[key]) usedIds.add(entity.props[key]);
      }
      if (entity?.script) {
        for (const sound of sounds || []) {
          if (sound?.id && entity.script.includes(sound.id)) usedIds.add(sound.id);
        }
      }
    }
    for (const node of level?.narrativeNodes || []) {
      if (node?.soundId) usedIds.add(node.soundId);
      if (node?.props?.soundId) usedIds.add(node.props.soundId);
      if (node?.script) {
        for (const sound of sounds || []) {
          if (sound?.id && node.script.includes(sound.id)) usedIds.add(sound.id);
        }
      }
    }
  }

  // Sound effects are opt-in for every source: only an action assignment or
  // an explicit entity/narrative/script reference makes a sound part of the
  // preview or exported game.
  return (sounds || []).filter(sound => sound?.id && usedIds.has(sound.id));
}

async function prepareMusicForExport(entries, { selfContained = false } = {}) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return { entries: [], files: {} };
  }
  const output = [];
  const files = {};
  for (const entry of entries || []) {
    if (!entry) continue;
    const out = { ...entry };
    if (entry.license) {
      out.license = {
        ...entry.license,
        sourcePath: entry.license.exportPath || entry.license.sourcePath,
        additionalSourcePaths: entry.license.additionalExportPaths || entry.license.additionalSourcePaths || []
      };
    }

    if (entry.prepackaged && entry.assetPath) {
      const assetPath = `assets/music/${entry.assetPath}`;
      if (selfContained) {
        try {
          const response = await fetch(entry.assetPath);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          out.data = await blobToDataUrl(await response.blob());
        } catch (error) {
          console.warn(`[Export] Failed to inline bundled music ${entry.name}:`, error.message);
          out.data = null;
        }
      } else {
        const response = await fetch(entry.assetPath);
        if (!response.ok) throw new Error(`Failed to package bundled music ${entry.name}: HTTP ${response.status}`);
        files[assetPath] = await response.arrayBuffer();
        out.data = assetPath;
      }
    }
    output.push(out);
  }
  Object.assign(files, await buildMusicLicenseFiles(entries));
  return { entries: output, files };
}

async function prepareSoundsForExport(entries, { selfContained = false } = {}) {
  const output = [];
  const files = {};
  for (const entry of entries || []) {
    if (!entry) continue;
    const out = { ...entry };
    if (entry.prepackaged && entry.assetPath) {
      try {
        const response = await fetch(entry.assetPath);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (selfContained) {
          out.sampleData = await blobToDataUrl(blob);
        } else {
          const filename = entry.assetPath.split('/').pop() || `${entry.id}.wav`;
          // Keep each library in its own export directory. Several libraries
          // intentionally use generic names such as jump, alarm, coin, and
          // explosion; flattening them to assets/sounds would make whichever
          // file happened to be processed last replace the other one.
          const packSlug = String(entry.pack || 'sound-library')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'sound-library';
          const packagedPath = `assets/sounds/${packSlug}/${filename}`;
          files[packagedPath] = await blob.arrayBuffer();
          out.sampleData = packagedPath;
        }
      } catch (error) {
        console.warn(`[Export] Failed to package bundled sound ${entry.name}:`, error.message);
        out.sampleData = null;
      }
    } else if (out.sampleData && typeof out.sampleData === 'string' && out.sampleData.startsWith('blob:')) {
      try {
        const response = await fetch(out.sampleData);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        out.sampleData = await blobToDataUrl(await response.blob());
      } catch (error) {
        console.warn(`[Export] Failed to convert sound ${entry.name || entry.id}:`, error.message);
        out.sampleData = null;
      }
    }
    output.push(out);
  }
  return { entries: output, files };
}

async function buildMusicLicenseFiles(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return {};
  const files = {};
  const docs = getMusicLicenseDocuments(entries);
  for (const [sourcePath, exportPath] of docs) {
    if (!exportPath) continue;
    try {
      const response = await fetch(sourcePath);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      files[exportPath] = await response.arrayBuffer();
    } catch (error) {
      console.warn(`[Export] Failed to include music license ${sourcePath}:`, error.message);
    }
  }
  files['licenses/music/README.md'] = musicLicenseIndex(entries);
  return files;
}

async function buildSfxLicenseFiles(entries) {
  const selected = (entries || []).filter(entry => entry?.prepackaged && entry.license);
  if (!selected.length) return {};
  const files = {};
  const docs = new Map();
  for (const entry of selected) {
    const license = entry.license;
    if (!license.sourcePath || !license.exportPath) continue;
    docs.set(license.sourcePath, license.exportPath);
  }
  for (const [sourcePath, exportPath] of docs) {
    try {
      const response = await fetch(sourcePath);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      files[exportPath] = await response.arrayBuffer();
    } catch (error) {
      console.warn(`[Export] Failed to include sound license ${sourcePath}:`, error.message);
    }
  }
  const rows = [];
  const seenPacks = new Set();
  for (const entry of selected) {
    const key = `${entry.pack || 'Sound effects'}|${entry.license.sourcePath}`;
    if (seenPacks.has(key)) continue;
    seenPacks.add(key);
    const licenseFile = String(entry.license.exportPath || '').split('/').pop();
    rows.push(`- **${entry.pack || 'Sound effects'}** — ${entry.license.label || 'See included license'} ([license](./${licenseFile}))`);
  }
  files['licenses/sounds/README.md'] = `# Sound effect licenses

Keep the matching license file with the sound assets when redistributing an
export. See each pack's included license for its full terms.

${rows.join('\n')}
`;
  return files;
}

// Fetch current runtime code for every preview/export, not a memoized older build.
async function loadTemplate(name) {
  // A unique URL also defeats older service workers that serve a cached
  // response before revalidating, even when fetch requests no-store.
  const requestId = globalThis.crypto.randomUUID();
  const resp = await fetch(`./export/templates/${name}?runtime=kenney-idle-v5&request=${requestId}`, { cache: 'no-store' });
  if (!resp.ok) throw new Error(`Failed to load template: ${name}`);
  return await resp.text();
}

async function buildPhysicsCoreJS() {
  return await loadTemplate('physics-core.js.tpl');
}

async function buildDirectorJS() {
  const sources = await Promise.all(['scene-assets','director','director-runtime'].map(async name => {
    const response = await fetch('./utils/' + name + '.js', { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load Director runtime: ' + name);
    return response.text();
  }));
  return bundleDirectorSources(sources);
}

async function buildEngineJS() {
  return (await buildDirectorJS()) + '\n' + (await loadTemplate('slime-slick.js.tpl')) + '\n' + (await loadTemplate('rocky-roads-hazards.js.tpl')) + '\n' + (await loadTemplate('pixel-frog-hazards.js.tpl')) + '\n' + (await loadTemplate('pixel-frog-platforms.js.tpl')) + '\n' + (await loadTemplate('pixel-frog-surfaces.js.tpl')) + '\n' + (await loadTemplate('pixel-frog-traps.js.tpl')) + '\n' + (await loadTemplate('pixel-frog-saws.js.tpl')) + '\n' + (await loadTemplate('pixel-frog-fruit.js.tpl')) + '\n' + (await loadTemplate('pixel-frog-boxes.js.tpl')) + '\n' + (await loadTemplate('pixel-frog-heads.js.tpl')) + '\n' + (await loadTemplate('engine-rules.js.tpl')) + '\n' + (await loadTemplate('recording.js.tpl')) + '\n' + (await loadTemplate('engine-input.js.tpl')) + '\n' + (await loadTemplate('engine-director.js.tpl')) + '\n' + (await loadTemplate('engine-overworld.js.tpl')) + '\n' + (await loadTemplate('engine-pixel-frog-obstacles.js.tpl')) + '\n' + (await loadTemplate('engine-enemies.js.tpl')) + '\n' + (await loadTemplate('engine-collisions.js.tpl')) + '\n' + (await loadTemplate('engine-stomper.js.tpl')) + '\n' + (await loadTemplate('engine-interactions.js.tpl')) + '\n' + (await loadTemplate('engine-player.js.tpl')) + '\n' + (await loadTemplate('engine-level.js.tpl')) + '\n' + (await loadTemplate('engine-world-objects.js.tpl')) + '\n' + (await loadTemplate('engine.js.tpl'));
}

// The renderer draws trap sprites with the trap helpers, so its module needs them too.
async function loadRendererSource() {
  return (await loadTemplate('renderer.js.tpl')) + '\n' + (await loadTemplate('renderer-hud.js.tpl'));
}

async function buildRendererJS() {
  return (await loadTemplate('slime-slick.js.tpl')) + '\n' + (await loadTemplate('pixel-frog-traps.js.tpl')) + '\n' + (await loadTemplate('pixel-frog-saws.js.tpl')) + '\n' + (await loadRendererSource());
}

async function buildAudioJS() {
  return await loadTemplate('audio.js.tpl');
}

async function buildNarrativeJS() {
  return await loadTemplate('narrative.js.tpl');
}

function buildHtaccess() {
  return `# .htaccess for PlatformerStudio exported game
# Forces UTF-8 charset on all text files so emoji render correctly
# and ES modules load with the correct MIME type.

AddDefaultCharset UTF-8

<IfModule mod_mime.c>
  AddCharset UTF-8 .js .mjs .css .html .json
  AddType text/javascript .js .mjs
  AddType text/css .css
  AddType application/json .json
</IfModule>

<FilesMatch "\\.(js|mjs)$">
  ForceType text/javascript; charset=utf-8
</FilesMatch>

<FilesMatch "\\.css$">
  ForceType text/css; charset=utf-8
</FilesMatch>

<FilesMatch "\\.html?$">
  ForceType text/html; charset=utf-8
</FilesMatch>
`;
}

function buildCloudflareHeaders() {
  return `# _headers for Netlify / Cloudflare Pages
# Forces UTF-8 charset on all text files so emoji render correctly
# and ES modules load with the correct MIME type.

/*
  Content-Type: text/html; charset=utf-8

*.js
  Content-Type: text/javascript; charset=utf-8

*.mjs
  Content-Type: text/javascript; charset=utf-8

*.css
  Content-Type: text/css; charset=utf-8

*.json
  Content-Type: application/json; charset=utf-8
`;
}

function buildReadme(format) {
  if (format === 'html-self-contained') {
    return `# PlatformerStudio Export \u2014 HTML/JS (Single File)

## Files
- index.html \u2014 Complete game, runtime, atlas, and sound bundle
- licenses/music/ \u2014 License files for bundled background music

## Running
Upload index.html to any static host and open it in a modern browser.

If you redistribute bundled music, keep the files in licenses/music/ with
the exported game and follow each track's included license.

Custom scripts in the project are trusted project code. Only use scripts
from sources you trust.
`;
  }
  if (format === 'html-modular' || format === 'html') {
    return `# PlatformerStudio Export \u2014 HTML/JS (Modular)

## Files
- index.html \u2014 Game entry point (loads scripts via <script type="module">)
- game.js \u2014 Initialization (loads map.json and starts the engine)
- engine.js \u2014 Physics & game logic
- renderer.js \u2014 Canvas rendering
- physics-core.js \u2014 Collision detection
- audio.js \u2014 Web Audio sound engine
- narrative.js \u2014 Dialogue system
- atlas_0.png (atlas_1.png, ...) \u2014 Packed sprite texture(s)
- map.json \u2014 Map data (levels, entities, tiles)
- sounds.json \u2014 Sound definitions
- music.json \u2014 MIDI and background-audio library
- assets/music/ \u2014 Pre-packaged MP3/Ogg background music
- licenses/music/ \u2014 Matching music licenses and attribution notes
- .htaccess \u2014 Apache charset config (forces UTF-8 on .js files)
- _headers \u2014 Netlify/Cloudflare charset config

## Running
Upload ALL files to your web host (preserving the directory structure).
Open index.html in a modern web browser.

## Deployment
Upload the entire folder to any static host:
- GitHub Pages, Netlify, Vercel, Cloudflare Pages
- cPanel / shared hosting, Apache, nginx
- AWS S3, Google Cloud Storage

The .htaccess and _headers files ensure .js files are served with the
correct MIME type (text/javascript; charset=utf-8) so ES modules load
correctly and emoji render properly.

## Customization
- Edit map.json to modify the level layout
- Re-export from PlatformerStudio for visual editing

Custom scripts in the project are trusted project code. Only use scripts
from sources you trust.

## Music licenses
The music library metadata and matching license documents are included under
licenses/music/. Tracks that require credit identify the creator and credit
requirement in the library index.
`;
  }
  return `# PlatformerStudio Export \u2014 L\u00D6VE 2D (LUA)

## Requirements
- L\u00D6VE 2D framework (https://love2d.org) version 11.x+

## Files
- main.lua \u2014 Entry point
- levels.lua — Every level's data, keyed by id (level switching reads it)
- map.lua \u2014 Tile map rendering
- entities.lua \u2014 Player, enemies, items
- narrative.lua \u2014 Dialogue system
- sounds.lua \u2014 Audio manager
- music.json \u2014 MIDI and background-audio library
- assets/music/ \u2014 Pre-packaged MP3/Ogg background music
- licenses/music/ \u2014 Matching music licenses and attribution notes
- map.json \u2014 Map data
- assets/sprites/ \u2014 Sprite PNG files

## Running
1. Install L\u00D6VE 2D
2. Run: love .

## Notes
- Add your sprite PNGs to assets/sprites/
- For sounds, add OGG files to assets/sounds/ and update sounds.lua
`;
}
