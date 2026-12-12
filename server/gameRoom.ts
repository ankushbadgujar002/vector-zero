import type { Server } from 'socket.io';
import {
  DEATH_RACE_DURATION_SEC,
  DEFAULT_SETTINGS,
  GAME_MODE_META,
  GRENADE_COOLDOWN_MS,
  GRENADE_EXPLOSION_RADIUS,
  GRENADE_FUSE_SEC,
  GRENADE_KNOCKBACK,
  GRENADE_MAX_DAMAGE,
  GRENADE_MIN_DAMAGE,
  GRENADE_THROW_SPEED,
  HOT_POTATO_BASE_FUSE,
  HOT_POTATO_DURATION_SEC,
  HOT_POTATO_SPEED_BOOST,
  KOTH_DURATION_SEC,
  KOTH_RELOCATE_SEC,
  KOTH_TARGET_SCORE,
  MAX_ROOM_PLAYERS,
  MAX_TEAM_SIZE,
  MEDKIT_AUTO_RADIUS,
  MEDKIT_HEAL_AMOUNT,
  PICKUP_INTERACT_RADIUS,
  PLAYER_HALF_H,
  PLAYER_HALF_W,
  PLAYER_MAX_GRENADES,
  PLAYER_START_GRENADES,
  ROOM_CODE_ALPHABET,
  SERVER_DT,
  SNAPSHOT_INTERVAL_TICKS,
  SPAWN_INVULN_SEC,
  WEAPONS,
} from '../src/shared/constants.ts';
import {
  cloneMap,
  DEATH_RACE_COURSE,
  getMapById,
  JUNGLE_OUTPOST_MAP,
} from '../src/shared/mapData.ts';
import {
  getEffectiveMaxFuel,
  isPointBlocked,
  pointToSegmentDistance,
  segmentHitsMap,
  segmentHitsPlayer,
  stepGrenadePhysics,
  stepPlayerPhysics,
} from '../src/shared/physics.ts';
import type {
  ArenaMap,
  GameEvent,
  GameMode,
  GameSnapshotPayload,
  HotPotatoState,
  KothSpot,
  KothState,
  LobbyPlayer,
  MatchSettings,
  NetGrenadeState,
  NetLaserState,
  NetPickupState,
  NetPlayerState,
  NetProjectileState,
  PickupType,
  PlayerInputPayload,
  RoomPhase,
  RoomStatePayload,
  Team,
  WeaponId,
} from '../src/shared/types.ts';

interface ServerPlayer {
  id: string;
  nickname: string;
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  fuel: number;
  fuelRegenDelay: number;
  thrusting: boolean;
  grounded: boolean;
  dropThroughTimer: number;
  alive: boolean;
  respawnTimer: number;
  invulnTimer: number;
  teleportCooldown: number;
  bounceCooldown: number;
  hazardTickTimer: number;
  weapons: (WeaponId | null)[];
  activeSlot: number;
  ammo: number[];
  reloading: boolean;
  reloadTimerMs: number;
  reloadTotalMs: number;
  lastFireAt: number;
  grenades: number;
  lastGrenadeAt: number;
  kills: number;
  deaths: number;
  score: number;
  killStreak: number;
  raceRank: number;
  raceProgress: number;
  hasPotato: boolean;
  lastSeq: number;
  input: PlayerInputPayload;
  lastKilledBy?: string;
  lastKilledWeapon?: string;
}

interface ServerProjectile {
  id: number;
  ownerId: string;
  team: Team;
  weapon: WeaponId;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  distanceTraveled: number;
  maxRange: number;
}

