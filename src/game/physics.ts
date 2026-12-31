import {
  AnchorData,
  ObstacleBox,
  PlayerPhysicsState,
  SwingInput,
  Vec3,
  WORLD,
} from './types';

export interface DifficultyParams {
  targetForwardSpeed: number;
  obstacleChance: number;
  maxObstaclesPerChunk: number;
  maxMissiles: number;
  missileInterval: number;
  movingDroneSpeed: number;
  anchorGapScale: number;
  tier: number;
}

export interface CoinProximityParams {
  pullRadius: number;
  collectRadius: number;
  pullSpeed: number;
}

export interface ReleaseResult {
  released: boolean;
  sweetSpot: boolean;
  boostSpeed: number;
}

export type CollisionResult = 'none' | 'hit' | 'near-miss';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function vecLength(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

export function vecDist(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Computes how many physics substeps to run for a given speed and timestep
 * so displacement per substep stays small even past 250-350+ km/h without
 * spiraling on slow frames.
 */
export function computeAdaptiveSubsteps(
  speedMetersPerSec: number,
  dt: number,
  maxStepMeters = 1.15,
  maxSubsteps = 6,
): number {
  if (dt <= 0 || speedMetersPerSec <= 0) return 1;
  const dist = speedMetersPerSec * dt;
  if (dist <= maxStepMeters) return 1;
  return Math.min(maxSubsteps, Math.ceil(dist / maxStepMeters));
}

/**
 * Zero-allocation exact swept sphere-vs-sphere test between two moving points
 * (e.g. player and homing missile) over t in [0, 1].
 */
export function checkSphereSwept(
  prevA: Vec3,
  currA: Vec3,
  prevB: Vec3,
  currB: Vec3,
  combinedRadius: number,
): boolean {
  const p0x = prevA.x - prevB.x;
  const p0y = prevA.y - prevB.y;
  const p0z = prevA.z - prevB.z;

  const dx = (currA.x - currB.x) - p0x;
  const dy = (currA.y - currB.y) - p0y;
  const dz = (currA.z - currB.z) - p0z;

  const lenSq = dx * dx + dy * dy + dz * dz;
  let t = 0;
  if (lenSq > 1e-10) {
    t = clamp(-(p0x * dx + p0y * dy + p0z * dz) / lenSq, 0, 1);
  }
  const qx = p0x + dx * t;
  const qy = p0y + dy * t;
  const qz = p0z + dz * t;
  return qx * qx + qy * qy + qz * qz <= combinedRadius * combinedRadius;
}

export function computeDifficulty(distanceMeters: number, chill = false): DifficultyParams {
  const d = Math.max(0, distanceMeters);
  if (chill) {
    const gentle = 1 - Math.exp(-d / 2000);
    return {
      targetForwardSpeed: WORLD.BASE_FORWARD_SPEED + 7.5 * gentle,
      obstacleChance: 0,
      maxObstaclesPerChunk: 0,
      maxMissiles: 0,
      missileInterval: 99,
      movingDroneSpeed: 0,
      anchorGapScale: 1.0,
      tier: 1,
    };
  }
  // Smooth asymptotic ramp starting gentle and steadily increasing challenge over distance
  const progress = 1 - Math.exp(-d / 1350);
  const tier = Math.min(8, Math.floor(d / 350) + 1);
  return {
    targetForwardSpeed:
      WORLD.BASE_FORWARD_SPEED +
      (WORLD.MAX_FORWARD_SPEED - WORLD.BASE_FORWARD_SPEED) * progress,
    obstacleChance: 0.24 + 0.68 * progress,
    maxObstaclesPerChunk: d < 420 ? 1 : d < 1050 ? 2 : 3,
    maxMissiles: d < 320 ? 0 : d < 760 ? 1 : d < 1350 ? 2 : 3,
    missileInterval: 12.5 - 5.6 * progress,
    movingDroneSpeed: 3.0 + 5.0 * progress,
    anchorGapScale: 1.0 + 0.28 * progress,
    tier,
  };
}

export function getCoinProximityParams(
  magnetActive: boolean,
  isSwinging: boolean,
): CoinProximityParams {
  if (magnetActive) {
    return {
      pullRadius: 34.0,
      collectRadius: 4.0,
      pullSpeed: 24.0,
    };
  }
  return {
    pullRadius: isSwinging ? 8.6 : 6.8,
    collectRadius: 3.1,
    pullSpeed: 16.5,
  };
}

export function scoreAnchorCandidate(
  playerPos: Vec3,
  playerVel: Vec3,
  anchor: AnchorData,
  steerX = 0,
  aimPoint?: Vec3 | null,
): number {
  // Player travels toward -Z. Valid anchors are ahead of the player (or nearly overhead).
  const dz = playerPos.z - anchor.pos.z;
  if (dz < -4 || dz > WORLD.MAX_ROPE_LENGTH) return -Infinity;

  const dist = vecDist(playerPos, anchor.pos);
  if (dist < 6 || dist > WORLD.MAX_ROPE_LENGTH) return -Infinity;

  // Allow high, mid, and low anchors even when soaring above rooftops
  const dy = anchor.pos.y - playerPos.y;
  if (dy < -24) return -Infinity;

  // Ideal forward lead distance scales with speed
  const idealDz = clamp(Math.abs(playerVel.z) * 0.95, 16, 42);
  const dzScore = 40 - Math.abs(dz - idealDz) * 0.95;

  // Height bonus for overhead/high side anchors
  const heightScore = clamp(dy, -8, 28) * 1.5;

  // Slight steering preference (left/right)
  const lateralDelta = anchor.pos.x - playerPos.x;
  const steerBonus = steerX !== 0 ? Math.sign(steerX) * Math.sign(lateralDelta) * 8 : 0;

  // Subtle centering penalty if anchor is extremely far across the canyon
  const lateralPenalty = Math.abs(lateralDelta) * 0.42;

  // If mouse aim target is provided, heavily reward proximity to the ray/aim point
  let aimScore = 0;
  if (aimPoint) {
    const aimDist = Math.hypot(
      anchor.pos.x - aimPoint.x,
      anchor.pos.y - aimPoint.y,
    );
    aimScore = clamp(32 - aimDist * 1.4, -10, 32);
  }

  return dzScore + heightScore + steerBonus - lateralPenalty + aimScore;
}

export function findBestAnchor(
  playerPos: Vec3,
  playerVel: Vec3,
  anchors: AnchorData[],
  steerX = 0,
  excludeId: number | null = null,
  aimPoint?: Vec3 | null,
): AnchorData | null {
  let best: AnchorData | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    if (excludeId !== null && a.id === excludeId) continue;
    const s = scoreAnchorCandidate(playerPos, playerVel, a, steerX, aimPoint);
    if (s > bestScore) {
      bestScore = s;
      best = a;
    }
  }
  return best;
}

export function attachWeb(
  state: PlayerPhysicsState,
  anchor: AnchorData,
  superSwingActive = false,
): void {
  const dx = state.pos.x - anchor.pos.x;
  const dy = state.pos.y - anchor.pos.y;
  const dz = state.pos.z - anchor.pos.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;

  const wasGrounded = state.isGrounded;
  state.isGrounded = false;
  state.isSwinging = true;
  state.anchorId = anchor.id;
  state.anchorPos = { x: anchor.pos.x, y: anchor.pos.y, z: anchor.pos.z };
  // Start rope at exact current distance (never shorter!) so attaching NEVER teleports the player on frame 1
  state.ropeLength = Math.max(dist, WORLD.MIN_ROPE_LENGTH);
  state.swingTime = 0;
  state.coyoteTime = 0.12;

  // Gently shed outward radial velocity without snapping or jerking position
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;
  const radialVel = state.vel.x * nx + state.vel.y * ny + state.vel.z * nz;
  if (radialVel > 0) {
    state.vel.x -= nx * radialVel * 0.65;
    state.vel.y -= ny * radialVel * 0.65;
    state.vel.z -= nz * radialVel * 0.65;
  }

  // Smooth takeoff acceleration from standstill when launching off the road in Chill Mode
  if (wasGrounded) {
    const zipBonus = superSwingActive ? 1.25 : 1.0;
    state.vel.x += -nx * 3.8 * zipBonus;
    state.vel.y = Math.max(state.vel.y, 7.4 * zipBonus);
    state.vel.z = Math.min(state.vel.z, -12.6 * zipBonus);
    state.zipCooldown = 0.5;
    return;
  }

  // Very gentle initial nudge; primary web-zip pull ramps smoothly inside stepPlayerPhysics
  const tapScale = state.zipCooldown > 0 ? 0.15 : 1.0;
  const zipBonus = superSwingActive ? 1.3 : 1.0;
  const softNudge = 1.6 * zipBonus * tapScale;
  state.vel.x += -nx * softNudge * 0.55;
  state.vel.y += Math.max(-ny * softNudge * 0.4, 0.35 * zipBonus * tapScale);
  state.vel.z -= 0.18 * zipBonus * tapScale;
  state.zipCooldown = 0.62;
}

export function releaseWeb(
  state: PlayerPhysicsState,
  superSwingActive = false,
): ReleaseResult {
  void superSwingActive;
  if (!state.isSwinging) {
    return { released: false, sweetSpot: false, boostSpeed: 0 };
  }

  const heldTime = state.swingTime;
  state.isSwinging = false;
  state.anchorId = null;
  state.anchorPos = null;
  state.coyoteTime = 0.11;

  // Strictly preserve instantaneous world-space velocity (vx, vy, vz) on release
  // so transitioning to free flight follows the exact pendulum tangent arc with no snap or pop.
  const speed = vecLength(state.vel);
  const sweetSpot =
    heldTime >= 0.34 &&
    state.vel.y > 0.5 &&
    state.vel.z < -18;

  return { released: true, sweetSpot, boostSpeed: speed };
}

export function stepPlayerPhysics(
  state: PlayerPhysicsState,
  input: SwingInput,
  dt: number,
  targetForwardSpeed: number,
  options: {
    superSwing?: boolean;
    speedBoost?: boolean;
    openingAssist?: boolean;
    chillRestOnGround?: boolean;
  } = {},
): void {
  const safeDt = clamp(dt, 0, 0.05);
  if (safeDt <= 0) return;

  const superMult = options.superSwing ? 1.42 : 1.0;
  const speedBoostMult = options.speedBoost ? 1.45 : 1.0;
  const desiredFwd = targetForwardSpeed * speedBoostMult;

  if (state.coyoteTime > 0) {
    state.coyoteTime = Math.max(0, state.coyoteTime - safeDt);
  }
  if (state.zipCooldown > 0) {
    state.zipCooldown = Math.max(0, state.zipCooldown - safeDt);
  }

  if (state.isGrounded && !state.isSwinging && !state.isFalling) {
    // Resting cleanly on the road until the player shoots a web again
    state.pos.y = WORLD.FLOOR_Y;
    state.vel.x = 0;
    state.vel.y = 0;
    state.vel.z = 0;
    state.forwardSpeed = 0;
    const bankBlend = 1 - Math.exp(-10 * safeDt);
    state.rollAngle += (0 - state.rollAngle) * bankBlend;
    state.pitchAngle += (0 - state.pitchAngle) * bankBlend;
    return;
  }

  if (state.isFalling) {
    // Tumble fall toward street after impact — hard clamped at FLOOR_Y so player NEVER falls below road
    state.vel.y += WORLD.GRAVITY * 1.15 * safeDt;
    state.vel.x *= Math.exp(-1.5 * safeDt);
    state.vel.z *= Math.exp(-2.2 * safeDt);
    state.pos.x += state.vel.x * safeDt;
    state.pos.y += state.vel.y * safeDt;
    state.pos.z += state.vel.z * safeDt;
    state.pos.x = clamp(state.pos.x, -WORLD.PLAY_HALF_WIDTH, WORLD.PLAY_HALF_WIDTH);
    if (state.pos.y <= WORLD.FLOOR_Y) {
      state.pos.y = WORLD.FLOOR_Y;
      state.vel.y = 0;
      state.vel.z *= Math.exp(-5.5 * safeDt);
    }
    state.forwardSpeed = Math.abs(state.vel.z);
    return;
  }

  // Apply gravity
  state.vel.y += WORLD.GRAVITY * safeDt;

  // Player directional control: lateral carving & vertical adjustment
  const lateralForce = state.isSwinging ? 38.0 * superMult : 24.0;
  state.vel.x += input.steerX * lateralForce * safeDt;

  // Slight aerodynamic damping on lateral velocity so swinging feels fluid not icy
  const xDamp = state.isSwinging ? 1.6 : 2.35;
  state.vel.x *= Math.exp(-xDamp * safeDt);

  // Air steering vertically when not swinging (subtle glide control)
  if (!state.isSwinging && input.steerY !== 0) {
    state.vel.y += input.steerY * 14.0 * safeDt;
  }

  // Smoothly fade artificial forward/reel/pump forces to 0 as the player climbs past the nadir
  // so the downward swing stays punchy while the upward arc follows pure pendulum momentum.
  const climbFade = state.isSwinging ? 1 - smoothstep(0.0, 4.5, state.vel.y) : 1.0;

  // Maintain endless forward momentum smoothly along -Z (fades out while ascending on a web)
  const currentFwd = -state.vel.z;
  const fwdAccelRate = state.isSwinging ? 1.9 * climbFade : 1.15;
  let nextFwd = currentFwd;
  if (currentFwd < desiredFwd) {
    if (fwdAccelRate > 0) {
      nextFwd += (desiredFwd - currentFwd) * Math.min(1, safeDt * fwdAccelRate * 2.2);
    }
  } else {
    // Gradually bleed excess boost speed back toward cruise speed (also tapered on upward arc)
    const bleedRate = state.isSwinging ? 0.55 * climbFade : 0.55;
    nextFwd += (desiredFwd - currentFwd) * Math.min(1, safeDt * bleedRate);
  }
  state.vel.z = -Math.max(0, nextFwd);

  if (state.isSwinging && state.anchorPos) {
    state.swingTime += safeDt;

    // W reels in faster, S lets out rope
    if (input.steerY !== 0) {
      state.ropeLength = clamp(
        state.ropeLength - input.steerY * 18.0 * safeDt,
        WORLD.MIN_ROPE_LENGTH,
        WORLD.MAX_ROPE_LENGTH,
      );
    }

    // Continuous active web-reel pull only during the initial downward catch phase
    const toAx = state.anchorPos.x - state.pos.x;
    const toAy = state.anchorPos.y - state.pos.y;
    const toAz = state.anchorPos.z - state.pos.z;
    const distToAnchor = Math.sqrt(toAx * toAx + toAy * toAy + toAz * toAz) || 1;
    const dirX = toAx / distToAnchor;
    const dirY = toAy / distToAnchor;
    const dirZ = toAz / distToAnchor;

    // Smooth ease-in -> ease-out catch pull that yields cleanly once ascending
    if (state.swingTime < 0.62 && climbFade > 0.01 && distToAnchor > WORLD.MIN_ROPE_LENGTH) {
      const rampIn = smoothstep(0.0, 0.14, state.swingTime);
      const pullFade = 1 - smoothstep(0.18, 0.62, state.swingTime);
      const envelope = rampIn * pullFade * climbFade;
      const reelRate = (6.0 + 10.5 * envelope) * superMult * climbFade;
      state.ropeLength = Math.max(
        WORLD.MIN_ROPE_LENGTH,
        state.ropeLength - reelRate * safeDt,
      );
      const pullAccel = (9.5 + 18.0 * envelope) * superMult;
      state.vel.x += dirX * pullAccel * 0.72 * safeDt * climbFade;
      state.vel.y += Math.max(dirY * pullAccel, 0) * 0.65 * safeDt * climbFade;
      if (dirZ < 0) {
        state.vel.z += dirZ * pullAccel * 0.22 * safeDt * climbFade;
      }
    }

    // Subtle pendulum pump forward while descending/sweeping through the bottom of the arc
    const dyFromAnchor = state.pos.y - state.anchorPos.y;
    if (dyFromAnchor < -2 && climbFade > 0.01) {
      const pumpRamp = smoothstep(0.08, 0.25, state.swingTime);
      // Converts downward dip naturally into forward surge without warping the upward climb or rewarding rapid taps
      state.vel.z -=
        (4.8 * superMult + Math.min(Math.abs(dyFromAnchor) * 0.16, 4.0)) *
        climbFade *
        pumpRamp *
        safeDt;
    }

    // Gentle upward arc assist near bottom of swing so players don't scrape the pavement unfairly
    if (state.pos.y < 8.5 && state.vel.y < 0) {
      state.ropeLength = Math.max(
        WORLD.MIN_ROPE_LENGTH,
        state.ropeLength - 14.0 * safeDt,
      );
      state.vel.y += 16.0 * safeDt;
    }

    // Integrate tentative position
    state.pos.x += state.vel.x * safeDt;
    state.pos.y += state.vel.y * safeDt;
    state.pos.z += state.vel.z * safeDt;

    // Enforce taut pendulum rope constraint (position projection + exact radial/tangential decomposition)
    const rx = state.pos.x - state.anchorPos.x;
    const ry = state.pos.y - state.anchorPos.y;
    const rz = state.pos.z - state.anchorPos.z;
    const dist = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;

    if (dist > state.ropeLength) {
      const nx = rx / dist;
      const ny = ry / dist;
      const nz = rz / dist;

      // Project back onto sphere of radius ropeLength
      state.pos.x = state.anchorPos.x + nx * state.ropeLength;
      state.pos.y = state.anchorPos.y + ny * state.ropeLength;
      state.pos.z = state.anchorPos.z + nz * state.ropeLength;

      // Remove outward radial velocity to preserve pure tangential pendulum momentum
      const vn = state.vel.x * nx + state.vel.y * ny + state.vel.z * nz;
      if (vn > 0) {
        state.vel.x -= vn * nx;
        state.vel.y -= vn * ny;
        state.vel.z -= vn * nz;
      }

      // Subtle tangential swing energy boost only while sweeping downward near vertical bottom
      if (ny < -0.55 && climbFade > 0.01) {
        state.vel.z -= 3.2 * superMult * climbFade * safeDt;
      }
    }

    // Auto-release cleanly whenever swinging speed drops below 20 km/h (preserving exact velocity)
    const speedKmh = Math.abs(state.vel.z) * 3.6;
    if (state.swingTime > 0.25 && speedKmh < 20) {
      state.isSwinging = false;
      state.anchorId = null;
      state.anchorPos = null;
      state.coyoteTime = 0.08;
    }
  } else {
    // Free-flight glide arc
    // Subtle air drag slows fall slightly for heroic hangtime
    if (state.vel.y < -12) {
      state.vel.y += (-12 - state.vel.y) * Math.min(1, safeDt * 1.4);
    }

    // Early opening grace: prevent immediate death in the first few seconds before first tap
    if (options.openingAssist && state.pos.y < 10.5 && state.vel.y < 0) {
      state.vel.y += 38.0 * safeDt;
    }

    state.pos.x += state.vel.x * safeDt;
    state.pos.y += state.vel.y * safeDt;
    state.pos.z += state.vel.z * safeDt;
  }

  // Canyon wall bounce / guard rails so player never clips inside skyscrapers
  const maxX = WORLD.PLAY_HALF_WIDTH;
  if (state.pos.x < -maxX) {
    state.pos.x = -maxX;
    if (state.vel.x < 0) state.vel.x = -state.vel.x * 0.45;
  } else if (state.pos.x > maxX) {
    state.pos.x = maxX;
    if (state.vel.x > 0) state.vel.x = -state.vel.x * 0.45;
  }

  // Hard road-floor clamp so high-speed dives or swings can never tunnel under the street
  if (state.pos.y <= WORLD.FLOOR_Y) {
    state.pos.y = WORLD.FLOOR_Y;
    if (state.vel.y < 0) state.vel.y = 0;
    if (options.chillRestOnGround && !state.isSwinging) {
      state.isGrounded = true;
      state.vel.x = 0;
      state.vel.y = 0;
      state.vel.z = 0;
      state.forwardSpeed = 0;
      state.rollAngle = 0;
      state.pitchAngle = 0;
      return;
    }
  }

  // Ceiling soft clamp
  if (state.pos.y > WORLD.MAX_Y) {
    state.pos.y = WORLD.MAX_Y;
    if (state.vel.y > 0) state.vel.y *= 0.4;
  }

  // Compute cinematic banking angles
  const targetRoll = clamp(-state.vel.x * 0.026, -0.48, 0.48);
  const targetPitch = clamp(state.vel.y * 0.018, -0.42, 0.42);
  const bankBlend = 1 - Math.exp(-8.5 * safeDt);
  state.rollAngle += (targetRoll - state.rollAngle) * bankBlend;
  state.pitchAngle += (targetPitch - state.pitchAngle) * bankBlend;
  state.forwardSpeed = Math.abs(state.vel.z);
}

export function checkObstacleProximity(
  playerPos: Vec3,
  playerRadius: number,
  obs: ObstacleBox,
): CollisionResult {
  // Hollow portal wall: safe inside the glowing center hole, hit on the surrounding frame
  if (obs.portalHole) {
    const inZ = Math.abs(playerPos.z - obs.center.z) <= obs.halfExtents.z + playerRadius * 0.85;
    if (!inZ) return 'none';

    const ax = Math.abs(playerPos.x - obs.center.x);
    const ay = Math.abs(playerPos.y - obs.center.y);
    const safeX = obs.portalHole.halfW - playerRadius * 0.35;
    const safeY = obs.portalHole.halfH - playerRadius * 0.35;
    if (ax < safeX && ay < safeY) {
      return 'none';
    }
    if (
      ax <= obs.halfExtents.x + playerRadius &&
      ay <= obs.halfExtents.y + playerRadius
    ) {
      return 'hit';
    }
    return 'none';
  }

  const dx = Math.abs(playerPos.x - obs.center.x) - obs.halfExtents.x;
  const dy = Math.abs(playerPos.y - obs.center.y) - obs.halfExtents.y;
  const dz = Math.abs(playerPos.z - obs.center.z) - obs.halfExtents.z;

  const cx = Math.max(dx, 0);
  const cy = Math.max(dy, 0);
  const cz = Math.max(dz, 0);
  const distSq = cx * cx + cy * cy + cz * cz;

  if (distSq <= playerRadius * playerRadius) {
    return 'hit';
  }

  const nearDist = playerRadius + WORLD.NEAR_MISS_MARGIN;
  if (
    !obs.nearMissed &&
    distSq <= nearDist * nearDist &&
    playerPos.z < obs.center.z + obs.halfExtents.z + 1.0 &&
    playerPos.z > obs.center.z - obs.halfExtents.z - 2.5
  ) {
    return 'near-miss';
  }

  return 'none';
}

// Module-scoped scratch buffers for zero-allocation swept collision tests (synchronous, non-recursive)
const _sweepKnots = new Float64Array(8);
let _spanMin = 0;
let _spanMax = 1;
let _bestDistSq = Infinity;
let _bestT = 0;

function clipSegmentToAabb(
  p0x: number,
  p0y: number,
  p0z: number,
  dx: number,
  dy: number,
  dz: number,
  hx: number,
  hy: number,
  hz: number,
  tStart: number,
  tEnd: number,
): boolean {
  let tMin = tStart;
  let tMax = tEnd;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (p0x < -hx || p0x > hx) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (-hx - p0x) * inv;
    let t2 = (hx - p0x) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (p0y < -hy || p0y > hy) return false;
  } else {
    const inv = 1 / dy;
    let t1 = (-hy - p0y) * inv;
    let t2 = (hy - p0y) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (p0z < -hz || p0z > hz) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (-hz - p0z) * inv;
    let t2 = (hz - p0z) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }

  _spanMin = tMin;
  _spanMax = tMax;
  return true;
}

