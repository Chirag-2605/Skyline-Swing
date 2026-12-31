export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'classic' | 'chill';

export type TimeOfDayMode = 'auto' | 'day' | 'evening' | 'night';

export type PerspectiveMode = 'third-person' | 'first-person';

export type PowerUpType =
  | 'magnet'
  | 'speed'
  | 'shield'
  | 'slowmo'
  | 'superswing';

export type ObstacleKind =
  | 'crane'
  | 'drone'
  | 'gantry'
  | 'wire'
  | 'bridge'
  | 'billboard'
  | 'portal';

export type BiomeId =
  | 'neon_city'
  | 'mountain_valley'
  | 'cactus_desert'
  | 'mountain_peaks';

export type BiomeMode = 'auto' | BiomeId;

export type AnchorKind = 'pole' | 'crane' | 'bridge' | 'billboard' | 'roof';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerPhysicsState {
  pos: Vec3;
  vel: Vec3;
  isSwinging: boolean;
  anchorId: number | null;
  anchorPos: Vec3 | null;
  ropeLength: number;
  swingTime: number;
  zipCooldown: number;
  coyoteTime: number;
  isGrounded: boolean;
  isFalling: boolean;
  rollAngle: number;
  pitchAngle: number;
  forwardSpeed: number;
}

export interface SwingInput {
  steerX: number; // -1 (left) to 1 (right)
  steerY: number; // -1 (down/lengthen) to 1 (up/reel in)
}

export interface AnchorData {
  id: number;
  pos: Vec3;
  kind: AnchorKind;
  side: -1 | 0 | 1;
}

export interface ObstacleBox {
  id: number;
  kind: ObstacleKind;
  center: Vec3;
  halfExtents: Vec3;
  moving?: boolean;
  baseX?: number;
  moveAmp?: number;
  moveFreq?: number;
  movePhase?: number;
  nearMissed?: boolean;
  hit?: boolean;
  portalHole?: { halfW: number; halfH: number };
  threaded?: boolean;
  visualStyle?: BiomeId;
}

export interface CoinData {
  id: number;
  pos: Vec3;
  collected: boolean;
}

export interface PowerUpData {
  id: number;
  type: PowerUpType;
  pos: Vec3;
  collected: boolean;
}

export interface BuildingData {
  side: -1 | 1;
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  styleIndex: number;
  hasSpire: boolean;
  hasWaterTower: boolean;
  hasBillboard: boolean;
  billboardY: number;
  billboardColor: number;
  hasPenthouse: boolean;
}

export interface ChunkData {
  index: number;
  zStart: number; // more positive Z (closer to origin)
  zEnd: number;   // more negative Z (further ahead)
  buildings: BuildingData[];
  anchors: AnchorData[];
  obstacles: ObstacleBox[];
  coins: CoinData[];
  powerUps: PowerUpData[];
  biome?: BiomeId;
  nextBiome?: BiomeId;
  biomeBlend?: number;
}

export interface GameSettings {
  perspective: PerspectiveMode;
  mode: GameMode;
  timeOfDay: TimeOfDayMode;
  biomeMode: BiomeMode;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  sensitivity: number;
}

export interface ActivePowerUpHUD {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export interface MissileTargetMarker {
  id: number;
  distance: number; // meters behind player
  x: number;        // 0..1 normalized viewport X on player Z plane
  y: number;        // 0..1 normalized viewport Y on player Z plane
  threatClose: boolean; // true when aligned close to player body
}

export interface MissileWarningHUD {
  active: boolean;
  distance: number; // meters behind player
  xOffset: number;  // normalized -1..1 relative to screen width
  yOffset: number;  // normalized -1..1
  targets: MissileTargetMarker[];
}

export interface ProjectedPoint {
  visible: boolean;
  x: number; // 0..1 normalized viewport
  y: number; // 0..1 normalized viewport
  distance: number;
}

export interface FloatingCallout {
  id: number;
  label: string;
  sublabel?: string;
  tone: 'gold' | 'cyan' | 'crimson' | 'emerald';
}

export interface HudSnapshot {
  state: GameState;
  mode: GameMode;
  lives: number;
  maxLives: number;
  isInvulnerable: boolean;
  score: number;
  bestScore: number;
  distance: number;
  coins: number;
  speedKmh: number;
  speedRatio: number;
  combo: number;
  nearMisses: number;
  isSwinging: boolean;
  hasShield: boolean;
  timePhase: number; // 0..1 day-night cycle
  activePowerUps: ActivePowerUpHUD[];
  missileWarning: MissileWarningHUD;
  lockReticle: ProjectedPoint;
  callout: FloatingCallout | null;
  deathReason: string;
}

export const WORLD = {
  CANYON_HALF_WIDTH: 19,
  PLAY_HALF_WIDTH: 15.8,
  FLOOR_Y: 0.96, // exact boot-on-asphalt height so hero never floats or clips underground
  MIN_Y: 2.0,
  MAX_Y: 64.0,
  GROUND_Y: 0,
  CHUNK_LENGTH: 64,
  VISIBLE_CHUNKS_AHEAD: 6,
  VISIBLE_CHUNKS_BEHIND: 2,
  GRAVITY: -26.0,
  BASE_FORWARD_SPEED: 24.0,
  MAX_FORWARD_SPEED: 54.0,
  MIN_ROPE_LENGTH: 8.5,
  MAX_ROPE_LENGTH: 48.0,
  PLAYER_RADIUS: 0.75,
  NEAR_MISS_MARGIN: 2.35,
  COIN_RADIUS: 1.45,
  POWERUP_RADIUS: 3.6,
  MAX_LIVES: 3,
} as const;

export const POWERUP_META: Record<
  PowerUpType,
  { label: string; color: string; hex: number; duration: number }
> = {
  magnet: { label: 'Magnet', color: '#10b981', hex: 0x10b981, duration: 9 },
  speed: { label: 'Speed Boost', color: '#f59e0b', hex: 0xf59e0b, duration: 6 },
  shield: { label: 'Shield', color: '#38bdf8', hex: 0x38bdf8, duration: 15 },
  slowmo: { label: 'Slow Motion', color: '#818cf8', hex: 0x818cf8, duration: 6 },
  superswing: { label: 'Super Swing', color: '#f43f5e', hex: 0xf43f5e, duration: 7 },
};

export const DEFAULT_SETTINGS: GameSettings = {
  perspective: 'third-person',
  mode: 'classic',
  timeOfDay: 'auto',
  biomeMode: 'auto',
  muted: false,
  musicVolume: 0.35,
  sfxVolume: 0.75,
  sensitivity: 1.0,
};