interface ServerGrenade {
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

interface ServerPickup {
  id: string;
  x: number;
  y: number;
  type: PickupType;
  active: boolean;
  respawnRemaining: number;
  respawnTotal: number;
}

interface GameRoom {
  code: string;
  phase: RoomPhase;
  mode: GameMode;
  hostId: string;
  players: Map<string, ServerPlayer>;
  selectedMap: ArenaMap; // selected TDM/KOTH/Hot-Potato map
  activeMap: ArenaMap; // actually running map (may be DEATH_RACE_COURSE)
  settings: MatchSettings;
  scores: { red: number; blue: number };
  timeRemainingSec: number;
  matchElapsedSec: number;
  winner: Team | 'draw' | null;
  winnerPlayerId: string | null;
  winnerPlayerName: string | null;
  projectiles: ServerProjectile[];
  grenades: ServerGrenade[];
  pickups: ServerPickup[];
  lasers: NetLaserState[];
  nextEntityId: number;
  tick: number;
  spawnCounter: { red: number; blue: number };
  pendingEvents: GameEvent[];
  // Mini-game states
  koth?: KothState & { spotIndex: number; spots: KothSpot[] };
  hotPotato?: HotPotatoState & { transferCooldown: number };
  raceFinishedCount: number;
}

const RANDOM_SPAWN_POOL: WeaponId[] = ['assault', 'sniper', 'shotgun', 'rocket'];

export function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return 'Trooper';
  const cleaned = raw.replace(/[^\w\s-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Trooper';
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

export function sanitizeSettings(raw: Partial<MatchSettings> | undefined, prev: MatchSettings): MatchSettings {
  if (!raw || typeof raw !== 'object') return prev;
  const clamp = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;

  const validWeapons = new Set(['assault', 'sniper', 'shotgun', 'rocket', 'random']);
  const startingWeapon =
    typeof raw.startingWeapon === 'string' && validWeapons.has(raw.startingWeapon)
      ? (raw.startingWeapon as MatchSettings['startingWeapon'])
      : prev.startingWeapon;

  return {
    gravityScale: Math.round(clamp(raw.gravityScale, 0.2, 2.0, prev.gravityScale) * 100) / 100,
    moveSpeedScale: Math.round(clamp(raw.moveSpeedScale, 0.5, 2.0, prev.moveSpeedScale) * 100) / 100,
    fuelCapacityScale: Math.round(clamp(raw.fuelCapacityScale, 0.5, 2.0, prev.fuelCapacityScale) * 100) / 100,
    infiniteFuel: typeof raw.infiniteFuel === 'boolean' ? raw.infiniteFuel : prev.infiniteFuel,
    fuelRechargeScale: Math.round(clamp(raw.fuelRechargeScale, 0.5, 3.0, prev.fuelRechargeScale) * 100) / 100,
    maxHp: Math.round(clamp(raw.maxHp, 50, 500, prev.maxHp)),
    damageScale: Math.round(clamp(raw.damageScale, 0.5, 10, prev.damageScale) * 100) / 100,
    instantKill: typeof raw.instantKill === 'boolean' ? raw.instantKill : prev.instantKill,
    bulletSpeedScale: Math.round(clamp(raw.bulletSpeedScale, 0.5, 2.0, prev.bulletSpeedScale) * 100) / 100,
    friendlyFire: typeof raw.friendlyFire === 'boolean' ? raw.friendlyFire : prev.friendlyFire,
    startingWeapon,
    killLimit: Math.round(clamp(raw.killLimit, 5, 50, prev.killLimit)),
    matchDurationSec: Math.round(clamp(raw.matchDurationSec, 60, 900, prev.matchDurationSec)),
    respawnDelaySec: Math.round(clamp(raw.respawnDelaySec, 0, 5, prev.respawnDelaySec) * 10) / 10,
    crateRespawnScale: Math.round(clamp(raw.crateRespawnScale, 0.5, 2.0, prev.crateRespawnScale) * 100) / 100,
  };
}

export function sanitizeCustomMap(raw: unknown): ArenaMap | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as ArenaMap;
  if (typeof candidate.name !== 'string' || !Array.isArray(candidate.solids)) return null;
  if (typeof candidate.width !== 'number' || typeof candidate.height !== 'number') return null;

  const width = Math.max(1600, Math.min(6000, Math.round(candidate.width)));
  const height = Math.max(900, Math.min(2800, Math.round(candidate.height)));
  const theme =
    candidate.theme === 'cyber' ||
    candidate.theme === 'volcanic' ||
    candidate.theme === 'orbital' ||
    candidate.theme === 'arctic' ||
    candidate.theme === 'desert' ||
    candidate.theme === 'jungle'
      ? candidate.theme
      : 'jungle';

  const cloned = cloneMap({
    id: typeof candidate.id === 'string' ? candidate.id.slice(0, 48) : `custom_${Date.now()}`,
    name: candidate.name.trim().slice(0, 32) || 'Custom Arena',
    theme,
    width,
    height,
    builtIn: Boolean(candidate.builtIn),
    solids: candidate.solids.slice(0, 240),
    ramps: Array.isArray(candidate.ramps) ? candidate.ramps.slice(0, 60) : [],
    bouncePads: Array.isArray(candidate.bouncePads) ? candidate.bouncePads.slice(0, 40) : [],
    teleporters: Array.isArray(candidate.teleporters) ? candidate.teleporters.slice(0, 24) : [],
    hazards: Array.isArray(candidate.hazards) ? candidate.hazards.slice(0, 32) : [],
    lasers: Array.isArray(candidate.lasers) ? candidate.lasers.slice(0, 32) : [],
    spawns: Array.isArray(candidate.spawns) ? candidate.spawns.slice(0, 32) : [],
    pickups: Array.isArray(candidate.pickups) ? candidate.pickups.slice(0, 48) : [],
    props: Array.isArray(candidate.props) ? candidate.props.slice(0, 160) : [],
    raceStart: candidate.raceStart,
    raceFinish: candidate.raceFinish,
    kothSpots: Array.isArray(candidate.kothSpots) ? candidate.kothSpots.slice(0, 16) : undefined,
  });

  // Guarantee minimum red & blue spawns so matches never softlock
  if (!cloned.spawns.some((s) => s.team === 'red')) {
    cloned.spawns.push({ x: 180, y: Math.min(height - 160, 800), team: 'red' });
  }
  if (!cloned.spawns.some((s) => s.team === 'blue')) {
    cloned.spawns.push({ x: width - 180, y: Math.min(height - 160, 800), team: 'blue' });
  }

  return cloned;
}

export class GameRoomManager {
  private rooms = new Map<string, GameRoom>();
  private socketRoomMap = new Map<string, string>();
  private io: Server;

  constructor(io: Server) {
    this.io = io;
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 200; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  private createInitialPickups(map: ArenaMap, settings: MatchSettings, mode: GameMode): ServerPickup[] {
    if (mode === 'death_race' || mode === 'hot_potato') return [];
    const scale = Math.max(0.5, Math.min(2.0, settings.crateRespawnScale));
    return map.pickups.map((p) => {
      const total = Math.max(3, Math.round(p.respawnSec * scale));
      return {
        id: p.id,
        x: p.x,
        y: p.y,
        type: p.type,
        active: true,
        respawnRemaining: 0,
        respawnTotal: total,
      };
    });
  }

  private countTeam(room: GameRoom, team: Team): number {
    let count = 0;
    for (const player of room.players.values()) {
      if (player.team === team) count++;
    }
    return count;
  }

  private pickBalancedTeam(room: GameRoom): Team {
    const red = this.countTeam(room, 'red');
    const blue = this.countTeam(room, 'blue');
    return red <= blue ? 'red' : 'blue';
  }

  private chooseSpawnPoint(room: GameRoom, team: Team): { x: number; y: number } {
    const map = room.activeMap;
    if (room.mode === 'death_race') {
      const start = map.raceStart ?? { x: 100, y: 760, w: 200, h: 100 };
      const idx = (room.spawnCounter.red + room.spawnCounter.blue) % 4;
      room.spawnCounter[team]++;
      return {
        x: start.x + 50 + idx * 45,
        y: start.y + start.h - 32,
      };
    }

    const candidates =
      room.mode === 'hot_potato'
        ? map.spawns
        : map.spawns.filter((s) => s.team === team);
    const pool = candidates.length > 0 ? candidates : map.spawns;
    if (pool.length === 0) {
      return { x: team === 'red' ? 180 : map.width - 180, y: map.height * 0.5 };
    }

    const enemies = Array.from(room.players.values()).filter(
      (p) => (room.mode === 'hot_potato' || p.team !== team) && p.alive
    );
    if (enemies.length === 0) {
      const idx = room.spawnCounter[team]++ % pool.length;
      return { x: pool[idx].x, y: pool[idx].y };
    }

    let best = pool[0];
    let bestDist = -1;
    const offset = room.spawnCounter[team]++ % pool.length;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[(i + offset) % pool.length];
      let nearestEnemy = Infinity;
      for (const e of enemies) {
        const d = Math.hypot(e.x - c.x, e.y - c.y);
        if (d < nearestEnemy) nearestEnemy = d;
      }
      if (nearestEnemy > bestDist) {
        bestDist = nearestEnemy;
        best = c;
      }
    }
    return { x: best.x, y: best.y };
  }

  private resolveSpawnWeapon(room: GameRoom): WeaponId {
    if (room.mode === 'death_race') return 'pulse';
    if (room.mode === 'hot_potato') return 'tagger';
    const opt = room.settings.startingWeapon;
    if (opt === 'random') {
      return RANDOM_SPAWN_POOL[Math.floor(Math.random() * RANDOM_SPAWN_POOL.length)];
    }
    return opt;
  }

  private spawnPlayer(room: GameRoom, player: ServerPlayer): void {
    const pt = this.chooseSpawnPoint(room, player.team);
    const startWep = this.resolveSpawnWeapon(room);
    const maxFuel = getEffectiveMaxFuel(room.settings);

    player.x = pt.x;
    player.y = pt.y;
    player.vx = 0;
    player.vy = 0;
    player.aimAngle = room.mode === 'death_race' || player.team === 'red' ? 0 : Math.PI;
    player.hp = room.settings.maxHp;
    player.fuel = maxFuel;
    player.fuelRegenDelay = 0;
    player.thrusting = false;
    player.grounded = false;
    player.dropThroughTimer = 0;
    player.alive = true;
    player.respawnTimer = 0;
    player.invulnTimer = room.mode === 'death_race' ? 0.8 : SPAWN_INVULN_SEC;
    player.teleportCooldown = 0;
    player.bounceCooldown = 0;
    player.hazardTickTimer = 0;
    player.weapons = [startWep, null];
    player.activeSlot = 0;
    player.ammo = [WEAPONS[startWep].magSize, 0];
    player.reloading = false;
    player.reloadTimerMs = 0;
    player.reloadTotalMs = 0;
    player.grenades = room.mode === 'death_race' || room.mode === 'hot_potato' ? 0 : PLAYER_START_GRENADES;
    player.killStreak = 0;
    player.lastKilledBy = undefined;
    player.lastKilledWeapon = undefined;
  }

  private createServerPlayer(id: string, nickname: string, team: Team): ServerPlayer {
    return {
      id,
      nickname,
      team,
      x: team === 'red' ? 180 : 2620,
      y: 960,
      vx: 0,
      vy: 0,
      aimAngle: team === 'red' ? 0 : Math.PI,
      hp: DEFAULT_SETTINGS.maxHp,
      fuel: 100,
      fuelRegenDelay: 0,
      thrusting: false,
      grounded: false,
      dropThroughTimer: 0,
      alive: true,
      respawnTimer: 0,
      invulnTimer: 0,
      teleportCooldown: 0,
      bounceCooldown: 0,
      hazardTickTimer: 0,
      weapons: ['assault', null],
      activeSlot: 0,
      ammo: [WEAPONS.assault.magSize, 0],
      reloading: false,
      reloadTimerMs: 0,
      reloadTotalMs: 0,
      lastFireAt: 0,
      grenades: PLAYER_START_GRENADES,
      lastGrenadeAt: 0,
      kills: 0,
      deaths: 0,
      score: 0,
      killStreak: 0,
      raceRank: 0,
      raceProgress: 0,
      hasPotato: false,
      lastSeq: 0,
      input: {
        seq: 0,
        moveX: 0,
        thrust: false,
        dropDown: false,
        aimAngle: team === 'red' ? 0 : Math.PI,
        firing: false,
      },
    };
  }

  private buildRoomState(room: GameRoom): RoomStatePayload {
    const players: LobbyPlayer[] = Array.from(room.players.values()).map((p) => ({
      id: p.id,
      nickname: p.nickname,
      team: p.team,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
      isHost: p.id === room.hostId,
    }));

    return {
      code: room.code,
      phase: room.phase,
      mode: room.mode,
      hostId: room.hostId,
      players,
      scores: { ...room.scores },
      timeRemainingSec: Math.max(0, room.timeRemainingSec),
      killLimit: room.mode === 'koth' ? KOTH_TARGET_SCORE : room.settings.killLimit,
      maxTeamSize: MAX_TEAM_SIZE,
      winner: room.winner,
      winnerPlayerId: room.winnerPlayerId,
      winnerPlayerName: room.winnerPlayerName,
      map: room.phase === 'playing' ? room.activeMap : room.selectedMap,
      settings: { ...room.settings },
    };
  }

  private buildSnapshot(room: GameRoom, now: number): GameSnapshotPayload {
    const maxFuel = getEffectiveMaxFuel(room.settings);
    const players: NetPlayerState[] = [];
    for (const p of room.players.values()) {
      players.push({
        id: p.id,
        nickname: p.nickname,
        team: p.team,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx * 10) / 10,
        vy: Math.round(p.vy * 10) / 10,
        aimAngle: Math.round(p.aimAngle * 1000) / 1000,
        hp: Math.ceil(p.hp),
        maxHp: room.settings.maxHp,
        fuel: Math.round(p.fuel),
        maxFuel: Math.round(maxFuel),
        thrusting: p.thrusting,
        grounded: p.grounded,
        alive: p.alive,
        respawnTimer: Math.max(0, Math.round(p.respawnTimer * 10) / 10),
        invulnTimer: Math.max(0, Math.round(p.invulnTimer * 100) / 100),
        weapons: [p.weapons[0], p.weapons[1]],
        activeSlot: p.activeSlot,
        ammo: [p.ammo[0], p.ammo[1]],
        reloading: p.reloading,
        reloadProgress:
          p.reloading && p.reloadTotalMs > 0
            ? Math.max(0, Math.min(1, 1 - p.reloadTimerMs / p.reloadTotalMs))
            : 0,
        grenades: p.grenades,
        kills: p.kills,
        deaths: p.deaths,
        score: p.score,
        killStreak: p.killStreak,
        raceRank: p.raceRank,
        raceProgress: Math.round(p.raceProgress * 1000) / 1000,
        hasPotato: p.hasPotato,
        lastSeq: p.lastSeq,
        lastKilledBy: p.lastKilledBy,
        lastKilledWeapon: p.lastKilledWeapon,
      });
    }

    const projectiles: NetProjectileState[] = room.projectiles.map((b) => ({
      id: b.id,
      ownerId: b.ownerId,
      team: b.team,
      weapon: b.weapon,
      x: Math.round(b.x * 10) / 10,
      y: Math.round(b.y * 10) / 10,
      prevX: Math.round(b.prevX * 10) / 10,
      prevY: Math.round(b.prevY * 10) / 10,
      vx: Math.round(b.vx),
      vy: Math.round(b.vy),
    }));

    const grenades: NetGrenadeState[] = room.grenades.map((g) => ({
      id: g.id,
      ownerId: g.ownerId,
      team: g.team,
      x: Math.round(g.x * 10) / 10,
      y: Math.round(g.y * 10) / 10,
      vx: Math.round(g.vx),
      vy: Math.round(g.vy),
      fuseRemaining: Math.max(0, Math.round(g.fuseRemaining * 100) / 100),
      maxFuse: g.maxFuse,
      rot: Math.round(g.rot * 100) / 100,
    }));

    const pickups: NetPickupState[] = room.pickups.map((pk) => ({
      id: pk.id,
      x: pk.x,
      y: pk.y,
      type: pk.type,
      active: pk.active,
      respawnRemaining: Math.max(0, Math.round(pk.respawnRemaining * 10) / 10),
      respawnTotal: pk.respawnTotal,
    }));

    return {
      tick: room.tick,
      serverTime: now,
      phase: room.phase,
      mode: room.mode,
      scores: { ...room.scores },
      timeRemainingSec: Math.max(0, Math.round(room.timeRemainingSec * 10) / 10),
      winner: room.winner,
      winnerPlayerId: room.winnerPlayerId,
      winnerPlayerName: room.winnerPlayerName,
      players,
      projectiles,
      grenades,
      pickups,
      lasers: room.lasers,
      koth: room.koth
        ? {
            x: room.koth.x,
            y: room.koth.y,
            r: room.koth.r,
            ownerTeam: room.koth.ownerTeam,
            redScore: Math.round(room.koth.redScore),
            blueScore: Math.round(room.koth.blueScore),
            targetScore: room.koth.targetScore,
            relocateInSec: Math.max(0, Math.round(room.koth.relocateInSec * 10) / 10),
          }
        : undefined,
      hotPotato: room.hotPotato
        ? {
            carrierId: room.hotPotato.carrierId,
            carrierName: room.hotPotato.carrierName,
            fuseRemaining: Math.max(0, Math.round(room.hotPotato.fuseRemaining * 10) / 10),
            maxFuse: room.hotPotato.maxFuse,
            roundNumber: room.hotPotato.roundNumber,
          }
        : undefined,
    };
  }

  private getActiveWeapon(player: ServerPlayer): WeaponId {
    return player.weapons[player.activeSlot] ?? 'assault';
  }

  private startReload(room: GameRoom, player: ServerPlayer): void {
    if (!player.alive || player.reloading) return;
    const weaponId = this.getActiveWeapon(player);
    const spec = WEAPONS[weaponId];
    if (player.ammo[player.activeSlot] >= spec.magSize) return;
    player.reloading = true;
    player.reloadTotalMs = spec.reloadMs;
    player.reloadTimerMs = spec.reloadMs;
    room.pendingEvents.push({ type: 'reloadStart', playerId: player.id });
  }

  private deriveKothSpots(map: ArenaMap): KothSpot[] {
    if (map.kothSpots && map.kothSpots.length > 0) return map.kothSpots;
    // Derive spots cleanly from non-wall platforms near center/flanks
    const spots: KothSpot[] = [];
    const candidates = map.solids.filter(
      (s) => (s.kind === 'platform' || s.kind === 'oneway' || s.kind === 'ground') && s.w >= 180
    );
    candidates.sort((a, b) => Math.abs(a.x + a.w / 2 - map.width / 2) - Math.abs(b.x + b.w / 2 - map.width / 2));
    for (const s of candidates.slice(0, 5)) {
      spots.push({ x: s.x + s.w / 2, y: s.y, r: 98 });
    }
    if (spots.length === 0) {
      spots.push({ x: map.width / 2, y: map.height * 0.65, r: 105 });
    }
    return spots;
  }

  private assignHotPotatoCarrier(room: GameRoom, preferredId?: string, fromId: string | null = null): void {
    if (!room.hotPotato) return;
    const aliveList = Array.from(room.players.values()).filter((p) => p.alive);
    if (aliveList.length === 0) {
      room.hotPotato.carrierId = null;
      room.hotPotato.carrierName = null;
      return;
    }

    for (const p of room.players.values()) p.hasPotato = false;

    const chosen =
      (preferredId ? aliveList.find((p) => p.id === preferredId) : undefined) ??
      aliveList[Math.floor(Math.random() * aliveList.length)];
    chosen.hasPotato = true;
    room.hotPotato.carrierId = chosen.id;
    room.hotPotato.carrierName = chosen.nickname;
    room.hotPotato.transferCooldown = 0.55;

    if (fromId !== chosen.id) {
      room.pendingEvents.push({
        type: 'potatoPass',
        fromId,
        toId: chosen.id,
        toName: chosen.nickname,
        x: chosen.x,
        y: chosen.y - 26,
      });
    }
  }

  private updateLasers(room: GameRoom): void {
    const t = room.matchElapsedSec;
    room.lasers = room.activeMap.lasers.map((l) => {
      const offset = Math.sin(t * l.speed + l.phase) * l.amplitude;
      const dx = l.axis === 'x' ? offset : 0;
      const dy = l.axis === 'y' ? offset : 0;
      const active = l.activePeriodSec
        ? Math.floor(t / l.activePeriodSec) % 2 === 0
        : true;
      return {
        id: l.id,
        x1: Math.round(l.x1 + dx),
        y1: Math.round(l.y1 + dy),
        x2: Math.round(l.x2 + dx),
        y2: Math.round(l.y2 + dy),
        active,
      };
    });
  }

  private applyDamage(
    room: GameRoom,
    target: ServerPlayer,
    attacker: ServerPlayer | undefined,
    rawDamage: number,
    knockX: number,
    knockY: number,
    weaponLabel: string,
    critical: boolean,
    hitX: number,
    hitY: number,
    weaponId?: WeaponId,
    sourceX?: number,
    sourceY?: number
  ): void {
    if (!target.alive || room.phase !== 'playing') return;
    if (target.invulnTimer > 0 && rawDamage < 500) return;

    const isSelf = attacker?.id === target.id;
    if (
      attacker &&
      !isSelf &&
      !room.settings.friendlyFire &&
      room.mode !== 'hot_potato' &&
      attacker.team === target.team
    ) {
      return;
    }

    const originX = sourceX ?? attacker?.x ?? hitX;
    const originY = sourceY ?? attacker?.y ?? hitY;

    target.vx += knockX;
    target.vy += knockY;

    if (rawDamage <= 0) {
      // Non-lethal hit (Knockback Pulse or Paint-Tag)
      room.pendingEvents.push({
        type: 'hit',
        targetId: target.id,
        attackerId: attacker?.id ?? '',
        x: hitX,
        y: hitY,
        amount: 0,
        critical: false,
        weapon: weaponId,
        sourceX: originX,
        sourceY: originY,
      });
      return;
    }

    const scaled = room.settings.instantKill
      ? room.settings.maxHp * 2
      : rawDamage * room.settings.damageScale;
    const damage = Math.max(1, Math.round(isSelf ? scaled * 0.5 : scaled));
    target.hp = Math.max(0, target.hp - damage);

    room.pendingEvents.push({
      type: 'hit',
      targetId: target.id,
      attackerId: attacker?.id ?? '',
      x: hitX,
      y: hitY,
      amount: damage,
      critical,
      weapon: weaponId,
      sourceX: originX,
      sourceY: originY,
    });

    if (target.hp <= 0) {
      target.alive = false;
      target.thrusting = false;
      target.reloading = false;
      target.hasPotato = false;
      target.killStreak = 0;
      target.respawnTimer =
        room.mode === 'hot_potato'
          ? 999
          : room.mode === 'death_race'
          ? 1.1
          : room.settings.respawnDelaySec;
      target.deaths += 1;
      target.lastKilledBy = isSelf ? 'Self' : attacker?.nickname ?? 'Hazard';
      target.lastKilledWeapon = weaponLabel;

      let streak = 0;
      if (attacker && !isSelf && (room.settings.friendlyFire ? attacker.team !== target.team : true)) {
        if (attacker.team !== target.team || room.mode === 'hot_potato') {
          attacker.kills += 1;
          attacker.killStreak += 1;
          attacker.score += 1;
          streak = attacker.killStreak;
          if (room.mode === 'tdm') {
            room.scores[attacker.team] += 1;
          }
        }
      }

      room.pendingEvents.push({
        type: 'kill',
        killerId: attacker?.id ?? target.id,
        killerName: isSelf ? target.nickname : attacker?.nickname ?? 'Hazard',
        killerTeam: attacker?.team ?? target.team,
        victimId: target.id,
        victimName: target.nickname,
        victimTeam: target.team,
        weaponLabel,
        weaponId,
        streak,
        x: target.x,
        y: target.y,
      });

      if (room.mode === 'tdm') {
        if (room.scores.red >= room.settings.killLimit) {
          this.endMatch(room, 'red');
        } else if (room.scores.blue >= room.settings.killLimit) {
          this.endMatch(room, 'blue');
        }
      } else if (room.mode === 'hot_potato') {
        this.checkHotPotatoSurvivor(room);
      }
    }
  }

  private checkHotPotatoSurvivor(room: GameRoom): void {
    const alive = Array.from(room.players.values()).filter((p) => p.alive);
    if (room.players.size >= 2 && alive.length <= 1) {
      const survivor = alive[0];
      if (survivor) {
        survivor.score += 1;
        this.endMatch(room, survivor.team, survivor.id, survivor.nickname);
      } else {
        this.endMatch(room, 'draw');
      }
    } else if (room.players.size === 1 && alive.length === 0) {
      this.endMatch(room, 'draw');
    } else if (room.hotPotato && alive.length > 0 && !alive.some((p) => p.id === room.hotPotato?.carrierId)) {
      room.hotPotato.roundNumber += 1;
      room.hotPotato.fuseRemaining = Math.max(8, HOT_POTATO_BASE_FUSE - room.hotPotato.roundNumber * 1.2);
      room.hotPotato.maxFuse = room.hotPotato.fuseRemaining;
      this.assignHotPotatoCarrier(room);
    }
  }

  private triggerExplosion(
    room: GameRoom,
    x: number,
    y: number,
    radius: number,
    maxDamage: number,
    minDamage: number,
    maxKnockback: number,
    ownerId: string,
    source: 'rocket' | 'grenade' | 'potato'
  ): void {
    room.pendingEvents.push({ type: 'explosion', x, y, radius, source });
    const attacker = room.players.get(ownerId);
    const label =
      source === 'rocket'
        ? 'Rocket Launcher'
        : source === 'potato'
        ? 'Hot-Potato Blast'
        : 'Frag Grenade';

    for (const target of room.players.values()) {
      if (!target.alive) continue;
      const dx = target.x - x;
      const dy = target.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius) continue;

      const falloff = 1 - dist / radius;
      const dmg = minDamage + (maxDamage - minDamage) * falloff;
      const nx = dist > 1 ? dx / dist : 0;
      const ny = dist > 1 ? dy / dist : -1;
      const kb = maxKnockback * (0.35 + 0.65 * falloff);

      this.applyDamage(
        room,
        target,
        attacker,
        dmg,
        nx * kb,
        ny * kb - 90 * falloff,
        label,
        falloff > 0.68,
        target.x,
        target.y - 12,
        source === 'rocket' ? 'rocket' : undefined,
        x,
        y
      );
    }
  }

