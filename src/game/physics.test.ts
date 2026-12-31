import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attachWeb,
  calculateRunScore,
  checkObstacleProximity,
  checkObstacleSwept,
  checkSphereSwept,
  computeAdaptiveSubsteps,
  computeDayNightState,
  computeDifficulty,
  findBestAnchor,
  getCoinProximityParams,
  releaseWeb,
  scoreAnchorCandidate,
  stepPlayerPhysics,
  vecDist,
} from './physics';
import { createGeneratorState, generateChunk, SeededRng } from './generator';
import { AnchorData, ObstacleBox, PlayerPhysicsState, WORLD } from './types';

function makePlayer(overrides: Partial<PlayerPhysicsState> = {}): PlayerPhysicsState {
  return {
    pos: { x: 0, y: 16, z: 0 },
    vel: { x: 4, y: 0, z: -26 },
    isSwinging: false,
    anchorId: null,
    anchorPos: null,
    ropeLength: 20,
    swingTime: 0,
    zipCooldown: 0,
    coyoteTime: 0,
    isGrounded: false,
    isFalling: false,
    rollAngle: 0,
    pitchAngle: 0,
    forwardSpeed: 26,
    ...overrides,
  };
}

test('attachWeb preserves forward momentum and sets taut rope length', () => {
  const player = makePlayer({ pos: { x: 0, y: 14, z: 0 }, vel: { x: 3, y: -2, z: -28 } });
  const anchor: AnchorData = { id: 1, pos: { x: 8, y: 30, z: -22 }, kind: 'pole', side: 1 };

  attachWeb(player, anchor, false);

  assert.equal(player.isSwinging, true);
  assert.equal(player.anchorId, 1);
  assert.ok(player.vel.z <= -26, `Expected forward momentum preserved, got vz=${player.vel.z}`);
  assert.ok(player.ropeLength >= WORLD.MIN_ROPE_LENGTH && player.ropeLength <= WORLD.MAX_ROPE_LENGTH);
});

test('attachWeb and stepPlayerPhysics smoothly pull player without frame-1 teleport', () => {
  const player = makePlayer({ pos: { x: -4, y: 12, z: 0 }, vel: { x: 0, y: -4, z: -26 } });
  const anchor: AnchorData = { id: 2, pos: { x: 8, y: 30, z: -20 }, kind: 'pole', side: 1 };

  const preDist = vecDist(player.pos, anchor.pos);
  attachWeb(player, anchor, false);
  const postAttachDist = vecDist(player.pos, anchor.pos);
  assert.equal(postAttachDist, preDist, 'attachWeb must not teleport player position on attach');
  assert.ok(player.ropeLength >= preDist - 0.001, 'ropeLength must start taut at exact distance, never snapped shorter');

  const startRope = player.ropeLength;
  assert.ok(player.vel.x > 0, 'Web attach should start gently pulling player toward anchor');
  assert.ok(player.vel.y > -4, 'Web attach should start gently lifting player upward');

  for (let i = 0; i < 30; i++) {
    stepPlayerPhysics(player, { steerX: 0, steerY: 0 }, 0.016, 26);
    const dist = vecDist(player.pos, anchor.pos);
    assert.ok(dist <= player.ropeLength + 0.08, `Player stretched rope: dist=${dist} > ropeLength=${player.ropeLength}`);
  }
  assert.ok(player.ropeLength < startRope, 'Web should smoothly reel shorter during the catch pull phase');
  assert.ok(player.pos.x > -2.5, 'Player should have been pulled smoothly toward the right anchor');
  assert.ok(player.pos.z < -10, 'Player should advance forward along -Z');
});

test('getCoinProximityParams expands on swing and multiplies with magnet', () => {
  const air = getCoinProximityParams(false, false);
  const swing = getCoinProximityParams(false, true);
  const magnet = getCoinProximityParams(true, false);

  assert.ok(air.pullRadius >= 6, 'Base proximity should comfortably attract nearby coins');
  assert.ok(swing.pullRadius > air.pullRadius, 'Swinging should grant wider coin pickup range');
  assert.ok(magnet.pullRadius > swing.pullRadius * 3, 'Magnet should dramatically increase pull range');
});

test('releaseWeb flags sweet-spot upswing while strictly preserving instantaneous velocity', () => {
  const player = makePlayer({
    pos: { x: 0, y: 16, z: -10 },
    vel: { x: 3.5, y: 6.2, z: -28.4 },
    isSwinging: true,
    anchorId: 3,
    anchorPos: { x: 0, y: 30, z: -18 },
    ropeLength: 16,
    swingTime: 0.55,
  });

  const beforeVel = { ...player.vel };
  const res = releaseWeb(player, false);

  assert.equal(res.released, true);
  assert.equal(res.sweetSpot, true);
  assert.equal(player.isSwinging, false);
  assert.deepEqual(player.vel, beforeVel, 'Release must strictly preserve (vx, vy, vz) with no velocity spike or pop');
});

test('findBestAnchor selects forward elevated anchor and respects steering bias', () => {
  const anchors: AnchorData[] = [
    { id: 10, pos: { x: -10, y: 28, z: -26 }, kind: 'pole', side: -1 },
    { id: 11, pos: { x: 10, y: 28, z: -26 }, kind: 'pole', side: 1 },
    { id: 12, pos: { x: 0, y: 30, z: 20 }, kind: 'pole', side: 0 }, // behind player
  ];

  const pickRight = findBestAnchor({ x: 0, y: 15, z: 0 }, { x: 0, y: 0, z: -26 }, anchors, 1);
  const pickLeft = findBestAnchor({ x: 0, y: 15, z: 0 }, { x: 0, y: 0, z: -26 }, anchors, -1);

  assert.equal(pickRight?.id, 11);
  assert.equal(pickLeft?.id, 10);
});

test('computeDifficulty ramps smoothly without sudden jumps', () => {
  const start = computeDifficulty(0);
  const mid = computeDifficulty(700);
  const late = computeDifficulty(2500);

  assert.ok(start.targetForwardSpeed < mid.targetForwardSpeed);
  assert.ok(mid.targetForwardSpeed < late.targetForwardSpeed);
  assert.equal(start.maxMissiles, 0);
  assert.ok(late.maxMissiles >= 2);
  assert.ok(late.targetForwardSpeed <= WORLD.MAX_FORWARD_SPEED);
});

