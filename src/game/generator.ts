import {
  AnchorData,
  AnchorKind,
  BiomeId,
  BuildingData,
  ChunkData,
  CoinData,
  ObstacleBox,
  ObstacleKind,
  PowerUpData,
  PowerUpType,
  WORLD,
} from './types';
import { computeDifficulty } from './physics';
import { pickWeightedObstacleKind } from './biomes';

const POWERUP_TYPES: PowerUpType[] = [
  'magnet',
  'speed',
  'shield',
  'slowmo',
  'superswing',
];

const BILLBOARD_COLORS = [0xef4444, 0x0ea5e9, 0xf59e0b, 0x10b981, 0xf43f5e, 0x6366f1];

// Simple deterministic PRNG so chunks can be tested deterministically
export class SeededRng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    this.s = (1664525 * this.s + 1013904223) >>> 0;
    return this.s / 4294967296;
  }
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

export interface GeneratorState {
  nextAnchorId: number;
  nextObstacleId: number;
  nextCoinId: number;
  nextPowerUpId: number;
  lastAnchorSide: -1 | 1;
  lastAnchorY: number;
  lastObstacleKind: ObstacleKind | null;
  lastObstacleZ: number;
  lastObstacleY: number;
  chunksSinceBridge: number;
  chunksSinceWire: number;
  chunksSincePortal: number;
}

export function createGeneratorState(): GeneratorState {
  return {
    nextAnchorId: 1,
    nextObstacleId: 1,
    nextCoinId: 1,
    nextPowerUpId: 1,
    lastAnchorSide: 1,
    lastAnchorY: 32.0,
    lastObstacleKind: null,
    lastObstacleZ: 999,
    lastObstacleY: 16.0,
    chunksSinceBridge: 3,
    chunksSinceWire: 2,
    chunksSincePortal: 2,
  };
}

