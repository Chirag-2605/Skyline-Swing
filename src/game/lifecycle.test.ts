import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GameEngine, disposeObjectResources } from './GameEngine';
import {
  createAnchorMesh,
  createCoinMesh,
  createHeroModel,
  createMissileMesh,
  createObstacleMesh,
  createPowerUpMesh,
} from './models';
import { AnchorKind, ObstacleBox, ObstacleKind, PowerUpType, WORLD } from './types';
import { createGeneratorState, SeededRng } from './generator';
import { computeDifficulty } from './physics';
import { CityTextures } from './textures';
import { BiomeManager } from './biomes';
import {
  BiomeSceneAssets,
  createDistantBiomeRanges,
  WorldObjectPool,
} from './biomeScenery';

function makeObstacle(kind: ObstacleKind, id: number): ObstacleBox {
  if (kind === 'portal') {
    return {
      id,
      kind,
      center: { x: 0, y: 18, z: -40 },
      halfExtents: { x: 22, y: 16, z: 1.5 },
      portalHole: { halfW: 6, halfH: 5 },
    };
  }
  return {
    id,
    kind,
    center: { x: 0, y: 16, z: -30 },
    halfExtents: { x: kind === 'wire' ? 14 : 4, y: kind === 'wire' ? 0.35 : 2.5, z: 1.2 },
  };
}

function trackDisposals(root: THREE.Object3D): {
  nonSharedGeos: Map<THREE.BufferGeometry, number>;
  nonSharedMats: Map<THREE.Material, number>;
  sharedGeos: Map<THREE.BufferGeometry, number>;
  sharedMats: Map<THREE.Material, number>;
} {
  const nonSharedGeos = new Map<THREE.BufferGeometry, number>();
  const nonSharedMats = new Map<THREE.Material, number>();
  const sharedGeos = new Map<THREE.BufferGeometry, number>();
  const sharedMats = new Map<THREE.Material, number>();

  const wrappedGeos = new Set<THREE.BufferGeometry>();
  const wrappedMats = new Set<THREE.Material>();

  const wrapGeo = (geo: THREE.BufferGeometry) => {
    const map = geo.userData.sharedResource ? sharedGeos : nonSharedGeos;
    if (!map.has(geo)) map.set(geo, 0);
    if (!wrappedGeos.has(geo)) {
      wrappedGeos.add(geo);
      const orig = geo.dispose.bind(geo);
      geo.dispose = () => {
        map.set(geo, (map.get(geo) ?? 0) + 1);
        orig();
      };
    }
  };

  const wrapMat = (mat: THREE.Material) => {
    const map = mat.userData.sharedResource ? sharedMats : nonSharedMats;
    if (!map.has(mat)) map.set(mat, 0);
    if (!wrappedMats.has(mat)) {
      wrappedMats.add(mat);
      const orig = mat.dispose.bind(mat);
      mat.dispose = () => {
        map.set(mat, (map.get(mat) ?? 0) + 1);
        orig();
      };
    }
  };

  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Points ||
      obj instanceof THREE.Line
    ) {
      if (obj.geometry) wrapGeo(obj.geometry);
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          if (m) wrapMat(m);
        }
      } else if (obj.material) {
        wrapMat(obj.material);
      }
    }
  });

  return { nonSharedGeos, nonSharedMats, sharedGeos, sharedMats };
}

test('disposeObjectResources disposes every non-shared resource once and skips shared resources', () => {
  const sharedHazardMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b });
  sharedHazardMat.userData.sharedResource = true;
  let sharedHazardDisposes = 0;
  const origSharedDispose = sharedHazardMat.dispose.bind(sharedHazardMat);
  sharedHazardMat.dispose = () => {
    sharedHazardDisposes += 1;
    origSharedDispose();
  };

  const obstacleKinds: ObstacleKind[] = [
    'crane',
    'drone',
    'gantry',
    'wire',
    'bridge',
    'billboard',
    'portal',
  ];
  const anchorKinds: AnchorKind[] = ['pole', 'crane', 'bridge', 'billboard', 'roof'];
  const powerUpTypes: PowerUpType[] = ['magnet', 'speed', 'shield', 'slowmo', 'superswing'];

  const chunkGroup = new THREE.Group();
  obstacleKinds.forEach((kind, idx) => {
    chunkGroup.add(createObstacleMesh(makeObstacle(kind, idx + 1), sharedHazardMat));
  });
  anchorKinds.forEach((kind, idx) => {
    chunkGroup.add(createAnchorMesh(kind, idx % 2 === 0 ? -1 : 1, idx % 2 === 0 ? -12 : 12, sharedHazardMat));
  });
  powerUpTypes.forEach((t) => {
    chunkGroup.add(createPowerUpMesh(t));
  });
  chunkGroup.add(createMissileMesh());
  chunkGroup.add(createCoinMesh());

  const tracker = trackDisposals(chunkGroup);
  assert.equal(
    tracker.nonSharedGeos.size,
    0,
    'All anchor, obstacle, power-up, missile, and coin geometries should now be shared',
  );
  assert.equal(
    tracker.nonSharedMats.size,
    0,
    'All anchor, obstacle, power-up, missile, and coin materials should now be shared',
  );
  assert.ok(tracker.sharedGeos.size > 0, 'Expected shared model geometries to be tracked');
  assert.ok(tracker.sharedMats.size > 0, 'Expected shared hazard/model materials to be tracked');

  disposeObjectResources(chunkGroup);

  assert.equal(sharedHazardDisposes, 0, 'Shared hazardMat must never be disposed during chunk cleanup');
  for (const [geo, count] of tracker.sharedGeos) {
    assert.equal(count, 0, `Shared geometry ${geo.type} must not be disposed`);
  }
  for (const [mat, count] of tracker.sharedMats) {
    assert.equal(count, 0, `Shared material ${mat.type} must not be disposed`);
  }

  origSharedDispose();
});

