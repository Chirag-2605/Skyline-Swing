import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDeadzoneAndNormalize,
  computeTiltSteer,
  DEFAULT_TILT_CONFIG,
  getOrientedTiltAxes,
  normalizeScreenAngle,
  smoothTiltOutput,
} from './tilt';

test('normalizeScreenAngle snaps standard and negative orientation angles', () => {
  assert.equal(normalizeScreenAngle(0), 0);
  assert.equal(normalizeScreenAngle(90), 90);
  assert.equal(normalizeScreenAngle(180), 180);
  assert.equal(normalizeScreenAngle(270), 270);
  assert.equal(normalizeScreenAngle(-90), 270);
  assert.equal(normalizeScreenAngle(360), 0);
});

test('getOrientedTiltAxes maps portrait and landscape angles cleanly', () => {
  assert.deepEqual(getOrientedTiltAxes({ beta: 45, gamma: 12, screenAngle: 0 }), {
    roll: 12,
    pitch: 45,
  });
  assert.deepEqual(getOrientedTiltAxes({ beta: 10, gamma: -40, screenAngle: 90 }), {
    roll: 10,
    pitch: 40,
  });
  assert.deepEqual(getOrientedTiltAxes({ beta: -45, gamma: -12, screenAngle: 180 }), {
    roll: 12,
    pitch: 45,
  });
  assert.deepEqual(getOrientedTiltAxes({ beta: -10, gamma: 40, screenAngle: 270 }), {
    roll: 10,
    pitch: 40,
  });
  assert.deepEqual(getOrientedTiltAxes({ beta: -10, gamma: 40, screenAngle: -90 }), {
    roll: 10,
    pitch: 40,
  });
});

test('applyDeadzoneAndNormalize suppresses micro-tremor and ramps smoothly to ±1', () => {
  assert.equal(applyDeadzoneAndNormalize(0, 2.5, 22), 0);
  assert.equal(applyDeadzoneAndNormalize(2.4, 2.5, 22), 0);
  assert.equal(applyDeadzoneAndNormalize(-2.5, 2.5, 22), 0);

  const justOutside = applyDeadzoneAndNormalize(2.6, 2.5, 22);
  assert.ok(justOutside > 0 && justOutside < 0.02, `Expected tiny smooth ramp, got ${justOutside}`);

  const mid = applyDeadzoneAndNormalize(12.25, 2.5, 22);
  assert.ok(Math.abs(mid - 0.5) < 0.001, `Expected midpoint ~0.5, got ${mid}`);

  assert.equal(applyDeadzoneAndNormalize(30, 2.5, 22), 1);
  assert.equal(applyDeadzoneAndNormalize(-30, 2.5, 22), -1);
});

test('computeTiltSteer zeros at non-flat neutral holding angle and steers accurately in all directions', () => {
  const neutralSample = { beta: 46, gamma: -1.5, screenAngle: 0 };
  const calibration = getOrientedTiltAxes(neutralSample);

  assert.deepEqual(computeTiltSteer(neutralSample, calibration), { steerX: 0, steerY: 0 });

  const tiltRight = computeTiltSteer({ beta: 46, gamma: 22, screenAngle: 0 }, calibration);
  assert.ok(tiltRight.steerX > 0.95 && tiltRight.steerY === 0);

  const tiltLeft = computeTiltSteer({ beta: 46, gamma: -25, screenAngle: 0 }, calibration);
  assert.ok(tiltLeft.steerX < -0.95 && tiltLeft.steerY === 0);

  const tiltUp = computeTiltSteer({ beta: 64, gamma: -1.5, screenAngle: 0 }, calibration);
  assert.equal(tiltUp.steerX, 0);
  assert.equal(tiltUp.steerY, 1);

  const tiltDown = computeTiltSteer({ beta: 28, gamma: -1.5, screenAngle: 0 }, calibration);
  assert.equal(tiltDown.steerX, 0);
  assert.equal(tiltDown.steerY, -1);
});

test('computeTiltSteer works properly in landscape-left (90 deg) and landscape-right (270 deg)', () => {
  const leftNeutral = { beta: 0, gamma: -45, screenAngle: 90 };
  const leftCal = getOrientedTiltAxes(leftNeutral);
  const leftSteer = computeTiltSteer({ beta: 14, gamma: -56, screenAngle: 90 }, leftCal, DEFAULT_TILT_CONFIG);
  assert.ok(leftSteer.steerX > 0.5, `Expected positive X in 90 deg, got ${leftSteer.steerX}`);
  assert.ok(leftSteer.steerY > 0.4, `Expected positive Y in 90 deg, got ${leftSteer.steerY}`);

  const rightNeutral = { beta: 0, gamma: 45, screenAngle: 270 };
  const rightCal = getOrientedTiltAxes(rightNeutral);
  const rightSteer = computeTiltSteer({ beta: -14, gamma: 56, screenAngle: 270 }, rightCal, DEFAULT_TILT_CONFIG);
  assert.ok(rightSteer.steerX > 0.5, `Expected positive X in 270 deg, got ${rightSteer.steerX}`);
  assert.ok(rightSteer.steerY > 0.4, `Expected positive Y in 270 deg, got ${rightSteer.steerY}`);
});

test('smoothTiltOutput converges monotonically without overshoot and snaps near zero', () => {
  let state = { steerX: 0, steerY: 0 };
  for (let i = 0; i < 6; i++) {
    const next = smoothTiltOutput(state, { steerX: 1, steerY: -1 }, 0.016);
    assert.ok(next.steerX > state.steerX && next.steerX <= 1);
    assert.ok(next.steerY < state.steerY && next.steerY >= -1);
    state = next;
  }

  let decay = { steerX: 0.002, steerY: -0.002 };
  decay = smoothTiltOutput(decay, { steerX: 0, steerY: 0 }, 0.05);
  assert.deepEqual(decay, { steerX: 0, steerY: 0 });
});
