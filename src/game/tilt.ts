export interface TiltSample {
  beta: number;
  gamma: number;
  screenAngle: number;
}

export interface TiltAxes {
  roll: number;
  pitch: number;
}

export interface TiltConfig {
  deadzoneX: number;
  deadzoneY: number;
  maxAngleX: number;
  maxAngleY: number;
  smoothRateHz: number;
}

export interface TiltOutput {
  steerX: number;
  steerY: number;
}

export type TiltPermissionStatus = 'granted' | 'denied' | 'unsupported';

export const DEFAULT_TILT_CONFIG: TiltConfig = {
  deadzoneX: 2.5,
  deadzoneY: 3.0,
  maxAngleX: 22.0,
  maxAngleY: 18.0,
  smoothRateHz: 11.0,
};

function clampUnit(value: number): number {
  if (value > 1) return 1;
  if (value < -1) return -1;
  return value;
}

export function normalizeScreenAngle(rawAngle: number): 0 | 90 | 180 | 270 {
  const mod = ((Math.round(rawAngle / 90) * 90) % 360 + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) return mod;
  return 0;
}

/**
 * Maps raw W3C DeviceOrientation angles (beta, gamma) into screen-relative
 * steering axes:
 * - roll: positive when tilting the right edge of the screen downward (steer right)
 * - pitch: positive when pulling the top edge of the screen back toward the player (steer up)
 */
export function getOrientedTiltAxes(sample: TiltSample): TiltAxes {
  const angle = normalizeScreenAngle(sample.screenAngle);
  switch (angle) {
    case 90:
      return { roll: sample.beta, pitch: -sample.gamma };
    case 180:
      return { roll: -sample.gamma, pitch: -sample.beta };
    case 270:
      return { roll: -sample.beta, pitch: sample.gamma };
    case 0:
    default:
      return { roll: sample.gamma, pitch: sample.beta };
  }
}

/**
 * Applies a symmetric deadzone with smooth linear rescaling so steering
 * starts cleanly at 0 without a sudden jump at the deadzone threshold.
 */
export function applyDeadzoneAndNormalize(
  delta: number,
  deadzone: number,
  maxAngle: number,
): number {
  const abs = Math.abs(delta);
  if (abs <= deadzone || maxAngle <= deadzone) return 0;
  const scaled = (abs - deadzone) / (maxAngle - deadzone);
  return Math.sign(delta) * clampUnit(scaled);
}

/**
 * Computes normalized steering output relative to a calibrated neutral pose.
 */
export function computeTiltSteer(
  sample: TiltSample,
  calibration: TiltAxes,
  config: TiltConfig = DEFAULT_TILT_CONFIG,
): TiltOutput {
  const axes = getOrientedTiltAxes(sample);
  const deltaRoll = axes.roll - calibration.roll;
  const deltaPitch = axes.pitch - calibration.pitch;

  return {
    steerX: applyDeadzoneAndNormalize(deltaRoll, config.deadzoneX, config.maxAngleX),
    steerY: applyDeadzoneAndNormalize(deltaPitch, config.deadzoneY, config.maxAngleY),
  };
}

/**
 * Frame-rate-independent exponential smoothing for tilt steering values.
 */
export function smoothTiltOutput(
  prev: TiltOutput,
  target: TiltOutput,
  dt: number,
  smoothRateHz = DEFAULT_TILT_CONFIG.smoothRateHz,
): TiltOutput {
  const safeDt = Math.max(0, Math.min(dt, 0.1));
  const alpha = 1 - Math.exp(-smoothRateHz * safeDt);
  const steerX = prev.steerX + (target.steerX - prev.steerX) * alpha;
  const steerY = prev.steerY + (target.steerY - prev.steerY) * alpha;
  return {
    steerX: Math.abs(steerX) < 0.002 && target.steerX === 0 ? 0 : clampUnit(steerX),
    steerY: Math.abs(steerY) < 0.002 && target.steerY === 0 ? 0 : clampUnit(steerY),
  };
}

export function getCurrentScreenAngle(): 0 | 90 | 180 | 270 {
  if (typeof window === 'undefined') return 0;
  const orientationAngle = window.screen?.orientation?.angle;
  if (typeof orientationAngle === 'number' && Number.isFinite(orientationAngle)) {
    return normalizeScreenAngle(orientationAngle);
  }
  const legacyAngle = (window as unknown as { orientation?: number }).orientation;
  if (typeof legacyAngle === 'number' && Number.isFinite(legacyAngle)) {
    return normalizeScreenAngle(legacyAngle);
  }
  return 0;
}

export function isTiltSupported(): boolean {
  return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
}

/**
 * Requests DeviceOrientation permission when required (iOS 13+ Safari).
 * Call directly inside a user gesture handler (e.g. button click).
 */
export async function requestTiltPermission(): Promise<TiltPermissionStatus> {
  if (!isTiltSupported()) return 'unsupported';
  const ctor = DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof ctor.requestPermission === 'function') {
    try {
      const result = await ctor.requestPermission();
      return result === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }
  return 'granted';
}