test('disposeObjectResources handles THREE.Points and THREE.Line and deduplicates sibling geometry/material', () => {
  const group = new THREE.Group();

  const sharedLocalGeo = new THREE.BoxGeometry(1, 1, 1);
  const sharedLocalMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  group.add(new THREE.Mesh(sharedLocalGeo, sharedLocalMat));
  group.add(new THREE.Mesh(sharedLocalGeo, sharedLocalMat));

  const pointsGeo = new THREE.BufferGeometry();
  pointsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 2, 3]), 3));
  const pointsMat = new THREE.PointsMaterial({ color: 0xe2e8f0 });
  group.add(new THREE.Points(pointsGeo, pointsMat));

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 1, 0]), 3));
  const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
  group.add(new THREE.Line(lineGeo, lineMat));

  const tracker = trackDisposals(group);
  disposeObjectResources(group);

  assert.equal(tracker.nonSharedGeos.get(sharedLocalGeo), 1);
  assert.equal(tracker.nonSharedMats.get(sharedLocalMat), 1);
  assert.equal(tracker.nonSharedGeos.get(pointsGeo), 1);
  assert.equal(tracker.nonSharedMats.get(pointsMat), 1);
  assert.equal(tracker.nonSharedGeos.get(lineGeo), 1);
  assert.equal(tracker.nonSharedMats.get(lineMat), 1);
});

test('repeated chunk creation/eviction and game resets keep shared coin resources intact with zero per-cycle leaks', () => {
  const sharedHazardMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b });
  sharedHazardMat.userData.sharedResource = true;
  let sharedHazardDisposes = 0;
  const origHazardDispose = sharedHazardMat.dispose.bind(sharedHazardMat);
  sharedHazardMat.dispose = () => {
    sharedHazardDisposes += 1;
    origHazardDispose();
  };

  const firstCoin = createCoinMesh();
  const coinFace = firstCoin.children[0] as THREE.Mesh;
  const coinRim = firstCoin.children[1] as THREE.Mesh;
  const coinGeoSet = new Set([coinFace.geometry, coinRim.geometry]);
  const coinMatSet = new Set([coinFace.material as THREE.Material, coinRim.material as THREE.Material]);

  const coinSharedCounts = new Map<THREE.BufferGeometry | THREE.Material, number>();
  for (const res of [...coinGeoSet, ...coinMatSet]) {
    coinSharedCounts.set(res, 0);
  }
  const origDisposes: Array<{ res: { dispose: () => void }; fn: () => void }> = [];
  for (const res of [...coinGeoSet, ...coinMatSet]) {
    const fn = res.dispose.bind(res);
    origDisposes.push({ res, fn });
    res.dispose = () => {
      coinSharedCounts.set(res, (coinSharedCounts.get(res) ?? 0) + 1);
      fn();
    };
  }

  try {
    // Simulate 5 game resets, each creating and evicting 20 chunks with coins, obstacles, anchors, power-ups, and missiles
    for (let reset = 0; reset < 5; reset++) {
      for (let chunk = 0; chunk < 20; chunk++) {
        const g = new THREE.Group();
        const c = createCoinMesh();
        const f = c.children[0] as THREE.Mesh;
        const r = c.children[1] as THREE.Mesh;
        assert.ok(coinGeoSet.has(f.geometry), 'Coin face geometry must remain shared across cycles');
        assert.ok(coinGeoSet.has(r.geometry), 'Coin rim geometry must remain shared across cycles');
        assert.ok(coinMatSet.has(f.material as THREE.Material), 'Coin face material must remain shared across cycles');
        assert.ok(coinMatSet.has(r.material as THREE.Material), 'Coin rim material must remain shared across cycles');

        g.add(c);
        g.add(createObstacleMesh(makeObstacle(chunk % 2 === 0 ? 'billboard' : 'portal', chunk + reset * 100), sharedHazardMat));
        g.add(createAnchorMesh('crane', 1, 12, sharedHazardMat));
        g.add(createPowerUpMesh('shield'));
        g.add(createMissileMesh());

        const tracker = trackDisposals(g);
        disposeObjectResources(g);

        for (const count of tracker.nonSharedGeos.values()) {
          assert.equal(count, 1);
        }
        for (const count of tracker.nonSharedMats.values()) {
          assert.equal(count, 1);
        }
      }
    }

    assert.equal(sharedHazardDisposes, 0, 'Shared hazardMat must survive repeated chunk evictions and resets');
    for (const [res, count] of coinSharedCounts) {
      assert.equal(count, 0, `Shared coin resource ${res.type} must survive repeated chunk evictions and resets`);
    }
  } finally {
    for (const { res, fn } of origDisposes) {
      res.dispose = fn;
    }
    origHazardDispose();
  }
});

