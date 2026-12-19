import { createSceneFont } from "../utils/font-import.js";
/** Interfaces and Fonts palette sections; all persisted changes use state commands. */
import { html, useState, useEffect, useRef } from "../utils/vdom.js";
import { state, commit, nextId } from "./state.js";
import { events } from "../utils/events.js";
import {
  INTERFACE_SLOTS,
  BUILTIN_INTERFACES,
  BUILTIN_FONTS,
  sceneInterfaces,
  sceneFonts,
  drawInterface,
  loadSceneFont,
  drawSceneText,
  validateSceneAssets,
  canonicalInterfaceTile,
  pruneSceneFontCache,
} from "../utils/scene-assets.js";
// One lifecycle watcher, not one cache scan per preview canvas or tile stroke.
let previousFontAssets = state.project.uiAssets?.fonts;
const refreshFontOwnership = () => {
  const current = state.project.uiAssets?.fonts;
  if (current !== previousFontAssets) {
    previousFontAssets = current;
    pruneSceneFontCache(sceneFonts(state.project));
  }
};
events.on("map-changed", refreshFontOwnership);
events.on("project-loaded", refreshFontOwnership);
events.on("level-switched", refreshFontOwnership);
export function useSceneRefresh() {
  const [v, set] = useState(0);
  useEffect(() => {
    const f = () => set((x) => x + 1);
    const off = [
      "map-changed",
      "sprites-changed",
      "level-switched",
      "project-loaded",
    ].map((e) => events.on(e, f));
    return () => off.forEach((f) => f());
  }, []);
  return v;
}
export function drawEditorInterface(ctx, style, w, h) {
  const tiles = new Map();
  for (const s of state.sprites)
    for (const t of s.tiles || []) tiles.set(t.id, { s, t });
  ctx.imageSmoothingEnabled = false;
  return drawInterface(style, w, h, (id, x, y, pw, ph, fx, fy) => {
    const src = tiles.get(id);
    if (src?.s.img) {
      const { s, t } = src;
      ctx.drawImage(s.img, t.sx, t.sy, t.sw * fx, t.sh * fy, x, y, pw, ph);
    } else {
      ctx.fillStyle = "#ce4a82";
      ctx.fillRect(x, y, pw, ph);
    }
  });
}
export function InterfacePreview({
  style,
  width = 240,
  height = 96,
  text = "",
  fontId = "vt323",
  fontSize = 16,
}) {
  const ref = useRef(null);
  const revision = useSceneRefresh();
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const canvas = ref.current;
    if (!canvas || !style) return;
    const ctx = canvas.getContext("2d");
    const paint = (loaded) => {
      if (!live) return;
      try {
        const logicalWidth = Math.max(style.tileSize * 2, width);
        const logicalHeight = Math.max(style.tileSize * 2, height);
        const scale = Math.min(1, 512 / logicalWidth, 256 / logicalHeight);
        canvas.width = Math.ceil(logicalWidth * scale);
        canvas.height = Math.ceil(logicalHeight * scale);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        drawEditorInterface(ctx, style, logicalWidth, logicalHeight);
        ctx.fillStyle = "#291c2d";
        const pad = style.padding;
        drawSceneText(
          ctx,
          loaded,
          text,
          pad,
          pad,
          Math.max(1, logicalWidth - 2 * pad),
          Math.max(1, logicalHeight - 2 * pad),
          fontSize,
        );
      } catch (e) {
        setError(e.message);
      }
    };
    setError("");
    paint(null);
    if (text) {
      const font = sceneFonts(state.project).find((f) => f.id === fontId);
      if (font)
        loadSceneFont(font)
          .then(paint)
          .catch((e) => live && setError(e.message));
    }
    return () => {
      live = false;
    };
  }, [style, width, height, text, fontId, fontSize, revision]);
  return html`<div>
    <canvas
      ref=${ref}
      style="max-width:100%;height:auto;image-rendering:pixelated;display:block;margin:8px auto"
      aria-label="Interface preview"
    ></canvas
    >${error && html`<small role="status">${error}</small>`}
  </div>`;
}
function saveAssets(kind, items) {
  if (state.isProcessingAssets)
    throw new Error(
      "Assets are still loading; try again when loading finishes.",
    );
  const assets = {
    interfaces: state.project.uiAssets?.interfaces || [],
    fonts: state.project.uiAssets?.fonts || [],
    [kind]: items,
  };
  validateSceneAssets(assets);
  commit("UI_ASSETS_SET", assets);
  events.emit("map-changed");
}
export function InterfacesPanel() {
  useSceneRefresh();
  const [id, setId] = useState("orange-1"),
    [width, setWidth] = useState(240),
    [height, setHeight] = useState(96),
    [error, setError] = useState("");
  const items = sceneInterfaces(state.project),
    style = items.find((a) => a.id === id) || items[0];
  const update = (changes) => {
    try {
      const next = { ...style, ...changes };
      const list = (state.project.uiAssets?.interfaces || []).filter(
        (a) => a.id !== next.id,
      );
      saveAssets("interfaces", [...list, next]);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  };
  const tiles = state.sprites.flatMap((s) =>
    (s.tiles || [])
      .filter((t) => !t.hidden)
      .map((t) => ({ id: t.id, name: s.name + " · " + t.name })),
  );
  return html`<div class="scene-palette">
    <select
      aria-label="Interface style"
      value=${style.id}
      onChange=${(e) => setId(e.target.value)}
    >
      ${items.map((a) => html`<option value=${a.id}>${a.name}</option>`)}
    </select>
    <div class="scene-buttons">
      <button
        class="small-btn"
        onClick=${() => {
          const copy = { ...style, id: nextId(), name: style.name + " copy" };
          saveAssets("interfaces", [
            ...(state.project.uiAssets?.interfaces || []),
            copy,
          ]);
          setId(copy.id);
        }}
      >
        + Wrapper
      </button>
      <button
        class="small-btn"
        disabled=${!(state.project.uiAssets?.interfaces || []).some(
          (a) => a.id === style.id,
        )}
        onClick=${() => {
          if (
            (state.project.levels || []).some((l) =>
              l.director?.directions.some((d) => d.styleId === style.id),
            ) &&
            !BUILTIN_INTERFACES.some((a) => a.id === style.id)
          ) {
            setError(
              "Used by a Director Speak direction. Reassign it before deleting.",
            );
            return;
          }
          saveAssets(
            "interfaces",
            (state.project.uiAssets?.interfaces || []).filter(
              (a) => a.id !== style.id,
            ),
          );
          setId("orange-1");
        }}
      >
        Remove / reset
      </button>
    </div>
    <label
      >Name<input
        value=${style.name}
        onChange=${(e) => update({ name: e.target.value })}
    /></label>
    <div class="scene-grid">
      <label
        >Width (px)<input
          type="number"
          min="32"
          max="1024"
          value=${width}
          onChange=${(e) =>
            setWidth(Math.min(1024, Math.max(32, +e.target.value)))} /></label
      ><label
        >Height (px)<input
          type="number"
          min="32"
          max="512"
          value=${height}
          onChange=${(e) =>
            setHeight(Math.min(512, Math.max(32, +e.target.value)))} /></label
      ><label
        >Tile size<input
          type="number"
          min="1"
          max="128"
          value=${style.tileSize}
          onChange=${(e) => update({ tileSize: +e.target.value })} /></label
      ><label
        >Padding (px)<input
          type="number"
          min="0"
          max="512"
          value=${style.padding}
          onChange=${(e) => update({ padding: +e.target.value })}
      /></label>
    </div>
    <${InterfacePreview}
      style=${style}
      width=${width}
      height=${height}
      text="Dialogue preview"
    />
    <details>
      <summary>Nine tiles</summary>
      <datalist id="interface-tile-choices">
        ${tiles.map((t) => html`<option value=${t.id}>${t.name}</option>`)}
      </datalist>
      ${INTERFACE_SLOTS.map(
        (slot) =>
          html`<label
            >${slot.replace(/([A-Z])/g, " $1")}<input
              list="interface-tile-choices"
              value=${style.slots[slot]}
              onChange=${(e) => {
                if (
                  !tiles.some(
                    (t) => t.id === canonicalInterfaceTile(e.target.value),
                  )
                ) {
                  setError("Select an existing tile ID.");
                  return;
                }
                update({ slots: { ...style.slots, [slot]: e.target.value } });
              }}
          /></label>`,
      )}
    </details>
    ${INTERFACE_SLOTS.some(
      (k) => !tiles.some((t) => t.id === style.slots[k]),
    ) &&
    html`<p role="status">
      Some tiles are missing or still loading.
    </p>`}${error && html`<p role="alert">${error}</p>`}
  </div>`;
}
function FontSpecimen({ font }) {
  const ref = useRef(null),
    [error, setError] = useState("Loading…");
  useEffect(() => {
    let live = true;
    loadSceneFont(font)
      .then((loaded) => {
        if (!live) return;
        const c = ref.current,
          ctx = c.getContext("2d");
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.fillStyle = "#e9e6f3";
        drawSceneText(ctx, loaded, "Aa Bb 0123", 4, 8, 242, 48, 20);
        setError("");
      })
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [font]);
  return html`<div>
    <canvas
      ref=${ref}
      width="250"
      height="50"
      style="max-width:100%;background:#242333;image-rendering:pixelated"
    />${error && html`<small role="status">${error}</small>`}
  </div>`;
}
export function FontsPanel() {
  useSceneRefresh();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [meta, setMeta] = useState({
      glyphs: Array.from({ length: 95 }, (_, i) =>
        String.fromCharCode(i + 32),
      ).join(""),
      cellWidth: 8,
      cellHeight: 8,
      columns: 16,
      spacing: 0,
      baseline: 8,
      lineHeight: 10,
    }),
    [advances, setAdvances] = useState("{}");
  const input = useRef(null);
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    const project = state.project;
    try {
      const font = await createSceneFont(file, {
        id: nextId(),
        existingAssets: project.uiAssets,
        bitmap: file.name.toLowerCase().endsWith(".png")
          ? { ...meta, advances: JSON.parse(advances) }
          : {},
      });
      if (state.project !== project)
        throw new Error("Project changed during import; try again.");
      saveAssets("fonts", [...(state.project.uiAssets?.fonts || []), font]);
      setError("Imported " + font.name);
    } catch (err) {
      setError(err.message);
    } finally {
      pruneSceneFontCache(sceneFonts(state.project));
      setBusy(false);
    }
  };
  return html`<div class="scene-palette">
    <input
      ref=${input}
      type="file"
      accept=".ttf,.otf,.png"
      hidden
      onChange=${upload}
    /><button
      class="small-btn"
      disabled=${busy}
      onClick=${() => input.current.click()}
    >
      ${busy ? "Importing…" : "+ Import font"}
    </button>
    <details>
      <summary>PNG glyph settings</summary>
      <label
        >Glyph order<textarea
          value=${meta.glyphs}
          onChange=${(e) => setMeta({ ...meta, glyphs: e.target.value })}
        />
      </label>
      <div class="scene-grid">
        ${[
          "cellWidth",
          "cellHeight",
          "columns",
          "spacing",
          "baseline",
          "lineHeight",
        ].map(
          (k) =>
            html`<label
              >${k}<input
                type="number"
                min="0"
                value=${meta[k]}
                onChange=${(e) => setMeta({ ...meta, [k]: +e.target.value })}
            /></label>`,
        )}
      </div>
      <label
        >Glyph advances (JSON)<textarea
          value=${advances}
          onChange=${(e) => setAdvances(e.target.value)}
        />
      </label>
    </details>
    ${error && html`<p role="status">${error}</p>`}
    ${sceneFonts(state.project).map(
      (font) =>
        html`<div class="scene-card" key=${font.id}>
          <strong>${font.name}</strong
          ><small> ${font.format.toUpperCase()}</small
          ><${FontSpecimen} font=${font} />${!BUILTIN_FONTS.some(
            (f) => f.id === font.id,
          ) &&
          html`<button
            class="small-btn"
            onClick=${() => {
              if (
                state.project.levels.some((l) =>
                  l.director?.directions.some((d) => d.fontId === font.id),
                )
              ) {
                setError(
                  "Font is used by a Speak direction. Reassign it first.",
                );
                return;
              }
              saveAssets(
                "fonts",
                (state.project.uiAssets?.fonts || []).filter(
                  (f) => f.id !== font.id,
                ),
              );
            }}
          >
            Delete
          </button>`}
        </div>`,
    )}
  </div>`;
}