  public startMatch(room: GameRoom): void {
    room.phase = 'playing';
    room.scores = { red: 0, blue: 0 };
    room.winner = null;
    room.winnerPlayerId = null;
    room.winnerPlayerName = null;
    room.matchElapsedSec = 0;
    room.projectiles = [];
    room.grenades = [];
    room.pendingEvents = [];
    room.spawnCounter = { red: 0, blue: 0 };
    room.raceFinishedCount = 0;

    if (room.mode === 'death_race') {
      room.activeMap = cloneMap(DEATH_RACE_COURSE);
      room.timeRemainingSec = DEATH_RACE_DURATION_SEC;
    } else {
      room.activeMap = cloneMap(room.selectedMap);
      room.timeRemainingSec =
        room.mode === 'tdm'
          ? room.settings.matchDurationSec
          : room.mode === 'hot_potato'
          ? HOT_POTATO_DURATION_SEC
          : KOTH_DURATION_SEC;
    }

    room.pickups = this.createInitialPickups(room.activeMap, room.settings, room.mode);
    this.updateLasers(room);

    if (room.mode === 'koth') {
      const spots = this.deriveKothSpots(room.activeMap);
      room.koth = {
        x: spots[0].x,
        y: spots[0].y,
        r: spots[0].r,
        ownerTeam: null,
        redScore: 0,
        blueScore: 0,
        targetScore: KOTH_TARGET_SCORE,
        relocateInSec: KOTH_RELOCATE_SEC,
        spotIndex: 0,
        spots,
      };
    } else {
      room.koth = undefined;
    }

    if (room.mode === 'hot_potato') {
      room.hotPotato = {
        carrierId: null,
        carrierName: null,
        fuseRemaining: HOT_POTATO_BASE_FUSE,
        maxFuse: HOT_POTATO_BASE_FUSE,
        roundNumber: 1,
        transferCooldown: 0.8,
      };
    } else {
      room.hotPotato = undefined;
    }

    for (const player of room.players.values()) {
      player.kills = 0;
      player.deaths = 0;
      player.score = 0;
      player.raceRank = 0;
      player.raceProgress = 0;
      player.hasPotato = false;
      this.spawnPlayer(room, player);
    }

    if (room.mode === 'hot_potato') {
      this.assignHotPotatoCarrier(room);
    }

    this.io.to(room.code).emit('room:state', this.buildRoomState(room));
    this.io.to(room.code).emit('game:snapshot', this.buildSnapshot(room, Date.now()));
  }

