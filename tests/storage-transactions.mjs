import assert from 'node:assert/strict';
import { storage } from '../utils/storage.js';

// Model request success separately from transaction completion/abort. This
// catches the original early-resolution bug without pretending to be a real IDB.
function database({ abortWrite = 0, tamper = false } = {}) {
  const records = new Map();
  let writes = 0;
  return {
    records,
    transaction(_store, mode) {
      const tx = { error: null };
      const changes = [];
      const requests = [];
      const writeIndex = mode === 'readwrite' ? ++writes : 0;
      tx.objectStore = () => ({
        put(value) {
          const request = {};
          changes.push(() => records.set(value.id, structuredClone(value)));
          requests.push(request);
          return request;
        },
        delete(id) { changes.push(() => records.delete(id)); return {}; },
        get(id) {
          const request = {};
          requests.push(request);
          request.read = () => {
            request.result = structuredClone(records.get(id));
            if (tamper && String(id).startsWith('_pending_')) request.result.data.value = 'corrupted';
          };
          return request;
        }
      });
      queueMicrotask(() => {
        for (const request of requests) { request.read?.(); request.onsuccess?.(); }
        if (writeIndex && writeIndex === abortWrite) {
          tx.error = new Error('simulated transaction abort after request success');
          tx.onabort?.();
        } else {
          changes.forEach(change => change());
          tx.oncomplete?.();
        }
      });
      return tx;
    }
  };
}
const originalInit = storage.init;
try {
  for (const abortWrite of [1, 2]) {
    const db = database({ abortWrite });
    storage.init = async () => db;
    await assert.rejects(storage._saveProjectNow('project', { value: 'original' }), /abort/);
    assert.equal(db.records.has('project'), false, 'aborted writes must not be reported as successful');
  }
  const corrupt = database({ tamper: true });
  storage.init = async () => corrupt;
  await assert.rejects(storage._saveProjectNow('project', { value: 'original' }), /integrity mismatch/);
  assert.equal(corrupt.records.has('project'), false, 'pending data is rehashed before final promotion');
  const good = database();
  storage.init = async () => good;
  await storage._saveProjectNow('project', { value: 'original' });
  assert.deepEqual(good.records.get('project').data, { value: 'original' });
  assert.equal(good.records.has('_pending_project'), false);
  const legacy = { value: 1, bytes: new Uint8Array([7, 9]) };
  const checksum = await storage._calculateChecksum(legacy, { fallbackVersion: 1 });
  assert(checksum.startsWith('fnv1a:'));
  good.records.set('legacy', { data: legacy, checksum });
  assert.deepEqual(await storage.loadProject('legacy'), legacy, 'old fallback checksums remain readable');
} finally {
  storage.init = originalInit;
}
console.log('storage-transactions: request/transaction ordering, aborts, read-back integrity, and legacy fallback passed');
