// Phase 51 production helpers, scheduler, runtime adapter, packaging, and capability gates.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  BUILTIN_INTERFACES,
  BUILTIN_FONTS,
  INTERFACE_SLOTS,
  nineSliceLayout,
  validateSceneAssets,
  validateBitmapFont,
  wrapSceneText,
  drawSceneText,
  canonicalInterfaceTile,
} from "../utils/scene-assets.js";
import {
  compileDirector,
  DirectorPlayer,
  validateDirector,
  directorDependencies,
  directorActorStates,
} from "../utils/director.js";
import { SceneDirectorRuntime } from "../utils/director-runtime.js";
import { validateExportData } from "../utils/export-validation.js";
import { packageSceneFonts } from "../export/scene-packaging.js";
const scene = (directions) => ({
  version: 1,
  enabled: true,
  nextLevelId: "",
  directions,
});
const move = (id = "move", time = 0) => ({
  id,
  type: "movement",
  actorId: "actor",
  time,
  distance: 1.25,
  speed: 0.5,
  direction: "right",
});
const speak = {
  id: "speak",
  type: "speak",
  time: 0,
  actorId: "actor",
  duration: 1,
  styleId: "orange-2",
  fontId: "vt323",
  text: "Hello\nworld",
  position: "bottom",
  width: 200,
  height: 80,
  fontSize: 16,
  offsetX: 0,
  offsetY: 0,
};
assert.equal(BUILTIN_INTERFACES.length, 12);
const yaml = await readFile(
  new URL(
    "../assets/tiles/Spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-1.yaml",
    import.meta.url,
  ),
  "utf8",
);
for (const style of BUILTIN_INTERFACES) {
  assert.equal(Object.keys(style.slots).length, 9);
  for (const id of Object.values(style.slots))
    assert(
      yaml.includes("name: " + id + "\n"),
      id + " resolves to source frame",
    );
  for (const [w, h] of [
    [32, 32],
    [200, 81],
    [93, 121],
  ]) {
    const g = nineSliceLayout(style, w, h);
    assert.equal(g.width, w);
    assert.equal(g.height, h);
    assert.equal(
      g.patches.reduce((n, p) => n + p.w * p.h, 0),
      w * h,
      "patches cover box exactly",
    );
    assert(
      g.patches.every(
        (p) => p.x >= 0 && p.y >= 0 && p.x + p.w <= w && p.y + p.h <= h,
      ),
    );
  }
}
assert.equal(BUILTIN_INTERFACES[1].slots.middleCenter, "Orange-38-Center");
assert.equal(BUILTIN_INTERFACES[0].slots.bottomLeft, "Orange-46-Bottom-Right");
assert.equal(
  canonicalInterfaceTile("Orange-48-Bttom-Right"),
  "Orange-48-Bottom-Right",
);
assert.throws(
  () => nineSliceLayout({ ...BUILTIN_INTERFACES[0], tileSize: 1 }, 4096, 4096),
  /patches/,
);
assert.equal(BUILTIN_FONTS.length, 45);
for (const font of BUILTIN_FONTS) {
  const bytes = await readFile(new URL("../" + font.url, import.meta.url));
  if (font.format === "png")
    assert(bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), font.id); // PNG bitmap sheet
  else assert([65536, 0x4f54544f].includes(bytes.readUInt32BE(0)), font.id); // TrueType or CFF OpenType
  assert(
    (
      await readFile(new URL("../" + font.license, import.meta.url), "utf8")
    ).match(/OPEN FONT LICENSE|CC0 1\.0 Universal/),
  );
}
const bitmap = {
  id: "test",
  name: "Test",
  format: "png",
  dataUrl:
    "data:image/png;base64," +
    (
      await readFile(
        new URL("fixtures/phase51-fonts/interface-glyphs.png", import.meta.url),
      )
    ).toString("base64"),
  glyphs: " AB?",
  columns: 4,
  cellWidth: 8,
  cellHeight: 8,
  spacing: 0,
  baseline: 7,
  lineHeight: 10,
};
validateSceneAssets({ fonts: [bitmap], interfaces: [] });
assert.throws(() => validateBitmapFont({ ...bitmap, glyphs: "AA" }), /unique/);
assert.throws(
  () =>
    validateSceneAssets({
      fonts: [{ ...bitmap, dataUrl: "https://example.org/font.png" }],
    }),
  /embedded/,
);
const ctx = {
  font: "",
  measureText: () => ({ width: 8 }),
  save() {},
  restore() {},
  beginPath() {},
  rect() {},
  clip() {},
  fillText() {},
  strokeRect() {},
};
assert.deepEqual(wrapSceneText(ctx, null, "ABCD\nEF", 8, 16), [
  "AB",
  "CD",
  "EF",
]);
assert.deepEqual(wrapSceneText(ctx, { img: {}, font: bitmap }, "ABBA", 8, 16), [
  "AB",
  "BA",
]);
assert.equal(drawSceneText(ctx, null, "ABCD", 0, 0, 16, 100, 8).length, 2);
const schedule = compileDirector(
  scene([
    move(),
    { id: "pause", type: "pause", time: 1, duration: 0.5 },
    { ...speak, id: "say", time: 1 },
  ]),
);
assert.equal(schedule.entries[2].start, 1.5);
assert.equal(schedule.duration, 2.5);
assert.throws(
  () => compileDirector(scene([move(), move("other", 1)])),
  /Conflicting movement/,
);
assert.throws(
  () =>
    compileDirector(
      scene([
        { id: "pause", type: "pause", time: 2, duration: 1 },
        move("back", 1),
      ]),
    ),
  /precedes/,
);
for (const bad of [NaN, Infinity, -1])
  assert.throws(() => validateDirector(scene([{ ...move(), speed: bad }])));