function pointToAabbDistSq(
  px: number,
  py: number,
  pz: number,
  hx: number,
  hy: number,
  hz: number,
): number {
  const cx = Math.max(Math.abs(px) - hx, 0);
  const cy = Math.max(Math.abs(py) - hy, 0);
  const cz = Math.max(Math.abs(pz) - hz, 0);
  return cx * cx + cy * cy + cz * cz;
}

/**
 * Exact minimum squared distance from segment P(t) = p0 + d * t (t in [tStart, tEnd])
 * to the axis-aligned box [-hx, hx] x [-hy, hy] x [-hz, hz].
 *
 * Because f(t) = sum_i max(|p0_i + d_i*t| - h_i, 0)^2 is piecewise quadratic
 * with at most 2 breakpoints per axis (where |p0_i + d_i*t| = h_i), evaluating
 * the exact vertex minimum on each sub-interval yields the true global minimum
 * with zero heap allocations and no missed grazing corners.
 * Writes results into module-scoped _bestDistSq and _bestT.
 */
function solveMinSegmentToAabbDistSq(
  p0x: number,
  p0y: number,
  p0z: number,
  dx: number,
  dy: number,
  dz: number,
  hx: number,
  hy: number,
  hz: number,
  tStart: number,
  tEnd: number,
): void {
  let k = 0;
  _sweepKnots[k++] = tStart;
  _sweepKnots[k++] = tEnd;

  if (Math.abs(dx) >= 1e-8) {
    const inv = 1 / dx;
    const t1 = (-hx - p0x) * inv;
    if (t1 > tStart && t1 < tEnd) _sweepKnots[k++] = t1;
    const t2 = (hx - p0x) * inv;
    if (t2 > tStart && t2 < tEnd) _sweepKnots[k++] = t2;
  }
  if (Math.abs(dy) >= 1e-8) {
    const inv = 1 / dy;
    const t1 = (-hy - p0y) * inv;
    if (t1 > tStart && t1 < tEnd) _sweepKnots[k++] = t1;
    const t2 = (hy - p0y) * inv;
    if (t2 > tStart && t2 < tEnd) _sweepKnots[k++] = t2;
  }
  if (Math.abs(dz) >= 1e-8) {
    const inv = 1 / dz;
    const t1 = (-hz - p0z) * inv;
    if (t1 > tStart && t1 < tEnd) _sweepKnots[k++] = t1;
    const t2 = (hz - p0z) * inv;
    if (t2 > tStart && t2 < tEnd) _sweepKnots[k++] = t2;
  }

  // Insertion sort (k <= 8)
  for (let i = 1; i < k; i++) {
    const v = _sweepKnots[i];
    let j = i - 1;
    while (j >= 0 && _sweepKnots[j] > v) {
      _sweepKnots[j + 1] = _sweepKnots[j];
      j--;
    }
    _sweepKnots[j + 1] = v;
  }

  let bestDistSq = pointToAabbDistSq(
    p0x + dx * tStart,
    p0y + dy * tStart,
    p0z + dz * tStart,
    hx,
    hy,
    hz,
  );
  let bestT = tStart;

  for (let i = 0; i < k - 1; i++) {
    const u = _sweepKnots[i];
    const v = _sweepKnots[i + 1];
    if (v - u <= 1e-12) continue;

    const mid = (u + v) * 0.5;
    let quadA = 0;
    let quadB = 0;

    const mx = p0x + dx * mid;
    if (mx > hx) {
      quadA += dx * dx;
      quadB += (p0x - hx) * dx;
    } else if (mx < -hx) {
      quadA += dx * dx;
      quadB += (p0x + hx) * dx;
    }

    const my = p0y + dy * mid;
    if (my > hy) {
      quadA += dy * dy;
      quadB += (p0y - hy) * dy;
    } else if (my < -hy) {
      quadA += dy * dy;
      quadB += (p0y + hy) * dy;
    }

    const mz = p0z + dz * mid;
    if (mz > hz) {
      quadA += dz * dz;
      quadB += (p0z - hz) * dz;
    } else if (mz < -hz) {
      quadA += dz * dz;
      quadB += (p0z + hz) * dz;
    }

    const tStar = quadA > 1e-12 ? clamp(-quadB / quadA, u, v) : u;
    const dSq = pointToAabbDistSq(
      p0x + dx * tStar,
      p0y + dy * tStar,
      p0z + dz * tStar,
      hx,
      hy,
      hz,
    );
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestT = tStar;
    }
  }

  _bestDistSq = bestDistSq;
  _bestT = bestT;
}

