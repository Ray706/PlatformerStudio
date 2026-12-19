// @ts-check

/**
 * utils/storage.js
 * Lightweight async wrapper for IndexedDB to handle large project assets.
 */

const DB_NAME = 'PlatformerStudioDB';
const DB_VERSION = 1;
const STORE_NAME = 'projects';
// PR35.3: a verified previous record is copied to a last-good slot at most this often.
const LAST_GOOD_INTERVAL_MS = 5 * 60 * 1000;
/** @typedef {{ id: any, data: any, resolve: (value?: any) => void, reject: (reason?: any) => void }} QueuedSave */

// PR35.3: a record whose checksum does not match its data. Thrown instead of
// returning the data, so a damaged project never becomes the live project silently.
// Records the storage layer keeps for itself; never listed as projects.
const INTERNAL_RECORD_PREFIXES = ['_pending_', '_lastgood_', '_damaged_'];
function isInternalRecordId(/** @type {any} */ id) {
  return INTERNAL_RECORD_PREFIXES.some(prefix => String(id).startsWith(prefix));
}

export class ProjectIntegrityError extends Error {
  constructor(/** @type {any} */ projectId) {
    super(`Saved project "${projectId}" failed its integrity check.`);
    this.name = 'ProjectIntegrityError';
    this.code = 'INTEGRITY_MISMATCH';
    this.projectId = projectId;
  }
}

export { readJSON, writeJSON, readText, writeText, removeStored } from './local-storage.js';

