import type { GameMode, MatchSettings, WeaponId, WeaponSpec } from './types.ts';

export const KILL_LIMIT = 15;
export const MATCH_DURATION_SEC = 180;
export const MAX_TEAM_SIZE = 4;
export const MAX_ROOM_PLAYERS = MAX_TEAM_SIZE * 2;

export const SERVER_TICK_RATE = 60;
export const SERVER_DT = 1 / SERVER_TICK_RATE;
export const SNAPSHOT_INTERVAL_TICKS = 2; // 30Hz snapshots

export const PLAYER_WIDTH = 30;
export const PLAYER_HEIGHT = 48;
export const PLAYER_HALF_W = PLAYER_WIDTH / 2;
export const PLAYER_HALF_H = PLAYER_HEIGHT / 2;

export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_FUEL = 100;
export const PLAYER_START_GRENADES = 2;
export const PLAYER_MAX_GRENADES = 3;

export const GRAVITY = 1080;
export const JETPACK_ACCEL = 1980;
export const MAX_FALL_SPEED = 660;
export const MAX_RISE_SPEED = 520;
export const RUN_SPEED = 350;
export const AIR_MAX_SPEED = 430;
export const GROUND_ACCEL = 2800;
export const GROUND_FRICTION = 2500;
export const AIR_ACCEL = 1760;
export const AIR_DRAG = 1.85;

export const FUEL_DRAIN_PER_SEC = 38;
export const FUEL_REGEN_GROUND = 70;
export const FUEL_REGEN_AIR = 35;
export const FUEL_REGEN_DELAY = 0.26;

export const RESPAWN_DELAY_SEC = 3.0;
export const SPAWN_INVULN_SEC = 1.8;
export const PICKUP_INTERACT_RADIUS = 64;
export const MEDKIT_AUTO_RADIUS = 40;
export const MEDKIT_HEAL_AMOUNT = 50;

export const GRENADE_RADIUS = 7;
export const GRENADE_THROW_SPEED = 690;
export const GRENADE_FUSE_SEC = 1.65;
export const GRENADE_COOLDOWN_MS = 650;
export const GRENADE_EXPLOSION_RADIUS = 160;
export const GRENADE_MAX_DAMAGE = 88;
export const GRENADE_MIN_DAMAGE = 22;
export const GRENADE_KNOCKBACK = 460;

export const KOTH_TARGET_SCORE = 100;
export const KOTH_RELOCATE_SEC = 25;
export const HOT_POTATO_BASE_FUSE = 14;
export const HOT_POTATO_SPEED_BOOST = 1.25;
export const DEATH_RACE_DURATION_SEC = 90;
export const HOT_POTATO_DURATION_SEC = 90;
export const KOTH_DURATION_SEC = 90;

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  assault: {
    id: 'assault',
    name: 'M4 Tactical',
    shortName: 'M4-TAC',
    damage: 16,
    fireRateMs: 128,
    projectileSpeed: 1400,
    pellets: 1,
    spread: 0.038,
    magSize: 30,
    reloadMs: 1450,
    range: 2200,
    explosiveRadius: 0,
    minSplashDamage: 0,
    knockback: 45,
    color: '#fbbf24',
    trailLength: 54,
    recoil: 4,
  },
  sniper: {
    id: 'sniper',
    name: 'M24 Anti-Materiel',
    shortName: 'M24-AM',
    damage: 68,
    fireRateMs: 940,
    projectileSpeed: 2650,
    pellets: 1,
    spread: 0.003,
    magSize: 5,
    reloadMs: 2050,
    range: 4200,
    explosiveRadius: 0,
    minSplashDamage: 0,
    knockback: 185,
    color: '#22d3ee',
    trailLength: 175,
    recoil: 10,
  },
  shotgun: {
    id: 'shotgun',
    name: 'M870 Breacher',
    shortName: 'M870',
    damage: 14,
    fireRateMs: 680,
    projectileSpeed: 1180,
    pellets: 6,
    spread: 0.22,
    magSize: 6,
    reloadMs: 1750,
    range: 760,
    explosiveRadius: 0,
    minSplashDamage: 0,
    knockback: 72,
    color: '#f59e0b',
    trailLength: 40,
    recoil: 9,
  },
  rocket: {
    id: 'rocket',
    name: 'AT-4 Launcher',
    shortName: 'AT-4',
    damage: 90,
    fireRateMs: 1220,
    projectileSpeed: 860,
    pellets: 1,
    spread: 0.012,
    magSize: 3,
    reloadMs: 2350,
    range: 3100,
    explosiveRadius: 150,
    minSplashDamage: 24,
    knockback: 480,
    color: '#ea580c',
    trailLength: 72,
    recoil: 13,
  },
  pulse: {
    id: 'pulse',
    name: 'Kinetic Repulsor',
    shortName: 'KR-1',
    damage: 0,
    fireRateMs: 420,
    projectileSpeed: 1520,
    pellets: 1,
    spread: 0.015,
    magSize: 12,
    reloadMs: 1100,
    range: 1450,
    explosiveRadius: 0,
    minSplashDamage: 0,
    knockback: 540,
    color: '#06b6d4',
    trailLength: 62,
    recoil: 6,
    nonLethal: true,
  },
  tagger: {
    id: 'tagger',
    name: 'Tag Carbine',
    shortName: 'TC-X',
    damage: 0,
    fireRateMs: 280,
    projectileSpeed: 1650,
    pellets: 1,
    spread: 0.01,
    magSize: 16,
    reloadMs: 950,
    range: 1550,
    explosiveRadius: 0,
    minSplashDamage: 0,
    knockback: 180,
    color: '#fb923c',
    trailLength: 52,
    recoil: 4,
    nonLethal: true,
  },
};

