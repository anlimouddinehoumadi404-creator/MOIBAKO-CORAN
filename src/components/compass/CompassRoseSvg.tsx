import React from 'react';
import { getDetailedDirectionFr, magneticToTrueHeading } from '../../utils/compassMath';

interface CompassRoseSvgProps {
  /** Cap magnétique réel fourni par les capteurs (0..360°), ou null si indisponible */
  magneticHeading: number | null;
  /** Déclinaison magnétique WMM 2025 (+ Est, - Ouest) en degrés */
  declinationDeg: number | null;
  /** Vrai si le capteur fournit un nord absolu */
  isAbsolute: boolean;
}

/**
 * Rose des vents géographique de précision (fond noir, texte blanc, rouge #E50914, gris #232323/#333333).
 * Ne simule aucune rotation lorsque magneticHeading est null.
 */
export const CompassRoseSvg: React.FC<CompassRoseSvgProps> = ({
  magneticHeading,
  declinationDeg,
  isAbsolute,
}) => {
  const hasLive = magneticHeading !== null && Number.isFinite(magneticHeading);
  const dialRotation = hasLive ? -magneticHeading : 0;
  const trueHeading = hasLive ? magneticToTrueHeading(magneticHeading, declinationDeg) : null;
  const displayDeg = hasLive ? Math.round(magneticHeading) % 360 : null;
  const direction = hasLive ? getDetailedDirectionFr(magneticHeading) : null;

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <div className="relative w-72 h-72 sm:w-[340px] sm:h-[340px] max-w-full">
        {/* Top stationary reference lubber line */}
        <svg
          viewBox="0 0 360 360"
          className="w-full h-full select-none"
          role="img"
          aria-label={
            hasLive && direction
              ? `Boussole géographique : cap magnétique ${displayDeg} degrés (${direction.label})`
              : 'Boussole géographique en attente d’un capteur magnétique réel'
          }
          data-testid="geographic-compass-svg"
        >
          {/* Outer bezel */}
          <circle cx="180" cy="180" r="167" fill="#0A0A0A" stroke="#333333" strokeWidth="2" />
          <circle cx="180" cy="180" r="156" fill="#000000" stroke="#232323" strokeWidth="1" />
          <circle cx="180" cy="180" r="118" fill="none" stroke="#232323" strokeWidth="1" />
          <circle cx="180" cy="180" r="68" fill="none" stroke="#1F1F1F" strokeWidth="1" strokeDasharray="3 4" />

          {/* Crosshair reference lines */}
          <line x1="180" y1="68" x2="180" y2="292" stroke="#1F1F1F" strokeWidth="1" />
          <line x1="68" y1="180" x2="292" y2="180" stroke="#1F1F1F" strokeWidth="1" />

          {/* Rotating compass rose (locked to 0° when no real sensor is active) */}
          <g
            transform={`rotate(${dialRotation} 180 180)`}
            style={{ transition: hasLive ? 'transform 110ms linear' : 'none' }}
          >
            {/* 72 tick marks (every 5°) */}
            {Array.from({ length: 72 }).map((_, i) => {
              const deg = i * 5;
              const isCardinal = deg % 90 === 0;
              const isMajor = deg % 30 === 0;
              const isTen = deg % 10 === 0;
              const y1 = 27;
              const y2 = isCardinal ? 43 : isMajor ? 39 : isTen ? 35 : 31;
              return (
                <line
                  key={deg}
                  x1="180"
                  y1={y1}
                  x2="180"
                  y2={y2}
                  stroke={deg === 0 ? '#E50914' : isCardinal ? '#FFFFFF' : isMajor ? '#A3A3A3' : '#404040'}
                  strokeWidth={isCardinal ? 2.5 : isMajor ? 1.5 : 1}
                  transform={`rotate(${deg} 180 180)`}
                />
              );
            })}

            {/* Numeric degree labels every 30° */}
            {[30, 60, 120, 150, 210, 240, 300, 330].map((deg) => (
              <text
                key={`lbl-${deg}`}
                x="180"
                y="57"
                textAnchor="middle"
                fill="#8C8C8C"
                fontSize="10"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
                transform={`rotate(${deg} 180 180)`}
              >
                {deg}
              </text>
            ))}

            {/* Intercardinal labels */}
            <text x="180" y="79" textAnchor="middle" fill="#737373" fontSize="11" fontWeight="600" transform="rotate(45 180 180)">NE</text>
            <text x="180" y="79" textAnchor="middle" fill="#737373" fontSize="11" fontWeight="600" transform="rotate(135 180 180)">SE</text>
            <text x="180" y="79" textAnchor="middle" fill="#737373" fontSize="11" fontWeight="600" transform="rotate(225 180 180)">SO</text>
            <text x="180" y="79" textAnchor="middle" fill="#737373" fontSize="11" fontWeight="600" transform="rotate(315 180 180)">NO</text>

            {/* Cardinal letters */}
            <text x="180" y="65" textAnchor="middle" fill="#E50914" fontSize="19" fontWeight="700">N</text>
            <text x="301" y="186" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="600">E</text>
            <text x="180" y="309" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="600">S</text>
            <text x="59" y="186" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="600">O</text>

            {/* True Geographic North offset indicator inside outer bezel track */}
            {declinationDeg !== null && Number.isFinite(declinationDeg) && (
              <g transform={`rotate(${-declinationDeg} 180 180)`}>
                <polygon points="180,15 176,22 184,22" fill="#FFFFFF" />
                <line x1="180" y1="22" x2="180" y2="38" stroke="#FFFFFF" strokeWidth="1.25" strokeDasharray="2 2" />
              </g>
            )}

            {/* Magnetic North Needle */}
            <g opacity={hasLive ? 1 : 0.45}>
              <polygon points="180,82 191,180 169,180" fill="#E50914" />
              <polygon points="180,278 191,180 169,180" fill="#333333" stroke="#525252" strokeWidth="0.75" />
            </g>
          </g>

          {/* Top fixed lubber triangle outside the bezel */}
          <polygon points="180,1 174,10 186,10" fill="#E50914" />

          {/* Center hub */}
          <circle cx="180" cy="180" r="14" fill="#141414" stroke="#333333" strokeWidth="2" />
          <circle cx="180" cy="180" r="5" fill={hasLive ? '#E50914' : '#525252'} />
        </svg>
      </div>

      {/* Live readout below dial */}
      <div className="text-center space-y-1">
        {hasLive && direction ? (
          <>
            <p className="font-mono text-3xl sm:text-4xl font-semibold tabular-nums text-white">
              {String(displayDeg).padStart(3, '0')}°{' '}
              <span className="text-base font-sans font-medium text-[#E50914]">{direction.code}</span>
            </p>
            <p className="text-sm text-[#D4D4D4]">
              {direction.label} · {isAbsolute ? 'Cap magnétique réel' : 'Orientation relative'}
            </p>
            {trueHeading !== null && declinationDeg !== null && (
              <p className="text-xs font-mono tabular-nums text-[#9A9A9A]">
                Nord géographique : {String(Math.round(trueHeading) % 360).padStart(3, '0')}° (déclinaison {declinationDeg >= 0 ? '+' : ''}{declinationDeg.toFixed(1)}°)
              </p>
            )}
          </>
        ) : (
          <>
            <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-[#737373]">
              ---°
            </p>
            <p className="text-xs text-[#A3A3A3]">
              Cap en temps réel indisponible — aucun magnétomètre actif sur cet appareil.
            </p>
          </>
        )}
      </div>
    </div>
  );
};
