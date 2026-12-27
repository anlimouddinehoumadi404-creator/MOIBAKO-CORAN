import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KAABA_LAT,
  KAABA_LON,
  assessCompassAccuracy,
  buildHierarchyParts,
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  computeTurnGuidance,
  formatDMS,
  getDetailedDirectionFr,
  interpolateAngleCircular,
  magneticToTrueHeading,
  trueToMagneticBearing,
  wrapDegrees,
} from './compassMath';
import {
  FEATURED_LOCATIONS,
  filterFeaturedLocations,
  getWorldCountriesFr,
} from '../data/worldLocations';

test('Kaaba reference coordinates match exact prompt specification', () => {
  assert.equal(KAABA_LAT, 21.422487);
  assert.equal(KAABA_LON, 39.826206);
});

test('Qibla bearing and distance are mathematically accurate across Indian Ocean and world cities', () => {
  const cases: Array<{ name: string; lat: number; lon: number; bearingRange: [number, number]; kmRange: [number, number] }> = [
    { name: 'Mamoudzou (Mayotte)', lat: -12.7806, lon: 45.2279, bearingRange: [348, 354], kmRange: [3750, 3950] },
    { name: 'Moroni (Grande Comore)', lat: -11.7172, lon: 43.2473, bearingRange: [352, 357], kmRange: [3650, 3780] },
    { name: 'Mutsamudu (Anjouan)', lat: -12.1667, lon: 44.3994, bearingRange: [350, 355], kmRange: [3700, 3860] },
    { name: 'Fomboni (Mohéli)', lat: -12.28, lon: 43.7425, bearingRange: [351, 356], kmRange: [3700, 3860] },
    { name: 'Saint-Denis (La Réunion)', lat: -20.8823, lon: 55.4504, bearingRange: [338, 344], kmRange: [4900, 5150] },
    { name: 'Antananarivo (Madagascar)', lat: -18.8792, lon: 47.5079, bearingRange: [347, 353], kmRange: [4450, 4650] },
    { name: 'Port-Louis (Maurice)', lat: -20.1609, lon: 57.5012, bearingRange: [334, 340], kmRange: [4900, 5150] },
    { name: 'Victoria (Seychelles)', lat: -4.6191, lon: 55.4513, bearingRange: [324, 333], kmRange: [3300, 3500] },
    { name: 'Paris (France)', lat: 48.8566, lon: 2.3522, bearingRange: [118, 121], kmRange: [4450, 4550] },
    { name: 'New York (USA)', lat: 40.7128, lon: -74.006, bearingRange: [57, 60], kmRange: [10200, 10400] },
    { name: 'Tokyo (Japon)', lat: 35.6762, lon: 139.6503, bearingRange: [291, 295], kmRange: [9400, 9600] },
    { name: 'La Mecque', lat: KAABA_LAT, lon: KAABA_LON, bearingRange: [0, 360], kmRange: [0, 1] },
  ];

  for (const c of cases) {
    const b = calculateQiblaBearing(c.lat, c.lon);
    const d = calculateDistanceToKaabaKm(c.lat, c.lon);
    assert.ok(
      b >= c.bearingRange[0] && b <= c.bearingRange[1],
      `${c.name} bearing expected in ${c.bearingRange}, got ${b.toFixed(2)}°`,
    );
    assert.ok(
      d >= c.kmRange[0] && d <= c.kmRange[1],
      `${c.name} distance expected in ${c.kmRange} km, got ${d} km`,
    );
  }
});

test('magnetic declination conversions are exact inverse operations', () => {
  const trueQibla = 351.2;
  const declWest = -8.917; // Mayotte WMM 2025
  const magQibla = trueToMagneticBearing(trueQibla, declWest);
  assert.ok(Math.abs(magQibla - 0.117) < 0.01, `Expected ~0.117°, got ${magQibla}`);
  assert.ok(Math.abs(wrapDegrees(magneticToTrueHeading(magQibla, declWest) - trueQibla)) < 0.01);

  const declEast = 2.5;
  assert.equal(magneticToTrueHeading(100, declEast), 102.5);
  assert.equal(trueToMagneticBearing(102.5, declEast), 100);
});

