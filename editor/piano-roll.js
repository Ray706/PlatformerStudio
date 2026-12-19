import { html, useState, useEffect, useRef, useMemo } from '../utils/vdom.js';
import { state, commit } from './state.js';

const KEY_HEIGHT = 20;
const BEAT_WIDTH = 80;
const SUBDIVISIONS = 4; // 16th notes
const STEP_WIDTH = BEAT_WIDTH / SUBDIVISIONS;
const TOTAL_PITCHES = 128; // MIDI standard
const VISIBLE_BEATS = 32;
const VELOCITY_LANE_H = 60; // R65.1: Height of velocity editor lane

/**
 * R18.2: MIDI Piano Roll Editor Component
 */
export function PianoRoll({ track, midiFile, onUpdate }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const velocityCanvasRef = useRef(null); // R65: Velocity lane canvas
  const [scroll, setScroll] = useState({ x: 0, y: (TOTAL_PITCHES - 60) * KEY_HEIGHT });
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState(null); // 'move' | 'resize' | 'add' | 'marquee'
  const [selectedNotes, setSelectedNotes] = useState(new Set());
  const [marquee, setMarquee] = useState(null); // {x1, y1, x2, y2}
  const [clipboard, setClipboard] = useState(null);
  const [snapToGrid, setSnapToGrid] = useState(true);
  
  // Track original states for non-destructive dragging
  const dragStartRef = useRef(null); // { step, pitch, initialNotes: Map<idx, {time, midi, duration}> }

  const notes = useMemo(() => track.notes || [], [track.notes, track]);

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;

    ctx.fillStyle = 'var(--bg)';
    ctx.fillRect(0, 0, width, height);

    // Draw Grid
    ctx.save();
    ctx.translate(-scroll.x, -scroll.y);

    // Horizontal Pitch Lines
    for (let i = 0; i <= TOTAL_PITCHES; i++) {
      const y = (TOTAL_PITCHES - i) * KEY_HEIGHT;
      const isBlack = [1, 3, 6, 8, 10].includes(i % 12);
      ctx.fillStyle = isBlack ? 'rgba(255,255,255,0.03)' : 'transparent';
      ctx.fillRect(0, y, width + scroll.x, KEY_HEIGHT);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width + scroll.x, y);
      ctx.stroke();
    }

    // Vertical Beat Lines
    for (let i = 0; i <= VISIBLE_BEATS * SUBDIVISIONS; i++) {
      const x = i * STEP_WIDTH;
      ctx.strokeStyle = i % SUBDIVISIONS === 0 ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, TOTAL_PITCHES * KEY_HEIGHT);
      ctx.stroke();
    }

    // Draw Notes
    // Draw Marquee
    if (marquee) {
      ctx.strokeStyle = 'var(--accent)';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(marquee.x1, marquee.y1, marquee.x2 - marquee.x1, marquee.y2 - marquee.y1);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(0, 170, 255, 0.1)';
      ctx.fillRect(marquee.x1, marquee.y1, marquee.x2 - marquee.x1, marquee.y2 - marquee.y1);
    }

    notes.forEach((note, idx) => {
      const nx = note.time * BEAT_WIDTH;
      const ny = (TOTAL_PITCHES - note.midi) * KEY_HEIGHT;
      const nw = note.duration * BEAT_WIDTH;
      const nh = KEY_HEIGHT;

      const isSelected = selectedNotes.has(idx);
      ctx.fillStyle = isSelected ? 'var(--accent)' : 'var(--accent2)';
      ctx.strokeStyle = isSelected ? '#fff' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = isSelected ? 2 : 0.5;
      
      // Rounded rect for notes
      ctx.beginPath();
      ctx.roundRect(nx + 1, ny + 1, Math.max(2, nw - 2), nh - 2, 4);
      ctx.fill();
      ctx.stroke();

      // Note label
      if (nw > 40) {
        ctx.fillStyle = '#fff';
        ctx.font = '10px monospace';
        ctx.fillText(note.name, nx + 5, ny + 14);
      }
    });

    ctx.restore();
  };

  // R65.2: Draw velocity lane (function declaration for hoisting)
  function drawVelocityLane() {
    const vc = velocityCanvasRef.current;
    if (!vc) return;
    const vctx = vc.getContext('2d');
    const { width: vw, height: vh } = vc;
    
    vctx.fillStyle = 'var(--bg)';
    vctx.fillRect(0, 0, vw, vh);
    
    // Label
    vctx.fillStyle = 'var(--text-dim)';
    vctx.font = '9px monospace';
    vctx.fillText('VELOCITY', 4, 10);
    
    // Draw velocity bars for visible notes
    vctx.save();
    vctx.translate(-scroll.x, 0);
    
    for (const note of notes) {
      const nx = note.time * BEAT_WIDTH;
      const nw = Math.max(2, note.duration * BEAT_WIDTH);
      const vel = note.velocity || 0.8;
      const barH = vel * (VELOCITY_LANE_H - 16);
      const barY = VELOCITY_LANE_H - barH;
      
      // Only draw if visible
      if (nx + nw < scroll.x || nx > scroll.x + vw) continue;
      
      const isSelected = selectedNotes.has(notes.indexOf(note));
      vctx.fillStyle = isSelected ? 'var(--accent)' : 'rgba(0, 170, 255, 0.6)';
      vctx.fillRect(nx, barY - 4, nw, barH);
      
      // Velocity value label
      if (nw > 20) {
        vctx.fillStyle = '#fff';
        vctx.font = '8px monospace';
        vctx.fillText(Math.round(vel * 127), nx + 2, barY - 6);
      }
    }
    
    // Horizontal guide lines
    vctx.strokeStyle = 'rgba(255,255,255,0.05)';
    vctx.lineWidth = 1;
    for (let v = 0.25; v < 1; v += 0.25) {
      const y = VELOCITY_LANE_H - v * (VELOCITY_LANE_H - 16) - 4;
      vctx.beginPath();
      vctx.moveTo(0, y);
      vctx.lineTo(vw, y);
      vctx.stroke();
    }
    
    vctx.restore();
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const parentEl = canvas.parentElement;
      if (!parentEl) return;
      canvas.width = parentEl.clientWidth;
      canvas.height = parentEl.clientHeight - VELOCITY_LANE_H - 1; // R65: subtract velocity lane
      draw();
      // R65: Resize velocity canvas
      if (velocityCanvasRef.current) {
        velocityCanvasRef.current.width = parentEl.clientWidth;
      }
      drawVelocityLane();
    };
    resize();
    window.addEventListener('resize', resize);
    
    const handleKey = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      
      if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelected();
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
        copyNotes();
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        pasteNotes();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', handleKey);
    };
  }, [scroll, notes, selectedNotes, marquee, clipboard]);

  const getEventCoord = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) + scroll.x;
    const y = (e.clientY - rect.top) + scroll.y;
    return {
      beat: x / BEAT_WIDTH,
      step: Math.floor(x / STEP_WIDTH),
      pitch: TOTAL_PITCHES - Math.floor(y / KEY_HEIGHT)
    };
  };

  const onMouseDown = (e) => {
    const coords = getEventCoord(e);
    const { beat, step, pitch } = coords;
    const rect = canvasRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    
    // Find clicked note
    const clickedIdx = notes.findIndex(n => 
      pitch === n.midi && beat >= n.time && beat <= n.time + n.duration
    );

    if (clickedIdx !== -1) {
      let nextSelection = selectedNotes;
      if (!e.shiftKey && !selectedNotes.has(clickedIdx)) {
        nextSelection = new Set([clickedIdx]);
        setSelectedNotes(nextSelection);
      } else if (e.shiftKey) {
        nextSelection = new Set(selectedNotes);
        if (nextSelection.has(clickedIdx)) nextSelection.delete(clickedIdx);
        else nextSelection.add(clickedIdx);
        setSelectedNotes(nextSelection);
      }
      
      const note = notes[clickedIdx];
      const mode = beat > (note.time + note.duration - 0.15) ? 'resize' : 'move';
      setDragMode(mode);
      
      // Store initial state for all selected notes
      const initialNotes = new Map();
      nextSelection.forEach(idx => {
        const n = notes[idx];
        initialNotes.set(idx, { time: n.time, midi: n.midi, duration: n.duration });
      });
      dragStartRef.current = { step, pitch, initialNotes };
      
      setIsDragging(true);
    } else {
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        setDragMode('marquee');
        setMarquee({ x1: sx, y1: sy, x2: sx, y2: sy });
        setIsDragging(true);
      } else {
        // Add new note
        const newNote = {
          midi: pitch,
          time: step / SUBDIVISIONS,
          duration: 1 / SUBDIVISIONS,
          velocity: 0.8,
          name: pitchToName(pitch)
        };
        const newNotes = [...notes, newNote];
        track.notes = newNotes;
        setSelectedNotes(new Set([newNotes.length - 1]));
        setDragMode('move');
        onUpdate();
        setIsDragging(true);
      }
    }
  };

  const onMouseMove = (e) => {
    if (!isDragging) return;
    
    const coords = getEventCoord(e);
    const { beat, step, pitch } = coords;
    const rect = canvasRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (dragMode === 'marquee') {
      setMarquee(m => ({ ...m, x2: sx, y2: sy }));
      
      // Update selection based on marquee rect
      const x1 = Math.min(marquee.x1, sx) + scroll.x;
      const x2 = Math.max(marquee.x1, sx) + scroll.x;
      const y1 = Math.min(marquee.y1, sy) + scroll.y;
      const y2 = Math.max(marquee.y1, sy) + scroll.y;
      
      const nextSelection = new Set();
      notes.forEach((n, idx) => {
        const nx = n.time * BEAT_WIDTH;
        const ny = (TOTAL_PITCHES - n.midi) * KEY_HEIGHT;
        if (nx < x2 && nx + (n.duration * BEAT_WIDTH) > x1 && ny < y2 && ny + KEY_HEIGHT > y1) {
          nextSelection.add(idx);
        }
      });
      setSelectedNotes(nextSelection);
    } else if (selectedNotes.size > 0 && dragStartRef.current) {
      const { step: startStep, pitch: startPitch, initialNotes } = dragStartRef.current;
      
      const deltaPitch = pitch - startPitch;
      const deltaTime = (step - startStep) / SUBDIVISIONS;

      selectedNotes.forEach(idx => {
        const initial = initialNotes.get(idx);
        if (!initial) return;
        const note = notes[idx];
        
        if (dragMode === 'move') {
          note.midi = Math.max(0, Math.min(127, initial.midi + deltaPitch));
          let newTime = initial.time + deltaTime;
          if (snapToGrid) {
            newTime = Math.round(newTime * SUBDIVISIONS) / SUBDIVISIONS;
          }
          note.time = Math.max(0, newTime);
          note.name = pitchToName(note.midi);
        } else if (dragMode === 'resize') {
          let newDur = initial.duration + deltaTime;
          if (snapToGrid) {
            newDur = Math.max(1 / SUBDIVISIONS, Math.round(newDur * SUBDIVISIONS) / SUBDIVISIONS);
          }
          note.duration = Math.max(1 / SUBDIVISIONS, newDur);
        }
      });
    }

    onUpdate();
    draw();
  };

  const onMouseUp = () => {
    setIsDragging(false);
    setDragMode(null);
    setMarquee(null);
    dragStartRef.current = null;
    draw();
  };

  // R65.3: Velocity lane mouse handlers
  let _velocityDragging = false;
  let _velocityNoteIdx = -1;

  const getVelocityEventCoord = (e) => {
    const rect = velocityCanvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) + scroll.x;
    return { beat: x / BEAT_WIDTH };
  };

  const onVelocityMouseDown = (e) => {
    const { beat } = getVelocityEventCoord(e);
    const clickedIdx = notes.findIndex(n => beat >= n.time && beat <= n.time + n.duration);
    if (clickedIdx !== -1) {
      _velocityDragging = true;
      _velocityNoteIdx = clickedIdx;
      // Set velocity based on Y position
      const rect = velocityCanvasRef.current.getBoundingClientRect();
      const relY = 1 - ((e.clientY - rect.top) / (VELOCITY_LANE_H - 16));
      notes[clickedIdx].velocity = Math.max(0, Math.min(1, relY));
      onUpdate();
      drawVelocityLane();
    }
  };

  const onVelocityMouseMove = (e) => {
    if (!_velocityDragging || _velocityNoteIdx === -1) return;
    const rect = velocityCanvasRef.current.getBoundingClientRect();
    const relY = 1 - ((e.clientY - rect.top) / (VELOCITY_LANE_H - 16));
    notes[_velocityNoteIdx].velocity = Math.max(0, Math.min(1, relY));
    onUpdate();
    drawVelocityLane();
  };

  const onVelocityMouseUp = () => {
    _velocityDragging = false;
    _velocityNoteIdx = -1;
  };

  const onWheel = (e) => {
    e.preventDefault();
    setScroll(s => ({
      x: Math.max(0, s.x + e.deltaX),
      y: Math.max(0, Math.min((TOTAL_PITCHES * KEY_HEIGHT) - 200, s.y + e.deltaY))
    }));
  };

  const deleteSelected = () => {
    if (selectedNotes.size === 0) return;
    const sorted = Array.from(selectedNotes).sort((a, b) => b - a);
    sorted.forEach(idx => {
      track.notes.splice(idx, 1);
    });
    setSelectedNotes(new Set());
    onUpdate();
    draw();
  };

  const copyNotes = () => {
    if (selectedNotes.size === 0) return;
    const selected = Array.from(selectedNotes).map(idx => ({ ...notes[idx] }));
    const minTime = Math.min(...selected.map(n => n.time));
    selected.forEach(n => n.time -= minTime); // Relative timing
    setClipboard(selected);
  };

  const pasteNotes = () => {
    if (!clipboard) return;
    const playhead = scroll.x / BEAT_WIDTH;
    const newNotes = clipboard.map(n => ({
      ...n,
      time: n.time + playhead,
      id: undefined // nextId logic if notes had unique IDs
    }));
    track.notes.push(...newNotes);
    const startIdx = track.notes.length - newNotes.length;
    const nextSelection = new Set();
    for (let i = 0; i < newNotes.length; i++) nextSelection.add(startIdx + i);
    setSelectedNotes(nextSelection);
    onUpdate();
    draw();
  };

  return html`
    <div ref=${containerRef} style="position:relative; width:100%; height:460px; background:var(--surface2); border:1px solid var(--border); border-radius:4px; overflow:hidden; display:flex; flex-direction:column;">
      <div style="padding:6px; background:var(--surface3); border-bottom:1px solid var(--border); display:flex; gap:8px; align-items:center;">
        <span style="font-size:11px; font-weight:700;">PIANO ROLL</span>
        <button class="small-btn" onClick=${copyNotes} disabled=${selectedNotes.size === 0}>Copy</button>
        <button class="small-btn" onClick=${pasteNotes} disabled=${!clipboard}>Paste</button>
        <button class="small-btn danger" onClick=${deleteSelected} disabled=${selectedNotes.size === 0}>Delete</button>
        <div style="height:14px; width:1px; background:var(--border); margin:0 4px;"></div>
        <label style="display:flex; align-items:center; gap:4px; font-size:10px; color:var(--text-dim); cursor:pointer;">
          <input type="checkbox" checked=${snapToGrid} onInput=${e => setSnapToGrid(e.target.checked)} />
          Snap
        </label>
        <span style="font-size:10px; color:var(--text-dim); margin-left:auto;">
          Drag to move/resize. Ctrl+Drag for marquee. Ctrl+C/V to Copy/Paste.
        </span>
      </div>
      <canvas 
        ref=${canvasRef}
        onMouseDown=${onMouseDown}
        onMouseMove=${onMouseMove}
        onMouseUp=${onMouseUp}
        onWheel=${onWheel}
        style="flex:1; cursor:crosshair; border-bottom:1px solid var(--border);"
      />
      <!-- R65: Velocity lane divider -->
      <div style="height:1px; background:var(--accent); opacity:0.5; flex-shrink:0;"></div>
      <canvas 
        ref=${velocityCanvasRef}
        onMouseDown=${onVelocityMouseDown}
        onMouseMove=${onVelocityMouseMove}
        onMouseUp=${onVelocityMouseUp}
        style="height:${VELOCITY_LANE_H}px; width:100%; cursor:ns-resize; flex-shrink:0; display:block;"
      />
    </div>
  `;
}

function pitchToName(midi) {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const octave = Math.floor(midi / 12) - 1;
  const name = names[midi % 12];
  return `${name}${octave}`;
}