  private endMatch(
    room: GameRoom,
    winner: Team | 'draw',
    winnerPlayerId: string | null = null,
    winnerPlayerName: string | null = null
  ): void {
    if (room.phase === 'ended') return;
    room.phase = 'ended';
    room.winner = winner;
    room.winnerPlayerId = winnerPlayerId;
    room.winnerPlayerName = winnerPlayerName;
    room.projectiles = [];
    room.grenades = [];
    const state = this.buildRoomState(room);
    this.io.to(room.code).emit('room:state', state);
    this.io.to(room.code).emit('match:ended', state);
  }

  private stepRoom(room: GameRoom, now: number): void {
    if (room.phase !== 'playing') return;

    room.tick += 1;
    room.matchElapsedSec += SERVER_DT;
    room.timeRemainingSec = Math.max(0, room.timeRemainingSec - SERVER_DT);

    if (room.timeRemainingSec <= 0) {
      if (room.mode === 'death_race') {
        const sorted = Array.from(room.players.values()).sort(
          (a, b) =>
            (a.raceRank || 999) - (b.raceRank || 999) || b.raceProgress - a.raceProgress
        );
        const top = sorted[0];
        this.endMatch(room, top ? top.team : 'draw', top?.id ?? null, top?.nickname ?? null);
      } else if (room.mode === 'hot_potato') {
        const alive = Array.from(room.players.values()).filter((p) => p.alive);
        const top = alive.length === 1 ? alive[0] : null;
        this.endMatch(room, top ? top.team : 'draw', top?.id ?? null, top?.nickname ?? null);
      } else {
        const winner: Team | 'draw' =
          room.scores.red > room.scores.blue
            ? 'red'
            : room.scores.blue > room.scores.red
            ? 'blue'
            : 'draw';
        this.endMatch(room, winner);
      }
      return;
    }

    this.updateLasers(room);

    // Pickup respawn timers
    for (const pk of room.pickups) {
      if (!pk.active) {
        pk.respawnRemaining -= SERVER_DT;
        if (pk.respawnRemaining <= 0) {
          pk.active = true;
          pk.respawnRemaining = 0;
        }
      }
    }

    // Update players
    for (const p of room.players.values()) {
      if (!p.alive) {
        if (room.mode !== 'hot_potato') {
          p.respawnTimer -= SERVER_DT;
          if (p.respawnTimer <= 0) {
            this.spawnPlayer(room, p);
          }
        }
        continue;
      }

      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - SERVER_DT);
      if (p.teleportCooldown > 0) p.teleportCooldown = Math.max(0, p.teleportCooldown - SERVER_DT);
      if (p.bounceCooldown > 0) p.bounceCooldown = Math.max(0, p.bounceCooldown - SERVER_DT);

      p.aimAngle = p.input.aimAngle;
      p.lastSeq = p.input.seq;

      const speedBoost = p.hasPotato ? HOT_POTATO_SPEED_BOOST : 1.0;
      stepPlayerPhysics(
        p,
        p.input.moveX,
        p.input.thrust,
        SERVER_DT,
        room.activeMap,
        room.settings,
        p.input.dropDown,
        speedBoost
      );

      // Bounce Pads
      if (p.bounceCooldown <= 0) {
        for (const pad of room.activeMap.bouncePads) {
          if (
            p.x + PLAYER_HALF_W >= pad.x - pad.w / 2 &&
            p.x - PLAYER_HALF_W <= pad.x + pad.w / 2 &&
            p.y + PLAYER_HALF_H >= pad.y - 14 &&
            p.y + PLAYER_HALF_H <= pad.y + 18 &&
            p.vy >= -120
          ) {
            p.vy = pad.impulseY;
            if (pad.impulseX) p.vx += pad.impulseX;
            p.grounded = false;
            p.bounceCooldown = 0.28;
            room.pendingEvents.push({ type: 'bounce', playerId: p.id, x: pad.x, y: pad.y });
            break;
          }
        }
      }

      // Paired Teleporters
      if (p.teleportCooldown <= 0) {
        for (const tp of room.activeMap.teleporters) {
          const nearA = Math.hypot(p.x - tp.ax, p.y - (tp.ay - 22)) < 36;
          const nearB = Math.hypot(p.x - tp.bx, p.y - (tp.by - 22)) < 36;
          if (nearA || nearB) {
            const fromX = p.x;
            const fromY = p.y;
            const destX = nearA ? tp.bx : tp.ax;
            const destY = (nearA ? tp.by : tp.ay) - PLAYER_HALF_H - 4;
            p.x = destX;
            p.y = destY;
            p.vx *= 0.6;
            p.vy = Math.min(p.vy, -80);
            p.teleportCooldown = 1.4;
            room.pendingEvents.push({
              type: 'teleport',
              playerId: p.id,
              fromX,
              fromY,
              toX: destX,
              toY: destY,
              color: tp.color,
            });
            break;
          }
        }
      }

      // Hazard Zones (Lava, Acid, Void)
      let inHazardDps = 0;
      let hazardLabel = 'Lava Hazard';
      for (const hz of room.activeMap.hazards) {
        if (
          p.x + PLAYER_HALF_W > hz.x &&
          p.x - PLAYER_HALF_W < hz.x + hz.w &&
          p.y + PLAYER_HALF_H > hz.y &&
          p.y - PLAYER_HALF_H < hz.y + hz.h
        ) {
          inHazardDps = Math.max(inHazardDps, hz.dps);
          hazardLabel = hz.kind === 'void' ? 'Orbital Void' : hz.kind === 'acid' ? 'Toxic Acid' : 'Molten Lava';
        }
      }
      if (inHazardDps > 0) {
        p.hazardTickTimer += SERVER_DT;
        if (p.hazardTickTimer >= 0.25) {
          p.hazardTickTimer = 0;
          const burstDmg = Math.max(6, Math.round(inHazardDps * 0.25));
          p.invulnTimer = 0;
          this.applyDamage(
            room,
            p,
            undefined,
            burstDmg,
            0,
            -260,
            hazardLabel,
            false,
            p.x,
            p.y
          );
          if (!p.alive) continue;
        }
      } else {
        p.hazardTickTimer = 0.2;
      }

      // Moving Laser Hazards
      for (const las of room.lasers) {
        if (!las.active) continue;
        const d = pointToSegmentDistance(p.x, p.y, las.x1, las.y1, las.x2, las.y2);
        if (d < PLAYER_HALF_W + 4) {
          if (room.mode === 'death_race') {
            p.invulnTimer = 0;
            this.applyDamage(
              room,
              p,
              undefined,
              room.settings.maxHp * 2,
              -Math.sign(p.vx || 1) * 280,
              -240,
              'Security Laser',
              true,
              p.x,
              p.y
            );
          } else {
            this.applyDamage(room, p, undefined, 32, -Math.sign(p.vx || 1) * 240, -180, 'Laser Gate', false, p.x, p.y);
          }
          break;
        }
      }
      if (!p.alive) continue;

      // Death-Race Progress & Finish Detection
      if (room.mode === 'death_race') {
        const startX = (room.activeMap.raceStart?.x ?? 180) + 120;
        const finishZone = room.activeMap.raceFinish ?? { x: room.activeMap.width - 280, y: 360, w: 220, h: 180 };
        p.raceProgress = Math.max(0, Math.min(1, (p.x - startX) / Math.max(1, finishZone.x - startX)));

        if (
          p.raceRank === 0 &&
          p.x + PLAYER_HALF_W >= finishZone.x &&
          p.x - PLAYER_HALF_W <= finishZone.x + finishZone.w &&
          p.y + PLAYER_HALF_H >= finishZone.y &&
          p.y - PLAYER_HALF_H <= finishZone.y + finishZone.h
        ) {
          room.raceFinishedCount += 1;
          p.raceRank = room.raceFinishedCount;
          p.raceProgress = 1;
          p.score = Math.max(1, 4 - p.raceRank);
          room.scores[p.team] += p.score;
          room.pendingEvents.push({
            type: 'raceFinish',
            playerId: p.id,
            playerName: p.nickname,
            rank: p.raceRank,
            x: p.x,
            y: p.y - 28,
          });

          const totalPlayers = room.players.size;
          const finishGoal = Math.min(3, totalPlayers);
          if (room.raceFinishedCount >= finishGoal) {
            const firstFinisher = Array.from(room.players.values()).find((x) => x.raceRank === 1) ?? p;
            this.endMatch(room, firstFinisher.team, firstFinisher.id, firstFinisher.nickname);
            return;
          }
        }
      }

      // Reload timer
      if (p.reloading) {
        p.reloadTimerMs -= SERVER_DT * 1000;
        if (p.reloadTimerMs <= 0) {
          const wId = this.getActiveWeapon(p);
          p.ammo[p.activeSlot] = WEAPONS[wId].magSize;
          p.reloading = false;
          p.reloadTimerMs = 0;
        }
      }

      // Firing
      if (p.input.firing && !p.reloading) {
        const wId = this.getActiveWeapon(p);
        const spec = WEAPONS[wId];
        if (now - p.lastFireAt >= spec.fireRateMs) {
          if (p.ammo[p.activeSlot] > 0) {
            p.lastFireAt = now;
            p.ammo[p.activeSlot] -= 1;
            p.invulnTimer = Math.min(p.invulnTimer, 0.15);

            const shoulderX = p.x;
            const shoulderY = p.y - 5;
            const muzzleDist = wId === 'sniper' ? 34 : wId === 'rocket' ? 30 : 25;
            let muzzleX = shoulderX + Math.cos(p.aimAngle) * muzzleDist;
            let muzzleY = shoulderY + Math.sin(p.aimAngle) * muzzleDist;
            if (isPointBlocked(muzzleX, muzzleY, room.activeMap)) {
              muzzleX = shoulderX;
              muzzleY = shoulderY;
            }

            const speedScale = Math.max(0.5, Math.min(2.0, room.settings.bulletSpeedScale));

            for (let i = 0; i < spec.pellets; i++) {
              const spreadOffset = (Math.random() - 0.5) * spec.spread;
              const angle = p.aimAngle + spreadOffset;
              room.projectiles.push({
                id: room.nextEntityId++,
                ownerId: p.id,
                team: p.team,
                weapon: wId,
                x: muzzleX,
                y: muzzleY,
                prevX: muzzleX,
                prevY: muzzleY,
                vx: Math.cos(angle) * spec.projectileSpeed * speedScale,
                vy: Math.sin(angle) * spec.projectileSpeed * speedScale,
                distanceTraveled: 0,
                maxRange: spec.range,
              });
            }

            room.pendingEvents.push({
              type: 'shot',
              playerId: p.id,
              weapon: wId,
              x: muzzleX,
              y: muzzleY,
              angle: p.aimAngle,
            });

            if (p.ammo[p.activeSlot] <= 0) {
              this.startReload(room, p);
            }
          } else {
            this.startReload(room, p);
          }
        }
      }

      // Medkit auto-pickup
      for (const pk of room.pickups) {
        if (!pk.active || pk.type !== 'medkit') continue;
        if (p.hp >= room.settings.maxHp && p.grenades >= PLAYER_MAX_GRENADES) continue;
        const dist = Math.hypot(p.x - pk.x, p.y - (pk.y - 20));
        if (dist <= MEDKIT_AUTO_RADIUS) {
          const beforeHp = p.hp;
          p.hp = Math.min(room.settings.maxHp, p.hp + MEDKIT_HEAL_AMOUNT);
          const healAmount = Math.round(p.hp - beforeHp);
          const grenadeAdded = p.grenades < PLAYER_MAX_GRENADES;
          if (grenadeAdded) p.grenades += 1;
          pk.active = false;
          pk.respawnRemaining = pk.respawnTotal;

          room.pendingEvents.push({
            type: 'pickup',
            playerId: p.id,
            pickupType: 'medkit',
            x: pk.x,
            y: pk.y - 20,
            healAmount,
            grenadeAdded,
          });
        }
      }
    }

