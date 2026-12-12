import type { ArenaMap, MapTheme } from './types.ts';

export const MAP_THEME_LABELS: Record<MapTheme, string> = {
  jungle: 'Jungle Outpost',
  cyber: 'Cyber Reactor',
  volcanic: 'Volcanic Foundry',
  orbital: 'Zero-G Orbital',
  arctic: 'Arctic Outpost',
  desert: 'Desert Canyon',
};

export const JUNGLE_OUTPOST_MAP: ArenaMap = {
  id: 'jungle_outpost',
  name: 'Jungle Outpost',
  theme: 'jungle',
  width: 5000,
  height: 2400,
  builtIn: true,
  solids: [
    { id: 'floor', x: 0, y: 2280, w: 5000, h: 140, kind: 'ground', moss: true },
    { id: 'ceiling', x: 0, y: 0, w: 5000, h: 40, kind: 'ceiling' },
    { id: 'wall-left', x: 0, y: 0, w: 48, h: 2400, kind: 'wall' },
    { id: 'wall-right', x: 4952, y: 0, w: 48, h: 2400, kind: 'wall' },

    // Alpha Forward Base (Far Left)
    { id: 'red-deck', x: 48, y: 2040, w: 620, h: 240, kind: 'base-red', hazard: true },
    { id: 'red-deck-cover', x: 560, y: 1954, w: 32, h: 86, kind: 'cover' },
    { id: 'red-balcony', x: 48, y: 1580, w: 520, h: 36, kind: 'base-red', hazard: true },
    { id: 'red-balcony-cover', x: 516, y: 1506, w: 28, h: 74, kind: 'cover' },
    { id: 'red-recon', x: 160, y: 1120, w: 440, h: 26, kind: 'oneway', moss: true },
    { id: 'red-canopy', x: 120, y: 680, w: 380, h: 24, kind: 'oneway', moss: true },

    // Bravo Forward Base (Far Right)
    { id: 'blue-deck', x: 4332, y: 2040, w: 620, h: 240, kind: 'base-blue', hazard: true },
    { id: 'blue-deck-cover', x: 4408, y: 1954, w: 32, h: 86, kind: 'cover' },
    { id: 'blue-balcony', x: 4432, y: 1580, w: 520, h: 36, kind: 'base-blue', hazard: true },
    { id: 'blue-balcony-cover', x: 4456, y: 1506, w: 28, h: 74, kind: 'cover' },
    { id: 'blue-recon', x: 4400, y: 1120, w: 440, h: 26, kind: 'oneway', moss: true },
    { id: 'blue-canopy', x: 4500, y: 680, w: 380, h: 24, kind: 'oneway', moss: true },

    // Lower Bunker Tunnels (Left & Right) + Central Trench Plateau
    { id: 'bunker-l-roof', x: 1080, y: 1900, w: 720, h: 48, kind: 'platform', hazard: true },
    { id: 'bunker-l-cov-1', x: 1260, y: 2190, w: 32, h: 90, kind: 'cover' },
    { id: 'bunker-l-cov-2', x: 1580, y: 2190, w: 32, h: 90, kind: 'cover' },
    { id: 'bunker-r-roof', x: 3200, y: 1900, w: 720, h: 48, kind: 'platform', hazard: true },
    { id: 'bunker-r-cov-1', x: 3388, y: 2190, w: 32, h: 90, kind: 'cover' },
    { id: 'bunker-r-cov-2', x: 3708, y: 2190, w: 32, h: 90, kind: 'cover' },

    { id: 'center-trench', x: 2080, y: 2120, w: 840, h: 160, kind: 'ground', moss: true },
    { id: 'trench-cov-l', x: 2280, y: 2040, w: 32, h: 80, kind: 'cover' },
    { id: 'trench-cov-r', x: 2688, y: 2040, w: 32, h: 80, kind: 'cover' },

    // Mid-Tier Flank & Upper Canopy Platforms
    { id: 'flank-l-tier1', x: 880, y: 1460, w: 460, h: 26, kind: 'oneway', moss: true },
    { id: 'flank-l-tier2', x: 1380, y: 1060, w: 480, h: 30, kind: 'platform', hazard: true },
    { id: 'flank-l-cov', x: 1590, y: 984, w: 28, h: 76, kind: 'cover' },
    { id: 'flank-l-canopy', x: 820, y: 620, w: 520, h: 24, kind: 'oneway', moss: true },
    { id: 'flank-l-bridge-hi', x: 1560, y: 540, w: 420, h: 24, kind: 'oneway', moss: true },

    { id: 'flank-r-tier1', x: 3660, y: 1460, w: 460, h: 26, kind: 'oneway', moss: true },
    { id: 'flank-r-tier2', x: 3140, y: 1060, w: 480, h: 30, kind: 'platform', hazard: true },
    { id: 'flank-r-cov', x: 3382, y: 984, w: 28, h: 76, kind: 'cover' },
    { id: 'flank-r-canopy', x: 3660, y: 620, w: 520, h: 24, kind: 'oneway', moss: true },
    { id: 'flank-r-bridge-hi', x: 3020, y: 540, w: 420, h: 24, kind: 'oneway', moss: true },

    // Central Bridge & Sniper Tower
    { id: 'center-bridge', x: 2000, y: 1500, w: 1000, h: 36, kind: 'platform', hazard: true },
    { id: 'bridge-cov-l', x: 2160, y: 1418, w: 30, h: 82, kind: 'cover' },
    { id: 'bridge-cov-r', x: 2810, y: 1418, w: 30, h: 82, kind: 'cover' },
    { id: 'tower-step-l', x: 1940, y: 1120, w: 260, h: 24, kind: 'oneway', moss: true },
    { id: 'tower-step-r', x: 2800, y: 1120, w: 260, h: 24, kind: 'oneway', moss: true },
    { id: 'tower-mid', x: 2220, y: 920, w: 560, h: 30, kind: 'platform', hazard: true },
    { id: 'sniper-tower', x: 2280, y: 470, w: 440, h: 30, kind: 'platform', hazard: true },
    { id: 'sniper-cov-l', x: 2280, y: 400, w: 26, h: 70, kind: 'cover' },
    { id: 'sniper-cov-r', x: 2694, y: 400, w: 26, h: 70, kind: 'cover' },
  ],
  ramps: [
    { id: 'ramp-red', x: 668, y: 2040, w: 232, h: 240, dir: 'up-left', theme: 'red' },
    { id: 'ramp-blue', x: 4100, y: 2040, w: 232, h: 240, dir: 'up-right', theme: 'blue' },
    { id: 'ramp-trench-l', x: 1920, y: 2120, w: 160, h: 160, dir: 'up-right', theme: 'neutral' },
    { id: 'ramp-trench-r', x: 2920, y: 2120, w: 160, h: 160, dir: 'up-left', theme: 'neutral' },
    { id: 'ramp-bridge-l', x: 1910, y: 1500, w: 90, h: 36, dir: 'up-right', theme: 'neutral' },
    { id: 'ramp-bridge-r', x: 3000, y: 1500, w: 90, h: 36, dir: 'up-left', theme: 'neutral' },
  ],
  bouncePads: [
    { id: 'jo-bp-l', x: 960, y: 2280, w: 78, impulseY: -1080 },
    { id: 'jo-bp-r', x: 4040, y: 2280, w: 78, impulseY: -1080 },
    { id: 'jo-bp-mid', x: 2500, y: 2120, w: 82, impulseY: -1120 },
  ],
  teleporters: [],
  hazards: [],
  lasers: [],
  spawns: [
    { x: 180, y: 2010, team: 'red' },
    { x: 420, y: 2010, team: 'red' },
    { x: 220, y: 1550, team: 'red' },
    { x: 340, y: 1090, team: 'red' },
    { x: 1100, y: 1430, team: 'red' },
    { x: 1400, y: 2250, team: 'red' },
    { x: 4820, y: 2010, team: 'blue' },
    { x: 4580, y: 2010, team: 'blue' },
    { x: 4780, y: 1550, team: 'blue' },
    { x: 4660, y: 1090, team: 'blue' },
    { x: 3900, y: 1430, team: 'blue' },
    { x: 3600, y: 2250, team: 'blue' },
  ],
  pickups: [
    { id: 'jo-pk-sg-l', x: 1440, y: 2280, type: 'shotgun', respawnSec: 14 },
    { id: 'jo-pk-sn-l', x: 1080, y: 620, type: 'sniper', respawnSec: 20 },
    { id: 'jo-pk-med-l1', x: 310, y: 1580, type: 'medkit', respawnSec: 15 },
    { id: 'jo-pk-med-l2', x: 1620, y: 1060, type: 'medkit', respawnSec: 16 },
    { id: 'jo-pk-rk-mid', x: 2500, y: 1500, type: 'rocket', respawnSec: 22 },
    { id: 'jo-pk-sn-mid', x: 2500, y: 470, type: 'sniper', respawnSec: 20 },
    { id: 'jo-pk-med-trench', x: 2500, y: 2120, type: 'medkit', respawnSec: 15 },
    { id: 'jo-pk-med-tower', x: 2500, y: 920, type: 'medkit', respawnSec: 16 },
    { id: 'jo-pk-sg-r', x: 3560, y: 2280, type: 'shotgun', respawnSec: 14 },
    { id: 'jo-pk-sn-r', x: 3920, y: 620, type: 'sniper', respawnSec: 20 },
    { id: 'jo-pk-med-r1', x: 4690, y: 1580, type: 'medkit', respawnSec: 15 },
    { id: 'jo-pk-med-r2', x: 3380, y: 1060, type: 'medkit', respawnSec: 16 },
  ],
  props: [
    { x: 140, y: 1616, w: 26, h: 424, kind: 'pillar', team: 'red' },
    { x: 460, y: 1616, w: 26, h: 424, kind: 'pillar', team: 'red' },
    { x: 4514, y: 1616, w: 26, h: 424, kind: 'pillar', team: 'blue' },
    { x: 4834, y: 1616, w: 26, h: 424, kind: 'pillar', team: 'blue' },
    { x: 1180, y: 1948, w: 28, h: 332, kind: 'pillar' },
    { x: 1700, y: 1948, w: 28, h: 332, kind: 'pillar' },
    { x: 3272, y: 1948, w: 28, h: 332, kind: 'pillar' },
    { x: 3792, y: 1948, w: 28, h: 332, kind: 'pillar' },
    { x: 2260, y: 950, w: 28, h: 550, kind: 'pillar' },
    { x: 2712, y: 950, w: 28, h: 550, kind: 'pillar' },
    { x: 2330, y: 500, w: 22, h: 420, kind: 'pillar' },
    { x: 2648, y: 500, w: 22, h: 420, kind: 'pillar' },
    { x: 2492, y: 290, w: 16, h: 180, kind: 'antenna' },
    { x: 120, y: 1410, w: 16, h: 170, kind: 'antenna', team: 'red' },
    { x: 4864, y: 1410, w: 16, h: 170, kind: 'antenna', team: 'blue' },
    { x: 900, y: 2020, w: 110, h: 260, kind: 'tree' },
    { x: 1840, y: 2040, w: 100, h: 240, kind: 'tree' },
    { x: 3060, y: 2040, w: 100, h: 240, kind: 'tree' },
    { x: 3990, y: 2020, w: 110, h: 260, kind: 'tree' },
    { x: 960, y: 644, w: 10, h: 150, kind: 'vine' },
    { x: 1700, y: 564, w: 10, h: 160, kind: 'vine' },
    { x: 3280, y: 564, w: 10, h: 160, kind: 'vine' },
    { x: 4040, y: 644, w: 10, h: 150, kind: 'vine' },
    { x: 2485, y: 1536, w: 30, h: 12, kind: 'lamp' },
    { x: 290, y: 1616, w: 30, h: 12, kind: 'lamp', team: 'red' },
    { x: 4680, y: 1616, w: 30, h: 12, kind: 'lamp', team: 'blue' },
  ],
  kothSpots: [
    { x: 2500, y: 1500, r: 125 },
    { x: 2500, y: 2120, r: 125 },
    { x: 2500, y: 920, r: 115 },
    { x: 1620, y: 1060, r: 110 },
    { x: 3380, y: 1060, r: 110 },
  ],
};

