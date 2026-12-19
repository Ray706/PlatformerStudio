// engine.js — Physics, entities, game loop
import { PhysicsCore } from './physics-core.js';

export class Engine {
  static async prepareFonts(project, title) {
    if (typeof prepareDirectorFonts !== 'undefined') await prepareDirectorFonts(project, title);
  }
  static async titleFont(project, name) {
    if (typeof sceneFonts === 'undefined') return name;
    const font = sceneFonts(project).find(f => f.name === name);
    if (!font) return name;
    try { return (await loadSceneFont(font)).family || name; } catch { return 'monospace'; }
  }
  constructor({ project, activeLevelId, canvas, audio, narrative, renderer, VIEWPORT_W, VIEWPORT_H, WORLD_VIEWPORT_W, WORLD_VIEWPORT_H, tileSize, editorZoom, tileFlags, tileAnimations, tileAnimSpeed, entityAnimations, fxAnimations, entityFxDefaults, characterConfigs, enemyBehaviors, attractModeData, overworld, startScreenConfig, recordings }) {
    this.project = project;
    const projectProgressId = String(project.id || project.name || 'game')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-');
    this.levelProgressStorageKey = `platformerstudio:cleared-levels:${projectProgressId}`;
    this.clearedLevelIds = this.loadClearedLevelIds();
    this.characterConfigs = characterConfigs || project.characterConfigs || {};
    this.enemyBehaviors = enemyBehaviors || project.enemyBehaviors || {};
    this.tileFlags = tileFlags || {};
    this.tileAnimations = tileAnimations || {};
    this.tileAnimSpeed = tileAnimSpeed || {};
    this.entityAnimations = entityAnimations || {};
    this.fxAnimations = fxAnimations || project.fxAnimations || {};
    this.entityFxDefaults = entityFxDefaults || project.entityFxDefaults || {};
    this.activeLevelId = activeLevelId;
    this.startScreenConfig = startScreenConfig || project.startScreenConfig || {};
    this.recordings = recordings || project.recordings || [];
    // R109: Fallback to first level if active ID is missing or mismatched
    this.map = project.levels.find(l => l.id === activeLevelId) || project.levels[0];
    if (!this.map) console.error("Engine Error: No levels found in project.");
    
    this.canvas = canvas;
    this.audio = audio;
    this.narrative = narrative;
    this.renderer = renderer;
    this.baseViewportW = VIEWPORT_W;
    this.baseViewportH = VIEWPORT_H;
    this.tileSize = this.map?.tileSize || tileSize || 32;
    this.editorZoom = Math.min(8, Math.max(0.125, Number(editorZoom) || 1));
    this.baseWorldViewportW = Number.isFinite(Number(WORLD_VIEWPORT_W)) && Number(WORLD_VIEWPORT_W) > 0
      ? Number(WORLD_VIEWPORT_W)
      : VIEWPORT_W / this.editorZoom;
    this.baseWorldViewportH = Number.isFinite(Number(WORLD_VIEWPORT_H)) && Number(WORLD_VIEWPORT_H) > 0
      ? Number(WORLD_VIEWPORT_H)
      : VIEWPORT_H / this.editorZoom;
    this.referenceTileSize = this.tileSize;
    this.renderScale = this.editorZoom;
    this.VW = this.baseWorldViewportW; this.VH = this.baseWorldViewportH;
    this.renderer.tileSize = this.tileSize;
    this.renderer.uiTileSize = this.referenceTileSize;
    // Character physics values are authored for the 32px reference grid.
    // Scale them with the map so a jump covers the same number of tiles
    // regardless of whether the level uses 16px, 32px, 48px, or 64px tiles.
    this.physicsScale = this.tileSize / 32;
    this.gravity = 800 * this.physicsScale;
    // Level rotation is a presentation-space transform. Simulation stays in
    // the level's local coordinates, while the player's gravity is transformed
    // into those coordinates so it always appears to point down on screen.
    this.levelRotation = 0;
    this.gravityDirection = { x: 0, y: this.gravity };
    this.rotationTransition = null;
    this._interactionLock = false;
    this._gameOverReturnTimer = null;
    this._gameOverRestartPromptShown = false;
    this._restartModalElement = null;
    this._restartModalVisible = false;
    this.keys = {};
    this.camera = { x: 0, y: 0 };
    this.shakeTimer = 0;
    const hudConfig = project.hudConfig || {};
    const initialLives = Number(hudConfig.initialLives);
    this.maxHealth = Math.max(1, Math.min(20, Number(hudConfig.maxHearts) || 3));
    this.health = this.maxHealth;
    this.score = 0;
    this.levelElapsedSeconds = 0;
    this.lives = Number.isFinite(initialLives) ? Math.max(0, initialLives) : 3;
    this.coins = 0;
    this.inventory = {}; // Tracks counts of all collectible types
    this.flags = {};
    this.gameState = 'playing'; // playing | paused | narrative | dead | won
    this.overworld = overworld || project.overworld || null;
    this._authoredUnlockedNodeIds = (this.overworld?.nodes || []).filter(node => node.locked !== true).map(node => node.id);
    this.hasOverworld = !!this.overworld?.enabled && (this.overworld.nodes || []).length > 0;
    this.overworldMode = this.hasOverworld;
    this._initialLevelStates = new Map((project.levels || []).map(level => [
      level.id,
      cloneRecordingData({
        entities: level.entities || [],
        narrativeNodes: level.narrativeNodes || [],
        variables: level.variables || {}
      })
    ]));
    this._initialOverworldState = cloneRecordingData(this.overworld);
    this.overworldCursor = Math.max(0, (this.overworld?.nodes || []).findIndex(n => n.id === this.overworld.playerNodeId));
    this.refreshOverworldProgress();
    this._overworldActionLock = false;
    this._overworldMoveLock = false;
    this.overworldState = this.overworldMode ? 'browsing' : 'level';
    this.overworldTransition = null;
    this.recording = new RecordingManager(this, attractModeData);

    this._animState = {};
    this._compiledScripts = new WeakMap();
    this._tileAnimationTimings = Object.entries(this.tileAnimations)
      .filter(([, frames]) => Array.isArray(frames) && frames.length)
      .map(([tileId, frames]) => {
        const speed = this.tileAnimSpeed[tileId] || 150;
        const durations = frames.map(frame => {
          const duration = (typeof frame === 'object' ? frame.duration : speed) || 150;
          return Number(duration) || 150;
        });
        return {
          tileId,
          durations,
          totalDuration: durations.reduce((sum, duration) => sum + duration, 0)
        };
      });
    this.initEntities();
    this.updateUI();
    // Start an assigned Ogg/MP3 track as soon as the runtime is ready. The
    // AudioManager retries after the first user gesture when autoplay is
    // blocked by the browser.
    this.audio?.setBackgroundMusic(this.map?.levelMusicId);
    this.setupInput();
    this.setupRecordingControls();
    this.setupRestartModal();
  }




  // Entity sound slots: a slot holds a sound id; an empty slot keeps the default action.
  playSlot(ent, key, fallbackAction) {
    const id = ent?.props?.[key];
    this.audio?.play(id || fallbackAction);
  }

  // A ladder's Release Sound if set; otherwise the block's bump sound, then the action.
  playLadderRelease(ent, fallbackAction) {
    const id = ent?.props?.ladderReleaseSoundId;
    if (id) this.audio?.play(id);
    else this.playSlot(ent, 'bumpSoundId', fallbackAction);
  }

