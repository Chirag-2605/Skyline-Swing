import * as THREE from 'three';
import {
  AnchorKind,
  ObstacleBox,
  POWERUP_META,
  PowerUpType,
} from './types';

export interface HeroRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  rightHandTip: THREE.Object3D;
  leftHandTip: THREE.Object3D;
  shieldMesh: THREE.Mesh;
  speedAura: THREE.Mesh;
}

export function createHeroModel(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Calibrated PBR materials with clear roughness/metalness contrast
  const suitRed = new THREE.MeshStandardMaterial({
    color: 0xc21e2c,
    roughness: 0.44,
    metalness: 0.14,
  });
  const suitSlate = new THREE.MeshStandardMaterial({
    color: 0x172033,
    roughness: 0.68,
    metalness: 0.24,
  });
  const metalSilver = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.22,
    metalness: 0.88,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.65,
    roughness: 0.12,
    metalness: 0.1,
  });

  // 1. Torso (primary silhouette)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.74, 0.34), suitRed);
  torso.position.set(0, 0.18, 0);
  torso.castShadow = true;
  body.add(torso);

  // Chest harness / front & back emblem panels (secondary detail)
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.36), suitSlate);
  chestPlate.position.set(0, 0.26, 0);
  body.add(chestPlate);

  // Dynamic rear crimson chevron & web-cartridge pack (primary third-person read!)
  const backEmblemL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.06), suitRed);
  backEmblemL.position.set(-0.08, 0.29, 0.2);
  backEmblemL.rotation.z = -0.42;
  body.add(backEmblemL);
  const backEmblemR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.06), suitRed);
  backEmblemR.position.set(0.08, 0.29, 0.2);
  backEmblemR.rotation.z = 0.42;
  body.add(backEmblemR);
  const backCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), metalSilver);
  backCore.position.set(0, 0.24, 0.21);
  backCore.scale.set(1, 1.35, 0.45);
  body.add(backCore);

  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), metalSilver);
  emblem.position.set(0, 0.28, -0.2);
  emblem.scale.set(1.1, 1.4, 0.45);
  body.add(emblem);

  // Tapered hips / waist belt
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.24, 0.3), suitSlate);
  hips.position.set(0, -0.26, 0);
  body.add(hips);

  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.34), metalSilver);
  beltBuckle.position.set(0, -0.24, 0);
  body.add(beltBuckle);

  // 2. Head + Angular Visor Eyes
  const head = new THREE.Group();
  head.position.set(0, 0.74, 0);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), suitRed);
  skull.scale.set(0.95, 1.08, 1.04);
  skull.castShadow = true;
  head.add(skull);

  const eyeGeo = new THREE.BoxGeometry(0.12, 0.06, 0.08);
  const leftEye = new THREE.Mesh(eyeGeo, visorMat);
  leftEye.position.set(-0.085, 0.02, -0.21);
  leftEye.rotation.z = -0.22;
  head.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, visorMat);
  rightEye.position.set(0.085, 0.02, -0.21);
  rightEye.rotation.z = 0.22;
  head.add(rightEye);

  // 3. Arms + Brushed Metal Web-Shooters
  const buildArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.42, 0.44, 0);
    body.add(pivot);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), suitRed);
    pivot.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.38, 10), suitSlate);
    upper.position.set(0, -0.2, 0);
    pivot.add(upper);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.36, 10), suitRed);
    forearm.position.set(0, -0.52, -0.02);
    pivot.add(forearm);

    const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.086, 0.13, 12), metalSilver);
    gauntlet.position.set(0, -0.64, -0.02);
    pivot.add(gauntlet);

    const tip = new THREE.Object3D();
    tip.position.set(0, -0.74, -0.02);
    pivot.add(tip);

    return { pivot, tip };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 4. Legs + Sleek Acrobat Boots
  const buildLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.16, -0.34, 0);
    body.add(pivot);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.092, 0.46, 10), suitSlate);
    thigh.position.set(0, -0.24, 0);
    pivot.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.072, 0.44, 10), suitRed);
    shin.position.set(0, -0.64, 0.02);
    pivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.28), suitSlate);
    boot.position.set(0, -0.86, -0.06);
    pivot.add(boot);

    return pivot;
  };

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);

  // 5. Energy Shield Bubble (shown when Shield power-up is active)
  const shieldMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.45, 2),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
      wireframe: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // Subtle wireframe shell over shield for unmistakable readability
  const shieldCage = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.49, 1),
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.42,
      wireframe: true,
      depthWrite: false,
    }),
  );
  shieldMesh.add(shieldCage);

  // 6. Speed / Super-Swing slipstream cone
  const speedAura = new THREE.Mesh(
    new THREE.ConeGeometry(1.35, 3.2, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  speedAura.rotation.x = Math.PI / 2;
  speedAura.position.z = 0.2;
  speedAura.visible = false;
  root.add(speedAura);

  return {
    root,
    body,
    head,
    leftArmPivot: leftArm.pivot,
    rightArmPivot: rightArm.pivot,
    leftLegPivot,
    rightLegPivot,
    rightHandTip: rightArm.tip,
    leftHandTip: leftArm.tip,
    shieldMesh,
    speedAura,
  };
}

// ---------------------------------------------------------------------------
// Shared immutable geometries & materials (flagged so chunk eviction / pool
// teardown never disposes them while active meshes reference them).
// ---------------------------------------------------------------------------
function markShared<T extends THREE.BufferGeometry | THREE.Material>(obj: T): T {
  obj.userData.sharedResource = true;
  return obj;
}

interface SharedModelAssets {
  // Unit & reusable primitives
  unitBox: THREE.BoxGeometry;
  unitCyl6: THREE.CylinderGeometry;
  unitCyl8: THREE.CylinderGeometry;
  unitCyl10: THREE.CylinderGeometry;
  unitCyl12: THREE.CylinderGeometry;
  unitCyl14: THREE.CylinderGeometry;
  unitSphere6: THREE.SphereGeometry;
  unitSphere10: THREE.SphereGeometry;
  unitSphere12: THREE.SphereGeometry;
  unitOcta0: THREE.OctahedronGeometry;
  unitOcta1: THREE.OctahedronGeometry;
  unitCone10: THREE.ConeGeometry;
  unitCone12Open: THREE.ConeGeometry;
  // Specific rings/cylinders
  anchorCollarGeo: THREE.TorusGeometry;
  anchorRingGeo: THREE.TorusGeometry;
  craneHookArcGeo: THREE.TorusGeometry;
  droneHullGeo: THREE.CylinderGeometry;
  droneBrassBandGeo: THREE.TorusGeometry;
  droneNeonRingGeo: THREE.TorusGeometry;
  droneLensGeo: THREE.CylinderGeometry;
  droneHubGeo: THREE.CylinderGeometry;
  wireBellGeo: THREE.CylinderGeometry;
  missileBodyGeo: THREE.CylinderGeometry;
  missileRingGeo: THREE.CylinderGeometry;
  missileNoseGeo: THREE.ConeGeometry;
  missilePlumeGeo: THREE.ConeGeometry;
  puRing1Geo: THREE.TorusGeometry;
  puRing2Geo: THREE.TorusGeometry;
  // Materials
  steelMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  anchorRingMat: THREE.MeshBasicMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  agedBrass: THREE.MeshStandardMaterial;
  bulbMat: THREE.MeshBasicMaterial;
  neonAmber: THREE.MeshBasicMaterial;
  neonCyan: THREE.MeshBasicMaterial;
  neonCoral: THREE.MeshBasicMaterial;
  neonMint: THREE.MeshBasicMaterial;
  neonCrimson: THREE.MeshBasicMaterial;
  craneCabMat: THREE.MeshStandardMaterial;
  craneWinMat: THREE.MeshStandardMaterial;
  redBeaconMat: THREE.MeshBasicMaterial;
  amberBeaconMat: THREE.MeshBasicMaterial;
  droneHullMat: THREE.MeshStandardMaterial;
  droneDomeMat: THREE.MeshStandardMaterial;
  rotorMat: THREE.MeshBasicMaterial;
  searchConeMat: THREE.MeshBasicMaterial;
  gantryDefaultMat: THREE.MeshStandardMaterial;
  wireMat: THREE.MeshStandardMaterial;
  ceramicMat: THREE.MeshStandardMaterial;
  markerRedMat: THREE.MeshStandardMaterial;
  markerAmberMat: THREE.MeshStandardMaterial;
  bridgeGlassMat: THREE.MeshStandardMaterial;
  portalWallMat: THREE.MeshStandardMaterial;
  signDefaultMat: THREE.MeshStandardMaterial;
  missileBodyMat: THREE.MeshStandardMaterial;
  missileRedMat: THREE.MeshStandardMaterial;
  missilePlumeMat: THREE.MeshBasicMaterial;
  puFrameMat: THREE.MeshStandardMaterial;
  puCoreMats: Map<PowerUpType, THREE.MeshStandardMaterial>;
  gantryTexMats: WeakMap<THREE.Texture, THREE.MeshStandardMaterial>;
  vintageTexMats: WeakMap<THREE.Texture, THREE.MeshStandardMaterial>;
}

let _shared: SharedModelAssets | null = null;

function getSharedAssets(): SharedModelAssets {
  if (_shared) return _shared;
  const puCoreMats = new Map<PowerUpType, THREE.MeshStandardMaterial>();
  (Object.keys(POWERUP_META) as PowerUpType[]).forEach((t) => {
    const hex = POWERUP_META[t].hex;
    puCoreMats.set(
      t,
      markShared(
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.55,
          roughness: 0.22,
          metalness: 0.35,
        }),
      ),
    );
  });

  _shared = {
    unitBox: markShared(new THREE.BoxGeometry(1, 1, 1)),
    unitCyl6: markShared(new THREE.CylinderGeometry(1, 1, 1, 6)),
    unitCyl8: markShared(new THREE.CylinderGeometry(1, 1, 1, 8)),
    unitCyl10: markShared(new THREE.CylinderGeometry(1, 1, 1, 10)),
    unitCyl12: markShared(new THREE.CylinderGeometry(1, 1, 1, 12)),
    unitCyl14: markShared(new THREE.CylinderGeometry(1, 1, 1, 14)),
    unitSphere6: markShared(new THREE.SphereGeometry(1, 8, 8)),
    unitSphere10: markShared(new THREE.SphereGeometry(1, 10, 8)),
    unitSphere12: markShared(new THREE.SphereGeometry(1, 12, 10)),
    unitOcta0: markShared(new THREE.OctahedronGeometry(1, 0)),
    unitOcta1: markShared(new THREE.OctahedronGeometry(1, 1)),
    unitCone10: markShared(new THREE.ConeGeometry(1, 1, 10)),
    unitCone12Open: markShared(new THREE.ConeGeometry(1, 1, 12, 1, true)),

    anchorCollarGeo: markShared(new THREE.TorusGeometry(0.88, 0.14, 10, 20)),
    anchorRingGeo: markShared(new THREE.TorusGeometry(1.35, 0.1, 8, 24)),
    craneHookArcGeo: markShared(new THREE.TorusGeometry(0.45, 0.12, 8, 12, Math.PI * 1.3)),
    droneHullGeo: markShared(new THREE.CylinderGeometry(1.15, 1.4, 0.85, 10)),
    droneBrassBandGeo: markShared(new THREE.TorusGeometry(1.36, 0.12, 8, 20)),
    droneNeonRingGeo: markShared(new THREE.TorusGeometry(1.52, 0.08, 8, 24)),
    droneLensGeo: markShared(new THREE.CylinderGeometry(0.62, 0.72, 0.55, 12)),
    droneHubGeo: markShared(new THREE.CylinderGeometry(0.2, 0.24, 0.26, 8)),
    wireBellGeo: markShared(new THREE.CylinderGeometry(0.45, 0.55, 0.25, 10)),
    missileBodyGeo: markShared(new THREE.CylinderGeometry(0.42, 0.48, 3.2, 12)),
    missileRingGeo: markShared(new THREE.CylinderGeometry(0.49, 0.49, 0.35, 12)),
    missileNoseGeo: markShared(new THREE.ConeGeometry(0.42, 1.35, 12)),
    missilePlumeGeo: markShared(new THREE.ConeGeometry(0.55, 2.8, 10)),
    puRing1Geo: markShared(new THREE.TorusGeometry(1.95, 0.17, 8, 24)),
    puRing2Geo: markShared(new THREE.TorusGeometry(2.28, 0.12, 8, 24)),

    steelMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 }),
    ),
    beaconMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.78,
        roughness: 0.22,
        metalness: 0.45,
      }),
    ),
    anchorRingMat: markShared(
      new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.55 }),
    ),
    darkSteel: markShared(
      new THREE.MeshStandardMaterial({ color: 0x263242, roughness: 0.52, metalness: 0.68 }),
    ),
    agedBrass: markShared(
      new THREE.MeshStandardMaterial({ color: 0xc29848, roughness: 0.36, metalness: 0.78 }),
    ),
    bulbMat: markShared(new THREE.MeshBasicMaterial({ color: 0xfff3c4 })),
    neonAmber: markShared(new THREE.MeshBasicMaterial({ color: 0xffb703 })),
    neonCyan: markShared(new THREE.MeshBasicMaterial({ color: 0x22d3ee })),
    neonCoral: markShared(new THREE.MeshBasicMaterial({ color: 0xff4d7e })),
    neonMint: markShared(new THREE.MeshBasicMaterial({ color: 0x00f5d4 })),
    neonCrimson: markShared(new THREE.MeshBasicMaterial({ color: 0xff3b5c })),
    craneCabMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.3 }),
    ),
    craneWinMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        emissive: 0x7dd3fc,
        emissiveIntensity: 0.35,
        roughness: 0.15,
      }),
    ),
    redBeaconMat: markShared(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
    amberBeaconMat: markShared(new THREE.MeshBasicMaterial({ color: 0xfbbf24 })),
    droneHullMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0x293548, roughness: 0.38, metalness: 0.72 }),
    ),
    droneDomeMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.15,
        roughness: 0.15,
      }),
    ),
    rotorMat: markShared(
      new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.68 }),
    ),
    searchConeMat: markShared(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
    gantryDefaultMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.48, metalness: 0.2 }),
    ),
    wireMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.95,
        roughness: 0.22,
      }),
    ),
    ceramicMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.32, metalness: 0.25 }),
    ),
    markerRedMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
    ),
    markerAmberMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }),
    ),
    bridgeGlassMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.28,
        roughness: 0.16,
        metalness: 0.4,
        transparent: true,
        opacity: 0.72,
      }),
    ),
    portalWallMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.58, metalness: 0.42 }),
    ),
    signDefaultMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0x6d1d24, roughness: 0.48, metalness: 0.2 }),
    ),
    missileBodyMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.8 }),
    ),
    missileRedMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xb91c1c,
        emissiveIntensity: 0.5,
        roughness: 0.35,
        metalness: 0.2,
      }),
    ),
    missilePlumeMat: markShared(
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 }),
    ),
    puFrameMat: markShared(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.78 }),
    ),
    puCoreMats,
    gantryTexMats: new WeakMap(),
    vintageTexMats: new WeakMap(),
  };
  return _shared;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0,
  s = getSharedAssets(),
): THREE.Mesh {
  const m = new THREE.Mesh(s.unitBox, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

export function createAnchorMesh(
  kind: AnchorKind,
  side: -1 | 0 | 1,
  anchorX: number,
  hazardMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const s = getSharedAssets();

  // Mounting hardware anchored cleanly into the skyscraper facade(s) with sleek silhouette
  if (side !== 0) {
    const wallX = side * 23.0; // embeds cleanly past CANYON_HALF_WIDTH (19) + max building setback (2.2)
    const armLen = Math.max(6, Math.abs(wallX - anchorX));
    const armCenterLocal = (wallX - anchorX) * 0.5;
    addBox(g, armLen, 0.28, 0.28, kind === 'crane' ? hazardMat : s.steelMat, armCenterLocal, 0.32, 0, s);

    const stayLen = armLen * 0.72;
    const stay = addBox(g, stayLen, 0.14, 0.14, s.steelMat, armCenterLocal + side * (armLen * 0.14), 1.4, 0, s);
    stay.rotation.z = side * 0.31;

    // Small collar clamp above anchor hub
    const clamp = new THREE.Mesh(s.unitCyl8, s.darkSteel);
    clamp.scale.set(0.14, 0.42, 0.14);
    clamp.position.set(0, 0.24, 0);
    g.add(clamp);
  } else {
    // Single sleek overhead tension cable spanning well past widened alley recesses
    const cable = new THREE.Mesh(s.unitCyl8, s.darkSteel);
    cable.rotation.z = Math.PI / 2;
    cable.scale.set(0.11, 76, 0.11);
    cable.position.set(-anchorX, 1.42, 0);
    g.add(cable);

    const hanger = new THREE.Mesh(s.unitCyl8, s.steelMat);
    hanger.scale.set(0.08, 1.42, 0.08);
    hanger.position.set(0, 0.71, 0);
    g.add(hanger);

    const yoke = addBox(g, 0.42, 0.22, 0.22, s.darkSteel, 0, 1.42, 0, s);
    yoke.castShadow = false;
  }

  // Diegetic golden grappling beacon sphere + collar ring
  const collar = new THREE.Mesh(s.anchorCollarGeo, s.steelMat);
  collar.rotation.x = Math.PI / 2;
  g.add(collar);

  const node = new THREE.Mesh(s.unitOcta1, s.beaconMat);
  node.scale.setScalar(0.62);
  node.name = 'anchorCore';
  g.add(node);

  const ring = new THREE.Mesh(s.anchorRingGeo, s.anchorRingMat);
  ring.name = 'anchorRing';
  g.add(ring);

  return g;
}

export function createObstacleMesh(
  obs: ObstacleBox,
  hazardMat: THREE.Material,
  vintageSignTex?: THREE.Texture,
  gantrySignTex?: THREE.Texture,
): THREE.Group {
  const g = new THREE.Group();
  const s = getSharedAssets();

  if (obs.kind === 'crane') {
    const w = obs.halfExtents.x * 2;
    const h = obs.halfExtents.y * 2;
    const d = obs.halfExtents.z * 2;
    const anchorSide = obs.center.x >= 0 ? 1 : -1;

    // Lattice twin chords + diagonal braces
    const topChord = addBox(g, w, 0.38, d * 0.9, hazardMat, 0, h * 0.38, 0, s);
    topChord.castShadow = true;

    addBox(g, w, 0.38, d * 0.9, s.darkSteel, 0, -h * 0.32, 0, s);

    // Subtle neon amber boom edge strips so crane height reads instantly against sky or night
    addBox(g, w, 0.14, 0.14, s.neonAmber, 0, h * 0.38, d * 0.48, s);
    addBox(g, w, 0.14, 0.14, s.neonAmber, 0, -h * 0.32, d * 0.48, s);

    const struts = Math.max(4, Math.floor(w / 2.6));
    for (let i = 0; i < struts; i++) {
      const sx = -w * 0.44 + (i / Math.max(1, struts - 1)) * w * 0.88;
      const brace = addBox(g, 0.24, h * 0.92, d * 0.68, s.darkSteel, sx, 0.03, 0, s);
      brace.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.52;
    }

    // Operator cab & red aviation warning beacon on outer end
    addBox(g, 2.1, 1.9, d * 1.15, s.craneCabMat, anchorSide * w * 0.34, 0.25, 0, s);
    addBox(g, 1.1, 0.85, d * 1.22, s.craneWinMat, anchorSide * w * 0.32, 0.4, 0, s);

    const beacon = new THREE.Mesh(s.unitSphere10, s.redBeaconMat);
    beacon.scale.setScalar(0.32);
    beacon.position.set(-anchorSide * w * 0.46, h * 0.62, 0);
    g.add(beacon);

    // Counterweight steel block on anchored edge + twin hoist cables + hook pulley
    const cableX = -anchorSide * w * 0.25;
    for (const cx of [-0.32, 0.32]) {
      const cable = new THREE.Mesh(s.unitCyl6, s.darkSteel);
      cable.scale.set(0.07, 3.8, 0.07);
      cable.position.set(cableX + cx, -2.2, 0);
      g.add(cable);
    }

    addBox(g, 1.55, 1.15, 1.15, hazardMat, cableX, -4.15, 0, s);

    const hookArc = new THREE.Mesh(s.craneHookArcGeo, s.agedBrass);
    hookArc.position.set(cableX, -4.95, 0);
    hookArc.rotation.z = Math.PI * 0.8;
    g.add(hookArc);
  } else if (obs.kind === 'drone') {
    // Retro-futuristic patrol quad-unit with brass trim, spotlight & spinning discs
    const hull = new THREE.Mesh(s.droneHullGeo, s.droneHullMat);
    hull.castShadow = true;
    g.add(hull);

    const brassBand = new THREE.Mesh(s.droneBrassBandGeo, s.agedBrass);
    brassBand.rotation.x = Math.PI / 2;
    brassBand.position.y = -0.15;
    g.add(brassBand);

    // Crisp neon crimson perimeter ring for instant moving-drone spotting
    const droneNeonRing = new THREE.Mesh(s.droneNeonRingGeo, s.neonCrimson);
    droneNeonRing.rotation.x = Math.PI / 2;
    droneNeonRing.position.y = 0.25;
    g.add(droneNeonRing);

    // Retro amber cyclops spotlight lens
    const lensHousing = new THREE.Mesh(s.droneLensGeo, s.darkSteel);
    lensHousing.rotation.x = Math.PI / 2;
    lensHousing.position.set(0, 0.06, 1.12);
    g.add(lensHousing);

    const dome = new THREE.Mesh(s.unitSphere12, s.droneDomeMat);
    dome.scale.setScalar(0.54);
    dome.position.set(0, 0.06, 1.3);
    g.add(dome);

    for (const [rx, rz] of [[-1.65, -0.85], [1.65, -0.85], [-1.65, 0.85], [1.65, 0.85]]) {
      addBox(g, 1.05, 0.18, 0.2, s.agedBrass, rx * 0.6, 0.14, rz * 0.6, s);
      const hub = new THREE.Mesh(s.droneHubGeo, s.darkSteel);
      hub.position.set(rx, 0.22, rz);
      g.add(hub);
      const prop = new THREE.Mesh(s.unitCyl14, s.rotorMat);
      prop.scale.set(0.68, 0.07, 0.68);
      prop.position.set(rx, 0.34, rz);
      prop.name = 'droneRotor';
      g.add(prop);
    }

    // Subtle sweeping warm searchlight cone downward
    const cone = new THREE.Mesh(s.unitCone12Open, s.searchConeMat);
    cone.scale.set(2.3, 5.4, 2.3);
    cone.position.y = -3.0;
    g.add(cone);
  } else if (obs.kind === 'gantry') {
    const w = obs.halfExtents.x * 2;
    // Ornate riveted steel arch truss
    addBox(g, w, 0.72, 1.5, s.darkSteel, 0, 1.65, 0, s);
    addBox(g, w, 0.42, 1.3, s.darkSteel, 0, 0.75, 0, s);

    // Vintage green enamel boulevard sign plaque with cached textured directional graphics
    let signMat: THREE.MeshStandardMaterial = s.gantryDefaultMat;
    if (gantrySignTex) {
      let cached = s.gantryTexMats.get(gantrySignTex);
      if (!cached) {
        cached = markShared(
          new THREE.MeshStandardMaterial({
            map: gantrySignTex,
            roughness: 0.42,
            metalness: 0.15,
            emissive: 0x0d9488,
            emissiveMap: gantrySignTex,
            emissiveIntensity: 0.16,
          }),
        );
        s.gantryTexMats.set(gantrySignTex, cached);
      }
      signMat = cached;
    }

    const signBoard = addBox(g, w * 0.84, 2.7, 0.52, signMat, 0, -0.32, 0, s);
    signBoard.castShadow = true;

    addBox(g, w * 0.87, 3.02, 0.36, s.agedBrass, 0, -0.32, -0.06, s);

    // Neon cyan clearance outline strips along gantry sign top & bottom edges
    addBox(g, w * 0.88, 0.14, 0.16, s.neonCyan, 0, 1.18, 0.32, s);
    addBox(g, w * 0.88, 0.14, 0.16, s.neonCyan, 0, -1.82, 0.32, s);

    // Pair of vintage overhanging gooseneck lamps illuminating sign
    for (const lx of [-w * 0.26, 0, w * 0.26]) {
      const hood = new THREE.Mesh(s.unitCone10, s.darkSteel);
      hood.scale.set(0.42, 0.36, 0.42);
      hood.position.set(lx, 1.3, 0.85);
      g.add(hood);
      const glow = new THREE.Mesh(s.unitSphere6, s.bulbMat);
      glow.scale.setScalar(0.18);
      glow.position.set(lx, 1.12, 0.85);
      g.add(glow);
    }

    // End amber caution lights
    for (const ex of [-w * 0.44, w * 0.44]) {
      const lamp = new THREE.Mesh(s.unitSphere10, s.amberBeaconMat);
      lamp.scale.setScalar(0.32);
      lamp.position.set(ex, 1.65, 0.8);
      g.add(lamp);
    }
  } else if (obs.kind === 'wire') {
    const w = obs.halfExtents.x * 2;

    // Upper tram support cable + lower energized line
    const cable1 = new THREE.Mesh(s.unitCyl8, s.darkSteel);
    cable1.scale.set(0.16, w, 0.16);
    cable1.rotation.z = Math.PI / 2;
    cable1.position.y = 0.55;
    g.add(cable1);

    const cable2 = new THREE.Mesh(s.unitCyl8, s.wireMat);
    cable2.scale.set(0.2, w, 0.2);
    cable2.rotation.z = Math.PI / 2;
    cable2.position.y = -0.25;
    g.add(cable2);

    // Ribbed copper/ceramic insulator stacks on both sides
    for (const sideX of [-w * 0.45, w * 0.45]) {
      for (let r = 0; r < 3; r++) {
        const bell = new THREE.Mesh(s.wireBellGeo, s.ceramicMat);
        bell.rotation.z = Math.PI / 2;
        bell.position.set(sideX + (sideX < 0 ? r * 0.55 : -r * 0.55), 0.15, 0);
        g.add(bell);
      }
    }

    // Retro aviation marker spheres & crackling spark diamonds
    for (let i = -3; i <= 3; i++) {
      if (i % 2 === 0) {
        const marker = new THREE.Mesh(
          s.unitSphere12,
          i === 0 ? s.markerRedMat : s.markerAmberMat,
        );
        marker.scale.setScalar(0.44);
        marker.position.set(i * 4.4, 0.55, 0);
        g.add(marker);
      }
      const spark = new THREE.Mesh(s.unitOcta0, s.wireMat);
      spark.scale.setScalar(0.42);
      spark.position.set(i * 4.2, -0.25, 0);
      spark.name = 'wireSpark';
      g.add(spark);
    }
  } else if (obs.kind === 'bridge') {
    const w = obs.halfExtents.x * 2;
    const h = obs.halfExtents.y * 2;
    const d = obs.halfExtents.z * 2;

    // Art-deco steel girder deck & upper cornice
    const deck = addBox(g, w, h * 0.48, d, s.darkSteel, 0, -h * 0.26, 0, s);
    deck.castShadow = true;

    addBox(g, w + 0.5, 0.45, d + 0.35, s.agedBrass, 0, h * 0.48, 0, s);

    // Warm lit interior glass walkway bays
    addBox(g, w * 0.96, h * 0.54, d * 0.84, s.bridgeGlassMat, 0, h * 0.18, 0, s);

    // Vertical art-deco steel window mullions
    const bays = Math.max(5, Math.floor(w / 3.2));
    for (let i = 0; i <= bays; i++) {
      const mx = -w * 0.47 + (i / bays) * w * 0.94;
      addBox(g, 0.28, h * 0.58, d * 0.94, s.darkSteel, mx, h * 0.18, 0, s);
    }

    addBox(g, w + 0.2, 0.28, d + 0.22, s.agedBrass, 0, -h * 0.48, 0, s);

    // Crisp neon mint roofline & amber lower clearance bars on skybridges
    addBox(g, w + 0.4, 0.15, 0.16, s.neonMint, 0, h * 0.48, d * 0.5 + 0.18, s);
    addBox(g, w + 0.4, 0.15, 0.16, s.neonAmber, 0, -h * 0.48, d * 0.5 + 0.18, s);
  } else if (obs.kind === 'portal' && obs.portalHole) {
    // Giant architectural sky-wall with an open illuminated center aperture!
    const ow = obs.halfExtents.x * 2;
    const oh = obs.halfExtents.y * 2;
    const d = obs.halfExtents.z * 2;
    const hw = obs.portalHole.halfW;
    const hh = obs.portalHole.halfH;

    const sideW = Math.max(2, obs.halfExtents.x - hw);
    addBox(g, sideW, oh, d, s.portalWallMat, -(hw + sideW * 0.5), 0, 0, s);
    addBox(g, sideW, oh, d, s.portalWallMat, hw + sideW * 0.5, 0, 0, s);

    const topH = Math.max(2, obs.halfExtents.y - hh);
    addBox(g, hw * 2, topH, d, s.portalWallMat, 0, hh + topH * 0.5, 0, s);

    const botH = Math.max(2, obs.halfExtents.y - hh);
    addBox(g, hw * 2, botH, d, s.portalWallMat, 0, -(hh + botH * 0.5), 0, s);

    // Bright dual neon-cyan & gold frame wrapping the giant hole so target reads from far down the avenue
    for (const fz of [d * 0.5 + 0.14, -(d * 0.5 + 0.14)]) {
      addBox(g, hw * 2 + 0.8, 0.42, 0.25, s.neonCyan, 0, hh + 0.18, fz, s);
      addBox(g, hw * 2 + 0.8, 0.42, 0.25, s.neonCyan, 0, -(hh + 0.18), fz, s);
      addBox(g, 0.42, hh * 2 + 0.6, 0.25, s.neonAmber, -(hw + 0.18), 0, fz, s);
      addBox(g, 0.42, hh * 2 + 0.6, 0.25, s.neonAmber, hw + 0.18, 0, fz, s);
    }

    // Diagonal inner hazard corner gussets guiding eyes straight to center
    for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const gusset = addBox(g, 1.9, 0.26, d + 0.18, hazardMat, sx * (hw - 0.6), sy * (hh - 0.6), 0, s);
      gusset.rotation.z = sx * sy * -Math.PI * 0.25;
    }
    // Keep outer silhouette crisp
    addBox(g, ow, 0.45, d + 0.4, s.agedBrass, 0, obs.halfExtents.y - 0.2, 0, s);
  } else {
    // Vintage Marquee Sign Obstacle (replaces the plain big red block!)
    const w = obs.halfExtents.x * 2;
    const h = obs.halfExtents.y * 2;

    let faceMat: THREE.MeshStandardMaterial = s.signDefaultMat;
    if (vintageSignTex) {
      let cached = s.vintageTexMats.get(vintageSignTex);
      if (!cached) {
        cached = markShared(
          new THREE.MeshStandardMaterial({
            map: vintageSignTex,
            roughness: 0.45,
            metalness: 0.14,
            emissive: 0xffe4b5,
            emissiveMap: vintageSignTex,
            emissiveIntensity: 0.18,
          }),
        );
        s.vintageTexMats.set(vintageSignTex, cached);
      }
      faceMat = cached;
    }

    // Thick enameled vintage sign cabinet
    const cabinet = addBox(g, w, h, 0.78, [
      s.darkSteel,
      s.darkSteel,
      s.darkSteel,
      s.darkSteel,
      faceMat,
      faceMat,
    ], 0, 0, 0, s);
    cabinet.castShadow = true;

    // Outer antique brass art-deco frame border
    addBox(g, w + 0.65, 0.38, 1.0, s.agedBrass, 0, h * 0.5 + 0.12, 0, s);
    addBox(g, w + 0.65, 0.38, 1.0, s.agedBrass, 0, -h * 0.5 - 0.12, 0, s);
    addBox(g, 0.38, h + 0.62, 1.0, s.agedBrass, -w * 0.5 - 0.12, 0, 0, s);
    addBox(g, 0.38, h + 0.62, 1.0, s.agedBrass, w * 0.5 + 0.12, 0, 0, s);

    // Crisp neon coral inner marquee tube edging both front & back faces
    for (const faceZ of [0.46, -0.46]) {
      addBox(g, w + 0.2, 0.11, 0.11, s.neonCoral, 0, h * 0.5 - 0.02, faceZ, s);
      addBox(g, w + 0.2, 0.11, 0.11, s.neonCoral, 0, -h * 0.5 + 0.02, faceZ, s);
      addBox(g, 0.11, h + 0.1, 0.11, s.neonCoral, -w * 0.5 + 0.02, 0, faceZ, s);
      addBox(g, 0.11, h + 0.1, 0.11, s.neonCoral, w * 0.5 - 0.02, 0, faceZ, s);
    }

    // Warm marquee light bulbs along top & bottom rails
    const bulbCount = Math.max(5, Math.min(9, Math.floor(w / 1.5)));
    for (let i = 0; i < bulbCount; i++) {
      const bx = -w * 0.44 + (i / Math.max(1, bulbCount - 1)) * w * 0.88;
      const bTop = new THREE.Mesh(s.unitSphere6, s.bulbMat);
      bTop.scale.setScalar(0.14);
      bTop.position.set(bx, h * 0.5 + 0.14, 0.52);
      g.add(bTop);
      const bBot = new THREE.Mesh(s.unitSphere6, s.bulbMat);
      bBot.scale.setScalar(0.14);
      bBot.position.set(bx, -h * 0.5 - 0.14, 0.52);
      g.add(bBot);
    }

    // Industrial steel rear truss legs
    for (const sx of [-w * 0.32, w * 0.32]) {
      addBox(g, 0.36, h * 0.55, 0.36, s.darkSteel, sx, -h * 0.68, -0.35, s);
    }
  }

  g.position.set(obs.center.x, obs.center.y, obs.center.z);
  return g;
}

export function createMissileMesh(): THREE.Group {
  const g = new THREE.Group();
  const s = getSharedAssets();

  // Missile points forward toward -Z
  const fuselage = new THREE.Mesh(s.missileBodyGeo, s.missileBodyMat);
  fuselage.rotation.x = Math.PI / 2;
  g.add(fuselage);

  const nose = new THREE.Mesh(s.missileNoseGeo, s.missileRedMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -2.25;
  g.add(nose);

  const ring = new THREE.Mesh(s.missileRingGeo, s.missileRedMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.z = -0.8;
  g.add(ring);

  // Delta fins
  const finH = addBox(g, 1.75, 0.12, 0.9, s.missileRedMat, 0, 0, 1.1, s);
  void finH;
  const finV = addBox(g, 1.75, 0.12, 0.9, s.missileRedMat, 0, 0, 1.1, s);
  finV.rotation.z = Math.PI / 2;

  // Bright exhaust plume cone
  const plume = new THREE.Mesh(s.missilePlumeGeo, s.missilePlumeMat);
  plume.rotation.x = Math.PI / 2;
  plume.position.z = 2.95;
  plume.name = 'missilePlume';
  g.add(plume);

  return g;
}

let _coinFaceGeo: THREE.CylinderGeometry | null = null;
let _coinRimGeo: THREE.TorusGeometry | null = null;
let _coinFaceMat: THREE.MeshStandardMaterial | null = null;
let _coinRimMat: THREE.MeshStandardMaterial | null = null;

export function createCoinMesh(): THREE.Group {
  if (!_coinFaceGeo) {
    _coinFaceGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.16, 14);
    _coinFaceGeo.rotateX(Math.PI / 2);
    _coinFaceGeo.userData.sharedResource = true;
  }
  if (!_coinRimGeo) {
    _coinRimGeo = new THREE.TorusGeometry(0.66, 0.11, 6, 16);
    _coinRimGeo.userData.sharedResource = true;
  }
  if (!_coinFaceMat) {
    _coinFaceMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xd97706,
      emissiveIntensity: 0.28,
      roughness: 0.22,
      metalness: 0.9,
    });
    _coinFaceMat.userData.sharedResource = true;
  }
  if (!_coinRimMat) {
    _coinRimMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x92400e,
      emissiveIntensity: 0.18,
      roughness: 0.28,
      metalness: 0.95,
    });
    _coinRimMat.userData.sharedResource = true;
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(_coinFaceGeo, _coinFaceMat));
  g.add(new THREE.Mesh(_coinRimGeo, _coinRimMat));
  return g;
}

export function createPowerUpMesh(type: PowerUpType): THREE.Group {
  const s = getSharedAssets();
  const g = new THREE.Group();
  const coreMat = s.puCoreMats.get(type) ?? s.puFrameMat;

  // Larger beveled glowing power-up crate core so it's unmistakable and easy to spot & grab
  addBox(g, 2.15, 2.15, 2.15, coreMat, 0, 0, 0, s);

  // Outer glowing corner frame rings
  const ring1 = new THREE.Mesh(s.puRing1Geo, s.puFrameMat);
  ring1.name = 'puRing';
  g.add(ring1);

  const ring2 = new THREE.Mesh(s.puRing2Geo, coreMat);
  ring2.rotation.x = Math.PI / 2;
  ring2.name = 'puRing2';
  g.add(ring2);

  return g;
}