/**
 * Zero-allocation exact swept collision test from prevPlayerPos -> currPlayerPos
 * evaluated in the obstacle's local frame (supports moving obstacles along X
 * via prevObsCenterX). Uses exact segment-vs-rounded-AABB minimization (no
 * fixed-count sampling) and preserves sphere-vs-AABB, portal aperture, and
 * near-miss tolerances from checkObstacleProximity().
 */
export function checkObstacleSwept(
  prevPlayerPos: Vec3,
  currPlayerPos: Vec3,
  playerRadius: number,
  obs: ObstacleBox,
  prevObsCenterX = obs.center.x,
): CollisionResult {
  // Relative player motion in obstacle-local coordinates
  const p0x = prevPlayerPos.x - prevObsCenterX;
  const p0y = prevPlayerPos.y - obs.center.y;
  const p0z = prevPlayerPos.z - obs.center.z;

  const p1x = currPlayerPos.x - obs.center.x;
  const p1y = currPlayerPos.y - obs.center.y;
  const p1z = currPlayerPos.z - obs.center.z;

  const dx = p1x - p0x;
  const dy = p1y - p0y;
  const dz = p1z - p0z;

  // Hollow portal wall: exact Z-slab interval + convex center-hole check
  if (obs.portalHole) {
    const hz = obs.halfExtents.z + playerRadius * 0.85;
    if (!clipSegmentToAabb(0, 0, p0z, 0, 0, dz, 1, 1, hz, 0, 1)) {
      return 'none';
    }

    const t0 = _spanMin;
    const t1 = _spanMax;
    const safeX = obs.portalHole.halfW - playerRadius * 0.35;
    const safeY = obs.portalHole.halfH - playerRadius * 0.35;
    const outerX = obs.halfExtents.x + playerRadius;
    const outerY = obs.halfExtents.y + playerRadius;

    const e0x = p0x + dx * t0;
    const e0y = p0y + dy * t0;
    const e1x = p0x + dx * t1;
    const e1y = p0y + dy * t1;

    // By convexity, if both endpoints inside the Z-slab lie strictly inside the opening, the entire crossing is clear
    const inHole0 = Math.abs(e0x) < safeX && Math.abs(e0y) < safeY;
    const inHole1 = Math.abs(e1x) < safeX && Math.abs(e1y) < safeY;
    if (inHole0 && inHole1) return 'none';

    // Check whether the XY sub-segment within [t0, t1] intersects the outer portal wall frame
    return clipSegmentToAabb(e0x, e0y, 0, e1x - e0x, e1y - e0y, 0, outerX, outerY, 1, 0, 1)
      ? 'hit'
      : 'none';
  }

  const hx = obs.halfExtents.x;
  const hy = obs.halfExtents.y;
  const hz = obs.halfExtents.z;

  // 1. Exact segment-vs-rounded-AABB solid collision check
  if (
    clipSegmentToAabb(
      p0x,
      p0y,
      p0z,
      dx,
      dy,
      dz,
      hx + playerRadius,
      hy + playerRadius,
      hz + playerRadius,
      0,
      1,
    )
  ) {
    solveMinSegmentToAabbDistSq(p0x, p0y, p0z, dx, dy, dz, hx, hy, hz, _spanMin, _spanMax);
    if (_bestDistSq <= playerRadius * playerRadius) {
      return 'hit';
    }
  }

  // 2. Exact segment-vs-rounded-AABB near-miss check inside the open Z window (-hz - 2.5, hz + 1.0)
  if (!obs.nearMissed) {
    const nearMargin = playerRadius + WORLD.NEAR_MISS_MARGIN;
    if (
      clipSegmentToAabb(
        p0x,
        p0y,
        p0z,
        dx,
        dy,
        dz,
        hx + nearMargin,
        hy + nearMargin,
        hz + nearMargin,
        0,
        1,
      )
    ) {
      const zMinWindow = -hz - 2.5;
      const zMaxWindow = hz + 1.0;
      let w0 = _spanMin;
      let w1 = _spanMax;

      // Clip to the near-miss Z window
      if (Math.abs(dz) < 1e-8) {
        if (p0z <= zMinWindow || p0z >= zMaxWindow) return 'none';
      } else {
        const inv = 1 / dz;
        let t1 = (zMinWindow - p0z) * inv;
        let t2 = (zMaxWindow - p0z) * inv;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        if (t1 > w0) w0 = t1;
        if (t2 < w1) w1 = t2;
        if (w0 > w1) return 'none';
      }

      solveMinSegmentToAabbDistSq(p0x, p0y, p0z, dx, dy, dz, hx, hy, hz, w0, w1);
      const nearSq = nearMargin * nearMargin;
      const sz = p0z + dz * _bestT;
      if (
        _bestDistSq <= nearSq &&
        ((_bestDistSq < nearSq && w0 < w1) || (sz > zMinWindow && sz < zMaxWindow))
      ) {
        return 'near-miss';
      }
    }
  }

  return 'none';
}

