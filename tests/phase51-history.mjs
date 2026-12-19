// PR35.5: generic JSON-patch history. The real JSON-patch library package (vendored at
// tests/vendor/JSON-patch library.js, v3.1.1, MIT) is loaded, not a stub. Each commit that uses
// the generic patch path is undone and redone, and the affected document is compared
// with the pre-edit fixture text. A redo must reapply the change, and a mutated patch
// direction would make these checks fail.
// Run: node tests/generic-patch-history.mjs
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

installEditorStubs({ jsonPatch: 'vendored' });

globalThis.window ??= globalThis;

const { state, commit, undo, redo, clearHistory, getTileIdFromIndex } =
  await import(pathToFileURL(path.join(root, "editor/state.js")).href);

// The active level is also a project level, so LEVEL_ADD/LEVEL_DELETE act on the real list.
state.map.id = "main";
state.map.name = "Main";
state.map.layers = [
  {
    id: "L1",
    name: "Ground",
    type: "tile",
    visible: true,
    solid: true,
    data: [
      [null, null],
      [null, null],
    ],
  },
];
state.map.width = 2;
state.map.height = 2;
state.map.narrativeNodes = [];
state.map.entities = [];
state.project.levels = [state.map];
state.project.activeLevelId = "main";
state.project.recordings = [];
state.sprites = [];
state.entityAnimations = {};
state.terrainSets = [];
state.project.name = "Patch Fixture";

const { serializeMap, normalizeDocument, remapImportedIds } = await import(
  "../editor/state.js"
);
const { BUILTIN_INTERFACES } = await import("../utils/scene-assets.js");
const { directorIssues } = await import("../utils/director-validation.js");
state.map.entities = [
  {
    id: "actor",
    type: "npc",
    subtype: "friendly",
    tileId: "frame",
    x: 0,
    y: 0,
  },
];
const director = {
  version: 1,
  enabled: true,
  nextLevelId: "",
  directions: [
    {
      id: "speech",
      type: "speak",
      actorId: "actor",
      time: 0,
      duration: 2,
      text: "Round trip",
      styleId: "wrapper",
      fontId: "font",
      fontSize: 16,
      width: 200,
      height: 80,
      position: "bottom",
      offsetX: 0,
      offsetY: 0,
    },
  ],
};
const assets = {
  interfaces: [
    { ...BUILTIN_INTERFACES[0], id: "wrapper", name: "Custom wrapper" },
  ],
  fonts: [
    {
      id: "font",
      name: "Custom font",
      format: "ttf",
      dataUrl: "data:font/ttf;base64,AAEAAAAA",
    },
  ],
};
clearHistory();
commit("UI_ASSETS_SET", assets);
assert.equal(state.project.uiAssets.fonts[0].id, "font");
await undo();
assert(!state.project.uiAssets);
await redo();
assert.equal(state.project.uiAssets.interfaces[0].id, "wrapper");
commit("DIRECTOR_SET", director);
assert.equal(state.map.director.directions[0].text, "Round trip");
await undo();
assert(!state.map.director);
await redo();
assert.equal(state.map.director.directions[0].duration, 2);
const serial = await serializeMap();
const restored = normalizeDocument(serial.project.levels[0]);
assert.deepEqual(restored.director, director);
const remapped = remapImportedIds(serial);
const copy = remapped.project.levels[0],
  speech = copy.director.directions[0];
assert.notEqual(copy.entities[0].id, "actor");
assert.equal(speech.actorId, copy.entities[0].id);
assert.equal(speech.fontId, remapped.project.uiAssets.fonts[0].id);
assert.equal(speech.styleId, remapped.project.uiAssets.interfaces[0].id);
const rev = state.revision;
assert.throws(() => commit("DIRECTOR_SET", { ...director, version: 8 }));
assert.equal(state.revision, rev);
assert.equal(state.map.director.version, 1);
commit("ENTITY_DELETE", "actor");
assert(
  directorIssues({ ...serial, project: state.project }).some((i) =>
    i.message.includes("Actor actor is missing"),
  ),
);
await undo();
assert.equal(state.map.entities[0].id, "actor");
assert.equal(state.map.director.directions[0].actorId, "actor");
console.log(
  "phase51-history: real JSON-patch undo/redo, durable serialization, normalization, import ID remapping, refusal atomicity and deleted actor diagnostics passed",
);

