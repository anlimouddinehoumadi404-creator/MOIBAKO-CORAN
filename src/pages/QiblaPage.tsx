import React, { useEffect, useState } from 'react';
import { Compass, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PRESET_CITIES } from '../lib/islamicApi';
import {
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  getCardinalDirectionFr,
  getRelativeQiblaAngle,
} from '../utils/qibla';

interface DeviceOrientationEventiOS extends DeviceOrientationEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export const QiblaPage: React.FC = () => {
  const { prefs, updatePrefs, showToast, navigate } = useApp();
  const [heading, setHeading] = useState<number | null>(null);
  const [sensorStatus, setSensorStatus] = useState<'idle' | 'active' | 'unsupported' | 'denied'>('idle');
  const [manualRotation, setManualRotation] = useState(0);
  const [locating, setLocating] = useState(false);

  const qiblaBearing = calculateQiblaBearing(prefs.latitude, prefs.longitude);
  const distanceKm = calculateDistanceToKaabaKm(prefs.latitude, prefs.longitude);
  const cardinal = getCardinalDirectionFr(qiblaBearing);

  const activeHeading = sensorStatus === 'active' && heading !== null ? heading : manualRotation;
  const needleAngle = getRelativeQiblaAngle(qiblaBearing, activeHeading);

  useEffect(() => {
    const onOrientation = (event: DeviceOrientationEvent) => {
      const webkitHeading = (event as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setHeading(webkitHeading);
        setSensorStatus('active');
        return;
      }
      if (event.alpha !== null && Number.isFinite(event.alpha)) {
        setHeading((360 - event.alpha) % 360);
        setSensorStatus('active');
      }
    };

    if (sensorStatus === 'active') {
      window.addEventListener('deviceorientationabsolute', onOrientation as EventListener, true);
      window.addEventListener('deviceorientation', onOrientation as EventListener, true);
    }
    return () => {
      window.removeEventListener('deviceorientationabsolute', onOrientation as EventListener, true);
      window.removeEventListener('deviceorientation', onOrientation as EventListener, true);
    };
  }, [sensorStatus]);

