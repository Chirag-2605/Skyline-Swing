import { GameSettings } from './types';

export const BG_MUSIC_URL = '/assets/aistudio/the_mountain-80s-electronic-646811_8c4c9b3c.mp3';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicEl: HTMLAudioElement | null = null;
  private muted = false;
  private sfxVol = 0.75;
  private musicVol = 0.35;
  private musicPlaying = false;
  private unlocked = false;

  public unlock(): void {
    this.ensureMusicElement();
    if (this.musicPlaying && this.musicEl && this.musicEl.paused) {
      this.tryPlayMusic();
    }
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVol;
      this.sfxGain.connect(this.masterGain);

      // Shared soft white-noise buffer for organic silk/air foley
      const sampleRate = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, Math.floor(sampleRate * 0.5), sampleRate);
      const nd = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < nd.length; i++) {
        nd[i] = Math.random() * 2 - 1;
      }

      this.setupWindLoop();
      this.unlocked = true;
    } catch {
      // Audio unavailable in restricted environments
    }
  }

  public applySettings(settings: GameSettings): void {
    this.muted = settings.muted;
    this.sfxVol = settings.sfxVolume;
    this.musicVol = settings.musicVolume;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.04);
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVol, this.ctx.currentTime, 0.04);
    }
    this.syncMusicVolume();
  }

  private getEffectiveMusicVolume(): number {
    if (this.muted) return 0;
    const raw = Number.isFinite(this.musicVol) ? this.musicVol : 0;
    return Math.max(0, Math.min(1, raw));
  }

  private ensureMusicElement(): HTMLAudioElement | null {
    if (this.musicEl) return this.musicEl;
    if (typeof Audio === 'undefined') return null;
    try {
      const el = new Audio(BG_MUSIC_URL);
      el.loop = true;
      el.preload = 'auto';
      this.musicEl = el;
      this.syncMusicVolume();
      return el;
    } catch {
      return null;
    }
  }

  private syncMusicVolume(): void {
    if (!this.musicEl) return;
    const effective = this.getEffectiveMusicVolume();
    this.musicEl.volume = effective;
    this.musicEl.muted = this.muted || effective <= 0;
  }

  private tryPlayMusic(): void {
    if (!this.musicEl || !this.musicPlaying) return;
    try {
      const playPromise = this.musicEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignore autoplay restrictions until next user gesture
        });
      }
    } catch {
      // Ignore playback errors in restricted environments
    }
  }

  private setupWindLoop(): void {
    if (!this.ctx || !this.masterGain) return;
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Pink-ish smooth noise for natural rushing city wind
      data[i] = (last + 0.04 * white) / 1.04;
      last = data[i];
      data[i] *= 2.4;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 320;
    this.windFilter.Q.value = 0.85;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    src.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain || this.masterGain);
    src.start();
  }

  public updateWind(speedRatio: number, isPlaying: boolean, isSwinging: boolean): void {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const t = this.ctx.currentTime;
    if (!isPlaying || this.muted) {
      this.windGain.gain.setTargetAtTime(0, t, 0.12);
      return;
    }
    const clamped = Math.max(0, Math.min(1.5, speedRatio));
    const gust = Math.max(0, clamped - 0.72) * 1.45; // intensifies noticeably past ~165-180 km/h
    const targetGain = 0.045 + clamped * 0.18 + gust * 0.22 + (isSwinging ? 0.05 : 0);
    const targetFreq = 260 + clamped * 760 + gust * 680 + (isSwinging ? 180 : 0);
    const targetQ = 0.85 + gust * 1.15;
    this.windGain.gain.setTargetAtTime(Math.min(0.55, targetGain), t, 0.08);
    this.windFilter.frequency.setTargetAtTime(Math.min(2600, targetFreq), t, 0.08);
    this.windFilter.Q.setTargetAtTime(targetQ, t, 0.1);
  }

  public startMusic(restart = false): void {
    const el = this.ensureMusicElement();
    this.musicPlaying = true;
    if (!el) return;
    this.syncMusicVolume();
    if (restart) {
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek errors before media metadata loads
      }
    }
    if (el.paused || restart) {
      this.tryPlayMusic();
    }
  }

  public stopMusic(reset = false): void {
    this.musicPlaying = false;
    if (!this.musicEl) return;
    this.musicEl.pause();
    if (reset) {
      try {
        this.musicEl.currentTime = 0;
      } catch {
        // Ignore seek errors before media metadata loads
      }
    }
  }

  public playWebShoot(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    // Subtle, organic silky air-whisp (filtered noise puff instead of harsh synth chirp)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(2200, t);
    filter.frequency.exponentialRampToValueAtTime(820, t + 0.085);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.25, 0.11);
  }

  public playWebAttach(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    // Quiet, natural taut-cord thump when silk catches the anchor
    const thump = this.ctx.createBufferSource();
    thump.buffer = this.noiseBuffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.Q.value = 1.1;
    lp.frequency.setValueAtTime(340, t + 0.025);
    lp.frequency.exponentialRampToValueAtTime(140, t + 0.085);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t + 0.02);
    g.gain.linearRampToValueAtTime(0.09, t + 0.032);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

    thump.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    thump.start(t + 0.02, Math.random() * 0.2, 0.09);
  }

  public playWebRelease(sweetSpot: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    // Soft airy exhale / whip release
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = sweetSpot ? 1.8 : 1.0;
    bp.frequency.setValueAtTime(sweetSpot ? 950 : 620, t);
    bp.frequency.exponentialRampToValueAtTime(sweetSpot ? 1900 : 320, t + (sweetSpot ? 0.14 : 0.09));

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(sweetSpot ? 0.11 : 0.06, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + (sweetSpot ? 0.16 : 0.1));

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.2, sweetSpot ? 0.18 : 0.11);
  }

  public playCoin(combo = 0): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const pitchBoost = Math.min(combo, 10) * 42;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880 + pitchBoost, t);
    osc.frequency.setValueAtTime(1320 + pitchBoost, t + 0.045);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  public playPowerUp(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + i * 0.055;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.16, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 0.23);
    });
  }

  public playNearMiss(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, t);
    osc.frequency.exponentialRampToValueAtTime(1180, t + 0.12);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  public playMissileAlert(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.setValueAtTime(760, t + 0.07);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playImpact(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.3);
    g.gain.setValueAtTime(0.36, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.35);
  }

  public playShieldBreak(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.25);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  public playLifeLost(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const freqs = [240, 155];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const st = t + idx * 0.085;
      osc.frequency.setValueAtTime(f, st);
      osc.frequency.exponentialRampToValueAtTime(f * 0.55, st + 0.14);
      g.gain.setValueAtTime(0.22, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 0.17);
    });
  }

  public playGameOver(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [330, 277.18, 220];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + idx * 0.12;
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.18, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.36);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 0.38);
    });
  }

  public dispose(): void {
    this.stopMusic(true);
    if (this.musicEl) {
      this.musicEl.removeAttribute('src');
      if (typeof this.musicEl.load === 'function') {
        this.musicEl.load();
      }
      this.musicEl = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
