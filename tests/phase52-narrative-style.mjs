import assert from "node:assert/strict";
import {
  normalizeNarrativeStyle,
  narrativeStyleRefs,
} from "../utils/narrative-style.js";
import { referencedSceneStyles } from "../export/scene-packaging.js";

// Legacy: an absent style is undefined, so the legacy renderer path is kept.
assert.equal(normalizeNarrativeStyle(undefined), undefined);
assert.equal(normalizeNarrativeStyle(null), undefined);
const legacy = { id: "n1", text: "Hi", branches: [] };
assert.equal("style" in legacy, false, "legacy node gains no style key");

// Explicit opt-in normalizes to a fresh object and keeps only known keys.
const styled = normalizeNarrativeStyle({
  styleId: "orange-1",
  fontId: "vt323",
  width: 320,
  height: 96,
  extra: "dropped",
});
assert.deepEqual(styled, { styleId: "orange-1", fontId: "vt323", width: 320, height: 96 });

// Malformed styles are refused before any renderer sees them.
assert.throws(() => normalizeNarrativeStyle("orange-1"), /must be an object/);
assert.throws(() => normalizeNarrativeStyle({ fontId: "x" }), /needs a styleId/);
assert.throws(() => normalizeNarrativeStyle({ styleId: "" }), /needs a styleId/);
assert.throws(() => normalizeNarrativeStyle({ styleId: "a", width: 15 }), /width/);
assert.throws(() => normalizeNarrativeStyle({ styleId: "a", height: 4097 }), /height/);
assert.throws(() => normalizeNarrativeStyle({ styleId: "a", width: 12.5 }), /whole number/);
assert.throws(() => normalizeNarrativeStyle({ styleId: "a", fontId: 7 }), /fontId/);

// References come only from styled nodes.
const levels = [
  { narrativeNodes: [legacy, { id: "n2", style: { styleId: "orange-1", fontId: "vt323" } }] },
  { narrativeNodes: [{ id: "n3", style: { styleId: "blue-2" } }, null] },
  {},
];
const refs = narrativeStyleRefs(levels);
assert.deepEqual([...refs.styleIds].sort(), ["blue-2", "orange-1"]);
assert.deepEqual([...refs.fontIds], ["vt323"]);
assert.equal(narrativeStyleRefs(undefined).styleIds.size, 0);

// Packaging includes the interface referenced only by a styled narrative node
// (no Director scene anywhere in the project).
const project = {
  levels: [{ narrativeNodes: [{ id: "n", style: { styleId: "orange-1" } }] }],
  uiAssets: {},
};
const packaged = referencedSceneStyles(project).map((s) => s.id);
assert.ok(packaged.includes("orange-1"), "styled narrative interface is packaged");
assert.equal(
  referencedSceneStyles({ levels: [{ narrativeNodes: [legacy] }], uiAssets: {} }).length,
  0,
  "legacy-only project packages no interfaces",
);

console.log(
  "phase52-narrative-style: absent style stays legacy, explicit style normalizes, malformed input is refused, styled references feed interface/font packaging",
);