  const enableCompassSensor = async () => {
    if (typeof DeviceOrientationEvent === 'undefined') {
      setSensorStatus('unsupported');
      return;
    }
    const iOSEvent = DeviceOrientationEvent as unknown as DeviceOrientationEventiOS;
    if (typeof iOSEvent.requestPermission === 'function') {
      try {
        const res = await iOSEvent.requestPermission();
        if (res === 'granted') {
          setSensorStatus('active');
        } else {
          setSensorStatus('denied');
        }
      } catch {
        setSensorStatus('denied');
      }
    } else {
      setSensorStatus('active');
      showToast('Capteur d’orientation activé (si disponible sur votre appareil).');
    }
  };

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      showToast('Géolocalisation indisponible sur ce navigateur.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updatePrefs({
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
          cityLabel: `Position GPS (${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°)`,
        });
        setLocating(false);
        showToast('Coordonnées Qibla mises à jour.');
      },
      () => {
        setLocating(false);
        showToast('Accès GPS refusé. Sélectionnez une ville.');
      },
      { timeout: 10000 },
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-10">
      <header className="space-y-2 border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Trigonométrie sphérique · Kaaba (21.4225° N, 39.8262° E)
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)]">
          Boussole Qibla
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Orientation exacte vers la Sainte Kaaba depuis {prefs.cityLabel}.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        {/* Interactive Geometric SVG Compass */}
        <div className="flex flex-col items-center space-y-4">
          <div className="relative w-72 h-72 sm:w-80 sm:h-80">
            <svg viewBox="0 0 320 320" className="w-full h-full" role="img" aria-label={`Boussole indiquant la Qibla à ${qiblaBearing.toFixed(1)} degrés`}>
              {/* Outer ring */}
              <circle cx="160" cy="160" r="148" fill="#0B0D0C" stroke="#D4AF5F" strokeWidth="2.5" />
              <circle cx="160" cy="160" r="134" fill="none" stroke="#1F7A5D" strokeWidth="1" strokeDasharray="3 5" />

              {/* Degree ticks rotated by device heading */}
              <g transform={`rotate(${-activeHeading} 160 160)`}>
                {Array.from({ length: 36 }).map((_, i) => {
                  const angle = i * 10;
                  const isMajor = angle % 90 === 0;
                  return (
                    <line
                      key={angle}
                      x1="160"
                      y1={isMajor ? 18 : 22}
                      x2="160"
                      y2={isMajor ? 34 : 29}
                      stroke={isMajor ? '#D4AF5F' : '#4A524D'}
                      strokeWidth={isMajor ? 2.5 : 1}
                      transform={`rotate(${angle} 160 160)`}
                    />
                  );
                })}
                <text x="160" y="54" textAnchor="middle" fill="#D4AF5F" fontSize="14" fontWeight="700">N</text>
                <text x="268" y="165" textAnchor="middle" fill="#BCC3BE" fontSize="13">E</text>
                <text x="160" y="276" textAnchor="middle" fill="#BCC3BE" fontSize="13">S</text>
                <text x="52" y="165" textAnchor="middle" fill="#BCC3BE" fontSize="13">O</text>
              </g>

              {/* Qibla needle */}
              <g
                transform={`rotate(${needleAngle} 160 160)`}
                style={{ transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)' }}
              >
                <polygon points="160,36 171,160 149,160" fill="#1F7A5D" stroke="#D4AF5F" strokeWidth="1.5" />
                <polygon points="160,248 168,160 152,160" fill="#252C28" />
                {/* Stylized Kaaba icon marker */}
                <rect x="150" y="24" width="20" height="20" rx="2" fill="#0B0D0C" stroke="#D4AF5F" strokeWidth="2" />
                <line x1="150" y1="30" x2="170" y2="30" stroke="#D4AF5F" strokeWidth="2" />
              </g>

              <circle cx="160" cy="160" r="10" fill="#D4AF5F" />
              <circle cx="160" cy="160" r="4" fill="#0B0D0C" />
            </svg>
          </div>
          <p className="text-xs text-[var(--text-muted)] text-center">
            {sensorStatus === 'active' && heading !== null
              ? `Cap magnétique actif (${Math.round(heading)}°). Tenez l’appareil à plat.`
              : sensorStatus === 'denied'
                ? 'Permission capteur refusée. Utilisez le curseur manuel ci-contre.'
                : 'Sur ordinateur ou sans capteur magnétique, ajustez le nord manuellement.'}
          </p>
        </div>

        {/* Numerical Details & Controls */}
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 border-y border-[var(--border-hairline)] py-6">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Angle Qibla</p>
              <p className="mt-1 font-sans text-3xl sm:text-4xl font-semibold tabular-nums text-[var(--text-primary)]">
                {qiblaBearing.toFixed(1)}°
              </p>
              <p className="text-xs text-[var(--brand-emerald)] mt-1">{cardinal}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Distance Kaaba</p>
              <p className="mt-1 font-sans text-3xl sm:text-4xl font-semibold tabular-nums text-[var(--text-primary)]">
                {distanceKm.toLocaleString('fr-FR')} km
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">Ligne orthodromique</p>
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => void enableCompassSensor()}
              className="w-full py-3 bg-[var(--brand-emerald)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
            >
              <Compass className="w-4 h-4 text-[#D4AF5F]" />
              <span>Activer la boussole du téléphone</span>
            </button>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleGeolocate}
                disabled={locating}
                className="flex-1 py-2.5 px-3 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <MapPin className="w-4 h-4 text-[var(--accent-gold)]" />
                <span>{locating ? 'Localisation…' : 'Position GPS'}</span>
              </button>

              <select
                aria-label="Choisir une ville pour la Qibla"
                value=""
                onChange={(e) => {
                  const city = PRESET_CITIES.find((c) => c.label === e.target.value);
                  if (city) {
                    updatePrefs({
                      latitude: city.latitude,
                      longitude: city.longitude,
                      cityLabel: city.label,
                    });
                  }
                }}
                className="flex-1 px-3 py-2.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
              >
                <option value="">Changer de ville…</option>
                {PRESET_CITIES.map((c) => (
                  <option key={c.label} value={c.label}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="block space-y-2 text-xs text-[var(--text-muted)] pt-2">
            <div className="flex justify-between">
              <span>Orientation manuelle du nord</span>
              <span className="tabular-nums font-medium text-[var(--text-primary)]">
                {manualRotation}°
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={359}
              value={manualRotation}
              onChange={(e) => {
                setSensorStatus('idle');
                setManualRotation(Number(e.target.value));
              }}
              className="w-full accent-[var(--brand-emerald)]"
            />
          </label>
          <button
            type="button"
            onClick={() => navigate('compass')}
            className="w-full py-2.5 px-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-emerald)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Compass className="w-4 h-4 text-[var(--accent-gold)]" />
            <span>Ouvrir Boussole &amp; Qibla (complet)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
