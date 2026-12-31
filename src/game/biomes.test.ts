import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BIOME_IDS,
  BIOME_CONFIGS,
  BiomeManager,
  blendBiomePalettes,
  pickWeightedObstacleKind,
} from './biomes';
import {
  BiomeSceneAssets,
  riverCenterX,
  riverHalfWidth,
  WorldObjectPool,
} from './biomeScenery';
import { createGeneratorState, generateChunk, SeededRng } from './generator';
import { BiomeId, WORLD } from './types';

test('BiomeManager always starts in Neon City and transitions inside configured distance range', () => {
  for (const seed of [1, 42, 1337, 20260401, 987654321]) {
    const bm = new BiomeManager(seed);
    const start = bm.getStateAtDistance(0);
    assert.equal(start.currentBiome, 'neon_city');
    assert.equal(start.transitionBlend, 0);
    assert.equal(start.segmentStart, 0);
    assert.ok(
      start.segmentEnd >= BIOME_CONFIGS.neon_city.minDistance &&
        start.segmentEnd <= BIOME_CONFIGS.neon_city.maxDistance,
      `Expected neon_city end (${start.segmentEnd}) within [${BIOME_CONFIGS.neon_city.minDistance}, ${BIOME_CONFIGS.neon_city.maxDistance}]`,
    );
    assert.notEqual(start.nextBiome, 'neon_city');
  }
});

test('BiomeManager introduces all four biomes in order before endlessly shuffling with no immediate repeats', () => {
  const bm = new BiomeManager(4242);
  // Force generation far beyond 80,000 meters (~35+ segments)
  bm.ensureSegmentForDistance(85000);
  const segs = bm.getSegmentsSnapshot();
  assert.ok(segs.length >= 30, `Expected >= 30 segments, got ${segs.length}`);

  // First 4 segments cover all 4 distinct environments
  const firstFour = new Set(segs.slice(0, 4).map((s) => s.biome));
  assert.equal(firstFour.size, ALL_BIOME_IDS.length);
  assert.equal(segs[0].biome, 'neon_city');

  // Every segment respects [minDistance, maxDistance], continuity, and never immediately repeats
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const cfg = BIOME_CONFIGS[seg.biome];
    const dur = seg.endDistance - seg.startDistance;
    assert.ok(
      dur >= cfg.minDistance && dur <= cfg.maxDistance,
      `Segment ${i} (${seg.biome}) duration ${dur} out of [${cfg.minDistance}, ${cfg.maxDistance}]`,
    );
    assert.notEqual(seg.biome, seg.nextBiome, `Segment ${i} repeated ${seg.biome}`);
    assert.ok(seg.transitionStart > seg.startDistance && seg.transitionStart < seg.endDistance);
    if (i > 0) {
      assert.equal(seg.startDistance, segs[i - 1].endDistance);
      assert.equal(seg.biome, segs[i - 1].nextBiome);
      assert.notEqual(seg.biome, segs[i - 1].biome);
    }
  }
});

test('BiomeManager is deterministic for identical seeds and varies across different seeds', () => {
  const bmA = new BiomeManager(777);
  const bmB = new BiomeManager(777);
  const bmC = new BiomeManager(888);

  bmA.ensureSegmentForDistance(35000);
  bmB.ensureSegmentForDistance(35000);
  bmC.ensureSegmentForDistance(35000);

  assert.deepEqual(bmA.getSegmentsSnapshot(), bmB.getSegmentsSnapshot());

  const diffExists = bmA
    .getSegmentsSnapshot()
    .slice(0, 12)
    .some((seg, idx) => {
      const other = bmC.getSegmentsSnapshot()[idx];
      return !other || seg.endDistance !== other.endDistance || seg.biome !== other.biome;
    });
  assert.ok(diffExists, 'Expected different seeds to yield different biome schedules');
});