export const DEFAULT_SETTINGS: MatchSettings = {
  gravityScale: 1.0,
  moveSpeedScale: 1.0,
  fuelCapacityScale: 1.0,
  infiniteFuel: false,
  fuelRechargeScale: 1.0,
  maxHp: 100,
  damageScale: 1.0,
  instantKill: false,
  bulletSpeedScale: 1.0,
  friendlyFire: false,
  startingWeapon: 'assault',
  killLimit: 15,
  matchDurationSec: 180,
  respawnDelaySec: 3.0,
  crateRespawnScale: 1.0,
};

export interface SettingsPreset {
  id: string;
  label: string;
  description: string;
  settings: MatchSettings;
}

export const SETTINGS_PRESETS: SettingsPreset[] = [
  {
    id: 'standard',
    label: 'Standard',
    description: 'Balanced classic arena rules',
    settings: { ...DEFAULT_SETTINGS },
  },
  {
    id: 'sniper_oneshot',
    label: 'Recon One-Shot',
    description: 'M24-AM spawns, instant lethality, rapid movement',
    settings: {
      ...DEFAULT_SETTINGS,
      startingWeapon: 'sniper',
      instantKill: true,
      damageScale: 10,
      moveSpeedScale: 1.15,
      bulletSpeedScale: 1.35,
      respawnDelaySec: 1.5,
      killLimit: 20,
    },
  },
  {
    id: 'infinite_jetpack',
    label: 'Infinite Thruster Ops',
    description: 'Unlimited fuel, fast crates, high-speed dogfights',
    settings: {
      ...DEFAULT_SETTINGS,
      infiniteFuel: true,
      fuelCapacityScale: 2.0,
      fuelRechargeScale: 3.0,
      moveSpeedScale: 1.25,
      gravityScale: 0.85,
      crateRespawnScale: 0.5,
      killLimit: 25,
    },
  },
  {
    id: 'low_grav_rockets',
    label: 'Low-G Ordnance',
    description: 'Moon gravity with AT-4 Launchers and bonus armor',
    settings: {
      ...DEFAULT_SETTINGS,
      gravityScale: 0.35,
      startingWeapon: 'rocket',
      maxHp: 150,
      infiniteFuel: true,
      bulletSpeedScale: 1.15,
      respawnDelaySec: 2.0,
    },
  },
];

export const GAME_MODE_META: Record<
  GameMode,
  { id: GameMode; name: string; shortName: string; summary: string; defaultTimeSec: number }
> = {
  tdm: {
    id: 'tdm',
    name: 'Team Deathmatch',
    shortName: 'TDM',
    summary: 'Squad combat · First team to kill limit or highest score wins',
    defaultTimeSec: 180,
  },
  death_race: {
    id: 'death_race',
    name: 'Jetpack Death-Race',
    shortName: 'Death-Race',
    summary: 'Race Start to Finish through lasers & bounce pads with Knockback Pulse',
    defaultTimeSec: 90,
  },
  hot_potato: {
    id: 'hot_potato',
    name: 'Grenade Hot-Potato',
    shortName: 'Hot-Potato',
    summary: 'Transfer the ticking bomb by tag or touch · Last standing wins',
    defaultTimeSec: 90,
  },
  koth: {
    id: 'koth',
    name: 'King of the Hill',
    shortName: 'KOTH',
    summary: 'Hold the rotating capture zone uncontested · First team to 100 pts',
    defaultTimeSec: 90,
  },
};

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
