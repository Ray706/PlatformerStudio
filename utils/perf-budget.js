// utils/perf-budget.js — named timing samples for expensive authoring processes (PR31.10).
// Pure: no DOM access. Samples live in a bounded ring per process name so a long
// session cannot grow memory. Read them with getTimingSummary() from the console,
// or via window.__platformerTimings.

import { exposeDevHook } from './dev-flags.js';

const MAX_SAMPLES = 20;
const BUDGETS_MS = {
  'serialize-map': 250,
  'export-zip': 4000,
  'overworld-redraw': 16,
};
const samples = new Map();

/**
 * @param {string} name
 * @param {number} ms
 */
export function recordTiming(name, ms) {
  let list = samples.get(name);
  if (!list) { list = []; samples.set(name, list); }
  list.push(ms);
  if (list.length > MAX_SAMPLES) list.shift();
  return ms;
}

/** Times an async process; the sample is recorded even when fn throws or is cancelled. */
/**
 * @param {string} name
 * @param {() => any} fn
 */
export async function measureAsync(name, fn) {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    recordTiming(name, performance.now() - start);
  }
}

/**
 * @param {string} name
 * @param {() => any} fn
 */
export function measureSync(name, fn) {
  const start = performance.now();
  try {
    return fn();
  } finally {
    recordTiming(name, performance.now() - start);
  }
}

/** @returns {Record<string, { count: number, lastMs: number, maxMs: number, budgetMs: number | null, overBudget: boolean }>} */
export function getTimingSummary() {
  /** @type {Record<string, any>} */
  const summary = {};
  /** @type {Record<string, number>} */
  const budgets = BUDGETS_MS;
  for (const [name, list] of samples) {
    const last = list[list.length - 1];
    summary[name] = {
      count: list.length,
      lastMs: Math.round(last * 10) / 10,
      maxMs: Math.round(Math.max(...list) * 10) / 10,
      budgetMs: budgets[name] ?? null,
      overBudget: budgets[name] != null && last > budgets[name],
    };
  }
  return summary;
}

export function clearTimings() {
  samples.clear();
}

exposeDevHook('timings', getTimingSummary);