assert.throws(() => validateDirector(scene([{ ...move(), speed: 0 }])));
assert.throws(() => validateDirector({ ...scene([]), version: 5 }));
for (const hz of [30, 60, 120]) {
  let x = 0,
    starts = 0,
    ends = 0,
    cleanup = 0;
  const runner = new DirectorPlayer(scene([move()]), {
    start() {
      starts++;
      return {};
    },
    sample(e, h, t, p) {
      x = 1.25 * 16 * p;
    },
    end() {
      ends++;
    },
    cleanup() {
      cleanup++;
    },
  });
  for (let t = 0; t < hz * 3; t++) runner.update(1 / hz);
  assert.equal(x, 20, "endpoint at " + hz + " Hz");
  assert.equal(starts, 1);
  assert.equal(ends, 1);
  assert.equal(cleanup, 1);
}
const log = [];
new DirectorPlayer(
  scene([
    { id: "freeze", type: "freeze", time: 0 },
    move(),
    { id: "free", type: "unfreeze", time: 2.5 },
  ]),
  {
    start: (e) => log.push("start:" + e.id),
    sample() {},
    end: (e) => log.push("end:" + e.id),
  },
).update(10);
assert.deepEqual(log, [
  "start:freeze",
  "end:freeze",
  "start:move",
  "end:move",
  "start:free",
  "end:free",
]);
assert.deepEqual(directorDependencies(scene([move(), speak])).actors, [
  "actor",
]);
assert.deepEqual(
  Object.keys(
    directorActorStates(
      { tileId: "frame" },
      { hero: { walk: ["frame"], run: ["f2"] } },
    ),
  ),
  ["walk", "run"],
);
const actor = {
  id: "actor",
  x: 10,
  y: 20,
  vx: 3,
  vy: 4,
  state: "idle",
  tileId: "idle",
  props: { animationPrefix: "hero" },
};
globalThis.document = {
  createElement: () => ({ style: {}, remove() {} }),
  body: { appendChild() {} },
};
const engine = {
  map: {
    director: scene([
      { id: "freeze", type: "freeze", time: 0 },
      {
        id: "state",
        type: "state",
        actorId: "actor",
        state: "walk",
        time: 0,
        duration: 2.5,
      },
      move(),
      { id: "free", type: "unfreeze", time: 2.5 },
    ]),
  },
  player: actor,
  enemies: [],
  items: [],
  npcs: [],
  obstacles: [],
  decorations: [],
  goalposts: [],
  project: {},
  entityAnimations: { hero: { walk: ["w1", "w2"] } },
  tileSize: 16,
  fxInstances: [],
  keys: { KeyA: true },
  _touch: { right: true },
  audio: { backgroundMusicId: "old", setBackgroundMusic() {} },
};
const runtime = new SceneDirectorRuntime(engine);
runtime.step(1);
assert.equal(actor.x, 18);
assert.equal(actor.tileId, "w1");
assert.equal(engine._directorInputFrozen, true);
assert.equal(engine._touch.right, false);
runtime.step(1.5);
assert.equal(actor.x, 30);
assert.equal(actor.state, "idle");
assert.equal(engine._directorInputFrozen, false);
runtime.stop();
assert(!actor._directorControlled);
const level = {
  id: "L",
  width: 1,
  height: 1,
  tileSize: 16,
  layers: [],
  entities: [
    { id: "actor", tileId: "idle", props: { animationPrefix: "hero" } },
  ],
  director: scene([move(), speak]),
};
const data = {
  project: { levels: [level] },
  entityAnimations: { hero: { idle: ["idle"] } },
  sounds: [],
  midiFiles: [],
};
const tiles = [
  ...new Set(BUILTIN_INTERFACES.flatMap((s) => Object.values(s.slots))),
];
assert(
  validateExportData({
    mapData: data,
    knownTileIds: ["idle", ...tiles],
    format: "html",
  }).ok,
);
for (const format of ["lua", "rust", "wasm"]) {
  const p = validateExportData({
    mapData: data,
    knownTileIds: ["idle", ...tiles],
    format,
  });
  assert(!p.ok);
  assert(
    p.errors.some(
      (e) =>
        e.code === format + "-director-not-supported" &&
        e.directionId === "speak",
    ),
  );
}
await packageSceneFonts(
  data,
  async (path) =>
    new Uint8Array(await readFile(new URL("../" + path, import.meta.url))),
);
assert(
  data.project.uiAssets.fonts[0].dataUrl.startsWith("data:font/ttf;base64,"),
);
assert(
  data.project.uiAssets.fonts[0].licenseText.includes("OPEN FONT LICENSE"),
);
const before = data.project.uiAssets.fonts.length;
await packageSceneFonts(data);
assert.equal(
  data.project.uiAssets.fonts.length,
  before,
  "packaging is idempotent",
);
console.log(
  "phase51: 12 interface mappings/layouts, 45 bundled fonts/licenses, font validation/wrapping, scene schema/conflicts/timing, 30/60/120 Hz motion, runtime ownership and export gates passed",
);

