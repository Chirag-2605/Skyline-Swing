import { BiomeId, FloatingCallout, ObstacleKind } from './types';

export interface BiomePalette {
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  keyLight: number;
  cloudTint: number;
  horizonColor: number;
  groundColor: number;
  bankColor: number;
  riverColor: number | null;
  particleColor: number;
  particleRate: number; // particles per second during active play (capped for mobile)
  particleSpeedY: number;
  particleDriftX: number;
}

export interface BiomeObstacleWeights {
  crane: number;
  drone: number;
  gantry: number;
  wire: number;
  bridge: number;
  billboard: number;
  portal: number;
}

export interface BiomeConfig {
  id: BiomeId;
  displayName: string;
  calloutTone: FloatingCallout['tone'];
  minDistance: number;
  maxDistance: number;
  transitionLength: number; // distance in meters over which old/new biomes blend smoothly
  trafficEnabled: boolean;
  palette: BiomePalette;
  obstacleWeights: BiomeObstacleWeights;
}

export const ALL_BIOME_IDS: readonly BiomeId[] = [
  'neon_city',
  'mountain_valley',
  'cactus_desert',
  'mountain_peaks',
] as const;

export const INITIAL_BIOME_ORDER: readonly BiomeId[] = [
  'neon_city',
  'mountain_valley',
  'cactus_desert',
  'mountain_peaks',
] as const;

export const BIOME_CONFIGS: Record<BiomeId, BiomeConfig> = {
  neon_city: {
    id: 'neon_city',
    displayName: 'Neon City',
    calloutTone: 'cyan',
    minDistance: 1500,
    maxDistance: 2500,
    transitionLength: 256,
    trafficEnabled: true,
    palette: {
      skyTop: 0x2f74c9,
      skyMid: 0x74b2e8,
      skyHorizon: 0xf6d8b4,
      fogColor: 0xd7d8dc,
      fogDensity: 0.0044,
      hemiSky: 0xaad2ff,
      hemiGround: 0x70635a,
      keyLight: 0xffd29b,
      cloudTint: 0xfff5eb,
      horizonColor: 0x8ea4bd,
      groundColor: 0x333b47,
      bankColor: 0x5c6673,
      riverColor: null,
      particleColor: 0xbae6fd,
      particleRate: 0,
      particleSpeedY: 0,
      particleDriftX: 0,
    },
    obstacleWeights: {
      crane: 1.0,
      drone: 0.9,
      gantry: 1.0,
      wire: 0.85,
      bridge: 0.9,
      billboard: 1.0,
      portal: 0.75,
    },
  },
  mountain_valley: {
    id: 'mountain_valley',
    displayName: 'Mountain Valley',
    calloutTone: 'emerald',
    minDistance: 2000,
    maxDistance: 3000,
    transitionLength: 256,
    trafficEnabled: false,
    palette: {
      skyTop: 0x2b7cb3,
      skyMid: 0x7ec2d8,
      skyHorizon: 0xdcefd8,
      fogColor: 0xc2d9d4,
      fogDensity: 0.0038,
      hemiSky: 0xb7e4f9,
      hemiGround: 0x456144,
      keyLight: 0xffe8bd,
      cloudTint: 0xf4fbf7,
      horizonColor: 0x49725e,
      groundColor: 0x4d7344,
      bankColor: 0x627358,
      riverColor: 0x2e8fa8,
      particleColor: 0xdcfce7,
      particleRate: 4,
      particleSpeedY: -0.9,
      particleDriftX: 2.2,
    },
    obstacleWeights: {
      crane: 1.15,    // timber cliff beams
      drone: 0,       // drones in Neon City only
      gantry: 1.1,    // trail arch gantries
      wire: 0.75,     // valley zip-line cables
      bridge: 1.25,   // wooden trestle bridges
      billboard: 1.2, // rock and pine outcrops
      portal: 0.7,    // mossy cliff portals
    },
  },
  cactus_desert: {
    id: 'cactus_desert',
    displayName: 'Cactus Desert',
    calloutTone: 'gold',
    minDistance: 1500,
    maxDistance: 2800,
    transitionLength: 256,
    trafficEnabled: false,
    palette: {
      skyTop: 0x2b6cb0,
      skyMid: 0x9ec0d6,
      skyHorizon: 0xf6c28b,
      fogColor: 0xe8c49e,
      fogDensity: 0.0041,
      hemiSky: 0xfde6be,
      hemiGround: 0x9f643e,
      keyLight: 0xffc67d,
      cloudTint: 0xfff0db,
      horizonColor: 0xb36d45,
      groundColor: 0xd6a46f,
      bankColor: 0xb87043,
      riverColor: 0x9e7a52, // dry cracked riverbed
      particleColor: 0xf6d5a4,
      particleRate: 6,
      particleSpeedY: -0.4,
      particleDriftX: 5.0,
    },
    obstacleWeights: {
      crane: 1.1,      // overhanging sandstone ledges
      drone: 0,        // drones in Neon City only
      gantry: 0,       // disabled per biome obstacle selection
      wire: 0,         // disabled per biome obstacle selection
      bridge: 0.9,     // natural rock arch bridges
      billboard: 1.45, // giant cactus and pillar outcrops
      portal: 0.95,    // red-rock mesa portals
    },
  },
  mountain_peaks: {
    id: 'mountain_peaks',
    displayName: 'Tall Mountain Peaks',
    calloutTone: 'cyan',
    minDistance: 2000,
    maxDistance: 3000,
    transitionLength: 256,
    trafficEnabled: false,
    palette: {
      skyTop: 0x1e4d82,
      skyMid: 0x6ba2cf,
      skyHorizon: 0xdbe9f6,
      fogColor: 0xcad8e8,
      fogDensity: 0.0045,
      hemiSky: 0xd3e8ff,
      hemiGround: 0x5c6d80,
      keyLight: 0xeef5ff,
      cloudTint: 0xf2f7fc,
      horizonColor: 0x6b849e,
      groundColor: 0xd5dfe8,
      bankColor: 0x5d6e7f,
      riverColor: 0x6494b5, // glacial melt stream
      particleColor: 0xf8fafc,
      particleRate: 12,
      particleSpeedY: -4.8,
      particleDriftX: 2.8,
    },
    obstacleWeights: {
      crane: 0,       // disabled per biome obstacle selection
      drone: 0,       // drones in Neon City only
      gantry: 0.95,   // snow-shed arch gantries
      wire: 1.05,     // gondola haul cables
      bridge: 1.15,   // high alpine skybridges
      billboard: 1.2, // jagged rock spurs
      portal: 1.15,   // mountain pass portals
    },
  },
};