test('GameEngine lifecycle paths: chunks, missiles (hit & expiry), resets, and final idempotent dispose', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevCancelRaf = (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame;
  (globalThis as { window?: unknown }).window = { clearTimeout: () => {} };
  (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = () => {};

  const markShared = <T extends THREE.BufferGeometry | THREE.Material>(obj: T): T => {
    obj.userData.sharedResource = true;
    return obj;
  };

  const countDispose = <T extends { dispose: () => void }>(
    obj: T,
    counts: Map<unknown, number>,
  ): T => {
    counts.set(obj, 0);
    const orig = obj.dispose.bind(obj);
    obj.dispose = () => {
      counts.set(obj, (counts.get(obj) ?? 0) + 1);
      orig();
    };
    return obj;
  };

  const sharedCounts = new Map<unknown, number>();
  const textureCounts = new Map<unknown, number>();
  const engineOwnedCounts = new Map<unknown, number>();
  const chunkNonSharedGeos = new Map<THREE.BufferGeometry, number>();
  const chunkNonSharedMats = new Map<THREE.Material, number>();
  const missileNonSharedGeos = new Map<THREE.BufferGeometry, number>();
  const missileNonSharedMats = new Map<THREE.Material, number>();

  const registerNonSharedGroup = (
    root: THREE.Object3D,
    geoMap: Map<THREE.BufferGeometry, number>,
    matMap: Map<THREE.Material, number>,
  ) => {
    root.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Points ||
        obj instanceof THREE.Line
      ) {
        if (obj.geometry && !obj.geometry.userData.sharedResource && !geoMap.has(obj.geometry)) {
          geoMap.set(obj.geometry, 0);
          const orig = obj.geometry.dispose.bind(obj.geometry);
          obj.geometry.dispose = () => {
            geoMap.set(obj.geometry, (geoMap.get(obj.geometry) ?? 0) + 1);
            orig();
          };
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !m.userData.sharedResource && !matMap.has(m)) {
            matMap.set(m, 0);
            const orig = m.dispose.bind(m);
            m.dispose = () => {
              matMap.set(m, (matMap.get(m) ?? 0) + 1);
              orig();
            };
          }
        }
      }
    });
  };

  const makeTex = () => countDispose(new THREE.Texture() as THREE.CanvasTexture, textureCounts);
  const textures: CityTextures = {
    facades: [makeTex(), makeTex()],
    facadeEmissives: [makeTex(), makeTex()],
    billboards: [makeTex(), makeTex()],
    vintageSigns: [makeTex(), makeTex()],
    gantrySign: makeTex(),
    road: makeTex(),
    hazardStripe: makeTex(),
    contactShadow: makeTex(),
    lampPool: makeTex(),
    celestialGlow: makeTex(),
    webSplat: makeTex(),
    skyBackdrop: makeTex(),
    dispose() {
      this.facades.forEach((t) => t.dispose());
      this.facadeEmissives.forEach((t) => t.dispose());
      this.billboards.forEach((t) => t.dispose());
      this.vintageSigns.forEach((t) => t.dispose());
      this.gantrySign.dispose();
      this.road.dispose();
      this.hazardStripe.dispose();
      this.contactShadow.dispose();
      this.lampPool.dispose();
      this.celestialGlow.dispose();
      this.webSplat.dispose();
      this.skyBackdrop.dispose();
    },
  };

  // Track module-cached coin resources without mutating their shared ownership
  const coinSample = createCoinMesh();
  const coinFace = coinSample.children[0] as THREE.Mesh;
  const coinRim = coinSample.children[1] as THREE.Mesh;
  const coinResources = [
    coinFace.geometry,
    coinRim.geometry,
    coinFace.material as THREE.Material,
    coinRim.material as THREE.Material,
  ];
  const coinRestore: Array<{ res: { dispose: () => void }; orig: () => void }> = [];
  const coinCounts = new Map<unknown, number>();
  for (const res of coinResources) {
    coinCounts.set(res, 0);
    const orig = res.dispose.bind(res);
    coinRestore.push({ res, orig });
    res.dispose = () => {
      coinCounts.set(res, (coinCounts.get(res) ?? 0) + 1);
      orig();
    };
  }

  try {
    const scene = new THREE.Scene();
    const envRT = countDispose(new THREE.WebGLRenderTarget(4, 4), engineOwnedCounts);
    scene.environment = envRT.texture;

    const sunLight = countDispose(new THREE.DirectionalLight(0xffffff, 1.5), engineOwnedCounts);
    scene.add(sunLight);

    const cloudMat = countDispose(
      new THREE.MeshStandardMaterial({ color: 0xfff5eb }),
      engineOwnedCounts,
    );
    const starsGeo = countDispose(new THREE.BufferGeometry(), engineOwnedCounts);
    starsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 10, 0]), 3));
    const starsMat = countDispose(new THREE.PointsMaterial({ color: 0xe2e8f0 }), engineOwnedCounts);
    const starsPoints = new THREE.Points(starsGeo, starsMat);
    scene.add(starsPoints);

    const cloudPuffGeo = countDispose(new THREE.SphereGeometry(1, 6, 4), engineOwnedCounts);
    const cloudItemMat = countDispose(
      new THREE.MeshStandardMaterial({ color: 0xfff5eb }),
      engineOwnedCounts,
    );
    const cloudGroup = new THREE.Group();
    cloudGroup.add(new THREE.Mesh(cloudPuffGeo, cloudItemMat));
    cloudGroup.add(new THREE.Mesh(cloudPuffGeo, cloudItemMat));
    scene.add(cloudGroup);

    const hero = createHeroModel();
    scene.add(hero.root);

    let renderListsDisposes = 0;
    let rendererDisposes = 0;
    let soundDisposes = 0;
    const domElement = { parentElement: null as unknown };
    const container = {};

    const buildingMaterials = textures.facades.map((t, idx) =>
      countDispose(
        markShared(
          new THREE.MeshStandardMaterial({
            map: t,
            emissiveMap: textures.facadeEmissives[idx],
          }),
        ),
        sharedCounts,
      ),
    );
    const makeSharedMat = (opts?: THREE.MeshStandardMaterialParameters) =>
      countDispose(markShared(new THREE.MeshStandardMaterial(opts)), sharedCounts);
    const makeSharedGeo = <T extends THREE.BufferGeometry>(g: T) =>
      countDispose(markShared(g), sharedCounts);

    const engine = Object.create(GameEngine.prototype) as Record<string, unknown> & {
      ensureChunk: (idx: number) => void;
      manageChunks: () => void;
      spawnMissile: () => void;
      updateMissiles: (dt: number, diff: ReturnType<typeof computeDifficulty>) => void;
      resetWorld: (isTitleAutopilot: boolean) => void;
      dispose: () => void;
      chunks: Map<number, { group: THREE.Group }>;
      missiles: Array<{ pos: THREE.Vector3; life: number; mesh: THREE.Group; markerMesh: THREE.Group }>;
    };

    Object.assign(engine, {
      container,
      disposed: false,
      frameId: 0,
      resizeObserver: { disconnect: () => {} },
      boundCleanup: [],
      sound: {
        dispose: () => { soundDisposes += 1; },
        playMissileAlert: () => {},
        playNearMiss: () => {},
      },
      renderer: {
        domElement,
        renderLists: { dispose: () => { renderListsDisposes += 1; } },
        dispose: () => { rendererDisposes += 1; },
      },
      scene,
      camera: new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 520),
      camPos: new THREE.Vector3(),
      camLook: new THREE.Vector3(),
      camRoll: 0,
      camFov: 64,
      envRT,
      textures,
      sunLight,
      starsPoints,
      cloudMat,
      cloudItems: [{ group: cloudGroup, mat: cloudItemMat, x: 0, y: 0, z: 0, driftX: 0, driftZ: 0, maxOpacity: 1 }],
      windStreaks: [],
      buildingMaterials,
      lampBulbMat: makeSharedMat(),
      lampPoolMat: countDispose(markShared(new THREE.MeshBasicMaterial({ map: textures.lampPool })), sharedCounts),
      trafficRedMat: makeSharedMat(),
      trafficYellowMat: makeSharedMat(),
      trafficGreenMat: makeSharedMat(),
      roofMat: makeSharedMat(),
      darkTrimMat: makeSharedMat(),
      hazardMat: makeSharedMat({ map: textures.hazardStripe }),
      roadMat: makeSharedMat({ map: textures.road }),
      beaconMat: countDispose(markShared(new THREE.MeshBasicMaterial({ color: 0xef4444 })), sharedCounts),
      sharedRoadGeo: makeSharedGeo(new THREE.PlaneGeometry(36, WORLD.CHUNK_LENGTH)),
      sharedLampPoleGeo: makeSharedGeo(new THREE.CylinderGeometry(0.12, 0.16, 6.4, 6)),
      sharedLampBulbGeo: makeSharedGeo(new THREE.BoxGeometry(0.95, 0.28, 0.48)),
      sharedLampPoolGeo: makeSharedGeo(new THREE.PlaneGeometry(8.5, 8.5)),
      sharedTrafficMastGeo: makeSharedGeo(new THREE.CylinderGeometry(0.16, 0.2, 7.2, 6)),
      sharedTrafficArmGeo: makeSharedGeo(new THREE.BoxGeometry(4.2, 0.24, 0.24)),
      sharedTrafficHousingGeo: makeSharedGeo(new THREE.BoxGeometry(0.7, 1.85, 0.52)),
      sharedTrafficLensGeo: makeSharedGeo(new THREE.CircleGeometry(0.22, 8)),
      sharedBeaconGeo: makeSharedGeo(new THREE.SphereGeometry(0.45, 6, 6)),
      sharedUnitBoxGeo: makeSharedGeo(new THREE.BoxGeometry(1, 1, 1)),
      sharedUnitCyl10Geo: makeSharedGeo(new THREE.CylinderGeometry(1, 1, 1, 10)),
      sharedUnitCyl6Geo: makeSharedGeo(new THREE.CylinderGeometry(0.12, 0.55, 18, 6)),
      sharedUnitCone10Geo: makeSharedGeo(new THREE.ConeGeometry(2.15, 1.6, 10)),
      sharedMarkerOuterGeo: makeSharedGeo(new THREE.RingGeometry(1.75, 2.08, 24)),
      sharedMarkerInnerGeo: makeSharedGeo(new THREE.RingGeometry(0.5, 0.72, 20)),
      sharedMarkerOuterMat: countDispose(
        markShared(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
        sharedCounts,
      ),
      sharedMarkerInnerMat: countDispose(
        markShared(new THREE.MeshBasicMaterial({ color: 0xfca5a5 })),
        sharedCounts,
      ),
      billboardMaterials: textures.billboards.map((t) =>
        countDispose(markShared(new THREE.MeshStandardMaterial({ map: t })), sharedCounts),
      ),
      chunks: new Map(),
      missiles: [],
      missilePool: [],
      physicsAccum: 0,
      prevTickPos: new THREE.Vector3(0, 16, 0),
      renderPos: new THREE.Vector3(0, 16, 0),
      prevTickRoll: 0,
      prevTickPitch: 0,
      renderRoll: 0,
      renderPitch: 0,
      renderTime: 0,
      airAnimPhase: 0,
      windAmtSmoothed: 0,
      nextMissileId: 1,
      missileSpawnTimer: 99,
      rng: new SeededRng(1234),
      genState: createGeneratorState(),
      gameState: 'playing',
      settings: { mode: 'classic', timeOfDay: 'day', muted: true, perspective: 'third-person', graphics: 'auto' },
      player: {
        pos: { x: 0, y: 16, z: 0 },
        vel: { x: 0, y: 0, z: -28 },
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
        forwardSpeed: 28,
      },
      activePowerUps: new Map(),
      keys: new Set(),
      mouseDown: false,
      touchActive: false,
      currentLockedAnchor: null,
      spawnBurst: () => {},
      showCallout: () => {},
      handleObstacleCollision: () => {},
      applyDayNightLighting: () => {},
      syncHeroVisuals: () => {},
      createInitialPlayer: () => ({
        pos: { x: 0, y: 16, z: 0 },
        vel: { x: 0, y: 0, z: -28 },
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
        forwardSpeed: 28,
      }),
    });

    // 1. Repeated chunk creation and eviction via real ensureChunk() / manageChunks()
    for (let step = 0; step < 12; step++) {
      (engine.player as { pos: { z: number } }).pos.z = -step * WORLD.CHUNK_LENGTH;
      engine.manageChunks();
      engine.chunks.forEach((cv) => registerNonSharedGroup(cv.group, chunkNonSharedGeos, chunkNonSharedMats));
    }
    assert.equal(chunkNonSharedGeos.size, 0, 'Chunks should reuse shared geometries with zero per-chunk geo allocations');
    assert.equal(chunkNonSharedMats.size, 0, 'Chunks should reuse shared materials with zero per-chunk mat allocations');

    // Shared resources and textures must remain 0 disposals while chunks are evicted
    for (const c of sharedCounts.values()) assert.equal(c, 0);
    for (const c of textureCounts.values()) assert.equal(c, 0);
    for (const c of coinCounts.values()) assert.equal(c, 0);

    // 2. Real missile spawn, collision recycle, pool reuse, and expiry recycle
    engine.spawnMissile();
    const hitMissile = engine.missiles[0];
    registerNonSharedGroup(hitMissile.mesh, missileNonSharedGeos, missileNonSharedMats);
    registerNonSharedGroup(hitMissile.markerMesh, missileNonSharedGeos, missileNonSharedMats);
    const pPos = (engine.player as { pos: { x: number; y: number; z: number } }).pos;
    hitMissile.pos.set(pPos.x, pPos.y, pPos.z + 0.5);
    (engine.activePowerUps as Map<string, number>).set('speed', 5);
    const diff = computeDifficulty(0);
    engine.updateMissiles(0.016, diff);
    assert.equal(engine.missiles.length, 0, 'Collided missile must be removed');
    assert.equal((engine.missilePool as unknown[]).length, 1, 'Collided missile should be returned to pool');

    engine.spawnMissile();
    const expMissile = engine.missiles[0];
    assert.equal(expMissile, hitMissile, 'Subsequent spawn should reuse pooled missile instance');
    expMissile.life = 0.001;
    engine.updateMissiles(0.016, diff);
    assert.equal(engine.missiles.length, 0, 'Expired missile must be removed');
    assert.equal((engine.missilePool as unknown[]).length, 1, 'Expired missile should return to pool');
    assert.equal(missileNonSharedGeos.size, 0, 'Missile geometries should be shared');
    assert.equal(missileNonSharedMats.size, 0, 'Missile materials should be shared');

    // 3. Repeated world resets / game restarts via real resetWorld()
    for (let r = 0; r < 3; r++) {
      engine.spawnMissile();
      engine.resetWorld(r === 0);
      engine.chunks.forEach((cv) => registerNonSharedGroup(cv.group, chunkNonSharedGeos, chunkNonSharedMats));
      assert.equal(engine.missiles.length, 0, 'resetWorld must clear active missiles');
      for (const c of sharedCounts.values()) assert.equal(c, 0);
      for (const c of textureCounts.values()) assert.equal(c, 0);
      for (const c of engineOwnedCounts.values()) assert.equal(c, 0);
    }

    // 4. Final engine disposal (invoked twice to verify idempotency & no double-disposal)
    engine.dispose();
    engine.dispose();

    assert.equal(engine.chunks.size, 0);
    assert.equal(engine.missiles.length, 0);
    assert.equal((engine.missilePool as unknown[]).length, 0);
    assert.equal(engine.currentLockedAnchor, null);
    assert.equal((engine.cloudItems as unknown[]).length, 0);
    assert.equal((engine.windStreaks as unknown[]).length, 0);
    assert.equal(scene.environment, null);
    assert.equal(engine.envRT, null);

    // Every non-shared chunk/missile resource (if any) disposed exactly once
    for (const c of chunkNonSharedGeos.values()) assert.equal(c, 1);
    for (const c of chunkNonSharedMats.values()) assert.equal(c, 1);
    for (const c of missileNonSharedGeos.values()) assert.equal(c, 1);
    for (const c of missileNonSharedMats.values()) assert.equal(c, 1);

    // Every GameEngine-owned resource (including cloudMat, envRT, sunLight, starsPoints, cloud puff) disposed EXACTLY once
    for (const [obj, c] of engineOwnedCounts) {
      assert.equal(c, 1, `Expected engine-owned ${String((obj as { type?: string }).type ?? obj)} dispose count 1, got ${c}`);
    }
    assert.equal(engineOwnedCounts.get(cloudMat), 1, 'cloudMat must be disposed exactly once');
    assert.equal(engineOwnedCounts.get(envRT), 1, 'envRT must be disposed exactly once');
    assert.equal(engineOwnedCounts.get(sunLight), 1, 'sunLight must be disposed exactly once');
    assert.equal(engineOwnedCounts.get(starsGeo), 1, 'starsGeo must be disposed exactly once');
    assert.equal(engineOwnedCounts.get(starsMat), 1, 'starsMat must be disposed exactly once');

    // Every shared chunk geometry/material and texture disposed EXACTLY once by GameEngine
    for (const c of sharedCounts.values()) assert.equal(c, 1);
    for (const c of textureCounts.values()) assert.equal(c, 1);

    assert.equal(soundDisposes, 1);
    assert.equal(renderListsDisposes, 1);
    assert.equal(rendererDisposes, 1);

    // Module-cached coin resources stay alive safely for any other active instance / remount
    for (const c of coinCounts.values()) assert.equal(c, 0);
  } finally {
    for (const { res, orig } of coinRestore) {
      res.dispose = orig;
    }
    (globalThis as { window?: unknown }).window = prevWindow;
    (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = prevCancelRaf;
  }
});

