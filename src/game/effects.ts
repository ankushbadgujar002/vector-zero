import { WEAPONS } from '../shared/constants.ts';
import type { ArenaMap, GameEvent, NetPlayerState, NetProjectileState } from '../shared/types.ts';
import { soundEngine } from './audio.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  gravity: number;
  shape: 'circle' | 'spark' | 'casing' | 'ember' | 'shard';
  rot: number;
  vRot: number;
  bouncesLeft?: number;
  glow?: boolean;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface MuzzleFlash {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface RadarPing {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
  maxRadius: number;
  kind: 'hostile' | 'crate' | 'explosion';
}

export interface DamageIndicator {
  angle: number;
  life: number;
  maxLife: number;
  intensity: number;
}

export class EffectsManager {
  public particles: Particle[] = [];
  public shockwaves: Shockwave[] = [];
  public floatingTexts: FloatingText[] = [];
  public muzzleFlashes: MuzzleFlash[] = [];
  public radarPings: RadarPing[] = [];
  public damageIndicators: DamageIndicator[] = [];
  public recoilMap = new Map<string, number>();
  public strideMap = new Map<string, number>();
  public firingMap = new Map<string, number>();

  public shakeMag = 0;
  public shakeDirX = 0;
  public shakeDirY = 0;
  public hitStopTimer = 0;
  public hitmarkerTimer = 0;
  public hitmarkerMax = 0.16;
  public hitmarkerCrit = false;
  public hitmarkerKill = false;
  public damageVignette = 0;

  public reset(): void {
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.muzzleFlashes = [];
    this.radarPings = [];
    this.damageIndicators = [];
    this.recoilMap.clear();
    this.strideMap.clear();
    this.firingMap.clear();
    this.shakeMag = 0;
    this.shakeDirX = 0;
    this.shakeDirY = 0;
    this.hitStopTimer = 0;
    this.hitmarkerTimer = 0;
    this.hitmarkerMax = 0.16;
    this.hitmarkerKill = false;
    this.damageVignette = 0;
  }

  private addDirectionalShake(mag: number, dirX = 0, dirY = 0): void {
    if (mag <= 0.05) return;
    if (mag >= this.shakeMag) {
      this.shakeMag = mag;
      this.shakeDirX = dirX;
      this.shakeDirY = dirY;
    } else {
      this.shakeMag = Math.min(26, this.shakeMag + mag * 0.35);
    }
  }

  public handleEvent(
    ev: GameEvent,
    localPlayerId: string,
    camX: number,
    camY: number,
    localX?: number,
    localY?: number
  ): void {
    const distFromCam = (x: number, y: number) => Math.hypot(x - camX, y - camY);

    switch (ev.type) {
      case 'shot': {
        const spec = WEAPONS[ev.weapon];
        this.recoilMap.set(ev.playerId, spec.recoil);
        this.muzzleFlashes.push({
          x: ev.x,
          y: ev.y,
          angle: ev.angle,
          life: 0.055,
          maxLife: 0.055,
          size:
            ev.weapon === 'sniper'
              ? 26
              : ev.weapon === 'shotgun'
              ? 23
              : ev.weapon === 'rocket'
              ? 28
              : 15,
          color: spec.color,
        });

        // Eject spinning brass/polymer shell casings that bounce off steel decking
        if (ev.weapon !== 'rocket' && ev.weapon !== 'pulse' && ev.weapon !== 'tagger') {
          const facing = Math.cos(ev.angle) >= 0 ? 1 : -1;
          const count = ev.weapon === 'shotgun' ? 2 : 1;
          for (let c = 0; c < count; c++) {
            this.particles.push({
              x: ev.x - Math.cos(ev.angle) * 14,
              y: ev.y - Math.sin(ev.angle) * 14,
              vx: -facing * (75 + Math.random() * 90),
              vy: -140 - Math.random() * 90,
              size: ev.weapon === 'shotgun' ? 4.4 : 3.6,
              endSize: ev.weapon === 'shotgun' ? 4.4 : 3.6,
              life: 1.2,
              maxLife: 1.2,
              color: ev.weapon === 'shotgun' ? '#b91c1c' : '#d97706',
              alpha: 0.96,
              gravity: 780,
              shape: 'casing',
              rot: Math.random() * Math.PI,
              vRot: (Math.random() - 0.5) * 28,
              bouncesLeft: 3,
            });
          }
        }

        if (ev.playerId === localPlayerId) {
          const caliberShake =
            ev.weapon === 'rocket'
              ? 8.5
              : ev.weapon === 'sniper'
              ? 7.5
              : ev.weapon === 'shotgun'
              ? 6.2
              : ev.weapon === 'pulse'
              ? 4
              : 1.8;
          this.addDirectionalShake(caliberShake, -Math.cos(ev.angle), -Math.sin(ev.angle));
        } else {
          this.firingMap.set(ev.playerId, 2.4);
          this.radarPings.push({
            x: ev.x,
            y: ev.y,
            color: '#ef4444',
            life: 1.45,
            maxLife: 1.45,
            maxRadius: 18,
            kind: 'hostile',
          });
        }
        break;
      }

      case 'bulletImpact': {
        const count = ev.weapon === 'sniper' ? 11 : 6;
        for (let i = 0; i < count; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 85 + Math.random() * 230;
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 35,
            size: 3,
            endSize: 0.4,
            life: 0.2 + Math.random() * 0.14,
            maxLife: 0.34,
            color:
              ev.weapon === 'pulse'
                ? '#22d3ee'
                : ev.weapon === 'tagger'
                ? '#fb923c'
                : i % 2 === 0
                ? '#fbbf24'
                : '#cbd5e1',
            alpha: 0.96,
            gravity: 520,
            shape: 'spark',
            rot: ang,
            vRot: 0,
            glow: true,
          });
        }
        break;
      }

      case 'hit': {
        const color =
          ev.weapon === 'pulse'
            ? '#22d3ee'
            : ev.weapon === 'tagger'
            ? '#fb923c'
            : ev.critical
            ? '#f59e0b'
            : '#c53030';
        for (let i = 0; i < 7; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 80 + Math.random() * 185;
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 30,
            size: 3.2,
            endSize: 0.6,
            life: 0.22 + Math.random() * 0.14,
            maxLife: 0.36,
            color,
            alpha: 0.95,
            gravity: 460,
            shape: i % 2 === 0 ? 'spark' : 'shard',
            rot: ang,
            vRot: (Math.random() - 0.5) * 18,
          });
        }
        if (ev.amount > 0) {
          this.floatingTexts.push({
            x: ev.x + (Math.random() - 0.5) * 18,
            y: ev.y - 16,
            vy: -76,
            text: `-${ev.amount}`,
            color: ev.critical ? '#fbbf24' : '#e2e8f0',
            life: 0.7,
            maxLife: 0.7,
            scale: ev.critical ? 1.28 : 1,
          });
        }
        if (ev.attackerId === localPlayerId && ev.targetId !== localPlayerId) {
          if (!this.hitmarkerKill || this.hitmarkerTimer <= 0.04) {
            this.hitmarkerTimer = 0.16;
            this.hitmarkerMax = 0.16;
            this.hitmarkerKill = false;
          }
          this.hitmarkerCrit = ev.critical;
        }
        if (ev.targetId === localPlayerId && ev.amount > 0) {
          this.damageVignette = Math.min(0.72, this.damageVignette + 0.36);
          const originX = localX ?? camX;
          const originY = localY ?? camY;
          const srcX = ev.sourceX ?? ev.x;
          const srcY = ev.sourceY ?? ev.y;
          const dx = srcX - originX;
          const dy = srcY - originY;
          const dist = Math.hypot(dx, dy);
          if (dist > 4) {
            this.damageIndicators.push({
              angle: Math.atan2(dy, dx),
              life: 0.9,
              maxLife: 0.9,
              intensity: Math.min(1, 0.5 + ev.amount / 65),
            });
            if (this.damageIndicators.length > 6) {
              this.damageIndicators.shift();
            }
            this.addDirectionalShake(5.5, -dx / dist, -dy / dist);
          } else {
            this.addDirectionalShake(5.5, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2);
          }
        }
        break;
      }

      case 'explosion': {
        const dx = ev.x - camX;
        const dy = ev.y - camY;
        const d = Math.hypot(dx, dy) || 1;
        const proximity = Math.max(0, 1 - d / 1200);
        this.addDirectionalShake(20 * proximity, -dx / d, -dy / d);

        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          radius: 14,
          maxRadius: ev.radius,
          life: 0.34,
          maxLife: 0.34,
          color: ev.source === 'potato' ? '#dc2626' : '#f59e0b',
          lineWidth: 5,
        });

        this.radarPings.push({
          x: ev.x,
          y: ev.y,
          color: '#f59e0b',
          life: 1.0,
          maxLife: 1.0,
          maxRadius: 20,
          kind: 'explosion',
        });

        // Scorching detonation core
        this.particles.push({
          x: ev.x,
          y: ev.y,
          vx: 0,
          vy: 0,
          size: ev.radius * 0.52,
          endSize: ev.radius * 0.08,
          life: 0.14,
          maxLife: 0.14,
          color: '#fef3c7',
          alpha: 0.96,
          gravity: 0,
          shape: 'circle',
          rot: 0,
          vRot: 0,
          glow: true,
        });

        // Fireball plumes
        for (let i = 0; i < 20; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 45 + Math.random() * 260;
          const palette = ['#fde68a', '#f59e0b', '#ea580c', '#991b1b'];
          this.particles.push({
            x: ev.x + Math.cos(ang) * (Math.random() * 14),
            y: ev.y + Math.sin(ang) * (Math.random() * 14),
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 40,
            size: 13 + Math.random() * 18,
            endSize: 2,
            life: 0.32 + Math.random() * 0.24,
            maxLife: 0.56,
            color: palette[i % palette.length],
            alpha: 0.9,
            gravity: -55,
            shape: 'circle',
            rot: 0,
            vRot: 0,
            glow: true,
          });
        }

        // Dense charcoal smoke cloud
        for (let i = 0; i < 14; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 28 + Math.random() * 145;
          this.particles.push({
            x: ev.x + Math.cos(ang) * 14,
            y: ev.y + Math.sin(ang) * 14,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 75,
            size: 16 + Math.random() * 18,
            endSize: 40,
            life: 0.6 + Math.random() * 0.42,
            maxLife: 1.02,
            color: i % 2 === 0 ? '#18181b' : '#27272a',
            alpha: 0.68,
            gravity: -62,
            shape: 'circle',
            rot: 0,
            vRot: 0,
          });
        }

        // Hot steel shrapnel & sparks
        for (let i = 0; i < 20; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 230 + Math.random() * 410;
          const isShard = i % 4 === 0;
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 100,
            size: isShard ? 5.2 : 4,
            endSize: isShard ? 3.5 : 1,
            life: 0.36 + Math.random() * 0.28,
            maxLife: 0.64,
            color: isShard ? '#475569' : '#fbbf24',
            alpha: 1,
            gravity: 690,
            shape: isShard ? 'shard' : 'spark',
            rot: ang,
            vRot: (Math.random() - 0.5) * 22,
            glow: !isShard,
          });
        }
        break;
      }

      case 'kill': {
        // Exosuit armor shatter & ballistic burst
        const teamColor = ev.victimTeam === 'red' ? '#c53030' : '#2b6cb0';
        for (let i = 0; i < 24; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 120 + Math.random() * 320;
          const shape = i % 3 === 0 ? 'spark' : i % 2 === 0 ? 'shard' : 'circle';
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 115,
            size: shape === 'shard' ? 5.5 : 4.2 + Math.random() * 3.5,
            endSize: shape === 'shard' ? 3 : 0.8,
            life: 0.45 + Math.random() * 0.3,
            maxLife: 0.75,
            color: i % 5 === 0 ? '#f59e0b' : i % 4 === 0 ? '#475569' : teamColor,
            alpha: 0.96,
            gravity: 610,
            shape,
            rot: ang,
            vRot: (Math.random() - 0.5) * 20,
            glow: shape === 'spark',
          });
        }
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          radius: 8,
          maxRadius: 72,
          life: 0.24,
          maxLife: 0.24,
          color: teamColor,
          lineWidth: 2.8,
        });

        const nearCam = distFromCam(ev.x, ev.y) < 750;
        const heavyWeapon = ev.weaponId === 'sniper' || ev.weaponId === 'rocket';
        if (heavyWeapon && (ev.killerId === localPlayerId || nearCam)) {
          this.hitStopTimer = 0.055;
        }

        if (ev.killerId === localPlayerId && ev.victimId !== localPlayerId) {
          this.hitmarkerTimer = 0.3;
          this.hitmarkerMax = 0.3;
          this.hitmarkerKill = true;
          this.hitmarkerCrit = true;
          if (ev.streak >= 2) {
            this.floatingTexts.push({
              x: ev.x,
              y: ev.y - 38,
              vy: -48,
              text: `${ev.streak}x ELIMINATION`,
              color: '#f59e0b',
              life: 1.15,
              maxLife: 1.15,
              scale: 1.22,
            });
          }
        }
        break;
      }

      case 'pickup': {
        if (ev.pickupType === 'medkit') {
          const parts: string[] = [];
          if (ev.healAmount && ev.healAmount > 0) parts.push(`+${ev.healAmount} ARMOR`);
          if (ev.grenadeAdded) parts.push('+1 FRAG');
          this.floatingTexts.push({
            x: ev.x,
            y: ev.y - 18,
            vy: -54,
            text: parts.join(' · ') || 'RESUPPLIED',
            color: '#22d3ee',
            life: 1.0,
            maxLife: 1.0,
            scale: 1.05,
          });
        } else {
          const wName = WEAPONS[ev.pickupType].name;
          this.floatingTexts.push({
            x: ev.x,
            y: ev.y - 18,
            vy: -54,
            text: wName.toUpperCase(),
            color: WEAPONS[ev.pickupType].color,
            life: 0.95,
            maxLife: 0.95,
            scale: 1.05,
          });
        }
        this.radarPings.push({
          x: ev.x,
          y: ev.y,
          color: ev.pickupType === 'medkit' ? '#06b6d4' : '#f59e0b',
          life: 0.75,
          maxLife: 0.75,
          maxRadius: 13,
          kind: 'crate',
        });
        break;
      }

      case 'bounce': {
        for (let i = 0; i < 10; i++) {
          this.particles.push({
            x: ev.x + (Math.random() - 0.5) * 44,
            y: ev.y - 6,
            vx: (Math.random() - 0.5) * 140,
            vy: -145 - Math.random() * 190,
            size: 3.4,
            endSize: 0.6,
            life: 0.34,
            maxLife: 0.34,
            color: '#22d3ee',
            alpha: 0.95,
            gravity: 160,
            shape: 'ember',
            rot: 0,
            vRot: 0,
            glow: true,
          });
        }
        break;
      }

      case 'teleport': {
        for (const pt of [
          { x: ev.fromX, y: ev.fromY },
          { x: ev.toX, y: ev.toY },
        ]) {
          this.shockwaves.push({
            x: pt.x,
            y: pt.y,
            radius: 10,
            maxRadius: 62,
            life: 0.28,
            maxLife: 0.28,
            color: ev.color,
            lineWidth: 3.2,
          });
          for (let i = 0; i < 12; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 70 + Math.random() * 140;
            this.particles.push({
              x: pt.x,
              y: pt.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              size: 3.8,
              endSize: 0.5,
              life: 0.34,
              maxLife: 0.34,
              color: ev.color,
              alpha: 0.95,
              gravity: 0,
              shape: 'ember',
              rot: 0,
              vRot: 0,
              glow: true,
            });
          }
        }
        break;
      }

      case 'potatoPass': {
        this.floatingTexts.push({
          x: ev.x,
          y: ev.y - 24,
          vy: -45,
          text: 'ORDNANCE TRANSFERRED',
          color: '#f59e0b',
          life: 0.95,
          maxLife: 0.95,
          scale: 1.12,
        });
        break;
      }

      case 'raceFinish': {
        this.floatingTexts.push({
          x: ev.x,
          y: ev.y - 24,
          vy: -45,
          text: `SECTOR #${ev.rank} CLEAR`,
          color: '#22d3ee',
          life: 1.5,
          maxLife: 1.5,
          scale: 1.3,
        });
        break;
      }

      case 'kothRelocate': {
        this.shockwaves.push({
          x: ev.x,
          y: ev.y - 24,
          radius: 16,
          maxRadius: 115,
          life: 0.45,
          maxLife: 0.45,
          color: '#d97706',
          lineWidth: 3.5,
        });
        break;
      }

      default:
        break;
    }
  }

  public update(
    dt: number,
    players: NetPlayerState[],
    projectiles: NetProjectileState[],
    map: ArenaMap,
    camX: number,
    camY: number
  ): void {
    // High-thrust military jetpack plasma + amber exhaust & smoke
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (!p.alive) continue;

      const recoil = this.recoilMap.get(p.id) ?? 0;
      if (recoil > 0) {
        this.recoilMap.set(p.id, Math.max(0, recoil - dt * 52));
      }

      const speedX = Math.abs(p.vx);
      if (p.grounded && speedX > 18) {
        this.strideMap.set(p.id, (this.strideMap.get(p.id) ?? 0) + dt * speedX * 0.058);
      } else {
        this.strideMap.set(p.id, 0);
      }

      if (p.thrusting) {
        const facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
        const nozzleX = p.x - facing * 13;
        const nozzleY = p.y + 11;

        for (let j = 0; j < 2; j++) {
          this.particles.push({
            x: nozzleX + (Math.random() - 0.5) * 6,
            y: nozzleY + (Math.random() - 0.5) * 3,
            vx: -p.vx * 0.18 + (Math.random() - 0.5) * 44,
            vy: 205 + Math.random() * 145,
            size: j === 0 ? 5.2 + Math.random() * 2.5 : 7 + Math.random() * 3,
            endSize: 1,
            life: 0.14 + Math.random() * 0.09,
            maxLife: 0.23,
            color: j === 0 ? '#bae6fd' : '#f59e0b',
            alpha: 0.94,
            gravity: -40,
            shape: 'circle',
            rot: 0,
            vRot: 0,
            glow: true,
          });
        }

        if (Math.random() < 0.65) {
          this.particles.push({
            x: nozzleX + (Math.random() - 0.5) * 8,
            y: nozzleY + 8,
            vx: -p.vx * 0.2 + (Math.random() - 0.5) * 80,
            vy: 155 + Math.random() * 110,
            size: 2.2,
            endSize: 0.5,
            life: 0.32 + Math.random() * 0.24,
            maxLife: 0.56,
            color: '#ea580c',
            alpha: 1,
            gravity: 120,
            shape: 'ember',
            rot: 0,
            vRot: 0,
            glow: true,
          });
        }

        if (Math.random() < 0.48) {
          this.particles.push({
            x: nozzleX + (Math.random() - 0.5) * 8,
            y: nozzleY + 12,
            vx: (Math.random() - 0.5) * 42,
            vy: 85 + Math.random() * 60,
            size: 6,
            endSize: 16,
            life: 0.34 + Math.random() * 0.18,
            maxLife: 0.52,
            color: '#475569',
            alpha: 0.32,
            gravity: -35,
            shape: 'circle',
            rot: 0,
            vRot: 0,
          });
        }
      }
    }

    // AT-4 rocket exhaust trail
    for (let i = 0; i < projectiles.length; i++) {
      const b = projectiles[i];
      if (b.weapon !== 'rocket') continue;
      const isFlame = Math.random() < 0.42;
      this.particles.push({
        x: b.x + (Math.random() - 0.5) * 4,
        y: b.y + (Math.random() - 0.5) * 4,
        vx: -b.vx * 0.08 + (Math.random() - 0.5) * 28,
        vy: -b.vy * 0.08 + (Math.random() - 0.5) * 28,
        size: 6,
        endSize: 17,
        life: 0.34,
        maxLife: 0.34,
        color: isFlame ? '#ea580c' : '#52525b',
        alpha: 0.72,
        gravity: -25,
        shape: 'circle',
        rot: 0,
        vRot: 0,
        glow: isFlame,
      });
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const prevY = pt.y;
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vRot * dt;

      if (pt.shape === 'casing' && (pt.bouncesLeft ?? 0) > 0 && pt.vy > 0) {
        for (let sIdx = 0; sIdx < map.solids.length; sIdx++) {
          const s = map.solids[sIdx];
          if (s.kind === 'wall' || s.kind === 'ceiling') continue;
          if (pt.x >= s.x && pt.x <= s.x + s.w && prevY <= s.y + 4 && pt.y >= s.y) {
            pt.y = s.y - 1;
            pt.vy = -pt.vy * 0.48;
            pt.vx *= 0.72;
            pt.vRot *= -0.7;
            pt.bouncesLeft = (pt.bouncesLeft ?? 1) - 1;
            const d = Math.hypot(pt.x - camX, pt.y - camY);
            if (d < 520) {
              soundEngine.playShellClink(Math.max(0.15, 1 - d / 520));
            }
            break;
          }
        }
      }
    }

    if (this.particles.length > 480) {
      this.particles.splice(0, this.particles.length - 480);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      sw.radius = 12 + (sw.maxRadius - 12) * (1 - Math.pow(1 - p, 3));
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.max(0, 1 - dt * 2.2);
    }

    for (let i = this.muzzleFlashes.length - 1; i >= 0; i--) {
      this.muzzleFlashes[i].life -= dt;
      if (this.muzzleFlashes[i].life <= 0) {
        this.muzzleFlashes.splice(i, 1);
      }
    }

    for (let i = this.radarPings.length - 1; i >= 0; i--) {
      this.radarPings[i].life -= dt;
      if (this.radarPings[i].life <= 0) {
        this.radarPings.splice(i, 1);
      }
    }
    if (this.radarPings.length > 40) {
      this.radarPings.splice(0, this.radarPings.length - 40);
    }

    for (const [pid, rem] of this.firingMap) {
      const next = rem - dt;
      if (next <= 0) this.firingMap.delete(pid);
      else this.firingMap.set(pid, next);
    }

    for (let i = this.damageIndicators.length - 1; i >= 0; i--) {
      this.damageIndicators[i].life -= dt;
      if (this.damageIndicators[i].life <= 0) {
        this.damageIndicators.splice(i, 1);
      }
    }

    this.shakeMag = Math.max(0, this.shakeMag - dt * 38);
    this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
    if (this.hitmarkerTimer <= 0) {
      this.hitmarkerKill = false;
    }
    this.damageVignette = Math.max(0, this.damageVignette - dt * 1.4);
  }
}
