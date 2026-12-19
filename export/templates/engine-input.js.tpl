// engine-input.js.tpl — Input handling: keyboard, touch, the dev level-select gesture, and input reads (PR53.1).
// Split out of engine.js.tpl. Concatenated before it in every bundle; the methods are
// copied onto Engine.prototype at the end of engine.js.tpl.
class EngineInputMethods {
  setupInput() {
    const k = this.keys;
    document.addEventListener('keydown', e => { k[e.code] = true; });
    document.addEventListener('keyup', e => { k[e.code] = false; });
    this.setupTouch();
    this.setupDevLevelSelectGesture();
  }

  setupDevLevelSelectGesture() {
    const canvas = this.canvas;
    if (!canvas) return;
    let activePointerId = null;
    const clearGesture = event => {
      if (event && activePointerId !== null && event.pointerId !== activePointerId) return;
      activePointerId = null;
      this._devLevelGesturePending = false;
      clearTimeout(this._devLevelSelectTimer);
      this._devLevelSelectTimer = null;
    };
    canvas.addEventListener('pointerdown', event => {
      const canUseDevMenu = (this.gameState === 'playing' || this.overworldMode) &&
        this.recording?.mode === 'idle' &&
        this._readInput('down');
      if (!canUseDevMenu) return;
      activePointerId = event.pointerId;
      this._devLevelGesturePending = true;
      try { canvas.setPointerCapture(event.pointerId); } catch {}
      clearTimeout(this._devLevelSelectTimer);
      this._devLevelSelectTimer = setTimeout(() => {
        this._devLevelSelectTimer = null;
        const startScreen = document.getElementById('start-screen');
        if (activePointerId !== event.pointerId ||
          !this._readInput('down') ||
          startScreen?.classList.contains('active')) {
          clearGesture();
          return;
        }
        activePointerId = null;
        this._devLevelGesturePending = false;
        this.openDevLevelSelect?.();
      }, 750);
    });
    window.addEventListener('pointerup', clearGesture);
    window.addEventListener('pointercancel', clearGesture);
  }

  setupTouch() {
    const TOUCH = { left: false, right: false, up: false, jump: false, down: false, action: false };
    this._touch = TOUCH;
    const makeBtn = (label, action, group) => {
      const div = document.createElement('div');
      div.setAttribute('role', 'button');
      div.setAttribute('aria-label', label === 'A' ? 'Jump' : label === 'B' ? 'Action' : label);
      div.style.cssText = 'position:relative;flex:0 0 auto;width:clamp(56px,14vw,72px);height:clamp(56px,14vw,72px);display:flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;touch-action:none;pointer-events:auto;';
      const face = document.createElement('span');
      face.textContent = label;
      face.style.cssText = 'width:clamp(40px,10vw,56px);height:clamp(40px,10vw,56px);background:rgba(255,255,255,0.2);border:2px solid rgba(255,255,255,0.4);border-radius:50%;display:flex;align-items:center;justify-content:center;font:22px sans-serif;color:#fff;pointer-events:none;';
      div.appendChild(face);
      div.addEventListener('touchstart', function(ev) { ev.preventDefault(); TOUCH[action]=true; }, {passive:false});
      div.addEventListener('touchend', function(ev) { ev.preventDefault(); TOUCH[action]=false; }, {passive:false});
      div.addEventListener('touchcancel', function() { TOUCH[action]=false; }, {passive:true});
      group.appendChild(div);
    };
    if ('ontouchstart' in window) {
      const controls = document.createElement('div');
      controls.setAttribute('aria-label', 'Touch controls');
      controls.style.cssText = 'position:fixed;left:0;right:0;bottom:max(12px,env(safe-area-inset-bottom));display:flex;align-items:flex-end;justify-content:space-between;gap:8px;padding:0 max(12px,env(safe-area-inset-right)) 0 max(12px,env(safe-area-inset-left));pointer-events:none;z-index:50;';
      const makeGroup = () => {
        const group = document.createElement('div');
        group.style.cssText = 'display:flex;align-items:center;gap:clamp(5px,1.8vw,10px);pointer-events:auto;';
        controls.appendChild(group);
        return group;
      };
      const directions = makeGroup();
      directions.style.cssText = 'display:grid;grid-template-columns:repeat(2,clamp(56px,14vw,72px));gap:clamp(5px,1.8vw,10px);pointer-events:auto;';
      const actions = makeGroup();
      makeBtn('◀', 'left', directions);
      makeBtn('▶', 'right', directions);
      makeBtn('↑', 'up', directions);
      makeBtn('↓', 'down', directions);
      makeBtn('A', 'jump', actions);
      makeBtn('B', 'action', actions);
      document.body.appendChild(controls);
    }
  }

  _readInput(codes) {
    const k = this.keys; const t = this._touch || {};
    if (Array.isArray(codes)) return codes.some(c => k[c]);
    if (codes === 'left') return k['ArrowLeft'] || k['KeyA'] || t.left;
    if (codes === 'right') return k['ArrowRight'] || k['KeyD'] || t.right;
    if (codes === 'up') return k['ArrowUp'] || k['KeyW'] || t.up;
    if (codes === 'jump') return k['ArrowUp'] || k['KeyW'] || k['Space'] || k['KeyZ'] || t.jump || t.up;
    if (codes === 'down') return k['ArrowDown'] || k['KeyS'] || t.down;
    if (codes === 'action') return k['KeyE'] || k['KeyX'] || t.action;
    return false;
  }

  isKeyDown(codes) {
    if (this._directorInputFrozen && !this.overworldMode) return false;
    if (this._pfTrophyFrozen) return false; // Trophy touch freezes controls until the level changes (PR34.25)
    if (this._devLevelGesturePending && codes === 'down') return false;
    if (this.recording?.mode === 'playing' && this.recording.currentInput) {
      if (Array.isArray(codes)) return codes.some(code => this.recording.currentInput[code]);
      return !!this.recording.currentInput[codes];
    }
    return this._readInput(codes);
  }
}
