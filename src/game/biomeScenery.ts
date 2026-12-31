import * as THREE from 'three';
import {
  BiomeProceduralTextures,
  createBiomeProceduralTextures,
} from './biomeTextures';
import { BiomeId, WORLD } from './types';

function markShared<T extends THREE.BufferGeometry | THREE.Material>(obj: T): T {
  obj.userData.sharedResource = true;
  return obj;
}

/**
 * Pure C¹-continuous world-space river centerline X(z).
 * Guarantees zero seams, jumps, or rectangular steps across chunk boundaries.
 */
export function riverCenterX(worldZ: number): number {
  return (
    Math.sin(worldZ * 0.0115) * 5.0 +
    Math.sin(worldZ * 0.025 + 1.35) * 1.9
  );
}

/**
 * Pure continuous world-space river half-width W/2(z).
 */
export function riverHalfWidth(worldZ: number): number {
  return 4.7 + Math.sin(worldZ * 0.017 + 0.7) * 0.85;
}

/**
 * Builds a subdivided continuous ribbon mesh along Z from `zStart` (near) to
 * `zEnd` (far) following `riverCenterX(z)` and `riverHalfWidth(z)` with
 * seamless world-space UVs so scrolling water textures flow infinitely.
 */
function buildRiverRibbonGeometry(
  zStart: number,
  zEnd: number,
  segments: number,
  extraWidth: number,
  centerY: number,
  edgeY: number,
  uvLengthMeters: number,
): THREE.BufferGeometry {
  const cols = 3; // left bank -> center -> right bank (allows subtle bank camber)
  const vertexCount = (segments + 1) * cols;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = zStart + (zEnd - zStart) * t;
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z) + extraWidth;
    const vCoord = z / uvLengthMeters;

    // Left edge, centerline, right edge
    const xs = [cx - hw, cx, cx + hw];
    const ys = [edgeY, centerY, edgeY];
    const us = [0, 0.5, 1];

    for (let c = 0; c < cols; c++) {
      const idx = i * cols + c;
      positions[idx * 3] = xs[c];
      positions[idx * 3 + 1] = ys[c];
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = us[c];
      uvs[idx * 2 + 1] = vCoord;
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = i * cols + c;
      const b = a + 1;
      const d = (i + 1) * cols + c;
      const e = d + 1;
      // Upward-facing winding (+Y normal) as z goes from zStart to zEnd (< zStart)
      indices.push(a, b, d);
      indices.push(b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export type PooledPropKind =
  | 'pine'
  | 'spruce_snow'
  | 'cactus'
  | 'boulder_valley'
  | 'boulder_desert'
  | 'boulder_alpine'
  | 'mesa_pillar'
  | 'alpine_spire'
  | 'cliff_block_valley'
  | 'cliff_block_desert'
  | 'cliff_block_alpine'
  | 'river_pebble'
  | 'river_reed';

/**
 * Shared immutable geometries, procedural PBR textures, and materials for all
 * biome scenery, terrain, anchors, obstacles, and distant horizon ranges.
 * Owned exclusively by GameEngine and disposed once during final teardown.
 */
export class BiomeSceneAssets {
  public readonly textures: BiomeProceduralTextures | null;

  // Shared low-poly geometries (fast on Android & SwiftShader)
  public readonly unitBox = markShared(new THREE.BoxGeometry(1, 1, 1));
  public readonly unitCyl5 = markShared(new THREE.CylinderGeometry(0.85, 1, 1, 5));
  public readonly unitCyl6 = markShared(new THREE.CylinderGeometry(0.92, 1, 1, 6));
  public readonly unitCyl8 = markShared(new THREE.CylinderGeometry(0.9, 1, 1, 8));
  public readonly unitCyl12 = markShared(new THREE.CylinderGeometry(1, 1, 1, 12));
  public readonly unitCone5 = markShared(new THREE.ConeGeometry(1, 1, 5));
  public readonly unitCone6 = markShared(new THREE.ConeGeometry(1, 1, 6));
  public readonly unitCone7 = markShared(new THREE.ConeGeometry(1, 1, 7));
  public readonly unitDodeca = markShared(new THREE.DodecahedronGeometry(1, 0));
  public readonly unitIco = markShared(new THREE.IcosahedronGeometry(1, 0));
  public readonly unitGroundGeo = markShared(
    new THREE.PlaneGeometry(WORLD.CANYON_HALF_WIDTH * 2 + 96, WORLD.CHUNK_LENGTH),
  );
  public readonly unitRiverGeo = markShared(
    new THREE.PlaneGeometry(10.5, WORLD.CHUNK_LENGTH + 0.5),
  );
  public readonly unitBankGeo = markShared(
    new THREE.BoxGeometry(36, 1, WORLD.CHUNK_LENGTH),
  );
  public readonly anchorCollarGeo = markShared(new THREE.TorusGeometry(0.88, 0.14, 8, 16));
  public readonly anchorRingGeo = markShared(new THREE.TorusGeometry(1.35, 0.1, 6, 20));
  public readonly unitOcta1 = markShared(new THREE.OctahedronGeometry(1, 1));

  // Handcrafted Valley / Shared Materials (inspired by wood, stone, sage & copper sheet)
  public readonly barkMat: THREE.MeshStandardMaterial;
  public readonly timberMat: THREE.MeshStandardMaterial;
  public readonly timberDarkMat: THREE.MeshStandardMaterial;
  public readonly sageTrimMat: THREE.MeshStandardMaterial;
  public readonly stoneMasonryMat: THREE.MeshStandardMaterial;
  public readonly ironBracketMat: THREE.MeshStandardMaterial;
  public readonly copperRailMat: THREE.MeshStandardMaterial;
  public readonly brassBoltMat: THREE.MeshStandardMaterial;
  public readonly hazardFrameMat: THREE.MeshStandardMaterial;
  public readonly buoyRedMat: THREE.MeshStandardMaterial;
  public readonly buoyAmberMat: THREE.MeshStandardMaterial;
  public readonly buoyCyanMat: THREE.MeshStandardMaterial;
  public readonly grassTurfMat: THREE.MeshStandardMaterial;
  public readonly pineDarkMat: THREE.MeshStandardMaterial;
  public readonly pineLightMat: THREE.MeshStandardMaterial;
  public readonly reedMat: THREE.MeshStandardMaterial;
  public readonly valleyGrassMat: THREE.MeshStandardMaterial;
  public readonly valleyCliffMat: THREE.MeshStandardMaterial;
  public readonly riverWaterMat: THREE.MeshStandardMaterial;
  public readonly riverBankMat: THREE.MeshStandardMaterial;

  // Desert
  public readonly sandGroundMat: THREE.MeshStandardMaterial;
  public readonly dryBedMat: THREE.MeshStandardMaterial;
  public readonly desertBankMat: THREE.MeshStandardMaterial;
  public readonly sandstoneRedMat: THREE.MeshStandardMaterial;
  public readonly sandstoneOrangeMat: THREE.MeshStandardMaterial;
  public readonly sandstoneBandMat: THREE.MeshStandardMaterial;
  public readonly cactusGreenMat: THREE.MeshStandardMaterial;
  public readonly cactusFlowerMat: THREE.MeshStandardMaterial;

  // Alpine Peaks
  public readonly alpineFloorMat: THREE.MeshStandardMaterial;
  public readonly alpineStreamMat: THREE.MeshStandardMaterial;
  public readonly alpineBankMat: THREE.MeshStandardMaterial;
  public readonly graniteMat: THREE.MeshStandardMaterial;
  public readonly graniteDarkMat: THREE.MeshStandardMaterial;
  public readonly alpineSlateTrimMat: THREE.MeshStandardMaterial;
  public readonly snowMat: THREE.MeshStandardMaterial;
  public readonly spruceMat: THREE.MeshStandardMaterial;

  // Anchors & safety beacons shared across natural biomes
  public readonly steelCableMat: THREE.MeshStandardMaterial;
  public readonly beaconMat: THREE.MeshStandardMaterial;
  public readonly anchorRingMat: THREE.MeshBasicMaterial;
  public readonly orangeMarkerMat: THREE.MeshBasicMaterial;
  public readonly cyanMarkerMat: THREE.MeshBasicMaterial;
  public readonly redMarkerMat: THREE.MeshBasicMaterial;

  // Distant parallax horizon silhouette materials (cross-faded smoothly!)
  public readonly horizonMats: Record<Exclude<BiomeId, 'neon_city'>, THREE.MeshStandardMaterial>;
  public readonly horizonSnowMat: THREE.MeshStandardMaterial;

  private readonly ownedTextures: THREE.CanvasTexture[] = [];
  private disposed = false;

  constructor(maxAniso = 4) {
    this.textures = createBiomeProceduralTextures(maxAniso);
    const t = this.textures;

    const cloneScaled = (
      src: THREE.CanvasTexture | undefined,
      rx: number,
      ry: number,
    ): THREE.CanvasTexture | undefined => {
      if (!src) return undefined;
      const c = src.clone();
      c.repeat.set(rx, ry);
      c.wrapS = THREE.RepeatWrapping;
      c.wrapT = THREE.RepeatWrapping;
      c.colorSpace = THREE.SRGBColorSpace;
      c.anisotropy = src.anisotropy;
      c.needsUpdate = true;
      this.ownedTextures.push(c);
      return c;
    };

    const valleyFloorTex = cloneScaled(t?.grassTurf, 10, 6);
    const sandFloorTex = cloneScaled(t?.sandFloor, 10, 6);
    const alpineFloorTex = cloneScaled(t?.snowSurface, 10, 6);
    const stoneWallTex = cloneScaled(t?.stoneMasonry, 2, 1);
    const valleyCliffTex = cloneScaled(t?.valleyRock, 2, 2);
    const alpineCliffTex = cloneScaled(t?.alpineRock, 2, 2);
    const sandstoneCliffTex = cloneScaled(t?.sandstone, 1.5, 2);

    // Note: when a texture map is bound, color stays 0xffffff so textures never darken.
    this.barkMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x5c3d28,
        map: t?.woodDark,
        roughness: 0.9,
        metalness: 0.0,
      }),
    );
    this.timberMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x9a6b43,
        map: t?.woodPlank,
        roughness: 0.78,
        metalness: 0.04,
      }),
    );
    this.timberDarkMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x6c482d,
        map: t?.woodDark,
        roughness: 0.84,
        metalness: 0.05,
      }),
    );
    this.sageTrimMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x3e7a60,
        map: t?.sageTrim,
        roughness: 0.68,
        metalness: 0.08,
      }),
    );
    this.stoneMasonryMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x808780,
        map: stoneWallTex,
        roughness: 0.88,
        metalness: 0.04,
      }),
    );
    this.ironBracketMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x38424d, roughness: 0.42, metalness: 0.78 }),
    );
    this.copperRailMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0xd97530, roughness: 0.36, metalness: 0.42 }),
    );
    this.brassBoltMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0xc29848, roughness: 0.34, metalness: 0.76 }),
    );
    this.hazardFrameMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.2 }),
    );
    this.buoyRedMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xd94136,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.16,
        roughness: 0.32,
        metalness: 0.24,
      }),
    );
    this.buoyAmberMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xeeb03b,
        emissive: 0x92400e,
        emissiveIntensity: 0.14,
        roughness: 0.3,
        metalness: 0.26,
      }),
    );
    this.buoyCyanMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0369a1,
        emissiveIntensity: 0.22,
        roughness: 0.28,
        metalness: 0.26,
      }),
    );
    this.grassTurfMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x4d7c41,
        map: t?.grassTurf,
        roughness: 0.92,
        metalness: 0.0,
      }),
    );
    this.pineDarkMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x225236, roughness: 0.86, metalness: 0.0 }),
    );
    this.pineLightMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x367346, roughness: 0.82, metalness: 0.0 }),
    );
    this.reedMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x628044, roughness: 0.88, metalness: 0.0 }),
    );
    this.valleyGrassMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x4d7344,
        map: valleyFloorTex,
        roughness: 0.95,
        metalness: 0.0,
      }),
    );
    this.valleyCliffMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x667069,
        ...(valleyCliffTex ? { map: valleyCliffTex } : {}),
        roughness: 0.9,
        metalness: 0.04,
      }),
    );
    this.riverWaterMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x2c8ba6,
        map: t?.riverWater,
        roughness: 0.14,
        metalness: 0.28,
        emissive: 0x0f4961,
        emissiveIntensity: 0.16,
      }),
    );
    this.riverBankMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0x8b7e66,
        roughness: 0.94,
        metalness: 0.0,
      }),
    );

    // Desert
    this.sandGroundMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0xd6a46f,
        map: sandFloorTex,
        roughness: 0.96,
        metalness: 0.0,
      }),
    );
    this.dryBedMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0xa67c52,
        map: t?.dryRiverbed,
        roughness: 0.95,
        metalness: 0.0,
      }),
    );
    this.desertBankMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xb88456,
        roughness: 0.95,
        metalness: 0.0,
      }),
    );
    this.sandstoneRedMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0xb85f3a,
        map: sandstoneCliffTex,
        roughness: 0.88,
        metalness: 0.02,
      }),
    );
    this.sandstoneOrangeMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xd4824c,
        roughness: 0.85,
        metalness: 0.02,
      }),
    );
    this.sandstoneBandMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0x8c442b,
        roughness: 0.9,
        metalness: 0.02,
      }),
    );
    this.cactusGreenMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x3b7a4c, roughness: 0.78, metalness: 0.0 }),
    );
    this.cactusFlowerMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.55, metalness: 0.0 }),
    );

    // Alpine Peaks
    this.alpineFloorMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0xc4d0dc,
        map: alpineFloorTex,
        roughness: 0.8,
        metalness: 0.02,
      }),
    );
    this.alpineStreamMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x5c96b8,
        map: t?.alpineStream,
        roughness: 0.16,
        metalness: 0.34,
        emissive: 0x204d6e,
        emissiveIntensity: 0.14,
      }),
    );
    this.alpineBankMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0x9ab0c4,
        roughness: 0.88,
        metalness: 0.04,
      }),
    );
    this.graniteMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0x526170,
        ...(alpineCliffTex ? { map: alpineCliffTex } : {}),
        roughness: 0.88,
        metalness: 0.06,
      }),
    );
    this.graniteDarkMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x3f4c5a, roughness: 0.88, metalness: 0.08 }),
    );
    this.alpineSlateTrimMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x2f5f87, roughness: 0.62, metalness: 0.18 }),
    );
    this.snowMat = markShared(
      new THREE.MeshStandardMaterial({
        color: t ? 0xffffff : 0xeef5fc,
        map: t?.snowSurface,
        roughness: 0.52,
        metalness: 0.02,
      }),
    );
    this.spruceMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x1d453c, roughness: 0.88, metalness: 0.0 }),
    );

    // Anchors & safety beacons shared across natural biomes
    this.steelCableMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.74 }),
    );
    this.beaconMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.82,
        roughness: 0.22,
        metalness: 0.45,
      }),
    );
    this.anchorRingMat = markShared(
      new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.58 }),
    );
    this.orangeMarkerMat = markShared(
      new THREE.MeshBasicMaterial({ color: 0xfb923c }),
    );
    this.cyanMarkerMat = markShared(
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    this.redMarkerMat = markShared(
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );

    // Distant parallax horizon silhouette materials (cross-faded smoothly!)
    this.horizonMats = {
      mountain_valley: markShared(
        new THREE.MeshStandardMaterial({
          color: 0x446d58,
          roughness: 0.92,
          metalness: 0.0,
          transparent: true,
          opacity: 0,
        }),
      ),
      cactus_desert: markShared(
        new THREE.MeshStandardMaterial({
          color: 0xb0663d,
          roughness: 0.92,
          metalness: 0.0,
          transparent: true,
          opacity: 0,
        }),
      ),
      mountain_peaks: markShared(
        new THREE.MeshStandardMaterial({
          color: 0x627c96,
          roughness: 0.84,
          metalness: 0.04,
          transparent: true,
          opacity: 0,
        }),
      ),
    };

    this.horizonSnowMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xe6eff7,
        roughness: 0.65,
        metalness: 0.0,
        transparent: true,
        opacity: 0,
      }),
    );
  }

  /** Gently scrolls river & glacial stream textures for continuous living flow. */
  public updateWaterFlow(dt: number): void {
    if (!this.textures || dt <= 0) return;
    this.textures.riverWater.offset.y =
      (this.textures.riverWater.offset.y - dt * 0.24) % 1;
    this.textures.alpineStream.offset.y =
      (this.textures.alpineStream.offset.y - dt * 0.34) % 1;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.textures?.dispose();
    this.ownedTextures.forEach((tex) => tex.dispose());
    this.ownedTextures.length = 0;

    [
      this.unitBox,
      this.unitCyl5,
      this.unitCyl6,
      this.unitCyl8,
      this.unitCyl12,
      this.unitCone5,
      this.unitCone6,
      this.unitCone7,
      this.unitDodeca,
      this.unitIco,
      this.unitGroundGeo,
      this.unitRiverGeo,
      this.unitBankGeo,
      this.anchorCollarGeo,
      this.anchorRingGeo,
      this.unitOcta1,
    ].forEach((g) => g.dispose());

    [
      this.barkMat,
      this.timberMat,
      this.timberDarkMat,
      this.sageTrimMat,
      this.stoneMasonryMat,
      this.ironBracketMat,
      this.copperRailMat,
      this.brassBoltMat,
      this.hazardFrameMat,
      this.buoyRedMat,
      this.buoyAmberMat,
      this.buoyCyanMat,
      this.grassTurfMat,
      this.pineDarkMat,
      this.pineLightMat,
      this.reedMat,
      this.valleyGrassMat,
      this.valleyCliffMat,
      this.riverWaterMat,
      this.riverBankMat,
      this.sandGroundMat,
      this.dryBedMat,
      this.desertBankMat,
      this.sandstoneRedMat,
      this.sandstoneOrangeMat,
      this.sandstoneBandMat,
      this.cactusGreenMat,
      this.cactusFlowerMat,
      this.alpineFloorMat,
      this.alpineStreamMat,
      this.alpineBankMat,
      this.graniteMat,
      this.graniteDarkMat,
      this.alpineSlateTrimMat,
      this.snowMat,
      this.spruceMat,
      this.steelCableMat,
      this.beaconMat,
      this.anchorRingMat,
      this.orangeMarkerMat,
      this.cyanMarkerMat,
      this.redMarkerMat,
      this.horizonMats.mountain_valley,
      this.horizonMats.cactus_desert,
      this.horizonMats.mountain_peaks,
      this.horizonSnowMat,
    ].forEach((m) => m.dispose());
  }
}