export const CYBER_REACTOR_MAP: ArenaMap = {
  id: 'cyber_reactor',
  name: 'Cyber Reactor',
  theme: 'cyber',
  width: 4800,
  height: 2600,
  builtIn: true,
  solids: [
    { id: 'floor', x: 0, y: 2480, w: 4800, h: 140, kind: 'ground' },
    { id: 'ceiling', x: 0, y: 0, w: 4800, h: 40, kind: 'ceiling' },
    { id: 'wall-left', x: 0, y: 0, w: 48, h: 2600, kind: 'wall' },
    { id: 'wall-right', x: 4752, y: 0, w: 48, h: 2600, kind: 'wall' },

    // Left Alpha Sector
    { id: 'cr-red-base', x: 48, y: 2220, w: 560, h: 260, kind: 'base-red', hazard: true },
    { id: 'cr-red-mid', x: 48, y: 1620, w: 480, h: 34, kind: 'base-red', hazard: true },
    { id: 'cr-red-upper', x: 100, y: 960, w: 460, h: 26, kind: 'oneway' },
    { id: 'cr-red-top', x: 160, y: 440, w: 440, h: 26, kind: 'oneway' },

    // Right Bravo Sector
    { id: 'cr-blue-base', x: 4192, y: 2220, w: 560, h: 260, kind: 'base-blue', hazard: true },
    { id: 'cr-blue-mid', x: 4272, y: 1620, w: 480, h: 34, kind: 'base-blue', hazard: true },
    { id: 'cr-blue-upper', x: 4240, y: 960, w: 460, h: 26, kind: 'oneway' },
    { id: 'cr-blue-top', x: 4200, y: 440, w: 440, h: 26, kind: 'oneway' },

    // Left Vertical Elevator Shaft (open top/bottom for fast jetpack + bounce pad ascents)
    { id: 'cr-shaft-l-wall', x: 880, y: 420, w: 44, h: 1600, kind: 'wall' },
    { id: 'cr-shaft-l-r1', x: 924, y: 1960, w: 280, h: 22, kind: 'oneway' },
    { id: 'cr-shaft-l-r2', x: 924, y: 1440, w: 280, h: 22, kind: 'oneway' },
    { id: 'cr-shaft-l-r3', x: 924, y: 940, w: 280, h: 22, kind: 'oneway' },
    { id: 'cr-shaft-l-r4', x: 924, y: 480, w: 280, h: 22, kind: 'oneway' },

    // Right Vertical Elevator Shaft
    { id: 'cr-shaft-r-wall', x: 3876, y: 420, w: 44, h: 1600, kind: 'wall' },
    { id: 'cr-shaft-r-r1', x: 3596, y: 1960, w: 280, h: 22, kind: 'oneway' },
    { id: 'cr-shaft-r-r2', x: 3596, y: 1440, w: 280, h: 22, kind: 'oneway' },
    { id: 'cr-shaft-r-r3', x: 3596, y: 940, w: 280, h: 22, kind: 'oneway' },
    { id: 'cr-shaft-r-r4', x: 3596, y: 480, w: 280, h: 22, kind: 'oneway' },

    // Flank Catwalks & Energy Bridges
    { id: 'cr-cat-l-low', x: 1280, y: 2040, w: 540, h: 26, kind: 'oneway' },
    { id: 'cr-cat-r-low', x: 2980, y: 2040, w: 540, h: 26, kind: 'oneway' },
    { id: 'cr-bridge-l', x: 1340, y: 1420, w: 580, h: 28, kind: 'platform', hazard: true },
    { id: 'cr-bridge-r', x: 2880, y: 1420, w: 580, h: 28, kind: 'platform', hazard: true },
    { id: 'cr-cat-l-hi', x: 1300, y: 740, w: 620, h: 24, kind: 'oneway' },
    { id: 'cr-cat-r-hi', x: 2880, y: 740, w: 620, h: 24, kind: 'oneway' },

    // Central Multi-Level Reactor Core
    { id: 'cr-core-low', x: 1980, y: 2140, w: 840, h: 36, kind: 'platform', hazard: true },
    { id: 'cr-core-mid', x: 1940, y: 1480, w: 920, h: 36, kind: 'platform', hazard: true },
    { id: 'cr-core-hi', x: 2040, y: 880, w: 720, h: 32, kind: 'platform', hazard: true },
    { id: 'cr-core-apex', x: 2140, y: 420, w: 520, h: 30, kind: 'platform', hazard: true },

    // Tactical Cover Shields
    { id: 'cr-cov-1', x: 2140, y: 2056, w: 28, h: 84, kind: 'cover' },
    { id: 'cr-cov-2', x: 2632, y: 2056, w: 28, h: 84, kind: 'cover' },
    { id: 'cr-cov-3', x: 2100, y: 1396, w: 28, h: 84, kind: 'cover' },
    { id: 'cr-cov-4', x: 2672, y: 1396, w: 28, h: 84, kind: 'cover' },
    { id: 'cr-cov-5', x: 1580, y: 2394, w: 34, h: 86, kind: 'cover' },
    { id: 'cr-cov-6', x: 3186, y: 2394, w: 34, h: 86, kind: 'cover' },
  ],
  ramps: [
    { id: 'cr-ramp-l', x: 608, y: 2220, w: 212, h: 260, dir: 'up-left', theme: 'red' },
    { id: 'cr-ramp-r', x: 3980, y: 2220, w: 212, h: 260, dir: 'up-right', theme: 'blue' },
  ],
  bouncePads: [
    { id: 'cr-bp-shaft-l', x: 1064, y: 2480, w: 80, impulseY: -1240 },
    { id: 'cr-bp-shaft-r', x: 3736, y: 2480, w: 80, impulseY: -1240 },
    { id: 'cr-bp-core-fl', x: 2400, y: 2480, w: 84, impulseY: -1120 },
    { id: 'cr-bp-core-mid', x: 2400, y: 1480, w: 78, impulseY: -1080 },
  ],
  teleporters: [
    { id: 'tp-flank-a', ax: 720, ay: 2480, bx: 3190, by: 740, color: '#22d3ee' },
    { id: 'tp-flank-b', ax: 4080, ay: 2480, bx: 1610, by: 740, color: '#e879f9' },
    { id: 'tp-sky', ax: 380, ay: 440, bx: 4420, by: 440, color: '#34d399' },
    { id: 'tp-core', ax: 2400, ay: 2140, bx: 2400, by: 420, color: '#fbbf24' },
  ],
  hazards: [],
  lasers: [],
  spawns: [
    { x: 180, y: 2190, team: 'red' },
    { x: 420, y: 2190, team: 'red' },
    { x: 240, y: 1590, team: 'red' },
    { x: 310, y: 930, team: 'red' },
    { x: 360, y: 410, team: 'red' },
    { x: 1060, y: 1410, team: 'red' },
    { x: 4620, y: 2190, team: 'blue' },
    { x: 4380, y: 2190, team: 'blue' },
    { x: 4560, y: 1590, team: 'blue' },
    { x: 4490, y: 930, team: 'blue' },
    { x: 4440, y: 410, team: 'blue' },
    { x: 3740, y: 1410, team: 'blue' },
  ],
  pickups: [
    { id: 'cr-pk-sg-l', x: 1630, y: 1420, type: 'shotgun', respawnSec: 14 },
    { id: 'cr-pk-sn-l', x: 1610, y: 740, type: 'sniper', respawnSec: 20 },
    { id: 'cr-pk-med-l1', x: 280, y: 1620, type: 'medkit', respawnSec: 15 },
    { id: 'cr-pk-med-l2', x: 1550, y: 2040, type: 'medkit', respawnSec: 15 },
    { id: 'cr-pk-rk-mid', x: 2400, y: 1480, type: 'rocket', respawnSec: 22 },
    { id: 'cr-pk-sn-mid', x: 2400, y: 420, type: 'sniper', respawnSec: 20 },
    { id: 'cr-pk-med-core', x: 2400, y: 2140, type: 'medkit', respawnSec: 15 },
    { id: 'cr-pk-med-hi', x: 2400, y: 880, type: 'medkit', respawnSec: 16 },
    { id: 'cr-pk-sg-r', x: 3170, y: 1420, type: 'shotgun', respawnSec: 14 },
    { id: 'cr-pk-sn-r', x: 3190, y: 740, type: 'sniper', respawnSec: 20 },
    { id: 'cr-pk-med-r1', x: 4520, y: 1620, type: 'medkit', respawnSec: 15 },
    { id: 'cr-pk-med-r2', x: 3250, y: 2040, type: 'medkit', respawnSec: 15 },
  ],
  props: [
    { x: 2180, y: 450, w: 36, h: 2030, kind: 'pipe' },
    { x: 2584, y: 450, w: 36, h: 2030, kind: 'pipe' },
    { x: 888, y: 40, w: 28, h: 380, kind: 'pillar' },
    { x: 3884, y: 40, w: 28, h: 380, kind: 'pillar' },
    { x: 1400, y: 1448, w: 28, h: 1032, kind: 'pipe' },
    { x: 3372, y: 1448, w: 28, h: 1032, kind: 'pipe' },
    { x: 2385, y: 1516, w: 30, h: 12, kind: 'lamp' },
    { x: 260, y: 1654, w: 30, h: 12, kind: 'lamp', team: 'red' },
    { x: 4510, y: 1654, w: 30, h: 12, kind: 'lamp', team: 'blue' },
  ],
  kothSpots: [
    { x: 2400, y: 1480, r: 125 },
    { x: 2400, y: 2140, r: 120 },
    { x: 2400, y: 880, r: 115 },
    { x: 1630, y: 1420, r: 110 },
    { x: 3170, y: 1420, r: 110 },
  ],
};

