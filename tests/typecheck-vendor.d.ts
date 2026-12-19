// Ambient declarations for bare module specifiers that utils/ imports through
// the browser import map (see index.html). The packages are not installed in
// the project, so their types are declared as `any` to keep the check honest
// about the project's own code, not the vendored libraries.
declare module 'yaml';
declare module 'fast-json-patch';
declare module 'preact/compat';
declare module 'htm';
