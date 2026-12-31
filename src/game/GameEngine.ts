import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  BIOME_CONFIGS,
  BiomeManager,
  blendBiomePalettes,
} from './biomes';
import { createBiomeObstacleMesh } from './biomeObstacles';
import {
  BiomeSceneAssets,
  createBiomeAnchorMesh,
  createDistantBiomeRanges,
  populateBiomeTerrainAndScenery,
  WorldObjectPool,
} from './biomeScenery';
import {
  createGeneratorState,
  generateChunk,
  GeneratorState,
  SeededRng,
} from './generator';
import {
  createAnchorMesh,
  createCoinMesh,
  createHeroModel,
  createMissileMesh,
  createObstacleMesh,
  createPowerUpMesh,
  HeroRig,
} from './models';
import {
  attachWeb,
  calculateRunScore,
  checkObstacleSwept,
  checkSphereSwept,
  clamp,
  computeAdaptiveSubsteps,
  computeDayNightState,
  computeDifficulty,
  findBestAnchor,
  getCoinProximityParams,
  releaseWeb,
  stepPlayerPhysics,
  vecDist,
} from './physics';
import { CityTextures, createCityTextures } from './textures';
import {
  ActivePowerUpHUD,
  AnchorData,
  BiomeId,
  BiomeMode,
  ChunkData,
  FloatingCallout,
  GameMode,
  GameSettings,
  GameState,
  HudSnapshot,
  MissileWarningHUD,
  PerspectiveMode,
  PlayerPhysicsState,
  POWERUP_META,
  PowerUpType,
  TimeOfDayMode,
  WORLD,
} from './types';

interface AnchorAnimRef {
  id: number;
  ring: THREE.Object3D | null;
  core: THREE.Object3D | null;
}

interface PowerUpAnimRef {
  mesh: THREE.Group;
  ring1: THREE.Object3D | null;
  ring2: THREE.Object3D | null;
}

interface ChunkVisuals {
  data: ChunkData;
  group: THREE.Group;
  anchorMeshes: Map<number, THREE.Group>;
  obstacleMeshes: Map<number, THREE.Group>;
  coinMeshes: Map<number, THREE.Object3D>;
  powerUpMeshes: Map<number, THREE.Group>;
  // Cached direct animation references (zero getObjectByName in hot loops)
  anchorRefs?: AnchorAnimRef[];
  powerUpRefs?: PowerUpAnimRef[];
  coinList?: THREE.Object3D[];
  droneRotors?: THREE.Object3D[];
  wireSparks?: THREE.Object3D[];
  pooledProps?: THREE.Group[];
}

interface ActiveMissile {
  id: number;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Group;
  markerMesh: THREE.Group;
  plume: THREE.Object3D | null;
  life: number;
  alerted: boolean;
  nearMissed: boolean;
  smokeTimer: number;
}

interface ParticleSlot {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
  ambient?: boolean;
}

const STORAGE_BEST_KEY = 'skyline_swing_best_score_v1';
const STORAGE_SETTINGS_KEY = 'skyline_swing_settings_v1';

// Pre-allocated module-scope scratch objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _scale = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _prevPlayerPos = { x: 0, y: 18, z: 0 };
const _steerBuf = { steerX: 0, steerY: 0 };
const EMPTY_MISSILE_WARNING: MissileWarningHUD = {
  active: false,
  distance: 0,
  xOffset: 0,
  yOffset: 0,
  targets: [],
};

function freezeStatic(obj: THREE.Object3D): void {
  obj.updateMatrix();
  obj.matrixAutoUpdate = false;
}

// Pre-allocated day/night palette & scratch colors (zero GC per frame)
const _skyDayTop = new THREE.Color(0x2f74c9);
const _skyEveTop = new THREE.Color(0x3b3f7d);
const _skyNitTop = new THREE.Color(0x0c1633);
const _skyDayMid = new THREE.Color(0x74b2e8);
const _skyEveMid = new THREE.Color(0xb8667e);
const _skyNitMid = new THREE.Color(0x182850);
const _skyDayHor = new THREE.Color(0xf6d8b4);
const _skyEveHor = new THREE.Color(0xff9b62);
const _skyNitHor = new THREE.Color(0x283c6b);
const _fogDayCol = new THREE.Color(0xd7d8dc);
const _fogEveCol = new THREE.Color(0xc48272);
const _fogNitCol = new THREE.Color(0x182647);
const _hemiDaySky = new THREE.Color(0xaad2ff);
const _hemiEveSky = new THREE.Color(0xf4a582);
const _hemiNitSky = new THREE.Color(0x3a5896);
const _hemiDayGnd = new THREE.Color(0x70635a);
const _hemiEveGnd = new THREE.Color(0x3f2e3c);
const _hemiNitGnd = new THREE.Color(0x161d30);
const _keyDayCol = new THREE.Color(0xffd29b);
const _keyEveCol = new THREE.Color(0xff8e53);
const _keyNitCol = new THREE.Color(0x8cb8ff);
const _cloudEveCol = new THREE.Color(0xf9a585);
const _cloudNitCol = new THREE.Color(0x213154);
const _skylineEveCol = new THREE.Color(0x6b4f6b);
const _skylineNitCol = new THREE.Color(0x111c36);
const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _colC = new THREE.Color();

