/** Phase 51: declarative scene schema, pure compiler and deterministic interval scheduler. */
export const DIRECTOR_ACTIONS = [
  "state",
  "movement",
  "speak",
  "pause",
  "freeze",
  "unfreeze",
  "fx",
  "sound",
  "music",
];
/** @type {Record<string, number[]>} */
export const DIRECTOR_DIRECTIONS = {
  right: [1, 0],
  left: [-1, 0],
  up: [0, -1],
  down: [0, 1],
  "up-right": [Math.SQRT1_2, -Math.SQRT1_2],
  "up-left": [-Math.SQRT1_2, -Math.SQRT1_2],
  "down-right": [Math.SQRT1_2, Math.SQRT1_2],
  "down-left": [-Math.SQRT1_2, Math.SQRT1_2],
};
export function directorActorStates(/** @type {any} */ actor, animations = /** @type {Record<string, any>} */ ({})) {
  if (!actor) return {};
  const explicit = actor.props?.animationPrefix;
  if (explicit && Object.hasOwn(animations, explicit))
    return animations[explicit];
  if (Object.hasOwn(animations, actor.subtype))
    return animations[actor.subtype];
  const tile = actor.baseTileId || actor.tileId;
  for (const config of Object.values(animations))
    if (
      Object.values(config).some(
        (frames) =>
          Array.isArray(frames) &&
          frames.some((f) => (typeof f === "object" ? f.id : f) === tile),
      )
    )
      return config;
  return { idle: [tile] };
}
export function directorDuration(/** @type {any} */ d) {
  return d.type === "movement"
    ? d.distance === 0
      ? 0
      : d.distance / d.speed
    : ["state", "speak", "pause", "fx"].includes(d.type)
      ? d.duration
      : 0;
}
export function validateDirector(/** @type {any} */ scene) {
  if (
    !scene ||
    scene.version !== 1 ||
    !Array.isArray(scene.directions) ||
    scene.directions.length > 2000
  )
    throw new Error("Expected Director version 1 (maximum 2000 directions).");
  if (typeof scene.enabled !== "boolean")
    throw new Error("Director enabled must be boolean.");
  if (scene.nextLevelId != null && typeof scene.nextLevelId !== "string")
    throw new Error("Invalid Director completion level.");
  const ids = new Set();
  const number = (/** @type {any} */ v, /** @type {any} */ label, max = 86400) => {
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max)
      throw new Error(label + " must be finite and between 0 and " + max + ".");
  };
  for (const d of scene.directions) {
    if (
      !d ||
      typeof d.id !== "string" ||
      !d.id ||
      ids.has(d.id) ||
      !DIRECTOR_ACTIONS.includes(d.type)
    )
      throw new Error("Invalid/duplicate direction ID or action.");
    ids.add(d.id);
    number(d.time, "Direction " + d.id + " time");
    if (["state", "movement", "speak"].includes(d.type) && !d.actorId)
      throw new Error("Direction " + d.id + " requires an actor.");
    if (d.actorId != null && typeof d.actorId !== "string")
      throw new Error("Invalid actor ID.");
    if (["state", "speak", "pause", "fx"].includes(d.type))
      number(d.duration, "Direction " + d.id + " duration");
    if (d.type === "state" && (typeof d.state !== "string" || !d.state))
      throw new Error("Select an actor state.");
    if (d.type === "movement") {
      number(d.distance, "Movement distance", 100000);
      number(d.speed, "Movement speed", 10000);
      if (d.distance > 0 && d.speed === 0)
        throw new Error("Nonzero movement requires positive speed.");
      if (!Object.hasOwn(DIRECTOR_DIRECTIONS, d.direction))
        throw new Error("Invalid movement direction.");
    }
    if (d.type === "speak") {
      if (
        typeof d.text !== "string" ||
        d.text.length > 16000 ||
        typeof d.fontId !== "string" ||
        typeof d.styleId !== "string"
      )
        throw new Error("Invalid Speak text/font/style.");
      for (const k of ["width", "height"]) {
        number(d[k], k, 4096);
        if (d[k] < 32) throw new Error("Speak size must be at least 32 px.");
      }
      number(d.fontSize, "Font size", 256);
      if (d.fontSize < 1) throw new Error("Font size must be positive.");
      if (!["bottom", "top", "center", "actor"].includes(d.position))
        throw new Error("Invalid dialogue position.");
      for (const k of ["offsetX", "offsetY"])
        if (!Number.isFinite(d[k]) || Math.abs(d[k]) > 100000)
          throw new Error("Invalid dialogue offset.");
    }
    if (d.type === "fx") {
      if (typeof d.fxId !== "string" || !d.fxId)
        throw new Error("Select an effect.");
      for (const k of ["x", "y"])
        if (!Number.isFinite(d[k]) || Math.abs(d[k]) > 100000)
          throw new Error("Invalid effect position.");
    }
    if (
      ["sound", "music"].includes(d.type) &&
      (typeof d.assetId !== "string" || !d.assetId)
    )
      throw new Error("Select an audio asset.");
    if (directorDuration(d) > 86400)
      throw new Error("A direction cannot exceed 24 hours.");
  }
  if (JSON.stringify(scene).length > 2 * 1024 * 1024)
    throw new Error("Director script exceeds 2 MiB.");
  return scene;
}
export function compileDirector(/** @type {any} */ scene) {
  validateDirector(scene);
  let offset = 0,
    lastPause = -1;
  const entries = scene.directions
    .map((/** @type {any} */ d, /** @type {any} */ index) => {
      if (d.time < lastPause)
        throw new Error(
          "Direction " +
            d.id +
            " precedes an earlier Pause. Reorder the list or adjust its time.",
        );
      const start = d.time + offset,
        duration = directorDuration(d);
      if (d.type === "pause") {
        offset += duration;
        lastPause = d.time;
      }
      return { ...d, index, start, end: start + duration };
    })
    .sort((/** @type {any} */ a, /** @type {any} */ b) => a.start - b.start || a.index - b.index);
  const channels = new Map();
  for (const e of entries)
    if (["movement", "state", "speak"].includes(e.type) && e.end > e.start) {
      const key = e.actorId + ":" + e.type,
        prev = channels.get(key);
      if (prev && prev.end > e.start + 1e-9)
        throw new Error(
          "Conflicting " +
            e.type +
            " directions " +
            prev.id +
            " and " +
            e.id +
            " for actor " +
            e.actorId +
            ".",
        );
      channels.set(key, e);
    }
  for (const [type, limit] of [
    ["speak", 16],
    ["fx", 128],
  ]) {
    const boundaries = entries
      .filter((/** @type {any} */ e) => e.type === type && e.end > e.start)
      .flatMap((/** @type {any} */ e) => [
        { time: e.start, delta: 1, id: e.id },
        { time: e.end, delta: -1, id: e.id },
      ])
      .sort((/** @type {any} */ a, /** @type {any} */ b) => a.time - b.time || a.delta - b.delta);
    let active = 0;
    for (const event of boundaries)
      if ((active += event.delta) > limit)
        throw new Error(
          "Direction " +
            event.id +
            ": too many simultaneous " +
            type +
            " directions (max " +
            limit +
            ").",
        );
  }
  return { entries, duration: Math.max(0, ...entries.map((/** @type {any} */ e) => e.end)) };
}
export function directorDependencies(/** @type {any} */ scene) {
  /** @type {Record<string, any[]>} */
  const deps = {
    actors: [],
    interfaces: [],
    fonts: [],
    fx: [],
    sounds: [],
    music: [],
    levels: scene.nextLevelId ? [scene.nextLevelId] : [],
  };
  for (const d of scene.directions) {
    if (d.actorId) deps.actors.push(d.actorId);
    if (d.type === "speak") {
      deps.interfaces.push(d.styleId);
      deps.fonts.push(d.fontId);
    }
    if (d.type === "fx") deps.fx.push(d.fxId);
    if (d.type === "sound") deps.sounds.push(d.assetId);
    if (d.type === "music") deps.music.push(d.assetId);
  }
  return Object.fromEntries(
    Object.entries(deps).map(([k, v]) => [k, [...new Set(v)]]),
  );
}
/** Adapter owns all side effects; clock and event ordering are environment-independent. */
export class DirectorPlayer {
  constructor(/** @type {any} */ scene, adapter = /** @type {any} */ ({})) {
    this.scene = scene;
    this.adapter = adapter;
    this.schedule = compileDirector(scene);
    this.time = 0;
    this.index = 0;
    this.active = new Map();
    this.done = false;
  }
  update(/** @type {any} */ dt) {
    if (this.done) return;
    if (!Number.isFinite(dt) || dt < 0)
      throw new Error("Invalid Director delta.");
    const target = Math.min(this.schedule.duration, this.time + dt);
    try {
      while (
        this.index < this.schedule.entries.length &&
        this.schedule.entries[this.index].start <= target + 1e-9
      ) {
        const e = this.schedule.entries[this.index++];
        this.advance(e.start);
        const handle = /** @type {any} */ (this.adapter).start?.(e);
        if (e.end > e.start) this.active.set(e.id, { e, handle });
        else /** @type {any} */ (this.adapter).end?.(e, handle);
      }
      this.advance(target);
      if (
        this.index === this.schedule.entries.length &&
        !this.active.size &&
        target >= this.schedule.duration - 1e-9
      ) {
        this.done = true;
        /** @type {any} */ (this.adapter).cleanup?.("complete");
        /** @type {any} */ (this.adapter).complete?.();
      }
    } catch (error) {
      this.stop("error");
      throw error;
    }
  }
  advance(/** @type {any} */ time) {
    this.time = time;
    for (const [id, { e, handle }] of this.active) {
      const elapsed =
        (time >= e.end - 1e-9 ? e.end : Math.min(time, e.end)) - e.start;
      /** @type {any} */ (this.adapter).sample?.(
        e,
        handle,
        Math.max(0, elapsed),
        Math.min(1, elapsed / (e.end - e.start)),
      );
      if (time >= e.end - 1e-9) {
        /** @type {any} */ (this.adapter).end?.(e, handle);
        this.active.delete(id);
      }
    }
  }
  stop(reason = "stop") {
    if (this.done) return;
    this.done = true;
    for (const { e, handle } of this.active.values())
      /** @type {any} */ (this.adapter).end?.(e, handle);
    this.active.clear();
    /** @type {any} */ (this.adapter).cleanup?.(reason);
  }
}

/** Remap only typed references; identical sound/music IDs stay in separate namespaces. */
export function remapDirectorScript(/** @type {any} */ scene, mapping = /** @type {Record<string, any>} */ ({})) {
  validateDirector(scene);
  const next = JSON.parse(JSON.stringify(scene));
  const ref = (/** @type {any} */ kind, /** @type {any} */ id) =>
    Object.hasOwn(mapping, kind + ":" + id) ? mapping[kind + ":" + id] : id;
  for (const d of next.directions) {
    if (d.actorId) d.actorId = ref("actors", d.actorId);
    if (d.type === "speak") {
      d.styleId = ref("interfaces", d.styleId);
      d.fontId = ref("fonts", d.fontId);
    }
    if (d.type === "fx") d.fxId = ref("fx", d.fxId);
    if (d.type === "sound") d.assetId = ref("sounds", d.assetId);
    if (d.type === "music") d.assetId = ref("music", d.assetId);
  }
  if (next.nextLevelId) next.nextLevelId = ref("levels", next.nextLevelId);
  delete next.dependencies;
  compileDirector(next);
  return next;
}