export const VOLCANIC_FOUNDRY_MAP: ArenaMap = {
  id: 'volcanic_foundry',
  name: 'Volcanic Foundry',
  theme: 'volcanic',
  width: 5200,
  height: 2400,
  builtIn: true,
  solids: [
    { id: 'ceiling', x: 0, y: 0, w: 5200, h: 40, kind: 'ceiling' },
    { id: 'wall-left', x: 0, y: 0, w: 48, h: 2400, kind: 'wall' },
    { id: 'wall-right', x: 5152, y: 0, w: 48, h: 2400, kind: 'wall' },

    // Shore Bases & Lava-Separated Foundry Piers
    { id: 'vf-shore-l', x: 48, y: 2100, w: 720, h: 300, kind: 'base-red', hazard: true },
    { id: 'vf-pier-l', x: 1460, y: 2060, w: 460, h: 340, kind: 'ground', hazard: true },
    { id: 'vf-crucible-island', x: 2300, y: 2000, w: 600, h: 400, kind: 'ground', hazard: true },
    { id: 'vf-pier-r', x: 3280, y: 2060, w: 460, h: 340, kind: 'ground', hazard: true },
    { id: 'vf-shore-r', x: 4432, y: 2100, w: 720, h: 300, kind: 'base-blue', hazard: true },

    // Alpha & Bravo Upper Balconies / Sniper Perches
    { id: 'vf-red-balc', x: 48, y: 1500, w: 540, h: 36, kind: 'base-red', hazard: true },
    { id: 'vf-red-perch', x: 120, y: 920, w: 460, h: 30, kind: 'platform', hazard: true },
    { id: 'vf-red-perch-cov', x: 552, y: 844, w: 28, h: 76, kind: 'cover' },

    { id: 'vf-blue-balc', x: 4612, y: 1500, w: 540, h: 36, kind: 'base-blue', hazard: true },
    { id: 'vf-blue-perch', x: 4620, y: 920, w: 460, h: 30, kind: 'platform', hazard: true },
    { id: 'vf-blue-perch-cov', x: 4620, y: 844, w: 28, h: 76, kind: 'cover' },

    // Elevated Steel Walkways
    { id: 'vf-walk-l1', x: 840, y: 1640, w: 560, h: 30, kind: 'platform' },
    { id: 'vf-walk-r1', x: 3800, y: 1640, w: 560, h: 30, kind: 'platform' },
    { id: 'vf-walk-l2', x: 1120, y: 1160, w: 640, h: 26, kind: 'oneway' },
    { id: 'vf-walk-r2', x: 3440, y: 1160, w: 640, h: 26, kind: 'oneway' },

    // Mid-Map Cover Bunkers
    { id: 'vf-bunker-deck', x: 2120, y: 1480, w: 960, h: 36, kind: 'platform', hazard: true },
    { id: 'vf-bunker-cov-l', x: 2220, y: 1396, w: 30, h: 84, kind: 'cover' },
    { id: 'vf-bunker-cov-r', x: 2950, y: 1396, w: 30, h: 84, kind: 'cover' },
    { id: 'vf-bunker-roof', x: 2300, y: 1140, w: 600, h: 32, kind: 'platform', hazard: true },
    { id: 'vf-bunker-roof-l', x: 2380, y: 1066, w: 28, h: 74, kind: 'cover' },
    { id: 'vf-bunker-roof-r', x: 2792, y: 1066, w: 28, h: 74, kind: 'cover' },

    // Overhead Crane Platforms
    { id: 'vf-crane-l', x: 1380, y: 620, w: 580, h: 30, kind: 'platform', hazard: true },
    { id: 'vf-crane-mid', x: 2240, y: 500, w: 720, h: 32, kind: 'platform', hazard: true },
    { id: 'vf-crane-r', x: 3240, y: 620, w: 580, h: 30, kind: 'platform', hazard: true },
  ],
  ramps: [
    { id: 'vf-ramp-mid-l', x: 2160, y: 2000, w: 140, h: 180, dir: 'up-right', theme: 'neutral' },
    { id: 'vf-ramp-mid-r', x: 2900, y: 2000, w: 140, h: 180, dir: 'up-left', theme: 'neutral' },
  ],
  bouncePads: [
    { id: 'vf-bp-shore-l', x: 700, y: 2100, w: 78, impulseY: -1080, impulseX: 180 },
    { id: 'vf-bp-pier-l', x: 1690, y: 2060, w: 80, impulseY: -1080 },
    { id: 'vf-bp-mid', x: 2600, y: 2000, w: 84, impulseY: -1140 },
    { id: 'vf-bp-pier-r', x: 3510, y: 2060, w: 80, impulseY: -1080 },
    { id: 'vf-bp-shore-r', x: 4500, y: 2100, w: 78, impulseY: -1080, impulseX: -180 },
  ],
  teleporters: [],
  hazards: [
    { id: 'vf-lava-1', x: 768, y: 2240, w: 692, h: 160, kind: 'lava', dps: 46 },
    { id: 'vf-lava-2', x: 1920, y: 2240, w: 380, h: 160, kind: 'lava', dps: 46 },
    { id: 'vf-lava-3', x: 2900, y: 2240, w: 380, h: 160, kind: 'lava', dps: 46 },
    { id: 'vf-lava-4', x: 3740, y: 2240, w: 692, h: 160, kind: 'lava', dps: 46 },
  ],
  lasers: [],
  spawns: [
    { x: 180, y: 2070, team: 'red' },
    { x: 460, y: 2070, team: 'red' },
    { x: 240, y: 1470, team: 'red' },
    { x: 340, y: 890, team: 'red' },
    { x: 1120, y: 1610, team: 'red' },
    { x: 1620, y: 2030, team: 'red' },
    { x: 5020, y: 2070, team: 'blue' },
    { x: 4740, y: 2070, team: 'blue' },
    { x: 4960, y: 1470, team: 'blue' },
    { x: 4860, y: 890, team: 'blue' },
    { x: 4080, y: 1610, team: 'blue' },
    { x: 3580, y: 2030, team: 'blue' },
  ],
  pickups: [
    { id: 'vf-pk-sn-l', x: 350, y: 920, type: 'sniper', respawnSec: 20 },
    { id: 'vf-pk-sg-l', x: 1120, y: 1640, type: 'shotgun', respawnSec: 14 },
    { id: 'vf-pk-med-l1', x: 1690, y: 620, type: 'medkit', respawnSec: 15 },
    { id: 'vf-pk-med-l2', x: 1440, y: 1160, type: 'medkit', respawnSec: 16 },
    { id: 'vf-pk-rk-mid', x: 2600, y: 1480, type: 'rocket', respawnSec: 22 },
    { id: 'vf-pk-sn-mid', x: 2600, y: 500, type: 'sniper', respawnSec: 20 },
    { id: 'vf-pk-med-mid1', x: 2600, y: 1140, type: 'medkit', respawnSec: 15 },
    { id: 'vf-pk-med-mid2', x: 2460, y: 2000, type: 'medkit', respawnSec: 15 },
    { id: 'vf-pk-sn-r', x: 4850, y: 920, type: 'sniper', respawnSec: 20 },
    { id: 'vf-pk-sg-r', x: 4080, y: 1640, type: 'shotgun', respawnSec: 14 },
    { id: 'vf-pk-med-r1', x: 3510, y: 620, type: 'medkit', respawnSec: 15 },
    { id: 'vf-pk-med-r2', x: 3760, y: 1160, type: 'medkit', respawnSec: 16 },
  ],
  props: [
    { x: 2340, y: 1516, w: 30, h: 484, kind: 'pillar' },
    { x: 2830, y: 1516, w: 30, h: 484, kind: 'pillar' },
    { x: 1660, y: 650, w: 28, h: 1410, kind: 'pipe' },
    { x: 3512, y: 650, w: 28, h: 1410, kind: 'pipe' },
    { x: 2585, y: 532, w: 30, h: 12, kind: 'lamp' },
    { x: 260, y: 1536, w: 30, h: 12, kind: 'lamp', team: 'red' },
    { x: 4910, y: 1536, w: 30, h: 12, kind: 'lamp', team: 'blue' },
  ],
  kothSpots: [
    { x: 2600, y: 1480, r: 125 },
    { x: 2600, y: 1140, r: 115 },
    { x: 2600, y: 2000, r: 120 },
    { x: 1690, y: 2060, r: 110 },
    { x: 3510, y: 2060, r: 110 },
  ],
};

