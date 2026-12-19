import { PREPACKAGED_MUSIC } from './music-library.js';

const stomperMusicLicense = PREPACKAGED_MUSIC.find(entry => entry.pack === 'Stomper')?.license;
const forestMusicLicense = PREPACKAGED_MUSIC.find(entry => entry.pack === 'Sunny Land Forest')?.license;
const kenneyMusicJinglesLicense = {
  id: 'kenney-music-jingles',
  label: 'CC0; credit appreciated',
  summary: 'These sound effects are released under Creative Commons Zero (CC0). They may be used in personal and commercial projects. Credit Kenney or www.kenney.nl is appreciated but not required.',
  attribution: 'Music Jingles by Kenney (Kenney.nl).',
  sourcePath: 'SFX/Kenney Music Jingles/License.txt',
  exportPath: 'licenses/sounds/kenney-music-jingles-License.txt'
};
const sidSynthLicense = {
  id: 'sid-synth-cc0',
  label: 'CC0 / Public Domain',
  summary: 'These SID-emulated Synth preset sounds are dedicated to the public domain under Creative Commons Zero (CC0).',
  attribution: 'SID-emulated Synth preset sounds by Raymond Dukes (@RaymondDukes706).',
  sourcePath: 'SFX/SID-Synth/License.txt',
  exportPath: 'licenses/sounds/SID-Synth-License.txt'
};
const sfxForgeLicense = {
  id: 'sfx-forge-50-cc0',
  label: 'CC0 1.0 Universal / Public Domain',
  summary: 'These SFX Forge sound effects are dedicated to the public domain under the Creative Commons Zero (CC0) 1.0 Universal license.',
  attribution: 'SFX Forge sound effects by Raymond Dukes (@RaymondDukes706), CC0.',
  sourcePath: 'SFX/SFX-Forge-50/License.txt',
  exportPath: 'licenses/sounds/SFX-Forge-50-License.txt'
};