// Scene-owned FX/audio cleanup and the persisted bitmap baseline use production adapters.
const cueLog = [];
let signal;
const cueEngine = {
  ...engine,
  map: {
    director: scene([
      { id: "freeze", type: "freeze", time: 0 },
      {
        id: "effect",
        type: "fx",
        fxId: "spark",
        time: 0,
        duration: 2,
        x: 1.5,
        y: 2.25,
      },
      { id: "sound", type: "sound", assetId: "sound", time: 0 },
      { id: "music", type: "music", assetId: "theme", time: 0 },
      { id: "wait", type: "pause", time: 0, duration: 3 },
    ]),
  },
  keys: {},
  _touch: { left: true },
  fxInstances: [],
  fxAnimations: { spark: { frames: ["s1", "s2"], fps: 10 } },
  audio: {
    backgroundMusicId: "prior",
    play(id, options) {
      cueLog.push(id);
      signal = options.signal;
      return new Promise(() => {});
    },
    setBackgroundMusic(id) {
      this.backgroundMusicId = id;
      cueLog.push("music:" + id);
    },
  },
};
const cueRuntime = new SceneDirectorRuntime(cueEngine);
cueRuntime.step(1);
assert.equal(cueEngine.fxInstances.length, 1);
assert.equal(cueEngine.fxInstances[0].elapsed, 1);
assert.equal(cueEngine.fxInstances[0].x, 24);
assert.equal(cueEngine.fxInstances[0].y, 36);
cueRuntime.stop();
assert.equal(cueEngine.fxInstances.length, 0);
assert.equal(signal.aborted, true);
assert.equal(cueEngine._directorInputFrozen, false);
assert.deepEqual(cueLog, ["sound", "music:theme", "music:prior"]);
const draws = [];
drawSceneText(
  {
    ...ctx,
    drawImage(...args) {
      draws.push(args);
    },
  },
  { img: {}, font: bitmap },
  "A",
  0,
  0,
  50,
  50,
  8,
);
assert.equal(
  draws[0][6],
  1,
  "bitmap baseline 7 in an 8px cell draws 1px below the row top",
);
console.log(
  "phase51: timed FX coordinates, scene-owned audio cancellation/music restoration and bitmap baseline passed",
);

