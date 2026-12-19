import { html, useState, useEffect } from './utils/vdom.js';
import { showModal, hideModal } from './utils/ui.js';
import { writeText } from './utils/local-storage.js';

const steps = [
  {
    title: "Welcome to PlatformerStudio!",
    text: "This is a complete platformer game creation suite. Let's get you started with the basics."
  },
  {
    title: "1. The Workspace",
    text: "The center is your canvas. Use your mouse to draw tiles. Left-click to draw, Right-click to erase. Middle-click or Alt-drag to pan around."
  },
  {
    title: "2. The Toolbar",
    text: "On the left are your tools. Pencil (D) for drawing, Eraser (E), Bucket (F) for filling areas, and the Entity tool (N) for placing players and enemies."
  },
  {
    title: "3. Assets & Layers",
    text: "On the right, you'll find the Palette for your sprites and the Layers panel. You can import your own PNGs or SVGs as spritesheets!"
  },
  {
    title: "4. Sound & Music",
    text: "Switch to the Sound or Music tabs in the top bar to design your own 8-bit sound effects or import MIDI, Ogg, or MP3 files for background music."
  },
  {
    title: "5. Exporting",
    text: "When you're done, use the 'Export Game' button to download a playable HTML/JS or LUA (L\u00D6VE 2D) version of your game!"
  }
];

function TutorialDialog() {
  const [current, setCurrent] = useState(0);
  const step = steps[current];

  // Persist flag as soon as the tutorial is shown/interacted with
  useEffect(() => {
    writeText('ps_tutorial_seen', 'true');
  }, []);

  const next = () => {
    if (current < steps.length - 1) {
      setCurrent(current + 1);
    } else {
      hideModal();
    }
  };

  const prev = () => {
    if (current > 0) setCurrent(current - 1);
  };

  return html`
    <div style="text-align:center; padding: 10px;">
      <h2 style="margin-bottom:15px; color:var(--accent); font-size: 18px;">${step.title}</h2>
      <p style="margin-bottom:20px; line-height:1.6; font-size:14px; color: var(--text);">${step.text}</p>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:20px;">
        <span style="color:var(--text-dim); font-size:12px;">Step ${current + 1} of ${steps.length}</span>
        <div style="display:flex; gap:10px;">
          ${current > 0 && html`<button class="hdr-btn" onClick=${prev}>Previous</button>`}
          <button class="hdr-btn accent" onClick=${next}>
            ${current === steps.length - 1 ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  `;
}

export function startTutorial() {
  showModal(html`<${TutorialDialog} />`);
}
