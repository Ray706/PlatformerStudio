import { state } from './state.js';
import { events } from '../utils/events.js';
import { html, useState, useEffect, useRef } from '../utils/vdom.js';

function FXFrame({ tileId }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const source = state.sprites.flatMap(sprite => (sprite.tiles || []).map(tile => ({ sprite, tile })))
      .find(entry => entry.tile.id === tileId && entry.sprite.img);
    if (!canvas || !source) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    const { tile, sprite } = source;
    const scale = Math.min(canvas.width / tile.sw, canvas.height / tile.sh);
    const width = tile.sw * scale;
    const height = tile.sh * scale;
    ctx.drawImage(sprite.img, tile.sx, tile.sy, tile.sw, tile.sh,
      (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  }, [tileId, state.sprites, state.sprites.length]);
  return html`<canvas ref=${canvasRef} width="40" height="40" style="width:40px;height:40px;image-rendering:pixelated;background:var(--surface3);border-radius:3px;"></canvas>`;
}

export function FXPanel() {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    const offMap = events.on('map-changed', refresh);
    const offSprites = events.on('sprites-changed', refresh);
    return () => { offMap(); offSprites(); };
  }, []);
  const animations = Object.entries(state.fxAnimations || {}).sort(([a], [b]) => a.localeCompare(b));
  void revision;
  return html`
    <div style="display:flex;flex-direction:column;gap:6px;padding:8px;">
      ${animations.length ? animations.map(([id, animation]) => html`
        <div key=${id} style="display:flex;align-items:center;gap:8px;padding:7px;background:var(--surface2);border:1px solid var(--border);border-radius:4px;min-width:0;">
          <div style="flex:1;min-width:0;"><div style="font-size:11px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${id}</div>
            <div style="font-size:9px;color:var(--text-dim);">${animation.frames?.length || 0} frames · ${animation.fps || 10} fps${animation.loop ? ' · loop' : ''}</div></div>
          <div style="display:flex;gap:2px;overflow:hidden;">${(animation.frames || []).slice(0, 4).map((frame, index) => {
            const tileId = typeof frame === 'object' ? frame.id : frame;
            return html`<${FXFrame} key=${id + index} tileId=${tileId} />`;
          })}</div>
        </div>
      `) : html`<div style="padding:16px;text-align:center;color:var(--text-dim);font-size:11px;">No FX animations available.</div>`}
    </div>
  `;
}