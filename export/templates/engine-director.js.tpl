// engine-director.js.tpl — Scene Director stepping for the active level (PR53.1).
// Split out of engine.js.tpl. Concatenated before it in every bundle; the methods are
// copied onto Engine.prototype at the end of engine.js.tpl.
class EngineDirectorMethods {
  updateDirector(dt) {
    if (typeof SceneDirectorRuntime === 'undefined') return;
    if (this.recording?.mode === 'playing') { this.directorRuntime?.stop(); return; }
    if (document.getElementById('start-screen')?.classList.contains('active')) return;
    if (this.map.director?.enabled && this._directorLevelId !== this.map.id) {
      this._directorLevelId = this.map.id;
      try { this.directorRuntime = new SceneDirectorRuntime(this); }
      catch (error) { console.error('Director:', error); return; }
    }
    if (!this.directorRuntime) return;
    try {
      this.directorRuntime.step(dt);
      if (this.directorRuntime.completed && this.map.director?.nextLevelId) {
        const next = this.map.director.nextLevelId;
        this.directorRuntime.completed = false;
        this.switchLevel(next, { skipCutscene: true });
      }
    } catch (error) { console.error('Director stopped:', error); this.directorRuntime?.stop(); }
  }
}
