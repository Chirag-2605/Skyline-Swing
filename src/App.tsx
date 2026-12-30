import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Eye,
  Flame,
  Hand,
  Heart,
  Leaf,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  Sunset,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CoinIcon, PowerUpIcon, TitleLockup } from './components/GameIcons';
import { SettingsPanel } from './components/SettingsPanel';
import { GameEngine, loadSavedSettings } from './game/GameEngine';
import { requestTiltPermission } from './game/tilt';
import {
  ControlMode,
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
  const [tiltNotice, setTiltNotice] = useState<string | null>(null);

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

  const handleSelectControlMode = async (mode: ControlMode) => {
    if (mode === 'swipe') {
      setTiltNotice(null);
      handleSettingsChange({ ...settings, controlMode: 'swipe' });
      return;
    }

    const perm = await requestTiltPermission();
    if (perm === 'granted') {
      setTiltNotice(null);
      handleSettingsChange({ ...settings, controlMode: 'tilt' });
    } else if (perm === 'denied') {
      setTiltNotice('Motion permission denied — staying on Swipe.');
      handleSettingsChange({ ...settings, controlMode: 'swipe' });
    } else {
      setTiltNotice('Tilt sensor is not available on this device.');
      handleSettingsChange({ ...settings, controlMode: 'swipe' });
    }
  };

  const handleStartRun = () => {
    if (settings.controlMode === 'tilt') {
      void requestTiltPermission().then((perm) => {
        if (perm !== 'granted') {
          setTiltNotice('Motion permission denied — staying on Swipe.');
          handleSettingsChange({ ...settings, controlMode: 'swipe' });
        }
      });
    }
    engineRef.current?.startRun();
  };

  const handleCalibrateTilt = () => {
    engineRef.current?.calibrateTilt(true);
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
            viewBox="0 0 44 44"
            className="w-9 h-9 sm:w-11 sm:h-11 overflow-visible"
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
          const ringScale = Math.max(0.65, Math.min(1.25, 0.65 + target.distance / 75));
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
                viewBox="0 0 68 68"
                className="w-12 h-12 sm:w-[64px] sm:h-[64px]"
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
                className="text-center font-display text-[11px] sm:text-xs font-bold hud-text-shadow tabular-nums -mt-1"
                style={{ color: target.threatClose ? '#fecaca' : '#fed7aa' }}
              >
                {target.distance}m
              </div>
            </div>
          );
        })}

      {/* TITLE SCREEN OVERLAY */}
      {isTitle && !settingsOpen && (
        <main className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-area-title">
          {/* Top Zone: Corner Utility Icons + Centered Logo floating over the open sky */}
          <div className="w-full flex flex-col items-center">
            <div className="w-full flex items-center justify-between gap-2 min-h-[42px]">
              {/* Left: Trophy Best Score (if any) */}
              {hud.bestScore > 0 ? (
                <div
                  className="pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white shadow-lg"
                  style={{
                    backgroundColor: 'rgba(15, 23, 42, 0.78)',
                    border: '2px solid rgba(251, 191, 36, 0.55)',
                  }}
                >
                  <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="font-display text-sm font-bold text-amber-300 tabular-nums leading-none">
                    {hud.bestScore.toLocaleString()}
                  </span>
                </div>
              ) : (
                <div className="w-10" aria-hidden="true" />
              )}

              {/* Right: Crisp tactile Mute & Settings icon buttons */}
              <div className="flex items-center gap-2 pointer-events-auto">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
                  className="arcade-btn-secondary w-11 h-11 flex items-center justify-center rounded-xl text-white cursor-pointer"
                >
                  {settings.muted ? (
                    <VolumeX className="w-5 h-5" />
                  ) : (
                    <Volume2 className="w-5 h-5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Settings"
                  className="arcade-btn-secondary w-11 h-11 flex items-center justify-center rounded-xl text-white cursor-pointer"
                >
                  <Settings className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="mt-1 sm:mt-2 w-full flex justify-center">
              <TitleLockup />
            </div>
          </div>

          {/* Center stays wide-open so the live swinging hero owns the frame */}

          {/* Bottom Thumb Zone: Big tactile PLAY CTA + symmetrical quick-toggles */}
          <div className="w-full max-w-[330px] [@media(max-height:500px)]:max-w-[820px] mx-auto flex flex-col items-center gap-2 [@media(max-height:500px)]:gap-1.5 pb-1 [@media(max-height:500px)]:pb-0">
            <button
              type="button"
              data-start="true"
              onClick={handleStartRun}
              className="arcade-btn-play w-full [@media(max-height:500px)]:max-w-[230px] flex items-center justify-center gap-3 py-3.5 [@media(max-height:500px)]:py-2 px-8 rounded-2xl text-white font-display font-bold italic text-2xl [@media(max-height:500px)]:text-xl tracking-wider uppercase cursor-pointer"
            >
              <Play className="w-6 h-6 [@media(max-height:500px)]:w-5 [@media(max-height:500px)]:h-5 fill-current" />
              <span>Play</span>
            </button>

            <div className="w-full flex flex-col [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-stretch [@media(max-height:500px)]:justify-center gap-2 [@media(max-height:500px)]:gap-1.5 pointer-events-auto">
              {/* Symmetrical 2-column quick switches: Mode & Camera */}
              <div className="w-full [@media(max-height:500px)]:w-auto [@media(max-height:500px)]:flex [@media(max-height:500px)]:gap-1.5 grid grid-cols-2 gap-2">
                <div
                  className="grid grid-cols-2 [@media(max-height:500px)]:flex gap-1 p-1 rounded-xl shadow-lg"
                  style={{
                    backgroundColor: 'rgba(15, 23, 42, 0.82)',
                    border: '2px solid rgba(15, 23, 42, 0.95)',
                  }}
                  role="group"
                  aria-label="Game mode"
                >
                  <button
                    type="button"
                    onClick={() => handleSettingsChange({ ...settings, mode: 'classic' })}
                    className={`flex items-center justify-center gap-1 py-2 [@media(max-height:500px)]:py-1.5 px-1.5 [@media(max-height:500px)]:px-2.5 rounded-lg text-[11px] font-display font-bold uppercase tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                      settings.mode === 'classic'
                        ? 'bg-red-500 text-white shadow-[inset_0_-2px_0_rgba(127,29,29,0.7)]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5 shrink-0" />
                    <span>Classic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSettingsChange({ ...settings, mode: 'chill' })}
                    className={`flex items-center justify-center gap-1 py-2 [@media(max-height:500px)]:py-1.5 px-1.5 [@media(max-height:500px)]:px-2.5 rounded-lg text-[11px] font-display font-bold uppercase tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                      settings.mode === 'chill'
                        ? 'bg-emerald-400 text-slate-950 shadow-[inset_0_-2px_0_rgba(6,95,70,0.45)]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Leaf className="w-3.5 h-3.5 shrink-0" />
                    <span>Chill</span>
                  </button>
                </div>

                <div
                  className="grid grid-cols-2 [@media(max-height:500px)]:flex gap-1 p-1 rounded-xl shadow-lg"
                  style={{
                    backgroundColor: 'rgba(15, 23, 42, 0.82)',
                    border: '2px solid rgba(15, 23, 42, 0.95)',
                  }}
                  role="group"
                  aria-label="Camera perspective"
                >
                  <button
                    type="button"
                    onClick={() =>
                      handleSettingsChange({ ...settings, perspective: 'third-person' })
                    }
                    className={`flex items-center justify-center gap-1 py-2 [@media(max-height:500px)]:py-1.5 px-1.5 [@media(max-height:500px)]:px-2.5 rounded-lg text-[11px] font-display font-bold uppercase tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                      settings.perspective === 'third-person'
                        ? 'bg-amber-400 text-slate-950 shadow-[inset_0_-2px_0_rgba(146,64,14,0.45)]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <span>3rd POV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSettingsChange({ ...settings, perspective: 'first-person' })
                    }
                    className={`flex items-center justify-center gap-1 py-2 [@media(max-height:500px)]:py-1.5 px-1.5 [@media(max-height:500px)]:px-2.5 rounded-lg text-[11px] font-display font-bold uppercase tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                      settings.perspective === 'first-person'
                        ? 'bg-amber-400 text-slate-950 shadow-[inset_0_-2px_0_rgba(146,64,14,0.45)]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <span>1st POV</span>
                  </button>
                </div>
              </div>

              {/* Symmetrical Swipe vs Tilt control toggle */}
              <div
                className="w-full [@media(max-height:500px)]:w-auto [@media(max-height:500px)]:flex [@media(max-height:500px)]:shrink-0 grid grid-cols-2 gap-1 p-1 rounded-xl shadow-lg"
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.82)',
                  border: '2px solid rgba(15, 23, 42, 0.95)',
                }}
                role="group"
                aria-label="Steering controls"
              >
                <button
                  type="button"
                  onClick={() => void handleSelectControlMode('swipe')}
                  className={`flex items-center justify-center gap-1 py-1.5 px-2 [@media(max-height:500px)]:px-2.5 rounded-lg text-[11px] font-display font-bold uppercase tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                    settings.controlMode === 'swipe'
                      ? 'bg-sky-400 text-slate-950 shadow-[inset_0_-2px_0_rgba(12,74,110,0.45)]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5 shrink-0" />
                  <span>Swipe</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSelectControlMode('tilt')}
                  className={`flex items-center justify-center gap-1 py-1.5 px-2 [@media(max-height:500px)]:px-2.5 rounded-lg text-[11px] font-display font-bold uppercase tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                    settings.controlMode === 'tilt'
                      ? 'bg-cyan-300 text-slate-950 shadow-[inset_0_-2px_0_rgba(14,116,144,0.45)]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Tilt</span>
                </button>
              </div>

              {/* Clean 4-column Sky/Time icon dock */}
              <div
                className="w-full [@media(max-height:500px)]:w-auto [@media(max-height:500px)]:flex gap-1 p-1 rounded-xl shadow-lg grid grid-cols-4"
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.82)',
                  border: '2px solid rgba(15, 23, 42, 0.95)',
                }}
                role="group"
                aria-label="Time of day"
              >
                {(
                  [
                    { value: 'auto', label: 'Auto', Icon: Sparkles, activeClass: 'bg-sky-400 text-slate-950 shadow-[inset_0_-2px_0_rgba(12,74,110,0.45)]' },
                    { value: 'day', label: 'Day', Icon: Sun, activeClass: 'bg-amber-300 text-slate-950 shadow-[inset_0_-2px_0_rgba(146,64,14,0.45)]' },
                    { value: 'evening', label: 'Eve', Icon: Sunset, activeClass: 'bg-orange-400 text-slate-950 shadow-[inset_0_-2px_0_rgba(124,45,18,0.45)]' },
                    { value: 'night', label: 'Night', Icon: Moon, activeClass: 'bg-indigo-400 text-slate-950 shadow-[inset_0_-2px_0_rgba(49,46,129,0.5)]' },
                  ] as const
                ).map(({ value, label, Icon, activeClass }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => handleSettingsChange({ ...settings, timeOfDay: value })}
                    className={`flex items-center justify-center gap-1 py-2 [@media(max-height:500px)]:py-1.5 px-1 [@media(max-height:500px)]:px-2 rounded-lg text-[11px] font-display font-bold uppercase tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                      settings.timeOfDay === value
                        ? activeClass
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {tiltNotice && (
              <div
                className="pointer-events-auto text-[11px] font-semibold text-amber-200 hud-text-shadow text-center"
                role="status"
              >
                {tiltNotice}
              </div>
            )}

            {/* Minimal touch hint right inside the bottom safe area */}
            <div className="pt-0.5 flex items-center justify-center gap-2 text-[11px] font-medium text-white/95 hud-text-shadow">
              <span>Hold to Swing</span>
              <span aria-hidden="true">·</span>
              <span>{settings.controlMode === 'tilt' ? 'Tilt to Steer' : 'Drag to Steer'}</span>
              <span aria-hidden="true">·</span>
              <span>Release to Launch</span>
            </div>
          </div>
        </main>
      )}

      {/* ACTIVE GAMEPLAY HUD (mobile-first two-row top bar so utility buttons never clip off-screen) */}
      {isPlaying && (
        <div className="pointer-events-none fixed inset-0 z-20 safe-area-hud flex flex-col justify-between">
          <div className="flex flex-col gap-1.5 w-full">
            {/* Row 1: Score + Lives on left, POV/Mute/Pause always inside top-right safe area */}
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="font-display text-3xl sm:text-4xl font-bold text-white tabular-nums leading-none hud-outline hud-text-shadow"
                  data-testid="hud-score"
                >
                  {hud.score.toLocaleString()}
                </div>

                {hud.mode === 'classic' ? (
                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    data-testid="hud-lives"
                    aria-label={`${hud.lives} of ${hud.maxLives} lives remaining`}
                  >
                    {Array.from({ length: hud.maxLives }).map((_, idx) => {
                      const alive = idx < hud.lives;
                      return (
                        <Heart
                          key={idx}
                          className={`w-5 h-5 sm:w-6 sm:h-6 transition-transform duration-200 ${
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
                    className="px-2 py-0.5 rounded-md text-[11px] font-display font-bold tracking-wide text-slate-950 bg-emerald-400 shadow shrink-0"
                    data-testid="hud-chill-badge"
                  >
                    Chill
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
                {settings.controlMode === 'tilt' && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleCalibrateTilt();
                    }}
                    title="Recenter tilt angle"
                    aria-label="Recenter tilt angle"
                    className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-cyan-300 hover:bg-slate-800/90 active:scale-95 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: 'rgba(15, 23, 42, 0.78)',
                      border: '1px solid rgba(34, 211, 238, 0.45)',
                    }}
                  >
                    <Crosshair className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleTogglePerspective();
                  }}
                  title="Switch camera perspective (V)"
                  aria-label="Switch camera perspective"
                  className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-white hover:bg-slate-800/90 active:scale-95 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(15, 23, 42, 0.78)',
                    border: '1px solid rgba(248, 250, 252, 0.22)',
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
                  className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-white hover:bg-slate-800/90 active:scale-95 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(15, 23, 42, 0.78)',
                    border: '1px solid rgba(248, 250, 252, 0.22)',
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
                  className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-white hover:bg-slate-800/90 active:scale-95 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(15, 23, 42, 0.78)',
                    border: '1px solid rgba(248, 250, 252, 0.22)',
                  }}
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Row 2: Distance/Coins/Streak on left, compact speedometer on right */}
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white hud-text-shadow min-w-0">
                <span className="font-display tabular-nums text-sm sm:text-base whitespace-nowrap" data-testid="hud-distance">
                  {hud.distance} m
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="flex items-center gap-1 font-display tabular-nums text-sm sm:text-base text-amber-300 whitespace-nowrap" data-testid="hud-coins">
                  <CoinIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  {hud.coins}
                </span>
                {hud.combo >= 2 && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="font-display text-xs sm:text-sm font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                      {hud.combo}x
                    </span>
                  </>
                )}
              </div>

              {/* Compact speed readout */}
              <div
                className="flex items-center gap-2 px-2 py-1 rounded-lg shrink-0"
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.74)',
                  border: '1px solid rgba(248, 250, 252, 0.2)',
                }}
              >
                <div className="w-16 sm:w-24 h-2 rounded-full bg-slate-800 border border-slate-600/70 relative overflow-hidden">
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
                <span className="font-display text-[11px] sm:text-xs font-bold text-white tabular-nums whitespace-nowrap min-w-[46px] text-right">
                  {hud.speedKmh} km/h
                </span>
              </div>
            </div>

            {/* Active Power-Up Timers */}
            {hud.activePowerUps.length > 0 && (
              <div className="flex flex-col items-end gap-1 pt-0.5">
                {hud.activePowerUps.map((pu) => {
                  const meta = POWERUP_META[pu.type];
                  const pct = Math.max(0, Math.min(100, (pu.remaining / pu.duration) * 100));
                  return (
                    <div
                      key={pu.type}
                      className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg"
                      style={{
                        backgroundColor: 'rgba(15, 23, 42, 0.8)',
                        border: `1px solid ${meta.color}`,
                      }}
                    >
                      <PowerUpIcon type={pu.type} className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-[11px] font-semibold text-white whitespace-nowrap">
                        {meta.label}
                      </span>
                      <div className="w-10 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                        <div
                          className="h-full"
                          style={{ width: `${pct}%`, backgroundColor: meta.color }}
                        />
                      </div>
                      <span className="font-display text-[11px] text-slate-200 tabular-nums w-5 text-right">
                        {pu.remaining.toFixed(0)}s
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Center-upper transient callout (Sweet Release, Near Miss, Power-Up) */}
          {hud.callout && (
            <div
              key={hud.callout.id}
              className="fixed left-1/2 top-[22%] -translate-x-1/2 text-center pointer-events-none px-3 w-full max-w-xs"
            >
              <div
                className={`font-display text-xl sm:text-2xl font-bold italic hud-outline hud-text-shadow ${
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
                <div className="font-display text-base sm:text-lg font-bold text-white hud-text-shadow tabular-nums">
                  {hud.callout.sublabel}
                </div>
              )}
            </div>
          )}

          {/* Bottom Rear Missile Warning Indicator (clamped inside narrow mobile screens) */}
          <div className="flex items-end justify-center h-11">
            {hud.missileWarning.active && (
              <div
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-white shadow-lg"
                style={{
                  backgroundColor: 'rgba(185, 28, 28, 0.9)',
                  border: '1px solid #fca5a5',
                  transform: `translateX(${Math.max(-64, Math.min(64, hud.missileWarning.xOffset * 70))}px)`,
                }}
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                <span className="font-display text-xs font-bold tracking-wide whitespace-nowrap">
                  Missile Rear
                </span>
                <span className="font-display text-xs font-bold text-amber-200 tabular-nums whitespace-nowrap">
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
            className="w-full max-w-xs sm:max-w-sm rounded-xl p-4 sm:p-6 text-center text-white shadow-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto"
            style={{
              backgroundColor: 'rgba(17, 25, 40, 0.96)',
              border: '1px solid rgba(148, 163, 184, 0.25)',
            }}
          >
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide">Paused</h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300 tabular-nums">
              {hud.distance} m · {hud.score.toLocaleString()} pts
            </p>

            <div className="mt-4 sm:mt-6 flex flex-col gap-2">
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
            className="w-full max-w-xs sm:max-w-sm rounded-xl p-4 sm:p-6 text-center text-white shadow-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto"
            style={{
              backgroundColor: 'rgba(17, 25, 40, 0.96)',
              border: '1px solid rgba(148, 163, 184, 0.28)',
            }}
          >
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-red-400 tracking-wide">
              Run Over
            </h2>
            {hud.deathReason && (
              <p className="mt-1 text-xs font-medium text-slate-300">
                {hud.deathReason}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5 text-left">
              <div className="p-2.5 sm:p-3.5 rounded-lg bg-slate-900/90 border border-slate-700/70">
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
          onSelectControlMode={(mode) => void handleSelectControlMode(mode)}
          onCalibrateTilt={handleCalibrateTilt}
          tiltNotice={tiltNotice}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