const SID_SYNTH_FILES = [
  ['ricochet.ogg', 0.461],
  ['plasma_burst.ogg', 0.560],
  ['laser_beam.ogg', 1.100],
  ['portal_close.ogg', 0.610],
  ['cave_drone.ogg', 3.200],
  ['health_restore.ogg', 0.700],
  ['achievement.ogg', 0.770],
  ['electric_zap.ogg', 0.650],
  ['sci_fi_door.ogg', 0.700],
  ['bird_chirp.ogg', 0.470],
  ['countdown_final.ogg', 0.530],
  ['sonar_ping.ogg', 1.210],
  ['rain_splash.ogg', 1.700],
  ['menu_tick.ogg', 0.261],
  ['footstep.ogg', 0.275],
  ['door_knock.ogg', 1.900],
  ['confirm_beep.ogg', 0.401],
  ['thunder_clap.ogg', 1.010],
  ['cancel_beep.ogg', 0.510],
  ['menu_select.ogg', 0.470],
  ['kick_drum.ogg', 0.501],
  ['bass_stab.ogg', 0.510],
  ['teleport.ogg', 0.650],
  ['grenade_bounce.ogg', 0.351],
  ['snare.ogg', 0.351],
  ['Rushing.ogg', 1.500],
  ['door_creak.ogg', 0.530],
  ['computer_typing.ogg', 0.241],
  ['powerup.ogg', 0.510],
  ['footstep_stone.ogg', 0.292],
  ['menu_back.ogg', 0.470],
  ['campfire_crackle.ogg', 0.450],
  ['Taboonk.ogg', 0.450],
  ['jump.ogg', 0.360],
  ['wooden_crate.ogg', 0.740],
  ['pause_toggle.ogg', 0.271],
  ['glass_shatter.ogg', 0.701],
  ['arrow_shoot.ogg', 0.570],
  ['Snap.ogg', 0.381],
  ['footstep_grass.ogg', 0.271],
  ['power_down.ogg', 1.110],
  ['dial_up_modem.ogg', 2.800],
  ['wind_howl.ogg', 3.200],
  ['level_up.ogg', 0.710],
  ['rocket_thruster.ogg', 1.900],
  ['camera_shutter.ogg', 0.411],
  ['combo_streak.ogg', 0.610],
  ['paper_rustle.ogg', 0.381],
  ['arcade_coin.ogg', 0.390],
  ['synth_pad.ogg', 1.900],
  ['ghostly_moan.ogg', 3.200],
  ['shield_hit.ogg', 0.331],
  ['explosion.ogg', 1.410],
  ['hit_damage.ogg', 0.401],
  ['data_glitch.ogg', 0.450],
  ['potion_drink.ogg', 0.630],
  ['ocean_wave.ogg', 0.501],
  ['rocket_launch.ogg', 1.430],
  ['water_drop.ogg', 0.351],
  ['lead.ogg', 0.610],
  ['coin.ogg', 0.351],
  ['sword_tap.ogg', 0.460],
  ['bubble_pop.ogg', 0.321],
  ['hi_hat.ogg', 0.241],
  ['alert.ogg', 0.890],
  ['shield_break.ogg', 0.581],
  ['game_over.ogg', 1.610],
  ['robot_talk.ogg', 0.810],
  ['engine_rev.ogg', 1.270],
  ['creature_growl.ogg', 0.371],
  ['checkpoint.ogg', 0.750],
  ['Portalesque.ogg', 0.920],
  ['notification.ogg', 0.550],
  ['typewriter_key.ogg', 0.251],
  ['laser_shot.ogg', 0.451],
  ['boss_warning.ogg', 3.200],
  ['sword_parry.ogg', 0.362],
  ['heavy_landing.ogg', 0.650],
  ['shield_activate.ogg', 0.930],
  ['fuse_burn.ogg', 1.080],
  ['alarm.ogg', 1.800],
  ['portal_open.ogg', 0.840],
  ['countdown_tick.ogg', 0.261],
  ['rising_whoosh.ogg', 0.490],
  ['engine_hum.ogg', 1.700],
  ['metal_clang.ogg', 0.321],
  ['tire_skid.ogg', 1.050],
  ['laser_charge.ogg', 0.800],
  ['Boonk.ogg', 0.450],
  ['stone_impact.ogg', 0.624],
  ['heartbeat.ogg', 0.460],
  ['frog_croak.ogg', 0.371],
  ['secret_found.ogg', 0.610],
  ['action.ogg', 0.850]
];
const SFX_FORGE_FILES = [
  ['01-coin.ogg', 0.101],
  ['02-pickup.ogg', 0.198],
  ['03-gem-sparkle.ogg', 0.251],
  ['04-health-up.ogg', 0.405],
  ['05-1up.ogg', 0.610],
  ['06-power-core.ogg', 0.500],
  ['07-checkpoint.ogg', 0.510],
  ['08-quest-clear.ogg', 0.570],
  ['09-menu-open.ogg', 0.144],
  ['10-menu-confirm.ogg', 0.174],
  ['11-menu-cancel.ogg', 0.176],
  ['12-cursor-tick.ogg', 0.066],
  ['13-error-buzz.ogg', 0.290],
  ['14-teleport.ogg', 0.790],
  ['15-portal-open.ogg', 1.180],
  ['16-jump.ogg', 0.250],
  ['17-double-jump.ogg', 0.300],
  ['18-dash.ogg', 0.310],
  ['19-land.ogg', 0.242],
  ['20-bounce.ogg', 0.260],
  ['21-footstep.ogg', 0.111],
  ['22-swoosh.ogg', 0.395],
  ['23-laser.ogg', 0.210],
  ['24-plasma-shot.ogg', 0.228],
  ['25-blaster.ogg', 0.293],
  ['26-charge.ogg', 0.660],
  ['27-impact.ogg', 0.301],
  ['28-slash.ogg', 0.222],
  ['29-critical-hit.ogg', 0.403],
  ['30-enemy-hit.ogg', 0.149],
  ['31-shield-block.ogg', 0.304],
  ['32-explosion.ogg', 0.910],
  ['33-burst.ogg', 0.482],
  ['34-rocket.ogg', 1.330],
  ['35-debris.ogg', 0.773],
  ['36-rumble.ogg', 1.100],
  ['37-alarm.ogg', 0.440],
  ['38-hurt.ogg', 0.295],
  ['39-heal.ogg', 0.800],
  ['40-level-warp.ogg', 0.600],
  ['41-poison.ogg', 0.660],
  ['42-freeze.ogg', 0.560],
  ['43-fire.ogg', 0.680],
  ['44-electric.ogg', 0.391],
  ['45-victory.ogg', 0.890],
  ['46-game-over.ogg', 0.900],
  ['47-countdown.ogg', 0.221],
  ['48-secret-found.ogg', 0.595],
  ['49-chest-open.ogg', 0.560],
  ['50-select.ogg', 0.090]
];
const SUPA_FX_FILES = [
  ['dash-deep.ogg', 0.351],
  ['pickup-warm.ogg', 0.308],
  ['laser-bright.ogg', 0.217],
  ['coin-glitch.ogg', 0.071],
  ['zap-deep.ogg', 0.222],
  ['rumble-glitch.ogg', 0.72],
  ['confirm-warm.ogg', 0.145],
  ['error-punchy.ogg', 0.157],
  ['impact-deep.ogg', 0.413],
  ['break-bright.ogg', 0.392],
  ['pause-glitch.ogg', 0.185],
  ['shield-warm.ogg', 0.636],
  ['jump-punchy.ogg', 0.176],
  ['pickup-punchy.ogg', 0.2],
  ['error-glitch.ogg', 0.155],
  ['explosion-warm.ogg', 1],
  ['powerup-bright.ogg', 0.396],
  ['zap-bright.ogg', 0.152],
  ['pause-deep.ogg', 0.321],
  ['land-warm.ogg', 0.217],
  ['confirm-punchy.ogg', 0.093],
  ['dash-bright.ogg', 0.239],
  ['jump-glitch.ogg', 0.173],
  ['rumble-deep.ogg', 1.295],
  ['plasma-warm.ogg', 0.384],
  ['shield-punchy.ogg', 0.419],
  ['explosion-punchy.ogg', 0.665],
  ['coin-deep.ogg', 0.131],
  ['pause-bright.ogg', 0.229],
  ['impact-bright.ogg', 0.293],
  ['cursor-warm.ogg', 0.071],
  ['error-deep.ogg', 0.271],
  ['confirm-glitch.ogg', 0.082],
  ['shield-glitch.ogg', 0.395],
  ['whoosh-warm.ogg', 0.726],
  ['land-punchy.ogg', 0.144],
  ['pickup-glitch.ogg', 0.187],
  ['rumble-bright.ogg', 0.92],
  ['coin-bright.ogg', 0.091],
  ['heal-warm.ogg', 0.556],
  ['plasma-punchy.ogg', 0.248],
  ['explosion-glitch.ogg', 0.634],
  ['jump-deep.ogg', 0.299],
  ['pickup-deep.ogg', 0.337],
  ['cursor-punchy.ogg', 0.051],
  ['error-bright.ogg', 0.189],
  ['land-glitch.ogg', 0.133],
  ['shield-deep.ogg', 0.694],
  ['whoosh-punchy.ogg', 0.472],
  ['break-warm.ogg', 0.502],
  ['laser-warm.ogg', 0.28],
  ['powerup-warm.ogg', 0.508],
  ['heal-punchy.ogg', 0.362],
  ['confirm-deep.ogg', 0.155],
  ['explosion-deep.ogg', 1.099],
  ['pickup-bright.ogg', 0.243],
  ['jump-bright.ogg', 0.213],
  ['plasma-glitch.ogg', 0.236],
  ['dash-warm.ogg', 0.302],
  ['zap-warm.ogg', 0.192],
  ['cursor-glitch.ogg', 0.051],
  ['whoosh-glitch.ogg', 0.43],
  ['laser-punchy.ogg', 0.185],
  ['land-deep.ogg', 0.237],
  ['shield-bright.ogg', 0.497],
  ['confirm-bright.ogg', 0.114],
  ['impact-warm.ogg', 0.374],
  ['break-punchy.ogg', 0.341],
  ['heal-glitch.ogg', 0.34],
  ['powerup-punchy.ogg', 0.336],
  ['plasma-deep.ogg', 0.424],
  ['pause-warm.ogg', 0.282],
  ['dash-punchy.ogg', 0.207],
  ['explosion-bright.ogg', 0.777],
  ['laser-glitch.ogg', 0.164],
  ['zap-punchy.ogg', 0.131],
  ['cursor-deep.ogg', 0.081],
  ['whoosh-deep.ogg', 0.792],
  ['coin-warm.ogg', 0.121],
  ['rumble-warm.ogg', 1.17],
  ['land-bright.ogg', 0.165],
  ['impact-punchy.ogg', 0.252],
  ['break-glitch.ogg', 0.321],
  ['powerup-glitch.ogg', 0.31],
  ['heal-deep.ogg', 0.602],
  ['plasma-bright.ogg', 0.301],
  ['error-warm.ogg', 0.242],
  ['pause-punchy.ogg', 0.197],
  ['dash-glitch.ogg', 0.195],
  ['zap-glitch.ogg', 0.131],
  ['laser-deep.ogg', 0.299],
  ['cursor-bright.ogg', 0.051],
  ['whoosh-bright.ogg', 0.572],
  ['jump-warm.ogg', 0.27],
  ['coin-punchy.ogg', 0.081],
  ['rumble-punchy.ogg', 0.775],
  ['impact-glitch.ogg', 0.232],
  ['break-deep.ogg', 0.552],
  ['powerup-deep.ogg', 0.556],
  ['heal-bright.ogg', 0.432]
];
const ZFX_FILES = [
  ['world-lever-02.ogg', 1.65],
  ['rpg-heal-01.ogg', 0.52],
  ['puzzle-solve-05.ogg', 0.38],
  ['effect-05.ogg', 0.52],
  ['space-scanner-04.ogg', 1.65],
  ['combat-shield-05.ogg', 0.26],
  ['arcade-pulse-01.ogg', 0.08],
  ['ambience-reactor-03.ogg', 0.08],
  ['movement-dash-01.ogg', 0.38],
  ['step.ogg', 0.1],
  ['nature-gust-03.ogg', 0.38],
  ['space-orbit-03.ogg', 0.52],
  ['alarm.ogg', 0.3],
  ['sports-score-03.ogg', 1.65],
  ['effect-04.ogg', 0.12],
  ['laser.ogg', 0.3],
  ['combat-missile-04.ogg', 1.65],
  ['ui-unlock-05.ogg', 0.95],
  ['ui-tick-03.ogg', 1.65],
  ['world-gate-03.ogg', 0.26],
  ['rpg-chest-03.ogg', 0.26],
  ['puzzle-rotate-02.ogg', 0.18],
  ['arcade-nova-05.ogg', 0.7],
  ['nature-drop-01.ogg', 0.7],
  ['ambience-hum-01.ogg', 0.18],
  ['movement-climb-04.ogg', 0.7],
  ['sports-foul-04.ogg', 0.26],
  ['jump.ogg', 0.4],
  ['stealth-whisper-01.ogg', 0.38],
  ['space-comet-02.ogg', 0.12],
  ['effect-03.ogg', 0.95],
  ['combat-impact-01.ogg', 0.95],
  ['puzzle-reveal-04.ogg', 0.08],
  ['retro-modem-04.ogg', 0.18],
  ['arcade-burst-03.ogg', 1.25],
  ['ui-focus-04.ogg', 0.26],
  ['world-crumble-04.ogg', 0.95],
  ['alert-warning-02.ogg', 0.18],
  ['nature-crackle-04.ogg', 1.25],
  ['sports-crowd-05.ogg', 0.95],
  ['machines-servo-01.ogg', 0.26],
  ['select.ogg', 0.1],
  ['stealth-reveal-05.ogg', 0.08],
  ['vehicles-turbo-04.ogg', 0.38],
  ['arcade-beam-02.ogg', 0.38],
  ['combat-blaster-03.ogg', 0.52],
  ['retro-glitch-03.ogg', 1.25],
  ['hit.ogg', 0.2],
  ['puzzle-place-01.ogg', 1.25],
  ['ui-confirm-01.ogg', 0.12],
  ['stealth-ghost-04.ogg', 0.7],
  ['effect-02.ogg', 0.26],
  ['alert-siren-01.ogg', 1.25],
  ['machines-motor-04.ogg', 0.52],
  ['game-over.ogg', 1.8],
  ['sports-bounce-02.ogg', 0.52],
  ['effect-01.ogg', 1.65],
  ['zap.ogg', 0.25],
  ['coin.ogg', 0.2],
  ['nature-birdcall-05.ogg', 0.18],
  ['vehicles-skid-03.ogg', 0.08],
  ['rpg-status-05.ogg', 0.12],
  ['retro-bonus-05.ogg', 0.7],
  ['puzzle-match-03.ogg', 0.7],
  ['ambience-wind-05.ogg', 1.25],
  ['ui-cancel-02.ogg', 0.52],
  ['alert-signal-05.ogg', 0.38],
  ['movement-roll-03.ogg', 0.18],
  ['stealth-footfall-02.ogg', 1.25],
  ['space-wormhole-05.ogg', 0.26],
  ['machines-hydraulic-02.ogg', 0.95],
  ['rpg-quest-02.ogg', 1.65],
  ['door.ogg', 0.6],
  ['world-switch-01.ogg', 0.52],
  ['explosion.ogg', 1.2],
  ['retro-blip-02.ogg', 0.38],
  ['boop.ogg', 0.1],
  ['vehicles-horn-01.ogg', 0.18],
  ['powerup.ogg', 0.5],
  ['ambience-static-04.ogg', 0.38],
  ['typing.ogg', 0.05],
  ['movement-land-02.ogg', 1.25],
  ['alert-error-03.ogg', 0.7],
  ['stealth-cloak-03.ogg', 0.18],
  ['machines-drone-03.ogg', 0.12],
  ['space-thruster-01.ogg', 0.95],
  ['engine.ogg', 2],
  ['rpg-level-04.ogg', 0.95],
  ['combat-strike-02.ogg', 0.12],
  ['retro-bleep-01.ogg', 0.08],
  ['arcade-vector-04.ogg', 0.18],
  ['world-rustle-05.ogg', 0.12],
  ['vehicles-brake-02.ogg', 0.7],
  ['nature-ripple-02.ogg', 0.08],
  ['ambience-rotor-02.ogg', 0.7],
  ['teleport.ogg', 0.8],
  ['movement-drift-05.ogg', 0.08],
  ['alert-beacon-04.ogg', 0.08],
  ['sports-whistle-01.ogg', 0.12],
  ['machines-console-05.ogg', 1.65]
];
const formatSfxName = (/** @type {any} */ filename) => filename
  .replace(/\.[^.]+$/, '')
  .replace(/[_-]+/g, ' ')
  .replace(/\b\w/g, (/** @type {any} */ letter) => letter.toUpperCase());

