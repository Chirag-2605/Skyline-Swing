import * as THREE from 'three';
import { ObstacleBox } from './types';
import { BiomeSceneAssets } from './biomeScenery';
import { createObstacleMesh } from './models';

function addBox(
  parent: THREE.Object3D,
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function addBoltRow(
  parent: THREE.Object3D,
  a: BiomeSceneAssets,
  count: number,
  spanX: number,
  y: number,
  z: number,
  mat: THREE.Material = a.ironBracketMat,
): void {
  for (let i = 0; i < count; i++) {
    const bx = count === 1 ? 0 : -spanX * 0.5 + (i / (count - 1)) * spanX;
    const bolt = new THREE.Mesh(a.unitCyl6, mat);
    bolt.scale.set(0.11, 0.14, 0.11);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(bx, y, z);
    parent.add(bolt);
  }
}

function addAFrameFoot(
  parent: THREE.Object3D,
  a: BiomeSceneAssets,
  x: number,
  yBase: number,
  h: number,
  d: number,
  postMat: THREE.Material,
  braceMat: THREE.Material,
  sideDir: -1 | 1,
): void {
  // Vertical heavy stanchion post
  addBox(parent, a.unitBox, 0.72, h, 0.72, postMat, x, yBase + h * 0.5, 0);
  // Wide iron footplate
  addBox(parent, a.unitBox, 1.35, 0.24, Math.max(2.1, d + 1.15), a.ironBracketMat, x, yBase + 0.12, 0);
  // Twin diagonal timber A-frame braces along Z (front & back)
  for (const sz of [-1, 1] as const) {
    const strut = addBox(parent, a.unitBox, 0.42, h * 0.52, 0.36, braceMat, x, yBase + h * 0.22, sz * (d * 0.42 + 0.36));
    strut.rotation.x = sz * 0.62;
  }
  // Outer angled corner gusset on bracket
  const gusset = addBox(parent, a.unitBox, 0.5, 0.5, 0.78, a.ironBracketMat, x + sideDir * 0.26, yBase + h * 0.82, 0);
  gusset.rotation.z = sideDir * 0.35;
}

/**
 * Handcrafted biome-aware obstacle mesh builder directly inspired by the
 * timber, stone-masonry, sage-trim, iron-bracket & copper-rail reference sheet.
 * - `neon_city` & `drone`: delegates 100% untouched to `createObstacleMesh`.
 * - Natural biomes strictly honor `obs.halfExtents` and `obs.portalHole`.
 */
export function createBiomeObstacleMesh(
  obs: ObstacleBox,
  a: BiomeSceneAssets,
  hazardMat: THREE.Material,
  vintageSignTex?: THREE.Texture,
  gantrySignTex?: THREE.Texture,
): THREE.Group {
  const style = obs.visualStyle ?? 'neon_city';
  if (style === 'neon_city' || obs.kind === 'drone') {
    return createObstacleMesh(obs, hazardMat, vintageSignTex, gantrySignTex);
  }

  const g = new THREE.Group();
  const w = obs.halfExtents.x * 2;
  const h = obs.halfExtents.y * 2;
  const d = obs.halfExtents.z * 2;

  const isValley = style === 'mountain_valley';
  const isDesert = style === 'cactus_desert';
  const isPeaks = style === 'mountain_peaks';

  // Biome material palette keeping clear roughness/metalness contrast
  const bodyMat = isValley
    ? a.timberMat
    : isDesert
    ? a.sandstoneRedMat
    : a.graniteMat;
  const darkMat = isValley
    ? a.timberDarkMat
    : isDesert
    ? a.sandstoneBandMat
    : a.graniteDarkMat;
  const trimMat = isValley
    ? a.sageTrimMat
    : isDesert
    ? a.sandstoneOrangeMat
    : a.alpineSlateTrimMat;
  const capMat = isValley
    ? a.grassTurfMat
    : isDesert
    ? a.sandstoneOrangeMat
    : a.snowMat;
  const railMat = isPeaks ? a.buoyCyanMat : a.copperRailMat;
  const baseWallMat = isValley
    ? a.stoneMasonryMat
    : isDesert
    ? a.sandstoneBandMat
    : a.graniteDarkMat;
  const buoyAltMat = isPeaks ? a.buoyCyanMat : a.buoyAmberMat;

  if (obs.kind === 'crane') {
    // Reference: Weathered timber beam / sandstone ledge with chamfered lower sill,
    // riveted copper/orange horizontal safety strap, and thick lush turf/snow cap!
    const core = addBox(g, a.unitBox, w, h * 0.72, d, bodyMat, 0, -0.06, 0);
    core.castShadow = true;

    // Chamfered recessed dark underside beam
    addBox(g, a.unitBox, w * 0.94, h * 0.28, d * 0.82, darkMat, 0, -h * 0.36, 0);

    // Overhanging textured turf / sandstone / snow cap along top edge
    addBox(g, a.unitBox, w + 0.38, h * 0.28, d + 0.34, capMat, 0, h * 0.38, 0);
    // Secondary undulating cap ridge so top silhouette feels organic
    const puffs = Math.max(4, Math.floor(w / 4.2));
    for (let i = 0; i < puffs; i++) {
      const px = -w * 0.44 + (i / Math.max(1, puffs - 1)) * w * 0.88;
      addBox(g, a.unitBox, w / puffs * 0.78, h * 0.12, d + 0.22, capMat, px, h * 0.51, 0);
    }

    // Painted frieze band directly under cap (sage green / warm ochre / alpine blue)
    addBox(g, a.unitBox, w + 0.1, h * 0.14, d + 0.08, trimMat, 0, h * 0.2, 0);

    // Crisp riveted copper/orange clearance strap across both front & back faces
    for (const sz of [-1, 1] as const) {
      addBox(g, a.unitBox, w + 0.12, 0.32, 0.14, railMat, 0, -0.05, sz * (d * 0.5 + 0.05));
      addBoltRow(g, a, 7, w * 0.86, -0.05, sz * (d * 0.5 + 0.13), a.brassBoltMat);
    }

    // Vertical dark timber/iron end & mid clamp straps
    for (const bx of [-w * 0.44, 0, w * 0.44]) {
      addBox(g, a.unitBox, 0.44, h * 0.76, d + 0.12, a.ironBracketMat, bx, -0.04, 0);
    }

    // Wall-side anchor collar & protruding outer end cap
    const anchorSide = obs.center.x >= 0 ? 1 : -1;
    addBox(g, a.unitBox, 0.9, h * 0.95, d + 0.32, darkMat, -anchorSide * (w * 0.48), 0, 0);
    addBox(g, a.unitBox, 0.36, h * 0.54, d + 0.22, a.brassBoltMat, -anchorSide * (w * 0.48), 0, 0);
  } else if (obs.kind === 'gantry') {
    // Reference: Two-post A-frame braced stanchions with iron footplates & dual horizontal
    // painted planks (warm timber upper + sage/slate lower) + lower copper clearance tie bar!
    const postX = w * 0.46;
    for (const side of [-1, 1] as const) {
      addAFrameFoot(g, a, side * postX, -h * 0.52, h * 1.12, d, darkMat, bodyMat, side);
      // Side iron strap wrapping planks
      addBox(g, a.unitBox, 0.34, h * 0.78, 0.92, a.ironBracketMat, side * (postX - 0.55), 0.12, 0);
      addBoltRow(g, a, 2, 0.01, 0.45, 0.5, a.brassBoltMat);
    }

    // Upper warm weathered wood plank
    const topPlank = addBox(g, a.unitBox, w * 0.94, h * 0.32, 0.72, bodyMat, 0, h * 0.22, 0);
    topPlank.castShadow = true;
    // Lower painted sage-green / sandstone / alpine-slate plank
    addBox(g, a.unitBox, w * 0.94, h * 0.3, 0.68, trimMat, 0, -h * 0.16, 0);

    // Subtle snow drift along top in Mountain Peaks
    if (isPeaks) {
      addBox(g, a.unitBox, w * 0.96, 0.45, 0.92, a.snowMat, 0, h * 0.42, 0);
    } else if (isValley) {
      addBox(g, a.unitBox, w * 0.92, 0.26, 0.8, a.grassTurfMat, 0, h * 0.41, 0);
    }

    // Center iron reinforcement plate uniting both planks
    addBox(g, a.unitBox, 0.42, h * 0.72, 0.8, a.ironBracketMat, 0, 0.03, 0);
    addBoltRow(g, a, 5, w * 0.74, h * 0.22, 0.4, a.ironBracketMat);
    addBoltRow(g, a, 5, w * 0.74, -h * 0.16, 0.38, a.ironBracketMat);

    // Crisp horizontal orange-copper / cyan lower tie rod linking stanchion feet
    const tie = new THREE.Mesh(a.unitCyl8, railMat);
    tie.scale.set(0.16, w * 0.94, 0.16);
    tie.rotation.z = Math.PI / 2;
    tie.position.set(0, -h * 0.44, 0);
    g.add(tie);
  } else if (obs.kind === 'wire') {
    // Reference: Heavy steel cable mounted between riveted iron end brackets over a
    // wooden tie beam, strung with alternating red & amber/cyan cylindrical safety buoys!
    const endX = w * 0.46;

    // Lower wooden/dark timber tie beam uniting end brackets
    addBox(g, a.unitBox, w * 0.96, 0.44, 0.56, darkMat, 0, -0.45, 0);

    // Heavy steel cable spanning between pylons
    const cable = new THREE.Mesh(a.unitCyl8, a.steelCableMat);
    cable.scale.set(0.2, w * 0.96, 0.2);
    cable.rotation.z = Math.PI / 2;
    cable.position.y = 0.22;
    g.add(cable);

    // Riveted iron end brackets & anchor plates
    for (const side of [-1, 1] as const) {
      addBox(g, a.unitBox, 0.72, 1.48, 0.92, a.ironBracketMat, side * endX, -0.02, 0);
      addBox(g, a.unitBox, 1.15, 0.22, 1.25, a.ironBracketMat, side * endX, -0.7, 0);
      const pulley = new THREE.Mesh(a.unitCyl12, a.brassBoltMat);
      pulley.scale.set(0.38, 0.46, 0.38);
      pulley.rotation.x = Math.PI / 2;
      pulley.position.set(side * endX, 0.22, 0);
      g.add(pulley);
    }

    // Alternating ribbed cylindrical safety buoys / rollers along cable
    const buoyCount = 7;
    for (let i = 0; i < buoyCount; i++) {
      const bx = -w * 0.36 + (i / (buoyCount - 1)) * w * 0.72;
      const mat = i % 2 === 0 ? a.buoyRedMat : buoyAltMat;
      const roller = new THREE.Mesh(a.unitCyl12, mat);
      roller.scale.set(0.54, 0.92, 0.54);
      roller.rotation.z = Math.PI / 2;
      roller.position.set(bx, 0.22, 0);
      g.add(roller);

      // Ribbed dark flange rings flanking each buoy
      for (const offset of [-0.46, 0.46]) {
        const ring = new THREE.Mesh(a.unitCyl12, a.ironBracketMat);
        ring.scale.set(0.34, 0.14, 0.34);
        ring.rotation.z = Math.PI / 2;
        ring.position.set(bx + offset, 0.22, 0);
        g.add(ring);
      }
    }
  } else if (obs.kind === 'bridge') {
    // Reference: Planked timber trestle / masonry arch bridge with vertical buttress posts,
    // dark footing stones/logs, sage/ochre/alpine frieze, copper rail & thick grass/snow cap!
    const deck = addBox(g, a.unitBox, w, h * 0.6, d, bodyMat, 0, -0.02, 0);
    deck.castShadow = true;

    // Upper painted frieze fascia (sage green / sandstone ochre / alpine slate)
    addBox(g, a.unitBox, w + 0.34, h * 0.22, d + 0.22, trimMat, 0, h * 0.28, 0);

    // Thick lush mossy-grass / sandstone / frosted-snow cap along the deck top
    addBox(g, a.unitBox, w + 0.56, h * 0.24, d + 0.48, capMat, 0, h * 0.46, 0);

    // Dark lower sill beam & river-stone footing pads under each buttress bay
    addBox(g, a.unitBox, w + 0.2, h * 0.18, d * 0.94, darkMat, 0, -h * 0.34, 0);

    const bays = Math.max(6, Math.floor(w / 3.4));
    for (let i = 0; i <= bays; i++) {
      const bx = -w * 0.47 + (i / bays) * w * 0.94;
      // Vertical timber / stone buttress post
      addBox(g, a.unitBox, 0.58, h * 0.86, d + 0.36, darkMat, bx, -0.04, 0);
      // Iron bolt collar on upper post
      addBox(g, a.unitBox, 0.66, 0.26, d + 0.42, a.ironBracketMat, bx, h * 0.18, 0);
      // River-stone / rock footing pad beneath each post
      const foot = new THREE.Mesh(a.unitCyl8, baseWallMat);
      foot.scale.set(0.68, 0.36, d * 0.6);
      foot.position.set(bx, -h * 0.46, 0);
      g.add(foot);
    }

    // Crisp leading copper/orange/cyan clearance rails front & back
    for (const sz of [-1, 1] as const) {
      addBox(g, a.unitBox, w + 0.44, 0.26, 0.18, railMat, 0, -h * 0.29, sz * (d * 0.5 + 0.18));
      addBox(g, a.unitBox, w + 0.48, 0.16, 0.14, railMat, 0, h * 0.35, sz * (d * 0.5 + 0.26));
    }
  } else if (obs.kind === 'portal' && obs.portalHole) {
    // Reference: Tall planked timber / sandstone / granite wall with heavy A-frame side
    // buttresses, sage/ochre/slate header panel above hole, darker sill & beveled hazard frame!
    const ow = obs.halfExtents.x * 2;
    const oh = obs.halfExtents.y * 2;
    const hw = obs.portalHole.halfW;
    const hh = obs.portalHole.halfH;

    const sideW = Math.max(2, obs.halfExtents.x - hw);
    addBox(g, a.unitBox, sideW, oh, d, bodyMat, -(hw + sideW * 0.5), 0, 0);
    addBox(g, a.unitBox, sideW, oh, d, bodyMat, hw + sideW * 0.5, 0, 0);

    const topH = Math.max(2, obs.halfExtents.y - hh);
    addBox(g, a.unitBox, hw * 2, topH * 0.58, d, trimMat, 0, hh + topH * 0.29, 0);
    addBox(g, a.unitBox, hw * 2, topH * 0.42, d, bodyMat, 0, hh + topH * 0.79, 0);

    const botH = Math.max(2, obs.halfExtents.y - hh);
    addBox(g, a.unitBox, hw * 2, botH * 0.58, d, darkMat, 0, -(hh + botH * 0.29), 0);
    addBox(g, a.unitBox, hw * 2, botH * 0.42, d, baseWallMat, 0, -(hh + botH * 0.79), 0);

    // Top overhang crown cornice (+ snow cap in peaks / turf cap in valley)
    addBox(g, a.unitBox, ow + 0.9, 0.9, d + 0.85, darkMat, 0, obs.halfExtents.y - 0.1, 0);
    if (isPeaks || isValley) {
      addBox(g, a.unitBox, ow + 0.95, 0.58, d + 0.95, capMat, 0, obs.halfExtents.y + 0.52, 0);
    }

    // Bottom horizontal base beam sill
    addBox(g, a.unitBox, ow + 0.7, 0.72, d + 0.75, darkMat, 0, -obs.halfExtents.y + 0.36, 0);

    // Heavy A-frame timber / rock side buttress piers flanking both outer edges
    for (const side of [-1, 1] as const) {
      const bx = side * (obs.halfExtents.x - 0.85);
      addBox(g, a.unitBox, 1.3, oh, d + 0.65, darkMat, bx, 0, 0);
      for (const sz of [-1, 1] as const) {
        const foot = addBox(g, a.unitBox, 1.25, 0.6, 4.4, darkMat, bx, -obs.halfExtents.y + 0.3, sz * (d * 0.5 + 1.8));
        foot.castShadow = false;
        const brace = addBox(g, a.unitBox, 0.92, 6.4, 0.92, bodyMat, bx, -obs.halfExtents.y + 2.8, sz * (d * 0.5 + 1.65));
        brace.rotation.x = sz * 0.52;
        addBox(g, a.unitBox, 1.05, 0.55, 0.55, a.ironBracketMat, bx, -obs.halfExtents.y + 0.75, sz * (d * 0.5 + 3.45));
      }
      // Corner iron gusset straps on portal face
      for (const gy of [obs.halfExtents.y - 1.1, -obs.halfExtents.y + 1.1]) {
        addBox(g, a.unitBox, 1.4, 0.65, d + 0.82, a.ironBracketMat, bx, gy, 0);
      }
    }

    // Beveled yellow/black hazard-striped pass-through aperture framing (front & back)
    for (const fz of [d * 0.5 + 0.16, -(d * 0.5 + 0.16)]) {
      addBox(g, a.unitBox, hw * 2 + 1.1, 0.55, 0.28, hazardMat, 0, hh + 0.26, fz);
      addBox(g, a.unitBox, hw * 2 + 1.1, 0.55, 0.28, hazardMat, 0, -(hh + 0.26), fz);
      addBox(g, a.unitBox, 0.55, hh * 2 + 1.0, 0.28, hazardMat, -(hw + 0.26), 0, fz);
      addBox(g, a.unitBox, 0.55, hh * 2 + 1.0, 0.28, hazardMat, hw + 0.26, 0, fz);
    }

    // Diagonal chamfered hazard corner gussets guiding eyes straight to center opening
    for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const gusset = addBox(
        g,
        a.unitBox,
        2.6,
        0.48,
        d + 0.34,
        hazardMat,
        sx * (hw - 0.78),
        sy * (hh - 0.78),
        0,
      );
      gusset.rotation.z = sx * sy * -Math.PI * 0.25;
    }

    // Vertical framing posts around inner hole for architectural depth
    for (const sx of [-1, 1]) {
      addBox(g, a.unitBox, 0.65, hh * 2 + 2.2, d + 0.44, darkMat, sx * (hw + 0.65), 0, 0);
    }
  } else {
    // `billboard` slot — Reference Hero Piece!
    // Carved stone masonry base wall, framed plank panels with brass/iron corner brackets
    // & diagonal struts, painted sage/ochre/slate cornice cap, copper base rail, and a
    // lush sculpted cypress/pine (valley), saguaro cactus (desert), or snow spruce (peaks)
    // nested cleanly inside the center V-notch!
    const baseH = h * 0.32;
    const panelH = h * 0.52;
    const capH = h * 0.16;

    // 1. Stone masonry / stratified sandstone / granite lower plinth wall
    const plinth = addBox(g, a.unitBox, w + 0.16, baseH, d + 0.34, baseWallMat, 0, -h * 0.5 + baseH * 0.5, 0);
    plinth.castShadow = true;

    // Warm orange-copper / cyan base bumper rail
    addBox(g, a.unitBox, w + 0.42, 0.32, d + 0.52, railMat, 0, -h * 0.5 + 0.16, 0);

    // 2. Left & right framed weathered timber plank panels leaving a dramatic V-notch center
    const panelW = w * 0.36;
    const panelY = -h * 0.5 + baseH + panelH * 0.5;
    for (const side of [-1, 1] as const) {
      const px = side * (w * 0.5 - panelW * 0.5);
      // Recessed wood plank panel
      addBox(g, a.unitBox, panelW, panelH, d * 0.88, bodyMat, px, panelY, 0);

      // Outer vertical timber stile post
      addBox(g, a.unitBox, 0.52, panelH + 0.16, d + 0.22, darkMat, side * (w * 0.5 - 0.18), panelY, 0);

      // Angled timber brace framing the center tree/cactus notch
      const innerX = side * (w * 0.5 - panelW);
      const brace = addBox(g, a.unitBox, 0.44, panelH * 0.92, d + 0.18, darkMat, innerX + side * 0.28, panelY + 0.05, 0);
      brace.rotation.z = side * 0.32;

      // Brass/iron corner reinforcement plates on lower outer & upper corners
      for (const gy of [panelY - panelH * 0.36, panelY + panelH * 0.36]) {
        addBox(g, a.unitBox, 0.72, 0.62, d + 0.26, a.brassBoltMat, side * (w * 0.5 - 0.34), gy, 0);
      }

      // Upper painted sage-green / ochre / alpine-slate cornice fascia per wing
      addBox(g, a.unitBox, panelW + 0.45, capH, d + 0.46, trimMat, px, h * 0.5 - capH * 0.5, 0);
      // Crisp top copper/orange/cyan rail bar
      addBox(g, a.unitBox, panelW + 0.52, 0.22, d + 0.28, railMat, px, h * 0.5 + 0.1, 0);
    }

    // 3. Center dark back recessed strut behind tree/cactus
    addBox(g, a.unitBox, w * 0.34, panelH * 0.5, d * 0.45, darkMat, 0, panelY - panelH * 0.22, -d * 0.18);

    // 4. Sculpted natural centerpiece nestled inside the notch!
    if (isDesert) {
      const stem = new THREE.Mesh(a.unitCyl8, a.cactusGreenMat);
      stem.scale.set(0.86, h * 0.92, 0.86);
      stem.position.set(0, 0.15, 0.05);
      g.add(stem);

      const topDome = new THREE.Mesh(a.unitIco, a.cactusGreenMat);
      topDome.scale.set(0.82, 0.76, 0.82);
      topDome.position.set(0, h * 0.48, 0.05);
      g.add(topDome);

      const armL = new THREE.Mesh(a.unitCyl8, a.cactusGreenMat);
      armL.scale.set(0.42, 1.4, 0.42);
      armL.rotation.z = Math.PI / 2;
      armL.position.set(-0.95, 0.1, 0.05);
      g.add(armL);
      const armLUp = new THREE.Mesh(a.unitCyl8, a.cactusGreenMat);
      armLUp.scale.set(0.42, 2.2, 0.42);
      armLUp.position.set(-1.45, 1.15, 0.05);
      g.add(armLUp);

      const armR = new THREE.Mesh(a.unitCyl8, a.cactusGreenMat);
      armR.scale.set(0.38, 1.3, 0.38);
      armR.rotation.z = Math.PI / 2;
      armR.position.set(0.92, 0.6, 0.05);
      g.add(armR);
      const armRUp = new THREE.Mesh(a.unitCyl8, a.cactusGreenMat);
      armRUp.scale.set(0.38, 1.9, 0.38);
      armRUp.position.set(1.4, 1.48, 0.05);
      g.add(armRUp);

      const bloom = new THREE.Mesh(a.unitIco, a.cactusFlowerMat);
      bloom.scale.setScalar(0.4);
      bloom.position.set(0.08, h * 0.59, 0.05);
      g.add(bloom);
    } else if (isValley) {
      // Lush dense 4-tier conical cypress / pine matching the reference hero piece!
      const trunk = new THREE.Mesh(a.unitCyl6, a.barkMat);
      trunk.scale.set(0.42, 1.6, 0.42);
      trunk.position.set(0, -h * 0.14, 0.05);
      g.add(trunk);

      const tiers: [number, number, number, THREE.Material][] = [
        [2.05, 2.55, -0.35, a.pineDarkMat],
        [1.72, 2.45, 0.65, a.pineLightMat],
        [1.35, 2.35, 1.72, a.pineDarkMat],
        [0.95, 2.15, 2.75, a.pineLightMat],
      ];
      for (const [r, th, ty, mat] of tiers) {
        const cone = new THREE.Mesh(a.unitCone7, mat);
        cone.scale.set(r, th, r * 0.92);
        cone.position.set(0, ty, 0.08);
        g.add(cone);
      }
    } else {
      // Snow-capped alpine spruce tucked inside the granite-and-timber notch
      const trunk = new THREE.Mesh(a.unitCyl6, a.barkMat);
      trunk.scale.set(0.4, 1.6, 0.4);
      trunk.position.set(0, -h * 0.14, 0.05);
      g.add(trunk);

      const tiers: [number, number, number, boolean][] = [
        [1.95, 2.4, -0.3, false],
        [1.58, 2.3, 0.72, false],
        [1.22, 2.15, 1.8, false],
        [0.88, 1.9, 2.8, true],
      ];
      for (const [r, th, ty, isSnow] of tiers) {
        const cone = new THREE.Mesh(a.unitCone7, isSnow ? a.snowMat : a.spruceMat);
        cone.scale.set(r, th, r * 0.9);
        cone.position.set(0, ty, 0.08);
        g.add(cone);
        if (!isSnow) {
          const frost = new THREE.Mesh(a.unitCone7, a.snowMat);
          frost.scale.set(r * 0.7, th * 0.3, r * 0.68);
          frost.position.set(0, ty + th * 0.34, 0.08);
          g.add(frost);
        }
      }
      // Subtle snowdrifts on cornice wings
      for (const side of [-1, 1] as const) {
        addBox(g, a.unitBox, panelW + 0.3, 0.38, d + 0.45, a.snowMat, side * (w * 0.5 - panelW * 0.5), h * 0.5 + 0.28, 0);
      }
    }
  }

  g.position.set(obs.center.x, obs.center.y, obs.center.z);
  return g;
}
