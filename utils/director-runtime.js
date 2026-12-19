/** HTML runtime adapter for declarative Director scenes. No editor dependencies. */
import {
  DirectorPlayer,
  DIRECTOR_DIRECTIONS,
  directorActorStates,
} from "./director.js";
import {
  sceneFonts,
  sceneInterfaces,
  loadSceneFont,
  getLoadedSceneFont,
  drawInterface,
  drawSceneText,
  sceneSpeechRect,
} from "./scene-assets.js";
export async function prepareDirectorFonts(/** @type {any} */ project, /** @type {any} */ title) {
  const ids = new Set(
    (project.levels || [])
      .filter((/** @type {any} */ l) => l.director?.enabled)
      .flatMap((/** @type {any} */ l) =>
        (l.director?.directions || [])
          .filter((/** @type {any} */ d) => d.type === "speak")
          .map((/** @type {any} */ d) => d.fontId),
      ),
  );
  if (title?.enabled) {
    const f = sceneFonts(project).find((f) => f.name === title.fontFamily);
    if (f) ids.add(f.id);
  }
  return Promise.all(
    sceneFonts(project)
      .filter((f) => ids.has(f.id))
      .map((f) =>
        loadSceneFont(f).catch((e) =>
          console.warn("Font " + f.name + ": " + e.message),
        ),
      ),
  );
}
export class SceneDirectorRuntime {
  constructor(/** @type {any} */ engine) {
    this.engine = engine;
    this.speech = new Map();
    this.loaded = new Map();
    this.release = /** @type {any[]} */ ([]);
    this.controls = new Map();
    this.ownedFx = new Set();
    this.soundControllers = new Set();
    this.previousMusic = engine.audio?.backgroundMusicId;
    this.musicOwned = false;
    this.completed = false;
    this.actors = new Map(
      [
        engine.player,
        ...engine.enemies,
        ...engine.items,
        ...engine.npcs,
        ...engine.obstacles,
        ...engine.decorations,
        ...engine.goalposts,
      ]
        .filter(Boolean)
        .map((a) => [a.id, a]),
    );
    const required = new Set(
      engine.map.director.directions
        .filter((/** @type {any} */ d) => d.type === "speak")
        .map((/** @type {any} */ d) => d.fontId),
    );
    const fonts = sceneFonts(engine.project).filter((f) => required.has(f.id));
    for (const font of fonts) {
      const loaded = getLoadedSceneFont(font);
      if (loaded) this.loaded.set(font.id, loaded);
      else
        loadSceneFont(font)
          .then((value) => this.loaded.set(font.id, value))
          .catch(() => {});
    }
    this.player = new DirectorPlayer(engine.map.director, {
      start: (/** @type {any} */ e) => this.start(e),
      sample: (/** @type {any} */ e, /** @type {any} */ h, /** @type {any} */ t, /** @type {any} */ p) => this.sample(e, h, t, p),
      end: (/** @type {any} */ e, /** @type {any} */ h) => this.end(e, h),
      cleanup: (/** @type {any} */ reason) => this.cleanup(reason),
      complete: () => {
        this.completed = true;
      },
    });
    this.stopButton = document.createElement("button");
    this.stopButton.textContent = "Stop scene";
    this.stopButton.style.cssText =
      "position:fixed;right:12px;top:12px;z-index:250;padding:10px 14px";
    this.stopButton.onclick = () => this.stop();
    document.body.appendChild(this.stopButton);
  }
  step(/** @type {any} */ dt) {
    for (const a of this.release.splice(0)) delete a._directorControlled;
    this.player.update(dt);
    for (const { e, handle } of this.player.active.values())
      if (handle?.actor && ["movement", "state"].includes(e.type))
        handle.actor._directorControlled = true;
    for (const actor of this.release) actor._directorControlled = true;
  }
  start(/** @type {any} */ e) {
    const engine = this.engine,
      actor = e.actorId ? this.actors.get(e.actorId) : null;
    if (e.actorId && !actor)
      throw new Error("Direction " + e.id + ": missing actor " + e.actorId);
    if (e.type === "freeze") {
      engine._directorInputFrozen = true;
      this.clearInput();
    }
    if (e.type === "unfreeze") {
      engine._directorInputFrozen = false;
      this.clearInput();
    }
    if (e.type === "sound") {
      const controller = new AbortController();
      this.soundControllers.add(controller);
      Promise.resolve(
        engine.audio?.play(e.assetId, { signal: controller.signal }),
      ).catch((error) => console.warn("Director audio:", error.message));
      // AudioManager.play resolves after scheduling, not after the sound ends.
      // Keep its abort signal until scene cleanup (at most 2,000 cues).
    }
    if (e.type === "music") {
      this.musicOwned = true;
      this.lastMusicId = e.assetId;
      engine.audio?.setBackgroundMusic(e.assetId);
    }
    if (e.type === "speak") {
      if (this.speech.size >= 16)
        throw new Error("At most 16 dialogue boxes may be active at once.");
      this.speech.set(e.id, { e, actor });
    }
    if (e.type === "fx") {
      const animation = engine.fxAnimations[e.fxId];
      if (!animation) throw new Error("Missing FX " + e.fxId);
      const effect = {
        ...animation,
        _directorOwned: true,
        animationId: e.fxId,
        elapsed: 0,
        lifetime: e.duration,
        loop: true,
        frames: animation.frames,
        x: (actor ? actor.x : 0) + e.x * engine.tileSize,
        y: (actor ? actor.y : 0) + e.y * engine.tileSize,
        sourceTileSize: animation.sourceTileSize || 16,
        mode: animation.mode || "overlay",
        anchor: animation.anchor || "center",
        fps: animation.fps || 10,
      };
      if (
        engine.reserveFxSlot
          ? !engine.reserveFxSlot()
          : engine.fxInstances.length >= 256
      )
        throw new Error("Direction " + e.id + ": FX instance limit reached.");
      engine.fxInstances.push(effect);
      this.ownedFx.add(effect);
      return { effect };
    }
    if (["movement", "state"].includes(e.type)) {
      actor._directorControlled = true;
      const control = this.controls.get(actor) || {
        count: 0,
        vx: actor.vx,
        vy: actor.vy,
        state: actor.state,
        tileId: actor.tileId,
        animTimer: actor.animTimer,
      };
      control.count++;
      this.controls.set(actor, control);
      /** @type {any} */
      const h = {
        actor,
        x: actor.x,
        y: actor.y,
        state: actor.state,
        animTimer: actor.animTimer,
        tileId: actor.tileId,
        vx: actor.vx,
        vy: actor.vy,
      };
      if (e.type === "state") {
        const frames = directorActorStates(actor, engine.entityAnimations)[
          e.state
        ];
        if (!Array.isArray(frames) || !frames.length)
          throw new Error(
            "Direction " + e.id + ": actor has no " + e.state + " state.",
          );
        h.frames = frames;
        actor.state = e.state;
        actor.animTimer = 0;
      }
      if (e.type === "movement" && DIRECTOR_DIRECTIONS[e.direction][0])
        actor.facing = actor.direction = Math.sign(
          DIRECTOR_DIRECTIONS[e.direction][0],
        );
      actor.vx = actor.vy = 0;
      return h;
    }
    return { actor };
  }
  sample(/** @type {any} */ e, /** @type {any} */ h, /** @type {any} */ t, /** @type {any} */ p) {
    if (e.type === "fx") h.effect.elapsed = t;
    if (e.type === "movement") {
      const [dx, dy] = DIRECTOR_DIRECTIONS[e.direction];
      h.actor.x = h.x + dx * e.distance * this.engine.tileSize * p;
      h.actor.y = h.y + dy * e.distance * this.engine.tileSize * p;
    }
    if (e.type === "state") {
      h.actor.state = e.state;
      h.actor.animTimer = t;
      const f =
        h.frames[
          Math.floor(t / (e.state === "run" ? 0.086 : 0.15)) % h.frames.length
        ];
      h.actor.tileId = typeof f === "object" ? f.id : f;
    }
  }
  end(/** @type {any} */ e, /** @type {any} */ h) {
    if (e.type === "speak") this.speech.delete(e.id);
    if (h?.effect) {
      this.engine.fxInstances = this.engine.fxInstances.filter(
        (/** @type {any} */ f) => f !== h.effect,
      );
      this.ownedFx.delete(h.effect);
    }
    if (h?.actor && ["state", "movement"].includes(e.type)) {
      if (e.type === "state") {
        h.actor.state = h.state;
        h.actor.animTimer = h.animTimer;
        h.actor.tileId = h.tileId;
      }
      const control = this.controls.get(h.actor);
      if (control && --control.count === 0) {
        h.actor.vx = control.vx;
        h.actor.vy = control.vy;
        this.controls.delete(h.actor);
      }
      // Keep the end-of-interval sample intact through this simulation step.
      this.release.push(h.actor);
    }
  }
  clearInput() {
    this.engine.keys = {};
    for (const key of Object.keys(this.engine._touch || {}))
      this.engine._touch[key] = false;
  }
  cleanup(reason = "stop") {
    this.stopButton?.remove();
    const e = this.engine;
    e._directorInputFrozen = false;
    this.clearInput();
    this.speech.clear();
    // Natural completion lets one-shots finish; a later Stop/level exit must
    // still be able to cancel their tails. Retain bounded cue signals until then.
    if (reason !== "complete") {
      for (const c of this.soundControllers) c.abort();
      this.soundControllers.clear();
    }
    for (const [actor, original] of this.controls) {
      actor.vx = original.vx;
      actor.vy = original.vy;
      actor.state = original.state;
      actor.tileId = original.tileId;
      actor.animTimer = original.animTimer;
    }
    this.controls.clear();
    for (const a of this.actors.values()) delete a._directorControlled;
    e.fxInstances = e.fxInstances.filter((/** @type {any} */ f) => !this.ownedFx.has(f));
    this.ownedFx.clear();
    if (this.musicOwned && e.audio?.backgroundMusicId === this.lastMusicId)
      e.audio?.setBackgroundMusic(this.previousMusic);
    this.musicOwned = false;
  }
  stop() {
    const wasDone = this.player.done;
    this.player.stop();
    if (wasDone) this.cleanup();
    this.release.length = 0;
  }
  draw() {
    const engine = this.engine,
      ctx = engine.renderer.ctx;
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(
      engine.canvas.width / engine.VW,
      0,
      0,
      engine.canvas.height / engine.VH,
      0,
      0,
    );
    ctx.imageSmoothingEnabled = false;
    const styles = sceneInterfaces(engine.project);
    for (const { e, actor } of this.speech.values()) {
      const style = styles.find((s) => s.id === e.styleId);
      if (!style) continue;
      const {
        x,
        y,
        width: w,
        height: h,
      } = sceneSpeechRect(
        e,
        style,
        { width: engine.VW, height: engine.VH },
        actor,
        engine.camera,
        engine.tileSize,
      );
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      drawInterface(style, w, h, (/** @type {any} */ id, /** @type {any} */ px, /** @type {any} */ py, /** @type {any} */ pw, /** @type {any} */ ph, /** @type {any} */ fx, /** @type {any} */ fy) => {
        const m = engine.renderer.atlas.mapping[id];
        if (!m) {
          ctx.fillStyle = "#ce4a82";
          ctx.fillRect(px, py, pw, ph);
          return;
        }
        const img = engine.renderer.atlas.imgs[m.atlasIndex || 0];
        ctx.drawImage(img, m.ax, m.ay, m.aw * fx, m.ah * fy, px, py, pw, ph);
      });
      ctx.fillStyle = "#291c2d";
      const pad = style.padding;
      drawSceneText(
        ctx,
        this.loaded.get(e.fontId),
        e.text,
        pad,
        pad,
        Math.max(1, w - 2 * pad),
        Math.max(1, h - 2 * pad),
        e.fontSize,
      );
      ctx.restore();
    }
    ctx.restore();
  }
}
