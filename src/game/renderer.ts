import { PICKUP_INTERACT_RADIUS, WEAPONS } from '../shared/constants.ts';
import { segmentHitsMap } from '../shared/physics.ts';
import type {
  ArenaMap,
  BouncePad,
  GameEvent,
  GameMode,
  HazardZone,
  HotPotatoState,
  KothState,
  MapTheme,
  NetGrenadeState,
  NetLaserState,
  NetPickupState,
  NetPlayerState,
  NetProjectileState,
  PickupType,
  Ramp,
  SceneryProp,
  SolidRect,
  TeleporterPair,
  WeaponId,
} from '../shared/types.ts';
import { EffectsManager } from './effects.ts';

export const BACKDROP_URL = '/wallpaper/cyber-reactor.png';

export const THEME_WALLPAPER_URLS: Record<MapTheme, string> = {
  jungle: '/wallpaper/jungle-outpost.png',
  cyber: '/wallpaper/cyber-reactor.png',
  volcanic: '/wallpaper/volcanic-foundry.png',
  orbital: '/wallpaper/zero-g-orbital.png',
  arctic: '/wallpaper/arctic-outpost.png',
  desert: '/wallpaper/desert-canyon.png',
};

export interface RenderContextState {
  map: ArenaMap;
  mode: GameMode;
  players: NetPlayerState[];
  projectiles: NetProjectileState[];
  grenades: NetGrenadeState[];
  pickups: NetPickupState[];
  lasers: NetLaserState[];
  koth?: KothState;
  hotPotato?: HotPotatoState;
  localPlayerId: string;
  cameraX: number;
  cameraY: number;
  pointerScreenX: number;
  pointerScreenY: number;
  showDesktopCrosshair: boolean;
  touchMode: boolean;
  nearbyPickup: NetPickupState | null;
  time: number;
  viewW?: number;
  viewH?: number;
  cameraZoom?: number;
}

interface ThemePalette {
  skyTop: string;
  skyMid: string;
  skyBot: string;
  platTop: string;
  platMid: string;
  platBot: string;
  platLip: string;
  groundTop: string;
  groundBot: string;
  wallFill: string;
  accentTrim: string;
}

const THEME_PALETTES: Record<MapTheme, ThemePalette> = {
  jungle: {
    skyTop: '#0d1117',
    skyMid: '#151d22',
    skyBot: '#090c10',
    platTop: '#3d4a3a',
    platMid: '#262f29',
    platBot: '#151a1d',
    platLip: '#64746a',
    groundTop: '#242b29',
    groundBot: '#0d1117',
    wallFill: '#12171d',
    accentTrim: '#d97706',
  },
  cyber: {
    skyTop: '#080e16',
    skyMid: '#0e1b2b',
    skyBot: '#060a10',
    platTop: '#293545',
    platMid: '#19222e',
    platBot: '#0f141c',
    platLip: '#06b6d4',
    groundTop: '#161f2c',
    groundBot: '#090d14',
    wallFill: '#0e141d',
    accentTrim: '#22d3ee',
  },
  volcanic: {
    skyTop: '#120b0a',
    skyMid: '#211310',
    skyBot: '#0b0706',
    platTop: '#3e322e',
    platMid: '#281f1d',
    platBot: '#161110',
    platLip: '#d97706',
    groundTop: '#261d1b',
    groundBot: '#0d0908',
    wallFill: '#171110',
    accentTrim: '#ea580c',
  },
  orbital: {
    skyTop: '#060911',
    skyMid: '#101624',
    skyBot: '#05070d',
    platTop: '#364152',
    platMid: '#222936',
    platBot: '#131720',
    platLip: '#94a3b8',
    groundTop: '#212834',
    groundBot: '#0b0e14',
    wallFill: '#111620',
    accentTrim: '#06b6d4',
  },
  arctic: {
    skyTop: '#08111a',
    skyMid: '#112130',
    skyBot: '#070c12',
    platTop: '#495f70',
    platMid: '#2a3846',
    platBot: '#151e28',
    platLip: '#7dd3fc',
    groundTop: '#24313e',
    groundBot: '#0c1218',
    wallFill: '#111a23',
    accentTrim: '#38bdf8',
  },
  desert: {
    skyTop: '#140e09',
    skyMid: '#241810',
    skyBot: '#0c0805',
    platTop: '#5c4635',
    platMid: '#3a2c21',
    platBot: '#1e1610',
    platLip: '#f59e0b',
    groundTop: '#35281e',
    groundBot: '#120d09',
    wallFill: '#1c140f',
    accentTrim: '#f59e0b',
  },
};

export class ArenaRenderer {
  public effects = new EffectsManager();
  private themeWallpapers = new Map<MapTheme, { img: HTMLImageElement; ready: boolean }>();
  private stars: Array<{ x: number; y: number; r: number; tw: number }> = [];
  private patternCache = new Map<string, CanvasPattern>();

