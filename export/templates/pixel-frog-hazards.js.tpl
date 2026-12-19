// Pixel Frog hazards. Pure helpers, loaded before engine.js.tpl so they can be
// tested in Node. Each Pixel Frog hazard is its own entity kind.

// Static floor spikes in four orientations (pf_spikes_up, _down, _left, _right).
const PF_SPIKE_SUBTYPES = new Set(['pf_spikes_up', 'pf_spikes_down', 'pf_spikes_left', 'pf_spikes_right']);

function isPixelFrogSpike(entity) {
  return PF_SPIKE_SUBTYPES.has(String(entity?.subtype || ''));
}

// Spikes hurt anywhere inside their own cell and nowhere outside it.
function pixelFrogSpikeRect(entity) {
  return { x: entity.x, y: entity.y, w: entity.w, h: entity.h };
}