test('checkObstacleProximity distinguishes hit, near-miss, and none', () => {
  const obs: ObstacleBox = {
    id: 1,
    kind: 'drone',
    center: { x: 0, y: 15, z: -20 },
    halfExtents: { x: 2, y: 1.5, z: 1.5 },
  };

  assert.equal(checkObstacleProximity({ x: 0, y: 15, z: -20 }, 0.75, obs), 'hit');
  assert.equal(checkObstacleProximity({ x: 3.6, y: 15, z: -20 }, 0.75, obs), 'near-miss');
  assert.equal(checkObstacleProximity({ x: 10, y: 15, z: -20 }, 0.75, obs), 'none');
});

test('generateChunk produces valid canyon geometry, anchors, and coins', () => {
  const rng = new SeededRng(42);
  const gen = createGeneratorState();

  const c0 = generateChunk(0, rng, gen);
  assert.equal(c0.obstacles.length, 0, 'Opening chunk should be safe with no obstacles');
  assert.ok(c0.buildings.some((b) => b.side === -1));
  assert.ok(c0.buildings.some((b) => b.side === 1));
  assert.ok(c0.anchors.length >= 3);
  assert.ok(c0.coins.length >= 4);

  const c2 = generateChunk(2, rng, gen);
  assert.equal(c2.obstacles.length, 0, 'Opening chunks 0-2 should have no traps for a smooth start');
  assert.ok(c2.powerUps.length >= 1, 'Chunk 2 should introduce a power-up');

  const c6 = generateChunk(6, rng, gen);
  assert.ok(c6.zStart < c2.zEnd);
  assert.ok(c6.anchors.every((a) => a.pos.z <= c6.zStart + 5 && a.pos.z >= c6.zEnd - 5));
  assert.ok(c6.obstacles.length <= 1, 'Early mid-run should still cap at 1 trap per chunk');

  // Verify anchors span a rich mix of heights (not all at the same height)
  const ys: number[] = [];
  for (let i = 1; i <= 8; i++) {
    const ch = generateChunk(i, rng, gen);
    ch.anchors.forEach((a) => ys.push(a.pos.y));
  }
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  assert.ok(maxY - minY >= 14, `Expected varied anchor heights, got range ${minY.toFixed(1)}..${maxY.toFixed(1)}`);
});

test('calculateRunScore aggregates distance, coins, near misses, and sweet spots', () => {
  assert.equal(calculateRunScore(100, 12, 500, 300), 2400);
});

test('rapid tap-release without swinging does not farm free speed or lift', () => {
  const player = makePlayer({ pos: { x: 0, y: 15, z: 0 }, vel: { x: 0, y: 0, z: -24 } });
  const anchor: AnchorData = { id: 99, pos: { x: 6, y: 29, z: -24 }, kind: 'pole', side: 1 };

  const startVz = player.vel.z;
  for (let i = 0; i < 6; i++) {
    attachWeb(player, anchor, false);
    // Immediate tap release after 0.05s without holding a swing
    stepPlayerPhysics(player, { steerX: 0, steerY: 0 }, 0.05, 24);
    releaseWeb(player, false);
    stepPlayerPhysics(player, { steerX: 0, steerY: 0 }, 0.05, 24);
  }
  assert.ok(
    Math.abs(player.vel.z) < Math.abs(startVz) + 2.5,
    `Expected rapid tapping not to inflate forward speed, got vz=${player.vel.z}`,
  );
  assert.ok(
    player.vel.y < 3,
    `Expected rapid tapping not to launch player upward infinitely, got vy=${player.vel.y}`,
  );
});

test('chill mode spawns zero obstacles and disables missiles', () => {
  const diff = computeDifficulty(2000, true);
  assert.equal(diff.obstacleChance, 0);
  assert.equal(diff.maxMissiles, 0);

  const rng = new SeededRng(77);
  const gen = createGeneratorState();
  for (let i = 0; i < 12; i++) {
    const chunk = generateChunk(i, rng, gen, { chill: true });
    assert.equal(chunk.obstacles.length, 0, `Chunk ${i} in chill mode should have no obstacles`);
    assert.ok(chunk.anchors.length >= 3);
  }
});

test('computeDayNightState transitions smoothly across day, evening, and night', () => {
  const day = computeDayNightState(0.08);
  const evening = computeDayNightState(0.34);
  const night = computeDayNightState(0.65);

  assert.equal(day.label, 'Day');
  assert.equal(evening.label, 'Evening');
  assert.equal(night.label, 'Night');

  assert.ok(night.windowEmissive > 1.2, 'Night windows should glow brightly yellow');
  assert.ok(day.windowEmissive < 0.1, 'Day windows should not be emissive');
  assert.ok(night.lampEmissive > day.lampEmissive * 4, 'Street lamps should light up strongly at night');
  assert.ok(day.sunHeight > 0.7 && night.moonHeight > 0.7, 'Sun should be up by day and moon up by night');
  assert.ok(night.starsOpacity > 0.8 && day.starsOpacity === 0);
});

test('chill mode landing rests flush on road and relaunches cleanly on web attach', () => {
  const player = makePlayer({
    pos: { x: 2, y: 3.5, z: -10 },
    vel: { x: 5, y: -14, z: -26 },
  });

  for (let i = 0; i < 40; i++) {
    stepPlayerPhysics(player, { steerX: 0, steerY: 0 }, 0.016, 24, {
      chillRestOnGround: true,
    });
  }

  assert.equal(player.isGrounded, true, 'Player should settle into grounded state on road');
  assert.equal(player.pos.y, WORLD.FLOOR_Y, 'Player should rest flush at FLOOR_Y');
  assert.equal(player.vel.x, 0);
  assert.equal(player.vel.y, 0);
  assert.equal(player.vel.z, 0);
  assert.equal(player.forwardSpeed, 0);

  const zAtRest = player.pos.z;
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(player, { steerX: 1, steerY: 0 }, 0.016, 24, {
      chillRestOnGround: true,
    });
  }
  assert.equal(player.pos.z, zAtRest, 'Grounded player should stay at rest until web attach');

  const anchor: AnchorData = { id: 501, pos: { x: 8, y: 24, z: -32 }, kind: 'pole', side: 1 };
  attachWeb(player, anchor, false);
  assert.equal(player.isGrounded, false);
  assert.equal(player.isSwinging, true);
  assert.ok(player.vel.y > 7, 'Launching from rest should lift hero upward');
  assert.ok(player.vel.z < -12, 'Launching from rest should propel hero forward');
});