function buildPooledProp(kind: PooledPropKind, a: BiomeSceneAssets): THREE.Group {
  const g = new THREE.Group();
  g.userData.poolKind = kind;

  switch (kind) {
    case 'pine': {
      // Lush 4-tier sculpted pine / cypress tree matching the reference silhouette
      const trunk = new THREE.Mesh(a.unitCyl6, a.barkMat);
      trunk.scale.set(0.46, 5.2, 0.46);
      trunk.position.y = 2.6;
      g.add(trunk);

      const tiers: [number, number, number, THREE.Material][] = [
        [3.2, 5.4, 5.2, a.pineDarkMat],
        [2.65, 5.0, 7.8, a.pineLightMat],
        [2.0, 4.4, 10.3, a.pineDarkMat],
        [1.3, 3.6, 12.6, a.pineLightMat],
      ];
      for (const [r, h, y, mat] of tiers) {
        const cone = new THREE.Mesh(a.unitCone7, mat);
        cone.scale.set(r, h, r);
        cone.position.y = y;
        g.add(cone);
      }
      break;
    }

    case 'spruce_snow': {
      const trunk = new THREE.Mesh(a.unitCyl6, a.barkMat);
      trunk.scale.set(0.42, 4.8, 0.42);
      trunk.position.y = 2.4;
      g.add(trunk);

      const tiers: [number, number, number, boolean][] = [
        [2.9, 5.0, 5.0, false],
        [2.3, 4.6, 7.6, false],
        [1.7, 3.9, 10.0, false],
        [1.25, 2.8, 12.0, true],
      ];
      for (const [r, h, y, isSnow] of tiers) {
        const cone = new THREE.Mesh(a.unitCone7, isSnow ? a.snowMat : a.spruceMat);
        cone.scale.set(r, h, r);
        cone.position.y = y;
        g.add(cone);
        if (!isSnow) {
          const rim = new THREE.Mesh(a.unitCone7, a.snowMat);
          rim.scale.set(r * 0.72, h * 0.28, r * 0.72);
          rim.position.y = y + h * 0.34;
          g.add(rim);
        }
      }
      break;
    }

    case 'cactus': {
      // Ribbed saguaro cactus with twin curved-silhouette arms & desert blossom
      const stem = new THREE.Mesh(a.unitCyl8, a.cactusGreenMat);
      stem.scale.set(0.75, 9.4, 0.75);
      stem.position.y = 4.7;
      g.add(stem);

      const top = new THREE.Mesh(a.unitIco, a.cactusGreenMat);
      top.scale.set(0.72, 0.68, 0.72);
      top.position.y = 9.35;
      g.add(top);

      // Left elbow + vertical arm
      const armLBase = new THREE.Mesh(a.unitCyl8, a.cactusGreenMat);
      armLBase.scale.set(0.45, 1.9, 0.45);
      armLBase.rotation.z = Math.PI / 2;
      armLBase.position.set(-1.15, 4.2, 0);
      g.add(armLBase);
      const armLUp = new THREE.Mesh(a.unitCyl8, a.cactusGreenMat);
      armLUp.scale.set(0.45, 3.6, 0.45);
      armLUp.position.set(-1.85, 5.9, 0);
      g.add(armLUp);
      const armLCap = new THREE.Mesh(a.unitIco, a.cactusGreenMat);
      armLCap.scale.setScalar(0.42);
      armLCap.position.set(-1.85, 7.65, 0);
      g.add(armLCap);

      // Right elbow + vertical arm
      const armRBase = new THREE.Mesh(a.unitCyl8, a.cactusGreenMat);
      armRBase.scale.set(0.42, 1.8, 0.42);
      armRBase.rotation.z = Math.PI / 2;
      armRBase.position.set(1.1, 5.4, 0);
      g.add(armRBase);
      const armRUp = new THREE.Mesh(a.unitCyl8, a.cactusGreenMat);
      armRUp.scale.set(0.42, 3.2, 0.42);
      armRUp.position.set(1.78, 6.95, 0);
      g.add(armRUp);
      const armRCap = new THREE.Mesh(a.unitIco, a.cactusGreenMat);
      armRCap.scale.setScalar(0.4);
      armRCap.position.set(1.78, 8.5, 0);
      g.add(armRCap);

      const blossom = new THREE.Mesh(a.unitIco, a.cactusFlowerMat);
      blossom.scale.setScalar(0.4);
      blossom.position.set(0.1, 10.0, 0);
      g.add(blossom);
      break;
    }

    case 'boulder_valley':
    case 'boulder_desert':
    case 'boulder_alpine': {
      const mat =
        kind === 'boulder_valley'
          ? a.valleyCliffMat
          : kind === 'boulder_desert'
          ? a.sandstoneOrangeMat
          : a.graniteMat;
      const accentMat =
        kind === 'boulder_valley'
          ? a.grassTurfMat
          : kind === 'boulder_desert'
          ? a.sandstoneBandMat
          : a.snowMat;

      const main = new THREE.Mesh(a.unitDodeca, mat);
      main.scale.set(3.2, 2.1, 2.7);
      main.position.y = 1.45;
      g.add(main);

      const sub = new THREE.Mesh(a.unitDodeca, mat);
      sub.scale.set(2.0, 1.35, 1.9);
      sub.position.set(1.6, 1.0, 0.8);
      g.add(sub);

      const cap = new THREE.Mesh(a.unitDodeca, accentMat);
      cap.scale.set(2.4, 0.72, 2.0);
      cap.position.set(-0.2, 2.6, 0.05);
      g.add(cap);

      const chip = new THREE.Mesh(a.unitIco, mat);
      chip.scale.set(1.3, 0.85, 1.2);
      chip.position.set(-1.7, 0.72, -0.7);
      g.add(chip);
      break;
    }

    case 'river_pebble': {
      const s1 = new THREE.Mesh(a.unitDodeca, a.valleyCliffMat);
      s1.scale.set(0.85, 0.36, 0.72);
      s1.position.set(0, 0.18, 0);
      g.add(s1);
      const s2 = new THREE.Mesh(a.unitIco, a.graniteDarkMat);
      s2.scale.set(0.48, 0.25, 0.42);
      s2.position.set(0.68, 0.12, 0.34);
      g.add(s2);
      const s3 = new THREE.Mesh(a.unitDodeca, a.valleyCliffMat);
      s3.scale.set(0.36, 0.2, 0.34);
      s3.position.set(-0.56, 0.1, -0.28);
      g.add(s3);
      break;
    }

    case 'river_reed': {
      for (const [rx, rz, h, tilt] of [
        [0, 0, 1.75, 0.08],
        [0.28, 0.18, 1.4, -0.14],
        [-0.25, -0.12, 1.55, 0.12],
        [0.12, -0.28, 1.25, -0.09],
      ] as [number, number, number, number][]) {
        const stalk = new THREE.Mesh(a.unitCyl5, a.reedMat);
        stalk.scale.set(0.08, h, 0.08);
        stalk.position.set(rx, h * 0.5, rz);
        stalk.rotation.z = tilt;
        g.add(stalk);
      }
      const cattail = new THREE.Mesh(a.unitCyl6, a.timberDarkMat);
      cattail.scale.set(0.11, 0.42, 0.11);
      cattail.position.set(-0.08, 1.55, 0);
      g.add(cattail);
      break;
    }

    case 'mesa_pillar': {
      // Stratified sculpted sandstone mesa with overhanging caprock & shoulder ledge
      const base = new THREE.Mesh(a.unitCyl6, a.sandstoneBandMat);
      base.scale.set(1.18, 0.28, 1.12);
      base.position.y = 0.14;
      g.add(base);

      const mid = new THREE.Mesh(a.unitCyl6, a.sandstoneRedMat);
      mid.scale.set(0.95, 0.44, 0.92);
      mid.position.y = 0.48;
      g.add(mid);

      const shoulder = new THREE.Mesh(a.unitDodeca, a.sandstoneRedMat);
      shoulder.scale.set(0.62, 0.28, 0.58);
      shoulder.position.set(0.55, 0.34, 0.28);
      g.add(shoulder);

      const upper = new THREE.Mesh(a.unitCyl6, a.sandstoneOrangeMat);
      upper.scale.set(0.88, 0.24, 0.85);
      upper.position.y = 0.82;
      g.add(upper);

      const cap = new THREE.Mesh(a.unitCyl6, a.sandstoneBandMat);
      cap.scale.set(1.02, 0.1, 0.96);
      cap.position.y = 0.97;
      g.add(cap);
      break;
    }

    case 'alpine_spire': {
      // Dramatic jagged granite peak with shoulder buttress & crisp snow ridge
      const base = new THREE.Mesh(a.unitCone5, a.graniteDarkMat);
      base.scale.set(1.18, 0.74, 1.14);
      base.position.y = 0.37;
      g.add(base);

      const ridge = new THREE.Mesh(a.unitCone5, a.graniteMat);
      ridge.scale.set(0.78, 0.9, 0.75);
      ridge.position.set(0.18, 0.45, 0.12);
      g.add(ridge);

      const spur = new THREE.Mesh(a.unitCone5, a.graniteDarkMat);
      spur.scale.set(0.56, 0.52, 0.56);
      spur.position.set(-0.46, 0.26, -0.22);
      spur.rotation.z = 0.14;
      g.add(spur);

      const snowCap = new THREE.Mesh(a.unitCone5, a.snowMat);
      snowCap.scale.set(0.64, 0.42, 0.62);
      snowCap.position.set(0.14, 0.83, 0.09);
      g.add(snowCap);
      break;
    }

    case 'cliff_block_valley':
    case 'cliff_block_desert':
    case 'cliff_block_alpine': {
      // Tapered stepped natural cliff mass with textured rock face & mossy/sand/snow cap
      const rockMat =
        kind === 'cliff_block_valley'
          ? a.valleyCliffMat
          : kind === 'cliff_block_desert'
          ? a.sandstoneRedMat
          : a.graniteMat;
      const shadeMat =
        kind === 'cliff_block_valley'
          ? a.valleyCliffMat
          : kind === 'cliff_block_desert'
          ? a.sandstoneBandMat
          : a.graniteDarkMat;
      const topMat =
        kind === 'cliff_block_valley'
          ? a.grassTurfMat
          : kind === 'cliff_block_desert'
          ? a.sandstoneOrangeMat
          : a.snowMat;

      // Sculpted lower base skirt
      const skirt = new THREE.Mesh(a.unitCyl6, shadeMat);
      skirt.scale.set(0.95, 0.34, 0.9);
      skirt.position.y = 0.17;
      g.add(skirt);

      // Tapered main rock torso (not a stark flat box!)
      const torso = new THREE.Mesh(a.unitCyl6, rockMat);
      torso.scale.set(0.78, 0.68, 0.74);
      torso.position.y = 0.58;
      g.add(torso);

      // Side rock buttress shoulder
      const shoulder = new THREE.Mesh(a.unitDodeca, rockMat);
      shoulder.scale.set(0.55, 0.38, 0.58);
      shoulder.position.set(0.32, 0.44, 0.18);
      g.add(shoulder);

      // Secondary rocky ridge
      const back = new THREE.Mesh(a.unitCyl5, shadeMat);
      back.scale.set(0.54, 0.56, 0.54);
      back.position.set(-0.34, 0.52, -0.22);
      g.add(back);

      // Lush turf / sandstone / snow overhang cap
      const cap = new THREE.Mesh(a.unitCyl6, topMat);
      cap.scale.set(0.76, 0.12, 0.72);
      cap.position.y = 0.94;
      g.add(cap);

      const capCrown = new THREE.Mesh(a.unitDodeca, topMat);
      capCrown.scale.set(0.56, 0.1, 0.52);
      capCrown.position.set(0.08, 1.0, 0.05);
      g.add(capCrown);
      break;
    }
  }

  return g;
}

