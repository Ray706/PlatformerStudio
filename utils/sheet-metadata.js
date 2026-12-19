// Validates the semantic metadata block (MapPackMeta) that sprite-sheet YAML
// files may carry next to their frame list. Pure functions with no DOM or
// state access, so they can run in the editor and in Node tests.

// Semantic roles present in the bundled overworld sheet; not general sprite categories.
export const MAP_PACK_CATEGORIES = Object.freeze(['terrain', 'decoration', 'path', 'node', 'player', 'water']);

/** @param {unknown} value @returns {value is string} */
const isNonEmptyString = value => typeof value === 'string' && value.trim() !== '';

// Returns { metadata: Map<id, entry>, issues: [{ level, id, message }] }.
// Entries that cannot be used (not an object, no id, or a repeated id) are left out
// of the map and reported. Entries with a bad name, category, or tags are kept with
// a warning, so a broken sheet is visible in diagnostics and nothing disappears silently.
// Options:
//   tileIds     Set of frame IDs; metadata for unknown IDs is reported.
//   frames      [{ id, sw, sh }] source sizes; frames that differ from frameSize
//               are reported (the MapPack contract is 64x64 cells).
//   categories  Iterable of allowed category names; other categories are reported.
//               Omit to accept any category.
// Returns { metadata, issues, fatal }. `fatal` is true when any entry was an
// error, so callers can stop before rendering a palette from broken metadata.
/**
 * @param {{ MapPackMeta?: unknown } | null | undefined} parsedDocument
 * @param {{ tileIds?: Set<string> | null, frames?: Array<{ id: string, sw?: number, sh?: number }> | null, categories?: Iterable<string> | null, frameSize?: number }} [options]
 */
export function readSheetMetadata(parsedDocument, { tileIds = null, frames = null, categories = null, frameSize = 64 } = {}) {
  /** @type {Array<{ level: string, id: string | null, message: string }>} */
  const issues = [];
  /** @type {Map<string, any>} */
  const metadata = new Map();
  const allowedCategories = categories ? new Set(categories) : null;
  // Lower-cased, trimmed display name -> id of the first entry that used it. Later
  // entries with the same name get a warning, because the palette would show two
  // tiles under one label.
  /** @type {Map<string, string>} */
  const displayNames = new Map();
  const finish = () => ({ metadata, issues, fatal: issues.some(issue => issue.level === 'error') });
  if (frames) {
    const seen = new Set();
    for (const frame of frames) {
      if (!frame || seen.has(frame.id)) continue;
      seen.add(frame.id);
      if (frame.sw !== undefined && frame.sh !== undefined && (frame.sw !== frameSize || frame.sh !== frameSize)) {
        issues.push({ level: 'warn', id: frame.id, message: 'Frame ' + frame.id + ' is ' + frame.sw + 'x' + frame.sh + '; the sheet contract is ' + frameSize + 'x' + frameSize + '.' });
      }
    }
  }
  const raw = parsedDocument && parsedDocument.MapPackMeta;
  if (raw === undefined || raw === null) return finish();
  if (!Array.isArray(raw)) {
    issues.push({ level: 'error', id: null, message: 'MapPackMeta must be a list of entries.' });
    return finish();
  }
  raw.forEach((entry, index) => {
    const where = 'MapPackMeta[' + index + ']';
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      issues.push({ level: 'error', id: null, message: where + ' is not an object.' });
      return;
    }
    if (!isNonEmptyString(entry.id)) {
      issues.push({ level: 'error', id: null, message: where + ' has no id.' });
      return;
    }
    const id = String(entry.id);
    if (metadata.has(id)) {
      issues.push({ level: 'error', id, message: 'Duplicate metadata entry for ' + id + '; the first is kept.' });
      return;
    }
    if (tileIds && !tileIds.has(id)) {
      issues.push({ level: 'warn', id, message: 'Metadata for ' + id + ' does not match any frame in the sheet.' });
    }
    if (entry.name !== undefined && !isNonEmptyString(entry.name)) {
      issues.push({ level: 'warn', id, message: 'Name for ' + id + ' must be a non-empty string.' });
    }
    if (entry.category !== undefined && !isNonEmptyString(entry.category)) {
      issues.push({ level: 'warn', id, message: 'Category for ' + id + ' must be a non-empty string.' });
    }
    if (allowedCategories && isNonEmptyString(entry.category) && !allowedCategories.has(entry.category)) {
      issues.push({ level: 'warn', id, message: 'Unknown category "' + entry.category + '" for ' + id + '; expected one of: ' + [...allowedCategories].join(', ') + '.' });
    }
    if (isNonEmptyString(entry.name)) {
      const key = entry.name.trim().toLowerCase();
      if (displayNames.has(key)) {
        issues.push({ level: 'warn', id, message: 'Display name "' + entry.name.trim() + '" is also used by ' + displayNames.get(key) + '; names should be unique.' });
      } else {
        displayNames.set(key, id);
      }
    }
    if (entry.tags !== undefined && !Array.isArray(entry.tags)) {
      issues.push({ level: 'warn', id, message: 'Tags for ' + id + ' must be a list; they are ignored.' });
    }
    metadata.set(id, {
      ...entry,
      id,
      name: isNonEmptyString(entry.name) ? entry.name : undefined,
      category: isNonEmptyString(entry.category) ? entry.category : undefined,
      tags: Array.isArray(entry.tags) ? entry.tags : [],
    });
  });
  // One summary line, not one per frame. A sheet with no MapPackMeta block returned
  // earlier, so this only runs when some metadata exists.
  if (tileIds) {
    const covered = [...tileIds].filter(id => !metadata.has(id));
    if (metadata.size > 0 && covered.length > 0) {
      issues.push({ level: 'info', id: null, message: covered.length + ' frame(s) have no metadata entry.' });
    }
  }
  return finish();
}
