// editor/interaction-sheets.js — Interaction sheets: spreadsheet-style rules for what
// each attack does to enemies, blocks, items, the player, conveyors and springs. The
// built-in values below mirror the runtime defaults in export/templates/engine.js.tpl
// (keep the two in sync). Only cells the user changes are stored, in
// state.project.interactionRules.
import { state, commit } from './state.js';
import { html, useState, useRef, useEffect } from '../utils/vdom.js';
import { events } from '../utils/events.js';
import { setStatus } from '../utils/ui.js';
import { ENEMY_CHOICES as ENEMIES, CONTENT_GROUPS, DEFAULT_CONTENTS, DROP_ITEMS as ITEMS, BLOCK_VARIANTS, contentLabel, isBlockContent, isDropItem } from './block-contents.js';
import { tileThumbUrl } from './tile-thumb.js';
import { parseCsvDetailed, toCsv } from '../utils/csv.js';

const ENEMY_ATTACKS = [
  ['power_stomp', 'Power stomp (from above)'],
  ['stomp_collateral', 'Stomp collateral (beside landing)'],
  ['stomp_above', 'Any attack from above'],
  ['spin', 'Spin (dash, from side)'],
  ['spin_jump', 'Spin jump (from side)'],
  ['charged_blast_below', 'Charged blast (from below)'],
  ['wall_spin', 'Wall spin'],
  ['bump_block', 'Bump block (enemy on the block)'],
  ['star', 'Invincible star'],
];
// Obstacles take the enemy attacks, except the two rows that only apply to enemies.
const OBSTACLE_ATTACKS = ENEMY_ATTACKS.filter(([key]) => key !== 'stomp_collateral' && key !== 'bump_block');
const BLOCK_ATTACKS = [
  ['power_stomp', 'Power stomp (from above)'],
  ['spin', 'Spin (dash, from side)'],
  ['spin_jump', 'Spin jump (from side)'],
  ['charged_blast_below', 'Charged blast (from below)'],
  ['wall_spin', 'Wall spin'],
];
const SHEETS = [
  ['enemies', 'Enemies'], ['obstacles', 'Obstacles'], ['blocks', 'Blocks'], ['damage', 'Player'],
  ['items', 'Items & Drops'], ['conveyor', 'Conveyors'], ['spring', 'Springs'],
];
const BLOCK_TYPES = [
  ['yellow_block', 'Yellow Item Block'], ['coin_block', 'Coin Block'], ['heart_block', 'Heart Block'],
  ['switch_block_red', 'Red Switch Block'], ['switch_block_yellow', 'Yellow Switch Block'],
  ['switch_block_blue', 'Blue Switch Block'], ['switch_block_green', 'Green Switch Block'],
  ['lock_block_red', 'Red Lock Block'], ['lock_block_blue', 'Blue Lock Block'],
  ['lock_block_green', 'Green Lock Block'], ['lock_block_yellow', 'Yellow Lock Block'],
  ['brown_brick_block', 'Brown, Tan & Light Brown Block'], ['grey_brick_block', 'Grey Block'],
];
// Items & Drops block rows: the plain block types, then one row per brick and crate palette entry.
// The brick subtypes are left out here because their variants (BLOCK_VARIANTS) each get a row.
// Sprites shown beside the related rows (yellow item block, switch blocks, lock blocks).
const ITEM_BLOCK_TILES = {
  yellow_block: 'block_yellow',
  switch_block_red: 'block_red', switch_block_yellow: 'block_yellow',
  switch_block_blue: 'block_blue', switch_block_green: 'block_green',
  lock_block_red: 'lock_red', lock_block_blue: 'lock_blue',
  lock_block_green: 'lock_green', lock_block_yellow: 'lock_yellow',
};
const ITEM_BLOCK_ROWS = [
  ...BLOCK_TYPES.filter(([id]) => id !== 'brown_brick_block' && id !== 'grey_brick_block')
    .map(([id, label]) => ({ key: id, label, subtype: id, tile: ITEM_BLOCK_TILES[id] || null })),
  ...BLOCK_VARIANTS.map(v => ({ key: v.id, label: v.label, subtype: v.subtype, tile: v.id })),
];
const DEFAULT_ENEMIES = {
  '*': { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  clyde: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  slime_normal: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  slime_wall: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  slime_ceiling: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  ladybug: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  mouse: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  frog: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  worm_normal: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  worm_ring: { power_stomp: 'defeat', stomp_above: 'none', spin: 'defeat', spin_jump: 'none', charged_blast_below: 'defeat', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  bee: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  fly: { power_stomp: 'defeat', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  stomper_walker: { power_stomp: 'defeat', stomp_above: 'daze', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'daze', stomp_collateral: 'defeat' },
  stomper_flyer: { power_stomp: 'defeat', stomp_above: 'daze', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  fish_blue: { power_stomp: 'none', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'none', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  fish_yellow: { power_stomp: 'none', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'none', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  fish_purple: { power_stomp: 'none', stomp_above: 'defeat', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'none', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  slime_spike: { power_stomp: 'none', stomp_above: 'none', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  slime_fire: { power_stomp: 'none', stomp_above: 'none', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'defeat', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  snail: { power_stomp: 'defeat', stomp_above: 'daze', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'daze', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  snail_wall: { power_stomp: 'defeat', stomp_above: 'daze', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'daze', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  snail_ceiling: { power_stomp: 'defeat', stomp_above: 'none', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'daze', star: 'defeat', bump_block: 'none', stomp_collateral: 'defeat' },
  barnacle: { power_stomp: 'none', stomp_above: 'none', spin: 'defeat', spin_jump: 'defeat', charged_blast_below: 'defeat', wall_spin: 'daze', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  slime_block: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'daze', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  kenney16_blocker: { power_stomp: 'none', stomp_above: 'daze', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  kenney16_hill_poker: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  kenney16_red_hot_poker: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
  hill_bully: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'defeat', bump_block: 'none', stomp_collateral: 'none' },
};
// Hazard obstacles that attacks can reach. Defaults come from the Obstacles CSV.
const OBSTACLE_TYPES = [
  ['track_saw', 'Track Saw'], ['blynken', 'Blynken'], ['wynken', 'Wynken'],
  ['falling_spikes', 'Falling Spikes'], ['pop_up_spikes', 'Pop-up Spikes'], ['steppable_block', 'Timed Block'],
  ['nod', 'Nod'], ['chain_block', 'Chain Block'], ['floating_platform', 'Floating Platform'],
  ['moving_platform', 'Moving Platform'], ['falling_brick_spike', 'Grey Brick Spike'],
  ['falling_grey_block', 'Falling Grey Block'], ['lava_fireball', 'Lava Fireball'],
  ['brick_fireball', 'Grey Brick + Fireball'],
];
const DEFAULT_OBSTACLES = {
  '*': { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  track_saw: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  blynken: { power_stomp: 'defeat', stomp_above: 'none', spin: 'defeat', spin_jump: 'none', charged_blast_below: 'defeat', wall_spin: 'none', star: 'none' },
  wynken: { power_stomp: 'defeat', stomp_above: 'none', spin: 'defeat', spin_jump: 'none', charged_blast_below: 'defeat', wall_spin: 'none', star: 'none' },
  falling_spikes: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  pop_up_spikes: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  steppable_block: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  nod: { power_stomp: 'defeat', stomp_above: 'none', spin: 'defeat', spin_jump: 'none', charged_blast_below: 'defeat', wall_spin: 'none', star: 'none' },
  chain_block: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  floating_platform: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  moving_platform: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  falling_brick_spike: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  falling_grey_block: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  lava_fireball: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
  brick_fireball: { power_stomp: 'none', stomp_above: 'none', spin: 'none', spin_jump: 'none', charged_blast_below: 'none', wall_spin: 'none', star: 'none' },
};
const DEFAULT_BLOCKS = {
  power_stomp: { bump: true, break: true },
  spin: { bump: true, break: true },
  spin_jump: { bump: true, break: true },
  charged_blast_below: { bump: true, break: true },
  wall_spin: { bump: true, break: true },
};
const VERDICTS = ['defeat', 'daze', 'none'];
// Player damage: what hits the player in each state (mirrors INTERACTION_DEFAULT_DAMAGE).
const DAMAGE_ROWS = [
  ['walker', 'Walkers'], ['flyer', 'Flyers'], ['hazard', 'Hazards'], ['crusher', 'Crushers'],
  ['projectile', 'Projectiles'], ['spikes', 'Spikes'], ['dazed', 'Dazed walkers'],
];
const DAMAGE_COLS = [['normal', 'Normal'], ['duck', 'Ducking'], ['charged', 'Charged'], ['star', 'Star'], ['stomp', 'Stomp']];
const DEFAULT_DAMAGE = {
  walker: { normal: 'hurt', duck: 'hurt', charged: 'hurt', star: 'safe', stomp: 'safe' },
  flyer: { normal: 'hurt', duck: 'safe', charged: 'safe', star: 'safe', stomp: 'safe' },
  hazard: { normal: 'hurt', duck: 'hurt', charged: 'hurt', star: 'hurt', stomp: 'hurt' },
  crusher: { normal: 'hurt', duck: 'hurt', charged: 'hurt', star: 'hurt', stomp: 'hurt' },
  projectile: { normal: 'hurt', duck: 'safe', charged: 'safe', star: 'hurt', stomp: 'hurt' },
  spikes: { normal: 'hurt', duck: 'hurt', charged: 'hurt', star: 'hurt', stomp: 'hurt' },
  dazed: { normal: 'safe', duck: 'safe', charged: 'safe', star: 'safe', stomp: 'safe' },
};
// Belts and springs: which groups they move (mirrors INTERACTION_DEFAULT_CONVEYOR / _SPRING).
const MOVER_ROWS = [
  ['player', 'Player'], ['walker', 'Walkers'], ['flyer', 'Flyers'],
  ['physical', 'Mushrooms, 1-Ups & Hearts'], ['item', 'Coins & other items'],
];
const CONVEYOR_ROWS = [...MOVER_ROWS.slice(0, 3), ...MOVER_ROWS.slice(3), ['goalpost', 'Goal posts'], ['block', 'Blocks'], ['spring', 'Springs']];
const DEFAULT_CONVEYOR = Object.fromEntries(CONVEYOR_ROWS.map(([k]) => [k, true]));
const DEFAULT_SPRING = { player: true, walker: true, flyer: false, physical: false, item: false };
// Where a block pops its item out (mirrors interactionSide in the engine).
const SIDES = [['auto', 'Auto (hit direction)'], ['top', 'Out the top'], ['bottom', 'Out the bottom'], ['left', 'Out the left'], ['right', 'Out the right']];

// Enemy drops, mirrored from the engine. Blank means nothing.
const DEFAULT_DROPS = {
  'clyde': '1up',
  'slime_normal': 'heart',
  'slime_wall': 'heart',
  'slime_ceiling': 'heart',
  'ladybug': 'heart',
  'mouse': 'bomb',
  'frog': 'coin_gold',
  'worm_normal': 'coin_gold',
  'worm_ring': 'coin_silver',
  'bee': 'heart',
  'fly': 'heart',
  'fish_blue': 'coin_gold',
  'fish_yellow': 'coin_gold',
  'fish_purple': 'coin_gold',
  'slime_spike': 'coin_silver',
  'slime_fire': 'coin_silver',
  'snail': 'heart',
  'snail_wall': 'heart',
  'snail_ceiling': 'heart',
  'barnacle': 'coin_silver',
  'slime_block': 'coin_silver',
  'hill_bully': '1up',
};
// Stored in rules: NONE_VALUE means "nothing" when the built-in default has an item.
const NONE_VALUE = '__none__';
const itemDefault = (field, id) => (field === 'contents' ? DEFAULT_CONTENTS : DEFAULT_DROPS)[id] || '';
// Records a row's choice: '' follows the built-in default, NONE_VALUE means nothing, anything else is an item.
// An explicit item is stored even when it equals the built-in default, so it still exports as set.
const applyItemChoice = (map, field, id, choice) => {
  const def = itemDefault(field, id);
  if (choice === NONE_VALUE) {
    if (def) map[id] = NONE_VALUE;
    else delete map[id];
  } else if (!choice) delete map[id];
  else map[id] = choice;
};
// What a row yields now: the stored choice, else the built-in default. '' means nothing.
const itemValue = (field, id) => {
  const stored = rules()[field]?.[id];
  if (stored === NONE_VALUE) return '';
  return stored || itemDefault(field, id);
};
const builtInContentsLabel = (id) => {
  return 'Default: ' + (contentLabel(DEFAULT_CONTENTS[id]) || 'None');
};

const rules = () => state.project.interactionRules || {};
const enemyVerdicts = (subtype) => {
  const overrides = rules().enemies || {};
  return {
    ...DEFAULT_ENEMIES['*'], ...(DEFAULT_ENEMIES[subtype] || {}),
    ...(overrides['*'] || {}), ...(overrides[subtype] || {}),
  };
};
const obstacleVerdicts = (subtype) => {
  const overrides = rules().obstacles || {};
  return {
    ...DEFAULT_OBSTACLES['*'], ...(DEFAULT_OBSTACLES[subtype] || {}),
    ...(overrides['*'] || {}), ...(overrides[subtype] || {}),
  };
};
const blockRule = (key) => ({ ...(DEFAULT_BLOCKS[key] || {}), ...(rules().blocks?.[key] || {}) });
const setRules = (patch) => commit('INTERACTION_RULES_SET', { ...rules(), ...patch });

// Reads one stored cell: field[row] for a flat row, or field[row][col] for a grid.
const cellValue = (field, row, col, fallback) => {
  const v = rules()[field]?.[row];
  return (col == null ? v : v?.[col]) ?? fallback;
};
// Writes into a draft; a value equal to the built-in default is dropped, so only changes are stored.
function setIn(draft, field, row, col, value, fallback) {
  draft[field] = draft[field] || {};
  if (col == null) {
    if (value === fallback) delete draft[field][row];
    else draft[field][row] = value;
    return;
  }
  const rowMap = { ...(draft[field][row] || {}) };
  if (value === fallback) delete rowMap[col];
  else rowMap[col] = value;
  if (Object.keys(rowMap).length) draft[field][row] = rowMap;
  else delete draft[field][row];
}
const writeCell = (field, row, col, value, fallback) => {
  const draft = JSON.parse(JSON.stringify(rules()));
  setIn(draft, field, row, col, value, fallback);
  commit('INTERACTION_RULES_SET', draft);
};

function downloadText(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const boolText = (v) => (v ? 'true' : 'false');

function sheetCsv(sheet) {
  if (sheet === 'enemies') {
    const cols = ['all', ...ENEMIES.map(([id]) => id)];
    const tables = cols.map(id => enemyVerdicts(id === 'all' ? '*' : id));
    return toCsv([['attack', ...cols], ...ENEMY_ATTACKS.map(([key]) => [key, ...tables.map(t => t[key])])]);
  }
  if (sheet === 'obstacles') {
    const cols = ['all', ...OBSTACLE_TYPES.map(([id]) => id)];
    const tables = cols.map(id => obstacleVerdicts(id === 'all' ? '*' : id));
    return toCsv([['obstacle attack', ...cols], ...OBSTACLE_ATTACKS.map(([key]) => [key, ...tables.map(t => t[key])])]);
  }
  if (sheet === 'blocks') {
    return toCsv([['attack', 'bump', 'break'], ...BLOCK_ATTACKS.map(([key]) => {
      const r = blockRule(key);
      return [key, boolText(r.bump), boolText(r.break)];
    })]);
  }
  if (sheet === 'damage') {
    return toCsv([
      ['group', ...DAMAGE_COLS.map(([col]) => col)],
      ...DAMAGE_ROWS.map(([row]) => [row, ...DAMAGE_COLS.map(([col]) => cellValue('damage', row, col, DEFAULT_DAMAGE[row][col]))]),
    ]);
  }
  if (sheet === 'conveyor') {
    return toCsv([['category', 'carries'], ...CONVEYOR_ROWS.map(([k]) => [k, boolText(cellValue('conveyor', k, null, DEFAULT_CONVEYOR[k]))])]);
  }
  if (sheet === 'spring') {
    return toCsv([['category', 'bounces'], ...MOVER_ROWS.map(([k]) => [k, boolText(cellValue('spring', k, null, DEFAULT_SPRING[k] === true))])]);
  }
  return toCsv([
    ['kind', 'subtype', 'item', 'side'],
    ...ITEM_BLOCK_ROWS.map(({ key }) => ['block', key, itemValue('contents', key), cellValue('sides', key, null, 'auto')]),
    ...ENEMIES.map(([id]) => ['enemy', id, itemValue('drops', id), '']),
  ]);
}

// Applies a CSV written by any sheet's export. The header decides which sheet it fills.
function applyCsv(text) {
  const { rows, error } = parseCsvDetailed(text);
  if (error) return `CSV not applied: ${error}`;
  if (rows.length < 2) return 'CSV has no rows.';
  const [head, ...body] = rows;
  const h = head.map(v => v.toLowerCase());
  const next = JSON.parse(JSON.stringify(rules()));
  const enemyIds = new Set(ENEMIES.map(([id]) => id));
  const truthy = (v) => /^(true|yes|1|x)$/i.test(String(v || '').trim());

  if (h[0] === 'obstacle attack' && h[1] === 'all') {
    const cols = head.slice(1);
    const obstacleIds = new Set(OBSTACLE_TYPES.map(([id]) => id));
    next.obstacles = next.obstacles || {};
    for (const r of body) {
      const key = r[0];
      if (!OBSTACLE_ATTACKS.some(([k]) => k === key)) return `Unknown attack "${key}".`;
      for (let i = 0; i < cols.length; i++) {
        const verdict = (r[i + 1] || '').toLowerCase();
        if (verdict !== 'defeat' && verdict !== 'none') return `"${r[i + 1]}" is not defeat or none.`;
        const id = cols[i].toLowerCase() === 'all' ? '*' : cols[i];
        if (id !== '*' && !obstacleIds.has(id)) return `Unknown obstacle column "${cols[i]}".`;
        next.obstacles[id] = { ...(next.obstacles[id] || {}), [key]: verdict };
      }
    }
    commit('INTERACTION_RULES_SET', next);
    return `Imported obstacle sheet (${body.length} attacks).`;
  }
  if (h[0] === 'attack' && h[1] === 'all') {
    const cols = head.slice(1);
    next.enemies = next.enemies || {};
    for (const r of body) {
      const key = r[0];
      if (!ENEMY_ATTACKS.some(([k]) => k === key)) return `Unknown attack "${key}".`;
      for (let i = 0; i < cols.length; i++) {
        const verdict = (r[i + 1] || '').toLowerCase();
        if (!VERDICTS.includes(verdict)) return `"${r[i + 1]}" is not defeat, daze or none.`;
        const id = cols[i].toLowerCase() === 'all' ? '*' : cols[i];
        if (id !== '*' && !enemyIds.has(id)) return `Unknown enemy column "${cols[i]}".`;
        next.enemies[id] = { ...(next.enemies[id] || {}), [key]: verdict };
      }
    }
    commit('INTERACTION_RULES_SET', next);
    return `Imported enemy sheet (${body.length} attacks).`;
  }
  if (h[0] === 'attack' && h.includes('bump')) {
    next.blocks = next.blocks || {};
    for (const r of body) {
      const key = r[0];
      if (!BLOCK_ATTACKS.some(([k]) => k === key)) return `Unknown attack "${key}".`;
      next.blocks[key] = { bump: truthy(r[1]), break: truthy(r[2]) };
    }
    commit('INTERACTION_RULES_SET', next);
    return `Imported block sheet (${body.length} attacks).`;
  }
  if (h[0] === 'group') {
    const cols = h.slice(1);
    const stateKeys = DAMAGE_COLS.map(([col]) => col);
    const rowKeys = new Set(DAMAGE_ROWS.map(([row]) => row));
    for (const r of body) {
      const row = (r[0] || '').toLowerCase();
      if (!rowKeys.has(row)) return `Unknown group "${r[0]}".`;
      for (let i = 0; i < cols.length; i++) {
        if (!stateKeys.includes(cols[i])) return `Unknown column "${head[i + 1]}".`;
        const v = (r[i + 1] || '').toLowerCase();
        if (v !== 'hurt' && v !== 'safe') return `"${r[i + 1]}" is not hurt or safe.`;
        setIn(next, 'damage', row, cols[i], v, DEFAULT_DAMAGE[row][cols[i]]);
      }
    }
    commit('INTERACTION_RULES_SET', next);
    return `Imported player damage (${body.length} groups).`;
  }
  if (h[0] === 'category' && (h[1] === 'carries' || h[1] === 'bounces')) {
    const isConveyor = h[1] === 'carries';
    const keys = new Set((isConveyor ? CONVEYOR_ROWS : MOVER_ROWS).map(([k]) => k));
    for (const r of body) {
      const key = (r[0] || '').toLowerCase();
      if (!keys.has(key)) return `Unknown category "${r[0]}".`;
      if (isConveyor) setIn(next, 'conveyor', key, null, truthy(r[1]), DEFAULT_CONVEYOR[key]);
      else setIn(next, 'spring', key, null, truthy(r[1]), DEFAULT_SPRING[key] === true);
    }
    commit('INTERACTION_RULES_SET', next);
    return `Imported ${isConveyor ? 'conveyor' : 'spring'} sheet (${body.length} rows).`;
  }
  if (h[0] === 'kind') {
    next.contents = next.contents || {};
    next.drops = next.drops || {};
    for (const r of body) {
      const [kind, id, item, side] = r;
      if (kind === 'block') {
        if (item && !isBlockContent(item)) return `"${item}" is not a block content.`;
        applyItemChoice(next.contents, 'contents', id, item || NONE_VALUE);
        const s = (side || 'auto').toLowerCase();
        if (!SIDES.some(([k]) => k === s)) return `"${side}" is not a valid side.`;
        setIn(next, 'sides', id, null, s, 'auto');
      } else if (kind === 'enemy') {
        if (item && !isDropItem(item)) return `"${item}" is not a drop item.`;
        applyItemChoice(next.drops, 'drops', id, item || NONE_VALUE);
      } else return `Unknown kind "${kind}".`;
    }
    commit('INTERACTION_RULES_SET', next);
    return `Imported ${body.length} item rows.`;
  }
  return 'Unrecognized CSV header. Export a sheet to see the format.';
}

const cellStyle = 'padding:6px 8px; border-bottom:1px solid var(--border);';
const headStyle = 'padding:6px 8px; text-align:center; font-size:11px; color:var(--text-dim); text-transform:uppercase; border-bottom:1px solid var(--border);';
const leftHead = headStyle.replace('text-align:center', 'text-align:left');
const center = cellStyle + 'text-align:center;';

export function InteractionSheets() {
  const [sheet, setSheet] = useState('enemies');
  const [obstacle, setObstacle] = useState('*');
  const [enemy, setEnemy] = useState('*');
  const fileRef = useRef(null);
  const [, setThumbTick] = useState(0);
  useEffect(() => events.on('thumbs-changed', () => setThumbTick(n => n + 1)), []);

  const setEnemyVerdict = (subtype, key, verdict) => {
    const enemies = { ...(rules().enemies || {}) };
    enemies[subtype] = { ...(enemies[subtype] || {}), [key]: verdict };
    setRules({ enemies });
  };
  const setObstacleVerdict = (subtype, key, verdict) => {
    const obstacles = { ...(rules().obstacles || {}) };
    obstacles[subtype] = { ...(obstacles[subtype] || {}), [key]: verdict };
    setRules({ obstacles });
  };
  const setBlockFlag = (key, field, value) => {
    const blocks = { ...(rules().blocks || {}) };
    blocks[key] = { ...blockRule(key), [field]: value };
    setRules({ blocks });
  };
  const setItem = (kind, id, choice) => {
    const field = kind === 'block' ? 'contents' : 'drops';
    const map = { ...(rules()[field] || {}) };
    applyItemChoice(map, field, id, choice);
    setRules({ [field]: map });
  };

  const exportCsv = () => {
    downloadText(`interactions-${sheet}.csv`, sheetCsv(sheet));
    setStatus('Exported CSV.');
  };
  const importCsv = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const message = applyCsv(await file.text());
    setStatus(message);
  };

  const verdicts = enemyVerdicts(enemy);
  const obstacleTable = obstacleVerdicts(obstacle);
  const btn = (id) => `padding:4px 10px; border-radius:6px; border:1px solid var(--border); background:${sheet === id ? 'var(--accent)' : 'var(--surface3)'}; color:${sheet === id ? '#fff' : 'inherit'}; font-size:12px; cursor:pointer;`;

  return html`
    <div style="background:var(--surface2); border:1px solid var(--border); border-radius:8px; padding:16px; grid-column:1 / -1;">
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
        <h3 style="margin-right:auto; font-size:11px; text-transform:uppercase; color:var(--text-dim);">Interaction Sheets</h3>
        ${SHEETS.map(([id, label]) => html`<button style=${btn(id)} onClick=${() => setSheet(id)}>${label}</button>`)}
        <button class="small-btn" onClick=${exportCsv}>Export CSV</button>
        <button class="small-btn" onClick=${() => fileRef.current?.click()}>Import CSV</button>
        <input ref=${fileRef} type="file" accept=".csv,text/csv" style="display:none" onChange=${importCsv} />
      </div>

      ${sheet === 'enemies' && html`
        <div style="display:flex; align-items:center; gap:8px; margin-bottom:10px; font-size:12px;">
          <span>Enemy</span>
          <select value=${enemy} onChange=${e => setEnemy(e.target.value)}>
            <option value="*">All enemies</option>
            ${ENEMIES.map(([id, label]) => html`<option value=${id}>${label}</option>`)}
          </select>
        </div>
        <table style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead><tr><th style=${leftHead}>Attack</th><th style=${headStyle}>Defeat</th><th style=${headStyle}>Daze</th></tr></thead>
          <tbody>
            ${ENEMY_ATTACKS.map(([key, label]) => html`
              <tr>
                <td style=${cellStyle}>${label}</td>
                <td style=${center}><input type="checkbox" checked=${verdicts[key] === 'defeat'} onChange=${e => setEnemyVerdict(enemy, key, e.target.checked ? 'defeat' : 'none')} /></td>
                <td style=${center}><input type="checkbox" checked=${verdicts[key] === 'daze'} onChange=${e => setEnemyVerdict(enemy, key, e.target.checked ? 'daze' : 'none')} /></td>
              </tr>`)}
          </tbody>
        </table>
      `}

      ${sheet === 'obstacles' && html`
        <div style="display:flex; align-items:center; gap:8px; margin-bottom:10px; font-size:12px;">
          <span>Obstacle</span>
          <select value=${obstacle} onChange=${e => setObstacle(e.target.value)}>
            <option value="*">All obstacles</option>
            ${OBSTACLE_TYPES.map(([id, label]) => html`<option value=${id}>${label}</option>`)}
          </select>
        </div>
        <table style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead><tr><th style=${leftHead}>Attack</th><th style=${headStyle}>Destroys it</th></tr></thead>
          <tbody>
            ${OBSTACLE_ATTACKS.map(([key, label]) => html`
              <tr>
                <td style=${cellStyle}>${label}</td>
                <td style=${center}><input type="checkbox" checked=${obstacleTable[key] === 'defeat'} onChange=${e => setObstacleVerdict(obstacle, key, e.target.checked ? 'defeat' : 'none')} /></td>
              </tr>`)}
          </tbody>
        </table>
      `}

      ${sheet === 'blocks' && html`
        <table style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead><tr><th style=${leftHead}>Attack on block</th><th style=${headStyle}>Bump</th><th style=${headStyle}>Break</th></tr></thead>
          <tbody>
            ${BLOCK_ATTACKS.map(([key, label]) => {
              const r = blockRule(key);
              return html`
                <tr>
                  <td style=${cellStyle}>${label}</td>
                  <td style=${center}><input type="checkbox" checked=${!!r.bump} onChange=${e => setBlockFlag(key, 'bump', e.target.checked)} /></td>
                  <td style=${center}><input type="checkbox" checked=${!!r.break} onChange=${e => setBlockFlag(key, 'break', e.target.checked)} /></td>
                </tr>`;
            })}
          </tbody>
        </table>
      `}

      ${sheet === 'damage' && html`
        <table style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead><tr><th style=${leftHead}>Hits the player</th>${DAMAGE_COLS.map(([, label]) => html`<th style=${headStyle}>${label}</th>`)}</tr></thead>
          <tbody>
            ${DAMAGE_ROWS.map(([row, label]) => html`
              <tr>
                <td style=${cellStyle}>${label}</td>
                ${DAMAGE_COLS.map(([col]) => {
                  const hurt = cellValue('damage', row, col, DEFAULT_DAMAGE[row][col]) === 'hurt';
                  return html`<td style=${center}><input type="checkbox" checked=${hurt} onChange=${e => writeCell('damage', row, col, e.target.checked ? 'hurt' : 'safe', DEFAULT_DAMAGE[row][col])} /></td>`;
                })}
              </tr>`)}
          </tbody>
        </table>
      `}

      ${sheet === 'conveyor' && html`
        <table style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead><tr><th style=${leftHead}>Moved by conveyors</th><th style=${headStyle}>Carries</th></tr></thead>
          <tbody>
            ${CONVEYOR_ROWS.map(([key, label]) => html`
              <tr>
                <td style=${cellStyle}>${label}</td>
                <td style=${center}><input type="checkbox" checked=${cellValue('conveyor', key, null, DEFAULT_CONVEYOR[key])} onChange=${e => writeCell('conveyor', key, null, e.target.checked, DEFAULT_CONVEYOR[key])} /></td>
              </tr>`)}
          </tbody>
        </table>
      `}

      ${sheet === 'spring' && html`
        <table style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead><tr><th style=${leftHead}>Launched by springs</th><th style=${headStyle}>Bounces</th></tr></thead>
          <tbody>
            ${MOVER_ROWS.map(([key, label]) => html`
              <tr>
                <td style=${cellStyle}>${label}</td>
                <td style=${center}><input type="checkbox" checked=${cellValue('spring', key, null, DEFAULT_SPRING[key] === true)} onChange=${e => writeCell('spring', key, null, e.target.checked, DEFAULT_SPRING[key] === true)} /></td>
              </tr>`)}
          </tbody>
        </table>
      `}

      ${sheet === 'items' && html`
        <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(340px,1fr)); gap:16px;">
          <div>
            <div style="font-size:11px; color:var(--text-dim); text-transform:uppercase; margin-bottom:6px;">Block contents (default)</div>
            <table style="width:100%; border-collapse:collapse; font-size:12px;">
              <thead><tr><th style=${leftHead}>Block</th><th style=${leftHead}>Contents</th><th style=${leftHead}>Sides</th></tr></thead>
              <tbody>
                ${ITEM_BLOCK_ROWS.map(({ key, label, subtype, tile }) => html`
                  <tr>
                    <td style=${cellStyle}>
                      <div style="display:flex; align-items:center; gap:8px;">
                        ${tile && tileThumbUrl(tile) && html`<img src=${tileThumbUrl(tile)} alt="" style="width:24px; height:24px; image-rendering:pixelated;" />`}
                        <span>${label}</span>
                      </div>
                    </td>
                    <td style=${cellStyle}>
                      <select value=${rules().contents?.[key] || ''} onChange=${e => setItem('block', key, e.target.value)}>
                        <option value="">${builtInContentsLabel(key)}</option>
                        <option value=${NONE_VALUE}>(Nothing)</option>
                        ${CONTENT_GROUPS.map(group => html`<optgroup label=${group.label}>${group.options.map(([item, itemLabel]) => html`<option value=${item}>${itemLabel}</option>`)}</optgroup>`)}
                      </select>
                    </td>
                    <td style=${cellStyle}>
                      <select aria-label=${`${label} output side`} value=${cellValue('sides', key, null, 'auto')} onChange=${e => writeCell('sides', key, null, e.target.value, 'auto')}>
                        ${SIDES.map(([side, sideLabel]) => html`<option value=${side}>${sideLabel}</option>`)}
                      </select>
                    </td>
                  </tr>`)}
              </tbody>
            </table>
          </div>
          <div>
            <div style="font-size:11px; color:var(--text-dim); text-transform:uppercase; margin-bottom:6px;">Enemy drops (default)</div>
            <table style="width:100%; border-collapse:collapse; font-size:12px;">
              <tbody>
                ${ENEMIES.map(([id, label]) => html`
                  <tr>
                    <td style=${cellStyle}>${label}</td>
                    <td style=${cellStyle}>
                      <select value=${rules().drops?.[id] || ''} onChange=${e => setItem('enemy', id, e.target.value)}>
                        <option value="">${"Default: " + (contentLabel(DEFAULT_DROPS[id]) || "Nothing")}</option>
                        <option value=${NONE_VALUE}>(Nothing)</option>
                        ${ITEMS.map(([item, itemLabel]) => html`<option value=${item}>${itemLabel}</option>`)}
                      </select>
                    </td>
                  </tr>`)}
              </tbody>
            </table>
          </div>
        </div>
      `}
    </div>
  `;
}
