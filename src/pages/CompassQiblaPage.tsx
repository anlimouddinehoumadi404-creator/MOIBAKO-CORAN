import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Crosshair,
  Info,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useCompassSensors } from '../hooks/useCompassSensors';
import { CompassRoseSvg } from '../components/compass/CompassRoseSvg';
import { QiblaCompassSvg } from '../components/compass/QiblaCompassSvg';
import { WorldLocationSearch } from '../components/compass/WorldLocationSearch';
import { CalibrationModal } from '../components/compass/CalibrationModal';
import type { GeoLocationItem } from '../data/worldLocations';
import {
  fetchElevation,
  fetchMagneticDeclination,
  reverseGeocodePosition,
  type MagneticDeclinationData,
} from '../lib/geoApi';
import {
  KAABA_LAT,
  KAABA_LON,
  buildHierarchyParts,
  calculateDistanceMeters,
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  formatDMS,
  getDetailedDirectionFr,
  magneticToTrueHeading,
  trueToMagneticBearing,
} from '../utils/compassMath';

type ActiveTab = 'compass' | 'qibla';

interface ActivePosition {
  latitude: number;
  longitude: number;
  altitudeMeters: number | null;
  altitudeSource: 'gps' | 'dem' | null;
  accuracyMeters: number | null;
  source: 'gps' | 'manual' | 'default';
  label: string;
  hierarchy: string[];
  movedMeters?: number;
  gpsCourseDeg?: number | null;
  updatedAt: number;
}

const DEFAULT_FALLBACK_COORDS = {
  latitude: -12.7806,
  longitude: 45.2279,
  label: 'Mamoudzou, Mayotte',
  hierarchy: ['France', 'Mayotte', 'Mamoudzou'],
};

function mapGeolocationError(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Autorisation GPS refusée. Vous pouvez autoriser la localisation dans les paramètres du navigateur ou choisir un lieu manuellement ci-dessous.';
    case err.POSITION_UNAVAILABLE:
      return 'Position GPS indisponible (signal faible ou GPS désactivé sur l’appareil). Sélectionnez un lieu manuellement ci-dessous.';
    case err.TIMEOUT:
      return 'Délai d’attente GPS dépassé. Vérifiez que le GPS est activé ou réessayez en extérieur.';
    default:
      return 'Impossible d’obtenir votre position GPS pour le moment. Utilisez la recherche géographique manuelle.';
  }
}

