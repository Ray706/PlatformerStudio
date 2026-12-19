import { getExportResolution, normalizeExportZoom, REFERENCE_TILE_SIZE } from './export-resolution.js';
import { VIEWPORT_META } from '../utils/viewport-meta.js';
import { buildExportLimitations } from './limitations.js';
import { RUST_SIMULATION_SOURCE, RUST_FIXTURE_SOURCE } from './rust-simulation.js';
import { RUST_RUNTIME_SCOPE } from '../utils/rust-export-support.js';

const MACROQUAD_VERSION = '0.4.14';
const SERDE_JSON_VERSION = '1.0.140';
const RUST_TOOLCHAIN = '1.85.0';

function crateName(value) {
  const normalized = String(value || 'platformer_game')
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  return /^[a-z]/.test(normalized) ? normalized : `game_${normalized || 'project'}`;
}

// Mirrors the HTML engine: the player's config is found by walking the tile id's
// underscore prefixes (engine._getEntityPrefix), falling back to the default
// config. Values stay in the 32px reference space; the Rust runtime scales them
// by tileSize / referenceTileSize, so nothing here is pre-multiplied.
function runtimePhysics(mapData, levels) {
  const configs = mapData.characterConfigs && typeof mapData.characterConfigs === 'object' ? mapData.characterConfigs : {};
  const level = levels.find(item => item.id === mapData.project?.activeLevelId) || levels[0];
  const player = (level?.entities || []).find(entity => entity.type === 'player' || entity.subtype === 'player');
  const lookup = String(player?.baseTileId || player?.tileId || '');
  let config = null;
  if (lookup) {
    const parts = lookup.split('_');
    for (let size = parts.length; size > 0 && !config; size--) config = configs[parts.slice(0, size).join('_')] || null;
  }
  config = config || configs.default || {};
  return {
    referenceTileSize: REFERENCE_TILE_SIZE,
    gravity: 800,
    maxFallSpeed: 800,
    gravityScale: Number(config.gravityScale) || 1,
    walkSpeed: Number(config.walkSpeed) || 200,
    jumpForce: Number(config.jumpForce) || -420,
    resistance: Number(config.resistance) || 0.7
  };
}

// Per-entity drawing data the Rust runtime needs and the base entity fields do
// not carry. Mirrors the HTML renderer: vertical alignment from props or subtype
// (getRuntimeEntityVerticalAlign), parts in tile units, a top tile stacked above
// the base tile (player and door), and the vertical flip used by some parts.
export function entityRenderInfo(entity) {
  const props = entity?.props && typeof entity.props === 'object' ? entity.props : {};
  const subtype = String(entity?.subtype || '').toLowerCase();
  const render = {
    verticalAlign: ['top', 'center', 'bottom'].includes(props.verticalAlign)
      ? props.verticalAlign
      : (/platform|block|crate|brick/.test(subtype) ? 'top' : 'bottom')
  };
  const parts = (Array.isArray(props.kenneyPixelPlatformerParts) ? props.kenneyPixelPlatformerParts : [])
    .filter(part => part && typeof part.tileId === 'string' && part.tileId)
    .map(part => ({ tileId: part.tileId, x: Number(part.x) || 0, y: Number(part.y) || 0 }));
  if (parts.length) render.parts = parts;
  const top = props.kenney16DoorTopTileId || props.kenney16PlayerTopTileId;
  if (typeof top === 'string' && top) render.topTileId = top;
  if (props.kenneyPixelPlatformerFlipY === true) render.flipY = true;
  return render;
}

