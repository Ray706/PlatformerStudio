/**
 * Bundled background-music library.
 *
 * The audio files live at the project root so they can be previewed without
 * copying their bytes into IndexedDB. Export code turns these paths into
 * assets/music/* and includes the matching license documents.
 */

const LICENSES = {
  stomper: {
    id: 'ansimuz-stomper',
    label: 'Free to use; credit appreciated',
    summary: 'Personal and commercial use is allowed. Credit is not required, but appreciated.',
    attribution: 'Artwork/audio pack by Luis Zuno (@ansimuz).',
    sourcePath: 'assets/licenses/ansimuz/public-license-Stomper-Asset-Files.txt',
    exportPath: 'licenses/music/public-license-Stomper-Asset-Files.txt'
  },
  adventure1: {
    id: 'ansimuz-adventure-pack-1',
    label: 'Free to use; credit appreciated',
    summary: 'Personal and commercial use is allowed. Credit is not required, but appreciated.',
    attribution: 'Artwork/audio pack by Luis Zuno (@ansimuz).',
    sourcePath: 'assets/licenses/ansimuz/public-license-adventure-pack-1-ogg.txt',
    exportPath: 'licenses/music/public-license-adventure-pack-1-ogg.txt'
  },
  adventure2: {
    id: 'ansimuz-adventure-pack-2',
    label: 'Free to use; credit appreciated',
    summary: 'Personal and commercial use is allowed. Credit is not required, but appreciated.',
    attribution: 'Artwork/audio pack by Luis Zuno (@ansimuz).',
    sourcePath: 'assets/licenses/ansimuz/public-license-adventure-pack-2-ogg.txt',
    exportPath: 'licenses/music/public-license-adventure-pack-2-ogg.txt'
  },
  underwater: {
    id: 'ansimuz-underwater-diving',
    label: 'Free to use with credit',
    summary: 'The pack art is public domain. The music may be used in projects as long as appropriate credit is given.',
    attribution: 'Music by Pascal Belisle (thetoadz). Artwork by Luis Zuno (@ansimuz).',
    sourcePath: 'assets/licenses/ansimuz/public-license-underwater-diving-files.txt',
    additionalSourcePaths: ['assets/licenses/ansimuz/music-pascal-public-license.txt'],
    exportPath: 'licenses/music/public-license-underwater-diving-files.txt',
    additionalExportPaths: ['licenses/music/music-pascal-public-license.txt']
  },
  superGrotto: {
    id: 'ansimuz-super-grotto-escape',
    label: 'Free to use; credit appreciated',
    summary: 'Personal and commercial use, modification, and redistribution are allowed. Credit is not required, but appreciated.',
    attribution: 'Artwork/audio pack by Luis Zuno (@ansimuz).',
    sourcePath: 'assets/licenses/ansimuz/public-license-SuperGrottoEscape-Audio-Music-Files.txt',
    exportPath: 'licenses/music/public-license-SuperGrottoEscape-Audio-Music-Files.txt'
  },
  otherPacks: {
    id: 'ansimuz-other-packs',
    label: 'CC0 / CC-BY; see included license',
    summary: 'The included license reference covers the CC0 and CC-BY terms for these Ansimuz packs; follow its attribution terms when required.',
    attribution: 'Asset pack by Luis Zuno (@ansimuz).',
    sourcePath: 'assets/licenses/ansimuz/public-license-other-ansimuz-asset-packs.pdf',
    exportPath: 'licenses/music/public-license-other-ansimuz-asset-packs.pdf'
  }
};

