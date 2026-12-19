import { state, nextId, commit, blobToDataUrl } from './state.js';
import { events } from '../utils/events.js';
import { askConfirm, askText, showAlert } from '../utils/dialogs.js';
import { html, render, useState, useEffect } from '../utils/vdom.js';
import { PianoRoll } from './piano-roll.js';
import { importWithRetry } from '../utils/module-loader.js';

const SYNTH_TYPES = ['Synth', 'AMSynth', 'FMSynth', 'DuoSynth', 'MembraneSynth', 'MetalSynth', 'PluckSynth', 'NoiseSynth'];
const ENVELOPE_PRESETS = {
  piano: { attack: 0.005, decay: 0.3, sustain: 0.4, release: 0.5 },
  strings: { attack: 0.3, decay: 0.1, sustain: 0.9, release: 0.8 },
  bass: { attack: 0.01, decay: 0.2, sustain: 0.6, release: 0.3 },
  lead: { attack: 0.01, decay: 0.1, sustain: 0.7, release: 0.2 },
  pad: { attack: 0.5, decay: 0.3, sustain: 0.8, release: 1.0 },
  perc: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.1 },
};

let toneModule = null;
let midiModule = null;
let activeParts = [];
let transport = null;
let previewAudio = null;
let previewAudioUrls = [];
let previewBufferSource = null;
let previewGain = null;
let previewAudioContext = null;
let oggDecoderModule = null;
let previewGeneration = 0;

function isAudioMusic(entry) {
  return entry?.type === 'audio' || entry?.kind === 'audio' || !!entry?.mimeType;
}

function musicMimeType(file) {
  if (file.type === 'audio/mpeg' || file.type === 'audio/ogg') return file.type;
  return file.name.toLowerCase().endsWith('.ogg') ? 'audio/ogg' : 'audio/mpeg';
}

function musicExtension(entry) {
  const mime = entry?.mimeType || '';
  if (mime === 'audio/ogg') return 'OGG';
  if (mime === 'audio/mpeg') return 'MP3';
  return 'Audio';
}

function musicLicenseLabel(entry) {
  return entry?.license?.label || (entry?.prepackaged ? 'License information included' : '');
}

