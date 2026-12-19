// Pure HTML and bootstrap source generation, shared by preview and ZIP export.
import { getExportResolution, normalizeExportZoom } from './export-resolution.js';
import { viewportMetaTag } from '../utils/viewport-meta.js';

export function buildStartScreenBootstrapSource() {
  return `
function installDeveloperLevelSelect(engine) {
  const overlay = document.getElementById('dev-level-select');
  const list = document.getElementById('dev-level-list');
  if (!overlay || !list) return;
  let returnState = null;

  const close = restoreState => {
    overlay.classList.remove('active');
    engine._devLevelSelectOpen = false;
    if (restoreState && returnState) {
      engine.gameState = returnState.gameState;
      engine.overworldMode = returnState.overworldMode;
      engine.overworldState = returnState.overworldState;
    }
    returnState = null;
  };

  const selectLevel = level => {
    close(false);
    engine.overworldMode = false;
    engine.switchLevel(level.id, { skipCutscene: true });
  };

  list.replaceChildren();
  (engine.project.levels || []).forEach((level, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'level-select-option';
    button.textContent = (index + 1) + '. ' + (level.name || 'Level ' + (index + 1));
    button.addEventListener('click', () => selectLevel(level));
    list.appendChild(button);
  });

  document.getElementById('dev-level-resume')?.addEventListener('click', () => close(true));
  // Touch access to the display scaling readout (the backtick key is not
  // available on touch devices): resume play and toggle the readout panel.
  document.getElementById('dev-scale-check')?.addEventListener('click', () => {
    close(true);
    engine.toggleDebugPanel?.();
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close(true);
  });
  document.addEventListener('keydown', event => {
    if (event.code === 'F2') {
      if (document.getElementById('start-screen')?.classList.contains('active')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!engine._devLevelSelectOpen) engine.openDevLevelSelect?.();
      return;
    }
    if (event.key === 'Escape' && engine._devLevelSelectOpen) {
      event.preventDefault();
      event.stopImmediatePropagation();
      close(true);
    }
  }, true);

  engine.openDevLevelSelect = () => {
    const startScreen = document.getElementById('start-screen');
    if (engine.recording.mode !== 'idle' || startScreen?.classList.contains('active')) return;
    returnState = {
      gameState: engine.gameState,
      overworldMode: engine.overworldMode,
      overworldState: engine.overworldState
    };
    engine._devLevelSelectOpen = true;
    overlay.classList.add('active');
  };
}

async function installStartScreen(engine, mapData) {
  installDeveloperLevelSelect(engine);
  const config = mapData.startScreenConfig || engine.startScreenConfig || {};
  const overlay = document.getElementById('start-screen');
  if (!overlay) return;

  const levelId = config.startLevelId || engine.activeLevelId;
  const recording = config.enabled === true && engine.recordings.find(candidate =>
    candidate.id === config.recordingId &&
    Array.isArray(candidate.events) &&
    candidate.events.length
  );
  const recordingLevelId = recording?.levelId || levelId;
  const recordingStartsInOverworld = recording?.startInOverworld === true;
  if (config.enabled === true) {
    engine.resetForRecording(
      recording ? recordingLevelId : levelId,
      recording ? recordingStartsInOverworld : false
    );
  }
  const title = document.getElementById('start-screen-title');
  const titleImage = document.getElementById('start-screen-title-image');
  const legacyTitleTile = document.getElementById('start-screen-title-tile');
  const button = document.getElementById('start-screen-button');
  const levelsButton = document.getElementById('start-screen-levels');
  const homePanel = document.getElementById('start-screen-home');
  const levelSelectPanel = document.getElementById('start-screen-level-select');
  const levelList = document.getElementById('start-screen-level-list');
  const backButton = document.getElementById('start-screen-level-back');
  const titleText = config.title || mapData.project?.name || 'My Game';
  title.textContent = titleText;
  title.style.fontFamily = Engine.titleFont ? await Engine.titleFont(engine.project, config.fontFamily) : (config.fontFamily || 'monospace');
  title.hidden = false;
  titleImage.hidden = true;
  titleImage.removeAttribute('src');
  legacyTitleTile.hidden = true;
  if (config.titleImageDataUrl) {
    titleImage.src = config.titleImageDataUrl;
    try {
      if (typeof titleImage.decode === 'function') {
        await titleImage.decode();
      } else if (titleImage.complete) {
        if (!titleImage.naturalWidth) throw new Error('Invalid title image');
      } else {
        await new Promise((resolve, reject) => {
          titleImage.onload = resolve;
          titleImage.onerror = reject;
        });
      }
      if (titleImage.naturalWidth && titleImage.naturalHeight) {
        titleImage.alt = titleText;
        title.hidden = true;
        titleImage.hidden = false;
      }
    } catch {
      titleImage.removeAttribute('src');
    }
  } else if (config.titleTileId) {
    const mapping = engine.renderer.atlas.mapping[config.titleTileId];
    const image = mapping && engine.renderer.atlas.imgs[mapping.atlasIndex || 0];
    if (mapping && image) {
      legacyTitleTile.width = mapping.aw;
      legacyTitleTile.height = mapping.ah;
      const context = legacyTitleTile.getContext('2d');
      context.clearRect(0, 0, mapping.aw, mapping.ah);
      context.drawImage(image, mapping.ax, mapping.ay, mapping.aw, mapping.ah, 0, 0, mapping.aw, mapping.ah);
      const scale = Math.min(8, 680 / mapping.aw, 180 / mapping.ah);
      legacyTitleTile.style.width = Math.max(1, Math.round(mapping.aw * scale)) + 'px';
      legacyTitleTile.style.height = Math.max(1, Math.round(mapping.ah * scale)) + 'px';
      legacyTitleTile.setAttribute('aria-label', titleText);
      title.hidden = true;
      legacyTitleTile.hidden = false;
    }
  }
  overlay.style.setProperty('--start-screen-bg', config.bgColor || '#111111');
  if (config.enabled === true) overlay.classList.add('active');
  if (config.showPressStart === false) button.hidden = true;
  levelsButton.hidden = !!engine.hasOverworld;

  let selectedLevelId = levelId;
  const populateStartLevels = () => {
    levelList.replaceChildren();
    const levels = (engine.project.levels || []).filter(candidate =>
      candidate.id === levelId || engine.clearedLevelIds.has(candidate.id)
    );
    levels.forEach(level => {
      const index = engine.project.levels.indexOf(level);
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'level-select-option';
      const stateLabel = engine.clearedLevelIds.has(level.id) ? ' · Cleared' : ' · Start level';
      option.textContent = (index + 1) + '. ' + (level.name || 'Level ' + (index + 1)) + stateLabel;
      option.addEventListener('click', () => {
        selectedLevelId = level.id;
        beginGame();
      });
      levelList.appendChild(option);
    });
  };

  let dismissed = config.enabled !== true;
  let demoTimer = null;
  const playDemo = () => {
    if (dismissed || !recording) return;
    if (engine.recording.play(recording, {
      levelId: recordingLevelId,
      startInOverworld: recordingStartsInOverworld,
      onComplete: () => {
        if (dismissed) return;
        engine.resetForRecording(recordingLevelId, recordingStartsInOverworld);
        demoTimer = setTimeout(playDemo, 700);
      }
    })) return;
  };
  const dismissStartScreen = () => {
    if (dismissed) return false;
    dismissed = true;
    clearTimeout(demoTimer);
    overlay.classList.remove('active');
    document.removeEventListener('keydown', beginOnKey);
    overlay.removeEventListener('click', onOverlayClick);
    button.removeEventListener('click', beginGame);
    levelsButton.removeEventListener('click', showLevelSelect);
    backButton.removeEventListener('click', showStartHome);
    return true;
  };
  engine._dismissStartScreen = dismissStartScreen;
  const beginGame = () => {
    if (!dismissStartScreen()) return;
    engine.recording.stop();
    engine.resetForRecording(selectedLevelId, false);
  };
  const showLevelSelect = event => {
    event?.stopPropagation();
    populateStartLevels();
    homePanel.hidden = true;
    levelSelectPanel.hidden = false;
  };
  const showStartHome = event => {
    event?.stopPropagation();
    levelSelectPanel.hidden = true;
    homePanel.hidden = false;
  };
  const onOverlayClick = event => {
    if (event.target.closest('button') || levelSelectPanel.contains(event.target)) return;
    beginGame();
  };
  const beginOnKey = event => {
    if (['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    if (!levelSelectPanel.hidden) {
      if (event.key === 'Escape') showStartHome();
      return;
    }
    beginGame();
  };
  const attachStartScreenListeners = () => {
    button.addEventListener('click', beginGame);
    levelsButton.addEventListener('click', showLevelSelect);
    backButton.addEventListener('click', showStartHome);
    overlay.addEventListener('click', onOverlayClick);
    document.addEventListener('keydown', beginOnKey);
  };
  engine._showStartScreen = () => {
    if (!dismissed) return;
    dismissed = false;
    clearTimeout(demoTimer);
    selectedLevelId = levelId;
    homePanel.hidden = false;
    levelSelectPanel.hidden = true;
    button.hidden = config.showPressStart === false;
    levelsButton.hidden = !!engine.hasOverworld;
    if (engine.recording.mode !== 'idle') {
      engine.recording.onComplete = null;
      engine.recording.stop();
    }
    engine.resetForRecording(
      recording ? recordingLevelId : levelId,
      recording ? recordingStartsInOverworld : false
    );
    overlay.classList.add('active');
    attachStartScreenListeners();
    demoTimer = setTimeout(playDemo, 900);
  };
  if (!dismissed) {
    attachStartScreenListeners();
    demoTimer = setTimeout(playDemo, 900);
  }
}
`;
}