// Every MP3 and Ogg in the project folder is intentionally represented here.
// Keep the source filename unchanged so existing project links remain stable.
//
// The pack names below follow the source-library attribution supplied for this
// project. Some source-pack names are easy to confuse because the audio files
// use generic level names (for example, platformer_level04).
const DEFINITIONS = [
  ['musicbox.mp3', 'Stomper'],
  ['musicbox.ogg', 'Stomper'],

  ['dark-happy-world.ogg', 'Sunny Land Adventure Pack 1 Ogg'],
  ['Going Up.ogg', 'Sunny Land Adventure Pack 1 Ogg'],
  ['chibi-robot-b.ogg', 'Sunny Land Adventure Pack 1 Ogg'],
  ['exploration.ogg', 'Sunny Land Adventure Pack 1 Ogg'],
  ['hurry_up_and_run.ogg', 'Sunny Land Adventure Pack 1 Ogg'],
  ['happywalking.ogg', 'Sunny Land Adventure Pack 1 Ogg', 'happywalking-adventure-pack-1'],
  ['arcade.ogg', 'Sunny Land Adventure Pack 1 Ogg'],
  ['fantasy Dragon.ogg', 'Sunny Land Adventure Pack 1 Ogg'],

  ['summer nights.ogg', 'Sunny Land Adventure Pack 2 Ogg'],
  ['up_and_right.ogg', 'Sunny Land Adventure Pack 2 Ogg'],
  ['Hurt_and_heart.ogg', 'Sunny Land Adventure Pack 2 Ogg'],
  ['Maniac.ogg', 'Sunny Land Adventure Pack 2 Ogg'],
  ['joyful.ogg', 'Sunny Land Adventure Pack 2 Ogg'],
  ['world wanderer.ogg', 'Sunny Land Adventure Pack 2 Ogg'],
  ['megabot.ogg', 'Sunny Land Adventure Pack 2 Ogg'],
  ['magic cliffs.ogg', 'Sunny Land Adventure Pack 2 Ogg'],
  ['synthwave-palms.ogg', 'Sunny Land Adventure Pack 2 Ogg'],

  ['watery_cave.mp3', 'Underwater Diving'],
  ['watery_cave_loop.ogg', 'Underwater Diving'],

  ['enchanted_forest.mp3', 'Sunny Land Forest'],
  ['enchanted_forest_loop.ogg', 'Sunny Land Forest'],
  ['happywalking.ogg', 'Sunny Land Forest', 'happywalking-sunny-land-forest'],

  ['platformer_level03.mp3', 'Sunny Land'],
  ['platformer_level03_loop.ogg', 'Sunny Land'],
  ['walkyandtalky.ogg', 'Sunny Land'],

  ['ancient_path.mp3', 'Tiny RPG Forest'],
  ['ancient_path.ogg', 'Tiny RPG Forest'],

  ['platformer_level04.mp3', 'Warped'],
  ['platformer_level04_loop.ogg', 'Warped'],

  ['SuperGrottoEscape.ogg', 'Super Grotto Escape']
];

