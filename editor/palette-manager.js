import { state, commit } from './state.js';
import { events } from '../utils/events.js';
import { html, render, useState, useEffect, useRef } from '../utils/vdom.js';
import { LOSPEC_PALETTES, OTHER_PALETTES, parseJascPalette } from './lospec-palettes.js';

const PALETTE_PRESETS = {
  'original': { name: 'Original (No Change)', colors: null },
  'pico8': { name: 'Pico-8', colors: [
    '#000000','#1D2B53','#7E2553','#008751','#AB5236','#5F574F','#C2C3C7','#FFF1E8',
    '#FF004D','#FFA300','#FFEC27','#00E436','#29ADFF','#83769C','#FF77A8','#FFCCAA'
  ]},
  'c64': { name: 'C64', colors: [
    '#000000','#FFFFFF','#880000','#AAFFEE','#CC44CC','#00CC55','#0000AA','#EEEE77',
    '#DD8855','#664400','#FF7777','#333333','#777777','#AAFF66','#0088FF','#BBBBBB'
  ]},
  'mono_periwinkle': { name: 'Monochrome Periwinkle', colors: ['#000000','#3333aa','#6666cc','#9999ee','#bbbbff','#ddddfe','#eeeeff','#f5f5ff'] },
  '1bit_bw': { name: '1-Bit Black/White', colors: ['#000000','#ffffff'] },
  'cga': { name: 'CGA', colors: ['#000000','#0000AA','#00AA00','#00AAAA','#AA0000','#AA00AA','#AA5500','#AAAAAA','#555555','#5555FF','#55FF55','#55FFFF','#FF5555','#FF55FF','#FFFF55','#FFFFFF'] },
  'warm_grey': { name: 'Warm Grey', colors: ['#1a1a1a','#2a2a2a','#3a3a3a','#4a4a4a','#5a5a5a','#6a6a6a','#7a7a7a','#8a8a8a','#9a9a9a','#aaaaaa','#bababa','#cacaca','#dadada','#eaeaea','#f4f4f4','#ffffff'] },
  'cool_grey': { name: 'Cool Grey', colors: ['#111122','#1a1a2e','#222244','#2a2a55','#333366','#444477','#555588','#666699','#7777aa','#8888bb','#9999cc','#aaaadd','#bbbbee','#ccccff','#ddddfe','#eeeeff'] },
  'mono_green': { name: 'Monochrome Green', colors: ['#000000','#001a00','#003300','#004d00','#006600','#008000','#009900','#00b300','#00cc00','#00e600','#1aff1a','#4dff4d','#80ff80','#b3ffb3','#d9ffd9','#ffffff'] },
};

const GROUPED_PALETTE_COUNTS = [4, 8, 16, 24, 32, 64];
const paletteColorCount = palette => Number.isInteger(palette.colorCount)
  ? palette.colorCount
  : (Array.isArray(palette.colors) ? palette.colors.length : null);
const PALETTE_GROUPS = GROUPED_PALETTE_COUNTS.map(count => ({
  count,
  presetEntries: Object.entries(PALETTE_PRESETS)
    .filter(([, palette]) => paletteColorCount(palette) === count),
  lospecPalettes: LOSPEC_PALETTES.filter(palette => !palette.paletteGroup && paletteColorCount(palette) === count),
}));
const STANDARD_PRESET_ENTRIES = Object.entries(PALETTE_PRESETS)
  .filter(([, palette]) => !GROUPED_PALETTE_COUNTS.includes(paletteColorCount(palette)));
const STANDARD_LOSPEC_PALETTES = LOSPEC_PALETTES
  .filter(palette => !palette.paletteGroup && !GROUPED_PALETTE_COUNTS.includes(paletteColorCount(palette)));
const AMIGA_PALETTES = LOSPEC_PALETTES.filter(palette => palette.paletteGroup === 'amiga');
const FILE_PALETTES = [...LOSPEC_PALETTES, ...OTHER_PALETTES];

const DITHER_MODES = {
  'none': { name: 'No Dither' },
  'bayer8': { name: 'Bayer 8x8' },
  'bayer4': { name: 'Bayer 4x4' },
  'floyd_steinberg': { name: 'Floyd-Steinberg' },
  'palette_index': { name: 'Palette Index (Quantize)' },
  'four_color_index': { name: '4-Color Index Ramp' },
  'four_color_atlas_index': { name: '4-Color Atlas Ramp' },
};

const BAYER8 = [
  [0,48,12,60,3,51,15,63],[32,16,44,28,35,19,47,31],
  [8,56,4,52,11,59,7,55],[40,24,36,20,43,27,39,23],
  [2,50,14,62,1,49,13,61],[34,18,46,30,33,17,45,29],
  [10,58,6,54,9,57,5,53],[42,26,38,22,41,25,37,21]
];

const BAYER4 = [
  [0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]
];

const TRANSPARENT_SWATCH = '__transparent__';
const TRANSPARENT_SWATCH_STYLE = [
  'background-color:transparent',
  'background-image:linear-gradient(45deg, rgba(128,128,128,.65) 25%, transparent 25%, transparent 75%, rgba(128,128,128,.65) 75%), linear-gradient(45deg, rgba(128,128,128,.65) 25%, transparent 25%, transparent 75%, rgba(128,128,128,.65) 75%)',
  'background-position:0 0, 4px 4px',
  'background-size:8px 8px',
].join(';');

