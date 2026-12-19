/** Phase 51: shared nine-slice assets and font metrics. Also bundled into HTML games. */
export const INTERFACE_SLOTS = [
  "topLeft",
  "topCenter",
  "topRight",
  "middleLeft",
  "middleCenter",
  "middleRight",
  "bottomLeft",
  "bottomCenter",
  "bottomRight",
];
const orangeFrame = (/** @type {any} */ n) => {
  /** @type {Record<string, string>} */
  const names = {
    28: "Top-Left",
    29: "Top-Middle",
    30: "Top-Right",
    31: "Top-Left",
    32: "Top-Middle",
    33: "Top-Right",
    34: "Top-Left",
    35: "Top-Middle",
    36: "Top-Right",
    37: "Middle-Left",
    38: "Center",
    39: "Middle-Right",
    40: "Middle-Left",
    42: "Middle-Right",
    43: "Middle-Left",
    45: "Middle-Right",
    46: "Bottom-Right",
    47: "Bottom-Middle",
    48: "Bottom-Right",
    49: "Bottom-Right",
    50: "Bottom-Middle",
    51: "Bottom-Right",
    52: "Bottom-Left",
    53: "Bottom-Middle",
    54: "Bottom-Right",
  };
  return "Orange-" + n + "-" + names[n];
};
const INTERFACE_PATTERNS = [
  [28, 29, 30, 37, 38, 39, 46, 47, 48],
  [31, 32, 33, 40, 38, 42, 49, 50, 51],
  [34, 35, 36, 43, 38, 45, 52, 53, 54],
];
// All four colour families inspected in docs/phase51-interface-contact.png.
export const BUILTIN_INTERFACES = [
  "Orange",
  "Yellow",
  "Greyish",
  "FlatBluish",
].flatMap((color) =>
  INTERFACE_PATTERNS.map((frames, i) => ({
    id: color.toLowerCase() + "-" + (i + 1),
    name: color + " " + (i + 1),
    source: "Kenney Pixel Platformer Edits",
    tileSize: 16,
    padding: 16,
    slots: Object.fromEntries(
      INTERFACE_SLOTS.map((key, j) => [
        key,
        orangeFrame(frames[j]).replace("Orange-", color + "-"),
      ]),
    ),
  })),
);
const OFL_FONTS = [
  ["pixelifysans", "Pixelify Sans", "PixelifySans[wght].ttf"],
  ["pressstart2p", "Press Start 2P", "PressStart2P-Regular.ttf"],
  ["vt323", "VT323", "VT323-Regular.ttf"],
  ["silkscreen", "Silkscreen", "Silkscreen-Regular.ttf"],
  ["tiny5", "Tiny5", "Tiny5[BLED,JITT,ROND,wdth,wght].ttf"],
  ["micro5", "Micro5", "Micro5-Regular.ttf"],
  ["bytesized", "Bytesized", "Bytesized-Regular.ttf"],
].map(([id, name, file]) => ({
  id,
  name,
  format: "ttf",
  url: "assets/fonts/" + id + "-" + file,
  license: "assets/fonts/" + id + "-OFL.txt",
  weight: 400,
}));
const DUKES_LICENSE = "assets/fonts/dukes-CC0.txt";
const DUKES_FONTS = [
  ["chonky-chippers", "Chonky Chippers Chonkier V3", "ChonkyChippersChonkierV3.otf"],
  ["chonky-chippers-2", "Chonky Chippers Chonkier V3 2", "ChonkyChippersChonkierV3_2.otf"],
  ["dubba-classic", "Dubba Classic", "DubbaClassicColorVariableWidth.otf"],
  ["tilt-flat-outlined", "Tilt Flat Outlined", "TiltSlightlyBlockier16x16FlatOutlined.otf"],
  ["tilt-dithered-outlined", "Tilt Dithered Outlined", "TiltSlightlyBlockier16x16OutlinedDithered.otf"],
  ["retros-caps-smooth", "Retros Caps Smooth Outline", "RetrosCapsSmoothLinesOutline.otf"],
  ["retros-caps-v2", "Retros Caps v2", "RetrosCapsv2.otf"],
].map(([id, name, file]) => ({
  id,
  name,
  format: "otf",
  url: "assets/fonts/" + id + "-" + file,
  license: DUKES_LICENSE,
  weight: 400,
}));
const KENNEY_LICENSE = "assets/fonts/kenney-CC0.txt";
const KENNEY_FONTS = [
  ["kenney-blocks", "Kenney Blocks", "kenney-blocks-KenneyBlocks.ttf"],
  ["kenney-future", "Kenney Future", "kenney-future-KenneyFuture.ttf"],
  ["kenney-future-narrow", "Kenney Future Narrow", "kenney-future-narrow-KenneyFutureNarrow.ttf"],
  ["kenney-high", "Kenney High", "kenney-high-KenneyHigh.ttf"],
  ["kenney-high-square", "Kenney High Square", "kenney-high-square-KenneyHighSquare.ttf"],
  ["kenney-mini", "Kenney Mini", "kenney-mini-KenneyMini.ttf"],
  ["kenney-mini-square", "Kenney Mini Square", "kenney-mini-square-KenneyMiniSquare.ttf"],
  ["kenney-mini-square-mono", "Kenney Mini Square Mono", "kenney-mini-square-mono-KenneyMiniSquareMono.ttf"],
  ["kenney-pixel", "Kenney Pixel", "kenney-pixel-KenneyPixel.ttf"],
  ["kenney-pixel-square", "Kenney Pixel Square", "kenney-pixel-square-KenneyPixelSquare.ttf"],
  ["kenney-rocket", "Kenney Rocket", "kenney-rocket-KenneyRocket.ttf"],
  ["kenney-rocket-square", "Kenney Rocket Square", "kenney-rocket-square-KenneyRocketSquare.ttf"],
].map(([id, name, file]) => ({
  id,
  name,
  format: "ttf",
  url: "assets/fonts/" + file,
  license: KENNEY_LICENSE,
  weight: 400,
}));
const BITMAP_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=,./<>?[]\\{}|`~;:'\"";
const BITMAP_FONTS = [
  ["bitmap-retros-caps-v2", "Retros Caps v2 Bitmap", "retros-caps-v2-bitmap-Retros_Caps_v2-map.png", 9, 13, 11],
  ["bitmap-tall-bold-v3", "Tall Bold v3 Bitmap", "tall-bold-v3-bitmap-Tall_Bold_v3-map.png", 8, 15, 13],
  ["bitmap-retros-caps-smooth-outline", "Retros Caps Smooth Outline Bitmap", "retros-caps-smooth-outline-bitmap-Retros_Caps_Smooth_Lines_Outline-map.png", 20, 20, 20],
  ["bitmap-fripple-v3-outline-caps", "Fripple v3 Outline Caps Bitmap", "fripple-v3-outline-caps-bitmap-Fripple_v3_Outline_3_Caps-map.png", 11, 15, 13],
  ["bitmap-tilt-flat-outlined", "Tilt Flat Outlined Bitmap", "tilt-flat-outlined-bitmap-Tilt_Slightly_Blockier_16x16_Flat_Outlined-map.png", 20, 20, 20],
  ["bitmap-tilt-v3-black", "Tilt v3 Black Bitmap", "tilt-v3-black-bitmap-Tilt_Slightly_Blockier_16x16_v3_Black-map.png", 16, 21, 17],
].map(([id, name, file, cellWidth, cellHeight, baseline]) => ({
  id,
  name,
  format: "png",
  url: "assets/fonts/" + file,
  license: DUKES_LICENSE,
  glyphs: BITMAP_GLYPHS,
  columns: 16,
  cellWidth,
  cellHeight,
  spacing: 0,
  baseline,
  lineHeight: cellHeight,
}));
function bitmapFont(id, name, file, cellWidth, cellHeight, baseline, advances) {
  return {
    id,
    name,
    format: "png",
    url: "assets/fonts/" + file,
    license: DUKES_LICENSE,
    glyphs: BITMAP_GLYPHS,
    columns: 16,
    cellWidth,
    cellHeight,
    spacing: 0,
    baseline,
    lineHeight: cellHeight,
    ...(advances ? { advances } : {}),
  };
}
const BITMAP_FONTS_2 = [
  bitmapFont("bitmap-tilt-dithered-color", "Tilt Dithered Color Bitmap", "tilt-dithered-color-bitmap-Tilt_Slightly_Blockier_16x16_Dithered_Color_-map.png", 20, 21, 21),
  bitmapFont("bitmap-thickly-aa-v2", "Thickly Aa v2 Bitmap", "thickly-aa-cc0-v2-bitmap-Thickly_Aa_CC0_v2-map.png", 8, 14, 11),
  bitmapFont("bitmap-burbl-aa-v2", "Burbl Aa v2 Bitmap", "burbl-aa-cc0-v2-bitmap-Burbl_Aa_CC0_v2-map.png", 8, 14, 11),
  bitmapFont("bitmap-widler-thickler-v3", "Widler Thickler v3 Bitmap", "widler-cc0-thickler-v3-bitmap-Widler_CC0_Thickler_v3-map.png", 9, 17, 13),
  bitmapFont("bitmap-very-small", "Very Small Bitmap", "very-small-cc0-bitmap-Very_Small_CC0-map.png", 5, 9, 7),
  bitmapFont("bitmap-simple-variable-width-v2", "Simple Variable Width v2 Bitmap", "simple-variable-width-v2-bitmap-Simple_Variable_Width_v2-map.png", 8, 14, 11, {A:6,B:7,C:6,D:7,E:6,F:6,G:6,H:5,I:5,J:7,K:6,L:5,M:7,N:7,O:6,P:6,Q:7,R:7,S:6,T:7,U:7,V:5,W:7,X:7,Y:5,Z:5,a:7,b:7,c:5,d:8,e:6,f:5,g:7,h:7,i:5,j:5,k:6,l:4,m:7,n:5,o:6,p:6,q:8,r:5,s:6,t:6,u:7,v:5,w:7,x:5,y:5,z:6,"0":6,"1":5,"2":5,"3":5,"4":5,"5":5,"6":5,"7":5,"8":6,"9":6,"!":2,"@":8,"#":7,"$":7,"%":8,"^":7,"&":7,"*":6,"(":6,")":6,"_":8,"+":7,"-":6,"=":8,",":2,".":2,"/":8,"<":5,">":5,"?":5,"[":5,"]":5,"\u005c":6,"{":5,"}":5,"|":1,"\u0060":3,"~":8,";":2,":":2,"'":2,"\u0022":6}),
  bitmapFont("bitmap-tilt-v4-color", "Tilt v4 Color Bitmap", "tilt-v4-color-bitmap-Tilt_Slightly_Blockier_16x16_v4_Color_-map.png", 16, 21, 17, {"0":12,"1":12,",":8,".":8,"(":10,")":10,"<":12,">":12,"\u005c":14,"|":8,"\u0060":10,";":8,":":8,"'":8}),
];
const DUKES_BITMAP_ADVANCES = {
  "bitmap-chonky-chippers-v4-color-variable": {
    "B": 7,
    "C": 6,
    "D": 7,
    "E": 6,
    "F": 7,
    "K": 7,
    "R": 7,
    "S": 6,
    "a": 7,
    "b": 6,
    "c": 7,
    "d": 7,
    "e": 7,
    "f": 7,
    "g": 7,
    "h": 7,
    "i": 6,
    "j": 7,
    "k": 7,
    "l": 6,
    "o": 7,
    "p": 6,
    "r": 7,
    "s": 6,
    "t": 7,
    "v": 7,
    "z": 7,
    "0": 5,
    "1": 6,
    "2": 7,
    "3": 7,
    "4": 7,
    "5": 7,
    "6": 7,
    "7": 7,
    "8": 7,
    "9": 7,
    "!": 6,
    "$": 7,
    "%": 7,
    "^": 5,
    "*": 7,
    "(": 5,
    ")": 5,
    "-": 6,
    "=": 6,
    ",": 5,
    ".": 4,
    "<": 6,
    ">": 6,
    "?": 6,
    "[": 7,
    "]": 7,
    "|": 4,
    "`": 5,
    ";": 4,
    ":": 4,
    "'": 4,
    "\"": 7
  },
  "bitmap-dubba-classic-color-variable": {
    "0": 6,
    "1": 7,
    "2": 7,
    "3": 7,
    "5": 7,
    "7": 7,
    "9": 7,
    "!": 4,
    "#": 7,
    "$": 7,
    "^": 7,
    "&": 6,
    "(": 6,
    ")": 6,
    ",": 4,
    ".": 2,
    "?": 7,
    "|": 4,
    "`": 3,
    ";": 4,
    ":": 4,
    "'": 4
  },
  "bitmap-tilt-green-circuits": {
    "0": 14,
    "1": 14,
    "(": 12,
    ")": 12,
    ",": 10,
    ".": 10,
    "<": 14,
    ">": 14,
    "\\": 16,
    "|": 10,
    "`": 12,
    ";": 10,
    ":": 10,
    "'": 10
  },
  "bitmap-tilt-outline-color": {
    "0": 14,
    "1": 14,
    "(": 12,
    ")": 12,
    ",": 10,
    ".": 10,
    "<": 14,
    ">": 14,
    "\\": 16,
    "|": 10,
    "`": 12,
    ";": 10,
    ":": 10,
    "'": 10
  },
  "bitmap-tilt-outline-red": {
    "0": 14,
    "1": 14,
    "(": 12,
    ")": 12,
    ",": 10,
    ".": 10,
    "<": 14,
    ">": 14,
    "\\": 16,
    "|": 10,
    "`": 12,
    ";": 10,
    ":": 10,
    "'": 10
  }
};
const BITMAP_FONTS_3 = [
  bitmapFont("bitmap-burble-simple-3d-color", "Burble Simple 3D Color Bitmap", "burble-simple-3d-color-bitmap-Burble_Simple_3D_Color-map.png", 9, 14, 11),
  bitmapFont("bitmap-chonky-chippers-v4-color-variable", "Chonky Chippers v4 Color Variable Bitmap", "chonky-chippers-chonkier-v4-color-variable-bitmap-Chonky_Chippers_Chonkier_V4_Color_Variable_-map.png", 8, 14, 11, {"B": 7, "C": 6, "D": 7, "E": 6, "F": 7, "K": 7, "R": 7, "S": 6, "a": 7, "b": 6, "c": 7, "d": 7, "e": 7, "f": 7, "g": 7, "h": 7, "i": 6, "j": 7, "k": 7, "l": 6, "o": 7, "p": 6, "r": 7, "s": 6, "t": 7, "v": 7, "z": 7, "0": 5, "1": 6, "2": 7, "3": 7, "4": 7, "5": 7, "6": 7, "7": 7, "8": 7, "9": 7, "!": 6, "$": 7, "%": 7, "^": 5, "*": 7, "(": 5, ")": 5, "-": 6, "=": 6, ",": 5, ".": 4, "<": 6, ">": 6, "?": 6, "[": 7, "]": 7, "|": 4, "`": 5, ";": 4, ":": 4, "'": 4, "\"": 7}),
  bitmapFont("bitmap-dubba-classic-color-variable", "Dubba Classic Color Variable Width Bitmap", "dubba-classic-color-variable-width-bitmap-Dubba_Classic_Color_Variable_Width_-map.png", 8, 16, 14, {"0": 6, "1": 7, "2": 7, "3": 7, "5": 7, "7": 7, "9": 7, "!": 4, "#": 7, "$": 7, "^": 7, "&": 6, "(": 6, ")": 6, ",": 4, ".": 2, "?": 7, "|": 4, "`": 3, ";": 4, ":": 4, "'": 4}),
  bitmapFont("bitmap-tilt-green-circuits", "Tilt Green Circuits Bitmap", "tilt-green-circuits-bitmap-Tilt_Green_Circuits-map.png", 18, 32, 28, {"0": 14, "1": 14, "(": 12, ")": 12, ",": 10, ".": 10, "<": 14, ">": 14, "\\": 16, "|": 10, "`": 12, ";": 10, ":": 10, "'": 10}),
  bitmapFont("bitmap-tilt-outline-color", "Tilt Outline Color Bitmap", "tilt-slightly-blockier-16x16-outline-color-bitmap-Tilt_Slightly_Blockier_16x16_Outline_Color_-map.png", 18, 18, 18, {"0": 14, "1": 14, "(": 12, ")": 12, ",": 10, ".": 10, "<": 14, ">": 14, "\\": 16, "|": 10, "`": 12, ";": 10, ":": 10, "'": 10}),
  bitmapFont("bitmap-tilt-outline-red", "Tilt Outline Red Bitmap", "tilt-slightly-blockier-16x16-outline-red-bitmap-Tilt_Slightly_Blockier_16x16_Outline_Red_-map.png", 18, 18, 18, {"0": 14, "1": 14, "(": 12, ")": 12, ",": 10, ".": 10, "<": 14, ">": 14, "\\": 16, "|": 10, "`": 12, ";": 10, ":": 10, "'": 10}),
];
export const BUILTIN_FONTS = [...OFL_FONTS, ...DUKES_FONTS, ...KENNEY_FONTS, ...BITMAP_FONTS, ...BITMAP_FONTS_2, ...BITMAP_FONTS_3];
function sceneAssetMerge(/** @type {any} */ defaults, /** @type {any} */ custom) {
  const byId = new Map(defaults.map((/** @type {any} */ a) => [a.id, a]));
  for (const a of custom || []) byId.set(a.id, a);
  return [...byId.values()];
}
export function sceneInterfaces(/** @type {any} */ project) {
  return sceneAssetMerge(BUILTIN_INTERFACES, project?.uiAssets?.interfaces).map(
    (style) => {
      if (
        !Object.values(style.slots || {}).some(
          (id) => canonicalInterfaceTile(id) !== id,
        )
      )
        return style;
      return {
        ...style,
        slots: Object.fromEntries(
          Object.entries(style.slots).map(([slot, id]) => [
            slot,
            canonicalInterfaceTile(id),
          ]),
        ),
      };
    },
  );
}
export function sceneFonts(/** @type {any} */ project) {
  return sceneAssetMerge(BUILTIN_FONTS, project?.uiAssets?.fonts);
}
export function canonicalInterfaceTile(/** @type {any} */ id) {
  return String(id || "").replace(
    "Orange-48-Bttom-Right",
    "Orange-48-Bottom-Right",
  );
}
export function nineSliceLayout(/** @type {any} */ style, /** @type {any} */ width, /** @type {any} */ height) {
  const s = Math.max(1, Number(style.tileSize) || 16),
    w = Math.max(2 * s, Number(width) || 2 * s),
    h = Math.max(2 * s, Number(height) || 2 * s);
  if (!Number.isFinite(w + h) || w > 4096 || h > 4096)
    throw new Error("Interface size must be at most 4096 pixels.");
  if (Math.ceil(w / s) * Math.ceil(h / s) > 65536)
    throw new Error(
      "Interface exceeds 65,536 tile patches. Increase tile size or reduce dimensions.",
    );
  const patches = [];
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++) {
      const x = col === 0 ? 0 : col === 1 ? s : w - s,
        y = row === 0 ? 0 : row === 1 ? s : h - s;
      const bw = col === 1 ? w - 2 * s : s,
        bh = row === 1 ? h - 2 * s : s;
      for (let dy = 0; dy < bh; dy += s)
        for (let dx = 0; dx < bw; dx += s)
          patches.push({
            tileId: canonicalInterfaceTile(
              style.slots[INTERFACE_SLOTS[row * 3 + col]],
            ),
            x: x + dx,
            y: y + dy,
            w: Math.min(s, bw - dx),
            h: Math.min(s, bh - dy),
            size: s,
          });
    }
  return { width: w, height: h, patches };
}
/** drawTile takes (tileId,x,y,width,height,sourceFractionX,sourceFractionY). */
export function drawInterface(/** @type {any} */ style, /** @type {any} */ width, /** @type {any} */ height, /** @type {any} */ drawTile) {
  const layout = nineSliceLayout(style, width, height);
  for (const p of layout.patches)
    drawTile(p.tileId, p.x, p.y, p.w, p.h, p.w / p.size, p.h / p.size);
  return layout;
}
export const MAX_BITMAP_FONT_PIXELS = 16_777_216; // 64 MiB nominal RGBA across a document.
export function validateSceneAssets(/** @type {any} */ assets) {
  if (!assets || typeof assets !== "object")
    throw new Error("Invalid interface/font asset collection.");
  let bitmapPixels = 0;
  for (const kind of ["interfaces", "fonts"]) {
    const list = assets[kind] || [];
    if (!Array.isArray(list) || list.length > 128)
      throw new Error("At most 128 " + kind + " assets are allowed.");
    const ids = new Set();
    for (const a of list) {
      if (
        !a ||
        typeof a.id !== "string" ||
        !a.id ||
        ids.has(a.id) ||
        typeof a.name !== "string"
      )
        throw new Error("Invalid or duplicate " + kind + " ID.");
      ids.add(a.id);
      if (kind === "interfaces") {
        if (
          !Number.isInteger(a.tileSize) ||
          a.tileSize < 1 ||
          a.tileSize > 128 ||
          !Number.isFinite(a.padding) ||
          a.padding < 0 ||
          a.padding > 512
        )
          throw new Error("Invalid interface tile size or padding.");
        if (
          INTERFACE_SLOTS.some(
            (k) => typeof a.slots?.[k] !== "string" || !a.slots[k],
          )
        )
          throw new Error("Assign all nine interface tiles.");
      } else {
        if (!["ttf", "otf", "png"].includes(a.format))
          throw new Error("Font format must be TTF, OTF or PNG.");
        if (
          typeof a.dataUrl !== "string" ||
          !/^data:(font\/|application\/|image\/png)[^,]*;base64,/.test(
            a.dataUrl,
          ) ||
          a.dataUrl.length > 12 * 1024 * 1024
        )
          throw new Error(
            "Custom fonts require embedded data (maximum 8 MiB per file).",
          );
        const encoded = a.dataUrl.slice(a.dataUrl.indexOf(",") + 1);
        if (
          !encoded.length ||
          encoded.length % 4 ||
          !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)
        )
          throw new Error("Invalid embedded font base64 data.");
        const byteLength =
          (encoded.length / 4) * 3 -
          (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
        if (byteLength > 8 * 1024 * 1024)
          throw new Error("Font file exceeds 8 MiB.");
        const header = atob(encoded.slice(0, Math.min(encoded.length, 16)));
        const signature =
          a.format === "png"
            ? header.startsWith(
                String.fromCharCode(137) +
                  "PNG" +
                  String.fromCharCode(13, 10, 26, 10),
              )
            : a.format === "otf"
              ? header.startsWith("OTTO")
              : header.startsWith(String.fromCharCode(0, 1, 0, 0)) ||
                header.startsWith("true");
        if (!signature)
          throw new Error(
            "Invalid " + a.format.toUpperCase() + " font signature.",
          );
        if (a.format === "png") {
          validateBitmapFont(a);
          const png = atob(encoded.slice(0, Math.min(encoded.length, 44)));
          if (png.length < 24 || png.slice(12, 16) !== "IHDR")
            throw new Error("Invalid PNG font dimensions header.");
          const u32 = (/** @type {any} */ offset) =>
            [0, 1, 2, 3].reduce(
              (n, i) => n * 256 + png.charCodeAt(offset + i),
              0,
            );
          const width = u32(16),
            height = u32(20);
          if (
            !width ||
            !height ||
            width > 4096 ||
            height > 4096 ||
            a.columns * a.cellWidth > width ||
            Math.ceil([...a.glyphs].length / a.columns) * a.cellHeight > height
          )
            throw new Error(
              "Glyph grid exceeds bitmap bounds (max 4096×4096).",
            );
          bitmapPixels += width * height;
          if (bitmapPixels > MAX_BITMAP_FONT_PIXELS)
            throw new Error(
              "Bitmap fonts exceed the aggregate 16,777,216-pixel document budget (64 MiB nominal RGBA).",
            );
        }
      }
    }
  }
  if (JSON.stringify(assets).length > 24 * 1024 * 1024)
    throw new Error("Interface/font assets exceed the 24 MiB document budget.");
  return assets;
}
export function validateBitmapFont(/** @type {any} */ a) {
  for (const k of ["cellWidth", "cellHeight", "columns", "lineHeight"])
    if (!Number.isInteger(a[k]) || a[k] < 1 || a[k] > 4096)
      throw new Error(
        "Bitmap " + k + " must be a positive integer (maximum 4096).",
      );
  if (
    typeof a.glyphs !== "string" ||
    !a.glyphs.length ||
    a.glyphs.length > 4096 ||
    new Set([...a.glyphs]).size !== [...a.glyphs].length
  )
    throw new Error("Supply a unique character for each bitmap glyph.");
  if (
    !Number.isFinite(a.spacing) ||
    a.spacing < 0 ||
    a.spacing > 128 ||
    !Number.isFinite(a.baseline) ||
    a.baseline < 0 ||
    a.baseline > a.cellHeight
  )
    throw new Error("Invalid bitmap spacing or baseline.");
  if (
    a.advances &&
    (typeof a.advances !== "object" ||
      Object.values(a.advances).some(
        (v) => !Number.isFinite(v) || v < 0 || v > 4096,
      ))
  )
    throw new Error("Invalid per-glyph advances.");
}
const sceneFontCache = new Map();
const sceneLoadedFonts = new Map();
export function getLoadedSceneFont(/** @type {any} */ font) {
  return sceneLoadedFonts.get(font.id + ":" + (font.dataUrl || font.url));
}
export async function loadSceneFont(/** @type {any} */ font) {
  const source = font.dataUrl || font.url,
    key = font.id + ":" + source;
  if (sceneFontCache.has(key)) return sceneFontCache.get(key);
  const loading = (async () => {
    if (font.format === "png") {
      validateBitmapFont(font);
      const img = new Image();
      img.src = source;
      await img.decode();
      if (
        img.width > 4096 ||
        img.height > 4096 ||
        font.columns * font.cellWidth > img.width ||
        Math.ceil([...font.glyphs].length / font.columns) * font.cellHeight >
          img.height
      )
        throw new Error("Glyph grid exceeds bitmap bounds (max 4096×4096).");
      return {
        font,
        img,
        glyphIndices: new Map(
          [...font.glyphs].map((char, index) => [char, index]),
        ),
      };
    }
    const family =
      "PSFont_" +
      [...font.id].map((char) => char.codePointAt(0).toString(16)).join("_");
    const face = new FontFace(family, "url(" + JSON.stringify(source) + ")", {
      weight: String(font.weight || 400),
    });
    await face.load();
    /** @type {any} */ (document.fonts).add(face);
    return { font, family, face };
  })();
  sceneFontCache.set(key, loading);
  try {
    const loaded = await loading;
    if (sceneFontCache.get(key) === loading) sceneLoadedFonts.set(key, loaded);
    return loaded;
  } catch (e) {
    if (sceneFontCache.get(key) === loading) sceneFontCache.delete(key);
    throw e;
  }
}
export function clearSceneFontCache() {
  for (const p of sceneFontCache.values())
    p.then((/** @type {any} */ v) => {
      if (v.face) /** @type {any} */ (document.fonts).delete(v.face);
    }).catch(() => {});
  sceneFontCache.clear();
  sceneLoadedFonts.clear();
}
export function sceneGlyphWidth(/** @type {any} */ ctx, /** @type {any} */ loaded, /** @type {any} */ char, /** @type {any} */ size) {
  if (loaded?.img)
    return (
      (((loaded.font.advances?.[char] ?? loaded.font.cellWidth) +
        loaded.font.spacing) *
        size) /
      loaded.font.cellHeight
    );
  ctx.font =
    size +
    "px " +
    (loaded?.family ? JSON.stringify(loaded.family) : "monospace");
  return ctx.measureText(char).width;
}
export function wrapSceneText(/** @type {any} */ ctx, /** @type {any} */ loaded, /** @type {any} */ text, /** @type {any} */ size, /** @type {any} */ width) {
  const lines = [];
  let line = "",
    advance = 0;
  for (const char of String(text)) {
    if (char === "\n") {
      lines.push(line);
      line = "";
      advance = 0;
      continue;
    }
    const w = sceneGlyphWidth(ctx, loaded, char, size);
    if (line && advance + w > width) {
      lines.push(line);
      line = "";
      advance = 0;
    }
    line += char;
    advance += w;
  }
  lines.push(line);
  return lines;
}
export function drawSceneText(/** @type {any} */ ctx, /** @type {any} */ loaded, /** @type {any} */ text, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ width, /** @type {any} */ height, /** @type {any} */ size) {
  const lineHeight = loaded?.img
    ? (loaded.font.lineHeight * size) / loaded.font.cellHeight
    : size * 1.25;
  const lines = wrapSceneText(ctx, loaded, text, size, width);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.textBaseline = "alphabetic";
  ctx.imageSmoothingEnabled = false;
  lines.forEach((line, row) => {
    if (row * lineHeight >= height) return;
    let dx = x;
    const dy = y + row * lineHeight;
    for (const char of line) {
      const advance = sceneGlyphWidth(ctx, loaded, char, size);
      if (loaded?.img) {
        const f = loaded.font,
          index = loaded.glyphIndices?.get(char) ?? [...f.glyphs].indexOf(char);
        if (index >= 0)
          ctx.drawImage(
            loaded.img,
            (index % f.columns) * f.cellWidth,
            Math.floor(index / f.columns) * f.cellHeight,
            f.cellWidth,
            f.cellHeight,
            dx,
            dy + size - (f.baseline * size) / f.cellHeight,
            (f.cellWidth * size) / f.cellHeight,
            size,
          );
        else if (char !== " ")
          ctx.strokeRect(dx, dy, Math.max(1, advance - 1), size);
      } else ctx.fillText(char, dx, dy + size);
      dx += advance;
    }
  });
  ctx.restore();
  return lines;
}