/**
 * Pool for reusable composite biome scenery groups so evicted chunks return
 * props to free lists instead of allocating/GC'ing Three.js meshes continuously.
 * Shared geometries & materials inside pooled objects are owned by BiomeSceneAssets.
 */
export class WorldObjectPool {
  private buckets = new Map<PooledPropKind, THREE.Group[]>();
  private readonly assets: BiomeSceneAssets;
  private readonly maxPerKind: number;
  public totalCreated = 0;

  constructor(assets: BiomeSceneAssets, maxPerKind = 64) {
    this.assets = assets;
    this.maxPerKind = maxPerKind;
  }

  public acquire(kind: PooledPropKind): THREE.Group {
    const list = this.buckets.get(kind);
    if (list && list.length > 0) {
      const obj = list.pop()!;
      obj.visible = true;
      obj.rotation.set(0, 0, 0);
      obj.scale.set(1, 1, 1);
      return obj;
    }
    this.totalCreated += 1;
    return buildPooledProp(kind, this.assets);
  }

  public release(obj: THREE.Group): void {
    const kind = obj.userData.poolKind as PooledPropKind | undefined;
    if (!kind) return;
    obj.removeFromParent();
    obj.visible = false;
    let list = this.buckets.get(kind);
    if (!list) {
      list = [];
      this.buckets.set(kind, list);
    }
    if (list.length < this.maxPerKind) {
      list.push(obj);
    }
  }

