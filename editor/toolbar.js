import { state } from './state.js';
import { events } from '../utils/events.js';
import { html, render, useState, useEffect, useRef, createPortal } from '../utils/vdom.js';

const TOOLS = [
  { id: 'draw',      icon: '\u270F\uFE0F',  tip: 'Draw', key: 'D', desc: 'Paint tiles on a tile layer, or place entities and decorations on an entity or decoration layer' },
  { id: 'erase',     icon: '\u{1F5D1}\uFE0F',  tip: 'Erase', key: 'E', desc: 'Remove tiles or entities. Right-click/Tap for modes.' },
  { id: 'fill',      icon: '\u{1FAA3}',  tip: 'Fill', key: 'F', desc: 'Flood-fill connected tiles of the same type' },
  { id: 'select',    icon: '\u{1F532}',  tip: 'Select', key: 'S', desc: 'Select a tile region or entity' },
  { id: 'move',      icon: '\u{1F4E6}',  tip: 'Move', key: 'M', desc: 'Drag an entity or decoration to a new position' },
  { id: 'pan',       icon: '\u270B',  tip: 'Pan Viewport', key: 'P', desc: 'Drag to pan the view (or Arrow keys)' },
  { id: 'terrain',   icon: '\u{1FA84}',  tip: 'Smart Terrain Brush', key: 'T', desc: 'Auto-tiling brush for terrain sets' },
  { id: 'narrative', icon: '\u2726',   tip: 'Narrative Node', key: 'V', desc: 'Place dialogue, logic, action, or timer nodes' },
  { id: 'collision', icon: '\u{1F9F1}',  tip: 'Collision Painter', key: 'K', desc: 'Paint collision flags onto tiles' },
  { id: 'eyedrop',   icon: '\u{1F4A7}',  tip: 'Eye-dropper', key: 'I', desc: 'Pick a tile from the map to select it' },
];

const TOOL_ICON_IDS = {
  draw: 'draw',
  erase: 'erase',
  fill: 'fill',
  select: 'select',
  move: 'move',
  pan: 'pan',
  entity: 'entity',
  terrain: 'terrain',
  narrative: 'narrative',
  collision: 'collision',
  eyedrop: 'eyedrop'
};

