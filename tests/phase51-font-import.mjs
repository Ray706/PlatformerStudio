import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createSceneFont,
  verifyImportedFonts,
} from "../utils/font-import.js";
const meta = {
  glyphs: "◤◥",
  columns: 2,
  cellWidth: 16,
  cellHeight: 16,
  spacing: 0,
  baseline: 16,
  lineHeight: 20,
};
for (const [format, path] of [
  ["ttf", "assets/fonts/vt323-VT323-Regular.ttf"],
  ["otf", "tests/fixtures/phase51-fonts/SourceCodePro-Regular.otf"],
  ["png", "tests/fixtures/phase51-fonts/interface-glyphs.png"],
]) {
  const bytes = await readFile(new URL("../" + path, import.meta.url));
  let decoded = false;
  const font = await createSceneFont(
    new File([bytes], "Imported." + format.toUpperCase()),
    {
      id: "font-" + format,
      bitmap: meta,
      decode: async (staged) => {
        decoded = true;
        assert.equal(staged.format, format);
      },
    },
  );
  assert(decoded);
  assert.deepEqual(JSON.parse(JSON.stringify(font)), font);
  assert.equal(
    Buffer.from(font.dataUrl.split(",")[1], "base64").compare(bytes),
    0,
  );
}
await assert.rejects(
  createSceneFont(new File(["bad"], "bad.ttf"), { id: "bad" }),
  /signature/,
);
await assert.rejects(
  createSceneFont(
    {
      name: "huge.otf",
      size: 8 * 1024 * 1024 + 1,
      arrayBuffer() {
        throw Error("must not read");
      },
    },
    { id: "huge" },
  ),
  /8 MiB/,
);
const png = await readFile(
  new URL("fixtures/phase51-fonts/interface-glyphs.png", import.meta.url),
);
await assert.rejects(
  createSceneFont(new File([png], "bad.png"), {
    id: "grid",
    bitmap: { ...meta, columns: 3 },
    decode: async () => {
      throw Error("must not decode invalid grid");
    },
  }),
  /bounds/,
);
// PR52.13 bulk gate: every incoming font is probed before publish. Node has no FontFace,
// so the native probe is injected here; the browser probe is exercised in the preview.
const real = [];
for (const [format, path] of [
  ["ttf", "assets/fonts/vt323-VT323-Regular.ttf"],
  ["otf", "tests/fixtures/phase51-fonts/SourceCodePro-Regular.otf"],
  ["png", "tests/fixtures/phase51-fonts/interface-glyphs.png"],
]) {
  const bytes = await readFile(new URL("../" + path, import.meta.url));
  real.push(
    await createSceneFont(new File([bytes], "Bulk." + format.toUpperCase()), {
      id: "bulk-" + format,
      bitmap: meta,
      decode: async () => {},
    }),
  );
}
const labelled = (id, font) => ({ ...font, id });
const fiveFonts = [
  labelled("a", real[0]),
  labelled("b", real[1]),
  labelled("c", real[2]),
  labelled("d", real[0]),
  labelled("e", real[1]),
];
{
  let active = 0, peak = 0, decoded = 0;
  await verifyImportedFonts(fiveFonts, {
    decode: async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 2));
      active--;
      decoded++;
    },
  });
  assert.equal(decoded, 5);
  assert(peak <= 2, "concurrency bound: " + peak);
  assert.equal(active, 0);
}
{
  let active = 0, started = 0;
  await assert.rejects(
    verifyImportedFonts(fiveFonts, {
      decode: async (font) => {
        started++;
        active++;
        await new Promise((r) => setTimeout(r, font.id === "b" ? 1 : 8));
        active--;
        if (font.id === "b") throw Error("truncated");
      },
    }),
    /"Bulk" could not be decoded \(truncated\)\. Nothing was imported\./,
  );
  assert.equal(active, 0, "in-flight probes settle before the refusal");
  assert(started < fiveFonts.length, "no new probes start after a failure");
}
await assert.rejects(
  verifyImportedFonts(fiveFonts, {
    decode: async () => {},
    isCurrent: () => false,
  }),
  /Project changed while fonts were checked/,
);
await verifyImportedFonts([], { decode: async () => assert.fail("no fonts") });
console.log(
  "phase51-font-import: bulk probe bounds concurrency, settles in-flight decodes on a late failure, and refuses a project change before publish",
);
console.log(
  "phase51-font-import: actual TTF/CFF-OTF/PNG bytes staged by production helper, durable roundtrip, exact byte/grid limits and decode-before-publish contract passed; Node codec is explicitly injected",
);