test('Transition blend is strictly smooth [0..1] across distance window and independent of time', () => {
  const bm = new BiomeManager(12345);
  const first = bm.getStateAtDistance(0);
  const seg = bm.ensureSegmentForDistance(0);

  // Before transition window -> blend is 0
  assert.equal(bm.getStateAtDistance(seg.transitionStart - 1).transitionBlend, 0);

  // Strictly monotonic across transition window
  let prev = 0;
  for (let frac = 0.05; frac <= 1.0; frac += 0.05) {
    const d = seg.transitionStart + (seg.endDistance - seg.transitionStart) * frac;
    const state = bm.getStateAtDistance(Math.min(seg.endDistance - 0.001, d));
    assert.ok(state.transitionBlend >= prev && state.transitionBlend <= 1);
    assert.ok(Math.abs(state.biomeWeights[state.currentBiome] + state.biomeWeights[state.nextBiome] - 1) < 1e-9);
    prev = state.transitionBlend;
  }

  // Right after crossing boundary -> new biome becomes currentBiome with blend 0
  const after = bm.getStateAtDistance(seg.endDistance + 1);
  assert.equal(after.currentBiome, first.nextBiome);
  assert.equal(after.transitionBlend, 0);

  // Querying same distance repeatedly yields identical result (not frame/time driven)
  assert.deepEqual(bm.getStateAtDistance(seg.transitionStart + 80), bm.getStateAtDistance(seg.transitionStart + 80));
});

test('blendBiomePalettes interpolates colors and cityPresence smoothly within valid RGB bounds', () => {
  const p0 = blendBiomePalettes('neon_city', 'mountain_valley', 0);
  const pMid = blendBiomePalettes('neon_city', 'mountain_valley', 0.5);
  const p1 = blendBiomePalettes('neon_city', 'mountain_valley', 1);

  assert.equal(p0.skyTop, BIOME_CONFIGS.neon_city.palette.skyTop);
  assert.equal(p0.cityPresence, 1);
  assert.equal(pMid.cityPresence, 0.5);
  assert.equal(p1.skyTop, BIOME_CONFIGS.mountain_valley.palette.skyTop);
  assert.equal(p1.cityPresence, 0);

  for (const col of [pMid.skyTop, pMid.skyMid, pMid.skyHorizon, pMid.fogColor, pMid.keyLight]) {
    assert.ok(col >= 0 && col <= 0xffffff, `Invalid color hex ${col}`);
  }
});

test('pickWeightedObstacleKind avoids immediate repeats and strictly enforces biome obstacle weights', () => {
  const pool = ['crane', 'drone', 'gantry', 'wire', 'bridge', 'billboard', 'portal'] as const;
  for (const biome of ALL_BIOME_IDS) {
    const weights = BIOME_CONFIGS[biome].obstacleWeights;
    for (const last of pool) {
      for (const r of [0, 0.15, 0.42, 0.73, 0.99]) {
        const picked = pickWeightedObstacleKind(pool, biome, last, r);
        assert.notEqual(picked, last, `Should avoid repeating ${last} in ${biome}`);
        assert.ok(
          weights[picked] > 0,
          `Picked disabled obstacle ${picked} (weight ${weights[picked]}) in ${biome}`,
        );
      }
    }
  }
});

test('generateChunk produces only approved obstacles per biome, valid anchors, and zero obstacles in chill mode', () => {
  const expectedAllowed: Record<BiomeId, Set<string>> = {
    neon_city: new Set(['crane', 'drone', 'gantry', 'wire', 'bridge', 'billboard', 'portal']),
    mountain_valley: new Set(['crane', 'gantry', 'wire', 'bridge', 'billboard', 'portal']),
    cactus_desert: new Set(['crane', 'bridge', 'billboard', 'portal']),
    mountain_peaks: new Set(['gantry', 'wire', 'bridge', 'billboard', 'portal']),
  };

  for (const biome of ALL_BIOME_IDS) {
    // Classic mode
    const rng = new SeededRng(505);
    const gen = createGeneratorState();
    let totalObstacles = 0;
    const seenKinds = new Set<string>();
    for (let idx = 0; idx < 40; idx++) {
      const chunk = generateChunk(idx, rng, gen, { chill: false, biome });
      assert.equal(chunk.biome, biome);
      if (biome !== 'neon_city') {
        assert.equal(chunk.buildings.length, 0, `Pure ${biome} should not spawn city skyscrapers`);
      } else {
        assert.ok(chunk.buildings.length > 0, 'Neon City should spawn skyscrapers');
      }
      assert.ok(chunk.anchors.length >= 3, `Chunk ${idx} in ${biome} needs >= 3 anchors`);
      for (const obs of chunk.obstacles) {
        totalObstacles += 1;
        seenKinds.add(obs.kind);
        assert.equal(obs.visualStyle, biome);
        assert.ok(
          expectedAllowed[biome].has(obs.kind),
          `Unexpected obstacle ${obs.kind} spawned in ${biome}`,
        );
        assert.ok(obs.halfExtents.x > 0 && obs.halfExtents.y > 0 && obs.halfExtents.z > 0);
        // Safe clearance: never spawn inside initial player safe zone (chunks 0..2)
        assert.ok(obs.center.z < -WORLD.CHUNK_LENGTH * 3, 'No obstacles in opening 3 chunks');
      }
    }
    assert.ok(totalObstacles >= 10, `Expected obstacles in ${biome}`);
    if (biome === 'neon_city') {
      assert.ok(seenKinds.has('drone'), 'Expected drones to still spawn in Neon City');
    } else {
      assert.ok(!seenKinds.has('drone'), `Drones must not spawn in ${biome}`);
    }

    // Chill mode
    const chillRng = new SeededRng(505);
    const chillGen = createGeneratorState();
    for (let idx = 0; idx < 10; idx++) {
      const chunk = generateChunk(idx, chillRng, chillGen, { chill: true, biome });
      assert.equal(chunk.obstacles.length, 0, `Chill mode must spawn zero obstacles in ${biome}`);
    }
  }
});

