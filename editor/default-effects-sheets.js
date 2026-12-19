// editor/default-effects-sheets.js — Project-wide defaults for sound effects and
// Visual FX. A default sound is the sound whose assignedTo is the action. Default
// Visual FX live under state.entityFxDefaults.__project__ and are the last fallback
// after subtype and type defaults (see getFxId in export/exporter.js).
import { state, commit } from './state.js';
import { html } from '../utils/vdom.js';

export const PROJECT_SOUND_DEFAULTS = [
  ['block_hit', 'Block Hit'],
  ['block_smash', 'Block Smash'],
  ['enemy_hit', 'Attack Lands on Enemy'],
  ['player_hurt', 'Player Hurt'],
  ['collect_coin', 'Collectible Collected'],
];

export const PROJECT_FX_DEFAULTS = [
  ['collect', 'Collectible Collected'],
  ['hit', 'Enemy Hit'],
  ['kill', 'Enemy Defeated'],
  ['hurt', 'Player Hurt'],
  ['break', 'Block Smash'],
  ['stomp', 'Stomp'],
  ['walk', 'Walk Dust'],
  ['land', 'Landing'],
];

const SECTION_STYLE = 'background:var(--surface2); border:1px solid var(--border); border-radius:8px; padding:16px;';
const HEADING_STYLE = 'margin-bottom:12px; font-size:11px; text-transform:uppercase; color:var(--text-dim);';
const ROW_STYLE = 'display:grid; grid-template-columns:minmax(120px,max-content) 1fr; gap:8px; align-items:center; font-size:12px; margin-bottom:6px;';

function DefaultSoundsSheet() {
  const sounds = state.sounds || [];
  const setDefault = (action, soundId) => {
    commit('SOUND_UPDATE', sounds.map(s => {
      if (s.id === soundId) return { ...s, assignedTo: action };
      if (s.assignedTo === action) return { ...s, assignedTo: '' };
      return s;
    }));
  };
  return html`
    <div style="${SECTION_STYLE}">
      <h3 style="${HEADING_STYLE}">Default Sounds</h3>
      ${PROJECT_SOUND_DEFAULTS.map(([action, label]) => {
        const current = sounds.find(s => s.assignedTo === action)?.id || '';
        return html`<div style="${ROW_STYLE}">
          <span>${label}</span>
          <select value=${current} onChange=${e => setDefault(action, e.target.value)}>
            <option value="">None</option>
            ${sounds.map(s => html`<option value=${s.id}>${s.name || s.id}</option>`)}
          </select>
        </div>`;
      })}
    </div>
  `;
}

function DefaultVisualFxSheet() {
  const project = state.entityFxDefaults?.__project__ || {};
  const choices = Object.entries(state.fxAnimations || {})
    .filter(([, animation]) => Array.isArray(animation.frames) && animation.frames.length)
    .sort(([a], [b]) => a.localeCompare(b));
  const setDefault = (event, animationId) => {
    const nextProject = { ...project };
    if (animationId) nextProject[event] = animationId;
    else delete nextProject[event];
    commit('ENTITY_FX_DEFAULTS_UPDATE', { ...state.entityFxDefaults, __project__: nextProject });
  };
  return html`
    <div style="${SECTION_STYLE}">
      <h3 style="${HEADING_STYLE}">Default Visual FX</h3>
      ${PROJECT_FX_DEFAULTS.map(([event, label]) => html`<div style="${ROW_STYLE}">
        <span>${label}</span>
        <select value=${project[event] || ''} onChange=${e => setDefault(event, e.target.value)}>
          <option value="">None</option>
          ${choices.map(([id]) => html`<option value=${id}>${id}</option>`)}
        </select>
      </div>`)}
    </div>
  `;
}

export function DefaultEffectsSheets() {
  return html`
    <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); gap:12px;">
      <${DefaultSoundsSheet} />
      <${DefaultVisualFxSheet} />
    </div>
  `;
}