assert.throws(
  () => validateDirector(scene([{ ...move(), direction: "toString" }])),
  /Invalid movement direction/,
);
assert.equal(
  actor.vx,
  3,
  "overlapping state/movement restore original actor velocity",
);
cueRuntime.stop();
assert.deepEqual(
  cueLog,
  ["sound", "music:theme", "music:prior"],
  "cleanup is idempotent",
);

const { remapDirectorScript } = await import("../utils/director.js");
const references = scene([
  { id: "s", time: 0, type: "sound", assetId: "shared" },
  { id: "m", time: 0, type: "music", assetId: "shared" },
]);
references.nextLevelId = "old";
const remappedScript = remapDirectorScript(references, {
  "sounds:shared": "new-sound",
  "music:shared": "new-music",
  "levels:old": "new-level",
});
assert.equal(remappedScript.directions[0].assetId, "new-sound");
assert.equal(remappedScript.directions[1].assetId, "new-music");
assert.equal(remappedScript.nextLevelId, "new-level");
assert.equal(references.directions[0].assetId, "shared");
let scheduledSignal;
const scheduledEngine = {
  ...engine,
  keys: {},
  fxInstances: [],
  map: {
    director: scene([
      { id: "s", type: "sound", assetId: "cue", time: 0 },
      { id: "wait", type: "pause", time: 0, duration: 10 },
    ]),
  },
  audio: {
    play(id, { signal }) {
      scheduledSignal = signal;
      return Promise.resolve();
    },
  },
};
const scheduledRuntime = new SceneDirectorRuntime(scheduledEngine);
scheduledRuntime.step(0);
await Promise.resolve();
await Promise.resolve();
await Promise.resolve();
scheduledRuntime.stop();
assert(
  scheduledSignal.aborted,
  "a scheduled one-shot remains cancelable after AudioManager.play resolves",
);
console.log(
  "phase51: typed import reference namespaces and scheduled audio cancellation passed",
);

for (const hz of [30, 60, 120])
  for (const [direction, vector] of Object.entries(
    (await import("../utils/director.js")).DIRECTOR_DIRECTIONS,
  )) {
    const directedActor = {
      ...actor,
      x: 10,
      y: 20,
      vx: 3,
      vy: 4,
      state: "idle",
      tileId: "idle",
    };
    const directedEngine = {
      ...engine,
      keys: {},
      _touch: {},
      player: directedActor,
      map: {
        director: scene([
          { ...move(), direction },
          {
            id: "pose",
            type: "state",
            actorId: "actor",
            state: "walk",
            time: 0,
            duration: 1,
          },
        ]),
      },
    };
    const playback = new SceneDirectorRuntime(directedEngine);
    for (let frame = 0; frame < hz * 3; frame++) playback.step(1 / hz);
    assert(
      Math.abs(directedActor.x - (10 + vector[0] * 20)) < 1e-9,
      direction + " x @" + hz,
    );
    assert(
      Math.abs(directedActor.y - (20 + vector[1] * 20)) < 1e-9,
      direction + " y @" + hz,
    );
    assert.equal(directedActor.vx, 3);
    assert.equal(directedActor.vy, 4);
    assert.equal(directedActor.state, "idle");
    playback.stop();
  }
