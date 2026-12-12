export type Team = 'red' | 'blue';

export type WeaponId = 'assault' | 'sniper' | 'shotgun' | 'rocket' | 'pulse' | 'tagger';

export type PickupType = 'sniper' | 'shotgun' | 'rocket' | 'medkit';

export type RoomPhase = 'lobby' | 'playing' | 'ended';

export type GameMode = 'tdm' | 'death_race' | 'hot_potato' | 'koth';

export type MapTheme = 'jungle' | 'cyber' | 'volcanic' | 'orbital' | 'arctic' | 'desert';

export type StartingWeaponOption = 'assault' | 'sniper' | 'shotgun' | 'rocket' | 'random';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  damage: number;
  fireRateMs: number;
  projectileSpeed: number;
  pellets: number;
  spread: number;
  magSize: number;
  reloadMs: number;
  range: number;
  explosiveRadius: number;
  minSplashDamage: number;
  knockback: number;
  color: string;
  trailLength: number;
  recoil: number;
  nonLethal?: boolean;
}

export interface SolidRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'ground' | 'wall' | 'platform' | 'oneway' | 'cover' | 'base-red' | 'base-blue' | 'ceiling';
  moss?: boolean;
  hazard?: boolean;
}

export interface Ramp {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  dir: 'up-right' | 'up-left';
  theme: 'neutral' | 'red' | 'blue';
}

export interface BouncePad {
  id: string;
  x: number;
  y: number;
  w: number;
  impulseY: number;
  impulseX?: number;
}

export interface TeleporterPair {
  id: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  color: string;
}

export interface HazardZone {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'lava' | 'acid' | 'void';
  dps: number;
}

export interface LaserHazard {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  axis: 'x' | 'y';
  amplitude: number;
  speed: number;
  phase: number;
  activePeriodSec?: number; // optional pulse on/off
}

export interface RaceZone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface KothSpot {
  x: number;
  y: number;
  r: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
  team: Team;
}

export interface PickupSpawn {
  id: string;
  x: number;
  y: number;
  type: PickupType;
  respawnSec: number;
}

export interface SceneryProp {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'pillar' | 'vine' | 'tree' | 'antenna' | 'crate-bg' | 'lamp' | 'pipe' | 'crystal' | 'asteroid';
  team?: Team;
}

export interface ArenaMap {
  id: string;
  name: string;
  theme: MapTheme;
  width: number;
  height: number;
  builtIn?: boolean;
  solids: SolidRect[];
  ramps: Ramp[];
  bouncePads: BouncePad[];
  teleporters: TeleporterPair[];
  hazards: HazardZone[];
  lasers: LaserHazard[];
  spawns: SpawnPoint[];
  pickups: PickupSpawn[];
  props: SceneryProp[];
  raceStart?: RaceZone;
  raceFinish?: RaceZone;
  kothSpots?: KothSpot[];
}

export interface MatchSettings {
  gravityScale: number; // 0.2 to 2.0
  moveSpeedScale: number; // 0.5 to 2.0
  fuelCapacityScale: number; // 0.5 to 2.0, or 99 for infinite
  infiniteFuel: boolean;
  fuelRechargeScale: number; // 0.5 to 3.0
  maxHp: number; // 50 to 500
  damageScale: number; // 0.5 to 10 (10 = instant kill)
  instantKill: boolean;
  bulletSpeedScale: number; // 0.5 to 2.0
  friendlyFire: boolean;
  startingWeapon: StartingWeaponOption;
  killLimit: number; // 5 to 50
  matchDurationSec: number; // 60 to 900
  respawnDelaySec: number; // 0 to 5
  crateRespawnScale: number; // 0.5 to 2.0
}

export interface LobbyPlayer {
  id: string;
  nickname: string;
  team: Team;
  kills: number;
  deaths: number;
  score: number;
  isHost: boolean;
}

export interface RoomStatePayload {
  code: string;
  phase: RoomPhase;
  mode: GameMode;
  hostId: string;
  players: LobbyPlayer[];
  scores: { red: number; blue: number };
  timeRemainingSec: number;
  killLimit: number;
  maxTeamSize: number;
  winner: Team | 'draw' | null;
  winnerPlayerId?: string | null;
  winnerPlayerName?: string | null;
  map: ArenaMap;
  settings: MatchSettings;
}

