// Source-text contract (PR60.2): Defect-class check without a DOM: confirms the vdom hooks the HUD designer uses are imported in editor/properties-panel.js (the component cannot mount in Node).
// PR56.1 / R19-02: HudLayoutDesigner smoke check without a DOM.
// Mounting the component needs a DOM, which this repo does not vendor. So this test checks
// the defect class that broke it: every vdom hook the panel calls must be imported, and
// the designer's defaults and render path must exist.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pathModule from 'node:path';

const root = pathModule.resolve(pathModule.dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(pathModule.join(root, 'editor/properties-panel.js'), 'utf8');

const importLine = source.match(/import \{([^}]*)\} from '\.\.\/utils\/vdom\.js';/);
assert.ok(importLine, 'properties-panel.js imports from utils/vdom.js');
const imported = new Set(importLine[1].split(',').map(s => s.trim()).filter(Boolean));

const usedHooks = new Set([...source.matchAll(/\buse[A-Z][A-Za-z]*(?=\()/g)].map(m => m[0]));
assert.ok(usedHooks.size > 0, 'panel uses hooks');
for (const hook of usedHooks) {
  assert.ok(imported.has(hook), hook + ' is called in properties-panel.js but not imported from utils/vdom.js');
}

const designerStart = source.indexOf('function HudLayoutDesigner(');
assert.ok(designerStart >= 0, 'HudLayoutDesigner is defined');
const designer = source.slice(designerStart, source.indexOf('\n}\n', designerStart));
assert.ok(/useRef\(null\)/.test(designer), 'designer uses useRef for its screen and drag refs');
assert.ok(source.includes('const HUD_LAYOUT_DEFAULTS'), 'designer defaults exist');
assert.ok(/return html`/.test(designer), 'designer returns a vdom tree');

console.log('HUD designer smoke check passed. hooks checked:', [...usedHooks].join(', '));
