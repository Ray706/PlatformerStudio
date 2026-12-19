// PR29.1 / PR32.3: document mutations must go through commit() so undo/redo and
// the dirty flag see them. This guard scans editor and app code for direct writes
// to document paths, including writes made through a one-level alias such as
// `const m = state.map; m.width = 1`. Transient UI selection (selectedTile,
// selectedObject, activeLayerIndex, panX/panY, zoom, map.selection) is not a
// document write.
//
// Dependency-free: plain Node, reads source text only.
// Source-text contract (PR60.2): static lint over the editor sources for direct state writes.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// state.js and its split modules (state-*.js) are the store itself: their command
// handlers, load and normalize paths are where writes belong, so they are not scanned.
const files = [
  ...readdirSync(join(root, 'editor')).filter(f => f.endsWith('.js') && !/^state(-[a-z]+)?\.js$/.test(f)).map(f => join('editor', f)),
  ...readdirSync(join(root, 'utils')).filter(f => f.endsWith('.js')).map(f => join('utils', f)),
  'app.js',
];

// Paths that hold document data. A write to any of these outside commit() is
// a history bug.
const DOCUMENT_WRITE = [
  /\bstate\.map\.(name|tileSize|bgColor|levelMusicId|width|height|layers|entities|narrativeNodes|variables)\s*(?:=(?!=)|\+\+|--|\+=|-=)/,
  /\bstate\.map\.layers\[[^\]]+\]\.[A-Za-z_]\w*\s*=(?!=)/,
  /\bstate\.map\.(layers|entities|narrativeNodes)\.(push|splice|pop|shift|unshift)\(/,
  /\bstate\.project\.[A-Za-z_]\w*\s*=(?!=)/,
  /\bstate\.(sprites|sounds|midiFiles|overworld)\s*=(?!=)/,
  /\bstate\.sprites\.(push|splice)\(/,
  // Cell-level tile writes (data[r][c] / flat Int32Array data[i]) outside commit().
  /\.data\[[^\]]+\](?:\[[^\]]+\])?\s*=(?!=)/,
];

// Document roots that an alias may point at.
const ALIAS_ROOTS = /\bstate\.(map|project|sprites|sounds|midiFiles|overworld)\b(?!\.\w+\s*\()/;
// Transient properties that may be written through an alias (view state, not document data).
const TRANSIENT = /^(selection|selectedTile|selectedObject|activeLayerIndex|panX|panY|zoom)$/;

// Finds identifiers bound directly to a document root: `const m = state.map;`.
// One level only: `const l = state.map.layers[0]` is caught by the cell and layer rules.
export function findAliases(source) {
  const names = new Set();
  const re = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([^;\n]+)/g;
  let m;
  while ((m = re.exec(source))) {
    const rhs = m[2].trim();
    if (/^state\.(map|project|sprites|sounds|midiFiles|overworld)\s*(?:;|$|\))?/.test(rhs) && ALIAS_ROOTS.test(rhs)) names.add(m[1]);
  }
  return names;
}

// Writes through an alias: `m.width = 1`, `m.layers.push(x)`, `m.layers[0].name = x`.
export function aliasWriteRules(names) {
  const rules = [];
  for (const name of names) {
    const id = name.replace(/\$/g, '\\$');
    rules.push(new RegExp(`(^|[^\\w$.])${id}\\.(?!(?:${TRANSIENT.source.slice(1, -1)})\\b)[A-Za-z_]\\w*(?:\\.\\w+|\\[[^\\]]+\\])*\\s*(?:=(?!=)|\\+\\+|--|\\+=|-=)`));
    rules.push(new RegExp(`(^|[^\\w$.])${id}\\.(?!(?:${TRANSIENT.source.slice(1, -1)})\\b)[A-Za-z_]\\w*(?:\\.\\w+|\\[[^\\]]+\\])*\\.(push|splice|pop|shift|unshift)\\(`));
    rules.push(new RegExp(`(^|[^\\w$.])${id}\\[[^\\]]+\\]\\s*=(?!=)`));
  }
  return rules;
}

// Self-check: the alias detector must flag a deliberate alias write, or the
// guard would silently pass every alias bug.
{
  const sample = 'const m = state.map;\nm.width = 1;\n';
  const rules = aliasWriteRules(findAliases(sample));
  if (!rules.some(r => r.test('m.width = 1;'))) {
    console.error('state-direct-writes self-check failed: alias write not detected');
    process.exit(1);
  }
  if (rules.some(r => r.test('m.selection = null;'))) {
    console.error('state-direct-writes self-check failed: transient selection flagged');
    process.exit(1);
  }
}

// Known-good exceptions, each with a reason. Keep this list short.
const ALLOWED = [
  // app.js bootstraps the default document before the editor exists.
  { file: 'app.js', pattern: /state\.(map|project|activeLayerIndex)\b/, reason: 'bootstrap before first commit' },
  // The rendering worker keeps its own mirror of layer cells, updated from
  // messages the main thread already committed. It is not the document.
  { file: 'editor/rendering-worker.js', pattern: /\blayer\.data\[/, reason: 'worker-side mirror of committed layer cells' },
  // Fixture documents built inside the regression suite, not the live project.
  { file: 'utils/overworld-regression.js', pattern: /\blayer\.data\[/, reason: 'local fixture document inside the regression suite' },
  // Navigation keeps a private binary heap; it is not document data.
  { file: 'utils/navigation.js', pattern: /this\.data\[/, reason: 'private priority-queue heap' },
];

const failures = [];
let aliasCount = 0;
for (const file of files) {
  const source = readFileSync(join(root, file), 'utf8');
  const lines = source.split('\n');
  const aliasRules = aliasWriteRules(findAliases(source));
  aliasCount += aliasRules.length ? 1 : 0;
  lines.forEach((line, index) => {
    if (line.trim().startsWith('//')) return;
    const rules = [...DOCUMENT_WRITE, ...aliasRules];
    for (const rule of rules) {
      if (!rule.test(line)) continue;
      if (ALLOWED.some(entry => entry.file === file && entry.pattern.test(line))) continue;
      failures.push(`${file}:${index + 1}: ${line.trim().slice(0, 160)}`);
      break;
    }
  });
}

if (failures.length) {
  console.error('Direct document writes outside commit():');
  for (const f of failures) console.error('  ' + f);
  process.exit(1);
}
console.log(`state-direct-writes: OK (${files.length} files scanned, ${aliasCount} with document aliases)`);
