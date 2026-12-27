import React from 'react';
import { Compass, RotateCw, ShieldCheck, X } from 'lucide-react';
import type { CompassSensorState } from '../../hooks/useCompassSensors';

interface CalibrationModalProps {
  open: boolean;
  onClose: () => void;
  sensors: CompassSensorState;
  declinationLabel: string;
}

export const CalibrationModal: React.FC<CalibrationModalProps> = ({
  open,
  onClose,
  sensors,
  declinationLabel,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="calibration-title"
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#121212] border border-[#333333] text-white overflow-y-auto max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#333333] flex items-center justify-between gap-3">
          <h2 id="calibration-title" className="text-lg font-semibold inline-flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#E50914]" aria-hidden="true" />
            <span>Calibration des capteurs</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre de calibration"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#A3A3A3] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Animated figure-8 calibration diagram (static clean vector guidance) */}
          <div className="bg-[#000000] border border-[#232323] p-5 flex flex-col items-center gap-3">
            <svg viewBox="0 0 220 96" className="w-48 h-20" aria-hidden="true">
              <path
                d="M 55 48 C 55 18, 95 18, 110 48 C 125 78, 165 78, 165 48 C 165 18, 125 18, 110 48 C 95 78, 55 78, 55 48 Z"
                fill="none"
                stroke="#E50914"
                strokeWidth="3"
                strokeDasharray="6 4"
              />
              <circle cx="55" cy="48" r="5" fill="#FFFFFF" />
              <circle cx="165" cy="48" r="5" fill="#FFFFFF" />
            </svg>
            <p className="text-xs text-center text-[#D4D4D4]">
              Effectuez un large mouvement en « 8 » dans l’air pendant 5 à 10 secondes.
            </p>
          </div>

          <ol className="space-y-2.5 text-sm text-[#D4D4D4] list-decimal list-inside">
            <li>Éloignez-vous des objets métalliques, enceintes, aimants, coques magnétiques et ordinateurs.</li>
            <li>Décrivez 3 à 4 mouvements en forme de huit (∞) en inclinant légèrement le téléphone.</li>
            <li>Posez ou tenez l’appareil à plat, parallèle au sol, pour une lecture fiable du cap.</li>
          </ol>

          {/* Live Sensor Diagnostics */}
          <div className="border-t border-[#333333] pt-4 space-y-2">
            <p className="text-xs font-medium text-[#A3A3A3] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
              <span>Diagnostic réel des capteurs</span>
            </p>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 bg-[#1A1A1A] border border-[#2B2B2B]">
                <dt className="text-[#8C8C8C]">État du cap</dt>
                <dd className="mt-0.5 text-white font-medium">{sensors.assessment.label}</dd>
              </div>
              <div className="p-2.5 bg-[#1A1A1A] border border-[#2B2B2B]">
                <dt className="text-[#8C8C8C]">Source active</dt>
                <dd className="mt-0.5 text-white font-mono">{sensors.provider ?? 'Aucune'}</dd>
              </div>
              <div className="p-2.5 bg-[#1A1A1A] border border-[#2B2B2B]">
                <dt className="text-[#8C8C8C]">Magnétomètre (API)</dt>
                <dd className="mt-0.5 text-white">
                  {sensors.diagnostics.magnetometerState === 'active'
                    ? `Actif${sensors.diagnostics.magneticFieldUt !== null ? ` (${sensors.diagnostics.magneticFieldUt} µT)` : ''}`
                    : sensors.diagnostics.magnetometerState === 'denied'
                      ? 'Permission refusée'
                      : sensors.diagnostics.magnetometerState === 'unsupported'
                        ? 'Non exposé par ce navigateur'
                        : 'En attente'}
                </dd>
              </div>
              <div className="p-2.5 bg-[#1A1A1A] border border-[#2B2B2B]">
                <dt className="text-[#8C8C8C]">Inclinaison / Accéléromètre</dt>
                <dd className="mt-0.5 text-white font-mono tabular-nums">
                  {sensors.diagnostics.tiltDeg !== null ? `${sensors.diagnostics.tiltDeg}°` : 'Indisponible'}
                </dd>
              </div>
              <div className="p-2.5 bg-[#1A1A1A] border border-[#2B2B2B]">
                <dt className="text-[#8C8C8C]">Gyroscope (vitesse angulaire)</dt>
                <dd className="mt-0.5 text-white font-mono tabular-nums">
                  {sensors.diagnostics.gyroscopeState === 'active'
                    ? `${sensors.diagnostics.angularSpeedRadS ?? 0} rad/s`
                    : sensors.diagnostics.gyroscopeState === 'denied'
                      ? 'Permission refusée'
                      : 'Non exposé'}
                </dd>
              </div>
              <div className="p-2.5 bg-[#1A1A1A] border border-[#2B2B2B]">
                <dt className="text-[#8C8C8C]">Interférences magnétiques</dt>
                <dd className={`mt-0.5 font-medium ${sensors.diagnostics.magneticInterference ? 'text-[#E50914]' : 'text-white'}`}>
                  {sensors.diagnostics.magneticFieldUt === null
                    ? 'Non mesurable'
                    : sensors.diagnostics.magneticInterference
                      ? `Détectée (${sensors.diagnostics.magneticFieldUt} µT)`
                      : `Normale (${sensors.diagnostics.magneticFieldUt} µT)`}
                </dd>
              </div>
              <div className="p-2.5 bg-[#1A1A1A] border border-[#2B2B2B] sm:col-span-2">
                <dt className="text-[#8C8C8C]">Déclinaison géomagnétique · Orientation écran</dt>
                <dd className="mt-0.5 text-white font-mono tabular-nums">
                  {declinationLabel} · Écran {sensors.diagnostics.screenAngleDeg}°
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void sensors.enableSensors()}
              className="flex-1 min-h-[44px] px-4 bg-[#E50914] hover:bg-[#F6121D] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
              <span>Réactiver les capteurs</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 bg-[#232323] border border-[#333333] hover:border-[#737373] text-white text-sm font-medium cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
