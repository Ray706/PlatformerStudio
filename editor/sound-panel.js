import { state, nextId, commit } from './state.js';
import { events } from '../utils/events.js';
import { setStatus } from '../utils/ui.js';
import { html, useState, useEffect } from '../utils/vdom.js';
import { getPrepackagedSfx } from '../utils/sfx-library.js';

// Shared AudioContext \u2014 avoid creating a new one per preview (TASK-009)
let _sharedAudioCtx = null;
function getAudioCtx() {
  if (!_sharedAudioCtx || _sharedAudioCtx.state === 'closed') {
    _sharedAudioCtx = new (window.AudioContext || /** @type {any} */ (window).webkitAudioContext)();
  }
  if (_sharedAudioCtx.state === 'suspended') _sharedAudioCtx.resume();
  return _sharedAudioCtx;
}

const ACTION_TYPES = [
  'jump','land','collect_coin','collect_item','enemy_hit','enemy_die','player_die',
  'goalpost','powerup','shoot','block_hit','block_smash','player_hurt','custom'
];

const _sampleBufferCache = new Map();
const PREPACKAGED_SFX_CATALOG = getPrepackagedSfx();

export async function playSound(snd) {
  const ctx = getAudioCtx();
  const gain = ctx.createGain();
  const now = ctx.currentTime;

  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(snd.volume, now + snd.attack);
  gain.gain.linearRampToValueAtTime(snd.volume * snd.sustain, now + snd.attack + snd.decay);
  gain.gain.setValueAtTime(snd.volume * snd.sustain, now + snd.duration - snd.release);
  gain.gain.linearRampToValueAtTime(0, now + snd.duration);
  gain.connect(ctx.destination);

  if (snd.wave === 'sampler' && snd.sampleData) {
    try {
      let buffer = _sampleBufferCache.get(snd.sampleData);
      if (!buffer) {
        const resp = await fetch(snd.sampleData);
        const arrayBuf = await resp.arrayBuffer();
        buffer = await ctx.decodeAudioData(arrayBuf);
        _sampleBufferCache.set(snd.sampleData, buffer);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = snd.freq / 440; 
      source.connect(gain);
      source.start(now);
      if (snd.loop) {
        source.loop = true;
      } else {
        source.stop(now + snd.duration);
      }
    } catch (e) {
      console.error("Sampler playback failed", e);
    }
  } else {
    const osc = ctx.createOscillator();
    osc.type = (snd.wave === 'sampler') ? 'square' : snd.wave;
    osc.frequency.setValueAtTime(snd.freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, snd.freqEnd), now + snd.duration);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + snd.duration);
  }
}

// R32.1: Simple WAV encoder for normalize feature
function encodeWAV(audioBuffer) {
  const numChannels = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const format = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const samples = audioBuffer.length;
  const dataSize = samples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);
  let offset = 44;
  const channels = [];
  for (let ch = 0; ch < numChannels; ch++) channels.push(audioBuffer.getChannelData(ch));
  for (let i = 0; i < samples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      let sample = Math.max(-1, Math.min(1, channels[ch][i]));
      sample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
      view.setInt16(offset, sample, true);
      offset += 2;
    }
  }
  return buffer;
}

