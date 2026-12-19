# Project scripts and preview messages

Projects may contain JavaScript authored by their creator. Importing a project
loads script text as data; it does not execute it. The import path reports the
presence of custom scripts. Authors should review scripts from other sources.

The generated HTML game compiles entity and narrative scripts in
`Engine.runCustomScript` in `export/templates/engine.js.tpl`. Scripts have the
game page's JavaScript privileges, including network access. Standalone exported
games are trusted application code. The Lua export does not translate arbitrary
JavaScript scripts.

The editor preview embeds the generated game in an iframe with `allow-scripts`
and no `allow-same-origin`. This prevents direct access to the editor document
and storage. Opening the standalone game in a new tab runs it as a separate
application; the link uses `rel="noopener"`.

`export/preview-protocol.js` owns the recording message boundary:

- Outbound commands: `record-start`, `record-stop`, `record-play`.
- Only `record-play` carries recording data.
- The sandbox has an opaque origin, so these commands require target origin `*`.
- Inbound state messages must come from that exact iframe window and have the
  opaque origin `null` or the editor's origin, and type `record-state`.
- Messages update recording state; they do not execute JavaScript.

`tests/preview-trust.mjs` checks the protocol and executes the actual runtime
script method against a fixture. Its source inventory also requires review when
a new dynamic compilation path or recording command is introduced.

## uploads/

`uploads/` is the folder the hosting platform uses for files a visitor attaches in the builder. The project does not read it: every bundled asset lives under `assets/`, and the catalogue in `utils/assets.js` points there. Code only mentions `uploads/` to migrate old project paths (`utils/sfx-library.js`, `editor/state.js`). Developer files are not kept here, so the folder is empty in this repository and `tests/asset-paths.mjs` fails if a bundled dependency is placed in it.
