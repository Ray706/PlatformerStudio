// Type-check ratchet (PR54.6, PR56.2). Runs TypeScript over each configured scope with checkJs on
// and compares the error counts per file and error code with that scope's baseline. The suite fails
// only when a count rises above its baseline, so existing errors can be fixed gradually and new
// ones cannot slip in. Three scopes are ratcheted:
//   tests/typecheck.tsconfig.json        utils/ (baseline tests/typecheck-baseline.json, 0 errors)
//   tests/typecheck-wide.tsconfig.json   utils/, editor/ and export/ (tests/typecheck-wide-baseline.json, 0 errors)
//   tests/typecheck-strict.tsconfig.json utils/ with strict on (tests/typecheck-strict-baseline.json;
//                                        counts the modules utils/ imports too, e.g. editor/state.js)
// Skips (exit 0) when TypeScript is not installed.
//
//   node tests/typecheck.mjs               check every scope against its baseline
//   node tests/typecheck.mjs --update      rewrite every baseline after fixing errors
//   node tests/typecheck.mjs --lower       lower recorded counts to the real ones (never raises a count)
//   TYPESCRIPT_MODULE=/path/to/typescript.js node tests/typecheck.mjs   use a local copy
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const root = new URL('../', import.meta.url);
const SCOPES = [
  { name: 'utils', config: new URL('./typecheck.tsconfig.json', import.meta.url), baseline: new URL('./typecheck-baseline.json', import.meta.url) },
  { name: 'wide', config: new URL('./typecheck-wide.tsconfig.json', import.meta.url), baseline: new URL('./typecheck-wide-baseline.json', import.meta.url) },
  { name: 'strict', config: new URL('./typecheck-strict.tsconfig.json', import.meta.url), baseline: new URL('./typecheck-strict-baseline.json', import.meta.url) },
];

async function loadTypeScript() {
  const override = process.env.TYPESCRIPT_MODULE;
  try {
    if (override) {
      const require = createRequire(import.meta.url);
      return require(override);
    }
    return (await import('typescript')).default;
  } catch {
    return null;
  }
}

const ts = await loadTypeScript();
if (!ts) {
  console.log('typecheck: skipped (typescript is not installed; npm i -D typescript or set TYPESCRIPT_MODULE)');
  process.exit(0);
}

// Counts per "file|TSxxxx" for one scope. Paths are repo-relative so the baseline is portable.
async function countScope(scope) {
  const configText = await readFile(scope.config, 'utf8');
  const parsed = ts.parseConfigFileTextToJson(scope.config.pathname, configText);
  if (parsed.error) throw new Error(ts.flattenDiagnosticMessageText(parsed.error.messageText, '\n'));
  const config = ts.parseJsonConfigFileContent(parsed.config, ts.sys, new URL('./', scope.config).pathname);
  const program = ts.createProgram({ rootNames: config.fileNames, options: config.options });
  const counts = {};
  for (const d of ts.getPreEmitDiagnostics(program)) {
    if (d.category !== ts.DiagnosticCategory.Error) continue;
    const file = d.file ? new URL('file://' + d.file.fileName).pathname.replace(root.pathname, '') : '(global)';
    const key = file + '|TS' + d.code;
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

const update = process.argv.includes('--update');
const lower = process.argv.includes('--lower');
const failures = [];
for (const scope of SCOPES) {
  const counts = await countScope(scope);
  const total = Object.values(counts).reduce((n, c) => n + c, 0);
  if (update) {
    const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
    await writeFile(scope.baseline, JSON.stringify(sorted, null, 2) + '\n');
    console.log('typecheck: ' + scope.name + ' baseline written with ' + total + ' errors in ' + Object.keys(counts).length + ' file/code groups');
    continue;
  }
  const baseline = JSON.parse(await readFile(scope.baseline, 'utf8'));
  const regressions = [];
  for (const [key, count] of Object.entries(counts)) {
    const allowed = baseline[key] ?? 0;
    if (count > allowed) regressions.push(key + ': ' + count + ' (baseline ' + allowed + ')');
  }
  // PR60.5: a recorded count above the real count is stale. It must be lowered, so the ratchet tightens.
  const stale = Object.entries(baseline)
    .filter(([key, allowed]) => (counts[key] ?? 0) < allowed)
    .map(([key, allowed]) => key + ': ' + (counts[key] ?? 0) + ' (baseline ' + allowed + ')');
  if (lower) {
    if (regressions.length) {
      failures.push(scope.name + ' (not lowered; new errors):\n  ' + regressions.join('\n  '));
      continue;
    }
    const next = {};
    for (const [key, allowed] of Object.entries(baseline)) {
      const count = counts[key] ?? 0;
      if (count > 0) next[key] = Math.min(allowed, count);
    }
    const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
    await writeFile(scope.baseline, JSON.stringify(sorted, null, 2) + '\n');
    console.log('typecheck: ' + scope.name + ' baseline lowered (' + stale.length + ' entries changed)');
    continue;
  }
  if (regressions.length) {
    failures.push(scope.name + ':\n  ' + regressions.join('\n  '));
    continue;
  }
  if (stale.length) {
    failures.push(scope.name + ' (baseline above the real count; run node tests/typecheck.mjs --lower):\n  ' + stale.join('\n  '));
    continue;
  }
  const baseTotal = Object.values(baseline).reduce((n, c) => n + c, 0);
  console.log('typecheck: ' + scope.name + ' passed (' + total + ' errors, baseline ' + baseTotal + ')');
}
if (failures.length) {
  console.error('typecheck: baseline mismatch:\n' + failures.join('\n'));
  console.error('Fix new errors. After fixing errors, run node tests/typecheck.mjs --lower (it never raises a count).');
  process.exit(1);
}
