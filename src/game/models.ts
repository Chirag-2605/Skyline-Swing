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

export function createAnchorMesh(
  kind: AnchorKind,
  side: -1 | 0 | 1,
  anchorX: number,
  hazardMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.72,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.78,
    roughness: 0.22,
    metalness: 0.45,
  });

  // Mounting arm anchored cleanly into the skyscraper facade(s) with zero floating ends
  if (side !== 0) {
    const wallX = side * 23.0; // embeds cleanly past CANYON_HALF_WIDTH (19) + max building setback (2.2)
    const armLen = Math.max(6, Math.abs(wallX - anchorX));
    const armCenterLocal = (wallX - anchorX) * 0.5;
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(armLen, 0.58, 0.58),
      kind === 'crane' ? hazardMat : steelMat,
    );
    arm.position.set(armCenterLocal, 0.35, 0);
    g.add(arm);

    const braceLen = armLen * 0.7;
    const brace = new THREE.Mesh(new THREE.BoxGeometry(braceLen, 0.28, 0.28), steelMat);
    brace.position.set(armCenterLocal + side * (armLen * 0.14), 1.45, 0);
    brace.rotation.z = side * 0.32;
    g.add(brace);
  } else {
    // Overhead truss bar centered at world x=0 spanning cleanly into both canyon walls
    const spanWidth = 50;
    const spanBar = new THREE.Mesh(new THREE.BoxGeometry(spanWidth, 0.72, 0.72), steelMat);
    spanBar.position.set(-anchorX, 1.38, 0);
    g.add(spanBar);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.45, 8), steelMat);
    stem.position.set(0, 0.72, 0);
    g.add(stem);
  }

  // Diegetic golden grappling beacon sphere + collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.14, 10, 20), steelMat);
  collar.rotation.x = Math.PI / 2;
  g.add(collar);

  const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), beaconMat);
  node.name = 'anchorCore';
  g.add(node);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.1, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.55 }),
  );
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
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x263242,
    roughness: 0.52,
    metalness: 0.68,
  });
  const agedBrass = new THREE.MeshStandardMaterial({
    color: 0xc29848,
    roughness: 0.36,
    metalness: 0.78,
  });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const neonAmber = new THREE.MeshBasicMaterial({ color: 0xffb703 });
  const neonCyan = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const neonCoral = new THREE.MeshBasicMaterial({ color: 0xff4d7e });
  const neonMint = new THREE.MeshBasicMaterial({ color: 0x00f5d4 });
  const neonCrimson = new THREE.MeshBasicMaterial({ color: 0xff3b5c });

  if (obs.kind === 'crane') {
    const w = obs.halfExtents.x * 2;
    const h = obs.halfExtents.y * 2;
    const d = obs.halfExtents.z * 2;
    const anchorSide = obs.center.x >= 0 ? 1 : -1;

    // Lattice twin chords + diagonal braces
    const topChord = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, d * 0.9), hazardMat);
    topChord.position.y = h * 0.38;
    topChord.castShadow = true;
    g.add(topChord);

    const bottomChord = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, d * 0.9), darkSteel);
    bottomChord.position.y = -h * 0.32;
    g.add(bottomChord);

    // Subtle neon amber boom edge strips so crane height reads instantly against sky or night
    const craneNeonTop = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), neonAmber);
    craneNeonTop.position.set(0, h * 0.38, d * 0.48);
    g.add(craneNeonTop);
    const craneNeonBot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), neonAmber);
    craneNeonBot.position.set(0, -h * 0.32, d * 0.48);
    g.add(craneNeonBot);

    const struts = Math.max(4, Math.floor(w / 2.6));
    for (let i = 0; i < struts; i++) {
      const sx = -w * 0.44 + (i / Math.max(1, struts - 1)) * w * 0.88;
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.24, h * 0.92, d * 0.68), darkSteel);
      brace.position.set(sx, 0.03, 0);
      brace.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.52;
      g.add(brace);
    }

    // Operator cab & red aviation warning beacon on outer end
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.9, d * 1.15),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.3 }),
    );
    cab.position.set(anchorSide * w * 0.34, 0.25, 0);
    g.add(cab);

    const cabWin = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.85, d * 1.22),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x7dd3fc, emissiveIntensity: 0.35, roughness: 0.15 }),
    );
    cabWin.position.set(anchorSide * w * 0.32, 0.4, 0);
    g.add(cabWin);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );
    beacon.position.set(-anchorSide * w * 0.46, h * 0.62, 0);
    g.add(beacon);

    // Counterweight steel block on anchored edge + twin hoist cables + hook pulley
    const cableX = -anchorSide * w * 0.25;
    for (const cx of [-0.32, 0.32]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.8, 6), darkSteel);
      cable.position.set(cableX + cx, -2.2, 0);
      g.add(cable);
    }

    const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.15, 1.15), hazardMat);
    hookBlock.position.set(cableX, -4.15, 0);
    g.add(hookBlock);

    const hookArc = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.12, 8, 12, Math.PI * 1.3), agedBrass);
    hookArc.position.set(cableX, -4.95, 0);
    hookArc.rotation.z = Math.PI * 0.8;
    g.add(hookArc);
  } else if (obs.kind === 'drone') {
    // Retro-futuristic patrol quad-unit with brass trim, spotlight & spinning discs
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.4, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: 0x293548, roughness: 0.38, metalness: 0.72 }),
    );
    hull.castShadow = true;
    g.add(hull);

    const brassBand = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.12, 8, 20),
      agedBrass,
    );
    brassBand.rotation.x = Math.PI / 2;
    brassBand.position.y = -0.15;
    g.add(brassBand);

    // Crisp neon crimson perimeter ring for instant moving-drone spotting
    const droneNeonRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.08, 8, 24),
      neonCrimson,
    );
    droneNeonRing.rotation.x = Math.PI / 2;
    droneNeonRing.position.y = 0.25;
    g.add(droneNeonRing);

    // Retro amber cyclops spotlight lens
    const lensHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.72, 0.55, 12),
      darkSteel,
    );
    lensHousing.rotation.x = Math.PI / 2;
    lensHousing.position.set(0, 0.06, 1.12);
    g.add(lensHousing);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.15,
        roughness: 0.15,
      }),
    );
    dome.position.set(0, 0.06, 1.3);
    g.add(dome);

    const rotorMat = new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.68 });
    for (const [rx, rz] of [[-1.65, -0.85], [1.65, -0.85], [-1.65, 0.85], [1.65, 0.85]]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.18, 0.2), agedBrass);
      arm.position.set(rx * 0.6, 0.14, rz * 0.6);
      g.add(arm);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.26, 8), darkSteel);
      hub.position.set(rx, 0.22, rz);
      g.add(hub);
      const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.07, 14), rotorMat);
      prop.position.set(rx, 0.34, rz);
      prop.name = 'droneRotor';
      g.add(prop);
    }

    // Subtle sweeping warm searchlight cone downward
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(2.3, 5.4, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    cone.position.y = -3.0;
    g.add(cone);
  } else if (obs.kind === 'gantry') {
    const w = obs.halfExtents.x * 2;
    // Ornate riveted steel arch truss
    const topTruss = new THREE.Mesh(new THREE.BoxGeometry(w, 0.72, 1.5), darkSteel);
    topTruss.position.y = 1.65;
    g.add(topTruss);

    const botTruss = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, 1.3), darkSteel);
    botTruss.position.y = 0.75;
    g.add(botTruss);

    // Vintage green enamel boulevard sign plaque with textured directional graphics
    const signMat = gantrySignTex
      ? new THREE.MeshStandardMaterial({
          map: gantrySignTex,
          roughness: 0.42,
          metalness: 0.15,
          emissive: 0x0d9488,
          emissiveMap: gantrySignTex,
          emissiveIntensity: 0.16,
        })
      : new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.48, metalness: 0.2 });

    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 2.7, 0.52), signMat);
    signBoard.position.y = -0.32;
    signBoard.castShadow = true;
    g.add(signBoard);

    const brassFrame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.87, 3.02, 0.36), agedBrass);
    brassFrame.position.set(0, -0.32, -0.06);
    g.add(brassFrame);

    // Neon cyan clearance outline strips along gantry sign top & bottom edges
    const gantryNeonTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.14, 0.16), neonCyan);
    gantryNeonTop.position.set(0, 1.18, 0.32);
    g.add(gantryNeonTop);
    const gantryNeonBot = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.14, 0.16), neonCyan);
    gantryNeonBot.position.set(0, -1.82, 0.32);
    g.add(gantryNeonBot);

    // Pair of vintage overhanging gooseneck lamps illuminating sign
    for (const lx of [-w * 0.26, 0, w * 0.26]) {
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.36, 10), darkSteel);
      hood.position.set(lx, 1.3, 0.85);
      g.add(hood);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), bulbMat);
      glow.position.set(lx, 1.12, 0.85);
      g.add(glow);
    }

    // End amber caution lights
    for (const ex of [-w * 0.44, w * 0.44]) {
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
      );
      lamp.position.set(ex, 1.65, 0.8);
      g.add(lamp);
    }
  } else if (obs.kind === 'wire') {
    const w = obs.halfExtents.x * 2;
    const wireMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.95,
      roughness: 0.22,
    });
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.32,
      metalness: 0.25,
    });

    // Upper tram support cable + lower energized line
    const cable1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, w, 8), darkSteel);
    cable1.rotation.z = Math.PI / 2;
    cable1.position.y = 0.55;
    g.add(cable1);

    const cable2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, w, 8), wireMat);
    cable2.rotation.z = Math.PI / 2;
    cable2.position.y = -0.25;
    g.add(cable2);

    // Ribbed copper/ceramic insulator stacks on both sides
    for (const sideX of [-w * 0.45, w * 0.45]) {
      for (let r = 0; r < 3; r++) {
        const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.25, 10), ceramicMat);
        bell.rotation.z = Math.PI / 2;
        bell.position.set(sideX + (sideX < 0 ? r * 0.55 : -r * 0.55), 0.15, 0);
        g.add(bell);
      }
    }

    // Retro aviation marker spheres & crackling spark diamonds
    for (let i = -3; i <= 3; i++) {
      if (i % 2 === 0) {
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(0.44, 12, 10),
          new THREE.MeshStandardMaterial({ color: i === 0 ? 0xef4444 : 0xf59e0b, roughness: 0.4 }),
        );
        marker.position.set(i * 4.4, 0.55, 0);
        g.add(marker);
      }
      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), wireMat);
      spark.position.set(i * 4.2, -0.25, 0);
      spark.name = 'wireSpark';
      g.add(spark);
    }
  } else if (obs.kind === 'bridge') {
    const w = obs.halfExtents.x * 2;
    const h = obs.halfExtents.y * 2;
    const d = obs.halfExtents.z * 2;

    // Art-deco steel girder deck & upper cornice
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(w, h * 0.48, d),
      darkSteel,
    );
    deck.position.y = -h * 0.26;
    deck.castShadow = true;
    g.add(deck);

    const roofCornice = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.45, d + 0.35),
      agedBrass,
    );
    roofCornice.position.y = h * 0.48;
    g.add(roofCornice);

    // Warm lit interior glass walkway bays
    const glassWall = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.96, h * 0.54, d * 0.84),
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.28,
        roughness: 0.16,
        metalness: 0.4,
        transparent: true,
        opacity: 0.72,
      }),
    );
    glassWall.position.y = h * 0.18;
    g.add(glassWall);

    // Vertical art-deco steel window mullions
    const bays = Math.max(5, Math.floor(w / 3.2));
    for (let i = 0; i <= bays; i++) {
      const mx = -w * 0.47 + (i / bays) * w * 0.94;
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.28, h * 0.58, d * 0.94), darkSteel);
      mullion.position.set(mx, h * 0.18, 0);
      g.add(mullion);
    }

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.28, d + 0.22), agedBrass);
    trim.position.y = -h * 0.48;
    g.add(trim);

    // Crisp neon mint roofline & amber lower clearance bars on skybridges
    const bridgeNeonTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.15, 0.16), neonMint);
    bridgeNeonTop.position.set(0, h * 0.48, d * 0.5 + 0.18);
    g.add(bridgeNeonTop);
    const bridgeNeonBot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.15, 0.16), neonAmber);
    bridgeNeonBot.position.set(0, -h * 0.48, d * 0.5 + 0.18);
    g.add(bridgeNeonBot);
  } else if (obs.kind === 'portal' && obs.portalHole) {
    // Giant architectural sky-wall with an open illuminated center aperture!
    const ow = obs.halfExtents.x * 2;
    const oh = obs.halfExtents.y * 2;
    const d = obs.halfExtents.z * 2;
    const hw = obs.portalHole.halfW;
    const hh = obs.portalHole.halfH;
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.58,
      metalness: 0.42,
    });

    const sideW = Math.max(2, obs.halfExtents.x - hw);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(sideW, oh, d), wallMat);
    leftWall.position.set(-(hw + sideW * 0.5), 0, 0);
    g.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(sideW, oh, d), wallMat);
    rightWall.position.set(hw + sideW * 0.5, 0, 0);
    g.add(rightWall);

    const topH = Math.max(2, obs.halfExtents.y - hh);
    const topWall = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, topH, d), wallMat);
    topWall.position.set(0, hh + topH * 0.5, 0);
    g.add(topWall);

    const botH = Math.max(2, obs.halfExtents.y - hh);
    const botWall = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, botH, d), wallMat);
    botWall.position.set(0, -(hh + botH * 0.5), 0);
    g.add(botWall);

    // Bright dual neon-cyan & gold frame wrapping the giant hole so target reads from far down the avenue
    for (const fz of [d * 0.5 + 0.14, -(d * 0.5 + 0.14)]) {
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.8, 0.42, 0.25), neonCyan);
      topBar.position.set(0, hh + 0.18, fz);
      g.add(topBar);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.8, 0.42, 0.25), neonCyan);
      botBar.position.set(0, -(hh + 0.18), fz);
      g.add(botBar);
      const lBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, hh * 2 + 0.6, 0.25), neonAmber);
      lBar.position.set(-(hw + 0.18), 0, fz);
      g.add(lBar);
      const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, hh * 2 + 0.6, 0.25), neonAmber);
      rBar.position.set(hw + 0.18, 0, fz);
      g.add(rBar);
    }

    // Diagonal inner hazard corner gussets guiding eyes straight to center
    for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const gusset = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.26, d + 0.18), hazardMat);
      gusset.position.set(sx * (hw - 0.6), sy * (hh - 0.6), 0);
      gusset.rotation.z = sx * sy * -Math.PI * 0.25;
      g.add(gusset);
    }
    // Keep outer silhouette crisp
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(ow, 0.45, d + 0.4), agedBrass);
    topCap.position.y = obs.halfExtents.y - 0.2;
    g.add(topCap);
  } else {
    // Vintage Marquee Sign Obstacle (replaces the plain big red block!)
    const w = obs.halfExtents.x * 2;
    const h = obs.halfExtents.y * 2;

    const faceMat = vintageSignTex
      ? new THREE.MeshStandardMaterial({
          map: vintageSignTex,
          roughness: 0.45,
          metalness: 0.14,
          emissive: 0xffe4b5,
          emissiveMap: vintageSignTex,
          emissiveIntensity: 0.18,
        })
      : new THREE.MeshStandardMaterial({ color: 0x6d1d24, roughness: 0.48, metalness: 0.2 });

    // Thick enameled vintage sign cabinet
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.78), [
      darkSteel,
      darkSteel,
      darkSteel,
      darkSteel,
      faceMat,
      faceMat,
    ]);
    cabinet.castShadow = true;
    g.add(cabinet);

    // Outer antique brass art-deco frame border
    const frameH = new THREE.Mesh(new THREE.BoxGeometry(w + 0.65, 0.38, 1.0), agedBrass);
    const topFrame = frameH.clone();
    topFrame.position.y = h * 0.5 + 0.12;
    g.add(topFrame);
    const botFrame = frameH.clone();
    botFrame.position.y = -h * 0.5 - 0.12;
    g.add(botFrame);

    const frameV = new THREE.Mesh(new THREE.BoxGeometry(0.38, h + 0.62, 1.0), agedBrass);
    const leftFrame = frameV.clone();
    leftFrame.position.x = -w * 0.5 - 0.12;
    g.add(leftFrame);
    const rightFrame = frameV.clone();
    rightFrame.position.x = w * 0.5 + 0.12;
    g.add(rightFrame);

    // Crisp neon coral inner marquee tube edging both front & back faces
    for (const faceZ of [0.46, -0.46]) {
      const nt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.11, 0.11), neonCoral);
      nt.position.set(0, h * 0.5 - 0.02, faceZ);
      g.add(nt);
      const nb = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.11, 0.11), neonCoral);
      nb.position.set(0, -h * 0.5 + 0.02, faceZ);
      g.add(nb);
      const nl = new THREE.Mesh(new THREE.BoxGeometry(0.11, h + 0.1, 0.11), neonCoral);
      nl.position.set(-w * 0.5 + 0.02, 0, faceZ);
      g.add(nl);
      const nr = new THREE.Mesh(new THREE.BoxGeometry(0.11, h + 0.1, 0.11), neonCoral);
      nr.position.set(w * 0.5 - 0.02, 0, faceZ);
      g.add(nr);
    }

    // Warm marquee light bulbs along top & bottom rails
    const bulbCount = Math.max(5, Math.min(9, Math.floor(w / 1.5)));
    for (let i = 0; i < bulbCount; i++) {
      const bx = -w * 0.44 + (i / Math.max(1, bulbCount - 1)) * w * 0.88;
      const bTop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), bulbMat);
      bTop.position.set(bx, h * 0.5 + 0.14, 0.52);
      g.add(bTop);
      const bBot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), bulbMat);
      bBot.position.set(bx, -h * 0.5 - 0.14, 0.52);
      g.add(bBot);
    }

    // Industrial steel rear truss legs
    for (const sx of [-w * 0.32, w * 0.32]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.36, h * 0.55, 0.36), darkSteel);
      leg.position.set(sx, -h * 0.68, -0.35);
      g.add(leg);
    }
  }

  g.position.set(obs.center.x, obs.center.y, obs.center.z);
  return g;
}