// Keep the source pack's five category folders while presenting it as one
// optional library in the Sound screen.
const KENNEY_JINGLE_GROUPS = [
  {
    prefix: 'NES',
    label: '8-Bit',
    folder: '8-Bit jingles',
    durations: [1.758, 0.408, 0.391, 0.604, 0.604, 0.906, 0.799, 0.746, 0.621, 0.444, 0.408, 0.835, 0.852, 1.048, 0.373, 0.426, 0.515]
  },
  {
    prefix: 'HIT',
    label: 'Hit',
    folder: 'Hit jingles',
    durations: [0.284, 0.506, 0.524, 0.746, 0.639, 0.613, 0.515, 0.284, 0.284, 0.746, 0.746, 0.959, 0.275, 0.293, 0.417, 1.163, 0.293]
  },
  {
    prefix: 'PIZZI',
    label: 'Pizzicato',
    folder: 'Pizzicato jingles',
    durations: [0.494, 1.002, 0.956, 1.147, 0.564, 0.536, 0.690, 1.324, 0.569, 0.569, 0.797, 0.793, 0.993, 0.881, 0.923, 0.811, 0.462]
  },
  {
    prefix: 'SAX',
    label: 'Sax',
    folder: 'Sax jingles',
    durations: [0.391, 0.888, 0.870, 1.119, 0.391, 0.462, 0.515, 1.740, 0.391, 0.373, 0.639, 0.621, 0.852, 0.781, 0.746, 0.604, 0.408]
  },
  {
    prefix: 'STEEL',
    label: 'Steel',
    folder: 'Steel jingles',
    durations: [0.933, 1.375, 1.387, 1.387, 0.909, 0.945, 1.375, 1.555, 0.801, 0.586, 0.909, 0.825, 1.256, 1.052, 1.375, 0.945, 0.909]
  }
];