test('updateSimulation interpolates renderPos smoothly at 220 km/h across 120 Hz and jittery frames', () => {
  const fixedDt = 1 / 60;
  const speedMs = 220 / 3.6; // ~61.11 m/s
  const prevTickPos = new THREE.Vector3(0, 18, 0);
  const renderPos = new THREE.Vector3(0, 18, 0);
  let updateParticlesCalls = 0;
  let lastParticleDt = 0;

  const stub = Object.create(GameEngine.prototype) as Record<string, unknown>;
  Object.assign(stub, {
    FIXED_DT: fixedDt,
    MAX_FRAME_DT: 0.1,
    physicsAccum: 0,
    prevTickPos,
    renderPos,
    prevTickRoll: 0,
    prevTickPitch: 0,
    renderRoll: 0,
    renderPitch: 0,
    renderTime: 0,
    gameState: 'playing',
    hitstopTimer: 0,
    activePowerUps: new Map(),
    player: {
      pos: { x: 0, y: 18, z: 0 },
      vel: { x: 0, y: 0, z: -speedMs },
      rollAngle: 0,
      pitchAngle: 0,
      forwardSpeed: speedMs,
    },
    stepSimulationTick(dt: number) {
      const p = stub.player as { pos: { z: number }; rollAngle: number; pitchAngle: number };
      p.pos.z -= speedMs * dt;
      p.rollAngle += 0.02;
      p.pitchAngle += 0.01;
    },
    animateWorldProps() {},
    updateParticles(dt: number) {
      updateParticlesCalls += 1;
      lastParticleDt = dt;
    },
    syncHeroVisuals() {},
    updateCamera() {},
  });

  // Prime past initial startup tick (common for fixed-timestep interpolation)
  (stub.updateSimulation as (dt: number) => void)(fixedDt);

  // Jittery frames simulating variable mobile refresh (e.g. 90-120 Hz + micro-stutters)
  const frameDts = [0.008, 0.009, 0.008, 0.014, 0.019, 0.015, 0.018, 0.007, 0.009];
  let prevZ = (stub.renderPos as THREE.Vector3).z;
  let prevRoll = stub.renderRoll as number;
  let prevRenderTime = stub.renderTime as number;

  for (const dt of frameDts) {
    updateParticlesCalls = 0;
    (stub.updateSimulation as (d: number) => void)(dt);

    const z = (stub.renderPos as THREE.Vector3).z;
    const stepZ = prevZ - z;
    const expectedZ = speedMs * dt;

    // Must advance smoothly every single display frame — no freeze (0) and no double-jump (2x)
    assert.ok(
      Math.abs(stepZ - expectedZ) < 0.02,
      `Expected frame Z delta ~${expectedZ.toFixed(4)}m for dt=${dt}, got ${stepZ.toFixed(4)}m`,
    );
    assert.ok(
      (stub.renderRoll as number) > prevRoll,
      `Expected renderRoll to advance continuously on dt=${dt}`,
    );
    assert.ok(
      Math.abs((stub.renderTime as number) - (prevRenderTime + dt)) < 1e-9,
      'renderTime must advance by exact frameDt',
    );
    assert.equal(updateParticlesCalls, 1, 'updateParticles must run exactly once per display frame');
    assert.ok(Math.abs(lastParticleDt - dt) < 1e-9, 'updateParticles must receive frameDt');

    prevZ = z;
    prevRoll = stub.renderRoll as number;
    prevRenderTime = stub.renderTime as number;
  }
});

