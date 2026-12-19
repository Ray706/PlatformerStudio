// Unit tests for sprite-sheet metadata validation (PR29.10).
// Run: node tests/sheet-metadata.mjs
// Source-text contract (PR60.2): checks the shipped spritesheet_mapPack.yaml against MapPackMeta, a data contract.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { readSheetMetadata } = await import(path.join(root, 'utils/sheet-metadata.js'));

// Valid metadata: every entry usable, every frame covered, no issues.
const valid = readSheetMetadata({
  MapPackMeta: [
    { id: 'a.png', name: 'Alpha', category: 'terrain', tags: ['solid'] },
    { id: 'b.png', name: 'Beta', category: 'terrain' },
  ],
}, { tileIds: new Set(['a.png', 'b.png']) });
assert.equal(valid.issues.length, 0, 'valid metadata should produce no issues');
assert.equal(valid.metadata.size, 2);

// Broken metadata is reported, not silently dropped.
const broken = readSheetMetadata({
  MapPackMeta: [
    { id: 'a.png', name: 'Alpha', category: 'terrain', tags: ['x'] },
    { id: 'a.png', name: 'Duplicate', category: 'terrain' },
    { name: 'No id' },
    'not an object',
    { id: 'ghost.png', name: 'Nothing matches', category: 'terrain' },
    { id: 'b.png', name: '   ', category: 42, tags: 'solid' },
  ],
}, { tileIds: new Set(['a.png', 'b.png', 'c.png']) });
const messages = broken.issues.map(issue => issue.message).join('\n');
assert.match(messages, /Duplicate metadata entry for a\.png/);
assert.match(messages, /MapPackMeta\[2\] has no id/);
assert.match(messages, /MapPackMeta\[3\] is not an object/);
assert.match(messages, /ghost\.png does not match any frame/);
assert.match(messages, /Name for b\.png/);
assert.match(messages, /Category for b\.png/);
assert.match(messages, /Tags for b\.png/);
assert.match(messages, /1 frame\(s\) have no metadata entry/);
assert.equal(broken.metadata.get('a.png').name, 'Alpha', 'first duplicate should win');
assert.deepEqual(broken.metadata.get('a.png').tags, ['x']);
assert.equal(broken.metadata.get('b.png').name, undefined, 'blank name should be dropped');
assert.deepEqual(broken.metadata.get('b.png').tags, [], 'non-list tags should be ignored');

// A sheet without metadata is valid and produces no issues.
const none = readSheetMetadata({ sprites: [] }, { tileIds: new Set(['x']) });
assert.equal(none.issues.length, 0);
assert.equal(none.metadata.size, 0);

// A non-list block is an error.
assert.equal(readSheetMetadata({ MapPackMeta: 'oops' }).issues[0].level, 'error');
// Frame sizes must match the 64x64 contract; only mismatches are reported.
const sized = readSheetMetadata({}, {
  frames: [{ id: 'a.png', sw: 64, sh: 64 }, { id: 'b.png', sw: 32, sh: 64 }, { id: 'a.png', sw: 16, sh: 16 }],
});
assert.equal(sized.issues.length, 1, 'only the 32x64 frame is off-contract');
assert.match(sized.issues[0].message, /Frame b\.png is 32x64/);
assert.equal(sized.fatal, false, 'a size mismatch is a warning, not fatal');

// Duplicate display names (case and whitespace insensitive) are reported.
const names = readSheetMetadata({
  MapPackMeta: [
    { id: 'a.png', name: 'Stone Block', category: 'terrain' },
    { id: 'b.png', name: '  stone block ', category: 'terrain' },
  ],
}, { tileIds: new Set(['a.png', 'b.png']) });
assert.match(names.issues.map(i => i.message).join('\n'), /Display name "stone block" is also used by a\.png/);

// Unknown categories are reported only when an allowlist is supplied.
const cats = readSheetMetadata({
  MapPackMeta: [{ id: 'a.png', name: 'A', category: 'furniture' }],
}, { categories: ['terrain', 'decoration'] });
assert.match(cats.issues[0].message, /Unknown category "furniture" for a\.png/);
assert.equal(readSheetMetadata({ MapPackMeta: [{ id: 'a.png', category: 'furniture' }] }).issues.length, 0);

// Dropped entries make the result fatal so callers can stop before rendering.
const fatal = readSheetMetadata({ MapPackMeta: [{ name: 'no id' }] });
assert.equal(fatal.fatal, true);
assert.equal(valid.fatal, false);
console.log('Sheet metadata tests passed.');

// The real bundled sheet's specialized overworld roles are valid, not startup noise.
const {readFileSync}=await import('node:fs');
const {MAP_PACK_CATEGORIES}=await import('../utils/sheet-metadata.js');
const actual=readFileSync(path.join(root,'assets/tiles/spritesheet_mapPack.yaml'),'utf8').split('MapPackMeta:')[1];
const entries=[...actual.matchAll(/- id: ([^\n]+)\n\s+name: ([^\n]+)\n\s+category: ([^\n]+)/g)].map(m=>({id:m[1].trim(),name:m[2].trim(),category:m[3].trim()}));
assert.equal(entries.length,188,'all actual MapPack metadata entries inspected');
assert.equal(readSheetMetadata({MapPackMeta:entries},{categories:MAP_PACK_CATEGORIES}).issues.length,0);
const unknown=readSheetMetadata({MapPackMeta:[{id:'bad',name:'Unknown',category:'not-a-role'}]},{categories:MAP_PACK_CATEGORIES});
assert.equal(unknown.issues.length,1);assert(unknown.issues[0].message.includes('not-a-role'));
console.log('sheet-metadata: all 188 real MapPack entries accepted; genuinely unknown roles still diagnosed');
