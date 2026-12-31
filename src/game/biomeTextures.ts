import * as THREE from 'three';

export interface BiomeProceduralTextures {
  woodPlank: THREE.CanvasTexture;
  woodDark: THREE.CanvasTexture;
  sageTrim: THREE.CanvasTexture;
  stoneMasonry: THREE.CanvasTexture;
  valleyRock: THREE.CanvasTexture;
  alpineRock: THREE.CanvasTexture;
  grassTurf: THREE.CanvasTexture;
  sandstone: THREE.CanvasTexture;
  sandFloor: THREE.CanvasTexture;
  dryRiverbed: THREE.CanvasTexture;
  granite: THREE.CanvasTexture;
  snowSurface: THREE.CanvasTexture;
  riverWater: THREE.CanvasTexture;
  alpineStream: THREE.CanvasTexture;
  dispose: () => void;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  aniso = 4,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

function createWoodPlankTexture(
  baseHex: string,
  grainHex: string,
  seamHex: string,
  highlightHex: string,
  planks: number,
  seed: number,
  aniso: number,
): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const plankH = h / planks;
  for (let p = 0; p < planks; p++) {
    const py = p * plankH;
    // Slight per-plank value variation for handcrafted warmth
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,245,220,0.06)' : 'rgba(30,18,10,0.08)';
    ctx.fillRect(0, py, w, plankH);

    // Top bevel highlight & bottom shadow along plank edge
    ctx.fillStyle = highlightHex;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(0, py + 2, w, 2);
    ctx.globalAlpha = 1;

    // Fine wood grain fibers
    for (let g = 0; g < 22; g++) {
      const gy = py + 3 + rand() * (plankH - 6);
      ctx.strokeStyle = rand() > 0.35 ? grainHex : highlightHex;
      ctx.globalAlpha = 0.14 + rand() * 0.18;
      ctx.lineWidth = 1 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      const amp = 1.5 + rand() * 3.0;
      const freq = 0.015 + rand() * 0.025;
      const ph = rand() * Math.PI * 2;
      for (let x = 0; x <= w; x += 16) {
        ctx.lineTo(x, gy + Math.sin(x * freq + ph) * amp);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Occasional subtle wood knot
    if (rand() < 0.65) {
      const kx = 24 + rand() * (w - 48);
      const ky = py + plankH * (0.35 + rand() * 0.3);
      ctx.strokeStyle = seamHex;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(kx, ky, 7 + rand() * 5, 3 + rand() * 2, (rand() - 0.5) * 0.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Horizontal plank seam
    ctx.fillStyle = seamHex;
    ctx.fillRect(0, py, w, 2.5);

    // Staggered vertical plank joint + tiny dark nail dots
    const jx = ((p * 97 + Math.floor(rand() * 40)) % (w - 40)) + 20;
    ctx.fillStyle = seamHex;
    ctx.fillRect(jx, py, 2, plankH);
    ctx.fillStyle = 'rgba(20,16,12,0.5)';
    for (const nx of [jx - 6, jx + 8]) {
      ctx.beginPath();
      ctx.arc(nx, py + plankH * 0.3, 1.5, 0, Math.PI * 2);
      ctx.arc(nx, py + plankH * 0.7, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTex(canvas, 1, 1, aniso);
}

function createStoneMasonryTexture(
  mortarHex: string,
  tones: string[],
  rows: number,
  seed: number,
  aniso: number,
  mossAccent?: string,
): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(seed);

  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, w, h);

  const rowH = h / rows;
  for (let r = 0; r < rows; r++) {
    const ry = r * rowH;
    const cols = 4 + (r % 2);
    const colW = w / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const pad = 3.2;
      const tone = tones[Math.floor(rand() * tones.length)];
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.roundRect(bx + pad, ry + pad, colW - pad * 2, rowH - pad * 2, 5);
      ctx.fill();

      // Sunlit top bevel highlight
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(bx + pad + 4, ry + pad + 2, colW - pad * 2 - 8, 3.5);
      // Lower shadow bevel
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(bx + pad + 4, ry + rowH - pad - 5, colW - pad * 2 - 8, 3.5);

      // Fine rock speckles
      for (let s = 0; s < 8; s++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)';
        ctx.fillRect(
          bx + pad + rand() * (colW - pad * 2 - 3),
          ry + pad + rand() * (rowH - pad * 2 - 3),
          2.5,
          2,
        );
      }
    }
  }

  // Optional subtle moss/lichen peeking in stone joints
  if (mossAccent) {
    ctx.fillStyle = mossAccent;
    for (let m = 0; m < 45; m++) {
      ctx.globalAlpha = 0.28 + rand() * 0.35;
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 2 + rand() * 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  return finalizeTex(canvas, 1, 1, aniso);
}

function createGrassTurfTexture(aniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(3017);

  ctx.fillStyle = '#4a7a3f';
  ctx.fillRect(0, 0, w, h);

  // Soft mossy patches
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = rand() > 0.5 ? '#588c48' : '#3a6632';
    ctx.globalAlpha = 0.38;
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, 10 + rand() * 20, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Painterly grass blade tufts (wrapping across edges)
  const palette = ['#6ca151', '#5a8e43', '#3b6731', '#7eb35d', '#497539'];
  for (let i = 0; i < 650; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 5 + rand() * 7;
    ctx.strokeStyle = palette[Math.floor(rand() * palette.length)];
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 5, y - len);
    ctx.stroke();
  }

  return finalizeTex(canvas, 1, 1, aniso);
}

function createSandstoneTexture(aniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(4411);

  const bands = ['#c86f44', '#b85c37', '#d88855', '#9d4a2d', '#cf7a49', '#a65132'];
  let y = 0;
  let bi = 0;
  while (y < h) {
    const bh = 12 + rand() * 22;
    ctx.fillStyle = bands[bi % bands.length];
    ctx.fillRect(0, y, w, bh + 2);

    // Subtle wavy sediment highlight
    ctx.strokeStyle = 'rgba(255,230,195,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const wy = y + 3 + Math.sin(x * 0.05 + bi) * 2.2;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();

    // Dark erosion seam
    ctx.fillStyle = 'rgba(72,26,14,0.25)';
    ctx.fillRect(0, y + bh - 2, w, 2);

    y += bh;
    bi++;
  }

  // Grit & desert erosion fissures
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,220,175,0.12)' : 'rgba(68,24,10,0.14)';
    ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2);
  }