test('turn guidance picks shortest direction across 0°/360° boundary', () => {
  const right = computeTurnGuidance(10, 350);
  assert.equal(right.aligned, false);
  assert.ok(right.deltaDeg > 0 && Math.abs(right.deltaDeg - 20) < 0.01);
  assert.equal(right.instruction, 'Tournez à droite de 20°');

  const left = computeTurnGuidance(350, 10);
  assert.equal(left.aligned, false);
  assert.ok(left.deltaDeg < 0 && Math.abs(left.deltaDeg + 20) < 0.01);
  assert.equal(left.instruction, 'Tournez à gauche de 20°');

  const aligned = computeTurnGuidance(119, 121);
  assert.equal(aligned.aligned, true);
  assert.equal(aligned.instruction, 'Aligné vers la Qibla');
});

test('circular angle interpolation wraps smoothly across North (359° -> 1°)', () => {
  const mid = interpolateAngleCircular(359, 1, 0.5);
  assert.ok(mid < 1 || mid > 359, `Expected near 0°, got ${mid}`);
});

test('16-point cardinal directions and DMS formatting behave accurately', () => {
  assert.equal(getDetailedDirectionFr(0).code, 'N');
  assert.equal(getDetailedDirectionFr(22.5).code, 'NNE');
  assert.equal(getDetailedDirectionFr(135).code, 'SE');
  assert.equal(getDetailedDirectionFr(270).code, 'O');
  assert.equal(formatDMS(-12.7806, 'lat'), '12° 46′ 50.2″ S');
  assert.equal(formatDMS(45.2279, 'lon'), '45° 13′ 40.4″ E');
});

test('sensor accuracy assessment reports calibration needs honestly', () => {
  assert.equal(
    assessCompassAccuracy({ hasLiveHeading: false, isAbsolute: false, accuracyDeg: null }).level,
    'unknown',
  );
  assert.equal(
    assessCompassAccuracy({ hasLiveHeading: true, isAbsolute: false, accuracyDeg: 5 }).needsCalibration,
    true,
  );
  assert.equal(
    assessCompassAccuracy({ hasLiveHeading: true, isAbsolute: true, accuracyDeg: 45 }).needsCalibration,
    true,
  );
  assert.equal(
    assessCompassAccuracy({ hasLiveHeading: true, isAbsolute: true, accuracyDeg: 8 }).level,
    'high',
  );
});

test('world countries index and required Indian Ocean islands are present', () => {
  const countries = getWorldCountriesFr();
  assert.ok(countries.length >= 200, `Expected >=200 ISO countries/territories, got ${countries.length}`);

  const codes = new Set(countries.map((c) => c.code));
  for (const required of ['YT', 'KM', 'RE', 'MG', 'MU', 'SC', 'FR']) {
    assert.ok(codes.has(required), `Missing required territory code ${required}`);
  }

  for (const name of ['Mayotte', 'Anjouan', 'Grande Comore', 'Mohéli', 'La Réunion', 'Madagascar', 'Maurice', 'Seychelles', 'France']) {
    const matches = filterFeaturedLocations(name);
    assert.ok(matches.length >= 1, `Expected featured location match for ${name}`);
  }

  const hierarchy = buildHierarchyParts({
    country: 'Comores',
    territoryOrIsland: 'Anjouan',
    region: 'Anjouan',
    city: 'Mutsamudu',
  });
  assert.deepEqual(hierarchy, ['Comores', 'Anjouan', 'Mutsamudu']);
  assert.ok(FEATURED_LOCATIONS.some((l) => l.placeType === 'village' && l.name === 'Bouéni'));
});
