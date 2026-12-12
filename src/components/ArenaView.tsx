import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bomb,
  Gamepad2,
  LogOut,
  Radar,
  Trophy,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';
import { soundEngine } from '../game/audio.ts';
import { ArenaRenderer, findNearbyWeaponPickup, type RenderContextState } from '../game/renderer.ts';
import {
  GRENADE_FUSE_SEC,
  GRENADE_THROW_SPEED,
  HOT_POTATO_SPEED_BOOST,
  MEDKIT_AUTO_RADIUS,
  MEDKIT_HEAL_AMOUNT,
  PICKUP_INTERACT_RADIUS,
  PLAYER_HALF_H,
  PLAYER_HALF_W,
  PLAYER_MAX_GRENADES,
  WEAPONS,
} from '../shared/constants.ts';
import {
  getEffectiveMaxFuel,
  isPointBlocked,
  segmentHitsMap,
  stepGrenadePhysics,
  stepPlayerPhysics,
} from '../shared/physics.ts';
import type {
  ArenaMap,
  GameEvent,
  GameMode,
  GameSnapshotPayload,
  HotPotatoState,
  KothState,
  NetGrenadeState,
  NetPickupState,
  NetPlayerState,
  NetProjectileState,
  RoomStatePayload,
  Team,
  WeaponId,
} from '../shared/types.ts';
import { ScoreboardModal, type ScoreRow } from './ScoreboardModal.tsx';
import { TouchControls } from './TouchControls.tsx';

interface ArenaViewProps {
  socket?: Socket | null;
  soloTestMap?: ArenaMap;
  room: RoomStatePayload;
  localPlayerId: string;
  initialSnapshot: GameSnapshotPayload | null;
  onPlayAgain: () => void;
  onSwitchMode?: (mode: GameMode) => void;
  onBackToLobby: () => void;
  onLeaveRoom: () => void;
}

interface KillFeedEntry {
  id: number;
  killerName: string;
  killerTeam: Team;
  victimName: string;
  victimTeam: Team;
  weaponId?: WeaponId;
  weaponLabel: string;
  selfKill: boolean;
  expiresAt: number;
}

interface HudState {
  scores: { red: number; blue: number };
  timeRemainingSec: number;
  hp: number;
  maxHp: number;
  fuel: number;
  maxFuel: number;
  infiniteFuel: boolean;
  alive: boolean;
  respawnTimer: number;
  lastKilledBy?: string;
  lastKilledWeapon?: string;
  weapons: (WeaponId | null)[];
  activeSlot: number;
  ammo: number[];
  reloading: boolean;
  grenades: number;
  canPickUp: boolean;
  hasPotato: boolean;
  raceProgress: number;
  raceRank: number;
  koth?: KothState;
  hotPotato?: HotPotatoState;
  hostileCount: number;
  crateCount: number;
  rows: ScoreRow[];
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches
  );
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

const WeaponSilhouette: React.FC<{ weapon: WeaponId }> = ({ weapon }) => {
  switch (weapon) {
    case 'sniper':
      return (
        <svg viewBox="0 0 96 28" className="w-20 h-6 text-cyan-300" fill="currentColor" aria-hidden="true">
          <rect x="4" y="13" width="48" height="6" rx="1" />
          <rect x="52" y="14.5" width="36" height="2.6" />
          <rect x="86" y="13" width="6" height="5.5" />
          <rect x="20" y="7" width="24" height="4.5" rx="1" opacity="0.85" />
          <rect x="2" y="13" width="10" height="9" />
          <rect x="28" y="19" width="7" height="6" />
        </svg>
      );
    case 'shotgun':
      return (
        <svg viewBox="0 0 88 28" className="w-18 h-6 text-amber-400" fill="currentColor" aria-hidden="true">
          <path d="M4 15 L16 13 L50 13 L50 18 L18 18 L8 23 L4 21 Z" />
          <rect x="50" y="13.5" width="30" height="3" />
          <rect x="52" y="17.5" width="18" height="3.5" opacity="0.85" />
          <rect x="24" y="18" width="6" height="6" />
        </svg>
      );
    case 'rocket':
      return (
        <svg viewBox="0 0 92 28" className="w-20 h-6 text-orange-400" fill="currentColor" aria-hidden="true">
          <rect x="10" y="9" width="64" height="10" rx="1.5" />
          <rect x="4" y="7.5" width="6" height="13" />
          <polygon points="74,9 87,14 74,19" />
          <rect x="28" y="19" width="7" height="6" />
          <rect x="46" y="19" width="6" height="5" />
        </svg>
      );
    case 'pulse':
      return (
        <svg viewBox="0 0 88 28" className="w-18 h-6 text-cyan-400" fill="currentColor" aria-hidden="true">
          <rect x="10" y="11" width="46" height="8" rx="1.5" />
          <rect x="56" y="8" width="12" height="14" rx="1" />
          <rect x="70" y="11" width="6" height="8" opacity="0.7" />
          <rect x="20" y="19" width="8" height="6" />
        </svg>
      );
    case 'tagger':
      return (
        <svg viewBox="0 0 88 28" className="w-18 h-6 text-orange-300" fill="currentColor" aria-hidden="true">
          <rect x="12" y="12" width="44" height="7" rx="1" />
          <rect x="56" y="14" width="16" height="3" />
          <rect x="28" y="6" width="12" height="5" opacity="0.85" />
          <rect x="24" y="19" width="7" height="6" />
        </svg>
      );
    case 'assault':
    default:
      return (
        <svg viewBox="0 0 88 28" className="w-18 h-6 text-amber-300" fill="currentColor" aria-hidden="true">
          <rect x="6" y="12.5" width="12" height="7" />
          <rect x="18" y="11.5" width="38" height="6.5" rx="1" />
          <rect x="56" y="13.2" width="22" height="2.8" />
          <rect x="30" y="7.5" width="12" height="3.2" opacity="0.85" />
          <polygon points="36,18 42,18 44,26 38,26" />
          <rect x="22" y="18" width="6" height="6" />
        </svg>
      );
  }
};

const KillFeedWeaponIcon: React.FC<{ weaponId?: WeaponId; weaponLabel: string }> = ({
  weaponId,
  weaponLabel,
}) => {
  if (weaponId === 'sniper') {
    return (
      <svg viewBox="0 0 28 10" className="w-5 h-2.5 text-cyan-300 shrink-0" fill="currentColor" aria-hidden="true">
        <rect x="1" y="4" width="14" height="3" />
        <rect x="15" y="4.8" width="12" height="1.4" />
        <rect x="6" y="1.5" width="8" height="2" opacity="0.85" />
      </svg>
    );
  }
  if (weaponId === 'shotgun') {
    return (
      <svg viewBox="0 0 28 10" className="w-5 h-2.5 text-amber-400 shrink-0" fill="currentColor" aria-hidden="true">
        <path d="M1 5 L5 4 L17 4 L17 6.5 L6 6.5 L2 9 Z" />
        <rect x="17" y="4.2" width="9" height="1.5" />
      </svg>
    );
  }
  if (weaponId === 'rocket') {
    return (
      <svg viewBox="0 0 28 10" className="w-5 h-2.5 text-orange-400 shrink-0" fill="currentColor" aria-hidden="true">
        <rect x="3" y="3" width="18" height="4" />
        <polygon points="21,3 26,5 21,7" />
        <rect x="1" y="2" width="2" height="6" />
      </svg>
    );
  }
  if (weaponId === 'pulse') {
    return (
      <svg viewBox="0 0 28 10" className="w-5 h-2.5 text-cyan-300 shrink-0" fill="currentColor" aria-hidden="true">
        <rect x="3" y="3.5" width="14" height="3.5" />
        <rect x="17" y="2.5" width="5" height="5.5" />
      </svg>
    );
  }
  if (weaponId === 'assault' || weaponId === 'tagger') {
    return (
      <svg viewBox="0 0 28 10" className="w-5 h-2.5 text-amber-300 shrink-0" fill="currentColor" aria-hidden="true">
        <rect x="2" y="4" width="14" height="3" />
        <rect x="16" y="4.7" width="9" height="1.4" />
        <polygon points="10,7 12.5,7 13.5,9.5 11,9.5" />
      </svg>
    );
  }
  if (weaponLabel.toLowerCase().includes('grenade') || weaponLabel.toLowerCase().includes('bomb')) {
    return <Bomb className="w-3 h-3 text-amber-400 shrink-0" />;
  }
  return (
    <svg viewBox="0 0 16 10" className="w-3.5 h-2.5 text-red-400 shrink-0" fill="currentColor" aria-hidden="true">
      <polygon points="8,1 14,9 2,9" />
    </svg>
  );
};