test('transition chunk blends city buildings down cleanly as blend advances 0 -> 1', () => {
  const rng0 = new SeededRng(99);
  const gen0 = createGeneratorState();
  const fullCity = generateChunk(12, rng0, gen0, {
    biome: 'neon_city',
    nextBiome: 'mountain_valley',
    biomeBlend: 0,
  });

  const rng1 = new SeededRng(99);
  const gen1 = createGeneratorState();
  const pureValley = generateChunk(12, rng1, gen1, {
    biome: 'neon_city',
    nextBiome: 'mountain_valley',
    biomeBlend: 1,
  });

  assert.ok(fullCity.buildings.length > 0);
  assert.equal(pureValley.buildings.length, 0);
});

test('WorldObjectPool recycles biome props across repeated chunk cycles without unbounded creation', () => {
  const assets = new BiomeSceneAssets();
  const pool = new WorldObjectPool(assets, 20);
  try {
    const firstBatch = [
      pool.acquire('pine'),
      pool.acquire('cactus'),
      pool.acquire('alpine_spire'),
      pool.acquire('mesa_pillar'),
    ];
    const createdAfterFirst = pool.totalCreated;
    assert.equal(createdAfterFirst, 4);

    firstBatch.forEach((p) => pool.release(p));
    assert.equal(pool.getPooledCount(), 4);

    // Re-acquiring reuses pooled objects with zero new allocations
    const secondBatch = [
      pool.acquire('pine'),
      pool.acquire('cactus'),
      pool.acquire('alpine_spire'),
      pool.acquire('mesa_pillar'),
    ];
    assert.equal(pool.totalCreated, createdAfterFirst);
    assert.equal(pool.getPooledCount(), 0);
    secondBatch.forEach((p) => pool.release(p));
    assert.equal(pool.getPooledCount(), 4);
  } finally {
    pool.dispose();
    assets.dispose();
  }
});

test('BiomeManager lockedBiome stays locked to selected biome across arbitrary distances', () => {
  for (const biome of ALL_BIOME_IDS) {
    const bm = new BiomeManager(4242, BIOME_CONFIGS, biome);
    assert.equal(bm.getLockedBiome(), biome);
    for (const d of [0, 500, 2200, 10000, 50000]) {
      const state = bm.getStateAtDistance(d);
      assert.equal(state.currentBiome, biome);
      assert.equal(state.nextBiome, biome);
      assert.equal(state.dominantBiome, biome);
      assert.equal(state.transitionBlend, 0);
      assert.equal(state.biomeWeights[biome], 1);
      for (const other of ALL_BIOME_IDS) {
        if (other !== biome) {
          assert.equal(state.biomeWeights[other], 0);
        }
      }
    }
  }
});

test('riverCenterX and riverHalfWidth are seamless and bounded across chunk boundaries', () => {
  const chunkLen = 64;
  for (let i = 1; i <= 30; i++) {
    const boundaryZ = -i * chunkLen;
    const before = riverCenterX(boundaryZ + 0.001);
    const exact = riverCenterX(boundaryZ);
    const after = riverCenterX(boundaryZ - 0.001);
    assert.ok(Math.abs(before - exact) < 0.01, `River centerline jumped at ${boundaryZ}`);
    assert.ok(Math.abs(after - exact) < 0.01, `River centerline jumped at ${boundaryZ}`);
    const w = riverHalfWidth(boundaryZ);
    assert.ok(w >= 3.5 && w <= 6.0, `River half-width out of bounds: ${w}`);
    assert.ok(Math.abs(exact) + w < 14.0, 'River must stay comfortably inside canyon floor');
  }
});

