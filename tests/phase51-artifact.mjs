// Source-text contract (PR60.2): Mixed suite: the bundle is compiled through the exporter's strip function (behaviour); the exporter-source checks confirm the export path calls it (build wiring).
// Compile the actual self-contained/module Director bundle using the exporter's own stripping function.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { buildHTMLGame, buildGameJS } from "../export/html-builders.js";
const read = (p) => readFile(new URL("../" + p, import.meta.url), "utf8");
const exporter = await read("export/exporter.js");
const stripStart = exporter.indexOf("  const stripEsm =");
const stripEnd = exporter.indexOf("  const bundledJS =", stripStart);
assert(stripStart > 0 && stripEnd > stripStart);
const strip = new Function(
  exporter.slice(stripStart, stripEnd) + "return stripEsm;",
)();
const {bundleDirectorSources}=await import('../export/director-bundle.js');
assert(exporter.includes('return bundleDirectorSources(sources);'));
const shared = bundleDirectorSources(await Promise.all(['scene-assets','director','director-runtime'].map(n=>read('utils/'+n+'.js'))));
const templateNames = [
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
  "engine",
];
const templates = await Promise.all(
  templateNames.map((n) => read("export/templates/" + n + ".js.tpl")),
);
const bundle = strip(shared) + "\n" + templates.map(strip).join("\n");
assert(
  bundle.includes("async function loadSceneFont"),
  "export stripping preserves async",
);
assert.doesNotThrow(
  () => new Function(bundle),
  "actual helper/template bundle compiles as a classic script",
);
const data = {
  project: {
    name: "Director fixture",
    activeLevelId: "scene",
    levels: [
      {
        id: "scene",
        width: 8,
        height: 4,
        tileSize: 16,
        layers: [],
        entities: [],
        director: {
          version: 1,
          enabled: true,
          directions: [{ id: "p", time: 0, type: "pause", duration: 1 }],
        },
      },
    ],
  },
  atlas: { files: [], mapping: {} },
  tileSize: 16,
};
const html = buildHTMLGame(data, [], bundle);
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
  (m) => m[1],
);
assert(scripts.length);
for (const script of scripts)
  assert.doesNotThrow(
    () => new Function(script),
    "complete generated inline bootstrap compiles",
  );
const moduleSource = shared + "\n" + templates.slice(4).join("\n");
const result = spawnSync(process.execPath, ["--check", "--input-type=module"], {
  input: moduleSource,
  encoding: "utf8",
});
assert.equal(result.status, 0, result.stderr);
const game = spawnSync(process.execPath, ["--check", "--input-type=module"], {
  input: buildGameJS(data),
  encoding: "utf8",
});
assert.equal(game.status, 0, game.stderr);
console.log(
  "phase51-artifact: actual export stripping, self-contained complete script, modular engine bundle and bootstrap compile; async font loading preserved",
);

// Optional real generated game for the preview checker; remove after inspection.
if (process.argv.includes("--preview-fixture")) {
  const { writeFile } = await import("node:fs/promises");
  const { packageSceneFonts } = await import("../export/scene-packaging.js");
  const yaml = await read(
    "assets/tiles/Spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-1.yaml",
  );
  const mapping = {};
  for (const m of yaml.matchAll(/- name: (.+)\n    x: (\d+)\n    y: (\d+)/g))
    mapping[m[1]] = { ax: +m[2], ay: +m[3], aw: 16, ah: 16, atlasIndex: 0 };
  const png = await readFile(
    new URL(
      "../assets/tiles/Spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-1.png",
      import.meta.url,
    ),
  );
  const directions = [
    { id: "freeze", type: "freeze", time: 0 },
    {
      id: "pose1",
      type: "state",
      time: 0,
      duration: 5,
      actorId: "hero",
      state: "walk",
    },
    {
      id: "pose2",
      type: "state",
      time: 0,
      duration: 5,
      actorId: "friend",
      state: "idle",
    },
    {
      id: "move",
      type: "movement",
      time: 0,
      actorId: "hero",
      direction: "right",
      distance: 1.25,
      speed: 0.5,
    },
    {
      id: "speak",
      type: "speak",
      time: 0,
      duration: 5,
      actorId: "hero",
      styleId: "orange-3",
      fontId: "vt323",
      fontSize: 16,
      text: "A directed scene.\nOne and a quarter tiles.",
      position: "bottom",
      width: 240,
      height: 80,
      offsetX: 0,
      offsetY: 0,
    },
    { id: "pause", type: "pause", time: 3, duration: 2 },
    { id: "unfreeze", type: "unfreeze", time: 3 },
  ];
  const actor = (id, x, type) => ({
    id,
    type,
    subtype: "director_fixture",
    tileId: "Orange-1",
    x,
    y: 8,
    props: { animationPrefix: "fixture" },
  });
  const fixture = {
    tileSize: 16,
    editorZoom: 2,
    project: {
      id: "director-fixture",
      name: "Director fixture",
      activeLevelId: "scene",
      levels: [
        {
          id: "scene",
          width: 40,
          height: 15,
          tileSize: 16,
          name: "Scene",
          bgColor: "#272d49",
          layers: [],
          entities: [
            actor("hero", 3, "spawnpoint"),
            actor("friend", 10, "npc"),
          ],
          director: { version: 1, enabled: true, nextLevelId: "", directions },
        },
      ],
    },
    atlas: {
      files: ["data:image/png;base64," + png.toString("base64")],
      mapping,
    },
    entityAnimations: {
      fixture: { idle: ["Orange-1"], walk: ["Orange-2", "Orange-3"] },
    },
    fxAnimations: {},
    sounds: [],
    midiFiles: [],
  };
  await packageSceneFonts(
    fixture,
    async (p) =>
      new Uint8Array(await readFile(new URL("../" + p, import.meta.url))),
  );
  await writeFile(
    new URL("fixtures/phase51-preview.html", import.meta.url),
    buildHTMLGame(fixture, [], bundle).replace(
      "<head>",
      '<head><link rel="icon" href="data:,">',
    ),
  );
  await writeFile(
    new URL("fixtures/phase51-scene.json", import.meta.url),
    JSON.stringify(fixture.project.levels[0].director, null, 2),
  );
  console.log("Wrote optional standalone Director playback fixture.");
}
