// PR33.3: runtime document-root guard. Run: node tests/doc-guard.mjs
import assert from 'node:assert/strict';
import {
  installDocumentGuard, trusted, trustedAsync, isTrustedWrite, devcheckEnabled, reportViolation,
} from '../utils/doc-guard.js';

// Fresh document per case, so no state leaks between checks.
function makeState() {
  return {
    map: { width: 4, layers: [{ name: 'L0', data: new Int32Array(4) }] },
    sprites: [{ id: 'a' }],
    overworld: { nodes: [] },
  };
}
const recorded = () => globalThis.__docViolations ?? [];
const reset = () => { globalThis.__docViolations = []; };
reset();

// 1. Flag off: the guard is a no-op, so an alias write passes silently.
{
  const s = installDocumentGuard(makeState(), ['map'], { enabled: false });
  const m = s.map;
  m.width = 1;
  assert.equal(s.map.width, 1);
  assert.equal(recorded().length, 0, 'disabled guard must not record');
}

// 2. Flag on: an alias write outside a trusted scope throws and is recorded.
{
  reset();
  const s = installDocumentGuard(makeState(), ['map']);
  const m = s.map;
  assert.throws(() => { m.width = 1; }, /state\.map\.width written outside commit\(\)/);
  assert.equal(s.map.width, 4, 'blocked write must not land');
  assert.equal(recorded().length, 1);
}

// 3. Trusted scope: the same alias write is allowed inside trusted().
{
  reset();
  const s = installDocumentGuard(makeState(), ['map']);
  trusted(() => { s.map.width = 9; });
  assert.equal(s.map.width, 9);
  assert.equal(recorded().length, 0);
  assert.equal(isTrustedWrite(), false, 'scope must close after trusted() returns');
}

// 4. Trusted scope closes even when the body throws.
{
  reset();
  assert.throws(() => trusted(() => { throw new Error('boom'); }), /boom/);
  assert.equal(isTrustedWrite(), false);
}

// 5. Reassigning a root outside trust throws; inside trust it is stored and re-guarded.
{
  reset();
  const s = installDocumentGuard(makeState(), ['map']);
  assert.throws(() => { s.map = { width: 2 }; }, /state\.map reassigned outside commit\(\)/);
  trusted(() => { s.map = { width: 2, layers: [] }; });
  assert.equal(s.map.width, 2);
  assert.throws(() => { s.map.height = 3; }, /written outside commit/, 'new value stays guarded');
}

// 6. Array roots: push and delete outside trust are reported.
{
  reset();
  const s = installDocumentGuard(makeState(), ['sprites']);
  assert.throws(() => s.sprites.push({ id: 'b' }), /state\.sprites/);
  assert.throws(() => { delete s.sprites[0]; }, /deleted outside commit/);
  assert.equal(recorded().length, 2);
}

// 7. Typed arrays are exempt (a Proxy would break their internal slots).
{
  reset();
  const s = installDocumentGuard(makeState(), ['map']);
  s.map.layers[0].data[1] = 7;          // nested: documented as static-scan only
  assert.equal(s.map.layers[0].data[1], 7);
  const typed = installDocumentGuard({ data: new Int32Array(2) }, ['data']);
  typed.data[0] = 5;                    // typed array root is not wrapped
  assert.equal(typed.data[0], 5);
  assert.equal(recorded().length, 0);
}

// 8. Async trusted scope stays open across await and closes on settle.
{
  reset();
  const s = installDocumentGuard(makeState(), ['map']);
  await trustedAsync(async () => {
    await new Promise(resolve => setTimeout(resolve, 5));
    s.map.width = 11;
  });
  assert.equal(s.map.width, 11);
  assert.equal(isTrustedWrite(), false, 'async scope must close after settle');
  await assert.rejects(trustedAsync(async () => { throw new Error('async boom'); }), /async boom/);
  assert.equal(isTrustedWrite(), false, 'async scope must close after rejection');
}

// 9. A legacy window flag cannot bypass lexical trust.
{
  assert.equal(isTrustedWrite({ __IMMUTABLE_OVERRIDE: true }), false, 'legacy globals cannot authorize writes');
  assert.equal(isTrustedWrite({}), false);
}

// 10. The devcheck query flag toggles the guard.
{
  assert.equal(devcheckEnabled({ search: '?devcheck' }), true);
  assert.equal(devcheckEnabled({ search: '?foo=1&devcheck' }), true);
  assert.equal(devcheckEnabled({ search: '?devcheckx=1' }), false);
  assert.equal(devcheckEnabled({ search: '' }), false);
  assert.equal(devcheckEnabled(undefined), false);
}

// 11. Violations are capped and carry the message.
{
  reset();
  for (let i = 0; i < 120; i++) { try { reportViolation('n' + i); } catch {} }
  assert.equal(recorded().length, 100);
  assert.equal(recorded().at(-1).message, 'n119');
}

// 12. Installing twice is idempotent: the stored value is not wrapped again, and one
// blocked write is reported once.
{
  reset();
  const s = makeState();
  installDocumentGuard(s, ['map']);
  const once = s.map;
  installDocumentGuard(s, ['map']);
  assert.equal(s.map, once, 'second install must keep the same guarded value');
  assert.throws(() => { s.map.width = 1; }, /written outside commit/);
  assert.equal(recorded().length, 1, 'a single write must be reported once');
}

// Regression: a guarded root is a Proxy, which structuredClone and IndexedDB reject.
// Save paths must unguard() it first (editor/state.js serializeMapData sounds field).
{
  const { unguard } = await import('../utils/doc-guard.js');
  const s = makeState();
  installDocumentGuard(s, ['sounds', 'map'], { enabled: true, report: () => {} });
  assert.throws(() => structuredClone(s.map), /could not be cloned/, 'the guarded proxy itself is not cloneable');
  const raw = unguard(s.map);
  assert.ok(structuredClone(raw), 'unguard() must return a cloneable object');
  assert.equal(unguard(raw), raw, 'unguard() on a raw object returns it unchanged');
}

// PR35.10: an unrelated alias write during an await is rejected, while a write inside a
// synchronous trusted() window taken after the await is accepted.
{
  reset();
  const s = installDocumentGuard(makeState(), ['map']);
  const alias = s.map;
  await assert.rejects(async () => {
    await Promise.resolve();
    alias.width = 42;
  }, /written outside commit/, 'alias write while another path awaits must be rejected');
  assert.equal(s.map.width, 4, 'rejected alias write must not land');
  await new Promise(resolve => setTimeout(resolve, 1));
  trusted(() => { s.map.width = 6; });
  assert.equal(s.map.width, 6);
  assert.equal(isTrustedWrite(), false, 'no trust leaks past a synchronous scope');
}

// PR35.10: a rejected async scope and a cancelled (never-settled-by-caller) scope restore guard state.
{
  reset();
  const s = installDocumentGuard(makeState(), ['map']);
  await assert.rejects(trustedAsync(async () => { await Promise.resolve(); throw new Error('load failed'); }), /load failed/);
  assert.equal(isTrustedWrite(), false, 'trust must be released after a rejected load');
  assert.throws(() => { s.map.width = 1; }, /written outside commit/, 'guard is back in force after rejection');
}

console.log('doc-guard: OK (15 cases)');
