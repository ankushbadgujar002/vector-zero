import { cloneMap } from '../shared/mapData.ts';
import type { ArenaMap } from '../shared/types.ts';

const CUSTOM_MAPS_KEY = 'jetsquad_custom_maps_v2';

export function loadCustomMaps(): ArenaMap[] {
  try {
    const raw = localStorage.getItem(CUSTOM_MAPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((m): m is ArenaMap => m && typeof m.id === 'string' && Array.isArray(m.solids));
  } catch {
    return [];
  }
}

export function saveCustomMaps(maps: ArenaMap[]): void {
  try {
    localStorage.setItem(CUSTOM_MAPS_KEY, JSON.stringify(maps));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertCustomMap(map: ArenaMap): ArenaMap[] {
  const list = loadCustomMaps();
  const clean = cloneMap({ ...map, builtIn: false });
  const idx = list.findIndex((m) => m.id === clean.id);
  if (idx >= 0) {
    list[idx] = clean;
  } else {
    list.unshift(clean);
  }
  saveCustomMaps(list);
  return list;
}

export function deleteCustomMap(id: string): ArenaMap[] {
  const list = loadCustomMaps().filter((m) => m.id !== id);
  saveCustomMaps(list);
  return list;
}

export function createBlankCustomMap(): ArenaMap {
  return {
    id: `custom_${Date.now()}`,
    name: 'New Outpost',
    theme: 'jungle',
    width: 3200,
    height: 1800,
    builtIn: false,
    solids: [
      { id: 'floor', x: 0, y: 1680, w: 3200, h: 120, kind: 'ground', moss: true },
      { id: 'ceiling', x: 0, y: 0, w: 3200, h: 40, kind: 'ceiling' },
      { id: 'wall-left', x: 0, y: 0, w: 48, h: 1800, kind: 'wall' },
      { id: 'wall-right', x: 3152, y: 0, w: 48, h: 1800, kind: 'wall' },
      { id: 'mid-plat', x: 1260, y: 1120, w: 680, h: 32, kind: 'platform', hazard: true },
    ],
    ramps: [],
    bouncePads: [],
    teleporters: [],
    hazards: [],
    lasers: [],
    spawns: [
      { x: 220, y: 1650, team: 'red' },
      { x: 2980, y: 1650, team: 'blue' },
    ],
    pickups: [
      { id: 'pk-mid', x: 1600, y: 1120, type: 'rocket', respawnSec: 20 },
    ],
    props: [],
    kothSpots: [{ x: 1600, y: 1120, r: 110 }],
  };
}

export function parseMapJson(jsonText: string): ArenaMap | null {
  try {
    const parsed = JSON.parse(jsonText) as Partial<ArenaMap>;
    if (!parsed || typeof parsed.name !== 'string' || !Array.isArray(parsed.solids)) {
      return null;
    }
    const width = typeof parsed.width === 'number' ? Math.max(1600, Math.min(6000, parsed.width)) : 3200;
    const height = typeof parsed.height === 'number' ? Math.max(900, Math.min(2800, parsed.height)) : 1800;
    const theme =
      parsed.theme === 'cyber' ||
      parsed.theme === 'volcanic' ||
      parsed.theme === 'orbital' ||
      parsed.theme === 'arctic' ||
      parsed.theme === 'desert' ||
      parsed.theme === 'jungle'
        ? parsed.theme
        : 'jungle';

    return {
      id: `custom_${Date.now()}`,
      name: parsed.name.trim().slice(0, 32) || 'Imported Arena',
      theme,
      width,
      height,
      builtIn: false,
      solids: parsed.solids,
      ramps: Array.isArray(parsed.ramps) ? parsed.ramps : [],
      bouncePads: Array.isArray(parsed.bouncePads) ? parsed.bouncePads : [],
      teleporters: Array.isArray(parsed.teleporters) ? parsed.teleporters : [],
      hazards: Array.isArray(parsed.hazards) ? parsed.hazards : [],
      lasers: Array.isArray(parsed.lasers) ? parsed.lasers : [],
      spawns: Array.isArray(parsed.spawns) && parsed.spawns.length > 0
        ? parsed.spawns
        : [
            { x: 180, y: height - 150, team: 'red' },
            { x: width - 180, y: height - 150, team: 'blue' },
          ],
      pickups: Array.isArray(parsed.pickups) ? parsed.pickups : [],
      props: Array.isArray(parsed.props) ? parsed.props : [],
      kothSpots: Array.isArray(parsed.kothSpots) ? parsed.kothSpots : undefined,
      raceStart: parsed.raceStart,
      raceFinish: parsed.raceFinish,
    };
  } catch {
    return null;
  }
}