    // Hot-Potato Logic (touch transfer + fuse countdown + explosion)
    if (room.mode === 'hot_potato' && room.hotPotato) {
      if (room.hotPotato.transferCooldown > 0) {
        room.hotPotato.transferCooldown = Math.max(0, room.hotPotato.transferCooldown - SERVER_DT);
      }

      const carrier = room.hotPotato.carrierId ? room.players.get(room.hotPotato.carrierId) : undefined;
      if (carrier && carrier.alive) {
        // Touch transfer
        if (room.hotPotato.transferCooldown <= 0) {
          for (const other of room.players.values()) {
            if (!other.alive || other.id === carrier.id) continue;
            if (Math.hypot(other.x - carrier.x, other.y - carrier.y) <= 36) {
              this.assignHotPotatoCarrier(room, other.id, carrier.id);
              break;
            }
          }
        }

        room.hotPotato.fuseRemaining -= SERVER_DT;
        if (room.hotPotato.fuseRemaining <= 0) {
          const boomCarrier = room.hotPotato.carrierId ? room.players.get(room.hotPotato.carrierId) : carrier;
          if (boomCarrier && boomCarrier.alive) {
            boomCarrier.invulnTimer = 0;
            room.pendingEvents.push({
              type: 'explosion',
              x: boomCarrier.x,
              y: boomCarrier.y,
              radius: 170,
              source: 'potato',
            });
            this.applyDamage(
              room,
              boomCarrier,
              undefined,
              room.settings.maxHp * 3,
              0,
              -360,
              'Hot-Potato Blast',
              true,
              boomCarrier.x,
              boomCarrier.y
            );
          }
        }
      } else {
        this.checkHotPotatoSurvivor(room);
      }
    }