  public getPooledCount(): number {
    let total = 0;
    this.buckets.forEach((list) => {
      total += list.length;
    });
    return total;
  }

  public dispose(): void {
    this.buckets.forEach((list) => {
      list.length = 0;
    });
    this.buckets.clear();
  }
}

/**
 * Builds biome-matched anchor mounts preserving the exact world anchor point
 * and grappling beacon readability while adapting structural supports to each biome.
 */
export function createBiomeAnchorMesh(
  biome: BiomeId,
  side: -1 | 0 | 1,
  anchorX: number,
  a: BiomeSceneAssets,
): THREE.Group {
  const g = new THREE.Group();
  const armMat =
    biome === 'mountain_valley'
      ? a.timberMat
      : biome === 'cactus_desert'
      ? a.sandstoneBandMat
      : a.ironBracketMat;
  const accentMat =
    biome === 'mountain_valley'
      ? a.copperRailMat
      : biome === 'cactus_desert'
      ? a.timberDarkMat
      : a.alpineSlateTrimMat;

  if (side !== 0) {
    const wallX = side * 23.0;
    const armLen = Math.max(6, Math.abs(wallX - anchorX));
    const armCenterLocal = (wallX - anchorX) * 0.5;
    const arm = new THREE.Mesh(a.unitBox, armMat);
    arm.scale.set(armLen, 0.62, 0.62);
    arm.position.set(armCenterLocal, 0.35, 0);
    g.add(arm);

    const strap = new THREE.Mesh(a.unitBox, accentMat);
    strap.scale.set(armLen * 0.96, 0.16, 0.68);
    strap.position.set(armCenterLocal, 0.62, 0);
    g.add(strap);

    const brace = new THREE.Mesh(a.unitBox, a.timberDarkMat);
    brace.scale.set(armLen * 0.68, 0.3, 0.34);
    brace.position.set(armCenterLocal + side * (armLen * 0.14), 1.48, 0);
    brace.rotation.z = side * 0.32;
    g.add(brace);

    // Iron clamp collar where grapple node hangs
    const clamp = new THREE.Mesh(a.unitBox, a.ironBracketMat);
    clamp.scale.set(0.85, 0.92, 0.78);
    clamp.position.set(0, 0.35, 0);
    g.add(clamp);
  } else {
    // Overhead cable-stayed timber/iron gorge span with tension wire & center bracket
    const span = new THREE.Mesh(a.unitBox, armMat);
    span.scale.set(50, 0.52, 0.54);
    span.position.set(-anchorX, 1.42, 0);
    g.add(span);

    // Suspension cables flanking the span
    const cable = new THREE.Mesh(a.unitCyl8, a.steelCableMat);
    cable.scale.set(0.11, 50, 0.11);
    cable.rotation.z = Math.PI / 2;
    cable.position.set(-anchorX, 1.9, 0);
    g.add(cable);

    // Riveted clamp straps along the crossbeam
    for (const sx of [-16, -8, 8, 16]) {
      const band = new THREE.Mesh(a.unitBox, a.ironBracketMat);
      band.scale.set(0.45, 0.72, 0.68);
      band.position.set(-anchorX + sx, 1.56, 0);
      g.add(band);
    }

    // Center hanger yoke
    const yoke = new THREE.Mesh(a.unitBox, a.ironBracketMat);
    yoke.scale.set(0.75, 0.85, 0.72);
    yoke.position.set(0, 1.38, 0);
    g.add(yoke);

    const stem = new THREE.Mesh(a.unitCyl8, a.steelCableMat);
    stem.scale.set(0.18, 1.45, 0.18);
    stem.position.set(0, 0.72, 0);
    g.add(stem);
  }

  const collar = new THREE.Mesh(a.anchorCollarGeo, a.ironBracketMat);
  collar.rotation.x = Math.PI / 2;
  g.add(collar);

  const node = new THREE.Mesh(a.unitOcta1, a.beaconMat);
  node.scale.setScalar(0.62);
  node.name = 'anchorCore';
  g.add(node);

  const ring = new THREE.Mesh(a.anchorRingGeo, a.anchorRingMat);
  ring.name = 'anchorRing';
  g.add(ring);

  return g;
}

