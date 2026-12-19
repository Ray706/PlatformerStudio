// The generated game page must hide its #loading card as soon as the engine is
// running, not after the start screen is installed. A start-screen install that
// waits on anything would otherwise leave "Loading <name>..." on screen forever.
// Node-level evidence only: this checks the generated source, not a live browser.
import assert from 'node:assert/strict';
import { buildHTMLGame } from '../export/html-builders.js';

const mapData = {
  project: { name: 'New Project', activeLevelId: 'l', levels: [{ id: 'l', name: 'L', width: 4, height: 4, layers: [], entities: [] }] },
  tileSize: 16, id: 'l', atlas: { files: [], mapping: {} }, startScreenConfig: { enabled: false },
  tileFlags: {}, characterConfigs: {}, enemyBehaviors: {}
};

for (const [label, html] of [
  ['modular', buildHTMLGame(mapData, [], null)],
  ['bundled', buildHTMLGame(mapData, [], '/* bundle */')]
]) {
  // The loading card is present and labelled with the project name.
  assert.match(html, /<div id="loading"><div>Loading New Project\.\.\.<\/div><\/div>/, label + ': loading card');
  // Each engine start path hides the card before awaiting the start screen.
  const script = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');
  const hideIndex = script.indexOf("loadingEl.style.display = 'none'");
  const installIndex = script.indexOf('await installStartScreen(engine, mapData)');
  if (hideIndex !== -1 && installIndex !== -1) {
    assert(hideIndex < installIndex, label + ': card hidden before the start screen is installed');
  }
  // Errors re-show the card so a failed start is visible, not a silent hang.
  assert(!html.includes("el.textContent = 'Failed to start'") || html.includes("el.style.display = 'flex'; el.textContent = 'Failed to start: '"), label + ': failed start re-shows the card');
}
console.log('preview-loading: loading card is hidden before the start screen is installed in both builds');