    // King of the Hill (KOTH) Capture Logic
    if (room.mode === 'koth' && room.koth) {
      const koth = room.koth;
      koth.relocateInSec -= SERVER_DT;
      if (koth.relocateInSec <= 0) {
        koth.spotIndex = (koth.spotIndex + 1) % koth.spots.length;
        const nextSpot = koth.spots[koth.spotIndex];
        koth.x = nextSpot.x;
        koth.y = nextSpot.y;
        koth.r = nextSpot.r;
        koth.relocateInSec = KOTH_RELOCATE_SEC;
        room.pendingEvents.push({ type: 'kothRelocate', x: koth.x, y: koth.y });
      }

      let redInside = 0;
      let blueInside = 0;
      for (const p of room.players.values()) {
        if (!p.alive) continue;
        const dist = Math.hypot(p.x - koth.x, p.y - (koth.y - 24));
        if (dist <= koth.r) {
          if (p.team === 'red') redInside++;
          else blueInside++;
        }
      }

      if (redInside > 0 && blueInside > 0) {
        koth.ownerTeam = 'contested';
      } else if (redInside > 0) {
        koth.ownerTeam = 'red';
        koth.redScore = Math.min(koth.targetScore, koth.redScore + SERVER_DT * 5);
        room.scores.red = Math.round(koth.redScore);
        if (koth.redScore >= koth.targetScore) {
          this.endMatch(room, 'red');
          return;
        }
      } else if (blueInside > 0) {
        koth.ownerTeam = 'blue';
        koth.blueScore = Math.min(koth.targetScore, koth.blueScore + SERVER_DT * 5);
        room.scores.blue = Math.round(koth.blueScore);
        if (koth.blueScore >= koth.targetScore) {
          this.endMatch(room, 'blue');
          return;
        }
      } else {
        koth.ownerTeam = null;
      }
    }

