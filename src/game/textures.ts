import * as THREE from 'three';

export interface CityTextures {
  facades: THREE.CanvasTexture[];
  facadeEmissives: THREE.CanvasTexture[];
  billboards: THREE.CanvasTexture[];
  vintageSigns: THREE.CanvasTexture[];
  gantrySign: THREE.CanvasTexture;
  road: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  lampPool: THREE.CanvasTexture;
  celestialGlow: THREE.CanvasTexture;
  webSplat: THREE.CanvasTexture;
  skyBackdrop: THREE.CanvasTexture;
  dispose: () => void;
}

const FACADE_PALETTES = [
  { base: '#3d5066', frame: '#29384a', lit: '#ffe3b3', sky: '#7faed4', accent: '#5a708a' }, // cool steel glass
  { base: '#c7b8a3', frame: '#8a7a67', lit: '#fff0d4', sky: '#9ec0d9', accent: '#a8957f' }, // warm limestone tower
  { base: '#2c3d52', frame: '#1b2838', lit: '#ffd796', sky: '#6594bd', accent: '#425975' }, // navy curtain wall
  { base: '#8c6252', frame: '#5e3d31', lit: '#ffe8bf', sky: '#90aec2', accent: '#a67a68' }, // architectural terracotta
  { base: '#556878', frame: '#394957', lit: '#ffebc2', sky: '#8ab8db', accent: '#6d8396' }, // slate modern office
  { base: '#d4cfc7', frame: '#9e978d', lit: '#fff2d9', sky: '#a9cadf', accent: '#bdb5a8' }, // sunlit concrete tower
];

function createFacadeTexture(
  palette: (typeof FACADE_PALETTES)[number],
  maxAniso: number,
  seed: number,
): { diffuse: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const emCtx = emCanvas.getContext('2d')!;
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, w, h);

  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical structural pilasters
  const cols = 6;
  const rows = 14;
  const padX = 6;
  const padY = 8;
  const cellW = w / cols;
  const cellH = h / rows;

  let s = (seed * 9301 + 49297) >>> 0;
  const rand = () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let r = 0; r < rows; r++) {
    // Horizontal floor slab band
    ctx.fillStyle = palette.frame;
    ctx.fillRect(0, r * cellH, w, 4);

    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 1.6;

      // Window recess border
      ctx.fillStyle = palette.frame;
      ctx.fillRect(wx - 1.5, wy - 1.5, ww + 3, wh + 3);

      const roll = rand();
      const nightRoll = rand();
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (roll < 0.24) {
        // Warm golden interior glow
        grad.addColorStop(0, palette.lit);
        grad.addColorStop(1, '#e6b877');
      } else if (roll < 0.72) {
        // Daylight sky reflection glass
        grad.addColorStop(0, palette.sky);
        grad.addColorStop(1, palette.accent);
      } else {
        // Shaded glass
        grad.addColorStop(0, palette.frame);
        grad.addColorStop(1, palette.base);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Night emissive yellow interior window lighting (~56% of windows glow warmly)
      if (roll < 0.24 || nightRoll < 0.44) {
        const emGrad = emCtx.createLinearGradient(wx, wy, wx, wy + wh);
        if (nightRoll < 0.16) {
          // Cozy deep amber apartment glow
          emGrad.addColorStop(0, '#ffd470');
          emGrad.addColorStop(1, '#f59e0b');
        } else {
          // Crisp warm yellow office light
          emGrad.addColorStop(0, '#fff3b0');
          emGrad.addColorStop(1, '#facc15');
        }
        emCtx.fillStyle = emGrad;
        emCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }

      // Subtle diagonal sky specular highlight
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(wx + 2, wy + 2, ww * 0.35, wh - 4);
    }
  }

  const diffuse = new THREE.CanvasTexture(canvas);
  diffuse.colorSpace = THREE.SRGBColorSpace;
  diffuse.wrapS = THREE.RepeatWrapping;
  diffuse.wrapT = THREE.RepeatWrapping;
  diffuse.anisotropy = maxAniso;

  const emissive = new THREE.CanvasTexture(emCanvas);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.wrapS = THREE.RepeatWrapping;
  emissive.wrapT = THREE.RepeatWrapping;
  emissive.anisotropy = maxAniso;

  return { diffuse, emissive };
}

function createRoadTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich charcoal asphalt
  ctx.fillStyle = '#333b47';
  ctx.fillRect(0, 0, w, h);

  // Subtle asphalt grain
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % w;
    const y = (i * 137) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Sidewalks / curbs on left and right
  ctx.fillStyle = '#8b95a3';
  ctx.fillRect(0, 0, 52, h);
  ctx.fillRect(w - 52, 0, 52, h);

  ctx.fillStyle = '#a7b0bd';
  ctx.fillRect(48, 0, 8, h);
  ctx.fillRect(w - 56, 0, 8, h);

  // Double amber center divider line
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(w / 2 - 7, 0, 4, h);
  ctx.fillRect(w / 2 + 3, 0, 4, h);

  // Crisp dashed white lane stripes
  ctx.fillStyle = '#f1f5f9';
  for (let y = 16; y < h; y += 96) {
    ctx.fillRect(w * 0.28, y, 6, 46);
    ctx.fillRect(w * 0.72 - 6, y, 6, 46);
  }

  // Crosswalk bars
  ctx.fillStyle = 'rgba(241, 245, 249, 0.7)';
  for (let x = 76; x < w - 76; x += 28) {
    ctx.fillRect(x, h - 38, 16, 26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function createHazardStripeTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#1e293b';
  for (let i = -size; i < size * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - size + 16, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5,
  );
  grad.addColorStop(0, 'rgba(10, 16, 28, 0.55)');
  grad.addColorStop(0.55, 'rgba(10, 16, 28, 0.2)');
  grad.addColorStop(1, 'rgba(10, 16, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLampPoolTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 224, 130, 0.75)');
  grad.addColorStop(0.45, 'rgba(251, 191, 36, 0.28)');
  grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCelestialGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.12)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWebSplatTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.strokeStyle = 'rgba(238, 242, 246, 0.92)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';

  // Radial silk anchor spokes
  const spokes = 8;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + (i % 2) * 0.08;
    const r = 46 + (i % 3) * 5;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    ctx.stroke();
  }

  // Two delicate concentric web rings
  ctx.lineWidth = 1.6;
  for (const ringR of [18, 33]) {
    ctx.beginPath();
    for (let i = 0; i <= spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const px = c + Math.cos(a) * ringR;
      const py = c + Math.sin(a) * ringR;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoldenSkyTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1e4c8a');   // crisp upper cerulean sky
  grad.addColorStop(0.32, '#4f8ac7');  // mid bright azure
  grad.addColorStop(0.52, '#a7c6e0');  // cool horizon mist
  grad.addColorStop(0.64, '#f0cda8');  // warm golden-hour glow
  grad.addColorStop(0.76, '#f2b885');  // amber sun haze
  grad.addColorStop(1.0, '#c8d4e3');   // lower fog match
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBillboardTexture(variant: number, maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const themes = [
    { bg: '#0f172a', accent: '#f59e0b', sub: '#f8fafc', label: 'METRO' },
    { bg: '#be123c', accent: '#fde047', sub: '#fff1f2', label: 'APEX' },
    { bg: '#0369a1', accent: '#38bdf8', sub: '#f0f9ff', label: 'SKYLINE' },
    { bg: '#065f46', accent: '#34d399', sub: '#ecfdf5', label: 'PULSE' },
  ];
  const t = themes[variant % themes.length];

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, w, h);

  // Diagonal kinetic stripe motif
  ctx.fillStyle = t.accent;
  ctx.beginPath();
  ctx.moveTo(w * 0.62, 0);
  ctx.lineTo(w * 0.85, 0);
  ctx.lineTo(w * 0.68, h);
  ctx.lineTo(w * 0.45, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = t.sub;
  ctx.globalAlpha = 0.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.86, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h);
  ctx.lineTo(w * 0.72, h);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Frame border
  ctx.strokeStyle = t.sub;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Bold geometric sign typography
  ctx.fillStyle = t.sub;
  ctx.font = 'bold 38px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(t.label, 20, h * 0.48);

  ctx.fillStyle = t.accent;
  ctx.fillRect(20, h * 0.74, 88, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createVintageSignTexture(variant: number, maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const designs = [
    {
      bg: '#6d1d24',
      inner: '#f6e7cb',
      trim: '#d99b38',
      text: '#6d1d24',
      accent: '#b42f38',
      top: 'ESTABLISHED 1954',
      title: 'GRAND CINEMA',
      sub: 'NOW PLAYING',
    },
    {
      bg: '#134e4a',
      inner: '#fdf2e0',
      trim: '#dc2626',
      text: '#134e4a',
      accent: '#f59e0b',
      top: 'OPEN 24 HOURS',
      title: 'BLUEBIRD DINER',
      sub: 'COFFEE · PIE · NEON',
    },
    {
      bg: '#1e2245',
      inner: '#f59e0b',
      trim: '#fde68a',
      text: '#1e2245',
      accent: '#ef4444',
      top: 'MIDTOWN PLAZA',
      title: 'STAR ARCADE',
      sub: 'GAMES & BOWLING',
    },
    {
      bg: '#1f3a2e',
      inner: '#ede3ce',
      trim: '#c9a24b',
      text: '#1f3a2e',
      accent: '#9f4a2e',
      top: 'DOWNTOWN SKYLINE',
      title: 'HOTEL METRO',
      sub: 'ROOFTOP LOUNGE',
    },
  ];
  const d = designs[variant % designs.length];

  // Outer enameled metal plate
  ctx.fillStyle = d.bg;
  ctx.fillRect(0, 0, w, h);

  // Inner vintage cream/gold plaque with double art-deco border
  ctx.fillStyle = d.inner;
  ctx.fillRect(20, 20, w - 40, h - 40);

  ctx.strokeStyle = d.trim;
  ctx.lineWidth = 7;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  ctx.strokeStyle = d.bg;
  ctx.lineWidth = 3;
  ctx.strokeRect(38, 38, w - 76, h - 76);

  // Subtle retro corner diamond ornaments
  for (const [cx, cy] of [
    [48, 48],
    [w - 48, 48],
    [48, h - 48],
    [w - 48, h - 48],
  ]) {
    ctx.fillStyle = d.accent;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx + 9, cy);
    ctx.lineTo(cx, cy + 9);
    ctx.lineTo(cx - 9, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle marquee bulb dots along outer edge
  ctx.fillStyle = '#fff7d6';
  for (let x = 22; x <= w - 22; x += 26) {
    ctx.beginPath();
    ctx.arc(x, 10, 4.2, 0, Math.PI * 2);
    ctx.arc(x, h - 10, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle aged paper vignette grain
  ctx.fillStyle = 'rgba(70, 45, 20, 0.08)';
  for (let i = 0; i < 160; i++) {
    ctx.fillRect((i * 89) % w, (i * 53) % h, 3, 2);
  }

  // Vintage typography hierarchy
  ctx.fillStyle = d.accent;
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(d.top, w / 2, 74);

  ctx.fillStyle = d.text;
  ctx.font = 'bold 50px Georgia, serif';
  ctx.fillText(d.title, w / 2, 134);

  ctx.fillStyle = d.accent;
  ctx.fillRect(w / 2 - 120, 168, 240, 3);

  ctx.fillStyle = d.text;
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText(d.sub, w / 2, 194);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGantrySignTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f5f55';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#f8f2dc';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#f8f2dc';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CENTRAL AVE  ·  EXIT 4B', w / 2, 50);

  // Retro brass directional arrows
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('←  HARBOR        DOWNTOWN  →', w / 2, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCityTextures(renderer: THREE.WebGLRenderer): CityTextures {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const facadePairs = FACADE_PALETTES.map((p, i) => createFacadeTexture(p, maxAniso, i + 1));
  const facades = facadePairs.map((pair) => pair.diffuse);
  const facadeEmissives = facadePairs.map((pair) => pair.emissive);
  const billboards = [0, 1, 2, 3].map((v) => createBillboardTexture(v, maxAniso));
  const vintageSigns = [0, 1, 2, 3].map((v) => createVintageSignTexture(v, maxAniso));
  const gantrySign = createGantrySignTexture(maxAniso);
  const road = createRoadTexture(maxAniso);
  const hazardStripe = createHazardStripeTexture(maxAniso);
  const contactShadow = createContactShadowTexture();
  const lampPool = createLampPoolTexture();
  const celestialGlow = createCelestialGlowTexture();
  const webSplat = createWebSplatTexture();
  const skyBackdrop = createGoldenSkyTexture();

  return {
    facades,
    facadeEmissives,
    billboards,
    vintageSigns,
    gantrySign,
    road,
    hazardStripe,
    contactShadow,
    lampPool,
    celestialGlow,
    webSplat,
    skyBackdrop,
    dispose: () => {
      facades.forEach((t) => t.dispose());
      facadeEmissives.forEach((t) => t.dispose());
      billboards.forEach((t) => t.dispose());
      vintageSigns.forEach((t) => t.dispose());
      gantrySign.dispose();
      road.dispose();
      hazardStripe.dispose();
      contactShadow.dispose();
      lampPool.dispose();
      celestialGlow.dispose();
      webSplat.dispose();
      skyBackdrop.dispose();
    },
  };
}