  return finalizeTex(canvas, 1, 1, aniso);
}

function createSandFloorTexture(aniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(5503);

  ctx.fillStyle = '#d9a973';
  ctx.fillRect(0, 0, w, h);

  // Wind-swept sand ripple bands
  for (let y = 0; y < h; y += 18) {
    ctx.strokeStyle = 'rgba(255,238,205,0.32)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const wy = y + Math.sin((x / w) * Math.PI * 2 + y * 0.08) * 3.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(166,105,58,0.2)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const wy = y + 4 + Math.sin((x / w) * Math.PI * 2 + y * 0.08) * 3.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  // Fine pebble speckles
  for (let i = 0; i < 480; i++) {
    ctx.fillStyle = rand() > 0.4 ? 'rgba(145,86,44,0.22)' : 'rgba(255,245,220,0.28)';
    ctx.fillRect(rand() * w, rand() * h, 2.2, 2.2);
  }

  return finalizeTex(canvas, 1, 1, aniso);
}

function createOrganicCliffTexture(
  baseHex: string,
  strataHexes: string[],
  crackHex: string,
  highlightHex: string,
  accentHex: string,
  seed: number,
  aniso: number,
): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Broad organic horizontal/tilted geological rock bands (no bricks!)
  let y = 0;
  let bi = 0;
  while (y < h) {
    const bh = 22 + rand() * 34;
    ctx.fillStyle = strataHexes[bi % strataHexes.length];
    ctx.globalAlpha = 0.72;
    ctx.fillRect(0, y, w, bh + 4);
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = highlightHex;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const wy = y + Math.sin(x * 0.035 + bi * 1.1) * 6;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.lineTo(w, y + 10);
    ctx.lineTo(0, y + 10);
    ctx.closePath();
    ctx.fill();
    y += bh;
    bi++;
  }
  ctx.globalAlpha = 1;

  // Faceted angular rock planes / fractures
  for (let i = 0; i < 40; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const pw = 18 + rand() * 44;
    const ph = 14 + rand() * 34;
    ctx.fillStyle = rand() > 0.45 ? highlightHex : crackHex;
    ctx.globalAlpha = 0.11 + rand() * 0.1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + pw, py + (rand() - 0.5) * 12);
    ctx.lineTo(px + pw * 0.8, py + ph);
    ctx.lineTo(px - pw * 0.2, py + ph * 0.85);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle vertical cliff fissures
  ctx.strokeStyle = crackHex;
  for (let i = 0; i < 18; i++) {
    let x = rand() * w;
    let cy = rand() * h * 0.6;
    ctx.globalAlpha = 0.22 + rand() * 0.2;
    ctx.lineWidth = 1.2 + rand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, cy);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 14;
      cy += 18 + rand() * 22;
      ctx.lineTo(x, cy);
    }
    ctx.stroke();
  }

  // Subtle moss or frost dust specks on upper ledges
  ctx.fillStyle = accentHex;
  for (let i = 0; i < 55; i++) {
    ctx.globalAlpha = 0.16 + rand() * 0.22;
    ctx.beginPath();
    ctx.ellipse(rand() * w, rand() * h, 6 + rand() * 14, 2 + rand() * 5, (rand() - 0.5) * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  return finalizeTex(canvas, 1, 1, aniso);
}

function createDryRiverbedTexture(aniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(6199);

  ctx.fillStyle = '#ad8257';
  ctx.fillRect(0, 0, w, h);

  // Soft dry silt ripples along flow direction
  const bankGrad = ctx.createLinearGradient(0, 0, w, 0);
  bankGrad.addColorStop(0.0, '#cfa06e');
  bankGrad.addColorStop(0.18, '#b5885c');
  bankGrad.addColorStop(0.5, '#9d7249');
  bankGrad.addColorStop(0.82, '#b5885c');
  bankGrad.addColorStop(1.0, '#cfa06e');
  ctx.fillStyle = bankGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle organic mud-crack lines
  ctx.strokeStyle = 'rgba(78,48,26,0.22)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 24; i++) {
    let x = 28 + rand() * (w - 56);
    let y = rand() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 3; s++) {
      x += (rand() - 0.5) * 32;
      y += (rand() - 0.5) * 32;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Smooth worn creek pebbles (soft contrast)
  for (let i = 0; i < 85; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(195,152,106,0.45)' : 'rgba(122,86,56,0.35)';
    ctx.beginPath();
    ctx.ellipse(24 + rand() * (w - 48), rand() * h, 3 + rand() * 5, 2 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTex(canvas, 1, 1, aniso);
}

function createSnowSurfaceTexture(aniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(7213);

  ctx.fillStyle = '#e6eff8';
  ctx.fillRect(0, 0, w, h);

  // Soft blue-white wind drifts
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = rand() > 0.5 ? '#f5f9ff' : '#c9d9eb';
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.ellipse(rand() * w, rand() * h, 24 + rand() * 34, 8 + rand() * 14, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Delicate crystalline sparkles
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.45 + rand() * 0.45;
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
  ctx.globalAlpha = 1;

  return finalizeTex(canvas, 1, 1, aniso);
}

function createFlowingWaterTexture(
  deepHex: string,
  midHex: string,
  highlightHex: string,
  foamHex: string,
  seed: number,
  aniso: number,
): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = makeRng(seed);

  // Deeper center gradient with lighter turquoise shallows toward left/right banks
  const across = ctx.createLinearGradient(0, 0, w, 0);
  across.addColorStop(0.0, foamHex);
  across.addColorStop(0.11, highlightHex);
  across.addColorStop(0.28, midHex);
  across.addColorStop(0.5, deepHex);
  across.addColorStop(0.72, midHex);
  across.addColorStop(0.89, highlightHex);
  across.addColorStop(1.0, foamHex);
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, w, h);

  // Soft translucent broad current bands (seamless vertically, painted feel!)
  for (let i = 0; i < 20; i++) {
    const cx = 36 + rand() * (w - 72);
    const amp = 2.5 + rand() * 4.5;
    const phase = rand() * Math.PI * 2;
    const isBright = rand() > 0.38;
    ctx.strokeStyle = isBright ? 'rgba(235,250,255,0.22)' : 'rgba(14,72,98,0.18)';
    ctx.lineWidth = isBright ? 4 + rand() * 6 : 6 + rand() * 8;
    ctx.lineCap = 'round';

    const startY = rand() * h;
    const len = 48 + rand() * 72;
    for (const shiftY of [-h, 0, h]) {
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.125) {
        const y = startY + t * len + shiftY;
        const x = cx + Math.sin(t * Math.PI * 2 + phase) * amp;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // Delicate sunlight glint dashes along current
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const gx = 40 + rand() * (w - 80);
    const gy = rand() * h;
    const gl = 14 + rand() * 20;
    for (const shiftY of [-h, 0, h]) {
      ctx.beginPath();
      ctx.moveTo(gx, gy + shiftY);
      ctx.lineTo(gx + (rand() - 0.5) * 3, gy + gl + shiftY);
      ctx.stroke();
    }
  }

  // Soft misty shoreline foam edge ribbons on left and right banks (seamless in Y)
  for (const side of [0, 1]) {
    const baseX = side === 0 ? 10 : w - 10;
    ctx.strokeStyle = foamHex;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.48;
    ctx.beginPath();
    for (let y = 0; y <= h; y += 8) {
      const wave =
        Math.sin((y / h) * Math.PI * 2 * 2 + side * 1.4) * 4.5 +
        Math.sin((y / h) * Math.PI * 2 * 4 + side) * 2.0;
      const x = baseX + (side === 0 ? 1 : -1) * Math.abs(wave);
      if (y === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  return finalizeTex(canvas, 1, 1, aniso);
}

export function createBiomeProceduralTextures(
  maxAniso = 4,
): BiomeProceduralTextures | null {
  if (typeof document === 'undefined') return null;

  const woodPlank = createWoodPlankTexture(
    '#9a6b43',
    '#6e4728',
    '#412816',
    '#c69564',
    6,
    1103,
    maxAniso,
  );
  const woodDark = createWoodPlankTexture(
    '#6c482d',
    '#4a2e1a',
    '#2c1a0e',
    '#936946',
    6,
    1409,
    maxAniso,
  );
  const sageTrim = createWoodPlankTexture(
    '#3e7a60',
    '#2b5845',
    '#1f3d30',
    '#68a88b',
    4,
    1811,
    maxAniso,
  );
  const stoneMasonry = createStoneMasonryTexture(
    '#444a47',
    ['#8d938d', '#7a807a', '#9aa097', '#6c736e', '#868b84'],
    6,
    2207,
    maxAniso,
    '#4e7741',
  );
  const valleyRock = createOrganicCliffTexture(
    '#667069',
    ['#6f7970', '#5e6962', '#788078', '#56615b'],
    '#3e4742',
    '#9aa39a',
    '#4d7344',
    2609,
    maxAniso,
  );
  const alpineRock = createOrganicCliffTexture(
    '#526170',
    ['#5c6c7c', '#4a5968', '#677787', '#445261'],
    '#2f3b47',
    '#8ea0b3',
    '#dbe8f5',
    3119,
    maxAniso,
  );
  const grassTurf = createGrassTurfTexture(maxAniso);
  const sandstone = createSandstoneTexture(maxAniso);
  const sandFloor = createSandFloorTexture(maxAniso);
  const dryRiverbed = createDryRiverbedTexture(maxAniso);
  const granite = createStoneMasonryTexture(
    '#384452',
    ['#687788', '#566575', '#768595', '#4b5968'],
    5,
    3301,
    maxAniso,
    '#dce8f5',
  );
  const snowSurface = createSnowSurfaceTexture(maxAniso);
  const riverWater = createFlowingWaterTexture(
    '#166a87',
    '#258eab',
    '#4eb7c9',
    '#dff5fa',
    8011,
    maxAniso,
  );
  const alpineStream = createFlowingWaterTexture(
    '#316f94',
    '#4e91b8',
    '#80bedc',
    '#edf6fc',
    9013,
    maxAniso,
  );

  const all = [
    woodPlank,
    woodDark,
    sageTrim,
    stoneMasonry,
    valleyRock,
    alpineRock,
    grassTurf,
    sandstone,
    sandFloor,
    dryRiverbed,
    granite,
    snowSurface,
    riverWater,
    alpineStream,
  ];

  return {
    woodPlank,
    woodDark,
    sageTrim,
    stoneMasonry,
    valleyRock,
    alpineRock,
    grassTurf,
    sandstone,
    sandFloor,
    dryRiverbed,
    granite,
    snowSurface,
    riverWater,
    alpineStream,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