// Pick a representative background color from a palette. We use the darkest
// color (first in the list) since presets list colors from dark to light and a
// dark backdrop keeps sprites readable.
function paletteBackground(palette) {
  if (!palette || palette.length === 0) return '#008EFD';
  return palette.find(color => /^#[0-9a-f]{6}$/i.test(color)) || '#008EFD';
}

function defaultFourColorRoles(palette) {
  const first = palette[0] || '#000000';
  const last = palette[palette.length - 1] || first;
  const mid = palette[Math.floor((palette.length - 1) / 3)] || first;
  const base = palette[Math.floor(((palette.length - 1) * 2) / 3)] || mid;
  return { base, highlight: last, shadow: first, midtone: mid };
}

function resolveFourColorRoles(palette, roles) {
  const defaults = defaultFourColorRoles(palette);
  return Object.fromEntries(Object.keys(defaults).map(role => [
    role,
    palette.includes(roles[role]) ? roles[role] : defaults[role],
  ]));
}

function defaultFourColorAtlasRoles(palette) {
  const defaults = defaultFourColorRoles(palette);
  return {
    color1: defaults.base,
    color2: defaults.highlight,
    color3: defaults.shadow,
    color4: defaults.midtone,
  };
}

function resolveFourColorAtlasRoles(palette, roles) {
  const defaults = defaultFourColorAtlasRoles(palette);
  return Object.fromEntries(Object.keys(defaults).map(role => [
    role,
    palette.includes(roles[role]) ? roles[role] : defaults[role],
  ]));
}

function hexToRgb(hex) {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

function colorKey(r, g, b) {
  return (r << 16) | (g << 8) | b;
}

function colorLuminance(color) {
  return color.r * 0.299 + color.g * 0.587 + color.b * 0.114;
}

/**
 * Build a deterministic indexed-color map for one sprite sheet or tile region.
 *
 * Opaque source colors are reduced with a weighted median-cut quantizer.
 * Each resulting source-color cluster gets an index; the caller then maps
 * that index directly to the palette at the same position. Transparent
 * pixels never enter the histogram and therefore never receive an index.
 */
function buildIndexedColorData(imageData, maxColors, region = null) {
  const histogram = new Map();
  const data = imageData.data;
  const imageWidth = imageData.width;
  const imageHeight = imageData.height;
  const xStart = region ? Math.max(0, Math.floor(region.x)) : 0;
  const yStart = region ? Math.max(0, Math.floor(region.y)) : 0;
  const xEnd = region
    ? Math.min(imageWidth, Math.ceil(region.x + region.width))
    : imageWidth;
  const yEnd = region
    ? Math.min(imageHeight, Math.ceil(region.y + region.height))
    : imageHeight;

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const i = (y * imageWidth + x) * 4;
      if (data[i + 3] < 128) continue;
      const key = colorKey(data[i], data[i + 1], data[i + 2]);
      const existing = histogram.get(key);
      if (existing) {
        existing.count++;
      } else {
        histogram.set(key, { r: data[i], g: data[i + 1], b: data[i + 2], count: 1 });
      }
    }
  }

  const colors = [...histogram.values()];
  if (colors.length === 0) return { indexMap: new Map(), clusters: [] };
  const boxes = colors.length <= maxColors
    ? colors.map(color => ({ colors: [color] }))
    : [{ colors }];
  while (boxes.length < maxColors) {
    let splitIndex = -1;
    let splitScore = -1;
    let splitChannel = 'r';

    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (box.colors.length < 2) continue;
      const ranges = { r: 0, g: 0, b: 0 };
      for (const channel of ['r', 'g', 'b']) {
        let min = 255;
        let max = 0;
        for (const color of box.colors) {
          min = Math.min(min, color[channel]);
          max = Math.max(max, color[channel]);
        }
        ranges[channel] = max - min;
      }
      const channel = Object.keys(ranges).sort((a, b) => ranges[b] - ranges[a])[0];
      const score = ranges[channel] * box.colors.reduce((sum, color) => sum + color.count, 0);
      if (score > splitScore) {
        splitIndex = i;
        splitScore = score;
        splitChannel = channel;
      }
    }

    if (splitIndex === -1) break;
    const box = boxes[splitIndex];
    box.colors.sort((a, b) => a[splitChannel] - b[splitChannel]);
    const total = box.colors.reduce((sum, color) => sum + color.count, 0);
    let running = 0;
    let cut = 1;
    for (let i = 0; i < box.colors.length - 1; i++) {
      running += box.colors[i].count;
      if (running >= total / 2) {
        cut = i + 1;
        break;
      }
    }
    boxes.splice(splitIndex, 1, { colors: box.colors.slice(0, cut) }, { colors: box.colors.slice(cut) });
  }

  // Palette indices follow the quantized source colors from dark to light.
  // This ordering is independent of distance to any palette color.
  boxes.sort((a, b) => {
    const averageLuminance = box => {
      const weight = box.colors.reduce((sum, color) => sum + color.count, 0);
      return box.colors.reduce((sum, color) => sum + colorLuminance(color) * color.count, 0) / weight;
    };
    return averageLuminance(a) - averageLuminance(b);
  });

  const indexedColors = new Map();
  const clusters = [];
  boxes.forEach((box, index) => {
    const count = box.colors.reduce((sum, color) => sum + color.count, 0);
    const weight = count || 1;
    const representative = {
      r: box.colors.reduce((sum, color) => sum + color.r * color.count, 0) / weight,
      g: box.colors.reduce((sum, color) => sum + color.g * color.count, 0) / weight,
      b: box.colors.reduce((sum, color) => sum + color.b * color.count, 0) / weight,
    };
    clusters.push({ index, count, luminance: colorLuminance(representative) });
    box.colors.forEach(color => indexedColors.set(colorKey(color.r, color.g, color.b), index));
  });
  return { indexMap: indexedColors, clusters };
}

