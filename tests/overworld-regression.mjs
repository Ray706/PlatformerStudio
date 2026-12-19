// Runs the browser-runnable Overworld regression suite (utils/overworld-regression.js)
// in Node, so its document, layer, export preflight and graph-reference checks gate
// every change. DOM checks inside the suite skip themselves when no document exists.
// Run: node tests/overworld-regression.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs();

globalThis.window ??= globalThis;

const { runOverworldRegressionSuite } = await import(pathToFileURL(path.join(root, 'utils/overworld-regression.js')).href);
const report = runOverworldRegressionSuite();
const failed = report.results.filter(result => !result.ok);
for (const result of failed) console.error('FAILED: ' + result.name + ' - ' + result.error);
assert.equal(report.failed, 0, 'overworld regression suite has failing cases');
assert.ok(report.passed >= 8, 'overworld regression suite ran too few cases: ' + report.passed);
console.log('overworld-regression: ' + report.passed + ' cases passed');
