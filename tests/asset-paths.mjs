// Source-text contract (PR60.2): Shipped data contract: palette, licence and upload references in the manifests and templates, checked as text.
import assert from 'node:assert/strict';
import { readFile, access, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(path.join(root, relative), 'utf8');
const compile = async (relative, names, dependencies = {}) => {
  const source = (await read(relative)).replace(/^import .*;[ \t]*$/gm, '').replace(/^export\s+/gm, '');
  return new Function(...Object.keys(dependencies), source + '\nreturn {' + names.join(',') + '};')(...Object.values(dependencies));
};
const assertProjectFile = async relative => {
  assert(!relative.startsWith('uploads/'), 'bundled dependency must not live in uploads: ' + relative);
  await access(path.join(root, relative));
};

const { LOSPEC_PALETTES, OTHER_PALETTES, parseJascPalette } = await compile(
  'editor/lospec-palettes.js', ['LOSPEC_PALETTES', 'OTHER_PALETTES', 'parseJascPalette']);
const palettes = [...LOSPEC_PALETTES, ...OTHER_PALETTES];
const sw = await read('sw.js');
for (const palette of palettes) {
  await assertProjectFile(palette.file);
  assert(parseJascPalette(await read(palette.file), palette.name).length > 0);
  assert(sw.includes("'./" + palette.file + "'"), 'palette missing from precache: ' + palette.file);
}
const music = await compile('utils/music-library.js', ['getPrepackagedMusic', 'getMusicLicenseDocuments']);
const sfx = await compile('utils/sfx-library.js', ['getPrepackagedSfx', 'ensurePrepackagedSfx'], { PREPACKAGED_MUSIC: music.getPrepackagedMusic() });
const entries = [...music.getPrepackagedMusic(), ...sfx.getPrepackagedSfx()];
const licenses = music.getMusicLicenseDocuments(entries);
for (const entry of entries) await assertProjectFile(entry.assetPath);
for (const license of licenses.keys()) await assertProjectFile(license);
for (const license of licenses.keys()) {
  if (license.startsWith('assets/licenses/')) assert(sw.includes("'./" + license + "'"));
}
// Old upload URLs are recognized only as migration input, never fetched.
const original = sfx.getPrepackagedSfx()[0];
const legacyPath = 'uploads/' + original.assetPath.split('/').pop();
const legacyState = { sounds: [{ ...original, assetPath: legacyPath, sampleData: legacyPath }] };
sfx.ensurePrepackagedSfx(legacyState, (type, sounds) => { legacyState.sounds = sounds; });
assert.equal(legacyState.sounds[0].assetPath, original.assetPath);
assert.equal(legacyState.sounds[0].sampleData, original.sampleData);

for (const directory of ['tests/fixtures/projects', 'tests/fixtures/recordings']) {
  for (const filename of await readdir(path.join(root, directory))) {
    const relative = directory + '/' + filename;
    const text = await read(relative);
    JSON.parse(text);
    assert(!text.includes('uploads/'), 'fixture has an unmigrated upload reference: ' + relative);
  }
}
for (const directory of ['editor', 'utils', 'export']) {
  for (const filename of await readdir(path.join(root, directory))) {
    if (!filename.endsWith('.js')) continue;
    const relative = directory + '/' + filename;
    const source = await read(relative);
    // Compatibility matching in sfx-library.js is deliberately retained.
    const active = relative === 'utils/sfx-library.js'
      ? source.replaceAll('uploads/' + '$' + '{', 'legacy/' + '$' + '{') : source;
    assert(!/["']uploads\//.test(active), 'active module has an upload dependency: ' + relative);
  }
}
console.log('Asset paths passed: ' + palettes.length + ' palettes, ' + licenses.size + ' license documents, bundled audio, fixtures and legacy SFX migration.');