test('classic mode high-speed downward falls never clip below FLOOR_Y', () => {
  const active = makePlayer({
    pos: { x: 0, y: 4.0, z: 0 },
    vel: { x: 0, y: -120, z: -46 },
    isFalling: false,
  });
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(active, { steerX: 0, steerY: -1 }, 0.05, 46);
    assert.ok(
      active.pos.y >= WORLD.FLOOR_Y,
      `Active player tunneled below road: y=${active.pos.y}`,
    );
  }

  const tumbling = makePlayer({
    pos: { x: 0, y: 5.0, z: 0 },
    vel: { x: 0, y: -120, z: -46 },
    isFalling: true,
  });
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(tumbling, { steerX: 0, steerY: -1 }, 0.05, 46);
    assert.ok(
      tumbling.pos.y >= WORLD.FLOOR_Y,
      `Falling player tunneled below road: y=${tumbling.pos.y}`,
    );
  }
});

test('holding web stays attached above 20 km/h and auto-releases when speed drops below 20 km/h', () => {
  // Normal mid-arc swing well above 20 km/h stays attached
  const midSwing = makePlayer({
    pos: { x: 0, y: 18, z: -16 },
    vel: { x: 0, y: 9, z: -28 },
    isSwinging: true,
    anchorId: 776,
    anchorPos: { x: 0, y: 31, z: -8 },
    ropeLength: 19.5,
    swingTime: 0.65,
  });
  stepPlayerPhysics(midSwing, { steerX: 0, steerY: 0 }, 0.016, 28);
  assert.equal(midSwing.isSwinging, true, 'Web must stay attached while speed stays above 20 km/h');

  // Even far past the anchor, staying above 20 km/h keeps the swing connected
  const fastPast = makePlayer({
    pos: { x: 0, y: 14, z: -22 },
    vel: { x: 0, y: 2, z: -22 },
    isSwinging: true,
    anchorId: 778,
    anchorPos: { x: 0, y: 31, z: -8 },
    ropeLength: 23.0,
    swingTime: 1.4,
  });
  stepPlayerPhysics(fastPast, { steerX: 0, steerY: 0 }, 0.016, 24);
  assert.equal(fastPast.isSwinging, true, 'Web should remain attached while forward speed is still well above 20 km/h');

  // Once radial tension pulls speed below 20 km/h (< 5.56 m/s) behind anchor, auto-release fires
  const stalled = makePlayer({
    pos: { x: 0, y: 21, z: -27 },
    vel: { x: 0, y: 1, z: -24 },
    isSwinging: true,
    anchorId: 777,
    anchorPos: { x: 0, y: 22, z: -8 },
    ropeLength: 19.0,
    swingTime: 1.1,
  });
  stepPlayerPhysics(stalled, { steerX: 0, steerY: 0 }, 0.016, 24);
  assert.equal(stalled.isSwinging, false, 'Web must auto-release once speed reaches below 20 km/h');
  assert.equal(stalled.anchorId, null);
  assert.ok(Math.abs(stalled.vel.z) * 3.6 < 20, `Expected released speed below 20 km/h, got ${(Math.abs(stalled.vel.z) * 3.6).toFixed(1)} km/h`);
});

test('portalHole lets player thread center safely while outer frame registers hit', () => {
  const portal: ObstacleBox = {
    id: 42,
    kind: 'portal',
    center: { x: 1, y: 21, z: -30 },
    halfExtents: { x: 18, y: 18, z: 1.2 },
    portalHole: { halfW: 6.2, halfH: 5.4 },
  };
  assert.equal(checkObstacleProximity({ x: 1, y: 21, z: -30 }, 0.75, portal), 'none');
  assert.equal(checkObstacleProximity({ x: 4.5, y: 23, z: -30 }, 0.75, portal), 'none');
  assert.equal(checkObstacleProximity({ x: 1, y: 30, z: -30 }, 0.75, portal), 'hit');
  assert.equal(checkObstacleProximity({ x: 11, y: 21, z: -30 }, 0.75, portal), 'hit');
});

test('generator prevents consecutive bridges, guarantees bridge escape anchors, balances high anchors & obstacle spacing', () => {
  const rng = new SeededRng(909);
  const gen = createGeneratorState();
  let lastBridgeChunk = -99;
  let lastObsZ = 999;
  let lastObsKind: string | null = null;
  let highAnchors = 0;
  let totalAnchors = 0;
  let highObstacles = 0;
  let totalObstacles = 0;
  let lowBridges = 0;
  let highBridges = 0;
  let portals = 0;

  for (let i = 0; i < 80; i++) {
    const ch = generateChunk(i, rng, gen);
    assert.ok(ch.anchors.length >= 3, `Chunk ${i} should have at least 3 anchors`);
    totalAnchors += ch.anchors.length;
    highAnchors += ch.anchors.filter((a) => a.pos.y >= 32).length;

    const bridges = ch.obstacles.filter((o) => o.kind === 'bridge');
    const wires = ch.obstacles.filter((o) => o.kind === 'wire');
    const chunkPortals = ch.obstacles.filter((o) => o.kind === 'portal');
    assert.ok(bridges.length <= 1, `Chunk ${i} spawned multiple bridges`);
    assert.ok(!(bridges.length > 0 && wires.length > 0), `Chunk ${i} mixed bridge and wire together`);
    assert.ok(!(chunkPortals.length > 0 && (bridges.length > 0 || wires.length > 0)), `Chunk ${i} mixed portal with bridge/wire`);
    if (chunkPortals.length > 0) {
      assert.ok(i >= 14, `Portal wall spawned too early at chunk ${i} (${i * WORLD.CHUNK_LENGTH}m)`);
    }
    portals += chunkPortals.length;
    for (const p of chunkPortals) {
      assert.ok(p.portalHole && p.portalHole.halfW >= 5 && p.portalHole.halfH >= 4.5, 'Portal must define generous pass-through hole');
    }

    for (const o of ch.obstacles) {
      totalObstacles++;
      if (o.center.y >= 25) highObstacles++;
      const gap = lastObsZ - o.center.z;
      assert.ok(gap >= 19.4, `Obstacles too close (${gap.toFixed(1)}m) in chunk ${i}`);
      if (lastObsKind === 'bridge' || lastObsKind === 'wire' || lastObsKind === 'portal') {
        assert.ok(gap >= 24.9, `Insufficient gap (${gap.toFixed(1)}m) after ${lastObsKind} in chunk ${i}`);
      }
      lastObsZ = o.center.z;
      lastObsKind = o.kind;
    }

    if (bridges.length === 1) {
      assert.ok(i - lastBridgeChunk >= 3, `Chunk ${i} spawned bridge too close to chunk ${lastBridgeChunk}`);
      lastBridgeChunk = i;
      const b = bridges[0];
      if (b.center.y >= 22) highBridges++;
      else lowBridges++;
      const hasRescue = ch.anchors.some(
        (a) => a.pos.z > b.center.z && a.pos.z - b.center.z <= 24 && a.pos.y >= b.center.y + 13,
      );
      assert.ok(hasRescue, `Bridge in chunk ${i} missing elevated escape anchor ahead of it`);
    }
  }

  assert.ok(WORLD.MAX_Y >= 60, 'Player should be allowed to soar high above rooftop anchors');
  assert.ok(highAnchors / totalAnchors >= 0.32, `Expected rich high anchor mix, got ${highAnchors}/${totalAnchors}`);
  assert.ok(totalObstacles >= 35, `Expected lively obstacle count across 80 chunks, got ${totalObstacles}`);
  assert.ok(highObstacles >= 8, `Expected obstacles extending into high airspace so high swings stay engaging, got ${highObstacles}`);
  assert.ok(lowBridges >= 1 && highBridges >= 1, `Expected both low and high bridges, got low=${lowBridges} high=${highBridges}`);
  assert.ok(portals >= 1, `Expected giant-hole portal walls across 80 chunks, got ${portals}`);
});