// Batch imports must publish UI dependencies and levels as one history entry.
const { prepareLevelImport, collectLevelUiAssets } = await import(
  "../utils/level-import.js"
);
const { nextId } = await import("../editor/state.js");
state.sprites = [
  {
    id: "interface-sheet",
    tiles: [
      ...new Set(BUILTIN_INTERFACES.flatMap((s) => Object.values(s.slots))),
    ].map((id) => ({ id, sx: 0, sy: 0, sw: 16, sh: 16 })),
  },
];
const donorStyle = {
  ...BUILTIN_INTERFACES[0],
  id: "collision",
  name: "Donor wrapper",
};
const donorFont = { ...assets.fonts[0], id: "collision", name: "Donor font" };
const importedLevel = (id) => ({
  id,
  name: id,
  width: 2,
  height: 2,
  tileSize: 16,
  layers: [],
  entities: [{ id: "actor-" + id, type: "npc", tileId: "frame" }],
  director: {
    ...director,
    nextLevelId: id === "scene-a" ? "scene-b" : "",
    directions: [
      {
        ...director.directions[0],
        id: "speech-" + id,
        actorId: "actor-" + id,
        fontId: "collision",
        styleId: "collision",
      },
    ],
  },
});
const donor = {
  project: {
    levels: [importedLevel("scene-a"), importedLevel("scene-b")],
    uiAssets: { interfaces: [donorStyle], fonts: [donorFont] },
  },
};
const donorBefore = JSON.stringify(donor);
const importContext = () => ({
  project: state.project,
  overworld: state.overworld,
  knownTileIds: state.sprites.flatMap((s) => s.tiles.map((t) => t.id)),
  entityAnimations: state.entityAnimations,
  fxAnimations: state.fxAnimations,
  sounds: state.sounds,
  midiFiles: state.midiFiles,
});
const adapters = {
  remap: remapImportedIds,
  normalize: normalizeDocument,
  nextId,
};
const batch = prepareLevelImport(
  donor,
  donor.project.levels,
  importContext(),
  adapters,
);
assert.notEqual(
  batch.uiAssets.fonts.at(-1).id,
  batch.uiAssets.interfaces.at(-1).id,
  "asset namespaces do not cross-bind identical source IDs",
);
assert.equal(
  batch.levels[0].director.nextLevelId,
  batch.levels[1].id,
  "cross-selected-level link remapped once",
);
assert.equal(
  batch.levels[0].director.directions[0].fontId,
  batch.uiAssets.fonts.at(-1).id,
);
assert.equal(
  batch.levels[0].director.directions[0].styleId,
  batch.uiAssets.interfaces.at(-1).id,
);
assert.equal(
  JSON.stringify(donor),
  donorBefore,
  "staging does not mutate donor",
);
clearHistory();
const beforeBatch = JSON.stringify(state.project);
const beforeBatchRev = state.revision;
const malformed = {
  ...batch,
  levels: [
    batch.levels[0],
    { ...batch.levels[1], width: 20480, height: 20480 },
  ],
};
assert.throws(() => commit("LEVELS_IMPORT", malformed), /allocation limit/);
assert.equal(state.revision, beforeBatchRev);
assert.equal(JSON.stringify(state.project), beforeBatch);
commit("LEVELS_IMPORT", batch);
assert.equal(state.project.levels.length, 3);
await undo();
assert.equal(
  JSON.stringify(state.project),
  beforeBatch,
  "one undo restores project and UI assets",
);
await redo();
assert.equal(state.project.levels.length, 3);
const unavailable = JSON.parse(donorBefore);
unavailable.project.uiAssets.interfaces[0].slots.topLeft = "not-installed";
const current = JSON.stringify(state.project);
assert.throws(
  () =>
    prepareLevelImport(
      unavailable,
      unavailable.project.levels,
      importContext(),
      adapters,
    ),
  /Import its sprites first/,
);
assert.equal(JSON.stringify(state.project), current);
const badSecond = JSON.parse(donorBefore);
badSecond.project.levels[1].director.version = 9;
assert.throws(
  () =>
    prepareLevelImport(
      badSecond,
      badSecond.project.levels,
      importContext(),
      adapters,
    ),
  /version/,
);
assert.equal(JSON.stringify(state.project), current);
const missing = JSON.parse(donorBefore);
missing.project.uiAssets.fonts = [];
assert.throws(
  () =>
    prepareLevelImport(
      missing,
      missing.project.levels,
      importContext(),
      adapters,
    ),
  /Missing source fonts/,
);
assert.equal(
  collectLevelUiAssets(donor.project.levels, donor.project.uiAssets).fonts
    .length,
  1,
);
console.log(
  "phase51-history: atomic multi-level/UI imports, typed collisions, cross-level links, one-step undo/redo and failed second-level rollback passed",
);

const scoped = JSON.parse(donorBefore);
for (const l of scoped.project.levels) {
  l.entities[0].id = "same-actor";
  l.director.directions[0].actorId = "same-actor";
}
const scopedBatch = prepareLevelImport(
  scoped,
  scoped.project.levels,
  importContext(),
  adapters,
);
assert.notEqual(
  scopedBatch.levels[0].entities[0].id,
  scopedBatch.levels[1].entities[0].id,
);
for (const l of scopedBatch.levels)
  assert.equal(
    l.director.directions[0].actorId,
    l.entities[0].id,
    "actor references are level-local even when donor IDs repeat across levels",
  );
