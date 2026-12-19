// Shared by preflight and the generated archive; never maintain two limitation lists.
/** @type {Readonly<Record<string, string>>} */
const PARTIAL = Object.freeze({
  player: 'Basic walk/jump, drag and rectangular tile collision are implemented. Ladders, shapes, damage, wrap zones and specialized player modes are not.',
  coin: 'Collection, score and coin count are implemented; item motion, per-frame animation and audio are not.',
  heart: 'Collection and capped healing are implemented; item motion, animation and audio are not.',
  '1up': 'Collection and the life increment are implemented; death/restart policy, animation and audio are not.',
  bomb: 'Collection and inventory counts are implemented; placement, fuse, blast and audio are not.',
  star: 'Collection and duration are implemented; enemy immunity/contact rules and audio are not.',
  spring: 'Player launch, direction, force scaling, compressed bounds and cooldown are implemented. Moving/falling supports, launching other entities, sprite changes and audio are not.',
  save_point: 'Checkpoint activation and spawn coordinates are recorded; death/respawn, persistence, animation and audio are not.',
  bonus_door: 'Exit detection and the requested nextMapId are recorded; level switching, overworld return, cutscenes and finish flow are not.',
  sign_exit: 'Centre-crossing exit detection is implemented; level switching, overworld return, cutscenes and finish flow are not.'
});

export function rustSubtypeMessage(/** @type {string} */ subtype) {
  const partial = PARTIAL[subtype] || (subtype.startsWith('coin_') ? PARTIAL.coin :
    subtype.startsWith('key_') || subtype.startsWith('gem_') || subtype.startsWith('pf_fruit_')
      ? 'Collection, inventory and key flags are implemented; physical item motion, animation and audio are not.' : '');
  return partial ? 'Entity subtype ' + subtype + ' has partial Rust/WASM parity: ' + partial :
    'Entity subtype ' + subtype + ' has no subtype-specific behaviour in the Rust/WASM export; its sprite is static. Generic item collection and ordinary goal overlap may still run according to entity type.';
}

export function rustSubtypeSupport(/** @type {string} */ subtype) {
  return PARTIAL[subtype] || subtype.startsWith('coin_') || subtype.startsWith('key_') ||
    subtype.startsWith('gem_') || subtype.startsWith('pf_fruit_') ? 'partial' : 'unsupported';
}

export const RUST_RUNTIME_SCOPE =
  'This is a partial runtime, not full HTML/Lua parity. The windowed game and headless fixture binary use the same fixed-step simulation. Basic player physics, pickup effects, checkpoint activation, ordinary exit detection and player spring launches are implemented. Entity coordinates use tile units; velocities scale by tileSize / 32.\n\n' +
  'Not implemented: slopes/half-shapes/circles, ladder/chain climbing, specialized player modes, enemies and hazards, damage/death/respawn, moving or physical items, moving supports, gated/delayed doors and flags, level switching and finish flow, audio, per-frame animation, narrative/director/recordings, overworld and persistence, custom scripts, infinite tiling and mobile controls. Checkpoints record a spawn but do not yet respawn the player. Exit detection records nextMapId but does not switch the displayed level. Lava fireballs retain jumpDistance but remain static.\n\n' +
  '## Native verification\n\nRun cargo run --bin fixtures < fixture-input.json to emit a per-frame JSON trace without creating a graphics context. Input is {"map": <map.json object>, "inputs": [{"left": false, "right": true, "jump": false}]}. The step is always 1/60 s. This checks only the supplied scenarios, not full-runtime parity.';