test('anchor selection enforces WORLD.MAX_ROPE_LENGTH and attachWeb never initializes shorter than actual distance', () => {
  const playerPos = { x: 0, y: 15, z: 0 };
  const playerVel = { x: 0, y: 0, z: -26 };

  // Within valid range (28m forward, 10m up -> ~29.7m)
  const validAnchor: AnchorData = { id: 901, pos: { x: 0, y: 25, z: -28 }, kind: 'pole', side: 0 };
  // Exactly at maximum rope length (48.0m straight ahead at same height)
  const exactMaxAnchor: AnchorData = {
    id: 902,
    pos: { x: 0, y: 15, z: -WORLD.MAX_ROPE_LENGTH },
    kind: 'pole',
    side: 0,
  };
  // Beyond maximum rope length (60m ahead, 10m up -> ~60.8m)
  const tooFarAnchor: AnchorData = { id: 903, pos: { x: 0, y: 25, z: -60 }, kind: 'pole', side: 0 };
  // Within old dz <= 76 limit but beyond 3D MAX_ROPE_LENGTH via diagonal offset (~51.2m)
  const diagTooFarAnchor: AnchorData = { id: 904, pos: { x: 16, y: 31, z: -46 }, kind: 'pole', side: 1 };

  assert.ok(Number.isFinite(scoreAnchorCandidate(playerPos, playerVel, validAnchor)));
  assert.ok(Number.isFinite(scoreAnchorCandidate(playerPos, playerVel, exactMaxAnchor)));
  assert.equal(scoreAnchorCandidate(playerPos, playerVel, tooFarAnchor), -Infinity);
  assert.equal(scoreAnchorCandidate(playerPos, playerVel, diagTooFarAnchor), -Infinity);

  // findBestAnchor must ignore out-of-range anchors and pick the exact-boundary anchor when it is the only valid one
  assert.equal(findBestAnchor(playerPos, playerVel, [tooFarAnchor, diagTooFarAnchor]), null);
  assert.equal(findBestAnchor(playerPos, playerVel, [tooFarAnchor, exactMaxAnchor])?.id, exactMaxAnchor.id);

  // Attaching to exact-max-range anchor must not teleport position and must keep ropeLength == actual distance
  const pExact = makePlayer({ pos: { ...playerPos }, vel: { ...playerVel } });
  const exactPreDist = vecDist(pExact.pos, exactMaxAnchor.pos);
  attachWeb(pExact, exactMaxAnchor, false);
  assert.deepEqual(pExact.pos, playerPos, 'attachWeb must not change player position');
  assert.equal(pExact.ropeLength, exactPreDist);
  assert.equal(pExact.ropeLength, WORLD.MAX_ROPE_LENGTH);

  // Even if attachWeb is called directly with an anchor beyond MAX_ROPE_LENGTH, ropeLength must never be shorter than dist
  const pDirectFar = makePlayer({ pos: { ...playerPos }, vel: { ...playerVel } });
  const farPreDist = vecDist(pDirectFar.pos, tooFarAnchor.pos);
  attachWeb(pDirectFar, tooFarAnchor, false);
  assert.deepEqual(pDirectFar.pos, playerPos, 'attachWeb must not snap player position even for direct far attach');
  assert.ok(pDirectFar.ropeLength >= farPreDist, `Expected ropeLength (${pDirectFar.ropeLength}) >= actual dist (${farPreDist})`);

  // Normal swinging and releasing after valid attachment works smoothly without teleportation
  const pSwing = makePlayer({ pos: { ...playerPos }, vel: { ...playerVel } });
  const validPreDist = vecDist(pSwing.pos, validAnchor.pos);
  attachWeb(pSwing, validAnchor, false);
  assert.equal(pSwing.ropeLength, validPreDist);
  for (let i = 0; i < 25; i++) {
    const prevZ = pSwing.pos.z;
    stepPlayerPhysics(pSwing, { steerX: 0, steerY: 0 }, 0.016, 26);
    assert.ok(pSwing.pos.z < prevZ, 'Player should swing forward smoothly along -Z');
    assert.ok(Math.abs(pSwing.pos.z - prevZ) < 1.2, 'Single physics step must not teleport player');
  }
  const rel = releaseWeb(pSwing, false);
  assert.equal(rel.released, true);
  assert.equal(pSwing.isSwinging, false);
  assert.equal(pSwing.anchorId, null);
});

