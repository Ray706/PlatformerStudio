import { html } from '../utils/vdom.js';

// A number box for values that must stay above zero. Typing is free (so "0.5"
// can be entered one key at a time). A finite, positive value is committed
// when focus leaves the box; anything else puts the box back to the current value.
/** @type {(args: { value: number, step?: number | 'any', allowZero?: boolean, onCommit: (next: number) => void }) => any} */
export const commitOnBlurNumber = ({ value, step = 'any', allowZero = false, onCommit }) => html`
  <input type="number" step=${step} value=${value} onBlur=${e => {
    const next = parseFloat(e.target.value);
    if (Number.isFinite(next) && (allowZero ? next >= 0 : next > 0)) { if (next !== value) onCommit(next); }
    else e.target.value = String(value);
  }} />`;
