// recording.js.tpl — input recording and playback (RecordingManager) for the runtime.
// Split out of engine.js.tpl (PR53.1). Concatenated before engine.js.tpl in every bundle,
// so it shares the runtime's scope; it has no top-level dependencies on the engine.

const RECORDING_INPUT_FIELDS = ['left', 'right', 'up', 'jump', 'down', 'action'];

// Recording file contract. Version 1 stores input events plus optional
// diagnostic frames; it is not a deterministic whole-world replay. Files that
// declare a newer version are refused rather than replayed with guessed rules.
const RECORDING_SCHEMA_VERSION = 1;

function normalizeRecordingEvents(events) {
  return events.map((event, index) => {
    const timestamp = Number(event?.t);
    const sourceState = event?.state || {};
    const state = Object.fromEntries(RECORDING_INPUT_FIELDS.map(field => [
      field,
      !!sourceState[field]
    ]));
    return {
      index,
      event: {
        t: Number.isFinite(timestamp) ? Math.max(0, timestamp) : 0,
        state
      }
    };
  }).sort((a, b) => a.event.t - b.event.t || a.index - b.index)
    .map(entry => entry.event);
}

function normalizeRecordingFrames(frames) {
  const numericFields = [
    'x', 'y', 'w', 'h', 'vx', 'vy', 'facing', 'animTimer', 'invincible',
    'starTime', 'cameraX', 'cameraY', 'levelRotation', 'gravityX', 'gravityY',
    'overworldCursor', 'tileSize', 'referenceTileSize', 'baseViewportW',
    'baseViewportH', 'kenneyIdleTime', 'kenneyIdleFrame', 'activeSpikeBlocks'
  ];
  return (Array.isArray(frames) ? frames : [])
    .map((frame, index) => {
      if (!frame || typeof frame !== 'object') return null;
      const time = Number(frame.t);
      if (!Number.isFinite(time)) return null;
      const normalized = {
        t: Math.max(0, time),
        levelId: typeof frame.levelId === 'string' ? frame.levelId : null,
        overworldMode: frame.overworldMode === true
      };
      for (const field of numericFields) {
        if (frame[field] === undefined || frame[field] === null) continue;
        const value = Number(frame[field]);
        if (Number.isFinite(value)) normalized[field] = value;
      }
      for (const field of [
        'state', 'power', 'tileId', 'baseTileId', 'subtype', 'gameState', 'runtimeVersion'
      ]) {
        if (frame[field] === null || typeof frame[field] === 'string') {
          normalized[field] = frame[field];
        }
      }
      for (const field of ['grounded', 'jumpLocked', 'bombPlaced']) {
        if (typeof frame[field] === 'boolean') normalized[field] = frame[field];
      }
      return { index, frame: normalized };
    })
    .filter(Boolean)
    .sort((a, b) => a.frame.t - b.frame.t || a.index - b.index)
    .map(entry => entry.frame);
}

function cloneRecordingData(value) {
  if (value === undefined || value === null) return value;
  return JSON.parse(JSON.stringify(value));
}

class RecordingManager {
  constructor(engine, initialData = null) {
    this.engine = engine;
    this.events = Array.isArray(initialData) ? normalizeRecordingEvents(initialData) : [];
    this.frames = normalizeRecordingFrames(initialData?.frames);
    this.mode = 'idle'; // idle | recording | playing
    this.elapsedMs = 0;
    this.durationMs = null;
    this.cursor = 0;
    this.frameCursor = 0;
    this.currentInput = null;
    this.completionPending = false;
    this.startLevelId = engine.activeLevelId || engine.map?.id || null;
    this.startInOverworld = !!engine.overworldMode;
  }

  snapshot() {
    // AD51.5: a Director freeze blocks gameplay input, so a recording must not capture
    // held keys the player could not act on (overworld browsing is not frozen).
    if (this.engine._directorInputFrozen && !this.engine.overworldMode) {
      return { left: false, right: false, up: false, jump: false, down: false, action: false };
    }
    return {
      left: this.engine._readInput('left'),
      right: this.engine._readInput('right'),
      up: this.engine._readInput('up'),
      jump: this.engine._readInput('jump'),
      down: this.engine._readInput('down'),
      action: this.engine._readInput('action')
    };
  }