function slugify(/** @type {any} */ value) {
  return value
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function licenseForPack(/** @type {any} */ pack) {
  if (pack === 'Stomper') return LICENSES.stomper;
  if (pack === 'Underwater Diving') return LICENSES.underwater;
  if (pack === 'Super Grotto Escape') return LICENSES.superGrotto;
  if (pack === 'Sunny Land Adventure Pack 1 Ogg') return LICENSES.adventure1;
  if (pack === 'Sunny Land Adventure Pack 2 Ogg') return LICENSES.adventure2;
  return LICENSES.otherPacks;
}

function createDefinition(/** @type {any} */ [filename, pack, idSuffix]) {
  const extension = filename.toLowerCase().endsWith('.ogg') ? 'audio/ogg' : 'audio/mpeg';
  const license = licenseForPack(pack);
  return {
    id: `builtin-music-${idSuffix || slugify(filename)}`,
    name: filename.replace(/\.[^.]+$/, ''),
    type: 'audio',
    mimeType: extension,
    data: filename,
    assetPath: filename,
    pack,
    prepackaged: true,
    loop: true,
    volume: 1,
    tracks: [],
    license: { ...license }
  };
}

export const PREPACKAGED_MUSIC = DEFINITIONS.map(createDefinition);

export function getPrepackagedMusic() {
  return PREPACKAGED_MUSIC.map(entry => ({
    ...entry,
    license: {
      ...entry.license,
      additionalSourcePaths: [...(/** @type {any} */ (entry.license).additionalSourcePaths || [])],
      additionalExportPaths: [...(/** @type {any} */ (entry.license).additionalExportPaths || [])]
    }
  }));
}

/**
 * Add built-in assets to the current library without disturbing imported
 * files. This is deliberately idempotent so it can run after project restore.
 */
export function ensurePrepackagedMusic(/** @type {any} */ state, /** @type {any} */ commit, /** @type {any} */ events) {
  const catalog = getPrepackagedMusic();
  const catalogById = new Map();
  for (const entry of catalog) {
    const entries = catalogById.get(entry.id) || [];
    entries.push(entry);
    catalogById.set(entry.id, entries);
  }
  const catalogByPath = new Map();
  for (const entry of catalog) {
    const entries = catalogByPath.get(entry.assetPath) || [];
    entries.push(entry);
    catalogByPath.set(entry.assetPath, entries);
  }
  const matchedCatalogEntries = new Set();
  let metadataUpdated = false;
  const currentEntries = (state.midiFiles || []).map((/** @type {any} */ entry) => {
    if (!entry?.prepackaged || !entry.assetPath) return entry;
    const pathCandidates = catalogByPath.get(entry.assetPath) || [];
    const idCandidates = catalogById.get(entry.id) || [];
    const catalogEntry =
      pathCandidates.find((/** @type {any} */ candidate) => candidate.id === entry.id && !matchedCatalogEntries.has(candidate)) ||
      pathCandidates.find((/** @type {any} */ candidate) => !matchedCatalogEntries.has(candidate)) ||
      idCandidates.find((/** @type {any} */ candidate) => !matchedCatalogEntries.has(candidate));
    if (!catalogEntry) return entry;
    matchedCatalogEntries.add(catalogEntry);

    // Refresh already-saved projects when pack attribution changes, while
    // retaining any loaded audio bytes and the stable entry id.
    const updated = {
      ...entry,
      ...catalogEntry,
      id: entry.id || catalogEntry.id,
      data: entry.data ?? catalogEntry.data
    };
    const changed = ['name', 'mimeType', 'pack', 'license', 'loop', 'volume']
      .some(key => JSON.stringify(entry[key]) !== JSON.stringify(updated[key]));
    if (changed) metadataUpdated = true;
    return updated;
  });
  const additions = catalog.filter(entry => !matchedCatalogEntries.has(entry));
  if (!metadataUpdated && !additions.length) return false;
  commit('MIDI_UPDATE', [...currentEntries, ...additions], false);
  events?.emit('map-changed');
  return true;
}

export function getMusicLicenseDocuments(/** @type {any} */ entries) {
  const docs = new Map();
  for (const entry of entries || []) {
    const license = entry?.license;
    if (!license?.sourcePath || !license?.exportPath) continue;
    docs.set(license.sourcePath, license.exportPath);
    for (let i = 0; i < (license.additionalSourcePaths || []).length; i++) {
      docs.set(license.additionalSourcePaths[i], license.additionalExportPaths?.[i]);
    }
  }
  return docs;
}

export function musicLicenseIndex(/** @type {any} */ entries, exportedEntries = entries) {
  const rows = (exportedEntries || [])
    .filter((/** @type {any} */ entry) => entry?.prepackaged && entry.license)
    .map((/** @type {any} */ entry) => {
      const licenseFile = String(entry.license.exportPath || '').split('/').pop();
      return `- **${entry.name}** — ${entry.pack} — ${entry.license.label} ([license](./${licenseFile}))`;
    })
    .join('\n');
  return `# Background music licenses

These pre-packaged tracks are included from the Ansimuz game asset packs.
Keep the matching license files with the music assets when redistributing an
export. Tracks marked “Free to use with credit” require the listed credit.

${rows}
`;
}