export const ZERO_G_ORBITAL_MAP: ArenaMap = {
  id: 'zero_g_orbital',
  name: 'Zero-G Orbital',
  theme: 'orbital',
  width: 5600,
  height: 2600,
  builtIn: true,
  solids: [
    { id: 'ceiling', x: 0, y: 0, w: 5600, h: 40, kind: 'ceiling' },
    { id: 'wall-left', x: 0, y: 0, w: 48, h: 2600, kind: 'wall' },
    { id: 'wall-right', x: 5552, y: 0, w: 48, h: 2600, kind: 'wall' },

    // Alpha & Bravo Orbital Station Docks
    { id: 'zg-red-dock', x: 100, y: 1920, w: 520, h: 56, kind: 'base-red', hazard: true },
    { id: 'zg-red-mid', x: 180, y: 1260, w: 420, h: 28, kind: 'oneway' },
    { id: 'zg-red-top', x: 260, y: 660, w: 380, h: 26, kind: 'oneway' },

    { id: 'zg-blue-dock', x: 4980, y: 1920, w: 520, h: 56, kind: 'base-blue', hazard: true },
    { id: 'zg-blue-mid', x: 5000, y: 1260, w: 420, h: 28, kind: 'oneway' },
    { id: 'zg-blue-top', x: 4960, y: 660, w: 380, h: 26, kind: 'oneway' },

    // Left Asteroid Cluster + Upper Zero-G Drift Ring
    { id: 'zg-ast-l1', x: 860, y: 2140, w: 380, h: 46, kind: 'platform' },
    { id: 'zg-ast-l2', x: 1040, y: 1500, w: 420, h: 38, kind: 'platform' },
    { id: 'zg-ast-l3', x: 1480, y: 1880, w: 380, h: 42, kind: 'platform' },
    { id: 'zg-drift-l', x: 1180, y: 820, w: 440, h: 26, kind: 'oneway' },
    { id: 'zg-ast-top-l', x: 1740, y: 460, w: 380, h: 30, kind: 'platform' },

    // Right Asteroid Cluster + Upper Zero-G Drift Ring
    { id: 'zg-ast-r1', x: 4360, y: 2140, w: 380, h: 46, kind: 'platform' },
    { id: 'zg-ast-r2', x: 4140, y: 1500, w: 420, h: 38, kind: 'platform' },
    { id: 'zg-ast-r3', x: 3740, y: 1880, w: 380, h: 42, kind: 'platform' },
    { id: 'zg-drift-r', x: 3980, y: 820, w: 440, h: 26, kind: 'oneway' },
    { id: 'zg-ast-top-r', x: 3480, y: 460, w: 380, h: 30, kind: 'platform' },

    // Central Satellite Hub
    { id: 'zg-hub-low', x: 2260, y: 2040, w: 1080, h: 44, kind: 'platform', hazard: true },
    { id: 'zg-hub-mid', x: 2340, y: 1380, w: 920, h: 36, kind: 'platform', hazard: true },
    { id: 'zg-hub-drift', x: 2520, y: 740, w: 560, h: 32, kind: 'platform', hazard: true },
    { id: 'zg-hub-apex', x: 2600, y: 340, w: 400, h: 28, kind: 'platform', hazard: true },

    // Orbital Hull Cover Shields
    { id: 'zg-cov-1', x: 2480, y: 1296, w: 28, h: 84, kind: 'cover' },
    { id: 'zg-cov-2', x: 3092, y: 1296, w: 28, h: 84, kind: 'cover' },
    { id: 'zg-cov-3', x: 2520, y: 1960, w: 28, h: 80, kind: 'cover' },
    { id: 'zg-cov-4', x: 3052, y: 1960, w: 28, h: 80, kind: 'cover' },
  ],
  ramps: [],
  bouncePads: [
    { id: 'zg-bp-red', x: 560, y: 1920, w: 80, impulseY: -1240, impulseX: 380 },
    { id: 'zg-bp-blue', x: 5040, y: 1920, w: 80, impulseY: -1240, impulseX: -380 },
    { id: 'zg-bp-l1', x: 1050, y: 2140, w: 82, impulseY: -1220, impulseX: 320 },
    { id: 'zg-bp-r1', x: 4550, y: 2140, w: 82, impulseY: -1220, impulseX: -320 },
    { id: 'zg-bp-l3', x: 1670, y: 1880, w: 78, impulseY: -1160, impulseX: 260 },
    { id: 'zg-bp-r3', x: 3930, y: 1880, w: 78, impulseY: -1160, impulseX: -260 },
    { id: 'zg-bp-hub', x: 2800, y: 2040, w: 86, impulseY: -1280 },
  ],
  teleporters: [
    { id: 'zg-tp-1', ax: 1250, ay: 1500, bx: 4350, by: 1500, color: '#38bdf8' },
    { id: 'zg-tp-2', ax: 450, ay: 660, bx: 5150, by: 660, color: '#22d3ee' },
  ],
  hazards: [
    { id: 'zg-void', x: 48, y: 2490, w: 5504, h: 110, kind: 'void', dps: 120 },
  ],
  lasers: [],
  spawns: [
    { x: 200, y: 1890, team: 'red' },
    { x: 410, y: 1890, team: 'red' },
    { x: 320, y: 1230, team: 'red' },
    { x: 380, y: 630, team: 'red' },
    { x: 1180, y: 1470, team: 'red' },
    { x: 1380, y: 790, team: 'red' },
    { x: 5400, y: 1890, team: 'blue' },
    { x: 5190, y: 1890, team: 'blue' },
    { x: 5280, y: 1230, team: 'blue' },
    { x: 5220, y: 630, team: 'blue' },
    { x: 4420, y: 1470, team: 'blue' },
    { x: 4220, y: 790, team: 'blue' },
  ],
  pickups: [
    { id: 'zg-pk-sg-l', x: 1250, y: 1500, type: 'shotgun', respawnSec: 14 },
    { id: 'zg-pk-sn-l', x: 1930, y: 460, type: 'sniper', respawnSec: 20 },
    { id: 'zg-pk-med-l1', x: 1400, y: 820, type: 'medkit', respawnSec: 15 },
    { id: 'zg-pk-med-l2', x: 1670, y: 1880, type: 'medkit', respawnSec: 16 },
    { id: 'zg-pk-rk-mid', x: 2800, y: 1380, type: 'rocket', respawnSec: 22 },
    { id: 'zg-pk-sn-mid', x: 2800, y: 340, type: 'sniper', respawnSec: 20 },
    { id: 'zg-pk-med-mid1', x: 2800, y: 740, type: 'medkit', respawnSec: 15 },
    { id: 'zg-pk-med-mid2', x: 2660, y: 2040, type: 'medkit', respawnSec: 15 },
    { id: 'zg-pk-sg-r', x: 4350, y: 1500, type: 'shotgun', respawnSec: 14 },
    { id: 'zg-pk-sn-r', x: 3670, y: 460, type: 'sniper', respawnSec: 20 },
    { id: 'zg-pk-med-r1', x: 4200, y: 820, type: 'medkit', respawnSec: 15 },
    { id: 'zg-pk-med-r2', x: 3930, y: 1880, type: 'medkit', respawnSec: 16 },
  ],
  props: [
    { x: 1560, y: 280, w: 112, h: 86, kind: 'asteroid' },
    { x: 3920, y: 280, w: 112, h: 86, kind: 'asteroid' },
    { x: 740, y: 520, w: 94, h: 74, kind: 'asteroid' },
    { x: 4760, y: 520, w: 94, h: 74, kind: 'asteroid' },
    { x: 2120, y: 660, w: 86, h: 68, kind: 'asteroid' },
    { x: 3390, y: 660, w: 86, h: 68, kind: 'asteroid' },
    { x: 2792, y: 160, w: 16, h: 180, kind: 'antenna' },
    { x: 2785, y: 1416, w: 30, h: 12, kind: 'lamp' },
  ],
  kothSpots: [
    { x: 2800, y: 1380, r: 125 },
    { x: 2800, y: 740, r: 120 },
    { x: 2800, y: 2040, r: 125 },
    { x: 1250, y: 1500, r: 110 },
    { x: 4350, y: 1500, r: 110 },
  ],
};

