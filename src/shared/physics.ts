import {
  AIR_ACCEL,
  AIR_DRAG,
  AIR_MAX_SPEED,
  DEFAULT_SETTINGS,
  FUEL_DRAIN_PER_SEC,
  FUEL_REGEN_AIR,
  FUEL_REGEN_DELAY,
  FUEL_REGEN_GROUND,
  GRAVITY,
  GRENADE_RADIUS,
  GROUND_ACCEL,
  GROUND_FRICTION,
  JETPACK_ACCEL,
  MAX_FALL_SPEED,
  MAX_RISE_SPEED,
  PLAYER_HALF_H,
  PLAYER_HALF_W,
  PLAYER_MAX_FUEL,
  RUN_SPEED,
} from './constants.ts';
import type { ArenaMap, MatchSettings, Ramp, SolidRect } from './types.ts';

export interface MovablePlayer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuel: number;
  fuelRegenDelay: number;
  grounded: boolean;
  thrusting: boolean;
  dropThroughTimer?: number;
}

export function getRampSurfaceY(ramp: Ramp, px: number): number {
  const clamped = Math.max(ramp.x, Math.min(ramp.x + ramp.w, px));
  const t = (clamped - ramp.x) / ramp.w;
  if (ramp.dir === 'up-right') {
    return ramp.y + ramp.h - t * ramp.h;
  }
  return ramp.y + t * ramp.h;
}

export function isSolidBlocking(s: SolidRect): boolean {
  return s.kind !== 'oneway';
}

export function isPointInSolid(x: number, y: number, solids: SolidRect[], includeOneway = false): boolean {
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!includeOneway && s.kind === 'oneway') continue;
    if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) {
      return true;
    }
  }
  return false;
}

export function isPointInRamp(x: number, y: number, ramps: Ramp[]): boolean {
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      if (y >= getRampSurfaceY(r, x)) {
        return true;
      }
    }
  }
  return false;
}

export function isPointBlocked(x: number, y: number, map: ArenaMap): boolean {
  return isPointInSolid(x, y, map.solids, false) || isPointInRamp(x, y, map.ramps);
}

export function segmentHitsMap(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  map: ArenaMap
): { x: number; y: number } | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 8));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + dx * t;
    const py = y0 + dy * t;
    if (isPointBlocked(px, py, map)) {
      const prevT = (i - 1) / steps;
      return {
        x: x0 + dx * prevT,
        y: y0 + dy * prevT,
      };
    }
  }
  return null;
}

export function segmentHitsPlayer(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  px: number,
  py: number,
  pad = 2
): { hit: boolean; t: number; x: number; y: number } {
  const minX = px - PLAYER_HALF_W - pad;
  const maxX = px + PLAYER_HALF_W + pad;
  const minY = py - PLAYER_HALF_H - pad;
  const maxY = py + PLAYER_HALF_H + pad;

  const dx = x1 - x0;
  const dy = y1 - y0;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (x0 < minX || x0 > maxX) return { hit: false, t: 1, x: x1, y: y1 };
  } else {
    let t1 = (minX - x0) / dx;
    let t2 = (maxX - x0) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return { hit: false, t: 1, x: x1, y: y1 };
  }

  if (Math.abs(dy) < 1e-8) {
    if (y0 < minY || y0 > maxY) return { hit: false, t: 1, x: x1, y: y1 };
  } else {
    let t1 = (minY - y0) / dy;
    let t2 = (maxY - y0) / dy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return { hit: false, t: 1, x: x1, y: y1 };
  }

  return {
    hit: true,
    t: tMin,
    x: x0 + dx * tMin,
    y: y0 + dy * tMin,
  };
}

export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function getEffectiveMaxFuel(settings: MatchSettings): number {
  return PLAYER_MAX_FUEL * Math.max(0.5, Math.min(2.0, settings.fuelCapacityScale));
}

