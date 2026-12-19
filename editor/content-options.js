// editor/content-options.js — the options a content entity (door, enemy, switch obstacle, lever)
// takes when it is placed by a block. Uses the same fields and prop keys as the entity's own panel.
import { html } from '../utils/vdom.js';
import { CONTENT_FIELDS, contentKey } from './block-contents.js';
import { commitOnBlurNumber } from './commit-on-blur-number.js';

const ENEMY_PATTERNS = ['walk', 'patrol', 'jump', 'fly', 'static', 'track'];
const COLORS = ['blue', 'green', 'red', 'yellow'];
const CONDITIONS = ['none', 'all_enemies', 'all_items', 'custom'];
const POSITIONS = ['left', 'middle', 'right'];

const select = (value, choices, onChange) => html`
  <select value=${value} onChange=${e => onChange(e.target.value)}>
    ${choices.map(([v, l]) => html`<option value=${v}>${l}</option>`)}
  </select>`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const plain = (list) => list.map(v => [v, cap(v)]);

// Each field: label, and a render(options, set, levels) that returns the control.
const FIELDS = {
  hp: { label: 'HP', render: (o, set) => html`<input type="number" min="1" value=${o.hp ?? 1} onInput=${e => set({ hp: parseInt(e.target.value) || 1 })} />` },
  speed: { label: 'Speed', render: (o, set) => commitOnBlurNumber({ value: o.speed ?? 2, step: 0.5, onCommit: v => set({ speed: v }) }) },
  pattern: { label: 'Pattern', render: (o, set) => select(o.pattern ?? 'walk', plain(ENEMY_PATTERNS), v => set({ pattern: v })) },
  warp: { label: 'Warp To', render: (o, set, levels) => select(o.nextMapId ?? '', [['', '(None - End Game)'], ...levels.map(l => [l.id, l.name])], v => set({ nextMapId: v })) },
  condition: { label: 'Condition', render: (o, set) => select(o.condition ?? 'none', plain(CONDITIONS), v => set({ condition: v })) },
  keyColor: { label: 'Key Color', render: (o, set) => select(o.keyColor ?? 'blue', plain(COLORS), v => set({ keyColor: v })) },
  color: { label: 'Color', render: (o, set) => select(o.color ?? 'red', plain(['red', 'green', 'blue', 'yellow']), v => set({ color: v })) },
  targetFlag: { label: 'Target Flag', render: (o, set) => html`<input type="text" value=${o.targetFlag || ''} onInput=${e => set({ targetFlag: e.target.value })} />` },
  persistent: { label: 'Persistent', render: (o, set) => html`<input type="checkbox" checked=${!!o.persistent} onChange=${e => set({ persistent: e.target.checked })} />` },
  position: { label: 'Position', render: (o, set) => select(o.position ?? 'middle', plain(POSITIONS), v => set({ position: v })) },
};

// Option fields for one content value, written into the block's props.contentsProps.
export function ContentOptions({ value, options = {}, levels = [], onChange }) {
  const fields = CONTENT_FIELDS[contentKey(value || '')] || [];
  if (!fields.length) return null;
  const set = (patch) => onChange({ ...options, ...patch });
  return html`
    <div class="content-options" style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
      ${fields.map(key => html`
        <label style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;">
          <span>${FIELDS[key].label}</span>
          ${FIELDS[key].render(options, set, levels)}
        </label>`)}
    </div>`;
}
