import type { WeaponId } from '../shared/types.ts';

class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.75;

  private jetNoiseGain: GainNode | null = null;
  private jetRumbleGain: GainNode | null = null;
  private jetStarted = false;

  private lowHealthActive = false;
  private heartbeatTimer: number | null = null;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;
    this.masterGain.connect(this.ctx.destination);

    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 1.5);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
    if (muted) {
      this.setJetpackActive(false);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.025);
  }

  public setJetpackActive(active: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    if (!this.jetStarted) {
      this.jetStarted = true;
      // Filtered noise hiss
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 360;
      filter.Q.value = 0.8;

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.value = 0;
      src.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      src.start();
      this.jetNoiseGain = noiseGain;

      // Sub-bass thruster rumble oscillator
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 54;
      const rumbleFilter = this.ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 140;
      const rumbleGain = this.ctx.createGain();
      rumbleGain.gain.value = 0;
      osc.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(this.masterGain);
      osc.start();
      this.jetRumbleGain = rumbleGain;
    }

    const activeFlag = active && !this.muted;
    const now = this.ctx.currentTime;
    this.jetNoiseGain?.gain.setTargetAtTime(activeFlag ? 0.095 : 0, now, activeFlag ? 0.035 : 0.06);
    this.jetRumbleGain?.gain.setTargetAtTime(activeFlag ? 0.065 : 0, now, activeFlag ? 0.04 : 0.07);
  }

  public setLowHealth(active: boolean): void {
    if (this.lowHealthActive === active) return;
    this.lowHealthActive = active;
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (active) {
      this.playHeartbeat();
      this.heartbeatTimer = window.setInterval(() => {
        if (this.lowHealthActive && !this.muted) {
          this.playHeartbeat();
        }
      }, 780);
    }
  }

  private playHeartbeat(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playTone('sine', 64, 34, 0.11, 0.16);
    window.setTimeout(() => {
      if (this.lowHealthActive && !this.muted) {
        this.playTone('sine', 56, 30, 0.13, 0.12);
      }
    }, 150);
  }

  private playNoiseBurst(
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || volume <= 0.002) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private playTone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    delaySec = 0
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || volume <= 0.002) return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playShot(weapon: WeaponId, distanceScale = 1): void {
    const v = Math.max(0, Math.min(1, distanceScale));
    if (v <= 0.04) return;
    switch (weapon) {
      case 'assault':
        this.playNoiseBurst(0.075, 0.16 * v, 'bandpass', 1650, 460);
        this.playTone('triangle', 240, 82, 0.06, 0.1 * v);
        break;
      case 'sniper':
        this.playNoiseBurst(0.21, 0.28 * v, 'highpass', 2100, 240);
        this.playTone('sawtooth', 360, 48, 0.19, 0.17 * v);
        this.playTone('sine', 1200, 180, 0.14, 0.08 * v);
        break;
      case 'shotgun':
        this.playNoiseBurst(0.22, 0.3 * v, 'lowpass', 1500, 160);
        this.playTone('square', 155, 42, 0.14, 0.14 * v);
        break;
      case 'rocket':
        this.playNoiseBurst(0.32, 0.25 * v, 'bandpass', 620, 150);
        this.playTone('sawtooth', 145, 58, 0.24, 0.14 * v);
        break;
      case 'pulse':
        this.playTone('sine', 640, 210, 0.14, 0.14 * v);
        this.playTone('triangle', 980, 320, 0.1, 0.08 * v);
        break;
      case 'tagger':
        this.playTone('sine', 780, 420, 0.08, 0.11 * v);
        this.playNoiseBurst(0.05, 0.07 * v, 'highpass', 2200, 900);
        break;
    }
  }

  public playShellClink(volumeScale = 0.45): void {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    const base = 2700 + Math.random() * 900;
    this.playTone('sine', base, base * 0.72, 0.04, 0.032 * v);
  }

  public playExplosion(distanceScale = 1): void {
    const v = Math.max(0, Math.min(1, distanceScale));
    if (v <= 0.04) return;
    this.playNoiseBurst(0.6, 0.38 * v, 'lowpass', 760, 58);
    this.playTone('sine', 112, 26, 0.46, 0.3 * v);
  }

  public playHitmarker(critical: boolean): void {
    this.playTone('triangle', critical ? 1380 : 900, critical ? 960 : 620, 0.055, critical ? 0.13 : 0.085);
  }

  public playKillStreak(streak: number): void {
    const baseNotes = [587.33, 739.99, 880, 1174.66];
    const count = Math.min(4, Math.max(2, streak));
    for (let i = 0; i < count; i++) {
      const freq = baseNotes[i] * (streak >= 4 ? 1.122 : 1);
      this.playTone('triangle', freq, freq * 1.02, 0.13, 0.11, i * 0.065);
    }
  }

  public playPickup(isHeal: boolean): void {
    if (isHeal) {
      this.playTone('sine', 480, 760, 0.16, 0.11);
    } else {
      this.playTone('square', 360, 560, 0.09, 0.085);
    }
  }

  public playGrenadeThrow(): void {
    this.playTone('sine', 340, 180, 0.09, 0.08);
  }

  public playGrenadeBounce(distanceScale = 1): void {
    const v = Math.max(0, Math.min(1, distanceScale));
    if (v <= 0.08) return;
    this.playTone('triangle', 540, 260, 0.045, 0.065 * v);
  }

  public playReload(): void {
    this.playTone('square', 440, 310, 0.05, 0.055);
  }

  public playBounce(distanceScale = 1): void {
    const v = Math.max(0, Math.min(1, distanceScale));
    if (v <= 0.08) return;
    this.playTone('sine', 190, 620, 0.18, 0.13 * v);
  }

  public playTeleport(distanceScale = 1): void {
    const v = Math.max(0, Math.min(1, distanceScale));
    if (v <= 0.08) return;
    this.playTone('sine', 320, 1280, 0.18, 0.12 * v);
    this.playTone('triangle', 980, 440, 0.16, 0.07 * v, 0.04);
  }

  public playPotatoPass(): void {
    this.playTone('square', 520, 780, 0.1, 0.09);
  }

  public playRaceFinish(): void {
    this.playTone('triangle', 523.25, 523.25, 0.12, 0.12, 0);
    this.playTone('triangle', 659.25, 659.25, 0.12, 0.12, 0.09);
    this.playTone('triangle', 783.99, 783.99, 0.16, 0.13, 0.18);
    this.playTone('triangle', 1046.5, 1046.5, 0.25, 0.14, 0.28);
  }

  public dispose(): void {
    this.setLowHealth(false);
    this.setJetpackActive(false);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.jetStarted = false;
      this.jetNoiseGain = null;
      this.jetRumbleGain = null;
    }
  }
}

export const soundEngine = new ProceduralAudioEngine();