export const CompassQiblaPage: React.FC = () => {
  const { prefs, updatePrefs, showToast } = useApp();
  const isOnline = useOnlineStatus();
  const sensors = useCompassSensors();

  const [activeTab, setActiveTab] = useState<ActiveTab>('compass');
  const [calibrationOpen, setCalibrationOpen] = useState(false);

  const [position, setPosition] = useState<ActivePosition>(() => {
    const hasPrefsCoords =
      Number.isFinite(prefs.latitude) && Number.isFinite(prefs.longitude);
    return {
      latitude: hasPrefsCoords ? prefs.latitude : DEFAULT_FALLBACK_COORDS.latitude,
      longitude: hasPrefsCoords ? prefs.longitude : DEFAULT_FALLBACK_COORDS.longitude,
      altitudeMeters: null,
      altitudeSource: null,
      accuracyMeters: null,
      source: 'default',
      label: hasPrefsCoords && prefs.cityLabel ? prefs.cityLabel : DEFAULT_FALLBACK_COORDS.label,
      hierarchy: hasPrefsCoords && prefs.cityLabel ? [prefs.cityLabel] : DEFAULT_FALLBACK_COORDS.hierarchy,
      updatedAt: Date.now(),
    };
  });

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsWatchActive, setGpsWatchActive] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [geoDataError, setGeoDataError] = useState<string | null>(null);
  const [refreshingMeta, setRefreshingMeta] = useState(false);
  const [declination, setDeclination] = useState<MagneticDeclinationData | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const lastMetaFetchKeyRef = useRef<string>('');

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsWatchActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopGpsWatch();
    };
  }, [stopGpsWatch]);

  const loadGeoMetadata = useCallback(
    async (
      lat: number,
      lon: number,
      options?: { shouldReverse?: boolean; hasGpsAltitude?: boolean; force?: boolean },
    ) => {
      if (!isOnline) {
        setGeoDataError(
          'Hors connexion : la déclinaison magnétique (WMM 2025) et le géocodage inversé nécessitent Internet. Le calcul géométrique Qibla reste exact.',
        );
        return;
      }
      const key = `${lat.toFixed(3)},${lon.toFixed(3)},${options?.shouldReverse ? 'r' : 'n'}`;
      if (!options?.force && lastMetaFetchKeyRef.current === key) return;
      lastMetaFetchKeyRef.current = key;

      setRefreshingMeta(true);
      setGeoDataError(null);

      const tasks: Promise<void>[] = [];
      let encounteredFailure = false;

      // 1. Official WMM 2025 magnetic declination (BGS)
      tasks.push(
        fetchMagneticDeclination(lat, lon)
          .then((data) => {
            setDeclination(data);
          })
          .catch(() => {
            encounteredFailure = true;
          }),
      );

      // 2. Elevation fallback (Copernicus DEM) when GPS doesn't provide altitude
      if (!options?.hasGpsAltitude) {
        tasks.push(
          fetchElevation(lat, lon)
            .then((elev) => {
              setPosition((prev) => {
                if (
                  Math.abs(prev.latitude - lat) > 0.01 ||
                  Math.abs(prev.longitude - lon) > 0.01 ||
                  prev.altitudeSource === 'gps'
                ) {
                  return prev;
                }
                return {
                  ...prev,
                  altitudeMeters: elev.elevationMeters,
                  altitudeSource: 'dem',
                };
              });
            })
            .catch(() => {
              encounteredFailure = true;
            }),
        );
      }

      // 3. Reverse geocoding for real GPS fixes
      if (options?.shouldReverse) {
        tasks.push(
          reverseGeocodePosition(lat, lon)
            .then((res) => {
              if (!res.location) return;
              const loc = res.location;
              const parts = buildHierarchyParts(loc);
              setPosition((prev) => {
                if (
                  Math.abs(prev.latitude - lat) > 0.01 ||
                  Math.abs(prev.longitude - lon) > 0.01
                ) {
                  return prev;
                }
                return {
                  ...prev,
                  label: loc.name || loc.displayName,
                  hierarchy: parts.length > 0 ? parts : [loc.displayName],
                };
              });
            })
            .catch(() => {
              encounteredFailure = true;
            }),
        );
      }

      await Promise.allSettled(tasks);
      setRefreshingMeta(false);
      if (encounteredFailure) {
        setGeoDataError(
          'Certaines données géographiques en ligne (déclinaison, altitude ou nom du lieu) n’ont pas pu être actualisées. Les calculs géodésiques locaux restent exacts.',
        );
      }
    },
    [isOnline],
  );

  // Initial metadata load for the starting reference location
  useEffect(() => {
    void loadGeoMetadata(position.latitude, position.longitude, {
      shouldReverse: position.source === 'default',
      hasGpsAltitude: position.altitudeSource === 'gps',
    });
    // Only trigger on mount / connectivity restoration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const applyGpsCoords = useCallback(
    (pos: GeolocationPosition) => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const alt =
        typeof pos.coords.altitude === 'number' && Number.isFinite(pos.coords.altitude)
          ? Math.round(pos.coords.altitude)
          : null;
      const acc =
        typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null;

      const gpsCourse =
        typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading)
          ? Math.round(pos.coords.heading)
          : null;

      setPosition((prev) => {
        const movedMeters =
          prev.source === 'gps'
            ? calculateDistanceMeters(prev.latitude, prev.longitude, lat, lon)
            : 0;
        return {
          latitude: lat,
          longitude: lon,
          altitudeMeters: alt,
          altitudeSource: alt !== null ? 'gps' : null,
          accuracyMeters: acc,
          source: 'gps',
          label: `Position GPS (${lat.toFixed(4)}°, ${lon.toFixed(4)}°)`,
          hierarchy: ['Position GPS active'],
          movedMeters,
          gpsCourseDeg: gpsCourse,
          updatedAt: pos.timestamp || Date.now(),
        };
      });
      setGpsError(null);
      setGpsLoading(false);

      void loadGeoMetadata(lat, lon, {
        shouldReverse: true,
        hasGpsAltitude: alt !== null,
      });
    },
    [loadGeoMetadata],
  );

  const handleLocateMe = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError(
        'La géolocalisation n’est pas prise en charge par ce navigateur. Sélectionnez un lieu manuellement ci-dessous.',
      );
      return;
    }

    setGpsLoading(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyGpsCoords(pos);
        showToast('Position GPS réelle détectée.');
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(mapGeolocationError(err));
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      },
    );
  }, [applyGpsCoords, showToast]);

  const toggleLiveTracking = useCallback(() => {
    if (gpsWatchActive) {
      stopGpsWatch();
      showToast('Suivi GPS en continu arrêté.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Suivi GPS indisponible sur ce navigateur.');
      return;
    }
    setGpsError(null);
    setGpsLoading(true);
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsWatchActive(true);
        applyGpsCoords(pos);
      },
      (err) => {
        setGpsLoading(false);
        stopGpsWatch();
        setGpsError(mapGeolocationError(err));
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000,
      },
    );
    watchIdRef.current = id;
  }, [applyGpsCoords, gpsWatchActive, showToast, stopGpsWatch]);

  const handleRefresh = useCallback(() => {
    if (position.source === 'gps') {
      handleLocateMe();
    } else {
      void loadGeoMetadata(position.latitude, position.longitude, {
        shouldReverse: false,
        hasGpsAltitude: position.altitudeSource === 'gps',
        force: true,
      });
      showToast('Données géomagnétiques actualisées.');
    }
  }, [handleLocateMe, loadGeoMetadata, position, showToast]);

  const handleSelectManualLocation = useCallback(
    (loc: GeoLocationItem) => {
      stopGpsWatch();
      const parts = buildHierarchyParts(loc);
      setPosition({
        latitude: loc.latitude,
        longitude: loc.longitude,
        altitudeMeters: null,
        altitudeSource: null,
        accuracyMeters: null,
        source: 'manual',
        label: loc.name,
        hierarchy: parts.length > 0 ? parts : [loc.displayName],
        updatedAt: Date.now(),
      });
      setGpsError(null);
      showToast(`Lieu sélectionné : ${loc.name}`);
      void loadGeoMetadata(loc.latitude, loc.longitude, {
        shouldReverse: false,
        hasGpsAltitude: false,
        force: true,
      });
    },
    [loadGeoMetadata, showToast, stopGpsWatch],
  );

  const handleSaveAsPrayerCity = () => {
    updatePrefs({
      latitude: Number(position.latitude.toFixed(4)),
      longitude: Number(position.longitude.toFixed(4)),
      cityLabel: position.label,
    });
    showToast(`« ${position.label} » appliqué aux horaires de prière.`);
  };

  // Geodetic computations toward exact Kaaba coordinates (21.422487, 39.826206)
  const qiblaBearingTrue = useMemo(
    () => calculateQiblaBearing(position.latitude, position.longitude),
    [position.latitude, position.longitude],
  );
  const distanceToKaabaKm = useMemo(
    () => calculateDistanceToKaabaKm(position.latitude, position.longitude),
    [position.latitude, position.longitude],
  );
  const qiblaDirection = useMemo(
    () => getDetailedDirectionFr(qiblaBearingTrue),
    [qiblaBearingTrue],
  );

  const declinationDeg = declination?.declinationDeg ?? null;
  const qiblaBearingMagnetic = useMemo(
    () => trueToMagneticBearing(qiblaBearingTrue, declinationDeg),
    [qiblaBearingTrue, declinationDeg],
  );
  const liveTrueHeading = useMemo(
    () =>
      sensors.headingDeg !== null
        ? magneticToTrueHeading(sensors.headingDeg, declinationDeg)
        : null,
    [sensors.headingDeg, declinationDeg],
  );

  const declinationLabel = declination
    ? `${declination.declinationDeg >= 0 ? '+' : ''}${declination.declinationDeg.toFixed(2)}° ${
        declination.declinationDeg >= 0 ? 'Est' : 'Ouest'
      } (${declination.model} · ${declination.date})`
    : isOnline
      ? 'Indisponible'
      : 'Hors connexion';

  const sensorButtonActive = sensors.status === 'active' || sensors.status === 'requesting';

  const accuracyColorClass =
    sensors.assessment.level === 'high'
      ? 'text-white'
      : sensors.assessment.level === 'medium'
        ? 'text-[#D4D4D4]'
        : sensors.assessment.level === 'low'
          ? 'text-[#E50914]'
          : 'text-[#9A9A9A]';

  return (
    <div
      className="min-h-screen bg-[#000000] text-[#FFFFFF] pb-24"
      data-testid="compass-qibla-page"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Header */}
        <header className="border-b border-[#333333] pb-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#E50914]">
              Module réel · Capteurs &amp; Géodésie WMM 2025
            </p>
            <span className="text-xs text-[#9A9A9A] inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
              Position locale uniquement (jamais partagée publiquement)
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-white">
            Boussole &amp; Qibla
          </h1>
          <p className="text-sm sm:text-base text-[#A3A3A3] max-w-3xl">
            Boussole géographique mondiale et calcul géodésique exact vers la Kaaba (
            <span className="font-mono text-[#D4D4D4]">
              {KAABA_LAT.toFixed(6)}° N, {KAABA_LON.toFixed(6)}° E
            </span>
            ). Aucune direction simulée : si le magnétomètre est absent, seul le relèvement
            théorique est affiché.
          </p>
        </header>

        {/* Action Toolbar */}
        <div
          className="flex flex-wrap items-center gap-2.5"
          role="group"
          aria-label="Actions de localisation et de capteur"
        >
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={gpsLoading}
            className="min-h-[44px] px-4 bg-[#E50914] hover:bg-[#F6121D] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {gpsLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Crosshair className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Localiser ma position</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshingMeta || gpsLoading}
            className="min-h-[44px] px-4 bg-[#232323] border border-[#333333] hover:border-[#737373] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshingMeta ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Actualiser la position</span>
          </button>

          <button
            type="button"
            onClick={() => setCalibrationOpen(true)}
            className="min-h-[44px] px-4 bg-[#232323] border border-[#333333] hover:border-[#737373] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>Calibrer la boussole</span>
          </button>

          <button
            type="button"
            onClick={() =>
              sensorButtonActive ? sensors.disableSensors() : void sensors.enableSensors()
            }
            className={`min-h-[44px] px-4 border text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              sensorButtonActive
                ? 'bg-white text-black border-white hover:bg-[#E5E5E5]'
                : 'bg-[#121212] text-white border-[#E50914] hover:bg-[#232323]'
            }`}
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>
              {sensors.status === 'requesting'
                ? 'Activation…'
                : sensorButtonActive
                  ? 'Arrêter les capteurs'
                  : 'Activer les capteurs'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleLiveTracking}
            aria-pressed={gpsWatchActive}
            className={`min-h-[44px] px-3.5 border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              gpsWatchActive
                ? 'bg-[#232323] border-[#E50914] text-white'
                : 'bg-[#0A0A0A] border-[#333333] text-[#D4D4D4] hover:border-[#737373]'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{gpsWatchActive ? 'Suivi GPS actif' : 'Suivi GPS continu'}</span>
          </button>
        </div>

        {/* Status / Error Banners (clear French explanations, never silent failures) */}
        <div className="space-y-2.5" aria-live="polite">
          {!isOnline && (
            <div
              role="status"
              className="p-3.5 bg-[#232323] border border-[#333333] text-sm text-[#E5E5E5] flex items-start gap-2.5"
            >
              <WifiOff className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Pas de connexion Internet : le calcul Qibla et les repères hors ligne restent
                disponibles. La déclinaison magnétique en direct et la recherche mondiale complète
                reprendront dès le retour du réseau.
              </span>
            </div>
          )}

          {gpsError && (
            <div
              role="alert"
              className="p-3.5 bg-[#1A0D0E] border border-[#E50914]/70 text-sm text-white flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{gpsError}</span>
            </div>
          )}

          {sensors.errorMessage && (
            <div
              role="alert"
              className="p-3.5 bg-[#232323] border border-[#333333] text-sm text-[#E5E5E5] flex items-start gap-2.5"
            >
              <Info className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{sensors.errorMessage}</span>
            </div>
          )}

          {sensors.diagnostics.magneticInterference && (
            <div
              role="alert"
              className="p-3.5 bg-[#1A0D0E] border border-[#E50914] text-sm text-white flex flex-wrap items-center justify-between gap-3"
            >
              <span className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Interférence magnétique détectée ({sensors.diagnostics.magneticFieldUt} µT — plage
                  normale 25 à 65 µT). Éloignez-vous des objets métalliques ou aimants.
                </span>
              </span>
              <button
                type="button"
                onClick={() => setCalibrationOpen(true)}
                className="min-h-[38px] px-3 bg-[#E50914] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Calibrer la boussole
              </button>
            </div>
          )}

          {sensors.assessment.needsCalibration && sensors.status === 'active' && (
            <div
              role="status"
              className="p-3.5 bg-[#1A0D0E] border border-[#E50914] text-sm text-white flex flex-wrap items-center justify-between gap-3"
            >
              <span className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Précision du capteur faible : {sensors.assessment.hint}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setCalibrationOpen(true)}
                className="min-h-[38px] px-3 bg-[#E50914] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Calibrer maintenant
              </button>
            </div>
          )}

          {geoDataError && isOnline && (
            <div
              role="status"
              className="p-3.5 bg-[#181818] border border-[#333333] text-xs text-[#D4D4D4] flex items-start gap-2"
            >
              <Info className="w-4 h-4 text-[#9A9A9A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{geoDataError}</span>
            </div>
          )}
        </div>

        {/* Two Main Tabs: 1. Boussole  |  2. Direction de la Qibla */}
        <div className="space-y-6">
          <div
            role="tablist"
            aria-label="Choisir la boussole"
            className="grid grid-cols-2 bg-[#121212] border border-[#333333]"
          >
            <button
              type="button"
              role="tab"
              id="tab-compass"
              aria-selected={activeTab === 'compass'}
              aria-controls="panel-compass"
              onClick={() => setActiveTab('compass')}
              className={`min-h-[50px] px-4 text-sm sm:text-base font-medium transition-colors cursor-pointer border-b-2 ${
                activeTab === 'compass'
                  ? 'bg-[#232323] text-white border-[#E50914]'
                  : 'bg-[#121212] text-[#A3A3A3] border-transparent hover:text-white'
              }`}
            >
              1. Boussole
            </button>
            <button
              type="button"
              role="tab"
              id="tab-qibla"
              aria-selected={activeTab === 'qibla'}
              aria-controls="panel-qibla"
              onClick={() => setActiveTab('qibla')}
              className={`min-h-[50px] px-4 text-sm sm:text-base font-medium transition-colors cursor-pointer border-b-2 ${
                activeTab === 'qibla'
                  ? 'bg-[#232323] text-white border-[#E50914]'
                  : 'bg-[#121212] text-[#A3A3A3] border-transparent hover:text-white'
              }`}
            >
              2. Direction de la Qibla
            </button>
          </div>

          {/* Primary Compass Workspace + Live Telemetry Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Dial Panel */}
            <div className="lg:col-span-7 bg-[#0A0A0A] border border-[#333333] p-5 sm:p-8 flex flex-col items-center">
              {activeTab === 'compass' ? (
                <div
                  role="tabpanel"
                  id="panel-compass"
                  aria-labelledby="tab-compass"
                  className="w-full flex flex-col items-center"
                >
                  <CompassRoseSvg
                    magneticHeading={sensors.headingDeg}
                    declinationDeg={declinationDeg}
                    isAbsolute={sensors.isAbsolute}
                  />
                </div>
              ) : (
                <div
                  role="tabpanel"
                  id="panel-qibla"
                  aria-labelledby="tab-qibla"
                  className="w-full flex flex-col items-center"
                >
                  <QiblaCompassSvg
                    trueQiblaBearing={qiblaBearingTrue}
                    magneticHeading={sensors.headingDeg}
                    declinationDeg={declinationDeg}
                    distanceKm={distanceToKaabaKm}
                  />
                </div>
              )}

              {sensors.status !== 'active' && (
                <p className="mt-5 text-xs text-center text-[#A3A3A3] max-w-md border-t border-[#232323] pt-4 leading-relaxed">
                  {activeTab === 'qibla'
                    ? 'L’orientation physique de votre appareil ne peut pas être vérifiée sans magnétomètre actif. Orientez le Nord géographique (à l’aide d’un repère ou d’une boussole) puis tournez vers l’angle indiqué.'
                    : 'Cliquez sur « Activer les capteurs » sur un smartphone ou une tablette dotés d’un magnétomètre pour lire le Nord magnétique en temps réel.'}
                </p>
              )}
            </div>

            {/* Position, Qibla & Sensor Telemetry Panel */}
            <div className="lg:col-span-5 bg-[#121212] border border-[#333333] divide-y divide-[#232323]">
              {/* Active Location Summary */}
              <div className="p-4 sm:p-5 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] uppercase tracking-wider text-[#9A9A9A]">
                      {position.source === 'gps'
                        ? 'Position GPS réelle'
                        : position.source === 'manual'
                          ? 'Lieu sélectionné manuellement'
                          : 'Position de référence'}
                    </p>
                    <h2 className="mt-0.5 font-sans text-base sm:text-lg font-semibold text-white flex min-w-0 items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#E50914] shrink-0" aria-hidden="true" />
                      <span className="truncate">{position.label}</span>
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveAsPrayerCity}
                    className="min-h-[34px] px-2.5 bg-[#232323] border border-[#333333] hover:border-[#E50914] text-[11px] text-[#E5E5E5] cursor-pointer whitespace-nowrap shrink-0"
                    title="Appliquer ce lieu aux horaires de prière et à la Qibla classique"
                  >
                    Utiliser pour prières
                  </button>
                </div>
                {position.hierarchy.length > 0 && (
                  <p className="text-xs text-[#A3A3A3]">
                    {position.hierarchy.join(' → ')}
                  </p>
                )}
              </div>

              {/* Key Qibla Numbers */}
              <div className="grid grid-cols-2 divide-x divide-[#232323]">
                <div className="p-4">
                  <p className="text-xs text-[#9A9A9A]">Qibla (Nord vrai)</p>
                  <p
                    className="mt-1 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-white"
                    data-testid="qibla-true-angle"
                  >
                    {qiblaBearingTrue.toFixed(1)}°
                  </p>
                  <p className="text-xs text-[#E50914] mt-0.5">{qiblaDirection.label}</p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-[#9A9A9A]">Distance Kaaba</p>
                  <p
                    className="mt-1 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-white"
                    data-testid="qibla-distance-km"
                  >
                    {distanceToKaabaKm.toLocaleString('fr-FR')} km
                  </p>
                  <p className="text-xs text-[#A3A3A3] mt-0.5">Grand cercle (orthodromie)</p>
                </div>
              </div>

              {/* Exact Coordinates, Altitude & Accuracy */}
              <dl className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <dt className="text-[#8C8C8C]">Latitude</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-white">
                    {position.latitude.toFixed(5)}°
                  </dd>
                  <dd className="font-mono tabular-nums text-[11px] text-[#737373]">
                    {formatDMS(position.latitude, 'lat')}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8C8C8C]">Longitude</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-white">
                    {position.longitude.toFixed(5)}°
                  </dd>
                  <dd className="font-mono tabular-nums text-[11px] text-[#737373]">
                    {formatDMS(position.longitude, 'lon')}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8C8C8C]">Altitude</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-white">
                    {position.altitudeMeters !== null
                      ? `${position.altitudeMeters} m (${position.altitudeSource === 'gps' ? 'GPS' : 'MODÈLE DEM'})`
                      : 'Indisponible'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8C8C8C]">Précision GPS</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-white">
                    {position.accuracyMeters !== null
                      ? `±${position.accuracyMeters} m`
                      : 'Non applicable (manuel)'}
                  </dd>
                </div>
              </dl>

              {/* Magnetic vs True North & Declination */}
              <dl className="p-4 sm:p-5 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <dt className="text-[#8C8C8C] shrink-0 whitespace-nowrap">Déclinaison (WMM 2025)</dt>
                  <dd className="font-mono tabular-nums text-white text-right whitespace-nowrap">
                    {declinationLabel}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#8C8C8C]">Qibla magnétique (corrigée)</dt>
                  <dd className="font-mono tabular-nums text-[#D4D4D4]">
                    {declinationDeg !== null ? `${qiblaBearingMagnetic.toFixed(1)}°` : '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#8C8C8C]">Cap magnétique / vrai</dt>
                  <dd className="font-mono tabular-nums text-[#D4D4D4]">
                    {sensors.headingDeg !== null
                      ? `${Math.round(sensors.headingDeg) % 360}° / ${
                          liveTrueHeading !== null ? `${Math.round(liveTrueHeading) % 360}°` : '—'
                        }`
                      : 'Capteur inactif'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#8C8C8C]">Mouvement physique</dt>
                  <dd className="font-mono tabular-nums text-[#D4D4D4]" data-testid="compass-rotation-trend">
                    {sensors.rotationTrend === 'left'
                      ? 'Rotation vers la gauche'
                      : sensors.rotationTrend === 'right'
                        ? 'Rotation vers la droite'
                        : sensors.rotationTrend === 'steady'
                          ? 'Stable'
                          : '—'}
                  </dd>
                </div>
                {position.source === 'gps' && (position.movedMeters ?? 0) > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#8C8C8C]">Déplacement GPS</dt>
                    <dd className="font-mono tabular-nums text-white" data-testid="gps-moved-meters">
                      {position.movedMeters} m
                      {position.gpsCourseDeg !== null && position.gpsCourseDeg !== undefined
                        ? ` · cap ${position.gpsCourseDeg}°`
                        : ''}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#232323]">
                  <dt className="text-[#8C8C8C]">État du capteur</dt>
                  <dd className={`font-medium text-right ${accuracyColorClass}`}>
                    {sensors.assessment.label}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#9A9A9A]">
                  <dt>Magnétomètre / Gyro. / Accél.</dt>
                  <dd className="font-mono tabular-nums">
                    {sensors.diagnostics.magnetometerState === 'active' ? 'ON' : 'N/A'} ·{' '}
                    {sensors.diagnostics.gyroscopeState === 'active' ? 'ON' : 'N/A'} ·{' '}
                    {sensors.diagnostics.accelerometerState === 'active' ? 'ON' : 'N/A'}
                  </dd>
                </div>
              </dl>

              {/* Reference Note */}
              <div className="p-4 text-[11px] text-[#8C8C8C] leading-relaxed">
                Le Nord magnétique et le Nord géographique (vrai) diffèrent selon la déclinaison
                locale fournie par le British Geological Survey (WMM 2025). Le relèvement Qibla est
                toujours calculé par rapport au Nord géographique puis corrigé pour les boussoles
                magnétiques.
              </div>
            </div>
          </div>
        </div>

        {/* World Geographic Database Hierarchical Search */}
        <WorldLocationSearch
          selectedLocation={{ latitude: position.latitude, longitude: position.longitude }}
          onSelectLocation={handleSelectManualLocation}
          isOnline={isOnline}
        />

        {/* Privacy Notice */}
        <p className="text-xs text-[#737373] leading-relaxed border-t border-[#232323] pt-5">
          Confidentialité : votre position GPS est utilisée exclusivement dans votre navigateur
          pour calculer l’azimut de la Qibla, la déclinaison magnétique (WMM 2025), l’altitude et le
          nom du lieu. Elle n’est jamais enregistrée dans une base publique ni partagée.
        </p>
      </div>

      <CalibrationModal
        open={calibrationOpen}
        onClose={() => setCalibrationOpen(false)}
        sensors={sensors}
        declinationLabel={declinationLabel}
      />
    </div>
  );
};
