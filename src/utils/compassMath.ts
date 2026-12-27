import {
  KAABA_LAT,
  KAABA_LON,
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  getCardinalDirectionFr,
  getRelativeQiblaAngle,
} from './qibla';

export {
  KAABA_LAT,
  KAABA_LON,
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  getCardinalDirectionFr,
  getRelativeQiblaAngle,
};

export interface TurnGuidance {
  deltaDeg: number;
  absDeg: number;
  aligned: boolean;
  instruction: string;
}

export type CompassReliabilityLevel = 'high' | 'medium' | 'low' | 'unknown';

export interface CompassAccuracyAssessment {
  level: CompassReliabilityLevel;
  label: string;
  needsCalibration: boolean;
  hint: string;
}

export interface GeoPlaceHierarchyInput {
  country?: string;
  territoryOrIsland?: string;
  region?: string;
  department?: string;
  city?: string;
  village?: string;
}

const ROSE_16_FR: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'N', label: 'Nord' },
  { code: 'NNE', label: 'Nord-Nord-Est' },
  { code: 'NE', label: 'Nord-Est' },
  { code: 'ENE', label: 'Est-Nord-Est' },
  { code: 'E', label: 'Est' },
  { code: 'ESE', label: 'Est-Sud-Est' },
  { code: 'SE', label: 'Sud-Est' },
  { code: 'SSE', label: 'Sud-Sud-Est' },
  { code: 'S', label: 'Sud' },
  { code: 'SSO', label: 'Sud-Sud-Ouest' },
  { code: 'SO', label: 'Sud-Ouest' },
  { code: 'OSO', label: 'Ouest-Sud-Ouest' },
  { code: 'O', label: 'Ouest' },
  { code: 'ONO', label: 'Ouest-Nord-Ouest' },
  { code: 'NO', label: 'Nord-Ouest' },
  { code: 'NNO', label: 'Nord-Nord-Ouest' },
];

export function wrapDegrees(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return ((value % 360) + 360) % 360;
}

export function magneticToTrueHeading(
  magneticHeading: number,
  declinationEastDeg: number | null,
): number {
  if (declinationEastDeg === null || !Number.isFinite(declinationEastDeg)) {
    return wrapDegrees(magneticHeading);
  }
  return wrapDegrees(magneticHeading + declinationEastDeg);
}

export function trueToMagneticBearing(
  trueBearing: number,
  declinationEastDeg: number | null,
): number {
  if (declinationEastDeg === null || !Number.isFinite(declinationEastDeg)) {
    return wrapDegrees(trueBearing);
  }
  return wrapDegrees(trueBearing - declinationEastDeg);
}

export function getDetailedDirectionFr(bearing: number): { code: string; label: string } {
  const index = Math.round(wrapDegrees(bearing) / 22.5) % 16;
  return ROSE_16_FR[index];
}

export function computeTurnGuidance(
  targetBearing: number,
  currentHeading: number,
  toleranceDeg = 5,
): TurnGuidance {
  const raw = wrapDegrees(targetBearing - currentHeading);
  const deltaDeg = raw > 180 ? raw - 360 : raw;
  const absDeg = Math.abs(deltaDeg);
  if (absDeg <= toleranceDeg) {
    return {
      deltaDeg,
      absDeg,
      aligned: true,
      instruction: 'Aligné vers la Qibla',
    };
  }
  const rounded = Math.round(absDeg);
  return {
    deltaDeg,
    absDeg,
    aligned: false,
    instruction:
      deltaDeg > 0
        ? `Tournez à droite de ${rounded}°`
        : `Tournez à gauche de ${rounded}°`,
  };
}

export function interpolateAngleCircular(prevDeg: number, nextDeg: number, weight = 0.25): number {
  const clamped = Math.max(0, Math.min(1, weight));
  const delta = ((nextDeg - prevDeg + 540) % 360) - 180;
  return wrapDegrees(prevDeg + delta * clamped);
}

export function formatDMS(value: number, axis: 'lat' | 'lon'): string {
  const hemisphere = axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'O';
  const abs = Math.abs(value);
  const degrees = Math.floor(abs);
  const minutesFloat = (abs - degrees) * 60;
  const minutes = Math.floor(minutesFloat);
  const seconds = (minutesFloat - minutes) * 60;
  return `${degrees}° ${String(minutes).padStart(2, '0')}′ ${seconds.toFixed(1).padStart(4, '0')}″ ${hemisphere}`;
}

export function assessCompassAccuracy(params: {
  hasLiveHeading: boolean;
  isAbsolute: boolean;
  accuracyDeg: number | null;
}): CompassAccuracyAssessment {
  if (!params.hasLiveHeading) {
    return {
      level: 'unknown',
      label: 'Aucun capteur actif',
      needsCalibration: false,
      hint: 'Activez les capteurs sur un téléphone ou une tablette dotés d’un magnétomètre.',
    };
  }
  if (!params.isAbsolute) {
    return {
      level: 'low',
      label: 'Orientation relative (non magnétique)',
      needsCalibration: true,
      hint: 'Le navigateur ne fournit pas le nord magnétique absolu. Calibrez ou suivez le relèvement théorique.',
    };
  }
  if (params.accuracyDeg !== null && Number.isFinite(params.accuracyDeg)) {
    if (params.accuracyDeg <= 15) {
      return {
        level: 'high',
        label: `Précision élevée (±${Math.round(params.accuracyDeg)}°)`,
        needsCalibration: false,
        hint: 'Capteur fiable. Maintenez l’appareil à plat.',
      };
    }
    if (params.accuracyDeg <= 30) {
      return {
        level: 'medium',
        label: `Précision moyenne (±${Math.round(params.accuracyDeg)}°)`,
        needsCalibration: false,
        hint: 'Éloignez l’appareil des sources magnétiques et métaux pour améliorer la mesure.',
      };
    }
    return {
      level: 'low',
      label: `Précision faible (±${Math.round(params.accuracyDeg)}°)`,
      needsCalibration: true,
      hint: 'Calibrez le capteur en effectuant plusieurs mouvements en huit.',
    };
  }
  return {
    level: 'medium',
    label: 'Cap absolu actif (précision non communiquée)',
    needsCalibration: false,
    hint: 'Si la direction semble décalée, effectuez un mouvement en huit loin des objets métalliques.',
  };
}

export function buildHierarchyParts(place: GeoPlaceHierarchyInput): string[] {
  const ordered = [
    place.country,
    place.territoryOrIsland,
    place.region,
    place.department,
    place.city,
    place.village,
  ];
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const item of ordered) {
    const clean = item?.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(clean);
  }
  return parts;
}

/**
 * Calcule la distance en mètres entre deux points GPS (Haversine).
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Détecte une interférence magnétique probable hors plage géomagnétique terrestre normale (~25 à 65 µT).
 */
export function detectMagneticInterference(fieldUt: number | null): boolean {
  if (fieldUt === null || !Number.isFinite(fieldUt)) return false;
  return fieldUt < 20 || fieldUt > 75;
}