function buildIndexedColorMap(imageData, maxColors) {
  return buildIndexedColorData(imageData, maxColors).indexMap;
}

function buildFourColorAssignments(imageData, roles, region = null) {
  const indexed = buildIndexedColorData(imageData, 4, region);
  if (indexed.clusters.length === 0) return { indexMap: indexed.indexMap, outputColors: [] };

  const base = indexed.clusters.reduce((mostCommon, cluster) =>
    cluster.count > mostCommon.count ? cluster : mostCommon
  );
  const nonBase = indexed.clusters.filter(cluster => cluster.index !== base.index);
  const shadow = nonBase.reduce((darkest, cluster) =>
    cluster.luminance < darkest.luminance ? cluster : darkest, nonBase[0] || base
  );
  const highlight = nonBase.reduce((lightest, cluster) =>
    cluster.luminance > lightest.luminance ? cluster : lightest, nonBase[0] || base
  );

  const outputColors = indexed.clusters.map(cluster => {
    if (cluster.index === base.index) return roles.base;
    if (cluster.index === shadow.index) return roles.shadow;
    if (cluster.index === highlight.index) return roles.highlight;
    return roles.midtone;
  });
  return { indexMap: indexed.indexMap, outputColors };
}

function spriteRegions(sprite, width, height) {
  const regions = [];
  const seen = new Set();
  for (const tile of sprite.tiles || []) {
    const x = Math.max(0, Math.floor(tile.sx || 0));
    const y = Math.max(0, Math.floor(tile.sy || 0));
    const tileWidth = Math.max(0, Math.floor(tile.sw || 0));
    const tileHeight = Math.max(0, Math.floor(tile.sh || 0));
    const regionWidth = Math.min(tileWidth, width - x);
    const regionHeight = Math.min(tileHeight, height - y);
    if (regionWidth <= 0 || regionHeight <= 0) continue;
    const key = `${x},${y},${regionWidth},${regionHeight}`;
    if (seen.has(key)) continue;
    seen.add(key);
    regions.push({ x, y, width: regionWidth, height: regionHeight });
  }
  // Imported sheets normally have tile records. Fall back to the whole image
  // for a sheet without them so the dither still behaves sensibly.
  return regions.length > 0 ? regions : [{ x: 0, y: 0, width, height }];
}

function buildFourColorRegionAssignments(imageData, sprite, roles) {
  const regions = spriteRegions(sprite, imageData.width, imageData.height);
  return regions.map(region => ({
    region,
    ...buildFourColorAssignments(imageData, roles, region),
  }));
}

function buildFourColorAtlasAssignments(imageData, roles) {
  return [{
    region: { x: 0, y: 0, width: imageData.width, height: imageData.height },
    ...buildFourColorAssignments(imageData, roles),
  }];
}

function applyFourColorRampToImageData(imageData, assignments, width, yStart, yEnd, sourceData = imageData.data) {
  const data = imageData.data;
  for (const { region, indexMap, outputColors } of assignments) {
    const regionYStart = Math.max(yStart, region.y);
    const regionYEnd = Math.min(yEnd, region.y + region.height);
    const regionXStart = region.x;
    const regionXEnd = region.x + region.width;
    for (let y = regionYStart; y < regionYEnd; y++) {
      for (let x = regionXStart; x < regionXEnd; x++) {
        const idx = (y * width + x) * 4;
        if (sourceData[idx + 3] < 128) {
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
          continue;
        }
        const paletteIndex = indexMap.get(colorKey(sourceData[idx], sourceData[idx + 1], sourceData[idx + 2]));
        if (paletteIndex === undefined) continue;
        const outputColor = hexToRgb(outputColors[paletteIndex]);
        data[idx] = outputColor.r;
        data[idx + 1] = outputColor.g;
        data[idx + 2] = outputColor.b;
        data[idx + 3] = 255;
      }
    }
  }
  return imageData;
}

function PaletteColorSwatch({ color }) {
  return html`
    <span
      aria-hidden="true"
      style=${`display:inline-block;width:12px;height:12px;flex:0 0 12px;background:${color};border:1px solid rgba(255,255,255,.35);border-radius:2px;`}
    ></span>
  `;
}

