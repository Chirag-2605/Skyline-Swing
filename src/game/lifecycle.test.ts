import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { disposeObjectResources } from './GameEngine';
import {
  createAnchorMesh,
  createCoinMesh,
  createMissileMesh,
  createObstacleMesh,
  createPowerUpMesh,
} from './models';
import { AnchorKind, ObstacleBox, ObstacleKind, PowerUpType } from './types';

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
  assert.ok(tracker.nonSharedGeos.size > 0, 'Expected non-shared geometries to be tracked');
  assert.ok(tracker.nonSharedMats.size > 0, 'Expected non-shared materials to be tracked');
  assert.ok(tracker.sharedGeos.size > 0, 'Expected shared coin geometries to be tracked');
  assert.ok(tracker.sharedMats.size > 0, 'Expected shared hazard/coin materials to be tracked');

  disposeObjectResources(chunkGroup);

  assert.equal(sharedHazardDisposes, 0, 'Shared hazardMat must never be disposed during chunk cleanup');
  for (const [geo, count] of tracker.sharedGeos) {
    assert.equal(count, 0, `Shared geometry ${geo.type} must not be disposed`);
  }
  for (const [mat, count] of tracker.sharedMats) {
    assert.equal(count, 0, `Shared material ${mat.type} must not be disposed`);
  }
  for (const [geo, count] of tracker.nonSharedGeos) {
    assert.equal(count, 1, `Non-shared geometry ${geo.type} expected dispose count 1, got ${count}`);
  }
  for (const [mat, count] of tracker.nonSharedMats) {
    assert.equal(count, 1, `Non-shared material ${mat.type} expected dispose count 1, got ${count}`);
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
