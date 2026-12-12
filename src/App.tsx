import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { ArenaView } from './components/ArenaView.tsx';
import { HomeScreen } from './components/HomeScreen.tsx';
import { MapEditor } from './components/MapEditor.tsx';
import { OrientationPrompt } from './components/OrientationPrompt.tsx';
import { TeamLobby } from './components/TeamLobby.tsx';
import { soundEngine } from './game/audio.ts';
import {
  createBlankCustomMap,
  loadCustomMaps,
  upsertCustomMap,
} from './game/mapStorage.ts';
import type {
  ArenaMap,
  GameMode,
  GameSnapshotPayload,
  MatchSettings,
  RoomStatePayload,
  Team,
} from './shared/types.ts';

const NICKNAME_STORAGE_KEY = 'jetsquad_nickname';

function getInitialNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function getInviteCodeFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('room') || '';
  return raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

function syncRoomQueryParam(code: string | null): void {
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set('room', code);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', `${url.pathname}${url.search}`);
}

export function App() {
  const socketRef = useRef<Socket | null>(null);
  const [socketInstance, setSocketInstance] = useState<Socket | null>(null);
  const [socketId, setSocketId] = useState('');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nickname, setNickname] = useState<string>(() => getInitialNickname());
  const [inviteCode] = useState<string>(() => getInviteCodeFromUrl());
  const [room, setRoom] = useState<RoomStatePayload | null>(null);
  const [customMaps, setCustomMaps] = useState<ArenaMap[]>(() => loadCustomMaps());
  const [editingMap, setEditingMap] = useState<ArenaMap | null>(null);
  const initialSnapshotRef = useRef<GameSnapshotPayload | null>(null);

  const handleNicknameChange = useCallback((value: string) => {
    setNickname(value);
    try {
      localStorage.setItem(NICKNAME_STORAGE_KEY, value);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = io(`${wsProtocol}//${window.location.host}`, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 600,
    });
    socketRef.current = socket;
    setSocketInstance(socket);

    socket.on('connect', () => {
      setConnected(true);
      setSocketId(socket.id ?? '');
      setError(null);
    });

    socket.on('disconnect', () => {
      setConnected(false);
      soundEngine.setJetpackActive(false);
      soundEngine.setLowHealth(false);
    });

    socket.on('room:state', (state: RoomStatePayload) => {
      setRoom(state);
      syncRoomQueryParam(state.code);
    });

    socket.on('game:snapshot', (snap: GameSnapshotPayload) => {
      initialSnapshotRef.current = snap;
    });

    socket.on('match:ended', (state: RoomStatePayload) => {
      setRoom(state);
      soundEngine.setJetpackActive(false);
      soundEngine.setLowHealth(false);
    });

    return () => {
      soundEngine.setJetpackActive(false);
      soundEngine.setLowHealth(false);
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const handleCreateRoom = useCallback((rawName: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    soundEngine.unlock();
    setBusy(true);
    setError(null);
    socket.emit(
      'room:create',
      { nickname: rawName.trim() || 'Trooper' },
      (res: { ok: boolean; state?: RoomStatePayload; error?: string }) => {
        setBusy(false);
        if (!res?.ok) {
          setError(res?.error || 'Could not create room.');
          return;
        }
        if (res.state) {
          setRoom(res.state);
          syncRoomQueryParam(res.state.code);
        }
      }
    );
  }, []);

  const handleJoinRoom = useCallback((rawCode: string, rawName: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    const code = rawCode.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (code.length !== 4) {
      setError('Enter a 4-letter room code.');
      return;
    }
    soundEngine.unlock();
    setBusy(true);
    setError(null);
    socket.emit(
      'room:join',
      { code, nickname: rawName.trim() || 'Trooper' },
      (res: { ok: boolean; state?: RoomStatePayload; error?: string }) => {
        setBusy(false);
        if (!res?.ok) {
          setError(res?.error || 'Could not join room.');
          return;
        }
        if (res.state) {
          setRoom(res.state);
          syncRoomQueryParam(res.state.code);
        }
      }
    );
  }, []);

  const handleSwitchTeam = useCallback((team: Team) => {
    socketRef.current?.emit('room:switchTeam', { team });
  }, []);

  const handleAutoBalance = useCallback(() => {
    socketRef.current?.emit('room:autoBalance');
  }, []);

  const handleSelectMode = useCallback((mode: GameMode) => {
    socketRef.current?.emit('room:setMode', { mode, autoStart: false });
  }, []);

  const handleSwitchModeAndPlay = useCallback((mode: GameMode) => {
    soundEngine.unlock();
    socketRef.current?.emit('room:setMode', { mode, autoStart: true });
  }, []);

  const handleSelectMap = useCallback((map: ArenaMap) => {
    if (map.builtIn) {
      socketRef.current?.emit('room:selectMap', { mapId: map.id });
    } else {
      socketRef.current?.emit('room:selectMap', { customMap: map });
    }
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<MatchSettings>) => {
    socketRef.current?.emit('room:updateSettings', partial);
  }, []);

  const handleStartMatch = useCallback(() => {
    soundEngine.unlock();
    socketRef.current?.emit('room:start');
  }, []);

  const handlePlayAgain = useCallback(() => {
    soundEngine.unlock();
    socketRef.current?.emit('room:playAgain');
  }, []);

  const handleBackToLobby = useCallback(() => {
    socketRef.current?.emit('room:backToLobby');
  }, []);

  const handleLeaveRoom = useCallback(() => {
    soundEngine.setJetpackActive(false);
    soundEngine.setLowHealth(false);
    socketRef.current?.emit('room:leave');
    initialSnapshotRef.current = null;
    setRoom(null);
    setError(null);
    syncRoomQueryParam(null);
  }, []);

  const handleSaveCustomMap = useCallback(
    (saved: ArenaMap) => {
      const updated = upsertCustomMap(saved);
      setCustomMaps(updated);
      if (room && room.hostId === socketId) {
        socketRef.current?.emit('room:selectMap', { customMap: saved });
      }
    },
    [room, socketId]
  );

  if (editingMap) {
    return (
      <>
        <MapEditor
          initialMap={editingMap}
          onSaveMap={handleSaveCustomMap}
          onClose={() => setEditingMap(null)}
        />
        <OrientationPrompt />
      </>
    );
  }

  if (!room || !socketInstance) {
    return (
      <>
        <HomeScreen
          nickname={nickname}
          initialCode={inviteCode}
          connected={connected}
          busy={busy}
          error={error}
          customMaps={customMaps}
          onNicknameChange={handleNicknameChange}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onOpenEditor={(m) => setEditingMap(m ?? createBlankCustomMap())}
          onClearError={() => setError(null)}
        />
        <OrientationPrompt />
      </>
    );
  }

  if (room.phase === 'lobby') {
    return (
      <>
        <TeamLobby
          room={room}
          localPlayerId={socketId}
          customMaps={customMaps}
          onSwitchTeam={handleSwitchTeam}
          onAutoBalance={handleAutoBalance}
          onSelectMode={handleSelectMode}
          onSelectMap={handleSelectMap}
          onUpdateSettings={handleUpdateSettings}
          onEditMap={(m) => setEditingMap(m)}
          onCreateMap={() => setEditingMap(createBlankCustomMap())}
          onStartMatch={handleStartMatch}
          onLeaveRoom={handleLeaveRoom}
        />
        <OrientationPrompt />
      </>
    );
  }

  return (
    <>
      <ArenaView
        socket={socketInstance}
        room={room}
        localPlayerId={socketId}
        initialSnapshot={initialSnapshotRef.current}
        onPlayAgain={handlePlayAgain}
        onSwitchMode={handleSwitchModeAndPlay}
        onBackToLobby={handleBackToLobby}
        onLeaveRoom={handleLeaveRoom}
      />
      <OrientationPrompt />
    </>
  );
}

export default App;