function PaletteColorDropdown({ value, colors, onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [open]);

  return html`
    <div ref=${rootRef} style="position:relative; margin-top:2px;">
      <button
        type="button"
        class="small-btn"
        aria-haspopup="listbox"
        aria-expanded=${open}
        onClick=${() => setOpen(previous => !previous)}
        style="width:100%; min-height:26px; display:flex; align-items:center; gap:5px; justify-content:flex-start; padding:3px 5px; font-size:10px;"
      >
        <${PaletteColorSwatch} color=${value} />
        <span style="flex:1; text-align:left;">${value}</span>
        <span aria-hidden="true" style="font-size:9px;">${open ? '▴' : '▾'}</span>
      </button>
      ${open && html`
        <div role="listbox" style="position:absolute; z-index:100; left:0; right:0; top:calc(100% + 2px); max-height:180px; overflow-y:auto; padding:3px; background:var(--surface); border:1px solid var(--border); border-radius:4px; box-shadow:0 5px 16px rgba(0,0,0,.35);">
          ${colors.map(color => html`
            <button
              type="button"
              role="option"
              aria-selected=${color === value}
              onClick=${() => { onChange(color); setOpen(false); }}
              style="width:100%; display:flex; align-items:center; gap:6px; padding:4px 5px; border:0; border-radius:3px; background:${color === value ? 'var(--surface2)' : 'transparent'}; color:var(--text); cursor:pointer; text-align:left; font:inherit; font-size:10px;"
            >
              <${PaletteColorSwatch} color=${color} />
              <span>${color}</span>
            </button>
          `)}
        </div>
      `}
    </div>
  `;
}

// Tracks whether a palette has overridden map.bgColor, so reverting the palette
// only restores the default background we actually changed (not a user's saved one).
let _bgColorModified = false;

// Parsed palettes and per-color nearest matches are cached per palette array,
// so each pixel no longer re-parses every hex entry with a regex.
const paletteLookupCache = new WeakMap();
const MAX_PALETTE_LOOKUP_ENTRIES = 1 << 18;

function getPaletteLookup(palette) {
  let lookup = paletteLookupCache.get(palette);
  if (!lookup) {
    const colors = [];
    for (const hex of palette) {
      if (!/^#[0-9a-f]{6}$/i.test(hex)) continue;
      colors.push({
        r: parseInt(hex.slice(1,3), 16),
        g: parseInt(hex.slice(3,5), 16),
        b: parseInt(hex.slice(5,7), 16)
      });
    }
    lookup = { colors, matches: new Map() };
    paletteLookupCache.set(palette, lookup);
  }
  return lookup;
}

function findClosestPaletteColor(r, g, b, a, palette) {
  if (a < 128) return { r: 0, g: 0, b: 0, a: 0 };
  const lookup = getPaletteLookup(palette);
  const cacheable = Number.isInteger(r) && Number.isInteger(g) && Number.isInteger(b) &&
    r >= 0 && r <= 255 && g >= 0 && g <= 255 && b >= 0 && b <= 255;
  const key = cacheable ? (r << 16) | (g << 8) | b : -1;
  if (cacheable) {
    const cached = lookup.matches.get(key);
    if (cached) return { r: cached.r, g: cached.g, b: cached.b, a: 255 };
  }
  let minDist = Infinity;
  let best = { r, g, b, a: 255 };
  for (const color of lookup.colors) {
    const dist = (r-color.r)*(r-color.r) + (g-color.g)*(g-color.g) + (b-color.b)*(b-color.b);
    if (dist < minDist) { minDist = dist; best = { r: color.r, g: color.g, b: color.b, a: 255 }; }
  }
  if (cacheable) {
    if (lookup.matches.size >= MAX_PALETTE_LOOKUP_ENTRIES) lookup.matches.clear();
    lookup.matches.set(key, { r: best.r, g: best.g, b: best.b });
  }
  return best;
}

function applyPaletteToImageData(imageData, palette, ditherMode, width, height, yStart = 0, yEnd = height, indexedColorMap = null) {
  const data = imageData.data;
  for (let y = yStart; y < yEnd; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      let r = data[idx], g = data[idx+1], b = data[idx+2], a = data[idx+3];
      // Transparency is not quantized. This also prevents dithering from
      // bleeding RGB error out of transparent pixels into their neighbors.
      if (a < 128) {
        data[idx] = 0; data[idx+1] = 0; data[idx+2] = 0; data[idx+3] = 0;
        continue;
      }
      if (ditherMode === 'none') {
        const closest = findClosestPaletteColor(r, g, b, a, palette);
        data[idx] = closest.r; data[idx+1] = closest.g; data[idx+2] = closest.b; data[idx+3] = closest.a;
      } else if (ditherMode === 'floyd_steinberg') {
        const closest = findClosestPaletteColor(r, g, b, a, palette);
        const errR = r - closest.r, errG = g - closest.g, errB = b - closest.b;
        data[idx] = closest.r; data[idx+1] = closest.g; data[idx+2] = closest.b; data[idx+3] = closest.a;
        const distribute = (nx, ny, factor) => {
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            const ni = (ny * width + nx) * 4;
            data[ni] = Math.max(0, Math.min(255, data[ni] + errR * factor));
            data[ni+1] = Math.max(0, Math.min(255, data[ni+1] + errG * factor));
            data[ni+2] = Math.max(0, Math.min(255, data[ni+2] + errB * factor));
          }
        };
        distribute(x+1, y, 7/16); distribute(x-1, y+1, 3/16);
        distribute(x, y+1, 5/16); distribute(x+1, y+1, 1/16);
      } else if (ditherMode === 'palette_index') {
        const paletteIndex = indexedColorMap?.get(colorKey(r, g, b)) ?? 0;
        const indexedColor = hexToRgb(palette[paletteIndex % palette.length]);
        data[idx] = indexedColor.r;
        data[idx+1] = indexedColor.g;
        data[idx+2] = indexedColor.b;
        data[idx+3] = 255;
      } else if (ditherMode === 'bayer8' || ditherMode === 'bayer4') {
        const threshold = ditherMode === 'bayer8' ? BAYER8[y % 8][x % 8] / 64 : BAYER4[y % 4][x % 4] / 16;
        r = Math.min(255, r + (threshold - 0.5) * 255);
        g = Math.min(255, g + (threshold - 0.5) * 255);
        b = Math.min(255, b + (threshold - 0.5) * 255);
        const closest = findClosestPaletteColor(Math.round(r), Math.round(g), Math.round(b), a, palette);
        data[idx] = closest.r; data[idx+1] = closest.g; data[idx+2] = closest.b; data[idx+3] = closest.a;
      }
    }
  }
  return imageData;
}