export function stepPlayerPhysics(
  p: MovablePlayer,
  moveXRaw: number,
  wantsThrust: boolean,
  dt: number,
  map: ArenaMap,
  settings: MatchSettings = DEFAULT_SETTINGS,
  dropDown = false,
  speedBoost = 1.0
): void {
  const moveX = Math.max(-1, Math.min(1, Number.isFinite(moveXRaw) ? moveXRaw : 0));
  const wasGrounded = p.grounded;
  const prevBottom = p.y + PLAYER_HALF_H;

  const gravScale = Math.max(0.2, Math.min(2.0, settings.gravityScale));
  const moveScale = Math.max(0.5, Math.min(2.0, settings.moveSpeedScale)) * speedBoost;
  const maxFuel = getEffectiveMaxFuel(settings);
  const rechargeScale = Math.max(0.5, Math.min(3.0, settings.fuelRechargeScale));
  const inZeroGDrift = map.theme === 'orbital' && p.y < map.height * 0.36;
  const effGravScale = inZeroGDrift ? gravScale * 0.24 : gravScale;
  const effAirDrag = inZeroGDrift ? AIR_DRAG * 0.35 : AIR_DRAG;

  if (dropDown) {
    p.dropThroughTimer = 0.24;
  } else if ((p.dropThroughTimer ?? 0) > 0) {
    p.dropThroughTimer = Math.max(0, (p.dropThroughTimer ?? 0) - dt);
  }

  const canThrust = wantsThrust && (settings.infiniteFuel || p.fuel > 0.5);
  p.thrusting = canThrust;

  // Jetpack vertical thrust scaled smoothly relative to gravity so low-gravity stays controllable
  const thrustAccel = JETPACK_ACCEL * (0.55 + 0.45 * gravScale);

  if (canThrust) {
    p.vy -= thrustAccel * dt;
    if (!settings.infiniteFuel) {
      p.fuel = Math.max(0, p.fuel - FUEL_DRAIN_PER_SEC * dt);
      p.fuelRegenDelay = FUEL_REGEN_DELAY;
    } else {
      p.fuel = maxFuel;
    }
    p.grounded = false;
  } else {
    if (settings.infiniteFuel) {
      p.fuel = maxFuel;
    } else if (p.fuelRegenDelay > 0) {
      p.fuelRegenDelay = Math.max(0, p.fuelRegenDelay - dt);
    } else if (p.fuel < maxFuel) {
      const rate = (wasGrounded ? FUEL_REGEN_GROUND : FUEL_REGEN_AIR) * rechargeScale;
      p.fuel = Math.min(maxFuel, p.fuel + rate * dt);
    }
  }

  const runTargetSpeed = RUN_SPEED * moveScale;
  const airMaxSpeed = AIR_MAX_SPEED * moveScale * (inZeroGDrift ? 1.12 : 1.0);

  if (wasGrounded && !canThrust) {
    const targetVx = moveX * runTargetSpeed;
    const accel = (Math.abs(moveX) > 0.05 ? GROUND_ACCEL : GROUND_FRICTION) * Math.max(0.8, moveScale);
    const diff = targetVx - p.vx;
    const maxStep = accel * dt;
    if (Math.abs(diff) <= maxStep) {
      p.vx = targetVx;
    } else {
      p.vx += Math.sign(diff) * maxStep;
    }
  } else {
    if (Math.abs(moveX) > 0.05) {
      p.vx += moveX * AIR_ACCEL * moveScale * dt;
      if (Math.abs(p.vx) > airMaxSpeed) {
        p.vx += (Math.sign(p.vx) * airMaxSpeed - p.vx) * Math.min(1, dt * 6);
      }
    } else {
      p.vx *= Math.max(0, 1 - effAirDrag * dt);
    }
  }

  p.vy += GRAVITY * effGravScale * dt;
  const maxFall = MAX_FALL_SPEED * (0.65 + 0.35 * effGravScale);
  const maxRise = MAX_RISE_SPEED * (0.75 + 0.25 * moveScale);
  if (p.vy > maxFall) p.vy = maxFall;
  if (p.vy < -maxRise) p.vy = -maxRise;

  // Move X & resolve solid rect collisions (skip one-way platforms)
  p.x += p.vx * dt;
  for (let i = 0; i < map.solids.length; i++) {
    const s = map.solids[i];
    if (s.kind === 'oneway') continue;
    if (
      p.x + PLAYER_HALF_W > s.x &&
      p.x - PLAYER_HALF_W < s.x + s.w &&
      p.y + PLAYER_HALF_H > s.y + 4 &&
      p.y - PLAYER_HALF_H < s.y + s.h - 2
    ) {
      const overlapTop = p.y + PLAYER_HALF_H - s.y;
      if (overlapTop > 0 && overlapTop <= 14 && p.vy >= -40) {
        p.y = s.y - PLAYER_HALF_H;
        p.vy = 0;
        p.grounded = true;
        continue;
      }
      if (p.vx > 0) {
        p.x = s.x - PLAYER_HALF_W;
        p.vx = 0;
      } else if (p.vx < 0) {
        p.x = s.x + s.w + PLAYER_HALF_W;
        p.vx = 0;
      }
    }
  }

  // Move Y & resolve solid + one-way collisions
  p.grounded = false;
  p.y += p.vy * dt;
  for (let i = 0; i < map.solids.length; i++) {
    const s = map.solids[i];
    if (s.kind === 'oneway') {
      if ((p.dropThroughTimer ?? 0) > 0 || p.vy < 0) continue;
      if (
        p.x + PLAYER_HALF_W > s.x + 2 &&
        p.x - PLAYER_HALF_W < s.x + s.w - 2 &&
        prevBottom <= s.y + 10 &&
        p.y + PLAYER_HALF_H >= s.y
      ) {
        p.y = s.y - PLAYER_HALF_H;
        p.vy = 0;
        p.grounded = true;
      }
      continue;
    }

    if (
      p.x + PLAYER_HALF_W > s.x + 2 &&
      p.x - PLAYER_HALF_W < s.x + s.w - 2 &&
      p.y + PLAYER_HALF_H > s.y &&
      p.y - PLAYER_HALF_H < s.y + s.h
    ) {
      if (p.vy >= 0) {
        p.y = s.y - PLAYER_HALF_H;
        p.vy = 0;
        p.grounded = true;
      } else if (p.vy < 0) {
        p.y = s.y + s.h + PLAYER_HALF_H;
        p.vy = 0;
      }
    }
  }

  // Resolve sloped ramps
  for (let i = 0; i < map.ramps.length; i++) {
    const r = map.ramps[i];
    if (p.x + PLAYER_HALF_W <= r.x || p.x - PLAYER_HALF_W >= r.x + r.w) {
      continue;
    }
    const sampleX = r.dir === 'up-right' ? p.x + PLAYER_HALF_W * 0.65 : p.x - PLAYER_HALF_W * 0.65;
    const surfaceY = getRampSurfaceY(r, sampleX);
    const bottom = p.y + PLAYER_HALF_H;
    const snapDownMargin = wasGrounded && !canThrust ? 16 : 2;

    if (
      prevBottom <= r.y + r.h + 10 &&
      bottom >= surfaceY - snapDownMargin &&
      bottom <= r.y + r.h + 22 &&
      p.vy >= -80
    ) {
      p.y = surfaceY - PLAYER_HALF_H;
      p.vy = 0;
      p.grounded = true;
    }
  }

  p.x = Math.max(48 + PLAYER_HALF_W, Math.min(map.width - 48 - PLAYER_HALF_W, p.x));
  p.y = Math.max(36 + PLAYER_HALF_H, Math.min(map.height - 24 - PLAYER_HALF_H, p.y));
}