export const storage = {
  /** @type {IDBDatabase | null} */
  db: null,
  /** @type {Promise<IDBDatabase> | null} */
  _opening: null,
  /** @type {QueuedSave[]} */
  _queue: [],
  _processing: false,

  /** @returns {Promise<IDBDatabase>} */
  async init() {
    if (this.db) return this.db;
    if (this._opening) return this._opening;
    this._opening = /** @type {Promise<IDBDatabase>} */ (new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (e) => {
        const db = /** @type {IDBOpenDBRequest} */ (e.target).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = (e) => {
        const db = /** @type {IDBOpenDBRequest} */ (e.target).result;
        this.db = db;
        db.onversionchange = () => {
          this.db?.close();
          this.db = null;
        };
        resolve(db);
      };
      request.onerror = (e) => reject(/** @type {IDBRequest} */ (e.target).error);
    })).finally(() => { this._opening = null; });
    return this._opening;
  },

  /**
   * R28.1: Transaction Queue \u2014 prevents concurrent IndexedDB writes during rapid autosave.
   * Wraps saveProject to push operations to a sequential queue.
   */
  async saveProject(/** @type {any} */ id, /** @type {any} */ data) {
    return new Promise((resolve, reject) => {
      // Capture the caller's value now; later edits must not alter a queued save.
      const snapshot = structuredClone(data);
      this._queue.push({ id, data: snapshot, resolve, reject });
      if (!this._processing) {
        this._drainQueue();
      }
    });
  },

  async _drainQueue() {
    if (this._processing || this._queue.length === 0) return;
    this._processing = true;
    while (this._queue.length > 0) {
      const { id, data, resolve, reject } = /** @type {QueuedSave} */ (this._queue.shift());
      try {
        await this._saveProjectNow(id, data);
        resolve();
      } catch (err) {
        reject(err);
      }
    }
    this._processing = false;
  },

  /**
   * Atomic Save with Write-Ahead Verification (Task R16.2 / R20.1)
   * Upgraded to SHA-256 for professional grade integrity.
   */
  async _saveProjectNow(/** @type {any} */ id, /** @type {any} */ data) {
    const db = await this.init();
    const pendingId = `_pending_${id}`;
    
    const checksum = await this._calculateChecksum(data);

    // 1. Write to temporary "pending" slot
    await /** @type {Promise<void>} */ (new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.put({
        id: pendingId,
        data: data,
        updatedAt: Date.now(),
        checksum
      });
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('Pending save aborted.'));
      tx.onerror = () => reject(tx.error || request.error);
      request.onerror = () => reject(request.error);
    }));

    // 2. Verify temporary write
    const pending = await this.loadRaw(pendingId).catch(err => {
      throw new Error(`Failed to verify pending save: ${err.message}`);
    });

    if (!pending || pending.checksum !== checksum || await this._calculateChecksum(pending.data) !== checksum) {
      throw new Error("Save verification failed: SHA-256 integrity mismatch in pending slot. Storage may be full or restricted.");
    }

    // 3. Atomic swap: commit the new record, keep the previous one as a backup,
    // and remove pending. All in one transaction, so an abort keeps every slot as it was.
    const backups = await this._backupsBeforeSwap(id);
    return /** @type {Promise<void>} */ (new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const backup of backups) store.put(backup);
      store.put({
        id: id,
        data: data,
        updatedAt: Date.now(),
        checksum
      });
      store.delete(pendingId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Project save aborted.'));
    }));
  },

  /**
   * PR35.3: records to write alongside the swap, so the previous project is not lost.
   * - An intact previous record refreshes the last-good slot (at most every LAST_GOOD_INTERVAL_MS).
   * - A damaged previous record is set aside once in the damaged slot, and the
   *   last-good slot is left alone, so the newest good copy is kept.
   */
  async _backupsBeforeSwap(/** @type {any} */ id) {
    const previous = await this.loadRaw(id).catch(() => null);
    if (!previous) return [];
    const lastGoodId = `_lastgood_${id}`;
    const damagedId = `_damaged_${id}`;
    const intact = await this._recordIsIntact(previous);
    if (!intact) {
      const damaged = await this.loadRaw(damagedId).catch(() => null);
      return damaged ? [] : [{ ...previous, id: damagedId, setAsideAt: Date.now() }];
    }
    const lastGood = await this.loadRaw(lastGoodId).catch(() => null);
    const due = !lastGood || Date.now() - (lastGood.updatedAt || 0) >= LAST_GOOD_INTERVAL_MS;
    return due ? [{ ...previous, id: lastGoodId }] : [];
  },

  async _recordIsIntact(/** @type {any} */ record) {
    if (!record?.checksum) return true; // saves from before checksums existed
    const fallbackVersion = record.checksum.startsWith('fnv1a:') ? 1
      : record.checksum.startsWith('fnv1a2:') ? 2 : null;
    return (await this._calculateChecksum(record.data, { fallbackVersion })) === record.checksum;
  },

  async loadRaw(/** @type {any} */ id) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      tx.onabort = () => reject(tx.error || new Error('Project read aborted.'));
    });
  },

  /**
   * R81: Robust Binary Checksumming
   *
   * Computes SHA-256 over both the JSON structure AND any embedded binary Blob data.
   * R20.1: Cryptographic SHA-256 integrity hash
   *
   * FIX (2026-07-20): Fall back to a non-crypto hash when crypto.subtle
   * is unavailable. crypto.subtle requires a SECURE CONTEXT (HTTPS,
   * localhost, or file://). When the editor is served over plain HTTP
   * (common on shared hosting, intranet servers, and preview deployments),
   * crypto.subtle is undefined and the original code threw:
   *   "Cannot read properties of undefined (reading 'digest')"
   * This caused autosave to fail silently, which prevented the workspace
   * restore dialog from ever appearing on subsequent sessions.
   */
  async _calculateChecksum(/** @type {any} */ obj, { fallbackVersion = /** @type {number | null} */ (null) } = {}) {
    // Collect all Blob references for binary hashing
    /** @type {Blob[]} */
    const blobs = [];
    const str = JSON.stringify(obj, (k, v) => {
      if (v instanceof Blob) {
        blobs.push(v);
        return `blob:${blobs.length - 1}:${v.size}`;
      }
      if (v instanceof Int32Array || v instanceof Uint8Array) {
        blobs.push(new Blob([/** @type {any} */ (v)]));
        return `bin:${blobs.length - 1}:${v.length}`;
      }
      if (v instanceof ArrayBuffer) {
        blobs.push(new Blob([/** @type {any} */ (v)]));
        return `abuf:${blobs.length - 1}:${v.byteLength}`;
      }
      return v;
    });

    // Use SHA-256 when available (secure context), else use a fast
    // non-cryptographic hash (FNV-1a). The hash is only used for
    // write-ahead verification \u2014 it doesn't need to be cryptographically
    // secure, just consistent within a single session.
    if (fallbackVersion === null && typeof crypto !== 'undefined' && crypto.subtle && crypto.subtle.digest) {
      try {
        const msgUint8 = new TextEncoder().encode(str);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
        const hashArray = Array.from(new Uint8Array(hashBuffer));

        // Combine JSON hash with binary blob hashes for full data integrity
        if (blobs.length > 0) {
          const blobHashes = await Promise.all(blobs.map(async (blob) => {
            const buf = await blob.arrayBuffer();
            const hbuf = await crypto.subtle.digest('SHA-256', buf);
            return Array.from(new Uint8Array(hbuf)).map(b => b.toString(16).padStart(2, '0')).join('');
          }));
          // Concatenate all hashes and re-hash for a single combined checksum
          const combined = hashArray.map(b => b.toString(16).padStart(2, '0')).join('') + blobHashes.join('');
          const combinedBuf = new TextEncoder().encode(combined);
          const finalHash = await crypto.subtle.digest('SHA-256', combinedBuf);
          return Array.from(new Uint8Array(finalHash)).map(b => b.toString(16).padStart(2, '0')).join('');
        }

        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      } catch (e) {
        console.warn('[storage] SHA-256 failed, falling back to FNV-1a:', /** @type {Error} */ (e).message);
      }
    }
    // Version 1 hashed binary sizes only. Keep its reader for older saves;
    // every new fallback save uses version 2 and hashes actual binary bytes.
    const hashText = fallbackVersion === 1 ? str + blobs.map(blob => `|blob:${blob.size}`).join('') : str;
    let hash = 0x811c9dc5;
    for (let i = 0; i < hashText.length; i++) {
      hash ^= hashText.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    // Hash bytes too: equal-length audio/images can have different contents.
    for (const blob of fallbackVersion === 1 ? [] : blobs) {
      for (const byte of new Uint8Array(await blob.arrayBuffer())) {
        hash ^= byte;
        hash = Math.imul(hash, 0x01000193);
      }
    }
    return (fallbackVersion === 1 ? 'fnv1a:' : 'fnv1a2:') + (hash >>> 0).toString(16).padStart(8, '0');
  },

  async loadProject(id = 'default_project') {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.get(id);
      request.onsuccess = async () => {
        try {
          const result = request.result;
          if (!result) return resolve(null);

          // R20.1 / PR35.3: a mismatch is an error the caller must handle, not a warning.
          if (!(await this._recordIsIntact(result))) {
            return reject(new ProjectIntegrityError(id));
          }
          resolve(result.data);
        } catch (error) {
          reject(error);
        }
      };
      request.onerror = () => reject(request.error);
      tx.onabort = () => reject(tx.error || new Error('Project read aborted.'));
    });
  },

  /**
   * PR35.3: load with an explicit outcome the UI can act on.
   *   { status: 'ok', data }        intact record
   *   { status: 'missing' }         no record
   *   { status: 'recovered', data } record damaged; the last-good copy is returned for the user to decide
   *   { status: 'damaged' }         record damaged and no intact copy exists
   * A damaged record is never returned as live data. It is kept in the damaged slot.
   */
  async loadProjectRecovering(id = 'default_project') {
    const db = await this.init();
    const record = await this.loadRaw(id);
    if (!record) return { status: 'missing' };
    if (await this._recordIsIntact(record)) return { status: 'ok', data: record.data };
    console.error(`[Integrity] Checksum mismatch for project ${id}. Keeping the damaged record aside.`);
    const damagedId = `_damaged_${id}`;
    const damaged = await this.loadRaw(damagedId).catch(() => null);
    if (!damaged) {
      await /** @type {Promise<void>} */ (new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put({ ...record, id: damagedId, setAsideAt: Date.now() });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Setting the damaged record aside was aborted.'));
      }));
    }
    const lastGood = await this.loadRaw(`_lastgood_${id}`).catch(() => null);
    if (lastGood && await this._recordIsIntact(lastGood)) return { status: 'recovered', data: lastGood.data };
    return { status: 'damaged' };
  },

  async listProjects() {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.getAllKeys();
      request.onsuccess = () => resolve(request.result.filter((/** @type {any} */ id) => !isInternalRecordId(id)));
      request.onerror = () => reject(request.error);
    });
  },

  async deleteProject(/** @type {any} */ id) {
    const db = await this.init();
    return /** @type {Promise<void>} */ (new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.delete(id);
      // PR35.3: the project's backup records go with it.
      store.delete(`_lastgood_${id}`);
      store.delete(`_damaged_${id}`);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('Project deletion aborted.'));
      request.onerror = () => reject(request.error);
    }));
  }
};
