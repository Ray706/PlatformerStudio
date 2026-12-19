/** Vertical Director authoring, using actor IDs and commit-backed scene replacements. */
import { html, useState, useRef } from "../utils/vdom.js";
import { state, commit, nextId } from "./state.js";
import { events } from "../utils/events.js";
import { importModuleFrom } from "../utils/module-loader.js";
import {
  DIRECTOR_ACTIONS,
  DIRECTOR_DIRECTIONS,
  compileDirector,
  validateDirector,
  directorDependencies,
  directorActorStates,
  directorDuration,
  remapDirectorScript,
} from "../utils/director.js";
import { sceneInterfaces, sceneFonts } from "../utils/scene-assets.js";
import { directorIssues } from "../utils/director-validation.js";
import { useSceneRefresh, InterfacePreview } from "./scene-assets-panel.js";
const captions = {
  state: "Actor state",
  movement: "Movement",
  speak: "Speak",
  pause: "Pause",
  freeze: "Freeze player input",
  unfreeze: "Unfreeze player input",
  fx: "Spawn visual effect",
  sound: "Play sound",
  music: "Play music",
};
function downloadScene(scene) {
  const data = { ...scene, dependencies: directorDependencies(scene) };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "direction-script.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function DirectorPanel() {
  useSceneRefresh();
  const [error, setError] = useState(""),
    [pending, setPending] = useState(null),
    [mapping, setMapping] = useState({}),
    [expandedId, setExpandedId] = useState("");
  const file = useRef(null);
  const scene = state.map.director || {
    version: 1,
    enabled: false,
    nextLevelId: "",
    directions: [],
  };
  const assets = {
    project: state.project,
    entityAnimations: state.entityAnimations,
    fxAnimations: state.fxAnimations,
    sounds: state.sounds,
    midiFiles: state.midiFiles,
  };
  const issues = directorIssues({
    ...assets,
    project: {
      ...state.project,
      levels: state.project.levels.map((l) =>
        l.id === state.map.id ? { ...state.map, director: scene } : l,
      ),
    },
  }).filter((i) => i.levelId === state.map.id);
  let compiled;
  try {
    compiled = compileDirector(scene);
  } catch (e) {
    /* reported by diagnostics */
  }
  const save = (next) => {
    try {
      if (state.isProcessingAssets)
        throw new Error(
          "Assets are still loading; try again when loading finishes.",
        );
      validateDirector(next);
      commit("DIRECTOR_SET", next);
      events.emit("map-changed");
      setError("");
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  };
  const edit = (id, changes) =>
    save({
      ...scene,
      directions: scene.directions.map((d) =>
        d.id === id ? { ...d, ...changes } : d,
      ),
    });
  const actors = state.map.entities || [];
  const defaults = (type) => ({
    type,
    actorId: ["state", "movement", "speak"].includes(type)
      ? actors[0]?.id
      : undefined,
    ...(type === "state"
      ? { state: "idle", duration: 1 }
      : type === "movement"
        ? { direction: "right", distance: 1, speed: 1 }
        : type === "speak"
          ? {
              duration: 3,
              text: "Hello!",
              position: "bottom",
              styleId: "orange-1",
              width: 240,
              height: 80,
              fontId: "vt323",
              fontSize: 16,
              offsetX: 0,
              offsetY: 0,
            }
          : type === "pause"
            ? { duration: 1 }
            : type === "fx"
              ? {
                  fxId: Object.keys(state.fxAnimations || {})[0] || "",
                  duration: 1,
                  x: 0,
                  y: 0,
                }
              : ["sound", "music"].includes(type)
                ? {
                    assetId:
                      (type === "sound"
                        ? state.sounds
                        : state.midiFiles.filter((m) => m.type === "audio"))[0]
                        ?.id || "",
                  }
                : {}),
  });
  const field = (d, key, label, options) =>
    html`<label
      >${label}${options
        ? html`<select
            aria-label=${label}
            value=${d[key] || ""}
            onChange=${(e) => edit(d.id, { [key]: e.target.value })}
          >
            <option value="">Choose…</option>
            ${options.map(
              (o) => html`<option value=${o.id}>${o.name || o.id}</option>`,
            )}
          </select>`
        : html`<input
            aria-label=${label}
            value=${d[key] ?? ""}
            onChange=${(e) => edit(d.id, { [key]: e.target.value })}
          />`}</label
    >`;
  const number = (d, key, label, min = 0, max = 86400) =>
    html`<label
      >${label}<input
        aria-label=${label}
        type="number"
        step="any"
        min=${min}
        max=${max}
        value=${d[key] ?? 0}
        onChange=${(e) => edit(d.id, { [key]: Number(e.target.value) })}
    /></label>`;
  const remapped = () => {
    return remapDirectorScript(pending, mapping);
  };
  const importFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      if (f.size > 2 * 1024 * 1024) throw new Error("Script exceeds 2 MiB.");
      const parsed = JSON.parse(await f.text());
      validateDirector(parsed);
      compileDirector(parsed);
      setPending(parsed);
      setMapping({});
      setError("");
    } catch (err) {
      setError(err.message);
    }
  };
  return html`<div class="tab-container director-view">
    <div class="tab-header">
      <h2>Animation Director</h2>
      <span>${state.map.name}</span>
    </div>
    <div class="scene-buttons">
      <label
        ><input
          type="checkbox"
          checked=${scene.enabled}
          onChange=${(e) => save({ ...scene, enabled: e.target.checked })}
        />
        Director level</label
      ><label
        >After scene<select
          value=${scene.nextLevelId || ""}
          onChange=${(e) => save({ ...scene, nextLevelId: e.target.value })}
        >
          <option value="">Resume this level</option>
          ${state.project.levels
            .filter((l) => l.id !== state.map.id)
            .map((l) => html`<option value=${l.id}>${l.name}</option>`)}
        </select></label
      >
      <button
        class="small-btn"
        disabled=${!scene.enabled || issues.some((i) => i.severity === "error")}
        onClick=${async () => {
          const { previewGame } = await importModuleFrom(
            import.meta.url,
            "../export/exporter.js",
            "Game preview",
          );
          previewGame({ director: true });
        }}
      >
        Play scene
      </button>
      <button class="small-btn" onClick=${() => downloadScene(scene)}>
        Export script</button
      ><button class="small-btn" onClick=${() => file.current.click()}>
        Import script</button
      ><input
        ref=${file}
        type="file"
        accept=".json"
        hidden
        onChange=${importFile}
      />
    </div>
    <p class="scene-note">
      Times are seconds. Pause delays later rows. State actions are animation
      poses; Movement supplies displacement in tiles.
    </p>
    ${error && html`<p role="alert">${error}</p>`}
    ${issues.length > 0 &&
    html`<details open>
      <summary>${issues.length} scene issue(s)</summary>
      ${issues.map(
        (i) =>
          html`<p role="status">${i.directionId || "Scene"}: ${i.message}</p>`,
      )}
    </details>`}
    ${pending &&
    html`<div class="scene-card">
      <strong>Import reference mapping</strong>${Object.entries(
        directorDependencies(pending),
      ).map(([kind, ids]) => {
        const key = kind;
        const options = {
          actors: actors.map((a) => ({
            id: a.id,
            name: a.name || a.subtype || a.id,
          })),
          interfaces: sceneInterfaces(state.project),
          fonts: sceneFonts(state.project),
          fx: Object.keys(state.fxAnimations || {}).map((id) => ({ id })),
          sounds: state.sounds,
          music: state.midiFiles.filter((a) => a.type === "audio"),
          levels: state.project.levels,
        }[kind];
        return ids.map(
          (id) =>
            html`<label
              >${kind}: ${id}<select
                value=${mapping[key + ":" + id] || id}
                onChange=${(e) =>
                  setMapping({ ...mapping, [key + ":" + id]: e.target.value })}
              >
                <option value=${id}>Keep ${id}</option>
                ${options.map(
                  (a) => html`<option value=${a.id}>${a.name || a.id}</option>`,
                )}
              </select></label
            >`,
        );
      })}
      <div class="scene-buttons">
        <button
          class="small-btn"
          onClick=${() => {
            const s = remapped();
            const problems = directorIssues(
              {
                ...assets,
                project: {
                  ...state.project,
                  levels: state.project.levels.map((l) =>
                    l.id === state.map.id ? { ...state.map, director: s } : l,
                  ),
                },
              },
              { strictReferences: true },
            ).filter(
              (i) => i.levelId === state.map.id && i.severity === "error",
            );
            if (problems.length) {
              setError(problems.map((p) => p.message).join(" "));
              return;
            }
            if (save(s)) setPending(null);
          }}
        >
          Replace scene</button
        ><button class="small-btn" onClick=${() => setPending(null)}>
          Cancel
        </button>
      </div>
    </div>`}
    <ol class="director-list">
      ${scene.directions.map((d, index) => {
        const actor = actors.find((a) => a.id === d.actorId),
          states = directorActorStates(actor, state.entityAnimations),
          effective = compiled?.entries.find((e) => e.id === d.id);
        return html`<li class="scene-card" key=${d.id}>
          <details
            open=${expandedId === d.id}
            onToggle=${(e) => {
              const open = e.currentTarget.open;
              setExpandedId((current) =>
                open ? d.id : current === d.id ? "" : current,
              );
            }}
          >
            <summary>
              <b>${d.time}s</b> · ${captions[d.type]} ·
              ${actor?.name || actor?.subtype || ""}${effective &&
              effective.start !== d.time
                ? " → " + effective.start + "s"
                : ""}
            </summary>
            ${expandedId === d.id &&
            html`<div class="scene-buttons">
                ${number(d, "time", "Time (s)")}<label
                  >Action<select
                    value=${d.type}
                    onChange=${(e) =>
                      edit(d.id, { ...defaults(e.target.value) })}
                  >
                    ${DIRECTOR_ACTIONS.map(
                      (type) =>
                        html`<option value=${type}>${captions[type]}</option>`,
                    )}
                  </select></label
                >${["state", "movement", "speak", "fx"].includes(d.type) &&
                field(
                  d,
                  "actorId",
                  d.type === "fx" ? "Actor (optional)" : "Actor",
                  actors.map((a) => ({
                    id: a.id,
                    name: a.name || a.subtype || a.type,
                  })),
                )}
              </div>
              <div class="scene-grid">
                ${["state", "speak", "pause", "fx"].includes(d.type) &&
                number(d, "duration", "Duration (s)")}
                ${d.type === "state" &&
                html`<label
                  >State<select
                    value=${d.state}
                    onChange=${(e) => edit(d.id, { state: e.target.value })}
                  >
                    ${[
                      ...new Set([
                        "walk",
                        "run",
                        "jump",
                        "dash",
                        "stomp",
                        "crouch",
                        ...Object.keys(states),
                      ]),
                    ].map(
                      (s) =>
                        html`<option value=${s} disabled=${!states[s]?.length}>
                          ${s}${!states[s]?.length ? " (not available)" : ""}
                        </option>`,
                    )}
                  </select></label
                >`}
                ${d.type === "movement" &&
                html`${field(
                    d,
                    "direction",
                    "Direction",
                    Object.keys(DIRECTOR_DIRECTIONS).map((id) => ({ id })),
                  )}${number(
                    d,
                    "distance",
                    "Distance (tiles)",
                    0,
                    100000,
                  )}${number(d, "speed", "Speed (tiles/s)", 0, 10000)}<output
                    >${Number.isFinite(directorDuration(d))
                      ? directorDuration(d).toFixed(3)
                      : "—"}
                    s</output
                  >`}
                ${d.type === "speak" &&
                html`${field(
                  d,
                  "position",
                  "Position",
                  ["top", "bottom", "center", "actor"].map((id) => ({ id })),
                )}${field(
                  d,
                  "styleId",
                  "Box style",
                  sceneInterfaces(state.project),
                )}${field(
                  d,
                  "fontId",
                  "Font",
                  sceneFonts(state.project),
                )}${number(d, "width", "Width (px)", 32, 4096)}${number(
                  d,
                  "height",
                  "Height (px)",
                  32,
                  4096,
                )}${number(d, "fontSize", "Font size (px)", 1, 256)}${number(
                  d,
                  "offsetX",
                  "Offset X (px)",
                  -100000,
                  100000,
                )}${number(d, "offsetY", "Offset Y (px)", -100000, 100000)}`}
                ${d.type === "fx" &&
                html`${field(
                  d,
                  "fxId",
                  "Effect",
                  Object.keys(state.fxAnimations || {}).map((id) => ({ id })),
                )}${number(d, "x", "X (tiles)", -100000, 100000)}${number(
                  d,
                  "y",
                  "Y (tiles)",
                  -100000,
                  100000,
                )}`}
                ${["music", "sound"].includes(d.type) &&
                field(
                  d,
                  "assetId",
                  d.type === "music" ? "Music" : "Sound",
                  d.type === "music"
                    ? state.midiFiles.filter((a) => a.type === "audio")
                    : state.sounds,
                )}
              </div>
              ${d.type === "speak" &&
              html`<label
                  >Text<textarea
                    rows="3"
                    value=${d.text}
                    onChange=${(e) => edit(d.id, { text: e.target.value })}
                  /></label
                ><${InterfacePreview}
                  style=${sceneInterfaces(state.project).find(
                    (s) => s.id === d.styleId,
                  )}
                  width=${d.width}
                  height=${d.height}
                  text=${d.text}
                  fontId=${d.fontId}
                  fontSize=${d.fontSize}
                />`}
              <div class="scene-buttons">
                <button
                  class="small-btn"
                  aria-label="Move direction up"
                  disabled=${index === 0}
                  onClick=${() => {
                    const dirs = [...scene.directions];
                    [dirs[index - 1], dirs[index]] = [
                      dirs[index],
                      dirs[index - 1],
                    ];
                    save({ ...scene, directions: dirs });
                  }}
                >
                  ↑</button
                ><button
                  class="small-btn"
                  aria-label="Move direction down"
                  disabled=${index === scene.directions.length - 1}
                  onClick=${() => {
                    const dirs = [...scene.directions];
                    [dirs[index + 1], dirs[index]] = [
                      dirs[index],
                      dirs[index + 1],
                    ];
                    save({ ...scene, directions: dirs });
                  }}
                >
                  ↓</button
                ><button
                  class="small-btn"
                  onClick=${() =>
                    save({
                      ...scene,
                      directions: scene.directions.filter((a) => a.id !== d.id),
                    })}
                >
                  Delete
                </button>
              </div>`}
          </details>
        </li>`;
      })}
    </ol>
    <button
      class="small-btn accent"
      disabled=${scene.directions.length >= 2000}
      onClick=${() => {
        const id = nextId();
        if (
          save({
            ...scene,
            directions: [
              ...scene.directions,
              {
                id,
                time: scene.directions.at(-1)?.time || 0,
                type: "pause",
                duration: 1,
              },
            ],
          })
        )
          setExpandedId(id);
      }}
    >
      + Direction
    </button>
  </div>`;
}