export function calculateRunScore(
  distanceMeters: number,
  coins: number,
  nearMissBonus: number,
  sweetSpotBonus: number,
): number {
  return Math.round(distanceMeters * 10 + coins * 50 + nearMissBonus + sweetSpotBonus);
}

export interface DayNightState {
  phase: number;              // 0..1 wrapped
  dayFactor: number;          // 0..1
  eveningFactor: number;      // 0..1
  nightFactor: number;        // 0..1
  windowEmissive: number;     // 0..1.7
  lampEmissive: number;       // 0.3..2.8
  sunHeight: number;          // -1..1
  moonHeight: number;         // -1..1
  starsOpacity: number;       // 0..0.95
  label: 'Day' | 'Evening' | 'Night' | 'Dawn';
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function computeDayNightState(rawPhase: number): DayNightState {
  const phase = ((rawPhase % 1) + 1) % 1;

  // Sunset peaks around 0.34, full night spans ~0.50..0.80, dawn peaks around 0.89
  const toEvening = smoothstep(0.20, 0.34, phase);
  const eveningToNight = smoothstep(0.40, 0.54, phase);
  const nightToDawn = smoothstep(0.76, 0.88, phase);
  const dawnToDay = smoothstep(0.90, 0.99, phase);

  const nightFactor = clamp(eveningToNight * (1 - nightToDawn), 0, 1);
  const sunsetPeak = toEvening * (1 - eveningToNight);
  const dawnPeak = nightToDawn * (1 - dawnToDay);
  const eveningFactor = clamp(Math.max(sunsetPeak, dawnPeak), 0, 1);
  const dayFactor = clamp(1 - nightFactor - eveningFactor * 0.72, 0, 1);

  // Orbit sun high around phase 0.10, setting at 0.38, below horizon during night
  const sunAngle = (phase - 0.10) * Math.PI * 2;
  const sunHeight = Math.cos(sunAngle);
  const moonHeight = -sunHeight;

  const windowEmissive = clamp(eveningFactor * 0.58 + nightFactor * 1.65, 0, 1.75);
  const lampEmissive = clamp(0.32 + eveningFactor * 1.2 + nightFactor * 2.45, 0.32, 2.8);
  const starsOpacity = clamp(smoothstep(0.42, 0.58, phase) * (1 - smoothstep(0.78, 0.90, phase)) * 0.95, 0, 0.95);

  let label: DayNightState['label'] = 'Day';
  if (nightFactor > 0.5) label = 'Night';
  else if (dawnPeak > 0.35) label = 'Dawn';
  else if (sunsetPeak > 0.25) label = 'Evening';

  return {
    phase,
    dayFactor,
    eveningFactor,
    nightFactor,
    windowEmissive,
    lampEmissive,
    sunHeight,
    moonHeight,
    starsOpacity,
    label,
  };
}