// R40: SoundPanel Preact Component
export function SoundPanel() {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    const unsub = events.on('map-changed', () => forceUpdate(n => n + 1));
    return unsub;
  }, []);

  const handleAddSound = () => {
    const newSound = {
      id: nextId(), name: `Sound ${state.sounds.length + 1}`,
      wave: 'square', freq: 440, freqEnd: 220,
      attack: 0.01, decay: 0.1, sustain: 0.3, release: 0.2,
      duration: 0.3, volume: 0.5, assignedTo: '',
    };
    commit('SOUND_UPDATE', [...state.sounds, newSound]);
  };

  const handleDeleteSound = (sndId) => {
    commit('SOUND_UPDATE', state.sounds.filter(s => s.id !== sndId));
  };

  const handleAddPrepackagedSfx = (entry) => {
    if (state.sounds.some(sound => sound.id === entry.id)) return;
    commit('SOUND_UPDATE', [
      ...state.sounds,
      { ...entry, license: entry.license ? { ...entry.license } : undefined }
    ]);
    setStatus(`Added ${entry.name}. Assign it to an action below to use it in the game.`);
  };

  const addedSfxIds = new Set(
    state.sounds.filter(sound => sound.prepackaged).map(sound => sound.id)
  );
  const sfxLibraries = [];
  const librariesByPack = new Map();
  for (const entry of PREPACKAGED_SFX_CATALOG) {
    const entries = librariesByPack.get(entry.pack) || [];
    entries.push(entry);
    librariesByPack.set(entry.pack, entries);
  }
  for (const [pack, entries] of librariesByPack) {
    sfxLibraries.push([pack, entries]);
  }

  return html`
    <div style="max-width:700px">
      <h2 style="margin-bottom:8px;font-size:15px;">Sound Designer</h2>
      <p style="color:#888;font-size:12px;margin-bottom:12px;">Create synthesized sound effects or add pre-packaged samples. Assign sounds to game actions or entities.</p>
      <button class="small-btn" style="margin-bottom:12px;" onClick=${handleAddSound}>+ Add Synth</button>
      ${sfxLibraries.map(([pack, entries]) => html`
        <details style="background:var(--surface2);padding:12px;border:1px solid var(--border);border-radius:6px;margin-bottom:14px;">
          <summary style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;list-style:none;">
            <h3 style="font-size:13px;">${pack} SFX Library</h3>
            <span style="font-size:10px;color:var(--text-dim);">${entries.length} samples</span>
          </summary>
          <div style="padding-top:10px;">
            <div style="font-size:10px;color:var(--text-dim);margin-bottom:8px;">
              ${entries[0]?.license?.label || 'License information included'}
            </div>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${entries.map(entry => html`
                <div style="display:flex;align-items:center;gap:8px;padding:6px 8px;background:var(--surface3);border-radius:4px;">
                  <span style="flex:1;font-size:11px;">${entry.name}</span>
                  <button class="small-btn" onClick=${() => playSound(entry)} title="Preview">▶</button>
                  <button class="small-btn ${addedSfxIds.has(entry.id) ? 'accent' : ''}" disabled=${addedSfxIds.has(entry.id)} onClick=${() => handleAddPrepackagedSfx(entry)}>
                    ${addedSfxIds.has(entry.id) ? 'Added' : 'Add'}
                  </button>
                </div>
              `)}
            </div>
            <details style="font-size:10px;color:var(--text-dim);margin-top:8px;">
              <summary style="cursor:pointer;">License & credit</summary>
              <div style="padding:5px 0 0 8px;line-height:1.45;">
                <div>${entries[0]?.license?.summary}</div>
                <div>${entries[0]?.license?.attribution}</div>
                <a href=${entries[0]?.license?.sourcePath} target="_blank" rel="noopener" style="color:var(--accent);">View source license</a>
              </div>
            </details>
          </div>
        </details>
      `)}
      <div class="sound-list">
        ${state.sounds.map(snd => html`
          <${SoundRow} key=${snd.id} sound=${snd} onDelete=${handleDeleteSound} />
        `)}
      </div>
    </div>
  `;
}