export interface BiomeSegment {
  index: number;
  biome: BiomeId;
  nextBiome: BiomeId;
  startDistance: number;
  endDistance: number;
  transitionStart: number;
}

export interface BiomeStateAtDistance {
  segmentIndex: number;
  currentBiome: BiomeId;
  nextBiome: BiomeId;
  dominantBiome: BiomeId;
  segmentStart: number;
  segmentEnd: number;
  transitionBlend: number; // 0 = fully currentBiome, 1 = fully nextBiome
  biomeWeights: Record<BiomeId, number>;
}

/**
 * Small deterministic PRNG owned by BiomeManager so world schedules are
 * reproducible from a single numeric seed independently of chunk entity RNG.
 */
class BiomePrng {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 1;
  }
  next(): number {
    this.s = (1664525 * this.s + 1013904223) >>> 0;
    return this.s / 4294967296;
  }
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }
}

export function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Deterministic, endless procedural biome scheduler.
 * - Always begins in `neon_city`.
 * - Picks each segment length randomly inside `[minDistance, maxDistance]` (world meters).
 * - Uses a shuffled bag so every biome appears regularly without immediately repeating.
 * - Works identically whether queried forwards or arbitrarily far ahead.
 */
export class BiomeManager {
  private readonly configs: Record<BiomeId, BiomeConfig>;
  private readonly rng: BiomePrng;
  private readonly seed: number;
  private readonly lockedBiome: BiomeId | null;
  private segments: BiomeSegment[] = [];
  private upcomingBag: BiomeId[] = [];
  private firstCycleRemaining: BiomeId[] = [];

  constructor(
    seed = 20260401,
    configs: Record<BiomeId, BiomeConfig> = BIOME_CONFIGS,
    lockedBiome: BiomeId | null = null,
  ) {
    this.seed = seed;
    this.configs = configs;
    this.lockedBiome = lockedBiome;
    this.rng = new BiomePrng(seed);
    // Guarantee the player always starts in Neon City, and the initial grand tour
    // introduces all 4 distinct environments before shuffling endlessly.
    this.firstCycleRemaining = INITIAL_BIOME_ORDER.slice(1);
    this.ensureSegmentForDistance(0);
  }

  public getLockedBiome(): BiomeId | null {
    return this.lockedBiome;
  }

