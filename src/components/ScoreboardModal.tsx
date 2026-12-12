import React from 'react';
import { LogOut, RotateCcw, Users, X } from 'lucide-react';
import { GAME_MODE_META } from '../shared/constants.ts';
import type { GameMode, Team } from '../shared/types.ts';

export interface ScoreRow {
  id: string;
  nickname: string;
  team: Team;
  kills: number;
  deaths: number;
  score?: number;
  raceRank?: number;
  raceProgress?: number;
  alive?: boolean;
}

interface ScoreboardModalProps {
  mode: 'live' | 'ended';
  gameMode: GameMode;
  roomCode: string;
  scores: { red: number; blue: number };
  winner: Team | 'draw' | null;
  winnerPlayerName?: string | null;
  players: ScoreRow[];
  localPlayerId: string;
  isHost: boolean;
  onClose?: () => void;
  onPlayAgain?: () => void;
  onSwitchMode?: (nextMode: GameMode) => void;
  onBackToLobby?: () => void;
  onLeaveRoom?: () => void;
}

const MODES: GameMode[] = ['tdm', 'death_race', 'hot_potato', 'koth'];

function sortRows(rows: ScoreRow[], gameMode: GameMode): ScoreRow[] {
  return [...rows].sort((a, b) => {
    if (gameMode === 'death_race') {
      const ra = a.raceRank && a.raceRank > 0 ? a.raceRank : 999;
      const rb = b.raceRank && b.raceRank > 0 ? b.raceRank : 999;
      if (ra !== rb) return ra - rb;
      return (b.raceProgress ?? 0) - (a.raceProgress ?? 0);
    }
    return (
      b.kills - a.kills ||
      a.deaths - b.deaths ||
      a.nickname.localeCompare(b.nickname)
    );
  });
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  mode,
  gameMode,
  roomCode,
  scores,
  winner,
  winnerPlayerName,
  players,
  localPlayerId,
  isHost,
  onClose,
  onPlayAgain,
  onSwitchMode,
  onBackToLobby,
  onLeaveRoom,
}) => {
  const redRows = sortRows(players.filter((p) => p.team === 'red'), gameMode);
  const blueRows = sortRows(players.filter((p) => p.team === 'blue'), gameMode);

  let heading = 'Combat Standings';
  if (mode === 'ended') {
    if ((gameMode === 'death_race' || gameMode === 'hot_potato') && winnerPlayerName) {
      heading = `${winnerPlayerName} Victorious`;
    } else if (winner === 'red') {
      heading = 'Alpha Squad Wins';
    } else if (winner === 'blue') {
      heading = 'Bravo Squad Wins';
    } else {
      heading = 'Stalemate';
    }
  }

  const headingColor =
    mode === 'live'
      ? 'text-[#f0f6fc]'
      : winner === 'red'
      ? 'text-red-400'
      : winner === 'blue'
      ? 'text-sky-400'
      : 'text-amber-400';

  const renderTable = (team: Team, rows: ScoreRow[]) => {
    const isRed = team === 'red';
    return (
      <div className="min-w-0 bg-[#0d1117]/80 border border-slate-700/70 p-4">
        <div
          className={`flex items-baseline justify-between pb-2 border-b ${
            isRed ? 'border-[#c53030]/45' : 'border-[#2b6cb0]/45'
          }`}
        >
          <h3 className={`font-display text-xl font-bold uppercase ${isRed ? 'text-red-400' : 'text-sky-400'}`}>
            {isRed ? 'Alpha · Red' : 'Bravo · Blue'}
          </h3>
          <span className="font-mono-num text-2xl font-bold text-[#f0f6fc]">
            {isRed ? scores.red : scores.blue}
          </span>
        </div>

        <table className="w-full text-left border-collapse mt-1">
          <thead>
            <tr className="text-[11px] font-mono-num uppercase text-[#7d8e9f] border-b border-slate-800">
              <th className="py-2 font-medium">Operator</th>
              {gameMode === 'death_race' ? (
                <th className="py-2 font-medium text-right w-24">Sector</th>
              ) : (
                <>
                  <th className="py-2 font-medium text-right w-14">Kills</th>
                  <th className="py-2 font-medium text-right w-16">Deaths</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/75 text-sm">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-4 text-xs font-mono-num text-[#526071]">
                  No operators assigned
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const isSelf = r.id === localPlayerId;
                return (
                  <tr key={r.id}>
                    <td
                      className={`py-2.5 pr-2 truncate max-w-[160px] ${
                        isSelf ? 'font-bold text-amber-400' : 'text-[#e6edf3]'
                      }`}
                    >
                      {r.nickname}
                    </td>
                    {gameMode === 'death_race' ? (
                      <td className="py-2.5 text-right font-mono-num font-semibold text-cyan-300">
                        {r.raceRank && r.raceRank > 0
                          ? `#${r.raceRank}`
                          : `${Math.round((r.raceProgress ?? 0) * 100)}%`}
                      </td>
                    ) : (
                      <>
                        <td className="py-2.5 text-right font-mono-num font-semibold text-[#f0f6fc]">
                          {r.kills}
                        </td>
                        <td className="py-2.5 text-right font-mono-num text-[#8b9bb0]">{r.deaths}</td>
                      </>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070a0e]/82 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div className="w-full max-w-2xl tactical-panel border border-slate-700/80 chamfer-md text-[#e6edf3] overflow-hidden">
        <div className="h-1 w-full hazard-stripes" />
        <div className="p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-700/70">
            <div>
              <p className="text-xs text-cyan-400/90 font-mono-num uppercase tracking-wider">
                Sector {roomCode} · {GAME_MODE_META[gameMode].name} ·{' '}
                {mode === 'ended' ? 'After-Action Report' : 'Live Telemetry'}
              </p>
              <h2 className={`font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight mt-0.5 ${headingColor}`}>
                {heading}
              </h2>
            </div>
            {mode === 'live' && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close scoreboard"
                className="w-10 h-10 hover:bg-white/10 text-[#9fb1c4] hover:text-white inline-flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 mt-5">
            {renderTable('red', redRows)}
            {renderTable('blue', blueRows)}
          </div>

          {mode === 'ended' && (
            <div className="mt-6 pt-5 border-t border-slate-700/70 space-y-4">
              {isHost && onSwitchMode && (
                <div>
                  <p className="text-xs font-mono-num uppercase tracking-wider text-[#8b9bb0] mb-2">
                    Switch Mode / Next Game
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {MODES.map((m) => {
                      const active = m === gameMode;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onSwitchMode(m)}
                          className={`h-9 px-3 chamfer-sm text-xs font-semibold uppercase tracking-wider border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-amber-600/25 border-amber-500 text-amber-300'
                              : 'bg-[#0d1117] hover:bg-[#161b22] border-slate-700/80 text-[#cbd5e1]'
                          }`}
                        >
                          {GAME_MODE_META[m].name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                {onLeaveRoom && (
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="h-10 px-3.5 chamfer-sm hover:bg-red-950/60 border border-transparent hover:border-red-500/40 text-xs font-semibold uppercase tracking-wider text-[#9fb1c4] hover:text-red-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Leave</span>
                  </button>
                )}

                {isHost ? (
                  <div className="flex items-center gap-2.5 ml-auto">
                    {onBackToLobby && (
                      <button
                        type="button"
                        onClick={onBackToLobby}
                        className="h-11 px-4 chamfer-sm bg-[#161b22] hover:bg-[#1f2630] border border-slate-600/70 text-xs font-semibold uppercase tracking-wider text-[#e6edf3] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <Users className="w-4 h-4 text-cyan-400" />
                        <span>Lobby</span>
                      </button>
                    )}
                    {onPlayAgain && (
                      <button
                        type="button"
                        onClick={onPlayAgain}
                        className="h-11 px-5 chamfer-sm bg-amber-600 hover:bg-amber-500 active:bg-amber-700 text-[#0d1117] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Play Again</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs font-mono-num uppercase tracking-wider text-amber-400 ml-auto">
                    Awaiting host deployment command...
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