export function generateChunk(
  index: number,
  rng: SeededRng,
  gen: GeneratorState,
  options: {
    chill?: boolean;
    biome?: BiomeId;
    nextBiome?: BiomeId;
    biomeBlend?: number;
  } = {},
): ChunkData {
  const zStart = -index * WORLD.CHUNK_LENGTH;
  const zEnd = zStart - WORLD.CHUNK_LENGTH;
  const distanceMeters = Math.max(0, -zStart);
  const diff = computeDifficulty(distanceMeters, Boolean(options.chill));
  const biome: BiomeId = options.biome ?? 'neon_city';
  const nextBiome: BiomeId = options.nextBiome ?? biome;
  const biomeBlend = Math.max(0, Math.min(1, options.biomeBlend ?? 0));
  const obstacleBiome: BiomeId = biomeBlend >= 0.5 ? nextBiome : biome;

  const buildings: BuildingData[] = [];
  const anchors: AnchorData[] = [];
  const obstacles: ObstacleBox[] = [];
  const coins: CoinData[] = [];
  const powerUps: PowerUpData[] = [];

  // 1. Buildings on both sides of the canyon (Neon City & smooth transition zones out of/into the city)
  const cityWeight =
    biome === 'neon_city' && nextBiome === 'neon_city'
      ? 1
      : biome === 'neon_city'
      ? 1 - biomeBlend
      : nextBiome === 'neon_city'
      ? biomeBlend
      : 0;
  if (cityWeight > 0.08) {
    for (const side of [-1, 1] as const) {
      let cursorZ = zStart;
      while (cursorZ > zEnd + 1) {
        const depth = rng.range(18, 28);
        const actualDepth = Math.min(depth, cursorZ - zEnd);
        if (actualDepth < 8) break;
        const width = rng.range(14, 24);
        const heightScale = 0.58 + 0.42 * cityWeight;
        const height = rng.range(50, 102) * heightScale; // tall enough to cleanly anchor high rooftop pulls
        const x = side * (WORLD.CANYON_HALF_WIDTH + width * 0.5 + rng.range(0, 2.2));
        const z = cursorZ - actualDepth * 0.5;
        const keepBuilding = cityWeight >= 0.85 || rng.next() < cityWeight;

        if (keepBuilding) {
          const hasBillboard = rng.next() < 0.15 * cityWeight;
          buildings.push({
            side,
            x,
            z,
            width,
            height,
            depth: actualDepth,
            styleIndex: rng.int(0, 5),
            hasSpire: height > 65 && rng.next() < 0.36,
            hasWaterTower: height < 62 && rng.next() < 0.25,
            hasBillboard,
            billboardY: rng.range(16, Math.min(30, Math.max(17, height - 12))),
            billboardColor: rng.pick(BILLBOARD_COLORS),
            hasPenthouse: rng.next() < 0.55,
          });
        }

        cursorZ -= actualDepth + rng.range(4.2, 8.2);
      }
    }
  }

  // 2. Web anchors tuned to a sweet spot: welcoming early (4/chunk), balanced mid (3-4), tighter skillful late-game (3/chunk)
  const baseAnchorCount =
    options.chill
      ? 4
      : index < 4
      ? 4
      : index < 12
      ? rng.next() < 0.5 ? 4 : 3
      : 3;
  const stepZ = WORLD.CHUNK_LENGTH / baseAnchorCount;

  for (let i = 0; i < baseAnchorCount; i++) {
    const az = zStart - stepZ * (i + 0.45) + rng.range(-2.0, 2.0);
    const roll = rng.next();
    let kind: AnchorKind = 'pole';
    let side: -1 | 0 | 1 = gen.lastAnchorSide === 1 ? -1 : 1;
    let ax = side * rng.range(9.0, 14.2);
    let ay = rng.range(28.0, 40.0);

    // Sweet-spot height mix: ~28% same-height chains; varied pool is ~20% low, ~36% mid, ~44% high (up to 46m)
    const keepSameHeight = rng.next() < 0.28;
    let targetY: number;
    if (keepSameHeight) {
      targetY = Math.max(15.5, Math.min(46.0, gen.lastAnchorY + rng.range(-1.5, 1.5)));
    } else {
      const band = rng.next();
      if (band < 0.20) {
        // Low swooping anchor
        targetY = rng.range(15.0, 21.0);
      } else if (band < 0.56) {
        // Mid-canyon anchor
        targetY = rng.range(23.5, 31.5);
      } else {
        // High rooftop/sky-crane anchor for thrilling lofty swings
        targetY = rng.range(33.5, 46.0);
      }
    }

    if (roll < 0.26 && index >= 1) {
      // Central overhead anchor (bridge/sky gantry truss)
      kind = 'bridge';
      side = 0;
      ax = rng.range(-4.5, 4.5);
      ay = Math.max(22.0, targetY);
    } else if (roll < 0.54) {
      kind = 'crane';
      ax = side * rng.range(7.5, 13.0);
      ay = targetY;
    } else if (roll < 0.80) {
      kind = 'pole';
      ax = side * rng.range(10.5, 14.8);
      ay = targetY;
    } else {
      kind = 'billboard';
      ax = side * rng.range(12.2, 15.6);
      ay = targetY;
    }

    if (side !== 0) gen.lastAnchorSide = side;
    gen.lastAnchorY = ay;

    anchors.push({
      id: gen.nextAnchorId++,
      pos: { x: ax, y: ay, z: az },
      kind,
      side,
    });
  }

  // Always add one extra high-visibility opening anchor right ahead in chunk 0
  if (index === 0) {
    anchors.unshift({
      id: gen.nextAnchorId++,
      pos: { x: 4.0, y: 27.5, z: -20 },
      kind: 'bridge',
      side: 0,
    });
  }

  // 3. Obstacles (skipped in chill mode; tight fair Z spacing, no stacked full-width barriers, heights match high swings!)
  let spawnedBridgeInChunk = false;
  let spawnedWireInChunk = false;
  let spawnedPortalInChunk = false;
  if (!options.chill && index >= 3 && rng.next() < diff.obstacleChance) {
    let obsCount = 1;
    if (diff.maxObstaclesPerChunk >= 2 && rng.next() < Math.min(0.72, (index - 5) * 0.1)) {
      obsCount = 2;
    }
    if (diff.maxObstaclesPerChunk >= 3 && rng.next() < Math.min(0.52, (index - 15) * 0.07)) {
      obsCount = 3;
    }

    const minSpacingZ = Math.max(19.5, 29.0 - Math.min(9.5, index * 0.42));

    for (let o = 0; o < obsCount; o++) {
      const slotFrac =
        obsCount === 1
          ? rng.range(0.3, 0.7)
          : (o + 0.5) / obsCount;
      const oz = zStart - WORLD.CHUNK_LENGTH * slotFrac;

      // Guarantee fair reaction spacing both inside chunks and across chunk boundaries
      const distFromPrevZ = gen.lastObstacleZ - oz;
      if (distFromPrevZ < minSpacingZ) continue;
      if (
        (gen.lastObstacleKind === 'bridge' ||
          gen.lastObstacleKind === 'wire' ||
          gen.lastObstacleKind === 'portal') &&
        distFromPrevZ < 25.0
      ) {
        continue;
      }

      const allowBridge =
        !spawnedBridgeInChunk &&
        !spawnedWireInChunk &&
        !spawnedPortalInChunk &&
        gen.chunksSinceBridge >= 2;
      const allowWire =
        !spawnedWireInChunk &&
        !spawnedBridgeInChunk &&
        !spawnedPortalInChunk &&
        gen.chunksSinceWire >= 1;
      const allowPortal =
        !spawnedPortalInChunk &&
        !spawnedBridgeInChunk &&
        !spawnedWireInChunk &&
        index >= 14 &&
        gen.chunksSincePortal >= 4;

      const basePool: ObstacleKind[] =
        index < 6
          ? ['crane', 'gantry', 'billboard']
          : [
              'crane',
              'drone',
              'gantry',
              'billboard',
              ...(allowWire ? (['wire'] as const) : []),
              ...(allowBridge ? (['bridge'] as const) : []),
              ...(allowPortal ? (['portal'] as const) : []),
            ];

      const kind = pickWeightedObstacleKind(
        basePool,
        obstacleBiome,
        gen.lastObstacleKind,
        rng.next(),
      );
      gen.lastObstacleKind = kind;
      if (kind === 'bridge') spawnedBridgeInChunk = true;
      if (kind === 'wire') spawnedWireInChunk = true;
      if (kind === 'portal') spawnedPortalInChunk = true;

      const id = gen.nextObstacleId++;
      // Keep vertical heights exciting across low, mid, AND high airspace so soaring high still demands skill
      const biasHigh = rng.next() < 0.42;
      let oy = 15;

      if (kind === 'crane') {
        const fromSide = rng.next() < 0.5 ? -1 : 1;
        const span = rng.range(16, 23);
        oy = biasHigh ? rng.range(26, 38) : rng.range(14, 24);
        obstacles.push({
          id,
          kind,
          center: {
            x: fromSide * (WORLD.CANYON_HALF_WIDTH - span * 0.5),
            y: oy,
            z: oz,
          },
          halfExtents: { x: span * 0.5, y: 1.5, z: 1.6 },
        });
      } else if (kind === 'drone') {
        const baseX = rng.range(-5, 5);
        oy = biasHigh ? rng.range(26, 39) : rng.range(13.5, 24);
        obstacles.push({
          id,
          kind,
          center: { x: baseX, y: oy, z: oz },
          halfExtents: { x: 2.2, y: 1.15, z: 1.8 },
          moving: true,
          baseX,
          moveAmp: rng.range(5.5, 10.0),
          moveFreq: rng.range(1.3, 2.3),
          movePhase: rng.range(0, Math.PI * 2),
        });
      } else if (kind === 'gantry') {
        // Overhead boulevard sign (under OR over decision)
        oy = rng.range(12.0, 23.5);
        obstacles.push({
          id,
          kind,
          center: { x: 0, y: oy, z: oz },
          halfExtents: { x: 11.5, y: 2.2, z: 1.4 },
        });
        // Add an elevated escape anchor ONLY when no clear overhead anchor already exists ahead of it
        const hasNearbyOverhead = anchors.some(
          (a) => a.pos.z > oz && a.pos.z - oz <= 26 && a.pos.y >= oy + 11,
        );
        if (!hasNearbyOverhead) {
          const rescueZ = Math.min(zStart - 4, oz + 16);
          anchors.push({
            id: gen.nextAnchorId++,
            pos: { x: rng.range(-4.5, 4.5), y: Math.min(45, oy + 18), z: rescueZ },
            kind: 'bridge',
            side: 0,
          });
        }
      } else if (kind === 'wire') {
        // High-voltage sagging cable across canyon (varied low/mid/high with fair spacing from previous obstacle)
        oy = biasHigh ? rng.range(22.0, 31.0) : rng.range(11.0, 19.5);
        if (Math.abs(oy - gen.lastObstacleY) < 4.5 && distFromPrevZ < 30) {
          oy = oy > 20 ? oy - 7.5 : oy + 8.5;
        }
        obstacles.push({
          id,
          kind,
          center: { x: 0, y: oy, z: oz },
          halfExtents: { x: WORLD.PLAY_HALF_WIDTH, y: 0.9, z: 0.7 },
        });
      } else if (kind === 'bridge') {
        // Variable-height pedestrian skybridge: either LOW (vault over!) or HIGH (swoop underneath OR over!)
        const isHighBridge = rng.next() < 0.5;
        oy = isHighBridge ? rng.range(23.5, 31.0) : rng.range(11.5, 16.5);
        obstacles.push({
          id,
          kind,
          center: { x: 0, y: oy, z: oz },
          halfExtents: { x: WORLD.CANYON_HALF_WIDTH, y: 2.3, z: 2.8 },
        });
        const hasRescue = anchors.some(
          (a) => a.pos.z > oz && a.pos.z - oz <= 24 && a.pos.y >= oy + 12,
        );
        if (!hasRescue) {
          const rescueZ = Math.min(zStart - 4, oz + 18);
          anchors.push({
            id: gen.nextAnchorId++,
            pos: { x: rng.range(-3.5, 3.5), y: Math.min(46, oy + 18), z: rescueZ },
            kind: 'bridge',
            side: 0,
          });
        }
      } else if (kind === 'portal') {
        // Giant architectural sky-wall with an illuminated center hole to thread through!
        oy = rng.range(17.5, 25.5);
        const cx = rng.range(-3.2, 3.2);
        obstacles.push({
          id,
          kind,
          center: { x: cx, y: oy, z: oz },
          halfExtents: { x: WORLD.CANYON_HALF_WIDTH + 3.2, y: 18.0, z: 1.8 },
          portalHole: { halfW: 6.2, halfH: 5.4 },
        });
        // Guarantee a clean lead-in anchor lined up gently toward the center hole
        const hasLead = anchors.some((a) => a.pos.z > oz && a.pos.z - oz <= 26 && a.pos.y >= oy + 4);
        if (!hasLead) {
          const leadZ = Math.min(zStart - 4, oz + 18);
          anchors.push({
            id: gen.nextAnchorId++,
            pos: { x: cx, y: Math.min(45, oy + 13), z: leadZ },
            kind: 'bridge',
            side: 0,
          });
        }
      } else {
        // Protruding vintage marquee sign across mid or high skyline leaving wide bypass lanes
        const fromSide = rng.next() < 0.5 ? -1 : 1;
        oy = biasHigh ? rng.range(24.0, 35.0) : rng.range(11.5, 21.5);
        obstacles.push({
          id,
          kind,
          center: { x: fromSide * rng.range(7.2, 11.4), y: oy, z: oz },
          halfExtents: { x: 5.5, y: 3.6, z: 1.2 },
        });
      }

      // Tag the most recently pushed obstacle with the active biome visual style
      if (obstacles.length > 0) {
        obstacles[obstacles.length - 1].visualStyle = obstacleBiome;
      }

      gen.lastObstacleZ = oz;
      gen.lastObstacleY = oy;
    }
  }
  gen.chunksSinceBridge = spawnedBridgeInChunk ? 0 : gen.chunksSinceBridge + 1;
  gen.chunksSinceWire = spawnedWireInChunk ? 0 : gen.chunksSinceWire + 1;
  gen.chunksSincePortal = spawnedPortalInChunk ? 0 : gen.chunksSincePortal + 1;

  // 4. Inviting coin arc guiding the player along a smooth pendulum swing path
  const arcXStart = rng.range(-7.5, 7.5);
  const arcXEnd = rng.range(-7.5, 7.5);
  const arcBaseY = rng.range(11.5, 18.0);
  const arcDip = rng.range(3.5, 6.2);
  const coinCount = 7;

  for (let c = 0; c < coinCount; c++) {
    const t = c / (coinCount - 1);
    const cz = zStart - 8 - t * (WORLD.CHUNK_LENGTH - 16);
    const cx = arcXStart + (arcXEnd - arcXStart) * t;
    // Parabolic pendulum dip curve
    const dip = 4 * t * (1 - t) * arcDip;
    const cy = arcBaseY + arcDip - dip;

    // Avoid spawning coin directly inside an obstacle box
    const blocked = obstacles.some(
      (o) =>
        Math.abs(cx - o.center.x) < o.halfExtents.x + 1.8 &&
        Math.abs(cy - o.center.y) < o.halfExtents.y + 1.8 &&
        Math.abs(cz - o.center.z) < o.halfExtents.z + 1.8,
    );
    if (!blocked) {
      coins.push({
        id: gen.nextCoinId++,
        pos: { x: cx, y: cy, z: cz },
        collected: false,
      });
    }
  }

  // 5. Special Power-Up Box (roughly every 2 chunks, guaranteed in chunk 2 for quick excitement)
  if (index === 2 || (index > 2 && rng.next() < 0.56)) {
    const type = index === 2 ? 'magnet' : rng.pick(POWERUP_TYPES);
    const px = rng.range(-6.5, 6.5);
    const py = rng.range(12.5, 22.0);
    const pz = zStart - WORLD.CHUNK_LENGTH * rng.range(0.4, 0.65);
    powerUps.push({
      id: gen.nextPowerUpId++,
      type,
      pos: { x: px, y: py, z: pz },
      collected: false,
    });
  }

  return {
    index,
    zStart,
    zEnd,
    buildings,
    anchors,
    obstacles,
    coins,
    powerUps,
    biome,
    nextBiome,
    biomeBlend,
  };
}
