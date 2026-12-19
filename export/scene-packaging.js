/** Embed only referenced bundled fonts; custom fonts already carry durable bytes. */
import { sceneFonts, sceneInterfaces } from "../utils/scene-assets.js";
import { narrativeStyleRefs } from "../utils/narrative-style.js";
export function referencedSceneStyles(project) {
  const ids = new Set(
    (project.levels || [])
      .filter((l) => l.director?.enabled)
      .flatMap((l) =>
        (l.director?.directions || [])
          .filter((d) => d.type === "speak")
          .map((d) => d.styleId),
      ),
  );
  for (const id of narrativeStyleRefs(project.levels).styleIds) ids.add(id);
  return sceneInterfaces(project).filter((s) => ids.has(s.id));
}
export async function packageSceneFonts(
  mapData,
  read = async (path) => {
    const r = await fetch(path);
    if (!r.ok) throw new Error("Missing bundled font asset: " + path);
    return new Uint8Array(await r.arrayBuffer());
  },
) {
  const project = mapData.project,
    ids = new Set(
      (project.levels || [])
        .filter((l) => l.director?.enabled)
        .flatMap((l) =>
          (l.director?.directions || [])
            .filter((d) => d.type === "speak")
            .map((d) => d.fontId),
        ),
    );
  for (const id of narrativeStyleRefs(project.levels).fontIds) ids.add(id);
  const title = mapData.startScreenConfig;
  if (title?.enabled) {
    const f = sceneFonts(project).find((f) => f.name === title.fontFamily);
    if (f) ids.add(f.id);
  }
  const custom = (project.uiAssets?.fonts || []).filter((font) =>
    ids.has(font.id),
  );
  for (const font of sceneFonts(project).filter((f) => ids.has(f.id))) {
    if (font.dataUrl) continue;
    const bytes = await read(font.url);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192)
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const license = new TextDecoder().decode(await read(font.license));
    custom.push({
      ...font,
      url: undefined,
      dataUrl: "data:font/ttf;base64," + btoa(binary),
      licenseText: license,
    });
  }
  project.uiAssets = { ...(project.uiAssets || {}), fonts: custom };
  return mapData;
}