/**
 * Populates a chunk's ground plane, flanking sculpted cliff walls, continuous
 * winding river/drybed/glacial stream with shoreline banks, pebbles, reeds,
 * trees, cactuses, boulders, and canyon formations.
 */
export function populateBiomeTerrainAndScenery(
  biome: BiomeId,
  zStart: number,
  chunkIndex: number,
  group: THREE.Group,
  pooledOut: THREE.Group[],
  pool: WorldObjectPool,
  a: BiomeSceneAssets,
  cityBlendWeight: number, // 0 = pure biome, 1 = pure city
): void {
  const zEnd = zStart - WORLD.CHUNK_LENGTH;
  const zMid = zStart - WORLD.CHUNK_LENGTH * 0.5;
  const seed = Math.abs(chunkIndex * 73856093 + 19349663) >>> 0;
  let s = seed || 1;
  const rand = () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Ground surface beneath canyon (offset -0.04 when mixing with city asphalt so zero Z-fighting)
  const floorMat =
    biome === 'mountain_valley'
      ? a.valleyGrassMat
      : biome === 'cactus_desert'
      ? a.sandGroundMat
      : a.alpineFloorMat;

  const ground = new THREE.Mesh(a.unitGroundGeo, floorMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, cityBlendWeight > 0.05 ? -0.04 : 0, zMid);
  ground.receiveShadow = true;
  ground.updateMatrix();
  ground.matrixAutoUpdate = false;
  group.add(ground);

  // Seamless continuous winding river / dry cracked riverbed / glacial stream
  // (16 subdivided longitudinal slices, C¹ continuous across every chunk boundary!)
  if (cityBlendWeight < 0.25) {
    const riverMat =
      biome === 'mountain_valley'
        ? a.riverWaterMat
        : biome === 'cactus_desert'
        ? a.dryBedMat
        : a.alpineStreamMat;
    const bankMat =
      biome === 'mountain_valley'
        ? a.riverBankMat
        : biome === 'cactus_desert'
        ? a.desertBankMat
        : a.alpineBankMat;

    // Gentle sloped gravel/pebble/frost shoreline bank ribbon beneath water edges
    const bankGeo = buildRiverRibbonGeometry(
      zStart,
      zEnd,
      16,
      1.65,
      0.01,
      0.035,
      28,
    );
    const bankMesh = new THREE.Mesh(bankGeo, bankMat);
    bankMesh.receiveShadow = true;
    bankMesh.updateMatrix();
    bankMesh.matrixAutoUpdate = false;
    group.add(bankMesh);

    // Continuous shimmering water / dry riverbed / glacial stream ribbon on top
    const waterGeo = buildRiverRibbonGeometry(
      zStart,
      zEnd,
      16,
      0,
      0.075,
      0.055,
      26,
    );
    const waterMesh = new THREE.Mesh(waterGeo, riverMat);
    waterMesh.receiveShadow = true;
    waterMesh.updateMatrix();
    waterMesh.matrixAutoUpdate = false;
    group.add(waterMesh);

    // Organic riverbank stones & marsh reeds clustered along the exact curved shoreline
    const edgeDecorCount = biome === 'mountain_valley' ? 5 : 4;
    for (let i = 0; i < edgeDecorCount; i++) {
      const ez = zStart - 6 - (i / edgeDecorCount) * (WORLD.CHUNK_LENGTH - 12) + (rand() - 0.5) * 4;
      const side = i % 2 === 0 ? -1 : 1;
      const cx = riverCenterX(ez);
      const hw = riverHalfWidth(ez);
      const pebble = pool.acquire('river_pebble');
      pebble.scale.setScalar(0.85 + rand() * 0.7);
      pebble.position.set(cx + side * (hw + 0.55 + rand() * 0.9), 0, ez);
      pebble.rotation.y = rand() * Math.PI * 2;
      group.add(pebble);
      pooledOut.push(pebble);

      if (biome === 'mountain_valley' && rand() < 0.78) {
        const reed = pool.acquire('river_reed');
        reed.scale.setScalar(0.8 + rand() * 0.55);
        reed.position.set(cx + side * (hw + 0.3 + rand() * 0.5), 0, ez + (rand() - 0.5) * 2.2);
        reed.rotation.y = rand() * Math.PI * 2;
        group.add(reed);
        pooledOut.push(reed);
      }
    }
  }

  // Natural density factor fades scenery smoothly in as city steps down
  const naturalDensity = Math.max(0.25, 1 - cityBlendWeight * 0.75);

  const cliffKind: PooledPropKind =
    biome === 'mountain_valley'
      ? 'cliff_block_valley'
      : biome === 'cactus_desert'
      ? 'cliff_block_desert'
      : 'cliff_block_alpine';

  const boulderKind: PooledPropKind =
    biome === 'mountain_valley'
      ? 'boulder_valley'
      : biome === 'cactus_desert'
      ? 'boulder_desert'
      : 'boulder_alpine';

  const accentKind: PooledPropKind =
    biome === 'mountain_valley'
      ? 'pine'
      : biome === 'cactus_desert'
      ? 'cactus'
      : 'spruce_snow';

  const tallKind: PooledPropKind =
    biome === 'mountain_valley'
      ? 'cliff_block_valley'
      : biome === 'cactus_desert'
      ? 'mesa_pillar'
      : 'alpine_spire';

  // Flanking natural canyon walls, mesas, peaks, and sculpted cliff formations
  const wallCount = Math.max(2, Math.round(3 * naturalDensity));
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < wallCount; i++) {
      const wz = zStart - (i + 0.5) * (WORLD.CHUNK_LENGTH / wallCount) + (rand() - 0.5) * 5;
      const cliffH =
        biome === 'mountain_peaks'
          ? 58 + rand() * 52
          : biome === 'cactus_desert'
          ? 28 + rand() * 34
          : 24 + rand() * 30;
      const cliffW = 19 + rand() * 14;
      const cliffD = 21 + rand() * 15;
      const offsetOut = biome === 'mountain_valley' ? 28 + rand() * 9 : 21 + rand() * 6;

      const cliff = pool.acquire(i % 2 === 0 ? tallKind : cliffKind);
      cliff.scale.set(
        tallKind === 'mesa_pillar' || tallKind === 'alpine_spire'
          ? cliffW * 0.72
          : cliffW,
        cliffH * (0.68 + 0.32 * naturalDensity),
        tallKind === 'mesa_pillar' || tallKind === 'alpine_spire'
          ? cliffD * 0.72
          : cliffD,
      );
      cliff.position.set(side * (offsetOut + cliffW * 0.42), -0.5, wz);
      cliff.rotation.y = rand() * Math.PI * 2;
      group.add(cliff);
      pooledOut.push(cliff);
    }

    // Inner-flank trees / saguaros / stone spires lining the scenic valley floor
    const propCount = Math.max(2, Math.round((biome === 'mountain_valley' ? 6 : 4) * naturalDensity));
    for (let i = 0; i < propCount; i++) {
      const pz = zStart - 5 - rand() * (WORLD.CHUNK_LENGTH - 10);
      const px =
        biome === 'cactus_desert'
          ? side * (14.2 + rand() * 5.2)
          : side * (WORLD.CANYON_HALF_WIDTH + 1.2 + rand() * 12.0);
      const prop = pool.acquire(i === 0 ? boulderKind : accentKind);
      const sScale =
        accentKind === 'pine' || accentKind === 'spruce_snow'
          ? 0.92 + rand() * 1.15
          : accentKind === 'cactus'
          ? 0.85 + rand() * 0.9
          : 0.9 + rand() * 0.7;

      prop.scale.setScalar(sScale);
      prop.position.set(px, 0, pz);
      prop.rotation.y = rand() * Math.PI * 2;
      group.add(prop);
      pooledOut.push(prop);
    }

    // Floor-edge boulder positioned safely outside the winding river channel
    const bz = zMid + (rand() - 0.5) * 34;
    const minFromCenter = Math.abs(riverCenterX(bz)) + riverHalfWidth(bz) + 3.2;
    const bx = side * Math.max(minFromCenter, 13.5 + rand() * 4.5);
    const bld = pool.acquire(boulderKind);
    const bs = 0.82 + rand() * 0.82;
    bld.scale.setScalar(bs);
    bld.position.set(bx, 0, bz);
    bld.rotation.y = rand() * Math.PI * 2;
    group.add(bld);
    pooledOut.push(bld);

    // Extra lower-elevation snow pines in Tall Mountain Peaks
    if (biome === 'mountain_peaks' && cityBlendWeight < 0.5) {
      const tree = pool.acquire('spruce_snow');
      tree.scale.setScalar(1.0 + rand() * 0.7);
      tree.position.set(side * (16.5 + rand() * 5.0), 0, zStart - 12 - rand() * 40);
      tree.rotation.y = rand() * Math.PI * 2;
      group.add(tree);
      pooledOut.push(tree);
    }
  }
}

