// PR32.13: the editor's dialogs go through utils/dialogs.js. This suite checks
// the Promise results against a small DOM stub, and that no bare alert/confirm/prompt
// call is left in the shipped source. Run: node tests/native-dialogs.mjs
// Source-text contract (PR60.2): static lint: no source may call the blocking native dialogs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Minimal element stub: enough for openDialog (append, addEventListener, showModal).
class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.listeners = {};
    this.value = '';
    this.returnValue = '';
    this.isConnected = true;
    this.textContent = '';
  }
  append(...nodes) { this.children.push(...nodes); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type) { (this.listeners[type] || []).forEach(fn => fn({ type })); }
  showModal() { this.open = true; }
  focus() { this.focused = true; }
  remove() { this.isConnected = false; }
  setAttribute() {}
}
const created = [];
globalThis.document = {
  activeElement: null,
  head: { append() {} },
  body: { append() {} },
  createElement(tag) { const el = new FakeElement(tag); created.push(el); return el; }
};

function find(node, predicate) {
  if (predicate(node)) return node;
  for (const child of node.children) {
    const hit = find(child, predicate);
    if (hit) return hit;
  }
  return null;
}
const lastDialog = () => created.filter(el => el.tagName === 'dialog').at(-1);
const button = (dialog, value) => find(dialog, el => el.tagName === 'button' && el.value === value);

const dialogs = await import(pathToFileURL(path.join(root, 'utils/dialogs.js')).href);

// askConfirm: OK resolves true, Cancel resolves false, Escape (empty returnValue) resolves false.
{
  const pending = dialogs.askConfirm('Delete?', { okLabel: 'Delete', danger: true });
  const dialog = lastDialog();
  assert.equal(dialog.open, true, 'dialog should open modally');
  assert.ok(button(dialog, 'ok'), 'an OK button should exist');
  dialog.returnValue = 'ok';
  dialog.dispatch('close');
  assert.equal(await pending, true);
  assert.equal(dialog.isConnected, false, 'dialog should be removed after closing');
}
{
  const pending = dialogs.askConfirm('Delete?');
  const dialog = lastDialog();
  dialog.returnValue = 'cancel';
  dialog.dispatch('close');
  assert.equal(await pending, false);
}
{
  const pending = dialogs.askConfirm('Delete?');
  const dialog = lastDialog();
  dialog.returnValue = '';
  dialog.dispatch('close');
  assert.equal(await pending, false, 'Escape should cancel');
}

// askText: OK returns the edited text; Cancel returns null; the default value is prefilled.
{
  const pending = dialogs.askText('Rename:', 'Level 1');
  const dialog = lastDialog();
  const field = find(dialog, el => el.tagName === 'input');
  assert.equal(field.value, 'Level 1', 'default value should be prefilled');
  field.value = 'Cave';
  dialog.returnValue = 'ok';
  dialog.dispatch('close');
  assert.equal(await pending, 'Cave');
}
{
  const pending = dialogs.askText('Rename:', 'Level 1');
  const dialog = lastDialog();
  dialog.returnValue = 'cancel';
  dialog.dispatch('close');
  assert.equal(await pending, null, 'cancel should resolve null, not an empty string');
}

// showAlert: one OK button, and it resolves once dismissed.
{
  const pending = dialogs.showAlert('Could not export.');
  const dialog = lastDialog();
  assert.equal(button(dialog, 'cancel'), null, 'alerts have no Cancel button');
  dialog.returnValue = 'ok';
  dialog.dispatch('close');
  assert.equal(await pending, undefined);
}

// Source guard: no bare alert/confirm/prompt left in shipped code.
const bare = /(^|[^A-Za-z0-9_.$])(alert|confirm|prompt)\(/;
const offenders = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'tests' || entry.name === 'vendor') continue; // vendored third-party code is not ours
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(js|jsx)$/.test(entry.name)) {
      fs.readFileSync(full, 'utf8').split('\n').forEach((line, i) => {
        if (bare.test(line) && !/^\s*(\/\/|\*)/.test(line)) offenders.push(`${path.relative(root, full)}:${i + 1}`);
      });
    }
  }
}
walk(root);
assert.deepEqual(offenders, [], 'bare alert/confirm/prompt calls found');
console.log('native-dialogs tests passed.');
