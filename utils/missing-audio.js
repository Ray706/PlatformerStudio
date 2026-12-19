// PR35.4 / F-41: missing-sound detection. Pure helpers plus a fetch probe; no DOM and no state import.
// A sound is missing when a level assigns an id that is not in the library ('unknown'), when a
// sampler sound has no sample data ('no-file'), or when its sample file does not load ('load-failed').
// Synthesized sounds have no file and are never reported. Unused sounds are not reported.
import { ENTITY_SOUND_PROP_KEYS, entitySoundSlots } from './entity-sound-slots.js';

const UNNAMED = 'Unnamed sound';
const probes = new Map(); // sample path -> Promise<boolean>; failures are dropped so a retry can succeed

// Names survive save and load in state.project.soundNames, keyed by sound id.
export function mergeSoundNames(/** @type {any} */ existing, /** @type {any} */ sounds) {
  /** @type {Record<string, string>} */
  const names = {};
  if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
    for (const [id, name] of Object.entries(existing)) {
      if (typeof name === 'string' && name) names[id] = name;
    }
  }
  for (const snd of Array.isArray(sounds) ? sounds : []) {
    if (snd && snd.id != null && typeof snd.name === 'string' && snd.name) names[String(snd.id)] = snd.name;
  }
  return names;
}

export function soundDisplayName(/** @type {any} */ id, /** @type {any} */ sounds, /** @type {any} */ soundNames) {
  const snd = (Array.isArray(sounds) ? sounds : []).find(s => s && String(s.id) === String(id));
  return snd?.name || soundNames?.[id] || UNNAMED;
}

function slotLabel(/** @type {any} */ entity, /** @type {any} */ key) {
  const slot = entitySoundSlots(entity).find(s => (typeof s === 'string' ? s : s.key) === key);
  if (slot && typeof slot === 'object' && slot.label) return slot.label;
  if (key === 'soundId') return 'Sound';
  if (key === 'respawnSoundId') return 'Respawn Sound';
  return key;
}

// Every place a level assigns a sound id. Matches the exporter's scan.
export function collectSoundUses(/** @type {any} */ levels) {
  const uses = [];
  for (const level of Array.isArray(levels) ? levels : []) {
    const where = level?.name || 'Untitled level';
    for (const entity of level?.entities || []) {
      const kind = [entity?.type, entity?.subtype].filter(Boolean).join(' ') || 'entity';
      for (const key of ENTITY_SOUND_PROP_KEYS) {
        const id = entity?.props?.[key];
        if (id) uses.push({ soundId: String(id), label: `${where}: ${kind}, ${slotLabel(entity, key)}` });
      }
    }
    for (const node of level?.narrativeNodes || []) {
      const id = node?.soundId || node?.props?.soundId;
      if (id) uses.push({ soundId: String(id), label: `${where}: narrative node${node.name ? ` "${node.name}"` : ''}` });
    }
  }
  return uses;
}

// True when the sample file answers. Successes are kept for the session; failures are probed again.
export function sampleFileLoads(/** @type {any} */ path) {
  if (!probes.has(path)) {
    const probe = fetch(path, { cache: 'no-store' })
      .then(async res => { try { await res.body?.cancel(); } catch { /* body already consumed */ } return res.ok; })
      .catch(() => false)
      .then(ok => { if (!ok) probes.delete(path); return ok; });
    probes.set(path, probe);
  }
  return probes.get(path);
}

async function audioProblem(/** @type {any} */ snd) {
  if (!snd.sampleData) return snd.wave === 'sampler' ? 'no-file' : null;
  if (typeof snd.sampleData !== 'string') return null;
  return (await sampleFileLoads(snd.sampleData)) ? null : 'load-failed';
}

export function missingSoundKey(/** @type {any} */ entry) {
  return `${entry.id}|${entry.reason}`;
}

/** Returns { id, name, reason, path, uses[] } for each missing, used sound. */
export async function findMissingSounds(/** @type {any} */ { levels, sounds, soundNames }) {
  const usesById = new Map();
  for (const use of collectSoundUses(levels)) {
    if (!usesById.has(use.soundId)) usesById.set(use.soundId, []);
    usesById.get(use.soundId).push(use.label);
  }
  const library = Array.isArray(sounds) ? sounds.filter(s => s && s.id != null) : [];
  const known = new Set(library.map(s => String(s.id)));
  const missing = [];
  for (const snd of library) {
    const id = String(snd.id);
    const used = usesById.get(id);
    if (!used) continue;
    const reason = await audioProblem(snd);
    if (reason) {
      missing.push({ id, name: snd.name || UNNAMED, reason, path: typeof snd.sampleData === 'string' ? snd.sampleData : '', uses: [...new Set(used)] });
    }
  }
  for (const [id, labels] of usesById) {
    if (known.has(id)) continue;
    missing.push({ id, name: soundDisplayName(id, sounds, soundNames), reason: 'unknown', path: '', uses: [...new Set(labels)] });
  }
  return missing;
}

/** @type {Record<string, (name: any, path?: any) => string>} */
const REASON_TEXT = {
  'unknown': (/** @type {any} */ name) => `"${name}" is assigned but is not in the sound library.`,
  'no-file': (/** @type {any} */ name) => `"${name}" is a sampler sound with no sample file.`,
  'load-failed': (/** @type {any} */ name, /** @type {any} */ path) => `"${name}" has a sample file that did not load (${path}).`
};

export function missingSoundLines(/** @type {any} */ entries) {
  return entries.map((/** @type {any} */ m) => `${REASON_TEXT[m.reason](m.name, m.path)} Used in: ${m.uses.join('; ')}.`);
}
