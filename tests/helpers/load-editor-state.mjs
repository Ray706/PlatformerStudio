// PR60.1: the one Node loader for suites that run the real editor/state.js. It registers the
// module stubs the editor needs (fast-json-patch, the MIDI parser and, for the asset loader, the
// YAML parser) and installs a localStorage shim. A suite names only the stub behaviour it depends
// on. Stubs are process-wide, so a suite process uses one set: a later call that asks for a
// different set fails instead of silently keeping the first one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// One shared map backs localStorage, so a suite can seed or inspect it directly.
export const storage = new Map();
globalThis.localStorage = {
  getItem: key => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
};

const JSON_PATCH = {
  // Default: a commit that reaches the generic patch path throws, so the suite proves it never does.
  throw: "export function compare(){ throw new Error('JSON patch path not expected in this test'); } export function applyPatch(){ throw new Error('JSON patch path not expected in this test'); }",
  // compare finds no changes and applyPatch returns the document unchanged.
  noop: 'export function compare(){ return []; } export function applyPatch(doc){ return { newDocument: doc }; }',
  // The real vendored fast-json-patch (tests/vendor/fast-json-patch.js, v3.1.1, MIT).
  vendored: 'const m = globalThis.__realFastJsonPatch; export const compare = m.compare; export const applyPatch = m.applyPatch;',
};

const MIDI = {
  // Default: a suite that never parses MIDI fails loudly if it does.
  throw: 'export class Midi { constructor() { throw new Error("MIDI parser not used by this test"); } }',
  // Accepts the buffer and keeps it.
  buffer: 'export class Midi { constructor(buf) { this.buf = buf; } }',
  // Fails to evaluate while globalThis.__midiFail is set. Each resolve gets a unique URL, so a retry evaluates the module again.
  controlled: 'if (globalThis.__midiFail) throw new Error("MIDI stub offline"); export class Midi { constructor(buf) { this.buf = buf; } }',
};

// JSON is valid YAML, so the asset loader's fixtures can be written as JSON.
const YAML = 'export function parse(text) { return JSON.parse(text); }';

let installed = null;

// Registers the stubs once per process. Call with no argument to use the defaults, or to accept whatever was registered.
export function installEditorStubs(options) {
  if (options === undefined) {
    if (installed === null) installEditorStubs({});
    return;
  }
  const { jsonPatch = 'throw', midi = 'throw', yaml = false } = options;
  const key = JSON.stringify({ jsonPatch, midi, yaml });
  if (installed !== null) {
    assert.equal(key, installed, 'editor stubs are process-wide; this suite already registered ' + installed);
    return;
  }
  assert.ok(JSON_PATCH[jsonPatch], 'unknown jsonPatch mode ' + jsonPatch);
  assert.ok(MIDI[midi], 'unknown midi mode ' + midi);
  if (jsonPatch === 'vendored') {
    const bundle = readFileSync(path.join(root, 'tests/vendor/fast-json-patch.js'), 'utf8');
    // The vendored dist bundle assigns a global jsonpatch; evaluate it and take that object.
    globalThis.__realFastJsonPatch = new Function(bundle + '\nreturn jsonpatch;')();
    assert.equal(typeof globalThis.__realFastJsonPatch.compare, 'function', 'vendored compare is available');
  }
  const stubs = { 'fast-json-patch': JSON_PATCH[jsonPatch], '@tonejs/midi': MIDI[midi] };
  if (yaml) stubs.yaml = YAML;
  const unique = midi === 'controlled' ? ['@tonejs/midi'] : [];
  register('data:text/javascript,' + encodeURIComponent(
    'const stubs = ' + JSON.stringify(stubs) + ';\n' +
    'const unique = ' + JSON.stringify(unique) + ';\n' +
    'export async function resolve(specifier, context, next) {\n' +
    '  if (Object.hasOwn(stubs, specifier)) {\n' +
    "    const url = 'data:text/javascript,' + encodeURIComponent(stubs[specifier]);\n" +
    "    return { url: unique.includes(specifier) ? url + '#' + Math.random() : url, shortCircuit: true };\n" +
    '  }\n' +
    '  return next(specifier, context);\n' +
    '}\n'
  ));
  installed = key;
}

// Imports a module from the repository after the stubs are registered.
export async function importRepo(relativePath, options) {
  installEditorStubs(options);
  return import(pathToFileURL(path.join(root, relativePath)).href);
}
