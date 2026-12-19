/** Cross-document diagnostics; inactive drafts keep reference warnings, not export blockers. */
import {
  compileDirector,
  validateDirector,
  directorActorStates,
} from "./director.js";
import {
  sceneInterfaces,
  sceneFonts,
  sceneSpeechRect,
} from "./scene-assets.js";
import { getExportResolution } from "../export/export-resolution.js";
export function directorIssues(/** @type {any} */ mapData, { strictReferences = false } = {}) {
  const project = mapData?.project || mapData || {},
    /** @type {Array<any>} */ issues = [];
  const styles = new Map(sceneInterfaces(project).map((a) => [a.id, a]));
  const fonts = new Map(sceneFonts(project).map((a) => [a.id, a]));
  const sounds = new Set((mapData?.sounds || []).map((/** @type {any} */ a) => a.id));
  const music = new Set(
    (mapData?.midiFiles || [])
      .filter((/** @type {any} */ a) => a.type === "audio")
      .map((/** @type {any} */ a) => a.id),
  );
  const resolution = getExportResolution(
    project.exportZoom ?? mapData?.exportZoom,
  );
  const viewport = {
    width: resolution.worldWidth,
    height: resolution.worldHeight,
  };
  const levelIds = new Set((project.levels || []).map((/** @type {any} */ l) => l.id));
  for (const level of project.levels || []) {
    const scene = level.director;
    if (!scene) continue;
    const add = (
      /** @type {any} */ message,
      /** @type {any} */ directionId = undefined,
      { structural = false, reference = false, severity } = /** @type {{ structural?: boolean, reference?: boolean, severity?: string }} */ ({}),
    ) =>
      issues.push({
        severity:
          severity ||
          (structural || scene.enabled || (reference && strictReferences)
            ? "error"
            : "warning"),
        code: "director-invalid",
        levelId: level.id,
        directionId,
        message,
      });
    try {
      validateDirector(scene);
    } catch (error) {
      add(/** @type {any} */ (error).message, undefined, { structural: true });
      continue;
    }
    let compiled;
    try {
      compiled = compileDirector(scene);
    } catch (error) {
      add(/** @type {any} */ (error).message);
    }
    if (scene.enabled && level.cutsceneRecordingId)
      add(
        "Choose either Director playback or a recording cut scene for this level.",
      );
    if (scene.nextLevelId && !levelIds.has(scene.nextLevelId))
      add("Completion level is missing.", undefined, { reference: true });
    const actors = new Map((level.entities || []).map((/** @type {any} */ a) => [a.id, a]));
    for (const d of scene.directions) {
      const actor = actors.get(d.actorId),
        missing = (/** @type {any} */ message) => add(message, d.id, { reference: true });
      if (d.actorId && !actor) missing("Actor " + d.actorId + " is missing.");
      if (d.type === "state" && actor) {
        const frames = directorActorStates(actor, mapData?.entityAnimations)[
          d.state
        ];
        if (!Array.isArray(frames) || !frames.length)
          missing("Actor has no " + d.state + " state.");
      }
      if (d.type === "speak") {
        const style = styles.get(d.styleId);
        if (!style) missing("Interface " + d.styleId + " is missing.");
        if (!fonts.has(d.fontId)) missing("Font " + d.fontId + " is missing.");
        if (style)
          try {
            const box = sceneSpeechRect(
              {
                ...d,
                position: d.position === "actor" ? "bottom" : d.position,
              },
              style,
              viewport,
            );
            if (d.width > viewport.width || d.height > viewport.height)
              add(
                "Speak dimensions exceed the camera; playback clamps the box, never the font size.",
                d.id,
                { severity: "warning" },
              );
            if (
              d.text &&
              (box.height - 2 * style.padding < d.fontSize ||
                box.width <= 2 * style.padding)
            )
              add(
                "Speak content has less than one full glyph inside its padding at this camera/font size.",
                d.id,
                { severity: "warning" },
              );
          } catch (error) {
            add(/** @type {any} */ (error).message, d.id);
          }
      }
      if (
        d.type === "fx" &&
        !Object.hasOwn(mapData?.fxAnimations || {}, d.fxId)
      )
        missing("FX " + d.fxId + " is missing.");
      if (d.type === "sound" && !sounds.has(d.assetId))
        missing("Sound " + d.assetId + " is missing.");
      if (d.type === "music" && !music.has(d.assetId))
        missing("Playable audio music " + d.assetId + " is missing.");
    }
    /** @type {any[]} */
    let active = [];
    for (const d of compiled?.entries || []) {
      if (
        d.type !== "speak" ||
        d.end <= d.start ||
        d.position === "actor" ||
        !styles.has(d.styleId)
      )
        continue;
      let rect;
      try {
        rect = sceneSpeechRect(d, styles.get(d.styleId), viewport);
      } catch {
        continue;
      }
      active = active.filter((a) => a.end > d.start);
      const overlap = active.find(
        (a) =>
          rect.x < a.rect.x + a.rect.width &&
          a.rect.x < rect.x + rect.width &&
          rect.y < a.rect.y + a.rect.height &&
          a.rect.y < rect.y + rect.height,
      );
      if (overlap)
        add(
          "Simultaneous Speak boxes " +
            overlap.id +
            " and " +
            d.id +
            " overlap; adjust placement, offsets or timing. Stable script order draws the later box on top.",
          d.id,
          { severity: "warning" },
        );
      active.push({ id: d.id, end: d.end, rect });
    }
  }
  return issues;
}
