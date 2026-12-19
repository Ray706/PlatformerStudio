// Source-text contract (PR60.2): Build wiring: the exporter-source slices check the order of the ZIP staging functions; the ZIP itself is exercised by failure injection.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  collectBitmapBatches,
  disposeTileBitmaps,
} from "../export/resource-lifecycle.js";
import { runExclusive } from "../utils/dialogs.js";
const read = (p) => readFile(new URL("../" + p, import.meta.url), "utf8");
// Reject one item early, settle another allocation late, and never start batch 2.
const ids = Array.from({ length: 51 }, (_, i) => "tile-" + i),
  sources = new Map(
    ids.map((id, i) => [
      id,
      { image: i, tile: { sx: 0, sy: 0, sw: 16, sh: 16 } },
    ]),
  );
let pendingResolve,
  started = 0,
  closed = 0;
const late = new Promise((resolve) => (pendingResolve = resolve));
const collection = collectBitmapBatches(ids, sources, {
  createBitmap: async (i) => {
    started++;
    if (i === 0) throw new Error("decode failed");
    if (i === 49) await late;
    return {
      close() {
        closed++;
      },
    };
  },
  yieldBetween: async () => {},
});
await Promise.resolve();
await Promise.resolve();
assert.equal(started, 50);
assert.equal(closed, 0, "must not dispose while a batch is unsettled");
pendingResolve();
await assert.rejects(collection, /decode failed/);
assert.equal(closed, 49, "all late successful allocations close");
assert.equal(started, 50, "no next batch after rejection");
const abort = new AbortController();
let canceledCloses = 0;
await assert.rejects(
  collectBitmapBatches(["a"], new Map([["a", { image: 1, tile: {} }]]), {
    signal: abort.signal,
    createBitmap: async () => {
      abort.abort(new Error("canceled"));
      return {
        close() {
          canceledCloses++;
        },
      };
    },
  }),
  /canceled/,
);
assert.equal(canceledCloses, 1);
let once = 0;
const shared = {
  close() {
    once++;
  },
};
disposeTileBitmaps({ a: shared, b: shared });
disposeTileBitmaps({ a: shared });
assert.equal(once, 1);
// Execute the actual complete exporter orchestration with resource/network/UI stubs.
const exporter = await read("export/exporter.js");
const begin = exporter.indexOf("async function exportAsZipData("),
  end = exporter.indexOf(String.fromCharCode(10) + "/**", begin);
const fn = exporter.slice(begin, end);
for (const failure of [
  "fonts",
  "audio",
  "templates",
  "pack",
  "music",
  "licenses",
  "compression",
  "download",
  "success",
  "changed-save",
  "changed-fonts",
  "changed-zip",
]) {
  let closes = 0;
  const alerts = [];
  const data = {
    tileSize: 16,
    project: { name: "Resource fixture", levels: [] },
  };
  const fail = (phase) => {
    if (failure === phase) throw new Error("injected " + phase);
  };
  class Zip {
    file() {}
    async generateAsync() {
      fail("compression");
      if (failure === "changed-zip") deps.state.revision++;
      return new Blob(["zip"]);
    }
  }
  const deps = {
    state: { revision: 0, map: { tileSize: 16 }, sprites: [], sounds: [] },
    pruneEmptyLayers: (d) => ({ mapData: d }),
    serializeMap: async () => {
      if (failure === "changed-save") deps.state.revision++;
      return structuredClone(data);
    },
    getSelectedSoundEntries: () => [],
    getSelectedMusicEntries: () => [],
    getTileIdFromIndex: () => null,
    validateExportData: () => ({ ok: true, warnings: [] }),
    setStatus() {},
    collectUsedTileBitmaps: async () => ({
      tile: {
        close() {
          closes++;
        },
      },
    }),
    closeTileBitmaps: disposeTileBitmaps,
    packageSceneFonts: async () => {
      if (failure === "changed-fonts") deps.state.revision++;
      return fail("fonts");
    },
    prepareSoundsForExport: async () => {
      fail("audio");
      return { entries: [], files: {} };
    },
    buildPhysicsCoreJS: async () => {
      fail("templates");
      return "";
    },
    buildAudioJS: async () => "",
    buildNarrativeJS: async () => "",
    buildRendererJS: async () => "",
    buildEngineJS: async () => "",
    buildGameJS: () => "",
    buildHTMLGame: () => "",
    buildHtaccess: () => "",
    buildCloudflareHeaders: () => "",
    buildReadme: () => "",
    validateRuntimeFixtures: () => ({ ok: true }),
    fetch: async () => ({ ok: true, text: async () => "" }),
    showModal() {},
    hideModal() {},
    html: () => null,
    ExportProgressDialog() {},
    packAtlasMainThread: async () => {
      fail("pack");
      return { atlases: [], mapping: {} };
    },
    prepareMusicForExport: async () => {
      fail("music");
      return { entries: [], files: {} };
    },
    buildSfxLicenseFiles: async () => {
      fail("licenses");
      return {};
    },
    events: { emit() {} },
    importWithRetry: async () => ({ default: Zip }),
    downloadBlob() {
      fail("download");
    },
    setTimeout: (fn) => fn(),
    showAlert: async (text) => alerts.push(text),
    console: { error() {}, warn() {} },
  };
  const run = new Function(...Object.keys(deps), "return (" + fn + ");")(
    ...Object.values(deps),
  );
  await run("html-modular");
  assert.equal(
    closes,
    failure === "changed-save" ? 0 : 1,
    failure + " closes acquired resources once",
  );
  assert.equal(alerts.length, failure === "success" ? 0 : 1);
  if (failure !== "success")
    assert(
      alerts[0].includes(
        failure.startsWith("changed-")
          ? "Project changed while exporting"
          : "injected " + failure,
      ),
      alerts[0],
    );
}
// Real Engine methods, not restated FX admission formulas.
const names = [
  "physics-core",
  "audio",
  "narrative",
  "renderer",
  "rocky-roads-hazards",
  "pixel-frog-hazards",
  "pixel-frog-platforms",
  "pixel-frog-surfaces",
  "pixel-frog-traps",
  "pixel-frog-saws",
  "pixel-frog-fruit",
  "pixel-frog-boxes",
  "pixel-frog-heads",
  "engine-input",
  "engine-director",
  "engine-overworld",
  "engine-pixel-frog-obstacles",
"engine-enemies", "engine-collisions", "engine-stomper", "engine-interactions", "engine-player", "engine-level", "engine-world-objects",
  "engine",
];
const bundle = (
  await Promise.all(names.map((n) => read("export/templates/" + n + ".js.tpl")))
)
  .join(String.fromCharCode(10))
  .replace(/^import .*;[ \t]*$/gm, "")
  .replace(/^\s*export\s+/gm, "");
