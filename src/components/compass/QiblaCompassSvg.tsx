import React from 'react';
import {
  computeTurnGuidance,
  getDetailedDirectionFr,
  magneticToTrueHeading,
  trueToMagneticBearing,
} from '../../utils/compassMath';

interface QiblaCompassSvgProps {
  /** Relèvement géographique vrai vers la Kaaba (0..360°) */
  trueQiblaBearing: number;
  /** Cap magnétique réel du téléphone (ou null si capteur indisponible) */
  magneticHeading: number | null;
  /** Déclinaison magnétique WMM 2025 (+ Est, - Ouest) */
  declinationDeg: number | null;
  /** Distance orthodromique en km */
  distanceKm: number;
}

/**
 * Boussole islamique Qibla.
 * Aiguille Qibla (Kaaba, rouge #E50914) distincte de l'aiguille du Nord (blanche/grise).
 * Sans capteur actif, affiche le relèvement théorique par rapport au Nord géographique (aucune fausse rotation).
 */
export const QiblaCompassSvg: React.FC<QiblaCompassSvgProps> = ({
  trueQiblaBearing,
  magneticHeading,
  declinationDeg,
  distanceKm,
}) => {
  const hasLive = magneticHeading !== null && Number.isFinite(magneticHeading);
  const magneticQiblaBearing = trueToMagneticBearing(trueQiblaBearing, declinationDeg);
  const trueHeading = hasLive ? magneticToTrueHeading(magneticHeading, declinationDeg) : null;

  // Dial rotates so True North sits at its real direction relative to top of device when sensor is active
  const dialRotation = hasLive && trueHeading !== null ? -trueHeading : 0;
  // Qibla needle rotates relative to device top when live, or displays absolute theoretical azimuth from North when idle
  const qiblaNeedleAngle = hasLive && trueHeading !== null
    ? (trueQiblaBearing - trueHeading + 360) % 360
    : trueQiblaBearing;

  const guidance =
    hasLive && trueHeading !== null ? computeTurnGuidance(trueQiblaBearing, trueHeading, 5) : null;
  const direction = getDetailedDirectionFr(trueQiblaBearing);

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <div className="relative w-72 h-72 sm:w-[340px] sm:h-[340px] max-w-full">
        <svg
          viewBox="0 0 360 360"
          className="w-full h-full select-none"
          role="img"
          aria-label={`Boussole Qibla : relèvement géographique ${trueQiblaBearing.toFixed(1)} degrés (${direction.label}), distance ${distanceKm} kilomètres`}
          data-testid="qibla-compass-svg"
        >
          {/* Outer bezel */}
          <circle
            cx="180"
            cy="180"
            r="167"
            fill="#0A0A0A"
            stroke={guidance?.aligned ? '#FFFFFF' : '#333333'}
            strokeWidth={guidance?.aligned ? 3 : 2}
          />
          <circle cx="180" cy="180" r="154" fill="#000000" stroke="#232323" strokeWidth="1" />
          <circle cx="180" cy="180" r="118" fill="none" stroke="#232323" strokeWidth="1" />

          {/* Rotating True North & Magnetic North ring */}
          <g
            transform={`rotate(${dialRotation} 180 180)`}
            style={{ transition: hasLive ? 'transform 110ms linear' : 'none' }}
          >
            {Array.from({ length: 72 }).map((_, i) => {
              const deg = i * 5;
              const isCardinal = deg % 90 === 0;
              const isMajor = deg % 30 === 0;
              const y1 = 29;
              const y2 = isCardinal ? 43 : isMajor ? 39 : 34;
              return (
                <line
                  key={deg}
                  x1="180"
                  y1={y1}
                  x2="180"
                  y2={y2}
                  stroke={deg === 0 ? '#FFFFFF' : isCardinal ? '#A3A3A3' : '#3A3A3A'}
                  strokeWidth={isCardinal ? 2 : 1}
                  transform={`rotate(${deg} 180 180)`}
                />
              );
            })}

            {/* Distinct North reference arrow (White/Grey, NOT red so it stays distinct from Qibla) */}
            <polygon points="180,50 186,81 174,81" fill="#FFFFFF" opacity="0.88" />
            <text x="180" y="99" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="700">N</text>
            <text x="301" y="185" textAnchor="middle" fill="#9A9A9A" fontSize="13" fontWeight="600">E</text>
            <text x="180" y="309" textAnchor="middle" fill="#9A9A9A" fontSize="13" fontWeight="600">S</text>
            <text x="59" y="185" textAnchor="middle" fill="#9A9A9A" fontSize="13" fontWeight="600">O</text>

            {/* Magnetic North reference tick inside outer bezel track */}
            {declinationDeg !== null && Number.isFinite(declinationDeg) && (
              <g transform={`rotate(${declinationDeg} 180 180)`}>
                <line x1="180" y1="27" x2="180" y2="45" stroke="#A3A3A3" strokeWidth="1.5" strokeDasharray="2 2" />
                <text x="180" y="23" textAnchor="middle" fill="#CCCCCC" fontSize="8.5" fontWeight="600" fontFamily="ui-monospace, monospace">
                  NM
                </text>
              </g>
            )}
          </g>

          {/* Distinct Qibla Needle (Red #E50914 + stylized Kaaba cube marker) */}
          <g
            transform={`rotate(${qiblaNeedleAngle} 180 180)`}
            style={{ transition: hasLive ? 'transform 110ms linear' : 'transform 220ms cubic-bezier(0.16,1,0.3,1)' }}
          >
            <polygon points="180,62 192,180 168,180" fill="#E50914" />
            <polygon points="180,262 188,180 172,180" fill="#2A2A2A" stroke="#404040" strokeWidth="0.75" />
            {/* Kaaba marker at needle tip */}
            <rect x="169" y="38" width="22" height="22" rx="2" fill="#000000" stroke="#E50914" strokeWidth="2" />
            <line x1="169" y1="45" x2="191" y2="45" stroke="#FFFFFF" strokeWidth="2" />
          </g>

          {/* Fixed top device axis triangle outside bezel */}
          <polygon points="180,1 174,9 186,9" fill={guidance?.aligned ? '#FFFFFF' : '#737373'} />

          {/* Center hub */}
          <circle cx="180" cy="180" r="14" fill="#141414" stroke="#333333" strokeWidth="2" />
          <circle cx="180" cy="180" r="5" fill="#E50914" />
        </svg>
      </div>

      {/* Clear legend distinguishing Qibla needle vs North */}
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-[#A3A3A3]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#E50914] inline-block" aria-hidden="true" />
          Qibla (Kaaba)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-white inline-block" aria-hidden="true" />
          Nord géographique
        </span>
        {declinationDeg !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#9A9A9A] inline-block" aria-hidden="true" />
            Nord magnétique (NM)
          </span>
        )}
      </div>

      {/* Primary instruction readout */}
      <div className="text-center space-y-1">
        {guidance ? (
          <p
            className={`text-base sm:text-lg font-semibold ${
              guidance.aligned ? 'text-white' : 'text-[#E50914]'
            }`}
            data-testid="qibla-guidance"
          >
            {guidance.instruction}
          </p>
        ) : (
          <p className="text-sm font-medium text-[#D4D4D4]" data-testid="qibla-guidance">
            Relèvement théorique : {trueQiblaBearing.toFixed(1)}° ({direction.label}) depuis le Nord géographique
          </p>
        )}
        <p className="text-xs font-mono tabular-nums text-[#9A9A9A]">
          Qibla vraie : {trueQiblaBearing.toFixed(1)}°
          {declinationDeg !== null ? ` · Qibla magnétique : ${magneticQiblaBearing.toFixed(1)}°` : ''}
        </p>
      </div>
    </div>
  );
};
