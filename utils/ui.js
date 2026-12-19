import { events } from './events.js';

/** @param {any} content */
export function showModal(content) {
  events.emit('ui-show-modal', content);
}
export function hideModal() {
  events.emit('ui-hide-modal');
}
/** @param {string} msg */
export function setStatus(msg) {
  events.emit('ui-set-status', msg);
}
/**
 * @param {string} tag
 * @param {Record<string, any>} [attrs]
 * @param {...any} children
 */
export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of children) {
    if (typeof c === 'string') e.appendChild(document.createTextNode(c));
    else if (c) e.appendChild(c);
  }
  return e;
}