// @ts-check

// Simple event bus with high/low frequency channel separation (R31.2)
/** @type {Record<string, any[]>} */
const listeners = {};

// High-frequency events that should be throttled
const HIGH_FREQ_EVENTS = new Set(['mouse-move', 'cursor-move', 'tick']);
const THROTTLE_MS = 16; // ~60fps cap

/** @type {Record<string, any>} */
const _throttleTimers = {};

export const events = {
  /**
   * @param {string} name
   * @param {(data?: any) => void} fn
   */
  on(name, fn) {
    (listeners[name] = listeners[name] || []).push(fn);
    return () => { listeners[name] = listeners[name].filter(f => f !== fn); };
  },
  /**
   * @param {string} name
   * @param {any} [data]
   */
  emit(name, data) {
    const fns = listeners[name];
    if (!fns || fns.length === 0) return;
    
    // R31.2: Throttle high-frequency events to reduce Preact re-render overhead
    if (HIGH_FREQ_EVENTS.has(name)) {
      if (_throttleTimers[name]) return;
      _throttleTimers[name] = setTimeout(() => { _throttleTimers[name] = null; }, THROTTLE_MS);
    }
    
    for (let i = 0; i < fns.length; i++) fns[i](data);
  },
  /**
   * R31.2: Emit without throttling (for critical events that must not be dropped)
   */
  /**
   * @param {string} name
   * @param {any} [data]
   */
  emitImmediate(name, data) {
    const fns = listeners[name];
    if (!fns) return;
    for (let i = 0; i < fns.length; i++) fns[i](data);
  }
};