const SFX_DEFINITIONS = [
  { prefix: 'stomper', folder: 'SFX/Stomper', pack: 'Stomper Asset Pack', license: stomperMusicLicense, files: [
    ['door.wav', 'Door', 1.5],
    ['hurt.wav', 'Hurt', 0.185],
    ['jump.wav', 'Jump', 0.265],
    ['enemy_death.wav', 'Enemy Death', 0.566],
    ['pick.wav', 'Pick Up', 0.557],
    ['hit.wav', 'Hit', 0.257],
    ['attack.wav', 'Attack', 0.696],
    ['stomp.wav', 'Stomp', 0.413]
  ]},
  { prefix: 'sunny-land-forest', folder: 'SFX/Forest', pack: 'Sunny Land Forest Assets', license: forestMusicLicense, files: [
    ['jump.ogg', 'Jump', 0.3],
    ['chest.ogg', 'Chest', 0.7],
    ['carrot.ogg', 'Carrot', 0.35],
    ['star.ogg', 'Star', 0.8],
    ['hurt.ogg', 'Hurt', 0.25],
    ['enemy-death.ogg', 'Enemy Death', 0.6]
  ]},
  { prefix: 'kenney-music-jingles', folder: 'SFX/Kenney Music Jingles', pack: 'Kenney Music Jingles', license: kenneyMusicJinglesLicense, files: KENNEY_JINGLE_GROUPS.flatMap(group =>
    group.durations.map((duration, index) => {
      const number = String(index).padStart(2, '0');
      return [
        `${group.folder}/jingles_${group.prefix}${number}.ogg`,
        `${group.label} ${number}`,
        duration
      ];
    })
  )},
  { prefix: 'sid-synth', folder: 'SFX/SID-Synth', pack: 'SID-Synth', license: sidSynthLicense, files: SID_SYNTH_FILES.map(([filename, duration]) => [
    filename,
    formatSfxName(filename),
    duration
  ])},
  { prefix: 'sfx-forge-50', folder: 'SFX/SFX-Forge-50', pack: 'SFX Forge', license: sfxForgeLicense, files: SFX_FORGE_FILES.map(([filename, duration]) => [
    filename,
    formatSfxName(String(filename).replace(/^\d+-/, '')),
    duration
  ])},
  {
    prefix: 'supa-fx',
    folder: 'SFX/SUPA FX Library',
    pack: 'SUPA FX Library',
    license: {
      id: 'supa-fx-cc0',
      label: 'CC0 1.0 Universal / Public Domain',
      summary: 'These SUPA FX Library sound effects are dedicated to the public domain under Creative Commons Zero (CC0) 1.0 Universal.',
      attribution: 'SUPA FX Library, CC0.',
      sourcePath: 'SFX/SUPA FX Library/License.txt',
      exportPath: 'licenses/sounds/SUPA-FX-Library-License.txt'
    },
    files: SUPA_FX_FILES.map(([filename, duration]) => [
      filename,
      formatSfxName(filename),
      duration
    ])
  },
  {
    prefix: 'zfx',
    folder: 'SFX/ZFX Library',
    pack: 'ZFX Library',
    license: {
      id: 'zfx-cc0',
      label: 'CC0 1.0 Universal / Public Domain',
      summary: 'These ZFX Library sound effects are dedicated to the public domain under Creative Commons Zero (CC0) 1.0 Universal.',
      attribution: 'ZFX Library, CC0.',
      sourcePath: 'SFX/ZFX Library/License.txt',
      exportPath: 'licenses/sounds/ZFX-Library-License.txt'
    },
    files: ZFX_FILES.map(([filename, duration]) => [
      filename,
      formatSfxName(filename),
      duration
    ])
  }
];

