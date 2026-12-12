import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Crosshair,
  Edit3,
  Gamepad2,
  Layers,
  Map as MapIcon,
  Plus,
  Radio,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { THEME_WALLPAPER_URLS } from '../game/renderer.ts';
import { WEAPONS } from '../shared/constants.ts';
import { BUILT_IN_MAPS } from '../shared/mapData.ts';
import type { ArenaMap, MapTheme, Team, WeaponId } from '../shared/types.ts';

type HomeSceneId = MapTheme | 'classic';

interface HomeSceneOption {
  id: HomeSceneId;
  label: string;
  wallpaperUrl: string | null;
}

const HOME_SCENE_STORAGE_KEY = 'vector_zero_home_scene';

const HOME_SCENES: HomeSceneOption[] = [
  { id: 'cyber', label: 'Cyber Reactor', wallpaperUrl: THEME_WALLPAPER_URLS.cyber },
  { id: 'jungle', label: 'Jungle Outpost', wallpaperUrl: THEME_WALLPAPER_URLS.jungle },
  { id: 'volcanic', label: 'Volcanic Foundry', wallpaperUrl: THEME_WALLPAPER_URLS.volcanic },
  { id: 'orbital', label: 'Zero-G Orbital', wallpaperUrl: THEME_WALLPAPER_URLS.orbital },
  { id: 'arctic', label: 'Arctic Outpost', wallpaperUrl: THEME_WALLPAPER_URLS.arctic },
  { id: 'desert', label: 'Desert Canyon', wallpaperUrl: THEME_WALLPAPER_URLS.desert },
  { id: 'classic', label: 'Classic Dark', wallpaperUrl: null },
];

