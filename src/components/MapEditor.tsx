import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Move,
  Play,
  Save,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DEFAULT_SETTINGS, WEAPONS } from '../shared/constants.ts';
import { cloneMap, MAP_THEME_LABELS } from '../shared/mapData.ts';
import { parseMapJson } from '../game/mapStorage.ts';
import type {
  ArenaMap,
  MapTheme,
  PickupType,
} from '../shared/types.ts';
import { ArenaView } from './ArenaView.tsx';

export type EditorTool =
  | 'select'
  | 'solid'
  | 'oneway'
  | 'cover'
  | 'spawn_red'
  | 'spawn_blue'
  | 'pickup_sniper'
  | 'pickup_shotgun'
  | 'pickup_rocket'
  | 'pickup_medkit'
  | 'bounce'
  | 'teleporter'
  | 'hazard';

type SelectedRef =
  | { kind: 'solid'; idx: number }
  | { kind: 'spawn'; idx: number }
  | { kind: 'pickup'; idx: number }
  | { kind: 'bounce'; idx: number }
  | { kind: 'teleporter'; idx: number }
  | { kind: 'hazard'; idx: number }
  | null;

interface MapEditorProps {
  initialMap: ArenaMap;
  onSaveMap: (map: ArenaMap) => void;
  onClose: () => void;
}

const GRID = 20;
const snap = (v: number) => Math.round(v / GRID) * GRID;
const MIN_ZOOM = 0.18;
const MAX_ZOOM = 1.4;

const MAP_SIZE_PRESETS = [
  { key: 'medium', label: 'Medium (3200 x 1800)', width: 3200, height: 1800 },
  { key: 'large', label: 'Large (4800 x 2400)', width: 4800, height: 2400 },
  { key: 'massive', label: 'Massive (5600 x 2600)', width: 5600, height: 2600 },
] as const;

const TOOL_BUTTONS: Array<{ id: EditorTool; label: string; group: string }> = [
  { id: 'select', label: 'Select / Move', group: 'Edit' },
  { id: 'solid', label: 'Solid Platform', group: 'Terrain' },
  { id: 'oneway', label: 'One-Way Platform', group: 'Terrain' },
  { id: 'cover', label: 'Cover Wall', group: 'Terrain' },
  { id: 'bounce', label: 'Bounce Pad', group: 'Special' },
  { id: 'teleporter', label: 'Teleporter Pair', group: 'Special' },
  { id: 'hazard', label: 'Lava Hazard', group: 'Special' },
  { id: 'spawn_red', label: 'Red Spawn', group: 'Spawns' },
  { id: 'spawn_blue', label: 'Blue Spawn', group: 'Spawns' },
  { id: 'pickup_sniper', label: 'Sniper Crate', group: 'Crates' },
  { id: 'pickup_shotgun', label: 'Shotgun Crate', group: 'Crates' },
  { id: 'pickup_rocket', label: 'Rocket Crate', group: 'Crates' },
  { id: 'pickup_medkit', label: 'Medkit Crate', group: 'Crates' },
];