/** Release font faces belonging to replaced/deleted projects; keep current asset identities. */
export function pruneSceneFontCache(/** @type {any} */ fonts) {
  const keep = new Set(
    fonts.map((/** @type {any} */ font) => font.id + ":" + (font.dataUrl || font.url)),
  );
  for (const [key, pending] of sceneFontCache)
    if (!keep.has(key)) {
      sceneFontCache.delete(key);
      sceneLoadedFonts.delete(key);
      pending
        .then((/** @type {any} */ loaded) => {
          if (loaded.face) /** @type {any} */ (document.fonts).delete(loaded.face);
        })
        .catch(() => {});
    }
}

/** Shared screen-safe geometry: never clip or scale a wrapper's native corners. */
export function sceneSpeechRect(
  /** @type {any} */ entry,
  /** @type {any} */ style,
  /** @type {any} */ viewport,
  /** @type {any} */ actor = undefined,
  camera = { x: 0, y: 0 },
  tileSize = 16,
) {
  const { width: vw, height: vh } = viewport,
    minimum = style.tileSize * 2;
  if (vw < minimum || vh < minimum)
    throw new Error(
      "Direction " +
        entry.id +
        ": interface " +
        style.id +
        " needs at least " +
        minimum +
        "×" +
        minimum +
        " world pixels; increase Export Zoom or choose smaller corner tiles.",
    );
  const width = Math.min(vw, Math.max(minimum, entry.width)),
    height = Math.min(vh, Math.max(minimum, entry.height));
  let x = (vw - width) / 2 + entry.offsetX;
  let y =
    (entry.position === "top"
      ? 8
      : entry.position === "center"
        ? (vh - height) / 2
        : vh - height - 8) + entry.offsetY;
  if (entry.position === "actor") {
    x =
      actor.x +
      (actor.w || tileSize) / 2 -
      camera.x -
      width / 2 +
      entry.offsetX;
    y = actor.y - camera.y - height - 8 + entry.offsetY;
  }
  return {
    x: Math.max(0, Math.min(vw - width, x)),
    y: Math.max(0, Math.min(vh - height, y)),
    width,
    height,
  };
}