    // Projectiles update
    for (let i = room.projectiles.length - 1; i >= 0; i--) {
      const b = room.projectiles[i];
      b.prevX = b.x;
      b.prevY = b.y;
      const stepX = b.vx * SERVER_DT;
      const stepY = b.vy * SERVER_DT;
      const nextX = b.x + stepX;
      const nextY = b.y + stepY;
      b.distanceTraveled += Math.hypot(stepX, stepY);

      const spec = WEAPONS[b.weapon];
      const mapHit = segmentHitsMap(b.prevX, b.prevY, nextX, nextY, room.activeMap);
      let wallT = 1;
      let endX = nextX;
      let endY = nextY;
      if (mapHit) {
        const total = Math.hypot(nextX - b.prevX, nextY - b.prevY) || 1;
        wallT = Math.hypot(mapHit.x - b.prevX, mapHit.y - b.prevY) / total;
        endX = mapHit.x;
        endY = mapHit.y;
      }

      let hitPlayer: ServerPlayer | null = null;
      let bestT = wallT;
      let hitX = endX;
      let hitY = endY;

      for (const target of room.players.values()) {
        if (!target.alive || target.id === b.ownerId) continue;
        const allowSameTeam =
          room.settings.friendlyFire || room.mode === 'death_race' || room.mode === 'hot_potato';
        if (!allowSameTeam && target.team === b.team) continue;
        if (target.invulnTimer > 0 && !spec.nonLethal) continue;
        const res = segmentHitsPlayer(
          b.prevX,
          b.prevY,
          endX,
          endY,
          target.x,
          target.y,
          b.weapon === 'rocket' || b.weapon === 'pulse' ? 6 : 2
        );
        if (res.hit) {
          const scaledT = res.t * wallT;
          if (scaledT <= bestT) {
            bestT = scaledT;
            hitPlayer = target;
            hitX = res.x;
            hitY = res.y;
          }
        }
      }

      if (hitPlayer) {
        const attacker = room.players.get(b.ownerId);
        const speed = Math.hypot(b.vx, b.vy) || 1;
        if (b.weapon === 'tagger' && room.mode === 'hot_potato' && room.hotPotato) {
          if (attacker && attacker.id === room.hotPotato.carrierId && room.hotPotato.transferCooldown <= 0) {
            this.assignHotPotatoCarrier(room, hitPlayer.id, attacker.id);
          }
          this.applyDamage(
            room,
            hitPlayer,
            attacker,
            0,
            (b.vx / speed) * spec.knockback,
            (b.vy / speed) * spec.knockback - 60,
            spec.name,
            false,
            hitX,
            hitY,
            'tagger'
          );
        } else if (spec.explosiveRadius > 0) {
          this.triggerExplosion(
            room,
            hitX,
            hitY,
            spec.explosiveRadius,
            spec.damage,
            spec.minSplashDamage,
            spec.knockback,
            b.ownerId,
            'rocket'
          );
        } else {
          const isHeadshot =
            !spec.nonLethal && hitY < hitPlayer.y - 10 && (b.weapon === 'sniper' || b.weapon === 'assault');
          const dmg = spec.nonLethal ? 0 : isHeadshot ? Math.round(spec.damage * 1.25) : spec.damage;
          this.applyDamage(
            room,
            hitPlayer,
            attacker,
            dmg,
            (b.vx / speed) * spec.knockback,
            (b.vy / speed) * spec.knockback - (spec.nonLethal ? 140 : 25),
            spec.name,
            isHeadshot || b.weapon === 'sniper',
            hitX,
            hitY,
            b.weapon
          );
        }
        room.projectiles.splice(i, 1);
        continue;
      }

      if (mapHit) {
        if (spec.explosiveRadius > 0) {
          this.triggerExplosion(
            room,
            mapHit.x,
            mapHit.y,
            spec.explosiveRadius,
            spec.damage,
            spec.minSplashDamage,
            spec.knockback,
            b.ownerId,
            'rocket'
          );
        } else {
          room.pendingEvents.push({
            type: 'bulletImpact',
            x: mapHit.x,
            y: mapHit.y,
            weapon: b.weapon,
          });
        }
        room.projectiles.splice(i, 1);
        continue;
      }

      b.x = nextX;
      b.y = nextY;

      if (
        b.distanceTraveled >= b.maxRange ||
        b.x < 0 ||
        b.x > room.activeMap.width ||
        b.y < 0 ||
        b.y > room.activeMap.height
      ) {
        room.projectiles.splice(i, 1);
      }
    }

    // Grenades update
    for (let i = room.grenades.length - 1; i >= 0; i--) {
      const g = room.grenades[i];
      const bounced = stepGrenadePhysics(g, SERVER_DT, room.activeMap, room.settings.gravityScale);
      if (bounced) {
        room.pendingEvents.push({ type: 'grenadeBounce', x: g.x, y: g.y });
      }
      g.fuseRemaining -= SERVER_DT;
      if (g.fuseRemaining <= 0) {
        this.triggerExplosion(
          room,
          g.x,
          g.y,
          GRENADE_EXPLOSION_RADIUS,
          GRENADE_MAX_DAMAGE,
          GRENADE_MIN_DAMAGE,
          GRENADE_KNOCKBACK,
          g.ownerId,
          'grenade'
        );
        room.grenades.splice(i, 1);
      }
    }

    if (room.pendingEvents.length > 0) {
      this.io.to(room.code).emit('game:events', room.pendingEvents);
      room.pendingEvents = [];
    }