test('GameEngine biome chunk progression recycles pooled props and disposes shared biome assets once', () => {
  const scene = new THREE.Scene();
  const biomeAssets = new BiomeSceneAssets();
  const biomePropPool = new WorldObjectPool(biomeAssets, 80);
  const distantBiomeRanges = createDistantBiomeRanges(biomeAssets);
  Object.values(distantBiomeRanges).forEach((g) => scene.add(g));
  const biomeManager = new BiomeManager(4242);

  let assetsDisposes = 0;
  const origAssetsDispose = biomeAssets.dispose.bind(biomeAssets);
  biomeAssets.dispose = () => {
    assetsDisposes += 1;
    origAssetsDispose();
  };

  let pineGeoDisposes = 0;
  const origPineDispose = biomeAssets.unitCone6.dispose.bind(biomeAssets.unitCone6);
  biomeAssets.unitCone6.dispose = () => {
    pineGeoDisposes += 1;
    origPineDispose();
  };

  const markShared = <T extends THREE.BufferGeometry | THREE.Material>(o: T): T => {
    o.userData.sharedResource = true;
    return o;
  };
  const emptyTex = new THREE.Texture() as unknown as THREE.CanvasTexture;
  const textures: CityTextures = {
    facades: [emptyTex],
    facadeEmissives: [emptyTex],
    billboards: [emptyTex],
    vintageSigns: [emptyTex],
    gantrySign: emptyTex,
    road: emptyTex,
    hazardStripe: emptyTex,
    contactShadow: emptyTex,
    lampPool: emptyTex,
    celestialGlow: emptyTex,
    webSplat: emptyTex,
    skyBackdrop: emptyTex,
    dispose: () => {
      emptyTex.dispose();
    },
  };
  const sharedMat = markShared(new THREE.MeshStandardMaterial());
  const sharedGeo = markShared(new THREE.BoxGeometry(1, 1, 1));
  const engine = Object.create(GameEngine.prototype) as Record<string, unknown> & {
    ensureChunk: (idx: number) => void;
    manageChunks: () => void;
    dispose: () => void;
    chunks: Map<number, { data: { biome?: string }; group: THREE.Group; pooledProps?: THREE.Group[] }>;
  };

  Object.assign(engine, {
    container: {},
    disposed: false,
    frameId: 0,
    resizeObserver: { disconnect: () => {} },
    boundCleanup: [],
    sound: { dispose: () => {} },
    renderer: { domElement: { parentElement: null }, renderLists: { dispose: () => {} }, dispose: () => {} },
    scene,
    camera: new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 520),
    textures,
    envRT: null,
    sunLight: null,
    cloudMat: markShared(new THREE.MeshStandardMaterial()),
    cloudItems: [],
    windStreaks: [],
    biomeAssets,
    biomePropPool,
    biomeManager,
    distantBiomeRanges,
    buildingMaterials: [sharedMat],
    billboardMaterials: [sharedMat],
    lampBulbMat: sharedMat,
    lampPoolMat: sharedMat,
    trafficRedMat: sharedMat,
    trafficYellowMat: sharedMat,
    trafficGreenMat: sharedMat,
    roofMat: sharedMat,
    darkTrimMat: sharedMat,
    hazardMat: sharedMat,
    roadMat: sharedMat,
    beaconMat: sharedMat,
    sharedRoadGeo: markShared(new THREE.PlaneGeometry(36, WORLD.CHUNK_LENGTH)),
    sharedLampPoleGeo: sharedGeo,
    sharedLampBulbGeo: sharedGeo,
    sharedLampPoolGeo: sharedGeo,
    sharedTrafficMastGeo: sharedGeo,
    sharedTrafficArmGeo: sharedGeo,
    sharedTrafficHousingGeo: sharedGeo,
    sharedTrafficLensGeo: sharedGeo,
    sharedBeaconGeo: sharedGeo,
    sharedUnitBoxGeo: sharedGeo,
    sharedUnitCyl10Geo: sharedGeo,
    sharedUnitCyl6Geo: sharedGeo,
    sharedUnitCone10Geo: sharedGeo,
    sharedMarkerOuterGeo: sharedGeo,
    sharedMarkerInnerGeo: sharedGeo,
    sharedMarkerOuterMat: sharedMat,
    sharedMarkerInnerMat: sharedMat,
    chunks: new Map(),
    missiles: [],
    missilePool: [],
    rng: new SeededRng(4242),
    genState: createGeneratorState(),
    settings: { mode: 'classic', perspective: 'third-person', timeOfDay: 'day', biomeMode: 'auto', muted: true, musicVolume: 0, sfxVolume: 0, sensitivity: 1 },
    gameState: 'playing',
    player: { pos: { x: 0, y: 18, z: 0 } },
    currentLockedAnchor: null,
  });

  const seenBiomes = new Set<string>();
  // Advance ~4,800m (75 chunks) crossing Neon City -> Mountain Valley -> Cactus Desert
  for (let idx = 0; idx < 75; idx++) {
    (engine.player as { pos: { z: number } }).pos.z = -(idx * WORLD.CHUNK_LENGTH + 10);
    engine.manageChunks();
    engine.chunks.forEach((cv) => {
      if (cv.data.biome) seenBiomes.add(cv.data.biome);
    });
    // Shared biome geometries must NEVER be disposed during active chunk eviction
    assert.equal(pineGeoDisposes, 0, `unitCone6 disposed early at chunk ${idx}`);
  }

  assert.ok(seenBiomes.has('neon_city'), 'Expected neon_city chunks');
  assert.ok(seenBiomes.has('mountain_valley'), 'Expected mountain_valley chunks');
  assert.ok(engine.chunks.size <= WORLD.VISIBLE_CHUNKS_AHEAD + WORLD.VISIBLE_CHUNKS_BEHIND + 2);
  assert.ok(biomePropPool.getPooledCount() > 0, 'Expected evicted biome props to be returned to pool');
  // 75 chunks * ~20 props/chunk would create ~1,500 props without pooling; pooling keeps it well under 500 across 2 biomes
  assert.ok(
    biomePropPool.totalCreated < 500,
    `Expected strong pool reuse across 75 chunks, created ${biomePropPool.totalCreated}`,
  );

  // Final dispose must be idempotent and release shared biome assets once
  const prevCAF = (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame;
  const prevWin = (globalThis as { window?: unknown }).window;
  (globalThis as { cancelAnimationFrame: (id: number) => void }).cancelAnimationFrame = () => {};
  (globalThis as { window: { clearTimeout: (id: number) => void } }).window = { clearTimeout: () => {} };
  try {
    engine.dispose();
    engine.dispose();
  } finally {
    if (prevCAF === undefined) delete (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame;
    else (globalThis as { cancelAnimationFrame: unknown }).cancelAnimationFrame = prevCAF;
    if (prevWin === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window: unknown }).window = prevWin;
  }
  assert.equal(assetsDisposes, 1, 'BiomeSceneAssets.dispose must run exactly once');
  assert.equal(pineGeoDisposes, 1, 'unitCone6 must be disposed exactly once');
  assert.equal(biomePropPool.getPooledCount(), 0);
});


