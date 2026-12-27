export const KAABA_LAT = 21.422487;
export const KAABA_LON = 39.826206;
const EARTH_RADIUS_KM = 6371.0;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Calcule l'azimut initial (0° à 360°, Nord = 0°, Est = 90°) vers la Kaaba
 * par trigonométrie sphérique exacte.
 */
export function calculateQiblaBearing(latitude: number, longitude: number): number {
  const phi1 = toRadians(latitude);
  const phi2 = toRadians(KAABA_LAT);
  const deltaLambda = toRadians(KAABA_LON - longitude);

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

  const theta = Math.atan2(y, x);
  const bearing = (toDegrees(theta) + 360) % 360;
  return Number.isFinite(bearing) ? bearing : 0;
}

/**
 * Calcule la distance orthodromique en kilomètres jusqu'à la Kaaba (formule de Haversine).
 */
export function calculateDistanceToKaabaKm(latitude: number, longitude: number): number {
  const phi1 = toRadians(latitude);
  const phi2 = toRadians(KAABA_LAT);
  const dPhi = toRadians(KAABA_LAT - latitude);
  const dLambda = toRadians(KAABA_LON - longitude);

  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c);
}

/**
 * Retourne le point cardinal français correspondant à un azimut donné.
 */
export function getCardinalDirectionFr(bearing: number): string {
  const normalized = ((bearing % 360) + 360) % 360;
  const directions = ['Nord', 'Nord-Est', 'Est', 'Sud-Est', 'Sud', 'Sud-Ouest', 'Ouest', 'Nord-Ouest'];
  const index = Math.round(normalized / 45) % 8;
  return directions[index];
}

/**
 * Calcule l'angle relatif de l'aiguille Qibla par rapport au cap magnétique de l'appareil.
 */
export function getRelativeQiblaAngle(qiblaBearing: number, deviceHeading: number | null): number {
  if (deviceHeading === null || !Number.isFinite(deviceHeading)) {
    return ((qiblaBearing % 360) + 360) % 360;
  }
  return ((qiblaBearing - deviceHeading) % 360 + 360) % 360;
}
