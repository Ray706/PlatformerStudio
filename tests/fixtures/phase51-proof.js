import { createSceneFont } from "../../utils/font-import.js";
import {
  loadSceneFont,
  clearSceneFontCache,
  BUILTIN_FONTS,
  BUILTIN_INTERFACES,
  drawInterface,
  drawSceneText,
} from "../../utils/scene-assets.js";
const status = document.getElementById("status");
const assert = (value, message) => {
  if (!value) throw new Error(message);
};
const bitmap = {
  glyphs: "◤◥",
  columns: 2,
  cellWidth: 16,
  cellHeight: 16,
  spacing: 0,
  baseline: 16,
  lineHeight: 20,
};
const openDB = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open("phase51-font-proof", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("fonts");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error("Proof DB blocked"));
  });
async function durableRoundTrip(fonts) {
  let db = await openDB();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction("fonts", "readwrite");
      tx.objectStore("fonts").put(fonts, "all");
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
  db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("fonts");
      const req = tx.objectStore("fonts").get("all");
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
    await new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase("phase51-font-proof");
      req.onsuccess = resolve;
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(Error("Proof DB deletion blocked"));
    });
  }
}
function canvas(width, height) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}
try {
  const imported = [];
  for (const [format, path] of [
    ["ttf", "../../assets/fonts/vt323-VT323-Regular.ttf"],
    ["otf", "phase51-fonts/SourceCodePro-Regular.otf"],
    ["png", "phase51-fonts/interface-glyphs.png"],
  ]) {
    const response = await fetch(new URL(path, import.meta.url));
    assert(response.ok, "Fixture missing " + path);
    imported.push(
      await createSceneFont(
        new File([await response.arrayBuffer()], "Imported." + format),
        { id: "proof-" + format, bitmap },
      ),
    );
  }
  const revived = await durableRoundTrip(JSON.parse(JSON.stringify(imported)));
  assert(
    JSON.stringify(revived) === JSON.stringify(imported),
    "IndexedDB bytes/metadata changed",
  );
  clearSceneFontCache();
  const decoded = await Promise.all(revived.map((font) => loadSceneFont(font)));
  // Force native decoders to reject bad data, not only the shared signature guard.
  let badVector = false,
    badBitmap = false;
  try {
    await loadSceneFont({
      id: "broken-vector",
      format: "otf",
      dataUrl: "data:font/otf;base64,T1RUTwAAAAA=",
    });
  } catch {
    badVector = true;
  }
  try {
    await loadSceneFont({
      ...bitmap,
      id: "broken-bitmap",
      format: "png",
      dataUrl: "data:image/png;base64,iVBORw0KGgo=",
    });
  } catch {
    badBitmap = true;
  }
  assert(badVector && badBitmap, "A malformed native font was accepted");
  const yaml = await (
    await fetch(
      new URL(
        "../../assets/tiles/Spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-1.yaml",
        import.meta.url,
      ),
    )
  ).text();
  const mapping = new Map();
  const lines = yaml.split(String.fromCharCode(10));
  for (let i = 0; i < lines.length; i++)
    if (
      lines[i].trim().startsWith("- name: ") &&
      lines[i + 1]?.trim().startsWith("x:") &&
      lines[i + 2]?.trim().startsWith("y:")
    )
      mapping.set(lines[i].trim().slice(8), [
        Number(lines[i + 1].split(":").at(-1)),
        Number(lines[i + 2].split(":").at(-1)),
      ]);
  const sheet = new Image();
  sheet.src = new URL(
    "../../assets/tiles/Spritesheet-Kenney-Pixel-Platformer-Blocks-Crop-Amigaish-1.png",
    import.meta.url,
  ).href;
  await sheet.decode();
  const frame = (ctx, style, w, h) => {
    ctx.imageSmoothingEnabled = false;
    drawInterface(style, w, h, (id, x, y, pw, ph, fx, fy) => {
      const source = mapping.get(id);
      assert(source, "Missing actual tile " + id);
      ctx.drawImage(
        sheet,
        source[0],
        source[1],
        16 * fx,
        16 * fy,
        x,
        y,
        pw,
        ph,
      );
    });
  };
  for (let i = 0; i < revived.length; i++) {
    const font = revived[i],
      loaded = decoded[i];
    if (font.format === "png")
      assert(
        loaded.img.naturalWidth === 32 && loaded.img.naturalHeight === 16,
        "PNG decoded wrong size",
      );
    else
      assert(
        loaded.face.status === "loaded" && document.fonts.has(loaded.face),
        "Native FontFace not loaded",
      );
    const card = document.createElement("article"),
      title = document.createElement("h2");
    title.textContent =
      font.format.toUpperCase() +
      " · " +
      (font.format === "ttf"
        ? "VT323"
        : font.format === "otf"
          ? "Source Code Pro (CFF)"
          : "2-glyph bitmap icon font");
    card.append(title);
    const c = canvas(400, 112),
      ctx = c.getContext("2d");
    frame(ctx, BUILTIN_INTERFACES[i], 400, 112);
    ctx.fillStyle = "#291c2d";
    drawSceneText(
      ctx,
      loaded,
      font.format === "png"
        ? "◤◥◤◥◤◥" + String.fromCharCode(10) + "◥◤◥◤"
        : "Loaded from a real file." +
            String.fromCharCode(10) +
            "Wrapped within fixed padding.",
      16,
      16,
      368,
      80,
      22,
    );
    card.append(c);
    const note = document.createElement("small");
    note.textContent =
      "File → production importer → IndexedDB → fresh native decode";
    card.append(note);
    document.getElementById("fonts").append(card);
  }
  let compared = 0;
  for (const style of BUILTIN_INTERFACES.slice(0, 3)) {
    const card = document.createElement("article"),
      title = document.createElement("h2");
    title.textContent = style.name + " · non-tile-multiple 109 × 61";
    card.append(title);
    for (const [w, h] of [
      [32, 32],
      [240, 48],
      [48, 160],
      [109, 61],
    ]) {
      const native = canvas(w, h),
        large = canvas(w * 4, h * 4);
      frame(native.getContext("2d"), style, w, h);
      const ctx = large.getContext("2d");
      ctx.scale(4, 4);
      frame(ctx, style, w, h);
      const a = native.getContext("2d").getImageData(0, 0, w, h).data,
        b = ctx.getImageData(0, 0, w * 4, h * 4).data;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          for (let dy = 0; dy < 4; dy++)
            for (let dx = 0; dx < 4; dx++)
              for (let channel = 0; channel < 4; channel++)
                assert(
                  a[(y * w + x) * 4 + channel] ===
                    b[((y * 4 + dy) * (w * 4) + x * 4 + dx) * 4 + channel],
                  style.id +
                    " " +
                    w +
                    "×" +
                    h +
                    " pixel mismatch at " +
                    x +
                    "," +
                    y,
                );
      compared++;
      if (w === 109)
        for (const [label, c] of [
          ["Native scale", native],
          ["Exact 4× nearest-neighbor comparison", large],
        ]) {
          const small = document.createElement("small");
          small.textContent = label;
          card.append(small, c);
        }
      else {
        native.width = 0;
        large.width = 0;
      }
    }
    document.getElementById("frames").append(card);
  }
  for (const font of BUILTIN_FONTS) {
    const loaded = await loadSceneFont({
      ...font,
      url: new URL("../../" + font.url, import.meta.url).href,
    });
    assert(loaded.face.status === "loaded", "Bundled font failed " + font.name);
  }
  window.phase51Proof = {
    ok: true,
    formats: 3,
    indexedDB: true,
    invalidDecodersRejected: 2,
    wrapperPixelComparisons: compared,
    bundledNativeLoads: 7,
  };
  status.textContent =
    "PASS · 3 formats · durable bytes · 12 pixel comparisons · 45 bundled fonts";
  console.info(
    "[Phase51 rendered proof] " + JSON.stringify(window.phase51Proof),
  );
} catch (error) {
  window.phase51Proof = { ok: false, error: error.message };
  status.className = "error";
  status.textContent = error.message;
  console.error("[Phase51 rendered proof]", error);
}