  playCollect(item, fallbackAction) {
    this.playSlot(item, 'collectSoundId', fallbackAction);
  }

  // Loops a slot's sound while `on` is true. One loop per entity slot.
  loopSlot(ent, key, on) {
    if (!ent || !this.audio) return;
    const loopKey = 'slot:' + key;
    const id = ent.props?.[key];
    if (on && id) { if (!this.audio.loops.has(loopKey)) this.audio.startLoop(loopKey, id); }
    else this.audio.stopLoop(loopKey);
  }

  // Crouch plays its sound once when the player starts crouching, not on every frame.
  updateCrouchSound(p) {
    const ducking = p.state === 'crouch' || p.state === 'duck' || p.state === 'duck_charged';
    if (ducking && !p._crouchSoundOn) this.playSlot(p, 'crouchSoundId');
    p._crouchSoundOn = ducking;
  }

  // A wall slide plays its sound once. The next play can start 2 seconds after the previous sound finished.
  updateWallSlideSound(p, sliding, dt) {
    const ws = p._wallSlideSound || (p._wallSlideSound = { playing: 0, wait: 0 });
    if (ws.playing > 0) {
      ws.playing -= dt;
      if (ws.playing <= 0) ws.wait = 2;
    } else if (ws.wait > 0) {
      ws.wait = Math.max(0, ws.wait - dt);
    }
    const id = p.props?.wallSlideSoundId;
    if (!sliding || !id || !this.audio || ws.playing > 0 || ws.wait > 0) return;
    ws.playing = Math.max(0.05, this.audio.sounds?.[id]?.duration || 0.3);
    this.audio.play(id);
  }

  // Moving, floating, stomper bridge and Pixel Frog platforms. Pixel Frog platforms
  // play their sound from their own stop-and-reverse check instead.
  isBlockPlatform(e) {
    const subtype = String(e?.subtype || '');
    return ['floating_platform', 'moving_platform', 'stomper_bridge_platform'].includes(subtype) || subtype.startsWith('pf_platform');
  }

