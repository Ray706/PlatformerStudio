// PR35.4 / F-41: a sound name survives save and load after its library entry is deleted, and
// assignments that cannot be played are found (unknown id, sampler without data, failed sample file).
// Loads the real editor/state.js (same JSON-patch library stub as project-import-rollback.mjs).
// Run: node tests/missing-sounds.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Real JSON-patch library (vendored, via installEditorStubs), so commit() works as it does in the app.
installEditorStubs({ jsonPatch: 'vendored' });

globalThis.window ??= globalThis;

// Sample probe stub: paths containing "missing" answer 404; everything else answers 200.
const requested = [];
globalThis.fetch = async url => {
  requested.push(String(url));
  return { ok: !String(url).includes('missing'), body: null };
};

const { state, deserializeMap, serializeMap, commit, switchLevel } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const { events } = await import(pathToFileURL(path.join(root, 'utils/events.js')).href);
const { mergeSoundNames, collectSoundUses, findMissingSounds, missingSoundLines } = await import(pathToFileURL(path.join(root, 'utils/missing-audio.js')).href);

const level = (id, name, width, height) => ({
  id, name, width, height, tileSize: 16,
  layers: [{ id: id + '-ground', name: 'Ground', visible: true, type: 'tile', solid: true,
    data: Array.from({ length: height }, () => Array(width).fill(null)) }],
  entities: [], narrativeNodes: []
});
const project = (name, levels, sounds = []) => ({
  version: 1,
  project: { name, levels, activeLevelId: levels[0].id },
  sprites: [], sounds, tileFlags: {}, tileAnimations: {}, entityAnimations: {}, fxAnimations: {}, entityFxDefaults: {}
});
const synth = (id, name) => ({ id, name, wave: 'square', freq: 440, freqEnd: 220, attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.1, duration: 0.3, volume: 1, loop: false });

// 1. Name merge keeps existing names, takes library names, drops values that are not names.
assert.deepEqual(
  mergeSoundNames({ a: 'Old', b: 3, c: '' }, [{ id: 'a', name: 'New' }, { id: 'd', name: 'Dee' }]),
  { a: 'New', d: 'Dee' }
);

// 2. Uses are collected from entity slots and narrative nodes, as the exporter scans them.
const uses = collectSoundUses([{ name: 'L1',
  entities: [{ type: 'enemy', subtype: 'walker', props: { soundId: 'x1', respawnSoundId: 'x2' } }],
  narrativeNodes: [{ name: 'Intro', soundId: 'x3' }] }]);
assert.deepEqual(uses.map(u => u.soundId), ['x1', 'x2', 'x3']);

// 3. Missing detection. 'good' loads, 'bad' 404s, 'bare' is a sampler with no data,
// 'tone' is synthesized, 'spare' is missing but unused, 'gone' is assigned but not in the library.
const sounds = [
  { id: 'good', name: 'Good', wave: 'sampler', sampleData: 'sfx/good.wav' },
  { id: 'bad', name: 'Broken', wave: 'sampler', sampleData: 'sfx/missing.wav' },
  { id: 'bare', name: 'Bare', wave: 'sampler', sampleData: null },
  { id: 'tone', name: 'Tone', wave: 'square' },
  { id: 'spare', name: 'Spare', wave: 'sampler', sampleData: 'sfx/missing-spare.wav' }
];
const scanLevels = [{ name: 'L1', narrativeNodes: [],
  entities: [
    { type: 'enemy', subtype: 'walker', props: { soundId: 'good' } },
    { type: 'enemy', subtype: 'walker', props: { soundId: 'bad' } },
    { type: 'item', subtype: 'coin', props: { soundId: 'bare' } },
    { type: 'item', props: { soundId: 'tone' } },
    { type: 'item', props: { soundId: 'gone' } }
  ] }];
const soundNames = { gone: 'Gone Sound' };
const missing = await findMissingSounds({ levels: scanLevels, sounds, soundNames });
assert.deepEqual(missing.map(m => [m.id, m.reason]), [['bad', 'load-failed'], ['bare', 'no-file'], ['gone', 'unknown']]);
assert.equal(missing[2].name, 'Gone Sound');
assert.ok(!requested.includes('sfx/missing-spare.wav'), 'unused sounds are not probed');
assert.ok(!requested.includes('sfx/good.wav') || requested.filter(u => u === 'sfx/good.wav').length === 1);
const lines = missingSoundLines(missing);
assert.match(lines[0], /"Broken" has a sample file that did not load \(sfx\/missing\.wav\)\. Used in: L1: enemy walker, Sound\./);
assert.equal(lines[2], '"Gone Sound" is assigned but is not in the sound library. Used in: L1: item, Sound.');

// Successes are cached; failures are probed again on the next check.
const before = requested.length;
await findMissingSounds({ levels: scanLevels, sounds, soundNames });
const repeated = requested.slice(before);
assert.ok(!repeated.includes('sfx/good.wav'), 'a loaded sample is not fetched again');
assert.ok(repeated.includes('sfx/missing.wav'), 'a failed sample is probed again');

// 4. Real state: the project-loaded event fires, a deleted sound keeps its name through save and load,
// and the assignment still points at it.
let loaded = 0;
const offLoaded = events.on('project-loaded', () => { loaded++; });
const hit = synth('hit', 'Hit');
const lvl = level('m-1', 'Missing 1', 8, 4);
lvl.entities = [{ id: 'e1', type: 'enemy', subtype: 'walker', x: 32, y: 32, props: { soundId: 'hit' } }];
const lvl2 = level('m-2', 'Missing 2', 6, 3);
await deserializeMap(project('Sounds', [lvl, lvl2], [hit]), { origin: 'test' });
assert.equal(loaded, 1);
assert.equal(state.project.soundNames.hit, 'Hit');

commit('SOUND_UPDATE', []);
assert.equal(state.sounds.length, 0);
assert.equal(state.project.soundNames.hit, 'Hit', 'deleting a sound keeps its name');

const saved = JSON.parse(JSON.stringify(await serializeMap(false)));
assert.equal(saved.project.soundNames.hit, 'Hit', 'the name is saved');
await deserializeMap(saved, { origin: 'test' });
assert.equal(state.project.soundNames.hit, 'Hit', 'the name is loaded');
assert.equal(state.map.entities[0].props.soundId, 'hit', 'the assignment is kept');
const afterLoad = await findMissingSounds({
  levels: state.project.levels.map(l => (l.id === state.map.id ? state.map : l)),
  sounds: state.sounds, soundNames: state.project.soundNames
});
assert.deepEqual(afterLoad.map(m => [m.id, m.name, m.reason]), [['hit', 'Hit', 'unknown']]);

// 5. Switching levels emits level-switched.
let switched = 0;
const offSwitched = events.on('level-switched', () => { switched++; });
switchLevel('m-2');
assert.equal(switched, 1);
offSwitched(); offLoaded();

console.log('Missing sounds test passed.');
