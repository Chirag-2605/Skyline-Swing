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
  { base: '#394b5e', frame: '#243140', lit: '#f5dcb0', sky: '#7098b8', accent: '#4e6378' }, // cool steel curtain wall
  { base: '#c2b6a4', frame: '#8a7e6e', lit: '#f5e8ce', sky: '#8faabf', accent: '#a89c8a' }, // warm architectural limestone
  { base: '#273547', frame: '#182330', lit: '#f2cf94', sky: '#557b9e', accent: '#394b63' }, // deep midnight glass
  { base: '#876355', frame: '#593f35', lit: '#f3ddc0', sky: '#809cb0', accent: '#9c7868' }, // muted architectural terracotta
  { base: '#4c5e6d', frame: '#32414d', lit: '#f5e2ba', sky: '#789cb8', accent: '#627585' }, // slate modern office
  { base: '#cbc6bd', frame: '#948e84', lit: '#f7ead0', sky: '#96b3c7', accent: '#b3ada3' }, // warm concrete tower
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

  // Subtle vertical structural pilasters + finer curtain-wall grid
  const cols = 8;
  const rows = 18;
  const padX = 3.5;
  const padY = 5.5;
  const cellW = w / cols;
  const cellH = h / rows;

  let s = (seed * 9301 + 49297) >>> 0;
  const rand = () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let r = 0; r < rows; r++) {
    const isMechanicalBand = r === 0 || r === 9;
    // Floor spandrel band with subtle tonal variation
    const spandrelAlpha = 0.25 + (r % 2) * 0.08;
    ctx.fillStyle = palette.frame;
    ctx.fillRect(0, r * cellH, w, isMechanicalBand ? cellH * 0.55 : 4.5);
    ctx.fillStyle = `rgba(0,0,0,${spandrelAlpha * 0.35})`;
    ctx.fillRect(0, r * cellH + 4.5, w, 2);

    // Subtle mechanical louver band for architectural rhythm
    if (isMechanicalBand) {
      ctx.fillStyle = palette.accent;
      ctx.fillRect(0, r * cellH + 2, w, cellH * 0.36);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let ly = 4; ly < cellH * 0.38; ly += 4) {
        ctx.fillRect(0, r * cellH + ly, w, 1.2);
      }
      continue;
    }

    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 1.45;

      // Subtle vertical mullion recess
      ctx.fillStyle = palette.frame;
      ctx.fillRect(wx - 1, wy - 1, ww + 2, wh + 2);

      const roll = rand();
      const nightRoll = rand();
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (roll < 0.14) {
        // Soft warm daylight interior hint
        grad.addColorStop(0, palette.lit);
        grad.addColorStop(1, palette.accent);
      } else if (roll < 0.68) {
        // Calm architectural sky glass reflection
        grad.addColorStop(0, palette.sky);
        grad.addColorStop(1, palette.accent);
      } else {
        // Shaded recessed glass
        grad.addColorStop(0, palette.frame);
        grad.addColorStop(1, palette.base);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Subtle vertical glass divider inside wider bay
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(wx + ww * 0.5, wy, 1, wh);

      // Balanced night emissive lighting (~36% warm cozy glow)
      if (roll < 0.13 || nightRoll < 0.28) {
        const emGrad = emCtx.createLinearGradient(wx, wy, wx, wy + wh);
        if (nightRoll < 0.12) {
          // Warm amber apartment tone
          emGrad.addColorStop(0, '#ffcf70');
          emGrad.addColorStop(1, '#e89b2d');
        } else {
          // Soft warm ivory office light
          emGrad.addColorStop(0, '#fff0c2');
          emGrad.addColorStop(1, '#f0c45d');
        }
        emCtx.fillStyle = emGrad;
        emCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }

      // Soft sky specular edge
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(wx + 1.5, wy + 1.5, ww * 0.3, wh - 3);
    }
  }

  // Subtle corner shadow bands along pilasters
  for (let c = 0; c <= cols; c++) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(c * cellW - 0.8, 0, 1.6, h);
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

  // Smooth matte urban charcoal asphalt
  ctx.fillStyle = '#363d48';
  ctx.fillRect(0, 0, w, h);

  // Subtle darker tire-track wear along each of the 4 lanes
  const trackCenters = [w * 0.2, w * 0.36, w * 0.64, w * 0.8];
  for (const cx of trackCenters) {
    const trackGrad = ctx.createLinearGradient(cx - 28, 0, cx + 28, 0);
    trackGrad.addColorStop(0, 'rgba(0,0,0,0)');
    trackGrad.addColorStop(0.5, 'rgba(12,16,24,0.18)');
    trackGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = trackGrad;
    ctx.fillRect(cx - 28, 0, 56, h);
  }

  // Organic seeded micro-grain (no diagonal linear-congruential artifacts)
  let s = 42197 >>> 0;
  const rand = () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 3200; i++) {
    const x = 52 + rand() * (w - 104);
    const y = rand() * h;
    const sz = 1 + rand() * 1.4;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(x, y, sz, sz);
  }

  // Concrete sidewalks with soft curb shadow & slab joint seams
  ctx.fillStyle = '#9aa3af';
  ctx.fillRect(0, 0, 52, h);
  ctx.fillRect(w - 52, 0, 52, h);

  // Sidewalk slab seam lines
  ctx.fillStyle = 'rgba(30,41,59,0.18)';
  for (let y = 0; y < h; y += 64) {
    ctx.fillRect(0, y, 52, 2);
    ctx.fillRect(w - 52, y, 52, 2);
  }

  // Curb bevel & subtle gutter shadow onto asphalt
  ctx.fillStyle = '#b4bcc8';
  ctx.fillRect(48, 0, 6, h);
  ctx.fillRect(w - 54, 0, 6, h);
  ctx.fillStyle = 'rgba(10,14,22,0.28)';
  ctx.fillRect(54, 0, 12, h);
  ctx.fillRect(w - 66, 0, 12, h);

  // Refined double amber center divider line
  ctx.fillStyle = '#d99526';
  ctx.fillRect(w / 2 - 5.5, 0, 3.5, h);
  ctx.fillRect(w / 2 + 2, 0, 3.5, h);

  // Crisp subtle dashed lane stripes
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  for (let y = 24; y < h; y += 128) {
    ctx.fillRect(w * 0.28 - 2.5, y, 5, 52);
    ctx.fillRect(w * 0.72 - 2.5, y, 5, 52);
  }

  // Restrained crosswalk bars
  ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
  for (let x = 82; x < w - 82; x += 32) {
    ctx.fillRect(x, h - 34, 15, 22);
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
    { bg: '#161e2b', accent: '#d99a2e', sub: '#eef2f6', label: 'METRO' },
    { bg: '#3f1d28', accent: '#d4a359', sub: '#f5efe6', label: 'APEX' },
    { bg: '#143347', accent: '#56a8d4', sub: '#eef6fa', label: 'SKYLINE' },
    { bg: '#173832', accent: '#4ea88e', sub: '#ebf5f2', label: 'PULSE' },
  ];
  const t = themes[variant % themes.length];

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural band accent
  ctx.fillStyle = t.accent;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(w - 18, 0, 18, h);
  ctx.globalAlpha = 1;

  // Inner metallic hairline border
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Clean understated geometric typography
  ctx.fillStyle = t.sub;
  ctx.font = 'bold 34px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(t.label, 24, h * 0.45);

  ctx.fillStyle = t.accent;
  ctx.fillRect(24, h * 0.72, 72, 4);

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