  constructor() {
    if (typeof Image !== 'undefined') {
      const themes = Object.keys(THEME_WALLPAPER_URLS) as MapTheme[];
      for (const theme of themes) {
        const img = new Image();
        const entry = { img, ready: false };
        img.onload = () => {
          entry.ready = img.naturalWidth > 0;
        };
        img.onerror = () => {
          entry.ready = false;
        };
        img.src = THEME_WALLPAPER_URLS[theme];
        this.themeWallpapers.set(theme, entry);
      }
    }
    for (let i = 0; i < 90; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.85,
        r: 0.7 + Math.random() * 1.4,
        tw: Math.random() * Math.PI * 2,
      });
    }
  }

  private getOrCreatePattern(
    ctx: CanvasRenderingContext2D,
    key: string,
    width: number,
    height: number,
    paint: (pctx: CanvasRenderingContext2D, w: number, h: number) => void
  ): CanvasPattern | null {
    const cached = this.patternCache.get(key);
    if (cached) return cached;
    if (typeof document === 'undefined') return null;
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const pctx = offscreen.getContext('2d');
    if (!pctx) return null;
    paint(pctx, width, height);
    const pat = ctx.createPattern(offscreen, 'repeat');
    if (pat) {
      this.patternCache.set(key, pat);
    }
    return pat;
  }

  private getSteelGratingPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    return this.getOrCreatePattern(ctx, 'steel_grating', 32, 32, (pctx, w, h) => {
      pctx.fillStyle = '#171f28';
      pctx.fillRect(0, 0, w, h);

      // Brushed steel horizontal grain streaks
      for (let y = 0; y < h; y += 2) {
        pctx.fillStyle = y % 4 === 0 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(0, 0, 0, 0.14)';
        pctx.fillRect(0, y, w, 1);
      }

      // Recessed grating mesh cells
      pctx.fillStyle = '#0a0f15';
      for (let y = 3; y < h; y += 8) {
        const xOff = (y / 8) % 2 === 0 ? 0 : 8;
        for (let x = -8; x < w + 8; x += 16) {
          pctx.beginPath();
          pctx.moveTo(x + xOff + 4, y);
          pctx.lineTo(x + xOff + 10, y + 3);
          pctx.lineTo(x + xOff + 4, y + 6);
          pctx.lineTo(x + xOff - 2, y + 3);
          pctx.closePath();
          pctx.fill();
        }
      }

      // Metallic bevel highlight along steel ribs
      pctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      pctx.lineWidth = 1;
      pctx.beginPath();
      pctx.moveTo(0, 0.5);
      pctx.lineTo(w, 0.5);
      pctx.stroke();
    });
  }

  private getConcreteArmorPattern(
    ctx: CanvasRenderingContext2D,
    theme: MapTheme,
    variant: 'platform' | 'ground' | 'wall' | 'cover' | 'base-red' | 'base-blue',
    palette: ThemePalette
  ): CanvasPattern | null {
    const key = `concrete_${theme}_${variant}`;
    return this.getOrCreatePattern(ctx, key, 96, 96, (pctx, w, h) => {
      const baseColor =
        variant === 'wall'
          ? palette.wallFill
          : variant === 'ground'
          ? palette.groundTop
          : variant === 'base-red'
          ? '#3b1c20'
          : variant === 'base-blue'
          ? '#1a2a3d'
          : palette.platMid;

      pctx.fillStyle = baseColor;
      pctx.fillRect(0, 0, w, h);

      // Deterministic concrete aggregate speckle & subtle brushed steel weathering
      for (let i = 0; i < 140; i++) {
        const px = (i * 53 + 17) % w;
        const py = (i * 37 + 29) % h;
        const light = i % 3 === 0;
        pctx.fillStyle = light ? 'rgba(255, 255, 255, 0.045)' : 'rgba(0, 0, 0, 0.16)';
        pctx.fillRect(px, py, (i % 2) + 1, 1);
      }

      // Diagonal subtle brushed micro-texture
      pctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
      pctx.lineWidth = 1;
      for (let d = -h; d < w + h; d += 12) {
        pctx.beginPath();
        pctx.moveTo(d, 0);
        pctx.lineTo(d + 18, h);
        pctx.stroke();
      }

      // Reinforced concrete panel seams & corner rivets
      pctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      pctx.fillRect(0, 0, w, 1.5);
      pctx.fillRect(0, 0, 1.5, h);
      pctx.fillRect(0, h / 2, w, 1);
      pctx.fillRect(w / 2, 0, 1, h);

      pctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      pctx.fillRect(1.5, 1.5, w - 3, 1);
      pctx.fillRect(1.5, h / 2 + 1, w - 3, 1);

      // Structural steel anchor bolts
      const bolts = [
        [6, 6],
        [w / 2 - 6, 6],
        [w / 2 + 6, 6],
        [w - 6, 6],
        [6, h / 2 + 6],
        [w / 2 + 6, h / 2 + 6],
      ];
      for (const [bx, by] of bolts) {
        pctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        pctx.beginPath();
        pctx.arc(bx, by, 1.7, 0, Math.PI * 2);
        pctx.fill();
        pctx.fillStyle = 'rgba(203, 213, 225, 0.16)';
        pctx.fillRect(bx - 0.7, by - 0.8, 1, 1);
      }
    });
  }

  private getHazardTrimPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    return this.getOrCreatePattern(ctx, 'hazard_trim', 20, 20, (pctx, w, h) => {
      pctx.fillStyle = '#11161d';
      pctx.fillRect(0, 0, w, h);
      pctx.fillStyle = '#d97706';
      pctx.beginPath();
      pctx.moveTo(0, h);
      pctx.lineTo(w * 0.5, 0);
      pctx.lineTo(w, 0);
      pctx.lineTo(w * 0.5, h);
      pctx.closePath();
      pctx.fill();
      pctx.beginPath();
      pctx.moveTo(-w * 0.5, h);
      pctx.lineTo(0, 0);
      pctx.lineTo(w * 0.25, 0);
      pctx.lineTo(-w * 0.25, h);
      pctx.closePath();
      pctx.fill();
      pctx.beginPath();
      pctx.moveTo(w * 0.75, h);
      pctx.lineTo(w * 1.25, 0);
      pctx.lineTo(w * 1.5, 0);
      pctx.lineTo(w, h);
      pctx.closePath();
      pctx.fill();
    });
  }

  public resetEffects(): void {
    this.effects.reset();
  }

  public handleEvent(
    ev: GameEvent,
    localPlayerId: string,
    camX: number,
    camY: number,
    localX?: number,
    localY?: number
  ): void {
    this.effects.handleEvent(ev, localPlayerId, camX, camY, localX, localY);
  }

  public update(
    dt: number,
    players: NetPlayerState[],
    projectiles: NetProjectileState[],
    map: ArenaMap,
    camX: number,
    camY: number
  ): void {
    this.effects.update(dt, players, projectiles, map, camX, camY);
  }

  public getViewScale(viewW: number, viewH: number, userZoom = 1.0): number {
    const base = Math.max(0.54, Math.min(0.84, Math.max(viewH / 940, (viewW / 1600) * 0.86)));
    return Math.max(0.42, Math.min(1.3, base * userZoom));
  }

  public render(ctx: CanvasRenderingContext2D, viewW: number, viewH: number, state: RenderContextState): void {
    const scale = this.getViewScale(viewW, viewH, state.cameraZoom ?? 1.0);
    const palette = THEME_PALETTES[state.map.theme] ?? THEME_PALETTES.jungle;

    const randShake = this.effects.shakeMag > 0.1 ? (Math.random() - 0.5) * this.effects.shakeMag * 1.2 : 0;
    const dirBias = this.effects.shakeMag * 0.65 * Math.sin(state.time * 55);
    const shakeX = randShake + this.effects.shakeDirX * dirBias;
    const shakeY =
      (this.effects.shakeMag > 0.1 ? (Math.random() - 0.5) * this.effects.shakeMag * 1.2 : 0) +
      this.effects.shakeDirY * dirBias;

    // 1. Tactical Parallax Backdrop
    this.drawBackdrop(ctx, viewW, viewH, state.cameraX, state.cameraY, state.map, palette, state.time);

    ctx.save();
    ctx.translate(viewW / 2 + shakeX, viewH / 2 + shakeY);
    ctx.scale(scale, scale);
    ctx.translate(-state.cameraX, -state.cameraY);

    // 1b. Zero-G Upper Drift Zone Horizon (Orbital Arena)
    if (state.map.theme === 'orbital') {
      const driftY = state.map.height * 0.36;
      ctx.save();
      const driftGrad = ctx.createLinearGradient(0, 0, 0, driftY);
      driftGrad.addColorStop(0, 'rgba(6, 182, 212, 0.08)');
      driftGrad.addColorStop(1, 'rgba(6, 182, 212, 0.015)');
      ctx.fillStyle = driftGrad;
      ctx.fillRect(48, 40, state.map.width - 96, driftY - 40);

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.moveTo(48, driftY);
      ctx.lineTo(state.map.width - 48, driftY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(34, 211, 238, 0.34)';
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('ZERO-G DRIFT SECTOR', 96, driftY - 12);
      ctx.restore();
    }

    // 2. Industrial / Tactical Scenery Props
    for (let i = 0; i < state.map.props.length; i++) {
      this.drawProp(ctx, state.map.props[i], state.time, palette);
    }

    // 3. Sector Markers / Death-Race Gates
    if (state.mode === 'death_race') {
      if (state.map.raceStart) {
        this.drawRaceZone(ctx, state.map.raceStart, 'INSERTION', '#06b6d4');
      }
      if (state.map.raceFinish) {
        this.drawRaceZone(ctx, state.map.raceFinish, 'EXTRACTION', '#d97706');
      }
    } else {
      const redBase = state.map.solids.find((s) => s.kind === 'base-red');
      const blueBase = state.map.solids.find((s) => s.kind === 'base-blue');
      const redX = redBase ? redBase.x + Math.min(220, redBase.w * 0.45) : 220;
      const redY = redBase ? redBase.y - 120 : state.map.height - 340;
      const blueX = blueBase ? blueBase.x + blueBase.w - Math.min(220, blueBase.w * 0.45) : state.map.width - 220;
      const blueY = blueBase ? blueBase.y - 120 : state.map.height - 340;
      this.drawBaseSign(ctx, redX, redY, 'ALPHA · RED', '#c53030');
      this.drawBaseSign(ctx, blueX, blueY, 'BRAVO · BLUE', '#2b6cb0');
    }

    // 4. Ramps & Armored Steel Terrain
    for (let i = 0; i < state.map.ramps.length; i++) {
      this.drawRamp(ctx, state.map.ramps[i], palette, state.map.theme);
    }
    for (let i = 0; i < state.map.solids.length; i++) {
      this.drawSolid(ctx, state.map.solids[i], palette, state.map.theme);
    }

    // 5. Hazard Zones
    for (let i = 0; i < state.map.hazards.length; i++) {
      this.drawHazard(ctx, state.map.hazards[i], state.time);
    }

    // 6. Repulsor Bounce Pads & Teleporters
    for (let i = 0; i < state.map.bouncePads.length; i++) {
      this.drawBouncePad(ctx, state.map.bouncePads[i], state.time);
    }
    for (let i = 0; i < state.map.teleporters.length; i++) {
      this.drawTeleporterPair(ctx, state.map.teleporters[i], state.time);
    }

    // 7. KOTH Capture Zone
    if (state.mode === 'koth' && state.koth) {
      this.drawKothZone(ctx, state.koth, state.time);
    }

    // 8. Defense Laser Barriers
    for (let i = 0; i < state.lasers.length; i++) {
      this.drawLaser(ctx, state.lasers[i], state.time);
    }

    // 9. Ordnance Supply Crates
    for (let i = 0; i < state.pickups.length; i++) {
      this.drawPickup(ctx, state.pickups[i], state.time);
    }

    // 10. Particles (exhaust, shrapnel, bouncing brass casings)
    this.drawParticles(ctx);

    // 11. Fragmentation Grenades
    for (let i = 0; i < state.grenades.length; i++) {
      this.drawGrenade(ctx, state.grenades[i]);
    }

    // 12. Ballistic Tracers & Rockets
    for (let i = 0; i < state.projectiles.length; i++) {
      this.drawProjectile(ctx, state.projectiles[i]);
    }

    // 13. Tactical Exosuit Soldiers
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      if (!p.alive) continue;
      this.drawSoldier(ctx, p, p.id === state.localPlayerId, state.time, state.map, state.hotPotato);
    }

    // 14. Muzzle Flashes & Shockwaves
    this.drawMuzzleFlashes(ctx);
    this.drawShockwaves(ctx);

    // 15. Nearby Supply Crate Prompt
    if (state.nearbyPickup && state.nearbyPickup.active && state.nearbyPickup.type !== 'medkit') {
      const wName = WEAPONS[state.nearbyPickup.type].name;
      const prompt = state.touchMode ? `EQUIP · ${wName}` : `[E] ${wName}`;
      this.drawPickupPrompt(ctx, state.nearbyPickup.x, state.nearbyPickup.y - 62, prompt);
    }

    // 16. Combat Floating Callouts
    this.drawFloatingTexts(ctx);

    ctx.restore();

    // 17. Atmospheric Dark Camera Viewport Edge Vignette
    const edgeVignette = ctx.createRadialGradient(
      viewW / 2,
      viewH / 2,
      Math.min(viewW, viewH) * 0.34,
      viewW / 2,
      viewH / 2,
      Math.max(viewW, viewH) * 0.78
    );
    edgeVignette.addColorStop(0, 'rgba(5, 8, 13, 0)');
    edgeVignette.addColorStop(0.7, 'rgba(5, 8, 13, 0.24)');
    edgeVignette.addColorStop(1, 'rgba(4, 7, 11, 0.66)');
    ctx.fillStyle = edgeVignette;
    ctx.fillRect(0, 0, viewW, viewH);

    // 18. Tactical Damage Edge Vignette & Directional Incoming Fire Arcs
    if (this.effects.damageVignette > 0.01) {
      const grad = ctx.createRadialGradient(
        viewW / 2,
        viewH / 2,
        Math.min(viewW, viewH) * 0.25,
        viewW / 2,
        viewH / 2,
        Math.max(viewW, viewH) * 0.72
      );
      grad.addColorStop(0, 'rgba(197, 48, 48, 0)');
      grad.addColorStop(1, `rgba(197, 48, 48, ${this.effects.damageVignette})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    if (this.effects.damageIndicators.length > 0) {
      this.drawDamageIndicators(ctx, viewW, viewH);
    }

    // 19. Holographic Optics Crosshair & Hit-Marker Flash
    const local = state.players.find((p) => p.id === state.localPlayerId);
    if (state.showDesktopCrosshair) {
      this.drawCrosshair(
        ctx,
        state.pointerScreenX,
        state.pointerScreenY,
        local?.reloading ? local.reloadProgress : 0
      );
    } else if (state.touchMode && this.effects.hitmarkerTimer > 0 && local && local.alive) {
      const hx = viewW / 2 + Math.cos(local.aimAngle) * 76;
      const hy = viewH / 2 + Math.sin(local.aimAngle) * 76;
      this.drawHitMarker(ctx, hx, hy);
    }
  }

  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    camX: number,
    camY: number,
    map: ArenaMap,
    palette: ThemePalette,
    time: number
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, palette.skyTop);
    grad.addColorStop(0.58, palette.skyMid);
    grad.addColorStop(1, palette.skyBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Deepest slow-moving parallax scenario wallpaper (0.15x camera scroll, 28% opacity + dark tint)
    const wallEntry = this.themeWallpapers.get(map.theme);
    if (wallEntry && wallEntry.ready && wallEntry.img.complete && wallEntry.img.naturalWidth > 0) {
      const img = wallEntry.img;
      const parallax = 0.15;
      const maxShiftX = Math.max(0, map.width - viewW) * parallax;
      const maxShiftY = Math.max(0, map.height - viewH) * parallax;
      const needW = viewW + maxShiftX;
      const needH = viewH + maxShiftY;
      const imgRatio = img.naturalWidth / img.naturalHeight;
      const needRatio = needW / Math.max(1, needH);
      let drawW: number;
      let drawH: number;
      if (needRatio > imgRatio) {
        drawW = needW;
        drawH = drawW / imgRatio;
      } else {
        drawH = needH;
        drawW = drawH * imgRatio;
      }
      const camLeft = Math.max(0, camX - viewW * 0.5);
      const camTop = Math.max(0, camY - viewH * 0.5);
      const offsetX = -Math.max(0, Math.min(drawW - viewW, camLeft * parallax));
      const offsetY = -Math.max(0, Math.min(drawH - viewH, camTop * parallax));

      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
      ctx.restore();

      ctx.fillStyle = 'rgba(8, 12, 18, 0.34)';
      ctx.fillRect(0, 0, viewW, viewH);
    }

    if (map.theme === 'cyber') {
      ctx.save();
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.08)';
      ctx.lineWidth = 1;
      const step = 64;
      const offX = -((camX * 0.25) % step);
      const offY = -((camY * 0.25) % step);
      for (let x = offX; x < viewW; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, viewH);
        ctx.stroke();
      }
      for (let y = offY; y < viewH; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(viewW, y);
        ctx.stroke();
      }
      const rg = ctx.createRadialGradient(viewW * 0.5, viewH * 0.48, 20, viewW * 0.5, viewH * 0.48, viewW * 0.45);
      rg.addColorStop(0, 'rgba(6, 182, 212, 0.12)');
      rg.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    } else if (map.theme === 'volcanic') {
      ctx.save();
      const lg = ctx.createLinearGradient(0, viewH * 0.45, 0, viewH);
      lg.addColorStop(0, 'rgba(217, 119, 6, 0)');
      lg.addColorStop(1, 'rgba(234, 88, 12, 0.22)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, viewH * 0.45, viewW, viewH * 0.55);

      ctx.fillStyle = 'rgba(13, 10, 10, 0.46)';
      const colSpace = 220;
      const shift = -((camX * 0.18) % colSpace);
      for (let x = shift - colSpace; x < viewW + colSpace; x += colSpace) {
        ctx.fillRect(x, 0, 52, viewH);
      }
      ctx.restore();
    } else if (map.theme === 'orbital') {
      ctx.save();
      for (let i = 0; i < this.stars.length; i++) {
        const st = this.stars[i];
        const sx = ((st.x * viewW - camX * 0.08) % viewW + viewW) % viewW;
        const sy = ((st.y * viewH - camY * 0.05) % viewH + viewH) % viewH;
        const tw = 0.4 + 0.6 * Math.sin(time * 2.2 + st.tw);
        ctx.fillStyle = `rgba(203, 213, 225, ${tw})`;
        ctx.beginPath();
        ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      const planet = ctx.createRadialGradient(
        viewW * 0.78,
        viewH * 1.12,
        viewH * 0.25,
        viewW * 0.78,
        viewH * 1.12,
        viewH * 0.65
      );
      planet.addColorStop(0, 'rgba(6, 182, 212, 0.16)');
      planet.addColorStop(1, 'rgba(13, 17, 23, 0)');
      ctx.fillStyle = planet;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    } else if (map.theme === 'arctic') {
      ctx.save();
      const mist = ctx.createLinearGradient(0, viewH * 0.52, 0, viewH);
      mist.addColorStop(0, 'rgba(125, 211, 252, 0)');
      mist.addColorStop(1, 'rgba(125, 211, 252, 0.14)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, viewH * 0.52, viewW, viewH * 0.48);
      ctx.restore();
    } else if (map.theme === 'desert') {
      ctx.save();
      const haze = ctx.createLinearGradient(0, viewH * 0.5, 0, viewH);
      haze.addColorStop(0, 'rgba(245, 158, 11, 0)');
      haze.addColorStop(1, 'rgba(245, 158, 11, 0.16)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, viewH * 0.5, viewW, viewH * 0.5);
      ctx.restore();
    }

    // Multi-layer Parallax Industrial Silhouette Horizon (Far + Mid Planes)
    this.drawIndustrialParallax(ctx, viewW, viewH, camX, camY, palette, time);

    const scrim = ctx.createLinearGradient(0, 0, 0, viewH);
    scrim.addColorStop(0, 'rgba(10, 14, 18, 0.36)');
    scrim.addColorStop(0.5, 'rgba(10, 14, 18, 0.2)');
    scrim.addColorStop(1, 'rgba(8, 11, 16, 0.56)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  private drawIndustrialParallax(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    camX: number,
    camY: number,
    palette: ThemePalette,
    time: number
  ): void {
    // Layer 1 (Far Horizon @ 0.10x parallax): Gantries, reactor silos, comm spires
    const farSpan = 420;
    const farShiftX = -((camX * 0.1) % farSpan);
    const farBaseY = viewH * 0.86 - Math.min(40, Math.max(-40, (camY - 600) * 0.04));
    ctx.save();
    ctx.fillStyle = 'rgba(11, 16, 23, 0.78)';
    for (let x = farShiftX - farSpan, idx = 0; x < viewW + farSpan; x += farSpan, idx++) {
      // Reactor silo / refinery block
      ctx.fillRect(x + 20, farBaseY - 170, 82, 260);
      ctx.fillRect(x + 112, farBaseY - 125, 58, 215);
      // Angled gantry crane & tower
      ctx.fillRect(x + 210, farBaseY - 220, 26, 310);
      ctx.beginPath();
      ctx.moveTo(x + 204, farBaseY - 220);
      ctx.lineTo(x + 340, farBaseY - 244);
      ctx.lineTo(x + 340, farBaseY - 234);
      ctx.lineTo(x + 204, farBaseY - 208);
      ctx.closePath();
      ctx.fill();
      // Comm mast
      ctx.fillRect(x + 356, farBaseY - 265, 6, 355);

      // Subtle beacon light atop tall spire
      const blink = 0.35 + 0.65 * Math.max(0, Math.sin(time * 2.4 + idx * 1.7));
      ctx.fillStyle = idx % 2 === 0 ? `rgba(217, 119, 6, ${blink})` : `rgba(6, 182, 212, ${blink})`;
      ctx.fillRect(x + 357, farBaseY - 268, 4, 4);
      ctx.fillStyle = 'rgba(11, 16, 23, 0.78)';
    }

    // Distant atmospheric horizon glow band
    const mist = ctx.createLinearGradient(0, farBaseY - 180, 0, viewH);
    mist.addColorStop(0, 'rgba(13, 17, 23, 0)');
    mist.addColorStop(0.65, `${palette.accentTrim}12`);
    mist.addColorStop(1, 'rgba(8, 11, 15, 0.65)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, farBaseY - 180, viewW, viewH - (farBaseY - 180));

    // Layer 2 (Mid-Ground @ 0.22x parallax): Steel truss buttresses & catwalks
    const midSpan = 340;
    const midShiftX = -((camX * 0.22) % midSpan);
    const midBaseY = viewH * 0.94 - Math.min(60, Math.max(-60, (camY - 600) * 0.08));
    ctx.fillStyle = 'rgba(7, 10, 15, 0.88)';
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
    ctx.lineWidth = 1.5;
    for (let x = midShiftX - midSpan; x < viewW + midSpan; x += midSpan) {
      ctx.fillRect(x + 40, midBaseY - 130, 44, 220);
      ctx.fillRect(x + 190, midBaseY - 96, 110, 186);
      // Horizontal catwalk girder
      ctx.fillRect(x, midBaseY - 92, midSpan, 8);
      // Cross-brace struts
      ctx.beginPath();
      ctx.moveTo(x + 40, midBaseY - 92);
      ctx.lineTo(x + 84, midBaseY - 130);
      ctx.moveTo(x + 84, midBaseY - 92);
      ctx.lineTo(x + 40, midBaseY - 130);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBaseSign(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, color: string): void {
    ctx.save();
    ctx.globalAlpha = 0.26;
    ctx.fillStyle = color;
    ctx.font = '700 32px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 86, y - 30, 172, 40);
    ctx.restore();
  }

  private drawRaceZone(
    ctx: CanvasRenderingContext2D,
    zone: { x: number; y: number; w: number; h: number },
    label: string,
    color: string
  ): void {
    ctx.save();
    ctx.fillStyle = `${color}1a`;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.font = '700 24px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, zone.x + zone.w / 2, zone.y + 30);
    ctx.restore();
  }

  private drawProp(ctx: CanvasRenderingContext2D, prop: SceneryProp, time: number, palette: ThemePalette): void {
    ctx.save();
    switch (prop.kind) {
      case 'pillar':
      case 'pipe': {
        ctx.fillStyle = '#161b22';
        ctx.fillRect(prop.x, prop.y, prop.w, prop.h);
        ctx.strokeStyle = '#090c10';
        ctx.lineWidth = 2;
        ctx.strokeRect(prop.x, prop.y, prop.w, prop.h);
        if (prop.kind === 'pipe') {
          ctx.fillStyle = `${palette.accentTrim}2b`;
          ctx.fillRect(prop.x + prop.w * 0.35, prop.y, prop.w * 0.3, prop.h);
          for (let yy = prop.y + 30; yy < prop.y + prop.h - 20; yy += 64) {
            ctx.fillStyle = '#242c36';
            ctx.fillRect(prop.x - 2, yy, prop.w + 4, 6);
          }
        } else {
          ctx.strokeStyle =
            prop.team === 'red'
              ? 'rgba(197, 48, 48, 0.32)'
              : prop.team === 'blue'
              ? 'rgba(43, 108, 176, 0.32)'
              : 'rgba(148, 163, 184, 0.14)';
          ctx.lineWidth = 1.5;
          for (let yy = prop.y; yy < prop.y + prop.h - 10; yy += 36) {
            const nextY = Math.min(prop.y + prop.h, yy + 36);
            ctx.beginPath();
            ctx.moveTo(prop.x + 2, yy);
            ctx.lineTo(prop.x + prop.w - 2, nextY);
            ctx.moveTo(prop.x + prop.w - 2, yy);
            ctx.lineTo(prop.x + 2, nextY);
            ctx.stroke();
          }
        }
        break;
      }
      case 'antenna': {
        const cx = prop.x + prop.w / 2;
        ctx.strokeStyle = '#303944';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, prop.y + prop.h);
        ctx.lineTo(cx, prop.y);
        ctx.stroke();
        // Crossbar
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 7, prop.y + 18);
        ctx.lineTo(cx + 7, prop.y + 18);
        ctx.stroke();
        const beaconColor = prop.team === 'red' ? '#c53030' : prop.team === 'blue' ? '#2b6cb0' : palette.accentTrim;
        ctx.fillStyle = beaconColor;
        ctx.globalAlpha = 0.4 + 0.6 * Math.sin(time * 3.5 + prop.x * 0.01);
        ctx.beginPath();
        ctx.arc(cx, prop.y, 4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'vine': {
        // Tactical hanging steel cable / conduit
        const sway = Math.sin(time * 1.4 + prop.x * 0.03) * 5;
        ctx.strokeStyle = '#2a3330';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(prop.x, prop.y);
        ctx.quadraticCurveTo(prop.x + sway * 0.6, prop.y + prop.h * 0.5, prop.x + sway, prop.y + prop.h);
        ctx.stroke();
        break;
      }
      case 'tree': {
        // Armored communications radar pylon silhouette
        const cx = prop.x + prop.w / 2;
        ctx.fillStyle = '#182026';
        ctx.fillRect(cx - 8, prop.y + 38, 16, prop.h - 38);
        ctx.fillStyle = '#222c34';
        ctx.fillRect(cx - 22, prop.y + 24, 44, 18);
        ctx.strokeStyle = '#0d1117';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - 22, prop.y + 24, 44, 18);
        break;
      }
      case 'asteroid': {
        const cx = prop.x + prop.w / 2;
        const cy = prop.y + prop.h / 2 + Math.sin(time * 0.9 + prop.x * 0.01) * 4;
        ctx.fillStyle = '#1f2633';
        ctx.strokeStyle = '#0d1117';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, prop.w / 2, prop.h / 2, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#141922';
        ctx.beginPath();
        ctx.arc(cx - 12, cy - 5, 8, 0, Math.PI * 2);
        ctx.arc(cx + 14, cy + 7, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'lamp': {
        const cx = prop.x + prop.w / 2;
        const coneColor =
          prop.team === 'red'
            ? 'rgba(197, 48, 48, 0.12)'
            : prop.team === 'blue'
            ? 'rgba(43, 108, 176, 0.12)'
            : 'rgba(217, 119, 6, 0.11)';
        const lg = ctx.createLinearGradient(cx, prop.y + prop.h, cx, prop.y + 185);
        lg.addColorStop(0, coneColor);
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(prop.x, prop.y + prop.h);
        ctx.lineTo(prop.x + prop.w, prop.y + prop.h);
        ctx.lineTo(cx + 95, prop.y + 185);
        ctx.lineTo(cx - 95, prop.y + 185);
        ctx.closePath();
        ctx.fill();
        break;
      }
      default:
        break;
    }
    ctx.restore();
  }

  private drawRamp(
    ctx: CanvasRenderingContext2D,
    r: Ramp,
    palette: ThemePalette,
    theme: MapTheme
  ): void {
    ctx.save();
    ctx.beginPath();
    if (r.dir === 'up-right') {
      ctx.moveTo(r.x, r.y + r.h);
      ctx.lineTo(r.x + r.w, r.y + r.h);
      ctx.lineTo(r.x + r.w, r.y);
    } else {
      ctx.moveTo(r.x, r.y + r.h);
      ctx.lineTo(r.x, r.y);
      ctx.lineTo(r.x + r.w, r.y + r.h);
    }
    ctx.closePath();

    const pat = this.getConcreteArmorPattern(ctx, theme, 'platform', palette);
    ctx.fillStyle = pat ?? palette.platMid;
    ctx.fill();

    // Inner depth shadow along base and slope
    ctx.save();
    ctx.clip();
    const depth = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
    depth.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    depth.addColorStop(0.6, 'rgba(0, 0, 0, 0.14)');
    depth.addColorStop(1, 'rgba(0, 0, 0, 0.56)');
    ctx.fillStyle = depth;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();

    ctx.strokeStyle =
      r.theme === 'red' ? '#c53030' : r.theme === 'blue' ? '#2b6cb0' : palette.platLip;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (r.dir === 'up-right') {
      ctx.moveTo(r.x + 2, r.y + r.h - 1);
      ctx.lineTo(r.x + r.w, r.y + 1);
    } else {
      ctx.moveTo(r.x, r.y + 1);
      ctx.lineTo(r.x + r.w - 2, r.y + r.h - 1);
    }
    ctx.stroke();

    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (r.dir === 'up-right') {
      ctx.moveTo(r.x, r.y + r.h);
      ctx.lineTo(r.x + r.w, r.y + r.h);
      ctx.lineTo(r.x + r.w, r.y);
    } else {
      ctx.moveTo(r.x, r.y + r.h);
      ctx.lineTo(r.x, r.y);
      ctx.lineTo(r.x + r.w, r.y + r.h);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  private drawInnerDepthShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    // Top specular lip highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
    ctx.fillRect(x + 1, y + 1, Math.max(0, w - 2), 2);

    // Bottom recessed depth shadow
    const botH = Math.min(18, Math.max(4, h * 0.42));
    const botGrad = ctx.createLinearGradient(x, y + h - botH, x, y + h);
    botGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    botGrad.addColorStop(1, 'rgba(0, 0, 0, 0.52)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(x, y + h - botH, w, botH);

    // Subtle left & right inner bevel shadows
    const edgeW = Math.min(10, Math.max(2, w * 0.12));
    const leftGrad = ctx.createLinearGradient(x, y, x + edgeW, y);
    leftGrad.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
    leftGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(x, y, edgeW, h);

    const rightGrad = ctx.createLinearGradient(x + w - edgeW, y, x + w, y);
    rightGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    rightGrad.addColorStop(1, 'rgba(0, 0, 0, 0.38)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(x + w - edgeW, y, edgeW, h);
  }

  private drawSolid(
    ctx: CanvasRenderingContext2D,
    s: SolidRect,
    palette: ThemePalette,
    theme: MapTheme
  ): void {
    ctx.save();
    if (s.kind === 'oneway') {
      // Cached brushed steel grating catwalk with cyan holographic top rail & inner shadow
      const grating = this.getSteelGratingPattern(ctx);
      ctx.fillStyle = grating ?? '#181e26';
      ctx.fillRect(s.x, s.y, s.w, s.h);
      this.drawInnerDepthShadow(ctx, s.x, s.y, s.w, s.h);
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(s.x, s.y, s.w, 3);
      ctx.strokeStyle = '#090c10';
      ctx.lineWidth = 2;
      ctx.strokeRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(s.x + 6, s.y + s.h - 4.5);
      ctx.lineTo(s.x + s.w - 6, s.y + s.h - 4.5);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'ground') {
      const concrete = this.getConcreteArmorPattern(ctx, theme, 'ground', palette);
      ctx.fillStyle = concrete ?? palette.groundTop;
      ctx.fillRect(s.x, s.y, s.w, s.h);

      const depth = ctx.createLinearGradient(s.x, s.y, s.x, s.y + s.h);
      depth.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
      depth.addColorStop(0.35, 'rgba(0, 0, 0, 0.12)');
      depth.addColorStop(1, 'rgba(4, 7, 11, 0.72)');
      ctx.fillStyle = depth;
      ctx.fillRect(s.x, s.y, s.w, s.h);

      ctx.fillStyle = s.moss ? '#3d4a3a' : palette.platLip;
      ctx.fillRect(s.x, s.y, s.w, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(s.x, s.y, s.w, 1.5);

      const hazardPat = this.getHazardTrimPattern(ctx);
      if (hazardPat) {
        ctx.fillStyle = hazardPat;
        ctx.fillRect(s.x, s.y + 6, s.w, 4);
      }
    } else if (s.kind === 'wall' || s.kind === 'ceiling') {
      const wallPat = this.getConcreteArmorPattern(ctx, theme, 'wall', palette);
      ctx.fillStyle = wallPat ?? palette.wallFill;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      this.drawInnerDepthShadow(ctx, s.x, s.y, s.w, s.h);
    } else if (s.kind === 'cover') {
      const coverPat = this.getConcreteArmorPattern(ctx, theme, 'cover', palette);
      ctx.fillStyle = coverPat ?? palette.platMid;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      this.drawInnerDepthShadow(ctx, s.x, s.y, s.w, s.h);

      ctx.fillStyle = palette.platLip;
      ctx.fillRect(s.x + 2, s.y + 2, s.w - 4, 3.5);
      // Center ballistic seam
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.fillRect(s.x + 3, s.y + s.h * 0.5, s.w - 6, 2);

      // Subtle yellow/black hazard base trim
      const hazardPat = this.getHazardTrimPattern(ctx);
      if (hazardPat && s.h >= 34) {
        ctx.fillStyle = hazardPat;
        ctx.fillRect(s.x + 2, s.y + s.h - 7, s.w - 4, 5);
      }
    } else {
      const variant =
        s.kind === 'base-red' ? 'base-red' : s.kind === 'base-blue' ? 'base-blue' : 'platform';
      const platPat = this.getConcreteArmorPattern(ctx, theme, variant, palette);
      ctx.fillStyle = platPat ?? palette.platMid;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      this.drawInnerDepthShadow(ctx, s.x, s.y, s.w, s.h);

      // Brushed titanium top plate & specular edge
      ctx.fillStyle = palette.platLip;
      ctx.fillRect(s.x, s.y, s.w, 3.5);

      if (s.kind === 'base-red' || s.kind === 'base-blue') {
        ctx.fillStyle = s.kind === 'base-red' ? '#c53030' : '#2b6cb0';
        ctx.fillRect(s.x, s.y + 3.5, s.w, 5);
      }

      // Yellow/black industrial hazard trim along underside / tagged hazard decks
      if (s.hazard || (s.h >= 28 && s.w >= 120)) {
        const hazardPat = this.getHazardTrimPattern(ctx);
        if (hazardPat) {
          ctx.fillStyle = hazardPat;
          ctx.fillRect(s.x + 3, s.y + s.h - 7, Math.max(0, s.w - 6), 5);
        }
      }
    }

    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x, s.y, s.w, s.h);
    ctx.restore();
  }

  private drawHazard(ctx: CanvasRenderingContext2D, hz: HazardZone, time: number): void {
    ctx.save();
    if (hz.kind === 'void') {
      const vg = ctx.createLinearGradient(hz.x, hz.y, hz.x, hz.y + hz.h);
      vg.addColorStop(0, 'rgba(197, 48, 48, 0.14)');
      vg.addColorStop(1, 'rgba(6, 9, 13, 0.92)');
      ctx.fillStyle = vg;
      ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.65)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(hz.x, hz.y);
      ctx.lineTo(hz.x + hz.w, hz.y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const isAcid = hz.kind === 'acid';
    const lg = ctx.createLinearGradient(hz.x, hz.y, hz.x, hz.y + hz.h);
    lg.addColorStop(0, isAcid ? '#65a30d' : '#ea580c');
    lg.addColorStop(0.35, isAcid ? '#166534' : '#991b1b');
    lg.addColorStop(1, isAcid ? '#052e16' : '#450a0a');
    ctx.fillStyle = lg;
    ctx.fillRect(hz.x, hz.y, hz.w, hz.h);

    ctx.fillStyle = isAcid ? '#bef264' : '#fbbf24';
    for (let x = hz.x + 12; x < hz.x + hz.w - 12; x += 44) {
      const wave = Math.sin(time * 3.5 + x * 0.04) * 3;
      ctx.fillRect(x, hz.y + 3 + wave, 18, 3);
    }
    ctx.restore();
  }

  private drawBouncePad(ctx: CanvasRenderingContext2D, bp: BouncePad, time: number): void {
    ctx.save();
    const pulse = 0.72 + 0.28 * Math.sin(time * 6 + bp.x * 0.01);
    ctx.fillStyle = '#161b22';
    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 2;
    ctx.fillRect(bp.x - bp.w / 2, bp.y - 8, bp.w, 8);
    ctx.strokeRect(bp.x - bp.w / 2, bp.y - 8, bp.w, 8);

    ctx.fillStyle = '#06b6d4';
    ctx.globalAlpha = pulse;
    ctx.fillRect(bp.x - bp.w / 2 + 4, bp.y - 11, bp.w - 8, 4);
    ctx.globalAlpha = 1;

    const lift = (time * 28) % 16;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bp.x - 10, bp.y - 16 - lift);
    ctx.lineTo(bp.x, bp.y - 23 - lift);
    ctx.lineTo(bp.x + 10, bp.y - 16 - lift);
    ctx.stroke();
    ctx.restore();
  }

  private drawTeleporterPair(ctx: CanvasRenderingContext2D, tp: TeleporterPair, time: number): void {
    for (const pt of [
      { x: tp.ax, y: tp.ay },
      { x: tp.bx, y: tp.by },
    ]) {
      ctx.save();
      ctx.fillStyle = '#161b22';
      ctx.fillRect(pt.x - 24, pt.y - 6, 48, 6);
      ctx.fillStyle = tp.color;
      ctx.fillRect(pt.x - 18, pt.y - 6, 36, 3);

      const glow = ctx.createLinearGradient(pt.x, pt.y - 6, pt.x, pt.y - 66);
      glow.addColorStop(0, `${tp.color}55`);
      glow.addColorStop(1, `${tp.color}00`);
      ctx.fillStyle = glow;
      ctx.fillRect(pt.x - 18, pt.y - 66, 36, 60);

      ctx.translate(pt.x, pt.y - 34);
      ctx.rotate(time * 3);
      ctx.strokeStyle = tp.color;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawKothZone(ctx: CanvasRenderingContext2D, koth: KothState, time: number): void {
    ctx.save();
    const color =
      koth.ownerTeam === 'red'
        ? '#c53030'
        : koth.ownerTeam === 'blue'
        ? '#2b6cb0'
        : koth.ownerTeam === 'contested'
        ? '#d97706'
        : '#06b6d4';

    ctx.fillStyle = `${color}1f`;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(koth.x, koth.y - 24, koth.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(koth.x, koth.y - 24);
    ctx.rotate(time * 1.4);
    ctx.setLineDash([16, 12]);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, koth.r - 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#e6edf3';
    ctx.font = '700 15px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    const label =
      koth.ownerTeam === 'contested'
        ? 'SECTOR CONTESTED'
        : koth.ownerTeam === 'red'
        ? 'ALPHA HOLDING'
        : koth.ownerTeam === 'blue'
        ? 'BRAVO HOLDING'
        : 'CAPTURE SECTOR';
    ctx.fillText(label, koth.x, koth.y - koth.r - 34);
    ctx.restore();
  }

  private drawLaser(ctx: CanvasRenderingContext2D, las: NetLaserState, time: number): void {
    ctx.save();
    ctx.fillStyle = '#242c36';
    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(las.x1, las.y1, 6, 0, Math.PI * 2);
    ctx.arc(las.x2, las.y2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (las.active) {
      ctx.strokeStyle = 'rgba(197, 48, 48, 0.42)';
      ctx.lineWidth = 11 + Math.sin(time * 24) * 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(las.x1, las.y1);
      ctx.lineTo(las.x2, las.y2);
      ctx.stroke();

      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(las.x1, las.y1);
      ctx.lineTo(las.x2, las.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private getPickupAccent(type: PickupType): string {
    switch (type) {
      case 'sniper':
        return '#22d3ee';
      case 'shotgun':
        return '#f59e0b';
      case 'rocket':
        return '#ea580c';
      case 'medkit':
        return '#06b6d4';
    }
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pk: NetPickupState, time: number): void {
    const accent = this.getPickupAccent(pk.type);
    ctx.save();

    // Brushed steel pad base
    ctx.fillStyle = '#161b22';
    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 2;
    ctx.fillRect(pk.x - 24, pk.y - 6, 48, 6);
    ctx.strokeRect(pk.x - 24, pk.y - 6, 48, 6);

    if (!pk.active) {
      const progress = 1 - pk.respawnRemaining / Math.max(1, pk.respawnTotal);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pk.x, pk.y - 24, 13, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.arc(pk.x, pk.y - 24, 13, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.ceil(pk.respawnRemaining)}`, pk.x, pk.y - 23.5);
      ctx.restore();
      return;
    }

    const pulse = 0.75 + 0.25 * Math.sin(time * 4 + pk.x * 0.02);
    const bobY = Math.sin(time * 3.1 + pk.x * 0.05) * 4;
    const cy = pk.y - 28 + bobY;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(pk.x, pk.y - 5, 16 - bobY * 0.4, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    const beam = ctx.createLinearGradient(pk.x, pk.y - 6, pk.x, pk.y - 68);
    beam.addColorStop(0, `${accent}3d`);
    beam.addColorStop(1, `${accent}00`);
    ctx.fillStyle = beam;
    ctx.fillRect(pk.x - 19, pk.y - 68, 38, 62);

    ctx.fillStyle = accent;
    ctx.globalAlpha = pulse;
    ctx.fillRect(pk.x - 18, pk.y - 5, 36, 2.5);
    ctx.globalAlpha = 1;

    // Armored steel military ordnance crate
    const boxW = pk.type === 'medkit' ? 30 : 40;
    const boxH = 24;
    ctx.fillStyle = pk.type === 'medkit' ? '#1e293b' : '#161b22';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(pk.x - boxW / 2 + 4, cy - boxH / 2);
    ctx.lineTo(pk.x + boxW / 2, cy - boxH / 2);
    ctx.lineTo(pk.x + boxW / 2, cy + boxH / 2 - 4);
    ctx.lineTo(pk.x + boxW / 2 - 4, cy + boxH / 2);
    ctx.lineTo(pk.x - boxW / 2, cy + boxH / 2);
    ctx.lineTo(pk.x - boxW / 2, cy - boxH / 2 + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.translate(pk.x, cy);
    if (pk.type === 'medkit') {
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(-2.5, -7, 5, 14);
      ctx.fillRect(-7, -2.5, 14, 5);
    } else if (pk.type === 'sniper') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-15, -2, 30, 3);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(-5, -6, 10, 3);
      ctx.fillRect(-15, 1, 7, 4);
    } else if (pk.type === 'shotgun') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-14, -3, 27, 3.8);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-2, 1, 10, 3.2);
      ctx.fillRect(-14, 0, 7, 4.5);
    } else if (pk.type === 'rocket') {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-14, -4, 24, 8);
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(10, -4.5);
      ctx.lineTo(16, 0);
      ctx.lineTo(10, 4.5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.fillText(pk.type === 'medkit' ? 'MED-PACK' : WEAPONS[pk.type].shortName, 0, pk.y - cy + 11);
    ctx.restore();
  }

  private drawSoldier(
    ctx: CanvasRenderingContext2D,
    p: NetPlayerState,
    isLocal: boolean,
    time: number,
    map: ArenaMap,
    hotPotato?: HotPotatoState
  ): void {
    const facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
    const isRed = p.team === 'red';
    const teamColor = isRed ? '#c53030' : '#2b6cb0';
    const teamAccent = isRed ? '#f87171' : '#38bdf8';
    const armorBase = '#2b3429';
    const armorPlate = '#3d4a3a';
    const armorDark = '#161b22';
    const weaponId: WeaponId = p.weapons[p.activeSlot] ?? 'assault';
    const recoil = this.effects.recoilMap.get(p.id) ?? 0;
    const stride = this.effects.strideMap.get(p.id) ?? 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Ambient shadow
    if (p.grounded) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 24, 16, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const groundHit = segmentHitsMap(p.x, p.y + 24, p.x, p.y + 150, map);
      if (groundHit) {
        const dist = groundHit.y - (p.y + 24);
        const alpha = Math.max(0.06, 0.36 * (1 - dist / 126));
        const rad = 15 - dist * 0.05;
        ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
        ctx.beginPath();
        ctx.ellipse(0, groundHit.y - p.y, Math.max(6, rad), 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // M24 Anti-Materiel IR laser sight
    if (weaponId === 'sniper' && !p.reloading) {
      const startX = Math.cos(p.aimAngle) * 34;
      const startY = -5 + Math.sin(p.aimAngle) * 34;
      const maxX = p.x + Math.cos(p.aimAngle) * 950;
      const maxY = p.y - 5 + Math.sin(p.aimAngle) * 950;
      const hit = segmentHitsMap(p.x + startX, p.y + startY, maxX, maxY, map);
      const endX = (hit ? hit.x : maxX) - p.x;
      const endY = (hit ? hit.y : maxY) - p.y;
      ctx.save();
      ctx.strokeStyle = isRed ? 'rgba(197, 48, 48, 0.45)' : 'rgba(6, 182, 212, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.restore();
    }

    // Spawn tactical kinetic shield aura
    if (p.invulnTimer > 0) {
      const blink = 0.4 + 0.35 * Math.sin(time * 18);
      ctx.save();
      ctx.fillStyle = isRed ? `rgba(197, 48, 48, ${blink * 0.18})` : `rgba(6, 182, 212, ${blink * 0.18})`;
      ctx.strokeStyle = isRed ? `rgba(248, 113, 113, ${blink})` : `rgba(34, 211, 238, ${blink})`;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.ellipse(0, -1, 24, 31, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    const tiltBase = p.grounded ? (p.vx / 315) * 0.08 : p.vx * 0.00075;
    const thrustTilt = p.thrusting ? facing * -0.05 : 0;
    const lean = Math.max(-0.28, Math.min(0.28, tiltBase + thrustTilt));

    ctx.save();
    ctx.rotate(lean);

    // Armored Twin-Thruster Jetpack
    ctx.save();
    ctx.scale(facing, 1);
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-18, -12);
    ctx.lineTo(-8, -12);
    ctx.lineTo(-8, 10);
    ctx.lineTo(-18, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cooling ribs & thruster status cell
    ctx.fillStyle = '#161b22';
    ctx.fillRect(-16, -8, 6, 3);
    ctx.fillRect(-16, -3, 6, 3);
    ctx.fillStyle = p.thrusting ? '#22d3ee' : '#d97706';
    ctx.fillRect(-15, 2, 5, 3);
    // Exhaust bell
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-17, 10);
    ctx.lineTo(-9, 10);
    ctx.lineTo(-7.5, 14.5);
    ctx.lineTo(-18.5, 14.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Additive Jetpack Flame & Dynamic Thruster Light Halo
    if (p.thrusting) {
      const flicker = 0.85 + Math.sin(time * 48 + p.x * 0.1) * 0.2;
      const jetLen = 22 * flicker;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(-13, 18, 1, -13, 18, 28);
      glow.addColorStop(0, 'rgba(186, 230, 253, 0.72)');
      glow.addColorStop(0.45, 'rgba(245, 158, 11, 0.38)');
      glow.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(-13, 18, 28, 0, Math.PI * 2);
      ctx.fill();

      const flameGrad = ctx.createLinearGradient(-13, 14, -13, 14 + jetLen);
      flameGrad.addColorStop(0, '#e0f2fe');
      flameGrad.addColorStop(0.4, '#38bdf8');
      flameGrad.addColorStop(0.85, '#f59e0b');
      flameGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-17.5, 14.5);
      ctx.lineTo(-8.5, 14.5);
      ctx.lineTo(-13, 14.5 + jetLen);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Articulated Armored Legs & Combat Boots
    const leftSwing = p.grounded ? Math.sin(stride) * 8.5 : -facing * 4.5;
    const rightSwing = p.grounded ? -Math.sin(stride) * 8.5 : facing * 3.5;
    const drawLeg = (offsetX: number, swing: number, darken: boolean) => {
      ctx.save();
      ctx.translate(offsetX, 10);
      ctx.rotate(-swing * 0.06);
      ctx.fillStyle = darken ? '#181e24' : armorBase;
      ctx.strokeStyle = '#090c10';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-4, 0, 8, 10.5);
      ctx.strokeRect(-4, 0, 8, 10.5);
      // Knee guard plate
      ctx.fillStyle = darken ? '#2d3748' : '#475569';
      ctx.fillRect(-3.5, 3.5, 7, 3);
      // Heavy tactical boot
      ctx.fillStyle = '#0f1419';
      ctx.fillRect(-4.5, 8.5, 9.5, 5);
      ctx.strokeRect(-4.5, 8.5, 9.5, 5);
      ctx.restore();
    };
    drawLeg(-4 * facing, rightSwing, true);
    drawLeg(4 * facing, leftSwing, false);

    // Exosuit Tactical Vest & Shoulder Armor
    ctx.save();
    ctx.scale(facing, 1);
    ctx.fillStyle = armorDark;
    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, -11);
    ctx.lineTo(8, -11);
    ctx.lineTo(10, -5);
    ctx.lineTo(9, 11);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Composite chest rig in olive drab / gunmetal
    ctx.fillStyle = armorPlate;
    ctx.fillRect(-7, -9, 14, 14);
    // Team IFF armor stripe & shoulder pauldron
    ctx.fillStyle = teamColor;
    ctx.fillRect(-8, -9, 5, 11);
    ctx.fillRect(1, -7, 7, 4);
    // Tactical utility belt & amber buckle
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-10, 6.5, 19, 3.8);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(1, 7, 4, 2.8);
    ctx.restore();

    // Angular Ballistic Combat Helmet + Glowing NVG Visor Slit
    let localAim = p.aimAngle;
    if (facing === -1) {
      localAim = Math.atan2(Math.sin(p.aimAngle), -Math.cos(p.aimAngle));
    }
    const headTilt = Math.max(-0.34, Math.min(0.34, localAim * 0.45)) * facing;

    ctx.save();
    ctx.translate(0, -17);
    ctx.rotate(headTilt);
    ctx.scale(facing, 1);

    // Helmet chassis (angular composite shell)
    ctx.fillStyle = '#252e38';
    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, 5);
    ctx.lineTo(-11, -3);
    ctx.lineTo(-6, -10);
    ctx.lineTo(6, -10);
    ctx.lineTo(11, -4);
    ctx.lineTo(11, 2);
    ctx.lineTo(8, 6.5);
    ctx.lineTo(-6, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Team IFF helmet crest strip
    ctx.fillStyle = teamColor;
    ctx.fillRect(-5, -9.5, 9, 3);

    // Faceplate / Respirator Lower Guard
    ctx.fillStyle = '#11161d';
    ctx.fillRect(1, 0.5, 9.5, 5.5);

    // Visor housing & glowing tactical NVG slit
    ctx.fillStyle = '#090c10';
    ctx.fillRect(1.5, -4, 9.8, 4.5);
    ctx.fillStyle = teamAccent;
    ctx.fillRect(3.2, -2.6, 6.8, 2);
    ctx.restore();

    // Articulated Firing Arm & Detailed Weapon
    ctx.save();
    ctx.translate(0, -4);
    ctx.rotate(p.aimAngle);
    if (facing === -1) {
      ctx.scale(1, -1);
    }
    if (p.reloading) {
      ctx.rotate(Math.sin(p.reloadProgress * Math.PI) * -0.45);
    }
    ctx.translate(-recoil, 0);

    ctx.fillStyle = armorPlate;
    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-4, -3, 15, 6);
    ctx.strokeRect(-4, -3, 15, 6);
    this.drawWeaponModel(ctx, weaponId);
    ctx.restore();

    ctx.restore(); // end body lean

    // Hot-Potato Ordnance Countdown
    if (p.hasPotato && hotPotato) {
      const pulse = 1 + 0.14 * Math.sin(time * 16);
      ctx.save();
      ctx.translate(0, -68);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#c53030';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.ceil(hotPotato.fuseRemaining)}`, 0, 0.5);
      ctx.restore();
    }

    if (p.reloading) {
      ctx.fillStyle = 'rgba(13, 17, 23, 0.88)';
      ctx.fillRect(-18, -56, 36, 4);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-18, -56, 36 * p.reloadProgress, 4);
    }

    // Overhead Tactical Callsign & Armor Bar
    const barW = 42;
    const barH = 4;
    const barY = -41;
    const hpRatio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));

    ctx.fillStyle = isLocal ? '#fbbf24' : isRed ? '#fca5a5' : '#7dd3fc';
    ctx.font = '700 12px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(9, 12, 16, 0.92)';
    ctx.strokeText(p.nickname, 0, barY - 5);
    ctx.fillText(p.nickname, 0, barY - 5);

    ctx.fillStyle = 'rgba(13, 17, 23, 0.85)';
    ctx.fillRect(-barW / 2 - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle =
      hpRatio > 0.5 ? (isRed ? '#c53030' : '#2b6cb0') : hpRatio > 0.25 ? '#d97706' : '#ef4444';
    ctx.fillRect(-barW / 2, barY, barW * hpRatio, barH);

    if (isLocal) {
      const fuelRatio = Math.max(0, Math.min(1, p.fuel / Math.max(1, p.maxFuel)));
      ctx.fillStyle = 'rgba(13, 17, 23, 0.82)';
      ctx.fillRect(-barW / 2 - 1, barY + barH + 1.5, barW + 2, 3.2);
      ctx.fillStyle = fuelRatio < 0.22 ? '#ea580c' : '#22d3ee';
      ctx.fillRect(-barW / 2, barY + barH + 2, barW * fuelRatio, 2.2);
    }

    ctx.restore();
  }

  private drawWeaponModel(ctx: CanvasRenderingContext2D, weapon: WeaponId): void {
    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 1.5;
    switch (weapon) {
      case 'assault':
        // M4 Tactical carbine with holo optic, mag, and suppressor/brake
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(3, -3.5, 22, 5.5);
        ctx.strokeRect(3, -3.5, 22, 5.5);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(14, 2, 4.5, 7);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(25, -2.1, 7, 2.5);
        ctx.fillStyle = '#334155';
        ctx.fillRect(-1, -2.5, 5, 4.8);
        // Holo sight housing
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(10, -5.6, 5, 2);
        break;
      case 'sniper':
        // M24 Anti-Materiel heavy barrel + thermal scope + muzzle brake
        ctx.fillStyle = '#27303c';
        ctx.fillRect(-1, -3.2, 26, 5.2);
        ctx.strokeRect(-1, -3.2, 26, 5.2);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(25, -2.2, 16, 2.6);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(39, -3.4, 3.5, 5);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(7, -7.2, 14, 3.4);
        ctx.strokeRect(7, -7.2, 14, 3.4);
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(18, -6.6, 2.5, 2.2);
        break;
      case 'shotgun':
        // M870 Breacher tactical pump
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-1, -2.5, 8, 5.2);
        ctx.fillStyle = '#334155';
        ctx.fillRect(6, -3.8, 23, 4.2);
        ctx.strokeRect(6, -3.8, 23, 4.2);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(14, 0.6, 10, 3.4);
        break;
      case 'rocket':
        // AT-4 anti-armor launch tube
        ctx.fillStyle = '#3d4a3a';
        ctx.fillRect(-9, -5.4, 35, 10);
        ctx.strokeRect(-9, -5.4, 35, 10);
        ctx.fillStyle = '#161b22';
        ctx.fillRect(-12, -6.4, 4, 12);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(22, -5.4, 4, 10);
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.moveTo(26, -4.8);
        ctx.lineTo(33, -0.2);
        ctx.lineTo(26, 4.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case 'pulse':
        // Kinetic Repulsor emitter
        ctx.fillStyle = '#161b22';
        ctx.fillRect(2, -4.5, 22, 8);
        ctx.strokeRect(2, -4.5, 22, 8);
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(22, -6, 6, 11);
        ctx.strokeRect(22, -6, 6, 11);
        break;
      case 'tagger':
        ctx.fillStyle = '#27303c';
        ctx.fillRect(2, -3.5, 21, 6.2);
        ctx.strokeRect(2, -3.5, 21, 6.2);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(10, -7, 7, 3.5);
        ctx.strokeRect(10, -7, 7, 3.5);
        break;
    }
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, b: NetProjectileState): void {
    const spec = WEAPONS[b.weapon];
    const speed = Math.hypot(b.vx, b.vy) || 1;
    const dx = b.vx / speed;
    const dy = b.vy / speed;
    const angle = Math.atan2(dy, dx);

    ctx.save();
    if (b.weapon === 'rocket') {
      ctx.translate(b.x, b.y);
      ctx.rotate(angle);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rocketGlow = ctx.createRadialGradient(-10, 0, 1, -10, 0, 16);
      rocketGlow.addColorStop(0, 'rgba(254, 243, 199, 0.95)');
      rocketGlow.addColorStop(0.5, 'rgba(245, 158, 11, 0.55)');
      rocketGlow.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = rocketGlow;
      ctx.beginPath();
      ctx.arc(-10, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(-10, 0, 6.5, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#090c10';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-7, -3.2, 13, 6.4);
      ctx.strokeRect(-7, -3.2, 13, 6.4);
      ctx.fillStyle = b.team === 'red' ? '#c53030' : '#2b6cb0';
      ctx.beginPath();
      ctx.moveTo(6, -3.5);
      ctx.lineTo(13, 0);
      ctx.lineTo(6, 3.5);
      ctx.closePath();
      ctx.fill();
    } else if (b.weapon === 'pulse') {
      ctx.translate(b.x, b.y);
      ctx.rotate(angle);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, 9, -0.8, 0.8);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 8, -0.8, 0.8);
      ctx.stroke();
      ctx.strokeStyle = '#cffafe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-5, 0, 6, -0.7, 0.7);
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      const tailX = b.x - dx * spec.trailLength;
      const tailY = b.y - dy * spec.trailLength;
      const baseWidth = b.weapon === 'sniper' ? 3.6 : b.weapon === 'shotgun' ? 2.2 : 2.6;

      // Outer luminous tracer bloom
      const outerGrad = ctx.createLinearGradient(tailX, tailY, b.x, b.y);
      outerGrad.addColorStop(0, 'rgba(255,255,255,0)');
      outerGrad.addColorStop(0.65, `${spec.color}55`);
      outerGrad.addColorStop(1, spec.color);
      ctx.strokeStyle = outerGrad;
      ctx.lineWidth = baseWidth * 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Hot ballistic tracer core
      const grad = ctx.createLinearGradient(tailX, tailY, b.x, b.y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.55, spec.color);
      grad.addColorStop(1, '#ffffff');
      ctx.strokeStyle = grad;
      ctx.lineWidth = baseWidth;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGrenade(ctx: CanvasRenderingContext2D, g: NetGrenadeState): void {
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(g.x - g.vx * 0.02, g.y - g.vy * 0.02, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.rot);

    ctx.fillStyle = '#3d4a3a';
    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = g.team === 'red' ? '#c53030' : '#2b6cb0';
    ctx.fillRect(-6.5, -1.5, 13, 3);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-2.5, -9, 5, 3);

    const freq = g.fuseRemaining < 0.55 ? 24 : 10;
    if (Math.sin(g.fuseRemaining * freq * Math.PI) > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, -9, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.effects.particles.length; i++) {
      const pt = this.effects.particles[i];
      const t = 1 - pt.life / pt.maxLife;
      const size = pt.size + (pt.endSize - pt.size) * t;
      ctx.save();
      if (pt.glow) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.globalAlpha = pt.alpha * (1 - t);
      ctx.fillStyle = pt.color;
      if (pt.shape === 'casing') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.fillRect(-2.3, -1.1, 4.6, 2.2);
      } else if (pt.shape === 'shard') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.beginPath();
        ctx.moveTo(-size, -size * 0.45);
        ctx.lineTo(size, 0);
        ctx.lineTo(-size * 0.3, size * 0.7);
        ctx.closePath();
        ctx.fill();
      } else if (pt.shape === 'spark') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1, size * 0.7);
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - pt.vx * 0.028, pt.y - pt.vy * 0.028);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.5, size), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawMuzzleFlashes(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.effects.muzzleFlashes.length; i++) {
      const mf = this.effects.muzzleFlashes[i];
      const a = mf.life / mf.maxLife;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(mf.x, mf.y);
      ctx.rotate(mf.angle);
      ctx.globalAlpha = a;

      // Additive radial muzzle illumination
      const bloomR = mf.size * 1.45;
      const bloom = ctx.createRadialGradient(4, 0, 1, 4, 0, bloomR);
      bloom.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      bloom.addColorStop(0.4, `${mf.color}99`);
      bloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(4, 0, bloomR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = mf.color;
      ctx.beginPath();
      ctx.moveTo(0, -mf.size * 0.42);
      ctx.lineTo(mf.size * 1.25, 0);
      ctx.lineTo(0, mf.size * 0.42);
      ctx.lineTo(mf.size * 0.26, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(3, 0, mf.size * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.effects.shockwaves.length; i++) {
      const sw = this.effects.shockwaves[i];
      const a = sw.life / sw.maxLife;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth * a + 1.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Faint inner blast glow
      ctx.globalAlpha = a * 0.25;
      ctx.fillStyle = sw.color;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPickupPrompt(ctx: CanvasRenderingContext2D, x: number, y: number, text: string): void {
    ctx.save();
    ctx.font = '700 11px "JetBrains Mono", monospace';
    const w = ctx.measureText(text).width + 20;
    const h = 24;
    ctx.fillStyle = 'rgba(13, 17, 23, 0.92)';
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 1.4;
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    ctx.fillStyle = '#cffafe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.effects.floatingTexts.length; i++) {
      const ft = this.effects.floatingTexts[i];
      const a = Math.min(1, (ft.life / ft.maxLife) * 1.45);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `700 ${Math.round(15 * ft.scale)}px "Chakra Petch", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(9, 12, 16, 0.94)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  public renderUavRadar(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: RenderContextState
  ): void {
    if (width <= 0 || height <= 0) return;

    const cx = width * 0.5;
    const cy = height * 0.5;
    const radius = Math.max(20, Math.min(cx, cy) - 2);

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    // Clip to circular tactical radar scope
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Radial dark sonar backdrop
    const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    bgGrad.addColorStop(0, '#0c1622');
    bgGrad.addColorStop(0.7, '#08101a');
    bgGrad.addColorStop(1, '#05080e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Concentric range rings & crosshair axes
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.14)';
    ctx.lineWidth = 1;
    for (const frac of [0.33, 0.66, 0.94]) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    // Fit entire 5000+ px arena cleanly inside the circular scope with zero corner clipping
    const fitBox = radius * 1.72;
    const fitScale = Math.min(fitBox / state.map.width, fitBox / state.map.height);
    const mapW = state.map.width * fitScale;
    const mapH = state.map.height * fitScale;
    const x0 = cx - mapW * 0.5;
    const y0 = cy - mapH * 0.5;

    // Arena boundary frame
    ctx.fillStyle = 'rgba(13, 21, 33, 0.55)';
    ctx.fillRect(x0, y0, mapW, mapH);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, y0, mapW, mapH);

    // Terrain silhouettes + crisp outlines
    for (let i = 0; i < state.map.solids.length; i++) {
      const s = state.map.solids[i];
      if (s.kind === 'ceiling') continue;
      const sx = x0 + s.x * fitScale;
      const sy = y0 + s.y * fitScale;
      const sw = Math.max(1.4, s.w * fitScale);
      const sh = Math.max(1.3, s.h * fitScale);
      ctx.fillStyle =
        s.kind === 'base-red'
          ? 'rgba(197, 48, 48, 0.34)'
          : s.kind === 'base-blue'
          ? 'rgba(43, 108, 176, 0.34)'
          : 'rgba(148, 163, 184, 0.32)';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.48)';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(sx, sy, sw, sh);
    }

    for (let i = 0; i < state.map.ramps.length; i++) {
      const r = state.map.ramps[i];
      ctx.beginPath();
      if (r.dir === 'up-right') {
        ctx.moveTo(x0 + r.x * fitScale, y0 + (r.y + r.h) * fitScale);
        ctx.lineTo(x0 + (r.x + r.w) * fitScale, y0 + r.y * fitScale);
        ctx.lineTo(x0 + (r.x + r.w) * fitScale, y0 + (r.y + r.h) * fitScale);
      } else {
        ctx.moveTo(x0 + r.x * fitScale, y0 + r.y * fitScale);
        ctx.lineTo(x0 + (r.x + r.w) * fitScale, y0 + (r.y + r.h) * fitScale);
        ctx.lineTo(x0 + r.x * fitScale, y0 + (r.y + r.h) * fitScale);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.36)';
      ctx.fill();
    }

    // Hazards
    for (let i = 0; i < state.map.hazards.length; i++) {
      const hz = state.map.hazards[i];
      ctx.fillStyle = hz.kind === 'void' ? 'rgba(100, 116, 139, 0.25)' : 'rgba(234, 88, 12, 0.42)';
      ctx.fillRect(
        x0 + hz.x * fitScale,
        y0 + hz.y * fitScale,
        Math.max(2, hz.w * fitScale),
        Math.max(1.5, hz.h * fitScale)
      );
    }

    // KOTH capture zone ring
    if (state.mode === 'koth' && state.koth) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(
        x0 + state.koth.x * fitScale,
        y0 + state.koth.y * fitScale,
        Math.max(4, state.koth.r * fitScale),
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    const local = state.players.find((p) => p.id === state.localPlayerId);
    const localWorldX = local ? local.x : state.cameraX;
    const localWorldY = local ? local.y : state.cameraY;
    const originX = x0 + localWorldX * fitScale;
    const originY = y0 + localWorldY * fitScale;

    // Camera viewport rectangle
    if (state.viewW && state.viewH) {
      const worldScale = this.getViewScale(state.viewW, state.viewH, state.cameraZoom ?? 1.0);
      const vw = (state.viewW / worldScale) * fitScale;
      const vh = (state.viewH / worldScale) * fitScale;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.32)';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(
        x0 + state.cameraX * fitScale - vw * 0.5,
        y0 + state.cameraY * fitScale - vh * 0.5,
        vw,
        vh
      );
    }

    // Rotating radar sweep cone centered on the circular scope
    const sweepAngle = (state.time * 2.5) % (Math.PI * 2);
    const coneSteps = 6;
    const coneWidth = 0.72;
    for (let s = 0; s < coneSteps; s++) {
      const a0 = sweepAngle - (s / coneSteps) * coneWidth;
      const a1 = sweepAngle - ((s + 1) / coneSteps) * coneWidth;
      const alpha = (1 - s / coneSteps) * 0.16;
      ctx.fillStyle = `rgba(34, 211, 238, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, a1, a0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweepAngle) * radius, cy + Math.sin(sweepAngle) * radius);
    ctx.stroke();

    const getSweepLag = (rx: number, ry: number): number => {
      const bearing = Math.atan2(ry - cy, rx - cx);
      const raw = (sweepAngle - bearing) % (Math.PI * 2);
      return raw < 0 ? raw + Math.PI * 2 : raw;
    };

    // Real-time gunfire & explosion acoustic pings
    for (let i = 0; i < this.effects.radarPings.length; i++) {
      const rp = this.effects.radarPings[i];
      const progress = 1 - rp.life / rp.maxLife;
      const rx = x0 + rp.x * fitScale;
      const ry = y0 + rp.y * fitScale;
      const pingR = 2 + progress * rp.maxRadius;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - progress) * 0.92);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = rp.kind === 'explosion' ? 1.8 : 1.3;
      ctx.beginPath();
      ctx.arc(rx, ry, pingR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Crate icons across entire arena
    for (let i = 0; i < state.pickups.length; i++) {
      const pk = state.pickups[i];
      const px = x0 + pk.x * fitScale;
      const py = y0 + (pk.y - 12) * fitScale;
      const accent = this.getPickupAccent(pk.type);

      if (pk.active) {
        ctx.fillStyle = accent;
        if (pk.type === 'medkit') {
          ctx.fillRect(px - 2.4, py - 0.85, 4.8, 1.7);
          ctx.fillRect(px - 0.85, py - 2.4, 1.7, 4.8);
        } else {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-1.9, -1.9, 3.8, 3.8);
          ctx.restore();
        }
      } else {
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.42)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(px - 1.4, py - 1.4, 2.8, 2.8);
      }
    }

    // Teammate green/blue dots & nearby firing enemy blips
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      if (!p.alive || p.id === state.localPlayerId) continue;
      const px = x0 + p.x * fitScale;
      const py = y0 + p.y * fitScale;
      const isHostile = local ? p.team !== local.team : p.team === 'blue';

      if (isHostile || p.hasPotato) {
        const distToLocal = Math.hypot(p.x - localWorldX, p.y - localWorldY);
        const firingTimer = this.effects.firingMap.get(p.id) ?? 0;
        const lag = getSweepLag(px, py);
        const sweptRecently = lag < 1.7;
        const nearby = distToLocal <= 2200;

        if (firingTimer > 0 || nearby || sweptRecently || p.hasPotato) {
          const alpha = firingTimer > 0 || p.hasPotato || nearby ? 0.96 : Math.max(0.28, 1 - lag / 1.7);
          ctx.save();
          ctx.globalAlpha = alpha;

          if (firingTimer > 0 || p.hasPotato) {
            const pulse = (state.time * 2.8) % 1;
            ctx.strokeStyle = p.hasPotato ? '#fbbf24' : '#ef4444';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(px, py, 3 + pulse * 7.5, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.translate(px, py);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = p.hasPotato ? '#f59e0b' : '#ef4444';
          ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
          ctx.strokeStyle = '#fecaca';
          ctx.lineWidth = 0.7;
          ctx.strokeRect(-2.4, -2.4, 4.8, 4.8);
          ctx.restore();
        }
      } else {
        // Teammate bright green/blue dot
        ctx.fillStyle = p.team === 'blue' ? '#38bdf8' : '#22c55e';
        ctx.beginPath();
        ctx.arc(px, py, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#dcfce7';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    }

    // Local operator directional chevron
    if (local && local.alive) {
      ctx.save();
      ctx.translate(originX, originY);
      ctx.rotate(local.aimAngle);
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#070b11';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(4.8, 0);
      ctx.lineTo(-3.2, -3);
      ctx.lineTo(-1.4, 0);
      ctx.lineTo(-3.2, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Crisp outer degree ring border
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawDamageIndicators(ctx: CanvasRenderingContext2D, viewW: number, viewH: number): void {
    const cx = viewW * 0.5;
    const cy = viewH * 0.5;
    const radius = Math.max(76, Math.min(viewW, viewH) * 0.22);

    for (let i = 0; i < this.effects.damageIndicators.length; i++) {
      const ind = this.effects.damageIndicators[i];
      const alpha = Math.max(0, Math.min(1, ind.life / ind.maxLife)) * ind.intensity;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ind.angle);
      ctx.globalAlpha = alpha;

      // Outer crimson glow arc
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.42)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, radius, -0.34, 0.34);
      ctx.stroke();

      // Sharp directional red indicator arc
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, radius, -0.32, 0.32);
      ctx.stroke();

      // Outward chevron pointing directly toward incoming fire source
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath();
      ctx.moveTo(radius + 13, 0);
      ctx.lineTo(radius + 3, -7);
      ctx.lineTo(radius + 5, 0);
      ctx.lineTo(radius + 3, 7);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  private drawHitMarker(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const isKill = this.effects.hitmarkerKill;
    const frac = Math.max(0, Math.min(1, this.effects.hitmarkerTimer / Math.max(0.01, this.effects.hitmarkerMax)));
    const pop = 1 + frac * (isKill ? 0.35 : 0.2);
    const inner = (isKill ? 5.5 : 4.2) * pop;
    const outer = (isKill ? 14 : 10.5) * pop;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = Math.min(1, frac * 1.65);

    const drawX = () => {
      ctx.beginPath();
      ctx.moveTo(-outer, -outer);
      ctx.lineTo(-inner, -inner);
      ctx.moveTo(outer, -outer);
      ctx.lineTo(inner, -inner);
      ctx.moveTo(-outer, outer);
      ctx.lineTo(-inner, inner);
      ctx.moveTo(outer, outer);
      ctx.lineTo(inner, inner);
      ctx.stroke();
    };

    // Dark outline for instant readability over bright muzzle flashes
    ctx.strokeStyle = 'rgba(9, 12, 16, 0.85)';
    ctx.lineWidth = isKill ? 5 : 4;
    ctx.lineCap = 'round';
    drawX();

    // Crisp white X on hit, bold red X on elimination
    ctx.strokeStyle = isKill ? '#ef4444' : '#ffffff';
    ctx.lineWidth = isKill ? 2.8 : 2.2;
    drawX();

    if (isKill) {
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 1.1;
      drawX();
    }

    ctx.restore();
  }

  private drawCrosshair(ctx: CanvasRenderingContext2D, x: number, y: number, reloadProgress: number): void {
    ctx.save();
    ctx.translate(x, y);

    const gap = reloadProgress > 0 ? 11 : 6;
    const len = 8;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.92)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-gap - len, 0);
    ctx.lineTo(-gap, 0);
    ctx.moveTo(gap, 0);
    ctx.lineTo(gap + len, 0);
    ctx.moveTo(0, -gap - len);
    ctx.lineTo(0, -gap);
    ctx.moveTo(0, gap);
    ctx.lineTo(0, gap + len);
    ctx.stroke();

    // Fine reticle corner brackets
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.lineWidth = 1;
    const b = 12;
    ctx.beginPath();
    ctx.moveTo(-b, -b + 4);
    ctx.lineTo(-b, -b);
    ctx.lineTo(-b + 4, -b);
    ctx.moveTo(b - 4, -b);
    ctx.lineTo(b, -b);
    ctx.lineTo(b, -b + 4);
    ctx.moveTo(-b, b - 4);
    ctx.lineTo(-b, b);
    ctx.lineTo(-b + 4, b);
    ctx.moveTo(b - 4, b);
    ctx.lineTo(b, b);
    ctx.lineTo(b, b - 4);
    ctx.stroke();

    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();

    if (reloadProgress > 0) {
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 16, -Math.PI / 2, -Math.PI / 2 + reloadProgress * Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    if (this.effects.hitmarkerTimer > 0) {
      this.drawHitMarker(ctx, x, y);
    }
  }
}

export function findNearbyWeaponPickup(
  player: NetPlayerState | undefined,
  pickups: NetPickupState[]
): NetPickupState | null {
  if (!player || !player.alive) return null;
  let nearest: NetPickupState | null = null;
  let bestDist = PICKUP_INTERACT_RADIUS;
  for (const pk of pickups) {
    if (!pk.active || pk.type === 'medkit') continue;
    const d = Math.hypot(player.x - pk.x, player.y - (pk.y - 20));
    if (d <= bestDist) {
      bestDist = d;
      nearest = pk;
    }
  }
  return nearest;
}
