import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CoinIcon, PowerUpIcon, TitleLockup } from './components/GameIcons';
import { SettingsPanel } from './components/SettingsPanel';
import { GameEngine, loadSavedSettings } from './game/GameEngine';
import {
  DEFAULT_SETTINGS,
  GameMode,
  GameSettings,
  HudSnapshot,
  POWERUP_META,
  TimeOfDayMode,
  WORLD,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  state: 'title',
  mode: 'classic',
  lives: WORLD.MAX_LIVES,
  maxLives: WORLD.MAX_LIVES,
  isInvulnerable: false,
  score: 0,
  bestScore: 0,
  distance: 0,
  coins: 0,
  speedKmh: 86,
  speedRatio: 0,
  combo: 0,
  nearMisses: 0,
  isSwinging: false,
  hasShield: false,
  timePhase: 0.08,
  activePowerUps: [],
  missileWarning: { active: false, distance: 0, xOffset: 0, yOffset: 0, targets: [] },
  lockReticle: { visible: false, x: 0.5, y: 0.35, distance: 0 },
  callout: null,
  deathReason: '',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() =>
    loadSavedSettings(DEFAULT_SETTINGS),
  );
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const saved = loadSavedSettings(DEFAULT_SETTINGS);
    const modeParam = params.get('mode') as GameMode | null;
    const timeParam = params.get('time') as TimeOfDayMode | null;
    const initialSettings: GameSettings = {
      ...saved,
      mode: modeParam === 'chill' || modeParam === 'classic' ? modeParam : saved.mode,
      timeOfDay:
        timeParam === 'day' || timeParam === 'evening' || timeParam === 'night' || timeParam === 'auto'
          ? timeParam
          : saved.timeOfDay,
    };
    setSettings(initialSettings);

    const engine = new GameEngine(
      container,
      (snapshot) => {
        setHud(snapshot);
      },
      initialSettings,
    );
    engineRef.current = engine;

    if (params.get('autostart') === '1') {
      engine.startRun();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleTogglePerspective = () => {
    const nextMode =
      settings.perspective === 'third-person' ? 'first-person' : 'third-person';
    handleSettingsChange({ ...settings, perspective: nextMode });
  };

  const handleToggleMute = () => {
    handleSettingsChange({ ...settings, muted: !settings.muted });
  };

  const isTitle = hud.state === 'title';
  const isPlaying = hud.state === 'playing';
  const isPaused = hud.state === 'paused';
  const isGameOver = hud.state === 'gameover';

  const speedLineOpacity =
    isPlaying && hud.speedKmh >= 160
      ? Math.min(0.82, (hud.speedKmh - 160) / 38)
      : 0;

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* Isolated full-bleed WebGL canvas container */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Skyline Swing 3D game canvas"
      />

      {/* High-speed animated wind-rush streaks past 160-180+ km/h (zero backdrop-blur) */}
      {isPlaying && speedLineOpacity > 0.02 && (
        <svg
          className="speed-lines-overlay pointer-events-none fixed inset-0 w-full h-full z-10 transition-opacity duration-200"
          style={{ opacity: speedLineOpacity }}
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <g className="wind-rush-layer" stroke="#e0f2fe" strokeLinecap="round" fill="none">
            <line x1="0" y1="70" x2="290" y2="230" strokeWidth="2.5" opacity="0.65" />
            <line x1="0" y1="210" x2="230" y2="305" strokeWidth="1.6" opacity="0.5" />
            <line x1="0" y1="380" x2="215" y2="420" strokeWidth="2.8" opacity="0.7" />
            <line x1="0" y1="540" x2="240" y2="495" strokeWidth="1.8" opacity="0.55" />
            <line x1="0" y1="710" x2="275" y2="590" strokeWidth="2.4" opacity="0.65" />
            <line x1="0" y1="845" x2="310" y2="665" strokeWidth="2.0" opacity="0.55" />

            <line x1="1440" y1="75" x2="1150" y2="235" strokeWidth="2.6" opacity="0.65" />
            <line x1="1440" y1="225" x2="1205" y2="310" strokeWidth="1.7" opacity="0.52" />
            <line x1="1440" y1="395" x2="1220" y2="430" strokeWidth="2.9" opacity="0.72" />
            <line x1="1440" y1="555" x2="1195" y2="500" strokeWidth="1.8" opacity="0.56" />
            <line x1="1440" y1="720" x2="1165" y2="595" strokeWidth="2.4" opacity="0.65" />
            <line x1="1440" y1="850" x2="1130" y2="670" strokeWidth="2.0" opacity="0.55" />

            <line x1="260" y1="0" x2="430" y2="175" strokeWidth="2.0" opacity="0.5" />
            <line x1="560" y1="0" x2="620" y2="135" strokeWidth="1.4" opacity="0.4" />
            <line x1="890" y1="0" x2="825" y2="135" strokeWidth="1.5" opacity="0.42" />
            <line x1="1180" y1="0" x2="1005" y2="175" strokeWidth="2.1" opacity="0.52" />
            <line x1="340" y1="900" x2="480" y2="735" strokeWidth="1.8" opacity="0.46" />
            <line x1="1100" y1="900" x2="960" y2="735" strokeWidth="1.8" opacity="0.46" />
          </g>
        </svg>
      )}

      {/* Diegetic Anchor Lock-On Reticle during active play */}
      {isPlaying && hud.lockReticle.visible && (
        <div
          className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
          style={{
            left: `${Math.max(4, Math.min(96, hud.lockReticle.x * 100))}%`,
            top: `${Math.max(6, Math.min(90, hud.lockReticle.y * 100))}%`,
          }}
          aria-hidden="true"
        >
          <svg
            width="44"
            height="44"
            viewBox="0 0 44 44"
            className="overflow-visible"
          >
            <polygon
              points="22,3 41,22 22,41 3,22"
              fill="none"
              stroke={hud.isSwinging ? '#38bdf8' : '#fde047'}
              strokeWidth="2.4"
              opacity={hud.isSwinging ? '0.9' : '0.82'}
            />
            <circle
              cx="22"
              cy="22"
              r="3.2"
              fill={hud.isSwinging ? '#38bdf8' : '#f59e0b'}
            />
          </svg>
        </div>
      )}

      {/* Red Target Mark on the player's plane showing where each rear missile will cross */}
      {isPlaying &&
        hud.missileWarning.targets.map((target) => {
          const ringScale = Math.max(0.7, Math.min(1.45, 0.7 + target.distance / 70));
          const strokeColor = target.threatClose ? '#ef4444' : '#fb923c';
          return (
            <div
              key={target.id}
              className="pointer-events-none fixed z-15 -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${target.x * 100}%`,
                top: `${target.y * 100}%`,
              }}
              aria-hidden="true"
            >
              <svg
                width="68"
                height="68"
                viewBox="0 0 68 68"
                style={{ transform: `scale(${ringScale})` }}
              >
                <circle
                  cx="34"
                  cy="34"
                  r="24"
                  fill={target.threatClose ? 'rgba(239, 68, 68, 0.16)' : 'rgba(251, 146, 60, 0.08)'}
                  stroke={strokeColor}
                  strokeWidth={target.threatClose ? '3' : '2.2'}
                  strokeDasharray={target.threatClose ? undefined : '8 5'}
                />
                <circle cx="34" cy="34" r="5" fill={strokeColor} />
                <line x1="34" y1="2" x2="34" y2="16" stroke={strokeColor} strokeWidth="2.8" />
                <line x1="34" y1="52" x2="34" y2="66" stroke={strokeColor} strokeWidth="2.8" />
                <line x1="2" y1="34" x2="16" y2="34" stroke={strokeColor} strokeWidth="2.8" />
                <line x1="52" y1="34" x2="66" y2="34" stroke={strokeColor} strokeWidth="2.8" />
              </svg>
              <div
                className="text-center font-display text-xs font-bold hud-text-shadow tabular-nums -mt-1"
                style={{ color: target.threatClose ? '#fecaca' : '#fed7aa' }}
              >
                {target.distance}m
              </div>
            </div>
          );
        })}

      {/* TITLE SCREEN OVERLAY */}
      {isTitle && !settingsOpen && (
        <main className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
          {/* Upper-left calm sky lockup + primary action */}
          <div className="max-w-xl">
            <TitleLockup />

            <div className="mt-5 flex flex-wrap items-center gap-3 pointer-events-auto">
              <button
                type="button"
                data-start="true"
                onClick={() => engineRef.current?.startRun()}
                className="flex items-center gap-2.5 px-8 py-3.5 rounded-lg bg-red-600 hover:bg-red-500 active:scale-[0.98] text-white font-display font-bold text-xl tracking-wide shadow-xl transition-all cursor-pointer whitespace-nowrap"
                style={{ border: '2px solid #0f172a' }}
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex items-center gap-2 px-4 py-3.5 rounded-lg text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap hover:bg-slate-800/90"
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.78)',
                  border: '1px solid rgba(248, 250, 252, 0.25)',
                }}
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
                className="w-12 h-12 flex items-center justify-center rounded-lg text-white transition-colors cursor-pointer hover:bg-slate-800/90"
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.78)',
                  border: '1px solid rgba(248, 250, 252, 0.25)',
                }}
              >
                {settings.muted ? (
                  <VolumeX className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </button>
            </div>

            {/* Clean unboxed metadata + mode & perspective segmented selectors */}
            <div className="mt-5 flex flex-wrap items-center gap-3 pointer-events-auto">
              <div className="flex items-center gap-1 p-1 rounded-lg" style={{ backgroundColor: 'rgba(15, 23, 42, 0.76)', border: '1px solid rgba(248, 250, 252, 0.2)' }}>
                <button
                  type="button"
                  onClick={() => handleSettingsChange({ ...settings, mode: 'classic' })}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.mode === 'classic'
                      ? 'bg-red-600 text-white'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Classic
                </button>
                <button
                  type="button"
                  onClick={() => handleSettingsChange({ ...settings, mode: 'chill' })}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.mode === 'chill'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Chill Mode
                </button>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg" style={{ backgroundColor: 'rgba(15, 23, 42, 0.76)', border: '1px solid rgba(248, 250, 252, 0.2)' }}>
                <button
                  type="button"
                  onClick={() =>
                    handleSettingsChange({ ...settings, perspective: 'third-person' })
                  }
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.perspective === 'third-person'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  3rd Person
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSettingsChange({ ...settings, perspective: 'first-person' })
                  }
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.perspective === 'first-person'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  1st Person
                </button>
              </div>

              <div
                className="flex items-center gap-1 p-1 rounded-lg"
                style={{ backgroundColor: 'rgba(15, 23, 42, 0.76)', border: '1px solid rgba(248, 250, 252, 0.2)' }}
                aria-label="Time of day"
              >
                {(
                  [
                    { value: 'auto', label: 'Auto' },
                    { value: 'day', label: 'Normal' },
                    { value: 'evening', label: 'Evening' },
                    { value: 'night', label: 'Night' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      handleSettingsChange({ ...settings, timeOfDay: opt.value })
                    }
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      settings.timeOfDay === opt.value
                        ? 'bg-sky-400 text-slate-950'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {hud.bestScore > 0 && (
                <div className="text-sm font-semibold text-white hud-text-shadow flex items-center gap-2">
                  <span className="text-slate-200">Best</span>
                  <span className="font-display text-xl font-bold text-amber-300 tabular-nums">
                    {hud.bestScore.toLocaleString()}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Single flat borderless control-hint line in bottom safe margin */}
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs md:text-sm font-medium text-white hud-text-shadow">
            <span>Hold Space / Click to Swing</span>
            <span aria-hidden="true">·</span>
            <span>A / D Steer</span>
            <span aria-hidden="true">·</span>
            <span>W / S Height</span>
            <span aria-hidden="true">·</span>
            <span>V Camera POV</span>
            <span aria-hidden="true">·</span>
            <span>Esc Pause</span>
          </div>
        </main>
      )}

      {/* ACTIVE GAMEPLAY HUD (>= 85% unobstructed playfield, pointer-events: none wrapper) */}
      {isPlaying && (
        <div className="pointer-events-none fixed inset-0 z-20 p-4 md:p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            {/* Top-Left Perimeter Cluster: Score, Hearts/Chill Mode, Distance, Coins */}
            <div className="flex flex-col items-start">
              <div className="flex items-center gap-3.5">
                <div
                  className="font-display text-4xl md:text-5xl font-bold text-white tabular-nums leading-none hud-outline hud-text-shadow"
                  data-testid="hud-score"
                >
                  {hud.score.toLocaleString()}
                </div>

                {hud.mode === 'classic' ? (
                  <div
                    className="flex items-center gap-1"
                    data-testid="hud-lives"
                    aria-label={`${hud.lives} of ${hud.maxLives} lives remaining`}
                  >
                    {Array.from({ length: hud.maxLives }).map((_, idx) => {
                      const alive = idx < hud.lives;
                      return (
                        <Heart
                          key={idx}
                          className={`w-6 h-6 transition-transform duration-200 ${
                            alive
                              ? 'text-red-500 fill-red-500 drop-shadow-[0_2px_2px_rgba(0,0,0,0.65)]'
                              : 'text-slate-900/75 fill-slate-900/45 scale-90'
                          }`}
                          strokeWidth={2.2}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <span
                    className="px-2.5 py-1 rounded-md text-xs font-display font-bold tracking-wide text-slate-950 bg-emerald-400 shadow"
                    data-testid="hud-chill-badge"
                  >
                    Chill
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-3 text-sm font-semibold text-white hud-text-shadow">
                <span className="font-display tabular-nums text-base" data-testid="hud-distance">
                  {hud.distance} m
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="flex items-center gap-1.5 font-display tabular-nums text-base text-amber-300" data-testid="hud-coins">
                  <CoinIcon className="w-4 h-4" />
                  {hud.coins}
                </span>
                {hud.combo >= 2 && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="font-display text-sm font-bold text-emerald-300 tabular-nums">
                      {hud.combo}x Streak
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Top-Right Perimeter Cluster: Speed + Power-ups + Utility Buttons */}
            <div className="flex flex-col items-end gap-2.5">
              <div className="flex items-center gap-2 pointer-events-auto">
                {/* Speed readout */}
                <div
                  className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg"
                  style={{
                    backgroundColor: 'rgba(15, 23, 42, 0.76)',
                    border: '1px solid rgba(248, 250, 252, 0.2)',
                  }}
                >
                  <div className="w-24 sm:w-28 h-2.5 rounded-full bg-slate-800 border border-slate-600/70 relative overflow-hidden">
                    <div
                      className={`h-full transition-all duration-100 rounded-full ${
                        hud.speedKmh >= 170
                          ? 'bg-rose-500'
                          : hud.speedKmh >= 120
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round(hud.speedRatio * 100))}%`,
                      }}
                    />
                    {/* 170 km/h wind-rush redline tick */}
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-px bg-white/60 left-[77%]"
                    />
                  </div>
                  <span className="font-display text-xs font-bold text-white tabular-nums whitespace-nowrap min-w-[54px] text-right">
                    {hud.speedKmh} km/h
                  </span>
                </div>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleTogglePerspective();
                  }}
                  title="Switch camera perspective (V)"
                  aria-label="Switch camera perspective"
                  className="w-10 h-10 flex items-center justify-center rounded-lg text-white hover:bg-slate-800/90 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(15, 23, 42, 0.76)',
                    border: '1px solid rgba(248, 250, 252, 0.2)',
                  }}
                >
                  <Eye className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleToggleMute();
                  }}
                  title="Toggle mute (M)"
                  aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
                  className="w-10 h-10 flex items-center justify-center rounded-lg text-white hover:bg-slate-800/90 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(15, 23, 42, 0.76)',
                    border: '1px solid rgba(248, 250, 252, 0.2)',
                  }}
                >
                  {settings.muted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current?.pause();
                  }}
                  title="Pause (Esc)"
                  aria-label="Pause game"
                  className="w-10 h-10 flex items-center justify-center rounded-lg text-white hover:bg-slate-800/90 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(15, 23, 42, 0.76)',
                    border: '1px solid rgba(248, 250, 252, 0.2)',
                  }}
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>

              {/* Active Power-Up Timers */}
              {hud.activePowerUps.length > 0 && (
                <div className="flex flex-col items-end gap-1.5">
                  {hud.activePowerUps.map((pu) => {
                    const meta = POWERUP_META[pu.type];
                    const pct = Math.max(0, Math.min(100, (pu.remaining / pu.duration) * 100));
                    return (
                      <div
                        key={pu.type}
                        className="flex items-center gap-2 px-2.5 py-1 rounded-lg"
                        style={{
                          backgroundColor: 'rgba(15, 23, 42, 0.8)',
                          border: `1px solid ${meta.color}`,
                        }}
                      >
                        <PowerUpIcon type={pu.type} className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-semibold text-white whitespace-nowrap">
                          {meta.label}
                        </span>
                        <div className="w-12 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                          <div
                            className="h-full"
                            style={{ width: `${pct}%`, backgroundColor: meta.color }}
                          />
                        </div>
                        <span className="font-display text-xs text-slate-200 tabular-nums w-6 text-right">
                          {pu.remaining.toFixed(0)}s
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Center-upper transient callout (Sweet Release, Near Miss, Power-Up) */}
          {hud.callout && (
            <div
              key={hud.callout.id}
              className="fixed left-1/2 top-[22%] -translate-x-1/2 text-center pointer-events-none"
            >
              <div
                className={`font-display text-2xl md:text-3xl font-bold italic hud-outline hud-text-shadow ${
                  hud.callout.tone === 'gold'
                    ? 'text-amber-300'
                    : hud.callout.tone === 'emerald'
                    ? 'text-emerald-300'
                    : hud.callout.tone === 'crimson'
                    ? 'text-red-400'
                    : 'text-sky-300'
                }`}
              >
                {hud.callout.label}
              </div>
              {hud.callout.sublabel && (
                <div className="font-display text-lg font-bold text-white hud-text-shadow tabular-nums">
                  {hud.callout.sublabel}
                </div>
              )}
            </div>
          )}

          {/* Bottom Rear Missile Warning Indicator */}
          <div className="flex items-end justify-center h-12">
            {hud.missileWarning.active && (
              <div
                className="flex items-center gap-2 px-4 py-1.5 rounded-lg text-white shadow-lg"
                style={{
                  backgroundColor: 'rgba(185, 28, 28, 0.9)',
                  border: '1px solid #fca5a5',
                  transform: `translateX(${hud.missileWarning.xOffset * 120}px)`,
                }}
              >
                <AlertTriangle className="w-4 h-4 text-amber-200 shrink-0" />
                <span className="font-display text-sm font-bold tracking-wide">
                  Missile Rear
                </span>
                <span className="font-display text-sm font-bold text-amber-200 tabular-nums">
                  {hud.missileWarning.distance} m
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {isPaused && !settingsOpen && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10, 18, 32, 0.68)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Game paused"
        >
          <div
            className="w-full max-w-sm rounded-xl p-6 text-center text-white shadow-2xl"
            style={{
              backgroundColor: 'rgba(17, 25, 40, 0.96)',
              border: '1px solid rgba(148, 163, 184, 0.25)',
            }}
          >
            <h2 className="font-display text-3xl font-bold tracking-wide">Paused</h2>
            <p className="mt-1 text-sm text-slate-300 tabular-nums">
              {hud.distance} m · {hud.score.toLocaleString()} pts
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resume()}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-lg transition-colors cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startRun()}
                className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="py-2 px-4 rounded-lg text-slate-300 hover:text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Back to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {isGameOver && !settingsOpen && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10, 18, 32, 0.74)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Run summary"
        >
          <div
            className="w-full max-w-md rounded-xl p-6 text-center text-white shadow-2xl"
            style={{
              backgroundColor: 'rgba(17, 25, 40, 0.96)',
              border: '1px solid rgba(148, 163, 184, 0.28)',
            }}
          >
            <h2 className="font-display text-3xl font-bold text-red-400 tracking-wide">
              Run Over
            </h2>
            {hud.deathReason && (
              <p className="mt-1 text-xs font-medium text-slate-300">
                {hud.deathReason}
              </p>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3 text-left">
              <div className="p-3.5 rounded-lg bg-slate-900/90 border border-slate-700/70">
                <div className="text-xs text-slate-400">Final Score</div>
                <div className="mt-0.5 font-display text-2xl font-bold text-white tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-900/90 border border-slate-700/70">
                <div className="text-xs text-slate-400">Best Score</div>
                <div className="mt-0.5 font-display text-2xl font-bold text-amber-300 tabular-nums">
                  {hud.bestScore.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-900/90 border border-slate-700/70">
                <div className="text-xs text-slate-400">Distance</div>
                <div className="mt-0.5 font-display text-xl font-bold text-white tabular-nums">
                  {hud.distance} m
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-900/90 border border-slate-700/70">
                <div className="text-xs text-slate-400">Coins Collected</div>
                <div className="mt-0.5 font-display text-xl font-bold text-amber-300 tabular-nums flex items-center gap-1.5">
                  <CoinIcon className="w-4 h-4" />
                  <span>{hud.coins}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={() => engineRef.current?.startRun()}
                className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm transition-colors cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
