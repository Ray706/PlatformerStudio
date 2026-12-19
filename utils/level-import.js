/** Stage level-local IDs and project UI dependencies before any live mutation. */
import {
  assertDocumentBudget,
  assertProjectBudget,
  assertTileSizeBudget,
  documentDimensions,
} from "./document-schema.js";
import {
  BUILTIN_FONTS,
  BUILTIN_INTERFACES,
  canonicalInterfaceTile,
  sceneInterfaces,
  validateSceneAssets,
} from "./scene-assets.js";
import { directorIssues } from "./director-validation.js";

export function collectLevelUiAssets(/** @type {any} */ levels, assets = /** @type {any} */ ({})) {
  const styles = new Set(),
    fonts = new Set();
  for (const level of levels)
    for (const d of level.director?.directions || [])
      if (d.type === "speak") {
        styles.add(d.styleId);
        fonts.add(d.fontId);
      }
  return {
    interfaces: (assets.interfaces || []).filter((/** @type {any} */ a) => styles.has(a.id)),
    fonts: (assets.fonts || []).filter((/** @type {any} */ a) => fonts.has(a.id)),
  };
}
export function validateLevelImportBatch(/** @type {any} */ batch, /** @type {any} */ destination) {
  if (!batch || !Array.isArray(batch.levels) || !batch.levels.length)
    throw new Error("No levels selected for import.");
  const ids = new Set((destination.project.levels || []).map((/** @type {any} */ l) => l.id));
  const docs = [
    ...(destination.project.levels || []),
    ...(destination.overworld ? [destination.overworld] : []),
  ];
  for (const level of batch.levels) {
    if (!level?.id || ids.has(level.id) || !Array.isArray(level.layers))
      throw new Error("Invalid or colliding imported level ID.");
    ids.add(level.id);
    assertDocumentBudget(level.width, level.height, level.layers.length);
    assertTileSizeBudget(level.tileSize);
  }
  assertProjectBudget(
    [...docs, ...batch.levels].map((l) => ({
      width: l.width,
      height: l.height,
      layerCount: l.layers?.length || 0,
    })),
  );
  validateSceneAssets(batch.uiAssets);
  if (
    batch.activeLevelId &&
    !batch.levels.some((/** @type {any} */ l) => l.id === batch.activeLevelId)
  )
    throw new Error("Imported active level is missing.");
  const imported = new Set(batch.levels.map((/** @type {any} */ l) => l.id));
  const project = {
    ...destination.project,
    levels: [...destination.project.levels, ...batch.levels],
    uiAssets: batch.uiAssets,
  };
  const problems = directorIssues(
    { ...destination, project },
    { strictReferences: true },
  ).filter((i) => imported.has(i.levelId) && i.severity === "error");
  if (problems.length)
    throw new Error(
      "Import dependencies: " +
        problems
          .map((i) => (i.directionId || i.levelId) + ": " + i.message)
          .join(" "),
    );
  const wanted = new Set(
    batch.levels.flatMap((/** @type {any} */ l) =>
      (l.director?.directions || [])
        .filter((/** @type {any} */ d) => d.type === "speak")
        .map((/** @type {any} */ d) => d.styleId),
    ),
  );
  const known = new Set(destination.knownTileIds || []);
  for (const style of sceneInterfaces(project).filter((s) => wanted.has(s.id)))
    for (const id of Object.values(style.slots))
      if (!known.has(canonicalInterfaceTile(id)))
        throw new Error(
          "Interface tile " +
            id +
            " is missing. Import its sprites first, or import the complete project.",
        );
  return batch;
}
export function prepareLevelImport(
  /** @type {any} */ data,
  /** @type {any} */ selectedLevels,
  /** @type {any} */ destination,
  /** @type {any} */ ops,
) {
  const { remap, normalize, nextId } = ops;
  if (!Array.isArray(selectedLevels) || !selectedLevels.length)
    throw new Error("No levels selected for import.");
  // Preflight dimensions (including a required entity layer) before cloning/allocating grids.
  const docs = selectedLevels.map((l) => {
    if (!l || !Array.isArray(l.layers))
      throw new Error("Invalid map file: no map layers found.");
    const dims = documentDimensions(l, "level");
    const layerCount =
      l.layers.length +
      (l.layers.some((/** @type {any} */ a) => ["entity", "entities"].includes(a.type)) ? 0 : 1);
    assertDocumentBudget(dims.width, dims.height, layerCount);
    assertTileSizeBudget(Math.max(1, parseInt(l.tileSize, 10) || 32));
    return { ...dims, layerCount };
  });
  assertProjectBudget(
    [
      ...(destination.project.levels || []),
      ...(destination.overworld ? [destination.overworld] : []),
    ]
      .map((l) => ({
        width: l.width,
        height: l.height,
        layerCount: l.layers?.length || 0,
      }))
      .concat(docs),
  );
  const donorAssets = data.project?.uiAssets || data.uiAssets || {};
  /** @type {any} */
  const required = collectLevelUiAssets(selectedLevels, donorAssets);
  validateSceneAssets(required);
  /** @type {any} */
  const uiAssets = {
    interfaces: [...(destination.project.uiAssets?.interfaces || [])],
    fonts: [...(destination.project.uiAssets?.fonts || [])],
  };
  /** @type {any} */
  const maps = { interfaces: new Map(), fonts: new Map() };
  for (const kind of ["interfaces", "fonts"])
    for (const asset of required[kind]) {
      let id;
      const used = new Set([
        ...uiAssets[kind].map((/** @type {any} */ a) => a.id),
        ...(kind === "fonts" ? BUILTIN_FONTS : BUILTIN_INTERFACES).map(
          (a) => a.id,
        ),
      ]);
      do {
        id = nextId();
      } while (used.has(id));
      maps[kind].set(asset.id, id);
      uiAssets[kind].push({ ...asset, id });
    }
  // One level/actor ID remap across the selected batch preserves internal links.
  const wrapped = remap({ project: { levels: selectedLevels } });
  const levelIds = new Map(
    selectedLevels.map((l, i) => [l.id, wrapped.project.levels[i].id]),
  );
  const builtinStyles = new Set(BUILTIN_INTERFACES.map((a) => a.id)),
    builtinFonts = new Set(BUILTIN_FONTS.map((a) => a.id));
  const levels = wrapped.project.levels.map((/** @type {any} */ copy, /** @type {any} */ index) => {
    const original = selectedLevels[index];
    const actorIds = new Map(
      (original.entities || []).map((/** @type {any} */ actor, /** @type {any} */ i) => [
        actor.id,
        copy.entities[i].id,
      ]),
    );
    if (copy.director) {
      copy.director.nextLevelId =
        levelIds.get(original.director.nextLevelId) ||
        original.director.nextLevelId ||
        "";
      copy.director.directions.forEach((/** @type {any} */ d, /** @type {any} */ i) => {
        const source = original.director.directions[i];
        if (source.actorId && actorIds.has(source.actorId))
          d.actorId = actorIds.get(source.actorId);
        if (d.type === "speak") {
          /** @type {Array<[string, string, Set<string>]>} */
          /** @type {Array<[string, string, any]>} */
          const dependencyChecks = [
            ["interfaces", "styleId", builtinStyles],
            ["fonts", "fontId", builtinFonts],
          ];
          for (const [kind, key, builtins] of dependencyChecks) {
            if (!maps[kind].has(source[key]) && !builtins.has(source[key]))
              throw new Error(
                "Missing source " +
                  kind +
                  " dependency: " +
                  source[key] +
                  ". Import a complete project/map bundle.",
              );
            d[key] = maps[kind].get(source[key]) || source[key];
          }
        }
        // IDs in these registries are not level-local IDs.
        if (d.type === "fx") d.fxId = source.fxId;
        if (d.type === "sound" || d.type === "music")
          d.assetId = source.assetId;
      });
    }
    const level = normalize(copy, "level");
    if (!level.layers.some((/** @type {any} */ l) => ["entity", "entities"].includes(l.type)))
      level.layers.push({
        id: nextId(),
        name: "Entities",
        visible: true,
        type: "entity",
        solid: false,
        data: Array.from({ length: level.height }, () =>
          Array(level.width).fill(null),
        ),
        scrollSpeedX: 1,
        scrollSpeedY: 1,
        placementMode: "grid",
      });
    return level;
  });
  return validateLevelImportBatch({ levels, uiAssets }, destination);
}