/**
 * Creates the three distant parallax mountain/mesa/peak horizon ranges.
 * Each range tracks the player in chunks along Z and smoothly cross-fades
 * opacity & vertical height so transitioning biomes feels seamless.
 */
export function createDistantBiomeRanges(
  a: BiomeSceneAssets,
): Record<Exclude<BiomeId, 'neon_city'>, THREE.Group> {
  const buildRange = (
    biome: Exclude<BiomeId, 'neon_city'>,
    peaks: number,
  ): THREE.Group => {
    const grp = new THREE.Group();
    const mat = a.horizonMats[biome];
    for (let i = 0; i < peaks; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const distX = 76 + ((i * 19) % 72);
      const z = -i * 22;

      if (biome === 'mountain_valley') {
        const h = 72 + ((i * 29) % 78);
        const r = 46 + ((i * 13) % 34);
        const m = new THREE.Mesh(a.unitCone6, mat);
        m.scale.set(r, h, r);
        m.position.set(side * distX, h * 0.45 - 6, z);
        grp.add(m);
      } else if (biome === 'cactus_desert') {
        const h = 44 + ((i * 17) % 48);
        const w = 40 + ((i * 11) % 36);
        const m = new THREE.Mesh(a.unitCyl6, mat);
        m.scale.set(w * 0.75, h, w * 0.75);
        m.position.set(side * distX, h * 0.45 - 4, z);
        grp.add(m);
      } else {
        const h = 115 + ((i * 31) % 105);
        const r = 48 + ((i * 15) % 36);
        const peak = new THREE.Mesh(a.unitCone5, mat);
        peak.scale.set(r, h, r);
        peak.position.set(side * distX, h * 0.48 - 8, z);
        grp.add(peak);

        const cap = new THREE.Mesh(a.unitCone5, a.horizonSnowMat);
        cap.scale.set(r * 0.46, h * 0.36, r * 0.46);
        cap.position.set(side * distX, h * 0.79 - 8, z);
        grp.add(cap);
      }
    }
    grp.visible = false;
    return grp;
  };

  return {
    mountain_valley: buildRange('mountain_valley', 26),
    cactus_desert: buildRange('cactus_desert', 26),
    mountain_peaks: buildRange('mountain_peaks', 28),
  };
}