export function buildHTMLGame(mapData, soundsData, bundledJS, fallbackTheme, { scriptURLForSource } = /** @type {{ scriptURLForSource?: (source: string) => string }} */ ({})) {
  const exportResolution = getExportResolution(mapData.project?.exportZoom, mapData.editorZoom);
  const EXPORT_ZOOM = normalizeExportZoom(mapData.project?.exportZoom);
  const theme = mapData.themeConfig || fallbackTheme || { accent: '#00aaff', surface: '#1a1a1a', bg: '#111111', text: '#e8e8e8' };
  const escapeHtml = value => String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const safeProjectName = escapeHtml(mapData.project?.name || 'Platformer Game');
  const safeTheme = {
    accent: escapeHtml(theme.accent || '#00aaff'),
    surface: escapeHtml(theme.surface || '#1a1a1a'),
    bg: escapeHtml(theme.bg || '#111111'),
    text: escapeHtml(theme.text || '#e8e8e8')
  };
  const safeMapJson = JSON.stringify(mapData).replace(/</g, '\\u003c');
  const safeSoundsJson = JSON.stringify(soundsData || []).replace(/</g, '\\u003c');

  // ES Module mode (bundledJS === null): load game.js which fetches
  // map.json and sounds.json at runtime. This keeps index.html small.
  // Bundled mode (bundledJS is a string): inline everything for preview.
  let moduleScript = bundledJS === null
    ? `\n  <script type="module" src="./game.js"></script>`
    : `
  <script>
    ${bundledJS}
    ${buildStartScreenBootstrapSource()}

    async function initGame(mapData, soundsData) {
      const canvas = document.getElementById('gameCanvas');
      const WORLD_VIEWPORT_W = ${exportResolution.worldWidth}, WORLD_VIEWPORT_H = ${exportResolution.worldHeight};
      const editorZoom = ${exportResolution.renderScale};
      const VIEWPORT_W = ${exportResolution.renderWidth}, VIEWPORT_H = ${exportResolution.renderHeight};
      canvas.width = VIEWPORT_W; canvas.height = VIEWPORT_H;

      const atlases = [];
      for (const file of mapData.atlas.files) {
        const img = new Image();
        await new Promise((res, rej) => { 
          img.onload = res; 
          img.onerror = () => rej(new Error('Failed to load atlas: ' + file.slice(0, 100)));
          img.src = file; 
        });
        atlases.push(img);
      }
      const atlas = { imgs: atlases, mapping: mapData.atlas.mapping };

      const audio = new AudioManager(soundsData, mapData.midiFiles || []);
      const narrative = new NarrativeManager(mapData.narrativeNodes || [], mapData.variables || {});
      const rescaleMode = mapData.project?.rescaleMode || 'nearest';
      const renderer = new Renderer(canvas, {}, mapData.tileSize, atlas, rescaleMode, mapData.tileFlags);
      canvas.style.imageRendering = rescaleMode === 'bicubic' ? 'auto' : 'pixelated';
      renderer._tileAnimations = mapData.tileAnimations || {};
      renderer._tileAnimSpeed = mapData.tileAnimSpeed || {};

      const runtimeProject = mapData.project || mapData;
      const startScreenConfig = mapData.startScreenConfig || runtimeProject.startScreenConfig || {};
      const demoRecording = startScreenConfig.enabled
        ? (runtimeProject.recordings || []).find(recording =>
          recording.id === startScreenConfig.recordingId &&
          Array.isArray(recording.events) &&
          recording.events.length
        )
        : null;
      const runtimeLevelId = startScreenConfig.enabled
        ? (demoRecording?.levelId || startScreenConfig.startLevelId || runtimeProject.activeLevelId)
        : runtimeProject.activeLevelId;
      if (Engine.prepareFonts) await Engine.prepareFonts(runtimeProject, startScreenConfig);
  const engine = new Engine({
        project: mapData.project || mapData,
        activeLevelId: runtimeLevelId,
        canvas, audio, narrative, renderer,
        VIEWPORT_W, VIEWPORT_H,
        WORLD_VIEWPORT_W, WORLD_VIEWPORT_H,
        tileSize: mapData.tileSize,
        editorZoom,
        tileFlags: mapData.tileFlags,
        tileAnimations: mapData.tileAnimations,
        tileAnimSpeed: mapData.tileAnimSpeed,
        entityAnimations: mapData.entityAnimations,
        fxAnimations: mapData.fxAnimations,
        entityFxDefaults: mapData.entityFxDefaults,
        characterConfigs: mapData.characterConfigs,
        enemyBehaviors: mapData.enemyBehaviors,
        attractModeData: mapData.attractModeData,
        overworld: mapData.overworld,
        startScreenConfig,
        recordings: runtimeProject.recordings || []
      });

      console.info('[PlatformerStudio] render surface ' + VIEWPORT_W + 'x' + VIEWPORT_H + ', camera covers ' + WORLD_VIEWPORT_W + 'x' + WORLD_VIEWPORT_H + ' world px (Export Zoom ${EXPORT_ZOOM}), magnification ' + Math.round(editorZoom * 100) + '%; ' + engine.tileSize + 'px tiles draw ' + (engine.tileSize * engine.renderScale) + 'px wide, showing ' + (WORLD_VIEWPORT_W / engine.tileSize) + ' x ' + (WORLD_VIEWPORT_H / engine.tileSize) + ' cells');
      engine.start();
      // Hide the loading card as soon as the engine runs; the start screen
      // is an overlay on top of it and must never keep the card on screen.
      const loadingEl = document.getElementById('loading');
      if (loadingEl) loadingEl.style.display = 'none';
      await installStartScreen(engine, mapData);

      function rescale() {
        // Fit the logical game viewport inside the actual visual viewport.
        // visualViewport avoids mobile browser chrome changing the crop, while
        // the small inset keeps the canvas border out of the fit calculation.
        const vv = window.visualViewport;
        const availableW = Math.max(1, (vv?.width || document.documentElement.clientWidth || window.innerWidth) - 4);
        const availableH = Math.max(1, (vv?.height || document.documentElement.clientHeight || window.innerHeight) - 4);
        const scale = Math.min(availableW / VIEWPORT_W, availableH / VIEWPORT_H);
        canvas.style.width = (VIEWPORT_W * scale) + 'px';
        canvas.style.height = (VIEWPORT_H * scale) + 'px';
      }
      window.addEventListener('resize', rescale);
      window.visualViewport?.addEventListener('resize', rescale);
      rescale();
    }

    const __mapData = ${safeMapJson};
    const __soundsData = ${safeSoundsJson};
    initGame(__mapData, __soundsData).catch(err => {
      console.error('Preview failed to initialize:', err);
      const loadingEl = document.getElementById('loading');
      if (loadingEl) {
        loadingEl.style.display = 'flex';
        loadingEl.textContent = 'Error starting game: ' + (err.message || 'Unknown error');
      }
    });
  </script>`;

  // The preview iframe is sandboxed without allow-same-origin, so a blob: script
  // created by the parent page is refused and the game never starts. The game
  // script therefore stays inline in every build; scriptURLForSource is unused.

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  ${viewportMetaTag()}
  <title>${safeProjectName}</title>
  <style>
    :root { --accent: ${safeTheme.accent}; --surface: ${safeTheme.surface}; --bg: ${safeTheme.bg}; --text: ${safeTheme.text}; }
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-user-select: none; }
    body { background: var(--bg); color: var(--text); display: flex; align-items: center; justify-content: center; width:100vw; height:100vh; height:100dvh; min-height:0; overflow: hidden; }
    #gameCanvas { image-rendering: pixelated; outline: 2px solid var(--accent); touch-action: none; user-select: none; -webkit-user-select: none; display:block; }
    #ui { position: fixed; top: 10px; left: 10px; color: #fff; font-family: monospace; font-size: 14px; text-shadow: 1px 1px 0 #000; pointer-events: none; }
    #narrative-box { display:none; position:fixed; bottom:40px; left:50%; transform:translateX(-50%); width:min(560px,90vw); background:var(--surface); border:2px solid var(--accent); border-radius:8px; padding:16px; color:var(--text); font-family:monospace; z-index:100; }
    #narrative-portrait { width:64px;height:64px;image-rendering:pixelated;margin-right:12px;float:left; }
    .narrative-choice { background:var(--bg); border:1px solid var(--accent); color:var(--text); padding:6px 12px; cursor:pointer; border-radius:4px; font-family:monospace; font-size:13px; margin-top:4px; width:100%; text-align:left; }
    #loading { position:fixed;inset:0;background:#000; color:var(--accent); display:flex; align-items:center; justify-content:center; font-family:monospace; font-size:18px; flex-direction:column; gap:12px; z-index:999; }
    #start-screen { position:fixed;inset:0;display:none;align-items:center;justify-content:center;padding:24px;background:rgba(17,17,17,.65);background:color-mix(in srgb,var(--start-screen-bg,#111111) 70%,transparent);z-index:120;font-family:monospace; }
    #start-screen.active { display:flex; }
    #start-screen-card { display:flex;flex-direction:column;align-items:center;gap:24px;max-width:min(90vw,700px);padding:clamp(24px,5vw,56px);border:2px solid var(--accent);border-radius:8px;background:rgba(0,0,0,.24);text-align:center; }
    #start-screen-home,#start-screen-level-select { display:flex;flex-direction:column;align-items:center;gap:18px; }
    #start-screen-title { color:#fff;font-size:clamp(22px,6vw,54px);line-height:1.3;text-shadow:3px 3px 0 rgba(0,0,0,.75);overflow-wrap:anywhere; }
    #start-screen-title-image { max-width:min(80vw,680px);max-height:180px;object-fit:contain;image-rendering:pixelated; }
    #start-screen-title-tile { max-width:min(80vw,680px);max-height:180px;image-rendering:pixelated; }
    #start-screen-button,#start-screen-levels,#start-screen-level-back,#dev-level-resume,#dev-scale-check,.level-select-option { padding:12px 20px;border:2px solid var(--accent);border-radius:5px;background:var(--surface);color:var(--text);font:inherit;font-size:12px;cursor:pointer; }
    #start-screen-button:hover,#start-screen-levels:hover,#start-screen-level-back:hover,#dev-level-resume:hover,#dev-scale-check:hover,.level-select-option:hover { background:var(--accent);color:#fff; }
    #start-screen-level-select h2,#dev-level-select h2 { margin:0;color:#fff;font-size:clamp(18px,4vw,30px); }
    .level-select-list { display:flex;flex-direction:column;gap:8px;width:min(70vw,420px);max-height:48vh;overflow:auto;padding:2px; }
    .level-select-option { width:100%;text-align:left; }
    #dev-level-select { position:fixed;inset:0;display:none;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.8);z-index:220;font-family:monospace; }
    #dev-level-select.active { display:flex; }
    #dev-level-select-card { display:flex;flex-direction:column;align-items:center;gap:18px;max-width:min(90vw,620px);padding:clamp(20px,4vw,40px);border:2px solid var(--accent);border-radius:8px;background:var(--surface); }
    #start-screen-home[hidden],#start-screen-level-select[hidden],#start-screen-title[hidden],#start-screen-title-image[hidden],#start-screen-title-tile[hidden],#start-screen-levels[hidden],#start-screen-button[hidden] { display:none!important; }
  </style>
