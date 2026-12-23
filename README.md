# PlatformerStudio

![Editor screenshot](Uploads/IMG_1282.jpeg)

PlatformerStudio is a browser-based platformer game creation and level editor by Raymond Curtis Dukes. It is a work in progress; the latest source represented here is the same as project code **v1669** from WebSim.

- [Open PlatformerStudio](https://platformerstudio.on.websim.com)
- [Support development on Patreon](https://www.patreon.com/cw/RaymondDukes)

## Create and edit games

![Editor screenshot](Uploads/IMG_1283.jpeg)

Use the editor to build platform game projects, organize levels and overworlds, and preview gameplay as you work. The toolset includes:

- Tile and layer editing, sprite sheets, palettes, and asset management
- Multiple levels, overworld maps, entities, reusable prefabs, and animation tools
- Sound and music assignment with bundled audio assets
- Project validation, undo/redo, and local recovery/autosave support
- A game preview for testing projects in the browser
  
![Editor screenshot](Uploads/IMG_1284.jpeg)

## Export formats

The **Export Game** menu can create:

- Self-contained HTML/JavaScript games
- Modular HTML/JavaScript game projects
- LÖVE / Lua projects
- Rust / Cargo projects
- WebAssembly / Rust build packages

Runtime feature support differs by export target. Review the generated `EXPORT_LIMITATIONS.md` report where provided, especially before relying on target-specific gameplay behavior.

![Editor screenshot](Uploads/IMG_1288.jpeg)
![Editor screenshot](Uploads/IMG_1289.jpeg)

## Run locally

PlatformerStudio is a browser app. Serve the repository root over HTTP, then open it in a modern browser. For example:

```bash
python3 -m http.server 8000
```

Visit `http://localhost:8000`.

## Project layout

- `index.html`, `styles.css`, and `app.js` — app shell and entry point
- `editor/` — editor panels, canvas tools, project state, and interactions
- `assets/`, `SFX/`, `locales/`, and `templates/` — bundled art, audio, language data, and templates
- `export/` — game exporters, runtime templates, and export workers
- `utils/` — shared helpers and project services
- `tests/` — focused validation and regression suites
- `docs/` — architecture, trust model, changelog, and verification notes

## Tests

The project has standalone Node.js test suites under `tests/`. Run an individual suite from the repository root, for example:

```bash
node tests/export-builders.mjs
```

Some checks require additional tools or browser/runtime environments; see [`docs/verification.md`](docs/verification.md) for recorded coverage and limitations.

## License and assets

The project source is released under the MIT License. See [`LICENSE`](LICENSE) for its terms. Bundled art, audio, fonts, and vendored libraries may have their own licenses or attribution requirements; see [`CREDITS.md`](CREDITS.md), `assets/licenses/`, and [`docs/vendor.md`](docs/vendor.md) before reusing those materials.