function createSfxDefinition(/** @type {any} */ { prefix, folder, pack, license, files: definition }) {
  const [filename, name, duration] = definition;
  const assetPath = `${folder}/${filename}`;
  const mimeType = filename.toLowerCase().endsWith('.ogg') ? 'audio/ogg' : 'audio/wav';
  const exportPath = license?.exportPath || (pack === 'Sunny Land Forest Assets'
    ? 'licenses/sounds/public-license-other-ansimuz-asset-packs.pdf'
    : 'licenses/sounds/public-license-Stomper-Asset-Files.txt');
  return {
    id: `builtin-sfx-${prefix}-${filename
      .replace(/\.[^.]+$/i, '')
      .replace(/[^a-z0-9_-]+/gi, '-')}`,
    name,
    type: 'sound',
    wave: 'sampler',
    sampleData: assetPath,
    assetPath,
    mimeType,
    prepackaged: true,
    pack,
    license: license ? {
      ...license,
      exportPath
    } : {
      id: pack === 'Sunny Land Forest Assets' ? 'ansimuz-other-packs' : 'ansimuz-stomper',
      label: 'Free to use; credit appreciated',
      summary: 'Personal and commercial use is allowed. Credit is not required, but appreciated.',
      attribution: 'Artwork/audio pack by Luis Zuno (@ansimuz).',
      sourcePath: pack === 'Sunny Land Forest Assets'
        ? 'assets/licenses/ansimuz/public-license-other-ansimuz-asset-packs.pdf'
        : 'assets/licenses/ansimuz/public-license-Stomper-Asset-Files.txt',
      exportPath
    },
    duration,
    volume: 0.8,
    attack: 0.005,
    decay: 0.02,
    sustain: 1,
    release: Math.min(0.04, duration / 4),
    freq: 440,
    freqEnd: 440,
    loop: false,
    assignedTo: ''
  };
}