    if (room.tick % SNAPSHOT_INTERVAL_TICKS === 0) {
      this.io.to(room.code).volatile.emit('game:snapshot', this.buildSnapshot(room, now));
    }
  }

  public tickAllRooms(): void {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      this.stepRoom(room, now);
    }
  }

  public removePlayerFromRoom(socketId: string): void {
    const code = this.socketRoomMap.get(socketId);
    if (!code) return;
    this.socketRoomMap.delete(socketId);

    const room = this.rooms.get(code);
    if (!room) return;
    room.players.delete(socketId);

    if (room.players.size === 0) {
      this.rooms.delete(code);
      return;
    }

    if (room.hostId === socketId) {
      const nextHost = room.players.keys().next().value;
      if (nextHost) {
        room.hostId = nextHost;
      }
    }

    if (room.phase === 'playing' && room.mode === 'hot_potato') {
      this.checkHotPotatoSurvivor(room);
    }

    this.io.to(code).emit('room:state', this.buildRoomState(room));
  }

  public attachSocketHandlers(socket: import('socket.io').Socket): void {
    socket.on(
      'room:create',
      (
        payload: { nickname?: string },
        ack?: (res: { ok: boolean; state?: RoomStatePayload; error?: string }) => void
      ) => {
        this.removePlayerFromRoom(socket.id);
        const nickname = sanitizeNickname(payload?.nickname);
        const code = this.generateRoomCode();
        const player = this.createServerPlayer(socket.id, nickname, 'red');
        const defaultMap = cloneMap(JUNGLE_OUTPOST_MAP);
        const room: GameRoom = {
          code,
          phase: 'lobby',
          mode: 'tdm',
          hostId: socket.id,
          players: new Map([[socket.id, player]]),
          selectedMap: defaultMap,
          activeMap: cloneMap(defaultMap),
          settings: { ...DEFAULT_SETTINGS },
          scores: { red: 0, blue: 0 },
          timeRemainingSec: DEFAULT_SETTINGS.matchDurationSec,
          matchElapsedSec: 0,
          winner: null,
          winnerPlayerId: null,
          winnerPlayerName: null,
          projectiles: [],
          grenades: [],
          pickups: this.createInitialPickups(defaultMap, DEFAULT_SETTINGS, 'tdm'),
          lasers: [],
          nextEntityId: 1,
          tick: 0,
          spawnCounter: { red: 0, blue: 0 },
          pendingEvents: [],
          raceFinishedCount: 0,
        };
        this.rooms.set(code, room);
        this.socketRoomMap.set(socket.id, code);
        socket.join(code);
        const state = this.buildRoomState(room);
        socket.emit('room:state', state);
        ack?.({ ok: true, state });
      }
    );

    socket.on(
      'room:join',
      (
        payload: { code?: string; nickname?: string },
        ack?: (res: { ok: boolean; state?: RoomStatePayload; error?: string }) => void
      ) => {
        const code = sanitizeRoomCode(payload?.code);
        if (code.length !== 4) {
          ack?.({ ok: false, error: 'Enter a 4-letter room code.' });
          return;
        }
        const room = this.rooms.get(code);
        if (!room) {
          ack?.({ ok: false, error: `Room ${code} was not found.` });
          return;
        }
        const alreadyInRoom = room.players.has(socket.id);
        if (!alreadyInRoom && room.players.size >= MAX_ROOM_PLAYERS) {
          ack?.({ ok: false, error: 'This room is full (4v4 max).' });
          return;
        }

        if (!alreadyInRoom) {
          this.removePlayerFromRoom(socket.id);
          const nickname = sanitizeNickname(payload?.nickname);
          const team = this.pickBalancedTeam(room);
          const player = this.createServerPlayer(socket.id, nickname, team);
          if (room.phase === 'playing') {
            this.spawnPlayer(room, player);
          }
          room.players.set(socket.id, player);
          this.socketRoomMap.set(socket.id, code);
          socket.join(code);
        }

        const state = this.buildRoomState(room);
        this.io.to(code).emit('room:state', state);
        if (room.phase === 'playing') {
          socket.emit('game:snapshot', this.buildSnapshot(room, Date.now()));
        }
        ack?.({ ok: true, state });
      }
    );

    socket.on('room:switchTeam', (payload: { team?: Team }) => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.phase !== 'lobby') return;
      const targetTeam: Team | null =
        payload?.team === 'red' || payload?.team === 'blue' ? payload.team : null;
      if (!targetTeam) return;
      const player = room.players.get(socket.id);
      if (!player || player.team === targetTeam) return;
      if (this.countTeam(room, targetTeam) >= MAX_TEAM_SIZE) return;
      player.team = targetTeam;
      this.io.to(code).emit('room:state', this.buildRoomState(room));
    });

    socket.on('room:autoBalance', () => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.phase !== 'lobby' || room.hostId !== socket.id) return;
      const list = Array.from(room.players.values());
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      list.forEach((p, idx) => {
        p.team = idx % 2 === 0 ? 'red' : 'blue';
      });
      this.io.to(code).emit('room:state', this.buildRoomState(room));
    });

    socket.on('room:selectMap', (payload: { mapId?: string; customMap?: ArenaMap }) => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.hostId !== socket.id) return;

      let chosen: ArenaMap | null = null;
      if (payload?.customMap) {
        chosen = sanitizeCustomMap(payload.customMap);
      } else if (typeof payload?.mapId === 'string') {
        chosen = cloneMap(getMapById(payload.mapId));
      }
      if (!chosen) return;
      room.selectedMap = chosen;
      if (room.phase === 'lobby') {
        room.activeMap = cloneMap(chosen);
      }
      this.io.to(code).emit('room:state', this.buildRoomState(room));
    });

    socket.on('room:updateSettings', (payload: Partial<MatchSettings>) => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.hostId !== socket.id) return;
      room.settings = sanitizeSettings(payload, room.settings);
      if (room.phase === 'lobby' && room.mode === 'tdm') {
        room.timeRemainingSec = room.settings.matchDurationSec;
      }
      this.io.to(code).emit('room:state', this.buildRoomState(room));
    });

    socket.on('room:setMode', (payload: { mode?: GameMode; autoStart?: boolean }) => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.hostId !== socket.id) return;
      const valid: GameMode[] = ['tdm', 'death_race', 'hot_potato', 'koth'];
      if (!payload?.mode || !valid.includes(payload.mode)) return;

      room.mode = payload.mode;
      if (room.phase === 'lobby') {
        room.timeRemainingSec =
          room.mode === 'tdm'
            ? room.settings.matchDurationSec
            : GAME_MODE_META[room.mode].defaultTimeSec;
        this.io.to(code).emit('room:state', this.buildRoomState(room));
      } else if (payload.autoStart) {
        this.startMatch(room);
      } else {
        room.phase = 'lobby';
        this.io.to(code).emit('room:state', this.buildRoomState(room));
      }
    });

    socket.on('room:start', () => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.hostId !== socket.id || room.phase !== 'lobby') return;
      this.startMatch(room);
    });

    socket.on('room:playAgain', () => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.hostId !== socket.id || room.phase !== 'ended') return;
      this.startMatch(room);
    });

    socket.on('room:backToLobby', () => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.hostId !== socket.id) return;
      room.phase = 'lobby';
      room.winner = null;
      room.winnerPlayerId = null;
      room.winnerPlayerName = null;
      room.projectiles = [];
      room.grenades = [];
      room.timeRemainingSec =
        room.mode === 'tdm'
          ? room.settings.matchDurationSec
          : GAME_MODE_META[room.mode].defaultTimeSec;
      room.scores = { red: 0, blue: 0 };
      this.io.to(code).emit('room:state', this.buildRoomState(room));
    });

    socket.on('room:leave', () => {
      const code = this.socketRoomMap.get(socket.id);
      if (code) {
        socket.leave(code);
        this.removePlayerFromRoom(socket.id);
      }
    });

    socket.on('player:input', (payload: PlayerInputPayload) => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.phase !== 'playing') return;
      const player = room.players.get(socket.id);
      if (!player || !payload) return;
      const seq =
        typeof payload.seq === 'number' && Number.isFinite(payload.seq) ? payload.seq : player.input.seq;
      if (seq < player.input.seq) return;
      player.input = {
        seq,
        moveX: Math.max(-1, Math.min(1, Number.isFinite(payload.moveX) ? payload.moveX : 0)),
        thrust: Boolean(payload.thrust),
        dropDown: Boolean(payload.dropDown),
        aimAngle: Number.isFinite(payload.aimAngle) ? payload.aimAngle : player.aimAngle,
        firing: Boolean(payload.firing),
      };
    });

    socket.on('player:grenade', (payload?: { aimAngle?: number }) => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.phase !== 'playing') return;
      const p = room.players.get(socket.id);
      if (!p || !p.alive || p.grenades <= 0) return;
      const now = Date.now();
      if (now - p.lastGrenadeAt < GRENADE_COOLDOWN_MS) return;

      const angle = Number.isFinite(payload?.aimAngle) ? Number(payload?.aimAngle) : p.aimAngle;
      p.grenades -= 1;
      p.lastGrenadeAt = now;

      let spawnX = p.x + Math.cos(angle) * 20;
      let spawnY = p.y - 6 + Math.sin(angle) * 20;
      if (isPointBlocked(spawnX, spawnY, room.activeMap)) {
        spawnX = p.x;
        spawnY = p.y - 6;
      }

      room.grenades.push({
        id: room.nextEntityId++,
        ownerId: p.id,
        team: p.team,
        x: spawnX,
        y: spawnY,
        vx: Math.cos(angle) * GRENADE_THROW_SPEED + p.vx * 0.35,
        vy: Math.sin(angle) * GRENADE_THROW_SPEED + p.vy * 0.25 - 95,
        fuseRemaining: GRENADE_FUSE_SEC,
        maxFuse: GRENADE_FUSE_SEC,
        rot: 0,
      });

      room.pendingEvents.push({
        type: 'grenadeThrow',
        playerId: p.id,
        x: spawnX,
        y: spawnY,
      });
    });

    socket.on('player:swap', (payload?: { slot?: number }) => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.phase !== 'playing') return;
      const p = room.players.get(socket.id);
      if (!p || !p.alive) return;

      if (payload?.slot === 0 || payload?.slot === 1) {
        if (p.weapons[payload.slot] && p.activeSlot !== payload.slot) {
          p.activeSlot = payload.slot;
          p.reloading = false;
          p.reloadTimerMs = 0;
        }
        return;
      }

      let nearest: ServerPickup | null = null;
      let nearestDist = PICKUP_INTERACT_RADIUS;
      for (const pk of room.pickups) {
        if (!pk.active || pk.type === 'medkit') continue;
        const dist = Math.hypot(p.x - pk.x, p.y - (pk.y - 20));
        if (dist <= nearestDist) {
          nearest = pk;
          nearestDist = dist;
        }
      }

      if (nearest && nearest.type !== 'medkit') {
        const pickedWeapon: WeaponId = nearest.type;
        const spec = WEAPONS[pickedWeapon];
        const existingIdx = p.weapons.indexOf(pickedWeapon);
        if (existingIdx !== -1) {
          p.activeSlot = existingIdx;
          p.ammo[existingIdx] = spec.magSize;
        } else if (p.weapons[1] === null) {
          p.weapons[1] = pickedWeapon;
          p.ammo[1] = spec.magSize;
          p.activeSlot = 1;
        } else {
          p.weapons[p.activeSlot] = pickedWeapon;
          p.ammo[p.activeSlot] = spec.magSize;
        }
        p.reloading = false;
        p.reloadTimerMs = 0;
        nearest.active = false;
        nearest.respawnRemaining = nearest.respawnTotal;

        room.pendingEvents.push({
          type: 'pickup',
          playerId: p.id,
          pickupType: pickedWeapon,
          x: nearest.x,
          y: nearest.y - 20,
        });
        return;
      }

      const otherSlot = p.activeSlot === 0 ? 1 : 0;
      if (p.weapons[otherSlot]) {
        p.activeSlot = otherSlot;
        p.reloading = false;
        p.reloadTimerMs = 0;
      }
    });

    socket.on('player:reload', () => {
      const code = this.socketRoomMap.get(socket.id);
      if (!code) return;
      const room = this.rooms.get(code);
      if (!room || room.phase !== 'playing') return;
      const p = room.players.get(socket.id);
      if (!p) return;
      this.startReload(room, p);
    });

    socket.on('disconnect', () => {
      this.removePlayerFromRoom(socket.id);
    });
  }
}
