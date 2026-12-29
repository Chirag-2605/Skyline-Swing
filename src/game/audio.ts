import { GameSettings } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private beatStep = 0;
  private muted = false;
  private sfxVol = 0.75;
  private musicVol = 0.35;
  private musicPlaying = false;
  private unlocked = false;

  public unlock(): void {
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

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVol;
      this.musicGain.connect(this.masterGain);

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
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicVol, this.ctx.currentTime, 0.04);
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

  public startMusic(): void {
    if (this.musicPlaying) return;
    this.musicPlaying = true;
    this.beatStep = 0;
    const tick = () => {
      if (!this.musicPlaying) return;
      this.playMusicStep(this.beatStep++);
      this.musicTimer = window.setTimeout(tick, 185); // ~162 BPM eighth-note drive
    };
    tick();
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMusicStep(step: number): void {
    if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const bar = step % 16;

    // Punchy subtle kick on 0, 4, 8, 12
    if (bar % 4 === 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.11);
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.15);
    }

    // Crisp hi-hat tick on off-beats
    if (bar % 2 === 1) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(6200, t);
      g.gain.setValueAtTime(0.025, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.035);
    }

    // Bright driving bassline pattern
    const bassNotes = [110, 110, 130.81, 110, 146.83, 146.83, 130.81, 98];
    if (bar % 2 === 0) {
      const freq = bassNotes[(bar / 2) % bassNotes.length];
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, t);
      g.gain.setValueAtTime(0.075, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.18);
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
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