export function PaletteManager() {
  const [preset, setPreset] = useState('original');
  const [ditherMode, setDitherMode] = useState('none');
  const [fourColorRoles, setFourColorRoles] = useState({
    base: '#aa5500',
    highlight: '#ffffff',
    shadow: '#000000',
    midtone: '#777777',
  });
  const [fourColorAtlasRoles, setFourColorAtlasRoles] = useState({
    color1: '#aa5500',
    color2: '#ffffff',
    color3: '#000000',
    color4: '#777777',
  });
  const [customColors, setCustomColors] = useState([]);
  const [customName, setCustomName] = useState('');
  const [loadedPalettes, setLoadedPalettes] = useState({});
  const [loadingPalette, setLoadingPalette] = useState(false);
  const [paletteError, setPaletteError] = useState('');
  const [previewCanvas, setPreviewCanvas] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [applying, setApplying] = useState(false);
  const paletteFileRef = useRef(null);

  const getPalette = () => {
    if (preset === 'original') return null;
    if (preset === 'custom') return customColors.length > 0 ? customColors : null;
    if (FILE_PALETTES.some(palette => palette.key === preset)) return loadedPalettes[preset] || null;
    return PALETTE_PRESETS[preset]?.colors || null;
  };

  const selectedLospec = FILE_PALETTES.find(palette => palette.key === preset);

  // Bundled palettes stay as small static files and are fetched on demand.
  useEffect(() => {
    if (!selectedLospec || loadedPalettes[preset]) return;
    let cancelled = false;
    setLoadingPalette(true);
    setPaletteError('');
    fetch(selectedLospec.file)
      .then(response => {
        if (!response.ok) throw new Error(`Could not load ${selectedLospec.name}.`);
        return response.text();
      })
      .then(text => {
        if (cancelled) return;
        setLoadedPalettes(previous => ({
          ...previous,
          [preset]: parseJascPalette(text, selectedLospec.name)
        }));
      })
      .catch(error => {
        if (!cancelled) setPaletteError(error.message || 'Could not load palette.');
      })
      .finally(() => {
        if (!cancelled) setLoadingPalette(false);
      });
    return () => { cancelled = true; };
  }, [preset, loadedPalettes, selectedLospec]);

  const loadCustomPalette = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const colors = parseJascPalette(await file.text(), file.name);
      setCustomColors(colors);
      setCustomName(file.name);
      setPaletteError('');
      setPreset('custom');
    } catch (error) {
      setPaletteError(error.message || 'Could not load palette file.');
    }
  };

  // Set the default editor background, restricted to a color picked below.
  // Always mirrors onto the current map so the editor backdrop updates
  // immediately with the selection.
  const setBgColor = (color) => {
    commit('THEME_UPDATE', { editorBg: color, mapBgColor: color });
    events.emit('map-changed');
  };

  const revertToOriginal = () => {
    for (const sprite of state.sprites) {
      if (sprite._origImg) {
        sprite.img = sprite._origImg;
        sprite.dataUrl = sprite._origDataUrl;
      }
      if (Object.prototype.hasOwnProperty.call(sprite, '_origBlob')) {
        if (sprite._origBlob) sprite.blob = sprite._origBlob;
        else delete sprite.blob;
      }
      delete sprite._paletteApplied;
      delete sprite._paletteImg;
      delete sprite._origImg;
      delete sprite._origDataUrl;
      delete sprite._origBlob;
    }
    // Restore the editor backdrop to the default background color only if a
    // palette actually overrode it (avoids clobbering a user's saved bg).
    if (_bgColorModified) {
      commit('MAP_SETTINGS_UPDATE', { bgColor: state.themeConfig.editorBg || '#008EFD' });
      _bgColorModified = false;
      events.emit('map-changed');
    }
    setApplying(false);
    events.emit('sprites-changed');
  };

  const applyPalette = async (gen) => {
    const previousProcessing = state.isProcessingAssets;
    state.isProcessingAssets = true;
    try {
      const palette = getPalette();
      const opaquePalette = palette?.filter(color => /^#[0-9a-f]{6}$/i.test(color)) || [];
      const activeFourColorRoles = resolveFourColorRoles(opaquePalette, fourColorRoles);
      const activeFourColorAtlasRoles = resolveFourColorAtlasRoles(opaquePalette, fourColorAtlasRoles);
      if (opaquePalette.length === 0 || !enabled) {
        revertToOriginal();
        return;
      }
      setApplying(true);
      try {
      // R: Apply the editor backdrop. Prefer the user's chosen background when
      // it comes from this palette; otherwise fall back to the darkest color.
      const chosenBg = state.themeConfig.editorBg;
      commit('MAP_SETTINGS_UPDATE', { bgColor: (palette.includes(chosenBg)) ? chosenBg : paletteBackground(palette) });
      _bgColorModified = true;
      const pending = [];
      for (const sprite of state.sprites) {
        if (!sprite.img) continue;
        // Always re-apply from the original sheet so palette/dither changes
        // don't compound on an already-quantized image.
        if (!sprite._origImg) {
          sprite._origImg = sprite.img;
          sprite._origDataUrl = sprite.dataUrl;
          sprite._origBlob = sprite.blob || null;
        }
        const srcImg = sprite._origImg;
        const canvas = document.createElement('canvas');
        canvas.width = srcImg.width;
        canvas.height = srcImg.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(srcImg, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const isFourColorRamp = ditherMode === 'four_color_index' || ditherMode === 'four_color_atlas_index';
        const sourceData = isFourColorRamp
          ? new Uint8ClampedArray(imageData.data)
          : null;
        let indexedColorMap = null;
        let fourColorAssignments = null;
        if (ditherMode === 'palette_index') {
          indexedColorMap = buildIndexedColorMap(imageData, opaquePalette.length);
        } else if (ditherMode === 'four_color_index') {
          fourColorAssignments = buildFourColorRegionAssignments(imageData, sprite, activeFourColorRoles);
        } else if (ditherMode === 'four_color_atlas_index') {
          fourColorAssignments = buildFourColorAtlasAssignments(imageData, {
            base: activeFourColorAtlasRoles.color1,
            highlight: activeFourColorAtlasRoles.color2,
            shadow: activeFourColorAtlasRoles.color3,
            midtone: activeFourColorAtlasRoles.color4,
          });
        }
        const CHUNK_ROWS = 32;
        for (let y0 = 0; y0 < canvas.height; y0 += CHUNK_ROWS) {
          if (gen !== undefined && gen !== genRef.current) return; // superseded
          const y1 = Math.min(canvas.height, y0 + CHUNK_ROWS);
          if (isFourColorRamp) {
            applyFourColorRampToImageData(imageData, fourColorAssignments, canvas.width, y0, y1, sourceData);
          } else {
            applyPaletteToImageData(imageData, opaquePalette, ditherMode, canvas.width, canvas.height, y0, y1, indexedColorMap);
          }
          // Yield so the spinner can paint and the UI stays responsive.
          await new Promise(r => setTimeout(r, 0));
        }
        ctx.putImageData(imageData, 0, 0);
        const dataUrl = canvas.toDataURL();
        const img = new Image();
        // Override the sheet image so the editor view, game preview, and
        // exported atlas all pick up the constrained + dithered image.
        sprite._paletteApplied = dataUrl;
        sprite._paletteImg = img;
        sprite.img = img;
        // Bake the transformed pixels into the atlas asset itself. Keeping
        // dataUrl in sync makes project saves and exported games use the
        // palette-filtered PNG instead of recalculating it at runtime.
        sprite.dataUrl = dataUrl;
        if (Object.prototype.hasOwnProperty.call(sprite, 'blob')) delete sprite.blob;
        pending.push(new Promise((res, rej) => {
          img.onload = res;
          img.onerror = () => res();
          img.src = dataUrl;
        }));
      }
      events.emit('map-changed');
      // Emit exactly once after every sprite's new image has finished loading
      // so the worker resyncs a complete, consistent sprite set (avoids
      // frame-to-frame flicker while sprites are swapped in/out).
      await Promise.all(pending);
      events.emit('sprites-changed');
      } finally {
        if (gen === undefined || gen === genRef.current) setApplying(false);
      }
    } finally {
      if (!previousProcessing) state.isProcessingAssets = false;
    }
  };

  // Live preview: debounce + re-apply whenever palette settings change so
  // users can preview color choices on the editor screen without freezing.
  // A generation counter aborts any in-flight apply superseded by a newer one.
  const genRef = useRef(0);
  useEffect(() => {
    // Publish the active palette colors globally so other surfaces (e.g. the
    // header background picker) can restrict their choices to this palette.
    const pal = getPalette() || [];
    const prev = state.themeConfig.paletteColors || [];
    if (JSON.stringify(prev) !== JSON.stringify(pal)) {
      commit('THEME_UPDATE', { paletteColors: pal });
      events.emit('map-changed');
    }
    const gen = ++genRef.current;
    const t = setTimeout(() => applyPalette(gen), 150);
    return () => clearTimeout(t);
  }, [enabled, preset, ditherMode, fourColorRoles, fourColorAtlasRoles, customColors, loadedPalettes]);

  const activePalette = getPalette();
  const activeOpaquePalette = activePalette?.filter(color => /^#[0-9a-f]{6}$/i.test(color)) || [];
  const activeFourColorRoles = resolveFourColorRoles(activeOpaquePalette, fourColorRoles);
  const activeFourColorAtlasRoles = resolveFourColorAtlasRoles(activeOpaquePalette, fourColorAtlasRoles);

  return html`
    <div style="padding:12px; max-width:400px;">
      ${applying && html`
        <div style="z-index:1000; display:flex; flex-direction:column; gap:12px; align-items:center; justify-content:center; color:#fff; font-size:13px;">
          <div style="width:34px; height:34px; border:3px solid rgba(255,255,255,0.3); border-top-color:#fff; border-radius:50%; animation:palette-spin 0.8s linear infinite;"></div>
          <span>Applying palette...</span>
        </div>
      `}
      <h3 style="font-size:14px; margin-bottom:10px;">Sprite Palette</h3>
      
      <label style="display:flex; align-items:center; gap:6px; font-size:12px; margin-bottom:8px;">
        <input type="checkbox" checked=${enabled} onInput=${e => setEnabled(e.target.checked)} />
        Enable Palette Filter
      </label>

      <div style="margin-bottom:8px;">
        <label style="font-size:11px; color:var(--text-dim); display:block; margin-bottom:4px;">Palette Preset</label>
        <select value=${preset} onChange=${e => setPreset(e.target.value)} style="width:100%;">
          ${STANDARD_PRESET_ENTRIES.map(([key, p]) => html`
            <option value=${key}>${p.name}</option>
          `)}
          ${PALETTE_GROUPS.map(group => (group.presetEntries.length > 0 || group.lospecPalettes.length > 0) && html`
            <optgroup label=${`${group.count}-color palettes`}>
              ${group.presetEntries.map(([key, p]) => html`
                <option value=${key}>${p.name}</option>
              `)}
              ${group.lospecPalettes.map(palette => html`
                <option value=${palette.key}>${palette.name}</option>
              `)}
            </optgroup>
          `)}
          <optgroup label="Amiga palettes">
            ${AMIGA_PALETTES.map(palette => html`
              <option value=${palette.key}>${palette.name}</option>
            `)}
          </optgroup>
          <optgroup label="Lospec palettes">
            ${STANDARD_LOSPEC_PALETTES.map(palette => html`
              <option value=${palette.key}>${palette.name}</option>
            `)}
          </optgroup>
          <optgroup label="Other">
            ${OTHER_PALETTES.map(palette => html`
              <option value=${palette.key}>${palette.name}</option>
            `)}
          </optgroup>
          <option value="custom">${customName ? `Loaded: ${customName}` : 'Custom / JASC file'}</option>
        </select>
      </div>

      <input
        ref=${paletteFileRef}
        type="file"
        accept=".pal,text/plain"
        onChange=${loadCustomPalette}
        style="display:none;"
      />
      <button class="small-btn" style="width:100%; margin-bottom:8px;" onClick=${() => paletteFileRef.current?.click()}>
        Load JASC .pal file
      </button>

      ${loadingPalette && html`
        <div style="font-size:11px; color:var(--text-dim); margin:-2px 0 8px;">Loading ${selectedLospec?.name}...</div>
      `}
      ${paletteError && html`
        <div style="font-size:11px; color:#ff8e8e; margin:-2px 0 8px;">${paletteError}</div>
      `}
      ${activePalette && html`
        <div style="margin-bottom:10px; padding:8px; background:var(--surface2); border:1px solid var(--border); border-radius:4px;">
          <div style="font-size:10px; color:var(--text-dim); margin-bottom:5px;">
            ${selectedLospec?.name || customName || PALETTE_PRESETS[preset]?.name || 'Custom palette'} · ${activePalette.length} colors
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:2px;">
            ${[TRANSPARENT_SWATCH, ...activePalette].map((color, index) => html`
              <span
                key=${`${color}-${index}`}
                title=${color === TRANSPARENT_SWATCH ? 'Transparent' : color}
                style=${color === TRANSPARENT_SWATCH
                  ? `${TRANSPARENT_SWATCH_STYLE};width:16px;height:16px;border:1px solid rgba(255,255,255,0.35);border-radius:2px;`
                  : `width:16px;height:16px;background:${color};border:1px solid rgba(255,255,255,0.16);border-radius:2px;`}
              ></span>
            `)}
          </div>
        </div>
      `}

      ${preset === 'custom' && html`
        <div style="margin-bottom:8px;">
          <label style="font-size:11px; color:var(--text-dim); display:block; margin-bottom:4px;">Custom Colors (click to edit)</label>
          ${customName ? html`
            <div style="font-size:10px; color:var(--text-dim); margin-bottom:4px;">Loaded from ${customName}. Load another file to replace it.</div>
          ` : html`
            <div style="display:flex; flex-wrap:wrap; gap:4px;">
              ${(customColors.length === 0 ? ['#000000','#ffffff'] : customColors).map((color, i) => html`
                <input type="color" value=${color}
                  onInput=${e => {
                    const cc = [...(customColors.length ? customColors : ['#000000','#ffffff'])];
                    cc[i] = e.target.value;
                    setCustomName('');
                    setCustomColors(cc);
                  }}
                  style="width:30px; height:30px; border:none; cursor:pointer; padding:0; background:transparent;" />
              `)}
            </div>
          `}
          <button class="small-btn" style="margin-top:4px; width:100%;" onClick=${() => {
            setCustomName('');
            if (customColors.length < 16) setCustomColors([...customColors, '#000000']);
          }}>+ Add Color</button>
          <button class="small-btn danger" style="margin-top:2px; width:100%;" onClick=${() => { setCustomName(''); setCustomColors([]); }}>Clear Custom</button>
        </div>
      `}

      <div style="margin-bottom:10px;">
        <label style="font-size:11px; color:var(--text-dim); display:block; margin-bottom:4px;">Dither Mode</label>
        <select value=${ditherMode} onChange=${e => setDitherMode(e.target.value)} style="width:100%;">
          ${Object.entries(DITHER_MODES).map(([key, d]) => html`
            <option value=${key}>${d.name}</option>
          `)}
        </select>
        ${ditherMode === 'palette_index' && html`
          <div style="font-size:10px; color:var(--text-dim); margin-top:4px;">
            Quantizes opaque sprite colors to the palette size, then assigns palette colors by index. Transparent pixels stay transparent.
          </div>
        `}
        ${ditherMode === 'four_color_index' && html`
          <div style="margin-top:8px; padding:8px; background:var(--surface2); border:1px solid var(--border); border-radius:4px;">
            <div style="font-size:10px; color:var(--text-dim); margin-bottom:6px;">
              Reduces each tile sprite to four opaque color indices. The most-used index becomes Base; the lightest and darkest remaining indices become Highlight and Shadow, and any other index becomes Midtone.
            </div>
            ${activeOpaquePalette.length === 0 ? html`
              <div style="font-size:10px; color:#ffb0b0;">Select or load a palette first.</div>
            ` : html`
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                ${[
                  ['base', 'Base'],
                  ['highlight', 'Highlight'],
                  ['shadow', 'Shadow'],
                  ['midtone', 'Midtone'],
                ].map(([role, label]) => html`
                  <label style="font-size:10px; color:var(--text-dim);">
                    ${label}
                    <${PaletteColorDropdown}
                      value=${activeFourColorRoles[role]}
                      colors=${activeOpaquePalette}
                      onChange=${color => setFourColorRoles(previous => ({ ...previous, [role]: color }))}
                    />
                  </label>
                `)}
              </div>
            `}
          </div>
        `}
        ${ditherMode === 'four_color_atlas_index' && html`
          <div style="margin-top:8px; padding:8px; background:var(--surface2); border:1px solid var(--border); border-radius:4px;">
            <div style="font-size:10px; color:var(--text-dim); margin-bottom:6px;">
              Reduces the whole atlas sheet to four opaque color indices at once. The most-used index becomes Color 1; the lightest and darkest remaining indices become Color 2 and Color 3, and any other index becomes Color 4.
            </div>
            ${activeOpaquePalette.length === 0 ? html`
              <div style="font-size:10px; color:#ffb0b0;">Select or load a palette first.</div>
            ` : html`
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                ${[
                  ['color1', 'Color 1'],
                  ['color2', 'Color 2'],
                  ['color3', 'Color 3'],
                  ['color4', 'Color 4'],
                ].map(([role, label]) => html`
                  <label style="font-size:10px; color:var(--text-dim);">
                    ${label}
                    <${PaletteColorDropdown}
                      value=${activeFourColorAtlasRoles[role]}
                      colors=${activeOpaquePalette}
                      onChange=${color => setFourColorAtlasRoles(previous => ({ ...previous, [role]: color }))}
                    />
                  </label>
                `)}
              </div>
            `}
          </div>
        `}
      </div>

      <div style="margin-bottom:10px;">
        <label style="font-size:11px; color:var(--text-dim); display:block; margin-bottom:4px;">Default Editor Background</label>
        ${activePalette && activePalette.length > 0 ? html`
          <div style="display:flex; flex-wrap:wrap; gap:4px;">
            ${activePalette.map(color => html`
              <button
                title=${color}
                onClick=${() => setBgColor(color)}
                style="width:26px; height:26px; background:${color}; border:2px solid ${state.themeConfig.editorBg === color ? 'var(--accent)' : 'rgba(255,255,255,0.15)'}; border-radius:4px; cursor:pointer; padding:0;" />
            `)}
          </div>
          <div style="font-size:10px; color:var(--text-dim); margin-top:3px;">Current: <span style="color:var(--text)">${state.themeConfig.editorBg || '#008EFD'}</span></div>
        ` : html`
          <input type="color" value=${state.themeConfig.editorBg || '#008EFD'} onInput=${e => setBgColor(e.target.value)} style="width:100%; height:30px; border:1px solid var(--border); background:none; padding:0; cursor:pointer;" />
        `}
      </div>

      <button class="small-btn" style="width:100%;" onClick=${() => { setEnabled(false); revertToOriginal(); }}>
        Reset to Original
      </button>
    </div>
  `;
}