test('checkObstacleSwept prevents tunnelling across thin wires, solid obstacles, moving drones, and portal walls', () => {
  const r = WORLD.PLAYER_RADIUS;

  // 1. Player crossing a thin wire between two frames at speed-boost velocity (~4m step)
  const wire: ObstacleBox = {
    id: 1001,
    kind: 'wire',
    center: { x: 0, y: 18, z: -30 },
    halfExtents: { x: WORLD.PLAY_HALF_WIDTH, y: 0.9, z: 0.7 },
  };
  assert.equal(
    checkObstacleSwept({ x: 0, y: 18, z: -27.5 }, { x: 0, y: 18, z: -32.5 }, r, wire),
    'hit',
    'High-speed step crossing a thin wire must register a hit',
  );
  // Old point check at endpoint only saw a near-miss (completely missed the collision!)
  assert.equal(checkObstacleProximity({ x: 0, y: 18, z: -32.5 }, r, wire), 'near-miss');

  // 2. Player passing completely through a normal obstacle at high speed
  const gantry: ObstacleBox = {
    id: 1002,
    kind: 'gantry',
    center: { x: 0, y: 16, z: -50 },
    halfExtents: { x: 11.5, y: 2.2, z: 1.4 },
  };
  assert.equal(
    checkObstacleSwept({ x: 2, y: 16, z: -45 }, { x: 2, y: 16, z: -55 }, r, gantry),
    'hit',
    'High-speed step passing through a gantry must register a hit',
  );

  // 3. Player narrowly avoiding an obstacle awards near-miss once and never false-positives on hit
  assert.equal(
    checkObstacleSwept({ x: 0, y: 20.5, z: -27.5 }, { x: 0, y: 20.5, z: -32.5 }, r, wire),
    'near-miss',
    'Passing narrowly above a thin wire should trigger near-miss',
  );
  wire.nearMissed = true;
  assert.equal(
    checkObstacleSwept({ x: 0, y: 20.5, z: -27.5 }, { x: 0, y: 20.5, z: -32.5 }, r, wire),
    'none',
    'Already near-missed obstacle must not trigger duplicate near-miss',
  );

  // 4. Player correctly passing through a giant-hole portal opening at high speed vs clipping frame
  const portal: ObstacleBox = {
    id: 1003,
    kind: 'portal',
    center: { x: 1, y: 21, z: -70 },
    halfExtents: { x: WORLD.CANYON_HALF_WIDTH + 3.2, y: 18.0, z: 1.8 },
    portalHole: { halfW: 6.2, halfH: 5.4 },
  };
  assert.equal(
    checkObstacleSwept({ x: 1, y: 21, z: -64 }, { x: 1, y: 21, z: -76 }, r, portal),
    'none',
    'Flying straight through the center portal aperture must stay safe',
  );
  assert.equal(
    checkObstacleSwept({ x: 1, y: 31, z: -64 }, { x: 1, y: 31, z: -76 }, r, portal),
    'hit',
    'High-speed crossing through the upper portal wall must register hit',
  );
  assert.equal(
    checkObstacleSwept({ x: 3, y: 21, z: -64 }, { x: 10, y: 21, z: -76 }, r, portal),
    'hit',
    'Diagonal crossing that clips the side edge of the portal wall must register hit',
  );

  // 5. Moving drone sweeping laterally across player path between two frames
  const drone: ObstacleBox = {
    id: 1004,
    kind: 'drone',
    center: { x: -4, y: 18, z: -40 }, // end X = -4 (moved from +4 -> -4 across x = 0!)
    halfExtents: { x: 2.2, y: 1.15, z: 1.8 },
    moving: true,
  };
  assert.equal(
    checkObstacleSwept({ x: 0, y: 18, z: -38 }, { x: 0, y: 18, z: -42 }, r, drone, 4),
    'hit',
    'Drone sweeping from X=+4 to X=-4 across player path at X=0 must register hit',
  );

  // 6. Normal-speed movement cleanly clearing obstacles without false positives
  assert.equal(
    checkObstacleSwept({ x: 0, y: 26, z: -29 }, { x: 0, y: 26, z: -29.4 }, r, wire),
    'none',
    'Clear headroom well above wire must never false-positive',
  );
  assert.equal(
    checkObstacleSwept({ x: 15, y: 16, z: -49 }, { x: 15, y: 16, z: -49.5 }, r, gantry),
    'none',
    'Wide lateral clearance beside gantry must never false-positive',
  );
});