export const PREPACKAGED_SFX = SFX_DEFINITIONS.flatMap(library =>
  library.files.map(definition => createSfxDefinition({ ...library, files: definition }))
);

export function getPrepackagedSfx() {
  return PREPACKAGED_SFX.map(entry => ({
    ...entry,
    license: entry.license ? {
      ...entry.license,
      additionalSourcePaths: [...(entry.license.additionalSourcePaths || [])],
      additionalExportPaths: [...(entry.license.additionalExportPaths || [])]
    } : undefined
  }));
}

/**
 * Refresh pre-packaged SFX metadata in restored projects. This also migrates
 * the old uploads/*.wav paths so projects that already added a sample keep
 * working after the library assets move into SFX/Stomper/.
 */
export function ensurePrepackagedSfx(/** @type {any} */ state, /** @type {any} */ commit, /** @type {any} */ events) {
  const catalog = getPrepackagedSfx();
  const byId = new Map(catalog.map(entry => [entry.id, entry]));
  const byOldPath = new Map(catalog.map(entry => [
    `uploads/${entry.assetPath.split('/').pop()}`,
    entry
  ]));
  let changed = false;
  const sounds = (state.sounds || []).map((/** @type {any} */ entry) => {
    if (!entry?.prepackaged) return entry;
    const catalogEntry = byId.get(entry.id) ||
      byOldPath.get(entry.assetPath) ||
      byOldPath.get(entry.sampleData);
    if (!catalogEntry) return entry;
    const sampleIsOldPath = entry.sampleData === `uploads/${catalogEntry.assetPath.split('/').pop()}`;
    const updated = {
      ...entry,
      assetPath: catalogEntry.assetPath,
      sampleData: sampleIsOldPath ? catalogEntry.sampleData : entry.sampleData,
      mimeType: catalogEntry.mimeType,
      pack: catalogEntry.pack,
      license: catalogEntry.license ? { ...catalogEntry.license } : entry.license
    };
    if (JSON.stringify(entry) !== JSON.stringify(updated)) changed = true;
    return updated;
  });
  if (!changed) return false;
  commit('SOUND_UPDATE', sounds, false);
  events?.emit('map-changed');
  return true;
}