  public getSeed(): number {
    return this.seed;
  }

  public getConfig(id: BiomeId): BiomeConfig {
    return this.configs[id];
  }

  private drawNextBiome(prevBiome: BiomeId): BiomeId {
    if (this.firstCycleRemaining.length > 0) {
      const next = this.firstCycleRemaining.shift()!;
      if (next !== prevBiome) return next;
    }
    if (this.upcomingBag.length === 0) {
      this.upcomingBag = [...ALL_BIOME_IDS];
      // Fisher-Yates shuffle
      for (let i = this.upcomingBag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng.next() * (i + 1));
        const tmp = this.upcomingBag[i];
        this.upcomingBag[i] = this.upcomingBag[j];
        this.upcomingBag[j] = tmp;
      }
      // Guarantee no immediate repeat across bag boundary
      if (this.upcomingBag[0] === prevBiome && this.upcomingBag.length > 1) {
        const swapIdx = 1 + Math.floor(this.rng.next() * (this.upcomingBag.length - 1));
        const tmp = this.upcomingBag[0];
        this.upcomingBag[0] = this.upcomingBag[swapIdx];
        this.upcomingBag[swapIdx] = tmp;
      }
    }
    const candidate = this.upcomingBag.shift()!;
    if (candidate === prevBiome && this.upcomingBag.length > 0) {
      const alt = this.upcomingBag.shift()!;
      this.upcomingBag.push(candidate);
      return alt;
    }
    return candidate;
  }

  private appendNextSegment(): void {
    if (this.segments.length === 0) {
      const biome: BiomeId = 'neon_city';
      const cfg = this.configs[biome];
      const duration = Math.round(this.rng.range(cfg.minDistance, cfg.maxDistance));
      const nextBiome = this.drawNextBiome(biome);
      const transitionLen = Math.min(cfg.transitionLength, duration * 0.45);
      this.segments.push({
        index: 0,
        biome,
        nextBiome,
        startDistance: 0,
        endDistance: duration,
        transitionStart: duration - transitionLen,
      });
      return;
    }

    const prev = this.segments[this.segments.length - 1];
    const biome = prev.nextBiome;
    const cfg = this.configs[biome];
    const duration = Math.round(this.rng.range(cfg.minDistance, cfg.maxDistance));
    const nextBiome = this.drawNextBiome(biome);
    const startDistance = prev.endDistance;
    const endDistance = startDistance + duration;
    const transitionLen = Math.min(cfg.transitionLength, duration * 0.45);
    this.segments.push({
      index: prev.index + 1,
      biome,
      nextBiome,
      startDistance,
      endDistance,
      transitionStart: endDistance - transitionLen,
    });
  }

  public ensureSegmentForDistance(distanceMeters: number): BiomeSegment {
    const d = Math.max(0, distanceMeters);
    while (
      this.segments.length === 0 ||
      this.segments[this.segments.length - 1].endDistance <= d
    ) {
      this.appendNextSegment();
    }
    // Linear scan is tiny (~1 segment per ~2,000m); binary search handles extreme distances cleanly.
    let lo = 0;
    let hi = this.segments.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const seg = this.segments[mid];
      if (d < seg.startDistance) hi = mid - 1;
      else if (d >= seg.endDistance) lo = mid + 1;
      else return seg;
    }
    return this.segments[this.segments.length - 1];
  }

  public getSegmentsSnapshot(): readonly BiomeSegment[] {
    return this.segments;
  }

  public getStateAtDistance(distanceMeters: number): BiomeStateAtDistance {
    if (this.lockedBiome) {
      const biomeWeights: Record<BiomeId, number> = {
        neon_city: 0,
        mountain_valley: 0,
        cactus_desert: 0,
        mountain_peaks: 0,
      };
      biomeWeights[this.lockedBiome] = 1;
      return {
        segmentIndex: 0,
        currentBiome: this.lockedBiome,
        nextBiome: this.lockedBiome,
        dominantBiome: this.lockedBiome,
        segmentStart: 0,
        segmentEnd: Number.MAX_SAFE_INTEGER,
        transitionBlend: 0,
        biomeWeights,
      };
    }

    const d = Math.max(0, distanceMeters);
    const seg = this.ensureSegmentForDistance(d);
    const span = Math.max(1, seg.endDistance - seg.transitionStart);
    const rawT = d <= seg.transitionStart ? 0 : (d - seg.transitionStart) / span;
    const blend = smoothstep01(rawT);

    const biomeWeights: Record<BiomeId, number> = {
      neon_city: 0,
      mountain_valley: 0,
      cactus_desert: 0,
      mountain_peaks: 0,
    };
    biomeWeights[seg.biome] += 1 - blend;
    biomeWeights[seg.nextBiome] += blend;

    return {
      segmentIndex: seg.index,
      currentBiome: seg.biome,
      nextBiome: seg.nextBiome,
      dominantBiome: blend >= 0.5 ? seg.nextBiome : seg.biome,
      segmentStart: seg.startDistance,
      segmentEnd: seg.endDistance,
      transitionBlend: blend,
      biomeWeights,
    };
  }
}