function getAudioPreviewUrl(entry) {
  const data = entry?.data ?? entry?.assetPath;
  if (!data) return null;
  if (typeof data === 'string') {
    // Data/blob URLs are already absolute. Keep them untouched.
    if (/^(?:data|blob):/i.test(data)) return data;
    // Resolve bundled filenames against the page URL so tracks continue to
    // work when the editor is opened from a nested route.
    try {
      return new URL(data, document.baseURI).href;
    } catch {
      return data;
    }
  }
  const blob = data instanceof Blob
    ? data
    : new Blob([new Uint8Array(data)], { type: entry.mimeType || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}

function getAudioMimeType(entry, url = '') {
  if (entry?.mimeType) return entry.mimeType;
  const dataMime = url.match(/^data:([^;,]+)/i)?.[1];
  if (dataMime) return dataMime;
  return /\.(?:ogg|oga)(?:[?#]|$)/i.test(url) ? 'audio/ogg' : 'audio/mpeg';
}

function revokeAudioPreviewUrl(url) {
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
}

function canPlayAudioType(audio, mimeType) {
  // Very old WebKit builds do not expose canPlayType. Let play() make the
  // final decision in that case instead of rejecting a usable source.
  if (typeof audio?.canPlayType !== 'function') return true;
  if (mimeType === 'audio/ogg') {
    return Boolean(
      audio.canPlayType('audio/ogg; codecs="vorbis"') ||
      audio.canPlayType('audio/ogg')
    );
  }
  return Boolean(audio.canPlayType(mimeType));
}

function musicFamilyKey(entry) {
  const filename = String(entry?.assetPath || entry?.name || '')
    .toLowerCase()
    .replace(/\.(?:ogg|oga|mp3)$/i, '');
  // The bundled catalog uses *_loop.ogg alongside the non-looping MP3
  // variant. Treat those as the same track for browser fallbacks.
  return filename.replace(/(?:[_ -]?loop)$/i, '');
}

function findCompatiblePreviewEntry(entry, entries) {
  const url = getAudioPreviewUrl(entry);
  if (!url) return { error: 'missing' };
  const mimeType = getAudioMimeType(entry, url);
  const probe = document.createElement('audio');
  if (canPlayAudioType(probe, mimeType)) return { entry, url };

  // Safari versions without Ogg/Vorbis support can still preview the MP3
  // counterpart when the bundled catalog provides one. Imported files do
  // not have a safe alternate source, so they remain unsupported with a
  // clear status message rather than silently failing.
  const family = musicFamilyKey(entry);
  let fallback = null;
  let fallbackUrl = null;
  for (const candidate of entries || []) {
    if (!candidate || candidate === entry || !isAudioMusic(candidate)) continue;
    if (musicFamilyKey(candidate) !== family) continue;
    const candidateUrl = getAudioPreviewUrl(candidate);
    if (!candidateUrl) continue;
    if (canPlayAudioType(probe, getAudioMimeType(candidate, candidateUrl))) {
      fallback = candidate;
      fallbackUrl = candidateUrl;
      break;
    }
    revokeAudioPreviewUrl(candidateUrl);
  }
  if (!fallback) {
    revokeAudioPreviewUrl(url);
    return { error: 'unsupported' };
  }
  revokeAudioPreviewUrl(url);
  return {
    entry: fallback,
    url: fallbackUrl,
    usedFallback: true
  };
}

function getAudioPreviewFallbacks(entry, entries, primaryUrl) {
  const primaryMimeType = getAudioMimeType(entry, primaryUrl);
  if (primaryMimeType !== 'audio/ogg') return [];

  const family = musicFamilyKey(entry);
  const probe = document.createElement('audio');
  const seen = new Set([primaryUrl]);
  const fallbacks = [];
  for (const candidate of entries || []) {
    if (!candidate || candidate === entry || !isAudioMusic(candidate)) continue;
    if (musicFamilyKey(candidate) !== family) continue;
    const candidateUrl = getAudioPreviewUrl(candidate);
    if (!candidateUrl || seen.has(candidateUrl)) continue;
    seen.add(candidateUrl);

    const candidateMimeType = getAudioMimeType(candidate, candidateUrl);
    if (candidateMimeType === primaryMimeType || !canPlayAudioType(probe, candidateMimeType)) {
      revokeAudioPreviewUrl(candidateUrl);
      continue;
    }
    fallbacks.push({ entry: candidate, url: candidateUrl });
  }
  return fallbacks;
}

function createAudioPreview(sources) {
  const audio = document.createElement('audio');
  // Use a typed source element so WebKit does not have to infer the codec
  // from a response whose server MIME type may be generic. Setting `src`
  // directly is not enough here: HTMLMediaElement.type is not a source
  // selection hint in Safari.
  for (const { url, entry } of sources) {
    const source = document.createElement('source');
    source.src = url;
    source.type = getAudioMimeType(entry, url);
    audio.appendChild(source);
  }
  audio.preload = 'auto';
  audio.setAttribute('playsinline', '');
  audio.setAttribute('aria-hidden', 'true');
  audio.style.display = 'none';
  document.body.appendChild(audio);
  audio.load();
  return audio;
}

function isOggEntry(entry) {
  return getAudioMimeType(entry, entry?.assetPath || entry?.name || '') === 'audio/ogg';
}

function primePreviewAudioContext() {
  const AudioContextClass = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
  if (!AudioContextClass) return;
  if (!previewAudioContext) previewAudioContext = new AudioContextClass();
  // Resume synchronously from the library button's click task. Safari can
  // reject a later resume after the asynchronous WASM decode has completed.
  previewAudioContext.resume().catch(() => {});
}

async function getAudioBytes(entry, url) {
  const data = entry?.data;
  if (data instanceof Blob) return new Uint8Array(await data.arrayBuffer());
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (Array.isArray(data)) return new Uint8Array(data);

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Audio request failed (${response.status})`);
  return new Uint8Array(await response.arrayBuffer());
}

async function playOggWithDecoder(entry, url, generation) {
  if (!oggDecoderModule) {
    oggDecoderModule = importWithRetry('@wasm-audio-decoders/ogg-vorbis', { label: 'Ogg decoder' }).catch(err => { oggDecoderModule = null; throw err; });
  }
  const { OggVorbisDecoder } = await oggDecoderModule;
  const decoder = new OggVorbisDecoder();
  try {
    await decoder.ready;
    const decoded = await decoder.decodeFile(await getAudioBytes(entry, url));
    if (generation !== previewGeneration) return false;

    const AudioContextClass = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AudioContextClass) throw new Error('Web Audio is unavailable');
    if (!previewAudioContext) previewAudioContext = new AudioContextClass();
    await previewAudioContext.resume();

    const channelCount = decoded.channelData?.length || 0;
    const sampleCount = decoded.samplesDecoded || decoded.channelData?.[0]?.length || 0;
    if (!channelCount || !sampleCount) throw new Error('Ogg file contains no audio samples');

    const buffer = previewAudioContext.createBuffer(
      channelCount,
      sampleCount,
      decoded.sampleRate
    );
    for (let channel = 0; channel < channelCount; channel++) {
      const target = buffer.getChannelData(channel);
      target.set(decoded.channelData[channel].subarray(0, sampleCount));
    }

    const source = previewAudioContext.createBufferSource();
    const gain = previewAudioContext.createGain();
    source.buffer = buffer;
    source.loop = entry.loop !== false;
    gain.gain.value = Math.max(0, Math.min(1, Number(entry.volume ?? 1)));
    source.connect(gain);
    gain.connect(previewAudioContext.destination);
    source.start();
    previewBufferSource = source;
    previewGain = gain;
    events.emit('ui-set-status', `Previewing ${entry.name} with the Safari Ogg decoder`);
    return true;
  } finally {
    decoder.free();
  }
}

async function tryDecodedOggPreview(entry, generation) {
  const url = getAudioPreviewUrl(entry);
  if (!url) return false;
  try {
    return await playOggWithDecoder(entry, url, generation);
  } finally {
    // Imported Ogg data is represented by a temporary Blob URL. The decoded
    // Web Audio buffer no longer needs that URL after this promise resolves.
    revokeAudioPreviewUrl(url);
  }
}

export function MidiPanelApp() {
  const [midiFiles, setMidiFiles] = useState(state.midiFiles);
  const [activeMidiId, setActiveMidiId] = useState(state.activeMidiId);
  const [tempo, setTempo] = useState(120);
  const [playingAudioId, setPlayingAudioId] = useState(null);
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    const unsub = events.on('map-changed', () => {
      setMidiFiles([...state.midiFiles]);
      forceUpdate(n => n + 1);
    });
    return () => {
      unsub?.();
      stopAudioMusic();
      stopMidi();
    };
  }, []);

  const handleImport = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!midiModule) {
      try { 
        midiModule = await importWithRetry('@tonejs/midi', { label: 'MIDI parser' }); 
      } catch (err) { 
        events.emit('ui-set-status', 'Failed to load MIDI library');
        return; 
      }
    }
    
    state.isProcessingAssets = true;
    events.emit('ui-set-status', 'Parsing MIDI...');
    
    try {
      const buf = await file.arrayBuffer();
      const midi = new midiModule.Midi(buf);

      const midiEntry = {
        id: nextId(),
        name: file.name,
        type: 'midi',
        midi: midi,
        tracks: midi.tracks.map((t, i) => ({
          index: i,
          name: t.name || `Track ${i + 1}`,
          noteCount: t.notes.length,
          synth: 'Synth',
          preset: 'piano',
          volume: 0.7,
          pan: 0,
          muted: false,
          synthParams: { ...ENVELOPE_PRESETS.piano }
        }))
      };

      // R66.2: Route through commit for undo/redo
      const updatedMidiFiles = [...state.midiFiles, midiEntry];
      commit('MIDI_UPDATE', updatedMidiFiles);
      setMidiFiles(updatedMidiFiles);
      events.emit('map-changed');
    } catch (err) {
      console.error("MIDI import failed", err);
      events.emit('ui-set-status', `MIDI error: ${err.message}`);
    } finally {
      state.isProcessingAssets = false;
    }
    e.target.value = '';
  };

  const handleImportAudio = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    state.isProcessingAssets = true;
    events.emit('ui-set-status', 'Importing background music...');
    try {
      // Keep the bytes with the project instead of retaining a session-scoped
      // object URL. serializeMap() can then store them in IndexedDB or JSON.
      const dataUrl = await blobToDataUrl(file);
      const musicEntry = {
        id: nextId(),
        name: file.name,
        type: 'audio',
        mimeType: musicMimeType(file),
        data: dataUrl,
        loop: true,
        volume: 1,
        tracks: []
      };
      const updatedMusicFiles = [...state.midiFiles, musicEntry];
      commit('MIDI_UPDATE', updatedMusicFiles);
      setMidiFiles(updatedMusicFiles);
      events.emit('map-changed');
      events.emit('ui-set-status', `Imported ${file.name}`);
    } catch (err) {
      console.error('Background music import failed', err);
      events.emit('ui-set-status', `Audio error: ${err.message}`);
    } finally {
      state.isProcessingAssets = false;
      e.target.value = '';
    }
  };

  const removeMidi = async (id) => {
    if (!(await askConfirm('Remove this music file from the library?', { okLabel: 'Remove', danger: true }))) return;
    if (playingAudioId === id) {
      stopAudioMusic();
      setPlayingAudioId(null);
    }
    // R66.2: Route through commit for undo/redo
    const updated = state.midiFiles.filter(m => m.id !== id);
    commit('MIDI_UPDATE', updated);
    if (state.map.levelMusicId === id) commit('LEVEL_MUSIC_ASSIGN', null);
    if (activeMidiId === id) {
      setActiveMidiId(null);
      state.activeMidiId = null;
    }
    setMidiFiles(updated);
    events.emit('map-changed');
  };

  const editMidi = (id) => {
    const mf = state.midiFiles.find(m => m.id === id);
    if (!mf || isAudioMusic(mf)) return;
    state.activeMidiId = id;
    state.midiFile = mf.midi;
    state.midiTracks = mf.tracks;
    setActiveMidiId(id);
  };

  const assignToLevel = (id) => {
    commit('LEVEL_MUSIC_ASSIGN', (state.map.levelMusicId === id) ? null : id);
    forceUpdate(n => n + 1);
    events.emit('map-changed');
  };

  const activeMidi = state.midiFiles.find(m => m.id === activeMidiId && !isAudioMusic(m));
  const [selectedTrackIndex, setSelectedTrackIndex] = useState(0);
  const activeTrack = activeMidi?.tracks[selectedTrackIndex];

  return html`
    <div style="max-width:1000px; padding: 20px;">
      <h2 style="margin-bottom:8px;font-size:15px;">Music Studio</h2>
      <p style="color:#888;font-size:12px;margin-bottom:12px;">Manage project music. Import MIDI, Ogg, or MP3 files and assign one to the current level.</p>
      
      <div style="background:var(--surface2); padding:16px; border-radius:8px; border:1px solid var(--border); margin-bottom:20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <h3 style="font-size:13px;">Music Library</h3>
          <div style="display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
            <button class="small-btn accent" onClick=${() => document.getElementById('hidden-midi-input').click()}>📁 Import MIDI</button>
            <button class="small-btn" onClick=${() => document.getElementById('hidden-audio-input').click()}>🎵 Import Ogg/MP3</button>
          </div>
          <input type="file" id="hidden-midi-input" accept=".mid,.midi" style="display:none" onInput=${handleImport} />
          <input type="file" id="hidden-audio-input" accept=".ogg,.mp3,audio/ogg,audio/mpeg" style="display:none" onInput=${handleImportAudio} />
        </div>
        
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${midiFiles.length === 0 ? html`
            <div style="font-size:11px; color:var(--text-dim); text-align:center;">Library is empty. Import a MIDI, Ogg, or MP3 file.</div>
          ` : midiFiles.map(mf => html`
            <div style=${`display:flex; align-items:center; gap:10px; padding:8px; background:var(--surface3); border-radius:4px; border:1px solid ${state.map.levelMusicId === mf.id ? 'var(--accent)' : 'var(--border)'};`}>
              <div style="flex:1;">
                <div style="font-weight:600; font-size:12px;">${mf.name}</div>
                <div style="font-size:10px; color:var(--text-dim);">${isAudioMusic(mf) ? `${musicExtension(mf)} audio${mf.loop === false ? '' : ' • loops'}` : `${mf.tracks.length} tracks`}</div>
                ${mf.prepackaged && html`
                  <div style="font-size:10px; color:var(--accent); margin-top:3px;">
                    ${mf.pack} · ${musicLicenseLabel(mf)}
                  </div>
                  <details style="font-size:10px; color:var(--text-dim); margin-top:3px;">
                    <summary style="cursor:pointer;">License & credit</summary>
                    <div style="padding:5px 0 0 8px; line-height:1.45;">
                      <div>${mf.license?.summary}</div>
                      <div>${mf.license?.attribution}</div>
                      <a href=${mf.license?.sourcePath} target="_blank" rel="noopener" style="color:var(--accent);">View source license</a>
                    </div>
                  </details>
                `}
              </div>
              ${isAudioMusic(mf) ? html`
                <button class="small-btn" onClick=${async () => {
                  if (playingAudioId === mf.id) {
                    stopAudioMusic();
                    setPlayingAudioId(null);
                  } else {
                    try {
                      const started = await playAudioMusic(mf, midiFiles);
                      if (started) setPlayingAudioId(mf.id);
                    } catch {
                      setPlayingAudioId(null);
                    }
                  }
                }}>${playingAudioId === mf.id ? 'Stop' : '▶ Play'}</button>
              ` : html`
                <button class="small-btn" onClick=${() => editMidi(mf.id)}>Edit Synth</button>
              `}
              <button class="small-btn" onClick=${() => assignToLevel(mf.id)}>
                ${state.map.levelMusicId === mf.id ? '\u2713 Assigned' : 'Assign to Level'}
              </button>
              ${mf.prepackaged ? html`
                <span style="font-size:10px; color:var(--text-dim);" title="Bundled library asset">Built in</span>
              ` : html`
                <button class="small-btn danger" onClick=${() => removeMidi(mf.id)}>\u2715</button>
              `}
            </div>
          `)}
        </div>
      </div>

      ${activeMidi && html`
        <div style="background:var(--surface2); padding:16px; border-radius:8px; border:1px solid var(--border);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <h3 style="font-size:13px;">Editing: ${activeMidi.name}</h3>
            <div style="display:flex; gap:8px;">
              <button class="small-btn" onClick=${() => playMidi(activeMidi, tempo)}>\u25B6 Play</button>
              <button class="small-btn" onClick=${stopMidi}>\u23F9 Stop</button>
              <input 
                type="number" 
                value=${tempo} 
                min="40" max="300" 
                style="width:55px; font-size:11px; background:var(--surface3); border:1px solid var(--border); color:var(--text); border-radius:4px; padding:2px 4px;"
                onInput=${e => setTempo(parseInt(e.target.value))}
              />
            </div>
          </div>
          <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:20px;">
            ${activeMidi.tracks.map((track, idx) => html`
              <${TrackRow} 
                track=${track} 
                isSelected=${selectedTrackIndex === idx}
                onSelect=${() => setSelectedTrackIndex(idx)}
                forceUpdate=${() => forceUpdate(n => n + 1)} 
              />
            `)}
          </div>

          ${activeTrack && html`
            <div style="margin-top:20px;">
              <h4 style="font-size:11px; color:var(--text-dim); text-transform:uppercase; margin-bottom:8px;">Piano Roll: ${activeTrack.name}</h4>
              <${PianoRoll} 
                track=${activeMidi.midi.tracks[activeTrack.index]} 
                midiFile=${activeMidi}
                onUpdate=${() => {
                  activeTrack.noteCount = activeMidi.midi.tracks[activeTrack.index].notes.length;
                  forceUpdate(n => n + 1);
                }}
              />
            </div>
          `}
        </div>
      `}
    </div>
  `;
}

async function playAudioMusic(entry, entries) {
  stopAudioMusic();
  const generation = previewGeneration;
  if (isOggEntry(entry)) primePreviewAudioContext();
  const preview = findCompatiblePreviewEntry(entry, entries);
  if (preview.error === 'unsupported') {
    if (isOggEntry(entry)) {
      try {
        if (await tryDecodedOggPreview(entry, generation)) return true;
      } catch (err) {
        console.warn('Ogg decoder preview failed:', err);
      }
    }
    events.emit('ui-set-status', `This browser cannot preview ${entry?.name || 'this track'} in its available format. Try an MP3 version.`);
    return false;
  }
  if (preview.error === 'missing') {
    events.emit('ui-set-status', `Could not play ${entry?.name || 'music'}: audio data is missing`);
    return false;
  }
  const { entry: playableEntry, url } = preview;
  const sources = [
    { entry: playableEntry, url },
    ...getAudioPreviewFallbacks(playableEntry, entries, url)
  ];
  previewAudioUrls = sources.map(source => source.url);
  previewAudio = createAudioPreview(sources);
  previewAudio.loop = playableEntry.loop !== false;
  previewAudio.volume = Math.max(0, Math.min(1, Number(playableEntry.volume ?? 1)));
  try {
    await previewAudio.play();
    if (preview.usedFallback) {
      events.emit('ui-set-status', `Previewing ${entry.name} with its MP3 compatibility source`);
    }
    return true;
  } catch (err) {
    if (isOggEntry(entry) && err?.name !== 'NotAllowedError') {
      try {
        stopAudioMusic();
        const decoderGeneration = previewGeneration;
        if (await tryDecodedOggPreview(entry, decoderGeneration)) return true;
      } catch (decoderError) {
        console.warn('Ogg decoder preview failed:', decoderError);
      }
    }
    events.emit('ui-set-status', `Could not play ${entry.name}: ${err.message}`);
    stopAudioMusic();
    throw err;
  }
}

function stopAudioMusic() {
  previewGeneration++;
  if (previewBufferSource) {
    try {
      previewBufferSource.stop();
      previewBufferSource.disconnect();
    } catch {}
    previewBufferSource = null;
  }
  if (previewGain) {
    try { previewGain.disconnect(); } catch {}
    previewGain = null;
  }
  if (previewAudio) {
    previewAudio.pause();
    // The preview uses a <source> element for Safari's MIME-aware source
    // selection. Remove it before releasing the URL so the detached media
    // element cannot retain the previous track.
    previewAudio.replaceChildren();
    previewAudio.remove();
    previewAudio.removeAttribute('src');
    previewAudio.load();
    previewAudio = null;
  }
  for (const url of previewAudioUrls) revokeAudioPreviewUrl(url);
  previewAudioUrls = [];
}

function TrackRow({ track, isSelected, onSelect, forceUpdate }) {
  const updatePreset = (preset) => {
    track.preset = preset;
    track.synthParams = { ...ENVELOPE_PRESETS[preset] };
    forceUpdate();
  };

  return html`
    <div 
      class="midi-track-row" 
      onClick=${onSelect}
      style=${`display:flex; align-items:center; gap:12px; padding:10px; background:var(--surface3); border-radius:6px; border:1px solid ${isSelected ? 'var(--accent)' : 'var(--border)'}; cursor:pointer;`}
    >
      <div style="display:flex;flex-direction:column;min-width:130px;">
        <span style="font-weight:600; font-size:12px; color:var(--text);">${track.name}</span>
        <span style="font-size:10px;color:var(--text-dim);">${track.noteCount} notes</span>
      </div>
      
      <label style="display:flex; align-items:center; gap:4px; font-size:11px;">
        <input type="checkbox" checked=${!track.muted} onInput=${e => { track.muted = !e.target.checked; forceUpdate(); }} />
        Active
      </label>

      <div style="display:flex; flex-wrap:wrap; gap:12px; align-items:center; flex:1;">
        <label style="display:flex; align-items:center; gap:4px; font-size:11px; color:var(--text-dim);">
          Synth:
          <select value=${track.synth} onChange=${e => { track.synth = e.target.value; forceUpdate(); }} style="font-size:11px;">
            ${SYNTH_TYPES.map(s => html`<option value=${s}>${s}</option>`)}
          </select>
        </label>
        
        <label style="display:flex; align-items:center; gap:4px; font-size:11px; color:var(--text-dim);">
          Preset:
          <select value=${track.preset} onChange=${e => updatePreset(e.target.value)} style="font-size:11px;">
            ${Object.keys(ENVELOPE_PRESETS).map(p => html`<option value=${p}>${p}</option>`)}
          </select>
        </label>

        <div style="display:flex; align-items:center; gap:6px;">
          <label style="font-size:11px; color:var(--text-dim);">Vol:</label>
          <input 
            type="range" min="0" max="1" step="0.05" value=${track.volume} 
            onInput=${e => { track.volume = parseFloat(e.target.value); forceUpdate(); }}
            style="width:60px;"
          />
          <span style="font-size:10px; width:24px;">${Math.round(track.volume * 100)}%</span>
        </div>

        <div style="display:flex; align-items:center; gap:6px;">
          <label style="font-size:11px; color:var(--text-dim);">Pan:</label>
          <input 
            type="range" min="-1" max="1" step="0.1" value=${track.pan} 
            onInput=${e => { track.pan = parseFloat(e.target.value); forceUpdate(); }}
            style="width:60px;"
          />
          <span style="font-size:10px; width:24px;">${track.pan.toFixed(1)}</span>
        </div>
      </div>
    </div>
  `;
}

async function playMidi(mf, bpm) {
  stopMidi();
  if (!toneModule) {
    try { toneModule = await importWithRetry('tone', { label: 'Tone.js' }); } catch (err) { await showAlert(err.message); return; }
  }
  const Tone = toneModule;
  await Tone.start();

  transport = Tone.getTransport();
  transport.stop();
  transport.cancel();
  transport.position = 0;
  transport.bpm.value = bpm || 120;

  activeParts = [];

  for (const trackDef of mf.tracks) {
    if (trackDef.muted) continue;
    const track = mf.midi.tracks[trackDef.index];
    if (!track || !track.notes.length) continue;

    let synth;
    try {
      const SynthClass = Tone[trackDef.synth] || Tone.PolySynth;
      const env = trackDef.synthParams;
      synth = new SynthClass({ envelope: env, volume: Tone.gainToDb(trackDef.volume) }).toDestination();
      if (trackDef.pan !== 0) {
        const panner = new Tone.Panner(trackDef.pan).toDestination();
        synth.disconnect();
        synth.connect(panner);
      }
    } catch (e) {
      synth = new Tone.PolySynth(Tone.Synth).toDestination();
    }

    const part = new Tone.Part((time, note) => {
      try {
        if (note.duration > 0) synth.triggerAttackRelease(note.name, note.duration, time, note.velocity);
      } catch (e) {}
    }, track.notes.map(n => ({ time: n.time, name: n.name, duration: n.duration, velocity: n.velocity })));

    part.start(0);
    activeParts.push({ part, synth });
  }

  transport.start();
}

function stopMidi() {
  if (toneModule) {
    toneModule.getTransport().stop();
    toneModule.getTransport().cancel();
  }
  for (const { part, synth } of activeParts) {
    try { part.stop(); part.dispose(); synth.dispose(); } catch (e) {}
  }
  activeParts = [];
}