export function stepGrenadePhysics(
  g: { x: number; y: number; vx: number; vy: number; rot: number },
  dt: number,
  map: ArenaMap,
  gravityScale = 1.0
): boolean {
  let bounced = false;
  const restitution = 0.52;
  const friction = 0.82;

  const effGrav = map.theme === 'orbital' && g.y < map.height * 0.36 ? gravityScale * 0.28 : gravityScale;
  g.vy += GRAVITY * 0.92 * effGrav * dt;
  g.x += g.vx * dt;
  g.y += g.vy * dt;
  g.rot += g.vx * dt * 0.04;

  for (let i = 0; i < map.solids.length; i++) {
    const s = map.solids[i];
    if (s.kind === 'oneway' && g.vy < 0) continue;
    const nearestX = Math.max(s.x, Math.min(g.x, s.x + s.w));
    const nearestY = Math.max(s.y, Math.min(g.y, s.y + s.h));
    const dx = g.x - nearestX;
    const dy = g.y - nearestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < GRENADE_RADIUS * GRENADE_RADIUS) {
      if (s.kind === 'oneway' && g.y - dy > s.y + 8) continue;
      const dist = Math.sqrt(distSq);
      let nx = 0;
      let ny = -1;
      let overlap = GRENADE_RADIUS - dist;

      if (dist > 0.0001) {
        nx = dx / dist;
        ny = dy / dist;
      } else {
        const leftPen = Math.abs(g.x - s.x);
        const rightPen = Math.abs(s.x + s.w - g.x);
        const topPen = Math.abs(g.y - s.y);
        const bottomPen = Math.abs(s.y + s.h - g.y);
        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
        if (minPen === topPen) {
          nx = 0;
          ny = -1;
        } else if (minPen === bottomPen) {
          nx = 0;
          ny = 1;
        } else if (minPen === leftPen) {
          nx = -1;
          ny = 0;
        } else {
          nx = 1;
          ny = 0;
        }
        overlap = minPen + GRENADE_RADIUS;
      }

      g.x += nx * overlap;
      g.y += ny * overlap;

      const vn = g.vx * nx + g.vy * ny;
      if (vn < 0) {
        if (Math.abs(vn) > 120) bounced = true;
        g.vx -= (1 + restitution) * vn * nx;
        g.vy -= (1 + restitution) * vn * ny;
        if (ny < -0.5) {
          g.vx *= friction;
        }
      }
    }
  }

  for (let i = 0; i < map.ramps.length; i++) {
    const r = map.ramps[i];
    if (
      g.x + GRENADE_RADIUS > r.x &&
      g.x - GRENADE_RADIUS < r.x + r.w &&
      g.y + GRENADE_RADIUS > r.y &&
      g.y - GRENADE_RADIUS < r.y + r.h
    ) {
      const surfaceY = getRampSurfaceY(r, g.x);
      if (g.y + GRENADE_RADIUS > surfaceY) {
        const len = Math.hypot(r.w, r.h);
        const nx = (r.dir === 'up-right' ? -r.h : r.h) / len;
        const ny = -r.w / len;
        g.y = surfaceY - GRENADE_RADIUS;
        const vn = g.vx * nx + g.vy * ny;
        if (vn < 0) {
          if (Math.abs(vn) > 120) bounced = true;
          g.vx -= (1 + restitution) * vn * nx;
          g.vy -= (1 + restitution) * vn * ny;
          g.vx *= 0.9;
        }
      }
    }
  }

  return bounced;
}