test('checkObstacleSwept detects exact rounded-AABB corner grazing hits and misses without sampling gaps', () => {
  const r = WORLD.PLAYER_RADIUS;
  const box: ObstacleBox = {
    id: 2001,
    kind: 'gantry',
    center: { x: 0, y: 16, z: -40 },
    halfExtents: { x: 2, y: 2, z: 2 },
  };

  // Very long diagonal segment sweeping past the +X/+Y corner (2, 2) in Z=0 plane:
  // Closest point is midpoint (2 + c, 2 + c), at distance c * sqrt(2) from corner (2, 2).
  // Choose d = r - 0.004 (penetrates rounded corner by only 4mm!) -> MUST HIT even on a 62m segment!
  const hitD = r - 0.004;
  const hitOffset = hitD / Math.SQRT2;
  assert.equal(
    checkObstacleSwept(
      { x: 2 + hitOffset - 22, y: 18 + hitOffset + 22, z: -40 },
      { x: 2 + hitOffset + 22, y: 18 + hitOffset - 22, z: -40 },
      r,
      box,
    ),
    'hit',
    '4mm grazing clip across rounded corner on a ~62m segment must register hit',
  );

  // Move outward by just 1cm past playerRadius -> must NOT hit (returns near-miss)
  const missD = r + 0.01;
  const missOffset = missD / Math.SQRT2;
  assert.equal(
    checkObstacleSwept(
      { x: 2 + missOffset - 22, y: 18 + missOffset + 22, z: -40 },
      { x: 2 + missOffset + 22, y: 18 + missOffset - 22, z: -40 },
      r,
      box,
    ),
    'near-miss',
    '1cm clearance outside rounded corner must return near-miss, never false hit',
  );

  // Exact grazing just inside vs just outside near-miss rounded corner
  const nearR = r + WORLD.NEAR_MISS_MARGIN;
  const nearHitOffset = (nearR - 0.004) / Math.SQRT2;
  assert.equal(
    checkObstacleSwept(
      { x: 2 + nearHitOffset - 22, y: 18 + nearHitOffset + 22, z: -40 },
      { x: 2 + nearHitOffset + 22, y: 18 + nearHitOffset - 22, z: -40 },
      r,
      box,
    ),
    'near-miss',
    '4mm graze inside rounded near-miss boundary on a ~62m segment must register near-miss',
  );
  const nearMissOffset = (nearR + 0.01) / Math.SQRT2;
  assert.equal(
    checkObstacleSwept(
      { x: 2 + nearMissOffset - 22, y: 18 + nearMissOffset + 22, z: -40 },
      { x: 2 + nearMissOffset + 22, y: 18 + nearMissOffset - 22, z: -40 },
      r,
      box,
    ),
    'none',
    '1cm clearance outside rounded near-miss boundary must return none',
  );

  // Near-miss Z window boundary: passing strictly behind -hz - 2.5 or strictly ahead of hz + 1.0 returns none
  assert.equal(
    checkObstacleSwept(
      { x: 0, y: 16, z: -36.5 },
      { x: 0, y: 16, z: -32 },
      r,
      box,
    ),
    'none',
    'Segment touching only the outer edge of the near-miss Z window must return none',
  );

  // Grazing moving drone: player moves along -Z while drone sweeps across X so relative segment clips +X/+Z corner by 5mm
  const drone: ObstacleBox = {
    id: 2002,
    kind: 'drone',
    center: { x: -10, y: 18, z: -40 }, // moved from +10 -> -10
    halfExtents: { x: 2, y: 1, z: 1.5 },
    moving: true,
  };
  // Local prev = (-10, 0, +10), local curr = (+10, 0, -10). Closest point to corner (2, 0, 1.5) sits right on line x + z = 0...
  // Shift player Z so line passes within r - 0.005 of corner (2, 0, 1.5): x + z = 3.5 - (r - 0.005)*sqrt(2)
  const droneHitD = r - 0.005;
  const shift = 3.5 - droneHitD * Math.SQRT2;
  assert.equal(
    checkObstacleSwept(
      { x: 0, y: 18, z: -40 + 10 + shift },
      { x: 0, y: 18, z: -40 - 10 + shift },
      r,
      drone,
      10,
    ),
    'hit',
    '5mm relative corner graze on moving drone must register hit',
  );
  // Shift slightly outward past hit radius: must NOT hit
  const shiftClear = 3.5 + (r + 0.02) * Math.SQRT2;
  assert.equal(
    checkObstacleSwept(
      { x: 0, y: 18, z: -40 + 10 + shiftClear },
      { x: 0, y: 18, z: -40 - 10 + shiftClear },
      r,
      drone,
      10,
    ),
    'near-miss',
    'Moving drone clearing corner by 2cm must not false-hit',
  );
});

test('checkObstacleSwept handles all portal aperture boundaries, diagonals, outside entries, and high-speed crossings', () => {
  const r = WORLD.PLAYER_RADIUS;
  const portal: ObstacleBox = {
    id: 3001,
    kind: 'portal',
    center: { x: 2, y: 20, z: -80 },
    halfExtents: { x: WORLD.CANYON_HALF_WIDTH + 3.2, y: 18.0, z: 1.8 },
    portalHole: { halfW: 6.2, halfH: 5.4 },
  };
  const safeX = portal.portalHole!.halfW - r * 0.35;
  const safeY = portal.portalHole!.halfH - r * 0.35;
  const outerX = portal.halfExtents.x + r;
  const outerY = portal.halfExtents.y + r;

  // 1. Passing straight through the center
  assert.equal(
    checkObstacleSwept({ x: 2, y: 20, z: -60 }, { x: 2, y: 20, z: -100 }, r, portal),
    'none',
    'Straight crossing through portal center must be safe',
  );

  // 2. Close to left and right aperture boundaries (just inside -> safe, just outside -> hit)
  assert.equal(
    checkObstacleSwept(
      { x: 2 - (safeX - 0.05), y: 20, z: -72 },
      { x: 2 - (safeX - 0.05), y: 20, z: -88 },
      r,
      portal,
    ),
    'none',
    'Just inside left aperture edge must stay safe',
  );
  assert.equal(
    checkObstacleSwept(
      { x: 2 - (safeX + 0.05), y: 20, z: -72 },
      { x: 2 - (safeX + 0.05), y: 20, z: -88 },
      r,
      portal,
    ),
    'hit',
    'Just outside left aperture edge must register hit',
  );
  assert.equal(
    checkObstacleSwept(
      { x: 2 + (safeX - 0.05), y: 20, z: -72 },
      { x: 2 + (safeX - 0.05), y: 20, z: -88 },
      r,
      portal,
    ),
    'none',
    'Just inside right aperture edge must stay safe',
  );
  assert.equal(
    checkObstacleSwept(
      { x: 2 + (safeX + 0.05), y: 20, z: -72 },
      { x: 2 + (safeX + 0.05), y: 20, z: -88 },
      r,
      portal,
    ),
    'hit',
    'Just outside right aperture edge must register hit',
  );

  // 3. Close to top and bottom aperture boundaries (just inside -> safe, just outside -> hit)
  assert.equal(
    checkObstacleSwept(
      { x: 2, y: 20 + (safeY - 0.05), z: -72 },
      { x: 2, y: 20 + (safeY - 0.05), z: -88 },
      r,
      portal,
    ),
    'none',
    'Just inside top aperture edge must stay safe',
  );
  assert.equal(
    checkObstacleSwept(
      { x: 2, y: 20 + (safeY + 0.05), z: -72 },
      { x: 2, y: 20 + (safeY + 0.05), z: -88 },
      r,
      portal,
    ),
    'hit',
    'Just outside top aperture edge must register hit',
  );
  assert.equal(
    checkObstacleSwept(
      { x: 2, y: 20 - (safeY - 0.05), z: -72 },
      { x: 2, y: 20 - (safeY - 0.05), z: -88 },
      r,
      portal,
    ),
    'none',
    'Just inside bottom aperture edge must stay safe',
  );
  assert.equal(
    checkObstacleSwept(
      { x: 2, y: 20 - (safeY + 0.05), z: -72 },
      { x: 2, y: 20 - (safeY + 0.05), z: -88 },
      r,
      portal,
    ),
    'hit',
    'Just outside bottom aperture edge must register hit',
  );

  // 4. Diagonal movement safely through the opening
  assert.equal(
    checkObstacleSwept(
      { x: 2 - 4.0, y: 20 - 3.0, z: -77.5 },
      { x: 2 + 4.0, y: 20 + 3.0, z: -82.5 },
      r,
      portal,
    ),
    'none',
    'Diagonal movement staying inside aperture across Z-slab must be safe',
  );

  // 5. Diagonal movement that clips the frame corner while passing Z-slab
  assert.equal(
    checkObstacleSwept(
      { x: 2 + 1.0, y: 20 + 1.0, z: -77.5 },
      { x: 2 + safeX + 1.5, y: 20 + safeY + 1.5, z: -82.5 },
      r,
      portal,
    ),
    'hit',
    'Diagonal movement exiting through the portal frame corner must register hit',
  );

  // 6. Entering the opening from outside the portal wall bounds:
  // (a) Steep diagonal in Z that reaches center well before the portal Z-slab -> safe
  assert.equal(
    checkObstacleSwept(
      { x: 2 + outerX + 8, y: 20, z: -40 },
      { x: 2, y: 20, z: -80 },
      r,
      portal,
    ),
    'none',
    'Approaching from outside wall X bounds into the opening clear of the Z-slab must stay safe',
  );
  // (b) Entering horizontally from outside the outer wall directly into the hole inside the Z-slab -> cuts through solid frame -> hit!
  assert.equal(
    checkObstacleSwept(
      { x: 2 + outerX + 4, y: 20, z: -80 },
      { x: 2, y: 20, z: -80 },
      r,
      portal,
    ),
    'hit',
    'Cutting laterally from outside wall bounds into the hole at portal Z must hit the solid frame',
  );
  // (c) Passing completely outside the outer portal wall bounds -> safe
  assert.equal(
    checkObstacleSwept(
      { x: 2 + outerX + 2, y: 20, z: -70 },
      { x: 2 + outerX + 2, y: 20, z: -90 },
      r,
      portal,
    ),
    'none',
    'Bypassing completely outside outer X bounds must stay safe',
  );
  assert.equal(
    checkObstacleSwept(
      { x: 2, y: 20 + outerY + 2, z: -70 },
      { x: 2, y: 20 + outerY + 2, z: -90 },
      r,
      portal,
    ),
    'none',
    'Flying completely over outer Y bounds must stay safe',
  );

  // 7. High-speed crossing with both X and Y changing rapidly across a huge Z step
  assert.equal(
    checkObstacleSwept(
      { x: 2 - 20, y: 20 + 18, z: -50 },
      { x: 2 + 20, y: 20 - 18, z: -110 },
      r,
      portal,
    ),
    'none',
    'High-speed diagonal X+Y crossing whose Z-slab segment stays inside the aperture must stay safe',
  );
  assert.equal(
    checkObstacleSwept(
      { x: 2 - 20, y: 20 + 18, z: -50 },
      { x: 2 + 20, y: 20 + 12, z: -110 },
      r,
      portal,
    ),
    'hit',
    'High-speed diagonal X+Y crossing hitting the upper wall frame must register hit',
  );
});