function gameRuntimeSource(resolution) {
  return String.raw`use macroquad::prelude::*;
use serde_json::Value;
mod simulation;
use simulation::{Simulation, Input};

// Generated from Export Zoom and Map Zoom (export/export-resolution.js).
// The camera always covers WORLD_VIEWPORT_* world pixels. The window opens at
// RENDER_* pixels, which is that crop magnified by the Map Zoom, and every
// frame is letterboxed to the current window with one uniform scale so a
// resized window never stretches the picture or shows extra world.
const WORLD_VIEWPORT_WIDTH: f32 = ${resolution.worldWidth}.0;
const WORLD_VIEWPORT_HEIGHT: f32 = ${resolution.worldHeight}.0;
const RENDER_WIDTH: i32 = ${resolution.renderWidth};
const RENDER_HEIGHT: i32 = ${resolution.renderHeight};

fn window_conf() -> Conf {
    Conf {
        window_title: "PlatformerStudio Game".to_owned(),
        window_width: RENDER_WIDTH,
        window_height: RENDER_HEIGHT,
        window_resizable: true,
        ..Default::default()
    }
}

struct View {
    scale: f32,
    left: f32,
    top: f32,
}

impl View {
    fn fit_window() -> View {
        let width = screen_width().max(1.0);
        let height = screen_height().max(1.0);
        let scale = (width / WORLD_VIEWPORT_WIDTH).min(height / WORLD_VIEWPORT_HEIGHT);
        View {
            scale,
            left: ((width - WORLD_VIEWPORT_WIDTH * scale) * 0.5).round(),
            top: ((height - WORLD_VIEWPORT_HEIGHT * scale) * 0.5).round(),
        }
    }

    // Both edges of a rectangle are rounded independently, so neighbouring
    // tiles share an exact edge and fractional window scales leave no seams.
    fn screen_x(&self, camera_x: f32, world_x: f32) -> f32 {
        (self.left + (world_x - camera_x) * self.scale).round()
    }

    fn screen_y(&self, camera_y: f32, world_y: f32) -> f32 {
        (self.top + (world_y - camera_y) * self.scale).round()
    }
}

fn number(value: Option<&Value>, fallback: f32) -> f32 {
    value.and_then(Value::as_f64).map(|n| n as f32).unwrap_or(fallback)
}

fn string<'a>(value: Option<&'a Value>) -> Option<&'a str> {
    value.and_then(Value::as_str)
}

fn color_from_hex(value: Option<&Value>) -> Color {
    let Some(hex) = value.and_then(Value::as_str) else { return Color::from_rgba(20, 24, 34, 255) };
    let raw = hex.trim_start_matches('#');
    if raw.len() != 6 { return Color::from_rgba(20, 24, 34, 255); }
    let parsed = u32::from_str_radix(raw, 16).unwrap_or(0x141822);
    Color::from_rgba((parsed >> 16) as u8, (parsed >> 8) as u8, parsed as u8, 255)
}

#[derive(Clone, Copy, PartialEq)]
enum Align {
    Top,
    Center,
    Bottom,
}

fn align_from(value: Option<&Value>) -> Align {
    match value.and_then(Value::as_str) {
        Some("center") => Align::Center,
        Some("bottom") => Align::Bottom,
        _ => Align::Top,
    }
}

// Mirrors the HTML renderer's drawTile: a frame keeps its own aspect ratio and is
// fitted inside a cell_w x cell_h cell (or drawn at a fixed pixel_scale),
// centred horizontally and aligned vertically. It is never stretched to the cell.
#[derive(Clone, Copy)]
struct Placement {
    cell_w: f32,
    cell_h: f32,
    pixel_scale: Option<f32>,
    align: Align,
    flip_x: bool,
    flip_y: bool,
}

fn draw_sprite(map: &Value, atlases: &[Texture2D], tile_id: &str, view: &View, camera: Vec2, x: f32, y: f32, place: &Placement) {
    let Some(frame) = map.pointer("/atlas/mapping").and_then(|v| v.get(tile_id)) else { return };
    let atlas_index = frame.get("atlasIndex").and_then(Value::as_u64).unwrap_or(0) as usize;
    let Some(texture) = atlases.get(atlas_index) else { return };
    let sx = number(frame.get("ax"), 0.0);
    let sy = number(frame.get("ay"), 0.0);
    let sw = number(frame.get("aw"), place.cell_w).max(1.0);
    let sh = number(frame.get("ah"), place.cell_h).max(1.0);
    let scale = place.pixel_scale.unwrap_or_else(|| (place.cell_w / sw).min(place.cell_h / sh));
    let draw_w = sw * scale;
    let draw_h = sh * scale;
    let offset_y = match place.align {
        Align::Center => (place.cell_h - draw_h) * 0.5,
        Align::Bottom => place.cell_h - draw_h,
        Align::Top => 0.0,
    };
    let draw_x = x + (place.cell_w - draw_w) * 0.5;
    let draw_y = y + offset_y;
    let left = view.screen_x(camera.x, draw_x);
    let top = view.screen_y(camera.y, draw_y);
    let right = view.screen_x(camera.x, draw_x + draw_w);
    let bottom = view.screen_y(camera.y, draw_y + draw_h);
    draw_texture_ex(texture, left, top, WHITE, DrawTextureParams {
        dest_size: Some(vec2((right - left).max(1.0), (bottom - top).max(1.0))),
        source: Some(Rect::new(sx, sy, sw, sh)),
        flip_x: place.flip_x,
        flip_y: place.flip_y,
        ..Default::default()
    });
}

// Tile layers: one cell per tile, aligned by the tile's own verticalAlign flag.
fn draw_tile(map: &Value, atlases: &[Texture2D], tile_id: &str, view: &View, camera: Vec2, x: f32, y: f32, tile_size: f32) {
    let align = align_from(map.pointer("/tileFlags")
        .and_then(|flags| flags.get(tile_id))
        .and_then(|flags| flags.get("verticalAlign")));
    draw_sprite(map, atlases, tile_id, view, camera, x, y, &Placement {
        cell_w: tile_size, cell_h: tile_size, pixel_scale: None, align, flip_x: false, flip_y: false,
    });
}

// Entities can be composite: a list of parts placed in tile units (decorations),
// or a base tile with a top tile stacked one cell above it (player, doors). Each
// part is fitted to its own cell, exactly like the HTML renderer, instead of the
// whole composite being squeezed into a single cell.
fn draw_entity(map: &Value, atlases: &[Texture2D], tile_id: Option<&str>, entity_type: Option<&str>, render: Option<&Value>,
               view: &View, camera: Vec2, x: f32, y: f32, tile_size: f32, flip_x: bool) {
    let flip_y = render.and_then(|r| r.get("flipY")).and_then(Value::as_bool).unwrap_or(false);
    let mut align = align_from(render.and_then(|r| r.get("verticalAlign")));
    if flip_y {
        align = match align { Align::Top => Align::Bottom, Align::Bottom => Align::Top, other => other };
    }
    let cell = Placement { cell_w: tile_size, cell_h: tile_size, pixel_scale: None, align, flip_x, flip_y };
    if let Some(parts) = render.and_then(|r| r.get("parts")).and_then(Value::as_array) {
        for part in parts {
            if let Some(part_tile) = string(part.get("tileId")) {
                draw_sprite(map, atlases, part_tile, view, camera,
                    x + number(part.get("x"), 0.0) * tile_size,
                    y + number(part.get("y"), 0.0) * tile_size, &cell);
            }
        }
        return;
    }
    let Some(tile_id) = tile_id else { return };
    // Single-tile decorations keep a fixed pixel size (tile_size / 16 per source
    // pixel) instead of being fitted to the cell, as in the HTML renderer.
    let base = if entity_type == Some("decoration") {
        Placement { pixel_scale: Some(tile_size / 16.0), ..cell }
    } else {
        cell
    };
    draw_sprite(map, atlases, tile_id, view, camera, x, y, &base);
    if let Some(top_tile) = render.and_then(|r| string(r.get("topTileId"))) {
        draw_sprite(map, atlases, top_tile, view, camera, x, y - tile_size, &base);
    }
}

#[macroquad::main(window_conf)]
async fn main() {
    let source = match load_string("map.json").await {
        Ok(source) => source,
        Err(error) => { eprintln!("Could not load map.json: {error}"); return; }
    };
    let map: Value = match serde_json::from_str(&source) {
        Ok(map) => map,
        Err(error) => { eprintln!("Could not parse map.json: {error}"); return; }
    };
    let levels = map.pointer("/project/levels").and_then(Value::as_array).cloned().unwrap_or_default();
    let active_id = string(map.pointer("/project/activeLevelId"));
    let level = levels.iter().find(|level| string(level.get("id")) == active_id)
        .or_else(|| levels.first()).cloned().unwrap_or(Value::Null);
    let tile_size = number(level.get("tileSize"), 32.0).max(1.0);
    let width = number(level.get("width"), 1.0).max(1.0);
    let height = number(level.get("height"), 1.0).max(1.0);

    let mut atlases = Vec::new();
    for (index, _) in map.pointer("/atlas/files").and_then(Value::as_array).into_iter().flatten().enumerate() {
        if let Ok(texture) = load_texture(&format!("atlas_{index}.png")).await {
            texture.set_filter(FilterMode::Nearest);
            atlases.push(texture);
        }
    }
    let mut sim = Simulation::new(&map, &level);
    let player = sim.entities.iter().find(|e| string(e.get("type")) == Some("player") ||
        (string(e.get("type")) == Some("spawnpoint") && string(e.get("subtype")).unwrap_or("").starts_with("player"))).cloned();
    let player_tile = player.as_ref().and_then(|e| string(e.get("tileId"))).map(str::to_owned);
    let player_render = player.as_ref().and_then(|e| e.get("render"));
    // Same fixed-step simulation as the display-free native fixture executable.
    let mut accumulator = 0.0f64;
    let mut jump_pending = false;
    loop {
        accumulator += get_frame_time().min(0.25) as f64;
        jump_pending |= is_key_pressed(KeyCode::Space) || is_key_pressed(KeyCode::Up) || is_key_pressed(KeyCode::W);
        let input = Input {
            left: is_key_down(KeyCode::Left) || is_key_down(KeyCode::A),
            right: is_key_down(KeyCode::Right) || is_key_down(KeyCode::D),
            jump: is_key_down(KeyCode::Space) || is_key_down(KeyCode::Up) || is_key_down(KeyCode::W) || jump_pending,
        };
        while accumulator >= 1.0/60.0 {
            sim.step(&map, &level, input, 1.0/60.0);
            accumulator -= 1.0/60.0;
            jump_pending = false;
        }
        let px = sim.x as f32;
        let py = sim.y as f32;
        let body_w = sim.w as f32;
        let body_h = sim.h as f32;
        let facing_left = sim.facing_left;

        // The camera covers exactly WORLD_VIEWPORT_* world pixels. It is not
        // floored to world pixels: every edge is rounded to the screen pixel grid
        // by View, and flooring here made the player (which the camera follows)
        // wobble by up to one world pixel, i.e. several screen pixels when magnified.
        let camera_x = (px - WORLD_VIEWPORT_WIDTH * 0.5)
            .clamp(0.0, (width * tile_size - WORLD_VIEWPORT_WIDTH).max(0.0));
        let camera_y = (py - WORLD_VIEWPORT_HEIGHT * 0.5)
            .clamp(0.0, (height * tile_size - WORLD_VIEWPORT_HEIGHT).max(0.0));
        let camera = vec2(camera_x, camera_y);
        let view = View::fit_window();

        clear_background(BLACK);
        draw_rectangle(
            view.left, view.top,
            WORLD_VIEWPORT_WIDTH * view.scale, WORLD_VIEWPORT_HEIGHT * view.scale,
            color_from_hex(level.get("bgColor")),
        );
        for layer in level.get("layers").and_then(Value::as_array).into_iter().flatten() {
            if layer.get("visible").and_then(Value::as_bool) == Some(false) ||
                layer.get("type").and_then(Value::as_str) != Some("tile") { continue; }
            let scroll_x = number(layer.get("scrollSpeedX"), 1.0);
            let scroll_y = number(layer.get("scrollSpeedY"), 1.0);
            let layer_offset_x = camera_x * (1.0 - scroll_x);
            let layer_offset_y = camera_y * (1.0 - scroll_y);
            for (row_index, row) in layer.get("data").and_then(Value::as_array).into_iter().flatten().enumerate() {
                for (column_index, cell) in row.as_array().into_iter().flatten().enumerate() {
                    if let Some(tile_id) = cell.as_str() {
                        let x = column_index as f32 * tile_size + layer_offset_x;
                        let y = row_index as f32 * tile_size + layer_offset_y;
                        if x > camera_x - tile_size && y > camera_y - tile_size &&
                            x < camera_x + WORLD_VIEWPORT_WIDTH && y < camera_y + WORLD_VIEWPORT_HEIGHT {
                            draw_tile(&map, &atlases, tile_id, &view, camera, x, y, tile_size);
                        }
                    }
                }
            }
        }
        for (index, entity) in sim.entities.iter().enumerate() {
            if sim.collected[index] || string(entity.get("type")) == Some("spawnpoint") || string(entity.get("type")) == Some("player") { continue; }
            let x = number(entity.get("x"), 0.0) * tile_size;
            let y = number(entity.get("y"), 0.0) * tile_size;
            // Composite entities extend beyond their own cell, so cull with a margin.
            let margin = tile_size * 4.0;
            if x > camera_x - margin && y > camera_y - margin &&
                x < camera_x + WORLD_VIEWPORT_WIDTH + margin && y < camera_y + WORLD_VIEWPORT_HEIGHT + margin {
                draw_entity(&map, &atlases, string(entity.get("tileId")), string(entity.get("type")),
                    entity.get("render"), &view, camera, x, y, tile_size, false);
            }
        }
        if let Some(tile_id) = player_tile.as_deref() {
            // Same placement as the HTML renderer: a tile-sized cell centred on the
            // hitbox with its bottom on the hitbox bottom, plus any stacked top tile.
            let sprite_x = px - (tile_size - body_w) * 0.5;
            let sprite_y = py - (tile_size - body_h);
            draw_entity(&map, &atlases, Some(tile_id), Some("player"), player_render,
                &view, camera, sprite_x, sprite_y, tile_size, facing_left);
        } else {
            let left = view.screen_x(camera_x, px);
            let top = view.screen_y(camera_y, py);
            let right = view.screen_x(camera_x, px + body_w);
            let bottom = view.screen_y(camera_y, py + body_h);
            draw_rectangle(left, top, right - left, bottom - top, YELLOW);
        }

        // Cover the letterbox so nothing outside the world crop is visible.
        let view_right = view.left + WORLD_VIEWPORT_WIDTH * view.scale;
        let view_bottom = view.top + WORLD_VIEWPORT_HEIGHT * view.scale;
        let window_w = screen_width();
        let window_h = screen_height();
        draw_rectangle(0.0, 0.0, window_w, view.top, BLACK);
        draw_rectangle(0.0, view_bottom, window_w, (window_h - view_bottom).max(0.0), BLACK);
        draw_rectangle(0.0, view.top, view.left, view_bottom - view.top, BLACK);
        draw_rectangle(view_right, view.top, (window_w - view_right).max(0.0), view_bottom - view.top, BLACK);
        next_frame().await;
    }
}
`;
}