  start() {
    // Begin recordings from a reproducible level or overworld origin.
    this.startLevelId = this.engine.activeLevelId || this.engine.map?.id || null;
    this.startInOverworld = !!this.engine.overworldMode;
    this.onComplete = null;
    this.engine.resetForRecording(this.startLevelId, this.startInOverworld);
    this.events = [];
    this.elapsedMs = 0;
    this.durationMs = null;
    this.cursor = 0;
    this.frames = [];
    this.frameCursor = 0;
    this.currentInput = null;
    this.mode = 'recording';
    this.captureInput();
    this.captureFrame();
    this.notify('recording');
  }

  stop() {
    const wasRecording = this.mode === 'recording';
    const wasPlaying = this.mode === 'playing';
    if (wasRecording) {
      this.captureInput();
      this.captureFrame();
      this.durationMs = Math.max(this.elapsedMs, this.events.at(-1)?.t || 0);
    }
    const onComplete = wasPlaying ? this.onComplete : null;
    this.mode = 'idle';
    this.currentInput = null;
    this.onComplete = null;
    this.completionPending = false;
    this.notify(
      'idle',
      wasRecording ? this.events : null,
      wasRecording ? 'recording-complete' : 'stopped',
      wasRecording ? this.frames : null
    );
    onComplete?.();
    return this.events;
  }

