/** Production font-file staging; publishes no project/history mutation. */
import { readImageDimensions } from "./image-header.js";
import { validateSceneAssets, loadSceneFont } from "./scene-assets.js";
/**
 * @param {any} file
 * @param {any} [options]
 */
export async function createSceneFont(
  file,
  { id, bitmap = {}, existingAssets = {}, decode = loadSceneFont } = /** @type {any} */ ({}),
) {
  if (!file || file.size > 8 * 1024 * 1024)
    throw new Error("Font file exceeds 8 MiB.");
  const format = file.name.split(".").pop().toLowerCase();
  if (!["ttf", "otf", "png"].includes(format))
    throw new Error("Choose TTF, OTF or PNG.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > 8 * 1024 * 1024)
    throw new Error("Font file exceeds 8 MiB.");
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const dataUrl =
    "data:" +
    (format === "png" ? "image/png" : "font/" + format) +
    ";base64," +
    btoa(binary);
  /** @type {any} */
  const font = {
    ...(format === "png" ? bitmap : {}),
    id,
    name: file.name.replace(/[.][^.]+$/, ""),
    format,
    dataUrl,
  };
  validateSceneAssets({
    ...existingAssets,
    fonts: [...(existingAssets.fonts || []), font],
  });
  if (format === "png") {
    const dims = await readImageDimensions(
      new Blob([bytes], { type: "image/png" }),
    );
    if (
      !dims ||
      dims.width > 4096 ||
      dims.height > 4096 ||
      font.columns * font.cellWidth > dims.width ||
      Math.ceil([...font.glyphs].length / font.columns) * font.cellHeight >
        dims.height
    )
      throw new Error("Glyph grid exceeds bitmap bounds (max 4096×4096).");
  }
  await decode(font);
  return font;
}

export const IMPORT_FONT_DECODE_CONCURRENCY = 2;

/**
 * Native probe for one staged font. FontFace and Image parse the bytes, and the
 * result is discarded: nothing reaches document.fonts or the scene font cache,
 * so a refused import leaves no runtime residue.
 */
/** @param {any} font */
export async function nativeDecodeFont(font) {
  if (font.format === "png") {
    const img = new Image();
    img.src = font.dataUrl;
    await img.decode();
    if (
      font.columns * font.cellWidth > img.naturalWidth ||
      Math.ceil([...font.glyphs].length / font.columns) * font.cellHeight >
        img.naturalHeight
    )
      throw new Error("Glyph grid exceeds bitmap bounds.");
    return;
  }
  const face = new FontFace(
    "PSProbe",
    "url(" + JSON.stringify(font.dataUrl) + ")",
    { weight: String(font.weight || 400) },
  );
  await face.load();
}

/**
 * Decode every incoming font natively before a bulk import publishes anything.
 * Decodes run with bounded concurrency. A failure stops new starts, lets in-flight
 * probes settle, and throws, so the caller never commits a partial batch.
 */
/**
 * @param {any[] | null | undefined} fonts
 * @param {any} [options]
 */
export async function verifyImportedFonts(
  fonts,
  {
    decode = nativeDecodeFont,
    concurrency = IMPORT_FONT_DECODE_CONCURRENCY,
    isCurrent = /** @type {() => boolean} */ (() => true),
  } = {},
) {
  const pending = [...(fonts || [])];
  /** @type {{ font: any, error: any }[]} */
  const failures = [];
  const worker = async () => {
    while (pending.length && !failures.length) {
      const font = pending.shift();
      try {
        await decode(font);
      } catch (error) {
        failures.push({ font, error });
      }
    }
  };
  await Promise.all(
    Array.from(
      { length: Math.min(Math.max(1, concurrency), pending.length) },
      worker,
    ),
  );
  if (failures.length) {
    const { font, error } = failures[0];
    throw new Error(
      'Font "' +
        (font.name || font.id) +
        '" could not be decoded (' +
        (error?.message || error) +
        "). Nothing was imported.",
    );
  }
  if (!isCurrent())
    throw new Error("Project changed while fonts were checked; select the file again.");
}