  platformOverlapsSolid(o) {
    const ts = this.tileSize;
    const x0 = Math.floor(o.x / ts), x1 = Math.floor((o.x + o.w - 0.001) / ts);
    const y0 = Math.floor(o.y / ts), y1 = Math.floor((o.y + o.h - 0.001) / ts);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (this.isSolid(tx, ty, false, o.subtype, o)) return true;
      }
    }
    return false;
  }

  // A platform plays its Collision Sound when it newly touches a solid block or tile.
  updatePlatformBlockSounds() {
    for (const o of [...this.enemies, ...this.obstacles]) {
      if (!this.isBlockPlatform(o) || String(o.subtype).startsWith('pf_platform')) continue;
      if (o.alive === false || o._dying || o.destroyed) continue;
      const touching = this.platformOverlapsSolid(o);
      if (o._blockTouching === undefined) o._blockTouching = touching; // spawned inside a solid: stay quiet
      else if (touching && !o._blockTouching) this.playSlot(o, 'collisionSoundId');
      o._blockTouching = touching;
    }
  }

  // Enemy idle loops play only for enemies inside the camera view. One loop
  // per sound id, so duplicate enemies with the same sound do not stack.
  updateEnemyIdleLoops() {
    const cam = this.camera || { x: 0, y: 0 };
    const wanted = new Set();
    for (const e of this.enemies) {
      const id = e.props?.idleSoundId;
      if (!id || e.alive === false || e._dying) continue;
      if (e.x + e.w > cam.x && e.x < cam.x + this.VW && e.y + e.h > cam.y && e.y < cam.y + this.VH) wanted.add(id);
    }
    for (const id of wanted) {
      const loopKey = 'idle:' + id;
      if (!this.audio?.loops.has(loopKey)) this.audio?.startLoop(loopKey, id);
    }
    for (const id of this._idleLoopIds || []) {
      if (!wanted.has(id)) this.audio?.stopLoop('idle:' + id);
    }
    this._idleLoopIds = wanted;
  }

  spawnPlayer(base) {
    this._activeCheckpoint = null;
    this._playerSpawnPoint = { x: base.x, y: base.y };
    this.player = { id: base.id, props: base.props || {}, x: base.x, y: base.y, w: this.tileSize * 0.8, h: this.tileSize * 0.9, vx: 0, vy: 0, grounded: false, state: 'idle', facing: 1, invincible: 0, starTime: 0, power: 'normal', subtype: base.subtype || null, tileId: base.tileId || null, baseTileId: base.tileId || null, animTimer: 0, gravityDirection: { ...this.gravityDirection }, _bombHoldTime: 0, _bombPlaced: false };
    this.playSlot(this.player, 'spawnSoundId');
  }

  setupRestartModal() {
    const overlay = document.createElement('div');
    overlay.hidden = true;
    overlay.style.cssText = 'position:fixed;inset:0;z-index:10000;display:none;place-items:center;padding:20px;background:rgba(5,8,14,.72);backdrop-filter:blur(4px);font-family:system-ui,sans-serif;color:#fff;';

    const dialog = document.createElement('section');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'runtime-restart-title');
    dialog.setAttribute('aria-describedby', 'runtime-restart-description');
    dialog.style.cssText = 'width:min(360px,100%);padding:28px;border:1px solid rgba(255,255,255,.2);border-radius:14px;background:#141923;box-shadow:0 18px 60px rgba(0,0,0,.55);text-align:center;';

    const title = document.createElement('h2');
    title.id = 'runtime-restart-title';
    title.textContent = 'Game Over';
    title.style.cssText = 'margin:0 0 8px;font-size:22px;';
    const description = document.createElement('p');
    description.id = 'runtime-restart-description';
    description.textContent = 'Ready to try again?';
    description.style.cssText = 'margin:0 0 18px;color:rgba(255,255,255,.72);font-size:14px;';
    const levelLabel = document.createElement('label');
    levelLabel.textContent = 'Level';
    levelLabel.style.cssText = 'display:flex;flex-direction:column;gap:7px;margin:0 0 18px;text-align:left;font-size:12px;color:rgba(255,255,255,.72);';
    const levelSelect = document.createElement('select');
    levelSelect.setAttribute('aria-label', 'Select a level to restart');
    levelSelect.style.cssText = 'width:100%;min-height:42px;padding:8px 10px;border:1px solid rgba(255,255,255,.25);border-radius:6px;background:#202735;color:#fff;font:14px system-ui,sans-serif;';
    levelLabel.appendChild(levelSelect);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Restart';
    button.style.cssText = 'min-width:140px;padding:11px 20px;border:0;border-radius:7px;background:#72dfb2;color:#07110d;font:700 14px system-ui,sans-serif;cursor:pointer;';
    button.addEventListener('click', () => {
      const restartLevelId = levelSelect.value || this.activeLevelId ||
        this.startScreenConfig?.startLevelId || this.project.levels[0]?.id;
      this.resetForRecording(restartLevelId, false);
    });
    dialog.append(title, description, levelLabel, button);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
    this._restartModalElement = overlay;
    this._restartModalButton = button;
    this._restartModalLevelSelect = levelSelect;
  }

  showRestartModal() {
    if (!this._restartModalElement || this._restartModalVisible) return;
    const levels = (this.project.levels || []).filter(level =>
      level.id === this.activeLevelId ||
      level.id === this.startScreenConfig?.startLevelId ||
      this.clearedLevelIds?.has(level.id)
    );
    const choices = levels.length ? levels : (this.project.levels || []);
    const select = this._restartModalLevelSelect;
    select?.replaceChildren();
    choices.forEach(level => {
      const option = document.createElement('option');
      const index = this.project.levels.indexOf(level);
      const status = level.id === this.activeLevelId
        ? ' · Current'
        : level.id === this.startScreenConfig?.startLevelId ? ' · Start level'
          : this.clearedLevelIds?.has(level.id) ? ' · Cleared' : '';
      option.value = level.id;
      option.textContent = (index + 1) + '. ' + (level.name || 'Level ' + (index + 1)) + status;
      select?.appendChild(option);
    });
    if (select && choices.length) {
      select.value = choices.some(level => level.id === this.activeLevelId)
        ? this.activeLevelId
        : choices[0].id;
    }
    this._restartModalVisible = true;
    this._restartModalElement.hidden = false;
    this._restartModalElement.style.display = 'grid';
    this._restartModalButton?.focus();
  }

  hideRestartModal() {
    if (!this._restartModalElement) return;
    this._restartModalVisible = false;
    this._restartModalElement.hidden = true;
    this._restartModalElement.style.display = 'none';
  }



  setupRecordingControls() {
    const panel = document.createElement('div');
    panel.id = 'runtime-recording-controls';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Recording controls');
    panel.style.cssText = 'position:fixed;top:max(12px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));z-index:260;min-width:190px;display:none;flex-direction:column;gap:9px;padding:12px;border:1px solid rgba(255,255,255,.28);border-radius:8px;background:rgba(13,17,23,.94);box-shadow:0 8px 28px rgba(0,0,0,.4);color:#fff;font:12px system-ui,sans-serif;';
    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:16px;font-weight:700;';
    const title = document.createElement('span');
    title.textContent = 'Recording · Ctrl+Alt+R';
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = '×';
    closeButton.setAttribute('aria-label', 'Close recording controls');
    closeButton.style.cssText = 'width:28px;height:28px;border:0;border-radius:5px;background:rgba(255,255,255,.12);color:#fff;font:20px sans-serif;cursor:pointer;';
    header.append(title, closeButton);

    const status = document.createElement('div');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.style.cssText = 'min-height:16px;color:rgba(255,255,255,.72);';
    const recordButton = document.createElement('button');
    recordButton.type = 'button';
    recordButton.textContent = '● Record';
    recordButton.style.cssText = 'min-height:38px;padding:8px 12px;border:0;border-radius:5px;background:#b52e3b;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer;';
    const stopButton = document.createElement('button');
    stopButton.type = 'button';
    stopButton.textContent = '■ Stop & Save';
    stopButton.style.cssText = 'min-height:38px;padding:8px 12px;border:0;border-radius:5px;background:#3a4655;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer;';
    stopButton.hidden = true;
    panel.append(header, status, recordButton, stopButton);
    document.body.appendChild(panel);

    this._recordingPanelStatus = 'Ready';
    const refreshPanel = () => {
      const isRecording = this.recording.mode === 'recording';
      recordButton.hidden = isRecording;
      stopButton.hidden = !isRecording;
      status.textContent = isRecording ? 'Recording in progress…' : this._recordingPanelStatus;
    };
    this.openRecordingControls = () => {
      if (this.recording.mode === 'playing') return;
      panel.hidden = false;
      panel.style.display = 'flex';
      refreshPanel();
    };
    const hidePanel = () => {
      panel.hidden = true;
      panel.style.display = 'none';
    };
    closeButton.addEventListener('click', hidePanel);
    document.addEventListener('keydown', event => {
      if (event.code !== 'KeyR' || !event.ctrlKey || !event.altKey || event.shiftKey || event.repeat) return;
      const startScreen = document.getElementById('start-screen');
      if (this.recording.mode === 'playing' ||
        this._devLevelSelectOpen ||
        startScreen?.classList.contains('active')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (panel.hidden) {
        panel.hidden = false;
        panel.style.display = 'flex';
        refreshPanel();
      } else {
        hidePanel();
      }
    }, true);
    recordButton.addEventListener('click', () => {
      if (this.recording.mode !== 'idle') return;
      this._dismissStartScreen?.();
      this._recordingPanelStatus = 'Recording in progress…';
      this.recording.start();
      refreshPanel();
    });
    stopButton.addEventListener('click', () => {
      if (this.recording.mode !== 'recording') return;
      const events = this.recording.stop();
      const now = new Date();
      const timestamp = now.toISOString().replace(/[:.]/g, '-');
      const recordingName = 'Recording ' + now.toLocaleString();
      const projectName = String(this.project.name || 'game')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'game';
      const filename = `${projectName}-recording-${timestamp}.json`;
      const recordingData = {
        format: 'platformerstudio-recording',
        version: 1,
        capabilities: {
          inputReplay: true,
          diagnosticFrames: this.recording.frames.length > 0,
          wholeWorldPlayback: false
        },
        name: recordingName,
        levelId: this.recording.startLevelId,
        startInOverworld: this.recording.startInOverworld,
        durationMs: this.recording.durationMs,
        events,
        frames: this.recording.frames
      };
      const url = URL.createObjectURL(new Blob(
        [JSON.stringify(recordingData, null, 2)],
        { type: 'application/json' }
      ));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      this._recordingPanelStatus = `Saved ${filename}`;
      refreshPanel();
    });

    const canvas = this.canvas;
    if (canvas) {
      let activePointerId = null;
      const clearGesture = event => {
        if (event && activePointerId !== null && event.pointerId !== activePointerId) return;
        activePointerId = null;
        clearTimeout(this._recordingControlsGestureTimer);
        this._recordingControlsGestureTimer = null;
      };
      canvas.addEventListener('pointerdown', event => {
        const startScreen = document.getElementById('start-screen');
        if (!this._touch?.up ||
          this.recording.mode === 'playing' ||
          this._devLevelSelectOpen ||
          startScreen?.classList.contains('active')) return;
        activePointerId = event.pointerId;
        try { canvas.setPointerCapture(event.pointerId); } catch {}
        clearTimeout(this._recordingControlsGestureTimer);
        this._recordingControlsGestureTimer = setTimeout(() => {
          this._recordingControlsGestureTimer = null;
          if (activePointerId !== event.pointerId || !this._touch?.up) {
            clearGesture();
            return;
          }
          activePointerId = null;
          this.openRecordingControls?.();
        }, 750);
      });
      window.addEventListener('pointerup', clearGesture);
      window.addEventListener('pointercancel', clearGesture);
    }

    window.addEventListener('message', event => {
      if (event.source !== window.parent) return;
      const message = event.data || {};
      if (!['record-start', 'record-stop', 'record-play'].includes(message.type)) return;
      if (message.type === 'record-start') {
        this._dismissStartScreen?.();
        this.recording.start();
        this._recordingPanelStatus = 'Recording in progress…';
      }
      if (message.type === 'record-stop') {
        this.recording.stop();
        this._recordingPanelStatus = 'Recording stopped';
      }
      if (message.type === 'record-play') {
        this._dismissStartScreen?.();
        const returnLevelId = this.activeLevelId;
        const returnInOverworld = this.overworldMode;
        this.recording.play(message.data || null, {
          onComplete: () => this.resetForRecording(returnLevelId, returnInOverworld)
        });
      }
      refreshPanel();
    });
  }

  runCustomScript(scriptable, argumentName = 'entity') {
    if (scriptable?._directorControlled || !scriptable?.script) return false;

    let cached = this._compiledScripts.get(scriptable);
    if (!cached || cached.source !== scriptable.script) {
      try {
        cached = {
          source: scriptable.script,
          fn: new Function(argumentName, 'engine', 'audio', scriptable.script),
          lastError: null
        };
      } catch (error) {
        cached = { source: scriptable.script, fn: null, lastError: null };
        console.warn(`[R92] ${argumentName === 'node' ? 'Narrative' : 'Entity'} script error:`, error);
      }
      this._compiledScripts.set(scriptable, cached);
    }
    if (!cached.fn) return false;

    try {
      cached.fn(scriptable, this, this.audio);
      cached.lastError = null;
      return true;
    } catch (error) {
      const message = error?.message || String(error);
      if (cached.lastError !== message) {
        console.warn(`[R92] ${argumentName === 'node' ? 'Narrative' : 'Entity'} script error:`, error);
        cached.lastError = message;
      }
      return false;
    }
  }




  getGravityDirection() {
    const radians = this.levelRotation * Math.PI / 180;
    return {
      // This is the inverse rotation of screen-down (0, gravity). Canvas'
      // positive rotation is clockwise in screen coordinates.
      x: Math.sin(radians) * this.gravity,
      y: Math.cos(radians) * this.gravity
    };
  }

  advanceLevelRotation(dt) {
    const transition = this.rotationTransition;
    if (!transition) return false;

    transition.elapsed = Math.min(
      transition.duration,
      transition.elapsed + Math.max(0, dt || 0)
    );
    const linearProgress = transition.duration > 0
      ? transition.elapsed / transition.duration
      : 1;
    const easedProgress = linearProgress < 0.5
      ? 2 * linearProgress * linearProgress
      : 1 - Math.pow(-2 * linearProgress + 2, 2) / 2;
    this.levelRotation = transition.from +
      (transition.to - transition.from) * easedProgress;

    if (linearProgress >= 1) {
      this.levelRotation = ((transition.to % 360) + 360) % 360;
      this.rotationTransition = null;
      this.gravityDirection = this.getGravityDirection();
      if (this.player) {
        this.player.gravityDirection = { ...this.gravityDirection };
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.grounded = false;
      }
    }
    return true;
  }

  rotateLevelFromTrigger(trigger) {
    if (this.rotationTransition) return false;
    const requestedDegrees = Number(trigger?.props?.rotationDegrees);
    const validDegrees = new Set([45, 90, 180, 270]);
    const degrees = validDegrees.has(requestedDegrees) ? requestedDegrees : 90;
    const direction = trigger?.props?.rotationDirection === 'counterclockwise' ? -1 : 1;
    const signedDegrees = degrees * direction;
    this.rotationTransition = {
      from: this.levelRotation,
      to: this.levelRotation + signedDegrees,
      elapsed: 0,
      duration: 0.22 + (degrees / 90) * 0.16
    };
    if (this.player) {
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.grounded = false;
    }
    this.shakeTimer = Math.max(this.shakeTimer || 0, 0.22);
    return true;
  }

  getEntityFxBinding(entity, event) {
    if (!entity || !event) return null;
    // Respawn FX is set only by props.respawnFx; there is no subtype default.
    if (event === 'respawn') return entity.props?.respawnFx || null;
    const bindings = entity.props?.fxBindings || {};
    if (Object.prototype.hasOwnProperty.call(bindings, event)) {
      return bindings[event] && bindings[event] !== '__none__' ? bindings[event] : null;
    }
    const baseTileId = entity.baseTileId || entity.tileId;
    const isKenney16Coin = entity.props?.kenney16SpriteSet === 'coin' ||
      ['coin-copper', 'coin-gold', 'coin-silver'].includes(baseTileId);
    // Kenney coins have no collect animation of their own; don't substitute the
    // default coin FX, which uses the Kenney Platformer 1.1 coin sprites.
    if (event === 'collect' && isKenney16Coin) return null;
    const subtypeDefaults = this.entityFxDefaults[entity.subtype] || {};
    if (Object.prototype.hasOwnProperty.call(subtypeDefaults, event)) {
      return subtypeDefaults[event] && subtypeDefaults[event] !== '__none__' ? subtypeDefaults[event] : null;
    }
    const typeDefault = this.entityFxDefaults[entity.type]?.[event];
    return typeDefault && typeDefault !== '__none__' ? typeDefault : null;
  }

  // Preserve authored scene lifetimes; ordinary emitters may evict only ordinary FX.
  reserveFxSlot() {
    if (this.fxInstances.length < 256) return true;
    const disposable = this.fxInstances.findIndex(effect => !effect._directorOwned);
    if (disposable < 0) return false;
    this.fxInstances.splice(disposable, 1);
    return true;
  }

  spawnEntityFx(entity, event, position = null) {
    const animationId = this.getEntityFxBinding(entity, event);
    const animation = animationId && this.fxAnimations[animationId];
    if (!animation || !Array.isArray(animation.frames) || !animation.frames.length) return false;
    if (!this.reserveFxSlot()) return false;

    const anchor = animation.anchor || 'center';
    const x = Number.isFinite(position?.x)
      ? position.x
      : Number(entity.x) + (Number(entity.w) || this.tileSize) / 2;
    const y = Number.isFinite(position?.y)
      ? position.y
      : Number(entity.y) + (anchor === 'bottom' ? (Number(entity.h) || this.tileSize) : (Number(entity.h) || this.tileSize) / 2);
    this.fxInstances.push({
      animationId, frames: animation.frames, fps: Math.max(1, Number(animation.fps) || 10),
      loop: animation.loop === true, elapsed: 0, lifetime: animation.loop === true ? 2 : null,
      mode: animation.mode || 'overlay', anchor, x, y,
      offsetX: Number(animation.offsetX) || 0, offsetY: Number(animation.offsetY) || 0,
      sourceTileSize: Number(animation.sourceTileSize) || 16,
      flipX: Number(entity.facing ?? entity.direction ?? 1) < 0
    });
    return true;
  }

  updateEntityFx(dt) {
    const candidates = [this.player, ...this.enemies];
    for (const entity of candidates) {
      if (!entity || entity.alive === false) continue;
      const grounded = !!entity.grounded;
      if (entity._wasGroundedForFx === false && grounded && entity.state !== 'climb') {
        this.spawnEntityFx(entity, 'land', {
          x: Number(entity.x) + (Number(entity.w) || this.tileSize) / 2,
          y: Number(entity.y) + (Number(entity.h) || this.tileSize)
        });
      }
      entity._wasGroundedForFx = grounded;
      if (!grounded || Math.hypot(Number(entity.vx) || 0, Number(entity.vy) || 0) < 8) {
        entity._walkFxTimer = 0;
        continue;
      }
      entity._walkFxTimer = (entity._walkFxTimer || 0) + dt;
      if (entity._walkFxTimer >= 0.3) {
        entity._walkFxTimer %= 0.3;
        this.spawnEntityFx(entity, 'walk');
      }
    }
    for (let i = this.fxInstances.length - 1; i >= 0; i--) {
      const effect = this.fxInstances[i];
      if (effect._directorOwned) continue;
      effect.elapsed += dt;
      if (effect.motion) {
        effect.motion.vy -= effect.motion.gravity * dt;
        effect.x += effect.motion.vx * this.tileSize * dt;
        effect.y -= effect.motion.vy * this.tileSize * dt;
      }
      if (effect.lifetime != null && effect.elapsed >= effect.lifetime) {
        this.fxInstances.splice(i, 1);
      } else if (!effect.loop && effect.elapsed >= effect.frames.length / effect.fps) {
        this.fxInstances.splice(i, 1);
      }
    }
  }

  updateKenneyPlayerIdle(player, dt) {
    const color = getKenney16PlayerColor(player);
    if (!color) return;
    if (player.state !== 'idle') {
      player._kenneyIdleActive = false;
      player._kenneyIdleTime = 0;
      player._kenneyIdleFrame = 2;
      return;
    }
    if (!player._kenneyIdleActive) {
      player._kenneyIdleActive = true;
      player._kenneyIdleTime = 0;
      player._kenneyIdleFacing = player.facing === -1 ? -1 : 1;
    }
    player._kenneyIdleTime += Math.max(0, Number(dt) || 0);
    // Hold idle 2 for five full seconds, then briefly animate and turn.
    const pauseDuration = 5;
    const burstDuration = 0.12;
    const cycleDuration = pauseDuration + burstDuration;
    const burstElapsed = player._kenneyIdleTime - pauseDuration;
    const turns = burstElapsed >= -1e-9
      ? Math.floor((burstElapsed + 1e-9) / cycleDuration) + 1 : 0;
    const phase = Math.max(0, burstElapsed - (turns - 1) * cycleDuration);
    player.facing = player._kenneyIdleFacing * (turns % 2 ? -1 : 1);
    player._kenneyIdleFrame = turns > 0 && phase < 0.12 ? 1 : 2;
  }

  resolveEntityTileId(ent) {
    if (ent._directorControlled) return ent.tileId;
    const baseTileId = ent.baseTileId || ent.tileId;
    const kenneyColor = getKenney16PlayerColor(ent);
    if (kenneyColor && (!ent.state || ent.state === 'idle')) {
      // Only the simulation advances this timer. Resolving/rendering is read-only.
      const frame = ent._kenneyIdleFrame === 1 ? 1 : 2;
      return kenneyColor === 'yellow' || kenneyColor === 'beige'
        ? kenneyColor + '-player-idle-right-' + frame : 'player-' + kenneyColor + '-idle-' + frame;
    }
    if (ent._stunned && STOMPER_ENEMY_SUBTYPES.has(ent.subtype)) {
      const prefix = ent.subtype === 'stomper_walker' ? 'Stomper_Walking' : 'Stomper_Flying';
      const frame = Math.floor((Number(ent._stunElapsed) || 0) / 0.2) % 2 + 1;
      return prefix + '_stunt' + frame;
    }
    const isKenneyPixelPlatformerCoin = ent.props?.kenneyPixelPlatformer === true &&
      /(?:^|:)Coin-Frame-(?:1|2)$/.test(baseTileId || '');
    const animationPrefix = ent.props?.animationPrefix ||
      (isKenneyPixelPlatformerCoin ? 'kenneyPixelPlatformerCoin' : null);
    const hasKenneyPixelPlatformerCoinAnimation =
      isKenneyPixelPlatformerCoin && !!this.entityAnimations[animationPrefix];
    // Placed coins saved before the Rocky Roads prefix fix still carry kenneyPixelPlatformer;
    // an entity with its own registered animation must animate instead of returning its static tile.
    const hasOwnAnimation = !!(ent.props?.animationPrefix && this.entityAnimations[ent.props.animationPrefix]);
    if (ent.props?.kenneyPixelPlatformer === true && !isKenneyPixelPlatformerCoin && !hasOwnAnimation) {
      return ent.tileId || baseTileId;
    }
    if ((isKenneyPixelPlatformerCoin && !hasKenneyPixelPlatformerCoinAnimation) ||
        ['coin', 'bomb', 'heart'].includes(ent.props?.kenney16SpriteSet) ||
        ['coin-copper', 'coin-gold', 'coin-silver'].includes(baseTileId)) {
      return baseTileId;
    }
    // R116: Priority matching for subtype-based animations to prevent crossover (e.g., Nod vs Blynken)
    let prefix = null;
    const kenneyPlayerPrefix = kenneyColor ? 'kenney16_player_' + kenneyColor : null;
    if (kenneyPlayerPrefix && this.entityAnimations[kenneyPlayerPrefix]) {
      prefix = kenneyPlayerPrefix;
    } else if (animationPrefix && this.entityAnimations[animationPrefix]) {
      prefix = animationPrefix;
    }
    if (!prefix && ent.subtype) {
      if (this.entityAnimations[ent.subtype]) {
        prefix = ent.subtype;
      } else {
        // Map legacy behavior subtypes to visual prefixes
        const mapping = {
          goomba: 'slime_normal', koopa: 'snail', spiny: 'slime_spike', fly: 'fly',
          piranha: 'barnacle',
          player_beige: 'character_beige', player_green: 'character_green',
          player_pink: 'character_pink', player_purple: 'character_purple', player_yellow: 'character_yellow',
          player_handheld: 'HandheldPlayer', player_stomper: 'Stomper_Player'
        };
        if (mapping[ent.subtype] && this.entityAnimations[mapping[ent.subtype]]) {
          prefix = mapping[ent.subtype];
        }
      }
    }
    
    if (!prefix) {
      // Map specific subtypes to animation prefixes
      const subtypeMap = {
        'worm_normal': 'worm_normal',
        'worm_ring': 'worm_ring',
        'mouse': 'mouse',
        'snail': 'snail',
        'snail_wall': 'snail',
        'snail_ceiling': 'snail',
        'slime_wall': 'slime_normal',
        'slime_ceiling': 'slime_normal',
        'slime_fire': 'slime_fire',
        'slime_spike': 'slime_spike',
        'slime_block': 'slime_block',
        'ladybug': 'ladybug',
        'clyde': 'clyde',
        'bee': 'bee',
        'fly': 'fly',
        'stomper_gem': 'Stomper_Object_gems_gem',
        'stomper_sapphire': 'Stomper_Object_star_zaphire',
        'stomper_shooting_block': 'Stomper_Object_shooting_shooting-head',
        'stomper_projectile': 'Stomper_Object_shooting_shoot'
      };
      if (subtypeMap[ent.subtype]) {
        prefix = subtypeMap[ent.subtype];
      } else {
        const lookupId = ent.baseTileId || ent.tileId;
        if (!lookupId) return ent.tileId || null;
        
        const parts = lookupId.split('_');
        for (let i = parts.length; i > 0; i--) {
          const p = parts.slice(0, i).join('_');
          if (this.entityAnimations[p]) { prefix = p; break; }
        }
      }
    }
    
    const config = prefix ? this.entityAnimations[prefix] : null;
    if (!config) {
      if (kenneyColor) ent._kenneyLastResolvedState = ent.state;
      return ent.tileId;
    }

    let state = ent.state || 'idle';
    const requestedState = state;
    if (prefix === 'Stomper_Player') {
      if (state === 'walk') state = 'run';
      else if (state === 'crouch') state = 'duck';
      else if (state === 'dash' || state === 'stomp' || state === 'blast' || state === 'spin_jump' || state === 'wall_jump') state = 'roll';
      else if (state === 'hurt') state = 'fall';
      // KI-6: the Stomper sheet has no climb frames; climb with the walking animation.
      else if (state === 'climb') state = 'run';
    }
    // Fallback logic
    if (state === 'stunned' && !config.stunned) state = 'idle';
    if (state === 'run' && !config.run) state = 'walk';
    if (state === 'fly' && !config.fly) state = 'walk';
    if (state === 'swim' && !config.swim) state = 'walk';
    if (state === 'falling' && !config.falling) state = (config.attack) ? 'attack' : 'walk';
    if (state === 'rising' && !config.rising) state = 'walk';
    if (state === 'inactive' && !config.inactive) state = 'idle';
    if (state === 'reactivate' && !config.reactivate) state = 'walk';
    if (state === 'death' && !config.death) return ent.props?.deathTileId || ent.tileId;
    if (!config[state]) state = 'idle';
    if (!config[state]) state = Object.keys(config)[0];

    // Missing jump/fall/walk frames must not turn the idle fallback into a
    // 150 ms loop. A non-idle fallback holds frame 2 and never changes facing.
    if (kenneyColor && state === 'idle') {
      return kenneyColor === 'yellow' || kenneyColor === 'beige'
        ? kenneyColor + '-player-idle-right-2' : 'player-' + kenneyColor + '-idle-2';
    }
    const frames = config[state] || [];
    if (!frames.length) return ent.tileId;
    
    const speed = Number(ent.props?.animationFrameMs) > 0
      ? Number(ent.props.animationFrameMs)
      : (state === 'run' || requestedState === 'run') ? (150 / 1.75) : 150;
    // A death plays its frames once, then holds the last one until the enemy is removed.
    const frameStep = Math.floor((ent.animTimer || 0) * 1000 / speed);
    const idx = state === 'death' ? Math.min(frameStep, frames.length - 1) : frameStep % frames.length;
    if (prefix?.startsWith('kenney16_player_')) {
      const color = prefix.slice('kenney16_player_'.length);
      if (requestedState === 'jump' && ent._kenneyLastResolvedState !== 'jump') ent._kenneyJumpStart = ent.animTimer || 0;
      if (requestedState === 'jump' && (ent.animTimer || 0) - (ent._kenneyJumpStart || 0) < 0.1) {
        const anticipatingTile = color === 'yellow' || color === 'beige'
          ? `${color}-player-idle-right-2` : `player-${color}-idle-2`;
        ent._kenneyLastResolvedState = requestedState;
        return anticipatingTile;
      }
      if (requestedState !== 'idle') ent._kenneyLastResolvedState = requestedState;
    }
    return frames[idx] || ent.tileId;
  }

  // True when the player stands on this moving or Pixel Frog platform this frame.
  playerRidesPlatform(o) {
    const p = this.player;
    if (!p || p.alive === false || p.vy < 0) return false;
    if (isPixelFrogRockHead(o)) return !o.destroyed && pixelFrogHeadRiderOnTop(o, p, this.tileSize);
    if (isPixelFrogPlatform(o)) {
      if (o.destroyed || o._pfFall?.phase === 'gone') return false;
      const drop = this.pixelFrogPlatformTop(o) - o.y;
      const feet = p.y + p.h;
      return p.x + p.w > o.x && p.x < o.x + o.w && feet >= o.y - 1.5 && feet <= o.y + drop + 1.5;
    }
    return !!o.alive && o.subtype === 'moving_platform' &&
      p.x + p.w > o.x + 2 && p.x < o.x + o.w - 2 && Math.abs((p.y + p.h) - o.y) < 10;
  }

  // Picks the one moving or Pixel Frog platform that carries the player this frame. The platform the
  // player already rides keeps them; otherwise the first platform under their feet takes over.
  // Overlapping platforms therefore cannot hand the rider back and forth. Runs once per frame, before
  // the platforms move, so every platform sees the same carrier.
  pickPlatformRider() {
    const p = this.player;
    this._rideCarrier = null;
    if (!p || p._directorControlled) return;
    const candidates = [...this.enemies, ...this.obstacles].filter(o =>
      (o.subtype === 'moving_platform' || isPixelFrogPlatform(o) || isPixelFrogRockHead(o)) && this.playerRidesPlatform(o));
    this._rideCarrier = candidates.find(o => o === p._ridePlatform) || candidates[0] || null;
    p._ridePlatform = this._rideCarrier;
  }

  placeBomb() {
    const ts = this.tileSize;
    const p = this.player;
    if (!p) return;
    // Place bomb at player's feet
    const bx = Math.floor((p.x + p.w/2) / ts) * ts;
    const by = Math.floor((p.y + p.h) / ts) * ts;
    const usesKenney16Bomb = (this.inventory.kenney16_bomb || 0) > 0;
    if (usesKenney16Bomb) this.inventory.kenney16_bomb--;
    this.bombs.push({
      x: bx + ts/4, y: by, w: ts/2, h: ts/2, timer: 3.0,
      explodeSoundId: this.bombSounds.explodeSoundId || null,
      ...(usesKenney16Bomb ? { spriteSet: 'kenney16' } : {})
    });
    this.audio?.play(this.bombSounds.setSoundId || 'block_hit');
  }


  killPlayer() {
    this.damagePlayer();
  }

  updateCamera(dt) {
    if (!this.player) return;
    const targetX = this.player.x - this.VW / 2;
    const targetY = this.player.y - this.VH / 2;
    this.camera.x += (targetX - this.camera.x) * 0.12;
    this.camera.y += (targetY - this.camera.y) * 0.12;
    this.camera.x = Math.max(0, Math.min(this.camera.x, this.map.width * this.tileSize - this.VW));
    this.camera.y = Math.max(0, Math.min(this.camera.y, this.map.height * this.tileSize - this.VH));

    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      this.camera.x += (Math.random() - 0.5) * 8;
      this.camera.y += (Math.random() - 0.5) * 8;
    }
  }

  updateUI() {
    const gemDoor = this.goalposts?.find(goal => goal.subtype === 'stomper_door');
    const configuredGemRequirement = gemDoor?.props?.requiredGems;
    const gemsRequired = Math.max(
      this.levelGemTotal || 0,
      configuredGemRequirement == null ? 3 : Math.max(0, Number(configuredGemRequirement) || 0)
    );
    this.renderer.hudData = {
      lives: this.lives,
      health: this.health,
      maxHealth: this.maxHealth,
      score: this.score,
      coins: this.coins,
      inventory: this.inventory,
      gemsCollected: Number(this.inventory.stomper_gem) || 0,
      gemsRequired,
      hudConfig: this.project.hudConfig || {}
    };
  }

  checkGameOverReturnTimer() {
    const isDead = this.gameState === 'dead';
    const isWon = this.gameState === 'won';
    if (!isDead && !isWon) {
      clearTimeout(this._gameOverReturnTimer);
      this._gameOverReturnTimer = null;
      this._gameOverRestartPromptShown = false;
      this.hideRestartModal();
      return;
    }
    if (isDead && this._gameOverRestartPromptShown) return;
    if (this._gameOverReturnTimer) return;

    this._gameOverReturnTimer = setTimeout(() => {
      this._gameOverReturnTimer = null;
      if (this.gameState === 'dead') {
        this._gameOverRestartPromptShown = true;
        this.showRestartModal();
        return;
      }
      if (this.gameState !== 'won') return;
      if (this._showStartScreen) {
        this._showStartScreen();
        return;
      }
      const startLevelId = this.startScreenConfig?.startLevelId ||
        this.project.levels[0]?.id ||
        this.activeLevelId;
      this.resetForRecording(startLevelId, false);
    }, 5000);
  }

  // R64: Inline A* pathfinding for patrol enemies
  _astar(start, end) {
    const w = this.map.width, h = this.map.height;
    if (end.x < 0 || end.x >= w || end.y < 0 || end.y >= h) return null;
    if (this.isSolid(end.x, end.y)) return null;
    const key = (x, y) => (x << 16) | (y & 0xFFFF);
    const open = [{ k: key(start.x, start.y), x: start.x, y: start.y, g: 0, f: 0 }];
    const gScore = new Map();
    const cameFrom = new Map();
    const closed = new Set();
    const sk = key(start.x, start.y);
    const ek = key(end.x, end.y);
    gScore.set(sk, 0);
    open[0].f = Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
    const maxIter = 500;
    let iter = 0;
    while (open.length > 0 && iter++ < maxIter) {
      // Find min-f in open (simple scan — small maps)
      let minIdx = 0;
      for (let i = 1; i < open.length; i++) { if (open[i].f < open[minIdx].f) minIdx = i; }
      const cur = open.splice(minIdx, 1)[0];
      if (cur.k === ek) {
        const path = [];
        let ck = cur.k;
        while (ck !== undefined) { path.unshift({ x: ck >> 16, y: (ck << 16) >> 16 }); ck = cameFrom.get(ck); }
        return path;
      }
      if (closed.has(cur.k)) continue;
      closed.add(cur.k);
      const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
      for (const [dx, dy] of dirs) {
        const nx = cur.x + dx, ny = cur.y + dy;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        if (this.isSolid(nx, ny)) continue;
        const nk = key(nx, ny);
        if (closed.has(nk)) continue;
        const ng = cur.g + 1;
        if (ng < (gScore.get(nk) ?? Infinity)) {
          gScore.set(nk, ng);
          cameFrom.set(nk, cur.k);
          open.push({ k: nk, x: nx, y: ny, g: ng, f: ng + Math.abs(end.x - nx) + Math.abs(end.y - ny) });
        }
      }
    }
    return null;
  }

  // R30.3/R36.5: Particle system update
  updateParticles(dt) {
    const ts = this.tileSize;
    for (let ei = this.particleEmitters.length - 1; ei >= 0; ei--) {
      const em = this.particleEmitters[ei];
      const p = em.p;

      // Handle emitter lifetime: stop emitting after _lifetime seconds
      if (em._lifetime !== undefined) {
        em._lifetime -= dt;
        if (em._lifetime <= 0) {
          p.emitRate = 0;
        }
      }

      const rate = p.emitRate ?? 0;
      const maxCount = p.count || 40;
      const lifetime = p.lifetime || 1.0;
      const speedMin = p.speedMin || 10;
      const speedMax = p.speedMax || 50;
      const angleMin = (p.angleMin || 0) * Math.PI / 180;
      const angleMax = (p.angleMax || 360) * Math.PI / 180;
      const gravity = p.gravity || 0;

      // Emit new particles
      em.emitAccum = (em.emitAccum || 0) + rate * dt;
      while (em.emitAccum >= 1 && em.particles.length < maxCount) {
        em.emitAccum -= 1;
        const angle = angleMin + Math.random() * (angleMax - angleMin);
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        em.particles.push({
          x: em.x,
          y: em.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: lifetime,
          maxLife: lifetime,
          sizeStart: p.sizeStart ?? 0.4,
          sizeEnd: p.sizeEnd ?? 0.0,
        });
      }

      // Update existing particles
      for (let i = em.particles.length - 1; i >= 0; i--) {
        const pt = em.particles[i];
        pt.vy += (pt.g ?? gravity) * dt; // per-piece gravity (confetti) or the emitter's
        if (pt.spin) pt.rot = (pt.rot || 0) + pt.spin * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) {
          em.particles.splice(i, 1);
        }
      }

      // Remove empty emitters that are done emitting
      if (em.particles.length === 0 && rate === 0) {
        this.particleEmitters.splice(ei, 1);
      }
    }
    trimPixelFrogParticles(this.particleEmitters); // named cap (PR34.25): dust and confetti share it
  }

  start() {
    // TASK-039: Pause on Escape
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (this.gameState === 'playing') this.gameState = 'paused';
        else if (this.gameState === 'paused') this.gameState = 'playing';
      } else if (e.key === '`') {
        e.preventDefault();
        this.toggleDebugPanel();
      }
    });

    let last = null;
    const runFrame = (ts) => {
      // Retain elapsed game time through occasional embedded-frame delays so
      // input movement and entity animations do not visibly fall behind.
      const dt = Math.min((ts - (last || ts)) / 1000, 0.1);
      last = ts;
      if (this.recording.mode !== 'idle') this.recording.tick(dt);
      if (this.player && this.player.starTime > 0) {
        this.player.starTime -= dt;
      }

      if (this._devLevelSelectOpen) {
        if (this.overworldMode) {
          this.renderer.renderOverworld(this.overworld, this.overworldCursor, this);
        } else {
          this.renderer.render(this.map, this.camera, this.player, this.enemies, this.items, this.goalposts, this.npcs, this.obstacles, this.narrativeNodes, 'paused', this.particleEmitters, this, this.decorations);
        }
        this.updateDebugPanel();
        return;
      }

      if (this.overworldMode) {
        this.updateOverworld(dt);
        this.overworld.runtimeState = this.overworldState;
        this.recording.mode === 'recording'
          ? this.recording.captureFrame()
          : this.recording.applyFrame();
        this.checkGameOverReturnTimer();
        if (this.overworldMode) {
          this.renderer.renderOverworld(this.overworld, this.overworldCursor, this);
        } else {
          this.renderer.render(this.map, this.camera, this.player, this.enemies, this.items, this.goalposts, this.npcs, this.obstacles, this.narrativeNodes, this.gameState, this.particleEmitters, this, this.decorations);
        }
        this.updateDebugPanel();
        this.recording.afterFrame();
        return;
      }

      // Fixed 60 Hz simulation clock: the game advances in 1/60 s steps however fast the
      // display refreshes, so small-sprite and high-refresh play run at the reference speed.
      this._simAccumulator = Math.min((this._simAccumulator || 0) + dt, 0.1);
      const simSteps = Math.min(6, Math.floor(this._simAccumulator * 60 + 1e-6));
      this._simAccumulator -= simSteps / 60;
      for (let simStep = 0; simStep < simSteps; simStep++) {
      const dt = 1 / 60;
      // R142: Capture start-of-frame positions for robust wrap detection
      if (this.player) { this.player.oldX = this.player.x; this.player.oldY = this.player.y; }
      for (const e of this.enemies) { if (e.alive) { e.oldX = e.x; e.oldY = e.y; } }

      // TASK-041 / R26.1: Advance animated tile frames with per-frame timing
      const now = Date.now();
      for (const animation of this._tileAnimationTimings) {
        if (!animation.totalDuration) continue;
        const cycle = now % animation.totalDuration;
        let elapsed = 0;
        let fIdx = 0;
        for (let i = 0; i < animation.durations.length; i++) {
          elapsed += animation.durations[i];
          if (cycle < elapsed) { fIdx = i; break; }
        }

        if (!this._animState[animation.tileId]) this._animState[animation.tileId] = { frame: 0 };
        this._animState[animation.tileId].frame = fIdx;
      }
      this.renderer._animState = this._animState;
      this.renderer._tileAnimations = this.tileAnimations || {};
      this.renderer._entityAnimations = this.entityAnimations || {};
      const rotationWasActive = !!this.rotationTransition;
      if (rotationWasActive) this.advanceLevelRotation(dt);
      if (this.gameState === 'playing' && !rotationWasActive) {
        const startScreenActive = document.getElementById('start-screen')?.classList.contains('active');
        if (this.recording.mode === 'idle' && !startScreenActive) {
          this.levelElapsedSeconds = (this.levelElapsedSeconds || 0) + dt;
        }
        this.updateDirector(dt);
        this.updateSpawners(dt);
        this.updateMovementNpcs(dt);
        this.updatePlayer(dt);
        // A switch/lever can start a rotation during updatePlayer. Freeze
        // the remaining simulation for that frame as well.
        if (!this.rotationTransition) {
          this.pickPlatformRider();
          this.updateEnemies(dt);
          this.updateEnemyIdleLoops();
          this.updatePlatformBlockSounds();
          this.updateItems(dt);
          this.updateGoalposts(dt);
          this.updateObstacles(dt);
          this.updateConveyors(dt);
          this.updateParticles(dt);
          this.updateBombs(dt);
          if (!this.directorRuntime || this.directorRuntime.player.done) this.checkPlayerEnemyCollisions();
          this.checkItemCollisions();
          this.checkObstacleCollisions();
          this.checkGoalpostCollisions();
          this.checkInvisibleWarpCollisions();
          this.checkNPCCollisions();
          this.checkNarrativeNodes();
          this.updateEntityFx(dt);
          // R92: Execute custom scripts on entities and narrative nodes
          for (const entity of this.enemies) {
            if (entity.alive && entity.script) this.runCustomScript(entity, 'entity');
          }
          for (const item of this.items) {
            if (!item.collected && item.script) this.runCustomScript(item, 'entity');
          }
          for (const entity of this.goalposts) {
            if (entity.script) this.runCustomScript(entity, 'entity');
          }
          for (const entity of this.npcs) {
            if (entity.script) this.runCustomScript(entity, 'entity');
          }
          for (const entity of this.obstacles) {
            if (entity.script) this.runCustomScript(entity, 'entity');
          }
          for (const node of (this.narrativeNodes || [])) {
            if (node.script && !node._scriptExecuted) {
              if (this.runCustomScript(node, 'node')) node._scriptExecuted = true;
            }
          }
          this.updateCamera(dt);
        }
      }
      }
      // Always render; paused state draws overlay
      this.recording.mode === 'recording'
        ? this.recording.captureFrame()
        : this.recording.applyFrame();
      // Older recordings can contain the former rapidly cycling idle poses.
      // Do not let those snapshots overwrite the current idle controller.
      if (this.recording.mode === 'playing' && this.player && getKenney16PlayerColor(this.player) && this.player.state === 'idle') {
        this.updateKenneyPlayerIdle(this.player, 0);
        this.player.tileId = this.resolveEntityTileId(this.player);
      }
      this.checkGameOverReturnTimer();
      if (this.overworldMode) {
        this.renderer.renderOverworld(this.overworld, this.overworldCursor, this);
      } else {
        this.renderer.render(this.map, this.camera, this.player, this.enemies, this.items, this.goalposts, this.npcs, this.obstacles, this.narrativeNodes, this.gameState, this.particleEmitters, this, this.decorations);
      }
      if (!this.overworldMode) this.directorRuntime?.draw();
      this.updateDebugPanel();
      this.recording.afterFrame();
    };
    // The loop always re-queues itself, so one thrown error cannot stop the game.
    const loop = (ts) => {
      try {
        runFrame(ts);
      } catch (err) {
        console.error('Game frame error:', err);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }



}

