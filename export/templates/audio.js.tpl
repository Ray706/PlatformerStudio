// audio.js — Runtime audio using Web Audio API (with Sampler support TASK-R12)
export class AudioManager {
  constructor(soundsData, musicData = []) {
    this.sounds = {};
    this.ctx = null;
    this.bufferCache = new Map();
    this.music = new Map((musicData || []).map(entry => [entry.id, entry]));
    this.backgroundAudio = null;
    this.backgroundAudioUrl = null;
    this.backgroundMusicId = null;
    this.pendingMusicId = null;
    this._musicGestureBound = false;
    this.loops = new Map();
    for (const s of (soundsData || [])) {
      if (s.assignedTo) this.sounds[s.assignedTo] = s;
      this.sounds[s.id] = s;
    }
  }

  _musicUrl(entry) {
    if (!entry?.data) return null;
    if (typeof entry.data === 'string') return entry.data;
    const bytes = entry.data instanceof ArrayBuffer
      ? new Uint8Array(entry.data)
      : new Uint8Array(entry.data);
    return URL.createObjectURL(new Blob([bytes], {
      type: entry.mimeType || 'audio/mpeg'
    }));
  }

  _bindMusicGesture() {
    if (this._musicGestureBound) return;
    this._musicGestureBound = true;
    const resume = () => {
      if (!this.pendingMusicId || !this.backgroundAudio) return;
      const pendingId = this.pendingMusicId;
      const playPromise = this.backgroundAudio.play();
      if (playPromise?.then) {
        playPromise.then(() => {
          if (this.backgroundMusicId === pendingId) this.pendingMusicId = null;
        }).catch(() => {});
      }
    };
    document.addEventListener('pointerdown', resume, { passive: true });
    document.addEventListener('keydown', resume, { passive: true });
  }

  stopBackgroundMusic() {
    this.pendingMusicId = null;
    if (this.backgroundAudio) {
      this.backgroundAudio.pause();
      this.backgroundAudio.removeAttribute('src');
      this.backgroundAudio.load();
      this.backgroundAudio = null;
    }
    if (this.backgroundAudioUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(this.backgroundAudioUrl);
    }
    this.backgroundAudioUrl = null;
    this.backgroundMusicId = null;
  }

  setBackgroundMusic(id) {
    const entry = this.music.get(id);
    if (!entry || (entry.type && entry.type !== 'audio')) {
      this.stopBackgroundMusic();
      return;
    }
    if (this.backgroundMusicId === id && this.backgroundAudio) return;
    this.stopBackgroundMusic();
    const url = this._musicUrl(entry);
    if (!url) return;
    this.backgroundAudioUrl = url;
    this.backgroundMusicId = id;
    this.backgroundAudio = new Audio(url);
    this.backgroundAudio.loop = entry.loop !== false;
    this.backgroundAudio.volume = Math.max(0, Math.min(1, Number(entry.volume ?? 1)));
    this._bindMusicGesture();
    this.pendingMusicId = id;
    const playPromise = this.backgroundAudio.play();
    if (playPromise?.catch) {
      playPromise.catch(() => {
        // Browsers commonly block autoplay. The first input gesture retries
        // the same assigned track through _bindMusicGesture().
      });
      playPromise.then(() => {
        if (this.backgroundMusicId === id) this.pendingMusicId = null;
      }).catch(() => {});
    } else {
      this.pendingMusicId = null;
    }
  }

  getCtx() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  // Repeats a sound for as long as a key is active (one loop per entity).
  // Each repeat is a normal one-shot play, so synth and sampler sounds both work.
  startLoop(loopKey, action) {
    const snd = this.sounds[action];
    if (!snd || this.loops.has(loopKey)) return;
    const periodMs = Math.max(0.05, snd.duration || 0.3) * 1000;
    this.play(action);
    this.loops.set(loopKey, setInterval(() => this.play(action), periodMs));
  }

  stopLoop(loopKey) {
    const timer = this.loops.get(loopKey);
    if (timer === undefined) return;
    clearInterval(timer);
    this.loops.delete(loopKey);
  }

  stopAllLoops() {
    for (const timer of this.loops.values()) clearInterval(timer);
    this.loops.clear();
  }

  async play(action, { signal } = {}) {
    if (signal?.aborted) return;
    const snd = this.sounds[action];
    if (!snd) return;
    const ctx = this.getCtx();
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    let sceneSource = null;
    const abort = () => { try { sceneSource?.stop(); } catch {} release(); };
    const release = () => { signal?.removeEventListener('abort', abort); try { gain.disconnect(); } catch {} };
    signal?.addEventListener('abort', abort, { once: true });
    
    const volume = Number.isFinite(Number(snd.volume)) ? Math.max(0, Math.min(1, Number(snd.volume))) : 0.5;
    const sustain = Number.isFinite(Number(snd.sustain)) ? Math.max(0, Math.min(1, Number(snd.sustain))) : 0.3;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + (snd.attack || 0.01));
    gain.gain.linearRampToValueAtTime(volume * sustain, now + (snd.attack||0.01) + (snd.decay||0.1));
    gain.gain.setValueAtTime(volume * sustain, now + (snd.duration||0.3) - (snd.release||0.2));
    gain.gain.linearRampToValueAtTime(0, now + (snd.duration||0.3));
    gain.connect(ctx.destination);

    if (snd.wave === 'sampler' && snd.sampleData) {
      try {
        // FIX (2026-07-20): sampleData may be a data: URI (preferred — always
        // works on hosting platforms), a blob: URL (session-scoped — won't
        // work after the editor closes), or a relative path. We handle all
        // three cases, and gracefully fall back to a tone if the sample
        // can't be loaded.
        // Decode each sample once; concurrent plays share the same promise
        // instead of fetching and decoding the data URI again per hit.
        if (!this.bufferCache.has(snd.sampleData)) {
          this.bufferCache.set(snd.sampleData, (async () => {
            const resp = await fetch(snd.sampleData);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            return ctx.decodeAudioData(await resp.arrayBuffer());
          })().catch(err => { this.bufferCache.delete(snd.sampleData); throw err; }));
        }
        const buffer = await this.bufferCache.get(snd.sampleData);
        if (signal?.aborted) { release(); return; }
        const source = sceneSource = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = (snd.freq || 440) / 440;
        source.connect(gain);
        source.onended = release;
        source.start(now);
        source.stop(now + (snd.duration || 0.3));
      } catch(e) {
        if (signal?.aborted) { release(); return; }
        console.warn("Sampler failed, falling back to tone:", e.message);
        // Fall back to a square wave at the requested frequency.
        const osc = sceneSource = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(snd.freq || 440, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, snd.freqEnd || 220), now + (snd.duration || 0.3));
        osc.connect(gain);
        osc.onended = release;
        osc.start(now);
        osc.stop(now + (snd.duration || 0.3));
      }
    } else {
      const osc = sceneSource = ctx.createOscillator();
      osc.type = snd.wave || 'square';
      osc.frequency.setValueAtTime(snd.freq || 440, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, snd.freqEnd || 220), now + (snd.duration || 0.3));
      osc.connect(gain);
      osc.onended = release;
      osc.start(now);
      osc.stop(now + (snd.duration || 0.3));
    }
  }
}