function SoundRow({ sound: snd, onDelete }) {
  const [isSampler, setIsSampler] = useState(snd.wave === 'sampler');

  const updateProp = (prop, value) => {
    const updated = state.sounds.map(s => s.id === snd.id ? { ...s, [prop]: value } : s);
    commit('SOUND_UPDATE', updated);
  };

  const updateProps = (changes) => {
    const updated = state.sounds.map(s => s.id === snd.id ? { ...s, ...changes } : s);
    commit('SOUND_UPDATE', updated);
  };

  const handleWaveChange = (e) => {
    const wave = e.target.value;
    const changes = { wave };
    if (snd.prepackaged && wave !== 'sampler') {
      changes.prepackaged = false;
      changes.assetPath = undefined;
      changes.sampleData = undefined;
    }
    const updated = state.sounds.map(s => s.id === snd.id ? { ...s, ...changes } : s);
    commit('SOUND_UPDATE', updated);
    setIsSampler(wave === 'sampler');
  };

  const handleImportSample = () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'audio/*';
    input.onchange = async (e) => {
      const file = /** @type {HTMLInputElement} */ (e.target).files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = async (re) => {
          const updated = state.sounds.map(s => s.id === snd.id ? {
            ...s,
            sampleData: re.target.result,
            prepackaged: false,
            assetPath: undefined
          } : s);
          commit('SOUND_UPDATE', updated);
          setStatus('Sample imported.');
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  };

  const handleNormalize = async () => {
    if (!snd.sampleData) { setStatus('No sample loaded.'); return; }
    setStatus('Normalizing...');
    try {
      const resp = await fetch(snd.sampleData);
      const arrayBuf = await resp.arrayBuffer();
      const ctx = getAudioCtx();
      const buffer = await ctx.decodeAudioData(arrayBuf);
      // Scan and scale in slices so long samples don't block the page.
      const SLICE = 1 << 16;
      const yieldToBrowser = () => new Promise(r => setTimeout(r, 0));
      let peak = 0;
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const data = buffer.getChannelData(ch);
        for (let start = 0; start < data.length; start += SLICE) {
          const end = Math.min(data.length, start + SLICE);
          for (let i = start; i < end; i++) peak = Math.max(peak, Math.abs(data[i]));
          await yieldToBrowser();
        }
      }
      let newSampleData = snd.sampleData;
      if (peak > 0) {
        const gain = 1.0 / peak;
        for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
          const data = buffer.getChannelData(ch);
          for (let start = 0; start < data.length; start += SLICE) {
            const end = Math.min(data.length, start + SLICE);
            for (let i = start; i < end; i++) data[i] *= gain;
            await yieldToBrowser();
          }
        }
      }
      const wavBuf = encodeWAV(buffer);
      newSampleData = URL.createObjectURL(new Blob([wavBuf], { type: 'audio/wav' }));
      _sampleBufferCache.clear();
      const updated = state.sounds.map(s => s.id === snd.id ? { ...s, sampleData: newSampleData, volume: 1.0 } : s);
      commit('SOUND_UPDATE', updated);
      setStatus('Normalized');
    } catch (e) {
      console.error('Normalize failed', e);
      setStatus('Normalize failed');
    }
  };

  const toggleLoop = () => {
    const updated = state.sounds.map(s => s.id === snd.id ? { ...s, loop: !s.loop } : s);
    commit('SOUND_UPDATE', updated);
  };

  return html`
    <div class="sound-row" style="display:flex;gap:8px;padding:8px;border:1px solid var(--border);border-radius:4px;margin-bottom:6px;flex-wrap:wrap;">
      <div style="display:flex;flex-direction:column;gap:4px;min-width:120px;">
        <input type="text" value=${snd.name} onInput=${e => updateProp('name', e.target.value)} style="width:110px;" />
        <select value=${snd.wave} onChange=${handleWaveChange}>
          ${['sine','square','sawtooth','triangle','sampler'].map(w => html`<option value=${w}>${w}</option>`)}
        </select>
        <button class="small-btn" style=${isSampler ? '' : 'display:none'} onClick=${handleImportSample}>Import WAV/MP3</button>
        <div style="display:flex;gap:4px;">
          <button class="small-btn ${snd.loop ? 'accent' : ''}" style=${isSampler ? '' : 'display:none'} onClick=${toggleLoop}>Loop</button>
          <button class="small-btn" style=${isSampler ? '' : 'display:none'} onClick=${handleNormalize}>Normalize</button>
        </div>
      </div>
      <div class="sound-params" style="display:flex;flex-direction:column;gap:2px;flex:1;min-width:200px;">
        <label style="display:flex;align-items:center;gap:4px;font-size:11px;">Frq <input type="range" min="20" max="2000" value=${snd.freq} onInput=${e => { updateProp('freq', parseFloat(e.target.value)); }} /><input type="number" value=${snd.freq} style="width:50px;" onInput=${e => updateProp('freq', parseFloat(e.target.value))} /></label>
        <label style="display:flex;align-items:center;gap:4px;font-size:11px;">End <input type="range" min="20" max="2000" value=${snd.freqEnd} onInput=${e => updateProp('freqEnd', parseFloat(e.target.value))} /><input type="number" value=${snd.freqEnd} style="width:50px;" onInput=${e => updateProp('freqEnd', parseFloat(e.target.value))} /></label>
        <label style="display:flex;align-items:center;gap:4px;font-size:11px;">Atk <input type="range" min="0" max="1" step="0.01" value=${snd.attack} onInput=${e => updateProp('attack', parseFloat(e.target.value))} /><input type="number" step="0.01" value=${snd.attack} style="width:50px;" onInput=${e => updateProp('attack', parseFloat(e.target.value))} /></label>
        <label style="display:flex;align-items:center;gap:4px;font-size:11px;">Dec <input type="range" min="0" max="1" step="0.01" value=${snd.decay} onInput=${e => updateProp('decay', parseFloat(e.target.value))} /><input type="number" step="0.01" value=${snd.decay} style="width:50px;" onInput=${e => updateProp('decay', parseFloat(e.target.value))} /></label>
        <label style="display:flex;align-items:center;gap:4px;font-size:11px;">Sus <input type="range" min="0" max="1" step="0.01" value=${snd.sustain} onInput=${e => updateProp('sustain', parseFloat(e.target.value))} /><input type="number" step="0.01" value=${snd.sustain} style="width:50px;" onInput=${e => updateProp('sustain', parseFloat(e.target.value))} /></label>
        <label style="display:flex;align-items:center;gap:4px;font-size:11px;">Rel <input type="range" min="0" max="1" step="0.01" value=${snd.release} onInput=${e => updateProp('release', parseFloat(e.target.value))} /><input type="number" step="0.01" value=${snd.release} style="width:50px;" onInput=${e => updateProp('release', parseFloat(e.target.value))} /></label>
        <label style="display:flex;align-items:center;gap:4px;font-size:11px;">Dur <input type="range" min="0.05" max="3" step="0.05" value=${snd.duration} onInput=${e => updateProp('duration', parseFloat(e.target.value))} /><input type="number" step="0.01" value=${snd.duration} style="width:50px;" onInput=${e => updateProp('duration', parseFloat(e.target.value))} /></label>
        <label style="display:flex;align-items:center;gap:4px;font-size:11px;">Vol <input type="range" min="0" max="1" step="0.01" value=${snd.volume} onInput=${e => updateProp('volume', parseFloat(e.target.value))} /><input type="number" step="0.01" value=${snd.volume} style="width:50px;" onInput=${e => updateProp('volume', parseFloat(e.target.value))} /></label>
      </div>
      <div style="display:flex;flex-direction:column;gap:4px;align-items:center;">
        <select value=${snd.assignedTo} onChange=${e => updateProp('assignedTo', e.target.value)} title="Assign to action">
          <option value="">(unassigned)</option>
          ${ACTION_TYPES.map(a => html`<option value=${a}>${a}</option>`)}
        </select>
        <button class="small-btn" onClick=${() => playSound(snd)} title="Preview">\u25B6</button>
        <button class="small-btn danger" onClick=${() => onDelete(snd.id)} title="Delete">\u2715</button>
      </div>
    </div>
  `;
}

// R40.3: Legacy wrapper for backward compatibility
export function initSoundPanel() {
  // No-op: SoundPanel is now rendered by Preact in shell.js
}
