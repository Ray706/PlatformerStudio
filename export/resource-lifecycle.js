/** Bitmap ownership shared by preview and every export preparation stage. */
const disposed = new WeakSet();
export function disposeTileBitmaps(bitmaps) {
  for (const bitmap of Object.values(bitmaps || {}))
    if (bitmap && typeof bitmap.close === "function" && !disposed.has(bitmap)) {
      disposed.add(bitmap);
      try {
        bitmap.close();
      } catch {
        /* Best effort on older browser implementations. */
      }
    }
}
/**
 * @param {string[]} ids
 * @param {Map<any, {image: any, tile: {sx: number, sy: number, sw: number, sh: number}}>} sources
 * @param {{
 *   createBitmap: (image: any, sx: number, sy: number, sw: number, sh: number) => Promise<any>,
 *   onProgress?: (percent: number, message?: string) => void,
 *   signal?: AbortSignal,
 *   yieldBetween?: () => Promise<void>,
 * }} options
 */
export async function collectBitmapBatches(
  ids,
  sources,
  {
    createBitmap,
    onProgress,
    signal,
    yieldBetween = () => new Promise((resolve) => setTimeout(resolve, 0)),
  },
) {
  const bitmaps = {};
  const check = () => {
    if (signal?.aborted)
      throw signal.reason || new Error("Bitmap collection canceled.");
  };
  try {
    check();
    for (let start = 0; start < ids.length; start += 50) {
      const batch = ids.slice(start, start + 50);
      // Promise.all rejects early: a late successful allocation would escape cleanup.
      const settled = await Promise.allSettled(
        batch.map(async (id) => {
          const source = sources.get(id);
          if (!source) return;
          bitmaps[id] = await createBitmap(
            source.image,
            source.tile.sx,
            source.tile.sy,
            source.tile.sw,
            source.tile.sh,
          );
        }),
      );
      const failed = settled.find((result) => result.status === "rejected");
      if (failed) throw failed.reason;
      check();
      onProgress?.(
        Math.round(
          (Math.min(ids.length, start + 50) / Math.max(1, ids.length)) * 100,
        ),
      );
      if (start + 50 < ids.length) await yieldBetween();
    }
    check();
    return bitmaps;
  } catch (error) {
    disposeTileBitmaps(bitmaps);
    throw error;
  }
}

/** Own all preview URLs until modal unmount; also dispose on failed builds. */
export function createPreviewResources(urlAPI = URL) {
  const urls = new Set();
  let disposed = false;
  const create = (source, type) => {
    if (disposed) throw new Error('Preview resources already disposed');
    const url = urlAPI.createObjectURL(new Blob([source], { type }));
    urls.add(url);
    return url;
  };
  return {
    createScriptURL: source => create(source, 'text/javascript;charset=utf-8'),
    createDocumentURL: html => create(html, 'text/html;charset=utf-8'),
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const url of urls) urlAPI.revokeObjectURL(url);
      urls.clear();
    }
  };
}