export function buildRustProjectFiles({ name, format = 'rust', mapData, soundExport, musicExport, loaderSource = '', macroquadLicense = '' }) {
  const wasm = format === 'wasm';
  const crate = crateName(name);
  const resolution = getExportResolution(mapData.project?.exportZoom, mapData.editorZoom);
  const levels = (mapData.project?.levels || []).map(level => ({
    id: level.id,
    name: level.name,
    width: level.width,
    height: level.height,
    tileSize: level.tileSize,
    bgColor: level.bgColor,
    layers: (level.layers || []).map(layer => ({
      type: layer.type,
      visible: layer.visible,
      data: layer.data,
      scrollSpeedX: layer.scrollSpeedX,
      scrollSpeedY: layer.scrollSpeedY
    })),
    entities: (level.entities || []).map(entity => ({
      id: entity.id,
      type: entity.type,
      subtype: entity.subtype,
      x: entity.x,
      y: entity.y,
      tileId: entity.tileId,
      rotation: Number(entity.rotation) || 0,
      render: entityRenderInfo(entity),
      // Pickup effects and checkpoints need authored props as well as obstacles.
      ...(entity.props && typeof entity.props === 'object' ? { props: entity.props } : {})
    }))
  }));
  const runtimeMap = {
    runtimeSchemaVersion: 1,
    project: {
      name: mapData.project?.name || name || 'Game',
      activeLevelId: mapData.project?.activeLevelId || null,
      exportZoom: normalizeExportZoom(mapData.project?.exportZoom),
      editorZoom: resolution.renderScale,
      // Informational copy of the compiled-in window/camera constants so
      // fixtures can check them against the generated source.
      resolution,
      levels
    },
    physics: runtimePhysics(mapData, mapData.project?.levels || []),
    atlas: mapData.atlas,
    tileFlags: mapData.tileFlags || {}
  };
  const files = {
    'Cargo.toml': `[package]\nname = "${crate}"\nversion = "0.1.0"\nedition = "2021"\ndefault-run = "${crate}"\n\n[dependencies]\nmacroquad = "=${MACROQUAD_VERSION}"\nserde_json = "=${SERDE_JSON_VERSION}"\n# Pinned transitive crates: the newest releases need a newer rustc than RUST_TOOLCHAIN.\nfontdue = "=0.9.3"\nttf-parser = "=0.21.1"\n\n[profile.release]\nopt-level = 2\nlto = true\ncodegen-units = 1\n`,
    'rust-toolchain.toml': `[toolchain]\nchannel = "${RUST_TOOLCHAIN}"\ncomponents = ["rustfmt"]\n`,
    'src/main.rs': gameRuntimeSource(resolution),
    'src/simulation.rs': RUST_SIMULATION_SOURCE,
    'src/bin/fixtures.rs': RUST_FIXTURE_SOURCE,
    'map.json': JSON.stringify(runtimeMap, null, 2),
    'sounds.json': JSON.stringify(soundExport?.entries || [], null, 2),
    'music.json': JSON.stringify(musicExport?.entries || [], null, 2),
    'README.md': `# ${name || 'PlatformerStudio Game'}\n\nGenerated by PlatformerStudio using Macroquad ${MACROQUAD_VERSION}.\n\n## Build and run natively\n\nInstall Rust ${RUST_TOOLCHAIN} with rustup, then run 'cargo run --release' from this directory. Cargo downloads the pinned direct dependencies on first build.\n\n## Display\n\nThe camera covers ${resolution.worldWidth}\u00D7${resolution.worldHeight} world pixels and the window opens at ${resolution.renderWidth}\u00D7${resolution.renderHeight} (Export Zoom sets the crop, Map Zoom magnifies it). Resizing the window scales the picture uniformly and letterboxes it; it never shows extra world.\n\n## Controls\n\n- Move: Left/Right or A/D\n- Jump: Space, Up, or W\n\n## Runtime scope\n\nThis partial Rust runtime shares a fixed-step simulation with its native fixture executable. It implements basic movement and pickups, records checkpoint spawns and exit requests, and launches the player from springs. Checkpoint respawn and level switching are not yet implemented. Walk speed, jump and gravity are read from map.json in the editor's 32px reference space and scale with the tile size, matching the HTML export defaults. See EXPORT_LIMITATIONS.md for features that need follow-up parity work.\n\nBundled art/audio retains its source license; see the included license and project credit files.\n`,
    'EXPORT_LIMITATIONS.md': buildExportLimitations(mapData, format, RUST_RUNTIME_SCOPE)
  };
  if (wasm) {
    const aspect = resolution.renderWidth / resolution.renderHeight;
    const wideViewportHeight = (aspect * 100).toFixed(4);
    const tallViewportWidth = (100 / aspect).toFixed(4);
    files['index.html'] = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="${VIEWPORT_META}"><meta name="theme-color" content="#141822"><title>${String(name || 'Platformer Game').replace(/[&<>"']/g, '')}</title><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#141822}body{display:grid;place-items:center}#glcanvas{display:block;width:min(100vw,${wideViewportHeight}vh);height:min(100vh,${tallViewportWidth}vw);aspect-ratio:${resolution.renderWidth}/${resolution.renderHeight};outline:none;touch-action:none}</style></head><body><canvas id="glcanvas" tabindex="1"></canvas><script src="mq_js_bundle.js"></script><script>load("game.wasm");</script></body></html>\n`;
    files['_headers'] = `/*.wasm\n  Content-Type: application/wasm\n`;
    files['.htaccess'] = `AddType application/wasm .wasm\n`;
    files['build-wasm.sh'] = `#!/usr/bin/env sh\nset -eu\nrustup target add wasm32-unknown-unknown\ncargo build --release --target wasm32-unknown-unknown\ncp target/wasm32-unknown-unknown/release/${crate}.wasm game.wasm\nprintf 'Built game.wasm. Serve this directory over HTTP to run index.html.\\n'\n`;
    files['WASM.md'] = `# Browser WebAssembly build\n\nThis archive contains the Rust game source and browser shell. It does not contain a compiled WASM binary because this static editor has no trusted Rust compiler/build service.\n\n1. Install the Rust ${RUST_TOOLCHAIN} toolchain with rustup.\n2. Run 'sh build-wasm.sh'. This installs the wasm32-unknown-unknown target and writes game.wasm.\n3. Serve this directory over HTTP (do not open index.html as a file URL) and visit index.html. The local loader and game data are included.\n\nThe build requires network access to download pinned Cargo dependencies and the Rust target the first time.\n`;
    files['mq_js_bundle.js'] = loaderSource;
    files['licenses/macroquad/LICENSE-MIT.txt'] = macroquadLicense;
    files['licenses/macroquad/UPSTREAM.txt'] = `Source: https://github.com/not-fl3/macroquad/blob/2c60f754b0c0e053f4c5b272fee696fb45e5aca8/js/mq_js_bundle.js\nMacroquad crate: ${MACROQUAD_VERSION}\n`;
  }
  return { crate, files };
}

export const RUST_EXPORT_VERSIONS = Object.freeze({
  runtimeSchemaVersion: 1,
  macroquad: MACROQUAD_VERSION,
  serdeJson: SERDE_JSON_VERSION,
  toolchain: RUST_TOOLCHAIN
});
