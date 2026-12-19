// PR35.3: project records are verified on read, damaged records are set aside
// rather than becoming live data, a last-good copy survives a damaged save, and
// an aborted swap leaves every slot as it was. Uses a fake IndexedDB model
// (real IndexedDB evidence is still needed for closure).
// Run: node tests/integrity-recovery.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { storage, ProjectIntegrityError } = await import(pathToFileURL(path.join(root, 'utils/storage.js')).href);

function database({ abortWriteAt = 0 } = {}) {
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
        put(value) { changes.push(() => records.set(value.id, structuredClone(value))); return {}; },
        delete(id) { changes.push(() => records.delete(id)); return {}; },
        get(id) {
          const request = {};
          requests.push({ request, read: () => { request.result = structuredClone(records.get(id)); } });
          return request;
        },
        getAllKeys() {
          const request = {};
          requests.push({ request, read: () => { request.result = [...records.keys()]; } });
          return request;
        }
      });
      queueMicrotask(() => {
        for (const { read } of requests) read();
        for (const { request } of requests) request.onsuccess?.();
        if (writeIndex && writeIndex === abortWriteAt) {
          tx.error = new Error('simulated abort');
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
const use = db => { storage.init = async () => db; storage.db = null; };
const sameJSON = (a, b) => assert.deepEqual(a, b);

try {
  // 1. Round trip and last-good refresh on the second save.
  let db = database();
  use(db);
  await storage._saveProjectNow('p', { v: 1 });
  await storage._saveProjectNow('p', { v: 2 });
  sameJSON(db.records.get('p').data, { v: 2 });
  assert.equal(db.records.get('_lastgood_p')?.data.v, 1, 'previous intact record kept as last-good');
  await storage._saveProjectNow('p', { v: 3 });
  assert.equal(db.records.get('_lastgood_p').data.v, 1, 'last-good is not refreshed again within the interval');

  // 2. Equal-length corruption is refused by loadProject, not returned.
  db.records.get('p').data.v = 9; // same JSON shape, different value, stale checksum
  await assert.rejects(storage.loadProject('p'), err => err instanceof ProjectIntegrityError && err.code === 'INTEGRITY_MISMATCH');

  // 3. The recovering loader keeps the damaged record aside and offers the last-good copy.
  const recovered = await storage.loadProjectRecovering('p');
  assert.equal(recovered.status, 'recovered');
  assert.equal(recovered.data.v, 1, 'the last-good copy is offered, not the damaged one');
  assert.equal(db.records.get('_damaged_p').data.v, 9, 'damaged record preserved');
  assert.equal(db.records.get('p').data.v, 9, 'damaged live record is not overwritten by a read');

  // 4. A save over a damaged record sets it aside once and keeps the last-good copy.
  await storage._saveProjectNow('p', { v: 4 });
  sameJSON(db.records.get('p').data, { v: 4 });
  assert.equal(db.records.get('_damaged_p').data.v, 9, 'first damaged copy is not replaced');
  assert.equal(db.records.get('_lastgood_p').data.v, 1, 'last-good survives a damaged save');

  // 5. Damaged with no intact copy: reported as damaged, nothing returned as live data.
  const lone = database();
  use(lone);
  await storage._saveProjectNow('q', { v: 1 });
  lone.records.get('q').data.v = 2;
  assert.deepEqual(await storage.loadProjectRecovering('q'), { status: 'damaged' });
  assert.equal(lone.records.has('_damaged_q'), true);
  assert.deepEqual(await storage.loadProjectRecovering('missing'), { status: 'missing' });

  // 6. An aborted swap leaves the committed record and backup slots unchanged.
  const committed = database();
  use(committed);
  await storage._saveProjectNow('a', { v: 1 });
  await storage._saveProjectNow('a', { v: 2 });
  const failing = database({ abortWriteAt: 2 }); // write 1 is the pending slot, write 2 is the swap
  failing.records.set('a', structuredClone(committed.records.get('a')));
  failing.records.set('_lastgood_a', structuredClone(committed.records.get('_lastgood_a')));
  use(failing);
  await assert.rejects(storage._saveProjectNow('a', { v: 3 }), /abort/);
  sameJSON(failing.records.get('a').data, { v: 2 }, 'aborted swap keeps the committed record');
  assert.equal(failing.records.get('_lastgood_a').data.v, 1, 'aborted swap keeps the last-good record');
  assert.equal(failing.records.get('_pending_a').data.v, 3, 'pending slot still holds the attempt for recovery');

  // 7. Internal records are not listed as projects; deleting a project removes its backups.
  const listing = database();
  use(listing);
  await storage._saveProjectNow('one', { v: 1 });
  await storage._saveProjectNow('one', { v: 2 });
  listing.records.set('_damaged_one', { id: '_damaged_one', data: {} });
  assert.deepEqual((await storage.listProjects()).sort(), ['one']);
  await storage.deleteProject('one');
  assert.equal(listing.records.has('_lastgood_one'), false);
  assert.equal(listing.records.has('_damaged_one'), false);
} finally {
  storage.init = originalInit;
}
console.log('integrity-recovery: verified reads, damaged-record set-aside, last-good retention, aborted swaps, listing and deletion passed');