export function createMissileMesh(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.8,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.5,
    roughness: 0.35,
    metalness: 0.2,
  });

  // Missile points forward toward -Z
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 3.2, 12), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  g.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.35, 12), redMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -2.25;
  g.add(nose);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.35, 12), redMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.z = -0.8;
  g.add(ring);

  // Delta fins
  const finGeo = new THREE.BoxGeometry(1.75, 0.12, 0.9);
  const finH = new THREE.Mesh(finGeo, redMat);
  finH.position.z = 1.1;
  g.add(finH);

  const finV = new THREE.Mesh(finGeo, redMat);
  finV.rotation.z = Math.PI / 2;
  finV.position.z = 1.1;
  g.add(finV);

  // Bright exhaust plume cone
  const plume = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 2.8, 10),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 }),
  );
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
  const meta = POWERUP_META[type];
  const g = new THREE.Group();

  const coreMat = new THREE.MeshStandardMaterial({
    color: meta.hex,
    emissive: meta.hex,
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.35,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.3,
    metalness: 0.78,
  });

  // Larger beveled glowing power-up crate core so it's unmistakable and easy to spot & grab
  const box = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.15, 2.15), coreMat);
  g.add(box);

  // Outer glowing corner frame rings
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.17, 8, 24), frameMat);
  ring1.name = 'puRing';
  g.add(ring1);

  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.28, 0.12, 8, 24), coreMat);
  ring2.rotation.x = Math.PI / 2;
  ring2.name = 'puRing2';
  g.add(ring2);

  return g;
}
