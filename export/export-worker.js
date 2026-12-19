/**
 * export/export-worker.js
 * Offloads heavy ZIP generation and texture packing to a background thread.
 *
 * FIX (2026-07-20): Removed the cdnjs.cloudflare.com CDN dependency.
 * The worker now loads JSZip from a LOCAL vendored copy at
 * ../vendor/jszip.min.js. This prevents export failure on networks that
 * block CDNs (corporate firewalls, China, DNS filters, air-gapped machines).
 *
 * NOTE: This worker is now only used for the LUA export format. The HTML
 * export format runs entirely on the main thread (see export/exporter.js
 * \u2192 exportAsZip) and doesn't use this worker at all.
 */

importScripts('../vendor/jszip.min.js');

self.onmessage = async function(e) {
  const { 
    mapData, 
    sounds, 
    midiTracks, 
    musicFiles,
    format, 
    usedTileBitmaps, // Map<tileId, ImageBitmap>
    tileFlags,
    tileAnimations,
    tileAnimSpeed
  } = e.data;

  try {
    self.postMessage({ type: 'status', msg: 'Starting export...', progress: 5 });
    // JSZip is a classic-worker global from importScripts; read it through self so the type check sees a typed access.
    const zip = new /** @type {any} */ (self).JSZip();
    
    // 1. Pack Adaptive Atlas (R25.3)
    self.postMessage({ type: 'status', msg: 'Packing adaptive texture atlas...', progress: 15 });
    const atlasResult = await packAtlas(usedTileBitmaps, mapData.tileSize);
    
    const atlasFiles = [];
    atlasResult.atlases.forEach((atlas, i) => {
      const filename = `atlas_${i}.png`;
      zip.file(filename, atlas.blob);
      atlasFiles.push(filename);
    });
    self.postMessage({ type: 'status', msg: `Packed ${atlasFiles.length} atlas texture(s).`, progress: 40 });

    // 2. Prepare Map Data (MC-001: include entityAnimations)
    const exportMap = {
      ...mapData,
      atlas: {
        files: atlasFiles,
        tileSize: mapData.tileSize,
        mapping: atlasResult.mapping,
        atlasWidth: atlasResult.atlasWidth,
        atlasHeight: atlasResult.atlasHeight
      },
      tileFlags,
      tileAnimations,
      tileAnimSpeed,
      entityAnimations: e.data.entityAnimations || {}
    };

    self.postMessage({ type: 'status', msg: 'Generating project files...', progress: 50 });
    zip.file('map.json', JSON.stringify(exportMap, null, 2));
    zip.file('sounds.json', JSON.stringify(sounds, null, 2));
    zip.file('music.json', JSON.stringify(musicFiles || midiTracks || [], null, 2));

    // 3. Runtime Files
    if (e.data.files) {
      const fileNames = Object.keys(e.data.files);
      for (let i = 0; i < fileNames.length; i++) {
        const name = fileNames[i];
        zip.file(name, e.data.files[name]);
        const p = 50 + Math.floor((i / fileNames.length) * 30);
        self.postMessage({ type: 'status', msg: `Bundling ${name}...`, progress: p });
      }
    }

    self.postMessage({ type: 'status', msg: 'Compressing ZIP...', progress: 85 });
    const blob = await zip.generateAsync({ 
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    }, (metadata) => {
      self.postMessage({ type: 'status', msg: `Compressing: ${metadata.percent.toFixed(0)}%`, progress: 85 + (metadata.percent * 0.14) });
    });

    self.postMessage({ type: 'done', blob: blob, progress: 100 });
  } catch (err) {
    self.postMessage({ type: 'error', msg: err.message });
  }
};

/**
 * R25.3: Adaptive Atlasing
 * Packs tiles of varying sizes into multiple atlas textures.
 */
async function packAtlas(bitmaps, ts) {
  const MAX_ATLAS_SIZE = 4096;
  const ids = Object.keys(bitmaps);
  const atlasResults = [];
  const mapping = {};

  let currentAtlasIndex = 0;
  let curX = 0;
  let curY = 0;
  let maxRowH = 0;
  
  let canvas = new OffscreenCanvas(MAX_ATLAS_SIZE, MAX_ATLAS_SIZE);
  let ctx = canvas.getContext('2d');

  for (const id of ids) {
    const bmp = bitmaps[id];
    const bw = bmp.width;
    const bh = bmp.height;

    // Row packing logic
    if (curX + bw > MAX_ATLAS_SIZE) {
      curX = 0;
      curY += maxRowH;
      maxRowH = 0;
    }

    if (curY + bh > MAX_ATLAS_SIZE) {
      // Current atlas full, commit and start new one
      const blob = await canvas.convertToBlob({ type: 'image/png' });
      atlasResults.push({ blob });
      
      currentAtlasIndex++;
      curX = 0;
      curY = 0;
      maxRowH = 0;
      canvas = new OffscreenCanvas(MAX_ATLAS_SIZE, MAX_ATLAS_SIZE);
      ctx = canvas.getContext('2d');
    }

    ctx.save();
    const isRot = id.includes('_rot');
    const isFlipped = id.endsWith('_flipped');
    
    if (isRot) {
      const deg = parseInt(id.split('_rot')[1]);
      ctx.translate(curX + bw / 2, curY + bh / 2);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.translate(-bw / 2, -bh / 2);
      ctx.drawImage(bmp, 0, 0);
    } else if (isFlipped) {
      ctx.translate(curX + bw, curY);
      ctx.scale(-1, 1);
      ctx.drawImage(bmp, 0, 0);
    } else {
      ctx.drawImage(bmp, curX, curY);
    }
    ctx.restore();

    mapping[id] = { ax: curX, ay: curY, atlasIndex: currentAtlasIndex, aw: bw, ah: bh };
    
    curX += bw;
    maxRowH = Math.max(maxRowH, bh);
  }

  // Final atlas
  const finalBlob = await canvas.convertToBlob({ type: 'image/png' });
  atlasResults.push({ blob: finalBlob });

  // R58.2: Track actual atlas dimensions (max canvas ever used is MAX_ATLAS_SIZE x curY+maxRowH)
  const finalAtlasH = curY + maxRowH;
  const atlasWidth = MAX_ATLAS_SIZE;
  const atlasHeight = Math.min(MAX_ATLAS_SIZE, finalAtlasH || MAX_ATLAS_SIZE);

  // R54.3: Verify all tile mappings point to valid atlas indices
  for (const [id, m] of Object.entries(mapping)) {
    if (m.atlasIndex < 0 || m.atlasIndex >= atlasResults.length) {
      console.warn(`[Atlas Pack] Tile "${id}" has invalid atlasIndex ${m.atlasIndex} (max: ${atlasResults.length - 1})`);
    }
  }

  return { atlases: atlasResults, mapping, atlasWidth, atlasHeight };
}
