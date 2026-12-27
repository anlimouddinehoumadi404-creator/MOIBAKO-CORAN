import React, { useState } from 'react';
import { Minus, Pause, Play, Plus, SlidersHorizontal, Square, X } from 'lucide-react';
import {
  AUTO_SCROLL_MAX,
  AUTO_SCROLL_MIN,
  type AutoScrollController,
} from '../hooks/useAutoScroll';
import { formatMinutesPerJuz } from '../utils/autoScrollUtils';
import { JUZ_STARTS } from '../utils/juzData';

interface AutoScrollBarProps {
  controller: AutoScrollController;
  onJumpToJuz?: (juz: number) => void;
  onJumpToPage?: (page: number) => void;
}

export const AutoScrollBar: React.FC<AutoScrollBarProps> = ({
  controller,
  onJumpToJuz,
  onJumpToPage,
}) => {
  const [showOptions, setShowOptions] = useState(false);

  if (!controller.isOpen) return null;

  return (
    <div
      role="region"
      aria-label="Contrôle du défilement automatique"
      data-testid="auto-scroll-bar"
      className="fixed bottom-20 lg:bottom-6 right-3 left-3 sm:left-auto sm:max-w-xl z-40 border border-[var(--accent-gold)]/70 bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-xl"
    >
      {showOptions && (
        <div className="p-3.5 border-b border-[var(--border-hairline)] space-y-3 bg-[var(--bg-canvas)]/95">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>Juz de départ (1–30)</span>
              <div className="flex gap-1.5">
                <select
                  aria-label="Juz de départ du défilement automatique"
                  value={controller.startJuz}
                  onChange={(e) => {
                    const nextJuz = Number(e.target.value);
                    controller.setStartJuz(nextJuz);
                  }}
                  className="flex-1 px-2.5 py-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                >
                  {JUZ_STARTS.map((j) => (
                    <option key={j.juz} value={j.juz}>
                      Juz {j.juz} — {j.arabicName} (p. {j.pageNumber})
                    </option>
                  ))}
                </select>
                {onJumpToJuz && (
                  <button
                    type="button"
                    onClick={() => onJumpToJuz(controller.startJuz)}
                    className="px-2.5 py-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium cursor-pointer shrink-0"
                  >
                    Aller
                  </button>
                )}
              </div>
            </label>

            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>Page de départ (1–604)</span>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={controller.startPage}
                  onChange={(e) => controller.setStartPage(Number(e.target.value))}
                  aria-label="Page de départ du défilement automatique"
                  className="w-24 px-2.5 py-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs tabular-nums text-[var(--text-primary)]"
                />
                {onJumpToPage && (
                  <button
                    type="button"
                    onClick={() => onJumpToPage(controller.startPage)}
                    className="px-2.5 py-1.5 border border-[var(--brand-emerald)] text-[var(--brand-emerald)] text-xs font-medium cursor-pointer shrink-0"
                  >
                    Ouvrir
                  </button>
                )}
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={controller.syncWithAudio}
                onChange={(e) => controller.setSyncWithAudio(e.target.checked)}
                className="accent-[var(--brand-emerald)]"
              />
              <span>Synchroniser avec la récitation audio</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={controller.autoAdvance}
                onChange={(e) => controller.setAutoAdvance(e.target.checked)}
                className="accent-[var(--brand-emerald)]"
              />
              <span>Passer automatiquement à la suite</span>
            </label>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Temps prévu par Juz (défaut : 6 min)</span>
              <span className="font-semibold text-[var(--brand-emerald)] tabular-nums">
                {formatMinutesPerJuz(controller.minutesPerJuz)}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={30}
              step={0.5}
              value={Math.min(30, controller.minutesPerJuz)}
              onChange={(e) => controller.setMinutesPerJuz(Number(e.target.value))}
              aria-label="Temps prévu par Juz en minutes"
              className="w-full accent-[var(--accent-gold)] cursor-pointer"
            />
          </div>
        </div>
      )}

      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5">
          {!controller.isRunning ? (
            <button
              type="button"
              onClick={controller.start}
              aria-label="Démarrer le défilement automatique"
              className="h-9 px-3 inline-flex items-center gap-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Lecture</span>
            </button>
          ) : controller.isPaused ? (
            <button
              type="button"
              onClick={controller.resume}
              aria-label="Reprendre le défilement automatique"
              className="h-9 px-3 inline-flex items-center gap-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Reprendre</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={controller.pause}
              aria-label="Mettre en pause le défilement automatique"
              className="h-9 px-3 inline-flex items-center gap-1.5 bg-[var(--accent-gold)] text-[#0B0D0C] text-xs font-medium cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pause</span>
            </button>
          )}

          {(controller.isRunning || controller.isPaused) && (
            <button
              type="button"
              onClick={controller.stop}
              aria-label="Arrêter le défilement automatique"
              className="w-9 h-9 flex items-center justify-center border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-red-600 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={controller.decreaseSpeed}
            aria-label="Ralentir le défilement"
            className="w-8 h-8 flex items-center justify-center border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={AUTO_SCROLL_MIN}
            max={AUTO_SCROLL_MAX}
            step={2}
            value={controller.speedPxPerSec}
            onChange={(e) => controller.setSpeed(Number(e.target.value))}
            aria-label="Vitesse de défilement automatique"
            className="w-20 sm:w-24 accent-[var(--brand-emerald)] cursor-pointer"
          />
          <button
            type="button"
            onClick={controller.increaseSpeed}
            aria-label="Accélérer le défilement"
            className="w-8 h-8 flex items-center justify-center border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] tabular-nums font-medium text-[var(--brand-emerald)] min-w-[78px] text-right">
            {formatMinutesPerJuz(controller.minutesPerJuz)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {controller.atEnd && (
            <span className="text-[11px] text-[var(--accent-gold)] font-medium mr-1">Fin</span>
          )}
          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            aria-expanded={showOptions}
            aria-label="Options du défilement automatique"
            className={`w-8 h-8 flex items-center justify-center border cursor-pointer ${
              showOptions
                ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={controller.close}
            aria-label="Fermer le défilement automatique"
            className="w-8 h-8 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