function ToolIcon({ id }) {
  return html`<svg class="editor-tool-icon" aria-hidden="true" focusable="false">
    <use href=${`assets/icons/overworld.svg#${TOOL_ICON_IDS[id] || id}`} />
  </svg>`;
}

export function Toolbar() {
  const [activeTool, setActiveTool] = useState(state.tool);
  const [showEraseMenu, setShowEraseMenu] = useState(false);
  const [isLongPress, setIsLongPress] = useState(false);
  const [menuRect, setMenuRect] = useState(null);
  const eraseTimerRef = useRef(null);
  const eraseBtnRef = useRef(null);

  useEffect(() => {
    const unsub = events.on('tool-changed', (id) => setActiveTool(id));
    
    const keys = { d: 'draw', e: 'erase', f: 'fill', s: 'select', m: 'move', p: 'pan', t: 'terrain', v: 'narrative', i: 'eyedrop', k: 'collision' };
    const handleKey = (ev) => {
      if (document.querySelector('[aria-modal="true"], dialog[open]') || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.isContentEditable) return;
      if (['INPUT','TEXTAREA','SELECT'].includes(ev.target.tagName)) return;
      const t = keys[ev.key.toLowerCase()];
      if (t) setTool(t);
    };
    
    document.addEventListener('keydown', handleKey);
    return () => {
      unsub();
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  // Click-away listener for Erase Menu
  useEffect(() => {
    if (!showEraseMenu) return;
    const hide = () => {
      setShowEraseMenu(false);
      setIsLongPress(false);
    };
    window.addEventListener('mousedown', hide);
    window.addEventListener('touchstart', hide);
    return () => {
      window.removeEventListener('mousedown', hide);
      window.removeEventListener('touchstart', hide);
    };
  }, [showEraseMenu]);

  const setTool = (id) => {
    state.tool = id;
    setActiveTool(id);
    const status = document.getElementById('status-layer');
    if (status) status.textContent = `tool: ${id}`;
    events.emit('tool-changed', id);
  };

  const setEraseMode = (mode) => {
    state.eraseMode = mode;
    setTool('erase');
    setShowEraseMenu(false);
    setIsLongPress(false);
  };

  const handleEraseStart = (e) => {
    setIsLongPress(false);
    eraseTimerRef.current = setTimeout(() => {
      if (eraseBtnRef.current) {
        setMenuRect(eraseBtnRef.current.getBoundingClientRect());
      }
      setShowEraseMenu(true);
      setIsLongPress(true);
      if (navigator.vibrate) navigator.vibrate(40);
    }, 500);
  };

  const handleEraseEnd = () => {
    clearTimeout(eraseTimerRef.current);
  };

  return html`
    <div id="toolbar" role="group" aria-label="Map tools">
      ${TOOLS.map(tool => {
        const isErase = tool.id === 'erase';
        const isActive = activeTool === tool.id;
        
        return html`
          <div style="position:relative;">
            <button 
              key=${tool.id}
              ref=${isErase ? eraseBtnRef : null}
              data-tool=${tool.id}
              class=${`tool-btn ${isActive ? 'active' : ''}`}
              title=${`${tool.tip} (${tool.key})\n${tool.desc}`}
              aria-label=${tool.tip}
              aria-pressed=${isActive}
              onClick=${(e) => {
                if (isErase) {
                  if (isLongPress) {
                    return;
                  }
                  setEraseMode(state.eraseMode || 'all');
                } else {
                  setTool(tool.id);
                }
              }}
              onMouseDown=${isErase ? handleEraseStart : null}
              onMouseUp=${isErase ? handleEraseEnd : null}
              onTouchStart=${isErase ? handleEraseStart : null}
              onTouchEnd=${isErase ? handleEraseEnd : null}
              onContextMenu=${(e) => e.preventDefault()}
              style="width:100%; height:44px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; touch-action: none; -webkit-touch-callout: none;"
            >
              <${ToolIcon} id=${tool.id} />
              <span class="tool-label" style="font-size:8px; display:flex; align-items:center; gap:2px;">
                ${tool.id}${isErase && state.eraseMode ? ` (${state.eraseMode})` : ''}
                <span style="background:var(--accent); color:#000; padding:0 3px; border-radius:2px; font-size:7px; font-weight:700;">${tool.key}</span>
              </span>
            </button>
            
            ${(isErase && showEraseMenu && menuRect) ? createPortal(html`
              <div 
                class="dropdown" 
                style=${`position:fixed; left:${Math.floor(menuRect.right + 8)}px; top:${Math.floor(menuRect.top)}px; min-width:140px; z-index:10000; box-shadow:0 4px 20px rgba(0,0,0,0.5); pointer-events:auto; right:auto;`}
                onClick=${e => e.stopPropagation()}
              >
                <div style="padding:6px; background:var(--surface2); border:1px solid var(--border); border-radius:4px; display:flex; flex-direction:column; gap:4px;">
                  <button class="small-btn" style="text-align:left; padding:8px; width:100%;" onClick=${() => setEraseMode('all')}>\u{1F5D1}\uFE0F All</button>
                  <button class="small-btn" style="text-align:left; padding:8px; width:100%;" onClick=${() => setEraseMode('tile')}>\u{1F9F1} Tiles Only</button>
                  <button class="small-btn" style="text-align:left; padding:8px; width:100%;" onClick=${() => setEraseMode('entity')}>\u{1F9E9} Entities Only</button>
                </div>
              </div>
            `, document.body) : null}
          </div>
        `;
      })}
    </div>
  `;
}