test('pendulum swing accelerates downward and naturally loses speed on the upward arc within rope length', () => {
  const anchor: AnchorData = { id: 4001, pos: { x: 0, y: 34, z: -18 }, kind: 'pole', side: 0 };
  const player = makePlayer({
    pos: { x: 0, y: 26, z: 0 },
    vel: { x: 0, y: -2, z: -18 },
  });
  attachWeb(player, anchor, false);

  let minY = player.pos.y;
  let maxAscentSpeed = 0;
  let speedNearNadir = 0;
  let upwardSamples = 0;
  let prevUpwardSpeed = Infinity;
  let upwardDeaccelerated = 0;

  for (let i = 0; i < 140; i++) {
    stepPlayerPhysics(player, { steerX: 0, steerY: 0 }, 1 / 60, 26);
    if (!player.isSwinging) break;
    const dist = vecDist(player.pos, anchor.pos);
    assert.ok(
      dist <= player.ropeLength + 0.08,
      `Rope stretched beyond length during swing: dist=${dist} > ropeLength=${player.ropeLength}`,
    );
    const speed = Math.hypot(player.vel.x, player.vel.y, player.vel.z);
    if (player.pos.y < minY) {
      minY = player.pos.y;
      speedNearNadir = speed;
    }
    if (player.vel.y > 3.0) {
      upwardSamples++;
      if (speed > maxAscentSpeed) maxAscentSpeed = speed;
      if (speed < prevUpwardSpeed) upwardDeaccelerated++;
      prevUpwardSpeed = speed;
    }
  }

  assert.ok(upwardSamples >= 10, `Expected sustained upward swing arc, got ${upwardSamples} samples`);
  assert.ok(
    upwardDeaccelerated >= Math.floor(upwardSamples * 0.7),
    `Upward arc should naturally lose speed under gravity (${upwardDeaccelerated}/${upwardSamples} ticks decelerated)`,
  );
  assert.ok(
    maxAscentSpeed <= speedNearNadir + 0.5,
    `Ascending on web must not artificially accelerate above nadir speed (nadir=${speedNearNadir.toFixed(2)}, maxAscent=${maxAscentSpeed.toFixed(2)})`,
  );
});