export function lerpColorHex(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const rr = Math.round(ar + (br - ar) * c);
  const rg = Math.round(ag + (bg - ag) * c);
  const rb = Math.round(ab + (bb - ab) * c);
  return (rr << 16) | (rg << 8) | rb;
}

export interface BlendedBiomePalette {
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  keyLight: number;
  cloudTint: number;
  horizonColor: number;
  groundColor: number;
  bankColor: number;
  cityPresence: number; // 1 = full Neon City, 0 = natural biome
  particleColor: number;
  particleRate: number;
  particleSpeedY: number;
  particleDriftX: number;
}

/**
 * Pure helper computing a smoothly interpolated atmosphere palette between two
 * biomes. Zero Three.js dependency for easy unit testing.
 */
export function blendBiomePalettes(
  fromId: BiomeId,
  toId: BiomeId,
  t: number,
  configs: Record<BiomeId, BiomeConfig> = BIOME_CONFIGS,
): BlendedBiomePalette {
  const a = configs[fromId].palette;
  const b = configs[toId].palette;
  const w = Math.max(0, Math.min(1, t));
  const cityA = fromId === 'neon_city' ? 1 : 0;
  const cityB = toId === 'neon_city' ? 1 : 0;
  return {
    skyTop: lerpColorHex(a.skyTop, b.skyTop, w),
    skyMid: lerpColorHex(a.skyMid, b.skyMid, w),
    skyHorizon: lerpColorHex(a.skyHorizon, b.skyHorizon, w),
    fogColor: lerpColorHex(a.fogColor, b.fogColor, w),
    fogDensity: a.fogDensity + (b.fogDensity - a.fogDensity) * w,
    hemiSky: lerpColorHex(a.hemiSky, b.hemiSky, w),
    hemiGround: lerpColorHex(a.hemiGround, b.hemiGround, w),
    keyLight: lerpColorHex(a.keyLight, b.keyLight, w),
    cloudTint: lerpColorHex(a.cloudTint, b.cloudTint, w),
    horizonColor: lerpColorHex(a.horizonColor, b.horizonColor, w),
    groundColor: lerpColorHex(a.groundColor, b.groundColor, w),
    bankColor: lerpColorHex(a.bankColor, b.bankColor, w),
    cityPresence: cityA + (cityB - cityA) * w,
    particleColor: w >= 0.5 ? b.particleColor : a.particleColor,
    particleRate: a.particleRate + (b.particleRate - a.particleRate) * w,
    particleSpeedY: a.particleSpeedY + (b.particleSpeedY - a.particleSpeedY) * w,
    particleDriftX: a.particleDriftX + (b.particleDriftX - a.particleDriftX) * w,
  };
}

/**
 * Picks an obstacle kind using weighted probabilities while excluding the
 * immediately preceding kind for varied, non-repetitive obstacle patterns.
 */
export function pickWeightedObstacleKind(
  pool: readonly ObstacleKind[],
  biome: BiomeId,
  lastKind: ObstacleKind | null,
  rand01: number,
  configs: Record<BiomeId, BiomeConfig> = BIOME_CONFIGS,
): ObstacleKind {
  const weights = configs[biome].obstacleWeights;
  const enabled = pool.filter((k) => (weights[k] ?? 0) > 0);
  const eligible = enabled.length > 0 ? enabled : pool;
  const filtered = eligible.filter((k) => k !== lastKind);
  const candidates = filtered.length > 0 ? filtered : eligible;
  let total = 0;
  for (let i = 0; i < candidates.length; i++) {
    total += Math.max(0, weights[candidates[i]] ?? 0);
  }
  if (total <= 0) return candidates[0];
  let target = Math.max(0, Math.min(0.999999, rand01)) * total;
  for (let i = 0; i < candidates.length; i++) {
    target -= Math.max(0, weights[candidates[i]] ?? 0);
    if (target <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}