// Methods from engine-input.js, engine-director.js, engine-overworld.js, engine-pixel-frog-obstacles.js, engine-world-objects.js, engine-enemies.js, engine-collisions.js, engine-stomper.js and engine-interactions.js, engine-player.js and engine-level.js (PR53.1).
// Copied as non-enumerable properties so they behave exactly like class methods.
for (const group of [EngineInputMethods, EngineDirectorMethods, EngineOverworldMethods, EnginePixelFrogObstacleMethods, EngineWorldObjectMethods, EngineEnemyMethods, EngineCollisionMethods, EngineStomperMethods, EngineInteractionMethods, EnginePlayerMethods, EngineLevelMethods]) {
  for (const name of Object.getOwnPropertyNames(group.prototype)) {
    if (name !== 'constructor') Object.defineProperty(Engine.prototype, name, Object.getOwnPropertyDescriptor(group.prototype, name));
  }
}

function rectsOverlap(a, b) {
  return PhysicsCore.rectsOverlap(a, b);
}

// R87: Runtime Variable Debugger — toggle with Backquote (`) key
Engine.prototype._debugVisible = false;
Engine.prototype.toggleDebugPanel = function() {
  this._debugVisible = !this._debugVisible;
  let el = document.getElementById('r87-debug-panel');
  if (this._debugVisible) {
    if (!el) {
      el = document.createElement('div');
      el.id = 'r87-debug-panel';
      el.style.cssText = 'position:fixed;top:0;right:0;width:260px;max-height:100vh;overflow-y:auto;background:rgba(0,0,0,0.85);color:#0f0;font-family:monospace;font-size:11px;padding:8px;z-index:9999;pointer-events:none;user-select:none;';
      // No keyboard on touch: tapping the panel closes it.
      el.addEventListener('click', () => this.toggleDebugPanel());
      document.body.appendChild(el);
    }
    el.style.display = 'block';
  } else {
    if (el) el.style.display = 'none';
  }
};
Engine.prototype.updateDebugPanel = function() {
  if (!this._debugVisible) return;
  const el = document.getElementById('r87-debug-panel');
  if (!el) return;
  const v = this.map.variables || {};
  // Build the debug view with textContent so project-authored variable names
  // and values cannot inject markup into the exported runtime.
  el.replaceChildren();
  const heading = document.createElement('div');
  heading.style.cssText = 'font-weight:bold;margin-bottom:6px;color:var(--accent,#0af);';
  heading.textContent = '\u2699 Variables';
  el.appendChild(heading);
  // Display scaling readout: what the surface, camera crop and tiles really are.
  const display = document.createElement('div');
  display.style.cssText = 'color:#8cf;border-bottom:1px solid #333;padding-bottom:4px;margin-bottom:4px;white-space:pre-wrap;';
  display.textContent = 'Surface ' + this.canvas.width + 'x' + this.canvas.height +
    '\nCamera ' + this.VW + 'x' + this.VH + ' world px' +
    '\nMagnification ' + Math.round(this.renderScale * 100) + '%' +
    '\nTile ' + this.tileSize + 'px -> ' + (this.tileSize * this.renderScale) + 'px' +
    '\nCells ' + (this.VW / this.tileSize) + ' x ' + (this.VH / this.tileSize) +
    '\n(tap this panel to close)';
  el.appendChild(display);
  const entries = Object.entries(v);
  if (!entries.length) {
    const empty = document.createElement('div');
    empty.style.cssText = 'color:#666;font-style:italic;';
    empty.textContent = 'no variables';
    el.appendChild(empty);
    return;
  }
  entries.forEach(([key, value]) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;justify-content:space-between;border-bottom:1px solid #333;padding:2px 0;';
    const keyEl = document.createElement('span');
    keyEl.textContent = key;
    const valueEl = document.createElement('span');
    valueEl.style.color = '#ff0';
    valueEl.textContent = JSON.stringify(value);
    row.append(keyEl, valueEl);
    el.appendChild(row);
  });
};
