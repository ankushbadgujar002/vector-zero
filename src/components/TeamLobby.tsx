import React, { useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  LogOut,
  Map as MapIcon,
  Play,
  Plus,
  Scale,
  Shield,
  Sliders,
} from 'lucide-react';
import { BACKDROP_URL } from '../game/renderer.ts';
import { GAME_MODE_META, SETTINGS_PRESETS } from '../shared/constants.ts';
import { BUILT_IN_MAPS, MAP_THEME_LABELS } from '../shared/mapData.ts';
import type {
  ArenaMap,
  GameMode,
  MapTheme,
  MatchSettings,
  RoomStatePayload,
  StartingWeaponOption,
  Team,
} from '../shared/types.ts';

interface TeamLobbyProps {
  room: RoomStatePayload;
  localPlayerId: string;
  customMaps: ArenaMap[];
  onSwitchTeam: (team: Team) => void;
  onAutoBalance: () => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectMap: (map: ArenaMap) => void;
  onUpdateSettings: (partial: Partial<MatchSettings>) => void;
  onEditMap: (map: ArenaMap) => void;
  onCreateMap: () => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

type LobbyTab = 'arena' | 'rules';

const MODES: GameMode[] = ['tdm', 'death_race', 'hot_potato', 'koth'];

const THEME_PREVIEW_STYLES: Record<
  MapTheme,
  { bgTop: string; bgBot: string; solid: string; accent: string }
> = {
  jungle: { bgTop: '#131d19', bgBot: '#090d11', solid: '#47594b', accent: '#d97706' },
  cyber: { bgTop: '#0b1829', bgBot: '#060a10', solid: '#2f455e', accent: '#22d3ee' },
  volcanic: { bgTop: '#24120e', bgBot: '#0a0706', solid: '#4a3630', accent: '#ea580c' },
  orbital: { bgTop: '#101829', bgBot: '#05080f', solid: '#3f4c63', accent: '#38bdf8' },
  arctic: { bgTop: '#122130', bgBot: '#080e16', solid: '#4b6375', accent: '#7dd3fc' },
  desert: { bgTop: '#241810', bgBot: '#0d0906', solid: '#5e4937', accent: '#f59e0b' },
};

const MapMiniPreview: React.FC<{ map: ArenaMap }> = ({ map }) => {
  const style = THEME_PREVIEW_STYLES[map.theme] ?? THEME_PREVIEW_STYLES.jungle;
  const vbW = Math.max(100, map.width);
  const vbH = Math.max(100, map.height);

  return (
    <svg
      viewBox={`0 0 ${vbW} ${vbH}`}
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-11 sm:h-16 block bg-[#070b11]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-${map.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={style.bgTop} />
          <stop offset="100%" stopColor={style.bgBot} />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={vbW} height={vbH} fill={`url(#bg-${map.id})`} />

      {map.hazards.map((hz) => (
        <rect
          key={hz.id}
          x={hz.x}
          y={hz.y}
          width={hz.w}
          height={hz.h}
          fill="#ea580c"
          fillOpacity={0.45}
        />
      ))}

      {map.ramps.map((r) => {
        const pts =
          r.dir === 'up-right'
            ? `${r.x},${r.y + r.h} ${r.x + r.w},${r.y} ${r.x + r.w},${r.y + r.h}`
            : `${r.x},${r.y} ${r.x + r.w},${r.y + r.h} ${r.x},${r.y + r.h}`;
        return <polygon key={r.id} points={pts} fill={style.solid} fillOpacity={0.8} />;
      })}

      {map.solids.map((s) => (
        <rect
          key={s.id}
          x={s.x}
          y={s.y}
          width={s.w}
          height={s.h}
          fill={
            s.kind === 'base-red'
              ? '#991b1b'
              : s.kind === 'base-blue'
              ? '#1e40af'
              : style.solid
          }
          fillOpacity={s.kind === 'wall' || s.kind === 'ceiling' ? 0.55 : 0.92}
        />
      ))}

      {map.pickups.map((pk) => (
        <circle
          key={pk.id}
          cx={pk.x}
          cy={pk.y - 12}
          r={16}
          fill={pk.type === 'medkit' ? '#06b6d4' : style.accent}
        />
      ))}

      {map.spawns.map((sp, i) => (
        <circle
          key={`sp-${i}`}
          cx={sp.x}
          cy={sp.y}
          r={20}
          fill={sp.team === 'red' ? '#ef4444' : '#38bdf8'}
        />
      ))}
    </svg>
  );
};

export const TeamLobby: React.FC<TeamLobbyProps> = ({
  room,
  localPlayerId,
  customMaps,
  onSwitchTeam,
  onAutoBalance,
  onSelectMode,
  onSelectMap,
  onUpdateSettings,
  onEditMap,
  onCreateMap,
  onStartMatch,
  onLeaveRoom,
}) => {
  const [copied, setCopied] = useState(false);
  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('arena');

  const isHost = room.hostId === localPlayerId;
  const localPlayer = room.players.find((p) => p.id === localPlayerId);
  const redPlayers = room.players.filter((p) => p.team === 'red');
  const bluePlayers = room.players.filter((p) => p.team === 'blue');
  const allMaps = [...BUILT_IN_MAPS, ...customMaps];
  const s = room.settings;

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const renderRoster = (team: Team, members: typeof redPlayers) => {
    const isRed = team === 'red';
    const isOnTeam = localPlayer?.team === team;
    const isFull = members.length >= room.maxTeamSize;
    const emptySlots = Math.max(0, room.maxTeamSize - members.length);

    return (
      <div
        className={`hud-panel min-h-0 flex flex-col overflow-hidden border ${
          isRed ? 'border-red-500/35' : 'border-sky-500/35'
        }`}
      >
        <div
          className={`h-1 w-full shrink-0 ${
            isRed
              ? 'bg-gradient-to-r from-[#c53030] via-red-500 to-amber-500/70'
              : 'bg-gradient-to-r from-[#2b6cb0] via-sky-500 to-cyan-400/70'
          }`}
        />

        <div className="px-2.5 sm:px-3.5 py-1.5 sm:py-2.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2
              className={`font-display text-xs sm:text-base font-bold uppercase tracking-wider leading-none truncate ${
                isRed ? 'text-red-400' : 'text-sky-400'
              }`}
            >
              {isRed ? 'ALPHA (RED)' : 'BRAVO (BLUE)'}
            </h2>
            <p className="text-[10px] font-mono-num text-[#8b9bb0] mt-0.5 leading-none">
              UNITS{' '}
              <span className="text-[#f0f6fc] font-bold">
                {members.length}/{room.maxTeamSize}
              </span>
            </p>
          </div>

          <button
            type="button"
            disabled={isOnTeam || isFull}
            onClick={() => onSwitchTeam(team)}
            className={`hud-button h-7 px-2.5 text-[10px] font-bold whitespace-nowrap shrink-0 disabled:opacity-45 disabled:pointer-events-none ${
              isOnTeam
                ? 'border-slate-600/60 text-slate-300'
                : isRed
                ? 'border-red-400/65 text-red-100'
                : 'border-sky-400/65 text-sky-100'
            }`}
          >
            {isOnTeam ? 'ASSIGNED' : isFull ? 'FULL' : 'JOIN'}
          </button>
        </div>

        <ul className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/8 px-2.5 sm:px-3.5 py-0.5">
          {members.map((member) => {
            const isSelf = member.id === localPlayerId;
            return (
              <li
                key={member.id}
                className="h-7 sm:h-9 flex items-center justify-between gap-2 text-xs sm:text-sm"
              >
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rotate-45 shrink-0 ${
                      isRed ? 'bg-red-400' : 'bg-sky-400'
                    }`}
                  />
                  <span
                    className={`truncate font-semibold tracking-wide ${
                      isSelf ? 'text-amber-300' : 'text-[#f0f6fc]'
                    }`}
                  >
                    {member.nickname}
                  </span>
                  {isSelf && (
                    <span className="text-[9px] font-mono-num font-bold uppercase px-1 py-0.5 bg-amber-500/20 border border-amber-400/40 text-amber-300 leading-none shrink-0">
                      YOU
                    </span>
                  )}
                  {member.isHost && (
                    <span className="text-[9px] font-mono-num font-bold uppercase px-1 py-0.5 bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 leading-none shrink-0">
                      HOST
                    </span>
                  )}
                </div>

                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-emerald-950/60 border border-emerald-500/40 text-[9px] font-mono-num font-bold uppercase text-emerald-300 shrink-0 leading-none">
                  <Check className="w-2.5 h-2.5" />
                  <span className="hidden sm:inline">READY</span>
                </span>
              </li>
            );
          })}
          {Array.from({ length: emptySlots }).map((_, idx) => (
            <li
              key={`empty-${team}-${idx}`}
              className="h-7 sm:h-9 flex items-center justify-between text-[11px] font-mono-num uppercase text-[#475569]"
            >
              <span className="truncate">Open Slot</span>
              <span className="text-[9px] tracking-widest text-slate-600 shrink-0">STANDBY</span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#0d1117] text-[#e6edf3]">
      {/* Atmospheric Combat Staging Backdrop */}
      <div className="fixed inset-0 pointer-events-none select-none overflow-hidden">
        <img
          src={BACKDROP_URL}
          alt="Tactical outpost hangar backdrop"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-25 brightness-75"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 90% 80% at 50% 40%, rgba(13, 17, 23, 0.52) 0%, rgba(9, 13, 19, 0.94) 100%)',
          }}
        />
        <div className="absolute inset-0 scanline-overlay" />
      </div>

      <div className="relative z-10 flex-1 min-h-0 w-full max-w-7xl mx-auto flex flex-col">
        {/* Compact Top Command Header */}
        <header className="shrink-0 flex items-center justify-between gap-3 border-b border-white/10 px-3 sm:px-6 py-2 sm:py-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/favicon.png"
              alt="VECTOR ZERO"
              width={32}
              height={32}
              className="w-8 h-8 rounded object-cover border border-cyan-400/40 shrink-0"
            />
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-2 text-[10px] font-mono-num uppercase tracking-[0.18em] text-cyan-400 mb-0.5">
                <Shield className="w-3 h-3 text-amber-400" />
                <span>
                  SQUAD BRIEFING · {GAME_MODE_META[room.mode].shortName} ·{' '}
                  {Math.round((room.timeRemainingSec / 60) * 10) / 10}M
                </span>
              </div>
              <div className="flex items-center gap-2.5 min-w-0">
                <h1 className="font-display text-lg sm:text-2xl lg:text-3xl font-bold uppercase tracking-tight text-[#f0f6fc] truncate">
                  VECTOR ZERO <span className="text-cyan-400 hidden sm:inline">// BRIEFING</span>
                </h1>
                <span className="font-mono-num text-sm sm:text-lg font-bold tracking-[0.22em] text-amber-400 bg-[#080c11]/85 border border-amber-500/35 px-2 py-0.5 shrink-0">
                  {room.code}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="hud-button h-8 sm:h-9 px-2.5 sm:px-3.5 text-[11px] sm:text-xs text-cyan-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-cyan-400" />}
              <span>{copied ? 'COPIED' : 'COPY INVITE'}</span>
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="hud-button h-8 sm:h-9 px-2.5 sm:px-3 text-[11px] sm:text-xs border-red-500/40 text-slate-300 hover:text-red-200 hover:border-red-400/75 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ABORT</span>
            </button>
          </div>
        </header>

        {/* Zero-Scroll Middle Staging Area: Rosters (Left) + Tabbed Config Panel (Right) */}
        <main className="flex-1 min-h-0 grid grid-cols-12 gap-2.5 sm:gap-4 px-3 sm:px-6 py-2 sm:py-3 overflow-hidden">
          {/* Left: Alpha & Bravo Squad Rosters */}
          <section
            aria-label="Squad Rosters"
            className="col-span-5 lg:col-span-6 min-h-0 grid grid-rows-2 lg:grid-rows-1 lg:grid-cols-2 gap-2 sm:gap-3"
          >
            {renderRoster('red', redPlayers)}
            {renderRoster('blue', bluePlayers)}
          </section>

          {/* Right: Tabbed Arena/Mode & Custom Rules Panel */}
          <section
            aria-label="Mission Configuration"
            className="col-span-7 lg:col-span-6 min-h-0 hud-panel flex flex-col overflow-hidden"
          >
            <div className="shrink-0 flex items-center justify-between gap-2 px-2.5 sm:px-4 pt-2 pb-1.5 border-b border-white/10 bg-[#080c11]/75">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setLobbyTab('arena')}
                  className={`px-2.5 sm:px-3.5 py-1.5 chamfer-sm border text-[11px] sm:text-xs font-display font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    lobbyTab === 'arena'
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                      : 'bg-[#090d13]/85 border-white/12 text-[#8b9bb0] hover:text-white'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5 text-cyan-400" />
                  <span>ARENA &amp; MODE</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLobbyTab('rules')}
                  className={`px-2.5 sm:px-3.5 py-1.5 chamfer-sm border text-[11px] sm:text-xs font-display font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    lobbyTab === 'rules'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                      : 'bg-[#090d13]/85 border-white/12 text-[#8b9bb0] hover:text-white'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5 text-amber-400" />
                  <span>CUSTOM RULES</span>
                </button>
              </div>

              {lobbyTab === 'arena' && (
                <button
                  type="button"
                  onClick={onCreateMap}
                  className="hud-button h-7 sm:h-8 px-2.5 text-[10px] sm:text-[11px] text-amber-300 border-amber-400/50 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">NEW SECTOR</span>
                  <span className="sm:hidden">NEW</span>
                </button>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-4">
              {lobbyTab === 'arena' ? (
                <div className="space-y-2.5 sm:space-y-3.5">
                  {/* Game Mode Selector */}
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-mono-num uppercase tracking-wider text-cyan-400 mr-1">
                        MODE:
                      </span>
                      {MODES.map((m) => {
                        const meta = GAME_MODE_META[m];
                        const active = room.mode === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            disabled={!isHost}
                            onClick={() => onSelectMode(m)}
                            className={`px-2.5 py-1 chamfer-sm border text-[11px] sm:text-xs font-display font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-amber-600/25 border-amber-400 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                                : 'bg-[#090d13]/85 border-white/12 text-[#9fb1c4] hover:border-cyan-400/50 hover:text-white disabled:opacity-70'
                            }`}
                          >
                            {meta.shortName}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] font-mono-num text-[#9fb1c4] mt-1.5 truncate">
                      {GAME_MODE_META[room.mode].summary}
                    </p>
                  </div>

                  {/* Deployment Sector Cards */}
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-wider text-[#8b9bb0] mb-1.5">
                      <span>DEPLOYMENT SECTOR</span>
                      <span className="text-cyan-300 font-bold">
                        {room.mode === 'death_race' ? 'Gauntlet Sky-Track' : room.map.name}
                      </span>
                    </div>

                    {room.mode === 'death_race' ? (
                      <div className="p-3 sm:p-4 bg-[#080c11]/90 border border-cyan-500/40 text-xs text-cyan-200 flex items-center justify-between gap-3">
                        <span>
                          Jetpack Death-Race deploys on the dedicated{' '}
                          <strong>Gauntlet Sky-Track</strong> course with perimeter lasers and repulsor pads.
                        </span>
                        <span className="font-mono-num text-[10px] uppercase px-2 py-1 bg-cyan-500/15 border border-cyan-400/40 shrink-0">
                          LOCKED
                        </span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                        {allMaps.map((m) => {
                          const active = room.map.id === m.id;
                          return (
                            <div
                              key={m.id}
                              className={`group relative flex flex-col border transition-all overflow-hidden ${
                                active
                                  ? 'border-cyan-400 bg-cyan-950/30 shadow-[0_0_16px_rgba(6,182,212,0.2)]'
                                  : 'border-white/12 bg-[#090d13]/85 hover:border-cyan-500/45'
                              }`}
                            >
                              <button
                                type="button"
                                disabled={!isHost}
                                onClick={() => onSelectMap(m)}
                                className="text-left w-full focus:outline-none disabled:cursor-default"
                              >
                                <div className="relative overflow-hidden border-b border-white/10">
                                  <MapMiniPreview map={m} />
                                  {active && (
                                    <div className="absolute top-1 left-1 px-1.5 py-0.5 bg-cyan-500 text-[#070b11] font-mono-num text-[9px] font-bold uppercase tracking-wider leading-none">
                                      ACTIVE
                                    </div>
                                  )}
                                </div>
                                <div className="px-2 py-1.5 pr-7">
                                  <div className="font-display text-xs sm:text-sm font-bold uppercase text-[#f0f6fc] truncate leading-tight">
                                    {m.name}
                                  </div>
                                  <div className="text-[9px] sm:text-[10px] font-mono-num uppercase text-[#8b9bb0] truncate">
                                    {MAP_THEME_LABELS[m.theme]}
                                  </div>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => onEditMap(m)}
                                title={`Edit ${m.name}`}
                                aria-label={`Edit ${m.name}`}
                                className="absolute bottom-1.5 right-1.5 w-6 h-6 bg-[#0d1117]/90 border border-white/15 hover:border-amber-400 text-[#9fb1c4] hover:text-amber-400 inline-flex items-center justify-center transition-colors"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-[#8b9bb0]">
                    <span>
                      {isHost
                        ? 'Synced live to all squad members.'
                        : 'Host controls physics and combat parameters.'}
                    </span>
                  </div>

                  {/* Tactical Presets */}
                  <div>
                    <p className="text-[10px] font-mono-num uppercase tracking-wider text-cyan-400 mb-1.5">
                      Tactical Presets
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                      {SETTINGS_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onUpdateSettings(preset.settings)}
                          className="p-2 chamfer-sm bg-[#0d1117] hover:bg-[#161b22] disabled:opacity-50 border border-white/12 text-left transition-colors"
                        >
                          <div className="text-[11px] font-bold text-amber-400 truncate">
                            {preset.label}
                          </div>
                          <div className="text-[10px] text-[#7d8e9f] mt-0.5 leading-tight line-clamp-2">
                            {preset.description}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Physics & Thrusters */}
                  <div className="space-y-2.5">
                    <h3 className="text-[11px] font-mono-num uppercase tracking-wider font-bold text-cyan-400 border-b border-white/10 pb-1">
                      Physics &amp; Thrusters
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block text-xs">
                        <div className="flex justify-between mb-1">
                          <span>Gravity</span>
                          <span className="font-mono-num text-amber-400">
                            {s.gravityScale.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.2}
                          max={2.0}
                          step={0.05}
                          disabled={!isHost}
                          value={s.gravityScale}
                          onChange={(e) =>
                            onUpdateSettings({ gravityScale: Number(e.target.value) })
                          }
                          className="w-full accent-amber-500"
                        />
                      </label>

                      <label className="block text-xs">
                        <div className="flex justify-between mb-1">
                          <span>Move Speed</span>
                          <span className="font-mono-num text-amber-400">
                            {s.moveSpeedScale.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={2.0}
                          step={0.05}
                          disabled={!isHost}
                          value={s.moveSpeedScale}
                          onChange={(e) =>
                            onUpdateSettings({ moveSpeedScale: Number(e.target.value) })
                          }
                          className="w-full accent-amber-500"
                        />
                      </label>

                      <div className="text-xs space-y-1">
                        <div className="flex justify-between items-center">
                          <span>Jetpack Fuel</span>
                          <button
                            type="button"
                            disabled={!isHost}
                            onClick={() => onUpdateSettings({ infiniteFuel: !s.infiniteFuel })}
                            className={`px-2 py-0.5 text-[10px] font-mono-num font-bold ${
                              s.infiniteFuel
                                ? 'bg-amber-600 text-[#0d1117]'
                                : 'bg-slate-800 text-[#cbd5e1]'
                            }`}
                          >
                            {s.infiniteFuel
                              ? 'INFINITE'
                              : `${Math.round(s.fuelCapacityScale * 100)}%`}
                          </button>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={2.0}
                          step={0.1}
                          disabled={!isHost || s.infiniteFuel}
                          value={s.fuelCapacityScale}
                          onChange={(e) =>
                            onUpdateSettings({ fuelCapacityScale: Number(e.target.value) })
                          }
                          className="w-full accent-amber-500 disabled:opacity-40"
                        />
                      </div>

                      <label className="block text-xs">
                        <div className="flex justify-between mb-1">
                          <span>Fuel Recharge</span>
                          <span className="font-mono-num text-amber-400">
                            {s.fuelRechargeScale.toFixed(1)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={3.0}
                          step={0.1}
                          disabled={!isHost || s.infiniteFuel}
                          value={s.fuelRechargeScale}
                          onChange={(e) =>
                            onUpdateSettings({ fuelRechargeScale: Number(e.target.value) })
                          }
                          className="w-full accent-amber-500 disabled:opacity-40"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Ballistics & Armor */}
                  <div className="space-y-2.5">
                    <h3 className="text-[11px] font-mono-num uppercase tracking-wider font-bold text-cyan-400 border-b border-white/10 pb-1">
                      Ballistics &amp; Armor
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block text-xs">
                        <div className="flex justify-between mb-1">
                          <span>Max Armor</span>
                          <span className="font-mono-num text-amber-400">{s.maxHp} HP</span>
                        </div>
                        <input
                          type="range"
                          min={50}
                          max={500}
                          step={25}
                          disabled={!isHost}
                          value={s.maxHp}
                          onChange={(e) => onUpdateSettings({ maxHp: Number(e.target.value) })}
                          className="w-full accent-amber-500"
                        />
                      </label>

                      <div className="text-xs space-y-1">
                        <div className="flex justify-between items-center">
                          <span>Damage Scale</span>
                          <button
                            type="button"
                            disabled={!isHost}
                            onClick={() => onUpdateSettings({ instantKill: !s.instantKill })}
                            className={`px-2 py-0.5 text-[10px] font-mono-num font-bold ${
                              s.instantKill
                                ? 'bg-[#c53030] text-white'
                                : 'bg-slate-800 text-[#cbd5e1]'
                            }`}
                          >
                            {s.instantKill ? 'INSTANT-KILL' : `${s.damageScale.toFixed(1)}x`}
                          </button>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={3.0}
                          step={0.1}
                          disabled={!isHost || s.instantKill}
                          value={Math.min(3, s.damageScale)}
                          onChange={(e) =>
                            onUpdateSettings({ damageScale: Number(e.target.value) })
                          }
                          className="w-full accent-amber-500 disabled:opacity-40"
                        />
                      </div>

                      <label className="block text-xs">
                        <div className="flex justify-between mb-1">
                          <span>Muzzle Velocity</span>
                          <span className="font-mono-num text-amber-400">
                            {s.bulletSpeedScale.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={2.0}
                          step={0.05}
                          disabled={!isHost}
                          value={s.bulletSpeedScale}
                          onChange={(e) =>
                            onUpdateSettings({ bulletSpeedScale: Number(e.target.value) })
                          }
                          className="w-full accent-amber-500"
                        />
                      </label>

                      <div className="text-xs flex items-center justify-between bg-[#0d1117] border border-white/12 px-2.5 py-1.5">
                        <span>Friendly Fire</span>
                        <button
                          type="button"
                          disabled={!isHost}
                          onClick={() => onUpdateSettings({ friendlyFire: !s.friendlyFire })}
                          className={`px-2.5 py-0.5 font-mono-num font-bold text-[11px] ${
                            s.friendlyFire
                              ? 'bg-[#c53030] text-white'
                              : 'bg-slate-800 text-[#cbd5e1]'
                          }`}
                        >
                          {s.friendlyFire ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <label className="block text-xs sm:col-span-2">
                        <span className="block mb-1">Standard Issue Weapon</span>
                        <select
                          disabled={!isHost}
                          value={s.startingWeapon}
                          onChange={(e) =>
                            onUpdateSettings({
                              startingWeapon: e.target.value as StartingWeaponOption,
                            })
                          }
                          className="w-full h-9 px-2.5 bg-[#0d1117] border border-white/15 text-xs text-white"
                        >
                          <option value="assault">M4 Tactical (M4-TAC)</option>
                          <option value="sniper">M24 Anti-Materiel (M24-AM)</option>
                          <option value="shotgun">M870 Breacher (M870)</option>
                          <option value="rocket">AT-4 Launcher (AT-4)</option>
                          <option value="random">Random Ordnance Every Spawn</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Engagement Rules */}
                  <div className="space-y-2.5">
                    <h3 className="text-[11px] font-mono-num uppercase tracking-wider font-bold text-cyan-400 border-b border-white/10 pb-1">
                      Engagement Rules
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block text-xs">
                        <div className="flex justify-between mb-1">
                          <span>Kill Limit</span>
                          <span className="font-mono-num text-amber-400">{s.killLimit} kills</span>
                        </div>
                        <input
                          type="range"
                          min={5}
                          max={50}
                          step={5}
                          disabled={!isHost}
                          value={s.killLimit}
                          onChange={(e) => onUpdateSettings({ killLimit: Number(e.target.value) })}
                          className="w-full accent-amber-500"
                        />
                      </label>

                      <label className="block text-xs">
                        <div className="flex justify-between mb-1">
                          <span>Match Timer</span>
                          <span className="font-mono-num text-amber-400">
                            {Math.round(s.matchDurationSec / 60)} min
                          </span>
                        </div>
                        <input
                          type="range"
                          min={60}
                          max={900}
                          step={60}
                          disabled={!isHost}
                          value={s.matchDurationSec}
                          onChange={(e) =>
                            onUpdateSettings({ matchDurationSec: Number(e.target.value) })
                          }
                          className="w-full accent-amber-500"
                        />
                      </label>

                      <label className="block text-xs">
                        <div className="flex justify-between mb-1">
                          <span>Respawn Delay</span>
                          <span className="font-mono-num text-amber-400">
                            {s.respawnDelaySec.toFixed(1)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={5}
                          step={0.5}
                          disabled={!isHost}
                          value={s.respawnDelaySec}
                          onChange={(e) =>
                            onUpdateSettings({ respawnDelaySec: Number(e.target.value) })
                          }
                          className="w-full accent-amber-500"
                        />
                      </label>

                      <label className="block text-xs">
                        <div className="flex justify-between mb-1">
                          <span>Supply Drop Rate</span>
                          <span className="font-mono-num text-amber-400">
                            {s.crateRespawnScale.toFixed(1)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={2.0}
                          step={0.1}
                          disabled={!isHost}
                          value={s.crateRespawnScale}
                          onChange={(e) =>
                            onUpdateSettings({ crateRespawnScale: Number(e.target.value) })
                          }
                          className="w-full accent-amber-500"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </main>

        {/* Fixed Bottom DEPLOY Command Bar */}
        <footer className="shrink-0 border-t border-white/10 bg-[#090d13]/92 backdrop-blur-md px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-3">
          <div className="text-[10px] sm:text-xs font-mono-num text-[#8b9bb0] flex items-center gap-2 min-w-0 truncate">
            <span className="text-cyan-300 font-bold truncate">
              {room.mode === 'death_race' ? 'Gauntlet Sky-Track' : room.map.name}
            </span>
            <span className="text-slate-600">|</span>
            <span className="whitespace-nowrap">GRAV {s.gravityScale}x</span>
            <span className="hidden sm:inline">·</span>
            <span className="hidden sm:inline whitespace-nowrap">
              {s.infiniteFuel ? 'INF FUEL' : `FUEL ${Math.round(s.fuelCapacityScale * 100)}%`}
            </span>
            <span className="hidden md:inline">·</span>
            <span className="hidden md:inline whitespace-nowrap">{s.maxHp} HP</span>
            <span className="hidden md:inline">·</span>
            <span className="hidden md:inline whitespace-nowrap">
              {s.instantKill ? 'INSTANT-KILL' : `${s.damageScale}x DMG`}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isHost && (
              <button
                type="button"
                onClick={onAutoBalance}
                disabled={room.players.length < 2}
                className="hud-button h-9 sm:h-10 px-2.5 sm:px-3.5 text-[11px] sm:text-xs text-cyan-200 disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Scale className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden sm:inline">AUTO-BALANCE</span>
                <span className="sm:hidden">BALANCE</span>
              </button>
            )}

            {isHost ? (
              <button
                type="button"
                onClick={onStartMatch}
                className="hud-button h-9 sm:h-11 px-4 sm:px-6 text-xs sm:text-sm text-amber-100 border-amber-400/80 shadow-[inset_3px_0_0_rgba(245,158,11,0.95),0_0_20px_rgba(245,158,11,0.28)] hover:border-amber-300 inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 fill-current" />
                <span className="hidden sm:inline">DEPLOY TO COMBAT</span>
                <span className="sm:hidden">DEPLOY</span>
              </button>
            ) : (
              <div className="px-3 h-9 sm:h-10 flex items-center bg-[#080c11]/90 border border-amber-500/35 text-[10px] sm:text-xs font-mono-num uppercase tracking-wider text-amber-300 whitespace-nowrap">
                Awaiting Host Deploy...
              </div>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
