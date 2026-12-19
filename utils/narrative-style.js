/**
 * PR52.5: opt-in shared styling for legacy narrative boxes.
 *
 * A narrative node without a `style` key keeps the exact legacy renderer and
 * appearance; nothing is migrated implicitly. A styled node stores a stable
 * interface ID (and optionally a font ID and box size) that resolves through the
 * same shared scene-asset registry as Director Speak directions.
 */

export const NARRATIVE_STYLE_MIN_SIZE = 16;
export const NARRATIVE_STYLE_MAX_SIZE = 4096;

/** @param {unknown} value @returns {value is string} */
const isId = (value) => typeof value === "string" && value.length > 0 && value.length <= 200;

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {number}
 */
function boundedInteger(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < NARRATIVE_STYLE_MIN_SIZE || number > NARRATIVE_STYLE_MAX_SIZE)
    throw new Error(
      label + " must be a whole number from " + NARRATIVE_STYLE_MIN_SIZE + " to " + NARRATIVE_STYLE_MAX_SIZE + ".",
    );
  return number;
}

/**
 * Returns undefined for an absent style (legacy), or a fresh normalized style.
 * Throws on malformed input so a bad value cannot reach the renderer.
 */
/**
 * @param {{ styleId?: unknown, fontId?: unknown, width?: unknown, height?: unknown } | null | undefined} style
 */
export function normalizeNarrativeStyle(style) {
  if (style === undefined || style === null) return undefined;
  if (typeof style !== "object" || Array.isArray(style))
    throw new Error("Narrative style must be an object.");
  if (!isId(style.styleId)) throw new Error("Narrative style needs a styleId.");
  /** @type {{ styleId: string, fontId?: string, width?: number, height?: number }} */
  const normalized = { styleId: style.styleId };
  if (style.fontId !== undefined && style.fontId !== null) {
    if (!isId(style.fontId)) throw new Error("Narrative style fontId must be a string.");
    normalized.fontId = style.fontId;
  }
  if (style.width !== undefined) normalized.width = boundedInteger(style.width, "Narrative style width");
  if (style.height !== undefined) normalized.height = boundedInteger(style.height, "Narrative style height");
  return normalized;
}

/** Interface and font IDs referenced by styled narrative nodes across the given levels. */
/**
 * @param {Array<{ narrativeNodes?: Array<{ style?: { styleId: string, fontId?: string | null } | null } | null> | null } | null> | null | undefined} levels
 */
export function narrativeStyleRefs(levels) {
  const styleIds = new Set();
  const fontIds = new Set();
  for (const level of levels || [])
    for (const node of level?.narrativeNodes || []) {
      if (!node || node.style === undefined || node.style === null) continue;
      styleIds.add(node.style.styleId);
      if (node.style.fontId) fontIds.add(node.style.fontId);
    }
  return { styleIds, fontIds };
}