test('web release preserves exact velocity across descending, nadir, and ascending phases and reattaches smoothly', () => {
  const cases = [
    { label: 'descending', pos: { x: 2, y: 20, z: -8 }, vel: { x: 2.5, y: -9.5, z: -27 } },
    { label: 'nadir', pos: { x: -1, y: 12, z: -18 }, vel: { x: -1.8, y: 0.2, z: -34 } },
    { label: 'ascending', pos: { x: 1, y: 19, z: -26 }, vel: { x: 3.1, y: 11.4, z: -29 } },
  ];

  for (const c of cases) {
    const p = makePlayer({
      pos: { ...c.pos },
      vel: { ...c.vel },
      isSwinging: true,
      anchorId: 5001,
      anchorPos: { x: 0, y: 34, z: -18 },
      ropeLength: vecDist(c.pos, { x: 0, y: 34, z: -18 }),
      swingTime: 0.6,
    });
    const beforeVel = { ...p.vel };
    const rel = releaseWeb(p, false);
    assert.equal(rel.released, true, `${c.label}: release should succeed`);
    assert.deepEqual(p.vel, beforeVel, `${c.label}: velocity must be preserved verbatim on release`);

    // Immediate reattach to a valid forward anchor preserves momentum with zero position jump
    const nextAnchor: AnchorData = {
      id: 5002,
      pos: { x: 4, y: 34, z: c.pos.z - 28 },
      kind: 'pole',
      side: 0,
    };
    const posBefore = { ...p.pos };
    attachWeb(p, nextAnchor, false);
    assert.deepEqual(p.pos, posBefore, `${c.label}: reattach must not shift player position`);
    assert.ok(p.ropeLength >= vecDist(posBefore, nextAnchor.pos) - 1e-6);
    assert.ok(p.ropeLength <= WORLD.MAX_ROPE_LENGTH + 1e-6);
  }
});

test('computeAdaptiveSubsteps scales smoothly with speed and caps safely', () => {
  assert.equal(computeAdaptiveSubsteps(25, 1 / 60), 1); // ~0.42m step
  assert.ok(computeAdaptiveSubsteps(75, 1 / 60) >= 2); // 270 km/h -> >1.15m per frame
  assert.ok(computeAdaptiveSubsteps(95, 1 / 60) >= 2); // 342 km/h
  assert.equal(computeAdaptiveSubsteps(500, 0.05, 1.15, 6), 6); // capped at maxSubsteps
  assert.equal(computeAdaptiveSubsteps(0, 0.016), 1);
  assert.equal(computeAdaptiveSubsteps(60, 0), 1);
});

test('high-speed obstacles at 180, 200, 250, and 320 km/h never tunnel under swept checks with adaptive substeps', () => {
  const speedsKmh = [180, 200, 250, 320];
  const r = WORLD.PLAYER_RADIUS;
  const obstacles: ObstacleBox[] = [
    {
      id: 6001,
      kind: 'wire',
      center: { x: 0, y: 18, z: -60 },
      halfExtents: { x: WORLD.PLAY_HALF_WIDTH, y: 0.45, z: 0.35 },
    },
    {
      id: 6002,
      kind: 'drone',
      center: { x: 0, y: 18, z: -60 },
      halfExtents: { x: 2.2, y: 1.15, z: 1.4 },
    },
    {
      id: 6003,
      kind: 'billboard',
      center: { x: 0, y: 18, z: -60 },
      halfExtents: { x: 6, y: 3, z: 0.9 },
    },
  ];

  for (const kmh of speedsKmh) {
    const mps = kmh / 3.6;
    const frameDt = 1 / 30; // stressful 30 FPS mobile frame
    const substeps = computeAdaptiveSubsteps(mps, frameDt, 1.15, 6);
    const subDt = frameDt / substeps;

    for (const obs of obstacles) {
      let hit = false;
      let z = -55;
      for (let step = 0; step < 30 && !hit; step++) {
        for (let s = 0; s < substeps; s++) {
          const prev = { x: 0, y: 18, z };
          z -= mps * subDt;
          const curr = { x: 0, y: 18, z };
          if (checkObstacleSwept(prev, curr, r, obs) === 'hit') {
            hit = true;
            break;
          }
        }
      }
      assert.equal(hit, true, `Must detect ${obs.kind} hit at ${kmh} km/h (30 FPS, substeps=${substeps})`);
    }
  }
});

test('checkSphereSwept catches high-speed homing missiles that tunnel past point checks', () => {
  // At 250 km/h + missile lead (~91 m/s closing speed) over a 50ms hitch, missile travels 4.55m in one frame!
  const prevPlayer = { x: 0, y: 18, z: -100 };
  const currPlayer = { x: 0, y: 18, z: -103.5 };
  const prevMissile = { x: 0, y: 18, z: -97 }; // behind player
  const currMissile = { x: 0, y: 18, z: -106.5 }; // jumped straight past player

  // Naive point check at end of frame misses (dist = 3.0 > 1.95)
  const endDist = Math.hypot(
    currMissile.x - currPlayer.x,
    currMissile.y - currPlayer.y,
    currMissile.z - currPlayer.z,
  );
  assert.ok(endDist > 1.95, 'Fixture should miss naive endpoint check');

  assert.equal(
    checkSphereSwept(prevPlayer, currPlayer, prevMissile, currMissile, 1.95),
    true,
    'Swept sphere check must catch head-on missile crossing between frames',
  );

  // Clean dodge laterally by 3.2m must not false-positive
  assert.equal(
    checkSphereSwept(
      prevPlayer,
      currPlayer,
      { x: 3.2, y: 18, z: -97 },
      { x: 3.2, y: 18, z: -106.5 },
      1.95,
    ),
    false,
    'Lateral missile dodge outside combined radius must stay safe',
  );
});

test('adaptive substepping produces consistent high-speed motion across 60 FPS and 20 FPS frames', () => {
  const speed = 72; // ~259 km/h
  const sim = (frameDt: number, totalTime: number) => {
    const p = makePlayer({
      pos: { x: 0, y: 20, z: 0 },
      vel: { x: 0, y: -3, z: -speed },
      forwardSpeed: speed,
    });
    const frames = Math.round(totalTime / frameDt);
    for (let f = 0; f < frames; f++) {
      const n = computeAdaptiveSubsteps(speed, frameDt, 1.15, 6);
      const subDt = frameDt / n;
      for (let s = 0; s < n; s++) {
        stepPlayerPhysics(p, { steerX: 0, steerY: 0 }, subDt, speed);
      }
    }
    return p;
  };

  const p60 = sim(1 / 60, 0.5);
  const p20 = sim(0.05, 0.5);

  assert.ok(Math.abs(p60.pos.z - p20.pos.z) < 0.25, `Z diverged: 60fps=${p60.pos.z.toFixed(2)}, 20fps=${p20.pos.z.toFixed(2)}`);
  assert.ok(Math.abs(p60.pos.y - p20.pos.y) < 0.25, `Y diverged: 60fps=${p60.pos.y.toFixed(2)}, 20fps=${p20.pos.y.toFixed(2)}`);
});