export interface PlayerInputPayload {
  seq: number;
  moveX: number; // -1 to 1
  thrust: boolean;
  dropDown: boolean;
  aimAngle: number; // radians
  firing: boolean;
}

export interface NetPlayerState {
  id: string;
  nickname: string;
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  fuel: number;
  maxFuel: number;
  thrusting: boolean;
  grounded: boolean;
  alive: boolean;
  respawnTimer: number;
  invulnTimer: number;
  weapons: (WeaponId | null)[];
  activeSlot: number;
  ammo: number[];
  reloading: boolean;
  reloadProgress: number;
  grenades: number;
  kills: number;
  deaths: number;
  score: number;
  killStreak: number;
  raceRank: number; // 0 = still racing, 1..3 = finished podium
  raceProgress: number; // 0..1
  hasPotato: boolean;
  lastSeq: number;
  lastKilledBy?: string;
  lastKilledWeapon?: string;
}

export interface NetProjectileState {
  id: number;
  ownerId: string;
  team: Team;
  weapon: WeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevX: number;
  prevY: number;
}

export interface NetGrenadeState {
  id: number;
  ownerId: string;
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuseRemaining: number;
  maxFuse: number;
  rot: number;
}

export interface NetPickupState {
  id: string;
  x: number;
  y: number;
  type: PickupType;
  active: boolean;
  respawnRemaining: number;
  respawnTotal: number;
}

export interface NetLaserState {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  active: boolean;
}

export interface KothState {
  x: number;
  y: number;
  r: number;
  ownerTeam: Team | 'contested' | null;
  redScore: number;
  blueScore: number;
  targetScore: number;
  relocateInSec: number;
}

export interface HotPotatoState {
  carrierId: string | null;
  carrierName: string | null;
  fuseRemaining: number;
  maxFuse: number;
  roundNumber: number;
}

export interface GameSnapshotPayload {
  tick: number;
  serverTime: number;
  phase: RoomPhase;
  mode: GameMode;
  scores: { red: number; blue: number };
  timeRemainingSec: number;
  winner: Team | 'draw' | null;
  winnerPlayerId?: string | null;
  winnerPlayerName?: string | null;
  players: NetPlayerState[];
  projectiles: NetProjectileState[];
  grenades: NetGrenadeState[];
  pickups: NetPickupState[];
  lasers: NetLaserState[];
  koth?: KothState;
  hotPotato?: HotPotatoState;
}

export type GameEvent =
  | {
      type: 'shot';
      playerId: string;
      weapon: WeaponId;
      x: number;
      y: number;
      angle: number;
    }
  | {
      type: 'hit';
      targetId: string;
      attackerId: string;
      x: number;
      y: number;
      amount: number;
      critical: boolean;
      weapon?: WeaponId;
      sourceX?: number;
      sourceY?: number;
    }
  | {
      type: 'explosion';
      x: number;
      y: number;
      radius: number;
      source: 'rocket' | 'grenade' | 'potato';
    }
  | {
      type: 'bulletImpact';
      x: number;
      y: number;
      weapon: WeaponId;
    }
  | {
      type: 'kill';
      killerId: string;
      killerName: string;
      killerTeam: Team;
      victimId: string;
      victimName: string;
      victimTeam: Team;
      weaponLabel: string;
      weaponId?: WeaponId;
      streak: number;
      x: number;
      y: number;
    }
  | {
      type: 'pickup';
      playerId: string;
      pickupType: PickupType;
      x: number;
      y: number;
      healAmount?: number;
      grenadeAdded?: boolean;
    }
  | {
      type: 'grenadeThrow';
      playerId: string;
      x: number;
      y: number;
    }
  | {
      type: 'grenadeBounce';
      x: number;
      y: number;
    }
  | {
      type: 'reloadStart';
      playerId: string;
    }
  | {
      type: 'bounce';
      playerId: string;
      x: number;
      y: number;
    }
  | {
      type: 'teleport';
      playerId: string;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      color: string;
    }
  | {
      type: 'potatoPass';
      fromId: string | null;
      toId: string;
      toName: string;
      x: number;
      y: number;
    }
  | {
      type: 'raceFinish';
      playerId: string;
      playerName: string;
      rank: number;
      x: number;
      y: number;
    }
  | {
      type: 'kothRelocate';
      x: number;
      y: number;
    };