const audioSource = await readFile(
  new URL("../export/templates/audio.js.tpl", import.meta.url),
  "utf8",
);
const { AudioManager } = await import(
  "data:text/javascript;base64," + Buffer.from(audioSource).toString("base64")
);
const audioManager = new AudioManager([
  { id: "silent", volume: 0, sustain: 0, wave: "square" },
]);
const gainValues = [];
audioManager.getCtx = () => ({
  currentTime: 0,
  destination: {},
  createGain: () => ({
    gain: {
      setValueAtTime: (v) => gainValues.push(v),
      linearRampToValueAtTime: (v) => gainValues.push(v),
    },
    connect() {},
    disconnect() {},
  }),
  createOscillator: () => ({
    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    connect() {},
    start() {},
    stop() {},
  }),
});
await audioManager.play("silent");
assert(
  gainValues.every((v) => v === 0),
  "actual audio template respects zero volume",
);
const { loadSceneFont, pruneSceneFontCache, getLoadedSceneFont } = await import(
  "../utils/scene-assets.js"
);
const faces = new Set();
globalThis.FontFace = class {
  constructor(family) {
    this.family = family;
  }
  async load() {
    return this;
  }
};
document.fonts = { add: (f) => faces.add(f), delete: (f) => faces.delete(f) };
const fa = {
    id: "font/a",
    format: "ttf",
    dataUrl: "data:font/ttf;base64,AAEAAAAA",
  },
  fb = { ...fa, id: "font_a" };
const [loadedA, loadedB] = await Promise.all([
  loadSceneFont(fa),
  loadSceneFont(fb),
]);
assert.notEqual(loadedA.family, loadedB.family);
assert.equal(faces.size, 2);
pruneSceneFontCache([fb]);
await Promise.resolve();
assert.equal(faces.size, 1);
assert(!getLoadedSceneFont(fa));
assert(getLoadedSceneFont(fb));
pruneSceneFontCache([]);
await Promise.resolve();
assert.equal(faces.size, 0);
console.log(
  "phase51: all eight runtime movement vectors at 30/60/120 Hz, zero-volume audio, unique font families and cache disposal passed",
);

assert.throws(
  () =>
    compileDirector(
      scene(
        Array.from({ length: 17 }, (_, i) => ({
          ...speak,
          id: "speech-" + i,
          actorId: "actor-" + i,
        })),
      ),
    ),
  /too many simultaneous speak/,
);
const dialogueActor = { ...actor, x: 120, y: 140 };
let tileDraws = [];
const dialogueContext = {
  ...ctx,
  fillRect() {},
  setTransform() {},
  translate(x, y) {
    tileDraws.push([x, y]);
  },
};
const dialogueEngine = {
  ...engine,
  player: dialogueActor,
  keys: {},
  _touch: {},
  ctx: dialogueContext,
  VW: 240,
  VH: 200,
  canvas: { width: 480, height: 400 },
  camera: { x: 0, y: 0 },
  exportZoom: 1,
  renderer: { ctx: dialogueContext, atlas: { mapping: {}, imgs: [] } },
  map: {
    director: scene([
      { ...speak, duration: 5, width: 120, height: 80, position: "actor" },
    ]),
  },
};
const speechRuntime = new SceneDirectorRuntime(dialogueEngine);
speechRuntime.step(0.1);
speechRuntime.draw();
assert.equal(tileDraws[0][0], 68);
dialogueActor.x += 20;
tileDraws = [];
speechRuntime.draw();
assert.equal(tileDraws[0][0], 88);
speechRuntime.stop();
assert.equal(speechRuntime.speech.size, 0);
console.log(
  "phase51: speech concurrency preflight and actor-relative dialogue drawing/following passed",
);

