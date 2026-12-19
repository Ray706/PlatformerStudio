// Source-text contract (PR60.2): static lint over the sources, plus the exporter sandbox attribute, which sits inside a generator template.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { RECORDING_COMMANDS, sendRecordingCommand, isRecordingStateMessage } from '../export/preview-protocol.js';

const messages = [];
const frame = { postMessage: (...args) => messages.push(args) };
assert.deepEqual(RECORDING_COMMANDS, ['record-start', 'record-stop', 'record-play']);
for (const command of RECORDING_COMMANDS) sendRecordingCommand(frame, command, ['recording']);
assert.deepEqual(messages.map(([message]) => message.data), [null, null, ['recording']]);
assert(messages.every(([, origin]) => origin === '*'));
assert.throws(() => sendRecordingCommand(frame, 'execute-code'), /Unknown preview command/);
assert.equal(sendRecordingCommand(null, 'record-stop'), false);
const event = { source: frame, origin: 'null', data: { type: 'record-state' } };
assert.equal(isRecordingStateMessage(event, frame, 'https://editor.example'), true);
assert.equal(isRecordingStateMessage({ ...event, source: {} }, frame, 'https://editor.example'), false);
assert.equal(isRecordingStateMessage({ ...event, origin: 'https://other.example' }, frame, 'https://editor.example'), false);
assert.equal(isRecordingStateMessage({ ...event, data: { type: 'execute-code' } }, frame, ''), false);

// Compile the actual generated runtime in an isolated Node VM. The fixture
// script must not run merely because the runtime or project data is loaded.
const source = ['engine-input', 'engine-director', 'engine-overworld', 'engine-pixel-frog-obstacles', 'engine-enemies', 'engine-collisions', 'engine-stomper', 'engine-interactions', 'engine-player', 'engine-level', 'engine-world-objects', 'engine'].map(name => readFileSync(new URL('../export/templates/' + name + '.js.tpl', import.meta.url), 'utf8')).join('\n')
  .replace(/^import .*;[ \t]*$/gm, '').replace(/^\s*export\s+/gm, '');
const sandbox = { console };
vm.createContext(sandbox);
vm.runInContext(source + '\nglobalThis.RuntimeEngine = Engine;', sandbox);
const runtime = Object.create(sandbox.RuntimeEngine.prototype);
runtime.audio = {};
runtime._compiledScripts = new WeakMap();
const scriptable = { script: 'engine.fixtureRuns = (engine.fixtureRuns || 0) + 1;' };
assert.equal(runtime.fixtureRuns, undefined);
assert.equal(runtime.runCustomScript(scriptable), true);
assert.equal(runtime.fixtureRuns, 1);
assert.equal(runtime.runCustomScript(scriptable), true);
assert.equal(runtime.fixtureRuns, 2);
assert(runtime._compiledScripts.has(scriptable), 'compiled scripts are cached');

// This inventory is deliberately a source guard, not a JavaScript parser.
const root = new URL('../', import.meta.url);
const paths = ['app.js', ...['editor', 'utils', 'export'].flatMap(dir =>
  readdirSync(new URL(dir + '/', root)).filter(file => file.endsWith('.js')).map(file => `${dir}/${file}`))];
for (const file of paths) {
  assert(!/\bnew\s+Function\s*\(|\beval\s*\(/.test(readFileSync(new URL(file, root), 'utf8')), `${file} must not execute project scripts in the editor`);
}
assert.equal((source.match(/new Function\(/g) || []).length, 1, 'new runtime compilation paths require trust review');
const exporter = readFileSync(new URL('../export/exporter.js', import.meta.url), 'utf8');
const sandboxTokens = exporter.match(/sandbox="([^"]+)"/)?.[1].split(/\s+/);
assert(sandboxTokens.includes('allow-scripts'));
assert(!sandboxTokens.includes('allow-same-origin'));
assert.deepEqual([...exporter.matchAll(/sendRecordingMessage\('([^']+)'/g)].map(match => match[1]).sort(), [...RECORDING_COMMANDS].sort());
console.log('preview-trust: message boundary and actual runtime script execution passed');
