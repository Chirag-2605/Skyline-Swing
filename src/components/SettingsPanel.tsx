import { Crosshair, Hand, Smartphone, Volume2, VolumeX, X } from 'lucide-react';
import { ControlMode, GameSettings } from '../game/types';

interface SettingsPanelProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onSelectControlMode?: (mode: ControlMode) => void;
  onCalibrateTilt?: () => void;
  tiltNotice?: string | null;
  onClose: () => void;
}

export function SettingsPanel({
  settings,
  onChange,
  onSelectControlMode,
  onCalibrateTilt,
  tiltNotice,
  onClose,
}: SettingsPanelProps) {
  const selectControl = (mode: ControlMode) => {
    if (onSelectControlMode) {
      onSelectControlMode(mode);
    } else {
      onChange({ ...settings, controlMode: mode });
    }
  };
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 18, 32, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Game settings"
    >
      <div
        className="w-full max-w-sm rounded-xl p-4 sm:p-5 text-slate-100 shadow-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto"
        style={{
          backgroundColor: 'rgba(17, 25, 40, 0.96)',
          border: '1px solid rgba(148, 163, 184, 0.25)',
        }}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-700/70">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-white">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3.5 sm:space-y-4">
          {/* Game mode selection */}
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">
              Game Mode
            </div>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-900/90 border border-slate-700/70">
              <button
                type="button"
                onClick={() => onChange({ ...settings, mode: 'classic' })}
                className={`py-2.5 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  settings.mode === 'classic'
                    ? 'bg-red-600 text-white shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                Classic (3 Lives)
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...settings, mode: 'chill' })}
                className={`py-2.5 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  settings.mode === 'chill'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                Chill (No Traps)
              </button>
            </div>
          </div>

          {/* Time of Day selection */}
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">
              Sky &amp; Time of Day
            </div>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-700/70">
              {(
                [
                  { value: 'auto', label: 'Auto' },
                  { value: 'day', label: 'Normal' },
                  { value: 'evening', label: 'Evening' },
                  { value: 'night', label: 'Night' },
                ] as const
              ).map((tod) => (
                <button
                  key={tod.value}
                  type="button"
                  onClick={() => onChange({ ...settings, timeOfDay: tod.value })}
                  className={`py-2 px-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    settings.timeOfDay === tod.value
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {tod.label}
                </button>
              ))}
            </div>
          </div>

          {/* Perspective selection */}
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">
              Camera Perspective
            </div>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-900/90 border border-slate-700/70">
              <button
                type="button"
                onClick={() => onChange({ ...settings, perspective: 'third-person' })}
                className={`py-2.5 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  settings.perspective === 'third-person'
                    ? 'bg-red-600 text-white shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                Third Person
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...settings, perspective: 'first-person' })}
                className={`py-2.5 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  settings.perspective === 'first-person'
                    ? 'bg-red-600 text-white shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                First Person
              </button>
            </div>
          </div>

          {/* Steering controls selection */}
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">
              Steering Controls
            </div>
            <div
              className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-900/90 border border-slate-700/70"
              role="group"
              aria-label="Steering controls"
            >
              <button
                type="button"
                onClick={() => selectControl('swipe')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  settings.controlMode === 'swipe'
                    ? 'bg-sky-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Hand className="w-4 h-4 shrink-0" />
                <span>Swipe</span>
              </button>
              <button
                type="button"
                onClick={() => selectControl('tilt')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  settings.controlMode === 'tilt'
                    ? 'bg-cyan-400 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>Tilt</span>
              </button>
            </div>

            {settings.controlMode === 'tilt' && (
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-[11px] text-slate-400 leading-snug">
                  Hold to swing, tilt phone to steer. Auto-centers on start.
                </p>
                <button
                  type="button"
                  onClick={onCalibrateTilt}
                  className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/35 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Recenter</span>
                </button>
              </div>
            )}

            {tiltNotice && (
              <p className="mt-1.5 text-[11px] font-medium text-amber-300" role="status">
                {tiltNotice}
              </p>
            )}
          </div>

          {/* Mute toggle */}
          <div className="flex items-center justify-between pt-1">
            <label htmlFor="mute-toggle" className="text-sm font-medium text-slate-200">
              Audio Output
            </label>
            <button
              id="mute-toggle"
              type="button"
              onClick={() => onChange({ ...settings, muted: !settings.muted })}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                settings.muted
                  ? 'bg-slate-800 text-slate-300 border border-slate-600'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{settings.muted ? 'Muted' : 'Sound On'}</span>
            </button>
          </div>

          {/* Music volume */}
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-300 mb-1.5">
              <label htmlFor="music-vol">Music Volume</label>
              <span className="tabular-nums font-display text-sm text-white">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              id="music-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              onChange={(e) =>
                onChange({ ...settings, musicVolume: Number(e.target.value) })
              }
              className="w-full accent-red-500 cursor-pointer"
            />
          </div>

          {/* SFX volume */}
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-300 mb-1.5">
              <label htmlFor="sfx-vol">Sound Effects</label>
              <span className="tabular-nums font-display text-sm text-white">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              id="sfx-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) =>
                onChange({ ...settings, sfxVolume: Number(e.target.value) })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Steering sensitivity */}
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-300 mb-1.5">
              <label htmlFor="steer-sens">Swing Sensitivity</label>
              <span className="tabular-nums font-display text-sm text-white">
                {settings.sensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              id="steer-sens"
              type="range"
              min={0.6}
              max={1.6}
              step={0.1}
              value={settings.sensitivity}
              onChange={(e) =>
                onChange({ ...settings, sensitivity: Number(e.target.value) })
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full py-2.5 px-4 rounded-lg bg-slate-100 text-slate-900 font-display font-bold text-base hover:bg-white transition-colors cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
}