let tailSignal;
const tailEngine = {
  ...engine,
  keys: {},
  _touch: {},
  map: {
    director: scene([{ id: "tail", time: 0, type: "sound", assetId: "cue" }]),
  },
  audio: {
    play(id, { signal }) {
      tailSignal = signal;
      return Promise.resolve();
    },
  },
};
const tailRuntime = new SceneDirectorRuntime(tailEngine);
tailRuntime.step(0.1);
assert(tailRuntime.completed);
assert(!tailSignal.aborted, "one-shots may finish at natural completion");
tailRuntime.stop();
assert(tailSignal.aborted, "a subsequent level-exit Stop cancels the tail");

// Inactive drafts retain data but do not load/export missing runtime dependencies.
const draftData = {
  project: {
    levels: [
      {
        ...level,
        director: {
          ...scene([
            {
              ...speak,
              actorId: "missing",
              fontId: "missing-font",
              styleId: "missing-style",
            },
          ]),
          enabled: false,
        },
      },
    ],
  },
  sounds: [],
  midiFiles: [],
  entityAnimations: {},
};
const draftCheck = validateExportData({
  mapData: draftData,
  knownTileIds: ["idle"],
  format: "html",
});
assert(draftCheck.ok, "disabled unresolved drafts are warnings");
assert(draftCheck.warnings.some((i) => i.message.includes("missing-font")));
const draftSnapshot = JSON.stringify(draftData);
await packageSceneFonts(draftData, async () => {
  throw new Error("inactive fonts must not be fetched");
});
assert.equal(draftData.project.uiAssets.fonts.length, 0);
const activeDraft = JSON.parse(draftSnapshot);
activeDraft.project.levels[0].director.enabled = true;
assert(
  !validateExportData({
    mapData: activeDraft,
    knownTileIds: ["idle"],
    format: "html",
  }).ok,
);
const malformedDraft = JSON.parse(draftSnapshot);
malformedDraft.project.levels[0].director.version = 99;
assert(
  !validateExportData({ mapData: malformedDraft, knownTileIds: ["idle"] }).ok,
  "schema corruption is always blocked",
);
const { sceneSpeechRect } = await import("../utils/scene-assets.js");
assert.throws(
  () =>
    sceneSpeechRect(
      speak,
      { ...BUILTIN_INTERFACES[0], tileSize: 128 },
      { width: 240, height: 135 },
    ),
  /needs at least 256/,
);
const { directorIssues } = await import("../utils/director-validation.js");
const overlaps = {
  ...data,
  project: {
    ...data.project,
    levels: [
      {
        ...level,
        entities: [...level.entities, { id: "other", tileId: "idle" }],
        director: scene([speak, { ...speak, id: "second", actorId: "other" }]),
      },
    ],
  },
};
assert(
  directorIssues(overlaps).some(
    (i) => i.severity === "warning" && i.message.includes("overlap"),
  ),
);
assert.throws(
  () =>
    validateSceneAssets({
      fonts: [{ ...bitmap, dataUrl: "data:image/png;base64,AAAA" }],
    }),
  /signature/,
);
assert.throws(
  () =>
    validateSceneAssets({
      fonts: [
        {
          ...bitmap,
          format: "ttf",
          dataUrl:
            "data:font/ttf;base64," +
            Buffer.alloc(8 * 1024 * 1024 + 1).toString("base64"),
        },
      ],
    }),
  /8 MiB/,
);
console.log(
  "phase51: inactive-draft export policy, located tiny-view/overlap diagnostics, exact font byte budgets and signature checks passed",
);

const pngHeader = Buffer.alloc(24);
Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(pngHeader);
pngHeader.write("IHDR", 12);
pngHeader.writeUInt32BE(4096, 16);
pngHeader.writeUInt32BE(4096, 20);
const hugeBitmap = {
  ...bitmap,
  id: "big",
  dataUrl: "data:image/png;base64," + pngHeader.toString("base64"),
};
assert.throws(
  () =>
    validateSceneAssets({
      fonts: [hugeBitmap, { ...hugeBitmap, id: "big-2" }],
    }),
  /aggregate/,
  "compressed PNG bytes cannot bypass the aggregate decoded-pixel budget",
);
