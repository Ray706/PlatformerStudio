/** Assemble the shared browser/editor Director modules into the exported engine module. */
export function bundleDirectorSources(sources) {
  return sources.map(source => source.replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '')).join('\n');
}
