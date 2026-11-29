/**
 * Procedural Web Audio API Naval Sound Synthesizer
 * Generates authentic active sonar pings, compressed-air torpedo launches,
 * VLS underwater missile broaches, underwater explosions, and klaxon alarms
 * with zero external audio asset latency.
 */
class NavalSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled && this.humGain && this.ctx) {
      this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  updateAmbientReactorHum(speedKnots: number, cavitating: boolean, paused: boolean): void {
    if (!this.enabled || paused) {
      if (this.humGain && this.ctx) {
        this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.humOsc || !this.humGain) {
      this.humOsc = ctx.createOscillator();
      this.humGain = ctx.createGain();
      this.humOsc.type = 'triangle';
      this.humOsc.frequency.value = 46;
      this.humGain.gain.value = 0.0;
      this.humOsc.connect(this.humGain);
      this.humGain.connect(ctx.destination);
      this.humOsc.start();
    }

    const absSpeed = Math.abs(speedKnots);
    const freq = 42 + absSpeed * 1.35 + (cavitating ? 18 : 0);
    const vol = Math.min(0.055, 0.014 + absSpeed * 0.0011 + (cavitating ? 0.015 : 0));
    this.humOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.18);
    this.humGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.18);
  }

  playActiveSonarPing(distant = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const primary = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gain = ctx.createGain();

    primary.type = 'sine';
    harmonic.type = 'sine';
    primary.frequency.setValueAtTime(distant ? 1180 : 1420, now);
    primary.frequency.exponentialRampToValueAtTime(distant ? 1140 : 1380, now + 1.4);
    harmonic.frequency.setValueAtTime(distant ? 2360 : 2840, now);

    const peak = distant ? 0.08 : 0.18;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(peak * 0.25, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);

    primary.connect(gain);
    harmonic.connect(gain);
    gain.connect(ctx.destination);

    primary.start(now);
    harmonic.start(now);
    primary.stop(now + 1.7);
    harmonic.stop(now + 0.45);
  }

  playTorpedoLaunch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Low compressed-air water ram thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(130, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    thumpGain.gain.setValueAtTime(0.26, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    thump.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.46);

    // Filtered white-noise water impulse rush
    this.playFilteredNoise(0.55, 650, 'lowpass', 0.18);
  }

  playMissileLaunch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playFilteredNoise(0.95, 920, 'bandpass', 0.22);
  }

  playNuclearLaunch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Two-tone strategic nuclear launch authorization klaxon + heavy booster roar
    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.22;
      const klaxon = ctx.createOscillator();
      const kGain = ctx.createGain();
      klaxon.type = 'sawtooth';
      klaxon.frequency.setValueAtTime(i === 0 ? 520 : 780, t0);
      kGain.gain.setValueAtTime(0.11, t0);
      kGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.19);
      klaxon.connect(kGain);
      kGain.connect(ctx.destination);
      klaxon.start(t0);
      klaxon.stop(t0 + 0.2);
    }
    this.playFilteredNoise(1.65, 680, 'lowpass', 0.28);
  }

  playNuclearDetonation(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Colossal sub-bass thermonuclear shockwave + multi-second thunder rumble
    const shockOsc = ctx.createOscillator();
    const shockGain = ctx.createGain();
    shockOsc.type = 'sawtooth';
    shockOsc.frequency.setValueAtTime(118, now);
    shockOsc.frequency.exponentialRampToValueAtTime(18, now + 3.1);
    shockGain.gain.setValueAtTime(0.42, now);
    shockGain.gain.exponentialRampToValueAtTime(0.0008, now + 3.2);
    shockOsc.connect(shockGain);
    shockGain.connect(ctx.destination);
    shockOsc.start(now);
    shockOsc.stop(now + 3.25);

    this.playFilteredNoise(3.4, 320, 'lowpass', 0.38);
  }

  playExplosion(magnitude = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const subBoom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    subBoom.type = 'sawtooth';
    subBoom.frequency.setValueAtTime(92, now);
    subBoom.frequency.exponentialRampToValueAtTime(20, now + 1.25);

    const vol = Math.min(0.38, 0.22 * magnitude);
    boomGain.gain.setValueAtTime(vol, now);
    boomGain.gain.exponentialRampToValueAtTime(0.0008, now + 1.3);

    subBoom.connect(boomGain);
    boomGain.connect(ctx.destination);
    subBoom.start(now);
    subBoom.stop(now + 1.35);

    this.playFilteredNoise(1.4, 380, 'lowpass', Math.min(0.32, 0.2 * magnitude));
  }

  playDecoyDeploy(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.linearRampToValueAtTime(1240, now + 0.18);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  playTorpedoAlarm(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const start = now + i * 0.26;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(680, start);
      osc.frequency.linearRampToValueAtTime(940, start + 0.18);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.23);
    }
  }

  private playFilteredNoise(
    durationSec: number,
    cutoffHz: number,
    filterType: BiquadFilterType,
    peakGain: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const sampleCount = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(cutoffHz, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + durationSec);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }
}

export const soundEngine = new NavalSoundEngine();
