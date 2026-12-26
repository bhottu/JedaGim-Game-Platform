export type VehicleId =
  | 'jetpack-rakitan'
  | 'hoverboard-ion'
  | 'kapsul-elpiji'
  | 'kargo-umkm';

export type CameraMode = 'third' | 'first';
export type TouchMode = 'drag' | 'joystick';
export type QualityMode = 'auto' | 'low' | 'high';
export type SensitivityMode = 'smooth' | 'normal' | 'agile';
export type TimeOfDay = 'day' | 'night';
export type GamePhase = 'lobby' | 'playing' | 'paused' | 'finished';

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  shortName: string;
  tagline: string;
  skillName: string;
  skillDesc: string;
  primaryColor: string;
  accentColor: string;
  isSpecial?: boolean;
  maxBonusScore?: number;
  stats: {
    speed: number; // 1..10
    accel: number; // 1..10
    agility: number; // 1..10
    durability: number; // 1..10
  };
  physics: {
    cruiseSpeed: number; // m/s
    boostSpeed: number; // m/s
    accelRate: number; // m/s^2
    steerSpeed: number; // units/s
    hitRadius: number;
    nearMissBonusRadius: number;
    damageFactor: number; // multiplier on -250 hit penalty
    shockwaveRadius: number;
  };
}

export interface ZoneSpec {
  index: number;
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  minAlt: number;
  maxAlt: number;
  color: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
}

export interface UmkmAd {
  id: string;
  name: string;
  headline: string;
  tagline: string;
  category: string;
  primaryColor: string;
  accentColor: string;
  linkUrl: string;
  imageData?: string | null;
  impressions?: number;
}

export interface UmkmRotationResponse {
  ok: boolean;
  ikut: number;
  intervalMs: number;
  sisaMs: number;
  aktif: UmkmAd[];
  berikut: Array<{ id: string; name: string }>;
}

export interface LivePilot {
  id: string;
  name: string;
  unit: VehicleId;
  altitude: number;
  speed: number;
  finished: boolean;
  isBot?: boolean;
}

export interface LeaderboardEntry {
  rank?: number;
  id?: number;
  nickname: string;
  vehicleId: VehicleId;
  score: number;
  elapsedMs: number;
  maxCombo: number;
  capsules: number;
  isSpecial: boolean;
  createdAt: number;
}

export interface LeaderboardResponse {
  ok: boolean;
  period: 'hari-ini' | 'sepanjang-masa';
  totalRuns: number;
  totalPlayers: number;
  entries: LeaderboardEntry[];
}

export interface GameSettings {
  camera: CameraMode;
  touchMode: TouchMode;
  quality: QualityMode;
  sound: boolean;
  music: boolean;
  showLivePlayers: boolean;
  sensitivity: SensitivityMode;
  timeOfDay: TimeOfDay;
}

export interface HudCallout {
  id: number;
  text: string;
  tone: 'bonus' | 'combo' | 'zone' | 'umkm' | 'warn' | 'hit';
}

export interface ProximityAlert {
  id: number;
  text: string;
  kind: 'ahead' | 'behind' | 'passed' | 'zone';
}

export interface RunResult {
  score: number;
  baseTimeScore: number;
  grazeBonus: number;
  capsuleBonus: number;
  umkmSupplyBonus: number;
  penalties: number;
  elapsedMs: number;
  maxCombo: number;
  grazeCount: number;
  hitCount: number;
  capsules: number;
  totalCapsules: number;
  vehicleId: VehicleId;
  nickname: string;
  rank: number | null;
  isSpecialCapped: boolean;
  encounteredUmkm: UmkmAd[];
}

export interface HudSnapshot {
  phase: GamePhase;
  altitude: number;
  targetAltitude: number;
  speed: number;
  score: number;
  elapsedMs: number;
  combo: number;
  comboTimerRatio: number; // 0..1
  boostEnergy: number; // 0..100
  isBoosting: boolean;
  inStorm: boolean;
  cloudMist: number; // 0..1
  capsules: number;
  totalCapsules: number;
  zone: ZoneSpec;
  zoneProgress: number; // 0..1
  camera: CameraMode;
  timeOfDay: TimeOfDay;
  pilots: LivePilot[];
  onlineCount: number;
  callout: HudCallout | null;
  proximity: ProximityAlert | null;
}

export interface UmkmRegisterPayload {
  name: string;
  headline: string;
  tagline?: string;
  category: string;
  primaryColor: string;
  accentColor: string;
  linkUrl?: string;
  imageData?: string | null;
}
