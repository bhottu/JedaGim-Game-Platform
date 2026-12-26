import type { ZoneSpec } from '../types.ts';

export const TARGET_ALTITUDE = 10000;
export const STARTING_SCORE = 12000;
export const SCORE_DRAIN_PER_SEC = 28;
export const STORM_DRAIN_PER_SEC = 45;
export const HIT_PENALTY = 250;
export const CAPSULE_BONUS = 150;
export const UMKM_SUPPLY_BONUS = 75;
export const GRAZE_BASE_BONUS = 40;
export const TOTAL_CAPSULES = 10;
export const MAX_COMBO = 8;

export const ZONES: ZoneSpec[] = [
  {
    index: 0,
    id: 'troposfer',
    name: 'Troposfer',
    shortName: 'Troposfer',
    subtitle: 'Senja Nusantara · Hindari drone & awan badai',
    minAlt: 0,
    maxAlt: 2500,
    color: '#fb923c',
    skyTop: '#16244f',
    skyMid: '#3a4b88',
    skyHorizon: '#ff9457',
    fogColor: '#505c8f',
    sunColor: '#ffd29d',
    sunIntensity: 2.1,
    hemiSky: '#88b4ff',
    hemiGround: '#d97736',
    hemiIntensity: 1.15,
  },
  {
    index: 1,
    id: 'stratosfer',
    name: 'Stratosfer',
    shortName: 'Stratosfer',
    subtitle: 'Awan di bawah kaki · Waspada pesawat kargo',
    minAlt: 2500,
    maxAlt: 5000,
    color: '#38bdf8',
    skyTop: '#08122e',
    skyMid: '#183775',
    skyHorizon: '#48a4f2',
    fogColor: '#1b356b',
    sunColor: '#d9efff',
    sunIntensity: 2.35,
    hemiSky: '#6cc4ff',
    hemiGround: '#1a2f63',
    hemiIntensity: 0.95,
  },
  {
    index: 2,
    id: 'karman',
    name: 'Karman Line',
    shortName: 'Karman',
    subtitle: 'Batas antariksa · Lengkungan Bumi mulai tampak!',
    minAlt: 5000,
    maxAlt: 7500,
    color: '#818cf8',
    skyTop: '#030612',
    skyMid: '#0b173d',
    skyHorizon: '#2368b8',
    fogColor: '#0b1430',
    sunColor: '#f5fbff',
    sunIntensity: 2.55,
    hemiSky: '#7dd3fc',
    hemiGround: '#0e244d',
    hemiIntensity: 0.72,
  },
  {
    index: 3,
    id: 'orbit',
    name: 'Low Earth Orbit',
    shortName: 'Orbit',
    subtitle: 'Stasiun Orbit Nusantara menanti di 10.000 m!',
    minAlt: 7500,
    maxAlt: 10000,
    color: '#2dd4bf',
    skyTop: '#01030a',
    skyMid: '#04091b',
    skyHorizon: '#0d3669',
    fogColor: '#030714',
    sunColor: '#ffffff',
    sunIntensity: 2.8,
    hemiSky: '#bae6fd',
    hemiGround: '#0b1933',
    hemiIntensity: 0.58,
  },
];

export function getZoneAtAltitude(altitude: number): ZoneSpec {
  const clamped = Math.max(0, Math.min(TARGET_ALTITUDE - 1, altitude));
  for (let i = ZONES.length - 1; i >= 0; i--) {
    if (clamped >= ZONES[i].minAlt) {
      return ZONES[i];
    }
  }
  return ZONES[0];
}