</head>
<body>
  <div id="loading"><div>Loading ${safeProjectName}...</div></div>
  <canvas id="gameCanvas" tabindex="0" title="F2: developer levels · Ctrl+Alt+R: recording controls" aria-keyshortcuts="F2 Control+Alt+R"></canvas>
  <div id="narrative-box"><img id="narrative-portrait" src="" alt="" /><div id="narrative-text"></div><div id="narrative-choices"></div></div>
  <div id="start-screen" role="dialog" aria-modal="true" aria-label="Start screen">
    <div id="start-screen-card">
      <div id="start-screen-home">
        <h1 id="start-screen-title"></h1>
        <img id="start-screen-title-image" hidden alt="" />
        <canvas id="start-screen-title-tile" hidden></canvas>
        <button id="start-screen-button" type="button">Press Start</button>
        <button id="start-screen-levels" type="button" hidden>Select Level</button>
      </div>
      <div id="start-screen-level-select" hidden>
        <h2>Select Level</h2>
        <div id="start-screen-level-list" class="level-select-list"></div>
        <button id="start-screen-level-back" type="button">Back</button>
      </div>
    </div>
  </div>
  <div id="dev-level-select" role="dialog" aria-modal="true" aria-label="Developer level select">
    <div id="dev-level-select-card">
      <h2>Developer Level Select · F2</h2>
      <div id="dev-level-list" class="level-select-list"></div>
      <button id="dev-scale-check" type="button" title="Show surface, camera crop, magnification and tile size">Scale check</button>
      <button id="dev-level-resume" type="button">Resume</button>
    </div>
  </div>
  ${moduleScript}