export function disposeObjectResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Points ||
      obj instanceof THREE.Line
    ) {
      if (obj.geometry && !obj.geometry.userData.sharedResource) {
        geometries.add(obj.geometry);
      }
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          if (m && !m.userData.sharedResource) materials.add(m);
        }
      } else if (obj.material && !obj.material.userData.sharedResource) {
        materials.add(obj.material);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onReticleUpdate:
    | ((visible: boolean, x: number, y: number, isSwinging: boolean) => void)
    | null = null;
  private cachedRect = { left: 0, top: 0, width: 1280, height: 720 };
  private sound = new SoundEngine();

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private textures!: CityTextures;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private skyDome!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private sunGroup = new THREE.Group();
  private moonGroup = new THREE.Group();
  private starsPoints!: THREE.Points;
  private cloudMat!: THREE.MeshStandardMaterial;
  private cloudItems: Array<{
    group: THREE.Group;
    mat: THREE.MeshStandardMaterial;
    x: number;
    y: number;
    z: number;
    driftX: number;
    driftZ: number;
    maxOpacity: number;
  }> = [];
  private windStreaks: Array<{
    mesh: THREE.Mesh;
    ox: number;
    oy: number;
    zOffset: number;
    len: number;
    speedMult: number;
  }> = [];
  private windStreakMat!: THREE.MeshBasicMaterial;
  private skylineMat!: THREE.MeshStandardMaterial;
  private lampBulbMat!: THREE.MeshStandardMaterial;
  private lampPoolMat!: THREE.MeshBasicMaterial;
  private trafficRedMat!: THREE.MeshStandardMaterial;
  private trafficYellowMat!: THREE.MeshStandardMaterial;
  private trafficGreenMat!: THREE.MeshStandardMaterial;
  private hero!: HeroRig;
  private contactShadow!: THREE.Mesh;
  private webMesh!: THREE.Mesh;
  private webGlowMesh!: THREE.Mesh;
  private webSplatMesh!: THREE.Mesh;
  private cloudsGroup = new THREE.Group();
  private distantSkyline = new THREE.Group();
  private distantBiomeRanges: Record<Exclude<BiomeId, 'neon_city'>, THREE.Group> | null = null;
  private biomeAssets: BiomeSceneAssets | null = null;
  private biomePropPool: WorldObjectPool | null = null;
  private biomeManager = new BiomeManager(4242);
  private lastAnnouncedBiome: BiomeId = 'neon_city';
  private ambientParticleAccum = 0;
  private carsMesh!: THREE.InstancedMesh;
  private carCabinsMesh!: THREE.InstancedMesh;
  private carHeadlightsMesh!: THREE.InstancedMesh;
  private carTaillightsMesh!: THREE.InstancedMesh;
  private carData: Array<{ x: number; zOffset: number; speed: number; dir: number; color: THREE.Color }> = [];
  private hazardMat!: THREE.MeshStandardMaterial;
  private buildingMaterials: THREE.MeshStandardMaterial[] = [];
  private roofMat!: THREE.MeshStandardMaterial;
  private darkTrimMat!: THREE.MeshStandardMaterial;
  private roadMat!: THREE.MeshStandardMaterial;
  private beaconMat!: THREE.MeshBasicMaterial;
  private sharedRoadGeo!: THREE.PlaneGeometry;
  private sharedLampPoleGeo!: THREE.CylinderGeometry;
  private sharedLampBulbGeo!: THREE.BoxGeometry;
  private sharedLampPoolGeo!: THREE.PlaneGeometry;
  private sharedTrafficMastGeo!: THREE.CylinderGeometry;
  private sharedTrafficArmGeo!: THREE.BoxGeometry;
  private sharedTrafficHousingGeo!: THREE.BoxGeometry;
  private sharedTrafficLensGeo!: THREE.CircleGeometry;
  private sharedBeaconGeo!: THREE.SphereGeometry;
  private sharedUnitBoxGeo!: THREE.BoxGeometry;
  private sharedUnitCyl10Geo!: THREE.CylinderGeometry;
  private sharedUnitCyl6Geo!: THREE.CylinderGeometry;
  private sharedUnitCone10Geo!: THREE.ConeGeometry;
  private sharedMarkerOuterGeo!: THREE.RingGeometry;
  private sharedMarkerInnerGeo!: THREE.RingGeometry;
  private sharedMarkerOuterMat!: THREE.MeshBasicMaterial;
  private sharedMarkerInnerMat!: THREE.MeshBasicMaterial;
  private billboardMaterials: THREE.MeshStandardMaterial[] = [];

  // Pooled particle system
  private readonly MAX_PARTICLES = 160;
  private particlesMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // World chunks
  private chunks = new Map<number, ChunkVisuals>();
  private _anchorBuf: AnchorData[] = [];
  private rng = new SeededRng(1337);
  private genState: GeneratorState = createGeneratorState();
  private nextMissileId = 1;
  private missiles: ActiveMissile[] = [];
  private missilePool: ActiveMissile[] = [];
  private missileSpawnTimer = 6.0;

  // Game state
  private gameState: GameState = 'title';
  private settings: GameSettings;
  private bestScore = 0;
  private lives: number = WORLD.MAX_LIVES;
  private invulnTimer = 0;
  private dayCyclePhase = 0.08; // starts in bright warm daytime
  private readonly DAY_CYCLE_SECONDS = 110; // smooth full day->evening->night->dawn cycle
  private player: PlayerPhysicsState;
  private coinsCollected = 0;
  private nearMisses = 0;
  private nearMissBonus = 0;
  private sweetSpotBonus = 0;
  private combo = 0;
  private comboTimer = 0;
  private runTime = 0;
  private elapsedTime = 0;
  private deathReason = '';
  private fallTimer = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private activePowerUps = new Map<PowerUpType, number>();
  private currentLockedAnchor: AnchorData | null = null;
  private callout: FloatingCallout | null = null;
  private calloutTimer = 0;
  private nextCalloutId = 1;
  private webHandSide: -1 | 1 = 1;
  private webShootAnim = 1;
  private lastHudPush = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private pointerAimWorld: THREE.Vector3 | null = null;
  private touchActive = false;
  private touchPointerId: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchSteerX = 0;
  private touchSteerY = 0;
  private lastWebToggleTime = 0;

  // Camera smoothing
  private camPos = new THREE.Vector3(0, 19, 14);
  private camLook = new THREE.Vector3(0, 16, -24);
  private camRoll = 0;
  private camFov = 64;
  private swingCamBlend = 0;

  // Loop & adaptive mobile quality management (visual only — never affects physics)
  private readonly FIXED_DT = 1 / 60;
  private readonly MAX_FRAME_DT = 0.1;
  private physicsAccum = 0;
  private prevTickPos = new THREE.Vector3(0, 22, 0);
  private renderPos = new THREE.Vector3(0, 22, 0);
  private prevTickRoll = 0;
  private prevTickPitch = 0;
  private renderRoll = 0;
  private renderPitch = 0;
  private renderTime = 0;
  private airAnimPhase = 0;
  private windAmtSmoothed = 0;
  private frameId = 0;
  private lastFrameTs = 0;
  private disposed = false;
  private isHidden = false;
  private smoothedFps = 60;
  private lowFpsTimer = 0;
  private highFpsTimer = 0;
  private qualityTier: 'high' | 'balanced' | 'low' = 'high';
  private lastTrafficLightState = -1;
  private lastTrafficBoost = -1;
  private _lastBiomeDist = -1;
  private _cachedBiomeState: ReturnType<BiomeManager['getStateAtDistance']> | null = null;
  private _cachedBiomePalette: ReturnType<typeof blendBiomePalettes> | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private boundCleanup: Array<() => void> = [];

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    initialSettings: GameSettings,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.settings = { ...initialSettings };
    this.isSoftwareGl = detectSoftwareGl();

    try {
      const savedBest = Number(localStorage.getItem(STORAGE_BEST_KEY) || '0');
      if (Number.isFinite(savedBest) && savedBest > 0) this.bestScore = savedBest;
    } catch {
      // ignore storage errors
    }

    this.sound.applySettings(this.settings);
    this.player = this.createInitialPlayer();

    this.initScene();
    this.initEnvironment();
    this.initParticles();
    this.initInput();
    this.resetWorld(true);
    this.pushHud(true);

    document.body.dataset.state = this.gameState;
    this.renderer.render(this.scene, this.camera);
    this.lastFrameTs = performance.now();
    this.scheduleNextFrame();
  }

  private createInitialPlayer(): PlayerPhysicsState {
    return {
      pos: { x: 0, y: 18, z: 0 },
      vel: { x: 0, y: 2.0, z: -WORLD.BASE_FORWARD_SPEED },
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
      forwardSpeed: WORLD.BASE_FORWARD_SPEED,
    };
  }

  private initScene(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');

    this.container.appendChild(this.renderer.domElement);
    this.updateCachedCanvasRect();

    // Handle WebGL context loss safely
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    this.boundCleanup.push(() =>
      this.renderer.domElement.removeEventListener('webglcontextlost', onContextLost),
    );

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc8d4e3);
    this.scene.fog = new THREE.FogExp2(0xd4cfcf, 0.0044);

    // Mandatory RoomEnvironment PMREM studio reflection map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.2, 520);
    this.camera.position.copy(this.camPos);

    this.textures = createCityTextures(this.renderer);

    // Warm golden-hour sunlight key light + cool sky/ground HemisphereLight fill (animated by day/night cycle)
    this.hemiLight = new THREE.HemisphereLight(0xaad2ff, 0x70635a, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd29b, 1.85);
    this.sunLight.position.set(55, 88, 35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 190;
    this.sunLight.shadow.camera.left = -34;
    this.sunLight.shadow.camera.right = 34;
    this.sunLight.shadow.camera.top = 44;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle cool rim light from opposite flank
    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.52);
    this.rimLight.position.set(-45, 32, -60);
    this.scene.add(this.rimLight);

    // Shared architectural materials with yellow window emissive maps for night scenes
    this.buildingMaterials = this.textures.facades.map(
      (tex, idx) =>
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: this.textures.facadeEmissives[idx],
          emissive: new THREE.Color(0xffd268),
          emissiveIntensity: 0.0,
          color: 0xffffff,
          roughness: idx === 0 || idx === 2 ? 0.3 : 0.72,
          metalness: idx === 0 || idx === 2 ? 0.52 : 0.12,
        }),
    );
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    this.lampPoolMat = new THREE.MeshBasicMaterial({
      map: this.textures.lampPool,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.trafficRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    this.trafficYellowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    this.trafficGreenMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.roofMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.82,
      metalness: 0.12,
    });
    this.darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x263242,
      roughness: 0.5,
      metalness: 0.65,
    });
    this.hazardMat = new THREE.MeshStandardMaterial({
      map: this.textures.hazardStripe,
      color: 0xffffff,
      roughness: 0.52,
      metalness: 0.18,
    });
    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.road,
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.06,
    });
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    // Shared chunk geometries & materials flagged so chunk eviction never disposes them
    const markShared = <T extends THREE.BufferGeometry | THREE.Material>(obj: T): T => {
      obj.userData.sharedResource = true;
      return obj;
    };
    this.buildingMaterials.forEach(markShared);
    [
      this.lampBulbMat,
      this.lampPoolMat,
      this.trafficRedMat,
      this.trafficYellowMat,
      this.trafficGreenMat,
      this.roofMat,
      this.darkTrimMat,
      this.hazardMat,
      this.roadMat,
      this.beaconMat,
    ].forEach(markShared);
    this.sharedRoadGeo = markShared(
      new THREE.PlaneGeometry(WORLD.CANYON_HALF_WIDTH * 2 + 6, WORLD.CHUNK_LENGTH),
    );
    this.sharedLampPoleGeo = markShared(new THREE.CylinderGeometry(0.12, 0.16, 6.4, 6));
    this.sharedLampBulbGeo = markShared(new THREE.BoxGeometry(0.95, 0.28, 0.48));
    this.sharedLampPoolGeo = markShared(new THREE.PlaneGeometry(8.5, 8.5));
    this.sharedTrafficMastGeo = markShared(new THREE.CylinderGeometry(0.16, 0.2, 7.2, 6));
    this.sharedTrafficArmGeo = markShared(new THREE.BoxGeometry(4.2, 0.24, 0.24));
    this.sharedTrafficHousingGeo = markShared(new THREE.BoxGeometry(0.7, 1.85, 0.52));
    this.sharedTrafficLensGeo = markShared(new THREE.CircleGeometry(0.22, 8));
    this.sharedBeaconGeo = markShared(new THREE.SphereGeometry(0.45, 6, 6));
    this.sharedUnitBoxGeo = markShared(new THREE.BoxGeometry(1, 1, 1));
    this.sharedUnitCyl10Geo = markShared(new THREE.CylinderGeometry(1, 1, 1, 10));
    this.sharedUnitCyl6Geo = markShared(new THREE.CylinderGeometry(0.12, 0.55, 18, 6));
    this.sharedUnitCone10Geo = markShared(new THREE.ConeGeometry(2.15, 1.6, 10));
    this.sharedMarkerOuterGeo = markShared(new THREE.RingGeometry(1.75, 2.08, 24));
    this.sharedMarkerInnerGeo = markShared(new THREE.RingGeometry(0.5, 0.72, 20));
    this.sharedMarkerOuterMat = markShared(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.sharedMarkerInnerMat = markShared(
      new THREE.MeshBasicMaterial({
        color: 0xfca5a5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    this.billboardMaterials = this.textures.billboards.map((bbTex) =>
      markShared(
        new THREE.MeshStandardMaterial({
          map: bbTex,
          color: 0xffffff,
          roughness: 0.42,
          metalness: 0.12,
        }),
      ),
    );

    // Hero composite rig
    this.hero = createHeroModel();
    this.scene.add(this.hero.root);

    // Soft radial contact shadow projected directly on street below hero
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 3.8),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
      }),
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.04;
    this.scene.add(this.contactShadow);

    // Realistic spider-silk web line: fine pearl-white core + thin braided gossamer strand + anchor web-splat
    const webGeo = new THREE.CylinderGeometry(0.016, 0.014, 1, 6);
    webGeo.translate(0, 0.5, 0);
    this.webMesh = new THREE.Mesh(
      webGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf1f5f9,
        transparent: true,
        opacity: 0.92,
      }),
    );
    this.webMesh.visible = false;
    this.scene.add(this.webMesh);

    const webStrandGeo = new THREE.CylinderGeometry(0.0085, 0.0075, 1, 5);
    webStrandGeo.translate(0, 0.5, 0);
    this.webGlowMesh = new THREE.Mesh(
      webStrandGeo,
      new THREE.MeshBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      }),
    );
    this.webGlowMesh.visible = false;
    this.scene.add(this.webGlowMesh);

    this.webSplatMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.65, 1.65),
      new THREE.MeshBasicMaterial({
        map: this.textures.webSplat,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.webSplatMesh.visible = false;
    this.scene.add(this.webSplatMesh);

    // Pre-warm shaders once on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // ResizeObserver for clean container-matched sizing
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private initEnvironment(): void {
    // 1. Dynamic Shader Sky Dome following player (smooth Day -> Evening -> Night -> Dawn gradient)
    const skyGeo = new THREE.SphereGeometry(420, 24, 18);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x1e4c8a) },
        uMidColor: { value: new THREE.Color(0x4f8ac7) },
        uHorizonColor: { value: new THREE.Color(0xf0cda8) },
      },
      vertexShader: `
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        varying vec3 vLocalPos;
        void main() {
          float h = clamp(normalize(vLocalPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.30, h));
          col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);

    // Orbiting Sun (warm golden disc + soft radial glow)
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(24, 28),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false }),
    );
    const sunHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(132, 132),
      new THREE.MeshBasicMaterial({
        map: this.textures.celestialGlow,
        color: 0xffb35c,
        transparent: true,
        opacity: 0.72,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    sunHalo.position.z = -1.5;
    this.sunGroup.add(sunHalo);
    this.sunGroup.add(sunDisc);
    this.skyDome.add(this.sunGroup);

    // Orbiting Moon (crisp pale-silver disc + subtle crater shade + soft radial glow)
    const moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(18, 28),
      new THREE.MeshBasicMaterial({ color: 0xf1f5ff, fog: false }),
    );
    const moonHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(108, 108),
      new THREE.MeshBasicMaterial({
        map: this.textures.celestialGlow,
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.56,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    moonHalo.position.z = -1.5;
    const moonCrater1 = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 16),
      new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.45, fog: false }),
    );
    moonCrater1.position.set(-4.8, 3.6, 0.5);
    const moonCrater2 = new THREE.Mesh(
      new THREE.CircleGeometry(2.9, 14),
      new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.38, fog: false }),
    );
    moonCrater2.position.set(5.4, -3.0, 0.5);
    this.moonGroup.add(moonHalo);
    this.moonGroup.add(moonDisc);
    this.moonGroup.add(moonCrater1);
    this.moonGroup.add(moonCrater2);
    this.skyDome.add(this.moonGroup);

    // Starfield on upper sky dome (fades in smoothly at evening/night)
    const starCount = 260;
    const starPositions = new Float32Array(starCount * 3);
    let starSeed = 9187;
    const starRand = () => {
      starSeed = (1664525 * starSeed + 1013904223) >>> 0;
      return starSeed / 4294967296;
    };
    for (let i = 0; i < starCount; i++) {
      const theta = starRand() * Math.PI * 2;
      const phi = 0.14 + starRand() * 1.15;
      const r = 385;
      starPositions[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
      starPositions[i * 3 + 1] = Math.sin(phi) * r;
      starPositions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
    }
    const starsGeo = new THREE.BufferGeometry();
    starsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starsMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 2.2,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.starsPoints = new THREE.Points(starsGeo, starsMat);
    this.skyDome.add(this.starsPoints);

    // 2. World-space stylized multi-puff clouds that drift, pass overhead, fade out behind, and fade in ahead
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfff5eb,
      roughness: 0.96,
      metalness: 0.0,
    });
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    this.cloudItems = [];
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xfff5eb,
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const cGroup = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, mat);
        m.position.set((p - 1.5) * 8.5, (p % 2) * 3.1, ((p * 3) % 5) - 2);
        m.scale.set(8.8 + (p % 2) * 4.2, 4.2 + (p % 2) * 1.4, 6.2);
        cGroup.add(m);
      }
      const x = (i % 2 === 0 ? -1 : 1) * (18 + ((i * 23) % 120));
      const y = 76 + ((i * 13) % 34);
      const z = -i * 27 - 15;
      cGroup.position.set(x, y, z);
      this.cloudsGroup.add(cGroup);
      this.cloudItems.push({
        group: cGroup,
        mat,
        x,
        y,
        z,
        driftX: (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 4) * 0.45),
        driftZ: 2.2 + (i % 5) * 0.65,
        maxOpacity: 0.78 + (i % 3) * 0.08,
      });
    }
    this.scene.add(this.cloudsGroup);

    // 2b. High-speed 3D rushing wind streaks (emerge vividly past 165-180+ km/h)
    this.windStreakMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const streakGeo = new THREE.BoxGeometry(0.055, 0.055, 1);
    this.windStreaks = [];
    for (let i = 0; i < 28; i++) {
      const mesh = new THREE.Mesh(streakGeo, this.windStreakMat);
      mesh.visible = false;
      const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.27;
      const radius = 6.5 + (i % 5) * 2.4;
      const ox = Math.cos(angle) * radius;
      const oy = Math.sin(angle) * radius * 0.58;
      const zOffset = -((i * 7.3) % 58);
      const len = 4.5 + (i % 4) * 2.6;
      mesh.scale.set(1, 1, len);
      this.scene.add(mesh);
      this.windStreaks.push({
        mesh,
        ox,
        oy,
        zOffset,
        len,
        speedMult: 0.85 + (i % 4) * 0.22,
      });
    }

    // 3. Distant skyscraper skyline silhouettes flanking the horizon (cross-faded with biome ranges)
    this.skylineMat = new THREE.MeshStandardMaterial({
      color: 0x8ea4bd,
      roughness: 0.85,
      metalness: 0.1,
      transparent: true,
      opacity: 1,
    });
    const farBox = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 28; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const w = 18 + (i * 7) % 18;
      const h = 85 + (i * 23) % 120;
      const d = 18 + (i * 11) % 16;
      const m = new THREE.Mesh(farBox, this.skylineMat);
      m.scale.set(w, h, d);
      m.position.set(side * (62 + (i * 13) % 68), h * 0.5 - 4, -i * 18);
      this.distantSkyline.add(m);
    }
    this.scene.add(this.distantSkyline);

    // 3b. Shared biome assets, scenery pool & distant mountain/mesa/peak/canyon horizon ranges
    this.biomeAssets = new BiomeSceneAssets(this.renderer.capabilities.getMaxAnisotropy());
    this.biomePropPool = new WorldObjectPool(this.biomeAssets, 80);
    this.distantBiomeRanges = createDistantBiomeRanges(this.biomeAssets);
    (Object.values(this.distantBiomeRanges) as THREE.Group[]).forEach((grp) => {
      this.scene.add(grp);
    });

    // 4. Instanced sleek urban cars (lower body + tinted roof cabin + lights)
    const carCount = 14;
    const carGeo = new THREE.BoxGeometry(1.92, 0.86, 4.25);
    const carMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.55,
    });
    this.carsMesh = new THREE.InstancedMesh(carGeo, carMat, carCount);
    this.carsMesh.frustumCulled = false;

    const cabinGeo = new THREE.BoxGeometry(1.62, 0.56, 2.18);
    const cabinMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.22,
      metalness: 0.72,
    });
    this.carCabinsMesh = new THREE.InstancedMesh(cabinGeo, cabinMat, carCount);
    this.carCabinsMesh.frustumCulled = false;

    const headGeo = new THREE.BoxGeometry(1.52, 0.18, 0.16);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    this.carHeadlightsMesh = new THREE.InstancedMesh(headGeo, headMat, carCount);
    this.carHeadlightsMesh.frustumCulled = false;

    const tailGeo = new THREE.BoxGeometry(1.52, 0.16, 0.16);
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    this.carTaillightsMesh = new THREE.InstancedMesh(tailGeo, tailMat, carCount);
    this.carTaillightsMesh.frustumCulled = false;

    const palette = [0x334155, 0xcbd5e1, 0x1e3a5f, 0x6b2c35, 0x475569, 0xe2e8f0];
    const lanes = [-10.5, -4.5, 4.5, 10.5];
    for (let i = 0; i < carCount; i++) {
      const laneIdx = i % lanes.length;
      const dir = laneIdx < 2 ? 1 : -1;
      const col = new THREE.Color(palette[i % palette.length]);
      this.carsMesh.setColorAt(i, col);
      this.carData.push({
        x: lanes[laneIdx],
        zOffset: (i * 29 + laneIdx * 17) % 360,
        speed: 14 + (i % 4) * 3.5,
        dir,
        color: col,
      });
    }
    if (this.carsMesh.instanceColor) this.carsMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.carsMesh);
    this.scene.add(this.carCabinsMesh);
    this.scene.add(this.carHeadlightsMesh);
    this.scene.add(this.carTaillightsMesh);

    this.applyDayNightLighting();
  }

  private initParticles(): void {
    const geo = new THREE.OctahedronGeometry(0.28, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particlesMesh = new THREE.InstancedMesh(geo, mat, this.MAX_PARTICLES);
    this.particlesMesh.frustumCulled = false;

    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        scale: 1,
        color: white.clone(),
      });
      this.particlesMesh.setMatrixAt(i, zero);
      this.particlesMesh.setColorAt(i, white);
    }
    this.particlesMesh.instanceMatrix.needsUpdate = true;
    if (this.particlesMesh.instanceColor) this.particlesMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particlesMesh);
  }

  private spawnBurst(
    pos: THREE.Vector3,
    hexColor: number,
    count: number,
    speed: number,
    life = 0.55,
    scale = 1.0,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.MAX_PARTICLES;
      slot.active = true;
      slot.pos.copy(pos);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI - Math.PI * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.75);
      slot.vel.set(
        Math.cos(theta) * Math.cos(phi) * spd,
        Math.sin(phi) * spd + 2.2,
        Math.sin(theta) * Math.cos(phi) * spd,
      );
      slot.life = life * (0.7 + Math.random() * 0.5);
      slot.maxLife = slot.life;
      slot.scale = scale * (0.7 + Math.random() * 0.6);
      slot.color.setHex(hexColor);
      slot.ambient = false;
    }
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particlesMesh.setMatrixAt(i, _mat4);
        continue;
      }
      if (!p.ambient) p.vel.y -= 9.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = p.life / p.maxLife;
      const s = p.ambient ? p.scale * Math.min(1, t * 2.5) : p.scale * t;
      _scale.setScalar(s);
      _quat.identity();
      _mat4.compose(p.pos, _quat, _scale);
      this.particlesMesh.setMatrixAt(i, _mat4);
      this.particlesMesh.setColorAt(i, p.color);
    }
    if (anyChanged) {
      this.particlesMesh.instanceMatrix.needsUpdate = true;
      if (this.particlesMesh.instanceColor) this.particlesMesh.instanceColor.needsUpdate = true;
    }
  }

  private initInput(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      const wasHeld = this.keys.has(e.code);
      this.keys.add(e.code);

      if (e.code === 'KeyM' && !wasHeld) {
        this.toggleMute();
        return;
      }
      if (e.code === 'KeyV' && !wasHeld) {
        this.togglePerspective();
        return;
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && !wasHeld) {
        if (this.gameState === 'playing') this.pause();
        else if (this.gameState === 'paused') this.resume();
        return;
      }
      if (e.code === 'KeyR' && !wasHeld && (this.gameState === 'playing' || this.gameState === 'gameover' || this.gameState === 'paused')) {
        this.startRun();
        return;
      }
      if (this.gameState === 'title' && (e.code === 'Space' || e.code === 'Enter') && !wasHeld) {
        this.startRun();
        return;
      }
      if (this.gameState === 'gameover' && (e.code === 'Space' || e.code === 'Enter') && !wasHeld) {
        this.startRun();
        return;
      }
      if (this.gameState === 'playing' && e.code === 'Space' && !wasHeld && !this.player.isFalling) {
        this.tryAttachWeb(null);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if (this.gameState === 'playing' && e.code === 'Space' && !this.mouseDown && !this.touchActive) {
        this.tryReleaseWeb();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.target !== this.renderer.domElement) return;
      this.sound.unlock();
      if (this.gameState !== 'playing' || this.player.isFalling) return;

      if (e.pointerType === 'touch') {
        if (this.touchPointerId !== null) return;
        this.touchPointerId = e.pointerId;
        this.touchActive = true;
        this.touchStartX = e.clientX;
        this.touchStartY = e.clientY;
        this.touchSteerX = 0;
        this.touchSteerY = 0;
        this.tryAttachWeb(null);
        return;
      }

      if (e.button === 2) {
        this.tryReleaseWeb();
        return;
      }
      if (e.button === 0) {
        this.mouseDown = true;
        this.updatePointerAim(e.clientX, e.clientY);
        this.tryAttachWeb(this.pointerAimWorld);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.gameState !== 'playing') return;
      if (e.pointerType === 'touch' && this.touchActive && e.pointerId === this.touchPointerId) {
        const dx = e.clientX - this.touchStartX;
        const dy = this.touchStartY - e.clientY;
        const sens = this.settings.sensitivity;
        this.touchSteerX = clamp((dx / 95) * sens, -1, 1);
        this.touchSteerY = clamp((dy / 95) * sens, -1, 1);
        return;
      }
      if (this.mouseDown) {
        this.updatePointerAim(e.clientX, e.clientY);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (this.touchPointerId !== e.pointerId) return;
        this.touchPointerId = null;
        this.touchActive = false;
        this.touchSteerX = 0;
        this.touchSteerY = 0;
        if (this.gameState === 'playing') this.tryReleaseWeb();
        return;
      }
      if (e.button === 0) {
        this.mouseDown = false;
        if (this.gameState === 'playing' && !this.keys.has('Space')) {
          this.tryReleaseWeb();
        }
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (e.target === this.renderer.domElement) e.preventDefault();
    };

    const clearHeld = () => {
      this.keys.clear();
      this.mouseDown = false;
      this.touchPointerId = null;
      this.touchActive = false;
      this.touchSteerX = 0;
      this.touchSteerY = 0;
    };

    const onVisibility = () => {
      this.isHidden = document.hidden;
      if (document.hidden) {
        clearHeld();
        cancelAnimationFrame(this.frameId);
        window.clearTimeout(this.frameId);
        if (this.gameState === 'playing') {
          this.pause();
        } else {
          this.sound.updateWind(0, false, false);
          this.sound.stopMusic();
        }
      } else {
        this.lastFrameTs = performance.now();
        this.scheduleNextFrame();
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', onVisibility);
    this.renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    this.renderer.domElement.addEventListener('contextmenu', onContextMenu);

    this.boundCleanup.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', onVisibility);
      this.renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      this.renderer.domElement.removeEventListener('contextmenu', onContextMenu);
    });
  }

  private updateCachedCanvasRect(): void {
    const r = this.renderer?.domElement?.getBoundingClientRect();
    if (r && r.width > 0 && r.height > 0) {
      this.cachedRect.left = r.left;
      this.cachedRect.top = r.top;
      this.cachedRect.width = r.width;
      this.cachedRect.height = r.height;
    }
  }

  private updatePointerAim(clientX: number, clientY: number): void {
    const rect = this.cachedRect;
    if (!rect.width || !rect.height) return;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    _aimPlane.constant = -(this.player.pos.z - 28);
    if (!this.pointerAimWorld) this.pointerAimWorld = new THREE.Vector3();
    _raycaster.ray.intersectPlane(_aimPlane, this.pointerAimWorld);
  }

  private getSteerInput(): { steerX: number; steerY: number } {
    let steerX = 0;
    let steerY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) steerY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) steerY -= 1;
    if (this.touchActive) {
      steerX = clamp(steerX + this.touchSteerX, -1, 1);
      steerY = clamp(steerY + this.touchSteerY, -1, 1);
    }
    const sens = this.settings.sensitivity;
    _steerBuf.steerX = clamp(steerX * sens, -1, 1);
    _steerBuf.steerY = clamp(steerY * sens, -1, 1);
    return _steerBuf;
  }

  private getAllAnchors(): AnchorData[] {
    const buf = this._anchorBuf ?? (this._anchorBuf = []);
    buf.length = 0;
    for (const cv of this.chunks.values()) {
      const anchors = cv.data.anchors;
      for (let i = 0; i < anchors.length; i++) {
        buf.push(anchors[i]);
      }
    }
    return buf;
  }

  private findAnchorById(id: number | null): AnchorData | null {
    if (id === null) return null;
    for (const cv of this.chunks.values()) {
      const anchors = cv.data.anchors;
      for (let i = 0; i < anchors.length; i++) {
        if (anchors[i].id === id) return anchors[i];
      }
    }
    return null;
  }

  private tryAttachWeb(aimWorld: THREE.Vector3 | null): void {
    const now = performance.now();
    if (now - this.lastWebToggleTime < 45) return;
    this.lastWebToggleTime = now;

    const { steerX } = this.getSteerInput();
    const exclude = this.player.isSwinging ? this.player.anchorId : null;
    const anchor = findBestAnchor(
      this.player.pos,
      this.player.vel,
      this.getAllAnchors(),
      steerX,
      exclude,
      aimWorld,
    );
    if (!anchor) return;

    const superSwing = this.activePowerUps.has('superswing');
    attachWeb(this.player, anchor, superSwing);
    this.webHandSide = anchor.pos.x >= this.player.pos.x ? 1 : -1;
    this.webShootAnim = 0;
    this.sound.playWebShoot();
    this.sound.playWebAttach();

    _v1.set(anchor.pos.x, anchor.pos.y, anchor.pos.z);
    this.spawnBurst(_v1, 0xf1f5f9, 5, 4.2, 0.28, 0.55);
  }

  private tryReleaseWeb(): void {
    if (!this.player.isSwinging) return;
    const superSwing = this.activePowerUps.has('superswing');
    const res = releaseWeb(this.player, superSwing);
    if (!res.released) return;

    this.sound.playWebRelease(res.sweetSpot);
    if (res.sweetSpot) {
      this.sweetSpotBonus += 150;
      this.camFov = Math.min(82, this.camFov + 4.5);
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.16);
      _v1.set(this.player.pos.x, this.player.pos.y, this.player.pos.z);
      this.spawnBurst(_v1, 0xfbbf24, 12, 9.5, 0.48, 0.85);
      this.showCallout('Sweet Release', '+150', 'gold');
    }
  }

  private showCallout(
    label: string,
    sublabel: string | undefined,
    tone: FloatingCallout['tone'],
  ): void {
    this.callout = { id: this.nextCalloutId++, label, sublabel, tone };
    this.calloutTimer = 1.05;
  }

  private releaseChunkProps(cv: ChunkVisuals): void {
    if (!cv.pooledProps || cv.pooledProps.length === 0) return;
    if (this.biomePropPool) {
      for (let i = 0; i < cv.pooledProps.length; i++) {
        this.biomePropPool.release(cv.pooledProps[i]);
      }
    }
    cv.pooledProps.length = 0;
  }

  private clearChunks(): void {
    this.chunks.forEach((cv) => {
      this.releaseChunkProps(cv);
      this.scene.remove(cv.group);
      disposeObjectResources(cv.group);
    });
    this.chunks.clear();
  }

  private recycleMissile(m: ActiveMissile): void {
    this.scene.remove(m.mesh);
    this.scene.remove(m.markerMesh);
    if (!this.missilePool) {
      disposeObjectResources(m.mesh);
      disposeObjectResources(m.markerMesh);
      return;
    }
    m.mesh.visible = false;
    m.markerMesh.visible = false;
    this.missilePool.push(m);
  }

  private clearMissiles(): void {
    for (const m of this.missiles) {
      this.recycleMissile(m);
    }
    this.missiles = [];
  }

  private disposePooledMissiles(): void {
    if (!this.missilePool) return;
    for (const m of this.missilePool) {
      disposeObjectResources(m.mesh);
      disposeObjectResources(m.markerMesh);
    }
    this.missilePool = [];
  }

  private resetWorld(isTitleAutopilot: boolean): void {
    this.clearChunks();
    this.clearMissiles();

    const runSeed = isTitleAutopilot ? 4242 : Date.now() & 0xffffff;
    this.rng = new SeededRng(runSeed);
    const lockedBiome: BiomeId | null =
      this.settings.biomeMode === 'auto' ? null : this.settings.biomeMode;
    this.biomeManager = new BiomeManager(runSeed, BIOME_CONFIGS, lockedBiome);
    this._lastBiomeDist = -1;
    this._cachedBiomeState = null;
    this._cachedBiomePalette = null;
    this.lastTrafficLightState = -1;
    this.lastAnnouncedBiome = lockedBiome ?? 'neon_city';
    this.ambientParticleAccum = 0;
    this.genState = createGeneratorState();
    this.player = this.createInitialPlayer();
    this.physicsAccum = 0;
    this.prevTickPos.set(this.player.pos.x, this.player.pos.y, this.player.pos.z);
    this.renderPos.set(this.player.pos.x, this.player.pos.y, this.player.pos.z);
    this.prevTickRoll = this.player.rollAngle;
    this.prevTickPitch = this.player.pitchAngle;
    this.renderRoll = this.player.rollAngle;
    this.renderPitch = this.player.pitchAngle;
    this.airAnimPhase = 0;
    this.windAmtSmoothed = 0;
    this.lives = WORLD.MAX_LIVES;
    this.invulnTimer = 0;
    this.coinsCollected = 0;
    this.nearMisses = 0;
    this.nearMissBonus = 0;
    this.sweetSpotBonus = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.runTime = 0;
    this.fallTimer = 0;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.deathReason = '';
    this.activePowerUps.clear();
    this.callout = null;
    this.calloutTimer = 0;
    this.missileSpawnTimer = 8.5;
    this.currentLockedAnchor = null;
    this.keys.clear();
    this.mouseDown = false;
    this.touchActive = false;

    if (this.settings.timeOfDay === 'day') this.dayCyclePhase = 0.08;
    else if (this.settings.timeOfDay === 'evening') this.dayCyclePhase = 0.34;
    else if (this.settings.timeOfDay === 'night') this.dayCyclePhase = 0.65;
    else if (isTitleAutopilot) this.dayCyclePhase = 0.08;
    else this.dayCyclePhase = 0.08;
    this.applyDayNightLighting();

    for (let idx = -1; idx <= WORLD.VISIBLE_CHUNKS_AHEAD; idx++) {
      this.ensureChunk(Math.max(0, idx));
    }

    this.camPos.set(0, 21.5, 13);
    this.camLook.set(0, 16, -24);
    this.camRoll = 0;
    this.camFov = 64;
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
    this.syncHeroVisuals(0.016);
  }

  private ensureChunk(index: number): void {
    if (this.chunks.has(index)) return;
    const isChill = this.settings.mode === 'chill' && this.gameState !== 'title';
    const chunkCenterDist = Math.max(0, (index + 0.5) * WORLD.CHUNK_LENGTH);
    const biomeState = this.biomeManager
      ? this.biomeManager.getStateAtDistance(chunkCenterDist)
      : {
          currentBiome: 'neon_city' as BiomeId,
          nextBiome: 'neon_city' as BiomeId,
          dominantBiome: 'neon_city' as BiomeId,
          transitionBlend: 0,
        };
    const data = generateChunk(index, this.rng, this.genState, {
      chill: isChill,
      biome: biomeState.currentBiome,
      nextBiome: biomeState.nextBiome,
      biomeBlend: biomeState.transitionBlend,
    });
    const chunkBiome = data.biome ?? 'neon_city';
    const chunkNextBiome = data.nextBiome ?? chunkBiome;
    const chunkBlend = data.biomeBlend ?? 0;
    const dominantBiome = chunkBlend >= 0.5 ? chunkNextBiome : chunkBiome;
    const cityWeight =
      chunkBiome === 'neon_city' && chunkNextBiome === 'neon_city'
        ? 1
        : chunkBiome === 'neon_city'
        ? 1 - chunkBlend
        : chunkNextBiome === 'neon_city'
        ? chunkBlend
        : 0;

    const group = new THREE.Group();
    const anchorMeshes = new Map<number, THREE.Group>();
    const obstacleMeshes = new Map<number, THREE.Group>();
    const coinMeshes = new Map<number, THREE.Object3D>();
    const powerUpMeshes = new Map<number, THREE.Group>();
    const anchorRefs: AnchorAnimRef[] = [];
    const powerUpRefs: PowerUpAnimRef[] = [];
    const coinList: THREE.Object3D[] = [];
    const droneRotors: THREE.Object3D[] = [];
    const wireSparks: THREE.Object3D[] = [];
    const pooledProps: THREE.Group[] = [];

    // Natural biome ground, river/drybed, flanks, trees, cactuses, rocks, peaks & canyon pillars
    if (cityWeight < 0.99 && this.biomeAssets && this.biomePropPool) {
      const naturalBiome: BiomeId =
        dominantBiome !== 'neon_city'
          ? dominantBiome
          : chunkBiome !== 'neon_city'
          ? chunkBiome
          : chunkNextBiome;
      populateBiomeTerrainAndScenery(
        naturalBiome,
        data.zStart,
        index,
        group,
        pooledProps,
        this.biomePropPool,
        this.biomeAssets,
        cityWeight,
      );
    }

    // Road deck + sidewalks (Neon City & city transition zones only)
    if (cityWeight > 0.12) {
      const roadMesh = new THREE.Mesh(this.sharedRoadGeo, this.roadMat);
      roadMesh.rotation.x = -Math.PI / 2;
      roadMesh.position.set(0, 0, data.zStart - WORLD.CHUNK_LENGTH * 0.5);
      roadMesh.receiveShadow = true;
      freezeStatic(roadMesh);
      group.add(roadMesh);

      // Grounded urban alley floor slab beneath buildings so sky horizon never peeks through gaps
      const alleySlab = new THREE.Mesh(this.sharedUnitBoxGeo, this.roofMat);
      alleySlab.scale.set(120, 0.16, WORLD.CHUNK_LENGTH);
      alleySlab.position.set(0, -0.1, data.zStart - WORLD.CHUNK_LENGTH * 0.5);
      alleySlab.receiveShadow = true;
      freezeStatic(alleySlab);
      group.add(alleySlab);
    }

    // Streetlight poles + warm glow pools & sparser traffic signals (Neon City sections)
    if (cityWeight > 0.4) {
      for (let lz = 0; lz < 2; lz++) {
        const pz = data.zStart - 16 - lz * 32;
        for (const s of [-1, 1]) {
          const pole = new THREE.Mesh(this.sharedLampPoleGeo, this.darkTrimMat);
          pole.position.set(s * 17.5, 3.2, pz);
          freezeStatic(pole);
          group.add(pole);
          const bulb = new THREE.Mesh(this.sharedLampBulbGeo, this.lampBulbMat);
          bulb.position.set(s * 16.9, 6.3, pz);
          freezeStatic(bulb);
          group.add(bulb);
          const pool = new THREE.Mesh(this.sharedLampPoolGeo, this.lampPoolMat);
          pool.rotation.x = -Math.PI / 2;
          pool.position.set(s * 15.8, 0.06, pz);
          freezeStatic(pool);
          group.add(pool);
        }
      }

      // Traffic light signal masts on every other chunk near crosswalk
      if (data.index % 2 === 0) {
        const tz = data.zStart - 5.5;
        for (const s of [-1, 1]) {
          const mast = new THREE.Mesh(this.sharedTrafficMastGeo, this.darkTrimMat);
          mast.position.set(s * 16.8, 3.6, tz);
          freezeStatic(mast);
          group.add(mast);
          const arm = new THREE.Mesh(this.sharedTrafficArmGeo, this.darkTrimMat);
          arm.position.set(s * 14.8, 6.9, tz);
          freezeStatic(arm);
          group.add(arm);
          const housing = new THREE.Mesh(this.sharedTrafficHousingGeo, this.darkTrimMat);
          housing.position.set(s * 13.0, 6.5, tz);
          freezeStatic(housing);
          group.add(housing);
          const red = new THREE.Mesh(this.sharedTrafficLensGeo, this.trafficRedMat);
          red.position.set(s * 13.0, 7.02, tz + 0.28);
          freezeStatic(red);
          const yel = new THREE.Mesh(this.sharedTrafficLensGeo, this.trafficYellowMat);
          yel.position.set(s * 13.0, 6.5, tz + 0.28);
          freezeStatic(yel);
          const grn = new THREE.Mesh(this.sharedTrafficLensGeo, this.trafficGreenMat);
          grn.position.set(s * 13.0, 5.98, tz + 0.28);
          freezeStatic(grn);
          group.add(red, yel, grn);
        }
      }
    }

    // Buildings with grounded podium bases & composite rooftop details (static matrices frozen)
    for (const b of data.buildings) {
      const bMat = this.buildingMaterials[b.styleIndex % this.buildingMaterials.length];
      const box = new THREE.Mesh(this.sharedUnitBoxGeo, bMat);
      box.scale.set(b.width, b.height, b.depth);
      box.position.set(b.x, b.height * 0.5, b.z);
      box.castShadow = false;
      box.receiveShadow = true;
      freezeStatic(box);
      group.add(box);

      // Street-level architectural podium / lobby base band grounding tower to sidewalk
      const podium = new THREE.Mesh(this.sharedUnitBoxGeo, this.darkTrimMat);
      podium.scale.set(b.width + 0.45, 4.6, b.depth + 0.45);
      podium.position.set(b.x, 2.3, b.z);
      freezeStatic(podium);
      group.add(podium);

      const cornice = new THREE.Mesh(this.sharedUnitBoxGeo, this.roofMat);
      cornice.scale.set(b.width + 0.72, 0.55, b.depth + 0.72);
      cornice.position.set(b.x, 4.75, b.z);
      freezeStatic(cornice);
      group.add(cornice);

      // Rooftop parapet trim
      const cap = new THREE.Mesh(this.sharedUnitBoxGeo, this.roofMat);
      cap.scale.set(b.width + 0.6, 1.2, b.depth + 0.6);
      cap.position.set(b.x, b.height + 0.4, b.z);
      freezeStatic(cap);
      group.add(cap);

      if (b.hasPenthouse) {
        const phW = b.width * 0.5;
        const phD = b.depth * 0.48;
        const phH = 4.2;
        const ph = new THREE.Mesh(this.sharedUnitBoxGeo, this.roofMat);
        ph.scale.set(phW, phH, phD);
        ph.position.set(b.x, b.height + phH * 0.5 + 0.6, b.z);
        freezeStatic(ph);
        group.add(ph);
      }

      if (b.hasWaterTower) {
        const tank = new THREE.Mesh(this.sharedUnitCyl10Geo, this.darkTrimMat);
        tank.scale.set(1.9, 3.4, 1.9);
        tank.position.set(b.x - b.side * (b.width * 0.2), b.height + 4.2, b.z + 2.5);
        freezeStatic(tank);
        group.add(tank);
        const cone = new THREE.Mesh(this.sharedUnitCone10Geo, this.roofMat);
        cone.position.set(b.x - b.side * (b.width * 0.2), b.height + 6.6, b.z + 2.5);
        freezeStatic(cone);
        group.add(cone);
      }

      if (b.hasSpire) {
        const spire = new THREE.Mesh(this.sharedUnitCyl6Geo, this.darkTrimMat);
        spire.position.set(b.x, b.height + 9.5, b.z);
        freezeStatic(spire);
        group.add(spire);
        const beacon = new THREE.Mesh(this.sharedBeaconGeo, this.beaconMat);
        beacon.position.set(b.x, b.height + 18.6, b.z);
        freezeStatic(beacon);
        group.add(beacon);
      }

      if (b.hasBillboard && this.billboardMaterials.length > 0) {
        const bbMat =
          this.billboardMaterials[
            Math.abs(Math.round(b.z + b.billboardY)) % this.billboardMaterials.length
          ];
        const frame = new THREE.Mesh(this.sharedUnitBoxGeo, this.darkTrimMat);
        frame.scale.set(0.32, 4.5, 10.6);
        frame.position.set(b.x - b.side * (b.width * 0.5 + 0.22), b.billboardY, b.z);
        freezeStatic(frame);
        group.add(frame);

        const bb = new THREE.Mesh(this.sharedUnitBoxGeo, bbMat);
        bb.scale.set(0.08, 4.1, 10.2);
        bb.position.set(b.x - b.side * (b.width * 0.5 + 0.4), b.billboardY, b.z);
        freezeStatic(bb);
        group.add(bb);
      }
    }

    // Anchors (cache ring & core references once on spawn; biome-matched structural supports)
    for (const a of data.anchors) {
      const mesh =
        dominantBiome !== 'neon_city' && this.biomeAssets
          ? createBiomeAnchorMesh(dominantBiome, a.side, a.pos.x, this.biomeAssets)
          : createAnchorMesh(a.kind, a.side, a.pos.x, this.hazardMat);
      mesh.position.set(a.pos.x, a.pos.y, a.pos.z);
      group.add(mesh);
      anchorMeshes.set(a.id, mesh);
      anchorRefs.push({
        id: a.id,
        ring: mesh.getObjectByName('anchorRing') ?? null,
        core: mesh.getObjectByName('anchorCore') ?? null,
      });
    }

    // Obstacles (biome-matched meshes honoring exact ObstacleBox collision dimensions)
    for (const o of data.obstacles) {
      const vTex = this.textures.vintageSigns[o.id % this.textures.vintageSigns.length];
      const mesh = this.biomeAssets
        ? createBiomeObstacleMesh(o, this.biomeAssets, this.hazardMat, vTex, this.textures.gantrySign)
        : createObstacleMesh(o, this.hazardMat, vTex, this.textures.gantrySign);
      group.add(mesh);
      obstacleMeshes.set(o.id, mesh);
      if (o.kind === 'drone' || o.kind === 'wire') {
        for (let ci = 0; ci < mesh.children.length; ci++) {
          const child = mesh.children[ci];
          if (child.name === 'droneRotor') droneRotors.push(child);
          else if (child.name === 'wireSpark') wireSparks.push(child);
        }
      }
    }

    // Coins
    for (const c of data.coins) {
      const mesh = createCoinMesh();
      mesh.position.set(c.pos.x, c.pos.y, c.pos.z);
      group.add(mesh);
      coinMeshes.set(c.id, mesh);
      coinList.push(mesh);
    }

    // Power-ups (cache ring references once on spawn)
    for (const p of data.powerUps) {
      const mesh = createPowerUpMesh(p.type);
      mesh.position.set(p.pos.x, p.pos.y, p.pos.z);
      group.add(mesh);
      powerUpMeshes.set(p.id, mesh);
      powerUpRefs.push({
        mesh,
        ring1: mesh.getObjectByName('puRing') ?? null,
        ring2: mesh.getObjectByName('puRing2') ?? null,
      });
    }

    this.scene.add(group);
    this.chunks.set(index, {
      data,
      group,
      anchorMeshes,
      obstacleMeshes,
      coinMeshes,
      powerUpMeshes,
      anchorRefs,
      powerUpRefs,
      coinList,
      droneRotors,
      wireSparks,
      pooledProps,
    });
  }

  private manageChunks(): void {
    const currentIdx = Math.max(0, Math.floor(-this.player.pos.z / WORLD.CHUNK_LENGTH));
    for (let i = currentIdx - WORLD.VISIBLE_CHUNKS_BEHIND; i <= currentIdx + WORLD.VISIBLE_CHUNKS_AHEAD; i++) {
      if (i >= 0) this.ensureChunk(i);
    }
    const minKeep = currentIdx - WORLD.VISIBLE_CHUNKS_BEHIND - 1;
    this.chunks.forEach((cv, key) => {
      if (key < minKeep) {
        this.releaseChunkProps(cv);
        this.scene.remove(cv.group);
        disposeObjectResources(cv.group);
        this.chunks.delete(key);
      }
    });
  }

  private spawnMissile(): void {
    const startX = clamp(this.player.pos.x + (Math.random() - 0.5) * 14, -12, 12);
    const startY = clamp(this.player.pos.y + (Math.random() - 0.5) * 6, 8, 28);
    const startZ = this.player.pos.z + 68;

    let m = this.missilePool?.pop();
    if (!m) {
      const mesh = createMissileMesh();
      const markerMesh = new THREE.Group();
      const outerRing = new THREE.Mesh(
        this.sharedMarkerOuterGeo,
        this.sharedMarkerOuterMat,
      );
      const innerRing = new THREE.Mesh(
        this.sharedMarkerInnerGeo,
        this.sharedMarkerInnerMat,
      );
      markerMesh.add(outerRing);
      markerMesh.add(innerRing);
      m = {
        id: 0,
        pos: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        mesh,
        markerMesh,
        plume: mesh.getObjectByName('missilePlume') ?? null,
        life: 10,
        alerted: false,
        nearMissed: false,
        smokeTimer: 0,
      };
    }

    m.id = this.nextMissileId++;
    m.pos.set(startX, startY, startZ);
    m.prevPos.set(startX, startY, startZ);
    m.vel.set(0, 0, -(this.player.forwardSpeed + 18));
    m.life = 10;
    m.alerted = false;
    m.nearMissed = false;
    m.smokeTimer = 0;

    m.mesh.position.set(startX, startY, startZ);
    m.mesh.visible = true;
    m.markerMesh.position.set(startX, startY, this.player.pos.z);
    m.markerMesh.rotation.z = 0;
    m.markerMesh.scale.setScalar(1);
    m.markerMesh.visible = true;

    this.scene.add(m.mesh);
    this.scene.add(m.markerMesh);
    this.missiles.push(m);
    this.sound.playMissileAlert();
  }

  private handleObstacleCollision(reason: string): void {
    if (this.player.isFalling) return;
    if (this.settings.mode === 'chill') return;
    if (this.invulnTimer > 0) return;

    if (this.activePowerUps.has('shield')) {
      this.activePowerUps.delete('shield');
      this.sound.playShieldBreak();
      this.hitstopTimer = 0.055;
      this.shakeTrauma = 0.65;
      _v1.set(this.player.pos.x, this.player.pos.y, this.player.pos.z);
      this.spawnBurst(_v1, 0x38bdf8, 24, 14, 0.7, 1.3);
      this.showCallout('Shield Saved You', undefined, 'cyan');
      this.player.vel.y = Math.max(this.player.vel.y, 7.5);
      return;
    }

    this.lives = Math.max(0, this.lives - 1);
    _v1.set(this.player.pos.x, this.player.pos.y, this.player.pos.z);
    this.spawnBurst(_v1, 0xef4444, 24, 14, 0.75, 1.15);

    if (this.lives > 0) {
      // Survive with 1 less heart + brief invulnerability & recovery bounce
      this.sound.playLifeLost();
      this.hitstopTimer = 0.055;
      this.shakeTrauma = 0.72;
      this.invulnTimer = 2.0;
      this.player.isSwinging = false;
      this.player.anchorId = null;
      this.player.anchorPos = null;
      this.player.pos.y = Math.max(this.player.pos.y, 10.5);
      this.player.vel.y = 9.5;
      this.player.vel.z = Math.min(this.player.vel.z * 0.78, -WORLD.BASE_FORWARD_SPEED * 0.85);
      this.showCallout('Heart Lost', `${this.lives} ${this.lives === 1 ? 'Life' : 'Lives'} Left`, 'crimson');
      this.pushHud(true);
      return;
    }

    // Out of lives -> heavy impact, tumble fall, then Game Over
    this.sound.playImpact();
    this.hitstopTimer = 0.075;
    this.shakeTrauma = 0.92;
    this.player.isSwinging = false;
    this.player.anchorId = null;
    this.player.anchorPos = null;
    this.player.isFalling = true;
    this.player.vel.z *= 0.35;
    this.player.vel.y = 4.5;
    this.deathReason = reason;
    this.fallTimer = 0;
    this.spawnBurst(_v1, 0xfbbf24, 16, 11, 0.6, 0.9);
    this.pushHud(true);
  }

  private triggerGameOver(): void {
    if (this.gameState === 'gameover') return;
    this.gameState = 'gameover';
    document.body.dataset.state = 'gameover';
    this.onReticleUpdate?.(false, 0.5, 0.35, false);
    this.sound.stopMusic(true);
    this.sound.updateWind(0, false, false);
    this.sound.playGameOver();

    const finalScore = this.computeCurrentScore();
    if (this.settings.mode === 'classic' && finalScore > this.bestScore) {
      this.bestScore = finalScore;
      try {
        localStorage.setItem(STORAGE_BEST_KEY, String(this.bestScore));
      } catch {
        // ignore storage errors
      }
    }
    this.pushHud(true);
  }

  private computeCurrentScore(): number {
    const dist = Math.max(0, Math.round(-this.player.pos.z));
    return calculateRunScore(dist, this.coinsCollected, this.nearMissBonus, this.sweetSpotBonus);
  }

  private updateSimulation(rawDt: number): void {
    const frameDt = clamp(rawDt, 0, this.MAX_FRAME_DT);
    if (frameDt <= 0) return;

    const isActiveSim = this.gameState === 'title' || this.gameState === 'playing';
    if (isActiveSim && this.hitstopTimer <= 0) {
      this.renderTime += frameDt;
    }

    // Accumulate real time into deterministic fixed-step simulation ticks
    // so physics, momentum arcs, and collision timing stay consistent across frame rates.
    this.physicsAccum = Math.min(this.physicsAccum + frameDt, this.MAX_FRAME_DT);
    while (this.physicsAccum >= this.FIXED_DT) {
      this.prevTickPos.set(this.player.pos.x, this.player.pos.y, this.player.pos.z);
      this.prevTickRoll = this.player.rollAngle;
      this.prevTickPitch = this.player.pitchAngle;
      this.stepSimulationTick(this.FIXED_DT);
      this.physicsAccum -= this.FIXED_DT;
    }

    // Interpolate rendered pose between the last two fixed physics ticks so high-speed
    // motion stays completely continuous across 60/90/120 Hz and variable mobile frame pacing.
    if (isActiveSim && this.hitstopTimer <= 0) {
      const alpha = clamp(this.physicsAccum / this.FIXED_DT, 0, 1);
      this.renderPos.set(
        this.prevTickPos.x + (this.player.pos.x - this.prevTickPos.x) * alpha,
        this.prevTickPos.y + (this.player.pos.y - this.prevTickPos.y) * alpha,
        this.prevTickPos.z + (this.player.pos.z - this.prevTickPos.z) * alpha,
      );
      this.renderRoll = this.prevTickRoll + (this.player.rollAngle - this.prevTickRoll) * alpha;
      this.renderPitch = this.prevTickPitch + (this.player.pitchAngle - this.prevTickPitch) * alpha;
    } else {
      this.prevTickPos.set(this.player.pos.x, this.player.pos.y, this.player.pos.z);
      this.renderPos.set(this.player.pos.x, this.player.pos.y, this.player.pos.z);
      this.prevTickRoll = this.player.rollAngle;
      this.prevTickPitch = this.player.pitchAngle;
      this.renderRoll = this.player.rollAngle;
      this.renderPitch = this.player.pitchAngle;
    }

    // Visual-only updates run smoothly once per display frame
    if (this.gameState === 'title') {
      this.animateWorldProps(frameDt);
    } else if (this.gameState === 'playing' && this.hitstopTimer <= 0) {
      const slowMo = this.activePowerUps.has('slowmo');
      this.animateWorldProps(frameDt * (slowMo ? 0.52 : 1.0));
    }

    if (this.gameState !== 'paused') {
      this.updateParticles(frameDt);
    }
    this.syncHeroVisuals(frameDt);
    this.updateCamera(frameDt);
  }

  private stepSimulationTick(dt: number): void {
    this.elapsedTime += dt;

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }

    // Decay camera shake in real time (even during hitstop)
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);

    if (this.gameState === 'paused' || this.gameState === 'gameover') {
      return;
    }

    // Brief sim-level hitstop on heavy impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // Slow-motion power-up reduces world time scale while keeping player snappy
    const slowMo = this.activePowerUps.has('slowmo');
    const worldScale = slowMo ? 0.52 : 1.0;
    const simDt = dt * (slowMo ? 0.72 : 1.0);

    // Tick power-up timers
    this.activePowerUps.forEach((rem, type) => {
      const next = rem - dt;
      if (next <= 0) this.activePowerUps.delete(type);
      else this.activePowerUps.set(type, next);
    });

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }

    // Advance day-to-night cycle smoothly when in auto mode
    if (this.settings.timeOfDay === 'auto') {
      this.dayCyclePhase = (this.dayCyclePhase + dt / this.DAY_CYCLE_SECONDS) % 1;
    } else if (this.settings.timeOfDay === 'day') {
      this.dayCyclePhase = 0.08;
    } else if (this.settings.timeOfDay === 'evening') {
      this.dayCyclePhase = 0.34;
    } else {
      this.dayCyclePhase = 0.65;
    }

    // Title screen autopilot swinging showcase
    if (this.gameState === 'title') {
      this.runAutopilot(dt);
    } else {
      const isChill = this.settings.mode === 'chill';
      this.runTime += dt;
      const dist = Math.max(0, -this.player.pos.z);
      const diff = computeDifficulty(dist, isChill);
      const steer = this.getSteerInput();

      // Adaptive substepping keeps displacement bounded past 180, 200, 250+ km/h
      const maxMissileSpeed = this.missiles.length > 0 ? this.player.forwardSpeed + 22 : 0;
      const maxClosingSpeed = Math.max(
        this.player.forwardSpeed,
        Math.hypot(this.player.vel.x, this.player.vel.y, this.player.vel.z),
        maxMissileSpeed,
        diff.targetForwardSpeed,
      );
      const substeps = computeAdaptiveSubsteps(maxClosingSpeed, simDt, 1.15, 6);
      const subSimDt = simDt / substeps;
      const subRealDt = dt / substeps;

      for (let s = 0; s < substeps; s++) {
        if (this.gameState !== 'playing') break;
        const wasSwingingBefore = this.player.isSwinging;
        _prevPlayerPos.x = this.player.pos.x;
        _prevPlayerPos.y = this.player.pos.y;
        _prevPlayerPos.z = this.player.pos.z;

        stepPlayerPhysics(this.player, steer, subSimDt, diff.targetForwardSpeed, {
          superSwing: this.activePowerUps.has('superswing'),
          speedBoost: this.activePowerUps.has('speed'),
          openingAssist: !isChill && this.runTime < 3.5,
          chillRestOnGround: isChill,
        });
        if (wasSwingingBefore && !this.player.isSwinging) {
          this.sound.playWebRelease(false);
        }

        // Check street landing / impact
        if (isChill) {
          if (this.player.isGrounded || (!this.player.isSwinging && this.player.pos.y <= WORLD.FLOOR_Y + 0.04)) {
            this.player.pos.y = WORLD.FLOOR_Y;
            this.player.isGrounded = true;
            this.player.vel.x = 0;
            this.player.vel.y = 0;
            this.player.vel.z = 0;
            this.player.forwardSpeed = 0;
            this.combo = 0;
            this.comboTimer = 0;
          }
        } else if (this.player.pos.y <= WORLD.MIN_Y) {
          if (this.player.isFalling) {
            this.player.pos.y = Math.max(this.player.pos.y, WORLD.FLOOR_Y);
            this.fallTimer += subRealDt;
            if (this.fallTimer > 0.32) {
              this.triggerGameOver();
            }
          } else if (this.runTime > 2.2) {
            this.handleObstacleCollision('Hit the street');
            this.player.pos.y = Math.max(this.player.pos.y, WORLD.FLOOR_Y);
          } else {
            // Gentle safety bounce in opening 2 seconds
            this.player.pos.y = Math.max(this.player.pos.y, WORLD.MIN_Y + 0.5);
            this.player.vel.y = 11.5;
          }
        } else if (this.player.isFalling) {
          this.fallTimer += subRealDt;
          if (this.fallTimer > 1.65) {
            this.triggerGameOver();
          }
        }

        // Check world collisions, near-misses, coins, and power-ups on every substep
        if (!this.player.isFalling && !this.player.isGrounded) {
          this.updateEntitiesAndCollisions(subSimDt, subRealDt, diff.movingDroneSpeed, worldScale);
          if (!isChill) {
            this.updateMissiles(subRealDt * worldScale, diff);
          }
        }
      }

      const speedRatio = clamp(
        (this.player.forwardSpeed - WORLD.BASE_FORWARD_SPEED * 0.8) /
          (WORLD.MAX_FORWARD_SPEED - WORLD.BASE_FORWARD_SPEED * 0.6),
        0,
        1.35,
      );
      this.sound.updateWind(speedRatio, true, this.player.isSwinging);
    }

    // Track lock-on anchor ahead (zero allocation)
    const steer = this.getSteerInput();
    this.currentLockedAnchor = this.player.isSwinging
      ? this.findAnchorById(this.player.anchorId)
      : findBestAnchor(this.player.pos, this.player.vel, this.getAllAnchors(), steer.steerX);

    this.manageChunks();
  }

  private runAutopilot(dt: number): void {
    // Graceful swinging showcase along the canyon on the Title Screen
    const anchors = this.getAllAnchors();
    const targetX = Math.sin(this.elapsedTime * 0.65) * 6.5;
    const steerX = clamp((targetX - this.player.pos.x) * 0.14, -0.7, 0.7);
    const steerY = this.player.pos.y < 14 ? 0.55 : this.player.pos.y > 24 ? -0.35 : 0;

    if (!this.player.isSwinging && this.player.pos.y < 16.5) {
      const a = findBestAnchor(this.player.pos, this.player.vel, anchors, steerX);
      if (a) {
        attachWeb(this.player, a, false);
        this.webShootAnim = 0;
      }
    } else if (this.player.isSwinging && this.player.swingTime > 0.75 && this.player.vel.y > 1.5) {
      releaseWeb(this.player, false);
    }

    stepPlayerPhysics(this.player, { steerX, steerY }, dt, 25.0, { openingAssist: true });
    if (this.player.pos.y < 9) {
      this.player.vel.y = Math.max(this.player.vel.y, 10);
    }
  }

  private updateEntitiesAndCollisions(
    simDt: number,
    realDt: number,
    droneSpeed: number,
    worldScale: number,
  ): void {
    const magnetOn = this.activePowerUps.has('magnet');
    const speedBoost = this.activePowerUps.has('speed');
    const coinProx = getCoinProximityParams(magnetOn, this.player.isSwinging);
    const sweepMinZ = Math.min(_prevPlayerPos.z, this.player.pos.z) - 14;
    const sweepMaxZ = Math.max(_prevPlayerPos.z, this.player.pos.z) + 14;
    const coinRangeZ = coinProx.pullRadius + 6;
    const minEntityZ = sweepMinZ - coinRangeZ;
    const maxEntityZ = sweepMaxZ + coinRangeZ;

    for (const cv of this.chunks.values()) {
      // Chunk Z-interval broadphase skip (data.zEnd <= data.zStart because world runs toward -Z)
      const chunkMinZ = Math.min(cv.data.zStart, cv.data.zEnd) - 14;
      const chunkMaxZ = Math.max(cv.data.zStart, cv.data.zEnd) + 14;
      const overlapsSweep = chunkMaxZ >= sweepMinZ && chunkMinZ <= sweepMaxZ;
      const overlapsEntities = chunkMaxZ >= minEntityZ && chunkMinZ <= maxEntityZ;
      if (!overlapsEntities) continue;

      if (overlapsSweep) {
        // Animate & check obstacles using swept player & moving-obstacle motion
        for (const obs of cv.data.obstacles) {
          const prevObsX = obs.center.x;
          if (obs.moving && obs.baseX !== undefined && obs.moveAmp && obs.moveFreq) {
            obs.center.x =
              obs.baseX +
              Math.sin(this.elapsedTime * obs.moveFreq * (droneSpeed / 4.2) + (obs.movePhase || 0)) *
                obs.moveAmp;
            const m = cv.obstacleMeshes.get(obs.id);
            if (m) m.position.x = obs.center.x;
          }

          // Skip obstacles outside the player's swept Z interval
          if (obs.center.z < sweepMinZ || obs.center.z > sweepMaxZ) continue;
          if (obs.hit) continue;

        const res = checkObstacleSwept(
          _prevPlayerPos,
          this.player.pos,
          WORLD.PLAYER_RADIUS,
          obs,
          prevObsX,
        );
          if (res === 'hit') {
            obs.hit = true;
            if (speedBoost) {
              // Speed boost lets you smash straight through hazards with sparks!
              _v1.set(obs.center.x, obs.center.y, obs.center.z);
              this.spawnBurst(_v1, 0xf59e0b, 18, 13, 0.55, 1.15);
              this.shakeTrauma = Math.max(this.shakeTrauma, 0.35);
              this.sound.playNearMiss();
              this.nearMissBonus += 150;
              const om = cv.obstacleMeshes.get(obs.id);
              if (om) om.visible = false;
            } else {
              this.handleObstacleCollision(`Collided with ${obs.kind}`);
            }
          } else if (res === 'near-miss') {
            obs.nearMissed = true;
            this.nearMisses += 1;
            this.combo += 1;
            this.comboTimer = 4.2;
            const bonus = 150 + Math.min(this.combo, 6) * 50;
            this.nearMissBonus += bonus;
            this.sound.playNearMiss();
            this.showCallout('Near Miss', `+${bonus}`, 'emerald');
          }

          // Reward cleanly threading the center aperture of a giant-hole portal wall
          if (
            !obs.hit &&
            !obs.threaded &&
            obs.portalHole &&
            this.player.pos.z < obs.center.z - obs.halfExtents.z &&
            Math.abs(this.player.pos.x - obs.center.x) < obs.portalHole.halfW + 0.6 &&
            Math.abs(this.player.pos.y - obs.center.y) < obs.portalHole.halfH + 0.6
          ) {
            obs.threaded = true;
            this.combo += 1;
            this.comboTimer = 4.5;
            this.nearMissBonus += 200;
            this.sound.playPowerUp();
            this.camFov = Math.min(82, this.camFov + 3.5);
            _v1.set(obs.center.x, obs.center.y, obs.center.z);
            this.spawnBurst(_v1, 0x22d3ee, 18, 12, 0.55, 0.95);
            this.showCallout('Threaded!', '+200', 'cyan');
          }
        }
      }

      // Coins (proximity pull even without magnet; huge pull range with magnet)
      for (const coin of cv.data.coins) {
        if (coin.collected) continue;
        let dist = vecDist(this.player.pos, coin.pos);
        if (dist < coinProx.pullRadius) {
          const pull = clamp(realDt * coinProx.pullSpeed, 0, 1);
          coin.pos.x += (this.player.pos.x - coin.pos.x) * pull;
          coin.pos.y += (this.player.pos.y - coin.pos.y) * pull;
          coin.pos.z += (this.player.pos.z - coin.pos.z) * pull;
          const cm = cv.coinMeshes.get(coin.id);
          if (cm) cm.position.set(coin.pos.x, coin.pos.y, coin.pos.z);
          dist = vecDist(this.player.pos, coin.pos);
        }
        if (dist <= coinProx.collectRadius) {
          coin.collected = true;
          this.coinsCollected += 1;
          this.combo += 1;
          this.comboTimer = 3.2;
          this.sound.playCoin(this.combo);
          const cm = cv.coinMeshes.get(coin.id);
          if (cm) cm.visible = false;
          _v1.set(coin.pos.x, coin.pos.y, coin.pos.z);
          this.spawnBurst(_v1, 0xfbbf24, 5, 5.5, 0.32, 0.65);
        }
      }

      // Power-ups (larger mesh + gentle proximity pull for satisfying grabs)
      for (const pu of cv.data.powerUps) {
        if (pu.collected) continue;
        let dist = vecDist(this.player.pos, pu.pos);
        if (dist < 7.8) {
          const pull = clamp(realDt * 11, 0, 1);
          pu.pos.x += (this.player.pos.x - pu.pos.x) * pull;
          pu.pos.y += (this.player.pos.y - pu.pos.y) * pull;
          pu.pos.z += (this.player.pos.z - pu.pos.z) * pull;
          const pm = cv.powerUpMeshes.get(pu.id);
          if (pm) pm.position.set(pu.pos.x, pu.pos.y, pu.pos.z);
          dist = vecDist(this.player.pos, pu.pos);
        }
        if (dist <= WORLD.POWERUP_RADIUS + WORLD.PLAYER_RADIUS) {
          pu.collected = true;
          const meta = POWERUP_META[pu.type];
          this.activePowerUps.set(pu.type, meta.duration);
          this.sound.playPowerUp();
          const pm = cv.powerUpMeshes.get(pu.id);
          if (pm) pm.visible = false;
          _v1.set(pu.pos.x, pu.pos.y, pu.pos.z);
          this.spawnBurst(_v1, meta.hex, 16, 10, 0.55, 0.95);
          this.showCallout(meta.label, undefined, 'cyan');
        }
      }
    }
    void simDt;
    void worldScale;
  }

  private updateMissiles(dt: number, diff: ReturnType<typeof computeDifficulty>): void {
    if (diff.maxMissiles > 0) {
      this.missileSpawnTimer -= dt;
      if (this.missileSpawnTimer <= 0 && this.missiles.length < diff.maxMissiles) {
        this.spawnMissile();
        this.missileSpawnTimer = diff.missileInterval;
      }
    }

    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;

      if (m.prevPos) {
        m.prevPos.copy(m.pos);
      }

      // Homing steering while still behind the player
      if (m.pos.z > this.player.pos.z + 6) {
        const steerRate = 2.6 * dt;
        m.pos.x += (this.player.pos.x - m.pos.x) * steerRate;
        m.pos.y += (this.player.pos.y - m.pos.y) * steerRate;
      }
      const speed = this.player.forwardSpeed + 22;
      m.pos.z -= speed * dt;
      m.mesh.position.copy(m.pos);

      // Animate exhaust plume flicker using cached direct reference
      const plume = m.plume ?? m.mesh.getObjectByName('missilePlume');
      if (plume) {
        const f = 0.8 + Math.random() * 0.45;
        plume.scale.set(f, f * 1.1, f);
      }

      // Smoke trail particles
      m.smokeTimer -= dt;
      if (m.smokeTimer <= 0) {
        m.smokeTimer = 0.045;
        _v1.copy(m.pos);
        _v1.z += 2.6;
        this.spawnBurst(_v1, 0xf97316, 1, 1.5, 0.36, 0.85);
      }

      // Update 3D red target ring sitting on the player's current Z plane
      const dzBehind = m.pos.z - this.player.pos.z;
      if (dzBehind > 0.2) {
        m.markerMesh.visible = true;
        m.markerMesh.position.set(m.pos.x, m.pos.y, this.player.pos.z);
        const closeness = clamp(dzBehind / 68, 0.35, 1.35);
        m.markerMesh.scale.setScalar(0.8 + closeness * 0.65);
        m.markerMesh.rotation.z += dt * 3.5;
      } else {
        m.markerMesh.visible = false;
      }

      // Exact swept sphere collision check prevents high-speed missile tunneling
      const hit = checkSphereSwept(
        _prevPlayerPos,
        this.player.pos,
        m.prevPos ?? m.pos,
        m.pos,
        1.95,
      );
      if (hit) {
        this.recycleMissile(m);
        this.missiles.splice(i, 1);
        if (this.activePowerUps.has('speed')) {
          this.showCallout('Missile Deflected', '+250', 'gold');
          this.nearMissBonus += 250;
          this.sound.playNearMiss();
        } else {
          this.handleObstacleCollision('Hit by homing missile');
        }
        continue;
      }

      const dist = Math.hypot(
        m.pos.x - this.player.pos.x,
        m.pos.y - this.player.pos.y,
        m.pos.z - this.player.pos.z,
      );

      // Near miss reward as missile streaks past player
      if (!m.nearMissed && m.pos.z < this.player.pos.z - 2 && dist < 7.5) {
        m.nearMissed = true;
        this.nearMisses += 1;
        this.nearMissBonus += 300;
        this.sound.playNearMiss();
        this.showCallout('Missile Dodged', '+300', 'gold');
      }

      if (m.life <= 0 || m.pos.z < this.player.pos.z - 90) {
        this.recycleMissile(m);
        this.missiles.splice(i, 1);
      }
    }
  }

  private getFrameBiomeData(dist: number): {
    biomeState: ReturnType<BiomeManager['getStateAtDistance']>;
    bp: ReturnType<typeof blendBiomePalettes>;
  } {
    const quant = Math.round(dist * 0.5);
    if (quant !== this._lastBiomeDist || !this._cachedBiomeState || !this._cachedBiomePalette) {
      this._lastBiomeDist = quant;
      const biomeState = this.biomeManager
        ? this.biomeManager.getStateAtDistance(dist)
        : {
            currentBiome: 'neon_city' as BiomeId,
            nextBiome: 'neon_city' as BiomeId,
            dominantBiome: 'neon_city' as BiomeId,
            transitionBlend: 0,
            segmentIndex: 0,
            segmentStart: 0,
            segmentEnd: 9999,
            biomeWeights: {
              neon_city: 1,
              mountain_valley: 0,
              cactus_desert: 0,
              mountain_peaks: 0,
            } as Record<BiomeId, number>,
          };
      this._cachedBiomeState = biomeState;
      this._cachedBiomePalette = blendBiomePalettes(
        biomeState.currentBiome,
        biomeState.nextBiome,
        biomeState.transitionBlend,
      );
    }
    return { biomeState: this._cachedBiomeState, bp: this._cachedBiomePalette };
  }

  private applyDayNightLighting(): void {
    const dn = computeDayNightState(this.dayCyclePhase);
    const playerDist = Math.max(0, -this.renderPos.z);
    const { biomeState, bp } = this.getFrameBiomeData(playerDist);

    // Announce new biome arrival using existing callout HUD (once per transition, never in title autopilot)
    if (
      this.gameState === 'playing' &&
      biomeState.dominantBiome !== this.lastAnnouncedBiome
    ) {
      this.lastAnnouncedBiome = biomeState.dominantBiome;
      const cfg = BIOME_CONFIGS[biomeState.dominantBiome];
      this.showCallout(cfg.displayName, 'Entering New Region', cfg.calloutTone);
    }

    // Sky gradient palette blend (biome base palette smoothly modulated by day/evening/night cycle)
    _colA.setHex(bp.skyTop).lerp(_skyEveTop, dn.eveningFactor).lerp(_skyNitTop, dn.nightFactor);
    _colB.setHex(bp.skyMid).lerp(_skyEveMid, dn.eveningFactor).lerp(_skyNitMid, dn.nightFactor);
    _colC.setHex(bp.skyHorizon).lerp(_skyEveHor, dn.eveningFactor).lerp(_skyNitHor, dn.nightFactor);

    this.skyMat.uniforms.uTopColor.value.copy(_colA);
    this.skyMat.uniforms.uMidColor.value.copy(_colB);
    this.skyMat.uniforms.uHorizonColor.value.copy(_colC);

    // Match background & distance fog to horizon seamlessly
    _colA.setHex(bp.fogColor).lerp(_fogEveCol, dn.eveningFactor).lerp(_fogNitCol, dn.nightFactor);
    (this.scene.background as THREE.Color).copy(_colA);
    (this.scene.fog as THREE.FogExp2).color.copy(_colA);
    (this.scene.fog as THREE.FogExp2).density = bp.fogDensity + dn.nightFactor * 0.0007;

    // Orbiting Sun and Moon framed cleanly inside the corridor
    const orbitR = 325;
    const sunAngle = (this.dayCyclePhase - 0.1) * Math.PI * 2;
    const sunX = Math.sin(sunAngle) * 54 + 6;
    const sunY = Math.cos(sunAngle) * 145 - 6;
    this.sunGroup.position.set(sunX, sunY, -orbitR);
    this.sunGroup.visible = sunY > -28;
    this.sunGroup.lookAt(0, 20, 0);

    const moonAngle = sunAngle + Math.PI;
    const moonX = Math.sin(moonAngle) * 42 - 4;
    const moonY = Math.cos(moonAngle) * 128 + 10;
    this.moonGroup.position.set(moonX, moonY, -orbitR);
    this.moonGroup.visible = moonY > -24;
    this.moonGroup.lookAt(0, 20, 0);

    // Fade in stars cleanly as night approaches
    (this.starsPoints.material as THREE.PointsMaterial).opacity = dn.starsOpacity;
    this.starsPoints.visible = dn.starsOpacity > 0.02;

    // Modulate studio PMREM reflection brightness so night scenes drop into moody shadow
    this.scene.environmentIntensity = 1.0 - dn.eveningFactor * 0.36 - dn.nightFactor * 0.72;

    // Light rig colors & intensities
    _colA.setHex(bp.hemiSky).lerp(_hemiEveSky, dn.eveningFactor * 0.75).lerp(_hemiNitSky, dn.nightFactor);
    _colB.setHex(bp.hemiGround).lerp(_hemiEveGnd, dn.eveningFactor * 0.5).lerp(_hemiNitGnd, dn.nightFactor);
    this.hemiLight.color.copy(_colA);
    this.hemiLight.groundColor.copy(_colB);
    this.hemiLight.intensity = 0.85 - dn.eveningFactor * 0.22 - dn.nightFactor * 0.52;

    _colA.setHex(bp.keyLight).lerp(_keyEveCol, dn.eveningFactor).lerp(_keyNitCol, dn.nightFactor);
    this.sunLight.color.copy(_colA);
    this.sunLight.intensity = 1.85 - dn.eveningFactor * 0.55 - dn.nightFactor * 1.25;

    this.rimLight.intensity = 0.52 - dn.nightFactor * 0.2;
    this.renderer.toneMappingExposure = 1.12 - dn.nightFactor * 0.08;

    // Clouds & distant silhouettes react to both biome palette & sky tint
    this.cloudMat.color
      .setHex(bp.cloudTint)
      .lerp(_cloudEveCol, dn.eveningFactor * 0.85)
      .lerp(_cloudNitCol, dn.nightFactor);
    for (let i = 0; i < this.cloudItems.length; i++) {
      this.cloudItems[i].mat.color.copy(this.cloudMat.color);
    }

    // Cross-fade Neon City distant skyline vs natural biome distant mountain/mesa/peak ranges
    const cityOp = clamp(biomeState.biomeWeights.neon_city, 0, 1);
    this.skylineMat.color
      .setHex(0x8ea4bd)
      .lerp(_skylineEveCol, dn.eveningFactor * 0.75)
      .lerp(_skylineNitCol, dn.nightFactor);
    this.skylineMat.opacity = cityOp;
    this.distantSkyline.visible = cityOp > 0.02;

    if (this.distantBiomeRanges && this.biomeAssets) {
      const naturalIds: Array<Exclude<BiomeId, 'neon_city'>> = [
        'mountain_valley',
        'cactus_desert',
        'mountain_peaks',
      ];
      for (let i = 0; i < naturalIds.length; i++) {
        const id = naturalIds[i];
        const w = clamp(biomeState.biomeWeights[id] ?? 0, 0, 1);
        const grp = this.distantBiomeRanges[id];
        const mat = this.biomeAssets.horizonMats[id];
        mat.opacity = w;
        mat.color
          .setHex(BIOME_CONFIGS[id].palette.horizonColor)
          .lerp(_skylineEveCol, dn.eveningFactor * 0.6)
          .lerp(_skylineNitCol, dn.nightFactor * 0.88);
        grp.visible = w > 0.02;
        // Gently lower incoming distant range slightly until it arrives so silhouette rises smoothly
        grp.position.y = -(1 - w) * 18;
      }
      const snowW = clamp(biomeState.biomeWeights.mountain_peaks ?? 0, 0, 1);
      this.biomeAssets.horizonSnowMat.opacity = snowW;
    }

    // Hide street cars smoothly when leaving Neon City so cars never drive through deserts/rivers
    const showCars = bp.cityPresence > 0.25;
    if (this.carsMesh) this.carsMesh.visible = showCars;
    if (this.carCabinsMesh) this.carCabinsMesh.visible = showCars;
    if (this.carHeadlightsMesh) this.carHeadlightsMesh.visible = showCars;
    if (this.carTaillightsMesh) this.carTaillightsMesh.visible = showCars;

    // Light up skyscraper yellow windows & streetlamps at dusk/night!
    for (let i = 0; i < this.buildingMaterials.length; i++) {
      this.buildingMaterials[i].emissiveIntensity = dn.windowEmissive * (1 + dn.nightFactor * 0.16);
    }
    this.lampBulbMat.emissiveIntensity = dn.lampEmissive * 1.15;
    this.lampPoolMat.opacity = clamp(dn.eveningFactor * 0.42 + dn.nightFactor * 0.9, 0, 0.92);

    // Cycle avenue traffic lights (only update emissive intensity when state/night boost changes)
    const tCycle = this.renderTime % 7.5;
    const lightState = tCycle < 3.8 ? 0 : tCycle < 4.9 ? 1 : 2;
    const boost = Math.round((1 + dn.nightFactor * 1.3) * 20) / 20;
    if (lightState !== this.lastTrafficLightState || boost !== this.lastTrafficBoost) {
      this.lastTrafficLightState = lightState;
      this.lastTrafficBoost = boost;
      this.trafficGreenMat.emissiveIntensity = (lightState === 0 ? 1.8 : 0.08) * boost;
      this.trafficYellowMat.emissiveIntensity = (lightState === 1 ? 1.9 : 0.08) * boost;
      this.trafficRedMat.emissiveIntensity = (lightState === 2 ? 1.9 : 0.08) * boost;
    }
  }

  private animateWorldProps(dt: number): void {
    const rx = this.renderPos.x;
    const ry = this.renderPos.y;
    const rz = this.renderPos.z;

    // Keep sky dome & distant skyline/biome ranges & sunlight tracking interpolated hero position seamlessly
    this.skyDome.position.set(rx, 0, rz);
    const snapZ = Math.floor(rz / 36) * 36;
    this.distantSkyline.position.z = snapZ;
    if (this.distantBiomeRanges) {
      this.distantBiomeRanges.mountain_valley.position.z = snapZ;
      this.distantBiomeRanges.cactus_desert.position.z = snapZ;
      this.distantBiomeRanges.mountain_peaks.position.z = snapZ;
    }
    this.sunLight.position.set(rx + 55, 88, rz + 35);
    this.sunLight.target.position.set(rx, 12, rz - 20);
    this.sunLight.target.updateMatrixWorld();

    // Subtle pooled ambient particles (snow in peaks, dust in desert/canyon, mist in valley)
    if (this.gameState === 'playing' && this.biomeManager && this.particles.length > 0) {
      const { bp } = this.getFrameBiomeData(Math.max(0, -rz));
      const rateCap = this.isSoftwareGl ? 3 : bp.particleRate;
      if (rateCap > 0.2) {
        this.ambientParticleAccum += rateCap * dt;
        while (this.ambientParticleAccum >= 1) {
          this.ambientParticleAccum -= 1;
          const slot = this.particles[this.particleCursor];
          this.particleCursor = (this.particleCursor + 1) % this.MAX_PARTICLES;
          slot.active = true;
          slot.pos.set(
            rx + (Math.random() - 0.5) * 44,
            ry + (Math.random() - 0.25) * 24,
            rz - 18 - Math.random() * 55,
          );
          slot.vel.set(bp.particleDriftX * (0.6 + Math.random() * 0.8), bp.particleSpeedY, 4);
          slot.life = 1.6 + Math.random() * 1.1;
          slot.maxLife = slot.life;
          slot.scale = 0.45 + Math.random() * 0.4;
          slot.color.setHex(bp.particleColor);
          slot.ambient = true;
        }
      }
    }

    // Update clouds independently in world space: drift naturally, fade out behind, fade in from horizon ahead
    for (let i = 0; i < this.cloudItems.length; i++) {
      const c = this.cloudItems[i];
      c.x += c.driftX * dt;
      c.z += c.driftZ * dt;
      if (Math.abs(c.x) > 165) c.driftX = -c.driftX;

      const distAhead = rz - c.z;
      if (distAhead < -85 || distAhead > 520) {
        // Recycle far ahead on the horizon with opacity 0 so new clouds fade in gently
        c.z = rz - 400 - Math.random() * 95;
        c.x = (i % 2 === 0 ? -1 : 1) * (18 + Math.random() * 115);
        c.y = 76 + Math.random() * 36;
        c.mat.opacity = 0;
      } else {
        const fadeIn = clamp((460 - distAhead) / 140, 0, 1);
        const fadeOut = clamp((distAhead + 45) / 105, 0, 1);
        c.mat.opacity = c.maxOpacity * fadeIn * fadeOut;
      }
      c.group.position.set(c.x, c.y, c.z);
    }

    // Animate 3D rushing wind streaks past 158 km/h anchored smoothly to interpolated hero pos
    const speedKmh = this.player.forwardSpeed * 3.6;
    const targetWind = this.gameState === 'playing' ? clamp((speedKmh - 156) / 36, 0, 1) : 0;
    this.windAmtSmoothed += (targetWind - this.windAmtSmoothed) * (1 - Math.exp(-8 * dt));
    const windAmt = this.windAmtSmoothed;
    this.windStreakMat.opacity = windAmt * 0.42;
    for (let i = 0; i < this.windStreaks.length; i++) {
      const ws = this.windStreaks[i];
      if (windAmt <= 0.02) {
        ws.mesh.visible = false;
        continue;
      }
      ws.mesh.visible = true;
      ws.zOffset += (48 + windAmt * 55) * ws.speedMult * dt;
      if (ws.zOffset > 14) {
        ws.zOffset = ((ws.zOffset - 14) % 48) - 46 - (i % 5) * 3.8;
      }
      ws.mesh.position.set(
        rx + ws.ox,
        Math.max(2.2, ry + ws.oy),
        rz + ws.zOffset,
      );
      ws.mesh.scale.set(1, 1, ws.len * (0.75 + windAmt * 0.95));
    }

    this.applyDayNightLighting();

    // Update street cars (body + cabin + lights) with seamless continuous relative wrap
    for (let i = 0; i < this.carData.length; i++) {
      const c = this.carData[i];
      c.zOffset = (c.zOffset + c.speed * c.dir * dt + 360) % 360;
      const worldSeedZ = -c.zOffset;
      const relZ = (((worldSeedZ - rz) + 280) % 360 + 360) % 360 - 280;
      const cz = rz + relZ;
      _v1.set(c.x, 0.52, cz);
      _quat.identity();
      _scale.set(1, 1, 1);
      _mat4.compose(_v1, _quat, _scale);
      this.carsMesh.setMatrixAt(i, _mat4);

      _v1.set(c.x, 1.18, cz + c.dir * 0.16);
      _mat4.compose(_v1, _quat, _scale);
      this.carCabinsMesh.setMatrixAt(i, _mat4);

      const frontZ = cz - c.dir * 2.13;
      const rearZ = cz + c.dir * 2.13;
      _v1.set(c.x, 0.58, frontZ);
      _mat4.compose(_v1, _quat, _scale);
      this.carHeadlightsMesh.setMatrixAt(i, _mat4);

      _v1.set(c.x, 0.62, rearZ);
      _mat4.compose(_v1, _quat, _scale);
      this.carTaillightsMesh.setMatrixAt(i, _mat4);
    }
    this.carsMesh.instanceMatrix.needsUpdate = true;
    this.carCabinsMesh.instanceMatrix.needsUpdate = true;
    this.carHeadlightsMesh.instanceMatrix.needsUpdate = true;
    this.carTaillightsMesh.instanceMatrix.needsUpdate = true;

    // Spin coins, power-ups, drone rotors, wire sparks, and locked anchor using cached refs (skip behind camera)
    const lockedId = this.currentLockedAnchor?.id ?? -1;
    const cullBehindZ = rz + 14;
    for (const cv of this.chunks.values()) {
      if (cv.data.zStart - WORLD.CHUNK_LENGTH > cullBehindZ) continue;
      const coins = cv.coinList;
      if (coins) {
        for (let i = 0; i < coins.length; i++) {
          const cm = coins[i];
          if (cm.visible) cm.rotation.y += dt * 3.1;
        }
      }
      const pus = cv.powerUpRefs;
      if (pus) {
        for (let i = 0; i < pus.length; i++) {
          const pr = pus[i];
          if (!pr.mesh.visible) continue;
          pr.mesh.rotation.y += dt * 1.9;
          if (pr.ring1) pr.ring1.rotation.x += dt * 2.8;
          if (pr.ring2) pr.ring2.rotation.y -= dt * 2.6;
        }
      }
      const rotors = cv.droneRotors;
      if (rotors) {
        for (let i = 0; i < rotors.length; i++) {
          rotors[i].rotation.y += dt * 22;
        }
      }
      const sparks = cv.wireSparks;
      if (sparks) {
        for (let i = 0; i < sparks.length; i++) {
          sparks[i].rotation.z += dt * 7;
        }
      }
      const anchors = cv.anchorRefs;
      if (anchors) {
        for (let i = 0; i < anchors.length; i++) {
          const ar = anchors[i];
          const isLocked = ar.id === lockedId;
          if (ar.ring) {
            ar.ring.rotation.z += dt * (isLocked ? 5.2 : 1.4);
            ar.ring.scale.setScalar(isLocked ? 1.42 : 0.92);
          }
          if (ar.core) {
            ar.core.rotation.y += dt * (isLocked ? 4.0 : 1.2);
            ar.core.scale.setScalar(isLocked ? 1.35 : 0.95);
          }
        }
      }
    }
    this.biomeAssets?.updateWaterFlow(dt);
  }

  private syncHeroVisuals(dt: number): void {
    const p = this.player;
    const rx = this.renderPos.x;
    const ry = this.renderPos.y;
    const rz = this.renderPos.z;
    this.hero.root.position.set(rx, ry, rz);

    // Hide hero body in 1st-person POV to keep view completely unobstructed; subtle blink during hit i-frames
    const isFirstPerson = this.settings.perspective === 'first-person' && this.gameState === 'playing';
    const invulnBlink = this.invulnTimer > 0 && Math.floor(this.invulnTimer * 14) % 2 === 0;
    this.hero.body.visible = !isFirstPerson && !invulnBlink;

    const blend = 1 - Math.exp(-12 * dt);
    if (p.isFalling) {
      this.hero.body.rotation.x += dt * 6.5;
      this.hero.body.rotation.z += dt * 4.2;
    } else if (p.isGrounded) {
      // Calm upright standing pose on the road waiting to shoot next web
      this.hero.body.rotation.x += (0 - this.hero.body.rotation.x) * blend;
      this.hero.body.rotation.y += (0 - this.hero.body.rotation.y) * blend;
      this.hero.body.rotation.z += (0 - this.hero.body.rotation.z) * blend;
    } else {
      // Dynamic banking roll & aerodynamic forward/dive lean smoothly blended
      const targetLean = p.isSwinging
        ? -0.36 - clamp(p.vel.y * 0.02, -0.3, 0.35)
        : clamp(-0.55 - clamp(-p.vel.y, -4, 16) * 0.032, -1.08, -0.32);
      const freeFallWobble =
        !p.isSwinging && p.vel.y < -2 ? Math.sin(this.renderTime * 7.5) * 0.06 : 0;
      const targetPitch = targetLean + this.renderPitch * 0.4;
      this.hero.body.rotation.x += (targetPitch - this.hero.body.rotation.x) * blend;
      this.hero.body.rotation.y += (freeFallWobble * 1.4 - this.hero.body.rotation.y) * blend;
      this.hero.body.rotation.z += (this.renderRoll + freeFallWobble - this.hero.body.rotation.z) * blend;
    }

    // Articulated limb poses: extended arm on swing, calm standing on road, dynamic skydiver/free-fall limbs in mid-air
    const armTarget = p.isSwinging ? -2.45 : -0.65;
    if (p.isGrounded) {
      this.hero.leftArmPivot.rotation.x += (0.12 - this.hero.leftArmPivot.rotation.x) * blend;
      this.hero.rightArmPivot.rotation.x += (0.12 - this.hero.rightArmPivot.rotation.x) * blend;
      this.hero.leftArmPivot.rotation.z += (0 - this.hero.leftArmPivot.rotation.z) * blend;
      this.hero.rightArmPivot.rotation.z += (0 - this.hero.rightArmPivot.rotation.z) * blend;
      this.hero.leftLegPivot.rotation.x += (0 - this.hero.leftLegPivot.rotation.x) * blend;
      this.hero.rightLegPivot.rotation.x += (0 - this.hero.rightLegPivot.rotation.x) * blend;
      this.hero.leftLegPivot.rotation.z += (0 - this.hero.leftLegPivot.rotation.z) * blend;
      this.hero.rightLegPivot.rotation.z += (0 - this.hero.rightLegPivot.rotation.z) * blend;
    } else if (p.isSwinging) {
      if (this.webHandSide === 1) {
        this.hero.rightArmPivot.rotation.x += (armTarget - this.hero.rightArmPivot.rotation.x) * blend;
        this.hero.leftArmPivot.rotation.x += (0.55 - this.hero.leftArmPivot.rotation.x) * blend;
        this.hero.rightArmPivot.rotation.z += (-0.12 - this.hero.rightArmPivot.rotation.z) * blend;
        this.hero.leftArmPivot.rotation.z += (-0.42 - this.hero.leftArmPivot.rotation.z) * blend;
      } else {
        this.hero.leftArmPivot.rotation.x += (armTarget - this.hero.leftArmPivot.rotation.x) * blend;
        this.hero.rightArmPivot.rotation.x += (0.55 - this.hero.rightArmPivot.rotation.x) * blend;
        this.hero.leftArmPivot.rotation.z += (0.12 - this.hero.leftArmPivot.rotation.z) * blend;
        this.hero.rightArmPivot.rotation.z += (0.42 - this.hero.rightArmPivot.rotation.z) * blend;
      }
      const legA = 0.55 + clamp(p.vel.y * 0.025, -0.35, 0.35);
      const legB = -0.25 + clamp(p.vel.y * 0.015, -0.25, 0.25);
      this.hero.leftLegPivot.rotation.x += (legA - this.hero.leftLegPivot.rotation.x) * blend;
      this.hero.rightLegPivot.rotation.x += (legB - this.hero.rightLegPivot.rotation.x) * blend;
      this.hero.leftLegPivot.rotation.z += (-0.06 - this.hero.leftLegPivot.rotation.z) * blend;
      this.hero.rightLegPivot.rotation.z += (0.06 - this.hero.rightLegPivot.rotation.z) * blend;
    } else {
      // Expressive mid-air & free-fall animation using continuous phase accumulator (zero phase-jump at high speed)
      const fallFactor = clamp((-p.vel.y - 0.8) / 13, 0, 1);
      const windFreq = 8.5 + fallFactor * 5.5 + clamp((p.forwardSpeed - 24) * 0.14, 0, 3.5);
      this.airAnimPhase = (this.airAnimPhase + windFreq * dt) % (Math.PI * 200);
      const t = this.airAnimPhase;

      // Arms sweep back on apex rise, then splay wide and windmill/flail against rushing air when falling!
      const lArmX =
        (0.75 + Math.sin(t * 0.8) * 0.18) * (1 - fallFactor) +
        (-1.35 + Math.sin(t) * 0.52) * fallFactor;
      const rArmX =
        (0.75 - Math.sin(t * 0.8) * 0.18) * (1 - fallFactor) +
        (-1.35 + Math.cos(t * 1.07) * 0.52) * fallFactor;
      const lArmZ = -0.32 - fallFactor * (0.78 + Math.sin(t * 1.25) * 0.26);
      const rArmZ = 0.32 + fallFactor * (0.78 + Math.cos(t * 1.18) * 0.26);

      // Legs run/tuck at apex and actively bicycle/kick in the rush of air during free-fall
      const lLegX =
        (0.42 + Math.sin(t * 0.7) * 0.25) * (1 - fallFactor) +
        (0.28 + Math.sin(t * 1.12) * 0.68) * fallFactor;
      const rLegX =
        (0.68 - Math.sin(t * 0.7) * 0.25) * (1 - fallFactor) +
        (0.28 - Math.sin(t * 1.12) * 0.68) * fallFactor;
      const lLegZ = -0.06 - fallFactor * (0.14 + Math.cos(t * 0.95) * 0.12);
      const rLegZ = 0.06 + fallFactor * (0.14 + Math.sin(t * 0.95) * 0.12);

      this.hero.leftArmPivot.rotation.x += (lArmX - this.hero.leftArmPivot.rotation.x) * blend;
      this.hero.rightArmPivot.rotation.x += (rArmX - this.hero.rightArmPivot.rotation.x) * blend;
      this.hero.leftArmPivot.rotation.z += (lArmZ - this.hero.leftArmPivot.rotation.z) * blend;
      this.hero.rightArmPivot.rotation.z += (rArmZ - this.hero.rightArmPivot.rotation.z) * blend;
      this.hero.leftLegPivot.rotation.x += (lLegX - this.hero.leftLegPivot.rotation.x) * blend;
      this.hero.rightLegPivot.rotation.x += (rLegX - this.hero.rightLegPivot.rotation.x) * blend;
      this.hero.leftLegPivot.rotation.z += (lLegZ - this.hero.leftLegPivot.rotation.z) * blend;
      this.hero.rightLegPivot.rotation.z += (rLegZ - this.hero.rightLegPivot.rotation.z) * blend;
    }

    // Shield & speed aura visuals
    this.hero.shieldMesh.visible = this.activePowerUps.has('shield') && !isFirstPerson;
    if (this.hero.shieldMesh.visible) {
      this.hero.shieldMesh.rotation.y += dt * 1.4;
      this.hero.shieldMesh.rotation.x += dt * 0.6;
    }
    this.hero.speedAura.visible =
      (this.activePowerUps.has('speed') || this.activePowerUps.has('superswing')) && !isFirstPerson;
    if (this.hero.speedAura.visible) {
      const auraMat = this.hero.speedAura.material as THREE.MeshBasicMaterial;
      auraMat.color.setHex(this.activePowerUps.has('speed') ? 0xf59e0b : 0xf43f5e);
      this.hero.speedAura.rotation.y += dt * 9;
    }

    // Update soft radial contact shadow on street below interpolated hero position
    const heightScale = clamp(1 - ry * 0.015, 0.4, 1.3);
    this.contactShadow.position.set(rx, 0.04, rz);
    this.contactShadow.scale.setScalar(heightScale);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = clamp(
      0.58 - ry * 0.014,
      0.1,
      0.58,
    );

    // Update thin multi-strand spider-silk web line + billboarded anchor web-splat patch
    if (p.isSwinging && p.anchorPos) {
      this.webShootAnim = Math.min(1, this.webShootAnim + dt / 0.085);
      const extend = 1 - Math.pow(1 - this.webShootAnim, 3);

      this.webMesh.visible = true;
      this.webGlowMesh.visible = true;
      if (isFirstPerson) {
        _v1.set(this.webHandSide * 0.52, -0.5, -0.82).applyMatrix4(this.camera.matrixWorld);
      } else {
        this.hero.root.updateMatrixWorld(false);
        const hand = this.webHandSide === 1 ? this.hero.rightHandTip : this.hero.leftHandTip;
        hand.getWorldPosition(_v1);
      }
      _v2.set(p.anchorPos.x, p.anchorPos.y, p.anchorPos.z);
      _v3.subVectors(_v2, _v1);
      const len = _v3.length();
      if (len > 0.1) {
        this.webMesh.position.copy(_v1);
        _v3.divideScalar(len);
        _quat.setFromUnitVectors(_up, _v3);
        this.webMesh.quaternion.copy(_quat);
        const thickness = isFirstPerson ? 1.45 : 1.05;
        const drawnLen = len * extend;
        this.webMesh.scale.set(thickness, drawnLen, thickness);

        // Subtle secondary gossamer strand offset by a tiny sway for natural organic braid look
        const jitter = Math.sin(this.renderTime * 22 + len * 0.4) * 0.035;
        this.webGlowMesh.position.set(
          _v1.x + jitter,
          _v1.y + 0.025,
          _v1.z - jitter * 0.6,
        );
        this.webGlowMesh.quaternion.copy(_quat);
        this.webGlowMesh.scale.set(thickness * 0.95, drawnLen, thickness * 0.95);
      }

      if (this.webShootAnim > 0.65) {
        this.webSplatMesh.visible = true;
        this.webSplatMesh.position.set(p.anchorPos.x, p.anchorPos.y, p.anchorPos.z);
        this.webSplatMesh.lookAt(this.camera.position);
        const splatScale = 0.72 + Math.min(1, (this.webShootAnim - 0.65) / 0.35) * 0.45;
        this.webSplatMesh.scale.setScalar(splatScale);
      } else {
        this.webSplatMesh.visible = false;
      }
    } else {
      this.webMesh.visible = false;
      this.webGlowMesh.visible = false;
      this.webSplatMesh.visible = false;
    }
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    const isFP = this.settings.perspective === 'first-person' && this.gameState === 'playing';
    const damp = 1 - Math.exp(-8.5 * dt);
    const speedRatio = clamp(
      (p.forwardSpeed - WORLD.BASE_FORWARD_SPEED) /
        (WORLD.MAX_FORWARD_SPEED - WORLD.BASE_FORWARD_SPEED),
      0,
      1.3,
    );

    const targetSwingBlend = p.isSwinging ? 1 : 0;
    this.swingCamBlend += (targetSwingBlend - this.swingCamBlend) * (1 - Math.exp(-5.2 * dt));

    const aspect = this.camera.aspect || 1;
    // Narrow portrait phones lose horizontal FOV with fixed vertical FOV; boost FOV & pull back slightly so walls, anchors, and obstacles stay readable
    const portraitBoost = aspect < 0.8 ? clamp((0.8 - aspect) * 42, 0, 16) : 0;
    const portraitPullback = aspect < 0.8 ? clamp((0.8 - aspect) * 11, 0, 3.8) : 0;

    const targetFov = Math.min(
      100,
      (isFP ? 78 : 64) +
        portraitBoost +
        speedRatio * 14 +
        (this.activePowerUps.has('speed') ? 8 : 0) +
        this.swingCamBlend * 2.8,
    );
    this.camFov += (targetFov - this.camFov) * (1 - Math.exp(-5.0 * dt));
    if (Math.abs(this.camera.fov - this.camFov) > 0.05) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    const rx = this.renderPos.x;
    const ry = this.renderPos.y;
    const rz = this.renderPos.z;
    const rRoll = this.renderRoll;

    if (this.gameState === 'title') {
      // Sweeping heroic canyon camera framing the live web-swinger (tighter sway on narrow mobile screens)
      const swayAmp = aspect < 0.8 ? 2.2 : 4.2;
      const sway = Math.sin(this.renderTime * 0.45) * swayAmp;
      _v1.set(
        rx * 0.55 + sway,
        ry + 4.8 + portraitPullback * 0.2,
        rz + 13.5 + portraitPullback,
      );
      _v2.set(rx * 0.4, ry + 1.5, rz - 22);
      this.camPos.lerp(_v1, 1 - Math.exp(-4.5 * dt));
      this.camLook.lerp(_v2, 1 - Math.exp(-5.5 * dt));
      this.camRoll += (rRoll * 0.35 - this.camRoll) * damp;
    } else if (isFP) {
      // First-person POV right behind character's eyes with thrilling swing tilt
      _v1.set(rx, ry + 0.72, rz - 0.15);
      _v2.set(
        rx + p.vel.x * 0.32,
        ry + 0.55 + p.vel.y * 0.14,
        rz - 26,
      );
      this.camPos.copy(_v1);
      this.camLook.lerp(_v2, 1 - Math.exp(-14 * dt));
      this.camRoll += (rRoll * 0.78 - this.camRoll) * damp;
    } else {
      // Dynamic Third-Person POV chase camera with smooth swing height transition
      _v1.set(
        rx * 0.88 - p.vel.x * 0.07,
        ry + 3.6 + this.swingCamBlend * 0.85 + portraitPullback * 0.22,
        rz + 10.6 + speedRatio * 1.4 + portraitPullback,
      );
      _v2.set(rx * 0.92 + p.vel.x * 0.12, ry + 1.1, rz - 24);
      this.camPos.lerp(_v1, 1 - Math.exp(-7.5 * dt));
      this.camLook.lerp(_v2, 1 - Math.exp(-9.5 * dt));
      this.camRoll += (rRoll * 0.45 - this.camRoll) * damp;
    }

    // Hard clamp camera height so neither dives nor shakes ever dip below the road
    this.camPos.y = Math.max(this.camPos.y, 1.85);

    // Apply decaying trauma^2 camera shake
    const shakeAmt = this.shakeTrauma * this.shakeTrauma;
    const sx = (Math.random() - 0.5) * 1.6 * shakeAmt;
    const sy = (Math.random() - 0.5) * 1.6 * shakeAmt;

    this.camera.position.set(
      this.camPos.x + sx,
      Math.max(1.65, this.camPos.y + sy),
      this.camPos.z,
    );
    this.camera.lookAt(this.camLook);
    this.camera.rotateZ(this.camRoll);
  }

  private getMissileWarning(): MissileWarningHUD {
    if (this.missiles.length === 0) return EMPTY_MISSILE_WARNING;
    let closest: ActiveMissile | null = null;
    let closestDist = Infinity;
    const targets: MissileWarningHUD['targets'] = [];

    for (const m of this.missiles) {
      const dz = m.pos.z - this.player.pos.z;
      if (dz > -0.5) {
        if (dz < closestDist) {
          closestDist = dz;
          closest = m;
        }
        // Project crossing point on the player's Z plane onto viewport coordinates
        const dx = m.pos.x - this.player.pos.x;
        const dy = m.pos.y - this.player.pos.y;
        const xyDist = Math.hypot(dx, dy);
        let screenX: number;
        let screenY: number;
        if (this.settings.perspective === 'first-person') {
          // Camera sits slightly ahead of player.pos.z in FP mode, so map relative X/Y directly
          screenX = clamp(0.5 + dx / 24, 0.08, 0.92);
          screenY = clamp(0.5 - dy / 18, 0.1, 0.88);
        } else {
          _proj.set(m.pos.x, m.pos.y, this.player.pos.z);
          _proj.project(this.camera);
          if (_proj.z >= 1 || _proj.z <= -1) {
            screenX = clamp(0.5 + dx / 24, 0.08, 0.92);
            screenY = clamp(0.5 - dy / 18, 0.1, 0.88);
          } else {
            screenX = clamp((_proj.x + 1) * 0.5, 0.08, 0.92);
            screenY = clamp((1 - _proj.y) * 0.5, 0.1, 0.88);
          }
        }
        targets.push({
          id: m.id,
          distance: Math.max(0, Math.round(dz)),
          x: screenX,
          y: screenY,
          threatClose: xyDist < 3.6,
        });
      }
    }

    if (!closest) return EMPTY_MISSILE_WARNING;
    return {
      active: true,
      distance: Math.max(0, Math.round(closestDist)),
      xOffset: clamp((closest.pos.x - this.player.pos.x) / 14, -1, 1),
      yOffset: clamp((closest.pos.y - this.player.pos.y) / 14, -1, 1),
      targets,
    };
  }

  private pushHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 66) return;
    this.lastHudPush = now;

    const powerUps: ActivePowerUpHUD[] = [];
    this.activePowerUps.forEach((remaining, type) => {
      powerUps.push({
        type,
        remaining,
        duration: POWERUP_META[type].duration,
      });
    });

    // Project lock-on anchor to viewport coordinates for crisp diegetic reticle
    let lockReticle = { visible: false, x: 0.5, y: 0.35, distance: 0 };
    if (this.gameState === 'playing' && this.currentLockedAnchor) {
      _proj.set(
        this.currentLockedAnchor.pos.x,
        this.currentLockedAnchor.pos.y,
        this.currentLockedAnchor.pos.z,
      );
      _proj.project(this.camera);
      if (_proj.z >= -1 && _proj.z <= 1) {
        lockReticle = {
          visible: true,
          x: (_proj.x + 1) * 0.5,
          y: (1 - _proj.y) * 0.5,
          distance: Math.round(vecDist(this.player.pos, this.currentLockedAnchor.pos)),
        };
      }
    }

    const speedRatio = clamp((this.player.forwardSpeed * 3.6) / 220, 0, 1);

    const currentScore = this.gameState === 'title' ? 0 : this.computeCurrentScore();
    this.onHudUpdate({
      state: this.gameState,
      mode: this.settings.mode,
      lives: this.lives,
      maxLives: WORLD.MAX_LIVES,
      isInvulnerable: this.invulnTimer > 0,
      score: currentScore,
      bestScore: Math.max(this.bestScore, this.settings.mode === 'classic' ? currentScore : 0),
      distance: Math.max(0, Math.round(-this.player.pos.z)),
      coins: this.coinsCollected,
      speedKmh: Math.round(this.player.forwardSpeed * 3.6),
      speedRatio,
      combo: this.combo,
      nearMisses: this.nearMisses,
      isSwinging: this.player.isSwinging,
      hasShield: this.activePowerUps.has('shield'),
      timePhase: this.dayCyclePhase,
      activePowerUps: powerUps,
      missileWarning: this.getMissileWarning(),
      lockReticle,
      callout: this.callout,
      deathReason: this.deathReason,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private getEffectivePixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    if (this.qualityTier === 'low') return Math.min(dpr, 1.0);
    if (this.qualityTier === 'balanced') return Math.min(dpr, 1.35);
    return Math.min(dpr, 2);
  }

  private applyQualityTier(tier: 'high' | 'balanced' | 'low'): void {
    if (this.qualityTier === tier) return;
    this.qualityTier = tier;
    this.renderer.setPixelRatio(this.getEffectivePixelRatio());
    // Disable expensive real-time shadow pass on balanced & low tiers to stabilize mobile frame times
    const useShadows = !this.isSoftwareGl && tier === 'high';
    this.renderer.shadowMap.enabled = useShadows;
    this.sunLight.castShadow = useShadows;
  }

  private updateAdaptiveQuality(rawDt: number): void {
    if (this.isSoftwareGl || this.gameState !== 'playing' || rawDt <= 0 || rawDt > 0.25) return;
    const instFps = Math.min(120, 1 / rawDt);
    this.smoothedFps += (instFps - this.smoothedFps) * 0.08;

    if (this.smoothedFps < 48) {
      this.lowFpsTimer += rawDt;
      this.highFpsTimer = 0;
      if (this.lowFpsTimer > 1.1) {
        this.lowFpsTimer = 0;
        if (this.qualityTier === 'high') this.applyQualityTier('balanced');
        else if (this.qualityTier === 'balanced') this.applyQualityTier('low');
      }
    } else if (this.smoothedFps > 57) {
      this.highFpsTimer += rawDt;
      this.lowFpsTimer = 0;
      if (this.highFpsTimer > 6.0) {
        this.highFpsTimer = 0;
        if (this.qualityTier === 'low') this.applyQualityTier('balanced');
        else if (this.qualityTier === 'balanced') this.applyQualityTier('high');
      }
    } else {
      this.lowFpsTimer = Math.max(0, this.lowFpsTimer - rawDt * 0.5);
      this.highFpsTimer = Math.max(0, this.highFpsTimer - rawDt * 0.5);
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.isHidden) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private updateReticleDirect(): void {
    if (!this.onReticleUpdate) return;
    if (this.gameState !== 'playing' || !this.currentLockedAnchor) {
      this.onReticleUpdate(false, 0.5, 0.35, false);
      return;
    }
    _proj.set(
      this.currentLockedAnchor.pos.x,
      this.currentLockedAnchor.pos.y,
      this.currentLockedAnchor.pos.z,
    );
    _proj.project(this.camera);
    if (_proj.z >= -1 && _proj.z <= 1) {
      this.onReticleUpdate(
        true,
        clamp((_proj.x + 1) * 0.5, 0.04, 0.96),
        clamp((1 - _proj.y) * 0.5, 0.06, 0.9),
        this.player.isSwinging,
      );
    } else {
      this.onReticleUpdate(false, 0.5, 0.35, false);
    }
  }

  private tick(): void {
    if (this.disposed || this.isHidden) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTs) / 1000;
    this.lastFrameTs = now;

    if (this.gameState === 'paused') {
      // Skip 3D scene rendering & React HUD pushes while paused to save GPU/CPU/battery
      this.scheduleNextFrame();
      return;
    }

    this.updateAdaptiveQuality(rawDt);
    this.updateSimulation(rawDt);
    this.renderer.render(this.scene, this.camera);
    this.updateReticleDirect();

    if (this.gameState === 'playing') {
      this.pushHud(false);
    }

    this.scheduleNextFrame();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.getEffectivePixelRatio());
    this.updateCachedCanvasRect();
  }

  // Public API for React UI shell
  public startRun(): void {
    this.sound.unlock();
    this.sound.startMusic(true);
    this._lastBiomeDist = -1;
    this.gameState = 'playing';
    this.resetWorld(false);
    document.body.dataset.state = 'playing';
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.pushHud(true);
  }

  public pause(): void {
    if (this.gameState !== 'playing') return;
    this.gameState = 'paused';
    document.body.dataset.state = 'paused';
    this.onReticleUpdate?.(false, 0.5, 0.35, false);
    this.sound.updateWind(0, false, false);
    this.sound.stopMusic();
    this.keys.clear();
    this.mouseDown = false;
    this.pushHud(true);
  }

  public resume(): void {
    if (this.gameState !== 'paused') return;
    this.sound.unlock();
    this.sound.startMusic();
    this.gameState = 'playing';
    document.body.dataset.state = 'playing';
    this.lastFrameTs = performance.now();
    this.pushHud(true);
  }

  public returnToTitle(): void {
    this.sound.stopMusic(true);
    this.sound.updateWind(0, false, false);
    this._lastBiomeDist = -1;
    this.resetWorld(true);
    this.gameState = 'title';
    document.body.dataset.state = 'title';
    this.onReticleUpdate?.(false, 0.5, 0.35, false);
    this.pushHud(true);
  }

  public updateSettings(next: GameSettings): void {
    const timeChanged = next.timeOfDay !== this.settings.timeOfDay;
    const biomeChanged = next.biomeMode !== this.settings.biomeMode;
    this.settings = { ...next };
    this.sound.applySettings(this.settings);
    if (biomeChanged) {
      const lockedBiome: BiomeId | null =
        this.settings.biomeMode === 'auto' ? null : this.settings.biomeMode;
      if (this.gameState === 'title') {
        // Immediately rebuild the live hero background so players preview the chosen biome
        this.resetWorld(true);
      } else {
        this.biomeManager = new BiomeManager(
          this.biomeManager.getSeed(),
          BIOME_CONFIGS,
          lockedBiome,
        );
        this._lastBiomeDist = -1;
        this.lastAnnouncedBiome =
          lockedBiome ??
          this.biomeManager.getStateAtDistance(Math.max(0, -this.renderPos.z)).dominantBiome;
        this.applyDayNightLighting();
        this.renderer.render(this.scene, this.camera);
      }
    } else if (timeChanged) {
      if (this.settings.timeOfDay === 'day') this.dayCyclePhase = 0.08;
      else if (this.settings.timeOfDay === 'evening') this.dayCyclePhase = 0.34;
      else if (this.settings.timeOfDay === 'night') this.dayCyclePhase = 0.65;
      this.applyDayNightLighting();
      this.renderer.render(this.scene, this.camera);
    }
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore storage errors
    }
    this.pushHud(true);
  }

  public setPerspective(mode: PerspectiveMode): void {
    this.updateSettings({ ...this.settings, perspective: mode });
  }

  public togglePerspective(): void {
    const next: PerspectiveMode =
      this.settings.perspective === 'third-person' ? 'first-person' : 'third-person';
    this.setPerspective(next);
  }

  public toggleMute(): void {
    this.updateSettings({ ...this.settings, muted: !this.settings.muted });
  }

  public setReticleCallback(
    cb: ((visible: boolean, x: number, y: number, isSwinging: boolean) => void) | null,
  ): void {
    this.onReticleUpdate = cb;
  }

  public getSettings(): GameSettings {
    return { ...this.settings };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    this.boundCleanup.forEach((fn) => fn());
    this.sound.dispose();
    this.clearChunks();
    this.clearMissiles();
    this.disposePooledMissiles();
    this.biomePropPool?.dispose();
    this.biomePropPool = null;
    this.distantBiomeRanges = null;
    this.currentLockedAnchor = null;
    disposeObjectResources(this.scene);
    this.biomeAssets?.dispose();
    this.biomeAssets = null;
    this.sunLight?.dispose();
    this.envRT?.dispose();
    this.envRT = null;
    this.scene.environment = null;
    this.cloudMat?.dispose();
    this.cloudItems = [];
    this.windStreaks = [];
    [
      this.sharedRoadGeo,
      this.sharedLampPoleGeo,
      this.sharedLampBulbGeo,
      this.sharedLampPoolGeo,
      this.sharedTrafficMastGeo,
      this.sharedTrafficArmGeo,
      this.sharedTrafficHousingGeo,
      this.sharedTrafficLensGeo,
      this.sharedBeaconGeo,
      this.sharedUnitBoxGeo,
      this.sharedUnitCyl10Geo,
      this.sharedUnitCyl6Geo,
      this.sharedUnitCone10Geo,
      this.sharedMarkerOuterGeo,
      this.sharedMarkerInnerGeo,
    ].forEach((g) => g?.dispose());
    [
      ...this.buildingMaterials,
      ...(this.billboardMaterials ?? []),
      this.lampBulbMat,
      this.lampPoolMat,
      this.trafficRedMat,
      this.trafficYellowMat,
      this.trafficGreenMat,
      this.roofMat,
      this.darkTrimMat,
      this.hazardMat,
      this.roadMat,
      this.beaconMat,
      this.sharedMarkerOuterMat,
      this.sharedMarkerInnerMat,
    ].forEach((m) => m?.dispose());
    this.textures.dispose();
    this.renderer.renderLists?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export function loadSavedSettings(defaults: GameSettings): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const validModes: GameMode[] = ['classic', 'chill'];
    const validTimes: TimeOfDayMode[] = ['auto', 'day', 'evening', 'night'];
    const validBiomes: BiomeMode[] = [
      'auto',
      'neon_city',
      'mountain_valley',
      'cactus_desert',
      'mountain_peaks',
    ];
    return {
      perspective:
        parsed.perspective === 'first-person' ? 'first-person' : 'third-person',
      mode: parsed.mode && validModes.includes(parsed.mode) ? parsed.mode : defaults.mode,
      timeOfDay:
        parsed.timeOfDay && validTimes.includes(parsed.timeOfDay)
          ? parsed.timeOfDay
          : defaults.timeOfDay,
      biomeMode:
        parsed.biomeMode && validBiomes.includes(parsed.biomeMode)
          ? parsed.biomeMode
          : defaults.biomeMode,
      muted: Boolean(parsed.muted),
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? clamp(parsed.musicVolume, 0, 1)
          : defaults.musicVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? clamp(parsed.sfxVolume, 0, 1)
          : defaults.sfxVolume,
      sensitivity:
        typeof parsed.sensitivity === 'number'
          ? clamp(parsed.sensitivity, 0.5, 1.8)
          : defaults.sensitivity,
    };
  } catch {
    return { ...defaults };
  }
}
