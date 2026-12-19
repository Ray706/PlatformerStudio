import { html, useState, useEffect, useMemo } from '../utils/vdom.js';
import { importUtilModule } from '../utils/module-loader.js';
import { state, commit, switchLevel } from './state.js';
import { events } from '../utils/events.js';
import { setStatus } from '../utils/ui.js';
import { readJSON, writeJSON } from '../utils/local-storage.js';

const RECENT_KEY = 'ps_recent_actions';
const MAX_RECENT = 5;

function getRecentActions() {
  const recent = readJSON(RECENT_KEY, []);
  return Array.isArray(recent) ? recent.filter(item => typeof item === 'string') : [];
}

function pushRecentAction(label) {
  const recent = getRecentActions().filter(r => r !== label);
  recent.unshift(label);
  if (recent.length > MAX_RECENT) recent.length = MAX_RECENT;
  writeJSON(RECENT_KEY, recent);
}

function invokeControl(id, label) {
  const control = document.getElementById(id);
  if (!control) {
    setStatus(`${label} is unavailable in the current view.`);
    return false;
  }
  control.click();
  return true;
}

function invokeView(label) {
  const control = Array.from(/** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.tab-switch-btn')))
    .find(button => button.textContent.trim().toLowerCase().includes(label.toLowerCase()));
  if (!control) {
    setStatus(`${label} view is unavailable.`);
    return false;
  }
  control.click();
  return true;
}

/**
 * Shared command registry. Visible shell controls and palette commands use
 * the same DOM hooks, so the palette never reimplements a toolbar action.
 */
export function getCommandActionRegistry() {
  const viewAction = (view, label, icon) => ({
    id: `view_${view}`,
    label: `Open ${label}`,
    category: 'View',
    icon,
    description: `Open the ${label.toLowerCase()} workspace.`,
    perform: () => {
      if (invokeView(label)) pushRecentAction(`Open ${label}`);
    }
  });

  return [
    {
      id: 'act_new',
      label: 'New Map',
      category: 'Action',
      icon: '\u{1F4C4}',
      description: 'Create a new level document.',
      perform: () => { if (invokeControl('btn-new-map', 'New Map')) pushRecentAction('New Map'); }
    },
    {
      id: 'act_export',
      label: 'Export Project',
      category: 'Action',
      icon: '\u{1F4BE}',
      description: 'Open the HTML/Lua export menu.',
      perform: () => { if (invokeControl('btn-export-map', 'Export')) pushRecentAction('Export Project'); }
    },
    {
      id: 'act_zoom',
      label: 'Zoom to Fit',
      category: 'Action',
      icon: '\u22A1',
      description: 'Fit the active level to the viewport.',
      perform: () => { if (invokeControl('btn-zoom-fit', 'Zoom to Fit')) pushRecentAction('Zoom to Fit'); }
    },
    {
      id: 'act_theme',
      label: 'Toggle Theme',
      category: 'Action',
      icon: '\u{1F313}',
      description: 'Switch between the light and dark editor themes.',
      perform: () => {
        const control = /** @type {HTMLElement | null} */ (document.querySelector('[title="Toggle theme"]'));
        if (control) { control.click(); pushRecentAction('Toggle Theme'); }
        else setStatus('Theme toggle is unavailable.');
      }
    },
    viewAction('project', 'Project', '\u{1F4C2}'),
    viewAction('map', 'Map', '\u{1F5FA}\uFE0F'),
    {
      id: 'view_map_entities',
      label: 'Open Map Entities',
      category: 'View',
      icon: '\u{1F9E9}',
      description: 'Open the Entities tab inside Map Editor Assets.',
      perform: () => {
        if (invokeView('Map')) {
          requestAnimationFrame(() => document.getElementById('assets-tab-entities')?.click());
          pushRecentAction('Open Map Entities');
        }
      }
    },
    viewAction('sound', 'Sound', '\u{1F50A}'),
    viewAction('midi', 'Music', '\u{1F3B5}'),
    viewAction('prefabs', 'Prefabs', '\u{1F9F1}'),
    viewAction('startscreen', 'Start Screen', '\u{1F3AC}'),
    viewAction('palette', 'Palette', '\u{1F3A8}'),
    viewAction('overworld', 'Overworld', '\u{1F30D}'),
    viewAction('diagnostics', 'Diagnostics', '\u{1F50E}'),
    {
      id: 'act_overworld_tests',
      label: 'Run Overworld Regression Checks',
      category: 'Diagnostics',
      icon: '\u2705',
      description: 'Run document and export parity checks.',
      perform: async () => {
        const { runOverworldRegressionSuite } = await importUtilModule('overworld-regression.js', 'Overworld regression suite');
        const result = runOverworldRegressionSuite();
        const summary = `${result.passed} passed, ${result.failed} failed`;
        console[result.ok ? 'info' : 'error']('[Overworld regression]', result);
        setStatus(`Overworld regression: ${summary}.`);
        pushRecentAction('Run Overworld Regression Checks');
      }
    }
  ];
}

/**
 * R19.3: Unified Command Palette (Ctrl+K)
 * Fuzzy search across Tiles, Entities, Levels, and common actions.
 */
export function CommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dataVersion, setDataVersion] = useState(0);

  useEffect(() => {
    const handleKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen(!isOpen);
        setQuery('');
        setSelectedIndex(0);
      }
      if (e.key === 'Escape' && isOpen) setIsOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  useEffect(() => {
    const refresh = () => setDataVersion(version => version + 1);
    const offMap = events.on('map-changed', refresh);
    const offOverworld = events.on('overworld-changed', refresh);
    const offSprites = events.on('sprites-changed', refresh);
    return () => { offMap(); offOverworld(); offSprites(); };
  }, []);

  const results = useMemo(() => {
    if (!query && !isOpen) return [];
    const q = query.toLowerCase();
    const items = [];

    // Recent Actions (shown at top when query is empty)
    if (!query) {
      const recentLabels = getRecentActions();
      recentLabels.forEach(label => {
        items.push({
          id: `recent_${label.replace(/\s+/g, '_')}`,
          label,
          category: 'Recent',
          icon: '\u{1F504}',
          perform: () => {
            // Re-run the last action by finding it in the actions list
            const action = actions.find(a => a.label === label);
            if (action) { action.perform(); pushRecentAction(label); }
          }
        });
      });
    }

    // Actions
    const actions = getCommandActionRegistry();
    actions.forEach(a => { if (a.label.toLowerCase().includes(q)) items.push(a); });

    // Levels
    state.project.levels.forEach(lvl => {
      if (lvl.name.toLowerCase().includes(q)) {
        items.push({ 
          id: `lvl_${lvl.id}`, 
          label: lvl.name, 
          category: 'Level', 
          icon: '\u{1F5FA}\uFE0F', 
          perform: () => { commit('LEVEL_SWITCH', lvl.id); pushRecentAction(lvl.name); }
        });
      }
    });

    // Sprites & Tiles
    state.sprites.forEach(s => {
      if (s.name.toLowerCase().includes(q)) {
        items.push({ 
          id: `spr_${s.id}`, 
          label: s.name, 
          category: 'Sprite', 
          icon: '\u{1F3A8}', 
          perform: () => {
            state.selectedTile = { id: s.tiles[0].id, spriteId: s.id, name: s.name, tile: s.tiles[0] };
            events.emit('tile-selected', state.selectedTile);
            setStatus(`Selected ${s.name}`);
            pushRecentAction(s.name);
            // Ensure we are in map view
            invokeView('Map');
          }
        });
      }
    });

    // Terrain Sets (R22.3)
    state.terrainSets.forEach(ts => {
      if (ts.name.toLowerCase().includes(q)) {
        items.push({
          id: `ts_${ts.id}`,
          label: ts.name,
          category: 'Terrain Set',
          icon: '\u{1FA84}',
          perform: () => {
            state.selectedTerrainSet = ts;
            state.tool = 'terrain';
            events.emit('tool-changed', 'terrain');
            setStatus(`Active Terrain: ${ts.name}`);
            pushRecentAction(ts.name);
          }
        });
      }
    });

    // MIDI Files (R22.3)
    state.midiFiles.forEach(mf => {
      if (mf.name.toLowerCase().includes(q)) {
        items.push({
          id: `midi_${mf.id}`,
          label: mf.name,
          category: 'Music',
          icon: '\u{1F3B5}',
          perform: () => {
            invokeView('Music');
            state.activeMidiId = mf.id;
            events.emit('map-changed');
            pushRecentAction(mf.name);
          }
        });
      }
    });

    // Narrative Nodes (R22.3)
    state.map.narrativeNodes.forEach(node => {
      if (node.label && node.label.toLowerCase().includes(q)) {
        items.push({
          id: `node_${node.id}`,
          label: node.label,
          category: 'Logic Node',
          icon: '\u2726',
          perform: () => {
            state.selectedObject = node;
            events.emit('selection-changed', node);
            pushRecentAction(node.label);
            // Pan to node
            state.panX = node.x * state.map.tileSize - 200;
            state.panY = node.y * state.map.tileSize - 150;
            events.emit('zoom-changed');
          }
        });
      }
    });

    // Sounds (R22.3)
    state.sounds.forEach(snd => {
      if (snd.name.toLowerCase().includes(q)) {
        items.push({ id: `snd_${snd.id}`, label: snd.name, category: 'Sound', icon: '\u{1F50A}', perform: () => {
          invokeView('Sound');
          setStatus(`Editing sound: ${snd.name}`);
          pushRecentAction(snd.name);
        }});
      }
    });

    // Search common entity subtypes
    const entityTypes = ['player', 'enemy', 'item', 'npc', 'goalpost'];
    entityTypes.forEach(type => {
      if (type.includes(q)) {
        items.push({ id: `ent_type_${type}`, label: type, category: 'Entity Type', icon: '\u{1F9E9}', perform: () => {
            invokeView('Entities');
          pushRecentAction(type);
        }});
      }
    });

    return items.slice(0, 15);
  }, [query, isOpen, dataVersion]);

  const handleInputKey = (e) => {
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(idx => (idx + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(idx => (idx - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      const selected = results[selectedIndex];
      if (selected) {
        selected.perform();
        setIsOpen(false);
      }
    }
  };

  if (!isOpen) return null;

  return html`
    <div style="position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:5000; display:flex; align-items:flex-start; justify-content:center; padding-top:15vh;" onClick=${() => setIsOpen(false)}>
      <div 
        style="width:min(500px, 90vw); background:var(--surface); border:1px solid var(--border); border-radius:8px; box-shadow:0 10px 40px rgba(0,0,0,0.5); overflow:hidden;"
        onClick=${e => e.stopPropagation()}
      >
        <div style="display:flex; align-items:center; padding:12px 16px; border-bottom:1px solid var(--border);">
          <span style="margin-right:12px; font-size:18px;">\u{1F50D}</span>
          <input 
            autoFocus
            type="text" 
            placeholder="Type a command, level, or sprite..."
            value=${query}
            onInput=${e => { setQuery(e.target.value); setSelectedIndex(0); }}
            onKeyDown=${handleInputKey}
            style="flex:1; background:transparent; border:none; color:var(--text); font-size:16px; outline:none;"
          />
          <span style="font-size:10px; color:var(--text-dim); background:var(--surface2); padding:2px 6px; border-radius:4px;">ESC</span>
        </div>
        
        <div style="max-height:320px; overflow-y:auto;">
          ${results.length === 0 ? html`
            <div style="padding:20px; text-align:center; color:var(--text-dim); font-size:13px;">No results found.</div>
          ` : (() => {
            // Group by category, show section headers
            let lastCategory = null;
            return results.map((res, idx) => {
              const catChanged = res.category !== lastCategory;
              lastCategory = res.category;
              const isRecent = res.category === 'Recent';
              return html`
                ${catChanged ? html`
                  <div style="padding:4px 16px 2px; font-size:9px; color:var(--text-dim); text-transform:uppercase; letter-spacing:0.5px; background:var(--surface2); border-bottom:1px solid var(--border);">${res.category}</div>
                ` : ''}
                <div 
                  key=${res.id}
                  onClick=${() => { res.perform(); setIsOpen(false); }}
                  onMouseEnter=${() => setSelectedIndex(idx)}
                  style=${`display:flex; align-items:center; gap:12px; padding:8px 16px; cursor:pointer; background:${idx === selectedIndex ? 'var(--surface2)' : 'transparent'}; border-left:3px solid ${idx === selectedIndex ? 'var(--accent)' : 'transparent'};`}
                >
                  <span style="font-size:16px; opacity:${isRecent ? 0.6 : 1};">${res.icon}</span>
                  <div style="flex:1; display:flex; flex-direction:column;">
                    <span style="font-size:13px; color:${idx === selectedIndex ? 'var(--text)' : isRecent ? 'var(--text-dim)' : 'var(--text)'};">${res.label}</span>
                    ${!isRecent && res.category ? html`<span style="font-size:9px; color:var(--text-dim); text-transform:uppercase;">${res.category}</span>` : ''}
                    ${!isRecent && res.description ? html`<span style="font-size:9px;color:var(--text-dim);">${res.description}</span>` : ''}
                  </div>
                  ${idx === selectedIndex ? html`
                    <div style="display:flex; gap:6px; align-items:center;">
                      <span style="font-size:9px; color:var(--accent); background:var(--surface2); padding:1px 5px; border-radius:3px;">\u21B5</span>
                    </div>
                  ` : ''}
                </div>
              `;
            });
          })()}
        </div>
        
        <div style="padding:8px 16px; background:var(--surface2); border-top:1px solid var(--border); display:flex; justify-content:space-between; align-items:center;">
          <div style="font-size:10px; color:var(--text-dim);">
            <span style="background:var(--surface); padding:1px 4px; border-radius:3px; margin:0 2px;">\u2191\u2193</span> to navigate
            <span style="background:var(--surface); padding:1px 4px; border-radius:3px; margin:0 2px; margin-left:8px;">\u21B5</span> to select
          </div>
          <div style="font-size:10px; font-weight:700; color:var(--accent); letter-spacing:1px;">PLATFORMER STUDIO</div>
        </div>
      </div>
    </div>
  `;
}