export const MapEditor: React.FC<MapEditorProps> = ({ initialMap, onSaveMap, onClose }) => {
  const [map, setMap] = useState<ArenaMap>(() => {
    const cloned = cloneMap(initialMap);
    if (cloned.builtIn) {
      cloned.id = `custom_${Date.now()}`;
      cloned.name = `${cloned.name} Remix`;
      cloned.builtIn = false;
    }
    return cloned;
  });

  const [tool, setTool] = useState<EditorTool>('select');
  const [selected, setSelected] = useState<SelectedRef>(null);
  const [pendingTeleporterA, setPendingTeleporterA] = useState<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(() => (initialMap.width >= 4400 ? 0.34 : 0.45));
  const [pan, setPan] = useState(() => ({
    x: initialMap.width / 2,
    y: initialMap.height / 2,
  }));
  const [viewportSize, setViewportSize] = useState({ w: 1200, h: 700 });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [testPlaying, setTestPlaying] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniMapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportWrapRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keysPressedRef = useRef<Set<string>>(new Set());
  const panRef = useRef(pan);
  panRef.current = pan;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const mapSizeRef = useRef({ width: map.width, height: map.height });
  mapSizeRef.current = { width: map.width, height: map.height };

  const clampPan = (px: number, py: number, w = mapSizeRef.current.width, h = mapSizeRef.current.height) => ({
    x: Math.max(0, Math.min(w, px)),
    y: Math.max(0, Math.min(h, py)),
  });

  const dragRef = useRef<{
    mode: 'none' | 'pan' | 'create_rect' | 'move' | 'resize' | 'minimap' | 'scroll_x' | 'scroll_y';
    startWorldX: number;
    startWorldY: number;
    startScreenX: number;
    startScreenY: number;
    startPanX: number;
    startPanY: number;
    origRect?: { x: number; y: number; w: number; h: number };
    draftRect?: { x: number; y: number; w: number; h: number };
  }>({
    mode: 'none',
    startWorldX: 0,
    startWorldY: 0,
    startScreenX: 0,
    startScreenY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  const showNotice = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg((cur) => (cur === msg ? null : cur)), 2400);
  };

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - rect.width / 2) / zoom + pan.x,
      y: (sy - rect.height / 2) / zoom + pan.y,
    };
  };

  const handleResizeMapPreset = (newW: number, newH: number) => {
    setMap((prev) => {
      const next = cloneMap(prev);
      const oldW = next.width;
      next.width = newW;
      next.height = newH;

      next.solids = next.solids.map((s) => {
        if (s.id === 'floor') return { ...s, x: 0, y: newH - 120, w: newW, h: 120 };
        if (s.id === 'ceiling') return { ...s, x: 0, y: 0, w: newW, h: 44 };
        if (s.id === 'wall-left') return { ...s, x: 0, y: 0, w: 48, h: newH };
        if (s.id === 'wall-right') return { ...s, x: newW - 48, y: 0, w: 48, h: newH };
        let nx = s.x;
        let ny = s.y;
        if (s.id === 'base-blue' && oldW > 0) {
          nx = Math.max(60, newW - (oldW - s.x));
        }
        const nw = Math.min(s.w, Math.max(40, newW - 120));
        const nh = Math.min(s.h, Math.max(20, newH - 180));
        nx = Math.max(52, Math.min(newW - 52 - nw, nx));
        ny = Math.max(48, Math.min(newH - 124 - nh, ny));
        return { ...s, x: nx, y: ny, w: nw, h: nh };
      });

      next.hazards = next.hazards.map((hz) => {
        const nw = Math.min(hz.w, Math.max(40, newW - 120));
        const nh = Math.min(hz.h, Math.max(40, newH - 160));
        return {
          ...hz,
          x: Math.max(52, Math.min(newW - 52 - nw, hz.x)),
          y: Math.max(48, Math.min(newH - 120 - nh, hz.y)),
          w: nw,
          h: nh,
        };
      });

      next.spawns = next.spawns.map((sp) => ({
        ...sp,
        x: Math.max(72, Math.min(newW - 72, sp.x)),
        y: Math.max(96, Math.min(newH - 120, sp.y)),
      }));

      next.pickups = next.pickups.map((pk) => ({
        ...pk,
        x: Math.max(72, Math.min(newW - 72, pk.x)),
        y: Math.max(88, Math.min(newH - 120, pk.y)),
      }));

      next.bouncePads = next.bouncePads.map((bp) => ({
        ...bp,
        x: Math.max(90, Math.min(newW - 90, bp.x)),
        y: Math.max(88, Math.min(newH - 120, bp.y)),
      }));

      next.teleporters = next.teleporters.map((tp) => ({
        ...tp,
        ax: Math.max(72, Math.min(newW - 72, tp.ax)),
        ay: Math.max(88, Math.min(newH - 120, tp.ay)),
        bx: Math.max(72, Math.min(newW - 72, tp.bx)),
        by: Math.max(88, Math.min(newH - 120, tp.by)),
      }));

      return next;
    });
    setSelected(null);
    setPan({ x: newW / 2, y: newH / 2 });
    setZoom(newW >= 4400 ? 0.3 : 0.42);
    showNotice(`Arena resized to ${newW} x ${newH}`);
  };

  const deleteSelected = () => {
    if (!selected) return;
    setMap((prev) => {
      const next = cloneMap(prev);
      if (selected.kind === 'solid') {
        const target = next.solids[selected.idx];
        if (target && ['floor', 'ceiling', 'wall-left', 'wall-right'].includes(target.id)) {
          showNotice('Outer arena boundaries cannot be deleted.');
          return prev;
        }
        next.solids.splice(selected.idx, 1);
      } else if (selected.kind === 'spawn') {
        next.spawns.splice(selected.idx, 1);
      } else if (selected.kind === 'pickup') {
        next.pickups.splice(selected.idx, 1);
      } else if (selected.kind === 'bounce') {
        next.bouncePads.splice(selected.idx, 1);
      } else if (selected.kind === 'teleporter') {
        next.teleporters.splice(selected.idx, 1);
      } else if (selected.kind === 'hazard') {
        next.hazards.splice(selected.idx, 1);
      }
      return next;
    });
    setSelected(null);
  };

  useEffect(() => {
    const PAN_KEYS = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      if (testPlaying) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
        return;
      }
      if (PAN_KEYS.has(e.code)) {
        e.preventDefault();
        keysPressedRef.current.add(e.code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysPressedRef.current.clear();
    };

    let rafId = 0;
    let lastTime = performance.now();
    const tickPan = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const keys = keysPressedRef.current;
      if (!testPlaying && keys.size > 0) {
        let vx = 0;
        let vy = 0;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) vx -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) vx += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) vy -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) vy += 1;
        if (vx !== 0 || vy !== 0) {
          const speed = 940 / Math.max(MIN_ZOOM, zoomRef.current);
          const cur = panRef.current;
          setPan(clampPan(cur.x + vx * speed * dt, cur.y + vy * speed * dt));
        }
      }
      rafId = requestAnimationFrame(tickPan);
    };
    rafId = requestAnimationFrame(tickPan);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  });

  // Track viewport size for proportional edge scrollbars & mini-map viewport rectangle
  useEffect(() => {
    const el = viewportWrapRef.current;
    if (!el || testPlaying) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setViewportSize({ w: Math.max(1, rect.width), h: Math.max(1, rect.height) });
    };
    updateSize();
    const obs = new ResizeObserver(updateSize);
    obs.observe(el);
    return () => obs.disconnect();
  }, [testPlaying]);

  // Render Editor Canvas
  useEffect(() => {
    if (testPlaying) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;

      ctx.fillStyle = '#090c10';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-pan.x, -pan.y);

      // Arena Bounds Backdrop
      ctx.fillStyle =
        map.theme === 'cyber'
          ? '#08111c'
          : map.theme === 'volcanic'
          ? '#160c0a'
          : map.theme === 'orbital'
          ? '#090d17'
          : map.theme === 'arctic'
          ? '#0c1824'
          : map.theme === 'desert'
          ? '#18110b'
          : '#0d1417';
      ctx.fillRect(0, 0, map.width, map.height);

      // Grid lines (every 100px major, 20px subtle)
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1 / zoom;
      for (let gx = 0; gx <= map.width; gx += 100) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, map.height);
        ctx.stroke();
      }
      for (let gy = 0; gy <= map.height; gy += 100) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(map.width, gy);
        ctx.stroke();
      }

      // Solids
      map.solids.forEach((s, idx) => {
        const isSel = selected?.kind === 'solid' && selected.idx === idx;
        ctx.fillStyle =
          s.kind === 'oneway'
            ? '#0ea5e9'
            : s.kind === 'cover'
            ? '#64748b'
            : s.kind === 'base-red'
            ? '#991b1b'
            : s.kind === 'base-blue'
            ? '#1e40af'
            : '#33413d';
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.strokeStyle = isSel ? '#fbbf24' : '#0f172a';
        ctx.lineWidth = (isSel ? 3 : 1.5) / zoom;
        ctx.strokeRect(s.x, s.y, s.w, s.h);

        if (isSel && !['floor', 'ceiling', 'wall-left', 'wall-right'].includes(s.id)) {
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(s.x + s.w - 14, s.y + s.h - 14, 14, 14);
        }
      });

      // Hazards
      map.hazards.forEach((hz, idx) => {
        const isSel = selected?.kind === 'hazard' && selected.idx === idx;
        ctx.fillStyle = 'rgba(239, 68, 68, 0.55)';
        ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
        ctx.strokeStyle = isSel ? '#fbbf24' : '#fb923c';
        ctx.lineWidth = (isSel ? 3 : 1.5) / zoom;
        ctx.strokeRect(hz.x, hz.y, hz.w, hz.h);
        if (isSel) {
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(hz.x + hz.w - 14, hz.y + hz.h - 14, 14, 14);
        }
      });

      // Bounce Pads
      map.bouncePads.forEach((bp, idx) => {
        const isSel = selected?.kind === 'bounce' && selected.idx === idx;
        ctx.fillStyle = '#10b981';
        ctx.fillRect(bp.x - bp.w / 2, bp.y - 12, bp.w, 12);
        if (isSel) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 3 / zoom;
          ctx.strokeRect(bp.x - bp.w / 2 - 4, bp.y - 16, bp.w + 8, 20);
        }
      });

      // Teleporter Pairs
      map.teleporters.forEach((tp, idx) => {
        const isSel = selected?.kind === 'teleporter' && selected.idx === idx;
        ctx.strokeStyle = tp.color;
        ctx.lineWidth = 2 / zoom;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(tp.ax, tp.ay - 20);
        ctx.lineTo(tp.bx, tp.by - 20);
        ctx.stroke();
        ctx.setLineDash([]);

        for (const [label, px, py] of [
          ['A', tp.ax, tp.ay],
          ['B', tp.bx, tp.by],
        ] as const) {
          ctx.fillStyle = tp.color;
          ctx.beginPath();
          ctx.arc(px, py - 20, 16, 0, Math.PI * 2);
          ctx.fill();
          if (isSel) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 3 / zoom;
            ctx.stroke();
          }
          ctx.fillStyle = '#0b1210';
          ctx.font = '700 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, px, py - 20);
        }
      });

      if (pendingTeleporterA) {
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3 / zoom;
        ctx.beginPath();
        ctx.arc(pendingTeleporterA.x, pendingTeleporterA.y - 20, 18, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Spawns
      map.spawns.forEach((sp, idx) => {
        const isSel = selected?.kind === 'spawn' && selected.idx === idx;
        ctx.fillStyle = sp.team === 'red' ? '#ef4444' : '#3b82f6';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y - 18, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isSel ? '#fbbf24' : '#ffffff';
        ctx.lineWidth = (isSel ? 3.5 : 2) / zoom;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sp.team === 'red' ? 'R' : 'B', sp.x, sp.y - 18);
      });

      // Pickups
      map.pickups.forEach((pk, idx) => {
        const isSel = selected?.kind === 'pickup' && selected.idx === idx;
        const color =
          pk.type === 'medkit'
            ? '#10b981'
            : pk.type === 'sniper'
            ? '#22d3ee'
            : pk.type === 'shotgun'
            ? '#fb923c'
            : '#f43f5e';
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = isSel ? '#fbbf24' : color;
        ctx.lineWidth = (isSel ? 3.5 : 2.5) / zoom;
        ctx.fillRect(pk.x - 18, pk.y - 34, 36, 28);
        ctx.strokeRect(pk.x - 18, pk.y - 34, 36, 28);
        ctx.fillStyle = color;
        ctx.font = '700 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          pk.type === 'medkit' ? 'HP' : WEAPONS[pk.type].shortName,
          pk.x,
          pk.y - 20
        );
      });

      // Draft rectangle while dragging
      if (dragRef.current.mode === 'create_rect' && dragRef.current.draftRect) {
        const dr = dragRef.current.draftRect;
        ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5 / zoom;
        ctx.fillRect(dr.x, dr.y, dr.w, dr.h);
        ctx.strokeRect(dr.x, dr.y, dr.w, dr.h);
      }

      ctx.restore();
    };

    const raf = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [map, zoom, pan, selected, pendingTeleporterA, testPlaying]);

  // Render Corner Mini-Map Overview
  useEffect(() => {
    if (testPlaying) return;
    const mm = miniMapCanvasRef.current;
    if (!mm) return;
    const ctx = mm.getContext('2d');
    if (!ctx) return;

    const mw = 192;
    const mh = 96;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    mm.width = mw * dpr;
    mm.height = mh * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, mw, mh);

    const sx = mw / Math.max(1, map.width);
    const sy = mh / Math.max(1, map.height);
    const scale = Math.min(sx, sy);
    const ox = (mw - map.width * scale) / 2;
    const oy = (mh - map.height * scale) / 2;

    ctx.save();
    ctx.translate(ox, oy);

    ctx.fillStyle =
      map.theme === 'cyber'
        ? '#0a1624'
        : map.theme === 'volcanic'
        ? '#1a0e0c'
        : map.theme === 'orbital'
        ? '#0b101d'
        : map.theme === 'arctic'
        ? '#0e1d2b'
        : map.theme === 'desert'
        ? '#1d140d'
        : '#0e171a';
    ctx.fillRect(0, 0, map.width * scale, map.height * scale);

    for (const s of map.solids) {
      ctx.fillStyle =
        s.kind === 'oneway'
          ? '#0ea5e9'
          : s.kind === 'base-red'
          ? '#991b1b'
          : s.kind === 'base-blue'
          ? '#1e40af'
          : '#3d524c';
      ctx.fillRect(s.x * scale, s.y * scale, Math.max(1.5, s.w * scale), Math.max(1.5, s.h * scale));
    }

    for (const hz of map.hazards) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.78)';
      ctx.fillRect(hz.x * scale, hz.y * scale, Math.max(2, hz.w * scale), Math.max(2, hz.h * scale));
    }

    for (const bp of map.bouncePads) {
      ctx.fillStyle = '#10b981';
      ctx.fillRect((bp.x - bp.w / 2) * scale, (bp.y - 10) * scale, Math.max(3, bp.w * scale), 3);
    }

    for (const sp of map.spawns) {
      ctx.fillStyle = sp.team === 'red' ? '#ef4444' : '#3b82f6';
      ctx.beginPath();
      ctx.arc(sp.x * scale, (sp.y - 14) * scale, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pk of map.pickups) {
      ctx.fillStyle = pk.type === 'medkit' ? '#34d399' : '#fbbf24';
      ctx.fillRect(pk.x * scale - 1.5, pk.y * scale - 2.5, 3, 3);
    }

    // Current viewport box
    const visW = viewportSize.w / zoom;
    const visH = viewportSize.h / zoom;
    const vx = (pan.x - visW / 2) * scale;
    const vy = (pan.y - visH / 2) * scale;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.5;
    ctx.fillStyle = 'rgba(34, 211, 238, 0.12)';
    ctx.fillRect(vx, vy, visW * scale, visH * scale);
    ctx.strokeRect(vx, vy, visW * scale, visH * scale);

    ctx.restore();
  }, [map, zoom, pan, viewportSize, testPlaying]);

  const hitTest = (wx: number, wy: number): { ref: SelectedRef; resizeHandle: boolean } => {
    // Check resize handle of currently selected solid/hazard
    if (selected?.kind === 'solid') {
      const s = map.solids[selected.idx];
      if (s && wx >= s.x + s.w - 22 && wx <= s.x + s.w + 10 && wy >= s.y + s.h - 22 && wy <= s.y + s.h + 10) {
        return { ref: selected, resizeHandle: true };
      }
    }
    if (selected?.kind === 'hazard') {
      const hz = map.hazards[selected.idx];
      if (hz && wx >= hz.x + hz.w - 22 && wx <= hz.x + hz.w + 10 && wy >= hz.y + hz.h - 22 && wy <= hz.y + hz.h + 10) {
        return { ref: selected, resizeHandle: true };
      }
    }

    for (let i = map.spawns.length - 1; i >= 0; i--) {
      const sp = map.spawns[i];
      if (Math.hypot(wx - sp.x, wy - (sp.y - 18)) <= 22) {
        return { ref: { kind: 'spawn', idx: i }, resizeHandle: false };
      }
    }
    for (let i = map.pickups.length - 1; i >= 0; i--) {
      const pk = map.pickups[i];
      if (Math.abs(wx - pk.x) <= 22 && Math.abs(wy - (pk.y - 20)) <= 20) {
        return { ref: { kind: 'pickup', idx: i }, resizeHandle: false };
      }
    }
    for (let i = map.bouncePads.length - 1; i >= 0; i--) {
      const bp = map.bouncePads[i];
      if (Math.abs(wx - bp.x) <= bp.w / 2 + 8 && Math.abs(wy - (bp.y - 6)) <= 16) {
        return { ref: { kind: 'bounce', idx: i }, resizeHandle: false };
      }
    }
    for (let i = map.teleporters.length - 1; i >= 0; i--) {
      const tp = map.teleporters[i];
      if (Math.hypot(wx - tp.ax, wy - (tp.ay - 20)) <= 22 || Math.hypot(wx - tp.bx, wy - (tp.by - 20)) <= 22) {
        return { ref: { kind: 'teleporter', idx: i }, resizeHandle: false };
      }
    }
    for (let i = map.hazards.length - 1; i >= 0; i--) {
      const hz = map.hazards[i];
      if (wx >= hz.x && wx <= hz.x + hz.w && wy >= hz.y && wy <= hz.y + hz.h) {
        return { ref: { kind: 'hazard', idx: i }, resizeHandle: false };
      }
    }
    for (let i = map.solids.length - 1; i >= 0; i--) {
      const s = map.solids[i];
      if (wx >= s.x && wx <= s.x + s.w && wy >= s.y && wy <= s.y + s.h) {
        return { ref: { kind: 'solid', idx: i }, resizeHandle: false };
      }
    }
    return { ref: null, resizeHandle: false };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const wpt = screenToWorld(e.clientX, e.clientY);

    // Middle mouse or Alt+click always pans
    if (e.button === 1 || e.button === 2 || e.altKey) {
      dragRef.current = {
        mode: 'pan',
        startWorldX: wpt.x,
        startWorldY: wpt.y,
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      return;
    }

    const sx = snap(wpt.x);
    const sy = snap(wpt.y);

    if (tool === 'select') {
      const hit = hitTest(wpt.x, wpt.y);
      setSelected(hit.ref);
      if (!hit.ref) {
        dragRef.current = {
          mode: 'pan',
          startWorldX: wpt.x,
          startWorldY: wpt.y,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          startPanX: pan.x,
          startPanY: pan.y,
        };
        return;
      }

      if (hit.ref.kind === 'solid') {
        const s = map.solids[hit.ref.idx];
        if (['floor', 'ceiling', 'wall-left', 'wall-right'].includes(s.id)) return;
        dragRef.current = {
          mode: hit.resizeHandle ? 'resize' : 'move',
          startWorldX: wpt.x,
          startWorldY: wpt.y,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          startPanX: pan.x,
          startPanY: pan.y,
          origRect: { x: s.x, y: s.y, w: s.w, h: s.h },
        };
      } else if (hit.ref.kind === 'hazard') {
        const hz = map.hazards[hit.ref.idx];
        dragRef.current = {
          mode: hit.resizeHandle ? 'resize' : 'move',
          startWorldX: wpt.x,
          startWorldY: wpt.y,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          startPanX: pan.x,
          startPanY: pan.y,
          origRect: { x: hz.x, y: hz.y, w: hz.w, h: hz.h },
        };
      } else if (hit.ref.kind === 'spawn') {
        const sp = map.spawns[hit.ref.idx];
        dragRef.current = {
          mode: 'move',
          startWorldX: wpt.x,
          startWorldY: wpt.y,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          startPanX: pan.x,
          startPanY: pan.y,
          origRect: { x: sp.x, y: sp.y, w: 0, h: 0 },
        };
      } else if (hit.ref.kind === 'pickup') {
        const pk = map.pickups[hit.ref.idx];
        dragRef.current = {
          mode: 'move',
          startWorldX: wpt.x,
          startWorldY: wpt.y,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          startPanX: pan.x,
          startPanY: pan.y,
          origRect: { x: pk.x, y: pk.y, w: 0, h: 0 },
        };
      } else if (hit.ref.kind === 'bounce') {
        const bp = map.bouncePads[hit.ref.idx];
        dragRef.current = {
          mode: 'move',
          startWorldX: wpt.x,
          startWorldY: wpt.y,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          startPanX: pan.x,
          startPanY: pan.y,
          origRect: { x: bp.x, y: bp.y, w: 0, h: 0 },
        };
      }
      return;
    }

    if (tool === 'solid' || tool === 'oneway' || tool === 'cover' || tool === 'hazard') {
      dragRef.current = {
        mode: 'create_rect',
        startWorldX: sx,
        startWorldY: sy,
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        draftRect: { x: sx, y: sy, w: 40, h: 20 },
      };
      return;
    }

    if (tool === 'spawn_red' || tool === 'spawn_blue') {
      const team = tool === 'spawn_red' ? 'red' : 'blue';
      setMap((prev) => ({
        ...prev,
        spawns: [...prev.spawns, { x: sx, y: sy, team }],
      }));
      return;
    }

    if (tool.startsWith('pickup_')) {
      const pType = tool.replace('pickup_', '') as PickupType;
      setMap((prev) => ({
        ...prev,
        pickups: [
          ...prev.pickups,
          { id: `pk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, x: sx, y: sy, type: pType, respawnSec: 16 },
        ],
      }));
      return;
    }

    if (tool === 'bounce') {
      setMap((prev) => ({
        ...prev,
        bouncePads: [
          ...prev.bouncePads,
          { id: `bp_${Date.now()}`, x: sx, y: sy, w: 74, impulseY: -960 },
        ],
      }));
      return;
    }

    if (tool === 'teleporter') {
      if (!pendingTeleporterA) {
        setPendingTeleporterA({ x: sx, y: sy });
        showNotice('Click destination point for Teleporter B');
      } else {
        const colors = ['#22d3ee', '#e879f9', '#34d399', '#fbbf24'];
        const color = colors[map.teleporters.length % colors.length];
        setMap((prev) => ({
          ...prev,
          teleporters: [
            ...prev.teleporters,
            {
              id: `tp_${Date.now()}`,
              ax: pendingTeleporterA.x,
              ay: pendingTeleporterA.y,
              bx: sx,
              by: sy,
              color,
            },
          ],
        }));
        setPendingTeleporterA(null);
        showNotice('Teleporter pair connected');
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (d.mode === 'none') return;

    if (d.mode === 'pan') {
      setPan(
        clampPan(
          d.startPanX - (e.clientX - d.startScreenX) / zoom,
          d.startPanY - (e.clientY - d.startScreenY) / zoom
        )
      );
      return;
    }

    const wpt = screenToWorld(e.clientX, e.clientY);

    if (d.mode === 'create_rect') {
      const x1 = snap(wpt.x);
      const y1 = snap(wpt.y);
      const rx = Math.min(d.startWorldX, x1);
      const ry = Math.min(d.startWorldY, y1);
      const rw = Math.max(20, Math.abs(x1 - d.startWorldX));
      const rh = Math.max(20, Math.abs(y1 - d.startWorldY));
      d.draftRect = { x: rx, y: ry, w: rw, h: rh };
      // Force repaint via lightweight noop state update
      setZoom((z) => z);
      return;
    }

    if (!selected || !d.origRect) return;
    const dx = snap(wpt.x - d.startWorldX);
    const dy = snap(wpt.y - d.startWorldY);

    if (d.mode === 'move') {
      setMap((prev) => {
        const next = cloneMap(prev);
        if (selected.kind === 'solid' && next.solids[selected.idx]) {
          next.solids[selected.idx].x = d.origRect!.x + dx;
          next.solids[selected.idx].y = d.origRect!.y + dy;
        } else if (selected.kind === 'hazard' && next.hazards[selected.idx]) {
          next.hazards[selected.idx].x = d.origRect!.x + dx;
          next.hazards[selected.idx].y = d.origRect!.y + dy;
        } else if (selected.kind === 'spawn' && next.spawns[selected.idx]) {
          next.spawns[selected.idx].x = d.origRect!.x + dx;
          next.spawns[selected.idx].y = d.origRect!.y + dy;
        } else if (selected.kind === 'pickup' && next.pickups[selected.idx]) {
          next.pickups[selected.idx].x = d.origRect!.x + dx;
          next.pickups[selected.idx].y = d.origRect!.y + dy;
        } else if (selected.kind === 'bounce' && next.bouncePads[selected.idx]) {
          next.bouncePads[selected.idx].x = d.origRect!.x + dx;
          next.bouncePads[selected.idx].y = d.origRect!.y + dy;
        }
        return next;
      });
    } else if (d.mode === 'resize') {
      setMap((prev) => {
        const next = cloneMap(prev);
        if (selected.kind === 'solid' && next.solids[selected.idx]) {
          next.solids[selected.idx].w = Math.max(20, d.origRect!.w + dx);
          next.solids[selected.idx].h = Math.max(20, d.origRect!.h + dy);
        } else if (selected.kind === 'hazard' && next.hazards[selected.idx]) {
          next.hazards[selected.idx].w = Math.max(40, d.origRect!.w + dx);
          next.hazards[selected.idx].h = Math.max(40, d.origRect!.h + dy);
        }
        return next;
      });
    }
  };

  const handlePointerUp = () => {
    const d = dragRef.current;
    if (d.mode === 'create_rect' && d.draftRect) {
      const r = d.draftRect;
      if (tool === 'hazard') {
        setMap((prev) => ({
          ...prev,
          hazards: [...prev.hazards, { id: `hz_${Date.now()}`, x: r.x, y: r.y, w: r.w, h: r.h, kind: 'lava', dps: 46 }],
        }));
      } else {
        const kind = tool === 'oneway' ? 'oneway' : tool === 'cover' ? 'cover' : 'platform';
        setMap((prev) => ({
          ...prev,
          solids: [
            ...prev.solids,
            {
              id: `plat_${Date.now()}`,
              x: r.x,
              y: r.y,
              w: r.w,
              h: kind === 'oneway' ? 24 : r.h,
              kind,
            },
          ],
        }));
      }
    }
    dragRef.current.mode = 'none';
    dragRef.current.draftRect = undefined;
  };

  const handleExportJson = () => {
    const json = JSON.stringify(map, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${map.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'arena'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Exported Map JSON');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const imported = parseMapJson(text);
    if (!imported) {
      showNotice('Invalid map JSON file.');
      return;
    }
    setMap(imported);
    setSelected(null);
    setPan({ x: imported.width / 2, y: imported.height / 2 });
    setZoom(imported.width >= 4400 ? 0.34 : 0.45);
    showNotice(`Imported "${imported.name}"`);
    e.target.value = '';
  };

  const handleSave = () => {
    onSaveMap(map);
    showNotice('Saved map to browser library');
  };

  if (testPlaying) {
    return (
      <ArenaView
        soloTestMap={map}
        room={{
          code: 'TEST',
          phase: 'playing',
          mode: 'tdm',
          hostId: 'solo',
          players: [{ id: 'solo', nickname: 'Tester', team: 'red', kills: 0, deaths: 0, score: 0, isHost: true }],
          scores: { red: 0, blue: 0 },
          timeRemainingSec: 999,
          killLimit: 15,
          maxTeamSize: 4,
          winner: null,
          map,
          settings: { ...DEFAULT_SETTINGS, crateRespawnScale: 0.5 },
        }}
        localPlayerId="solo"
        initialSnapshot={null}
        onPlayAgain={() => {}}
        onBackToLobby={() => setTestPlaying(false)}
        onLeaveRoom={() => setTestPlaying(false)}
      />
    );
  }

  return (
    <div className="h-[100dvh] w-screen flex flex-col bg-[#0d1117] text-[#e6edf3] overflow-hidden">
      {/* Top Tactical Architect Toolbar */}
      <header className="shrink-0 border-b border-slate-700/80 bg-[#161b22] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 chamfer-sm bg-[#0d1117] hover:bg-[#1f2630] border border-slate-600/70 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <input
            type="text"
            maxLength={32}
            value={map.name}
            onChange={(e) => setMap((prev) => ({ ...prev, name: e.target.value }))}
            aria-label="Map Name"
            className="h-9 px-3 bg-[#0d1117] border border-slate-700/80 text-sm font-semibold text-white w-44 sm:w-56 focus:outline-none focus-visible:border-cyan-400"
          />

          <select
            value={map.theme}
            onChange={(e) => setMap((prev) => ({ ...prev, theme: e.target.value as MapTheme }))}
            aria-label="Background Theme"
            className="h-9 px-3 bg-[#0d1117] border border-slate-700/80 text-xs font-semibold text-[#e6edf3] focus:outline-none"
          >
            {Object.entries(MAP_THEME_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={
              MAP_SIZE_PRESETS.find((p) => p.width === map.width && p.height === map.height)?.key ??
              'custom'
            }
            onChange={(e) => {
              const preset = MAP_SIZE_PRESETS.find((p) => p.key === e.target.value);
              if (preset) handleResizeMapPreset(preset.width, preset.height);
            }}
            aria-label="Map Size"
            className="h-9 px-3 bg-[#0d1117] border border-slate-700/80 text-xs font-semibold text-[#e6edf3] focus:outline-none"
          >
            {MAP_SIZE_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
            {!MAP_SIZE_PRESETS.some((p) => p.width === map.width && p.height === map.height) && (
              <option value="custom">
                Current ({map.width} x {map.height})
              </option>
            )}
          </select>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-3 chamfer-sm bg-[#0d1117] hover:bg-[#1f2630] border border-slate-600/70 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-cyan-400" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="h-9 px-3 chamfer-sm bg-[#0d1117] hover:bg-[#1f2630] border border-slate-600/70 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setTestPlaying(true)}
            className="h-9 px-3.5 chamfer-sm bg-cyan-600 hover:bg-cyan-500 text-[#0d1117] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Test Play Solo</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="h-9 px-4 chamfer-sm bg-amber-600 hover:bg-amber-500 text-[#0d1117] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Map</span>
          </button>
        </div>
      </header>

      {/* Main Editor Workspace */}
      <div className="flex-1 flex min-h-0">
        {/* Left Palette */}
        <aside className="w-52 shrink-0 border-r border-slate-700/80 bg-[#12161d] p-3 overflow-y-auto flex flex-col gap-1.5">
          {TOOL_BUTTONS.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                setTool(btn.id);
                setPendingTeleporterA(null);
              }}
              className={`w-full text-left px-3 py-2 chamfer-sm text-xs font-semibold transition-colors whitespace-nowrap ${
                tool === btn.id
                  ? 'bg-amber-600 text-[#0d1117] font-bold'
                  : 'bg-[#161b22] hover:bg-[#1f2630] border border-slate-800 text-[#cbd5e1]'
              }`}
            >
              {btn.label}
            </button>
          ))}

          {selected && (
            <button
              type="button"
              onClick={deleteSelected}
              className="mt-3 w-full px-3 py-2 chamfer-sm bg-[#c53030]/25 hover:bg-[#c53030]/45 border border-[#c53030]/60 text-red-200 text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected</span>
            </button>
          )}

          <div className="mt-auto pt-3 border-t border-slate-800 text-[11px] font-mono-num text-[#7d8e9f] space-y-1">
            <p>Drag platforms/hazards to draw or resize corner handle.</p>
            <p>WASD / Arrows, Right-click, or edge bars to pan.</p>
            <p>Click or drag corner mini-map to jump sectors.</p>
          </div>
        </aside>

        {/* Canvas Viewport */}
        <div ref={viewportWrapRef} className="relative flex-1 min-w-0 bg-[#090c10]">
          <canvas
            ref={canvasRef}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onWheel={(e) => {
              const factor = e.deltaY < 0 ? 1.1 : 0.9;
              setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z * factor)));
            }}
            className="w-full h-full block cursor-crosshair touch-none"
          />

          {/* Interactive Corner Mini-Map Overview */}
          {(() => {
            const jumpFromMiniMap = (clientX: number, clientY: number) => {
              const mm = miniMapCanvasRef.current;
              if (!mm) return;
              const rect = mm.getBoundingClientRect();
              const mw = rect.width;
              const mh = rect.height;
              const scale = Math.min(mw / Math.max(1, map.width), mh / Math.max(1, map.height));
              const ox = (mw - map.width * scale) / 2;
              const oy = (mh - map.height * scale) / 2;
              const wx = (clientX - rect.left - ox) / scale;
              const wy = (clientY - rect.top - oy) / scale;
              setPan(clampPan(wx, wy));
            };

            const visW = viewportSize.w / zoom;
            const visH = viewportSize.h / zoom;
            const thumbWPct = Math.min(100, Math.max(8, (visW / map.width) * 100));
            const thumbHPct = Math.min(100, Math.max(10, (visH / map.height) * 100));
            const maxLeftPct = Math.max(0, 100 - thumbWPct);
            const maxTopPct = Math.max(0, 100 - thumbHPct);
            const thumbLeftPct = Math.max(0, Math.min(maxLeftPct, ((pan.x - visW / 2) / map.width) * 100));
            const thumbTopPct = Math.max(0, Math.min(maxTopPct, ((pan.y - visH / 2) / map.height) * 100));

            return (
              <>
                <div className="absolute bottom-6 left-4 hud-glass border border-cyan-500/40 chamfer-sm p-1.5 select-none">
                  <div className="flex items-center justify-between text-[9px] font-mono-num uppercase tracking-wider text-cyan-300/90 px-0.5 pb-1">
                    <span>Sector Overview</span>
                    <span>
                      {map.width}x{map.height}
                    </span>
                  </div>
                  <canvas
                    ref={miniMapCanvasRef}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      jumpFromMiniMap(e.clientX, e.clientY);
                    }}
                    onPointerMove={(e) => {
                      if (e.buttons !== 1) return;
                      jumpFromMiniMap(e.clientX, e.clientY);
                    }}
                    className="w-48 h-24 block cursor-pointer border border-slate-700/80"
                  />
                </div>

                {/* Horizontal Edge Scrollbar */}
                <div
                  role="scrollbar"
                  aria-orientation="horizontal"
                  aria-label="Pan horizontally"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    setPan(clampPan(ratio * map.width, panRef.current.y));
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons !== 1) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    setPan(clampPan(ratio * map.width, panRef.current.y));
                  }}
                  className="absolute bottom-1.5 left-4 right-6 h-2.5 bg-[#0d1117]/90 border border-slate-700/70 cursor-ew-resize"
                >
                  <div
                    className="absolute top-0 bottom-0 bg-cyan-500/55 hover:bg-cyan-400/75"
                    style={{ left: `${thumbLeftPct}%`, width: `${thumbWPct}%` }}
                  />
                </div>

                {/* Vertical Edge Scrollbar */}
                <div
                  role="scrollbar"
                  aria-orientation="vertical"
                  aria-label="Pan vertically"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                    setPan(clampPan(panRef.current.x, ratio * map.height));
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons !== 1) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                    setPan(clampPan(panRef.current.x, ratio * map.height));
                  }}
                  className="absolute top-3 right-1.5 bottom-6 w-2.5 bg-[#0d1117]/90 border border-slate-700/70 cursor-ns-resize"
                >
                  <div
                    className="absolute left-0 right-0 bg-cyan-500/55 hover:bg-cyan-400/75"
                    style={{ top: `${thumbTopPct}%`, height: `${thumbHPct}%` }}
                  />
                </div>
              </>
            );
          })()}

          {/* Zoom Controls */}
          <div className="absolute bottom-6 right-6 flex items-center gap-1.5 hud-glass border border-cyan-500/35 chamfer-sm p-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z * 0.85))}
              aria-label="Zoom out"
              className="w-8 h-8 hover:bg-white/10 inline-flex items-center justify-center"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="font-mono-num text-xs px-1.5">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z * 1.15))}
              aria-label="Zoom in"
              className="w-8 h-8 hover:bg-white/10 inline-flex items-center justify-center"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setPan({ x: map.width / 2, y: map.height / 2 });
                setZoom(map.width >= 4400 ? 0.34 : 0.45);
              }}
              aria-label="Center view"
              className="w-8 h-8 hover:bg-white/10 inline-flex items-center justify-center"
            >
              <Move className="w-4 h-4" />
            </button>
          </div>

          {statusMsg && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 hud-glass border border-amber-500/60 text-amber-300 px-4 py-1.5 text-xs font-mono-num font-semibold">
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