export const ArenaView: React.FC<ArenaViewProps> = ({
  socket,
  soloTestMap,
  room,
  localPlayerId,
  initialSnapshot,
  onPlayAgain,
  onSwitchMode,
  onBackToLobby,
  onLeaveRoom,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uavCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ArenaRenderer | null>(null);
  const snapshotRef = useRef<GameSnapshotPayload | null>(initialSnapshot);
  const snapshotReceivedAtRef = useRef<number>(performance.now());

  const activeMap = soloTestMap ?? room.map;
  const mapRef = useRef(activeMap);
  mapRef.current = activeMap;
  const settingsRef = useRef(room.settings);
  settingsRef.current = room.settings;
  const modeRef = useRef(room.mode);
  modeRef.current = room.mode;

  const [touchMode, setTouchMode] = useState<boolean>(() => detectTouchDevice());
  const touchModeRef = useRef(touchMode);
  useEffect(() => {
    touchModeRef.current = touchMode;
  }, [touchMode]);

  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [volume, setVolume] = useState<number>(() => soundEngine.getVolume());
  const [uavExpanded, setUavExpanded] = useState(true);
  const [cameraZoomUi, setCameraZoomUi] = useState(1.0);
  const cameraZoomRef = useRef(1.0);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [tabHeld, setTabHeld] = useState(false);
  const [killFeed, setKillFeed] = useState<KillFeedEntry[]>([]);
  const killFeedIdRef = useRef(1);

  const adjustCameraZoom = useCallback((factor: number) => {
    const next = Math.max(0.7, Math.min(1.45, Math.round(cameraZoomRef.current * factor * 100) / 100));
    cameraZoomRef.current = next;
    setCameraZoomUi(next);
  }, []);

  const [hud, setHud] = useState<HudState>(() => ({
    scores: room.scores,
    timeRemainingSec: room.timeRemainingSec,
    hp: room.settings.maxHp,
    maxHp: room.settings.maxHp,
    fuel: getEffectiveMaxFuel(room.settings),
    maxFuel: getEffectiveMaxFuel(room.settings),
    infiniteFuel: room.settings.infiniteFuel,
    alive: true,
    respawnTimer: 0,
    weapons: ['assault', null],
    activeSlot: 0,
    ammo: [WEAPONS.assault.magSize, 0],
    reloading: false,
    grenades: 2,
    canPickUp: false,
    hasPotato: false,
    raceProgress: 0,
    raceRank: 0,
    hostileCount: 0,
    crateCount: activeMap.pickups.length,
    rows: room.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      team: p.team,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
    })),
  }));

  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const mouseRef = useRef({
    screenX: typeof window !== 'undefined' ? window.innerWidth * 0.65 : 640,
    screenY: typeof window !== 'undefined' ? window.innerHeight * 0.5 : 360,
    down: false,
    inside: false,
  });
  const touchInputRef = useRef({
    moveX: 0,
    thrust: false,
    aimAngle: null as number | null,
    firing: false,
  });
  const currentAimAngleRef = useRef<number>(0);
  const inputSeqRef = useRef<number>(0);
  const cameraRef = useRef({ x: activeMap.width / 2, y: activeMap.height * 0.6, initialized: false });

  const localSimRef = useRef({
    initialized: false,
    alive: true,
    x: 200,
    y: 950,
    vx: 0,
    vy: 0,
    fuel: 100,
    fuelRegenDelay: 0,
    grounded: false,
    thrusting: false,
    dropThroughTimer: 0,
    hasPotato: false,
  });
  const remoteInterpRef = useRef(new Map<string, { x: number; y: number; aimAngle: number }>());

  // Solo Test Sandbox State (only used when soloTestMap is provided from MapEditor)
  const soloStateRef = useRef<{
    hp: number;
    weapons: (WeaponId | null)[];
    activeSlot: number;
    ammo: number[];
    reloading: boolean;
    reloadMs: number;
    lastFireAt: number;
    grenades: number;
    teleportCd: number;
    bounceCd: number;
    hazardTick: number;
    projectiles: NetProjectileState[];
    grenadesList: NetGrenadeState[];
    pickups: NetPickupState[];
    nextId: number;
  } | null>(null);

  if (soloTestMap && !soloStateRef.current) {
    const sp = soloTestMap.spawns[0] ?? { x: 200, y: 800, team: 'red' as Team };
    localSimRef.current = {
      initialized: true,
      alive: true,
      x: sp.x,
      y: sp.y,
      vx: 0,
      vy: 0,
      fuel: 100,
      fuelRegenDelay: 0,
      grounded: false,
      thrusting: false,
      dropThroughTimer: 0,
      hasPotato: false,
    };
    soloStateRef.current = {
      hp: 100,
      weapons: ['assault', null],
      activeSlot: 0,
      ammo: [WEAPONS.assault.magSize, 0],
      reloading: false,
      reloadMs: 0,
      lastFireAt: 0,
      grenades: 3,
      teleportCd: 0,
      bounceCd: 0,
      hazardTick: 0,
      projectiles: [],
      grenadesList: [],
      pickups: soloTestMap.pickups.map((pk) => ({
        id: pk.id,
        x: pk.x,
        y: pk.y,
        type: pk.type,
        active: true,
        respawnRemaining: 0,
        respawnTotal: pk.respawnSec,
      })),
      nextId: 1,
    };
  }

  const phaseRef = useRef(room.phase);
  useEffect(() => {
    const prev = phaseRef.current;
    phaseRef.current = room.phase;
    if (room.phase === 'ended') {
      soundEngine.setJetpackActive(false);
      soundEngine.setLowHealth(false);
    } else if (room.phase === 'playing' && prev === 'ended') {
      rendererRef.current?.resetEffects();
      localSimRef.current.initialized = false;
      cameraRef.current.initialized = false;
      setKillFeed([]);
      setScoreboardOpen(false);
    }
  }, [room.phase]);

  const sendGrenade = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    soundEngine.unlock();
    if (soloTestMap && soloStateRef.current) {
      const s = soloStateRef.current;
      if (s.grenades <= 0) return;
      s.grenades -= 1;
      const sim = localSimRef.current;
      const ang = currentAimAngleRef.current;
      s.grenadesList.push({
        id: s.nextId++,
        ownerId: 'solo',
        team: 'red',
        x: sim.x + Math.cos(ang) * 20,
        y: sim.y - 6 + Math.sin(ang) * 20,
        vx: Math.cos(ang) * GRENADE_THROW_SPEED + sim.vx * 0.3,
        vy: Math.sin(ang) * GRENADE_THROW_SPEED + sim.vy * 0.2 - 90,
        fuseRemaining: GRENADE_FUSE_SEC,
        maxFuse: GRENADE_FUSE_SEC,
        rot: 0,
      });
      soundEngine.playGrenadeThrow();
      return;
    }
    socket?.emit('player:grenade', { aimAngle: currentAimAngleRef.current });
  }, [socket, soloTestMap]);

  const sendSwap = useCallback(
    (slot?: number) => {
      if (phaseRef.current !== 'playing') return;
      soundEngine.unlock();
      if (soloTestMap && soloStateRef.current) {
        const s = soloStateRef.current;
        if (slot === 0 || slot === 1) {
          if (s.weapons[slot]) {
            s.activeSlot = slot;
            s.reloading = false;
          }
          return;
        }
        const sim = localSimRef.current;
        for (const pk of s.pickups) {
          if (!pk.active || pk.type === 'medkit') continue;
          if (Math.hypot(sim.x - pk.x, sim.y - (pk.y - 20)) <= PICKUP_INTERACT_RADIUS) {
            const wId: WeaponId = pk.type;
            if (s.weapons[1] === null) {
              s.weapons[1] = wId;
              s.ammo[1] = WEAPONS[wId].magSize;
              s.activeSlot = 1;
            } else {
              s.weapons[s.activeSlot] = wId;
              s.ammo[s.activeSlot] = WEAPONS[wId].magSize;
            }
            pk.active = false;
            pk.respawnRemaining = pk.respawnTotal;
            soundEngine.playPickup(false);
            return;
          }
        }
        const other = s.activeSlot === 0 ? 1 : 0;
        if (s.weapons[other]) {
          s.activeSlot = other;
          s.reloading = false;
        }
        return;
      }

      if (slot === 0 || slot === 1) {
        socket?.emit('player:swap', { slot });
      } else {
        socket?.emit('player:swap');
      }
    },
    [socket, soloTestMap]
  );

  const sendReload = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    soundEngine.unlock();
    if (soloTestMap && soloStateRef.current) {
      const s = soloStateRef.current;
      const wId = s.weapons[s.activeSlot] ?? 'assault';
      if (!s.reloading && s.ammo[s.activeSlot] < WEAPONS[wId].magSize) {
        s.reloading = true;
        s.reloadMs = WEAPONS[wId].reloadMs;
        soundEngine.playReload();
      }
      return;
    }
    socket?.emit('player:reload');
  }, [socket, soloTestMap]);

  const handleToggleMute = () => {
    soundEngine.unlock();
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  };

  const handleVolumeChange = (val: number) => {
    soundEngine.unlock();
    soundEngine.setVolume(val);
    setVolume(val);
    if (val > 0 && muted) {
      soundEngine.setMuted(false);
      setMuted(false);
    }
  };

  // Socket snapshot & event listeners
  useEffect(() => {
    if (!socket || soloTestMap) return;

    const onSnapshot = (snap: GameSnapshotPayload) => {
      snapshotRef.current = snap;
      snapshotReceivedAtRef.current = performance.now();

      const me = snap.players.find((p) => p.id === localPlayerId);
      if (me) {
        const sim = localSimRef.current;
        const dist = Math.hypot(me.x - sim.x, me.y - sim.y);
        if (!sim.initialized || !me.alive || (!sim.alive && me.alive) || dist > 150) {
          sim.initialized = true;
          sim.alive = me.alive;
          sim.x = me.x;
          sim.y = me.y;
          sim.vx = me.vx;
          sim.vy = me.vy;
          sim.fuel = me.fuel;
          sim.grounded = me.grounded;
          sim.thrusting = me.thrusting;
          sim.hasPotato = me.hasPotato;
        } else {
          sim.alive = me.alive;
          sim.hasPotato = me.hasPotato;
          if (dist > 3) {
            const blend = dist > 55 ? 0.55 : 0.25;
            sim.x += (me.x - sim.x) * blend;
            sim.y += (me.y - sim.y) * blend;
          }
          sim.vx += (me.vx - sim.vx) * 0.35;
          sim.vy += (me.vy - sim.vy) * 0.35;
          sim.fuel += (me.fuel - sim.fuel) * 0.4;
        }

        soundEngine.setLowHealth(me.alive && me.hp > 0 && me.hp <= Math.min(32, me.maxHp * 0.32));

        const nearby = findNearbyWeaponPickup(me, snap.pickups);
        const hostileCount = snap.players.filter((p) => p.alive && p.team !== me.team).length;
        const crateCount = snap.pickups.filter((pk) => pk.active).length;
        setHud({
          scores: snap.scores,
          timeRemainingSec: snap.timeRemainingSec,
          hp: me.hp,
          maxHp: me.maxHp,
          fuel: me.fuel,
          maxFuel: me.maxFuel,
          infiniteFuel: settingsRef.current.infiniteFuel,
          alive: me.alive,
          respawnTimer: me.respawnTimer,
          lastKilledBy: me.lastKilledBy,
          lastKilledWeapon: me.lastKilledWeapon,
          weapons: me.weapons,
          activeSlot: me.activeSlot,
          ammo: me.ammo,
          reloading: me.reloading,
          grenades: me.grenades,
          canPickUp: Boolean(nearby),
          hasPotato: me.hasPotato,
          raceProgress: me.raceProgress,
          raceRank: me.raceRank,
          koth: snap.koth,
          hotPotato: snap.hotPotato,
          hostileCount,
          crateCount,
          rows: snap.players.map((p) => ({
            id: p.id,
            nickname: p.nickname,
            team: p.team,
            kills: p.kills,
            deaths: p.deaths,
            score: p.score,
            raceRank: p.raceRank,
            raceProgress: p.raceProgress,
            alive: p.alive,
          })),
        });
      }
    };

    const onEvents = (events: GameEvent[]) => {
      const renderer = rendererRef.current;
      const cam = cameraRef.current;
      const atten = (x: number, y: number) => Math.max(0, 1 - Math.hypot(x - cam.x, y - cam.y) / 1450);

      const addedKills: KillFeedEntry[] = [];
      const now = Date.now();

      for (const ev of events) {
        renderer?.handleEvent(
          ev,
          localPlayerId,
          cam.x,
          cam.y,
          localSimRef.current.x,
          localSimRef.current.y
        );
        switch (ev.type) {
          case 'shot':
            soundEngine.playShot(ev.weapon, ev.playerId === localPlayerId ? 1 : atten(ev.x, ev.y) * 0.72);
            break;
          case 'explosion':
            soundEngine.playExplosion(atten(ev.x, ev.y));
            break;
          case 'hit':
            if (ev.attackerId === localPlayerId && ev.targetId !== localPlayerId) {
              soundEngine.playHitmarker(ev.critical);
            }
            break;
          case 'kill':
            if (ev.killerId === localPlayerId && ev.victimId !== localPlayerId) {
              soundEngine.playKillStreak(Math.max(1, ev.streak));
            }
            addedKills.push({
              id: killFeedIdRef.current++,
              killerName: ev.killerName,
              killerTeam: ev.killerTeam,
              victimName: ev.victimName,
              victimTeam: ev.victimTeam,
              weaponId: ev.weaponId,
              weaponLabel: ev.weaponLabel,
              selfKill: ev.killerId === ev.victimId,
              expiresAt: now + 4200,
            });
            break;
          case 'pickup':
            if (ev.playerId === localPlayerId) {
              soundEngine.playPickup(ev.pickupType === 'medkit');
            }
            break;
          case 'grenadeThrow':
            if (ev.playerId === localPlayerId) {
              soundEngine.playGrenadeThrow();
            }
            break;
          case 'grenadeBounce':
            soundEngine.playGrenadeBounce(atten(ev.x, ev.y) * 0.65);
            break;
          case 'reloadStart':
            if (ev.playerId === localPlayerId) {
              soundEngine.playReload();
            }
            break;
          case 'bounce':
            soundEngine.playBounce(ev.playerId === localPlayerId ? 1 : atten(ev.x, ev.y) * 0.7);
            break;
          case 'teleport':
            soundEngine.playTeleport(
              ev.playerId === localPlayerId ? 1 : atten(ev.toX, ev.toY) * 0.75
            );
            break;
          case 'potatoPass':
            soundEngine.playPotatoPass();
            break;
          case 'raceFinish':
            if (ev.playerId === localPlayerId) {
              soundEngine.playRaceFinish();
            }
            break;
          default:
            break;
        }
      }

      if (addedKills.length > 0) {
        setKillFeed((prev) => [...prev, ...addedKills].slice(-4));
      }
    };

    socket.on('game:snapshot', onSnapshot);
    socket.on('game:events', onEvents);

    return () => {
      socket.off('game:snapshot', onSnapshot);
      socket.off('game:events', onEvents);
    };
  }, [socket, soloTestMap, localPlayerId]);

  useEffect(() => {
    if (killFeed.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setKillFeed((prev) => prev.filter((item) => item.expiresAt > now));
    }, 500);
    return () => window.clearInterval(timer);
  }, [killFeed.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      soundEngine.unlock();
      switch (e.code) {
        case 'KeyA':
        case 'ArrowLeft':
          keysRef.current.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          keysRef.current.right = true;
          break;
        case 'KeyW':
        case 'ArrowUp':
        case 'Space':
          e.preventDefault();
          keysRef.current.up = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          keysRef.current.down = true;
          break;
        case 'KeyG':
          if (!e.repeat) sendGrenade();
          break;
        case 'KeyE':
        case 'KeyQ':
          if (!e.repeat) sendSwap();
          break;
        case 'Digit1':
          if (!e.repeat) sendSwap(0);
          break;
        case 'Digit2':
          if (!e.repeat) sendSwap(1);
          break;
        case 'KeyR':
          if (!e.repeat) sendReload();
          break;
        case 'Equal':
        case 'NumpadAdd':
          if (!touchModeRef.current && phaseRef.current === 'playing') {
            adjustCameraZoom(1.1);
          }
          break;
        case 'Minus':
        case 'NumpadSubtract':
          if (!touchModeRef.current && phaseRef.current === 'playing') {
            adjustCameraZoom(0.9);
          }
          break;
        case 'Tab':
          e.preventDefault();
          setTabHeld(true);
          break;
        default:
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.code) {
        case 'KeyA':
        case 'ArrowLeft':
          keysRef.current.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          keysRef.current.right = false;
          break;
        case 'KeyW':
        case 'ArrowUp':
        case 'Space':
          keysRef.current.up = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          keysRef.current.down = false;
          break;
        case 'Tab':
          setTabHeld(false);
          break;
        default:
          break;
      }
    };

    const onBlur = () => {
      keysRef.current = { left: false, right: false, up: false, down: false };
      mouseRef.current.down = false;
      setTabHeld(false);
    };

    const onWheel = (e: WheelEvent) => {
      if (phaseRef.current === 'playing' && !touchModeRef.current) {
        adjustCameraZoom(e.deltaY < 0 ? 1.08 : 0.92);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('wheel', onWheel);
    };
  }, [adjustCameraZoom, sendGrenade, sendReload, sendSwap]);

  // Main 60fps Render + Prediction + Hit-Stop Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderer = new ArenaRenderer();
    rendererRef.current = renderer;

    let rafId = 0;
    let lastFrameTime = performance.now();
    let lastInputEmit = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const drawUavOverlay = (renderState: RenderContextState) => {
      const uavCanvas = uavCanvasRef.current;
      if (!uavCanvas) return;
      const cssW = uavCanvas.clientWidth;
      const cssH = uavCanvas.clientHeight;
      if (cssW <= 0 || cssH <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(cssW * dpr);
      const targetH = Math.floor(cssH * dpr);
      if (uavCanvas.width !== targetW || uavCanvas.height !== targetH) {
        uavCanvas.width = targetW;
        uavCanvas.height = targetH;
      }
      const uavCtx = uavCanvas.getContext('2d');
      if (!uavCtx) return;
      uavCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.renderUavRadar(uavCtx, cssW, cssH, renderState);
    };

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      // Hit-stop freeze frame on heavy kills
      if (renderer.effects.hitStopTimer > 0) {
        renderer.effects.hitStopTimer = Math.max(0, renderer.effects.hitStopTimer - rawDt);
        rafId = requestAnimationFrame(frame);
        return;
      }
      const dt = rawDt;

      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      const currentMap = mapRef.current;
      const currentSettings = settingsRef.current;
      const zoomMult = touchModeRef.current ? 1.0 : cameraZoomRef.current;
      const scale = renderer.getViewScale(viewW, viewH, zoomMult);

      const kbMove = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
      const tInput = touchInputRef.current;
      const moveX = Math.abs(tInput.moveX) > 0.01 ? tInput.moveX : kbMove;
      const thrust = tInput.thrust || keysRef.current.up;
      const dropDown = keysRef.current.down;
      const firing = tInput.firing || (!touchModeRef.current && mouseRef.current.down);

      const sim = localSimRef.current;

      if (tInput.aimAngle !== null) {
        currentAimAngleRef.current = tInput.aimAngle;
      } else if (!touchModeRef.current && sim.initialized) {
        const worldMouseX = (mouseRef.current.screenX - viewW / 2) / scale + cameraRef.current.x;
        const worldMouseY = (mouseRef.current.screenY - viewH / 2) / scale + cameraRef.current.y;
        currentAimAngleRef.current = Math.atan2(worldMouseY - (sim.y - 4), worldMouseX - sim.x);
      }

      if (phaseRef.current === 'playing' && sim.initialized && sim.alive) {
        const boost = sim.hasPotato ? HOT_POTATO_SPEED_BOOST : 1.0;
        stepPlayerPhysics(sim, moveX, thrust, dt, currentMap, currentSettings, dropDown, boost);
        soundEngine.setJetpackActive(sim.thrusting);
      } else {
        soundEngine.setJetpackActive(false);
      }

      // Solo Test Sandbox Step
      if (soloTestMap && soloStateRef.current) {
        const s = soloStateRef.current;
        if (s.teleportCd > 0) s.teleportCd -= dt;
        if (s.bounceCd > 0) s.bounceCd -= dt;

        if (s.bounceCd <= 0) {
          for (const pad of currentMap.bouncePads) {
            if (
              sim.x + PLAYER_HALF_W >= pad.x - pad.w / 2 &&
              sim.x - PLAYER_HALF_W <= pad.x + pad.w / 2 &&
              sim.y + PLAYER_HALF_H >= pad.y - 14 &&
              sim.y + PLAYER_HALF_H <= pad.y + 18 &&
              sim.vy >= -120
            ) {
              sim.vy = pad.impulseY;
              if (pad.impulseX) sim.vx += pad.impulseX;
              sim.grounded = false;
              s.bounceCd = 0.28;
              soundEngine.playBounce(1);
              renderer.handleEvent({ type: 'bounce', playerId: 'solo', x: pad.x, y: pad.y }, 'solo', cameraRef.current.x, cameraRef.current.y);
              break;
            }
          }
        }

        if (s.teleportCd <= 0) {
          for (const tp of currentMap.teleporters) {
            const nearA = Math.hypot(sim.x - tp.ax, sim.y - (tp.ay - 22)) < 36;
            const nearB = Math.hypot(sim.x - tp.bx, sim.y - (tp.by - 22)) < 36;
            if (nearA || nearB) {
              const fromX = sim.x;
              const fromY = sim.y;
              sim.x = nearA ? tp.bx : tp.ax;
              sim.y = (nearA ? tp.by : tp.ay) - PLAYER_HALF_H - 4;
              sim.vy = Math.min(sim.vy, -80);
              s.teleportCd = 1.4;
              soundEngine.playTeleport(1);
              renderer.handleEvent(
                { type: 'teleport', playerId: 'solo', fromX, fromY, toX: sim.x, toY: sim.y, color: tp.color },
                'solo',
                cameraRef.current.x,
                cameraRef.current.y
              );
              break;
            }
          }
        }

        // Hazards in solo test
        for (const hz of currentMap.hazards) {
          if (sim.x + PLAYER_HALF_W > hz.x && sim.x - PLAYER_HALF_W < hz.x + hz.w && sim.y + PLAYER_HALF_H > hz.y && sim.y - PLAYER_HALF_H < hz.y + hz.h) {
            s.hazardTick += dt;
            if (s.hazardTick >= 0.35) {
              s.hazardTick = 0;
              s.hp -= 20;
              sim.vy = -260;
              if (s.hp <= 0) {
                const sp = currentMap.spawns[0] ?? { x: 200, y: 800 };
                sim.x = sp.x;
                sim.y = sp.y;
                sim.vx = 0;
                sim.vy = 0;
                s.hp = 100;
              }
            }
          }
        }

        // Reload & Shooting
        if (s.reloading) {
          s.reloadMs -= dt * 1000;
          if (s.reloadMs <= 0) {
            const wId = s.weapons[s.activeSlot] ?? 'assault';
            s.ammo[s.activeSlot] = WEAPONS[wId].magSize;
            s.reloading = false;
          }
        }
        if (firing && !s.reloading) {
          const wId = s.weapons[s.activeSlot] ?? 'assault';
          const spec = WEAPONS[wId];
          if (now - s.lastFireAt >= spec.fireRateMs) {
            if (s.ammo[s.activeSlot] > 0) {
              s.lastFireAt = now;
              s.ammo[s.activeSlot] -= 1;
              const mx = sim.x + Math.cos(currentAimAngleRef.current) * 26;
              const my = sim.y - 5 + Math.sin(currentAimAngleRef.current) * 26;
              for (let i = 0; i < spec.pellets; i++) {
                const ang = currentAimAngleRef.current + (Math.random() - 0.5) * spec.spread;
                s.projectiles.push({
                  id: s.nextId++,
                  ownerId: 'solo',
                  team: 'red',
                  weapon: wId,
                  x: mx,
                  y: my,
                  prevX: mx,
                  prevY: my,
                  vx: Math.cos(ang) * spec.projectileSpeed,
                  vy: Math.sin(ang) * spec.projectileSpeed,
                });
              }
              soundEngine.playShot(wId, 1);
              renderer.handleEvent({ type: 'shot', playerId: 'solo', weapon: wId, x: mx, y: my, angle: currentAimAngleRef.current }, 'solo', cameraRef.current.x, cameraRef.current.y);
              if (s.ammo[s.activeSlot] <= 0) {
                s.reloading = true;
                s.reloadMs = spec.reloadMs;
              }
            }
          }
        }

        for (let i = s.projectiles.length - 1; i >= 0; i--) {
          const b = s.projectiles[i];
          b.prevX = b.x;
          b.prevY = b.y;
          const nx = b.x + b.vx * dt;
          const ny = b.y + b.vy * dt;
          const hit = segmentHitsMap(b.prevX, b.prevY, nx, ny, currentMap);
          if (hit) {
            if (WEAPONS[b.weapon].explosiveRadius > 0) {
              soundEngine.playExplosion(1);
              renderer.handleEvent({ type: 'explosion', x: hit.x, y: hit.y, radius: 150, source: 'rocket' }, 'solo', cameraRef.current.x, cameraRef.current.y);
            } else {
              renderer.handleEvent({ type: 'bulletImpact', x: hit.x, y: hit.y, weapon: b.weapon }, 'solo', cameraRef.current.x, cameraRef.current.y);
            }
            s.projectiles.splice(i, 1);
            continue;
          }
          b.x = nx;
          b.y = ny;
          if (b.x < 0 || b.x > currentMap.width || b.y < 0 || b.y > currentMap.height) {
            s.projectiles.splice(i, 1);
          }
        }

        for (let i = s.grenadesList.length - 1; i >= 0; i--) {
          const g = s.grenadesList[i];
          if (stepGrenadePhysics(g, dt, currentMap, currentSettings.gravityScale)) {
            soundEngine.playGrenadeBounce(1);
          }
          g.fuseRemaining -= dt;
          if (g.fuseRemaining <= 0) {
            soundEngine.playExplosion(1);
            renderer.handleEvent({ type: 'explosion', x: g.x, y: g.y, radius: 160, source: 'grenade' }, 'solo', cameraRef.current.x, cameraRef.current.y);
            s.grenadesList.splice(i, 1);
          }
        }

        for (const pk of s.pickups) {
          if (!pk.active) {
            pk.respawnRemaining -= dt;
            if (pk.respawnRemaining <= 0) pk.active = true;
          } else if (pk.type === 'medkit' && s.hp < 100 && Math.hypot(sim.x - pk.x, sim.y - (pk.y - 20)) <= MEDKIT_AUTO_RADIUS) {
            s.hp = Math.min(100, s.hp + MEDKIT_HEAL_AMOUNT);
            s.grenades = Math.min(PLAYER_MAX_GRENADES, s.grenades + 1);
            pk.active = false;
            pk.respawnRemaining = pk.respawnTotal;
            soundEngine.playPickup(true);
          }
        }

        const soloPlayer: NetPlayerState = {
          id: 'solo',
          nickname: 'Tester',
          team: 'red',
          x: sim.x,
          y: sim.y,
          vx: sim.vx,
          vy: sim.vy,
          aimAngle: currentAimAngleRef.current,
          hp: s.hp,
          maxHp: 100,
          fuel: Math.round(sim.fuel),
          maxFuel: 100,
          thrusting: sim.thrusting,
          grounded: sim.grounded,
          alive: true,
          respawnTimer: 0,
          invulnTimer: 0,
          weapons: s.weapons,
          activeSlot: s.activeSlot,
          ammo: s.ammo,
          reloading: s.reloading,
          reloadProgress: s.reloading ? 1 - s.reloadMs / WEAPONS[s.weapons[s.activeSlot] ?? 'assault'].reloadMs : 0,
          grenades: s.grenades,
          kills: 0,
          deaths: 0,
          score: 0,
          killStreak: 0,
          raceRank: 0,
          raceProgress: 0,
          hasPotato: false,
          lastSeq: 0,
        };

        const nearbyPickup = findNearbyWeaponPickup(soloPlayer, s.pickups);
        const activeCrates = s.pickups.filter((pk) => pk.active).length;
        setHud((prev) => ({
          ...prev,
          hp: soloPlayer.hp,
          fuel: soloPlayer.fuel,
          weapons: [...s.weapons],
          activeSlot: s.activeSlot,
          ammo: [...s.ammo],
          reloading: s.reloading,
          grenades: s.grenades,
          canPickUp: Boolean(nearbyPickup),
          hostileCount: 0,
          crateCount: activeCrates,
        }));

        const cam = cameraRef.current;
        const lookDist = 86;
        const tx = soloPlayer.x + Math.cos(currentAimAngleRef.current) * lookDist;
        const ty = soloPlayer.y - 14 + Math.sin(currentAimAngleRef.current) * lookDist * 0.65;
        const hw = viewW / (2 * scale);
        const hh = viewH / (2 * scale);
        const cx = hw * 2 >= currentMap.width ? currentMap.width / 2 : Math.max(hw, Math.min(currentMap.width - hw, tx));
        const cy = hh * 2 >= currentMap.height ? currentMap.height / 2 : Math.max(hh, Math.min(currentMap.height - hh, ty));
        if (!cam.initialized) {
          cam.x = cx;
          cam.y = cy;
          cam.initialized = true;
        } else {
          cam.x += (cx - cam.x) * Math.min(1, dt * 8.5);
          cam.y += (cy - cam.y) * Math.min(1, dt * 8.5);
        }

        const soloRenderState: RenderContextState = {
          map: currentMap,
          mode: 'tdm',
          players: [soloPlayer],
          projectiles: s.projectiles,
          grenades: s.grenadesList,
          pickups: s.pickups,
          lasers: [],
          localPlayerId: 'solo',
          cameraX: cam.x,
          cameraY: cam.y,
          pointerScreenX: mouseRef.current.screenX,
          pointerScreenY: mouseRef.current.screenY,
          showDesktopCrosshair: !touchModeRef.current && mouseRef.current.inside,
          touchMode: touchModeRef.current,
          nearbyPickup,
          time: now / 1000,
          viewW,
          viewH,
          cameraZoom: zoomMult,
        };
        renderer.update(dt, [soloPlayer], s.projectiles, currentMap, cam.x, cam.y);
        renderer.render(ctx, viewW, viewH, soloRenderState);
        drawUavOverlay(soloRenderState);

        rafId = requestAnimationFrame(frame);
        return;
      }

      // Multiplayer Input Emit (~50Hz)
      if (socket && phaseRef.current === 'playing' && now - lastInputEmit >= 20) {
        lastInputEmit = now;
        socket.emit('player:input', {
          seq: ++inputSeqRef.current,
          moveX: Math.round(moveX * 100) / 100,
          thrust,
          dropDown,
          aimAngle: Math.round(currentAimAngleRef.current * 1000) / 1000,
          firing,
        });
      }

      const snap = snapshotRef.current;
      const interpAlpha = Math.min(1, dt * 19);
      const extDt = Math.min(0.06, Math.max(0, (now - snapshotReceivedAtRef.current) / 1000));
      const renderPlayers: NetPlayerState[] = [];
      let localRenderPlayer: NetPlayerState | undefined;

      if (snap) {
        const activeIds = new Set<string>();
        for (const p of snap.players) {
          activeIds.add(p.id);
          if (p.id === localPlayerId && sim.initialized) {
            const copy: NetPlayerState = {
              ...p,
              x: p.alive ? sim.x : p.x,
              y: p.alive ? sim.y : p.y,
              vx: p.alive ? sim.vx : 0,
              vy: p.alive ? sim.vy : 0,
              fuel: p.alive ? sim.fuel : p.fuel,
              grounded: p.alive ? sim.grounded : false,
              thrusting: p.alive ? sim.thrusting : false,
              aimAngle: p.alive ? currentAimAngleRef.current : p.aimAngle,
            };
            localRenderPlayer = copy;
            renderPlayers.push(copy);
          } else {
            let entry = remoteInterpRef.current.get(p.id);
            const targetX = p.x + p.vx * Math.min(0.03, extDt);
            const targetY = p.y + p.vy * Math.min(0.03, extDt);
            if (!entry || Math.hypot(targetX - entry.x, targetY - entry.y) > 220) {
              entry = { x: targetX, y: targetY, aimAngle: p.aimAngle };
              remoteInterpRef.current.set(p.id, entry);
            } else {
              entry.x += (targetX - entry.x) * interpAlpha;
              entry.y += (targetY - entry.y) * interpAlpha;
              const diff = Math.atan2(
                Math.sin(p.aimAngle - entry.aimAngle),
                Math.cos(p.aimAngle - entry.aimAngle)
              );
              entry.aimAngle += diff * interpAlpha;
            }
            renderPlayers.push({
              ...p,
              x: entry.x,
              y: entry.y,
              aimAngle: entry.aimAngle,
            });
          }
        }
        for (const id of remoteInterpRef.current.keys()) {
          if (!activeIds.has(id)) remoteInterpRef.current.delete(id);
        }
      }

      const renderProjectiles = snap
        ? snap.projectiles.map((b) => ({
            ...b,
            x: b.x + b.vx * extDt,
            y: b.y + b.vy * extDt,
          }))
        : [];
      const renderGrenades = snap
        ? snap.grenades.map((g) => ({
            ...g,
            x: g.x + g.vx * extDt * 0.5,
            y: g.y + g.vy * extDt * 0.5,
          }))
        : [];
      const renderPickups = snap ? snap.pickups : [];

      const cam = cameraRef.current;
      if (localRenderPlayer) {
        const lookDist = localRenderPlayer.alive ? (touchModeRef.current ? 56 : 92) : 0;
        const rawTargetX = localRenderPlayer.x + Math.cos(currentAimAngleRef.current) * lookDist;
        const rawTargetY = localRenderPlayer.y - 14 + Math.sin(currentAimAngleRef.current) * lookDist * 0.65;
        const halfViewW = viewW / (2 * scale);
        const halfViewH = viewH / (2 * scale);

        const clampedX =
          halfViewW * 2 >= currentMap.width
            ? currentMap.width / 2
            : Math.max(halfViewW, Math.min(currentMap.width - halfViewW, rawTargetX));
        const clampedY =
          halfViewH * 2 >= currentMap.height
            ? currentMap.height / 2
            : Math.max(halfViewH, Math.min(currentMap.height - halfViewH, rawTargetY));

        if (!cam.initialized) {
          cam.x = clampedX;
          cam.y = clampedY;
          cam.initialized = true;
        } else {
          const camLerp = Math.min(1, dt * 8.5);
          cam.x += (clampedX - cam.x) * camLerp;
          cam.y += (clampedY - cam.y) * camLerp;
        }
      }

      const nearbyPickup = findNearbyWeaponPickup(localRenderPlayer, renderPickups);
      const mpRenderState: RenderContextState = {
        map: currentMap,
        mode: modeRef.current,
        players: renderPlayers,
        projectiles: renderProjectiles,
        grenades: renderGrenades,
        pickups: renderPickups,
        lasers: snap?.lasers ?? [],
        koth: snap?.koth,
        hotPotato: snap?.hotPotato,
        localPlayerId,
        cameraX: cam.x,
        cameraY: cam.y,
        pointerScreenX: mouseRef.current.screenX,
        pointerScreenY: mouseRef.current.screenY,
        showDesktopCrosshair: !touchModeRef.current && mouseRef.current.inside && phaseRef.current === 'playing',
        touchMode: touchModeRef.current,
        nearbyPickup,
        time: now / 1000,
        viewW,
        viewH,
        cameraZoom: zoomMult,
      };
      renderer.update(dt, renderPlayers, renderProjectiles, currentMap, cam.x, cam.y);
      renderer.render(ctx, viewW, viewH, mpRenderState);
      drawUavOverlay(mpRenderState);

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      soundEngine.setJetpackActive(false);
      soundEngine.setLowHealth(false);
    };
  }, [socket, soloTestMap, localPlayerId]);

  const activeWeaponId: WeaponId = hud.weapons[hud.activeSlot] ?? 'assault';
  const activeSpec = WEAPONS[activeWeaponId];
  const isHost = room.hostId === localPlayerId;
  const isEnded = room.phase === 'ended';
  const showLiveScoreboard = !isEnded && (scoreboardOpen || tabHeld);

  const displayScores = isEnded ? room.scores : hud.scores;
  const displayRows: ScoreRow[] = isEnded
    ? room.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        team: p.team,
        kills: p.kills,
        deaths: p.deaths,
        score: p.score,
      }))
    : hud.rows;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden select-none touch-none bg-[#0d1117]">
      <canvas
        ref={canvasRef}
        onContextMenu={(e) => e.preventDefault()}
        onMouseEnter={() => {
          mouseRef.current.inside = true;
        }}
        onMouseLeave={() => {
          mouseRef.current.inside = false;
          mouseRef.current.down = false;
        }}
        onMouseMove={(e) => {
          mouseRef.current.screenX = e.clientX;
          mouseRef.current.screenY = e.clientY;
          mouseRef.current.inside = true;
        }}
        onMouseDown={(e) => {
          soundEngine.unlock();
          if (touchMode) return;
          if (e.button === 0) {
            mouseRef.current.down = true;
          } else if (e.button === 2) {
            sendGrenade();
          }
        }}
        onMouseUp={(e) => {
          if (e.button === 0) {
            mouseRef.current.down = false;
          }
        }}
        className={`block w-full h-full ${
          !touchMode && !showLiveScoreboard && !isEnded ? 'cursor-none' : 'cursor-default'
        }`}
      />

      {/* Top-Left: Circular Tactical Radar + Compact Mobile Armor/Fuel */}
      {(() => {
        const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
        const lowHp = hpPct < 30;
        const fuelPct = hud.infiniteFuel
          ? 100
          : Math.max(0, Math.min(100, (hud.fuel / Math.max(1, hud.maxFuel)) * 100));

        const vitalsCard = (
          <div
            className={`hud-panel pointer-events-none transition-colors ${
              touchMode ? 'w-32 sm:w-40 px-2.5 py-1.5' : 'w-44 sm:w-52 px-3 py-2'
            } ${lowHp ? 'border-red-500/80 shadow-[0_0_18px_rgba(220,38,38,0.35)]' : ''}`}
          >
            <div className="flex items-baseline justify-between leading-none mb-1">
              <span
                className={`text-[9px] sm:text-[10px] font-mono-num font-bold uppercase tracking-wider ${
                  lowHp ? 'text-red-400' : 'text-cyan-300'
                }`}
              >
                {lowHp ? 'LOW HP' : 'ARMOR'}
              </span>
              <span className="font-mono-num text-xs sm:text-sm font-bold text-[#f0f6fc]">
                {hud.hp}
                <span className="text-[9px] text-[#6e7f91]">/{hud.maxHp}</span>
              </span>
            </div>
            <div className="h-2 bg-[#06090f] border border-white/12 overflow-hidden -skew-x-12">
              <div
                style={{ width: `${hpPct}%` }}
                className={`h-full transition-[width] duration-75 ${
                  lowHp ? 'bg-red-600' : hpPct < 55 ? 'bg-amber-500' : 'bg-cyan-400'
                }`}
              />
            </div>

            <div className="flex items-baseline justify-between leading-none mt-1.5 mb-1">
              <span className="text-[9px] sm:text-[10px] font-mono-num font-bold uppercase tracking-wider text-slate-300">
                FUEL
              </span>
              <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-amber-400">
                {hud.infiniteFuel ? 'INF' : `${hud.fuel}%`}
              </span>
            </div>
            <div className="h-1.5 bg-[#06090f] border border-white/10 overflow-hidden -skew-x-12">
              <div
                style={{ width: `${fuelPct}%` }}
                className="h-full bg-gradient-to-r from-cyan-400 via-cyan-300 to-amber-400 transition-[width] duration-75"
              />
            </div>
          </div>
        );

        return (
          <>
            <div className="fixed top-2 left-2.5 sm:top-3 sm:left-3.5 z-30 safe-area-hud flex items-start gap-2 pointer-events-none">
              <div className="flex flex-col items-start gap-1">
                {uavExpanded ? (
                  <div className="relative pointer-events-auto flex flex-col items-start">
                    <div className="w-[82px] h-[82px] sm:w-[132px] sm:h-[132px] rounded-full bg-[#060b12]/90 border border-cyan-400/45 shadow-[0_0_20px_rgba(6,182,212,0.2)] overflow-hidden">
                      <canvas ref={uavCanvasRef} className="block w-full h-full rounded-full" />
                    </div>
                    <button
                      type="button"
                      onClick={() => setUavExpanded(false)}
                      title="Minimize radar"
                      className="mt-1 px-1.5 py-0.5 hud-glass border border-cyan-500/35 text-[9px] font-mono-num uppercase tracking-wider text-cyan-200 hover:border-cyan-400/70 inline-flex items-center gap-1"
                    >
                      <Radar className="w-2.5 h-2.5 text-cyan-300" />
                      <span className="text-red-400 font-bold">{hud.hostileCount}H</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-cyan-300 font-bold">{hud.crateCount}C</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setUavExpanded(true)}
                    className="pointer-events-auto hud-glass border border-cyan-500/40 chamfer-sm px-2 py-1 text-[9px] sm:text-[10px] font-mono-num uppercase tracking-wider text-cyan-200 hover:border-cyan-400/75 inline-flex items-center gap-1.5"
                  >
                    <Radar className="w-3 h-3 text-cyan-300" />
                    <span>UAV · {hud.hostileCount}H</span>
                  </button>
                )}
              </div>

              {touchMode && vitalsCard}
            </div>

            {!touchMode && (
              <div className="fixed bottom-3.5 left-4 z-30 pointer-events-none safe-area-hud">
                {vitalsCard}
              </div>
            )}
          </>
        );
      })()}

      {/* Top Tactical HUD Bar: Center Angled Scoreboard + Right Utility Controls & Kill Feed */}
      <div className="fixed top-0 inset-x-0 z-30 pointer-events-none safe-area-hud">
        <div className="relative flex items-start justify-end px-2.5 sm:px-4 pt-2 sm:pt-3">
          {/* Top-Center: Compact Angled Scoreboard Bar */}
          <div className="fixed left-1/2 -translate-x-1/2 top-2 sm:top-3 z-30 flex flex-col items-center gap-1">
            {soloTestMap ? (
              <div className="pointer-events-auto hud-panel px-3 sm:px-4 h-8 sm:h-10 flex items-center gap-2 sm:gap-3 text-[11px] sm:text-xs font-mono-num font-bold text-cyan-200">
                <span className="truncate max-w-[120px] sm:max-w-none">{soloTestMap.name}</span>
                <button
                  type="button"
                  onClick={onBackToLobby}
                  className="hud-button px-2 py-0.5 text-[10px] text-amber-200 border-amber-400/60 whitespace-nowrap"
                >
                  Editor
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setScoreboardOpen((v) => !v)}
                aria-label="Toggle live scoreboard"
                className="pointer-events-auto hud-panel hover:border-cyan-400/55 px-2.5 sm:px-4 h-8 sm:h-10 flex items-center gap-2.5 sm:gap-4 transition-colors shrink-0"
              >
                <div className="flex items-center gap-1.5">
                  <span className="w-1 h-3.5 bg-red-500" />
                  <span className="text-[10px] font-mono-num font-bold text-red-400 hidden sm:inline">ALPHA</span>
                  <span className="font-mono-num text-sm sm:text-lg font-bold text-red-400">
                    {displayScores.red}
                  </span>
                </div>

                <span className="font-mono-num text-[11px] sm:text-sm font-bold text-[#f0f6fc] px-2 border-x border-white/15 tracking-wider">
                  {formatClock(hud.timeRemainingSec)}
                </span>

                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num text-sm sm:text-lg font-bold text-sky-400">
                    {displayScores.blue}
                  </span>
                  <span className="text-[10px] font-mono-num font-bold text-sky-400 hidden sm:inline">BRAVO</span>
                  <span className="w-1 h-3.5 bg-sky-400" />
                </div>
              </button>
            )}

            {/* Mode Objective Sub-Banner */}
            {room.mode === 'koth' && hud.koth && (
              <div className="hud-glass border border-cyan-500/30 px-2.5 py-0.5 text-[10px] font-mono-num font-medium text-[#e6edf3] whitespace-nowrap">
                SHIFT <span className="text-amber-400">{hud.koth.relocateInSec.toFixed(0)}s</span>
                {' · '}TARGET <span className="text-cyan-300">{hud.koth.targetScore}</span>
              </div>
            )}
            {room.mode === 'hot_potato' && hud.hotPotato && (
              <div
                className={`border px-2.5 py-0.5 text-[10px] font-mono-num font-bold uppercase whitespace-nowrap ${
                  hud.hasPotato
                    ? 'bg-[#c53030]/90 border-red-300 text-white'
                    : 'hud-glass border-amber-500/50 text-amber-300'
                }`}
              >
                {hud.hasPotato
                  ? `ARMED · ${hud.hotPotato.fuseRemaining.toFixed(1)}s`
                  : `${hud.hotPotato.carrierName ?? '...'} · ${hud.hotPotato.fuseRemaining.toFixed(1)}s`}
              </div>
            )}
            {room.mode === 'death_race' && (
              <div className="hud-glass border border-cyan-500/35 px-2.5 py-0.5 text-[10px] font-mono-num font-medium text-cyan-200 whitespace-nowrap">
                {hud.raceRank > 0
                  ? `EXTRACTED #${hud.raceRank}`
                  : `SECTOR: ${Math.round(hud.raceProgress * 100)}%`}
              </div>
            )}
          </div>

          {/* Top-Right Stack: Utility Controls + Compact Kill Feed */}
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
              {!touchMode && (
                <div
                  className="hidden md:flex items-center gap-0.5 hud-glass border border-cyan-500/35 chamfer-sm px-1 h-9"
                  title="Camera Zoom (Mouse Wheel or +/-)"
                >
                  <button
                    type="button"
                    onClick={() => adjustCameraZoom(0.9)}
                    aria-label="Zoom out camera"
                    className="w-6 h-6 hover:bg-white/10 inline-flex items-center justify-center text-cyan-300"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono-num text-[10px] font-bold text-[#cbd5e1] w-8 text-center">
                    {Math.round(cameraZoomUi * 80)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustCameraZoom(1.1)}
                    aria-label="Zoom in camera"
                    className="w-6 h-6 hover:bg-white/10 inline-flex items-center justify-center text-cyan-300"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setTouchMode((v) => !v)}
                aria-pressed={touchMode}
                title="Toggle on-screen touch controls"
                className={`h-8 sm:h-9 px-2 sm:px-2.5 chamfer-sm border text-[10px] sm:text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                  touchMode
                    ? 'bg-amber-600 border-amber-300 text-[#0d1117]'
                    : 'hud-glass border-cyan-500/35 text-[#e6edf3] hover:border-cyan-400/70'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">Touch</span>
              </button>

              {!soloTestMap && (
                <button
                  type="button"
                  onClick={() => setScoreboardOpen((v) => !v)}
                  aria-label="Scoreboard"
                  title="Scoreboard (Tab)"
                  className="w-8 h-8 sm:w-9 sm:h-9 chamfer-sm hud-glass hover:border-cyan-400/70 border border-cyan-500/35 text-[#e6edf3] inline-flex items-center justify-center transition-colors"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                </button>
              )}

              <div className="hidden sm:flex items-center gap-1.5 hud-glass border border-cyan-500/35 chamfer-sm px-2 h-9">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="text-[#e6edf3] hover:text-cyan-300 inline-flex items-center justify-center"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5 text-[#7d8e9f]" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Master Volume"
                  className="w-14 accent-amber-500 cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="sm:hidden w-8 h-8 chamfer-sm hud-glass border border-cyan-500/35 text-[#e6edf3] inline-flex items-center justify-center"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5 text-[#7d8e9f]" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={onLeaveRoom}
                aria-label="Leave match"
                title="Leave match"
                className="w-8 h-8 sm:w-9 sm:h-9 chamfer-sm hud-glass hover:bg-red-950/80 border border-cyan-500/35 hover:border-red-500/50 text-[#e6edf3] inline-flex items-center justify-center transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Compact Top-Right Kill Feed */}
            {killFeed.length > 0 && (
              <div className="flex flex-col items-end gap-1 max-w-[215px] sm:max-w-[300px]">
                {killFeed.map((entry) => {
                  const tag = entry.weaponId ? WEAPONS[entry.weaponId].shortName : entry.weaponLabel;
                  return (
                    <div
                      key={entry.id}
                      className="hud-glass border border-slate-700/80 px-2 py-0.5 text-[10px] sm:text-xs font-medium text-[#e6edf3] inline-flex items-center gap-1.5 whitespace-nowrap max-w-full"
                    >
                      {entry.selfKill ? (
                        <>
                          <KillFeedWeaponIcon weaponId={entry.weaponId} weaponLabel={entry.weaponLabel} />
                          <span
                            className={`truncate max-w-[90px] sm:max-w-[130px] font-semibold ${
                              entry.victimTeam === 'red' ? 'text-red-400' : 'text-sky-400'
                            }`}
                          >
                            {entry.victimName}
                          </span>
                          <span className="font-mono-num text-[9px] text-[#7d8e9f]">[{tag}]</span>
                        </>
                      ) : (
                        <>
                          <span
                            className={`truncate max-w-[68px] sm:max-w-[105px] font-semibold ${
                              entry.killerTeam === 'red' ? 'text-red-400' : 'text-sky-400'
                            }`}
                          >
                            {entry.killerName}
                          </span>
                          <span className="inline-flex items-center gap-1 px-1 py-0.5 bg-[#090d13]/85 border border-white/10 text-[9px] font-mono-num text-[#9fb1c4] shrink-0">
                            <KillFeedWeaponIcon weaponId={entry.weaponId} weaponLabel={entry.weaponLabel} />
                            <span>{tag}</span>
                          </span>
                          <span
                            className={`truncate max-w-[68px] sm:max-w-[105px] font-semibold ${
                              entry.victimTeam === 'red' ? 'text-red-400' : 'text-sky-400'
                            }`}
                          >
                            {entry.victimName}
                          </span>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom-Center Tactical Brand Badge (Desktop) */}
      {!touchMode && (
        <div className="fixed bottom-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none safe-area-hud hidden sm:flex items-center gap-1.5 hud-glass border border-cyan-500/30 px-3 py-1 text-[10px] font-mono-num font-bold uppercase tracking-[0.22em] text-cyan-300/90">
          <span className="text-amber-400">[</span>
          <span>VECTOR ZERO</span>
          <span className="text-amber-400">]</span>
        </div>
      )}

      {/* Weapon Name, Vector Silhouette, Numeric Ammo & Grenade Pips */}
      <div
        className={`fixed z-30 pointer-events-auto safe-area-hud ${
          touchMode
            ? 'bottom-2.5 left-[42%] sm:left-1/2 -translate-x-1/2'
            : 'bottom-3.5 right-4'
        }`}
      >
        <div
          className={`hud-panel flex flex-col gap-1 ${
            touchMode
              ? 'px-2.5 py-1.5 min-w-[154px] sm:min-w-[205px]'
              : 'px-3.5 py-2 min-w-[216px]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-display text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#f0f6fc] truncate leading-tight">
                {touchMode ? activeSpec.shortName : activeSpec.name}
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                {[0, 1].map((slot) => {
                  const wId = hud.weapons[slot];
                  const active = hud.activeSlot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={!wId}
                      onClick={() => wId && sendSwap(slot)}
                      className={`px-1 py-0.5 text-[8px] sm:text-[9px] font-mono-num font-bold uppercase border transition-colors leading-none whitespace-nowrap ${
                        !wId
                          ? 'border-white/8 text-slate-600 cursor-default'
                          : active
                          ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200'
                          : 'bg-[#080c11]/80 border-white/12 text-[#8b9bb0] hover:text-white'
                      }`}
                    >
                      {slot + 1}.{wId ? WEAPONS[wId].shortName : 'EMPTY'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={touchMode ? 'hidden sm:block' : 'block'}>
              <WeaponSilhouette weapon={activeWeaponId} />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-1">
            <button
              type="button"
              onClick={sendReload}
              title="Reload (R)"
              className="font-mono-num leading-none text-left"
            >
              {hud.reloading ? (
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-amber-400">
                  RELOADING
                </span>
              ) : (
                <span className="inline-flex items-baseline gap-0.5">
                  <span className="text-base sm:text-xl font-bold text-[#f0f6fc]">
                    {hud.ammo[hud.activeSlot]}
                  </span>
                  <span className="text-[10px] sm:text-xs font-bold text-[#6e7f91]">
                    /{activeSpec.magSize}
                  </span>
                </span>
              )}
            </button>

            <div className="flex items-center gap-0.5" title={`${hud.grenades} Frag Grenades`}>
              {Array.from({ length: PLAYER_MAX_GRENADES }).map((_, i) => {
                const filled = i < hud.grenades;
                return (
                  <Bomb
                    key={i}
                    className={`w-3 h-3 sm:w-3.5 sm:h-3.5 transition-colors ${
                      filled ? 'text-amber-400' : 'text-slate-700'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Preserved Dual Virtual Thumbsticks */}
      {touchMode && !isEnded && (
        <TouchControls
          grenades={hud.grenades}
          canPickUp={hud.canPickUp}
          hasSecondary={Boolean(hud.weapons[1])}
          onMoveStick={(moveX, thrust) => {
            soundEngine.unlock();
            touchInputRef.current.moveX = moveX;
            touchInputRef.current.thrust = thrust;
          }}
          onAimStick={(angle, firing) => {
            soundEngine.unlock();
            touchInputRef.current.aimAngle = angle;
            touchInputRef.current.firing = firing;
          }}
          onGrenade={sendGrenade}
          onSwap={() => sendSwap()}
        />
      )}

      {/* Respawn Countdown Notice */}
      {!hud.alive && !isEnded && (
        <div className="fixed inset-0 z-25 pointer-events-none flex items-center justify-center p-4">
          <div className="tactical-panel border border-red-500/45 chamfer-md px-6 py-4 text-center">
            <p className="text-xs font-mono-num uppercase text-[#9fb1c4]">
              {hud.lastKilledBy === 'Self'
                ? `Self-Eliminated · ${hud.lastKilledWeapon ?? ''}`
                : `Neutralized by ${hud.lastKilledBy ?? 'Hostile'} · ${hud.lastKilledWeapon ?? ''}`}
            </p>
            <p className="font-display text-3xl font-bold uppercase text-amber-400 mt-1 font-mono-num">
              {room.mode === 'hot_potato'
                ? 'Eliminated — Spectating'
                : `Redeploy in ${hud.respawnTimer.toFixed(1)}s`}
            </p>
          </div>
        </div>
      )}

      {showLiveScoreboard && !soloTestMap && (
        <ScoreboardModal
          mode="live"
          gameMode={room.mode}
          roomCode={room.code}
          scores={displayScores}
          winner={null}
          players={displayRows}
          localPlayerId={localPlayerId}
          isHost={isHost}
          onClose={() => setScoreboardOpen(false)}
        />
      )}

      {isEnded && !soloTestMap && (
        <ScoreboardModal
          mode="ended"
          gameMode={room.mode}
          roomCode={room.code}
          scores={displayScores}
          winner={room.winner}
          winnerPlayerName={room.winnerPlayerName}
          players={displayRows}
          localPlayerId={localPlayerId}
          isHost={isHost}
          onPlayAgain={onPlayAgain}
          onSwitchMode={onSwitchMode}
          onBackToLobby={onBackToLobby}
          onLeaveRoom={onLeaveRoom}
        />
      )}
    </div>
  );
};