const Engine = new Function(bundle + ";return Engine;")();
const engine = Object.create(Engine.prototype);
engine.fxInstances = [
  ...Array.from({ length: 128 }, (_, id) => ({ _directorOwned: true, id })),
  ...Array.from({ length: 128 }, (_, id) => ({ id: "ambient-" + id })),
];
const owned = engine.fxInstances.slice(0, 128);
engine.tileSize = 16;
engine.getEntityFxBinding = () => "cue";
engine.fxAnimations = { cue: { frames: ["tile"], fps: 10 } };
for (let i = 0; i < 300; i++) {
  engine.pushPixelFrogFx({ frames: ["tile"] });
  engine.spawnEntityFx({ x: 0, y: 0, w: 16, h: 16 }, "hit");
  engine.spawnPixelFrogSurfaceParticle(
    { x: 0, y: 0, w: 16, h: 16 },
    "pf_surface_sand",
    0,
    0,
    0,
  );
  engine.spawnPixelFrogPlatformDust({ x: 0, y: 0, w: 16, h: 16 });
  engine.spawnPixelFrogFanWind({ x: 0, y: 0, w: 16, h: 16 });
}
assert.equal(engine.fxInstances.length, 256);
assert(
  owned.every((f) => engine.fxInstances.includes(f)),
  "all authored FX survive ordinary emitters at capacity",
);
engine.fxInstances = Array.from({ length: 256 }, () => ({
  _directorOwned: true,
}));
assert.equal(engine.pushPixelFrogFx({}), false);
assert.equal(engine.fxInstances.length, 256);
console.log(
  "phase51-resources: settled-batch rollback/cancellation, twelve real export orchestration paths and all five FX emitter pressure paths passed",
);

// Actual wrapper + actual existing single-flight helper reject queued duplicate jobs.
// PR57.4 / R20-04: the real single-flight helper, imported rather than sliced from source.
// utils/dialogs.js touches no browser globals at load, so it imports cleanly in Node.
const exclusive = runExclusive;
const ws = exporter.indexOf("export async function exportAsZip("),
  we = exporter.indexOf("async function exportAsZipData(", ws);
let jobs = 0,
  releaseJob;
const pendingJob = new Promise((resolve) => (releaseJob = resolve));
const runExport = new Function(
  "runExclusive",
  "measureAsync",
  "exportAsZipData",
  "return (" +
    exporter.slice(ws, we).trim().replace("export async", "async") +
    ");",
)(
  exclusive,
  (_, fn) => fn(),
  async () => {
    jobs++;
    return pendingJob;
  },
);
const running = runExport();
await runExport();
assert.equal(jobs, 1);
releaseJob("finished");
assert.equal(await running, "finished");
console.log(
  "phase51-resources: revision checks before allocation/after fonts/after compression and single-flight UI ownership passed",
);
