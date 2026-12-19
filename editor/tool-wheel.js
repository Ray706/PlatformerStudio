import { html, useState, useEffect } from '../utils/vdom.js';
import { state } from './state.js';
import { events } from '../utils/events.js';

const TOOL_METADATA = {
  draw:      { icon: '\u270F\uFE0F', color: '#00aaff', label: 'Pencil' },
  erase:     { icon: '\u{1F5D1}\uFE0F', color: '#ff4444', label: 'Eraser' },
  fill:      { icon: '\u{1FAA3}', color: '#aa44ff', label: 'Fill' },
  select:    { icon: '\u{1F532}', color: '#ffffff', label: 'Select' },
  move:      { icon: '\u{1F4E6}', color: '#66ccff', label: 'Move' },
  entity:    { icon: '\u{1F9E9}', color: '#ffcc00', label: 'Entity' },
  eyedrop:   { icon: '\u{1F4A7}', color: '#00ffaa', label: 'Picker' },
  terrain:   { icon: '\u{1FA84}', color: '#33cc66', label: 'Terrain' },
  narrative: { icon: '\u2726', color: '#ffaa00', label: 'Logic' },
  collision: { icon: '\u{1F9F1}', color: '#ff6666', label: 'Wall' },
  pan:       { icon: '\u270B', color: '#999999', label: 'Pan' },
};

export function ToolWheel() {
  const [data, setData] = useState(null);
  const [hovered, setHovered] = useState(null);

  useEffect(() => {
    const unsub = events.on('show-tool-wheel', (d) => setData(d));
    return () => {
      unsub();
    };
  }, []);

  if (!data) return null;

  const RADIUS = 85;
  const INNER = 35;

  const activeTools = (state.toolWheelConfig || ['draw', 'erase', 'fill', 'select', 'move', 'pan', 'eyedrop'])
    .filter(id => id !== 'entity')
    .map(id => ({ id, ...TOOL_METADATA[id] }))
    .filter(t => t.icon);

  const total = activeTools.length;

  return html`
    <div 
      id="tool-wheel-overlay"
      style="position:fixed; inset:0; z-index:6000; pointer-events:auto; background: rgba(0,0,0,0.01);"
      onClick=${() => setData(null)}
    >
      <div 
        style=${`position:absolute; left:${data.x}px; top:${data.y}px; width:0; height:0; pointer-events:auto; touch-action:none;`}
        onClick=${e => e.stopPropagation()}
      >
        <svg 
          width=${RADIUS * 3} height=${RADIUS * 3} 
          viewBox="-110 -110 220 220"
          style="position:absolute; left:-140px; top:-140px; filter:drop-shadow(0 6px 15px rgba(0,0,0,0.6)); overflow:visible;"
        >
          ${activeTools.map((tool, i) => {
            const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
            const nextAngle = ((i + 1) / total) * Math.PI * 2 - Math.PI / 2;
            const x1 = Math.cos(angle) * RADIUS;
            const y1 = Math.sin(angle) * RADIUS;
            const x2 = Math.cos(nextAngle) * RADIUS;
            const y2 = Math.sin(nextAngle) * RADIUS;
            const ix1 = Math.cos(angle) * INNER;
            const iy1 = Math.sin(angle) * INNER;
            const ix2 = Math.cos(nextAngle) * INNER;
            const iy2 = Math.sin(nextAngle) * INNER;
            
            const isHovered = hovered === tool.id;
            
            return html`
              <g key=${tool.id} onMouseEnter=${() => setHovered(tool.id)} onMouseLeave=${() => setHovered(null)}>
                <path
                  d=${`M ${ix1} ${iy1} L ${x1} ${y1} A ${RADIUS} ${RADIUS} 0 0 1 ${x2} ${y2} L ${ix2} ${iy2} A ${INNER} ${INNER} 0 0 0 ${ix1} ${iy1}`}
                  fill=${isHovered ? tool.color : 'var(--surface2)'}
                  stroke="var(--border)"
                  stroke-width="1.5"
                  style="cursor:pointer; transition: fill 0.15s cubic-bezier(0.4, 0, 0.2, 1);"
                  onClick=${() => {
                    state.tool = tool.id;
                    events.emit('tool-changed', tool.id);
                    setData(null);
                  }}
                />
                <text
                  x=${Math.cos(angle + (nextAngle - angle) / 2) * (RADIUS + INNER) / 2}
                  y=${Math.sin(angle + (nextAngle - angle) / 2) * (RADIUS + INNER) / 2 + 6}
                  text-anchor="middle"
                  font-size="18"
                  pointer-events="none"
                  style="user-select:none;"
                >
                  ${tool.icon}
                </text>
              </g>
            `;
          })}
          <circle cx="0" cy="0" r=${INNER} fill="var(--surface3)" stroke="var(--border)" stroke-width="2" />
          <text x="0" y="4" text-anchor="middle" font-size="10" fill="var(--text-dim)" style="pointer-events:none; font-weight:bold; letter-spacing:0.5px;">TOOLS</text>
        </svg>
      </div>
    </div>
  `;
}
