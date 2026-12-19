/**
 * Three-way merge for collaborative project snapshots (OW27.18).
 *
 * base  = the last snapshot both peers agreed on (last published or applied).
 * local = this editor's current snapshot.
 * remote = the incoming room snapshot.
 *
 * Every leaf is merged on its own: a field, a tile cell, or an id-keyed item
 * (node, connection, entity, sprite, layer) changed on only one side takes that
 * side's value. Edits to different leaves combine, so two collaborators working
 * on different tiles or nodes both keep their work. A leaf changed differently on
 * both sides is a conflict: the local value is kept and the path is reported, so
 * nothing is overwritten silently.
 *
 * Pure: no DOM, no state, no I/O. Tested in Node by tests/project-merge.mjs.
 */

const MAX_REPORTED_CONFLICTS = 50;

function isPlainObject(/** @type {any} */ value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && !ArrayBuffer.isView(value);
}

function isListLike(/** @type {any} */ value) {
  return Array.isArray(value) || ArrayBuffer.isView(value);
}

function isIdItemList(/** @type {any} */ value) {
  return Array.isArray(value) && value.every(item => isPlainObject(item) && typeof item.id === 'string');
}

export function deepEqual(/** @type {any} */ a, /** @type {any} */ b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (isListLike(a) || isListLike(b)) {
    const x = /** @type {any} */ (a), y = /** @type {any} */ (b);
    if (!isListLike(a) || !isListLike(b) || x.length !== y.length) return false;
    for (let i = 0; i < x.length; i++) if (!deepEqual(x[i], y[i])) return false;
    return true;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key) || !deepEqual(/** @type {any} */ (a)[key], /** @type {any} */ (b)[key])) return false;
  }
  return true;
}

/**
 * Merge three snapshots. Returns { merged, conflicts, conflictCount }.
 * conflicts lists up to 50 paths; conflictCount is the total.
 */
export function mergeSnapshots(/** @type {any} */ base, /** @type {any} */ local, /** @type {any} */ remote) {
  const ctx = { conflicts: [], conflictCount: 0 };
  const merged = mergeValue(base, local, remote, '', ctx);
  return { merged, conflicts: ctx.conflicts, conflictCount: ctx.conflictCount };
}

function recordConflict(/** @type {any} */ ctx, /** @type {any} */ path) {
  ctx.conflictCount++;
  if (ctx.conflicts.length < MAX_REPORTED_CONFLICTS) ctx.conflicts.push(path || '(root)');
}

/** @returns {any} */
function mergeValue(/** @type {any} */ base, /** @type {any} */ local, /** @type {any} */ remote, /** @type {any} */ path, /** @type {any} */ ctx) {
  if (deepEqual(local, remote)) return local;
  if (deepEqual(local, base)) return remote;   // only the remote side changed
  if (deepEqual(remote, base)) return local;   // only the local side changed

  if (isPlainObject(local) && isPlainObject(remote) && (base === undefined || isPlainObject(base))) {
    return mergeObject(base || {}, local, remote, path, ctx);
  }
  if (isListLike(local) && isListLike(remote) && (base === undefined || isListLike(base))) {
    if (isIdItemList(local) && isIdItemList(remote) && (base === undefined || isIdItemList(base))) {
      return mergeCollection(base || [], local, remote, path, ctx);
    }
    if (sameLength(base, local, remote)) return mergeElements(base, local, remote, path, ctx);
  }
  // Different kinds, deleted on one side, or a size change on both sides.
  recordConflict(ctx, path);
  return local;
}

/**
 * @param {any} base
 * @param {any} local
 * @param {any} remote
 */
function sameLength(base, local, remote) {
  return local.length === remote.length && (base === undefined || base.length === local.length);
}

/** @returns {any} */
function mergeObject(/** @type {any} */ base, /** @type {any} */ local, /** @type {any} */ remote, /** @type {any} */ path, /** @type {any} */ ctx) {
  /** @type {Record<string, any>} */
  const out = {};
  const keys = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)]);
  for (const key of keys) {
    const value = mergeValue(base[key], local[key], remote[key], path ? path + '.' + key : key, ctx);
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** @returns {any} */
function mergeElements(/** @type {any} */ base, /** @type {any} */ local0, /** @type {any} */ remote, /** @type {any} */ path, /** @type {any} */ ctx) {
  const local = /** @type {any} */ (local0);
  // Read the length through the `any` view: ArrayBuffer.isView narrows `local` to a type with no `length`.
  const length = local.length;
  /** @type {any} */
  const out = ArrayBuffer.isView(local) ? new (/** @type {any} */ (local.constructor))(length) : new Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = mergeValue(base?.[i], local[i], remote[i], path + '[' + i + ']', ctx);
  }
  return out;
}

/** @returns {any} */
function mergeCollection(/** @type {any} */ base, /** @type {any} */ local, /** @type {any} */ remote, /** @type {any} */ path, /** @type {any} */ ctx) {
  const byId = (/** @type {any} */ list) => new Map(list.map((/** @type {any} */ item) => [item.id, item]));
  const baseById = byId(base);
  const localById = byId(local);
  const remoteById = byId(remote);
  const out = [];
  // Local order first, so existing items keep their positions.
  for (const item of local) {
    const value = mergeValue(baseById.get(item.id), item, remoteById.get(item.id), path + '[' + item.id + ']', ctx);
    if (value !== undefined) out.push(value);
  }
  // Items only the remote side added, in remote order.
  for (const item of remote) {
    if (localById.has(item.id)) continue;
    const value = mergeValue(baseById.get(item.id), undefined, item, path + '[' + item.id + ']', ctx);
    if (value !== undefined) out.push(value);
  }
  return out;
}