// Dedicated Jetpack Death-Race obstacle course (used automatically when Death-Race is active)
export const DEATH_RACE_COURSE: ArenaMap = {
  id: 'death_race_course',
  name: 'Gauntlet Sky-Track',
  theme: 'cyber',
  width: 3800,
  height: 1120,
  builtIn: true,
  solids: [
    { id: 'dr-ceil', x: 0, y: 0, w: 3800, h: 36, kind: 'ceiling' },
    { id: 'dr-wall-l', x: 0, y: 0, w: 48, h: 1120, kind: 'wall' },
    { id: 'dr-wall-r', x: 3752, y: 0, w: 48, h: 1120, kind: 'wall' },

    // Start Gate Deck
    { id: 'dr-start-pad', x: 48, y: 860, w: 320, h: 160, kind: 'base-red', hazard: true },

    // Segment 1: Narrow stepping platforms + laser gate
    { id: 'dr-p1', x: 470, y: 820, w: 150, h: 24, kind: 'platform' },
    { id: 'dr-p2', x: 730, y: 740, w: 140, h: 24, kind: 'platform' },
    { id: 'dr-p3', x: 980, y: 860, w: 190, h: 28, kind: 'platform', hazard: true },

    // Segment 2: Vertical Chimney with upper/lower split
    { id: 'dr-chimney-wall', x: 1290, y: 260, w: 40, h: 480, kind: 'wall' },
    { id: 'dr-p4', x: 1330, y: 860, w: 220, h: 26, kind: 'platform' },
    { id: 'dr-p5', x: 1430, y: 540, w: 170, h: 22, kind: 'oneway' },
    { id: 'dr-p6', x: 1680, y: 360, w: 200, h: 24, kind: 'platform', hazard: true },
    { id: 'dr-p7', x: 1680, y: 760, w: 220, h: 24, kind: 'oneway' },

    // Segment 3: Bounce Pad Canyon & Laser Corridor
    { id: 'dr-p8', x: 2020, y: 880, w: 210, h: 28, kind: 'platform' },
    { id: 'dr-p9', x: 2340, y: 660, w: 160, h: 24, kind: 'platform' },
    { id: 'dr-p10', x: 2600, y: 480, w: 180, h: 24, kind: 'oneway' },
    { id: 'dr-p11', x: 2890, y: 760, w: 210, h: 28, kind: 'platform', hazard: true },
    { id: 'dr-p12', x: 3190, y: 620, w: 150, h: 24, kind: 'platform' },

    // Finish Podium
    { id: 'dr-finish-pad', x: 3420, y: 540, w: 332, h: 200, kind: 'base-blue', hazard: true },
  ],
  ramps: [],
  bouncePads: [
    { id: 'dr-bp-1', x: 1120, y: 860, w: 68, impulseY: -960 },
    { id: 'dr-bp-2', x: 2170, y: 880, w: 70, impulseY: -1020, impulseX: 220 },
    { id: 'dr-bp-3', x: 3030, y: 760, w: 72, impulseY: -940, impulseX: 180 },
  ],
  teleporters: [],
  hazards: [
    { id: 'dr-abyss', x: 48, y: 1030, w: 3704, h: 90, kind: 'lava', dps: 250 },
  ],
  lasers: [
    { id: 'dr-las-1', x1: 680, y1: 420, x2: 680, y2: 640, axis: 'y', amplitude: 160, speed: 2.3, phase: 0 },
    { id: 'dr-las-2', x1: 1580, y1: 140, x2: 1580, y2: 330, axis: 'y', amplitude: 150, speed: 2.6, phase: 1.5 },
    { id: 'dr-las-3', x1: 2420, y1: 300, x2: 2420, y2: 520, axis: 'y', amplitude: 180, speed: 2.8, phase: 0.7 },
    { id: 'dr-las-4', x1: 2800, y1: 220, x2: 2800, y2: 450, axis: 'y', amplitude: 190, speed: 3.1, phase: 2.2 },
    { id: 'dr-las-5', x1: 3360, y1: 200, x2: 3360, y2: 420, axis: 'y', amplitude: 165, speed: 2.9, phase: 1.1 },
  ],
  spawns: [
    { x: 130, y: 825, team: 'red' },
    { x: 195, y: 825, team: 'red' },
    { x: 260, y: 825, team: 'red' },
    { x: 315, y: 825, team: 'red' },
    { x: 150, y: 825, team: 'blue' },
    { x: 215, y: 825, team: 'blue' },
    { x: 280, y: 825, team: 'blue' },
    { x: 330, y: 825, team: 'blue' },
  ],
  pickups: [],
  props: [
    { x: 1380, y: 120, w: 18, h: 140, kind: 'antenna' },
    { x: 3580, y: 390, w: 18, h: 150, kind: 'antenna', team: 'blue' },
  ],
  raceStart: { x: 80, y: 740, w: 260, h: 120 },
  raceFinish: { x: 3470, y: 370, w: 230, h: 170 },
};

export const BUILT_IN_MAPS: ArenaMap[] = [
  JUNGLE_OUTPOST_MAP,
  CYBER_REACTOR_MAP,
  VOLCANIC_FOUNDRY_MAP,
  ZERO_G_ORBITAL_MAP,
];

export function cloneMap(map: ArenaMap): ArenaMap {
  return JSON.parse(JSON.stringify(map)) as ArenaMap;
}

export function getMapById(id: string): ArenaMap {
  return BUILT_IN_MAPS.find((m) => m.id === id) ?? JUNGLE_OUTPOST_MAP;
}