function loadSavedHomeScene(): HomeSceneId {
  try {
    const raw = localStorage.getItem(HOME_SCENE_STORAGE_KEY);
    if (raw && HOME_SCENES.some((s) => s.id === raw)) {
      return raw as HomeSceneId;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'cyber';
}

interface HomeScreenProps {
  nickname: string;
  initialCode: string;
  connected: boolean;
  busy: boolean;
  error: string | null;
  customMaps: ArenaMap[];
  onNicknameChange: (value: string) => void;
  onCreateRoom: (nickname: string) => void;
  onJoinRoom: (code: string, nickname: string) => void;
  onOpenEditor: (map?: ArenaMap) => void;
  onClearError: () => void;
}

const ARSENAL_PREVIEW_IDS: WeaponId[] = ['assault', 'sniper', 'shotgun', 'rocket'];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  nickname,
  initialCode,
  connected,
  busy,
  error,
  customMaps,
  onNicknameChange,
  onCreateRoom,
  onJoinRoom,
  onOpenEditor,
  onClearError,
}) => {
  const [roomCode, setRoomCode] = useState(initialCode);
  const [joinExpanded, setJoinExpanded] = useState(Boolean(initialCode));
  const [arsenalOpen, setArsenalOpen] = useState(false);
  const [previewTeam, setPreviewTeam] = useState<Team>('red');
  const [sceneId, setSceneId] = useState<HomeSceneId>(() => loadSavedHomeScene());
  const [failedScenes, setFailedScenes] = useState<Record<string, boolean>>({});
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [activeRooms, setActiveRooms] = useState<number | null>(null);

  const handleSelectScene = (nextId: HomeSceneId) => {
    setSceneId(nextId);
    try {
      localStorage.setItem(HOME_SCENE_STORAGE_KEY, nextId);
    } catch {
      // Ignore storage write errors
    }
  };

  const emberCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const soldierCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Measure real server RTT ping and room telemetry when connected
  useEffect(() => {
    if (!connected) {
      setPingMs(null);
      return;
    }

    let cancelled = false;
    const measurePing = async () => {
      const t0 = performance.now();
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { ok?: boolean; rooms?: number };
        if (cancelled) return;
        setPingMs(Math.max(1, Math.round(performance.now() - t0)));
        if (typeof data.rooms === 'number') {
          setActiveRooms(data.rooms);
        }
      } catch {
        // Ignore transient ping errors
      }
    };

    void measurePing();
    const timer = window.setInterval(measurePing, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [connected]);

  // Subtle full-screen atmospheric floating ember particles
  useEffect(() => {
    const canvas = emberCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let w = window.innerWidth;
    let h = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const embers = Array.from({ length: 42 }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: -14 - Math.random() * 22,
      vy: -18 - Math.random() * 34,
      size: 1 + Math.random() * 2.2,
      alpha: 0.25 + Math.random() * 0.55,
      phase: i * 0.7,
      cyan: i % 5 === 0,
    }));

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      ctx.clearRect(0, 0, w, h);

      for (const e of embers) {
        e.phase += dt * 2.1;
        e.x += (e.vx + Math.sin(e.phase) * 10) * dt;
        e.y += e.vy * dt;

        if (e.y < -12 || e.x < -12) {
          e.x = Math.random() * (w * 1.15);
          e.y = h + 8 + Math.random() * 30;
        }

        const flicker = 0.65 + Math.sin(e.phase * 2.4) * 0.35;
        ctx.save();
        ctx.globalAlpha = e.alpha * flicker;
        ctx.fillStyle = e.cyan ? '#22d3ee' : '#f59e0b';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Live tactical exosuit silhouette preview canvas inside Operator Profile
  useEffect(() => {
    const canvas = soldierCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const draw = (now: number) => {
      const t = now / 1000;
      const cssW = canvas.clientWidth || 280;
      const cssH = canvas.clientHeight || 152;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(cssW * dpr);
      const targetH = Math.floor(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const isRed = previewTeam === 'red';
      const armorMain = isRed ? '#8b2626' : '#1e4e79';
      const armorTrim = isRed ? '#ef4444' : '#38bdf8';
      const visorGlow = isRed ? '#fbbf24' : '#22d3ee';

      // Subtle holographic grid + range reticle
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 24; gx < cssW; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, cssH);
        ctx.stroke();
      }
      for (let gy = 24; gy < cssH; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(cssW, gy);
        ctx.stroke();
      }

      const cx = cssW * 0.5;
      const hoverY = Math.sin(t * 2.4) * 3.5;
      const cy = cssH * 0.56 + hoverY;

      // Pedestal shadow & holographic scan ring
      ctx.save();
      ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
      ctx.beginPath();
      ctx.ellipse(cx, cssH * 0.87, 38, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cssH * 0.87, 46, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1.65, 1.65);

      // Thruster plasma plume
      const flameH = 9 + Math.sin(t * 24) * 2.2;
      const plumeGrad = ctx.createLinearGradient(-11, 10, -11, 10 + flameH);
      plumeGrad.addColorStop(0, 'rgba(186, 230, 253, 0.92)');
      plumeGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.72)');
      plumeGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = plumeGrad;
      ctx.beginPath();
      ctx.moveTo(-14, 10);
      ctx.lineTo(-8, 10);
      ctx.lineTo(-11, 10 + flameH);
      ctx.closePath();
      ctx.fill();

      // Jetpack chassis
      ctx.fillStyle = '#1f2937';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 0.9;
      ctx.fillRect(-15, -10, 8, 20);
      ctx.strokeRect(-15, -10, 8, 20);
      ctx.fillStyle = armorTrim;
      ctx.fillRect(-14, -7, 2.5, 8);

      // Combat boots & armored legs
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-7, 10, 5.5, 13);
      ctx.fillRect(1.5, 10, 5.5, 13);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-8, 20, 7, 3.5);
      ctx.fillRect(1, 20, 7, 3.5);

      // Exosuit torso plate
      ctx.fillStyle = '#27303d';
      ctx.fillRect(-9, -11, 18, 22);
      ctx.fillStyle = armorMain;
      ctx.fillRect(-8, -9, 16, 13);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.7;
      ctx.strokeRect(-8, -9, 16, 13);
      ctx.fillStyle = armorTrim;
      ctx.fillRect(-2, -6, 4, 3);

      // Tactical helmet & glowing visor
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.roundRect(-8, -23, 16, 13, 3);
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.fillStyle = visorGlow;
      ctx.shadowColor = visorGlow;
      ctx.shadowBlur = 7;
      ctx.fillRect(-1, -19, 8.5, 4);
      ctx.shadowBlur = 0;

      // Weapon rig: M4 Tactical Rifle aimed slightly upward
      ctx.save();
      ctx.translate(2, -2);
      ctx.rotate(-0.08 + Math.sin(t * 1.5) * 0.03);
      ctx.fillStyle = '#111827';
      ctx.fillRect(-2, -2.5, 22, 4.5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(16, -1.5, 9, 2.5);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(4, -3.5, 5, 1.5);
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [previewTeam]);

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    setRoomCode(cleaned);
    if (error) onClearError();
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onJoinRoom(roomCode, nickname);
  };

  const displayCallsign = nickname.trim() || 'UNASSIGNED';

  return (
    <div className="relative min-h-[100dvh] lg:h-[100dvh] w-full flex flex-col justify-between overflow-x-hidden overflow-y-auto bg-[#0d1117] text-[#e6edf3]">
      {/* Full-Screen Atmospheric Combat Backdrop + 500ms Crossfade Wallpapers + Scrim */}
      <div className="fixed inset-0 pointer-events-none select-none overflow-hidden">
        {/* Classic Dark Tactical Grid (Always underneath for Classic Dark or missing-image fallback) */}
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#121822] via-[#0d1117] to-[#06090e]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(34, 211, 238, 0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(34, 211, 238, 0.05) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        {/* 6 Scenario Wallpapers with 500ms Opacity Crossfade */}
        {HOME_SCENES.filter((s) => s.wallpaperUrl !== null).map((s) => {
          const isActive = sceneId === s.id && !failedScenes[s.id];
          return (
            <img
              key={s.id}
              src={s.wallpaperUrl!}
              alt={`${s.label} backdrop`}
              onError={() => setFailedScenes((prev) => ({ ...prev, [s.id]: true }))}
              className={`absolute inset-0 h-full w-full object-cover object-center scale-[1.02] brightness-[0.82] contrast-[1.08] transition-opacity duration-500 ease-out ${
                isActive ? 'opacity-100' : 'opacity-0'
              }`}
            />
          );
        })}

        {/* Directional Dark Scrim + Edge Vignette for High-Contrast Readability */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(13,17,23,0.92) 0%, rgba(13,17,23,0.62) 55%, rgba(13,17,23,0.80) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 75% at 62% 45%, rgba(13, 17, 23, 0.14) 0%, rgba(13, 17, 23, 0.65) 72%, rgba(7, 10, 15, 0.92) 100%)',
          }}
        />
        <div className="absolute inset-0 scanline-overlay" />
        <canvas ref={emberCanvasRef} className="absolute inset-0 w-full h-full" />
      </div>

      {/* Main AAA Left-Aligned Layout */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-4 sm:py-6 flex flex-col justify-between gap-4">
        {/* Middle Split: Left Vertical Action Stack (with Hero Logo) + Right Operator Profile Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center my-auto py-1">
          {/* Left Vertical Action Stack */}
          <section
            aria-label="Primary deployment menu"
            className="lg:col-span-6 xl:col-span-5 flex flex-col gap-3 w-full max-w-md"
          >
            <h1 className="sr-only">VECTOR ZERO</h1>
            <img
              src="/hero-logo.png"
              alt="VECTOR ZERO"
              className="w-full max-w-[440px] mx-auto block object-contain -mt-2 mb-2 mix-blend-lighten select-none pointer-events-none drop-shadow-[0_6px_24px_rgba(0,229,255,0.18)]"
              style={{
                WebkitMaskImage:
                  'radial-gradient(ellipse 80% 75% at 50% 50%, black 58%, transparent 98%)',
                maskImage:
                  'radial-gradient(ellipse 80% 75% at 50% 50%, black 58%, transparent 98%)',
              }}
            />

            <p className="text-center max-w-[440px] mx-auto mb-5 text-sm sm:text-base text-[#b8c6d6] font-medium tracking-wide leading-relaxed">
              High-velocity jetpack combat across fortified outposts, zero-G orbitals, and custom-built arenas.
            </p>

            {/* 1. CREATE OPERATION */}
            <button
              type="button"
              disabled={!connected || busy}
              onClick={() => onCreateRoom(nickname)}
              className="hud-button w-full h-14 px-5 flex items-center justify-between text-left border-amber-400/70 shadow-[inset_3px_0_0_rgba(245,158,11,0.95),0_0_22px_rgba(245,158,11,0.22)] hover:border-amber-300 disabled:opacity-45 disabled:pointer-events-none"
            >
              <span className="flex items-center gap-3">
                <Plus className="w-5 h-5 text-amber-400 shrink-0" />
                <span>
                  <span className="block text-base sm:text-lg font-bold text-[#f0f6fc] leading-none">
                    {busy ? 'INITIALIZING OP...' : 'CREATE OPERATION'}
                  </span>
                  <span className="block text-[11px] font-sans font-semibold tracking-wider text-amber-300/85 mt-1">
                    HOST NEW SQUAD LOBBY · 4-LETTER CODE
                  </span>
                </span>
              </span>
              <ArrowRight className="w-4 h-4 text-amber-400 shrink-0" />
            </button>

            {/* 2. JOIN SQUAD (Expands inline 4-char code entry) */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                aria-expanded={joinExpanded}
                onClick={() => setJoinExpanded((v) => !v)}
                className="hud-button w-full h-14 px-5 flex items-center justify-between text-left"
              >
                <span className="flex items-center gap-3">
                  <Users className="w-5 h-5 text-cyan-400 shrink-0" />
                  <span>
                    <span className="block text-base sm:text-lg font-bold text-[#f0f6fc] leading-none">
                      JOIN SQUAD
                    </span>
                    <span className="block text-[11px] font-sans font-semibold tracking-wider text-cyan-300/80 mt-1">
                      DEPLOY VIA 4-LETTER SECTOR CODE
                    </span>
                  </span>
                </span>
                <ArrowRight
                  className={`w-4 h-4 text-cyan-400 shrink-0 transition-transform duration-200 ${
                    joinExpanded ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {joinExpanded && (
                <form
                  onSubmit={handleJoinSubmit}
                  className="hud-panel p-3 flex items-center gap-2.5"
                >
                  <label htmlFor="room-code" className="sr-only">
                    4-letter squad room code
                  </label>
                  <input
                    id="room-code"
                    type="text"
                    maxLength={4}
                    value={roomCode}
                    onChange={handleCodeChange}
                    placeholder="CODE"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    className="flex-1 min-w-0 h-11 px-3 bg-[#080c11] border border-cyan-500/35 text-[#f0f6fc] placeholder-[#4b5868] font-mono-num text-lg tracking-[0.32em] uppercase text-center focus:outline-none focus-visible:border-cyan-400 transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!connected || busy || roomCode.length !== 4}
                    className="hud-button h-11 px-5 text-xs sm:text-sm text-cyan-200 disabled:opacity-45 disabled:pointer-events-none inline-flex items-center gap-1.5 shrink-0"
                  >
                    <span>DEPLOY</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>

            {/* 3. COMBAT MAP EDITOR */}
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={() => onOpenEditor(customMaps[0] ?? undefined)}
                className="hud-button flex-1 h-14 px-5 flex items-center justify-between text-left"
              >
                <span className="flex items-center gap-3">
                  <MapIcon className="w-5 h-5 text-cyan-400 shrink-0" />
                  <span>
                    <span className="block text-base sm:text-lg font-bold text-[#f0f6fc] leading-none">
                      COMBAT MAP EDITOR
                    </span>
                    <span className="block text-[11px] font-sans font-semibold tracking-wider text-[#9fb1c4] mt-1">
                      {customMaps.length > 0
                        ? `OPEN SAVED: ${customMaps[0].name.toUpperCase()}`
                        : 'ARCHITECT CUSTOM ARENAS & SOLO TEST'}
                    </span>
                  </span>
                </span>
                <Edit3 className="w-4 h-4 text-cyan-400 shrink-0" />
              </button>

              {customMaps.length > 0 && (
                <button
                  type="button"
                  title="Create New Blank Map"
                  aria-label="Create New Blank Map"
                  onClick={() => onOpenEditor(undefined)}
                  className="hud-button w-14 h-14 flex items-center justify-center shrink-0 text-amber-400"
                >
                  <Plus className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* 4. ARSENAL & CONTROLS */}
            <button
              type="button"
              aria-expanded={arsenalOpen}
              onClick={() => setArsenalOpen((v) => !v)}
              className="hud-button w-full h-14 px-5 flex items-center justify-between text-left"
            >
              <span className="flex items-center gap-3">
                <Crosshair className="w-5 h-5 text-amber-400 shrink-0" />
                <span>
                  <span className="block text-base sm:text-lg font-bold text-[#f0f6fc] leading-none">
                    ARSENAL &amp; CONTROLS
                  </span>
                  <span className="block text-[11px] font-sans font-semibold tracking-wider text-[#9fb1c4] mt-1">
                    BALLISTICS BRIEFING · DESKTOP &amp; TOUCH BINDINGS
                  </span>
                </span>
              </span>
              <Gamepad2 className="w-4 h-4 text-cyan-400 shrink-0" />
            </button>

            {error && (
              <div
                role="alert"
                className="hud-panel px-4 py-2.5 border-red-500/50 text-xs font-mono-num text-red-300 flex items-center justify-between gap-2"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={onClearError}
                  aria-label="Dismiss alert"
                  className="text-red-300/80 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </section>

          {/* Right Side: Sleek Translucent OPERATOR PROFILE Card */}
          <section className="lg:col-span-6 xl:col-span-5 xl:col-start-8 w-full max-w-md lg:max-w-none lg:ml-auto">
            <div className="hud-panel p-5 sm:p-6 space-y-4">
              {/* Profile Header & Live Connection Telemetry */}
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <p className="text-[11px] font-mono-num uppercase tracking-[0.2em] text-cyan-400">
                    OPERATOR PROFILE
                  </p>
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide text-[#f0f6fc] truncate max-w-[210px]">
                    {displayCallsign}
                  </h2>
                </div>

                <div className="text-right font-mono-num">
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase ${
                      connected ? 'text-cyan-300' : 'text-amber-400'
                    }`}
                  >
                    {connected ? (
                      <Wifi className="w-3.5 h-3.5 text-cyan-400" />
                    ) : (
                      <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <span>{connected ? 'ONLINE' : 'SYNCING'}</span>
                  </div>
                  <div className="text-[11px] text-[#8b9bb0] mt-0.5">
                    PING{' '}
                    <span className="text-[#f0f6fc] font-bold">
                      {connected && pingMs !== null ? `${pingMs} ms` : '--'}
                    </span>
                    {activeRooms !== null && (
                      <span className="text-[#6e7f91]"> · {activeRooms} OPS</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Exosuit Silhouette Preview Bay */}
              <div className="relative bg-[#070b11]/90 border border-cyan-500/25 overflow-hidden">
                <canvas
                  ref={soldierCanvasRef}
                  className="block w-full h-36 sm:h-40"
                />
                <div className="absolute top-2 left-2.5 flex items-center gap-1.5 text-[10px] font-mono-num uppercase text-cyan-300/80">
                  <Radio className="w-3 h-3" />
                  <span>EXO-MK4 UNIT</span>
                </div>
                <div className="absolute top-2 right-2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPreviewTeam('red')}
                    className={`px-2 py-0.5 text-[10px] font-mono-num font-bold uppercase border transition-colors ${
                      previewTeam === 'red'
                        ? 'bg-red-900/70 border-red-400 text-red-100'
                        : 'bg-[#0d1117]/80 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    Alpha
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTeam('blue')}
                    className={`px-2 py-0.5 text-[10px] font-mono-num font-bold uppercase border transition-colors ${
                      previewTeam === 'blue'
                        ? 'bg-sky-900/70 border-sky-400 text-sky-100'
                        : 'bg-[#0d1117]/80 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    Bravo
                  </button>
                </div>
              </div>

              {/* Callsign Input */}
              <div>
                <label
                  htmlFor="nickname"
                  className="block text-[11px] font-mono-num uppercase tracking-[0.18em] font-semibold text-cyan-300/90 mb-1.5"
                >
                  Callsign Designation
                </label>
                <input
                  id="nickname"
                  type="text"
                  maxLength={16}
                  value={nickname}
                  onChange={(e) => {
                    onNicknameChange(e.target.value);
                    if (error) onClearError();
                  }}
                  placeholder="Enter operator callsign"
                  autoComplete="nickname"
                  className="w-full h-11 px-3.5 bg-[#080c11] border border-white/15 text-[#f0f6fc] placeholder-[#526071] text-base font-semibold tracking-wide focus:outline-none focus-visible:border-cyan-400 transition-colors"
                />
              </div>

              {/* Built-in Sectors Snapshot */}
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-mono-num text-[#8b9bb0]">
                <div className="bg-[#080c11]/80 border border-white/10 px-3 py-2 flex items-center justify-between">
                  <span>SECTORS</span>
                  <span className="text-[#f0f6fc] font-bold">
                    {BUILT_IN_MAPS.length + customMaps.length}
                  </span>
                </div>
                <div className="bg-[#080c11]/80 border border-white/10 px-3 py-2 flex items-center justify-between">
                  <span>MODES</span>
                  <span className="text-amber-400 font-bold">4 ACTIVE</span>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Footer Telemetry Line + Bottom-Right SCENE Switcher */}
        <footer className="border-t border-white/10 pt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs font-mono-num text-[#7d8e9f]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span>DESKTOP: A/D MOVE · W/SPACE THRUSTER · S DROP · LMB FIRE · RMB/G FRAG · E SWAP</span>
            <span className="hidden sm:inline">MOBILE: DUAL STICK OPTICS · AUTO-FIRE</span>
          </div>

          <label className="hud-glass border border-cyan-500/35 chamfer-sm px-2.5 py-1 inline-flex items-center gap-2 text-[11px] text-cyan-300 shrink-0 ml-auto">
            <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-bold tracking-wider">SCENE</span>
            <select
              aria-label="Select home screen scenario wallpaper"
              value={sceneId}
              onChange={(e) => handleSelectScene(e.target.value as HomeSceneId)}
              className="bg-[#080c11] border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-[#e6edf3] focus:outline-none focus-visible:border-cyan-400 cursor-pointer"
            >
              {HOME_SCENES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </footer>
      </main>

      {/* Arsenal & Controls Briefing Modal */}
      {arsenalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#070a0f]/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setArsenalOpen(false)}
        >
          <div
            className="hud-panel w-full max-w-2xl p-5 sm:p-6 space-y-5 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <p className="text-[11px] font-mono-num uppercase tracking-[0.2em] text-cyan-400">
                  COMBAT BRIEFING
                </p>
                <h2 className="font-display text-2xl font-bold uppercase text-[#f0f6fc]">
                  Arsenal &amp; Field Controls
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setArsenalOpen(false)}
                aria-label="Close briefing"
                className="hud-button w-9 h-9 flex items-center justify-center text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ARSENAL_PREVIEW_IDS.map((wId) => {
                const w = WEAPONS[wId];
                return (
                  <div
                    key={w.id}
                    className="bg-[#080c11]/90 border border-white/10 p-3.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-base uppercase text-[#f0f6fc]">
                        {w.name}
                      </span>
                      <span
                        className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 bg-[#0d1117] border border-white/15"
                        style={{ color: w.color }}
                      >
                        {w.shortName}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-num text-[#8b9bb0]">
                      <div>
                        DMG{' '}
                        <span className="text-[#f0f6fc] font-bold">
                          {w.pellets > 1 ? `${w.damage}x${w.pellets}` : w.damage}
                        </span>
                      </div>
                      <div>
                        MAG <span className="text-[#f0f6fc] font-bold">{w.magSize}</span>
                      </div>
                      <div>
                        RNG <span className="text-[#f0f6fc] font-bold">{w.range}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono-num">
              <div className="bg-[#080c11]/90 border border-white/10 p-3.5 space-y-1.5">
                <p className="text-cyan-400 font-bold uppercase">Desktop Bindings</p>
                <p className="text-[#9fb1c4]">A / D or Arrows · Strafe &amp; Run</p>
                <p className="text-[#9fb1c4]">W / Space · Jetpack Thruster</p>
                <p className="text-[#9fb1c4]">S / Down · Drop Through Platforms</p>
                <p className="text-[#9fb1c4]">Mouse · 360° Aim &amp; Primary Fire</p>
                <p className="text-[#9fb1c4]">Right-Click / G · Frag Grenade</p>
                <p className="text-[#9fb1c4]">E · Equip Crate / Swap · R Reload</p>
              </div>
              <div className="bg-[#080c11]/90 border border-white/10 p-3.5 space-y-1.5">
                <p className="text-amber-400 font-bold uppercase">Mobile Landscape</p>
                <p className="text-[#9fb1c4]">Left Stick · Run &amp; Upward Thruster</p>
                <p className="text-[#9fb1c4]">Right Stick · 360° Aim &amp; Auto-Fire</p>
                <p className="text-[#9fb1c4]">Edge Buttons · Frag Grenade &amp; Swap</p>
                <p className="text-[#9fb1c4]">UAV Radar · Top-Right Expand/Collapse</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