</body>
</html>`;
}

export function buildGameJS(mapData) {
  const exportResolution = getExportResolution(mapData.project?.exportZoom, mapData.editorZoom);
  const EXPORT_ZOOM = normalizeExportZoom(mapData.project?.exportZoom);
  return `// game.js \u2014 Initialization (loads map.json and sounds.json at runtime)
import { Engine } from './engine.js';
import { Renderer } from './renderer.js';
import { AudioManager } from './audio.js';
import { NarrativeManager } from './narrative.js';
${buildStartScreenBootstrapSource()}

async function initGame() {
  // Fetch map and sounds data from separate JSON files.
  // This keeps the HTML small and allows the browser to cache each file.
  const [mapResp, soundsResp] = await Promise.all([
    fetch('./map.json'),
    fetch('./sounds.json').catch(() => ({ ok: false }))
  ]);
  const mapData = await mapResp.json();
  const soundsData = soundsResp.ok ? await soundsResp.json() : [];

  const canvas = document.getElementById('gameCanvas');
  const WORLD_VIEWPORT_W = ${exportResolution.worldWidth}, WORLD_VIEWPORT_H = ${exportResolution.worldHeight};
  const editorZoom = ${exportResolution.renderScale};
  const VIEWPORT_W = ${exportResolution.renderWidth}, VIEWPORT_H = ${exportResolution.renderHeight};
  canvas.width = VIEWPORT_W; canvas.height = VIEWPORT_H;

  const atlases = [];
  for (const file of mapData.atlas.files) {
    const img = new Image();
    await new Promise((res, rej) => { 
      img.onload = res; 
      img.onerror = () => rej(new Error('Failed to load atlas: ' + file.slice(0, 100)));
      img.src = file; 
    });
    atlases.push(img);
  }
  const atlas = { imgs: atlases, mapping: mapData.atlas.mapping };

  const audio = new AudioManager(soundsData, mapData.midiFiles || []);
  const narrative = new NarrativeManager(mapData.narrativeNodes || [], mapData.variables || {});
  const rescaleMode = mapData.project?.rescaleMode || 'nearest';
  const renderer = new Renderer(canvas, {}, mapData.tileSize, atlas, rescaleMode, mapData.tileFlags);
  canvas.style.imageRendering = rescaleMode === 'bicubic' ? 'auto' : 'pixelated';
  renderer._tileAnimations = mapData.tileAnimations || {};
  renderer._tileAnimSpeed = mapData.tileAnimSpeed || {};

  const runtimeProject = mapData.project || mapData;
  const startScreenConfig = mapData.startScreenConfig || runtimeProject.startScreenConfig || {};
  const demoRecording = startScreenConfig.enabled
    ? (runtimeProject.recordings || []).find(recording =>
      recording.id === startScreenConfig.recordingId &&
      Array.isArray(recording.events) &&
      recording.events.length
    )
    : null;
  const runtimeLevelId = startScreenConfig.enabled
    ? (demoRecording?.levelId || startScreenConfig.startLevelId || runtimeProject.activeLevelId)
    : runtimeProject.activeLevelId;
  if (Engine.prepareFonts) await Engine.prepareFonts(runtimeProject, startScreenConfig);
  const engine = new Engine({ 
    project: runtimeProject, 
    activeLevelId: runtimeLevelId,
    canvas, audio, narrative, renderer, 
    VIEWPORT_W, VIEWPORT_H,
    WORLD_VIEWPORT_W, WORLD_VIEWPORT_H,
    tileSize: mapData.tileSize,
    editorZoom,
    tileFlags: mapData.tileFlags,
    tileAnimations: mapData.tileAnimations,
    tileAnimSpeed: mapData.tileAnimSpeed,
    entityAnimations: mapData.entityAnimations,
    fxAnimations: mapData.fxAnimations,
    entityFxDefaults: mapData.entityFxDefaults,
    characterConfigs: mapData.characterConfigs,
    enemyBehaviors: mapData.enemyBehaviors,
    attractModeData: mapData.attractModeData,
    overworld: mapData.overworld,
    startScreenConfig,
    recordings: runtimeProject.recordings || []
  });
  
  console.info('[PlatformerStudio] render surface ' + VIEWPORT_W + 'x' + VIEWPORT_H + ', camera covers ' + WORLD_VIEWPORT_W + 'x' + WORLD_VIEWPORT_H + ' world px (Export Zoom ${EXPORT_ZOOM}), magnification ' + Math.round(editorZoom * 100) + '%; ' + engine.tileSize + 'px tiles draw ' + (engine.tileSize * engine.renderScale) + 'px wide, showing ' + (WORLD_VIEWPORT_W / engine.tileSize) + ' x ' + (WORLD_VIEWPORT_H / engine.tileSize) + ' cells');
  engine.start();
  // Hide the loading card before the start screen is installed (see above).
  const loadingEl = document.getElementById('loading');
  if (loadingEl) loadingEl.style.display = 'none';
  await installStartScreen(engine, mapData);

  function rescale() {
    const vv = window.visualViewport;
    const availableW = Math.max(1, (vv?.width || document.documentElement.clientWidth || window.innerWidth) - 4);
    const availableH = Math.max(1, (vv?.height || document.documentElement.clientHeight || window.innerHeight) - 4);
    const scale = Math.min(availableW / VIEWPORT_W, availableH / VIEWPORT_H);
    canvas.style.width = (VIEWPORT_W * scale) + 'px';
    canvas.style.height = (VIEWPORT_H * scale) + 'px';
  }
  window.addEventListener('resize', rescale);
  window.visualViewport?.addEventListener('resize', rescale);
  rescale();
}

// Bootstrap: start the game when the DOM is ready.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initGame().catch(e => {
    console.error('Game init failed:', e);
    const el = document.getElementById('loading');
    if (el) { el.style.display = 'flex'; el.textContent = 'Failed to start: ' + e.message; }
  }));
} else {
  initGame().catch(e => {
    console.error('Game init failed:', e);
    const el = document.getElementById('loading');
    if (el) { el.style.display = 'flex'; el.textContent = 'Failed to start: ' + e.message; }
  });
}
`;
}