  play(data = null, context = {}) {
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const declared = Number(data.version ?? 1);
      if (!Number.isFinite(declared) || declared > RECORDING_SCHEMA_VERSION) {
        console.warn(`Recording version ${data.version} is not supported by this runtime (max ${RECORDING_SCHEMA_VERSION}).`);
        return false;
      }
    }
    const suppliedEvents = Array.isArray(data) ? data : data?.events;
    if (Array.isArray(suppliedEvents)) {
      this.events = normalizeRecordingEvents(suppliedEvents);
    }
    if (Array.isArray(data)) {
      this.frames = [];
    } else if (data && typeof data === 'object') {
      this.frames = normalizeRecordingFrames(data.frames);
    }
    if (!this.events.length && !this.frames.length) return false;
    this.startLevelId = context.levelId || data?.levelId || this.startLevelId || this.engine.activeLevelId;
    this.startInOverworld = !!(context.startInOverworld ?? data?.startInOverworld ?? false);
    const suppliedDuration = context.durationMs ?? data?.durationMs;
    const durationNumber = Number(suppliedDuration);
    this.durationMs = suppliedDuration !== undefined && suppliedDuration !== null && Number.isFinite(durationNumber)
      ? Math.max(this.events.at(-1)?.t || 0, this.frames.at(-1)?.t || 0, durationNumber)
      : null;
    this.onComplete = context.onComplete || null;
    this.engine.resetForRecording(this.startLevelId, this.startInOverworld);
    this.elapsedMs = 0;
    this.cursor = 0;
    this.frameCursor = 0;
    this.currentInput = Object.fromEntries(RECORDING_INPUT_FIELDS.map(field => [field, false]));
    this.completionPending = false;
    this.mode = 'playing';
    this.notify('playing');
    return true;
  }

  captureInput() {
    const state = this.snapshot();
    const previous = this.events[this.events.length - 1];
    const changed = !previous || RECORDING_INPUT_FIELDS.some(field =>
      state[field] !== previous.state[field]
    );
    if (changed) {
      this.events.push({
        t: Math.max(this.elapsedMs, previous?.t || 0),
        state
      });
    }
  }

  captureFrame() {
    if (this.mode !== 'recording') return;
    const engine = this.engine;
    const frame = {
      t: Math.max(this.elapsedMs, this.frames.at(-1)?.t || 0),
      runtimeVersion: 'kenney-idle-spike-trace-1',
      activeSpikeBlocks: engine.obstacles.filter(obstacle => !obstacle.destroyed && obstacle._spikesOut).length,
      levelId: engine.activeLevelId || null,
      overworldMode: !!engine.overworldMode,
      overworldCursor: engine.overworldCursor,
      gameState: engine.gameState,
      tileSize: engine.tileSize,
      referenceTileSize: engine.referenceTileSize,
      baseViewportW: engine.baseViewportW,
      baseViewportH: engine.baseViewportH
    };
    const player = engine.player;
    if (!engine.overworldMode && player) {
      Object.assign(frame, {
        x: player.x,
        y: player.y,
        w: player.w,
        h: player.h,
        vx: player.vx,
        vy: player.vy,
        facing: player.facing,
        state: player.state,
        animTimer: player.animTimer,
        // Diagnostic snapshots only; playback never applies these counters.
        kenneyIdleTime: player._kenneyIdleTime,
        kenneyIdleFrame: player._kenneyIdleFrame,
        grounded: !!player.grounded,
        invincible: player.invincible,
        starTime: player.starTime,
        power: player.power,
        tileId: player.tileId,
        baseTileId: player.baseTileId,
        subtype: player.subtype,
        jumpLocked: !!player._jumpLocked,
        bombPlaced: !!player._bombPlaced,
        cameraX: engine.camera?.x,
        cameraY: engine.camera?.y,
        levelRotation: engine.levelRotation,
        gravityX: engine.gravityDirection?.x,
        gravityY: engine.gravityDirection?.y
      });
    }
    this.frames.push(frame);
  }

  applyFrame() {
    if (this.mode !== 'playing' || !this.frames.length) return;
    const engine = this.engine;
    const time = this.elapsedMs;
    while (
      this.frameCursor + 1 < this.frames.length &&
      this.frames[this.frameCursor + 1].t <= time
    ) {
      this.frameCursor++;
    }

    const from = this.frames[this.frameCursor];
    const to = this.frames[Math.min(this.frameCursor + 1, this.frames.length - 1)];
    const sameScene = from.levelId === to.levelId &&
      from.overworldMode === to.overworldMode;
    const span = to.t - from.t;
    const amount = sameScene && span > 0
      ? Math.max(0, Math.min(1, (time - from.t) / span))
      : 0;
    const interpolate = field => {
      const start = Number(from[field]);
      const end = Number(to[field]);
      if (Number.isFinite(start) && Number.isFinite(end)) {
        return start + (end - start) * amount;
      }
      return Number.isFinite(start) ? start : (Number.isFinite(end) ? end : null);
    };

    if (from.overworldMode) {
      if (!engine.overworldMode) engine.enterOverworld();
      engine.overworldCursor = Math.round(interpolate('overworldCursor') ?? engine.overworldCursor);
      engine.overworldState = 'browsing';
      engine.gameState = 'overworld';
      return;
    }

    if (from.levelId && from.levelId !== engine.activeLevelId) {
      engine._syncingRecordingFrame = true;
      engine.switchLevel(from.levelId, { skipCutscene: true });
      engine._syncingRecordingFrame = false;
    } else if (engine.overworldMode) {
      engine.overworldMode = false;
      engine.overworldState = 'level';
      engine.gameState = 'playing';
    }
    if (from.gameState && from.gameState !== 'overworld') {
      engine.gameState = from.gameState;
    }

    const player = engine.player;
    if (!player) return;
    const sourceTileSize = interpolate('tileSize') || engine.tileSize;
    const worldScale = engine.tileSize / sourceTileSize;
    const sourceX = interpolate('x');
    const sourceY = interpolate('y');
    for (const field of ['x', 'y', 'w', 'h', 'vx', 'vy', 'animTimer', 'invincible', 'starTime']) {
      const value = interpolate(field);
      if (value !== null) {
        player[field] = ['x', 'y', 'w', 'h', 'vx', 'vy'].includes(field)
          ? value * worldScale
          : value;
      }
    }
    for (const [frameField, playerField] of [
      ['facing', 'facing'],
      ['state', 'state'],
      ['grounded', 'grounded'],
      ['power', 'power'],
      ['tileId', 'tileId'],
      ['baseTileId', 'baseTileId'],
      ['subtype', 'subtype'],
      ['jumpLocked', '_jumpLocked'],
      ['bombPlaced', '_bombPlaced']
    ]) {
      if (Object.prototype.hasOwnProperty.call(from, frameField)) {
        player[playerField] = from[frameField];
      }
    }
    if (Number.isFinite(from.levelRotation)) {
      engine.levelRotation = interpolate('levelRotation') ?? from.levelRotation;
    }
    engine.gravityDirection = engine.getGravityDirection();
    player.gravityDirection = { ...engine.gravityDirection };
    const cameraX = interpolate('cameraX');
    const cameraY = interpolate('cameraY');
    const sourceReferenceTileSize = interpolate('referenceTileSize');
    const sourceViewportW = interpolate('baseViewportW');
    const sourceViewportH = interpolate('baseViewportH');
    if (
      cameraX !== null && cameraY !== null &&
      sourceReferenceTileSize > 0 &&
      sourceViewportW > 0 &&
      sourceViewportH > 0 &&
      sourceX !== null && sourceY !== null
    ) {
      const cameraScaleX = worldScale *
        (sourceReferenceTileSize / engine.referenceTileSize) *
        (engine.baseViewportW / sourceViewportW);
      const cameraScaleY = worldScale *
        (sourceReferenceTileSize / engine.referenceTileSize) *
        (engine.baseViewportH / sourceViewportH);
      engine.camera = {
        x: player.x - (sourceX - cameraX) * cameraScaleX,
        y: player.y - (sourceY - cameraY) * cameraScaleY
      };
    } else {
      engine.camera = {
        x: player.x - engine.VW / 2,
        y: player.y - engine.VH / 2
      };
    }
    engine.camera.x = Math.max(0, Math.min(engine.camera.x, engine.map.width * engine.tileSize - engine.VW));
    engine.camera.y = Math.max(0, Math.min(engine.camera.y, engine.map.height * engine.tileSize - engine.VH));
    player.oldX = player.x;
    player.oldY = player.y;
  }

  tick(dt = 0) {
    const stepMs = Math.max(0, Number(dt) || 0) * 1000;
    if (this.mode === 'recording') {
      this.captureInput();
      this.elapsedMs += stepMs;
      return;
    }
    if (this.mode !== 'playing') return;
    if (!this.completionPending) {
      while (this.cursor < this.events.length && this.events[this.cursor].t <= this.elapsedMs) {
        this.currentInput = this.events[this.cursor].state;
        this.cursor++;
      }
      const lastEventTime = this.events.at(-1)?.t || 0;
      const lastFrameTime = this.frames.at(-1)?.t || 0;
      const completionTime = this.durationMs ?? (Math.max(lastEventTime, lastFrameTime) + 250);
      if (this.cursor >= this.events.length && this.elapsedMs >= completionTime) {
        this.completionPending = true;
      }
    }
    this.elapsedMs += stepMs;
  }

  afterFrame() {
    if (this.mode !== 'playing' || !this.completionPending) return;
    this.mode = 'idle';
    this.currentInput = null;
    this.completionPending = false;
    const onComplete = this.onComplete;
    this.onComplete = null;
    this.notify('idle', null, 'playback-complete');
    onComplete?.();
  }

  notify(status, data = null, reason = null, frames = null) {
    if (window.parent && window.parent !== window) {
      // The sandboxed preview has an opaque origin; the parent validates the
      // exact iframe window and accepts its "null" origin.
      window.parent.postMessage({
        type: 'record-state',
        status,
        data,
        frames,
        reason,
        levelId: this.startLevelId,
        startInOverworld: this.startInOverworld,
        durationMs: this.durationMs
      }, '*');
    }
  }
}
