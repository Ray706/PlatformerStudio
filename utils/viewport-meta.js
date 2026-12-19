// PR53.6: the one viewport declaration for every HTML shell the project emits.
// Pinch-zoom stays enabled (no maximum-scale, no user-scalable=no); see docs/trust-model.md.
export const VIEWPORT_META = 'width=device-width, initial-scale=1.0';

export function viewportMetaTag() {
  return `<meta name="viewport" content="${VIEWPORT_META}"/>`;
}
