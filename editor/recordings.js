import { html, useEffect, useState } from '../utils/vdom.js';
import { state, commit, nextId } from './state.js';
import { events } from '../utils/events.js';
import { askConfirm, askText } from '../utils/dialogs.js';

export function RecordingsPanel() {
  const [, setVersion] = useState(0);
  const [importMessage, setImportMessage] = useState('');

  useEffect(() => {
    const unsubscribe = events.on('map-changed', () => setVersion(version => version + 1));
    return unsubscribe;
  }, []);

  const recordings = state.project.recordings || [];

  const renameRecording = async recording => {
    const name = await askText('Rename recording:', recording.name);
    if (name === null) return;
    const cleanName = name.trim();
    if (!cleanName) return;
    commit('RECORDING_UPDATE', {
      id: recording.id,
      changes: { name: cleanName, updatedAt: new Date().toISOString() }
    });
    events.emit('map-changed');
  };

  const deleteRecording = async recording => {
    if (!(await askConfirm(`Delete "${recording.name}"?`, { okLabel: 'Delete', danger: true }))) return;
    commit('RECORDING_DELETE', recording.id);
    events.emit('map-changed');
  };

  const importRecording = async event => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    try {
      const parsed = JSON.parse(await file.text());
      const recordingData = Array.isArray(parsed)
        ? { events: parsed }
        : (parsed?.recording || parsed);
      if (!Array.isArray(recordingData?.events) || !recordingData.events.length) {
        throw new Error('The file does not contain a recording.');
      }

      const name = String(recordingData.name || file.name.replace(/\.json$/i, '')).trim() || 'Imported Recording';
      const hasLevel = state.project.levels.some(level => level.id === recordingData.levelId);
      const now = new Date().toISOString();
      const durationNumber = Number(recordingData.durationMs);
      commit('RECORDING_ADD', {
        id: nextId(),
        name,
        levelId: hasLevel ? recordingData.levelId : state.project.activeLevelId,
        startInOverworld: recordingData.startInOverworld === true,
        durationMs: Number.isFinite(durationNumber) && durationNumber >= 0
          ? durationNumber
          : undefined,
        events: recordingData.events,
        frames: Array.isArray(recordingData.frames) ? recordingData.frames : [],
        createdAt: now,
        updatedAt: now
      });
      events.emit('map-changed');
      setImportMessage(`Loaded “${name}”.`);
    } catch (error) {
      setImportMessage(error?.message || 'Could not load that recording file.');
    }
  };

  return html`
    <div class="tab-container">
      <div class="tab-header" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <h2>Recordings</h2>
        <div style="display:flex;align-items:center;gap:8px;">
          <input type="file" accept=".json,application/json" onChange=${importRecording} style="display:none;" id="recording-file-input" />
          <button class="small-btn" onClick=${() => document.getElementById('recording-file-input')?.click()}>Import Recording</button>
        </div>
      </div>
      ${importMessage && html`<p role="status" style="font-size:11px;color:var(--text-dim);">${importMessage}</p>`}
      ${recordings.length === 0
        ? html`<p style="font-size:12px;color:var(--text-dim);">No recordings yet. Record a preview from the Preview button.</p>`
        : html`
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${recordings.map(recording => {
              const level = state.project.levels.find(entry => entry.id === recording.levelId);
              const count = recording.events?.length || 0;
              return html`
                <div style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--surface2);border:1px solid var(--border);border-radius:6px;">
                  <div style="flex:1;min-width:0;">
                    <div style="font-size:13px;font-weight:600;overflow-wrap:anywhere;">${recording.name}</div>
                    <div style="font-size:10px;color:var(--text-dim);margin-top:4px;">
                      ${recording.startInOverworld ? 'Overworld' : (level?.name || 'Unassigned level')} · ${count} input changes
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;flex-shrink:0;">
                    <button class="small-btn" onClick=${() => renameRecording(recording)}>Rename</button>
                    <button class="small-btn danger" onClick=${() => deleteRecording(recording)}>Delete</button>
                  </div>
                </div>
              `;
            })}
          </div>
        `}
    </div>
  `;
}
