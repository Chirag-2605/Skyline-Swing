import test from 'node:test';
import assert from 'node:assert/strict';
import { BG_MUSIC_URL, SoundEngine } from './audio';
import { DEFAULT_SETTINGS } from './types';

class FakeAudio {
  public src: string;
  public loop = false;
  public preload = '';
  public volume = 1;
  public muted = false;
  public currentTime = 0;
  public paused = true;
  public playCalls = 0;
  public pauseCalls = 0;
  public loadCalls = 0;
  public removedAttrs: string[] = [];
  public static shouldRejectPlay = false;
  public static instances: FakeAudio[] = [];

  constructor(src: string) {
    this.src = src;
    FakeAudio.instances.push(this);
  }

  public play(): Promise<void> {
    this.playCalls += 1;
    if (FakeAudio.shouldRejectPlay) {
      return Promise.reject(new Error('Autoplay blocked'));
    }
    this.paused = false;
    return Promise.resolve();
  }

  public pause(): void {
    this.pauseCalls += 1;
    this.paused = true;
  }

  public removeAttribute(name: string): void {
    this.removedAttrs.push(name);
    if (name === 'src') this.src = '';
  }

  public load(): void {
    this.loadCalls += 1;
  }
}

function withFakeAudio(fn: () => void): void {
  const prevAudio = (globalThis as { Audio?: unknown }).Audio;
  FakeAudio.instances = [];
  FakeAudio.shouldRejectPlay = false;
  (globalThis as { Audio?: unknown }).Audio = FakeAudio;
  try {
    fn();
  } finally {
    if (prevAudio === undefined) {
      delete (globalThis as { Audio?: unknown }).Audio;
    } else {
      (globalThis as { Audio?: unknown }).Audio = prevAudio;
    }
  }
}

test('SoundEngine loads uploaded MP3 track looped with settings volume and live updates', () => {
  withFakeAudio(() => {
    const engine = new SoundEngine();
    engine.applySettings({ ...DEFAULT_SETTINGS, musicVolume: 0.65, muted: false });
    engine.startMusic(true);

    assert.equal(FakeAudio.instances.length, 1);
    const el = FakeAudio.instances[0];
    assert.equal(el.src, BG_MUSIC_URL);
    assert.equal(el.loop, true);
    assert.equal(el.preload, 'auto');
    assert.equal(el.volume, 0.65);
    assert.equal(el.muted, false);
    assert.equal(el.playCalls, 1);

    // Live slider adjustment while playing
    engine.applySettings({ ...DEFAULT_SETTINGS, musicVolume: 0.2, muted: false });
    assert.equal(el.volume, 0.2);
    assert.equal(el.muted, false);

    // Mute silences both volume and muted flag (iOS Safari + desktop/Android)
    engine.applySettings({ ...DEFAULT_SETTINGS, musicVolume: 0.8, muted: true });
    assert.equal(el.volume, 0);
    assert.equal(el.muted, true);

    // Unmuting restores the saved slider value
    engine.applySettings({ ...DEFAULT_SETTINGS, musicVolume: 0.8, muted: false });
    assert.equal(el.volume, 0.8);
    assert.equal(el.muted, false);

    // Clamps out-of-range volume safely
    engine.applySettings({ ...DEFAULT_SETTINGS, musicVolume: 2.5, muted: false });
    assert.equal(el.volume, 1);
    engine.applySettings({ ...DEFAULT_SETTINGS, musicVolume: -0.4, muted: false });
    assert.equal(el.volume, 0);
    assert.equal(el.muted, true);

    engine.dispose();
  });
});

test('SoundEngine preserves pause/resume position, restarts on new run, and cleans up on dispose', () => {
  withFakeAudio(() => {
    const engine = new SoundEngine();
    engine.startMusic(true);
    const el = FakeAudio.instances[0];
    el.paused = false;
    el.currentTime = 42.5;

    // Pause keeps position
    engine.stopMusic();
    assert.equal(el.paused, true);
    assert.equal(el.currentTime, 42.5);

    // Resume continues from paused position
    engine.startMusic();
    assert.equal(el.currentTime, 42.5);
    assert.equal(el.playCalls, 2);

    // Stop with reset rewinds to start (game over / return to title)
    engine.stopMusic(true);
    assert.equal(el.paused, true);
    assert.equal(el.currentTime, 0);

    // Fresh run restarts cleanly from 0
    el.currentTime = 18;
    engine.startMusic(true);
    assert.equal(el.currentTime, 0);
    assert.equal(el.playCalls, 3);

    // Dispose stops, clears src, and calls load()
    engine.dispose();
    assert.equal(el.paused, true);
    assert.equal(el.src, '');
    assert.ok(el.removedAttrs.includes('src'));
    assert.equal(el.loadCalls, 1);
  });
});

test('SoundEngine ignores autoplay rejection gracefully and retries on next unlock', async () => {
  const prevAudio = (globalThis as { Audio?: unknown }).Audio;
  FakeAudio.instances = [];
  FakeAudio.shouldRejectPlay = true;
  (globalThis as { Audio?: unknown }).Audio = FakeAudio;
  try {
    const engine = new SoundEngine();
    engine.startMusic(true);
    const el = FakeAudio.instances[0];
    assert.equal(el.playCalls, 1);
    assert.equal(el.paused, true);

    await new Promise((r) => setTimeout(r, 0));

    // Next user gesture allows playback
    FakeAudio.shouldRejectPlay = false;
    engine.unlock();
    assert.equal(el.playCalls, 2);

    engine.dispose();
  } finally {
    if (prevAudio === undefined) {
      delete (globalThis as { Audio?: unknown }).Audio;
    } else {
      (globalThis as { Audio?: unknown }).Audio = prevAudio;
    }
  }
});
